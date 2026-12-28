/**
 * Pure verification policy governing when a rescan may auto-close ("verify fixed")
 * an active security finding. Kept free of DB imports so it can be thoroughly unit-tested.
 */

export interface FindingForVerification {
  id?: number;
  repositoryId: number;
  sourceScanner: string;
  findingType: string; // 'vulnerability' | 'secret' | 'misconfiguration'
  status: string;
  isDemo: boolean;
  /** Branch recorded when the finding was last detected (if known). */
  branch?: string | null;
  /** File paths (e.g. manifest or source file) where the finding was last observed. */
  filePaths?: string[];
  /** True only after a human explicitly confirmed credential rotation. */
  rotationConfirmed?: boolean;
}

export interface ScanVerificationContext {
  status: 'queued' | 'running' | 'completed' | 'failed';
  repositoryId: number;
  branch: string;
  isDemo: boolean;
  /** True only when the scanner finished with no truncation, rate limits, caps, or skipped files. */
  isComplete: boolean;
  truncated?: boolean;
  rateLimited?: boolean;
  /** Scanners that completed cleanly during this run (e.g. ['trivy', 'osv-scanner']). */
  completedScanners: string[];
  /** File paths actually fetched and scanned cleanly. Undefined means full repo binary scan (Trivy/OSV CLI). */
  coveredFiles?: ReadonlySet<string> | string[];
  /** File paths confirmed absent/deleted in a complete repository tree scan. */
  deletedFiles?: ReadonlySet<string> | string[];
  /** Present when the finding itself appeared in the current scan results. */
  stillDetected: boolean;
}

export interface AutoCloseDecision {
  shouldClose: boolean;
  reason: string;
}

function normalizePath(p: string): string {
  return p.trim().replace(/^\.\/+/, '').replace(/^\/+/, '').toLowerCase();
}

function normalizeScanner(scanner: string): string {
  const s = scanner.trim().toLowerCase();
  if (s === 'osv-dev-live') return 'osv-scanner';
  if (s === 'commonly-live-secrets-config') return 'trivy';
  return s;
}

export function evaluateAutoCloseEligibility(
  finding: FindingForVerification,
  scan: ScanVerificationContext
): AutoCloseDecision {
  if (scan.stillDetected) {
    return { shouldClose: false, reason: 'Finding is still present in the latest scan.' };
  }

  if (scan.status !== 'completed') {
    return { shouldClose: false, reason: `Scan did not complete (status: ${scan.status}).` };
  }

  if (scan.rateLimited) {
    return { shouldClose: false, reason: 'Scan hit a rate limit and cannot verify fixes.' };
  }

  if (scan.truncated) {
    return { shouldClose: false, reason: 'Repository file tree was truncated; cannot verify fixes.' };
  }

  if (!scan.isComplete) {
    return { shouldClose: false, reason: 'Scan was partial or had skipped/failed files; nothing auto-closed.' };
  }

  if (finding.repositoryId !== scan.repositoryId) {
    return { shouldClose: false, reason: 'Scan belongs to a different repository.' };
  }

  if (finding.isDemo !== scan.isDemo) {
    return { shouldClose: false, reason: 'Demo and real scans cannot close each other’s findings.' };
  }

  const scanBranch = scan.branch.trim();
  if (!scanBranch) {
    return { shouldClose: false, reason: 'Scan branch is missing; cannot verify branch coverage.' };
  }
  if (finding.branch && finding.branch.trim() && finding.branch.trim() !== scanBranch) {
    return {
      shouldClose: false,
      reason: `Branch mismatch (finding on "${finding.branch.trim()}", scan ran on "${scanBranch}").`,
    };
  }

  const findingScanner = normalizeScanner(finding.sourceScanner);
  const completedSet = new Set(scan.completedScanners.map(normalizeScanner));
  if (!findingScanner || !completedSet.has(findingScanner)) {
    return {
      shouldClose: false,
      reason: `Scanner "${finding.sourceScanner}" did not complete in this scan.`,
    };
  }

  if (scan.coveredFiles !== undefined) {
    const coveredSet = new Set(
      (Array.isArray(scan.coveredFiles) ? scan.coveredFiles : Array.from(scan.coveredFiles)).map(normalizePath)
    );
    const deletedSet = new Set(
      scan.deletedFiles
        ? (Array.isArray(scan.deletedFiles) ? scan.deletedFiles : Array.from(scan.deletedFiles)).map(normalizePath)
        : []
    );
    const paths = (finding.filePaths ?? []).map(normalizePath).filter(Boolean);
    if (paths.length === 0) {
      return {
        shouldClose: false,
        reason: 'Finding has no recorded file path to verify coverage against a file-scoped scan.',
      };
    }
    const missing = paths.filter((p) => !coveredSet.has(p) && !deletedSet.has(p));
    if (missing.length > 0) {
      return {
        shouldClose: false,
        reason: `File(s) were not covered by this scan: ${missing.slice(0, 3).join(', ')}.`,
      };
    }
  }

  if (finding.findingType === 'secret' && !finding.rotationConfirmed) {
    return {
      shouldClose: false,
      reason: 'Leaked secrets stay open until a person also confirms rotation.',
    };
  }

  return {
    shouldClose: true,
    reason: 'Verified absent by a complete rescan with the same scanner, repository, branch, and file coverage (including confirmed deletions).',
  };
}
