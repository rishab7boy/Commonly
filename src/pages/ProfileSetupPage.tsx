import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  LogOut,
  XCircle,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import {
  AVATAR_COLORS,
  ROLE_SUGGESTIONS,
  UserAvatar,
  suggestUsername,
} from '../components/UserAvatar';
import { useSecurityAuth } from '../contexts/SecurityAuthContext';
import { formatProviderLabel } from '../lib/firebase';
import type { AppRoute } from '../types/commonly';

interface ProfileSetupPageProps {
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function ProfileSetupPage({ onNavigate, onToast }: ProfileSetupPageProps) {
  const {
    user,
    activeOrg,
    updateUserProfile,
    checkUsernameAvailability,
    signOutUser,
  } = useSecurityAuth();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [username, setUsername] = useState(
    user?.username || suggestUsername(user?.displayName, user?.email)
  );
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || 'Developer');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#E11D48');

  const [usernameState, setUsernameState] = useState<{
    checking: boolean;
    valid: boolean;
    available: boolean;
    reason?: string;
  }>({ checking: false, valid: false, available: false });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setDisplayName((prev) => prev || user.displayName || '');
    setUsername((prev) => prev || user.username || suggestUsername(user.displayName, user.email));
    setJobTitle((prev) => prev || user.jobTitle || 'Developer');
    setBio((prev) => prev || user.bio || '');
    if (user.avatarColor) setAvatarColor(user.avatarColor);
  }, [user]);

  useEffect(() => {
    const cleaned = username.trim().replace(/^@+/, '').toLowerCase();
    if (!cleaned) {
      setUsernameState({ checking: false, valid: false, available: false, reason: 'Pick a username.' });
      return;
    }

    let cancelled = false;
    setUsernameState((prev) => ({ ...prev, checking: true }));
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(cleaned).then((res) => {
        if (cancelled) return;
        setUsernameState({
          checking: false,
          valid: res.valid,
          available: res.available,
          reason: res.reason,
        });
      });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [checkUsernameAvailability, username]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!usernameState.available && !usernameState.checking) {
      setError(usernameState.reason || 'Please choose an available username.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateUserProfile({
        username: username.trim().replace(/^@+/, '').toLowerCase(),
        displayName: displayName.trim(),
        jobTitle: jobTitle.trim() || 'Member',
        bio: bio.trim(),
        avatarColor,
      });
      onToast(`Welcome, @${updated.username}! Your profile is ready.`, 'success');
      onNavigate(activeOrg ? '/profile' : '/profile');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save your profile.';
      setError(message);
      onToast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-[#1D4ED8] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-neutral-950';

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#F7F7F5] px-4 py-10 dark:bg-[#0A0A0A]">
      <div className="mx-auto w-full max-w-xl">
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8 dark:border-neutral-800 dark:bg-[#111111]">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <BrandMark size={32} />
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
                  Create your Commonly profile
                </h1>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Signed in via {formatProviderLabel(user?.signInProvider)}
                  {user?.email ? ` · ${user.email}` : user?.phoneNumber ? ` · ${user.phoneNumber}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOutUser().then(() => onNavigate('/'))}
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:border-neutral-400 hover:text-neutral-950 dark:border-neutral-700 dark:text-neutral-300 dark:hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>

          {/* Live profile card preview */}
          <div className="mt-6 flex items-center gap-4 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-900">
            <UserAvatar
              displayName={displayName}
              username={username}
              email={user?.email}
              color={avatarColor}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-extrabold text-neutral-950 dark:text-white">
                {displayName.trim() || 'Your Name'}
              </p>
              <p className="truncate font-mono text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                @{username.trim().replace(/^@+/, '').toLowerCase() || 'username'}
              </p>
              <p className="mt-0.5 truncate text-xs text-neutral-600 dark:text-neutral-400">
                {jobTitle.trim() || 'Member'}
                {bio.trim() ? ` · ${bio.trim()}` : ''}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {/* Avatar color swatches */}
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Avatar color
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {AVATAR_COLORS.map((swatch) => {
                  const selected = avatarColor.toUpperCase() === swatch.hex.toUpperCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => setAvatarColor(swatch.hex)}
                      title={swatch.name}
                      aria-label={`Choose ${swatch.name} avatar color`}
                      aria-pressed={selected}
                      style={{ backgroundColor: swatch.hex }}
                      className={`h-8 w-8 rounded-xl border-2 transition-transform ${
                        selected
                          ? 'scale-110 border-neutral-950 ring-2 ring-[#E11D48] ring-offset-2 dark:border-white dark:ring-offset-[#0F172A]'
                          : 'border-white/70 opacity-85 hover:opacity-100 hover:scale-105'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Username field with live check */}
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Username
              </label>
              <div className="relative mt-1">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm font-bold text-neutral-400"
                >
                  @
                </span>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={24}
                  value={username}
                  onChange={(e) =>
                    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                  }
                  placeholder="alex_rivera"
                  autoComplete="username"
                  className="w-full rounded-xl border border-neutral-300 bg-white py-2.5 pr-10 pl-8 font-mono text-sm font-semibold text-neutral-950 focus:border-[#1D4ED8] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-neutral-950"
                />
                <span className="absolute top-1/2 right-3 -translate-y-1/2">
                  {usernameState.checking ? (
                    <Loader2 className="h-4 w-4 animate-spin text-neutral-400" />
                  ) : usernameState.available ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : username.trim().length > 0 ? (
                    <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                  ) : null}
                </span>
              </div>
              <p
                className={`mt-1 text-[11px] font-medium ${
                  usernameState.checking
                    ? 'text-neutral-500'
                    : usernameState.available
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : usernameState.reason
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {usernameState.checking
                  ? 'Checking availability...'
                  : usernameState.available
                    ? `@${username} is available!`
                    : usernameState.reason || '3-24 chars: lowercase letters, numbers, underscores.'}
              </p>
            </div>

            {/* Display Name */}
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Full name / Display name
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Alex Rivera"
                className={inputClass}
              />
            </div>

            {/* Role / Job title with quick chips */}
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Role or focus
              </label>
              <input
                type="text"
                maxLength={80}
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Founder, Developer, Student..."
                className={inputClass}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ROLE_SUGGESTIONS.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setJobTitle(role)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      jobTitle === role
                        ? 'border-[#E11D48] bg-[#E11D48] text-white'
                        : 'border-neutral-300 bg-neutral-50 text-neutral-700 hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-[#60A5FA]'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>

            {/* Short Bio */}
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  Short bio <span className="font-normal text-neutral-400">(optional)</span>
                </label>
                <span className="text-[11px] text-neutral-400">{bio.length}/280</span>
              </div>
              <textarea
                rows={2}
                maxLength={280}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="What are you building or working on with Commonly?"
                className={inputClass}
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving || usernameState.checking || !usernameState.available}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 active:scale-[0.99] disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <span>Save Profile & Continue</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
