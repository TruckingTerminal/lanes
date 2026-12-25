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
  warnBond: (room: string) => `Bond almost full: ${room} FD of room. New loads pass you by when it's gone.`,
  warnBondGo: "Post more bond",
  warnCash: (due: string, by: string, have: string) => `${due} FD of carrier pay falls due by ${by}; cash and shipper pay by then make ${have} FD. Short, your bond pays the rest.`,
  warnCashGo: "Money",
  warnOffer: (lane: string, ask: string, post: string) => `${lane}: no truck free near the pickup, and trucks ask ${ask}/mi against your ${post}. Posted, it may be lost.`,
  warnOfferGo: "Decline it",
  warnClosing: (lane: string, closes: string, fee: string) => `${lane}: no carrier yet, pickup closes ${closes}. Lost, it costs ${fee} FD.`,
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
    `At this margin it pays under the lane's floor of ${floor}/mi, so ${refused ? "it can't be posted yet" : "no other player's carrier may take it"}. ${clears === null ? "Only no margin at all clears it." : `A margin of ${clears} or less clears it.`}`,
  underFloorWhole: (floor: string, refused: boolean, declinable: boolean) => {
    const head = `Even at no margin it's under the lane's floor of ${floor}/mi`;
    if (declinable) return refused ? `${head}, so it can't be posted. Decline it, and it goes on as the shipper's own.` : `${head}, so no other player's carrier may take it. Better to decline it.`;
    return refused ? `${head}. Your carrier passed it, so it can't be declined: it posts when the hold ends.` : `${head}: no other player's carrier may take it, and a passed load can't be declined.`;
  },
  near: (n: number) => (n === 0 ? "No truck free near the pickup" : `${n} trucks free near the pickup`),
  decideIn: (h: string) => `Decide in ${h}`,
  lostIn: (h: string) => `Lost in ${h}`,
  under: "Under what trucks ask: it waits, and each round's raise comes out of your margin.",
  // Why nobody takes a load: vetting no carrier passes yet (brokerdesk.ts vetShutsAll), a hot load's window (a team's).
  vetShut: (tier: string) => `No carrier here passes ${tier} vetting yet: every authority is too new, so this load waits for one. Open, under Carriers, lets anyone haul the loads you post next.`,
  hotTeam: "Hot: only a team can make its window legally, so a solo driver can't take it.",
  vetShutTier: "No carrier here passes this yet: every authority is too new, so loads vetted this way wait. Open lets anyone haul.",
  walks: (hh: string) => `Unfilled, it rises 10% at ${hh}, up to what the shipper pays.`,
  postAt: (pct: string) => `Post at ${pct}`,
  marginLabel: (pct: string) => `Margin ${pct}`,
  details: "Fees and terms",
  fallOff: (fd: string) => `Lost loads cost ${fd} FD`,
  noneInReach: (carrier: string) => `${carrier} has no free truck near these pickups, so Tender is off for now.`,
  someInReach: (carrier: string, n: number) => `${carrier} can reach ${n === 1 ? "one of these pickups" : `${n} of these pickups`}: Tender shows only there.`,
  noneOnBoard: "Nothing on the board.",
  // The covered run.
  runHead: "Covered",
  runToday: (n: number, fd: string) => `${n} today · ${fd} FD`,
  runEmpty: "Covered loads land here, each with its margin.",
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
  callSub: "Loads they hauled for you, and on time last month.",
  callMore: (n: number) => `${n} more`,
  noRecord: "no month on record",
  termsFold: "Your terms",
  termsLine: (pct: string, n: number) => `${pct} · up to ${n} loads`,
  owedByFold: (n: number, fd: string) => `${n} invoices to pay · ${fd} FD`,
  vettingFold: (tier: string) => `Who may haul · ${tier}`,
  // Starting one.
  startLead: "Post freight for other carriers and keep the difference.",
  takes: "Takes",
  takesLine: (bond: string, licence: string) => `${bond} FD bond, held · ${licence} FD licence`,
  earns: "Earns",
  earnsLine: (perLoad: string, pct: string) => `about ${perLoad} FD on a load that finds a truck, at ${pct}, after the board's fee`,
  earnsNone: (pct: string, fee: string) => `your ${pct} of each load, less the board's ${fee}`,
  moving: "Moving money",
  movingLine: (pct: string, fd: string) => `${pct} each way · ${fd} FD on this`,
  risk: "Risk",
  riskLine: (pct: string) => `A load no truck takes costs ${pct} of its pay. Carriers are paid even when a shipper isn't.`,
  amountField: (carrier: string) => `From ${carrier}`,
  after: (carrier: string, cFd: string, broker: string, bFd: string) => `${carrier} keeps ${cFd} · ${broker} starts with ${bFd}, the bond inside it`,
  fine: "Name, terms and fine print",
  confirmItem: (name: string) => name,
  confirmDoes: (name: string, hub: string) => `Opens ${name} at ${hub}, a company of its own, one tap from your carrier.`,
  confirmRisk: "The bond is held while you broker; leave and it comes back after the exit queue.",
});
