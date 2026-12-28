/**
 * Owner suggestion engine:
 * 1. Matches file path against CODEOWNERS rules (last matching rule wins, per GitHub semantics).
 * 2. Falls back to recent git commit history for that file.
 * 3. Only ever suggests active members of the caller's workspace; leaves unassigned if no match.
 */

export interface WorkspaceMemberCandidate {
  userId: number;
  email: string;
  displayName: string;
  username?: string | null;
}

export interface CodeownersRule {
  pattern: string;
  owners: string[]; // @user, @org/team, or email
}

export interface RecentCommitAuthor {
  login?: string | null;
  email?: string | null;
  name?: string | null;
  date?: string | null;
}

export interface OwnerSuggestionResult {
  suggestedMember: WorkspaceMemberCandidate | null;
  source: 'codeowners' | 'git_history' | 'none';
  reason: string;
  matchedRule?: string;
}

export function parseCodeowners(content: string): CodeownersRule[] {
  const rules: CodeownersRule[] = [];
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const pattern = parts[0];
    const owners = parts.slice(1).filter((o) => o.startsWith('@') || o.includes('@'));
    if (owners.length > 0) {
      rules.push({ pattern, owners });
    }
  }
  return rules;
}

function globPatternToRegex(pattern: string): RegExp {
  let clean = pattern.trim().replace(/\\/g, '/');
  const anchored = clean.startsWith('/');
  if (anchored) clean = clean.slice(1);
  if (clean.endsWith('/')) clean = `${clean}**`;

  const escaped = clean
    .replace(/[.+^${}()|[\]]/g, '\\$&')
    .replace(/\*\*/g, '__DOUBLE_STAR__')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/__DOUBLE_STAR__/g, '.*');

  if (anchored) {
    return new RegExp(`^${escaped}(?:/.*)?$`, 'i');
  }
  return new RegExp(`(?:^|/)${escaped}(?:/.*)?$`, 'i');
}

export function matchCodeowners(filePath: string, rules: CodeownersRule[]): CodeownersRule | null {
  const normalized = filePath.trim().replace(/^\.\/+/, '').replace(/^\/+/, '');
  if (!normalized) return null;
  let matched: CodeownersRule | null = null;
  for (const rule of rules) {
    if (rule.pattern === '*' || globPatternToRegex(rule.pattern).test(normalized)) {
      matched = rule; // Last matching rule wins in GitHub CODEOWNERS
    }
  }
  return matched;
}

function normalizeToken(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/^@/, '');
}

function matchMember(
  token: string,
  members: WorkspaceMemberCandidate[]
): WorkspaceMemberCandidate | null {
  const clean = normalizeToken(token);
  if (!clean || clean.includes('/')) return null; // skip org/team handles without member mapping

  // 1. Exact email match
  const byEmail = members.find((m) => m.email.toLowerCase() === clean);
  if (byEmail) return byEmail;

  // 2. Exact username match
  const byUsername = members.find(
    (m) => m.username && m.username.toLowerCase() === clean
  );
  if (byUsername) return byUsername;

  // 3. Email local-part match
  const byLocal = members.find((m) => m.email.toLowerCase().split('@')[0] === clean);
  if (byLocal) return byLocal;

  // 4. Display name exact match
  const byName = members.find(
    (m) => m.displayName.trim().toLowerCase() === clean
  );
  return byName ?? null;
}

export function suggestOwnerFromSignals(params: {
  filePath: string;
  codeownersContent?: string | null;
  recentCommits?: RecentCommitAuthor[];
  workspaceMembers: WorkspaceMemberCandidate[];
}): OwnerSuggestionResult {
  const { filePath, codeownersContent, recentCommits = [], workspaceMembers } = params;
  if (workspaceMembers.length === 0) {
    return {
      suggestedMember: null,
      source: 'none',
      reason: 'No active workspace members are available to suggest.',
    };
  }

  // 1. CODEOWNERS first
  if (codeownersContent && codeownersContent.trim()) {
    const rules = parseCodeowners(codeownersContent);
    const matchedRule = matchCodeowners(filePath, rules);
    if (matchedRule) {
      for (const ownerToken of matchedRule.owners) {
        const member = matchMember(ownerToken, workspaceMembers);
        if (member) {
          return {
            suggestedMember: member,
            source: 'codeowners',
            matchedRule: matchedRule.pattern,
            reason: `Matched CODEOWNERS rule "${matchedRule.pattern}" (${ownerToken}).`,
          };
        }
      }
    }
  }

  // 2. Recent commit history fallback (frequency among matched workspace members)
  const hitCounts = new Map<number, { member: WorkspaceMemberCandidate; count: number; lastDate: string }>();
  for (const commit of recentCommits) {
    const candidates = [commit.email, commit.login, commit.name].filter(
      (v): v is string => Boolean(v && v.trim())
    );
    let matched: WorkspaceMemberCandidate | null = null;
    for (const c of candidates) {
      matched = matchMember(c, workspaceMembers);
      if (matched) break;
    }
    if (!matched) continue;
    const prev = hitCounts.get(matched.userId);
    const nextCount = (prev?.count ?? 0) + 1;
    const nextDate =
      commit.date && (!prev?.lastDate || commit.date > prev.lastDate)
        ? commit.date
        : prev?.lastDate ?? '';
    hitCounts.set(matched.userId, { member: matched, count: nextCount, lastDate: nextDate });
  }

  if (hitCounts.size > 0) {
    const top = [...hitCounts.values()].sort(
      (a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate)
    )[0];
    return {
      suggestedMember: top.member,
      source: 'git_history',
      reason: `Most frequent recent contributor to ${filePath} (${top.count} recent commit${top.count === 1 ? '' : 's'}).`,
    };
  }

  return {
    suggestedMember: null,
    source: 'none',
    reason: 'No matching workspace member found in CODEOWNERS or recent commit history. Left unassigned.',
  };
}

export async function fetchOwnerSuggestionFromGitHub(params: {
  repoFullName: string;
  branch: string;
  filePath: string;
  workspaceMembers: WorkspaceMemberCandidate[];
  installationToken?: string;
}): Promise<OwnerSuggestionResult> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Commonly',
  };
  if (params.installationToken) {
    headers.Authorization = `Bearer ${params.installationToken}`;
  }

  const branch = params.branch.trim() || 'main';
  const cleanFilePath = params.filePath.trim().replace(/^\.\/+/, '').replace(/^\/+/, '');

  // Check standard CODEOWNERS locations
  let codeownersContent: string | null = null;
  for (const path of ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS']) {
    try {
      const r = await fetch(
        `https://api.github.com/repos/${params.repoFullName}/contents/${encodeURIComponent(path).replace(/%2F/g, '/')}?ref=${encodeURIComponent(branch)}`,
        { headers, signal: AbortSignal.timeout(6000) }
      );
      if (r.ok) {
        const j = (await r.json()) as { content?: string; encoding?: string };
        if (j.content && j.encoding === 'base64') {
          codeownersContent = Buffer.from(j.content, 'base64').toString('utf8');
          break;
        }
      }
    } catch {
      // continue to next location
    }
  }

  // Try CODEOWNERS match first before querying commits
  if (codeownersContent) {
    const quick = suggestOwnerFromSignals({
      filePath: cleanFilePath,
      codeownersContent,
      recentCommits: [],
      workspaceMembers: params.workspaceMembers,
    });
    if (quick.suggestedMember) return quick;
  }

  // Fall back to recent commit history for the specific file
  const recentCommits: RecentCommitAuthor[] = [];
  if (cleanFilePath) {
    try {
      const r = await fetch(
        `https://api.github.com/repos/${params.repoFullName}/commits?path=${encodeURIComponent(cleanFilePath)}&sha=${encodeURIComponent(branch)}&per_page=15`,
        { headers, signal: AbortSignal.timeout(7000) }
      );
      if (r.ok) {
        const list = (await r.json()) as Array<{
          author?: { login?: string } | null;
          commit?: { author?: { name?: string; email?: string; date?: string } };
        }>;
        for (const item of Array.isArray(list) ? list : []) {
          recentCommits.push({
            login: item.author?.login ?? null,
            email: item.commit?.author?.email ?? null,
            name: item.commit?.author?.name ?? null,
            date: item.commit?.author?.date ?? null,
          });
        }
      }
    } catch {
      // leave empty; returns unassigned cleanly
    }
  }

  return suggestOwnerFromSignals({
    filePath: cleanFilePath,
    codeownersContent,
    recentCommits,
    workspaceMembers: params.workspaceMembers,
  });
}
