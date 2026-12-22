import { useEffect, useState } from 'react';
import { ArrowIcon, BrandLogo } from '../components/BrandLogo';
import { HeroBackground } from '../components/HeroBackground';

// Mirrors the Flutter HeroOnboardingScreen: full-viewport starfield/Earth
// footage, the GeoBuzz wordmark top-left, Login / Get Started pills top-right,
// and the centred Playfair serif headline with a single white CTA.
export function Landing({
  onLogin,
  onStart,
}: {
  onLogin: () => void;
  onStart: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const login = () => {
    setMenuOpen(false);
    onLogin();
  };
  const start = () => {
    setMenuOpen(false);
    onStart();
  };

  return (
    <div className="hero-screen">
      <HeroBackground variant="hero" />

      <div className="hero-screen__safe">
        <header className="hero-nav">
          <a className="hero-nav__brand" href="#/" aria-label="GeoBuzz home">
            <BrandLogo size={26} showTagline className="hero-nav__logo" />
          </a>

          <div className="hero-nav__actions">
            <button
              type="button"
              className="pill-btn pill-btn--glass pill-btn--nav"
              onClick={login}
            >
              Login
              <ArrowIcon width={11.5} height={9.6} />
            </button>
            <button
              type="button"
              className="pill-btn pill-btn--glass pill-btn--nav"
              onClick={start}
            >
              Get Started
              <ArrowIcon width={11.5} height={9.6} />
            </button>
          </div>

          <button
            type="button"
            className="hero-nav__burger"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? '✕' : '☰'}
          </button>
        </header>

        <main className="hero-center">
          <div className="hero-center__inner">
            <h1 className="hero-title">
              <span className="hero-title__mask">
                <span className="hero-title__line hero-title__line--1">
                  Your Location.
                </span>
              </span>
              <span className="hero-title__mask">
                <span className="hero-title__line hero-title__line--2">
                  Your Automation.
                </span>
              </span>
            </h1>
            <p className="hero-sub">
              GeoBuzz automatically triggers the right action{' '}
              <br className="hero-sub__break" />
              when you arrive, leave, or enter a place.
            </p>
            <div className="hero-cta">
              <button
                type="button"
                className="pill-btn pill-btn--primary pill-btn--cta"
                onClick={start}
              >
                Get Started
                <ArrowIcon width={14} height={11} />
              </button>
            </div>
          </div>
        </main>
      </div>

      {menuOpen ? (
        <>
          <button
            type="button"
            className="hero-menu__backdrop"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          />
          <div className="hero-menu" role="menu">
            <button type="button" role="menuitem" onClick={login}>
              Login
            </button>
            <button
              type="button"
              role="menuitem"
              className="pill-btn pill-btn--primary pill-btn--menu"
              onClick={start}
            >
              Get Started
              <ArrowIcon width={13} height={11} />
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
