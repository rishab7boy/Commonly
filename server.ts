import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createGitHubWebhookRouter, createInternalWorkerRouter, createSecurityApiRouter } from './src/routes/securityRoutes.ts';
import { defaultFairUseLimiter } from './src/middleware/rateLimit.ts';
import {
  generateLetterDocxBuffer,
  generateLetterPdfBytes,
} from './src/lib/letterContent.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const SERVE_STATIC = process.env.SERVE_STATIC !== 'false';
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)
);

type ValidToolId =
  | 'form-scholarship'
  | 'form-pdf-upload'
  | 'form-autofill-assistant'
  | 'biz-invoice'
  | 'biz-proposal'
  | 'biz-bug-report'
  | 'biz-meeting-notes'
  | 'biz-nda-explainer'
  | 'biz-release-checklist'
  | 'biz-prd'
  | 'biz-support-reply'
  | 'biz-hr-docs'
  | 'biz-sop'
  | 'biz-security-policy'
  | 'biz-vendor-eval'
  | 'tool-image-to-pdf'
  | 'tool-pdf-merge'
  | 'tool-pdf-compress'
  | 'tool-image-resize'
  | 'tool-scam-check'
  | 'doc-application-letter'
  | 'doc-cover-letter'
  | 'doc-resume'
  | 'help-complaint-letter'
  | 'help-bill-explainer'
  | 'none';

interface FollowUpQuestion {
  id: string;
  question: string;
  placeholder: string;
  type: 'text' | 'textarea' | 'select';
  options?: string[];
  required?: boolean;
}

interface ProblemFinderResult {
  category: string;
  tool: ValidToolId;
  title: string;
  summary: string;
  followUps: FollowUpQuestion[];
  matched: boolean;
  mode: 'ai' | 'fallback';
  note?: string;
}

const VALID_TOOL_IDS = new Set<ValidToolId>([
  'form-scholarship',
  'form-pdf-upload',
  'form-autofill-assistant',
  'biz-invoice',
  'biz-proposal',
  'biz-bug-report',
  'biz-meeting-notes',
  'biz-nda-explainer',
  'biz-release-checklist',
  'biz-prd',
  'biz-support-reply',
  'biz-hr-docs',
  'biz-sop',
  'biz-security-policy',
  'biz-vendor-eval',
  'tool-image-to-pdf',
  'tool-pdf-merge',
  'tool-pdf-compress',
  'tool-image-resize',
  'tool-scam-check',
  'doc-application-letter',
  'doc-cover-letter',
  'doc-resume',
  'help-complaint-letter',
  'help-bill-explainer',
  'none',
]);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function withTimeout<T>(promise: Promise<T>, ms = 25000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Gemini request timed out')), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function describeGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 502,
      message: 'AI key was rejected by the provider. Check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'AI quota limit reached right now. Please wait a moment and try again.',
    };
  }
  if (lower.includes('timed out') || lower.includes('timeout')) {
    return {
      status: 504,
      message: 'Commonly AI took too long to respond. Please try again in a moment.',
    };
  }
  return {
    status: 502,
    message: 'Commonly AI hit a temporary error. Please try again in a moment.',
  };
}

interface NonStreamingInteractionParams {
  model: 'gemini-helium' | 'gemini-3.5-flash-lite';
  input: string;
  system_instruction?: string;
  generation_config?: {
    thinking_level?: 'minimal' | 'low' | 'medium' | 'high';
  };
  store?: boolean;
  response_format?: {
    type: 'text';
    mime_type: 'application/json';
    schema: Record<string, unknown>;
  };
}

async function runGeminiWithFallback(
  ai: GoogleGenAI,
  params: NonStreamingInteractionParams,
  options: {
    fallbackModel?: 'gemini-helium' | 'gemini-3.5-flash-lite';
    fallbackThinkingLevel?: 'minimal' | 'low';
    primaryTimeoutMs?: number;
    fallbackTimeoutMs?: number;
  } = {}
): Promise<{ interaction: { output_text?: string }; model: string }> {
  const primaryTimeoutMs = options.primaryTimeoutMs ?? 15000;
  const fallbackTimeoutMs = options.fallbackTimeoutMs ?? 20000;
  const primaryModel = params.model;
  const fallbackModel =
    options.fallbackModel ?? (primaryModel === 'gemini-helium' ? 'gemini-3.5-flash-lite' : 'gemini-helium');
  const fallbackThinkingLevel =
    options.fallbackThinkingLevel ?? (fallbackModel === 'gemini-helium' ? 'low' : 'minimal');

  try {
    const interaction = await withTimeout(
      ai.interactions.create({ ...params, stream: false, store: false }),
      primaryTimeoutMs
    );
    return { interaction: { output_text: interaction.output_text }, model: primaryModel };
  } catch (primaryErr) {
    console.warn(
      `Gemini primary model (${primaryModel}) failed, retrying with ${fallbackModel}:`,
      primaryErr instanceof Error ? primaryErr.message : primaryErr
    );
    const interaction = await withTimeout(
      ai.interactions.create({
        ...params,
        model: fallbackModel,
        generation_config: {
          ...(params.generation_config ?? {}),
          thinking_level: fallbackThinkingLevel,
        },
        stream: false,
        store: false,
      }),
      fallbackTimeoutMs
    );
    return { interaction: { output_text: interaction.output_text }, model: fallbackModel };
  }
}

function keywordRouteProblem(query: string, note?: string): ProblemFinderResult {
  const q = query.toLowerCase();

  if (/\b(auto[- ]?fill|on my behalf|behalf of|fill.*for me|form assistant|solve.*form|fill out.*form|autofill)\b/.test(q)) {
    return {
      category: 'Smart Form Assistant',
      tool: 'form-autofill-assistant',
      title: 'Form Auto-Fill Assistant',
      summary:
        'Paste any form fields or upload a fillable PDF. Using your saved non-sensitive profile, Commonly drafts answers for you, flags sensitive fields to leave blank, and exports the filled copy.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(client invoice|tax invoice|gst invoice|make.*invoice|create.*invoice|billing invoice|freelance invoice)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-invoice',
      title: 'Client Invoice Builder',
      summary: 'Create itemized client invoices with tax, discount, multi-currency totals, live preview, and A4 PDF export.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(proposal|sow|statement of work|project scope|client pitch|quotation|estimate)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-proposal',
      title: 'Proposal & SOW Builder',
      summary: 'Turn a project brief into a structured client proposal or statement of work with deliverables, timeline, and A4 PDF export.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(bug report|qa ticket|incident|postmortem|root cause|issue report|crash report)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-bug-report',
      title: 'Bug Report & Incident Postmortem',
      summary: 'Standardize QA bug tickets or incident postmortems and copy as Markdown or download as A4 PDF.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(meeting notes|minutes|action items|mom|standup notes|transcript|summarize meeting)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-meeting-notes',
      title: 'Meeting Notes & Action Items',
      summary: 'Paste raw meeting notes to extract a clear summary, decisions, action items, and open questions.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(nda|contract|agreement|msa|sla|clause|non[- ]?disclosure|terms review)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-nda-explainer',
      title: 'NDA & Contract Explainer',
      summary: 'Break down legal clauses from an NDA, freelance agreement, or SLA into plain everyday language.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(release checklist|launch checklist|deployment checklist|ship checklist|qa checklist|go live)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-release-checklist',
      title: 'Software Release Checklist',
      summary: 'Interactive pre-launch checklist covering QA, security, backups, monitoring, docs, and rollback steps.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(prd|product spec|api spec|feature spec|requirements doc|user stor|technical spec|architecture brief)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-prd',
      title: 'PRD & API Spec Brief',
      summary: 'Convert a rough feature idea into a structured Product Requirements Document with user stories, acceptance criteria, API notes, and edge cases.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(support reply|customer reply|escalation|angry customer|sla breach|outage update|client apology|ticket reply|refund reply)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-support-reply',
      title: 'Support & Escalation Reply',
      summary: 'Draft calm, clear responses for customer complaints, delays, billing disputes, or outage updates.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(job description|jd\b|offer letter|hiring|experience letter|internship certificate|relieving letter|onboarding letter|hr doc)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-hr-docs',
      title: 'Hiring & HR Document Pack',
      summary: 'Create job descriptions, offer letters, internship certificates, and experience letters for any company role.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(sop\b|standard operating procedure|runbook|playbook|process doc|workflow doc|onboarding guide|company policy doc)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-sop',
      title: 'SOP & Process Builder',
      summary: 'Document repeatable company processes with owner, prerequisites, numbered steps, quality checks, and escalation path.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(security policy|incident response|privacy policy|acceptable use|data protection|compliance|security plan|gdpr|dpdp)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-security-policy',
      title: 'Security & Privacy Policy Kit',
      summary: 'Draft baseline security incident plans, employee acceptable use notes, or privacy summaries (guidance only).',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(vendor|supplier|compare saas|compare tools|procurement|evaluate software|decision matrix|build vs buy)\b/.test(q)) {
    return {
      category: 'Business & Tech',
      tool: 'biz-vendor-eval',
      title: 'Vendor & Cost Comparison Matrix',
      summary: 'Score SaaS tools, cloud providers, or suppliers side-by-side across cost, security, reliability, and support.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(scholarship|stipend|fellowship|tuition aid|fee waiver|nsp)\b/.test(q)) {
    return {
      category: 'Scholarship',
      tool: 'form-scholarship',
      title: 'Scholarship application letter',
      summary:
        'A guided 10-step builder that collects your academic details, validates them, and creates a ready-to-download A4 PDF letter.',
      followUps: [
        {
          id: 'scholarshipName',
          question: 'Which scholarship are you applying for?',
          placeholder: 'e.g. Post Matric Scholarship 2026',
          type: 'text',
        },
        {
          id: 'institution',
          question: 'What is the name of your school, college, or university?',
          placeholder: 'e.g. Government Science College',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (
    /\b(explain.*form|blank pdf|fill.*pdf|fillable|acroform|pdf form|explain.*field|simple language)\b/.test(q) ||
    (q.includes('pdf') && /\b(fill|form|explain|understand)\b/.test(q))
  ) {
    return {
      category: 'Smart Form Assistant',
      tool: 'form-pdf-upload',
      title: 'Upload & fill a blank PDF form',
      summary:
        'Upload a fillable PDF in your browser. Commonly reads the fields, explains each one in simple language, and generates a filled copy.',
      followUps: [
        {
          id: 'formPurpose',
          question: 'What kind of PDF form do you have?',
          placeholder: 'e.g. Admission form, bank request, hostel form',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(image to pdf|photo to pdf|jpg to pdf|png to pdf|convert.*image.*pdf|picture.*pdf)\b/.test(q) || (q.includes('image') && q.includes('pdf'))) {
    return {
      category: 'Browser File Tools',
      tool: 'tool-image-to-pdf',
      title: 'Image to PDF',
      summary: 'Combine one or more JPG or PNG images into a clean PDF directly inside your browser without uploading files.',
      followUps: [
        {
          id: 'pageSize',
          question: 'Which page format do you prefer?',
          placeholder: 'Select page format',
          type: 'select',
          options: ['A4 standard', 'Fit to image size'],
        },
      ],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(merge|combine|join)\b/.test(q) && q.includes('pdf')) {
    return {
      category: 'Browser File Tools',
      tool: 'tool-pdf-merge',
      title: 'Merge PDFs',
      summary: 'Combine two or more PDF files in the exact order you choose, processed completely in your browser.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(compress|reduce|smaller|shrink|size)\b/.test(q) && q.includes('pdf')) {
    return {
      category: 'Browser File Tools',
      tool: 'tool-pdf-compress',
      title: 'Compress PDF',
      summary: 'Optimize PDF structure locally in your browser to reduce file size where redundant objects exist.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (
    /\b(scam\s*check|scam|scammer|fraud|fraudulent|phishing|dhoka|dhokha|thagi|farzi)\b|\b(spam|fake|suspicious|nakli)\s+(sms|msg|message|whatsapp|link|kyc|otp)\b|\b(check|verify)\s+(this\s+)?(sms|whatsapp|suspicious)\s*(message|msg)?\b|फर्जी|धोखा|ठगी|स्कैम/i.test(
      q
    )
  ) {
    return {
      category: 'Browser Safety Tools',
      tool: 'tool-scam-check',
      title: 'ScamCheck',
      summary:
        'Open ScamCheck to paste the suspicious SMS or WhatsApp message and check it privately on your device.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(resize|dimension|shrink|crop|scale|kb|mb)\b/.test(q) && /\b(image|photo|picture|jpg|png)\b/.test(q)) {
    return {
      category: 'Browser File Tools',
      tool: 'tool-image-resize',
      title: 'Image Resize',
      summary: 'Resize JPG or PNG dimensions and adjust export quality locally in your browser.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(resume|cv|biodata|curriculum vitae|internship resume)\b/.test(q)) {
    return {
      category: 'Documents',
      tool: 'doc-resume',
      title: 'Resume Builder',
      summary: 'Build a clean, monochrome one- or two-page resume with live preview and instant A4 PDF export.',
      followUps: [
        {
          id: 'targetRole',
          question: 'What internship or role are you targeting?',
          placeholder: 'e.g. Software Engineering Intern',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(cover letter|job letter|internship letter)\b/.test(q)) {
    return {
      category: 'Documents',
      tool: 'doc-cover-letter',
      title: 'Cover Letter Builder',
      summary: 'Draft a clear, structured cover letter tailored to a role and download it as an A4 PDF.',
      followUps: [
        {
          id: 'roleTitle',
          question: 'Which role or internship are you applying to?',
          placeholder: 'e.g. Operations Associate',
          type: 'text',
        },
        {
          id: 'companyName',
          question: 'What is the company or organisation name?',
          placeholder: 'e.g. Acme Systems',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(application letter|leave letter|bonafide|permission letter|request letter|admission letter|formal letter)\b/.test(q)) {
    return {
      category: 'Documents',
      tool: 'doc-application-letter',
      title: 'Application Letter Builder',
      summary: 'Write a formal application or request letter for a college, employer, or office and export it as an A4 PDF.',
      followUps: [
        {
          id: 'recipient',
          question: 'Who is the letter addressed to?',
          placeholder: 'e.g. The Principal / HR Manager',
          type: 'text',
        },
        {
          id: 'subject',
          question: 'What is the main subject of your application?',
          placeholder: 'e.g. Request for bonafide certificate',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(complaint|refund|warranty|defective|damaged|return|cancel|dispute|chargeback|consumer)\b/.test(q)) {
    return {
      category: 'Everyday Help',
      tool: 'help-complaint-letter',
      title: 'Complaint, Refund & Warranty Letter Drafts',
      summary: 'Prepare a structured complaint, refund request, or warranty claim letter with clear facts and requested resolution.',
      followUps: [
        {
          id: 'letterType',
          question: 'Which kind of draft do you need?',
          placeholder: 'Select draft type',
          type: 'select',
          options: ['Refund Request', 'Consumer Complaint', 'Warranty Claim'],
        },
        {
          id: 'company',
          question: 'Which company or seller is this addressed to?',
          placeholder: 'e.g. Online Store Support',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  if (/\b(bill|invoice|receipt|statement|electricity|water|phone|fee notice|challan|notice|explain.*bill)\b/.test(q)) {
    return {
      category: 'Everyday Help',
      tool: 'help-bill-explainer',
      title: 'Bill & Notice Explainer',
      summary: 'Paste text from a bill or notice to get a plain-language breakdown of charges, due dates, and practical next steps.',
      followUps: [],
      matched: true,
      mode: 'fallback',
      note,
    };
  }

  return {
    category: 'Unmatched',
    tool: 'none',
    title: 'No exact tool found for that request',
    summary:
      'Commonly only routes to tools that work end-to-end. Your request does not match our current forms, documents, file tools, or everyday help templates.',
    followUps: [],
    matched: false,
    mode: 'fallback',
    note,
  };
}

function humanizeFieldName(name: string): { label: string; help: string } {
  const cleaned = name
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  const label = cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'Form field';
  return {
    label,
    help: `Enter the value requested for "${label}" as shown on your supporting documents.`,
  };
}

function localExplainBill(text: string, note?: string) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const amountMatches = text.match(/(?:₹|Rs\.?|INR|\$|USD|EUR|€)\s?[\d,]+(?:\.\d{1,2})?/gi) ?? [];
  const dateMatches =
    text.match(
      /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4})\b/gi
    ) ?? [];

  const lineItems = lines
    .filter((line) => /\d/.test(line) && line.length <= 120)
    .slice(0, 8);

  const actionSteps: string[] = [
    'Verify the account number, billing period, and total payable figure against your previous bill.',
    dateMatches.length > 0
      ? `Check the highlighted dates (${dateMatches.slice(0, 3).join(', ')}) to confirm the payment due date.`
      : 'Confirm the payment due date directly on the original statement before paying.',
    'Keep a copy of the payment receipt or transaction reference after settling the bill.',
  ];

  const cautions: string[] = [
    'Check for late fees, arrears, or one-time adjustments that may differ from your usual charges.',
    'If a charge looks unfamiliar, contact the billing provider using their official customer support number.',
  ];

  const summaryParts: string[] = [];
  summaryParts.push(`Found ${lines.length} readable lines in the pasted notice.`);
  if (amountMatches.length > 0) {
    summaryParts.push(`Detected monetary amounts: ${Array.from(new Set(amountMatches)).slice(0, 5).join(', ')}.`);
  }
  if (dateMatches.length > 0) {
    summaryParts.push(`Detected dates: ${Array.from(new Set(dateMatches)).slice(0, 4).join(', ')}.`);
  }

  return {
    summary: summaryParts.join(' '),
    lineItems: lineItems.length > 0 ? lineItems : lines.slice(0, 5),
    actionSteps,
    cautions,
    disclaimer: 'Guidance only — not legal, financial, or official advice.',
    mode: 'fallback' as const,
    note,
  };
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  const rawTrustProxy = Number.parseInt(String(process.env.TRUST_PROXY_HOPS ?? '1').trim(), 10);
  const trustProxyHops =
    Number.isFinite(rawTrustProxy) && rawTrustProxy >= 0 && rawTrustProxy <= 5 ? rawTrustProxy : 1;
  app.set('trust proxy', trustProxyHops);

  // Security headers (iframe-compatible for AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com https://www.google.com https://www.recaptcha.net",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' https: wss:",
        "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com https://www.recaptcha.net",
        "object-src 'none'",
        "base-uri 'self'",
      ].join('; ')
    );
    if (IS_PROD) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Liveness/readiness endpoint for Cloud Run (exempt from /api rate limiter)
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok', service: 'commonly-api' });
  });

  // Direct attachment download for Building in Public posters (Day 01 / Day 02 / Day 04 / Day 05 / Day 06 / Day 07, PNG/JPG)
  const ALLOWED_POSTERS = new Set(['day1', 'day2', 'day4', 'day5', 'day6', 'day7']);
  app.get('/api/posters/:day', (req, res) => {
    const day = String(req.params.day || '').toLowerCase();
    if (!ALLOWED_POSTERS.has(day)) {
      res.status(404).json({ error: 'Poster not found.' });
      return;
    }
    const format = req.query.format === 'jpg' ? 'jpg' : 'png';
    const fileName = `commonly-${day}-poster.${format}`;
    const candidates = [
      path.resolve(__dirname, 'public', fileName),
      path.resolve(__dirname, 'dist', fileName),
    ];
    const target = candidates.find((p) => fs.existsSync(p));
    if (!target) {
      res.status(404).json({ error: 'Poster file not found.' });
      return;
    }
    res.setHeader('Content-Type', format === 'png' ? 'image/png' : 'image/jpeg');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.sendFile(target);
  });

  // Direct attachment downloads for official Commonly founder letter (1-page PDF / DOCX)
  let cachedLogoBytes: Buffer | undefined;
  const getLetterLogoBytes = (): Buffer | undefined => {
    if (cachedLogoBytes) return cachedLogoBytes;
    const candidates = [
      path.resolve(__dirname, 'public', 'commonly-logo-mark.png'),
      path.resolve(__dirname, 'dist', 'commonly-logo-mark.png'),
    ];
    const target = candidates.find((p) => fs.existsSync(p));
    if (target) {
      cachedLogoBytes = fs.readFileSync(target);
    }
    return cachedLogoBytes;
  };

  app.get('/api/letter/pdf', async (req, res) => {
    try {
      const pdfBytes = await generateLetterPdfBytes({
        founderName: typeof req.query.founder === 'string' ? req.query.founder : undefined,
        recipient: typeof req.query.to === 'string' ? req.query.to : undefined,
        salutation: typeof req.query.opening === 'string' ? req.query.opening : undefined,
        logoBytes: getLetterLogoBytes(),
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="commonly-official-letter.pdf"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.from(pdfBytes));
    } catch (err) {
      console.error('Letter PDF generation error:', err);
      res.status(500).json({ error: 'Could not generate PDF letter.' });
    }
  });

  app.get('/api/letter/docx', async (req, res) => {
    try {
      const buffer = await generateLetterDocxBuffer({
        founderName: typeof req.query.founder === 'string' ? req.query.founder : undefined,
        recipient: typeof req.query.to === 'string' ? req.query.to : undefined,
        salutation: typeof req.query.opening === 'string' ? req.query.opening : undefined,
        logoBytes: getLetterLogoBytes(),
      });
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader('Content-Disposition', 'attachment; filename="commonly-official-letter.docx"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      console.error('Letter DOCX generation error:', err);
      res.status(500).json({ error: 'Could not generate DOCX letter.' });
    }
  });

  // Strict CORS allowlist for cross-origin frontend requests (e.g. Vercel -> Cloud Run).
  // Requests with no Origin header (webhooks, curl, health checks) pass through unchanged.
  app.use((req, res, next) => {
    const rawOrigin = req.headers.origin;
    if (!rawOrigin) {
      next();
      return;
    }

    const normalizedOrigin = rawOrigin.replace(/\/+$/, '');
    if (ALLOWED_ORIGINS.has(normalizedOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type,X-Org-Id');
      res.setHeader('Access-Control-Max-Age', '600');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
      return;
    }

    if (req.method === 'OPTIONS' && req.path.startsWith('/api')) {
      res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
      return;
    }
    next();
  });

  // Lightweight sliding-window API rate limiter (public AI routes enforce per-IP + global daily cap;
  // authenticated /api/security/assistant* routes enforce user + org + global daily caps after requireAuth)
  const rateHits = new Map<string, number[]>();
  const PUBLIC_AI_ROUTE_PATTERN = /^\/api\/(problem-finder|explain-bill|explain-pdf-fields|company-draft|auto-fill-form|assistant\/chat)\b/;
  app.use('/api', async (req, res, next) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const recent = (rateHits.get(key) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= 180) {
      res.status(429).json({ error: 'Too many API requests. Please wait a moment and try again.' });
      return;
    }
    recent.push(now);
    rateHits.set(key, recent);
    if (rateHits.size > 5000) rateHits.clear();

    if (PUBLIC_AI_ROUTE_PATTERN.test(req.originalUrl)) {
      const outcome = await defaultFairUseLimiter.consumeAiQuota({ ip: key });
      if (!outcome.allowed) {
        res.setHeader('Retry-After', String(outcome.retryAfterSeconds));
        res.status(429).json({
          error: outcome.reason || 'Too many AI requests. Please wait a minute and try again.',
          limitScope: outcome.scope,
        });
        return;
      }
    }
    next();
  });

  // Mount GitHub webhook router BEFORE express.json so raw body HMAC-SHA256 verification works cleanly
  app.use('/api/integrations/github', createGitHubWebhookRouter());
  // Mount Commonly API router
  app.use('/api/security', createSecurityApiRouter());
  // Mount internal scan queue worker (authenticated by SCAN_WORKER_SECRET)
  app.use('/api/internal', createInternalWorkerRouter());

  app.use(express.json({ limit: '64kb' }));

  app.post('/api/problem-finder', async (req, res) => {
    const query = sanitizeText(req.body?.query, 1000);
    if (!query || query.length < 3) {
      res.status(400).json({ error: 'Please describe what you need help with (at least 3 characters).' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.json(keywordRouteProblem(query, 'AI routing not configured'));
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
          model: 'gemini-3.5-flash-lite',
          input: query,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'minimal' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                category: { type: 'string' },
                tool: {
                  type: 'string',
                  enum: [
                    'form-scholarship',
                    'form-pdf-upload',
                    'form-autofill-assistant',
                    'biz-invoice',
                    'biz-proposal',
                    'biz-bug-report',
                    'biz-meeting-notes',
                    'biz-nda-explainer',
                    'biz-release-checklist',
                    'biz-prd',
                    'biz-support-reply',
                    'biz-hr-docs',
                    'biz-sop',
                    'biz-security-policy',
                    'biz-vendor-eval',
                    'tool-image-to-pdf',
                    'tool-pdf-merge',
                    'tool-pdf-compress',
                    'tool-image-resize',
                    'tool-scam-check',
                    'doc-application-letter',
                    'doc-cover-letter',
                    'doc-resume',
                    'help-complaint-letter',
                    'help-bill-explainer',
                    'none',
                  ],
                },
                title: { type: 'string' },
                summary: { type: 'string' },
                followUps: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      question: { type: 'string' },
                      placeholder: { type: 'string' },
                      type: { type: 'string', enum: ['text', 'textarea', 'select'] },
                      options: { type: 'array', items: { type: 'string' } },
                    },
                    required: ['id', 'question', 'placeholder', 'type'],
                  },
                },
              },
              required: ['category', 'tool', 'title', 'summary', 'followUps'],
            },
          },
        },
        { primaryTimeoutMs: 10000, fallbackTimeoutMs: 12000 }
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.json(keywordRouteProblem(query, 'AI routing returned an empty response — using instant browser routing'));
        return;
      }

      const parsed = JSON.parse(stripJsonFences(rawText)) as {
        category?: string;
        tool?: string;
        title?: string;
        summary?: string;
        followUps?: FollowUpQuestion[];
      };

      const toolId: ValidToolId = VALID_TOOL_IDS.has(parsed.tool as ValidToolId)
        ? (parsed.tool as ValidToolId)
        : 'none';

      const followUps: FollowUpQuestion[] =
        toolId === 'tool-scam-check'
          ? []
          : Array.isArray(parsed.followUps)
            ? parsed.followUps.slice(0, 3).map((q, idx): FollowUpQuestion => ({
            id: sanitizeText(q.id, 40) || `q_${idx}`,
            question: sanitizeText(q.question, 160),
            placeholder: sanitizeText(q.placeholder, 100),
            type: q.type === 'select' ? 'select' : q.type === 'textarea' ? 'textarea' : 'text',
            options: Array.isArray(q.options) ? q.options.slice(0, 6).map((o) => sanitizeText(o, 60)) : undefined,
          }))
        : [];

      res.json({
        category: sanitizeText(parsed.category, 60) || 'General',
        tool: toolId,
        title: sanitizeText(parsed.title, 120) || 'Recommended solution',
        summary: sanitizeText(parsed.summary, 320) || '',
        followUps,
        matched: toolId !== 'none',
        mode: 'ai',
      } satisfies ProblemFinderResult);
    } catch (err) {
      console.error('problem-finder AI error:', err instanceof Error ? err.message : err);
      res.json(keywordRouteProblem(query, 'AI routing temporarily busy — using instant browser routing.'));
    }
  });

  app.post('/api/explain-pdf-fields', async (req, res) => {
    const rawFields = req.body?.fields;
    if (!Array.isArray(rawFields) || rawFields.length === 0) {
      res.status(400).json({ error: 'No PDF form field metadata was provided.' });
      return;
    }

    const fields = rawFields.slice(0, 80).map((f: Record<string, unknown>) => ({
      name: sanitizeText(f?.name, 120),
      type: sanitizeText(f?.type, 40) || 'text',
      options: Array.isArray(f?.options)
        ? f.options.slice(0, 20).map((o) => sanitizeText(o, 60)).filter(Boolean)
        : undefined,
    }));

    const ai = getGeminiClient();
    if (!ai) {
      res.json({
        mode: 'fallback',
        note: 'AI field explanation not configured — showing readable field labels.',
        explanations: fields.map((f) => ({
          name: f.name,
          ...humanizeFieldName(f.name),
        })),
      });
      return;
    }

    try {
      const { interaction } = await runGeminiWithFallback(ai, {
        model: 'gemini-helium',
        input: JSON.stringify(fields),
        system_instruction:
          'You explain PDF AcroForm field names in plain, simple everyday English so anyone can fill them accurately. Never ask for passwords, OTPs, PINs, or payment card numbers; if a field looks sensitive, warn the user to leave it blank or verify on the official portal. Return one entry per field name.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              explanations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    label: { type: 'string' },
                    help: { type: 'string' },
                    example: { type: 'string' },
                  },
                  required: ['name', 'label', 'help'],
                },
              },
            },
            required: ['explanations'],
          },
        },
      });

      const parsed = JSON.parse(stripJsonFences(interaction.output_text?.trim() || '{}')) as {
        explanations?: Array<{ name: string; label: string; help: string; example?: string }>;
      };
      const byName = new Map<string, { name: string; label: string; help: string; example?: string }>();
      for (const item of parsed.explanations ?? []) {
        if (item?.name) {
          byName.set(item.name, {
            name: item.name,
            label: sanitizeText(item.label, 100) || humanizeFieldName(item.name).label,
            help: sanitizeText(item.help, 240) || humanizeFieldName(item.name).help,
            example: item.example ? sanitizeText(item.example, 80) : undefined,
          });
        }
      }

      res.json({
        mode: 'ai',
        explanations: fields.map((f) => byName.get(f.name) ?? { name: f.name, ...humanizeFieldName(f.name) }),
      });
    } catch (err) {
      console.error('explain-pdf-fields AI error:', err instanceof Error ? err.message : err);
      res.json({
        mode: 'fallback',
        note: 'AI field explanation was temporarily slow — showing readable field labels.',
        explanations: fields.map((f) => ({
          name: f.name,
          ...humanizeFieldName(f.name),
        })),
      });
    }
  });

  app.post('/api/explain-bill', async (req, res) => {
    const text = sanitizeText(req.body?.text, 6000);
    if (!text || text.length < 15) {
      res.status(400).json({ error: 'Please paste at least 15 characters from your bill or notice.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.json(localExplainBill(text, 'AI explainer not configured — showing local text breakdown.'));
      return;
    }

    try {
      const { interaction } = await runGeminiWithFallback(ai, {
        model: 'gemini-helium',
        input: text,
        system_instruction:
          'Explain the pasted utility bill, invoice, fee notice, or official notice in clear, plain everyday language. Extract key charges/line items, important dates or action steps, and things to double-check. Keep tone calm and practical. Do not give legal or financial advice; include a short guidance-only disclaimer.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              lineItems: { type: 'array', items: { type: 'string' } },
              actionSteps: { type: 'array', items: { type: 'string' } },
              cautions: { type: 'array', items: { type: 'string' } },
              disclaimer: { type: 'string' },
            },
            required: ['summary', 'lineItems', 'actionSteps', 'cautions', 'disclaimer'],
          },
        },
      });

      const parsed = JSON.parse(stripJsonFences(interaction.output_text?.trim() || '{}')) as {
        summary?: string;
        lineItems?: string[];
        actionSteps?: string[];
        cautions?: string[];
        disclaimer?: string;
      };

      res.json({
        summary: sanitizeText(parsed.summary, 600) || 'Plain-language summary generated.',
        lineItems: Array.isArray(parsed.lineItems)
          ? parsed.lineItems.slice(0, 12).map((s) => sanitizeText(s, 180)).filter(Boolean)
          : [],
        actionSteps: Array.isArray(parsed.actionSteps)
          ? parsed.actionSteps.slice(0, 8).map((s) => sanitizeText(s, 200)).filter(Boolean)
          : [],
        cautions: Array.isArray(parsed.cautions)
          ? parsed.cautions.slice(0, 6).map((s) => sanitizeText(s, 200)).filter(Boolean)
          : [],
        disclaimer:
          sanitizeText(parsed.disclaimer, 180) || 'Guidance only — not legal, financial, or official advice.',
        mode: 'ai',
      });
    } catch (err) {
      console.error('explain-bill AI error:', err instanceof Error ? err.message : err);
      res.json(localExplainBill(text, 'AI explainer was temporarily unavailable — showing local text breakdown.'));
    }
  });

  // Sensitive field detector so credentials & government IDs are NEVER auto-filled
  const SENSITIVE_FIELD_RE =
    /\b(password|passcode|otp|pin|cvv|cvc|card\s*number|credit\s*card|debit\s*card|bank\s*account|ifsc|routing\s*number|aadhaar|aadhar|pan\s*number|ssn|social\s*security|passport\s*number|driver'?s?\s*licen[cs]e|secret|api\s*key|token|signature)\b/i;

  interface AutoFillProfile {
    fullName: string;
    email: string;
    phone: string;
    dob: string;
    city: string;
    address: string;
    organization: string;
    roleOrCourse: string;
    educationOrBackground: string;
    bioOrPurpose: string;
    websiteOrPortfolio: string;
    taxOrGst: string;
  }

  function localAutoFillField(
    fieldName: string,
    profile: AutoFillProfile,
    goalNote: string
  ): { value: string; reason: string; status: 'filled' | 'needs_review' | 'sensitive' } {
    if (SENSITIVE_FIELD_RE.test(fieldName)) {
      return {
        value: '',
        reason: 'Sensitive field detected. Leave blank here and enter it directly only on the official portal.',
        status: 'sensitive',
      };
    }

    const f = fieldName.toLowerCase();
    const today = new Date().toISOString().slice(0, 10);

    if (/\b(full\s*name|applicant\s*name|student\s*name|candidate|contact\s*name|your\s*name|name)\b/.test(f) && !/\b(company|school|college|university|institution|project|scholarship|course|manager|father|mother|parent)\b/.test(f)) {
      return profile.fullName
        ? { value: profile.fullName, reason: 'Matched from your saved Full Name.', status: 'filled' }
        : { value: '', reason: 'Add your Full Name to your profile to auto-fill.', status: 'needs_review' };
    }
    if (/\b(first\s*name|given\s*name)\b/.test(f)) {
      const first = profile.fullName.split(/\s+/)[0] || '';
      return first
        ? { value: first, reason: 'Extracted first name from your profile.', status: 'filled' }
        : { value: '', reason: 'Add your Full Name to your profile.', status: 'needs_review' };
    }
    if (/\b(last\s*name|surname|family\s*name)\b/.test(f)) {
      const parts = profile.fullName.split(/\s+/);
      const last = parts.length > 1 ? parts.slice(1).join(' ') : '';
      return last
        ? { value: last, reason: 'Extracted last name from your profile.', status: 'filled' }
        : { value: '', reason: 'Add your last name in your profile.', status: 'needs_review' };
    }
    if (/\b(e-?mail|mail\s*id)\b/.test(f)) {
      return profile.email
        ? { value: profile.email, reason: 'Matched from your saved Email.', status: 'filled' }
        : { value: '', reason: 'Add your Email in your profile.', status: 'needs_review' };
    }
    if (/\b(phone|mobile|contact\s*number|tel|whatsapp|cell)\b/.test(f)) {
      return profile.phone
        ? { value: profile.phone, reason: 'Matched from your saved Phone.', status: 'filled' }
        : { value: '', reason: 'Add your Phone number in your profile.', status: 'needs_review' };
    }
    if (/\b(dob|date\s*of\s*birth|birth\s*date|birthday)\b/.test(f)) {
      return profile.dob
        ? { value: profile.dob, reason: 'Matched from your saved Date of Birth.', status: 'filled' }
        : { value: '', reason: 'Enter your date of birth.', status: 'needs_review' };
    }
    if (/\b(address|street|mailing|residence|location)\b/.test(f)) {
      const val = [profile.address, profile.city].filter(Boolean).join(', ');
      return val
        ? { value: val, reason: 'Combined from your saved Address and City.', status: 'filled' }
        : { value: '', reason: 'Add your address or city in your profile.', status: 'needs_review' };
    }
    if (/\b(city|town|district|state)\b/.test(f)) {
      return profile.city
        ? { value: profile.city, reason: 'Matched from your saved City.', status: 'filled' }
        : { value: '', reason: 'Add your city in your profile.', status: 'needs_review' };
    }
    if (/\b(company|organisation|organization|employer|vendor|agency|college|school|university|institution)\b/.test(f)) {
      return profile.organization
        ? { value: profile.organization, reason: 'Matched from your saved Organization / College.', status: 'filled' }
        : { value: '', reason: 'Add your company or college name.', status: 'needs_review' };
    }
    if (/\b(role|title|designation|position|course|program|degree|year|branch|department)\b/.test(f)) {
      return profile.roleOrCourse
        ? { value: profile.roleOrCourse, reason: 'Matched from your saved Role / Course.', status: 'filled' }
        : { value: '', reason: 'Add your role or course.', status: 'needs_review' };
    }
    if (/\b(education|qualification|academic|background|degree|gpa|cgpa|experience|skills)\b/.test(f)) {
      return profile.educationOrBackground
        ? { value: profile.educationOrBackground, reason: 'Matched from your saved Background summary.', status: 'filled' }
        : { value: '', reason: 'Add your education or experience summary.', status: 'needs_review' };
    }
    if (/\b(website|portfolio|linkedin|github|url|link)\b/.test(f)) {
      return profile.websiteOrPortfolio
        ? { value: profile.websiteOrPortfolio, reason: 'Matched from your saved Portfolio / Website.', status: 'filled' }
        : { value: '', reason: 'Optional — add a portfolio or company URL.', status: 'needs_review' };
    }
    if (/\b(gst|gstin|tax\s*id|ein|vat|business\s*reg)\b/.test(f)) {
      return profile.taxOrGst
        ? { value: profile.taxOrGst, reason: 'Matched from your saved Business Tax / GST label.', status: 'filled' }
        : { value: '', reason: 'Enter your official business tax/GST ID only when required.', status: 'needs_review' };
    }
    if (/\b(date|today|submission\s*date)\b/.test(f)) {
      return { value: today, reason: "Filled with today's date (YYYY-MM-DD).", status: 'filled' };
    }
    if (/\b(reason|purpose|statement|bio|about|summary|description|message|cover|why|goal|objective|notes|comments|details)\b/.test(f)) {
      const drafted = goalNote || profile.bioOrPurpose;
      return drafted
        ? {
            value: drafted,
            reason: goalNote
              ? 'Drafted from your form goal note. Please review before submitting.'
              : 'Drafted from your saved Bio / Purpose. Please review.',
            status: 'needs_review',
          }
        : { value: '', reason: 'Add a short goal note above so we can draft this answer.', status: 'needs_review' };
    }
    if (/\b(subject|topic|title)\b/.test(f) && goalNote) {
      return {
        value: goalNote.slice(0, 120),
        reason: 'Suggested from your form goal note.',
        status: 'needs_review',
      };
    }

    return {
      value: '',
      reason: 'Could not match this field automatically — please fill it in manually.',
      status: 'needs_review',
    };
  }

  app.post('/api/auto-fill-form', async (req, res) => {
    const rawFields = req.body?.fields;
    if (!Array.isArray(rawFields) || rawFields.length === 0) {
      res.status(400).json({ error: 'Please provide at least one form field to auto-fill.' });
      return;
    }

    const fields = rawFields
      .slice(0, 60)
      .map((f: unknown) => {
        if (typeof f === 'string') return sanitizeText(f, 160);
        if (f && typeof f === 'object' && 'name' in f) {
          return sanitizeText((f as { name?: unknown }).name, 160);
        }
        return '';
      })
      .filter(Boolean);

    if (fields.length === 0) {
      res.status(400).json({ error: 'No valid form field labels were found.' });
      return;
    }

    const p = (req.body?.profile ?? {}) as Record<string, unknown>;
    const profile: AutoFillProfile = {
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
      taxOrGst: sanitizeText(p.taxOrGst, 60),
    };
    const goalNote = sanitizeText(req.body?.goalNote, 800);

    // Always pre-flag sensitive fields server-side so they are NEVER sent to AI or filled
    const safeFields = fields.filter((name) => !SENSITIVE_FIELD_RE.test(name));
    const localMap = new Map<string, { value: string; reason: string; status: 'filled' | 'needs_review' | 'sensitive' }>();
    for (const name of fields) {
      localMap.set(name, localAutoFillField(name, profile, goalNote));
    }

    const ai = getGeminiClient();
    if (!ai || safeFields.length === 0) {
      res.json({
        mode: 'fallback',
        note: ai
          ? 'Sensitive fields were kept blank for your safety.'
          : 'Auto-filled locally using your saved profile and form goal.',
        results: fields.map((name) => ({ name, ...(localMap.get(name)!) })),
      });
      return;
    }

    try {
      const { interaction } = await runGeminiWithFallback(ai, {
        model: 'gemini-helium',
        input: JSON.stringify({
          formFields: safeFields,
          userProfile: profile,
          goalNote,
          today: new Date().toISOString().slice(0, 10),
        }),
        system_instruction:
          'You are COMMONLY Form Auto-Fill Assistant. Draft accurate, concise answers to formFields strictly from userProfile and goalNote. NEVER invent facts, IDs, grades, salaries, dates, or legal claims that are not supported by userProfile or goalNote; if unknown, return empty value "" and status "needs_review" with a short plain-English reason. NEVER populate passwords, OTPs, PINs, card numbers, bank accounts, Aadhaar, PAN, SSN, or passport numbers (set status "sensitive" and value ""). Mark drafted prose answers (bio, purpose, message, reason) as "needs_review" so the user reviews them before submitting. Return one entry per field in formFields.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              results: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    value: { type: 'string' },
                    reason: { type: 'string' },
                    status: { type: 'string', enum: ['filled', 'needs_review', 'sensitive'] },
                  },
                  required: ['name', 'value', 'reason', 'status'],
                },
              },
            },
            required: ['results'],
          },
        },
      });

      const parsed = JSON.parse(stripJsonFences(interaction.output_text?.trim() || '{}')) as {
        results?: Array<{ name: string; value: string; reason: string; status: 'filled' | 'needs_review' | 'sensitive' }>;
      };

      const aiMap = new Map<string, { value: string; reason: string; status: 'filled' | 'needs_review' | 'sensitive' }>();
      for (const item of parsed.results ?? []) {
        if (!item?.name) continue;
        if (SENSITIVE_FIELD_RE.test(item.name) || item.status === 'sensitive') {
          aiMap.set(item.name, {
            value: '',
            reason: 'Sensitive field detected. Leave blank here and enter it directly on the official portal.',
            status: 'sensitive',
          });
        } else {
          aiMap.set(item.name, {
            value: sanitizeText(item.value, 1500),
            reason: sanitizeText(item.reason, 220) || 'Drafted from your profile.',
            status: item.status === 'filled' && item.value ? 'filled' : 'needs_review',
          });
        }
      }

      res.json({
        mode: 'ai',
        results: fields.map((name) => ({
          name,
          ...(SENSITIVE_FIELD_RE.test(name) ? localMap.get(name)! : aiMap.get(name) ?? localMap.get(name)!),
        })),
      });
    } catch (err) {
      console.error('auto-fill-form AI error:', err instanceof Error ? err.message : err);
      res.json({
        mode: 'fallback',
        note: 'AI was temporarily slow — auto-filled locally using your saved profile.',
        results: fields.map((name) => ({ name, ...(localMap.get(name)!) })),
      });
    }
  });

  function localMeetingNotesExtract(text: string) {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean);

    const actionItems = lines.filter((l) =>
      /\b(todo|action|will|needs? to|follow up|assign|due|by (mon|tue|wed|thu|fri|sat|sun|tomorrow|next)|deadline|owner|fix|ship|send|prepare|review)\b/i.test(l)
    );
    const decisions = lines.filter((l) =>
      /\b(decided|agreed|approved|confirmed|ship|launch|go with|finalized|chosen)\b/i.test(l)
    );
    const openQuestions = lines.filter((l) => l.includes('?') || /\b(tbd|open question|unclear|pending|confirm)\b/i.test(l));

    return {
      summary: lines.slice(0, 3).join(' ').slice(0, 420) || 'Notes parsed into sections below.',
      decisions: decisions.length > 0 ? decisions.slice(0, 8) : ['Review the notes below to confirm final decisions.'],
      actionItems: actionItems.length > 0 ? actionItems.slice(0, 10) : lines.slice(0, 5),
      openQuestions: openQuestions.length > 0 ? openQuestions.slice(0, 6) : [],
    };
  }

  function localNdaExplain(text: string) {
    const lower = text.toLowerCase();
    const obligations: string[] = [];
    const watchOuts: string[] = [];

    if (/confidential|non[- ]?disclosure/.test(lower)) {
      obligations.push('Both or specified parties must keep shared non-public information private and use it only for the agreed purpose.');
    }
    if (/ip|intellectual property|work product|ownership|assign/.test(lower)) {
      obligations.push('Check who owns code, designs, and deliverables created during the project.');
      watchOuts.push('IP assignment wording may transfer ownership of reusable templates or background libraries unless excluded.');
    }
    if (/terminat|cancel|notice/.test(lower)) {
      obligations.push('Review the written notice period required before either side can end the agreement.');
    }
    if (/indemnif|liability|damages/.test(lower)) {
      watchOuts.push('Look for liability caps — uncapped indemnity can expose a small software team to high financial risk.');
    }
    if (/non[- ]?compete|non[- ]?solicit|exclusiv/.test(lower)) {
      watchOuts.push('Exclusivity or non-compete clauses may restrict working with similar clients or industries.');
    }
    if (/payment|invoice|net\s*\d+|fee/.test(lower)) {
      obligations.push('Confirm payment milestones, invoice due window (e.g., Net 15 / Net 30), and late-fee terms.');
    }

    const durations = text.match(/\b\d+\s*(?:days?|months?|years?)\b/gi) ?? [];
    if (durations.length > 0) {
      obligations.push(`Timeframes mentioned in the text: ${Array.from(new Set(durations)).slice(0, 6).join(', ')}.`);
    }

    return {
      summary: `Scanned ${text.split(/\s+/).length} words of contract text for everyday obligations, deadlines, and clauses worth double-checking.`,
      obligations:
        obligations.length > 0
          ? obligations
          : ['Double-check who is bound by the clause, what action is required, and how long it applies.'],
      watchOuts:
        watchOuts.length > 0
          ? watchOuts
          : ['Confirm exact definitions, survival period after termination, and governing law/jurisdiction.'],
      disclaimer: 'Guidance only — not legal advice. Consult a qualified lawyer before signing.',
    };
  }

  app.post('/api/company-draft', async (req, res) => {
    const task = sanitizeText(req.body?.task, 40);
    const input = sanitizeText(req.body?.input, 6000);
    if (!input || input.length < 10) {
      res.status(400).json({ error: 'Please enter a bit more detail (at least 10 characters).' });
      return;
    }

    const ai = getGeminiClient();

    if (task === 'meeting-notes') {
      if (!ai) {
        res.json({ mode: 'fallback', ...localMeetingNotesExtract(input) });
        return;
      }
      try {
        const { interaction } = await runGeminiWithFallback(ai, {
          model: 'gemini-helium',
          input,
          system_instruction:
            'Extract a concise summary, concrete decisions made, clear action items (include owner/due date if mentioned), and open questions from raw software team or client meeting notes. Do not invent facts or owners.',
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summary: { type: 'string' },
                decisions: { type: 'array', items: { type: 'string' } },
                actionItems: { type: 'array', items: { type: 'string' } },
                openQuestions: { type: 'array', items: { type: 'string' } },
              },
              required: ['summary', 'decisions', 'actionItems', 'openQuestions'],
            },
          },
        });
        const parsed = JSON.parse(stripJsonFences(interaction.output_text?.trim() || '{}'));
        res.json({
          mode: 'ai',
          summary: sanitizeText(parsed.summary, 600),
          decisions: Array.isArray(parsed.decisions) ? parsed.decisions.slice(0, 10).map((s: unknown) => sanitizeText(s, 240)).filter(Boolean) : [],
          actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems.slice(0, 12).map((s: unknown) => sanitizeText(s, 260)).filter(Boolean) : [],
          openQuestions: Array.isArray(parsed.openQuestions) ? parsed.openQuestions.slice(0, 8).map((s: unknown) => sanitizeText(s, 240)).filter(Boolean) : [],
        });
      } catch (err) {
        console.error('company-draft meeting-notes AI error:', err instanceof Error ? err.message : err);
        res.json({ mode: 'fallback', ...localMeetingNotesExtract(input) });
      }
      return;
    }

    if (task === 'nda-explainer') {
      if (!ai) {
        res.json({ mode: 'fallback', ...localNdaExplain(input) });
        return;
      }
      try {
        const { interaction } = await runGeminiWithFallback(ai, {
          model: 'gemini-helium',
          input,
          system_instruction:
            'Explain the pasted NDA, SLA, freelance contract, or MSA clause in calm, plain everyday English for a software founder or student. List key obligations/deadlines and practical watch-outs. Do not give legal advice; include a short guidance-only disclaimer.',
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summary: { type: 'string' },
                obligations: { type: 'array', items: { type: 'string' } },
                watchOuts: { type: 'array', items: { type: 'string' } },
                disclaimer: { type: 'string' },
              },
              required: ['summary', 'obligations', 'watchOuts', 'disclaimer'],
            },
          },
        });
        const parsed = JSON.parse(stripJsonFences(interaction.output_text?.trim() || '{}'));
        res.json({
          mode: 'ai',
          summary: sanitizeText(parsed.summary, 600),
          obligations: Array.isArray(parsed.obligations) ? parsed.obligations.slice(0, 10).map((s: unknown) => sanitizeText(s, 260)).filter(Boolean) : [],
          watchOuts: Array.isArray(parsed.watchOuts) ? parsed.watchOuts.slice(0, 8).map((s: unknown) => sanitizeText(s, 260)).filter(Boolean) : [],
          disclaimer: sanitizeText(parsed.disclaimer, 200) || 'Guidance only — not legal advice.',
        });
      } catch (err) {
        console.error('company-draft nda-explainer AI error:', err instanceof Error ? err.message : err);
        res.json({ mode: 'fallback', ...localNdaExplain(input) });
      }
      return;
    }

    const textDraftPrompts: Record<string, string> = {
      proposal:
        'Polish the provided software project brief into a clean, realistic, plain-English Statement of Work / Proposal body (plain text, no markdown stars). Include Objective, Scope of Work, Deliverables, Timeline, Out of Scope, and Acceptance Criteria. Never invent pricing or metrics not present in the input.',
      prd:
        'Turn the provided feature or product notes into a crisp, practical Product Requirements Document (PRD) in plain text (no markdown stars or hashtags). Include Problem Statement, Target Users, User Stories, Functional & API Notes, Edge Cases, Acceptance Criteria, and Success Metrics to track. Do not invent fake numbers or guarantees.',
      'support-reply':
        'Rewrite the provided customer support issue into a calm, empathetic, clear, and professional email reply in plain text (no markdown). Acknowledge the frustration without blaming the customer, state only the facts provided, explain clear next steps and timelines, and keep placeholders in brackets if details are missing. Never promise refunds or legal commitments not stated in the input.',
      'hr-docs':
        'Polish the provided HR draft (job description, offer letter, internship certificate, or experience letter) into clean, fair, professional plain text suitable for A4 PDF export (no markdown stars). Preserve exact role, dates, company name, and compensation; use bracketed placeholders for missing fields. Do not invent company policies.',
      sop:
        'Structure the provided rough workflow notes into a clear Standard Operating Procedure (SOP) in plain text (no markdown stars). Include Purpose, Owner & Audience, Prerequisites, Numbered Steps, Quality Check, and Escalation Path. Keep language simple and actionable for new team members.',
      'security-policy':
        'Polish the provided company security or privacy draft into a clear, plain-language internal baseline document in plain text (no markdown stars). Include Scope, Core Responsibilities, Practical Safeguards, Incident Escalation Steps, and a brief note that this is a starter template for internal review and not legal or certification advice.',
    };

    const promptInstruction = textDraftPrompts[task];
    if (promptInstruction) {
      if (!ai) {
        res.json({ mode: 'fallback', draft: input });
        return;
      }
      try {
        const { interaction } = await runGeminiWithFallback(ai, {
          model: 'gemini-helium',
          input,
          system_instruction: promptInstruction,
          generation_config: { thinking_level: 'low' },
          store: false,
        });
        res.json({ mode: 'ai', draft: sanitizeText(interaction.output_text, 4500) || input });
      } catch (err) {
        console.error(`company-draft ${task} AI error:`, err instanceof Error ? err.message : err);
        res.json({ mode: 'fallback', draft: input });
      }
      return;
    }

    res.status(400).json({ error: 'Unsupported draft task.' });
  });

  // Site-wide Commonly AI Assistant (stateless multi-turn Interactions API + allowlisted route suggestions)
  const ASSISTANT_ALLOWED_ROUTES = new Set([
    '/',
    '/security',
    '/security/repositories',
    '/security/findings',
    '/security/assistant',
    '/security/scans',
    '/security/reports',
    '/security/documents',
    '/security/compliance',
    '/security/digest',
    '/security/audit',
    '/security/team',
    '/security/integrations',
    '/security/settings',
    '/workspace',
    '/forms',
    '/documents',
    '/tools',
    '/scam-check',
    '/calculators',
    '/everyday-help',
    '/intro',
    '/poster',
    '/letter',
    '/trust',
    '/auth',
  ]);

  app.post('/api/assistant/chat', async (req, res) => {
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
        const text = sanitizeText(rec.text, 1200);
        return text ? { role, text } : null;
      })
      .filter((m): m is { role: 'user' | 'assistant'; text: string } => m !== null);

    if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
      res.status(400).json({ error: 'The latest message must be from the user.' });
      return;
    }

    const currentRoute = sanitizeText(req.body?.currentRoute, 80) || '/';

    // Instant 0ms fast-path for simple theme / navigation commands
    const latestNorm = messages[messages.length - 1].text
      .trim()
      .toLowerCase()
      .replace(/[.!?]+$/g, '')
      .replace(/\s+/g, ' ');
    if (latestNorm && !latestNorm.includes(' and ') && !latestNorm.includes(',')) {
      if (/^(switch|change|turn|set)\s+(to\s+|on\s+|the\s+theme\s+to\s+)?dark(\s+mode|\s+theme)?$|^dark mode$/.test(latestNorm)) {
        res.json({
          reply: 'Switched to dark mode.',
          suggestedActions: [],
          clientActions: [{ type: 'set_theme', theme: 'dark' }],
          executedActions: [{ tool: 'set_theme', label: 'Switch theme', status: 'ok', summary: 'Switched to dark mode' }],
          model: 'instant-action',
        });
        return;
      }
      if (/^(switch|change|turn|set)\s+(to\s+|on\s+|the\s+theme\s+to\s+)?light(\s+mode|\s+theme)?$|^light mode$/.test(latestNorm)) {
        res.json({
          reply: 'Switched to light mode.',
          suggestedActions: [],
          clientActions: [{ type: 'set_theme', theme: 'light' }],
          executedActions: [{ tool: 'set_theme', label: 'Switch theme', status: 'ok', summary: 'Switched to light mode' }],
          model: 'instant-action',
        });
        return;
      }
      const quickNavs: Array<{ re: RegExp; route: string; label: string }> = [
        { re: /^(open|go to|show|take me to)\s+(the\s+)?trust\s*center$/, route: '/trust', label: 'Trust Center' },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?(day\s*1\s*)?poster$/, route: '/poster', label: 'Day 1 Poster' },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?(founder\s+)?letter$/, route: '/letter', label: 'Founder Letter' },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?workspace$/, route: '/workspace', label: 'Document Workspace' },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?forms?$/, route: '/forms', label: 'Forms' },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?calculators?$/, route: '/calculators', label: 'Calculators' },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?tools?$/, route: '/tools', label: 'PDF & Image Tools' },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?scam\s*check$/, route: '/scam-check', label: 'ScamCheck' },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?(intro|intro video)$/, route: '/intro', label: 'Intro Video' },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?home(\s+page)?$/, route: '/', label: 'Home' },
        { re: /^(open|go to|show|take me to)\s+(the\s+)?(sign\s*in|login|auth)$/, route: '/auth', label: 'Sign In' },
      ];
      const matchedNav = quickNavs.find((n) => n.re.test(latestNorm));
      if (matchedNav) {
        res.json({
          reply: `Opened ${matchedNav.label}.`,
          suggestedActions: [{ label: `Open ${matchedNav.label}`, route: matchedNav.route }],
          clientActions: [{ type: 'navigate', route: matchedNav.route, label: matchedNav.label }],
          executedActions: [{ tool: 'navigate_to_page', label: 'Open page', status: 'ok', summary: matchedNav.label }],
          model: 'instant-action',
        });
        return;
      }
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Commonly AI Assistant is unavailable because GEMINI_API_KEY is not configured on the server.',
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

    const transcript = messages
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
      .join('\n');

    const responseSchema = {
      type: 'text' as const,
      mime_type: 'application/json' as const,
      schema: {
        type: 'object',
        properties: {
          reply: { type: 'string' },
          suggestedActions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                route: { type: 'string' },
                tab: { type: 'string' },
              },
              required: ['label', 'route'],
            },
          },
          clientActions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: { type: 'string', enum: ['navigate', 'set_theme'] },
                route: { type: 'string' },
                tab: { type: 'string' },
                label: { type: 'string' },
                theme: { type: 'string', enum: ['light', 'dark'] },
              },
              required: ['type'],
            },
          },
        },
        required: ['reply', 'suggestedActions'],
      },
    };

    try {
      const { interaction, model: usedModel } = await runGeminiWithFallback(
        ai,
        {
          model: 'gemini-3.5-flash-lite',
          input: transcript,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'minimal' },
          store: false,
          response_format: responseSchema,
        },
        {
          fallbackModel: 'gemini-helium',
          fallbackThinkingLevel: 'low',
          primaryTimeoutMs: 14000,
          fallbackTimeoutMs: 22000,
        }
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Commonly AI returned an empty response. Please try again.' });
        return;
      }

      let parsed: {
        reply?: string;
        suggestedActions?: Array<{ label?: string; route?: string; tab?: string }>;
        clientActions?: Array<{ type?: string; route?: string; tab?: string; label?: string; theme?: string }>;
      };
      try {
        parsed = JSON.parse(stripJsonFences(rawText));
      } catch {
        parsed = { reply: rawText, suggestedActions: [], clientActions: [] };
      }

      const reply = sanitizeText(parsed.reply, 2400);
      if (!reply) {
        res.status(502).json({ error: 'Commonly AI returned an empty answer. Please try again.' });
        return;
      }

      const suggestedActions = Array.isArray(parsed.suggestedActions)
        ? parsed.suggestedActions
            .map((a) => {
              const route = sanitizeText(a?.route, 80);
              const label = sanitizeText(a?.label, 48);
              const tab = sanitizeText(a?.tab, 40) || undefined;
              if (!label || !ASSISTANT_ALLOWED_ROUTES.has(route)) return null;
              return { label, route, ...(tab ? { tab } : {}) };
            })
            .filter((a): a is { label: string; route: string; tab?: string } => a !== null)
            .slice(0, 3)
        : [];

      const clientActions = Array.isArray(parsed.clientActions)
        ? parsed.clientActions
            .map((a) => {
              if (a?.type === 'set_theme' && (a.theme === 'light' || a.theme === 'dark')) {
                return { type: 'set_theme' as const, theme: a.theme };
              }
              if (a?.type === 'navigate') {
                const route = sanitizeText(a.route, 80);
                if (!ASSISTANT_ALLOWED_ROUTES.has(route)) return null;
                const tab = sanitizeText(a.tab, 40) || undefined;
                const label = sanitizeText(a.label, 48) || undefined;
                return { type: 'navigate' as const, route, ...(tab ? { tab } : {}), ...(label ? { label } : {}) };
              }
              return null;
            })
            .filter((a): a is NonNullable<typeof a> => a !== null)
            .slice(0, 3)
        : [];

      const executedActions = clientActions.map((a) =>
        a.type === 'set_theme'
          ? { tool: 'set_theme', label: 'Switch theme', status: 'ok' as const, summary: `Switched to ${a.theme} mode` }
          : { tool: 'navigate_to_page', label: 'Open page', status: 'ok' as const, summary: `Opened ${a.label || a.route}` }
      );

      res.json({ reply, suggestedActions, clientActions, executedActions, model: usedModel });
    } catch (err) {
      console.error('Commonly AI assistant error:', err instanceof Error ? err.message : err);
      const { status, message } = describeGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Always return JSON 404 for unknown /api routes (in both dev and prod)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (SERVE_STATIC) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'API route not found.' });
    });
    app.get('/', (_req, res) => {
      res.json({ status: 'ok', service: 'commonly-api' });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`COMMONLY server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
