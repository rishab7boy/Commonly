import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  updateProfile,
  type ConfirmationResult,
  type RecaptchaVerifier,
  type User,
} from 'firebase/auth';
import {
  auth,
  authFetch,
  authorizeGithubReposPopup,
  completeMagicLinkSignIn,
  extractGithubAccessToken,
  getFriendlyAuthError,
  getGithubProviderUid,
  logOut,
  resetPassword,
  sendMagicLink,
  sendPhoneOtp,
  signInAsGuest,
  signInWithApple,
  signInWithGithub,
  signInWithGoogle,
  signInWithMicrosoft,
} from '../lib/firebase';

export interface SecurityUserProfile {
  id: number;
  uid: string;
  email: string;
  username: string | null;
  displayName: string;
  jobTitle: string;
  bio: string;
  phoneNumber: string;
  avatarColor: string;
  profileCompleted: boolean;
  signInProvider: string;
  createdAt: string | null;
  activeOrgId: number | null;
}

export type WorkspaceRole = 'admin' | 'security_lead' | 'engineer' | 'viewer';

export interface SecurityOrgSummary {
  orgId: number;
  orgName: string;
  slug: string;
  industry: string;
  sizeBand: string;
  onboardingCompleted: boolean;
  role: WorkspaceRole;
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

export interface ProfileUpdatePayload {
  username?: string;
  displayName?: string;
  jobTitle?: string;
  bio?: string;
  avatarColor?: string;
}

export interface UsernameCheckResult {
  valid: boolean;
  available: boolean;
  normalized: string;
  reason?: string;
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
  githubAccessToken: string | null;
  githubUserId: string | null;
  clearAuthError: () => void;
  refreshProfile: () => Promise<void>;
  signInGoogle: () => Promise<void>;
  signInGithub: () => Promise<void>;
  connectGithubRepos: (includePrivate?: boolean) => Promise<string | null>;
  clearGithubAccessToken: () => void;
  signInMicrosoft: () => Promise<void>;
  signInApple: () => Promise<void>;
  signInGuest: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string, displayName: string) => Promise<void>;
  sendEmailMagicLink: (email: string) => Promise<void>;
  finishEmailMagicLink: (email: string) => Promise<void>;
  startPhoneSignIn: (phoneNumber: string, verifier: RecaptchaVerifier) => Promise<ConfirmationResult>;
  sendResetEmail: (email: string) => Promise<void>;
  updateUserProfile: (payload: ProfileUpdatePayload) => Promise<SecurityUserProfile>;
  checkUsernameAvailability: (username: string) => Promise<UsernameCheckResult>;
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
  // Strictly in-memory OAuth access token for listing/scanning user's GitHub repos during this tab session
  const [githubAccessToken, setGithubAccessToken] = useState<string | null>(null);
  const skipNextAuthSyncRef = useRef(false);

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
      let lastErr: Error | null = null;
      const maxAttempts = 4;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          const res = await authFetch('/api/security/me');
          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            const err = new Error(body.error || 'Could not load workspace profile.');
            const isRetryable = res.status >= 500 || body.retryable === true;
            if (isRetryable && attempt < maxAttempts - 1) {
              lastErr = err;
              await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
              continue;
            }
            throw err;
          }
          const data = await res.json();
          setUser(data.user);
          setOrganisations(data.organisations ?? []);
          setActiveOrg(data.activeOrganisation ?? null);
          setCapabilities(data.capabilities ?? null);

          // Trigger sign-in confirmation email + login notification once per fresh sign-in session
          try {
            const signInKey = `commonly_signin_confirmed_${fbUser.uid}_${fbUser.metadata?.lastSignInTime || 'session'}`;
            if (!fbUser.isAnonymous && fbUser.email && !sessionStorage.getItem(signInKey)) {
              void authFetch('/api/security/auth/signin-confirm', { method: 'POST' })
                .then((confirmRes) => {
                  if (confirmRes.ok) {
                    try {
                      sessionStorage.setItem(signInKey, '1');
                    } catch {
                      // ignore storage errors
                    }
                  }
                })
                .catch(() => undefined);
            }
          } catch {
            // sessionStorage may be blocked in strict privacy contexts
          }
          return;
        } catch (err) {
          const normalized = err instanceof Error ? err : new Error('Workspace sync error.');
          lastErr = normalized;
          const isNetwork = normalized.name === 'TypeError' || /failed to fetch|network/i.test(normalized.message);
          if (isNetwork && attempt < maxAttempts - 1) {
            await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
            continue;
          }
          throw normalized;
        }
      }
      throw lastErr || new Error('Could not load workspace profile.');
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
      if (skipNextAuthSyncRef.current && fbUser) {
        skipNextAuthSyncRef.current = false;
        return;
      }
      void loadProfile(fbUser);
    });
    return () => unsub();
  }, [loadProfile]);

  const refreshProfile = useCallback(async () => {
    await loadProfile(auth.currentUser);
  }, [loadProfile]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const runAuthAction = async (action: () => Promise<unknown>, methodLabel?: string) => {
    setAuthError(null);
    try {
      await action();
    } catch (err) {
      const friendly = getFriendlyAuthError(err, methodLabel);
      setAuthError(friendly.message);
      throw err;
    }
  };

  const signInGoogle = () => runAuthAction(signInWithGoogle, 'Google');
  const signInGithub = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithGithub();
      const token = extractGithubAccessToken(cred);
      if (token) setGithubAccessToken(token);
    } catch (err) {
      const friendly = getFriendlyAuthError(err, 'GitHub');
      setAuthError(friendly.message);
      throw err;
    }
  };
  const connectGithubRepos = async (includePrivate = true): Promise<string | null> => {
    setAuthError(null);
    try {
      const { accessToken } = await authorizeGithubReposPopup(includePrivate);
      setGithubAccessToken(accessToken);
      return accessToken;
    } catch (err) {
      const friendly = getFriendlyAuthError(err, 'GitHub');
      setAuthError(friendly.message);
      throw err;
    }
  };
  const clearGithubAccessToken = useCallback(() => {
    setGithubAccessToken(null);
  }, []);
  const signInMicrosoft = () => runAuthAction(signInWithMicrosoft, 'Microsoft');
  const signInApple = () => runAuthAction(signInWithApple, 'Apple');
  const signInGuest = () => runAuthAction(signInAsGuest, 'Guest sign-in');

  const signInEmail = (email: string, password: string) =>
    runAuthAction(() => signInWithEmailAndPassword(auth, email.trim(), password), 'Email & Password');

  const signUpEmail = async (email: string, password: string, displayName: string) => {
    setAuthError(null);
    skipNextAuthSyncRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim() });
        await cred.user.getIdToken(true);
      }
      // Send a built-in Firebase confirmation email immediately on new email sign-ups
      if (!cred.user.emailVerified) {
        void sendEmailVerification(cred.user).catch(() => undefined);
      }
      await loadProfile(cred.user);
    } catch (err) {
      skipNextAuthSyncRef.current = false;
      const friendly = getFriendlyAuthError(err, 'Email & Password');
      setAuthError(friendly.message);
      throw err;
    }
  };

  const sendEmailMagicLink = (email: string) =>
    runAuthAction(() => sendMagicLink(email), 'Email Magic Link');
  const finishEmailMagicLink = (email: string) =>
    runAuthAction(() => completeMagicLinkSignIn(email), 'Email Magic Link');

  const startPhoneSignIn = async (phoneNumber: string, verifier: RecaptchaVerifier) => {
    setAuthError(null);
    try {
      return await sendPhoneOtp(phoneNumber, verifier);
    } catch (err) {
      const friendly = getFriendlyAuthError(err, 'Phone SMS');
      setAuthError(friendly.message);
      throw err;
    }
  };

  const sendResetEmail = (email: string) =>
    runAuthAction(() => resetPassword(email), 'Password reset');

  const checkUsernameAvailability = useCallback(async (username: string): Promise<UsernameCheckResult> => {
    const res = await authFetch(
      `/api/security/username-check?username=${encodeURIComponent(username)}`
    );
    if (!res.ok) {
      return {
        valid: false,
        available: false,
        normalized: username.trim().replace(/^@+/, '').toLowerCase(),
        reason: 'Could not verify username right now.',
      };
    }
    return res.json();
  }, []);

  const updateUserProfile = useCallback(async (payload: ProfileUpdatePayload): Promise<SecurityUserProfile> => {
    const res = await authFetch('/api/security/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not save profile.');
    }
    if (payload.displayName && auth.currentUser) {
      await updateProfile(auth.currentUser, { displayName: payload.displayName.trim() }).catch(() => {});
    }
    setUser(data.user);
    return data.user as SecurityUserProfile;
  }, []);

  const signOutUser = async () => {
    await logOut();
    setUser(null);
    setOrganisations([]);
    setActiveOrg(null);
    setAuthError(null);
    setGithubAccessToken(null);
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
        githubAccessToken,
        githubUserId: getGithubProviderUid(firebaseUser),
        clearAuthError,
        refreshProfile,
        signInGoogle,
        signInGithub,
        connectGithubRepos,
        clearGithubAccessToken,
        signInMicrosoft,
        signInApple,
        signInGuest,
        signInEmail,
        signUpEmail,
        sendEmailMagicLink,
        finishEmailMagicLink,
        startPhoneSignIn,
        sendResetEmail,
        updateUserProfile,
        checkUsernameAvailability,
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
