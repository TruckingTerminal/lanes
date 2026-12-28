import { economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";

/** The live levers, for lines that get no config (the first-load beats on Loads): the same windows and settlement fee as GAME_CONFIG. */
const LIVE = withLiveLevers(economyConfig);
/** Who set a load's vetting: its broker, or the shipper posting it itself (board.ts vetPoster). */
export type VetPoster = "broker" | "shipper";
/**
 * The first ten minutes' words (studio/specs/copy-first-ten-minutes.md, draft 4), in one place so the writer's next
 * pass is one file. Numbers come in as arguments from the config or the world; none is typed here.
 */

/**
 * The confirm card (the writer's copy-player2.md, R6): before anything that can't be undone, or that spends more than
 * guard.confirmShareOfCash of cash. Its frame, then what it does and its one risk by action.
 */
export const CONFIRM = {
  title: (verb: string, item: string) => `${verb} ${item}?`,
  cost: (fd: string) => `It costs · ${fd} FD`,
  after: (fd: string, n: string) => `Left after · ${fd} FD, ${n} weeks of cushion`,
  /** The writer's (QA's R6 replay): before the first week closes there's no cushion figure, and a spend cash can't cover. */
  afterNoWeeks: (fd: string) => `Left after · ${fd} FD · no cushion yet: your first week hasn't closed`,
  short: (cost: string, have: string) => `It costs ${cost} FD: you have ${have}.`,
  does: "What it does",
  risk: "The one risk",
  go: (verb: string, fd: string) => `${verb} · ${fd} FD`,
  cancel: "Not now",
  lowCushion: (n: number) => `Under ${n} weeks of cushion after this.`,
  usedFresh: (make: string, pct: string, n: number) => `A used ${make}: ${pct} condition, ${n === 1 ? "1 rebuild" : `${n} rebuilds`} left.`,
  usedFreshRisk: (fd: string) => `Worn trucks break down more, usually far from home. A rebuild costs ${fd} FD.`,
  usedLast: (make: string, pct: string) => `A used ${make}: ${pct} of its life left, no rebuilds.`,
  usedLastRisk: (fd: string) => `It runs until it's worn out, then goes for scrap, for about ${fd} FD.`,
  usedAway: (hub: string, mi: string) => `It's at ${hub}, ${mi} miles from home.`,
  usedAwayRisk: "Bringing it home takes a driver and empty miles.",
  newTruck: (make: string, date: string) => `A new ${make}, ready ${date}.`,
  newRisk: "It loses value from the day it's handed over, and costs money every week it sits.",
  lease: (make: string, deposit: string, min: string) => `Leases a ${make}: ${deposit} FD deposit, at least ${min} FD a week.`,
  leaseRisk: (days: number) => `It costs the weekly minimum, earning or not, for at least ${days} days.`,
  trailer: (type: string) => `A ${type} trailer of your own, kept in your yard.`,
  trailerRisk: "It takes yard space and upkeep whether it's hooked or not.",
  rebuild: "Two days in the shop; condition back to new.",
  rebuildRisk: (n: number, of: number) => `${n} of ${of} rebuilds left after this. Past the last, it runs to scrap.`,
  scrap: (n: number, fd: string) => `Ends truck ${n} for ${fd} FD from the scrapyard.`,
  scrapRisk: (fd: string) => `Sold, it would fetch about ${fd} FD. Scrapping can't be undone.`,
  /** Engineering's draft on the truck's line: the writer's table has no trailer scrap. */
  scrapTrailer: (type: string, fd: string) => `Ends this ${type} for ${fd} FD from the scrapyard.`,
  sell: (n: number, fd: string) => `Lists truck ${n} at ${fd} FD. The price drops each week until it sells.`,
  sellRisk: "It earns nothing while it's listed and parked.",
  /** UX's line 1 for a hire (player2-ux.md section 1): the wage, a week. */
  hireCost: (fd: string) => `${fd} FD a week`,
  // Page batch P85a, item 7: with the miles the week is worked from (finance.ts driverWeekMiles).
  hire: (name: string, fd: string, mi: string) => `Hires ${name}: paid by the mile, about ${fd} FD a week at ${mi} miles.`,
  hireRisk: (fd: string) => `That's more than your company kept last week: ${fd} FD.`,
  /** UX's line 1 for a contract (player2-ux.md section 1). */
  contractCost: (n: number, rate: string, days: number) => `${n} loads a week at ${rate}/mi for ${days} days`,
  contract: (origin: string, dest: string, n: number, rate: string, weeks: number) => `${origin} to ${dest}, ${n} loads a week at ${rate}/mi, for ${weeks} weeks.`,
  contractRisk: "Turning down a tender costs your stake and the shipper's trust.",
  item: { apu: (n: number, cut: string) => `Cuts the fuel truck ${n} burns idling overnight by ${cut}.`, aero: (n: number, cut: string) => `Cuts truck ${n}'s fuel by ${cut}.`, tires: (n: number, cut: string) => `Cuts truck ${n}'s maintenance by ${cut}.`, sleeper: (cut: string) => `Cuts the per diem on nights away by ${cut}.` },
  itemRisk: { apu: (n: string) => `It pays back only on nights away: about ${n} weeks at this truck's pace.`, aero: (n: string) => `It pays back in about ${n} weeks at this truck's miles.`, tires: (n: string) => `It pays back in about ${n} weeks at this truck's miles.`, sleeper: (n: string) => `It pays back only if the truck sleeps away often: about ${n} weeks.` },
  paybackUnknown: "Payback unknown until it has run a few weeks.",
  /** Engineering's drafts for the writer: the yard, a business or a facility (the writer's table has none). */
  yard: (trucks: number, bond: string) => `A yard for ${trucks} trucks, with a bond of ${bond} FD you get back when you sell it.`,
  space: (n: number) => `Room for ${n} more trailers of your own in your yard.`,
  business: (kind: string, hub: string, bond: string) => `A ${kind} at ${hub}, with a bond of ${bond} FD you get back when you sell it.`,
  facility: (kind: string, hub: string) => `A ${kind} at ${hub}: it ships its own freight, and you earn the goods margin.`,
  upkeepRisk: (fd: string) => `It costs ${fd} FD a week in upkeep, earning or not.`,
};

/** Every button answers (the writer's copy-player4.md, R20): BID's result, and BOOK NOW's refusal on a vetted load. */
export const ANSWER = {
  bid: (rate: string, origin: string, dest: string, hh: string) => `Bid in: ${rate}/mi on ${origin} to ${dest}. It clears at ${hh}.`,
  // Page batch P16, item 4: whose rule it is and in plain words ("days in business", as the wall card says it).
  // Who vets is the load's poster (board.ts vetPoster): its broker, or with none the shipper posting it itself (a hot load).
  bookVetting: (days: number, loads: number, d: number, l: number, who: VetPoster = "broker") => `This load's ${who} vets strictly: ${days} days in business and ${loads} loads delivered. You have ${d} ${d === 1 ? "day" : "days"} and ${l}.`,
  bookVettingStd: (days: number, d: number, who: VetPoster = "broker") => `This load's ${who} vets: ${days} days in business. You have ${d}.`,
  ceiling: (ceiling: string) => `Above the ceiling: this shipper pays at most ${ceiling}/mi.`,
  lease: (make: string, hub: string, deposit: string) => `Leased: a ${make} at ${hub}, ${deposit} FD deposit paid. It's on the Truck tab.`,
  leaseDeposit: (fd: string, have: string) => `Deposit ${fd} FD: you have ${have}.`,
  leaseYard: (n: number, m: number) => `Your yard holds ${n} trucks: this lease makes ${m}.`,
  leaseMax: (n: number) => `You may lease at most ${n} trucks.`,
  leaseRow: (fd: string, min: string) => `Lease another truck · ${fd} FD deposit · at least ${min} FD a week`,
  poach: (name: string, day: string) => `Offer sent to ${name}: they answer by ${day}.`,
  poachRow: (day: string) => `Offer pending · answer by ${day}`,
  /** Past the deadline the engine settles it only at a day's close with their truck stopped (labor.ts dailyLabor, free); the writer's. Not shown with labor.hiring.settleAtStop on, which settles it the hour the truck stops. */
  poachRowLate: "Offer pending · past its deadline: they answer at the day's close, once their truck stops.",
  /** UX's words (player2-ux.md section 7), for the writer: how an offer ended, on the row where it was made. */
  poachAccepted: (name: string, truck: number | null) => `${name} accepted${truck ? `: starts on Truck ${truck}` : ""}.`,
  poachStayed: (name: string, from: string) => `${name} declined: stays with ${from}.`,
  poachLow: (name: string, fd: string) => `${name} earns ${fd}/mi now: an offer must beat it.`,
  unstakeDone: (fd: string, date: string) => `Unstaking ${fd} FD: back in your cash on ${date}.`,
  unstakeNowDone: (back: string, burned: string) => `${back} FD back now. ${burned} FD gone for good.`,
  unstakeNone: "Nothing staked to unstake.",
};

/** One true reason, where the wall is (the writer's copy-player5.md, R22): the engine's first refusal, vetting before local-first. */
export const WALL = {
  // Page batch P16, item 4: the board's chips and load sheet in the wall card's plain words ("days in business").
  // Who vets is the load's poster (board.ts vetPoster): its broker, or with none the shipper posting it itself (a hot load).
  vettingStandard: (days: number, date: string, who: VetPoster = "broker") => `Its ${who} vets: ${days} days in business, which yours reaches ${date}.`,
  vettingStrict: (days: number, n: number, d: number, l: number, who: VetPoster = "broker") => `Its ${who} vets strictly: ${days} days in business and ${n} loads delivered. You have ${d} days, ${l} loads.`,
  vettingStrictDate: (days: number, date: string, who: VetPoster = "broker") => `Its ${who} vets strictly: ${days} days in business, which yours reaches on ${date}.`,
  localFirst: (hh: string) => `Local carriers first this round. Open to everyone from ${hh}.`,
  hot: "A hot load needs a team.",
  /** R22: one line under the board's header when every load in reach fails the same wall (engineering's, for the writer). */
  everyLoad: (reason: string) => `Nothing in reach is yours to take. ${reason}`,
};

/** The return card (the writer's copy-player5.md, R21): built from the world after a long absence. */
export const RETURN = {
  hello: "Welcome back.",
  /** The UX spec's header: the game's date and time (engineering's form, for the writer). */
  helloAt: (when: string) => `Welcome back. ${when}.`,
  /** `who` is "Your truck" for one truck, "Truck 2" in a fleet (engineering's, for the writer). */
  whereIdle: (place: string, mi: string, who = "Your truck") => `${who} is idle at ${place}, ${mi} miles from home.`,
  whereHome: (hub: string, who = "Your truck") => `${who} is at home in ${hub}.`,
  whereMoving: (mi: string, dest: string, eta: string, who = "Your truck") => `${who} is ${mi} miles from ${dest}, arriving ${eta}.`,
  whereFleet: (n: number, moving: number, idle: number, home: number) => `${n} trucks: ${moving} on the road, ${idle} idle, ${home} at home.`,
  whyIdle: (reason: string) => `Nothing in reach is yours to take. ${reason.replace(/\.$/, "")}.`,
  whyIdlePays: (n: number) => (n === 1 ? "1 load in reach pays over break-even." : `${n} loads in reach pay over break-even.`),
  doingLoading: (place: string, hh: string) => `It's loading at ${place}, done around ${hh}.`,
  doingResting: (place: string, hh: string) => `It's resting near ${place} and rolls again at ${hh}.`,
  /** The writer's return.doingDock. */
  doingDock: (place: string, when: string) => `It's waiting at ${place}: the dock opens ${when}.`,
  /** The UX spec: past three trucks (engineering's, for the writer). */
  more: (n: number) => `And ${n} more on the Truck tab.`,
  /** At strip height (the UX spec): one line, a tap raises the sheet. */
  stripIdle: (n: number, place: string) => `Back · Truck ${n} idle at ${place}`,
  stripMoving: (n: number, dest: string) => `Back · Truck ${n} on its way to ${dest}`,
  stripHome: (n: number) => `Back · Truck ${n} at home`,
  readMonth: "Read the month",
  seeToday: "See Today",
  /** The timeline's row (the UX spec): a tap reopens the card as it was. */
  timeline: (date: string) => `Back ${date}`,
  awayLive: (n: number, fdIn: string, fdOut: string) => `While you were away: ${n} loads delivered, ${fdIn} FD in, ${fdOut} FD out.`,
  awayTrouble: (list: string) => `Also ${list}.`,
  awayQuiet: "Nothing happened while you were away.",
  awayTest: "Nothing moved while you were away: the test world waits for you.",
  month: (month: string, fd: string) => `${month} closed while you were away: you kept ${fd} FD.`,
  ok: "OK",
  late: (n: number) => (n === 1 ? "a late load" : `${n} late loads`),
  ticket: (n: number) => (n === 1 ? "a ticket" : `${n} tickets`),
  /** The writer's awayTrouble items: a breakdown (from the month's books, R9). */
  breakdown: (n: number) => (n === 1 ? "a breakdown" : `${n} breakdowns`),
};

/** What limits the fleet, the binding cap first (the writer's copy-player4.md, R19). */
export const CAPS = {
  line: (n: number, binding: string, others: string) => `You may run ${n}: ${binding}.${others ? ` ${others}` : ""}`,
  /** Before the company files its authority (token.fees): the limit until then, and the cap that binds once it's filed. */
  unfiled: (n: number, cap: number, binding: string, others: string) => `You may run ${n} until you file your authority. Filing lifts that to ${cap}: ${binding}.${others ? ` ${others}` : ""}`,
  binding: { yard: (n: number) => `your yard holds ${n}`, stake: (n: number) => `your stake allows ${n}`, managers: (n: number) => `your operations managers cover ${n}`, company: (n: number) => `the company limit is ${n}` },
  yardsOpen: (date: string) => `Yards open ${date}.`,
  stake: (n: number) => `Staking allows ${n}.`,
  /** The caps above the binding one, in the same form (engineering's, from Staff's rule and caps.binding.company). */
  managersNone: (n: number) => `Past ${n} trucks you need an operations manager.`,
  managers: (n: number) => `Your operations managers cover ${n}.`,
  company: (n: number) => `The company limit is ${n}.`,
};

/** The staking page (R19). */
export const STAKE = {
  total: (fd: string) => `Staked · ${fd} FD in all`,
  discount: (pct: string) => `Discount · ${pct} on fuel, maintenance, rebuilds, insurance and board fees`,
  termFree: (days: number) => `Term · none: unstake any time, back in ${days} days`,
};

/** Doors that say what opens them (the writer's copy-player2.md, R7). */
export const DOOR = {
  yardFull: (n: number, m: number) => `Your yard holds ${n} trucks: this order makes ${m}.`,
  /** The other caps, in the same pattern (engineering's, on the writer's form). */
  capFull: (binding: string, m: number) => `${binding.charAt(0).toUpperCase()}${binding.slice(1)}: this order makes ${m}.`,
  yardTrailer: (n: number, m: number) => `Your yard holds ${n} trailers: this makes ${m}.`,
  yard: (date: string) => `Yards open ${date}. Until then, make room: park a truck, sell one, or lease one out.`,
  yardButtons: ["Park", "Sell", "Offer for lease"] as const,
};

/** Every move shows its price before the tap (the writer's copy-player5.md, R24): fuel, the driver's pay and tolls over the empty miles. */
export const MOVE = {
  home: (mi: string, fd: string, time: string) => `Home · ${mi} mi empty · about ${fd} FD · ${time}`,
  empty: (hub: string, mi: string, fd: string, time: string) => `To ${hub} · ${mi} mi empty · about ${fd} FD · ${time}`,
  /** R24 on a phone (player5-ux.md section 3): the button's label, and the price on one line under it. */
  sendHome: "Send home",
  sendTo: (hub: string) => `Send to ${hub}`,
  price: (mi: string, fd: string, time: string) => `${mi} mi empty · about ${fd} FD · ${time}`,
  /** The writer's move.emptyOption: one option a hub in Send empty's list. */
  emptyOption: (hub: string, mi: string, fd: string, time: string, n: number) => `${hub} · ${mi} mi empty · about ${fd} FD · ${time} · ${n} loads there`,
  /** R6's card when a move passes guard.confirmShareOfCash of cash (engineering's, for the writer). */
  confirmHome: "Runs the truck home empty for its driver's days off.",
  confirmEmpty: (hub: string) => `Runs the truck empty to ${hub}, to look for a load there.`,
  confirmRisk: "Empty miles earn nothing: a load that way might pay for the trip.",
  time: (days: number, hours: number) => (days < 1 ? `${hours} h` : days === 1 ? "1 day" : `${days} days`),
};

/**
 * R14 (the writer's copy-player3.md): the profit chip, one pair everywhere. The hold is the player's own money, so the
 * chip never says "to you". Figures arrive formatted; `cash` carries its own sign.
 */
export const CHIP = {
  profit: (profit: string, up: boolean) => `${up ? "+" : "−"}${profit}`,
  cash: (cash: string) => `cash ${cash}`,
  held: (held: string) => `held ${held}`,
  a11y: (profit: string, cash: string, held: string) => `Profit ${profit} FD. Cash ${cash} FD now. ${held} FD held toward your truck.`,
  a11yNoHold: (profit: string) => `Profit ${profit} FD.`,
  book: (rate: string, profit: string) => `Book now · ${rate}/mi · ${profit}`,
  bid: (profit: string) => `Bid · ${profit}`,
  bidAlone: (profit: string, cash: string) => `Bid · ${profit}, cash ${cash}`,
  cashRow: "Cash now",
  heldRow: "Held toward your truck",
};

/** The dock warning at booking (the producer's lines, for the writer). */
export const DOCK = {
  pickup: (opens: string, h: number) => `Dock opens ${opens} · about ${h} h waiting at pickup`,
  // Page batch P7, item 7: whose time it is, under a route line that gives the receiver's opening after the deadline.
  delivery: (opens: string, h: number, arrives: string) => `Arrives ${arrives}; receiver opens ${opens} · about ${h} h waiting`,
};

/** R12's clocks on a moving truck's card (the producer's lines, for the writer): read from the engine, no rule of their own. */
export const HOURS = {
  day: (h: string, of: number) => `Driving ${h} h of ${of} today`,
  week: (h: string, of: number) => `${h} h of ${of} this week`,
  fuelIn: (mi: number) => `Fuel stop in about ${mi} mi`,
  fueling: (min: number) => `At a fuel stop · ${min} min left`,
  onBreak: (len: number, min: number) => `On break (${len} min) · ${min} min left`,
  resting: (at: string) => `Resting until ${at}`,
};

/** The load screen (the writer's copy-player5.md, R25): no "replaying", which a cautious player read as "could come out different". */
export const LOADING = { title: "Loading your world…" };

/**
 * R3: "Theft risk" becomes Security, banded from hubTheftRisk (a multiple of a quiet road). The cut-offs are the writer's
 * proposal, for the economy to confirm: under 1.2 quiet, 1.2 to 2 watch, 2 and over risky (the director: "high" read as well protected).
 */
/** The Economy page's lead (the writer's copy-player1.md, R3): no other game named. */
export const ECONOMY = {
  lead: (days: number) => `Every FD the game paid out and took back in the last ${days} days: the world's own books, published monthly. Everyone sees the same page.`,
};

export type SecurityBand = "quiet" | "watch" | "risky";
export const SECURITY = {
  band: (x: number): SecurityBand => (x < 1.2 ? "quiet" : x < 2 ? "watch" : "risky"),
  name: { quiet: "Quiet", watch: "Watch", risky: "Risky" } as Record<SecurityBand, string>,
  card: {
    quiet: "Security: quiet",
    // Page batch P6, A8: no crime on the page (house rule). The writer's pass of 2026-12-09: both bands in one form, what
    // insurers do (risk.ts theftInsuranceFactor: where the fleet spends its nights moves the premium). No shipper reads the
    // band in the engine, so no line names shippers.
    watch: "Security: watch. Insurers charge a little more for nights here.",
    risky: "Security: risky. Insurers charge more for nights here.",
  } as Record<SecurityBand, string>,
  label: "Security",
  here: "Security here",
  atHub: "Security at the hub",
  tip: (band: SecurityBand) => `Security: ${band}`,
};

export const LOGIN = {
  signIn: "Sign in",
  enter: "Enter the world",
  continueLive: (company: string, date: string) => `Continue · ${company} · ${date}`,
  connecting: "Connecting…",
  unreachable: "Can't reach the world · Retry",
  continueTest: (company: string, date: string) => `Continue · ${company} · ${date}`,
  newTest: "New test world",
  replaces: (company: string) => `This replaces ${company}.`,
  replace: "Replace it",
  keep: "Keep it",
  starting: "Starting the world…",
  notOpen: "Not open yet",
  update: "Update in progress",
  updateHover: (theirs: string, ours: string) => `The live world runs rules ${theirs}; this page has ${ours}. Reload in a little while.`,
  openWorld: "Open the live world",
  testWorld: "Test world",
  report: "Report a bug or an idea",
  fullScreen: "Full screen",
};

export const FIRST_ENTRY = {
  nextRound: (hhmm: string) => `Next round ${hhmm}`,
  /** The sheet's title while she gives the intro (then "Choose your home hub"). */
  welcomeTitle: "Welcome to LANES",
  /**
   * Her intro, one beat per Next, before the hub pick (Jeff, 2026-11-03: the first screen is Julia introducing the game,
   * not "pick a home city"; and, 2026-11-03 again: dry humor, not a dry personality). Her register, on a card rather than a caption:
   * at most 28 words a beat, the joke by understatement, Russian things and never a Russian word.
   */
  intro: [
    "Welcome. I'm Julia. I've helped start more carriers than I've had birthdays, and I'm not saying how many of either.",
    "This is America's freight market, live. Every truck out there is real, and not one of them is waiting for us. Rude, but honest.",
    "Find a load, haul it, get paid, keep the truck alive. Then do it again, which is the part nobody puts on the poster.",
    "You start the way most do: one leased truck, a little money, and you driving. Small, but so was every fleet once. First, a home city.",
  ],
  next: "Next",
  /** Her one line over the three ringed cities: the intro and the rings' rule stay behind her chevron (`intro`, `home`). */
  pick: "I'm Julia. Pick a home. These three have freight right now; I checked.",
  /**
   * Her line when none of the three reads more than thin (hubcard.ts allThin): what the cities' own lines say, calmly. The
   * reading is a share (few of the loads posted clear a starter's bar), not an empty board, so she says they go fast.
   */
  pickThin: "I'm Julia. Pick a home. Freight is thin at all three right now: the loads that pay well are few, and they go fast. Quick thumbs win.",
  /**
   * Her line when the three are mixed, some under "good" and not all thin (hubcard.ts allFine, allThin): they are still the
   * best freight among the starters, but not all of it is good, so she doesn't say she checked they have freight.
   */
  pickMixed: "I'm Julia. Pick a home. These three have the best freight right now, but some of it is thin. Good loads go early.",
  /** Her chevron's label, open and shut. */
  moreOpen: "Show all she says",
  moreShut: "Show less",
  home: "The rings mark where a new carrier finds freight right now. You may start at any starter city open today; any open city shows its freight.",
  homeThin: "The rings mark the starter cities with the best freight right now, thin as it is. You may start at any starter city open today; any open city shows its freight.",
  allHubs: "All hubs",
  allHubsHeader: "All hubs · busiest first",
};

export const HUB_CARD = {
  freightNow: "Freight now",
  posted: (n: number, rate: string) => `${n} ${n === 1 ? "load" : "loads"} posted last round · ${rate}/mi average`,
  perTruck: (x: string, word: string) => `${x} loads per truck · ${word}`,
  ships: (word: "more than" | "about what" | "less than") => `Ships ${word} it receives`,
  // Page batch P10, item 6: the reload's words are the load sheet's, the town pane's and the map's (logic.tsx reloadLabel).
  reload: (word: "good" | "fair" | "poor") => `Reload: ${word}`,
  whosHere: "Who's here",
  carriers: (word: string) => `Carriers based here: ${word}`,
  locals: (pct: string) => `Shippers hold ${pct} of van loads for locals first`,
  costs: "What it costs to live here",
  insurance: (pct: string, side: "above" | "below" | null) => (side ? `Insurance: ${pct} ${side} the base rate` : "Insurance: at the base rate"),
  yard: (fd: string) => `Yard: ${fd} FD a week per truck past the first`,
  /** R3 (the writer's copy-player1.md): Security, banded, on every card, quiet included. */
  security: (band: SecurityBand) => SECURITY.card[band],
  outbound: "Outbound by trailer",
  seeBoard: "See the board",
  startHere: "Start here",
  boardFooter: "Start here to bid on these.",
  back: "Back",
};

/** The season line (the writer's words; the state is the economy designer's measure, see `seasonState`). */
export const SEASON = {
  thin: (month: string) => `Freight is thin here in ${month}. A new carrier waits.`,
  littleThin: (month: string) => `A little thin in ${month}; the good loads go early.`,
  fine: (month: string) => `Freight is good here in ${month}.`,
  busy: (hub: string, month: string) => `Busy season out of ${hub} in ${month}.`,
};

/** The market's mood (freight.ts marketMood): the writer's copy-player1.md row 13, on the feed and, unchanged, on the hub cards (none there when normal). */
export const MARKET = {
  // Client batch 6 (the writer): it reads rates, the last week's against the four weeks before, as the country line does.
  feed: { booming: "Rates are climbing across the country: the last week cleared well above the four weeks before.", slumping: "Rates are falling across the country: the last week cleared well under the four weeks before.", steady: "Rates across the country are back near the four weeks before." },
  card: { booming: "Freight is booming across the country. Rates are climbing; book what pays.", slumping: "Freight is slumping across the country. Expect thin boards and lower rates for a while." },
};

/** The starter hubs' character lines, their one-line pick (`short`, on the first screen) and default company names; any other hub: no line and no default name. */
export const STARTERS: Record<string, { character: string; short: string; name: string }> = {
  DAL: { character: "The middle of the country. Freight leaves in every direction, and so will you.", short: "The middle. Freight goes every way.", name: "Trinity River Freight" },
  LAX: { character: "The ports, day and night. Plenty of van freight out, crowded, and dear to insure.", short: "Ports, plenty of vans, dear insurance.", name: "Harbor Gate Transport" },
  PHX: { character: "More trucks come in than freight goes out, but locals get first call and living here is cheap.", short: "Cheap to live; locals get first call.", name: "Saguaro Line Freight" },
  CHI: { character: "Where the rails and the interstates meet. Freight to anywhere, most of the year.", short: "Where the rails meet the interstates.", name: "Lakefront Hauling" },
  HOU: { character: "The port and the refineries. Flatbed freight goes out heavy, and the vans keep pace.", short: "Port and refineries. Heavy flatbeds.", name: "Ship Channel Freight" },
  ATL: { character: "The Southeast's crossroads. Most of the region's freight passes through on its way somewhere.", short: "The Southeast's crossroads.", name: "Peachtree Line Freight" },
  EWR: { character: "The ports of New York, next door. Plenty to haul, tight roads, and insurance that knows it.", short: "New York's ports. Tight roads.", name: "Meadowlands Transport" },
  MEM: { character: "The river, the rails and the air freight meet here. Vans leave full, and living here is cheap.", short: "River, rails, air. Cheap to live.", name: "Bluff City Freight" },
  CMH: { character: "A day's drive from half the country. Vans leave full, and the insurance is the gentlest on the list.", short: "A day from half the country.", name: "Scioto Freight Lines" },
  MIA: { character: "The end of the road. Freight arrives by the boatload and leaves thin, so locals keep what there is.", short: "End of the road. Freight leaves thin.", name: "Biscayne Freight" },
};
export const defaultName = (id: string): string => STARTERS[id]?.name ?? "";

export const NAMING = {
  line: (hub: string) => `${hub} it is. Name the company, or keep my name for it.`,
  /** Behind her chevron on the naming screen: what the old line said. */
  lineMore: "Home is where this company stays.",
  field: "Company name",
  howYouStart: "How you start",
  ownerOperator: "Owner-operator",
  ownerOperatorNote: "One leased truck, you driving: the live world's start.",
  smallFleet: "Small fleet",
  smallFleetNote: (fd: string) => `Two used trucks and ${fd} FD: the fleet game, to test.`,
  /** The link from the naming screen to the city's full card. */
  about: (hub: string) => `About ${hub}`,
  start: (hub: string) => `Start at ${hub}`,
  /** The owner's look, two portraits to tap (QA row 9; the writer may reword). */
  you: "You",
  lookM: "This one: a man",
  lookF: "This one: a woman",
  back: "Back",
  opening: "Opening your authority…",
  /** A hub that can't be a home (the engine lets only the starter hubs be one, game.ts joinCompany). */
  notStarter: (hub: string) => `${hub} is a fine place to deliver to, not yet a place to live. The ringed cities are.`,
  /**
   * Under a closed starter hub's card (freight.openMap), after the engine's own words on what opens it: the starters open
   * today (none: the ringed ones).
   */
  startOpen: (open: string[]) => (open.length ? `You can start in ${open.length > 1 ? `${open.slice(0, -1).join(", ")} or ${open.at(-1)}` : open[0]} today.` : "Start in one of the ringed cities for now."),
};

/**
 * A city the map hasn't opened yet (freight.openMap) where a screen would send a truck or buy something: shown as closed
 * with Julia's one line on what opens a city (the city pane, the business picker), or left out of a list of places (the
 * Truck card's Send to, the ways out, the dealer's facility sites, the best markets), the list then saying so.
 */
export const CLOSED = {
  /** What opens a city, in her words: the engine's rule (openMap.ts dailyOpenMap), plainly. */
  opens: "The map opens the next city once the trucks fill the open ones.",
  /** The city pane's run line, in place of Send to. */
  noRun: (hub: string) => `${hub} isn't open yet, so no truck runs there.`,
  /** The business picker's option for a closed city. */
  option: (hub: string) => `${hub} (not open yet)`,
  /** A business's Open or a site's Build button at or near a closed city: its label, and why it is shut. */
  shut: "Not open yet",
  shutWhy: (hub: string) => `${hub} isn't open yet, so nothing opens there. The map opens the next city once the trucks fill the open ones.`,
  /** The business card at a closed city: nothing can be bought or built there. */
  noBusiness: (hub: string) => `${hub} isn't open yet, so nothing opens there, in town or on the interstate nearby.`,
  /** Under a list that leaves the closed cities out (the dealer's facility sites). */
  openOnly: "Open cities only.",
};

export const ARRIVAL = {
  line: (hub: string, share: string) => `This is ${hub}, your home. One leased Workhorse, a dry van, and you driving. The lessor keeps ${share} of every load. Let's find one.`,
  /** A small fleet's arrival (test build): two used trucks of its own, no lessor (the writer, 2026-11-03). */
  lineFleet: (hub: string) => `This is ${hub}, your home. Two used trucks of your own, a van and a reefer, and no lessor's share. Let's find them loads.`,
  showBoard: "Show me the board",
  /** Under the arrival line (the writer's copy-player1.md, row 18). */
  fd: "FD is the game's money: you earn it hauling and spend it running trucks.",
  finding: (hub: string) => `Finding ${hub}…`,
  you: "You",
};

/** Two rates per mile (Jeff, 2026-11-04): loaded, and total over the loaded and empty miles, since an empty mile burns the same fuel; one rate when there are no empty miles. */
const rpms = (rate: string, allIn: string | null): string => (allIn ? `${rate}/mi loaded · ${allIn}/mi total` : `${rate}/mi`);

/** The board, the load and the round (copy-first-ten-minutes.md, S2–S5). */
export const BOARD = {
  rpms,
  /** The board filtered to one poster (Intel's "Their loads on the board"): the chip, its ✕'s accessible name, and none in reach (the writer's strings). */
  fromPoster: (name: string) => `Posted by ${name}`,
  showEvery: "Show every load",
  noneFromPoster: (name: string) => `Nothing from ${name} within reach of this truck. Clear the filter to see every load.`,
  header: (hub: string, n: number, next: string) => `Loads from ${hub} · ${n} · next round ${next}`,
  truck: (n: number, trailer: string) => `Truck ${n} · ${trailer}`,
  line1: (from: string, to: string, miles: string) => `${from} → ${to} · ${miles} mi`,
  line2: (total: string, rate: string, allIn: string | null, dh: number) => `${total} FD · ${rpms(rate, allIn)} · ${dh} mi empty`,
  chipSuggest: (profit: string, rate: string) => `+${profit} FD at ${rate}`,
  /** Jeff, 2026-11-04: "Deliver by" (the delivery appointment, soonest first) is gone; Hot markets puts loads bound for markets where loads outnumber trucks first. */
  sorts: { nearest: "Nearest", pay: "Best pay", hot: "Hot markets" },
  /**
   * The destination's reading on a card, from the Rates table's loads per truck: hot at 1.5, tight at 1.1. Page batch P10,
   * item 6: in the load sheet's form ("Reload at Reno good"), the town, then what the word is about: the market, loads per
   * truck, which the sort "Hot markets", the Rates table and the hub card read with the same words; the reload is the
   * sheet's own measure (reloadOdds), and its own words.
   */
  hotTo: (city: string) => `${city}: market hot`,
  tightTo: (city: string) => `${city}: market tight`,
  noHot: "Nothing in reach is bound for a hot market this round. These go to the tightest first.",
  filter: "Filter",
  destination: "Destination",
  anywhere: "Anywhere",
  /** The destination filter (Jeff, 2026-11-04, as on DAT): a city, a state, a market or a zone. */
  destPlaceholder: "Tampa, FL · Florida · FL · Z3 · Dallas",
  minRpm: "Rate per mile, min",
  maxMiles: "Trip miles, max",
  maxEmpty: "Empty miles, max",
  query: "Commodity or place",
  queryPlaceholder: "produce, Tulsa",
  ratesByHub: "Rates by hub",
  table: "Table",
  busy: (eta: string) => `Your truck is on the road · loads show when it's free · ETA ${eta}`,
  nothing: (trailer: string, maxDh: number, hub: string, next: string) => `Nothing for a ${trailer} within ${maxDh} mi of ${hub} this round · next round ${next}`,
  widen: "Widen the search",
  /** The load card: the miles beside the route, the label under the profit, and the strip's two ends. */
  cardMiles: (miles: string, dh: number, rate: string) => (dh > 0 ? `${miles} mi · ${dh} empty · ${rate}/mi` : `${miles} mi · ${rate}/mi`),
  profitLabel: "FD profit",
  stripPickup: (when: string) => `pick up by ${when}`,
  stripCloses: (when: string) => `closes ${when}`,
  stripDeliver: (when: string) => `deliver by ${when}`,
  stripEmpty: (dh: number) => `${dh} mi empty`,
  stripA11y: (dh: number, pickupBy: string | null, deliverBy: string) => `${dh} mi empty to the pickup, ${pickupBy ? `pick up by ${pickupBy}, ` : ""}deliver by ${deliverBy}`,
  sortLabel: "Sort",
  filterOn: (n: number) => `Filter · ${n}`,
  more: (n: number) => `Show ${n} more`,
  /** When nothing on the board pays the truck: what it is, and what to do. */
  nonePaysTitle: (truck: number) => `Nothing here pays Truck ${truck}`,
  nonePaysBid: (n: number) => `A bid above Book now pays on ${n === 1 ? "1 load" : `${n} loads`}: open it and bid.`,
  nonePaysWait: (hour: string) => `New loads come at ${hour}.`,
  nonePaysMove: "Or move the truck to busier freight:",
};

export const LOAD = {
  back: "Loads",
  // Page batch P85a, item 11: a hot load's mark (Load.hot > 0), on the laptop's table, the phone's cards and the sheet.
  hot: "Hot load",
  route: "Route",
  pickUp: "Pick up",
  deliverBy: "Deliver by",
  miles: "Miles",
  milesValue: (loaded: string, empty: number) => `${loaded} loaded · ${empty} empty`,
  driving: "Driving",
  reloadAt: (dest: string) => `Reload at ${dest}`,
  reloadValue: (word: string, mi: number) => `${word} · about ${mi} mi empty to the next`,
  money: "The money",
  bookNow: "Book now",
  breakEven: "Your break-even",
  profitBook: "Profit at book-now",
  clearsNear: "Usually clears near",
  ceiling: "Ceiling",
  shipper: "Shipper",
  onTime: "On time",
  vetting: "Vetting",
  more: "More about this load",
  commodity: "Commodity",
  cargoValue: "Cargo value",
  tolls: "Tolls",
  none: "none",
  twoLane: "Two-lane",
  season: "Season",
  loadNo: (id: number) => `Load #${id}`,
  bookButton: (rate: string, profit: string) => `Book now · ${rate}/mi · ${profit} FD`,
  bidButton: (profit: string) => `Bid · ${profit} FD`,
  range: (lo: string, hi: string) => `range ${lo}–${hi}`,
  changeBid: "Change bid",
  withdraw: "Withdraw",
  sent: (at: string) => `Sent · in effect ${at}`,
  blocked: (reason: string) => `Not yet: ${reason}.`,
};

export const ROUND = {
  pinned: (rate: string, clears: string, wait: string) => `Your bid · ${rate}/mi · clears ${clears} · in ${wait}`,
  booked: (from: string, to: string, total: string) => `Booked · ${from} → ${to} · ${total} FD`,
  won: (from: string, to: string, rate: string, total: string) => `Won ${from} → ${to} at ${rate}/mi · ${total} FD`,
  nobody: (rate: string) => `Nobody took it this round · your bid ${rate}`,
  ok: "OK",
  bidAgain: "Bid again",
  toastBid: (rate: string, clears: string) => `Bid in at ${rate}/mi. It clears at ${clears}.`,
  toastBooked: "Booked. The truck is on its way.",
  toastWithdrawn: "Bid withdrawn.",
};

/** A truck on the road and a delivery (copy-first-ten-minutes.md, S6–S7). */
export const ROLLING = {
  lane: (from: string, to: string, miles: string) => `${from} → ${to} · ${miles} mi`,
  eta: (when: string) => `ETA ${when}`,
  onTime: "On time",
  late: (h: number) => `Late ${h} h`,
  follow: "Follow",
  tonightSite: (truckStop: boolean, near: string) => `Tonight, as planned: ${truckStop ? "a truck stop" : "a rest area"} near ${near}`,
  tonightShoulder: "No legal stop in reach: the shoulder tonight.",
  /** A load the dispatcher booked, with no legal stop in today's reach (QA, carry-over row 4; the writer's line). */
  tonightDispatcher: "Tonight: your dispatcher picks the stop on the way.",
};

export const DELIVERED = {
  title: (from: string, to: string) => `Delivered ${from} to ${to}`,
  load: "The load",
  fuel: "Fuel",
  tolls: "Tolls",
  /** The writer's DELIVERED.driverOwner (copy-player3.md): the row shows only while the draw leaves the books (drawStays off). */
  driverOwner: "Your draw",
  /** Under "yours" when the owner drove (Jeff, 2026-11-04): the draw stayed with the company. */
  drawNote: (fd: string) => `includes your ${fd} FD draw as the driver, which stays with you`,
  driverHired: (name: string) => `Driver's pay · ${name}`,
  upkeep: "Truck upkeep",
  lessor: (share: string) => `The lessor's ${share}`,
  // token.settlementFee (the director's name, director-eve.md §1): its own line on the pay card, never "burn".
  settlement: (share: string) => `The settlement fee, ${share}`,
  held: "Held toward your own truck (kept)",
  yours: "Yours",
  /** Detention (cfg.detention; the producer's line, for the writer): hours past the free time at a closed dock. */
  detention: (h: number, at: "pickup" | "receiver" | "both") => `Detention · ${h} h ${at === "pickup" ? "at the pickup" : at === "receiver" ? "at the receiver" : "at both docks"}`,
  paid: "Paid",
  today: "today",
  /** How this load is paid, from the settlement's true terms (the writer's copy-player2.md, row 7). */
  paidToday: "Paid today.",
  paidQuick: (pct: string) => `Paid today, less ${pct}.`,
  paidFactor: (rate: string) => `Paid today by the factor, less ${rate}.`,
  due: (date: string) => `Due ${date}.`,
  ok: "OK",
};

/** Money as a ledger (copy-first-ten-minutes.md, S8). */
export const MONEY = {
  title: "Money",
  cash: "Cash",
  cashDays: (n: number) => `Cash, last ${n} days`,
  /** The hold toward your own truck (the writer's copy-player1.md, row 2): a line under Cash, and its note on the first visit. */
  held: "Held toward your truck",
  heldValue: (fd: string) => `Held toward your truck · ${fd} FD in all`,
  /** The writer's copy-player3.md: the hold is the player's own money, counted in full, and why it's a share of each load. */
  heldNote: (holdPct: string) => `Your own money: ${holdPct} of each leased load, so you never pay the deposit as a lump. It counts in full when you buy.`,
  owed: "Owed to you",
  colLoad: "Load",
  colFd: "FD",
  colDue: "Due",
  nothingOwed: "Nothing owed yet. Your first invoice lands here.",
  nothingOwedLease: "On a lease, the lessor pays on delivery. Invoices start with your own truck.",
  week: "This week's costs",
  leaseMin: "Lease minimum",
  insurance: "Insurance",
  yard: "Yard",
  perDiem: "Per diem",
  perDiemValue: (fd: string) => `${fd} FD a day`,
  standing: "Standing",
  miles: (n: string) => `${n} Miles · your standing in the beta`,
  loans: "Loans",
  loansLead: (ltv: string, rate: string, weeks: number, missed: number) => `A loan on a truck you own: up to ${ltv} of its value, ${rate} a week, over ${weeks} weeks. Miss ${missed} payments and the lender takes the truck.`,
  borrowUpTo: (n: number, fd: string) => `Truck ${n}: borrow up to ${fd} FD`,
  borrow: "Borrow",
  loanOwed: (n: number, fd: string) => `Loan on truck ${n}: ${fd} FD owed`,
  missed: (n: number) => `${n} missed`,
  repay: "Repay",
  /** R4 (the director, director-player1.md): the fold starts closed and says the token is later. */
  token: "The token (later)",
  red: (weeks: number, limit: string) => `You're in the red. ${weeks} weekly checks in a row more than ${limit} FD under and the company is wound up.`,
};

/** The debt line on the badge and Money (engineering's, for the writer): the engine's own figures (figures.ts debtCountdown). */
export const DEBT = {
  /** `moves`: what the company can do; a brokerage's are PENDING.debtMovesBroker. */
  line: (cash: string, limit: string, n: number, of: number, day: string, moves = "Get loads moving, sell or park a truck, or put money in.") => `You're ${cash} FD in the red, past the ${limit} FD line. ${n} of ${of} weekly checks in debt; the next is ${day}. ${moves}`,
  count: (n: number, of: number, day: string) => `${n} of ${of} weekly checks in debt; the next is ${day}.`,
  /** R9's badge row (engineering's, for the writer): the figure and the count; its What now? button gives the move. */
  badge: (cash: string, n: number, of: number, day: string) => `You're ${cash} FD in the red: ${n} of ${of} weekly checks in debt; the next is ${day}.`,
};

/** The dispatcher and its two states (copy-first-ten-minutes.md, S9). */
export const DISPATCHER = {
  title: "Your dispatcher",
  switchLabel: "Bid for me while I'm away",
  waiting: "Your first load is your call. After that, your dispatcher can bid while you're away.",
  afterFirst: "From now on your dispatcher bids when you don't. Check the rules before you go.",
  /** R1 (the director, director-player1.md and -player2.md): the choice is the player's; one button turns the dispatcher on. */
  letBid: "Let the dispatcher bid",
  offerFleet: "Two trucks: bid one yourself, or let the dispatcher run both.",
  /** Engineering's draft for the writer: the first time the player runs faster than Day a minute with the dispatcher off. */
  offerSpeed: "At this speed rounds pass while you look away. The dispatcher can bid for you.",
  /** The idle card's reason with no bid order (R1: the card is the prompt). */
  offIdle: "The dispatcher is off, so nobody bids for this truck while you're away.",
  seeDispatcher: "See the dispatcher",
  bidAt: "Bid at break-even plus",
  /** The clearsNear rule (R1's anchor), the writer's; the input and its % follow. */
  bidAtClears: "Bid at what loads usually clear near, plus",
  ceilingSuffix: "% of the ceiling",
  emptyUpTo: "Send the truck empty up to",
  homeAfter: "Head for home after",
  save: "Save",
  moreRules: "More rules",
  floor: "Never below break-even plus",
  bookNow: "Book loads between rounds at break-even plus",
  moveIdle: "Move idle trucks to busier hubs after",
  idleRounds: "idle rounds",
  saved: "Dispatcher saved.",
  defaults: "Dispatcher back to defaults.",
  /** The Truck card and the idle reason while the dispatcher waits for the first bid by hand (S6). */
  waitingCard: (hub: string) => `Waiting at ${hub} · the first load is your call`,
};

/** Julia's caption (specs/first-ten-minutes.md, Layout): her line, then the step's Do. */
/**
 * The first load's tutorial (Jeff, 2026-11-04: a real tutorial, no other menu until the first load is booked). Her beat on
 * Truck, then on Loads: one short line each over the screen it describes, with the real control lit (page.html, data-tut);
 * what she used to say in depth stays behind her chevron (`truckMore`, `loadsMore`). Her register: at most 20 words a line.
 */
export const TUTORIAL = {
  truckTitle: "Your truck",
  loadsTitle: "The board",
  /** On Truck, one line. `fleet`: a small fleet's two owned trucks (test build). */
  truck: (hub: string, share: string, fleet: boolean, _limits = false): string[] => [
    fleet ? `Home is ${hub}: two used trucks of your own, no lessor. A fleet, technically.` : `Home is ${hub}: one leased truck, you driving, the lessor keeps ${share}. Lean. I approve.`,
  ],
  /** Behind her chevron on Truck: the home, the truck card, the dispatcher. */
  // Page batch P4, L6: `limits` (dispatcher.limits shown): no line says the truck moves on its own, so it ends at "Don't let it sit."
  truckMore: (hub: string, share: string, fleet: boolean, limits = false): string[] => [
    fleet
      ? `This is ${hub}, and this is home. Two used trucks of your own, a van and a reefer, and no lessor taking a share. Twice the earning, twice the fuel, twice the things that can break. A fleet, technically. I've seen smaller.`
      : `This is ${hub}, and this is home. The clipboard says one leased Workhorse with a dry van, and you driving it. The lessor holds the paper, does the maintenance and keeps ${share} of every load; the rest is yours. A company of one. Lean. I approve.`,
    `${fleet ? "The cards below are the trucks" : "The card below is the truck"}: where it stands, what it pulls, its condition and fuel, and the driver's hours, which are yours. "Waiting at ${hub}" means no load. A waiting truck earns nothing and costs money anyway${limits ? ". Don't let it sit." : ", so it won't wait long."}`,
    fleet
      ? `Under them sits your dispatcher: the rules the company bids by when you're away. Off until you say so. Bid one load yourself, to learn what a good one looks like, or let the dispatcher run both from the start. The board is under Loads.`
      : `Under it sits your dispatcher: the rules the company bids by when you're away. Off, for now. Your first load is your call, so you learn what a good one looks like before a rule does it for you. The board is under Loads. Let's go.`,
  ],
  showBoard: "Show me the board",
  /** On Loads, one line; `loadsRed` when nothing on the board is green (sitsui.ts boardBeats). */
  loads: (_trailer: string, _r1: string, _r2: string): string[] => ["The big figure is your profit. Tap a green one, then Book now."],
  loadsRed: "Nothing green today. Tap the one nearest green, then Book now. A parked truck pays nobody.",
  /** Behind her chevron on Loads: the cards, the chip, Book now and Bid, the sorts, and what a first load looks like. */
  loadsMore: (trailer: string, r1: string, r2: string): string[] => [
    `The board: every open ${trailer} load within reach of your truck, ${LIVE.windows.enabled ? "the pickups closing soonest first" : "nearest first"}. Each card is one load. The big figure is your profit; beside it, where it loads, where it delivers, the miles and the rate. The bar under it is the trip to scale: dashes for the empty miles, solid for the haul.`,
    `That big figure is the number that matters: your profit at the posted rate, after fuel, tolls, the lessor's share if you have one${LIVE.token.settlementFee?.enabled ? `, the ${pctOf(LIVE.token.settlementFee.share)} settlement fee` : ""}, and those empty miles. Green pays. Red loses money however handsome the rate looks. A grey label names why you can't take that load yet.`,
    `Two ways to take one. Book now pays the posted rate and the load is yours this minute. Bid asks for more and waits for the round, ${r1} or ${r2}; the shipper takes the best bid under its ceiling, so bid too high and you watch someone else haul it.`,
    `${LIVE.windows.enabled ? "Pickup, Nearest and Best pay sort the cards; Pickup, the first, puts the pickups closing soonest on top." : "Nearest and Best pay sort the cards."} Hot markets puts first the loads bound for cities where loads outnumber trucks, which is where the next load finds you instead of the other way round. Filter narrows by destination, empty miles or commodity.`,
    `For a first load: a green figure, few empty miles, and a destination that reloads easily, which the load's page tells you. Tap a card, read the money, then Book now or Bid. I'll be right here. The rest of the game waits behind this one load, so take your time, but not all of it.`,
  ],
  gotIt: "Got it",
  /** A locked tab tapped, and its title while locked. */
  locked: "First, a load. Money, More and the rest open the moment one is yours.",
  lockedTitle: "Opens with your first load",
  /** Once the first load is booked or bid: the caption, once. */
  unlocked: "Yours. Money and More are open now. Watch it on the map; I'll say when it's paid.",
};

export const CAPTION = {
  next: "Next",
  hide: "Hide",
  more: "More",
  /** The director's R2: every step card's soft way out, and how a skipped step reads in the list ("skipped" is engineering's draft). */
  skip: "Skip this step",
  /** UX's (guidance-ux.md section 1): The law's moment on Truck opens the safety record on Company. */
  seeRecord: "See your record",
  skipped: "skipped",
  /** The Julia tab's switch: mutes her tab-and-card lines, not the walkthrough's (iuliia-lines.md; the writer's strings). */
  quiet: "Quiet",
  quietNote: "Mutes Julia's remarks on tabs and cards, in this browser. Her walkthrough steps and What now? stay.",
};

/** The Truck tab (copy-first-ten-minutes.md, S6; copy-audit.md's rewrites). */
export const TRUCK = {
  leased: (share: string) => `leased: the lessor keeps ${share} of every load`,
  secondLease: (share: string, min: string) => `second lease: the lessor keeps ${share} of every load, at least ${min} FD a week`,
  owned: (fd: string) => `owned · worth ${fd} FD`,
  idle: (place: string, next: string) => `Idle at ${place} · next round ${next}`,
  needsYou: "Needs you",
  homeTime: (who: string, until: string) => `On home time: ${who} off until ${until}. Nobody bids for this truck until then.`,
  tired: "A tired driver crashes more, drives slower and loses heart.",
  noLoadsInRange: (trailer: string, maxDh: number, hub: string) => `No ${trailer} loads within ${maxDh} mi of ${hub}, as far as your dispatcher sends a truck empty.`,
  sendEmpty: (hub: string, mi: number) => `Send empty to ${hub} · ${mi} mi`,
  bidByHand: "Bid by hand",
  noDriver: (n: number) => `Truck ${n} has no driver and earns nothing.`,
  hireDriver: "Hire a driver",
  sentEmpty: "The truck is heading out empty.",
  today: "Today",
  /** R9: a tired driver's card once Send home when idle is tapped (the UX spec's line). */
  goingHome: (mi: number) => `Going home when idle · ${mi.toLocaleString("en-US")} mi`,
  goingHomeToast: "The truck heads home after this load.",
  sendHomeWhenIdle: "Send home when idle",
};

/** The feed (the ticker on a laptop, "Today" on the Truck tab): copy-first-ten-minutes.md, S5, S7, S8. */
export const FEED = {
  /** A book-now, not a bid (the writer's copy-player3.md): "Won … your bid" read wrong for a load booked outright. */
  booked: (from: string, to: string, miles: number, rate: string) => `Booked at book-now: ${from} to ${to}, ${miles.toLocaleString("en-US")} mi at ${rate}/mi.`,
  won: (from: string, to: string, miles: number, rate: string, mine: boolean) => `Won ${from} to ${to}, ${miles.toLocaleString("en-US")} mi at ${rate}/mi, ${mine ? "your bid" : "your dispatcher's bid"}.`,
  lost: (from: string, to: string, rate: string, winning: string | null) => `Lost ${from} to ${to} at ${rate}/mi: ${winning !== null ? `it went for ${winning}/mi` : "nobody took it this round"}.`,
  /** QA's rows 2/4 replay: it named three of the five deductions; now it names them as a whole (engineering's words, for the writer). */
  delivered: (from: string, to: string, total: string, yours: string, paid: string, held: boolean) => `Delivered ${from} to ${to}: ${total} FD, ${yours} FD yours after costs${held ? " and the hold" : ""}. ${paid}`,
  woundUp: "The company is wound up: the trucks are sold, and you start again on a lease.",
  firstLoad: (r1: string, r2: string) => `The first load is your call. Bids clear at ${r1} and ${r2}.`,
  watching: (r1: string, r2: string) => `Your dispatcher is watching the board. Bids clear at ${r1} and ${r2}.`,
  off: (r1: string, r2: string) => `Your dispatcher is off. Bids clear at ${r1} and ${r2}.`,
  /** Under the two toasts on screen: how many more came and went while they showed. */
  toastsMore: (n: number) => `+${n} more`,
  /** The test clock stopped for a truck that sits with nothing planned (logic.tsx pauseForIdle): the truck's own idle line. */
  pausedIdle: (line: string) => `Paused. ${line}.`,
};

/**
 * The top strip's red count, a button (Jeff, 2026-11-02): one tap opens what's waiting, or a short list of it. R9 (the
 * writer's copy-player2.md and the UX spec's lines; engineering's where neither had one, for the writer's review): every
 * row is a line and its action.
 */
export const NEEDS = {
  title: "Needs you",
  badge: (n: number) => `Needs you: ${n}. Open it`,
  idle: (truck: string, hub: string, idle: string) => `${truck} idle ${idle} at ${hub}`,
  /** The writer's needs.tired. */
  tired: (who: string, days: number) => `${who} ${who === "You" ? "have" : "has"} been out ${days} days and ${who === "You" ? "are" : "is"} tired.`,
  sendHome: "Send home",
  sendHomeWhenIdle: "Send home when idle",
  /** The UX spec's line. */
  tender: (from: string, to: string, lapses: string) => `Tender ${from} → ${to} · lapses ${lapses}`,
  accept: "Accept",
  seeTender: "See the tender",
  offer: (from: string, to: string, perWeek: number) => `Contract offer: ${from} → ${to}, ${perWeek} ${perWeek === 1 ? "load" : "loads"} a week`,
  seeOffer: "See the offer",
  result: (won: boolean) => (won ? "Your bid won: the result" : "Your bid's result is in"),
  seeResult: "See the result",
  /** R16 (the writer's copy-player4.md needs.notice): an unhappy driver on notice. */
  notice: (name: string, date: string) => `${name} leaves ${date} unless you raise pay.`,
  noticeButton: "Raise pay",
  /** The UX spec's line: what an empty seat costs while it waits. */
  noDriver: (n: number, fd: string) => `Truck ${n} has no driver and costs ${fd} FD a day standing still.`,
  hire: "Hire",
  hireDispatcher: "Hire a dispatcher",
  /** The writer's needs.truckDown. */
  truckDown: (n: number, place: string, when: string) => `Truck ${n} is broken down at ${place}: back on the road ${when}.`,
  seeTruck: "See the truck",
  /** The writer's needs.rebuildDue. */
  rebuildDue: (n: number, pct: string) => `Truck ${n} is worn to ${pct} condition: a rebuild would reset it.`,
  rebuild: (fd: string) => `Rebuild · ${fd} FD`,
  defects: (n: number, defects: number) => `Truck ${n} is carrying ${defects === 1 ? "a defect" : `${defects} defects`}: ${defects === 1 ? "it raises" : "they raise"} the odds of a crash and a breakdown, and an inspection will find ${defects === 1 ? "it" : "them"}.`,
  fix: (fd: string) => `Fix · ${fd} FD`,
  whatNow: "What now?",
  /** R22 (the writer's copy-player5.md needs.stuck, needs.stuckPays): the moment a truck is idle with nothing to take. */
  stuck: (n: number, place: string, reason: string) => `Truck ${n} is idle at ${place}. ${reason.replace(/\.?$/, ".")}`,
  stuckPays: (n: number, place: string) => `Truck ${n} is idle at ${place}: nothing in reach pays.`,
  waysOut: "See the ways out",
};

/**
 * R18 (the writer's copy-player4.md): the compliance page's lines, R6's season risk for each option, and the safety
 * record's steps as Needs-you items (the director: a revocation is never the first news).
 */
export const POLICY = {
  lead: "Every setting except Legal breaks the law. Inspections and audits catch up with the record.",
  hos: {
    legal: "The legal limit. Nothing here for an inspector to fine.",
    hot: "Falsified logs on rush loads. Fines when inspected; tired drivers crash more.",
    always: "Falsified logs on every trip. Fines, out-of-service orders, an audit, and tired drivers who crash.",
  },
  speed: {
    legal: (avg: number) => `A legal truck averages about ${avg} mph over a trip, towns and grades included.`,
    hot: "Speeding on rush loads: tickets, and crashes are deadlier.",
    always: (avg: number, fast: number) => `A legal trip averages ${avg}. Averaging ${fast} means running well over the limit on every open road.`,
  },
  maintDeferred: "Defects build up: inspectors park the truck, and it breaks down more.",
  confirm: {
    hosAlways: "Over a season, an owner-operator running this loses more than an honest twin earns; a fleet, three quarters. Nearly every one loses its authority.",
    hosHot: "A gamble on every rush load: any inspection can find the falsified logs.",
    speedAlways: "Over a season: about a seventh poorer for an owner-operator, a third for a fleet, mostly from crashes.",
    speedHot: "Every rush load risks a ticket, and any crash is deadlier.",
    maintDeferred: "Over a season: about a fifth poorer, from breakdowns and days out of service.",
  },
  /** Engineering's, for the confirm card's "does": the options being switched on, in the page's own option names. */
  does: (parts: string[]) => `Sets ${parts.join(", ")}.`,
  /** Under the choices: where they show, and who else picks from them (policyOthers). */
  record: "What inspectors find, and what a crash turns up, goes on the record above.",
  others: {
    /** A world of the game's companies (population.humansOnly off): the rule bots, in a shared world or a test world. */
    game: "The AI companies choose from the same options.",
    /**
     * A test world under population.humansOnly with stand-ins in it or coming: each stand-in is an honest carrier, on legal
     * hours, legal speed and full maintenance whatever its conduct draw (agents ruleBots.ts, the stand-in's persona).
     */
    standIns: "The stand-in companies choose from the same options, and all of them keep to the law.",
    /** A world of people's companies with none run by the game (the shared world under population.humansOnly). */
    people: "Every other company here is a person's, choosing from the same options.",
    /** A test world under population.humansOnly that opens with no stand-ins and adds none: no other company picks from them. */
    none: "No stand-ins come to this test world and the game runs no company here, so nobody else picks from these.",
  },
};
/** Who else picks from the safety options: the game's companies; in a world of people's companies, people where there are no stand-ins (the shared world), the stand-ins in a test world, and nobody in a test world none ever come to. */
type StandInRules = { population: { humansOnly: { standIns: number; standInsPerMonth: number; standInsCap: number } } };
const whole = (x: number): string => Math.round(x).toLocaleString("en-US");
/** How a test world's stand-ins grow (population.humansOnly): how many arrive each game month and the most the game runs; null while none arrive. */
function standInsGrowth(cfg: StandInRules): { perMonth: string; cap: string } | null {
  const k = cfg.population.humansOnly;
  return k.standInsPerMonth > 0 ? { perMonth: whole(k.standInsPerMonth), cap: whole(k.standInsCap) } : null;
}
/**
 * A test world's stand-ins counted in a sentence: the opening count, then `phrase` (what they are, up to the clause's end);
 * while more arrive each game month (standInsPerMonth above 0), how many a month and the most the game runs, in brackets.
 * With none arriving, the count and the phrase alone. Every line that says how many stand-ins there are reads this or
 * standInsArrive.
 */
export function standInsSaid(cfg: StandInRules, phrase: string): string {
  const g = standInsGrowth(cfg);
  return `${whole(cfg.population.humansOnly.standIns)} ${phrase}${g ? ` at first (${g.perMonth} more each game month, up to ${g.cap})` : ""}`;
}
/** The same growth as a sentence of its own, after a line that names the opening count; empty while none arrive. */
export function standInsArrive(cfg: StandInRules): string {
  const g = standInsGrowth(cfg);
  return g ? ` ${g.perMonth} more arrive each game month, up to ${g.cap}.` : "";
}

/** What sets the trucks a city the map opens its next city at (engine openMap.ts mapTrucksPerHub). */
type MapRules = { freight: { openMap: { trucksPerHub: number } }; population: { humansOnly: { enabled: boolean; testTrucksPerHub: number | null } } };
/**
 * The trucks a city, on average, the open cities must hold before the map opens the next (freight.openMap): the shared
 * world's figure (trucksPerHub), and a test world's (population.humansOnly.testTrucksPerHub) where it is set and differs;
 * null for a test world that reads the shared figure.
 */
export function mapTrucksPerHub(cfg: MapRules): { shared: number; test: number | null } {
  const k = cfg.population.humansOnly;
  const shared = cfg.freight.openMap.trucksPerHub;
  const test = k.enabled && k.testTrucksPerHub !== null && k.testTrucksPerHub !== shared ? k.testTrucksPerHub : null;
  return { shared, test };
}
/**
 * mapTrucksPerHub in a sentence: the shared world's figure, then `unit` ("trucks", or "" where the sentence names them),
 * and a test world's figure in brackets where it has its own: "25 trucks (15 in a test world)".
 */
export function mapTrucksSaid(cfg: MapRules, unit = ""): string {
  const m = mapTrucksPerHub(cfg);
  return `${whole(m.shared)}${unit ? ` ${unit}` : ""}${m.test !== null ? ` (${whole(m.test)} in a test world)` : ""}`;
}

export const policyOthers = (w: { cfg: StandInRules & { population: { humansOnly: { enabled: boolean } } }; standIns?: unknown; companies?: readonly { human: boolean }[] }): string => {
  const k = w.cfg.population.humansOnly;
  if (!k.enabled) return POLICY.others.game;
  if (!w.standIns) return POLICY.others.people;
  // A test world whose stand-ins never come (none at the opening, none a month) and none in it now: no one else picks.
  const none = k.standIns <= 0 && k.standInsPerMonth <= 0 && !(w.companies ?? []).some((c) => !c.human);
  return none ? POLICY.others.none : POLICY.others.standIns;
};
export const SAFETY_NEWS = {
  auditDue: (date: string) => `An auditor reviews your record on ${date}.`,
  /** The audit's why (the writer's: alerts are the record's current ones). */
  auditWhy: (n: number) => `${n} safety alert${n === 1 ? "" : "s"} on your record.`,
  auditResult: (rating: string) => `Audit: ${rating}.`,
  consequence: { conditional: "Strict-vetting brokers won't load you, and your insurance rises.", unsatisfactory: "Most brokers won't load you. A second Unsatisfactory revokes your authority." },
  /** An alert before its audit has a date (the writer's). */
  alert: (areas: string, days: number | null) => `Safety alert: ${areas}. An auditor will review your record${days ? ` within ${days} days` : ""}.`,
  /** The items' button (the writer's): each opens the safety card. */
  button: "Your safety record",
  /** Under Unsatisfactory while the revocation date stands (the writer's). */
  revokes: (date: string) => `Your authority is revoked on ${date} unless the follow-up audit clears you.`,
};

/** Step 9 when the used lot can't serve it (Jeff, 2026-11-02: the step reads the gap). The producer's draft; the writer will word it. */
export const STEP9 = {
  loanNow: (need: string) => `A new rig on a loan needs ${need} FD now, and you have it. Buy on a loan at the Dealer.`,
  /** A carrier's listing the company can buy now (QA's step-9 replay; the writer's string). */
  listing: (what: string, ask: string) => `Another carrier is selling a ${what} for ${ask} FD, and you have the cash. It's at the Dealer.`,
  gap: (need: string, have: string, dep: string, when: string) => `A new rig on a loan needs ${need} FD now; you have ${have} FD${dep}. The used lot restocks ${when}. A few more loads close it.`,
  withDeposit: ", counting your deposit",
  /** No new rig left this month and nothing used to buy (QA's step-9 replay). The producer's style; the writer will word it. */
  none: (when: string) => `The factory has no new rigs left this month, and the used lot restocks ${when}. Keep hauling until then.`,
};

/** Finance (specs/finance.md, the writer's specs/finance-strings.md): every string on the panel and Money's link rows. */
export const FINANCE = {
  title: "Finance",
  sent: (at: string) => `Sent · in effect ${at}`,
  // Money's two link rows.
  linkPaid: (state: string) => `Getting paid: ${state} ›`,
  linkLoans: (owed: string, weekly: string) => `Loans: ${owed} FD owed · ${weekly} FD a week ›`,
  /** The writer's (copy-player2.md R7, money.loansOnOrder). */
  linkLoansOnOrder: (owed: string, n: number, weekly: string) => `Loans: ${owed} FD owed, for ${n} truck${n === 1 ? "" : "s"} on order · ${weekly} FD a week ›`,
  linkNoLoans: "Loans: none ›",
  stateNet: (days: number) => `Net ${days}`,
  stateQuick: "Quick pay",
  /** On the lessor's truck, as the Finance card's header says (QA's Finance replay; the writer's string). */
  stateLessor: "On delivery, by the lessor",
  stateContract: (date: string) => `Factoring until ${date}`,
  // Card 1: before your first truck.
  firstTitle: "Before your first truck",
  firstLead: "On your own truck, shippers pay later and costs come now. Have a month of costs in cash.",
  firstMonth: "Running one truck, a month",
  firstMonthValue: (fd: string) => `${fd} FD`,
  firstPays: "Shippers pay you",
  firstPaysValue: (days: number) => `${days} days after delivery`,
  firstDeposit: "Your lease deposit",
  firstDepositValue: (fd: string) => `${fd} FD · counts toward the truck`,
  firstCash: "Your cash",
  firstEnough: "You have the month.",
  firstShort: (short: string) => `You're ${short} FD short of a month. Quick pay or factoring would close it; both cost.`,
  firstDealer: "Go to the Dealer",
  // Card 2: getting paid.
  paidTitle: "Getting paid",
  headNet: (days: number) => `Net ${days}: paid ${days} days after each delivery.`,
  headQuick: (pct: string) => `Quick pay: paid on delivery, ${pct} off each load.`,
  headContract: (rate: string, date: string) => `Factoring: paid on delivery, ${rate} off every load, until ${date}.`,
  headLeased: "On the lessor's truck you're paid the day you deliver.",
  leasedNote: "Opens with your first truck of your own.",
  rowNet: (days: number) => `Net ${days}`,
  rowNet2: (days: number) => `Paid ${days} days after delivery`,
  rowNet3: "Costs nothing",
  rowNet4: (fd: string, date: string) => `Your next payment: ${fd} FD on ${date}`,
  rowQuick: "Quick pay",
  rowQuick2: "Paid on delivery",
  rowQuick3: (pct: string) => `${pct} of each load · change back any time`,
  rowAvg: (fd: string) => `On your average load: ${fd} FD`,
  rowFactor: "Factoring",
  rowFactor2: "Paid on delivery, every load, every truck",
  rowFactor3: (rate: string, months: number) => `${rate} of each load · ${months} months · no early exit`,
  rowFactor4: (fd: string, month: string) => `On your average load: ${fd} FD · about ${month} FD a month`,
  whatQuick: (pct: string) => `Quick pay: each load is paid on delivery, less ${pct}. No contract; stop any time.`,
  whatFactor: (months: number) => `Factoring: an outside company pays every invoice on delivery and keeps a share. A contract, ${months} game months.`,
  risk: "Both cost on every load. On a thin load, the fee can be the whole profit.",
  sheetTitle: "Sign a factoring contract",
  sheetRate: "Rate",
  sheetRateValue: (rate: string, date: string) => `${rate} of every load, fixed until ${date}`,
  sheetSetBy: "Set by",
  sheetSetByValue: (n: number) => `your ${n} truck${n === 1 ? "" : "s"}`,
  sheetCovers: "Covers",
  sheetCoversValue: "every truck you run, new ones too",
  sheetRuns: "Runs",
  sheetRunsValue: (start: string, end: string, months: number) => `${start} to ${end} (${months} months)`,
  sheetLeaving: "Leaving early",
  sheetLeavingValue: "not possible",
  sheetQuick: "Quick pay",
  sheetQuickValue: "closed until it ends",
  sheetAvg: "On your average load",
  sheetSign: (months: number) => `Sign for ${months} months`,
  notNow: "Not now",
  daysLeft: (n: number) => `${n} days left`,
  soFar: (fees: string, loads: string) => `Paid so far under this contract: ${fees} FD in fees on ${loads} FD of loads`,
  whenEnds: "When it ends",
  segRenew: "Renew",
  segNet: (days: number) => `Net ${days}`,
  segQuick: "Quick pay",
  underRenew: (rate: string, n: number) => `It renews at the rate your fleet sets that day: ${rate} at ${n} truck${n === 1 ? "" : "s"}.`,
  underNet: (days: number, date: string) => `Then Net ${days} from ${date}.`,
  underQuick: (date: string) => `Then quick pay from ${date}.`,
  exLeased: "Leased trucks: the lessor still pays on delivery, no fee.",
  exPlayers: (days: number, n: number, fd: string) => `Loads for player shippers wait ${days} days even under contract: ${n} load${n === 1 ? "" : "s"}, ${fd} FD.`,
  foldRates: "Your rate by fleet size",
  foldRow: (n: number, rate: string) => `${n} truck${n === 1 ? "" : "s"} · ${rate}`,
  you: "you",
  brokerHead: (rate: string) => `Factoring: ${rate} of each load, flat.`,
  brokerBond: (owed: string, bond: string) => `Owed to carriers: ${owed} of your ${bond} FD bond`,
  brokerNote: "Factoring doesn't raise what you may owe carriers.",
  // Card 3: credit.
  creditTitle: "Credit",
  creditScore: (score: number, band: string) => `Credit ${score} of 100 · band ${band} (A is best, E worst)`,
  creditGets: (down: string, rate: string, n: number) => `Truck loans: ${down} down · ${rate} a week · up to ${n} loans at once`,
  creditMoves: "What moves it",
  creditOnTime: "Loads paid on time",
  creditAge: "Licence age",
  creditAgeValue: (days: number, years: number) => `${days} days of ${years} years`,
  creditClaims: "Claims on record",
  loanRow: (n: number, kind: string, owed: string, weekly: string, weeks: number) => `Truck ${n} · ${kind} · ${owed} FD owed · ${weekly} FD a week · ${weeks} weeks left`,
  /** Engineering's draft for the writer: a purchase loan on a truck not yet delivered. */
  loanRowOnOrder: (kind: string, owed: string, weekly: string, weeks: number) => `On order · ${kind} · ${owed} FD owed · ${weekly} FD a week · ${weeks} weeks left`,
  loanPurchase: "purchase loan",
  loanEquipment: "loan",
  missed: (n: number, all: number) => `${n} payment missed. ${all} in all and the lender takes the truck.`,
  payOff: (fd: string) => `Pay off · ${fd} FD`,
  youHave: (fd: string) => `You have ${fd} FD`,
  borrowRow: (n: number, fd: string, rate: string, weeks: number) => `Truck ${n} · up to ${fd} FD at ${rate} a week over ${weeks} weeks`,
  /** The writer's (copy-player2.md R7): a truck already pledged says so, with no button. */
  borrowNone: (n: number) => `Truck ${n} can't carry a loan: it's already borrowed against.`,
  borrow: "Borrow",
  borrowTitle: (n: number) => `Borrow against truck ${n}`,
  borrowGet: "You get",
  borrowWeekly: "Weekly payment",
  borrowWeeklyValue: (fd: string, weeks: number) => `${fd} FD for ${weeks} weeks`,
  borrowRepo: (n: number) => `Miss ${n} and the lender takes the truck`,
  borrowGo: (fd: string) => `Borrow ${fd} FD`,
  leaseRow: (n: number, share: string, min: string, deposit: string) => `Truck ${n} · leased · ${share} of every load, at least ${min} FD a week · ${deposit} FD deposit held`,
  leasesAt: "Leases are taken at the Dealer.",
  stateADeposit: (fd: string) => `Your lease deposit: ${fd} FD counts toward your first truck.`,
  noLoans: "No loans.",
  noLeases: "No leases.",
  // Card 4: staking (the tier rows go with the lever, when the lock discounts switch on).
  stakeTitle: "Staking",
  stakeBelow: (n: number, fd: string, to: number) => `Staking: needed past ${n} trucks (${fd} FD to run up to ${to}).`,
  /** When the yard binds before the stake's count (the gamer: 20,000 FD "to run up to 10" while the yard held 5): no count the yard won't allow. */
  stakeBelowYard: (n: number, fd: string, yard: number) => `Staking: needed past ${n} trucks (${fd} FD for the next tier), but your yard caps you at ${yard} until you buy more space.`,
  stakeMay: (n: number, run: number) => `You may run ${n} trucks · you run ${run}`,
  stakeTo: (n: number, fd: string) => `To run ${n}: stake ${fd} FD`,
  stakeDiscount: (pct: string) => `Discount now: ${pct}`,
  stakeField: "FD to stake",
  stake: "Stake",
  unstake: (days: number) => `Unstake (back in ${days === 1 ? "1 day" : `${days} days`})`,
  unstakeNow: (pct: string) => `Unstake now (${pct} back now, the rest gone for good)`,
  unstakeTitle: "Unstake now?",
  unstakeBack: "You get back",
  unstakeBurned: "Gone for good",
  unstakeGo: "Unstake now",
  keepIt: "Keep it",
  later: "Later",
  laterLine: "Discounts for locking FD come with lock terms, later in the beta.",
  // Julia on Finance: one line, never over a card's figures; no joke in any.
  iuliiaA: "Before you buy, read the first card. On your own truck the money waits; the costs don't.",
  iuliiaB: "Your truck, your paper. Choose how you're paid before the month chooses for you.",
  iuliiaBroker: "You factor at a flat rate now. Your carriers still expect their money on time.",
  iuliiaSigned: (date: string) => `Signed. Every truck, every invoice, until ${date}. A bigger fleet renews cheaper.`,
  iuliiaEnding: (date: string) => `Your contract ends on ${date}. Renew, or choose how you're paid after it.`,
  // Cash ahead: the next 30 days as one picture (figures.ts cashPath, the net-30 warning's own walk).
  aheadTitle: "Cash ahead",
  aheadLow: (days: number) => `Lowest in ${days} days`,
  aheadNow: (fd: string) => `Now ${fd} FD`,
  aheadToday: "Today",
  aheadAssume: (fd: string) => `Assumes ${fd} FD a day on the road, the weekly bills as they stand, no new loads.`,
  aheadAssumePaid: (fd: string, paid: string) => `Assumes ${fd} FD a day on the road, ${paid} FD a day paid on delivery at your recent pace, and the weekly bills as they stand.`,
  aheadAssumeBills: "Assumes the weekly bills as they stand and no new loads.",
  aheadAssumeBroker: "Assumes only your books: invoices in, carrier pay out, no new loads.",
  aheadEnds: (fd: string) => `${fd} FD at day's end`,
  aheadQuiet: "Only the road's costs.",
  aheadSee: "See it day by day",
  aheadChart: (low: string, date: string) => `Cash over the next 30 days, lowest ${low} FD on ${date}. Arrow keys move the day.`,
  flow: { invoice: "invoice", reserve: "from the Reserve", running: "on the road", delivered: "paid on delivery", check: "weekly check", loans: "loan payments", fuelTax: "fuel tax", carriers: "carrier pay" } as Record<string, string>,
  // What can be done, with today's figures.
  movesTitle: "What you can do",
  moveCash: (n: number, fd: string) => `Cash ${n === 1 ? "an invoice" : `${n} invoices`} · +${fd} FD`,
  moveCashSub: (fee: string) => `today, ${fee} FD in fees`,
  moveCashFees: (fee: string) => `after ${fee} FD in fees`,
  moveBorrow: (fd: string, n: number) => `Borrow ${fd} FD on Truck ${n}`,
  moveBorrowSub: (weekly: string, weeks: number) => `${weekly} FD a week for ${weeks} weeks`,
  moveReserve: (fd: string) => `Withdraw ${fd} FD from the Reserve`,
  moveReserveSub: (day: string) => `in cash ${day}`,
  moveNone: "Nothing to cash, borrow or withdraw today.",
  moveCureSub: (day: string) => `before the weekly check, ${day}`,
  // Getting paid: the choices as cards.
  payWait: (days: number) => `Wait ${days} days`,
  payQuick: "Quick pay",
  payFactor: "Factoring",
  payAll: "all of it, no fee",
  payFee: (fd: string) => `${fd} FD fee`,
  payPerLoad: "on your average load",
  payShare: (pct: string) => `${pct} of each load`,
  inForce: "In force",
  payChoose: "Choose",
  termsFold: "The terms",
  // Credit as a gauge.
  creditBig: (score: number, band: string) => `${band} · ${score}`,
  creditToNext: (pts: number, band: string) => `${pts} point${pts === 1 ? "" : "s"} to ${band}`,
  creditTop: "The best band there is.",
  creditOpens: "Opens",
  creditNext: "Next",
  nextClaim: (pts: number, date: string) => `A claim comes off on ${date}: +${pts}.`,
  nextCover: (pts: number, fd: string) => `Hold ${fd} FD more in cash, stake or the Reserve against what you owe: +${pts}.`,
  nextRecord: (pts: number) => `Pay what you owe on its day: up to +${pts}.`,
  nextAge: (pts: string) => `Each year your licence ages: +${pts}.`,
  // Loans as cards.
  loansTitle: "Loans",
  loanHead: (n: number | null, kind: string) => (n === null ? `On order · ${kind}` : `Truck ${n} · ${kind}`),
  loanOwed: (fd: string) => `${fd} FD owed`,
  loanPaid: (paid: string, of: string, weeks: number) => `${paid} of ${of} FD paid · ${weeks} weeks left`,
  loanNext: (fd: string, date: string) => `Next payment ${fd} FD · ${date}`,
  leasesFold: (n: number) => `Leases · ${n}`,
  payOffFold: "What paying it off does",
  stakeQuiet: (n: number, run: number) => `Staking · you may run ${n} trucks, you run ${run}`,
};

/** Intel (specs/intel-ux.md; UX's placeholder strings until the writer's land). Never a cash figure (specs/intel.md, row 1). */
export const INTEL = {
  title: "Intel",
  header: (n: number) => `Intel · ${n.toLocaleString("en-US")} companies`,
  howOthers: "How others see you",
  find: "Find a company",
  myHub: "My hub",
  hub: "Hub ▾",
  anyHub: "Any hub",
  players: "Players",
  brokers: "Brokers",
  sortBy: "Sort by",
  sortMiles: "Miles",
  sortTrucks: "Trucks",
  sortMonth: "Last month",
  player: "Player",
  broker: "Broker",
  carrier: "Carrier",
  ai: "AI",
  line2: (hub: string, trucks: number, miles: string) => `${hub} · ${trucks} truck${trucks === 1 ? "" : "s"} · ${miles} Miles`,
  line2Broker: (hub: string, credit: string) => `${hub} · broker · credit ${credit}`,
  more: (n: number) => `Show ${n} more`,
  noneAt: (who: "brokers" | "players" | "companies", hub: string) => `No ${who} at ${hub}.`,
  noneCalled: (q: string) => `Nobody called "${q}".`,
  none: "No companies.",
  clear: "Clear filters",
  back: "Back",
  home: (hub: string) => `Home: ${hub}`,
  authority: "Authority",
  authorityValue: (age: string, status: string) => `${age} · ${status}`,
  revokedBefore: (n: number) => (n > 1 ? `revoked ${n} times before` : "revoked once before"),
  ageDays: (n: number) => `${n} day${n === 1 ? "" : "s"}`,
  ageMonths: (n: number) => `${n} month${n === 1 ? "" : "s"}`,
  ageYears: (n: number) => `${n} year${n === 1 ? "" : "s"}`,
  running: "Running",
  runningValue: (trucks: number, trailers: number, byType: string, drivers: number) => `${trucks} truck${trucks === 1 ? "" : "s"} · ${trailers} trailer${trailers === 1 ? "" : "s"}${byType ? ` (${byType})` : ""} · ${drivers} driver${drivers === 1 ? "" : "s"}`,
  /** The Running row's facilities line: only the kinds it has, counts never values (fences and chop shops are the Back Lot's, never shown). */
  facilityKind: { yard: "yard", shop: "repair shop", truckStop: "truck stop", fuelStation: "fuel station", dealership: "dealership", warehouse: "warehouse", coldStorage: "cold storage", factory: "factory" } as Record<string, string>,
  facilityCount: (n: number, kind: string) => `${n} ${kind}`,
  theirLoads: "Their loads on the board ›",
  milesSeason: "Miles this season",
  milesValue: (miles: string, rank: number, of: number) => `${miles} · #${rank} of ${of.toLocaleString("en-US")}`,
  pastSeasons: "Past seasons",
  pastRow: (n: number, miles: string, rank: number) => `Season ${n} · ${miles} · #${rank}`,
  lastMonth: "Last month",
  lastMonthValue: (fd: string, loads: number, onTime: string) => `Revenue ${fd} FD · ${loads} load${loads === 1 ? "" : "s"}${loads ? ` · ${onTime} on time` : ""}`,
  firstMonth: "First month: no record yet",
  safety: "Safety",
  insurance: "Insurance",
  insClean: "Clean",
  insSurcharged: "Surcharged",
  insHeavy: "Heavily surcharged",
  credit: "Credit",
  creditValue: (band: string) => `${band} (A is best, E worst)`,
  brokerLine: (band: string, bonded: boolean, vetting: string) => `Credit ${band}${bonded ? " · Bonded" : ""} · ${vetting} vetting`,
  bondedVetting: (bonded: boolean, vetting: string) => `${bonded ? "Bonded · " : ""}${vetting} vetting`,
  ownCredit: (band: string, down: string, rate: string, n: number) => `At ${band}: truck loans ${down} down at ${rate} a week, up to ${n} at once`,
  ownSafety: (tier: string, reason: string) => `${tier}-vetting brokers won't load you yet: ${reason}.`,
  ownSafetyClear: "No broker's vetting turns you away.",
  ownInsurance: (pct: string) => `Your premium is ${pct} over a clean record's.`,
  ownInsuranceClean: "Your premium is a clean record's.",
  /** No safety rating yet (a new authority): what that costs, so it doesn't read against "Clean" above (the writer's line). */
  ownInsuranceUnrated: (pct: string) => `No safety rating yet: your premium is ${pct} over a rated, clean record's.`,
  fullBooks: "Your full books ›",
  everyCompany: "Every company, by Miles ›",
  whoHere: "See who's here ›",
  netWorth: "Net worth",
  privateWorth: "Private: only you see this.",
  lostTo: (name: string, rate: string) => `${name} got it at ${rate}/mi ›`,
  /** Julia's one line on the first visit to Intel (iuliia-lines.md), in the caption strip. */
  iuliia: "Three outfits your size to beat this week. Swap any of them. Nobody's cash is here, yours included.",
};

/** The Dealer's buy controls (QA's Finance replay): a disabled button always says why; a loan shows its numbers first (the writer's strings). */
export const DEALER = {
  /** The writer's (copy-player2.md R7): each offer says when it delivers. newLead's cause is for the economy to confirm.
   * Client batch 7 (QA: one word for one event): an order's day is "ready" everywhere, the copy files' every date. */
  deliversToday: "Ready today",
  arrives: (date: string) => `Ordered today: ready ${date}`,
  newLead: (n: number) => `New trucks are ready ${n} days after you order them: the factory is behind on orders.`,
  onLoan: "Buy on a loan ›",
  loanTitle: (what: string) => `Buy ${what} on a purchase loan`,
  price: "Price",
  tax: "Sales tax",
  down: "Down payment",
  loan: "Amount borrowed",
  stake: "Loan stake",
  stakeValue: (fd: string) => `${fd} FD, locked until the loan is repaid`,
  weekly: "Weekly payment",
  // The test players of 2026-12-21 (Dealer 426, Finance 425, then 423): the interest is on what's still owed, so each payment
  // is a little less than the one before; the figure is the first week's, said so once.
  weeklyValue: (fd: string, weeks: number, rate: string) => `${fd} FD the first week, a little less each week after as what's owed falls · ${weeks} weeks · ${rate} a week on what's owed`,
  deposit: "Your lease deposit",
  depositValue: (fd: string) => `${fd} FD, counted toward the price`,
  now: "Cash needed now",
  buyLoan: (fd: string) => `Buy on a loan · ${fd} FD now`,
  missed: (n: number) => `Miss ${n} payments and the lender takes the truck.`,
  cancel: "Not now",
  whyCash: (have: string, need: string, dep = "") => `You have ${have} FD${dep}. It costs ${need} FD with tax.`,
  whyAsk: (have: string, ask: string) => `You have ${have} FD. The seller asks ${ask} FD.`,
  whyLoan: (need: string, have: string, dep = "") => `A loan needs ${need} FD now: down payment, stake and tax. You have ${have} FD${dep}.`,
  whyLoans: (n: number) => `The lender carries at most ${n} loans at your credit.`,
  whyLotEmpty: "The used lot is empty this week.",
  whySupply: "The factory has none left this month.",
  whyYard: "No room in your yard for another trailer.",
  withDeposit: ", counting your deposit",
};

/**
 * Julia by tab and card (the writer's iuliia-lines.md): one line per screen at a time, on a first visit in a sitting or
 * a named change there; variants rotate. Keys are `screen:trigger`. Finance's and Intel's own lines live with their blocks.
 */
export const IULIIA_SAY: Record<string, readonly string[]> = {
  // First entry: the hub screen.
  "hub:ringed": ["One of the three starting hubs with the most freight right now. Read the costs before the character.", "Ringed for a reason: freight leaves here for a new carrier."],
  "hub:starter": ["You may start here. Whether you should is what the card is for.", "Every city has a character. Look at what it costs to live with it."],
  "hub:other": ["A fine place to deliver to. For a home, look at the rings."],
  "hub:closed": ["Closed for now: no freight in or out yet. It opens once the cities next door get crowded.", "Chairs still on the tables here. The map opens the next city when the open ones fill up."],
  "hub:board": ["Look, don't touch: these are someone else's loads until you live here.", "Read the ceilings. Those are what shippers pay a stranger."],
  "hub:all": ["Sorted by today's freight. Today's, not forever's."],
  "hub:thin": ["Thin this month. My grandmother planted in May anyway; she also had a pension."],
  // Truck.
  "fleet:first": ["Your truck. Look at it as an accountant would, then as a mechanic.", "Every truck has a story; the odometer writes it.", "Check where it sleeps tonight. My grandmother checked the doors twice."],
  "truck:waiting": ["It waits for you. The first load is your call."],
  "truck:rolling": ["There it goes. I still like watching them leave.", "The slow part begins, which is most of trucking."],
  "truck:worn": ["The condition bar is a calendar. Plan the rebuild before it plans you."],
  "truck:shoulder": ["No legal place in reach tonight. Next time, plan the stop before the drive."],
  "delivered:onTime": ["Delivered. Read the pay line, not only the top number.", "On time. The shipper noticed, even if they'd never say so."],
  "delivered:late": ["Late once is weather. Twice is a habit.", "Late. The receiver will remember; so will your record."],
  "needs:first": ["Something needs you. Not urgently, or I'd be louder."],
  "truck:sendEmpty": ["Empty miles: expensive, but sometimes the only honest road.", "Running empty toward better freight. A calculated retreat.", "I'll pretend I didn't see the fuel bill."],
  "truck:sendHome": ["Home time. Cheaper than a new driver, every time."],
  "truck:rebuild": ["Two days in the shop. A planned rebuild is the cheapest repair there is."],
  "truck:park": ["Parked. A truck that doesn't move still costs; the ledger will remind you."],
  "dispatcher:on": ["Good. It bids while you sleep; check what it did in the morning.", "Rules on. They behave on Tuesday; audit them on Friday."],
  "dispatcher:off": ["Off. Every load is yours to bid by hand, then.", "Off. Brave, or tired of its taste. Either way, I'm watching."],
  "dispatcher:rules": ["The fine print. Set it once, then read what it did."],
  // Loads.
  "loads:first": ["The board. Read the ceiling before you fall in love with a rate.", LIVE.windows.enabled ? "Soonest pickups on top. Nearest is one tap away, and an empty mile still pays nothing." : "Nearest first. An empty mile pays nothing.", "Every load here is somebody's emergency. Price it accordingly."],
  "board:empty": ["Nothing near you this round. Widen the search, or wait for the next."],
  "load:open": ["Book now if the profit is green. Bid if you're patient.", "The break-even is yours; the ceiling is theirs. Live between them."],
  "load:blocked": ["Not yours yet. Brokers want a record before they want you."],
  "load:book": ["Booked. Decisive. I approve, provisionally.", "Yours at the posted price. Now make the appointment.", "Booked. Sometimes the bird in the hand is the whole lunch."],
  "load:bid": ["Bid in. Now we wait, which is most of this business.", "A fair bid. The round will tell us whether the market agrees.", "Placed. Refreshing the page doesn't help; I've tried."],
  "load:withdraw": ["Withdrawn. Changing your mind before the round is allowed. After is called a lesson."],
  "result:won": ["Won. Good price, or good luck? Compare it with what it usually clears near.", "Won. Enjoy it for one minute, then plan the reload."],
  "result:lost": ["Lost. If they went under your break-even, let them have it.", "Lost by cents. Next round, read \"usually clears near\" first."],
  // Page batch P85a, item 4: said when a bid by hand didn't win and nobody else did (board.ts lostBid, winningRate null):
  // the player did bid, so not "Nobody bid".
  "result:nobody": ["Nobody took it this round. The shipper will raise the rate before you lower yours."],
  // Money.
  "money:first": ["The ledger never lies. It only waits for you to read it.", "Cash first, then what's owed, then what you wish were owed.", "Read this page weekly, like an executive, with tea."],
  "money:invoice": ["Your first invoice. It lands on its due day; plan as if it might not."],
  "money:red": ["You're below zero. Get loads moving, and read the warning above."],
  "money:token": ["The token, as it stands. Read it; nothing here is a promise of money."],
  // More and the panels under it.
  "more:first": ["The rest of the house. Some rooms are still being painted.", "Help is in here. So am I, which is better."],
  "iuliia:first": ["My clipboard. Every step on it, ticked or not.", "Read ahead if you like. I won't tell."],
  "guide:first": ["Every system, every number. I've read it twice; once was for pleasure.", "The handbook. Dry, complete, occasionally right before I am."],
  "company:first": ["Your record. Brokers read it before they read your rate.", "Reputation is slow to build and quick to spend."],
  "company:rating": ["Your rating moved. Read what's behind it before the insurer does."],
  "company:renewed": ["Renewed. The insurer read your record; so should you."],
  "teaser:closed": ["Not open yet. Patience is also a business skill.", "Coming. Tell us what you'd want; I pass it on."],
  "rates:first": ["Where freight pays, by trailer. A map of other people's mistakes.", "Strong hubs pay to leave; weak ones pay to arrive."],
  "economy:first": ["The market's own books. Tolstoy wrote shorter ones."],
  "logbook:first": ["What your Miles became. I kept the receipts."],
  "business:first": ["Yards, shops, truck stops. A business is a truck that never leaves."],
  "backlot:first": ["Someone will want your cargo one day. Lock the gate.", "Rivals have yards too. Mind yours."],
  // Dealer.
  "market:first": ["Window shopping is free. Signing is not.", "Every truck here is somebody's dream. Buy yours with arithmetic."],
  "dealer:buyFirst": ["Yours. The lessor's cut ends today; the wait for your money starts."],
  "dealer:buyLater": ["Another truck, another driver to find. Growth is a staffing problem."],
  // Staff.
  "staff:first": ["People are the dearest line in the ledger, and the only one that can quit.", "Hire slowly. Tolstoy took six years over one book."],
  "staff:hireDriver": ["Pay decides who comes; home time decides who stays.", "Learn their name. They'll be learning yours."],
  "staff:hireDispatcher": ["A dispatcher. Now someone else reads the board at three in the morning."],
  "staff:hireManager": ["A manager. Your fleet just grew a middle, which every growing fleet needs."],
  // Fix round, G2: a sales rep, a security manager or a chief executive is the player's choice, never required.
  "staff:hireRole": ["Nobody made you hire this one. Now make them earn it."],
  "staff:restless": ["Restless. Home time costs less than a replacement."],
};

/** What now? (the writer's guidance-strings.md, section 1): one action, one reason with this company's figures, one button. */
export const NOW = {
  chip: "What now?",
  notNow: "Not now",
  stale: "That's changed. Ask me again.",
  stepPrefix: (n: number, total: number) => `Step ${n} of ${total} · `,
  dangerReason: (n: number, of: number, day: string) => `${n} of ${of} weekly checks in debt. The next is ${day}.`,
  dangerWarn: (day: string, fd: string) => `The next weekly check is ${day}. You'd be ${fd} FD under the line.`,
  bookAction: (n: number) => `Book a load for Truck ${n} today.`,
  bookButton: "Show me its loads",
  leaseAction: (n: number) => `Return the lease on Truck ${n}.`,
  leaseReason2: (min: string) => `It costs at least ${min} FD a week, earning or not.`,
  leaseButton: "Return the lease",
  /** Rule 1's collect lever: quick pay doesn't advance invoices already open, so it waits for them. */
  collectAction: "Keep the trucks loaded until your invoices land.",
  collectReason2: (fd: string, day: string) => `${fd} FD is due to you by ${day}, in time for the check that counts.`,
  collectQuick: (pct: string) => `Quick pay would pay each new load on delivery, less ${pct}. Open invoices keep their dates.`,
  collectButton: "Getting paid",
  /** Back above the line with checks counted: the count resets at the next check if cash holds. */
  holdAction: (debtLine: string, day: string) => `Keep your cash above ${debtLine} FD through the ${day} check. That check resets the count.`,
  holdButton: "Money",
  // With cash now on: cashing offered first (the director's rule 1).
  cashAction: (day: string) => `Cash the invoices due by ${day}.`,
  cashReason2: (lands: string, fee: string) => `${lands} FD lands today, after ${fee} FD in fees: your contract rate plus aging.`,
  cashReason2Spot: (lands: string, fee: string) => `${lands} FD lands today, after ${fee} FD in fees: the spot rate plus aging.`,
  cashButton: "Cash them now",
  sellAction: (n: number) => `Sell Truck ${n}.`,
  sellReason2: (fd: string, short: string) => `It should fetch about ${fd} FD. You're ${short} FD under the line.`,
  sellButton: "Sell it",
  tenderAction: (shipper: string) => `Answer ${shipper}'s tender.`,
  tenderReason: (hhmm: string) => `It lapses at ${hhmm}. Accept it, or it goes to the open board.`,
  tenderButton: "Show the tender",
  lostAction: (origin: string, dest: string) => `Bid on ${origin} to ${dest} instead.`,
  lostReason: (rate: string, fd: string) => `You lost the last one. This load clears near ${rate}/mi and pays ${fd} FD over break-even.`,
  lostButton: "Show the load",
  driverAction: (n: number) => `Hire a driver for Truck ${n}.`,
  driverReason: (name: string) => `${name} has gone. A truck without a driver earns nothing.`,
  /** A truck nobody has driven for you (QA: a small fleet's second truck, day 3). */
  driverReasonNone: (n: number) => `Truck ${n} has no driver, so it earns nothing.`,
  driverButton: "Hire a driver",
  idleAction: (origin: string, dest: string) => `Bid on ${origin} to ${dest}.`,
  idleReason: (n: number, hub: string, fd: string) => `Truck ${n} is idle at ${hub}. This load pays about ${fd} FD over break-even.`,
  /** R14 (the writer's): whenever the hold makes cash differ from the profit. */
  idleReasonHeld: (profit: string, cash: string, held: string) => `${profit} over break-even: ${cash} out of cash now, ${held} toward your truck.`,
  idleReasonHeldPlus: (profit: string, cash: string, held: string) => `${profit} over break-even: ${cash} to cash now, ${held} toward your truck.`,
  idleButton: "Show the load",
  stepButton: (tab: string) => `Go to ${tab}`,
  gapAction: "Keep hauling toward your own truck.",
  gapButton: "See the Dealer",
  cushionAction: "Build your cushion before you spend.",
  cushionReason: (n: string) => `Your cash covers ${n} weeks of your own spending.`,
  cushionButton: "Money",
  factoringEndsAction: (date: string) => `Choose how you're paid after ${date}.`,
  factoringEndsReason: (n: number) => `Your factoring contract ends in ${n} days.`,
  factoringEndsButton: "Getting paid",
  calmAction: "Nothing needs you right now.",
  calmReason: (event: string, time: string) => `The next thing that will: ${event}, in ${time}.`,
  calmButton: "OK",
  eventRound: "the next round",
  eventMonthClose: "the month's close",
  eventLayer: (layer: string) => `${layer} opening`,
  eventFactoring: "your factoring contract's end",
  liquidatingAction: "Your company is being wound up.",
  feesClosedAction: "Your company is closed for unpaid fees.",
  liquidatingReason: (day: string) => `Its trucks are being sold. You start again on a lease on ${day}.`,
  /** Its authority barred for good: it never starts again. */
  liquidatingBarred: "It was wound up and its trucks go to sale. Its authority is barred for good, so it doesn't start again.",
  liquidatingButton: "What happens next",
  noneAction: "I don't have a sure answer for this one.",
  noneReason: "Help has every system and every number.",
  noneButton: "Open Help",
  /** The driver's name when the engine no longer has it. Draft for the writer. */
  yourDriver: "Your driver",
};

/**
 * The explain sheet (the writer's guidance-strings.md section 3): per figure key, what it is, how it's computed (the
 * writer's sentence; explain.ts adds this company's inputs under it) and what moves it. Plain throughout: no joke.
 * Functions take the config values the writer named as `{key}`.
 */
/**
 * R10: the month report on Money (the writer's copy-player2.md month.*, and the UX spec's rows; the row names and the
 * lines of "Why your cash moved differently" are engineering's drafts for the writer's review). One line per kind, in
 * the order the report shows them; each earned and spent row is an explain key (`month.<line>`).
 */
export const MONTH = {
  lastMonth: "Last month",
  pastMonths: "Past months",
  header: (month: string, kept: string) => (/^[−-]/.test(kept) ? `${month} · lost ${kept.slice(1)} FD` : `${month} · kept ${kept} FD`),
  earned: "Earned",
  spent: "Spent",
  kept: "Kept",
  why: "Kept isn't cash: what else moved it",
  cashStart: "Cash on the 1st",
  cashStartFirst: "Cash when the company began",
  cashEnd: "Cash at the close",
  owedUp: "Invoices not yet paid",
  owedDown: "Earlier invoices paid this month",
  payUp: "Bills you still owe",
  payDown: "Earlier bills paid this month",
  lines: (loads: number, onTime: string, loaded: string, all: string, share: string) => `${loads === 1 ? "1 load" : `${loads} loads`} delivered · ${onTime} on time · ${loaded} of ${all} miles loaded (${share})`,
  noLoads: "No loads delivered.",
  none: "Your first month's report comes at its close.",
  /** The report's rows: earned, spent, and the other ways cash moved (a negative label where the sign flips its sense). */
  row: {
    loads: "Loads delivered",
    detention: "Detention",
    goods: "Goods sold to the market",
    fees: "Fees: factoring, cash now, posting, transfers",
    otherIn: "Other income",
    fuel: "Fuel",
    fuelTax: "Fuel tax",
    wages: "Wages and per diem",
    lessor: "The lessor's share",
    settlement: "Settlement fees",
    maintenance: "Maintenance and repairs",
    insurance: "Insurance",
    tolls: "Tolls",
    yard: "Yard and parking",
    fines: "Fines and tickets",
    claims: "Cargo claims",
    interest: "Loan interest",
    overhead: "Office, permits and bonds",
    idle: "Idle fees",
    carrierPay: "Carrier pay",
    taxes: "Taxes",
    newTax: "New equipment tax",
    otherOut: "Other costs",
    bought: "Trucks and items bought",
    sold: "Trucks and items sold",
    loansIn: "Loans taken",
    principal: "Loan principal repaid",
    held: "Held toward your truck: your own money",
    setAside: "Set aside: stakes, the Reserve, bonds",
    between: "Moved between your companies",
    capital: "Starting money",
    token: "The token: airdrops, the exchange and the buyback",
  } as Record<string, string>,
  /** Where the sign turns a row around: money back rather than money out. */
  rowBack: {
    held: "Deposits returned",
    setAside: "Back from stakes, the Reserve, bonds",
    bought: "Trucks and items bought",
  } as Record<string, string>,
};

/**
 * R9: money events over guard.newsFd, in the money style (the writer's copy-player2.md news.* and copy-player4.md's R18
 * lines). Each is an explain key; its sheet says what made it likely, from the figures read when it was paid.
 */
export const NEWS = {
  thisWeek: "This week",
  none: "No breakdowns, fines or claims this week.",
  breakdown: (n: number, fd: string) => `Breakdown, truck ${n}: −${fd} FD for the tow and repair.`,
  crash: (n: number, fd: string) => `Crash, truck ${n}: −${fd} FD for the repair.`,
  claim: (fd: string) => `Cargo claim: −${fd} FD to the receiver.`,
  fine: {
    shoulder: (n: number, fd: string) => `Ticket, truck ${n}: −${fd} FD for stopping on the shoulder.`,
    hos: (n: number, fd: string) => `Hours fine, truck ${n}: −${fd} FD at inspection.`,
    falselog: (n: number, fd: string) => `Hours fine, truck ${n}: −${fd} FD for falsified logs.`,
    speeding: (n: number, fd: string) => `Speeding ticket, truck ${n}: −${fd} FD.`,
    other: (n: number, fd: string) => `Fine, truck ${n}: −${fd} FD.`,
  } as Record<string, (n: number, fd: string) => string>,
  /** The writer's news.breakdownWhy.*: the one that weighed most when it broke (engineering picks it from the odds' terms). */
  why: {
    worn: (pct: string) => `Worn: ${pct} condition. A rebuild would have reset it.`,
    pastRebuild: "Past its last rebuild: it only wears from here.",
    age: (mi: string) => `Old: ${mi} miles on it. A rebuild resets wear, not age.`,
    defects: (n: number) => (n === 1 ? "Carrying a defect: it raises the odds." : `Carrying ${n} defects: each one raises the odds.`),
    grades: (pct: string) => `Mountain grades: ${pct} of the leg was a climb.`,
    luck: "Bad luck: even a sound truck breaks down sometimes.",
    shoulder: "Your dispatcher chose the stop; no legal one was in reach before the hours ran out.",
    hos: "Your hours setting runs past the legal limit, and the inspector read the logs.",
    speeding: "Your speed setting runs over the limit.",
  },
  factors: { condition: "Condition", age: "Miles on the truck", defects: "Defects", grades: "Mountain grades on the leg", paid: "Paid" },
};


type Ex = { what: string; how: string; moves: string };
const pctOf = (x: number) => `${Math.round(x * 100)}%`;
const pct2 = (x: number) => `${(x * 100).toFixed(2)}%`;
/**
 * The explain sheet's foot (guidance-ux.md section 3, ruled 2026-11-03): the question (the writer's, per UX), the figure's
 * own answer, and the link to the company's What now?. The writer's (guidance-strings.md section 3); value keeps engineering's line, since condition enters a truck's value.
 */
export const FIGURE_ACT = {
  ask: "What can I do about it?",
  whole: "What now? for the whole company ›",
  showLoad: "Show me the load",
  fewerEmpty: (origin: string, mi: string) => `Fewer empty miles: the ${origin} load starts ${mi} mi from your truck.`,
  loadReason: (origin: string, dest: string, fd: string) => `${origin} to ${dest} pays about ${fd} FD over your break-even.`,
  haulForCushion: "Haul the best-paying load: each one adds to your cushion.",
  haulForTruck: "Keep hauling: each paying load closes the gap.",
  busy: "Every truck is on a load; this moves as they deliver.",
  nothingPays: (hh: string) => `Nothing in reach pays over break-even this round. New loads post at ${hh}.`,
  noSpending: "Nothing to fix yet: your first week hasn't closed, so there's no spending to measure.",
  healthy: (weeks: string) => `Nothing to fix: ${weeks} weeks of cushion is healthy.`,
  gapClosed: "Nothing to close: you can afford your next truck now.",
  value: "A truck loses value with miles and wear. Upkeep slows that; nothing stops it.",
  diesel: "Nobody sets the price of diesel; your truck's mpg decides how much it hurts.",
  held: "It's yours, held: it counts in full when you buy your own truck.",
  theirs: "That's theirs to change, not yours.",
};

export const EXPLAIN_HEAD = { what: "What it is", how: "How it's computed", moves: "What moves it", none: "I can't break this one down yet." };
export const EXPLAIN = (cfg: EconomyConfig): Record<string, Ex> => ({
  "money.cash": { what: "The FD in your company's account right now.", how: "Every payment in, less every cost out, as they land.", moves: "Loads paid; fuel, wages, leases and loans going out." },
  "money.trend": { what: "Your cash at each day's end, for the last weeks.", how: "One point a day from the ledger.", moves: "The same as cash, seen over time." },
  "money.owed": { what: "Invoices shippers owe you, and the day each is due.", how: `Each delivered load on an owned truck, paid ${cfg.token.payment.termsDays} days later.`, moves: "More deliveries; quick pay or factoring brings them in sooner." },
  "board.profitChip": { what: "What this load leaves you after your costs, at that price.", how: "Rate times miles, less break-even times all the miles you'd drive.", moves: "The rate, the empty miles, and your own costs per mile." },
  "truck.breakEven": { what: "The rate per mile that just covers this truck's costs on this load.", how: `Fuel, maintenance, insurance, tolls and pay per mile, empty miles included${cfg.token.settlementFee?.enabled ? ", plus the settlement fee" : ""}, and on a leased truck the lessor's share.`, moves: "Fewer empty miles, cheaper fuel, a better-kept truck, owning instead of leasing." },
  "board.ceiling": { what: "The most this shipper will pay per mile.", how: "Set by the shipper from the lane's market when the load is posted.", moves: "The lane, the season, and how long the load has waited." },
  "board.clearsNear": { what: "Where loads like this one usually go.", how: "Recent winning rates on this lane and trailer. With too few, this market's loads of that trailer, then the load's reference rate.", moves: "The market: more trucks push it down, more freight pushes it up." },
  "board.bookNow": { what: "The price that takes the load at once, with no round.", how: "The shipper's posted offer, below its ceiling.", moves: "It rises the longer the load sits unbooked." },
  "board.bid": { what: "Your offer per mile, decided at the next round.", how: "The best bid under the ceiling wins, weighing price, record and empty miles.", moves: "Your price, your on-time record, how near your truck is." },
  "board.deadhead": { what: "Miles your truck drives empty to reach the pickup.", how: "Road miles from where your truck is to the load's origin.", moves: "Where your truck waits; nearer loads." },
  "truck.eta": { what: "When the truck should arrive, waiting included.", how: "Driving hours left, rest stops, and the dock's opening hours.", moves: "Hours of service, the weather, the road and the dock." },
  "truck.hosLeft": { what: "Hours the driver may still drive today.", how: `${cfg.hos.drivingHoursPerDay} hours a day, less what's driven since the last rest.`, moves: "Rest resets it; a team drives longer." },
  // token.settlementFee: the director's explain words (director-eve.md §1).
  "pay.settlement": { what: "The settlement fee on what a load or a sale pays.", how: `Every payment between companies clears through the freight payment network, which keeps ${pctOf(cfg.token.settlementFee?.share ?? 0)}. No company receives it: it leaves the economy, which keeps FD scarce.`, moves: "Everyone pays the same rate; it's published in the monthly report." },
  "pay.lessorShare": { what: "The lessor's cut of every load on a leased truck.", how: `${pctOf(cfg.costs.npcLeaseShareOfGross)} of what the load pays.`, moves: "It ends when you own the truck." },
  "pay.fuel": { what: "Diesel burned on this load, empty miles included.", how: "Miles divided by the truck's mpg, times the day's pump price.", moves: "Fewer empty miles, the make's mpg, the price of diesel." },
  "pay.tolls": { what: "Road tolls on this route.", how: "The tolled roads the route uses, at their rates.", moves: "The route; some lanes have none." },
  "pay.fuelTax": { what: "Tax on every gallon you burn, billed at the month's close.", how: `${cfg.costs.fuelTax.perGal} FD a gallon, on the road and idling, added up over the month.`, moves: "Gallons: fewer empty miles, less idling, a make with better mpg." },
  "pay.maintenance": { what: "Wear on the truck from these miles.", how: "The tractor's cost per mile, times the miles.", moves: "The make, the truck's condition, a timely rebuild." },
  "pay.insurance": { what: "Your policy's cost for this period.", how: "Base premium, times your record, your home hub and the market.", moves: "A clean safety record; your home hub." },
  // The writer's copy-player3.md "Your draw": shown only while the draw leaves the books (labor.owner.drawStays off).
  "pay.ownerDraw": { what: "Your draw: the living you take out of the business for driving.", how: `${cfg.labor.owner.driverPayPerMile} FD for each mile you drive, taken out of each load like a wage.`, moves: "The miles you drive yourself. It leaves the business; nothing arrives later." },
  "standing.miles": { what: "Your standing in the beta: loaded miles hauled this season.", how: "Every loaded mile delivered. Empty miles don't count.", moves: "Hauling, and hauling loaded." },
  "standing.reputation": cfg.windows.enabled
    ? { what: "How shippers and brokers rate you.", how: `Your loads delivered on time, out of every load you've delivered, released or not picked up, smoothed by ${cfg.reputation.priorLoads} loads at the starting value so one load can't swing it.`, moves: "Delivering on time. A late delivery, a released load or a no-show lowers it." }
    : { what: "How shippers and brokers rate you.", how: `Your lifetime on-time share, smoothed by ${cfg.reputation.priorLoads} loads at the starting value so one load can't swing it.`, moves: "Delivering on time. Nothing else moves it." },
  "standing.onTime": { what: "The share of your loads delivered by the appointment.", how: "Loads on time, divided by loads delivered.", moves: "Plan for hours, docks and weather." },
  "intel.creditBand": { what: "Your credit, A best to E worst.", how: "Paying from cash in hand, authority age, open claims, bankruptcies, revocations, and cover for what you owe.", moves: "Pay from cash, not overdraft; time; no claims; keep cash and stake above what you owe." },
  "intel.safetyBand": { what: "Your safety rating from inspections and reviews.", how: "Violations at inspections and audits over two years, recent ones counting more, plus crashes per truck.", moves: "Rested drivers, maintained trucks, no speeding, no crashes." },
  "intel.insuranceBand": { what: "How much your record adds to your premium.", how: "Your at-fault surcharge: clean, surcharged or heavily surcharged.", moves: "Fewer crashes and claims; it eases with time." },
  "intel.creditBand.other": { what: "A company's credit, A best to E worst.", how: "", moves: "Paying from cash in hand, its authority's age, claims, and cover for what it owes." },
  "intel.safetyBand.other": { what: "A company's safety rating from inspections and reviews.", how: "", moves: "Violations found at inspections and audits, and crashes, recent ones counting most." },
  "intel.insuranceBand.other": { what: "How much a company's record adds to its premium.", how: "", moves: "Its crashes and claims; the surcharge eases with time." },
  "money.held": {
    what: "Your own money, held toward your truck: a share of each leased load, not a fee.",
    how: `${Math.round(cfg.freeEntry.leases.byValue.escrowShareOfPay * 100)}% of each leased settlement, until it reaches ${Math.round(cfg.freeEntry.leases.byValue.depositShare * 100)}% of the truck's value.`,
    moves: "Every leased load adds to it until the deposit is full. It counts in full when you buy.",
  },
  "truck.leaseDeposit": { what: "Your own money, held toward your truck: a share of each leased load, not a fee.", how: `${Math.round(cfg.freeEntry.leases.byValue.escrowShareOfPay * 100)}% of each leased settlement, until it reaches ${Math.round(cfg.freeEntry.leases.byValue.depositShare * 100)}% of the truck's value.`, moves: "Every leased load adds to it until the deposit is full. It counts in full when you buy." },
  // Cash it now: the writer's what and moves; the how is the rate's parts.
  "invoice.cashNowFee": { what: "The fee to cash an open invoice today instead of on its due day.", how: "The invoice times the rate: your contract's rate or the spot rate, plus a little for each day since it was raised.", moves: "A contract's rate instead of spot; cashing an invoice while it's fresh." },
  "invoice.cashNowLands": { what: "What reaches your cash today if you cash this invoice now.", how: "The invoice, less the fee.", moves: "The fee: a contract's rate instead of spot, and the invoice's age." },
  // QA's guidance replay: the Dealer's rows carried no figure to tap.
  "dealer.price": { what: "What this rig costs here today, before tax.", how: "The make's list price, times the dealer's monthly index, which follows the order backlog and stock.", moves: "The month's backlog and stock; another seller; a used rig instead." },
  // Client batch 8b item 18 (the director): book value, what the lender and the lot price it at; not a price anyone pays.
  "truck.value": { what: "Book value: what the lender and the lot price your truck at.", how: "Its list price today, less miles, age and wear.", moves: "New-truck prices (it rises with them), time, miles and condition." },
  "loan.downPayment": { what: "The share of the price you pay yourself on a purchase loan.", how: `${pctOf(cfg.equipmentFinance.purchase.downShare[0])} to ${pctOf(cfg.equipmentFinance.purchase.downShare[1])} of the price: the better your credit score, the lower.`, moves: "A better credit score, before you sign." },
  "loan.cashNow": { what: "The cash a purchase loan needs at signing.", how: `Down payment, a ${pctOf(cfg.equipmentFinance.purchase.stakeShare)} loan stake and sales tax. Your lease deposit comes off when this truck replaces the lessor's.`, moves: "Your credit score, and the price you choose." },
  "loan.rate": { what: "What the loan costs each week on what's owed.", how: `${pct2(cfg.equipmentFinance.purchase.weeklyRate[0])} to ${pct2(cfg.equipmentFinance.purchase.weeklyRate[1])} a week: the better your credit score at signing, the lower.`, moves: "A better score lowers your next loan. A running loan's rate never changes." },
  "finance.factoringRate": { what: "The factor's share of every load under contract.", how: "From your fleet size on the day you sign; fixed for the term.", moves: "More trucks at renewal lower it." },
  "finance.quickPayFee": { what: "The cost of being paid on delivery, one load at a time.", how: `${pctOf(cfg.token.payment.quickPayPct)} of the load.`, moves: "Nothing: it's fixed. Use it for emergencies." },
  "guide.gapToTruck": { what: "How far you are from your next truck.", how: `The cheapest truck's cash needed now, less your deposit and cash above ${cfg.guide.gapCushionWeeks} weeks of costs.`, moves: "Hauling; the cheapest truck on offer, which changes; your spending, once your first week closes." },
  "guide.cushion": { what: "How many weeks your cash covers your own spending.", how: `Your cash, divided by your average weekly spending over the last ${cfg.guide.cushionAvgWeeks} weeks.`, moves: "Earning more, spending less, buying nothing in a slump." },
  "move.cost": { what: "What this empty run should cost before the next load.", how: "Fuel, your driver's pay and tolls over the empty miles, at today's prices.", moves: "The distance, the price of diesel, the truck's mpg, and the tolls on the way." },
  // Page batch P30, item 3: with the wind-up settling in full, the check also counts the deposit a lease holds for you.
  "guide.debtCountdown": cfg.insolvency.countReserve === true && cfg.cashReserve.enabled && cfg.insolvency.windUpSettlesFully === true
    ? { what: "Weekly checks in a row with cash, the Reserve and any lessor's deposit together under the line.", how: `Checked weekly: the three together under −${cfg.insolvency.debtLimitFd.toLocaleString("en-US")} FD counts one; ${cfg.insolvency.weeksInDebt} in a row winds you up. The lessor's deposit is the one your lease holds toward your truck.`, moves: "The three together back above the line resets it. Moving FD between cash and the Reserve changes nothing." }
    : cfg.insolvency.countReserve === true && cfg.cashReserve.enabled
    ? { what: "Weekly checks in a row with cash and the Reserve together under the line.", how: `Checked weekly: the two together under −${cfg.insolvency.debtLimitFd.toLocaleString("en-US")} FD counts one; ${cfg.insolvency.weeksInDebt} in a row winds you up.`, moves: "Cash and the Reserve together back above the line resets it. Moving FD between them changes nothing." }
    : { what: "Weekly checks in a row with cash under the line.", how: `Checked weekly: under ${cfg.insolvency.debtLimitFd.toLocaleString("en-US")} FD counts one; ${cfg.insolvency.weeksInDebt} in a row winds you up.`, moves: "Cash back above the line resets it." },
  // R10's month report: each earned and spent row (engineering's drafts for the writer).
  "month.loads": { what: "Pay for the loads you delivered this month, paid or still owed.", how: "Pay received for loads, plus invoices still owed at the close, less those of earlier months paid in it. Quick pay's fee is already off.", moves: "Loads and their rates, and how many you deliver." },
  "month.detention": { what: "Pay for waiting at a closed dock past the free hours.", how: "Paid by the hour past the free hours, up to a cap a stop.", moves: "Dock hours, and arriving when the dock is open." },
  "month.goods": { what: "What the market paid for your goods: the freight your company shipped.", how: "The market's price for each load of goods delivered, paid or still owed at the close, less earlier months' paid in it.", moves: "What your facilities make, and getting it delivered." },
  "month.fees": { what: "What getting paid early cost you, the board's fee on loads you post, and the Reserve's fee on money moved between your companies.", how: `The factor's discount on each invoice it bought, cash now's fee, ${pctOf(cfg.board.posterFeePct)} of each load posted, and ${pctOf(cfg.brokerage.transferFeePct)} of each transfer between your companies.`, moves: "Waiting for net terms; your contract's rate; what you post and move." },
  "month.otherIn": { what: "Money in that no other row names.", how: "The sum of those payments.", moves: "What they were for." },
  "month.fuel": { what: "Diesel for every mile, loaded and empty, and for idling.", how: "Gallons at each fill's price, the climb on grades included.", moves: "Empty miles, the truck's economy, the price of diesel." },
  "month.fuelTax": { what: "The month's fuel tax on the gallons you burned.", how: "Billed at the month's close on the month's gallons.", moves: "Gallons: miles and economy." },
  "month.wages": { what: "Pay for drivers and staff, per diem away from home, signing bonuses and severance.", how: "Drivers by the mile, staff by the week, per diem for idle days away, bonuses and severance as paid.", moves: "Hires, pay rates, home time." },
  "month.lessor": { what: "The lessor's cut of each leased load, and trailer rent.", how: `${pctOf(cfg.costs.npcLeaseShareOfGross)} of each load on a leased truck, and the rent on a rented trailer.`, moves: "Owning the truck ends it." },
  "month.maintenance": { what: "Upkeep by the mile, breakdowns and rebuilds.", how: "A cost a mile for wear, each breakdown's tow and repair, and each rebuild.", moves: "Condition, rebuilds, the truck's age." },
  "month.insurance": { what: "Your policy, billed weekly; what a crash cost you past it; less what cargo insurance paid you for goods lost.", how: "Each insured truck's yearly premium, by the week; a crash's deductible and any verdict over the policy's limit; a payout comes off it.", moves: "Your safety record, your crashes, and the trucks you insure." },
  "month.tolls": { what: "Toll roads on your routes.", how: "Each leg's tolls, as its miles are driven.", moves: "Routes." },
  "month.yard": { what: "Yard rent past your first truck, its security, and paid parking at night.", how: "Weekly yard rent a truck, and each night's paid stop.", moves: "Fleet size, and where trucks stop." },
  "month.fines": { what: "Tickets and fines paid, and cash taken when an authority is revoked.", how: "Each as it was paid.", moves: "Legal settings, and stops in reach before the hours run out." },
  "month.claims": { what: "What you paid receivers for spoiled or damaged freight, and a broker's charge when a posted load found no carrier.", how: "Each claim or charge as it was paid.", moves: "Perishables on time; fewer crashes; an open deck in the weather; posted loads that fill." },
  "month.interest": { what: "Interest on your loans this month, and any risk premium the lender adds.", how: "Each payment's interest part, and the premium as charged; the principal sits below Kept.", moves: "Paying loans down." },
  "month.overhead": { what: "The fleet's office overhead, permits, surety bonds, and the upkeep of any businesses or facilities you own.", how: "Billed weekly or yearly, as the rules set.", moves: "Fleet size." },
  "month.idle": { what: "The fee on an owned truck that sits unused.", how: `${cfg.costs.idleFeePerDay} FD a day once it has sat ${cfg.costs.idleFeeAfterDays} days.`, moves: "Running the truck, or selling it." },
  "month.carrierPay": { what: "What your brokerage pays the carriers that haul its loads.", how: "Pay sent, plus bills still owed at the close, less earlier ones paid in it.", moves: "The rates you tender at." },
  "month.taxes": { what: "Sales tax on what you buy, and taxes on cash and profit.", how: "Each as it was charged.", moves: "Spending, and cash held above the Reserve." },
  "month.otherOut": { what: "Costs no other row names.", how: "Each payment out that no other row names.", moves: "What they were for." },
  // R9's money events (the writer's news.*): the sheet's rows are what made it likely, read when it was paid.
  "news.breakdown": { what: "A breakdown on the road: the tow and the repair.", how: "The odds rise with wear (squared), the truck's miles, its defects and mountain grades.", moves: "A rebuild resets wear; fixing defects; flatter routes." },
  "news.crash": { what: "A crash's repair bill.", how: "Crash odds rise with a tired driver, speed, defects and wear, and fall with a skilled driver.", moves: "Rested drivers, a legal pace, defects fixed." },
  "news.fine": { what: "A fine or ticket paid to the state.", how: "Set by the offence; hours and speeding fines scale with what the run earned.", moves: "Legal settings on Company, and stops in reach before the hours run out." },
  "news.claim": { what: "A cargo claim: the receiver's loss, paid by the carrier.", how: "A share of a spoiled load's value, or the deductible for damage.", moves: "Perishables on time; fewer crashes; an open deck in the weather." },
});

/** Labels for Julia's figures where they show on Money (figures.ts). Drafts for the writer. */
export const GUIDE_LABEL = {
  cushion: "Cushion",
  cushionValue: (weeks: number | null) => (weeks === null ? "Cushion: no spending yet" : `Cushion: ${weeks.toFixed(1)} weeks of your own spending`),
  debt: "Weekly checks in debt",
  debtValue: (n: number, of: number) => `Weekly checks in debt: ${n} of ${of}`,
  gap: "Gap to the next truck",
  gapValue: (fd: string) => `Your next truck: ${fd} FD away`,
  /** What moved the gap since the player last looked (the writer's copy-player1.md, row 4). */
  gapWhyCheapest: "The cheapest truck changed: listings come and go, and the used lot sells out and restocks.",
  gapWhyCushion: (weeks: number) => `Your first week closed, so the gap now holds back ${weeks} weeks of your spending.`,
};

/**
 * Milestones to day 91 (the writer's guidance-strings.md section 2): a line before (only where the date is known) and a
 * line at, each once, with one sentence of reason. `name`, `button` and the timeline's strings are engineering's
 * drafts, flagged for the writer.
 */
export const MILESTONE = {
  /** R10: the × on a caption line that carries a button (its accessible name). */
  dismiss: "Dismiss",
  ownTruck: {
    name: "Your own truck",
    at: "Your own truck. No lessor's share now, and no lessor to fix it.",
    reason: "Maintenance, insurance and value lost are yours, and a truck that sits still costs money.",
    button: "Find its next load",
  },
  hiredWeek: {
    name: "First week of wages",
    before: (name: string, day: string) => `${name} is paid by the mile, weekly from ${day}, plus a per diem for idle days away.`,
    at: (name: string, mi: string, fd: string) => `${name} has driven ${mi} miles for you this week: ${fd} FD in wages so far.`,
    reason: (perDiem: string) => `Your driver earns by the mile. An idle day away from home costs ${perDiem} FD in per diem.`,
    button: "Find its next load",
  },
  dispatcher: {
    name: "Your dispatcher",
    /** The director: reached by a third truck with no dispatcher hired, it's undated and named so. */
    nameTrucks: "Three trucks",
    at: "Your dispatcher starts today. It follows your rules exactly, including the foolish ones.",
    reason: "Check the rules against the lanes that actually paid.",
    button: "Check its rules",
  },
  monthClose: {
    name: "Your first month",
    before: (n: number) => `Your first month closes in ${n === 1 ? "1 day" : `${n} days`}. Monthly bills land with it.`,
    at: (earned: string, spent: string, kept: string) => `Your first month: earned ${earned}, spent ${spent}, kept ${kept} FD.`,
    /** The director: until the engine's first month-close record exists. */
    atNoRecord: "Your first month has closed. Money has all of it.",
    /** "Read the month" opens Money's month report (R10). */
    reason: "The month's fuel tax is billed at the close.",
    beforeButton: "See the month so far",
    button: "Read the month",
  },
  day28: {
    name: "Businesses open",
    before: (businessDay: string) => `Businesses open ${businessDay}. Most first-month carriers should let them wait.`,
    at: "Businesses are open. Nobody needs a warehouse in week four; most need a second truck.",
    reason: (gap: string) => `A business pays over years. Your gap to the next truck is ${gap} FD.`,
    beforeButton: "See the Dealer",
    button: "See the Dealer",
  },
  firstBoom: {
    name: "The first boom",
    at: "Rates are up everywhere. Book what pays; don't sign or buy what a slump would make you regret.",
    reason: "Booms end too. My grandmother bought a summer house in a good year and sold it the next.",
    button: "Show the board",
  },
  slump: {
    name: "The first slump",
    at: "Rates are falling for everyone, not just you. Slumps end.",
    reason: (n: string) => `The carrier still here when it ends is the one who didn't buy in it. Your cushion: ${n} weeks.`,
    button: "See your cushion",
  },
  debt: {
    name: "In debt at a weekly check",
    before: (day: string) => `The weekly check is ${day}. At today's cash you'd be under the line.`,
    at: (weeksInDebt: number) => `You're in debt at a weekly check: 1 of ${weeksInDebt}. Here is the way out.`,
    reason: (weeksInDebt: number, debtLine: string) => `${weeksInDebt} checks in a row under ${debtLine} FD and the company is wound up.`,
    button: "What now?",
  },
  day91: {
    name: "Brokerages open",
    before: (brokerDay: string) => `Brokerages open ${brokerDay}. The bond is the hard part.`,
    at: "Brokerages are open. Here's what one takes, and how far you are.",
    // The director: the line stands without the gap until the economy sizes the brokerage's costs.
    reason: "What a brokerage takes is on its card.",
    /** The writer's, for when the gap can be shown: */
    reasonGap: (gap: string) => `Bond, licence and premium: you're ${gap} FD short.`,
    reasonReady: "You have what it takes.",
    beforeButton: "What it takes",
    button: "What it takes",
  },
  /** More › Julia (guidance-ux.md section 4): drafts. */
  timeline: "Your company so far",
  timelineNone: "Nothing yet. The company's firsts land here as they happen.",
  nextOnRoad: "Next on the road:",
  nextTruck: (fd: string) => `your next truck, ${fd} FD away`,
  nextLayer: (what: string, date: string) => `${what} open ${date}`,
  nextMonth: (n: number) => `your first month closes in ${n === 1 ? "1 day" : `${n} days`}`,
  noDate: "no date",
};

/**
 * A player's brokerage (the writer's brokerage-strings.md, draft 1): the company switch and the brokerage's bar. The
 * screens are shells until the brokerage build lands with the economy's sizes; only the strings they use are here.
 */
/** A name's possessive: Logistics', Ridgeline's. */
export const poss = (name: string): string => (name.endsWith("s") ? `${name}'` : `${name}'s`);

export const BROKERAGE = {
  chipLabel: (name: string) => `Company in view: ${name}`,
  chipLaptop: (name: string) => `${name} ▾`,
  sheetTitle: "Your companies",
  kindCarrier: "Carrier",
  kindBrokerage: "Brokerage",
  waits: (n: number) => (n === 1 ? "1 thing waiting" : `${n} things waiting`),
  inView: "In view",
  stateLine: (name: string, n: number) => `${name} · ${n} ${n === 1 ? "load" : "loads"} posted`,
  bookHeader: (name: string, n: number, fd: string) => `${name} · ${n} loads · ${fd} FD margin this month`,
  groups: ["On the board", "Moving", "Waiting for pay"] as const,
  // Offered to you: the held tenders (the writer's card and actions; the deadline, the default line, the chip and the
  // order's switch are UX's, brokerage-ux.md draft 2, for the writer).
  offered: "Offered to you",
  shipperPays: (fd: string) => `Shipper pays ${fd} FD`,
  wouldPost: (fd: string, pct: string) => `You'd post at ${fd} (your ${pct} margin)`,
  boardFee: (fd: string) => `Board fee ${fd}`,
  postIt: "Post it",
  decline: "Decline",
  decideBy: (hh: string, h: number) => `Decide by ${hh} · ${h} h left`,
  ifNotPost: (pct: string) => `If you don't decide: your standing order posts it with a margin of ${pct}.`,
  ifNotOwn: (carrier: string) => `If you don't decide: your standing order offers it to ${carrier} first.`,
  // Page batch P84, item A13: a declined or lapsed tender goes on the open board as the shipper's own load (brokerage.ts declineHeld).
  ifNotDecline: "If you don't decide: it goes on the open board as the shipper's own load.",
  // The standing order at the hold's end, where the shipper's whole rate is under the lane's floor (brokerdesk.ts orderDeclines).
  ifNotDeclineFloor: "If you don't decide: your standing order declines it while the shipper's whole rate is under the lane's floor. It goes on the open board as the shipper's own load.",
  fromChip: (carrier: string) => `Passed by ${carrier}`,
  ownFirst: (carrier: string) => `Offer to ${carrier} first`,
  posted: (rate: string, hh: string, wait: string) => `Posted at ${rate}/mi · clears ${hh} · in ${wait}`,
  bookEmpty: (hh: string) => `No loads yet. Shippers offer loads to brokers every round; yours start at ${hh}.`,
  whoMayHaul: "Who may haul your loads",
  haulers: "Carriers who've hauled for you",
  cash: (fd: string) => `Cash · ${fd} FD`,
  owedToYou: "Owed to you",
  owedByYou: "Owed by you",

  // Before day 91: the teaser.
  teaserWhat: "Your own brokerage: a second company that posts freight for other carriers to haul.",
  teaserTakes: (bond: string) => `You'll need an active carrier and ${bond} FD for the bond.`,
  teaserButton: "See what brokers earned last month",
  // From day 91: starting one.
  startCard: "Start a brokerage",
  notYetLead: "What it takes, and how far you are:",
  rowActive: (yours: boolean) => `An active carrier · ${yours ? "yours is" : "yours isn't"}`,
  rowBond: (bond: string, have: string) => `Bond: ${bond} FD · you have ${have} FD`,
  rowLicence: (licence: string) => `Licence: ${licence} FD`,
  shortBond: (fd: string) => `You're ${fd} FD short.`,
  earnedLink: "What brokers earned last month ›",
  stepCounter: (n: number) => `Step ${n} of 3`,
  back: "Back",
  next: "Next",
  step1: "Name your brokerage",
  nameField: "Brokerage name",
  defaultName: (carrier: string) => `${carrier} Logistics`,
  homeHub: (hub: string) => `Home hub: ${hub}`,
  /** UX's line under the hub (the director: it doesn't follow the carrier). */
  homeFixed: "Fixed for the brokerage's life",
  step2: "What it costs, and how you fund it",
  rowLicenceCost: (licence: string) => `Licence · ${licence} FD a season · a cost`,
  rowBondHeld: (bond: string) => `Bond · ${bond} FD · held, not spent, while you broker`,
  rowSurety: (fd: string, band: string) => `Surety · about ${fd} FD a year at credit ${band} · a cost`,
  bondNote: "If you can't pay a carrier, the bond does. You can never owe carriers more than it.",
  graceNote: (days: number) => `Fall under your bond and new loads stop after ${days} days.`,
  betaNote: "Beta bond: it's gone for good at the token's launch, like every beta stake. To broker after launch, post it again.",
  moving: (carrier: string, fd: string) => `Moving from ${carrier} · ${fd} FD`,
  feeRow: (pct: string, fd: string) => `Fee ${pct} · ${fd} FD`,
  cashAfter: (name: string, fd: string) => `${poss(name)} cash after · ${fd} FD`,
  brokerCashAfter: (name: string, fd: string, bond: string) => `${poss(name)} cash after · ${fd} FD, ${bond} of it the bond`,
  capitalNote: "Your own capital, moved between your companies. It's not revenue or a cost for either.",
  noGrant: "There's no starting grant: the money comes from your carrier.",
  ownCredit: "Your brokerage starts with its own credit, not your carrier's.",
  wouldBeShort: (carrier: string, fd: string) => `${carrier} would be ${fd} FD short.`,
  nextDisabled: "Not enough for the bond yet.",
  step3: "Your terms",
  rowMargin: (pct: string) => `Your margin: ${pct} of each load`,
  rowOpenLoads: (n: number) => `Open loads, at most: ${n}`,
  whoMayHaulRow: "Who may haul your loads",
  vetting: ["Open", "Standard", "Strict"] as const,
  vettingLines: (std: number, strict: number, delivered: number) => ["Any carrier", `${std} days of authority`, `${strict} days and ${delivered} loads delivered`] as const,
  tighter: "Tighter is safer, and slower to fill.",
  confirmTitle: (name: string) => `Start ${name}`,
  sumName: (name: string, hub: string) => `Name · ${name}, home ${hub}`,
  sumFunding: (fd: string, carrier: string, fee: string) => `Costs and funding · ${fd} FD from ${carrier}, ${fee} FD fee`,
  sumTerms: (pct: string, n: number, vet: string) => `Terms · ${pct} margin, up to ${n} loads, ${vet}`,
  startButton: (name: string) => `Start ${name}`,
  switched: (name: string) => `You're in ${name} now. Your carrier is one tap away, top left.`,
  refuseActive: "Your carrier's authority must be active to start a brokerage.",
  refuseWinding: "Your carrier is being wound up.",
  refuseHasOne: "You already have a brokerage.",
  refuseBefore: (date: string) => `Brokerages open on ${date}.`,
  refuseAge: (n: number) => `Your carrier needs ${n} days of authority first.`,
  // Book.
  onBoard: (rate: string, hh: string, wait: string) => `Posted at ${rate}/mi · clears ${hh} · in ${wait}`,
  takenBy: (carrier: string, rate: string) => `Taken by ${carrier} at ${rate}/mi`,
  waitingPay: (date: string, carrier: string, date2: string) => `Shipper pays you ${date} · you pay ${carrier} ${date2}`,
  cardLine2: (shipper: string, carrier: string, fee: string, yours: string) => [`Shipper ${shipper} · carrier ${carrier} · fee ${fee} · `, `yours ${yours} FD`] as const,
  yoursChip: "Yours",
  // Carriers.
  haulerRow: (name: string, n: number) => `${name} · ${n} loads for you`,
  standingOrder: "Your standing order",
  marginField: "Margin",
  openLoadsField: "Open loads, at most",
  save: "Save",
  // Money.
  riskLine: (pct: string) => `About ${pct} of loads are never paid, more in a slump.`,
  bondMeter: (fd: string, bond: string) => `${fd} of your ${bond} FD bond in use`,
  atBond: "New loads pass you by until this falls.",
  ownPaper: (days: number) => `Paid at net ${days}, never factored: it's between your own companies.`,
  capitalFrom: (carrier: string, fd: string) => `Capital from ${carrier}: ${fd} FD`,
  capitalTo: (carrier: string, fd: string) => `Capital to ${carrier}: ${fd} FD`,
  transfersFold: "Transfers",
  moveLink: "Move money ›",
  // Move money.
  moveTitle: "Move money",
  moveDirection: (from: string, to: string) => `From ${from} to ${to}`,
  swap: "Swap",
  amount: "Amount",
  allYouCan: "All you can",
  moveFee: (pct: string, fd: string) => `Fee ${pct} · ${fd} FD (to the reserve)`,
  arrives: (fd: string) => `Arrives · ${fd} FD`,
  moveAfter: (name: string, fd: string) => `${poss(name)} cash after: ${fd} FD`,
  moveNote1: "It counts as equity, not revenue: no profit, no Miles, no Intel figure.",
  moveNote2: "Logged in both companies' Money. Nobody else sees it.",
  moveButton: (fd: string) => `Move ${fd} FD`,
  refuseMoveWinding: (name: string) => `${name} is being wound up, so nothing can leave it.`,
  refuseMoveStake: (name: string) => `${name} is under its stake. Nothing leaves until it's back above.`,
  refuseMoveOverdue: (name: string) => `${name} has overdue invoices. Pay them first.`,
  refuseMoveNegative: (name: string) => `That would leave ${name} below zero.`,
  refuseMoveBond: (fd: string) => `The bond stays while loads are open. You may move up to ${fd} FD.`,
  // Pass to the brokerage (the carrier's direct-contract tender).
  passButton: (b: string) => `Pass to ${b}`,
  passUnder: (b: string) => `${b} takes the load under its bond. The shipper pays it; you neither bill nor owe.`,
  passRows: (b: string, fd: string, used: string, bond: string) => [`Shipper pays ${b} · ${fd} FD`, `Bond in use after · ${used} of ${bond} FD`] as const,
  passThen: (b: string) => [`Then · ${b} posts it, or tenders it to another carrier`, "Your contract · counts it covered once delivered"] as const,
  notNow: "Not now",
  refusePassBoard: "Only a load from your direct contract can be passed.",
  refusePassBond: (b: string) => `${b} would pass its bond. Pay carriers first.`,
  refusePassClosed: (b: string, why: string) => `${b} isn't taking loads: ${why}.`,
  refusePassWindow: "The tender's window has closed.",
  // Tender to the carrier (the brokerage's Book).
  tenderButton: (carrier: string) => `Tender to ${carrier}`,
  tenderRows: (fd: string, carrier: string) => [`Shipper pays you · ${fd} FD`, `You pay ${carrier}`] as const,
  allowed: (lo: string, hi: string) => `Allowed on this lane · ${lo}–${hi}/mi`,
  yourMargin: (fd: string) => `Your margin · ${fd} FD`,
  /** UX's line on a posting tendered to the owner's carrier. */
  tendered: (carrier: string) => `Tendered to ${carrier}`,
  /** UX's line (brokerage-ux.md section 7): the own carrier let the tender lapse, and the load went to the board at the offered rate. */
  lapsed: (carrier: string, rate: string) => `${carrier} didn't take it · posted at ${rate}/mi`,
  refuseNoTruck: (carrier: string) => `${carrier} has no free truck in reach of the pickup.`,
  /** The writer's (brokerage-strings.md), after QA's hold replay; ownFirstSkips names what the order's rule checks, a truck at the pickup's hub. */
  ownFirstSkips: (carrier: string, trailer: string, hub: string) => `${carrier} has no free ${trailer} at ${hub}, so your standing order would post it.`,
  ownFirstSkipsFloor: (carrier: string, trailer: string, hub: string) => `${carrier} has no free ${trailer} at ${hub}, and the shipper's whole rate is under the lane's floor, so your standing order would decline it.`,
  ownFirstRate: (carrier: string) => `It goes to ${carrier} at your posting rate, within the lane's band. ${carrier} may still decline.`,
  saved: "Standing order saved.",
  licenceFromIt: (licence: string) => `Licence · ${licence} FD · paid out of the amount you move`,
  tenderNote1: (days: number) => `Paid at net ${days}, never factored: it's between your own companies.`,
  tenderNote2: "The load counts once for you, not twice.",
  tenderAt: (rate: string) => `Tender at ${rate}/mi`,
  refuseBand: (lo: string, hi: string) => `That's outside this lane's range: ${lo}–${hi}/mi.`,
  refuseNotDirect: "Only freight a shipper sent you directly can go straight to your carrier.",
  refuseCarrierCant: (carrier: string, why: string) => `${carrier} can't take it: ${why}.`,
  refusePassedBack: (carrier: string) => `${carrier} passed you this load. It can't go back: post it, or tender it elsewhere.`,
  // Intel.
  sameOwner: (other: string) => `Same owner as ${other} ›`,
};

/**
 * Cash it now (the writer's finance-strings.md, [switch cashNow]; UX's finance.md draft 2): any open invoice sold to
 * the NPC factor today. `rowLine` is UX's (the row's second line); the rest are the writer's.
 */
export const CASHNOW = {
  rowButton: "Cash it now",
  rowLine: (lands: string, fee: string) => [`Cash now: ${lands} lands`, `· fee ${fee}`] as const,
  /** The two figures' names on their explain sheets. */
  landsLabel: "You get today",
  feeLabel: "Fee",
  several: (n: number, fd: string) => `Cash ${n === 1 ? "one invoice" : `${n} invoices`} · ${fd} FD today`,
  /** A company under the wind-up line that is owed enough to come back over it (cashout.ts cashPlan). */
  wayOut: (owed: string, n: number, lands: string, fee: string) => `You're owed ${owed} FD. Cash ${n === 1 ? "one invoice" : `${n} invoices`} now and ${lands} FD lands today, after ${fee} FD in fees: you're back over the line.`,
  sheetTitle: "Cash this invoice now",
  /** An invoice whose load the page no longer knows has its number for `o` and no `d`. */
  invoiceRow: (o: string, d: string, fd: string, date: string) => `Invoice${d ? ` · ${o} to ${d}` : ` ${o}`} · ${fd} FD, due ${date}`,
  /** When an invoice falls due, after "due": the weekday and the days to go, not the date (the game's months are 30 days,
   * so "Feb 30" exists and reads as a bug; the diaries, 2026-11-09). */
  dueWhen: (weekday: string, days: number) => (days <= 0 ? "today" : days === 1 ? `${weekday}, tomorrow` : `${weekday}, in ${days} days`),
  feeContract: (rate: string, aging: string, n: number, fd: string) => `Fee · ${rate} contract + ${aging} at ${n} days old · ${fd} FD`,
  feeSpot: (spot: string, aging: string, n: number, fd: string) => `Fee · ${spot} spot + ${aging} at ${n} days old · ${fd} FD`,
  youGet: (fd: string) => `You get today · ${fd} FD`,
  note: (date: string) => `The shipper pays the factor when it falls due, ${date}. The fee goes to the reserve.`,
  /** A brokerage's sheet only (brokerage-strings.md). */
  brokerNote: "Cashing it doesn't change what you owe carriers, or when.",
  button: (fd: string) => `Cash it now · ${fd} FD`,
  notNow: "Not now",
  cashed: (date: string, fd: string) => `Cashed ${date} · ${fd} FD received`,
  refusePaid: "This invoice is already paid.",
  refuseOwn: "Paper between your own companies can't be cashed early.",
  refusePlayer: "Invoices from player shippers can't be cashed early yet.",
  refuseLiquidation: "Your company is being wound up, so nothing can be cashed early.",
  refuseDueToday: "It's due today. It lands without a fee.",
  /** Finance › Open invoices (UX). */
  openHeader: (n: number, fd: string) => `Open invoices: ${n} · ${fd} FD`,
};
