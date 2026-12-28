import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GithubAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  OAuthProvider,
  reauthenticateWithPopup,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInAnonymously,
  signInWithEmailLink,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  type ConfirmationResult,
  type User,
  type UserCredential,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { getApiUrl } from './apiBase';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const githubAuthProvider = new GithubAuthProvider();
githubAuthProvider.addScope('read:user');
githubAuthProvider.addScope('user:email');

export const microsoftAuthProvider = new OAuthProvider('microsoft.com');
microsoftAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const appleAuthProvider = new OAuthProvider('apple.com');
appleAuthProvider.addScope('email');
appleAuthProvider.addScope('name');

export const firebaseProjectId = firebaseConfig.projectId;

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const signInWithGithub = () => signInWithPopup(auth, githubAuthProvider);
export const signInWithMicrosoft = () => signInWithPopup(auth, microsoftAuthProvider);
export const signInWithApple = () => signInWithPopup(auth, appleAuthProvider);
export const signInAsGuest = () => signInAnonymously(auth);
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email.trim());
export const logOut = () => signOut(auth);

export function getGithubProviderUid(user: User | null): string | null {
  if (!user) return null;
  const match = user.providerData.find((p) => p.providerId === 'github.com');
  return match?.uid && /^\d{1,20}$/.test(match.uid) ? match.uid : null;
}

export function extractGithubAccessToken(cred: UserCredential): string | null {
  try {
    return GithubAuthProvider.credentialFromResult(cred)?.accessToken ?? null;
  } catch {
    return null;
  }
}

/**
 * Prompts GitHub OAuth sign-in / re-auth using ONLY read-only identity scopes (`read:user`, `user:email`).
 * Classic `repo` and `public_repo` scopes grant write access and have been intentionally removed.
 * Private repository access will use a read-only GitHub App (Contents: read, Metadata: read).
 */
export async function authorizeGithubReposPopup(
  _includePrivate = false
): Promise<{ user: User; accessToken: string | null }> {
  const provider = new GithubAuthProvider();
  provider.addScope('read:user');
  provider.addScope('user:email');
  const current = auth.currentUser;
  const hasGithubLinked = Boolean(current?.providerData.some((p) => p.providerId === 'github.com'));
  const cred =
    current && hasGithubLinked
      ? await reauthenticateWithPopup(current, provider)
      : await signInWithPopup(auth, provider);
  return {
    user: cred.user,
    accessToken: extractGithubAccessToken(cred),
  };
}

const EMAIL_LINK_STORAGE_KEY = 'commonly_email_link_address';

export async function sendMagicLink(email: string): Promise<void> {
  const trimmed = email.trim();
  const redirectUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/` : 'http://localhost:3000/';
  await sendSignInLinkToEmail(auth, trimmed, {
    url: redirectUrl,
    handleCodeInApp: true,
  });
  try {
    localStorage.setItem(EMAIL_LINK_STORAGE_KEY, trimmed);
  } catch {
    // ignore storage errors
  }
}

export function isMagicLinkUrl(url?: string): boolean {
  if (typeof window === 'undefined' && !url) return false;
  return isSignInWithEmailLink(auth, url ?? window.location.href);
}

export function getPendingMagicLinkEmail(): string {
  try {
    return localStorage.getItem(EMAIL_LINK_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function clearPendingMagicLinkEmail(): void {
  try {
    localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function completeMagicLinkSignIn(email: string, url?: string) {
  const href = url ?? (typeof window !== 'undefined' ? window.location.href : '');
  const result = await signInWithEmailLink(auth, email.trim(), href);
  clearPendingMagicLinkEmail();
  return result;
}

export function normalizePhoneE164(countryCode: string, rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('+')) {
    const digits = trimmed.replace(/[^\d]/g, '');
    return digits ? `+${digits}` : '';
  }
  const ccDigits = countryCode.replace(/[^\d]/g, '');
  let localDigits = trimmed.replace(/[^\d]/g, '');
  if (!localDigits) return '';
  // Strip duplicated country code (e.g. user picked +91 and typed 919876543210)
  if (ccDigits && localDigits.startsWith(ccDigits) && localDigits.length >= ccDigits.length + 9) {
    localDigits = localDigits.slice(ccDigits.length);
  }
  // Strip leading national trunk zero (e.g. 09876543210 -> 9876543210)
  localDigits = localDigits.replace(/^0+/, '');
  return localDigits ? `+${ccDigits}${localDigits}` : '';
}

export function createPhoneRecaptcha(
  containerOrId: string | HTMLElement,
  options?: { size?: 'invisible' | 'normal'; onExpired?: () => void }
): RecaptchaVerifier {
  return new RecaptchaVerifier(auth, containerOrId, {
    size: options?.size ?? 'invisible',
    'expired-callback': () => {
      options?.onExpired?.();
    },
  });
}

export function sendPhoneOtp(
  phoneNumber: string,
  verifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  return signInWithPhoneNumber(auth, phoneNumber.trim(), verifier);
}

export function formatProviderLabel(providerId?: string | null): string {
  switch (providerId) {
    case 'google.com':
      return 'Google';
    case 'github.com':
      return 'GitHub';
    case 'microsoft.com':
      return 'Microsoft';
    case 'apple.com':
      return 'Apple';
    case 'phone':
      return 'Phone SMS';
    case 'emailLink':
      return 'Email Magic Link';
    case 'anonymous':
      return 'Guest Account';
    case 'password':
    default:
      return 'Email & Password';
  }
}

export interface FriendlyAuthError {
  code: string;
  message: string;
  unauthorizedDomain?: string;
}

export function getFriendlyAuthError(err: unknown, methodLabel?: string): FriendlyAuthError {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const rawMessage = err instanceof Error ? err.message : '';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const method = methodLabel || 'This sign-in method';

  switch (code) {
    case 'auth/unauthorized-domain':
      return {
        code,
        unauthorizedDomain: hostname,
        message: `This domain (${hostname || 'current preview'}) is not authorized in Firebase yet. Add it in Firebase Console → project "${firebaseProjectId}" → Authentication → Settings → Authorized domains, then retry.`,
      };
    case 'auth/popup-blocked':
      return {
        code,
        message: `Your browser blocked the ${method} popup. Allow popups for this site and click again, or try another enabled sign-in option.`,
      };
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Sign-in popup was closed before finishing. Try again or pick another sign-in option.',
      };
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation': {
      const phoneHint =
        methodLabel === 'Phone SMS'
          ? ' For real SMS delivery, enable Phone sign-in (Blaze billing required for live numbers; test phone numbers work free on Spark).'
          : '';
      return {
        code,
        message: `${method} is not enabled yet in Firebase Console. Enable it under project "${firebaseProjectId}" → Authentication → Sign-in method.${phoneHint}`,
      };
    }
    case 'auth/billing-not-enabled':
      return {
        code,
        message: `Real SMS OTP requires the Blaze (pay-as-you-go) plan in Firebase project "${firebaseProjectId}", or add a test phone number under Authentication → Sign-in method → Phone.`,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message: 'Incorrect email or password. Double-check your details, create a new account, or use "Forgot password?".',
      };
    case 'auth/email-already-in-use':
      return {
        code,
        message: 'An account already exists with this email. Switch to Sign In instead.',
      };
    case 'auth/invalid-email':
      return {
        code,
        message: 'Please enter a valid email address.',
      };
    case 'auth/weak-password':
      return {
        code,
        message: 'Please choose a stronger password (at least 6 characters).',
      };
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return {
        code,
        message: 'Enter a valid phone number in international format (for example +919876543210 or +14155550100).',
      };
    case 'auth/invalid-verification-code':
      return {
        code,
        message: 'That 6-digit verification code is incorrect. Please check the SMS and try again.',
      };
    case 'auth/code-expired':
    case 'auth/expired-action-code':
      return {
        code,
        message: 'That code or sign-in link has expired. Request a fresh one and try again.',
      };
    case 'auth/invalid-action-code':
      return {
        code,
        message: 'This sign-in link is invalid or already used. Request a new magic link.',
      };
    case 'auth/quota-exceeded':
      return {
        code,
        message: 'SMS quota reached for now. Add a Firebase test phone number or use Google / another sign-in option.',
      };
    case 'auth/captcha-check-failed':
    case 'auth/invalid-recaptcha-token':
    case 'auth/missing-recaptcha-token':
    case 'auth/invalid-app-credential':
    case 'auth/missing-client-identifier':
      return {
        code,
        unauthorizedDomain: hostname || undefined,
        message: `Phone verification check (reCAPTCHA) could not be completed on ${hostname || 'this origin'}. Make sure this domain is in Firebase Authorized domains, disable strict ad/tracker blockers for google.com/gstatic.com, and try again.`,
      };
    case 'auth/too-many-requests':
      return {
        code,
        message: 'Too many attempts. Wait a minute and try again, or try another sign-in method.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Network error contacting authentication servers. Check your internet connection and retry.',
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message: 'This email is already registered with a different sign-in method. Sign in with the original method.',
      };
    case 'auth/internal-error':
      return {
        code,
        message: `Authentication service returned an internal error while starting ${method}. Verify the provider is fully configured in Firebase project "${firebaseProjectId}" and retry.`,
      };
    default:
      return {
        code: code || 'auth/unknown',
        message: rawMessage || 'Authentication failed. Please try again.',
      };
  }
}

export async function authFetch(
  input: string,
  init: RequestInit = {},
  orgId?: number | null
): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (orgId) {
    headers.set('x-org-id', String(orgId));
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(getApiUrl(input), { ...init, headers });
}
