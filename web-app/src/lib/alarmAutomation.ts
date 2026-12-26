import { useEffect, useRef } from 'react';
import { api } from './api';
import { useAuth } from './auth';
import { executeRuleAction } from './automationActions';
import { emitDebugEvent } from './debugEvents';
import {
  fenceSignature,
  formatDistance,
  isValidCoordinate,
  stepGeofence,
  type FenceRecord,
  type FenceStatus,
} from './geofenceEngine';
import { useLiveLocation } from './location';
import { useWorkspace } from './workspace';

const STORAGE_PREFIX = 'geobuzz:fence:v1:';

function storageKey(userId: string, ruleId: string) {
  return `${STORAGE_PREFIX}${userId}:${ruleId}`;
}

function readFence(key: string): FenceRecord | undefined {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<FenceRecord>;
    if (
      parsed.status !== 'inside' &&
      parsed.status !== 'outside' &&
      parsed.status !== 'near'
    ) {
      return undefined;
    }
    if (typeof parsed.signature !== 'string') return undefined;
    return {
      status: parsed.status,
      signature: parsed.signature,
      lastTriggeredAt:
        typeof parsed.lastTriggeredAt === 'number'
          ? parsed.lastTriggeredAt
          : undefined,
    };
  } catch {
    return undefined;
  }
}

function writeFence(key: string, record: FenceRecord) {
  try {
    window.localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // Storage can be unavailable in private browsing; live transitions still work.
  }
}

/**
 * Evaluates active automations using the same geofence state machine for real
 * GPS fixes and mock-location updates. Executes all supported action types, or
 * reports explicitly when the browser cannot perform a native action.
 */
export function useAlarmAutomation(onError: (message: string) => void) {
  const { user } = useAuth();
  const { rules, refresh } = useWorkspace();
  const { position } = useLiveLocation();
  const errorHandler = useRef(onError);
  const userId = user?.id ?? null;
  const deactivating = useRef(new Set<string>());

  useEffect(() => {
    errorHandler.current = onError;
  }, [onError]);

  useEffect(() => {
    if (!userId || !position) return;
    if (!isValidCoordinate(position.lat, position.lng)) {
      emitDebugEvent({
        kind: 'ERROR',
        outcome: 'FAILED',
        message: `Ignored invalid location update (${String(position.lat)}, ${String(position.lng)}).`,
      });
      return;
    }

    for (const rule of rules) {
      if (!rule.isActive) continue;

      const key = storageKey(userId, rule.id);
      const previous = readFence(key);
      const now = Date.now();
      const step = stepGeofence(
        rule,
        { lat: position.lat, lng: position.lng },
        previous,
        now,
      );
      writeFence(key, step.record);

      const previousStatus: FenceStatus | 'unknown' =
        previous?.signature === fenceSignature(rule) ? previous.status : 'unknown';
      if (previousStatus !== step.record.status) {
        emitDebugEvent({
          kind: 'STATE',
          outcome: 'INFO',
          message: `${rule.name}: ${previousStatus} -> ${step.record.status} (${formatDistance(step.distance)} from ${rule.location.name})`,
          ruleId: rule.id,
          ruleName: rule.name,
          actionType: rule.action.type,
          latitude: position.lat,
          longitude: position.lng,
          accuracy: position.accuracy,
          distance: step.distance,
        });
      }

      if (step.cooldownBlocked) {
        emitDebugEvent({
          kind: 'COOLDOWN',
          outcome: 'INFO',
          message: `${rule.name}: duplicate ${step.triggerEvent ?? 'trigger'} suppressed by cooldown.`,
          ruleId: rule.id,
          ruleName: rule.name,
          triggerEvent: step.triggerEvent,
          actionType: rule.action.type,
          latitude: position.lat,
          longitude: position.lng,
          accuracy: position.accuracy,
          distance: step.distance,
        });
        continue;
      }

      if (!step.fire || !step.triggerEvent) continue;
      const triggerEvent = step.triggerEvent;
      emitDebugEvent({
        kind: 'TRIGGER',
        outcome: 'INFO',
        message: `${rule.name}: ${triggerEvent} triggered at ${formatDistance(step.distance)} (${rule.action.type}).`,
        ruleId: rule.id,
        ruleName: rule.name,
        triggerEvent,
        actionType: rule.action.type,
        latitude: position.lat,
        longitude: position.lng,
        accuracy: position.accuracy,
        distance: step.distance,
      });

      void executeRuleAction(rule, triggerEvent, {
        sandbox: false,
        latitude: position.lat,
        longitude: position.lng,
        accuracy: position.accuracy,
        distance: step.distance,
      }).then(
        (result) => {
          if (result.outcome === 'FAILED' || result.outcome === 'BLOCKED') {
            errorHandler.current(result.message);
          }
          if (rule.action.isOneTime && !deactivating.current.has(rule.id)) {
            deactivating.current.add(rule.id);
            emitDebugEvent({
              kind: 'SCENARIO',
              outcome: 'INFO',
              message: `One-time automation "${rule.name}" is being disabled.`,
              ruleId: rule.id,
              ruleName: rule.name,
            });
            void api
              .toggleRule(rule.id)
              .then(() => refresh())
              .catch(() => {
                // The rule stays active if the backend could not be reached.
              })
              .finally(() => {
                deactivating.current.delete(rule.id);
              });
          }
        },
      );
    }
  }, [position, refresh, rules, userId]);
}
