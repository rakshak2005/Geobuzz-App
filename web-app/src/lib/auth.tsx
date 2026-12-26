import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, friendlyError, isSessionExpiredStatus, tokenStore, userStore } from './api';
import {
  completeGoogleRedirect,
  GOOGLE_REDIRECT_PENDING_KEY,
  GOOGLE_REDIRECT_REMEMBER_KEY,
  googleErrorMessage,
  preloadGoogleAuth,
  signInWithGoogle,
} from './firebase';
import type { User } from './types';

interface AuthState {
  user: User | null;
  booting: boolean;
  busy: boolean;
  error: string | null;
  login: (email: string, password: string, remember: boolean) => Promise<boolean>;
  register: (
    name: string,
    email: string,
    password: string,
    remember: boolean,
  ) => Promise<boolean>;
  loginWithGoogle: (remember: boolean) => Promise<boolean>;
  logout: () => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function clearGoogleRedirectMarkers() {
  try {
    localStorage.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
    localStorage.removeItem(GOOGLE_REDIRECT_REMEMBER_KEY);
  } catch {
    /* ignore */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // [PERF] If we already have a token and a cached profile, paint the workspace
  // right away. The backend check runs in the background and only signs the
  // visitor out when the token is explicitly rejected.
  const [user, setUser] = useState<User | null>(() => userStore.get());
  const [booting, setBooting] = useState(
    () =>
      readStorage(GOOGLE_REDIRECT_PENDING_KEY) === 'pending' ||
      !userStore.get() ||
      !tokenStore.get(),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const restoreStarted = useRef(false);

  const persist = useCallback(
    (token: string, nextUser: User, remember: boolean) => {
      tokenStore.set(token, remember);
      userStore.set(nextUser);
      setUser(nextUser);
    },
    [],
  );

  useEffect(() => {
    mounted.current = true;
    // Wake the hosted API while the visitor is on the auth screen.
    void api.warmUp();
    // Initialise Firebase ahead of the click so Google's popup opens directly
    // inside the user gesture instead of waiting for auth storage/iframe setup.
    void preloadGoogleAuth().catch(() => {
      /* the click will surface the real error and retry */
    });
    return () => {
      mounted.current = false;
    };
  }, []);

  // Complete a Google redirect sign-in or restore + validate a saved session.
  useEffect(() => {
    if (restoreStarted.current) return;
    restoreStarted.current = true;

    const pendingGoogle = readStorage(GOOGLE_REDIRECT_PENDING_KEY) === 'pending';
    if (pendingGoogle) {
      const remember = readStorage(GOOGLE_REDIRECT_REMEMBER_KEY) !== '0';
      clearGoogleRedirectMarkers();
      void (async () => {
        try {
          const identity = await completeGoogleRedirect();
          if (!identity) {
            throw new Error(
              'Google sign-in was cancelled or did not complete. Please try again.',
            );
          }
          if (!identity.email) {
            throw new Error(
              'This Google account did not share an email address. Please try another account.',
            );
          }
          const result = await api.google(identity.idToken, {
            email: identity.email,
            name: identity.name,
            googleId: identity.uid,
          });
          if (mounted.current) persist(result.token, result.user, remember);
        } catch (err) {
          console.error('Google sign-in failed:', err);
          if (mounted.current) {
            setError(googleErrorMessage(err));
            // Make sure the visitor sees the reason instead of a bare landing
            // page if the provider dropped our hash while redirecting.
            const hash = window.location.hash;
            if (!hash.startsWith('#/signin') && !hash.startsWith('#/signup')) {
              window.location.hash = '#/signin';
            }
          }
        } finally {
          if (mounted.current) setBooting(false);
        }
      })();
      return;
    }

    const token = tokenStore.get();
    if (!token) {
      setBooting(false);
      return;
    }
    api
      .me()
      .then((response) => {
        if (!mounted.current) return;
        setUser(response.data);
        userStore.set(response.data);
      })
      .catch((err) => {
        if (err && typeof err === 'object' && 'status' in err) {
          const status = Number((err as { status: unknown }).status);
          if (isSessionExpiredStatus(status)) {
            tokenStore.clear();
            if (mounted.current) setUser(null);
          }
        }
        // Offline / timeout / 5xx keep the cached session.
      })
      .finally(() => {
        if (mounted.current) setBooting(false);
      });
  }, [persist]);

  const login = useCallback(
    async (email: string, password: string, remember: boolean) => {
      setBusy(true);
      setError(null);
      try {
        const result = await api.login(email, password);
        persist(result.token, result.user, remember);
        return true;
      } catch (err) {
        if (mounted.current) setError(friendlyError(err));
        return false;
      } finally {
        if (mounted.current) setBusy(false);
      }
    },
    [persist],
  );

  const register = useCallback(
    async (name: string, email: string, password: string, remember: boolean) => {
      setBusy(true);
      setError(null);
      try {
        const result = await api.register(name, email, password);
        persist(result.token, result.user, remember);
        return true;
      } catch (err) {
        if (mounted.current) setError(friendlyError(err));
        return false;
      } finally {
        if (mounted.current) setBusy(false);
      }
    },
    [persist],
  );

  const loginWithGoogle = useCallback(
    async (remember: boolean) => {
      setBusy(true);
      setError(null);
      try {
        // Popup resolves here directly. `null` means the browser refused the
        // popup and a full-page redirect fallback is already navigating away.
        const identity = await signInWithGoogle(remember);
        if (!identity) return true;
        if (!identity.email) {
          throw new Error(
            'This Google account did not share an email address. Please try another account.',
          );
        }
        const result = await api.google(identity.idToken, {
          email: identity.email,
          name: identity.name,
          googleId: identity.uid,
        });
        persist(result.token, result.user, remember);
        return true;
      } catch (err) {
        clearGoogleRedirectMarkers();
        if (mounted.current) {
          const message = googleErrorMessage(err);
          setError(message || null);
        }
        return false;
      } finally {
        if (mounted.current) setBusy(false);
      }
    },
    [persist],
  );

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    setError(null);
  }, []);

  // Stable identity: AuthPage resets messages on mode switches, so a fresh
  // function here would make that effect re-run and wipe live errors.
  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      booting,
      busy,
      error,
      login,
      register,
      loginWithGoogle,
      logout,
      clearError,
    }),
    [
      user,
      booting,
      busy,
      error,
      login,
      register,
      loginWithGoogle,
      logout,
      clearError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
