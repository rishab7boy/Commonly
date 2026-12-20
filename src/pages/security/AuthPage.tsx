import { useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2, LockKeyhole, Shield } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface AuthPageProps {
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function AuthPage({ onNavigate, onToast }: AuthPageProps) {
  const { signInGoogle, signInEmail, signUpEmail, authError } = useSecurityAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await signUpEmail(email, password, displayName);
        onToast('Account created. Setting up your security workspace.', 'success');
      } else {
        await signInEmail(email, password);
        onToast('Signed in to Commonly Security.', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setLocalError(msg);
      onToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setLocalError(null);
    setSubmitting(true);
    try {
      await signInGoogle();
      onToast('Signed in with Google.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setLocalError(msg);
      onToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#FAFAFA] px-4 py-12 dark:bg-[#090D16]">
      <div className="mx-auto w-full max-w-md space-y-6">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Commonly home</span>
        </button>

        <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 shadow-sm dark:border-neutral-800 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <BrandMark size={34} />
            <div>
              <h1 className="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
                Commonly Security
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Know your risks. Fix them before they become incidents.
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 rounded-xl border border-neutral-200 bg-neutral-50 p-1 dark:border-neutral-800 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => setMode('signin')}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                mode === 'signin'
                  ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-white'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                mode === 'signup'
                  ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-white'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Create account
            </button>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleGoogle()}
            className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800"
          >
            <Shield className="h-4 w-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
            <span>Continue with Google</span>
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-neutral-400">
            <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
            <span>or use work email</span>
            <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Work email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>

            {(localError || authError) && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                {localError || authError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{mode === 'signup' ? 'Create Security Account' : 'Sign In'}</span>
            </button>
          </form>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
            <p>
              Tokens are verified server-side and never written to localStorage. Each company workspace is strictly isolated in PostgreSQL.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
