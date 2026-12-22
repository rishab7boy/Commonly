export type SeverityLevel = 'critical' | 'high' | 'medium' | 'low';
export type RepoEnvironment = 'production' | 'staging' | 'internal';
export type BusinessCriticality = 'critical' | 'high' | 'medium' | 'low';

export interface SlaPolicyDays {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export const DEFAULT_SLA_POLICY: SlaPolicyDays = {
  critical: 7,
  high: 14,
  medium: 30,
  low: 90,
};

export function parseSlaPolicy(settingsJson: string | null | undefined): SlaPolicyDays {
  try {
    const parsed = JSON.parse(settingsJson || '{}') as { slaPolicy?: Partial<SlaPolicyDays> };
    const p = parsed.slaPolicy ?? {};
    const clampDays = (val: unknown, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) && n >= 1 && n <= 365 ? Math.round(n) : fallback;
    };
    return {
      critical: clampDays(p.critical, DEFAULT_SLA_POLICY.critical),
      high: clampDays(p.high, DEFAULT_SLA_POLICY.high),
      medium: clampDays(p.medium, DEFAULT_SLA_POLICY.medium),
      low: clampDays(p.low, DEFAULT_SLA_POLICY.low),
    };
  } catch {
    return { ...DEFAULT_SLA_POLICY };
  }
}

export function computeDueDateFromSla(
  severity: SeverityLevel,
  policy: SlaPolicyDays = DEFAULT_SLA_POLICY,
  baseDate: Date = new Date()
): { dueDate: string; slaDays: number } {
  const slaDays = policy[severity] ?? policy.medium;
  const due = new Date(baseDate.getTime() + slaDays * 86_400_000);
  return { dueDate: due.toISOString().slice(0, 10), slaDays };
}

export function computeDedupeKey(input: {
  asset: string;
  cveId?: string | null;
  findingType?: string;
  title?: string;
}): string {
  const normAsset = (input.asset || 'unknown-asset')
    .toLowerCase()
    .replace(/[^a-z0-9/._-]+/g, '-')
    .slice(0, 80);
  const cause = (input.cveId || input.title || input.findingType || 'generic')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return `${normAsset}::${cause}`;
}

export interface ScoreFactor {
  factor: string;
  points: number;
  explanation: string;
}

export interface RiskEvaluationInput {
  severity: SeverityLevel;
  exploitAvailable: boolean;
  activelyExploited: boolean;
  environment: RepoEnvironment;
  internetExposed: boolean;
  hasFix: boolean;
  businessCriticality: BusinessCriticality;
  findingType?: 'vulnerability' | 'secret' | 'misconfiguration';
  ageDays?: number;
}

export interface RiskEvaluationResult {
  score: number;
  bucket: string;
  recommendedAction:
    | 'Fix immediately'
    | 'Schedule remediation'
    | 'Investigate further'
    | 'Monitor'
    | 'Accept risk with documented approval';
  reasons: string[];
  factors: ScoreFactor[];
}

export function evaluateFindingRisk(input: RiskEvaluationInput): RiskEvaluationResult {
  const reasons: string[] = [];
  const factors: ScoreFactor[] = [];
  let score = 0;

  // 1. Severity baseline
  const sevBase: Record<SeverityLevel, number> = {
    critical: 42,
    high: 30,
    medium: 18,
    low: 8,
  };
  const basePts = sevBase[input.severity] ?? 18;
  score += basePts;
  const sevText = `Severity is ${input.severity.toUpperCase()} (+${basePts})`;
  reasons.push(sevText);
  factors.push({ factor: 'Severity', points: basePts, explanation: sevText });

  // 2. Exploit known / active exploitation
  if (input.activelyExploited) {
    score += 20;
    const msg = 'Known exploit is actively used in the wild (+20)';
    reasons.push(msg);
    factors.push({ factor: 'Exploit known', points: 20, explanation: msg });
  } else if (input.exploitAvailable) {
    score += 12;
    const msg = 'Public exploit proof-of-concept exists (+12)';
    reasons.push(msg);
    factors.push({ factor: 'Exploit known', points: 12, explanation: msg });
  } else {
    factors.push({ factor: 'Exploit known', points: 0, explanation: 'No public exploit known (+0)' });
  }

  // 3. Exposed secrets carry credential rotation urgency
  if (input.findingType === 'secret') {
    score += 8;
    const msg = 'Exposed secret needs rotation and revocation (+8)';
    reasons.push(msg);
    factors.push({ factor: 'Credential exposure', points: 8, explanation: msg });
  }

  // 4. Touches production
  if (input.environment === 'production') {
    score += 12;
    const msg = 'Touches production systems (+12)';
    reasons.push(msg);
    factors.push({ factor: 'Production impact', points: 12, explanation: msg });
  } else if (input.environment === 'staging') {
    score += 5;
    const msg = 'Touches staging only (+5)';
    reasons.push(msg);
    factors.push({ factor: 'Production impact', points: 5, explanation: msg });
  } else {
    const msg = 'Internal-only environment (+0)';
    reasons.push(msg);
    factors.push({ factor: 'Production impact', points: 0, explanation: msg });
  }

  // 5. Internet exposure
  if (input.internetExposed) {
    score += 10;
    const msg = 'Asset is internet-exposed (+10)';
    reasons.push(msg);
    factors.push({ factor: 'Internet exposure', points: 10, explanation: msg });
  } else {
    const msg = 'Not internet-exposed (+0)';
    reasons.push(msg);
    factors.push({ factor: 'Internet exposure', points: 0, explanation: msg });
  }

  // 6. Age penalty (open risks linger and gain urgency)
  const ageDays = Math.max(0, Math.floor(input.ageDays ?? 0));
  const agePts = ageDays >= 60 ? 10 : ageDays >= 30 ? 7 : ageDays >= 14 ? 4 : ageDays >= 7 ? 2 : 0;
  score += agePts;
  const ageMsg =
    agePts > 0
      ? `Open for ${ageDays} days (+${agePts} age urgency)`
      : `Newly detected (${ageDays}d old, +0)`;
  if (agePts > 0) reasons.push(ageMsg);
  factors.push({ factor: 'Age', points: agePts, explanation: ageMsg });

  // 7. Business criticality & fix availability
  const critPts: Record<BusinessCriticality, number> = {
    critical: 6,
    high: 4,
    medium: 2,
    low: 0,
  };
  const bPts = critPts[input.businessCriticality] ?? 2;
  if (bPts > 0) {
    score += bPts;
    reasons.push(`Business criticality is ${input.businessCriticality} (+${bPts})`);
  }

  if (input.hasFix) {
    score += 2;
    reasons.push('Fix or patched version is available (+2)');
  } else {
    reasons.push('No upstream patch reported yet — review compensating controls');
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let bucket = 'P4 Low';
  let recommendedAction: RiskEvaluationResult['recommendedAction'] =
    'Accept risk with documented approval';

  if (score >= 80 || (input.severity === 'critical' && (input.activelyExploited || input.internetExposed))) {
    bucket = 'P0 Immediate';
    recommendedAction = 'Fix immediately';
  } else if (score >= 60) {
    bucket = 'P1 Urgent';
    recommendedAction = 'Schedule remediation';
  } else if (score >= 40) {
    bucket = 'P2 Elevated';
    recommendedAction = input.hasFix ? 'Schedule remediation' : 'Investigate further';
  } else if (score >= 22) {
    bucket = 'P3 Tracked';
    recommendedAction = input.environment === 'production' ? 'Investigate further' : 'Monitor';
  } else {
    bucket = 'P4 Low';
    recommendedAction =
      input.environment === 'internal' && !input.internetExposed
        ? 'Accept risk with documented approval'
        : 'Monitor';
  }

  return { score, bucket, recommendedAction, reasons, factors };
}

export interface HealthOverviewFindingInput {
  severity: SeverityLevel;
  status: 'open' | 'in_progress' | 'fixed' | 'verified' | 'resolved' | 'accepted_risk';
}

export interface HealthOverviewSummary {
  score: number | null;
  statusLabel: string;
  formulaDescription: string;
  weights: Record<SeverityLevel, number>;
  activeCounts: Record<SeverityLevel, number>;
  weightedDeduction: number;
  repositoryCount: number;
}

export function isOpenFindingStatus(status: string): boolean {
  return status === 'open' || status === 'in_progress';
}

export function isClosedFindingStatus(status: string): boolean {
  return status === 'fixed' || status === 'verified' || status === 'resolved';
}

export function calculateSecurityHealth(
  findings: HealthOverviewFindingInput[],
  repositoryCount: number
): HealthOverviewSummary {
  const weights: Record<SeverityLevel, number> = {
    critical: 15,
    high: 8,
    medium: 3,
    low: 1,
  };

  const activeCounts: Record<SeverityLevel, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };

  for (const f of findings) {
    if (isOpenFindingStatus(f.status)) {
      activeCounts[f.severity] = (activeCounts[f.severity] || 0) + 1;
    }
  }

  const weightedPoints =
    activeCounts.critical * weights.critical +
    activeCounts.high * weights.high +
    activeCounts.medium * weights.medium +
    activeCounts.low * weights.low;

  const formulaDescription =
    '100 - round((Open Critical*15 + High*8 + Medium*3 + Low*1) / max(1, Connected Repositories) * 1.4)';

  if (repositoryCount === 0 && findings.length === 0) {
    return {
      score: null,
      statusLabel: 'No repositories scanned yet',
      formulaDescription,
      weights,
      activeCounts,
      weightedDeduction: 0,
      repositoryCount,
    };
  }

  const normalizedDeduction = Math.round((weightedPoints / Math.max(1, repositoryCount)) * 1.4);
  const score = Math.max(0, Math.min(100, 100 - normalizedDeduction));

  let statusLabel = 'Strong posture';
  if (score < 45) statusLabel = 'Critical attention required';
  else if (score < 70) statusLabel = 'Elevated risk';
  else if (score < 88) statusLabel = 'Moderate posture';

  return {
    score,
    statusLabel,
    formulaDescription,
    weights,
    activeCounts,
    weightedDeduction: normalizedDeduction,
    repositoryCount,
  };
}
