import express, { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { db, isTransientDbError, withDbRetry } from '../db/index.ts';
import {
  acceptedRisks,
  auditLogs,
  findingAssignments,
  findingComments,
  findingOccurrences,
  githubInstallations,
  githubOauthStates,
  notifications,
  organisationMemberships,
  organisations,
  reports,
  repositories,
  scanJobs,
  securityFindings,
  users,
  webhookDeliveries,
} from '../db/schema.ts';
import {
  normalizeWorkspaceRole,
  requireAuth,
  requireOrgAdmin,
  requireOrgMembership,
  requireSecurityLeadOrAdmin,
  requireWriteAccess,
  type AuthRequest,
} from '../middleware/auth.ts';
import { registerEnterpriseRoutes } from './enterpriseRoutes.ts';
import { createAiQuotaMiddleware, defaultFairUseLimiter } from '../middleware/rateLimit.ts';
import {
  AiUnavailableError,
  askSecurityAssistant,
  isAiProviderConfigured,
} from '../services/security/aiAssistantService.ts';
import { runCommonlyAgent } from '../services/security/commonlyAgentService.ts';
import {
  evaluateInstallationClaim,
  exchangeGitHubAppCodeForUserToken,
  getGitHubAppConfig,
  getGitHubInstallationToken,
  isDefaultBranchPush,
  listUserAccessibleInstallations,
  listUserInstallationRepositories,
  signOAuthStateToken,
  verifyGitHubWebhookSignature,
  verifySignedOAuthStateToken,
} from '../services/security/githubService.ts';
import { fetchOwnerSuggestionFromGitHub } from '../services/security/ownerSuggestion.ts';
import {
  detectScannerBinaries,
  type RepoScanContext,
} from '../services/security/scannerNormalizer.ts';
import { listGitHubUserRepositories } from '../services/security/liveRepoScanner.ts';
import {
  isValidEmail,
  parseNotificationSettings,
  sendSignInConfirmationEmail,
} from '../services/security/emailService.ts';
import {
  buildAndSaveReport,
  createWorkspaceForUser,
  executeDemoScanForRepo,
  getDashboardOverview,
  getFindingFullDetail,
  listFindingsFiltered,
  listRepositoriesWithCounts,
  listUserMemberships,
  logAuditEvent,
  recomputeRepoFindingsPriority,
  setupDemoWorkspace,
  triggerRealOrImportedScan,
} from '../services/security/securityStore.ts';
import {
  enqueueWebhookPushScan,
  processQueuedScanBatch,
  verifyWorkerSecretHeader,
} from '../services/security/scanQueue.ts';
import { redactSecrets, sanitizePlainText } from '../services/security/secretRedactor.ts';

function parseIntId(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) return raw;
  if (typeof raw === 'string' && /^\d+$/.test(raw)) return Number(raw);
  return null;
}

function getRepositoriesRedirectBase(): string {
  const configured = (process.env.FRONTEND_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return `${configured}/security/repositories`;
  }
  return '/security/repositories';
}

export function createGitHubWebhookRouter(): Router {
  const router = Router();

  // Verified GitHub App OAuth callback — links ONLY after checking signed single-use state,
  // workspace admin role, user access to installation_id, and /user/installations/{id}/repositories.
  router.get('/callback', async (req, res) => {
    const redirectBase = getRepositoriesRedirectBase();
    const redirectWith = (status: string, extra?: Record<string, string>) => {
      const qs = new URLSearchParams({ github: status, ...(extra ?? {}) });
      res.redirect(302, `${redirectBase}?${qs.toString()}`);
    };

    const rawState = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const requestedInstallId =
      typeof req.query.installation_id === 'string' ? req.query.installation_id.trim() : '';

    if (!rawState || !code) {
      redirectWith('verify_required');
      return;
    }

    const parsedState = verifySignedOAuthStateToken(rawState);
    if (!parsedState) {
      redirectWith('verify_required');
      return;
    }

    try {
      // Atomically consume single-use state nonce bound to userId and orgId (must be unexpired & unused)
      const [consumed] = await db
        .update(githubOauthStates)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(githubOauthStates.nonce, parsedState.nonce),
            eq(githubOauthStates.userId, parsedState.userId),
            eq(githubOauthStates.orgId, parsedState.orgId),
            isNull(githubOauthStates.usedAt),
            gt(githubOauthStates.expiresAt, new Date())
          )
        )
        .returning();

      if (!consumed) {
        redirectWith('verify_required');
        return;
      }

      // Verify caller is still an active workspace admin
      const [membership] = await db
        .select({ role: organisationMemberships.role, status: organisationMemberships.status })
        .from(organisationMemberships)
        .where(
          and(
            eq(organisationMemberships.orgId, parsedState.orgId),
            eq(organisationMemberships.userId, parsedState.userId),
            eq(organisationMemberships.status, 'active')
          )
        )
        .limit(1);

      const callerRole = normalizeWorkspaceRole(membership?.role);
      if (!membership || callerRole !== 'admin') {
        redirectWith('forbidden');
        return;
      }

      // Exchange code for short-lived in-memory user-to-server token (never stored or logged)
      const userToken = await exchangeGitHubAppCodeForUserToken(code);
      const accessible = await listUserAccessibleInstallations(userToken);

      const targetInstallId =
        requestedInstallId && /^\d+$/.test(requestedInstallId)
          ? requestedInstallId
          : accessible.length === 1
            ? accessible[0].id
            : '';

      if (!targetInstallId) {
        redirectWith('verify_required');
        return;
      }

      const [existingOwner] = await db
        .select({ id: githubInstallations.id, orgId: githubInstallations.orgId })
        .from(githubInstallations)
        .where(
          and(
            eq(githubInstallations.installationId, targetInstallId),
            eq(githubInstallations.isDemo, false)
          )
        )
        .limit(1);

      const claim = evaluateInstallationClaim({
        callerRole,
        installationId: targetInstallId,
        accessibleInstallationIds: accessible.map((a) => a.id),
        existingOwnerOrgId: existingOwner?.orgId ?? null,
        callerOrgId: parsedState.orgId,
      });
      if (!claim.allowed) {
        redirectWith(
          existingOwner && existingOwner.orgId !== parsedState.orgId ? 'already_claimed' : 'verify_required'
        );
        return;
      }

      const instMeta = accessible.find((a) => a.id === targetInstallId)!;
      // Link ONLY repositories returned by /user/installations/{id}/repositories for this user
      const allowedRepos = await listUserInstallationRepositories(userToken, targetInstallId);

      const [savedInst] = await db
        .insert(githubInstallations)
        .values({
          orgId: parsedState.orgId,
          installationId: targetInstallId,
          accountLogin: instMeta.accountLogin,
          accountType: instMeta.accountType,
          permissionsJson: JSON.stringify(instMeta.permissions || { contents: 'read', metadata: 'read' }),
          status: 'connected',
          isDemo: false,
          connectedByUserId: parsedState.userId,
        })
        .onConflictDoUpdate({
          target: githubInstallations.installationId,
          targetWhere: sql`${githubInstallations.isDemo} = false`,
          set: {
            accountLogin: instMeta.accountLogin,
            accountType: instMeta.accountType,
            permissionsJson: JSON.stringify(instMeta.permissions || { contents: 'read', metadata: 'read' }),
            status: 'connected',
            updatedAt: new Date(),
          },
          setWhere: eq(githubInstallations.orgId, parsedState.orgId),
        })
        .returning();

      if (!savedInst || savedInst.orgId !== parsedState.orgId) {
        redirectWith('already_claimed');
        return;
      }

      for (const r of allowedRepos) {
        await db
          .insert(repositories)
          .values({
            orgId: parsedState.orgId,
            installationId: savedInst.id,
            name: r.name,
            fullName: r.fullName,
            defaultBranch: r.defaultBranch,
            visibility: r.visibility,
            environment: 'production',
            internetExposed: r.visibility === 'public',
            businessCriticality: 'high',
            isDemo: false,
            status: 'active',
          })
          .onConflictDoUpdate({
            target: [repositories.orgId, repositories.fullName],
            set: {
              installationId: savedInst.id,
              defaultBranch: r.defaultBranch,
              visibility: r.visibility,
              status: 'active',
              isDemo: false,
              updatedAt: new Date(),
            },
          });
      }

      await logAuditEvent({
        orgId: parsedState.orgId,
        actorUserId: parsedState.userId,
        actorEmail: 'github-app-oauth',
        action: 'github.installation_connected',
        resourceType: 'github_installation',
        resourceId: savedInst.id,
        details: {
          installationId: targetInstallId,
          accountLogin: instMeta.accountLogin,
          repoCount: allowedRepos.length,
        },
      });

      redirectWith('connected', { count: String(allowedRepos.length) });
    } catch {
      redirectWith('error');
    }
  });

  router.post(
    '/webhook',
    express.raw({ type: 'application/json', limit: '512kb' }),
    async (req, res) => {
      const sig = req.header('x-hub-signature-256');
      if (!Buffer.isBuffer(req.body)) {
        res.status(400).json({ error: 'Raw JSON webhook body is required for signature verification.' });
        return;
      }
      const rawBody = req.body;

      if (!verifyGitHubWebhookSignature(rawBody, sig)) {
        res.status(401).json({ error: 'Invalid or missing GitHub webhook signature.' });
        return;
      }

      const deliveryId = sanitizePlainText(req.header('x-github-delivery'), 100);
      if (!deliveryId) {
        res.status(400).json({ error: 'Missing X-GitHub-Delivery header.' });
        return;
      }

      const event = sanitizePlainText(req.header('x-github-event'), 60);

      // Ignore duplicate deliveries already completely processed
      const [existingDelivery] = await db
        .select({ deliveryId: webhookDeliveries.deliveryId })
        .from(webhookDeliveries)
        .where(eq(webhookDeliveries.deliveryId, deliveryId))
        .limit(1);
      if (existingDelivery) {
        res.json({ received: true, duplicate: true, event });
        return;
      }

      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(rawBody.toString('utf8'));
      } catch {
        res.status(400).json({ error: 'Invalid webhook JSON body.' });
        return;
      }

      // Pull request events are intentionally disabled
      if (event === 'pull_request') {
        await db
          .insert(webhookDeliveries)
          .values({ deliveryId, event })
          .onConflictDoNothing({ target: webhookDeliveries.deliveryId });
        res.json({ received: true, ignored: true, event });
        return;
      }

      try {
        const action = typeof payload.action === 'string' ? payload.action : '';
        const installationObj = payload.installation as { id?: number | string } | undefined;
        const installationId = installationObj?.id ? String(installationObj.id) : null;
        const repoObj = payload.repository as { full_name?: string; default_branch?: string } | undefined;
        const repoFullName = repoObj?.full_name ? sanitizePlainText(repoObj.full_name, 200) : null;

        let queuedCount = 0;
        let deduplicatedCount = 0;

        if (installationId) {
          const matchedInstallations = await db
            .select()
            .from(githubInstallations)
            .where(
              and(
                eq(githubInstallations.installationId, installationId),
                eq(githubInstallations.isDemo, false)
              )
            );

          for (const inst of matchedInstallations) {
            await db
              .update(githubInstallations)
              .set({ webhookVerifiedAt: new Date(), updatedAt: new Date() })
              .where(eq(githubInstallations.id, inst.id));

            if (event === 'installation' && (action === 'deleted' || action === 'suspend')) {
              const nextStatus = action === 'deleted' ? 'disconnected' : 'suspended';
              await db
                .update(githubInstallations)
                .set({ status: nextStatus, updatedAt: new Date() })
                .where(and(eq(githubInstallations.id, inst.id), eq(githubInstallations.orgId, inst.orgId)));
              if (action === 'deleted') {
                await db
                  .update(repositories)
                  .set({ status: 'disconnected', updatedAt: new Date() })
                  .where(and(eq(repositories.installationId, inst.id), eq(repositories.orgId, inst.orgId)));
              }
            } else if (event === 'installation' && action === 'unsuspend') {
              await db
                .update(githubInstallations)
                .set({ status: 'connected', updatedAt: new Date() })
                .where(and(eq(githubInstallations.id, inst.id), eq(githubInstallations.orgId, inst.orgId)));
            } else if (event === 'installation_repositories') {
              const removed = Array.isArray(payload.repositories_removed)
                ? (payload.repositories_removed as Array<{ full_name?: string }>)
                : [];
              for (const r of removed) {
                const fn = sanitizePlainText(r.full_name, 200);
                if (!fn) continue;
                await db
                  .update(repositories)
                  .set({ status: 'disconnected', updatedAt: new Date() })
                  .where(
                    and(
                      eq(repositories.orgId, inst.orgId),
                      eq(repositories.installationId, inst.id),
                      eq(repositories.fullName, fn)
                    )
                  );
              }
              const added = Array.isArray(payload.repositories_added)
                ? (payload.repositories_added as Array<{ name?: string; full_name?: string; private?: boolean }>)
                : [];
              for (const r of added) {
                const fn = sanitizePlainText(r.full_name, 200);
                const nm = sanitizePlainText(r.name || fn.split('/')[1], 100);
                if (!fn || !nm) continue;
                await db
                  .insert(repositories)
                  .values({
                    orgId: inst.orgId,
                    installationId: inst.id,
                    name: nm,
                    fullName: fn,
                    defaultBranch: 'main',
                    visibility: r.private ? 'private' : 'public',
                    environment: 'production',
                    internetExposed: !r.private,
                    businessCriticality: 'high',
                    isDemo: false,
                    status: 'active',
                  })
                  .onConflictDoUpdate({
                    target: [repositories.orgId, repositories.fullName],
                    set: {
                      installationId: inst.id,
                      status: 'active',
                      isDemo: false,
                      updatedAt: new Date(),
                    },
                  });
              }
            } else if (event === 'push' && repoFullName) {
              // Enqueue rescan ONLY on default-branch pushes, with fair-use cooldown.
              // Returns 202 well under GitHub's 10s limit; never runs scan inside/after the webhook response.
              // A webhook NEVER closes a finding directly — the worker runs full verification rules.
              const [repo] = await db
                .select()
                .from(repositories)
                .where(
                  and(
                    eq(repositories.orgId, inst.orgId),
                    eq(repositories.fullName, repoFullName),
                    eq(repositories.status, 'active')
                  )
                )
                .limit(1);

              if (repo) {
                const ref = typeof payload.ref === 'string' ? payload.ref : '';
                const defaultBranch = repoObj?.default_branch || repo.defaultBranch;
                if (isDefaultBranchPush(ref, defaultBranch)) {
                  const quota = await defaultFairUseLimiter.consumeScanQuota({
                    userId: 0,
                    orgId: inst.orgId,
                    repositoryId: repo.id,
                    isDemo: false,
                  });
                  if (quota.allowed) {
                    const enqueued = await enqueueWebhookPushScan({
                      orgId: inst.orgId,
                      repositoryId: repo.id,
                      branch: defaultBranch,
                      deliveryId,
                    });
                    if (enqueued.deduplicated) {
                      deduplicatedCount += 1;
                    } else {
                      queuedCount += 1;
                    }
                  }
                }
              }
            }

            await logAuditEvent({
              orgId: inst.orgId,
              actorEmail: 'github-webhook',
              action: `webhook.${event || 'event'}${action ? `.${action}` : ''}`,
              resourceType: 'github_installation',
              resourceId: inst.id,
              details: { repoFullName, deliveryId, verified: true, queuedCount, deduplicatedCount },
            });
          }
        }

        // Mark delivery processed ONLY AFTER enqueue + audit log are safely recorded
        await db
          .insert(webhookDeliveries)
          .values({ deliveryId, event })
          .onConflictDoNothing({ target: webhookDeliveries.deliveryId });

        res.status(queuedCount > 0 ? 202 : 200).json({
          received: true,
          event,
          deliveryId,
          ...(event === 'push' ? { queued: queuedCount, deduplicated: deduplicatedCount } : {}),
        });
      } catch {
        res.status(500).json({ error: 'Webhook processing failed; GitHub may retry delivery.' });
      }
    }
  );

  return router;
}

/**
 * Internal worker endpoint invoked by Google Cloud Scheduler or Cloud Tasks.
 * Runs queued scans inside a dedicated HTTP request so Cloud Run allocates full CPU
 * and never throttles work after a webhook response.
 */
export function createInternalWorkerRouter(): Router {
  const router = Router();
  router.use(express.json({ limit: '16kb' }));

  router.post('/scans/process-queue', async (req, res) => {
    const expected = (process.env.SCAN_WORKER_SECRET ?? '').trim();
    if (!expected || expected.length < 16) {
      res.status(503).json({
        error: 'SCAN_WORKER_SECRET is not configured (must be at least 16 characters).',
      });
      return;
    }

    const header = req.header('x-worker-secret') || req.header('authorization');
    if (!verifyWorkerSecretHeader(header)) {
      res.status(401).json({ error: 'Invalid or missing worker secret.' });
      return;
    }

    const rawMax = Number.parseInt(String(req.body?.maxJobs ?? '3'), 10);
    const maxJobs = Number.isFinite(rawMax) ? Math.min(10, Math.max(1, rawMax)) : 3;
    const rawTarget = Number.parseInt(String(req.body?.scanJobId ?? ''), 10);
    const targetJobId = Number.isFinite(rawTarget) && rawTarget > 0 ? rawTarget : undefined;

    try {
      const result = await processQueuedScanBatch({ maxJobs, targetJobId });
      res.json({ ok: true, ...result });
    } catch {
      res.status(500).json({ error: 'Scan queue worker encountered an error.' });
    }
  });

  return router;
}

export function createSecurityApiRouter(): Router {
  const router = Router();
  router.use(express.json({ limit: '2mb' }));

  // Username validation & availability check (authenticated, no PII returned)
  const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
  const RESERVED_USERNAMES = new Set([
    'admin', 'root', 'system', 'support', 'commonly', 'api', 'auth', 'profile',
    'settings', 'security', 'onboarding', 'help', 'about', 'terms', 'privacy',
    'contact', 'null', 'undefined', 'me', 'you', 'mod', 'moderator', 'staff',
  ]);
  const ALLOWED_AVATAR_COLORS = new Set([
    '#E11D48', '#1D4ED8', '#0F172A', '#059669', '#D97706', '#7C3AED', '#0891B2', '#BE123C',
  ]);
  const normalizeUsername = (raw: unknown): string =>
    typeof raw === 'string' ? raw.trim().replace(/^@+/, '').toLowerCase() : '';
  const validateUsername = (normalized: string): { valid: boolean; reason?: string } => {
    if (!normalized) return { valid: false, reason: 'Username is required.' };
    if (normalized.length < 3) return { valid: false, reason: 'Use at least 3 characters.' };
    if (normalized.length > 24) return { valid: false, reason: 'Keep it under 25 characters.' };
    if (!USERNAME_REGEX.test(normalized)) {
      return { valid: false, reason: 'Use only lowercase letters, numbers, and underscores (_).' };
    }
    if (RESERVED_USERNAMES.has(normalized)) {
      return { valid: false, reason: 'That username is reserved. Try another one.' };
    }
    return { valid: true };
  };

  router.get('/username-check', requireAuth, async (req: AuthRequest, res) => {
    const normalized = normalizeUsername(req.query.username);
    const check = validateUsername(normalized);
    if (!check.valid) {
      res.json({ valid: false, available: false, normalized, reason: check.reason });
      return;
    }

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, normalized))
      .limit(1);

    const available = !existing || existing.id === req.authContext!.userId;
    res.json({
      valid: true,
      available,
      normalized,
      reason: available ? undefined : 'That username is already taken.',
    });
  });

  // Auth / Current user profile + workspace memberships
  router.get('/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const authCtx = req.authContext!;
      const memberships = await withDbRetry(() => listUserMemberships(authCtx.userId));
      const activeOrg =
        memberships.find((m) => m.orgId === authCtx.activeOrgId) ?? memberships[0] ?? null;

      if (activeOrg && activeOrg.orgId !== authCtx.activeOrgId) {
        await withDbRetry(() =>
          db
            .update(users)
            .set({ activeOrgId: activeOrg.orgId, updatedAt: new Date() })
            .where(eq(users.id, authCtx.userId))
        );
      }

      const [userRow] = await withDbRetry(() =>
        db
          .select()
          .from(users)
          .where(eq(users.id, authCtx.userId))
          .limit(1)
      );

      res.json({
        user: {
          id: authCtx.userId,
          uid: authCtx.uid,
          email: userRow?.email ?? authCtx.email,
          username: userRow?.username ?? null,
          displayName: userRow?.displayName || authCtx.displayName,
          jobTitle: userRow?.jobTitle || 'Engineer',
          bio: userRow?.bio ?? '',
          phoneNumber: userRow?.phoneNumber || authCtx.phoneNumber || '',
          avatarColor: userRow?.avatarColor || '#E11D48',
          profileCompleted: Boolean(userRow?.profileCompleted && userRow?.username),
          signInProvider: authCtx.signInProvider,
          createdAt: userRow?.createdAt ?? null,
          activeOrgId: activeOrg?.orgId ?? null,
        },
        organisations: memberships,
        activeOrganisation: activeOrg,
        capabilities: {
          aiConfigured: isAiProviderConfigured(),
          githubApp: getGitHubAppConfig(),
        },
      });
    } catch (error) {
      console.error('Error loading /api/security/me:', error);
      if (isTransientDbError(error)) {
        res.setHeader('Retry-After', '2');
        res.status(503).json({
          error: 'Workspace database is waking up. Please wait a few seconds and retry.',
          retryable: true,
        });
        return;
      }
      res.status(500).json({ error: 'Signed in, but could not load your workspace profile right now. Please retry.' });
    }
  });

  // Update own profile (including unique username)
  router.patch('/me', requireAuth, async (req: AuthRequest, res) => {
    const userId = req.authContext!.userId;
    const [current] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const updates: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (req.body?.displayName !== undefined) {
      const displayName = sanitizePlainText(req.body.displayName, 120);
      if (!displayName) {
        res.status(400).json({ error: 'Display name cannot be empty.' });
        return;
      }
      updates.displayName = displayName;
    }

    if (req.body?.jobTitle !== undefined) {
      updates.jobTitle = sanitizePlainText(req.body.jobTitle, 80) || 'Member';
    }

    if (req.body?.bio !== undefined) {
      updates.bio = sanitizePlainText(req.body.bio, 280);
    }

    if (req.body?.avatarColor !== undefined) {
      const color = typeof req.body.avatarColor === 'string' ? req.body.avatarColor.trim().toUpperCase() : '';
      if (!ALLOWED_AVATAR_COLORS.has(color)) {
        res.status(400).json({ error: 'Please select a valid avatar color.' });
        return;
      }
      updates.avatarColor = color;
    }

    let finalUsername = current?.username ?? null;
    if (req.body?.username !== undefined) {
      const normalized = normalizeUsername(req.body.username);
      const check = validateUsername(normalized);
      if (!check.valid) {
        res.status(400).json({ error: check.reason || 'Invalid username.' });
        return;
      }

      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, normalized))
        .limit(1);
      if (existing && existing.id !== userId) {
        res.status(409).json({ error: 'That username is already taken. Try another one.' });
        return;
      }

      updates.username = normalized;
      finalUsername = normalized;
    }

    const finalDisplayName = updates.displayName ?? current?.displayName ?? '';
    if (finalUsername && finalDisplayName) {
      updates.profileCompleted = true;
    }

    try {
      const [updated] = await db
        .update(users)
        .set(updates)
        .where(eq(users.id, userId))
        .returning();

      res.json({
        user: {
          id: updated.id,
          uid: updated.uid,
          email: updated.email,
          username: updated.username ?? null,
          displayName: updated.displayName,
          jobTitle: updated.jobTitle,
          bio: updated.bio,
          phoneNumber: updated.phoneNumber,
          avatarColor: updated.avatarColor,
          profileCompleted: Boolean(updated.profileCompleted && updated.username),
          signInProvider: req.authContext!.signInProvider,
          createdAt: updated.createdAt,
          activeOrgId: updated.activeOrgId ?? null,
        },
      });
    } catch (err: unknown) {
      const pgCode =
        err && typeof err === 'object'
          ? (err as { code?: string; cause?: { code?: string } }).code ??
            (err as { cause?: { code?: string } }).cause?.code
          : undefined;
      if (pgCode === '23505') {
        res.status(409).json({ error: 'That username is already taken. Try another one.' });
        return;
      }
      console.error('Failed to update user profile:', err);
      res.status(500).json({ error: 'Could not save profile right now. Please try again.' });
    }
  });

  // Create company workspace during onboarding (or additional workspace)
  router.post('/onboarding', requireAuth, async (req: AuthRequest, res) => {
    try {
      const companyName = sanitizePlainText(req.body?.companyName, 120);
      const industry = sanitizePlainText(req.body?.industry, 80) || 'SaaS / Software';
      const sizeBand = sanitizePlainText(req.body?.sizeBand, 40) || '11-50';
      const seedDemo = Boolean(req.body?.seedDemo);

      const org = await createWorkspaceForUser({
        userId: req.authContext!.userId,
        userEmail: req.authContext!.email,
        companyName,
        industry,
        sizeBand,
        seedDemo,
      });

      res.status(201).json({ organisation: org });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create workspace.' });
    }
  });

  // Switch active company workspace
  router.post('/orgs/switch', requireAuth, async (req: AuthRequest, res) => {
    const targetOrgId = parseIntId(req.body?.orgId);
    if (!targetOrgId) {
      res.status(400).json({ error: 'Valid organisation ID is required.' });
      return;
    }

    const memberships = await listUserMemberships(req.authContext!.userId);
    if (!memberships.some((m) => m.orgId === targetOrgId)) {
      res.status(403).json({ error: 'Forbidden: You are not a member of that workspace.' });
      return;
    }

    await db
      .update(users)
      .set({ activeOrgId: targetOrgId, updatedAt: new Date() })
      .where(eq(users.id, req.authContext!.userId));

    res.json({ activeOrgId: targetOrgId });
  });

  // Dashboard Overview
  router.get('/dashboard', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const scopeRaw = String(req.query.scope || 'all');
    const scope: 'all' | 'real' | 'demo' =
      scopeRaw === 'real' || scopeRaw === 'demo' ? scopeRaw : 'all';

    const [overview, scanners] = await Promise.all([
      getDashboardOverview(req.orgContext!.orgId, scope),
      detectScannerBinaries(),
    ]);

    res.json({
      ...overview,
      scanners,
      githubApp: getGitHubAppConfig(),
      aiConfigured: isAiProviderConfigured(),
    });
  });

  // Server-side dedupe map so refreshes never spam sign-in confirmation emails
  const recentSignInConfirmations = new Map<string, number>();

  // Send sign-in confirmation email + log in-app notification for the authenticated user
  router.post('/auth/signin-confirm', requireAuth, async (req: AuthRequest, res) => {
    const authCtx = req.authContext!;
    const email = authCtx.email?.trim().toLowerCase();
    if (!email || !isValidEmail(email)) {
      res.json({
        ok: true,
        emailSent: false,
        status: 'no_email',
        message: 'No email address is attached to this sign-in method.',
      });
      return;
    }

    const now = Date.now();
    const lastSent = recentSignInConfirmations.get(authCtx.uid) ?? 0;
    if (now - lastSent < 5 * 60_000) {
      res.json({
        ok: true,
        emailSent: false,
        status: 'deduped',
        message: 'Sign-in confirmation already processed for this recent session.',
      });
      return;
    }
    recentSignInConfirmations.set(authCtx.uid, now);
    if (recentSignInConfirmations.size > 5000) recentSignInConfirmations.clear();

    const providerLabels: Record<string, string> = {
      'google.com': 'Google',
      'github.com': 'GitHub',
      'microsoft.com': 'Microsoft',
      'apple.com': 'Apple',
      password: 'Email & Password',
      emailLink: 'Email Magic Link',
      phone: 'Phone SMS',
    };
    const providerLabel = providerLabels[authCtx.signInProvider] || authCtx.signInProvider || 'Account Sign-In';
    const signedInAt = new Date().toISOString().replace('T', ' ').slice(0, 19);

    let workspaceName: string | undefined;
    let shouldSendEmail = true;
    const orgId = authCtx.activeOrgId;
    if (orgId) {
      const [org] = await db
        .select({ name: organisations.name, settingsJson: organisations.settingsJson })
        .from(organisations)
        .where(eq(organisations.id, orgId))
        .limit(1);
      if (org) {
        workspaceName = org.name;
        const notifSettings = parseNotificationSettings(org.settingsJson);
        shouldSendEmail = notifSettings.emailEnabled && notifSettings.signInEmails;
      }
    }

    const emailResult = shouldSendEmail
      ? await sendSignInConfirmationEmail({
          to: email,
          displayName: authCtx.displayName,
          providerLabel,
          signedInAt,
          workspaceName,
        })
      : {
          delivered: false,
          provider: 'none' as const,
          status: 'not_configured' as const,
          message: 'Sign-in confirmation emails are turned off in workspace Settings.',
        };

    if (orgId) {
      const notice = emailResult.delivered
        ? `Confirmation email sent to ${email}.`
        : emailResult.status === 'not_configured'
          ? 'In-app login recorded. Configure RESEND_API_KEY or SMTP to send confirmation emails.'
          : `In-app login recorded. Email delivery failed: ${emailResult.message}`;

      await db.insert(notifications).values({
        orgId,
        userId: authCtx.userId,
        title: `New sign-in via ${providerLabel}`,
        body: `${email} signed in at ${signedInAt} UTC. ${notice}`,
        severity: 'info',
      });
    }

    res.json({
      ok: true,
      emailSent: emailResult.delivered,
      status: emailResult.status,
      provider: emailResult.provider,
      message: emailResult.message,
    });
  });

  // Mark notifications read (available to all active workspace members including viewers)
  router.post('/notifications/read-all', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.orgId, req.orgContext!.orgId));
    res.json({ ok: true });
  });

  // Repositories list
  router.get('/repositories', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const repos = await listRepositoriesWithCounts(req.orgContext!.orgId);
    res.json({
      repositories: repos,
      githubApp: getGitHubAppConfig(),
    });
  });

  // Single repository detail
  router.get('/repositories/:id', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const repoId = parseIntId(req.params.id);
    if (!repoId) {
      res.status(400).json({ error: 'Invalid repository ID.' });
      return;
    }

    const [repo] = await db
      .select()
      .from(repositories)
      .where(and(eq(repositories.id, repoId), eq(repositories.orgId, req.orgContext!.orgId)))
      .limit(1);

    if (!repo) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }

    const [findings, scans] = await Promise.all([
      listFindingsFiltered(req.orgContext!.orgId, { repositoryId: repo.id, pageSize: 100 }),
      db
        .select()
        .from(scanJobs)
        .where(and(eq(scanJobs.orgId, req.orgContext!.orgId), eq(scanJobs.repositoryId, repo.id)))
        .orderBy(desc(scanJobs.createdAt))
        .limit(20),
    ]);

    res.json({
      repository: repo,
      findings: findings.items,
      scans,
    });
  });

  // Update repository business/exposure metadata & recalculate priority scores
  router.patch('/repositories/:id', requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req: AuthRequest, res) => {
    const repoId = parseIntId(req.params.id);
    if (!repoId) {
      res.status(400).json({ error: 'Invalid repository ID.' });
      return;
    }

    const env = ['production', 'staging', 'internal'].includes(String(req.body?.environment))
      ? String(req.body.environment)
      : undefined;
    const criticality = ['critical', 'high', 'medium', 'low'].includes(String(req.body?.businessCriticality))
      ? String(req.body.businessCriticality)
      : undefined;
    const internetExposed =
      typeof req.body?.internetExposed === 'boolean' ? req.body.internetExposed : undefined;

    const [updated] = await db
      .update(repositories)
      .set({
        ...(env ? { environment: env } : {}),
        ...(criticality ? { businessCriticality: criticality } : {}),
        ...(internetExposed !== undefined ? { internetExposed } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(repositories.id, repoId), eq(repositories.orgId, req.orgContext!.orgId)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }

    await recomputeRepoFindingsPriority(req.orgContext!.orgId, repoId);
    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'repository.updated',
      resourceType: 'repository',
      resourceId: repoId,
      details: { environment: updated.environment, businessCriticality: updated.businessCriticality, internetExposed: updated.internetExposed },
    });

    res.json({ repository: updated });
  });

  // Connect a public GitHub repository URL or custom repo record cleanly (without pretending GitHub OAuth)
  router.post('/repositories/connect-public', requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req: AuthRequest, res) => {
    const fullName = sanitizePlainText(req.body?.fullName, 160).replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '');
    const [ownerPart, repoPart] = fullName.split('/');
    if (
      !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName) ||
      !ownerPart ||
      !repoPart ||
      ownerPart === '.' ||
      ownerPart === '..' ||
      repoPart === '.' ||
      repoPart === '..'
    ) {
      res.status(400).json({ error: 'Please provide a valid owner/repository name (e.g. vercel/next.js).' });
      return;
    }

    const name = fullName.split('/')[1];
    const defaultBranch = sanitizePlainText(req.body?.defaultBranch, 60) || 'main';
    const environment = ['production', 'staging', 'internal'].includes(String(req.body?.environment))
      ? String(req.body.environment)
      : 'production';
    const criticality = ['critical', 'high', 'medium', 'low'].includes(String(req.body?.businessCriticality))
      ? String(req.body.businessCriticality)
      : 'high';
    const internetExposed = req.body?.internetExposed !== false;
    const visibility = req.body?.visibility === 'private' ? 'private' : 'public';

    const [repo] = await db
      .insert(repositories)
      .values({
        orgId: req.orgContext!.orgId,
        name,
        fullName,
        defaultBranch,
        visibility,
        environment,
        businessCriticality: criticality,
        internetExposed,
        isDemo: false,
        status: 'active',
      })
      .onConflictDoUpdate({
        target: [repositories.orgId, repositories.fullName],
        set: {
          defaultBranch,
          visibility,
          environment,
          businessCriticality: criticality,
          internetExposed,
          status: 'active',
          isDemo: false,
          updatedAt: new Date(),
        },
      })
      .returning();

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: visibility === 'private' ? 'repository.connected_github' : 'repository.connected_public',
      resourceType: 'repository',
      resourceId: repo.id,
      details: { fullName, visibility },
    });

    res.status(201).json({ repository: repo });
  });

  // List signed-in user's real GitHub repos (public via numeric GitHub UID, or public+private via ephemeral OAuth token)
  router.post('/github/my-repos', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const rawToken = typeof req.body?.githubToken === 'string' ? req.body.githubToken.trim() : '';
    const githubToken = rawToken ? rawToken.slice(0, 200) : undefined;
    const rawUserId = typeof req.body?.githubUserId === 'string' ? req.body.githubUserId.trim() : '';
    const githubUserId = /^\d{1,20}$/.test(rawUserId) ? rawUserId : undefined;

    try {
      const result = await listGitHubUserRepositories({ githubToken, githubUserId });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not load GitHub repositories.',
      });
    }
  });

  // Disconnect repository (revocable access)
  router.delete('/repositories/:id', requireAuth, requireOrgMembership, requireOrgAdmin, async (req: AuthRequest, res) => {
    const repoId = parseIntId(req.params.id);
    if (!repoId) {
      res.status(400).json({ error: 'Invalid repository ID.' });
      return;
    }

    const [updated] = await db
      .update(repositories)
      .set({ status: 'disconnected', updatedAt: new Date() })
      .where(and(eq(repositories.id, repoId), eq(repositories.orgId, req.orgContext!.orgId)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'repository.disconnected',
      resourceType: 'repository',
      resourceId: repoId,
      details: { fullName: updated.fullName },
    });

    res.json({ ok: true });
  });

  // Trigger manual scan (Real Trivy+OSV OR Uploaded Trivy/OSV JSON OR Explicit Demonstration Scan)
  router.post('/repositories/:id/scan', requireAuth, requireOrgMembership, requireWriteAccess, async (req: AuthRequest, res) => {
    const repoId = parseIntId(req.params.id);
    if (!repoId) {
      res.status(400).json({ error: 'Invalid repository ID.' });
      return;
    }

    const mode = String(req.body?.mode || 'real');
    const scanQuota = await defaultFairUseLimiter.consumeScanQuota({
      userId: req.authContext!.userId,
      orgId: req.orgContext!.orgId,
      repositoryId: repoId,
      isDemo: mode === 'demo',
    });
    if (!scanQuota.allowed) {
      res.setHeader('Retry-After', String(scanQuota.retryAfterSeconds));
      res.status(429).json({
        error: scanQuota.reason || 'Scan rate limit reached. Please retry shortly.',
        limitScope: scanQuota.scope,
      });
      return;
    }

    if (mode === 'demo') {
      const job = await executeDemoScanForRepo({
        orgId: req.orgContext!.orgId,
        repositoryId: repoId,
        userId: req.authContext!.userId,
        userEmail: req.authContext!.email,
      });
      res.json({ scanJob: job });
      return;
    }

    // Caller-supplied githubToken is intentionally ignored; scans use server-side
    // short-lived GitHub App installation tokens verified against the caller's organisation.
    const job = await triggerRealOrImportedScan({
      orgId: req.orgContext!.orgId,
      repositoryId: repoId,
      userId: req.authContext!.userId,
      userEmail: req.authContext!.email,
      trigger: 'manual',
      trivyJson: req.body?.trivyJson,
      osvJson: req.body?.osvJson,
    });

    res.json({ scanJob: job });
  });

  // GitHub Integration & Demo Setup endpoints
  router.get('/integrations/github', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const [installations, scanners] = await Promise.all([
      db
        .select()
        .from(githubInstallations)
        .where(eq(githubInstallations.orgId, req.orgContext!.orgId))
        .orderBy(desc(githubInstallations.createdAt)),
      detectScannerBinaries(),
    ]);

    res.json({
      githubApp: getGitHubAppConfig(),
      scanners: {
        ...scanners,
        liveScannerAvailable: true,
      },
      installations,
    });
  });

  // Generate signed, expiring, single-use state URL to begin verified GitHub App install (admin only)
  router.get('/integrations/github/install-url', requireAuth, requireOrgMembership, requireOrgAdmin, async (req: AuthRequest, res) => {
    const cfg = getGitHubAppConfig();
    if (!cfg.oauthConfigured || !cfg.appSlug) {
      res.status(400).json({
        configured: false,
        error: 'GitHub App is not configured on the server yet. Set GITHUB_APP_ID, GITHUB_APP_SLUG, GITHUB_APP_PRIVATE_KEY, GITHUB_WEBHOOK_SECRET, GITHUB_APP_CLIENT_ID, and GITHUB_APP_CLIENT_SECRET.',
      });
      return;
    }

    const nonce = randomBytes(24).toString('hex');
    const expSec = Math.floor(Date.now() / 1000) + 15 * 60;
    const expiresAt = new Date(expSec * 1000);

    await db.insert(githubOauthStates).values({
      nonce,
      userId: req.authContext!.userId,
      orgId: req.orgContext!.orgId,
      expiresAt,
    });

    const state = signOAuthStateToken({
      nonce,
      userId: req.authContext!.userId,
      orgId: req.orgContext!.orgId,
      exp: expSec,
    });

    res.json({
      configured: true,
      installUrl: `https://github.com/apps/${encodeURIComponent(cfg.appSlug)}/installations/new?state=${encodeURIComponent(state)}`,
      expiresAt: expiresAt.toISOString(),
    });
  });

  // Never trust an arbitrary installation_id from the URL/body
  router.post('/integrations/github/connect', requireAuth, requireOrgMembership, requireOrgAdmin, async (_req: AuthRequest, res) => {
    res.status(400).json({
      error: 'Direct installation ID linking is disabled for security. Use the verified GitHub App install flow (/api/security/integrations/github/install-url).',
    });
  });

  router.post('/integrations/github/disconnect/:id', requireAuth, requireOrgMembership, requireOrgAdmin, async (req: AuthRequest, res) => {
    const instId = parseIntId(req.params.id);
    if (!instId) {
      res.status(400).json({ error: 'Invalid installation ID.' });
      return;
    }

    const [inst] = await db
      .update(githubInstallations)
      .set({ status: 'disconnected', updatedAt: new Date() })
      .where(and(eq(githubInstallations.id, instId), eq(githubInstallations.orgId, req.orgContext!.orgId)))
      .returning();

    if (!inst) {
      res.status(404).json({ error: 'GitHub installation not found.' });
      return;
    }

    await db
      .update(repositories)
      .set({ status: 'disconnected', updatedAt: new Date() })
      .where(and(eq(repositories.installationId, instId), eq(repositories.orgId, req.orgContext!.orgId)));

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'github.installation_disconnected',
      resourceType: 'github_installation',
      resourceId: instId,
      details: { accountLogin: inst.accountLogin },
    });

    res.json({ ok: true });
  });

  router.post('/integrations/demo/seed', requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req: AuthRequest, res) => {
    const result = await setupDemoWorkspace(
      req.orgContext!.orgId,
      req.authContext!.userId,
      req.authContext!.email
    );
    res.json({ ok: true, ...result });
  });

  // Scans history
  router.get('/scans', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const rows = await db
      .select({
        scan: scanJobs,
        repoName: repositories.fullName,
      })
      .from(scanJobs)
      .innerJoin(repositories, eq(scanJobs.repositoryId, repositories.id))
      .where(eq(scanJobs.orgId, req.orgContext!.orgId))
      .orderBy(desc(scanJobs.createdAt))
      .limit(50);

    res.json({
      scans: rows.map((r) => ({
        ...r.scan,
        repoFullName: r.repoName,
      })),
    });
  });

  // Findings list & filters
  router.get('/findings', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const demoFilterRaw = String(req.query.demo || 'all');
    const demoFilter: 'all' | 'real' | 'demo' =
      demoFilterRaw === 'real' || demoFilterRaw === 'demo' ? demoFilterRaw : 'all';

    const result = await listFindingsFiltered(req.orgContext!.orgId, {
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      severity: typeof req.query.severity === 'string' ? req.query.severity : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      team: typeof req.query.team === 'string' ? req.query.team : undefined,
      ownerId: typeof req.query.ownerId === 'string' ? req.query.ownerId : undefined,
      overdueOnly: req.query.overdue === 'true',
      unassignedOnly: req.query.unassigned === 'true',
      repositoryId: parseIntId(req.query.repositoryId) ?? undefined,
      findingType: typeof req.query.type === 'string' ? req.query.type : undefined,
      demoFilter,
      page: parseIntId(req.query.page) ?? 1,
      pageSize: parseIntId(req.query.pageSize) ?? 25,
    });

    res.json(result);
  });

  // Finding detail
  router.get('/findings/:id', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const findingId = parseIntId(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: 'Invalid finding ID.' });
      return;
    }

    const detail = await getFindingFullDetail(req.orgContext!.orgId, findingId);
    if (!detail) {
      res.status(404).json({ error: 'Security finding not found.' });
      return;
    }

    res.json({ finding: detail });
  });

  // Suggest an owner from CODEOWNERS then recent git history (active workspace members only)
  router.get('/findings/:id/owner-suggestion', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const findingId = parseIntId(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: 'Invalid finding ID.' });
      return;
    }

    const orgId = req.orgContext!.orgId;
    const [row] = await db
      .select({
        finding: securityFindings,
        repo: repositories,
      })
      .from(securityFindings)
      .innerJoin(repositories, eq(securityFindings.repositoryId, repositories.id))
      .where(and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, orgId)))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Security finding not found.' });
      return;
    }

    const members = await db
      .select({
        userId: users.id,
        email: users.email,
        displayName: users.displayName,
        username: users.username,
      })
      .from(organisationMemberships)
      .innerJoin(users, eq(organisationMemberships.userId, users.id))
      .where(
        and(
          eq(organisationMemberships.orgId, orgId),
          eq(organisationMemberships.status, 'active')
        )
      );

    if (row.finding.isDemo) {
      res.json({
        suggestion: {
          suggestedMember: null,
          source: 'none',
          reason: 'Owner suggestion from CODEOWNERS and git history is skipped for sample demo findings.',
        },
      });
      return;
    }

    const [latestOcc] = await db
      .select({ filePath: findingOccurrences.filePath })
      .from(findingOccurrences)
      .where(and(eq(findingOccurrences.findingId, findingId), eq(findingOccurrences.orgId, orgId)))
      .orderBy(desc(findingOccurrences.detectedAt))
      .limit(1);

    let installationToken: string | undefined;
    const ghCfg = getGitHubAppConfig();
    if (row.repo.installationId && ghCfg.configured) {
      const [inst] = await db
        .select()
        .from(githubInstallations)
        .where(
          and(
            eq(githubInstallations.id, row.repo.installationId),
            eq(githubInstallations.orgId, orgId),
            eq(githubInstallations.isDemo, false),
            eq(githubInstallations.status, 'connected')
          )
        )
        .limit(1);
      if (inst) {
        try {
          const { token } = await getGitHubInstallationToken(inst.installationId);
          installationToken = token;
        } catch {
          installationToken = undefined;
        }
      }
    }

    const suggestion = await fetchOwnerSuggestionFromGitHub({
      repoFullName: row.repo.fullName,
      branch: row.finding.branch || row.repo.defaultBranch || 'main',
      filePath: latestOcc?.filePath || row.finding.packageOrFile,
      workspaceMembers: members,
      installationToken,
    });

    res.json({ suggestion });
  });

  // Assign finding owner + team + set due date
  router.patch('/findings/:id/assign', requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req: AuthRequest, res) => {
    const findingId = parseIntId(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: 'Invalid finding ID.' });
      return;
    }

    const assigneeUserId = req.body?.assigneeUserId ? parseIntId(req.body.assigneeUserId) : null;
    const team = req.body?.team !== undefined ? sanitizePlainText(req.body.team, 60) : undefined;
    const dueDate = req.body?.dueDate !== undefined ? (sanitizePlainText(req.body.dueDate, 20) || null) : undefined;
    const note = sanitizePlainText(req.body?.note, 400);

    if (assigneeUserId) {
      const [member] = await db
        .select()
        .from(organisationMemberships)
        .where(
          and(
            eq(organisationMemberships.orgId, req.orgContext!.orgId),
            eq(organisationMemberships.userId, assigneeUserId),
            eq(organisationMemberships.status, 'active')
          )
        )
        .limit(1);

      if (!member) {
        res.status(400).json({ error: 'Assignee must be an active member of this organisation.' });
        return;
      }
    }

    const [updated] = await db
      .update(securityFindings)
      .set({
        assigneeUserId,
        ...(team !== undefined ? { team } : {}),
        ...(dueDate !== undefined ? { dueDate } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, req.orgContext!.orgId)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Finding not found.' });
      return;
    }

    if (assigneeUserId) {
      await db.insert(findingAssignments).values({
        orgId: req.orgContext!.orgId,
        findingId,
        assigneeUserId,
        assignedByUserId: req.authContext!.userId,
        dueDate: dueDate ?? updated.dueDate,
        note,
      });
    }

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'finding.assigned',
      resourceType: 'security_finding',
      resourceId: findingId,
      details: { assigneeUserId, team: updated.team, dueDate: updated.dueDate },
    });

    res.json({ finding: updated });
  });

  // Update finding status (Open -> In progress -> Fixed -> Verified; Accepted risk uses /accept-risk)
  router.patch('/findings/:id/status', requireAuth, requireOrgMembership, requireWriteAccess, async (req: AuthRequest, res) => {
    const findingId = parseIntId(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: 'Invalid finding ID.' });
      return;
    }

    const status = String(req.body?.status || '');
    if (status === 'accepted_risk') {
      res.status(400).json({
        error: 'Accepted risk requires documented reason, approver, and expiry date. Use the Accept Risk workflow.',
      });
      return;
    }
    if (!['open', 'in_progress', 'fixed', 'verified', 'resolved'].includes(status)) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }
    if (status === 'verified' && !['admin', 'security_lead'].includes(req.orgContext!.role)) {
      res.status(403).json({
        error: 'Only a Security Lead or Admin can mark a risk as Verified.',
      });
      return;
    }

    const now = new Date();
    const normalizedStatus = status === 'resolved' ? 'fixed' : status;
    const isClosed = normalizedStatus === 'fixed' || normalizedStatus === 'verified';

    const [updated] = await db
      .update(securityFindings)
      .set({
        status: normalizedStatus,
        fixedAt: normalizedStatus === 'fixed' || normalizedStatus === 'verified' ? now : null,
        verifiedAt: normalizedStatus === 'verified' ? now : null,
        resolvedAt: isClosed ? now : null,
        updatedAt: now,
      })
      .where(and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, req.orgContext!.orgId)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Finding not found.' });
      return;
    }

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'finding.status_changed',
      resourceType: 'security_finding',
      resourceId: findingId,
      details: { status: normalizedStatus },
    });

    res.json({ finding: updated });
  });

  // Accept risk with documented reason, approver, and mandatory expiry date
  router.post('/findings/:id/accept-risk', requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req: AuthRequest, res) => {
    const findingId = parseIntId(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: 'Invalid finding ID.' });
      return;
    }

    const reason = sanitizePlainText(req.body?.reason, 800);
    const expiresAt = sanitizePlainText(req.body?.expiresAt, 20);
    if (!reason || reason.length < 10) {
      res.status(400).json({ error: 'Please document a business justification (at least 10 characters).' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
      res.status(400).json({ error: 'An expiry date (YYYY-MM-DD) is required to accept a risk.' });
      return;
    }

    const [finding] = await db
      .select()
      .from(securityFindings)
      .where(and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, req.orgContext!.orgId)))
      .limit(1);

    if (!finding) {
      res.status(404).json({ error: 'Finding not found.' });
      return;
    }

    const [record] = await db
      .insert(acceptedRisks)
      .values({
        orgId: req.orgContext!.orgId,
        findingId,
        reason,
        approvedByUserId: req.authContext!.userId,
        approvedByEmail: req.authContext!.email,
        expiresAt,
      })
      .returning();

    const [updated] = await db
      .update(securityFindings)
      .set({ status: 'accepted_risk', updatedAt: new Date() })
      .where(and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, req.orgContext!.orgId)))
      .returning();

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'finding.risk_accepted',
      resourceType: 'security_finding',
      resourceId: findingId,
      details: { reason: redactSecrets(reason, 180), expiresAt, approver: req.authContext!.email },
    });

    res.status(201).json({ acceptedRisk: record, finding: updated });
  });

  // Confirm leaked secret rotation (admin or security_lead only, always audit-logged)
  router.post('/findings/:id/confirm-rotation', requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req: AuthRequest, res) => {
    const findingId = parseIntId(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: 'Invalid finding ID.' });
      return;
    }

    const note = redactSecrets(sanitizePlainText(req.body?.note, 400));

    const [finding] = await db
      .select()
      .from(securityFindings)
      .where(and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, req.orgContext!.orgId)))
      .limit(1);

    if (!finding) {
      res.status(404).json({ error: 'Finding not found.' });
      return;
    }
    if (finding.findingType !== 'secret') {
      res.status(400).json({ error: 'Rotation confirmation only applies to secret findings.' });
      return;
    }

    const now = new Date();
    const [updated] = await db
      .update(securityFindings)
      .set({
        rotationConfirmedAt: now,
        rotationConfirmedByUserId: req.authContext!.userId,
        updatedAt: now,
      })
      .where(and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, req.orgContext!.orgId)))
      .returning();

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'finding.secret_rotation_confirmed',
      resourceType: 'security_finding',
      resourceId: findingId,
      details: {
        findingCode: finding.findingCode,
        packageOrFile: finding.packageOrFile,
        confirmedByEmail: req.authContext!.email,
        role: req.orgContext!.role,
        ...(note ? { note } : {}),
      },
    });

    res.json({ finding: updated });
  });

  // Add comment to finding
  router.post('/findings/:id/comments', requireAuth, requireOrgMembership, requireWriteAccess, async (req: AuthRequest, res) => {
    const findingId = parseIntId(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: 'Invalid finding ID.' });
      return;
    }

    const body = redactSecrets(sanitizePlainText(req.body?.body, 1500));
    if (!body) {
      res.status(400).json({ error: 'Comment text cannot be empty.' });
      return;
    }

    const [finding] = await db
      .select({ id: securityFindings.id })
      .from(securityFindings)
      .where(and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, req.orgContext!.orgId)))
      .limit(1);

    if (!finding) {
      res.status(404).json({ error: 'Finding not found.' });
      return;
    }

    const [comment] = await db
      .insert(findingComments)
      .values({
        orgId: req.orgContext!.orgId,
        findingId,
        authorUserId: req.authContext!.userId,
        authorEmail: req.authContext!.email,
        body,
      })
      .returning();

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'finding.comment_added',
      resourceType: 'security_finding',
      resourceId: findingId,
    });

    res.status(201).json({ comment });
  });

  // AI Security Assistant
  router.post('/assistant', requireAuth, requireOrgMembership, createAiQuotaMiddleware(), async (req: AuthRequest, res) => {
    const question = sanitizePlainText(req.body?.question, 1200);
    const findingId = parseIntId(req.body?.findingId);
    if (!question || question.length < 3) {
      res.status(400).json({ error: 'Please enter a clear security question (at least 3 characters).' });
      return;
    }

    const orgId = req.orgContext!.orgId;
    const overview = await getDashboardOverview(orgId, 'all');
    const findingDetail = findingId ? await getFindingFullDetail(orgId, findingId) : null;

    if (findingId && !findingDetail) {
      res.status(404).json({ error: 'Selected finding was not found in your organisation.' });
      return;
    }

    const relatedList = await listFindingsFiltered(orgId, { page: 1, pageSize: 12 });

    try {
      const answer = await askSecurityAssistant({
        question,
        primaryFinding: findingDetail
          ? {
              findingCode: findingDetail.findingCode,
              title: findingDetail.title,
              severity: findingDetail.severity,
              findingType: findingDetail.findingType,
              sourceScanner: findingDetail.sourceScanner,
              repositoryName: findingDetail.repository.fullName,
              environment: findingDetail.repository.environment,
              cveId: findingDetail.cveId,
              advisoryUrl: findingDetail.advisoryUrl,
              packageOrFile: findingDetail.packageOrFile,
              installedVersion: findingDetail.installedVersion,
              fixedVersion: findingDetail.fixedVersion,
              description: findingDetail.description,
              redactedEvidence: findingDetail.redactedEvidence,
              remediation: findingDetail.remediation,
              status: findingDetail.status,
              priorityBucket: findingDetail.priorityBucket,
              priorityAction: findingDetail.priorityAction,
              lastDetectedAt: findingDetail.lastDetectedAt.toISOString(),
              isDemo: findingDetail.isDemo,
            }
          : null,
        relatedFindings: relatedList.items.map((f) => ({
          findingCode: f.findingCode,
          repositoryName: f.repoFullName,
          title: f.title,
          severity: f.severity,
          packageOrFile: f.packageOrFile,
        })),
        orgSummary: {
          totalActiveFindings: overview.counts.unresolvedCount,
          criticalCount: overview.counts.critical,
          highCount: overview.counts.high,
          repositoryCount: overview.counts.connectedRepos,
        },
      });

      await logAuditEvent({
        orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'assistant.queried',
        resourceType: findingDetail ? 'security_finding' : 'organisation',
        resourceId: findingDetail ? findingDetail.id : orgId,
      });

      res.json({
        response: answer,
        groundedOnFinding: findingDetail
          ? {
              id: findingDetail.id,
              findingCode: findingDetail.findingCode,
              title: findingDetail.title,
              isDemo: findingDetail.isDemo,
            }
          : null,
      });
    } catch (err) {
      if (err instanceof AiUnavailableError) {
        res.status(503).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to process AI assistant request.' });
    }
  });

  // Action-taking Commonly AI Agent (server-side Gemini function calling + strict RBAC)
  router.post('/assistant/agent', requireAuth, requireOrgMembership, createAiQuotaMiddleware(), async (req: AuthRequest, res) => {
    const rawMessages = req.body?.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: 'Please enter a message for Commonly AI.' });
      return;
    }

    const messages = rawMessages
      .slice(-12)
      .map((m: unknown) => {
        if (!m || typeof m !== 'object') return null;
        const rec = m as { role?: unknown; text?: unknown };
        const role = rec.role === 'assistant' ? 'assistant' : 'user';
        const text = sanitizePlainText(rec.text, 1200);
        return text ? { role, text } : null;
      })
      .filter((m): m is { role: 'user' | 'assistant'; text: string } => m !== null);

    if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
      res.status(400).json({ error: 'The latest message must be from the user.' });
      return;
    }

    const currentRoute = sanitizePlainText(req.body?.currentRoute, 80) || '/';
    // Caller-supplied githubToken is intentionally ignored; use verified GitHub App installations only.
    const rawUid = typeof req.body?.githubUserId === 'string' ? req.body.githubUserId.trim() : '';
    const githubUserId = /^\d{1,20}$/.test(rawUid) ? rawUid : undefined;

    try {
      const result = await runCommonlyAgent({
        orgId: req.orgContext!.orgId,
        userId: req.authContext!.userId,
        userEmail: req.authContext!.email,
        role: normalizeWorkspaceRole(req.orgContext!.role),
        currentRoute,
        messages,
        githubUserId,
      });
      res.json(result);
    } catch (err) {
      if (err instanceof AiUnavailableError) {
        res.status(503).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to run Commonly AI agent right now.' });
    }
  });

  // Security Reports
  router.get('/reports', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const rows = await db
      .select()
      .from(reports)
      .where(eq(reports.orgId, req.orgContext!.orgId))
      .orderBy(desc(reports.createdAt))
      .limit(30);
    res.json({ reports: rows });
  });

  router.post('/reports', requireAuth, requireOrgMembership, requireWriteAccess, async (req: AuthRequest, res) => {
    const title = sanitizePlainText(req.body?.title, 160) || 'Security Posture Report';
    const reportType = ['executive', 'compliance', 'technical'].includes(String(req.body?.reportType))
      ? (String(req.body.reportType) as 'executive' | 'compliance' | 'technical')
      : 'executive';
    const includeDemo = req.body?.includeDemo !== false;

    const saved = await buildAndSaveReport({
      orgId: req.orgContext!.orgId,
      title,
      reportType,
      includeDemo,
      userId: req.authContext!.userId,
      userEmail: req.authContext!.email,
    });

    res.status(201).json({ report: saved });
  });

  // Team & RBAC management
  router.get('/team', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const rows = await db
      .select({
        membershipId: organisationMemberships.id,
        userId: organisationMemberships.userId,
        invitedEmail: organisationMemberships.invitedEmail,
        role: organisationMemberships.role,
        status: organisationMemberships.status,
        createdAt: organisationMemberships.createdAt,
        displayName: users.displayName,
        jobTitle: users.jobTitle,
      })
      .from(organisationMemberships)
      .leftJoin(users, eq(organisationMemberships.userId, users.id))
      .where(eq(organisationMemberships.orgId, req.orgContext!.orgId))
      .orderBy(organisationMemberships.id);

    res.json({
      members: rows.map((m) => ({ ...m, role: normalizeWorkspaceRole(m.role) })),
    });
  });

  router.post('/team/invite', requireAuth, requireOrgMembership, requireOrgAdmin, async (req: AuthRequest, res) => {
    const email = sanitizePlainText(req.body?.email, 160).toLowerCase();
    const role = normalizeWorkspaceRole(req.body?.role);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid work email address.' });
      return;
    }

    const [existingUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    const [membership] = await db
      .insert(organisationMemberships)
      .values({
        orgId: req.orgContext!.orgId,
        userId: existingUser?.id ?? null,
        invitedEmail: email,
        role,
        status: existingUser ? 'active' : 'invited',
      })
      .onConflictDoUpdate({
        target: [organisationMemberships.orgId, organisationMemberships.invitedEmail],
        set: {
          role,
          ...(existingUser ? { userId: existingUser.id, status: 'active' } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'team.member_invited',
      resourceType: 'organisation_membership',
      resourceId: membership.id,
      details: { email, role },
    });

    res.status(201).json({ member: membership });
  });

  router.patch('/team/:membershipId', requireAuth, requireOrgMembership, requireOrgAdmin, async (req: AuthRequest, res) => {
    const membershipId = parseIntId(req.params.membershipId);
    if (!membershipId) {
      res.status(400).json({ error: 'Invalid membership ID.' });
      return;
    }

    const role = normalizeWorkspaceRole(req.body?.role);
    const [updated] = await db
      .update(organisationMemberships)
      .set({ role, updatedAt: new Date() })
      .where(
        and(
          eq(organisationMemberships.id, membershipId),
          eq(organisationMemberships.orgId, req.orgContext!.orgId)
        )
      )
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Team member not found.' });
      return;
    }

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'team.role_updated',
      resourceType: 'organisation_membership',
      resourceId: membershipId,
      details: { role },
    });

    res.json({ member: updated });
  });

  // Audit logs (immutable append-only with optional action/actor filters)
  router.get('/audit-logs', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim().toLowerCase() : '';
    const actorFilter = typeof req.query.actor === 'string' ? req.query.actor.trim().toLowerCase() : '';
    const rawLogs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.orgId, req.orgContext!.orgId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(250);
    const filtered = rawLogs.filter((l) => {
      if (actionFilter && !l.action.toLowerCase().includes(actionFilter)) return false;
      if (actorFilter && !l.actorEmail.toLowerCase().includes(actorFilter)) return false;
      return true;
    });
    res.json({ logs: filtered });
  });

  // Organisation settings
  router.get('/org', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const [org] = await db
      .select()
      .from(organisations)
      .where(eq(organisations.id, req.orgContext!.orgId))
      .limit(1);
    res.json({ organisation: org });
  });

  router.patch('/org', requireAuth, requireOrgMembership, requireOrgAdmin, async (req: AuthRequest, res) => {
    const name = sanitizePlainText(req.body?.name, 120);
    const industry = sanitizePlainText(req.body?.industry, 80);
    const sizeBand = sanitizePlainText(req.body?.sizeBand, 40);
    const settingsObj = req.body?.settings && typeof req.body.settings === 'object' ? req.body.settings : null;

    const [updated] = await db
      .update(organisations)
      .set({
        ...(name ? { name } : {}),
        ...(industry ? { industry } : {}),
        ...(sizeBand ? { sizeBand } : {}),
        ...(settingsObj ? { settingsJson: JSON.stringify(settingsObj).slice(0, 2000) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(organisations.id, req.orgContext!.orgId))
      .returning();

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'organisation.updated',
      resourceType: 'organisation',
      resourceId: req.orgContext!.orgId,
    });

    res.json({ organisation: updated });
  });

  registerEnterpriseRoutes(router);

  return router;
}
