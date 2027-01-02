/**
 * LANES Pro, in Julia's words (pro/gate.ts, ui/pro/): the Pro page, its doors, the plate, and the row a screen shows a
 * company without Pro. Pro is more history, more breakdowns and more control, and never more skill: no line here says or
 * suggests that it wins loads or earns more. Beside a price, a lapse or a refusal she is plain and calm, with no aside. Each
 * line explains one thing in 140 characters at most. Every figure and date comes in as an argument, from the engine or the
 * config.
 */
import { poss } from "./copy.js";

/** The days the guess covers: four weeks, or fewer where the picture is shorter. */
const nextDays = (n: number): string => (n === 28 ? "the next four weeks" : n === 1 ? "the next day" : `the next ${n} days`);

/** One part of Pro: its name and one line on what it shows. `ready`: it is on a screen, so the Pro page lists it. */
export interface ProPart {
  id: string;
  name: string;
  what: string;
  ready: boolean;
}

/**
 * What is in Pro, in the order the Pro page lists it. The page shows only the parts marked ready; the round that puts a part
 * on its screen marks it here.
 */
export const PRO_PARTS: readonly ProPart[] = [
  {
    id: "history",
    name: "Your full history",
    what: "Your closed months (the last 24), up to 14 days of your dispatcher's notes, truck by truck, and your cash as far back as the record goes.",
    ready: true,
  },
  {
    id: "report",
    name: "My regular report",
    what: "A letter from me every four game days: how your money, loads and trucks did, and what's due next. You can open it from More.",
    ready: true,
  },
  {
    id: "markets",
    name: "Markets over time",
    what: "Each city's average rate and loads per truck over the last 7, 30 and 90 game days, next to today's. It's on Rates.",
    ready: true,
  },
  {
    id: "bids",
    name: "Your bids, round by round",
    what: "Your bids from the last 90 game days, what came of each one, and how often you win. It's at the bottom of Loads.",
    ready: true,
  },
  {
    id: "people",
    name: "Trucks and people",
    what: "Profit, empty miles, idle time and the cost of a mile for each truck and driver, and who booked your loads. It's at the bottom of Staff.",
    ready: true,
  },
  {
    id: "payers",
    name: "Who pays you, and how",
    what: "What each broker and shipper pays per mile, how long they take to pay, and how often they're late. It's at the bottom of Intel.",
    ready: true,
  },
  {
    id: "rivals",
    name: "Loads you lost, and to whom",
    what: "The loads another carrier won over your bids in the last 90 game days, lane by lane. It's on that carrier's page in Intel.",
    ready: true,
  },
  {
    id: "ahead",
    name: "Your money, further ahead",
    what: "Your books for the next 90 days, a guess at the next four weeks, and your next truck's payback and weekly cost. It's on Finance.",
    ready: true,
  },
  {
    id: "lot",
    name: "The used lot's history",
    what: "Trucks that left the used lot and their last price, plus a saved search that counts the trucks that match. It's on the Dealer.",
    ready: true,
  },
  { id: "export", name: "Your records as files", what: "Your loads, truck days, bids and cash, saved as files you can open in a spreadsheet.", ready: false },
  { id: "plate", name: "A Pro plate on Ranks", what: "A small plate next to your company's name. It doesn't change your place.", ready: false },
];

export const PRO = {
  name: "LANES Pro",
  /** The small plate: Pro paid for, on its included week, or switched on by hand in a test world. */
  plate: { paid: "Pro", trial: "Pro, trial", test: "Pro, test" } as const,
  /** Under the door's name on More. */
  doorLine: "More history and control",

  // --- What it is ----------------------------------------------------------------------------------------------------
  lead: "Pro gives you more history, more breakdowns and more control over how you follow your company.",
  fair: "It never changes how a load is won or what it pays. With Pro or without it, everyone plays by the same rules.",
  /** Only while the company has Pro. */
  aside: "Think of me with a much bigger filing cabinet.",

  // --- What is in it ---------------------------------------------------------------------------------------------------
  partsHead: "What's in Pro",

  // --- Where the company stands ----------------------------------------------------------------------------------------
  standHead: "Your Pro",
  /** `end`: "the start of Mon Mar 3"; `left`: "12 days 4 h". */
  trial: (end: string, left: string) => `Your first week of Pro is included. It runs until ${end}, which is ${left} from now.`,
  paid: (end: string, left: string) => `You have Pro, and this week is paid for. It runs until ${end}, which is ${left} from now.`,
  byHand: "You have Pro because it was switched on by hand in this test world. It stays on until you switch it off.",
  /** `again`: false for a company barred for good, which can't start it again. */
  lapsed: (end: string, again = true) => `Your Pro ended at ${end}.${again ? " You can start it again any week you like." : ""}`,
  offByHand: "You don't have Pro right now, because it was switched off by hand in this test world.",
  never: "This company hasn't had Pro yet.",
  /** Once it has ended, whatever the parts are: the record goes on without Pro (pro/recorder.ts), and each screen's row says what stays free there. */
  ended: `Everything under "What's in Pro" below is in Pro. Your company's record keeps being written in the meantime.`,
  free: "Seeing your bills, every price, the public numbers and your three rivals is always free, and so is my help.",
  freeRows: "Every screen keeps its free part, and the quiet row on it says what that is.",

  // --- What it costs, and paying for a week --------------------------------------------------------------------------
  costHead: "What it costs",
  costWeek: "One week",
  costFd: "In FD today",
  fd: (fd: string) => `${fd} FD`,
  week: (days: number) => `A week of Pro is the same week as your weekly fee: ${days} game days, or one real week in the live world.`,
  late: "You pay for the whole week even if you start it late. It doesn't renew by itself.",
  buysTo: (end: string) => `If you pay now, you have Pro until ${end}, when this fee week ends.`,
  pay: (fd: string) => `Pay ${fd} FD for this week`,
  payNoPrice: "Pay for this week",
  askVerb: "Pay for",
  askItem: "this week of Pro",
  askCost: (usd: string, fd: string) => `It costs ${usd}, which is ${fd} FD at today's price.`,
  /** With the brokerage in view: its carrier pays. */
  askCostCarrier: (usd: string, fd: string, name: string, left: string) => `It costs ${usd}, which is ${fd} FD at today's price. ${name} pays it and has ${left} FD left after.`,
  askDoes: (end: string) => `You'll have Pro until ${end}, when this fee week ends.`,
  askRisk: "You can't get the FD back, and a week you start late is a shorter one.",
  askGo: (fd: string) => `Pay ${fd} FD`,
  paidFor: (end: string) => `Paid. You have Pro until ${end}.`,
  /** The fee week turned while the question was open, so the day it named is no longer the day Pro would end. */
  weekTurned: "A new fee week has started since I asked, so nothing was paid. Take another look at the new end day.",
  /** FD's dollar price moved while the question was open, so the cost it named is no longer the cost. */
  priceMoved: "The cost in FD has changed since I asked, so nothing was paid. Take another look at it.",

  // --- Why a week can't be paid for now ------------------------------------------------------------------------------
  whyTrial: (end: string) => `You already have this week, and it's included. You can pay for the next one from ${end}.`,
  whyPaid: (end: string) => `You've already paid for this week. You can pay for the next one from ${end}.`,
  whyByHand: "Pro is already on by hand, so there's nothing to pay for.",
  whyDue: "Your weekly fee is due, and it comes first. Once you've paid it, you can pay for Pro.",
  whyClosed: "The company is closed over unpaid fees. Once you bring it back on the Fees page, you can pay for Pro.",
  whyWindUp: "The company is being liquidated. You can pay for Pro once it restarts.",
  whyBarred: "The company's authority is revoked for good, so it can't pay for Pro.",
  whyNoPrice: "FD has no dollar price right now, so this can't be paid. Try again a little later.",
  whyShort: (fd: string, have: string) => `A week of Pro takes ${fd} FD, and the company has ${have} FD in cash.`,

  // --- A test world's switch -----------------------------------------------------------------------------------------
  handHead: "Test world tool",
  hand: "This switch turns Pro on or off for free, so you can see the game both ways. Only test worlds have it.",
  handEnds: "Switching Pro off ends the week you have now. Switching it on won't bring it back, and a week you paid for isn't refunded.",
  handSwitch: "LANES Pro",
  handOn: "Pro is on. You switched it on by hand.",
  handOff: "Pro is off. You switched it off by hand.",

  // --- The row a screen shows a company without Pro (ui/pro/LockedRow.tsx) -------------------------------------------
  see: "See Pro",
  /** In place of the months before the last closed one (ui/MonthReport.tsx), on the carrier's Money and the brokerage's. */
  lockedMonths: "Older months live in Pro. Your last closed month always stays on this screen, for free.",
  /** Under the dispatcher's log (ui/pro/DidLog.tsx). */
  lockedDid: "Your dispatcher's older notes live in Pro. The latest ones always stay right here, for free.",
  /** Under the cash line (ui/pro/CashKept.tsx), where the record goes back further than it does. */
  lockedCash: (days: number) => `The last ${days} days are always free. Your whole cash history lives in Pro.`,

  /** At the foot of Rates (ui/pro/MarketsPro.tsx). */
  lockedMarkets: "Past rates and loads per truck live in Pro. What the board pays right now is always here on Rates, for free.",
  /** At the foot of the board and of its table (ui/pro/BidsPro.tsx). */
  lockedBids: "Your bid history lives in Pro. Seeing how your bids did at the last round is always free, on Loads and Truck.",

  /** At the foot of Staff (ui/pro/HaulsPro.tsx). */
  lockedPeople: "Figures by truck and by driver live in Pro. Your pay cards and each person's own page are always free.",
  /** At the foot of Intel (ui/pro/PayersPro.tsx). */
  lockedPayers: "The history of who pays you lives in Pro. What you're owed and when it's due is always free, on Money.",
  /** At the foot of another carrier's page in Intel (ui/pro/RivalPro.tsx). */
  lockedRivals: "The record of loads this carrier won over your bids lives in Pro. Who won at the last round is always free, on Loads and Truck.",

  // --- A record's reach, in every fold (ui/pro/Reach.tsx) --------------------------------------------------------------
  reachNone: "There are no past days on record yet. Today goes in at midnight.",
  /** `n`: the days on record, where that is less than the longest span. */
  reach: (day: string, n: number) => `The record starts on ${day}, so it holds ${n === 1 ? "1 day" : `${n} days`} so far.`,
  daysMissing: (n: number, day: string) => (n === 1 ? `${day} wasn't recorded, so it's left out here.` : `${n} days weren't recorded, so they're left out here.`),

  // --- Markets over time (ui/pro/MarketsPro.tsx) -----------------------------------------------------------------------
  marketsTitle: "Markets over time",
  city: "City",
  cityHead: (trailer: string, city: string) => `${trailer} loads out of ${city}`,
  colRate: "Book now",
  colRatio: "Loads per truck",
  today: "Today so far",
  /** With the loads today's rate rests on: few, early in a day. */
  todayLoads: (n: number) => `Today so far · ${n === 1 ? "1 load" : `${n} loads`}`,
  /** In place of today's rate before the day's first loads are posted. */
  noneYet: "None posted yet",
  lastDays: (n: number) => `Last ${n} days`,
  /** The record is shorter than the span: all it holds. */
  allDays: (n: number) => (n === 1 ? "The 1 day on record" : `All ${n} days on record`),
  nonePosted: "None posted",
  notRecorded: "Not recorded",
  way: { up: "Heating up", down: "Cooling off", flat: "Steady" },
  /** After the word. `last`, `before`: loads per truck; `n`: the days on record the earlier figure holds. */
  wayUp: (last: string, before: string, n: number) => `There were ${last} loads per truck over the last 7 days, up from ${before} over the ${n} recorded days before that.`,
  wayDown: (last: string, before: string, n: number) => `There were ${last} loads per truck over the last 7 days, down from ${before} over the ${n} recorded days before that.`,
  wayFlat: (last: string, before: string, n: number) => `There were ${last} loads per truck over the last 7 days, against ${before} over the ${n} recorded days before that.`,
  wayNone: "I need about two weeks on record before I can say which way a market has been going.",
  notForecast: "All of this has already happened. It can't tell you what comes next.",
  lanesHead: "The best-paying lanes on the board now",
  lanesNote: (least: number) => `The past rates are what loads went for. They count only the days when ${least} or more loads went on that lane.`,
  laneCol: "Lane",
  laneFew: "Too few loads went on this lane to show a past rate.",
  spanFew: "Too few",

  // --- Your bids (ui/pro/BidsPro.tsx) ----------------------------------------------------------------------------------
  bidsTitle: "Your bids",
  bidsNone: "None of your bids on record has been through a round yet. Once one has, you'll see here how it did.",
  bidsKept: "These are your bids from the last 90 game days. If a load was gone before its round, the bid never ran, so it isn't here.",
  roundWon: (won: number, n: number) => `Won ${won} of ${n}`,
  lane: (from: string, to: string) => `${from} → ${to}`,
  laneUnknown: "A lane that isn't on record",
  /** A carrier whose name isn't on record: inside a sentence, and at the head of one. */
  otherCarrier: "another carrier",
  otherCarrierHead: "Another carrier",
  /** A payer whose name isn't on record. */
  otherCompany: "A company whose name isn't on record",
  bidTruck: (no: string | number) => `Truck ${no}`,
  /** `who`: whose bid it was; `book`: the load's Book now, or null where it isn't on record. */
  bidAt: (who: "you" | "dispatcher", rate: string, book: string | null) => `${who === "you" ? "You" : "Your dispatcher"} bid ${rate}/mi${book === null ? "" : `, with Book now at ${book}/mi`}.`,
  bidWon: "Won.",
  /** Who won a bid that lost, at what, and what put them ahead. */
  lostRate: (who: string, rate: string) => `Lost to ${who}, who bid less: ${rate}/mi.`,
  lostSame: (who: string) => `Lost to ${who} at the same rate. The record doesn't say what decided it.`,
  lostRecord: (who: string, rate: string) => `Lost to ${who} at ${rate}/mi. Their record was stronger.`,
  lostNearer: (who: string, rate: string) => `Lost to ${who} at ${rate}/mi. They had a truck closer to the pickup.`,
  lostHome: (who: string, rate: string) => `Lost to ${who} at ${rate}/mi. The pickup was in their home market.`,
  lostNoWhy: (who: string, rate: string) => `Lost to ${who} at ${rate}/mi. The record doesn't say why.`,
  lostBusy: (who: string, rate: string) => `Your truck won another load that round. ${who} took this one at ${rate}/mi.`,
  lostMine: (rate: string) => `Another of your trucks won it at ${rate}/mi.`,
  nobodyBusy: "Your truck won another load that round. No carrier took this one.",
  nobody: "It didn't win, and no carrier took the load at that round.",
  older: "Show older",
  newer: "Show newer",
  winHead: "How often you win",
  spanDays: (n: number) => `${n} days`,
  winShare: (won: number, n: number, pct: string) => `${won} of ${n} · ${pct}`,
  winNone: (n: number) => `There are no bids on record for the last ${n} full days.`,
  winToday: "Win rates count full game days, so today's rounds join them tomorrow.",
  byLane: "By lane",
  byLaneMost: (n: number) => `By lane, the ${n} you bid on most`,
  byPrice: "By price",
  /** A band of the bid's share of Book now: its lower edge and the next one's, in whole per cent; the first has no lower edge, the last no upper. */
  band: (lo: number, hi: number | null) => (hi === null ? "At Book now or over" : lo === 0 ? `Under ${hi}% of Book now` : `${lo}% to ${hi}% of Book now`),
  bandNone: "Book now isn't on record",

  // --- Lists longer than a page of rows, in the folds on Staff and Intel -----------------------------------------------
  nextRows: "Show the next ones",
  lastRows: "Show the ones before",
  /** Under the figures of the folds on Staff and Intel, which count full game days. */
  fullDays: "These figures count full game days, so today joins them tomorrow.",

  // --- Trucks and people (ui/pro/HaulsPro.tsx) -------------------------------------------------------------------------
  peopleTitle: "Trucks and people",
  byWhat: "Show the figures by",
  byTruck: "Trucks",
  byDriver: "Drivers",
  byBooked: "Dispatch",
  haulNone: (n: number) => `There's nothing on record for the last ${n} full ${n === 1 ? "day" : "days"}.`,
  allTrucks: "All trucks",
  allLoads: "All loads",
  colProfit: "Profit",
  colEmpty: "Empty",
  colIdle: "Idle",
  colCost: "Cost per mile",
  haulFrom: (fd: string, loads: number) => `${fd} FD from ${loads === 1 ? "1 load" : `${loads} loads`}`,
  noLoads: "No loads delivered",
  /** `of`: the days the record has of the truck, or of every truck together. */
  idleOf: (days: string, of: number) => `${days} of ${of} ${of === 1 ? "day" : "days"}`,
  idleOfTrucks: (days: string, of: number) => `${days} of ${of} truck ${of === 1 ? "day" : "days"}`,
  costAll: (fd: string) => `${fd} FD`,
  costPart: { driver: "driver", fuel: "fuel", tolls: "tolls", upkeep: "upkeep", lessor: "lessor", settlement: "settlement fee" },
  truckGone: "no longer in your fleet",
  truckOut: "leased out",
  /** A truck that left before it had a number in the company's fleet; on Your bids too. */
  truckNoNumber: "A truck whose number isn't on record",
  personGone: "no longer on your team",
  you: "You",
  nobodyIn: "Nobody in the seat",
  someone: "A driver whose name isn't on record",
  bookedHand: "Booked by you",
  bookedDispatcher: "Booked by your dispatcher",
  bookedNone: (n: number) => `No loads were delivered in the last ${n === 1 ? "1 full day" : `${n} full days`}.`,
  /** Under the two rows, and with a dispatcher on the payroll the line after it. */
  bookedWhat: "Yours are the loads you bid on or booked by hand. The rest were booked by your standing orders.",
  bookedTeam: "A load your standing orders book is credited to your whole dispatch desk, so there's no figure for each dispatcher.",
  /** Always under the drivers: a load's row on record names its main driver alone. */
  twoSeated: "A load with two people in the truck is counted for the main driver.",

  // --- Who pays you, and how (ui/pro/PayersPro.tsx) --------------------------------------------------------------------
  /** First in each of Intel's folds with the brokerage in view, whose figures are its carrier's; and in Finance's, whose are its own. */
  figuresOf: (name: string) => `These are ${poss(name)} figures.`,
  payersTitle: "Who pays you, and how",
  payersNone: "You don't have a delivered load on record yet. Once you do, you'll see here who pays you and how long they take.",
  payersEmpty: (n: number) => `No load was delivered and no invoice was paid in the last ${n} full ${n === 1 ? "day" : "days"}.`,
  shippers: "Shippers",
  quickPaid: "Loads on quick pay",
  colPays: "Pays",
  colTakes: "Pays in",
  colLate: "Late",
  colLost: "Never paid",
  paysRate: (rate: string, loads: number) => `${rate}/mi over ${loads === 1 ? "1 load" : `${loads} loads`}`,
  takesDays: (days: string, n: number) => `${days} ${days === "1" ? "day" : "days"} over ${n === 1 ? "1 invoice" : `${n} invoices`}`,
  lateOf: (late: number, n: number, pct: string) => `${late} of ${n} · ${pct}`,
  lostFd: (fd: string) => `${fd} FD`,
  noneDelivered: "No loads in these days",
  paidOnDelivery: "Paid on delivery",
  noneSettled: "No invoice paid in these days",
  quickWho: "With quick pay your money comes on delivery, and your pay card doesn't say who paid. That's why those loads are in one row.",
  openLeft: (n: number) => (n === 1 ? "1 invoice hasn't been paid in full yet, so it isn't counted in the days or the late ones." : `${n} invoices haven't been paid in full yet, so they aren't counted in the days or the late ones.`),
  spotLeft: (n: number) => (n === 1 ? "1 load was paid on delivery, by your lessor, your factor or quick pay, so there was no invoice to wait for." : `${n} loads were paid on delivery, by your lessor, your factor or quick pay, so there was no invoice to wait for.`),
  soldLeft: (n: number) => (n === 1 ? "1 invoice went to a factor before it was paid, so it isn't counted in the days or the late ones." : `${n} invoices went to a factor before they were paid, so they aren't counted in the days or the late ones.`),

  // --- Loads you lost, and to whom (ui/pro/RivalPro.tsx), on another carrier's page -------------------------------------
  rivalTitle: "Loads you lost to them",
  lostNone: (who: string) => `${who} hasn't won a load on record that one of your bids could have won.`,
  lostAll: (who: string, n: number) => `${who} won ${n === 1 ? "1 load" : `${n} loads`} on record that you bid on and could have won.`,
  /** The loads where the company's own trucks had won others at that round. */
  lostBusyLoads: (n: number) => `They won ${n === 1 ? "1 load" : `${n} loads`} you bid on while your truck was winning another one at the same round. I don't count ${n === 1 ? "that" : "those"} as lost.`,
  lostWhere: "You can read every one of your bids in Your bids, at the bottom of Loads.",
  lostKept: "The record keeps your bids for 90 game days. If a load was gone before its round, your bid never ran, so it isn't here.",
  lostMost: (n: number) => `The ${n} lanes where it happened most`,
  colWon: "Lost",
  colTheirs: "Their rate",
  colYours: "Your bid",
  lostLoads: (n: number) => (n === 1 ? "1 load" : `${n} loads`),

  // --- Your money, further ahead (ui/pro/AheadPro.tsx), on Finance -----------------------------------------------------
  aheadTitle: "Your money, further ahead",
  /** `n`: the nights the picture holds: 90, or fewer before the token's launch. */
  aheadWhat: (n: number) => `The solid line is what's already on your books for the next ${n === 1 ? "day" : `${n} days`}, each thing on the day it's due.`,
  aheadNot: "It leaves out loads you haven't delivered yet, and what your trucks will spend on the road: fuel, driver pay, tolls and repairs.",
  /** For a brokerage. */
  aheadNotBroker: "It leaves out loads that haven't been delivered yet, and your surety premium, which goes out a little every day.",
  /** The second line, once four full weeks are on record, over `n` nights: 28, or the picture's where it is shorter. Before that the day it starts, and for a brokerage where it is instead. */
  aheadGuess: (n: number) => `The dashed line is my guess at your cash over ${nextDays(n)}, if each week goes like a typical one from your last four.`,
  aheadGuessFrom: (day: string) => `I need four full weeks on record to guess past your books. On ${day}, a dashed line joins this one.`,
  /** A day inside the four weeks has no record. */
  aheadGuessGap: (day: string) => `I'm missing a day from your last four weeks, so I won't guess past your books right now. The dashed line comes back on ${day}.`,
  aheadGuessCarrier: (name: string) => `I only make a guess for the carrier. You'll find it here with ${name} in view.`,
  /** The guess goes down. */
  aheadFalls: "In a typical week from your last four, more went out than you earned, so the dashed line goes down.",
  aheadKeyBooks: "On your books",
  aheadKeyGuess: (n: number) => `A guess at ${nextDays(n)}`,
  aheadGuessEnd: (n: number) => `In ${n === 28 ? "four weeks" : n === 1 ? "1 day" : `${n} days`}, as a guess`,
  aheadAbout: (fd: string) => `about ${fd} FD`,
  /** The rows of the guess's sheet: each of the four weeks with what becomes of it, the typical one, and what it adds up to. */
  aheadGuessRows: {
    week: (from: string, to: string, use: "counts" | "best" | "worst") => `${from} to ${to} (${{ counts: "counts", best: "best, left out", worst: "worst, left out" }[use]})`,
    typical: "A typical week",
    over: (n: number) => `${n === 28 ? "Four weeks" : n === 1 ? "1 day" : `${n} days`} like that`,
    holding: "Holding cost",
    apart: "On days of their own, like the weekly fee",
  },

  // The next truck, in the same fold.
  nextHead: "Your next truck",
  nextWhich: (name: string) => `This is the truck Money counts toward: ${name}.`,
  /** Right after it. */
  nextWhy: "It's the cheapest one in good shape for the freight you haul, unless you picked another there.",
  nextFrom: (day: string) => `I need four full weeks on record to work out your next truck too. Check back on ${day}.`,
  nextNoProfit: "Your trucks didn't make a profit over the last four weeks, so I can't say how long the next one would take to pay for itself.",
  nextNone: {
    ordered: "Your truck is already on order, so there's nothing to work out here right now.",
    room: "You've filled the room you have for trucks. Once you have more room, I'll work out the next one here.",
    none: "There's no truck for sale right now, so there's nothing to work out here.",
  },
  payback: "Pays for itself in",
  paybackWeeks: (n: number) => (n === 1 ? "about 1 week" : `about ${n.toLocaleString("en-US")} weeks`),
  paybackIf: "The payback is a guess. It's how long it takes if the truck earns what your trucks earned in the last four weeks.",
  paybackRows: { price: "Its price, with tax", profit: "Profit per truck in a week", lessor: "The lessor's share, added back" },
  /** At the end of its sheet's how, while the owner drives and the truck would be one more. */
  paybackHire: "If you drive now, a hired driver's pay makes the wait longer.",
  weekBuy: "A week if you buy it",
  weekLease: "A week if you lease one",
  buyWhat: "Buying counts the loan payment, liability and damage insurance, upkeep and repairs.",
  buyCashWhat: "Buying counts insurance, upkeep and repairs. There's no loan for it, so you'd pay the whole price up front.",
  leaseWhat: "Leasing counts the lessor's share of the loads, liability insurance and upkeep.",
  /** In place of a week's figure: the Dealer's own words (ui/panels/Dealer.tsx SHOW.needsOwned). */
  leaseOwn: "You must own a truck first.",
  leaseTier: "The lessor only has Workhorses, so the leased one here is a Workhorse.",
  bothWays: "Fuel, driver pay, tolls and the yard cost about the same either way, so they aren't in either figure.",
  /** `n`: the loan's weeks. */
  weekRows: { loan: (n: number) => `Loan payment, the first of ${n}`, liability: "Liability insurance", cover: "Damage insurance", upkeep: (mi: string) => `Upkeep and repairs for ${mi} miles`, upkeepOnly: (mi: string) => `Upkeep for ${mi} miles`, share: "The lessor's share of the loads", least: "The lessor's weekly minimum", all: "A week" },
  /** Under the carrier's free picture of 30 days, which takes a daily cost off. */
  aheadVersus: "The 30-day picture above also takes off what you usually spend in a day, so the two can show different figures.",
  aheadLaunch: (day: string) => `The picture stops there because the token launches on ${day}, and the launch resets the cash above your working capital.`,
  /** The day before it: the picture has no day to show. */
  aheadTomorrow: "The token launches tomorrow, so there are no days to show before it.",
  aheadNone: "There's nothing with a date on your books in that time.",
  aheadStopped: "The company isn't running right now, so there are no bills or invoices ahead to show.",
  aheadNow: "Cash now",
  aheadLow: "Lowest",
  aheadEnd: (n: number) => `After ${n === 1 ? "1 day" : `${n} days`}`,
  fdOn: (fd: string, when: string) => `${fd} FD, ${when}`,
  aheadNight: (day: string) => `the night of ${day}`,
  aheadLowNow: "right now",
  /** The low point is under zero. */
  aheadUnder: (day: string) => `On these dates alone, your cash would be under zero by the night of ${day}. Pay from your next loads isn't counted here.`,
  aheadChart: (n: number, low: string, when: string) => `Your cash at the end of each of the next ${n} days, from your books. The lowest is ${low} FD, ${when}.`,
  /** After that, where the second line is drawn. */
  aheadChartGuess: (n: number, fd: string) => `The dashed line is a guess at ${nextDays(n)}. It ends at about ${fd} FD.`,
  aheadToday: "Today",
  aheadSumsHead: "What's coming in and going out",
  aheadListHead: "Day by day",
  aheadKind: { invoice: "Invoices", reserve: "From the Reserve", rent: "Rent on trucks you lease out", bills: "Weekly bills", holding: "Holding cost", loan: "Loan payments", fee: "Weekly fee", tax: "Fuel tax", permit: "Yearly permit", carriers: "Carrier pay you owe" },
  /** One of them, in the list by day. */
  aheadOne: { invoice: "Invoice", reserve: "From the Reserve", rent: "Lease rent", bills: "Weekly bills", holding: "Holding cost", loan: "Loan payment", fee: "Weekly fee", tax: "Fuel tax", permit: "Yearly permit", carriers: "Carrier pay" },
  /** `about`: the holding cost, worked out on this picture's own cash, so the real bill can differ. */
  aheadFd: (fd: string, comesIn: boolean, about = false) => `${about ? "about " : ""}${comesIn ? "+" : ""}${fd} FD`,
  aheadStarts: "At midnight, the money due to you on the new day comes in first, and then the bills for the day that just ended go out.",
  aheadPaid: "I count every invoice as paid in full on its day. If the company that owes you goes under first, you can get less.",
  /** With the brokerage in view: its carrier pays the fee. */
  aheadFeeBy: (name: string) => `${name} pays the weekly fee, so it isn't in here.`,
  aheadFeeNoPrice: "Your weekly fee isn't in here, because FD has no dollar price right now.",
  /** While some of the stake is on its way back: the day it comes can slip. */
  aheadStake: "FD on its way out of your stake isn't in here.",
  aheadDefaulted: "You have a loan in default. What it takes to catch up isn't in here. You'll find it under Loans on this page.",
  /** On Finance, under its free picture. */
  lockedAhead: "A 90-day look ahead and your next truck's payback live in Pro. Your open invoices, and when they're due, are always free on Money.",

  // --- The used lot's history (ui/pro/LotPro.tsx), at the foot of the Dealer -------------------------------------------
  lotTitle: "The used lot's history",
  lockedLot: "The used lot's past and a saved search live in Pro. Every truck for sale now, and its price, is always free, right here.",
  lotFind: "Your search",
  lotFindWhat: "I keep one search for you. While the Dealer is open, the top of this section says how many trucks on the Listed floor match it.",
  lotFindKept: "Only this browser remembers your search.",
  /** On the fold's own row, with a search set: the trucks on the Listed floor it takes now. */
  lotBadge: (n: number) => (n === 0 ? "No matches" : n === 1 ? "1 match" : `${n.toLocaleString("en-US")} matches`),
  lotTier: "Truck",
  lotTrailer: "Trailer",
  lotPrice: "Price up to, FD",
  lotMiles: "Miles up to",
  lotAny: "Any",
  lotClear: "Clear the search",
  lotSet: "Pick what you're looking for, and the trucks that match show up here.",
  lotMatch: (n: number) => (n === 1 ? "1 truck matches right now." : `${n} trucks match right now.`),
  lotNoMatch: "No truck on the Listed floor matches right now.",
  lotSee: "See it",
  lotGoneHead: "Trucks that left the lot",
  lotWhat: "These are trucks a lender took back, or that a company sold off while it was closing down. Other carriers' own listings aren't on record.",
  lotAsked: "Each price is the last one it was listed at. The record doesn't say whether somebody bought the truck or it was taken down.",
  lotNone: (n: number) => `No truck like that left the lot in the last ${n === 1 ? "1 full day" : `${n} full days`}.`,
  colGone: "Left the lot",
  colTypical: "Typical last price",
  colAsk: "Last price",
  colFirst: "First price",
  colNow: "Price now",
  colListed: "Listed for",
  trucks: (n: number) => (n === 1 ? "1 truck" : `${n} trucks`),
  days: (x: string) => `${x} ${x === "1" ? "day" : "days"}`,
  miles: (mi: string) => `${mi} mi`,
  leftOn: (day: string) => `left ${day}`,
  lotUnknown: "A truck that isn't on record",

  // --- My regular report, Julia's letter (ui/pro/ReportPro.tsx), and its door (ReportDoor.tsx) ---------------------------
  // Plain beside a loss, a bill or a truck that stood: her one light line (reportLight) is only for a letter with none of them.
  reportTitle: "My regular report",
  reportDoor: (day: string) => `Letter of ${day}`,
  reportDoorFirst: (day: string, time: string) => `First letter ${day}, ${time}`,
  reportDot: "a new letter",
  reportOpen: "Read my report",
  lockedReport: "My regular report on your last few days lives in Pro. Asking me What now? is always free.",
  /** In place of a letter, before the first one. */
  reportFirst: (day: string, time: string) => `Your first letter comes on ${day} at ${time}. It'll cover your company's first four days.`,
  /** The days of every letter so far are missing from the record. */
  reportLost: (day: string, time: string) => `The days my last letter would cover aren't on record, so there isn't one to read. The next one comes on ${day} at ${time}.`,

  /** The letter's first line. `first`: the company opened in these days. */
  reportSpan: (from: string, to: string, first: boolean) => (first ? `Here's how your company's first four days went, from ${from} to ${to}.` : `Here's how the four days from ${from} to ${to} went.`),
  reportMissing: (n: number, day: string) => (n === 1 ? `${day} wasn't recorded, so its loads, bids and idle time aren't in here.` : `${n} of these four days weren't recorded, so their loads, bids and idle time aren't in here.`),

  reportMoney: "Money in and out",
  reportStart: "Cash at the start",
  reportIn: "Came in",
  reportOut: "Went out",
  reportElse: "Everything else",
  reportEnd: "Cash at the end",
  /** `owes`: the company owed something too, so the change is net of it. */
  reportOwed: (owes: boolean) => (owes ? "Owed to you, less what you owe" : "Owed to you"),
  reportMove: (fd: string, up: boolean) => (fd === "0" ? "no change" : `${up ? "up" : "down"} ${fd} FD`),
  /** An older letter, whose first day is past the books' day marks. */
  reportFar: (days: number) => `I can only count everything that came in and went out for the last ${days} days, so that isn't in this letter.`,
  reportNoFlows: "I can't say what came in and went out, because part of these four days isn't on record.",
  /** All four days are on record, but not the night before them. */
  reportNoNight: "I can't say what came in and went out, because the night before these days isn't on record.",
  /** The first letter has no cash at the start and no Everything else, so nothing in it shows these. */
  reportFirstMoney: "Your starting money and any truck you bought aren't in Came in or Went out.",
  /** More went out than came in while the company came to be owed more: Money's goal card says it the same way. */
  reportDown: (fd: string, up: string, owes: boolean) => `${fd} FD more went out than came in, but what you're owed${owes ? ", less what you owe," : ""} went up ${up} FD.`,
  reportDownWhy: {
    all: "Invoices take a few weeks to get paid, so the cash follows.",
    most: "That covers most of it. Invoices take a few weeks to get paid.",
  },

  reportLoads: "Your loads",
  /** `big`: the part of the cost that is clearly the biggest, with its figure. */
  reportHauled: (n: number, paid: string, cost: string, big: string | null) =>
    `You delivered ${n === 1 ? "1 load" : `${n} loads`}. ${n === 1 ? "It" : "They"} paid ${paid} FD and cost ${cost} FD to haul.${big === null ? "" : ` The biggest cost was ${big}.`}`,
  reportBig: (part: string, fd: string) => `${part} (${fd} FD)`,
  reportPart: { driver: "driver pay", fuel: "fuel", tolls: "tolls", upkeep: "upkeep", lessor: "the lessor's share", settlement: "the settlement fee" },
  reportNoLoads: "You didn't deliver any loads in these four days.",
  reportAll: (n: number) => (n === 2 ? "Both loads" : `All ${n} loads`),
  reportOne: (lane: string) => `Your one load: ${lane}`,
  reportBest: (lane: string) => `Your best load: ${lane}`,
  reportWorst: (lane: string) => `Your weakest load: ${lane}`,
  colPaid: "Paid",
  colPerMile: "Per loaded mile",

  reportSat: "Trucks that sat",
  reportNoSat: "No truck sat idle for a full day or more.",
  reportFuel: (fd: string) => `about ${fd} FD in fuel at today's price`,
  reportSatMore: (n: number) => (n === 1 ? "And 1 more truck sat for a day or longer." : `And ${n} more trucks sat for a day or longer.`),
  reportNoFuel: "A truck with no driver, or one that isn't on the road for you now, has no fuel figure.",

  reportRounds: "Rounds you lost",
  reportLostAt: (rounds: number, loads: number) =>
    `In ${rounds === 1 ? "1 round" : `${rounds} rounds`}, other carriers won ${loads === 1 ? "1 load" : `${loads} loads`} you bid on and could have won.`,
  /** The carriers that won the most of them, each with its count. */
  reportLostTo: (who: readonly [string, number][], more: number) => {
    const all = [...who.map(([name, n], i) => `${i === 0 ? name.slice(0, 1).toUpperCase() + name.slice(1) : name} won ${n}`), ...(more > 0 ? [`others won ${more}`] : [])];
    return `${all.length === 1 ? all[0] : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`}.`;
  },
  reportNoBids: "You had no bids in any round in these four days.",
  reportNoneLost: "No other carrier won a load that you bid on and could have won.",

  // Only in the newest letter.
  reportDue: (days: number) => `Due in the next ${days} days`,
  reportDueWhat: "These are the bills and invoices that already have a date. Your next loads aren't counted.",
  reportDueNone: (days: number) => `Nothing on your books has a date in the next ${days} days.`,
  reportDueSum: "All of it together",
  /** Several of one kind on one day: "Invoices (3)". */
  reportDueN: (kind: string, n: number) => `${kind} (${n})`,
  reportLaunch: (day: string) => `The token launches on ${day}, so I stop the day before it.`,
  reportDefault: "You have a loan in default. What it takes to catch up isn't in here. You'll find it on Finance, under Loans.",
  reportNext: "What to look at next",
  reportNoMoves: "Nothing needs you right now.",
  /** With the brokerage in view. */
  reportMovesCarrier: (name: string) => `Your next steps are here when ${name} is in view.`,
  /** A truck that came free less than a day ago. */
  reportEmpty: (no: number, place: string) => `Truck ${no} is empty in ${place}.`,
  reportEmptyWhy: "Loads shows what it can pick up from there.",
  /** A truck with no driver while someone on the team has no truck; no name is given in a letter. */
  reportFree: "Somebody on your team is free to drive it.",
  reportParked: (weeks: number) => `Its driver is waiting in it, and a driver who stays parked for ${weeks} weeks quits.`,
  reportReady: "You have enough for your next truck.",
  reportReadyWhy: "Money shows which truck I mean and everything it takes.",
  reportRoom: "You've filled the room you have for trucks.",
  reportRoomWhy: "Money shows what it takes to get more.",
  reportLot: (n: number) => (n === 1 ? "1 truck on the used lot matches your search." : `${n} trucks on the used lot match your search.`),
  reportLotSee: "See your search",

  reportLight: "Letters like this one are my favorite kind to write.",
  reportOldNote: "What's due and what to look at next are only in my newest letter.",
  reportOlder: "Older letters",
  /** `loss`: what the loads left is under zero, and `fd` how far. */
  reportRow: (n: number, fd: string, loss: boolean) => (n === 0 ? "no loads delivered" : `${n === 1 ? "1 load" : `${n} loads`}, ${fd} FD ${loss ? "loss" : "profit"}`),
  reportKept: (every: number, time: string, days: number) => `A new letter comes every ${every === 4 ? "four" : every} game days at ${time}. You can read them as far back as your record goes, up to ${days} game days.`,

  // --- The dispatcher's log with Pro (ui/pro/DidLog.tsx) ---------------------------------------------------------------
  didShow: "Show",
  didAll: "All trucks",
  didTruck: (no: string | number) => `Truck ${no}`,

  // --- The cash line from the record (ui/pro/CashKept.tsx) -------------------------------------------------------------
  cashMissing: (n: number, day: string) => (n === 1 ? `${day} wasn't recorded, so the line has a gap there.` : `${n} days weren't recorded, so the line has a gap wherever one is missing.`),

  // --- The last day of an included first week, said once on Money (ui/pro/TrialLast.tsx) -------------------------------
  last: [
    "Your included week of Pro ends tonight at midnight. From tomorrow, your dispatcher's notes show the last day, not the last fourteen.",
    "As your company grows, your last closed month and your last 30 days of cash always stay free. Anything older lives in Pro.",
    "Pro doesn't renew by itself, so you don't have to do anything.",
  ] as const,
};
