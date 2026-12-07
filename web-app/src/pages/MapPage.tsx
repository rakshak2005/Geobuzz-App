import { useMemo, useState } from 'react';
import { useWorkspace } from '../lib/workspace';
import { TileMap, type MapMarker } from '../components/TileMap';
import {
  ACTION_ICON,
  actionTone,
  Button,
  EmptyState,
  Eyebrow,
  Panel,
} from '../components/ui';

export function MapPage({ onNew }: { onNew: () => void }) {
  const { rules, toggleRule } = useWorkspace();
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);

  const markers = useMemo<MapMarker[]>(() => {
    const places: MapMarker[] = rules
      .filter((rule) => rule.isActive)
      .map((rule) => ({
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
    if (me) {
      places.push({
        id: 'me',
        lat: me.lat,
        lng: me.lng,
        label: 'You',
        color: '#131A16',
      });
    }
    return places;
  }, [rules, me]);

  const center = me ??
    (markers[0]
      ? { lat: markers[0].lat, lng: markers[0].lng }
      : { lat: 12.9716, lng: 77.5946 });

  function locate() {
    if (!navigator.geolocation) {
      setNote('This browser does not expose a location API.');
      return;
    }
    setLocating(true);
    setNote(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setMe({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        setNote('Location permission was refused. The map still shows your saved places.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Eyebrow>Live geography</Eyebrow>
          <h1 className="display">The map.</h1>
          <p>
            Every place you care about, its boundary, and where you are right now.
          </p>
        </div>
        <div className="page-head__actions">
          <Button variant="outline" loading={locating} onClick={locate}>
            Locate me
          </Button>
          <Button icon={<span aria-hidden>＋</span>} onClick={onNew}>
            New automation
          </Button>
        </div>
      </header>

      {note ? (
        <div className="banner" role="status">
          {note}
        </div>
      ) : null}

      <div className="split split--3-9">
        <Panel className="map-side">
          <Eyebrow>Places on the map</Eyebrow>
          <h3>
            {rules.length} {rules.length === 1 ? 'place' : 'places'}
          </h3>
          {rules.length === 0 ? (
            <EmptyState
              icon="◎"
              title="No places pinned"
              body="Add a place to see its boundary on the map."
              action={
                <Button size="sm" variant="outline" onClick={onNew}>
                  Add a place
                </Button>
              }
            />
          ) : (
            <ul className="place-list place-list--compact">
              {rules.map((rule) => (
                <li key={rule.id}>
                  <span className={`rule-icon rule-icon--${actionTone(rule.action.type)}`}>
                    {ACTION_ICON[rule.action.type]}
                  </span>
                  <div>
                    <strong>{rule.location.name}</strong>
                    <small>
                      {rule.radius} m · {rule.trigger.type.replaceAll('_', ' ')}
                    </small>
                  </div>
                  <button
                    className={`switch switch--sm${rule.isActive ? ' is-on' : ''}`}
                    onClick={() => void toggleRule(rule)}
                    aria-pressed={rule.isActive}
                    aria-label={`Toggle ${rule.name}`}
                  >
                    <span />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel padded={false} className="map-full">
          <TileMap
            center={center}
            zoom={me ? 14.5 : 13}
            markers={markers}
            height={540}
          />
        </Panel>
      </div>

      <p className="footnote">
        Tiles © OpenStreetMap contributors, © CARTO. Geofences are evaluated by
        the mobile app; this map is a faithful preview of the same data.
      </p>
    </div>
  );
}
