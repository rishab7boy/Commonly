import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase';

export interface SecurityUserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  jobTitle: string;
  activeOrgId: number | null;
}

export interface SecurityOrgSummary {
  orgId: number;
  orgName: string;
  slug: string;
  industry: string;
  sizeBand: string;
  onboardingCompleted: boolean;
  role: 'admin' | 'developer';
}

export interface SecurityCapabilities {
  aiConfigured: boolean;
  githubApp: {
    configured: boolean;
    appIdPresent: boolean;
    privateKeyPresent: boolean;
    webhookSecretPresent: boolean;
    appSlug: string | null;
    installUrl: string | null;
  };
}

interface SecurityAuthContextValue {
  firebaseUser: User | null;
  authLoading: boolean;
  profileLoading: boolean;
  user: SecurityUserProfile | null;
  organisations: SecurityOrgSummary[];
  activeOrg: SecurityOrgSummary | null;
  capabilities: SecurityCapabilities | null;
  authError: string | null;
  refreshProfile: () => Promise<void>;
  signInGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string, displayName: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  switchOrganisation: (orgId: number) => Promise<void>;
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
}

const SecurityAuthContext = createContext<SecurityAuthContextValue | null>(null);

export function SecurityAuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [user, setUser] = useState<SecurityUserProfile | null>(null);
  const [organisations, setOrganisations] = useState<SecurityOrgSummary[]>([]);
  const [activeOrg, setActiveOrg] = useState<SecurityOrgSummary | null>(null);
  const [capabilities, setCapabilities] = useState<SecurityCapabilities | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadProfile = useCallback(async (fbUser: User | null) => {
    if (!fbUser) {
      setUser(null);
      setOrganisations([]);
      setActiveOrg(null);
      setAuthError(null);
      return;
    }

    setProfileLoading(true);
    setAuthError(null);
    try {
      const res = await authFetch('/api/security/me');
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Could not load workspace profile.');
      }
      const data = await res.json();
      setUser(data.user);
      setOrganisations(data.organisations ?? []);
      setActiveOrg(data.activeOrganisation ?? null);
      setCapabilities(data.capabilities ?? null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Workspace sync error.');
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthLoading(false);
      void loadProfile(fbUser);
    });
    return () => unsub();
  }, [loadProfile]);

  const refreshProfile = useCallback(async () => {
    await loadProfile(auth.currentUser);
  }, [loadProfile]);

  const signInGoogle = async () => {
    setAuthError(null);
    await signInWithGoogle();
  };

  const signInEmail = async (email: string, password: string) => {
    setAuthError(null);
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const signUpEmail = async (email: string, password: string, displayName: string) => {
    setAuthError(null);
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() });
    }
    await loadProfile(cred.user);
  };

  const signOutUser = async () => {
    await logOut();
    setUser(null);
    setOrganisations([]);
    setActiveOrg(null);
  };

  const switchOrganisation = async (orgId: number) => {
    const res = await authFetch('/api/security/orgs/switch', {
      method: 'POST',
      body: JSON.stringify({ orgId }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Could not switch workspace.');
    }
    await loadProfile(auth.currentUser);
  };

  const apiFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      return authFetch(path, init, activeOrg?.orgId ?? null);
    },
    [activeOrg?.orgId]
  );

  return (
    <SecurityAuthContext.Provider
      value={{
        firebaseUser,
        authLoading,
        profileLoading,
        user,
        organisations,
        activeOrg,
        capabilities,
        authError,
        refreshProfile,
        signInGoogle,
        signInEmail,
        signUpEmail,
        signOutUser,
        switchOrganisation,
        apiFetch,
      }}
    >
      {children}
    </SecurityAuthContext.Provider>
  );
}

export function useSecurityAuth() {
  const ctx = useContext(SecurityAuthContext);
  if (!ctx) {
    throw new Error('useSecurityAuth must be used inside SecurityAuthProvider');
  }
  return ctx;
}
