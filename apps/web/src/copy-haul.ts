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
    `${truck ?? "Your truck"} prices loads on its full break-even for now. After ${after} without a load, it will take any load that adds cash. So far it's gone ${had}.`,
  basisSat: (truck: string | null, had: string) =>
    `${truck ?? "Your truck"} has gone ${had} without a load, so now it takes any load that adds cash. The load has to cover fuel, tolls and wear, but not your own pay.`,
  basisHired: (truck: string | null) => `${truck ?? "Your truck"} sticks to its full break-even, because every load has to cover a hired driver's pay.`,
  basisPayLeaves: (truck: string | null) => `${truck ?? "Your truck"} sticks to its full break-even. Your pay as its driver leaves the company, so every load has to cover it.`,
  basisNoDriver: (truck: string | null) => `${truck ?? "Your truck"} has no driver, so it sticks to its full break-even.`,
  /**
   * A load the dispatcher takes on the cash basis: how far under the card's break-even, and what it adds to cash. Page batch
   * P91: `held`, the clause on what of the load's pay is held toward the owner's own truck (heldFig, heldPart), or "".
   */
  cashTake: (under: string, adds: string, held = "") => `That's ${under}/mi under its full break-even, but it still adds ${adds} FD to cash${held} after fuel, tolls and wear.`,
  /**
   * Page batch P91: where a load's cash figure is said and the lease holds part of its pay toward the owner's own truck: the
   * held figure and what that leaves for the account; `heldPart` where the page has no figure for it (a log entry).
   */
  heldFig: (held: string, left: string) => ` (${held} of its pay is held toward your own truck and is still yours, which leaves ${left} FD for your account)`,
  heldPart: " (part of its pay is held toward your own truck and is still yours)",
  /**
   * Page batch P91: what took a truck's floor for a load under the card's break-even, beside the floor: the cash basis
   * (dispatcher.limits.cashFloor) or the backhaul rule's least (dispatcher.backhaul); the cheap way out's own words are
   * PENDING.floorUnderBreakEven.
   */
  underCash: "under break-even, because it now takes any load that adds cash",
  underRule: "under break-even with Cheap way out on, to reach a town where it won't wait as long",
  /** Page batch P91: the Next look's line where the truck's floor is on the cash basis: the floor, and the figure as cash. */
  lookCashFloor: (floor: string) => `${floor} floor on cash costs`,
  lookCashAdds: (adds: string, held: string) => `it adds about ${adds} FD to cash${held}`,
  /** Page batch P91: the Next look's line for a load the backhaul rule books: the truck's own floor it is under. */
  lookRuleUnder: (floor: string | null) => (floor ? `under your ${floor} floor` : "less than your floor asks for"),
  /** Page batch P91: the desk's bid floor line with the rule on and the cheap way out ticked: its one exception. */
  bidFloorRule: "The one exception is your cheap way out: a load that pays under your floor but heads toward a town where the truck won't wait as long.",

  // --- The backhaul rule (dispatcher.backhaul) -------------------------------------------------------------------------
  /** The floor order's tick, with the rule on: what it does, in place of the 12% line (limitsCheapOutLoss). */
  cheapOutRule:
    "When nothing in reach pays this truck's floor, the dispatcher takes a load toward a town where the truck won't wait as long. It asks for the most that load will pay, and it never takes one that costs more than driving there empty.",
  /** The sitting truck's offer to tick it, and its toast, with the rule on (in place of satCheapOut and satCheapOutDone). */
  satCheapOut: "Allow Cheap way out · a load toward a town where this truck won't wait as long",
  satCheapOutDone: "Cheap way out is on. When nothing pays the floor, your dispatcher takes a load toward a busier town",
  /**
   * A load the rule takes, from its mark (BackhaulMark). `saved`: the days of waiting saved in words (daysSaid). Where it
   * still adds cash: where the rate stands against the card's break-even (`where`: beUnder, beAt, beOver), what it adds,
   * the waiting it saves, the empty run it beats. `held`: heldFig or heldPart, or "". `yet`: the rate is under break-even.
   */
  takeAdds: (where: string, adds: string, saved: string, run: string, held = "", yet = true) =>
    `A cheap way out: ${where}, ${yet ? "but" : "and"} it adds ${adds} FD to cash${held}, saves ${saved} of waiting and beats spending ${run} FD to drive there empty.`,
  /** Where it takes cash: what it takes, against the empty run, and the waiting saved. */
  takeCosts: (takes: string, run: string, saved: string, held = "") => `A cheap way out: it takes ${takes} FD from cash${held}, compared with ${run} FD to drive there empty, and it saves ${saved} of waiting.`,
  /** The dispatcher's log, after the entry's own words. */
  didAdds: (where: string, adds: string, saved: string, run: string, held = "") => ` A cheap way out: ${where}, adding ${adds} FD to cash${held} and saving ${saved} of waiting. Driving there empty would have cost ${run} FD.`,
  didCosts: (takes: string, run: string, saved: string, held = "") => ` A cheap way out: it took ${takes} FD from cash${held}, compared with ${run} FD to drive there empty, and it saved ${saved} of waiting.`,
  /**
   * Page batch P91: where a load's rate stands against the card's break-even, in the rule's line: under it by a figure; at it
   * (a figure that rounds to 0.00); over it (`did`, the log's tense), with "but not your floor" where the rate shows under the
   * truck's own floor for the load (`underFloor`).
   */
  beUnder: (under: string) => `${under}/mi under break-even`,
  beAt: "at break-even",
  beOver: (did: boolean, underFloor = true) => `it ${did ? "cleared" : "clears"} break-even${underFloor ? " but not your floor" : ""}`,
  /** Page batch P91: the log's booking the rule made: the owner's floor for the load it was under (the mark's), or no figure. */
  didBookRule: (when: string, truck: number, lane: string, rate: string, net: string, floor: string | null) =>
    `${when} · Truck ${truck} booked ${lane} at its Book now, ${rate}/mi: profit about ${net} FD, ${floor ? `under your floor of ${floor}` : "under what your floor asked for it"}`,
  /** Page batch P91: a lost bid the rule priced at its least (the entry's atFloor), in place of "Your bid was your floor". */
  didAtLeast: ". Your bid was the least your cheap way out will take for that load.",
  /** Days of waiting as people say them, from whole and half days. */
  days: (whole: number, half: boolean) =>
    whole === 0 ? "about half a day" : whole === 1 ? (half ? "about a day and a half" : "about a day") : half ? `about ${whole} and a half days` : `about ${whole} days`,
} as const;
