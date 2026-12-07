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
}

interface TileMapProps {
  center: { lat: number; lng: number };
  zoom?: number;
  markers?: MapMarker[];
  height?: number;
  interactive?: boolean;
  className?: string;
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
  return (meters / EARTH_CIRCUMFERENCE) * size * Math.cos((lat * Math.PI) / 180) * 2;
}

export function TileMap({
  center,
  zoom: initialZoom = 13.5,
  markers = [],
  height = 360,
  interactive = true,
  className = '',
}: TileMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 640, height });
  const [view, setView] = useState({ ...center, zoom: initialZoom });
  const drag = useRef<{ x: number; y: number; lat: number; lng: number } | null>(null);
  const frame = useRef<number | null>(null);
  const pending = useRef<{ x: number; y: number } | null>(null);

  // OSM serves tiles per integer zoom level. Callers pass fractional zooms for
  // a nicer default framing, so round once here — otherwise the URL becomes
  // /14.5/x/y.png and the server returns 404s (blank map).
  const zoom = Math.round(view.zoom);

  useEffect(() => {
    setView((current) => ({ ...current, lat: center.lat, lng: center.lng }));
  }, [center.lat, center.lng]);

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
      if (!interactive) return;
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
    setView((current) => ({
      ...current,
      zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(current.zoom) + delta)),
    }));
  }, []);

  return (
    <div
      ref={containerRef}
      className={`tilemap ${interactive ? 'tilemap--interactive' : ''} ${className}`.trim()}
      style={{ height }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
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

        {markers.map((marker) => {
          const point = project(marker.lat, marker.lng, zoom);
          const left = point.x - viewport.topLeft.x;
          const top = point.y - viewport.topLeft.y;
          const ring = marker.radius
            ? metersToPixels(marker.radius, marker.lat, zoom)
            : 0;
          const color = marker.color ?? '#14563F';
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
              <span
                className="tilemap__pin"
                style={{
                  left,
                  top,
                  borderColor: color,
                  color,
                }}
                title={marker.label}
              >
                <span className="tilemap__pin-dot" style={{ background: color }} />
                <em>{marker.label}</em>
              </span>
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
            onClick={() => setView({ ...center, zoom: initialZoom })}
            aria-label="Recentre map"
          >
            ◎
          </button>
        </div>
      ) : null}

      <div className="tilemap__attribution">© OpenStreetMap contributors</div>
      <div className="tilemap__badge">
        {markers.filter((marker) => marker.radius).length} active place
        {markers.filter((marker) => marker.radius).length === 1 ? '' : 's'}
      </div>
    </div>
  );
}
