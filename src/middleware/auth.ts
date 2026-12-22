import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { and, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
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

export async function syncAuthenticatedUser(decoded: DecodedIdToken): Promise<AuthContext> {
  const email = (decoded.email ?? '').toLowerCase();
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
    const updateSet: {
      updatedAt: Date;
      email?: string;
      phoneNumber?: string;
    } = {
      updatedAt: new Date(),
    };
    if (email) updateSet.email = email;
    if (phoneNumber) updateSet.phoneNumber = phoneNumber;

    const [upserted] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        phoneNumber,
        displayName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: updateSet,
      })
      .returning();

    // Activate any pending email invitations for this verified email
    if (email) {
      await db
        .update(organisationMemberships)
        .set({
          userId: upserted.id,
          status: 'active',
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(organisationMemberships.invitedEmail, email),
            eq(organisationMemberships.status, 'invited')
          )
        );
    }

    return {
      userId: upserted.id,
      uid: upserted.uid,
      email: upserted.email,
      username: upserted.username ?? null,
      displayName: upserted.displayName || displayName,
      phoneNumber: upserted.phoneNumber || phoneNumber,
      avatarColor: upserted.avatarColor || '#E11D48',
      profileCompleted: Boolean(upserted.profileCompleted),
      signInProvider,
      activeOrgId: upserted.activeOrgId ?? null,
    };
  } catch (error) {
    console.error('Database user sync failed:', error);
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
    req.authContext = await syncAuthenticatedUser(decoded);
    next();
  } catch (error) {
    console.error('Error syncing authenticated user profile:', error);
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
    const memberships = await db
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
          eq(organisationMemberships.userId, req.authContext.userId),
          eq(organisationMemberships.status, 'active')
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
