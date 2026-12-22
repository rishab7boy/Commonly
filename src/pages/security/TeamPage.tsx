import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Loader2, UserPlus } from 'lucide-react';
import { StatusTag } from '../../components/security/SecurityIndicators';
import { useSecurityAuth, type WorkspaceRole } from '../../contexts/SecurityAuthContext';
import { RoleBadge } from '../../components/security/SecurityIndicators';

interface MemberRow {
  membershipId: number;
  userId: number | null;
  invitedEmail: string;
  role: WorkspaceRole;
  status: string;
  displayName: string | null;
  jobTitle: string | null;
  createdAt: string;
}

interface AuditRow {
  id: number;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  createdAt: string;
}

const ROLE_OPTIONS: Array<{ value: WorkspaceRole; label: string; summary: string }> = [
  {
    value: 'admin',
    label: 'Admin',
    summary: 'Full access, team/roles, workspace settings, delete workspace, SLA policy, accept risk.',
  },
  {
    value: 'security_lead',
    label: 'Security Lead',
    summary: 'Triage, assign, SLA policy, escalate, approve accepted risk, Answer Library, compliance.',
  },
  {
    value: 'engineer',
    label: 'Engineer',
    summary: 'Work on findings, update status, complete playbooks, comment, upload scans, draft answers.',
  },
  {
    value: 'viewer',
    label: 'Viewer',
    summary: 'Read-only access to dashboards, Risk Inbox, digest, compliance prep, and audit logs.',
  },
];

function normalizeRole(role: string): WorkspaceRole {
  if (role === 'admin' || role === 'security_lead' || role === 'engineer' || role === 'viewer') {
    return role;
  }
  return 'engineer';
}

export function TeamPage({
  onToast,
}: {
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { apiFetch, activeOrg } = useSecurityAuth();
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>('engineer');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [mRes, aRes] = await Promise.all([
      apiFetch('/api/security/team'),
      apiFetch('/api/security/audit-logs'),
    ]);
    if (mRes.ok) {
      const mJson = await mRes.json();
      setMembers(
        (mJson.members ?? []).map((m: MemberRow) => ({ ...m, role: normalizeRole(m.role) }))
      );
    }
    if (aRes.ok) {
      const aJson = await aRes.json();
      setAuditLogs(aJson.logs ?? []);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (activeOrg) void load();
  }, [activeOrg, load]);

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch('/api/security/team/invite', {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not invite member.');
      setInviteEmail('');
      onToast('Team invitation recorded. Access activates automatically when they sign in.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invite failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (membershipId: number, role: WorkspaceRole) => {
    try {
      const res = await apiFetch(`/api/security/team/${membershipId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Role update failed.');
      onToast('Member role updated.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
          Team & Access Control
        </h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Permissions for Admin, Security Lead, Engineer, and Viewer are enforced on the server for every API request — never only hidden in the UI.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ROLE_OPTIONS.map((r) => (
          <div
            key={r.value}
            className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#0F172A]"
          >
            <RoleBadge role={r.value} />
            <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
              {r.summary}
            </p>
          </div>
        ))}
      </div>

      {activeOrg?.role === 'admin' && (
        <form
          onSubmit={handleInvite}
          className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]"
        >
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Invite Team Member
          </h2>
          <div className="flex flex-wrap gap-3">
            <label htmlFor="invite-email" className="sr-only">Member email</label>
            <input
              id="invite-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="engineer@company.com"
              className="flex-1 min-w-[220px] rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
            <label htmlFor="invite-role" className="sr-only">Member role</label>
            <select
              id="invite-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(normalizeRole(e.target.value))}
              className="rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              <span>Invite</span>
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
        <h2 className="text-base font-bold text-neutral-950 dark:text-white">
          Workspace Members ({members.length})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
              <tr>
                <th className="pb-2.5 pr-4 font-semibold">Member</th>
                <th className="pb-2.5 pr-4 font-semibold">Email</th>
                <th className="pb-2.5 pr-4 font-semibold">Status</th>
                <th className="pb-2.5 font-semibold">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {members.map((m) => (
                <tr key={m.membershipId}>
                  <td className="py-3 pr-4 font-semibold text-neutral-900 dark:text-white">
                    {m.displayName || 'Pending Sign-In'}
                  </td>
                  <td className="py-3 pr-4 font-mono">{m.invitedEmail}</td>
                  <td className="py-3 pr-4"><StatusTag status={m.status} /></td>
                  <td className="py-3">
                    {activeOrg?.role === 'admin' ? (
                      <select
                        aria-label={`Role for ${m.invitedEmail}`}
                        value={m.role}
                        onChange={(e) =>
                          void handleRoleChange(m.membershipId, normalizeRole(e.target.value))
                        }
                        className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      >
                        {ROLE_OPTIONS.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <RoleBadge role={m.role} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
        <h2 className="text-base font-bold text-neutral-950 dark:text-white">
          Organisation Audit Activity History
        </h2>
        <div className="mt-4 max-h-96 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
          {auditLogs.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <span className="font-mono font-semibold text-neutral-900 dark:text-white">
                  {log.action}
                </span>{' '}
                <span className="text-neutral-500">
                  by {log.actorEmail} on {log.resourceType} #{log.resourceId}
                </span>
              </div>
              <span className="font-mono text-[11px] text-neutral-400">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
