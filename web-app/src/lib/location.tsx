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
import { useAuth } from './auth';

// ============================================================================
// Live device location + developer mock-location provider.
//
// Both real GPS fixes and simulated fixes flow through this single provider so
// maps, geofence evaluation and automation actions all see the same position
// stream. Mock mode keeps the real watcher alive for an instant "reset".
// ============================================================================

export interface LivePosition {
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
  source?: 'real' | 'mock';
}

export type LocationStatus =
  | 'idle'
  | 'locating'
  | 'live'
  | 'approximate'
  | 'mock'
  | 'denied'
  | 'unavailable'
  | 'error';

/**
 * Desktop browsers without GPS often fall back to IP/Wi-Fi positioning, which
 * can be tens of kilometres off even with `enableHighAccuracy: true`. Treat
 * anything coarser than this as approximate so GeoBuzz never pins "You" on a
 * street the visitor is not actually on.
 */
export const MAX_LIVE_ACCURACY_METERS = 1000;

export function formatAccuracy(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return 'unknown';
  if (meters >= 1000) {
    const km = meters / 1000;
    return `${km >= 10 ? Math.round(km) : km.toFixed(1)} km`;
  }
  return `${Math.round(meters)} m`;
}

/** Maps the Geolocation API error codes to UI state. */
export function describeGeolocationError(
  code: number,
  approximateOnly = false,
): { status: LocationStatus; message: string } | null {
  if (code === 1) {
    return {
      status: 'denied',
      message:
        'Location permission was refused. Allow location access in your browser to see yourself on the map.',
    };
  }
  if (code === 2) {
    return {
      status: 'unavailable',
      message: 'Your location is currently unavailable.',
    };
  }
  if (code === 3 && !approximateOnly) {
    return {
      status: 'error',
      message: 'Still trying to find your location...',
    };
  }
  return null;
}

interface LocationState {
  position: LivePosition | null;
  realPosition: LivePosition | null;
  status: LocationStatus;
  realStatus: LocationStatus;
  error: string | null;
  realError: string | null;
  isMock: boolean;
  /** Start (or retry) watching the device location. */
  start: () => void;
  /** Activate mock GPS at an explicit coordinate. */
  setMockPosition: (lat: number, lng: number, accuracy?: number) => void;
  /** Leave mock mode and return to the best available real GPS fix. */
  clearMockPosition: () => void;
}

const LocationContext = createContext<LocationState | null>(null);

export function LocationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [realPosition, setRealPosition] = useState<LivePosition | null>(null);
  const [mockPosition, setMockState] = useState<LivePosition | null>(null);
  const [status, setStatus] = useState<LocationStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const watchId = useRef<number | null>(null);
  const hasTrustedFix = useRef(false);
  const approximateOnly = useRef(false);

  const stop = useCallback(() => {
    if (watchId.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchId.current);
    }
    watchId.current = null;
    hasTrustedFix.current = false;
    approximateOnly.current = false;
  }, []);

  const start = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('unavailable');
      setError('This browser does not expose a location API.');
      return;
    }
    // Restart on retry so a stalled/timed-out watch can be replaced.
    if (watchId.current !== null) stop();

    setStatus('locating');
    setError(null);
    approximateOnly.current = false;
    watchId.current = navigator.geolocation.watchPosition(
      (fix) => {
        const accuracy = fix.coords.accuracy;
        if (
          !Number.isFinite(fix.coords.latitude) ||
          !Number.isFinite(fix.coords.longitude) ||
          !Number.isFinite(accuracy) ||
          accuracy < 0
        ) {
          setStatus('error');
          setError('The browser returned an invalid location. Try locating again.');
          return;
        }
        if (accuracy > MAX_LIVE_ACCURACY_METERS) {
          // Keep coarse network fixes visible as approximate and never
          // replace an already-precise fix with a coarse one.
          if (!hasTrustedFix.current) {
            approximateOnly.current = true;
            setRealPosition({
              lat: fix.coords.latitude,
              lng: fix.coords.longitude,
              accuracy,
              timestamp: fix.timestamp,
              source: 'real',
            });
            setStatus('approximate');
            setError(
              `Your browser only returned an approximate location (${formatAccuracy(accuracy)}). Turn on precise location or open GeoBuzz on a phone with GPS for a more accurate position.`,
            );
          }
          return;
        }
        hasTrustedFix.current = true;
        approximateOnly.current = false;
        setRealPosition({
          lat: fix.coords.latitude,
          lng: fix.coords.longitude,
          accuracy,
          timestamp: fix.timestamp,
          source: 'real',
        });
        setStatus('live');
        setError(null);
      },
      (err) => {
        const mapped = describeGeolocationError(err.code, approximateOnly.current);
        if (!mapped) return;
        if (mapped.status === 'denied') {
          stop();
          setRealPosition(null);
        }
        setStatus(mapped.status);
        setError(mapped.message);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
  }, [stop]);

  // Begin watching as soon as the user enters the app; stop on sign-out.
  useEffect(() => {
    if (!userId) {
      stop();
      setRealPosition(null);
      setMockState(null);
      setStatus('idle');
      setError(null);
      return;
    }
    start();
    return stop;
  }, [userId, start, stop]);

  const setMockPosition = useCallback(
    (lat: number, lng: number, accuracy = 8) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;
      setMockState({
        lat,
        lng,
        accuracy: Number.isFinite(accuracy) ? Math.max(1, accuracy) : 8,
        timestamp: Date.now(),
        source: 'mock',
      });
    },
    [],
  );

  const clearMockPosition = useCallback(() => {
    setMockState(null);
  }, []);

  const isMock = mockPosition !== null;
  const position = mockPosition ?? realPosition;
  const displayStatus: LocationStatus = isMock ? 'mock' : status;
  const displayError = isMock ? null : error;

  const value = useMemo<LocationState>(
    () => ({
      position,
      realPosition,
      status: displayStatus,
      realStatus: status,
      error: displayError,
      realError: error,
      isMock,
      start,
      setMockPosition,
      clearMockPosition,
    }),
    [
      position,
      realPosition,
      displayStatus,
      status,
      displayError,
      error,
      isMock,
      start,
      setMockPosition,
      clearMockPosition,
    ],
  );

  return (
    <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
  );
}

export function useLiveLocation(): LocationState {
  const context = useContext(LocationContext);
  if (!context) {
    throw new Error('useLiveLocation must be used inside <LocationProvider>');
  }
  return context;
}
