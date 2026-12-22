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
import { verifyGitHubWebhookSignature } from '../src/services/security/githubService.ts';
import { buildTicketDraft, suggestPlaybookForFinding } from '../src/services/security/playbooks.ts';
import { matchQuestionToLibrary } from '../src/services/security/questionnaireMatcher.ts';
import { listGitHubUserRepositories, runLiveGitHubAndOsvScan } from '../src/services/security/liveRepoScanner.ts';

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
  assert.equal(maskSecretSample('whsec_1234567890abcdef'), 'whse****ef [REDACTED]');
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
