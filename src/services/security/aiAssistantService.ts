import { GoogleGenAI } from '@google/genai';
import { redactSecrets, sanitizePlainText } from './secretRedactor.ts';

export class AiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiUnavailableError';
  }
}

export interface SecurityAssistantStructuredResponse {
  simpleExplanation: string;
  technicalExplanation: string;
  potentialImpact: string;
  affectedComponent: string;
  recommendedFix: string;
  verificationSteps: string[];
  references: string[];
  providerModel: string;
}

export interface RedactedFindingContext {
  findingCode: string;
  title: string;
  severity: string;
  findingType: string;
  sourceScanner: string;
  repositoryName: string;
  environment: string;
  cveId: string | null;
  advisoryUrl: string | null;
  packageOrFile: string;
  installedVersion: string | null;
  fixedVersion: string | null;
  description: string;
  redactedEvidence: string;
  remediation: string;
  status: string;
  priorityBucket: string;
  priorityAction: string;
  lastDetectedAt: string;
  isDemo: boolean;
}

export interface RelatedFindingContext {
  findingCode: string;
  repositoryName: string;
  title: string;
  severity: string;
  packageOrFile: string;
}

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

function withTimeout<T>(promise: Promise<T>, ms = 25000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('AI request timed out.')), ms);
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

export function isAiProviderConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export async function askSecurityAssistant(params: {
  question: string;
  primaryFinding: RedactedFindingContext | null;
  relatedFindings: RelatedFindingContext[];
  orgSummary: {
    totalActiveFindings: number;
    criticalCount: number;
    highCount: number;
    repositoryCount: number;
  };
}): Promise<SecurityAssistantStructuredResponse> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new AiUnavailableError(
      'Commonly AI Assistant requires GEMINI_API_KEY to be configured on the server. Add your API key in environment secrets to enable live AI guidance.'
    );
  }

  const safeQuestion = redactSecrets(sanitizePlainText(params.question, 1200));
  if (!safeQuestion) {
    throw new Error('Question cannot be empty.');
  }

  const safeContextPayload = {
    question: safeQuestion,
    organisationOverview: params.orgSummary,
    selectedFinding: params.primaryFinding
      ? {
          ...params.primaryFinding,
          description: redactSecrets(params.primaryFinding.description, 800),
          redactedEvidence: redactSecrets(params.primaryFinding.redactedEvidence, 600),
          remediation: redactSecrets(params.primaryFinding.remediation, 600),
        }
      : null,
    otherOrgFindingsSample: params.relatedFindings.slice(0, 12).map((rf) => ({
      findingCode: rf.findingCode,
      repositoryName: rf.repositoryName,
      title: redactSecrets(rf.title, 160),
      severity: rf.severity,
      packageOrFile: redactSecrets(rf.packageOrFile, 160),
    })),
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
      type: 'text' as const,
      mime_type: 'application/json' as const,
      schema: {
        type: 'object',
        properties: {
          simpleExplanation: { type: 'string' },
          technicalExplanation: { type: 'string' },
          potentialImpact: { type: 'string' },
          affectedComponent: { type: 'string' },
          recommendedFix: { type: 'string' },
          verificationSteps: { type: 'array', items: { type: 'string' } },
          references: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'simpleExplanation',
          'technicalExplanation',
          'potentialImpact',
          'affectedComponent',
          'recommendedFix',
          'verificationSteps',
          'references',
        ],
      },
    },
  };

  let model = 'gemini-3.5-flash-lite';

  try {
    let interaction;
    try {
      interaction = await withTimeout(
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          generation_config: { thinking_level: 'minimal' },
          ...requestPayload,
        }),
        12000
      );
    } catch (primaryErr) {
      console.warn(
        'Security AI primary model failed, retrying with fallback:',
        primaryErr instanceof Error ? primaryErr.message : primaryErr
      );
      model = 'gemini-helium';
      interaction = await withTimeout(
        ai.interactions.create({
          model: 'gemini-helium',
          generation_config: { thinking_level: 'minimal' },
          ...requestPayload,
        }),
        20000
      );
    }

    const parsed = JSON.parse(stripJsonFences(interaction.output_text?.trim() || '{}')) as Partial<SecurityAssistantStructuredResponse>;

    return {
      simpleExplanation:
        redactSecrets(sanitizePlainText(parsed.simpleExplanation, 900)) ||
        'Unable to generate explanation.',
      technicalExplanation:
        redactSecrets(sanitizePlainText(parsed.technicalExplanation, 1200)) ||
        'Technical context unavailable.',
      potentialImpact:
        redactSecrets(sanitizePlainText(parsed.potentialImpact, 900)) ||
        'Review repository exposure and downstream dependencies.',
      affectedComponent:
        redactSecrets(sanitizePlainText(parsed.affectedComponent, 400)) ||
        params.primaryFinding?.packageOrFile ||
        'Organisation repositories',
      recommendedFix:
        redactSecrets(sanitizePlainText(parsed.recommendedFix, 1400)) ||
        params.primaryFinding?.remediation ||
        'Apply vendor patch and verify with a fresh scan.',
      verificationSteps: Array.isArray(parsed.verificationSteps)
        ? parsed.verificationSteps.slice(0, 6).map((s) => redactSecrets(sanitizePlainText(s, 300))).filter(Boolean)
        : ['Apply remediation in source control', 'Run a new Commonly verification scan to confirm resolution'],
      references: Array.isArray(parsed.references)
        ? parsed.references.slice(0, 6).map((s) => sanitizePlainText(s, 300)).filter(Boolean)
        : params.primaryFinding?.advisoryUrl
          ? [params.primaryFinding.advisoryUrl]
          : [],
      providerModel: model,
    };
  } catch (err) {
    throw new AiUnavailableError(
      `AI Security Assistant failed to generate a response: ${err instanceof Error ? err.message : 'Unknown error'}`
    );
  }
}
