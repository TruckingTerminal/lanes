import "./seed.js";
import { h } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { EconomyConfig } from "@lanes/config";
import { newStaff, opsCap, truckCap } from "@lanes/engine";
import { boardRows } from "../src/board.js";
import { DESK } from "../src/copy-broker.js";
import { BOARD, CAPS } from "../src/copy.js";
import { SALE } from "../src/copy-sale.js";
import { WINDOWS } from "../src/copy-windows.js";
import { fdFull, pct } from "../src/format.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import type { PayLine } from "../src/rolling.js";
import { COURSES, lessonById } from "../src/school/catalog.js";
import { fig, type Ctx, type Picture as Pic } from "../src/school/kit.js";
import { Picture } from "../src/school/Picture.js";
import { placeOf } from "../src/school/places.js";
import { S, truckNo, type PaidCard } from "../src/state.js";
import { CapsLine } from "../src/ui/Caps.js";
import { FileAuthority } from "../src/ui/FdSale.js";
import { LensKey } from "../src/ui/LensKey.js";
import { Loads } from "../src/ui/panels/Board.js";
import { payFigures, PayHero } from "../src/ui/panels/Rolling.js";
import { aheadable, freeAt } from "../src/windowsui.js";
import { glossary } from "../src/wiki/glossary.js";
import { wikiArticles } from "../src/wiki/site.js";
import { feesConfig, feesWorld } from "./fees-a-world.js";
import { GAME_RUN } from "./gamerun.js";
import { all, draw, settle, withMiniDom, type MiniEl } from "./minidom.js";

/**
 * Page batch P100: a School bar prints the figure its caption names, the Fees page and the truck limit's line give one
 * limit for a filed company, the map's market view goes by its button's word, the brokerage lesson by its desk's, the
 * board says that a booking for a truck on a job is its next load, and the pay card says how a profit becomes its cash.
 */
const BOTH: [string, EconomyConfig][] = [["the page's config", GAME_CONFIG], ["a world of the game's companies", GAME_RUN]];
const ctx = (cfg: EconomyConfig): Ctx => ({ cfg, w: null, c: null, live: false });
const cls = (e: MiniEl): string[] => (e.getAttribute("class") ?? "").split(" ");
const byClass = (root: MiniEl, k: string): MiniEl[] => all(root).filter((e) => cls(e).includes(k));

afterEach(() => {
  S.game = null as never;
  S.selTruck = null;
});

const pictures = (): [string, Pic][] =>
  COURSES.flatMap((c) => c.lessons.flatMap((l) => l.steps.flatMap((s, i) => ("picture" in s && s.picture ? [[`${c.id}/${l.id} step ${i + 1}`, s.picture] as [string, Pic]] : []))));
const pictureOf = (lesson: string, step: number): Pic => {
  const s = lessonById(lesson)!.steps[step - 1]!;
  if (s.kind !== "say" || !s.picture) throw new Error(`${lesson} step ${step} has its picture`);
  return s.picture;
};
/** The bars of a "bars" picture: the figures printed, the bars' lengths (percent of the track) and the words said. */
const drawn = (pic: Pic, cfg: EconomyConfig): Promise<{ shown: string[]; long: number[]; said: string }> =>
  withMiniDom((root) => {
    draw(root, h(Picture, { pic, x: ctx(cfg) }));
    const shown = byClass(root, "num").map((e) => e.textContent);
    const long = byClass(root, "part").map((e) => Number(e.getAttribute("width")));
    return { shown, long, said: all(root).find((e) => e.getAttribute("role") === "img")!.getAttribute("aria-label")! };
  });

describe("the School's bars", () => {
  for (const [name, cfg] of BOTH) {
    it(`one bar split in parts holds only what adds to the whole, so a part's share is its own figure, in ${name}`, async () => {
      let n = 0;
      for (const [at, pic] of pictures()) {
        if (pic.kind !== "bar") continue;
        n++;
        const value = (v: number | ((x: Ctx) => number)): number => (typeof v === "function" ? v(ctx(cfg)) : v);
        const parts = pic.parts.filter((p) => !p.extra).map((p) => value(p.value));
        expect(parts.reduce((a, b) => a + b, 0), at).toBeCloseTo(1, 9);
        // Whole percents that add to 100: each within one of its own figure.
        const { shown } = await drawn(pic, cfg);
        parts.forEach((v, i) => expect(Math.abs(Number(shown[i]!.replace("%", "")) - v * 100), at).toBeLessThan(1));
      }
      expect(n).toBeGreaterThanOrEqual(3);
    });

    it(`the odds of a strike, a truck's value by miles and each fitting's cut have a bar each, at the config's own figures, in ${name}`, async () => {
      const L = cfg.robbery.lot;
      const odds = await drawn(pictureOf("the-night", 4), cfg);
      const want = [L.baseOdds, L.baseOdds * (1 - L.cuts.tracker), L.baseOdds * (1 - L.cuts.locks), L.baseOdds * (1 - L.cuts.camera)];
      expect(odds.shown).toEqual(want.map(pct));
      odds.long.forEach((w, i) => expect(w).toBeCloseTo(want[i]! * 100, 9));
      expect(odds.said).toContain(`Bare ${pct(L.baseOdds)}, Tracker ${pct(want[1]!)}`);

      const least = cfg.assets.enabled ? cfg.assets.tractor.scrapShare : cfg.depreciation.floorPct;
      const value = await drawn(pictureOf("used-trucks", 1), cfg);
      expect(value.shown).toEqual(["100%", pct(Math.max(0.5, least)), pct(least)]);
      // The words beside it give the same least value.
      const words = lessonById("used-trucks")!.steps[0]! as { say: (x: Ctx) => string };
      expect(words.say(ctx(cfg))).toContain(`${fig.pct(least)} of new`);

      const cuts = await drawn(pictureOf("defence", 3), cfg);
      expect(cuts.shown).toEqual([L.cuts.tracker, L.cuts.locks, L.cuts.camera].map(pct));
      const said = (lessonById("defence")!.steps[2]! as { say: (x: Ctx) => string }).say(ctx(cfg));
      for (const f of cuts.shown) expect(said).toContain(f);
    });
  }
});

describe("the trucks a company may run once its authority is filed", () => {
  it("the Fees page and the truck limit's line give one figure, the limit that binds, whatever the yard, the stake and the managers", async () => {
    const { w, c } = feesWorld(feesConfig(true), 9_911);
    const text = (C: () => unknown): Promise<string> =>
      withMiniDom(async (root) => {
        draw(root, h(C as never, null));
        await settle();
        return root.textContent;
      });
    const seen = new Set<number>();
    const co = c as { yard: string; stakedFd: number };
    for (const yard of ["none", "small", "large"])
      for (const stake of [0, 1e6])
        for (const managers of [0, 1, 2]) {
          co.yard = yard;
          co.stakedFd = stake;
          const staff = w.staffByCompany.get(c.id)!;
          const before = staff.length;
          for (let i = 0; i < managers; i++) staff.push(Object.assign(newStaff(w, "opsManager", 0.6, 0.6), { status: "employed", companyId: c.id }));
          const binds = Math.min(truckCap(w, c, false), opsCap(w, c));
          seen.add(binds);
          const n = w.cfg.token.fees.includedTrucks;
          const at = `${yard} yard, ${stake} staked, ${managers} managers`;
          expect(await text(() => h(FileAuthority, { c })), at).toContain(SALE.changeTrucks(n, binds));
          expect(await text(CapsLine), at).toContain(`${CAPS.unfiled(n, binds, "", "").split(": ")[0]}: `);
          staff.length = before;
        }
    // The managers' limit binds in some of them, and the yard's or the stake's in others.
    co.yard = "small";
    co.stakedFd = 1e6;
    expect(opsCap(w, c)).toBeLessThan(truckCap(w, c, false));
    expect(seen).toContain(opsCap(w, c));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  }, 60_000);
});

describe("the map's market view, by the word on its button", () => {
  for (const [name, cfg] of BOTH)
    it(`no word a reader of the wiki or the glossary sees says lens, and the addresses stand, in ${name}`, () => {
      const seen = (html: string): string => html.replace(/<[^>]*>/g, " ");
      const articles = wikiArticles(cfg);
      for (const a of articles) {
        const words = seen(JSON.stringify(a, (k, v: unknown) => (k === "id" || k === "covers" ? undefined : v)).replace(/map\.lensO(n|ff)|marketlens/g, ""));
        expect(words, a.id).not.toMatch(/\blens\b/i);
      }
      for (const t of glossary(cfg)) expect(`${t.word} ${t.def}`, t.id).not.toMatch(/\blens\b/i);
      const page = JSON.stringify(articles.find((a) => a.id === "reading-the-market"));
      expect(page).toContain(`<h2 id=\\"the-lens\\">The Markets view</h2>`);
      const term = glossary(cfg).find((t) => t.id === "market-lens")!;
      expect([term.word, term.article, term.heading]).toEqual(["Markets view", "reading-the-market", "the-lens"]);
    });

  it("the key on the map says so to a screen reader", async () => {
    const { w } = feesWorld(feesConfig(true), 9_912);
    expect(w).toBeTruthy();
    await withMiniDom((root) => {
      draw(root, h(LensKey, null));
      expect(byClass(root, "lenskey")[0]!.getAttribute("aria-label")).toMatch(/^Markets view for .+s$/);
    });
  }, 60_000);
});

describe("the School and the screens it names", () => {
  it("the brokerage lesson calls the desk's waiting loads by the desk's own heading", () => {
    const l = lessonById("your-brokerage")!;
    const said = l.steps.map((s) => ("say" in s ? (typeof s.say === "function" ? s.say(ctx(GAME_CONFIG)) : s.say) : "")).join(" ");
    expect(said).toContain(`waits ${GAME_CONFIG.contracts.tenderHours} hours under ${DESK.offerHead}.`);
    expect(said).not.toContain("Offered to you");
  });

  it("the button that opens the company has a place, the one its name's box has", () => {
    expect(placeOf("hub.start")!.open!.id).toBe(placeOf("field.name")!.open!.id);
  });
});

describe("the board for a truck on a job", () => {
  it("says a booking there is its next load, from where and when it's free; for a truck free now, nothing", async () => {
    const g = await TestGame.create(undefined, undefined, 41, GAME_RUN);
    const c = g.join("Ahead Freight", "oo", "LAX")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    S.game = g as never;
    S.selTruck = t.id;
    const lines = (): Promise<string[]> =>
      withMiniDom((root) => {
        draw(root, h(Loads, null));
        expect(root.textContent).toContain(BOARD.filter);
        return byClass(root, "boardahead").map((e) => e.textContent);
      });
    expect(await lines()).toEqual([]);
    const first = boardRows(w, c, t, { dest: "any", maxDh: 300, query: "" }).find((x) => !x.block && x.reach?.ok)!;
    expect(g.act({ type: "book_load", truckId: t.id, loadId: first.l.id }).ok).toBe(true);
    expect(aheadable(w, t)).toBe(true);
    const free = freeAt(w, t);
    expect(await lines()).toEqual([WINDOWS.boardAhead(truckNo(t.id), free.label, free.placeName)]);
    // A truck in the shop is on no job: its next load is booked with no such line.
    const was = { status: t.status, loadId: t.loadId };
    Object.assign(t, { status: "repair", loadId: null });
    expect(aheadable(w, t)).toBe(true);
    expect(await lines()).toEqual([]);
    Object.assign(t, was);
  }, 120_000);
});

describe("the pay card's cash", () => {
  const line = (o: Partial<PayLine>): PayLine => {
    const l = { load: 2_000, settlement: 20, fuel: 300, tolls: 21, driver: 0, upkeep: 60, lessor: 500, held: 0, draw: 0, detention: 0, detentionAt: { pickupH: 0, deliveryH: 0 }, ...o } as PayLine;
    // What reached the company (rolling.ts payLine): the owner's pay stays with it, so it is in no cost here.
    return { ...l, yours: l.load + l.detention - l.settlement - l.fuel - l.tolls - l.driver - l.upkeep - l.lessor - l.held };
  };
  const card = (l: PayLine, limits: Partial<NonNullable<PaidCard["limits"]>> = {}): PaidCard => ({ from: "Fresno", to: "Reno", lateH: 0, line: l, paid: "", hiredDriver: null, key: "k", limits: { minimum: true, said: null, fee: null, when: null, ...limits } });
  const head = (d: PaidCard): Promise<{ cash: string; from: string | null }> =>
    withMiniDom((root) => {
      const f = payFigures(d);
      draw(root, h(PayHero, { d, profit: f.profit, cash: f.cash, stamp: "s" }));
      return { cash: byClass(root, "paycashline")[0]!.textContent, from: byClass(root, "paycashfrom")[0]?.textContent ?? null };
    });

  it("a line under it takes the profit to it, every term in whole FD, on a profit and on a loss", async () => {
    const cards: [PaidCard, string][] = [
      [card(line({ held: 503, draw: 201, rent: 302 })), "That's the profit, plus your pay 201, minus 503 held and 302 toward this week's lease minimum."],
      [card(line({ held: 503, draw: 201 })), "That's the profit, plus your pay 201, minus 503 held."],
      [card(line({ rent: 302 }), { fee: { kind: "quick", fd: 40 } }), "That's the profit, minus 302 toward this week's lease minimum and 40 for quick pay."],
      [card(line({ load: 700, held: 100, draw: 201, lessor: 175 })), "That's the loss, −77, plus your pay 201, minus 100 held."],
    ];
    for (const [d, words] of cards) {
      const { cash, from } = await head(d);
      expect(from).toBe(words);
      const f = payFigures(d);
      const n = (re: RegExp): number => Number((words.match(re)?.[1] ?? "0").replace(/,/g, ""));
      const less = [...words.slice(words.indexOf("minus")).matchAll(/([\d,]+) (held|toward|for)/g)].reduce((a, m) => a + Number(m[1]!.replace(/,/g, "")), 0);
      expect(f.profit + n(/your pay ([\d,]+)/) - less).toBe(f.cash);
      expect(cash).toContain(`${fdFull(Math.abs(f.cash))} FD`);
    }
  });

  it("says nothing where the profit is the cash and the hold", async () => {
    const d = card(line({ held: 100 }));
    const f = payFigures(d);
    expect(f.cash + f.held).toBe(f.profit);
    expect((await head(d)).from).toBeNull();
  });
});
