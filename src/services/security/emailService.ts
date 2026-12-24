import nodemailer from 'nodemailer';
import { redactSecrets, sanitizePlainText } from './secretRedactor.ts';

export type EmailProviderKind = 'resend' | 'smtp' | 'none';

export interface EmailProviderStatus {
  configured: boolean;
  provider: EmailProviderKind;
  label: string;
  fromAddress: string | null;
  setupHint: string | null;
}

export interface EmailDeliveryResult {
  delivered: boolean;
  provider: EmailProviderKind;
  status: 'sent' | 'not_configured' | 'failed';
  message: string;
  messageId?: string;
}

export interface SlackDeliveryResult {
  delivered: boolean;
  status: 'sent' | 'not_configured' | 'failed';
  message: string;
}

export interface OrgNotificationSettings {
  emailEnabled: boolean;
  signInEmails: boolean;
  escalationEmails: boolean;
  scanAlertEmails: boolean;
  alertSeverityThreshold: 'critical' | 'high' | 'medium' | 'low';
  recipientEmail: string;
  slackWebhookUrl: string;
}

export const DEFAULT_NOTIFICATION_SETTINGS: OrgNotificationSettings = {
  emailEnabled: true,
  signInEmails: true,
  escalationEmails: true,
  scanAlertEmails: true,
  alertSeverityThreshold: 'high',
  recipientEmail: '',
  slackWebhookUrl: '',
};

const SEVERITY_ORDER: Record<string, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

function stripHeaderBreaks(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 160;
}

export function isValidSlackWebhookUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'hooks.slack.com' &&
      parsed.pathname.startsWith('/services/')
    );
  } catch {
    return false;
  }
}

export function maskSlackWebhookUrl(raw: string): string {
  if (!raw || !isValidSlackWebhookUrl(raw)) return '';
  try {
    const parsed = new URL(raw);
    const parts = parsed.pathname.split('/').filter(Boolean);
    const last = parts[parts.length - 1] || '';
    const tail = last.length > 4 ? last.slice(-4) : '••••';
    return `https://hooks.slack.com/services/••••/••••/${tail}`;
  } catch {
    return 'https://hooks.slack.com/services/••••';
  }
}

export function parseNotificationSettings(settingsJson?: string | null): OrgNotificationSettings {
  if (!settingsJson) return { ...DEFAULT_NOTIFICATION_SETTINGS };
  try {
    const parsed = JSON.parse(settingsJson) as { notifications?: Partial<OrgNotificationSettings> };
    const n = parsed?.notifications;
    if (!n || typeof n !== 'object') return { ...DEFAULT_NOTIFICATION_SETTINGS };
    const threshold =
      n.alertSeverityThreshold === 'critical' ||
      n.alertSeverityThreshold === 'high' ||
      n.alertSeverityThreshold === 'medium' ||
      n.alertSeverityThreshold === 'low'
        ? n.alertSeverityThreshold
        : 'high';
    const recipientEmail =
      typeof n.recipientEmail === 'string' && isValidEmail(n.recipientEmail)
        ? n.recipientEmail.trim().toLowerCase()
        : '';
    const slackWebhookUrl =
      typeof n.slackWebhookUrl === 'string' && isValidSlackWebhookUrl(n.slackWebhookUrl)
        ? n.slackWebhookUrl.trim()
        : '';

    return {
      emailEnabled: n.emailEnabled !== false,
      signInEmails: n.signInEmails !== false,
      escalationEmails: n.escalationEmails !== false,
      scanAlertEmails: n.scanAlertEmails !== false,
      alertSeverityThreshold: threshold,
      recipientEmail,
      slackWebhookUrl,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_SETTINGS };
  }
}

export function meetsSeverityThreshold(
  severity: string,
  threshold: OrgNotificationSettings['alertSeverityThreshold']
): boolean {
  return (SEVERITY_ORDER[severity.toLowerCase()] ?? 0) >= (SEVERITY_ORDER[threshold] ?? 3);
}

export function getEmailProviderStatus(): EmailProviderStatus {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const configuredFrom = process.env.EMAIL_FROM?.trim();

  if (resendKey) {
    return {
      configured: true,
      provider: 'resend',
      label: 'Resend API',
      fromAddress: configuredFrom || 'Commonly <onboarding@resend.dev>',
      setupHint: null,
    };
  }

  if (smtpHost && smtpUser && smtpPass) {
    return {
      configured: true,
      provider: 'smtp',
      label: `SMTP (${smtpHost})`,
      fromAddress: configuredFrom || smtpUser,
      setupHint: null,
    };
  }

  return {
    configured: false,
    provider: 'none',
    label: 'Not configured',
    fromAddress: null,
    setupHint:
      'Add RESEND_API_KEY (recommended) or SMTP_HOST, SMTP_USER, and SMTP_PASS (plus optional EMAIL_FROM) to your server environment secrets to send real emails.',
  };
}

function buildBrandedHtml(params: {
  eyebrow: string;
  heading: string;
  intro: string;
  rows?: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}): string {
  const safeRows = (params.rows ?? [])
    .map(
      (row) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e5e5;color:#525252;font-size:13px;width:36%;">${escapeHtml(row.label)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e5e5;color:#0a0a0a;font-size:13px;font-weight:600;">${escapeHtml(row.value)}</td>
      </tr>`
    )
    .join('');

  const safeUrl =
    params.ctaUrl && /^https?:\/\//i.test(params.ctaUrl) ? escapeHtml(params.ctaUrl) : '';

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
    ${
      safeRows
        ? `<tr><td style="padding:8px 28px 16px 28px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${safeRows}</table></td></tr>`
        : ''
    }
    ${
      safeUrl && params.ctaLabel
        ? `<tr><td style="padding:8px 28px 24px 28px;"><a href="${safeUrl}" style="display:inline-block;background:#0a0a0a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:11px 20px;border-radius:10px;">${escapeHtml(params.ctaLabel)}</a></td></tr>`
        : ''
    }
    <tr>
      <td style="padding:16px 28px 24px 28px;border-top:1px solid #f0f0f0;font-size:12px;line-height:1.5;color:#737373;">
        ${escapeHtml(params.footerNote || 'Sent by Commonly · If you did not expect this email, please review your workspace settings.')}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function getAppBaseUrl(): string {
  const raw = process.env.APP_URL?.trim();
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, '');
  }
  return 'https://commonly.site';
}

export async function sendEmailMessage(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailDeliveryResult> {
  const to = stripHeaderBreaks(params.to).toLowerCase();
  if (!isValidEmail(to)) {
    return {
      delivered: false,
      provider: 'none',
      status: 'failed',
      message: 'Invalid recipient email address.',
    };
  }

  const subject = stripHeaderBreaks(redactSecrets(sanitizePlainText(params.subject, 160)));
  const status = getEmailProviderStatus();

  if (!status.configured) {
    return {
      delivered: false,
      provider: 'none',
      status: 'not_configured',
      message:
        'Email provider is not configured on the server yet. Add RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS to enable real email delivery.',
    };
  }

  if (status.provider === 'resend') {
    const apiKey = process.env.RESEND_API_KEY!.trim();
    const from = stripHeaderBreaks(status.fromAddress || 'Commonly <onboarding@resend.dev>');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject,
          text: redactSecrets(params.text),
          html: params.html,
        }),
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok) {
        return {
          delivered: false,
          provider: 'resend',
          status: 'failed',
          message: sanitizePlainText(json.message || `Resend returned HTTP ${res.status}.`, 240),
        };
      }
      return {
        delivered: true,
        provider: 'resend',
        status: 'sent',
        message: `Email sent to ${to} via Resend.`,
        messageId: json.id,
      };
    } catch (err) {
      return {
        delivered: false,
        provider: 'resend',
        status: 'failed',
        message: sanitizePlainText(err instanceof Error ? err.message : 'Resend request failed.', 240),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // SMTP via nodemailer
  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER!.trim();
  const pass = process.env.SMTP_PASS!.trim();
  const from = stripHeaderBreaks(status.fromAddress || user);

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number.isFinite(port) && port > 0 ? port : 587,
      secure,
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 12000,
    });
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text: redactSecrets(params.text),
      html: params.html,
    });
    return {
      delivered: true,
      provider: 'smtp',
      status: 'sent',
      message: `Email sent to ${to} via SMTP.`,
      messageId: info.messageId,
    };
  } catch (err) {
    return {
      delivered: false,
      provider: 'smtp',
      status: 'failed',
      message: sanitizePlainText(
        redactSecrets(err instanceof Error ? err.message : 'SMTP delivery failed.'),
        240
      ),
    };
  }
}

export async function sendSlackWebhookAlert(params: {
  webhookUrl: string;
  title: string;
  body: string;
  severity?: string;
}): Promise<SlackDeliveryResult> {
  if (!params.webhookUrl) {
    return {
      delivered: false,
      status: 'not_configured',
      message: 'No Slack Incoming Webhook URL is saved for this workspace.',
    };
  }
  if (!isValidSlackWebhookUrl(params.webhookUrl)) {
    return {
      delivered: false,
      status: 'failed',
      message: 'Slack webhook URL must start with https://hooks.slack.com/services/.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const safeTitle = redactSecrets(sanitizePlainText(params.title, 180));
    const safeBody = redactSecrets(sanitizePlainText(params.body, 800));
    const sev = (params.severity || 'info').toUpperCase();
    const res = await fetch(params.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: `[${sev}] ${safeTitle}\n${safeBody}`,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        delivered: false,
        status: 'failed',
        message: `Slack webhook returned HTTP ${res.status}.`,
      };
    }
    return {
      delivered: true,
      status: 'sent',
      message: 'Slack alert delivered.',
    };
  } catch (err) {
    return {
      delivered: false,
      status: 'failed',
      message: sanitizePlainText(err instanceof Error ? err.message : 'Slack request failed.', 200),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendSignInConfirmationEmail(params: {
  to: string;
  displayName: string;
  providerLabel: string;
  signedInAt: string;
  workspaceName?: string;
}): Promise<EmailDeliveryResult> {
  const baseUrl = getAppBaseUrl();
  const rows = [
    { label: 'Account', value: params.to },
    { label: 'Method', value: params.providerLabel },
    { label: 'Time (UTC)', value: params.signedInAt },
    ...(params.workspaceName ? [{ label: 'Workspace', value: params.workspaceName }] : []),
  ];

  const text = [
    `Hi ${params.displayName || 'there'},`,
    '',
    'We noticed a new sign-in to your Commonly account.',
    ...rows.map((r) => `- ${r.label}: ${r.value}`),
    '',
    `Open workspace: ${baseUrl}/security`,
    '',
    "If this wasn't you, sign out of all sessions and update your password immediately.",
  ].join('\n');

  const html = buildBrandedHtml({
    eyebrow: 'Sign-In Confirmation',
    heading: 'You signed in to Commonly',
    intro: `Hi ${params.displayName || 'there'}, this is a quick confirmation that your Commonly account was just signed in.`,
    rows,
    ctaLabel: 'Open Commonly Workspace',
    ctaUrl: `${baseUrl}/security`,
    footerNote:
      "If this wasn't you, please change your password right away and review your connected sign-in providers.",
  });

  return sendEmailMessage({
    to: params.to,
    subject: 'Sign-in confirmation for your Commonly account',
    text,
    html,
  });
}

export async function sendEscalationAlertEmail(params: {
  to: string;
  orgName: string;
  findingCode: string;
  findingTitle: string;
  severity: string;
  escalatedBy: string;
  note?: string;
}): Promise<EmailDeliveryResult> {
  const baseUrl = getAppBaseUrl();
  const rows = [
    { label: 'Workspace', value: params.orgName },
    { label: 'Finding', value: `${params.findingCode} — ${params.findingTitle}` },
    { label: 'Severity', value: params.severity.toUpperCase() },
    { label: 'Escalated by', value: params.escalatedBy },
    ...(params.note ? [{ label: 'Note', value: params.note }] : []),
  ];

  const text = [
    `Security Escalation in ${params.orgName}`,
    ...rows.map((r) => `- ${r.label}: ${r.value}`),
    '',
    `Review in Risk Inbox: ${baseUrl}/security/findings`,
  ].join('\n');

  const html = buildBrandedHtml({
    eyebrow: `${params.severity.toUpperCase()} Escalation`,
    heading: `${params.findingCode} needs attention`,
    intro: `A security finding in ${params.orgName} has been escalated to you by ${params.escalatedBy}.`,
    rows,
    ctaLabel: 'Open Risk Inbox',
    ctaUrl: `${baseUrl}/security/findings`,
  });

  return sendEmailMessage({
    to: params.to,
    subject: `[${params.severity.toUpperCase()}] Escalated: ${params.findingCode} in ${params.orgName}`,
    text,
    html,
  });
}

export async function sendScanAlertEmail(params: {
  to: string;
  orgName: string;
  repoFullName: string;
  criticalCount: number;
  highCount: number;
  totalFindings: number;
}): Promise<EmailDeliveryResult> {
  const baseUrl = getAppBaseUrl();
  const rows = [
    { label: 'Repository', value: params.repoFullName },
    { label: 'Critical findings', value: String(params.criticalCount) },
    { label: 'High findings', value: String(params.highCount) },
    { label: 'Total open items', value: String(params.totalFindings) },
  ];

  const text = [
    `Live scan alert for ${params.repoFullName} (${params.orgName})`,
    ...rows.map((r) => `- ${r.label}: ${r.value}`),
    '',
    `Review findings: ${baseUrl}/security/findings`,
  ].join('\n');

  const html = buildBrandedHtml({
    eyebrow: 'Live Scan Alert',
    heading: `Action needed on ${params.repoFullName}`,
    intro: `A live scan in ${params.orgName} detected findings above your alert threshold.`,
    rows,
    ctaLabel: 'Review Findings',
    ctaUrl: `${baseUrl}/security/findings`,
  });

  return sendEmailMessage({
    to: params.to,
    subject: `[Commonly Alert] ${params.criticalCount} Critical, ${params.highCount} High in ${params.repoFullName}`,
    text,
    html,
  });
}

export async function sendTestAlertEmail(params: {
  to: string;
  orgName: string;
  triggeredBy: string;
}): Promise<EmailDeliveryResult> {
  const baseUrl = getAppBaseUrl();
  const text = `This is a test alert from ${params.orgName} on Commonly, triggered by ${params.triggeredBy}. Your email alerts are working properly.`;
  const html = buildBrandedHtml({
    eyebrow: 'Test Email Alert',
    heading: 'Your email alerts are working',
    intro: `This test alert confirms outbound email delivery is connected for ${params.orgName}.`,
    rows: [
      { label: 'Workspace', value: params.orgName },
      { label: 'Triggered by', value: params.triggeredBy },
      { label: 'Sent at (UTC)', value: new Date().toISOString().replace('T', ' ').slice(0, 19) },
    ],
    ctaLabel: 'Open Notification Settings',
    ctaUrl: `${baseUrl}/security/settings`,
  });

  return sendEmailMessage({
    to: params.to,
    subject: `[Commonly] Test email alert for ${params.orgName}`,
    text,
    html,
  });
}
