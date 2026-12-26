import type { Rule } from './types';

export type FenceStatus = 'inside' | 'outside' | 'near';
export type TriggerEvent = 'ENTER' | 'EXIT' | 'NEAR';

export interface FencePoint {
  lat: number;
  lng: number;
}

export interface FenceRecord {
  status: FenceStatus;
  signature: string;
  lastTriggeredAt?: number;
}

export interface FenceStep {
  record: FenceRecord;
  distance: number;
  isInside: boolean;
  isNear: boolean;
  fire: boolean;
  triggerEvent?: TriggerEvent;
  cooldownBlocked: boolean;
}

/** Duplicate-trigger prevention window shared by real GPS and the lab. */
export const DEFAULT_COOLDOWN_MS = 1500;
const EARTH_RADIUS_METERS = 6371000;

export function distanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function fenceSignature(rule: Rule): string {
  return [
    rule.trigger.type,
    rule.radius,
    rule.location.latitude,
    rule.location.longitude,
    rule.trigger.nearThresholdMeters ?? '',
    rule.trigger.triggerImmediatelyIfInside ? 'immediate' : 'transition',
  ].join(':');
}

/**
 * Pure geofence state machine used by both the live provider and the
 * simulation lab. It never performs I/O; callers persist `record` and execute
 * actions when `fire` is true.
 */
export function stepGeofence(
  rule: Rule,
  position: FencePoint,
  previous: FenceRecord | undefined,
  now = Date.now(),
  cooldownMs = DEFAULT_COOLDOWN_MS,
): FenceStep {
  const signature = fenceSignature(rule);
  const validPrevious =
    previous && previous.signature === signature ? previous : undefined;
  const previousStatus = validPrevious?.status ?? 'unknown';
  const distance = distanceMeters(
    position.lat,
    position.lng,
    rule.location.latitude,
    rule.location.longitude,
  );
  const isInside = distance <= rule.radius;
  const triggerType = rule.trigger.type;
  const nearThreshold =
    rule.trigger.nearThresholdMeters ?? rule.radius * 1.5;
  const isNear = distance <= nearThreshold;

  let next: FenceStatus = isInside ? 'inside' : 'outside';
  let candidate: TriggerEvent | undefined;

  if (previousStatus === 'unknown') {
    if (
      isInside &&
      triggerType !== 'NEAR' &&
      rule.trigger.triggerImmediatelyIfInside
    ) {
      candidate = 'ENTER';
    }
  } else if (triggerType === 'NEAR') {
    next = isNear ? 'near' : 'outside';
    if (isNear && previousStatus !== 'near') candidate = 'NEAR';
  } else if (previousStatus === 'outside' && isInside) {
    next = 'inside';
    if (triggerType === 'ENTER' || triggerType === 'ENTER_AND_EXIT') {
      candidate = 'ENTER';
    }
  } else if (previousStatus === 'inside' && !isInside) {
    next = 'outside';
    if (triggerType === 'EXIT' || triggerType === 'ENTER_AND_EXIT') {
      candidate = 'EXIT';
    }
  }

  const lastTriggeredAt = validPrevious?.lastTriggeredAt;
  let cooldownBlocked = false;
  let fire = false;
  if (candidate) {
    if (
      lastTriggeredAt !== undefined &&
      cooldownMs > 0 &&
      now - lastTriggeredAt < cooldownMs
    ) {
      cooldownBlocked = true;
    } else {
      fire = true;
    }
  }

  return {
    record: {
      status: next,
      signature,
      lastTriggeredAt: fire ? now : lastTriggeredAt,
    },
    distance,
    isInside,
    isNear,
    fire,
    triggerEvent: candidate,
    cooldownBlocked,
  };
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return 'unknown';
  if (meters >= 1000) return `${(meters / 1000).toFixed(meters >= 10000 ? 0 : 1)} km`;
  return `${Math.round(meters)} m`;
}

export function moveTowards(
  from: FencePoint,
  to: FencePoint,
  meters: number,
): FencePoint {
  const total = distanceMeters(from.lat, from.lng, to.lat, to.lng);
  if (!Number.isFinite(total) || total <= 0 || meters <= 0) return from;
  if (meters >= total) return to;
  const ratio = meters / total;
  return {
    lat: from.lat + (to.lat - from.lat) * ratio,
    lng: from.lng + (to.lng - from.lng) * ratio,
  };
}

/** Interpolate a point along a metric polyline at a given distance. */
export function pointAlongRoute(
  route: FencePoint[],
  distanceIntoRoute: number,
): { point: FencePoint; segmentIndex: number; heading: number; finished: boolean } {
  if (route.length === 0) {
    return {
      point: { lat: 0, lng: 0 },
      segmentIndex: 0,
      heading: 0,
      finished: true,
    };
  }
  if (route.length === 1 || distanceIntoRoute <= 0) {
    return {
      point: route[0],
      segmentIndex: 0,
      heading: headingBetween(route[0], route[1] ?? route[0]),
      finished: route.length === 1,
    };
  }
  let remaining = distanceIntoRoute;
  for (let i = 0; i < route.length - 1; i += 1) {
    const a = route[i];
    const b = route[i + 1];
    const segment = distanceMeters(a.lat, a.lng, b.lat, b.lng);
    if (remaining <= segment || i === route.length - 2) {
      const point = moveTowards(a, b, Math.min(remaining, segment));
      return {
        point,
        segmentIndex: i,
        heading: headingBetween(a, b),
        finished: remaining >= segment && i === route.length - 2,
      };
    }
    remaining -= segment;
  }
  const last = route[route.length - 1];
  return {
    point: last,
    segmentIndex: route.length - 2,
    heading: headingBetween(route[route.length - 2], last),
    finished: true,
  };
}

export function routeLength(route: FencePoint[]): number {
  let total = 0;
  for (let i = 0; i < route.length - 1; i += 1) {
    total += distanceMeters(
      route[i].lat,
      route[i].lng,
      route[i + 1].lat,
      route[i + 1].lng,
    );
  }
  return total;
}

function headingBetween(a: FencePoint, b: FencePoint): number {
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
