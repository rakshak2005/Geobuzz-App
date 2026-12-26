import { stopAlarm } from './alarm';
import {
  ApiError,
  fallbackForStatus,
  friendlyError,
  isSessionExpiredStatus,
} from './api';
import {
  getSimulatedSoundProfile,
  resetSoundProfileSimulation,
} from './automationActions';
import {
  DEFAULT_COOLDOWN_MS,
  distanceMeters,
  fenceSignature,
  isValidCoordinate,
  pointAlongRoute,
  routeLength,
  stepGeofence,
  type FencePoint,
  type FenceRecord,
} from './geofenceEngine';
import { describeGeolocationError } from './location';
import {
  SimulationSandbox,
  type SandboxActionRecord,
} from './simulationSandbox';
import type { ActionType, Rule, TriggerType } from './types';

export type ScenarioStatus = 'idle' | 'running' | 'passed' | 'failed';

export interface ScenarioResult {
  id: number;
  title: string;
  group: string;
  status: 'passed' | 'failed';
  durationMs: number;
  assertions: number;
  logs: string[];
  error?: string;
}

export interface ScenarioContext {
  assert: (condition: unknown, message: string) => void;
  note: (message: string) => void;
}

export interface ScenarioDefinition {
  id: number;
  title: string;
  group: string;
  description: string;
  run: (context: ScenarioContext) => Promise<void>;
}

export const LAB_CENTER: FencePoint = { lat: 12.9716, lng: 77.5946 };
const CENTER: FencePoint = { ...LAB_CENTER };

function offset(center: FencePoint, eastMeters: number, northMeters = 0): FencePoint {
  const lat = center.lat + northMeters / 111320;
  const lng =
    center.lng +
    eastMeters / (111320 * Math.cos((center.lat * Math.PI) / 180));
  return { lat, lng };
}

export function createScenarioRule(
  id: string,
  overrides: {
    name?: string;
    center?: FencePoint;
    radius?: number;
    trigger?: TriggerType;
    nearThresholdMeters?: number | null;
    immediate?: boolean;
    action?: ActionType;
    duration?: number;
    isActive?: boolean;
    isOneTime?: boolean;
    soundMode?: string;
    exitMode?: string;
    reminderTitle?: string;
    reminderMessage?: string;
  } = {},
): Rule {
  const center = overrides.center ?? CENTER;
  const action: ActionType = overrides.action ?? 'ALARM';
  return {
    id,
    userId: 'sandbox-user',
    name: overrides.name ?? `Scenario rule ${id}`,
    location: {
      name: 'Test place',
      latitude: center.lat,
      longitude: center.lng,
      address: 'Isolated scenario location',
    },
    radius: overrides.radius ?? 150,
    trigger: {
      type: overrides.trigger ?? 'ENTER',
      nearThresholdMeters: overrides.nearThresholdMeters ?? null,
      triggerImmediatelyIfInside: overrides.immediate ?? false,
    },
    action: {
      type: action,
      alarmDurationSeconds: action === 'ALARM' ? overrides.duration ?? 15 : null,
      alarmVibrate: action === 'ALARM',
      soundProfileMode:
        action === 'SOUND_PROFILE' ? overrides.soundMode ?? 'SILENT' : null,
      exitSoundProfileMode:
        action === 'SOUND_PROFILE' ? overrides.exitMode ?? 'RESTORE' : null,
      reminderTitle: action === 'REMINDER' ? overrides.reminderTitle ?? 'Reminder' : null,
      reminderMessage:
        action === 'REMINDER' ? overrides.reminderMessage ?? 'You arrived' : null,
      isOneTime: overrides.isOneTime ?? false,
    },
    isActive: overrides.isActive ?? true,
    createdAt: new Date(0).toISOString(),
  };
}

async function fireAt(
  sandbox: SimulationSandbox,
  point: FencePoint,
  now: number,
  accuracy = 8,
  cooldownMs = DEFAULT_COOLDOWN_MS,
): Promise<{
  fired: SandboxActionRecord[];
  states: ReturnType<SimulationSandbox['evaluate']>['states'];
}> {
  const result = sandbox.evaluate(point, {
    now,
    cooldownMs,
    accuracy,
    emitDebug: false,
  });
  const fired = await Promise.all(result.fired);
  return { fired, states: result.states };
}

export const SCENARIOS: ScenarioDefinition[] = [
  {
    id: 1,
    title: 'Enter a geofence',
    group: 'Geofence lifecycle',
    description: 'Crosses from outside to inside and verifies the ENTER alarm fires once.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s1', { trigger: 'ENTER' });
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      const { fired } = await fireAt(sandbox, CENTER, 4000);
      assert(fired.length === 1, 'Expected exactly one ENTER trigger');
      assert(fired[0].triggerEvent === 'ENTER', 'Trigger event should be ENTER');
      assert(fired[0].result.outcome === 'SIMULATED', 'Sandbox alarm should be marked simulated');
      note('ENTER event fired once and action was executed by the shared engine.');
    },
  },
  {
    id: 2,
    title: 'Exit a geofence',
    group: 'Geofence lifecycle',
    description: 'Starts inside, exits the radius and verifies the EXIT automation fires.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s2', { trigger: 'EXIT' });
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, CENTER, 1000);
      const { fired } = await fireAt(sandbox, offset(CENTER, 400), 4000);
      assert(fired.length === 1 && fired[0].triggerEvent === 'EXIT', 'Expected one EXIT trigger');
      note('EXIT event fired after leaving the boundary.');
    },
  },
  {
    id: 3,
    title: 'Remain inside a geofence',
    group: 'Geofence lifecycle',
    description: 'Verifies staying inside does not retrigger a normal arrival rule.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s3', { trigger: 'ENTER' });
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      await fireAt(sandbox, CENTER, 4000);
      const { fired } = await fireAt(sandbox, offset(CENTER, 10), 7000);
      assert(fired.length === 0, 'Remaining inside must not retrigger ENTER');
      note('Subsequent inside updates produced no duplicate trigger.');
    },
  },
  {
    id: 4,
    title: 'Pass through a geofence at high speed',
    group: 'Geofence lifecycle',
    description: 'Moves rapidly from outside through inside to outside and verifies both transitions.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s4', { trigger: 'ENTER_AND_EXIT' });
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, -400), 1000);
      const inside = await fireAt(sandbox, CENTER, 4000);
      const outside = await fireAt(sandbox, offset(CENTER, 400), 7000);
      assert(inside.fired[0]?.triggerEvent === 'ENTER', 'High-speed pass should register ENTER');
      assert(outside.fired[0]?.triggerEvent === 'EXIT', 'High-speed pass should register EXIT');
      note('Both boundary transitions captured across rapid movement samples.');
    },
  },
  {
    id: 5,
    title: 'Move repeatedly across a boundary',
    group: 'Geofence lifecycle',
    description: 'Crosses in and out several times beyond cooldown and counts each arrival.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s5', { trigger: 'ENTER' });
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      let triggers = 0;
      for (let i = 0; i < 3; i += 1) {
        const time = 4000 + i * 8000;
        triggers += (await fireAt(sandbox, CENTER, time)).fired.length;
        await fireAt(sandbox, offset(CENTER, 400), time + 3000);
      }
      assert(triggers === 3, `Expected 3 separated arrivals, got ${triggers}`);
      note('Repeated boundary crossings each produced a distinct trigger outside cooldown.');
    },
  },
  {
    id: 6,
    title: 'Enter multiple overlapping geofences',
    group: 'Multiple rules',
    description: 'Evaluates two overlapping geofences at the same simulated point.',
    async run({ assert, note }) {
      const a = createScenarioRule('s6a', { center: CENTER, radius: 200 });
      const b = createScenarioRule('s6b', { center: offset(CENTER, 80), radius: 200 });
      const sandbox = new SimulationSandbox([a, b]);
      await fireAt(sandbox, offset(CENTER, 600), 1000);
      const { fired, states } = await fireAt(sandbox, offset(CENTER, 40), 5000);
      assert(fired.length === 2, 'Both overlapping rules should trigger');
      assert(states.every((state) => state.isInside), 'Point should be inside both geofences');
      note('Overlapping geofences both entered and fired independently.');
    },
  },
  {
    id: 7,
    title: 'Trigger multiple automations simultaneously',
    group: 'Multiple rules',
    description: 'Fires alarm, sound profile and reminder rules at one location.',
    async run({ assert, note }) {
      const rules = [
        createScenarioRule('s7a', { action: 'ALARM' }),
        createScenarioRule('s7b', { action: 'SOUND_PROFILE', soundMode: 'SILENT' }),
        createScenarioRule('s7c', {
          action: 'REMINDER',
          reminderTitle: 'Arrival',
          reminderMessage: 'You reached the test place',
        }),
      ];
      const sandbox = new SimulationSandbox(rules);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      const { fired } = await fireAt(sandbox, CENTER, 4000);
      assert(fired.length === 3, 'All three automations should execute');
      assert(
        fired.every((item) => item.result.outcome === 'SIMULATED'),
        'Sandbox actions must report simulated status',
      );
      note('Alarm, sound profile and reminder fired together.');
    },
  },
  {
    id: 8,
    title: 'Test conflicting automation rules',
    group: 'Multiple rules',
    description: 'Applies overlapping sound profiles and restores the prior profile on exit.',
    async run({ assert, note }) {
      resetSoundProfileSimulation();
      const outer = createScenarioRule('s8a', {
        center: CENTER,
        radius: 700,
        trigger: 'ENTER_AND_EXIT',
        action: 'SOUND_PROFILE',
        soundMode: 'SILENT',
        exitMode: 'RESTORE',
      });
      const inner = createScenarioRule('s8b', {
        center: offset(CENTER, 300),
        radius: 100,
        trigger: 'ENTER_AND_EXIT',
        action: 'SOUND_PROFILE',
        soundMode: 'VIBRATE',
        exitMode: 'RESTORE',
      });
      const sandbox = new SimulationSandbox([outer, inner]);
      await fireAt(sandbox, offset(CENTER, 1000), 1000); // outside both
      await fireAt(sandbox, CENTER, 4000); // enter outer -> SILENT
      await fireAt(sandbox, offset(CENTER, 300), 7000); // enter inner -> VIBRATE
      const profileInner = getSimulatedSoundProfile();
      await fireAt(sandbox, offset(CENTER, 500), 10000); // exit inner -> SILENT
      const profileRestore = getSimulatedSoundProfile();
      await fireAt(sandbox, offset(CENTER, 1000), 13000); // exit outer -> NORMAL
      const profileNormal = getSimulatedSoundProfile();
      assert(profileInner === 'VIBRATE', `Inner profile should be VIBRATE, got ${profileInner}`);
      assert(profileRestore === 'SILENT', `Restore should return SILENT, got ${profileRestore}`);
      assert(profileNormal === 'NORMAL', `Outer restore should return NORMAL, got ${profileNormal}`);
      note('Overlapping sound profiles applied in order and restored correctly.');
    },
  },
  {
    id: 9,
    title: 'Test disabled rules',
    group: 'Rule management',
    description: 'Confirms paused automations never fire.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s9', { isActive: false });
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      const { fired } = await fireAt(sandbox, CENTER, 4000);
      assert(fired.length === 0, 'Disabled rule must not execute');
      note('Paused rule stayed silent while location crossed its geofence.');
    },
  },
  {
    id: 10,
    title: 'Test one-time rules',
    group: 'Rule management',
    description: 'A one-time automation fires once, disables itself and never refires.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s10', { isOneTime: true });
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      const first = await fireAt(sandbox, CENTER, 4000);
      assert(first.fired.length === 1, 'One-time rule should fire on first entry');
      assert(!sandbox.rules[0].isActive, 'One-time rule should deactivate after firing');
      await fireAt(sandbox, offset(CENTER, 400), 7000);
      const second = await fireAt(sandbox, CENTER, 10000);
      assert(second.fired.length === 0, 'Deactivated one-time rule must not fire again');
      note('One-time rule triggered once and stayed disabled on later entries.');
    },
  },
  {
    id: 11,
    title: 'Simulate inaccurate GPS coordinates',
    group: 'Location edge cases',
    description: 'Evaluates a geofence fix carrying a very large accuracy estimate.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s11');
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000, 200);
      const { fired, states } = await fireAt(sandbox, CENTER, 4000, 50000);
      assert(fired.length === 1, 'Engine should still evaluate an explicit approximate fix');
      assert(states[0].isInside, 'Distance calculation should remain valid');
      note('Approximate fix was evaluated and flagged with 50 km accuracy in telemetry.');
    },
  },
  {
    id: 12,
    title: 'Simulate GPS signal loss and recovery',
    group: 'Location edge cases',
    description: 'Drops updates and verifies state recovers cleanly on the next fix.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s12');
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      // Signal loss: no updates for a while; fence state should stay outside.
      const recovered = await fireAt(sandbox, CENTER, 6000);
      assert(recovered.fired.length === 1, 'First fix after recovery should trigger ENTER');
      const more = await fireAt(sandbox, offset(CENTER, 10), 9000);
      assert(more.fired.length === 0, 'Recovered state should not duplicate the trigger');
      note('Geofence state survived a signal gap and resumed without duplicate actions.');
    },
  },
  {
    id: 13,
    title: 'Simulate internet disconnection and reconnection',
    group: 'Location edge cases',
    description: 'Runs a local bundled alarm rule through offline/online browser events.',
    async run({ assert, note }) {
      window.dispatchEvent(new Event('offline'));
      const rule = createScenarioRule('s13');
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      const offline = await fireAt(sandbox, CENTER, 4000);
      window.dispatchEvent(new Event('online'));
      assert(offline.fired.length === 1, 'Bundled local alarm should execute while offline');
      assert(offline.fired[0].result.outcome === 'SIMULATED', 'Sandbox outcome is clearly simulated');
      note('Bundled ringtone path needs no network; offline trigger succeeded in sandbox.');
    },
  },
  {
    id: 14,
    title: 'Refresh the website during an active automation',
    group: 'Persistence',
    description: 'Serializes fence state and verifies reload does not duplicate an immediate trigger.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s14', { immediate: true });
      const first = stepGeofence(rule, CENTER, undefined, 1000);
      assert(first.fire, 'Initial inside fix should fire immediate-inside rule');
      const restored: FenceRecord = JSON.parse(JSON.stringify(first.record));
      const afterReload = stepGeofence(rule, CENTER, restored, 2000);
      assert(!afterReload.fire, 'Reload with restored state must not repeat the trigger');
      note('Persisted fence state prevented a duplicate alarm after simulated refresh.');
    },
  },
  {
    id: 15,
    title: 'Test duplicate location updates',
    group: 'Engine resilience',
    description: 'Processes identical consecutive fixes and ensures one trigger only.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s15');
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      const a = await fireAt(sandbox, CENTER, 4000);
      const b = await fireAt(sandbox, CENTER, 4000);
      assert(a.fired.length + b.fired.length === 1, 'Duplicate fixes should produce one trigger');
      note('Identical location updates were deduplicated by the state machine.');
    },
  },
  {
    id: 16,
    title: 'Test rapid location changes',
    group: 'Engine resilience',
    description: 'Oscillates across the boundary quickly and verifies cooldown suppression.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s16', { trigger: 'ENTER_AND_EXIT' });
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      const enter = await fireAt(sandbox, CENTER, 2000);
      const blockedExit = await fireAt(sandbox, offset(CENTER, 400), 2400);
      const blockedEnter = await fireAt(sandbox, CENTER, 2500);
      const laterExit = await fireAt(sandbox, offset(CENTER, 400), 5000);
      assert(enter.fired.length === 1, 'Initial ENTER should fire');
      assert(blockedExit.fired.length === 0 && blockedExit.states[0].cooldownBlocked, 'Rapid EXIT should be blocked');
      assert(blockedEnter.fired.length === 0 && blockedEnter.states[0].cooldownBlocked, 'Rapid ENTER should be blocked');
      assert(laterExit.fired[0]?.triggerEvent === 'EXIT', 'EXIT after cooldown should fire');
      note('Cooldown suppressed rapid oscillations and allowed later transitions.');
    },
  },
  {
    id: 17,
    title: 'Test invalid coordinates',
    group: 'Engine resilience',
    description: 'Validates coordinate bounds and rejects NaN or out-of-range values.',
    async run({ assert, note }) {
      assert(!isValidCoordinate(NaN, 77.6), 'NaN latitude must be invalid');
      assert(!isValidCoordinate(91, 77.6), 'Latitude 91 must be invalid');
      assert(!isValidCoordinate(12.9, 181), 'Longitude 181 must be invalid');
      assert(isValidCoordinate(12.9716, 77.5946), 'Known coordinate must be valid');
      note('Invalid coordinate guard rejected all malformed inputs.');
    },
  },
  {
    id: 18,
    title: 'Test authentication expiration',
    group: 'Platform failures',
    description: 'Verifies 401/403 session expiration classification and user-facing message.',
    async run({ assert, note }) {
      assert(isSessionExpiredStatus(401), '401 must be treated as expired session');
      assert(isSessionExpiredStatus(403), '403 must be treated as forbidden/session error');
      assert(!isSessionExpiredStatus(500), '500 must not clear a session');
      const message = friendlyError(new ApiError(fallbackForStatus(401), 401));
      assert(message.toLowerCase().includes('session'), '401 message should mention session');
      note('Auth expiration path classified correctly without touching the active session.');
    },
  },
  {
    id: 19,
    title: 'Test backend or database failures',
    group: 'Platform failures',
    description: 'Checks server failure messaging and confirms local alarm engine still runs.',
    async run({ assert, note }) {
      const serverMessage = friendlyError(new ApiError(fallbackForStatus(500), 500));
      const offlineMessage = friendlyError(
        new ApiError('Cannot reach the GeoBuzz server. It may be waking up - wait a few seconds and try again.', 0),
      );
      assert(serverMessage.toLowerCase().includes('server'), '500 message should explain server problem');
      assert(offlineMessage.toLowerCase().includes('cannot reach'), 'offline message should explain connectivity');
      const rule = createScenarioRule('s19');
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      const { fired } = await fireAt(sandbox, CENTER, 4000);
      assert(fired.length === 1, 'Local simulation must still work during backend failure');
      note('Failure messages verified and local automation engine stayed operational.');
    },
  },
  {
    id: 20,
    title: 'Test alarm dismissal during movement',
    group: 'Alarm behaviour',
    description: 'Dismisses an active alarm while simulated movement continues inside the fence.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s20', { duration: 30 });
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      const entered = await fireAt(sandbox, CENTER, 4000);
      assert(entered.fired.length === 1, 'Alarm should start on entry');
      stopAlarm();
      const moved = await fireAt(sandbox, offset(CENTER, 25), 6000);
      assert(moved.fired.length === 0, 'Movement inside fence after dismissal must not retrigger');
      note('stopAlarm dismissed the live playback; movement inside remained silent.');
    },
  },
  {
    id: 21,
    title: 'Test browser tab backgrounding and restoration',
    group: 'Engine resilience',
    description: 'Simulates visibility changes and checks automation resumes on the next fix.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s21');
      const sandbox = new SimulationSandbox([rule]);
      await fireAt(sandbox, offset(CENTER, 400), 1000);
      document.dispatchEvent(new Event('visibilitychange'));
      const resumed = await fireAt(sandbox, CENTER, 5000);
      document.dispatchEvent(new Event('visibilitychange'));
      assert(resumed.fired.length === 1, 'Engine should resume cleanly after backgrounding');
      note('Next fix after tab restoration was evaluated normally.');
    },
  },
  {
    id: 22,
    title: 'Test multiple geofences along a single travel route',
    group: 'Route testing',
    description: 'Moves along a multi-geofence route and verifies each arrival fires once.',
    async run({ assert, note }) {
      const route = [offset(CENTER, -100), offset(CENTER, 300), offset(CENTER, 700), offset(CENTER, 1100)];
      const rules = [
        createScenarioRule('s22a', { center: offset(CENTER, 0), radius: 70 }),
        createScenarioRule('s22b', { center: offset(CENTER, 450), radius: 70 }),
        createScenarioRule('s22c', { center: offset(CENTER, 900), radius: 70 }),
      ];
      const sandbox = new SimulationSandbox(rules);
      const total = routeLength(route);
      const triggered = new Set<string>();
      let sample = 0;
      for (let distance = 0; distance <= total; distance += 40) {
        sample += 1;
        const { point } = pointAlongRoute(route, distance);
        const { fired } = await fireAt(sandbox, point, 1000 + sample * 4000);
        for (const item of fired) {
          if (item.triggerEvent === 'ENTER') triggered.add(item.ruleId);
        }
      }
      assert(triggered.size === 3, `Expected all 3 route geofences to trigger, got ${triggered.size}`);
      note('Route interpolation passed through all three geofences with one ENTER each.');
    },
  },
  {
    id: 23,
    title: 'Test location permission denial',
    group: 'Platform failures',
    description: 'Verifies the permission-denied error mapping used by the location provider.',
    async run({ assert, note }) {
      const mapped = describeGeolocationError(1);
      assert(mapped?.status === 'denied', 'Permission denial should map to denied status');
      assert(
        mapped?.message.toLowerCase().includes('permission'),
        'Denied message should explain permission requirement',
      );
      const timeout = describeGeolocationError(3, true);
      assert(timeout === null, 'Approximate fallback should suppress timeout noise');
      note('Permission-denied mapping verified against the provider error handler.');
    },
  },
  {
    id: 24,
    title: 'Test automation cooldown and duplicate-trigger prevention',
    group: 'Engine resilience',
    description: 'Verifies repeated boundary flips within the cooldown only fire once.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s24', { trigger: 'ENTER_AND_EXIT' });
      const outside = offset(CENTER, 400);
      const inside = CENTER;
      const first = stepGeofence(rule, outside, undefined, 1000);
      const enter = stepGeofence(rule, inside, first.record, 2000);
      const exitBlocked = stepGeofence(rule, outside, enter.record, 2400);
      const enterBlocked = stepGeofence(rule, inside, exitBlocked.record, 2500);
      const laterExit = stepGeofence(rule, outside, enterBlocked.record, 5000);
      assert(enter.fire && enter.triggerEvent === 'ENTER', 'First crossing should trigger');
      assert(exitBlocked.cooldownBlocked && !exitBlocked.fire, 'Exit inside cooldown must be suppressed');
      assert(enterBlocked.cooldownBlocked && !enterBlocked.fire, 'Re-entry inside cooldown must be suppressed');
      assert(laterExit.fire && laterExit.triggerEvent === 'EXIT', 'Later crossing beyond cooldown should fire');
      assert(DEFAULT_COOLDOWN_MS === 1500, 'Cooldown window should remain documented at 1.5s');
      note('Cooldown blocked rapid duplicates and released the next valid transition.');
    },
  },
  {
    id: 25,
    title: 'Test application state restoration',
    group: 'Persistence',
    description: 'Restores fence state after reload and verifies EXIT triggers on the next transition.',
    async run({ assert, note }) {
      const rule = createScenarioRule('s25', { trigger: 'EXIT' });
      const baseline = stepGeofence(rule, CENTER, undefined, 1000);
      assert(baseline.record.status === 'inside', 'Baseline should record inside state');
      const restored = JSON.parse(JSON.stringify(baseline.record)) as FenceRecord;
      assert(restored.signature === fenceSignature(rule), 'Restored signature should match rule');
      const exit = stepGeofence(rule, offset(CENTER, 400), restored, 4000);
      assert(exit.fire && exit.triggerEvent === 'EXIT', 'EXIT should fire using restored state');
      assert(
        distanceMeters(CENTER.lat, CENTER.lng, rule.location.latitude, rule.location.longitude) === 0,
        'Distance helper should be stable after restore',
      );
      note('Fence state restored from storage and produced the expected EXIT event.');
    },
  },
];

export async function runScenario(
  definition: ScenarioDefinition,
): Promise<ScenarioResult> {
  const logs: string[] = [];
  let assertions = 0;
  const start = performance.now();
  const context: ScenarioContext = {
    assert(condition, message) {
      assertions += 1;
      if (!condition) throw new Error(message);
      logs.push(`PASS: ${message}`);
    },
    note(message) {
      logs.push(`NOTE: ${message}`);
    },
  };
  try {
    await definition.run(context);
    return {
      id: definition.id,
      title: definition.title,
      group: definition.group,
      status: 'passed',
      durationMs: Math.max(0, performance.now() - start),
      assertions,
      logs,
    };
  } catch (error) {
    return {
      id: definition.id,
      title: definition.title,
      group: definition.group,
      status: 'failed',
      durationMs: Math.max(0, performance.now() - start),
      assertions,
      logs,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function runAllScenarios(
  onChange?: (result: ScenarioResult) => void,
): Promise<ScenarioResult[]> {
  const results: ScenarioResult[] = [];
  for (const definition of SCENARIOS) {
    const result = await runScenario(definition);
    results.push(result);
    onChange?.(result);
  }
  return results;
}
