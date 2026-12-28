/**
 * The game's sounds: twelve short cues, each made in code with the Web Audio API (oscillators, filtered noise and
 * envelopes; no audio files). One AudioContext, made on the player's first tap or key while Sound isn't Off; a browser
 * without Web Audio, or one that refuses it, leaves the game silent and nothing fails.
 *
 * Every cue goes through play(), which decides whether it sounds:
 *   - the Sound setting (Off, Low, On), kept on this device as Motion is; On by default;
 *   - never while the page is hidden, off the game screen, or while the return card is up (that card's own figure
 *     excepted), nor in the moment after the page comes back into view;
 *   - at most one of each cue every GAP_MS (longer for CUE_GAP_MS's: one booking stamps two cards, a fleet rolls often) and
 *     MAX_VOICES at once; at the two fastest test speeds only pay, loss and alert, at half loudness, FAST_GAP_MS apart;
 *   - a key plays once (a pay card's figure, seen again, is silent).
 * Each cue sits in its own gain into the master: the level, then a limiter, so three together never clip. A cue's nodes
 * are disconnected when its last source ends; nothing runs while nothing plays.
 */
export type Cue = "press" | "book" | "stamp" | "roll" | "arrive" | "pay" | "loss" | "won" | "lost" | "hire" | "buy" | "alert";
export const CUES: readonly Cue[] = ["press", "book", "stamp", "roll", "arrive", "pay", "loss", "won", "lost", "hire", "buy", "alert"];

export type SoundLevel = "off" | "low" | "on";
export const SOUND_LEVELS: readonly SoundLevel[] = ["off", "low", "on"];
const KEY = "lanes.sound";
/** The master gain of each level: Low sits about 9 dB under On. */
export const LEVEL_GAIN: Record<SoundLevel, number> = { off: 0, low: 0.35, on: 1 };

/** The shortest time between two of the same cue, and the most cues sounding at once. */
export const GAP_MS = 350;
/** Longer for what repeats: a booking's stamp lands on its ticket, then on the truck's card; a fleet pulls out and arrives often. */
export const CUE_GAP_MS: Partial<Record<Cue, number>> = { stamp: 4000, roll: 6000, arrive: 6000 };
export const MAX_VOICES = 3;
/** What still sounds at the two fastest test speeds, at FAST_GAIN. */
export const FAST_CUES: ReadonlySet<Cue> = new Set<Cue>(["pay", "loss", "alert"]);
export const FAST_GAIN = 0.5;
export const FAST_GAP_MS = 1500;
/** How long each cue sounds, in ms (its voice is counted until then). */
export const CUE_MS: Record<Cue, number> = { press: 50, book: 320, stamp: 220, roll: 1400, arrive: 1300, pay: 1000, loss: 950, won: 700, lost: 650, hire: 500, buy: 1000, alert: 600 };
/** The phone's buzz with a cue, in ms. */
export const BUZZ_MS: Partial<Record<Cue, number>> = { stamp: 15, pay: 22 };

const isLevel = (v: unknown): v is SoundLevel => v === "off" || v === "low" || v === "on";

/** The Sound setting on this device; On until the player chooses. */
export function soundLevel(): SoundLevel {
  try {
    const v = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    return isLevel(v) ? v : pageLevel;
  } catch {
    return pageLevel;
  }
}
/** The choice when storage is blocked: it holds for this page only. */
let pageLevel: SoundLevel = "on";

/** Keeps the player's choice; Low or On makes the context if there is none yet and plays the pay cue at that level. */
export function setSoundLevel(l: SoundLevel): void {
  pageLevel = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    // Storage blocked: pageLevel holds it.
  }
  if (master && ctx) master.gain.setValueAtTime(LEVEL_GAIN[l], ctx.currentTime);
  if (l === "off") return;
  wake();
  play("pay", { size: 2, sample: true });
}

/**
 * What the page is doing, read at each cue: on the game screen, at a fast test speed, the return card up, a video lesson
 * open (its own sound is then the only one).
 */
export interface SoundScene {
  inGame: boolean;
  fast: boolean;
  returning: boolean;
  watching?: boolean;
}
let scene: () => SoundScene = () => ({ inGame: false, fast: false, returning: false });
export function soundScene(fn: () => SoundScene): void {
  scene = fn;
}

const now = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());
let hushUntil = 0;
/** No cue for `ms` (the page just came back into view, or a world just opened), the return card's excepted. */
export function hushSound(ms: number): void {
  hushUntil = Math.max(hushUntil, now() + ms);
}

const lastAt = new Map<Cue, number>();
let voices: number[] = [];
const played = new Set<string>();

export interface PlayOptions {
  /** pay's step, 1 to 3 (paySize). */
  size?: 1 | 2 | 3;
  /** A cue with a key sounds once for it. */
  key?: string;
  /** The return card's figure: it sounds while the return card is up and through the hush. */
  returning?: boolean;
  /** The setting's own sample: it sounds on any screen. */
  sample?: boolean;
}

/**
 * Plays `cue` if it may sound now; true when it was let through (with no AudioContext yet, nothing is heard, but the
 * limits still count it, so a test can read them).
 */
export function play(cue: Cue, o: PlayOptions = {}): boolean {
  const level = soundLevel();
  if (level === "off") return false;
  if (typeof document !== "undefined" && document.hidden) return false;
  const sc = scene();
  if (!sc.inGame && !o.sample) return false;
  if (sc.watching && !o.sample) return false;
  const t = now();
  if (!o.returning && !o.sample && (sc.returning || t < hushUntil)) return false;
  if (sc.fast && !FAST_CUES.has(cue)) return false;
  if (o.key !== undefined && played.has(o.key)) return false;
  if (t - (lastAt.get(cue) ?? -Infinity) < (sc.fast ? FAST_GAP_MS : CUE_GAP_MS[cue] ?? GAP_MS)) return false;
  voices = voices.filter((end) => end > t);
  if (voices.length >= MAX_VOICES) return false;
  if (o.key !== undefined) {
    played.add(o.key);
    if (played.size > 300) played.delete(played.values().next().value as string);
  }
  lastAt.set(cue, t);
  voices.push(t + CUE_MS[cue]);
  buzz(cue);
  if (ctx && master && ctx.state !== "closed") {
    try {
      const out = ctx.createGain();
      out.gain.value = sc.fast ? FAST_GAIN : 1;
      out.connect(master);
      renderCue(ctx, out, cue, ctx.currentTime + 0.01, o.size ?? 1, [out]);
    } catch {
      // A context that refuses a node: this cue is silent, the game goes on.
    }
  }
  return true;
}

/** The pay cue's step from the load's profit in FD: under 500, under 1,500, and above. */
export function paySize(profitFd: number): 1 | 2 | 3 {
  return profitFd < 500 ? 1 : profitFd < 1500 ? 2 : 3;
}

function buzz(cue: Cue): void {
  const ms = BUZZ_MS[cue];
  if (!ms) return;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(ms);
  } catch {
    // No vibration here.
  }
}

// --- What calls which cue ------------------------------------------------------------------------

/** The cue for an order the player gave that went through: a load booked, a truck bought or ordered, a hire. */
export function actionCue(type: string): Cue | null {
  if (type === "book_load") return "book";
  if (type === "buy_asset" || type === "buy_listing") return "buy";
  if (type === "hire_crew") return "hire";
  return null;
}

/** The cue for a world event of the player's own: a hand bid cleared or beaten, a breakdown. */
export function eventCue(kind: string, handBid: boolean): Cue | null {
  if (kind === "won" && handBid) return "won";
  if (kind === "lostBid" && handBid) return "lost";
  if (kind === "breakdown") return "alert";
  return null;
}

const STOPPED = new Set(["idle", "loading", "parked", "repair"]);
const MOVING = new Set(["toPickup", "loaded", "repositioning"]);
/** The cue for one of the player's trucks changing status: pulling out, or reaching the receiver's dock. */
export function statusCue(was: string | undefined, is: string): Cue | null {
  if (was === undefined || was === is) return null;
  if (was === "loaded" && is === "unloading") return "arrive";
  if (STOPPED.has(was) && MOVING.has(is)) return "roll";
  return null;
}

// --- The context -----------------------------------------------------------------------------------

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let refused = false;

/** Makes the context (on a tap or key only) or wakes a suspended one. */
function wake(): void {
  if (soundLevel() === "off") return;
  if (!ctx && !refused) {
    try {
      const AC = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) {
        refused = true;
        return;
      }
      ctx = new AC();
      master = masterChain(ctx, ctx.destination, LEVEL_GAIN[soundLevel()]);
    } catch {
      refused = true;
      ctx = null;
      master = null;
      return;
    }
  }
  if (ctx && ctx.state === "suspended" && !(typeof document !== "undefined" && document.hidden)) ctx.resume().catch(() => undefined);
}

/** At start: the context waits for the first tap or key; a hidden page suspends it, and its return hushes the cues a moment. */
export function initSound(): void {
  if (typeof document === "undefined") return;
  document.addEventListener("pointerdown", wake, true);
  document.addEventListener("keydown", wake, true);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (ctx && ctx.state === "running") ctx.suspend().catch(() => undefined);
      return;
    }
    hushSound(1500);
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => undefined);
  });
}

/**
 * The master: the level's gain, a limiter (a fast compressor at −8 dBFS) and a trim that takes back the compressor's own
 * make-up gain, so a single cue leaves as it was made. Returns the node the cues connect to.
 */
export function masterChain(c: BaseAudioContext, dest: AudioNode, level: number): GainNode {
  const g = c.createGain();
  g.gain.value = level;
  const lim = c.createDynamicsCompressor();
  lim.threshold.value = -8;
  lim.knee.value = 0;
  lim.ratio.value = 20;
  lim.attack.value = 0.002;
  lim.release.value = 0.12;
  const trim = c.createGain();
  trim.gain.value = LIMITER_TRIM;
  g.connect(lim);
  lim.connect(trim);
  trim.connect(dest);
  return g;
}
/** 1 / the compressor's make-up gain at these settings (the Web Audio spec's (1 / full-range gain) ^ 0.6), measured. */
const LIMITER_TRIM = Math.pow(10, -(8 - 8 / 20) * 0.6 / 20);

/** Tests: forget the limits and the played keys. */
export function resetSoundLimits(): void {
  lastAt.clear();
  voices = [];
  played.clear();
  hushUntil = 0;
}

// --- The cues --------------------------------------------------------------------------------------

/** Each cue's gain, set so the twelve sit within a few dB of each other by RMS (measured offline), the press under them. */
export const CUE_GAIN: Record<Cue, number> = { press: 0.237, book: 0.363, stamp: 0.257, roll: 0.22, arrive: 0.235, pay: 0.53, loss: 0.519, won: 0.575, lost: 0.395, hire: 0.548, buy: 0.189, alert: 0.458 };

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseOf(c: BaseAudioContext): AudioBuffer {
  let b = noiseBuffers.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = b.getChannelData(0);
    // A fixed generator, so every render of a cue is the same.
    let s = 0x2545f491;
    for (let i = 0; i < d.length; i++) {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      d[i] = ((s >>> 0) / 4294967296) * 2 - 1;
    }
    noiseBuffers.set(c, b);
  }
  return b;
}

/** One cue's nodes: everything it makes is disconnected when its last source stops. */
class Voice {
  srcs: AudioScheduledSourceNode[] = [];
  nodes: AudioNode[] = [];
  end = 0;
  constructor(
    readonly c: BaseAudioContext,
    readonly out: AudioNode,
    readonly t0: number,
  ) {}
  /** A gain shaped as attack, hold and an exponential fall to silence, from `at` (seconds after the cue starts). */
  env(at: number, attack: number, hold: number, decay: number, peak: number): GainNode {
    const g = this.c.createGain();
    const t = this.t0 + at;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + decay);
    g.connect(this.out);
    this.nodes.push(g);
    return g;
  }
  filter(type: BiquadFilterType, f: number, q: number, to: AudioNode, f2?: [number, number]): BiquadFilterNode {
    const b = this.c.createBiquadFilter();
    b.type = type;
    b.frequency.setValueAtTime(f, this.t0);
    if (f2) b.frequency.exponentialRampToValueAtTime(f2[0], this.t0 + f2[1]);
    b.Q.value = q;
    b.connect(to);
    this.nodes.push(b);
    return b;
  }
  start(s: AudioScheduledSourceNode, at: number, stop: number): void {
    s.start(this.t0 + at);
    s.stop(this.t0 + stop);
    this.srcs.push(s);
    if (stop >= this.end) {
      this.end = stop;
      this.last = s;
    }
  }
  /** The source that stops last: its end frees the cue. */
  last: AudioScheduledSourceNode | null = null;
  /** A tone: `f`, gliding to `glide[0]` by `glide[1]` s after `at`. */
  tone(o: { type?: OscillatorType; f: number; glide?: [number, number]; at?: number; attack?: number; hold?: number; decay: number; peak: number; lp?: number }): OscillatorNode {
    const at = o.at ?? 0;
    const attack = o.attack ?? 0.005;
    const hold = o.hold ?? 0;
    const g = this.env(at, attack, hold, o.decay, o.peak);
    const osc = this.c.createOscillator();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(o.f, this.t0 + at);
    if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide[0], this.t0 + at + o.glide[1]);
    osc.connect(o.lp ? this.filter("lowpass", o.lp, 0.7, g) : g);
    this.start(osc, at, at + attack + hold + o.decay + 0.02);
    return osc;
  }
  /** Filtered noise: `type` at `f` (sweeping to `sweep[0]` by `sweep[1]` s after the cue starts). */
  noise(o: { type: BiquadFilterType; f: number; q?: number; sweep?: [number, number]; at?: number; attack?: number; hold?: number; decay: number; peak: number; hp?: number }): void {
    const at = o.at ?? 0;
    const attack = o.attack ?? 0.002;
    const hold = o.hold ?? 0;
    const g = this.env(at, attack, hold, o.decay, o.peak);
    const into = o.hp ? this.filter("highpass", o.hp, 0.7, g) : g;
    const src = this.c.createBufferSource();
    src.buffer = noiseOf(this.c);
    src.loop = true;
    src.connect(this.filter(o.type, o.f, o.q ?? 0.8, into, o.sweep ? [o.sweep[0], at + o.sweep[1]] : undefined));
    this.start(src, at, at + attack + hold + o.decay + 0.02);
  }
  /**
   * A diesel note: a sawtooth from `f` to `f2` over `dur`, through a lowpass from `lp` to `lp2`, its loudness pulsed by
   * a firing rhythm from `rate` to `rate2` a second.
   */
  engine(o: { at: number; f: number; f2: number; lp: number; lp2: number; rate: number; rate2: number; dur: number; attack: number; hold: number; decay: number; peak: number }): void {
    const g = this.env(o.at, o.attack, o.hold, o.decay, o.peak);
    const pulse = this.c.createGain();
    pulse.gain.value = 0.65;
    pulse.connect(g);
    this.nodes.push(pulse);
    const lfo = this.c.createOscillator();
    lfo.frequency.setValueAtTime(o.rate, this.t0 + o.at);
    lfo.frequency.linearRampToValueAtTime(o.rate2, this.t0 + o.at + o.dur);
    const depth = this.c.createGain();
    depth.gain.value = 0.35;
    lfo.connect(depth);
    depth.connect(pulse.gain);
    this.nodes.push(depth);
    const lp = this.filter("lowpass", o.lp, 1.2, pulse);
    lp.frequency.setValueAtTime(o.lp, this.t0 + o.at);
    lp.frequency.exponentialRampToValueAtTime(o.lp2, this.t0 + o.at + o.dur);
    const end = o.at + o.attack + o.hold + o.decay + 0.02;
    for (const [type, mul, lvl] of [["sawtooth", 1, 1], ["square", 0.5, 0.5]] as [OscillatorType, number, number][]) {
      const osc = this.c.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(o.f * mul, this.t0 + o.at);
      osc.frequency.exponentialRampToValueAtTime(o.f2 * mul, this.t0 + o.at + o.dur);
      const lg = this.c.createGain();
      lg.gain.value = lvl;
      osc.connect(lg);
      lg.connect(lp);
      this.nodes.push(lg);
      this.start(osc, o.at, end);
    }
    this.start(lfo, o.at, end);
  }
  /** A struck bell: partials at `ratios` of `f`, each with its level and fall. */
  bell(at: number, f: number, partials: [number, number, number][], lp?: number): void {
    for (const [ratio, peak, decay] of partials) this.tone({ f: f * ratio, at, attack: 0.002, decay, peak, ...(lp ? { lp } : {}) });
  }
  /** A warm note: a triangle with a sine an octave under it. */
  note(at: number, f: number, decay: number, peak: number, lp = 2400): void {
    this.tone({ type: "triangle", f, at, attack: 0.008, hold: 0.03, decay, peak, lp });
    this.tone({ f: f / 2, at, attack: 0.01, hold: 0.03, decay: decay * 0.8, peak: peak * 0.45 });
  }
  /** Frees every node when the last source ends. */
  finish(extra: AudioNode[]): void {
    if (!this.last) return;
    this.last.onended = () => {
      for (const s of this.srcs) s.disconnect();
      for (const n of this.nodes) n.disconnect();
      for (const n of extra) n.disconnect();
    };
  }
}

const HZ = { Bb3: 233.08, B3: 246.94, C4: 261.63, D4: 293.66, Eb4: 311.13, E4: 329.63, Fs3: 185.0, A3: 220.0, G4: 392.0, A4: 440.0, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0 };

/** The drawer: a low wooden clunk as it runs out. */
function drawer(v: Voice): void {
  v.noise({ type: "lowpass", f: 700, q: 0.9, decay: 0.07, peak: 0.55 });
  v.tone({ f: 150, glide: [85, 0.06], decay: 0.08, peak: 0.6 });
  v.noise({ type: "bandpass", f: 1500, q: 1.5, at: 0.012, decay: 0.03, peak: 0.25 });
}

/**
 * Schedules `cue` at `t0` into `out` (a live voice's gain, or an offline render's destination); `free` are nodes to
 * disconnect with it. Returns when it ends, in seconds after `t0`.
 */
export function renderCue(c: BaseAudioContext, out: AudioNode, cue: Cue, t0: number, size: 1 | 2 | 3 = 1, free: AudioNode[] = []): number {
  const gain = c.createGain();
  gain.gain.value = CUE_GAIN[cue];
  gain.connect(out);
  const v = new Voice(c, gain, t0);
  switch (cue) {
    case "press":
      // A soft mechanical click: a tick and a small thump under it.
      v.noise({ type: "bandpass", f: 2200, q: 1.2, attack: 0.001, decay: 0.014, peak: 0.6 });
      v.tone({ f: 170, glide: [95, 0.03], attack: 0.002, decay: 0.035, peak: 0.7 });
      break;
    case "book":
      // A time clock's punch: a tick, then the clunk with a note in it.
      v.noise({ type: "bandpass", f: 1800, q: 2, attack: 0.001, decay: 0.018, peak: 0.6 });
      v.tone({ type: "triangle", f: 520, attack: 0.002, decay: 0.05, peak: 0.25 });
      v.tone({ f: 135, glide: [80, 0.08], at: 0.075, attack: 0.003, decay: 0.13, peak: 0.85 });
      v.noise({ type: "lowpass", f: 900, at: 0.075, decay: 0.06, peak: 0.45 });
      v.note(0.08, HZ.G4, 0.2, 0.22);
      break;
    case "stamp":
      // The rubber stamp: a low thump with a paper slap on top.
      v.tone({ f: 115, glide: [50, 0.1], attack: 0.003, decay: 0.15, peak: 1 });
      v.noise({ type: "lowpass", f: 420, decay: 0.08, peak: 0.6 });
      v.noise({ type: "bandpass", f: 2600, q: 0.8, attack: 0.001, decay: 0.045, peak: 0.55, hp: 900 });
      break;
    case "roll":
      // The parking brake let off (a short hiss), then the engine pulling away, its note rising for a second.
      v.noise({ type: "bandpass", f: 5000, q: 0.9, sweep: [3000, 0.2], attack: 0.006, hold: 0.05, decay: 0.16, peak: 0.5, hp: 1800 });
      v.engine({ at: 0.2, f: 40, f2: 66, lp: 380, lp2: 1100, rate: 7, rate2: 13, dur: 1.05, attack: 0.18, hold: 0.6, decay: 0.38, peak: 0.75 });
      break;
    case "arrive":
      // The engine settling, and the air brake set as it stops.
      v.engine({ at: 0, f: 60, f2: 36, lp: 850, lp2: 300, rate: 12, rate2: 6, dur: 0.95, attack: 0.03, hold: 0.3, decay: 0.75, peak: 0.7 });
      v.noise({ type: "lowpass", f: 1200, at: 0.28, decay: 0.05, peak: 0.35 });
      v.noise({ type: "bandpass", f: 3600, q: 0.7, sweep: [2000, 0.85], at: 0.3, attack: 0.005, hold: 0.14, decay: 0.45, peak: 0.55, hp: 1200 });
      break;
    case "pay": {
      // The cash drawer: the clunk, its bell, then two or three warm notes rising, the last on the figure's landing.
      drawer(v);
      const f0 = size === 3 ? 987.77 : size === 2 ? HZ.A5 : 783.99;
      v.bell(0.03, f0, [
        [1, 0.32, 0.5],
        [2.4, 0.13, 0.3],
        [3.9, 0.05, 0.16],
      ]);
      const notes = size === 1 ? [HZ.G4, HZ.C5] : size === 2 ? [HZ.G4, HZ.C5, HZ.E5] : [HZ.C5, HZ.E5, HZ.G5];
      const times = notes.length === 2 ? [0.38, 0.56] : [0.27, 0.42, 0.57];
      notes.forEach((f, i) => v.note(times[i]!, f, i === notes.length - 1 ? 0.42 : 0.24, 0.3));
      break;
    }
    case "loss":
      // The same drawer, its bell dull and flat, two notes falling.
      drawer(v);
      v.bell(0.03, 622.25, [
        [1, 0.28, 0.3],
        [2.4, 0.08, 0.14],
      ], 1500);
      v.note(0.32, HZ.Eb4, 0.24, 0.32, 1300);
      v.note(0.52, HZ.Bb3, 0.38, 0.32, 1100);
      break;
    case "won":
      // A knock, then a fourth rising.
      v.tone({ f: 900, attack: 0.001, decay: 0.03, peak: 0.25 });
      v.note(0.02, HZ.D5, 0.22, 0.3);
      v.tone({ f: HZ.D5 * 2, at: 0.02, attack: 0.002, decay: 0.12, peak: 0.08 });
      v.note(0.15, HZ.G5, 0.45, 0.3);
      v.tone({ f: HZ.G5 * 2, at: 0.15, attack: 0.002, decay: 0.16, peak: 0.08 });
      break;
    case "lost":
      // Two low notes, a minor third down, muted.
      v.note(0, HZ.A3, 0.24, 0.42, 800);
      v.note(0.17, HZ.Fs3, 0.38, 0.42, 700);
      break;
    case "hire":
      // Lighter: two short wooden notes, a fifth up.
      for (const [at, f] of [
        [0, HZ.C5],
        [0.1, HZ.G5],
      ] as [number, number][]) {
        v.tone({ f, at, attack: 0.002, decay: 0.16, peak: 0.42 });
        v.tone({ f: f * 4, at, attack: 0.001, decay: 0.03, peak: 0.1 });
      }
      break;
    case "buy":
      // An air horn, two blasts of a two-note chord, each sliding up onto its pitch.
      for (const [at, len] of [
        [0, 0.28],
        [0.4, 0.5],
      ] as [number, number][]) {
        const g = v.env(at, 0.025, len, 0.07, 0.4);
        const peak = v.filter("peaking", 850, 1.2, g);
        peak.gain.value = 6;
        const body = v.filter("lowpass", 2000, 0.9, peak);
        for (const f of [HZ.Bb3, HZ.D4]) {
          const osc = c.createOscillator();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(f * 0.95, t0 + at);
          osc.frequency.exponentialRampToValueAtTime(f, t0 + at + 0.05);
          osc.connect(body);
          v.start(osc, at, at + 0.025 + len + 0.09);
        }
      }
      break;
    case "alert":
      // Two even pulses of one warm note: noticed once.
      for (const at of [0, 0.2]) {
        v.note(at, HZ.A4, 0.22, 0.34, 2000);
        v.tone({ f: HZ.A4 * 2, at, attack: 0.004, decay: 0.12, peak: 0.08 });
      }
      break;
  }
  v.finish([gain, ...free]);
  return v.end;
}
