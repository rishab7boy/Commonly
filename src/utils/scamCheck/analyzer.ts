import { buildMatcher } from './matcher';

export type ScamRuleId = 'secret' | 'urgency' | 'threat' | 'reward' | 'action';
export type ScamLinkSignalId = 'link-shortener' | 'link-domain' | 'link-http';
export type ScamSignalId = ScamRuleId | ScamLinkSignalId;
export type ScamRiskLevel = 'High risk' | 'Be careful' | 'Few warning signs';

export interface ScamRuleDefinition {
  points: number;
  why: string;
  phrases: string[];
}

export interface ScamSignal {
  id: ScamSignalId;
  why: string;
  points: number;
  match: string;
}

export interface ScamAnalysisResult {
  score: number;
  level: ScamRiskLevel;
  signals: ScamSignal[];
}

export const RULES: Record<ScamRuleId, ScamRuleDefinition> = {
  secret: {
    points: 40,
    why: 'Mentions an OTP, PIN, CVV or password. Never share these.',
    phrases: [
      'share otp',
      'share the otp',
      'send otp',
      'send the otp',
      'tell otp',
      'upi pin',
      'enter your pin',
      'cvv',
      'share your password',
      'otp bataye',
      'otp bhejen',
      'ओटीपी बताएं',
      'ओटीपी भेजें',
      'पिन डालें',
    ],
  },
  urgency: {
    points: 20,
    why: 'Pressures you to act quickly.',
    phrases: [
      'urgent',
      'urgently',
      'immediately',
      'within 24 hours',
      'today only',
      'last chance',
      'expires today',
      'turant',
      'तुरंत',
      'आज ही',
    ],
  },
  threat: {
    points: 25,
    why: 'Threatens to block, cut off or arrest.',
    phrases: [
      'will be blocked',
      'will be suspended',
      'account blocked',
      'account suspended',
      'will be disconnected',
      'arrest warrant',
      'digital arrest',
      'legal action',
      'band ho jayega',
      'बंद हो जाएगा',
      'ब्लॉक कर दिया जाएगा',
      'गिरफ्तार',
    ],
  },
  reward: {
    points: 25,
    why: 'Promises money or a prize you did not expect.',
    phrases: [
      'lottery',
      'you have won',
      'cashback',
      'claim your prize',
      'free gift',
      'lucky winner',
      'work from home',
      'earn daily',
      'लॉटरी',
      'इनाम',
      'आपने जीता',
    ],
  },
  action: {
    points: 15,
    why: 'Asks you to click, install, verify or pay.',
    phrases: [
      'click here',
      'click the link',
      'verify now',
      'update kyc',
      'update your kyc',
      'update your pan',
      'download the app',
      'install the app',
      'anydesk',
      'teamviewer',
      'scan the qr',
      'pay a small fee',
      'processing fee',
      'लिंक पर क्लिक',
      'केवाईसी अपडेट',
    ],
  },
};

const search = buildMatcher<ScamRuleId>(
  (Object.entries(RULES) as [ScamRuleId, ScamRuleDefinition][]).flatMap(([id, r]) =>
    r.phrases.map((phrase) => ({ id, phrase: phrase.normalize('NFC') }))
  )
);

const SHORTENERS = ['bit.ly', 'tinyurl.com', 'cutt.ly', 't.co', 'is.gd', 'rb.gy'];

function linkSignals(text: string): ScamSignal[] {
  const links = text.match(/\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?/gi) ?? [];
  const out: ScamSignal[] = [];
  for (const link of links) {
    const host = link.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
    if (SHORTENERS.includes(host)) {
      out.push({
        id: 'link-shortener',
        why: 'Uses a shortened link that hides the real website.',
        points: 25,
        match: host,
      });
    } else if (/\.(xyz|top|click|tk|icu|buzz)$/.test(host)) {
      out.push({
        id: 'link-domain',
        why: 'Link ends in a domain often seen in spam.',
        points: 25,
        match: host,
      });
    } else if (/^http:\/\//i.test(link)) {
      out.push({
        id: 'link-http',
        why: 'Link is not encrypted (http).',
        points: 10,
        match: host,
      });
    }
  }
  return out;
}

// "Do not share your OTP" is safety advice, not a request
const WARNING = /(do not|don't|never)\s+(share|send|tell)[^.!?\n]*/g;

export function analyze(message: string): ScamAnalysisResult {
  const text = message.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  const byRule = new Map<ScamRuleId, Set<string>>();
  for (const { id, phrase } of search(text.replace(WARNING, ' '))) {
    if (!byRule.has(id)) byRule.set(id, new Set());
    byRule.get(id)!.add(phrase);
  }
  const signals: ScamSignal[] = [...byRule].map(([id, set]) => ({
    id,
    why: RULES[id].why,
    points: RULES[id].points,
    match: [...set].join(', '),
  }));
  signals.push(...linkSignals(text));
  const score = Math.min(100, signals.reduce((sum, s) => sum + s.points, 0));
  const level: ScamRiskLevel =
    score >= 60 ? 'High risk' : score >= 30 ? 'Be careful' : 'Few warning signs';
  return { score, level, signals };
}
