import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  RefreshCw,
  Smartphone,
  Sparkles,
  UserRound,
} from 'lucide-react';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { BrandMark } from '../../components/BrandMark';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import {
  createPhoneRecaptcha,
  getFriendlyAuthError,
  getPendingMagicLinkEmail,
  isMagicLinkUrl,
  normalizePhoneE164,
  type FriendlyAuthError,
} from '../../lib/firebase';
import type { AppRoute } from '../../types/commonly';

interface AuthPageProps {
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type EmailMode = 'signin' | 'signup' | 'reset';
type AuthMethodTab = 'password' | 'magic' | 'phone';

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
    </svg>
  );
}

function GitHubGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a10.95 10.95 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

function MicrosoftGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <rect x="2" y="2" width="9.5" height="9.5" fill="#F25022" />
      <rect x="12.5" y="2" width="9.5" height="9.5" fill="#7FBA00" />
      <rect x="2" y="12.5" width="9.5" height="9.5" fill="#00A4EF" />
      <rect x="12.5" y="12.5" width="9.5" height="9.5" fill="#FFB900" />
    </svg>
  );
}

function AppleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M16.36 12.7c.02-2.06 1.68-3.05 1.76-3.1-.96-1.4-2.45-1.59-2.98-1.61-1.26-.13-2.47.74-3.11.74-.64 0-1.64-.72-2.69-.7-1.39.02-2.67.81-3.38 2.05-1.44 2.5-.37 6.2 1.03 8.23.69 1 1.51 2.12 2.58 2.08 1.04-.04 1.43-.67 2.68-.67 1.25 0 1.61.67 2.7.65 1.12-.02 1.82-1.01 2.5-2.02.79-1.15 1.11-2.27 1.13-2.33-.02-.01-2.2-.85-2.22-3.32ZM14.32 6.62c.57-.69.96-1.65.85-2.61-.82.03-1.82.55-2.41 1.24-.52.6-.98 1.58-.86 2.51.92.07 1.85-.46 2.42-1.14Z" />
    </svg>
  );
}

export function AuthPage({ onNavigate, onToast }: AuthPageProps) {
  const {
    firebaseUser,
    signInGoogle,
    signInGithub,
    signInMicrosoft,
    signInApple,
    signInGuest,
    signInEmail,
    signUpEmail,
    sendEmailMagicLink,
    finishEmailMagicLink,
    startPhoneSignIn,
    sendResetEmail,
    refreshProfile,
    clearAuthError,
    authError,
  } = useSecurityAuth();

  const [methodTab, setMethodTab] = useState<AuthMethodTab>('password');
  const [mode, setMode] = useState<EmailMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Magic link states
  const [magicEmail, setMagicEmail] = useState('');
  const [magicSent, setMagicSent] = useState(false);
  const [awaitingMagicEmailConfirm, setAwaitingMagicEmailConfirm] = useState(false);

  // Phone OTP states
  const [phoneCountryCode, setPhoneCountryCode] = useState('+91');
  const [phoneLocal, setPhoneLocal] = useState('');
  const [sentPhoneE164, setSentPhoneE164] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [phoneStage, setPhoneStage] = useState<'idle' | 'verifying' | 'sending'>('idle');
  const [recaptchaMountKey, setRecaptchaMountKey] = useState(0);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [activeProvider, setActiveProvider] = useState<string | null>(null);
  const [localError, setLocalError] = useState<FriendlyAuthError | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);

  // Auto-detect incoming passwordless email link
  useEffect(() => {
    if (!isMagicLinkUrl()) return;
    const saved = getPendingMagicLinkEmail();
    if (saved) {
      setSubmitting(true);
      setActiveProvider('magic');
      void finishEmailMagicLink(saved)
        .then(() => {
          onToast('Signed in via email magic link.', 'success');
        })
        .catch((err) => {
          const friendly = getFriendlyAuthError(err, 'Email Magic Link');
          setLocalError(friendly);
          setAwaitingMagicEmailConfirm(true);
          setMethodTab('magic');
          onToast(friendly.message, 'error');
        })
        .finally(() => {
          setSubmitting(false);
          setActiveProvider(null);
        });
    } else {
      setMethodTab('magic');
      setAwaitingMagicEmailConfirm(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const destroyRecaptcha = () => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // ignore
      }
      recaptchaRef.current = null;
    }
    // Remount a pristine empty container node so Firebase never binds to a stale widget
    setRecaptchaMountKey((prev) => prev + 1);
  };

  // Cleanup reCAPTCHA verifier on unmount
  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaRef.current = null;
      }
    };
  }, []);

  // Resend SMS cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  const clearFeedback = () => {
    setLocalError(null);
    clearAuthError();
    setResetSent(false);
    setMagicSent(false);
  };

  const handleCopyDomain = async (domain: string) => {
    try {
      await navigator.clipboard.writeText(domain);
      setCopiedDomain(true);
      onToast(`Copied ${domain}`, 'success');
      window.setTimeout(() => setCopiedDomain(false), 1800);
    } catch {
      onToast('Select and copy the domain shown above.', 'info');
    }
  };

  const handleProvider = async (
    key: 'google' | 'github' | 'microsoft' | 'apple' | 'guest',
    label: string,
    fn: () => Promise<void>
  ) => {
    clearFeedback();
    setSubmitting(true);
    setActiveProvider(key);
    try {
      await fn();
      onToast(
        key === 'guest' ? 'Signed in as guest. Create your username next.' : `Signed in with ${label}.`,
        'success'
      );
    } catch (err) {
      const friendly = getFriendlyAuthError(err, key === 'guest' ? 'Guest sign-in' : label);
      setLocalError(friendly);
      onToast(friendly.message, 'error');
    } finally {
      setSubmitting(false);
      setActiveProvider(null);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setSubmitting(true);
    setActiveProvider('password');
    try {
      if (mode === 'reset') {
        await sendResetEmail(email);
        setResetSent(true);
        onToast('Password reset link sent to your email.', 'success');
      } else if (mode === 'signup') {
        await signUpEmail(email, password, displayName);
        onToast('Account created. Let’s set up your username profile.', 'success');
      } else {
        await signInEmail(email, password);
        onToast('Signed in to Commonly.', 'success');
      }
    } catch (err) {
      const friendly = getFriendlyAuthError(
        err,
        mode === 'reset' ? 'Password reset' : 'Email & Password'
      );
      setLocalError(friendly);
      onToast(friendly.message, 'error');
    } finally {
      setSubmitting(false);
      setActiveProvider(null);
    }
  };

  const handleMagicLinkSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setSubmitting(true);
    setActiveProvider('magic');
    try {
      if (awaitingMagicEmailConfirm) {
        await finishEmailMagicLink(magicEmail);
        setAwaitingMagicEmailConfirm(false);
        onToast('Signed in via email magic link.', 'success');
      } else {
        await sendEmailMagicLink(magicEmail);
        setMagicSent(true);
        onToast('Magic sign-in link sent. Check your inbox.', 'success');
      }
    } catch (err) {
      const friendly = getFriendlyAuthError(err, 'Email Magic Link');
      setLocalError(friendly);
      onToast(friendly.message, 'error');
    } finally {
      setSubmitting(false);
      setActiveProvider(null);
    }
  };

  const normalizedPhone = normalizePhoneE164(phoneCountryCode, phoneLocal);

  const sendOtpToNormalizedPhone = async () => {
    clearFeedback();
    const digitsOnly = normalizedPhone.replace(/[^\d]/g, '');
    if (digitsOnly.length < 8 || digitsOnly.length > 15) {
      setLocalError({
        code: 'auth/invalid-phone-number',
        message: 'Enter a valid phone number with country code (for example +919876543210).',
      });
      return;
    }
    const container = recaptchaContainerRef.current;
    if (!container) {
      setLocalError({
        code: 'auth/captcha-check-failed',
        message: 'Verification widget is not ready yet. Please click Send SMS Code again.',
      });
      return;
    }

    setSubmitting(true);
    setActiveProvider('phone');
    setPhoneStage('verifying');
    try {
      let verifier = recaptchaRef.current;
      if (!verifier) {
        verifier = createPhoneRecaptcha(container, {
          size: 'invisible',
          onExpired: () => {
            destroyRecaptcha();
          },
        });
        recaptchaRef.current = verifier;
        await verifier.render();
      }
      setPhoneStage('sending');
      const result = await startPhoneSignIn(normalizedPhone, verifier);
      setConfirmationResult(result);
      setSentPhoneE164(normalizedPhone);
      setResendCooldown(30);
      onToast(`Verification code sent to ${normalizedPhone}.`, 'success');
    } catch (err) {
      const friendly = getFriendlyAuthError(err, 'Phone SMS');
      setLocalError(friendly);
      onToast(friendly.message, 'error');
      destroyRecaptcha();
    } finally {
      setPhoneStage('idle');
      setSubmitting(false);
      setActiveProvider(null);
    }
  };

  const handleSendPhoneCode = async (e: FormEvent) => {
    e.preventDefault();
    await sendOtpToNormalizedPhone();
  };

  const handleVerifyPhoneOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;
    clearFeedback();
    setSubmitting(true);
    setActiveProvider('phone');
    try {
      await confirmationResult.confirm(otpCode.trim());
      onToast('Phone verified! Let’s set up your username profile.', 'success');
    } catch (err) {
      const friendly = getFriendlyAuthError(err, 'Phone SMS');
      setLocalError(friendly);
      onToast(friendly.message, 'error');
    } finally {
      setSubmitting(false);
      setActiveProvider(null);
    }
  };

  const activeErrorMessage = localError?.message || authError;

  const inputClass =
    'mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 transition-colors placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-neutral-300';

  const primaryBtnClass =
    'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200';

  const ssoBtnClass =
    'flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-900 transition-colors hover:border-neutral-300 hover:bg-neutral-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-100 dark:hover:border-neutral-700 dark:hover:bg-neutral-900';

  const headingTitle =
    mode === 'reset'
      ? 'Reset your password'
      : mode === 'signup'
        ? 'Create your account'
        : 'Sign in to Commonly';

  const headingSubtitle =
    mode === 'reset'
      ? 'Enter your email and we will send a reset link.'
      : mode === 'signup'
        ? 'Start your workspace and choose a unique @username next.'
        : 'Access your risks, playbooks, documents, and team workspace.';

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#F7F7F5] px-4 py-10 dark:bg-[#0A0A0A]">
      <div className="mx-auto w-full max-w-[440px] space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 text-xs font-medium text-neutral-600 transition-colors hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Commonly</span>
          </button>
          <span className="text-[11px] font-medium tracking-wide text-neutral-500 dark:text-neutral-400">
            Secure Workspace
          </span>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8 dark:border-neutral-800 dark:bg-[#111111]">
          {/* Header */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <BrandMark size={28} />
              <span className="text-sm font-bold tracking-[0.14em] text-neutral-950 dark:text-white">
                COMMONLY
              </span>
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
                {headingTitle}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                {headingSubtitle}
              </p>
            </div>
          </div>

          {/* Primary Sign In / Create Account segmented toggle */}
          {methodTab === 'password' && mode !== 'reset' && (
            <div
              role="tablist"
              aria-label="Account mode"
              className="mt-5 grid grid-cols-2 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-900"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => {
                  setMode('signin');
                  clearFeedback();
                }}
                className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'signin'
                    ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => {
                  setMode('signup');
                  clearFeedback();
                }}
                className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                Create account
              </button>
            </div>
          )}

          {/* One-click SSO providers */}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleProvider('google', 'Google', signInGoogle)}
              className={ssoBtnClass}
            >
              {activeProvider === 'google' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GoogleGlyph />
              )}
              <span>Google</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleProvider('github', 'GitHub', signInGithub)}
              className={ssoBtnClass}
            >
              {activeProvider === 'github' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GitHubGlyph />
              )}
              <span>GitHub</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleProvider('microsoft', 'Microsoft', signInMicrosoft)}
              className={ssoBtnClass}
            >
              {activeProvider === 'microsoft' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MicrosoftGlyph />
              )}
              <span>Microsoft</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleProvider('apple', 'Apple', signInApple)}
              className={ssoBtnClass}
            >
              {activeProvider === 'apple' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <AppleGlyph />
              )}
              <span>Apple</span>
            </button>
          </div>

          <div className="my-5 flex items-center gap-3 text-[11px] font-medium text-neutral-400 dark:text-neutral-500">
            <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
            <span>or continue with</span>
            <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
          </div>

          {/* Sign-in method tabs */}
          <div className="grid grid-cols-3 rounded-xl border border-neutral-200 bg-neutral-50 p-1 dark:border-neutral-800 dark:bg-neutral-900">
            {(
              [
                { id: 'password', label: 'Email', icon: Mail },
                { id: 'magic', label: 'Magic link', icon: Sparkles },
                { id: 'phone', label: 'Phone SMS', icon: Smartphone },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = methodTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id !== 'phone' && methodTab === 'phone') {
                      destroyRecaptcha();
                    }
                    setMethodTab(tab.id);
                    clearFeedback();
                  }}
                  className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                      : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* METHOD 1: Email & Password */}
          {methodTab === 'password' && (
            <div className="mt-5">
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-fullname"
                      className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                    >
                      Full name
                    </label>
                    <input
                      id="auth-fullname"
                      type="text"
                      required
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Rivera"
                      className={inputClass}
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                  >
                    Work email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className={inputClass}
                  />
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                      >
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            clearFeedback();
                          }}
                          className="text-xs font-medium text-neutral-600 underline-offset-2 hover:text-neutral-950 hover:underline dark:text-neutral-400 dark:hover:text-white"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative mt-1.5">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'signup' ? 'Create a password (min. 6 characters)' : 'Enter your password'}
                        className="w-full rounded-xl border border-neutral-300 bg-white py-2.5 pr-10 pl-3.5 text-sm text-neutral-950 transition-colors placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-neutral-300"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-neutral-500 transition-colors hover:text-neutral-950 dark:hover:text-white"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {resetSent && (
                  <p
                    role="status"
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                  >
                    Reset link sent. Check your inbox (and spam folder), then return to sign in.
                  </p>
                )}

                <button type="submit" disabled={submitting} className={primaryBtnClass}>
                  {activeProvider === 'password' && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {mode === 'reset'
                      ? 'Send reset link'
                      : mode === 'signup'
                        ? 'Create account'
                        : 'Sign in'}
                  </span>
                </button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      clearFeedback();
                    }}
                    className="w-full text-center text-xs font-medium text-neutral-600 transition-colors hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
                  >
                    Back to sign in
                  </button>
                )}
              </form>
            </div>
          )}

          {/* METHOD 2: Passwordless Email Magic Link */}
          {methodTab === 'magic' && (
            <form onSubmit={handleMagicLinkSubmit} className="mt-5 space-y-4">
              <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                {awaitingMagicEmailConfirm
                  ? 'Confirm the email address that received this link to finish signing in.'
                  : 'We will email you a one-click link to sign in or create your account without a password.'}
              </p>

              <div>
                <label
                  htmlFor="auth-magic-email"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Work email
                </label>
                <input
                  id="auth-magic-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={magicEmail}
                  onChange={(e) => setMagicEmail(e.target.value)}
                  placeholder="you@company.com"
                  className={inputClass}
                />
              </div>

              {magicSent && (
                <p
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                >
                  Magic link sent to {magicEmail}. Open the email in this browser to sign in.
                </p>
              )}

              <button type="submit" disabled={submitting} className={primaryBtnClass}>
                {activeProvider === 'magic' && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{awaitingMagicEmailConfirm ? 'Finish sign-in' : 'Send magic link'}</span>
              </button>
            </form>
          )}

          {/* METHOD 3: Phone Number SMS OTP */}
          {methodTab === 'phone' && (
            <div className="mt-5 space-y-4">
              {!confirmationResult ? (
                <form onSubmit={handleSendPhoneCode} className="space-y-4">
                  <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                    Sign in with a 6-digit SMS verification code sent to your mobile number.
                  </p>
                  <div>
                    <label
                      htmlFor="auth-phone-local"
                      className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                    >
                      Mobile number
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <select
                        value={phoneCountryCode}
                        onChange={(e) => setPhoneCountryCode(e.target.value)}
                        aria-label="Country code"
                        className="w-24 rounded-xl border border-neutral-300 bg-white px-2 py-2.5 text-sm font-medium text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-neutral-300"
                      >
                        <option value="+91">IN +91</option>
                        <option value="+1">US +1</option>
                        <option value="+44">UK +44</option>
                        <option value="+61">AU +61</option>
                        <option value="+65">SG +65</option>
                        <option value="+971">AE +971</option>
                        <option value="+49">DE +49</option>
                      </select>
                      <input
                        id="auth-phone-local"
                        type="tel"
                        required
                        autoComplete="tel"
                        value={phoneLocal}
                        onChange={(e) => setPhoneLocal(e.target.value)}
                        placeholder="9876543210"
                        className="flex-1 rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-neutral-300"
                      />
                    </div>
                    {normalizedPhone && (
                      <p className="mt-1.5 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                        Code will be sent to <span className="text-neutral-900 dark:text-neutral-200">{normalizedPhone}</span>
                      </p>
                    )}
                  </div>
                  <button type="submit" disabled={submitting} className={primaryBtnClass}>
                    {activeProvider === 'phone' && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {phoneStage === 'verifying'
                        ? 'Verifying...'
                        : phoneStage === 'sending'
                          ? 'Sending code...'
                          : 'Send SMS code'}
                    </span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyPhoneOtp} className="space-y-4">
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    Enter the 6-digit code sent to{' '}
                    <strong className="font-mono text-neutral-950 dark:text-white">
                      {sentPhoneE164 || normalizedPhone}
                    </strong>
                    .
                  </p>
                  <div>
                    <label
                      htmlFor="auth-otp-code"
                      className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                    >
                      Verification code
                    </label>
                    <input
                      id="auth-otp-code"
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, ''))}
                      placeholder="123456"
                      className={`${inputClass} font-mono tracking-[0.25em] text-center text-base`}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || otpCode.length < 6}
                    className={primaryBtnClass}
                  >
                    {activeProvider === 'phone' && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Verify &amp; continue</span>
                  </button>
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      disabled={submitting || resendCooldown > 0}
                      onClick={() => void sendOtpToNormalizedPhone()}
                      className="font-medium text-neutral-900 underline underline-offset-2 disabled:text-neutral-400 disabled:no-underline dark:text-neutral-200"
                    >
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmationResult(null);
                        setSentPhoneE164('');
                        setOtpCode('');
                        setResendCooldown(0);
                        destroyRecaptcha();
                        clearFeedback();
                      }}
                      className="font-medium text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
                    >
                      Change number
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Persistent pristine reCAPTCHA mount node outside conditional tab unmounts */}
          <div key={recaptchaMountKey} ref={recaptchaContainerRef} className="mt-1" />

          {/* Error alert */}
          {activeErrorMessage && (
            <div
              role="alert"
              className="mt-4 space-y-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
            >
              <p>{activeErrorMessage}</p>
              {localError?.code && localError.code !== 'auth/unknown' && (
                <p className="font-mono text-[10px] text-red-700/80 dark:text-red-300/80">
                  Error code: {localError.code}
                </p>
              )}
              {localError?.unauthorizedDomain && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <code className="break-all rounded border border-red-200 bg-white px-2 py-1 font-mono text-[11px] text-neutral-900 dark:border-red-900 dark:bg-neutral-950 dark:text-white">
                    {localError.unauthorizedDomain}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyDomain(localError.unauthorizedDomain!)}
                    className="inline-flex items-center gap-1 rounded-lg bg-neutral-950 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
                  >
                    {copiedDomain ? (
                      <>
                        <Check className="h-3 w-3" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy domain</span>
                      </>
                    )}
                  </button>
                </div>
              )}
              {firebaseUser && (
                <button
                  type="button"
                  onClick={() => void refreshProfile()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-neutral-900 dark:text-red-200"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Retry workspace sync</span>
                </button>
              )}
            </div>
          )}

          {/* Guest option */}
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleProvider('guest', 'Guest', signInGuest)}
            className="mt-4 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-transparent text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-neutral-950 disabled:opacity-60 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white"
          >
            {activeProvider === 'guest' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Continue as guest</span>
          </button>

          <div className="mt-5 flex items-start gap-2.5 border-t border-neutral-200 pt-4 text-[11px] leading-relaxed text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-700 dark:text-neutral-300" aria-hidden="true" />
            <p>
              Tokens are verified server-side and never written to localStorage. Account data is stored in PostgreSQL.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
