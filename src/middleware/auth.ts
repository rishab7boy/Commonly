import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { and, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db, isTransientDbError, withDbRetry } from '../db/index.ts';
import { organisationMemberships, organisations, users } from '../db/schema.ts';

export interface AuthContext {
  userId: number;
  uid: string;
  email: string;
  username: string | null;
  displayName: string;
  phoneNumber: string;
  avatarColor: string;
  profileCompleted: boolean;
  signInProvider: string;
  activeOrgId: number | null;
}

export type WorkspaceRole = 'admin' | 'security_lead' | 'engineer' | 'viewer';

export function normalizeWorkspaceRole(raw: unknown): WorkspaceRole {
  const s = String(raw || '').toLowerCase();
  if (s === 'admin') return 'admin';
  if (s === 'security_lead') return 'security_lead';
  if (s === 'viewer') return 'viewer';
  return 'engineer'; // maps legacy 'developer' to 'engineer'
}

export interface OrgContext {
  orgId: number;
  orgName: string;
  role: WorkspaceRole;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  authContext?: AuthContext;
  orgContext?: OrgContext;
}

export async function syncAuthenticatedUser(
  decoded: DecodedIdToken,
  options?: { checkInvites?: boolean }
): Promise<AuthContext> {
  const email = (decoded.email ?? '').toLowerCase().trim();
  const phoneNumber =
    typeof decoded.phone_number === 'string' ? decoded.phone_number.trim().slice(0, 32) : '';
  const signInProvider =
    typeof decoded.firebase?.sign_in_provider === 'string'
      ? decoded.firebase.sign_in_provider
      : 'password';
  const fallbackName =
    email.split('@')[0] || (phoneNumber ? `User ${phoneNumber.slice(-4)}` : 'Guest');
  const displayName =
    typeof decoded.name === 'string' && decoded.name.trim()
      ? decoded.name.trim().slice(0, 120)
      : fallbackName;

  try {
    let created = false;
    let userRow = await withDbRetry(async () => {
      const [existing] = await db
        .select()
        .from(users)
        .where(eq(users.uid, decoded.uid))
        .limit(1);

      if (existing) {
        const needsEmailUpdate = Boolean(email && existing.email !== email);
        const needsPhoneUpdate = Boolean(phoneNumber && existing.phoneNumber !== phoneNumber);
        if (needsEmailUpdate || needsPhoneUpdate) {
          const [updated] = await db
            .update(users)
            .set({
              ...(needsEmailUpdate ? { email } : {}),
              ...(needsPhoneUpdate ? { phoneNumber } : {}),
              updatedAt: new Date(),
            })
            .where(eq(users.id, existing.id))
            .returning();
          return updated ?? existing;
        }
        return existing;
      }

      // Race-safe insert when signing in for the first time with parallel requests
      const [inserted] = await db
        .insert(users)
        .values({
          uid: decoded.uid,
          email,
          phoneNumber,
          displayName,
        })
        .onConflictDoNothing({ target: users.uid })
        .returning();

      if (inserted) {
        created = true;
        return inserted;
      }

      const [raced] = await db
        .select()
        .from(users)
        .where(eq(users.uid, decoded.uid))
        .limit(1);
      if (!raced) {
        throw new Error('Could not read user profile after concurrent insert.');
      }
      return raced;
    });

    // Activate any pending email invitations on first sign-in or /me sync
    if (email && (created || options?.checkInvites)) {
      await withDbRetry(async () => {
        await db
          .update(organisationMemberships)
          .set({
            userId: userRow.id,
            status: 'active',
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(organisationMemberships.invitedEmail, email),
              eq(organisationMemberships.status, 'invited')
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
      avatarColor: userRow.avatarColor || '#E11D48',
      profileCompleted: Boolean(userRow.profileCompleted),
      signInProvider,
      activeOrgId: userRow.activeOrgId ?? null,
    };
  } catch (error) {
    const errRec = error as { code?: unknown; message?: unknown; cause?: { code?: unknown; message?: unknown } };
    console.error('Database user sync failed:', {
      code: errRec?.code ?? errRec?.cause?.code ?? null,
      message: errRec?.message ?? String(error),
      causeMessage: errRec?.cause?.message ?? null,
    });
    throw new Error('Authentication profile sync failed.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session. Please sign in again.' });
    return;
  }

  try {
    req.user = decoded;
    req.authContext = await syncAuthenticatedUser(decoded, {
      checkInvites: req.path === '/me',
    });
    next();
  } catch (error) {
    console.error('Error syncing authenticated user profile:', error);
    if (isTransientDbError(error)) {
      res.setHeader('Retry-After', '2');
      res.status(503).json({
        error: 'Workspace database is waking up. Please wait a few seconds and retry.',
        retryable: true,
      });
      return;
    }
    res.status(500).json({ error: 'Signed in, but could not load your workspace profile right now. Please retry.' });
  }
};

export const requireOrgMembership = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.authContext) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const headerOrg = req.headers['x-org-id'];
  const requestedOrgId =
    typeof headerOrg === 'string' && /^\d+$/.test(headerOrg)
      ? Number(headerOrg)
      : req.authContext.activeOrgId;

  try {
    const memberships = await withDbRetry(() =>
      db
        .select({
          orgId: organisationMemberships.orgId,
          role: organisationMemberships.role,
          status: organisationMemberships.status,
          orgName: organisations.name,
        })
        .from(organisationMemberships)
        .innerJoin(organisations, eq(organisationMemberships.orgId, organisations.id))
        .where(
          and(
            eq(organisationMemberships.userId, req.authContext!.userId),
            eq(organisationMemberships.status, 'active')
          )
        )
    );

    if (memberships.length === 0) {
      res.status(403).json({ error: 'No active organisation workspace found. Complete onboarding first.' });
      return;
    }

    const chosen =
      (requestedOrgId ? memberships.find((m) => m.orgId === requestedOrgId) : undefined) ??
      memberships[0];

    if (requestedOrgId && !memberships.some((m) => m.orgId === requestedOrgId)) {
      res.status(403).json({ error: 'Forbidden: You do not belong to the requested organisation.' });
      return;
    }

    req.orgContext = {
      orgId: chosen.orgId,
      orgName: chosen.orgName,
      role: normalizeWorkspaceRole(chosen.role),
    };
    next();
  } catch (error) {
    console.error('Organisation membership lookup failed:', error);
    res.status(500).json({ error: 'Could not verify organisation permissions.' });
  }
};

export const requireRole =
  (...allowed: WorkspaceRole[]) =>
  (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.orgContext || !allowed.includes(req.orgContext.role)) {
      res.status(403).json({
        error: `Permission denied. Requires role: ${allowed.join(' or ')}.`,
      });
      return;
    }
    next();
  };

export const requireOrgAdmin = requireRole('admin');
export const requireSecurityLeadOrAdmin = requireRole('admin', 'security_lead');
export const requireWriteAccess = requireRole('admin', 'security_lead', 'engineer');
