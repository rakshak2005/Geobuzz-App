// Firebase web auth for "Continue with Google".
// Uses the same Firebase project as the Flutter app so both clients produce
// ID tokens that the GeoBuzz backend can verify.
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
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

/**
 * Start Google sign-in with a full-page redirect instead of a popup. Popups
 * are frequently blocked by browsers (and affected by cross-origin opener
 * policies); a redirect always works and matches the Flutter web client.
 */
export async function signInWithGoogle(remember: boolean): Promise<void> {
  if (!googleAuthEnabled) {
    throw new Error('Google sign-in is disabled for this build.');
  }
  try {
    localStorage.setItem(GOOGLE_REDIRECT_PENDING_KEY, 'pending');
    localStorage.setItem(GOOGLE_REDIRECT_REMEMBER_KEY, remember ? '1' : '0');
  } catch {
    /* storage may be blocked in private mode */
  }
  await signInWithRedirect(getFirebaseAuth(), createGoogleProvider());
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
