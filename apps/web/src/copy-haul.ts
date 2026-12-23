/**
 * Page batch P90: the words for headhauls and backhauls (standingOrders.ts loadHaul), the floor the dispatcher prices on
 * (dispatcher.limits.cashFloor: dispatcherFloorBasis, loadCash) and the backhaul rule (dispatcher.backhaul: the floor order's
 * cheapOut flag, the mark a load the rule takes carries). Figures come in as arguments, worked out by the engine's getters
 * (haulwords.ts); nothing here computes one.
 */
export const HAUL = {
  /** The mark beside a load's Reload line and on its board row (loadHaul "neither" draws none). */
  word: { backhaul: "Backhaul", headhaul: "Headhaul" } as const,

  // --- The floor the dispatcher prices on (dispatcher.limits.cashFloor; haulwords.ts basisLine) ---------------------------
  /** `truck`: "Truck 3" where the company runs more than one, else null. */
  basisWaiting: (truck: string | null, after: string, had: string) =>
    `${truck ?? "Your truck"} prices on its full break-even for now. After ${after} with no load it takes any load that adds cash; it has had none for ${had}.`,
  basisSat: (truck: string | null, had: string) =>
    `${truck ?? "Your truck"} has had no load for ${had}, so it now takes any load that adds cash: fuel, tolls and wear covered, your own pay left out.`,
  basisHired: (truck: string | null) => `${truck ?? "Your truck"} stays on its full break-even: a hired driver's pay has to be covered on every load.`,
  basisPayLeaves: (truck: string | null) => `${truck ?? "Your truck"} stays on its full break-even: your pay as its driver leaves the company, so every load must cover it.`,
  basisNoDriver: (truck: string | null) => `${truck ?? "Your truck"} has no driver, so it stays on its full break-even.`,
  /** A load the dispatcher takes on the cash basis: how far under the card's break-even, and what it adds to cash. */
  cashTake: (under: string, adds: string) => `That's ${under}/mi under its full break-even, and it still adds ${adds} FD to cash: fuel, tolls and wear paid.`,

  // --- The backhaul rule (dispatcher.backhaul) -------------------------------------------------------------------------
  /** The floor order's tick, with the rule on: what it does, in place of the 12% line (limitsCheapOutLoss). */
  cheapOutRule:
    "When nothing in reach pays this truck's floor, the dispatcher takes a load toward a town where it will wait less. It asks the most that load will pay, and never takes one that costs more than driving there empty.",
  /** The sitting truck's offer to tick it, and its toast, with the rule on (in place of satCheapOut and satCheapOutDone). */
  satCheapOut: "Allow Cheap way out · a load toward a town where this truck waits less",
  satCheapOutDone: "Cheap way out on: when nothing pays the floor, your dispatcher takes a load toward a busier town",
  /**
   * A load the rule takes, from its mark (BackhaulMark). `saved`: the days of waiting saved in words (daysSaid). Where it
   * still adds cash: how far under the card's break-even, what it adds, the waiting it saves, the empty run it beats.
   */
  takeAdds: (under: string, adds: string, saved: string, run: string) =>
    `A cheap way out: ${under}/mi under break-even, yet it adds ${adds} FD to cash, saves ${saved} of waiting and beats a ${run} FD empty run there.`,
  /** Where it takes cash: what it takes, against the empty run, and the waiting saved. */
  takeCosts: (takes: string, run: string, saved: string) => `A cheap way out: it takes ${takes} FD from cash, against ${run} FD to drive there empty, and saves ${saved} of waiting.`,
  /** The dispatcher's log, after the entry's own words. */
  didAdds: (under: string, adds: string, saved: string, run: string) => ` A cheap way out: ${under}/mi under break-even, adding ${adds} FD to cash and saving ${saved} of waiting against a ${run} FD empty run.`,
  didCosts: (takes: string, run: string, saved: string) => ` A cheap way out: it took ${takes} FD from cash, against ${run} FD to drive there empty, and saved ${saved} of waiting.`,
  /** Days of waiting as people say them, from whole and half days. */
  days: (whole: number, half: boolean) =>
    whole === 0 ? "about half a day" : whole === 1 ? (half ? "about a day and a half" : "about a day") : half ? `about ${whole} and a half days` : `about ${whole} days`,
} as const;
