import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ComponentChildren, VNode } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { actionCue, CUE_GAP_MS, CUE_MS, CUES, eventCue, FAST_CUES, FAST_GAIN, FAST_GAP_MS, GAP_MS, hushSound, initSound, MAX_VOICES, play, paySize, resetSoundLimits, setSoundLevel, soundLevel, soundScene, statusCue } from "../src/sound.js";
import { SoundChoice } from "../src/ui/TopBar.js";

/**
 * The sounds (sound.ts), the parts that need no ears: the setting, the limits at speed, silence with no Web Audio, and
 * which acts and events call which cue. Node has no AudioContext, so every play here is a decision only.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

let clock = 1000;
const scene: { inGame: boolean; fast: boolean; returning: boolean; watching?: boolean } = { inGame: true, fast: false, returning: false, watching: false };
beforeEach(() => {
  clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  Object.assign(scene, { inGame: true, fast: false, returning: false, watching: false });
  soundScene(() => ({ ...scene }));
  resetSoundLimits();
  setSoundLevel("on");
  resetSoundLimits(); // the setting's own sample is forgotten
});
afterEach(() => vi.restoreAllMocks());

describe("the setting", () => {
  it("is On until chosen; Off silences every cue; Low and On play the pay once to show the level", () => {
    expect(soundLevel()).toBe("on");
    setSoundLevel("off");
    expect(soundLevel()).toBe("off");
    for (const q of CUES) expect(play(q)).toBe(false);
    // Low plays its sample: the pay cue then waits its gap.
    setSoundLevel("low");
    expect(soundLevel()).toBe("low");
    expect(play("pay")).toBe(false);
    clock += GAP_MS;
    expect(play("pay")).toBe(true);
  });

  it("sits in the menu as one joined control of three, the chosen one lit", () => {
    const picked: string[] = [];
    const v = SoundChoice({ now: "low", pick: (l) => picked.push(l) }) as VNode<Record<string, unknown>>;
    const all = (x: ComponentChildren): VNode<Record<string, unknown>>[] => (x === null || x === undefined || typeof x !== "object" ? [] : Array.isArray(x) ? x.flatMap(all) : [x as VNode<Record<string, unknown>>, ...all((x as VNode<{ children?: ComponentChildren }>).props?.children)]);
    const buttons = all(v).filter((n) => n.type === "button");
    expect(buttons.map((b) => (b.props.children as string))).toEqual(["Off", "Low", "On"]);
    expect(buttons.map((b) => b.props["aria-pressed"])).toEqual([false, true, false]);
    (buttons[0]!.props.onClick as () => void)();
    expect(picked).toEqual(["off"]);
    const bar = src("ui", "TopBar.tsx");
    expect(bar.indexOf("<MotionSetting />")).toBeLessThan(bar.indexOf("<SoundSetting />"));
  });
});

describe("silence where nothing should sound", () => {
  it("with no Web Audio the cues are decided and nothing throws", () => {
    expect(typeof (globalThis as { AudioContext?: unknown }).AudioContext).toBe("undefined");
    expect(() => initSound()).not.toThrow();
    expect(play("buy")).toBe(true);
  });

  it("off the game screen (the title), only the setting's own sample sounds", () => {
    scene.inGame = false;
    expect(play("pay")).toBe(false);
    expect(play("pay", { sample: true })).toBe(true);
  });

  it("while the return card is up only its figure sounds, and a hush holds all but that", () => {
    scene.returning = true;
    expect(play("alert")).toBe(false);
    expect(play("pay", { returning: true, key: "away:1" })).toBe(true);
    clock += GAP_MS;
    expect(play("pay", { returning: true, key: "away:1" })).toBe(false); // once
    scene.returning = false;
    hushSound(1500);
    expect(play("alert")).toBe(false);
    clock += 1500;
    expect(play("alert")).toBe(true);
  });

  it("a keyed cue sounds once", () => {
    expect(play("pay", { key: "pay:7@100" })).toBe(true);
    clock += 1000;
    expect(play("pay", { key: "pay:7@100" })).toBe(false);
    expect(play("pay", { key: "pay:8@200" })).toBe(true);
  });
});

describe("the limits at speed", () => {
  it("one of each cue every 350 ms", () => {
    expect(play("book")).toBe(true);
    clock += GAP_MS - 1;
    expect(play("book")).toBe(false);
    clock += 1;
    expect(play("book")).toBe(true);
  });

  it("a booking's second stamp, and a fleet's trucks, wait longer", () => {
    for (const q of ["stamp", "roll", "arrive"] as const) {
      const gap = CUE_GAP_MS[q]!;
      expect(gap).toBeGreaterThanOrEqual(4000);
      clock += 10_000;
      expect(play(q), q).toBe(true);
      clock += gap - 1;
      expect(play(q), q).toBe(false);
      clock += 1;
      expect(play(q), q).toBe(true);
    }
  });

  it("never more than three at once", () => {
    expect(MAX_VOICES).toBe(3);
    expect(play("roll")).toBe(true);
    expect(play("buy")).toBe(true);
    expect(play("pay")).toBe(true);
    expect(play("alert")).toBe(false);
    clock += Math.max(CUE_MS.roll, CUE_MS.buy, CUE_MS.pay);
    expect(play("alert")).toBe(true);
  });

  it("at the two fastest speeds only pay, loss and alert, at half loudness", () => {
    scene.fast = true;
    expect([...FAST_CUES].sort()).toEqual(["alert", "loss", "pay"]);
    expect(FAST_GAIN).toBe(0.5);
    for (const q of CUES) {
      clock += 2000;
      expect(play(q), q).toBe(FAST_CUES.has(q));
    }
    // main.tsx reads the two fastest from the speed list.
    expect(src("main.tsx")).toContain("fast: S.game?.kind === \"test\" && S.speed >= SPEEDS.length - 2");
  });

  it("a day of deliveries in two seconds sounds a handful of times, not once a delivery", () => {
    scene.fast = true;
    let heard = 0;
    for (let i = 0; i < 40; i++) {
      clock += 50;
      if (play("pay", { key: `pay:${i}` })) heard++;
    }
    expect(heard).toBe(Math.ceil((40 * 50) / FAST_GAP_MS));
  });
});

describe("which acts and events call which cue", () => {
  it("orders that went through", () => {
    expect(actionCue("book_load")).toBe("book");
    expect(actionCue("buy_asset")).toBe("buy");
    expect(actionCue("buy_listing")).toBe("buy");
    expect(actionCue("hire_crew")).toBe("hire");
    expect(actionCue("place_bid")).toBe(null);
    expect(actionCue("buy_trailer")).toBe(null);
  });

  it("the world's events: a hand bid won or lost, a breakdown; the dispatcher's own results are silent", () => {
    expect(eventCue("won", true)).toBe("won");
    expect(eventCue("lostBid", true)).toBe("lost");
    expect(eventCue("won", false)).toBe(null);
    expect(eventCue("lostBid", false)).toBe(null);
    expect(eventCue("breakdown", false)).toBe("alert");
    expect(eventCue("delivered", false)).toBe(null);
  });

  it("a truck pulling out rolls, reaching the receiver arrives; the first look is silent", () => {
    expect(statusCue(undefined, "loaded")).toBe(null);
    expect(statusCue("idle", "toPickup")).toBe("roll");
    expect(statusCue("loading", "loaded")).toBe("roll");
    expect(statusCue("loaded", "unloading")).toBe("arrive");
    expect(statusCue("toPickup", "loading")).toBe(null);
    expect(statusCue("loaded", "loaded")).toBe(null);
  });

  it("the pay steps up with the profit in three steps", () => {
    expect([paySize(120), paySize(499), paySize(500), paySize(1499), paySize(1500), paySize(4000)]).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it("each place calls play once, with its cue", () => {
    expect(src("state.ts")).toContain("const cue = actionCue(a.type);");
    expect(src("ui", "bits.tsx")).toContain('const press = primary && onClick ? (ev: MouseEvent) => (play("press"), onClick(ev)) : onClick;');
    // A shut button that says why (aria-disabled) presses nothing and plays nothing.
    expect(src("ui", "bits.tsx")).toContain("onClick={soft ? shutPress : press}");
    expect(src("ui", "Stamp.tsx")).toContain('if (THUD.has(word)) play("stamp");');
    expect(src("ui", "panels", "Rolling.tsx")).toContain('play(loss ? "loss" : "pay", { size: paySize(profit), key: `pay:${d.key ?? stamp}` });');
    expect(src("ui", "ReturnCard.tsx")).toContain("returning: true");
    expect(src("logic.tsx")).toContain('if (a.tone === "bad") play("alert");');
    // No other file makes a sound of its own.
    for (const f of ["main.tsx", "state.ts", "logic.tsx"]) expect(src(f)).not.toMatch(/AudioContext|createOscillator/);
  });
});

describe("a video lesson", () => {
  it("has the only sound while it is open: no cue plays over it, and the setting's own sample still does", () => {
    scene.watching = true;
    for (const q of CUES) expect(play(q)).toBe(false);
    expect(play("pay", { sample: true })).toBe(true);
    scene.watching = false;
    clock += 10_000;
    expect(play("press")).toBe(true);
    // The page tells the sounds when a video lesson is open (school/watch.ts).
    expect(src("main.tsx")).toContain("watching: Boolean(watchedNow())");
  });
});
