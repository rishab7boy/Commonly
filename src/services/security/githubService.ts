import { createHmac, createSign, timingSafeEqual } from 'node:crypto';

export interface GitHubConfigStatus {
  configured: boolean;
  appIdPresent: boolean;
  privateKeyPresent: boolean;
  webhookSecretPresent: boolean;
  appSlug: string | null;
  installUrl: string | null;
}

export function getGitHubAppConfig(): GitHubConfigStatus {
  const appId = process.env.GITHUB_APP_ID?.trim() || '';
  const privateKey = process.env.GITHUB_APP_PRIVATE_KEY?.trim() || '';
  const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET?.trim() || '';
  const appSlug = process.env.GITHUB_APP_SLUG?.trim() || null;

  const configured = Boolean(appId && privateKey && !privateKey.includes('REPLACE_ME'));
  return {
    configured,
    appIdPresent: Boolean(appId),
    privateKeyPresent: Boolean(privateKey && !privateKey.includes('REPLACE_ME')),
    webhookSecretPresent: Boolean(webhookSecret && !webhookSecret.includes('REPLACE_ME')),
    appSlug,
    installUrl: configured && appSlug ? `https://github.com/apps/${encodeURIComponent(appSlug)}/installations/new` : null,
  };
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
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
      'User-Agent': 'Commonly-Security',
    },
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
        'User-Agent': 'Commonly-Security',
      },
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
      'User-Agent': 'Commonly-Security',
    },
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
