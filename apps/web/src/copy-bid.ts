/** The bid: the load sheet's rail, its buttons, the round's clock, the bids out and the round's result. */
export const BIDRAIL = {
  railLabel: "Your rate per mile",
  mark: { be: "break-even", clears: "clears", book: "Book now" } as Record<"be" | "clears" | "book", string>,
  ringLabel: (hour: string, left: string) => `The round clears at ${hour}, in ${left}.`,
  /** The big figure's line: what it is, at what rate. */
  figAt: (rate: string) => `FD profit at ${rate}/mi`,
  /**
   * The rate under the handle against the last week's loads out of this market (bidrail.ts oddsBook): how many of ten it
   * would have won, and which loads were counted: the market's best-, middle- or lowest-paying third, or all of it.
   */
  odds: (won: number, n: number, market: string, third: 0 | 1 | 2 | null = null) => {
    const tenths = Math.round((10 * won) / n);
    const of = third === null ? null : `of the ${["lowest", "middle", "best"][third]}-paying loads out of ${market}`;
    return tenths === 0 ? `At this rate you'd have won hardly any ${of ?? `load out of ${market}`} this week.` : tenths === 10 ? `At this rate you'd have won nearly every ${of ? `one ${of}` : `load out of ${market}`} this week.` : `At this rate you'd have won about ${tenths} in 10 ${of ?? `loads out of ${market}`} this week.`;
  },
  /**
   * The trade, under the load sheet's two buttons and in Help's "Win a load", in the same words: Book now is the rate on
   * the load, taken now; a bid asks more and waits for the round, which takes the lowest ask first (packages/engine
   * board.ts runBoardRound, scoreBid: price, then the record and the empty miles, which the gamble line names).
   */
  tradeBook: (rate: string | null) => (rate ? `Book now locks in ${rate}.` : "Book now locks in the load's rate."),
  tradeBid: (when: string) => `Bid for more and you wait until ${when}. Higher bids win less often.`,
  /** Where Book now is already the most a bid may ask. */
  tradeTop: (rate: string, when: string) => `Book now locks in ${rate}. A bid can't ask for more, and it waits until ${when}.`,
  /** A bid under a Book now that pays: what booking gives over it. */
  bookPaysMore: (fd: string) => `Book now pays ${fd} FD more, and you get the load now.`,
  oddsFew: "Not enough loads here yet to say how often this rate wins.",
  /** The main button and the other choice beside it. */
  bid: (rate: string, profit: string) => `Bid ${rate} · ${profit}`,
  bidCash: (rate: string, profit: string, cash: string) => `Bid ${rate} · ${profit}, cash ${cash}`,
  change: (rate: string, profit: string) => `Change to ${rate} · ${profit}`,
  book: (profit: string) => `Book now · ${profit}`,
  bookSmall: (rate: string) => `Book now ${rate}`,
  bidSmall: (rate: string) => `Bid ${rate}`,
  /** The pickup closes at or before the round: a bid would never clear. */
  shutsFirst: (at: string, book = true) => `Pickup closes at ${at}, before the round clears. ${book ? "Only Book now can get this load." : "No bid can win this load."}`,
  /** The round clears before the pickup closes, but the truck can't make it from there (windowsui.ts bidMiss). `spare`: how long before the close. */
  roundLate: (round: string, truck: number, place: string, at: string, need: string, spare: string | null) =>
    `A bid can't win this load. Bids clear ${round}. After that, the earliest Truck ${truck} can be at ${place} is ${at}, but it has to be there by ${need}${spare ? `, ${spare} before the pickup closes` : ""}.`,
  roundLateDelivery: (round: string, truck: number, place: string, at: string, need: string, spare: string | null) =>
    `A bid can't win this load. Bids clear ${round}. After that, the earliest Truck ${truck} can get to ${place} is ${at}, but it has to be there by ${need}${spare ? `, ${spare} before the delivery deadline` : ""}.`,
  roundMisses: (round: string, truck: number) => `A bid can't win this load. Bids clear ${round}, and by then it's too late for Truck ${truck} to make it.`,
  onlyBook: "Only Book now can get it.",
  /** A Book now or bid row that closed because the dispatcher booked the truck meanwhile (sitsui.ts bookedUnderLine). */
  bookedUnder: (booked: string, round: string | null, lane: string, bid: boolean) =>
    `Your dispatcher booked ${booked}${round ? ` at the ${round} round` : ""} while this was open. ${bid ? `Your bid on ${lane} was not placed.` : `${lane} was not booked.`}`,
  noteOk: "OK",
  /** A bid row that closed because the round cleared first. */
  roundUnder: (round: string, lane: string) => `The ${round} round cleared while this was open, so your bid on ${lane} was not placed. Bid again for the next round.`,
  /** The board's best mark, with its profit a day (limitsui.ts boardPicks). */
  bestPick: (perDay: string) => `Most profit per day: ${perDay}`,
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
  wonVsBook: (fd: string, more: boolean) => (more ? `You make ${fd} FD more than at Book now.` : `You make ${fd} FD less than at Book now.`),
  wonAtBook: "The same as at Book now.",
  went: (winning: string) => `It went for ${winning}/mi.`,
  yours: (rate: number, winning: number, be: number) => `Your bid ${rate.toFixed(2)}${rate > winning + 0.005 ? `, ${(rate - winning).toFixed(2)} over that` : ""} · your break-even ${be.toFixed(2)}`,
  /** A load on the board this truck can't take (the reason is a line of its own). */
  cantTake: "Can't take it",
  nextBest: (lane: string, profit: string) => `Next best · ${lane} · ${profit}`,
  more: (n: number) => (n === 1 ? "1 more result" : `${n} more results`),
  skip: "Next result",
};
