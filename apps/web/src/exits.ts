import { hubMiles, hubOpen, openMapOn, payingMoves, placeOfHub, sitsNow, type Company, type NoRunWhy, type PayingMoves, type Truck, type World } from "@lanes/engine";
import { actsApplied } from "./actsapplied.js";
import { boardRows } from "./board.js";
import { emptyRun } from "./rolling.js";

/**
 * A stranded truck's ways out (the director, 2026-11-09, on the cautious diary's Palm Coast): an idle truck with nothing
 * in reach it may take that pays. Each exit is an empty run, priced as the Truck card prices it (rolling.ts emptyRun),
 * with the loads that would pay from where it ends (paysFrom): home (where a company is local, so its locals-first freight is
 * open), and the hubs within EXIT_WITHIN_MI where at least one load pays, open ones only (freight.openMap: no truck runs
 * empty to a closed one). Cheapest first. Pure: What now? (nextstep.ts), the Truck card and the ways-out sheet read the
 * same list.
 */
export interface Exit {
  hub: number;
  home: boolean;
  /** The run's figure (rolling.ts emptyRun runFd: what it takes from cash with the limits on, said so by `cash`). */
  runFd: number;
  cash: boolean;
  mi: string;
  fd: string;
  time: string;
  /** Loads that would pay from there (paysFrom); null where no true count can be given (a truck that is not idle, limits on). */
  pays: number | null;
}

/** How far a way out reaches, and how many hubs are read for one (the nearest, by road). */
export const EXIT_WITHIN_MI = 600;
const EXIT_HUBS = 10;

// Page batch P16, item 2: kept for the world's config too (as limitsui.ts wouldBidOf is), so a switch moved inside the minute
// reads afresh. Page batch P23, item 2: and for the actions applied (actsapplied.ts), so an order saved or days off ordered
// inside the minute read afresh.
let memo: { w: World | null; t: number; cfg: unknown; acts: number; at: Map<string, Exit[]>; pays: Map<string, number | null>; moves: Map<string, PayingMoves> } = { w: null, t: -1, cfg: null, acts: -1, at: new Map(), pays: new Map(), moves: new Map() };
const fresh = (w: World) => {
  const acts = actsApplied();
  if (memo.w !== w || memo.t !== w.t || memo.cfg !== w.cfg || memo.acts !== acts) memo = { w, t: w.t, cfg: w.cfg, acts, at: new Map(), pays: new Map(), moves: new Map() };
};

/**
 * The engine's run test for an idle truck (truckSits.ts payingMoves), read once a game minute per truck and its orders.
 * Page batch P19, item 1: `when`, the reading it asks for: "round" (the default), the next round with the truck's clocks at
 * its minute, as the empty-run order reads the truck there (board.ts repositionPaid); "now", the next round's board with the
 * clocks as they stand (truckSits.ts sitsNow), for a run the owner makes now.
 */
export function movesFor(w: World, c: Company, t: Truck, when: "round" | "now" = "round"): PayingMoves {
  fresh(w);
  const key = `${c.id}:${t.id}:${t.place}:${t.status}:${when}`;
  let m = memo.moves.get(key);
  if (!m) memo.moves.set(key, (m = when === "now" ? payingMoves(w, c, t, sitsNow(w)) : payingMoves(w, c, t)));
  return m;
}

/**
 * The one count of a hub's loads for a move. With the empty-run rule on (dispatcher.limits.repositionPays; page batch P2,
 * G3), for an idle truck: the engine's own count, the loads there that pay the truck with the run counted (truckSits.ts
 * payingMoves.count), the count the notice, the run button and the dispatcher's run read. With the limits on and a truck
 * that is not idle (on a job or running empty), null: no count, since the board would read it from where the truck is
 * free, the same for every hub (QA's preview: "6 loads pay there" on every town). Otherwise, as before: loads that pay,
 * read as the board reads them, for this truck as if it stood at the hub (the board's 300-mile reach); the ways-out sheet
 * and Send empty's list both say it (QA, client pass 2: "2 loads pay there" against "3 loads there" for one Savannah).
 * Kept for the game minute.
 */
/** The switches a count and a run's figures read (the limits, the empty-run rule), so a memo kept for the minute follows them. */
const switches = (w: World): string => `${w.cfg.dispatcher.limits.enabled ? 1 : 0}${w.cfg.dispatcher.limits.repositionPays ? 1 : 0}`;

export function paysFrom(w: World, c: Company, t: Truck, hub: number): number | null {
  fresh(w);
  const key = `${switches(w)}:${c.id}:${t.id}:${t.status}:${hub}`;
  const hit = memo.pays.get(key);
  if (hit !== undefined) return hit;
  const limits = w.cfg.dispatcher.limits.enabled;
  let n: number | null;
  if (limits && t.status !== "idle") n = null;
  // Page batch P19, item 1: a run the owner makes now (the ways out, the run button), so the truck's clocks as they stand.
  else if (limits && w.cfg.dispatcher.limits.repositionPays && c.human) n = movesFor(w, c, t, "now").count(hub);
  else {
    const there: Truck = { ...t, hub, place: placeOfHub(hub) };
    n = boardRows(w, c, there, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block && r.profitBook > 0).length;
  }
  memo.pays.set(key, n);
  return n;
}

export function exitsFor(w: World, c: Company, t: Truck): Exit[] {
  fresh(w);
  const key = `${switches(w)}:${c.id}:${t.id}:${t.place}`;
  const hit = memo.at.get(key);
  if (hit) return hit;
  const out: Exit[] = [];
  const exit = (hub: number, home: boolean, pays: number | null) => {
    const r = emptyRun(w, t, t.hub, hub);
    out.push({ hub, home, runFd: r.runFd, cash: r.cash, mi: r.mi, fd: r.fd, time: r.time, pays });
  };
  if (t.hub !== c.homeHub) exit(c.homeHub, true, paysFrom(w, c, t, c.homeHub));
  const near = w.net.hubs
    .map((_, i) => i)
    .filter((i) => i !== t.hub && i !== c.homeHub && hubMiles(w, t.hub, i) <= EXIT_WITHIN_MI && hubOpen(w, i))
    .sort((a, b) => hubMiles(w, t.hub, a) - hubMiles(w, t.hub, b) || a - b)
    .slice(0, EXIT_HUBS);
  for (const i of near) {
    const pays = paysFrom(w, c, t, i);
    if (pays !== null && pays > 0) exit(i, false, pays);
  }
  out.sort((a, b) => a.runFd - b.runFd || a.hub - b.hub);
  memo.at.set(key, out);
  return out;
}

/** The starter hubs a reposition order may name (board.ts starterTargets): the open ones with freight.openMap on, else every one. */
const starterTargets = (w: World): readonly number[] => (openMapOn(w) ? w.net.starterIdx.filter((i) => hubOpen(w, i)) : w.net.starterIdx);

/**
 * The hub the reposition order would pick at the next round as things stand (board.ts orderTarget, which the engine does not
 * export): the first reposition order whose idle rounds are up at that round (the round counts one more idle round first,
 * board.ts runBoardRound) and whose hub is open (freight.openMap) and passes the run test. Page batch P16, item 2
 * (limitsui.ts noticeFate).
 */
// Page batch P18, item 9: `ahead`, the idle rounds the round adds first (1 before the round; 0 read at the round's own minute,
// after it ran).
export function otherMarket(w: World, c: Company, t: Truck, m: PayingMoves, ahead = 1): number | null {
  for (const o of c.orders) {
    if (o.kind !== "reposition" || t.idleRounds + ahead < o.afterIdleRounds) continue;
    let target: number | null;
    if (o.to === "nearestStarterHub") {
      const starters = starterTargets(w);
      if (starters.includes(t.hub) || starters.length === 0) continue;
      target = starters.reduce((best, s) => (hubMiles(w, t.hub, s) < hubMiles(w, t.hub, best) ? s : best));
    } else if ("openLoadsWithinMi" in o.to) target = m.best(o.to.openLoadsWithinMi);
    else {
      const id = o.to.hubId;
      target = w.net.hubs.findIndex((h) => h.id === id);
    }
    if (target === null || target < 0 || target === t.hub || !hubOpen(w, target) || m.fails(target) !== null) continue;
    return target;
  }
  return null;
}

/**
 * Page batch P19, item 3: why the first reposition order whose idle rounds are up at the next round (the round counts one
 * more idle round first, `ahead`) names no hub that passes the run test, read as board.ts orderMiss reads it (the engine
 * does not export it): at a starter hub already ("atStarter", the open starters with freight.openMap on); its named hub is
 * where the truck stands ("atHub"), names none ("noHub") or is not open yet ("closed"); for the open-loads order, no hub
 * within its miles ("nothing") or the nearest of them (hub miles, the lowest index on a tie) and the test it failed; else
 * its hub and the test it failed (truckSits.ts payingMoves.fails).
 */
export function orderMissAt(w: World, c: Company, t: Truck, m: PayingMoves, ahead = 1): { why: NoRunWhy; hub?: number; withinMi?: number } {
  const o = c.orders.find((x) => x.kind === "reposition" && t.idleRounds + ahead >= x.afterIdleRounds);
  if (!o || o.kind !== "reposition") return { why: "nothing" };
  const failed = (hub: number): { why: NoRunWhy; hub: number } => ({ why: hub === t.hub ? "atHub" : (m.fails(hub) ?? "loads"), hub });
  if (o.to === "nearestStarterHub") {
    const starters = starterTargets(w);
    if (starters.includes(t.hub) || starters.length === 0) return { why: "atStarter" };
    return failed(starters.reduce((best, s) => (hubMiles(w, t.hub, s) < hubMiles(w, t.hub, best) ? s : best)));
  }
  if ("openLoadsWithinMi" in o.to) {
    const withinMi = o.to.openLoadsWithinMi;
    let near = -1;
    for (let j = 0; j < w.net.hubs.length; j++) {
      if (j === t.hub || hubMiles(w, t.hub, j) > withinMi) continue;
      if (near < 0 || hubMiles(w, t.hub, j) < hubMiles(w, t.hub, near)) near = j;
    }
    return near < 0 ? { why: "nothing", withinMi } : { ...failed(near), withinMi };
  }
  const hubId = o.to.hubId;
  const target = w.net.hubs.findIndex((h) => h.id === hubId);
  if (target < 0) return { why: "noHub" };
  return target !== t.hub && !hubOpen(w, target) ? { why: "closed", hub: target } : failed(target);
}
