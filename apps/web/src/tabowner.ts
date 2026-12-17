import type { Tab } from "./tabs.js";

/**
 * The screens that are one company's alone, for a player with a carrier and a brokerage (specs/brokerage-ux.md section 1):
 * opening one brings its company into view (state.ts setTab), so it never reads the other's books. The rest are either each
 * company's own (Money, Company, Finance) or shared (Intel, the Economy, Julia, Help).
 */
export const TAB_OWNER: Partial<Record<Tab, "carrier" | "brokerage">> = {
  fleet: "carrier",
  loads: "carrier",
  ranks: "carrier",
  standing: "carrier",
  staff: "carrier",
  market: "carrier",
  rates: "carrier",
  business: "carrier",
  book: "brokerage",
  carriers: "brokerage",
};
