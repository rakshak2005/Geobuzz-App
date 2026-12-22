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
import { api, friendlyError, tokenStore, userStore } from './api';
import {
  completeGoogleRedirect,
  GOOGLE_REDIRECT_PENDING_KEY,
  GOOGLE_REDIRECT_REMEMBER_KEY,
  googleErrorMessage,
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
          if (identity) {
            const result = await api.google(identity.idToken, {
              email: identity.email,
              name: identity.name,
              googleId: identity.uid,
            });
            if (mounted.current) persist(result.token, result.user, remember);
          }
        } catch (err) {
          if (mounted.current) setError(googleErrorMessage(err));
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
          if (status === 401 || status === 403) {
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

  const loginWithGoogle = useCallback(async (remember: boolean) => {
    setBusy(true);
    setError(null);
    try {
      // Navigates the browser to Google; the pending marker is completed when
      // Google redirects back to this page.
      await signInWithGoogle(remember);
      return true;
    } catch (err) {
      clearGoogleRedirectMarkers();
      if (mounted.current) {
        setError(googleErrorMessage(err));
        setBusy(false);
      }
      return false;
    }
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    setError(null);
  }, []);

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
      clearError: () => setError(null),
    }),
    [user, booting, busy, error, login, register, loginWithGoogle, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
