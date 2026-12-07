import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Checkbox,
  Eyebrow,
  Field,
  Modal,
  Panel,
  Brand,
} from '../components/ui';
import { useAuth } from '../lib/auth';
import { googleAuthEnabled } from '../lib/firebase';

type Mode = 'signin' | 'signup';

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
  const [helpOpen, setHelpOpen] = useState(false);

  const isLogin = mode === 'signin';
  const message = localError ?? error;

  useEffect(() => {
    clearError();
    setLocalError(null);
  }, [mode, clearError]);

  const canSubmit = useMemo(() => {
    if (!email.trim() || !password) return false;
    if (isLogin) return true;
    return name.trim().length > 1 && password.length >= 6 && password === confirm;
  }, [email, password, name, confirm, isLogin]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setLocalError(null);
    clearError();

    if (!email.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (!isLogin) {
      if (name.trim().length < 2) {
        setLocalError('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setLocalError('Use at least 6 characters for your password.');
        return;
      }
      if (password !== confirm) {
        setLocalError('Those passwords do not match.');
        return;
      }
    }
    if (isLogin) {
      await login(email, password, remember);
    } else {
      await register(name, email, password, remember);
    }
  }

  async function google() {
    if (busy) return;
    setLocalError(null);
    clearError();
    await loginWithGoogle(remember);
  }

  return (
    <div className="auth">
      <aside className="auth__aside">
        <a className="auth__brand" href="#/">
          <span className="sidebar__mark">◈</span>
          <Brand tone="light" />
        </a>
        <div className="auth__quote">
          <Eyebrow>A quiet workspace</Eyebrow>
          <h1>
            The small things,
            <br />
            handled before
            <br />
            you ask.
          </h1>
          <p>
            One account across mobile and web. Your automations, places and
            history move with you — evaluated on device, synced only when you
            choose.
          </p>
        </div>
        <ul className="auth__points">
          <li>
            <span>±8 m</span> geofence accuracy
          </li>
          <li>
            <span>0</span> trackers on this page
          </li>
          <li>
            <span>1</span> account, every device
          </li>
        </ul>
      </aside>

      <section className="auth__form-wrap">
        <Panel className="auth__card">
          <div className="auth__card-head">
            <Eyebrow>{isLogin ? 'Welcome back' : 'Create your account'}</Eyebrow>
            <h2>{isLogin ? 'Sign in to GeoBuzz' : 'Start free, stay private'}</h2>
            <p>
              {isLogin
                ? 'Use the same email and password as the mobile app.'
                : 'Two minutes to set up. No card, no ads, no location resale.'}
            </p>
          </div>

          <div className="auth__tabs" role="tablist">
            <button
              role="tab"
              aria-selected={isLogin}
              className={isLogin ? 'is-active' : ''}
              onClick={() => onModeChange('signin')}
            >
              Sign in
            </button>
            <button
              role="tab"
              aria-selected={!isLogin}
              className={!isLogin ? 'is-active' : ''}
              onClick={() => onModeChange('signup')}
            >
              Create account
            </button>
          </div>

          <form className="auth__form" onSubmit={submit} noValidate>
            {!isLogin ? (
              <Field
                label="Full name"
                autoComplete="name"
                placeholder="Jane Doe"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setLocalError(null);
                  clearError();
                }}
              />
            ) : null}

            <Field
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setLocalError(null);
                clearError();
              }}
            />

            <div className="field">
              <span className="field__label">Password</span>
              <div className="field__password">
                <input
                  className="field__input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  placeholder={isLogin ? 'Your password' : 'At least 6 characters'}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setLocalError(null);
                    clearError();
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((show) => !show)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {!isLogin ? (
              <Field
                label="Confirm password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Repeat your password"
                value={confirm}
                onChange={(event) => {
                  setConfirm(event.target.value);
                  setLocalError(null);
                  clearError();
                }}
              />
            ) : null}

            <div className="auth__row">
              <Checkbox checked={remember} onChange={setRemember}>
                Keep me signed in
              </Checkbox>
              {isLogin ? (
                <button
                  type="button"
                  className="link"
                  onClick={() => setHelpOpen(true)}
                >
                  Forgot password?
                </button>
              ) : null}
            </div>

            {message ? (
              <div className="form-error" role="alert">
                {message}
              </div>
            ) : null}

            <Button type="submit" loading={busy} disabled={!canSubmit}>
              {isLogin ? 'Sign in' : 'Create account'}
            </Button>

            {googleAuthEnabled ? (
              <>
                <div className="auth__divider">
                  <span>or</span>
                </div>
                <button
                  type="button"
                  className="google-btn"
                  onClick={google}
                  disabled={busy}
                >
                  <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden>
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
                  Continue with Google
                </button>
              </>
            ) : null}
          </form>

          <p className="auth__legal">
            By continuing you agree to use GeoBuzz lawfully and to keep location
            automations as conveniences, not safety systems.
          </p>
        </Panel>
      </section>

      <Modal
        open={helpOpen}
        title="Password recovery"
        onClose={() => setHelpOpen(false)}
        width={470}
        footer={
          <Button variant="ghost" onClick={() => setHelpOpen(false)}>
            Close
          </Button>
        }
      >
        <p className="modal__text">
          If you created this account with Google, use <strong>Continue with
          Google</strong> and you will be signed straight back in.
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
    </div>
  );
}
