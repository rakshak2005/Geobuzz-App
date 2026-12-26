import {
  executeRuleAction,
  resetSoundProfileSimulation,
  type ActionExecutionResult,
} from './automationActions';
import { emitDebugEvent } from './debugEvents';
import {
  distanceMeters,
  fenceSignature,
  formatDistance,
  stepGeofence,
  type FencePoint,
  type FenceRecord,
  type FenceStatus,
  type TriggerEvent,
} from './geofenceEngine';
import type { Rule } from './types';

export interface SandboxRuleState {
  rule: Rule;
  distance: number;
  isInside: boolean;
  isNear: boolean;
  status: FenceStatus | 'unknown';
  active: boolean;
  lastTriggeredAt?: number;
  cooldownBlocked: boolean;
}

export interface SandboxActionRecord {
  ruleId: string;
  ruleName: string;
  actionType: string;
  triggerEvent: TriggerEvent;
  distance: number;
  result: ActionExecutionResult;
  timestamp: number;
}

export interface SandboxEvaluateResult {
  states: SandboxRuleState[];
  fired: Array<Promise<SandboxActionRecord>>;
}

export interface SandboxEvaluateOptions {
  now?: number;
  accuracy?: number;
  cooldownMs?: number;
  allowAudio?: boolean;
  emitDebug?: boolean;
  label?: string;
}

/**
 * Isolated rule execution sandbox. It uses the exact same geofence state
 * machine and action executor as the real automation hook, but keeps rules and
 * fence state in memory so automated scenarios never touch saved user data.
 */
export class SimulationSandbox {
  readonly rules: Rule[];
  private readonly fences = new Map<string, FenceRecord>();
  private readonly initialActive = new Map<string, boolean>();

  constructor(rules: Rule[]) {
    this.rules = rules.map((rule) => {
      const clone: Rule = {
        ...rule,
        location: { ...rule.location },
        trigger: { ...rule.trigger },
        action: { ...rule.action },
      };
      this.initialActive.set(clone.id, clone.isActive);
      return clone;
    });
    resetSoundProfileSimulation();
  }

  evaluate(
    position: FencePoint & { accuracy?: number },
    options: SandboxEvaluateOptions = {},
  ): SandboxEvaluateResult {
    const now = options.now ?? Date.now();
    const accuracy = options.accuracy ?? 8;
    const emit = options.emitDebug ?? true;
    const prefix = options.label ? `[${options.label}] ` : '[Sandbox] ';
    const states: SandboxRuleState[] = [];
    const fired: Array<Promise<SandboxActionRecord>> = [];

    for (const rule of this.rules) {
      const distance = distanceMeters(
        position.lat,
        position.lng,
        rule.location.latitude,
        rule.location.longitude,
      );
      if (!rule.isActive) {
        states.push({
          rule,
          distance,
          isInside: distance <= rule.radius,
          isNear:
            distance <= (rule.trigger.nearThresholdMeters ?? rule.radius * 1.5),
          status: 'unknown',
          active: false,
          cooldownBlocked: false,
        });
        continue;
      }

      const previous = this.fences.get(rule.id);
      const previousStatus =
        previous && previous.signature === fenceSignature(rule)
          ? previous.status
          : 'unknown';
      const step = stepGeofence(
        rule,
        position,
        previous,
        now,
        options.cooldownMs,
      );
      this.fences.set(rule.id, step.record);

      if (emit && previousStatus !== step.record.status) {
        emitDebugEvent({
          kind: 'STATE',
          outcome: 'INFO',
          message: `${prefix}${rule.name}: ${previousStatus} -> ${step.record.status} (${formatDistance(step.distance)})`,
          ruleId: rule.id,
          ruleName: rule.name,
          actionType: rule.action.type,
          latitude: position.lat,
          longitude: position.lng,
          accuracy,
          distance: step.distance,
          details: { sandbox: true },
        });
      }

      if (step.cooldownBlocked) {
        if (emit) {
          emitDebugEvent({
            kind: 'COOLDOWN',
            outcome: 'INFO',
            message: `${prefix}${rule.name}: duplicate ${step.triggerEvent ?? 'trigger'} suppressed by cooldown.`,
            ruleId: rule.id,
            ruleName: rule.name,
            triggerEvent: step.triggerEvent,
            actionType: rule.action.type,
            latitude: position.lat,
            longitude: position.lng,
            accuracy,
            distance: step.distance,
            details: { sandbox: true },
          });
        }
      } else if (step.fire && step.triggerEvent) {
        const triggerEvent = step.triggerEvent;
        if (emit) {
          emitDebugEvent({
            kind: 'TRIGGER',
            outcome: 'INFO',
            message: `${prefix}${rule.name}: ${triggerEvent} triggered (${formatDistance(step.distance)}).`,
            ruleId: rule.id,
            ruleName: rule.name,
            triggerEvent,
            actionType: rule.action.type,
            latitude: position.lat,
            longitude: position.lng,
            accuracy,
            distance: step.distance,
            details: { sandbox: true },
          });
        }
        const ruleForAction = {
          ...rule,
          location: { ...rule.location },
          trigger: { ...rule.trigger },
          action: { ...rule.action },
        };
        fired.push(
          executeRuleAction(ruleForAction, triggerEvent, {
            sandbox: true,
            allowAudio: options.allowAudio,
            latitude: position.lat,
            longitude: position.lng,
            accuracy,
            distance: step.distance,
          }).then((result) => {
            if (rule.action.isOneTime) {
              rule.isActive = false;
            }
            return {
              ruleId: rule.id,
              ruleName: rule.name,
              actionType: rule.action.type,
              triggerEvent,
              distance: step.distance,
              result,
              timestamp: now,
            };
          }),
        );
      }

      states.push({
        rule,
        distance,
        isInside: step.isInside,
        isNear: step.isNear,
        status: step.record.status,
        active: rule.isActive,
        lastTriggeredAt: step.record.lastTriggeredAt,
        cooldownBlocked: step.cooldownBlocked,
      });
    }

    return { states, fired };
  }

  reset() {
    this.fences.clear();
    for (const rule of this.rules) {
      rule.isActive = this.initialActive.get(rule.id) ?? true;
    }
    resetSoundProfileSimulation();
  }
}

export function cloneRuleForSandbox(rule: Rule): Rule {
  return {
    ...rule,
    location: { ...rule.location },
    trigger: { ...rule.trigger },
    action: { ...rule.action },
  };
}
