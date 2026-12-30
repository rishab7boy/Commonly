import { timingSafeEqual } from 'node:crypto';
import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { scanJobs } from '../../db/schema.ts';
import { triggerRealOrImportedScan } from './securityStore.ts';

/**
 * Constant-time check for the internal scan queue worker secret.
 * Accepts either X-Worker-Secret or Authorization: Bearer <secret>.
 */
export function verifyWorkerSecretHeader(
  providedHeader: string | undefined,
  expectedOverride?: string
): boolean {
  const expected = (expectedOverride ?? process.env.SCAN_WORKER_SECRET ?? '').trim();
  if (!expected || expected.length < 16 || !providedHeader) {
    return false;
  }
  const cleaned = providedHeader.startsWith('Bearer ')
    ? providedHeader.slice('Bearer '.length).trim()
    : providedHeader.trim();
  if (!cleaned) return false;

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(cleaned, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Durable enqueue for GitHub default-branch push rescans.
 * Deduplicates if a webhook scan for the same repo + branch is already queued or running.
 * Never runs the scan inside the webhook HTTP request.
 */
export async function enqueueWebhookPushScan(params: {
  orgId: number;
  repositoryId: number;
  branch: string;
  deliveryId: string;
}): Promise<{ jobId: number; deduplicated: boolean }> {
  const cleanBranch = params.branch.trim() || 'main';

  const [existing] = await db
    .select({ id: scanJobs.id })
    .from(scanJobs)
    .where(
      and(
        eq(scanJobs.orgId, params.orgId),
        eq(scanJobs.repositoryId, params.repositoryId),
        eq(scanJobs.branch, cleanBranch),
        eq(scanJobs.trigger, 'webhook'),
        eq(scanJobs.isDemo, false),
        inArray(scanJobs.status, ['queued', 'running'])
      )
    )
    .limit(1);

  if (existing) {
    return { jobId: existing.id, deduplicated: true };
  }

  const [inserted] = await db
    .insert(scanJobs)
    .values({
      orgId: params.orgId,
      repositoryId: params.repositoryId,
      scanner: 'combined',
      status: 'queued',
      trigger: 'webhook',
      branch: cleanBranch,
      isComplete: false,
      isDemo: false,
      createdByUserId: null,
      summaryJson: JSON.stringify({
        queuedByDeliveryId: params.deliveryId,
        queuedAt: new Date().toISOString(),
      }),
    })
    .returning({ id: scanJobs.id });

  return { jobId: inserted.id, deduplicated: false };
}

/**
 * Marks stale webhook scans stuck in 'running' past maxAgeMinutes as 'failed'.
 * Never closes any finding.
 */
export async function reclaimStaleRunningWebhookJobs(maxAgeMinutes = 15): Promise<number> {
  const cutoff = new Date(Date.now() - maxAgeMinutes * 60_000);
  const rows = await db
    .update(scanJobs)
    .set({
      status: 'failed',
      completedAt: new Date(),
      errorMessage: `Scan exceeded ${maxAgeMinutes}m worker deadline and was marked failed. No findings were closed.`,
    })
    .where(
      and(
        eq(scanJobs.status, 'running'),
        eq(scanJobs.trigger, 'webhook'),
        eq(scanJobs.isDemo, false),
        lt(scanJobs.startedAt, cutoff)
      )
    )
    .returning({ id: scanJobs.id });
  return rows.length;
}

/**
 * Atomically claims the next queued scan job using FOR UPDATE SKIP LOCKED
 * so concurrent Cloud Run instances never execute the same job twice.
 */
export async function claimNextQueuedScanJob(targetJobId?: number) {
  const whereClause =
    targetJobId && Number.isInteger(targetJobId) && targetJobId > 0
      ? sql`id = ${targetJobId} AND status = 'queued' AND is_demo = false`
      : sql`status = 'queued' AND is_demo = false`;

  const result = await db.execute(sql`
    UPDATE scan_jobs
    SET status = 'running',
        started_at = NOW(),
        error_message = NULL
    WHERE id = (
      SELECT id
      FROM scan_jobs
      WHERE ${whereClause}
      ORDER BY created_at ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, org_id, repository_id, branch, trigger, created_by_user_id
  `);

  const row = (result.rows?.[0] ?? null) as {
    id: number;
    org_id: number;
    repository_id: number;
    branch: string | null;
    trigger: string;
    created_by_user_id: number | null;
  } | null;

  return row;
}

export interface QueueBatchResult {
  reclaimed: number;
  claimed: number;
  completed: number;
  failed: number;
  jobIds: number[];
}

/**
 * Drains queued scan jobs inside an active Cloud Run HTTP request
 * (e.g. triggered by Google Cloud Scheduler or Cloud Tasks) so CPU stays allocated
 * for the full scan duration without throttling or losing work after a webhook response.
 */
export async function processQueuedScanBatch(options?: {
  maxJobs?: number;
  targetJobId?: number;
}): Promise<QueueBatchResult> {
  const maxJobs = Math.min(10, Math.max(1, Math.floor(options?.maxJobs ?? 3)));
  const reclaimed = await reclaimStaleRunningWebhookJobs(15);

  let claimed = 0;
  let completed = 0;
  let failed = 0;
  const jobIds: number[] = [];

  for (let i = 0; i < (options?.targetJobId ? 1 : maxJobs); i++) {
    const job = await claimNextQueuedScanJob(options?.targetJobId);
    if (!job) break;

    claimed += 1;
    jobIds.push(job.id);

    try {
      const outcome = await triggerRealOrImportedScan({
        orgId: job.org_id,
        repositoryId: job.repository_id,
        userId: job.created_by_user_id ?? null,
        userEmail: job.trigger === 'webhook' ? 'github-webhook-worker' : 'scan-worker',
        trigger: job.trigger === 'webhook' ? 'webhook' : 'manual',
        existingJobId: job.id,
      });
      if (outcome.status === 'failed') {
        failed += 1;
      } else {
        completed += 1;
      }
    } catch (err) {
      failed += 1;
      const msg = err instanceof Error ? err.message.slice(0, 400) : 'Worker failed to run scan.';
      await db
        .update(scanJobs)
        .set({
          status: 'failed',
          completedAt: new Date(),
          errorMessage: msg,
        })
        .where(and(eq(scanJobs.id, job.id), eq(scanJobs.orgId, job.org_id)));
    }
  }

  return { reclaimed, claimed, completed, failed, jobIds };
}
