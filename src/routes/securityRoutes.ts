import express, { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db, isTransientDbError, withDbRetry } from '../db/index.ts';
import {
  acceptedRisks,
  auditLogs,
  findingAssignments,
  findingComments,
  githubInstallations,
  notifications,
  organisationMemberships,
  organisations,
  reports,
  repositories,
  scanJobs,
  securityFindings,
  users,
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
import {
  AiUnavailableError,
  askSecurityAssistant,
  isAiProviderConfigured,
} from '../services/security/aiAssistantService.ts';
import { runCommonlyAgent } from '../services/security/commonlyAgentService.ts';
import {
  getGitHubAppConfig,
  verifyGitHubWebhookSignature,
} from '../services/security/githubService.ts';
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
  connectGitHubInstallationForOrg,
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
import { redactSecrets, sanitizePlainText } from '../services/security/secretRedactor.ts';

function parseIntId(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) return raw;
  if (typeof raw === 'string' && /^\d+$/.test(raw)) return Number(raw);
  return null;
}

export function createGitHubWebhookRouter(): Router {
  const router = Router();

  router.post(
    '/webhook',
    express.raw({ type: 'application/json', limit: '512kb' }),
    async (req, res) => {
      const sig = req.header('x-hub-signature-256');
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));

      if (!verifyGitHubWebhookSignature(rawBody, sig)) {
        res.status(401).json({ error: 'Invalid or missing GitHub webhook signature.' });
        return;
      }

      const event = sanitizePlainText(req.header('x-github-event'), 60);
      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(rawBody.toString('utf8'));
      } catch {
        res.status(400).json({ error: 'Invalid webhook JSON body.' });
        return;
      }

      const installationObj = payload.installation as { id?: number | string } | undefined;
      const installationId = installationObj?.id ? String(installationObj.id) : null;
      const repoObj = payload.repository as { full_name?: string } | undefined;
      const repoFullName = repoObj?.full_name ? sanitizePlainText(repoObj.full_name, 200) : null;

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

          await logAuditEvent({
            orgId: inst.orgId,
            actorEmail: 'github-webhook',
            action: `webhook.${event || 'event'}`,
            resourceType: 'github_installation',
            resourceId: inst.id,
            details: { repoFullName, verified: true },
          });

          if ((event === 'push' || event === 'pull_request') && repoFullName) {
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
              // Queue scan record cleanly without blocking webhook response
              await db.insert(scanJobs).values({
                orgId: inst.orgId,
                repositoryId: repo.id,
                scanner: 'combined',
                status: 'queued',
                trigger: 'webhook',
                isDemo: false,
                summaryJson: JSON.stringify({ event, repoFullName }),
              });
            }
          }
        }
      }

      res.json({ received: true, event });
    }
  );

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

    const rawToken = typeof req.body?.githubToken === 'string' ? req.body.githubToken.trim() : '';
    const githubToken = rawToken ? rawToken.slice(0, 200) : undefined;

    const job = await triggerRealOrImportedScan({
      orgId: req.orgContext!.orgId,
      repositoryId: repoId,
      userId: req.authContext!.userId,
      userEmail: req.authContext!.email,
      trigger: 'manual',
      trivyJson: req.body?.trivyJson,
      osvJson: req.body?.osvJson,
      githubToken,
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

  router.post('/integrations/github/connect', requireAuth, requireOrgMembership, requireOrgAdmin, async (req: AuthRequest, res) => {
    const installationId = sanitizePlainText(req.body?.installationId, 40);
    if (!/^\d+$/.test(installationId)) {
      res.status(400).json({ error: 'Valid numeric GitHub App Installation ID is required.' });
      return;
    }

    try {
      const result = await connectGitHubInstallationForOrg({
        orgId: req.orgContext!.orgId,
        installationId,
        userId: req.authContext!.userId,
        userEmail: req.authContext!.email,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not connect GitHub installation.',
      });
    }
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
  router.post('/assistant', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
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
  router.post('/assistant/agent', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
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
    const rawToken = typeof req.body?.githubToken === 'string' ? req.body.githubToken.trim() : '';
    const githubToken = rawToken ? rawToken.slice(0, 200) : undefined;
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
        githubToken,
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
