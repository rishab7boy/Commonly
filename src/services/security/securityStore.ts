import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  acceptedRisks,
  auditLogs,
  findingAssignments,
  findingComments,
  findingOccurrences,
  githubInstallations,
  notifications,
  organisationMemberships,
  organisations,
  reports,
  repositories,
  scanJobs,
  scanResults,
  securityFindings,
  users,
} from '../../db/schema.ts';
import {
  calculateSecurityHealth,
  computeDedupeKey,
  computeDueDateFromSla,
  evaluateFindingRisk,
  isClosedFindingStatus,
  isOpenFindingStatus,
  parseSlaPolicy,
  type BusinessCriticality,
  type RepoEnvironment,
  type SeverityLevel,
} from './riskEngine.ts';
import {
  detectScannerBinaries,
  generateDemoScanFindings,
  normalizeOsvReport,
  normalizeTrivyReport,
  runIsolatedScannersOnGitUrl,
  type NormalizedFindingInput,
} from './scannerNormalizer.ts';
import { getGitHubAppConfig, getGitHubInstallationToken, listInstallationRepositories } from './githubService.ts';
import { runLiveGitHubAndOsvScan, type LiveScanResult } from './liveRepoScanner.ts';
import { redactSecrets, sanitizePlainText } from './secretRedactor.ts';
import { evaluateAutoCloseEligibility } from './verificationPolicy.ts';
import {
  meetsSeverityThreshold,
  parseNotificationSettings,
  sendScanAlertEmail,
  sendSlackWebhookAlert,
} from './emailService.ts';

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${base || 'workspace'}-${rand}`;
}

export async function logAuditEvent(params: {
  orgId: number;
  actorUserId?: number | null;
  actorEmail?: string;
  action: string;
  resourceType: string;
  resourceId: string | number;
  details?: Record<string, unknown>;
}) {
  await db.insert(auditLogs).values({
    orgId: params.orgId,
    actorUserId: params.actorUserId ?? null,
    actorEmail: sanitizePlainText(params.actorEmail, 140) || 'system',
    action: sanitizePlainText(params.action, 100),
    resourceType: sanitizePlainText(params.resourceType, 60),
    resourceId: String(params.resourceId).slice(0, 80),
    detailsJson: JSON.stringify(params.details ?? {}),
  });
}

export async function listUserMemberships(userId: number) {
  return db
    .select({
      orgId: organisations.id,
      orgName: organisations.name,
      slug: organisations.slug,
      industry: organisations.industry,
      sizeBand: organisations.sizeBand,
      onboardingCompleted: organisations.onboardingCompleted,
      role: organisationMemberships.role,
    })
    .from(organisationMemberships)
    .innerJoin(organisations, eq(organisationMemberships.orgId, organisations.id))
    .where(
      and(
        eq(organisationMemberships.userId, userId),
        eq(organisationMemberships.status, 'active')
      )
    )
    .orderBy(organisations.id);
}

export async function createWorkspaceForUser(params: {
  userId: number;
  userEmail: string;
  companyName: string;
  industry: string;
  sizeBand: string;
  seedDemo: boolean;
}) {
  const cleanName = sanitizePlainText(params.companyName, 120);
  if (!cleanName || cleanName.length < 2) {
    throw new Error('Company name must be at least 2 characters.');
  }

  const [org] = await db
    .insert(organisations)
    .values({
      name: cleanName,
      slug: slugify(cleanName),
      industry: sanitizePlainText(params.industry, 80) || 'SaaS / Software',
      sizeBand: sanitizePlainText(params.sizeBand, 40) || '11-50',
      onboardingCompleted: true,
      settingsJson: JSON.stringify({
        autoScanOnPush: true,
        severityThreshold: 'high',
        retentionDays: 90,
        slaPolicy: { critical: 7, high: 14, medium: 30, low: 90 },
        notifications: {
          emailEnabled: false,
          slackWebhookConfigured: false,
        },
      }),
    })
    .returning();

  await db.insert(organisationMemberships).values({
    orgId: org.id,
    userId: params.userId,
    invitedEmail: params.userEmail.toLowerCase(),
    role: 'admin',
    status: 'active',
  });

  await db
    .update(users)
    .set({ activeOrgId: org.id, updatedAt: new Date() })
    .where(eq(users.id, params.userId));

  await logAuditEvent({
    orgId: org.id,
    actorUserId: params.userId,
    actorEmail: params.userEmail,
    action: 'organisation.created',
    resourceType: 'organisation',
    resourceId: org.id,
    details: { name: org.name, seedDemo: params.seedDemo },
  });

  if (params.seedDemo) {
    await setupDemoWorkspace(org.id, params.userId, params.userEmail);
  }

  return org;
}

export async function setupDemoWorkspace(orgId: number, userId: number, userEmail: string) {
  const existingDemos = await db
    .select({ id: repositories.id })
    .from(repositories)
    .where(and(eq(repositories.orgId, orgId), eq(repositories.isDemo, true)));

  if (existingDemos.length > 0) {
    return { alreadySeeded: true, repositoryCount: existingDemos.length };
  }

  const [demoInstall] = await db
    .insert(githubInstallations)
    .values({
      orgId,
      installationId: `demo-inst-${orgId}`,
      accountLogin: 'commonly-demo-org',
      accountType: 'Organization',
      permissionsJson: JSON.stringify({ contents: 'read', metadata: 'read', pull_requests: 'read' }),
      status: 'demo',
      isDemo: true,
      connectedByUserId: userId,
    })
    .returning();

  const demoRepos: Array<{
    name: string;
    fullName: string;
    environment: RepoEnvironment;
    internetExposed: boolean;
    businessCriticality: BusinessCriticality;
  }> = [
    {
      name: 'billing-core-api',
      fullName: 'commonly-demo-org/billing-core-api',
      environment: 'production',
      internetExposed: true,
      businessCriticality: 'critical',
    },
    {
      name: 'customer-portal-web',
      fullName: 'commonly-demo-org/customer-portal-web',
      environment: 'production',
      internetExposed: true,
      businessCriticality: 'high',
    },
    {
      name: 'internal-etl-worker',
      fullName: 'commonly-demo-org/internal-etl-worker',
      environment: 'internal',
      internetExposed: false,
      businessCriticality: 'medium',
    },
  ];

  for (const r of demoRepos) {
    const [repo] = await db
      .insert(repositories)
      .values({
        orgId,
        installationId: demoInstall.id,
        name: r.name,
        fullName: r.fullName,
        defaultBranch: 'main',
        visibility: 'private',
        environment: r.environment,
        internetExposed: r.internetExposed,
        businessCriticality: r.businessCriticality,
        isDemo: true,
        status: 'active',
      })
      .returning();

    await executeDemoScanForRepo({
      orgId,
      repositoryId: repo.id,
      userId,
      userEmail,
    });
  }

  return { alreadySeeded: false, repositoryCount: demoRepos.length };
}

async function persistNormalizedScanFindings(params: {
  orgId: number;
  repositoryId: number;
  scanJobId: number;
  scannersRun: string[];
  findings: NormalizedFindingInput[];
  isDemo: boolean;
  actorUserId?: number | null;
  actorEmail?: string;
  verification?: {
    branch: string;
    isComplete: boolean;
    truncated?: boolean;
    rateLimited?: boolean;
    coveredFiles?: string[];
    /** Full repository blob path list from a complete non-truncated tree scan (used to detect deleted files). */
    presentPaths?: string[];
  };
}) {
  const { orgId, repositoryId, scanJobId, findings, isDemo } = params;
  const scanBranch = (params.verification?.branch ?? '').trim();
  if (!scanBranch) {
    throw new Error('Scan branch is required for persisting scan findings.');
  }
  const now = new Date();
  const seenFingerprints: string[] = [];

  const [orgRow] = await db
    .select({ settingsJson: organisations.settingsJson })
    .from(organisations)
    .where(eq(organisations.id, orgId))
    .limit(1);
  const slaPolicy = parseSlaPolicy(orgRow?.settingsJson);

  for (const item of findings) {
    seenFingerprints.push(item.fingerprint);
    const dedupeKey = computeDedupeKey({
      asset: item.packageOrFile,
      cveId: item.cveId,
      findingType: item.findingType,
      title: item.title,
    });

    const [existing] = await db
      .select()
      .from(securityFindings)
      .where(
        and(
          eq(securityFindings.orgId, orgId),
          or(
            eq(securityFindings.fingerprint, item.fingerprint),
            and(
              eq(securityFindings.repositoryId, repositoryId),
              eq(securityFindings.dedupeKey, dedupeKey),
              eq(securityFindings.isDemo, isDemo)
            )
          )
        )
      )
      .limit(1);

    let findingId: number;

    if (existing) {
      const wasClosed = isClosedFindingStatus(existing.status);
      const hadRotationConfirmed = Boolean(existing.rotationConfirmedAt);
      const isSecret = existing.findingType === 'secret' || item.findingType === 'secret';
      const shouldReopen = wasClosed || (isSecret && hadRotationConfirmed);
      const nextStatus = shouldReopen ? 'open' : existing.status;
      const isDuplicateAlert = existing.fingerprint !== item.fingerprint;
      const ageDays = Math.max(
        0,
        Math.floor((now.getTime() - new Date(existing.firstDetectedAt).getTime()) / 86_400_000)
      );
      const recalculated = evaluateFindingRisk({
        severity: item.severity,
        exploitAvailable: item.exploitAvailable,
        activelyExploited: item.activelyExploited,
        environment: 'production',
        internetExposed: true,
        hasFix: Boolean(item.fixedVersion),
        businessCriticality: 'high',
        findingType: item.findingType,
        ageDays,
      });

      const [updated] = await db
        .update(securityFindings)
        .set({
          title: item.title,
          severity: item.severity,
          fixedVersion: item.fixedVersion,
          description: item.description,
          redactedEvidence: item.redactedEvidence,
          remediation: item.remediation,
          exploitAvailable: item.exploitAvailable,
          activelyExploited: item.activelyExploited,
          priorityScore: item.priorityScore || recalculated.score,
          priorityBucket: item.priorityBucket || recalculated.bucket,
          priorityAction: item.priorityAction || recalculated.recommendedAction,
          priorityReasonsJson: JSON.stringify(item.priorityReasons),
          dedupeKey,
          branch: scanBranch,
          mergedCount: isDuplicateAlert ? (existing.mergedCount || 1) + 1 : Math.max(1, existing.mergedCount || 1),
          status: nextStatus,
          resolvedAt: shouldReopen ? null : existing.resolvedAt,
          fixedAt: shouldReopen ? null : existing.fixedAt,
          verifiedAt: shouldReopen ? null : existing.verifiedAt,
          ...(isSecret && hadRotationConfirmed
            ? {
                rotationConfirmedAt: null,
                rotationConfirmedByUserId: null,
              }
            : {}),
          lastDetectedAt: now,
          updatedAt: now,
        })
        .where(and(eq(securityFindings.id, existing.id), eq(securityFindings.orgId, orgId)))
        .returning();
      findingId = updated.id;

      if (shouldReopen) {
        await logAuditEvent({
          orgId,
          actorUserId: params.actorUserId ?? null,
          actorEmail: params.actorEmail || 'system',
          action: isSecret && hadRotationConfirmed ? 'finding.secret_redetected_rotation_cleared' : 'finding.reopened_redetected',
          resourceType: 'security_finding',
          resourceId: existing.id,
          details: {
            findingCode: existing.findingCode,
            previousStatus: existing.status,
            branch: scanBranch,
            clearedRotationConfirmation: isSecret && hadRotationConfirmed,
          },
        });
      }
    } else {
      const shortCode = `CMN-${item.sourceScanner === 'trivy' ? 'TRV' : 'OSV'}-${item.fingerprint.slice(0, 6).toUpperCase()}`;
      const { dueDate, slaDays } = computeDueDateFromSla(item.severity, slaPolicy, now);

      const [inserted] = await db
        .insert(securityFindings)
        .values({
          orgId,
          repositoryId,
          findingCode: shortCode,
          fingerprint: item.fingerprint,
          dedupeKey,
          mergedCount: 1,
          slaPolicyDays: slaDays,
          sourceScanner: item.sourceScanner,
          findingType: item.findingType,
          title: item.title,
          severity: item.severity,
          cveId: item.cveId,
          advisoryUrl: item.advisoryUrl,
          packageOrFile: item.packageOrFile,
          installedVersion: item.installedVersion,
          fixedVersion: item.fixedVersion,
          description: item.description,
          redactedEvidence: item.redactedEvidence,
          remediation: item.remediation,
          exploitAvailable: item.exploitAvailable,
          activelyExploited: item.activelyExploited,
          priorityScore: item.priorityScore,
          priorityBucket: item.priorityBucket,
          priorityAction: item.priorityAction,
          priorityReasonsJson: JSON.stringify(item.priorityReasons),
          status: 'open',
          dueDate,
          branch: scanBranch,
          isDemo,
          firstDetectedAt: now,
          lastDetectedAt: now,
        })
        .returning();
      findingId = inserted.id;

      if (item.severity === 'critical' || item.severity === 'high') {
        await db.insert(notifications).values({
          orgId,
          userId: null,
          title: `${item.severity.toUpperCase()} finding: ${item.title.slice(0, 80)}`,
          body: `Detected by ${item.sourceScanner} in ${item.packageOrFile}.${isDemo ? ' (Sample data)' : ''}`,
          severity: item.severity,
        });
      }
    }

    await db.insert(findingOccurrences).values({
      orgId,
      findingId,
      scanJobId,
      filePath: item.filePath,
      lineNumber: item.lineNumber,
      snippetRedacted: redactSecrets(item.redactedEvidence, 400),
      detectedAt: now,
    });
  }

  // Verification pass: only auto-close when the same scanner completed cleanly for the
  // same repo, branch, and covered files. Failed/partial/truncated/rate-limited scans close
  // nothing, and leaked secrets stay open until a person confirms rotation.
  const activeInRepo = await db
    .select()
    .from(securityFindings)
    .where(
      and(
        eq(securityFindings.orgId, orgId),
        eq(securityFindings.repositoryId, repositoryId),
        eq(securityFindings.isDemo, isDemo),
        inArray(securityFindings.status, ['open', 'in_progress'])
      )
    );

  const seenSet = new Set(seenFingerprints);
  let verifiedResolvedCount = 0;
  let skippedSecretCount = 0;

  if (activeInRepo.length > 0 && params.verification) {
    const activeIds = activeInRepo.map((f) => f.id);
    const occRows = await db
      .select({
        findingId: findingOccurrences.findingId,
        filePath: findingOccurrences.filePath,
      })
      .from(findingOccurrences)
      .where(
        and(
          eq(findingOccurrences.orgId, orgId),
          inArray(findingOccurrences.findingId, activeIds)
        )
      );

    const filesByFinding = new Map<number, string[]>();
    for (const occ of occRows) {
      const list = filesByFinding.get(occ.findingId) ?? [];
      if (occ.filePath && !list.includes(occ.filePath)) list.push(occ.filePath);
      filesByFinding.set(occ.findingId, list);
    }

    const normalizeRelPath = (p: string) => p.trim().replace(/^\.\/+/, '').replace(/^\/+/, '').toLowerCase();
    const canConfirmDeletions =
      params.verification.isComplete &&
      !params.verification.truncated &&
      Array.isArray(params.verification.presentPaths);
    const presentSet = canConfirmDeletions
      ? new Set(params.verification.presentPaths!.map(normalizeRelPath))
      : null;

    for (const prev of activeInRepo) {
      const recordedPaths = filesByFinding.get(prev.id) ?? [];
      const filePaths = recordedPaths.length > 0 ? recordedPaths : [prev.packageOrFile];
      const deletedFiles = presentSet
        ? filePaths.filter((fp) => {
            const norm = normalizeRelPath(fp);
            return Boolean(norm) && !presentSet.has(norm);
          })
        : undefined;

      const decision = evaluateAutoCloseEligibility(
        {
          id: prev.id,
          repositoryId: prev.repositoryId,
          sourceScanner: prev.sourceScanner,
          findingType: prev.findingType,
          status: prev.status,
          isDemo: prev.isDemo,
          branch: prev.branch ?? null,
          filePaths,
          rotationConfirmed: Boolean(prev.rotationConfirmedAt),
        },
        {
          status: 'completed',
          repositoryId,
          branch: scanBranch,
          isDemo,
          isComplete: params.verification.isComplete,
          truncated: params.verification.truncated,
          rateLimited: params.verification.rateLimited,
          completedScanners: params.scannersRun,
          coveredFiles: params.verification.coveredFiles,
          deletedFiles,
          stillDetected: seenSet.has(prev.fingerprint),
        }
      );

      if (decision.shouldClose) {
        await db
          .update(securityFindings)
          .set({ status: 'verified', verifiedAt: now, fixedAt: prev.fixedAt ?? now, resolvedAt: now, updatedAt: now })
          .where(and(eq(securityFindings.id, prev.id), eq(securityFindings.orgId, orgId)));
        verifiedResolvedCount++;
      } else if (!seenSet.has(prev.fingerprint) && prev.findingType === 'secret') {
        skippedSecretCount++;
      }
    }
  }

  // Store per-scanner result summary rows
  for (const scanner of params.scannersRun) {
    const countForScanner = findings.filter((f) => f.sourceScanner === scanner).length;
    await db.insert(scanResults).values({
      orgId,
      scanJobId,
      repositoryId,
      scanner,
      rawSummaryJson: JSON.stringify({
        isDemo,
        findingsCount: countForScanner,
        scanners: [scanner],
      }),
      findingsCount: countForScanner,
    });
  }

  return {
    totalFindings: findings.length,
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    medium: findings.filter((f) => f.severity === 'medium').length,
    low: findings.filter((f) => f.severity === 'low').length,
    verifiedResolvedCount,
    skippedSecretCount,
  };
}

export async function executeDemoScanForRepo(params: {
  orgId: number;
  repositoryId: number;
  userId?: number | null;
  userEmail?: string;
}) {
  const [repo] = await db
    .select()
    .from(repositories)
    .where(and(eq(repositories.id, params.repositoryId), eq(repositories.orgId, params.orgId)))
    .limit(1);

  if (!repo) {
    throw new Error('Repository not found in your organisation.');
  }

  const demoBranch = (repo.defaultBranch || 'main').trim() || 'main';
  const startedAt = new Date();
  const [job] = await db
    .insert(scanJobs)
    .values({
      orgId: params.orgId,
      repositoryId: repo.id,
      scanner: 'combined',
      status: 'running',
      trigger: 'demo',
      branch: demoBranch,
      isComplete: false,
      isDemo: true,
      startedAt,
      createdByUserId: params.userId ?? null,
    })
    .returning();

  const demoFindings = generateDemoScanFindings({
    repoFullName: repo.fullName,
    environment: (repo.environment as RepoEnvironment) || 'production',
    internetExposed: repo.internetExposed,
    businessCriticality: (repo.businessCriticality as BusinessCriticality) || 'high',
  });

  const summary = await persistNormalizedScanFindings({
    orgId: params.orgId,
    repositoryId: repo.id,
    scanJobId: job.id,
    scannersRun: ['trivy', 'osv-scanner'],
    findings: demoFindings,
    isDemo: true,
    actorUserId: params.userId,
    actorEmail: params.userEmail,
    verification: {
      branch: demoBranch,
      isComplete: false,
    },
  });

  const completedAt = new Date();
  const durationMs = Math.max(420, completedAt.getTime() - startedAt.getTime());

  const [completedJob] = await db
    .update(scanJobs)
    .set({
      status: 'completed',
      branch: demoBranch,
      isComplete: false,
      completedAt,
      durationMs,
      summaryJson: JSON.stringify({ ...summary, branch: demoBranch, mode: 'demonstration', note: 'Sample Trivy + OSV-Scanner output' }),
    })
    .where(and(eq(scanJobs.id, job.id), eq(scanJobs.orgId, params.orgId)))
    .returning();

  await db
    .update(repositories)
    .set({ lastScanAt: completedAt, updatedAt: completedAt })
    .where(and(eq(repositories.id, repo.id), eq(repositories.orgId, params.orgId)));

  await logAuditEvent({
    orgId: params.orgId,
    actorUserId: params.userId,
    actorEmail: params.userEmail,
    action: 'scan.demo_completed',
    resourceType: 'repository',
    resourceId: repo.id,
    details: { repo: repo.fullName, scanJobId: job.id, ...summary },
  });

  return completedJob;
}

export async function triggerRealOrImportedScan(params: {
  orgId: number;
  repositoryId: number;
  userId: number | null;
  userEmail: string;
  trigger?: 'manual' | 'webhook';
  trivyJson?: unknown;
  osvJson?: unknown;
  existingJobId?: number;
}) {
  const [repo] = await db
    .select()
    .from(repositories)
    .where(and(eq(repositories.id, params.repositoryId), eq(repositories.orgId, params.orgId)))
    .limit(1);

  if (!repo) {
    throw new Error('Repository not found in your organisation.');
  }

  const targetBranch = (repo.defaultBranch || '').trim();
  if (!targetBranch) {
    throw new Error('A target branch is required to start a scan.');
  }

  const startedAt = new Date();
  let job;
  if (params.existingJobId) {
    const [updated] = await db
      .update(scanJobs)
      .set({
        status: 'running',
        branch: targetBranch,
        isComplete: false,
        startedAt,
        errorMessage: null,
      })
      .where(and(eq(scanJobs.id, params.existingJobId), eq(scanJobs.orgId, params.orgId)))
      .returning();
    if (!updated) {
      throw new Error('Queued scan job not found.');
    }
    job = updated;
  } else {
    const [inserted] = await db
      .insert(scanJobs)
      .values({
        orgId: params.orgId,
        repositoryId: repo.id,
        scanner: 'combined',
        status: 'running',
        trigger: params.trigger ?? 'manual',
        branch: targetBranch,
        isComplete: false,
        isDemo: false,
        startedAt,
        createdByUserId: params.userId ?? null,
      })
      .returning();
    job = inserted;
  }

  const repoCtx = {
    repoFullName: repo.fullName,
    environment: (repo.environment as RepoEnvironment) || 'production',
    internetExposed: repo.internetExposed,
    businessCriticality: (repo.businessCriticality as BusinessCriticality) || 'high',
  };

  try {
    let findings: NormalizedFindingInput[] = [];
    let ranScanners: string[] = [];
    let notes: string[] = [];
    let scanMode: 'live' | 'real' = 'real';
    let liveStats: LiveScanResult['stats'] | undefined;

    if (params.trivyJson || params.osvJson) {
      if (params.trivyJson) {
        findings.push(...normalizeTrivyReport(params.trivyJson, repoCtx));
        ranScanners.push('trivy');
      }
      if (params.osvJson) {
        findings.push(...normalizeOsvReport(params.osvJson, repoCtx));
        ranScanners.push('osv-scanner');
      }
      notes.push('Ingested verified Trivy/OSV JSON report.');
    } else {
      const ghConfig = getGitHubAppConfig();
      const availability = await detectScannerBinaries();

      let appToken: string | undefined;
      if (repo.installationId && ghConfig.configured) {
        const [inst] = await db
          .select()
          .from(githubInstallations)
          .where(
            and(
              eq(githubInstallations.id, repo.installationId),
              eq(githubInstallations.orgId, params.orgId),
              eq(githubInstallations.isDemo, false),
              eq(githubInstallations.status, 'connected')
            )
          )
          .limit(1);
        if (inst) {
          const { token } = await getGitHubInstallationToken(inst.installationId);
          appToken = token;
        }
      }

      const effectiveToken = appToken;

      if (availability.trivyAvailable || availability.osvAvailable) {
        let cloneUrl = `https://github.com/${repo.fullName}.git`;
        if (effectiveToken) {
          cloneUrl = `https://x-access-token:${encodeURIComponent(effectiveToken)}@github.com/${repo.fullName}.git`;
        } else if (repo.visibility === 'private') {
          throw new Error(
            'Private repository requires a connected read-only GitHub App installation or uploading scanner JSON.'
          );
        }

        const execRes = await runIsolatedScannersOnGitUrl({
          cloneUrlWithOptionalToken: cloneUrl,
          branch: repo.defaultBranch,
          repoCtx,
        });
        findings = execRes.findings;
        ranScanners = execRes.ranScanners;
        notes = execRes.notes;
      } else {
        // Built-in live scanner: GitHub REST API + raw files + Google OSV.dev + secret/config checks
        const liveRes = await runLiveGitHubAndOsvScan({
          repoCtx,
          branch: repo.defaultBranch,
          githubToken: effectiveToken,
        });
        findings = liveRes.findings;
        ranScanners = liveRes.ranScanners;
        notes = liveRes.notes;
        liveStats = liveRes.stats;
        scanMode = 'live';
      }
    }

    const verificationMeta =
      scanMode === 'live' && liveStats
        ? {
            branch: liveStats.branchUsed.trim() || targetBranch,
            isComplete: liveStats.complete,
            truncated: liveStats.truncated,
            rateLimited: liveStats.rateLimited,
            coveredFiles: liveStats.scannedFiles,
            presentPaths: liveStats.blobPaths,
          }
        : params.trivyJson || params.osvJson
          ? {
              // Uploaded CI JSON does not guarantee full-repo/branch coverage — never auto-close from partial uploads
              branch: targetBranch,
              isComplete: false,
            }
          : {
              branch: targetBranch,
              isComplete: ranScanners.length > 0,
            };

    const summary = await persistNormalizedScanFindings({
      orgId: params.orgId,
      repositoryId: repo.id,
      scanJobId: job.id,
      scannersRun: ranScanners,
      findings,
      isDemo: false,
      actorUserId: params.userId,
      actorEmail: params.userEmail,
      verification: verificationMeta,
    });

    const completedAt = new Date();
    const durationMs = Math.max(100, completedAt.getTime() - startedAt.getTime());

    const [completedJob] = await db
      .update(scanJobs)
      .set({
        status: 'completed',
        branch: verificationMeta.branch,
        isComplete: verificationMeta.isComplete,
        completedAt,
        durationMs,
        summaryJson: JSON.stringify({
          ...summary,
          ranScanners,
          notes,
          mode: scanMode,
          branch: verificationMeta.branch,
          complete: verificationMeta.isComplete,
          ...(liveStats
            ? {
                stats: {
                  branchUsed: liveStats.branchUsed,
                  filesScanned: liveStats.filesScanned,
                  packagesChecked: liveStats.packagesChecked,
                  advisoriesFound: liveStats.advisoriesFound,
                  secretsFound: liveStats.secretsFound,
                  misconfigsFound: liveStats.misconfigsFound,
                  complete: liveStats.complete,
                  truncated: liveStats.truncated,
                  rateLimited: liveStats.rateLimited,
                  incompleteReasons: liveStats.incompleteReasons,
                },
              }
            : {}),
        }),
      })
      .where(and(eq(scanJobs.id, job.id), eq(scanJobs.orgId, params.orgId)))
      .returning();

    await db
      .update(repositories)
      .set({ lastScanAt: completedAt, isDemo: false, updatedAt: completedAt })
      .where(and(eq(repositories.id, repo.id), eq(repositories.orgId, params.orgId)));

    await logAuditEvent({
      orgId: params.orgId,
      actorUserId: params.userId,
      actorEmail: params.userEmail,
      action: 'scan.completed',
      resourceType: 'repository',
      resourceId: repo.id,
      details: { repo: repo.fullName, scanJobId: job.id, ...summary },
    });

    // Notify workspace Notification Centre + optional Email/Slack alert (non-blocking)
    try {
      const [org] = await db
        .select({ name: organisations.name, settingsJson: organisations.settingsJson })
        .from(organisations)
        .where(eq(organisations.id, params.orgId))
        .limit(1);
      const notifSettings = parseNotificationSettings(org?.settingsJson);
      const criticalCount = findings.filter((f) => f.severity === 'critical').length;
      const highCount = findings.filter((f) => f.severity === 'high').length;
      const mediumCount = findings.filter((f) => f.severity === 'medium').length;
      const highestSev =
        criticalCount > 0 ? 'critical' : highCount > 0 ? 'high' : mediumCount > 0 ? 'medium' : 'info';

      await db.insert(notifications).values({
        orgId: params.orgId,
        title: `Scan finished: ${repo.fullName}`,
        body: `${findings.length} finding(s) checked (${criticalCount} critical, ${highCount} high, ${mediumCount} medium).`,
        severity: highestSev,
      });

      if (
        findings.length > 0 &&
        meetsSeverityThreshold(highestSev, notifSettings.alertSeverityThreshold)
      ) {
        const orgName = org?.name || 'Commonly Workspace';
        const recipient = notifSettings.recipientEmail || params.userEmail;
        if (notifSettings.emailEnabled && notifSettings.scanAlertEmails && recipient) {
          void sendScanAlertEmail({
            to: recipient,
            orgName,
            repoFullName: repo.fullName,
            criticalCount,
            highCount,
            totalFindings: findings.length,
          }).catch(() => undefined);
        }
        if (notifSettings.slackWebhookUrl) {
          void sendSlackWebhookAlert({
            webhookUrl: notifSettings.slackWebhookUrl,
            title: `Scan alert: ${repo.fullName}`,
            body: `${criticalCount} critical, ${highCount} high, ${findings.length} total findings detected.`,
            severity: highestSev,
          }).catch(() => undefined);
        }
      }
    } catch {
      // Never fail a completed scan because of notification delivery
    }

    return completedJob;
  } catch (err) {
    const failedAt = new Date();
    const errorMsg = redactSecrets(err instanceof Error ? err.message : 'Scan execution failed', 400);
    const [failedJob] = await db
      .update(scanJobs)
      .set({
        status: 'failed',
        completedAt: failedAt,
        durationMs: failedAt.getTime() - startedAt.getTime(),
        errorMessage: errorMsg,
      })
      .where(and(eq(scanJobs.id, job.id), eq(scanJobs.orgId, params.orgId)))
      .returning();

    await logAuditEvent({
      orgId: params.orgId,
      actorUserId: params.userId,
      actorEmail: params.userEmail,
      action: 'scan.failed',
      resourceType: 'repository',
      resourceId: repo.id,
      details: { repo: repo.fullName, error: errorMsg },
    });

    return failedJob;
  }
}

export async function getDashboardOverview(orgId: number, scope: 'all' | 'real' | 'demo' = 'all') {
  const [org] = await db
    .select()
    .from(organisations)
    .where(eq(organisations.id, orgId))
    .limit(1);

  const repoRows = await db
    .select()
    .from(repositories)
    .where(and(eq(repositories.orgId, orgId), eq(repositories.status, 'active')));

  const allFindings = await db
    .select()
    .from(securityFindings)
    .where(eq(securityFindings.orgId, orgId));

  const scopedRepos =
    scope === 'real'
      ? repoRows.filter((r) => !r.isDemo)
      : scope === 'demo'
        ? repoRows.filter((r) => r.isDemo)
        : repoRows;

  const scopedFindings =
    scope === 'real'
      ? allFindings.filter((f) => !f.isDemo)
      : scope === 'demo'
        ? allFindings.filter((f) => f.isDemo)
        : allFindings;

  const todayStr = new Date().toISOString().slice(0, 10);

  const openFindings = scopedFindings.filter((f) => isOpenFindingStatus(f.status));
  const closedFindings = scopedFindings.filter((f) => isClosedFindingStatus(f.status));

  // Mean time to fix (days) from real timestamps only
  const fixDurationsDays: number[] = [];
  for (const f of closedFindings) {
    const end = f.fixedAt ?? f.verifiedAt ?? f.resolvedAt;
    if (end && f.firstDetectedAt) {
      const days = (new Date(end).getTime() - new Date(f.firstDetectedAt).getTime()) / 86_400_000;
      if (Number.isFinite(days) && days >= 0) fixDurationsDays.push(days);
    }
  }
  const meanTimeToFixDays =
    fixDurationsDays.length > 0
      ? Number((fixDurationsDays.reduce((a, b) => a + b, 0) / fixDurationsDays.length).toFixed(1))
      : null;

  // Top teams by open risk
  const teamMap = new Map<string, { team: string; openCount: number; criticalHigh: number; overdue: number }>();
  for (const f of openFindings) {
    const key = (f.team || '').trim() || 'Unassigned team';
    const cur = teamMap.get(key) ?? { team: key, openCount: 0, criticalHigh: 0, overdue: 0 };
    cur.openCount += 1;
    if (f.severity === 'critical' || f.severity === 'high') cur.criticalHigh += 1;
    if (f.dueDate && f.dueDate < todayStr) cur.overdue += 1;
    teamMap.set(key, cur);
  }
  const topTeamsByOpenRisk = [...teamMap.values()]
    .sort((a, b) => b.criticalHigh - a.criticalHigh || b.openCount - a.openCount)
    .slice(0, 6);

  // Burn-down over the last 6 weekly checkpoints computed from real DB timestamps
  const nowMs = Date.now();
  const burndown = Array.from({ length: 6 }, (_, idx) => {
    const weeksAgo = 5 - idx;
    const cutoff = new Date(nowMs - weeksAgo * 7 * 86_400_000);
    let openAtCutoff = 0;
    for (const f of scopedFindings) {
      const created = new Date(f.firstDetectedAt).getTime();
      const closedAt = f.verifiedAt ?? f.fixedAt ?? f.resolvedAt;
      const closedMs = closedAt ? new Date(closedAt).getTime() : null;
      if (created <= cutoff.getTime() && (!closedMs || closedMs > cutoff.getTime())) {
        openAtCutoff += 1;
      }
    }
    return {
      label: weeksAgo === 0 ? 'Today' : `-${weeksAgo}w`,
      date: cutoff.toISOString().slice(0, 10),
      openCount: openAtCutoff,
    };
  });

  const mergedDuplicatesSaved = scopedFindings.reduce(
    (sum, f) => sum + Math.max(0, (f.mergedCount || 1) - 1),
    0
  );

  const counts = {
    connectedRepos: scopedRepos.length,
    totalFindings: scopedFindings.length,
    critical: openFindings.filter((f) => f.severity === 'critical').length,
    high: openFindings.filter((f) => f.severity === 'high').length,
    medium: openFindings.filter((f) => f.severity === 'medium').length,
    low: openFindings.filter((f) => f.severity === 'low').length,
    exposedSecrets: openFindings.filter((f) => f.findingType === 'secret').length,
    vulnerableDependencies: openFindings.filter((f) => f.findingType === 'vulnerability').length,
    misconfigurations: openFindings.filter((f) => f.findingType === 'misconfiguration').length,
    resolvedCount: closedFindings.length,
    unresolvedCount: openFindings.length,
    unassignedCount: openFindings.filter((f) => !f.assigneeUserId).length,
    acceptedRiskCount: scopedFindings.filter((f) => f.status === 'accepted_risk').length,
    overdueCount: openFindings.filter((f) => f.dueDate && f.dueDate < todayStr).length,
    mergedDuplicatesSaved,
    meanTimeToFixDays,
    realFindingsCount: allFindings.filter((f) => !f.isDemo).length,
    demoFindingsCount: allFindings.filter((f) => f.isDemo).length,
  };

  const health = calculateSecurityHealth(
    scopedFindings.map((f) => ({
      severity: (f.severity as SeverityLevel) || 'medium',
      status: (f.status as 'open' | 'in_progress' | 'fixed' | 'verified' | 'resolved' | 'accepted_risk') || 'open',
    })),
    scopedRepos.length
  );

  const recentScansRaw = await db
    .select({
      id: scanJobs.id,
      repositoryId: scanJobs.repositoryId,
      repoName: repositories.fullName,
      scanner: scanJobs.scanner,
      status: scanJobs.status,
      trigger: scanJobs.trigger,
      isDemo: scanJobs.isDemo,
      startedAt: scanJobs.startedAt,
      completedAt: scanJobs.completedAt,
      durationMs: scanJobs.durationMs,
      summaryJson: scanJobs.summaryJson,
      errorMessage: scanJobs.errorMessage,
      createdAt: scanJobs.createdAt,
    })
    .from(scanJobs)
    .innerJoin(repositories, eq(scanJobs.repositoryId, repositories.id))
    .where(eq(scanJobs.orgId, orgId))
    .orderBy(desc(scanJobs.createdAt))
    .limit(8);

  const recentActivity = await db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.orgId, orgId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(10);

  const unreadNotifications = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.orgId, orgId), eq(notifications.read, false)))
    .orderBy(desc(notifications.createdAt))
    .limit(10);

  // Build risk trend series from recent completed scans
  const completedScans = recentScansRaw
    .filter((s) => s.status === 'completed')
    .slice(0, 7)
    .reverse();

  const riskTrends = completedScans.map((s) => {
    let summary: Record<string, number> = {};
    try {
      summary = JSON.parse(s.summaryJson || '{}');
    } catch {
      summary = {};
    }
    return {
      label: s.repoName.split('/')[1] || s.repoName,
      date: (s.completedAt || s.createdAt).toISOString().slice(0, 10),
      critical: Number(summary.critical || 0),
      high: Number(summary.high || 0),
      medium: Number(summary.medium || 0),
      low: Number(summary.low || 0),
      total: Number(summary.totalFindings || 0),
      isDemo: s.isDemo,
    };
  });

  const topPriorityFindings = [...scopedFindings]
    .filter((f) => f.status === 'open' || f.status === 'in_progress')
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 5)
    .map((f) => {
      const repo = scopedRepos.find((r) => r.id === f.repositoryId);
      return {
        ...f,
        repoFullName: repo?.fullName || 'Repository',
      };
    });

  const nextFinding = topPriorityFindings[0] ?? null;

  return {
    organisation: org,
    slaPolicy: parseSlaPolicy(org?.settingsJson),
    scope,
    counts,
    health,
    burndown,
    topTeamsByOpenRisk,
    recentScans: recentScansRaw,
    riskTrends,
    topPriorityFindings,
    nextFinding,
    recentActivity,
    unreadNotifications,
  };
}

export async function connectGitHubInstallationForOrg(params: {
  orgId: number;
  installationId: string;
  userId: number;
  userEmail: string;
}) {
  const ghConfig = getGitHubAppConfig();
  if (!ghConfig.configured) {
    throw new Error('GitHub App credentials are not configured on the server.');
  }

  const info = await listInstallationRepositories(params.installationId);

  const [installation] = await db
    .insert(githubInstallations)
    .values({
      orgId: params.orgId,
      installationId: params.installationId,
      accountLogin: info.accountLogin,
      accountType: info.accountType,
      permissionsJson: JSON.stringify({ contents: 'read', metadata: 'read' }),
      status: 'connected',
      isDemo: false,
      connectedByUserId: params.userId,
    })
    .returning();

  const createdRepos = [];
  for (const r of info.repositories) {
    const [upserted] = await db
      .insert(repositories)
      .values({
        orgId: params.orgId,
        installationId: installation.id,
        name: r.name,
        fullName: r.fullName,
        defaultBranch: r.defaultBranch,
        visibility: r.visibility,
        environment: 'production',
        internetExposed: true,
        businessCriticality: 'high',
        isDemo: false,
        status: 'active',
      })
      .onConflictDoUpdate({
        target: [repositories.orgId, repositories.fullName],
        set: {
          installationId: installation.id,
          defaultBranch: r.defaultBranch,
          visibility: r.visibility,
          status: 'active',
          isDemo: false,
          updatedAt: new Date(),
        },
      })
      .returning();
    createdRepos.push(upserted);
  }

  await logAuditEvent({
    orgId: params.orgId,
    actorUserId: params.userId,
    actorEmail: params.userEmail,
    action: 'github.installation_connected',
    resourceType: 'github_installation',
    resourceId: installation.id,
    details: { accountLogin: info.accountLogin, repoCount: createdRepos.length },
  });

  return { installation, repositories: createdRepos };
}

export async function listRepositoriesWithCounts(orgId: number) {
  const repos = await db
    .select()
    .from(repositories)
    .where(and(eq(repositories.orgId, orgId), eq(repositories.status, 'active')))
    .orderBy(desc(repositories.updatedAt));

  const findings = await db
    .select({
      repositoryId: securityFindings.repositoryId,
      severity: securityFindings.severity,
      status: securityFindings.status,
    })
    .from(securityFindings)
    .where(eq(securityFindings.orgId, orgId));

  return repos.map((r) => {
    const repoFindings = findings.filter((f) => f.repositoryId === r.id && f.status !== 'resolved');
    return {
      ...r,
      openCounts: {
        total: repoFindings.length,
        critical: repoFindings.filter((f) => f.severity === 'critical').length,
        high: repoFindings.filter((f) => f.severity === 'high').length,
        medium: repoFindings.filter((f) => f.severity === 'medium').length,
        low: repoFindings.filter((f) => f.severity === 'low').length,
      },
    };
  });
}

export async function listFindingsFiltered(
  orgId: number,
  filters: {
    search?: string;
    severity?: string;
    status?: string;
    team?: string;
    ownerId?: string;
    overdueOnly?: boolean;
    unassignedOnly?: boolean;
    repositoryId?: number;
    findingType?: string;
    demoFilter?: 'all' | 'real' | 'demo';
    page?: number;
    pageSize?: number;
  }
) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 25));

  const conditions = [eq(securityFindings.orgId, orgId)];

  if (filters.severity && filters.severity !== 'all') {
    conditions.push(eq(securityFindings.severity, filters.severity));
  }
  if (filters.status && filters.status !== 'all') {
    if (filters.status === 'resolved' || filters.status === 'closed') {
      conditions.push(inArray(securityFindings.status, ['fixed', 'verified', 'resolved']));
    } else if (filters.status === 'active') {
      conditions.push(inArray(securityFindings.status, ['open', 'in_progress']));
    } else {
      conditions.push(eq(securityFindings.status, filters.status));
    }
  }
  if (filters.team && filters.team !== 'all') {
    if (filters.team === 'unassigned') {
      conditions.push(eq(securityFindings.team, ''));
    } else {
      conditions.push(ilike(securityFindings.team, filters.team));
    }
  }
  if (filters.ownerId && filters.ownerId !== 'all') {
    if (filters.ownerId === 'unassigned') {
      conditions.push(sql`${securityFindings.assigneeUserId} IS NULL`);
    } else if (/^\d+$/.test(filters.ownerId)) {
      conditions.push(eq(securityFindings.assigneeUserId, Number(filters.ownerId)));
    }
  }
  if (filters.unassignedOnly) {
    conditions.push(sql`${securityFindings.assigneeUserId} IS NULL`);
  }
  if (filters.overdueOnly) {
    const todayStr = new Date().toISOString().slice(0, 10);
    conditions.push(inArray(securityFindings.status, ['open', 'in_progress']));
    conditions.push(sql`${securityFindings.dueDate} IS NOT NULL AND ${securityFindings.dueDate} < ${todayStr}`);
  }
  if (filters.repositoryId) {
    conditions.push(eq(securityFindings.repositoryId, filters.repositoryId));
  }
  if (filters.findingType && filters.findingType !== 'all') {
    conditions.push(eq(securityFindings.findingType, filters.findingType));
  }
  if (filters.demoFilter === 'real') {
    conditions.push(eq(securityFindings.isDemo, false));
  } else if (filters.demoFilter === 'demo') {
    conditions.push(eq(securityFindings.isDemo, true));
  }

  if (filters.search && filters.search.trim()) {
    const term = `%${filters.search.trim()}%`;
    conditions.push(
      or(
        ilike(securityFindings.title, term),
        ilike(securityFindings.findingCode, term),
        ilike(securityFindings.packageOrFile, term),
        ilike(securityFindings.cveId, term),
        ilike(securityFindings.team, term)
      )!
    );
  }

  const whereClause = and(...conditions);

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(securityFindings)
    .where(whereClause);

  const rows = await db
    .select({
      finding: securityFindings,
      repoName: repositories.fullName,
      repoEnv: repositories.environment,
      assigneeEmail: users.email,
      assigneeName: users.displayName,
    })
    .from(securityFindings)
    .innerJoin(repositories, eq(securityFindings.repositoryId, repositories.id))
    .leftJoin(users, eq(securityFindings.assigneeUserId, users.id))
    .where(whereClause)
    .orderBy(desc(securityFindings.priorityScore), desc(securityFindings.lastDetectedAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return {
    total,
    page,
    pageSize,
    items: rows.map((r) => ({
      ...r.finding,
      repoFullName: r.repoName,
      repoEnvironment: r.repoEnv,
      assigneeEmail: r.assigneeEmail,
      assigneeName: r.assigneeName,
    })),
  };
}

export async function getFindingFullDetail(orgId: number, findingId: number) {
  const [row] = await db
    .select({
      finding: securityFindings,
      repo: repositories,
      assigneeEmail: users.email,
      assigneeName: users.displayName,
    })
    .from(securityFindings)
    .innerJoin(repositories, eq(securityFindings.repositoryId, repositories.id))
    .leftJoin(users, eq(securityFindings.assigneeUserId, users.id))
    .where(and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, orgId)))
    .limit(1);

  if (!row) return null;

  const [occurrences, comments, assignments, risks, similar, activityEvents] = await Promise.all([
    db
      .select()
      .from(findingOccurrences)
      .where(and(eq(findingOccurrences.findingId, findingId), eq(findingOccurrences.orgId, orgId)))
      .orderBy(desc(findingOccurrences.detectedAt))
      .limit(15),
    db
      .select()
      .from(findingComments)
      .where(and(eq(findingComments.findingId, findingId), eq(findingComments.orgId, orgId)))
      .orderBy(desc(findingComments.createdAt)),
    db
      .select()
      .from(findingAssignments)
      .where(and(eq(findingAssignments.findingId, findingId), eq(findingAssignments.orgId, orgId)))
      .orderBy(desc(findingAssignments.createdAt)),
    db
      .select()
      .from(acceptedRisks)
      .where(and(eq(acceptedRisks.findingId, findingId), eq(acceptedRisks.orgId, orgId)))
      .orderBy(desc(acceptedRisks.createdAt)),
    row.finding.cveId
      ? db
          .select({
            id: securityFindings.id,
            findingCode: securityFindings.findingCode,
            title: securityFindings.title,
            repoFullName: repositories.fullName,
            severity: securityFindings.severity,
            status: securityFindings.status,
          })
          .from(securityFindings)
          .innerJoin(repositories, eq(securityFindings.repositoryId, repositories.id))
          .where(
            and(
              eq(securityFindings.orgId, orgId),
              eq(securityFindings.cveId, row.finding.cveId)
            )
          )
          .limit(10)
      : Promise.resolve([]),
    db
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.orgId, orgId),
          eq(auditLogs.resourceType, 'security_finding'),
          eq(auditLogs.resourceId, String(findingId))
        )
      )
      .orderBy(desc(auditLogs.createdAt))
      .limit(40),
  ]);

  const ageDays = Math.max(
    0,
    Math.floor((Date.now() - new Date(row.finding.firstDetectedAt).getTime()) / 86_400_000)
  );
  const riskEval = evaluateFindingRisk({
    severity: (row.finding.severity as SeverityLevel) || 'medium',
    exploitAvailable: row.finding.exploitAvailable,
    activelyExploited: row.finding.activelyExploited,
    environment: (row.repo.environment as RepoEnvironment) || 'production',
    internetExposed: row.repo.internetExposed,
    hasFix: Boolean(row.finding.fixedVersion),
    businessCriticality: (row.repo.businessCriticality as BusinessCriticality) || 'high',
    findingType: (row.finding.findingType as 'vulnerability' | 'secret' | 'misconfiguration') || 'vulnerability',
    ageDays,
  });

  const timeline = [
    ...activityEvents.map((ev) => ({
      id: `audit-${ev.id}`,
      kind: 'activity' as const,
      actorEmail: ev.actorEmail,
      summary: ev.action.replace('finding.', '').replace(/_/g, ' '),
      details: ev.detailsJson,
      createdAt: ev.createdAt,
    })),
    ...comments.map((c) => ({
      id: `comment-${c.id}`,
      kind: 'comment' as const,
      actorEmail: c.authorEmail,
      summary: c.body,
      details: '',
      createdAt: c.createdAt,
    })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return {
    ...row.finding,
    ageDays,
    explainableFactors: riskEval.factors,
    repository: row.repo,
    assigneeEmail: row.assigneeEmail,
    assigneeName: row.assigneeName,
    occurrences,
    comments,
    assignments,
    acceptedRisks: risks,
    timeline,
    similarInOrg: similar.filter((s) => s.id !== findingId),
  };
}

export async function recomputeRepoFindingsPriority(orgId: number, repositoryId: number) {
  const [repo] = await db
    .select()
    .from(repositories)
    .where(and(eq(repositories.id, repositoryId), eq(repositories.orgId, orgId)))
    .limit(1);

  if (!repo) return;

  const repoFindings = await db
    .select()
    .from(securityFindings)
    .where(and(eq(securityFindings.orgId, orgId), eq(securityFindings.repositoryId, repositoryId)));

  for (const f of repoFindings) {
    const ageDays = Math.max(
      0,
      Math.floor((Date.now() - new Date(f.firstDetectedAt).getTime()) / 86_400_000)
    );
    const risk = evaluateFindingRisk({
      severity: (f.severity as SeverityLevel) || 'medium',
      exploitAvailable: f.exploitAvailable,
      activelyExploited: f.activelyExploited,
      environment: (repo.environment as RepoEnvironment) || 'production',
      internetExposed: repo.internetExposed,
      hasFix: Boolean(f.fixedVersion),
      businessCriticality: (repo.businessCriticality as BusinessCriticality) || 'high',
      findingType: (f.findingType as 'vulnerability' | 'secret' | 'misconfiguration') || 'vulnerability',
      ageDays,
    });

    await db
      .update(securityFindings)
      .set({
        priorityScore: risk.score,
        priorityBucket: risk.bucket,
        priorityAction: risk.recommendedAction,
        priorityReasonsJson: JSON.stringify(risk.reasons),
        updatedAt: new Date(),
      })
      .where(and(eq(securityFindings.id, f.id), eq(securityFindings.orgId, orgId)));
  }
}

export async function buildAndSaveReport(params: {
  orgId: number;
  title: string;
  reportType: 'executive' | 'compliance' | 'technical';
  includeDemo: boolean;
  userId: number;
  userEmail: string;
}) {
  const overview = await getDashboardOverview(params.orgId, params.includeDemo ? 'all' : 'real');
  const repos = await listRepositoriesWithCounts(params.orgId);
  const filteredRepos = params.includeDemo ? repos : repos.filter((r) => !r.isDemo);

  const snapshot = {
    generatedAt: new Date().toISOString(),
    organisationName: overview.organisation?.name || 'Organisation',
    includesDemo: params.includeDemo,
    realFindingsCount: overview.counts.realFindingsCount,
    demoFindingsCount: overview.counts.demoFindingsCount,
    summaryCounts: overview.counts,
    health: overview.health,
    repositories: filteredRepos.map((r) => ({
      fullName: r.fullName,
      environment: r.environment,
      isDemo: r.isDemo,
      lastScanAt: r.lastScanAt,
      openCounts: r.openCounts,
    })),
    recentScans: overview.recentScans.filter((s) => params.includeDemo || !s.isDemo),
  };

  const [saved] = await db
    .insert(reports)
    .values({
      orgId: params.orgId,
      title: sanitizePlainText(params.title, 160) || 'Security Posture Report',
      reportType: params.reportType,
      includesDemo: params.includeDemo,
      snapshotJson: JSON.stringify(snapshot),
      createdByUserId: params.userId,
    })
    .returning();

  await logAuditEvent({
    orgId: params.orgId,
    actorUserId: params.userId,
    actorEmail: params.userEmail,
    action: 'report.generated',
    resourceType: 'report',
    resourceId: saved.id,
    details: { title: saved.title, includesDemo: params.includeDemo },
  });

  return saved;
}
