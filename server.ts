import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

type ValidToolId =
  | 'form-scholarship'
  | 'form-pdf-upload'
  | 'tool-image-to-pdf'
  | 'tool-pdf-merge'
  | 'tool-pdf-compress'
  | 'tool-image-resize'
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
  'tool-image-to-pdf',
  'tool-pdf-merge',
  'tool-pdf-compress',
  'tool-image-resize',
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

function withTimeout<T>(promise: Promise<T>, ms = 12000): Promise<T> {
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

function keywordRouteProblem(query: string, note?: string): ProblemFinderResult {
  const q = query.toLowerCase();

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
- "tool-image-to-pdf": Convert JPG/PNG images into a PDF locally in the browser.
- "tool-pdf-merge": Combine multiple PDF files in the browser.
- "tool-pdf-compress": Optimize/compress a PDF file in the browser.
- "tool-image-resize": Resize JPG/PNG image dimensions and quality in the browser.
- "doc-application-letter": Formal application or request letter builder (A4 PDF).
- "doc-cover-letter": Job or internship cover letter builder (A4 PDF).
- "doc-resume": Editable resume builder (A4 PDF).
- "help-complaint-letter": Complaint, refund request, or warranty claim letter draft.
- "help-bill-explainer": Plain-language explainer for pasted utility bills, invoices, or notices.
- "none": Use when the request is outside all tools above (e.g., medical diagnosis, coding, legal representation, filing taxes, booking travel, etc.).

Return up to 2 short, practical follow-up questions only if helpful to pre-fill the matched tool (otherwise return an empty array).`;

      const interaction = await withTimeout(
        ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: query,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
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
                  'tool-image-to-pdf',
                  'tool-pdf-merge',
                  'tool-pdf-compress',
                  'tool-image-resize',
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
      })
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.json(keywordRouteProblem(query, 'AI routing returned an empty response — using keyword routing'));
        return;
      }

      const parsed = JSON.parse(rawText) as {
        category?: string;
        tool?: string;
        title?: string;
        summary?: string;
        followUps?: FollowUpQuestion[];
      };

      const toolId: ValidToolId = VALID_TOOL_IDS.has(parsed.tool as ValidToolId)
        ? (parsed.tool as ValidToolId)
        : 'none';

      const followUps: FollowUpQuestion[] = Array.isArray(parsed.followUps)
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
    } catch {
      res.json(keywordRouteProblem(query, 'AI routing not configured'));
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
      const interaction = await withTimeout(
        ai.interactions.create({
        model: 'gemini-4-hydrogen',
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
      })
      );

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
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
    } catch {
      res.json({
        mode: 'fallback',
        note: 'AI field explanation not configured — showing readable field labels.',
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
      const interaction = await withTimeout(
        ai.interactions.create({
        model: 'gemini-4-hydrogen',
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
      })
      );

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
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
    } catch {
      res.json(localExplainBill(text, 'AI explainer not configured — showing local text breakdown.'));
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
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
