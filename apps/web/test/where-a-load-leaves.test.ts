import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { ComponentChildren, VNode } from "preact";
import { handReachMi, MANUAL_BID_MAX_DEADHEAD_MI, staffById, type Company, type Truck } from "@lanes/engine";
import { boardRows, type BoardRow } from "../src/board.js";
import { notesState } from "../src/books.js";
import { LEAVES } from "../src/copy-leaves.js";
import { BOARD } from "../src/copy.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { citySatWords, COLD_BELOW, isCold, SAT_SHOWN_H, satShown, satWords } from "../src/leaves.js";
import { KEEP_DAYS, readSits, sitsAt, spellsOf } from "../src/sitlog.js";
import { S } from "../src/state.js";
import { CitySat } from "../src/ui/CityPane.js";
import { LeavesLine, LoadCard } from "../src/ui/panels/Board.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Where a load leaves you: the company's own spells of sitting (sitlog.ts, read hour by hour and kept with a copy of the
 * world), and the words the board's row, the load sheet and the city pane say about a destination few loads leave and a
 * place the company's trucks sat a day or more.
 */
function textOf(x: ComponentChildren): string {
  if (x === null || x === undefined || typeof x === "boolean") return "";
  if (typeof x === "string" || typeof x === "number") return String(x);
  if (Array.isArray(x)) return x.map(textOf).join("");
  const v = x as VNode<{ children?: ComponentChildren }>;
  return textOf(v.props?.children);
}
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 7_301, hub = "DAL"): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Leaves Freight", "oo", hub)!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
const rowsOf = (g: TestGame, c: Company, t: Truck): BoardRow[] => boardRows(g.w, c, t, { dest: "any", maxDh: Math.max(Math.min(300, MANUAL_BID_MAX_DEADHEAD_MI), Math.ceil(handReachMi(g.w, c, t))), query: "" });
const withGame = <T,>(g: TestGame, run: () => T): T => {
  S.game = g as never;
  try {
    return run();
  } finally {
    S.game = null;
  }
};

/**
 * A spell put on the record without running the engine: the truck stands idle at `hub` from `hours` ago, is read, then is
 * read again on a load. Its own fields are put back after.
 */
function sitFor(g: TestGame, truck: Truck, hub: number, hours: number): void {
  const was = { status: truck.status, hub: truck.hub, loadId: truck.loadId, idleSinceT: truck.idleSinceT, sitSinceT: truck.sitSinceT };
  Object.assign(truck, { status: "idle", hub, loadId: null, idleSinceT: g.w.t - hours * 60, sitSinceT: undefined });
  readSits(g.w);
  Object.assign(truck, { status: "loaded", loadId: 1 });
  readSits(g.w);
  Object.assign(truck, was);
}

describe("1: the spells", () => {
  it("a truck kept idle 30 game hours at a hub leaves one spell of about 30 h with that hub", async () => {
    const { g, c, truck } = await game();
    g.act({ type: "set_standing_orders", orders: [] });
    for (let h = 0; h < 30; h++) g.stepHour();
    expect(truck.status).toBe("idle");
    const hub = truck.hub;
    const s0 = spellsOf(g.w, c)!;
    expect(s0.open.get(truck.id)?.hub).toBe(hub);
    expect(s0.spells).toEqual([]);
    const row = rowsOf(g, c, truck).find((r) => !r.block)!;
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
    g.stepHour();
    const s = spellsOf(g.w, c)!;
    expect(s.open.has(truck.id)).toBe(false);
    expect(s.spells.length).toBe(1);
    const x = s.spells[0]!;
    expect(x.hub).toBe(hub);
    expect(x.truck).toBe(truck.id);
    expect((x.toT - x.fromT) / 60).toBeGreaterThanOrEqual(29);
    expect((x.toT - x.fromT) / 60).toBeLessThanOrEqual(32);
    const r = sitsAt(g.w, c, hub)!;
    expect(r.n).toBe(1);
    expect(r.longestH).toBe((x.toT - x.fromT) / 60);
    // The home hub is on the record, never named.
    expect(hub).toBe(c.homeHub);
    expect(satShown(g.w, c, hub)).toBeNull();
  });

  it("a spell of 8 h is not kept, one during days off is not kept, and one older than 60 days is pruned", async () => {
    const { g, c, truck } = await game();
    const away = (c.homeHub + 3) % g.w.net.hubs.length;
    sitFor(g, truck, away, 8);
    expect(spellsOf(g.w, c)!.spells).toEqual([]);
    // Days off: the driver home for two more days, the truck idle a day and a half.
    const d = staffById(g.w, truck.driverId)!;
    const home = d.homeUntilDay;
    d.homeUntilDay = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay) + 2;
    sitFor(g, truck, away, 36);
    d.homeUntilDay = home;
    expect(spellsOf(g.w, c)!.spells).toEqual([]);
    sitFor(g, truck, away, 30);
    expect(sitsAt(g.w, c, away)?.n).toBe(1);
    expect(satShown(g.w, c, away)?.n).toBe(1);
    // 60 game days on, the spell is gone (the clock moved by hand: the hook only reads it).
    const t0 = g.w.t;
    g.w.t = t0 + (KEEP_DAYS + 1) * g.w.cfg.time.gameMinutesPerDay;
    expect(sitsAt(g.w, c, away)).toBeNull();
    readSits(g.w);
    expect(spellsOf(g.w, c)!.spells).toEqual([]);
    g.w.t = t0;
  });

  it("only the company's own trucks, of companies people run", async () => {
    const { g, c } = await game();
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    for (let h = 0; h < 24 * 3; h++) g.stepHour();
    const note = notesState(g.w).find(([k]) => k === "sitlog")![1] as Map<number, unknown>;
    expect([...note.keys()]).toEqual([c.id]);
    for (const x of spellsOf(g.w, c)!.spells) expect(g.w.trucks[x.truck - 1]!.companyId).toBe(c.id);
  });
});

describe("2: a replay gives the same spells", () => {
  it("restored from its log, the world's sitlog note is the same", async () => {
    const { g, c, truck } = await game(7_302, "MIA");
    g.act({ type: "set_standing_orders", orders: [] });
    for (let h = 0; h < 40; h++) g.stepHour();
    const row = rowsOf(g, c, truck).find((r) => !r.block)!;
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    for (let h = 0; h < 24 * 8; h++) g.stepHour();
    expect(spellsOf(g.w, c)!.spells.length).toBeGreaterThan(0);
    const r = await TestGame.restore(JSON.parse(JSON.stringify(g.log)), undefined, undefined, undefined, GAME_RUN);
    const of = (x: TestGame) => JSON.stringify([...(notesState(x.w).find(([k]) => k === "sitlog")![1] as Map<number, { open: Map<number, unknown>; spells: unknown[] }>)].map(([k, v]) => [k, [...v.open], v.spells]));
    expect(r.w.t).toBe(g.w.t);
    expect(of(r)).toBe(of(g));
  });
});

describe("3: when the words show", () => {
  it("cold only where the figure reads 0.6 or less, never with hot or tight; sat words from 24 h; neither on a blocked row", async () => {
    const { g, c, truck } = await game();
    const rows = rowsOf(g, c, truck);
    const r = rows.find((x) => !x.block && x.l.dest !== c.homeHub)!;
    const name = (i: number) => g.w.net.hubs[i]!.name;
    const card = (x: BoardRow) => withGame(g, () => textOf(LoadCard({ r: x, truck, name })));
    const sheet = (x: BoardRow) => withGame(g, () => textOf(LeavesLine({ w: g.w, r: x, truck })));
    const cold = LEAVES.cold(name(r.l.dest));
    expect(COLD_BELOW).toBe(0.65);
    expect(isCold(0.64)).toBe(true);
    expect(isCold(0.65)).toBe(false);
    // The figure beside the words: 0.6 or less on a cold row, 0.7 or more on any other.
    for (let h = 0; h <= 2; h += 0.001) expect(isCold(h), String(h)).toBe(Number(h.toFixed(1)) <= 0.6);
    expect(card({ ...r, heat: 0.4 })).toContain(cold);
    expect(card({ ...r, heat: 0.65 })).not.toContain(cold);
    expect(sheet({ ...r, heat: 0.65 })).toBe("");
    for (const heat of [1.1, 1.6]) {
      const t = card({ ...r, heat });
      expect(t).not.toContain(cold);
      expect(t).toMatch(/market (hot|tight)/);
    }
    expect(sheet({ ...r, heat: 0.44 })).toMatch(/^Ends in .+, [A-Z]{2}: 0\.4 loads per truck there last round\.$/);
    // A blocked row keeps its reason alone.
    const blocked = { ...r, heat: 0.4, block: "Too far" };
    expect(card(blocked)).not.toContain(cold);
    expect(sheet(blocked)).toBe("");
    // A spell of 20 h isn't named; one of 26 h is, in the row's foot and on the sheet, with the figure.
    sitFor(g, truck, r.l.dest, 20);
    expect(satShown(g.w, c, r.l.dest)).toBeNull();
    expect(card({ ...r, heat: 1 })).not.toContain("You sat");
    sitFor(g, truck, r.l.dest, 26);
    const rec = satShown(g.w, c, r.l.dest)!;
    expect(rec.n).toBe(1);
    expect(rec.longestH).toBeGreaterThanOrEqual(SAT_SHOWN_H);
    const said = satWords(g.w, rec);
    expect(said).toMatch(/^You sat there for 1\u00a0d\u00a02\u00a0h on [A-Z][a-z]{2} \d{1,2}$/);
    expect(card({ ...r, heat: 1 })).toContain(said);
    expect(card({ ...r, heat: 1 })).not.toContain(cold);
    expect(sheet({ ...r, heat: 1 })).toMatch(/: 1\.0 loads per truck there last round\. You sat there for 1\u00a0d\u00a02\u00a0h on .+\.$/);
    expect(card(blocked)).not.toContain(said);
    // Two spells: counted, from the first, with the longest; the city pane says the same.
    sitFor(g, truck, r.l.dest, 50);
    const two = satShown(g.w, c, r.l.dest)!;
    expect(two.n).toBe(2);
    expect(satWords(g.w, two)).toMatch(/^You've sat there 2 times since [A-Z][a-z]{2} \d{1,2}, for 2\u00a0d\u00a02\u00a0h at the longest$/);
    expect(citySatWords(g.w, two)).toMatch(/^Your trucks have sat here 2 times since [A-Z][a-z]{2} \d{1,2}, for 2\u00a0d\u00a02\u00a0h at the longest\.$/);
    expect(withGame(g, () => textOf(CitySat({ hub: r.l.dest })))).toBe(citySatWords(g.w, two));
    // Never the home hub.
    sitFor(g, truck, c.homeHub, 40);
    expect(sitsAt(g.w, c, c.homeHub)?.n).toBe(1);
    expect(withGame(g, () => textOf(CitySat({ hub: c.homeHub })))).toBe("");
  });
});

describe("4: how often a row is cold", () => {
  it("over 30 days, the cold share of the rows the board shows", async () => {
    const { g, c } = await game(7_304, "ATL");
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    let rows = 0;
    let cold = 0;
    let hot = 0;
    for (let h = 0; h < 24 * 30; h++) {
      g.stepHour();
      if (h % 6) continue;
      for (const t of g.w.trucksByCompany.get(c.id) ?? []) {
        for (const r of rowsOf(g, c, t)) {
          if (r.block) continue;
          rows++;
          if (isCold(r.heat)) cold++;
          if (r.heat >= 1.1) hot++;
          expect(isCold(r.heat) && r.heat >= 1.1).toBe(false);
        }
      }
    }
    const share = cold / rows;
    console.log(`cold rows ${cold} of ${rows} (${(share * 100).toFixed(1)}%), hot or tight ${hot}`);
    // The share is logged; a cold mark that most rows carried would say nothing.
    expect(rows).toBeGreaterThan(100);
    expect(cold).toBeGreaterThan(0);
    expect(share).toBeLessThanOrEqual(0.35);
  }, 120_000);
});

describe("5: the screens read the words and the record", () => {
  it("Board.tsx's row foot and load sheet read LEAVES; the city pane reads the record", () => {
    const board = src("ui", "panels", "Board.tsx");
    const card = board.slice(board.indexOf("export function LoadCard"), board.indexOf("function NonePaysCard"));
    expect(card).toMatch(/lcfoot[\s\S]*LEAVES\.cold\(/);
    expect(card).toContain("satWords(");
    expect(card).toMatch(/bidPays \|\| r\.heat >= 1\.1 \|\| cold \|\| sat/);
    const line = board.slice(board.indexOf("function LeavesLine"), board.indexOf("function LoadSheet"));
    expect(line).toContain("LEAVES.sheet(");
    expect(line).toContain("LEAVES.sheetSat(");
    const sheet = board.slice(board.indexOf("function LoadSheet"));
    expect(sheet).toMatch(/<NoteHead id="load" title=\{`\$\{place\(l\.originPlace\)\} → \$\{place\(l\.destPlace\)\}`\} \/>\s*<LeavesLine /);
    const city = src("ui", "CityPane.tsx");
    expect(city).toMatch(/class="citybody">[\s\S]*<CitySat hub=\{i\} \/>/);
    expect(city).toContain("satShown(");
    expect(src("leaves.ts")).toContain("sitsAt(w, c, hub, SAT_SHOWN_H)");
    // The note: kept with a copy, read hour by hour.
    const log = src("sitlog.ts");
    expect(log).toMatch(/^keepNote\("sitlog", SPELLS\);$/m);
    expect(log).toMatch(/^afterHour\(readSits\);$/m);
    expect(BOARD.hotTo("X")).toBe("X: market hot");
  });
});

describe("6: proofread", () => {
  it("every line reads plainly", () => {
    const lines = [
      LEAVES.cold("Homestead"),
      LEAVES.satOnce("3 d 12 h", "Jan 31"),
      LEAVES.satMany(2, "Jan 31", "3 d 12 h"),
      LEAVES.sheet("Homestead, FL", "0.4"),
      LEAVES.sheetSat(LEAVES.satOnce("1 d", "Feb 2")),
      LEAVES.cityOnce("1 d 4 h", "Feb 2"),
      LEAVES.cityMany(3, "Jan 31", "2 d"),
    ];
    expect(lines).toEqual([
      "Homestead: few loads out",
      "You sat there for 3 d 12 h on Jan 31",
      "You've sat there 2 times since Jan 31, for 3 d 12 h at the longest",
      "Ends in Homestead, FL: 0.4 loads per truck there last round.",
      "You sat there for 1 d on Feb 2.",
      "Your trucks sat here for 1 d 4 h on Feb 2.",
      "Your trucks have sat here 3 times since Jan 31, for 2 d at the longest.",
    ]);
    for (const x of lines) expect(x).not.toMatch(/earn|reward|bonus|token|\.\.|  |undefined|NaN/i);
  });
});
