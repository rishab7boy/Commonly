export type PlaybookType =
  | 'exposed_secret'
  | 'dependency_upgrade'
  | 'public_storage_bucket';

export interface PlaybookStepState {
  id: string;
  label: string;
  detail: string;
  completed: boolean;
  completedByEmail: string | null;
  completedAt: string | null;
}

export interface PlaybookDefinition {
  type: PlaybookType;
  title: string;
  summary: string;
  steps: Array<{ id: string; label: string; detail: string }>;
}

export const PLAYBOOK_DEFINITIONS: Record<PlaybookType, PlaybookDefinition> = {
  exposed_secret: {
    type: 'exposed_secret',
    title: 'Exposed Secret Response',
    summary: 'Follow these steps whenever an API key, token, or credential appears in code or logs.',
    steps: [
      {
        id: 'detect',
        label: 'Detect & confirm scope',
        detail: 'Identify where the secret was committed, which service it belongs to, and whether the repo is public.',
      },
      {
        id: 'rotate',
        label: 'Rotate the credential',
        detail: 'Generate a brand-new secret in the provider console and deploy it via environment variables or secret manager.',
      },
      {
        id: 'revoke',
        label: 'Revoke the leaked key',
        detail: 'Disable or delete the old key immediately so any copied token stops working.',
      },
      {
        id: 'check_logs',
        label: 'Check logs for misuse',
        detail: 'Inspect provider audit logs, API usage spikes, and unfamiliar IP addresses from first commit date to revocation.',
      },
      {
        id: 'mark_closed',
        label: 'Remove from history & mark closed',
        detail: 'Clean git history or add secret scanning guardrails, re-scan to verify, and close the finding.',
      },
    ],
  },
  dependency_upgrade: {
    type: 'dependency_upgrade',
    title: 'Dependency Upgrade',
    summary: 'Safely upgrade a vulnerable package without breaking production.',
    steps: [
      {
        id: 'confirm_usage',
        label: 'Confirm affected version & reachability',
        detail: 'Check lockfile version and confirm whether your app invokes the vulnerable code path.',
      },
      {
        id: 'upgrade_pkg',
        label: 'Upgrade to fixed version',
        detail: 'Update the package manifest and lockfile in a dedicated branch.',
      },
      {
        id: 'run_tests',
        label: 'Run tests & build checks',
        detail: 'Verify unit tests, integration tests, and production build pass cleanly.',
      },
      {
        id: 'deploy_verify',
        label: 'Deploy & re-scan to verify',
        detail: 'Roll out the patch to production and upload/run a verification scan to confirm closure.',
      },
    ],
  },
  public_storage_bucket: {
    type: 'public_storage_bucket',
    title: 'Public Storage Bucket Lock-down',
    summary: 'Close unintended public read/write access on cloud object storage.',
    steps: [
      {
        id: 'confirm_exposure',
        label: 'Confirm public policy & contents',
        detail: 'Check bucket ACL/IAM policy and confirm whether sensitive customer files are stored inside.',
      },
      {
        id: 'block_public',
        label: 'Enable public access block',
        detail: 'Disable anonymous read/write/list access and restrict access to least-privilege IAM roles.',
      },
      {
        id: 'audit_access_logs',
        label: 'Review access logs for exposure',
        detail: 'Check storage access logs for unexpected external downloads or writes.',
      },
      {
        id: 'verify_policy',
        label: 'Verify lock-down & monitor',
        detail: 'Confirm unauthenticated requests return 403 and re-scan infrastructure config.',
      },
    ],
  },
};

export function suggestPlaybookForFinding(findingType: string, title = ''): PlaybookType {
  if (findingType === 'secret') return 'exposed_secret';
  const lower = title.toLowerCase();
  if (
    findingType === 'misconfiguration' &&
    (lower.includes('bucket') || lower.includes('s3') || lower.includes('storage') || lower.includes('public'))
  ) {
    return 'public_storage_bucket';
  }
  if (findingType === 'misconfiguration') return 'public_storage_bucket';
  return 'dependency_upgrade';
}

export function createInitialPlaybookSteps(type: PlaybookType): PlaybookStepState[] {
  return PLAYBOOK_DEFINITIONS[type].steps.map((s) => ({
    ...s,
    completed: false,
    completedByEmail: null,
    completedAt: null,
  }));
}

export interface TicketDraftPayload {
  provider: 'jira' | 'github';
  stubNotice: string;
  title: string;
  bodyMarkdown: string;
  labels: string[];
  owner: string;
  dueDate: string;
  generatedAt: string;
}

export function buildTicketDraft(params: {
  provider: 'jira' | 'github';
  findingCode: string;
  title: string;
  severity: string;
  asset: string;
  repoFullName: string;
  priorityScore: number;
  priorityReasons: string[];
  remediation: string;
  ownerEmail: string | null;
  team: string;
  dueDate: string | null;
  playbookSteps?: PlaybookStepState[];
}): TicketDraftPayload {
  const stepLines = (params.playbookSteps ?? [])
    .map((s) => `- [${s.completed ? 'x' : ' '}] **${s.label}** — ${s.detail}`)
    .join('\n');

  const reasonLines = params.priorityReasons.slice(0, 5).map((r) => `- ${r}`).join('\n');
  const owner = params.ownerEmail || (params.team ? `Team: ${params.team}` : 'Unassigned');
  const dueDate = params.dueDate || 'Not set';

  const bodyMarkdown = [
    `## Summary`,
    `${params.findingCode}: ${params.title}`,
    '',
    `- **Severity:** ${params.severity.toUpperCase()}`,
    `- **Priority score:** ${params.priorityScore}/100`,
    `- **Asset / Package:** \`${params.asset}\``,
    `- **Repository:** \`${params.repoFullName}\``,
    `- **Owner:** ${owner}`,
    `- **SLA Due Date:** ${dueDate}`,
    '',
    `## Why fix this now`,
    reasonLines || '- Prioritised by Commonly risk engine.',
    '',
    `## Remediation Guidance`,
    params.remediation,
    ...(stepLines ? ['', '## Playbook Checklist', stepLines] : []),
    '',
    `---`,
    `_Generated from Commonly. Review before publishing to ${params.provider === 'jira' ? 'Jira' : 'GitHub'}._`,
  ].join('\n');

  return {
    provider: params.provider,
    stubNotice:
      'Coming soon: direct OAuth sync. Copy this pre-filled issue payload into Jira or GitHub manually.',
    title: `[${params.severity.toUpperCase()}] ${params.findingCode}: ${params.title}`.slice(0, 140),
    bodyMarkdown,
    labels: ['security', params.severity.toLowerCase(), 'commonly'],
    owner,
    dueDate,
    generatedAt: new Date().toISOString(),
  };
}
