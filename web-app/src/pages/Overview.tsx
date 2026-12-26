import { PRESETS, type Preset } from '../lib/presets';
import { useMemo } from 'react';
import { useAuth } from '../lib/auth';
import { formatAccuracy, useLiveLocation } from '../lib/location';
import { useWorkspace } from '../lib/workspace';
import { TileMap, type MapMarker } from '../components/TileMap';
import {
  ACTION_ICON,
  actionTone,
  Button,
  EmptyState,
  Panel,
  SectionHeading,
  StatusTag,
  formatRelative,
  isToday,
  ruleSentence,
} from '../components/ui';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function Overview({
  onNew,
  onPreset,
  onOpenGuide,
}: {
  onNew: () => void;
  onPreset: (preset: Preset) => void;
  onOpenGuide?: () => void;
}) {
  const { user } = useAuth();
  const { rules, history, toggleRule } = useWorkspace();
  const {
    position,
    error: locationError,
    start: startLocation,
  } = useLiveLocation();

  const activeRules = rules.filter((rule) => rule.isActive);
  const firstName = user?.name?.trim().split(/\s+/)[0] ?? 'there';
  const todayCount = history.filter((item) => isToday(item.timestamp)).length;

  const markers = useMemo<MapMarker[]>(() => {
    const places: MapMarker[] = activeRules.map((rule) => ({
      id: rule.id,
      lat: rule.location.latitude,
      lng: rule.location.longitude,
      label: rule.location.name,
      radius: rule.radius,
      color:
        rule.action.type === 'ALARM'
          ? '#AD5F39'
          : rule.action.type === 'SOUND_PROFILE'
            ? '#14563F'
            : rule.action.type === 'WIFI'
              ? '#47586A'
              : '#B98A2E',
    }));
    if (position) {
      places.push({
        id: 'me',
        lat: position.lat,
        lng: position.lng,
        label: position.accuracy > 1000 ? 'You (approximate)' : 'You',
        radius: Math.max(position.accuracy, 25),
        color: '#131A16',
        kind: 'me',
      });
    }
    return places;
  }, [activeRules, position]);

  const mapCenter = position
    ? { lat: position.lat, lng: position.lng }
    : markers[0]
      ? { lat: markers[0].lat, lng: markers[0].lng }
      : { lat: 12.9716, lng: 77.5946 };

  return (
    <div className="page feature-home">
      <header className="home-intro">
        <div><span className="home-kicker">YOUR DAY, IN MOTION</span>
          <h1>{greeting()}, {firstName}.</h1>
          <p>Get there with less to think about.</p>
        </div>
        <div className="home-intro__actions">
          {onOpenGuide ? (
            <button
              type="button"
              className="guide-pill"
              onClick={onOpenGuide}
              data-testid="open-welcome-guide"
            >
              <span aria-hidden>?</span> Quick guide
            </button>
          ) : null}
          <a className="home-manage" href="#/app/automations">Manage automations <span aria-hidden>→</span></a>
        </div>
      </header>

      <section className="feature-grid" aria-label="Main features">
        <article className="feature-card feature-card--journey">
          <div className="feature-card__top"><span className="feature-category">01 / JOURNEY ALARM</span><span className="feature-badge">Bus &amp; train</span></div>
          <div className="journey-art" aria-hidden="true">
            <svg viewBox="0 0 500 140"><path d="M-20 112 C75 112 80 30 180 30 S295 112 350 80 S430 25 520 25" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="5 7"/><circle cx="180" cy="30" r="7" fill="currentColor"/><circle cx="350" cy="80" r="16" fill="none" stroke="currentColor"/><circle cx="350" cy="80" r="6" fill="currentColor"/></svg>
            <span className="journey-art__start">On your way</span><span className="journey-art__end">Your stop</span>
          </div>
          <h2>Your stop.<br/>Right on cue.</h2>
          <p>Pick your destination and get an alarm as you approach. Settle into the journey.</p>
          <div className="feature-actions">
            <button onClick={() => onPreset(PRESETS[0])}>Set a bus alarm <span aria-hidden>?</span></button>
            <button onClick={() => onPreset(PRESETS[1])}>Set a train alarm <span aria-hidden>?</span></button>
          </div>
          <small>Choose your stop on the map. Set how far ahead to be alerted.</small>
        </article>
        <article className="feature-card feature-card--quiet">
          <div className="feature-card__top"><span className="feature-category">02 / SOUND CONTROL</span><span className="feature-symbol" aria-hidden>?</span></div>
          <div className="sound-art" aria-hidden="true">{[18,35,55,28,68,42,22,50,32,16,40,24].map((height, i) => <i key={i} style={{height}} />)}</div>
          <h2>Quiet when<br/>it matters.</h2>
          <p>Silence your phone at work, class or the cinema. Bring the sound back when you leave.</p>
          <div className="feature-actions"><button onClick={() => onPreset(PRESETS[2])}>Set a quiet place <span aria-hidden>?</span></button></div>
          <small>Automatic sound control on your Android phone.</small>
        </article>
        <article className="feature-card feature-card--message">
          <div className="feature-card__top"><span className="feature-category">03 / ARRIVAL MESSAGES</span><span className="feature-symbol" aria-hidden>?</span></div>
          <div className="message-art" aria-hidden="true"><span>I'm almost there.</span><span>I've arrived. See you soon!</span></div>
          <h2>Keep your<br/>people in the loop.</h2>
          <p>Send an SMS when you arrive or get close. You choose the person, place and words.</p>
          <div className="feature-actions"><button onClick={() => onPreset(PRESETS[3])}>On arrival <span aria-hidden>?</span></button><button onClick={() => onPreset(PRESETS[4])}>Before arrival <span aria-hidden>?</span></button></div>
          <small>Sent from your Android SIM. SMS permission required.</small>
        </article>
      </section>

      <section className="custom-action">
        <div><span className="home-kicker">MAKE IT YOURS</span><h2>Another place. Another possibility.</h2><p>Build your own location-based action with a place, a trigger and what happens next.</p></div>
        <Button onClick={onNew}>Create custom automation <span aria-hidden>+</span></Button>
      </section>

      <div className="home-summary" aria-label="Workspace summary">
        <span><b>{activeRules.length}</b> enabled automations</span><span><b>{rules.length}</b> saved rules</span><span><b>{todayCount}</b> events today</span>
        <span>{position ? 'Location accuracy ?' + formatAccuracy(position.accuracy) : 'Location not available'}</span>
      </div>
      {locationError ? <details className="location-notice"><summary>Location needs attention ? you can still choose a place on the map</summary><p>{locationError}</p><Button size="sm" variant="ghost" onClick={startLocation}>Retry location</Button></details> : null}
      <div className="split split--7-5">
        <Panel className="map-panel" padded={false}>
          <div className="panel-head">
            <SectionHeading label="Live map" title="Your places, at a glance" />
            <a className="link" href="#/app/map">
              Open map
            </a>
          </div>
          <TileMap
            center={mapCenter}
            zoom={position ? 14 : activeRules.length ? 13 : 11.5}
            markers={markers}
            height={350}
          />
        </Panel>

        <Panel>
          <div className="panel-head">
            <SectionHeading
              label="Up next"
              title={
                activeRules.length === 0
                  ? 'Nothing scheduled'
                  : `${activeRules.length} ${
                      activeRules.length === 1 ? 'automation' : 'automations'
                    } ready`
              }
            />
            <a className="link" href="#/app/automations">
              View all
            </a>
          </div>
          {activeRules.length === 0 ? (
            <EmptyState
              icon="⏻"
              title="No automations are active"
              body="Create one to let your places do the remembering."
              action={
                <Button size="sm" variant="outline" onClick={onNew}>
                  Create automation
                </Button>
              }
            />
          ) : (
            <ul className="mini-list">
              {activeRules.slice(0, 3).map((rule) => (
                <li key={rule.id}>
                  <span className={`rule-icon rule-icon--${actionTone(rule.action.type)}`}>
                    {ACTION_ICON[rule.action.type]}
                  </span>
                  <div>
                    <strong>{rule.name}</strong>
                    <small>{ruleSentence(rule)}</small>
                  </div>
                  <StatusTag>Active</StatusTag>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="split split--7-5">
        <Panel>
          <div className="panel-head">
            <SectionHeading
              label="Saved places"
              title={rules.length === 0 ? 'No places yet' : 'The places that matter'}
            />
            <a className="link" href="#/app/automations">
              View all
            </a>
          </div>
          {rules.length === 0 ? (
            <EmptyState
              icon="＋"
              title="Your first place is waiting"
              body="Pin a location and choose what should happen when you arrive or leave."
              action={
                <Button size="sm" variant="outline" onClick={onNew}>
                  Add a place
                </Button>
              }
            />
          ) : (
            <ul className="place-list">
              {rules.slice(0, 5).map((rule) => (
                <li key={rule.id}>
                  <span className={`rule-icon rule-icon--${actionTone(rule.action.type)}`}>
                    {ACTION_ICON[rule.action.type]}
                  </span>
                  <div>
                    <strong className={rule.isActive ? '' : 'is-muted'}>
                      {rule.location.name}
                    </strong>
                    <small>
                      {rule.radius} m · {rule.trigger.type.replaceAll('_', ' ')}
                    </small>
                  </div>
                  <button
                    className={`switch${rule.isActive ? ' is-on' : ''}`}
                    onClick={() => void toggleRule(rule)}
                    aria-label={`Toggle ${rule.name}`}
                    aria-pressed={rule.isActive}
                  >
                    <span />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <div className="panel-head">
            <SectionHeading label="Recent activity" title="A quiet timeline" />
            <a className="link" href="#/app/activity">
              View all
            </a>
          </div>
          {history.length === 0 ? (
            <EmptyState
              icon="≡"
              title="Nothing has happened yet"
              body="When you cross a boundary, the story will appear here."
            />
          ) : (
            <ul className="timeline">
              {history.slice(0, 4).map((item, index, list) => (
                <li key={item.id}>
                  <span
                    className={`timeline__dot ${
                      item.status === 'SUCCESS' ? 'is-ok' : 'is-warn'
                    }`}
                  />
                  {index < list.length - 1 ? <span className="timeline__rule" /> : null}
                  <div>
                    <div className="timeline__top">
                      <strong>{item.rule_name}</strong>
                      <em>{formatRelative(item.timestamp)}</em>
                    </div>
                    <small>
                      {item.location_name} · {item.message || item.status}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <p className="footnote">
        GeoBuzz evaluates geofences on your device · your precise location never
        leaves the app
      </p>
    </div>
  );
}
