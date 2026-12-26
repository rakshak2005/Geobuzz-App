import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '../components/ui';
import { ArrowIcon, BrandLogo } from '../components/BrandLogo';
import { HeroBackground } from '../components/HeroBackground';
import { useAuth } from '../lib/auth';
import { googleAuthEnabled, preloadGoogleAuth } from '../lib/firebase';

type Mode = 'signin' | 'signup';

// Mirrors the Flutter AuthScreen: same looping Earth backdrop, pinned top bar
// (Home + logo left, privacy right), centred header, translucent dark card
// with cyan focus rings, and the pinned trust footer.
export function AuthPage({
  mode,
  onModeChange,
}: {
  mode: Mode;
  onModeChange: (mode: Mode) => void;
}) {
  const {
    login,
    register,
    loginWithGoogle,
    busy,
    error,
    clearError,
  } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [remember, setRemember] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [googleReady, setGoogleReady] = useState(!googleAuthEnabled);

  // Do not open the Google popup until Firebase's auth iframe is warm;
  // otherwise the browser treats it as a late popup and blocks it.
  useEffect(() => {
    if (!googleAuthEnabled) return;
    let cancelled = false;
    const timeout = window.setTimeout(() => {
      if (!cancelled) setGoogleReady(true);
    }, 10000);
    void preloadGoogleAuth()
      .catch(() => {
        /* retry happens on click */
      })
      .finally(() => {
        if (cancelled) return;
        window.clearTimeout(timeout);
        setGoogleReady(true);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, []);

  const isLogin = mode === 'signin';
  const message = localError ?? error;

  // Only reset on an actual mode switch — never on mount, otherwise an error
  // surfaced by a Google redirect sign-in is wiped before the visitor sees it.
  const lastMode = useRef(mode);
  useEffect(() => {
    if (lastMode.current === mode) return;
    lastMode.current = mode;
    clearError();
    setLocalError(null);
  }, [mode, clearError]);

  const canSubmit = useMemo(() => {
    if (!email.trim() || !password) return false;
    if (isLogin) return true;
    return name.trim().length > 1 && password.length >= 6 && password === confirm;
  }, [email, password, name, confirm, isLogin]);

  function clearMessages() {
    setLocalError(null);
    clearError();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setLocalError(null);
    clearError();

    if (!email.includes('@') || !email.includes('.')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    if (!isLogin) {
      if (name.trim().length < 2) {
        setLocalError('Please enter your full name.');
        return;
      }
      if (password !== confirm) {
        setLocalError('Passwords do not match.');
        return;
      }
    }
    if (isLogin) {
      await login(email.trim(), password, remember);
    } else {
      await register(name.trim(), email.trim(), password, remember);
    }
  }

  async function google() {
    if (busy) return;
    clearMessages();
    await loginWithGoogle(remember);
  }

  return (
    <div className="auth-screen">
      <HeroBackground variant="auth" />

      <div className="auth-screen__safe">
        <header className="auth-topbar">
          <div className="auth-topbar__left">
            <a className="auth-topbar__home" href="#/" aria-label="Back to home">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M9.5 3.2L4.7 8L9.5 12.8"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Home</span>
            </a>
            <a className="auth-topbar__brand" href="#/" aria-label="GeoBuzz home">
              <BrandLogo size={34} />
            </a>
          </div>

          <button
            type="button"
            className="auth-topbar__privacy"
            onClick={() => setPrivacyOpen(true)}
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M8 1.6L13.2 3.6V7.6C13.2 10.8 11 13.4 8 14.4C5 13.4 2.8 10.8 2.8 7.6V3.6L8 1.6Z"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
            </svg>
            <span className="auth-topbar__privacy-label">Private by design</span>
            <span className="auth-topbar__privacy-short">Private</span>
            <ArrowIcon width={12} height={9.6} />
          </button>
        </header>

        <main className="auth-scroll">
          <div className="auth-stage">
            <div className="auth-head">
              <div className="auth-head__mark">
                <BrandLogo size={36} showText={false} />
              </div>
              <p className="auth-head__eyebrow">AUTOMATE BY LOCATION</p>
              <h1>{isLogin ? 'Welcome back to GeoBuzz' : 'Create your account'}</h1>
              <p className="auth-head__sub">
                Your places and automations, ready when you are.
              </p>
            </div>

            <section className="auth-card" aria-label={isLogin ? 'Sign in' : 'Create account'}>
              <div className="auth-mode" role="tablist" aria-label="Account mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={isLogin}
                  className={isLogin ? 'is-active' : ''}
                  onClick={() => onModeChange('signin')}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isLogin}
                  className={!isLogin ? 'is-active' : ''}
                  onClick={() => onModeChange('signup')}
                >
                  Create account
                </button>
              </div>

              <form className="auth-form" onSubmit={submit} noValidate>
                {!isLogin ? (
                  <label className="a-field">
                    <span className="a-field__label">Full name</span>
                    <span className="a-input">
                      <PersonIcon />
                      <input
                        type="text"
                        autoComplete="name"
                        placeholder="Jane Doe"
                        value={name}
                        onChange={(event) => {
                          setName(event.target.value);
                          clearMessages();
                        }}
                      />
                    </span>
                  </label>
                ) : null}

                <label className="a-field">
                  <span className="a-field__label">Email address</span>
                  <span className="a-input">
                    <MailIcon />
                    <input
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        clearMessages();
                      }}
                    />
                  </span>
                </label>

                <div className="a-field">
                  <div className="a-field__row">
                    <label className="a-field__label" htmlFor="auth-password">
                      Password
                    </label>
                    {isLogin ? (
                      <button
                        type="button"
                        className="a-link"
                        onClick={() => setHelpOpen(true)}
                      >
                        Forgot password?
                      </button>
                    ) : null}
                  </div>
                  <span className="a-input">
                    <LockIcon />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isLogin ? 'current-password' : 'new-password'}
                      placeholder={isLogin ? 'Enter your password' : 'At least 6 characters'}
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        clearMessages();
                      }}
                    />
                    <button
                      type="button"
                      className="a-eye"
                      onClick={() => setShowPassword((show) => !show)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <EyeIcon open={showPassword} />
                    </button>
                  </span>
                </div>

                {!isLogin ? (
                  <div className="a-field">
                    <label className="a-field__label" htmlFor="auth-confirm">
                      Confirm password
                    </label>
                    <span className="a-input">
                      <LockIcon />
                      <input
                        id="auth-confirm"
                        type={showConfirm ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Re-enter your password"
                        value={confirm}
                        onChange={(event) => {
                          setConfirm(event.target.value);
                          clearMessages();
                        }}
                      />
                      <button
                        type="button"
                        className="a-eye"
                        onClick={() => setShowConfirm((show) => !show)}
                        aria-label={showConfirm ? 'Hide password' : 'Show password'}
                      >
                        <EyeIcon open={showConfirm} />
                      </button>
                    </span>
                  </div>
                ) : null}

                <label className="a-check">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                  />
                  <span className="a-check__box" aria-hidden>
                    ✓
                  </span>
                  <span>Keep me signed in</span>
                </label>

                {message ? (
                  <div className="a-error" role="alert">
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path
                        d="M8 2.2L14.4 13.2H1.6L8 2.2Z"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M8 6.2V9.2M8 11.2V11.4"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span>{message}</span>
                  </div>
                ) : null}

                <button
                  type="submit"
                  className="a-primary"
                  disabled={busy || !canSubmit}
                >
                  {busy ? (
                    <span className="spinner" />
                  ) : (
                    <>
                      <span>{isLogin ? 'Sign in' : 'Create account'}</span>
                      <ArrowIcon width={15} height={11} />
                    </>
                  )}
                </button>

                {googleAuthEnabled ? (
                  <>
                    <div className="a-divider">
                      <span>or</span>
                    </div>
                    <button
                      type="button"
                      className="a-google"
                      onClick={google}
                      disabled={busy || !googleReady}
                    >
                      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C36.2 2.4 30.6 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.5 13.2 17.8 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9.1h12.5c-.5 2.9-2.1 5.3-4.5 6.9l7.3 5.7c4.3-4 6.8-9.8 6.8-17.1z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.6 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.6 0 12.1-2.2 16.1-5.9l-7.3-5.7c-2 1.4-4.7 2.3-8.8 2.3-6.2 0-11.5-3.7-13.4-8.9l-8 6.2C6.5 42.6 14.6 48 24 48z"
                        />
                      </svg>
                      <span>
                        {googleReady ? 'Continue with Google' : 'Preparing Google sign-in…'}
                      </span>
                    </button>
                  </>
                ) : null}

                <p className="a-terms">
                  By continuing, you agree to GeoBuzz{' '}
                  <button type="button" onClick={() => setPrivacyOpen(true)}>
                    Terms
                  </button>{' '}
                  and acknowledge the{' '}
                  <button type="button" onClick={() => setPrivacyOpen(true)}>
                    Privacy Notice
                  </button>
                  .
                </p>
              </form>
            </section>
          </div>
        </main>

        <footer className="auth-trust">
          <p className="auth-trust__line">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="6.6" stroke="currentColor" strokeWidth="1.3" />
              <path
                d="M5.2 8.2L7.1 10.1L10.9 6.2"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Your location data stays under your control.
          </p>
          <p className="auth-trust__meta">
            © 2026 GeoBuzz ·{' '}
            <button type="button" onClick={() => setPrivacyOpen(true)}>
              Privacy
            </button>{' '}
            ·{' '}
            <button type="button" onClick={() => setPrivacyOpen(true)}>
              Terms
            </button>{' '}
            ·{' '}
            <a href="mailto:support@geobuzz.app">Help</a>
          </p>
        </footer>
      </div>

      <Modal
        open={helpOpen}
        title="Password recovery"
        onClose={() => setHelpOpen(false)}
        width={470}
        footer={
          <button className="btn btn--ghost" onClick={() => setHelpOpen(false)}>
            Close
          </button>
        }
      >
        <p className="modal__text">
          If you created this account with Google, use{' '}
          <strong>Continue with Google</strong> and you will be signed straight
          back in.
        </p>
        <p className="modal__text">
          For email accounts, write to{' '}
          <a className="link" href="mailto:support@geobuzz.app">
            support@geobuzz.app
          </a>{' '}
          from the address on your account. We verify identity before resetting a
          password — there is no automated reset link yet, and we will not
          pretend otherwise.
        </p>
      </Modal>

      <Modal
        open={privacyOpen}
        title="Private by Design"
        onClose={() => setPrivacyOpen(false)}
        width={470}
        footer={
          <button className="btn btn--ghost" onClick={() => setPrivacyOpen(false)}>
            Got it
          </button>
        }
      >
        <p className="modal__text">
          GeoBuzz processes geofences and automations entirely on your local
          device. Your precise location history is never sold, tracked, or
          shared with third parties.
        </p>
        <p className="modal__text">
          By continuing you agree to use GeoBuzz lawfully and to keep location
          automations as conveniences, not safety systems.
        </p>
      </Modal>
    </div>
  );
}

function PersonIcon() {
  return (
    <svg className="a-input__icon" width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="6.6" r="3.1" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M4.2 16.4C4.7 13.9 7 12.5 10 12.5C13 12.5 15.3 13.9 15.8 16.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg className="a-input__icon" width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect
        x="2.6"
        y="4.6"
        width="14.8"
        height="10.8"
        rx="2.2"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M3.4 6.2L10 10.6L16.6 6.2"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg className="a-input__icon" width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect
        x="4.2"
        y="8.8"
        width="11.6"
        height="8"
        rx="2.2"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M6.8 8.8V6.8C6.8 4.9 8.2 3.4 10 3.4C11.8 3.4 13.2 4.9 13.2 6.8V8.8"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M2.2 10C3.8 6.5 6.6 4.8 10 4.8C13.4 4.8 16.2 6.5 17.8 10C16.2 13.5 13.4 15.2 10 15.2C6.6 15.2 3.8 13.5 2.2 10Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="10" r="2.4" stroke="currentColor" strokeWidth="1.4" />
      {!open ? (
        <path
          d="M4 3.8L16 16.2"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}
