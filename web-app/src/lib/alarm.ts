const ALARM_URL = `${import.meta.env.BASE_URL}sounds/geobuzz-alarm.wav`;
const START_GAIN = 0.15;
const MAX_GAIN = 1.0;
const MAX_RAMP_SECONDS = 8;
const START_DELAY_SECONDS = 0.02;
const RESUME_TIMEOUT_MS = 2000;
const BLOCKED_MESSAGE =
  'The browser blocked alarm audio. Tap "Test sound" or Test trigger again and allow sound for this site.';

let context: AudioContext | null = null;
function unlockAudio() {
  try {
    const ctx = getContext();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    if (!cachedBuffer) void loadAlarmBuffer(ctx).catch(() => {});
  } catch {
    // Audio not supported; playback will report the issue when triggered.
  }
}
// Unlock audio on the first user interaction so later automatic alarms are
// allowed by browser autoplay policies.
window.addEventListener('pointerdown', unlockAudio, { passive: true });
window.addEventListener('keydown', unlockAudio);

let alarmData: Promise<ArrayBuffer> | null = null;
let cachedBuffer: { context: AudioContext; buffer: AudioBuffer } | null = null;
let activeSource: AudioBufferSourceNode | null = null;
let activeGain: GainNode | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let playbackId = 0;

function getContext(): AudioContext {
  if (context) return context;
  const AudioContextCtor =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextCtor) {
    throw new Error('Alarm audio is not supported in this browser.');
  }
  context = new AudioContextCtor();
  return context;
}

function loadAlarmData(): Promise<ArrayBuffer> {
  if (!alarmData) {
    alarmData = fetch(ALARM_URL, { cache: 'force-cache' })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Could not load alarm sound (${response.status}).`);
        }
        return response.arrayBuffer();
      })
      .catch((error) => {
        alarmData = null;
        throw error;
      });
  }
  return alarmData;
}

async function loadAlarmBuffer(ctx: AudioContext): Promise<AudioBuffer> {
  if (cachedBuffer?.context === ctx) return cachedBuffer.buffer;
  const bytes = (await loadAlarmData()).slice(0);
  try {
    const buffer = await ctx.decodeAudioData(bytes);
    cachedBuffer = { context: ctx, buffer };
    return buffer;
  } catch {
    throw new Error('Could not decode the bundled alarm sound.');
  }
}

function clearPlayback() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (activeSource) {
    const source = activeSource;
    activeSource = null;
    try {
      source.stop();
    } catch {
      // Source may already have ended.
    }
    try {
      source.disconnect();
    } catch {
      // Already disconnected.
    }
  }
  if (activeGain) {
    try {
      activeGain.disconnect();
    } catch {
      // Already disconnected.
    }
    activeGain = null;
  }
}

export function stopAlarm() {
  playbackId += 1;
  clearPlayback();
  window.dispatchEvent(new Event('geobuzz-alarm-stopped'));
}

function isRunning(ctx: AudioContext): boolean {
  return ctx.state === 'running';
}

async function ensureRunning(ctx: AudioContext, resumePromise: Promise<void>) {
  if (isRunning(ctx)) return;
  let timeout: ReturnType<typeof setTimeout> | null = null;
  try {
    await Promise.race([
      resumePromise,
      new Promise<void>((resolve) => {
        timeout = setTimeout(resolve, RESUME_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
  if (!isRunning(ctx)) throw new Error(BLOCKED_MESSAGE);
}

export async function playAlarm(seconds = 15, name = 'Alarm test') {
  stopAlarm();
  const duration = Math.min(
    300,
    Math.max(1, Number.isFinite(seconds) ? seconds : 15),
  );
  const myId = playbackId;
  const ctx = getContext();
  // Resume synchronously while the caller's click/keypress gesture is active;
  // the local audio file is fetched and decoded afterwards.
  const resumePromise =
    ctx.state === 'suspended'
      ? ctx.resume().catch(() => {})
      : Promise.resolve();
  const buffer = await loadAlarmBuffer(ctx);
  if (myId !== playbackId) return;
  await ensureRunning(ctx, resumePromise);
  if (myId !== playbackId) return;

  const gain = ctx.createGain();
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.connect(gain);
  gain.connect(ctx.destination);

  const startAt = ctx.currentTime + START_DELAY_SECONDS;
  const rampSeconds = Math.min(duration, MAX_RAMP_SECONDS);
  gain.gain.setValueAtTime(START_GAIN, startAt);
  gain.gain.linearRampToValueAtTime(MAX_GAIN, startAt + rampSeconds);

  activeSource = source;
  activeGain = gain;
  source.start(startAt);
  window.dispatchEvent(new CustomEvent('geobuzz-alarm-started', { detail: name }));
  timer = setTimeout(stopAlarm, duration * 1000);
}

// Warm the browser cache with the bundled audio so playback works offline and
// starts promptly on the first alarm.
void loadAlarmData().catch(() => {});
window.addEventListener('pagehide', stopAlarm);
