import { useState, type FormEvent } from 'react';
import { Building2, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface OnboardingPageProps {
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function OnboardingPage({ onNavigate, onToast }: OnboardingPageProps) {
  const { apiFetch, refreshProfile, user, signOutUser } = useSecurityAuth();
  const [companyName, setCompanyName] = useState('');
  const [industry, setIndustry] = useState('SaaS / Software');
  const [sizeBand, setSizeBand] = useState('11-50');
  const [seedDemo, setSeedDemo] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/security/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          companyName,
          industry,
          sizeBand,
          seedDemo,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Could not create workspace.');
      }
      await refreshProfile();
      onToast(`Workspace "${body.organisation.name}" ready.`, 'success');
      onNavigate('/security');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Workspace creation failed.';
      setError(msg);
      onToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#FAFAFA] px-4 py-12 dark:bg-[#090D16]">
      <div className="mx-auto w-full max-w-xl rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 shadow-sm dark:border-neutral-800 dark:bg-[#0F172A]">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark size={32} />
            <div>
              <h1 className="text-xl font-bold text-neutral-950 dark:text-white">
                Set up your company workspace
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Signed in as {user?.username ? `@${user.username}` : user?.email || user?.phoneNumber || 'Guest'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOutUser().then(() => onNavigate('/'))}
            className="text-xs font-medium text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
          >
            Sign out
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Company or engineering organisation name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Acme Cloud Systems"
              className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Company type
              </label>
              <select
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              >
                <option>SaaS / Software</option>
                <option>Software Development Agency</option>
                <option>IT Services & Consulting</option>
                <option>FinTech / Payments</option>
                <option>Enterprise Technology</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Engineering team size
              </label>
              <select
                value={sizeBand}
                onChange={(e) => setSizeBand(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              >
                <option value="1-10">1 - 10 engineers</option>
                <option value="11-50">11 - 50 engineers</option>
                <option value="51-250">51 - 250 engineers</option>
                <option value="250+">250+ engineers</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Initial data mode
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSeedDemo(true)}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  seedDemo
                    ? 'border-neutral-950 bg-neutral-50 dark:border-white dark:bg-neutral-900'
                    : 'border-neutral-200 dark:border-neutral-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Sparkles className="h-4 w-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
                  {seedDemo && <CheckCircle2 className="h-4 w-4 text-neutral-950 dark:text-white" />}
                </div>
                <p className="mt-2 text-sm font-semibold text-neutral-950 dark:text-white">
                  Include Demonstration Mode
                </p>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  Adds 3 sample repositories with explicitly tagged DEMO Trivy & OSV findings so you can test workflows immediately.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSeedDemo(false)}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  !seedDemo
                    ? 'border-neutral-950 bg-neutral-50 dark:border-white dark:bg-neutral-900'
                    : 'border-neutral-200 dark:border-neutral-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Building2 className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
                  {!seedDemo && <CheckCircle2 className="h-4 w-4 text-neutral-950 dark:text-white" />}
                </div>
                <p className="mt-2 text-sm font-semibold text-neutral-950 dark:text-white">
                  Start clean workspace
                </p>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  Zero sample data. Connect your own GitHub repositories or import real Trivy / OSV-Scanner JSON results.
                </p>
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Launch Commonly</span>
          </button>
        </form>
      </div>
    </div>
  );
}
