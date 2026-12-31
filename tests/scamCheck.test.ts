import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, RULES, type ScamSignalId } from '../src/utils/scamCheck/analyzer.ts';
import { buildMatcher } from '../src/utils/scamCheck/matcher.ts';
import { getScamCheckCopy } from '../src/i18n/scamCheck.ts';
import { localRouteProblem } from '../src/utils/problemRouter.ts';

// Ported directly from test/analyzer.test.js
test('flags a fake KYC message', () => {
  assert.equal(
    analyze('Your account will be blocked. Update KYC immediately http://bit.ly/x').level,
    'High risk'
  );
});

test('flags a Hindi threat', () => {
  assert.ok(analyze('आपका खाता बंद हो जाएगा, तुरंत ओटीपी बताएं').score >= 60);
});

test('ordinary message scores zero', () => {
  assert.equal(analyze('Are we meeting for lunch tomorrow?').score, 0);
});

test('safety advice is not treated as a request', () => {
  assert.equal(analyze('123456 is your OTP. Do not share the OTP with anyone.').score, 0);
});

test('matches whole words only', () => {
  assert.equal(buildMatcher([{ id: 'a', phrase: 'pin' }])('shopping').length, 0);
});

test('finds overlapping phrases', () => {
  const s = buildMatcher([
    { id: 1, phrase: 'send otp' },
    { id: 2, phrase: 'otp' },
  ]);
  assert.equal(s('send otp').length, 2);
});

// Integration checks for permitted signal IDs, bilingual reasons, and local routing
test('assigns stable IDs for rule and link signals with EN/HI reasons', () => {
  const kycResult = analyze('Your account will be blocked. Update KYC immediately http://bit.ly/x');
  const kycIds = new Set(kycResult.signals.map((s) => s.id));
  assert.ok(kycIds.has('threat'));
  assert.ok(kycIds.has('action'));
  assert.ok(kycIds.has('urgency'));
  assert.ok(kycIds.has('link-shortener'));

  const domainResult = analyze('Check this link https://prize.xyz/claim');
  assert.equal(domainResult.signals[0]?.id, 'link-domain');

  const httpResult = analyze('Visit http://example.com/info');
  assert.equal(httpResult.signals[0]?.id, 'link-http');

  const allIds: ScamSignalId[] = [
    ...(Object.keys(RULES) as ScamSignalId[]),
    'link-shortener',
    'link-domain',
    'link-http',
  ];
  const enCopy = getScamCheckCopy('en');
  const hiCopy = getScamCheckCopy('hi');
  for (const id of allIds) {
    assert.ok(enCopy.signalReasons[id].length > 0, `Missing EN reason for ${id}`);
    assert.ok(hiCopy.signalReasons[id].length > 0, `Missing HI reason for ${id}`);
  }
});

test('local fallback router opens ScamCheck for English and Hinglish queries', () => {
  assert.equal(localRouteProblem('is this message a scam?').tool, 'tool-scam-check');
  assert.equal(localRouteProblem('yeh message fraud hai kya').tool, 'tool-scam-check');
});
