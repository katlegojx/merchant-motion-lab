const STORAGE_KEY = "merchant.motion.sound";

let ctx: AudioContext | null = null;
let muted: boolean = readMuted();

function readMuted(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "off";
  } catch {
    return false;
  }
}

function writeMuted(value: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, value ? "off" : "on");
  } catch {
    // ignore
  }
}

export function isSoundMuted(): boolean {
  if (typeof document !== "undefined" && document.documentElement.dataset.sound === "off") {
    return true;
  }
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return true;
  }
  return muted;
}

export function setSoundMuted(value: boolean): void {
  muted = value;
  writeMuted(value);
}

export function toggleSound(): boolean {
  setSoundMuted(!muted);
  return muted;
}

function getContext(): AudioContext | null {
  if (isSoundMuted()) return null;
  if (ctx) return ctx;
  const Ctor =
    (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Play a short tone. Safe to call when muted or unsupported. */
export function playTone(
  frequency: number,
  durationMs: number = 120,
  type: OscillatorType = "sine",
  gain: number = 0.06,
): void {
  const audio = getContext();
  if (!audio) return;
  try {
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    g.gain.value = gain;
    osc.connect(g);
    g.connect(audio.destination);
    const now = audio.currentTime;
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    osc.start(now);
    osc.stop(now + durationMs / 1000 + 0.02);
  } catch {
    // ignore
  }
}

/** Convenience FX: success chime. */
export function fxSuccess(): void {
  playTone(660, 90, "sine", 0.05);
  window.setTimeout(() => playTone(880, 110, "sine", 0.05), 90);
}

/** Convenience FX: soft click. */
export function fxClick(): void {
  playTone(440, 60, "square", 0.03);
}

/** Convenience FX: warning. */
export function fxWarn(): void {
  playTone(330, 140, "sawtooth", 0.04);
}
