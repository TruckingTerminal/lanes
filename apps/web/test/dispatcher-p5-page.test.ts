import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { bookNowFirstOn, dayOf, logDispatch, placeLegMiles, readyAheadDaysOf, roundT, placeOfHub, reachLimit, vetAllowed, whySits, type Company, type DispatchLogEntry, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, rateShown } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { DH_CAP_LIMITS, dhCapLimits, formOf, ordersFrom } from "../src/dispatcherform.js";
import { breakdown } from "../src/explain.js";
import { fdFull, hoursLabel, profitSigned, TRAILER_NAME } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { didLine, placeWithState, readyWait, roundHH, wonFarLine, wouldBidOf } from "../src/limitsui.js";
import { cardRoundHH, cashTerms, handOn, laterNamed, sheetCashLine, sheetCashOf, signedFd, sitFigure, sitWays } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { emptyLine, noRunLine } from "../src/ui/LimitsUI.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P5 of the dispatcher's set, after the sixth preview: B1 the idle card's named load at Book now when it pays
 * there; B2 the load sheet's bids line beside a green Book now; B3 a win past the owner's own empty miles, and the
 * switch-on sheet's reach in one sentence; B4 the idle card's nothing-lines say what is counted, and follow a form change
 * at once; and the if-small items S1 to S9. Each with the levers a test needs set in the test.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: { enabled: true, perDay: 1, capMult: 2 } };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 4_242): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P5 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
/** The page's state on the test world, with a browser's timer and media query (toasts and the tab switch read them). */
const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  const g0 = globalThis as { window?: unknown; localStorage?: unknown };
  const hadWindow = "window" in g0;
  const hadStore = "localStorage" in g0;
  if (!hadWindow) g0.window = { setTimeout: () => 0, matchMedia: () => ({ matches: false }) };
  if (!hadStore) {
    const m = new Map<string, string>();
    g0.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
    S.toast = null;
    S.openLoad = null;
    S.boardReachOnce = null;
    S.bidFirstOnce = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
/** A truck sitting with the limits on, the owner's floor at `pct` over break-even (a share) and the region at `region`. */
async function sitting(pct: number, region: number | null = null): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game();
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region");
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: pct }, { kind: "region", radiusMi: region }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
/** A load at the truck's own town to a neighbouring market, open, at these figures (the P4b test's shape). */
function loadAt(g: TestGame, truck: Truck, x: Partial<Load>): Load {
  const w = g.w;
  const lane = w.net.lanes.find((y) => y.origin === truck.hub && y.dest !== truck.hub)!;
  const from = truck.place;
  const to = placeOfHub(lane.dest);
  const miles = Math.round(placeLegMiles(w, from, to));
  const l = {
    id: w.nextLoadId++, laneId: lane.id, origin: lane.origin, dest: lane.dest, miles, equipment: truck.trailer,
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 29,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: from, destPlace: to, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...x,
  } as Load;
  w.loads.set(l.id, l);
  return l;
}

describe("B1: the idle card's named load at Book now when it pays there", () => {
  it("Book now's figure first, then its break-even as the sheet names it; the card's own move is Book now", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    const why0 = whySits(w, truck);
    expect(why0.load).not.toBeNull();
    const l = why0.load!;
    // A load in reach that pays the truck at its ceiling (no limit in the way) and pays at Book now too. Page batch P6, B1:
    // the card names the engine's first bid, so the board holds this load alone.
    l.ceiling = 50;
    l.bookNow = 40;
    for (const [id, x] of w.loads) if (x.status === "open" && id !== l.id) w.loads.delete(id);
    c.orders = [...c.orders];
    expect(whySits(w, truck).limit).toBeNull();
    truck.idleSinceT = w.t - 30 * 60;
    await withGame(g, () => {
      const h = handOn(w, c, truck);
      expect(h?.row.l.id).toBe(l.id);
      const row = h!.row;
      expect(row.profitBook).toBeGreaterThanOrEqual(0);
      const ans = wouldBidOf(w, c, truck)!;
      expect(ans.bids.map((b) => b.loadId)).toEqual([l.id]);
      const line = sitFigure(w, truck)!;
      // Page batch P12, item 7: the dispatcher's own bid (the engine's answer's rate and profit) beside Book now's; the
      // break-even sentence goes.
      const b = ans.bids[0]!;
      expect(line).toBe(PENDING.sitBidsBeside(1, "dry van", roundHH(w, ans.roundT), placeWithState(w, l.originPlace), placeWithState(w, l.destPlace), rateShown(l, b.rate), profitSigned(b.profitFd), rateShown(l, l.bookNow), signedFd(row.profitBook)));
      expect(line).toContain(`for sure at ${rateShown(l, l.bookNow)}/mi: profit ${signedFd(row.profitBook)}.`);
      expect(line).not.toContain("loses money");
      expect(line).not.toMatch(/pays this truck|at a bid of about/);
      const ways = sitWays(w, c, truck);
      expect(ways[0]).toMatchObject({ kind: "book", profitFd: row.profitBook });
      expect(ways.some((x) => x.kind === "bid")).toBe(false);
    });
  }, 120_000);

  it("the drafts: Book now first; with Book now red, the loss there and the break-even as the bid it covers its costs from", () => {
    // Page batch P6, B1: the promise as the engine's answer reads, worded as a reading of the board now.
    expect(PENDING.sitPaysBookNow(2, "dry van", "06:00", "El Paso, TX", "Pflugerville, TX", "+1,032", "5.50", "3.35")).toBe(
      "As things stand, your dispatcher bids on 2 dry van loads at 06:00, starting with El Paso, TX → Pflugerville, TX. Book now gets that load for sure at 5.50/mi: profit +1,032. A bid under its break-even of 3.35/mi loses money.",
    );
    expect(PENDING.sitLosingNone(1, "dry van", "12:00", "Memphis, TN", "Hobbs, NM", "2.48", { loss: "156", rate: "2.23" })).toBe(
      "As things stand, your dispatcher bids on Memphis, TN → Hobbs, NM at 12:00. That load loses 156 at Book now (2.23/mi) and makes money only if the bid is over its break-even of 2.48/mi.",
    );
    expect(PENDING.sitLosingNone(1, "dry van", "12:00", "A", "B", "2.48")).toMatch(/at 12:00\. That load makes money only if the bid is over its break-even of 2\.48\/mi\.$/);
  });
});

describe("B2: the load sheet's bids line beside a Book now that pays", () => {
  it("about bids, ending on Book now's figure; with Book now red, as before", () => {
    expect(PENDING.laneUnderBreakEvenBook("2.65", "2.83", "3.09", "+115")).toBe("Bids here clear near 2.65, under your break-even of 2.83, so a winning bid would likely lose money. Book now at 3.09 pays +115.");
    expect(PENDING.laneUnderBreakEven("2.65", "2.83")).toBe("Bids here clear near 2.65, under your break-even of 2.83, and Book now loses too, so this load will likely lose money either way.");
    const board = src("ui", "panels", "Board.tsx");
    // Page batch P8, item 3: with Book now red, sitsui.ts redLaneLine (laneUnderBreakEven unless red by less than your pay).
    // Page batch P9, item 7: a Book now whose profit rounds to 0 takes redLaneLine's zero line, not "pays 0".
    expect(board).toContain("const laneLine = bookUp && !roundsToZero(r.profitBook) ? PENDING.laneUnderBreakEvenBook(rateShown(l, clears), r.be.toFixed(2), rateShown(l, l.bookNow), signed(r.profitBook)) : redLaneLine(w, r, rateShown(l, clears));");
  });
});

describe("B3: a win past the owner's own empty miles, and the reach on the switch-on sheet", () => {
  it("the log's won line and the truck card say past your figure, with how long the truck had no load", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    await withGame(g, () => {
      const own = reachLimit(w, c, truck)!.ownerMi;
      const [a, b] = [placeOfHub(1), placeOfHub(2)];
      truck.idleSinceT = w.t - (2 * 24 + 15) * 60;
      const plain = { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: 9_999_998, order: 0, atFloor: false, result: "won", rate: 3.38, breakEven: 3, netFd: 117, profitFd: 117, dhMi: 757, fromPlace: a, toPlace: b } as DispatchLogEntry;
      // Page batch P17, item 8(b): without the owner's figure kept, no clause. Page batch P19, item 3: the entry's own
      // owner's figure and hours with no load (dispatcher.limits.record, Judged ownerMi and noLoadHours) give it.
      expect(didLine(w, c, plain)).not.toContain("past your");
      const won = { ...plain, ownerMi: own, noLoadHours: 63 } as DispatchLogEntry;
      logDispatch(w, c, won);
      const line = didLine(w, c, won)!;
      expect(line).toContain(`, 757 mi empty (past your ${fdFull(own)} mi, after ${hoursLabel(63)} with no load): won, profit about +117 FD`);
      // Within the owner's figure: no clause. A lost bid: none either.
      expect(didLine(w, c, { ...won, dhMi: own } as DispatchLogEntry)).not.toContain("past your");
      expect(didLine(w, c, { ...won, result: "lost" } as DispatchLogEntry)).not.toContain("past your");
      // Idle again since the bid: the line reads the same, from the record.
      truck.idleSinceT = w.t + 60;
      expect(didLine(w, c, won)).toBe(line);
      // The truck card while it heads empty to that pickup.
      truck.idleSinceT = w.t - (2 * 24 + 15) * 60;
      const keep = { status: truck.status, loadId: truck.loadId };
      truck.status = "toPickup";
      truck.loadId = 9_999_998;
      expect(wonFarLine(w, c, truck)).toBe(PENDING.wonPastYoursCard("757", fdFull(own), hoursLabel(63)));
      truck.status = keep.status;
      truck.loadId = keep.loadId;
      expect(wonFarLine(w, c, truck)).toBeNull();
    });
    expect(src("ui", "panels", "Fleet.tsx")).toContain("{wonFarLine(w, c, t) ? <p class=\"small muted\">{wonFarLine(w, c, t)}</p> : null}");
  }, 120_000);

  it("the switch-on sheet gives the reach and its widening in one sentence; its last line keeps only that the truck stays", async () => {
    const { g, c } = await sitting(0.05);
    const w = g.w;
    withLimits(g, { reach: { enabled: true, perDay: 1, capMult: 10, capMi: 800 } } as Partial<Limits>);
    const x = { regionMi: 700, margin: 0.05, cheapOut: false };
    const line = emptyLine(w, c);
    // Page batch P9, item 5: the rate, the owner's figure again each day after the first (reach.perDay 1).
    expect(line).toMatch(/^It sends a truck up to (\d+) mi empty to a pickup\. Once the truck has gone a day without a load, that grows by \1 mi a day, a little every hour, up to 800 mi\. You can change the \1 in the dispatcher's form\.$/);
    expect(noRunLine(w, c, x)).toBe(PENDING.limitsNoRunStays);
    expect(PENDING.limitsEmptyMiWidens("180", "800", "180", 24)).toBe("It sends a truck up to 180 mi empty to a pickup\. Once the truck has gone a day without a load, that grows by 180 mi a day, a little every hour, up to 800 mi. You can change the 180 in the dispatcher's form.");
    // The reach rule off: the plain sentence, and the old last line.
    withLimits(g, { reach: { enabled: false, perDay: 1, capMult: 2 } });
    expect(emptyLine(w, c)).toMatch(/^It sends a truck up to \d+ mi empty to a pickup\./);
    expect(noRunLine(w, c, x)).toBe(PENDING.limitsNoRun(null, null));
  }, 120_000);
});

describe("B4: the idle card's nothing-lines say what is counted, and follow a form change at once", () => {
  it("loads it would take later, and the board's others in reach it won't take, each said", async () => {
    const { g, c, truck } = await sitting(0, null);
    const w = g.w;
    for (const [id, l] of w.loads) if (l.status === "open") w.loads.delete(id);
    const day = w.cfg.time.gameMinutesPerDay;
    // Page batch P19, item 2: ready on a day after the next round's and the days dispatcher.limits.readyAheadDays reads ahead.
    const readyT = (dayOf(roundT(w, w.round + 1), w.cfg) + 1 + readyAheadDaysOf(w, c)) * day + 18 * 60;
    const later = loadAt(g, truck, { readyT });
    // A load ready today that strict vetting keeps from a new authority: on the board, never the dispatcher's.
    expect(vetAllowed(w, c)[2]).toBe(false);
    loadAt(g, truck, { vet: 2 });
    const why = whySits(w, truck);
    expect(why.limit).toBe("nothing");
    expect(why.later?.count).toBe(1);
    const trailer = TRAILER_NAME[truck.trailer].toLowerCase();
    const mi = fdFull(reachLimit(w, c, truck)!.currentMi);
    const rows = boardRows(w, c, truck, { dest: "any", maxDh: reachLimit(w, c, truck)!.currentMi, query: "" }).length;
    expect(rows).toBe(2);
    const line = await withGame(g, () => sitFigure(w, truck));
    const hh = await withGame(g, () => cardRoundHH(w, c, truck));
    // Page batch P9, item 1: the load the count counts is named (before, "1 load it would take is ready ..."); the others said.
    const named = (await withGame(g, () => laterNamed(w, c, truck)))!;
    expect(named.row.l.id).toBe(later.id);
    const named0 = PENDING.sitNothingLaterNamed(trailer, mi, hh, placeWithState(w, later.originPlace), placeWithState(w, later.destPlace), fdFull(Math.round(named.row.dh)), whenAt(w, readyT), profitSigned(named.row.profitBook), 0, named.book, readyAheadDaysOf(w, c), readyWait(w, truck, later)?.wait ?? null, bookNowFirstOn(w, c));
    expect(line).toBe(`${named0} ${PENDING.sitNothingOthers(1)}`);
    // Page batch P20, item 6: the named line's short lead.
    expect(line).toMatch(/^Nothing within \d+ mi to bid on at \d\d:00\. .+ → .+, \d+ mi away, is ready /);
  }, 120_000);

  it("the drafts", () => {
    expect(PENDING.sitNothing("dry van", "195")).toBe("There's no dry van load within 195 mi your dispatcher would take today.");
    expect(PENDING.sitNothingLater("dry van", "195", 3, "Thu 18:00", "06:00")).toBe("Right now, there's no dry van load within 195 mi that your dispatcher would bid on at 06:00. 3 loads it would take are ready later, the first Thu 18:00. It bids on each from the day it's ready, and on anything that turns up sooner.");
    expect(PENDING.sitNothingOthers(3)).toBe("The board has 3 loads in reach that it won't take.");
    expect(PENDING.sitNothingOthers(1)).toBe("The board has 1 load in reach that it won't take.");
  });

  it("the reason reads the orders as saved, within the same game minute", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    truck.idleSinceT = w.t - 30 * 60;
    await withGame(g, () => {
      const before = sitFigure(w, truck)!;
      const t0 = w.t;
      const orders = c.orders.map((o) => (o.kind === "floor" ? { ...o, breakEvenPlusPct: 5 } : o));
      expect(g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
      expect(w.t).toBe(t0);
      const after = sitFigure(w, truck)!;
      expect(after).not.toBe(before);
      // A fresh read (the memo dropped) gives the same.
      w.cfg = { ...w.cfg };
      expect(sitFigure(w, truck)).toBe(after);
    });
  }, 120_000);
});

describe("S1: the load sheet's cash as a row with its note", () => {
  it("the row's figure and terms are the sentence's; the note is the terms as a sentence", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    await withGame(g, () => {
      const rows = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block).slice(0, 5);
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) {
        const x = sheetCashOf(w, c, truck, r)!;
        expect(sheetCashLine(w, c, truck, r)).toBe(PENDING.sheetCash(signedFd(x.cash), x.terms));
        expect(PENDING.sheetCashNote(x.terms)).toBe(`T${x.terms.slice(1)}.`);
      }
    });
    expect(src("ui", "panels", "Board.tsx")).toContain("[PENDING.sheetCashRow, <span class={cash.cash < -0.5 ? \"warn\" : undefined}>{`≈ ${signedFd(cash.cash)} FD`}</span>]");
  }, 120_000);
});

describe("S2, S3, S5, S8 and S9", () => {
  it("S2: the switch-on sheet says when the truck stands outside the region picked", () => {
    expect(PENDING.limitsTruckOutside(1, "741", "Dallas, TX")).toBe("Truck 1 is 741 mi from Dallas, TX now, outside this region. Until it's back inside, your dispatcher only takes loads that end closer to home.");
    expect(src("ui", "LimitsUI.tsx")).toContain("truck && x.regionMi !== null && homeMi > x.regionMi ? PENDING.limitsTruckOutside(");
  });

  it("S3: a load the dispatcher bids on from its ready day leads a reason the owner's rules give", () => {
    // Page batch P7, item 5: the next round leads, the later load second.
    expect(PENDING.sitLaterLead("El Paso, TX", "Cedar Hill, TX", "Mon 06:00", "18:00")).toBe("As things stand, there's nothing your dispatcher would bid on at 18:00. El Paso, TX → Cedar Hill, TX is ready Mon 06:00. It bids on that one then, and on anything that turns up sooner.");
    const sits = src("sitsui.ts");
    expect(sits).toContain("const lead = why.later && why.limit !== null ? laterLead(w, c, t, cardRoundHH(w, c, t, roundAt)) : \"\";");
    expect(sits).toContain("nextThree(w, c, t).find((n) => n.readyT !== null && n.mark === null)");
  });

  it("S5: the Loads tab's empty-miles slider can stand at the reach itself", () => {
    expect(src("ui", "panels", "Board.tsx")).toContain("min={dhTop % 10} max={dhTop} step=\"10\"");
  });

  it("S8: the pay card's minimum part is owed with or without a load, with the lessor's whole take; the floor counts long empty miles", () => {
    // Page batch P7, item 1: the card's rows show the whole share and the minimum's part, so the clause names the money only.
    expect(cashTerms(647, 551, 318, null, null, false, { share: "25%", allFd: 459 })).toBe(
      "the profit, plus your pay 647, minus 551 held toward your own truck, still yours (see Money) and the 318 lease minimum",
    );
    expect(cashTerms(647, 0, 318, null, null, false, { share: "25%", allFd: 318 })).not.toContain("in all");
    expect(cashTerms(647, 0, 318, null, null, false, { share: "25%", allFd: 318 })).toContain("minus the 318 lease minimum");
    // The load sheet keeps its own words.
    expect(cashTerms(647, 0, 318, null)).toContain("318 to the lessor toward this week's lease minimum");
    // Page batch P6, A1: the floor a mile with the empty miles counted in is gone; the empty miles are named beside the FD.
    expect(PENDING.sitShortLoss("A", "B", "3.66", "1,045", "448")).toContain(", counting its 448 empty miles to the pickup.");
  });

  it("S9: the form's empty miles with the limits on stop at the engine's cap", async () => {
    const { g } = await game();
    withLimits(g, { ...ALL_ON, reach: { enabled: true, perDay: 1, capMult: 2, capMi: 800 } } as Partial<Limits>);
    expect(dhCapLimits(g.w)).toBe(800);
    const f = formOf(PLAYER_DISPATCHER_ORDERS, 180);
    expect(ordersFrom({ ...f, dh: 950 }, true, PLAYER_DISPATCHER_ORDERS, true, false, 180, dhCapLimits(g.w)).find((o) => o.kind === "bid")).toMatchObject({ maxDeadheadMi: 800 });
    withLimits(g, { reach: { enabled: true, perDay: 1, capMult: 2, capMi: null } } as Partial<Limits>);
    expect(dhCapLimits(g.w)).toBe(DH_CAP_LIMITS);
    const form = src("ui", "panels", "Dispatcher.tsx");
    expect(form).toContain("max={limits ? dhCapLimits(w) : DH_CAP}");
    expect(form).toContain("limits ? Math.min(f0.dh, dhCapLimits(w)) : f0.dh");
    expect(src("sitsui.ts")).toContain("mi <= dhCapLimits(w)");
  }, 120_000);
});

// Page batch P6, B2: S4's line from the page's own guess at draw time (sitsui.ts noBidLine) is gone; the round's own
// no-bid entry stands in its place (dispatcher-p6-page.test.ts, B2).


describe("S7: the profit sheet's per-mile rows read true", () => {
  it("a row whose rate and miles as shown do not multiply to its figure is marked about; one that does is not", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    const parse = (v: string) => Number(v.replace(/[^\d−-]/g, "").replace("−", "-"));
    let marked = 0;
    await withGame(g, () => {
      for (const r of boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((x) => !x.block).slice(0, 12)) {
        const p = breakdown(w, c, "board.profitChip", { loadId: r.l.id, truckId: truck.id })!;
        for (const row of p.rows) {
          const m = /^(?:Minus break-even )?([\d.]+)\/mi × ([\d,]+) mi(, about)?$/.exec(row.label);
          if (!m) continue;
          const product = Math.round(Number(m[1]) * Number(m[2]!.replace(/,/g, "")));
          expect(m[3] !== undefined).toBe(product !== Math.abs(parse(row.value)));
          if (m[3]) marked++;
        }
      }
    });
    expect(marked).toBeGreaterThanOrEqual(0);
    expect(PENDING.figAbout("3.78/mi × 506 mi")).toBe("3.78/mi × 506 mi, about");
  }, 120_000);
});
