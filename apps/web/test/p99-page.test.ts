import "./seed.js";
import { readFileSync } from "node:fs";
import { h } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { addTruck, feeState, feeTruckLimit, feeTruckRefusal, payFee, truckCap } from "@lanes/engine";
import { BOARD, CAPS } from "../src/copy.js";
import { fleetCaps } from "../src/figures.js";
import { GAME_CONFIG } from "../src/game.js";
import { filing } from "../src/saleview.js";
import { COURSES, lessonById } from "../src/school/catalog.js";
import type { Ctx, Picture as Pic } from "../src/school/kit.js";
import { Picture } from "../src/school/Picture.js";
import { S } from "../src/state.js";
import { CapsLine } from "../src/ui/Caps.js";
import { at, feesConfig, feesWorld } from "./fees-a-world.js";
import { GAME_RUN } from "./gamerun.js";
import { byKey } from "./helpguard.js";
import { all, draw, settle, withMiniDom, type MiniEl } from "./minidom.js";

/**
 * Page batches P99 and P100: the Sort box shows its longest option whole, the truck limit's line gives the limit an unfiled company
 * runs under and what filing lifts it to, the School's pictures (a flow's words inside their boxes, the bid score by the
 * config's weights with the home edge on top), and the lesson on Rates in the map button's own word.
 */
const BOTH: [string, EconomyConfig][] = [["the page's config", GAME_CONFIG], ["a world of the game's companies", GAME_RUN]];
const ctx = (cfg: EconomyConfig): Ctx => ({ cfg, w: null, c: null, live: false });
const cls = (e: MiniEl): string[] => (e.getAttribute("class") ?? "").split(" ");
const src = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

afterEach(() => {
  S.game = null as never;
});

/** The truck limit's line as drawn for the player's company: its words, and whether it's marked at the limit. */
const capsLine = (): Promise<{ text: string; warn: boolean }> =>
  withMiniDom(async (root) => {
    draw(root, h(CapsLine, null));
    await settle();
    const p = byKey(root, "caps.line");
    return { text: p.textContent, warn: cls(p).includes("warn") };
  });

describe("the Sort box on Loads", () => {
  it("takes the width of its longest option on every screen, and keeps the options' names", () => {
    const page = src("page.html");
    expect(page).toContain(".boardctl .sortpick { flex: none; }");
    // No width of its own: a closed select is then as wide as its longest option.
    const widths = [...page.matchAll(/\.boardctl \.sortpick select \{([^}]*)\}/g)].map((m) => m[1]!.trim());
    expect(widths).toEqual(["flex: none; width: auto;"]);
    // Where a screen is too narrow for it beside the city, the clock and the filter, the row wraps.
    expect(page).toMatch(/\.boardctl \{ flex-wrap: wrap;/);
    expect(BOARD.sorts).toEqual({ nearest: "Nearest", pay: "Best pay", hot: "Hot markets" });
  });
});

describe("the truck limit's line before the authority is filed", () => {
  it("gives the limit the engine holds an unfiled company to, and what filing lifts it to; filed, the line it was", async () => {
    const { w, c } = feesWorld(feesConfig(true), 9_901);
    const limit = w.cfg.token.fees.includedTrucks;
    expect(feeTruckLimit(w, c)).toBe(limit);
    const f = filing(w, c)!;
    const k = fleetCaps(w, c);
    expect(k.cap).toBeGreaterThan(limit);
    // The filing sheet's own two figures (copy-sale.ts changeTrucks).
    expect([f.truckLimit, f.truckCap]).toEqual([limit, k.cap]);
    const before = await capsLine();
    expect(before.text).toContain(`You can run ${limit} trucks until you file your authority. Filing raises that to ${k.cap}: ${CAPS.binding[k.binding.kind](k.binding.n)}.`);
    expect(before.warn).toBe(false);
    c.usd.wallet = 1_000;
    const paid = payFee(w, c, w.cfg.token.fees.payIn === "usd" ? "usd" : "fd", true);
    expect(paid).toBe(null);
    expect(feeTruckLimit(w, c)).toBe(Infinity);
    const after = await capsLine();
    expect(after.text.startsWith(CAPS.line(k.cap, CAPS.binding[k.binding.kind](k.binding.n), ""))).toBe(true);
    expect(after.text).not.toContain("file");
    // What follows the limit is the same in both.
    const tail = (s: string): string => s.slice(s.indexOf(CAPS.binding[k.binding.kind](k.binding.n)));
    expect(tail(before.text)).toBe(tail(after.text));
  }, 60_000);

  it("is marked at the limit where the engine refuses the next truck", async () => {
    const { w, c } = feesWorld(feesConfig(true), 9_902);
    const limit = w.cfg.token.fees.includedTrucks;
    const running = (): number => fleetCaps(w, c).running;
    while (running() < limit) {
      expect(feeTruckRefusal(w, c)).toBe(null);
      expect((await capsLine()).warn).toBe(false);
      addTruck(w, c, "owned", "workhorse", "van");
    }
    expect(feeTruckRefusal(w, c)).toContain(`${limit} trucks`);
    expect((await capsLine()).warn).toBe(true);
  }, 60_000);

  it("keeps its old words where another limit binds first, with the fees off, and for a company closed for fees", async () => {
    const old = (): string => {
      const k = fleetCaps(S.game!.w, S.game!.player!);
      return CAPS.line(k.cap, CAPS.binding[k.binding.kind](k.binding.n), "");
    };
    const on = feesWorld(feesConfig(true), 9_903);
    const co = on.w.cfg.company as { maxTrucks: number };
    const max = co.maxTrucks;
    try {
      co.maxTrucks = on.w.cfg.token.fees.includedTrucks;
      expect(truckCap(on.w, on.c)).toBe(co.maxTrucks);
      expect((await capsLine()).text.startsWith(old())).toBe(true);
    } finally {
      co.maxTrucks = max;
    }
    at(on, "closed");
    expect(feeState(on.w, on.c)).toBe("liquidated");
    expect((await capsLine()).text.startsWith(old())).toBe(true);
    const off = feesWorld(feesConfig(false), 9_904);
    expect(filing(off.w, off.c)).toBe(null);
    expect((await capsLine()).text.startsWith(old())).toBe(true);
  }, 60_000);
});

/** Every picture in the School, with the lesson it is in. */
const pictures = (): [string, Pic][] =>
  COURSES.flatMap((c) => c.lessons.flatMap((l) => l.steps.flatMap((s, i) => ("picture" in s && s.picture ? [[`${c.id}/${l.id} step ${i + 1}`, s.picture] as [string, Pic]] : []))));

describe("the School's pictures", () => {
  // What the page's font draws a letter at (Inter 600, 12 of the picture's units), measured on the page.
  const LETTERS: Record<string, number> = { " ": 3, "?": 6.5, ",": 3.8, a: 6.9, b: 7.5, c: 7, d: 7.5, e: 7.1, f: 4.7, g: 7.5, h: 7.3, i: 3.1, j: 3.1, k: 6.8, l: 3.1, m: 10.8, n: 7.3, o: 7.3, p: 7.5, q: 7.5, r: 4.8, s: 6.6, t: 4.2, u: 7.3, v: 7, w: 10.1, x: 6.8, y: 7.1, z: 6.8, A: 8.7, B: 7.9, C: 8.8, D: 8.7, E: 7.3, F: 7.1, G: 9, H: 8.9, I: 3.3, J: 7, K: 8.4, L: 6.8, M: 11.1, N: 9.1, O: 9.2, P: 7.7, Q: 9.3, R: 7.8, S: 7.8, T: 7.9, U: 8.8, V: 8.7, W: 12.2, X: 8.6, Y: 8.6, Z: 7.8 };
  const drawn = (s: string): number =>
    [...s].reduce((n, ch) => {
      if (LETTERS[ch] === undefined) throw new Error(`no width for "${ch}" in "${s}"`);
      return n + LETTERS[ch];
    }, 0);

  for (const [name, cfg] of [...BOTH, ["a world without managers", applyLevers(GAME_CONFIG, { "labor.managers.enabled": false })] as [string, EconomyConfig]])
    it(`every flow has room in each box for its word, clear of its edges, and in the picture for its arrows, in ${name}`, async () => {
      const flows = pictures().filter(([, p]) => p.kind === "flow");
      const at = flows.map(([k]) => k);
      for (const k of ["backlot/heat step 4", "growing/your-brokerage step 1", "basics/the-reload step 1", "growing/leases step 1"]) expect(at).toContain(k);
      for (const [at, pic] of flows)
        await withMiniDom((root) => {
          if (pic.kind !== "flow") return;
          draw(root, h(Picture, { pic, x: ctx(cfg) }));
          const num = (e: MiniEl, k: string): number => Number(e.getAttribute(k));
          const rects = all(root).filter((e) => e.localName === "rect");
          const words = all(root).filter((e) => cls(e).includes("boxword"));
          expect(words.length, at).toBe(pic.boxes.length);
          expect(rects.length, at).toBe(words.length);
          words.forEach((t, i) => {
            const [x, width] = [num(rects[i]!, "x"), num(rects[i]!, "width")];
            expect((width - drawn(t.textContent)) / 2, `${at}: ${t.textContent}`).toBeGreaterThanOrEqual(4.5);
            expect(num(t, "x"), at).toBeCloseTo(x + width / 2, 6);
            expect(x, at).toBeGreaterThanOrEqual(0);
            expect(x + width, at).toBeLessThanOrEqual(360);
          });
          // Each arrow runs from its box to the next, with a line before its head.
          const lines = all(root).filter((e) => e.localName === "line");
          expect(lines.length, at).toBe(words.length - 1);
          lines.forEach((l, i) => {
            expect(num(l, "x1"), at).toBeGreaterThan(num(rects[i]!, "x") + num(rects[i]!, "width"));
            expect(num(l, "x2") - num(l, "x1"), at).toBeGreaterThanOrEqual(8);
            expect(num(l, "x2") + 6, at).toBeLessThan(num(rects[i + 1]!, "x"));
          });
          // The arrows' words, six units a letter (the page's figure font is of one width), clear of each other and the edges.
          let end = 0;
          for (const t of all(root).filter((e) => cls(e).includes("arrowword"))) {
            const half = (t.textContent.length * 6) / 2;
            expect(num(t, "x") - half, `${at}: ${t.textContent}`).toBeGreaterThanOrEqual(end);
            end = num(t, "x") + half + 4;
          }
          expect(end - 4, at).toBeLessThanOrEqual(360);
        });
    });

  for (const [name, cfg] of BOTH)
    it(`the score a bid gets reads the config's weights, the home edge on top of them, in ${name}`, async () => {
      const step = lessonById("the-round")!.steps[1]!;
      if (step.kind !== "say" || !step.picture) throw new Error("the score's step has its picture");
      const pic = step.picture;
      expect(pic.kind).toBe("bar");
      const s = cfg.board.scoreWeights;
      expect(s.price + s.reputation + s.deadhead).toBeCloseTo(1, 9);
      const pct = (v: number): string => `${Math.round(v * 100)}%`;
      await withMiniDom((root) => {
        draw(root, h(Picture, { pic, x: ctx(cfg) }));
        const shown = all(root).filter((e) => e.localName === "span" && cls(e).includes("num")).map((e) => e.textContent);
        expect(shown).toEqual([pct(s.price), pct(s.reputation), pct(s.deadhead), `+${pct(cfg.homeBase.preference)}`]);
        // The words beside it give the same shares, and a screen reader hears them.
        const said = typeof step.say === "function" ? step.say(ctx(cfg)) : step.say;
        for (const v of [s.price, s.reputation, s.deadhead]) expect(said).toContain(pct(v));
        expect(all(root).find((e) => e.localName === "svg")!.getAttribute("aria-label")).toContain(`Price ${pct(s.price)}`);
        // The four parts fill the bar, the edge last.
        const parts = all(root).filter((e) => e.localName === "rect");
        const end = Number(parts[3]!.getAttribute("x")) + Number(parts[3]!.getAttribute("width"));
        expect(end).toBeCloseTo(360, 6);
      });
    });
});

describe("the lesson on Rates and the map's market view", () => {
  it("calls the button by the word on it", () => {
    expect(src("ui/MapRegion.tsx")).toMatch(/lensbtn"[^\n]*\n\s*Markets\n/);
    const l = lessonById("rates-and-the-lens")!;
    const words = JSON.stringify([l.title, l.aim, l.steps], (_k, v: unknown) => (typeof v === "function" ? (v as { length: number }).length === 1 ? String(v) : undefined : v));
    expect(words).toContain("press Markets on the map");
    // Help keys and the lesson's id keep their names; no line a player reads says "lens".
    expect(words.replace(/map\.lensO(n|ff)/g, "")).not.toMatch(/\blens\b/i);
  });
});
