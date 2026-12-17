import { reachCapMi, type StandingOrder, type World } from "@lanes/engine";
import { DEFAULT_ORDERS, DISPATCHER_ORDERS, PLAYER_DISPATCHER_ORDERS } from "./game.js";

/**
 * The dispatcher panel's form (Dispatcher.tsx) as data, so what it shows and what Save writes are one round trip (QA's 8b
 * replay, fail 2: the contracts box read "any contracts order", so Save with nothing changed turned contract offers on).
 * `formOf` is what the panel shows for the saved orders; `ordersFrom` is what Save writes from the form. Saving the form as
 * shown writes the orders it was shown from.
 */
export interface DispatcherForm {
  /** Miles empty to a pickup, the bid's and the further orders'. */
  dh: number;
  /** The bid's markup, in whole percent. */
  pct: number;
  /** The floor over break-even, in whole percent. */
  floor: number;
  repo: boolean;
  repoRounds: number;
  /**
   * The reposition order's hub miles (to.openLoadsWithinMi). Written from the form only with the empty-run rule on
   * (dispatcher.limits.repositionPays; ordersFrom's `run`); otherwise the order is written at 400 as before.
   */
  repoMi?: number;
  bn: boolean;
  bnPct: number;
  /** Contracts: take local shippers' offers (the box), and when a tender may lapse (the select). */
  ct: boolean;
  ctSpot: string;
  homeAfter: number;
  /**
   * dispatcher.limits (the page batch C1): the region order's radius in hub miles (null: anywhere; undefined: no region
   * order, so the config's default) and the floor's cheap way out. Saved only with the switch on (ordersFrom's `limits`).
   */
  region: number | null | undefined;
  cheapOut: boolean;
}

/** The most empty miles the form writes, as before; and with the limits on, as far as a sat card's way out may raise them. */
export const DH_CAP = 150;
export const DH_CAP_LIMITS = 1_000;
/**
 * Page batch P5, S9: with the limits on, the form's cap on the empty miles is the engine's (dispatcher.limits.reach.capMi,
 * which reads any figure as at most it), and DH_CAP_LIMITS where the key is null.
 */
export const dhCapLimits = (w: World): number => reachCapMi(w) ?? DH_CAP_LIMITS;
/** The reposition order's hub miles before the empty-run rule (and the order's default). */
export const REPO_MI = 400;

type Of<K extends StandingOrder["kind"]> = Extract<StandingOrder, { kind: K }>;
const find = <K extends StandingOrder["kind"]>(orders: readonly StandingOrder[], k: K) => orders.find((o): o is Of<K> => o.kind === k);
const def = <K extends StandingOrder["kind"]>(k: K) => find([...PLAYER_DISPATCHER_ORDERS, ...DEFAULT_ORDERS], k);

/** The form as the panel shows it for these orders. */
/**
 * `bnShare`: the Book-now field's figure with no order to book (a share): 20% over break-even as before; page batch P20, item 1,
 * 0 with Book now first (limitsui.ts bookFirstShown), where the order's margin is over the owner's floor and the first rules
 * book at the floor.
 */
export function formOf(orders: readonly StandingOrder[], emptyMi = 150, bnShare = 0.2): DispatcherForm {
  const bid = find(orders, "bid");
  const floor = find(orders, "floor");
  const repo = find(orders, "reposition");
  const bn = find(orders, "bookNow");
  const hm = find(orders, "homeTime");
  const ct = find(orders, "contracts");
  return {
    // Page batch P3, H4: with no bid order, the world's default empty miles (limitsui.ts defaultEmptyMi; 150 off).
    dh: bid?.maxDeadheadMi ?? emptyMi,
    pct: Math.round((bid?.price.pct ?? def("bid")?.price.pct ?? 0) * 100),
    floor: Math.round((floor?.breakEvenPlusPct ?? 0) * 100),
    repo: Boolean(repo),
    repoRounds: repo?.afterIdleRounds ?? 2,
    repoMi: repo && typeof repo.to === "object" && "openLoadsWithinMi" in repo.to ? repo.to.openLoadsWithinMi : REPO_MI,
    bn: Boolean(bn),
    bnPct: Math.round((bn?.breakEvenPlusPct ?? bnShare) * 100),
    // The box is the offers, not the order: a contracts order that takes tenders but no offers shows it unticked.
    ct: ct?.acceptOffers === true,
    ctSpot: ct ? (ct.spotAbovePct === null ? "always" : String(ct.spotAbovePct)) : "always",
    homeAfter: hm?.afterDays ?? def("homeTime")?.afterDays ?? 21,
    region: find(orders, "region")?.radiusMi,
    cheapOut: floor?.cheapOut === true,
  };
}

/**
 * What Save writes from the form; `prior` is the orders the panel was shown (their price mode, rest days, contracts).
 * `limits` (dispatcher.limits.enabled for the world): the floor carries the cheap way out, a region order is written when
 * the form holds one, and the empty miles go up to DH_CAP_LIMITS (a sat card's way out may raise them past 150); `run`
 * (with dispatcher.limits.repositionPays): the reposition order's hub miles are the form's. Off, the orders are exactly
 * as before.
 */
/**
 * Page batch P17, item 13(a): the most the floor's field takes, in whole percent over break-even: the engine's own bound on
 * the order (world.ts invalidOrders refuses a floor's breakEvenPlusPct outside 0 to 5). The field's max was 50, which the
 * browser's number field does not enforce on typing, so 60 was saved and used as typed.
 */
export const FLOOR_MAX_PCT = 500;
export function ordersFrom(f: DispatcherForm, bidding: boolean, prior: readonly StandingOrder[], limits = false, run = false, emptyMi = DH_CAP, capLimits = DH_CAP_LIMITS): StandingOrder[] {
  const bid = find(prior, "bid");
  const hm = find(prior, "homeTime");
  const ct = find(prior, "contracts");
  // An empty field: the default empty miles (page batch P3, H4: the world's, given with the limits on; else DH_CAP).
  // Page batch P5, S9: `capLimits`, the form's cap with the limits on (dhCapLimits).
  // Page batch P12, item 4: only an empty field (NaN, Dispatcher.tsx typedNum) is the default; a typed 0 is 0, which the engine
  // takes (world.ts invalidOrders: 0 to 2,000) as loads that start where the truck stands. `f.dh || default` saved 0 as 180.
  const dh = Math.max(0, Math.min(limits ? capLimits : DH_CAP, Number.isFinite(f.dh) ? f.dh : limits ? emptyMi : DH_CAP));
  // Page batch P12, item 4: the other figures the same way: an empty field is the figure an empty field gave before (0 for the
  // bid's and the floor's percent, 0 for Book now's, 21 days home), a typed 0 stays 0 where 0 is allowed (the floor at 0 is
  // break-even), and the days home, whose least is 1, hold a typed 0 at 1.
  const fin = (x: number, empty: number): number => (Number.isFinite(x) ? x : empty);
  const repoMi = run && Number.isFinite(f.repoMi) ? Math.max(0, Math.min(DH_CAP_LIMITS, Math.round(f.repoMi!))) : REPO_MI;
  const list: StandingOrder[] = [];
  if (bidding) {
    list.push({ kind: "bid", maxDeadheadMi: dh, price: { mode: bid?.price.mode ?? "clearsNear", pct: Math.max(0, fin(f.pct, 0)) / 100 } });
    // Page batch P17, item 13(a): the floor at most the engine's own bound (world.ts invalidOrders: 0 to 5, so 500%).
    const floorPct = Math.min(FLOOR_MAX_PCT, Math.max(0, fin(f.floor, 0)));
    list.push(limits ? { kind: "floor", breakEvenPlusPct: floorPct / 100, cheapOut: f.cheapOut === true } : { kind: "floor", breakEvenPlusPct: floorPct / 100 });
    if (f.repo) list.push({ kind: "reposition", afterIdleRounds: Math.max(1, fin(f.repoRounds, 1)), to: { openLoadsWithinMi: repoMi } });
    if (f.bn) list.push({ kind: "bookNow", breakEvenPlusPct: Math.min(5, Math.max(0, fin(f.bnPct, 0) / 100)), maxDeadheadMi: dh });
    const spotAbovePct = f.ctSpot === "always" ? null : Number(f.ctSpot);
    // Ticked: offers taken. Unticked, a contracts order already there keeps taking tenders, with no offers.
    if (f.ct) list.push({ kind: "contracts", acceptOffers: true, spotAbovePct, maxDeadheadMi: dh });
    else if (ct) list.push({ kind: "contracts", acceptOffers: false, spotAbovePct, maxDeadheadMi: dh });
  }
  list.push({ kind: "homeTime", afterDays: Math.min(365, Math.max(1, Math.round(fin(f.homeAfter, 21)))), restDays: hm?.restDays ?? def("homeTime")?.restDays ?? 5 });
  if (limits && f.region !== undefined) list.push({ kind: "region", radiusMi: f.region });
  return list;
}

/** True when two sets of orders read the same in the form. */
export const sameForm = (a: readonly StandingOrder[], b: readonly StandingOrder[]): boolean => {
  const fa = formOf(a);
  const fb = formOf(b);
  return (Object.keys(fa) as (keyof DispatcherForm)[]).every((k) => fa[k] === fb[k]);
};

/**
 * The orders the form is shown from: those last written from it (`sent`) until the saved ones read the same in the form,
 * then the saved ones. Live, an order takes effect at a later game minute, so right after a save the saved orders are
 * still the old ones.
 */
export const formOrders = (saved: readonly StandingOrder[], sent?: readonly StandingOrder[]): readonly StandingOrder[] =>
  sent && !sameForm(sent, saved) ? sent : saved;

/**
 * The rules a switch-off set aside, kept in this browser per world and company (onboard.ts worldScope), so a reload keeps
 * what was saved with the switch off (QA's players-a pass, 3b). Screen state only, like the onboarding record: never in the
 * world, the store or the orders. Another browser has none, and its form shows the defaults until the switch is on.
 */
export const ASIDE_KEY = "lanes.dispatcher.aside.v1";
/** How many worlds' and companies' set-aside rules this browser keeps; the oldest go first. */
export const ASIDE_KEEP = 24;
type Store = Pick<Storage, "getItem" | "setItem">;
const browserStore = (): Store | null => {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
};
const readAll = (store: Store | null): Record<string, unknown> => {
  try {
    const v = JSON.parse(store?.getItem(ASIDE_KEY) ?? "null") as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
const MODES = new Set(["ceilingPct", "breakEvenPlus", "clearsNear"]);

/**
 * Stored rules made whole again through the form (formOf, then ordersFrom), so whatever the record holds, the switch only
 * ever sends rules the form could have written; undefined when there is no list of bidding rules to read.
 */
export function cleanAside(raw: unknown, limits = false): StandingOrder[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw.filter((o): o is StandingOrder => !!o && typeof o === "object" && DISPATCHER_ORDERS.has((o as StandingOrder).kind));
  if (!list.some((o) => o.kind === "bid")) return undefined;
  const base = formOf(PLAYER_DISPATCHER_ORDERS);
  const read = formOf(list) as unknown as Record<string, unknown>;
  const form = { ...base };
  for (const k of Object.keys(base) as (keyof DispatcherForm)[]) {
    const v = read[k];
    if (typeof v === typeof base[k] && (typeof v !== "number" || Number.isFinite(v))) (form as Record<string, unknown>)[k] = v;
  }
  const bid = list.find((o): o is Of<"bid"> => o.kind === "bid");
  const mode = bid?.price && MODES.has(bid.price.mode) ? bid.price.mode : "clearsNear";
  const prior: StandingOrder[] = [{ kind: "bid", maxDeadheadMi: form.dh, price: { mode, pct: 0 } as Of<"bid">["price"] }];
  const ct = list.find((o): o is Of<"contracts"> => o.kind === "contracts");
  if (ct) prior.push({ kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: form.dh });
  // `limits` (the world's dispatcher.limits): the empty miles past 150, the cheap way out and the empty run's miles are kept as saved.
  return ordersFrom(form, true, prior, limits, limits).filter((o) => DISPATCHER_ORDERS.has(o.kind));
}

/** The rules set aside for this world and company in this browser, or undefined. */
export const readAside = (scope: string, store: Store | null = browserStore(), limits = false): StandingOrder[] | undefined => cleanAside(readAll(store)[scope], limits);

/** Keeps the rules set aside for this world and company in this browser (a private window keeps them for the sitting only). */
export function keepAside(scope: string, orders: readonly StandingOrder[], store: Store | null = browserStore()): void {
  if (!store) return;
  const all = readAll(store);
  delete all[scope];
  all[scope] = orders.filter((o) => DISPATCHER_ORDERS.has(o.kind));
  const keys = Object.keys(all);
  for (const k of keys.slice(0, Math.max(0, keys.length - ASIDE_KEEP))) delete all[k];
  try {
    store.setItem(ASIDE_KEY, JSON.stringify(all));
  } catch {
    /* storage full or refused: the rules last the sitting */
  }
}
