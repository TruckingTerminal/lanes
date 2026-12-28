/**
 * Your call (yourcall.ts, ui/YourCall.tsx): one decision a round window on the Truck tab, what the dispatcher will do beside
 * one other road and its button. Lanes are placeWithState's, profits profitSigned's, money fdFull's and times whenAt's;
 * nothing here promises money.
 */
const days = (n: number): string => `${n} ${n === 1 ? "day" : "days"}`;

export const CALL = {
  title: "Your call",
  before: (at: string) => `before ${at}`,
  truck: (n: number) => `Truck ${n}`,
  /** Where the truck is free: now, or at a time before the round. */
  freeIn: (truck: string, place: string) => `${truck} is free in ${place}.`,
  freeInAt: (truck: string, place: string, at: string) => `${truck} is free in ${place} at ${at}.`,
  /** The run home's context: the seated driver's days out. */
  outDays: (who: string | null, n: number) => (who === null ? `You've been out ${days(n)}.` : `${who} has been out ${days(n)}.`),
  dispatcher: "Your dispatcher",
  you: "Or you",
  or: "or",
  ifWins: "if it wins",
  aDay: "a day",
  /** The dispatcher's road: the look books a load before the round. */
  dBook: (lane: string, at: string, rate: string) => `Books ${lane} at ${at}, Book now ${rate}/mi.`,
  /** The dispatcher's road: its best bid at the round. */
  dBid: (rate: string, lane: string, at: string) => `Bids ${rate}/mi on ${lane} at ${at}.`,
  /** The dispatcher's road: nothing placed. */
  dWait: (at: string) => `Books nothing, because no load within its limits pays. It checks again at ${at}.`,
  /** Where the dispatcher's load leaves the truck: the destination's loads a truck last round (board.ts marketHeat). */
  dEnd: (place: string, heat: string) => `Ends in ${place}: ${heat} loads per truck there last round.`,
  /** A tired driver with nothing ordered: the dispatcher keeps the truck working. `who` null: the owner drives. */
  keepsBids: (who: string | null, at: string) => `Keeps ${who ?? "you"} working: bids at ${at} as usual.`,
  keeps: (who: string | null) => `Keeps ${who ?? "you"} working.`,
  homeBidIf: "if a bid toward home wins",
  /** What fatigue does, from cfg.fatigue: the pace lost and the crash odds at the driver's fatigue. */
  tired: (slowerPct: number, crash: string) => `Tired drivers are slower and crash more: about ${slowerPct}% slower now, with ${crash} times the crash odds.`,
  /** The run home now (rolling.ts emptyRun) and the days off after it. */
  sendHome: (who: string | null, mi: string, home: string, n: number) => `Send ${who ?? "yourself"} home now: ${mi} mi empty, home ${home}, then ${days(n)} off.`,
  /** What the truck costs a day while it is home (logic.tsx truckDayCostFd), until the days off end. */
  homeIdle: (until: string, perDay: string) => `The truck hauls nothing until ${until}, and costs about ${perDay} FD a day.`,
  /** Your road: Book now on a card's load. */
  yBook: (lane: string, rate: string) => `Book ${lane} now, at ${rate}/mi.`,
  yYours: (takes: string) => `It's yours right away. Takes ${takes}.`,
  /** Your road beside the dispatcher's bid: the same load at Book now. */
  ySame: (rate: string) => `Take the same load now, at its Book now of ${rate}/mi.`,
  ySameYours: (less: string) => `It's yours now, but you make ${less} FD less than if the bid wins.`,
  /** Your road while the dispatcher places nothing: a bid by hand. */
  yBid: (lane: string, rate: string) => `Bid on ${lane} yourself, from ${rate}/mi.`,
  yBidHold: (truck: string) => `While your bid is in, your dispatcher won't book anything else for ${truck}.`,
  bookIt: "Book it",
  openBid: "Open the bid",
  sendHomeButton: "Send home",
  leave: "Leave it to the dispatcher",
  why: "Why this one",
  /** The slip folded to its one line. */
  foldBooked: (lane: string, profit: string) => `Your call: booked ${lane}, ${profit}.`,
  foldBid: (rate: string, lane: string, at: string) => `Your call: bid ${rate}/mi on ${lane}; the ${at} round decides.`,
  foldHome: (who: string | null) => (who === null ? "Your call: you're going home." : `Your call: ${who} is going home.`),
  foldLeft: "Left to your dispatcher.",
  foldDispatcher: (lane: string, at: string | null) => (at ? `Your dispatcher booked ${lane} at ${at}.` : `Your dispatcher booked ${lane}.`),
  foldTaken: (lane: string) => `${lane} went to another carrier.`,
  stampHome: "HOME",
  /** The test clock's pause at a day in six seconds or faster. */
  pausedToast: (truck: string, place: string, at: string) => `Paused for your call: ${truck} in ${place}, before ${at}.`,
  /** The Truck tab's dot while a call stands on it. */
  dot: "your call",
};
