import { withGrammar } from "./format.js";

/**
 * Julia's words for the used lot's falling prices and the truck limit before a company files its authority (lotview.ts,
 * ui/panels/Showroom.tsx). Every figure comes in from the engine or the config; none is typed here.
 */
export const LOT = withGrammar({
  // --- The lot's floor of listings (Showroom.tsx LotBar) ---------------------------------------------------------------
  sortLabel: "Sort the lot",
  sortPrice: "Price",
  sortDrop: "Next drop",
  nerve: "A falling price is a game of nerve. The ask is today's price. It drops every week until it hits the floor, the lowest price the seller will take. Wait and it gets cheaper. Wait too long and another carrier drives it away.",

  // --- One listing (Showroom.tsx LotCard) ------------------------------------------------------------------------------
  kind: {
    feeClosure: "Taken back for unpaid fees",
    fireSale: "Fire sale",
    repossession: "Taken back by the lender",
    owner: "An owner's own listing",
  },
  kindWhy: {
    feeClosure: "Its company closed because it didn't pay its fees, so the lot is selling its trucks.",
    fireSale: "A company closing down is selling in a hurry.",
    repossession: "Its owner stopped paying the loan, so the lender is selling it.",
    owner: "Another carrier listed it and set its own floor.",
  },
  askNow: "Ask now",
  askNote: "today's price",
  nextDrop: "Next drop",
  floor: "Floor",
  floorNote: "the lowest it goes",
  atFloor: "At its floor",
  holds: "Holds",
  holdsNote: "stays at its floor until it sells",
  /** The game days to a change at a day's end, with the real time in a live world: "tonight", "in 3 days (about 18h 05m)". */
  left: (days: number, real: string | null) => `${days <= 0 ? "tonight" : days === 1 ? "tomorrow night" : `in ${days} days`}${real ? ` (about ${real})` : ""}`,
  /** The next drop's day and the time to it. */
  dropOn: (date: string, left: string) => `${date} · ${left}`,
  leaves: "Leaves",
  /** A listing that won't drop again: it goes at that day's end. */
  leavesWhen: (left: string) => `${left}, if nobody buys it`,
  /** Where the price started: the ask it was listed at, and how far it has come down since. */
  listedAt: (start: string, down: string) => `Listed at ${start} FD, down ${down} FD since.`,
  firstTaker: "First taker wins: the moment someone buys it, it's gone. No holds and no haggling.",
  ladder: (ask: string, floor: string) => `From ${ask} FD now down to ${floor} FD at the floor`,

  // --- The truck limit before authority is filed -----------------------------------------------------------------------
  /** Why a control that adds a truck is shut: the limit, the trucks run now, and what lifts it. */
  limitShut: (limit: number, running: number) => `You can run up to ${limit} trucks until you file your authority, and you have ${running}. Filing lifts the limit. You do it on the Fees page.`,
  fileDoor: "File your authority",

  // --- The feed: trucks taken back for unpaid fees reaching the lot (lotview.ts noteLot) -------------------------------
  feedOne: (name: string, ask: string, floor: string) => `A ${name} taken back for unpaid fees is on the used lot at ${ask} FD. Its price drops every week until it hits ${floor} FD. First taker wins.`,
  feedMany: (n: number, from: string) => `${n} trucks taken back for unpaid fees reached the used lot today, from ${from} FD. Prices drop every week. First taker wins.`,
});
