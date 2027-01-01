import type { EconomyConfig } from "@lanes/config";
import type { Company } from "@lanes/engine";

/**
 * Three rules around brokered freight as the page's words read them from the config: who passes standard vetting
 * (fraud.vetting.standard.orCleanLoads, engine fraud.ts), what a broker pays for a load it loses (brokerRisk.fallOffShare,
 * with brokerage.fallOffByCity on it) and which loads are tendered to a person's brokerage (brokerage.tenderReach; engine
 * tenderCover.ts). Each helper gives the words from before its rule while the rule is off. A load's own charge in FD is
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
