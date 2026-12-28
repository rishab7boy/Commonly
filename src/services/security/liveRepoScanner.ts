import { createHash } from 'node:crypto';
import {
  evaluateFindingRisk,
  type SeverityLevel,
} from './riskEngine.ts';
import type { NormalizedFindingInput, RepoScanContext } from './scannerNormalizer.ts';
import { maskSecretSample, redactSecrets, sanitizePlainText } from './secretRedactor.ts';

const GITHUB_API = 'https://api.github.com';
const GITHUB_RAW = 'https://raw.githubusercontent.com';
const OSV_API = 'https://api.osv.dev/v1';

const REPO_NAME_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const MAX_PACKAGES_PER_SCAN = 180;
const MAX_FILES_TO_INSPECT = 35;
const MAX_FILE_BYTES = 220_000;
const MAX_ADVISORIES_TO_HYDRATE = 25;

function isValidRepoFullName(fullName: string): boolean {
  if (!REPO_NAME_RE.test(fullName)) return false;
  const [owner, repo] = fullName.split('/');
  if (!owner || !repo) return false;
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return false;
  return true;
}

interface ParsedPackage {
  ecosystem: 'npm' | 'PyPI' | 'Go';
  name: string;
  version: string;
  filePath: string;
}

interface TreeEntry {
  path: string;
  type: string;
  size?: number;
}

interface OsvVuln {
  id: string;
  summary?: string;
  details?: string;
  aliases?: string[];
  severity?: Array<{ type?: string; score?: string }>;
  database_specific?: { severity?: string };
  affected?: Array<{
    package?: { name?: string; ecosystem?: string };
    ranges?: Array<{ events?: Array<{ introduced?: string; fixed?: string }> }>;
  }>;
  references?: Array<{ type?: string; url?: string }>;
}

export interface LiveScanResult {
  findings: NormalizedFindingInput[];
  ranScanners: string[];
  notes: string[];
  stats: {
    branchUsed: string;
    filesScanned: number;
    packagesChecked: number;
    advisoriesFound: number;
    secretsFound: number;
    misconfigsFound: number;
    complete: boolean;
    truncated: boolean;
    rateLimited: boolean;
    osvComplete: boolean;
    scannedFiles: string[];
    scannedManifests: string[];
    blobPaths: string[];
    incompleteReasons: string[];
  };
}

function makeFingerprint(parts: Array<string | null | undefined>): string {
  return createHash('sha256')
    .update(parts.map((p) => (p ?? '').trim().toLowerCase()).join('|'))
    .digest('hex');
}

function githubHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Commonly-Security-Scanner',
  };
  if (token && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

function cleanVersion(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/^[\^~>=<\s]+/, '');
  if (!trimmed || /^(latest|\*|workspace:|file:|git\+|http|npm:)/i.test(trimmed)) return null;
  const m = trimmed.match(/^(\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?)/);
  return m ? m[1] : null;
}

function cvssToSeverity(score?: string): SeverityLevel | null {
  if (!score) return null;
  const num = Number.parseFloat(score);
  if (Number.isFinite(num)) {
    if (num >= 9.0) return 'critical';
    if (num >= 7.0) return 'high';
    if (num >= 4.0) return 'medium';
    return 'low';
  }
  return null;
}

function inferOsvSeverity(vuln: OsvVuln): SeverityLevel {
  const dbSev = String(vuln.database_specific?.severity || '').toUpperCase();
  if (dbSev === 'CRITICAL') return 'critical';
  if (dbSev === 'HIGH') return 'high';
  if (dbSev === 'MODERATE' || dbSev === 'MEDIUM') return 'medium';
  if (dbSev === 'LOW') return 'low';
  for (const s of vuln.severity ?? []) {
    const mapped = cvssToSeverity(s.score);
    if (mapped) return mapped;
  }
  return 'medium';
}

function extractFixedVersion(vuln: OsvVuln, pkgName: string): string | null {
  const lower = pkgName.toLowerCase();
  for (const aff of vuln.affected ?? []) {
    if (aff.package?.name && aff.package.name.toLowerCase() !== lower) continue;
    for (const r of aff.ranges ?? []) {
      for (const ev of r.events ?? []) {
        if (ev.fixed) return ev.fixed;
      }
    }
  }
  return null;
}

async function fetchRepoFile(
  repoFullName: string,
  branch: string,
  filePath: string,
  token?: string
): Promise<string | null> {
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  const encodedBranch = encodeURIComponent(branch);
  try {
    // Use GitHub raw URL (no API rate limit cost for public repos)
    const url = `${GITHUB_RAW}/${repoFullName}/${encodedBranch}/${encodedPath}`;
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token.trim()}`, 'User-Agent': 'Commonly-Security-Scanner' } : { 'User-Agent': 'Commonly-Security-Scanner' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const contentLen = Number(res.headers.get('content-length') || '0');
    if (contentLen > MAX_FILE_BYTES) return null;
    const text = await res.text();
    return text.length <= MAX_FILE_BYTES ? text : text.slice(0, MAX_FILE_BYTES);
  } catch {
    return null;
  }
}

function parsePackageLock(content: string, filePath: string): ParsedPackage[] {
  const out: ParsedPackage[] = [];
  const seen = new Set<string>();
  try {
    const json = JSON.parse(content) as {
      packages?: Record<string, { version?: string; dev?: boolean }>;
      dependencies?: Record<string, { version?: string }>;
    };
    if (json.packages && typeof json.packages === 'object') {
      for (const [key, meta] of Object.entries(json.packages)) {
        if (!key.startsWith('node_modules/') || !meta?.version) continue;
        const name = key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);
        const ver = cleanVersion(meta.version);
        if (!name || !ver) continue;
        const id = `${name}@${ver}`;
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ ecosystem: 'npm', name, version: ver, filePath });
        if (out.length >= MAX_PACKAGES_PER_SCAN) break;
      }
    } else if (json.dependencies && typeof json.dependencies === 'object') {
      for (const [name, meta] of Object.entries(json.dependencies)) {
        const ver = cleanVersion(meta?.version);
        if (!name || !ver) continue;
        const id = `${name}@${ver}`;
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ ecosystem: 'npm', name, version: ver, filePath });
        if (out.length >= MAX_PACKAGES_PER_SCAN) break;
      }
    }
  } catch {
    // ignore malformed lockfile
  }
  return out;
}

function parsePackageJson(content: string, filePath: string): ParsedPackage[] {
  const out: ParsedPackage[] = [];
  try {
    const json = JSON.parse(content) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    for (const group of [json.dependencies, json.devDependencies]) {
      if (!group || typeof group !== 'object') continue;
      for (const [name, spec] of Object.entries(group)) {
        const ver = cleanVersion(spec);
        if (!ver) continue;
        out.push({ ecosystem: 'npm', name, version: ver, filePath });
        if (out.length >= MAX_PACKAGES_PER_SCAN) return out;
      }
    }
  } catch {
    // ignore malformed package.json
  }
  return out;
}

function parseRequirementsTxt(content: string, filePath: string): ParsedPackage[] {
  const out: ParsedPackage[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split('#')[0].trim();
    const m = line.match(/^([A-Za-z0-9_.-]+)==(\d+\.\d+[A-Za-z0-9.-]*)/);
    if (m) {
      out.push({ ecosystem: 'PyPI', name: m[1], version: m[2], filePath });
      if (out.length >= MAX_PACKAGES_PER_SCAN) break;
    }
  }
  return out;
}

function parseGoMod(content: string, filePath: string): ParsedPackage[] {
  const out: ParsedPackage[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split('//')[0].trim();
    const m = line.match(/^([a-z0-9.-]+\.[a-z]{2,}\/[^\s]+)\s+v(\d+\.\d+\.\d+[A-Za-z0-9.-]*)/i);
    if (m) {
      out.push({ ecosystem: 'Go', name: m[1], version: `v${m[2]}`, filePath });
      if (out.length >= MAX_PACKAGES_PER_SCAN) break;
    }
  }
  return out;
}

async function queryOsvPackages(
  packages: ParsedPackage[],
  repoCtx: RepoScanContext
): Promise<{ findings: NormalizedFindingInput[]; advisoriesCount: number }> {
  if (packages.length === 0) return { findings: [], advisoriesCount: 0 };

  const capped = packages.slice(0, MAX_PACKAGES_PER_SCAN);
  const queries = capped.map((p) => ({
    package: { name: p.name, ecosystem: p.ecosystem },
    version: p.version,
  }));

  const batchRes = await fetch(`${OSV_API}/querybatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Commonly-Security-Scanner' },
    body: JSON.stringify({ queries }),
    signal: AbortSignal.timeout(12000),
  });

  if (!batchRes.ok) {
    throw new Error(`OSV.dev vulnerability database returned HTTP ${batchRes.status}.`);
  }

  const batchJson = (await batchRes.json()) as {
    results?: Array<{ vulns?: Array<{ id: string; modified?: string }> }>;
  };

  const pairs: Array<{ pkg: ParsedPackage; vulnId: string }> = [];
  const uniqueIds = new Set<string>();
  const results = batchJson.results ?? [];

  for (let i = 0; i < results.length && i < capped.length; i++) {
    for (const v of results[i]?.vulns ?? []) {
      if (!v?.id) continue;
      pairs.push({ pkg: capped[i], vulnId: v.id });
      uniqueIds.add(v.id);
    }
  }

  if (pairs.length === 0) return { findings: [], advisoriesCount: 0 };

  // Hydrate advisory details for top unique IDs
  const idsToFetch = [...uniqueIds].slice(0, MAX_ADVISORIES_TO_HYDRATE);
  const detailsMap = new Map<string, OsvVuln>();

  const chunkSize = 6;
  for (let i = 0; i < idsToFetch.length; i += chunkSize) {
    const chunk = idsToFetch.slice(i, i + chunkSize);
    await Promise.all(
      chunk.map(async (id) => {
        try {
          const r = await fetch(`${OSV_API}/vulns/${encodeURIComponent(id)}`, {
            headers: { 'User-Agent': 'Commonly-Security-Scanner' },
            signal: AbortSignal.timeout(7000),
          });
          if (r.ok) {
            const v = (await r.json()) as OsvVuln;
            detailsMap.set(id, v);
          }
        } catch {
          // leave unhydrated fallback
        }
      })
    );
  }

  const findings: NormalizedFindingInput[] = [];
  const seenKey = new Set<string>();

  for (const { pkg, vulnId } of pairs) {
    const dedupe = `${pkg.name}@${pkg.version}|${vulnId}`;
    if (seenKey.has(dedupe)) continue;
    seenKey.add(dedupe);

    const vuln = detailsMap.get(vulnId) ?? { id: vulnId };
    const cve = vuln.aliases?.find((a) => a.startsWith('CVE-')) ?? null;
    const severity = inferOsvSeverity(vuln);
    const fixedVersion = extractFixedVersion(vuln, pkg.name);
    const summary = sanitizePlainText(
      vuln.summary || vuln.details?.slice(0, 180) || `Known vulnerability ${vulnId} in ${pkg.name}`,
      220
    );
    const advisoryUrl =
      vuln.references?.find((r) => r.url?.startsWith('https://'))?.url ||
      `https://osv.dev/vulnerability/${encodeURIComponent(vulnId)}`;

    const risk = evaluateFindingRisk({
      severity,
      exploitAvailable: Boolean(cve) && (severity === 'critical' || severity === 'high'),
      activelyExploited: false,
      environment: repoCtx.environment,
      internetExposed: repoCtx.internetExposed,
      hasFix: Boolean(fixedVersion),
      businessCriticality: repoCtx.businessCriticality,
      findingType: 'vulnerability',
    });

    findings.push({
      fingerprint: makeFingerprint([repoCtx.repoFullName, 'live-osv', pkg.filePath, pkg.name, cve || vulnId]),
      sourceScanner: 'osv-scanner',
      findingType: 'vulnerability',
      title: `${cve || vulnId}: ${summary}`.slice(0, 180),
      severity,
      cveId: cve || vulnId,
      advisoryUrl,
      packageOrFile: pkg.name,
      installedVersion: pkg.version,
      fixedVersion,
      description: redactSecrets(
        vuln.details || `Live OSV.dev advisory ${vulnId} affecting ${pkg.name} ${pkg.version} (${pkg.ecosystem}).`,
        1200
      ),
      redactedEvidence: `${pkg.filePath}: ${pkg.name}@${pkg.version} matched ${cve || vulnId} via live OSV.dev lookup`,
      remediation: fixedVersion
        ? `Upgrade ${pkg.name} from ${pkg.version} to ${fixedVersion} or later, run tests, and re-scan to verify.`
        : `Review advisory ${cve || vulnId} on OSV.dev for mitigation steps or consider replacing ${pkg.name}.`,
      exploitAvailable: Boolean(cve) && (severity === 'critical' || severity === 'high'),
      activelyExploited: false,
      filePath: pkg.filePath,
      lineNumber: null,
      priorityScore: risk.score,
      priorityBucket: risk.bucket,
      priorityAction: risk.recommendedAction,
      priorityReasons: risk.reasons,
    });

    if (findings.length >= 40) break;
  }

  return { findings, advisoriesCount: pairs.length };
}

const LIVE_SECRET_RULES: Array<{
  ruleId: string;
  label: string;
  severity: SeverityLevel;
  regex: RegExp;
}> = [
  {
    ruleId: 'aws-access-key',
    label: 'Possible AWS Access Key ID',
    severity: 'critical',
    regex: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/,
  },
  {
    ruleId: 'github-token',
    label: 'Possible GitHub Personal Access Token',
    severity: 'critical',
    regex: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,255}\b|\bgithub_pat_[A-Za-z0-9_]{22,255}\b/,
  },
  {
    ruleId: 'stripe-live-key',
    label: 'Possible Stripe Live Secret Key',
    severity: 'critical',
    regex: /\b(sk|rk)_live_[0-9A-Za-z]{16,99}\b/,
  },
  {
    ruleId: 'slack-token',
    label: 'Possible Slack API Token',
    severity: 'high',
    regex: /\bxox[baprs]-[0-9A-Za-z-]{16,120}\b/,
  },
  {
    ruleId: 'private-key-block',
    label: 'Embedded Private Key Block',
    severity: 'critical',
    regex: /-----BEGIN (RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/,
  },
  {
    ruleId: 'db-uri-password',
    label: 'Hardcoded Database URI Credentials',
    severity: 'high',
    regex: /\b(postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis):\/\/([^:\s]+):([^@\s]{4,})@(?!localhost|127\.0\.0\.1|host|example)/i,
  },
];

function isPlaceholderLine(line: string): boolean {
  return /REPLACE_ME|YOUR_|EXAMPLE|DUMMY|FAKE|PLACEHOLDER|<.*>|\*\*\*\*|REDACTED|process\.env/i.test(line);
}

function scanFileForSecretsAndMisconfigs(
  filePath: string,
  content: string,
  repoCtx: RepoScanContext
): NormalizedFindingInput[] {
  const out: NormalizedFindingInput[] = [];
  const lowerPath = filePath.toLowerCase();
  const isExampleFile = /\.(example|sample|template)$/.test(lowerPath) || lowerPath.includes('test');
  const lines = content.split(/\r?\n/);

  // 1. Secret patterns
  if (!isExampleFile) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line || line.length > 500 || isPlaceholderLine(line)) continue;
      for (const rule of LIVE_SECRET_RULES) {
        const match = line.match(rule.regex);
        if (!match) continue;
        const masked = maskSecretSample(match[0]);
        const risk = evaluateFindingRisk({
          severity: rule.severity,
          exploitAvailable: true,
          activelyExploited: false,
          environment: repoCtx.environment,
          internetExposed: repoCtx.internetExposed,
          hasFix: true,
          businessCriticality: repoCtx.businessCriticality,
          findingType: 'secret',
        });
        out.push({
          fingerprint: makeFingerprint([repoCtx.repoFullName, 'live-secret', rule.ruleId, filePath, String(i + 1)]),
          sourceScanner: 'trivy',
          findingType: 'secret',
          title: `${rule.label} in ${filePath}`,
          severity: rule.severity,
          cveId: null,
          advisoryUrl: null,
          packageOrFile: filePath,
          installedVersion: null,
          fixedVersion: null,
          description: `Live repository inspection detected a pattern matching ${rule.label} in ${filePath} at line ${i + 1}. The value has been masked and never stored in plain text.`,
          redactedEvidence: `${filePath}:${i + 1} -> ${masked}`,
          remediation: 'Rotate the credential immediately in the provider console, revoke the exposed value, check audit logs for misuse, and move secrets into environment variables or a secret manager.',
          exploitAvailable: true,
          activelyExploited: false,
          filePath,
          lineNumber: i + 1,
          priorityScore: risk.score,
          priorityBucket: risk.bucket,
          priorityAction: risk.recommendedAction,
          priorityReasons: risk.reasons,
        });
        if (out.length >= 15) break;
      }
      if (out.length >= 15) break;
    }
  }

  // 2. Committed .env file check
  const baseName = lowerPath.split('/').pop() || '';
  if ((baseName === '.env' || baseName === '.env.production' || baseName === '.env.local') && !isExampleFile) {
    const risk = evaluateFindingRisk({
      severity: 'high',
      exploitAvailable: false,
      activelyExploited: false,
      environment: repoCtx.environment,
      internetExposed: repoCtx.internetExposed,
      hasFix: true,
      businessCriticality: repoCtx.businessCriticality,
      findingType: 'misconfiguration',
    });
    out.push({
      fingerprint: makeFingerprint([repoCtx.repoFullName, 'live-config', 'committed-env', filePath]),
      sourceScanner: 'trivy',
      findingType: 'misconfiguration',
      title: `Environment file committed to git: ${filePath}`,
      severity: 'high',
      cveId: null,
      advisoryUrl: null,
      packageOrFile: filePath,
      installedVersion: null,
      fixedVersion: null,
      description: `${filePath} is committed directly to version control. Environment files frequently contain secrets or private configuration.`,
      redactedEvidence: `Tracked file detected: ${filePath}`,
      remediation: 'Remove the file from git tracking, add it to .gitignore, rotate any secrets inside it, and commit a placeholder .env.example instead.',
      exploitAvailable: false,
      activelyExploited: false,
      filePath,
      lineNumber: 1,
      priorityScore: risk.score,
      priorityBucket: risk.bucket,
      priorityAction: risk.recommendedAction,
      priorityReasons: risk.reasons,
    });
  }

  // 3. Dockerfile checks
  if (baseName === 'dockerfile' || baseName.startsWith('dockerfile.')) {
    const hasUser = /^\s*USER\s+(?!root\b|0\b)\S+/im.test(content);
    const hasLatest = /^\s*FROM\s+\S+:latest(\s|$)/im.test(content);
    if (!hasUser) {
      const risk = evaluateFindingRisk({
        severity: 'medium',
        exploitAvailable: false,
        activelyExploited: false,
        environment: repoCtx.environment,
        internetExposed: repoCtx.internetExposed,
        hasFix: true,
        businessCriticality: repoCtx.businessCriticality,
        findingType: 'misconfiguration',
      });
      out.push({
        fingerprint: makeFingerprint([repoCtx.repoFullName, 'live-config', 'docker-no-user', filePath]),
        sourceScanner: 'trivy',
        findingType: 'misconfiguration',
        title: `Container runs without non-root USER in ${filePath}`,
        severity: 'medium',
        cveId: null,
        advisoryUrl: null,
        packageOrFile: filePath,
        installedVersion: null,
        fixedVersion: null,
        description: `No non-root USER instruction was detected in ${filePath}. Running containers as root increases blast radius after a compromise.`,
        redactedEvidence: `${filePath}: missing non-root USER instruction`,
        remediation: 'Create and switch to a dedicated non-root user (for example USER node or USER appuser) before the CMD/ENTRYPOINT instruction.',
        exploitAvailable: false,
        activelyExploited: false,
        filePath,
        lineNumber: 1,
        priorityScore: risk.score,
        priorityBucket: risk.bucket,
        priorityAction: risk.recommendedAction,
        priorityReasons: risk.reasons,
      });
    }
    if (hasLatest) {
      const risk = evaluateFindingRisk({
        severity: 'low',
        exploitAvailable: false,
        activelyExploited: false,
        environment: repoCtx.environment,
        internetExposed: repoCtx.internetExposed,
        hasFix: true,
        businessCriticality: repoCtx.businessCriticality,
        findingType: 'misconfiguration',
      });
      out.push({
        fingerprint: makeFingerprint([repoCtx.repoFullName, 'live-config', 'docker-latest', filePath]),
        sourceScanner: 'trivy',
        findingType: 'misconfiguration',
        title: `Unpinned :latest base image tag in ${filePath}`,
        severity: 'low',
        cveId: null,
        advisoryUrl: null,
        packageOrFile: filePath,
        installedVersion: null,
        fixedVersion: null,
        description: `${filePath} uses a floating :latest container image tag, which can pull unexpected or vulnerable updates between builds.`,
        redactedEvidence: `${filePath}: FROM ...:latest`,
        remediation: 'Pin the base image to an explicit version tag or SHA-256 digest.',
        exploitAvailable: false,
        activelyExploited: false,
        filePath,
        lineNumber: 1,
        priorityScore: risk.score,
        priorityBucket: risk.bucket,
        priorityAction: risk.recommendedAction,
        priorityReasons: risk.reasons,
      });
    }
  }

  // 4. Public bucket / open IaC checks
  if (/\.(tf|yaml|yml|json)$/.test(lowerPath)) {
    if (/acl\s*=\s*["']public-read(-write)?["']/i.test(content)) {
      const risk = evaluateFindingRisk({
        severity: 'critical',
        exploitAvailable: true,
        activelyExploited: false,
        environment: repoCtx.environment,
        internetExposed: true,
        hasFix: true,
        businessCriticality: repoCtx.businessCriticality,
        findingType: 'misconfiguration',
      });
      out.push({
        fingerprint: makeFingerprint([repoCtx.repoFullName, 'live-config', 'public-bucket-acl', filePath]),
        sourceScanner: 'trivy',
        findingType: 'misconfiguration',
        title: `Public storage ACL configured in ${filePath}`,
        severity: 'critical',
        cveId: null,
        advisoryUrl: null,
        packageOrFile: filePath,
        installedVersion: null,
        fixedVersion: null,
        description: `Detected public-read or public-read-write ACL setting inside ${filePath}.`,
        redactedEvidence: `${filePath}: acl = "public-read*"`,
        remediation: 'Change bucket ACL to private, enable block public access settings, and grant least-privilege IAM permissions.',
        exploitAvailable: true,
        activelyExploited: false,
        filePath,
        lineNumber: null,
        priorityScore: risk.score,
        priorityBucket: risk.bucket,
        priorityAction: risk.recommendedAction,
        priorityReasons: risk.reasons,
      });
    }
  }

  // 5. GitHub Actions overly broad permissions
  if (lowerPath.includes('.github/workflows/') && /\.(yml|yaml)$/.test(lowerPath)) {
    if (/permissions:\s*write-all/i.test(content)) {
      const risk = evaluateFindingRisk({
        severity: 'high',
        exploitAvailable: false,
        activelyExploited: false,
        environment: repoCtx.environment,
        internetExposed: repoCtx.internetExposed,
        hasFix: true,
        businessCriticality: repoCtx.businessCriticality,
        findingType: 'misconfiguration',
      });
      out.push({
        fingerprint: makeFingerprint([repoCtx.repoFullName, 'live-config', 'gha-write-all', filePath]),
        sourceScanner: 'trivy',
        findingType: 'misconfiguration',
        title: `GitHub Actions workflow uses permissions: write-all (${filePath})`,
        severity: 'high',
        cveId: null,
        advisoryUrl: null,
        packageOrFile: filePath,
        installedVersion: null,
        fixedVersion: null,
        description: `Workflow ${filePath} requests blanket write-all token permissions instead of least privilege.`,
        redactedEvidence: `${filePath}: permissions: write-all`,
        remediation: 'Replace write-all with explicit minimal permissions (for example contents: read).',
        exploitAvailable: false,
        activelyExploited: false,
        filePath,
        lineNumber: null,
        priorityScore: risk.score,
        priorityBucket: risk.bucket,
        priorityAction: risk.recommendedAction,
        priorityReasons: risk.reasons,
      });
    }
  }

  // 6. Disabled TLS verification
  if (/\.(js|ts|mjs|cjs|py)$/.test(lowerPath) && !isExampleFile) {
    if (/rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]0['"]/i.test(content)) {
      const risk = evaluateFindingRisk({
        severity: 'high',
        exploitAvailable: false,
        activelyExploited: false,
        environment: repoCtx.environment,
        internetExposed: repoCtx.internetExposed,
        hasFix: true,
        businessCriticality: repoCtx.businessCriticality,
        findingType: 'misconfiguration',
      });
      out.push({
        fingerprint: makeFingerprint([repoCtx.repoFullName, 'live-config', 'tls-disabled', filePath]),
        sourceScanner: 'trivy',
        findingType: 'misconfiguration',
        title: `TLS certificate verification disabled in ${filePath}`,
        severity: 'high',
        cveId: null,
        advisoryUrl: null,
        packageOrFile: filePath,
        installedVersion: null,
        fixedVersion: null,
        description: `${filePath} disables TLS certificate validation, exposing outbound requests to interception.`,
        redactedEvidence: `${filePath}: rejectUnauthorized: false / TLS check disabled`,
        remediation: 'Remove the TLS bypass and configure trusted CA certificates instead.',
        exploitAvailable: false,
        activelyExploited: false,
        filePath,
        lineNumber: null,
        priorityScore: risk.score,
        priorityBucket: risk.bucket,
        priorityAction: risk.recommendedAction,
        priorityReasons: risk.reasons,
      });
    }
  }

  return out;
}

/**
 * Performs a REAL, live security scan of a GitHub repository directly over HTTPS
 * using the GitHub REST API + Google's public OSV.dev Batch API + secret & config inspection.
 * Requires zero local binaries (trivy/osv-scanner) and never fabricates findings.
 */
export async function runLiveGitHubAndOsvScan(params: {
  repoCtx: RepoScanContext;
  branch: string;
  githubToken?: string;
}): Promise<LiveScanResult> {
  const fullName = params.repoCtx.repoFullName.trim();
  if (!isValidRepoFullName(fullName)) {
    throw new Error('Invalid repository name. Expected format: owner/repository.');
  }

  const headers = githubHeaders(params.githubToken);

  // 1. Fetch repository metadata so we know real default branch and visibility
  let branchUsed = params.branch?.trim() || 'main';
  const metaRes = await fetch(`${GITHUB_API}/repos/${fullName}`, {
    headers,
    signal: AbortSignal.timeout(8000),
  });

  if (metaRes.status === 401) {
    throw new Error(
      'GitHub rejected the provided token (HTTP 401). Check that the token is valid, not expired, and has read-only repository contents access.'
    );
  }
  if (metaRes.status === 404) {
    throw new Error(
      `GitHub repository "${fullName}" was not found or is private. For private repos, supply a read-only GitHub token when scanning or connect a GitHub App.`
    );
  }
  if (metaRes.status === 403) {
    throw new Error(
      'GitHub API rate limit reached for unauthenticated requests. Try again shortly or provide a read-only GitHub token for this scan.'
    );
  }
  if (!metaRes.ok) {
    throw new Error(`Unable to read repository metadata from GitHub (HTTP ${metaRes.status}).`);
  }

  const metaJson = (await metaRes.json()) as { default_branch?: string };
  if (metaJson.default_branch && (!params.branch || params.branch === 'main')) {
    branchUsed = metaJson.default_branch;
  }

  // 2. Fetch repository file tree
  let treeRes = await fetch(
    `${GITHUB_API}/repos/${fullName}/git/trees/${encodeURIComponent(branchUsed)}?recursive=1`,
    { headers, signal: AbortSignal.timeout(10000) }
  );
  if (treeRes.status === 404 && metaJson.default_branch && metaJson.default_branch !== branchUsed) {
    branchUsed = metaJson.default_branch;
    treeRes = await fetch(
      `${GITHUB_API}/repos/${fullName}/git/trees/${encodeURIComponent(branchUsed)}?recursive=1`,
      { headers, signal: AbortSignal.timeout(10000) }
    );
  }
  if (!treeRes.ok) {
    throw new Error(`Could not list repository files on branch "${branchUsed}" (HTTP ${treeRes.status}).`);
  }

  const treeJson = (await treeRes.json()) as { tree?: TreeEntry[]; truncated?: boolean };
  const incompleteReasons: string[] = [];
  const treeTruncated = Boolean(treeJson.truncated);
  if (treeTruncated) {
    incompleteReasons.push('GitHub returned a truncated file tree for this repository.');
  }
  const blobs = (treeJson.tree ?? []).filter((e) => e.type === 'blob' && !e.path.includes('node_modules/'));

  // 3. Find dependency manifests
  const allLockPaths = blobs
    .map((b) => b.path)
    .filter((p) => {
      const base = p.split('/').pop() || '';
      return (
        base === 'package-lock.json' ||
        base === 'package.json' ||
        base === 'requirements.txt' ||
        base === 'go.mod'
      );
    });
  if (allLockPaths.length > 8) {
    incompleteReasons.push(`Only 8 of ${allLockPaths.length} dependency manifests were inspected.`);
  }
  const lockPaths = allLockPaths.slice(0, 8);

  // Prefer package-lock.json over package.json when in same dir
  const lockDirs = new Set(
    lockPaths
      .filter((p) => p.endsWith('package-lock.json'))
      .map((p) => p.split('/').slice(0, -1).join('/'))
  );
  const selectedManifests = lockPaths.filter((p) => {
    if (p.endsWith('package.json')) {
      const dir = p.split('/').slice(0, -1).join('/');
      return !lockDirs.has(dir);
    }
    return true;
  });

  const packages: ParsedPackage[] = [];
  const scannedManifests: string[] = [];
  let manifestSkipped = false;
  for (const mf of selectedManifests) {
    const content = await fetchRepoFile(fullName, branchUsed, mf, params.githubToken);
    if (!content) {
      manifestSkipped = true;
      incompleteReasons.push(`Could not fetch manifest ${mf}.`);
      continue;
    }
    scannedManifests.push(mf);
    if (mf.endsWith('package-lock.json')) packages.push(...parsePackageLock(content, mf));
    else if (mf.endsWith('package.json')) packages.push(...parsePackageJson(content, mf));
    else if (mf.endsWith('requirements.txt')) packages.push(...parseRequirementsTxt(content, mf));
    else if (mf.endsWith('go.mod')) packages.push(...parseGoMod(content, mf));
    if (packages.length >= MAX_PACKAGES_PER_SCAN) {
      incompleteReasons.push(`Dependency scan capped at ${MAX_PACKAGES_PER_SCAN} packages.`);
      break;
    }
  }

  const findings: NormalizedFindingInput[] = [];
  const ranScanners: string[] = [];
  const notes: string[] = [];

  // 4. Query live OSV.dev Batch API for real CVEs
  let advisoriesFound = 0;
  let osvComplete = false;
  if (packages.length === 0) {
    osvComplete = !manifestSkipped && !treeTruncated && allLockPaths.length <= 8;
    if (osvComplete) {
      ranScanners.push('osv-scanner');
    }
    notes.push('No supported dependency manifests (package-lock.json, package.json, requirements.txt, go.mod) found to query on OSV.dev.');
  } else {
    try {
      const osvRes = await queryOsvPackages(packages, params.repoCtx);
      findings.push(...osvRes.findings);
      advisoriesFound = osvRes.advisoriesCount;
      osvComplete =
        !manifestSkipped &&
        !treeTruncated &&
        allLockPaths.length <= 8 &&
        packages.length < MAX_PACKAGES_PER_SCAN;
      if (osvComplete) {
        ranScanners.push('osv-scanner');
      }
      notes.push(`Checked ${packages.length} dependency version(s) against live OSV.dev API.`);
    } catch (err) {
      osvComplete = false;
      const errMsg = err instanceof Error ? err.message : 'unavailable';
      incompleteReasons.push(`OSV.dev lookup failed: ${errMsg}`);
      notes.push(`OSV.dev lookup warning: ${errMsg}`);
    }
  }

  // 5. Inspect high-value files for leaked secrets & misconfigurations
  const candidateFiles = blobs
    .filter((b) => (b.size ?? 0) <= MAX_FILE_BYTES)
    .map((b) => b.path)
    .filter((p) => {
      const lower = p.toLowerCase();
      if (/(dist\/|build\/|coverage\/|\.min\.js$|\.lock$|package-lock\.json$|\.png$|\.jpg$|\.svg$|\.mp4$|\.pdf$|\.woff)/.test(lower)) {
        return false;
      }
      const base = lower.split('/').pop() || '';
      if (base === '.env' || base === '.env.local' || base === '.env.production') return true;
      if (base === 'dockerfile' || base.startsWith('dockerfile.')) return true;
      if (lower.includes('.github/workflows/') && /\.(yml|yaml)$/.test(lower)) return true;
      if (/\.(tf|tfvars)$/.test(lower)) return true;
      if (/(config|server|auth|firebase|db|database|env|secret|api|deploy|docker|k8s|helm)/.test(lower) && /\.(js|ts|mjs|py|yml|yaml|json)$/.test(lower)) {
        return true;
      }
      return false;
    });
  if (candidateFiles.length > MAX_FILES_TO_INSPECT) {
    incompleteReasons.push(`Only ${MAX_FILES_TO_INSPECT} of ${candidateFiles.length} config/source files were inspected.`);
  }
  const filesToInspect = candidateFiles.slice(0, MAX_FILES_TO_INSPECT);

  let filesScanned = 0;
  let filesSkipped = false;
  let secretsFound = 0;
  let misconfigsFound = 0;
  const scannedFiles: string[] = [];

  const batchSize = 5;
  for (let i = 0; i < filesToInspect.length; i += batchSize) {
    const batch = filesToInspect.slice(i, i + batchSize);
    const fetched = await Promise.all(
      batch.map(async (fp) => ({ fp, content: await fetchRepoFile(fullName, branchUsed, fp, params.githubToken) }))
    );
    for (const item of fetched) {
      if (item.content === null) {
        filesSkipped = true;
        incompleteReasons.push(`Could not fetch file ${item.fp}.`);
        continue;
      }
      filesScanned += 1;
      scannedFiles.push(item.fp);
      const found = scanFileForSecretsAndMisconfigs(item.fp, item.content, params.repoCtx);
      for (const f of found) {
        if (f.findingType === 'secret') secretsFound += 1;
        else if (f.findingType === 'misconfiguration') misconfigsFound += 1;
        findings.push(f);
      }
    }
  }

  const fileScanComplete =
    !treeTruncated && !filesSkipped && candidateFiles.length <= MAX_FILES_TO_INSPECT;
  if (fileScanComplete) {
    ranScanners.push('trivy');
  }
  notes.push(`Inspected ${filesScanned} config/source file(s) on branch "${branchUsed}" for secrets and misconfigurations.`);

  const complete = osvComplete && fileScanComplete && incompleteReasons.length === 0;
  if (!complete) {
    notes.push(`Partial scan — existing open findings will not be auto-closed (${incompleteReasons.join(' ')})`);
  }

  return {
    findings,
    ranScanners,
    notes,
    stats: {
      branchUsed,
      filesScanned,
      packagesChecked: packages.length,
      advisoriesFound,
      secretsFound,
      misconfigsFound,
      complete,
      truncated: treeTruncated,
      rateLimited: false,
      osvComplete,
      scannedFiles: [...new Set([...scannedFiles, ...scannedManifests])],
      scannedManifests,
      blobPaths: blobs.map((b) => b.path),
      incompleteReasons,
    },
  };
}

export interface GitHubRepoSummary {
  fullName: string;
  name: string;
  defaultBranch: string;
  visibility: 'public' | 'private';
  language: string | null;
  updatedAt: string | null;
  description: string | null;
}

const GITHUB_LOGIN_RE = /^[A-Za-z0-9-]{1,39}$/;
const GITHUB_NUMERIC_ID_RE = /^\d{1,20}$/;

/**
 * Lists a signed-in user's real GitHub repositories over HTTPS.
 * - With an ephemeral OAuth token: lists both public and private repos (owner/collaborator/org).
 * - With only a numeric GitHub user ID (from Firebase providerData): lists all public repos.
 * Never logs or persists tokens.
 */
export async function listGitHubUserRepositories(params: {
  githubToken?: string;
  githubUserId?: string;
}): Promise<{ login: string; includesPrivate: boolean; repos: GitHubRepoSummary[] }> {
  const token = params.githubToken?.trim() || '';
  const numericId = params.githubUserId?.trim() || '';

  const mapRepo = (r: {
    full_name?: string;
    name?: string;
    default_branch?: string;
    private?: boolean;
    language?: string | null;
    updated_at?: string | null;
    description?: string | null;
  }): GitHubRepoSummary | null => {
    if (!r.full_name || !isValidRepoFullName(r.full_name)) return null;
    return {
      fullName: r.full_name,
      name: sanitizePlainText(r.name || r.full_name.split('/')[1], 100),
      defaultBranch: sanitizePlainText(r.default_branch || 'main', 60) || 'main',
      visibility: r.private ? 'private' : 'public',
      language: r.language ? sanitizePlainText(r.language, 40) : null,
      updatedAt: r.updated_at || null,
      description: r.description ? sanitizePlainText(r.description, 180) : null,
    };
  };

  if (token) {
    const headers = githubHeaders(token);
    const userRes = await fetch(`${GITHUB_API}/user`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (userRes.status === 401) {
      throw new Error('GitHub session token expired or was rejected. Reconnect your GitHub account to continue.');
    }
    if (userRes.status === 403) {
      throw new Error('GitHub API rate limit reached. Please try again in a moment.');
    }
    if (!userRes.ok) {
      throw new Error(`Could not fetch GitHub profile (HTTP ${userRes.status}).`);
    }
    const userJson = (await userRes.json()) as { login?: string };
    const login = userJson.login || 'github-user';

    const reposRes = await fetch(
      `${GITHUB_API}/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator,organization_member`,
      { headers, signal: AbortSignal.timeout(10000) }
    );
    if (!reposRes.ok) {
      throw new Error(`Could not list GitHub repositories (HTTP ${reposRes.status}).`);
    }
    const reposJson = (await reposRes.json()) as Array<{
      full_name?: string;
      name?: string;
      default_branch?: string;
      private?: boolean;
      language?: string | null;
      updated_at?: string | null;
      description?: string | null;
    }>;

    const repos = (Array.isArray(reposJson) ? reposJson : [])
      .map(mapRepo)
      .filter((item): item is GitHubRepoSummary => item !== null);

    return { login, includesPrivate: true, repos };
  }

  if (numericId) {
    if (!GITHUB_NUMERIC_ID_RE.test(numericId)) {
      throw new Error('Invalid GitHub user ID.');
    }
    const headers = githubHeaders();
    const userRes = await fetch(`${GITHUB_API}/user/${numericId}`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (userRes.status === 403) {
      throw new Error('GitHub API rate limit reached for unauthenticated requests. Connect your read-only GitHub identity or try again shortly.');
    }
    if (!userRes.ok) {
      throw new Error(`Could not resolve GitHub account (HTTP ${userRes.status}).`);
    }
    const userJson = (await userRes.json()) as { login?: string };
    const login = userJson.login || '';
    if (!GITHUB_LOGIN_RE.test(login)) {
      throw new Error('GitHub returned an unexpected username.');
    }

    const reposRes = await fetch(
      `${GITHUB_API}/users/${encodeURIComponent(login)}/repos?sort=updated&per_page=50&type=owner`,
      { headers, signal: AbortSignal.timeout(10000) }
    );
    if (reposRes.status === 403) {
      throw new Error('GitHub API rate limit reached. Connect your read-only GitHub identity or try again shortly.');
    }
    if (!reposRes.ok) {
      throw new Error(`Could not list public repositories for ${login} (HTTP ${reposRes.status}).`);
    }
    const reposJson = (await reposRes.json()) as Array<{
      full_name?: string;
      name?: string;
      default_branch?: string;
      private?: boolean;
      language?: string | null;
      updated_at?: string | null;
      description?: string | null;
    }>;

    const repos = (Array.isArray(reposJson) ? reposJson : [])
      .map(mapRepo)
      .filter((item): item is GitHubRepoSummary => item !== null);

    return { login, includesPrivate: false, repos };
  }

  throw new Error('Sign in with GitHub or provide a GitHub token to list your repositories.');
}
