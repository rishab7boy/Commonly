export interface LibraryCandidate {
  id: number;
  category: string;
  question: string;
  answer: string;
  sourcePolicy: string;
  version: number;
  status: string;
  reviewByDate: string | null;
}

export interface MatchResult {
  questionText: string;
  answerText: string;
  sourceEntryId: number | null;
  sourceLabel: string;
  confidence: number; // 0..100
  needsHumanReview: boolean;
  status: 'matched' | 'needs_review';
  reason: string;
}

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'do', 'does', 'you', 'your', 'we', 'our', 'a', 'an', 'of', 'to',
  'in', 'for', 'on', 'with', 'and', 'or', 'how', 'what', 'which', 'have', 'has', 'be',
  'any', 'all', 'can', 'will', 'by', 'from', 'at', 'as', 'that', 'this', 'if', 'it',
]);

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' ')
      .split(/\s+/)
      .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok))
  );
}

/**
 * Matches a security questionnaire prompt strictly against approved Answer Library entries.
 * Never fabricates or guesses an answer: anything below the confidence threshold is
 * returned blank and explicitly flagged "Needs human review".
 */
export function matchQuestionToLibrary(
  questionText: string,
  candidates: LibraryCandidate[]
): MatchResult {
  const cleanQ = questionText.trim();
  const approved = candidates.filter((c) => c.status === 'approved' && c.answer.trim().length > 0);
  if (!cleanQ || approved.length === 0) {
    return {
      questionText: cleanQ,
      answerText: '',
      sourceEntryId: null,
      sourceLabel: '',
      confidence: 0,
      needsHumanReview: true,
      status: 'needs_review',
      reason: approved.length === 0
        ? 'No approved Answer Library entries available yet.'
        : 'Question text is empty.',
    };
  }

  const qTokens = tokenize(cleanQ);
  if (qTokens.size === 0) {
    return {
      questionText: cleanQ,
      answerText: '',
      sourceEntryId: null,
      sourceLabel: '',
      confidence: 0,
      needsHumanReview: true,
      status: 'needs_review',
      reason: 'Could not extract meaningful terms. Needs human review.',
    };
  }

  let best: { entry: LibraryCandidate; score: number } | null = null;
  for (const entry of approved) {
    const entryTokens = tokenize(`${entry.question} ${entry.category} ${entry.sourcePolicy}`);
    if (entryTokens.size === 0) continue;

    let overlap = 0;
    for (const tok of qTokens) {
      if (entryTokens.has(tok)) {
        overlap += 1;
      } else {
        // Lightweight prefix match for stems like encrypt/encryption, rotate/rotation
        for (const et of entryTokens) {
          if (tok.length >= 5 && et.length >= 5 && (et.startsWith(tok.slice(0, 5)) || tok.startsWith(et.slice(0, 5)))) {
            overlap += 0.65;
            break;
          }
        }
      }
    }

    const qCoverage = overlap / qTokens.size;
    const unionSize = new Set([...qTokens, ...entryTokens]).size;
    const jaccard = unionSize > 0 ? overlap / unionSize : 0;
    const rawScore = Math.min(1, qCoverage * 0.72 + jaccard * 0.45);
    const pct = Math.round(rawScore * 100);

    if (!best || pct > best.score) {
      best = { entry, score: pct };
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const isStale = Boolean(best?.entry.reviewByDate && best.entry.reviewByDate < today);

  if (!best || best.score < 55) {
    return {
      questionText: cleanQ,
      answerText: '',
      sourceEntryId: best && best.score >= 30 ? best.entry.id : null,
      sourceLabel:
        best && best.score >= 30
          ? `Possible match (low confidence): ${best.entry.category} v${best.entry.version}`
          : '',
      confidence: best?.score ?? 0,
      needsHumanReview: true,
      status: 'needs_review',
      reason: 'Confidence below 55% — left blank instead of guessing. Needs human review.',
    };
  }

  const sourceLabel = `${best.entry.category} — v${best.entry.version}${
    best.entry.sourcePolicy ? ` (${best.entry.sourcePolicy})` : ''
  }`;

  return {
    questionText: cleanQ,
    answerText: best.entry.answer.trim(),
    sourceEntryId: best.entry.id,
    sourceLabel,
    confidence: best.score,
    needsHumanReview: isStale || best.score < 75,
    status: isStale || best.score < 75 ? 'needs_review' : 'matched',
    reason: isStale
      ? 'Matched approved entry, but its review-by date has passed.'
      : best.score >= 75
        ? 'High-confidence match to an approved Answer Library entry.'
        : 'Moderate-confidence match — verify wording before sending externally.',
  };
}

export function splitQuestionnaireText(raw: string): string[] {
  return raw
    .split(/\r?\n+/)
    .map((line) => line.replace(/^\s*(?:Q?\d+[.)\-:]|\-|\*)\s*/i, '').trim())
    .filter((line) => line.length >= 6)
    .slice(0, 100);
}
