import { playAlarm } from './alarm';
import { emitDebugEvent, type ExecutionOutcome } from './debugEvents';
import type { Rule } from './types';

export type SoundProfileMode = 'NORMAL' | 'SILENT' | 'VIBRATE';

export interface ActionExecutionResult {
  outcome: ExecutionOutcome;
  message: string;
}

export interface ActionExecutionContext {
  /** Isolated scenario/sandbox execution. */
  sandbox?: boolean;
  /** Allow sandbox rules to play real alarm audio (off by default). */
  allowAudio?: boolean;
  /** Position and distance that caused this action, for the debugger. */
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  distance?: number;
}

let simulatedSoundProfile: SoundProfileMode = 'NORMAL';
const soundProfileSnapshots = new Map<string, SoundProfileMode>();

export function getSimulatedSoundProfile(): SoundProfileMode {
  return simulatedSoundProfile;
}

export function resetSoundProfileSimulation() {
  simulatedSoundProfile = 'NORMAL';
  soundProfileSnapshots.clear();
}

function normalizeSoundMode(value?: string | null): SoundProfileMode {
  const upper = (value ?? '').toUpperCase();
  if (upper === 'SILENT' || upper === 'SILENCE') return 'SILENT';
  if (upper === 'VIBRATE') return 'VIBRATE';
  return 'NORMAL';
}

function executeSoundProfile(
  rule: Rule,
  triggerEvent: string,
): ActionExecutionResult {
  if (triggerEvent === 'EXIT') {
    const exitMode = (rule.action.exitSoundProfileMode ?? 'RESTORE').toUpperCase();
    if (exitMode === 'RESTORE' || exitMode === '') {
      const previous = soundProfileSnapshots.get(rule.id);
      if (previous) simulatedSoundProfile = previous;
    } else if (exitMode === 'NORMAL') {
      simulatedSoundProfile = 'NORMAL';
    }
    soundProfileSnapshots.delete(rule.id);
  } else {
    if (!soundProfileSnapshots.has(rule.id)) {
      soundProfileSnapshots.set(rule.id, simulatedSoundProfile);
    }
    simulatedSoundProfile = normalizeSoundMode(rule.action.soundProfileMode);
  }
  return {
    outcome: 'SIMULATED',
    message: `Simulated sound profile is now ${simulatedSoundProfile}. Browser mode cannot change the device's OS sound profile; native execution requires Android.`,
  };
}

async function executeReminderAction(
  rule: Rule,
  context: ActionExecutionContext,
): Promise<ActionExecutionResult> {
  const title = rule.action.reminderTitle?.trim() || `GeoBuzz Reminder: ${rule.name}`;
  const body =
    rule.action.reminderMessage?.trim() || `You arrived near ${rule.location.name}`;

  try {
    window.dispatchEvent(
      new CustomEvent('geobuzz-reminder', {
        detail: {
          ruleId: rule.id,
          ruleName: rule.name,
          title,
          body,
          oneTime: Boolean(rule.action.isOneTime),
        },
      }),
    );
  } catch {
    // ignore in non-browser test contexts
  }

  if (context.sandbox) {
    return {
      outcome: 'SIMULATED',
      message: `Reminder queued in the lab: "${title}" - ${body}`,
    };
  }

  if (typeof Notification !== 'undefined') {
    if (Notification.permission === 'granted') {
      try {
        new Notification(title, { body });
        return {
          outcome: 'EXECUTED',
          message: `Notification shown: "${title}" - ${body}`,
        };
      } catch {
        // fall through to in-app reminder outcome
      }
    } else if (Notification.permission === 'default') {
      try {
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
          new Notification(title, { body });
          return {
            outcome: 'EXECUTED',
            message: `Notification shown: "${title}" - ${body}`,
          };
        }
      } catch {
        // fall through
      }
    }
  }

  return {
    outcome: 'SIMULATED',
    message: `Reminder shown in GeoBuzz: "${title}" - ${body} (browser notifications not granted)`,
  };
}

export async function executeRuleAction(
  rule: Rule,
  triggerEvent: string,
  context: ActionExecutionContext = {},
): Promise<ActionExecutionResult> {
  let result: ActionExecutionResult;

  switch (rule.action.type) {
    case 'ALARM': {
      const seconds = rule.action.alarmDurationSeconds ?? 15;
      if (context.sandbox && !context.allowAudio) {
        result = {
          outcome: 'SIMULATED',
          message: `Musical alarm simulated for ${seconds}s, looping with volume ramp (audio muted in scenario sandbox).`,
        };
      } else {
        try {
          await playAlarm(seconds, rule.name);
          result = {
            outcome: 'EXECUTED',
            message: `Musical alarm started for ${seconds}s (looping with volume ramp).`,
          };
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Alarm audio failed.';
          result = {
            outcome: message.toLowerCase().includes('blocked') ? 'BLOCKED' : 'FAILED',
            message,
          };
        }
      }
      break;
    }
    case 'SOUND_PROFILE':
      result = executeSoundProfile(rule, triggerEvent);
      break;
    case 'WIFI':
      result = {
        outcome: 'UNSUPPORTED',
        message:
          'Wi-Fi automation requires the Android app. The browser cannot toggle device Wi-Fi; no hardware action was performed.',
      };
      break;
    case 'BLUETOOTH':
      result = {
        outcome: 'UNSUPPORTED',
        message:
          'Bluetooth automation requires the Android app. The browser cannot toggle Bluetooth; no hardware action was performed.',
      };
      break;
    case 'REMINDER':
      result = await executeReminderAction(rule, context);
      break;
    default:
      result = {
        outcome: 'UNSUPPORTED',
        message: `Unsupported action type: ${String((rule.action as { type?: string }).type)}`,
      };
  }

  emitDebugEvent({
    kind: 'ACTION',
    outcome: result.outcome,
    message: `${rule.name}: ${result.message}`,
    ruleId: rule.id,
    ruleName: rule.name,
    triggerEvent,
    actionType: rule.action.type,
    latitude: context.latitude,
    longitude: context.longitude,
    accuracy: context.accuracy,
    distance: context.distance,
    details: { simulatedSoundProfile },
  });

  return result;
}
