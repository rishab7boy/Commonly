export type SeverityLevel = 'critical' | 'high' | 'medium' | 'low';
export type RepoEnvironment = 'production' | 'staging' | 'internal';
export type BusinessCriticality = 'critical' | 'high' | 'medium' | 'low';

export interface RiskEvaluationInput {
  severity: SeverityLevel;
  exploitAvailable: boolean;
  activelyExploited: boolean;
  environment: RepoEnvironment;
  internetExposed: boolean;
  hasFix: boolean;
  businessCriticality: BusinessCriticality;
  findingType?: 'vulnerability' | 'secret' | 'misconfiguration';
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
}

export function evaluateFindingRisk(input: RiskEvaluationInput): RiskEvaluationResult {
  const reasons: string[] = [];
  let score = 0;

  // 1. Severity baseline
  const sevBase: Record<SeverityLevel, number> = {
    critical: 44,
    high: 32,
    medium: 18,
    low: 8,
  };
  const basePts = sevBase[input.severity] ?? 18;
  score += basePts;
  reasons.push(`Severity (${input.severity.toUpperCase()}) contributes +${basePts} base points`);

  // 2. Known active exploitation & public exploit availability
  if (input.activelyExploited) {
    score += 20;
    reasons.push('Known active exploitation observed (+20 urgency)');
  }
  if (input.exploitAvailable) {
    score += 10;
    reasons.push('Public exploit proof-of-concept available (+10)');
  }

  // 3. Exposed secrets carry immediate credential revocation pressure
  if (input.findingType === 'secret') {
    score += 8;
    reasons.push('Exposed credential or secret in repository (+8 rotation urgency)');
  }

  // 4. Environment weighting
  if (input.environment === 'production') {
    score += 12;
    reasons.push('Affects a production repository (+12)');
  } else if (input.environment === 'staging') {
    score += 5;
    reasons.push('Affects a staging repository (+5)');
  } else {
    reasons.push('Internal-only environment (+0)');
  }

  // 5. Internet exposure
  if (input.internetExposed) {
    score += 8;
    reasons.push('Repository / service is internet-exposed (+8)');
  } else {
    reasons.push('No external internet exposure declared (+0)');
  }

  // 6. Business importance of repository
  const critPts: Record<BusinessCriticality, number> = {
    critical: 8,
    high: 5,
    medium: 2,
    low: 0,
  };
  const bPts = critPts[input.businessCriticality] ?? 2;
  score += bPts;
  reasons.push(`Business criticality (${input.businessCriticality}) adds +${bPts}`);

  // 7. Fix availability
  if (input.hasFix) {
    score += 3;
    reasons.push('Upstream fixed version or deterministic patch available (+3 actionability)');
  } else {
    reasons.push('No patched package version reported yet — verify compensating controls');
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

  return { score, bucket, recommendedAction, reasons };
}

export interface HealthOverviewFindingInput {
  severity: SeverityLevel;
  status: 'open' | 'in_progress' | 'resolved' | 'accepted_risk';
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
    if (f.status === 'open' || f.status === 'in_progress') {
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
