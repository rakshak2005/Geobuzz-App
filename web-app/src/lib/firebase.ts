// Firebase web auth for "Continue with Google".
// Uses the same Firebase project as the Flutter app so both clients produce
// ID tokens that the GeoBuzz backend can verify.
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  type UserCredential,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyBveZ0AiSefoGbXMqfu3uSVcg7U-WmshS0',
  appId: '1:412427794699:web:701bec824254f288550a0e',
  messagingSenderId: '412427794699',
  projectId: 'geobuzz-66a07',
  authDomain: 'geobuzz-66a07.firebaseapp.com',
  storageBucket: 'geobuzz-66a07.firebasestorage.app',
};

let app: FirebaseApp | null = null;

export const googleAuthEnabled = import.meta.env.VITE_GOOGLE_AUTH !== 'false';

export interface GoogleIdentity {
  idToken: string;
  email: string | null;
  name: string | null;
  uid: string;
}

export async function signInWithGoogle(): Promise<GoogleIdentity> {
  if (!googleAuthEnabled) {
    throw new Error('Google sign-in is disabled for this build.');
  }

  if (!app) {
    app = initializeApp(firebaseConfig);
  }
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');
  provider.setCustomParameters({ prompt: 'select_account' });

  const credential: UserCredential = await signInWithPopup(auth, provider);
  const user = credential.user;
  const idToken = await user.getIdToken();

  return {
    idToken,
    email: user.email,
    name: user.displayName,
    uid: user.uid,
  };
}

/** Turn a Firebase error code into a sentence a visitor can act on. */
export function googleErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    return '';
  }
  if (code.includes('popup-blocked')) {
    return 'Your browser blocked the Google popup. Allow popups for this site and try again.';
  }
  if (code.includes('unauthorized-domain')) {
    return 'Google sign-in is not enabled for this domain yet. Add it in Firebase → Authentication → Settings → Authorized domains, or use email and password.';
  }
  if (code.includes('operation-not-allowed')) {
    return 'Google sign-in is not enabled for this project yet. Please use email and password.';
  }
  if (code.includes('network-request-failed')) {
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
