/** The bid: the load sheet's rail, its buttons, the round's clock, the bids out and the round's result. */
export const BIDRAIL = {
  railLabel: "Your rate a mile",
  mark: { be: "break-even", clears: "clears", book: "Book now" } as Record<"be" | "clears" | "book", string>,
  ringLabel: (hour: string, left: string) => `The round clears at ${hour}, in ${left}.`,
  /** The big figure's line: what it is, at what rate. */
  figAt: (rate: string) => `FD profit at ${rate}/mi`,
  /** The rate under the handle against the last week's loads out of this market: how many of ten it would have won. */
  odds: (won: number, n: number, market: string) => {
    const tenths = Math.round((10 * won) / n);
    return tenths === 0 ? `At this rate you'd have won hardly any load out of ${market} this week.` : tenths === 10 ? `At this rate you'd have won nearly every load out of ${market} this week.` : `At this rate you'd have won about ${tenths} in 10 loads out of ${market} this week.`;
  },
  /** A bid under a Book now that pays: what booking gives over it. */
  bookPaysMore: (fd: string) => `Book now pays ${fd} FD more, and takes it now.`,
  oddsFew: "Too few loads here yet to say how often this rate wins.",
  /** The main button and the other choice beside it. */
  bid: (rate: string, profit: string) => `Bid ${rate} · ${profit}`,
  bidCash: (rate: string, profit: string, cash: string) => `Bid ${rate} · ${profit}, cash ${cash}`,
  change: (rate: string, profit: string) => `Change to ${rate} · ${profit}`,
  book: (profit: string) => `Book now · ${profit}`,
  bookSmall: (rate: string) => `Book now ${rate}`,
  bidSmall: (rate: string) => `Bid ${rate}`,
  /** The pickup closes at or before the round: a bid would never clear. */
  shutsFirst: (at: string) => `Its pickup closes at ${at}, before the round clears: only Book now can take it.`,
  /** The board's head: a truck's chip, the place and the count. */
  truckChip: (n: number) => `Truck ${n}`,
  freeNow: "free now",
  freeAt: (at: string) => `free ${at}`,
  status: { idle: "idle", toPickup: "to pickup", loading: "loading", loaded: "loaded", unloading: "unloading", repositioning: "running empty", repair: "in the shop", parked: "parked", listed: "for sale", retired: "retired" } as Record<string, string>,
  from: (hub: string) => `From ${hub}`,
  count: (n: number) => (n === 1 ? "1 load" : `${n.toLocaleString("en-US")} loads`),
  /** The bids out strip on Loads. */
  outTitle: (n: number) => (n === 1 ? "Bid out" : `${n} bids out`),
  outClears: (hour: string, left: string) => `clears ${hour} · in ${left}`,
  outRow: (rate: string, truck: number) => `${rate}/mi · Truck ${truck}`,
  takeBack: "Take back",
  /** The round's result. */
  wonVsBook: (fd: string, more: boolean) => (more ? `${fd} FD more than Book now was.` : `${fd} FD less than Book now was.`),
  wonAtBook: "The same as Book now was.",
  went: (winning: string) => `It went for ${winning}/mi.`,
  yours: (rate: number, winning: number, be: number) => `Your bid ${rate.toFixed(2)}${rate > winning + 0.005 ? `, ${(rate - winning).toFixed(2)} over that` : ""} · your break-even ${be.toFixed(2)}`,
  /** A load on the board this truck can't take (the reason is a line of its own). */
  cantTake: "Can't take it",
  nextBest: (lane: string, profit: string) => `Next best · ${lane} · ${profit}`,
  more: (n: number) => (n === 1 ? "1 more result" : `${n} more results`),
  skip: "Next result",
};
