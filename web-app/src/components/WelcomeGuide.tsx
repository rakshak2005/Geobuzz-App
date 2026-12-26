import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BrandLogo } from './BrandLogo';
import { isDevLabEnabled } from '../lib/devMode';
import './welcome-guide.css';

interface GuideStep {
  kicker: string;
  title: string;
  body: string;
  points: string[];
  art: ReactNode;
}

function Pin({
  className = '',
  label,
}: {
  className?: string;
  label?: string;
}) {
  return (
    <span className={`wg-pin ${className}`.trim()}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 22s7-6.2 7-12.4A7 7 0 1 0 5 9.6C5 15.8 12 22 12 22Z"
          fill="currentColor"
        />
        <circle cx="12" cy="9.4" r="2.6" fill="#fff" />
      </svg>
      {label ? <em>{label}</em> : null}
    </span>
  );
}

function MapArt() {
  return (
    <div className="wg-art wg-art--map" aria-hidden="true">
      <div className="wg-grid" />
      <span className="wg-radar wg-radar--one" />
      <span className="wg-radar wg-radar--two" />
      <svg className="wg-route" viewBox="0 0 520 460" fill="none">
        <path
          d="M48 370 C138 350 110 252 220 238 S356 214 390 140 S446 86 482 66"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="4 11"
        />
      </svg>
      <Pin className="wg-pin--start" label="Home" />
      <Pin className="wg-pin--stop" label="Your stop" />
      <div className="wg-map-card">
        <span className="wg-map-card__dot" />
        <div>
          <strong>Arrival alarm</strong>
          <small>500 m to go</small>
        </div>
      </div>
      <span className="wg-me">
        <i />
      </span>
    </div>
  );
}

function JourneyArt() {
  return (
    <div className="wg-art wg-art--journey" aria-hidden="true">
      <div className="wg-grid" />
      <div className="wg-bell">
        <span className="wg-bell__ring wg-bell__ring--one" />
        <span className="wg-bell__ring wg-bell__ring--two" />
        <span className="wg-bell__ring wg-bell__ring--three" />
        <span className="wg-bell__icon">
          <svg viewBox="0 0 24 24" fill="none">
            <path
              d="M18 9.5a6 6 0 1 0-12 0c0 5-2 5.5-2 6.5h16c0-1-2-1.5-2-6.5Z"
              fill="currentColor"
            />
            <path
              d="M9.8 19a2.4 2.4 0 0 0 4.4 0"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </div>
      <div className="wg-stop-line">
        <span className="wg-stop-line__item">
          <i />
          Boarded
        </span>
        <span className="wg-stop-line__track">
          <b />
        </span>
        <span className="wg-stop-line__item wg-stop-line__item--end">
          <i />
          Your stop
        </span>
      </div>
      <div className="wg-float-card wg-float-card--journey">
        <strong>Almost there!</strong>
        <small>Ring in 3 stops · 2.4 km</small>
      </div>
    </div>
  );
}

function QuietArt() {
  return (
    <div className="wg-art wg-art--quiet" aria-hidden="true">
      <div className="wg-grid" />
      <div className="wg-phone">
        <span className="wg-phone__notch" />
        <span className="wg-phone__badge">SILENT</span>
        <span className="wg-phone__place">
          <Pin />
          Work · 120 m
        </span>
        <span className="wg-phone__pulse">
          <i />
          <i />
          <i />
        </span>
        <small>Sound restored on exit</small>
      </div>
      <div className="wg-sound-waves">
        {[18, 34, 52, 28, 44, 24, 36, 16].map((height, index) => (
          <span key={index} style={{ height }} />
        ))}
      </div>
      <div className="wg-float-card wg-float-card--quiet">
        <span className="wg-check">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="m3.2 8.4 3 3 6.6-6.8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        Quiet mode on
      </div>
    </div>
  );
}

function LiveArt() {
  return (
    <div className="wg-art wg-art--live" aria-hidden="true">
      <div className="wg-grid" />
      <span className="wg-radar wg-radar--one" />
      <span className="wg-radar wg-radar--two" />
      <span className="wg-live-dot">
        <i />
        LIVE
      </span>
      <div className="wg-event-card wg-event-card--one">
        <span className="wg-event-card__icon">A</span>
        <div>
          <strong>Arrived at Work</strong>
          <small>09:41 · Sound profile → Silent</small>
        </div>
      </div>
      <div className="wg-event-card wg-event-card--two">
        <span className="wg-event-card__icon wg-event-card__icon--green">B</span>
        <div>
          <strong>Left the cinema</strong>
          <small>22:18 · Sound restored</small>
        </div>
      </div>
      <div className="wg-event-card wg-event-card--three">
        <span className="wg-event-card__icon wg-event-card__icon--amber">C</span>
        <div>
          <strong>Arriving home</strong>
          <small>500 m away · Alarm set</small>
        </div>
      </div>
      <span className="wg-path-dots" />
    </div>
  );
}

function ReadyArt() {
  return (
    <div className="wg-art wg-art--ready" aria-hidden="true">
      <div className="wg-grid" />
      <div className="wg-ready-orbit wg-ready-orbit--one" />
      <div className="wg-ready-orbit wg-ready-orbit--two" />
      <div className="wg-ready-badge">
        <BrandLogo size={56} showText={false} tone="hero" />
        <strong>You're set!</strong>
        <small>Three steps to your first automation</small>
      </div>
      <div className="wg-ready-chip wg-ready-chip--one">
        <b>1</b> Pick a place
      </div>
      <div className="wg-ready-chip wg-ready-chip--two">
        <b>2</b> Choose a trigger
      </div>
      <div className="wg-ready-chip wg-ready-chip--three">
        <b>3</b> Pick an action
      </div>
    </div>
  );
}

export function WelcomeGuide({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const showLab = isDevLabEnabled();

  const steps: GuideStep[] = [
    {
      kicker: 'WELCOME TO GEOBUZZ',
      title: 'Your world, on autopilot.',
      body: 'GeoBuzz turns the places you visit every day into smart, automatic moments — so your phone knows what to do before you even think about it.',
      points: [
        'Pick a place on the map',
        'Choose when it should act',
        'Let GeoBuzz handle the rest',
      ],
      art: <MapArt />,
    },
    {
      kicker: '01 / JOURNEY ALARMS',
      title: 'Never miss your stop.',
      body: 'Set a bus, train, or destination alarm. GeoBuzz tracks your journey and rings as you approach — even when your screen is off.',
      points: [
        'Set how far ahead to alert',
        'Gentle, looping musical alarm',
        'Built for busy commutes and long rides',
      ],
      art: <JourneyArt />,
    },
    {
      kicker: '02 / QUIET PLACES',
      title: 'Walk in. Phone goes quiet.',
      body: 'At work, class, or the cinema, GeoBuzz switches your sound profile on arrival and brings it back when you leave.',
      points: [
        'Silent or vibrate on arrival',
        'Restores automatically on exit',
        'One-time rules for single visits',
      ],
      art: <QuietArt />,
    },
    {
      kicker: '03 / LIVE MAP & HISTORY',
      title: 'See every place at a glance.',
      body: 'Active geofences, your current location, and every automation event live together in one calm, real-time view.',
      points: [
        'Live map with geofence rings',
        'Trigger history grouped by day',
        'Pause, edit, or replay anytime',
      ],
      art: <LiveArt />,
    },
    {
      kicker: "YOU'RE ALL SET",
      title: 'Ready to make your first move?',
      body: 'Start with one place that matters. You can add more later, pause rules, or explore everything from the sidebar.',
      points: [
        'Create your first automation',
        'Explore the live map',
        'Check activity whenever you like',
      ],
      art: <ReadyArt />,
    },
  ];

  const total = steps.length;
  const step = steps[index];
  const isLast = index === total - 1;

  useEffect(() => {
    if (!open) return;
    setIndex(0);
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === 'ArrowRight') {
        setIndex((current) => Math.min(total - 1, current + 1));
        return;
      }
      if (event.key === 'ArrowLeft') {
        setIndex((current) => Math.max(0, current - 1));
        return;
      }
      if (event.key === 'Tab') {
        const focusable = Array.from(
          dialogRef.current?.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href]',
          ) ?? [],
        ).filter((element) => element.getClientRects().length > 0);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
    // The guide intentionally resets only when it is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="wg-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="wg-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wg-title"
        tabIndex={-1}
      >
        <div className="wg-visual" key={`art-${index}`}>
          {step.art}
          <div className="wg-visual__brand">
            <BrandLogo size={26} tone="hero" />
          </div>
        </div>

        <div className="wg-panel">
          <div className="wg-top">
            <div className="wg-progress" aria-hidden="true">
              <span style={{ width: `${((index + 1) / total) * 100}%` }} />
            </div>
            <span className="wg-count">
              {index + 1} <i>/ {total}</i>
            </span>
            <button
              type="button"
              className="wg-close"
              onClick={onClose}
              aria-label="Close guide"
            >
              ×
            </button>
          </div>

          <div className="wg-scroll" key={`step-${index}`}>
            <span className="wg-kicker">{step.kicker}</span>
            <h2 id="wg-title">{step.title}</h2>
            <p className="wg-body">{step.body}</p>
            <ul className="wg-points">
              {step.points.map((point) => (
                <li key={point}>
                  <span className="wg-check" aria-hidden="true">
                    <svg viewBox="0 0 16 16">
                      <path
                        d="m3.2 8.4 3 3 6.6-6.8"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  {point}
                </li>
              ))}
            </ul>

            {isLast ? (
              <div className="wg-quick">
                <a href="#/app/automations" onClick={onClose}>
                  <b>Create an automation</b>
                  <small>Place, trigger, action</small>
                  <span aria-hidden>→</span>
                </a>
                <a href="#/app/map" onClick={onClose}>
                  <b>Open the live map</b>
                  <small>See your places</small>
                  <span aria-hidden>→</span>
                </a>
                <a href="#/app/activity" onClick={onClose}>
                  <b>View activity</b>
                  <small>Your automation history</small>
                  <span aria-hidden>→</span>
                </a>
                {showLab ? (
                  <a href="#/app/lab" onClick={onClose}>
                    <b>Simulation Lab</b>
                    <small>Developer playground</small>
                    <span aria-hidden>→</span>
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="wg-foot">
            <div className="wg-dots" aria-hidden="true">
              {steps.map((item, dotIndex) => (
                <button
                  key={item.kicker}
                  type="button"
                  tabIndex={-1}
                  className={dotIndex === index ? 'is-active' : ''}
                  onClick={() => setIndex(dotIndex)}
                  aria-label={`Go to step ${dotIndex + 1}`}
                />
              ))}
            </div>
            <div className="wg-actions">
              {index > 0 ? (
                <button
                  type="button"
                  className="wg-btn wg-btn--ghost"
                  onClick={() => setIndex((current) => Math.max(0, current - 1))}
                >
                  Back
                </button>
              ) : (
                <button
                  type="button"
                  className="wg-btn wg-btn--ghost"
                  onClick={onClose}
                >
                  Skip
                </button>
              )}
              {isLast ? (
                <button
                  type="button"
                  className="wg-btn wg-btn--primary"
                  onClick={onClose}
                >
                  Start exploring <span aria-hidden>→</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="wg-btn wg-btn--primary"
                  onClick={() => setIndex((current) => current + 1)}
                >
                  Next <span aria-hidden>→</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
