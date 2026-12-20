import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  evaluateFindingRisk,
  type BusinessCriticality,
  type RepoEnvironment,
  type SeverityLevel,
} from './riskEngine.ts';
import { maskSecretSample, redactSecrets, sanitizePlainText } from './secretRedactor.ts';

const execFileAsync = promisify(execFile);

export interface NormalizedFindingInput {
  fingerprint: string;
  sourceScanner: 'trivy' | 'osv-scanner';
  findingType: 'vulnerability' | 'secret' | 'misconfiguration';
  title: string;
  severity: SeverityLevel;
  cveId: string | null;
  advisoryUrl: string | null;
  packageOrFile: string;
  installedVersion: string | null;
  fixedVersion: string | null;
  description: string;
  redactedEvidence: string;
  remediation: string;
  exploitAvailable: boolean;
  activelyExploited: boolean;
  filePath: string;
  lineNumber: number | null;
  priorityScore: number;
  priorityBucket: string;
  priorityAction: string;
  priorityReasons: string[];
}

export interface RepoScanContext {
  repoFullName: string;
  environment: RepoEnvironment;
  internetExposed: boolean;
  businessCriticality: BusinessCriticality;
}

export interface ScannerAvailability {
  trivyAvailable: boolean;
  trivyBinary: string;
  osvAvailable: boolean;
  osvBinary: string;
}

function normalizeSeverity(raw: unknown): SeverityLevel {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'critical') return 'critical';
  if (s === 'high') return 'high';
  if (s === 'medium' || s === 'moderate') return 'medium';
  return 'low';
}

function makeFingerprint(parts: Array<string | null | undefined>): string {
  return createHash('sha256')
    .update(parts.map((p) => (p ?? '').trim().toLowerCase()).join('|'))
    .digest('hex')
    .slice(0, 32);
}

function mapCvssSeverity(scoreRaw: unknown): SeverityLevel {
  const num = Number(scoreRaw);
  if (!Number.isFinite(num)) return 'medium';
  if (num >= 9.0) return 'critical';
  if (num >= 7.0) return 'high';
  if (num >= 4.0) return 'medium';
  return 'low';
}

export function normalizeTrivyReport(
  report: unknown,
  repoCtx: RepoScanContext
): NormalizedFindingInput[] {
  if (!report || typeof report !== 'object') return [];
  const results = (report as { Results?: unknown[] }).Results;
  if (!Array.isArray(results)) return [];

  const normalized: NormalizedFindingInput[] = [];

  for (const r of results) {
    if (!r || typeof r !== 'object') continue;
    const target = sanitizePlainText((r as { Target?: string }).Target, 240) || 'repository';

    // 1. Vulnerabilities
    const vulns = (r as { Vulnerabilities?: unknown[] }).Vulnerabilities;
    if (Array.isArray(vulns)) {
      for (const v of vulns) {
        if (!v || typeof v !== 'object') continue;
        const item = v as Record<string, unknown>;
        const cveId = sanitizePlainText(item.VulnerabilityID, 60) || null;
        const pkgName = sanitizePlainText(item.PkgName, 140) || target;
        const installedVersion = sanitizePlainText(item.InstalledVersion, 80) || null;
        const fixedVersion = sanitizePlainText(item.FixedVersion, 80) || null;
        const severity = normalizeSeverity(item.Severity);
        const title =
          sanitizePlainText(item.Title, 180) ||
          `${cveId || 'Dependency vulnerability'} in ${pkgName}`;
        const description =
          redactSecrets(sanitizePlainText(item.Description, 900)) ||
          `Trivy detected a ${severity} vulnerability in ${pkgName}${installedVersion ? `@${installedVersion}` : ''}.`;
        const advisoryUrl = sanitizePlainText(item.PrimaryURL, 300) || null;
        const cisaKev = Boolean(item.CweIDs && String(item.SeveritySource || '').includes('kev'));
        const exploitAvailable = Boolean(
          String(item.Description || '').toLowerCase().includes('exploit') || cisaKev
        );

        const risk = evaluateFindingRisk({
          severity,
          exploitAvailable,
          activelyExploited: cisaKev,
          environment: repoCtx.environment,
          internetExposed: repoCtx.internetExposed,
          hasFix: Boolean(fixedVersion),
          businessCriticality: repoCtx.businessCriticality,
          findingType: 'vulnerability',
        });

        normalized.push({
          fingerprint: makeFingerprint([repoCtx.repoFullName, 'trivy', 'vuln', target, pkgName, cveId]),
          sourceScanner: 'trivy',
          findingType: 'vulnerability',
          title,
          severity,
          cveId,
          advisoryUrl,
          packageOrFile: `${pkgName} (${target})`,
          installedVersion,
          fixedVersion,
          description,
          redactedEvidence: redactSecrets(
            `Manifest: ${target} | Package: ${pkgName} | Installed: ${installedVersion ?? 'unknown'} | Fixed: ${fixedVersion ?? 'none reported'}`
          ),
          remediation: fixedVersion
            ? `Upgrade ${pkgName} from ${installedVersion ?? 'current'} to ${fixedVersion} or newer, update the lockfile, and trigger a verification rescan.`
            : `Review usage of ${pkgName} in ${target}, apply vendor mitigations or restrict untrusted input until a fixed release is published.`,
          exploitAvailable,
          activelyExploited: cisaKev,
          filePath: target,
          lineNumber: null,
          priorityScore: risk.score,
          priorityBucket: risk.bucket,
          priorityAction: risk.recommendedAction,
          priorityReasons: risk.reasons,
        });
      }
    }

    // 2. Secrets
    const secrets = (r as { Secrets?: unknown[] }).Secrets;
    if (Array.isArray(secrets)) {
      for (const s of secrets) {
        if (!s || typeof s !== 'object') continue;
        const item = s as Record<string, unknown>;
        const ruleId = sanitizePlainText(item.RuleID, 80) || 'secret-rule';
        const severity = normalizeSeverity(item.Severity || 'high');
        const line = typeof item.StartLine === 'number' ? item.StartLine : null;
        const matchSample = typeof item.Match === 'string' ? maskSecretSample(item.Match) : '[REDACTED]';
        const title =
          sanitizePlainText(item.Title, 180) || `Exposed secret detected (${ruleId})`;

        const risk = evaluateFindingRisk({
          severity,
          exploitAvailable: true,
          activelyExploited: false,
          environment: repoCtx.environment,
          internetExposed: repoCtx.internetExposed,
          hasFix: true,
          businessCriticality: repoCtx.businessCriticality,
          findingType: 'secret',
        });

        normalized.push({
          fingerprint: makeFingerprint([repoCtx.repoFullName, 'trivy', 'secret', target, ruleId, String(line ?? 0)]),
          sourceScanner: 'trivy',
          findingType: 'secret',
          title,
          severity,
          cveId: null,
          advisoryUrl: null,
          packageOrFile: target,
          installedVersion: null,
          fixedVersion: null,
          description: redactSecrets(
            `Trivy Secret Scanner matched rule "${ruleId}" in ${target}${line ? ` at line ${line}` : ''}. Credential material is redacted.`
          ),
          redactedEvidence: `File: ${target}${line ? `:${line}` : ''} | Rule: ${ruleId} | Match: ${matchSample}`,
          remediation:
            '1) Revoke and rotate the exposed credential immediately with its provider. 2) Remove it from source control and move it to server-side environment secrets. 3) Re-run scan to verify removal.',
          exploitAvailable: true,
          activelyExploited: false,
          filePath: target,
          lineNumber: line,
          priorityScore: risk.score,
          priorityBucket: risk.bucket,
          priorityAction: risk.recommendedAction,
          priorityReasons: risk.reasons,
        });
      }
    }

    // 3. Misconfigurations
    const misconfigs = (r as { Misconfigurations?: unknown[] }).Misconfigurations;
    if (Array.isArray(misconfigs)) {
      for (const m of misconfigs) {
        if (!m || typeof m !== 'object') continue;
        const item = m as Record<string, unknown>;
        if (String(item.Status || '').toUpperCase() === 'PASS') continue;
        const checkId = sanitizePlainText(item.ID || item.AVDID, 80) || 'MISCONF';
        const severity = normalizeSeverity(item.Severity || 'medium');
        const title = sanitizePlainText(item.Title, 180) || `Infrastructure misconfiguration (${checkId})`;
        const description =
          redactSecrets(sanitizePlainText(item.Description || item.Message, 900)) ||
          `Trivy flagged configuration check ${checkId} in ${target}.`;
        const resolution =
          redactSecrets(sanitizePlainText(item.Resolution, 600)) ||
          `Harden configuration in ${target} according to check ${checkId}.`;

        const risk = evaluateFindingRisk({
          severity,
          exploitAvailable: false,
          activelyExploited: false,
          environment: repoCtx.environment,
          internetExposed: repoCtx.internetExposed,
          hasFix: true,
          businessCriticality: repoCtx.businessCriticality,
          findingType: 'misconfiguration',
        });

        normalized.push({
          fingerprint: makeFingerprint([repoCtx.repoFullName, 'trivy', 'misconfig', target, checkId]),
          sourceScanner: 'trivy',
          findingType: 'misconfiguration',
          title,
          severity,
          cveId: checkId,
          advisoryUrl: sanitizePlainText(item.PrimaryURL, 300) || null,
          packageOrFile: target,
          installedVersion: null,
          fixedVersion: null,
          description,
          redactedEvidence: redactSecrets(`Config file: ${target} | Check: ${checkId} | ${sanitizePlainText(item.Message, 220)}`),
          remediation: resolution,
          exploitAvailable: false,
          activelyExploited: false,
          filePath: target,
          lineNumber: null,
          priorityScore: risk.score,
          priorityBucket: risk.bucket,
          priorityAction: risk.recommendedAction,
          priorityReasons: risk.reasons,
        });
      }
    }
  }

  return normalized;
}

export function normalizeOsvReport(
  report: unknown,
  repoCtx: RepoScanContext
): NormalizedFindingInput[] {
  if (!report || typeof report !== 'object') return [];
  const results = (report as { results?: unknown[] }).results;
  if (!Array.isArray(results)) return [];

  const normalized: NormalizedFindingInput[] = [];

  for (const res of results) {
    if (!res || typeof res !== 'object') continue;
    const sourcePath =
      sanitizePlainText((res as { source?: { path?: string } }).source?.path, 240) || 'lockfile';
    const packages = (res as { packages?: unknown[] }).packages;
    if (!Array.isArray(packages)) continue;

    for (const pkgEntry of packages) {
      if (!pkgEntry || typeof pkgEntry !== 'object') continue;
      const pkgMeta = (pkgEntry as { package?: Record<string, unknown> }).package ?? {};
      const pkgName = sanitizePlainText(pkgMeta.name, 140) || 'unknown-package';
      const installedVersion = sanitizePlainText(pkgMeta.version, 80) || null;
      const vulns = (pkgEntry as { vulnerabilities?: unknown[] }).vulnerabilities;
      if (!Array.isArray(vulns)) continue;

      for (const v of vulns) {
        if (!v || typeof v !== 'object') continue;
        const item = v as Record<string, unknown>;
        const id = sanitizePlainText(item.id, 60) || 'OSV-UNKNOWN';
        const aliases = Array.isArray(item.aliases) ? item.aliases.map((a) => String(a)) : [];
        const cveId = aliases.find((a) => a.startsWith('CVE-')) ?? id;
        const summary = sanitizePlainText(item.summary, 180) || `${cveId} affecting ${pkgName}`;
        const details = redactSecrets(sanitizePlainText(item.details, 900)) || summary;

        // Determine fixed version if present in affected[].ranges[].events[].fixed
        let fixedVersion: string | null = null;
        if (Array.isArray(item.affected)) {
          for (const aff of item.affected as Array<Record<string, unknown>>) {
            if (!Array.isArray(aff?.ranges)) continue;
            for (const rng of aff.ranges as Array<Record<string, unknown>>) {
              if (!Array.isArray(rng?.events)) continue;
              for (const ev of rng.events as Array<Record<string, unknown>>) {
                if (typeof ev?.fixed === 'string' && ev.fixed.trim()) {
                  fixedVersion = sanitizePlainText(ev.fixed, 80);
                  break;
                }
              }
              if (fixedVersion) break;
            }
            if (fixedVersion) break;
          }
        }

        const dbSpec = (item.database_specific ?? {}) as Record<string, unknown>;
        const severity = dbSpec.severity
          ? normalizeSeverity(dbSpec.severity)
          : mapCvssSeverity((item.severity as Array<{ score?: unknown }> | undefined)?.[0]?.score);

        const refs = Array.isArray(item.references)
          ? (item.references as Array<{ url?: string }>).find((r) => r?.url)?.url ?? null
          : null;

        const risk = evaluateFindingRisk({
          severity,
          exploitAvailable: Boolean(details.toLowerCase().includes('exploit')),
          activelyExploited: false,
          environment: repoCtx.environment,
          internetExposed: repoCtx.internetExposed,
          hasFix: Boolean(fixedVersion),
          businessCriticality: repoCtx.businessCriticality,
          findingType: 'vulnerability',
        });

        normalized.push({
          fingerprint: makeFingerprint([repoCtx.repoFullName, 'osv-scanner', sourcePath, pkgName, cveId]),
          sourceScanner: 'osv-scanner',
          findingType: 'vulnerability',
          title: summary,
          severity,
          cveId,
          advisoryUrl: refs ? sanitizePlainText(refs, 300) : `https://osv.dev/vulnerability/${encodeURIComponent(id)}`,
          packageOrFile: `${pkgName} (${sourcePath})`,
          installedVersion,
          fixedVersion,
          description: details,
          redactedEvidence: redactSecrets(
            `Lockfile: ${sourcePath} | Package: ${pkgName} | Installed: ${installedVersion ?? 'unknown'} | Advisory: ${id}`
          ),
          remediation: fixedVersion
            ? `Upgrade ${pkgName} to ${fixedVersion} or later in ${sourcePath} and regenerate lockfile.`
            : `Review ${cveId} advisory notes for ${pkgName} and apply recommended workaround.`,
          exploitAvailable: Boolean(details.toLowerCase().includes('exploit')),
          activelyExploited: false,
          filePath: sourcePath,
          lineNumber: null,
          priorityScore: risk.score,
          priorityBucket: risk.bucket,
          priorityAction: risk.recommendedAction,
          priorityReasons: risk.reasons,
        });
      }
    }
  }

  return normalized;
}

export async function detectScannerBinaries(): Promise<ScannerAvailability> {
  const trivyBinary = process.env.TRIVY_PATH?.trim() || 'trivy';
  const osvBinary = process.env.OSV_SCANNER_PATH?.trim() || 'osv-scanner';

  const checkBin = async (bin: string, args: string[]) => {
    try {
      await execFileAsync(bin, args, { timeout: 3000, shell: false });
      return true;
    } catch {
      return false;
    }
  };

  const [trivyAvailable, osvAvailable] = await Promise.all([
    checkBin(trivyBinary, ['--version']),
    checkBin(osvBinary, ['--version']),
  ]);

  return { trivyAvailable, trivyBinary, osvAvailable, osvBinary };
}

/**
 * Runs Trivy & OSV-Scanner strictly in an isolated temporary directory without ever
 * running package manager install scripts or repository hooks.
 */
export async function runIsolatedScannersOnGitUrl(params: {
  cloneUrlWithOptionalToken: string;
  branch: string;
  repoCtx: RepoScanContext;
}): Promise<{
  findings: NormalizedFindingInput[];
  ranScanners: string[];
  notes: string[];
}> {
  const availability = await detectScannerBinaries();
  if (!availability.trivyAvailable && !availability.osvAvailable) {
    throw new Error(
      'Real scanner binaries (trivy / osv-scanner) are not installed on this host. Install Trivy and OSV-Scanner or use Demonstration Mode.'
    );
  }

  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'commonly-scan-'));
  const repoDir = path.join(tmpRoot, 'repo');

  try {
    // Restricted git clone: no hooks, no terminal prompts, shallow clone only
    await execFileAsync(
      'git',
      [
        '-c',
        'core.hooksPath=/dev/null',
        'clone',
        '--depth',
        '1',
        '--branch',
        params.branch || 'main',
        '--single-branch',
        params.cloneUrlWithOptionalToken,
        repoDir,
      ],
      {
        timeout: 45000,
        shell: false,
        env: {
          PATH: process.env.PATH || '',
          GIT_TERMINAL_PROMPT: '0',
          HOME: tmpRoot,
        },
      }
    );

    const findings: NormalizedFindingInput[] = [];
    const ranScanners: string[] = [];
    const notes: string[] = [];

    if (availability.trivyAvailable) {
      const trivyOut = path.join(tmpRoot, 'trivy.json');
      await execFileAsync(
        availability.trivyBinary,
        [
          'fs',
          '--scanners',
          'vuln,secret,misconfig',
          '--format',
          'json',
          '--output',
          trivyOut,
          '--quiet',
          repoDir,
        ],
        {
          timeout: 60000,
          shell: false,
          env: { PATH: process.env.PATH || '', HOME: tmpRoot },
        }
      );
      const raw = JSON.parse(await fs.readFile(trivyOut, 'utf8'));
      findings.push(...normalizeTrivyReport(raw, params.repoCtx));
      ranScanners.push('trivy');
    } else {
      notes.push('Trivy binary not found on host; skipped.');
    }

    if (availability.osvAvailable) {
      try {
        const osvRes = await execFileAsync(
          availability.osvBinary,
          ['scan', 'source', '--format', 'json', '-r', repoDir],
          {
            timeout: 60000,
            shell: false,
            env: { PATH: process.env.PATH || '', HOME: tmpRoot },
            maxBuffer: 10 * 1024 * 1024,
          }
        );
        const parsedOsv = JSON.parse(osvRes.stdout || '{}');
        findings.push(...normalizeOsvReport(parsedOsv, params.repoCtx));
        ranScanners.push('osv-scanner');
      } catch (err: unknown) {
        // osv-scanner exits non-zero (1) when vulnerabilities are found while printing JSON to stdout
        const execErr = err as { stdout?: string; message?: string };
        if (execErr.stdout && execErr.stdout.trim().startsWith('{')) {
          const parsedOsv = JSON.parse(execErr.stdout);
          findings.push(...normalizeOsvReport(parsedOsv, params.repoCtx));
          ranScanners.push('osv-scanner');
        } else {
          notes.push('OSV-Scanner execution reported an error without JSON output.');
        }
      }
    } else {
      notes.push('OSV-Scanner binary not found on host; skipped.');
    }

    return { findings, ranScanners, notes };
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * Generates explicitly flagged Demonstration Mode sample findings using real Trivy & OSV normalizers.
 * Never mixed with real scan findings (`isDemo` stays true).
 */
export function generateDemoScanFindings(repoCtx: RepoScanContext): NormalizedFindingInput[] {
  const sampleTrivyPayload = {
    Results: [
      {
        Target: 'package-lock.json',
        Vulnerabilities: [
          {
            VulnerabilityID: 'CVE-2024-4068',
            PkgName: 'braces',
            InstalledVersion: '3.0.2',
            FixedVersion: '3.0.3',
            Severity: 'HIGH',
            Title: 'Uncontrolled resource consumption in braces',
            Description:
              'Passing unbalanced braces to braces.expand can cause excessive memory consumption and ReDoS under untrusted path glob patterns.',
            PrimaryURL: 'https://avd.aquasec.com/nvd/cve-2024-4068',
          },
          {
            VulnerabilityID: 'CVE-2024-39338',
            PkgName: 'axios',
            InstalledVersion: '1.6.8',
            FixedVersion: '1.7.4',
            Severity: 'HIGH',
            Title: 'Server-Side Request Forgery via unexpected URL parsing in axios',
            Description:
              'Specially crafted protocol-relative URLs passed to axios may bypass host checks and leak credentials on internal networks.',
            PrimaryURL: 'https://avd.aquasec.com/nvd/cve-2024-39338',
          },
        ],
      },
      {
        Target: 'Dockerfile',
        Misconfigurations: [
          {
            ID: 'AVD-DS-0002',
            Severity: 'HIGH',
            Status: 'FAIL',
            Title: 'Container image runs as root user',
            Message: "Specify at least 1 USER command in Dockerfile with non-root user as argument.",
            Description:
              'Running containers as root increases blast radius if an application vulnerability allows command execution.',
            Resolution: 'Add a dedicated non-root user (USER node) before the ENTRYPOINT/CMD directive.',
            PrimaryURL: 'https://avd.aquasec.com/misconfig/ds002',
          },
        ],
      },
      {
        Target: 'src/config/webhook.ts',
        Secrets: [
          {
            RuleID: 'generic-api-key',
            Severity: 'CRITICAL',
            Title: 'Hardcoded webhook signing token in repository config',
            StartLine: 18,
            Match: 'whsec_demo99a8b7c6d5e4f321',
          },
        ],
      },
    ],
  };

  const sampleOsvPayload = {
    results: [
      {
        source: { path: 'apps/api/package-lock.json' },
        packages: [
          {
            package: { name: 'express', version: '4.18.2' },
            vulnerabilities: [
              {
                id: 'GHSA-rv95-896h-c2vc',
                aliases: ['CVE-2024-29041'],
                summary: 'Open Redirect in Express response.location / res.redirect',
                details:
                  'Versions of Express prior to 4.19.2 allow maliciously crafted URLs in res.redirect to redirect users to untrusted domains.',
                database_specific: { severity: 'MEDIUM' },
                affected: [{ ranges: [{ events: [{ fixed: '4.19.2' }] }] }],
                references: [{ url: 'https://github.com/expressjs/express/security/advisories/GHSA-rv95-896h-c2vc' }],
              },
            ],
          },
          {
            package: { name: 'semver', version: '6.3.0' },
            vulnerabilities: [
              {
                id: 'GHSA-c2qf-rxjj-qqgw',
                aliases: ['CVE-2022-25883'],
                summary: 'Regular Expression Denial of Service (ReDoS) in semver',
                details:
                  'Versions of semver before 7.5.2 (and 6.3.1) are vulnerable to ReDoS when parsing untrusted long version strings.',
                database_specific: { severity: 'LOW' },
                affected: [{ ranges: [{ events: [{ fixed: '6.3.1' }] }] }],
                references: [{ url: 'https://github.com/advisories/GHSA-c2qf-rxjj-qqgw' }],
              },
            ],
          },
        ],
      },
    ],
  };

  const trivyFindings = normalizeTrivyReport(sampleTrivyPayload, repoCtx);
  const osvFindings = normalizeOsvReport(sampleOsvPayload, repoCtx);

  // Add one production critical CVE if repository is production & critical for demonstration depth
  const combined = [...trivyFindings, ...osvFindings];
  if (repoCtx.businessCriticality === 'critical') {
    const extraTrivy = normalizeTrivyReport(
      {
        Results: [
          {
            Target: 'requirements.txt',
            Vulnerabilities: [
              {
                VulnerabilityID: 'CVE-2024-24790',
                PkgName: 'cryptography',
                InstalledVersion: '41.0.3',
                FixedVersion: '42.0.4',
                Severity: 'CRITICAL',
                SeveritySource: 'nvd-kev',
                CweIDs: ['CWE-327'],
                Title: 'NULL pointer / cryptographic validation bypass in cryptography package',
                Description:
                  'Public exploit techniques exist for malformed PKCS12 handling in outdated cryptography versions.',
                PrimaryURL: 'https://avd.aquasec.com/nvd/cve-2024-24790',
              },
            ],
          },
        ],
      },
      repoCtx
    );
    combined.unshift(...extraTrivy);
  }

  return combined;
}
