import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, ExternalLink, Loader2, PlugZap, Sparkles, Unplug, XCircle } from 'lucide-react';
import { DemoDataMarker } from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';

interface IntegrationsData {
  githubApp: {
    configured: boolean;
    appIdPresent: boolean;
    privateKeyPresent: boolean;
    webhookSecretPresent: boolean;
    appSlug: string | null;
    installUrl: string | null;
  };
  scanners: {
    trivyAvailable: boolean;
    trivyBinary: string;
    osvAvailable: boolean;
    osvBinary: string;
    liveScannerAvailable?: boolean;
  };
  installations: Array<{
    id: number;
    installationId: string;
    accountLogin: string;
    accountType: string;
    status: string;
    isDemo: boolean;
    webhookVerifiedAt: string | null;
    createdAt: string;
  }>;
}

export function IntegrationsPage({
  onToast,
}: {
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { apiFetch, activeOrg } = useSecurityAuth();
  const [data, setData] = useState<IntegrationsData | null>(null);
  const [installationId, setInstallationId] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await apiFetch('/api/security/integrations/github');
    const json = await res.json();
    if (res.ok) setData(json);
  }, [apiFetch]);

  useEffect(() => {
    if (activeOrg) void load();
  }, [activeOrg, load]);

  const handleConnect = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch('/api/security/integrations/github/connect', {
        method: 'POST',
        body: JSON.stringify({ installationId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'GitHub connection failed.');
      setInstallationId('');
      onToast(`Connected ${json.installation.accountLogin} (${json.repositories.length} repos).`, 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Connection failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async (id: number) => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/integrations/github/disconnect/${id}`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Could not revoke installation.');
      onToast('GitHub installation disconnected.', 'info');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Revoke failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEnableDemo = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/security/integrations/demo/seed', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load demo workspace.');
      onToast('Demonstration repositories & sample scan findings loaded.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Demo load failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return <div className="h-64 rounded-2xl bg-neutral-200 animate-pulse dark:bg-neutral-800" />;
  }

  const readinessRow = (label: string, ok: boolean, detail: string) => (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 px-3.5 py-2.5 text-xs dark:border-neutral-800">
      <div>
        <p className="font-semibold text-neutral-900 dark:text-white">{label}</p>
        <p className="text-[11px] text-neutral-500">{detail}</p>
      </div>
      {ok ? (
        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
          <CheckCircle2 className="h-4 w-4" /> Configured
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-neutral-500 font-semibold">
          <XCircle className="h-4 w-4" /> Not Configured
        </span>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
          Integrations & Scanner Infrastructure
        </h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Connect your GitHub App cleanly on the server side, verify runtime scanner binaries, or test workflows in Demonstration Mode.
        </p>
      </div>

      {/* Honest Server Configuration Checklist */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-3 dark:border-neutral-800 dark:bg-[#0F172A]">
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            GitHub App Readiness
          </h2>
          {readinessRow('GITHUB_APP_ID', data.githubApp.appIdPresent, 'Server-side GitHub App identifier')}
          {readinessRow('GITHUB_APP_PRIVATE_KEY', data.githubApp.privateKeyPresent, 'RS256 private key stored only on backend')}
          {readinessRow('GITHUB_WEBHOOK_SECRET', data.githubApp.webhookSecretPresent, 'HMAC-SHA256 verification on /api/integrations/github/webhook')}

          {!data.githubApp.configured && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1.5 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <p>
                GitHub App credentials are not configured in server environment secrets yet. Add{' '}
                <code className="font-mono">GITHUB_APP_ID</code>,{' '}
                <code className="font-mono">GITHUB_APP_PRIVATE_KEY</code>, and{' '}
                <code className="font-mono">GITHUB_WEBHOOK_SECRET</code> in your runtime Secrets panel, or use public repos / Demonstration Mode below.
              </p>
              <p>
                <strong>Webhook URL:</strong>{' '}
                <code className="font-mono break-all">
                  {typeof window !== 'undefined' ? `${window.location.origin}/api/integrations/github/webhook` : '/api/integrations/github/webhook'}
                </code>
              </p>
              <p>
                <strong>Minimum GitHub Permissions:</strong> Repository <code className="font-mono">Contents: Read-only</code>,{' '}
                <code className="font-mono">Metadata: Read-only</code> · Events: <code className="font-mono">Push</code>, <code className="font-mono">Pull request</code>
              </p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-3 dark:border-neutral-800 dark:bg-[#0F172A]">
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Security Scanners
          </h2>
          {readinessRow(
            'Built-in Live Scanner (GitHub + OSV.dev)',
            data.scanners.liveScannerAvailable !== false,
            'Ready — scans real repos over HTTPS for CVEs, leaked secrets, and misconfigurations with no CLI setup'
          )}
          {readinessRow('Trivy CLI (optional)', data.scanners.trivyAvailable, `Binary path: ${data.scanners.trivyBinary}`)}
          {readinessRow('OSV-Scanner CLI (optional)', data.scanners.osvAvailable, `Binary path: ${data.scanners.osvBinary}`)}
          <p className="text-xs text-neutral-500 dark:text-neutral-400 pt-1">
            When CLI binaries are absent, Commonly automatically runs its built-in live scanner using the GitHub REST API and Google OSV.dev. You can also upload Trivy/OSV JSON output from CI. Customer code is never executed.
          </p>
        </div>
      </div>

      {/* Connect Installation (when configured) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleConnect}
          className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">
              Connect GitHub App Installation
            </h2>
            {data.githubApp.installUrl && (
              <a
                href={data.githubApp.installUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                <span>Install GitHub App</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Enter the numeric GitHub App Installation ID to exchange a short-lived server installation token and import authorized repositories.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={installationId}
              disabled={!data.githubApp.configured || busy}
              onChange={(e) => setInstallationId(e.target.value)}
              placeholder="e.g. 52910482"
              className="flex-1 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={!data.githubApp.configured || busy || !installationId.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-neutral-950"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
              <span>Connect</span>
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]">
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Explicit Demonstration Mode
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Populate 3 sample software repositories with explicitly tagged <span className="font-mono font-semibold">DEMO</span> Trivy + OSV-Scanner findings to evaluate dashboards, triage, AI assistant, and reports.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnableDemo()}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 px-4 py-2.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
          >
            <Sparkles className="h-4 w-4" />
            <span>Seed Demonstration Workspace</span>
          </button>
        </div>
      </div>

      {/* Connected Installations List */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
        <h2 className="text-base font-bold text-neutral-950 dark:text-white">
          Connected Accounts & Installations ({data.installations.length})
        </h2>
        <div className="mt-4 space-y-2.5">
          {data.installations.length === 0 ? (
            <p className="text-xs text-neutral-500">No GitHub installations connected to this workspace yet.</p>
          ) : (
            data.installations.map((inst) => (
              <div
                key={inst.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 px-4 py-3 text-xs dark:border-neutral-800"
              >
                <div>
                  <p className="font-semibold text-neutral-950 dark:text-white">
                    {inst.accountLogin} ({inst.accountType}) <DemoDataMarker isDemo={inst.isDemo} />
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    Installation ID: {inst.installationId} · Status: {inst.status}
                    {inst.webhookVerifiedAt
                      ? ` · Webhook verified ${new Date(inst.webhookVerifiedAt).toLocaleString()}`
                      : ''}
                  </p>
                </div>
                {activeOrg?.role === 'admin' && inst.status !== 'disconnected' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDisconnect(inst.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300"
                  >
                    <Unplug className="h-3.5 w-3.5" />
                    <span>Revoke Access</span>
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
