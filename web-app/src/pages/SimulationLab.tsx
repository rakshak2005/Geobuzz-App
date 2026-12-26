import { useEffect, useMemo, useRef, useState } from 'react';
import { playAlarm, stopAlarm } from '../lib/alarm';
import {
  getSimulatedSoundProfile,
  resetSoundProfileSimulation,
} from '../lib/automationActions';
import {
  LAB_CENTER,
  SCENARIOS,
  createScenarioRule,
  runAllScenarios,
  runScenario,
  type ScenarioResult,
} from '../lib/automationScenarios';
import {
  clearDebugEvents,
  emitDebugEvent,
  getDebugEvents,
  subscribeDebugEvents,
  type DebugEvent,
  type DebugEventKind,
  type ExecutionOutcome,
} from '../lib/debugEvents';
import {
  distanceMeters,
  formatDistance,
  isValidCoordinate,
  pointAlongRoute,
  routeLength,
  type FencePoint,
} from '../lib/geofenceEngine';
import { formatAccuracy, useLiveLocation } from '../lib/location';
import { SimulationSandbox } from '../lib/simulationSandbox';
import {
  ACTION_LABEL,
  TRIGGER_LABEL,
  type ActionType,
  type Rule,
} from '../lib/types';
import { useWorkspace } from '../lib/workspace';
import { PlaceSearch } from '../components/PlaceSearch';
import { TileMap, type MapMarker } from '../components/TileMap';
import { Button, Eyebrow, Field, Panel, StatusTag } from '../components/ui';
import './simulation-lab.css';

type MoveMode = 'stationary' | 'walking' | 'cycling' | 'driving';

const MOVE_MODES: Array<{ id: MoveMode; label: string; speed: number }> = [
  { id: 'stationary', label: 'Stationary', speed: 0 },
  { id: 'walking', label: 'Walking', speed: 1.4 },
  { id: 'cycling', label: 'Cycling', speed: 5.5 },
  { id: 'driving', label: 'Driving', speed: 13.9 },
];

const MODE_BY_ID: Record<MoveMode, { label: string; speed: number }> = {
  stationary: { label: 'Stationary', speed: 0 },
  walking: { label: 'Walking', speed: 1.4 },
  cycling: { label: 'Cycling', speed: 5.5 },
  driving: { label: 'Driving', speed: 13.9 },
};

const ACTION_ORDER: ActionType[] = [
  'ALARM',
  'SOUND_PROFILE',
  'WIFI',
  'BLUETOOTH',
  'REMINDER',
];

const ACTION_COLORS: Record<ActionType, string> = {
  ALARM: '#ad5f39',
  SOUND_PROFILE: '#14563f',
  WIFI: '#47586a',
  BLUETOOTH: '#b98a2e',
  REMINDER: '#8a5a24',
};

const KIND_FILTERS: Array<'ALL' | DebugEventKind> = [
  'ALL',
  'LOCATION',
  'STATE',
  'TRIGGER',
  'ACTION',
  'COOLDOWN',
  'SCENARIO',
  'ERROR',
];

const OUTCOME_LABEL: Record<ExecutionOutcome, string> = {
  EXECUTED: 'Executed',
  SIMULATED: 'Simulated',
  UNSUPPORTED: 'Unsupported',
  FAILED: 'Failed',
  BLOCKED: 'Blocked',
  INFO: 'Info',
};

interface ActionCheckResult {
  id: string;
  actionType: ActionType;
  triggerEvent: string;
  outcome: ExecutionOutcome;
  message: string;
  at: number;
}

function outcomeTone(
  outcome: ExecutionOutcome,
): 'forest' | 'muted' | 'danger' | 'ochre' {
  if (outcome === 'EXECUTED') return 'forest';
  if (outcome === 'SIMULATED') return 'ochre';
  if (outcome === 'FAILED' || outcome === 'BLOCKED') return 'danger';
  return 'muted';
}

function formatClock(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  const time = date.toLocaleTimeString(undefined, {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${time}.${String(date.getMilliseconds()).padStart(3, '0')}`;
}

/** Advance a coordinate by `meters` along a compass bearing (clockwise from north). */
function moveByBearing(from: FencePoint, meters: number, bearing: number): FencePoint {
  const radians = (bearing * Math.PI) / 180;
  const north = Math.cos(radians) * meters;
  const east = Math.sin(radians) * meters;
  const lat = from.lat + north / 111320;
  const lng =
    from.lng +
    east / (111320 * Math.cos((Math.max(-85, Math.min(85, from.lat)) * Math.PI) / 180));
  return {
    lat: Math.max(-85.05112878, Math.min(85.05112878, lat)),
    lng: ((((lng + 180) % 360) + 360) % 360) - 180,
  };
}

function ruleColor(rule: Rule): string {
  if (!rule.isActive) return '#98a29b';
  return ACTION_COLORS[rule.action.type] ?? '#14563f';
}

export function SimulationLab() {
  const { rules } = useWorkspace();
  const {
    position,
    realPosition,
    isMock,
    status,
    realStatus,
    error,
    realError,
    start,
    setMockPosition,
    clearMockPosition,
  } = useLiveLocation();

  // ---- Mock GPS / manual controls ----------------------------------------
  const [latInput, setLatInput] = useState(LAB_CENTER.lat.toFixed(6));
  const [lngInput, setLngInput] = useState(LAB_CENTER.lng.toFixed(6));
  const [accuracyInput, setAccuracyInput] = useState('8');
  const [manualError, setManualError] = useState('');
  const [recenterKey, setRecenterKey] = useState(0);

  // ---- Movement & route ---------------------------------------------------
  const [mode, setMode] = useState<MoveMode>('stationary');
  const [multiplier, setMultiplier] = useState(1);
  const [heading, setHeading] = useState(0);
  const [drawMode, setDrawMode] = useState(false);
  const [route, setRoute] = useState<FencePoint[]>([]);
  const [playing, setPlaying] = useState(false);
  const [playProgress, setPlayProgress] = useState(0);

  const positionRef = useRef(position);
  positionRef.current = position;
  const headingRef = useRef(heading);
  headingRef.current = heading;
  const multiplierRef = useRef(multiplier);
  multiplierRef.current = multiplier;
  const routeRef = useRef(route);
  routeRef.current = route;
  const progressRef = useRef(playProgress);
  progressRef.current = playProgress;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  // ---- Debugger -----------------------------------------------------------
  const [events, setEvents] = useState<DebugEvent[]>(() => getDebugEvents());
  const [kindFilter, setKindFilter] = useState<'ALL' | DebugEventKind>('ALL');

  // ---- Scenarios & action checks -----------------------------------------
  const [scenarioResults, setScenarioResults] = useState<Record<number, ScenarioResult>>({});
  const [runningScenario, setRunningScenario] = useState<number | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [actionChecks, setActionChecks] = useState<ActionCheckResult[]>([]);
  const [actionCheckRunning, setActionCheckRunning] = useState<ActionType | null>(null);
  const [soundProfile, setSoundProfile] = useState(() => getSimulatedSoundProfile());
  const [alarmName, setAlarmName] = useState('');
  const [alarmError, setAlarmError] = useState('');
  const [alarmSeconds, setAlarmSeconds] = useState('6');

  // Keep the manual coordinate inputs in sync with live/mock fixes unless the
  // developer is currently typing in one of them.
  useEffect(() => {
    if (!position) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.dataset.labCoord === 'true') return;
    setLatInput(position.lat.toFixed(6));
    setLngInput(position.lng.toFixed(6));
    setAccuracyInput(String(Math.round(position.accuracy)));
  }, [position]);

  // Debugger state stream ---------------------------------------------------
  useEffect(() => subscribeDebugEvents(setEvents), []);

  // Mirror simulated sound-profile actions fired by live automation into the
  // action panel so its readout never lags behind the debugger.
  useEffect(() => {
    const latest = events[events.length - 1];
    if (latest?.kind === 'ACTION' && latest.actionType === 'SOUND_PROFILE') {
      setSoundProfile(getSimulatedSoundProfile());
    }
  }, [events]);

  // Alarm audio state -------------------------------------------------------
  useEffect(() => {
    const started = (event: Event) =>
      setAlarmName((event as CustomEvent<string>).detail || 'Alarm');
    const stopped = () => setAlarmName('');
    window.addEventListener('geobuzz-alarm-started', started);
    window.addEventListener('geobuzz-alarm-stopped', stopped);
    return () => {
      window.removeEventListener('geobuzz-alarm-started', started);
      window.removeEventListener('geobuzz-alarm-stopped', stopped);
    };
  }, []);

  // Emit a LOCATION debug record for every fix that reaches the Lab. Real and
  // mock fixes both arrive through `useLiveLocation().position`.
  const rulesRef = useRef(rules);
  rulesRef.current = rules;
  useEffect(() => {
    if (!position) return;
    if (!isValidCoordinate(position.lat, position.lng)) return;
    const distances = rulesRef.current.map((rule) => {
      const distance = distanceMeters(
        position.lat,
        position.lng,
        rule.location.latitude,
        rule.location.longitude,
      );
      return {
        ruleId: rule.id,
        name: rule.name,
        distance: Math.round(distance),
        inside: distance <= rule.radius,
        active: rule.isActive,
      };
    });
    const nearest = distances
      .slice()
      .sort((a, b) => a.distance - b.distance)[0];
    const sourceLabel = isMock ? 'Simulated' : 'Real';
    const message = `${sourceLabel} GPS fix at ${position.lat.toFixed(6)}, ${position.lng.toFixed(6)} ±${formatAccuracy(
      position.accuracy,
    )}${
      nearest
        ? ` · nearest geofence: ${nearest.name} ${formatDistance(nearest.distance)} (${
            nearest.inside ? 'inside' : 'outside'
          })`
        : ' · no saved geofences'
    }`;
    emitDebugEvent({
      kind: 'LOCATION',
      outcome: 'INFO',
      message,
      latitude: position.lat,
      longitude: position.lng,
      accuracy: position.accuracy,
      distance: nearest?.distance,
      details: {
        source: isMock ? 'mock' : 'real',
        mode: modeRef.current,
        heading: isMock ? headingRef.current : undefined,
        rules: distances,
      },
    });
  }, [position, isMock]);

  // Free movement in the current bearing while mock GPS is active.
  useEffect(() => {
    if (!isMock || playing || mode === 'stationary') return;
    const speed = MODE_BY_ID[mode].speed * multiplierRef.current;
    if (speed <= 0) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.4, (now - last) / 1000);
      last = now;
      const current = positionRef.current;
      if (!current) return;
      const next = moveByBearing(current, speed * dt, headingRef.current);
      setMockPosition(next.lat, next.lng, current.accuracy);
    }, 80);
    return () => window.clearInterval(timer);
  }, [isMock, playing, mode, setMockPosition]);

  // Route playback along the drawn polyline.
  useEffect(() => {
    if (!isMock || !playing || route.length < 2) return;
    const base = MODE_BY_ID[mode].speed;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.4, (now - last) / 1000);
      last = now;
      const activeRoute = routeRef.current;
      const total = routeLength(activeRoute);
      if (total <= 0 || activeRoute.length < 2) {
        setPlaying(false);
        return;
      }
      const next = Math.min(
        total,
        progressRef.current +
          base * multiplierRef.current * dt,
      );
      const { point, heading: routeHeading } = pointAlongRoute(activeRoute, next);
      progressRef.current = next;
      setPlayProgress(next);
      const roundedBearing = Math.round(routeHeading) % 360;
      headingRef.current = roundedBearing;
      setHeading(roundedBearing);
      const accuracy = positionRef.current?.accuracy ?? 8;
      setMockPosition(point.lat, point.lng, accuracy);
      if (next >= total) setPlaying(false);
    }, 60);
    return () => window.clearInterval(timer);
    // `multiplier` / `route` are read through refs; `route.length` and `mode`
    // restart playback only when the route or mode changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMock, playing, route.length, mode, setMockPosition]);

  // ---- Actions ------------------------------------------------------------
  function enableMock() {
    setPlaying(false);
    if (position) {
      setMockPosition(position.lat, position.lng, isMock ? position.accuracy : 8);
    } else {
      setMockPosition(LAB_CENTER.lat, LAB_CENTER.lng, 8);
    }
  }

  function resetToReal() {
    setPlaying(false);
    setDrawMode(false);
    progressRef.current = 0;
    setPlayProgress(0);
    clearMockPosition();
  }

  function applyManual() {
    const lat = Number(latInput);
    const lng = Number(lngInput);
    const accuracy = Number(accuracyInput === '' ? '8' : accuracyInput);
    if (!isValidCoordinate(lat, lng)) {
      setManualError(
        'Enter a latitude between -90 and 90 and a longitude between -180 and 180.',
      );
      return;
    }
    if (!Number.isFinite(accuracy) || accuracy <= 0 || accuracy > 200000) {
      setManualError('Accuracy must be between 1 and 200,000 metres.');
      return;
    }
    setManualError('');
    setPlaying(false);
    setMockPosition(lat, lng, accuracy);
  }

  function selectPlace(place: { lat: number; lng: number }) {
    setPlaying(false);
    setMockPosition(place.lat, place.lng, 8);
  }

  function handleMapSelect(point: FencePoint) {
    if (drawMode) {
      setPlaying(false);
      progressRef.current = 0;
      setPlayProgress(0);
      setRoute((current) => [...current, point]);
      return;
    }
    setPlaying(false);
    setMockPosition(point.lat, point.lng, isMock ? position?.accuracy ?? 8 : 8);
  }

  function handleMarkerDrag(id: string, point: FencePoint) {
    if (id !== 'lab-me') return;
    setPlaying(false);
    setMockPosition(
      point.lat,
      point.lng,
      isMock && position ? position.accuracy : 8,
    );
  }

  function undoStop() {
    setPlaying(false);
    progressRef.current = 0;
    setPlayProgress(0);
    setRoute((current) => current.slice(0, -1));
  }

  function clearRoute() {
    setPlaying(false);
    progressRef.current = 0;
    setPlayProgress(0);
    setRoute([]);
  }

  function togglePlayback() {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (route.length < 2) return;
    const total = routeLength(route);
    if (progressRef.current <= 0 || progressRef.current >= total) {
      progressRef.current = 0;
      setPlayProgress(0);
      const startPoint = route[0];
      const initialBearing = Math.round(pointAlongRoute(route, 0).heading) % 360;
      headingRef.current = initialBearing;
      setHeading(initialBearing);
      setMockPosition(startPoint.lat, startPoint.lng, 8);
    } else if (!isMock) {
      setMockPosition(LAB_CENTER.lat, LAB_CENTER.lng, 8);
    }
    setDrawMode(false);
    setPlaying(true);
  }

  async function runOneScenario(id: number) {
    const definition = SCENARIOS.find((item) => item.id === id);
    if (!definition || runningAll) return;
    setRunningScenario(id);
    try {
      const result = await runScenario(definition);
      setScenarioResults((current) => ({ ...current, [result.id]: result }));
    } finally {
      setSoundProfile(getSimulatedSoundProfile());
      setRunningScenario(null);
    }
  }

  async function runEveryScenario() {
    if (runningAll) return;
    setRunningAll(true);
    setRunningScenario(null);
    setScenarioResults({});
    try {
      await runAllScenarios((result) => {
        setScenarioResults((current) => ({ ...current, [result.id]: result }));
      });
    } finally {
      setSoundProfile(getSimulatedSoundProfile());
      setRunningAll(false);
    }
  }

  async function runActionCheck(actionType: ActionType) {
    if (actionCheckRunning) return;
    setActionCheckRunning(actionType);
    const base = Date.now();
    try {
      const rule = createScenarioRule(`lab-action-${actionType.toLowerCase()}`, {
        name: `Lab check · ${ACTION_LABEL[actionType]}`,
        action: actionType,
        duration: 5,
        soundMode: actionType === 'SOUND_PROFILE' ? 'SILENT' : undefined,
        exitMode: actionType === 'SOUND_PROFILE' ? 'RESTORE' : undefined,
        reminderTitle: 'GeoBuzz lab reminder',
        reminderMessage: `Test reminder from the Simulation Lab at ${formatClock(base)}.`,
      });
      const sandbox = new SimulationSandbox([rule]);
      const outside: FencePoint = {
        lat: LAB_CENTER.lat + 0.004,
        lng: LAB_CENTER.lng,
      };
      await Promise.all(
        sandbox.evaluate(outside, { now: base - 3000, emitDebug: false }).fired,
      );
      const { fired } = sandbox.evaluate(LAB_CENTER, {
        now: base,
        label: `Action check ${actionType}`,
      });
      const records = await Promise.all(fired);
      const record = records[0];
      setActionChecks((current) =>
        [
          {
            id: `check-${base}-${actionType}`,
            actionType,
            triggerEvent: record?.triggerEvent ?? rule.trigger.type,
            outcome: record?.result.outcome ?? 'FAILED',
            message:
              record?.result.message ??
              'The action did not fire in the isolated sandbox.',
            at: base,
          },
          ...current,
        ].slice(0, 15),
      );
    } catch (caught) {
      setActionChecks((current) =>
        [
          {
            id: `check-${base}-${actionType}`,
            actionType,
            triggerEvent: 'ENTER',
            outcome: 'FAILED' as const,
            message: caught instanceof Error ? caught.message : String(caught),
            at: base,
          },
          ...current,
        ].slice(0, 15),
      );
    } finally {
      setSoundProfile(getSimulatedSoundProfile());
      setActionCheckRunning(null);
    }
  }

  function playRealAlarm() {
    setAlarmError('');
    const seconds = Math.max(1, Math.min(60, Math.round(Number(alarmSeconds) || 6)));
    setAlarmSeconds(String(seconds));
    void playAlarm(seconds, 'Simulation Lab alarm').catch((caught) => {
      setAlarmError(
        caught instanceof Error ? caught.message : 'Alarm audio failed.',
      );
    });
  }

  function resetSimulatedSound() {
    resetSoundProfileSimulation();
    setSoundProfile(getSimulatedSoundProfile());
  }

  // ---- Derived map / panel data ------------------------------------------
  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = rules.map((rule) => ({
      id: rule.id,
      lat: rule.location.latitude,
      lng: rule.location.longitude,
      label: `${rule.location.name}${rule.isActive ? '' : ' (paused)'}`,
      radius: rule.radius,
      color: ruleColor(rule),
    }));
    route.forEach((point, index) => {
      list.push({
        id: `route-stop-${index}`,
        lat: point.lat,
        lng: point.lng,
        label: `Stop ${index + 1}`,
        color: '#315cf4',
        kind: 'event',
      });
    });
    if (position) {
      const approximate = !isMock && position.accuracy > 1000;
      list.push({
        id: 'lab-me',
        lat: position.lat,
        lng: position.lng,
        label: isMock ? 'Simulated GPS' : approximate ? 'Real GPS (approximate)' : 'Real GPS',
        radius:
          position.accuracy > 5 && position.accuracy <= 5000
            ? position.accuracy
            : undefined,
        color: isMock ? '#315cf4' : '#131a16',
        kind: 'me',
        draggable: true,
        heading: isMock ? heading : undefined,
      });
    }
    const triggerMarkers = events
      .filter(
        (event) =>
          event.kind === 'TRIGGER' &&
          typeof event.latitude === 'number' &&
          typeof event.longitude === 'number',
      )
      .slice(-8);
    for (const event of triggerMarkers) {
      const actionType = event.actionType as ActionType | undefined;
      list.push({
        id: `trigger-${event.id}`,
        lat: event.latitude as number,
        lng: event.longitude as number,
        label: event.triggerEvent ?? 'TRIGGER',
        color:
          actionType && actionType in ACTION_COLORS
            ? ACTION_COLORS[actionType]
            : '#ad5f39',
        kind: 'event',
      });
    }
    return list;
  }, [rules, position, isMock, heading, route, events]);

  const mapCenter = position ?? route[0] ?? LAB_CENTER;
  const activeRouteLength = routeLength(route);
  const progressRatio =
    activeRouteLength > 0
      ? Math.max(0, Math.min(1, playProgress / activeRouteLength))
      : 0;
  const effectiveSpeed =
    (MODE_BY_ID[mode].speed || (playing ? MODE_BY_ID.walking.speed : 0)) *
    multiplier;

  const liveRules = useMemo(() => {
    const lastTriggerByRule = new Map<string, DebugEvent>();
    for (const event of events) {
      if (event.kind === 'TRIGGER' && event.ruleId) {
        lastTriggerByRule.set(event.ruleId, event);
      }
    }
    return rules.map((rule) => {
      const distance = position
        ? distanceMeters(
            position.lat,
            position.lng,
            rule.location.latitude,
            rule.location.longitude,
          )
        : null;
      const nearThreshold =
        rule.trigger.nearThresholdMeters ?? rule.radius * 1.5;
      return {
        rule,
        distance,
        inside: distance !== null && distance <= rule.radius,
        near: distance !== null && distance <= nearThreshold,
        lastTrigger: lastTriggerByRule.get(rule.id),
      };
    });
  }, [rules, position, events]);

  const visibleEvents = useMemo(() => {
    const filtered =
      kindFilter === 'ALL'
        ? events
        : events.filter((event) => event.kind === kindFilter);
    return filtered.slice(-150).reverse();
  }, [events, kindFilter]);

  const outcomeCounts = useMemo(() => {
    const counts = { executed: 0, simulated: 0, unsupported: 0, failed: 0 };
    for (const event of events) {
      if (event.outcome === 'EXECUTED') counts.executed += 1;
      else if (event.outcome === 'SIMULATED') counts.simulated += 1;
      else if (event.outcome === 'UNSUPPORTED') counts.unsupported += 1;
      else if (event.outcome === 'FAILED' || event.outcome === 'BLOCKED') {
        counts.failed += 1;
      }
    }
    return counts;
  }, [events]);

  const scenarioSummary = useMemo(() => {
    const results = Object.values(scenarioResults);
    return {
      run: results.length,
      passed: results.filter((item) => item.status === 'passed').length,
      failed: results.filter((item) => item.status === 'failed').length,
    };
  }, [scenarioResults]);

  const sourceState = isMock ? 'mock' : position ? 'real' : 'none';
  const sourceDescription = isMock
    ? 'Simulated GPS'
    : position
      ? 'Real GPS'
      : 'No location fix';

  return (
    <div className="page lab" data-testid="simulation-lab">
      <header className="page-head">
        <div>
          <Eyebrow>Developer tools</Eyebrow>
          <h1 className="display">Live Simulation Lab</h1>
          <p>
            Drive GeoBuzz with mock GPS, drawn routes and one-click scenarios.
            Every fix flows through the same location provider and automation
            engine that real device updates use.
          </p>
        </div>
        <div className="page-head__actions">
          <Button
            variant="outline"
            onClick={() => setRecenterKey((key) => key + 1)}
          >
            Recenter map
          </Button>
          {isMock ? (
            <Button variant="outline" onClick={resetToReal}>
              Reset to real GPS
            </Button>
          ) : (
            <Button onClick={enableMock}>Enable mock GPS</Button>
          )}
        </div>
      </header>

      <div
        className={`lab-source lab-source--${sourceState}`}
        data-testid="lab-source"
        data-source={sourceState}
        data-mock={isMock ? 'true' : 'false'}
        role="status"
        aria-live="polite"
      >
        <div className="lab-source__badge">
          <span className="lab-source__dot" aria-hidden />
          {sourceDescription}
        </div>
        <div className="lab-source__body">
          {position ? (
            <>
              <strong data-testid="lab-position">
                {position.lat.toFixed(6)}, {position.lng.toFixed(6)}
              </strong>
              <span>
                ± {formatAccuracy(position.accuracy)} accuracy ·{' '}
                {isMock
                  ? 'mock coordinates are used by maps and automation'
                  : 'live device location is used by maps and automation'}
              </span>
            </>
          ) : (
            <span>
              No position yet. {error || realError || 'Waiting for the browser location watcher.'}{' '}
              You can enable mock GPS to start without waiting.
            </span>
          )}
        </div>
        <div className="lab-source__side">
          {isMock ? (
            <span>
              Real GPS watcher: {realStatus}
              {realPosition
                ? ` · ${realPosition.lat.toFixed(4)}, ${realPosition.lng.toFixed(4)} (±${formatAccuracy(
                    realPosition.accuracy,
                  )})`
                : ''}
            </span>
          ) : (
            <span>
              Watcher status: {status}
              {realError ? ` · ${realError}` : ''}
            </span>
          )}
        </div>
      </div>

      <div className="lab-grid">
        <div className="lab-main">
          <Panel padded={false} className="lab-map-panel">
            <TileMap
              center={mapCenter}
              zoom={position ? 15 : 13.5}
              markers={markers}
              route={route}
              height={520}
              recenterKey={recenterKey}
              onSelect={handleMapSelect}
              onMarkerDrag={handleMarkerDrag}
            />
            <div className="lab-map-foot">
              <span>
                {drawMode
                  ? 'Drawing route: click the map to add stops. Turn off Draw route when finished.'
                  : 'Click the map to place simulated GPS, or drag the blue simulated marker.'}
              </span>
              <span className="lab-map-legend" aria-label="Map legend">
                <span>
                  <i style={{ background: '#ad5f39' }} /> Alarm
                </span>
                <span>
                  <i style={{ background: '#14563f' }} /> Sound
                </span>
                <span>
                  <i style={{ background: '#47586a' }} /> Wi-Fi
                </span>
                <span>
                  <i style={{ background: '#b98a2e' }} /> Bluetooth
                </span>
                <span>
                  <i style={{ background: '#315cf4' }} /> Simulated GPS / route
                </span>
                <span>
                  <i style={{ background: '#131a16' }} /> Real GPS
                </span>
              </span>
            </div>
          </Panel>

          <Panel className="lab-fences">
            <div className="lab-panel-head">
              <div>
                <Eyebrow>Live geofences</Eyebrow>
                <h3>Distances and status</h3>
              </div>
              <span className="lab-panel-meta">
                {rules.length} saved {rules.length === 1 ? 'rule' : 'rules'}
              </span>
            </div>
            {liveRules.length === 0 ? (
              <p className="lab-hint">
                No saved automations yet. Create one in{' '}
                <a href="#/app/automations">Automations</a> and its boundary,
                distance and inside/outside status will appear here. The
                scenarios below run in isolation and need no saved rules.
              </p>
            ) : (
              <ul className="lab-fence-list">
                {liveRules.map(({ rule, distance, inside, near, lastTrigger }) => {
                  const stateLabel = !rule.isActive
                    ? 'Paused'
                    : inside
                      ? 'Inside'
                      : near
                        ? 'Near'
                        : 'Outside';
                  return (
                    <li
                      key={rule.id}
                      className={`lab-fence${inside ? ' is-inside' : ''}${
                        near && !inside ? ' is-near' : ''
                      }`}
                      data-testid={`lab-fence-${rule.id}`}
                      data-status={stateLabel}
                    >
                      <span
                        className="lab-fence__dot"
                        style={{ background: ruleColor(rule) }}
                        aria-hidden
                      />
                      <div className="lab-fence__main">
                        <strong>
                          {rule.name}
                          {rule.isActive ? '' : ' · paused'}
                        </strong>
                        <small>
                          {rule.location.name} · {rule.radius} m radius ·{' '}
                          {TRIGGER_LABEL[rule.trigger.type]} ·{' '}
                          {ACTION_LABEL[rule.action.type]}
                        </small>
                        <small>
                          {lastTrigger
                            ? `Last trigger: ${lastTrigger.triggerEvent ?? 'trigger'} at ${formatClock(
                                lastTrigger.timestamp,
                              )} → ${OUTCOME_LABEL[lastTrigger.outcome]}`
                            : 'No trigger seen in this session yet.'}
                        </small>
                      </div>
                      <div className="lab-fence__side">
                        <StatusTag
                          tone={
                            !rule.isActive
                              ? 'muted'
                              : inside
                                ? 'forest'
                                : near
                                  ? 'ochre'
                                  : 'muted'
                          }
                        >
                          {stateLabel}
                        </StatusTag>
                        <small>
                          {distance !== null ? formatDistance(distance) : '—'}
                        </small>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel className="lab-debugger">
            <div className="lab-panel-head">
              <div>
                <Eyebrow>Real-time debugger</Eyebrow>
                <h3>Location, triggers and action results</h3>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => clearDebugEvents()}
                disabled={events.length === 0}
              >
                Clear log
              </Button>
            </div>
            <div className="lab-debug-summary" data-testid="lab-debug-summary">
              <span>
                <b>{events.length}</b> events
              </span>
              <span>
                <b>{outcomeCounts.executed}</b> executed
              </span>
              <span>
                <b>{outcomeCounts.simulated}</b> simulated
              </span>
              <span>
                <b>{outcomeCounts.unsupported}</b> unsupported
              </span>
              <span>
                <b>{outcomeCounts.failed}</b> failed
              </span>
            </div>
            <div className="lab-chips" role="group" aria-label="Filter debug events">
              {KIND_FILTERS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className={`chip${kindFilter === kind ? ' is-active' : ''}`}
                  aria-pressed={kindFilter === kind}
                  onClick={() => setKindFilter(kind)}
                >
                  {kind === 'ALL' ? 'All' : kind.charAt(0) + kind.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
            {visibleEvents.length === 0 ? (
              <p className="lab-hint">
                No debug events yet. Move simulated GPS, trigger a geofence or
                run a scenario to see timestamped fixes, triggers and outcomes.
              </p>
            ) : (
              <ol className="lab-events" data-testid="lab-debug-events">
                {visibleEvents.map((event) => (
                  <li
                    key={event.id}
                    className={`lab-event lab-event--${event.outcome.toLowerCase()}`}
                    data-kind={event.kind}
                    data-outcome={event.outcome}
                  >
                    <time dateTime={new Date(event.timestamp).toISOString()}>
                      {formatClock(event.timestamp)}
                    </time>
                    <span className="lab-event__tags">
                      <StatusTag tone={outcomeTone(event.outcome)}>
                        {OUTCOME_LABEL[event.outcome]}
                      </StatusTag>
                      <span className="lab-event__kind">{event.kind}</span>
                    </span>
                    <span className="lab-event__message">{event.message}</span>
                    {typeof event.latitude === 'number' ||
                    typeof event.longitude === 'number' ||
                    event.triggerEvent ||
                    event.actionType ||
                    event.ruleName ? (
                      <small className="lab-event__meta">
                        {typeof event.latitude === 'number' &&
                        typeof event.longitude === 'number'
                          ? `${event.latitude.toFixed(6)}, ${event.longitude.toFixed(6)}`
                          : ''}
                        {typeof event.latitude === 'number' &&
                        typeof event.longitude === 'number' &&
                        typeof event.accuracy === 'number'
                          ? ` · ±${formatAccuracy(event.accuracy)}`
                          : ''}
                        {typeof event.latitude === 'number' &&
                        typeof event.longitude === 'number' &&
                        typeof event.distance === 'number'
                          ? ` · ${formatDistance(event.distance)}`
                          : ''}
                        {event.latitude !== undefined &&
                        (event.triggerEvent || event.actionType || event.ruleName)
                          ? ' · '
                          : ''}
                        {event.triggerEvent ? event.triggerEvent : ''}
                        {event.triggerEvent && event.actionType ? ' · ' : ''}
                        {event.actionType ? event.actionType : ''}
                        {(event.triggerEvent || event.actionType) && event.ruleName
                          ? ' · '
                          : ''}
                        {event.ruleName ? event.ruleName : ''}
                      </small>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <aside className="lab-side" aria-label="Simulation controls">
          <Panel className="lab-control">
            <Eyebrow>Mock GPS</Eyebrow>
            <h3>Position source</h3>
            <div className="lab-btn-row">
              {isMock ? (
                <Button variant="outline" onClick={resetToReal}>
                  Reset to real GPS
                </Button>
              ) : (
                <Button onClick={enableMock}>Enable mock GPS</Button>
              )}
              <Button
                variant="outline"
                loading={realStatus === 'locating'}
                onClick={() => start()}
              >
                Retry real GPS
              </Button>
            </div>
            <p className="lab-hint">
              Mock mode keeps the real GPS watcher running so reset is instant.
              While active, every map, geofence and debugger read uses the
              simulated position.
            </p>

            <PlaceSearch onSelect={selectPlace} />

            <div className="lab-manual" aria-label="Manual coordinates">
              <Field
                label="Latitude"
                value={latInput}
                inputMode="decimal"
                data-lab-coord="true"
                onChange={(event) => setLatInput(event.target.value)}
              />
              <Field
                label="Longitude"
                value={lngInput}
                inputMode="decimal"
                data-lab-coord="true"
                onChange={(event) => setLngInput(event.target.value)}
              />
              <Field
                label="Accuracy (m)"
                value={accuracyInput}
                inputMode="numeric"
                data-lab-coord="true"
                onChange={(event) => setAccuracyInput(event.target.value)}
              />
            </div>
            {manualError ? (
              <p className="lab-note lab-note--error" role="alert">
                {manualError}
              </p>
            ) : null}
            <Button size="sm" variant="outline" onClick={applyManual}>
              Set simulated position
            </Button>
          </Panel>

          <Panel className="lab-control">
            <Eyebrow>Movement</Eyebrow>
            <h3>Mode & speed</h3>
            <div className="lab-chips" role="group" aria-label="Movement mode">
              {MOVE_MODES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`chip${mode === item.id ? ' is-active' : ''}`}
                  aria-pressed={mode === item.id}
                  onClick={() => setMode(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <label className="lab-range">
              <span>
                Speed multiplier <b>{multiplier.toFixed(2)}×</b>
              </span>
              <input
                type="range"
                min={0.25}
                max={5}
                step={0.25}
                value={multiplier}
                onChange={(event) => setMultiplier(Number(event.target.value))}
                aria-label="Speed multiplier"
              />
            </label>
            <label className="lab-range">
              <span>
                Bearing <b>{Math.round(heading)}°</b>
              </span>
              <input
                type="range"
                min={0}
                max={359}
                step={1}
                value={Math.round(heading) % 360}
                onChange={(event) => setHeading(Number(event.target.value))}
                aria-label="Movement bearing in degrees"
              />
            </label>
            <div className="lab-readout">
              <span>
                Base speed{' '}
                <b>
                  {mode === 'stationary'
                    ? playing
                      ? '1.4 m/s (walking for route)'
                      : '0 m/s'
                    : `${MODE_BY_ID[mode].speed} m/s`}
                </b>
              </span>
              <span>
                Effective speed{' '}
                <b>
                  {effectiveSpeed.toFixed(2)} m/s ·{' '}
                  {(effectiveSpeed * 3.6).toFixed(1)} km/h
                </b>
              </span>
              <span>
                Status <b>{isMock ? 'Mock GPS active' : 'Real GPS active'}</b>
              </span>
            </div>
            <p className="lab-hint">
              {mode === 'stationary' && !playing
                ? 'Stationary mode holds the simulated position while you drag, click or set coordinates.'
                : 'Movement updates mock GPS live at the selected speed and bearing. Bearing is replaced by the route direction during playback.'}
            </p>
          </Panel>

          <Panel className="lab-control">
            <Eyebrow>Route</Eyebrow>
            <h3>Draw & replay</h3>
            <div className="lab-btn-row">
              <button
                type="button"
                className={`chip${drawMode ? ' is-active' : ''}`}
                aria-pressed={drawMode}
                onClick={() => {
                  setDrawMode((current) => !current);
                  setPlaying(false);
                }}
              >
                {drawMode ? 'Drawing route…' : 'Draw route'}
              </button>
              <Button
                size="sm"
                variant="outline"
                onClick={undoStop}
                disabled={route.length === 0}
              >
                Undo stop
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={clearRoute}
                disabled={route.length === 0}
              >
                Clear route
              </Button>
            </div>
            <div className="lab-btn-row">
              <Button
                size="sm"
                onClick={togglePlayback}
                disabled={route.length < 2}
                data-testid="lab-route-play"
              >
                {playing ? 'Pause playback' : 'Play route'}
              </Button>
              <span className="lab-route-status" data-testid="lab-route-status">
                {route.length} {route.length === 1 ? 'stop' : 'stops'} ·{' '}
                {formatDistance(activeRouteLength)}
                {playing ? ' · playing' : playProgress > 0 ? ' · paused' : ''}
              </span>
            </div>
            <div
              className="lab-progress"
              role="progressbar"
              aria-label="Route playback progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progressRatio * 100)}
            >
              <span style={{ width: `${progressRatio * 100}%` }} />
            </div>
            <p className="lab-hint">
              Turn on Draw route, then click the map to add stops. Playback moves
              mock GPS along the polyline using the current mode's speed and
              multiplier; it activates mock GPS automatically.
            </p>
          </Panel>
        </aside>
      </div>

      <div className="lab-grid lab-grid--bottom">
        <Panel className="lab-scenarios-panel">
          <div className="lab-panel-head">
            <div>
              <Eyebrow>Automated checks</Eyebrow>
              <h3>25 one-click scenarios</h3>
            </div>
            <Button
              loading={runningAll}
              disabled={runningScenario !== null}
              onClick={() => void runEveryScenario()}
              data-testid="run-all-scenarios"
            >
              Run all scenarios
            </Button>
          </div>
          <div className="lab-scenario-summary" data-testid="lab-scenario-summary">
            <StatusTag tone="forest">{scenarioSummary.passed} passed</StatusTag>
            <StatusTag tone={scenarioSummary.failed > 0 ? 'danger' : 'muted'}>
              {scenarioSummary.failed} failed
            </StatusTag>
            <span>
              {scenarioSummary.run}/{SCENARIOS.length} run
            </span>
          </div>
          <p className="lab-hint">
            Scenarios run against an in-memory sandbox that reuses the same
            geofence state machine and action executor. They never read, edit or
            delete your saved rules or history. Sandbox alarms are simulated
            silently and browser-only hardware limits are reported as
            Unsupported.
          </p>
          <ol className="lab-scenarios">
            {SCENARIOS.map((definition) => {
              const result = scenarioResults[definition.id];
              return (
                <li
                  key={definition.id}
                  className={`lab-scenario${result ? ` is-${result.status}` : ''}`}
                  data-testid={`scenario-${definition.id}`}
                  data-status={result?.status ?? 'idle'}
                >
                  <span className="lab-scenario__num">
                    {String(definition.id).padStart(2, '0')}
                  </span>
                  <div className="lab-scenario__main">
                    <strong>{definition.title}</strong>
                    <small>
                      {definition.group} · {definition.description}
                    </small>
                    {result ? (
                      <details className="lab-scenario__details">
                        <summary>
                          {result.status === 'passed' ? 'Passed' : 'Failed'} in{' '}
                          {result.durationMs.toFixed(1)} ms · {result.assertions}{' '}
                          assertions
                        </summary>
                        {result.error ? (
                          <p className="lab-note lab-note--error">{result.error}</p>
                        ) : null}
                        <ul>
                          {result.logs.map((log, index) => (
                            <li key={index}>{log}</li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </div>
                  <div className="lab-scenario__side">
                    {result ? (
                      <StatusTag
                        tone={result.status === 'passed' ? 'forest' : 'danger'}
                      >
                        {result.status}
                      </StatusTag>
                    ) : (
                      <StatusTag tone="muted">Not run</StatusTag>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      loading={runningScenario === definition.id}
                      disabled={
                        runningAll ||
                        (runningScenario !== null &&
                          runningScenario !== definition.id)
                      }
                      onClick={() => void runOneScenario(definition.id)}
                    >
                      Run
                    </Button>
                  </div>
                </li>
              );
            })}
          </ol>
        </Panel>

        <Panel className="lab-actions-panel">
          <Eyebrow>Action checks</Eyebrow>
          <h3>Execute each action in isolation</h3>
          <p className="lab-hint">
            Each check fires one isolated scenario rule and shows exactly what
            happened. Only the real alarm plays browser audio; Wi-Fi and
            Bluetooth cannot be toggled from a browser and are reported as
            Unsupported, never success.
          </p>
          <div className="lab-action-checks" role="group" aria-label="Action checks">
            {ACTION_ORDER.map((actionType) => (
              <Button
                key={actionType}
                size="sm"
                variant="outline"
                loading={actionCheckRunning === actionType}
                disabled={
                  actionCheckRunning !== null &&
                  actionCheckRunning !== actionType
                }
                onClick={() => void runActionCheck(actionType)}
                data-testid={`action-check-${actionType}`}
              >
                {ACTION_LABEL[actionType]}
              </Button>
            ))}
          </div>
          <div className="lab-sound-profile">
            <span>
              Simulated device sound profile: <b>{soundProfile}</b>
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={resetSimulatedSound}
            >
              Reset simulation
            </Button>
          </div>
          <p className="lab-hint">
            Sound profile changes are simulated in the browser; they do not
            change your device's OS sound mode.
          </p>

          {actionChecks.length > 0 ? (
            <ul className="lab-action-results" data-testid="lab-action-results">
              {actionChecks.map((check) => (
                <li
                  key={check.id}
                  data-outcome={check.outcome}
                  data-action={check.actionType}
                >
                  <div className="lab-action-results__head">
                    <strong>{ACTION_LABEL[check.actionType]}</strong>
                    <StatusTag tone={outcomeTone(check.outcome)}>
                      {OUTCOME_LABEL[check.outcome]}
                    </StatusTag>
                  </div>
                  <span>{check.message}</span>
                  <small>
                    {check.triggerEvent} · {formatClock(check.at)}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="lab-hint">
              No action checks yet. Run one above to see its outcome and message.
            </p>
          )}

          <div className="lab-alarm-box">
            <Eyebrow>Real browser alarm</Eyebrow>
            <div className="lab-alarm-controls">
              <label className="lab-inline-field">
                <span>Seconds</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={alarmSeconds}
                  onChange={(event) => setAlarmSeconds(event.target.value)}
                  aria-label="Real alarm duration in seconds"
                />
              </label>
              <Button size="sm" onClick={playRealAlarm}>
                {alarmName ? 'Restart real alarm' : 'Play real alarm'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  stopAlarm();
                  setAlarmError('');
                }}
                disabled={!alarmName}
              >
                Dismiss alarm
              </Button>
              <StatusTag tone={alarmName ? 'forest' : 'muted'}>
                {alarmName ? 'Ringing' : 'Silent'}
              </StatusTag>
            </div>
            {alarmError ? (
              <p className="lab-note lab-note--error" role="alert">
                {alarmError}
              </p>
            ) : null}
            <p className="lab-hint">
              Plays the real bundled ringtone in this browser: looped with the
              volume ramp and auto-stopped after the chosen duration. Use
              Dismiss alarm to confirm manual dismissal. Vibration is
              Android-only and is not executed in a browser.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
