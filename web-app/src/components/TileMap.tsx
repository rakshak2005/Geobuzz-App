import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

// ============================================================================
// A small Web-Mercator tile map built directly on OSM/CARTO raster tiles.
// No Leaflet, no Google Maps — just enough projection math to draw markers,
// geofence rings and let the visitor pan/zoom.
// ============================================================================

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  radius?: number;
  color?: string;
  /** "me" renders the live-location dot instead of a place pin. */
  kind?: 'place' | 'me' | 'event';
  /** Allow dragging this marker to update position (mock GPS). */
  draggable?: boolean;
  /** Travel heading in degrees clockwise from north. */
  heading?: number;
}

interface TileMapProps {
  center: { lat: number; lng: number };
  zoom?: number;
  markers?: MapMarker[];
  route?: Array<{ lat: number; lng: number }>;
  routeColor?: string;
  height?: number;
  interactive?: boolean;
  className?: string;
  /** Increment to re-centre on `center` and resume following it. */
  recenterKey?: number;
  onSelect?: (point: { lat: number; lng: number }) => void;
  onMarkerDrag?: (id: string, point: { lat: number; lng: number }) => void;
}

const TILE_SIZE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 19;
const EARTH_CIRCUMFERENCE = 40075016.686;

function worldSize(zoom: number): number {
  return TILE_SIZE * 2 ** zoom;
}

function project(lat: number, lng: number, zoom: number) {
  const size = worldSize(zoom);
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const rad = (clampedLat * Math.PI) / 180;
  return {
    x: ((lng + 180) / 360) * size,
    y:
      ((1 -
        Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) /
        2) *
      size,
  };
}

function unproject(x: number, y: number, zoom: number) {
  const size = worldSize(zoom);
  const lng = (x / size) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / size;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

function metersToPixels(meters: number, lat: number, zoom: number): number {
  const size = worldSize(zoom);
  return (meters / EARTH_CIRCUMFERENCE) * size / Math.cos((lat * Math.PI) / 180);
}

export function TileMap({
  center,
  zoom: initialZoom = 13.5,
  markers = [],
  route,
  routeColor = '#315cf4',
  height = 360,
  interactive = true,
  className = '',
  recenterKey,
  onSelect,
  onMarkerDrag,
}: TileMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 640, height });
  const [view, setView] = useState({ ...center, zoom: initialZoom });
  const drag = useRef<{ x: number; y: number; lat: number; lng: number } | null>(null);
  const markerDrag = useRef<string | null>(null);
  const frame = useRef<number | null>(null);
  const pending = useRef<{ x: number; y: number } | null>(null);
  // Once the visitor pans or zooms the map we stop auto-following `center` /
  // `zoom` (e.g. live GPS updates) until they press the recentre control.
  const userPanned = useRef(false);
  const userZoomed = useRef(false);
  const centerRef = useRef(center);
  centerRef.current = center;
  const zoomRef = useRef(initialZoom);
  zoomRef.current = initialZoom;
  const lastRecenterKey = useRef(recenterKey);

  // OSM serves tiles per integer zoom level. Callers pass fractional zooms for
  // a nicer default framing, so round once here — otherwise the URL becomes
  // /14.5/x/y.png and the server returns 404s (blank map).
  const zoom = Math.round(view.zoom);

  useEffect(() => {
    if (userPanned.current) return;
    setView((current) => ({ ...current, lat: center.lat, lng: center.lng }));
  }, [center.lat, center.lng]);

  // Keep the framing in sync when the caller changes the default zoom (for
  // example once the live location arrives and the map should zoom in).
  useEffect(() => {
    if (userZoomed.current) return;
    setView((current) => ({ ...current, zoom: initialZoom }));
  }, [initialZoom]);

  useEffect(() => {
    if (recenterKey === undefined) return;
    if (lastRecenterKey.current === recenterKey) return;
    lastRecenterKey.current = recenterKey;
    userPanned.current = false;
    userZoomed.current = false;
    setView({ ...centerRef.current, zoom: zoomRef.current });
  }, [recenterKey]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setSize({ width: rect.width, height: rect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, []);

  const viewport = useMemo(() => {
    const centerPx = project(view.lat, view.lng, zoom);
    const topLeft = {
      x: centerPx.x - size.width / 2,
      y: centerPx.y - size.height / 2,
    };
    const tiles: Array<{ key: string; src: string; left: number; top: number }> = [];
    const tileCount = 2 ** zoom;
    const startX = Math.floor(topLeft.x / TILE_SIZE);
    const endX = Math.floor((topLeft.x + size.width) / TILE_SIZE);
    const startY = Math.floor(topLeft.y / TILE_SIZE);
    const endY = Math.floor((topLeft.y + size.height) / TILE_SIZE);

    for (let x = startX; x <= endX; x += 1) {
      for (let y = startY; y <= endY; y += 1) {
        if (y < 0 || y >= tileCount) continue;
        const wrappedX = ((x % tileCount) + tileCount) % tileCount;
        tiles.push({
          key: `${zoom}-${x}-${y}`,
          src: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${y}.png`,
          left: Math.round(x * TILE_SIZE - topLeft.x),
          top: Math.round(y * TILE_SIZE - topLeft.y),
        });
      }
    }
    return { topLeft, tiles };
  }, [view.lat, view.lng, zoom, size.width, size.height]);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!interactive || markerDrag.current) return;
      (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
      drag.current = {
        x: event.clientX,
        y: event.clientY,
        lat: view.lat,
        lng: view.lng,
      };
    },
    [interactive, view.lat, view.lng],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!interactive || !drag.current) return;
      // [PERF] Coalesce pointer events to one state update per animation frame.
      // Without this a fast drag schedules dozens of React renders per frame and
      // the tiles visibly lag behind the cursor.
      pending.current = { x: event.clientX, y: event.clientY };
      if (frame.current !== null) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        const point = pending.current;
        const start = drag.current;
        if (!point || !start) return;
        if (point.x !== start.x || point.y !== start.y) userPanned.current = true;
        const centerPx = project(start.lat, start.lng, zoom);
        const next = unproject(
          centerPx.x - (point.x - start.x),
          centerPx.y - (point.y - start.y),
          zoom,
        );
        setView((current) => ({ ...current, lat: next.lat, lng: next.lng }));
      });
    },
    [interactive, zoom],
  );

  const endDrag = useCallback(() => {
    drag.current = null;
    pending.current = null;
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  }, []);

  const shiftZoom = useCallback((delta: number) => {
    userZoomed.current = true;
    setView((current) => ({
      ...current,
      zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(current.zoom) + delta)),
    }));
  }, []);

  const pointToLatLng = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return null;
      const point = unproject(
        viewport.topLeft.x + (clientX - rect.left),
        viewport.topLeft.y + (clientY - rect.top),
        zoom,
      );
      return {
        lat: Math.max(-85.05112878, Math.min(85.05112878, point.lat)),
        lng: ((point.lng + 180) % 360 + 360) % 360 - 180,
      };
    },
    [viewport.topLeft.x, viewport.topLeft.y, zoom],
  );

  const routePoints = useMemo(() => {
    if (!route || route.length < 2) return '';
    return route
      .map((point) => {
        const projected = project(point.lat, point.lng, zoom);
        return `${projected.x - viewport.topLeft.x},${projected.y - viewport.topLeft.y}`;
      })
      .join(' ');
  }, [route, viewport.topLeft.x, viewport.topLeft.y, zoom]);

  return (
    <div
      ref={containerRef}
      className={`tilemap ${interactive ? 'tilemap--interactive' : ''} ${className}`.trim()}
      style={{ height }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => {
        const start = drag.current;
        if (onSelect && start && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5 &&
            !(event.target as HTMLElement).closest('button')) {
          const point = pointToLatLng(event.clientX, event.clientY);
          if (point) onSelect(point);
        }
        endDrag();
      }}
      onPointerCancel={endDrag}
      onPointerLeave={endDrag}
    >
      <div className="tilemap__canvas">
        <div className="tilemap__tiles">
          {viewport.tiles.map((tile) => (
            <img
              key={tile.key}
              className="tilemap__tile"
              src={tile.src}
              alt=""
              draggable={false}
              decoding="async"
              style={{ left: tile.left, top: tile.top }}
            />
          ))}
        </div>

        {routePoints ? (
          <svg
            className="tilemap__route"
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${size.width} ${size.height}`}
            aria-hidden
          >
            <polyline
              points={routePoints}
              fill="none"
              stroke={routeColor}
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="9 7"
            />
          </svg>
        ) : null}

        {markers.map((marker) => {
          const point = project(marker.lat, marker.lng, zoom);
          const left = point.x - viewport.topLeft.x;
          const top = point.y - viewport.topLeft.y;
          const ring = marker.radius
            ? metersToPixels(marker.radius, marker.lat, zoom)
            : 0;
          const color = marker.color ?? '#14563F';
          const isMe = marker.kind === 'me';
          const isEvent = marker.kind === 'event';
          const dragHandlers =
            marker.draggable && onMarkerDrag
              ? {
                  onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
                    event.stopPropagation();
                    // Stop auto-following `center` while dragging; otherwise the
                    // map recentres on every mock-position update under the cursor.
                    userPanned.current = true;
                    markerDrag.current = marker.id;
                    event.currentTarget.setPointerCapture?.(event.pointerId);
                  },
                  onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
                    if (markerDrag.current !== marker.id) return;
                    event.stopPropagation();
                    const point = pointToLatLng(event.clientX, event.clientY);
                    if (point) onMarkerDrag(marker.id, point);
                  },
                  onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
                    event.stopPropagation();
                    markerDrag.current = null;
                    event.currentTarget.releasePointerCapture?.(event.pointerId);
                  },
                  onPointerCancel: (event: React.PointerEvent<HTMLElement>) => {
                    event.stopPropagation();
                    markerDrag.current = null;
                  },
                }
              : {};
          return (
            <div key={marker.id}>
              {ring > 0 ? (
                <span
                  className="tilemap__ring"
                  style={{
                    left,
                    top,
                    width: ring * 2,
                    height: ring * 2,
                    borderColor: color,
                    background: `${color}18`,
                  }}
                />
              ) : null}
              {isMe ? (
                <span
                  className={`tilemap__me${marker.draggable ? ' tilemap__me--draggable' : ''}`}
                  style={{ left, top, color }}
                  title={marker.label}
                  {...dragHandlers}
                >
                  {marker.heading !== undefined ? (
                    <span
                      className="tilemap__me-heading"
                      style={{ transform: `rotate(${marker.heading}deg)` }}
                    />
                  ) : null}
                  <span
                    className="tilemap__me-pulse"
                    style={{ background: color }}
                  />
                  <span
                    className="tilemap__me-dot"
                    style={{ background: color }}
                  />
                  <em>{marker.label}</em>
                </span>
              ) : isEvent ? (
                <span
                  className="tilemap__event"
                  style={{ left, top, borderColor: color, color }}
                  title={marker.label}
                  {...dragHandlers}
                >
                  <span style={{ background: color }} />
                  <em>{marker.label}</em>
                </span>
              ) : (
                <span
                  className="tilemap__pin"
                  style={{
                    left,
                    top,
                    borderColor: color,
                    color,
                  }}
                  title={marker.label}
                  {...dragHandlers}
                >
                  <span className="tilemap__pin-dot" style={{ background: color }} />
                  <em>{marker.label}</em>
                </span>
              )}
            </div>
          );
        })}
      </div>

      {interactive ? (
        <div className="tilemap__controls">
          <button type="button" onClick={() => shiftZoom(1)} aria-label="Zoom in">
            +
          </button>
          <button type="button" onClick={() => shiftZoom(-1)} aria-label="Zoom out">
            −
          </button>
          <button
            type="button"
            onClick={() => {
              userPanned.current = false;
              userZoomed.current = false;
              setView({ ...center, zoom: initialZoom });
            }}
            aria-label="Recentre map"
          >
            ◎
          </button>
        </div>
      ) : null}

      <div className="tilemap__attribution">© OpenStreetMap contributors</div>
      <div className="tilemap__badge">
        {markers.filter((marker) => marker.kind !== 'me' && marker.radius).length}{' '}
        active place
        {markers.filter((marker) => marker.kind !== 'me' && marker.radius).length === 1
          ? ''
          : 's'}
      </div>
    </div>
  );
}
