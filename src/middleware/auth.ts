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
  displayName: string;
  activeOrgId: number | null;
}

export interface OrgContext {
  orgId: number;
  orgName: string;
  role: 'admin' | 'developer';
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  authContext?: AuthContext;
  orgContext?: OrgContext;
}

export async function syncAuthenticatedUser(decoded: DecodedIdToken): Promise<AuthContext> {
  const email = (decoded.email ?? '').toLowerCase();
  const displayName =
    typeof decoded.name === 'string' && decoded.name.trim()
      ? decoded.name.trim().slice(0, 120)
      : email.split('@')[0] || 'User';

  try {
    const [upserted] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        displayName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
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
      displayName: upserted.displayName || displayName,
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

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.authContext = await syncAuthenticatedUser(decoded);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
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
      role: chosen.role === 'admin' ? 'admin' : 'developer',
    };
    next();
  } catch (error) {
    console.error('Organisation membership lookup failed:', error);
    res.status(500).json({ error: 'Could not verify organisation permissions.' });
  }
};

export const requireOrgAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.orgContext || req.orgContext.role !== 'admin') {
    res.status(403).json({ error: 'Admin permission required for this action.' });
    return;
  }
  next();
};
