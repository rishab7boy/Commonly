import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Loader2, Mail, Save, Send } from 'lucide-react';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';

export function OrgSettingsPage({
  onToast,
}: {
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { apiFetch, activeOrg, user, refreshProfile } = useSecurityAuth();
  const [orgName, setOrgName] = useState('');
  const [industry, setIndustry] = useState('');
  const [sizeBand, setSizeBand] = useState('11-50');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [bio, setBio] = useState('');
  const [slaCritical, setSlaCritical] = useState('7');
  const [slaHigh, setSlaHigh] = useState('14');
  const [slaMedium, setSlaMedium] = useState('30');
  const [slaLow, setSlaLow] = useState('90');
  const [saving, setSaving] = useState(false);
  const [savingSla, setSavingSla] = useState(false);

  // Notifications & email alerts state
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [signInEmails, setSignInEmails] = useState(true);
  const [escalationEmails, setEscalationEmails] = useState(true);
  const [scanAlertEmails, setScanAlertEmails] = useState(true);
  const [alertSeverityThreshold, setAlertSeverityThreshold] = useState<'critical' | 'high' | 'medium' | 'low'>('high');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [slackWebhookInput, setSlackWebhookInput] = useState('');
  const [slackConfigured, setSlackConfigured] = useState(false);
  const [slackWebhookMasked, setSlackWebhookMasked] = useState('');
  const [emailProvider, setEmailProvider] = useState<{
    configured: boolean;
    provider: string;
    label: string;
    fromAddress: string | null;
    setupHint: string | null;
  } | null>(null);
  const [savingNotif, setSavingNotif] = useState(false);
  const [testingChannel, setTestingChannel] = useState<'email' | 'slack' | null>(null);
  const [testNotice, setTestNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const canEditSla = activeOrg?.role === 'admin' || activeOrg?.role === 'security_lead';

  useEffect(() => {
    if (activeOrg) {
      setOrgName(activeOrg.orgName);
      setIndustry(activeOrg.industry);
      setSizeBand(activeOrg.sizeBand);
    }
    if (user) {
      setUsername(user.username || '');
      setDisplayName(user.displayName);
      setJobTitle(user.jobTitle);
      setBio(user.bio || '');
    }
  }, [activeOrg, user]);

  useEffect(() => {
    if (!activeOrg) return;
    let active = true;
    void apiFetch('/api/security/org')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.organisation?.settingsJson) return;
        try {
          const parsed = JSON.parse(json.organisation.settingsJson) as {
            slaPolicy?: { critical?: number; high?: number; medium?: number; low?: number };
          };
          if (parsed.slaPolicy) {
            if (parsed.slaPolicy.critical) setSlaCritical(String(parsed.slaPolicy.critical));
            if (parsed.slaPolicy.high) setSlaHigh(String(parsed.slaPolicy.high));
            if (parsed.slaPolicy.medium) setSlaMedium(String(parsed.slaPolicy.medium));
            if (parsed.slaPolicy.low) setSlaLow(String(parsed.slaPolicy.low));
          }
        } catch {
          // ignore malformed json
        }
      })
      .catch(() => undefined);

    void apiFetch('/api/security/notifications/settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.settings) return;
        const s = json.settings;
        setEmailEnabled(s.emailEnabled !== false);
        setSignInEmails(s.signInEmails !== false);
        setEscalationEmails(s.escalationEmails !== false);
        setScanAlertEmails(s.scanAlertEmails !== false);
        if (s.alertSeverityThreshold) setAlertSeverityThreshold(s.alertSeverityThreshold);
        setRecipientEmail(s.recipientEmail || '');
        setSlackConfigured(Boolean(s.slackConfigured));
        setSlackWebhookMasked(s.slackWebhookMasked || '');
        if (json.emailProvider) setEmailProvider(json.emailProvider);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeOrg, apiFetch]);

  const handleSaveSla = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSla(true);
    try {
      const res = await apiFetch('/api/security/sla-policy', {
        method: 'PATCH',
        body: JSON.stringify({
          critical: Number(slaCritical),
          high: Number(slaHigh),
          medium: Number(slaMedium),
          low: Number(slaLow),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update SLA policy.');
      setSlaCritical(String(json.slaPolicy.critical));
      setSlaHigh(String(json.slaPolicy.high));
      setSlaMedium(String(json.slaPolicy.medium));
      setSlaLow(String(json.slaPolicy.low));
      onToast('SLA policy updated for future findings.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'SLA save failed.', 'error');
    } finally {
      setSavingSla(false);
    }
  };

  const handleSaveNotifications = async (e: FormEvent) => {
    e.preventDefault();
    setSavingNotif(true);
    setTestNotice(null);
    try {
      const payload: Record<string, unknown> = {
        emailEnabled,
        signInEmails,
        escalationEmails,
        scanAlertEmails,
        alertSeverityThreshold,
        recipientEmail: recipientEmail.trim(),
      };
      if (slackWebhookInput.trim()) {
        payload.slackWebhookUrl = slackWebhookInput.trim();
      }
      const res = await apiFetch('/api/security/notifications/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not save alert settings.');
      setSlackWebhookInput('');
      setSlackConfigured(Boolean(json.settings?.slackConfigured));
      setSlackWebhookMasked(json.settings?.slackWebhookMasked || '');
      if (json.emailProvider) setEmailProvider(json.emailProvider);
      onToast('Notification and email alert settings saved.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSavingNotif(false);
    }
  };

  const handleClearSlackWebhook = async () => {
    setSavingNotif(true);
    try {
      const res = await apiFetch('/api/security/notifications/settings', {
        method: 'PATCH',
        body: JSON.stringify({ clearSlackWebhook: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not remove Slack webhook.');
      setSlackConfigured(false);
      setSlackWebhookMasked('');
      onToast('Slack webhook removed.', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Remove failed.', 'error');
    } finally {
      setSavingNotif(false);
    }
  };

  const handleSendTestAlert = async (channel: 'email' | 'slack') => {
    setTestingChannel(channel);
    setTestNotice(null);
    try {
      const res = await apiFetch('/api/security/notifications/test', {
        method: 'POST',
        body: JSON.stringify({
          channel,
          ...(channel === 'email' && recipientEmail.trim() ? { recipientEmail: recipientEmail.trim() } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Test alert failed.');
      setTestNotice({ ok: Boolean(json.delivered), message: json.message || 'Done.' });
      onToast(json.message || 'Test processed.', json.delivered ? 'success' : 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Test alert failed.';
      setTestNotice({ ok: false, message: msg });
      onToast(msg, 'error');
    } finally {
      setTestingChannel(null);
    }
  };

  const handleSaveOrg = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/api/security/org', {
        method: 'PATCH',
        body: JSON.stringify({ name: orgName, industry, sizeBand }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update organisation.');
      await refreshProfile();
      onToast('Organisation settings saved.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, string> = { displayName, jobTitle, bio };
      if (username.trim()) {
        payload.username = username.trim().replace(/^@+/, '').toLowerCase();
      }
      const res = await apiFetch('/api/security/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not update profile.');
      await refreshProfile();
      onToast('Profile updated.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
          Organisation & Profile Settings
        </h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Manage company workspace details and your personal engineer profile.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSaveOrg}
          className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]"
        >
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Organisation Workspace
          </h2>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Company Name
            </label>
            <input
              type="text"
              required
              disabled={activeOrg?.role !== 'admin'}
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Industry
              </label>
              <input
                type="text"
                disabled={activeOrg?.role !== 'admin'}
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Team Size
              </label>
              <select
                disabled={activeOrg?.role !== 'admin'}
                value={sizeBand}
                onChange={(e) => setSizeBand(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              >
                <option value="1-10">1 - 10</option>
                <option value="11-50">11 - 50</option>
                <option value="51-250">51 - 250</option>
                <option value="250+">250+</option>
              </select>
            </div>
          </div>

          {activeOrg?.role === 'admin' ? (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>Save Workspace</span>
            </button>
          ) : (
            <p className="text-xs text-neutral-500">
              Only workspace Admins can edit organisation settings.
            </p>
          )}
        </form>

        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]"
        >
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Your Profile
          </h2>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Username
            </label>
            <div className="relative mt-1">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-sm font-bold text-neutral-400"
              >
                @
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) =>
                  setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                }
                placeholder="your_username"
                className="w-full rounded-xl border border-neutral-300 bg-white py-2 pr-3.5 pl-7 font-mono text-sm text-neutral-950 focus:border-[#1D4ED8] focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Email
            </label>
            <input
              type="text"
              disabled
              value={user?.email || user?.phoneNumber || 'Guest account'}
              className="mt-1 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-sm text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Display Name
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 focus:border-[#1D4ED8] focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Job Title
            </label>
            <input
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 focus:border-[#1D4ED8] focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Bio
            </label>
            <textarea
              rows={2}
              maxLength={280}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="A short line about what you work on"
              className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 focus:border-[#1D4ED8] focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA]"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>Save Profile</span>
          </button>
        </form>
      </div>

      {/* Phase 2 Configurable SLA Policy */}
      <form
        onSubmit={handleSaveSla}
        className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]"
      >
        <div>
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Remediation SLA Policy (Days to Fix)
          </h2>
          <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
            New findings automatically receive a due date based on severity. Anything past its due date is flagged Overdue in the Risk Inbox and Weekly Digest.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { id: 'sla-critical', label: 'Critical (days)', value: slaCritical, setter: setSlaCritical },
            { id: 'sla-high', label: 'High (days)', value: slaHigh, setter: setSlaHigh },
            { id: 'sla-medium', label: 'Medium (days)', value: slaMedium, setter: setSlaMedium },
            { id: 'sla-low', label: 'Low (days)', value: slaLow, setter: setSlaLow },
          ].map((field) => (
            <div key={field.id}>
              <label
                htmlFor={field.id}
                className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
              >
                {field.label}
              </label>
              <input
                id={field.id}
                type="number"
                min={1}
                max={365}
                required
                disabled={!canEditSla}
                value={field.value}
                onChange={(e) => field.setter(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 font-mono text-sm text-neutral-950 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>
          ))}
        </div>

        {canEditSla ? (
          <button
            type="submit"
            disabled={savingSla}
            className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950"
          >
            {savingSla ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>Save SLA Policy</span>
          </button>
        ) : (
          <p className="text-xs text-neutral-500">
            Only workspace Admins or Security Leads can change SLA targets.
          </p>
        )}
      </form>

      {/* Notifications, Sign-In Confirmation & Email Alerts */}
      <form
        onSubmit={handleSaveNotifications}
        className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5 dark:border-neutral-800 dark:bg-[#0F172A]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-neutral-950 dark:text-white">
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span>Notifications &amp; Email Alerts</span>
            </h2>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              Control sign-in confirmation emails, finding escalations, live scan alerts, and optional Slack webhook delivery.
            </p>
          </div>
          <span
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
              emailProvider?.configured
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
            }`}
          >
            {emailProvider?.configured
              ? `Email ready · ${emailProvider.label}`
              : 'Email provider setup needed'}
          </span>
        </div>

        {emailProvider && !emailProvider.configured && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <p className="font-semibold">In-app notifications are live. Outbound email needs a server secret:</p>
            <p className="mt-1">
              Add <code className="font-mono">RESEND_API_KEY</code> (recommended) or{' '}
              <code className="font-mono">SMTP_HOST</code>, <code className="font-mono">SMTP_USER</code>, and{' '}
              <code className="font-mono">SMTP_PASS</code> (plus optional <code className="font-mono">EMAIL_FROM</code>) in your server environment secrets to deliver real sign-in confirmation and security alert emails.
            </p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {[
            {
              id: 'notif-email-enabled',
              label: 'Enable email alerts',
              desc: 'Master switch for outbound emails from this workspace.',
              checked: emailEnabled,
              onChange: setEmailEnabled,
            },
            {
              id: 'notif-signin-emails',
              label: 'Sign-in confirmation emails',
              desc: 'Send an email & in-app notice whenever a member signs in.',
              checked: signInEmails,
              onChange: setSignInEmails,
            },
            {
              id: 'notif-escalation-emails',
              label: 'Finding escalation emails',
              desc: 'Email the manager immediately when a finding is escalated.',
              checked: escalationEmails,
              onChange: setEscalationEmails,
            },
            {
              id: 'notif-scan-emails',
              label: 'Live scan alerts',
              desc: 'Alert when a scan detects issues at or above the threshold.',
              checked: scanAlertEmails,
              onChange: setScanAlertEmails,
            },
          ].map((opt) => (
            <label
              key={opt.id}
              htmlFor={opt.id}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-neutral-200 p-3.5 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900/50"
            >
              <input
                id={opt.id}
                type="checkbox"
                disabled={!canEditSla}
                checked={opt.checked}
                onChange={(e) => opt.onChange(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#2563EB]"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-neutral-950 dark:text-white">
                  {opt.label}
                </span>
                <span className="mt-0.5 block text-[11px] text-neutral-500 dark:text-neutral-400">
                  {opt.desc}
                </span>
              </span>
            </label>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="alert-recipient"
              className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
            >
              Default alert recipient email (optional)
            </label>
            <input
              id="alert-recipient"
              type="email"
              disabled={!canEditSla}
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder={user?.email || 'security@company.com'}
              className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 disabled:opacity-60 focus:border-[#2563EB] focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA]"
            />
          </div>
          <div>
            <label
              htmlFor="alert-severity"
              className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
            >
              Scan alert severity threshold
            </label>
            <select
              id="alert-severity"
              disabled={!canEditSla}
              value={alertSeverityThreshold}
              onChange={(e) =>
                setAlertSeverityThreshold(e.target.value as 'critical' | 'high' | 'medium' | 'low')
              }
              className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            >
              <option value="critical">Critical only</option>
              <option value="high">High and Critical</option>
              <option value="medium">Medium and above</option>
              <option value="low">All findings (Low and above)</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="slack-webhook"
            className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
          >
            Slack Incoming Webhook URL (optional)
          </label>
          <div className="mt-1 flex flex-wrap gap-2">
            <input
              id="slack-webhook"
              type="url"
              disabled={!canEditSla}
              value={slackWebhookInput}
              onChange={(e) => setSlackWebhookInput(e.target.value)}
              placeholder={
                slackConfigured
                  ? `Saved: ${slackWebhookMasked}`
                  : 'https://hooks.slack.com/services/...'
              }
              className="min-w-0 flex-1 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 font-mono text-xs text-neutral-950 disabled:opacity-60 focus:border-[#2563EB] focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA]"
            />
            {slackConfigured && canEditSla && (
              <button
                type="button"
                disabled={savingNotif}
                onClick={() => void handleClearSlackWebhook()}
                className="rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
              >
                Remove
              </button>
            )}
          </div>
        </div>

        {testNotice && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
              testNotice.ok
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
            }`}
          >
            {testNotice.message}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {canEditSla && (
            <button
              type="submit"
              disabled={savingNotif}
              className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950"
            >
              {savingNotif ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>Save Alert Settings</span>
            </button>
          )}
          <button
            type="button"
            disabled={testingChannel !== null || activeOrg?.role === 'viewer'}
            onClick={() => void handleSendTestAlert('email')}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-neutral-900 hover:border-[#2563EB] hover:text-[#1D4ED8] disabled:opacity-50 dark:border-neutral-700 dark:bg-[#090D16] dark:text-neutral-100"
          >
            {testingChannel === 'email' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            <span>Send Test Email</span>
          </button>
          <button
            type="button"
            disabled={testingChannel !== null || !slackConfigured || activeOrg?.role === 'viewer'}
            onClick={() => void handleSendTestAlert('slack')}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-neutral-900 hover:border-[#2563EB] hover:text-[#1D4ED8] disabled:opacity-50 dark:border-neutral-700 dark:bg-[#090D16] dark:text-neutral-100"
          >
            {testingChannel === 'slack' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>Send Test Slack</span>
          </button>
        </div>
      </form>
    </div>
  );
}
