import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { redactSecrets, maskSecretSample } from '../src/services/security/secretRedactor.ts';
import {
  calculateSecurityHealth,
  evaluateFindingRisk,
} from '../src/services/security/riskEngine.ts';
import {
  normalizeOsvReport,
  normalizeTrivyReport,
} from '../src/services/security/scannerNormalizer.ts';
import { verifyGitHubWebhookSignature } from '../src/services/security/githubService.ts';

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
