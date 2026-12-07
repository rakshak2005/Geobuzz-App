import { useMemo } from 'react';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import { TileMap } from '../components/TileMap';
import {
  ACTION_ICON,
  actionTone,
  Button,
  EmptyState,
  Eyebrow,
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

export function Overview({ onNew }: { onNew: () => void }) {
  const { user } = useAuth();
  const { rules, history, toggleRule } = useWorkspace();

  const activeRules = rules.filter((rule) => rule.isActive);
  const firstName = user?.name?.trim().split(/\s+/)[0] ?? 'there';
  const todayCount = history.filter((item) => isToday(item.timestamp)).length;

  const markers = useMemo(
    () =>
      activeRules.map((rule) => ({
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
      })),
    [activeRules],
  );

  const mapCenter = markers[0]
    ? { lat: markers[0].lat, lng: markers[0].lng }
    : { lat: 12.9716, lng: 77.5946 };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Eyebrow>
            {new Date().toLocaleDateString(undefined, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </Eyebrow>
          <h1 className="display">
            {greeting()}, {firstName}.
          </h1>
          <p>
            {activeRules.length === 0
              ? 'A quiet start. Add a place and let GeoBuzz handle the routine.'
              : `${activeRules.length} ${
                  activeRules.length === 1 ? 'automation is' : 'automations are'
                } standing by. Everything else can wait.`}
          </p>
        </div>
        <Button icon={<span aria-hidden>＋</span>} onClick={onNew}>
          New automation
        </Button>
      </header>

      <Panel dark className="engine">
        <div className="engine__copy">
          <div className="engine__label">
            <span className="pulse pulse--light" />
            Location engine
          </div>
          <h2>
            {activeRules.length === 0
              ? 'Listening, quietly.'
              : activeRules.length === 1
                ? 'One place is on your mind.'
                : `${activeRules.length} places are on your mind.`}
          </h2>
          <p>
            GeoBuzz watches the boundaries you set, on-device, and acts only when
            you cross one. No cloud polling, no noise.
          </p>
          <div className="engine__chips">
            <span>
              <b>{activeRules.length}</b> active
            </span>
            <span>On-device</span>
            <span>±8 m signal</span>
          </div>
        </div>
        <Radar count={activeRules.length} />
      </Panel>

      <div className="stat-grid">
        <Stat
          label="Active automations"
          value={String(activeRules.length).padStart(2, '0')}
          foot={activeRules.length === 0 ? 'Nothing running' : 'Running quietly'}
          tone="forest"
          glyph="⚡"
        />
        <Stat
          label="Saved places"
          value={String(rules.length).padStart(2, '0')}
          foot={`${rules.length === 1 ? '1 place' : `${rules.length} places`} configured`}
          tone="slate"
          glyph="◉"
        />
        <Stat
          label="Triggers today"
          value={String(todayCount).padStart(2, '0')}
          foot={todayCount === 0 ? 'No crossings yet' : 'Boundary crossings'}
          tone="terracotta"
          glyph="↝"
        />
        <Stat
          label="Signal"
          value="±8"
          suffix="m"
          foot="High accuracy GPS"
          tone="ochre"
          glyph="⌖"
        />
      </div>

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
            zoom={activeRules.length ? 13 : 11.5}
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

function Stat({
  label,
  value,
  foot,
  tone,
  glyph,
  suffix,
}: {
  label: string;
  value: string;
  foot: string;
  tone: 'forest' | 'slate' | 'terracotta' | 'ochre';
  glyph: string;
  suffix?: string;
}) {
  return (
    <Panel className="stat">
      <div className="stat__top">
        <span>{label}</span>
        <em className={`stat__glyph stat__glyph--${tone}`}>{glyph}</em>
      </div>
      <div className="stat__value">
        {value}
        {suffix ? <small>{suffix}</small> : null}
      </div>
      <div className="stat__foot">{foot}</div>
    </Panel>
  );
}

function Radar({ count }: { count: number }) {
  return (
    <div className="radar" aria-hidden>
      <span className="radar__ring" />
      <span className="radar__ring" />
      <span className="radar__ring" />
      <span className="radar__ring" />
      <span className="radar__sweep" />
      {Array.from({ length: Math.min(count, 6) }).map((_, index) => {
        const angle = (index / Math.max(count, 1)) * Math.PI * 2 + 0.5;
        const distance = 34 + (index % 3) * 12;
        return (
          <span
            key={index}
            className="radar__blip"
            style={{
              left: `${50 + Math.cos(angle) * distance}%`,
              top: `${50 + Math.sin(angle) * distance}%`,
            }}
          />
        );
      })}
      <span className="radar__core" />
    </div>
  );
}
