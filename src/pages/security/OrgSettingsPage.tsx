import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Save } from 'lucide-react';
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
  const [saving, setSaving] = useState(false);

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
    </div>
  );
}
