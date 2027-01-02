/**
 * LANES Pro, in Julia's words (pro/gate.ts, ui/pro/): the Pro page, its doors, the plate, and the row a screen shows a
 * company without Pro. Pro is more history, more breakdowns and more control, and never more skill: no line here says or
 * suggests that it wins loads or earns more. Beside a price, a lapse or a refusal she is plain and calm, with no aside. Each
 * line explains one thing in 140 characters at most. Every figure and date comes in as an argument, from the engine or the
 * config.
 */

/** One part of Pro: its name and one line on what it shows. `ready`: it is on a screen, so the Pro page lists it. */
export interface ProPart {
  id: string;
  name: string;
  what: string;
  ready: boolean;
  /** Once Pro has ended: what of this part went quiet and what of it stays free, in whole sentences. Without them, its name is listed. */
  ended?: readonly string[];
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
    ended: [
      "Your older months, your dispatcher's older notes and cash from more than 30 days back are all in Pro.",
      "Your last closed month, your dispatcher's latest notes and your last 30 days of cash are always on their screens, for free.",
    ],
  },
  { id: "report", name: "My regular report", what: "A letter from me on your last few days: money in and out, your best and worst loads, and what's due next.", ready: false },
  {
    id: "markets",
    name: "Markets over time",
    what: "Each city's average rate and loads per truck over the last 7, 30 and 90 game days, next to today's. It's on Rates.",
    ready: true,
    ended: ["Past rates and loads per truck are all in Pro. Today's are always on Rates, for free."],
  },
  {
    id: "bids",
    name: "Your bids, round by round",
    what: "Your bids from the last 90 game days, what came of each one, and how often you win. It's at the bottom of Loads.",
    ready: true,
    ended: ["Your bid history is all in Pro. Seeing how your bids did at the last round is always free, on Loads and Truck."],
  },
  { id: "people", name: "Trucks and people", what: "What each truck and each person on your team brought in and cost, mile by mile.", ready: false },
  { id: "payers", name: "Who pays you, and how", what: "Each broker's pay per mile, how long they take to pay, and how often they pay late.", ready: false },
  { id: "rivals", name: "Loads you lost, and to whom", what: "The loads another company took from your bids, lane by lane.", ready: false },
  { id: "ahead", name: "Your money, further ahead", what: "The bills you can already see coming, on one longer picture, with the low point marked.", ready: false },
  { id: "lot", name: "The used lot's history", what: "Which trucks left the lot and their last asking price, plus one search I'll watch for you.", ready: false },
  { id: "export", name: "Your records as files", what: "Your loads, truck days, bids and cash, saved as files you can open in a spreadsheet.", ready: false },
  { id: "plate", name: "A Pro plate on Ranks", what: "A small plate next to your company's name. It doesn't change your place.", ready: false },
];

/** Several names as a sentence lists them: "a", "a and b", "a, b and c". */
const listed = (names: string[]): string => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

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
  quiet: (names: string[]) => (names.length > 3 ? `${names.length} things went quiet: everything listed under What's in Pro.` : `What went quiet: ${listed(names)}.`),
  free: "Seeing your bills, every price, the public numbers and your three rivals is always free, and so is my help.",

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
  lockedMarkets: "Past rates and loads per truck live in Pro. Today's are always right here on Rates, for free.",
  /** At the foot of the board and of its table (ui/pro/BidsPro.tsx). */
  lockedBids: "Your bid history lives in Pro. Seeing how your bids did at the last round is always free, on Loads and Truck.",

  // --- A record's reach, in both folds (ui/pro/Reach.tsx) --------------------------------------------------------------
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
