import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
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
    role: text('role').notNull().default('engineer'), // 'admin' | 'security_lead' | 'engineer' | 'viewer' (legacy 'developer' mapped to 'engineer')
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
  (t) => [
    index('idx_gh_inst_org').on(t.orgId),
    uniqueIndex('uq_gh_inst_real_id').on(t.installationId).where(sql`${t.isDemo} = false`),
  ]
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
    branch: text('branch'),
    isComplete: boolean('is_complete').notNull().default(false),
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
    status: text('status').notNull().default('open'), // 'open' | 'in_progress' | 'fixed' | 'verified' | 'accepted_risk' (legacy 'resolved')
    assigneeUserId: integer('assignee_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    team: text('team').notNull().default(''),
    dedupeKey: text('dedupe_key').notNull().default(''),
    mergedCount: integer('merged_count').notNull().default(1),
    slaPolicyDays: integer('sla_policy_days'),
    escalatedAt: timestamp('escalated_at'),
    escalatedToEmail: text('escalated_to_email').notNull().default(''),
    dueDate: text('due_date'),
    branch: text('branch'),
    isDemo: boolean('is_demo').notNull().default(false),
    rotationConfirmedAt: timestamp('rotation_confirmed_at'),
    rotationConfirmedByUserId: integer('rotation_confirmed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    firstDetectedAt: timestamp('first_detected_at').defaultNow().notNull(),
    lastDetectedAt: timestamp('last_detected_at').defaultNow().notNull(),
    fixedAt: timestamp('fixed_at'),
    verifiedAt: timestamp('verified_at'),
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

export const savedRiskViews = pgTable(
  'saved_risk_views',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    filtersJson: text('filters_json').notNull().default('{}'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_saved_views_org').on(t.orgId, t.userId)]
);

export const playbookRuns = pgTable(
  'playbook_runs',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    findingId: integer('finding_id')
      .notNull()
      .references(() => securityFindings.id, { onDelete: 'cascade' }),
    playbookType: text('playbook_type').notNull(), // 'exposed_secret' | 'dependency_upgrade' | 'public_storage_bucket'
    stepsJson: text('steps_json').notNull().default('[]'),
    ticketStubJson: text('ticket_stub_json').notNull().default('{}'),
    startedByEmail: text('started_by_email').notNull().default(''),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_playbook_org_finding').on(t.orgId, t.findingId),
    uniqueIndex('uq_playbook_finding_type').on(t.findingId, t.playbookType),
  ]
);

export const answerLibraryEntries = pgTable(
  'answer_library_entries',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    category: text('category').notNull().default('General Security'),
    question: text('question').notNull(),
    currentVersion: integer('current_version').notNull().default(1),
    ownerEmail: text('owner_email').notNull().default(''),
    reviewByDate: text('review_by_date'),
    status: text('status').notNull().default('approved'), // 'approved' | 'draft' | 'needs_review'
    isSample: boolean('is_sample').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_ans_lib_org').on(t.orgId)]
);

export const answerLibraryVersions = pgTable(
  'answer_library_versions',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    entryId: integer('entry_id')
      .notNull()
      .references(() => answerLibraryEntries.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    answer: text('answer').notNull(),
    sourcePolicy: text('source_policy').notNull().default(''),
    updatedByEmail: text('updated_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_ans_ver_entry').on(t.entryId)]
);

export const questionnaires = pgTable(
  'questionnaires',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    sourceName: text('source_name').notNull().default('Pasted questions'),
    createdByEmail: text('created_by_email').notNull().default(''),
    isSample: boolean('is_sample').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_questionnaires_org').on(t.orgId)]
);

export const questionnaireItems = pgTable(
  'questionnaire_items',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    questionnaireId: integer('questionnaire_id')
      .notNull()
      .references(() => questionnaires.id, { onDelete: 'cascade' }),
    questionText: text('question_text').notNull(),
    answerText: text('answer_text').notNull().default(''),
    sourceEntryId: integer('source_entry_id').references(() => answerLibraryEntries.id, {
      onDelete: 'set null',
    }),
    sourceLabel: text('source_label').notNull().default(''),
    confidence: integer('confidence').notNull().default(0), // 0..100
    needsHumanReview: boolean('needs_human_review').notNull().default(true),
    status: text('status').notNull().default('needs_review'), // 'matched' | 'needs_review' | 'approved'
    reviewedByEmail: text('reviewed_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_q_items_questionnaire').on(t.questionnaireId)]
);

export const complianceControls = pgTable(
  'compliance_controls',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    framework: text('framework').notNull().default('SOC 2'), // 'SOC 2' | 'ISO 27001'
    controlCode: text('control_code').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    ownerEmail: text('owner_email').notNull().default(''),
    status: text('status').notNull().default('not_started'), // 'not_started' | 'in_progress' | 'evidence_attached' | 'ready_for_review'
    nextReviewDate: text('next_review_date'),
    isSample: boolean('is_sample').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_controls_org').on(t.orgId)]
);

export const controlEvidence = pgTable(
  'control_evidence',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    controlId: integer('control_id')
      .notNull()
      .references(() => complianceControls.id, { onDelete: 'cascade' }),
    evidenceType: text('evidence_type').notNull().default('link'), // 'document' | 'screenshot_note' | 'link'
    title: text('title').notNull(),
    contentOrUrl: text('content_or_url').notNull(),
    addedByEmail: text('added_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_evidence_control').on(t.controlId)]
);

export const recurringTasks = pgTable(
  'recurring_tasks',
  {
    id: serial('id').primaryKey(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    taskType: text('task_type').notNull().default('access_review'), // 'access_review' | 'offboarding' | 'backup_test'
    title: text('title').notNull(),
    cadence: text('cadence').notNull().default('quarterly'), // 'monthly' | 'quarterly' | 'on_event'
    ownerEmail: text('owner_email').notNull().default(''),
    status: text('status').notNull().default('pending'), // 'pending' | 'in_progress' | 'completed'
    dueDate: text('due_date'),
    checklistJson: text('checklist_json').notNull().default('[]'),
    lastCompletedAt: timestamp('last_completed_at'),
    isSample: boolean('is_sample').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_recurring_org').on(t.orgId)]
);

export const usageCounters = pgTable(
  'usage_counters',
  {
    bucketKey: text('bucket_key').notNull(),
    windowDate: text('window_date').notNull(), // UTC YYYY-MM-DD
    count: integer('count').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.bucketKey, t.windowDate] })]
);

export const webhookDeliveries = pgTable('webhook_deliveries', {
  deliveryId: text('delivery_id').primaryKey(),
  event: text('event').notNull(),
  receivedAt: timestamp('received_at').defaultNow().notNull(),
});

export const githubOauthStates = pgTable(
  'github_oauth_states',
  {
    nonce: text('nonce').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_gh_oauth_state_org').on(t.orgId)]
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
