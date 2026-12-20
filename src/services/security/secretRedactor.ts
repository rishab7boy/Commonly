const SECRET_PATTERNS: Array<{ name: string; regex: RegExp; replacement: string }> = [
  {
    name: 'PEM Private Key',
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replacement: '[REDACTED_PRIVATE_KEY]',
  },
  {
    name: 'AWS Access Key',
    regex: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g,
    replacement: '[REDACTED_AWS_KEY]',
  },
  {
    name: 'GitHub Token',
    regex: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,255}\b/g,
    replacement: '[REDACTED_GITHUB_TOKEN]',
  },
  {
    name: 'Google API Key',
    regex: /\bAIza[0-9A-Za-z\-_]{28,45}\b/g,
    replacement: '[REDACTED_GOOGLE_KEY]',
  },
  {
    name: 'Stripe Secret Key',
    regex: /\b(sk|rk)_(live|test)_[0-9A-Za-z]{16,99}\b/g,
    replacement: '[REDACTED_STRIPE_KEY]',
  },
  {
    name: 'Slack Token',
    regex: /\bxox[baprs]-[0-9A-Za-z\-]{10,120}\b/g,
    replacement: '[REDACTED_SLACK_TOKEN]',
  },
  {
    name: 'JWT Token',
    regex: /\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\b/g,
    replacement: '[REDACTED_JWT]',
  },
  {
    name: 'Database Connection URI Password',
    regex: /\b(postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|amqp):\/\/([^:\s]+):([^@\s]+)@/gi,
    replacement: '$1://$2:[REDACTED]@',
  },
  {
    name: 'Bearer Header',
    regex: /\b(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi,
    replacement: '$1[REDACTED_TOKEN]',
  },
  {
    name: 'Key-Value Secret Assignment',
    regex:
      /\b(password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|client[_-]?secret|webhook[_-]?secret)\b(\s*[:=]\s*["']?)([^\s"'\n,;]{4,})(["']?)/gi,
    replacement: '$1$2[REDACTED]$4',
  },
];

export function redactSecrets(input: string, maxLength = 2400): string {
  if (!input) return '';
  let result = input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  for (const rule of SECRET_PATTERNS) {
    result = result.replace(rule.regex, rule.replacement);
  }
  return result.trim().slice(0, maxLength);
}

export function maskSecretSample(raw: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '[REDACTED]';
  if (cleaned.length <= 8) return '[REDACTED]';
  return `${cleaned.slice(0, 4)}****${cleaned.slice(-2)} [REDACTED]`;
}

export function sanitizePlainText(input: unknown, maxLength = 500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}
