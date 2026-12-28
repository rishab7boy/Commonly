import { Router } from 'express';
import { and, desc, eq, ilike } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  acceptedRisks,
  answerLibraryEntries,
  answerLibraryVersions,
  auditLogs,
  complianceControls,
  controlEvidence,
  findingComments,
  githubInstallations,
  notifications,
  organisationMemberships,
  organisations,
  playbookRuns,
  questionnaireItems,
  questionnaires,
  recurringTasks,
  reports,
  repositories,
  savedRiskViews,
  scanJobs,
  securityFindings,
  users,
} from '../db/schema.ts';
import {
  requireAuth,
  requireOrgAdmin,
  requireOrgMembership,
  requireSecurityLeadOrAdmin,
  requireWriteAccess,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  PLAYBOOK_DEFINITIONS,
  buildTicketDraft,
  createInitialPlaybookSteps,
  suggestPlaybookForFinding,
  type PlaybookStepState,
  type PlaybookType,
} from '../services/security/playbooks.ts';
import {
  matchQuestionToLibrary,
  splitQuestionnaireText,
} from '../services/security/questionnaireMatcher.ts';
import {
  getEmailProviderStatus,
  isValidEmail,
  isValidSlackWebhookUrl,
  maskSlackWebhookUrl,
  parseNotificationSettings,
  sendEscalationAlertEmail,
  sendSlackWebhookAlert,
  sendTestAlertEmail,
} from '../services/security/emailService.ts';
import {
  isClosedFindingStatus,
  isOpenFindingStatus,
  parseSlaPolicy,
} from '../services/security/riskEngine.ts';
import { getDashboardOverview, logAuditEvent } from '../services/security/securityStore.ts';
import { redactSecrets, sanitizePlainText } from '../services/security/secretRedactor.ts';

function parseIntId(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) return raw;
  if (typeof raw === 'string' && /^\d+$/.test(raw)) return Number(raw);
  return null;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  // Neutralize spreadsheet formula injection characters
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function isValidUrlOrEmpty(raw: string): boolean {
  if (!raw) return true;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function registerEnterpriseRoutes(router: Router): void {
  // ─── PHASE 1: Saved Views & Teams ─────────────────────────────────────────────
  router.get('/saved-views', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const views = await db
      .select()
      .from(savedRiskViews)
      .where(
        and(
          eq(savedRiskViews.orgId, req.orgContext!.orgId),
          eq(savedRiskViews.userId, req.authContext!.userId)
        )
      )
      .orderBy(desc(savedRiskViews.createdAt));
    res.json({ views });
  });

  router.post(
    '/saved-views',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req: AuthRequest, res) => {
      const name = sanitizePlainText(req.body?.name, 80);
      if (!name) {
        res.status(400).json({ error: 'View name is required.' });
        return;
      }
      const rawFilters = req.body?.filters && typeof req.body.filters === 'object' ? req.body.filters : {};
      const [view] = await db
        .insert(savedRiskViews)
        .values({
          orgId: req.orgContext!.orgId,
          userId: req.authContext!.userId,
          name,
          filtersJson: JSON.stringify(rawFilters).slice(0, 1200),
        })
        .returning();
      res.status(201).json({ view });
    }
  );

  router.delete(
    '/saved-views/:id',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req: AuthRequest, res) => {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid view ID.' });
        return;
      }
      await db
        .delete(savedRiskViews)
        .where(
          and(
            eq(savedRiskViews.id, id),
            eq(savedRiskViews.orgId, req.orgContext!.orgId),
            eq(savedRiskViews.userId, req.authContext!.userId)
          )
        );
      res.json({ ok: true });
    }
  );

  router.get('/teams', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const rows = await db
      .select({ team: securityFindings.team })
      .from(securityFindings)
      .where(eq(securityFindings.orgId, req.orgContext!.orgId));
    const unique = [...new Set(rows.map((r) => (r.team || '').trim()).filter(Boolean))].sort();
    res.json({ teams: unique });
  });

  // ─── PHASE 2: SLA Policy, Escalation & Notification Centre + Stubs ────────────
  router.patch(
    '/sla-policy',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req: AuthRequest, res) => {
      const clamp = (v: unknown, fallback: number) => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 1 && n <= 365 ? Math.round(n) : fallback;
      };
      const [org] = await db
        .select()
        .from(organisations)
        .where(eq(organisations.id, req.orgContext!.orgId))
        .limit(1);
      if (!org) {
        res.status(404).json({ error: 'Organisation not found.' });
        return;
      }
      let settings: Record<string, unknown> = {};
      try {
        settings = JSON.parse(org.settingsJson || '{}');
      } catch {
        settings = {};
      }
      const prev = parseSlaPolicy(org.settingsJson);
      const nextPolicy = {
        critical: clamp(req.body?.critical, prev.critical),
        high: clamp(req.body?.high, prev.high),
        medium: clamp(req.body?.medium, prev.medium),
        low: clamp(req.body?.low, prev.low),
      };
      settings.slaPolicy = nextPolicy;
      await db
        .update(organisations)
        .set({ settingsJson: JSON.stringify(settings), updatedAt: new Date() })
        .where(eq(organisations.id, org.id));

      await logAuditEvent({
        orgId: org.id,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'sla_policy.updated',
        resourceType: 'organisation',
        resourceId: org.id,
        details: nextPolicy,
      });

      res.json({ slaPolicy: nextPolicy });
    }
  );

  router.post(
    '/findings/:id/escalate',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req: AuthRequest, res) => {
      const findingId = parseIntId(req.params.id);
      if (!findingId) {
        res.status(400).json({ error: 'Invalid finding ID.' });
        return;
      }
      const managerEmail = sanitizePlainText(req.body?.managerEmail, 160).toLowerCase();
      if (!isValidEmail(managerEmail)) {
        res.status(400).json({ error: 'Provide a valid manager email address to escalate.' });
        return;
      }
      const note = sanitizePlainText(req.body?.note, 400);

      const [updated] = await db
        .update(securityFindings)
        .set({
          escalatedAt: new Date(),
          escalatedToEmail: managerEmail,
          updatedAt: new Date(),
        })
        .where(
          and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, req.orgContext!.orgId))
        )
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Finding not found.' });
        return;
      }

      const [org] = await db
        .select()
        .from(organisations)
        .where(eq(organisations.id, req.orgContext!.orgId))
        .limit(1);
      const notifSettings = parseNotificationSettings(org?.settingsJson);
      const orgName = org?.name || req.orgContext!.orgName || 'Commonly Workspace';

      let emailResult: { delivered: boolean; status: string; message: string } = {
        delivered: false,
        status: 'disabled',
        message: 'Email alerts are turned off in Settings.',
      };
      if (notifSettings.emailEnabled && notifSettings.escalationEmails) {
        emailResult = await sendEscalationAlertEmail({
          to: managerEmail,
          orgName,
          findingCode: updated.findingCode,
          findingTitle: updated.title,
          severity: updated.severity,
          escalatedBy: req.authContext!.email || req.authContext!.displayName,
          note: note || undefined,
        });
      }

      let slackResult: { delivered: boolean; status: string; message: string } = {
        delivered: false,
        status: 'not_configured',
        message: 'No Slack webhook configured.',
      };
      if (notifSettings.slackWebhookUrl) {
        slackResult = await sendSlackWebhookAlert({
          webhookUrl: notifSettings.slackWebhookUrl,
          title: `Escalated: ${updated.findingCode} — ${updated.title}`,
          body: `Escalated to ${managerEmail} by ${req.authContext!.email}.${note ? ` Note: ${note}` : ''}`,
          severity: updated.severity,
        });
      }

      const deliveryParts: string[] = [];
      if (emailResult.delivered) deliveryParts.push(`Email sent to ${managerEmail}`);
      else if (emailResult.status === 'not_configured') deliveryParts.push('Email not configured on server yet');
      else if (emailResult.status === 'failed') deliveryParts.push(`Email failed: ${emailResult.message}`);

      if (slackResult.delivered) deliveryParts.push('Slack alert sent');
      else if (slackResult.status === 'failed') deliveryParts.push(`Slack failed: ${slackResult.message}`);

      const deliverySummary =
        deliveryParts.length > 0 ? deliveryParts.join(' · ') : 'Logged in Notification Centre.';

      await db.insert(notifications).values({
        orgId: req.orgContext!.orgId,
        title: `Escalated: ${updated.findingCode} (${updated.severity.toUpperCase()})`,
        body: `Escalated to ${managerEmail} by ${req.authContext!.email}.${note ? ` Note: ${note}` : ''} (${deliverySummary})`,
        severity: updated.severity,
      });

      await logAuditEvent({
        orgId: req.orgContext!.orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'finding.escalated',
        resourceType: 'security_finding',
        resourceId: findingId,
        details: {
          managerEmail,
          note: note || undefined,
          emailDelivered: emailResult.delivered,
          slackDelivered: slackResult.delivered,
        },
      });

      res.json({
        finding: updated,
        emailResult,
        slackResult,
        deliveryNotice: deliverySummary,
      });
    }
  );

  router.get('/notifications', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const [items, orgRows] = await Promise.all([
      db
        .select()
        .from(notifications)
        .where(eq(notifications.orgId, req.orgContext!.orgId))
        .orderBy(desc(notifications.createdAt))
        .limit(50),
      db
        .select({ settingsJson: organisations.settingsJson })
        .from(organisations)
        .where(eq(organisations.id, req.orgContext!.orgId))
        .limit(1),
    ]);

    const emailStatus = getEmailProviderStatus();
    const notifSettings = parseNotificationSettings(orgRows[0]?.settingsJson);

    res.json({
      notifications: items,
      unreadCount: items.filter((n) => !n.read).length,
      channels: {
        email: {
          configured: emailStatus.configured,
          provider: emailStatus.provider,
          label: emailStatus.label,
          fromAddress: emailStatus.fromAddress,
          enabled: notifSettings.emailEnabled,
          setupHint: emailStatus.setupHint,
        },
        slack: {
          configured: Boolean(notifSettings.slackWebhookUrl),
          maskedWebhook: maskSlackWebhookUrl(notifSettings.slackWebhookUrl),
        },
      },
    });
  });

  router.post(
    '/notifications/:id/read',
    requireAuth,
    requireOrgMembership,
    async (req: AuthRequest, res) => {
      const notifId = parseIntId(req.params.id);
      if (!notifId) {
        res.status(400).json({ error: 'Invalid notification ID.' });
        return;
      }
      const [updated] = await db
        .update(notifications)
        .set({ read: true })
        .where(
          and(eq(notifications.id, notifId), eq(notifications.orgId, req.orgContext!.orgId))
        )
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Notification not found.' });
        return;
      }
      res.json({ ok: true, notification: updated });
    }
  );

  router.delete(
    '/notifications/:id',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req: AuthRequest, res) => {
      const notifId = parseIntId(req.params.id);
      if (!notifId) {
        res.status(400).json({ error: 'Invalid notification ID.' });
        return;
      }
      const [deleted] = await db
        .delete(notifications)
        .where(
          and(eq(notifications.id, notifId), eq(notifications.orgId, req.orgContext!.orgId))
        )
        .returning();
      if (!deleted) {
        res.status(404).json({ error: 'Notification not found.' });
        return;
      }
      res.json({ ok: true });
    }
  );

  router.post(
    '/notifications/clear-read',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req: AuthRequest, res) => {
      await db
        .delete(notifications)
        .where(and(eq(notifications.orgId, req.orgContext!.orgId), eq(notifications.read, true)));
      res.json({ ok: true });
    }
  );

  router.get(
    '/notifications/settings',
    requireAuth,
    requireOrgMembership,
    async (req: AuthRequest, res) => {
      const [org] = await db
        .select({ settingsJson: organisations.settingsJson })
        .from(organisations)
        .where(eq(organisations.id, req.orgContext!.orgId))
        .limit(1);
      const settings = parseNotificationSettings(org?.settingsJson);
      const emailStatus = getEmailProviderStatus();
      res.json({
        settings: {
          emailEnabled: settings.emailEnabled,
          signInEmails: settings.signInEmails,
          escalationEmails: settings.escalationEmails,
          scanAlertEmails: settings.scanAlertEmails,
          alertSeverityThreshold: settings.alertSeverityThreshold,
          recipientEmail: settings.recipientEmail,
          slackConfigured: Boolean(settings.slackWebhookUrl),
          slackWebhookMasked: maskSlackWebhookUrl(settings.slackWebhookUrl),
        },
        emailProvider: emailStatus,
      });
    }
  );

  router.patch(
    '/notifications/settings',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req: AuthRequest, res) => {
      const [org] = await db
        .select()
        .from(organisations)
        .where(eq(organisations.id, req.orgContext!.orgId))
        .limit(1);
      if (!org) {
        res.status(404).json({ error: 'Organisation not found.' });
        return;
      }

      let rawSettings: Record<string, unknown> = {};
      try {
        rawSettings = JSON.parse(org.settingsJson || '{}');
      } catch {
        rawSettings = {};
      }
      const prev = parseNotificationSettings(org.settingsJson);

      const rawRecipient =
        typeof req.body?.recipientEmail === 'string'
          ? req.body.recipientEmail.trim().toLowerCase()
          : prev.recipientEmail;
      if (rawRecipient && !isValidEmail(rawRecipient)) {
        res.status(400).json({ error: 'Enter a valid alert recipient email address.' });
        return;
      }

      let nextSlackWebhook = prev.slackWebhookUrl;
      if (req.body?.clearSlackWebhook === true) {
        nextSlackWebhook = '';
      } else if (typeof req.body?.slackWebhookUrl === 'string' && req.body.slackWebhookUrl.trim()) {
        const candidate = req.body.slackWebhookUrl.trim();
        if (!isValidSlackWebhookUrl(candidate)) {
          res.status(400).json({
            error: 'Slack webhook URL must start with https://hooks.slack.com/services/.',
          });
          return;
        }
        nextSlackWebhook = candidate;
      }

      const rawThreshold = req.body?.alertSeverityThreshold;
      const alertSeverityThreshold =
        rawThreshold === 'critical' ||
        rawThreshold === 'high' ||
        rawThreshold === 'medium' ||
        rawThreshold === 'low'
          ? rawThreshold
          : prev.alertSeverityThreshold;

      const nextNotifications = {
        emailEnabled:
          typeof req.body?.emailEnabled === 'boolean' ? req.body.emailEnabled : prev.emailEnabled,
        signInEmails:
          typeof req.body?.signInEmails === 'boolean' ? req.body.signInEmails : prev.signInEmails,
        escalationEmails:
          typeof req.body?.escalationEmails === 'boolean'
            ? req.body.escalationEmails
            : prev.escalationEmails,
        scanAlertEmails:
          typeof req.body?.scanAlertEmails === 'boolean'
            ? req.body.scanAlertEmails
            : prev.scanAlertEmails,
        alertSeverityThreshold,
        recipientEmail: rawRecipient,
        slackWebhookUrl: nextSlackWebhook,
      };

      rawSettings.notifications = nextNotifications;
      await db
        .update(organisations)
        .set({ settingsJson: JSON.stringify(rawSettings), updatedAt: new Date() })
        .where(eq(organisations.id, org.id));

      await logAuditEvent({
        orgId: org.id,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'notification_settings.updated',
        resourceType: 'organisation',
        resourceId: org.id,
        details: {
          emailEnabled: nextNotifications.emailEnabled,
          signInEmails: nextNotifications.signInEmails,
          escalationEmails: nextNotifications.escalationEmails,
          scanAlertEmails: nextNotifications.scanAlertEmails,
          alertSeverityThreshold: nextNotifications.alertSeverityThreshold,
          slackConfigured: Boolean(nextNotifications.slackWebhookUrl),
        },
      });

      res.json({
        settings: {
          emailEnabled: nextNotifications.emailEnabled,
          signInEmails: nextNotifications.signInEmails,
          escalationEmails: nextNotifications.escalationEmails,
          scanAlertEmails: nextNotifications.scanAlertEmails,
          alertSeverityThreshold: nextNotifications.alertSeverityThreshold,
          recipientEmail: nextNotifications.recipientEmail,
          slackConfigured: Boolean(nextNotifications.slackWebhookUrl),
          slackWebhookMasked: maskSlackWebhookUrl(nextNotifications.slackWebhookUrl),
        },
        emailProvider: getEmailProviderStatus(),
      });
    }
  );

  const handleTestNotification = async (req: AuthRequest, res: import('express').Response) => {
    const channel = req.body?.channel === 'slack' ? 'slack' : 'email';
    const [org] = await db
      .select()
      .from(organisations)
      .where(eq(organisations.id, req.orgContext!.orgId))
      .limit(1);
    const settings = parseNotificationSettings(org?.settingsJson);
    const orgName = org?.name || req.orgContext!.orgName || 'Commonly Workspace';

    if (channel === 'slack') {
      const result = await sendSlackWebhookAlert({
        webhookUrl: settings.slackWebhookUrl,
        title: `Test alert from ${orgName}`,
        body: `Triggered by ${req.authContext!.email} to verify Slack notifications.`,
        severity: 'info',
      });
      await db.insert(notifications).values({
        orgId: req.orgContext!.orgId,
        title: 'Slack test alert',
        body: result.message,
        severity: result.delivered ? 'info' : 'medium',
      });
      res.json({ ok: result.delivered, ...result });
      return;
    }

    const to =
      (typeof req.body?.recipientEmail === 'string' && isValidEmail(req.body.recipientEmail)
        ? req.body.recipientEmail.trim().toLowerCase()
        : '') ||
      settings.recipientEmail ||
      req.authContext!.email;

    if (!to || !isValidEmail(to)) {
      res.status(400).json({ error: 'No valid recipient email found for this account.' });
      return;
    }

    const result = await sendTestAlertEmail({
      to,
      orgName,
      triggeredBy: req.authContext!.email || req.authContext!.displayName,
    });

    await db.insert(notifications).values({
      orgId: req.orgContext!.orgId,
      title: result.delivered ? 'Test email sent' : 'Test email not sent',
      body: result.message,
      severity: result.delivered ? 'info' : 'medium',
    });

    await logAuditEvent({
      orgId: req.orgContext!.orgId,
      actorUserId: req.authContext!.userId,
      actorEmail: req.authContext!.email,
      action: 'notification.test_email',
      resourceType: 'organisation',
      resourceId: req.orgContext!.orgId,
      details: { delivered: result.delivered, status: result.status, provider: result.provider },
    });

    res.json({ ok: result.delivered, ...result });
  };

  router.post(
    '/notifications/test',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    handleTestNotification
  );

  // Backwards-compatible alias for any older clients
  router.post(
    '/notifications/test-stub',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    handleTestNotification
  );

  // ─── PHASE 3: Remediation Playbooks & Jira/GitHub Ticket Stub ─────────────────
  router.get(
    '/findings/:id/playbook',
    requireAuth,
    requireOrgMembership,
    async (req: AuthRequest, res) => {
      const findingId = parseIntId(req.params.id);
      if (!findingId) {
        res.status(400).json({ error: 'Invalid finding ID.' });
        return;
      }
      const [finding] = await db
        .select()
        .from(securityFindings)
        .where(
          and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, req.orgContext!.orgId))
        )
        .limit(1);
      if (!finding) {
        res.status(404).json({ error: 'Finding not found.' });
        return;
      }
      const runs = await db
        .select()
        .from(playbookRuns)
        .where(
          and(eq(playbookRuns.orgId, req.orgContext!.orgId), eq(playbookRuns.findingId, findingId))
        )
        .orderBy(desc(playbookRuns.updatedAt));

      res.json({
        suggestedType: suggestPlaybookForFinding(finding.findingType, finding.title),
        definitions: PLAYBOOK_DEFINITIONS,
        runs: runs.map((r) => ({
          ...r,
          steps: JSON.parse(r.stepsJson || '[]') as PlaybookStepState[],
          ticketStub: JSON.parse(r.ticketStubJson || '{}'),
        })),
      });
    }
  );

  router.post(
    '/findings/:id/playbook/start',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req: AuthRequest, res) => {
      const findingId = parseIntId(req.params.id);
      if (!findingId) {
        res.status(400).json({ error: 'Invalid finding ID.' });
        return;
      }
      const rawType = String(req.body?.playbookType || '');
      const playbookType: PlaybookType =
        rawType === 'exposed_secret' ||
        rawType === 'dependency_upgrade' ||
        rawType === 'public_storage_bucket'
          ? rawType
          : 'dependency_upgrade';

      const [finding] = await db
        .select({ id: securityFindings.id })
        .from(securityFindings)
        .where(
          and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, req.orgContext!.orgId))
        )
        .limit(1);
      if (!finding) {
        res.status(404).json({ error: 'Finding not found.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(playbookRuns)
        .where(
          and(
            eq(playbookRuns.orgId, req.orgContext!.orgId),
            eq(playbookRuns.findingId, findingId),
            eq(playbookRuns.playbookType, playbookType)
          )
        )
        .limit(1);

      if (existing) {
        res.json({
          run: {
            ...existing,
            steps: JSON.parse(existing.stepsJson || '[]'),
          },
        });
        return;
      }

      const steps = createInitialPlaybookSteps(playbookType);
      const [created] = await db
        .insert(playbookRuns)
        .values({
          orgId: req.orgContext!.orgId,
          findingId,
          playbookType,
          stepsJson: JSON.stringify(steps),
          startedByEmail: req.authContext!.email,
        })
        .returning();

      await logAuditEvent({
        orgId: req.orgContext!.orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'finding.playbook_started',
        resourceType: 'security_finding',
        resourceId: findingId,
        details: { playbookType },
      });

      res.status(201).json({ run: { ...created, steps } });
    }
  );

  router.patch(
    '/findings/:id/playbook/step',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req: AuthRequest, res) => {
      const findingId = parseIntId(req.params.id);
      const runId = parseIntId(req.body?.runId);
      const stepId = sanitizePlainText(req.body?.stepId, 60);
      const completed = Boolean(req.body?.completed);
      if (!findingId || !runId || !stepId) {
        res.status(400).json({ error: 'findingId, runId, and stepId are required.' });
        return;
      }

      const [run] = await db
        .select()
        .from(playbookRuns)
        .where(
          and(
            eq(playbookRuns.id, runId),
            eq(playbookRuns.findingId, findingId),
            eq(playbookRuns.orgId, req.orgContext!.orgId)
          )
        )
        .limit(1);
      if (!run) {
        res.status(404).json({ error: 'Playbook run not found.' });
        return;
      }

      const steps = JSON.parse(run.stepsJson || '[]') as PlaybookStepState[];
      const nowIso = new Date().toISOString();
      const nextSteps = steps.map((s) =>
        s.id === stepId
          ? {
              ...s,
              completed,
              completedByEmail: completed ? req.authContext!.email : null,
              completedAt: completed ? nowIso : null,
            }
          : s
      );
      const allDone = nextSteps.length > 0 && nextSteps.every((s) => s.completed);

      const [updated] = await db
        .update(playbookRuns)
        .set({
          stepsJson: JSON.stringify(nextSteps),
          completedAt: allDone ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(and(eq(playbookRuns.id, run.id), eq(playbookRuns.orgId, req.orgContext!.orgId)))
        .returning();

      await logAuditEvent({
        orgId: req.orgContext!.orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'finding.playbook_step_updated',
        resourceType: 'security_finding',
        resourceId: findingId,
        details: { playbookType: run.playbookType, stepId, completed },
      });

      res.json({ run: { ...updated, steps: nextSteps } });
    }
  );

  router.post(
    '/findings/:id/ticket-stub',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req: AuthRequest, res) => {
      const findingId = parseIntId(req.params.id);
      if (!findingId) {
        res.status(400).json({ error: 'Invalid finding ID.' });
        return;
      }
      const provider: 'jira' | 'github' = req.body?.provider === 'jira' ? 'jira' : 'github';
      const [row] = await db
        .select({
          finding: securityFindings,
          repoName: repositories.fullName,
          assigneeEmail: users.email,
        })
        .from(securityFindings)
        .innerJoin(repositories, eq(securityFindings.repositoryId, repositories.id))
        .leftJoin(users, eq(securityFindings.assigneeUserId, users.id))
        .where(
          and(eq(securityFindings.id, findingId), eq(securityFindings.orgId, req.orgContext!.orgId))
        )
        .limit(1);

      if (!row) {
        res.status(404).json({ error: 'Finding not found.' });
        return;
      }

      const [run] = await db
        .select()
        .from(playbookRuns)
        .where(
          and(eq(playbookRuns.orgId, req.orgContext!.orgId), eq(playbookRuns.findingId, findingId))
        )
        .orderBy(desc(playbookRuns.updatedAt))
        .limit(1);

      let reasons: string[] = [];
      try {
        reasons = JSON.parse(row.finding.priorityReasonsJson || '[]');
      } catch {
        reasons = [];
      }
      const steps = run ? (JSON.parse(run.stepsJson || '[]') as PlaybookStepState[]) : [];

      const ticket = buildTicketDraft({
        provider,
        findingCode: row.finding.findingCode,
        title: row.finding.title,
        severity: row.finding.severity,
        asset: row.finding.packageOrFile,
        repoFullName: row.repoName,
        priorityScore: row.finding.priorityScore,
        priorityReasons: reasons,
        remediation: row.finding.remediation,
        ownerEmail: row.assigneeEmail,
        team: row.finding.team,
        dueDate: row.finding.dueDate,
        playbookSteps: steps,
      });

      if (run) {
        await db
          .update(playbookRuns)
          .set({ ticketStubJson: JSON.stringify(ticket), updatedAt: new Date() })
          .where(and(eq(playbookRuns.id, run.id), eq(playbookRuns.orgId, req.orgContext!.orgId)));
      }

      await logAuditEvent({
        orgId: req.orgContext!.orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'finding.ticket_draft_generated',
        resourceType: 'security_finding',
        resourceId: findingId,
        details: { provider, stubOnly: true },
      });

      res.json({ ticket });
    }
  );

  // ─── PHASE 4: Answer Library (Versioned) & Questionnaires ─────────────────────
  router.get('/answer-library', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const entries = await db
      .select()
      .from(answerLibraryEntries)
      .where(eq(answerLibraryEntries.orgId, req.orgContext!.orgId))
      .orderBy(desc(answerLibraryEntries.updatedAt));
    const versions = await db
      .select()
      .from(answerLibraryVersions)
      .where(eq(answerLibraryVersions.orgId, req.orgContext!.orgId))
      .orderBy(desc(answerLibraryVersions.version));

    const latestByEntry = new Map<number, (typeof versions)[number]>();
    for (const v of versions) {
      if (!latestByEntry.has(v.entryId)) latestByEntry.set(v.entryId, v);
    }

    res.json({
      entries: entries.map((e) => {
        const v = latestByEntry.get(e.id);
        return {
          ...e,
          answer: v?.answer ?? '',
          sourcePolicy: v?.sourcePolicy ?? '',
          lastUpdatedBy: v?.updatedByEmail ?? e.ownerEmail,
        };
      }),
    });
  });

  router.get(
    '/answer-library/:id/versions',
    requireAuth,
    requireOrgMembership,
    async (req: AuthRequest, res) => {
      const entryId = parseIntId(req.params.id);
      if (!entryId) {
        res.status(400).json({ error: 'Invalid entry ID.' });
        return;
      }
      const versions = await db
        .select()
        .from(answerLibraryVersions)
        .where(
          and(
            eq(answerLibraryVersions.orgId, req.orgContext!.orgId),
            eq(answerLibraryVersions.entryId, entryId)
          )
        )
        .orderBy(desc(answerLibraryVersions.version));
      res.json({ versions });
    }
  );

  router.post(
    '/answer-library',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req: AuthRequest, res) => {
      const category = sanitizePlainText(req.body?.category, 80) || 'General Security';
      const question = sanitizePlainText(req.body?.question, 500);
      const answer = redactSecrets(sanitizePlainText(req.body?.answer, 2500));
      const sourcePolicy = sanitizePlainText(req.body?.sourcePolicy, 200);
      const reviewByDate = sanitizePlainText(req.body?.reviewByDate, 20) || null;
      const status = ['approved', 'draft', 'needs_review'].includes(String(req.body?.status))
        ? String(req.body.status)
        : 'approved';

      if (!question || !answer) {
        res.status(400).json({ error: 'Question and approved answer text are required.' });
        return;
      }

      const [entry] = await db
        .insert(answerLibraryEntries)
        .values({
          orgId: req.orgContext!.orgId,
          category,
          question,
          currentVersion: 1,
          ownerEmail: sanitizePlainText(req.body?.ownerEmail, 160) || req.authContext!.email,
          reviewByDate,
          status,
          isSample: false,
        })
        .returning();

      await db.insert(answerLibraryVersions).values({
        orgId: req.orgContext!.orgId,
        entryId: entry.id,
        version: 1,
        answer,
        sourcePolicy,
        updatedByEmail: req.authContext!.email,
      });

      await logAuditEvent({
        orgId: req.orgContext!.orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'answer_library.created',
        resourceType: 'answer_library_entry',
        resourceId: entry.id,
        details: { category, version: 1 },
      });

      res.status(201).json({ entry: { ...entry, answer, sourcePolicy } });
    }
  );

  router.patch(
    '/answer-library/:id',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req: AuthRequest, res) => {
      const entryId = parseIntId(req.params.id);
      if (!entryId) {
        res.status(400).json({ error: 'Invalid entry ID.' });
        return;
      }
      const [existing] = await db
        .select()
        .from(answerLibraryEntries)
        .where(
          and(
            eq(answerLibraryEntries.id, entryId),
            eq(answerLibraryEntries.orgId, req.orgContext!.orgId)
          )
        )
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Answer library entry not found.' });
        return;
      }

      const nextVersion = existing.currentVersion + 1;
      const question = sanitizePlainText(req.body?.question, 500) || existing.question;
      const category = sanitizePlainText(req.body?.category, 80) || existing.category;
      const answer = redactSecrets(sanitizePlainText(req.body?.answer, 2500));
      const sourcePolicy = sanitizePlainText(req.body?.sourcePolicy, 200);
      const reviewByDate = sanitizePlainText(req.body?.reviewByDate, 20) || existing.reviewByDate;
      const status = ['approved', 'draft', 'needs_review'].includes(String(req.body?.status))
        ? String(req.body.status)
        : existing.status;

      const [updated] = await db
        .update(answerLibraryEntries)
        .set({
          category,
          question,
          status,
          reviewByDate,
          currentVersion: answer ? nextVersion : existing.currentVersion,
          updatedAt: new Date(),
        })
        .where(and(eq(answerLibraryEntries.id, entryId), eq(answerLibraryEntries.orgId, req.orgContext!.orgId)))
        .returning();

      if (answer) {
        await db.insert(answerLibraryVersions).values({
          orgId: req.orgContext!.orgId,
          entryId,
          version: nextVersion,
          answer,
          sourcePolicy,
          updatedByEmail: req.authContext!.email,
        });
      }

      await logAuditEvent({
        orgId: req.orgContext!.orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'answer_library.updated',
        resourceType: 'answer_library_entry',
        resourceId: entryId,
        details: { version: updated.currentVersion, status },
      });

      res.json({ entry: updated });
    }
  );

  router.get('/questionnaires', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const list = await db
      .select()
      .from(questionnaires)
      .where(eq(questionnaires.orgId, req.orgContext!.orgId))
      .orderBy(desc(questionnaires.createdAt));
    res.json({ questionnaires: list });
  });

  router.post(
    '/questionnaires',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req: AuthRequest, res) => {
      const title = sanitizePlainText(req.body?.title, 160) || 'Customer Security Questionnaire';
      const sourceName = sanitizePlainText(req.body?.sourceName, 120) || 'Pasted questions';
      const rawQuestions = Array.isArray(req.body?.questions)
        ? (req.body.questions as unknown[]).map((q) => sanitizePlainText(q, 500)).filter(Boolean).slice(0, 100)
        : splitQuestionnaireText(sanitizePlainText(req.body?.rawText, 25000));

      if (rawQuestions.length === 0) {
        res.status(400).json({ error: 'Paste or upload at least one question.' });
        return;
      }

      const entries = await db
        .select()
        .from(answerLibraryEntries)
        .where(eq(answerLibraryEntries.orgId, req.orgContext!.orgId));
      const versions = await db
        .select()
        .from(answerLibraryVersions)
        .where(eq(answerLibraryVersions.orgId, req.orgContext!.orgId))
        .orderBy(desc(answerLibraryVersions.version));

      const latestByEntry = new Map<number, (typeof versions)[number]>();
      for (const v of versions) {
        if (!latestByEntry.has(v.entryId)) latestByEntry.set(v.entryId, v);
      }

      const candidates = entries.map((e) => {
        const v = latestByEntry.get(e.id);
        return {
          id: e.id,
          category: e.category,
          question: e.question,
          answer: v?.answer ?? '',
          sourcePolicy: v?.sourcePolicy ?? '',
          version: e.currentVersion,
          status: e.status,
          reviewByDate: e.reviewByDate,
        };
      });

      const [qRow] = await db
        .insert(questionnaires)
        .values({
          orgId: req.orgContext!.orgId,
          title,
          sourceName,
          createdByEmail: req.authContext!.email,
          isSample: false,
        })
        .returning();

      const insertedItems = [];
      for (const qText of rawQuestions) {
        const match = matchQuestionToLibrary(qText, candidates);
        const [item] = await db
          .insert(questionnaireItems)
          .values({
            orgId: req.orgContext!.orgId,
            questionnaireId: qRow.id,
            questionText: qText,
            answerText: match.answerText,
            sourceEntryId: match.sourceEntryId,
            sourceLabel: match.sourceLabel,
            confidence: match.confidence,
            needsHumanReview: match.needsHumanReview,
            status: match.status,
          })
          .returning();
        insertedItems.push({ ...item, matchReason: match.reason });
      }

      await logAuditEvent({
        orgId: req.orgContext!.orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'questionnaire.auto_filled',
        resourceType: 'questionnaire',
        resourceId: qRow.id,
        details: {
          questionCount: insertedItems.length,
          needsHumanReview: insertedItems.filter((i) => i.needsHumanReview).length,
        },
      });

      res.status(201).json({ questionnaire: qRow, items: insertedItems });
    }
  );

  router.get(
    '/questionnaires/:id',
    requireAuth,
    requireOrgMembership,
    async (req: AuthRequest, res) => {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid questionnaire ID.' });
        return;
      }
      const [qRow] = await db
        .select()
        .from(questionnaires)
        .where(and(eq(questionnaires.id, id), eq(questionnaires.orgId, req.orgContext!.orgId)))
        .limit(1);
      if (!qRow) {
        res.status(404).json({ error: 'Questionnaire not found.' });
        return;
      }
      const items = await db
        .select()
        .from(questionnaireItems)
        .where(
          and(
            eq(questionnaireItems.questionnaireId, id),
            eq(questionnaireItems.orgId, req.orgContext!.orgId)
          )
        )
        .orderBy(questionnaireItems.id);
      res.json({ questionnaire: qRow, items });
    }
  );

  router.patch(
    '/questionnaires/:id/items/:itemId',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req: AuthRequest, res) => {
      const qId = parseIntId(req.params.id);
      const itemId = parseIntId(req.params.itemId);
      if (!qId || !itemId) {
        res.status(400).json({ error: 'Invalid ID.' });
        return;
      }
      const answerText = redactSecrets(sanitizePlainText(req.body?.answerText, 2500));
      const approve = Boolean(req.body?.approve);

      const [updated] = await db
        .update(questionnaireItems)
        .set({
          answerText,
          status: approve ? 'approved' : 'needs_review',
          needsHumanReview: !approve,
          reviewedByEmail: approve ? req.authContext!.email : '',
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(questionnaireItems.id, itemId),
            eq(questionnaireItems.questionnaireId, qId),
            eq(questionnaireItems.orgId, req.orgContext!.orgId)
          )
        )
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Questionnaire item not found.' });
        return;
      }

      res.json({ item: updated });
    }
  );

  // ─── PHASE 5: Compliance Controls, Evidence, Recurring Tasks & Weekly Digest ──
  router.get(
    '/compliance/controls',
    requireAuth,
    requireOrgMembership,
    async (req: AuthRequest, res) => {
      const controls = await db
        .select()
        .from(complianceControls)
        .where(eq(complianceControls.orgId, req.orgContext!.orgId))
        .orderBy(complianceControls.framework, complianceControls.controlCode);
      const evidence = await db
        .select()
        .from(controlEvidence)
        .where(eq(controlEvidence.orgId, req.orgContext!.orgId))
        .orderBy(desc(controlEvidence.createdAt));

      res.json({
        disclaimer:
          'This tracker helps you prepare for SOC 2 and ISO 27001-style audits. It does not certify or guarantee compliance.',
        controls: controls.map((c) => ({
          ...c,
          evidence: evidence.filter((e) => e.controlId === c.id),
        })),
      });
    }
  );

  router.post(
    '/compliance/controls',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req: AuthRequest, res) => {
      const framework = req.body?.framework === 'ISO 27001' ? 'ISO 27001' : 'SOC 2';
      const controlCode = sanitizePlainText(req.body?.controlCode, 32);
      const title = sanitizePlainText(req.body?.title, 160);
      const description = sanitizePlainText(req.body?.description, 600);
      const ownerEmail = sanitizePlainText(req.body?.ownerEmail, 160) || req.authContext!.email;
      const nextReviewDate = sanitizePlainText(req.body?.nextReviewDate, 20) || null;
      if (!controlCode || !title) {
        res.status(400).json({ error: 'Control code and title are required.' });
        return;
      }

      const [control] = await db
        .insert(complianceControls)
        .values({
          orgId: req.orgContext!.orgId,
          framework,
          controlCode,
          title,
          description,
          ownerEmail,
          status: 'not_started',
          nextReviewDate,
          isSample: false,
        })
        .returning();

      await logAuditEvent({
        orgId: req.orgContext!.orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'compliance_control.created',
        resourceType: 'compliance_control',
        resourceId: control.id,
        details: { framework, controlCode },
      });

      res.status(201).json({ control: { ...control, evidence: [] } });
    }
  );

  router.patch(
    '/compliance/controls/:id',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req: AuthRequest, res) => {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid control ID.' });
        return;
      }
      const allowedStatus = ['not_started', 'in_progress', 'evidence_attached', 'ready_for_review'];
      const status = allowedStatus.includes(String(req.body?.status)) ? String(req.body.status) : undefined;
      const ownerEmail = req.body?.ownerEmail !== undefined ? sanitizePlainText(req.body.ownerEmail, 160) : undefined;
      const nextReviewDate =
        req.body?.nextReviewDate !== undefined ? sanitizePlainText(req.body.nextReviewDate, 20) || null : undefined;

      const [updated] = await db
        .update(complianceControls)
        .set({
          ...(status ? { status } : {}),
          ...(ownerEmail !== undefined ? { ownerEmail } : {}),
          ...(nextReviewDate !== undefined ? { nextReviewDate } : {}),
          updatedAt: new Date(),
        })
        .where(
          and(eq(complianceControls.id, id), eq(complianceControls.orgId, req.orgContext!.orgId))
        )
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Control not found.' });
        return;
      }
      res.json({ control: updated });
    }
  );

  router.post(
    '/compliance/controls/:id/evidence',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req: AuthRequest, res) => {
      const controlId = parseIntId(req.params.id);
      if (!controlId) {
        res.status(400).json({ error: 'Invalid control ID.' });
        return;
      }
      const evidenceType = ['document', 'screenshot_note', 'link'].includes(
        String(req.body?.evidenceType)
      )
        ? String(req.body.evidenceType)
        : 'link';
      const title = sanitizePlainText(req.body?.title, 140);
      const contentOrUrl = sanitizePlainText(req.body?.contentOrUrl, 1200);
      if (!title || !contentOrUrl) {
        res.status(400).json({ error: 'Evidence title and note/link are required.' });
        return;
      }
      if (evidenceType === 'link' && !isValidUrlOrEmpty(contentOrUrl)) {
        res.status(400).json({ error: 'Evidence link must start with https:// or http://.' });
        return;
      }

      const [control] = await db
        .select({ id: complianceControls.id })
        .from(complianceControls)
        .where(
          and(
            eq(complianceControls.id, controlId),
            eq(complianceControls.orgId, req.orgContext!.orgId)
          )
        )
        .limit(1);
      if (!control) {
        res.status(404).json({ error: 'Control not found.' });
        return;
      }

      const [ev] = await db
        .insert(controlEvidence)
        .values({
          orgId: req.orgContext!.orgId,
          controlId,
          evidenceType,
          title,
          contentOrUrl,
          addedByEmail: req.authContext!.email,
        })
        .returning();

      await db
        .update(complianceControls)
        .set({ status: 'evidence_attached', updatedAt: new Date() })
        .where(and(eq(complianceControls.id, controlId), eq(complianceControls.orgId, req.orgContext!.orgId)));

      await logAuditEvent({
        orgId: req.orgContext!.orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'compliance_evidence.added',
        resourceType: 'compliance_control',
        resourceId: controlId,
        details: { evidenceType, title },
      });

      res.status(201).json({ evidence: ev });
    }
  );

  router.get('/recurring-tasks', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const tasks = await db
      .select()
      .from(recurringTasks)
      .where(eq(recurringTasks.orgId, req.orgContext!.orgId))
      .orderBy(recurringTasks.dueDate, recurringTasks.id);
    res.json({
      tasks: tasks.map((t) => ({
        ...t,
        checklist: JSON.parse(t.checklistJson || '[]'),
      })),
    });
  });

  router.post(
    '/recurring-tasks',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req: AuthRequest, res) => {
      const taskType = ['access_review', 'offboarding', 'backup_test'].includes(
        String(req.body?.taskType)
      )
        ? String(req.body.taskType)
        : 'access_review';
      const title = sanitizePlainText(req.body?.title, 160);
      const cadence = ['monthly', 'quarterly', 'on_event'].includes(String(req.body?.cadence))
        ? String(req.body.cadence)
        : 'quarterly';
      const ownerEmail = sanitizePlainText(req.body?.ownerEmail, 160) || req.authContext!.email;
      const dueDate = sanitizePlainText(req.body?.dueDate, 20) || null;
      if (!title) {
        res.status(400).json({ error: 'Task title is required.' });
        return;
      }

      const defaultChecklists: Record<string, Array<{ id: string; label: string; done: boolean }>> = {
        access_review: [
          { id: 'export_users', label: 'Export active users across GitHub, cloud, and Commonly', done: false },
          { id: 'flag_stale', label: 'Flag ex-employees and unused accounts (>90 days inactive)', done: false },
          { id: 'revoke_excess', label: 'Revoke unnecessary admin permissions', done: false },
          { id: 'sign_off', label: 'Record manager sign-off date', done: false },
        ],
        offboarding: [
          { id: 'sso', label: 'Disable SSO / identity provider account', done: false },
          { id: 'repos', label: 'Remove from GitHub org & cloud IAM groups', done: false },
          { id: 'tokens', label: 'Rotate shared API keys/secrets accessed by user', done: false },
          { id: 'device', label: 'Confirm company device return/wipe', done: false },
        ],
        backup_test: [
          { id: 'snapshot', label: 'Select latest encrypted production backup snapshot', done: false },
          { id: 'restore', label: 'Restore snapshot into isolated test environment', done: false },
          { id: 'verify', label: 'Run integrity check & note restore duration (RTO)', done: false },
          { id: 'cleanup', label: 'Destroy temporary test database after verification', done: false },
        ],
      };

      const [task] = await db
        .insert(recurringTasks)
        .values({
          orgId: req.orgContext!.orgId,
          taskType,
          title,
          cadence,
          ownerEmail,
          status: 'pending',
          dueDate,
          checklistJson: JSON.stringify(defaultChecklists[taskType]),
          isSample: false,
        })
        .returning();

      res.status(201).json({ task: { ...task, checklist: defaultChecklists[taskType] } });
    }
  );

  router.patch(
    '/recurring-tasks/:id',
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req: AuthRequest, res) => {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid task ID.' });
        return;
      }
      const [existing] = await db
        .select()
        .from(recurringTasks)
        .where(and(eq(recurringTasks.id, id), eq(recurringTasks.orgId, req.orgContext!.orgId)))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Recurring task not found.' });
        return;
      }
      const checklist = Array.isArray(req.body?.checklist)
        ? req.body.checklist.slice(0, 20).map((item: { id?: unknown; label?: unknown; done?: unknown }, i: number) => ({
            id: sanitizePlainText(item?.id, 40) || `step-${i}`,
            label: sanitizePlainText(item?.label, 200),
            done: Boolean(item?.done),
          }))
        : JSON.parse(existing.checklistJson || '[]');
      const allDone = checklist.length > 0 && checklist.every((c: { done: boolean }) => c.done);
      const anyDone = checklist.some((c: { done: boolean }) => c.done);
      const status = allDone ? 'completed' : anyDone ? 'in_progress' : 'pending';

      const [updated] = await db
        .update(recurringTasks)
        .set({
          checklistJson: JSON.stringify(checklist),
          status,
          lastCompletedAt: allDone ? new Date() : existing.lastCompletedAt,
          updatedAt: new Date(),
        })
        .where(and(eq(recurringTasks.id, id), eq(recurringTasks.orgId, req.orgContext!.orgId)))
        .returning();

      res.json({ task: { ...updated, checklist } });
    }
  );

  // Weekly 60-second digest
  router.get('/digest', requireAuth, requireOrgMembership, async (req: AuthRequest, res) => {
    const orgId = req.orgContext!.orgId;
    const overview = await getDashboardOverview(orgId, 'all');
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);
    const findings = await db
      .select()
      .from(securityFindings)
      .where(eq(securityFindings.orgId, orgId));
    const controls = await db
      .select()
      .from(complianceControls)
      .where(eq(complianceControls.orgId, orgId));
    const tasks = await db
      .select()
      .from(recurringTasks)
      .where(eq(recurringTasks.orgId, orgId));

    const newThisWeek = findings.filter((f) => new Date(f.firstDetectedAt) >= weekAgo).length;
    const closedThisWeek = findings.filter((f) => {
      const closed = f.verifiedAt ?? f.fixedAt ?? f.resolvedAt;
      return closed && isClosedFindingStatus(f.status) && new Date(closed) >= weekAgo;
    }).length;
    const openNow = findings.filter((f) => isOpenFindingStatus(f.status));
    const today = new Date().toISOString().slice(0, 10);

    const headline =
      overview.counts.critical > 0
        ? `${overview.counts.critical} critical open risk(s) need attention first.`
        : overview.counts.overdueCount > 0
          ? `${overview.counts.overdueCount} risk(s) are past their SLA due date.`
          : openNow.length === 0
            ? 'No open risks recorded right now.'
            : `${openNow.length} open risk(s), none critical.`;

    res.json({
      generatedAt: new Date().toISOString(),
      periodLabel: `Last 7 days (ending ${today})`,
      headline,
      netChange: newThisWeek - closedThisWeek,
      metrics: {
        newThisWeek,
        closedThisWeek,
        openTotal: openNow.length,
        overdueCount: overview.counts.overdueCount,
        unassignedCount: overview.counts.unassignedCount,
        meanTimeToFixDays: overview.counts.meanTimeToFixDays,
        duplicatesMerged: overview.counts.mergedDuplicatesSaved,
        controlsWithEvidence: controls.filter(
          (c) => c.status === 'evidence_attached' || c.status === 'ready_for_review'
        ).length,
        totalControls: controls.length,
        pendingRecurringTasks: tasks.filter((t) => t.status !== 'completed').length,
      },
      topThreeFixes: overview.topPriorityFindings.slice(0, 3),
      topTeams: overview.topTeamsByOpenRisk.slice(0, 3),
      includesDemoData: overview.counts.demoFindingsCount > 0,
    });
  });

  // Sample data seed & one-click clear (strictly labelled isSample / isDemo)
  router.post(
    '/sample-data/seed',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req: AuthRequest, res) => {
      const orgId = req.orgContext!.orgId;
      const email = req.authContext!.email;
      const nextQuarter = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);

      const existingAns = await db
        .select({ id: answerLibraryEntries.id })
        .from(answerLibraryEntries)
        .where(and(eq(answerLibraryEntries.orgId, orgId), eq(answerLibraryEntries.isSample, true)))
        .limit(1);

      if (existingAns.length === 0) {
        const samples = [
          {
            category: 'Encryption',
            question: 'Is customer data encrypted in transit and at rest?',
            answer: 'Sample answer — verify before sending: Transport uses TLS 1.2+ and managed database storage is encrypted at rest by the cloud provider.',
            sourcePolicy: 'Sample Data Protection Policy',
          },
          {
            category: 'Access Control',
            question: 'Do you enforce role-based access control (RBAC)?',
            answer: 'Sample answer — verify before sending: Workspaces support Admin, Security Lead, Engineer, and Viewer roles enforced server-side on API endpoints.',
            sourcePolicy: 'Sample Access Control Policy',
          },
          {
            category: 'Vulnerability Management',
            question: 'How do you handle exposed secrets or API keys?',
            answer: 'Sample answer — verify before sending: Secrets are redacted before storage and tracked through a rotate, revoke, log-check, and verify playbook.',
            sourcePolicy: 'Sample Incident Response SOP',
          },
        ];
        for (const s of samples) {
          const [e] = await db
            .insert(answerLibraryEntries)
            .values({
              orgId,
              category: s.category,
              question: s.question,
              currentVersion: 1,
              ownerEmail: email,
              reviewByDate: nextQuarter,
              status: 'approved',
              isSample: true,
            })
            .returning();
          await db.insert(answerLibraryVersions).values({
            orgId,
            entryId: e.id,
            version: 1,
            answer: s.answer,
            sourcePolicy: s.sourcePolicy,
            updatedByEmail: email,
          });
        }
      }

      const existingCtrl = await db
        .select({ id: complianceControls.id })
        .from(complianceControls)
        .where(and(eq(complianceControls.orgId, orgId), eq(complianceControls.isSample, true)))
        .limit(1);

      if (existingCtrl.length === 0) {
        await db.insert(complianceControls).values([
          {
            orgId,
            framework: 'SOC 2',
            controlCode: 'CC6.1',
            title: 'Logical access & RBAC enforced',
            description: 'Helps you prepare for access control reviews by tracking roles and least-privilege rules.',
            ownerEmail: email,
            status: 'in_progress',
            nextReviewDate: nextQuarter,
            isSample: true,
          },
          {
            orgId,
            framework: 'SOC 2',
            controlCode: 'CC7.2',
            title: 'Vulnerability scanning & SLA tracking',
            description: 'Helps you prepare for change/risk monitoring expectations with scan history and due dates.',
            ownerEmail: email,
            status: 'not_started',
            nextReviewDate: nextQuarter,
            isSample: true,
          },
          {
            orgId,
            framework: 'ISO 27001',
            controlCode: 'A.5.18',
            title: 'Access rights review & offboarding',
            description: 'Helps you prepare for periodic user access reviews and timely removal of ex-employees.',
            ownerEmail: email,
            status: 'not_started',
            nextReviewDate: nextQuarter,
            isSample: true,
          },
        ]);
      }

      const existingTasks = await db
        .select({ id: recurringTasks.id })
        .from(recurringTasks)
        .where(and(eq(recurringTasks.orgId, orgId), eq(recurringTasks.isSample, true)))
        .limit(1);

      if (existingTasks.length === 0) {
        await db.insert(recurringTasks).values([
          {
            orgId,
            taskType: 'access_review',
            title: 'Quarterly access review (Sample)',
            cadence: 'quarterly',
            ownerEmail: email,
            status: 'pending',
            dueDate: nextQuarter,
            checklistJson: JSON.stringify([
              { id: '1', label: 'Export active accounts', done: false },
              { id: '2', label: 'Remove inactive or departed users', done: false },
            ]),
            isSample: true,
          },
          {
            orgId,
            taskType: 'backup_test',
            title: 'Database restore drill (Sample)',
            cadence: 'quarterly',
            ownerEmail: email,
            status: 'pending',
            dueDate: nextQuarter,
            checklistJson: JSON.stringify([
              { id: '1', label: 'Restore snapshot to staging', done: false },
              { id: '2', label: 'Verify tables and clean up', done: false },
            ]),
            isSample: true,
          },
        ]);
      }

      res.json({ ok: true });
    }
  );

  router.delete(
    '/sample-data',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req: AuthRequest, res) => {
      const orgId = req.orgContext!.orgId;
      await db.delete(securityFindings).where(and(eq(securityFindings.orgId, orgId), eq(securityFindings.isDemo, true)));
      await db.delete(scanJobs).where(and(eq(scanJobs.orgId, orgId), eq(scanJobs.isDemo, true)));
      await db.delete(repositories).where(and(eq(repositories.orgId, orgId), eq(repositories.isDemo, true)));
      await db.delete(githubInstallations).where(and(eq(githubInstallations.orgId, orgId), eq(githubInstallations.isDemo, true)));
      await db.delete(answerLibraryEntries).where(and(eq(answerLibraryEntries.orgId, orgId), eq(answerLibraryEntries.isSample, true)));
      await db.delete(questionnaires).where(and(eq(questionnaires.orgId, orgId), eq(questionnaires.isSample, true)));
      await db.delete(complianceControls).where(and(eq(complianceControls.orgId, orgId), eq(complianceControls.isSample, true)));
      await db.delete(recurringTasks).where(and(eq(recurringTasks.orgId, orgId), eq(recurringTasks.isSample, true)));

      await logAuditEvent({
        orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'sample_data.cleared',
        resourceType: 'organisation',
        resourceId: orgId,
      });

      res.json({ ok: true });
    }
  );

  // ─── PHASE 6: Immutable Audit Log Export, Workspace Export & Delete ───────────
  router.get(
    '/audit-logs/export',
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req: AuthRequest, res) => {
      const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
      const actorFilter = typeof req.query.actor === 'string' ? req.query.actor.trim() : '';
      const conditions = [eq(auditLogs.orgId, req.orgContext!.orgId)];
      if (actionFilter) conditions.push(ilike(auditLogs.action, `%${actionFilter}%`));
      if (actorFilter) conditions.push(ilike(auditLogs.actorEmail, `%${actorFilter}%`));

      const rows = await db
        .select()
        .from(auditLogs)
        .where(and(...conditions))
        .orderBy(desc(auditLogs.createdAt))
        .limit(1000);

      const header = ['ID', 'Timestamp', 'Actor Email', 'Action', 'Resource Type', 'Resource ID', 'Details'];
      const lines = [
        header.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [r.id, r.createdAt.toISOString(), r.actorEmail, r.action, r.resourceType, r.resourceId, r.detailsJson]
            .map(escapeCsvCell)
            .join(',')
        ),
      ];

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="commonly-audit-log-${Date.now()}.csv"`);
      res.send(lines.join('\n'));
    }
  );

  router.get(
    '/workspace/export',
    requireAuth,
    requireOrgMembership,
    requireOrgAdmin,
    async (req: AuthRequest, res) => {
      const orgId = req.orgContext!.orgId;
      const [
        orgRow,
        members,
        repos,
        findings,
        comments,
        accepted,
        answers,
        versions,
        qList,
        qItems,
        controls,
        evidence,
        tasks,
        audit,
        savedReports,
      ] = await Promise.all([
        db.select().from(organisations).where(eq(organisations.id, orgId)),
        db.select().from(organisationMemberships).where(eq(organisationMemberships.orgId, orgId)),
        db.select().from(repositories).where(eq(repositories.orgId, orgId)),
        db.select().from(securityFindings).where(eq(securityFindings.orgId, orgId)),
        db.select().from(findingComments).where(eq(findingComments.orgId, orgId)),
        db.select().from(acceptedRisks).where(eq(acceptedRisks.orgId, orgId)),
        db.select().from(answerLibraryEntries).where(eq(answerLibraryEntries.orgId, orgId)),
        db.select().from(answerLibraryVersions).where(eq(answerLibraryVersions.orgId, orgId)),
        db.select().from(questionnaires).where(eq(questionnaires.orgId, orgId)),
        db.select().from(questionnaireItems).where(eq(questionnaireItems.orgId, orgId)),
        db.select().from(complianceControls).where(eq(complianceControls.orgId, orgId)),
        db.select().from(controlEvidence).where(eq(controlEvidence.orgId, orgId)),
        db.select().from(recurringTasks).where(eq(recurringTasks.orgId, orgId)),
        db.select().from(auditLogs).where(eq(auditLogs.orgId, orgId)).orderBy(desc(auditLogs.createdAt)).limit(2000),
        db.select().from(reports).where(eq(reports.orgId, orgId)),
      ]);

      await logAuditEvent({
        orgId,
        actorUserId: req.authContext!.userId,
        actorEmail: req.authContext!.email,
        action: 'workspace.exported',
        resourceType: 'organisation',
        resourceId: orgId,
      });

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="commonly-workspace-export-${orgId}.json"`);
      res.json({
        exportedAt: new Date().toISOString(),
        organisation: orgRow[0] ?? null,
        members,
        repositories: repos,
        findings,
        comments,
        acceptedRisks: accepted,
        answerLibraryEntries: answers,
        answerLibraryVersions: versions,
        questionnaires: qList,
        questionnaireItems: qItems,
        complianceControls: controls,
        controlEvidence: evidence,
        recurringTasks: tasks,
        auditLogs: audit,
        reports: savedReports,
      });
    }
  );

  router.delete(
    '/workspace',
    requireAuth,
    requireOrgMembership,
    requireOrgAdmin,
    async (req: AuthRequest, res) => {
      const orgId = req.orgContext!.orgId;
      const confirmName = sanitizePlainText(req.body?.confirmName, 140);
      if (confirmName !== req.orgContext!.orgName) {
        res.status(400).json({
          error: `Type the exact workspace name ("${req.orgContext!.orgName}") to confirm permanent deletion.`,
        });
        return;
      }

      // Cascade delete handles child tables cleanly
      await db.delete(organisations).where(eq(organisations.id, orgId));
      await db
        .update(users)
        .set({ activeOrgId: null, updatedAt: new Date() })
        .where(eq(users.activeOrgId, orgId));

      res.json({ ok: true, deletedOrgId: orgId });
    }
  );
}
