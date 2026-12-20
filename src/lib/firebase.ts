import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GithubAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  OAuthProvider,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInAnonymously,
  signInWithEmailLink,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  type ConfirmationResult,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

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

const EMAIL_LINK_STORAGE_KEY = 'commonly_email_link_address';

export async function sendMagicLink(email: string): Promise<void> {
  const trimmed = email.trim();
  const redirectUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/#/auth` : 'http://localhost:3000/#/auth';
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

export function createPhoneRecaptcha(containerId: string): RecaptchaVerifier {
  return new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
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

export function getFriendlyAuthError(err: unknown): FriendlyAuthError {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';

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
        message: 'Your browser blocked the sign-in popup. Allow popups for this site or use Email & Password / Magic Link below.',
      };
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Sign-in popup was closed before finishing. Try again or pick another sign-in option.',
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message: `This sign-in method is not enabled yet in Firebase Console. Enable it under project "${firebaseProjectId}" → Authentication → Sign-in method.`,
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
        message: 'Enter a valid phone number with country code (for example +919876543210 or +14155550100).',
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
        message: 'SMS quota reached for now. Please try Google, GitHub, Email, or another sign-in option.',
      };
    case 'auth/captcha-check-failed':
      return {
        code,
        message: 'Human verification failed. Refresh the page and try sending the SMS code again.',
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
    default:
      return {
        code: code || 'auth/unknown',
        message: err instanceof Error ? err.message : 'Authentication failed. Please try again.',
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
  return fetch(input, { ...init, headers });
}
