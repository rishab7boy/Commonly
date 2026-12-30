import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { redactSecrets, maskSecretSample } from '../src/services/security/secretRedactor.ts';
import {
  calculateSecurityHealth,
  computeDedupeKey,
  computeDueDateFromSla,
  evaluateFindingRisk,
  parseSlaPolicy,
} from '../src/services/security/riskEngine.ts';
import {
  normalizeOsvReport,
  normalizeTrivyReport,
} from '../src/services/security/scannerNormalizer.ts';
import {
  evaluateInstallationClaim,
  isDefaultBranchPush,
  signOAuthStateToken,
  verifyGitHubWebhookSignature,
  verifySignedOAuthStateToken,
} from '../src/services/security/githubService.ts';
import {
  matchCodeowners,
  parseCodeowners,
  suggestOwnerFromSignals,
  type WorkspaceMemberCandidate,
} from '../src/services/security/ownerSuggestion.ts';
import { verifyWorkerSecretHeader } from '../src/services/security/scanQueue.ts';
import { resolveDrizzleDbCredentials } from '../src/db/drizzleUrl.ts';
import { buildTicketDraft, suggestPlaybookForFinding } from '../src/services/security/playbooks.ts';
import { matchQuestionToLibrary } from '../src/services/security/questionnaireMatcher.ts';
import { listGitHubUserRepositories, runLiveGitHubAndOsvScan } from '../src/services/security/liveRepoScanner.ts';
import {
  evaluateAutoCloseEligibility,
  type FindingForVerification,
  type ScanVerificationContext,
} from '../src/services/security/verificationPolicy.ts';
import {
  FairUseRateLimiter,
  InMemoryDailyCounterStore,
  type FairUseConfig,
} from '../src/middleware/rateLimit.ts';

test('secretRedactor strips GitHub tokens, AWS keys, PEM keys, and DB URIs', () => {
  const sample = [
    'token=ghp_1234567890abcdefghijklmnopqrstuvwx',
    'aws=AKIAIOSFODNN7EXAMPLE',
    'db=postgres://admin:supersecretpass@db.example.com:5432/prod',
    '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA\n-----END RSA PRIVATE KEY-----',
  ].join('\n');

  const redacted = redactSecrets(sample);
  assert.ok(!redacted.includes('ghp_1234567890'));
  assert.ok(!redacted.includes('AKIAIOSFODNN7EXAMPLE'));
  assert.ok(!redacted.includes('supersecretpass'));
  assert.ok(!redacted.includes('MIIEowIBAAKCAQEA'));
  assert.ok(redacted.includes('[REDACTED'));
  assert.equal(maskSecretSample('whsec_1234567890abcdef'), '[REDACTED]');
});

test('riskEngine prioritizes internet-exposed production critical findings above internal low findings', () => {
  const prodCritical = evaluateFindingRisk({
    severity: 'critical',
    exploitAvailable: true,
    activelyExploited: true,
    environment: 'production',
    internetExposed: true,
    hasFix: true,
    businessCriticality: 'critical',
    findingType: 'vulnerability',
  });

  const internalLow = evaluateFindingRisk({
    severity: 'low',
    exploitAvailable: false,
    activelyExploited: false,
    environment: 'internal',
    internetExposed: false,
    hasFix: false,
    businessCriticality: 'low',
    findingType: 'vulnerability',
  });

  assert.equal(prodCritical.bucket, 'P0 Immediate');
  assert.equal(prodCritical.recommendedAction, 'Fix immediately');
  assert.ok(prodCritical.score > internalLow.score);
  assert.equal(internalLow.recommendedAction, 'Accept risk with documented approval');
  assert.ok(prodCritical.reasons.length >= 5);
});

test('calculateSecurityHealth provides transparent deterministic deduction math', () => {
  const emptyHealth = calculateSecurityHealth([], 0);
  assert.equal(emptyHealth.score, null);

  const populated = calculateSecurityHealth(
    [
      { severity: 'critical', status: 'open' },
      { severity: 'high', status: 'in_progress' },
      { severity: 'critical', status: 'resolved' }, // ignored once resolved
    ],
    2
  );
  assert.equal(populated.activeCounts.critical, 1);
  assert.equal(populated.activeCounts.high, 1);
  // (15 + 8) / 2 * 1.4 = 16.1 -> rounded 16 -> 100 - 16 = 84
  assert.equal(populated.score, 84);
});

test('scannerNormalizer parses Trivy vulnerabilities, redacted secrets, and misconfigs', () => {
  const trivyJson = {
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
            Title: 'ReDoS in braces',
            Description: 'Excessive backtracking.',
          },
        ],
      },
      {
        Target: '.env.sample',
        Secrets: [
          {
            RuleID: 'stripe-secret',
            Severity: 'CRITICAL',
            StartLine: 4,
            Match: 'sk_live_51H9999999999999999',
          },
        ],
      },
    ],
  };

  const out = normalizeTrivyReport(trivyJson, {
    repoFullName: 'acme/api',
    environment: 'production',
    internetExposed: true,
    businessCriticality: 'high',
  });

  assert.equal(out.length, 2);
  assert.equal(out[0].sourceScanner, 'trivy');
  assert.equal(out[0].cveId, 'CVE-2024-4068');
  assert.equal(out[1].findingType, 'secret');
  assert.ok(!out[1].redactedEvidence.includes('51H9999999999999999'));
});

test('scannerNormalizer parses OSV-Scanner JSON cleanly', () => {
  const osvJson = {
    results: [
      {
        source: { path: 'package-lock.json' },
        packages: [
          {
            package: { name: 'express', version: '4.18.2' },
            vulnerabilities: [
              {
                id: 'GHSA-rv95-896h-c2vc',
                aliases: ['CVE-2024-29041'],
                summary: 'Open Redirect in express',
                database_specific: { severity: 'MEDIUM' },
                affected: [{ ranges: [{ events: [{ fixed: '4.19.2' }] }] }],
              },
            ],
          },
        ],
      },
    ],
  };

  const out = normalizeOsvReport(osvJson, {
    repoFullName: 'acme/web',
    environment: 'staging',
    internetExposed: false,
    businessCriticality: 'medium',
  });

  assert.equal(out.length, 1);
  assert.equal(out[0].sourceScanner, 'osv-scanner');
  assert.equal(out[0].cveId, 'CVE-2024-29041');
  assert.equal(out[0].fixedVersion, '4.19.2');
});

test('verifyGitHubWebhookSignature validates HMAC-SHA256 with timingSafeEqual', () => {
  const secret = 'test-webhook-secret-value';
  const payload = Buffer.from(JSON.stringify({ event: 'push', installation: { id: 123 } }));
  const validSig = 'sha256=' + createHmac('sha256', secret).update(payload).digest('hex');
  const invalidSig = 'sha256=' + '0'.repeat(64);

  assert.equal(verifyGitHubWebhookSignature(payload, validSig, secret), true);
  assert.equal(verifyGitHubWebhookSignature(payload, invalidSig, secret), false);
  assert.equal(verifyGitHubWebhookSignature(payload, undefined, secret), false);
});

test('computeDedupeKey groups identical asset and cause into one risk key', () => {
  const k1 = computeDedupeKey({
    findingType: 'vulnerability',
    asset: 'acme/api:package-lock.json:braces',
    cveId: 'CVE-2024-4068',
    title: 'ReDoS in braces',
  });
  const k2 = computeDedupeKey({
    findingType: 'vulnerability',
    asset: 'ACME/API:package-lock.json:braces',
    cveId: 'CVE-2024-4068',
    title: 'ReDoS in braces (duplicate)',
  });
  assert.equal(k1, k2);
});

test('SLA policy parser and due date calculation enforce safe bounds', () => {
  const policy = parseSlaPolicy(JSON.stringify({ slaPolicy: { critical: 5, high: 999, medium: 21 } }));
  assert.equal(policy.critical, 5);
  assert.equal(policy.high, 14); // out-of-range rejected back to default
  assert.equal(policy.medium, 21);
  assert.equal(policy.low, 90);

  const due = computeDueDateFromSla('critical', policy, new Date('2026-01-01T00:00:00Z'));
  assert.equal(due.slaDays, 5);
  assert.equal(due.dueDate, '2026-01-06');
});

test('riskEngine increases score for older unresolved findings and returns plain-English factors', () => {
  const base = {
    severity: 'high' as const,
    exploitAvailable: false,
    activelyExploited: false,
    environment: 'production' as const,
    internetExposed: false,
    hasFix: true,
    businessCriticality: 'medium' as const,
    findingType: 'vulnerability' as const,
  };
  const fresh = evaluateFindingRisk({ ...base, ageDays: 1 });
  const stale = evaluateFindingRisk({ ...base, ageDays: 65 });
  assert.ok(stale.score > fresh.score);
  assert.ok(Array.isArray(stale.factors) && stale.factors.length >= 4);
});

test('questionnaireMatcher never guesses low-confidence questions', () => {
  const library = [
    {
      id: 1,
      category: 'Encryption',
      question: 'Do you encrypt customer data at rest and in transit?',
      answer: 'Data is encrypted in transit via HTTPS/TLS and at rest on managed Cloud SQL storage.',
      sourcePolicy: 'Data Protection Policy',
      version: 2,
      status: 'approved',
      reviewByDate: '2027-06-01',
    },
  ];
  const matched = matchQuestionToLibrary('How do you encrypt customer data at rest?', library);
  assert.equal(matched.needsHumanReview, false);
  assert.ok(matched.answerText.includes('HTTPS/TLS'));
  assert.ok(matched.confidence >= 55);

  const unmatched = matchQuestionToLibrary('Do you offer onsite penetration testing in Zurich?', library);
  assert.equal(unmatched.needsHumanReview, true);
  assert.equal(unmatched.answerText, '');
});

test('playbooks suggest appropriate checklist and generate stub ticket markdown', () => {
  assert.equal(suggestPlaybookForFinding('secret', 'Stripe key leaked'), 'exposed_secret');
  assert.equal(suggestPlaybookForFinding('vulnerability', 'CVE in lodash'), 'dependency_upgrade');
  assert.equal(suggestPlaybookForFinding('misconfiguration', 'Public S3 bucket'), 'public_storage_bucket');

  const draft = buildTicketDraft({
    provider: 'github',
    findingCode: 'FND-001',
    title: 'Leaked API token',
    severity: 'critical',
    asset: '.env',
    repoFullName: 'acme/api',
    priorityScore: 95,
    priorityReasons: ['Exposed secret in production repo'],
    remediation: 'Rotate and revoke immediately.',
    ownerEmail: 'owner@acme.com',
    team: 'Platform',
    dueDate: '2026-01-10',
    playbookSteps: [
      {
        id: 'rotate',
        label: 'Rotate the credential',
        detail: 'Generate a new key and deploy via env vars.',
        completed: false,
        completedByEmail: null,
        completedAt: null,
      },
    ],
  });
  assert.equal(draft.provider, 'github');
  assert.ok(draft.title.includes('[CRITICAL]'));
  assert.ok(draft.bodyMarkdown.includes('Rotate the credential'));
  assert.ok(draft.stubNotice.toLowerCase().includes('coming soon'));
});

test('runLiveGitHubAndOsvScan rejects invalid and traversal repository names', async () => {
  const baseCtx = {
    environment: 'production' as const,
    internetExposed: true,
    businessCriticality: 'high' as const,
  };
  await assert.rejects(
    () => runLiveGitHubAndOsvScan({ repoCtx: { ...baseCtx, repoFullName: '../secret' }, branch: 'main' }),
    /Invalid repository name/
  );
  await assert.rejects(
    () => runLiveGitHubAndOsvScan({ repoCtx: { ...baseCtx, repoFullName: 'owner/..' }, branch: 'main' }),
    /Invalid repository name/
  );
  await assert.rejects(
    () => runLiveGitHubAndOsvScan({ repoCtx: { ...baseCtx, repoFullName: 'http://evil.com/repo' }, branch: 'main' }),
    /Invalid repository name/
  );
});

test('listGitHubUserRepositories rejects invalid numeric GitHub IDs and missing credentials', async () => {
  await assert.rejects(() => listGitHubUserRepositories({}), /Sign in with GitHub/);
  await assert.rejects(
    () => listGitHubUserRepositories({ githubUserId: 'abc-not-a-number' }),
    /Invalid GitHub user ID/
  );
});

const baseFinding: FindingForVerification = {
  id: 1,
  repositoryId: 42,
  sourceScanner: 'trivy',
  findingType: 'vulnerability',
  status: 'open',
  isDemo: false,
  branch: 'main',
  filePaths: ['package-lock.json'],
  rotationConfirmed: false,
};

const baseCompleteScan: ScanVerificationContext = {
  status: 'completed',
  repositoryId: 42,
  branch: 'main',
  isDemo: false,
  isComplete: true,
  truncated: false,
  rateLimited: false,
  completedScanners: ['trivy'],
  coveredFiles: ['package-lock.json', 'package.json'],
  stillDetected: false,
};

test('evaluateAutoCloseEligibility closes vulnerability only on complete matching scan', () => {
  const decision = evaluateAutoCloseEligibility(baseFinding, baseCompleteScan);
  assert.equal(decision.shouldClose, true);

  // Scanner alias normalization (osv-dev-live -> osv-scanner)
  const osvDecision = evaluateAutoCloseEligibility(
    { ...baseFinding, sourceScanner: 'osv-dev-live' },
    { ...baseCompleteScan, completedScanners: ['osv-scanner'] }
  );
  assert.equal(osvDecision.shouldClose, true);
});

test('evaluateAutoCloseEligibility blocks close on failed, partial, truncated, or rate-limited scans', () => {
  assert.equal(
    evaluateAutoCloseEligibility(baseFinding, { ...baseCompleteScan, status: 'failed' }).shouldClose,
    false
  );
  assert.equal(
    evaluateAutoCloseEligibility(baseFinding, { ...baseCompleteScan, status: 'running' }).shouldClose,
    false
  );
  assert.equal(
    evaluateAutoCloseEligibility(baseFinding, { ...baseCompleteScan, isComplete: false }).shouldClose,
    false
  );
  assert.equal(
    evaluateAutoCloseEligibility(baseFinding, { ...baseCompleteScan, truncated: true }).shouldClose,
    false
  );
  assert.equal(
    evaluateAutoCloseEligibility(baseFinding, { ...baseCompleteScan, rateLimited: true }).shouldClose,
    false
  );
  assert.equal(
    evaluateAutoCloseEligibility(baseFinding, { ...baseCompleteScan, stillDetected: true }).shouldClose,
    false
  );
});

test('evaluateAutoCloseEligibility blocks close on scanner, repo, branch, demo, or file mismatches', () => {
  assert.equal(
    evaluateAutoCloseEligibility(baseFinding, { ...baseCompleteScan, completedScanners: ['osv-scanner'] }).shouldClose,
    false
  );
  assert.equal(
    evaluateAutoCloseEligibility(baseFinding, { ...baseCompleteScan, repositoryId: 99 }).shouldClose,
    false
  );
  assert.equal(
    evaluateAutoCloseEligibility(baseFinding, { ...baseCompleteScan, branch: 'develop' }).shouldClose,
    false
  );
  assert.equal(
    evaluateAutoCloseEligibility(baseFinding, { ...baseCompleteScan, isDemo: true }).shouldClose,
    false
  );
  assert.equal(
    evaluateAutoCloseEligibility(baseFinding, { ...baseCompleteScan, coveredFiles: ['other-file.json'] }).shouldClose,
    false
  );
  assert.equal(
    evaluateAutoCloseEligibility(
      { ...baseFinding, filePaths: [] },
      { ...baseCompleteScan, coveredFiles: ['package-lock.json'] }
    ).shouldClose,
    false
  );
});

test('evaluateAutoCloseEligibility keeps leaked secrets open until human confirms rotation', () => {
  const secretFinding: FindingForVerification = {
    ...baseFinding,
    findingType: 'secret',
    sourceScanner: 'commonly-live-secrets-config',
    filePaths: ['.env.example'],
    rotationConfirmed: false,
  };
  const secretScan: ScanVerificationContext = {
    ...baseCompleteScan,
    completedScanners: ['trivy'],
    coveredFiles: ['.env.example'],
  };

  const blocked = evaluateAutoCloseEligibility(secretFinding, secretScan);
  assert.equal(blocked.shouldClose, false);
  assert.match(blocked.reason, /rotation/i);

  const confirmed = evaluateAutoCloseEligibility(
    { ...secretFinding, rotationConfirmed: true },
    secretScan
  );
  assert.equal(confirmed.shouldClose, true);
});

test('FairUseRateLimiter enforces per-user, per-org, and global daily AI caps', async () => {
  const store = new InMemoryDailyCounterStore();
  const limiter = new FairUseRateLimiter(store);
  const config: FairUseConfig = {
    aiPerMinutePerUser: 10,
    aiPerDayPerUser: 2,
    aiPerDayPerOrg: 3,
    aiGlobalDailyCap: 4,
    scanCooldownMsPerRepo: 60_000,
    scanPerHourPerOrg: 2,
    scanPerDayPerOrg: 3,
    demoScanPerMinutePerUser: 2,
  };
  const now = new Date('2026-06-01T10:00:00Z');

  // User 1 in Org 1 consumes 2 daily calls -> 3rd blocked by user_daily
  assert.equal((await limiter.consumeAiQuota({ userId: 1, orgId: 10 }, config, now)).allowed, true);
  assert.equal((await limiter.consumeAiQuota({ userId: 1, orgId: 10 }, config, now)).allowed, true);
  const u1Blocked = await limiter.consumeAiQuota({ userId: 1, orgId: 10 }, config, now);
  assert.equal(u1Blocked.allowed, false);
  assert.equal(u1Blocked.scope, 'user_daily');

  // User 2 in same Org 10 gets 1 call (org total = 3), next blocked by org_daily
  assert.equal((await limiter.consumeAiQuota({ userId: 2, orgId: 10 }, config, now)).allowed, true);
  const orgBlocked = await limiter.consumeAiQuota({ userId: 2, orgId: 10 }, config, now);
  assert.equal(orgBlocked.allowed, false);
  assert.equal(orgBlocked.scope, 'org_daily');

  // User 3 in Org 20 gets 1 call (global total = 4), next blocked by global_daily
  assert.equal((await limiter.consumeAiQuota({ userId: 3, orgId: 20 }, config, now)).allowed, true);
  const globalBlocked = await limiter.consumeAiQuota({ userId: 3, orgId: 20 }, config, now);
  assert.equal(globalBlocked.allowed, false);
  assert.equal(globalBlocked.scope, 'global_daily');
});

test('FairUseRateLimiter enforces per-user minute burst limit and scan cooldown/hourly/daily limits', async () => {
  const limiter = new FairUseRateLimiter(new InMemoryDailyCounterStore());
  const config: FairUseConfig = {
    aiPerMinutePerUser: 2,
    aiPerDayPerUser: 10,
    aiPerDayPerOrg: 20,
    aiGlobalDailyCap: 50,
    scanCooldownMsPerRepo: 120_000,
    scanPerHourPerOrg: 2,
    scanPerDayPerOrg: 3,
    demoScanPerMinutePerUser: 1,
  };
  const t0 = new Date('2026-06-01T10:00:00Z');

  assert.equal((await limiter.consumeAiQuota({ userId: 7, orgId: 1 }, config, t0)).allowed, true);
  assert.equal((await limiter.consumeAiQuota({ userId: 7, orgId: 1 }, config, t0)).allowed, true);
  const burst = await limiter.consumeAiQuota({ userId: 7, orgId: 1 }, config, t0);
  assert.equal(burst.allowed, false);
  assert.equal(burst.scope, 'minute');

  // Demo scan limit
  assert.equal((await limiter.consumeScanQuota({ userId: 7, orgId: 1, repositoryId: 1, isDemo: true }, config, t0)).allowed, true);
  const demoBlocked = await limiter.consumeScanQuota({ userId: 7, orgId: 1, repositoryId: 1, isDemo: true }, config, t0);
  assert.equal(demoBlocked.allowed, false);
  assert.equal(demoBlocked.scope, 'minute');

  // Real scan repo cooldown
  assert.equal((await limiter.consumeScanQuota({ userId: 7, orgId: 1, repositoryId: 101, isDemo: false }, config, t0)).allowed, true);
  const cooldown = await limiter.consumeScanQuota({ userId: 7, orgId: 1, repositoryId: 101, isDemo: false }, config, t0);
  assert.equal(cooldown.allowed, false);
  assert.equal(cooldown.scope, 'repo_cooldown');

  // Org hourly limit (2nd unique repo OK, 3rd blocked)
  assert.equal((await limiter.consumeScanQuota({ userId: 7, orgId: 1, repositoryId: 102, isDemo: false }, config, t0)).allowed, true);
  const hourly = await limiter.consumeScanQuota({ userId: 7, orgId: 1, repositoryId: 103, isDemo: false }, config, t0);
  assert.equal(hourly.allowed, false);
  assert.equal(hourly.scope, 'org_hourly');

  // Two hours later: 3rd daily scan OK, 4th blocked by org_daily
  const t2h = new Date('2026-06-01T12:00:00Z');
  assert.equal((await limiter.consumeScanQuota({ userId: 7, orgId: 1, repositoryId: 103, isDemo: false }, config, t2h)).allowed, true);
  const daily = await limiter.consumeScanQuota({ userId: 7, orgId: 1, repositoryId: 104, isDemo: false }, config, t2h);
  assert.equal(daily.allowed, false);
  assert.equal(daily.scope, 'org_daily');
});

test('evaluateAutoCloseEligibility treats confirmed-deleted files as covered on complete scans only', () => {
  // Vulnerability in a file confirmed deleted during a complete scan -> closes
  const deletedVuln = evaluateAutoCloseEligibility(
    { ...baseFinding, filePaths: ['legacy/package-lock.json'] },
    {
      ...baseCompleteScan,
      coveredFiles: ['package.json'],
      deletedFiles: ['legacy/package-lock.json'],
    }
  );
  assert.equal(deletedVuln.shouldClose, true);

  // Deleted file in an incomplete/truncated scan -> stays open
  const incompleteDeleted = evaluateAutoCloseEligibility(
    { ...baseFinding, filePaths: ['legacy/package-lock.json'] },
    {
      ...baseCompleteScan,
      isComplete: false,
      coveredFiles: ['package.json'],
      deletedFiles: ['legacy/package-lock.json'],
    }
  );
  assert.equal(incompleteDeleted.shouldClose, false);

  // Deleted secret file without human rotation confirmation -> STILL stays open
  const deletedSecretNoRotation = evaluateAutoCloseEligibility(
    {
      ...baseFinding,
      findingType: 'secret',
      sourceScanner: 'trivy',
      filePaths: ['.env.leaked'],
      rotationConfirmed: false,
    },
    {
      ...baseCompleteScan,
      coveredFiles: ['package.json'],
      deletedFiles: ['.env.leaked'],
    }
  );
  assert.equal(deletedSecretNoRotation.shouldClose, false);

  // Deleted secret file WITH human rotation confirmation -> closes
  const deletedSecretRotated = evaluateAutoCloseEligibility(
    {
      ...baseFinding,
      findingType: 'secret',
      sourceScanner: 'trivy',
      filePaths: ['.env.leaked'],
      rotationConfirmed: true,
    },
    {
      ...baseCompleteScan,
      coveredFiles: ['package.json'],
      deletedFiles: ['.env.leaked'],
    }
  );
  assert.equal(deletedSecretRotated.shouldClose, true);

  // Missing scan branch -> stays open
  const missingBranch = evaluateAutoCloseEligibility(baseFinding, {
    ...baseCompleteScan,
    branch: '',
  });
  assert.equal(missingBranch.shouldClose, false);
});

test('FairUseRateLimiter rolls back user counter when org or global daily cap rejects', async () => {
  const store = new InMemoryDailyCounterStore();
  const limiter = new FairUseRateLimiter(store);
  const config: FairUseConfig = {
    aiPerMinutePerUser: 10,
    aiPerDayPerUser: 5,
    aiPerDayPerOrg: 1,
    aiGlobalDailyCap: 10,
    scanCooldownMsPerRepo: 60_000,
    scanPerHourPerOrg: 10,
    scanPerDayPerOrg: 10,
    demoScanPerMinutePerUser: 5,
  };
  const now = new Date('2026-06-02T10:00:00Z');
  const dateKey = '2026-06-02';

  assert.equal((await limiter.consumeAiQuota({ userId: 1, orgId: 10 }, config, now)).allowed, true);
  const rejected = await limiter.consumeAiQuota({ userId: 2, orgId: 10 }, config, now);
  assert.equal(rejected.allowed, false);
  assert.equal(rejected.scope, 'org_daily');
  // User 2 should NOT have lost quota from the rejected call
  assert.equal(await store.getCount('ai:user:2', dateKey), 0);
});

test('signed OAuth state token verifies valid payload and rejects tampered, expired, or missing state', () => {
  const secret = 'test-oauth-state-secret';
  const nowSec = 1_750_000_000;
  const nonce = 'a'.repeat(48);
  const validToken = signOAuthStateToken({ nonce, userId: 12, orgId: 34, exp: nowSec + 300 }, secret);

  const verified = verifySignedOAuthStateToken(validToken, secret, nowSec);
  assert.deepEqual(verified, { nonce, userId: 12, orgId: 34, exp: nowSec + 300 });

  // Wrong secret / tampered signature
  assert.equal(verifySignedOAuthStateToken(validToken, 'other-secret', nowSec), null);
  assert.equal(verifySignedOAuthStateToken(`${validToken}x`, secret, nowSec), null);

  // Expired token
  assert.equal(verifySignedOAuthStateToken(validToken, secret, nowSec + 301), null);

  // Missing or malformed token
  assert.equal(verifySignedOAuthStateToken(undefined, secret, nowSec), null);
  assert.equal(verifySignedOAuthStateToken('not-a-signed-token', secret, nowSec), null);
});

test('evaluateInstallationClaim enforces admin role, access list, and single-workspace ownership', () => {
  const base = {
    callerRole: 'admin',
    installationId: '987654',
    accessibleInstallationIds: ['987654'],
    existingOwnerOrgId: null as number | null,
    callerOrgId: 10,
  };

  assert.equal(evaluateInstallationClaim(base).allowed, true);
  assert.equal(evaluateInstallationClaim({ ...base, existingOwnerOrgId: 10 }).allowed, true);

  assert.equal(evaluateInstallationClaim({ ...base, callerRole: 'developer' }).allowed, false);
  assert.equal(evaluateInstallationClaim({ ...base, callerRole: 'security_lead' }).allowed, false);
  assert.equal(evaluateInstallationClaim({ ...base, accessibleInstallationIds: ['111111'] }).allowed, false);
  assert.equal(evaluateInstallationClaim({ ...base, existingOwnerOrgId: 99 }).allowed, false);
  assert.equal(evaluateInstallationClaim({ ...base, installationId: 'abc' }).allowed, false);
});

test('isDefaultBranchPush triggers only on exact default branch refs', () => {
  assert.equal(isDefaultBranchPush('refs/heads/main', 'main'), true);
  assert.equal(isDefaultBranchPush('refs/heads/feature/auth', 'main'), false);
  assert.equal(isDefaultBranchPush('refs/tags/v1.0.0', 'main'), false);
  assert.equal(isDefaultBranchPush(undefined, 'main'), false);
  assert.equal(isDefaultBranchPush('refs/heads/main', ''), false);
});

test('ownerSuggestion matches CODEOWNERS last-rule-wins, falls back to git history, and only suggests workspace members', () => {
  const members: WorkspaceMemberCandidate[] = [
    { userId: 1, email: 'alice@acme.com', displayName: 'Alice Patel', username: 'alicep' },
    { userId: 2, email: 'bob@acme.com', displayName: 'Bob Chen', username: 'bchen' },
  ];

  const codeowners = [
    '# Default owner',
    '* @alicep',
    'src/payments/ @bob@acme.com',
    'src/payments/legacy/ @outside-contractor',
  ].join('\n');

  const rules = parseCodeowners(codeowners);
  assert.equal(rules.length, 3);
  assert.equal(matchCodeowners('src/payments/stripe.ts', rules)?.pattern, 'src/payments/');
  assert.equal(matchCodeowners('src/payments/legacy/old.ts', rules)?.pattern, 'src/payments/legacy/');

  // CODEOWNERS match takes precedence over git history
  const fromCodeowners = suggestOwnerFromSignals({
    filePath: 'src/payments/stripe.ts',
    codeownersContent: codeowners,
    recentCommits: [
      { email: 'alice@acme.com', login: 'alicep', date: '2026-06-01T10:00:00Z' },
      { email: 'alice@acme.com', login: 'alicep', date: '2026-06-02T10:00:00Z' },
    ],
    workspaceMembers: members,
  });
  assert.equal(fromCodeowners.source, 'codeowners');
  assert.equal(fromCodeowners.suggestedMember?.userId, 2);

  // Non-member CODEOWNERS rule falls back to recent git history among workspace members
  const fallbackToHistory = suggestOwnerFromSignals({
    filePath: 'src/payments/legacy/old.ts',
    codeownersContent: codeowners,
    recentCommits: [
      { email: 'stranger@other.io', login: 'stranger', date: '2026-06-03T10:00:00Z' },
      { email: 'alice@acme.com', login: 'alicep', date: '2026-06-01T10:00:00Z' },
    ],
    workspaceMembers: members,
  });
  assert.equal(fallbackToHistory.source, 'git_history');
  assert.equal(fallbackToHistory.suggestedMember?.userId, 1);

  // Only non-members in both CODEOWNERS and git history -> left unassigned
  const noMatch = suggestOwnerFromSignals({
    filePath: 'src/payments/legacy/old.ts',
    codeownersContent: codeowners,
    recentCommits: [{ email: 'stranger@other.io', login: 'stranger', date: '2026-06-03T10:00:00Z' }],
    workspaceMembers: members,
  });
  assert.equal(noMatch.source, 'none');
  assert.equal(noMatch.suggestedMember, null);
});

test('verifyWorkerSecretHeader enforces constant-time secret match and rejects short/missing secrets', () => {
  const secret = 'w0rk3r-s3cr3t-value-123456';
  assert.equal(verifyWorkerSecretHeader(secret, secret), true);
  assert.equal(verifyWorkerSecretHeader(`Bearer ${secret}`, secret), true);
  assert.equal(verifyWorkerSecretHeader('wrong-secret-value-123456', secret), false);
  assert.equal(verifyWorkerSecretHeader(undefined, secret), false);
  assert.equal(verifyWorkerSecretHeader('short', 'short'), false);
  assert.equal(verifyWorkerSecretHeader(secret, ''), false);
});

test('resolveDrizzleDbCredentials supports DATABASE_URL and SQL_HOST/SQL_SSL fallback', () => {
  assert.deepEqual(
    resolveDrizzleDbCredentials({ DATABASE_URL: 'postgres://u:p@db.example.com:5432/commonly?sslmode=require' }),
    { url: 'postgres://u:p@db.example.com:5432/commonly?sslmode=require' }
  );

  assert.deepEqual(
    resolveDrizzleDbCredentials({
      SQL_HOST: '/cloudsql/proj:region:inst',
      SQL_DB_NAME: 'commonly',
      SQL_ADMIN_USER: 'admin',
      SQL_ADMIN_PASSWORD: 'pw',
      SQL_SSL: 'true',
    }),
    {
      host: '/cloudsql/proj:region:inst',
      user: 'admin',
      password: 'pw',
      database: 'commonly',
      ssl: false,
    }
  );

  assert.deepEqual(
    resolveDrizzleDbCredentials({
      SQL_HOST: 'db.example.com',
      SQL_PORT: '6543',
      SQL_DB_NAME: 'commonly',
      SQL_USER: 'app',
      SQL_PASSWORD: 'pw',
      SQL_SSL: 'true',
    }),
    {
      host: 'db.example.com',
      port: 6543,
      user: 'app',
      password: 'pw',
      database: 'commonly',
      ssl: { rejectUnauthorized: true },
    }
  );

  assert.throws(() => resolveDrizzleDbCredentials({}), /DATABASE_URL or SQL_HOST/);
});

