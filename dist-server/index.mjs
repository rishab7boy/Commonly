var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server.ts
import "dotenv/config";
import express2 from "express";
import fs2 from "fs";
import path2 from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI as GoogleGenAI3 } from "@google/genai";

// src/routes/securityRoutes.ts
import express, { Router } from "express";
import { randomBytes as randomBytes2 } from "node:crypto";
import { and as and7, desc as desc4, eq as eq7, gt, isNull, sql as sql5 } from "drizzle-orm";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  acceptedRisks: () => acceptedRisks,
  answerLibraryEntries: () => answerLibraryEntries,
  answerLibraryVersions: () => answerLibraryVersions,
  auditLogs: () => auditLogs,
  complianceControls: () => complianceControls,
  controlEvidence: () => controlEvidence,
  findingAssignments: () => findingAssignments,
  findingComments: () => findingComments,
  findingOccurrences: () => findingOccurrences,
  githubInstallations: () => githubInstallations,
  githubOauthStates: () => githubOauthStates,
  notifications: () => notifications,
  organisationMemberships: () => organisationMemberships,
  organisations: () => organisations,
  organisationsRelations: () => organisationsRelations,
  playbookRuns: () => playbookRuns,
  questionnaireItems: () => questionnaireItems,
  questionnaires: () => questionnaires,
  recurringTasks: () => recurringTasks,
  reports: () => reports,
  repositories: () => repositories,
  savedRiskViews: () => savedRiskViews,
  scanJobs: () => scanJobs,
  scanResults: () => scanResults,
  securityFindings: () => securityFindings,
  usageCounters: () => usageCounters,
  users: () => users,
  usersRelations: () => usersRelations,
  webhookDeliveries: () => webhookDeliveries
});
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex
} from "drizzle-orm/pg-core";
var users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    uid: text("uid").notNull().unique(),
    email: text("email").notNull(),
    username: text("username"),
    displayName: text("display_name").notNull().default(""),
    jobTitle: text("job_title").notNull().default("Engineer"),
    bio: text("bio").notNull().default(""),
    phoneNumber: text("phone_number").notNull().default(""),
    avatarColor: text("avatar_color").notNull().default("#E11D48"),
    profileCompleted: boolean("profile_completed").notNull().default(false),
    activeOrgId: integer("active_org_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (t) => [uniqueIndex("uq_users_username").on(t.username)]
);
var organisations = pgTable("organisations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  industry: text("industry").notNull().default("SaaS / Software"),
  sizeBand: text("size_band").notNull().default("11-50"),
  onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
  settingsJson: text("settings_json").notNull().default("{}"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var organisationMemberships = pgTable(
  "organisation_memberships",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
    invitedEmail: text("invited_email").notNull(),
    role: text("role").notNull().default("engineer"),
    // 'admin' | 'security_lead' | 'engineer' | 'viewer' (legacy 'developer' mapped to 'engineer')
    permissionsJson: text("permissions_json").notNull().default("[]"),
    status: text("status").notNull().default("active"),
    // 'active' | 'invited'
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (t) => [
    index("idx_org_members_org").on(t.orgId),
    index("idx_org_members_user").on(t.userId),
    uniqueIndex("uq_org_member_email").on(t.orgId, t.invitedEmail)
  ]
);
var githubInstallations = pgTable(
  "github_installations",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    installationId: text("installation_id").notNull(),
    accountLogin: text("account_login").notNull(),
    accountType: text("account_type").notNull().default("Organization"),
    permissionsJson: text("permissions_json").notNull().default("{}"),
    webhookVerifiedAt: timestamp("webhook_verified_at"),
    status: text("status").notNull().default("demo"),
    // 'connected' | 'disconnected' | 'demo'
    isDemo: boolean("is_demo").notNull().default(false),
    connectedByUserId: integer("connected_by_user_id").references(() => users.id, {
      onDelete: "set null"
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (t) => [
    index("idx_gh_inst_org").on(t.orgId),
    uniqueIndex("uq_gh_inst_real_id").on(t.installationId).where(sql`${t.isDemo} = false`)
  ]
);
var repositories = pgTable(
  "repositories",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    installationId: integer("installation_id").references(() => githubInstallations.id, {
      onDelete: "set null"
    }),
    name: text("name").notNull(),
    fullName: text("full_name").notNull(),
    defaultBranch: text("default_branch").notNull().default("main"),
    visibility: text("visibility").notNull().default("private"),
    environment: text("environment").notNull().default("production"),
    // 'production' | 'staging' | 'internal'
    internetExposed: boolean("internet_exposed").notNull().default(true),
    businessCriticality: text("business_criticality").notNull().default("high"),
    // 'critical' | 'high' | 'medium' | 'low'
    isDemo: boolean("is_demo").notNull().default(false),
    status: text("status").notNull().default("active"),
    // 'active' | 'disconnected'
    lastScanAt: timestamp("last_scan_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (t) => [
    index("idx_repos_org").on(t.orgId),
    uniqueIndex("uq_repos_org_fullname").on(t.orgId, t.fullName)
  ]
);
var scanJobs = pgTable(
  "scan_jobs",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    repositoryId: integer("repository_id").notNull().references(() => repositories.id, { onDelete: "cascade" }),
    scanner: text("scanner").notNull().default("combined"),
    // 'trivy' | 'osv-scanner' | 'combined'
    status: text("status").notNull().default("queued"),
    // 'queued' | 'running' | 'completed' | 'failed'
    trigger: text("trigger").notNull().default("manual"),
    // 'manual' | 'webhook' | 'demo'
    branch: text("branch"),
    isComplete: boolean("is_complete").notNull().default(false),
    isDemo: boolean("is_demo").notNull().default(false),
    startedAt: timestamp("started_at"),
    completedAt: timestamp("completed_at"),
    durationMs: integer("duration_ms"),
    summaryJson: text("summary_json").notNull().default("{}"),
    errorMessage: text("error_message"),
    createdByUserId: integer("created_by_user_id").references(() => users.id, {
      onDelete: "set null"
    }),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [
    index("idx_scans_org").on(t.orgId),
    index("idx_scans_repo").on(t.repositoryId)
  ]
);
var scanResults = pgTable(
  "scan_results",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    scanJobId: integer("scan_job_id").notNull().references(() => scanJobs.id, { onDelete: "cascade" }),
    repositoryId: integer("repository_id").notNull().references(() => repositories.id, { onDelete: "cascade" }),
    scanner: text("scanner").notNull(),
    // 'trivy' | 'osv-scanner'
    rawSummaryJson: text("raw_summary_json").notNull().default("{}"),
    findingsCount: integer("findings_count").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [
    index("idx_scan_results_org").on(t.orgId),
    index("idx_scan_results_job").on(t.scanJobId)
  ]
);
var securityFindings = pgTable(
  "security_findings",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    repositoryId: integer("repository_id").notNull().references(() => repositories.id, { onDelete: "cascade" }),
    findingCode: text("finding_code").notNull(),
    fingerprint: text("fingerprint").notNull(),
    sourceScanner: text("source_scanner").notNull(),
    // 'trivy' | 'osv-scanner'
    findingType: text("finding_type").notNull(),
    // 'vulnerability' | 'secret' | 'misconfiguration'
    title: text("title").notNull(),
    severity: text("severity").notNull(),
    // 'critical' | 'high' | 'medium' | 'low'
    cveId: text("cve_id"),
    advisoryUrl: text("advisory_url"),
    packageOrFile: text("package_or_file").notNull(),
    installedVersion: text("installed_version"),
    fixedVersion: text("fixed_version"),
    description: text("description").notNull(),
    redactedEvidence: text("redacted_evidence").notNull(),
    remediation: text("remediation").notNull(),
    exploitAvailable: boolean("exploit_available").notNull().default(false),
    activelyExploited: boolean("actively_exploited").notNull().default(false),
    priorityScore: integer("priority_score").notNull().default(50),
    priorityBucket: text("priority_bucket").notNull().default("P2 Scheduled"),
    priorityAction: text("priority_action").notNull().default("Schedule remediation"),
    priorityReasonsJson: text("priority_reasons_json").notNull().default("[]"),
    status: text("status").notNull().default("open"),
    // 'open' | 'in_progress' | 'fixed' | 'verified' | 'accepted_risk' (legacy 'resolved')
    assigneeUserId: integer("assignee_user_id").references(() => users.id, {
      onDelete: "set null"
    }),
    team: text("team").notNull().default(""),
    dedupeKey: text("dedupe_key").notNull().default(""),
    mergedCount: integer("merged_count").notNull().default(1),
    slaPolicyDays: integer("sla_policy_days"),
    escalatedAt: timestamp("escalated_at"),
    escalatedToEmail: text("escalated_to_email").notNull().default(""),
    dueDate: text("due_date"),
    branch: text("branch"),
    isDemo: boolean("is_demo").notNull().default(false),
    rotationConfirmedAt: timestamp("rotation_confirmed_at"),
    rotationConfirmedByUserId: integer("rotation_confirmed_by_user_id").references(() => users.id, {
      onDelete: "set null"
    }),
    firstDetectedAt: timestamp("first_detected_at").defaultNow().notNull(),
    lastDetectedAt: timestamp("last_detected_at").defaultNow().notNull(),
    fixedAt: timestamp("fixed_at"),
    verifiedAt: timestamp("verified_at"),
    resolvedAt: timestamp("resolved_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (t) => [
    index("idx_findings_org_sev").on(t.orgId, t.severity),
    index("idx_findings_org_status").on(t.orgId, t.status),
    index("idx_findings_repo").on(t.repositoryId),
    uniqueIndex("uq_finding_org_fp").on(t.orgId, t.fingerprint)
  ]
);
var findingOccurrences = pgTable(
  "finding_occurrences",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    findingId: integer("finding_id").notNull().references(() => securityFindings.id, { onDelete: "cascade" }),
    scanJobId: integer("scan_job_id").notNull().references(() => scanJobs.id, { onDelete: "cascade" }),
    filePath: text("file_path").notNull(),
    lineNumber: integer("line_number"),
    snippetRedacted: text("snippet_redacted").notNull().default(""),
    detectedAt: timestamp("detected_at").defaultNow().notNull()
  },
  (t) => [index("idx_occ_finding").on(t.findingId), index("idx_occ_org").on(t.orgId)]
);
var findingAssignments = pgTable(
  "finding_assignments",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    findingId: integer("finding_id").notNull().references(() => securityFindings.id, { onDelete: "cascade" }),
    assigneeUserId: integer("assignee_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    assignedByUserId: integer("assigned_by_user_id").references(() => users.id, {
      onDelete: "set null"
    }),
    dueDate: text("due_date"),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [index("idx_assign_finding").on(t.findingId), index("idx_assign_org").on(t.orgId)]
);
var findingComments = pgTable(
  "finding_comments",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    findingId: integer("finding_id").notNull().references(() => securityFindings.id, { onDelete: "cascade" }),
    authorUserId: integer("author_user_id").references(() => users.id, {
      onDelete: "set null"
    }),
    authorEmail: text("author_email").notNull().default(""),
    body: text("body").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [index("idx_comments_finding").on(t.findingId), index("idx_comments_org").on(t.orgId)]
);
var acceptedRisks = pgTable(
  "accepted_risks",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    findingId: integer("finding_id").notNull().references(() => securityFindings.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    approvedByUserId: integer("approved_by_user_id").references(() => users.id, {
      onDelete: "set null"
    }),
    approvedByEmail: text("approved_by_email").notNull().default(""),
    expiresAt: text("expires_at"),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [index("idx_acc_risk_finding").on(t.findingId), index("idx_acc_risk_org").on(t.orgId)]
);
var auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    actorUserId: integer("actor_user_id").references(() => users.id, {
      onDelete: "set null"
    }),
    actorEmail: text("actor_email").notNull().default("system"),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    detailsJson: text("details_json").notNull().default("{}"),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [index("idx_audit_org_time").on(t.orgId, t.createdAt)]
);
var reports = pgTable(
  "reports",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    reportType: text("report_type").notNull().default("executive"),
    includesDemo: boolean("includes_demo").notNull().default(false),
    snapshotJson: text("snapshot_json").notNull().default("{}"),
    createdByUserId: integer("created_by_user_id").references(() => users.id, {
      onDelete: "set null"
    }),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [index("idx_reports_org").on(t.orgId)]
);
var notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    severity: text("severity").notNull().default("info"),
    read: boolean("read").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [index("idx_notif_org").on(t.orgId), index("idx_notif_user").on(t.userId)]
);
var savedRiskViews = pgTable(
  "saved_risk_views",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    filtersJson: text("filters_json").notNull().default("{}"),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [index("idx_saved_views_org").on(t.orgId, t.userId)]
);
var playbookRuns = pgTable(
  "playbook_runs",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    findingId: integer("finding_id").notNull().references(() => securityFindings.id, { onDelete: "cascade" }),
    playbookType: text("playbook_type").notNull(),
    // 'exposed_secret' | 'dependency_upgrade' | 'public_storage_bucket'
    stepsJson: text("steps_json").notNull().default("[]"),
    ticketStubJson: text("ticket_stub_json").notNull().default("{}"),
    startedByEmail: text("started_by_email").notNull().default(""),
    completedAt: timestamp("completed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (t) => [
    index("idx_playbook_org_finding").on(t.orgId, t.findingId),
    uniqueIndex("uq_playbook_finding_type").on(t.findingId, t.playbookType)
  ]
);
var answerLibraryEntries = pgTable(
  "answer_library_entries",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    category: text("category").notNull().default("General Security"),
    question: text("question").notNull(),
    currentVersion: integer("current_version").notNull().default(1),
    ownerEmail: text("owner_email").notNull().default(""),
    reviewByDate: text("review_by_date"),
    status: text("status").notNull().default("approved"),
    // 'approved' | 'draft' | 'needs_review'
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (t) => [index("idx_ans_lib_org").on(t.orgId)]
);
var answerLibraryVersions = pgTable(
  "answer_library_versions",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    entryId: integer("entry_id").notNull().references(() => answerLibraryEntries.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    answer: text("answer").notNull(),
    sourcePolicy: text("source_policy").notNull().default(""),
    updatedByEmail: text("updated_by_email").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [index("idx_ans_ver_entry").on(t.entryId)]
);
var questionnaires = pgTable(
  "questionnaires",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    sourceName: text("source_name").notNull().default("Pasted questions"),
    createdByEmail: text("created_by_email").notNull().default(""),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [index("idx_questionnaires_org").on(t.orgId)]
);
var questionnaireItems = pgTable(
  "questionnaire_items",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    questionnaireId: integer("questionnaire_id").notNull().references(() => questionnaires.id, { onDelete: "cascade" }),
    questionText: text("question_text").notNull(),
    answerText: text("answer_text").notNull().default(""),
    sourceEntryId: integer("source_entry_id").references(() => answerLibraryEntries.id, {
      onDelete: "set null"
    }),
    sourceLabel: text("source_label").notNull().default(""),
    confidence: integer("confidence").notNull().default(0),
    // 0..100
    needsHumanReview: boolean("needs_human_review").notNull().default(true),
    status: text("status").notNull().default("needs_review"),
    // 'matched' | 'needs_review' | 'approved'
    reviewedByEmail: text("reviewed_by_email").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (t) => [index("idx_q_items_questionnaire").on(t.questionnaireId)]
);
var complianceControls = pgTable(
  "compliance_controls",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    framework: text("framework").notNull().default("SOC 2"),
    // 'SOC 2' | 'ISO 27001'
    controlCode: text("control_code").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    ownerEmail: text("owner_email").notNull().default(""),
    status: text("status").notNull().default("not_started"),
    // 'not_started' | 'in_progress' | 'evidence_attached' | 'ready_for_review'
    nextReviewDate: text("next_review_date"),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (t) => [index("idx_controls_org").on(t.orgId)]
);
var controlEvidence = pgTable(
  "control_evidence",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    controlId: integer("control_id").notNull().references(() => complianceControls.id, { onDelete: "cascade" }),
    evidenceType: text("evidence_type").notNull().default("link"),
    // 'document' | 'screenshot_note' | 'link'
    title: text("title").notNull(),
    contentOrUrl: text("content_or_url").notNull(),
    addedByEmail: text("added_by_email").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [index("idx_evidence_control").on(t.controlId)]
);
var recurringTasks = pgTable(
  "recurring_tasks",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    taskType: text("task_type").notNull().default("access_review"),
    // 'access_review' | 'offboarding' | 'backup_test'
    title: text("title").notNull(),
    cadence: text("cadence").notNull().default("quarterly"),
    // 'monthly' | 'quarterly' | 'on_event'
    ownerEmail: text("owner_email").notNull().default(""),
    status: text("status").notNull().default("pending"),
    // 'pending' | 'in_progress' | 'completed'
    dueDate: text("due_date"),
    checklistJson: text("checklist_json").notNull().default("[]"),
    lastCompletedAt: timestamp("last_completed_at"),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (t) => [index("idx_recurring_org").on(t.orgId)]
);
var usageCounters = pgTable(
  "usage_counters",
  {
    bucketKey: text("bucket_key").notNull(),
    windowDate: text("window_date").notNull(),
    // UTC YYYY-MM-DD
    count: integer("count").notNull().default(0),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (t) => [primaryKey({ columns: [t.bucketKey, t.windowDate] })]
);
var webhookDeliveries = pgTable("webhook_deliveries", {
  deliveryId: text("delivery_id").primaryKey(),
  event: text("event").notNull(),
  receivedAt: timestamp("received_at").defaultNow().notNull()
});
var githubOauthStates = pgTable(
  "github_oauth_states",
  {
    nonce: text("nonce").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    orgId: integer("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (t) => [index("idx_gh_oauth_state_org").on(t.orgId)]
);
var usersRelations = relations(users, ({ many }) => ({
  memberships: many(organisationMemberships),
  assignedFindings: many(securityFindings)
}));
var organisationsRelations = relations(organisations, ({ many }) => ({
  memberships: many(organisationMemberships),
  repositories: many(repositories),
  findings: many(securityFindings),
  scanJobs: many(scanJobs),
  auditLogs: many(auditLogs),
  reports: many(reports)
}));

// src/db/index.ts
var TRANSIENT_PG_CODES = /* @__PURE__ */ new Set([
  "ECONNRESET",
  "EPIPE",
  "ETIMEDOUT",
  "ENOENT",
  "ECONNREFUSED",
  "EAGAIN",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "57P01",
  // admin_shutdown
  "57P02",
  // crash_shutdown
  "57P03",
  // cannot_connect_now
  "57P04",
  // database_dropped / restarting transition
  "08000",
  // connection_exception
  "08001",
  // sqlclient_unable_to_establish_sqlconnection
  "08003",
  // connection_does_not_exist
  "08004",
  // sqlserver_rejected_establishment_of_sqlconnection
  "08006",
  // connection_failure
  "08007",
  // transaction_resolution_unknown
  "40001",
  // serialization_failure
  "40P01"
  // deadlock_detected
]);
function isTransientDbError(err) {
  if (!err || typeof err !== "object") return false;
  const rec = err;
  const code = typeof rec.code === "string" ? rec.code : "";
  if (code && TRANSIENT_PG_CODES.has(code)) return true;
  const msg = typeof rec.message === "string" ? rec.message.toLowerCase() : "";
  if (msg.includes("connection terminated") || msg.includes("connection closed") || msg.includes("server closed the connection") || msg.includes("timeout expired") || msg.includes("query read timeout") || msg.includes("connection error") || msg.includes("could not connect") || msg.includes("failed to connect") || msg.includes("starting up") || msg.includes("shutting down") || msg.includes("recovery mode") || msg.includes("cannot connect now") || msg.includes("no such file") || msg.includes("broken pipe") || msg.includes("econnreset") || msg.includes("econnrefused") || msg.includes("eagain") || msg.includes("enoent") || msg.includes("socket")) {
    return true;
  }
  return rec.cause ? isTransientDbError(rec.cause) : false;
}
var createPool = () => {
  if (!global._postgresPool) {
    const connectionString = process.env["DATABASE_URL"]?.trim();
    const rawHost = process.env["SQL_HOST"]?.trim();
    const isUnixSocket = Boolean(rawHost && rawHost.startsWith("/"));
    const rawPort = Number.parseInt(String(process.env["SQL_PORT"] ?? "").trim(), 10);
    const useSsl = !isUnixSocket && process.env["SQL_SSL"]?.trim().toLowerCase() === "true";
    global._postgresPool = new Pool({
      ...connectionString ? { connectionString } : {
        host: rawHost,
        ...Number.isFinite(rawPort) && rawPort > 0 ? { port: rawPort } : {},
        user: process.env["SQL_USER"],
        password: process.env["SQL_PASSWORD"],
        database: process.env["SQL_DB_NAME"]
      },
      ...useSsl ? { ssl: { rejectUnauthorized: true } } : {},
      max: 10,
      idleTimeoutMillis: 1e4,
      connectionTimeoutMillis: 25e3,
      query_timeout: 2e4,
      statement_timeout: 2e4,
      keepAlive: true,
      keepAliveInitialDelayMillis: 1e4,
      allowExitOnIdle: true
    });
    global._postgresPool.on("error", (err) => {
      if (isTransientDbError(err)) {
        return;
      }
      const errRec = err;
      console.error("SQL pool error:", {
        code: typeof errRec?.code === "string" ? errRec.code : null,
        message: typeof errRec?.message === "string" ? errRec.message : "Unknown database pool error"
      });
    });
  }
  return global._postgresPool;
};
var RETRY_DELAYS_MS = [400, 800, 1500, 2500, 3500];
async function withDbRetry(fn, retries = 4) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isTransientDbError(err)) {
        const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });

// src/middleware/auth.ts
import { and, eq } from "drizzle-orm";

// src/lib/firebase-admin.ts
import { initializeApp, getApps, getApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "xerotic-acre-sm2sj",
  appId: "1:301029345610:web:b44fab8866b5b008b759b3",
  apiKey: "AIzaSyD2Zx-A30rkS7q1SPfaI8VaiVeereOI0WU",
  authDomain: "xerotic-acre-sm2sj.firebaseapp.com",
  storageBucket: "xerotic-acre-sm2sj.firebasestorage.app",
  messagingSenderId: "301029345610",
  measurementId: "",
  oAuthClientId: "301029345610-7aokbpn1jh4qs70acqq5pjk4555cmjsf.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/lib/firebase-admin.ts
var projectId = process.env.FIREBASE_PROJECT_ID?.trim() || firebase_applet_config_default.projectId;
var adminApp = getApps().length ? getApp() : initializeApp({
  projectId
});
var adminAuth = getAuth(adminApp);

// src/middleware/auth.ts
function normalizeWorkspaceRole(raw) {
  const s = String(raw || "").toLowerCase();
  if (s === "admin") return "admin";
  if (s === "security_lead") return "security_lead";
  if (s === "viewer") return "viewer";
  return "engineer";
}
async function syncAuthenticatedUser(decoded, options) {
  const email = (decoded.email ?? "").toLowerCase().trim();
  const phoneNumber = typeof decoded.phone_number === "string" ? decoded.phone_number.trim().slice(0, 32) : "";
  const signInProvider = typeof decoded.firebase?.sign_in_provider === "string" ? decoded.firebase.sign_in_provider : "password";
  const fallbackName = email.split("@")[0] || (phoneNumber ? `User ${phoneNumber.slice(-4)}` : "Guest");
  const displayName = typeof decoded.name === "string" && decoded.name.trim() ? decoded.name.trim().slice(0, 120) : fallbackName;
  try {
    let created = false;
    let userRow = await withDbRetry(async () => {
      const [existing] = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
      if (existing) {
        const needsEmailUpdate = Boolean(email && existing.email !== email);
        const needsPhoneUpdate = Boolean(phoneNumber && existing.phoneNumber !== phoneNumber);
        if (needsEmailUpdate || needsPhoneUpdate) {
          const [updated] = await db.update(users).set({
            ...needsEmailUpdate ? { email } : {},
            ...needsPhoneUpdate ? { phoneNumber } : {},
            updatedAt: /* @__PURE__ */ new Date()
          }).where(eq(users.id, existing.id)).returning();
          return updated ?? existing;
        }
        return existing;
      }
      const [inserted] = await db.insert(users).values({
        uid: decoded.uid,
        email,
        phoneNumber,
        displayName
      }).onConflictDoNothing({ target: users.uid }).returning();
      if (inserted) {
        created = true;
        return inserted;
      }
      const [raced] = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
      if (!raced) {
        throw new Error("Could not read user profile after concurrent insert.");
      }
      return raced;
    });
    if (email && (created || options?.checkInvites)) {
      await withDbRetry(async () => {
        await db.update(organisationMemberships).set({
          userId: userRow.id,
          status: "active",
          updatedAt: /* @__PURE__ */ new Date()
        }).where(
          and(
            eq(organisationMemberships.invitedEmail, email),
            eq(organisationMemberships.status, "invited")
          )
        );
      });
    }
    return {
      userId: userRow.id,
      uid: userRow.uid,
      email: userRow.email,
      username: userRow.username ?? null,
      displayName: userRow.displayName || displayName,
      phoneNumber: userRow.phoneNumber || phoneNumber,
      avatarColor: userRow.avatarColor || "#E11D48",
      profileCompleted: Boolean(userRow.profileCompleted),
      signInProvider,
      activeOrgId: userRow.activeOrgId ?? null
    };
  } catch (error) {
    const errRec = error;
    console.error("Database user sync failed:", {
      code: errRec?.code ?? errRec?.cause?.code ?? null,
      message: errRec?.message ?? String(error),
      causeMessage: errRec?.cause?.message ?? null
    });
    throw new Error("Authentication profile sync failed.", { cause: error });
  }
}
var requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized: Missing authentication token" });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Unauthorized: Empty authentication token" });
    return;
  }
  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error("Error verifying Firebase ID token:", error);
    res.status(401).json({ error: "Unauthorized: Invalid or expired session. Please sign in again." });
    return;
  }
  try {
    req.user = decoded;
    req.authContext = await syncAuthenticatedUser(decoded, {
      checkInvites: req.path === "/me"
    });
    next();
  } catch (error) {
    console.error("Error syncing authenticated user profile:", error);
    if (isTransientDbError(error)) {
      res.setHeader("Retry-After", "2");
      res.status(503).json({
        error: "Workspace database is waking up. Please wait a few seconds and retry.",
        retryable: true
      });
      return;
    }
    res.status(500).json({ error: "Signed in, but could not load your workspace profile right now. Please retry." });
  }
};
var requireOrgMembership = async (req, res, next) => {
  if (!req.authContext) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const headerOrg = req.headers["x-org-id"];
  const requestedOrgId = typeof headerOrg === "string" && /^\d+$/.test(headerOrg) ? Number(headerOrg) : req.authContext.activeOrgId;
  try {
    const memberships = await withDbRetry(
      () => db.select({
        orgId: organisationMemberships.orgId,
        role: organisationMemberships.role,
        status: organisationMemberships.status,
        orgName: organisations.name
      }).from(organisationMemberships).innerJoin(organisations, eq(organisationMemberships.orgId, organisations.id)).where(
        and(
          eq(organisationMemberships.userId, req.authContext.userId),
          eq(organisationMemberships.status, "active")
        )
      )
    );
    if (memberships.length === 0) {
      res.status(403).json({ error: "No active organisation workspace found. Complete onboarding first." });
      return;
    }
    const chosen = (requestedOrgId ? memberships.find((m) => m.orgId === requestedOrgId) : void 0) ?? memberships[0];
    if (requestedOrgId && !memberships.some((m) => m.orgId === requestedOrgId)) {
      res.status(403).json({ error: "Forbidden: You do not belong to the requested organisation." });
      return;
    }
    req.orgContext = {
      orgId: chosen.orgId,
      orgName: chosen.orgName,
      role: normalizeWorkspaceRole(chosen.role)
    };
    next();
  } catch (error) {
    console.error("Organisation membership lookup failed:", error);
    res.status(500).json({ error: "Could not verify organisation permissions." });
  }
};
var requireRole = (...allowed) => (req, res, next) => {
  if (!req.orgContext || !allowed.includes(req.orgContext.role)) {
    res.status(403).json({
      error: `Permission denied. Requires role: ${allowed.join(" or ")}.`
    });
    return;
  }
  next();
};
var requireOrgAdmin = requireRole("admin");
var requireSecurityLeadOrAdmin = requireRole("admin", "security_lead");
var requireWriteAccess = requireRole("admin", "security_lead", "engineer");

// src/routes/enterpriseRoutes.ts
import { and as and3, desc as desc2, eq as eq3, ilike as ilike2 } from "drizzle-orm";

// src/services/security/playbooks.ts
var PLAYBOOK_DEFINITIONS = {
  exposed_secret: {
    type: "exposed_secret",
    title: "Exposed Secret Response",
    summary: "Follow these steps whenever an API key, token, or credential appears in code or logs.",
    steps: [
      {
        id: "detect",
        label: "Detect & confirm scope",
        detail: "Identify where the secret was committed, which service it belongs to, and whether the repo is public."
      },
      {
        id: "rotate",
        label: "Rotate the credential",
        detail: "Generate a brand-new secret in the provider console and deploy it via environment variables or secret manager."
      },
      {
        id: "revoke",
        label: "Revoke the leaked key",
        detail: "Disable or delete the old key immediately so any copied token stops working."
      },
      {
        id: "check_logs",
        label: "Check logs for misuse",
        detail: "Inspect provider audit logs, API usage spikes, and unfamiliar IP addresses from first commit date to revocation."
      },
      {
        id: "mark_closed",
        label: "Remove from history & mark closed",
        detail: "Clean git history or add secret scanning guardrails, re-scan to verify, and close the finding."
      }
    ]
  },
  dependency_upgrade: {
    type: "dependency_upgrade",
    title: "Dependency Upgrade",
    summary: "Safely upgrade a vulnerable package without breaking production.",
    steps: [
      {
        id: "confirm_usage",
        label: "Confirm affected version & reachability",
        detail: "Check lockfile version and confirm whether your app invokes the vulnerable code path."
      },
      {
        id: "upgrade_pkg",
        label: "Upgrade to fixed version",
        detail: "Update the package manifest and lockfile in a dedicated branch."
      },
      {
        id: "run_tests",
        label: "Run tests & build checks",
        detail: "Verify unit tests, integration tests, and production build pass cleanly."
      },
      {
        id: "deploy_verify",
        label: "Deploy & re-scan to verify",
        detail: "Roll out the patch to production and upload/run a verification scan to confirm closure."
      }
    ]
  },
  public_storage_bucket: {
    type: "public_storage_bucket",
    title: "Public Storage Bucket Lock-down",
    summary: "Close unintended public read/write access on cloud object storage.",
    steps: [
      {
        id: "confirm_exposure",
        label: "Confirm public policy & contents",
        detail: "Check bucket ACL/IAM policy and confirm whether sensitive customer files are stored inside."
      },
      {
        id: "block_public",
        label: "Enable public access block",
        detail: "Disable anonymous read/write/list access and restrict access to least-privilege IAM roles."
      },
      {
        id: "audit_access_logs",
        label: "Review access logs for exposure",
        detail: "Check storage access logs for unexpected external downloads or writes."
      },
      {
        id: "verify_policy",
        label: "Verify lock-down & monitor",
        detail: "Confirm unauthenticated requests return 403 and re-scan infrastructure config."
      }
    ]
  }
};
function suggestPlaybookForFinding(findingType, title = "") {
  if (findingType === "secret") return "exposed_secret";
  const lower = title.toLowerCase();
  if (findingType === "misconfiguration" && (lower.includes("bucket") || lower.includes("s3") || lower.includes("storage") || lower.includes("public"))) {
    return "public_storage_bucket";
  }
  if (findingType === "misconfiguration") return "public_storage_bucket";
  return "dependency_upgrade";
}
function createInitialPlaybookSteps(type) {
  return PLAYBOOK_DEFINITIONS[type].steps.map((s) => ({
    ...s,
    completed: false,
    completedByEmail: null,
    completedAt: null
  }));
}
function buildTicketDraft(params) {
  const stepLines = (params.playbookSteps ?? []).map((s) => `- [${s.completed ? "x" : " "}] **${s.label}** \u2014 ${s.detail}`).join("\n");
  const reasonLines = params.priorityReasons.slice(0, 5).map((r) => `- ${r}`).join("\n");
  const owner = params.ownerEmail || (params.team ? `Team: ${params.team}` : "Unassigned");
  const dueDate = params.dueDate || "Not set";
  const bodyMarkdown = [
    `## Summary`,
    `${params.findingCode}: ${params.title}`,
    "",
    `- **Severity:** ${params.severity.toUpperCase()}`,
    `- **Priority score:** ${params.priorityScore}/100`,
    `- **Asset / Package:** \`${params.asset}\``,
    `- **Repository:** \`${params.repoFullName}\``,
    `- **Owner:** ${owner}`,
    `- **SLA Due Date:** ${dueDate}`,
    "",
    `## Why fix this now`,
    reasonLines || "- Prioritised by Commonly risk engine.",
    "",
    `## Remediation Guidance`,
    params.remediation,
    ...stepLines ? ["", "## Playbook Checklist", stepLines] : [],
    "",
    `---`,
    `_Generated from Commonly. Review before publishing to ${params.provider === "jira" ? "Jira" : "GitHub"}._`
  ].join("\n");
  return {
    provider: params.provider,
    stubNotice: "Coming soon: direct OAuth sync. Copy this pre-filled issue payload into Jira or GitHub manually.",
    title: `[${params.severity.toUpperCase()}] ${params.findingCode}: ${params.title}`.slice(0, 140),
    bodyMarkdown,
    labels: ["security", params.severity.toLowerCase(), "commonly"],
    owner,
    dueDate,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}

// src/services/security/questionnaireMatcher.ts
var STOP_WORDS = /* @__PURE__ */ new Set([
  "the",
  "is",
  "are",
  "do",
  "does",
  "you",
  "your",
  "we",
  "our",
  "a",
  "an",
  "of",
  "to",
  "in",
  "for",
  "on",
  "with",
  "and",
  "or",
  "how",
  "what",
  "which",
  "have",
  "has",
  "be",
  "any",
  "all",
  "can",
  "will",
  "by",
  "from",
  "at",
  "as",
  "that",
  "this",
  "if",
  "it"
]);
function tokenize(text2) {
  return new Set(
    text2.toLowerCase().replace(/[^a-z0-9\s]+/g, " ").split(/\s+/).filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok))
  );
}
function matchQuestionToLibrary(questionText, candidates) {
  const cleanQ = questionText.trim();
  const approved = candidates.filter((c) => c.status === "approved" && c.answer.trim().length > 0);
  if (!cleanQ || approved.length === 0) {
    return {
      questionText: cleanQ,
      answerText: "",
      sourceEntryId: null,
      sourceLabel: "",
      confidence: 0,
      needsHumanReview: true,
      status: "needs_review",
      reason: approved.length === 0 ? "No approved Answer Library entries available yet." : "Question text is empty."
    };
  }
  const qTokens = tokenize(cleanQ);
  if (qTokens.size === 0) {
    return {
      questionText: cleanQ,
      answerText: "",
      sourceEntryId: null,
      sourceLabel: "",
      confidence: 0,
      needsHumanReview: true,
      status: "needs_review",
      reason: "Could not extract meaningful terms. Needs human review."
    };
  }
  let best = null;
  for (const entry of approved) {
    const entryTokens = tokenize(`${entry.question} ${entry.category} ${entry.sourcePolicy}`);
    if (entryTokens.size === 0) continue;
    let overlap = 0;
    for (const tok of qTokens) {
      if (entryTokens.has(tok)) {
        overlap += 1;
      } else {
        for (const et of entryTokens) {
          if (tok.length >= 5 && et.length >= 5 && (et.startsWith(tok.slice(0, 5)) || tok.startsWith(et.slice(0, 5)))) {
            overlap += 0.65;
            break;
          }
        }
      }
    }
    const qCoverage = overlap / qTokens.size;
    const unionSize = (/* @__PURE__ */ new Set([...qTokens, ...entryTokens])).size;
    const jaccard = unionSize > 0 ? overlap / unionSize : 0;
    const rawScore = Math.min(1, qCoverage * 0.72 + jaccard * 0.45);
    const pct = Math.round(rawScore * 100);
    if (!best || pct > best.score) {
      best = { entry, score: pct };
    }
  }
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const isStale = Boolean(best?.entry.reviewByDate && best.entry.reviewByDate < today);
  if (!best || best.score < 55) {
    return {
      questionText: cleanQ,
      answerText: "",
      sourceEntryId: best && best.score >= 30 ? best.entry.id : null,
      sourceLabel: best && best.score >= 30 ? `Possible match (low confidence): ${best.entry.category} v${best.entry.version}` : "",
      confidence: best?.score ?? 0,
      needsHumanReview: true,
      status: "needs_review",
      reason: "Confidence below 55% \u2014 left blank instead of guessing. Needs human review."
    };
  }
  const sourceLabel = `${best.entry.category} \u2014 v${best.entry.version}${best.entry.sourcePolicy ? ` (${best.entry.sourcePolicy})` : ""}`;
  return {
    questionText: cleanQ,
    answerText: best.entry.answer.trim(),
    sourceEntryId: best.entry.id,
    sourceLabel,
    confidence: best.score,
    needsHumanReview: isStale || best.score < 75,
    status: isStale || best.score < 75 ? "needs_review" : "matched",
    reason: isStale ? "Matched approved entry, but its review-by date has passed." : best.score >= 75 ? "High-confidence match to an approved Answer Library entry." : "Moderate-confidence match \u2014 verify wording before sending externally."
  };
}
function splitQuestionnaireText(raw) {
  return raw.split(/\r?\n+/).map((line) => line.replace(/^\s*(?:Q?\d+[.)\-:]|\-|\*)\s*/i, "").trim()).filter((line) => line.length >= 6).slice(0, 100);
}

// src/services/security/emailService.ts
import nodemailer from "nodemailer";

// src/services/security/secretRedactor.ts
var SECRET_PATTERNS = [
  {
    name: "PEM Private Key",
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replacement: "[REDACTED_PRIVATE_KEY]"
  },
  {
    name: "AWS Access Key",
    regex: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g,
    replacement: "[REDACTED_AWS_KEY]"
  },
  {
    name: "GitHub Token",
    regex: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,255}\b/g,
    replacement: "[REDACTED_GITHUB_TOKEN]"
  },
  {
    name: "Google API Key",
    regex: /\bAIza[0-9A-Za-z\-_]{28,45}\b/g,
    replacement: "[REDACTED_GOOGLE_KEY]"
  },
  {
    name: "Stripe Secret Key",
    regex: /\b(sk|rk)_(live|test)_[0-9A-Za-z]{16,99}\b/g,
    replacement: "[REDACTED_STRIPE_KEY]"
  },
  {
    name: "Slack Token",
    regex: /\bxox[baprs]-[0-9A-Za-z\-]{10,120}\b/g,
    replacement: "[REDACTED_SLACK_TOKEN]"
  },
  {
    name: "JWT Token",
    regex: /\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\b/g,
    replacement: "[REDACTED_JWT]"
  },
  {
    name: "Database Connection URI Password",
    regex: /\b(postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|amqp):\/\/([^:\s]+):([^@\s]+)@/gi,
    replacement: "$1://$2:[REDACTED]@"
  },
  {
    name: "Bearer Header",
    regex: /\b(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi,
    replacement: "$1[REDACTED_TOKEN]"
  },
  {
    name: "Key-Value Secret Assignment",
    regex: /\b(password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|client[_-]?secret|webhook[_-]?secret)\b(\s*[:=]\s*["']?)([^\s"'\n,;]{4,})(["']?)/gi,
    replacement: "$1$2[REDACTED]$4"
  }
];
function redactSecrets(input, maxLength = 2400) {
  if (!input) return "";
  let result = input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  for (const rule of SECRET_PATTERNS) {
    result = result.replace(rule.regex, rule.replacement);
  }
  return result.trim().slice(0, maxLength);
}
function maskSecretSample(_raw) {
  return "[REDACTED]";
}
function sanitizePlainText(input, maxLength = 500) {
  if (typeof input !== "string") return "";
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxLength);
}

// src/services/security/emailService.ts
var DEFAULT_NOTIFICATION_SETTINGS = {
  emailEnabled: true,
  signInEmails: true,
  escalationEmails: true,
  scanAlertEmails: true,
  alertSeverityThreshold: "high",
  recipientEmail: "",
  slackWebhookUrl: ""
};
var SEVERITY_ORDER = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0
};
function stripHeaderBreaks(value) {
  return value.replace(/[\r\n]+/g, " ").trim();
}
function escapeHtml(raw) {
  return String(raw ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 160;
}
function isValidSlackWebhookUrl(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && parsed.hostname === "hooks.slack.com" && parsed.pathname.startsWith("/services/");
  } catch {
    return false;
  }
}
function maskSlackWebhookUrl(raw) {
  if (!raw || !isValidSlackWebhookUrl(raw)) return "";
  try {
    const parsed = new URL(raw);
    const parts = parsed.pathname.split("/").filter(Boolean);
    const last = parts[parts.length - 1] || "";
    const tail = last.length > 4 ? last.slice(-4) : "\u2022\u2022\u2022\u2022";
    return `https://hooks.slack.com/services/\u2022\u2022\u2022\u2022/\u2022\u2022\u2022\u2022/${tail}`;
  } catch {
    return "https://hooks.slack.com/services/\u2022\u2022\u2022\u2022";
  }
}
function parseNotificationSettings(settingsJson) {
  if (!settingsJson) return { ...DEFAULT_NOTIFICATION_SETTINGS };
  try {
    const parsed = JSON.parse(settingsJson);
    const n = parsed?.notifications;
    if (!n || typeof n !== "object") return { ...DEFAULT_NOTIFICATION_SETTINGS };
    const threshold = n.alertSeverityThreshold === "critical" || n.alertSeverityThreshold === "high" || n.alertSeverityThreshold === "medium" || n.alertSeverityThreshold === "low" ? n.alertSeverityThreshold : "high";
    const recipientEmail = typeof n.recipientEmail === "string" && isValidEmail(n.recipientEmail) ? n.recipientEmail.trim().toLowerCase() : "";
    const slackWebhookUrl = typeof n.slackWebhookUrl === "string" && isValidSlackWebhookUrl(n.slackWebhookUrl) ? n.slackWebhookUrl.trim() : "";
    return {
      emailEnabled: n.emailEnabled !== false,
      signInEmails: n.signInEmails !== false,
      escalationEmails: n.escalationEmails !== false,
      scanAlertEmails: n.scanAlertEmails !== false,
      alertSeverityThreshold: threshold,
      recipientEmail,
      slackWebhookUrl
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_SETTINGS };
  }
}
function meetsSeverityThreshold(severity, threshold) {
  return (SEVERITY_ORDER[severity.toLowerCase()] ?? 0) >= (SEVERITY_ORDER[threshold] ?? 3);
}
function getEmailProviderStatus() {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const configuredFrom = process.env.EMAIL_FROM?.trim();
  if (resendKey) {
    return {
      configured: true,
      provider: "resend",
      label: "Resend API",
      fromAddress: configuredFrom || "Commonly <onboarding@resend.dev>",
      setupHint: null
    };
  }
  if (smtpHost && smtpUser && smtpPass) {
    return {
      configured: true,
      provider: "smtp",
      label: `SMTP (${smtpHost})`,
      fromAddress: configuredFrom || smtpUser,
      setupHint: null
    };
  }
  return {
    configured: false,
    provider: "none",
    label: "Not configured",
    fromAddress: null,
    setupHint: "Add RESEND_API_KEY (recommended) or SMTP_HOST, SMTP_USER, and SMTP_PASS (plus optional EMAIL_FROM) to your server environment secrets to send real emails."
  };
}
function buildBrandedHtml(params) {
  const safeRows = (params.rows ?? []).map(
    (row) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e5e5;color:#525252;font-size:13px;width:36%;">${escapeHtml(row.label)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e5e5;color:#0a0a0a;font-size:13px;font-weight:600;">${escapeHtml(row.value)}</td>
      </tr>`
  ).join("");
  const safeUrl = params.ctaUrl && /^https?:\/\//i.test(params.ctaUrl) ? escapeHtml(params.ctaUrl) : "";
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${escapeHtml(params.heading)}</title></head>
<body style="margin:0;padding:24px;background-color:#f7f5f0;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0a0a0a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e5e5;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="height:4px;background:#2563eb;"></td>
    </tr>
    <tr>
      <td style="padding:28px 28px 12px 28px;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#2563eb;">${escapeHtml(params.eyebrow)}</p>
        <h1 style="margin:8px 0 0 0;font-size:22px;line-height:1.25;font-weight:700;color:#0a0a0a;">${escapeHtml(params.heading)}</h1>
        <p style="margin:12px 0 0 0;font-size:14px;line-height:1.55;color:#404040;">${escapeHtml(params.intro)}</p>
      </td>
    </tr>
    ${safeRows ? `<tr><td style="padding:8px 28px 16px 28px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${safeRows}</table></td></tr>` : ""}
    ${safeUrl && params.ctaLabel ? `<tr><td style="padding:8px 28px 24px 28px;"><a href="${safeUrl}" style="display:inline-block;background:#0a0a0a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:11px 20px;border-radius:10px;">${escapeHtml(params.ctaLabel)}</a></td></tr>` : ""}
    <tr>
      <td style="padding:16px 28px 24px 28px;border-top:1px solid #f0f0f0;font-size:12px;line-height:1.5;color:#737373;">
        ${escapeHtml(params.footerNote || "Sent by Commonly \xB7 If you did not expect this email, please review your workspace settings.")}
      </td>
    </tr>
  </table>
</body>
</html>`;
}
function getAppBaseUrl() {
  const raw = process.env.APP_URL?.trim();
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, "");
  }
  return "https://commonly.site";
}
async function sendEmailMessage(params) {
  const to = stripHeaderBreaks(params.to).toLowerCase();
  if (!isValidEmail(to)) {
    return {
      delivered: false,
      provider: "none",
      status: "failed",
      message: "Invalid recipient email address."
    };
  }
  const subject = stripHeaderBreaks(redactSecrets(sanitizePlainText(params.subject, 160)));
  const status = getEmailProviderStatus();
  if (!status.configured) {
    return {
      delivered: false,
      provider: "none",
      status: "not_configured",
      message: "Email provider is not configured on the server yet. Add RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS to enable real email delivery."
    };
  }
  if (status.provider === "resend") {
    const apiKey = process.env.RESEND_API_KEY.trim();
    const from2 = stripHeaderBreaks(status.fromAddress || "Commonly <onboarding@resend.dev>");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1e4);
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: from2,
          to: [to],
          subject,
          text: redactSecrets(params.text),
          html: params.html
        }),
        signal: controller.signal
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          delivered: false,
          provider: "resend",
          status: "failed",
          message: sanitizePlainText(json.message || `Resend returned HTTP ${res.status}.`, 240)
        };
      }
      return {
        delivered: true,
        provider: "resend",
        status: "sent",
        message: `Email sent to ${to} via Resend.`,
        messageId: json.id
      };
    } catch (err) {
      return {
        delivered: false,
        provider: "resend",
        status: "failed",
        message: sanitizePlainText(err instanceof Error ? err.message : "Resend request failed.", 240)
      };
    } finally {
      clearTimeout(timer);
    }
  }
  const host = process.env.SMTP_HOST.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = process.env.SMTP_USER.trim();
  const pass = process.env.SMTP_PASS.trim();
  const from = stripHeaderBreaks(status.fromAddress || user);
  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number.isFinite(port) && port > 0 ? port : 587,
      secure,
      auth: { user, pass },
      connectionTimeout: 1e4,
      greetingTimeout: 1e4,
      socketTimeout: 12e3
    });
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text: redactSecrets(params.text),
      html: params.html
    });
    return {
      delivered: true,
      provider: "smtp",
      status: "sent",
      message: `Email sent to ${to} via SMTP.`,
      messageId: info.messageId
    };
  } catch (err) {
    return {
      delivered: false,
      provider: "smtp",
      status: "failed",
      message: sanitizePlainText(
        redactSecrets(err instanceof Error ? err.message : "SMTP delivery failed."),
        240
      )
    };
  }
}
async function sendSlackWebhookAlert(params) {
  if (!params.webhookUrl) {
    return {
      delivered: false,
      status: "not_configured",
      message: "No Slack Incoming Webhook URL is saved for this workspace."
    };
  }
  if (!isValidSlackWebhookUrl(params.webhookUrl)) {
    return {
      delivered: false,
      status: "failed",
      message: "Slack webhook URL must start with https://hooks.slack.com/services/."
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8e3);
  try {
    const safeTitle = redactSecrets(sanitizePlainText(params.title, 180));
    const safeBody = redactSecrets(sanitizePlainText(params.body, 800));
    const sev = (params.severity || "info").toUpperCase();
    const res = await fetch(params.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `[${sev}] ${safeTitle}
${safeBody}`
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      return {
        delivered: false,
        status: "failed",
        message: `Slack webhook returned HTTP ${res.status}.`
      };
    }
    return {
      delivered: true,
      status: "sent",
      message: "Slack alert delivered."
    };
  } catch (err) {
    return {
      delivered: false,
      status: "failed",
      message: sanitizePlainText(err instanceof Error ? err.message : "Slack request failed.", 200)
    };
  } finally {
    clearTimeout(timer);
  }
}
async function sendSignInConfirmationEmail(params) {
  const baseUrl = getAppBaseUrl();
  const rows = [
    { label: "Account", value: params.to },
    { label: "Method", value: params.providerLabel },
    { label: "Time (UTC)", value: params.signedInAt },
    ...params.workspaceName ? [{ label: "Workspace", value: params.workspaceName }] : []
  ];
  const text2 = [
    `Hi ${params.displayName || "there"},`,
    "",
    "We noticed a new sign-in to your Commonly account.",
    ...rows.map((r) => `- ${r.label}: ${r.value}`),
    "",
    `Open workspace: ${baseUrl}/security`,
    "",
    "If this wasn't you, sign out of all sessions and update your password immediately."
  ].join("\n");
  const html = buildBrandedHtml({
    eyebrow: "Sign-In Confirmation",
    heading: "You signed in to Commonly",
    intro: `Hi ${params.displayName || "there"}, this is a quick confirmation that your Commonly account was just signed in.`,
    rows,
    ctaLabel: "Open Commonly Workspace",
    ctaUrl: `${baseUrl}/security`,
    footerNote: "If this wasn't you, please change your password right away and review your connected sign-in providers."
  });
  return sendEmailMessage({
    to: params.to,
    subject: "Sign-in confirmation for your Commonly account",
    text: text2,
    html
  });
}
async function sendEscalationAlertEmail(params) {
  const baseUrl = getAppBaseUrl();
  const rows = [
    { label: "Workspace", value: params.orgName },
    { label: "Finding", value: `${params.findingCode} \u2014 ${params.findingTitle}` },
    { label: "Severity", value: params.severity.toUpperCase() },
    { label: "Escalated by", value: params.escalatedBy },
    ...params.note ? [{ label: "Note", value: params.note }] : []
  ];
  const text2 = [
    `Security Escalation in ${params.orgName}`,
    ...rows.map((r) => `- ${r.label}: ${r.value}`),
    "",
    `Review in Risk Inbox: ${baseUrl}/security/findings`
  ].join("\n");
  const html = buildBrandedHtml({
    eyebrow: `${params.severity.toUpperCase()} Escalation`,
    heading: `${params.findingCode} needs attention`,
    intro: `A security finding in ${params.orgName} has been escalated to you by ${params.escalatedBy}.`,
    rows,
    ctaLabel: "Open Risk Inbox",
    ctaUrl: `${baseUrl}/security/findings`
  });
  return sendEmailMessage({
    to: params.to,
    subject: `[${params.severity.toUpperCase()}] Escalated: ${params.findingCode} in ${params.orgName}`,
    text: text2,
    html
  });
}
async function sendScanAlertEmail(params) {
  const baseUrl = getAppBaseUrl();
  const rows = [
    { label: "Repository", value: params.repoFullName },
    { label: "Critical findings", value: String(params.criticalCount) },
    { label: "High findings", value: String(params.highCount) },
    { label: "Total open items", value: String(params.totalFindings) }
  ];
  const text2 = [
    `Live scan alert for ${params.repoFullName} (${params.orgName})`,
    ...rows.map((r) => `- ${r.label}: ${r.value}`),
    "",
    `Review findings: ${baseUrl}/security/findings`
  ].join("\n");
  const html = buildBrandedHtml({
    eyebrow: "Live Scan Alert",
    heading: `Action needed on ${params.repoFullName}`,
    intro: `A live scan in ${params.orgName} detected findings above your alert threshold.`,
    rows,
    ctaLabel: "Review Findings",
    ctaUrl: `${baseUrl}/security/findings`
  });
  return sendEmailMessage({
    to: params.to,
    subject: `[Commonly Alert] ${params.criticalCount} Critical, ${params.highCount} High in ${params.repoFullName}`,
    text: text2,
    html
  });
}
async function sendTestAlertEmail(params) {
  const baseUrl = getAppBaseUrl();
  const text2 = `This is a test alert from ${params.orgName} on Commonly, triggered by ${params.triggeredBy}. Your email alerts are working properly.`;
  const html = buildBrandedHtml({
    eyebrow: "Test Email Alert",
    heading: "Your email alerts are working",
    intro: `This test alert confirms outbound email delivery is connected for ${params.orgName}.`,
    rows: [
      { label: "Workspace", value: params.orgName },
      { label: "Triggered by", value: params.triggeredBy },
      { label: "Sent at (UTC)", value: (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19) }
    ],
    ctaLabel: "Open Notification Settings",
    ctaUrl: `${baseUrl}/security/settings`
  });
  return sendEmailMessage({
    to: params.to,
    subject: `[Commonly] Test email alert for ${params.orgName}`,
    text: text2,
    html
  });
}

// src/services/security/riskEngine.ts
var DEFAULT_SLA_POLICY = {
  critical: 7,
  high: 14,
  medium: 30,
  low: 90
};
function parseSlaPolicy(settingsJson) {
  try {
    const parsed = JSON.parse(settingsJson || "{}");
    const p = parsed.slaPolicy ?? {};
    const clampDays = (val, fallback) => {
      const n = Number(val);
      return Number.isFinite(n) && n >= 1 && n <= 365 ? Math.round(n) : fallback;
    };
    return {
      critical: clampDays(p.critical, DEFAULT_SLA_POLICY.critical),
      high: clampDays(p.high, DEFAULT_SLA_POLICY.high),
      medium: clampDays(p.medium, DEFAULT_SLA_POLICY.medium),
      low: clampDays(p.low, DEFAULT_SLA_POLICY.low)
    };
  } catch {
    return { ...DEFAULT_SLA_POLICY };
  }
}
function computeDueDateFromSla(severity, policy = DEFAULT_SLA_POLICY, baseDate = /* @__PURE__ */ new Date()) {
  const slaDays = policy[severity] ?? policy.medium;
  const due = new Date(baseDate.getTime() + slaDays * 864e5);
  return { dueDate: due.toISOString().slice(0, 10), slaDays };
}
function computeDedupeKey(input) {
  const normAsset = (input.asset || "unknown-asset").toLowerCase().replace(/[^a-z0-9/._-]+/g, "-").slice(0, 80);
  const cause = (input.cveId || input.title || input.findingType || "generic").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 64);
  return `${normAsset}::${cause}`;
}
function evaluateFindingRisk(input) {
  const reasons = [];
  const factors = [];
  let score = 0;
  const sevBase = {
    critical: 42,
    high: 30,
    medium: 18,
    low: 8
  };
  const basePts = sevBase[input.severity] ?? 18;
  score += basePts;
  const sevText = `Severity is ${input.severity.toUpperCase()} (+${basePts})`;
  reasons.push(sevText);
  factors.push({ factor: "Severity", points: basePts, explanation: sevText });
  if (input.activelyExploited) {
    score += 20;
    const msg = "Known exploit is actively used in the wild (+20)";
    reasons.push(msg);
    factors.push({ factor: "Exploit known", points: 20, explanation: msg });
  } else if (input.exploitAvailable) {
    score += 12;
    const msg = "Public exploit proof-of-concept exists (+12)";
    reasons.push(msg);
    factors.push({ factor: "Exploit known", points: 12, explanation: msg });
  } else {
    factors.push({ factor: "Exploit known", points: 0, explanation: "No public exploit known (+0)" });
  }
  if (input.findingType === "secret") {
    score += 8;
    const msg = "Exposed secret needs rotation and revocation (+8)";
    reasons.push(msg);
    factors.push({ factor: "Credential exposure", points: 8, explanation: msg });
  }
  if (input.environment === "production") {
    score += 12;
    const msg = "Touches production systems (+12)";
    reasons.push(msg);
    factors.push({ factor: "Production impact", points: 12, explanation: msg });
  } else if (input.environment === "staging") {
    score += 5;
    const msg = "Touches staging only (+5)";
    reasons.push(msg);
    factors.push({ factor: "Production impact", points: 5, explanation: msg });
  } else {
    const msg = "Internal-only environment (+0)";
    reasons.push(msg);
    factors.push({ factor: "Production impact", points: 0, explanation: msg });
  }
  if (input.internetExposed) {
    score += 10;
    const msg = "Asset is internet-exposed (+10)";
    reasons.push(msg);
    factors.push({ factor: "Internet exposure", points: 10, explanation: msg });
  } else {
    const msg = "Not internet-exposed (+0)";
    reasons.push(msg);
    factors.push({ factor: "Internet exposure", points: 0, explanation: msg });
  }
  const ageDays = Math.max(0, Math.floor(input.ageDays ?? 0));
  const agePts = ageDays >= 60 ? 10 : ageDays >= 30 ? 7 : ageDays >= 14 ? 4 : ageDays >= 7 ? 2 : 0;
  score += agePts;
  const ageMsg = agePts > 0 ? `Open for ${ageDays} days (+${agePts} age urgency)` : `Newly detected (${ageDays}d old, +0)`;
  if (agePts > 0) reasons.push(ageMsg);
  factors.push({ factor: "Age", points: agePts, explanation: ageMsg });
  const critPts = {
    critical: 6,
    high: 4,
    medium: 2,
    low: 0
  };
  const bPts = critPts[input.businessCriticality] ?? 2;
  if (bPts > 0) {
    score += bPts;
    reasons.push(`Business criticality is ${input.businessCriticality} (+${bPts})`);
  }
  if (input.hasFix) {
    score += 2;
    reasons.push("Fix or patched version is available (+2)");
  } else {
    reasons.push("No upstream patch reported yet \u2014 review compensating controls");
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  let bucket = "P4 Low";
  let recommendedAction = "Accept risk with documented approval";
  if (score >= 80 || input.severity === "critical" && (input.activelyExploited || input.internetExposed)) {
    bucket = "P0 Immediate";
    recommendedAction = "Fix immediately";
  } else if (score >= 60) {
    bucket = "P1 Urgent";
    recommendedAction = "Schedule remediation";
  } else if (score >= 40) {
    bucket = "P2 Elevated";
    recommendedAction = input.hasFix ? "Schedule remediation" : "Investigate further";
  } else if (score >= 22) {
    bucket = "P3 Tracked";
    recommendedAction = input.environment === "production" ? "Investigate further" : "Monitor";
  } else {
    bucket = "P4 Low";
    recommendedAction = input.environment === "internal" && !input.internetExposed ? "Accept risk with documented approval" : "Monitor";
  }
  return { score, bucket, recommendedAction, reasons, factors };
}
function isOpenFindingStatus(status) {
  return status === "open" || status === "in_progress";
}
function isClosedFindingStatus(status) {
  return status === "fixed" || status === "verified" || status === "resolved";
}
function calculateSecurityHealth(findings, repositoryCount) {
  const weights = {
    critical: 15,
    high: 8,
    medium: 3,
    low: 1
  };
  const activeCounts = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0
  };
  for (const f of findings) {
    if (isOpenFindingStatus(f.status)) {
      activeCounts[f.severity] = (activeCounts[f.severity] || 0) + 1;
    }
  }
  const weightedPoints = activeCounts.critical * weights.critical + activeCounts.high * weights.high + activeCounts.medium * weights.medium + activeCounts.low * weights.low;
  const formulaDescription = "100 - round((Open Critical*15 + High*8 + Medium*3 + Low*1) / max(1, Connected Repositories) * 1.4)";
  if (repositoryCount === 0 && findings.length === 0) {
    return {
      score: null,
      statusLabel: "No repositories scanned yet",
      formulaDescription,
      weights,
      activeCounts,
      weightedDeduction: 0,
      repositoryCount
    };
  }
  const normalizedDeduction = Math.round(weightedPoints / Math.max(1, repositoryCount) * 1.4);
  const score = Math.max(0, Math.min(100, 100 - normalizedDeduction));
  let statusLabel = "Strong posture";
  if (score < 45) statusLabel = "Critical attention required";
  else if (score < 70) statusLabel = "Elevated risk";
  else if (score < 88) statusLabel = "Moderate posture";
  return {
    score,
    statusLabel,
    formulaDescription,
    weights,
    activeCounts,
    weightedDeduction: normalizedDeduction,
    repositoryCount
  };
}

// src/services/security/securityStore.ts
import { and as and2, desc, eq as eq2, ilike, inArray, or, sql as sql2 } from "drizzle-orm";

// src/services/security/scannerNormalizer.ts
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
var execFileAsync = promisify(execFile);
function normalizeSeverity(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "critical") return "critical";
  if (s === "high") return "high";
  if (s === "medium" || s === "moderate") return "medium";
  return "low";
}
function makeFingerprint(parts) {
  return createHash("sha256").update(parts.map((p) => (p ?? "").trim().toLowerCase()).join("|")).digest("hex").slice(0, 32);
}
function mapCvssSeverity(scoreRaw) {
  const num = Number(scoreRaw);
  if (!Number.isFinite(num)) return "medium";
  if (num >= 9) return "critical";
  if (num >= 7) return "high";
  if (num >= 4) return "medium";
  return "low";
}
function normalizeTrivyReport(report, repoCtx) {
  if (!report || typeof report !== "object") return [];
  const results = report.Results;
  if (!Array.isArray(results)) return [];
  const normalized = [];
  for (const r of results) {
    if (!r || typeof r !== "object") continue;
    const target = sanitizePlainText(r.Target, 240) || "repository";
    const vulns = r.Vulnerabilities;
    if (Array.isArray(vulns)) {
      for (const v of vulns) {
        if (!v || typeof v !== "object") continue;
        const item = v;
        const cveId = sanitizePlainText(item.VulnerabilityID, 60) || null;
        const pkgName = sanitizePlainText(item.PkgName, 140) || target;
        const installedVersion = sanitizePlainText(item.InstalledVersion, 80) || null;
        const fixedVersion = sanitizePlainText(item.FixedVersion, 80) || null;
        const severity = normalizeSeverity(item.Severity);
        const title = sanitizePlainText(item.Title, 180) || `${cveId || "Dependency vulnerability"} in ${pkgName}`;
        const description = redactSecrets(sanitizePlainText(item.Description, 900)) || `Trivy detected a ${severity} vulnerability in ${pkgName}${installedVersion ? `@${installedVersion}` : ""}.`;
        const advisoryUrl = sanitizePlainText(item.PrimaryURL, 300) || null;
        const cisaKev = Boolean(item.CweIDs && String(item.SeveritySource || "").includes("kev"));
        const exploitAvailable = Boolean(
          String(item.Description || "").toLowerCase().includes("exploit") || cisaKev
        );
        const risk = evaluateFindingRisk({
          severity,
          exploitAvailable,
          activelyExploited: cisaKev,
          environment: repoCtx.environment,
          internetExposed: repoCtx.internetExposed,
          hasFix: Boolean(fixedVersion),
          businessCriticality: repoCtx.businessCriticality,
          findingType: "vulnerability"
        });
        normalized.push({
          fingerprint: makeFingerprint([repoCtx.repoFullName, "trivy", "vuln", target, pkgName, cveId]),
          sourceScanner: "trivy",
          findingType: "vulnerability",
          title,
          severity,
          cveId,
          advisoryUrl,
          packageOrFile: `${pkgName} (${target})`,
          installedVersion,
          fixedVersion,
          description,
          redactedEvidence: redactSecrets(
            `Manifest: ${target} | Package: ${pkgName} | Installed: ${installedVersion ?? "unknown"} | Fixed: ${fixedVersion ?? "none reported"}`
          ),
          remediation: fixedVersion ? `Upgrade ${pkgName} from ${installedVersion ?? "current"} to ${fixedVersion} or newer, update the lockfile, and trigger a verification rescan.` : `Review usage of ${pkgName} in ${target}, apply vendor mitigations or restrict untrusted input until a fixed release is published.`,
          exploitAvailable,
          activelyExploited: cisaKev,
          filePath: target,
          lineNumber: null,
          priorityScore: risk.score,
          priorityBucket: risk.bucket,
          priorityAction: risk.recommendedAction,
          priorityReasons: risk.reasons
        });
      }
    }
    const secrets = r.Secrets;
    if (Array.isArray(secrets)) {
      for (const s of secrets) {
        if (!s || typeof s !== "object") continue;
        const item = s;
        const ruleId = sanitizePlainText(item.RuleID, 80) || "secret-rule";
        const severity = normalizeSeverity(item.Severity || "high");
        const line = typeof item.StartLine === "number" ? item.StartLine : null;
        const matchSample = typeof item.Match === "string" ? maskSecretSample(item.Match) : "[REDACTED]";
        const title = sanitizePlainText(item.Title, 180) || `Exposed secret detected (${ruleId})`;
        const risk = evaluateFindingRisk({
          severity,
          exploitAvailable: true,
          activelyExploited: false,
          environment: repoCtx.environment,
          internetExposed: repoCtx.internetExposed,
          hasFix: true,
          businessCriticality: repoCtx.businessCriticality,
          findingType: "secret"
        });
        normalized.push({
          fingerprint: makeFingerprint([repoCtx.repoFullName, "trivy", "secret", target, ruleId, String(line ?? 0)]),
          sourceScanner: "trivy",
          findingType: "secret",
          title,
          severity,
          cveId: null,
          advisoryUrl: null,
          packageOrFile: target,
          installedVersion: null,
          fixedVersion: null,
          description: redactSecrets(
            `Trivy Secret Scanner matched rule "${ruleId}" in ${target}${line ? ` at line ${line}` : ""}. Credential material is redacted.`
          ),
          redactedEvidence: `File: ${target}${line ? `:${line}` : ""} | Rule: ${ruleId} | Match: ${matchSample}`,
          remediation: "1) Revoke and rotate the exposed credential immediately with its provider. 2) Remove it from source control and move it to server-side environment secrets. 3) Re-run scan to verify removal.",
          exploitAvailable: true,
          activelyExploited: false,
          filePath: target,
          lineNumber: line,
          priorityScore: risk.score,
          priorityBucket: risk.bucket,
          priorityAction: risk.recommendedAction,
          priorityReasons: risk.reasons
        });
      }
    }
    const misconfigs = r.Misconfigurations;
    if (Array.isArray(misconfigs)) {
      for (const m of misconfigs) {
        if (!m || typeof m !== "object") continue;
        const item = m;
        if (String(item.Status || "").toUpperCase() === "PASS") continue;
        const checkId = sanitizePlainText(item.ID || item.AVDID, 80) || "MISCONF";
        const severity = normalizeSeverity(item.Severity || "medium");
        const title = sanitizePlainText(item.Title, 180) || `Infrastructure misconfiguration (${checkId})`;
        const description = redactSecrets(sanitizePlainText(item.Description || item.Message, 900)) || `Trivy flagged configuration check ${checkId} in ${target}.`;
        const resolution = redactSecrets(sanitizePlainText(item.Resolution, 600)) || `Harden configuration in ${target} according to check ${checkId}.`;
        const risk = evaluateFindingRisk({
          severity,
          exploitAvailable: false,
          activelyExploited: false,
          environment: repoCtx.environment,
          internetExposed: repoCtx.internetExposed,
          hasFix: true,
          businessCriticality: repoCtx.businessCriticality,
          findingType: "misconfiguration"
        });
        normalized.push({
          fingerprint: makeFingerprint([repoCtx.repoFullName, "trivy", "misconfig", target, checkId]),
          sourceScanner: "trivy",
          findingType: "misconfiguration",
          title,
          severity,
          cveId: checkId,
          advisoryUrl: sanitizePlainText(item.PrimaryURL, 300) || null,
          packageOrFile: target,
          installedVersion: null,
          fixedVersion: null,
          description,
          redactedEvidence: redactSecrets(`Config file: ${target} | Check: ${checkId} | ${sanitizePlainText(item.Message, 220)}`),
          remediation: resolution,
          exploitAvailable: false,
          activelyExploited: false,
          filePath: target,
          lineNumber: null,
          priorityScore: risk.score,
          priorityBucket: risk.bucket,
          priorityAction: risk.recommendedAction,
          priorityReasons: risk.reasons
        });
      }
    }
  }
  return normalized;
}
function normalizeOsvReport(report, repoCtx) {
  if (!report || typeof report !== "object") return [];
  const results = report.results;
  if (!Array.isArray(results)) return [];
  const normalized = [];
  for (const res of results) {
    if (!res || typeof res !== "object") continue;
    const sourcePath = sanitizePlainText(res.source?.path, 240) || "lockfile";
    const packages = res.packages;
    if (!Array.isArray(packages)) continue;
    for (const pkgEntry of packages) {
      if (!pkgEntry || typeof pkgEntry !== "object") continue;
      const pkgMeta = pkgEntry.package ?? {};
      const pkgName = sanitizePlainText(pkgMeta.name, 140) || "unknown-package";
      const installedVersion = sanitizePlainText(pkgMeta.version, 80) || null;
      const vulns = pkgEntry.vulnerabilities;
      if (!Array.isArray(vulns)) continue;
      for (const v of vulns) {
        if (!v || typeof v !== "object") continue;
        const item = v;
        const id = sanitizePlainText(item.id, 60) || "OSV-UNKNOWN";
        const aliases = Array.isArray(item.aliases) ? item.aliases.map((a) => String(a)) : [];
        const cveId = aliases.find((a) => a.startsWith("CVE-")) ?? id;
        const summary = sanitizePlainText(item.summary, 180) || `${cveId} affecting ${pkgName}`;
        const details = redactSecrets(sanitizePlainText(item.details, 900)) || summary;
        let fixedVersion = null;
        if (Array.isArray(item.affected)) {
          for (const aff of item.affected) {
            if (!Array.isArray(aff?.ranges)) continue;
            for (const rng of aff.ranges) {
              if (!Array.isArray(rng?.events)) continue;
              for (const ev of rng.events) {
                if (typeof ev?.fixed === "string" && ev.fixed.trim()) {
                  fixedVersion = sanitizePlainText(ev.fixed, 80);
                  break;
                }
              }
              if (fixedVersion) break;
            }
            if (fixedVersion) break;
          }
        }
        const dbSpec = item.database_specific ?? {};
        const severity = dbSpec.severity ? normalizeSeverity(dbSpec.severity) : mapCvssSeverity(item.severity?.[0]?.score);
        const refs = Array.isArray(item.references) ? item.references.find((r) => r?.url)?.url ?? null : null;
        const risk = evaluateFindingRisk({
          severity,
          exploitAvailable: Boolean(details.toLowerCase().includes("exploit")),
          activelyExploited: false,
          environment: repoCtx.environment,
          internetExposed: repoCtx.internetExposed,
          hasFix: Boolean(fixedVersion),
          businessCriticality: repoCtx.businessCriticality,
          findingType: "vulnerability"
        });
        normalized.push({
          fingerprint: makeFingerprint([repoCtx.repoFullName, "osv-scanner", sourcePath, pkgName, cveId]),
          sourceScanner: "osv-scanner",
          findingType: "vulnerability",
          title: summary,
          severity,
          cveId,
          advisoryUrl: refs ? sanitizePlainText(refs, 300) : `https://osv.dev/vulnerability/${encodeURIComponent(id)}`,
          packageOrFile: `${pkgName} (${sourcePath})`,
          installedVersion,
          fixedVersion,
          description: details,
          redactedEvidence: redactSecrets(
            `Lockfile: ${sourcePath} | Package: ${pkgName} | Installed: ${installedVersion ?? "unknown"} | Advisory: ${id}`
          ),
          remediation: fixedVersion ? `Upgrade ${pkgName} to ${fixedVersion} or later in ${sourcePath} and regenerate lockfile.` : `Review ${cveId} advisory notes for ${pkgName} and apply recommended workaround.`,
          exploitAvailable: Boolean(details.toLowerCase().includes("exploit")),
          activelyExploited: false,
          filePath: sourcePath,
          lineNumber: null,
          priorityScore: risk.score,
          priorityBucket: risk.bucket,
          priorityAction: risk.recommendedAction,
          priorityReasons: risk.reasons
        });
      }
    }
  }
  return normalized;
}
async function detectScannerBinaries() {
  const trivyBinary = process.env.TRIVY_PATH?.trim() || "trivy";
  const osvBinary = process.env.OSV_SCANNER_PATH?.trim() || "osv-scanner";
  const checkBin = async (bin, args) => {
    try {
      await execFileAsync(bin, args, { timeout: 3e3, shell: false });
      return true;
    } catch {
      return false;
    }
  };
  const [trivyAvailable, osvAvailable] = await Promise.all([
    checkBin(trivyBinary, ["--version"]),
    checkBin(osvBinary, ["--version"])
  ]);
  return { trivyAvailable, trivyBinary, osvAvailable, osvBinary };
}
async function runIsolatedScannersOnGitUrl(params) {
  const availability = await detectScannerBinaries();
  if (!availability.trivyAvailable && !availability.osvAvailable) {
    throw new Error(
      "Real scanner binaries (trivy / osv-scanner) are not installed on this host. Install Trivy and OSV-Scanner or use Demonstration Mode."
    );
  }
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "commonly-scan-"));
  const repoDir = path.join(tmpRoot, "repo");
  try {
    await execFileAsync(
      "git",
      [
        "-c",
        "core.hooksPath=/dev/null",
        "clone",
        "--depth",
        "1",
        "--branch",
        params.branch || "main",
        "--single-branch",
        params.cloneUrlWithOptionalToken,
        repoDir
      ],
      {
        timeout: 45e3,
        shell: false,
        env: {
          PATH: process.env.PATH || "",
          GIT_TERMINAL_PROMPT: "0",
          HOME: tmpRoot
        }
      }
    );
    const findings = [];
    const ranScanners = [];
    const notes = [];
    if (availability.trivyAvailable) {
      const trivyOut = path.join(tmpRoot, "trivy.json");
      await execFileAsync(
        availability.trivyBinary,
        [
          "fs",
          "--scanners",
          "vuln,secret,misconfig",
          "--format",
          "json",
          "--output",
          trivyOut,
          "--quiet",
          repoDir
        ],
        {
          timeout: 6e4,
          shell: false,
          env: { PATH: process.env.PATH || "", HOME: tmpRoot }
        }
      );
      const raw = JSON.parse(await fs.readFile(trivyOut, "utf8"));
      findings.push(...normalizeTrivyReport(raw, params.repoCtx));
      ranScanners.push("trivy");
    } else {
      notes.push("Trivy binary not found on host; skipped.");
    }
    if (availability.osvAvailable) {
      try {
        const osvRes = await execFileAsync(
          availability.osvBinary,
          ["scan", "source", "--format", "json", "-r", repoDir],
          {
            timeout: 6e4,
            shell: false,
            env: { PATH: process.env.PATH || "", HOME: tmpRoot },
            maxBuffer: 10 * 1024 * 1024
          }
        );
        const parsedOsv = JSON.parse(osvRes.stdout || "{}");
        findings.push(...normalizeOsvReport(parsedOsv, params.repoCtx));
        ranScanners.push("osv-scanner");
      } catch (err) {
        const execErr = err;
        if (execErr.stdout && execErr.stdout.trim().startsWith("{")) {
          const parsedOsv = JSON.parse(execErr.stdout);
          findings.push(...normalizeOsvReport(parsedOsv, params.repoCtx));
          ranScanners.push("osv-scanner");
        } else {
          notes.push("OSV-Scanner execution reported an error without JSON output.");
        }
      }
    } else {
      notes.push("OSV-Scanner binary not found on host; skipped.");
    }
    return { findings, ranScanners, notes };
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true }).catch(() => void 0);
  }
}
function generateDemoScanFindings(repoCtx) {
  const sampleTrivyPayload = {
    Results: [
      {
        Target: "package-lock.json",
        Vulnerabilities: [
          {
            VulnerabilityID: "CVE-2024-4068",
            PkgName: "braces",
            InstalledVersion: "3.0.2",
            FixedVersion: "3.0.3",
            Severity: "HIGH",
            Title: "Uncontrolled resource consumption in braces",
            Description: "Passing unbalanced braces to braces.expand can cause excessive memory consumption and ReDoS under untrusted path glob patterns.",
            PrimaryURL: "https://avd.aquasec.com/nvd/cve-2024-4068"
          },
          {
            VulnerabilityID: "CVE-2024-39338",
            PkgName: "axios",
            InstalledVersion: "1.6.8",
            FixedVersion: "1.7.4",
            Severity: "HIGH",
            Title: "Server-Side Request Forgery via unexpected URL parsing in axios",
            Description: "Specially crafted protocol-relative URLs passed to axios may bypass host checks and leak credentials on internal networks.",
            PrimaryURL: "https://avd.aquasec.com/nvd/cve-2024-39338"
          }
        ]
      },
      {
        Target: "Dockerfile",
        Misconfigurations: [
          {
            ID: "AVD-DS-0002",
            Severity: "HIGH",
            Status: "FAIL",
            Title: "Container image runs as root user",
            Message: "Specify at least 1 USER command in Dockerfile with non-root user as argument.",
            Description: "Running containers as root increases blast radius if an application vulnerability allows command execution.",
            Resolution: "Add a dedicated non-root user (USER node) before the ENTRYPOINT/CMD directive.",
            PrimaryURL: "https://avd.aquasec.com/misconfig/ds002"
          }
        ]
      },
      {
        Target: "src/config/webhook.ts",
        Secrets: [
          {
            RuleID: "generic-api-key",
            Severity: "CRITICAL",
            Title: "Hardcoded webhook signing token in repository config",
            StartLine: 18,
            Match: "whsec_demo99a8b7c6d5e4f321"
          }
        ]
      }
    ]
  };
  const sampleOsvPayload = {
    results: [
      {
        source: { path: "apps/api/package-lock.json" },
        packages: [
          {
            package: { name: "express", version: "4.18.2" },
            vulnerabilities: [
              {
                id: "GHSA-rv95-896h-c2vc",
                aliases: ["CVE-2024-29041"],
                summary: "Open Redirect in Express response.location / res.redirect",
                details: "Versions of Express prior to 4.19.2 allow maliciously crafted URLs in res.redirect to redirect users to untrusted domains.",
                database_specific: { severity: "MEDIUM" },
                affected: [{ ranges: [{ events: [{ fixed: "4.19.2" }] }] }],
                references: [{ url: "https://github.com/expressjs/express/security/advisories/GHSA-rv95-896h-c2vc" }]
              }
            ]
          },
          {
            package: { name: "semver", version: "6.3.0" },
            vulnerabilities: [
              {
                id: "GHSA-c2qf-rxjj-qqgw",
                aliases: ["CVE-2022-25883"],
                summary: "Regular Expression Denial of Service (ReDoS) in semver",
                details: "Versions of semver before 7.5.2 (and 6.3.1) are vulnerable to ReDoS when parsing untrusted long version strings.",
                database_specific: { severity: "LOW" },
                affected: [{ ranges: [{ events: [{ fixed: "6.3.1" }] }] }],
                references: [{ url: "https://github.com/advisories/GHSA-c2qf-rxjj-qqgw" }]
              }
            ]
          }
        ]
      }
    ]
  };
  const trivyFindings = normalizeTrivyReport(sampleTrivyPayload, repoCtx);
  const osvFindings = normalizeOsvReport(sampleOsvPayload, repoCtx);
  const combined = [...trivyFindings, ...osvFindings];
  if (repoCtx.businessCriticality === "critical") {
    const extraTrivy = normalizeTrivyReport(
      {
        Results: [
          {
            Target: "requirements.txt",
            Vulnerabilities: [
              {
                VulnerabilityID: "CVE-2024-24790",
                PkgName: "cryptography",
                InstalledVersion: "41.0.3",
                FixedVersion: "42.0.4",
                Severity: "CRITICAL",
                SeveritySource: "nvd-kev",
                CweIDs: ["CWE-327"],
                Title: "NULL pointer / cryptographic validation bypass in cryptography package",
                Description: "Public exploit techniques exist for malformed PKCS12 handling in outdated cryptography versions.",
                PrimaryURL: "https://avd.aquasec.com/nvd/cve-2024-24790"
              }
            ]
          }
        ]
      },
      repoCtx
    );
    combined.unshift(...extraTrivy);
  }
  return combined;
}

// src/services/security/githubService.ts
import { createHmac, createSign, randomBytes, timingSafeEqual } from "node:crypto";
var EPHEMERAL_STATE_KEY = randomBytes(32).toString("hex");
function getStateSigningSecret(override) {
  const s = (override ?? process.env.GITHUB_APP_STATE_SECRET ?? process.env.GITHUB_WEBHOOK_SECRET ?? process.env.SESSION_SECRET ?? "").trim();
  return s || EPHEMERAL_STATE_KEY;
}
function getGitHubAppConfig() {
  const appId = process.env.GITHUB_APP_ID?.trim() || "";
  const privateKey = process.env.GITHUB_APP_PRIVATE_KEY?.trim() || "";
  const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET?.trim() || "";
  const clientId = process.env.GITHUB_APP_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET?.trim() || "";
  const appSlug = process.env.GITHUB_APP_SLUG?.trim() || null;
  const privateKeyPresent = Boolean(privateKey && !privateKey.includes("REPLACE_ME"));
  const webhookSecretPresent = Boolean(webhookSecret && !webhookSecret.includes("REPLACE_ME"));
  const clientIdPresent = Boolean(clientId && !clientId.includes("REPLACE_ME"));
  const clientSecretPresent = Boolean(clientSecret && !clientSecret.includes("REPLACE_ME"));
  const configured = Boolean(appId && privateKeyPresent);
  const oauthConfigured = Boolean(configured && clientIdPresent && clientSecretPresent);
  return {
    configured,
    oauthConfigured,
    appIdPresent: Boolean(appId),
    privateKeyPresent,
    webhookSecretPresent,
    clientIdPresent,
    clientSecretPresent,
    appSlug,
    installUrl: configured && appSlug ? `https://github.com/apps/${encodeURIComponent(appSlug)}/installations/new` : null
  };
}
function base64Url(input) {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function base64UrlDecode(input) {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - input.length % 4);
  return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}
function signOAuthStateToken(payload, secretOverride) {
  const encoded = base64Url(JSON.stringify(payload));
  const sig = base64Url(
    createHmac("sha256", getStateSigningSecret(secretOverride)).update(encoded).digest()
  );
  return `${encoded}.${sig}`;
}
function verifySignedOAuthStateToken(stateToken, secretOverride, nowSec = Math.floor(Date.now() / 1e3)) {
  if (!stateToken || typeof stateToken !== "string") return null;
  const parts = stateToken.trim().split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;
  const expectedSig = base64Url(
    createHmac("sha256", getStateSigningSecret(secretOverride)).update(encoded).digest()
  );
  const a = Buffer.from(expectedSig, "utf8");
  const b = Buffer.from(providedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(base64UrlDecode(encoded).toString("utf8"));
    if (typeof parsed.nonce !== "string" || !/^[a-f0-9]{24,64}$/i.test(parsed.nonce) || typeof parsed.userId !== "number" || !Number.isInteger(parsed.userId) || parsed.userId <= 0 || typeof parsed.orgId !== "number" || !Number.isInteger(parsed.orgId) || parsed.orgId <= 0 || typeof parsed.exp !== "number" || parsed.exp <= nowSec) {
      return null;
    }
    return {
      nonce: parsed.nonce,
      userId: parsed.userId,
      orgId: parsed.orgId,
      exp: parsed.exp
    };
  } catch {
    return null;
  }
}
function isDefaultBranchPush(ref, defaultBranch) {
  const cleanRef = (ref ?? "").trim();
  const cleanBranch = (defaultBranch ?? "").trim();
  if (!cleanRef || !cleanBranch) return false;
  return cleanRef === `refs/heads/${cleanBranch}`;
}
function evaluateInstallationClaim(params) {
  if (params.callerRole !== "admin") {
    return { allowed: false, reason: "Only a workspace admin can link a GitHub App installation." };
  }
  if (!/^\d+$/.test(params.installationId)) {
    return { allowed: false, reason: "Invalid numeric GitHub App installation ID." };
  }
  if (!params.accessibleInstallationIds.includes(params.installationId)) {
    return { allowed: false, reason: "You do not have access to this GitHub App installation." };
  }
  if (params.existingOwnerOrgId !== null && params.existingOwnerOrgId !== params.callerOrgId) {
    return { allowed: false, reason: "This GitHub App installation is already linked to another workspace." };
  }
  return { allowed: true };
}
function createGitHubAppJwt() {
  const appId = process.env.GITHUB_APP_ID?.trim();
  const rawKey = process.env.GITHUB_APP_PRIVATE_KEY?.trim();
  if (!appId || !rawKey) {
    throw new Error("GitHub App credentials (GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY) are not configured.");
  }
  const pemKey = rawKey.replace(/^["']|["']$/g, "").replace(/\\n/g, "\n").replace(/\r\n/g, "\n").trim();
  const now = Math.floor(Date.now() / 1e3);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64Url(
    JSON.stringify({
      iat: now - 60,
      exp: now + 9 * 60,
      iss: appId
    })
  );
  const signingInput = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = base64Url(signer.sign(pemKey));
  return `${signingInput}.${signature}`;
}
async function exchangeGitHubAppCodeForUserToken(code) {
  const clientId = process.env.GITHUB_APP_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("GitHub App OAuth credentials (GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET) are not configured.");
  }
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": "Commonly"
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code
    }),
    signal: AbortSignal.timeout(1e4)
  });
  if (!res.ok) {
    throw new Error(`GitHub OAuth token exchange failed (HTTP ${res.status}).`);
  }
  const json = await res.json();
  if (!json.access_token) {
    throw new Error(json.error_description || json.error || "GitHub did not return an authorization token.");
  }
  return json.access_token;
}
async function listUserAccessibleInstallations(userAccessToken) {
  const res = await fetch("https://api.github.com/user/installations?per_page=100", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${userAccessToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Commonly"
    },
    signal: AbortSignal.timeout(1e4)
  });
  if (!res.ok) {
    throw new Error(`Failed to verify GitHub App installations for user (HTTP ${res.status}).`);
  }
  const json = await res.json();
  return (json.installations ?? []).map((i) => ({
    id: String(i.id),
    accountLogin: i.account?.login || "github-org",
    accountType: i.account?.type || "Organization",
    permissions: i.permissions ?? {}
  }));
}
async function listUserInstallationRepositories(userAccessToken, installationId) {
  const res = await fetch(
    `https://api.github.com/user/installations/${encodeURIComponent(installationId)}/repositories?per_page=100`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${userAccessToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Commonly"
      },
      signal: AbortSignal.timeout(1e4)
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to list repositories for installation ${installationId} (HTTP ${res.status}).`);
  }
  const json = await res.json();
  return (json.repositories ?? []).map((r) => ({
    name: r.name,
    fullName: r.full_name,
    defaultBranch: r.default_branch || "main",
    visibility: r.visibility || (r.private ? "private" : "public")
  }));
}
async function getGitHubInstallationToken(installationId) {
  const jwt = createGitHubAppJwt();
  const instRes = await fetch(`https://api.github.com/app/installations/${encodeURIComponent(installationId)}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${jwt}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Commonly"
    },
    signal: AbortSignal.timeout(1e4)
  });
  let accountLogin;
  let accountType;
  if (instRes.ok) {
    const instJson = await instRes.json();
    accountLogin = instJson.account?.login;
    accountType = instJson.account?.type;
  }
  const tokenRes = await fetch(
    `https://api.github.com/app/installations/${encodeURIComponent(installationId)}/access_tokens`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${jwt}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Commonly"
      },
      signal: AbortSignal.timeout(1e4)
    }
  );
  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => "");
    throw new Error(`GitHub rejected installation token request (${tokenRes.status}): ${errText.slice(0, 160)}`);
  }
  const data = await tokenRes.json();
  return { token: data.token, accountLogin, accountType };
}
function verifyGitHubWebhookSignature(rawBody, signatureHeader, secretOverride) {
  const secret = (secretOverride ?? process.env.GITHUB_WEBHOOK_SECRET ?? "").trim();
  if (!secret || !signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const expectedHex = createHmac("sha256", secret).update(rawBody).digest("hex");
  const providedHex = signatureHeader.slice("sha256=".length).trim();
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const providedBuf = Buffer.from(providedHex, "hex");
  if (expectedBuf.length === 0 || expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

// src/services/security/liveRepoScanner.ts
import { createHash as createHash2 } from "node:crypto";
var GITHUB_API = "https://api.github.com";
var GITHUB_RAW = "https://raw.githubusercontent.com";
var OSV_API = "https://api.osv.dev/v1";
var REPO_NAME_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
var MAX_PACKAGES_PER_SCAN = 180;
var MAX_FILES_TO_INSPECT = 35;
var MAX_FILE_BYTES = 22e4;
var MAX_ADVISORIES_TO_HYDRATE = 25;
function isValidRepoFullName(fullName) {
  if (!REPO_NAME_RE.test(fullName)) return false;
  const [owner, repo] = fullName.split("/");
  if (!owner || !repo) return false;
  if (owner === "." || owner === ".." || repo === "." || repo === "..") return false;
  return true;
}
function makeFingerprint2(parts) {
  return createHash2("sha256").update(parts.map((p) => (p ?? "").trim().toLowerCase()).join("|")).digest("hex");
}
function githubHeaders(token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "Commonly-Security-Scanner"
  };
  if (token && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}
function cleanVersion(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/^[\^~>=<\s]+/, "");
  if (!trimmed || /^(latest|\*|workspace:|file:|git\+|http|npm:)/i.test(trimmed)) return null;
  const m = trimmed.match(/^(\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?)/);
  return m ? m[1] : null;
}
function cvssToSeverity(score) {
  if (!score) return null;
  const num = Number.parseFloat(score);
  if (Number.isFinite(num)) {
    if (num >= 9) return "critical";
    if (num >= 7) return "high";
    if (num >= 4) return "medium";
    return "low";
  }
  return null;
}
function inferOsvSeverity(vuln) {
  const dbSev = String(vuln.database_specific?.severity || "").toUpperCase();
  if (dbSev === "CRITICAL") return "critical";
  if (dbSev === "HIGH") return "high";
  if (dbSev === "MODERATE" || dbSev === "MEDIUM") return "medium";
  if (dbSev === "LOW") return "low";
  for (const s of vuln.severity ?? []) {
    const mapped = cvssToSeverity(s.score);
    if (mapped) return mapped;
  }
  return "medium";
}
function extractFixedVersion(vuln, pkgName) {
  const lower = pkgName.toLowerCase();
  for (const aff of vuln.affected ?? []) {
    if (aff.package?.name && aff.package.name.toLowerCase() !== lower) continue;
    for (const r of aff.ranges ?? []) {
      for (const ev of r.events ?? []) {
        if (ev.fixed) return ev.fixed;
      }
    }
  }
  return null;
}
async function fetchRepoFile(repoFullName, branch, filePath, token) {
  const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
  const encodedBranch = encodeURIComponent(branch);
  try {
    const url = `${GITHUB_RAW}/${repoFullName}/${encodedBranch}/${encodedPath}`;
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token.trim()}`, "User-Agent": "Commonly-Security-Scanner" } : { "User-Agent": "Commonly-Security-Scanner" },
      signal: AbortSignal.timeout(8e3)
    });
    if (!res.ok) return null;
    const contentLen = Number(res.headers.get("content-length") || "0");
    if (contentLen > MAX_FILE_BYTES) return null;
    const text2 = await res.text();
    return text2.length <= MAX_FILE_BYTES ? text2 : text2.slice(0, MAX_FILE_BYTES);
  } catch {
    return null;
  }
}
function parsePackageLock(content, filePath) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  try {
    const json = JSON.parse(content);
    if (json.packages && typeof json.packages === "object") {
      for (const [key, meta] of Object.entries(json.packages)) {
        if (!key.startsWith("node_modules/") || !meta?.version) continue;
        const name = key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length);
        const ver = cleanVersion(meta.version);
        if (!name || !ver) continue;
        const id = `${name}@${ver}`;
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ ecosystem: "npm", name, version: ver, filePath });
        if (out.length >= MAX_PACKAGES_PER_SCAN) break;
      }
    } else if (json.dependencies && typeof json.dependencies === "object") {
      for (const [name, meta] of Object.entries(json.dependencies)) {
        const ver = cleanVersion(meta?.version);
        if (!name || !ver) continue;
        const id = `${name}@${ver}`;
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ ecosystem: "npm", name, version: ver, filePath });
        if (out.length >= MAX_PACKAGES_PER_SCAN) break;
      }
    }
  } catch {
  }
  return out;
}
function parsePackageJson(content, filePath) {
  const out = [];
  try {
    const json = JSON.parse(content);
    for (const group of [json.dependencies, json.devDependencies]) {
      if (!group || typeof group !== "object") continue;
      for (const [name, spec] of Object.entries(group)) {
        const ver = cleanVersion(spec);
        if (!ver) continue;
        out.push({ ecosystem: "npm", name, version: ver, filePath });
        if (out.length >= MAX_PACKAGES_PER_SCAN) return out;
      }
    }
  } catch {
  }
  return out;
}
function parseRequirementsTxt(content, filePath) {
  const out = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split("#")[0].trim();
    const m = line.match(/^([A-Za-z0-9_.-]+)==(\d+\.\d+[A-Za-z0-9.-]*)/);
    if (m) {
      out.push({ ecosystem: "PyPI", name: m[1], version: m[2], filePath });
      if (out.length >= MAX_PACKAGES_PER_SCAN) break;
    }
  }
  return out;
}
function parseGoMod(content, filePath) {
  const out = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split("//")[0].trim();
    const m = line.match(/^([a-z0-9.-]+\.[a-z]{2,}\/[^\s]+)\s+v(\d+\.\d+\.\d+[A-Za-z0-9.-]*)/i);
    if (m) {
      out.push({ ecosystem: "Go", name: m[1], version: `v${m[2]}`, filePath });
      if (out.length >= MAX_PACKAGES_PER_SCAN) break;
    }
  }
  return out;
}
async function queryOsvPackages(packages, repoCtx) {
  if (packages.length === 0) return { findings: [], advisoriesCount: 0 };
  const capped = packages.slice(0, MAX_PACKAGES_PER_SCAN);
  const queries = capped.map((p) => ({
    package: { name: p.name, ecosystem: p.ecosystem },
    version: p.version
  }));
  const batchRes = await fetch(`${OSV_API}/querybatch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "Commonly-Security-Scanner" },
    body: JSON.stringify({ queries }),
    signal: AbortSignal.timeout(12e3)
  });
  if (!batchRes.ok) {
    throw new Error(`OSV.dev vulnerability database returned HTTP ${batchRes.status}.`);
  }
  const batchJson = await batchRes.json();
  const pairs = [];
  const uniqueIds = /* @__PURE__ */ new Set();
  const results = batchJson.results ?? [];
  for (let i = 0; i < results.length && i < capped.length; i++) {
    for (const v of results[i]?.vulns ?? []) {
      if (!v?.id) continue;
      pairs.push({ pkg: capped[i], vulnId: v.id });
      uniqueIds.add(v.id);
    }
  }
  if (pairs.length === 0) return { findings: [], advisoriesCount: 0 };
  const idsToFetch = [...uniqueIds].slice(0, MAX_ADVISORIES_TO_HYDRATE);
  const detailsMap = /* @__PURE__ */ new Map();
  const chunkSize = 6;
  for (let i = 0; i < idsToFetch.length; i += chunkSize) {
    const chunk = idsToFetch.slice(i, i + chunkSize);
    await Promise.all(
      chunk.map(async (id) => {
        try {
          const r = await fetch(`${OSV_API}/vulns/${encodeURIComponent(id)}`, {
            headers: { "User-Agent": "Commonly-Security-Scanner" },
            signal: AbortSignal.timeout(7e3)
          });
          if (r.ok) {
            const v = await r.json();
            detailsMap.set(id, v);
          }
        } catch {
        }
      })
    );
  }
  const findings = [];
  const seenKey = /* @__PURE__ */ new Set();
  for (const { pkg, vulnId } of pairs) {
    const dedupe = `${pkg.name}@${pkg.version}|${vulnId}`;
    if (seenKey.has(dedupe)) continue;
    seenKey.add(dedupe);
    const vuln = detailsMap.get(vulnId) ?? { id: vulnId };
    const cve = vuln.aliases?.find((a) => a.startsWith("CVE-")) ?? null;
    const severity = inferOsvSeverity(vuln);
    const fixedVersion = extractFixedVersion(vuln, pkg.name);
    const summary = sanitizePlainText(
      vuln.summary || vuln.details?.slice(0, 180) || `Known vulnerability ${vulnId} in ${pkg.name}`,
      220
    );
    const advisoryUrl = vuln.references?.find((r) => r.url?.startsWith("https://"))?.url || `https://osv.dev/vulnerability/${encodeURIComponent(vulnId)}`;
    const risk = evaluateFindingRisk({
      severity,
      exploitAvailable: Boolean(cve) && (severity === "critical" || severity === "high"),
      activelyExploited: false,
      environment: repoCtx.environment,
      internetExposed: repoCtx.internetExposed,
      hasFix: Boolean(fixedVersion),
      businessCriticality: repoCtx.businessCriticality,
      findingType: "vulnerability"
    });
    findings.push({
      fingerprint: makeFingerprint2([repoCtx.repoFullName, "live-osv", pkg.filePath, pkg.name, cve || vulnId]),
      sourceScanner: "osv-scanner",
      findingType: "vulnerability",
      title: `${cve || vulnId}: ${summary}`.slice(0, 180),
      severity,
      cveId: cve || vulnId,
      advisoryUrl,
      packageOrFile: pkg.name,
      installedVersion: pkg.version,
      fixedVersion,
      description: redactSecrets(
        vuln.details || `Live OSV.dev advisory ${vulnId} affecting ${pkg.name} ${pkg.version} (${pkg.ecosystem}).`,
        1200
      ),
      redactedEvidence: `${pkg.filePath}: ${pkg.name}@${pkg.version} matched ${cve || vulnId} via live OSV.dev lookup`,
      remediation: fixedVersion ? `Upgrade ${pkg.name} from ${pkg.version} to ${fixedVersion} or later, run tests, and re-scan to verify.` : `Review advisory ${cve || vulnId} on OSV.dev for mitigation steps or consider replacing ${pkg.name}.`,
      exploitAvailable: Boolean(cve) && (severity === "critical" || severity === "high"),
      activelyExploited: false,
      filePath: pkg.filePath,
      lineNumber: null,
      priorityScore: risk.score,
      priorityBucket: risk.bucket,
      priorityAction: risk.recommendedAction,
      priorityReasons: risk.reasons
    });
    if (findings.length >= 40) break;
  }
  return { findings, advisoriesCount: pairs.length };
}
var LIVE_SECRET_RULES = [
  {
    ruleId: "aws-access-key",
    label: "Possible AWS Access Key ID",
    severity: "critical",
    regex: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/
  },
  {
    ruleId: "github-token",
    label: "Possible GitHub Personal Access Token",
    severity: "critical",
    regex: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,255}\b|\bgithub_pat_[A-Za-z0-9_]{22,255}\b/
  },
  {
    ruleId: "stripe-live-key",
    label: "Possible Stripe Live Secret Key",
    severity: "critical",
    regex: /\b(sk|rk)_live_[0-9A-Za-z]{16,99}\b/
  },
  {
    ruleId: "slack-token",
    label: "Possible Slack API Token",
    severity: "high",
    regex: /\bxox[baprs]-[0-9A-Za-z-]{16,120}\b/
  },
  {
    ruleId: "private-key-block",
    label: "Embedded Private Key Block",
    severity: "critical",
    regex: /-----BEGIN (RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/
  },
  {
    ruleId: "db-uri-password",
    label: "Hardcoded Database URI Credentials",
    severity: "high",
    regex: /\b(postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis):\/\/([^:\s]+):([^@\s]{4,})@(?!localhost|127\.0\.0\.1|host|example)/i
  }
];
function isPlaceholderLine(line) {
  return /REPLACE_ME|YOUR_|EXAMPLE|DUMMY|FAKE|PLACEHOLDER|<.*>|\*\*\*\*|REDACTED|process\.env/i.test(line);
}
function scanFileForSecretsAndMisconfigs(filePath, content, repoCtx) {
  const out = [];
  const lowerPath = filePath.toLowerCase();
  const isExampleFile = /\.(example|sample|template)$/.test(lowerPath) || lowerPath.includes("test");
  const lines = content.split(/\r?\n/);
  if (!isExampleFile) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line || line.length > 500 || isPlaceholderLine(line)) continue;
      for (const rule of LIVE_SECRET_RULES) {
        const match = line.match(rule.regex);
        if (!match) continue;
        const masked = maskSecretSample(match[0]);
        const risk = evaluateFindingRisk({
          severity: rule.severity,
          exploitAvailable: true,
          activelyExploited: false,
          environment: repoCtx.environment,
          internetExposed: repoCtx.internetExposed,
          hasFix: true,
          businessCriticality: repoCtx.businessCriticality,
          findingType: "secret"
        });
        out.push({
          fingerprint: makeFingerprint2([repoCtx.repoFullName, "live-secret", rule.ruleId, filePath, String(i + 1)]),
          sourceScanner: "trivy",
          findingType: "secret",
          title: `${rule.label} in ${filePath}`,
          severity: rule.severity,
          cveId: null,
          advisoryUrl: null,
          packageOrFile: filePath,
          installedVersion: null,
          fixedVersion: null,
          description: `Live repository inspection detected a pattern matching ${rule.label} in ${filePath} at line ${i + 1}. The value has been masked and never stored in plain text.`,
          redactedEvidence: `${filePath}:${i + 1} -> ${masked}`,
          remediation: "Rotate the credential immediately in the provider console, revoke the exposed value, check audit logs for misuse, and move secrets into environment variables or a secret manager.",
          exploitAvailable: true,
          activelyExploited: false,
          filePath,
          lineNumber: i + 1,
          priorityScore: risk.score,
          priorityBucket: risk.bucket,
          priorityAction: risk.recommendedAction,
          priorityReasons: risk.reasons
        });
        if (out.length >= 15) break;
      }
      if (out.length >= 15) break;
    }
  }
  const baseName = lowerPath.split("/").pop() || "";
  if ((baseName === ".env" || baseName === ".env.production" || baseName === ".env.local") && !isExampleFile) {
    const risk = evaluateFindingRisk({
      severity: "high",
      exploitAvailable: false,
      activelyExploited: false,
      environment: repoCtx.environment,
      internetExposed: repoCtx.internetExposed,
      hasFix: true,
      businessCriticality: repoCtx.businessCriticality,
      findingType: "misconfiguration"
    });
    out.push({
      fingerprint: makeFingerprint2([repoCtx.repoFullName, "live-config", "committed-env", filePath]),
      sourceScanner: "trivy",
      findingType: "misconfiguration",
      title: `Environment file committed to git: ${filePath}`,
      severity: "high",
      cveId: null,
      advisoryUrl: null,
      packageOrFile: filePath,
      installedVersion: null,
      fixedVersion: null,
      description: `${filePath} is committed directly to version control. Environment files frequently contain secrets or private configuration.`,
      redactedEvidence: `Tracked file detected: ${filePath}`,
      remediation: "Remove the file from git tracking, add it to .gitignore, rotate any secrets inside it, and commit a placeholder .env.example instead.",
      exploitAvailable: false,
      activelyExploited: false,
      filePath,
      lineNumber: 1,
      priorityScore: risk.score,
      priorityBucket: risk.bucket,
      priorityAction: risk.recommendedAction,
      priorityReasons: risk.reasons
    });
  }
  if (baseName === "dockerfile" || baseName.startsWith("dockerfile.")) {
    const hasUser = /^\s*USER\s+(?!root\b|0\b)\S+/im.test(content);
    const hasLatest = /^\s*FROM\s+\S+:latest(\s|$)/im.test(content);
    if (!hasUser) {
      const risk = evaluateFindingRisk({
        severity: "medium",
        exploitAvailable: false,
        activelyExploited: false,
        environment: repoCtx.environment,
        internetExposed: repoCtx.internetExposed,
        hasFix: true,
        businessCriticality: repoCtx.businessCriticality,
        findingType: "misconfiguration"
      });
      out.push({
        fingerprint: makeFingerprint2([repoCtx.repoFullName, "live-config", "docker-no-user", filePath]),
        sourceScanner: "trivy",
        findingType: "misconfiguration",
        title: `Container runs without non-root USER in ${filePath}`,
        severity: "medium",
        cveId: null,
        advisoryUrl: null,
        packageOrFile: filePath,
        installedVersion: null,
        fixedVersion: null,
        description: `No non-root USER instruction was detected in ${filePath}. Running containers as root increases blast radius after a compromise.`,
        redactedEvidence: `${filePath}: missing non-root USER instruction`,
        remediation: "Create and switch to a dedicated non-root user (for example USER node or USER appuser) before the CMD/ENTRYPOINT instruction.",
        exploitAvailable: false,
        activelyExploited: false,
        filePath,
        lineNumber: 1,
        priorityScore: risk.score,
        priorityBucket: risk.bucket,
        priorityAction: risk.recommendedAction,
        priorityReasons: risk.reasons
      });
    }
    if (hasLatest) {
      const risk = evaluateFindingRisk({
        severity: "low",
        exploitAvailable: false,
        activelyExploited: false,
        environment: repoCtx.environment,
        internetExposed: repoCtx.internetExposed,
        hasFix: true,
        businessCriticality: repoCtx.businessCriticality,
        findingType: "misconfiguration"
      });
      out.push({
        fingerprint: makeFingerprint2([repoCtx.repoFullName, "live-config", "docker-latest", filePath]),
        sourceScanner: "trivy",
        findingType: "misconfiguration",
        title: `Unpinned :latest base image tag in ${filePath}`,
        severity: "low",
        cveId: null,
        advisoryUrl: null,
        packageOrFile: filePath,
        installedVersion: null,
        fixedVersion: null,
        description: `${filePath} uses a floating :latest container image tag, which can pull unexpected or vulnerable updates between builds.`,
        redactedEvidence: `${filePath}: FROM ...:latest`,
        remediation: "Pin the base image to an explicit version tag or SHA-256 digest.",
        exploitAvailable: false,
        activelyExploited: false,
        filePath,
        lineNumber: 1,
        priorityScore: risk.score,
        priorityBucket: risk.bucket,
        priorityAction: risk.recommendedAction,
        priorityReasons: risk.reasons
      });
    }
  }
  if (/\.(tf|yaml|yml|json)$/.test(lowerPath)) {
    if (/acl\s*=\s*["']public-read(-write)?["']/i.test(content)) {
      const risk = evaluateFindingRisk({
        severity: "critical",
        exploitAvailable: true,
        activelyExploited: false,
        environment: repoCtx.environment,
        internetExposed: true,
        hasFix: true,
        businessCriticality: repoCtx.businessCriticality,
        findingType: "misconfiguration"
      });
      out.push({
        fingerprint: makeFingerprint2([repoCtx.repoFullName, "live-config", "public-bucket-acl", filePath]),
        sourceScanner: "trivy",
        findingType: "misconfiguration",
        title: `Public storage ACL configured in ${filePath}`,
        severity: "critical",
        cveId: null,
        advisoryUrl: null,
        packageOrFile: filePath,
        installedVersion: null,
        fixedVersion: null,
        description: `Detected public-read or public-read-write ACL setting inside ${filePath}.`,
        redactedEvidence: `${filePath}: acl = "public-read*"`,
        remediation: "Change bucket ACL to private, enable block public access settings, and grant least-privilege IAM permissions.",
        exploitAvailable: true,
        activelyExploited: false,
        filePath,
        lineNumber: null,
        priorityScore: risk.score,
        priorityBucket: risk.bucket,
        priorityAction: risk.recommendedAction,
        priorityReasons: risk.reasons
      });
    }
  }
  if (lowerPath.includes(".github/workflows/") && /\.(yml|yaml)$/.test(lowerPath)) {
    if (/permissions:\s*write-all/i.test(content)) {
      const risk = evaluateFindingRisk({
        severity: "high",
        exploitAvailable: false,
        activelyExploited: false,
        environment: repoCtx.environment,
        internetExposed: repoCtx.internetExposed,
        hasFix: true,
        businessCriticality: repoCtx.businessCriticality,
        findingType: "misconfiguration"
      });
      out.push({
        fingerprint: makeFingerprint2([repoCtx.repoFullName, "live-config", "gha-write-all", filePath]),
        sourceScanner: "trivy",
        findingType: "misconfiguration",
        title: `GitHub Actions workflow uses permissions: write-all (${filePath})`,
        severity: "high",
        cveId: null,
        advisoryUrl: null,
        packageOrFile: filePath,
        installedVersion: null,
        fixedVersion: null,
        description: `Workflow ${filePath} requests blanket write-all token permissions instead of least privilege.`,
        redactedEvidence: `${filePath}: permissions: write-all`,
        remediation: "Replace write-all with explicit minimal permissions (for example contents: read).",
        exploitAvailable: false,
        activelyExploited: false,
        filePath,
        lineNumber: null,
        priorityScore: risk.score,
        priorityBucket: risk.bucket,
        priorityAction: risk.recommendedAction,
        priorityReasons: risk.reasons
      });
    }
  }
  if (/\.(js|ts|mjs|cjs|py)$/.test(lowerPath) && !isExampleFile) {
    if (/rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]0['"]/i.test(content)) {
      const risk = evaluateFindingRisk({
        severity: "high",
        exploitAvailable: false,
        activelyExploited: false,
        environment: repoCtx.environment,
        internetExposed: repoCtx.internetExposed,
        hasFix: true,
        businessCriticality: repoCtx.businessCriticality,
        findingType: "misconfiguration"
      });
      out.push({
        fingerprint: makeFingerprint2([repoCtx.repoFullName, "live-config", "tls-disabled", filePath]),
        sourceScanner: "trivy",
        findingType: "misconfiguration",
        title: `TLS certificate verification disabled in ${filePath}`,
        severity: "high",
        cveId: null,
        advisoryUrl: null,
        packageOrFile: filePath,
        installedVersion: null,
        fixedVersion: null,
        description: `${filePath} disables TLS certificate validation, exposing outbound requests to interception.`,
        redactedEvidence: `${filePath}: rejectUnauthorized: false / TLS check disabled`,
        remediation: "Remove the TLS bypass and configure trusted CA certificates instead.",
        exploitAvailable: false,
        activelyExploited: false,
        filePath,
        lineNumber: null,
        priorityScore: risk.score,
        priorityBucket: risk.bucket,
        priorityAction: risk.recommendedAction,
        priorityReasons: risk.reasons
      });
    }
  }
  return out;
}
async function runLiveGitHubAndOsvScan(params) {
  const fullName = params.repoCtx.repoFullName.trim();
  if (!isValidRepoFullName(fullName)) {
    throw new Error("Invalid repository name. Expected format: owner/repository.");
  }
  const headers = githubHeaders(params.githubToken);
  let branchUsed = params.branch?.trim() || "main";
  const metaRes = await fetch(`${GITHUB_API}/repos/${fullName}`, {
    headers,
    signal: AbortSignal.timeout(8e3)
  });
  if (metaRes.status === 401) {
    throw new Error(
      "GitHub rejected the provided token (HTTP 401). Check that the token is valid, not expired, and has read-only repository contents access."
    );
  }
  if (metaRes.status === 404) {
    throw new Error(
      `GitHub repository "${fullName}" was not found or is private. For private repos, supply a read-only GitHub token when scanning or connect a GitHub App.`
    );
  }
  if (metaRes.status === 403) {
    throw new Error(
      "GitHub API rate limit reached for unauthenticated requests. Try again shortly or provide a read-only GitHub token for this scan."
    );
  }
  if (!metaRes.ok) {
    throw new Error(`Unable to read repository metadata from GitHub (HTTP ${metaRes.status}).`);
  }
  const metaJson = await metaRes.json();
  if (metaJson.default_branch && (!params.branch || params.branch === "main")) {
    branchUsed = metaJson.default_branch;
  }
  let treeRes = await fetch(
    `${GITHUB_API}/repos/${fullName}/git/trees/${encodeURIComponent(branchUsed)}?recursive=1`,
    { headers, signal: AbortSignal.timeout(1e4) }
  );
  if (treeRes.status === 404 && metaJson.default_branch && metaJson.default_branch !== branchUsed) {
    branchUsed = metaJson.default_branch;
    treeRes = await fetch(
      `${GITHUB_API}/repos/${fullName}/git/trees/${encodeURIComponent(branchUsed)}?recursive=1`,
      { headers, signal: AbortSignal.timeout(1e4) }
    );
  }
  if (!treeRes.ok) {
    throw new Error(`Could not list repository files on branch "${branchUsed}" (HTTP ${treeRes.status}).`);
  }
  const treeJson = await treeRes.json();
  const incompleteReasons = [];
  const treeTruncated = Boolean(treeJson.truncated);
  if (treeTruncated) {
    incompleteReasons.push("GitHub returned a truncated file tree for this repository.");
  }
  const blobs = (treeJson.tree ?? []).filter((e) => e.type === "blob" && !e.path.includes("node_modules/"));
  const allLockPaths = blobs.map((b) => b.path).filter((p) => {
    const base = p.split("/").pop() || "";
    return base === "package-lock.json" || base === "package.json" || base === "requirements.txt" || base === "go.mod";
  });
  if (allLockPaths.length > 8) {
    incompleteReasons.push(`Only 8 of ${allLockPaths.length} dependency manifests were inspected.`);
  }
  const lockPaths = allLockPaths.slice(0, 8);
  const lockDirs = new Set(
    lockPaths.filter((p) => p.endsWith("package-lock.json")).map((p) => p.split("/").slice(0, -1).join("/"))
  );
  const selectedManifests = lockPaths.filter((p) => {
    if (p.endsWith("package.json")) {
      const dir = p.split("/").slice(0, -1).join("/");
      return !lockDirs.has(dir);
    }
    return true;
  });
  const packages = [];
  const scannedManifests = [];
  let manifestSkipped = false;
  for (const mf of selectedManifests) {
    const content = await fetchRepoFile(fullName, branchUsed, mf, params.githubToken);
    if (!content) {
      manifestSkipped = true;
      incompleteReasons.push(`Could not fetch manifest ${mf}.`);
      continue;
    }
    scannedManifests.push(mf);
    if (mf.endsWith("package-lock.json")) packages.push(...parsePackageLock(content, mf));
    else if (mf.endsWith("package.json")) packages.push(...parsePackageJson(content, mf));
    else if (mf.endsWith("requirements.txt")) packages.push(...parseRequirementsTxt(content, mf));
    else if (mf.endsWith("go.mod")) packages.push(...parseGoMod(content, mf));
    if (packages.length >= MAX_PACKAGES_PER_SCAN) {
      incompleteReasons.push(`Dependency scan capped at ${MAX_PACKAGES_PER_SCAN} packages.`);
      break;
    }
  }
  const findings = [];
  const ranScanners = [];
  const notes = [];
  let advisoriesFound = 0;
  let osvComplete = false;
  if (packages.length === 0) {
    osvComplete = !manifestSkipped && !treeTruncated && allLockPaths.length <= 8;
    if (osvComplete) {
      ranScanners.push("osv-scanner");
    }
    notes.push("No supported dependency manifests (package-lock.json, package.json, requirements.txt, go.mod) found to query on OSV.dev.");
  } else {
    try {
      const osvRes = await queryOsvPackages(packages, params.repoCtx);
      findings.push(...osvRes.findings);
      advisoriesFound = osvRes.advisoriesCount;
      osvComplete = !manifestSkipped && !treeTruncated && allLockPaths.length <= 8 && packages.length < MAX_PACKAGES_PER_SCAN;
      if (osvComplete) {
        ranScanners.push("osv-scanner");
      }
      notes.push(`Checked ${packages.length} dependency version(s) against live OSV.dev API.`);
    } catch (err) {
      osvComplete = false;
      const errMsg = err instanceof Error ? err.message : "unavailable";
      incompleteReasons.push(`OSV.dev lookup failed: ${errMsg}`);
      notes.push(`OSV.dev lookup warning: ${errMsg}`);
    }
  }
  const candidateFiles = blobs.filter((b) => (b.size ?? 0) <= MAX_FILE_BYTES).map((b) => b.path).filter((p) => {
    const lower = p.toLowerCase();
    if (/(dist\/|build\/|coverage\/|\.min\.js$|\.lock$|package-lock\.json$|\.png$|\.jpg$|\.svg$|\.mp4$|\.pdf$|\.woff)/.test(lower)) {
      return false;
    }
    const base = lower.split("/").pop() || "";
    if (base === ".env" || base === ".env.local" || base === ".env.production") return true;
    if (base === "dockerfile" || base.startsWith("dockerfile.")) return true;
    if (lower.includes(".github/workflows/") && /\.(yml|yaml)$/.test(lower)) return true;
    if (/\.(tf|tfvars)$/.test(lower)) return true;
    if (/(config|server|auth|firebase|db|database|env|secret|api|deploy|docker|k8s|helm)/.test(lower) && /\.(js|ts|mjs|py|yml|yaml|json)$/.test(lower)) {
      return true;
    }
    return false;
  });
  if (candidateFiles.length > MAX_FILES_TO_INSPECT) {
    incompleteReasons.push(`Only ${MAX_FILES_TO_INSPECT} of ${candidateFiles.length} config/source files were inspected.`);
  }
  const filesToInspect = candidateFiles.slice(0, MAX_FILES_TO_INSPECT);
  let filesScanned = 0;
  let filesSkipped = false;
  let secretsFound = 0;
  let misconfigsFound = 0;
  const scannedFiles = [];
  const batchSize = 5;
  for (let i = 0; i < filesToInspect.length; i += batchSize) {
    const batch = filesToInspect.slice(i, i + batchSize);
    const fetched = await Promise.all(
      batch.map(async (fp) => ({ fp, content: await fetchRepoFile(fullName, branchUsed, fp, params.githubToken) }))
    );
    for (const item of fetched) {
      if (item.content === null) {
        filesSkipped = true;
        incompleteReasons.push(`Could not fetch file ${item.fp}.`);
        continue;
      }
      filesScanned += 1;
      scannedFiles.push(item.fp);
      const found = scanFileForSecretsAndMisconfigs(item.fp, item.content, params.repoCtx);
      for (const f of found) {
        if (f.findingType === "secret") secretsFound += 1;
        else if (f.findingType === "misconfiguration") misconfigsFound += 1;
        findings.push(f);
      }
    }
  }
  const fileScanComplete = !treeTruncated && !filesSkipped && candidateFiles.length <= MAX_FILES_TO_INSPECT;
  if (fileScanComplete) {
    ranScanners.push("trivy");
  }
  notes.push(`Inspected ${filesScanned} config/source file(s) on branch "${branchUsed}" for secrets and misconfigurations.`);
  const complete = osvComplete && fileScanComplete && incompleteReasons.length === 0;
  if (!complete) {
    notes.push(`Partial scan \u2014 existing open findings will not be auto-closed (${incompleteReasons.join(" ")})`);
  }
  return {
    findings,
    ranScanners,
    notes,
    stats: {
      branchUsed,
      filesScanned,
      packagesChecked: packages.length,
      advisoriesFound,
      secretsFound,
      misconfigsFound,
      complete,
      truncated: treeTruncated,
      rateLimited: false,
      osvComplete,
      scannedFiles: [.../* @__PURE__ */ new Set([...scannedFiles, ...scannedManifests])],
      scannedManifests,
      blobPaths: blobs.map((b) => b.path),
      incompleteReasons
    }
  };
}
var GITHUB_LOGIN_RE = /^[A-Za-z0-9-]{1,39}$/;
var GITHUB_NUMERIC_ID_RE = /^\d{1,20}$/;
async function listGitHubUserRepositories(params) {
  const token = params.githubToken?.trim() || "";
  const numericId = params.githubUserId?.trim() || "";
  const mapRepo = (r) => {
    if (!r.full_name || !isValidRepoFullName(r.full_name)) return null;
    return {
      fullName: r.full_name,
      name: sanitizePlainText(r.name || r.full_name.split("/")[1], 100),
      defaultBranch: sanitizePlainText(r.default_branch || "main", 60) || "main",
      visibility: r.private ? "private" : "public",
      language: r.language ? sanitizePlainText(r.language, 40) : null,
      updatedAt: r.updated_at || null,
      description: r.description ? sanitizePlainText(r.description, 180) : null
    };
  };
  if (token) {
    const headers = githubHeaders(token);
    const userRes = await fetch(`${GITHUB_API}/user`, {
      headers,
      signal: AbortSignal.timeout(8e3)
    });
    if (userRes.status === 401) {
      throw new Error("GitHub session token expired or was rejected. Reconnect your GitHub account to continue.");
    }
    if (userRes.status === 403) {
      throw new Error("GitHub API rate limit reached. Please try again in a moment.");
    }
    if (!userRes.ok) {
      throw new Error(`Could not fetch GitHub profile (HTTP ${userRes.status}).`);
    }
    const userJson = await userRes.json();
    const login = userJson.login || "github-user";
    const reposRes = await fetch(
      `${GITHUB_API}/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator,organization_member`,
      { headers, signal: AbortSignal.timeout(1e4) }
    );
    if (!reposRes.ok) {
      throw new Error(`Could not list GitHub repositories (HTTP ${reposRes.status}).`);
    }
    const reposJson = await reposRes.json();
    const repos = (Array.isArray(reposJson) ? reposJson : []).map(mapRepo).filter((item) => item !== null);
    return { login, includesPrivate: true, repos };
  }
  if (numericId) {
    if (!GITHUB_NUMERIC_ID_RE.test(numericId)) {
      throw new Error("Invalid GitHub user ID.");
    }
    const headers = githubHeaders();
    const userRes = await fetch(`${GITHUB_API}/user/${numericId}`, {
      headers,
      signal: AbortSignal.timeout(8e3)
    });
    if (userRes.status === 403) {
      throw new Error("GitHub API rate limit reached for unauthenticated requests. Connect your read-only GitHub identity or try again shortly.");
    }
    if (!userRes.ok) {
      throw new Error(`Could not resolve GitHub account (HTTP ${userRes.status}).`);
    }
    const userJson = await userRes.json();
    const login = userJson.login || "";
    if (!GITHUB_LOGIN_RE.test(login)) {
      throw new Error("GitHub returned an unexpected username.");
    }
    const reposRes = await fetch(
      `${GITHUB_API}/users/${encodeURIComponent(login)}/repos?sort=updated&per_page=50&type=owner`,
      { headers, signal: AbortSignal.timeout(1e4) }
    );
    if (reposRes.status === 403) {
      throw new Error("GitHub API rate limit reached. Connect your read-only GitHub identity or try again shortly.");
    }
    if (!reposRes.ok) {
      throw new Error(`Could not list public repositories for ${login} (HTTP ${reposRes.status}).`);
    }
    const reposJson = await reposRes.json();
    const repos = (Array.isArray(reposJson) ? reposJson : []).map(mapRepo).filter((item) => item !== null);
    return { login, includesPrivate: false, repos };
  }
  throw new Error("Sign in with GitHub or provide a GitHub token to list your repositories.");
}

// src/services/security/verificationPolicy.ts
function normalizePath(p) {
  return p.trim().replace(/^\.\/+/, "").replace(/^\/+/, "").toLowerCase();
}
function normalizeScanner(scanner) {
  const s = scanner.trim().toLowerCase();
  if (s === "osv-dev-live") return "osv-scanner";
  if (s === "commonly-live-secrets-config") return "trivy";
  return s;
}
function evaluateAutoCloseEligibility(finding, scan) {
  if (scan.stillDetected) {
    return { shouldClose: false, reason: "Finding is still present in the latest scan." };
  }
  if (scan.status !== "completed") {
    return { shouldClose: false, reason: `Scan did not complete (status: ${scan.status}).` };
  }
  if (scan.rateLimited) {
    return { shouldClose: false, reason: "Scan hit a rate limit and cannot verify fixes." };
  }
  if (scan.truncated) {
    return { shouldClose: false, reason: "Repository file tree was truncated; cannot verify fixes." };
  }
  if (!scan.isComplete) {
    return { shouldClose: false, reason: "Scan was partial or had skipped/failed files; nothing auto-closed." };
  }
  if (finding.repositoryId !== scan.repositoryId) {
    return { shouldClose: false, reason: "Scan belongs to a different repository." };
  }
  if (finding.isDemo !== scan.isDemo) {
    return { shouldClose: false, reason: "Demo and real scans cannot close each other\u2019s findings." };
  }
  const scanBranch = scan.branch.trim();
  if (!scanBranch) {
    return { shouldClose: false, reason: "Scan branch is missing; cannot verify branch coverage." };
  }
  if (finding.branch && finding.branch.trim() && finding.branch.trim() !== scanBranch) {
    return {
      shouldClose: false,
      reason: `Branch mismatch (finding on "${finding.branch.trim()}", scan ran on "${scanBranch}").`
    };
  }
  const findingScanner = normalizeScanner(finding.sourceScanner);
  const completedSet = new Set(scan.completedScanners.map(normalizeScanner));
  if (!findingScanner || !completedSet.has(findingScanner)) {
    return {
      shouldClose: false,
      reason: `Scanner "${finding.sourceScanner}" did not complete in this scan.`
    };
  }
  if (scan.coveredFiles !== void 0) {
    const coveredSet = new Set(
      (Array.isArray(scan.coveredFiles) ? scan.coveredFiles : Array.from(scan.coveredFiles)).map(normalizePath)
    );
    const deletedSet = new Set(
      scan.deletedFiles ? (Array.isArray(scan.deletedFiles) ? scan.deletedFiles : Array.from(scan.deletedFiles)).map(normalizePath) : []
    );
    const paths = (finding.filePaths ?? []).map(normalizePath).filter(Boolean);
    if (paths.length === 0) {
      return {
        shouldClose: false,
        reason: "Finding has no recorded file path to verify coverage against a file-scoped scan."
      };
    }
    const missing = paths.filter((p) => !coveredSet.has(p) && !deletedSet.has(p));
    if (missing.length > 0) {
      return {
        shouldClose: false,
        reason: `File(s) were not covered by this scan: ${missing.slice(0, 3).join(", ")}.`
      };
    }
  }
  if (finding.findingType === "secret" && !finding.rotationConfirmed) {
    return {
      shouldClose: false,
      reason: "Leaked secrets stay open until a person also confirms rotation."
    };
  }
  return {
    shouldClose: true,
    reason: "Verified absent by a complete rescan with the same scanner, repository, branch, and file coverage (including confirmed deletions)."
  };
}

// src/services/security/securityStore.ts
function slugify(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${base || "workspace"}-${rand}`;
}
async function logAuditEvent(params) {
  await db.insert(auditLogs).values({
    orgId: params.orgId,
    actorUserId: params.actorUserId ?? null,
    actorEmail: sanitizePlainText(params.actorEmail, 140) || "system",
    action: sanitizePlainText(params.action, 100),
    resourceType: sanitizePlainText(params.resourceType, 60),
    resourceId: String(params.resourceId).slice(0, 80),
    detailsJson: JSON.stringify(params.details ?? {})
  });
}
async function listUserMemberships(userId) {
  return db.select({
    orgId: organisations.id,
    orgName: organisations.name,
    slug: organisations.slug,
    industry: organisations.industry,
    sizeBand: organisations.sizeBand,
    onboardingCompleted: organisations.onboardingCompleted,
    role: organisationMemberships.role
  }).from(organisationMemberships).innerJoin(organisations, eq2(organisationMemberships.orgId, organisations.id)).where(
    and2(
      eq2(organisationMemberships.userId, userId),
      eq2(organisationMemberships.status, "active")
    )
  ).orderBy(organisations.id);
}
async function createWorkspaceForUser(params) {
  const cleanName = sanitizePlainText(params.companyName, 120);
  if (!cleanName || cleanName.length < 2) {
    throw new Error("Company name must be at least 2 characters.");
  }
  const [org] = await db.insert(organisations).values({
    name: cleanName,
    slug: slugify(cleanName),
    industry: sanitizePlainText(params.industry, 80) || "SaaS / Software",
    sizeBand: sanitizePlainText(params.sizeBand, 40) || "11-50",
    onboardingCompleted: true,
    settingsJson: JSON.stringify({
      autoScanOnPush: true,
      severityThreshold: "high",
      retentionDays: 90,
      slaPolicy: { critical: 7, high: 14, medium: 30, low: 90 },
      notifications: {
        emailEnabled: false,
        slackWebhookConfigured: false
      }
    })
  }).returning();
  await db.insert(organisationMemberships).values({
    orgId: org.id,
    userId: params.userId,
    invitedEmail: params.userEmail.toLowerCase(),
    role: "admin",
    status: "active"
  });
  await db.update(users).set({ activeOrgId: org.id, updatedAt: /* @__PURE__ */ new Date() }).where(eq2(users.id, params.userId));
  await logAuditEvent({
    orgId: org.id,
    actorUserId: params.userId,
    actorEmail: params.userEmail,
    action: "organisation.created",
    resourceType: "organisation",
    resourceId: org.id,
    details: { name: org.name, seedDemo: params.seedDemo }
  });
  if (params.seedDemo) {
    await setupDemoWorkspace(org.id, params.userId, params.userEmail);
  }
  return org;
}
async function setupDemoWorkspace(orgId, userId, userEmail) {
  const existingDemos = await db.select({ id: repositories.id }).from(repositories).where(and2(eq2(repositories.orgId, orgId), eq2(repositories.isDemo, true)));
  if (existingDemos.length > 0) {
    return { alreadySeeded: true, repositoryCount: existingDemos.length };
  }
  const [demoInstall] = await db.insert(githubInstallations).values({
    orgId,
    installationId: `demo-inst-${orgId}`,
    accountLogin: "commonly-demo-org",
    accountType: "Organization",
    permissionsJson: JSON.stringify({ contents: "read", metadata: "read", pull_requests: "read" }),
    status: "demo",
    isDemo: true,
    connectedByUserId: userId
  }).returning();
  const demoRepos = [
    {
      name: "billing-core-api",
      fullName: "commonly-demo-org/billing-core-api",
      environment: "production",
      internetExposed: true,
      businessCriticality: "critical"
    },
    {
      name: "customer-portal-web",
      fullName: "commonly-demo-org/customer-portal-web",
      environment: "production",
      internetExposed: true,
      businessCriticality: "high"
    },
    {
      name: "internal-etl-worker",
      fullName: "commonly-demo-org/internal-etl-worker",
      environment: "internal",
      internetExposed: false,
      businessCriticality: "medium"
    }
  ];
  for (const r of demoRepos) {
    const [repo] = await db.insert(repositories).values({
      orgId,
      installationId: demoInstall.id,
      name: r.name,
      fullName: r.fullName,
      defaultBranch: "main",
      visibility: "private",
      environment: r.environment,
      internetExposed: r.internetExposed,
      businessCriticality: r.businessCriticality,
      isDemo: true,
      status: "active"
    }).returning();
    await executeDemoScanForRepo({
      orgId,
      repositoryId: repo.id,
      userId,
      userEmail
    });
  }
  return { alreadySeeded: false, repositoryCount: demoRepos.length };
}
async function persistNormalizedScanFindings(params) {
  const { orgId, repositoryId, scanJobId, findings, isDemo } = params;
  const scanBranch = (params.verification?.branch ?? "").trim();
  if (!scanBranch) {
    throw new Error("Scan branch is required for persisting scan findings.");
  }
  const now = /* @__PURE__ */ new Date();
  const seenFingerprints = [];
  const [orgRow] = await db.select({ settingsJson: organisations.settingsJson }).from(organisations).where(eq2(organisations.id, orgId)).limit(1);
  const slaPolicy = parseSlaPolicy(orgRow?.settingsJson);
  for (const item of findings) {
    seenFingerprints.push(item.fingerprint);
    const dedupeKey = computeDedupeKey({
      asset: item.packageOrFile,
      cveId: item.cveId,
      findingType: item.findingType,
      title: item.title
    });
    const [existing] = await db.select().from(securityFindings).where(
      and2(
        eq2(securityFindings.orgId, orgId),
        or(
          eq2(securityFindings.fingerprint, item.fingerprint),
          and2(
            eq2(securityFindings.repositoryId, repositoryId),
            eq2(securityFindings.dedupeKey, dedupeKey),
            eq2(securityFindings.isDemo, isDemo)
          )
        )
      )
    ).limit(1);
    let findingId;
    if (existing) {
      const wasClosed = isClosedFindingStatus(existing.status);
      const hadRotationConfirmed = Boolean(existing.rotationConfirmedAt);
      const isSecret = existing.findingType === "secret" || item.findingType === "secret";
      const shouldReopen = wasClosed || isSecret && hadRotationConfirmed;
      const nextStatus = shouldReopen ? "open" : existing.status;
      const isDuplicateAlert = existing.fingerprint !== item.fingerprint;
      const ageDays = Math.max(
        0,
        Math.floor((now.getTime() - new Date(existing.firstDetectedAt).getTime()) / 864e5)
      );
      const recalculated = evaluateFindingRisk({
        severity: item.severity,
        exploitAvailable: item.exploitAvailable,
        activelyExploited: item.activelyExploited,
        environment: "production",
        internetExposed: true,
        hasFix: Boolean(item.fixedVersion),
        businessCriticality: "high",
        findingType: item.findingType,
        ageDays
      });
      const [updated] = await db.update(securityFindings).set({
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
        ...isSecret && hadRotationConfirmed ? {
          rotationConfirmedAt: null,
          rotationConfirmedByUserId: null
        } : {},
        lastDetectedAt: now,
        updatedAt: now
      }).where(and2(eq2(securityFindings.id, existing.id), eq2(securityFindings.orgId, orgId))).returning();
      findingId = updated.id;
      if (shouldReopen) {
        await logAuditEvent({
          orgId,
          actorUserId: params.actorUserId ?? null,
          actorEmail: params.actorEmail || "system",
          action: isSecret && hadRotationConfirmed ? "finding.secret_redetected_rotation_cleared" : "finding.reopened_redetected",
          resourceType: "security_finding",
          resourceId: existing.id,
          details: {
            findingCode: existing.findingCode,
            previousStatus: existing.status,
            branch: scanBranch,
            clearedRotationConfirmation: isSecret && hadRotationConfirmed
          }
        });
      }
    } else {
      const shortCode = `CMN-${item.sourceScanner === "trivy" ? "TRV" : "OSV"}-${item.fingerprint.slice(0, 6).toUpperCase()}`;
      const { dueDate, slaDays } = computeDueDateFromSla(item.severity, slaPolicy, now);
      const [inserted] = await db.insert(securityFindings).values({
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
        status: "open",
        dueDate,
        branch: scanBranch,
        isDemo,
        firstDetectedAt: now,
        lastDetectedAt: now
      }).returning();
      findingId = inserted.id;
      if (item.severity === "critical" || item.severity === "high") {
        await db.insert(notifications).values({
          orgId,
          userId: null,
          title: `${item.severity.toUpperCase()} finding: ${item.title.slice(0, 80)}`,
          body: `Detected by ${item.sourceScanner} in ${item.packageOrFile}.${isDemo ? " (Sample data)" : ""}`,
          severity: item.severity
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
      detectedAt: now
    });
  }
  const activeInRepo = await db.select().from(securityFindings).where(
    and2(
      eq2(securityFindings.orgId, orgId),
      eq2(securityFindings.repositoryId, repositoryId),
      eq2(securityFindings.isDemo, isDemo),
      inArray(securityFindings.status, ["open", "in_progress"])
    )
  );
  const seenSet = new Set(seenFingerprints);
  let verifiedResolvedCount = 0;
  let skippedSecretCount = 0;
  if (activeInRepo.length > 0 && params.verification) {
    const activeIds = activeInRepo.map((f) => f.id);
    const occRows = await db.select({
      findingId: findingOccurrences.findingId,
      filePath: findingOccurrences.filePath
    }).from(findingOccurrences).where(
      and2(
        eq2(findingOccurrences.orgId, orgId),
        inArray(findingOccurrences.findingId, activeIds)
      )
    );
    const filesByFinding = /* @__PURE__ */ new Map();
    for (const occ of occRows) {
      const list = filesByFinding.get(occ.findingId) ?? [];
      if (occ.filePath && !list.includes(occ.filePath)) list.push(occ.filePath);
      filesByFinding.set(occ.findingId, list);
    }
    const normalizeRelPath = (p) => p.trim().replace(/^\.\/+/, "").replace(/^\/+/, "").toLowerCase();
    const canConfirmDeletions = params.verification.isComplete && !params.verification.truncated && Array.isArray(params.verification.presentPaths);
    const presentSet = canConfirmDeletions ? new Set(params.verification.presentPaths.map(normalizeRelPath)) : null;
    for (const prev of activeInRepo) {
      const recordedPaths = filesByFinding.get(prev.id) ?? [];
      const filePaths = recordedPaths.length > 0 ? recordedPaths : [prev.packageOrFile];
      const deletedFiles = presentSet ? filePaths.filter((fp) => {
        const norm = normalizeRelPath(fp);
        return Boolean(norm) && !presentSet.has(norm);
      }) : void 0;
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
          rotationConfirmed: Boolean(prev.rotationConfirmedAt)
        },
        {
          status: "completed",
          repositoryId,
          branch: scanBranch,
          isDemo,
          isComplete: params.verification.isComplete,
          truncated: params.verification.truncated,
          rateLimited: params.verification.rateLimited,
          completedScanners: params.scannersRun,
          coveredFiles: params.verification.coveredFiles,
          deletedFiles,
          stillDetected: seenSet.has(prev.fingerprint)
        }
      );
      if (decision.shouldClose) {
        await db.update(securityFindings).set({ status: "verified", verifiedAt: now, fixedAt: prev.fixedAt ?? now, resolvedAt: now, updatedAt: now }).where(and2(eq2(securityFindings.id, prev.id), eq2(securityFindings.orgId, orgId)));
        verifiedResolvedCount++;
      } else if (!seenSet.has(prev.fingerprint) && prev.findingType === "secret") {
        skippedSecretCount++;
      }
    }
  }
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
        scanners: [scanner]
      }),
      findingsCount: countForScanner
    });
  }
  return {
    totalFindings: findings.length,
    critical: findings.filter((f) => f.severity === "critical").length,
    high: findings.filter((f) => f.severity === "high").length,
    medium: findings.filter((f) => f.severity === "medium").length,
    low: findings.filter((f) => f.severity === "low").length,
    verifiedResolvedCount,
    skippedSecretCount
  };
}
async function executeDemoScanForRepo(params) {
  const [repo] = await db.select().from(repositories).where(and2(eq2(repositories.id, params.repositoryId), eq2(repositories.orgId, params.orgId))).limit(1);
  if (!repo) {
    throw new Error("Repository not found in your organisation.");
  }
  const demoBranch = (repo.defaultBranch || "main").trim() || "main";
  const startedAt = /* @__PURE__ */ new Date();
  const [job] = await db.insert(scanJobs).values({
    orgId: params.orgId,
    repositoryId: repo.id,
    scanner: "combined",
    status: "running",
    trigger: "demo",
    branch: demoBranch,
    isComplete: false,
    isDemo: true,
    startedAt,
    createdByUserId: params.userId ?? null
  }).returning();
  const demoFindings = generateDemoScanFindings({
    repoFullName: repo.fullName,
    environment: repo.environment || "production",
    internetExposed: repo.internetExposed,
    businessCriticality: repo.businessCriticality || "high"
  });
  const summary = await persistNormalizedScanFindings({
    orgId: params.orgId,
    repositoryId: repo.id,
    scanJobId: job.id,
    scannersRun: ["trivy", "osv-scanner"],
    findings: demoFindings,
    isDemo: true,
    actorUserId: params.userId,
    actorEmail: params.userEmail,
    verification: {
      branch: demoBranch,
      isComplete: false
    }
  });
  const completedAt = /* @__PURE__ */ new Date();
  const durationMs = Math.max(420, completedAt.getTime() - startedAt.getTime());
  const [completedJob] = await db.update(scanJobs).set({
    status: "completed",
    branch: demoBranch,
    isComplete: false,
    completedAt,
    durationMs,
    summaryJson: JSON.stringify({ ...summary, branch: demoBranch, mode: "demonstration", note: "Sample Trivy + OSV-Scanner output" })
  }).where(and2(eq2(scanJobs.id, job.id), eq2(scanJobs.orgId, params.orgId))).returning();
  await db.update(repositories).set({ lastScanAt: completedAt, updatedAt: completedAt }).where(and2(eq2(repositories.id, repo.id), eq2(repositories.orgId, params.orgId)));
  await logAuditEvent({
    orgId: params.orgId,
    actorUserId: params.userId,
    actorEmail: params.userEmail,
    action: "scan.demo_completed",
    resourceType: "repository",
    resourceId: repo.id,
    details: { repo: repo.fullName, scanJobId: job.id, ...summary }
  });
  return completedJob;
}
async function triggerRealOrImportedScan(params) {
  const [repo] = await db.select().from(repositories).where(and2(eq2(repositories.id, params.repositoryId), eq2(repositories.orgId, params.orgId))).limit(1);
  if (!repo) {
    throw new Error("Repository not found in your organisation.");
  }
  const targetBranch = (repo.defaultBranch || "").trim();
  if (!targetBranch) {
    throw new Error("A target branch is required to start a scan.");
  }
  const startedAt = /* @__PURE__ */ new Date();
  let job;
  if (params.existingJobId) {
    const [updated] = await db.update(scanJobs).set({
      status: "running",
      branch: targetBranch,
      isComplete: false,
      startedAt,
      errorMessage: null
    }).where(and2(eq2(scanJobs.id, params.existingJobId), eq2(scanJobs.orgId, params.orgId))).returning();
    if (!updated) {
      throw new Error("Queued scan job not found.");
    }
    job = updated;
  } else {
    const [inserted] = await db.insert(scanJobs).values({
      orgId: params.orgId,
      repositoryId: repo.id,
      scanner: "combined",
      status: "running",
      trigger: params.trigger ?? "manual",
      branch: targetBranch,
      isComplete: false,
      isDemo: false,
      startedAt,
      createdByUserId: params.userId ?? null
    }).returning();
    job = inserted;
  }
  const repoCtx = {
    repoFullName: repo.fullName,
    environment: repo.environment || "production",
    internetExposed: repo.internetExposed,
    businessCriticality: repo.businessCriticality || "high"
  };
  try {
    let findings = [];
    let ranScanners = [];
    let notes = [];
    let scanMode = "real";
    let liveStats;
    if (params.trivyJson || params.osvJson) {
      if (params.trivyJson) {
        findings.push(...normalizeTrivyReport(params.trivyJson, repoCtx));
        ranScanners.push("trivy");
      }
      if (params.osvJson) {
        findings.push(...normalizeOsvReport(params.osvJson, repoCtx));
        ranScanners.push("osv-scanner");
      }
      notes.push("Ingested verified Trivy/OSV JSON report.");
    } else {
      const ghConfig = getGitHubAppConfig();
      const availability = await detectScannerBinaries();
      let appToken;
      if (repo.installationId && ghConfig.configured) {
        const [inst] = await db.select().from(githubInstallations).where(
          and2(
            eq2(githubInstallations.id, repo.installationId),
            eq2(githubInstallations.orgId, params.orgId),
            eq2(githubInstallations.isDemo, false),
            eq2(githubInstallations.status, "connected")
          )
        ).limit(1);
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
        } else if (repo.visibility === "private") {
          throw new Error(
            "Private repository requires a connected read-only GitHub App installation or uploading scanner JSON."
          );
        }
        const execRes = await runIsolatedScannersOnGitUrl({
          cloneUrlWithOptionalToken: cloneUrl,
          branch: repo.defaultBranch,
          repoCtx
        });
        findings = execRes.findings;
        ranScanners = execRes.ranScanners;
        notes = execRes.notes;
      } else {
        const liveRes = await runLiveGitHubAndOsvScan({
          repoCtx,
          branch: repo.defaultBranch,
          githubToken: effectiveToken
        });
        findings = liveRes.findings;
        ranScanners = liveRes.ranScanners;
        notes = liveRes.notes;
        liveStats = liveRes.stats;
        scanMode = "live";
      }
    }
    const verificationMeta = scanMode === "live" && liveStats ? {
      branch: liveStats.branchUsed.trim() || targetBranch,
      isComplete: liveStats.complete,
      truncated: liveStats.truncated,
      rateLimited: liveStats.rateLimited,
      coveredFiles: liveStats.scannedFiles,
      presentPaths: liveStats.blobPaths
    } : params.trivyJson || params.osvJson ? {
      // Uploaded CI JSON does not guarantee full-repo/branch coverage — never auto-close from partial uploads
      branch: targetBranch,
      isComplete: false
    } : {
      branch: targetBranch,
      isComplete: ranScanners.length > 0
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
      verification: verificationMeta
    });
    const completedAt = /* @__PURE__ */ new Date();
    const durationMs = Math.max(100, completedAt.getTime() - startedAt.getTime());
    const [completedJob] = await db.update(scanJobs).set({
      status: "completed",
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
        ...liveStats ? {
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
            incompleteReasons: liveStats.incompleteReasons
          }
        } : {}
      })
    }).where(and2(eq2(scanJobs.id, job.id), eq2(scanJobs.orgId, params.orgId))).returning();
    await db.update(repositories).set({ lastScanAt: completedAt, isDemo: false, updatedAt: completedAt }).where(and2(eq2(repositories.id, repo.id), eq2(repositories.orgId, params.orgId)));
    await logAuditEvent({
      orgId: params.orgId,
      actorUserId: params.userId,
      actorEmail: params.userEmail,
      action: "scan.completed",
      resourceType: "repository",
      resourceId: repo.id,
      details: { repo: repo.fullName, scanJobId: job.id, ...summary }
    });
    try {
      const [org] = await db.select({ name: organisations.name, settingsJson: organisations.settingsJson }).from(organisations).where(eq2(organisations.id, params.orgId)).limit(1);
      const notifSettings = parseNotificationSettings(org?.settingsJson);
      const criticalCount = findings.filter((f) => f.severity === "critical").length;
      const highCount = findings.filter((f) => f.severity === "high").length;
      const mediumCount = findings.filter((f) => f.severity === "medium").length;
      const highestSev = criticalCount > 0 ? "critical" : highCount > 0 ? "high" : mediumCount > 0 ? "medium" : "info";
      await db.insert(notifications).values({
        orgId: params.orgId,
        title: `Scan finished: ${repo.fullName}`,
        body: `${findings.length} finding(s) checked (${criticalCount} critical, ${highCount} high, ${mediumCount} medium).`,
        severity: highestSev
      });
      if (findings.length > 0 && meetsSeverityThreshold(highestSev, notifSettings.alertSeverityThreshold)) {
        const orgName = org?.name || "Commonly Workspace";
        const recipient = notifSettings.recipientEmail || params.userEmail;
        if (notifSettings.emailEnabled && notifSettings.scanAlertEmails && recipient) {
          void sendScanAlertEmail({
            to: recipient,
            orgName,
            repoFullName: repo.fullName,
            criticalCount,
            highCount,
            totalFindings: findings.length
          }).catch(() => void 0);
        }
        if (notifSettings.slackWebhookUrl) {
          void sendSlackWebhookAlert({
            webhookUrl: notifSettings.slackWebhookUrl,
            title: `Scan alert: ${repo.fullName}`,
            body: `${criticalCount} critical, ${highCount} high, ${findings.length} total findings detected.`,
            severity: highestSev
          }).catch(() => void 0);
        }
      }
    } catch {
    }
    return completedJob;
  } catch (err) {
    const failedAt = /* @__PURE__ */ new Date();
    const errorMsg = redactSecrets(err instanceof Error ? err.message : "Scan execution failed", 400);
    const [failedJob] = await db.update(scanJobs).set({
      status: "failed",
      completedAt: failedAt,
      durationMs: failedAt.getTime() - startedAt.getTime(),
      errorMessage: errorMsg
    }).where(and2(eq2(scanJobs.id, job.id), eq2(scanJobs.orgId, params.orgId))).returning();
    await logAuditEvent({
      orgId: params.orgId,
      actorUserId: params.userId,
      actorEmail: params.userEmail,
      action: "scan.failed",
      resourceType: "repository",
      resourceId: repo.id,
      details: { repo: repo.fullName, error: errorMsg }
    });
    return failedJob;
  }
}
async function getDashboardOverview(orgId, scope = "all") {
  const [org] = await db.select().from(organisations).where(eq2(organisations.id, orgId)).limit(1);
  const repoRows = await db.select().from(repositories).where(and2(eq2(repositories.orgId, orgId), eq2(repositories.status, "active")));
  const allFindings = await db.select().from(securityFindings).where(eq2(securityFindings.orgId, orgId));
  const scopedRepos = scope === "real" ? repoRows.filter((r) => !r.isDemo) : scope === "demo" ? repoRows.filter((r) => r.isDemo) : repoRows;
  const scopedFindings = scope === "real" ? allFindings.filter((f) => !f.isDemo) : scope === "demo" ? allFindings.filter((f) => f.isDemo) : allFindings;
  const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const openFindings = scopedFindings.filter((f) => isOpenFindingStatus(f.status));
  const closedFindings = scopedFindings.filter((f) => isClosedFindingStatus(f.status));
  const fixDurationsDays = [];
  for (const f of closedFindings) {
    const end = f.fixedAt ?? f.verifiedAt ?? f.resolvedAt;
    if (end && f.firstDetectedAt) {
      const days = (new Date(end).getTime() - new Date(f.firstDetectedAt).getTime()) / 864e5;
      if (Number.isFinite(days) && days >= 0) fixDurationsDays.push(days);
    }
  }
  const meanTimeToFixDays = fixDurationsDays.length > 0 ? Number((fixDurationsDays.reduce((a, b) => a + b, 0) / fixDurationsDays.length).toFixed(1)) : null;
  const teamMap = /* @__PURE__ */ new Map();
  for (const f of openFindings) {
    const key = (f.team || "").trim() || "Unassigned team";
    const cur = teamMap.get(key) ?? { team: key, openCount: 0, criticalHigh: 0, overdue: 0 };
    cur.openCount += 1;
    if (f.severity === "critical" || f.severity === "high") cur.criticalHigh += 1;
    if (f.dueDate && f.dueDate < todayStr) cur.overdue += 1;
    teamMap.set(key, cur);
  }
  const topTeamsByOpenRisk = [...teamMap.values()].sort((a, b) => b.criticalHigh - a.criticalHigh || b.openCount - a.openCount).slice(0, 6);
  const nowMs = Date.now();
  const burndown = Array.from({ length: 6 }, (_, idx) => {
    const weeksAgo = 5 - idx;
    const cutoff = new Date(nowMs - weeksAgo * 7 * 864e5);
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
      label: weeksAgo === 0 ? "Today" : `-${weeksAgo}w`,
      date: cutoff.toISOString().slice(0, 10),
      openCount: openAtCutoff
    };
  });
  const mergedDuplicatesSaved = scopedFindings.reduce(
    (sum, f) => sum + Math.max(0, (f.mergedCount || 1) - 1),
    0
  );
  const counts = {
    connectedRepos: scopedRepos.length,
    totalFindings: scopedFindings.length,
    critical: openFindings.filter((f) => f.severity === "critical").length,
    high: openFindings.filter((f) => f.severity === "high").length,
    medium: openFindings.filter((f) => f.severity === "medium").length,
    low: openFindings.filter((f) => f.severity === "low").length,
    exposedSecrets: openFindings.filter((f) => f.findingType === "secret").length,
    vulnerableDependencies: openFindings.filter((f) => f.findingType === "vulnerability").length,
    misconfigurations: openFindings.filter((f) => f.findingType === "misconfiguration").length,
    resolvedCount: closedFindings.length,
    unresolvedCount: openFindings.length,
    unassignedCount: openFindings.filter((f) => !f.assigneeUserId).length,
    acceptedRiskCount: scopedFindings.filter((f) => f.status === "accepted_risk").length,
    overdueCount: openFindings.filter((f) => f.dueDate && f.dueDate < todayStr).length,
    mergedDuplicatesSaved,
    meanTimeToFixDays,
    realFindingsCount: allFindings.filter((f) => !f.isDemo).length,
    demoFindingsCount: allFindings.filter((f) => f.isDemo).length
  };
  const health = calculateSecurityHealth(
    scopedFindings.map((f) => ({
      severity: f.severity || "medium",
      status: f.status || "open"
    })),
    scopedRepos.length
  );
  const recentScansRaw = await db.select({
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
    createdAt: scanJobs.createdAt
  }).from(scanJobs).innerJoin(repositories, eq2(scanJobs.repositoryId, repositories.id)).where(eq2(scanJobs.orgId, orgId)).orderBy(desc(scanJobs.createdAt)).limit(8);
  const recentActivity = await db.select().from(auditLogs).where(eq2(auditLogs.orgId, orgId)).orderBy(desc(auditLogs.createdAt)).limit(10);
  const unreadNotifications = await db.select().from(notifications).where(and2(eq2(notifications.orgId, orgId), eq2(notifications.read, false))).orderBy(desc(notifications.createdAt)).limit(10);
  const completedScans = recentScansRaw.filter((s) => s.status === "completed").slice(0, 7).reverse();
  const riskTrends = completedScans.map((s) => {
    let summary = {};
    try {
      summary = JSON.parse(s.summaryJson || "{}");
    } catch {
      summary = {};
    }
    return {
      label: s.repoName.split("/")[1] || s.repoName,
      date: (s.completedAt || s.createdAt).toISOString().slice(0, 10),
      critical: Number(summary.critical || 0),
      high: Number(summary.high || 0),
      medium: Number(summary.medium || 0),
      low: Number(summary.low || 0),
      total: Number(summary.totalFindings || 0),
      isDemo: s.isDemo
    };
  });
  const topPriorityFindings = [...scopedFindings].filter((f) => f.status === "open" || f.status === "in_progress").sort((a, b) => b.priorityScore - a.priorityScore).slice(0, 5).map((f) => {
    const repo = scopedRepos.find((r) => r.id === f.repositoryId);
    return {
      ...f,
      repoFullName: repo?.fullName || "Repository"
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
    unreadNotifications
  };
}
async function listRepositoriesWithCounts(orgId) {
  const repos = await db.select().from(repositories).where(and2(eq2(repositories.orgId, orgId), eq2(repositories.status, "active"))).orderBy(desc(repositories.updatedAt));
  const findings = await db.select({
    repositoryId: securityFindings.repositoryId,
    severity: securityFindings.severity,
    status: securityFindings.status
  }).from(securityFindings).where(eq2(securityFindings.orgId, orgId));
  return repos.map((r) => {
    const repoFindings = findings.filter((f) => f.repositoryId === r.id && f.status !== "resolved");
    return {
      ...r,
      openCounts: {
        total: repoFindings.length,
        critical: repoFindings.filter((f) => f.severity === "critical").length,
        high: repoFindings.filter((f) => f.severity === "high").length,
        medium: repoFindings.filter((f) => f.severity === "medium").length,
        low: repoFindings.filter((f) => f.severity === "low").length
      }
    };
  });
}
async function listFindingsFiltered(orgId, filters) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 25));
  const conditions = [eq2(securityFindings.orgId, orgId)];
  if (filters.severity && filters.severity !== "all") {
    conditions.push(eq2(securityFindings.severity, filters.severity));
  }
  if (filters.status && filters.status !== "all") {
    if (filters.status === "resolved" || filters.status === "closed") {
      conditions.push(inArray(securityFindings.status, ["fixed", "verified", "resolved"]));
    } else if (filters.status === "active") {
      conditions.push(inArray(securityFindings.status, ["open", "in_progress"]));
    } else {
      conditions.push(eq2(securityFindings.status, filters.status));
    }
  }
  if (filters.team && filters.team !== "all") {
    if (filters.team === "unassigned") {
      conditions.push(eq2(securityFindings.team, ""));
    } else {
      conditions.push(ilike(securityFindings.team, filters.team));
    }
  }
  if (filters.ownerId && filters.ownerId !== "all") {
    if (filters.ownerId === "unassigned") {
      conditions.push(sql2`${securityFindings.assigneeUserId} IS NULL`);
    } else if (/^\d+$/.test(filters.ownerId)) {
      conditions.push(eq2(securityFindings.assigneeUserId, Number(filters.ownerId)));
    }
  }
  if (filters.unassignedOnly) {
    conditions.push(sql2`${securityFindings.assigneeUserId} IS NULL`);
  }
  if (filters.overdueOnly) {
    const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    conditions.push(inArray(securityFindings.status, ["open", "in_progress"]));
    conditions.push(sql2`${securityFindings.dueDate} IS NOT NULL AND ${securityFindings.dueDate} < ${todayStr}`);
  }
  if (filters.repositoryId) {
    conditions.push(eq2(securityFindings.repositoryId, filters.repositoryId));
  }
  if (filters.findingType && filters.findingType !== "all") {
    conditions.push(eq2(securityFindings.findingType, filters.findingType));
  }
  if (filters.demoFilter === "real") {
    conditions.push(eq2(securityFindings.isDemo, false));
  } else if (filters.demoFilter === "demo") {
    conditions.push(eq2(securityFindings.isDemo, true));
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
      )
    );
  }
  const whereClause = and2(...conditions);
  const [{ total }] = await db.select({ total: sql2`count(*)::int` }).from(securityFindings).where(whereClause);
  const rows = await db.select({
    finding: securityFindings,
    repoName: repositories.fullName,
    repoEnv: repositories.environment,
    assigneeEmail: users.email,
    assigneeName: users.displayName
  }).from(securityFindings).innerJoin(repositories, eq2(securityFindings.repositoryId, repositories.id)).leftJoin(users, eq2(securityFindings.assigneeUserId, users.id)).where(whereClause).orderBy(desc(securityFindings.priorityScore), desc(securityFindings.lastDetectedAt)).limit(pageSize).offset((page - 1) * pageSize);
  return {
    total,
    page,
    pageSize,
    items: rows.map((r) => ({
      ...r.finding,
      repoFullName: r.repoName,
      repoEnvironment: r.repoEnv,
      assigneeEmail: r.assigneeEmail,
      assigneeName: r.assigneeName
    }))
  };
}
async function getFindingFullDetail(orgId, findingId) {
  const [row] = await db.select({
    finding: securityFindings,
    repo: repositories,
    assigneeEmail: users.email,
    assigneeName: users.displayName
  }).from(securityFindings).innerJoin(repositories, eq2(securityFindings.repositoryId, repositories.id)).leftJoin(users, eq2(securityFindings.assigneeUserId, users.id)).where(and2(eq2(securityFindings.id, findingId), eq2(securityFindings.orgId, orgId))).limit(1);
  if (!row) return null;
  const [occurrences, comments, assignments, risks, similar, activityEvents] = await Promise.all([
    db.select().from(findingOccurrences).where(and2(eq2(findingOccurrences.findingId, findingId), eq2(findingOccurrences.orgId, orgId))).orderBy(desc(findingOccurrences.detectedAt)).limit(15),
    db.select().from(findingComments).where(and2(eq2(findingComments.findingId, findingId), eq2(findingComments.orgId, orgId))).orderBy(desc(findingComments.createdAt)),
    db.select().from(findingAssignments).where(and2(eq2(findingAssignments.findingId, findingId), eq2(findingAssignments.orgId, orgId))).orderBy(desc(findingAssignments.createdAt)),
    db.select().from(acceptedRisks).where(and2(eq2(acceptedRisks.findingId, findingId), eq2(acceptedRisks.orgId, orgId))).orderBy(desc(acceptedRisks.createdAt)),
    row.finding.cveId ? db.select({
      id: securityFindings.id,
      findingCode: securityFindings.findingCode,
      title: securityFindings.title,
      repoFullName: repositories.fullName,
      severity: securityFindings.severity,
      status: securityFindings.status
    }).from(securityFindings).innerJoin(repositories, eq2(securityFindings.repositoryId, repositories.id)).where(
      and2(
        eq2(securityFindings.orgId, orgId),
        eq2(securityFindings.cveId, row.finding.cveId)
      )
    ).limit(10) : Promise.resolve([]),
    db.select().from(auditLogs).where(
      and2(
        eq2(auditLogs.orgId, orgId),
        eq2(auditLogs.resourceType, "security_finding"),
        eq2(auditLogs.resourceId, String(findingId))
      )
    ).orderBy(desc(auditLogs.createdAt)).limit(40)
  ]);
  const ageDays = Math.max(
    0,
    Math.floor((Date.now() - new Date(row.finding.firstDetectedAt).getTime()) / 864e5)
  );
  const riskEval = evaluateFindingRisk({
    severity: row.finding.severity || "medium",
    exploitAvailable: row.finding.exploitAvailable,
    activelyExploited: row.finding.activelyExploited,
    environment: row.repo.environment || "production",
    internetExposed: row.repo.internetExposed,
    hasFix: Boolean(row.finding.fixedVersion),
    businessCriticality: row.repo.businessCriticality || "high",
    findingType: row.finding.findingType || "vulnerability",
    ageDays
  });
  const timeline = [
    ...activityEvents.map((ev) => ({
      id: `audit-${ev.id}`,
      kind: "activity",
      actorEmail: ev.actorEmail,
      summary: ev.action.replace("finding.", "").replace(/_/g, " "),
      details: ev.detailsJson,
      createdAt: ev.createdAt
    })),
    ...comments.map((c) => ({
      id: `comment-${c.id}`,
      kind: "comment",
      actorEmail: c.authorEmail,
      summary: c.body,
      details: "",
      createdAt: c.createdAt
    }))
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
    similarInOrg: similar.filter((s) => s.id !== findingId)
  };
}
async function recomputeRepoFindingsPriority(orgId, repositoryId) {
  const [repo] = await db.select().from(repositories).where(and2(eq2(repositories.id, repositoryId), eq2(repositories.orgId, orgId))).limit(1);
  if (!repo) return;
  const repoFindings = await db.select().from(securityFindings).where(and2(eq2(securityFindings.orgId, orgId), eq2(securityFindings.repositoryId, repositoryId)));
  for (const f of repoFindings) {
    const ageDays = Math.max(
      0,
      Math.floor((Date.now() - new Date(f.firstDetectedAt).getTime()) / 864e5)
    );
    const risk = evaluateFindingRisk({
      severity: f.severity || "medium",
      exploitAvailable: f.exploitAvailable,
      activelyExploited: f.activelyExploited,
      environment: repo.environment || "production",
      internetExposed: repo.internetExposed,
      hasFix: Boolean(f.fixedVersion),
      businessCriticality: repo.businessCriticality || "high",
      findingType: f.findingType || "vulnerability",
      ageDays
    });
    await db.update(securityFindings).set({
      priorityScore: risk.score,
      priorityBucket: risk.bucket,
      priorityAction: risk.recommendedAction,
      priorityReasonsJson: JSON.stringify(risk.reasons),
      updatedAt: /* @__PURE__ */ new Date()
    }).where(and2(eq2(securityFindings.id, f.id), eq2(securityFindings.orgId, orgId)));
  }
}
async function buildAndSaveReport(params) {
  const overview = await getDashboardOverview(params.orgId, params.includeDemo ? "all" : "real");
  const repos = await listRepositoriesWithCounts(params.orgId);
  const filteredRepos = params.includeDemo ? repos : repos.filter((r) => !r.isDemo);
  const snapshot = {
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    organisationName: overview.organisation?.name || "Organisation",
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
      openCounts: r.openCounts
    })),
    recentScans: overview.recentScans.filter((s) => params.includeDemo || !s.isDemo)
  };
  const [saved] = await db.insert(reports).values({
    orgId: params.orgId,
    title: sanitizePlainText(params.title, 160) || "Security Posture Report",
    reportType: params.reportType,
    includesDemo: params.includeDemo,
    snapshotJson: JSON.stringify(snapshot),
    createdByUserId: params.userId
  }).returning();
  await logAuditEvent({
    orgId: params.orgId,
    actorUserId: params.userId,
    actorEmail: params.userEmail,
    action: "report.generated",
    resourceType: "report",
    resourceId: saved.id,
    details: { title: saved.title, includesDemo: params.includeDemo }
  });
  return saved;
}

// src/routes/enterpriseRoutes.ts
function parseIntId(raw) {
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
  if (typeof raw === "string" && /^\d+$/.test(raw)) return Number(raw);
  return null;
}
function escapeCsvCell(val) {
  const s = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}
function isValidUrlOrEmpty(raw) {
  if (!raw) return true;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
function registerEnterpriseRoutes(router) {
  router.get("/saved-views", requireAuth, requireOrgMembership, async (req, res) => {
    const views = await db.select().from(savedRiskViews).where(
      and3(
        eq3(savedRiskViews.orgId, req.orgContext.orgId),
        eq3(savedRiskViews.userId, req.authContext.userId)
      )
    ).orderBy(desc2(savedRiskViews.createdAt));
    res.json({ views });
  });
  router.post(
    "/saved-views",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req, res) => {
      const name = sanitizePlainText(req.body?.name, 80);
      if (!name) {
        res.status(400).json({ error: "View name is required." });
        return;
      }
      const rawFilters = req.body?.filters && typeof req.body.filters === "object" ? req.body.filters : {};
      const [view] = await db.insert(savedRiskViews).values({
        orgId: req.orgContext.orgId,
        userId: req.authContext.userId,
        name,
        filtersJson: JSON.stringify(rawFilters).slice(0, 1200)
      }).returning();
      res.status(201).json({ view });
    }
  );
  router.delete(
    "/saved-views/:id",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req, res) => {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: "Invalid view ID." });
        return;
      }
      await db.delete(savedRiskViews).where(
        and3(
          eq3(savedRiskViews.id, id),
          eq3(savedRiskViews.orgId, req.orgContext.orgId),
          eq3(savedRiskViews.userId, req.authContext.userId)
        )
      );
      res.json({ ok: true });
    }
  );
  router.get("/teams", requireAuth, requireOrgMembership, async (req, res) => {
    const rows = await db.select({ team: securityFindings.team }).from(securityFindings).where(eq3(securityFindings.orgId, req.orgContext.orgId));
    const unique = [...new Set(rows.map((r) => (r.team || "").trim()).filter(Boolean))].sort();
    res.json({ teams: unique });
  });
  router.patch(
    "/sla-policy",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req, res) => {
      const clamp = (v, fallback) => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 1 && n <= 365 ? Math.round(n) : fallback;
      };
      const [org] = await db.select().from(organisations).where(eq3(organisations.id, req.orgContext.orgId)).limit(1);
      if (!org) {
        res.status(404).json({ error: "Organisation not found." });
        return;
      }
      let settings = {};
      try {
        settings = JSON.parse(org.settingsJson || "{}");
      } catch {
        settings = {};
      }
      const prev = parseSlaPolicy(org.settingsJson);
      const nextPolicy = {
        critical: clamp(req.body?.critical, prev.critical),
        high: clamp(req.body?.high, prev.high),
        medium: clamp(req.body?.medium, prev.medium),
        low: clamp(req.body?.low, prev.low)
      };
      settings.slaPolicy = nextPolicy;
      await db.update(organisations).set({ settingsJson: JSON.stringify(settings), updatedAt: /* @__PURE__ */ new Date() }).where(eq3(organisations.id, org.id));
      await logAuditEvent({
        orgId: org.id,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "sla_policy.updated",
        resourceType: "organisation",
        resourceId: org.id,
        details: nextPolicy
      });
      res.json({ slaPolicy: nextPolicy });
    }
  );
  router.post(
    "/findings/:id/escalate",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req, res) => {
      const findingId = parseIntId(req.params.id);
      if (!findingId) {
        res.status(400).json({ error: "Invalid finding ID." });
        return;
      }
      const managerEmail = sanitizePlainText(req.body?.managerEmail, 160).toLowerCase();
      if (!isValidEmail(managerEmail)) {
        res.status(400).json({ error: "Provide a valid manager email address to escalate." });
        return;
      }
      const note = sanitizePlainText(req.body?.note, 400);
      const [updated] = await db.update(securityFindings).set({
        escalatedAt: /* @__PURE__ */ new Date(),
        escalatedToEmail: managerEmail,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(
        and3(eq3(securityFindings.id, findingId), eq3(securityFindings.orgId, req.orgContext.orgId))
      ).returning();
      if (!updated) {
        res.status(404).json({ error: "Finding not found." });
        return;
      }
      const [org] = await db.select().from(organisations).where(eq3(organisations.id, req.orgContext.orgId)).limit(1);
      const notifSettings = parseNotificationSettings(org?.settingsJson);
      const orgName = org?.name || req.orgContext.orgName || "Commonly Workspace";
      let emailResult = {
        delivered: false,
        status: "disabled",
        message: "Email alerts are turned off in Settings."
      };
      if (notifSettings.emailEnabled && notifSettings.escalationEmails) {
        emailResult = await sendEscalationAlertEmail({
          to: managerEmail,
          orgName,
          findingCode: updated.findingCode,
          findingTitle: updated.title,
          severity: updated.severity,
          escalatedBy: req.authContext.email || req.authContext.displayName,
          note: note || void 0
        });
      }
      let slackResult = {
        delivered: false,
        status: "not_configured",
        message: "No Slack webhook configured."
      };
      if (notifSettings.slackWebhookUrl) {
        slackResult = await sendSlackWebhookAlert({
          webhookUrl: notifSettings.slackWebhookUrl,
          title: `Escalated: ${updated.findingCode} \u2014 ${updated.title}`,
          body: `Escalated to ${managerEmail} by ${req.authContext.email}.${note ? ` Note: ${note}` : ""}`,
          severity: updated.severity
        });
      }
      const deliveryParts = [];
      if (emailResult.delivered) deliveryParts.push(`Email sent to ${managerEmail}`);
      else if (emailResult.status === "not_configured") deliveryParts.push("Email not configured on server yet");
      else if (emailResult.status === "failed") deliveryParts.push(`Email failed: ${emailResult.message}`);
      if (slackResult.delivered) deliveryParts.push("Slack alert sent");
      else if (slackResult.status === "failed") deliveryParts.push(`Slack failed: ${slackResult.message}`);
      const deliverySummary = deliveryParts.length > 0 ? deliveryParts.join(" \xB7 ") : "Logged in Notification Centre.";
      await db.insert(notifications).values({
        orgId: req.orgContext.orgId,
        title: `Escalated: ${updated.findingCode} (${updated.severity.toUpperCase()})`,
        body: `Escalated to ${managerEmail} by ${req.authContext.email}.${note ? ` Note: ${note}` : ""} (${deliverySummary})`,
        severity: updated.severity
      });
      await logAuditEvent({
        orgId: req.orgContext.orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "finding.escalated",
        resourceType: "security_finding",
        resourceId: findingId,
        details: {
          managerEmail,
          note: note || void 0,
          emailDelivered: emailResult.delivered,
          slackDelivered: slackResult.delivered
        }
      });
      res.json({
        finding: updated,
        emailResult,
        slackResult,
        deliveryNotice: deliverySummary
      });
    }
  );
  router.get("/notifications", requireAuth, requireOrgMembership, async (req, res) => {
    const [items, orgRows] = await Promise.all([
      db.select().from(notifications).where(eq3(notifications.orgId, req.orgContext.orgId)).orderBy(desc2(notifications.createdAt)).limit(50),
      db.select({ settingsJson: organisations.settingsJson }).from(organisations).where(eq3(organisations.id, req.orgContext.orgId)).limit(1)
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
          setupHint: emailStatus.setupHint
        },
        slack: {
          configured: Boolean(notifSettings.slackWebhookUrl),
          maskedWebhook: maskSlackWebhookUrl(notifSettings.slackWebhookUrl)
        }
      }
    });
  });
  router.post(
    "/notifications/:id/read",
    requireAuth,
    requireOrgMembership,
    async (req, res) => {
      const notifId = parseIntId(req.params.id);
      if (!notifId) {
        res.status(400).json({ error: "Invalid notification ID." });
        return;
      }
      const [updated] = await db.update(notifications).set({ read: true }).where(
        and3(eq3(notifications.id, notifId), eq3(notifications.orgId, req.orgContext.orgId))
      ).returning();
      if (!updated) {
        res.status(404).json({ error: "Notification not found." });
        return;
      }
      res.json({ ok: true, notification: updated });
    }
  );
  router.delete(
    "/notifications/:id",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req, res) => {
      const notifId = parseIntId(req.params.id);
      if (!notifId) {
        res.status(400).json({ error: "Invalid notification ID." });
        return;
      }
      const [deleted] = await db.delete(notifications).where(
        and3(eq3(notifications.id, notifId), eq3(notifications.orgId, req.orgContext.orgId))
      ).returning();
      if (!deleted) {
        res.status(404).json({ error: "Notification not found." });
        return;
      }
      res.json({ ok: true });
    }
  );
  router.post(
    "/notifications/clear-read",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req, res) => {
      await db.delete(notifications).where(and3(eq3(notifications.orgId, req.orgContext.orgId), eq3(notifications.read, true)));
      res.json({ ok: true });
    }
  );
  router.get(
    "/notifications/settings",
    requireAuth,
    requireOrgMembership,
    async (req, res) => {
      const [org] = await db.select({ settingsJson: organisations.settingsJson }).from(organisations).where(eq3(organisations.id, req.orgContext.orgId)).limit(1);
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
          slackWebhookMasked: maskSlackWebhookUrl(settings.slackWebhookUrl)
        },
        emailProvider: emailStatus
      });
    }
  );
  router.patch(
    "/notifications/settings",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req, res) => {
      const [org] = await db.select().from(organisations).where(eq3(organisations.id, req.orgContext.orgId)).limit(1);
      if (!org) {
        res.status(404).json({ error: "Organisation not found." });
        return;
      }
      let rawSettings = {};
      try {
        rawSettings = JSON.parse(org.settingsJson || "{}");
      } catch {
        rawSettings = {};
      }
      const prev = parseNotificationSettings(org.settingsJson);
      const rawRecipient = typeof req.body?.recipientEmail === "string" ? req.body.recipientEmail.trim().toLowerCase() : prev.recipientEmail;
      if (rawRecipient && !isValidEmail(rawRecipient)) {
        res.status(400).json({ error: "Enter a valid alert recipient email address." });
        return;
      }
      let nextSlackWebhook = prev.slackWebhookUrl;
      if (req.body?.clearSlackWebhook === true) {
        nextSlackWebhook = "";
      } else if (typeof req.body?.slackWebhookUrl === "string" && req.body.slackWebhookUrl.trim()) {
        const candidate = req.body.slackWebhookUrl.trim();
        if (!isValidSlackWebhookUrl(candidate)) {
          res.status(400).json({
            error: "Slack webhook URL must start with https://hooks.slack.com/services/."
          });
          return;
        }
        nextSlackWebhook = candidate;
      }
      const rawThreshold = req.body?.alertSeverityThreshold;
      const alertSeverityThreshold = rawThreshold === "critical" || rawThreshold === "high" || rawThreshold === "medium" || rawThreshold === "low" ? rawThreshold : prev.alertSeverityThreshold;
      const nextNotifications = {
        emailEnabled: typeof req.body?.emailEnabled === "boolean" ? req.body.emailEnabled : prev.emailEnabled,
        signInEmails: typeof req.body?.signInEmails === "boolean" ? req.body.signInEmails : prev.signInEmails,
        escalationEmails: typeof req.body?.escalationEmails === "boolean" ? req.body.escalationEmails : prev.escalationEmails,
        scanAlertEmails: typeof req.body?.scanAlertEmails === "boolean" ? req.body.scanAlertEmails : prev.scanAlertEmails,
        alertSeverityThreshold,
        recipientEmail: rawRecipient,
        slackWebhookUrl: nextSlackWebhook
      };
      rawSettings.notifications = nextNotifications;
      await db.update(organisations).set({ settingsJson: JSON.stringify(rawSettings), updatedAt: /* @__PURE__ */ new Date() }).where(eq3(organisations.id, org.id));
      await logAuditEvent({
        orgId: org.id,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "notification_settings.updated",
        resourceType: "organisation",
        resourceId: org.id,
        details: {
          emailEnabled: nextNotifications.emailEnabled,
          signInEmails: nextNotifications.signInEmails,
          escalationEmails: nextNotifications.escalationEmails,
          scanAlertEmails: nextNotifications.scanAlertEmails,
          alertSeverityThreshold: nextNotifications.alertSeverityThreshold,
          slackConfigured: Boolean(nextNotifications.slackWebhookUrl)
        }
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
          slackWebhookMasked: maskSlackWebhookUrl(nextNotifications.slackWebhookUrl)
        },
        emailProvider: getEmailProviderStatus()
      });
    }
  );
  const handleTestNotification = async (req, res) => {
    const channel = req.body?.channel === "slack" ? "slack" : "email";
    const [org] = await db.select().from(organisations).where(eq3(organisations.id, req.orgContext.orgId)).limit(1);
    const settings = parseNotificationSettings(org?.settingsJson);
    const orgName = org?.name || req.orgContext.orgName || "Commonly Workspace";
    if (channel === "slack") {
      const result2 = await sendSlackWebhookAlert({
        webhookUrl: settings.slackWebhookUrl,
        title: `Test alert from ${orgName}`,
        body: `Triggered by ${req.authContext.email} to verify Slack notifications.`,
        severity: "info"
      });
      await db.insert(notifications).values({
        orgId: req.orgContext.orgId,
        title: "Slack test alert",
        body: result2.message,
        severity: result2.delivered ? "info" : "medium"
      });
      res.json({ ok: result2.delivered, ...result2 });
      return;
    }
    const to = (typeof req.body?.recipientEmail === "string" && isValidEmail(req.body.recipientEmail) ? req.body.recipientEmail.trim().toLowerCase() : "") || settings.recipientEmail || req.authContext.email;
    if (!to || !isValidEmail(to)) {
      res.status(400).json({ error: "No valid recipient email found for this account." });
      return;
    }
    const result = await sendTestAlertEmail({
      to,
      orgName,
      triggeredBy: req.authContext.email || req.authContext.displayName
    });
    await db.insert(notifications).values({
      orgId: req.orgContext.orgId,
      title: result.delivered ? "Test email sent" : "Test email not sent",
      body: result.message,
      severity: result.delivered ? "info" : "medium"
    });
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "notification.test_email",
      resourceType: "organisation",
      resourceId: req.orgContext.orgId,
      details: { delivered: result.delivered, status: result.status, provider: result.provider }
    });
    res.json({ ok: result.delivered, ...result });
  };
  router.post(
    "/notifications/test",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    handleTestNotification
  );
  router.post(
    "/notifications/test-stub",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    handleTestNotification
  );
  router.get(
    "/findings/:id/playbook",
    requireAuth,
    requireOrgMembership,
    async (req, res) => {
      const findingId = parseIntId(req.params.id);
      if (!findingId) {
        res.status(400).json({ error: "Invalid finding ID." });
        return;
      }
      const [finding] = await db.select().from(securityFindings).where(
        and3(eq3(securityFindings.id, findingId), eq3(securityFindings.orgId, req.orgContext.orgId))
      ).limit(1);
      if (!finding) {
        res.status(404).json({ error: "Finding not found." });
        return;
      }
      const runs = await db.select().from(playbookRuns).where(
        and3(eq3(playbookRuns.orgId, req.orgContext.orgId), eq3(playbookRuns.findingId, findingId))
      ).orderBy(desc2(playbookRuns.updatedAt));
      res.json({
        suggestedType: suggestPlaybookForFinding(finding.findingType, finding.title),
        definitions: PLAYBOOK_DEFINITIONS,
        runs: runs.map((r) => ({
          ...r,
          steps: JSON.parse(r.stepsJson || "[]"),
          ticketStub: JSON.parse(r.ticketStubJson || "{}")
        }))
      });
    }
  );
  router.post(
    "/findings/:id/playbook/start",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req, res) => {
      const findingId = parseIntId(req.params.id);
      if (!findingId) {
        res.status(400).json({ error: "Invalid finding ID." });
        return;
      }
      const rawType = String(req.body?.playbookType || "");
      const playbookType = rawType === "exposed_secret" || rawType === "dependency_upgrade" || rawType === "public_storage_bucket" ? rawType : "dependency_upgrade";
      const [finding] = await db.select({ id: securityFindings.id }).from(securityFindings).where(
        and3(eq3(securityFindings.id, findingId), eq3(securityFindings.orgId, req.orgContext.orgId))
      ).limit(1);
      if (!finding) {
        res.status(404).json({ error: "Finding not found." });
        return;
      }
      const [existing] = await db.select().from(playbookRuns).where(
        and3(
          eq3(playbookRuns.orgId, req.orgContext.orgId),
          eq3(playbookRuns.findingId, findingId),
          eq3(playbookRuns.playbookType, playbookType)
        )
      ).limit(1);
      if (existing) {
        res.json({
          run: {
            ...existing,
            steps: JSON.parse(existing.stepsJson || "[]")
          }
        });
        return;
      }
      const steps = createInitialPlaybookSteps(playbookType);
      const [created] = await db.insert(playbookRuns).values({
        orgId: req.orgContext.orgId,
        findingId,
        playbookType,
        stepsJson: JSON.stringify(steps),
        startedByEmail: req.authContext.email
      }).returning();
      await logAuditEvent({
        orgId: req.orgContext.orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "finding.playbook_started",
        resourceType: "security_finding",
        resourceId: findingId,
        details: { playbookType }
      });
      res.status(201).json({ run: { ...created, steps } });
    }
  );
  router.patch(
    "/findings/:id/playbook/step",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req, res) => {
      const findingId = parseIntId(req.params.id);
      const runId = parseIntId(req.body?.runId);
      const stepId = sanitizePlainText(req.body?.stepId, 60);
      const completed = Boolean(req.body?.completed);
      if (!findingId || !runId || !stepId) {
        res.status(400).json({ error: "findingId, runId, and stepId are required." });
        return;
      }
      const [run] = await db.select().from(playbookRuns).where(
        and3(
          eq3(playbookRuns.id, runId),
          eq3(playbookRuns.findingId, findingId),
          eq3(playbookRuns.orgId, req.orgContext.orgId)
        )
      ).limit(1);
      if (!run) {
        res.status(404).json({ error: "Playbook run not found." });
        return;
      }
      const steps = JSON.parse(run.stepsJson || "[]");
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const nextSteps = steps.map(
        (s) => s.id === stepId ? {
          ...s,
          completed,
          completedByEmail: completed ? req.authContext.email : null,
          completedAt: completed ? nowIso : null
        } : s
      );
      const allDone = nextSteps.length > 0 && nextSteps.every((s) => s.completed);
      const [updated] = await db.update(playbookRuns).set({
        stepsJson: JSON.stringify(nextSteps),
        completedAt: allDone ? /* @__PURE__ */ new Date() : null,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and3(eq3(playbookRuns.id, run.id), eq3(playbookRuns.orgId, req.orgContext.orgId))).returning();
      await logAuditEvent({
        orgId: req.orgContext.orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "finding.playbook_step_updated",
        resourceType: "security_finding",
        resourceId: findingId,
        details: { playbookType: run.playbookType, stepId, completed }
      });
      res.json({ run: { ...updated, steps: nextSteps } });
    }
  );
  router.post(
    "/findings/:id/ticket-stub",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req, res) => {
      const findingId = parseIntId(req.params.id);
      if (!findingId) {
        res.status(400).json({ error: "Invalid finding ID." });
        return;
      }
      const provider = req.body?.provider === "jira" ? "jira" : "github";
      const [row] = await db.select({
        finding: securityFindings,
        repoName: repositories.fullName,
        assigneeEmail: users.email
      }).from(securityFindings).innerJoin(repositories, eq3(securityFindings.repositoryId, repositories.id)).leftJoin(users, eq3(securityFindings.assigneeUserId, users.id)).where(
        and3(eq3(securityFindings.id, findingId), eq3(securityFindings.orgId, req.orgContext.orgId))
      ).limit(1);
      if (!row) {
        res.status(404).json({ error: "Finding not found." });
        return;
      }
      const [run] = await db.select().from(playbookRuns).where(
        and3(eq3(playbookRuns.orgId, req.orgContext.orgId), eq3(playbookRuns.findingId, findingId))
      ).orderBy(desc2(playbookRuns.updatedAt)).limit(1);
      let reasons = [];
      try {
        reasons = JSON.parse(row.finding.priorityReasonsJson || "[]");
      } catch {
        reasons = [];
      }
      const steps = run ? JSON.parse(run.stepsJson || "[]") : [];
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
        playbookSteps: steps
      });
      if (run) {
        await db.update(playbookRuns).set({ ticketStubJson: JSON.stringify(ticket), updatedAt: /* @__PURE__ */ new Date() }).where(and3(eq3(playbookRuns.id, run.id), eq3(playbookRuns.orgId, req.orgContext.orgId)));
      }
      await logAuditEvent({
        orgId: req.orgContext.orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "finding.ticket_draft_generated",
        resourceType: "security_finding",
        resourceId: findingId,
        details: { provider, stubOnly: true }
      });
      res.json({ ticket });
    }
  );
  router.get("/answer-library", requireAuth, requireOrgMembership, async (req, res) => {
    const entries = await db.select().from(answerLibraryEntries).where(eq3(answerLibraryEntries.orgId, req.orgContext.orgId)).orderBy(desc2(answerLibraryEntries.updatedAt));
    const versions = await db.select().from(answerLibraryVersions).where(eq3(answerLibraryVersions.orgId, req.orgContext.orgId)).orderBy(desc2(answerLibraryVersions.version));
    const latestByEntry = /* @__PURE__ */ new Map();
    for (const v of versions) {
      if (!latestByEntry.has(v.entryId)) latestByEntry.set(v.entryId, v);
    }
    res.json({
      entries: entries.map((e) => {
        const v = latestByEntry.get(e.id);
        return {
          ...e,
          answer: v?.answer ?? "",
          sourcePolicy: v?.sourcePolicy ?? "",
          lastUpdatedBy: v?.updatedByEmail ?? e.ownerEmail
        };
      })
    });
  });
  router.get(
    "/answer-library/:id/versions",
    requireAuth,
    requireOrgMembership,
    async (req, res) => {
      const entryId = parseIntId(req.params.id);
      if (!entryId) {
        res.status(400).json({ error: "Invalid entry ID." });
        return;
      }
      const versions = await db.select().from(answerLibraryVersions).where(
        and3(
          eq3(answerLibraryVersions.orgId, req.orgContext.orgId),
          eq3(answerLibraryVersions.entryId, entryId)
        )
      ).orderBy(desc2(answerLibraryVersions.version));
      res.json({ versions });
    }
  );
  router.post(
    "/answer-library",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req, res) => {
      const category = sanitizePlainText(req.body?.category, 80) || "General Security";
      const question = sanitizePlainText(req.body?.question, 500);
      const answer = redactSecrets(sanitizePlainText(req.body?.answer, 2500));
      const sourcePolicy = sanitizePlainText(req.body?.sourcePolicy, 200);
      const reviewByDate = sanitizePlainText(req.body?.reviewByDate, 20) || null;
      const status = ["approved", "draft", "needs_review"].includes(String(req.body?.status)) ? String(req.body.status) : "approved";
      if (!question || !answer) {
        res.status(400).json({ error: "Question and approved answer text are required." });
        return;
      }
      const [entry] = await db.insert(answerLibraryEntries).values({
        orgId: req.orgContext.orgId,
        category,
        question,
        currentVersion: 1,
        ownerEmail: sanitizePlainText(req.body?.ownerEmail, 160) || req.authContext.email,
        reviewByDate,
        status,
        isSample: false
      }).returning();
      await db.insert(answerLibraryVersions).values({
        orgId: req.orgContext.orgId,
        entryId: entry.id,
        version: 1,
        answer,
        sourcePolicy,
        updatedByEmail: req.authContext.email
      });
      await logAuditEvent({
        orgId: req.orgContext.orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "answer_library.created",
        resourceType: "answer_library_entry",
        resourceId: entry.id,
        details: { category, version: 1 }
      });
      res.status(201).json({ entry: { ...entry, answer, sourcePolicy } });
    }
  );
  router.patch(
    "/answer-library/:id",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req, res) => {
      const entryId = parseIntId(req.params.id);
      if (!entryId) {
        res.status(400).json({ error: "Invalid entry ID." });
        return;
      }
      const [existing] = await db.select().from(answerLibraryEntries).where(
        and3(
          eq3(answerLibraryEntries.id, entryId),
          eq3(answerLibraryEntries.orgId, req.orgContext.orgId)
        )
      ).limit(1);
      if (!existing) {
        res.status(404).json({ error: "Answer library entry not found." });
        return;
      }
      const nextVersion = existing.currentVersion + 1;
      const question = sanitizePlainText(req.body?.question, 500) || existing.question;
      const category = sanitizePlainText(req.body?.category, 80) || existing.category;
      const answer = redactSecrets(sanitizePlainText(req.body?.answer, 2500));
      const sourcePolicy = sanitizePlainText(req.body?.sourcePolicy, 200);
      const reviewByDate = sanitizePlainText(req.body?.reviewByDate, 20) || existing.reviewByDate;
      const status = ["approved", "draft", "needs_review"].includes(String(req.body?.status)) ? String(req.body.status) : existing.status;
      const [updated] = await db.update(answerLibraryEntries).set({
        category,
        question,
        status,
        reviewByDate,
        currentVersion: answer ? nextVersion : existing.currentVersion,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and3(eq3(answerLibraryEntries.id, entryId), eq3(answerLibraryEntries.orgId, req.orgContext.orgId))).returning();
      if (answer) {
        await db.insert(answerLibraryVersions).values({
          orgId: req.orgContext.orgId,
          entryId,
          version: nextVersion,
          answer,
          sourcePolicy,
          updatedByEmail: req.authContext.email
        });
      }
      await logAuditEvent({
        orgId: req.orgContext.orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "answer_library.updated",
        resourceType: "answer_library_entry",
        resourceId: entryId,
        details: { version: updated.currentVersion, status }
      });
      res.json({ entry: updated });
    }
  );
  router.get("/questionnaires", requireAuth, requireOrgMembership, async (req, res) => {
    const list = await db.select().from(questionnaires).where(eq3(questionnaires.orgId, req.orgContext.orgId)).orderBy(desc2(questionnaires.createdAt));
    res.json({ questionnaires: list });
  });
  router.post(
    "/questionnaires",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req, res) => {
      const title = sanitizePlainText(req.body?.title, 160) || "Customer Security Questionnaire";
      const sourceName = sanitizePlainText(req.body?.sourceName, 120) || "Pasted questions";
      const rawQuestions = Array.isArray(req.body?.questions) ? req.body.questions.map((q) => sanitizePlainText(q, 500)).filter(Boolean).slice(0, 100) : splitQuestionnaireText(sanitizePlainText(req.body?.rawText, 25e3));
      if (rawQuestions.length === 0) {
        res.status(400).json({ error: "Paste or upload at least one question." });
        return;
      }
      const entries = await db.select().from(answerLibraryEntries).where(eq3(answerLibraryEntries.orgId, req.orgContext.orgId));
      const versions = await db.select().from(answerLibraryVersions).where(eq3(answerLibraryVersions.orgId, req.orgContext.orgId)).orderBy(desc2(answerLibraryVersions.version));
      const latestByEntry = /* @__PURE__ */ new Map();
      for (const v of versions) {
        if (!latestByEntry.has(v.entryId)) latestByEntry.set(v.entryId, v);
      }
      const candidates = entries.map((e) => {
        const v = latestByEntry.get(e.id);
        return {
          id: e.id,
          category: e.category,
          question: e.question,
          answer: v?.answer ?? "",
          sourcePolicy: v?.sourcePolicy ?? "",
          version: e.currentVersion,
          status: e.status,
          reviewByDate: e.reviewByDate
        };
      });
      const [qRow] = await db.insert(questionnaires).values({
        orgId: req.orgContext.orgId,
        title,
        sourceName,
        createdByEmail: req.authContext.email,
        isSample: false
      }).returning();
      const insertedItems = [];
      for (const qText of rawQuestions) {
        const match = matchQuestionToLibrary(qText, candidates);
        const [item] = await db.insert(questionnaireItems).values({
          orgId: req.orgContext.orgId,
          questionnaireId: qRow.id,
          questionText: qText,
          answerText: match.answerText,
          sourceEntryId: match.sourceEntryId,
          sourceLabel: match.sourceLabel,
          confidence: match.confidence,
          needsHumanReview: match.needsHumanReview,
          status: match.status
        }).returning();
        insertedItems.push({ ...item, matchReason: match.reason });
      }
      await logAuditEvent({
        orgId: req.orgContext.orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "questionnaire.auto_filled",
        resourceType: "questionnaire",
        resourceId: qRow.id,
        details: {
          questionCount: insertedItems.length,
          needsHumanReview: insertedItems.filter((i) => i.needsHumanReview).length
        }
      });
      res.status(201).json({ questionnaire: qRow, items: insertedItems });
    }
  );
  router.get(
    "/questionnaires/:id",
    requireAuth,
    requireOrgMembership,
    async (req, res) => {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: "Invalid questionnaire ID." });
        return;
      }
      const [qRow] = await db.select().from(questionnaires).where(and3(eq3(questionnaires.id, id), eq3(questionnaires.orgId, req.orgContext.orgId))).limit(1);
      if (!qRow) {
        res.status(404).json({ error: "Questionnaire not found." });
        return;
      }
      const items = await db.select().from(questionnaireItems).where(
        and3(
          eq3(questionnaireItems.questionnaireId, id),
          eq3(questionnaireItems.orgId, req.orgContext.orgId)
        )
      ).orderBy(questionnaireItems.id);
      res.json({ questionnaire: qRow, items });
    }
  );
  router.patch(
    "/questionnaires/:id/items/:itemId",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req, res) => {
      const qId = parseIntId(req.params.id);
      const itemId = parseIntId(req.params.itemId);
      if (!qId || !itemId) {
        res.status(400).json({ error: "Invalid ID." });
        return;
      }
      const answerText = redactSecrets(sanitizePlainText(req.body?.answerText, 2500));
      const approve = Boolean(req.body?.approve);
      const [updated] = await db.update(questionnaireItems).set({
        answerText,
        status: approve ? "approved" : "needs_review",
        needsHumanReview: !approve,
        reviewedByEmail: approve ? req.authContext.email : "",
        updatedAt: /* @__PURE__ */ new Date()
      }).where(
        and3(
          eq3(questionnaireItems.id, itemId),
          eq3(questionnaireItems.questionnaireId, qId),
          eq3(questionnaireItems.orgId, req.orgContext.orgId)
        )
      ).returning();
      if (!updated) {
        res.status(404).json({ error: "Questionnaire item not found." });
        return;
      }
      res.json({ item: updated });
    }
  );
  router.get(
    "/compliance/controls",
    requireAuth,
    requireOrgMembership,
    async (req, res) => {
      const controls = await db.select().from(complianceControls).where(eq3(complianceControls.orgId, req.orgContext.orgId)).orderBy(complianceControls.framework, complianceControls.controlCode);
      const evidence = await db.select().from(controlEvidence).where(eq3(controlEvidence.orgId, req.orgContext.orgId)).orderBy(desc2(controlEvidence.createdAt));
      res.json({
        disclaimer: "This tracker helps you prepare for SOC 2 and ISO 27001-style audits. It does not certify or guarantee compliance.",
        controls: controls.map((c) => ({
          ...c,
          evidence: evidence.filter((e) => e.controlId === c.id)
        }))
      });
    }
  );
  router.post(
    "/compliance/controls",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req, res) => {
      const framework = req.body?.framework === "ISO 27001" ? "ISO 27001" : "SOC 2";
      const controlCode = sanitizePlainText(req.body?.controlCode, 32);
      const title = sanitizePlainText(req.body?.title, 160);
      const description = sanitizePlainText(req.body?.description, 600);
      const ownerEmail = sanitizePlainText(req.body?.ownerEmail, 160) || req.authContext.email;
      const nextReviewDate = sanitizePlainText(req.body?.nextReviewDate, 20) || null;
      if (!controlCode || !title) {
        res.status(400).json({ error: "Control code and title are required." });
        return;
      }
      const [control] = await db.insert(complianceControls).values({
        orgId: req.orgContext.orgId,
        framework,
        controlCode,
        title,
        description,
        ownerEmail,
        status: "not_started",
        nextReviewDate,
        isSample: false
      }).returning();
      await logAuditEvent({
        orgId: req.orgContext.orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "compliance_control.created",
        resourceType: "compliance_control",
        resourceId: control.id,
        details: { framework, controlCode }
      });
      res.status(201).json({ control: { ...control, evidence: [] } });
    }
  );
  router.patch(
    "/compliance/controls/:id",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req, res) => {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: "Invalid control ID." });
        return;
      }
      const allowedStatus = ["not_started", "in_progress", "evidence_attached", "ready_for_review"];
      const status = allowedStatus.includes(String(req.body?.status)) ? String(req.body.status) : void 0;
      const ownerEmail = req.body?.ownerEmail !== void 0 ? sanitizePlainText(req.body.ownerEmail, 160) : void 0;
      const nextReviewDate = req.body?.nextReviewDate !== void 0 ? sanitizePlainText(req.body.nextReviewDate, 20) || null : void 0;
      const [updated] = await db.update(complianceControls).set({
        ...status ? { status } : {},
        ...ownerEmail !== void 0 ? { ownerEmail } : {},
        ...nextReviewDate !== void 0 ? { nextReviewDate } : {},
        updatedAt: /* @__PURE__ */ new Date()
      }).where(
        and3(eq3(complianceControls.id, id), eq3(complianceControls.orgId, req.orgContext.orgId))
      ).returning();
      if (!updated) {
        res.status(404).json({ error: "Control not found." });
        return;
      }
      res.json({ control: updated });
    }
  );
  router.post(
    "/compliance/controls/:id/evidence",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req, res) => {
      const controlId = parseIntId(req.params.id);
      if (!controlId) {
        res.status(400).json({ error: "Invalid control ID." });
        return;
      }
      const evidenceType = ["document", "screenshot_note", "link"].includes(
        String(req.body?.evidenceType)
      ) ? String(req.body.evidenceType) : "link";
      const title = sanitizePlainText(req.body?.title, 140);
      const contentOrUrl = sanitizePlainText(req.body?.contentOrUrl, 1200);
      if (!title || !contentOrUrl) {
        res.status(400).json({ error: "Evidence title and note/link are required." });
        return;
      }
      if (evidenceType === "link" && !isValidUrlOrEmpty(contentOrUrl)) {
        res.status(400).json({ error: "Evidence link must start with https:// or http://." });
        return;
      }
      const [control] = await db.select({ id: complianceControls.id }).from(complianceControls).where(
        and3(
          eq3(complianceControls.id, controlId),
          eq3(complianceControls.orgId, req.orgContext.orgId)
        )
      ).limit(1);
      if (!control) {
        res.status(404).json({ error: "Control not found." });
        return;
      }
      const [ev] = await db.insert(controlEvidence).values({
        orgId: req.orgContext.orgId,
        controlId,
        evidenceType,
        title,
        contentOrUrl,
        addedByEmail: req.authContext.email
      }).returning();
      await db.update(complianceControls).set({ status: "evidence_attached", updatedAt: /* @__PURE__ */ new Date() }).where(and3(eq3(complianceControls.id, controlId), eq3(complianceControls.orgId, req.orgContext.orgId)));
      await logAuditEvent({
        orgId: req.orgContext.orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "compliance_evidence.added",
        resourceType: "compliance_control",
        resourceId: controlId,
        details: { evidenceType, title }
      });
      res.status(201).json({ evidence: ev });
    }
  );
  router.get("/recurring-tasks", requireAuth, requireOrgMembership, async (req, res) => {
    const tasks = await db.select().from(recurringTasks).where(eq3(recurringTasks.orgId, req.orgContext.orgId)).orderBy(recurringTasks.dueDate, recurringTasks.id);
    res.json({
      tasks: tasks.map((t) => ({
        ...t,
        checklist: JSON.parse(t.checklistJson || "[]")
      }))
    });
  });
  router.post(
    "/recurring-tasks",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req, res) => {
      const taskType = ["access_review", "offboarding", "backup_test"].includes(
        String(req.body?.taskType)
      ) ? String(req.body.taskType) : "access_review";
      const title = sanitizePlainText(req.body?.title, 160);
      const cadence = ["monthly", "quarterly", "on_event"].includes(String(req.body?.cadence)) ? String(req.body.cadence) : "quarterly";
      const ownerEmail = sanitizePlainText(req.body?.ownerEmail, 160) || req.authContext.email;
      const dueDate = sanitizePlainText(req.body?.dueDate, 20) || null;
      if (!title) {
        res.status(400).json({ error: "Task title is required." });
        return;
      }
      const defaultChecklists = {
        access_review: [
          { id: "export_users", label: "Export active users across GitHub, cloud, and Commonly", done: false },
          { id: "flag_stale", label: "Flag ex-employees and unused accounts (>90 days inactive)", done: false },
          { id: "revoke_excess", label: "Revoke unnecessary admin permissions", done: false },
          { id: "sign_off", label: "Record manager sign-off date", done: false }
        ],
        offboarding: [
          { id: "sso", label: "Disable SSO / identity provider account", done: false },
          { id: "repos", label: "Remove from GitHub org & cloud IAM groups", done: false },
          { id: "tokens", label: "Rotate shared API keys/secrets accessed by user", done: false },
          { id: "device", label: "Confirm company device return/wipe", done: false }
        ],
        backup_test: [
          { id: "snapshot", label: "Select latest encrypted production backup snapshot", done: false },
          { id: "restore", label: "Restore snapshot into isolated test environment", done: false },
          { id: "verify", label: "Run integrity check & note restore duration (RTO)", done: false },
          { id: "cleanup", label: "Destroy temporary test database after verification", done: false }
        ]
      };
      const [task] = await db.insert(recurringTasks).values({
        orgId: req.orgContext.orgId,
        taskType,
        title,
        cadence,
        ownerEmail,
        status: "pending",
        dueDate,
        checklistJson: JSON.stringify(defaultChecklists[taskType]),
        isSample: false
      }).returning();
      res.status(201).json({ task: { ...task, checklist: defaultChecklists[taskType] } });
    }
  );
  router.patch(
    "/recurring-tasks/:id",
    requireAuth,
    requireOrgMembership,
    requireWriteAccess,
    async (req, res) => {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: "Invalid task ID." });
        return;
      }
      const [existing] = await db.select().from(recurringTasks).where(and3(eq3(recurringTasks.id, id), eq3(recurringTasks.orgId, req.orgContext.orgId))).limit(1);
      if (!existing) {
        res.status(404).json({ error: "Recurring task not found." });
        return;
      }
      const checklist = Array.isArray(req.body?.checklist) ? req.body.checklist.slice(0, 20).map((item, i) => ({
        id: sanitizePlainText(item?.id, 40) || `step-${i}`,
        label: sanitizePlainText(item?.label, 200),
        done: Boolean(item?.done)
      })) : JSON.parse(existing.checklistJson || "[]");
      const allDone = checklist.length > 0 && checklist.every((c) => c.done);
      const anyDone = checklist.some((c) => c.done);
      const status = allDone ? "completed" : anyDone ? "in_progress" : "pending";
      const [updated] = await db.update(recurringTasks).set({
        checklistJson: JSON.stringify(checklist),
        status,
        lastCompletedAt: allDone ? /* @__PURE__ */ new Date() : existing.lastCompletedAt,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and3(eq3(recurringTasks.id, id), eq3(recurringTasks.orgId, req.orgContext.orgId))).returning();
      res.json({ task: { ...updated, checklist } });
    }
  );
  router.get("/digest", requireAuth, requireOrgMembership, async (req, res) => {
    const orgId = req.orgContext.orgId;
    const overview = await getDashboardOverview(orgId, "all");
    const weekAgo = new Date(Date.now() - 7 * 864e5);
    const findings = await db.select().from(securityFindings).where(eq3(securityFindings.orgId, orgId));
    const controls = await db.select().from(complianceControls).where(eq3(complianceControls.orgId, orgId));
    const tasks = await db.select().from(recurringTasks).where(eq3(recurringTasks.orgId, orgId));
    const newThisWeek = findings.filter((f) => new Date(f.firstDetectedAt) >= weekAgo).length;
    const closedThisWeek = findings.filter((f) => {
      const closed = f.verifiedAt ?? f.fixedAt ?? f.resolvedAt;
      return closed && isClosedFindingStatus(f.status) && new Date(closed) >= weekAgo;
    }).length;
    const openNow = findings.filter((f) => isOpenFindingStatus(f.status));
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const headline = overview.counts.critical > 0 ? `${overview.counts.critical} critical open risk(s) need attention first.` : overview.counts.overdueCount > 0 ? `${overview.counts.overdueCount} risk(s) are past their SLA due date.` : openNow.length === 0 ? "No open risks recorded right now." : `${openNow.length} open risk(s), none critical.`;
    res.json({
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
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
          (c) => c.status === "evidence_attached" || c.status === "ready_for_review"
        ).length,
        totalControls: controls.length,
        pendingRecurringTasks: tasks.filter((t) => t.status !== "completed").length
      },
      topThreeFixes: overview.topPriorityFindings.slice(0, 3),
      topTeams: overview.topTeamsByOpenRisk.slice(0, 3),
      includesDemoData: overview.counts.demoFindingsCount > 0
    });
  });
  router.post(
    "/sample-data/seed",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req, res) => {
      const orgId = req.orgContext.orgId;
      const email = req.authContext.email;
      const nextQuarter = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
      const existingAns = await db.select({ id: answerLibraryEntries.id }).from(answerLibraryEntries).where(and3(eq3(answerLibraryEntries.orgId, orgId), eq3(answerLibraryEntries.isSample, true))).limit(1);
      if (existingAns.length === 0) {
        const samples = [
          {
            category: "Encryption",
            question: "Is customer data encrypted in transit and at rest?",
            answer: "Sample answer \u2014 verify before sending: Transport uses TLS 1.2+ and managed database storage is encrypted at rest by the cloud provider.",
            sourcePolicy: "Sample Data Protection Policy"
          },
          {
            category: "Access Control",
            question: "Do you enforce role-based access control (RBAC)?",
            answer: "Sample answer \u2014 verify before sending: Workspaces support Admin, Security Lead, Engineer, and Viewer roles enforced server-side on API endpoints.",
            sourcePolicy: "Sample Access Control Policy"
          },
          {
            category: "Vulnerability Management",
            question: "How do you handle exposed secrets or API keys?",
            answer: "Sample answer \u2014 verify before sending: Secrets are redacted before storage and tracked through a rotate, revoke, log-check, and verify playbook.",
            sourcePolicy: "Sample Incident Response SOP"
          }
        ];
        for (const s of samples) {
          const [e] = await db.insert(answerLibraryEntries).values({
            orgId,
            category: s.category,
            question: s.question,
            currentVersion: 1,
            ownerEmail: email,
            reviewByDate: nextQuarter,
            status: "approved",
            isSample: true
          }).returning();
          await db.insert(answerLibraryVersions).values({
            orgId,
            entryId: e.id,
            version: 1,
            answer: s.answer,
            sourcePolicy: s.sourcePolicy,
            updatedByEmail: email
          });
        }
      }
      const existingCtrl = await db.select({ id: complianceControls.id }).from(complianceControls).where(and3(eq3(complianceControls.orgId, orgId), eq3(complianceControls.isSample, true))).limit(1);
      if (existingCtrl.length === 0) {
        await db.insert(complianceControls).values([
          {
            orgId,
            framework: "SOC 2",
            controlCode: "CC6.1",
            title: "Logical access & RBAC enforced",
            description: "Helps you prepare for access control reviews by tracking roles and least-privilege rules.",
            ownerEmail: email,
            status: "in_progress",
            nextReviewDate: nextQuarter,
            isSample: true
          },
          {
            orgId,
            framework: "SOC 2",
            controlCode: "CC7.2",
            title: "Vulnerability scanning & SLA tracking",
            description: "Helps you prepare for change/risk monitoring expectations with scan history and due dates.",
            ownerEmail: email,
            status: "not_started",
            nextReviewDate: nextQuarter,
            isSample: true
          },
          {
            orgId,
            framework: "ISO 27001",
            controlCode: "A.5.18",
            title: "Access rights review & offboarding",
            description: "Helps you prepare for periodic user access reviews and timely removal of ex-employees.",
            ownerEmail: email,
            status: "not_started",
            nextReviewDate: nextQuarter,
            isSample: true
          }
        ]);
      }
      const existingTasks = await db.select({ id: recurringTasks.id }).from(recurringTasks).where(and3(eq3(recurringTasks.orgId, orgId), eq3(recurringTasks.isSample, true))).limit(1);
      if (existingTasks.length === 0) {
        await db.insert(recurringTasks).values([
          {
            orgId,
            taskType: "access_review",
            title: "Quarterly access review (Sample)",
            cadence: "quarterly",
            ownerEmail: email,
            status: "pending",
            dueDate: nextQuarter,
            checklistJson: JSON.stringify([
              { id: "1", label: "Export active accounts", done: false },
              { id: "2", label: "Remove inactive or departed users", done: false }
            ]),
            isSample: true
          },
          {
            orgId,
            taskType: "backup_test",
            title: "Database restore drill (Sample)",
            cadence: "quarterly",
            ownerEmail: email,
            status: "pending",
            dueDate: nextQuarter,
            checklistJson: JSON.stringify([
              { id: "1", label: "Restore snapshot to staging", done: false },
              { id: "2", label: "Verify tables and clean up", done: false }
            ]),
            isSample: true
          }
        ]);
      }
      res.json({ ok: true });
    }
  );
  router.delete(
    "/sample-data",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req, res) => {
      const orgId = req.orgContext.orgId;
      await db.delete(securityFindings).where(and3(eq3(securityFindings.orgId, orgId), eq3(securityFindings.isDemo, true)));
      await db.delete(scanJobs).where(and3(eq3(scanJobs.orgId, orgId), eq3(scanJobs.isDemo, true)));
      await db.delete(repositories).where(and3(eq3(repositories.orgId, orgId), eq3(repositories.isDemo, true)));
      await db.delete(githubInstallations).where(and3(eq3(githubInstallations.orgId, orgId), eq3(githubInstallations.isDemo, true)));
      await db.delete(answerLibraryEntries).where(and3(eq3(answerLibraryEntries.orgId, orgId), eq3(answerLibraryEntries.isSample, true)));
      await db.delete(questionnaires).where(and3(eq3(questionnaires.orgId, orgId), eq3(questionnaires.isSample, true)));
      await db.delete(complianceControls).where(and3(eq3(complianceControls.orgId, orgId), eq3(complianceControls.isSample, true)));
      await db.delete(recurringTasks).where(and3(eq3(recurringTasks.orgId, orgId), eq3(recurringTasks.isSample, true)));
      await logAuditEvent({
        orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "sample_data.cleared",
        resourceType: "organisation",
        resourceId: orgId
      });
      res.json({ ok: true });
    }
  );
  router.get(
    "/audit-logs/export",
    requireAuth,
    requireOrgMembership,
    requireSecurityLeadOrAdmin,
    async (req, res) => {
      const actionFilter = typeof req.query.action === "string" ? req.query.action.trim() : "";
      const actorFilter = typeof req.query.actor === "string" ? req.query.actor.trim() : "";
      const conditions = [eq3(auditLogs.orgId, req.orgContext.orgId)];
      if (actionFilter) conditions.push(ilike2(auditLogs.action, `%${actionFilter}%`));
      if (actorFilter) conditions.push(ilike2(auditLogs.actorEmail, `%${actorFilter}%`));
      const rows = await db.select().from(auditLogs).where(and3(...conditions)).orderBy(desc2(auditLogs.createdAt)).limit(1e3);
      const header = ["ID", "Timestamp", "Actor Email", "Action", "Resource Type", "Resource ID", "Details"];
      const lines = [
        header.map(escapeCsvCell).join(","),
        ...rows.map(
          (r) => [r.id, r.createdAt.toISOString(), r.actorEmail, r.action, r.resourceType, r.resourceId, r.detailsJson].map(escapeCsvCell).join(",")
        )
      ];
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="commonly-audit-log-${Date.now()}.csv"`);
      res.send(lines.join("\n"));
    }
  );
  router.get(
    "/workspace/export",
    requireAuth,
    requireOrgMembership,
    requireOrgAdmin,
    async (req, res) => {
      const orgId = req.orgContext.orgId;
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
        savedReports
      ] = await Promise.all([
        db.select().from(organisations).where(eq3(organisations.id, orgId)),
        db.select().from(organisationMemberships).where(eq3(organisationMemberships.orgId, orgId)),
        db.select().from(repositories).where(eq3(repositories.orgId, orgId)),
        db.select().from(securityFindings).where(eq3(securityFindings.orgId, orgId)),
        db.select().from(findingComments).where(eq3(findingComments.orgId, orgId)),
        db.select().from(acceptedRisks).where(eq3(acceptedRisks.orgId, orgId)),
        db.select().from(answerLibraryEntries).where(eq3(answerLibraryEntries.orgId, orgId)),
        db.select().from(answerLibraryVersions).where(eq3(answerLibraryVersions.orgId, orgId)),
        db.select().from(questionnaires).where(eq3(questionnaires.orgId, orgId)),
        db.select().from(questionnaireItems).where(eq3(questionnaireItems.orgId, orgId)),
        db.select().from(complianceControls).where(eq3(complianceControls.orgId, orgId)),
        db.select().from(controlEvidence).where(eq3(controlEvidence.orgId, orgId)),
        db.select().from(recurringTasks).where(eq3(recurringTasks.orgId, orgId)),
        db.select().from(auditLogs).where(eq3(auditLogs.orgId, orgId)).orderBy(desc2(auditLogs.createdAt)).limit(2e3),
        db.select().from(reports).where(eq3(reports.orgId, orgId))
      ]);
      await logAuditEvent({
        orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "workspace.exported",
        resourceType: "organisation",
        resourceId: orgId
      });
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="commonly-workspace-export-${orgId}.json"`);
      res.json({
        exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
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
        reports: savedReports
      });
    }
  );
  router.delete(
    "/workspace",
    requireAuth,
    requireOrgMembership,
    requireOrgAdmin,
    async (req, res) => {
      const orgId = req.orgContext.orgId;
      const confirmName = sanitizePlainText(req.body?.confirmName, 140);
      if (confirmName !== req.orgContext.orgName) {
        res.status(400).json({
          error: `Type the exact workspace name ("${req.orgContext.orgName}") to confirm permanent deletion.`
        });
        return;
      }
      await db.delete(organisations).where(eq3(organisations.id, orgId));
      await db.update(users).set({ activeOrgId: null, updatedAt: /* @__PURE__ */ new Date() }).where(eq3(users.activeOrgId, orgId));
      res.json({ ok: true, deletedOrgId: orgId });
    }
  );
}

// src/middleware/rateLimit.ts
import { and as and4, eq as eq4, sql as sql3 } from "drizzle-orm";
var PostgresDailyCounterStore = class {
  async getCount(bucketKey, dateKey) {
    const [row] = await db.select({ count: usageCounters.count }).from(usageCounters).where(and4(eq4(usageCounters.bucketKey, bucketKey), eq4(usageCounters.windowDate, dateKey))).limit(1);
    return row?.count ?? 0;
  }
  async incrementIfBelowLimit(bucketKey, dateKey, limit) {
    const rows = await db.insert(usageCounters).values({
      bucketKey,
      windowDate: dateKey,
      count: 1,
      updatedAt: /* @__PURE__ */ new Date()
    }).onConflictDoUpdate({
      target: [usageCounters.bucketKey, usageCounters.windowDate],
      set: {
        count: sql3`${usageCounters.count} + 1`,
        updatedAt: sql3`NOW()`
      },
      setWhere: sql3`${usageCounters.count} < ${limit}`
    }).returning({ count: usageCounters.count });
    if (rows.length === 0) {
      return null;
    }
    return rows[0].count;
  }
  async decrement(bucketKey, dateKey) {
    await db.update(usageCounters).set({
      count: sql3`GREATEST(${usageCounters.count} - 1, 0)`,
      updatedAt: sql3`NOW()`
    }).where(and4(eq4(usageCounters.bucketKey, bucketKey), eq4(usageCounters.windowDate, dateKey)));
  }
};
var SlidingWindowLimiter = class {
  constructor() {
    this.hits = /* @__PURE__ */ new Map();
  }
  check(key, limit, windowMs, now = Date.now()) {
    const existing = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (existing.length >= limit) {
      const oldest = existing[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1e3));
      this.hits.set(key, existing);
      return { allowed: false, retryAfterSeconds, currentCount: existing.length, limit };
    }
    existing.push(now);
    this.hits.set(key, existing);
    if (this.hits.size > 1e4) this.hits.clear();
    return { allowed: true, retryAfterSeconds: 0, currentCount: existing.length, limit };
  }
};
function parsePositiveInt(raw, fallback) {
  const n = Number.parseInt(String(raw ?? "").trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
function loadFairUseConfig() {
  return {
    aiPerMinutePerUser: parsePositiveInt(process.env.AI_RATE_PER_MINUTE, 15),
    aiPerDayPerUser: parsePositiveInt(process.env.AI_DAILY_PER_USER, 100),
    aiPerDayPerOrg: parsePositiveInt(process.env.AI_DAILY_PER_ORG, 250),
    aiGlobalDailyCap: parsePositiveInt(process.env.AI_GLOBAL_DAILY_CAP, 500),
    scanCooldownMsPerRepo: parsePositiveInt(process.env.SCAN_REPO_COOLDOWN_SEC, 120) * 1e3,
    scanPerHourPerOrg: parsePositiveInt(process.env.SCAN_HOURLY_PER_ORG, 10),
    scanPerDayPerOrg: parsePositiveInt(process.env.SCAN_DAILY_PER_ORG, 30),
    demoScanPerMinutePerUser: parsePositiveInt(process.env.DEMO_SCAN_PER_MINUTE, 5)
  };
}
function utcDateKey(now = /* @__PURE__ */ new Date()) {
  return now.toISOString().slice(0, 10);
}
function secondsUntilUtcMidnight(now = /* @__PURE__ */ new Date()) {
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(60, Math.ceil((nextMidnight - now.getTime()) / 1e3));
}
var FairUseRateLimiter = class {
  constructor(dailyStore = new PostgresDailyCounterStore()) {
    this.sliding = new SlidingWindowLimiter();
    this.dailyStore = dailyStore;
  }
  async consumeAiQuota(identity, config = loadFairUseConfig(), now = /* @__PURE__ */ new Date()) {
    const dateKey = utcDateKey(now);
    const retryTomorrow = secondsUntilUtcMidnight(now);
    const userBucket = identity.userId ? `user:${identity.userId}` : `ip:${identity.ip || "unknown"}`;
    const minuteRes = this.sliding.check(`ai:min:${userBucket}`, config.aiPerMinutePerUser, 6e4, now.getTime());
    if (!minuteRes.allowed) {
      return {
        allowed: false,
        scope: "minute",
        retryAfterSeconds: minuteRes.retryAfterSeconds,
        reason: `Too many AI requests. Please wait ${minuteRes.retryAfterSeconds}s and try again.`
      };
    }
    const incremented = [];
    const rollback = async () => {
      for (const b of incremented) {
        await this.dailyStore.decrement(b, dateKey).catch(() => void 0);
      }
    };
    const userNext = await this.dailyStore.incrementIfBelowLimit(`ai:${userBucket}`, dateKey, config.aiPerDayPerUser);
    if (userNext === null) {
      return {
        allowed: false,
        scope: "user_daily",
        retryAfterSeconds: retryTomorrow,
        reason: `You reached your daily AI fair-use limit (${config.aiPerDayPerUser}/day). It resets at 00:00 UTC.`
      };
    }
    incremented.push(`ai:${userBucket}`);
    if (identity.orgId) {
      const orgBucket = `ai:org:${identity.orgId}`;
      const orgNext = await this.dailyStore.incrementIfBelowLimit(orgBucket, dateKey, config.aiPerDayPerOrg);
      if (orgNext === null) {
        await rollback();
        return {
          allowed: false,
          scope: "org_daily",
          retryAfterSeconds: retryTomorrow,
          reason: `Your workspace reached its daily AI fair-use limit (${config.aiPerDayPerOrg}/day). It resets at 00:00 UTC.`
        };
      }
      incremented.push(orgBucket);
    }
    const globalNext = await this.dailyStore.incrementIfBelowLimit("ai:global", dateKey, config.aiGlobalDailyCap);
    if (globalNext === null) {
      await rollback();
      return {
        allowed: false,
        scope: "global_daily",
        retryAfterSeconds: retryTomorrow,
        reason: "Daily AI fair-use capacity for Commonly has been reached. Try again tomorrow (UTC)."
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }
  async consumeScanQuota(identity, config = loadFairUseConfig(), now = /* @__PURE__ */ new Date()) {
    if (identity.isDemo) {
      const demoRes = this.sliding.check(
        `scan:demo:u:${identity.userId}`,
        config.demoScanPerMinutePerUser,
        6e4,
        now.getTime()
      );
      if (!demoRes.allowed) {
        return {
          allowed: false,
          scope: "minute",
          retryAfterSeconds: demoRes.retryAfterSeconds,
          reason: `Too many demo scans. Please wait ${demoRes.retryAfterSeconds}s.`
        };
      }
      return { allowed: true, retryAfterSeconds: 0 };
    }
    const dateKey = utcDateKey(now);
    const retryTomorrow = secondsUntilUtcMidnight(now);
    const repoCooldown = this.sliding.check(
      `scan:repo:${identity.orgId}:${identity.repositoryId}`,
      1,
      config.scanCooldownMsPerRepo,
      now.getTime()
    );
    if (!repoCooldown.allowed) {
      return {
        allowed: false,
        scope: "repo_cooldown",
        retryAfterSeconds: repoCooldown.retryAfterSeconds,
        reason: `This repository was scanned moments ago. Please wait ${repoCooldown.retryAfterSeconds}s before rescanning.`
      };
    }
    const hourlyRes = this.sliding.check(
      `scan:hr:org:${identity.orgId}`,
      config.scanPerHourPerOrg,
      36e5,
      now.getTime()
    );
    if (!hourlyRes.allowed) {
      return {
        allowed: false,
        scope: "org_hourly",
        retryAfterSeconds: hourlyRes.retryAfterSeconds,
        reason: `Workspace scan limit reached (${config.scanPerHourPerOrg}/hour). Please retry shortly.`
      };
    }
    const orgDayNext = await this.dailyStore.incrementIfBelowLimit(
      `scan:org:${identity.orgId}`,
      dateKey,
      config.scanPerDayPerOrg
    );
    if (orgDayNext === null) {
      return {
        allowed: false,
        scope: "org_daily",
        retryAfterSeconds: retryTomorrow,
        reason: `Workspace daily scan limit reached (${config.scanPerDayPerOrg}/day). It resets at 00:00 UTC.`
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }
};
var defaultFairUseLimiter = new FairUseRateLimiter();
function createAiQuotaMiddleware(limiter = defaultFairUseLimiter) {
  return async (req, res, next) => {
    try {
      const outcome = await limiter.consumeAiQuota({
        userId: req.authContext?.userId ?? null,
        orgId: req.orgContext?.orgId ?? null,
        ip: req.ip || "unknown"
      });
      if (!outcome.allowed) {
        res.setHeader("Retry-After", String(outcome.retryAfterSeconds));
        res.status(429).json({
          error: outcome.reason || "AI fair-use limit reached. Please try again later.",
          limitScope: outcome.scope
        });
        return;
      }
      next();
    } catch {
      next();
    }
  };
}

// src/services/security/aiAssistantService.ts
import { GoogleGenAI } from "@google/genai";
var AiUnavailableError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "AiUnavailableError";
  }
};
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
function withTimeout(promise, ms = 25e3) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("AI request timed out.")), ms);
    promise.then((val) => {
      clearTimeout(timer);
      resolve(val);
    }).catch((err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}
function stripJsonFences(raw) {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}
function isAiProviderConfigured() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== "MY_GEMINI_API_KEY");
}
async function askSecurityAssistant(params) {
  const ai = getGeminiClient();
  if (!ai) {
    throw new AiUnavailableError(
      "Commonly AI Assistant requires GEMINI_API_KEY to be configured on the server. Add your API key in environment secrets to enable live AI guidance."
    );
  }
  const safeQuestion = redactSecrets(sanitizePlainText(params.question, 1200));
  if (!safeQuestion) {
    throw new Error("Question cannot be empty.");
  }
  const safeContextPayload = {
    question: safeQuestion,
    organisationOverview: params.orgSummary,
    selectedFinding: params.primaryFinding ? {
      ...params.primaryFinding,
      description: redactSecrets(params.primaryFinding.description, 800),
      redactedEvidence: redactSecrets(params.primaryFinding.redactedEvidence, 600),
      remediation: redactSecrets(params.primaryFinding.remediation, 600)
    } : null,
    otherOrgFindingsSample: params.relatedFindings.slice(0, 12).map((rf) => ({
      findingCode: rf.findingCode,
      repositoryName: rf.repositoryName,
      title: redactSecrets(rf.title, 160),
      severity: rf.severity,
      packageOrFile: redactSecrets(rf.packageOrFile, 160)
    }))
  };
  const systemInstruction = `You are the Commonly AI Assistant for software engineering teams.
STRICT GROUNDING RULES:
1. Base all facts strictly on the redacted scanner finding and repository metadata provided in the JSON input.
2. NEVER invent vulnerabilities, CVE numbers, fixed package versions, or source code lines that are not in the context or well-established public advisory facts tied directly to the provided CVE/package. If a fixed version is unknown, state explicitly to check the upstream advisory.
3. NEVER claim a fix has been verified unless a new scan completed after the fix shows status resolved. Always advise triggering a verification rescan in Commonly.
4. NEVER recommend unsafe shortcuts like disabling TLS, bypassing auth checks, or executing unverified shell commands in production.
5. Keep secrets redacted and never ask users to paste raw credentials or private keys.
6. Return all 7 structured fields accurately and concisely.`;
  const requestPayload = {
    input: JSON.stringify(safeContextPayload),
    system_instruction: systemInstruction,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          simpleExplanation: { type: "string" },
          technicalExplanation: { type: "string" },
          potentialImpact: { type: "string" },
          affectedComponent: { type: "string" },
          recommendedFix: { type: "string" },
          verificationSteps: { type: "array", items: { type: "string" } },
          references: { type: "array", items: { type: "string" } }
        },
        required: [
          "simpleExplanation",
          "technicalExplanation",
          "potentialImpact",
          "affectedComponent",
          "recommendedFix",
          "verificationSteps",
          "references"
        ]
      }
    }
  };
  let model = "gemini-3.5-flash-lite";
  try {
    let interaction;
    try {
      interaction = await withTimeout(
        ai.interactions.create({
          model: "gemini-3.5-flash-lite",
          generation_config: { thinking_level: "minimal" },
          ...requestPayload
        }),
        12e3
      );
    } catch (primaryErr) {
      console.warn(
        "Security AI primary model failed, retrying with fallback:",
        primaryErr instanceof Error ? primaryErr.message : primaryErr
      );
      model = "gemini-helium";
      interaction = await withTimeout(
        ai.interactions.create({
          model: "gemini-helium",
          generation_config: { thinking_level: "minimal" },
          ...requestPayload
        }),
        2e4
      );
    }
    const parsed = JSON.parse(stripJsonFences(interaction.output_text?.trim() || "{}"));
    return {
      simpleExplanation: redactSecrets(sanitizePlainText(parsed.simpleExplanation, 900)) || "Unable to generate explanation.",
      technicalExplanation: redactSecrets(sanitizePlainText(parsed.technicalExplanation, 1200)) || "Technical context unavailable.",
      potentialImpact: redactSecrets(sanitizePlainText(parsed.potentialImpact, 900)) || "Review repository exposure and downstream dependencies.",
      affectedComponent: redactSecrets(sanitizePlainText(parsed.affectedComponent, 400)) || params.primaryFinding?.packageOrFile || "Organisation repositories",
      recommendedFix: redactSecrets(sanitizePlainText(parsed.recommendedFix, 1400)) || params.primaryFinding?.remediation || "Apply vendor patch and verify with a fresh scan.",
      verificationSteps: Array.isArray(parsed.verificationSteps) ? parsed.verificationSteps.slice(0, 6).map((s) => redactSecrets(sanitizePlainText(s, 300))).filter(Boolean) : ["Apply remediation in source control", "Run a new Commonly verification scan to confirm resolution"],
      references: Array.isArray(parsed.references) ? parsed.references.slice(0, 6).map((s) => sanitizePlainText(s, 300)).filter(Boolean) : params.primaryFinding?.advisoryUrl ? [params.primaryFinding.advisoryUrl] : [],
      providerModel: model
    };
  } catch (err) {
    throw new AiUnavailableError(
      `AI Security Assistant failed to generate a response: ${err instanceof Error ? err.message : "Unknown error"}`
    );
  }
}

// src/services/security/commonlyAgentService.ts
import { GoogleGenAI as GoogleGenAI2 } from "@google/genai";
import { and as and5, desc as desc3, eq as eq5, ilike as ilike3 } from "drizzle-orm";
var ALLOWED_ROUTES = /* @__PURE__ */ new Set([
  "/",
  "/security",
  "/security/repositories",
  "/security/findings",
  "/security/assistant",
  "/security/scans",
  "/security/reports",
  "/security/documents",
  "/security/compliance",
  "/security/digest",
  "/security/audit",
  "/security/team",
  "/security/integrations",
  "/security/settings",
  "/workspace",
  "/forms",
  "/documents",
  "/tools",
  "/scam-check",
  "/calculators",
  "/everyday-help",
  "/intro",
  "/poster",
  "/letter",
  "/trust",
  "/auth",
  "/profile"
]);
var ROLE_RANK = {
  viewer: 1,
  engineer: 2,
  security_lead: 3,
  admin: 4
};
function hasRole(userRole, minRole) {
  return (ROLE_RANK[userRole] ?? 0) >= ROLE_RANK[minRole];
}
function getGeminiClient2() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI2({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
function withTimeout2(promise, ms = 25e3) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("AI request timed out.")), ms);
    promise.then((val) => {
      clearTimeout(timer);
      resolve(val);
    }).catch((err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}
function isValidRepoFullName2(fullName) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName)) return false;
  const [owner, repo] = fullName.split("/");
  if (!owner || !repo) return false;
  if (owner === "." || owner === ".." || repo === "." || repo === "..") return false;
  return true;
}
var AGENT_TOOLS = [
  {
    type: "function",
    name: "navigate_to_page",
    description: "Navigate the user immediately to a page inside COMMONLY (and optionally a tab).",
    parameters: {
      type: "object",
      properties: {
        route: {
          type: "string",
          description: 'Exact route path, e.g. "/", "/security", "/security/repositories", "/security/findings", "/security/scans", "/security/reports", "/security/documents", "/security/compliance", "/security/digest", "/security/audit", "/security/team", "/security/integrations", "/security/settings", "/workspace", "/forms", "/documents", "/tools", "/scam-check", "/calculators", "/everyday-help", "/intro", "/poster", "/trust", "/auth", "/profile".'
        },
        tab: {
          type: "string",
          description: "Optional sub-tab name (e.g. for /workspace: invoice, proposal, prd, nda, sop, bug, meeting, release, hr, support, vendor; for /forms: assistant, upload, scholarship; for /documents: resume, cover, application; for /tools: img-to-pdf, merge, compress, resize)."
        },
        label: {
          type: "string",
          description: "Short plain-English button label."
        }
      },
      required: ["route"]
    }
  },
  {
    type: "function",
    name: "set_theme",
    description: "Switch the website visual theme between light and dark mode.",
    parameters: {
      type: "object",
      properties: {
        theme: {
          type: "string",
          enum: ["light", "dark"],
          description: "Target theme mode."
        }
      },
      required: ["theme"]
    }
  },
  {
    type: "function",
    name: "get_workspace_overview",
    description: "Get live security workspace KPIs: connected repos, live vs sample finding counts, severity breakdown, overdue count, security health score, and recent scans.",
    parameters: {
      type: "object",
      properties: {
        scope: {
          type: "string",
          enum: ["all", "real", "demo"],
          description: "Filter metrics to all data, live scans only, or sample data only."
        }
      }
    }
  },
  {
    type: "function",
    name: "list_repositories",
    description: "List all connected repositories in the workspace with open finding counts, branch, environment, and whether each is sample data.",
    parameters: { type: "object", properties: {} }
  },
  {
    type: "function",
    name: "list_my_github_repos",
    description: "Fetch the signed-in user's real GitHub repositories from GitHub (public repos automatically via GitHub sign-in, plus private repos if authorized in this session).",
    parameters: { type: "object", properties: {} }
  },
  {
    type: "function",
    name: "connect_and_scan_github_repo",
    description: "Connect a real GitHub repository (owner/repo or GitHub URL) to the workspace and immediately execute a real live vulnerability, secret, and configuration scan.",
    parameters: {
      type: "object",
      properties: {
        fullName: {
          type: "string",
          description: "GitHub owner/repository or full https://github.com/owner/repo URL."
        },
        defaultBranch: {
          type: "string",
          description: "Optional branch name (defaults to main / auto-detected)."
        },
        visibility: {
          type: "string",
          enum: ["public", "private"],
          description: "Repository visibility (default public)."
        }
      },
      required: ["fullName"]
    }
  },
  {
    type: "function",
    name: "run_live_scan",
    description: "Run a real live security scan (GitHub + OSV.dev + secret/config checks) on a repository already connected in the workspace.",
    parameters: {
      type: "object",
      properties: {
        repositoryId: {
          type: "integer",
          description: "Numeric ID of the connected repository."
        },
        fullName: {
          type: "string",
          description: "Repository full name (owner/repo) if repositoryId is unknown."
        }
      }
    }
  },
  {
    type: "function",
    name: "list_findings",
    description: "Search and list security findings in the Risk Inbox with filters for severity, status, overdue only, repository, or keyword.",
    parameters: {
      type: "object",
      properties: {
        severity: { type: "string", enum: ["critical", "high", "medium", "low"] },
        status: { type: "string", enum: ["open", "in_progress", "fixed", "verified", "accepted_risk", "active", "resolved"] },
        overdueOnly: { type: "boolean" },
        unassignedOnly: { type: "boolean" },
        search: { type: "string", description: "Optional keyword search (title, CVE, package, repo)." },
        limit: { type: "integer", description: "Max findings to return (default 10, max 25)." }
      }
    }
  },
  {
    type: "function",
    name: "update_finding_status",
    description: "Update the workflow status of a security finding (open, in_progress, fixed, verified, resolved) with an optional timeline note. Note: accepted_risk requires approval/expiry on the finding page.",
    parameters: {
      type: "object",
      properties: {
        findingId: { type: "integer", description: "Numeric finding ID." },
        findingCode: { type: "string", description: "Finding code like FND-001 if findingId is unknown." },
        status: {
          type: "string",
          enum: ["open", "in_progress", "fixed", "verified", "resolved"]
        },
        note: { type: "string", description: "Optional reason or progress note." }
      },
      required: ["status"]
    }
  },
  {
    type: "function",
    name: "assign_finding_owner",
    description: "Assign a security finding to a team and/or workspace member email.",
    parameters: {
      type: "object",
      properties: {
        findingId: { type: "integer" },
        findingCode: { type: "string" },
        team: { type: "string", description: "Team name (e.g. Platform, Backend, Security)." },
        ownerEmail: { type: "string", description: "Email address of an existing workspace member." }
      }
    }
  },
  {
    type: "function",
    name: "create_risk_comment",
    description: "Post a comment to a security finding's activity timeline.",
    parameters: {
      type: "object",
      properties: {
        findingId: { type: "integer" },
        findingCode: { type: "string" },
        comment: { type: "string", description: "Plain-text comment to append." }
      },
      required: ["comment"]
    }
  },
  {
    type: "function",
    name: "generate_security_report",
    description: "Generate and save a workspace security report snapshot.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Report title." },
        reportType: {
          type: "string",
          enum: ["executive", "compliance", "technical"],
          description: "Report type (default executive)."
        },
        includeDemo: { type: "boolean", description: "Whether to include sample data (default false)." }
      }
    }
  },
  {
    type: "function",
    name: "clear_sample_data",
    description: "Remove placeholder sample repositories, findings, sample controls, sample tasks, and sample answer-library entries from the workspace.",
    parameters: { type: "object", properties: {} }
  },
  {
    type: "function",
    name: "list_compliance_status",
    description: "List SOC 2 / ISO 27001-style preparation controls and recurring operational tasks (access reviews, offboarding, backup tests).",
    parameters: { type: "object", properties: {} }
  }
];
async function findFindingRow(orgId, findingId, findingCode) {
  const numId = typeof findingId === "number" && Number.isInteger(findingId) && findingId > 0 ? findingId : null;
  if (numId) {
    const [row] = await db.select().from(securityFindings).where(and5(eq5(securityFindings.id, numId), eq5(securityFindings.orgId, orgId))).limit(1);
    return row ?? null;
  }
  const code = sanitizePlainText(findingCode, 40).toUpperCase();
  if (code) {
    const [row] = await db.select().from(securityFindings).where(and5(eq5(securityFindings.orgId, orgId), ilike3(securityFindings.findingCode, code))).limit(1);
    return row ?? null;
  }
  return null;
}
async function runCommonlyAgent(params) {
  const ai = getGeminiClient2();
  if (!ai) {
    throw new AiUnavailableError(
      "Commonly AI requires GEMINI_API_KEY to be configured on the server."
    );
  }
  const executedActions = [];
  const clientActions = [];
  const suggestedActions = [];
  const pushSuggested = (label, route, tab) => {
    if (!ALLOWED_ROUTES.has(route)) return;
    if (suggestedActions.some((s) => s.route === route && s.tab === tab)) return;
    suggestedActions.push({ label: label.slice(0, 44), route, ...tab ? { tab } : {} });
  };
  const recordAction = (tool, label, status, summary) => {
    executedActions.push({ tool, label, status, summary: redactSecrets(summary, 220) });
  };
  const executeTool = async (name, rawArgs) => {
    const args = rawArgs && typeof rawArgs === "object" ? rawArgs : {};
    try {
      switch (name) {
        case "navigate_to_page": {
          const route = sanitizePlainText(args.route, 80);
          const tab = sanitizePlainText(args.tab, 40) || void 0;
          const label = sanitizePlainText(args.label, 44) || `Open ${route}`;
          if (!ALLOWED_ROUTES.has(route)) {
            return { ok: false, error: `Unknown route "${route}".` };
          }
          clientActions.push({ type: "navigate", route, ...tab ? { tab } : {}, label });
          pushSuggested(label, route, tab);
          recordAction(name, `Opened ${route}${tab ? ` (${tab})` : ""}`, "ok", `Navigated to ${route}`);
          return { ok: true, navigatedTo: route, tab: tab ?? null };
        }
        case "set_theme": {
          const theme = args.theme === "dark" ? "dark" : "light";
          clientActions.push({ type: "set_theme", theme });
          recordAction(name, `Switched to ${theme} mode`, "ok", `Applied ${theme} theme`);
          return { ok: true, theme };
        }
        case "get_workspace_overview": {
          const scope = args.scope === "real" || args.scope === "demo" ? args.scope : "all";
          const overview = await getDashboardOverview(params.orgId, scope);
          recordAction(
            name,
            "Checked workspace overview",
            "ok",
            `${overview.counts.connectedRepos} repos \xB7 ${overview.counts.unresolvedCount} open risks`
          );
          return {
            ok: true,
            organisation: overview.organisation?.name || "Workspace",
            counts: overview.counts,
            healthScore: overview.health.score,
            recentScans: overview.recentScans.slice(0, 5).map((s) => ({
              repo: s.repoName,
              status: s.status,
              isDemo: s.isDemo,
              createdAt: s.createdAt
            }))
          };
        }
        case "list_repositories": {
          const repos = await listRepositoriesWithCounts(params.orgId);
          recordAction(name, `Listed ${repos.length} repositories`, "ok", "Fetched connected repositories");
          pushSuggested("Open Repositories", "/security/repositories");
          return {
            ok: true,
            repositories: repos.map((r) => ({
              id: r.id,
              fullName: r.fullName,
              visibility: r.visibility,
              defaultBranch: r.defaultBranch,
              environment: r.environment,
              isDemo: r.isDemo,
              lastScanAt: r.lastScanAt,
              openCounts: r.openCounts
            }))
          };
        }
        case "list_my_github_repos": {
          if (!params.githubToken && !params.githubUserId) {
            return {
              ok: false,
              error: 'No GitHub account linked in this session. Ask the user to sign in with GitHub or click "Load Private Repos" on the Repositories page.'
            };
          }
          const res = await listGitHubUserRepositories({
            githubToken: params.githubToken,
            githubUserId: params.githubUserId
          });
          recordAction(
            name,
            `Loaded ${res.repos.length} GitHub repos (@${res.login})`,
            "ok",
            res.includesPrivate ? "Includes public & private repos" : "Public repos only"
          );
          pushSuggested("Open Repositories", "/security/repositories");
          return {
            ok: true,
            login: res.login,
            includesPrivate: res.includesPrivate,
            repos: res.repos.slice(0, 25)
          };
        }
        case "connect_and_scan_github_repo": {
          if (!hasRole(params.role, "security_lead")) {
            const msg = `Your role (${params.role}) cannot connect new repositories. Ask an Admin or Security Lead.`;
            recordAction(name, "Permission denied", "error", msg);
            return { ok: false, error: msg };
          }
          const fullName = sanitizePlainText(args.fullName, 160).replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "");
          if (!isValidRepoFullName2(fullName)) {
            return { ok: false, error: "Provide a valid owner/repository name (e.g. expressjs/express)." };
          }
          const repoName = fullName.split("/")[1];
          const defaultBranch = sanitizePlainText(args.defaultBranch, 60) || "main";
          const visibility = args.visibility === "private" ? "private" : "public";
          const [repo] = await db.insert(repositories).values({
            orgId: params.orgId,
            name: repoName,
            fullName,
            defaultBranch,
            visibility,
            environment: "production",
            businessCriticality: "high",
            internetExposed: visibility === "public",
            isDemo: false,
            status: "active"
          }).onConflictDoUpdate({
            target: [repositories.orgId, repositories.fullName],
            set: {
              defaultBranch,
              visibility,
              status: "active",
              isDemo: false,
              updatedAt: /* @__PURE__ */ new Date()
            }
          }).returning();
          await logAuditEvent({
            orgId: params.orgId,
            actorUserId: params.userId,
            actorEmail: params.userEmail,
            action: "assistant.repo_connected",
            resourceType: "repository",
            resourceId: repo.id,
            details: { fullName, visibility }
          });
          const job = await triggerRealOrImportedScan({
            orgId: params.orgId,
            repositoryId: repo.id,
            userId: params.userId,
            userEmail: params.userEmail,
            trigger: "manual"
          });
          if (job.status === "failed") {
            recordAction(name, `Scan failed for ${fullName}`, "error", job.errorMessage || "Scan failed");
            return { ok: false, repositoryId: repo.id, fullName, error: job.errorMessage || "Live scan failed." };
          }
          let summaryObj = {};
          try {
            summaryObj = JSON.parse(job.summaryJson || "{}");
          } catch {
            summaryObj = {};
          }
          const stats = summaryObj.stats;
          recordAction(
            name,
            `Scanned ${fullName} live`,
            "ok",
            stats ? `${stats.packagesChecked ?? 0} packages \xB7 ${stats.filesScanned ?? 0} files \xB7 ${(stats.advisoriesFound ?? 0) + (stats.secretsFound ?? 0) + (stats.misconfigsFound ?? 0)} matches` : "Live scan completed"
          );
          pushSuggested("View Repositories", "/security/repositories");
          pushSuggested("Open Risk Inbox", "/security/findings");
          return {
            ok: true,
            repositoryId: repo.id,
            fullName,
            scanStatus: job.status,
            summary: summaryObj
          };
        }
        case "run_live_scan": {
          if (!hasRole(params.role, "engineer")) {
            const msg = `Your role (${params.role}) cannot trigger scans.`;
            recordAction(name, "Permission denied", "error", msg);
            return { ok: false, error: msg };
          }
          let repoId = typeof args.repositoryId === "number" && Number.isInteger(args.repositoryId) && args.repositoryId > 0 ? args.repositoryId : null;
          let targetRepoName = sanitizePlainText(args.fullName, 160);
          if (!repoId && targetRepoName) {
            const [found] = await db.select().from(repositories).where(and5(eq5(repositories.orgId, params.orgId), ilike3(repositories.fullName, targetRepoName))).limit(1);
            if (found) {
              repoId = found.id;
              targetRepoName = found.fullName;
            }
          }
          if (!repoId) {
            return { ok: false, error: "Repository not found in your workspace. Use connect_and_scan_github_repo for a new GitHub repo." };
          }
          const [repoRow] = await db.select().from(repositories).where(and5(eq5(repositories.id, repoId), eq5(repositories.orgId, params.orgId))).limit(1);
          if (!repoRow) return { ok: false, error: "Repository not found." };
          if (repoRow.isDemo) {
            return {
              ok: false,
              error: `"${repoRow.fullName}" is a fictional sample placeholder repo that does not exist on GitHub. Clear sample data or connect a real GitHub repo instead.`
            };
          }
          const job = await triggerRealOrImportedScan({
            orgId: params.orgId,
            repositoryId: repoRow.id,
            userId: params.userId,
            userEmail: params.userEmail,
            trigger: "manual"
          });
          if (job.status === "failed") {
            recordAction(name, `Scan failed for ${repoRow.fullName}`, "error", job.errorMessage || "Scan failed");
            return { ok: false, error: job.errorMessage || "Scan failed." };
          }
          let parsed = {};
          try {
            parsed = JSON.parse(job.summaryJson || "{}");
          } catch {
            parsed = {};
          }
          recordAction(name, `Scanned ${repoRow.fullName} live`, "ok", "Live scan completed");
          pushSuggested("View Scan History", "/security/scans");
          return { ok: true, fullName: repoRow.fullName, status: job.status, summary: parsed };
        }
        case "list_findings": {
          const limit = Math.min(25, Math.max(1, Number(args.limit) || 10));
          const list = await listFindingsFiltered(params.orgId, {
            severity: typeof args.severity === "string" ? args.severity : void 0,
            status: typeof args.status === "string" ? args.status : void 0,
            overdueOnly: args.overdueOnly === true,
            unassignedOnly: args.unassignedOnly === true,
            search: typeof args.search === "string" ? args.search : void 0,
            page: 1,
            pageSize: limit
          });
          recordAction(name, `Found ${list.total} matching risk(s)`, "ok", `Returned top ${list.items.length}`);
          pushSuggested("Open Risk Inbox", "/security/findings");
          return {
            ok: true,
            total: list.total,
            items: list.items.map((f) => ({
              id: f.id,
              findingCode: f.findingCode,
              title: f.title,
              severity: f.severity,
              status: f.status,
              repo: f.repoFullName,
              priorityScore: f.priorityScore,
              dueDate: f.dueDate,
              team: f.team || "Unassigned",
              isDemo: f.isDemo
            }))
          };
        }
        case "update_finding_status": {
          if (!hasRole(params.role, "engineer")) {
            const msg = `Your role (${params.role}) cannot update finding statuses.`;
            recordAction(name, "Permission denied", "error", msg);
            return { ok: false, error: msg };
          }
          const allowed = /* @__PURE__ */ new Set(["open", "in_progress", "fixed", "verified", "resolved"]);
          const nextStatus = sanitizePlainText(args.status, 30);
          if (!allowed.has(nextStatus)) {
            return { ok: false, error: "Unsupported status. Accepted risk requires approval on the finding detail page." };
          }
          const row = await findFindingRow(params.orgId, args.findingId, args.findingCode);
          if (!row) return { ok: false, error: "Finding not found in your workspace." };
          const now = /* @__PURE__ */ new Date();
          await db.update(securityFindings).set({
            status: nextStatus,
            ...nextStatus === "fixed" ? { fixedAt: now } : {},
            ...nextStatus === "verified" ? { verifiedAt: now, resolvedAt: now } : {},
            ...nextStatus === "resolved" ? { resolvedAt: now } : {},
            updatedAt: now
          }).where(and5(eq5(securityFindings.id, row.id), eq5(securityFindings.orgId, params.orgId)));
          const note = sanitizePlainText(args.note, 400);
          await db.insert(findingComments).values({
            orgId: params.orgId,
            findingId: row.id,
            authorUserId: params.userId,
            authorEmail: params.userEmail,
            body: note ? `Status updated to "${nextStatus}" via Commonly AI: ${note}` : `Status updated to "${nextStatus}" via Commonly AI.`
          });
          await logAuditEvent({
            orgId: params.orgId,
            actorUserId: params.userId,
            actorEmail: params.userEmail,
            action: "finding.status_updated_via_ai",
            resourceType: "security_finding",
            resourceId: row.id,
            details: { findingCode: row.findingCode, from: row.status, to: nextStatus }
          });
          recordAction(name, `${row.findingCode} \u2192 ${nextStatus}`, "ok", `Updated ${row.title.slice(0, 60)}`);
          pushSuggested("Open Risk Inbox", "/security/findings");
          return { ok: true, findingId: row.id, findingCode: row.findingCode, newStatus: nextStatus };
        }
        case "assign_finding_owner": {
          if (!hasRole(params.role, "security_lead")) {
            const msg = `Your role (${params.role}) cannot reassign findings.`;
            recordAction(name, "Permission denied", "error", msg);
            return { ok: false, error: msg };
          }
          const row = await findFindingRow(params.orgId, args.findingId, args.findingCode);
          if (!row) return { ok: false, error: "Finding not found in your workspace." };
          const team = sanitizePlainText(args.team, 60);
          const ownerEmail = sanitizePlainText(args.ownerEmail, 140).toLowerCase();
          let assigneeUserId = row.assigneeUserId;
          if (ownerEmail) {
            const [member] = await db.select({ id: users.id, email: users.email }).from(organisationMemberships).innerJoin(users, eq5(users.id, organisationMemberships.userId)).where(and5(eq5(organisationMemberships.orgId, params.orgId), ilike3(users.email, ownerEmail))).limit(1);
            if (!member) {
              return { ok: false, error: `No workspace member found with email "${ownerEmail}".` };
            }
            assigneeUserId = member.id;
            await db.insert(findingAssignments).values({
              orgId: params.orgId,
              findingId: row.id,
              assigneeUserId: member.id,
              assignedByUserId: params.userId,
              note: "Assigned via Commonly AI"
            });
          }
          await db.update(securityFindings).set({
            ...team ? { team } : {},
            assigneeUserId,
            updatedAt: /* @__PURE__ */ new Date()
          }).where(and5(eq5(securityFindings.id, row.id), eq5(securityFindings.orgId, params.orgId)));
          await logAuditEvent({
            orgId: params.orgId,
            actorUserId: params.userId,
            actorEmail: params.userEmail,
            action: "finding.assigned_via_ai",
            resourceType: "security_finding",
            resourceId: row.id,
            details: { findingCode: row.findingCode, team: team || row.team, ownerEmail: ownerEmail || void 0 }
          });
          recordAction(
            name,
            `Assigned ${row.findingCode}`,
            "ok",
            `${ownerEmail || "Owner unchanged"} \xB7 Team: ${team || row.team || "Unassigned"}`
          );
          return { ok: true, findingCode: row.findingCode, team: team || row.team, ownerEmail: ownerEmail || null };
        }
        case "create_risk_comment": {
          if (!hasRole(params.role, "engineer")) {
            const msg = `Your role (${params.role}) cannot add comments.`;
            recordAction(name, "Permission denied", "error", msg);
            return { ok: false, error: msg };
          }
          const row = await findFindingRow(params.orgId, args.findingId, args.findingCode);
          if (!row) return { ok: false, error: "Finding not found." };
          const body = redactSecrets(sanitizePlainText(args.comment, 800));
          if (!body) return { ok: false, error: "Comment text cannot be empty." };
          await db.insert(findingComments).values({
            orgId: params.orgId,
            findingId: row.id,
            authorUserId: params.userId,
            authorEmail: params.userEmail,
            body
          });
          recordAction(name, `Commented on ${row.findingCode}`, "ok", body.slice(0, 80));
          return { ok: true, findingCode: row.findingCode };
        }
        case "generate_security_report": {
          if (!hasRole(params.role, "engineer")) {
            const msg = `Your role (${params.role}) cannot generate reports.`;
            recordAction(name, "Permission denied", "error", msg);
            return { ok: false, error: msg };
          }
          const reportType = args.reportType === "compliance" || args.reportType === "technical" ? args.reportType : "executive";
          const title = sanitizePlainText(args.title, 120) || `${reportType.charAt(0).toUpperCase() + reportType.slice(1)} Security Report (${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)})`;
          const includeDemo = args.includeDemo === true;
          const report = await buildAndSaveReport({
            orgId: params.orgId,
            title,
            reportType,
            includeDemo,
            userId: params.userId,
            userEmail: params.userEmail
          });
          recordAction(name, "Generated security report", "ok", report.title);
          pushSuggested("View Reports", "/security/reports");
          return { ok: true, reportId: report.id, title: report.title, reportType };
        }
        case "clear_sample_data": {
          if (!hasRole(params.role, "security_lead")) {
            const msg = `Your role (${params.role}) cannot clear sample data. Ask an Admin or Security Lead.`;
            recordAction(name, "Permission denied", "error", msg);
            return { ok: false, error: msg };
          }
          const orgId = params.orgId;
          await db.delete(securityFindings).where(and5(eq5(securityFindings.orgId, orgId), eq5(securityFindings.isDemo, true)));
          await db.delete(scanJobs).where(and5(eq5(scanJobs.orgId, orgId), eq5(scanJobs.isDemo, true)));
          await db.delete(repositories).where(and5(eq5(repositories.orgId, orgId), eq5(repositories.isDemo, true)));
          await db.delete(githubInstallations).where(and5(eq5(githubInstallations.orgId, orgId), eq5(githubInstallations.isDemo, true)));
          await db.delete(answerLibraryEntries).where(and5(eq5(answerLibraryEntries.orgId, orgId), eq5(answerLibraryEntries.isSample, true)));
          await db.delete(questionnaires).where(and5(eq5(questionnaires.orgId, orgId), eq5(questionnaires.isSample, true)));
          await db.delete(complianceControls).where(and5(eq5(complianceControls.orgId, orgId), eq5(complianceControls.isSample, true)));
          await db.delete(recurringTasks).where(and5(eq5(recurringTasks.orgId, orgId), eq5(recurringTasks.isSample, true)));
          await logAuditEvent({
            orgId,
            actorUserId: params.userId,
            actorEmail: params.userEmail,
            action: "sample_data.cleared_via_ai",
            resourceType: "organisation",
            resourceId: orgId
          });
          recordAction(name, "Cleared sample data", "ok", "Removed placeholder sample repos and findings");
          return { ok: true, cleared: true };
        }
        case "list_compliance_status": {
          const [controls, tasks] = await Promise.all([
            db.select().from(complianceControls).where(eq5(complianceControls.orgId, params.orgId)).orderBy(desc3(complianceControls.updatedAt)).limit(20),
            db.select().from(recurringTasks).where(eq5(recurringTasks.orgId, params.orgId)).orderBy(desc3(recurringTasks.updatedAt)).limit(20)
          ]);
          recordAction(name, "Checked compliance prep", "ok", `${controls.length} controls \xB7 ${tasks.length} recurring tasks`);
          pushSuggested("Open Compliance", "/security/compliance");
          return {
            ok: true,
            note: "Controls help prepare for SOC 2 / ISO 27001 readiness and do not represent certification.",
            controls: controls.map((c) => ({
              code: c.controlCode,
              framework: c.framework,
              title: c.title,
              status: c.status,
              nextReviewDate: c.nextReviewDate
            })),
            recurringTasks: tasks.map((t) => ({
              title: t.title,
              type: t.taskType,
              status: t.status,
              dueDate: t.dueDate
            }))
          };
        }
        default:
          return { ok: false, error: `Unknown tool: ${name}` };
      }
    } catch (err) {
      const msg = redactSecrets(err instanceof Error ? err.message : "Tool execution error", 260);
      recordAction(name, `${name} failed`, "error", msg);
      return { ok: false, error: msg };
    }
  };
  const systemInstruction = `You are Commonly AI, the action-taking built-in agent inside COMMONLY (commonly.site).
You CAN directly perform real actions on the website using the provided tools\u2014do NOT tell the user to go click things manually when you can execute the tool yourself!

Signed-in user context:
- Role: ${params.role}
- Current route: ${params.currentRoute}
- GitHub account linked via sign-in: ${params.githubUserId ? "Yes (public repos ready)" : "No"}
- GitHub private-repo session token active: ${params.githubToken ? "Yes" : "No"}

Rules:
1. Execute actions directly with tools whenever the user asks (e.g. "open repositories", "switch to dark mode", "scan expressjs/express", "show my GitHub repos", "clear sample data", "list critical overdue findings", "mark FND-001 fixed", "generate an executive report", "check compliance tasks").
2. After running tools, summarize plainly and honestly what you actually did, with exact numbers/results from tool outputs. Never invent findings, CVEs, or repo names.
3. For destructive or sensitive actions not exposed as tools (like deleting the entire workspace/account or accepting risk without approver & expiry), politely explain the user must confirm manually on the relevant page.
4. Keep replies clear, concise, warm, and free of markdown asterisks/clutter.
5. Never ask users to paste passwords, API keys, or secrets into chat.
6. If a user pastes a suspicious SMS or WhatsApp message or asks whether a message is a scam or fraud, tell them ScamCheck ("/scam-check") checks it privately on their device in the browser (do not claim text typed into this assistant is never sent to the server), and offer to navigate to "/scam-check".`;
  const FAST_NAV_TARGETS = [
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(risk inbox|findings|security findings)$/], route: "/security/findings", label: "Risk Inbox" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(repos|repositories|my repos)$/], route: "/security/repositories", label: "Repositories" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(security\s+)?dashboard$/], route: "/security", label: "Security Dashboard" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(scan history|scans)$/], route: "/security/scans", label: "Scan History" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(security\s+)?reports$/], route: "/security/reports", label: "Reports" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(compliance|compliance prep|soc ?2)$/], route: "/security/compliance", label: "Compliance Prep" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(documents?|docs?|documents hub)$/], route: "/security/documents", label: "Documents Hub" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(weekly\s+)?digest$/], route: "/security/digest", label: "Weekly Digest" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(audit|audit log|audit & data)$/], route: "/security/audit", label: "Audit & Data" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(team|members)$/], route: "/security/team", label: "Team" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(integrations?|github integration)$/], route: "/security/integrations", label: "Integrations" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(org\s+|workspace\s+)?settings$/], route: "/security/settings", label: "Settings" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?trust\s*center$/], route: "/trust", label: "Trust Center" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(day\s*1\s*)?poster$/], route: "/poster", label: "Day 1 Poster" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(founder\s+)?letter$/], route: "/letter", label: "Founder Letter" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?workspace$/], route: "/workspace", label: "Document Workspace" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?forms?$/], route: "/forms", label: "Forms" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?calculators?$/], route: "/calculators", label: "Calculators" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?tools?$/], route: "/tools", label: "PDF & Image Tools" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?scam\s*check$/], route: "/scam-check", label: "ScamCheck" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?(intro|intro video)$/], route: "/intro", label: "Intro Video" },
    { patterns: [/^(open|go to|show|take me to)\s+(the\s+)?home(\s+page)?$/], route: "/", label: "Home" }
  ];
  function tryFastUiCommand(text2) {
    const norm = text2.trim().toLowerCase().replace(/[.!?]+$/g, "").replace(/\s+/g, " ");
    if (!norm || norm.includes(" and ") || norm.includes(",")) return null;
    if (/^(switch|change|turn|set)\s+(to\s+|on\s+|the\s+theme\s+to\s+)?dark(\s+mode|\s+theme)?$|^dark mode$/.test(norm)) {
      return {
        reply: "Switched to dark mode.",
        executedActions: [{ tool: "set_theme", label: "Switch theme", status: "ok", summary: "Switched to dark mode" }],
        clientActions: [{ type: "set_theme", theme: "dark" }],
        suggestedActions: [],
        model: "instant-action"
      };
    }
    if (/^(switch|change|turn|set)\s+(to\s+|on\s+|the\s+theme\s+to\s+)?light(\s+mode|\s+theme)?$|^light mode$/.test(norm)) {
      return {
        reply: "Switched to light mode.",
        executedActions: [{ tool: "set_theme", label: "Switch theme", status: "ok", summary: "Switched to light mode" }],
        clientActions: [{ type: "set_theme", theme: "light" }],
        suggestedActions: [],
        model: "instant-action"
      };
    }
    for (const target of FAST_NAV_TARGETS) {
      if (target.patterns.some((re) => re.test(norm))) {
        return {
          reply: `Opened ${target.label}.`,
          executedActions: [{ tool: "navigate_to_page", label: "Open page", status: "ok", summary: target.label }],
          clientActions: [{ type: "navigate", route: target.route, ...target.tab ? { tab: target.tab } : {}, label: target.label }],
          suggestedActions: [{ label: `Open ${target.label}`, route: target.route, ...target.tab ? { tab: target.tab } : {} }],
          model: "instant-action"
        };
      }
    }
    return null;
  }
  const lastUserText = params.messages[params.messages.length - 1]?.text || "";
  const fastResult = tryFastUiCommand(lastUserText);
  if (fastResult) {
    return fastResult;
  }
  const latestMessages = params.messages.slice(-6).map((m) => ({
    role: m.role,
    text: redactSecrets(sanitizePlainText(m.text, 600))
  }));
  const runningInput = latestMessages.length === 1 ? latestMessages[0].text : latestMessages.map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`).join("\n");
  let usedModel = "gemini-3.5-flash-lite";
  let finalReply = "";
  const callModel = async (input, modelName) => {
    return withTimeout2(
      ai.interactions.create({
        model: modelName,
        input,
        system_instruction: systemInstruction,
        tools: AGENT_TOOLS,
        generation_config: { thinking_level: "minimal" },
        store: false
      }),
      modelName === "gemini-3.5-flash-lite" ? 12e3 : 2e4
    );
  };
  const UI_ONLY_TOOLS = /* @__PURE__ */ new Set(["navigate_to_page", "set_theme"]);
  try {
    let historySteps = [];
    const seedUserStep = {
      type: "user_input",
      content: [
        {
          type: "text",
          text: runningInput
        }
      ]
    };
    for (let round = 0; round < 3; round++) {
      let interaction;
      const turnInput = round === 0 ? runningInput : [seedUserStep, ...historySteps];
      try {
        interaction = await callModel(turnInput, usedModel);
      } catch (primaryErr) {
        if (round === 0 && usedModel === "gemini-3.5-flash-lite") {
          console.warn(
            "Commonly AI agent primary model failed, retrying with fallback:",
            primaryErr instanceof Error ? primaryErr.message : primaryErr
          );
          usedModel = "gemini-helium";
          interaction = await callModel(turnInput, usedModel);
        } else if (round > 0 && executedActions.length > 0) {
          console.warn(
            "Commonly AI agent summary round timed out after tool execution:",
            primaryErr instanceof Error ? primaryErr.message : primaryErr
          );
          break;
        } else {
          throw primaryErr;
        }
      }
      const steps = interaction.steps ?? [];
      const functionCalls = steps.filter(
        (s) => s.type === "function_call" && typeof s.name === "string" && typeof s.id === "string"
      );
      if (functionCalls.length === 0) {
        finalReply = (interaction.output_text || "").trim();
        break;
      }
      const resultSteps = await Promise.all(
        functionCalls.map(async (call) => {
          const out = await executeTool(call.name, call.arguments);
          return {
            type: "function_result",
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(out)
          };
        })
      );
      if (functionCalls.every((c) => UI_ONLY_TOOLS.has(c.name))) {
        finalReply = executedActions.map((a) => `${a.label}: ${a.summary}.`).join(" ");
        break;
      }
      historySteps = [...historySteps, ...steps, ...resultSteps];
    }
    if (!finalReply) {
      finalReply = executedActions.length > 0 ? executedActions.map((a) => `${a.status === "ok" ? "Done" : "Issue"}: ${a.label} \u2014 ${a.summary}`).join("\n") : "Done \u2014 let me know what you would like to do next.";
    }
    return {
      reply: redactSecrets(sanitizePlainText(finalReply, 2800)),
      executedActions,
      clientActions,
      suggestedActions: suggestedActions.slice(0, 3),
      model: usedModel
    };
  } catch (err) {
    throw new AiUnavailableError(
      `Commonly AI could not complete that request: ${err instanceof Error ? err.message : "Unknown error"}`
    );
  }
}

// src/services/security/ownerSuggestion.ts
function parseCodeowners(content) {
  const rules = [];
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const pattern = parts[0];
    const owners = parts.slice(1).filter((o) => o.startsWith("@") || o.includes("@"));
    if (owners.length > 0) {
      rules.push({ pattern, owners });
    }
  }
  return rules;
}
function globPatternToRegex(pattern) {
  let clean = pattern.trim().replace(/\\/g, "/");
  const anchored = clean.startsWith("/");
  if (anchored) clean = clean.slice(1);
  if (clean.endsWith("/")) clean = `${clean}**`;
  const escaped = clean.replace(/[.+^${}()|[\]]/g, "\\$&").replace(/\*\*/g, "__DOUBLE_STAR__").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/__DOUBLE_STAR__/g, ".*");
  if (anchored) {
    return new RegExp(`^${escaped}(?:/.*)?$`, "i");
  }
  return new RegExp(`(?:^|/)${escaped}(?:/.*)?$`, "i");
}
function matchCodeowners(filePath, rules) {
  const normalized = filePath.trim().replace(/^\.\/+/, "").replace(/^\/+/, "");
  if (!normalized) return null;
  let matched = null;
  for (const rule of rules) {
    if (rule.pattern === "*" || globPatternToRegex(rule.pattern).test(normalized)) {
      matched = rule;
    }
  }
  return matched;
}
function normalizeToken(value) {
  return (value ?? "").trim().toLowerCase().replace(/^@/, "");
}
function matchMember(token, members) {
  const clean = normalizeToken(token);
  if (!clean || clean.includes("/")) return null;
  const byEmail = members.find((m) => m.email.toLowerCase() === clean);
  if (byEmail) return byEmail;
  const byUsername = members.find(
    (m) => m.username && m.username.toLowerCase() === clean
  );
  if (byUsername) return byUsername;
  const byLocal = members.find((m) => m.email.toLowerCase().split("@")[0] === clean);
  if (byLocal) return byLocal;
  const byName = members.find(
    (m) => m.displayName.trim().toLowerCase() === clean
  );
  return byName ?? null;
}
function suggestOwnerFromSignals(params) {
  const { filePath, codeownersContent, recentCommits = [], workspaceMembers } = params;
  if (workspaceMembers.length === 0) {
    return {
      suggestedMember: null,
      source: "none",
      reason: "No active workspace members are available to suggest."
    };
  }
  if (codeownersContent && codeownersContent.trim()) {
    const rules = parseCodeowners(codeownersContent);
    const matchedRule = matchCodeowners(filePath, rules);
    if (matchedRule) {
      for (const ownerToken of matchedRule.owners) {
        const member = matchMember(ownerToken, workspaceMembers);
        if (member) {
          return {
            suggestedMember: member,
            source: "codeowners",
            matchedRule: matchedRule.pattern,
            reason: `Matched CODEOWNERS rule "${matchedRule.pattern}" (${ownerToken}).`
          };
        }
      }
    }
  }
  const hitCounts = /* @__PURE__ */ new Map();
  for (const commit of recentCommits) {
    const candidates = [commit.email, commit.login, commit.name].filter(
      (v) => Boolean(v && v.trim())
    );
    let matched = null;
    for (const c of candidates) {
      matched = matchMember(c, workspaceMembers);
      if (matched) break;
    }
    if (!matched) continue;
    const prev = hitCounts.get(matched.userId);
    const nextCount = (prev?.count ?? 0) + 1;
    const nextDate = commit.date && (!prev?.lastDate || commit.date > prev.lastDate) ? commit.date : prev?.lastDate ?? "";
    hitCounts.set(matched.userId, { member: matched, count: nextCount, lastDate: nextDate });
  }
  if (hitCounts.size > 0) {
    const top = [...hitCounts.values()].sort(
      (a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate)
    )[0];
    return {
      suggestedMember: top.member,
      source: "git_history",
      reason: `Most frequent recent contributor to ${filePath} (${top.count} recent commit${top.count === 1 ? "" : "s"}).`
    };
  }
  return {
    suggestedMember: null,
    source: "none",
    reason: "No matching workspace member found in CODEOWNERS or recent commit history. Left unassigned."
  };
}
async function fetchOwnerSuggestionFromGitHub(params) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "Commonly"
  };
  if (params.installationToken) {
    headers.Authorization = `Bearer ${params.installationToken}`;
  }
  const branch = params.branch.trim() || "main";
  const cleanFilePath = params.filePath.trim().replace(/^\.\/+/, "").replace(/^\/+/, "");
  let codeownersContent = null;
  for (const path3 of [".github/CODEOWNERS", "CODEOWNERS", "docs/CODEOWNERS"]) {
    try {
      const r = await fetch(
        `https://api.github.com/repos/${params.repoFullName}/contents/${encodeURIComponent(path3).replace(/%2F/g, "/")}?ref=${encodeURIComponent(branch)}`,
        { headers, signal: AbortSignal.timeout(6e3) }
      );
      if (r.ok) {
        const j = await r.json();
        if (j.content && j.encoding === "base64") {
          codeownersContent = Buffer.from(j.content, "base64").toString("utf8");
          break;
        }
      }
    } catch {
    }
  }
  if (codeownersContent) {
    const quick = suggestOwnerFromSignals({
      filePath: cleanFilePath,
      codeownersContent,
      recentCommits: [],
      workspaceMembers: params.workspaceMembers
    });
    if (quick.suggestedMember) return quick;
  }
  const recentCommits = [];
  if (cleanFilePath) {
    try {
      const r = await fetch(
        `https://api.github.com/repos/${params.repoFullName}/commits?path=${encodeURIComponent(cleanFilePath)}&sha=${encodeURIComponent(branch)}&per_page=15`,
        { headers, signal: AbortSignal.timeout(7e3) }
      );
      if (r.ok) {
        const list = await r.json();
        for (const item of Array.isArray(list) ? list : []) {
          recentCommits.push({
            login: item.author?.login ?? null,
            email: item.commit?.author?.email ?? null,
            name: item.commit?.author?.name ?? null,
            date: item.commit?.author?.date ?? null
          });
        }
      }
    } catch {
    }
  }
  return suggestOwnerFromSignals({
    filePath: cleanFilePath,
    codeownersContent,
    recentCommits,
    workspaceMembers: params.workspaceMembers
  });
}

// src/services/security/scanQueue.ts
import { timingSafeEqual as timingSafeEqual2 } from "node:crypto";
import { and as and6, eq as eq6, inArray as inArray2, lt, sql as sql4 } from "drizzle-orm";
function verifyWorkerSecretHeader(providedHeader, expectedOverride) {
  const expected = (expectedOverride ?? process.env.SCAN_WORKER_SECRET ?? "").trim();
  if (!expected || expected.length < 16 || !providedHeader) {
    return false;
  }
  const cleaned = providedHeader.startsWith("Bearer ") ? providedHeader.slice("Bearer ".length).trim() : providedHeader.trim();
  if (!cleaned) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(cleaned, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual2(a, b);
}
async function enqueueWebhookPushScan(params) {
  const cleanBranch = params.branch.trim() || "main";
  const [existing] = await db.select({ id: scanJobs.id }).from(scanJobs).where(
    and6(
      eq6(scanJobs.orgId, params.orgId),
      eq6(scanJobs.repositoryId, params.repositoryId),
      eq6(scanJobs.branch, cleanBranch),
      eq6(scanJobs.trigger, "webhook"),
      eq6(scanJobs.isDemo, false),
      inArray2(scanJobs.status, ["queued", "running"])
    )
  ).limit(1);
  if (existing) {
    return { jobId: existing.id, deduplicated: true };
  }
  const [inserted] = await db.insert(scanJobs).values({
    orgId: params.orgId,
    repositoryId: params.repositoryId,
    scanner: "combined",
    status: "queued",
    trigger: "webhook",
    branch: cleanBranch,
    isComplete: false,
    isDemo: false,
    createdByUserId: null,
    summaryJson: JSON.stringify({
      queuedByDeliveryId: params.deliveryId,
      queuedAt: (/* @__PURE__ */ new Date()).toISOString()
    })
  }).returning({ id: scanJobs.id });
  return { jobId: inserted.id, deduplicated: false };
}
async function reclaimStaleRunningWebhookJobs(maxAgeMinutes = 15) {
  const cutoff = new Date(Date.now() - maxAgeMinutes * 6e4);
  const rows = await db.update(scanJobs).set({
    status: "failed",
    completedAt: /* @__PURE__ */ new Date(),
    errorMessage: `Scan exceeded ${maxAgeMinutes}m worker deadline and was marked failed. No findings were closed.`
  }).where(
    and6(
      eq6(scanJobs.status, "running"),
      eq6(scanJobs.trigger, "webhook"),
      eq6(scanJobs.isDemo, false),
      lt(scanJobs.startedAt, cutoff)
    )
  ).returning({ id: scanJobs.id });
  return rows.length;
}
async function claimNextQueuedScanJob(targetJobId) {
  const whereClause = targetJobId && Number.isInteger(targetJobId) && targetJobId > 0 ? sql4`id = ${targetJobId} AND status = 'queued' AND is_demo = false` : sql4`status = 'queued' AND is_demo = false`;
  const result = await db.execute(sql4`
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
  const row = result.rows?.[0] ?? null;
  return row;
}
async function processQueuedScanBatch(options) {
  const maxJobs = Math.min(10, Math.max(1, Math.floor(options?.maxJobs ?? 3)));
  const reclaimed = await reclaimStaleRunningWebhookJobs(15);
  let claimed = 0;
  let completed = 0;
  let failed = 0;
  const jobIds = [];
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
        userEmail: job.trigger === "webhook" ? "github-webhook-worker" : "scan-worker",
        trigger: job.trigger === "webhook" ? "webhook" : "manual",
        existingJobId: job.id
      });
      if (outcome.status === "failed") {
        failed += 1;
      } else {
        completed += 1;
      }
    } catch (err) {
      failed += 1;
      const msg = err instanceof Error ? err.message.slice(0, 400) : "Worker failed to run scan.";
      await db.update(scanJobs).set({
        status: "failed",
        completedAt: /* @__PURE__ */ new Date(),
        errorMessage: msg
      }).where(and6(eq6(scanJobs.id, job.id), eq6(scanJobs.orgId, job.org_id)));
    }
  }
  return { reclaimed, claimed, completed, failed, jobIds };
}

// src/routes/securityRoutes.ts
function parseIntId2(raw) {
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
  if (typeof raw === "string" && /^\d+$/.test(raw)) return Number(raw);
  return null;
}
function getRepositoriesRedirectBase() {
  const configured = (process.env.FRONTEND_URL || process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (configured && /^https?:\/\//i.test(configured)) {
    return `${configured}/security/repositories`;
  }
  return "/security/repositories";
}
function createGitHubWebhookRouter() {
  const router = Router();
  router.get("/callback", async (req, res) => {
    const redirectBase = getRepositoriesRedirectBase();
    const redirectWith = (status, extra) => {
      const qs = new URLSearchParams({ github: status, ...extra ?? {} });
      res.redirect(302, `${redirectBase}?${qs.toString()}`);
    };
    const rawState = typeof req.query.state === "string" ? req.query.state.trim() : "";
    const code = typeof req.query.code === "string" ? req.query.code.trim() : "";
    const requestedInstallId = typeof req.query.installation_id === "string" ? req.query.installation_id.trim() : "";
    if (!rawState || !code) {
      redirectWith("verify_required");
      return;
    }
    const parsedState = verifySignedOAuthStateToken(rawState);
    if (!parsedState) {
      redirectWith("verify_required");
      return;
    }
    try {
      const [consumed] = await db.update(githubOauthStates).set({ usedAt: /* @__PURE__ */ new Date() }).where(
        and7(
          eq7(githubOauthStates.nonce, parsedState.nonce),
          eq7(githubOauthStates.userId, parsedState.userId),
          eq7(githubOauthStates.orgId, parsedState.orgId),
          isNull(githubOauthStates.usedAt),
          gt(githubOauthStates.expiresAt, /* @__PURE__ */ new Date())
        )
      ).returning();
      if (!consumed) {
        redirectWith("verify_required");
        return;
      }
      const [membership] = await db.select({ role: organisationMemberships.role, status: organisationMemberships.status }).from(organisationMemberships).where(
        and7(
          eq7(organisationMemberships.orgId, parsedState.orgId),
          eq7(organisationMemberships.userId, parsedState.userId),
          eq7(organisationMemberships.status, "active")
        )
      ).limit(1);
      const callerRole = normalizeWorkspaceRole(membership?.role);
      if (!membership || callerRole !== "admin") {
        redirectWith("forbidden");
        return;
      }
      const userToken = await exchangeGitHubAppCodeForUserToken(code);
      const accessible = await listUserAccessibleInstallations(userToken);
      const targetInstallId = requestedInstallId && /^\d+$/.test(requestedInstallId) ? requestedInstallId : accessible.length === 1 ? accessible[0].id : "";
      if (!targetInstallId) {
        redirectWith("verify_required");
        return;
      }
      const [existingOwner] = await db.select({ id: githubInstallations.id, orgId: githubInstallations.orgId }).from(githubInstallations).where(
        and7(
          eq7(githubInstallations.installationId, targetInstallId),
          eq7(githubInstallations.isDemo, false)
        )
      ).limit(1);
      const claim = evaluateInstallationClaim({
        callerRole,
        installationId: targetInstallId,
        accessibleInstallationIds: accessible.map((a) => a.id),
        existingOwnerOrgId: existingOwner?.orgId ?? null,
        callerOrgId: parsedState.orgId
      });
      if (!claim.allowed) {
        redirectWith(
          existingOwner && existingOwner.orgId !== parsedState.orgId ? "already_claimed" : "verify_required"
        );
        return;
      }
      const instMeta = accessible.find((a) => a.id === targetInstallId);
      const allowedRepos = await listUserInstallationRepositories(userToken, targetInstallId);
      const [savedInst] = await db.insert(githubInstallations).values({
        orgId: parsedState.orgId,
        installationId: targetInstallId,
        accountLogin: instMeta.accountLogin,
        accountType: instMeta.accountType,
        permissionsJson: JSON.stringify(instMeta.permissions || { contents: "read", metadata: "read" }),
        status: "connected",
        isDemo: false,
        connectedByUserId: parsedState.userId
      }).onConflictDoUpdate({
        target: githubInstallations.installationId,
        targetWhere: sql5`${githubInstallations.isDemo} = false`,
        set: {
          accountLogin: instMeta.accountLogin,
          accountType: instMeta.accountType,
          permissionsJson: JSON.stringify(instMeta.permissions || { contents: "read", metadata: "read" }),
          status: "connected",
          updatedAt: /* @__PURE__ */ new Date()
        },
        setWhere: eq7(githubInstallations.orgId, parsedState.orgId)
      }).returning();
      if (!savedInst || savedInst.orgId !== parsedState.orgId) {
        redirectWith("already_claimed");
        return;
      }
      for (const r of allowedRepos) {
        await db.insert(repositories).values({
          orgId: parsedState.orgId,
          installationId: savedInst.id,
          name: r.name,
          fullName: r.fullName,
          defaultBranch: r.defaultBranch,
          visibility: r.visibility,
          environment: "production",
          internetExposed: r.visibility === "public",
          businessCriticality: "high",
          isDemo: false,
          status: "active"
        }).onConflictDoUpdate({
          target: [repositories.orgId, repositories.fullName],
          set: {
            installationId: savedInst.id,
            defaultBranch: r.defaultBranch,
            visibility: r.visibility,
            status: "active",
            isDemo: false,
            updatedAt: /* @__PURE__ */ new Date()
          }
        });
      }
      await logAuditEvent({
        orgId: parsedState.orgId,
        actorUserId: parsedState.userId,
        actorEmail: "github-app-oauth",
        action: "github.installation_connected",
        resourceType: "github_installation",
        resourceId: savedInst.id,
        details: {
          installationId: targetInstallId,
          accountLogin: instMeta.accountLogin,
          repoCount: allowedRepos.length
        }
      });
      redirectWith("connected", { count: String(allowedRepos.length) });
    } catch {
      redirectWith("error");
    }
  });
  router.post(
    "/webhook",
    express.raw({ type: "application/json", limit: "512kb" }),
    async (req, res) => {
      const sig = req.header("x-hub-signature-256");
      if (!Buffer.isBuffer(req.body)) {
        res.status(400).json({ error: "Raw JSON webhook body is required for signature verification." });
        return;
      }
      const rawBody = req.body;
      if (!verifyGitHubWebhookSignature(rawBody, sig)) {
        res.status(401).json({ error: "Invalid or missing GitHub webhook signature." });
        return;
      }
      const deliveryId = sanitizePlainText(req.header("x-github-delivery"), 100);
      if (!deliveryId) {
        res.status(400).json({ error: "Missing X-GitHub-Delivery header." });
        return;
      }
      const event = sanitizePlainText(req.header("x-github-event"), 60);
      const [existingDelivery] = await db.select({ deliveryId: webhookDeliveries.deliveryId }).from(webhookDeliveries).where(eq7(webhookDeliveries.deliveryId, deliveryId)).limit(1);
      if (existingDelivery) {
        res.json({ received: true, duplicate: true, event });
        return;
      }
      let payload = {};
      try {
        payload = JSON.parse(rawBody.toString("utf8"));
      } catch {
        res.status(400).json({ error: "Invalid webhook JSON body." });
        return;
      }
      if (event === "pull_request") {
        await db.insert(webhookDeliveries).values({ deliveryId, event }).onConflictDoNothing({ target: webhookDeliveries.deliveryId });
        res.json({ received: true, ignored: true, event });
        return;
      }
      try {
        const action = typeof payload.action === "string" ? payload.action : "";
        const installationObj = payload.installation;
        const installationId = installationObj?.id ? String(installationObj.id) : null;
        const repoObj = payload.repository;
        const repoFullName = repoObj?.full_name ? sanitizePlainText(repoObj.full_name, 200) : null;
        let queuedCount = 0;
        let deduplicatedCount = 0;
        if (installationId) {
          const matchedInstallations = await db.select().from(githubInstallations).where(
            and7(
              eq7(githubInstallations.installationId, installationId),
              eq7(githubInstallations.isDemo, false)
            )
          );
          for (const inst of matchedInstallations) {
            await db.update(githubInstallations).set({ webhookVerifiedAt: /* @__PURE__ */ new Date(), updatedAt: /* @__PURE__ */ new Date() }).where(eq7(githubInstallations.id, inst.id));
            if (event === "installation" && (action === "deleted" || action === "suspend")) {
              const nextStatus = action === "deleted" ? "disconnected" : "suspended";
              await db.update(githubInstallations).set({ status: nextStatus, updatedAt: /* @__PURE__ */ new Date() }).where(and7(eq7(githubInstallations.id, inst.id), eq7(githubInstallations.orgId, inst.orgId)));
              if (action === "deleted") {
                await db.update(repositories).set({ status: "disconnected", updatedAt: /* @__PURE__ */ new Date() }).where(and7(eq7(repositories.installationId, inst.id), eq7(repositories.orgId, inst.orgId)));
              }
            } else if (event === "installation" && action === "unsuspend") {
              await db.update(githubInstallations).set({ status: "connected", updatedAt: /* @__PURE__ */ new Date() }).where(and7(eq7(githubInstallations.id, inst.id), eq7(githubInstallations.orgId, inst.orgId)));
            } else if (event === "installation_repositories") {
              const removed = Array.isArray(payload.repositories_removed) ? payload.repositories_removed : [];
              for (const r of removed) {
                const fn = sanitizePlainText(r.full_name, 200);
                if (!fn) continue;
                await db.update(repositories).set({ status: "disconnected", updatedAt: /* @__PURE__ */ new Date() }).where(
                  and7(
                    eq7(repositories.orgId, inst.orgId),
                    eq7(repositories.installationId, inst.id),
                    eq7(repositories.fullName, fn)
                  )
                );
              }
              const added = Array.isArray(payload.repositories_added) ? payload.repositories_added : [];
              for (const r of added) {
                const fn = sanitizePlainText(r.full_name, 200);
                const nm = sanitizePlainText(r.name || fn.split("/")[1], 100);
                if (!fn || !nm) continue;
                await db.insert(repositories).values({
                  orgId: inst.orgId,
                  installationId: inst.id,
                  name: nm,
                  fullName: fn,
                  defaultBranch: "main",
                  visibility: r.private ? "private" : "public",
                  environment: "production",
                  internetExposed: !r.private,
                  businessCriticality: "high",
                  isDemo: false,
                  status: "active"
                }).onConflictDoUpdate({
                  target: [repositories.orgId, repositories.fullName],
                  set: {
                    installationId: inst.id,
                    status: "active",
                    isDemo: false,
                    updatedAt: /* @__PURE__ */ new Date()
                  }
                });
              }
            } else if (event === "push" && repoFullName) {
              const [repo] = await db.select().from(repositories).where(
                and7(
                  eq7(repositories.orgId, inst.orgId),
                  eq7(repositories.fullName, repoFullName),
                  eq7(repositories.status, "active")
                )
              ).limit(1);
              if (repo) {
                const ref = typeof payload.ref === "string" ? payload.ref : "";
                const defaultBranch = repoObj?.default_branch || repo.defaultBranch;
                if (isDefaultBranchPush(ref, defaultBranch)) {
                  const quota = await defaultFairUseLimiter.consumeScanQuota({
                    userId: 0,
                    orgId: inst.orgId,
                    repositoryId: repo.id,
                    isDemo: false
                  });
                  if (quota.allowed) {
                    const enqueued = await enqueueWebhookPushScan({
                      orgId: inst.orgId,
                      repositoryId: repo.id,
                      branch: defaultBranch,
                      deliveryId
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
              actorEmail: "github-webhook",
              action: `webhook.${event || "event"}${action ? `.${action}` : ""}`,
              resourceType: "github_installation",
              resourceId: inst.id,
              details: { repoFullName, deliveryId, verified: true, queuedCount, deduplicatedCount }
            });
          }
        }
        await db.insert(webhookDeliveries).values({ deliveryId, event }).onConflictDoNothing({ target: webhookDeliveries.deliveryId });
        res.status(queuedCount > 0 ? 202 : 200).json({
          received: true,
          event,
          deliveryId,
          ...event === "push" ? { queued: queuedCount, deduplicated: deduplicatedCount } : {}
        });
      } catch {
        res.status(500).json({ error: "Webhook processing failed; GitHub may retry delivery." });
      }
    }
  );
  return router;
}
function createInternalWorkerRouter() {
  const router = Router();
  router.use(express.json({ limit: "16kb" }));
  router.post("/scans/process-queue", async (req, res) => {
    const expected = (process.env.SCAN_WORKER_SECRET ?? "").trim();
    if (!expected || expected.length < 16) {
      res.status(503).json({
        error: "SCAN_WORKER_SECRET is not configured (must be at least 16 characters)."
      });
      return;
    }
    const header = req.header("x-worker-secret") || req.header("authorization");
    if (!verifyWorkerSecretHeader(header)) {
      res.status(401).json({ error: "Invalid or missing worker secret." });
      return;
    }
    const rawMax = Number.parseInt(String(req.body?.maxJobs ?? "3"), 10);
    const maxJobs = Number.isFinite(rawMax) ? Math.min(10, Math.max(1, rawMax)) : 3;
    const rawTarget = Number.parseInt(String(req.body?.scanJobId ?? ""), 10);
    const targetJobId = Number.isFinite(rawTarget) && rawTarget > 0 ? rawTarget : void 0;
    try {
      const result = await processQueuedScanBatch({ maxJobs, targetJobId });
      res.json({ ok: true, ...result });
    } catch {
      res.status(500).json({ error: "Scan queue worker encountered an error." });
    }
  });
  return router;
}
function createSecurityApiRouter() {
  const router = Router();
  router.use(express.json({ limit: "2mb" }));
  const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
  const RESERVED_USERNAMES = /* @__PURE__ */ new Set([
    "admin",
    "root",
    "system",
    "support",
    "commonly",
    "api",
    "auth",
    "profile",
    "settings",
    "security",
    "onboarding",
    "help",
    "about",
    "terms",
    "privacy",
    "contact",
    "null",
    "undefined",
    "me",
    "you",
    "mod",
    "moderator",
    "staff"
  ]);
  const ALLOWED_AVATAR_COLORS = /* @__PURE__ */ new Set([
    "#E11D48",
    "#1D4ED8",
    "#0F172A",
    "#059669",
    "#D97706",
    "#7C3AED",
    "#0891B2",
    "#BE123C"
  ]);
  const normalizeUsername = (raw) => typeof raw === "string" ? raw.trim().replace(/^@+/, "").toLowerCase() : "";
  const validateUsername = (normalized) => {
    if (!normalized) return { valid: false, reason: "Username is required." };
    if (normalized.length < 3) return { valid: false, reason: "Use at least 3 characters." };
    if (normalized.length > 24) return { valid: false, reason: "Keep it under 25 characters." };
    if (!USERNAME_REGEX.test(normalized)) {
      return { valid: false, reason: "Use only lowercase letters, numbers, and underscores (_)." };
    }
    if (RESERVED_USERNAMES.has(normalized)) {
      return { valid: false, reason: "That username is reserved. Try another one." };
    }
    return { valid: true };
  };
  router.get("/username-check", requireAuth, async (req, res) => {
    const normalized = normalizeUsername(req.query.username);
    const check = validateUsername(normalized);
    if (!check.valid) {
      res.json({ valid: false, available: false, normalized, reason: check.reason });
      return;
    }
    const [existing] = await db.select({ id: users.id }).from(users).where(eq7(users.username, normalized)).limit(1);
    const available = !existing || existing.id === req.authContext.userId;
    res.json({
      valid: true,
      available,
      normalized,
      reason: available ? void 0 : "That username is already taken."
    });
  });
  router.get("/me", requireAuth, async (req, res) => {
    try {
      const authCtx = req.authContext;
      const memberships = await withDbRetry(() => listUserMemberships(authCtx.userId));
      const activeOrg = memberships.find((m) => m.orgId === authCtx.activeOrgId) ?? memberships[0] ?? null;
      if (activeOrg && activeOrg.orgId !== authCtx.activeOrgId) {
        await withDbRetry(
          () => db.update(users).set({ activeOrgId: activeOrg.orgId, updatedAt: /* @__PURE__ */ new Date() }).where(eq7(users.id, authCtx.userId))
        );
      }
      const [userRow] = await withDbRetry(
        () => db.select().from(users).where(eq7(users.id, authCtx.userId)).limit(1)
      );
      res.json({
        user: {
          id: authCtx.userId,
          uid: authCtx.uid,
          email: userRow?.email ?? authCtx.email,
          username: userRow?.username ?? null,
          displayName: userRow?.displayName || authCtx.displayName,
          jobTitle: userRow?.jobTitle || "Engineer",
          bio: userRow?.bio ?? "",
          phoneNumber: userRow?.phoneNumber || authCtx.phoneNumber || "",
          avatarColor: userRow?.avatarColor || "#E11D48",
          profileCompleted: Boolean(userRow?.profileCompleted && userRow?.username),
          signInProvider: authCtx.signInProvider,
          createdAt: userRow?.createdAt ?? null,
          activeOrgId: activeOrg?.orgId ?? null
        },
        organisations: memberships,
        activeOrganisation: activeOrg,
        capabilities: {
          aiConfigured: isAiProviderConfigured(),
          githubApp: getGitHubAppConfig()
        }
      });
    } catch (error) {
      console.error("Error loading /api/security/me:", error);
      if (isTransientDbError(error)) {
        res.setHeader("Retry-After", "2");
        res.status(503).json({
          error: "Workspace database is waking up. Please wait a few seconds and retry.",
          retryable: true
        });
        return;
      }
      res.status(500).json({ error: "Signed in, but could not load your workspace profile right now. Please retry." });
    }
  });
  router.patch("/me", requireAuth, async (req, res) => {
    const userId = req.authContext.userId;
    const [current] = await db.select().from(users).where(eq7(users.id, userId)).limit(1);
    const updates = {
      updatedAt: /* @__PURE__ */ new Date()
    };
    if (req.body?.displayName !== void 0) {
      const displayName = sanitizePlainText(req.body.displayName, 120);
      if (!displayName) {
        res.status(400).json({ error: "Display name cannot be empty." });
        return;
      }
      updates.displayName = displayName;
    }
    if (req.body?.jobTitle !== void 0) {
      updates.jobTitle = sanitizePlainText(req.body.jobTitle, 80) || "Member";
    }
    if (req.body?.bio !== void 0) {
      updates.bio = sanitizePlainText(req.body.bio, 280);
    }
    if (req.body?.avatarColor !== void 0) {
      const color = typeof req.body.avatarColor === "string" ? req.body.avatarColor.trim().toUpperCase() : "";
      if (!ALLOWED_AVATAR_COLORS.has(color)) {
        res.status(400).json({ error: "Please select a valid avatar color." });
        return;
      }
      updates.avatarColor = color;
    }
    let finalUsername = current?.username ?? null;
    if (req.body?.username !== void 0) {
      const normalized = normalizeUsername(req.body.username);
      const check = validateUsername(normalized);
      if (!check.valid) {
        res.status(400).json({ error: check.reason || "Invalid username." });
        return;
      }
      const [existing] = await db.select({ id: users.id }).from(users).where(eq7(users.username, normalized)).limit(1);
      if (existing && existing.id !== userId) {
        res.status(409).json({ error: "That username is already taken. Try another one." });
        return;
      }
      updates.username = normalized;
      finalUsername = normalized;
    }
    const finalDisplayName = updates.displayName ?? current?.displayName ?? "";
    if (finalUsername && finalDisplayName) {
      updates.profileCompleted = true;
    }
    try {
      const [updated] = await db.update(users).set(updates).where(eq7(users.id, userId)).returning();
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
          signInProvider: req.authContext.signInProvider,
          createdAt: updated.createdAt,
          activeOrgId: updated.activeOrgId ?? null
        }
      });
    } catch (err) {
      const pgCode = err && typeof err === "object" ? err.code ?? err.cause?.code : void 0;
      if (pgCode === "23505") {
        res.status(409).json({ error: "That username is already taken. Try another one." });
        return;
      }
      console.error("Failed to update user profile:", err);
      res.status(500).json({ error: "Could not save profile right now. Please try again." });
    }
  });
  router.post("/onboarding", requireAuth, async (req, res) => {
    try {
      const companyName = sanitizePlainText(req.body?.companyName, 120);
      const industry = sanitizePlainText(req.body?.industry, 80) || "SaaS / Software";
      const sizeBand = sanitizePlainText(req.body?.sizeBand, 40) || "11-50";
      const seedDemo = Boolean(req.body?.seedDemo);
      const org = await createWorkspaceForUser({
        userId: req.authContext.userId,
        userEmail: req.authContext.email,
        companyName,
        industry,
        sizeBand,
        seedDemo
      });
      res.status(201).json({ organisation: org });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Failed to create workspace." });
    }
  });
  router.post("/orgs/switch", requireAuth, async (req, res) => {
    const targetOrgId = parseIntId2(req.body?.orgId);
    if (!targetOrgId) {
      res.status(400).json({ error: "Valid organisation ID is required." });
      return;
    }
    const memberships = await listUserMemberships(req.authContext.userId);
    if (!memberships.some((m) => m.orgId === targetOrgId)) {
      res.status(403).json({ error: "Forbidden: You are not a member of that workspace." });
      return;
    }
    await db.update(users).set({ activeOrgId: targetOrgId, updatedAt: /* @__PURE__ */ new Date() }).where(eq7(users.id, req.authContext.userId));
    res.json({ activeOrgId: targetOrgId });
  });
  router.get("/dashboard", requireAuth, requireOrgMembership, async (req, res) => {
    const scopeRaw = String(req.query.scope || "all");
    const scope = scopeRaw === "real" || scopeRaw === "demo" ? scopeRaw : "all";
    const [overview, scanners] = await Promise.all([
      getDashboardOverview(req.orgContext.orgId, scope),
      detectScannerBinaries()
    ]);
    res.json({
      ...overview,
      scanners,
      githubApp: getGitHubAppConfig(),
      aiConfigured: isAiProviderConfigured()
    });
  });
  const recentSignInConfirmations = /* @__PURE__ */ new Map();
  router.post("/auth/signin-confirm", requireAuth, async (req, res) => {
    const authCtx = req.authContext;
    const email = authCtx.email?.trim().toLowerCase();
    if (!email || !isValidEmail(email)) {
      res.json({
        ok: true,
        emailSent: false,
        status: "no_email",
        message: "No email address is attached to this sign-in method."
      });
      return;
    }
    const now = Date.now();
    const lastSent = recentSignInConfirmations.get(authCtx.uid) ?? 0;
    if (now - lastSent < 5 * 6e4) {
      res.json({
        ok: true,
        emailSent: false,
        status: "deduped",
        message: "Sign-in confirmation already processed for this recent session."
      });
      return;
    }
    recentSignInConfirmations.set(authCtx.uid, now);
    if (recentSignInConfirmations.size > 5e3) recentSignInConfirmations.clear();
    const providerLabels = {
      "google.com": "Google",
      "github.com": "GitHub",
      "microsoft.com": "Microsoft",
      "apple.com": "Apple",
      password: "Email & Password",
      emailLink: "Email Magic Link",
      phone: "Phone SMS"
    };
    const providerLabel = providerLabels[authCtx.signInProvider] || authCtx.signInProvider || "Account Sign-In";
    const signedInAt = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
    let workspaceName;
    let shouldSendEmail = true;
    const orgId = authCtx.activeOrgId;
    if (orgId) {
      const [org] = await db.select({ name: organisations.name, settingsJson: organisations.settingsJson }).from(organisations).where(eq7(organisations.id, orgId)).limit(1);
      if (org) {
        workspaceName = org.name;
        const notifSettings = parseNotificationSettings(org.settingsJson);
        shouldSendEmail = notifSettings.emailEnabled && notifSettings.signInEmails;
      }
    }
    const emailResult = shouldSendEmail ? await sendSignInConfirmationEmail({
      to: email,
      displayName: authCtx.displayName,
      providerLabel,
      signedInAt,
      workspaceName
    }) : {
      delivered: false,
      provider: "none",
      status: "not_configured",
      message: "Sign-in confirmation emails are turned off in workspace Settings."
    };
    if (orgId) {
      const notice = emailResult.delivered ? `Confirmation email sent to ${email}.` : emailResult.status === "not_configured" ? "In-app login recorded. Configure RESEND_API_KEY or SMTP to send confirmation emails." : `In-app login recorded. Email delivery failed: ${emailResult.message}`;
      await db.insert(notifications).values({
        orgId,
        userId: authCtx.userId,
        title: `New sign-in via ${providerLabel}`,
        body: `${email} signed in at ${signedInAt} UTC. ${notice}`,
        severity: "info"
      });
    }
    res.json({
      ok: true,
      emailSent: emailResult.delivered,
      status: emailResult.status,
      provider: emailResult.provider,
      message: emailResult.message
    });
  });
  router.post("/notifications/read-all", requireAuth, requireOrgMembership, async (req, res) => {
    await db.update(notifications).set({ read: true }).where(eq7(notifications.orgId, req.orgContext.orgId));
    res.json({ ok: true });
  });
  router.get("/repositories", requireAuth, requireOrgMembership, async (req, res) => {
    const repos = await listRepositoriesWithCounts(req.orgContext.orgId);
    res.json({
      repositories: repos,
      githubApp: getGitHubAppConfig()
    });
  });
  router.get("/repositories/:id", requireAuth, requireOrgMembership, async (req, res) => {
    const repoId = parseIntId2(req.params.id);
    if (!repoId) {
      res.status(400).json({ error: "Invalid repository ID." });
      return;
    }
    const [repo] = await db.select().from(repositories).where(and7(eq7(repositories.id, repoId), eq7(repositories.orgId, req.orgContext.orgId))).limit(1);
    if (!repo) {
      res.status(404).json({ error: "Repository not found." });
      return;
    }
    const [findings, scans] = await Promise.all([
      listFindingsFiltered(req.orgContext.orgId, { repositoryId: repo.id, pageSize: 100 }),
      db.select().from(scanJobs).where(and7(eq7(scanJobs.orgId, req.orgContext.orgId), eq7(scanJobs.repositoryId, repo.id))).orderBy(desc4(scanJobs.createdAt)).limit(20)
    ]);
    res.json({
      repository: repo,
      findings: findings.items,
      scans
    });
  });
  router.patch("/repositories/:id", requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req, res) => {
    const repoId = parseIntId2(req.params.id);
    if (!repoId) {
      res.status(400).json({ error: "Invalid repository ID." });
      return;
    }
    const env = ["production", "staging", "internal"].includes(String(req.body?.environment)) ? String(req.body.environment) : void 0;
    const criticality = ["critical", "high", "medium", "low"].includes(String(req.body?.businessCriticality)) ? String(req.body.businessCriticality) : void 0;
    const internetExposed = typeof req.body?.internetExposed === "boolean" ? req.body.internetExposed : void 0;
    const [updated] = await db.update(repositories).set({
      ...env ? { environment: env } : {},
      ...criticality ? { businessCriticality: criticality } : {},
      ...internetExposed !== void 0 ? { internetExposed } : {},
      updatedAt: /* @__PURE__ */ new Date()
    }).where(and7(eq7(repositories.id, repoId), eq7(repositories.orgId, req.orgContext.orgId))).returning();
    if (!updated) {
      res.status(404).json({ error: "Repository not found." });
      return;
    }
    await recomputeRepoFindingsPriority(req.orgContext.orgId, repoId);
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "repository.updated",
      resourceType: "repository",
      resourceId: repoId,
      details: { environment: updated.environment, businessCriticality: updated.businessCriticality, internetExposed: updated.internetExposed }
    });
    res.json({ repository: updated });
  });
  router.post("/repositories/connect-public", requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req, res) => {
    const fullName = sanitizePlainText(req.body?.fullName, 160).replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "");
    const [ownerPart, repoPart] = fullName.split("/");
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName) || !ownerPart || !repoPart || ownerPart === "." || ownerPart === ".." || repoPart === "." || repoPart === "..") {
      res.status(400).json({ error: "Please provide a valid owner/repository name (e.g. vercel/next.js)." });
      return;
    }
    const name = fullName.split("/")[1];
    const defaultBranch = sanitizePlainText(req.body?.defaultBranch, 60) || "main";
    const environment = ["production", "staging", "internal"].includes(String(req.body?.environment)) ? String(req.body.environment) : "production";
    const criticality = ["critical", "high", "medium", "low"].includes(String(req.body?.businessCriticality)) ? String(req.body.businessCriticality) : "high";
    const internetExposed = req.body?.internetExposed !== false;
    const visibility = req.body?.visibility === "private" ? "private" : "public";
    const [repo] = await db.insert(repositories).values({
      orgId: req.orgContext.orgId,
      name,
      fullName,
      defaultBranch,
      visibility,
      environment,
      businessCriticality: criticality,
      internetExposed,
      isDemo: false,
      status: "active"
    }).onConflictDoUpdate({
      target: [repositories.orgId, repositories.fullName],
      set: {
        defaultBranch,
        visibility,
        environment,
        businessCriticality: criticality,
        internetExposed,
        status: "active",
        isDemo: false,
        updatedAt: /* @__PURE__ */ new Date()
      }
    }).returning();
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: visibility === "private" ? "repository.connected_github" : "repository.connected_public",
      resourceType: "repository",
      resourceId: repo.id,
      details: { fullName, visibility }
    });
    res.status(201).json({ repository: repo });
  });
  router.post("/github/my-repos", requireAuth, requireOrgMembership, async (req, res) => {
    const rawToken = typeof req.body?.githubToken === "string" ? req.body.githubToken.trim() : "";
    const githubToken = rawToken ? rawToken.slice(0, 200) : void 0;
    const rawUserId = typeof req.body?.githubUserId === "string" ? req.body.githubUserId.trim() : "";
    const githubUserId = /^\d{1,20}$/.test(rawUserId) ? rawUserId : void 0;
    try {
      const result = await listGitHubUserRepositories({ githubToken, githubUserId });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Could not load GitHub repositories."
      });
    }
  });
  router.delete("/repositories/:id", requireAuth, requireOrgMembership, requireOrgAdmin, async (req, res) => {
    const repoId = parseIntId2(req.params.id);
    if (!repoId) {
      res.status(400).json({ error: "Invalid repository ID." });
      return;
    }
    const [updated] = await db.update(repositories).set({ status: "disconnected", updatedAt: /* @__PURE__ */ new Date() }).where(and7(eq7(repositories.id, repoId), eq7(repositories.orgId, req.orgContext.orgId))).returning();
    if (!updated) {
      res.status(404).json({ error: "Repository not found." });
      return;
    }
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "repository.disconnected",
      resourceType: "repository",
      resourceId: repoId,
      details: { fullName: updated.fullName }
    });
    res.json({ ok: true });
  });
  router.post("/repositories/:id/scan", requireAuth, requireOrgMembership, requireWriteAccess, async (req, res) => {
    const repoId = parseIntId2(req.params.id);
    if (!repoId) {
      res.status(400).json({ error: "Invalid repository ID." });
      return;
    }
    const mode = String(req.body?.mode || "real");
    const scanQuota = await defaultFairUseLimiter.consumeScanQuota({
      userId: req.authContext.userId,
      orgId: req.orgContext.orgId,
      repositoryId: repoId,
      isDemo: mode === "demo"
    });
    if (!scanQuota.allowed) {
      res.setHeader("Retry-After", String(scanQuota.retryAfterSeconds));
      res.status(429).json({
        error: scanQuota.reason || "Scan rate limit reached. Please retry shortly.",
        limitScope: scanQuota.scope
      });
      return;
    }
    if (mode === "demo") {
      const job2 = await executeDemoScanForRepo({
        orgId: req.orgContext.orgId,
        repositoryId: repoId,
        userId: req.authContext.userId,
        userEmail: req.authContext.email
      });
      res.json({ scanJob: job2 });
      return;
    }
    const job = await triggerRealOrImportedScan({
      orgId: req.orgContext.orgId,
      repositoryId: repoId,
      userId: req.authContext.userId,
      userEmail: req.authContext.email,
      trigger: "manual",
      trivyJson: req.body?.trivyJson,
      osvJson: req.body?.osvJson
    });
    res.json({ scanJob: job });
  });
  router.get("/integrations/github", requireAuth, requireOrgMembership, async (req, res) => {
    const [installations, scanners] = await Promise.all([
      db.select().from(githubInstallations).where(eq7(githubInstallations.orgId, req.orgContext.orgId)).orderBy(desc4(githubInstallations.createdAt)),
      detectScannerBinaries()
    ]);
    res.json({
      githubApp: getGitHubAppConfig(),
      scanners: {
        ...scanners,
        liveScannerAvailable: true
      },
      installations
    });
  });
  router.get("/integrations/github/install-url", requireAuth, requireOrgMembership, requireOrgAdmin, async (req, res) => {
    const cfg = getGitHubAppConfig();
    if (!cfg.oauthConfigured || !cfg.appSlug) {
      res.status(400).json({
        configured: false,
        error: "GitHub App is not configured on the server yet. Set GITHUB_APP_ID, GITHUB_APP_SLUG, GITHUB_APP_PRIVATE_KEY, GITHUB_WEBHOOK_SECRET, GITHUB_APP_CLIENT_ID, and GITHUB_APP_CLIENT_SECRET."
      });
      return;
    }
    const nonce = randomBytes2(24).toString("hex");
    const expSec = Math.floor(Date.now() / 1e3) + 15 * 60;
    const expiresAt = new Date(expSec * 1e3);
    await db.insert(githubOauthStates).values({
      nonce,
      userId: req.authContext.userId,
      orgId: req.orgContext.orgId,
      expiresAt
    });
    const state = signOAuthStateToken({
      nonce,
      userId: req.authContext.userId,
      orgId: req.orgContext.orgId,
      exp: expSec
    });
    res.json({
      configured: true,
      installUrl: `https://github.com/apps/${encodeURIComponent(cfg.appSlug)}/installations/new?state=${encodeURIComponent(state)}`,
      expiresAt: expiresAt.toISOString()
    });
  });
  router.post("/integrations/github/connect", requireAuth, requireOrgMembership, requireOrgAdmin, async (_req, res) => {
    res.status(400).json({
      error: "Direct installation ID linking is disabled for security. Use the verified GitHub App install flow (/api/security/integrations/github/install-url)."
    });
  });
  router.post("/integrations/github/disconnect/:id", requireAuth, requireOrgMembership, requireOrgAdmin, async (req, res) => {
    const instId = parseIntId2(req.params.id);
    if (!instId) {
      res.status(400).json({ error: "Invalid installation ID." });
      return;
    }
    const [inst] = await db.update(githubInstallations).set({ status: "disconnected", updatedAt: /* @__PURE__ */ new Date() }).where(and7(eq7(githubInstallations.id, instId), eq7(githubInstallations.orgId, req.orgContext.orgId))).returning();
    if (!inst) {
      res.status(404).json({ error: "GitHub installation not found." });
      return;
    }
    await db.update(repositories).set({ status: "disconnected", updatedAt: /* @__PURE__ */ new Date() }).where(and7(eq7(repositories.installationId, instId), eq7(repositories.orgId, req.orgContext.orgId)));
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "github.installation_disconnected",
      resourceType: "github_installation",
      resourceId: instId,
      details: { accountLogin: inst.accountLogin }
    });
    res.json({ ok: true });
  });
  router.post("/integrations/demo/seed", requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req, res) => {
    const result = await setupDemoWorkspace(
      req.orgContext.orgId,
      req.authContext.userId,
      req.authContext.email
    );
    res.json({ ok: true, ...result });
  });
  router.get("/scans", requireAuth, requireOrgMembership, async (req, res) => {
    const rows = await db.select({
      scan: scanJobs,
      repoName: repositories.fullName
    }).from(scanJobs).innerJoin(repositories, eq7(scanJobs.repositoryId, repositories.id)).where(eq7(scanJobs.orgId, req.orgContext.orgId)).orderBy(desc4(scanJobs.createdAt)).limit(50);
    res.json({
      scans: rows.map((r) => ({
        ...r.scan,
        repoFullName: r.repoName
      }))
    });
  });
  router.get("/findings", requireAuth, requireOrgMembership, async (req, res) => {
    const demoFilterRaw = String(req.query.demo || "all");
    const demoFilter = demoFilterRaw === "real" || demoFilterRaw === "demo" ? demoFilterRaw : "all";
    const result = await listFindingsFiltered(req.orgContext.orgId, {
      search: typeof req.query.search === "string" ? req.query.search : void 0,
      severity: typeof req.query.severity === "string" ? req.query.severity : void 0,
      status: typeof req.query.status === "string" ? req.query.status : void 0,
      team: typeof req.query.team === "string" ? req.query.team : void 0,
      ownerId: typeof req.query.ownerId === "string" ? req.query.ownerId : void 0,
      overdueOnly: req.query.overdue === "true",
      unassignedOnly: req.query.unassigned === "true",
      repositoryId: parseIntId2(req.query.repositoryId) ?? void 0,
      findingType: typeof req.query.type === "string" ? req.query.type : void 0,
      demoFilter,
      page: parseIntId2(req.query.page) ?? 1,
      pageSize: parseIntId2(req.query.pageSize) ?? 25
    });
    res.json(result);
  });
  router.get("/findings/:id", requireAuth, requireOrgMembership, async (req, res) => {
    const findingId = parseIntId2(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: "Invalid finding ID." });
      return;
    }
    const detail = await getFindingFullDetail(req.orgContext.orgId, findingId);
    if (!detail) {
      res.status(404).json({ error: "Security finding not found." });
      return;
    }
    res.json({ finding: detail });
  });
  router.get("/findings/:id/owner-suggestion", requireAuth, requireOrgMembership, async (req, res) => {
    const findingId = parseIntId2(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: "Invalid finding ID." });
      return;
    }
    const orgId = req.orgContext.orgId;
    const [row] = await db.select({
      finding: securityFindings,
      repo: repositories
    }).from(securityFindings).innerJoin(repositories, eq7(securityFindings.repositoryId, repositories.id)).where(and7(eq7(securityFindings.id, findingId), eq7(securityFindings.orgId, orgId))).limit(1);
    if (!row) {
      res.status(404).json({ error: "Security finding not found." });
      return;
    }
    const members = await db.select({
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
      username: users.username
    }).from(organisationMemberships).innerJoin(users, eq7(organisationMemberships.userId, users.id)).where(
      and7(
        eq7(organisationMemberships.orgId, orgId),
        eq7(organisationMemberships.status, "active")
      )
    );
    if (row.finding.isDemo) {
      res.json({
        suggestion: {
          suggestedMember: null,
          source: "none",
          reason: "Owner suggestion from CODEOWNERS and git history is skipped for sample demo findings."
        }
      });
      return;
    }
    const [latestOcc] = await db.select({ filePath: findingOccurrences.filePath }).from(findingOccurrences).where(and7(eq7(findingOccurrences.findingId, findingId), eq7(findingOccurrences.orgId, orgId))).orderBy(desc4(findingOccurrences.detectedAt)).limit(1);
    let installationToken;
    const ghCfg = getGitHubAppConfig();
    if (row.repo.installationId && ghCfg.configured) {
      const [inst] = await db.select().from(githubInstallations).where(
        and7(
          eq7(githubInstallations.id, row.repo.installationId),
          eq7(githubInstallations.orgId, orgId),
          eq7(githubInstallations.isDemo, false),
          eq7(githubInstallations.status, "connected")
        )
      ).limit(1);
      if (inst) {
        try {
          const { token } = await getGitHubInstallationToken(inst.installationId);
          installationToken = token;
        } catch {
          installationToken = void 0;
        }
      }
    }
    const suggestion = await fetchOwnerSuggestionFromGitHub({
      repoFullName: row.repo.fullName,
      branch: row.finding.branch || row.repo.defaultBranch || "main",
      filePath: latestOcc?.filePath || row.finding.packageOrFile,
      workspaceMembers: members,
      installationToken
    });
    res.json({ suggestion });
  });
  router.patch("/findings/:id/assign", requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req, res) => {
    const findingId = parseIntId2(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: "Invalid finding ID." });
      return;
    }
    const assigneeUserId = req.body?.assigneeUserId ? parseIntId2(req.body.assigneeUserId) : null;
    const team = req.body?.team !== void 0 ? sanitizePlainText(req.body.team, 60) : void 0;
    const dueDate = req.body?.dueDate !== void 0 ? sanitizePlainText(req.body.dueDate, 20) || null : void 0;
    const note = sanitizePlainText(req.body?.note, 400);
    if (assigneeUserId) {
      const [member] = await db.select().from(organisationMemberships).where(
        and7(
          eq7(organisationMemberships.orgId, req.orgContext.orgId),
          eq7(organisationMemberships.userId, assigneeUserId),
          eq7(organisationMemberships.status, "active")
        )
      ).limit(1);
      if (!member) {
        res.status(400).json({ error: "Assignee must be an active member of this organisation." });
        return;
      }
    }
    const [updated] = await db.update(securityFindings).set({
      assigneeUserId,
      ...team !== void 0 ? { team } : {},
      ...dueDate !== void 0 ? { dueDate } : {},
      updatedAt: /* @__PURE__ */ new Date()
    }).where(and7(eq7(securityFindings.id, findingId), eq7(securityFindings.orgId, req.orgContext.orgId))).returning();
    if (!updated) {
      res.status(404).json({ error: "Finding not found." });
      return;
    }
    if (assigneeUserId) {
      await db.insert(findingAssignments).values({
        orgId: req.orgContext.orgId,
        findingId,
        assigneeUserId,
        assignedByUserId: req.authContext.userId,
        dueDate: dueDate ?? updated.dueDate,
        note
      });
    }
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "finding.assigned",
      resourceType: "security_finding",
      resourceId: findingId,
      details: { assigneeUserId, team: updated.team, dueDate: updated.dueDate }
    });
    res.json({ finding: updated });
  });
  router.patch("/findings/:id/status", requireAuth, requireOrgMembership, requireWriteAccess, async (req, res) => {
    const findingId = parseIntId2(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: "Invalid finding ID." });
      return;
    }
    const status = String(req.body?.status || "");
    if (status === "accepted_risk") {
      res.status(400).json({
        error: "Accepted risk requires documented reason, approver, and expiry date. Use the Accept Risk workflow."
      });
      return;
    }
    if (!["open", "in_progress", "fixed", "verified", "resolved"].includes(status)) {
      res.status(400).json({ error: "Invalid status value." });
      return;
    }
    if (status === "verified" && !["admin", "security_lead"].includes(req.orgContext.role)) {
      res.status(403).json({
        error: "Only a Security Lead or Admin can mark a risk as Verified."
      });
      return;
    }
    const now = /* @__PURE__ */ new Date();
    const normalizedStatus = status === "resolved" ? "fixed" : status;
    const isClosed = normalizedStatus === "fixed" || normalizedStatus === "verified";
    const [updated] = await db.update(securityFindings).set({
      status: normalizedStatus,
      fixedAt: normalizedStatus === "fixed" || normalizedStatus === "verified" ? now : null,
      verifiedAt: normalizedStatus === "verified" ? now : null,
      resolvedAt: isClosed ? now : null,
      updatedAt: now
    }).where(and7(eq7(securityFindings.id, findingId), eq7(securityFindings.orgId, req.orgContext.orgId))).returning();
    if (!updated) {
      res.status(404).json({ error: "Finding not found." });
      return;
    }
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "finding.status_changed",
      resourceType: "security_finding",
      resourceId: findingId,
      details: { status: normalizedStatus }
    });
    res.json({ finding: updated });
  });
  router.post("/findings/:id/accept-risk", requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req, res) => {
    const findingId = parseIntId2(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: "Invalid finding ID." });
      return;
    }
    const reason = sanitizePlainText(req.body?.reason, 800);
    const expiresAt = sanitizePlainText(req.body?.expiresAt, 20);
    if (!reason || reason.length < 10) {
      res.status(400).json({ error: "Please document a business justification (at least 10 characters)." });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
      res.status(400).json({ error: "An expiry date (YYYY-MM-DD) is required to accept a risk." });
      return;
    }
    const [finding] = await db.select().from(securityFindings).where(and7(eq7(securityFindings.id, findingId), eq7(securityFindings.orgId, req.orgContext.orgId))).limit(1);
    if (!finding) {
      res.status(404).json({ error: "Finding not found." });
      return;
    }
    const [record] = await db.insert(acceptedRisks).values({
      orgId: req.orgContext.orgId,
      findingId,
      reason,
      approvedByUserId: req.authContext.userId,
      approvedByEmail: req.authContext.email,
      expiresAt
    }).returning();
    const [updated] = await db.update(securityFindings).set({ status: "accepted_risk", updatedAt: /* @__PURE__ */ new Date() }).where(and7(eq7(securityFindings.id, findingId), eq7(securityFindings.orgId, req.orgContext.orgId))).returning();
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "finding.risk_accepted",
      resourceType: "security_finding",
      resourceId: findingId,
      details: { reason: redactSecrets(reason, 180), expiresAt, approver: req.authContext.email }
    });
    res.status(201).json({ acceptedRisk: record, finding: updated });
  });
  router.post("/findings/:id/confirm-rotation", requireAuth, requireOrgMembership, requireSecurityLeadOrAdmin, async (req, res) => {
    const findingId = parseIntId2(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: "Invalid finding ID." });
      return;
    }
    const note = redactSecrets(sanitizePlainText(req.body?.note, 400));
    const [finding] = await db.select().from(securityFindings).where(and7(eq7(securityFindings.id, findingId), eq7(securityFindings.orgId, req.orgContext.orgId))).limit(1);
    if (!finding) {
      res.status(404).json({ error: "Finding not found." });
      return;
    }
    if (finding.findingType !== "secret") {
      res.status(400).json({ error: "Rotation confirmation only applies to secret findings." });
      return;
    }
    const now = /* @__PURE__ */ new Date();
    const [updated] = await db.update(securityFindings).set({
      rotationConfirmedAt: now,
      rotationConfirmedByUserId: req.authContext.userId,
      updatedAt: now
    }).where(and7(eq7(securityFindings.id, findingId), eq7(securityFindings.orgId, req.orgContext.orgId))).returning();
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "finding.secret_rotation_confirmed",
      resourceType: "security_finding",
      resourceId: findingId,
      details: {
        findingCode: finding.findingCode,
        packageOrFile: finding.packageOrFile,
        confirmedByEmail: req.authContext.email,
        role: req.orgContext.role,
        ...note ? { note } : {}
      }
    });
    res.json({ finding: updated });
  });
  router.post("/findings/:id/comments", requireAuth, requireOrgMembership, requireWriteAccess, async (req, res) => {
    const findingId = parseIntId2(req.params.id);
    if (!findingId) {
      res.status(400).json({ error: "Invalid finding ID." });
      return;
    }
    const body = redactSecrets(sanitizePlainText(req.body?.body, 1500));
    if (!body) {
      res.status(400).json({ error: "Comment text cannot be empty." });
      return;
    }
    const [finding] = await db.select({ id: securityFindings.id }).from(securityFindings).where(and7(eq7(securityFindings.id, findingId), eq7(securityFindings.orgId, req.orgContext.orgId))).limit(1);
    if (!finding) {
      res.status(404).json({ error: "Finding not found." });
      return;
    }
    const [comment] = await db.insert(findingComments).values({
      orgId: req.orgContext.orgId,
      findingId,
      authorUserId: req.authContext.userId,
      authorEmail: req.authContext.email,
      body
    }).returning();
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "finding.comment_added",
      resourceType: "security_finding",
      resourceId: findingId
    });
    res.status(201).json({ comment });
  });
  router.post("/assistant", requireAuth, requireOrgMembership, createAiQuotaMiddleware(), async (req, res) => {
    const question = sanitizePlainText(req.body?.question, 1200);
    const findingId = parseIntId2(req.body?.findingId);
    if (!question || question.length < 3) {
      res.status(400).json({ error: "Please enter a clear security question (at least 3 characters)." });
      return;
    }
    const orgId = req.orgContext.orgId;
    const overview = await getDashboardOverview(orgId, "all");
    const findingDetail = findingId ? await getFindingFullDetail(orgId, findingId) : null;
    if (findingId && !findingDetail) {
      res.status(404).json({ error: "Selected finding was not found in your organisation." });
      return;
    }
    const relatedList = await listFindingsFiltered(orgId, { page: 1, pageSize: 12 });
    try {
      const answer = await askSecurityAssistant({
        question,
        primaryFinding: findingDetail ? {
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
          isDemo: findingDetail.isDemo
        } : null,
        relatedFindings: relatedList.items.map((f) => ({
          findingCode: f.findingCode,
          repositoryName: f.repoFullName,
          title: f.title,
          severity: f.severity,
          packageOrFile: f.packageOrFile
        })),
        orgSummary: {
          totalActiveFindings: overview.counts.unresolvedCount,
          criticalCount: overview.counts.critical,
          highCount: overview.counts.high,
          repositoryCount: overview.counts.connectedRepos
        }
      });
      await logAuditEvent({
        orgId,
        actorUserId: req.authContext.userId,
        actorEmail: req.authContext.email,
        action: "assistant.queried",
        resourceType: findingDetail ? "security_finding" : "organisation",
        resourceId: findingDetail ? findingDetail.id : orgId
      });
      res.json({
        response: answer,
        groundedOnFinding: findingDetail ? {
          id: findingDetail.id,
          findingCode: findingDetail.findingCode,
          title: findingDetail.title,
          isDemo: findingDetail.isDemo
        } : null
      });
    } catch (err) {
      if (err instanceof AiUnavailableError) {
        res.status(503).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: "Unable to process AI assistant request." });
    }
  });
  router.post("/assistant/agent", requireAuth, requireOrgMembership, createAiQuotaMiddleware(), async (req, res) => {
    const rawMessages = req.body?.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: "Please enter a message for Commonly AI." });
      return;
    }
    const messages = rawMessages.slice(-12).map((m) => {
      if (!m || typeof m !== "object") return null;
      const rec = m;
      const role = rec.role === "assistant" ? "assistant" : "user";
      const text2 = sanitizePlainText(rec.text, 1200);
      return text2 ? { role, text: text2 } : null;
    }).filter((m) => m !== null);
    if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
      res.status(400).json({ error: "The latest message must be from the user." });
      return;
    }
    const currentRoute = sanitizePlainText(req.body?.currentRoute, 80) || "/";
    const rawUid = typeof req.body?.githubUserId === "string" ? req.body.githubUserId.trim() : "";
    const githubUserId = /^\d{1,20}$/.test(rawUid) ? rawUid : void 0;
    try {
      const result = await runCommonlyAgent({
        orgId: req.orgContext.orgId,
        userId: req.authContext.userId,
        userEmail: req.authContext.email,
        role: normalizeWorkspaceRole(req.orgContext.role),
        currentRoute,
        messages,
        githubUserId
      });
      res.json(result);
    } catch (err) {
      if (err instanceof AiUnavailableError) {
        res.status(503).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: "Unable to run Commonly AI agent right now." });
    }
  });
  router.get("/reports", requireAuth, requireOrgMembership, async (req, res) => {
    const rows = await db.select().from(reports).where(eq7(reports.orgId, req.orgContext.orgId)).orderBy(desc4(reports.createdAt)).limit(30);
    res.json({ reports: rows });
  });
  router.post("/reports", requireAuth, requireOrgMembership, requireWriteAccess, async (req, res) => {
    const title = sanitizePlainText(req.body?.title, 160) || "Security Posture Report";
    const reportType = ["executive", "compliance", "technical"].includes(String(req.body?.reportType)) ? String(req.body.reportType) : "executive";
    const includeDemo = req.body?.includeDemo !== false;
    const saved = await buildAndSaveReport({
      orgId: req.orgContext.orgId,
      title,
      reportType,
      includeDemo,
      userId: req.authContext.userId,
      userEmail: req.authContext.email
    });
    res.status(201).json({ report: saved });
  });
  router.get("/team", requireAuth, requireOrgMembership, async (req, res) => {
    const rows = await db.select({
      membershipId: organisationMemberships.id,
      userId: organisationMemberships.userId,
      invitedEmail: organisationMemberships.invitedEmail,
      role: organisationMemberships.role,
      status: organisationMemberships.status,
      createdAt: organisationMemberships.createdAt,
      displayName: users.displayName,
      jobTitle: users.jobTitle
    }).from(organisationMemberships).leftJoin(users, eq7(organisationMemberships.userId, users.id)).where(eq7(organisationMemberships.orgId, req.orgContext.orgId)).orderBy(organisationMemberships.id);
    res.json({
      members: rows.map((m) => ({ ...m, role: normalizeWorkspaceRole(m.role) }))
    });
  });
  router.post("/team/invite", requireAuth, requireOrgMembership, requireOrgAdmin, async (req, res) => {
    const email = sanitizePlainText(req.body?.email, 160).toLowerCase();
    const role = normalizeWorkspaceRole(req.body?.role);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "Please provide a valid work email address." });
      return;
    }
    const [existingUser] = await db.select().from(users).where(eq7(users.email, email)).limit(1);
    const [membership] = await db.insert(organisationMemberships).values({
      orgId: req.orgContext.orgId,
      userId: existingUser?.id ?? null,
      invitedEmail: email,
      role,
      status: existingUser ? "active" : "invited"
    }).onConflictDoUpdate({
      target: [organisationMemberships.orgId, organisationMemberships.invitedEmail],
      set: {
        role,
        ...existingUser ? { userId: existingUser.id, status: "active" } : {},
        updatedAt: /* @__PURE__ */ new Date()
      }
    }).returning();
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "team.member_invited",
      resourceType: "organisation_membership",
      resourceId: membership.id,
      details: { email, role }
    });
    res.status(201).json({ member: membership });
  });
  router.patch("/team/:membershipId", requireAuth, requireOrgMembership, requireOrgAdmin, async (req, res) => {
    const membershipId = parseIntId2(req.params.membershipId);
    if (!membershipId) {
      res.status(400).json({ error: "Invalid membership ID." });
      return;
    }
    const role = normalizeWorkspaceRole(req.body?.role);
    const [updated] = await db.update(organisationMemberships).set({ role, updatedAt: /* @__PURE__ */ new Date() }).where(
      and7(
        eq7(organisationMemberships.id, membershipId),
        eq7(organisationMemberships.orgId, req.orgContext.orgId)
      )
    ).returning();
    if (!updated) {
      res.status(404).json({ error: "Team member not found." });
      return;
    }
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "team.role_updated",
      resourceType: "organisation_membership",
      resourceId: membershipId,
      details: { role }
    });
    res.json({ member: updated });
  });
  router.get("/audit-logs", requireAuth, requireOrgMembership, async (req, res) => {
    const actionFilter = typeof req.query.action === "string" ? req.query.action.trim().toLowerCase() : "";
    const actorFilter = typeof req.query.actor === "string" ? req.query.actor.trim().toLowerCase() : "";
    const rawLogs = await db.select().from(auditLogs).where(eq7(auditLogs.orgId, req.orgContext.orgId)).orderBy(desc4(auditLogs.createdAt)).limit(250);
    const filtered = rawLogs.filter((l) => {
      if (actionFilter && !l.action.toLowerCase().includes(actionFilter)) return false;
      if (actorFilter && !l.actorEmail.toLowerCase().includes(actorFilter)) return false;
      return true;
    });
    res.json({ logs: filtered });
  });
  router.get("/org", requireAuth, requireOrgMembership, async (req, res) => {
    const [org] = await db.select().from(organisations).where(eq7(organisations.id, req.orgContext.orgId)).limit(1);
    res.json({ organisation: org });
  });
  router.patch("/org", requireAuth, requireOrgMembership, requireOrgAdmin, async (req, res) => {
    const name = sanitizePlainText(req.body?.name, 120);
    const industry = sanitizePlainText(req.body?.industry, 80);
    const sizeBand = sanitizePlainText(req.body?.sizeBand, 40);
    const settingsObj = req.body?.settings && typeof req.body.settings === "object" ? req.body.settings : null;
    const [updated] = await db.update(organisations).set({
      ...name ? { name } : {},
      ...industry ? { industry } : {},
      ...sizeBand ? { sizeBand } : {},
      ...settingsObj ? { settingsJson: JSON.stringify(settingsObj).slice(0, 2e3) } : {},
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq7(organisations.id, req.orgContext.orgId)).returning();
    await logAuditEvent({
      orgId: req.orgContext.orgId,
      actorUserId: req.authContext.userId,
      actorEmail: req.authContext.email,
      action: "organisation.updated",
      resourceType: "organisation",
      resourceId: req.orgContext.orgId
    });
    res.json({ organisation: updated });
  });
  registerEnterpriseRoutes(router);
  return router;
}

// src/lib/letterContent.ts
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType
} from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
var BRAND_NAME = "COMMONLY";
var BRAND_TAGLINE = "Finding risks is easy. Fixing them is the hard part.";
var BRAND_EMAIL = "connectcommonly@gmail.com";
var SITE_URL = "commonly.site";
var SUBJECT_LINE = "Introducing Commonly \u2014 Company Overview & Platform Capabilities";
var DEFAULT_FOUNDER = "Rishab Raj Srivastav";
var DEFAULT_RECIPIENT = "Prospective Clients, Engineering Leaders & Partners";
var DEFAULT_OPENING = "Dear Partners,";
var INTRO_PARAGRAPHS = [
  "Most software organizations do not struggle because they lack another detection tool. They struggle because critical findings scatter across repositories, spreadsheets, and message threads without a single owner, a firm deadline, or a reliable path to closure. Left unresolved, those gaps slow delivery, complicate customer security reviews, and gradually erode trust.",
  "Commonly (commonly.site) was founded to bring security visibility and operational accountability together inside one calm, disciplined workspace. Designed for founders, engineering teams, and growing organizations, Commonly replaces fragmented alert backlogs with clear ownership, structured remediation, and practical compliance readiness\u2014without enterprise bloat."
];
var CAPABILITIES = [
  {
    numeral: "01",
    title: "Automated Repository Security Scanning",
    body: "Connects directly with GitHub repositories to identify known dependency vulnerabilities (via OSV.dev), exposed secrets, and configuration weaknesses\u2014surfacing practical findings that engineering teams can evaluate and resolve without digging through disconnected scanners."
  },
  {
    numeral: "02",
    title: "Risk Prioritization & Accountable Ownership",
    body: "Organizes findings by severity and exposure, assigns a named owner and firm remediation due date, monitors overdue commitments, sends structured reminders and escalations, and preserves a complete audit trail from discovery to verified closure."
  },
  {
    numeral: "03",
    title: "Role-Aware Workspace Assistant (Commonly AI)",
    body: "Operates inside the platform with strict role-based permission checks to trigger live scans, check workspace health, update finding statuses, prepare executive and technical reports, and translate technical risk into clear, plain-language guidance."
  },
  {
    numeral: "04",
    title: "Compliance Readiness & Security Questionnaires",
    body: "Supports SOC 2 and ISO 27001 readiness checklists, structured security questionnaire matching, and a public Trust Center so growing organizations can present their security posture clearly during customer and partner reviews."
  },
  {
    numeral: "05",
    title: "Notifications, Alerts & Executive Reporting",
    body: "Delivers timely email and Slack alerts, sign-in confirmations, and organized workspace notifications alongside concise executive summaries and technical remediation reports tailored for leadership and engineering teams alike."
  },
  {
    numeral: "06",
    title: "Operational Clarity & Essential Workflows",
    body: "Brings essential business documents, governance tasks, and cross-team follow-through together with security operations\u2014reducing context switching and keeping day-to-day execution disciplined inside one unified workspace."
  }
];
var CLOSING_LINE = "We welcome the opportunity to collaborate with organizations, founders, engineering leaders, and partners who value focused, dependable software. Visit commonly.site to explore the platform, or write directly to connectcommonly@gmail.com to connect with us.";
function normalizeText(raw, fallback, maxLen = 120) {
  const cleaned = String(raw ?? "").replace(/[\r\n\t]+/g, " ").trim();
  return (cleaned || fallback).slice(0, maxLen);
}
function toWinAnsi(value) {
  return value.replace(/[\u2014\u2013]/g, " - ").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\u2022/g, "-").replace(/\u00B7/g, "\xB7").replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}
function wrapText(text2, font, fontSize, maxWidth) {
  const words = toWinAnsi(text2).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}
async function generateLetterPdfBytes(opts = {}) {
  const founderName = normalizeText(opts.founderName, DEFAULT_FOUNDER);
  const recipient = normalizeText(opts.recipient, DEFAULT_RECIPIENT);
  const salutation = normalizeText(opts.salutation, DEFAULT_OPENING, 80);
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${BRAND_NAME} - Official Letter`);
  pdfDoc.setAuthor(founderName);
  pdfDoc.setSubject(toWinAnsi(SUBJECT_LINE));
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 52;
  const contentWidth = pageWidth - marginX * 2;
  const page = pdfDoc.addPage([pageWidth, pageHeight]);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const black = rgb(0.05, 0.05, 0.05);
  const bodyInk = rgb(0.18, 0.18, 0.18);
  const mutedInk = rgb(0.42, 0.42, 0.42);
  const ruleDark = rgb(0.1, 0.1, 0.1);
  const ruleLight = rgb(0.84, 0.84, 0.84);
  const drawTrackedText = (text2, x, yPos, size, font, color, tracking) => {
    let cursorX = x;
    for (const char of text2) {
      page.drawText(char, { x: cursorX, y: yPos, size, font, color });
      cursorX += font.widthOfTextAtSize(char, size) + tracking;
    }
  };
  let y = pageHeight - 58;
  let textStartX = marginX;
  if (opts.logoBytes && opts.logoBytes.length > 0) {
    const logoImage = await pdfDoc.embedPng(opts.logoBytes);
    const logoSize = 34;
    page.drawImage(logoImage, {
      x: marginX,
      y: y - 19,
      width: logoSize,
      height: logoSize
    });
    textStartX = marginX + logoSize + 13;
  }
  drawTrackedText(BRAND_NAME, textStartX, y, 17, fontBold, black, 2.3);
  const siteText = toWinAnsi(SITE_URL);
  const siteWidth = fontBold.widthOfTextAtSize(siteText, 8.6);
  page.drawText(siteText, {
    x: pageWidth - marginX - siteWidth,
    y: y + 3,
    size: 8.6,
    font: fontBold,
    color: black
  });
  y -= 13.5;
  page.drawText(toWinAnsi(BRAND_TAGLINE), {
    x: textStartX,
    y,
    size: 8.2,
    font: fontRegular,
    color: mutedInk
  });
  const emailText = toWinAnsi(BRAND_EMAIL);
  const emailWidth = fontRegular.widthOfTextAtSize(emailText, 8.2);
  page.drawText(emailText, {
    x: pageWidth - marginX - emailWidth,
    y: y + 0.5,
    size: 8.2,
    font: fontRegular,
    color: mutedInk
  });
  y -= 42;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.9,
    color: ruleDark
  });
  y -= 28;
  const metaRows = [
    ["From", `${founderName}, Founder - Commonly`, bodyInk],
    ["To", recipient, bodyInk],
    ["Contact", `${SITE_URL}  \xB7  ${BRAND_EMAIL}`, mutedInk]
  ];
  for (const [label, value, color] of metaRows) {
    page.drawText(label, {
      x: marginX,
      y,
      size: 8.9,
      font: fontBold,
      color: black
    });
    page.drawText(toWinAnsi(value), {
      x: marginX + 60,
      y,
      size: 8.9,
      font: fontRegular,
      color
    });
    y -= 14.5;
  }
  y -= 6;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.45,
    color: ruleLight
  });
  y -= 14.5;
  drawTrackedText("SUBJECT", marginX, y, 7.2, fontBold, mutedInk, 1);
  y -= 13.5;
  page.drawText(toWinAnsi(SUBJECT_LINE), {
    x: marginX,
    y,
    size: 10.6,
    font: fontBold,
    color: black
  });
  y -= 11;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.45,
    color: ruleLight
  });
  y -= 25;
  page.drawText(toWinAnsi(salutation), {
    x: marginX,
    y,
    size: 9.2,
    font: fontBold,
    color: black
  });
  y -= 16;
  const p1Lines = wrapText(INTRO_PARAGRAPHS[0], fontRegular, 8.7, contentWidth);
  for (const line of p1Lines) {
    page.drawText(line, { x: marginX, y, size: 8.7, font: fontRegular, color: bodyInk });
    y -= 12.6;
  }
  y -= 8;
  const p2Lines = wrapText(INTRO_PARAGRAPHS[1], fontRegular, 8.7, contentWidth);
  const boldLead = `Commonly (${SITE_URL})`;
  const boldLeadW = fontBold.widthOfTextAtSize(boldLead, 8.7);
  p2Lines.forEach((line, idx) => {
    if (idx === 0 && line.startsWith(boldLead)) {
      page.drawText(boldLead, { x: marginX, y, size: 8.7, font: fontBold, color: black });
      page.drawText(line.slice(boldLead.length), {
        x: marginX + boldLeadW,
        y,
        size: 8.7,
        font: fontRegular,
        color: bodyInk
      });
    } else {
      page.drawText(line, { x: marginX, y, size: 8.7, font: fontRegular, color: bodyInk });
    }
    y -= 12.6;
  });
  y -= 10;
  drawTrackedText("CORE PLATFORM CAPABILITIES", marginX, y, 7.6, fontBold, black, 1.15);
  y -= 6;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.9,
    color: ruleDark
  });
  const capBodyW = contentWidth - 28;
  CAPABILITIES.forEach((item, idx) => {
    y -= 12.5;
    page.drawText(item.numeral, {
      x: marginX,
      y,
      size: 8.2,
      font: fontBold,
      color: mutedInk
    });
    page.drawText(toWinAnsi(item.title), {
      x: marginX + 28,
      y,
      size: 8.6,
      font: fontBold,
      color: black
    });
    y -= 10.6;
    const lines = wrapText(item.body, fontRegular, 7.9, capBodyW);
    for (const line of lines) {
      page.drawText(line, {
        x: marginX + 28,
        y,
        size: 7.9,
        font: fontRegular,
        color: bodyInk
      });
      y -= 10.2;
    }
    y -= 2.5;
    page.drawLine({
      start: { x: marginX, y },
      end: { x: pageWidth - marginX, y },
      thickness: idx < CAPABILITIES.length - 1 ? 0.35 : 0.5,
      color: ruleLight
    });
  });
  y -= 15;
  const closingLines = wrapText(CLOSING_LINE, fontRegular, 8.2, contentWidth);
  for (const line of closingLines) {
    page.drawText(line, { x: marginX, y, size: 8.2, font: fontRegular, color: bodyInk });
    y -= 11.4;
  }
  y -= 14;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.75,
    color: ruleDark
  });
  y -= 15;
  page.drawText("With respect and best regards,", {
    x: marginX,
    y,
    size: 8.4,
    font: fontRegular,
    color: bodyInk
  });
  const sigSiteWidth = fontBold.widthOfTextAtSize(siteText, 8.2);
  const sigEmailWidth = fontRegular.widthOfTextAtSize(emailText, 8);
  y -= 24;
  page.drawText(toWinAnsi(founderName), {
    x: marginX,
    y,
    size: 11,
    font: fontBold,
    color: black
  });
  page.drawText(siteText, {
    x: pageWidth - marginX - sigSiteWidth,
    y: y + 2,
    size: 8.2,
    font: fontBold,
    color: black
  });
  y -= 12.5;
  page.drawText("Founder, Commonly", {
    x: marginX,
    y,
    size: 8.3,
    font: fontRegular,
    color: mutedInk
  });
  page.drawText(emailText, {
    x: pageWidth - marginX - sigEmailWidth,
    y: y + 1,
    size: 8,
    font: fontRegular,
    color: mutedInk
  });
  page.drawLine({
    start: { x: marginX, y: 34 },
    end: { x: pageWidth - marginX, y: 34 },
    thickness: 0.35,
    color: ruleLight
  });
  const footerText = toWinAnsi(`${BRAND_NAME}   \xB7   ${SITE_URL}   \xB7   ${BRAND_EMAIL}`);
  const footerWidth = fontRegular.widthOfTextAtSize(footerText, 7);
  page.drawText(footerText, {
    x: (pageWidth - footerWidth) / 2,
    y: 23,
    size: 7,
    font: fontRegular,
    color: mutedInk
  });
  return pdfDoc.save();
}
async function generateLetterDocxBuffer(opts = {}) {
  const founderName = normalizeText(opts.founderName, DEFAULT_FOUNDER);
  const recipient = normalizeText(opts.recipient, DEFAULT_RECIPIENT);
  const salutation = normalizeText(opts.salutation, DEFAULT_OPENING, 80);
  const noBorder = {
    top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }
  };
  const brandBlock = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 62, type: WidthType.PERCENTAGE },
            borders: noBorder,
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                spacing: { after: 25 },
                children: [
                  ...opts.logoBytes && opts.logoBytes.length > 0 ? [
                    new ImageRun({
                      data: opts.logoBytes,
                      type: "png",
                      transformation: { width: 32, height: 32 }
                    }),
                    new TextRun({ text: "   ", size: 20, font: "Inter" })
                  ] : [],
                  new TextRun({
                    text: BRAND_NAME,
                    bold: true,
                    size: 34,
                    font: "Inter",
                    color: "0A0A0A"
                  })
                ]
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: BRAND_TAGLINE,
                    size: 16,
                    font: "Inter",
                    color: "666666"
                  })
                ]
              })
            ]
          }),
          new TableCell({
            width: { size: 38, type: WidthType.PERCENTAGE },
            borders: noBorder,
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { after: 20 },
                children: [
                  new TextRun({
                    text: SITE_URL,
                    bold: true,
                    size: 17,
                    font: "Inter",
                    color: "0A0A0A"
                  })
                ]
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: BRAND_EMAIL,
                    size: 16,
                    font: "Inter",
                    color: "666666"
                  })
                ]
              })
            ]
          })
        ]
      })
    ]
  });
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 760, right: 860, bottom: 680, left: 860 }
          }
        },
        children: [
          brandBlock,
          // Generous vacant space between COMMONLY header and the divider line
          new Paragraph({ spacing: { after: 400 }, children: [] }),
          new Paragraph({
            spacing: { after: 220 },
            border: {
              top: { color: "171717", space: 1, style: BorderStyle.SINGLE, size: 8 }
            },
            children: []
          }),
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({ text: "From		", bold: true, size: 17, font: "Inter", color: "0A0A0A" }),
              new TextRun({ text: `${founderName}, Founder \u2014 Commonly`, size: 17, font: "Inter", color: "262626" })
            ]
          }),
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({ text: "To		", bold: true, size: 17, font: "Inter", color: "0A0A0A" }),
              new TextRun({ text: recipient, size: 17, font: "Inter", color: "262626" })
            ]
          }),
          new Paragraph({
            spacing: { after: 140 },
            children: [
              new TextRun({ text: "Contact		", bold: true, size: 17, font: "Inter", color: "0A0A0A" }),
              new TextRun({ text: `${SITE_URL}  \xB7  ${BRAND_EMAIL}`, size: 17, font: "Inter", color: "666666" })
            ]
          }),
          new Paragraph({
            spacing: { before: 60, after: 20 },
            border: {
              top: { color: "D4D4D4", space: 8, style: BorderStyle.SINGLE, size: 4 }
            },
            children: [
              new TextRun({ text: "SUBJECT", bold: true, size: 14, font: "Inter", color: "666666" })
            ]
          }),
          new Paragraph({
            spacing: { after: 200 },
            border: {
              bottom: { color: "D4D4D4", space: 8, style: BorderStyle.SINGLE, size: 4 }
            },
            children: [
              new TextRun({ text: SUBJECT_LINE, bold: true, size: 20, font: "Inter", color: "0A0A0A" })
            ]
          }),
          new Paragraph({
            spacing: { after: 130 },
            children: [
              new TextRun({ text: salutation, bold: true, size: 18, font: "Inter", color: "0A0A0A" })
            ]
          }),
          new Paragraph({
            spacing: { after: 100, line: 260 },
            children: [
              new TextRun({ text: INTRO_PARAGRAPHS[0], size: 17, font: "Inter", color: "262626" })
            ]
          }),
          new Paragraph({
            spacing: { after: 150, line: 260 },
            children: [
              new TextRun({ text: `Commonly (${SITE_URL})`, bold: true, size: 17, font: "Inter", color: "0A0A0A" }),
              new TextRun({
                text: INTRO_PARAGRAPHS[1].slice(`Commonly (${SITE_URL})`.length),
                size: 17,
                font: "Inter",
                color: "262626"
              })
            ]
          }),
          new Paragraph({
            spacing: { before: 80, after: 60 },
            border: {
              bottom: { color: "171717", space: 4, style: BorderStyle.SINGLE, size: 6 }
            },
            children: [
              new TextRun({ text: "CORE PLATFORM CAPABILITIES", bold: true, size: 15, font: "Inter", color: "0A0A0A" })
            ]
          }),
          ...CAPABILITIES.map(
            (c, idx) => new Paragraph({
              spacing: { before: 55, after: 55, line: 220 },
              border: idx < CAPABILITIES.length - 1 ? { bottom: { color: "E5E5E5", space: 4, style: BorderStyle.SINGLE, size: 3 } } : { bottom: { color: "D4D4D4", space: 6, style: BorderStyle.SINGLE, size: 4 } },
              children: [
                new TextRun({ text: `${c.numeral}    `, bold: true, size: 16, font: "Inter", color: "666666" }),
                new TextRun({ text: `${c.title}
`, bold: true, size: 16, font: "Inter", color: "0A0A0A" }),
                new TextRun({ text: `       ${c.body}`, size: 15, font: "Inter", color: "333333" })
              ]
            })
          ),
          new Paragraph({
            spacing: { before: 120, after: 140, line: 240 },
            children: [new TextRun({ text: CLOSING_LINE, size: 16, font: "Inter", color: "262626" })]
          }),
          new Paragraph({
            spacing: { after: 200 },
            border: {
              top: { color: "171717", space: 8, style: BorderStyle.SINGLE, size: 6 }
            },
            children: [
              new TextRun({ text: "With respect and best regards,", size: 16, font: "Inter", color: "262626" })
            ]
          }),
          new Paragraph({
            spacing: { after: 20 },
            children: [new TextRun({ text: founderName, bold: true, size: 20, font: "Inter", color: "0A0A0A" })]
          }),
          new Paragraph({
            spacing: { after: 20 },
            children: [new TextRun({ text: "Founder, Commonly", size: 16, font: "Inter", color: "666666" })]
          }),
          new Paragraph({
            spacing: { after: 120 },
            children: [new TextRun({ text: `${SITE_URL}  \xB7  ${BRAND_EMAIL}`, size: 15, font: "Inter", color: "666666" })]
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            border: {
              top: { color: "D4D4D4", space: 6, style: BorderStyle.SINGLE, size: 4 }
            },
            children: [
              new TextRun({ text: `${BRAND_NAME}   \xB7   ${SITE_URL}   \xB7   ${BRAND_EMAIL}`, size: 13, font: "Inter", color: "737373" })
            ]
          })
        ]
      }
    ]
  });
  return Packer.toBuffer(doc);
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path2.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var IS_PROD = process.env.NODE_ENV === "production";
var SERVE_STATIC = process.env.SERVE_STATIC !== "false";
var ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS ?? "").split(",").map((origin) => origin.trim().replace(/\/+$/, "")).filter(Boolean)
);
var VALID_TOOL_IDS = /* @__PURE__ */ new Set([
  "form-scholarship",
  "form-pdf-upload",
  "form-autofill-assistant",
  "biz-invoice",
  "biz-proposal",
  "biz-bug-report",
  "biz-meeting-notes",
  "biz-nda-explainer",
  "biz-release-checklist",
  "biz-prd",
  "biz-support-reply",
  "biz-hr-docs",
  "biz-sop",
  "biz-security-policy",
  "biz-vendor-eval",
  "tool-image-to-pdf",
  "tool-pdf-merge",
  "tool-pdf-compress",
  "tool-image-resize",
  "tool-scam-check",
  "doc-application-letter",
  "doc-cover-letter",
  "doc-resume",
  "help-complaint-letter",
  "help-bill-explainer",
  "none"
]);
function getGeminiClient3() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI3({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
function sanitizeText(value, maxLen) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxLen);
}
function withTimeout3(promise, ms = 25e3) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Gemini request timed out")), ms);
    promise.then((val) => {
      clearTimeout(timer);
      resolve(val);
    }).catch((err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}
function stripJsonFences2(raw) {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}
function describeGeminiError(err) {
  const raw = err instanceof Error ? err.message : String(err || "");
  const lower = raw.toLowerCase();
  if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403")) {
    return {
      status: 502,
      message: "AI key was rejected by the provider. Check GEMINI_API_KEY in Settings > Secrets."
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      message: "AI quota limit reached right now. Please wait a moment and try again."
    };
  }
  if (lower.includes("timed out") || lower.includes("timeout")) {
    return {
      status: 504,
      message: "Commonly AI took too long to respond. Please try again in a moment."
    };
  }
  return {
    status: 502,
    message: "Commonly AI hit a temporary error. Please try again in a moment."
  };
}
async function runGeminiWithFallback(ai, params, options = {}) {
  const primaryTimeoutMs = options.primaryTimeoutMs ?? 15e3;
  const fallbackTimeoutMs = options.fallbackTimeoutMs ?? 2e4;
  const primaryModel = params.model;
  const fallbackModel = options.fallbackModel ?? (primaryModel === "gemini-helium" ? "gemini-3.5-flash-lite" : "gemini-helium");
  const fallbackThinkingLevel = options.fallbackThinkingLevel ?? (fallbackModel === "gemini-helium" ? "low" : "minimal");
  try {
    const interaction = await withTimeout3(
      ai.interactions.create({ ...params, stream: false, store: false }),
      primaryTimeoutMs
    );
    return { interaction: { output_text: interaction.output_text }, model: primaryModel };
  } catch (primaryErr) {
    console.warn(
      `Gemini primary model (${primaryModel}) failed, retrying with ${fallbackModel}:`,
      primaryErr instanceof Error ? primaryErr.message : primaryErr
    );
    const interaction = await withTimeout3(
      ai.interactions.create({
        ...params,
        model: fallbackModel,
        generation_config: {
          ...params.generation_config ?? {},
          thinking_level: fallbackThinkingLevel
        },
        stream: false,
        store: false
      }),
      fallbackTimeoutMs
    );
    return { interaction: { output_text: interaction.output_text }, model: fallbackModel };
  }
}
function keywordRouteProblem(query, note) {
  const q = query.toLowerCase();
  if (/\b(auto[- ]?fill|on my behalf|behalf of|fill.*for me|form assistant|solve.*form|fill out.*form|autofill)\b/.test(q)) {
    return {
      category: "Smart Form Assistant",
      tool: "form-autofill-assistant",
      title: "Form Auto-Fill Assistant",
      summary: "Paste any form fields or upload a fillable PDF. Using your saved non-sensitive profile, Commonly drafts answers for you, flags sensitive fields to leave blank, and exports the filled copy.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(client invoice|tax invoice|gst invoice|make.*invoice|create.*invoice|billing invoice|freelance invoice)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-invoice",
      title: "Client Invoice Builder",
      summary: "Create itemized client invoices with tax, discount, multi-currency totals, live preview, and A4 PDF export.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(proposal|sow|statement of work|project scope|client pitch|quotation|estimate)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-proposal",
      title: "Proposal & SOW Builder",
      summary: "Turn a project brief into a structured client proposal or statement of work with deliverables, timeline, and A4 PDF export.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(bug report|qa ticket|incident|postmortem|root cause|issue report|crash report)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-bug-report",
      title: "Bug Report & Incident Postmortem",
      summary: "Standardize QA bug tickets or incident postmortems and copy as Markdown or download as A4 PDF.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(meeting notes|minutes|action items|mom|standup notes|transcript|summarize meeting)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-meeting-notes",
      title: "Meeting Notes & Action Items",
      summary: "Paste raw meeting notes to extract a clear summary, decisions, action items, and open questions.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(nda|contract|agreement|msa|sla|clause|non[- ]?disclosure|terms review)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-nda-explainer",
      title: "NDA & Contract Explainer",
      summary: "Break down legal clauses from an NDA, freelance agreement, or SLA into plain everyday language.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(release checklist|launch checklist|deployment checklist|ship checklist|qa checklist|go live)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-release-checklist",
      title: "Software Release Checklist",
      summary: "Interactive pre-launch checklist covering QA, security, backups, monitoring, docs, and rollback steps.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(prd|product spec|api spec|feature spec|requirements doc|user stor|technical spec|architecture brief)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-prd",
      title: "PRD & API Spec Brief",
      summary: "Convert a rough feature idea into a structured Product Requirements Document with user stories, acceptance criteria, API notes, and edge cases.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(support reply|customer reply|escalation|angry customer|sla breach|outage update|client apology|ticket reply|refund reply)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-support-reply",
      title: "Support & Escalation Reply",
      summary: "Draft calm, clear responses for customer complaints, delays, billing disputes, or outage updates.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(job description|jd\b|offer letter|hiring|experience letter|internship certificate|relieving letter|onboarding letter|hr doc)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-hr-docs",
      title: "Hiring & HR Document Pack",
      summary: "Create job descriptions, offer letters, internship certificates, and experience letters for any company role.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(sop\b|standard operating procedure|runbook|playbook|process doc|workflow doc|onboarding guide|company policy doc)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-sop",
      title: "SOP & Process Builder",
      summary: "Document repeatable company processes with owner, prerequisites, numbered steps, quality checks, and escalation path.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(security policy|incident response|privacy policy|acceptable use|data protection|compliance|security plan|gdpr|dpdp)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-security-policy",
      title: "Security & Privacy Policy Kit",
      summary: "Draft baseline security incident plans, employee acceptable use notes, or privacy summaries (guidance only).",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(vendor|supplier|compare saas|compare tools|procurement|evaluate software|decision matrix|build vs buy)\b/.test(q)) {
    return {
      category: "Business & Tech",
      tool: "biz-vendor-eval",
      title: "Vendor & Cost Comparison Matrix",
      summary: "Score SaaS tools, cloud providers, or suppliers side-by-side across cost, security, reliability, and support.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(scholarship|stipend|fellowship|tuition aid|fee waiver|nsp)\b/.test(q)) {
    return {
      category: "Scholarship",
      tool: "form-scholarship",
      title: "Scholarship application letter",
      summary: "A guided 10-step builder that collects your academic details, validates them, and creates a ready-to-download A4 PDF letter.",
      followUps: [
        {
          id: "scholarshipName",
          question: "Which scholarship are you applying for?",
          placeholder: "e.g. Post Matric Scholarship 2026",
          type: "text"
        },
        {
          id: "institution",
          question: "What is the name of your school, college, or university?",
          placeholder: "e.g. Government Science College",
          type: "text"
        }
      ],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(explain.*form|blank pdf|fill.*pdf|fillable|acroform|pdf form|explain.*field|simple language)\b/.test(q) || q.includes("pdf") && /\b(fill|form|explain|understand)\b/.test(q)) {
    return {
      category: "Smart Form Assistant",
      tool: "form-pdf-upload",
      title: "Upload & fill a blank PDF form",
      summary: "Upload a fillable PDF in your browser. Commonly reads the fields, explains each one in simple language, and generates a filled copy.",
      followUps: [
        {
          id: "formPurpose",
          question: "What kind of PDF form do you have?",
          placeholder: "e.g. Admission form, bank request, hostel form",
          type: "text"
        }
      ],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(image to pdf|photo to pdf|jpg to pdf|png to pdf|convert.*image.*pdf|picture.*pdf)\b/.test(q) || q.includes("image") && q.includes("pdf")) {
    return {
      category: "Browser File Tools",
      tool: "tool-image-to-pdf",
      title: "Image to PDF",
      summary: "Combine one or more JPG or PNG images into a clean PDF directly inside your browser without uploading files.",
      followUps: [
        {
          id: "pageSize",
          question: "Which page format do you prefer?",
          placeholder: "Select page format",
          type: "select",
          options: ["A4 standard", "Fit to image size"]
        }
      ],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(merge|combine|join)\b/.test(q) && q.includes("pdf")) {
    return {
      category: "Browser File Tools",
      tool: "tool-pdf-merge",
      title: "Merge PDFs",
      summary: "Combine two or more PDF files in the exact order you choose, processed completely in your browser.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(compress|reduce|smaller|shrink|size)\b/.test(q) && q.includes("pdf")) {
    return {
      category: "Browser File Tools",
      tool: "tool-pdf-compress",
      title: "Compress PDF",
      summary: "Optimize PDF structure locally in your browser to reduce file size where redundant objects exist.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(scam\s*check|scam|scammer|fraud|fraudulent|phishing|dhoka|dhokha|thagi|farzi)\b|\b(spam|fake|suspicious|nakli)\s+(sms|msg|message|whatsapp|link|kyc|otp)\b|\b(check|verify)\s+(this\s+)?(sms|whatsapp|suspicious)\s*(message|msg)?\b|फर्जी|धोखा|ठगी|स्कैम/i.test(
    q
  )) {
    return {
      category: "Browser Safety Tools",
      tool: "tool-scam-check",
      title: "ScamCheck",
      summary: "Open ScamCheck to paste the suspicious SMS or WhatsApp message and check it privately on your device.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(resize|dimension|shrink|crop|scale|kb|mb)\b/.test(q) && /\b(image|photo|picture|jpg|png)\b/.test(q)) {
    return {
      category: "Browser File Tools",
      tool: "tool-image-resize",
      title: "Image Resize",
      summary: "Resize JPG or PNG dimensions and adjust export quality locally in your browser.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(resume|cv|biodata|curriculum vitae|internship resume)\b/.test(q)) {
    return {
      category: "Documents",
      tool: "doc-resume",
      title: "Resume Builder",
      summary: "Build a clean, monochrome one- or two-page resume with live preview and instant A4 PDF export.",
      followUps: [
        {
          id: "targetRole",
          question: "What internship or role are you targeting?",
          placeholder: "e.g. Software Engineering Intern",
          type: "text"
        }
      ],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(cover letter|job letter|internship letter)\b/.test(q)) {
    return {
      category: "Documents",
      tool: "doc-cover-letter",
      title: "Cover Letter Builder",
      summary: "Draft a clear, structured cover letter tailored to a role and download it as an A4 PDF.",
      followUps: [
        {
          id: "roleTitle",
          question: "Which role or internship are you applying to?",
          placeholder: "e.g. Operations Associate",
          type: "text"
        },
        {
          id: "companyName",
          question: "What is the company or organisation name?",
          placeholder: "e.g. Acme Systems",
          type: "text"
        }
      ],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(application letter|leave letter|bonafide|permission letter|request letter|admission letter|formal letter)\b/.test(q)) {
    return {
      category: "Documents",
      tool: "doc-application-letter",
      title: "Application Letter Builder",
      summary: "Write a formal application or request letter for a college, employer, or office and export it as an A4 PDF.",
      followUps: [
        {
          id: "recipient",
          question: "Who is the letter addressed to?",
          placeholder: "e.g. The Principal / HR Manager",
          type: "text"
        },
        {
          id: "subject",
          question: "What is the main subject of your application?",
          placeholder: "e.g. Request for bonafide certificate",
          type: "text"
        }
      ],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(complaint|refund|warranty|defective|damaged|return|cancel|dispute|chargeback|consumer)\b/.test(q)) {
    return {
      category: "Everyday Help",
      tool: "help-complaint-letter",
      title: "Complaint, Refund & Warranty Letter Drafts",
      summary: "Prepare a structured complaint, refund request, or warranty claim letter with clear facts and requested resolution.",
      followUps: [
        {
          id: "letterType",
          question: "Which kind of draft do you need?",
          placeholder: "Select draft type",
          type: "select",
          options: ["Refund Request", "Consumer Complaint", "Warranty Claim"]
        },
        {
          id: "company",
          question: "Which company or seller is this addressed to?",
          placeholder: "e.g. Online Store Support",
          type: "text"
        }
      ],
      matched: true,
      mode: "fallback",
      note
    };
  }
  if (/\b(bill|invoice|receipt|statement|electricity|water|phone|fee notice|challan|notice|explain.*bill)\b/.test(q)) {
    return {
      category: "Everyday Help",
      tool: "help-bill-explainer",
      title: "Bill & Notice Explainer",
      summary: "Paste text from a bill or notice to get a plain-language breakdown of charges, due dates, and practical next steps.",
      followUps: [],
      matched: true,
      mode: "fallback",
      note
    };
  }
  return {
    category: "Unmatched",
    tool: "none",
    title: "No exact tool found for that request",
    summary: "Commonly only routes to tools that work end-to-end. Your request does not match our current forms, documents, file tools, or everyday help templates.",
    followUps: [],
    matched: false,
    mode: "fallback",
    note
  };
}
function humanizeFieldName(name) {
  const cleaned = name.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\s+/g, " ").trim();
  const label = cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : "Form field";
  return {
    label,
    help: `Enter the value requested for "${label}" as shown on your supporting documents.`
  };
}
function localExplainBill(text2, note) {
  const lines = text2.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const amountMatches = text2.match(/(?:₹|Rs\.?|INR|\$|USD|EUR|€)\s?[\d,]+(?:\.\d{1,2})?/gi) ?? [];
  const dateMatches = text2.match(
    /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4})\b/gi
  ) ?? [];
  const lineItems = lines.filter((line) => /\d/.test(line) && line.length <= 120).slice(0, 8);
  const actionSteps = [
    "Verify the account number, billing period, and total payable figure against your previous bill.",
    dateMatches.length > 0 ? `Check the highlighted dates (${dateMatches.slice(0, 3).join(", ")}) to confirm the payment due date.` : "Confirm the payment due date directly on the original statement before paying.",
    "Keep a copy of the payment receipt or transaction reference after settling the bill."
  ];
  const cautions = [
    "Check for late fees, arrears, or one-time adjustments that may differ from your usual charges.",
    "If a charge looks unfamiliar, contact the billing provider using their official customer support number."
  ];
  const summaryParts = [];
  summaryParts.push(`Found ${lines.length} readable lines in the pasted notice.`);
  if (amountMatches.length > 0) {
    summaryParts.push(`Detected monetary amounts: ${Array.from(new Set(amountMatches)).slice(0, 5).join(", ")}.`);
  }
  if (dateMatches.length > 0) {
    summaryParts.push(`Detected dates: ${Array.from(new Set(dateMatches)).slice(0, 4).join(", ")}.`);
  }
  return {
    summary: summaryParts.join(" "),
    lineItems: lineItems.length > 0 ? lineItems : lines.slice(0, 5),
    actionSteps,
    cautions,
    disclaimer: "Guidance only \u2014 not legal, financial, or official advice.",
    mode: "fallback",
    note
  };
}
async function createServer() {
  const app = express2();
  app.disable("x-powered-by");
  const rawTrustProxy = Number.parseInt(String(process.env.TRUST_PROXY_HOPS ?? "1").trim(), 10);
  const trustProxyHops = Number.isFinite(rawTrustProxy) && rawTrustProxy >= 0 && rawTrustProxy <= 5 ? rawTrustProxy : 1;
  app.set("trust proxy", trustProxyHops);
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    res.setHeader("X-XSS-Protection", "0");
    res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com https://www.google.com https://www.recaptcha.net",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' https: wss:",
        "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com https://www.recaptcha.net",
        "object-src 'none'",
        "base-uri 'self'"
      ].join("; ")
    );
    if (IS_PROD) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
  });
  app.get("/healthz", (_req, res) => {
    res.json({ status: "ok", service: "commonly-api" });
  });
  const ALLOWED_POSTERS = /* @__PURE__ */ new Set(["day1", "day2", "day4", "day5", "day6", "day7"]);
  app.get("/api/posters/:day", (req, res) => {
    const day = String(req.params.day || "").toLowerCase();
    if (!ALLOWED_POSTERS.has(day)) {
      res.status(404).json({ error: "Poster not found." });
      return;
    }
    const format = req.query.format === "jpg" ? "jpg" : "png";
    const fileName = `commonly-${day}-poster.${format}`;
    const candidates = [
      path2.resolve(__dirname, "public", fileName),
      path2.resolve(__dirname, "dist", fileName)
    ];
    const target = candidates.find((p) => fs2.existsSync(p));
    if (!target) {
      res.status(404).json({ error: "Poster file not found." });
      return;
    }
    res.setHeader("Content-Type", format === "png" ? "image/png" : "image/jpeg");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.sendFile(target);
  });
  let cachedLogoBytes;
  const getLetterLogoBytes = () => {
    if (cachedLogoBytes) return cachedLogoBytes;
    const candidates = [
      path2.resolve(__dirname, "public", "commonly-logo-mark.png"),
      path2.resolve(__dirname, "dist", "commonly-logo-mark.png")
    ];
    const target = candidates.find((p) => fs2.existsSync(p));
    if (target) {
      cachedLogoBytes = fs2.readFileSync(target);
    }
    return cachedLogoBytes;
  };
  app.get("/api/letter/pdf", async (req, res) => {
    try {
      const pdfBytes = await generateLetterPdfBytes({
        founderName: typeof req.query.founder === "string" ? req.query.founder : void 0,
        recipient: typeof req.query.to === "string" ? req.query.to : void 0,
        salutation: typeof req.query.opening === "string" ? req.query.opening : void 0,
        logoBytes: getLetterLogoBytes()
      });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", 'attachment; filename="commonly-official-letter.pdf"');
      res.setHeader("Cache-Control", "no-store");
      res.send(Buffer.from(pdfBytes));
    } catch (err) {
      console.error("Letter PDF generation error:", err);
      res.status(500).json({ error: "Could not generate PDF letter." });
    }
  });
  app.get("/api/letter/docx", async (req, res) => {
    try {
      const buffer = await generateLetterDocxBuffer({
        founderName: typeof req.query.founder === "string" ? req.query.founder : void 0,
        recipient: typeof req.query.to === "string" ? req.query.to : void 0,
        salutation: typeof req.query.opening === "string" ? req.query.opening : void 0,
        logoBytes: getLetterLogoBytes()
      });
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      res.setHeader("Content-Disposition", 'attachment; filename="commonly-official-letter.docx"');
      res.setHeader("Cache-Control", "no-store");
      res.send(buffer);
    } catch (err) {
      console.error("Letter DOCX generation error:", err);
      res.status(500).json({ error: "Could not generate DOCX letter." });
    }
  });
  app.use((req, res, next) => {
    const rawOrigin = req.headers.origin;
    if (!rawOrigin) {
      next();
      return;
    }
    const normalizedOrigin = rawOrigin.replace(/\/+$/, "");
    if (ALLOWED_ORIGINS.has(normalizedOrigin)) {
      res.setHeader("Access-Control-Allow-Origin", normalizedOrigin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,PUT,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization,Content-Type,X-Org-Id");
      res.setHeader("Access-Control-Max-Age", "600");
      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
      next();
      return;
    }
    if (req.method === "OPTIONS" && req.path.startsWith("/api")) {
      res.status(403).json({ error: "Origin not allowed by CORS policy." });
      return;
    }
    next();
  });
  const rateHits = /* @__PURE__ */ new Map();
  const PUBLIC_AI_ROUTE_PATTERN = /^\/api\/(problem-finder|explain-bill|explain-pdf-fields|company-draft|auto-fill-form|assistant\/chat)\b/;
  app.use("/api", async (req, res, next) => {
    const key = req.ip || "unknown";
    const now = Date.now();
    const recent = (rateHits.get(key) ?? []).filter((t) => now - t < 6e4);
    if (recent.length >= 180) {
      res.status(429).json({ error: "Too many API requests. Please wait a moment and try again." });
      return;
    }
    recent.push(now);
    rateHits.set(key, recent);
    if (rateHits.size > 5e3) rateHits.clear();
    if (PUBLIC_AI_ROUTE_PATTERN.test(req.originalUrl)) {
      const outcome = await defaultFairUseLimiter.consumeAiQuota({ ip: key });
      if (!outcome.allowed) {
        res.setHeader("Retry-After", String(outcome.retryAfterSeconds));
        res.status(429).json({
          error: outcome.reason || "Too many AI requests. Please wait a minute and try again.",
          limitScope: outcome.scope
        });
        return;
      }
    }
    next();
  });
  app.use("/api/integrations/github", createGitHubWebhookRouter());
  app.use("/api/security", createSecurityApiRouter());
  app.use("/api/internal", createInternalWorkerRouter());
  app.use(express2.json({ limit: "64kb" }));
  app.post("/api/problem-finder", async (req, res) => {
    const query = sanitizeText(req.body?.query, 1e3);
    if (!query || query.length < 3) {
      res.status(400).json({ error: "Please describe what you need help with (at least 3 characters)." });
      return;
    }
    const ai = getGeminiClient3();
    if (!ai) {
      res.json(keywordRouteProblem(query, "AI routing not configured"));
      return;
    }
    try {
      const systemInstruction = `You are the request classifier for COMMONLY, an everyday problem-solving web app.
Classify the user's request into ONLY ONE of these exact working tools. Never invent tools or URLs.
Available tools:
- "form-scholarship": Scholarship application letter (guided 10-step builder with A4 PDF export).
- "form-pdf-upload": Upload & fill a blank fillable PDF form with plain-language field help.
- "form-autofill-assistant": Auto-fill forms on the user's behalf from their non-sensitive saved profile (pasted fields or fillable PDF), flagging sensitive fields to keep blank.
- "biz-invoice": Client / GST / tax invoice builder with A4 PDF export.
- "biz-proposal": Software project proposal & Statement of Work (SOW) generator.
- "biz-bug-report": QA bug report & incident postmortem builder (Markdown / PDF).
- "biz-meeting-notes": Turn raw meeting notes into summary, decisions, and action items.
- "biz-nda-explainer": Plain-language explainer for NDA, SLA, or contract clauses.
- "biz-release-checklist": Interactive software launch & deployment checklist.
- "biz-prd": Product Requirements Document (PRD) & API specification brief builder.
- "biz-support-reply": Calm customer support, SLA breach, billing dispute, or outage update reply writer.
- "biz-hr-docs": Hiring & HR document generator (job description, offer letter, internship/experience letter).
- "biz-sop": Standard Operating Procedure (SOP) & team runbook builder.
- "biz-security-policy": Baseline security incident response plan, acceptable use note, or privacy policy summary.
- "biz-vendor-eval": Weighted vendor, SaaS, or supplier comparison decision matrix.
- "tool-image-to-pdf": Convert JPG/PNG images into a PDF locally in the browser.
- "tool-pdf-merge": Combine multiple PDF files in the browser.
- "tool-pdf-compress": Optimize/compress a PDF file in the browser.
- "tool-image-resize": Resize JPG/PNG image dimensions and quality in the browser.
- "tool-scam-check": Check suspicious SMS or WhatsApp messages privately on the user's device for common scam warning signs (English and Hindi).
- "doc-application-letter": Formal application or request letter builder (A4 PDF).
- "doc-cover-letter": Job or internship cover letter builder (A4 PDF).
- "doc-resume": Editable resume builder (A4 PDF).
- "help-complaint-letter": Complaint, refund request, or warranty claim letter draft.
- "help-bill-explainer": Plain-language explainer for pasted utility bills, invoices, or notices.
- "none": Use when the request is outside all tools above (e.g., medical diagnosis, coding, legal representation, filing taxes, booking travel, etc.).

Return up to 2 short, practical follow-up questions only if helpful to pre-fill the matched tool (otherwise return an empty array). For "tool-scam-check", always return an empty followUps array so users paste the message privately on the ScamCheck page.`;
      const { interaction } = await runGeminiWithFallback(
        ai,
        {
          model: "gemini-3.5-flash-lite",
          input: query,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: "minimal" },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                category: { type: "string" },
                tool: {
                  type: "string",
                  enum: [
                    "form-scholarship",
                    "form-pdf-upload",
                    "form-autofill-assistant",
                    "biz-invoice",
                    "biz-proposal",
                    "biz-bug-report",
                    "biz-meeting-notes",
                    "biz-nda-explainer",
                    "biz-release-checklist",
                    "biz-prd",
                    "biz-support-reply",
                    "biz-hr-docs",
                    "biz-sop",
                    "biz-security-policy",
                    "biz-vendor-eval",
                    "tool-image-to-pdf",
                    "tool-pdf-merge",
                    "tool-pdf-compress",
                    "tool-image-resize",
                    "tool-scam-check",
                    "doc-application-letter",
                    "doc-cover-letter",
                    "doc-resume",
                    "help-complaint-letter",
                    "help-bill-explainer",
                    "none"
                  ]
                },
                title: { type: "string" },
                summary: { type: "string" },
                followUps: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      question: { type: "string" },
                      placeholder: { type: "string" },
                      type: { type: "string", enum: ["text", "textarea", "select"] },
                      options: { type: "array", items: { type: "string" } }
                    },
                    required: ["id", "question", "placeholder", "type"]
                  }
                }
              },
              required: ["category", "tool", "title", "summary", "followUps"]
            }
          }
        },
        { primaryTimeoutMs: 1e4, fallbackTimeoutMs: 12e3 }
      );
      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.json(keywordRouteProblem(query, "AI routing returned an empty response \u2014 using instant browser routing"));
        return;
      }
      const parsed = JSON.parse(stripJsonFences2(rawText));
      const toolId = VALID_TOOL_IDS.has(parsed.tool) ? parsed.tool : "none";
      const followUps = toolId === "tool-scam-check" ? [] : Array.isArray(parsed.followUps) ? parsed.followUps.slice(0, 3).map((q, idx) => ({
        id: sanitizeText(q.id, 40) || `q_${idx}`,
        question: sanitizeText(q.question, 160),
        placeholder: sanitizeText(q.placeholder, 100),
        type: q.type === "select" ? "select" : q.type === "textarea" ? "textarea" : "text",
        options: Array.isArray(q.options) ? q.options.slice(0, 6).map((o) => sanitizeText(o, 60)) : void 0
      })) : [];
      res.json({
        category: sanitizeText(parsed.category, 60) || "General",
        tool: toolId,
        title: sanitizeText(parsed.title, 120) || "Recommended solution",
        summary: sanitizeText(parsed.summary, 320) || "",
        followUps,
        matched: toolId !== "none",
        mode: "ai"
      });
    } catch (err) {
      console.error("problem-finder AI error:", err instanceof Error ? err.message : err);
      res.json(keywordRouteProblem(query, "AI routing temporarily busy \u2014 using instant browser routing."));
    }
  });
  app.post("/api/explain-pdf-fields", async (req, res) => {
    const rawFields = req.body?.fields;
    if (!Array.isArray(rawFields) || rawFields.length === 0) {
      res.status(400).json({ error: "No PDF form field metadata was provided." });
      return;
    }
    const fields = rawFields.slice(0, 80).map((f) => ({
      name: sanitizeText(f?.name, 120),
      type: sanitizeText(f?.type, 40) || "text",
      options: Array.isArray(f?.options) ? f.options.slice(0, 20).map((o) => sanitizeText(o, 60)).filter(Boolean) : void 0
    }));
    const ai = getGeminiClient3();
    if (!ai) {
      res.json({
        mode: "fallback",
        note: "AI field explanation not configured \u2014 showing readable field labels.",
        explanations: fields.map((f) => ({
          name: f.name,
          ...humanizeFieldName(f.name)
        }))
      });
      return;
    }
    try {
      const { interaction } = await runGeminiWithFallback(ai, {
        model: "gemini-helium",
        input: JSON.stringify(fields),
        system_instruction: "You explain PDF AcroForm field names in plain, simple everyday English so anyone can fill them accurately. Never ask for passwords, OTPs, PINs, or payment card numbers; if a field looks sensitive, warn the user to leave it blank or verify on the official portal. Return one entry per field name.",
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              explanations: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    label: { type: "string" },
                    help: { type: "string" },
                    example: { type: "string" }
                  },
                  required: ["name", "label", "help"]
                }
              }
            },
            required: ["explanations"]
          }
        }
      });
      const parsed = JSON.parse(stripJsonFences2(interaction.output_text?.trim() || "{}"));
      const byName = /* @__PURE__ */ new Map();
      for (const item of parsed.explanations ?? []) {
        if (item?.name) {
          byName.set(item.name, {
            name: item.name,
            label: sanitizeText(item.label, 100) || humanizeFieldName(item.name).label,
            help: sanitizeText(item.help, 240) || humanizeFieldName(item.name).help,
            example: item.example ? sanitizeText(item.example, 80) : void 0
          });
        }
      }
      res.json({
        mode: "ai",
        explanations: fields.map((f) => byName.get(f.name) ?? { name: f.name, ...humanizeFieldName(f.name) })
      });
    } catch (err) {
      console.error("explain-pdf-fields AI error:", err instanceof Error ? err.message : err);
      res.json({
        mode: "fallback",
        note: "AI field explanation was temporarily slow \u2014 showing readable field labels.",
        explanations: fields.map((f) => ({
          name: f.name,
          ...humanizeFieldName(f.name)
        }))
      });
    }
  });
  app.post("/api/explain-bill", async (req, res) => {
    const text2 = sanitizeText(req.body?.text, 6e3);
    if (!text2 || text2.length < 15) {
      res.status(400).json({ error: "Please paste at least 15 characters from your bill or notice." });
      return;
    }
    const ai = getGeminiClient3();
    if (!ai) {
      res.json(localExplainBill(text2, "AI explainer not configured \u2014 showing local text breakdown."));
      return;
    }
    try {
      const { interaction } = await runGeminiWithFallback(ai, {
        model: "gemini-helium",
        input: text2,
        system_instruction: "Explain the pasted utility bill, invoice, fee notice, or official notice in clear, plain everyday language. Extract key charges/line items, important dates or action steps, and things to double-check. Keep tone calm and practical. Do not give legal or financial advice; include a short guidance-only disclaimer.",
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: { type: "string" },
              lineItems: { type: "array", items: { type: "string" } },
              actionSteps: { type: "array", items: { type: "string" } },
              cautions: { type: "array", items: { type: "string" } },
              disclaimer: { type: "string" }
            },
            required: ["summary", "lineItems", "actionSteps", "cautions", "disclaimer"]
          }
        }
      });
      const parsed = JSON.parse(stripJsonFences2(interaction.output_text?.trim() || "{}"));
      res.json({
        summary: sanitizeText(parsed.summary, 600) || "Plain-language summary generated.",
        lineItems: Array.isArray(parsed.lineItems) ? parsed.lineItems.slice(0, 12).map((s) => sanitizeText(s, 180)).filter(Boolean) : [],
        actionSteps: Array.isArray(parsed.actionSteps) ? parsed.actionSteps.slice(0, 8).map((s) => sanitizeText(s, 200)).filter(Boolean) : [],
        cautions: Array.isArray(parsed.cautions) ? parsed.cautions.slice(0, 6).map((s) => sanitizeText(s, 200)).filter(Boolean) : [],
        disclaimer: sanitizeText(parsed.disclaimer, 180) || "Guidance only \u2014 not legal, financial, or official advice.",
        mode: "ai"
      });
    } catch (err) {
      console.error("explain-bill AI error:", err instanceof Error ? err.message : err);
      res.json(localExplainBill(text2, "AI explainer was temporarily unavailable \u2014 showing local text breakdown."));
    }
  });
  const SENSITIVE_FIELD_RE = /\b(password|passcode|otp|pin|cvv|cvc|card\s*number|credit\s*card|debit\s*card|bank\s*account|ifsc|routing\s*number|aadhaar|aadhar|pan\s*number|ssn|social\s*security|passport\s*number|driver'?s?\s*licen[cs]e|secret|api\s*key|token|signature)\b/i;
  function localAutoFillField(fieldName, profile, goalNote) {
    if (SENSITIVE_FIELD_RE.test(fieldName)) {
      return {
        value: "",
        reason: "Sensitive field detected. Leave blank here and enter it directly only on the official portal.",
        status: "sensitive"
      };
    }
    const f = fieldName.toLowerCase();
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    if (/\b(full\s*name|applicant\s*name|student\s*name|candidate|contact\s*name|your\s*name|name)\b/.test(f) && !/\b(company|school|college|university|institution|project|scholarship|course|manager|father|mother|parent)\b/.test(f)) {
      return profile.fullName ? { value: profile.fullName, reason: "Matched from your saved Full Name.", status: "filled" } : { value: "", reason: "Add your Full Name to your profile to auto-fill.", status: "needs_review" };
    }
    if (/\b(first\s*name|given\s*name)\b/.test(f)) {
      const first = profile.fullName.split(/\s+/)[0] || "";
      return first ? { value: first, reason: "Extracted first name from your profile.", status: "filled" } : { value: "", reason: "Add your Full Name to your profile.", status: "needs_review" };
    }
    if (/\b(last\s*name|surname|family\s*name)\b/.test(f)) {
      const parts = profile.fullName.split(/\s+/);
      const last = parts.length > 1 ? parts.slice(1).join(" ") : "";
      return last ? { value: last, reason: "Extracted last name from your profile.", status: "filled" } : { value: "", reason: "Add your last name in your profile.", status: "needs_review" };
    }
    if (/\b(e-?mail|mail\s*id)\b/.test(f)) {
      return profile.email ? { value: profile.email, reason: "Matched from your saved Email.", status: "filled" } : { value: "", reason: "Add your Email in your profile.", status: "needs_review" };
    }
    if (/\b(phone|mobile|contact\s*number|tel|whatsapp|cell)\b/.test(f)) {
      return profile.phone ? { value: profile.phone, reason: "Matched from your saved Phone.", status: "filled" } : { value: "", reason: "Add your Phone number in your profile.", status: "needs_review" };
    }
    if (/\b(dob|date\s*of\s*birth|birth\s*date|birthday)\b/.test(f)) {
      return profile.dob ? { value: profile.dob, reason: "Matched from your saved Date of Birth.", status: "filled" } : { value: "", reason: "Enter your date of birth.", status: "needs_review" };
    }
    if (/\b(address|street|mailing|residence|location)\b/.test(f)) {
      const val = [profile.address, profile.city].filter(Boolean).join(", ");
      return val ? { value: val, reason: "Combined from your saved Address and City.", status: "filled" } : { value: "", reason: "Add your address or city in your profile.", status: "needs_review" };
    }
    if (/\b(city|town|district|state)\b/.test(f)) {
      return profile.city ? { value: profile.city, reason: "Matched from your saved City.", status: "filled" } : { value: "", reason: "Add your city in your profile.", status: "needs_review" };
    }
    if (/\b(company|organisation|organization|employer|vendor|agency|college|school|university|institution)\b/.test(f)) {
      return profile.organization ? { value: profile.organization, reason: "Matched from your saved Organization / College.", status: "filled" } : { value: "", reason: "Add your company or college name.", status: "needs_review" };
    }
    if (/\b(role|title|designation|position|course|program|degree|year|branch|department)\b/.test(f)) {
      return profile.roleOrCourse ? { value: profile.roleOrCourse, reason: "Matched from your saved Role / Course.", status: "filled" } : { value: "", reason: "Add your role or course.", status: "needs_review" };
    }
    if (/\b(education|qualification|academic|background|degree|gpa|cgpa|experience|skills)\b/.test(f)) {
      return profile.educationOrBackground ? { value: profile.educationOrBackground, reason: "Matched from your saved Background summary.", status: "filled" } : { value: "", reason: "Add your education or experience summary.", status: "needs_review" };
    }
    if (/\b(website|portfolio|linkedin|github|url|link)\b/.test(f)) {
      return profile.websiteOrPortfolio ? { value: profile.websiteOrPortfolio, reason: "Matched from your saved Portfolio / Website.", status: "filled" } : { value: "", reason: "Optional \u2014 add a portfolio or company URL.", status: "needs_review" };
    }
    if (/\b(gst|gstin|tax\s*id|ein|vat|business\s*reg)\b/.test(f)) {
      return profile.taxOrGst ? { value: profile.taxOrGst, reason: "Matched from your saved Business Tax / GST label.", status: "filled" } : { value: "", reason: "Enter your official business tax/GST ID only when required.", status: "needs_review" };
    }
    if (/\b(date|today|submission\s*date)\b/.test(f)) {
      return { value: today, reason: "Filled with today's date (YYYY-MM-DD).", status: "filled" };
    }
    if (/\b(reason|purpose|statement|bio|about|summary|description|message|cover|why|goal|objective|notes|comments|details)\b/.test(f)) {
      const drafted = goalNote || profile.bioOrPurpose;
      return drafted ? {
        value: drafted,
        reason: goalNote ? "Drafted from your form goal note. Please review before submitting." : "Drafted from your saved Bio / Purpose. Please review.",
        status: "needs_review"
      } : { value: "", reason: "Add a short goal note above so we can draft this answer.", status: "needs_review" };
    }
    if (/\b(subject|topic|title)\b/.test(f) && goalNote) {
      return {
        value: goalNote.slice(0, 120),
        reason: "Suggested from your form goal note.",
        status: "needs_review"
      };
    }
    return {
      value: "",
      reason: "Could not match this field automatically \u2014 please fill it in manually.",
      status: "needs_review"
    };
  }
  app.post("/api/auto-fill-form", async (req, res) => {
    const rawFields = req.body?.fields;
    if (!Array.isArray(rawFields) || rawFields.length === 0) {
      res.status(400).json({ error: "Please provide at least one form field to auto-fill." });
      return;
    }
    const fields = rawFields.slice(0, 60).map((f) => {
      if (typeof f === "string") return sanitizeText(f, 160);
      if (f && typeof f === "object" && "name" in f) {
        return sanitizeText(f.name, 160);
      }
      return "";
    }).filter(Boolean);
    if (fields.length === 0) {
      res.status(400).json({ error: "No valid form field labels were found." });
      return;
    }
    const p = req.body?.profile ?? {};
    const profile = {
      fullName: sanitizeText(p.fullName, 120),
      email: sanitizeText(p.email, 160),
      phone: sanitizeText(p.phone, 40),
      dob: sanitizeText(p.dob, 30),
      city: sanitizeText(p.city, 100),
      address: sanitizeText(p.address, 260),
      organization: sanitizeText(p.organization, 160),
      roleOrCourse: sanitizeText(p.roleOrCourse, 140),
      educationOrBackground: sanitizeText(p.educationOrBackground, 500),
      bioOrPurpose: sanitizeText(p.bioOrPurpose, 800),
      websiteOrPortfolio: sanitizeText(p.websiteOrPortfolio, 200),
      taxOrGst: sanitizeText(p.taxOrGst, 60)
    };
    const goalNote = sanitizeText(req.body?.goalNote, 800);
    const safeFields = fields.filter((name) => !SENSITIVE_FIELD_RE.test(name));
    const localMap = /* @__PURE__ */ new Map();
    for (const name of fields) {
      localMap.set(name, localAutoFillField(name, profile, goalNote));
    }
    const ai = getGeminiClient3();
    if (!ai || safeFields.length === 0) {
      res.json({
        mode: "fallback",
        note: ai ? "Sensitive fields were kept blank for your safety." : "Auto-filled locally using your saved profile and form goal.",
        results: fields.map((name) => ({ name, ...localMap.get(name) }))
      });
      return;
    }
    try {
      const { interaction } = await runGeminiWithFallback(ai, {
        model: "gemini-helium",
        input: JSON.stringify({
          formFields: safeFields,
          userProfile: profile,
          goalNote,
          today: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
        }),
        system_instruction: 'You are COMMONLY Form Auto-Fill Assistant. Draft accurate, concise answers to formFields strictly from userProfile and goalNote. NEVER invent facts, IDs, grades, salaries, dates, or legal claims that are not supported by userProfile or goalNote; if unknown, return empty value "" and status "needs_review" with a short plain-English reason. NEVER populate passwords, OTPs, PINs, card numbers, bank accounts, Aadhaar, PAN, SSN, or passport numbers (set status "sensitive" and value ""). Mark drafted prose answers (bio, purpose, message, reason) as "needs_review" so the user reviews them before submitting. Return one entry per field in formFields.',
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              results: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    value: { type: "string" },
                    reason: { type: "string" },
                    status: { type: "string", enum: ["filled", "needs_review", "sensitive"] }
                  },
                  required: ["name", "value", "reason", "status"]
                }
              }
            },
            required: ["results"]
          }
        }
      });
      const parsed = JSON.parse(stripJsonFences2(interaction.output_text?.trim() || "{}"));
      const aiMap = /* @__PURE__ */ new Map();
      for (const item of parsed.results ?? []) {
        if (!item?.name) continue;
        if (SENSITIVE_FIELD_RE.test(item.name) || item.status === "sensitive") {
          aiMap.set(item.name, {
            value: "",
            reason: "Sensitive field detected. Leave blank here and enter it directly on the official portal.",
            status: "sensitive"
          });
        } else {
          aiMap.set(item.name, {
            value: sanitizeText(item.value, 1500),
            reason: sanitizeText(item.reason, 220) || "Drafted from your profile.",
            status: item.status === "filled" && item.value ? "filled" : "needs_review"
          });
        }
      }
      res.json({
        mode: "ai",
        results: fields.map((name) => ({
          name,
          ...SENSITIVE_FIELD_RE.test(name) ? localMap.get(name) : aiMap.get(name) ?? localMap.get(name)
        }))
      });
    } catch (err) {
      console.error("auto-fill-form AI error:", err instanceof Error ? err.message : err);
      res.json({
        mode: "fallback",
        note: "AI was temporarily slow \u2014 auto-filled locally using your saved profile.",
        results: fields.map((name) => ({ name, ...localMap.get(name) }))
      });
    }
  });
  function localMeetingNotesExtract(text2) {
    const lines = text2.split(/\r?\n/).map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean);
    const actionItems = lines.filter(
      (l) => /\b(todo|action|will|needs? to|follow up|assign|due|by (mon|tue|wed|thu|fri|sat|sun|tomorrow|next)|deadline|owner|fix|ship|send|prepare|review)\b/i.test(l)
    );
    const decisions = lines.filter(
      (l) => /\b(decided|agreed|approved|confirmed|ship|launch|go with|finalized|chosen)\b/i.test(l)
    );
    const openQuestions = lines.filter((l) => l.includes("?") || /\b(tbd|open question|unclear|pending|confirm)\b/i.test(l));
    return {
      summary: lines.slice(0, 3).join(" ").slice(0, 420) || "Notes parsed into sections below.",
      decisions: decisions.length > 0 ? decisions.slice(0, 8) : ["Review the notes below to confirm final decisions."],
      actionItems: actionItems.length > 0 ? actionItems.slice(0, 10) : lines.slice(0, 5),
      openQuestions: openQuestions.length > 0 ? openQuestions.slice(0, 6) : []
    };
  }
  function localNdaExplain(text2) {
    const lower = text2.toLowerCase();
    const obligations = [];
    const watchOuts = [];
    if (/confidential|non[- ]?disclosure/.test(lower)) {
      obligations.push("Both or specified parties must keep shared non-public information private and use it only for the agreed purpose.");
    }
    if (/ip|intellectual property|work product|ownership|assign/.test(lower)) {
      obligations.push("Check who owns code, designs, and deliverables created during the project.");
      watchOuts.push("IP assignment wording may transfer ownership of reusable templates or background libraries unless excluded.");
    }
    if (/terminat|cancel|notice/.test(lower)) {
      obligations.push("Review the written notice period required before either side can end the agreement.");
    }
    if (/indemnif|liability|damages/.test(lower)) {
      watchOuts.push("Look for liability caps \u2014 uncapped indemnity can expose a small software team to high financial risk.");
    }
    if (/non[- ]?compete|non[- ]?solicit|exclusiv/.test(lower)) {
      watchOuts.push("Exclusivity or non-compete clauses may restrict working with similar clients or industries.");
    }
    if (/payment|invoice|net\s*\d+|fee/.test(lower)) {
      obligations.push("Confirm payment milestones, invoice due window (e.g., Net 15 / Net 30), and late-fee terms.");
    }
    const durations = text2.match(/\b\d+\s*(?:days?|months?|years?)\b/gi) ?? [];
    if (durations.length > 0) {
      obligations.push(`Timeframes mentioned in the text: ${Array.from(new Set(durations)).slice(0, 6).join(", ")}.`);
    }
    return {
      summary: `Scanned ${text2.split(/\s+/).length} words of contract text for everyday obligations, deadlines, and clauses worth double-checking.`,
      obligations: obligations.length > 0 ? obligations : ["Double-check who is bound by the clause, what action is required, and how long it applies."],
      watchOuts: watchOuts.length > 0 ? watchOuts : ["Confirm exact definitions, survival period after termination, and governing law/jurisdiction."],
      disclaimer: "Guidance only \u2014 not legal advice. Consult a qualified lawyer before signing."
    };
  }
  app.post("/api/company-draft", async (req, res) => {
    const task = sanitizeText(req.body?.task, 40);
    const input = sanitizeText(req.body?.input, 6e3);
    if (!input || input.length < 10) {
      res.status(400).json({ error: "Please enter a bit more detail (at least 10 characters)." });
      return;
    }
    const ai = getGeminiClient3();
    if (task === "meeting-notes") {
      if (!ai) {
        res.json({ mode: "fallback", ...localMeetingNotesExtract(input) });
        return;
      }
      try {
        const { interaction } = await runGeminiWithFallback(ai, {
          model: "gemini-helium",
          input,
          system_instruction: "Extract a concise summary, concrete decisions made, clear action items (include owner/due date if mentioned), and open questions from raw software team or client meeting notes. Do not invent facts or owners.",
          generation_config: { thinking_level: "low" },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                summary: { type: "string" },
                decisions: { type: "array", items: { type: "string" } },
                actionItems: { type: "array", items: { type: "string" } },
                openQuestions: { type: "array", items: { type: "string" } }
              },
              required: ["summary", "decisions", "actionItems", "openQuestions"]
            }
          }
        });
        const parsed = JSON.parse(stripJsonFences2(interaction.output_text?.trim() || "{}"));
        res.json({
          mode: "ai",
          summary: sanitizeText(parsed.summary, 600),
          decisions: Array.isArray(parsed.decisions) ? parsed.decisions.slice(0, 10).map((s) => sanitizeText(s, 240)).filter(Boolean) : [],
          actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems.slice(0, 12).map((s) => sanitizeText(s, 260)).filter(Boolean) : [],
          openQuestions: Array.isArray(parsed.openQuestions) ? parsed.openQuestions.slice(0, 8).map((s) => sanitizeText(s, 240)).filter(Boolean) : []
        });
      } catch (err) {
        console.error("company-draft meeting-notes AI error:", err instanceof Error ? err.message : err);
        res.json({ mode: "fallback", ...localMeetingNotesExtract(input) });
      }
      return;
    }
    if (task === "nda-explainer") {
      if (!ai) {
        res.json({ mode: "fallback", ...localNdaExplain(input) });
        return;
      }
      try {
        const { interaction } = await runGeminiWithFallback(ai, {
          model: "gemini-helium",
          input,
          system_instruction: "Explain the pasted NDA, SLA, freelance contract, or MSA clause in calm, plain everyday English for a software founder or student. List key obligations/deadlines and practical watch-outs. Do not give legal advice; include a short guidance-only disclaimer.",
          generation_config: { thinking_level: "low" },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                summary: { type: "string" },
                obligations: { type: "array", items: { type: "string" } },
                watchOuts: { type: "array", items: { type: "string" } },
                disclaimer: { type: "string" }
              },
              required: ["summary", "obligations", "watchOuts", "disclaimer"]
            }
          }
        });
        const parsed = JSON.parse(stripJsonFences2(interaction.output_text?.trim() || "{}"));
        res.json({
          mode: "ai",
          summary: sanitizeText(parsed.summary, 600),
          obligations: Array.isArray(parsed.obligations) ? parsed.obligations.slice(0, 10).map((s) => sanitizeText(s, 260)).filter(Boolean) : [],
          watchOuts: Array.isArray(parsed.watchOuts) ? parsed.watchOuts.slice(0, 8).map((s) => sanitizeText(s, 260)).filter(Boolean) : [],
          disclaimer: sanitizeText(parsed.disclaimer, 200) || "Guidance only \u2014 not legal advice."
        });
      } catch (err) {
        console.error("company-draft nda-explainer AI error:", err instanceof Error ? err.message : err);
        res.json({ mode: "fallback", ...localNdaExplain(input) });
      }
      return;
    }
    const textDraftPrompts = {
      proposal: "Polish the provided software project brief into a clean, realistic, plain-English Statement of Work / Proposal body (plain text, no markdown stars). Include Objective, Scope of Work, Deliverables, Timeline, Out of Scope, and Acceptance Criteria. Never invent pricing or metrics not present in the input.",
      prd: "Turn the provided feature or product notes into a crisp, practical Product Requirements Document (PRD) in plain text (no markdown stars or hashtags). Include Problem Statement, Target Users, User Stories, Functional & API Notes, Edge Cases, Acceptance Criteria, and Success Metrics to track. Do not invent fake numbers or guarantees.",
      "support-reply": "Rewrite the provided customer support issue into a calm, empathetic, clear, and professional email reply in plain text (no markdown). Acknowledge the frustration without blaming the customer, state only the facts provided, explain clear next steps and timelines, and keep placeholders in brackets if details are missing. Never promise refunds or legal commitments not stated in the input.",
      "hr-docs": "Polish the provided HR draft (job description, offer letter, internship certificate, or experience letter) into clean, fair, professional plain text suitable for A4 PDF export (no markdown stars). Preserve exact role, dates, company name, and compensation; use bracketed placeholders for missing fields. Do not invent company policies.",
      sop: "Structure the provided rough workflow notes into a clear Standard Operating Procedure (SOP) in plain text (no markdown stars). Include Purpose, Owner & Audience, Prerequisites, Numbered Steps, Quality Check, and Escalation Path. Keep language simple and actionable for new team members.",
      "security-policy": "Polish the provided company security or privacy draft into a clear, plain-language internal baseline document in plain text (no markdown stars). Include Scope, Core Responsibilities, Practical Safeguards, Incident Escalation Steps, and a brief note that this is a starter template for internal review and not legal or certification advice."
    };
    const promptInstruction = textDraftPrompts[task];
    if (promptInstruction) {
      if (!ai) {
        res.json({ mode: "fallback", draft: input });
        return;
      }
      try {
        const { interaction } = await runGeminiWithFallback(ai, {
          model: "gemini-helium",
          input,
          system_instruction: promptInstruction,
          generation_config: { thinking_level: "low" },
          store: false
        });
        res.json({ mode: "ai", draft: sanitizeText(interaction.output_text, 4500) || input });
      } catch (err) {
        console.error(`company-draft ${task} AI error:`, err instanceof Error ? err.message : err);
        res.json({ mode: "fallback", draft: input });
      }
      return;
    }
    res.status(400).json({ error: "Unsupported draft task." });
  });
  const ASSISTANT_ALLOWED_ROUTES = /* @__PURE__ */ new Set([
    "/",
    "/security",
    "/security/repositories",
    "/security/findings",
    "/security/assistant",
    "/security/scans",
    "/security/reports",
    "/security/documents",
    "/security/compliance",
    "/security/digest",
    "/security/audit",
    "/security/team",
    "/security/integrations",
    "/security/settings",
    "/workspace",
    "/forms",
    "/documents",
    "/tools",
    "/scam-check",
    "/calculators",
    "/everyday-help",
    "/intro",
    "/poster",
    "/letter",
    "/trust",
    "/auth"
  ]);
  app.post("/api/assistant/chat", async (req, res) => {
    const rawMessages = req.body?.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: "Please enter a message for Commonly AI." });
      return;
    }
    const messages = rawMessages.slice(-12).map((m) => {
      if (!m || typeof m !== "object") return null;
      const rec = m;
      const role = rec.role === "assistant" ? "assistant" : "user";
      const text2 = sanitizeText(rec.text, 1200);
      return text2 ? { role, text: text2 } : null;
    }).filter((m) => m !== null);
    if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
      res.status(400).json({ error: "The latest message must be from the user." });
      return;
    }
    const currentRoute = sanitizeText(req.body?.currentRoute, 80) || "/";
    const latestNorm = messages[messages.length - 1].text.trim().toLowerCase().replace(/[.!?]+$/g, "").replace(/\s+/g, " ");
    if (latestNorm && !latestNorm.includes(" and ") && !latestNorm.includes(",")) {
      if (/^(switch|change|turn|set)\s+(to\s+|on\s+|the\s+theme\s+to\s+)?dark(\s+mode|\s+theme)?$|^dark mode$/.test(latestNorm)) {
        res.json({
          reply: "Switched to dark mode.",
          suggestedActions: [],
          clientActions: [{ type: "set_theme", theme: "dark" }],
          executedActions: [{ tool: "set_theme", label: "Switch theme", status: "ok", summary: "Switched to dark mode" }],
          model: "instant-action"
        });
        return;
      }
      if (/^(switch|change|turn|set)\s+(to\s+|on\s+|the\s+theme\s+to\s+)?light(\s+mode|\s+theme)?$|^light mode$/.test(latestNorm)) {
        res.json({
          reply: "Switched to light mode.",
          suggestedActions: [],
          clientActions: [{ type: "set_theme", theme: "light" }],
          executedActions: [{ tool: "set_theme", label: "Switch theme", status: "ok", summary: "Switched to light mode" }],
          model: "instant-action"
        });
        return;
      }
      const quickNavs = [
        { re: /^(open|go to|show|take me to)\s+(the\s+)?trust\s*center$/, route: "/trust", label: "Trust Center" },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?(day\s*1\s*)?poster$/, route: "/poster", label: "Day 1 Poster" },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?(founder\s+)?letter$/, route: "/letter", label: "Founder Letter" },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?workspace$/, route: "/workspace", label: "Document Workspace" },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?forms?$/, route: "/forms", label: "Forms" },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?calculators?$/, route: "/calculators", label: "Calculators" },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?tools?$/, route: "/tools", label: "PDF & Image Tools" },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?scam\s*check$/, route: "/scam-check", label: "ScamCheck" },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?(intro|intro video)$/, route: "/intro", label: "Intro Video" },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?home(\s+page)?$/, route: "/", label: "Home" },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?(sign\s*in|login|auth)$/, route: "/auth", label: "Sign In" }
      ];
      const matchedNav = quickNavs.find((n) => n.re.test(latestNorm));
      if (matchedNav) {
        res.json({
          reply: `Opened ${matchedNav.label}.`,
          suggestedActions: [{ label: `Open ${matchedNav.label}`, route: matchedNav.route }],
          clientActions: [{ type: "navigate", route: matchedNav.route, label: matchedNav.label }],
          executedActions: [{ tool: "navigate_to_page", label: "Open page", status: "ok", summary: matchedNav.label }],
          model: "instant-action"
        });
        return;
      }
    }
    const ai = getGeminiClient3();
    if (!ai) {
      res.status(503).json({
        error: "Commonly AI Assistant is unavailable because GEMINI_API_KEY is not configured on the server."
      });
      return;
    }
    const systemInstruction = `You are Commonly AI, the helpful, practical built-in assistant for COMMONLY (always identify yourself simply as "Commonly AI" for "COMMONLY").
Your job is to help visitors, teams, and engineers:
- Pick the right built-in tool inside COMMONLY and guide them step by step.
- Perform immediate UI actions when asked by returning clientActions:
  * To navigate directly when the user asks to open/go to a page: { "type": "navigate", "route": "<exact route>", "tab": "<optional tab>", "label": "<short label>" }.
  * To switch light/dark theme when asked: { "type": "set_theme", "theme": "dark" | "light" }.
- Answer everyday questions about PRDs, invoices, proposals, meeting notes, NDAs, SOPs, form auto-fill, PDF tools, calculators, or live repository scanning (GitHub + OSV.dev + secret/config checks).
- If a signed-out visitor asks to scan repos, manage findings, generate saved reports, or clear sample data, let them know to sign in first at "/auth" so you can run those workspace actions under their role.
- Help troubleshoot sign-in issues clearly (e.g., for Firebase auth/unauthorized-domain, tell them to add their preview hostname to Firebase Authentication -> Settings -> Authorized domains; for blocked popups, suggest Email/Password sign-in).
- Keep answers concise, warm, plain-language, and practical (usually 2-6 sentences or short bullet points). No markdown asterisks or giant essays.
- NEVER ask users to paste passwords, API keys, OTPs, or private keys.
- If someone pastes a suspicious SMS or WhatsApp message or asks whether a message is a scam or fraud, tell them ScamCheck ("/scam-check") checks it privately on their device in the browser (do not claim text typed into this assistant is never sent to the server), and suggest or navigate to "/scam-check".
- Only include suggestedActions and navigate clientActions using these exact routes: "/", "/security", "/security/repositories", "/security/findings", "/security/assistant", "/security/scans", "/security/reports", "/security/documents", "/security/compliance", "/security/digest", "/security/audit", "/security/team", "/security/integrations", "/security/settings", "/workspace", "/forms", "/documents", "/tools", "/scam-check", "/calculators", "/everyday-help", "/intro", "/poster", "/trust", "/auth". Return 0-2 relevant suggestedActions:
  * Client invoices, proposals/SOW, PRDs, meeting notes, NDAs, SOPs, bug reports, release checklists, HR docs, support replies, vendor matrix -> route "/workspace" (tabs: invoice, proposal, prd, meeting, nda, sop, bug, release, hr, support, vendor)
  * Form auto-fill, blank fillable PDF, scholarship letter -> route "/forms" (tabs: assistant, upload, scholarship)
  * Resumes, cover letters, formal application letters -> route "/documents" (tabs: resume, cover, application)
  * Image to PDF, merge/compress PDF, image resize -> route "/tools" (tabs: img-to-pdf, merge, compress, resize)
  * Check suspicious SMS/WhatsApp message for scam or fraud warning signs -> route "/scam-check"
  * Target CGPA, SGPA, percentage, attendance, study planner -> route "/calculators" (tabs: target, sgpa, cgpa, percentage, attendance, study)
  * Complaint/refund/warranty letters, bill explainer -> route "/everyday-help"
  * Risk dashboard, repos, live scans, findings, reports, documents, compliance, digest, audit -> route "/security" (or matching "/security/*" page)
  * Trust Center -> route "/trust"
  * Day 1 Poster -> route "/poster"
  * Intro video (42s MP4) -> route "/intro"
  * Sign in / create account -> route "/auth"

The user is currently viewing route: ${currentRoute}.`;
    const transcript = messages.slice(-8).map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`).join("\n");
    const responseSchema = {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          reply: { type: "string" },
          suggestedActions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                label: { type: "string" },
                route: { type: "string" },
                tab: { type: "string" }
              },
              required: ["label", "route"]
            }
          },
          clientActions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                type: { type: "string", enum: ["navigate", "set_theme"] },
                route: { type: "string" },
                tab: { type: "string" },
                label: { type: "string" },
                theme: { type: "string", enum: ["light", "dark"] }
              },
              required: ["type"]
            }
          }
        },
        required: ["reply", "suggestedActions"]
      }
    };
    try {
      const { interaction, model: usedModel } = await runGeminiWithFallback(
        ai,
        {
          model: "gemini-3.5-flash-lite",
          input: transcript,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: "minimal" },
          store: false,
          response_format: responseSchema
        },
        {
          fallbackModel: "gemini-helium",
          fallbackThinkingLevel: "low",
          primaryTimeoutMs: 14e3,
          fallbackTimeoutMs: 22e3
        }
      );
      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: "Commonly AI returned an empty response. Please try again." });
        return;
      }
      let parsed;
      try {
        parsed = JSON.parse(stripJsonFences2(rawText));
      } catch {
        parsed = { reply: rawText, suggestedActions: [], clientActions: [] };
      }
      const reply = sanitizeText(parsed.reply, 2400);
      if (!reply) {
        res.status(502).json({ error: "Commonly AI returned an empty answer. Please try again." });
        return;
      }
      const suggestedActions = Array.isArray(parsed.suggestedActions) ? parsed.suggestedActions.map((a) => {
        const route = sanitizeText(a?.route, 80);
        const label = sanitizeText(a?.label, 48);
        const tab = sanitizeText(a?.tab, 40) || void 0;
        if (!label || !ASSISTANT_ALLOWED_ROUTES.has(route)) return null;
        return { label, route, ...tab ? { tab } : {} };
      }).filter((a) => a !== null).slice(0, 3) : [];
      const clientActions = Array.isArray(parsed.clientActions) ? parsed.clientActions.map((a) => {
        if (a?.type === "set_theme" && (a.theme === "light" || a.theme === "dark")) {
          return { type: "set_theme", theme: a.theme };
        }
        if (a?.type === "navigate") {
          const route = sanitizeText(a.route, 80);
          if (!ASSISTANT_ALLOWED_ROUTES.has(route)) return null;
          const tab = sanitizeText(a.tab, 40) || void 0;
          const label = sanitizeText(a.label, 48) || void 0;
          return { type: "navigate", route, ...tab ? { tab } : {}, ...label ? { label } : {} };
        }
        return null;
      }).filter((a) => a !== null).slice(0, 3) : [];
      const executedActions = clientActions.map(
        (a) => a.type === "set_theme" ? { tool: "set_theme", label: "Switch theme", status: "ok", summary: `Switched to ${a.theme} mode` } : { tool: "navigate_to_page", label: "Open page", status: "ok", summary: `Opened ${a.label || a.route}` }
      );
      res.json({ reply, suggestedActions, clientActions, executedActions, model: usedModel });
    } catch (err) {
      console.error("Commonly AI assistant error:", err instanceof Error ? err.message : err);
      const { status, message } = describeGeminiError(err);
      res.status(status).json({ error: message });
    }
  });
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found." });
  });
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else if (SERVE_STATIC) {
    const distDir = path2.resolve(__dirname, "dist");
    app.use(express2.static(distDir));
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "API route not found." });
        return;
      }
      const indexFile = path2.join(distDir, "index.html");
      if (fs2.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  } else {
    app.use("/api", (_req, res) => {
      res.status(404).json({ error: "API route not found." });
    });
    app.get("/", (_req, res) => {
      res.json({ status: "ok", service: "commonly-api" });
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`COMMONLY server listening on http://0.0.0.0:${PORT}`);
  });
}
createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
