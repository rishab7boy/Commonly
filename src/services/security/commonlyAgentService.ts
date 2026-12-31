import { GoogleGenAI } from '@google/genai';
import { and, desc, eq, ilike } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  answerLibraryEntries,
  complianceControls,
  findingAssignments,
  findingComments,
  githubInstallations,
  organisationMemberships,
  questionnaires,
  recurringTasks,
  repositories,
  scanJobs,
  securityFindings,
  users,
} from '../../db/schema.ts';
import { listGitHubUserRepositories } from './liveRepoScanner.ts';
import { redactSecrets, sanitizePlainText } from './secretRedactor.ts';
import {
  buildAndSaveReport,
  getDashboardOverview,
  listFindingsFiltered,
  listRepositoriesWithCounts,
  logAuditEvent,
  triggerRealOrImportedScan,
} from './securityStore.ts';
import { AiUnavailableError } from './aiAssistantService.ts';

export type AgentRole = 'admin' | 'security_lead' | 'engineer' | 'viewer';

export interface AgentMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface ExecutedAgentAction {
  tool: string;
  label: string;
  status: 'ok' | 'error';
  summary: string;
}

export type AgentClientAction =
  | { type: 'navigate'; route: string; tab?: string; label?: string }
  | { type: 'set_theme'; theme: 'light' | 'dark' };

export interface SuggestedActionLink {
  label: string;
  route: string;
  tab?: string;
}

export interface CommonlyAgentResult {
  reply: string;
  executedActions: ExecutedAgentAction[];
  clientActions: AgentClientAction[];
  suggestedActions: SuggestedActionLink[];
  model: string;
}

const ALLOWED_ROUTES = new Set([
  '/',
  '/security',
  '/security/repositories',
  '/security/findings',
  '/security/assistant',
  '/security/scans',
  '/security/reports',
  '/security/documents',
  '/security/compliance',
  '/security/digest',
  '/security/audit',
  '/security/team',
  '/security/integrations',
  '/security/settings',
  '/workspace',
  '/forms',
  '/documents',
  '/tools',
  '/scam-check',
  '/calculators',
  '/everyday-help',
  '/intro',
  '/poster',
  '/letter',
  '/trust',
  '/auth',
  '/profile',
]);

const ROLE_RANK: Record<AgentRole, number> = {
  viewer: 1,
  engineer: 2,
  security_lead: 3,
  admin: 4,
};

function hasRole(userRole: AgentRole, minRole: AgentRole): boolean {
  return (ROLE_RANK[userRole] ?? 0) >= ROLE_RANK[minRole];
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function withTimeout<T>(promise: Promise<T>, ms = 25000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('AI request timed out.')), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function isValidRepoFullName(fullName: string): boolean {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName)) return false;
  const [owner, repo] = fullName.split('/');
  if (!owner || !repo) return false;
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return false;
  return true;
}

const AGENT_TOOLS = [
  {
    type: 'function' as const,
    name: 'navigate_to_page',
    description:
      'Navigate the user immediately to a page inside COMMONLY (and optionally a tab).',
    parameters: {
      type: 'object',
      properties: {
        route: {
          type: 'string',
          description:
            'Exact route path, e.g. "/", "/security", "/security/repositories", "/security/findings", "/security/scans", "/security/reports", "/security/documents", "/security/compliance", "/security/digest", "/security/audit", "/security/team", "/security/integrations", "/security/settings", "/workspace", "/forms", "/documents", "/tools", "/scam-check", "/calculators", "/everyday-help", "/intro", "/poster", "/trust", "/auth", "/profile".',
        },
        tab: {
          type: 'string',
          description: 'Optional sub-tab name (e.g. for /workspace: invoice, proposal, prd, nda, sop, bug, meeting, release, hr, support, vendor; for /forms: assistant, upload, scholarship; for /documents: resume, cover, application; for /tools: img-to-pdf, merge, compress, resize).',
        },
        label: {
          type: 'string',
          description: 'Short plain-English button label.',
        },
      },
      required: ['route'],
    },
  },
  {
    type: 'function' as const,
    name: 'set_theme',
    description: 'Switch the website visual theme between light and dark mode.',
    parameters: {
      type: 'object',
      properties: {
        theme: {
          type: 'string',
          enum: ['light', 'dark'],
          description: 'Target theme mode.',
        },
      },
      required: ['theme'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_workspace_overview',
    description:
      'Get live security workspace KPIs: connected repos, live vs sample finding counts, severity breakdown, overdue count, security health score, and recent scans.',
    parameters: {
      type: 'object',
      properties: {
        scope: {
          type: 'string',
          enum: ['all', 'real', 'demo'],
          description: 'Filter metrics to all data, live scans only, or sample data only.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'list_repositories',
    description:
      'List all connected repositories in the workspace with open finding counts, branch, environment, and whether each is sample data.',
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function' as const,
    name: 'list_my_github_repos',
    description:
      'Fetch the signed-in user\'s real GitHub repositories from GitHub (public repos automatically via GitHub sign-in, plus private repos if authorized in this session).',
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function' as const,
    name: 'connect_and_scan_github_repo',
    description:
      'Connect a real GitHub repository (owner/repo or GitHub URL) to the workspace and immediately execute a real live vulnerability, secret, and configuration scan.',
    parameters: {
      type: 'object',
      properties: {
        fullName: {
          type: 'string',
          description: 'GitHub owner/repository or full https://github.com/owner/repo URL.',
        },
        defaultBranch: {
          type: 'string',
          description: 'Optional branch name (defaults to main / auto-detected).',
        },
        visibility: {
          type: 'string',
          enum: ['public', 'private'],
          description: 'Repository visibility (default public).',
        },
      },
      required: ['fullName'],
    },
  },
  {
    type: 'function' as const,
    name: 'run_live_scan',
    description:
      'Run a real live security scan (GitHub + OSV.dev + secret/config checks) on a repository already connected in the workspace.',
    parameters: {
      type: 'object',
      properties: {
        repositoryId: {
          type: 'integer',
          description: 'Numeric ID of the connected repository.',
        },
        fullName: {
          type: 'string',
          description: 'Repository full name (owner/repo) if repositoryId is unknown.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'list_findings',
    description:
      'Search and list security findings in the Risk Inbox with filters for severity, status, overdue only, repository, or keyword.',
    parameters: {
      type: 'object',
      properties: {
        severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
        status: { type: 'string', enum: ['open', 'in_progress', 'fixed', 'verified', 'accepted_risk', 'active', 'resolved'] },
        overdueOnly: { type: 'boolean' },
        unassignedOnly: { type: 'boolean' },
        search: { type: 'string', description: 'Optional keyword search (title, CVE, package, repo).' },
        limit: { type: 'integer', description: 'Max findings to return (default 10, max 25).' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'update_finding_status',
    description:
      'Update the workflow status of a security finding (open, in_progress, fixed, verified, resolved) with an optional timeline note. Note: accepted_risk requires approval/expiry on the finding page.',
    parameters: {
      type: 'object',
      properties: {
        findingId: { type: 'integer', description: 'Numeric finding ID.' },
        findingCode: { type: 'string', description: 'Finding code like FND-001 if findingId is unknown.' },
        status: {
          type: 'string',
          enum: ['open', 'in_progress', 'fixed', 'verified', 'resolved'],
        },
        note: { type: 'string', description: 'Optional reason or progress note.' },
      },
      required: ['status'],
    },
  },
  {
    type: 'function' as const,
    name: 'assign_finding_owner',
    description: 'Assign a security finding to a team and/or workspace member email.',
    parameters: {
      type: 'object',
      properties: {
        findingId: { type: 'integer' },
        findingCode: { type: 'string' },
        team: { type: 'string', description: 'Team name (e.g. Platform, Backend, Security).' },
        ownerEmail: { type: 'string', description: 'Email address of an existing workspace member.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'create_risk_comment',
    description: 'Post a comment to a security finding\'s activity timeline.',
    parameters: {
      type: 'object',
      properties: {
        findingId: { type: 'integer' },
        findingCode: { type: 'string' },
        comment: { type: 'string', description: 'Plain-text comment to append.' },
      },
      required: ['comment'],
    },
  },
  {
    type: 'function' as const,
    name: 'generate_security_report',
    description: 'Generate and save a workspace security report snapshot.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Report title.' },
        reportType: {
          type: 'string',
          enum: ['executive', 'compliance', 'technical'],
          description: 'Report type (default executive).',
        },
        includeDemo: { type: 'boolean', description: 'Whether to include sample data (default false).' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'clear_sample_data',
    description:
      'Remove placeholder sample repositories, findings, sample controls, sample tasks, and sample answer-library entries from the workspace.',
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function' as const,
    name: 'list_compliance_status',
    description:
      'List SOC 2 / ISO 27001-style preparation controls and recurring operational tasks (access reviews, offboarding, backup tests).',
    parameters: { type: 'object', properties: {} },
  },
];

async function findFindingRow(orgId: number, findingId?: unknown, findingCode?: unknown) {
  const numId = typeof findingId === 'number' && Number.isInteger(findingId) && findingId > 0 ? findingId : null;
  if (numId) {
    const [row] = await db
      .select()
      .from(securityFindings)
      .where(and(eq(securityFindings.id, numId), eq(securityFindings.orgId, orgId)))
      .limit(1);
    return row ?? null;
  }
  const code = sanitizePlainText(findingCode, 40).toUpperCase();
  if (code) {
    const [row] = await db
      .select()
      .from(securityFindings)
      .where(and(eq(securityFindings.orgId, orgId), ilike(securityFindings.findingCode, code)))
      .limit(1);
    return row ?? null;
  }
  return null;
}

export async function runCommonlyAgent(params: {
  orgId: number;
  userId: number;
  userEmail: string;
  role: AgentRole;
  currentRoute: string;
  messages: AgentMessage[];
  githubToken?: string;
  githubUserId?: string;
}): Promise<CommonlyAgentResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new AiUnavailableError(
      'Commonly AI requires GEMINI_API_KEY to be configured on the server.'
    );
  }

  const executedActions: ExecutedAgentAction[] = [];
  const clientActions: AgentClientAction[] = [];
  const suggestedActions: SuggestedActionLink[] = [];

  const pushSuggested = (label: string, route: string, tab?: string) => {
    if (!ALLOWED_ROUTES.has(route)) return;
    if (suggestedActions.some((s) => s.route === route && s.tab === tab)) return;
    suggestedActions.push({ label: label.slice(0, 44), route, ...(tab ? { tab } : {}) });
  };

  const recordAction = (tool: string, label: string, status: 'ok' | 'error', summary: string) => {
    executedActions.push({ tool, label, status, summary: redactSecrets(summary, 220) });
  };

  const executeTool = async (name: string, rawArgs: unknown): Promise<Record<string, unknown>> => {
    const args = rawArgs && typeof rawArgs === 'object' ? (rawArgs as Record<string, unknown>) : {};

    try {
      switch (name) {
        case 'navigate_to_page': {
          const route = sanitizePlainText(args.route, 80);
          const tab = sanitizePlainText(args.tab, 40) || undefined;
          const label = sanitizePlainText(args.label, 44) || `Open ${route}`;
          if (!ALLOWED_ROUTES.has(route)) {
            return { ok: false, error: `Unknown route "${route}".` };
          }
          clientActions.push({ type: 'navigate', route, ...(tab ? { tab } : {}), label });
          pushSuggested(label, route, tab);
          recordAction(name, `Opened ${route}${tab ? ` (${tab})` : ''}`, 'ok', `Navigated to ${route}`);
          return { ok: true, navigatedTo: route, tab: tab ?? null };
        }

        case 'set_theme': {
          const theme = args.theme === 'dark' ? 'dark' : 'light';
          clientActions.push({ type: 'set_theme', theme });
          recordAction(name, `Switched to ${theme} mode`, 'ok', `Applied ${theme} theme`);
          return { ok: true, theme };
        }

        case 'get_workspace_overview': {
          const scope =
            args.scope === 'real' || args.scope === 'demo' ? args.scope : 'all';
          const overview = await getDashboardOverview(params.orgId, scope);
          recordAction(
            name,
            'Checked workspace overview',
            'ok',
            `${overview.counts.connectedRepos} repos · ${overview.counts.unresolvedCount} open risks`
          );
          return {
            ok: true,
            organisation: overview.organisation?.name || 'Workspace',
            counts: overview.counts,
            healthScore: overview.health.score,
            recentScans: overview.recentScans.slice(0, 5).map((s) => ({
              repo: s.repoName,
              status: s.status,
              isDemo: s.isDemo,
              createdAt: s.createdAt,
            })),
          };
        }

        case 'list_repositories': {
          const repos = await listRepositoriesWithCounts(params.orgId);
          recordAction(name, `Listed ${repos.length} repositories`, 'ok', 'Fetched connected repositories');
          pushSuggested('Open Repositories', '/security/repositories');
          return {
            ok: true,
            repositories: repos.map((r) => ({
              id: r.id,
              fullName: r.fullName,
              visibility: r.visibility,
              defaultBranch: r.defaultBranch,
              environment: r.environment,
              isDemo: r.isDemo,
              lastScanAt: r.lastScanAt,
              openCounts: r.openCounts,
            })),
          };
        }

        case 'list_my_github_repos': {
          if (!params.githubToken && !params.githubUserId) {
            return {
              ok: false,
              error:
                'No GitHub account linked in this session. Ask the user to sign in with GitHub or click "Load Private Repos" on the Repositories page.',
            };
          }
          const res = await listGitHubUserRepositories({
            githubToken: params.githubToken,
            githubUserId: params.githubUserId,
          });
          recordAction(
            name,
            `Loaded ${res.repos.length} GitHub repos (@${res.login})`,
            'ok',
            res.includesPrivate ? 'Includes public & private repos' : 'Public repos only'
          );
          pushSuggested('Open Repositories', '/security/repositories');
          return {
            ok: true,
            login: res.login,
            includesPrivate: res.includesPrivate,
            repos: res.repos.slice(0, 25),
          };
        }

        case 'connect_and_scan_github_repo': {
          if (!hasRole(params.role, 'security_lead')) {
            const msg = `Your role (${params.role}) cannot connect new repositories. Ask an Admin or Security Lead.`;
            recordAction(name, 'Permission denied', 'error', msg);
            return { ok: false, error: msg };
          }
          const fullName = sanitizePlainText(args.fullName, 160)
            .replace(/^https?:\/\/github\.com\//i, '')
            .replace(/\.git$/i, '');
          if (!isValidRepoFullName(fullName)) {
            return { ok: false, error: 'Provide a valid owner/repository name (e.g. expressjs/express).' };
          }
          const repoName = fullName.split('/')[1];
          const defaultBranch = sanitizePlainText(args.defaultBranch, 60) || 'main';
          const visibility = args.visibility === 'private' ? 'private' : 'public';

          const [repo] = await db
            .insert(repositories)
            .values({
              orgId: params.orgId,
              name: repoName,
              fullName,
              defaultBranch,
              visibility,
              environment: 'production',
              businessCriticality: 'high',
              internetExposed: visibility === 'public',
              isDemo: false,
              status: 'active',
            })
            .onConflictDoUpdate({
              target: [repositories.orgId, repositories.fullName],
              set: {
                defaultBranch,
                visibility,
                status: 'active',
                isDemo: false,
                updatedAt: new Date(),
              },
            })
            .returning();

          await logAuditEvent({
            orgId: params.orgId,
            actorUserId: params.userId,
            actorEmail: params.userEmail,
            action: 'assistant.repo_connected',
            resourceType: 'repository',
            resourceId: repo.id,
            details: { fullName, visibility },
          });

          const job = await triggerRealOrImportedScan({
            orgId: params.orgId,
            repositoryId: repo.id,
            userId: params.userId,
            userEmail: params.userEmail,
            trigger: 'manual',
          });

          if (job.status === 'failed') {
            recordAction(name, `Scan failed for ${fullName}`, 'error', job.errorMessage || 'Scan failed');
            return { ok: false, repositoryId: repo.id, fullName, error: job.errorMessage || 'Live scan failed.' };
          }

          let summaryObj: Record<string, unknown> = {};
          try {
            summaryObj = JSON.parse(job.summaryJson || '{}');
          } catch {
            summaryObj = {};
          }
          const stats = summaryObj.stats as
            | { packagesChecked?: number; filesScanned?: number; advisoriesFound?: number; secretsFound?: number; misconfigsFound?: number }
            | undefined;

          recordAction(
            name,
            `Scanned ${fullName} live`,
            'ok',
            stats
              ? `${stats.packagesChecked ?? 0} packages · ${stats.filesScanned ?? 0} files · ${(stats.advisoriesFound ?? 0) + (stats.secretsFound ?? 0) + (stats.misconfigsFound ?? 0)} matches`
              : 'Live scan completed'
          );
          pushSuggested('View Repositories', '/security/repositories');
          pushSuggested('Open Risk Inbox', '/security/findings');
          return {
            ok: true,
            repositoryId: repo.id,
            fullName,
            scanStatus: job.status,
            summary: summaryObj,
          };
        }

        case 'run_live_scan': {
          if (!hasRole(params.role, 'engineer')) {
            const msg = `Your role (${params.role}) cannot trigger scans.`;
            recordAction(name, 'Permission denied', 'error', msg);
            return { ok: false, error: msg };
          }
          let repoId =
            typeof args.repositoryId === 'number' && Number.isInteger(args.repositoryId) && args.repositoryId > 0
              ? args.repositoryId
              : null;
          let targetRepoName = sanitizePlainText(args.fullName, 160);

          if (!repoId && targetRepoName) {
            const [found] = await db
              .select()
              .from(repositories)
              .where(and(eq(repositories.orgId, params.orgId), ilike(repositories.fullName, targetRepoName)))
              .limit(1);
            if (found) {
              repoId = found.id;
              targetRepoName = found.fullName;
            }
          }
          if (!repoId) {
            return { ok: false, error: 'Repository not found in your workspace. Use connect_and_scan_github_repo for a new GitHub repo.' };
          }
          const [repoRow] = await db
            .select()
            .from(repositories)
            .where(and(eq(repositories.id, repoId), eq(repositories.orgId, params.orgId)))
            .limit(1);
          if (!repoRow) return { ok: false, error: 'Repository not found.' };
          if (repoRow.isDemo) {
            return {
              ok: false,
              error: `"${repoRow.fullName}" is a fictional sample placeholder repo that does not exist on GitHub. Clear sample data or connect a real GitHub repo instead.`,
            };
          }

          const job = await triggerRealOrImportedScan({
            orgId: params.orgId,
            repositoryId: repoRow.id,
            userId: params.userId,
            userEmail: params.userEmail,
            trigger: 'manual',
          });
          if (job.status === 'failed') {
            recordAction(name, `Scan failed for ${repoRow.fullName}`, 'error', job.errorMessage || 'Scan failed');
            return { ok: false, error: job.errorMessage || 'Scan failed.' };
          }
          let parsed: Record<string, unknown> = {};
          try {
            parsed = JSON.parse(job.summaryJson || '{}');
          } catch {
            parsed = {};
          }
          recordAction(name, `Scanned ${repoRow.fullName} live`, 'ok', 'Live scan completed');
          pushSuggested('View Scan History', '/security/scans');
          return { ok: true, fullName: repoRow.fullName, status: job.status, summary: parsed };
        }

        case 'list_findings': {
          const limit = Math.min(25, Math.max(1, Number(args.limit) || 10));
          const list = await listFindingsFiltered(params.orgId, {
            severity: typeof args.severity === 'string' ? args.severity : undefined,
            status: typeof args.status === 'string' ? args.status : undefined,
            overdueOnly: args.overdueOnly === true,
            unassignedOnly: args.unassignedOnly === true,
            search: typeof args.search === 'string' ? args.search : undefined,
            page: 1,
            pageSize: limit,
          });
          recordAction(name, `Found ${list.total} matching risk(s)`, 'ok', `Returned top ${list.items.length}`);
          pushSuggested('Open Risk Inbox', '/security/findings');
          return {
            ok: true,
            total: list.total,
            items: list.items.map((f) => ({
              id: f.id,
              findingCode: f.findingCode,
              title: f.title,
              severity: f.severity,
              status: f.status,
              repo: f.repoFullName,
              priorityScore: f.priorityScore,
              dueDate: f.dueDate,
              team: f.team || 'Unassigned',
              isDemo: f.isDemo,
            })),
          };
        }

        case 'update_finding_status': {
          if (!hasRole(params.role, 'engineer')) {
            const msg = `Your role (${params.role}) cannot update finding statuses.`;
            recordAction(name, 'Permission denied', 'error', msg);
            return { ok: false, error: msg };
          }
          const allowed = new Set(['open', 'in_progress', 'fixed', 'verified', 'resolved']);
          const nextStatus = sanitizePlainText(args.status, 30);
          if (!allowed.has(nextStatus)) {
            return { ok: false, error: 'Unsupported status. Accepted risk requires approval on the finding detail page.' };
          }
          const row = await findFindingRow(params.orgId, args.findingId, args.findingCode);
          if (!row) return { ok: false, error: 'Finding not found in your workspace.' };

          const now = new Date();
          await db
            .update(securityFindings)
            .set({
              status: nextStatus,
              ...(nextStatus === 'fixed' ? { fixedAt: now } : {}),
              ...(nextStatus === 'verified' ? { verifiedAt: now, resolvedAt: now } : {}),
              ...(nextStatus === 'resolved' ? { resolvedAt: now } : {}),
              updatedAt: now,
            })
            .where(and(eq(securityFindings.id, row.id), eq(securityFindings.orgId, params.orgId)));

          const note = sanitizePlainText(args.note, 400);
          await db.insert(findingComments).values({
            orgId: params.orgId,
            findingId: row.id,
            authorUserId: params.userId,
            authorEmail: params.userEmail,
            body: note
              ? `Status updated to "${nextStatus}" via Commonly AI: ${note}`
              : `Status updated to "${nextStatus}" via Commonly AI.`,
          });
          await logAuditEvent({
            orgId: params.orgId,
            actorUserId: params.userId,
            actorEmail: params.userEmail,
            action: 'finding.status_updated_via_ai',
            resourceType: 'security_finding',
            resourceId: row.id,
            details: { findingCode: row.findingCode, from: row.status, to: nextStatus },
          });

          recordAction(name, `${row.findingCode} → ${nextStatus}`, 'ok', `Updated ${row.title.slice(0, 60)}`);
          pushSuggested('Open Risk Inbox', '/security/findings');
          return { ok: true, findingId: row.id, findingCode: row.findingCode, newStatus: nextStatus };
        }

        case 'assign_finding_owner': {
          if (!hasRole(params.role, 'security_lead')) {
            const msg = `Your role (${params.role}) cannot reassign findings.`;
            recordAction(name, 'Permission denied', 'error', msg);
            return { ok: false, error: msg };
          }
          const row = await findFindingRow(params.orgId, args.findingId, args.findingCode);
          if (!row) return { ok: false, error: 'Finding not found in your workspace.' };

          const team = sanitizePlainText(args.team, 60);
          const ownerEmail = sanitizePlainText(args.ownerEmail, 140).toLowerCase();
          let assigneeUserId: number | null = row.assigneeUserId;

          if (ownerEmail) {
            const [member] = await db
              .select({ id: users.id, email: users.email })
              .from(organisationMemberships)
              .innerJoin(users, eq(users.id, organisationMemberships.userId))
              .where(and(eq(organisationMemberships.orgId, params.orgId), ilike(users.email, ownerEmail)))
              .limit(1);
            if (!member) {
              return { ok: false, error: `No workspace member found with email "${ownerEmail}".` };
            }
            assigneeUserId = member.id;
            await db.insert(findingAssignments).values({
              orgId: params.orgId,
              findingId: row.id,
              assigneeUserId: member.id,
              assignedByUserId: params.userId,
              note: 'Assigned via Commonly AI',
            });
          }

          await db
            .update(securityFindings)
            .set({
              ...(team ? { team } : {}),
              assigneeUserId,
              updatedAt: new Date(),
            })
            .where(and(eq(securityFindings.id, row.id), eq(securityFindings.orgId, params.orgId)));

          await logAuditEvent({
            orgId: params.orgId,
            actorUserId: params.userId,
            actorEmail: params.userEmail,
            action: 'finding.assigned_via_ai',
            resourceType: 'security_finding',
            resourceId: row.id,
            details: { findingCode: row.findingCode, team: team || row.team, ownerEmail: ownerEmail || undefined },
          });

          recordAction(
            name,
            `Assigned ${row.findingCode}`,
            'ok',
            `${ownerEmail || 'Owner unchanged'} · Team: ${team || row.team || 'Unassigned'}`
          );
          return { ok: true, findingCode: row.findingCode, team: team || row.team, ownerEmail: ownerEmail || null };
        }

        case 'create_risk_comment': {
          if (!hasRole(params.role, 'engineer')) {
            const msg = `Your role (${params.role}) cannot add comments.`;
            recordAction(name, 'Permission denied', 'error', msg);
            return { ok: false, error: msg };
          }
          const row = await findFindingRow(params.orgId, args.findingId, args.findingCode);
          if (!row) return { ok: false, error: 'Finding not found.' };
          const body = redactSecrets(sanitizePlainText(args.comment, 800));
          if (!body) return { ok: false, error: 'Comment text cannot be empty.' };

          await db.insert(findingComments).values({
            orgId: params.orgId,
            findingId: row.id,
            authorUserId: params.userId,
            authorEmail: params.userEmail,
            body,
          });
          recordAction(name, `Commented on ${row.findingCode}`, 'ok', body.slice(0, 80));
          return { ok: true, findingCode: row.findingCode };
        }

        case 'generate_security_report': {
          if (!hasRole(params.role, 'engineer')) {
            const msg = `Your role (${params.role}) cannot generate reports.`;
            recordAction(name, 'Permission denied', 'error', msg);
            return { ok: false, error: msg };
          }
          const reportType =
            args.reportType === 'compliance' || args.reportType === 'technical'
              ? args.reportType
              : 'executive';
          const title =
            sanitizePlainText(args.title, 120) ||
            `${reportType.charAt(0).toUpperCase() + reportType.slice(1)} Security Report (${new Date().toISOString().slice(0, 10)})`;
          const includeDemo = args.includeDemo === true;

          const report = await buildAndSaveReport({
            orgId: params.orgId,
            title,
            reportType,
            includeDemo,
            userId: params.userId,
            userEmail: params.userEmail,
          });

          recordAction(name, 'Generated security report', 'ok', report.title);
          pushSuggested('View Reports', '/security/reports');
          return { ok: true, reportId: report.id, title: report.title, reportType };
        }

        case 'clear_sample_data': {
          if (!hasRole(params.role, 'security_lead')) {
            const msg = `Your role (${params.role}) cannot clear sample data. Ask an Admin or Security Lead.`;
            recordAction(name, 'Permission denied', 'error', msg);
            return { ok: false, error: msg };
          }
          const orgId = params.orgId;
          await db.delete(securityFindings).where(and(eq(securityFindings.orgId, orgId), eq(securityFindings.isDemo, true)));
          await db.delete(scanJobs).where(and(eq(scanJobs.orgId, orgId), eq(scanJobs.isDemo, true)));
          await db.delete(repositories).where(and(eq(repositories.orgId, orgId), eq(repositories.isDemo, true)));
          await db.delete(githubInstallations).where(and(eq(githubInstallations.orgId, orgId), eq(githubInstallations.isDemo, true)));
          await db.delete(answerLibraryEntries).where(and(eq(answerLibraryEntries.orgId, orgId), eq(answerLibraryEntries.isSample, true)));
          await db.delete(questionnaires).where(and(eq(questionnaires.orgId, orgId), eq(questionnaires.isSample, true)));
          await db.delete(complianceControls).where(and(eq(complianceControls.orgId, orgId), eq(complianceControls.isSample, true)));
          await db.delete(recurringTasks).where(and(eq(recurringTasks.orgId, orgId), eq(recurringTasks.isSample, true)));

          await logAuditEvent({
            orgId,
            actorUserId: params.userId,
            actorEmail: params.userEmail,
            action: 'sample_data.cleared_via_ai',
            resourceType: 'organisation',
            resourceId: orgId,
          });
          recordAction(name, 'Cleared sample data', 'ok', 'Removed placeholder sample repos and findings');
          return { ok: true, cleared: true };
        }

        case 'list_compliance_status': {
          const [controls, tasks] = await Promise.all([
            db
              .select()
              .from(complianceControls)
              .where(eq(complianceControls.orgId, params.orgId))
              .orderBy(desc(complianceControls.updatedAt))
              .limit(20),
            db
              .select()
              .from(recurringTasks)
              .where(eq(recurringTasks.orgId, params.orgId))
              .orderBy(desc(recurringTasks.updatedAt))
              .limit(20),
          ]);
          recordAction(name, 'Checked compliance prep', 'ok', `${controls.length} controls · ${tasks.length} recurring tasks`);
          pushSuggested('Open Compliance', '/security/compliance');
          return {
            ok: true,
            note: 'Controls help prepare for SOC 2 / ISO 27001 readiness and do not represent certification.',
            controls: controls.map((c) => ({
              code: c.controlCode,
              framework: c.framework,
              title: c.title,
              status: c.status,
              nextReviewDate: c.nextReviewDate,
            })),
            recurringTasks: tasks.map((t) => ({
              title: t.title,
              type: t.taskType,
              status: t.status,
              dueDate: t.dueDate,
            })),
          };
        }

        default:
          return { ok: false, error: `Unknown tool: ${name}` };
      }
    } catch (err) {
      const msg = redactSecrets(err instanceof Error ? err.message : 'Tool execution error', 260);
      recordAction(name, `${name} failed`, 'error', msg);
      return { ok: false, error: msg };
    }
  };

  const systemInstruction = `You are Commonly AI, the action-taking built-in agent inside COMMONLY (commonly.site).
You CAN directly perform real actions on the website using the provided tools—do NOT tell the user to go click things manually when you can execute the tool yourself!

Signed-in user context:
- Role: ${params.role}
- Current route: ${params.currentRoute}
- GitHub account linked via sign-in: ${params.githubUserId ? 'Yes (public repos ready)' : 'No'}
- GitHub private-repo session token active: ${params.githubToken ? 'Yes' : 'No'}

Rules:
1. Execute actions directly with tools whenever the user asks (e.g. "open repositories", "switch to dark mode", "scan expressjs/express", "show my GitHub repos", "clear sample data", "list critical overdue findings", "mark FND-001 fixed", "generate an executive report", "check compliance tasks").
2. After running tools, summarize plainly and honestly what you actually did, with exact numbers/results from tool outputs. Never invent findings, CVEs, or repo names.
3. For destructive or sensitive actions not exposed as tools (like deleting the entire workspace/account or accepting risk without approver & expiry), politely explain the user must confirm manually on the relevant page.
4. Keep replies clear, concise, warm, and free of markdown asterisks/clutter.
5. Never ask users to paste passwords, API keys, or secrets into chat.
6. If a user pastes a suspicious SMS or WhatsApp message or asks whether a message is a scam or fraud, tell them ScamCheck ("/scam-check") checks it privately on their device in the browser (do not claim text typed into this assistant is never sent to the server), and offer to navigate to "/scam-check".`;

const FAST_NAV_TARGETS: Array<{ patterns: RegExp[]; route: string; label: string; tab?: string }> = [
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(risk inbox|findings|security findings)$/], route: '/security/findings', label: 'Risk Inbox' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(repos|repositories|my repos)$/], route: '/security/repositories', label: 'Repositories' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(security\s+)?dashboard$/], route: '/security', label: 'Security Dashboard' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(scan history|scans)$/], route: '/security/scans', label: 'Scan History' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(security\s+)?reports$/], route: '/security/reports', label: 'Reports' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(compliance|compliance prep|soc ?2)$/], route: '/security/compliance', label: 'Compliance Prep' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(documents?|docs?|documents hub)$/], route: '/security/documents', label: 'Documents Hub' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(weekly\s+)?digest$/], route: '/security/digest', label: 'Weekly Digest' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(audit|audit log|audit & data)$/], route: '/security/audit', label: 'Audit & Data' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(team|members)$/], route: '/security/team', label: 'Team' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(integrations?|github integration)$/], route: '/security/integrations', label: 'Integrations' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(org\s+|workspace\s+)?settings$/], route: '/security/settings', label: 'Settings' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?trust\s*center$/], route: '/trust', label: 'Trust Center' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(day\s*1\s*)?poster$/], route: '/poster', label: 'Day 1 Poster' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(founder\s+)?letter$/], route: '/letter', label: 'Founder Letter' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?workspace$/], route: '/workspace', label: 'Document Workspace' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?forms?$/], route: '/forms', label: 'Forms' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?calculators?$/], route: '/calculators', label: 'Calculators' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?tools?$/], route: '/tools', label: 'PDF & Image Tools' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?scam\s*check$/], route: '/scam-check', label: 'ScamCheck' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(intro|intro video)$/], route: '/intro', label: 'Intro Video' },
  { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?home(\s+page)?$/], route: '/', label: 'Home' },
];

function tryFastUiCommand(text: string): CommonlyAgentResult | null {
  const norm = text.trim().toLowerCase().replace(/[.!?]+$/g, '').replace(/\s+/g, ' ');
  if (!norm || norm.includes(' and ') || norm.includes(',')) return null;

  if (/^(switch|change|turn|set)\s+(to\s+|on\s+|the\s+theme\s+to\s+)?dark(\s+mode|\s+theme)?$|^dark mode$/.test(norm)) {
    return {
      reply: 'Switched to dark mode.',
      executedActions: [{ tool: 'set_theme', label: 'Switch theme', status: 'ok', summary: 'Switched to dark mode' }],
      clientActions: [{ type: 'set_theme', theme: 'dark' }],
      suggestedActions: [],
      model: 'instant-action',
    };
  }
  if (/^(switch|change|turn|set)\s+(to\s+|on\s+|the\s+theme\s+to\s+)?light(\s+mode|\s+theme)?$|^light mode$/.test(norm)) {
    return {
      reply: 'Switched to light mode.',
      executedActions: [{ tool: 'set_theme', label: 'Switch theme', status: 'ok', summary: 'Switched to light mode' }],
      clientActions: [{ type: 'set_theme', theme: 'light' }],
      suggestedActions: [],
      model: 'instant-action',
    };
  }

  for (const target of FAST_NAV_TARGETS) {
    if (target.patterns.some((re) => re.test(norm))) {
      return {
        reply: `Opened ${target.label}.`,
        executedActions: [{ tool: 'navigate_to_page', label: 'Open page', status: 'ok', summary: target.label }],
        clientActions: [{ type: 'navigate', route: target.route, ...(target.tab ? { tab: target.tab } : {}), label: target.label }],
        suggestedActions: [{ label: `Open ${target.label}`, route: target.route, ...(target.tab ? { tab: target.tab } : {}) }],
        model: 'instant-action',
      };
    }
  }

  return null;
}

  // Instant 0ms path for standalone theme / navigation commands
  const lastUserText = params.messages[params.messages.length - 1]?.text || '';
  const fastResult = tryFastUiCommand(lastUserText);
  if (fastResult) {
    return fastResult;
  }

  // Build stateless conversation transcript in Interactions API format (lean window for speed)
  const latestMessages = params.messages.slice(-6).map((m) => ({
    role: m.role,
    text: redactSecrets(sanitizePlainText(m.text, 600)),
  }));

  const runningInput =
    latestMessages.length === 1
      ? latestMessages[0].text
      : latestMessages
          .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
          .join('\n');

  let usedModel = 'gemini-3.5-flash-lite';
  let finalReply = '';

  const callModel = async (input: unknown, modelName: string) => {
    return withTimeout(
      ai.interactions.create({
        model: modelName,
        input: input as Parameters<typeof ai.interactions.create>[0]['input'],
        system_instruction: systemInstruction,
        tools: AGENT_TOOLS,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      }),
      modelName === 'gemini-3.5-flash-lite' ? 12000 : 20000
    );
  };

  const UI_ONLY_TOOLS = new Set(['navigate_to_page', 'set_theme']);

  try {
    let historySteps: Array<Record<string, unknown>> = [];
    const seedUserStep = {
      type: 'user_input',
      content: [
        {
          type: 'text',
          text: runningInput,
        },
      ],
    };

    for (let round = 0; round < 3; round++) {
      let interaction;
      const turnInput = round === 0 ? runningInput : [seedUserStep, ...historySteps];
      try {
        interaction = await callModel(turnInput, usedModel);
      } catch (primaryErr) {
        if (round === 0 && usedModel === 'gemini-3.5-flash-lite') {
          console.warn(
            'Commonly AI agent primary model failed, retrying with fallback:',
            primaryErr instanceof Error ? primaryErr.message : primaryErr
          );
          usedModel = 'gemini-helium';
          interaction = await callModel(turnInput, usedModel);
        } else if (round > 0 && executedActions.length > 0) {
          // Tools already executed cleanly; return honest summary instead of failing
          console.warn(
            'Commonly AI agent summary round timed out after tool execution:',
            primaryErr instanceof Error ? primaryErr.message : primaryErr
          );
          break;
        } else {
          throw primaryErr;
        }
      }

      const steps = (interaction.steps ?? []) as Array<Record<string, unknown>>;
      const functionCalls = steps.filter(
        (s) => s.type === 'function_call' && typeof s.name === 'string' && typeof s.id === 'string'
      ) as Array<{ type: 'function_call'; id: string; name: string; arguments?: unknown }>;

      if (functionCalls.length === 0) {
        finalReply = (interaction.output_text || '').trim();
        break;
      }

      const resultSteps = await Promise.all(
        functionCalls.map(async (call) => {
          const out = await executeTool(call.name, call.arguments);
          return {
            type: 'function_result',
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(out),
          };
        })
      );

      // Skip extra summary round when every tool call was a pure UI action (theme/navigation)
      if (functionCalls.every((c) => UI_ONLY_TOOLS.has(c.name))) {
        finalReply = executedActions.map((a) => `${a.label}: ${a.summary}.`).join(' ');
        break;
      }

      historySteps = [...historySteps, ...steps, ...resultSteps];
    }

    if (!finalReply) {
      finalReply =
        executedActions.length > 0
          ? executedActions.map((a) => `${a.status === 'ok' ? 'Done' : 'Issue'}: ${a.label} — ${a.summary}`).join('\n')
          : 'Done — let me know what you would like to do next.';
    }

    return {
      reply: redactSecrets(sanitizePlainText(finalReply, 2800)),
      executedActions,
      clientActions,
      suggestedActions: suggestedActions.slice(0, 3),
      model: usedModel,
    };
  } catch (err) {
    throw new AiUnavailableError(
      `Commonly AI could not complete that request: ${err instanceof Error ? err.message : 'Unknown error'}`
    );
  }
}
