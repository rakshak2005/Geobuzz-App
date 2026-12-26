// Firebase web auth for "Continue with Google".
// Uses the same Firebase project as the Flutter app so both clients produce
// ID tokens that the GeoBuzz backend can verify.
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  type Auth,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyDIaTKIw1gh5rOgR3IT5Nh7a_gnm1_EwQQ',
  appId: '1:952191417198:web:637ef3011db8f2ae079f7f',
  messagingSenderId: '952191417198',
  projectId: 'geobuzz-9c0dc',
  authDomain: 'geobuzz-9c0dc.firebaseapp.com',
  storageBucket: 'geobuzz-9c0dc.firebasestorage.app',
  measurementId: 'G-MTHBPJJW01',
};

export const GOOGLE_REDIRECT_PENDING_KEY = 'geobuzz.google_redirect';
export const GOOGLE_REDIRECT_REMEMBER_KEY = 'geobuzz.google_remember';

let app: FirebaseApp | null = null;

export const googleAuthEnabled = import.meta.env.VITE_GOOGLE_AUTH !== 'false';

export interface GoogleIdentity {
  idToken: string;
  email: string | null;
  name: string | null;
  uid: string;
}

function getFirebaseAuth(): Auth {
  if (!app) {
    app = initializeApp(firebaseConfig);
  }
  return getAuth(app);
}

interface InternalAuth {
  authStateReady?: () => Promise<void>;
  _popupRedirectResolver?: {
    _initialize?: (auth: Auth) => Promise<unknown>;
  };
}

let preloadPromise: Promise<void> | null = null;

/**
 * Warm Firebase Auth and its hidden auth iframe while the page is idle.
 *
 * `signInWithPopup` waits for that iframe (gapi + /__/auth/iframe) before it
 * calls `window.open()`. On a slow connection that wait pushes the popup past
 * the browser's user-gesture window and the popup gets blocked, so we start
 * the same initialisation up front on mount.
 */
export function preloadGoogleAuth(): Promise<void> {
  if (!googleAuthEnabled) return Promise.resolve();
  if (preloadPromise) return preloadPromise;

  preloadPromise = (async () => {
    try {
      const auth = getFirebaseAuth();
      const internal = auth as unknown as InternalAuth;
      if (typeof internal.authStateReady === 'function') {
        await internal.authStateReady();
      }
      const resolver = internal._popupRedirectResolver;
      if (resolver && typeof resolver._initialize === 'function') {
        await resolver._initialize(auth);
      }
    } catch (error) {
      // Let a later click retry the SDK initialisation.
      preloadPromise = null;
      throw error;
    }
  })();
  return preloadPromise;
}

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

async function toIdentity(user: {
  getIdToken: () => Promise<string>;
  email: string | null;
  displayName: string | null;
  uid: string;
}): Promise<GoogleIdentity> {
  const idToken = await user.getIdToken();
  return {
    idToken,
    email: user.email,
    name: user.displayName,
    uid: user.uid,
  };
}

function isPopupBlocked(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  return (
    code.includes('popup-blocked') ||
    code.includes('operation-not-supported-in-this-environment') ||
    code.includes('web-storage-unsupported')
  );
}

/**
 * Sign in with Google. A popup is preferred: modern browsers partition or
 * block the cross-origin storage Firebase needs to hand a full-page redirect
 * back to the app, so getRedirectResult() silently returns null. Popups
 * resolve directly in the opener and work with `same-origin-allow-popups`.
 * Redirect remains as a fallback when the browser refuses the popup.
 *
 * Returns the Google identity, or `null` when a redirect fallback has started
 * and the page is navigating away.
 */
export async function signInWithGoogle(
  remember: boolean,
): Promise<GoogleIdentity | null> {
  if (!googleAuthEnabled) {
    throw new Error('Google sign-in is disabled for this build.');
  }
  const auth = getFirebaseAuth();
  try {
    const credential = await signInWithPopup(auth, createGoogleProvider());
    if (!credential.user) {
      throw new Error('Google sign-in did not return an account. Please try again.');
    }
    return await toIdentity(credential.user);
  } catch (error) {
    if (!isPopupBlocked(error)) throw error;
  }

  try {
    localStorage.setItem(GOOGLE_REDIRECT_PENDING_KEY, 'pending');
    localStorage.setItem(GOOGLE_REDIRECT_REMEMBER_KEY, remember ? '1' : '0');
  } catch {
    /* storage may be blocked in private mode */
  }
  await signInWithRedirect(auth, createGoogleProvider());
  return null;
}

/** Complete a pending redirect when the browser returns from Google. */
export async function completeGoogleRedirect(): Promise<GoogleIdentity | null> {
  if (!googleAuthEnabled) return null;
  const credential = await getRedirectResult(getFirebaseAuth());
  if (!credential || !credential.user) return null;
  return toIdentity(credential.user);
}

/** Turn a Firebase error code into a sentence a visitor can act on. */
export function googleErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  const message =
    error instanceof Error ? error.message.toLowerCase() : '';

  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    return '';
  }
  if (code.includes('popup-blocked')) {
    return 'Your browser blocked the Google popup. Allow popups for this site and try again.';
  }
  if (code.includes('web-storage-unsupported')) {
    return 'Your browser is blocking the storage Google sign-in needs. Allow site data/cookies for this site and try again.';
  }
  if (code.includes('unauthorized-domain') || code.includes('invalid-origin')) {
    return 'Google sign-in is not enabled for this domain yet. Add it in Firebase → Authentication → Settings → Authorized domains, or use email and password.';
  }
  if (code.includes('operation-not-allowed')) {
    return 'Google sign-in is not enabled for this project yet. Please use email and password.';
  }
  if (code.includes('network-request-failed') || message.includes('network')) {
    return 'Cannot reach Google. Check your internet connection and try again.';
  }
  if (code.includes('account-exists-with-different-credential')) {
    return 'An account already exists with this email. Sign in with your password instead.';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Google sign-in failed. Please try again or use email and password.';
}
