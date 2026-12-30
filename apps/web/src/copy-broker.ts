import { withGrammar } from "./format.js";

/**
 * The broker's desk (ui/panels/Brokerage.tsx): Book as a desk of tickets, the covered run, Carriers as a call list and the
 * one-sheet start. Every figure is the engine's or the board's own (brokerdesk.ts); these are the words around them.
 * The Money tab's figure names stay BROKERAGE's (the guide reads them).
 */
export const DESK = withGrammar({
  // The desk's hero.
  today: "Margin today",
  todayCount: (covered: number, lost: number) => (lost ? `${covered} covered today · ${lost} lost` : `${covered} covered today`),
  week: (fd: string) => `${fd} in 7 days`,
  month: (fd: string) => `${fd} this month, as delivered`,
  covered: "Covered",
  open: "Open",
  offered: "To decide",
  toCarriers: "Owed carriers",
  fromShippers: "Due from shippers",
  bondRoom: "Bond room",
  cash: "Cash",
  // The loads on the desk now (the carrier's card for the brokerage, and the company switch).
  deskNow: (decide: number, board: number, moving: number) => (decide + board + moving ? `${decide} to decide, ${board} on the board, ${moving} moving` : "No loads on the desk"),
  // From the carrier's More: the brokerage's week, its loads now, and the way to the desk.
  frontWeek: "Margin, 7 days",
  frontCovered: "Covered",
  frontGo: "Open the desk",
  // The one warning, with its button.
  warnBond: (room: string) => `Your bond is almost full, with ${room} FD of room left. Once that's gone, new loads pass you by.`,
  warnBondGo: "Post more bond",
  warnCash: (due: string, by: string, have: string) => `You owe carriers ${due} FD by ${by}. Your cash plus what shippers pay you by then comes to ${have} FD. If you're short, your bond pays the rest.`,
  warnCashGo: "Money",
  warnOffer: (lane: string, ask: string, post: string) => `${lane}: no truck is free near the pickup, and trucks ask ${ask}/mi while you'd pay ${post}. If you post it, you could lose it.`,
  warnOfferGo: "Decline it",
  warnClosing: (lane: string, closes: string, fee: string) => `${lane}: no carrier yet, and pickup closes ${closes}. If you lose it, it costs you ${fee} FD.`,
  warnClosingGo: "See it",
  // Tickets.
  offerHead: "To decide",
  boardHead: "On the board",
  ifCovered: "if covered at this pay",
  ofShipper: (fd: string) => `Shipper pays ${fd} FD`,
  ask: (rate: string) => `Trucks ask ~${rate}`,
  yours: (rate: string) => `You pay ${rate}`,
  ship: (rate: string) => `Shipper ${rate}`,
  // The lane's floor on a tender (brokerdesk.ts deskFloor; brokerage.playerCarrierFloor): the figure beside the rate, and
  // the line under the rail where the post would pay under it. `refused`: a post by hand there is refused
  // (brokerage.refusePostUnderFloor). `clears`: the widest whole-percent margin that clears it, null for none at all.
  floor: (rate: string) => `Lane's floor ${rate}`,
  railFloor: "the red one the lane's floor",
  underFloor: (floor: string, clears: string | null, refused: boolean) =>
    `At this margin it pays less than the lane's floor of ${floor}/mi, so ${refused ? "you can't post it yet" : "no other player's carrier can take it"}. ${clears === null ? "It clears the floor only with no margin at all." : `A margin of ${clears} or less clears the floor.`}`,
  underFloorWhole: (floor: string, refused: boolean, declinable: boolean) => {
    const head = `Even with no margin, it pays less than the lane's floor of ${floor}/mi`;
    if (declinable) return refused ? `${head}, so you can't post it. If you decline it, it goes on the board as the shipper's own load.` : `${head}, so no other player's carrier can take it. You're better off declining it.`;
    return refused ? `${head}. Your carrier passed it to you, so you can't decline it. It posts when the hold ends.` : `${head}, so no other player's carrier can take it. Your carrier passed it to you, so you can't decline it.`;
  },
  near: (n: number) => (n === 0 ? "No truck free near the pickup" : `${n} trucks free near the pickup`),
  decideIn: (h: string) => `Decide in ${h}`,
  lostIn: (h: string) => `Lost in ${h}`,
  under: "This is less than trucks are asking, and the pay won't go up after you post it. You could lose the load.",
  // Why nobody takes a load: vetting no carrier passes yet (brokerdesk.ts vetShutsAll), a hot load's window (a team's).
  vetShut: (tier: string) => `No carrier here passes ${tier} vetting yet, because every authority is too new. This load waits until one does. To let anyone haul the loads you post next, pick Open under Carriers.`,
  hotTeam: "This one's hot. Only a team can deliver it on time and stay legal, so a solo driver can't take it.",
  vetShutTier: "No carrier here passes this yet, because every authority is too new. Loads vetted this way will wait. Open lets anyone haul.",
  // A posted load's pay stays as posted (engine windows.ts urgencyStep); lost at its pickup's close, it costs `fd` (board.ts giveUp).
  stays: (fd: string) => `The pay won't go up. If no truck takes it in time, it costs you ${fd} FD.`,
  postAt: (pct: string) => `Post at ${pct}`,
  marginLabel: (pct: string) => `Margin ${pct}`,
  details: "Fees and terms",
  fallOff: (fd: string) => `Lost loads cost ${fd} FD`,
  noneInReach: (carrier: string) => `${carrier} has no free truck near these pickups, so Tender is off for now.`,
  someInReach: (carrier: string, n: number) => `${carrier} can reach ${n === 1 ? "one of these pickups" : `${n} of these pickups`}, so Tender shows only there.`,
  noneOnBoard: "Nothing on the board.",
  // The covered run.
  runHead: "Covered",
  runToday: (n: number, fd: string) => `${n} today · ${fd} FD`,
  runEmpty: "Loads show up here once they're covered, each with its margin.",
  chipLost: (when: string) => `lost ${when}`,
  movingFold: (n: number) => `Moving · ${n}`,
  paidFold: (n: number, fd: string) => `Waiting for pay · ${n} · ${fd} FD`,
  dueRow: (fd: string, date: string) => `${fd} FD · due ${date}`,
  coverFold: (n: number) => `Hubs sending you nothing · ${n}`,
  // Carriers.
  callHead: "Who hauls for you",
  callEmpty: "No carrier has hauled for you yet.",
  callFirst: "Call first",
  loadsForYou: (n: number) => `${n} for you`,
  onTimeLast: (pct: string) => `${pct} on time`,
  callSub: "The loads they've hauled for you, and how often they were on time last month.",
  callMore: (n: number) => `${n} more`,
  noRecord: "no month on record",
  termsFold: "Your terms",
  termsLine: (pct: string, n: number) => `${pct} · up to ${n} loads`,
  owedByFold: (n: number, fd: string) => `${n} invoices to pay · ${fd} FD`,
  vettingFold: (tier: string) => `Who can haul · ${tier}`,
  // Starting one.
  startLead: "Post freight for other carriers and keep the difference.",
  takes: "Takes",
  takesLine: (bond: string, licence: string) => `${bond} FD bond, held · ${licence} FD license`,
  earns: "Earns",
  earnsLine: (perLoad: string, pct: string) => `about ${perLoad} FD on a load that finds a truck, at ${pct}, after the board's fee`,
  earnsNone: (pct: string, fee: string) => `your ${pct} of each load, less the board's ${fee}`,
  moving: "Moving money",
  movingLine: (pct: string, fd: string) => `${pct} each way · ${fd} FD on this`,
  risk: "Risk",
  riskLine: (pct: string) => `If no truck takes a load, it costs you ${pct} of its pay. You pay your carriers even when a shipper doesn't pay you.`,
  amountField: (carrier: string) => `From ${carrier}`,
  after: (carrier: string, cFd: string, broker: string, bFd: string) => `${carrier} keeps ${cFd} · ${broker} starts with ${bFd}, including the bond`,
  fine: "Name, terms and fine print",
  confirmItem: (name: string) => name,
  confirmDoes: (name: string, hub: string) => `Opens ${name} at ${hub}. It's a separate company, one tap away from your carrier.`,
  confirmRisk: "The bond is held for as long as you broker. If you quit, you get it back after the exit queue.",
});
