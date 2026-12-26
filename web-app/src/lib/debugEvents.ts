export type DebugEventKind =
  | 'LOCATION'
  | 'STATE'
  | 'TRIGGER'
  | 'ACTION'
  | 'COOLDOWN'
  | 'REMINDER'
  | 'ERROR'
  | 'INFO'
  | 'SCENARIO';

export type ExecutionOutcome =
  | 'EXECUTED'
  | 'SIMULATED'
  | 'UNSUPPORTED'
  | 'FAILED'
  | 'BLOCKED'
  | 'INFO';

export interface DebugEvent {
  id: string;
  timestamp: number;
  kind: DebugEventKind;
  outcome: ExecutionOutcome;
  message: string;
  ruleId?: string;
  ruleName?: string;
  triggerEvent?: string;
  actionType?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  distance?: number;
  details?: Record<string, unknown>;
}

const MAX_EVENTS = 600;
const listeners = new Set<(events: DebugEvent[]) => void>();
let events: DebugEvent[] = [];
let sequence = 0;

function notify() {
  const snapshot = events.slice();
  for (const listener of listeners) listener(snapshot);
}

export function emitDebugEvent(
  event: Omit<DebugEvent, 'id' | 'timestamp'> & {
    id?: string;
    timestamp?: number;
  },
): DebugEvent {
  sequence += 1;
  const full: DebugEvent = {
    ...event,
    id: event.id ?? `evt-${Date.now()}-${sequence}`,
    timestamp: event.timestamp ?? Date.now(),
  };
  events.push(full);
  if (events.length > MAX_EVENTS) events = events.slice(-MAX_EVENTS);
  notify();
  try {
    window.dispatchEvent(
      new CustomEvent<DebugEvent>('geobuzz-debug-event', { detail: full }),
    );
  } catch {
    // Non-browser contexts (unit scripts) still keep the in-memory buffer.
  }
  return full;
}

export function clearDebugEvents() {
  events = [];
  notify();
}

export function getDebugEvents(): DebugEvent[] {
  return events.slice();
}

export function subscribeDebugEvents(
  listener: (events: DebugEvent[]) => void,
): () => void {
  listeners.add(listener);
  listener(events.slice());
  return () => listeners.delete(listener);
}
