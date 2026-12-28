import { createHmac, createSign, randomBytes, timingSafeEqual } from 'node:crypto';

export interface GitHubConfigStatus {
  configured: boolean;
  oauthConfigured: boolean;
  appIdPresent: boolean;
  privateKeyPresent: boolean;
  webhookSecretPresent: boolean;
  clientIdPresent: boolean;
  clientSecretPresent: boolean;
  appSlug: string | null;
  installUrl: string | null;
}

const EPHEMERAL_STATE_KEY = randomBytes(32).toString('hex');

function getStateSigningSecret(override?: string): string {
  const s = (
    override ??
    process.env.GITHUB_APP_STATE_SECRET ??
    process.env.GITHUB_WEBHOOK_SECRET ??
    process.env.SESSION_SECRET ??
    ''
  ).trim();
  return s || EPHEMERAL_STATE_KEY;
}

export function getGitHubAppConfig(): GitHubConfigStatus {
  const appId = process.env.GITHUB_APP_ID?.trim() || '';
  const privateKey = process.env.GITHUB_APP_PRIVATE_KEY?.trim() || '';
  const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET?.trim() || '';
  const clientId = process.env.GITHUB_APP_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET?.trim() || '';
  const appSlug = process.env.GITHUB_APP_SLUG?.trim() || null;

  const privateKeyPresent = Boolean(privateKey && !privateKey.includes('REPLACE_ME'));
  const webhookSecretPresent = Boolean(webhookSecret && !webhookSecret.includes('REPLACE_ME'));
  const clientIdPresent = Boolean(clientId && !clientId.includes('REPLACE_ME'));
  const clientSecretPresent = Boolean(clientSecret && !clientSecret.includes('REPLACE_ME'));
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
    installUrl:
      configured && appSlug
        ? `https://github.com/apps/${encodeURIComponent(appSlug)}/installations/new`
        : null,
  };
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): Buffer {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  return Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

export interface SignedOAuthStatePayload {
  nonce: string;
  userId: number;
  orgId: number;
  exp: number; // epoch seconds
}

export function signOAuthStateToken(
  payload: SignedOAuthStatePayload,
  secretOverride?: string
): string {
  const encoded = base64Url(JSON.stringify(payload));
  const sig = base64Url(
    createHmac('sha256', getStateSigningSecret(secretOverride)).update(encoded).digest()
  );
  return `${encoded}.${sig}`;
}

export function verifySignedOAuthStateToken(
  stateToken: string | undefined,
  secretOverride?: string,
  nowSec = Math.floor(Date.now() / 1000)
): SignedOAuthStatePayload | null {
  if (!stateToken || typeof stateToken !== 'string') return null;
  const parts = stateToken.trim().split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = base64Url(
    createHmac('sha256', getStateSigningSecret(secretOverride)).update(encoded).digest()
  );
  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(providedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded).toString('utf8')) as Partial<SignedOAuthStatePayload>;
    if (
      typeof parsed.nonce !== 'string' ||
      !/^[a-f0-9]{24,64}$/i.test(parsed.nonce) ||
      typeof parsed.userId !== 'number' ||
      !Number.isInteger(parsed.userId) ||
      parsed.userId <= 0 ||
      typeof parsed.orgId !== 'number' ||
      !Number.isInteger(parsed.orgId) ||
      parsed.orgId <= 0 ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSec
    ) {
      return null;
    }
    return {
      nonce: parsed.nonce,
      userId: parsed.userId,
      orgId: parsed.orgId,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function isDefaultBranchPush(ref: string | undefined, defaultBranch: string | undefined): boolean {
  const cleanRef = (ref ?? '').trim();
  const cleanBranch = (defaultBranch ?? '').trim();
  if (!cleanRef || !cleanBranch) return false;
  return cleanRef === `refs/heads/${cleanBranch}`;
}

export interface InstallationOwnershipCheck {
  allowed: boolean;
  reason?: string;
}

export function evaluateInstallationClaim(params: {
  callerRole: string;
  installationId: string;
  accessibleInstallationIds: string[];
  existingOwnerOrgId: number | null;
  callerOrgId: number;
}): InstallationOwnershipCheck {
  if (params.callerRole !== 'admin') {
    return { allowed: false, reason: 'Only a workspace admin can link a GitHub App installation.' };
  }
  if (!/^\d+$/.test(params.installationId)) {
    return { allowed: false, reason: 'Invalid numeric GitHub App installation ID.' };
  }
  if (!params.accessibleInstallationIds.includes(params.installationId)) {
    return { allowed: false, reason: 'You do not have access to this GitHub App installation.' };
  }
  if (params.existingOwnerOrgId !== null && params.existingOwnerOrgId !== params.callerOrgId) {
    return { allowed: false, reason: 'This GitHub App installation is already linked to another workspace.' };
  }
  return { allowed: true };
}

export function createGitHubAppJwt(): string {
  const appId = process.env.GITHUB_APP_ID?.trim();
  const rawKey = process.env.GITHUB_APP_PRIVATE_KEY?.trim();
  if (!appId || !rawKey) {
    throw new Error('GitHub App credentials (GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY) are not configured.');
  }

  const pemKey = rawKey
    .replace(/^["']|["']$/g, '')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')
    .trim();
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({
      iat: now - 60,
      exp: now + 9 * 60,
      iss: appId,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signer = createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64Url(signer.sign(pemKey));

  return `${signingInput}.${signature}`;
}

/** Exchanges a GitHub App OAuth code for an ephemeral user-to-server token (in-memory only, never stored). */
export async function exchangeGitHubAppCodeForUserToken(code: string): Promise<string> {
  const clientId = process.env.GITHUB_APP_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error('GitHub App OAuth credentials (GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET) are not configured.');
  }
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'Commonly',
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error(`GitHub OAuth token exchange failed (HTTP ${res.status}).`);
  }
  const json = (await res.json()) as { access_token?: string; error?: string; error_description?: string };
  if (!json.access_token) {
    throw new Error(json.error_description || json.error || 'GitHub did not return an authorization token.');
  }
  return json.access_token;
}

/** Lists GitHub App installations accessible to the authorizing user. */
export async function listUserAccessibleInstallations(userAccessToken: string): Promise<
  Array<{
    id: string;
    accountLogin: string;
    accountType: string;
    permissions: Record<string, string>;
  }>
> {
  const res = await fetch('https://api.github.com/user/installations?per_page=100', {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${userAccessToken}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Commonly',
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error(`Failed to verify GitHub App installations for user (HTTP ${res.status}).`);
  }
  const json = (await res.json()) as {
    installations?: Array<{
      id: number | string;
      account?: { login?: string; type?: string };
      permissions?: Record<string, string>;
    }>;
  };
  return (json.installations ?? []).map((i) => ({
    id: String(i.id),
    accountLogin: i.account?.login || 'github-org',
    accountType: i.account?.type || 'Organization',
    permissions: i.permissions ?? {},
  }));
}

/** Lists ONLY the repositories accessible to the authorizing user under a specific installation. */
export async function listUserInstallationRepositories(
  userAccessToken: string,
  installationId: string
): Promise<
  Array<{
    name: string;
    fullName: string;
    defaultBranch: string;
    visibility: string;
  }>
> {
  const res = await fetch(
    `https://api.github.com/user/installations/${encodeURIComponent(installationId)}/repositories?per_page=100`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${userAccessToken}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'Commonly',
      },
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to list repositories for installation ${installationId} (HTTP ${res.status}).`);
  }
  const json = (await res.json()) as {
    repositories?: Array<{
      name: string;
      full_name: string;
      default_branch?: string;
      private?: boolean;
      visibility?: string;
    }>;
  };
  return (json.repositories ?? []).map((r) => ({
    name: r.name,
    fullName: r.full_name,
    defaultBranch: r.default_branch || 'main',
    visibility: r.visibility || (r.private ? 'private' : 'public'),
  }));
}

export async function getGitHubInstallationToken(installationId: string): Promise<{
  token: string;
  accountLogin?: string;
  accountType?: string;
}> {
  const jwt = createGitHubAppJwt();

  const instRes = await fetch(`https://api.github.com/app/installations/${encodeURIComponent(installationId)}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${jwt}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Commonly',
    },
    signal: AbortSignal.timeout(10000),
  });
  let accountLogin: string | undefined;
  let accountType: string | undefined;
  if (instRes.ok) {
    const instJson = (await instRes.json()) as {
      account?: { login?: string; type?: string };
    };
    accountLogin = instJson.account?.login;
    accountType = instJson.account?.type;
  }

  const tokenRes = await fetch(
    `https://api.github.com/app/installations/${encodeURIComponent(installationId)}/access_tokens`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${jwt}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'Commonly',
      },
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => '');
    throw new Error(`GitHub rejected installation token request (${tokenRes.status}): ${errText.slice(0, 160)}`);
  }

  const data = (await tokenRes.json()) as { token: string };
  return { token: data.token, accountLogin, accountType };
}

export async function listInstallationRepositories(installationId: string): Promise<{
  accountLogin: string;
  accountType: string;
  repositories: Array<{
    name: string;
    fullName: string;
    defaultBranch: string;
    visibility: string;
  }>;
}> {
  const { token, accountLogin, accountType } = await getGitHubInstallationToken(installationId);
  const reposRes = await fetch('https://api.github.com/installation/repositories?per_page=100', {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Commonly',
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!reposRes.ok) {
    throw new Error(`Failed to fetch repositories from GitHub installation (${reposRes.status}).`);
  }

  const json = (await reposRes.json()) as {
    repositories?: Array<{
      name: string;
      full_name: string;
      default_branch?: string;
      private?: boolean;
      visibility?: string;
    }>;
  };

  const repos = (json.repositories ?? []).map((r) => ({
    name: r.name,
    fullName: r.full_name,
    defaultBranch: r.default_branch || 'main',
    visibility: r.visibility || (r.private ? 'private' : 'public'),
  }));

  return {
    accountLogin: accountLogin || repos[0]?.fullName.split('/')[0] || 'github-org',
    accountType: accountType || 'Organization',
    repositories: repos,
  };
}

export function verifyGitHubWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  secretOverride?: string
): boolean {
  const secret = (secretOverride ?? process.env.GITHUB_WEBHOOK_SECRET ?? '').trim();
  if (!secret || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }

  const expectedHex = createHmac('sha256', secret).update(rawBody).digest('hex');
  const providedHex = signatureHeader.slice('sha256='.length).trim();

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(providedHex, 'hex');

  if (expectedBuf.length === 0 || expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, providedBuf);
}
