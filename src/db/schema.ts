import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    username: text('username'),
    displayName: text('display_name').notNull().default(''),
    jobTitle: text('job_title').notNull().default('Engineer'),
    bio: text('bio').notNull().default(''),
    phoneNumber: text('phone_number').notNull().default(''),
    avatarColor: text('avatar_color').notNull().default('#E11D48'),
    profileCompleted: boolean('profile_completed').notNull().default(false),
    activeOrgId: integer('active_org_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('uq_users_username').on(t.username)]
);

export const organisations = pgTable('organisations', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  industry: text('industry').notNull().default('SaaS / Software'),
  sizeBand: text('size_band').notNull().default('11-50'),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  settingsJson: text('settings_json').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const organisationMemberships = pgTable(
  'organisation_memberships',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    invitedEmail: text('invited_email').notNull(),
    role: text('role').notNull().default('developer'), // 'admin' | 'developer'
    permissionsJson: text('permissions_json').notNull().default('[]'),
    status: text('status').notNull().default('active'), // 'active' | 'invited'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_org_members_org').on(t.orgId),
    index('idx_org_members_user').on(t.userId),
    uniqueIndex('uq_org_member_email').on(t.orgId, t.invitedEmail),
  ]
);

export const githubInstallations = pgTable(
  'github_installations',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    installationId: text('installation_id').notNull(),
    accountLogin: text('account_login').notNull(),
    accountType: text('account_type').notNull().default('Organization'),
    permissionsJson: text('permissions_json').notNull().default('{}'),
    webhookVerifiedAt: timestamp('webhook_verified_at'),
    status: text('status').notNull().default('demo'), // 'connected' | 'disconnected' | 'demo'
    isDemo: boolean('is_demo').notNull().default(false),
    connectedByUserId: integer('connected_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_gh_inst_org').on(t.orgId)]
);

export const repositories = pgTable(
  'repositories',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    installationId: integer('installation_id').references(() => githubInstallations.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    fullName: text('full_name').notNull(),
    defaultBranch: text('default_branch').notNull().default('main'),
    visibility: text('visibility').notNull().default('private'),
    environment: text('environment').notNull().default('production'), // 'production' | 'staging' | 'internal'
    internetExposed: boolean('internet_exposed').notNull().default(true),
    businessCriticality: text('business_criticality').notNull().default('high'), // 'critical' | 'high' | 'medium' | 'low'
    isDemo: boolean('is_demo').notNull().default(false),
    status: text('status').notNull().default('active'), // 'active' | 'disconnected'
    lastScanAt: timestamp('last_scan_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_repos_org').on(t.orgId),
    uniqueIndex('uq_repos_org_fullname').on(t.orgId, t.fullName),
  ]
);

export const scanJobs = pgTable(
  'scan_jobs',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    repositoryId: integer('repository_id')
      .notNull()
      .references(() => repositories.id, { onDelete: 'cascade' }),
    scanner: text('scanner').notNull().default('combined'), // 'trivy' | 'osv-scanner' | 'combined'
    status: text('status').notNull().default('queued'), // 'queued' | 'running' | 'completed' | 'failed'
    trigger: text('trigger').notNull().default('manual'), // 'manual' | 'webhook' | 'demo'
    isDemo: boolean('is_demo').notNull().default(false),
    startedAt: timestamp('started_at'),
    completedAt: timestamp('completed_at'),
    durationMs: integer('duration_ms'),
    summaryJson: text('summary_json').notNull().default('{}'),
    errorMessage: text('error_message'),
    createdByUserId: integer('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_scans_org').on(t.orgId),
    index('idx_scans_repo').on(t.repositoryId),
  ]
);

export const scanResults = pgTable(
  'scan_results',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    scanJobId: integer('scan_job_id')
      .notNull()
      .references(() => scanJobs.id, { onDelete: 'cascade' }),
    repositoryId: integer('repository_id')
      .notNull()
      .references(() => repositories.id, { onDelete: 'cascade' }),
    scanner: text('scanner').notNull(), // 'trivy' | 'osv-scanner'
    rawSummaryJson: text('raw_summary_json').notNull().default('{}'),
    findingsCount: integer('findings_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_scan_results_org').on(t.orgId),
    index('idx_scan_results_job').on(t.scanJobId),
  ]
);

export const securityFindings = pgTable(
  'security_findings',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    repositoryId: integer('repository_id')
      .notNull()
      .references(() => repositories.id, { onDelete: 'cascade' }),
    findingCode: text('finding_code').notNull(),
    fingerprint: text('fingerprint').notNull(),
    sourceScanner: text('source_scanner').notNull(), // 'trivy' | 'osv-scanner'
    findingType: text('finding_type').notNull(), // 'vulnerability' | 'secret' | 'misconfiguration'
    title: text('title').notNull(),
    severity: text('severity').notNull(), // 'critical' | 'high' | 'medium' | 'low'
    cveId: text('cve_id'),
    advisoryUrl: text('advisory_url'),
    packageOrFile: text('package_or_file').notNull(),
    installedVersion: text('installed_version'),
    fixedVersion: text('fixed_version'),
    description: text('description').notNull(),
    redactedEvidence: text('redacted_evidence').notNull(),
    remediation: text('remediation').notNull(),
    exploitAvailable: boolean('exploit_available').notNull().default(false),
    activelyExploited: boolean('actively_exploited').notNull().default(false),
    priorityScore: integer('priority_score').notNull().default(50),
    priorityBucket: text('priority_bucket').notNull().default('P2 Scheduled'),
    priorityAction: text('priority_action').notNull().default('Schedule remediation'),
    priorityReasonsJson: text('priority_reasons_json').notNull().default('[]'),
    status: text('status').notNull().default('open'), // 'open' | 'in_progress' | 'resolved' | 'accepted_risk'
    assigneeUserId: integer('assignee_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    dueDate: text('due_date'),
    isDemo: boolean('is_demo').notNull().default(false),
    firstDetectedAt: timestamp('first_detected_at').defaultNow().notNull(),
    lastDetectedAt: timestamp('last_detected_at').defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_findings_org_sev').on(t.orgId, t.severity),
    index('idx_findings_org_status').on(t.orgId, t.status),
    index('idx_findings_repo').on(t.repositoryId),
    uniqueIndex('uq_finding_org_fp').on(t.orgId, t.fingerprint),
  ]
);

export const findingOccurrences = pgTable(
  'finding_occurrences',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    findingId: integer('finding_id')
      .notNull()
      .references(() => securityFindings.id, { onDelete: 'cascade' }),
    scanJobId: integer('scan_job_id')
      .notNull()
      .references(() => scanJobs.id, { onDelete: 'cascade' }),
    filePath: text('file_path').notNull(),
    lineNumber: integer('line_number'),
    snippetRedacted: text('snippet_redacted').notNull().default(''),
    detectedAt: timestamp('detected_at').defaultNow().notNull(),
  },
  (t) => [index('idx_occ_finding').on(t.findingId), index('idx_occ_org').on(t.orgId)]
);

export const findingAssignments = pgTable(
  'finding_assignments',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    findingId: integer('finding_id')
      .notNull()
      .references(() => securityFindings.id, { onDelete: 'cascade' }),
    assigneeUserId: integer('assignee_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assignedByUserId: integer('assigned_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    dueDate: text('due_date'),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_assign_finding').on(t.findingId), index('idx_assign_org').on(t.orgId)]
);

export const findingComments = pgTable(
  'finding_comments',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    findingId: integer('finding_id')
      .notNull()
      .references(() => securityFindings.id, { onDelete: 'cascade' }),
    authorUserId: integer('author_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    authorEmail: text('author_email').notNull().default(''),
    body: text('body').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_comments_finding').on(t.findingId), index('idx_comments_org').on(t.orgId)]
);

export const acceptedRisks = pgTable(
  'accepted_risks',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    findingId: integer('finding_id')
      .notNull()
      .references(() => securityFindings.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    approvedByUserId: integer('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    approvedByEmail: text('approved_by_email').notNull().default(''),
    expiresAt: text('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_acc_risk_finding').on(t.findingId), index('idx_acc_risk_org').on(t.orgId)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    actorUserId: integer('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    actorEmail: text('actor_email').notNull().default('system'),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull(),
    detailsJson: text('details_json').notNull().default('{}'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_audit_org_time').on(t.orgId, t.createdAt)]
);

export const reports = pgTable(
  'reports',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    reportType: text('report_type').notNull().default('executive'),
    includesDemo: boolean('includes_demo').notNull().default(false),
    snapshotJson: text('snapshot_json').notNull().default('{}'),
    createdByUserId: integer('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_reports_org').on(t.orgId)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    severity: text('severity').notNull().default('info'),
    read: boolean('read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_notif_org').on(t.orgId), index('idx_notif_user').on(t.userId)]
);

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(organisationMemberships),
  assignedFindings: many(securityFindings),
}));

export const organisationsRelations = relations(organisations, ({ many }) => ({
  memberships: many(organisationMemberships),
  repositories: many(repositories),
  findings: many(securityFindings),
  scanJobs: many(scanJobs),
  auditLogs: many(auditLogs),
  reports: many(reports),
}));
