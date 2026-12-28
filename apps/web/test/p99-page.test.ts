import "./seed.js";
import { readFileSync } from "node:fs";
import { h } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { EconomyConfig } from "@lanes/config";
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
 * Page batch P99: the Sort box shows its longest option whole, the truck limit's line gives the limit an unfiled company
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
  it("takes the width of its longest option, on every screen but the narrowest, and keeps the options' names", () => {
    const page = src("page.html");
    expect(page).toContain(".boardctl .sortpick { flex: none; }");
    // No width of its own: a closed select is then as wide as its longest option.
    const widths = [...page.matchAll(/\.boardctl \.sortpick select \{([^}]*)\}/g)].map((m) => m[1]!.trim());
    expect(widths).toEqual(["flex: none; width: auto;", "width: 5.4em;"]);
    expect(page).toContain("@media (max-width: 340px) { .boardctl .sortpick select { width: 5.4em; } }");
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
    expect(before.text).toContain(`You may run ${limit} until you file your authority. Filing lifts that to ${k.cap}: ${CAPS.binding[k.binding.kind](k.binding.n)}.`);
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
  it("a flow of four boxes has room in each for its word, and draws all of it inside the picture", async () => {
    const four = pictures().filter(([, p]) => p.kind === "flow" && p.boxes.length > 3);
    expect(four.map(([at]) => at)).toContain("backlot/heat step 4");
    for (const [at, pic] of four)
      await withMiniDom((root) => {
        draw(root, h(Picture, { pic, x: ctx(GAME_CONFIG) }));
        const rects = all(root).filter((e) => e.localName === "rect");
        const words = all(root).filter((e) => cls(e).includes("boxword"));
        expect(words.length, at).toBe(rects.length);
        words.forEach((t, i) => {
          const x = Number(rects[i]!.getAttribute("x"));
          const width = Number(rects[i]!.getAttribute("width"));
          // The widest the page's font draws these words: 6.6 of the picture's units a letter ("Convicted", 59.2).
          const w = t.textContent.length * 6.6;
          expect(width - w, `${at}: ${t.textContent}`).toBeGreaterThanOrEqual(8);
          expect(Number(t.getAttribute("x")), at).toBeCloseTo(x + width / 2, 6);
          expect(x + width, at).toBeLessThanOrEqual(360);
        });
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
