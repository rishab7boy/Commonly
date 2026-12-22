import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  AVATAR_COLORS,
  ROLE_SUGGESTIONS,
  UserAvatar,
} from '../components/UserAvatar';
import { useSecurityAuth } from '../contexts/SecurityAuthContext';
import { formatProviderLabel, getFriendlyAuthError } from '../lib/firebase';
import type { AppRoute } from '../types/commonly';

interface ProfilePageProps {
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function ProfilePage({ onNavigate, onToast }: ProfilePageProps) {
  const {
    user,
    activeOrg,
    organisations,
    updateUserProfile,
    checkUsernameAvailability,
    sendResetEmail,
    signOutUser,
  } = useSecurityAuth();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [username, setUsername] = useState(user?.username || '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#E11D48');

  const [usernameState, setUsernameState] = useState<{
    checking: boolean;
    available: boolean;
    reason?: string;
  }>({ checking: false, available: true });

  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName || '');
    setUsername(user.username || '');
    setJobTitle(user.jobTitle || '');
    setBio(user.bio || '');
    setAvatarColor(user.avatarColor || '#E11D48');
  }, [user]);

  useEffect(() => {
    const cleaned = username.trim().replace(/^@+/, '').toLowerCase();
    if (!cleaned) {
      setUsernameState({ checking: false, available: false, reason: 'Username is required.' });
      return;
    }
    if (cleaned === user?.username) {
      setUsernameState({ checking: false, available: true });
      return;
    }

    let cancelled = false;
    setUsernameState((prev) => ({ ...prev, checking: true }));
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(cleaned).then((res) => {
        if (cancelled) return;
        setUsernameState({
          checking: false,
          available: res.available,
          reason: res.reason,
        });
      });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [checkUsernameAvailability, user?.username, username]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!usernameState.available && !usernameState.checking) {
      setError(usernameState.reason || 'Choose an available username.');
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile({
        username: username.trim().replace(/^@+/, '').toLowerCase(),
        displayName: displayName.trim(),
        jobTitle: jobTitle.trim() || 'Member',
        bio: bio.trim(),
        avatarColor,
      });
      onToast('Profile saved.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update profile.';
      setError(msg);
      onToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setSendingReset(true);
    try {
      await sendResetEmail(user.email);
      onToast(`Password reset link sent to ${user.email}.`, 'success');
    } catch (err) {
      onToast(getFriendlyAuthError(err).message, 'error');
    } finally {
      setSendingReset(false);
    }
  };

  const joinedLabel = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'Just joined';

  const inputClass =
    'mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-[#1D4ED8] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-neutral-950';

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
            Your Profile
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Manage your @username, display details, avatar style, and workspace links.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void signOutUser().then(() => onNavigate('/'))}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-950 transition-colors hover:bg-neutral-50 active:scale-[0.985] dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:hover:bg-neutral-900"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Profile summary card */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#111111]">
            <div className="flex items-center gap-4">
              <UserAvatar
                displayName={displayName || user?.displayName}
                username={username || user?.username}
                email={user?.email}
                color={avatarColor}
                size="xl"
              />
              <div className="min-w-0">
                <h2 className="truncate text-xl font-extrabold text-neutral-950 dark:text-white">
                  {displayName.trim() || user?.displayName || 'Commonly Member'}
                </h2>
                <p className="truncate font-mono text-sm font-bold text-[#1D4ED8] dark:text-[#60A5FA]">
                  @{username.trim().replace(/^@+/, '').toLowerCase() || user?.username || 'member'}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                  {jobTitle.trim() || user?.jobTitle || 'Member'}
                </p>
              </div>
            </div>

            {(bio.trim() || user?.bio) && (
              <p className="mt-4 rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
                {bio.trim() || user?.bio}
              </p>
            )}

            <dl className="mt-5 space-y-2.5 border-t border-neutral-200 pt-4 text-xs dark:border-neutral-800">
              <div className="flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-1.5 font-semibold text-neutral-500 dark:text-neutral-400">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign-in method</span>
                </dt>
                <dd className="font-bold text-neutral-950 dark:text-white">
                  {formatProviderLabel(user?.signInProvider)}
                </dd>
              </div>

              {user?.email && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-1.5 font-semibold text-neutral-500 dark:text-neutral-400">
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Email</span>
                  </dt>
                  <dd className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                    {user.email}
                  </dd>
                </div>
              )}

              {user?.phoneNumber && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-1.5 font-semibold text-neutral-500 dark:text-neutral-400">
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Phone</span>
                  </dt>
                  <dd className="font-mono font-medium text-neutral-900 dark:text-neutral-100">
                    {user.phoneNumber}
                  </dd>
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-1.5 font-semibold text-neutral-500 dark:text-neutral-400">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Member since</span>
                </dt>
                <dd className="font-medium text-neutral-900 dark:text-neutral-100">
                  {joinedLabel}
                </dd>
              </div>
            </dl>
          </div>

          {/* Quick next actions */}
          <div className="rounded-2xl border border-neutral-300 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-[#0F172A]">
            <h3 className="flex items-center gap-2 text-sm font-bold text-neutral-950 dark:text-white">
              <Building2 className="h-4 w-4 text-[#E11D48] dark:text-[#FB7185]" aria-hidden="true" />
              <span>Your Workspace</span>
            </h3>
            {activeOrg ? (
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Active: <strong className="text-neutral-950 dark:text-white">{activeOrg.orgName}</strong> ({activeOrg.role})
                {organisations.length > 1 ? ` · ${organisations.length} total workspaces` : ''}
              </p>
            ) : (
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Create a company workspace to unlock team features, dashboards, and shared tracking.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate(activeOrg ? '/security' : '/onboarding')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-neutral-950 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-neutral-800 active:scale-[0.985] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <span>{activeOrg ? 'Open Dashboard' : 'Set Up Workspace'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/workspace')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-950 transition-colors hover:bg-neutral-50 active:scale-[0.985] dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800"
              >
                <span>Business Tools</span>
              </button>
            </div>
            {user?.email && user?.signInProvider === 'password' && (
              <button
                type="button"
                disabled={sendingReset}
                onClick={() => void handlePasswordReset()}
                className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#1D4ED8] hover:underline disabled:opacity-60 dark:text-[#60A5FA]"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{sendingReset ? 'Sending reset link...' : 'Send password reset email'}</span>
              </button>
            )}
          </div>
        </aside>

        {/* Edit Profile form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 rounded-2xl border-2 border-neutral-950 bg-white p-6 space-y-5 dark:border-neutral-700 dark:bg-[#0F172A]"
        >
          <h2 className="text-lg font-extrabold text-neutral-950 dark:text-white">
            Edit Profile
          </h2>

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

          <div className="grid gap-4 sm:grid-cols-2">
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
                  className="w-full rounded-xl border border-neutral-300 bg-white py-2.5 pr-9 pl-8 font-mono text-sm font-semibold text-neutral-950 focus:border-[#1D4ED8] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-neutral-950"
                />
                <span className="absolute top-1/2 right-3 -translate-y-1/2">
                  {usernameState.checking ? (
                    <Loader2 className="h-4 w-4 animate-spin text-neutral-400" />
                  ) : usernameState.available ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                  )}
                </span>
              </div>
              {usernameState.reason && !usernameState.checking && (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  {usernameState.reason}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Display name
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
              Role or title
            </label>
            <input
              type="text"
              maxLength={80}
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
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
                      : 'border-neutral-300 bg-neutral-50 text-neutral-700 hover:border-[#1D4ED8] dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Bio
              </label>
              <span className="text-[11px] text-neutral-400">{bio.length}/280</span>
            </div>
            <textarea
              rows={3}
              maxLength={280}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell teammates what you work on..."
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
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 active:scale-[0.985] disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>Save Changes</span>
          </button>
        </form>
      </div>
    </div>
  );
}
