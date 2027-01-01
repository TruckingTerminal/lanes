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
  /** `reach`: the desk counts the trucks due there too (brokerdesk.ts trucksNear), and none is. */
  warnOffer: (lane: string, ask: string, post: string, reach = false) => `${lane}: ${reach ? "no truck is near the pickup and none is due there" : "no truck is free near the pickup"}, and trucks ask ${ask}/mi while you'd pay ${post}. If you post it, you could lose it.`,
  warnOfferGo: "Decline it",
  warnClosing: (lane: string, closes: string, fee: string, moves = false) => `${lane}: no carrier yet, and pickup closes ${closes}. If you lose it, it costs you ${moves ? "about " : ""}${fee} FD.`,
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
  /**
   * With tenderReach on: the trucks this load's vetting accepts that are free near the pickup, and those that come free
   * there later (brokerdesk.ts trucksNear). `hauling`: the due ones with a load to deliver first. The rule sets no time.
   */
  nearDue: (free: number, due: number, hauling: number) =>
    free > 0
      ? `${free} trucks free near the pickup${due > 0 ? `, ${due} more due there` : ""}`
      : due > 0
        ? `No truck free there yet. ${due === 1 ? "1 is" : `${due} are`} due${hauling === due ? (due === 1 ? " after it delivers" : " after they deliver") : " there"}.`
        : "No truck near the pickup, and none due.",
  decideIn: (h: string) => `Decide in ${h}`,
  lostIn: (h: string) => `Lost in ${h}`,
  // This one and `stays`: a load whose pay doesn't move (brokerdesk.ts deskWalk null). underWalk and staysWalk: one that walks.
  under: "This is less than trucks are asking, and the pay won't go up after you post it. You could lose the load.",
  // Why nobody takes a load: vetting no carrier passes yet (brokerdesk.ts vetShutsAll), a hot load's window (a team's).
  // `noOffers`: shippers offer a load only where a truck the vetting lets take it is near (tenderReach).
  vetShut: (tier: string) => `No carrier here passes ${tier} vetting yet. This load waits until one does. To let anyone haul the loads you post next, pick Open under Carriers.`,
  hotTeam: "This one's hot. Only a team can deliver it on time and stay legal, so a solo driver can't take it.",
  vetShutTier: (tier: string, noOffers = false) => `No carrier here passes ${tier} vetting yet. ${noOffers ? "Until one does, shippers won't offer you any loads." : "Loads vetted this way will wait."} Open lets anyone haul.`,
  /** Under the vetting choices with tenderReach on: what the choice does to the loads offered (brokerrules.ts). */
  vetOffers: (miles: number) => `Shippers only offer you a load when a truck with the right trailer is within ${miles} miles of the pickup, or will be once it delivers. Your vetting has to let that truck's carrier haul for you, so tighter vetting can mean fewer offers.`,
  // A posted load's pay stays as posted (engine windows.ts urgencyStep); lost at its pickup's close, it costs `fd` (board.ts giveUp).
  // `moves`: the charge follows how much of the pickup city's freight gets hauled (brokerage.fallOffByCity), so it is today's.
  stays: (fd: string, moves = false) => `The pay won't go up. If no truck takes it in time, it costs you ${moves ? "about " : ""}${fd} FD.`,
  /**
   * With brokerage.tenderWalk on, for a tender whose pay moves as its pickup nears (brokerdesk.ts deskWalk): `top`, where
   * Book now gets to; `raises`, the shipper raises its pay at this margin; `climbs`, Book now has room to go up; `said`, the
   * line about the shipper's raise stands on the ticket already.
   */
  underWalk: (top: string, raises: boolean, climbs: boolean, said = false) =>
    raises
      ? `This is less than trucks are asking right now. ${said ? `With that raise, Book now can go up to ${top}/mi` : `Book now can go up to ${top}/mi as pickup gets close, because the shipper raises its pay too`}. You could still lose the load.`
      : climbs
        ? `This is less than trucks are asking. Book now goes up as pickup gets close, but it only gets to ${top}/mi${said ? "" : ", and the shipper won't raise its pay"}. You could lose the load.`
        : `This is less than trucks are asking. Book now starts at ${top}/mi, the most you'd pay, so it can't go up${said ? "" : ", and the shipper won't raise its pay"}. You could lose the load.`,
  /** The same for a load on the board. `again`: the shipper has raised its pay already. `climbs`: Book now has room to go up. */
  staysWalk: (top: string, raises: boolean, again: boolean, climbs: boolean, fd: string, moves = false) => {
    const lost = `If no truck takes it in time, it costs you ${moves ? "about " : ""}${fd} FD.`;
    if (raises) return `As pickup gets close, Book now can go up to ${top}/mi, and the shipper raises its pay${again ? " again" : " too"}. ${lost}`;
    const pay = again ? "the shipper won't raise its pay again" : "the shipper won't raise its pay on this load";
    return climbs ? `As pickup gets close, Book now goes up to ${top}/mi, but ${pay}. ${lost}` : `Book now is as high as it goes, and ${pay}. ${lost}`;
  },
  /** Under a tender's rail, whether the margin chosen gets the shipper's raise (brokerdesk.ts raiseLine): `line`, the least pay that does; `widest`, the widest margin that does. */
  raisePasses: (pct: string, line: string, widest: string | null) =>
    `At ${pct}, the shipper will raise its pay as pickup gets close. It does that if you'll pay trucks ${line}/mi or more, ${widest === null ? "and any margin you can pick here does" : `so keep your margin at ${widest} or less`}.`,
  raiseFails: (pct: string, line: string, widest: string) => `At ${pct}, the shipper won't raise its pay as pickup gets close. At ${widest} or less it will, because then you'll pay trucks ${line}/mi or more.`,
  /** No margin the desk would offer gets it (brokerdesk.ts LEAST_FOR_RAISE): `widest`, the one that does, or null for none at all. */
  raiseWont: (line: string, widest: string | null) =>
    widest === null
      ? `The shipper won't raise its pay on this load. It would want you to pay trucks at least ${line}/mi, and that's more than it pays you.`
      : `The shipper won't raise its pay on this load unless you cut your margin to ${widest}${widest === "0%" ? "" : " or less"} and pay trucks ${line}/mi or more.`,
  raiseNever: "The shipper won't raise its pay on this load, whatever margin you pick.",
  /** In a tender's fold, where the standing order would post it at a margin that doesn't get the raise. */
  raiseIfNot: "At that margin, the shipper won't raise its pay.",
  /** Under the margin of the standing terms. */
  raiseTerms: "If your margin is too wide, the shipper won't raise its pay when a load has trouble finding a truck. Each offer on your Book shows how wide you can go.",
  // A posted load that walks: Book now and the most it pays trucks in the key, and the shipper's raise so far.
  bookNowAt: (rate: string) => `Book now ${rate}`,
  /** The first figure of a tender's key, with brokerage.tenderWalk on: the ceiling a post at this margin sets, which Book now starts under. */
  upTo: (rate: string) => `You pay up to ${rate}`,
  atMost: (rate: string) => `At most ${rate}`,
  raised: (from: string, to: string) => `The shipper raised its pay from ${from}/mi to ${to}/mi.`,
  /** On the sheet that tenders a raised load to the owner's carrier (brokerdesk.ts shipperPays). */
  ownNoRaise: (carrier: string, top: string) => `If ${carrier} hauls it, the shipper pays you what it first offered, without the raise. The most you can pay ${carrier} is ${top}/mi.`,
  /** Under it: what a tender refused or lapsed costs on a raised load (engine contracts.ts rejectTender). `first` a mile. */
  ownLapse: (carrier: string, first: string) => `If ${carrier} turns it down or doesn't answer in time, you lose the shipper's raise so far, and its pay goes back to ${first}/mi.`,
  /** The same on the load's own sheet, for the owner's carrier (brokerdesk.ts ownRaiseLine). */
  ownRaised: (brokerage: string, top: string) => `${brokerage} posted this load, and the shipper has raised its pay since then. That raise is for other companies' trucks. If you haul it yourself, you get ${top}/mi at most.`,
  /** A bid over that most: the engine's own refusal (actions.ts place_bid) as a sentence. */
  ownAtMost: (top: string) => `Your own brokerage's load pays you at most ${top}/mi.`,
  /** There, where that most is under the lane's floor its brokerage has to pay its owner's carrier (board.ts ownCantTake). */
  ownCant: (top: string, floor: string) => `Your own brokerage can pay you at most ${top}/mi on this load, because the shipper's raise is for other companies' trucks. That's under the lane's floor of ${floor}/mi, so you can't book it or bid on it.`,
  /** The same in a sentence, where the board says why a load can't be taken. */
  ownBlocked: "This load can't pay you the lane's floor, so you can't take it.",
  postAt: (pct: string) => `Post at ${pct}`,
  marginLabel: (pct: string) => `Margin ${pct}`,
  details: "Fees and terms",
  fallOff: (fd: string, moves = false) => (moves ? `If no truck takes it, it costs you about ${fd} FD` : `Lost loads cost ${fd} FD`),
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
  riskLine: (share: string) => `If no truck takes a load, it costs you ${share} of its pay. You pay your carriers even when a shipper doesn't pay you.`,
  amountField: (carrier: string) => `From ${carrier}`,
  after: (carrier: string, cFd: string, broker: string, bFd: string) => `${carrier} keeps ${cFd} · ${broker} starts with ${bFd}, including the bond`,
  fine: "Name, terms and fine print",
  confirmItem: (name: string) => name,
  confirmDoes: (name: string, hub: string) => `Opens ${name} at ${hub}. It's a separate company, one tap away from your carrier.`,
  confirmRisk: "The bond is held for as long as you broker. If you quit, you get it back after the exit queue.",
});
