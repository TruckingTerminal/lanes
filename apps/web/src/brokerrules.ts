import type { EconomyConfig } from "@lanes/config";
import type { Company } from "@lanes/engine";

/**
 * Four rules around brokered freight as the page's words read them from the config: who passes standard vetting
 * (fraud.vetting.standard.orCleanLoads, engine fraud.ts), what a broker pays for a load it loses (brokerRisk.fallOffShare,
 * with brokerage.fallOffByCity on it), which loads are tendered to a person's brokerage (brokerage.tenderReach; engine
 * tenderCover.ts) and how the pay of one it posted moves as its pickup nears (brokerage.tenderWalk; engine windows.ts). Each helper gives the words from before its rule while the rule is off. A load's own charge in FD is
 * the engine's (brokerdesk.ts fallOffOf); nothing here works one out.
 */

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const countWord = (n: number): string => WORDS[n] ?? String(n);
const pct = (x: number): string => `${Math.round(x * 1000) / 10}%`;

// --- Standard vetting -----------------------------------------------------------------------------

/** The loads that pass a carrier at standard vetting under the days; 0 with the rule off. */
export const cleanLoads = (cfg: EconomyConfig): number => Math.max(0, cfg.fraud.vetting.standard.orCleanLoads ?? 0);

/**
 * Where a new carrier stands with standard vetting while it is short of the days: loads to deliver (`have` of `need`), or
 * only the days once it has released or missed a load (Company.failed). Null with the rule off.
 */
export type NewCarrier = { need: number; have: number; missed: false } | { need: number; have: number; missed: true };
export function newCarrier(cfg: EconomyConfig, c: Company): NewCarrier | null {
  const need = cleanLoads(cfg);
  return need > 0 ? { need, have: Math.floor(c.delivered), missed: (c.failed ?? 0) > 0 } : null;
}

/** Whether a carrier under standard vetting's days has passed it on its loads (fraud.ts newCarrierBlock). */
export function passedOnLoads(cfg: EconomyConfig, c: Company): boolean {
  const need = cleanLoads(cfg);
  return need > 0 && c.delivered >= need && !((c.failed ?? 0) > 0);
}

/**
 * After standard vetting's days: the loads that pass a carrier too. Empty with the rule off. "Released or missed" is all
 * that counts against it (Company.failed, windows.ts markFailed): a load given back before pickup, a breakdown's release
 * too, and one whose truck wasn't at the pickup when it closed.
 */
export const orLoads = (cfg: EconomyConfig, who: "it" | "you" | "unless" = "it"): string => {
  const need = cleanLoads(cfg);
  if (!need) return "";
  const loads = `${countWord(need)} loads`;
  if (who === "unless") return ` unless you've delivered ${loads} and haven't released or missed one`; // after "has to be"
  return who === "you" ? `, or you've delivered ${loads} and haven't released or missed one` : `, or it has delivered ${loads} and hasn't released or missed one`;
};

/** The engine's reason a carrier fails standard vetting (vettingBlock), said to its owner. */
export const ownReason = (reason: string): string => reason.replace("and a load it booked and didn't haul on its record", "and a load on your record that you released or missed");

// --- What a lost load costs ------------------------------------------------------------------------

export const fallOffVaries = (cfg: EconomyConfig): boolean => cfg.brokerage.fallOffByCity?.enabled === true;

/** The charge as a share of what the shipper would have paid: "7%", or "up to 7%". */
export const fallOffSaid = (cfg: EconomyConfig): string => `${fallOffVaries(cfg) ? "up to " : ""}${pct(cfg.brokerRisk.fallOffShare)}`;

/** After a sentence with fallOffSaid: how the charge is set. Empty where every lost load costs the same share. */
export const fallOffHow = (cfg: EconomyConfig): string => {
  if (!fallOffVaries(cfg)) return "";
  const full = cfg.brokerRisk.fallOffShare;
  return ` It's the full ${pct(full)} in a city where carriers haul everything the shippers post. Where they hauled only half of the shippers' own loads over the past ${cfg.windows.coverDays} days, it's about ${pct(full / 2)}, and it's never less than ${pct(cfg.brokerage.fallOffByCity!.floorShare)}. If a carrier booked the load and didn't show up, it's the full ${pct(full)}.`;
};

// --- Which loads are tendered ----------------------------------------------------------------------

export const tenderReach = (cfg: EconomyConfig): { miles: number; loadsPerTruck: number } | null => (cfg.brokerage.tenderReach?.enabled === true ? cfg.brokerage.tenderReach : null);

/** The rule in one sentence, for a page that says how much freight brokers are offered. Empty with it off. */
export const reachSaid = (cfg: EconomyConfig): string => {
  const k = tenderReach(cfg);
  return k ? ` Shippers offer a load to a player's brokerage only when a truck with the right trailer is within ${k.miles} miles of the pickup, or will be once it delivers.` : "";
};

// --- How a posted load's pay moves ----------------------------------------------------------------

/** brokerage.tenderWalk as the page reads it. `raises`: the shipper may raise what it pays the brokerage at all. */
export interface TenderWalk {
  raises: boolean;
  /** What a round adds to the shipper's pay, and to the ceiling with it (board.rolloverCeilingStep). */
  step: number;
  /** The last rounds before a pickup closes, in which a load walks, and the days they span (windows.urgencyRounds). */
  rounds: number;
  days: number;
  /** The limit on the shipper's pay, as a multiple of what its own load would pay by then; null for none. */
  overOwn: number | null;
  /** The part of what the shipper's own load would pay that the brokerage's ceiling has to be for a raise; 0 for no test. */
  minPassOn: number;
}

/** The rule and its numbers, or null with it off. */
export function tenderWalk(cfg: EconomyConfig): TenderWalk | null {
  const k = cfg.brokerage.tenderWalk;
  if (k?.enabled !== true || !cfg.windows?.enabled) return null;
  const { overOwn = 1, minPassOn = 0 } = k;
  const step = cfg.board.rolloverCeilingStep;
  const rounds = cfg.windows.urgencyRounds;
  return { raises: (overOwn === null || overOwn > 0) && step > 0, step, rounds, days: rounds / cfg.time.boardRoundHours.length, overOwn, minPassOn: Math.max(0, minPassOn) };
}

/** The desk goes down to a margin that gets the shipper's raise only where that leaves at least this much: under it, the board's fee takes most of the margin. */
export const LEAST_FOR_RAISE = 0.05;

/** A load's figures a mile as it walks: what the shipper pays, the brokerage's ceiling and Book now. */
export interface WalkPay {
  ship: number;
  ceiling: number;
  bookNow: number;
}

/** What the shipper's own load would pay a mile after `steps` rounds of the walk, from what it would open at (windows.ts ownCeiling). */
export function ownPayAfter(k: TenderWalk, own: number, steps: number): number {
  let pay = own;
  for (let i = 0; i < steps; i++) pay *= 1 + k.step;
  return pay;
}

/**
 * The figures after each of the next `n` rounds, the way the engine's walk works them out (windows.ts walkTender): `done`
 * rounds walked already, Book now having opened at `open`, `own` what the shipper's own load would have opened at.
 */
export function walkFrom(k: TenderWalk, from: WalkPay, own: number, open = from.bookNow, done = 0, n = k.rounds - done): WalkPay[] {
  const out: WalkPay[] = [];
  let { ship, ceiling, bookNow } = from;
  for (let step = done + 1; step <= Math.min(k.rounds, done + n); step++) {
    const passes = !(k.minPassOn > 0) || ceiling >= k.minPassOn * ownPayAfter(k, own, step - 1) * (1 - 1e-9);
    const most = k.overOwn === null ? Infinity : k.overOwn * ownPayAfter(k, own, step);
    const part = Math.min(1 + k.step, most / ship);
    if (passes && part > 1) {
      ship *= part;
      ceiling *= part;
    }
    bookNow = Math.min(ceiling, Math.max(bookNow, open + (ceiling - open) * Math.min(1, step / k.rounds))); // it never falls
    out.push({ ship, ceiling, bookNow });
  }
  return out;
}

/** "the last 2 days before its pickup closes": when a load walks. */
const lastDays = (k: TenderWalk): string => (k.days === 1 ? "the last day" : `the last ${Math.round(k.days * 10) / 10} days`);

/** How far the shipper's raises go, after "a round". Empty for no limit. */
const upTo = (k: TenderWalk): string =>
  k.overOwn === null ? "" : k.overOwn === 1 ? ", but never past what it would be paying by then for a load it posted itself" : `, but never past ${pct(k.overOwn)} of what it would be paying by then for a load it posted itself`;

/** What a brokerage has to pay for the shipper to raise its pay. Empty with no test. */
export const passOnSaid = (cfg: EconomyConfig): string => {
  const k = tenderWalk(cfg);
  return k?.raises && k.minPassOn > 0 ? ` The shipper only does that when the brokerage is willing to pay trucks at least ${pct(k.minPassOn)} of what the shipper would pay them on a load it posted itself.` : "";
};

/** The rule in a few sentences, for a page that says how a brokerage's loads are priced. Empty with it off. */
export const walkSaid = (cfg: EconomyConfig): string => {
  const k = tenderWalk(cfg);
  if (!k) return "";
  const climb = ` If a load a shipper gave to a player's brokerage is still open in ${lastDays(k)} before its pickup closes, its Book now goes up each round, toward the most the brokerage will pay.`;
  return k.raises ? `${climb} The shipper can also raise what it pays the brokerage, by ${pct(k.step)} a round${upTo(k)}. The brokerage's ceiling goes up by the same share, so it keeps its margin.${passOnSaid(cfg)}` : `${climb} What the shipper pays the brokerage doesn't change.`;
};

/** Which loads that players posted keep their price, as a clause for parentheses on a page that says how prices go up. */
export const playerPrice = (cfg: EconomyConfig): string => {
  const k = tenderWalk(cfg);
  if (!k) return "a load posted by a player keeps its price";
  return `on a load a shipper gave to a player's brokerage, the ceiling ${k.raises ? "goes up only if the shipper raises its pay" : "stays where it is"}, and any other load a player posted keeps its price`;
};
