import { economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { countWord, type NewCarrier } from "./brokerrules.js";
import { opensCityByCity } from "./localfreight.js";

/** The live levers, for lines that get no config (the first-load beats on Loads): the same windows and settlement fee as GAME_CONFIG. */
const LIVE = withLiveLevers(economyConfig);
/**
 * What the rings on the hub choice mark, and where a company may start: every starter city, or with the map opening city by
 * city (freight.openMap) the starters open today. `thin`: none of the three has much freight (hubcard.ts allThin).
 */
export function homeLine(cfg: EconomyConfig, thin = false): string {
  const rings = thin ? "The rings mark the starter cities with the best freight right now, even though it's thin." : "The rings mark where a new carrier can find freight right now.";
  return `${rings} ${opensCityByCity(cfg) ? "You can start in any starter city that's open today, and every open city shows you its freight." : "You can start in any starter city, and every city shows you its freight."}`;
}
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
  short: (cost: string, have: string) => `It costs ${cost} FD, and you have ${have}.`,
  does: "What it does",
  risk: "The one risk",
  go: (verb: string, fd: string) => `${verb} · ${fd} FD`,
  cancel: "Not now",
  lowCushion: (n: number) => `This leaves you under ${n} weeks of cushion.`,
  usedFresh: (make: string, pct: string, n: number) => `A used ${make}: ${pct} condition, ${n === 1 ? "1 rebuild" : `${n} rebuilds`} left.`,
  usedFreshRisk: (fd: string) => `Worn trucks break down more, usually far from home. A rebuild costs ${fd} FD.`,
  usedLast: (make: string, pct: string) => `A used ${make}: ${pct} of its life left, no rebuilds.`,
  usedLastRisk: (fd: string) => `It runs until it wears out. Then you scrap it for about ${fd} FD.`,
  usedAway: (hub: string, mi: string) => `It's at ${hub}, ${mi} miles from home.`,
  usedAwayRisk: "Bringing it home takes a driver and empty miles.",
  newTruck: (make: string, date: string) => `A new ${make}, ready ${date}.`,
  newRisk: "It starts losing value the day you get it, and it costs money every week it sits.",
  lease: (make: string, deposit: string, min: string) => `Leases a ${make}: ${deposit} FD deposit, at least ${min} FD a week.`,
  leaseRisk: (days: number) => `You pay at least the weekly minimum for ${days}+ days, busy or not.`,
  trailer: (type: string) => `Your own ${type} trailer, kept in your yard.`,
  trailerRisk: "It takes yard space and needs upkeep, hooked or not.",
  rebuild: "Two days in the shop, and its condition is back to new.",
  rebuildRisk: (n: number, of: number) => `This leaves ${n} of ${of} rebuilds. After the last one, it runs until it's scrap.`,
  scrap: (n: number, fd: string) => `Scraps truck ${n}. The scrapyard pays you ${fd} FD.`,
  scrapRisk: (fd: string) => `Selling it brings about ${fd} FD. You can't undo scrapping.`,
  /** Engineering's draft on the truck's line: the writer's table has no trailer scrap. */
  scrapTrailer: (type: string, fd: string) => `Scraps this ${type}. The scrapyard pays you ${fd} FD.`,
  sell: (n: number, fd: string) => `Lists truck ${n} at ${fd} FD. The price drops each week until it sells.`,
  sellRisk: "It earns nothing while it's listed and parked.",
  /** UX's line 1 for a hire (player2-ux.md section 1): the wage, a week. */
  hireCost: (fd: string) => `${fd} FD per week`,
  // Page batch P85a, item 7: with the miles the week is worked from (finance.ts driverWeekMiles).
  hire: (name: string, fd: string, mi: string) => `Hires ${name}, who's paid by the mile: about ${fd} FD a week at ${mi} miles.`,
  hireRisk: (fd: string) => `That's more than your company kept last week: ${fd} FD.`,
  /** UX's line 1 for a contract (player2-ux.md section 1). */
  contractCost: (n: number, rate: string, days: number) => `${n} loads per week at ${rate}/mi for ${days} days`,
  contract: (origin: string, dest: string, n: number, rate: string, weeks: number) => `${origin} to ${dest}, ${n} loads a week at ${rate}/mi, for ${weeks} weeks.`,
  contractRisk: "Refusing a tender costs stake money and the shipper's trust.",
  item: { apu: (n: number, cut: string) => `Cuts the fuel truck ${n} burns idling overnight by ${cut}.`, aero: (n: number, cut: string) => `Cuts truck ${n}'s fuel by ${cut}.`, tires: (n: number, cut: string) => `Cuts truck ${n}'s maintenance by ${cut}.`, sleeper: (cut: string) => `Cuts the per diem on nights away by ${cut}.` },
  itemRisk: { apu: (n: string) => `It only pays off on nights away: about ${n} weeks at this truck's pace.`, aero: (n: string) => `It pays off in about ${n} weeks at this truck's miles.`, tires: (n: string) => `It pays off in about ${n} weeks at this truck's miles.`, sleeper: (n: string) => `It only pays off if the truck often sleeps away: about ${n} weeks.` },
  paybackUnknown: "We'll know the payback once it's run a few weeks.",
  /** Engineering's drafts for the writer: the yard, a business or a facility (the writer's table has none). */
  yard: (trucks: number, bond: string) => `A yard for ${trucks} trucks, with a bond of ${bond} FD that you get back when you sell it.`,
  space: (n: number) => `Room for ${n} more of your own trailers in your yard.`,
  business: (kind: string, hub: string, bond: string) => `A ${kind} at ${hub}, with a bond of ${bond} FD that you get back when you sell it.`,
  facility: (kind: string, hub: string) => `A ${kind} at ${hub}. It ships its own freight, and you earn the margin on the goods.`,
  upkeepRisk: (fd: string) => `Upkeep costs ${fd} FD a week, whether it earns or not.`,
};

/** Every button answers (the writer's copy-player4.md, R20): BID's result, and BOOK NOW's refusal on a vetted load. */
export const ANSWER = {
  bid: (rate: string, origin: string, dest: string, hh: string) => `You bid ${rate}/mi on ${origin} to ${dest}. It clears at ${hh}.`,
  // Page batch P16, item 4: whose rule it is and in plain words ("days in business", as the wall card says it).
  // Who vets is the load's poster (board.ts vetPoster): its broker, or with none the shipper posting it itself (a hot load).
  bookVetting: (days: number, loads: number, d: number, l: number, who: VetPoster = "broker") => `This load's ${who} vets strictly: you need ${days} days in business and ${loads} loads delivered. You have ${d} ${d === 1 ? "day" : "days"} and ${l} ${l === 1 ? "load" : "loads"}.`,
  /** `nc`: standard vetting's other way in, loads delivered (brokerrules.ts newCarrier); shut once a load was released or missed. */
  bookVettingStd: (days: number, d: number, who: VetPoster = "broker", nc: NewCarrier | null = null) =>
    !nc
      ? `This load's ${who} wants ${days} days in business. You have ${d}.`
      : nc.missed
        ? `This load's ${who} wants ${days} days in business, because you've released or missed a load. You have ${d}.`
        : `This load's ${who} wants ${countWord(nc.need)} loads delivered, or ${days} days in business. You have ${nc.have} ${nc.have === 1 ? "load" : "loads"} and ${d} ${d === 1 ? "day" : "days"}.`,
  ceiling: (ceiling: string) => `That's above the ceiling. This shipper pays ${ceiling}/mi at most.`,
  lease: (make: string, hub: string, deposit: string) => `You leased a ${make} at ${hub} for a ${deposit} FD deposit. It's on the Truck tab.`,
  leaseDeposit: (fd: string, have: string) => `Deposit: ${fd} FD. You have ${have}.`,
  leaseYard: (n: number, m: number) => `Your yard holds ${n} trucks. This lease makes ${m}.`,
  leaseMax: (n: number) => `You can lease ${n} trucks at most.`,
  leaseRow: (fd: string, min: string) => `Lease another truck · ${fd} FD deposit · at least ${min} FD per week`,
  poach: (name: string, day: string) => `Offer sent to ${name}. They'll answer by ${day}.`,
  poachRow: (day: string) => `Offer pending · answer by ${day}`,
  /** Past the deadline the engine settles it only at a day's close with their truck stopped (labor.ts dailyLabor, free); the writer's. Not shown with labor.hiring.settleAtStop on, which settles it the hour the truck stops. */
  poachRowLate: "Offer pending · past its deadline. They'll answer at the end of the day, once their truck stops.",
  /** UX's words (player2-ux.md section 7), for the writer: how an offer ended, on the row where it was made. */
  poachAccepted: (name: string, truck: number | null) => `${name} accepted${truck ? ` and starts on Truck ${truck}` : ""}.`,
  poachStayed: (name: string, from: string) => `${name} is staying with ${from}.`,
  poachLow: (name: string, fd: string) => `${name} makes ${fd}/mi now. You'd have to beat it.`,
  unstakeDone: (fd: string, date: string) => `Unstaking ${fd} FD. You get it back on ${date}.`,
  unstakeNowDone: (back: string, burned: string) => `${back} FD back now. ${burned} FD gone for good.`,
  unstakeNone: "You have nothing staked.",
};

/** One true reason, where the wall is (the writer's copy-player5.md, R22): the engine's first refusal, vetting before local-first. */
export const WALL = {
  // Page batch P16, item 4: the board's chips and load sheet in the wall card's plain words ("days in business").
  // Who vets is the load's poster (board.ts vetPoster): its broker, or with none the shipper posting it itself (a hot load).
  vettingStandard: (days: number, date: string, who: VetPoster = "broker", nc: NewCarrier | null = null) =>
    !nc
      ? `Its ${who} wants ${days} days in business. You'll have them on ${date}.`
      : nc.missed
        ? `Its ${who} wants ${days} days in business, because you've released or missed a load. You'll have them on ${date}.`
        : `Its ${who} wants ${countWord(nc.need)} loads delivered, or ${days} days in business. You've delivered ${nc.have === 0 ? "none so far" : nc.have}.`,
  vettingStrict: (days: number, n: number, d: number, l: number, who: VetPoster = "broker") => `Its ${who} vets strictly: ${days} days in business and ${n} loads delivered. You have ${d} days and ${l} loads.`,
  vettingStrictDate: (days: number, date: string, who: VetPoster = "broker") => `Its ${who} vets strictly: you need ${days} days in business, and you'll get there on ${date}.`,
  localFirst: (hh: string) => `Local carriers go first until ${hh}, then everyone else.`,
  hot: "A hot load needs a team.",
  /** R22: one line under the board's header when every load in reach fails the same wall (engineering's, for the writer). */
  everyLoad: (reason: string) => `There's nothing in reach you can take. ${reason}`,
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
  whyIdle: (reason: string) => `There's nothing in reach you can take. ${reason.replace(/\.$/, "")}.`,
  whyIdlePays: (n: number) => (n === 1 ? "1 load in reach pays over break-even." : `${n} loads in reach pay over break-even.`),
  doingLoading: (place: string, hh: string) => `It's loading at ${place} and should be done around ${hh}.`,
  doingResting: (place: string, hh: string) => `It's resting near ${place} and rolls again at ${hh}.`,
  /** The writer's return.doingDock. */
  doingDock: (place: string, when: string) => `It's waiting at ${place}. The dock opens ${when}.`,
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
  awayTest: "Nothing moved while you were away. The test world waits for you.",
  month: (month: string, fd: string) => `${month} closed while you were away, and you kept ${fd} FD.`,
  ok: "OK",
  late: (n: number) => (n === 1 ? "a late load" : `${n} late loads`),
  ticket: (n: number) => (n === 1 ? "a ticket" : `${n} tickets`),
  /** The writer's awayTrouble items: a breakdown (from the month's books, R9). */
  breakdown: (n: number) => (n === 1 ? "a breakdown" : `${n} breakdowns`),
};

/** What limits the fleet, the binding cap first (the writer's copy-player4.md, R19). */
export const CAPS = {
  line: (n: number, binding: string, others: string) => `You can run ${n}: ${binding}.${others ? ` ${others}` : ""}`,
  /** Before the company files its authority (token.fees): the limit until then, and the cap that binds once it's filed. */
  unfiled: (n: number, cap: number, binding: string, others: string) => `You can run ${n} ${n === 1 ? "truck" : "trucks"} until you file your authority. Filing raises that to ${cap}: ${binding}.${others ? ` ${others}` : ""}`,
  binding: { yard: (n: number) => `your yard holds ${n}`, stake: (n: number) => `your stake allows ${n}`, managers: (n: number) => `your operations managers cover ${n}`, company: (n: number) => `the company limit is ${n}` },
  yardsOpen: (date: string) => `Yards open ${date}.`,
  stake: (n: number) => `Staking allows ${n}.`,
  /** The caps above the binding one, in the same form (engineering's, from Staff's rule and caps.binding.company). */
  managersNone: (n: number) => `Over ${n} trucks you need an operations manager.`,
  managers: (n: number) => `Your operations managers cover ${n}.`,
  company: (n: number) => `The company limit is ${n}.`,
};

/** The staking page (R19). */
export const STAKE = {
  total: (fd: string) => `Staked · ${fd} FD total`,
  discount: (pct: string) => `Discount · ${pct} on fuel, maintenance, rebuilds, insurance and board fees`,
  termFree: (days: number) => `Term · none: unstake any time, back in ${days} days`,
};

/** Doors that say what opens them (the writer's copy-player2.md, R7). */
export const DOOR = {
  yardFull: (n: number, m: number) => `Your yard holds ${n} trucks. This order makes ${m}.`,
  /** The other caps, in the same pattern (engineering's, on the writer's form). */
  capFull: (binding: string, m: number) => `${binding.charAt(0).toUpperCase()}${binding.slice(1)}. This order makes ${m}.`,
  yardTrailer: (n: number, m: number) => `Your yard holds ${n} trailers. This makes ${m}.`,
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
  confirmEmpty: (hub: string) => `Runs the truck empty to ${hub} to look for a load there.`,
  confirmRisk: "Empty miles earn nothing. A load that way might pay for the trip.",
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
  lead: (days: number) => `This is every FD the game paid out and took back in the last ${days} days. These are the world's own books, published monthly, and everyone sees the same page.`,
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
    watch: "Security: watch. Nights here raise your insurance a little.",
    risky: "Security: risky. Nights here raise your insurance.",
  } as Record<SecurityBand, string>,
  label: "Security",
  here: "Security here",
  atHub: "Security at the hub",
  tip: (band: SecurityBand) => `Security: ${band}`,
};

export const LOGIN = {
  /** The story in one line, under the logo (ui/TitleLine.tsx). Jeff's own words: they stay as they are. */
  line: "The fleets went dark. The freight didn't.",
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
  updateHover: (theirs: string, ours: string) => `The live world is on rules ${theirs}, and this page is on ${ours}. Reload in a little while.`,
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
    "Machines used to run trucking, until a hack wiped out everything they knew in one night. The freight never stopped, and now it needs people again. That's us.",
    "This is America's freight market, live. Every truck out there wants the same loads we do, and not one of them is waiting for us. Rude, but honest.",
    "Find a load, haul it, get paid, keep the truck alive. Then do it again, which is the part nobody puts on the poster.",
    "You'll start the way most people do: one leased truck, a little money, and you behind the wheel. Every fleet was small once. First, pick a home city.",
  ],
  next: "Next",
  /** Her one line over the three ringed cities: the intro and the rings' rule stay behind her chevron (`intro`, `home`). */
  pick: "I'm Julia. Pick a home city. These three have freight right now. I checked.",
  /**
   * Her line when none of the three reads more than thin (hubcard.ts allThin): what the cities' own lines say, calmly. The
   * reading is a share (few of the loads posted clear a starter's bar), not an empty board, so she says they go fast.
   */
  pickThin: "I'm Julia. Pick a home city. Freight is thin in all three right now. There aren't many loads that pay well, and they go fast. Quick thumbs win.",
  /**
   * Her line when the three are mixed, some under "good" and not all thin (hubcard.ts allFine, allThin): they are still the
   * best freight among the starters, but not all of it is good, so she doesn't say she checked they have freight.
   */
  pickMixed: "I'm Julia. Pick a home city. These three have the best freight right now, but some of it is thin. The good loads go early.",
  /** Her chevron's label, open and shut. */
  moreOpen: "Show everything Julia says",
  moreShut: "Show less",
  home: homeLine(LIVE),
  homeThin: homeLine(LIVE, true),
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
  yard: (fd: string) => `Yard: ${fd} FD per week per truck past the first`,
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
  thin: (month: string) => `Freight is thin here in ${month}. New carriers wait.`,
  littleThin: (month: string) => `A little thin in ${month}. The good loads go early.`,
  fine: (month: string) => `Freight is good here in ${month}.`,
  busy: (hub: string, month: string) => `${month} is busy season out of ${hub}.`,
};

/** The market's mood (freight.ts marketMood): the writer's copy-player1.md row 13, on the feed and, unchanged, on the hub cards (none there when normal). */
export const MARKET = {
  // Client batch 6 (the writer): it reads rates, the last week's against the four weeks before, as the country line does.
  feed: { booming: "Rates are climbing across the country. The last week ran well above the four weeks before.", slumping: "Rates are falling across the country. The last week ran well under the four weeks before.", steady: "Rates across the country are back near where they were over the four weeks before." },
  card: { booming: "Freight is booming across the country. Rates are climbing, so book what pays.", slumping: "Freight is slumping across the country. Expect thin boards and lower rates for a while." },
};

/** The starter hubs' character lines, their one-line pick (`short`, on the first screen) and default company names; any other hub: no line and no default name. */
export const STARTERS: Record<string, { character: string; short: string; name: string }> = {
  DAL: { character: "The middle of the country. Freight leaves in every direction, and so will you.", short: "The middle. Freight goes every way.", name: "Trinity River Freight" },
  LAX: { character: "The ports run day and night. There's plenty of van freight going out, but it's crowded and expensive to insure here.", short: "Ports, plenty of vans, pricey insurance.", name: "Harbor Gate Transport" },
  PHX: { character: "More trucks come in than freight goes out, but locals get first call and living here is cheap.", short: "Cheap to live; locals get first call.", name: "Saguaro Line Freight" },
  CHI: { character: "This is where the rails and the interstates meet. There's freight to anywhere, most of the year.", short: "Where the rails meet the interstates.", name: "Lakefront Hauling" },
  HOU: { character: "This is port and refinery country. Flatbed freight goes out heavy, and the vans keep up.", short: "Port and refineries. Heavy flatbeds.", name: "Ship Channel Freight" },
  ATL: { character: "The Southeast's crossroads. Most of the region's freight passes through on its way somewhere.", short: "The Southeast's crossroads.", name: "Peachtree Line Freight" },
  EWR: { character: "The ports of New York are next door. There's plenty to haul, the roads are tight, and the insurance companies know it.", short: "New York's ports. Tight roads.", name: "Meadowlands Transport" },
  MEM: { character: "The river, the rails and the air freight meet here. Vans leave full, and living here is cheap.", short: "River, rails, air. Cheap to live.", name: "Bluff City Freight" },
  CMH: { character: "You're a day's drive from half the country. Vans leave full, and the insurance is the lowest on the list.", short: "A day from half the country.", name: "Scioto Freight Lines" },
  MIA: { character: "This is the end of the road. Freight comes in by the boatload, and the only way out is north.", short: "End of the road. Every load heads north.", name: "Biscayne Freight" },
};
export const defaultName = (id: string): string => STARTERS[id]?.name ?? "";

export const NAMING = {
  line: (hub: string) => `${hub} it is. Name the company, or keep my name for it.`,
  /** Behind her chevron on the naming screen: what the old line said. */
  lineMore: "Your company's home is permanent. You can't move it later.",
  field: "Company name",
  howYouStart: "How you start",
  ownerOperator: "Owner-operator",
  ownerOperatorNote: "You and one leased truck, just like the live world.",
  smallFleet: "Small fleet",
  smallFleetNote: (fd: string) => `Two used trucks and ${fd} FD, to try running a fleet.`,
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
  notStarter: (hub: string) => `${hub} is a fine place to deliver to, but not a home yet. Pick a circled city.`,
  /**
   * Under a closed starter hub's card (freight.openMap), after the engine's own words on what opens it: the starters open
   * today (none: the ringed ones).
   */
  startOpen: (open: string[]) => (open.length ? `You can start in ${open.length > 1 ? `${open.slice(0, -1).join(", ")} or ${open.at(-1)}` : open[0]} today.` : "Start in one of the circled cities for now."),
};

/**
 * A city the map hasn't opened yet (freight.openMap) where a screen would send a truck or buy something: shown as closed
 * with Julia's one line on what opens a city (the city pane, the business picker), or left out of a list of places (the
 * Truck card's Send to, the ways out, the dealer's facility sites, the best markets), the list then saying so.
 */
export const CLOSED = {
  /** What opens a city, in her words: the engine's rule (openMap.ts dailyOpenMap), plainly. */
  opens: "The map opens the next city once there are enough trucks in the open ones.",
  /** The city pane's run line, in place of Send to. */
  noRun: (hub: string) => `${hub} isn't open yet, so trucks don't run there.`,
  /** The business picker's option for a closed city. */
  option: (hub: string) => `${hub} (not open yet)`,
  /** A business's Open or a site's Build button at or near a closed city: its label, and why it is shut. */
  shut: "Not open yet",
  shutWhy: (hub: string) => `${hub} isn't open yet, so you can't open anything there. The map opens the next city once there are enough trucks in the open ones.`,
  /** The business card at a closed city: nothing can be bought or built there. */
  noBusiness: (hub: string) => `${hub} isn't open yet, so you can't open anything there, in town or on the interstate nearby.`,
  /** Under a list that leaves the closed cities out (the dealer's facility sites). */
  openOnly: "Open cities only.",
};

export const ARRIVAL = {
  line: (hub: string, share: string) => `This is ${hub}, your home. You drive one leased Workhorse, a dry van. The lessor keeps ${share} of every load. Let's find you one.`,
  /** A small fleet's arrival (test build): two used trucks of its own, no lessor (the writer, 2026-11-03). */
  lineFleet: (hub: string) => `This is ${hub}, your home. You own two used trucks, a van and a reefer, so no lessor takes a share. Let's find loads.`,
  showBoard: "Show me the board",
  /** Under the arrival line (the writer's copy-player1.md, row 18). */
  fd: "FD is the game's money, and it's a crypto token. You earn it hauling and spend it running trucks.",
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
  noneFromPoster: (name: string) => `${name} has nothing within reach of this truck. Clear the filter to see every load.`,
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
  noHot: "Nothing in reach is headed to a hot market this round. The tightest markets come first.",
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
  /** In its last rounds; `rising`: its rate goes up each round until the pickup closes (windowsui.ts ratePath). */
  stripCloses: (when: string, rising = false) => `closes ${when}${rising ? " · rate rising" : ""}`,
  stripDeliver: (when: string) => `deliver by ${when}`,
  stripEmpty: (dh: number) => `${dh} mi empty`,
  stripA11y: (dh: number, pickupBy: string | null, deliverBy: string) => `${dh} mi empty to the pickup, ${pickupBy ? `pick up by ${pickupBy}, ` : ""}deliver by ${deliverBy}`,
  sortLabel: "Sort",
  filterOn: (n: number) => `Filter · ${n}`,
  more: (n: number) => `Show ${n} more`,
  /** When nothing on the board pays the truck: what it is, and what to do. */
  nonePaysTitle: (truck: number) => `Nothing here pays Truck ${truck}`,
  nonePaysBid: (n: number) => `If it wins, a bid above Book now pays on ${n === 1 ? "1 load. Open it" : `${n} loads. Open one`} and bid.`,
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
  tonightShoulder: "No legal stop in reach, so it's the shoulder.",
  /** A load the dispatcher booked, with no legal stop in today's reach (QA, carry-over row 4; the writer's line). */
  tonightDispatcher: "Tonight your dispatcher picks the stop on the way.",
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
  heldValue: (fd: string) => `Held toward your truck · ${fd} FD total`,
  /** The writer's copy-player3.md: the hold is the player's own money, counted in full, and why it's a share of each load. */
  heldNote: (holdPct: string) => `This is your own money. ${holdPct} of each leased load goes here, so you never have to pay the deposit all at once. All of it counts when you buy.`,
  owed: "Owed to you",
  colLoad: "Load",
  colFd: "FD",
  colDue: "Due",
  nothingOwed: "Nobody owes you anything yet. Your first invoice will show up here.",
  nothingOwedLease: "While you lease, the lessor pays you on delivery. Invoices start when you have your own truck.",
  week: "This week's costs",
  leaseMin: "Lease minimum",
  insurance: "Insurance",
  yard: "Yard",
  perDiem: "Per diem",
  perDiemValue: (fd: string) => `${fd} FD per day`,
  standing: "Standing",
  miles: (n: string) => `${n} Miles · your standing in the beta`,
  loans: "Loans",
  loansLead: (ltv: string, rate: string, weeks: number, missed: number) => `You can borrow against a truck you own: up to ${ltv} of its value, at ${rate} a week, over ${weeks} weeks. If you miss ${missed} payments in a row, the lender takes the truck.`,
  borrowUpTo: (n: number, fd: string) => `Truck ${n}: borrow up to ${fd} FD`,
  borrow: "Borrow",
  loanOwed: (n: number, fd: string) => `Loan on truck ${n}: ${fd} FD owed`,
  missed: (n: number) => `${n} missed`,
  repay: "Repay",
  /** R4 (the director, director-player1.md): the fold starts closed and says the token is later. */
  token: "The token (later)",
  red: (weeks: number, limit: string) => `You're in the red. If ${weeks} weekly checks in a row find you more than ${limit} FD under, the company is liquidated.`,
};

/** The debt line on the badge and Money (engineering's, for the writer): the engine's own figures (figures.ts debtCountdown). */
export const DEBT = {
  /** `moves`: what the company can do; a brokerage's are PENDING.debtMovesBroker. */
  line: (cash: string, limit: string, n: number, of: number, day: string, moves = "Get loads moving, sell or park a truck, or put money in.") => `You're ${cash} FD in the red, past the ${limit} FD debt limit. That's ${n} of ${of} weekly checks in debt. The next is ${day}. ${moves}`,
  count: (n: number, of: number, day: string) => `${n} of ${of} weekly checks in debt. The next one is ${day}.`,
  /** R9's badge row (engineering's, for the writer): the figure and the count; its What now? button gives the move. */
  badge: (cash: string, n: number, of: number, day: string) => `You're ${cash} FD in the red, ${n} of ${of} weekly checks in debt. The next is ${day}.`,
};

/** The dispatcher and its two states (copy-first-ten-minutes.md, S9). */
export const DISPATCHER = {
  title: "Your dispatcher",
  switchLabel: "Bid for me while I'm away",
  waiting: "Your first load is your call. After that, your dispatcher can bid while you're away.",
  afterFirst: "From now on, your dispatcher bids when you don't. Check the rules before you go.",
  /** R1 (the director, director-player1.md and -player2.md): the choice is the player's; one button turns the dispatcher on. */
  letBid: "Let the dispatcher bid",
  offerFleet: "Bid for one truck yourself, or let the dispatcher run both.",
  /** Engineering's draft for the writer: the first time the player runs faster than Day a minute with the dispatcher off. */
  offerSpeed: "At this speed, rounds go by while you're looking away. The dispatcher can bid for you.",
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
  defaults: "Dispatcher rules reset.",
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
    fleet ? `Home is ${hub}. You have two used trucks and no lessor. Technically, that's a fleet.` : `Home is ${hub}. You drive one leased truck, and the lessor keeps ${share}. It's lean. I approve.`,
  ],
  /** Behind her chevron on Truck: the home, the truck card, the dispatcher. */
  // Page batch P4, L6: `limits` (dispatcher.limits shown): no line says the truck moves on its own, so it ends at "Don't let it sit."
  truckMore: (hub: string, share: string, fleet: boolean, limits = false): string[] => [
    fleet
      ? `This is ${hub}, and this is home. You have two used trucks of your own, a van and a reefer, and no lessor takes a share. That's twice the earning, twice the fuel, and twice the things that can break. Technically, it's a fleet. I've seen smaller.`
      : `This is ${hub}, and this is home. My clipboard says you have one leased Workhorse with a dry van, and you're driving it. The lessor owns the truck, does the maintenance and keeps ${share} of every load. The rest is yours. It's a company of one. That's lean, and I approve.`,
    `${fleet ? "The cards below are your trucks. Each one shows" : "The card below is your truck. It shows"} where the truck is, what it pulls, its condition and fuel, and the driver's hours, which are yours. "Waiting at ${hub}" means it has no load. A waiting truck earns nothing and still costs you money${limits ? ". Don't let it sit." : ", so it won't wait long."}`,
    fleet
      ? `Under them is your dispatcher, a set of rules the company bids by when you're away. It's off until you say so. Bid on one load yourself to learn what a good one looks like, or let the dispatcher run both trucks from the start. The board is under Loads.`
      : `Under it is your dispatcher, a set of rules the company bids by when you're away. It's off for now. Your first load is your call, so you learn what a good one looks like before a rule does it for you. The board is under Loads. Let's go.`,
  ],
  showBoard: "Show me the board",
  /** On Loads, one line; `loadsRed` when nothing on the board is green (sitsui.ts boardBeats). */
  loads: (_trailer: string, _r1: string, _r2: string): string[] => ["The big number is your profit. Tap a green one, then tap Book now."],
  loadsRed: "Nothing's green today. Tap the closest to green, then Book now. Parked trucks don't pay.",
  /** Behind her chevron on Loads: the cards, the chip, Book now and Bid, the sorts, and what a first load looks like. */
  loadsMore: (trailer: string, r1: string, r2: string): string[] => [
    `This is every open ${trailer} load within reach of your truck, with ${LIVE.windows.enabled ? "the pickups that close soonest" : "the nearest ones"} first. Each card is one load. The big number is your profit. Next to it are the pickup, the delivery, the miles and the rate. The bar shows the trip to scale: dashes for empty miles, solid for the haul.`,
    `That big number is the one that matters. It's your profit at the posted rate after fuel, tolls, the lessor's share if you have one${LIVE.token.settlementFee?.enabled ? `, the ${pctOf(LIVE.token.settlementFee.share)} settlement fee` : ""}, and those empty miles. Green makes money. Red loses money, no matter how good the rate looks. A gray label tells you why you can't take that load yet.`,
    `There are two ways to take a load. Book now pays the posted rate, and the load is yours this minute. Bid asks for more and waits for the next round, at ${r1} or ${r2}. The shipper takes the best bid under its ceiling, the most it will pay. Bid too high, and you'll watch someone else haul it.`,
    `${LIVE.windows.enabled ? "Pickup, Nearest and Best pay sort the cards. Pickup puts the ones that close soonest on top." : "Nearest and Best pay sort the cards."} Hot markets starts with loads going to cities that have more loads than trucks. That's where the next load finds you, instead of the other way around. Filter narrows the list by destination, empty miles or commodity.`,
    `For a first load, look for a green number, few empty miles, and a destination where your next load is easy to find. The load's page tells you that. Tap a card, read the money, then tap Book now or Bid. The rest of the game waits behind this one load, so take your time, but not all of it.`,
  ],
  gotIt: "Got it",
  /** A locked tab tapped, and its title while locked. */
  locked: "First, you need a load. Money, More and the rest open as soon as you have one.",
  lockedTitle: "Opens with your first load",
  /** Once the first load is booked or bid: the caption, once. */
  unlocked: "It's yours. Money and More are open now. Watch the map. I'll say when it's paid.",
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
  quietNote: "Mutes Julia's remarks on tabs and cards in this browser. Her walkthrough steps and What now? stay on.",
};

/** The Truck tab (copy-first-ten-minutes.md, S6; copy-audit.md's rewrites). */
export const TRUCK = {
  leased: (share: string) => `leased: the lessor keeps ${share} of every load`,
  secondLease: (share: string, min: string) => `second lease: the lessor keeps ${share} of every load, at least ${min} FD per week`,
  owned: (fd: string) => `owned · worth ${fd} FD`,
  idle: (place: string, next: string) => `Idle at ${place} · next round ${next}`,
  needsYou: "Needs you",
  homeTime: (who: string, until: string) => `On home time: ${who} off until ${until}. Nobody bids for this truck until then.`,
  tired: "A tired driver crashes more, drives slower and loses morale.",
  noLoadsInRange: (trailer: string, maxDh: number, hub: string) => `There are no ${trailer} loads within ${maxDh} mi of ${hub}, your dispatcher's empty-mile limit.`,
  sendEmpty: (hub: string, mi: number) => `Send empty to ${hub} · ${mi} mi`,
  bidByHand: "Bid by hand",
  noDriver: (n: number) => `Truck ${n} has no driver, so it can't make money.`,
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
  woundUp: "The company is being liquidated. It's shut down, and any trucks it owns are being sold to pay what it owes.",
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
  offer: (from: string, to: string, perWeek: number) => `Contract offer: ${from} → ${to}, ${perWeek} ${perWeek === 1 ? "load" : "loads"} per week`,
  seeOffer: "See the offer",
  result: (won: boolean) => (won ? "Your bid won: the result" : "Your bid's result is in"),
  seeResult: "See the result",
  /** R16 (the writer's copy-player4.md needs.notice): an unhappy driver on notice. */
  notice: (name: string, date: string) => `${name} leaves ${date} unless you raise pay.`,
  noticeButton: "Raise pay",
  /** The UX spec's line: what an empty seat costs while it waits. */
  noDriver: (n: number, fd: string) => `Truck ${n} has no driver and costs ${fd} FD a day just sitting there.`,
  hire: "Hire",
  hireDispatcher: "Hire a dispatcher",
  /** The writer's needs.truckDown. */
  truckDown: (n: number, place: string, when: string) => `Truck ${n} is broken down at ${place}, back on the road ${when}.`,
  seeTruck: "See the truck",
  /** The writer's needs.rebuildDue. */
  rebuildDue: (n: number, pct: string) => `Truck ${n} is worn down to ${pct} condition. A rebuild would reset it.`,
  rebuild: (fd: string) => `Rebuild · ${fd} FD`,
  defects: (n: number, defects: number) => `Truck ${n} has ${defects === 1 ? "a defect. It raises" : `${defects} defects. They raise`} the odds of a crash or breakdown, and an inspection will find ${defects === 1 ? "it" : "them"}.`,
  fix: (fd: string) => `Fix · ${fd} FD`,
  whatNow: "What now?",
  /** R22 (the writer's copy-player5.md needs.stuck, needs.stuckPays): the moment a truck is idle with nothing to take. */
  stuck: (n: number, place: string, reason: string) => `Truck ${n} is idle at ${place}. ${reason.replace(/\.?$/, ".")}`,
  stuckPays: (n: number, place: string) => `Truck ${n} is idle at ${place}, and nothing in reach pays.`,
  waysOut: "See the ways out",
};

/**
 * R18 (the writer's copy-player4.md): the compliance page's lines, R6's season risk for each option, and the safety
 * record's steps as Needs-you items (the director: a revocation is never the first news).
 */
export const POLICY = {
  lead: "Every setting except Legal breaks the law. Inspections and audits will catch up with you.",
  hos: {
    legal: "This is the legal limit. There's nothing here for an inspector to fine you for.",
    hot: "You falsify logs on rush loads. Inspections bring fines, and tired drivers crash more.",
    always: "You falsify logs on every trip. That brings fines, out-of-service orders, an audit, and tired drivers who crash.",
  },
  speed: {
    legal: (avg: number) => `A legal truck averages about ${avg} mph over a trip, counting towns and mountain grades.`,
    hot: "You speed on rush loads. That brings tickets, and crashes are deadlier.",
    always: (avg: number, fast: number) => `A legal trip averages ${avg} mph. To average ${fast}, you have to run well over the limit on every open road.`,
  },
  maintDeferred: "Defects build up. Inspectors park the truck, and it breaks down more.",
  confirm: {
    hosAlways: "Over a season, an owner-operator who does this loses more than an honest twin earns. A fleet loses three quarters of what its honest twin earns. Nearly every one loses its authority.",
    hosHot: "This is a gamble on every rush load. Any inspection can find the falsified logs.",
    speedAlways: "Over a season, this leaves an owner-operator about a seventh poorer and a fleet about a third poorer, mostly from crashes.",
    speedHot: "Every rush load risks a ticket, and any crash is deadlier.",
    maintDeferred: "Over a season, this leaves you about a fifth poorer, from breakdowns and days out of service.",
  },
  /** Engineering's, for the confirm card's "does": the options being switched on, in the page's own option names. */
  does: (parts: string[]) => `Sets ${parts.join(", ")}.`,
  /** Under the choices: where they show, and who else picks from them (policyOthers). */
  record: "What inspectors find, and what a crash turns up, goes on the record above.",
  others: {
    /** A world of the game's companies (population.humansOnly off): the rule bots, in a shared world or a test world. */
    game: "The game's own companies choose from the same options.",
    /**
     * A test world under population.humansOnly with stand-ins in it or coming: each stand-in is an honest carrier, on legal
     * hours, legal speed and full maintenance whatever its conduct draw (agents ruleBots.ts, the stand-in's persona).
     */
    standIns: "The stand-in companies choose from the same options, and all of them keep to the law.",
    /** A world of people's companies with none run by the game (the shared world under population.humansOnly). */
    people: "Every other company here is run by a person, who chooses from the same options.",
    /** A test world under population.humansOnly that opens with no stand-ins and adds none: no other company picks from them. */
    none: "This test world gets no stand-ins, and the game doesn't run any companies here, so nobody else picks from these.",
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
  auditDue: (date: string) => `An auditor will review your record on ${date}.`,
  /** The audit's why (the writer's: alerts are the record's current ones). */
  auditWhy: (n: number) => `${n} safety alert${n === 1 ? "" : "s"} on your record.`,
  auditResult: (rating: string) => `Audit: ${rating}.`,
  consequence: { conditional: "Strict-vetting brokers won't load you, and your insurance rises.", unsatisfactory: "Most brokers won't load you. A second Unsatisfactory revokes your authority." },
  /** An alert before its audit has a date (the writer's). */
  alert: (areas: string, days: number | null) => `Safety alert: ${areas}. An auditor will review your record${days ? ` within ${days} days` : ""}.`,
  /** The items' button (the writer's): each opens the safety card. */
  button: "Your safety record",
  /** Under Unsatisfactory while the revocation date stands (the writer's). */
  revokes: (date: string) => `Your authority will be revoked on ${date} unless the follow-up audit clears you.`,
};

/** Step 9 when the used lot can't serve it (Jeff, 2026-11-02: the step reads the gap). The producer's draft; the writer will word it. */
export const STEP9 = {
  loanNow: (need: string) => `A new rig on a loan takes ${need} FD now, and you have it. You can buy on a loan at the Dealer.`,
  /** A carrier's listing the company can buy now (QA's step-9 replay; the writer's string). */
  listing: (what: string, ask: string) => `Another carrier is selling a ${what} for ${ask} FD, and you have the cash. It's at the Dealer.`,
  gap: (need: string, have: string, dep: string, when: string) => `A new rig on a loan takes ${need} FD now, and you have ${have} FD${dep}. The used lot restocks ${when}. A few more loads will close the gap.`,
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
  linkLoans: (owed: string, weekly: string) => `Loans: ${owed} FD owed · ${weekly} FD per week ›`,
  /** The writer's (copy-player2.md R7, money.loansOnOrder). */
  linkLoansOnOrder: (owed: string, n: number, weekly: string) => `Loans: ${owed} FD owed, for ${n} truck${n === 1 ? "" : "s"} on order · ${weekly} FD per week ›`,
  linkNoLoans: "Loans: none ›",
  stateNet: (days: number) => `Net ${days}`,
  stateQuick: "Quick pay",
  /** On the lessor's truck, as the Finance card's header says (QA's Finance replay; the writer's string). */
  stateLessor: "On delivery, by the lessor",
  stateContract: (date: string) => `Factoring until ${date}`,
  // Card 1: before your first truck.
  firstTitle: "Before your first truck",
  firstLead: "With your own truck, shippers pay you later, but the costs come right away. Keep a month of costs in cash.",
  firstMonth: "Running one truck, per month",
  firstMonthValue: (fd: string) => `${fd} FD`,
  firstPays: "Shippers pay you",
  firstPaysValue: (days: number) => `${days} days after delivery`,
  firstDeposit: "Your lease deposit",
  firstDepositValue: (fd: string) => `${fd} FD · counts toward the truck`,
  firstCash: "Your cash",
  firstEnough: "You're covered.",
  firstShort: (short: string) => `You're ${short} FD short of a month. Quick pay or factoring would close the gap, but both cost money.`,
  firstDealer: "Go to the Dealer",
  // Card 2: getting paid.
  paidTitle: "Getting paid",
  headNet: (days: number) => `Net ${days}: paid ${days} days after each delivery.`,
  headQuick: (pct: string) => `Quick pay: paid on delivery, ${pct} off each load.`,
  headContract: (rate: string, date: string) => `Factoring: paid on delivery, ${rate} off every load, until ${date}.`,
  headLeased: "On the lessor's truck you're paid the day you deliver.",
  leasedNote: "Opens when you have a truck of your own.",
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
  rowFactor4: (fd: string, month: string) => `On your average load: ${fd} FD · about ${month} FD per month`,
  whatQuick: (pct: string) => `Quick pay: each load is paid on delivery, less ${pct}. There's no contract, and you can stop any time.`,
  whatFactor: (months: number) => `Factoring: an outside company pays every invoice on delivery and keeps a share. The contract runs ${months} game months.`,
  risk: "Both take a fee on every load. On a thin load, the fee can eat the whole profit.",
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
  underRenew: (rate: string, n: number) => `It renews at the rate for your fleet size that day: ${rate} at ${n} truck${n === 1 ? "" : "s"}.`,
  underNet: (days: number, date: string) => `Then Net ${days} from ${date}.`,
  underQuick: (date: string) => `Then quick pay from ${date}.`,
  exLeased: "Leased trucks: the lessor still pays you on delivery, with no fee.",
  exPlayers: (days: number, n: number, fd: string) => `Loads for player shippers still take ${days} days to pay, even under contract: ${n} load${n === 1 ? "" : "s"}, ${fd} FD.`,
  foldRates: "Your rate by fleet size",
  foldRow: (n: number, rate: string) => `${n} truck${n === 1 ? "" : "s"} · ${rate}`,
  you: "you",
  brokerHead: (rate: string) => `Factoring: ${rate} of each load, flat.`,
  brokerBond: (owed: string, bond: string) => `Owed to carriers: ${owed} of your ${bond} FD bond`,
  brokerNote: "Factoring doesn't raise the limit on what you can owe carriers.",
  // Card 3: credit.
  creditTitle: "Credit",
  creditScore: (score: number, band: string) => `Credit ${score} of 100 · band ${band} (A is best, E worst)`,
  creditGets: (down: string, rate: string, n: number) => `Truck loans: ${down} down · ${rate} per week · up to ${n} loans at once`,
  creditMoves: "What moves it",
  creditOnTime: "Loads paid on time",
  creditAge: "License age",
  creditAgeValue: (days: number, years: number) => `${days} days of ${years} years`,
  creditClaims: "Claims on record",
  loanRow: (n: number, kind: string, owed: string, weekly: string, weeks: number) => `Truck ${n} · ${kind} · ${owed} FD owed · ${weekly} FD per week · ${weeks} weeks left`,
  /** Engineering's draft for the writer: a purchase loan on a truck not yet delivered. */
  loanRowOnOrder: (kind: string, owed: string, weekly: string, weeks: number) => `On order · ${kind} · ${owed} FD owed · ${weekly} FD per week · ${weeks} weeks left`,
  loanPurchase: "purchase loan",
  loanEquipment: "loan",
  missed: (n: number, all: number) => `${n} ${n === 1 ? "payment" : "payments"} missed. If you miss ${all} in a row, the lender takes the truck.`,
  payOff: (fd: string) => `Pay off · ${fd} FD`,
  youHave: (fd: string) => `You have ${fd} FD`,
  borrowRow: (n: number, fd: string, rate: string, weeks: number) => `Truck ${n} · up to ${fd} FD at ${rate} per week over ${weeks} weeks`,
  /** The writer's (copy-player2.md R7): a truck already pledged says so, with no button. */
  borrowNone: (n: number) => `You can't borrow on Truck ${n}: there's already a loan against it.`,
  borrow: "Borrow",
  borrowTitle: (n: number) => `Borrow against truck ${n}`,
  borrowGet: "You get",
  borrowWeekly: "Weekly payment",
  borrowWeeklyValue: (fd: string, weeks: number) => `${fd} FD for ${weeks} weeks`,
  borrowRepo: (n: number) => `Miss ${n} in a row and you lose the truck`,
  borrowGo: (fd: string) => `Borrow ${fd} FD`,
  leaseRow: (n: number, share: string, min: string, deposit: string) => `Truck ${n} · leased · ${share} of every load, at least ${min} FD per week · ${deposit} FD deposit held`,
  leasesAt: "You take out leases at the Dealer.",
  stateADeposit: (fd: string) => `Your lease deposit: ${fd} FD counts toward your first truck.`,
  noLoans: "No loans.",
  noLeases: "No leases.",
  // Card 4: staking (the tier rows go with the lever, when the lock discounts switch on).
  stakeTitle: "Staking",
  stakeBelow: (n: number, fd: string, to: number) => `Staking: you need it to run more than ${n} trucks (${fd} FD to run up to ${to}).`,
  /** When the yard binds before the stake's count (the gamer: 20,000 FD "to run up to 10" while the yard held 5): no count the yard won't allow. */
  stakeBelowYard: (n: number, fd: string, yard: number) => `Staking: you need it to run more than ${n} trucks (${fd} FD for the next tier), but your yard limits you to ${yard} until you buy more space.`,
  stakeMay: (n: number, run: number) => `You can run ${n} trucks · you run ${run}`,
  stakeTo: (n: number, fd: string) => `To run ${n}: stake ${fd} FD`,
  stakeDiscount: (pct: string) => `Discount now: ${pct}`,
  stakeField: "FD to stake",
  stake: "Stake",
  unstake: (days: number) => `Unstake (back in ${days === 1 ? "1 day" : `${days} days`})`,
  unstakeNow: (pct: string) => `Unstake now (${pct} back, the rest lost)`,
  unstakeTitle: "Unstake now?",
  unstakeBack: "You get back",
  unstakeBurned: "Gone for good",
  unstakeGo: "Unstake now",
  keepIt: "Keep it",
  later: "Later",
  laterLine: "Discounts for locking FD come with lock terms, later in the beta.",
  // Julia on Finance: one line, never over a card's figures; no joke in any.
  iuliiaA: "Read the first card before you buy. Pay comes later. Bills don't.",
  iuliiaB: "The invoices are yours now too. Choose how you get paid.",
  iuliiaBroker: "You're factoring at a flat rate now. Your carriers still expect their money on time.",
  iuliiaSigned: (date: string) => `You're signed until ${date}. A bigger fleet renews at a lower rate.`,
  iuliiaEnding: (date: string) => `Your contract ends on ${date}. Renew it, or choose how you'll get paid after that.`,
  // Cash ahead: the next 30 days as one picture (figures.ts cashPath, the net-30 warning's own walk).
  aheadTitle: "Cash ahead",
  aheadLow: (days: number) => `Lowest in ${days} days`,
  aheadNow: (fd: string) => `Now ${fd} FD`,
  aheadToday: "Today",
  aheadAssume: (fd: string) => `This assumes ${fd} FD a day on the road, the weekly bills you have now, and no new loads.`,
  aheadAssumePaid: (fd: string, paid: string) => `This assumes ${fd} FD a day on the road, ${paid} FD a day paid on delivery at your recent pace, and the weekly bills you have now.`,
  aheadAssumeBills: "This assumes the weekly bills you have now and no new loads.",
  aheadAssumeBroker: "This assumes only what's on your books: invoices coming in, carrier pay going out, and no new loads.",
  aheadEnds: (fd: string) => `${fd} FD at day's end`,
  aheadQuiet: "Just the road costs.",
  aheadSee: "See it day by day",
  aheadChart: (low: string, date: string) => `Cash over the next 30 days, lowest ${low} FD on ${date}. Arrow keys move the day.`,
  flow: { invoice: "invoice", reserve: "from the Reserve", running: "on the road", delivered: "paid on delivery", check: "weekly check", loans: "loan payments", fee: "weekly fee", fuelTax: "fuel tax", carriers: "carrier pay" } as Record<string, string>,
  // What can be done, with today's figures.
  movesTitle: "What you can do",
  moveCash: (n: number, fd: string) => `Cash ${n === 1 ? "an invoice" : `${n} invoices`} · +${fd} FD`,
  moveCashSub: (fee: string) => `today, ${fee} FD in fees`,
  moveCashFees: (fee: string) => `after ${fee} FD in fees`,
  moveBorrow: (fd: string, n: number) => `Borrow ${fd} FD on Truck ${n}`,
  moveBorrowSub: (weekly: string, weeks: number) => `${weekly} FD per week for ${weeks} weeks`,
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
  inForce: "Current",
  payChoose: "Choose",
  termsFold: "The terms",
  // Credit as a gauge.
  creditBig: (score: number, band: string) => `${band} · ${score}`,
  creditToNext: (pts: number, band: string) => `${pts} point${pts === 1 ? "" : "s"} to ${band}`,
  creditTop: "The best band there is.",
  creditOpens: "Opens",
  creditNext: "Next",
  nextClaim: (pts: number, date: string) => `A claim comes off on ${date}: +${pts}.`,
  nextCover: (pts: number, fd: string) => `Hold ${fd} FD more in cash, stake or the Reserve to cover what you owe: +${pts}.`,
  nextRecord: (pts: number) => `Pay what you owe on time: up to +${pts}.`,
  nextAge: (pts: string) => `Each year with your license: +${pts}.`,
  // Loans as cards.
  loansTitle: "Loans",
  loanHead: (n: number | null, kind: string) => (n === null ? `On order · ${kind}` : `Truck ${n} · ${kind}`),
  loanOwed: (fd: string) => `${fd} FD owed`,
  loanPaid: (paid: string, of: string, weeks: number) => `${paid} of ${of} FD paid · ${weeks} weeks left`,
  loanNext: (fd: string, date: string) => `Next payment ${fd} FD · ${date}`,
  leasesFold: (n: number) => `Leases · ${n}`,
  payOffFold: "What paying it off does",
  stakeQuiet: (n: number, run: number) => `Staking · you can run ${n} trucks, you run ${run}`,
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
  ai: "Game-run",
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
  ownCredit: (band: string, down: string, rate: string, n: number) => `At ${band}: truck loans ${down} down at ${rate} per week, up to ${n} at once`,
  ownSafety: (tier: string, reason: string) => `${tier}-vetting brokers won't load you yet: ${reason}.`,
  ownSafetyClear: "You pass every broker's vetting.",
  ownInsurance: (pct: string) => `Your premium is ${pct} higher than it would be with a clean record.`,
  ownInsuranceClean: "You pay the premium for a clean record.",
  /** No safety rating yet (a new authority): what that costs, so it doesn't read against "Clean" above (the writer's line). */
  ownInsuranceUnrated: (pct: string) => `You don't have a safety rating yet, so your premium is ${pct} higher than a rated company's with a clean record.`,
  fullBooks: "Your full books ›",
  everyCompany: "Every company, by Miles ›",
  whoHere: "See who's here ›",
  netWorth: "Net worth",
  privateWorth: "Private: only you see this.",
  lostTo: (name: string, rate: string) => `${name} got it at ${rate}/mi ›`,
  /** Julia's one line on the first visit to Intel (iuliia-lines.md), in the caption strip. */
  iuliia: "Here are three outfits your size to beat this week. Swap any of them. Nobody's cash is shown.",
};

/** The Dealer's buy controls (QA's Finance replay): a disabled button always says why; a loan shows its numbers first (the writer's strings). */
export const DEALER = {
  /** The writer's (copy-player2.md R7): each offer says when it delivers. newLead's cause is for the economy to confirm.
   * Client batch 7 (QA: one word for one event): an order's day is "ready" everywhere, the copy files' every date. */
  deliversToday: "Ready today",
  arrives: (date: string) => `Ordered today: ready ${date}`,
  newLead: (n: number) => `New trucks are ready ${n} days after you order them, because the factory is behind on orders.`,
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
  weeklyValue: (fd: string, weeks: number, rate: string) => `${fd} FD the first week, then a little less each week as you pay it down · ${weeks} weeks · ${rate} per week on what you still owe`,
  deposit: "Your lease deposit",
  depositValue: (fd: string) => `${fd} FD, counted toward the price`,
  now: "Cash needed now",
  /** An early order's taxes, in its confirm: the sales tax, and the new equipment tax where it owes one. */
  earlyTaxes: (sales: string, newTax: string | null) => (newTax === null ? `The cost includes ${sales} FD in sales tax.` : `The cost includes ${sales} FD in sales tax and ${newTax} FD in new equipment tax.`),
  /** The loan written on less than the price (equipmentFinance.purchase.loanOnValue): the part it is written on, and the rest. */
  lentOn: (lent: string, rest: string) => `The lender counts only ${lent} FD of this price, because that's about what the truck is worth. You pay the other ${rest} FD in cash, on top of the down payment.`,
  buyLoan: (fd: string) => `Buy on a loan · ${fd} FD now`,
  missed: (n: number) => `If you miss ${n} payments in a row, the lender takes the truck.`,
  cancel: "Not now",
  whyCash: (have: string, need: string, dep = "") => `You have ${have} FD${dep}. It costs ${need} FD with tax.`,
  whyAsk: (have: string, ask: string) => `You have ${have} FD. The seller is asking ${ask} FD.`,
  whyLoan: (need: string, have: string, dep = "") => `A loan takes ${need} FD now for the down payment, stake and tax. You have ${have} FD${dep}.`,
  whyLoanRest: (need: string, have: string) => `A loan takes ${need} FD now for the down payment, the stake, the tax and the part of the price the loan doesn't cover. You have ${have} FD.`,
  whyLoans: (n: number) => `With your credit, the lender gives you ${n} loans at most.`,
  whyReplacing: "The truck that replaces your lease is already on order.",
  whyLotEmpty: "The used lot is empty this week.",
  whySupply: "The factory has none left this month.",
  /** Trucks are left, and each is kept for a company's first (world.ts starterReserve). */
  whySupplyHeld: "The trucks left this month are set aside for first-time buyers.",
  /** The price's explanation, for a company whose fleet size (scale.ts) or staking lock takes something off it. */
  fleetOff: (share: string, trucks: number) => `The game's dealer takes ${share} off a new truck for your fleet of ${trucks} trucks.`,
  lockOff: (share: string, more: boolean) => `Your staking lock takes up to ${share}${more ? " more" : ""} off at the game's dealer and its used lot.`,
  whyYard: "Your yard can't fit another trailer.",
  withDeposit: ", counting your deposit",
};

/** How many days before its pickup closes a load's rate starts to go up (windows.urgencyRounds). */
const CLIMB_DAYS = LIVE.windows.urgencyRounds / LIVE.time.boardRoundHours.length;
/**
 * Julia by tab and card (the writer's iuliia-lines.md): one line per screen at a time, on a first visit in a sitting or
 * a named change there; variants rotate. Keys are `screen:trigger`. Finance's and Intel's own lines live with their blocks.
 */
export const IULIIA_SAY: Record<string, readonly string[]> = {
  // First entry: the hub screen.
  "hub:ringed": ["This is one of three starting hubs with the most freight now. Read the costs before you fall for it.", "It's circled for a reason. A new carrier finds freight here."],
  "hub:starter": ["You can start here. Whether you should is what the card is for.", "Every city has a personality. Check what it costs to live with it."],
  "hub:other": ["It's a fine place to deliver to. For a home, look at the rings."],
  "hub:closed": ["It's closed, so no freight moves yet. It opens once the open cities fill up with trucks.", "Chairs are still on the tables. The map opens the next city when the open ones fill up."],
  "hub:board": ["Look, don't touch. These are someone else's loads until you live here.", "Read the ceilings. That's the most they'll pay a stranger."],
  "hub:all": ["Sorted by today's freight. Ask me again tomorrow."],
  "hub:thin": ["Freight's thin. My grandmother planted in bad years too. She had a pension."],
  // Truck.
  "fleet:first": ["Here's your truck. Look at it like an accountant, then a mechanic.", "Every truck has a story. The odometer writes it.", "Check where it sleeps tonight. My grandmother checked the doors twice."],
  "truck:waiting": ["It's waiting for you. The first load is your call."],
  "truck:rolling": ["There it goes. I still like watching them leave.", "Now comes the slow part, which is most of trucking."],
  "truck:worn": ["The condition bar is a calendar. Plan your rebuild early."],
  "truck:shoulder": ["No legal stop in reach tonight. Next time, plan the stop first."],
  "delivered:onTime": ["It's delivered. Read the pay line, not just the top number.", "On time. The shipper noticed, even if they'll never say so."],
  "delivered:late": ["Late once is weather. Twice is a habit.", "It got there late, and that goes on your record."],
  "needs:first": ["Something needs you. It isn't urgent, or I'd be louder."],
  "truck:sendEmpty": ["Empty miles cost plenty, but sometimes they're the only way.", "An empty run toward better freight is a strategic retreat.", "I'll pretend I didn't see the fuel bill."],
  "truck:sendHome": ["Home time is always cheaper than a new driver."],
  "truck:rebuild": ["Two days in the shop. A planned rebuild is the cheapest repair there is."],
  "truck:park": ["It's parked, but it still costs you. Ask the ledger."],
  "dispatcher:on": ["Good. It bids while you sleep. In the morning, check what it did.", "The rules are on. Trust them, but check them on Friday."],
  "dispatcher:off": ["It's off, so every load is yours to bid on by hand.", "It's off. You're brave, or tired of its taste. I'm watching."],
  "dispatcher:rules": ["This is the fine print. Set it once, then check it."],
  // Loads.
  "loads:first": ["This is the board. Read the ceiling before you fall for a rate.", LIVE.windows.enabled ? "The soonest pickups are on top. Nearest is a tap away. Empty miles still pay nothing." : "Nearest first. An empty mile pays nothing.", "Every load here is somebody's emergency. Price it that way."],
  "board:empty": ["Nothing's near you this round. Search wider, or wait for the next."],
  "load:open": ["Book now if the profit is green. Bid if you're patient.", "Break-even is your number. The ceiling is theirs. Stay between."],
  "load:blocked": ["You can't take this yet. Brokers want to see a record first."],
  "load:book": ["It's booked. Decisive. I approve, for now.", "It's yours at the posted price. Now make the appointment.", "Booked. Sometimes the bird in the hand is the whole lunch."],
  "load:bid": ["Your bid's in. Now we wait. That's most of the job.", "That's a fair bid. The round will tell us if the market agrees.", "It's placed. Refreshing the page doesn't help. I've tried."],
  "load:withdraw": ["It's withdrawn. That's fine before the round, but not after it."],
  "result:won": ["You won. Good price or good luck? Compare it with \"usually clears near.\"", "You won. Enjoy it, then plan the next load."],
  "result:lost": ["You lost. If they went under your break-even, let them.", "You lost by pennies. Next time, read \"usually clears near\" first."],
  // Page batch P85a, item 4: said when a bid by hand didn't win and nobody else did (board.ts lostBid, winningRate null):
  // the player did bid, so not "Nobody bid".
  // Which one is said follows the load's price from here (windowsui.ts ratePath): going up each round, going up later, not
  // going up; the last, for a load that has left the board.
  "result:nobody": ["Nobody took it this round. Its rate goes up next round, so don't lower yours yet."],
  "result:nobodyLater": [`Nobody took it this round. Its rate stays put until the last ${CLIMB_DAYS === 1 ? "day" : `${CLIMB_DAYS} days`} before the pickup closes, and then it goes up each round.`],
  "result:nobodyHolds": ["Nobody took it this round, and its rate isn't going up. If Book now still pays, take it."],
  "result:nobodyGone": ["Nobody took it, and it's off the board now. On to the next one."],
  // Money.
  "money:first": ["The ledger never lies. It just waits for you to read it.", "Look at your cash first, then at what you're owed.", "Read this page weekly, like an executive, with tea."],
  "money:invoice": ["Your first invoice pays on its due date. Plan as if it might not."],
  "money:red": ["You're below zero. Get loads moving, and read the warning above."],
  "money:token": ["This is where the token is today. Nothing here promises money."],
  // More and the panels under it.
  "more:first": ["Here's the rest of the house. Some rooms still need paint.", "Help is in here. So am I, which is better."],
  "iuliia:first": ["This is my clipboard, with every step on it.", "Read ahead if you like. I won't tell."],
  "guide:first": ["Every system, every number. I've read it twice, once just for fun.", "The handbook is dry, and sometimes it's right before I am."],
  "company:first": ["This is your record. Brokers read it before they read your rate.", "A good reputation is slow to build and quick to lose."],
  "company:rating": ["Your rating changed. Find out why before your insurer does."],
  "company:renewed": ["The insurer renewed you. Read your record. They did."],
  "teaser:closed": ["It's not open yet. Patience is a business skill too.", "It's coming. Tell me what you'd want in it."],
  "rates:first": ["Here's what pays, by trailer. It maps other people's mistakes.", "Strong hubs pay you to go. Weak ones, to arrive."],
  "economy:first": ["The market's own books. Tolstoy wrote shorter ones."],
  "logbook:first": ["Your Miles became this. I kept the receipts."],
  "business:first": ["Yards, shops and truck stops. Think of trucks that never leave."],
  "backlot:first": ["Somebody's going to want your cargo one day. Lock the gate.", "Rivals have yards too. Watch out."],
  // Dealer.
  "market:first": ["Window shopping is free. Signing isn't.", "Every truck is somebody's dream. Do the math, then buy."],
  "dealer:buyFirst": ["It's yours. The lessor's cut ends. The wait for your money starts."],
  "dealer:buyLater": ["Another truck, another driver to find. Growth is a staffing problem."],
  // Staff.
  "staff:first": ["People are the priciest line here, and the only one that can quit.", "Hire slowly. Tolstoy spent six years on one book."],
  "staff:hireDriver": ["Pay decides who comes. Home time decides who stays.", "Learn their name. They're already learning yours."],
  "staff:hireDispatcher": ["Good. Now someone else reads the board at three in the morning."],
  "staff:hireManager": ["Meet your manager. Every growing fleet needs one."],
  // Fix round, G2: a sales rep, a security manager or a chief executive is the player's choice, never required.
  "staff:hireRole": ["Nobody made you hire this one. Now make them earn it."],
  "staff:restless": ["They're restless. Home time beats a replacement."],
};

/** What now? (the writer's guidance-strings.md, section 1): one action, one reason with this company's figures, one button. */
export const NOW = {
  chip: "What now?",
  notNow: "Not now",
  stale: "That's changed. Ask me again.",
  stepPrefix: (n: number, total: number) => `Step ${n} of ${total} · `,
  dangerReason: (n: number, of: number, day: string) => `That's ${n} of ${of} weekly checks in debt. The next one is ${day}.`,
  dangerWarn: (day: string, fd: string) => `The next weekly check is ${day}. You'd be ${fd} FD past the debt limit.`,
  bookAction: (n: number) => `Book a load for Truck ${n} today.`,
  bookButton: "Show me its loads",
  leaseAction: (n: number) => `Return the lease on Truck ${n}.`,
  leaseReason2: (min: string) => `It costs at least ${min} FD a week, whether it earns or not.`,
  leaseButton: "Return the lease",
  /** Rule 1's collect lever: quick pay doesn't advance invoices already open, so it waits for them. */
  collectAction: "Keep the trucks loaded until your invoices pay.",
  collectReason2: (fd: string, day: string) => `${fd} FD is due to you by ${day}, in time for the check that counts.`,
  collectQuick: (pct: string) => `With quick pay, each new load is paid on delivery, less ${pct}. Invoices that are already open keep their dates.`,
  collectButton: "Getting paid",
  /** Back above the line with checks counted: the count resets at the next check if cash holds. */
  holdAction: (debtLine: string, day: string) => `Keep your cash above ${debtLine} FD through the ${day} check. That check resets the count.`,
  holdButton: "Money",
  // With cash now on: cashing offered first (the director's rule 1).
  cashAction: (day: string) => `Cash the invoices due by ${day}.`,
  cashReason2: (lands: string, fee: string) => `You get ${lands} FD today, after ${fee} FD in fees. That's your contract rate, plus a little for each day the invoices have been open.`,
  cashReason2Spot: (lands: string, fee: string) => `You get ${lands} FD today, after ${fee} FD in fees. That's the spot rate, plus a little for each day the invoices have been open.`,
  cashButton: "Cash them now",
  sellAction: (n: number) => `Sell Truck ${n}.`,
  sellReason2: (fd: string, short: string) => `You should get about ${fd} FD for it. You're ${short} FD past the debt limit.`,
  sellButton: "Sell it",
  tenderAction: (shipper: string) => `Answer ${shipper}'s tender.`,
  tenderReason: (hhmm: string) => `It lapses at ${hhmm}. Accept it by then, or it goes to the open board.`,
  tenderButton: "Show the tender",
  lostAction: (origin: string, dest: string) => `Bid on ${origin} to ${dest} instead.`,
  lostReason: (rate: string, fd: string) => `You lost the last one. This load clears near ${rate}/mi and pays ${fd} FD over break-even.`,
  lostButton: "Show the load",
  driverAction: (n: number) => `Hire a driver for Truck ${n}.`,
  driverReason: (name: string) => `${name} is gone. A truck without a driver doesn't earn a dime.`,
  /** A truck nobody has driven for you (QA: a small fleet's second truck, day 3). */
  driverReasonNone: (n: number) => `Truck ${n} has no driver, so it can't make money.`,
  driverButton: "Hire a driver",
  idleAction: (origin: string, dest: string) => `Bid on ${origin} to ${dest}.`,
  idleReason: (n: number, hub: string, fd: string) => `Truck ${n} is idle at ${hub}. This load pays about ${fd} FD over break-even.`,
  /** R14 (the writer's): whenever the hold makes cash differ from the profit. */
  idleReasonHeld: (profit: string, cash: string, held: string) => `That's ${profit} over break-even: ${cash} comes out of your cash now, and ${held} goes toward your truck.`,
  idleReasonHeldPlus: (profit: string, cash: string, held: string) => `That's ${profit} over break-even: ${cash} goes to your cash now, and ${held} goes toward your truck.`,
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
  calmReason: (event: string, time: string) => `Coming up: ${event}, in ${time}.`,
  calmButton: "OK",
  eventRound: "the next round",
  eventMonthClose: "the month's close",
  eventLayer: (layer: string) => `${layer} opening`,
  eventFactoring: "your factoring contract's end",
  liquidatingAction: "Your company is being liquidated.",
  feesClosedAction: "Your company is closed for unpaid fees.",
  liquidatingReason: (day: string) => `Its trucks are being sold. You'll start again with a leased truck on ${day}.`,
  /** Its authority barred for good: it never starts again. */
  liquidatingBarred: "It's in liquidation, and its trucks are going up for sale. Its authority is barred for good, so it won't start again.",
  liquidatingButton: "What happens next",
  noneAction: "I'm not sure about this one.",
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
  none: "Your first monthly report comes when the month closes.",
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
    worn: (pct: string) => `It was worn down to ${pct} condition. A rebuild would have reset it.`,
    pastRebuild: "It can't be rebuilt anymore, so it only wears down from here.",
    age: (mi: string) => `It's old, with ${mi} miles on it. A rebuild resets wear, not age.`,
    defects: (n: number) => (n === 1 ? "It has a defect, and that raises the odds." : `It has ${n} defects, and each one raises the odds.`),
    grades: (pct: string) => `It was in the mountains. ${pct} of the leg was a climb.`,
    luck: "It was bad luck. Even a sound truck breaks down sometimes.",
    shoulder: "Your dispatcher picked the stop. There was no legal one in reach before the hours ran out.",
    hos: "Your hours setting goes past the legal limit, and the inspector read the logs.",
    speeding: "Your speed setting goes over the limit.",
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
  fewerEmpty: (origin: string, mi: string) => `Cut your empty miles. The ${origin} load starts ${mi} mi from your truck.`,
  loadReason: (origin: string, dest: string, fd: string) => `${origin} to ${dest} pays about ${fd} FD over your break-even.`,
  haulForCushion: "Haul the best-paying load you can. Each one adds to your cushion.",
  haulForTruck: "Keep hauling. Every load that pays helps close the gap.",
  busy: "Every truck is on a load. This changes as they deliver.",
  nothingPays: (hh: string) => `Nothing in reach pays over break-even this round. New loads post at ${hh}.`,
  noSpending: "There's nothing to fix yet. Your first week hasn't closed, so there's no spending to measure.",
  healthy: (weeks: string) => `There's nothing to fix. ${weeks} weeks of cushion is healthy.`,
  gapClosed: "There's no gap to close. You can afford your next truck now.",
  value: "A truck loses value with miles and wear. Upkeep slows that down, but nothing stops it.",
  diesel: "Nobody here controls the price of diesel, but your truck's mpg decides how much it hurts.",
  held: "It's your money, and it's being held for you. All of it counts when you buy your own truck.",
  theirs: "That's theirs to change, not yours.",
};

export const EXPLAIN_HEAD = { what: "What it is", how: "How it's computed", moves: "What moves it", none: "I can't break this one down yet." };
export const EXPLAIN = (cfg: EconomyConfig): Record<string, Ex> => ({
  "money.cash": { what: "The FD in your company's account right now.", how: "It's every payment in, minus every cost out, as they happen.", moves: "Paid loads bring it up. Fuel, wages, leases and loans bring it down." },
  "money.trend": { what: "Your cash at the end of each day for the last few weeks.", how: "It takes one point a day from the ledger.", moves: "The same things that move your cash, seen over time." },
  "money.owed": { what: "Invoices shippers owe you, and the day each is due.", how: `Each load you deliver on a truck you own is paid ${cfg.token.payment.termsDays} days later.`, moves: "Delivering more loads raises it. Quick pay or factoring brings the money in sooner." },
  "board.profitChip": { what: "What this load leaves you after your costs, at that price.", how: "It's the rate times the miles, minus your break-even times all the miles you'd drive.", moves: "The rate, the empty miles, and your own costs per mile." },
  "truck.breakEven": { what: "The rate per mile that just covers this truck's costs on this load.", how: `It adds up fuel, maintenance, insurance, tolls and pay per mile, empty miles included${cfg.token.settlementFee?.enabled ? ", plus the settlement fee" : ""}. On a leased truck, it also counts the lessor's share.`, moves: "Fewer empty miles, cheaper fuel, a truck in better shape, and owning instead of leasing all bring it down." },
  "board.ceiling": { what: "The most this shipper will pay per mile.", how: "The shipper sets it from the lane's market when the load is posted.", moves: "The lane, the season, and how long the load has waited." },
  "board.clearsNear": { what: "The rate loads like this one usually go for.", how: "It comes from recent winning rates on this lane for this trailer. If there are too few, it uses this market's loads for that trailer, and then the load's reference rate.", moves: "The market moves it. More trucks push it down, and more freight pushes it up." },
  "board.bookNow": { what: "The price that gets you the load right away, with no round to wait for.", how: "It's the shipper's posted offer, below its ceiling.", moves: "It rises the longer the load sits unbooked." },
  "board.bid": { what: "Your offer per mile, which gets its answer at the next round.", how: "The best bid under the ceiling wins. Price, record and empty miles all count.", moves: "Your price, your on-time record, and how close your truck is." },
  "board.deadhead": { what: "Miles your truck drives empty to reach the pickup.", how: "It's the road miles from where your truck is to the load's origin.", moves: "Where your truck waits, and how close the load is." },
  "truck.eta": { what: "When the truck should arrive, counting any waiting.", how: "It adds up the driving hours left, the rest stops, and the dock's opening hours.", moves: "Hours of service, the weather, the road and the dock." },
  "truck.hosLeft": { what: "How many more hours the driver can drive today.", how: `It's ${cfg.hos.drivingHoursPerDay} hours a day, minus what's been driven since the last rest.`, moves: "A rest resets it. A team can drive longer." },
  // token.settlementFee: the director's explain words (director-eve.md §1).
  "pay.settlement": { what: "The settlement fee on what a load or a sale pays.", how: `Every payment between companies clears through the freight payment network, which keeps ${pctOf(cfg.token.settlementFee?.share ?? 0)}. No company gets it. It leaves the economy, which keeps FD scarce.`, moves: "Everyone pays the same rate, and it's published in the monthly report." },
  "pay.lessorShare": { what: "The lessor's cut of every load on a leased truck.", how: `It's ${pctOf(cfg.costs.npcLeaseShareOfGross)} of what the load pays.`, moves: "It ends when you own the truck." },
  "pay.fuel": { what: "The diesel burned on this load, empty miles included.", how: "It's the miles divided by the truck's mpg, times the day's pump price.", moves: "Your empty miles, the make's mpg, and the price of diesel." },
  "pay.tolls": { what: "Road tolls on this route.", how: "It adds up the toll roads the route uses, at their rates.", moves: "The route. Some lanes don't have any tolls." },
  "pay.fuelTax": { what: "A tax on every gallon you burn, billed when the month closes.", how: `It's ${cfg.costs.fuelTax.perGal} FD a gallon, on the road and idling, added up over the month.`, moves: "The gallons you burn. Fewer empty miles, less idling and a make with better mpg all bring it down." },
  "pay.maintenance": { what: "Wear on the truck from these miles.", how: "It's the tractor's cost per mile, times the miles.", moves: "The make, the truck's condition, and rebuilding on time." },
  "pay.insurance": { what: "What your policy costs for this period.", how: "It's the base premium, times factors for your record, your home hub and the market.", moves: "A clean safety record, and your home hub." },
  // The writer's copy-player3.md "Your draw": shown only while the draw leaves the books (labor.owner.drawStays off).
  "pay.ownerDraw": { what: "Your draw is what the business pays you for driving. It's what you live on.", how: `It's ${cfg.labor.owner.driverPayPerMile} FD for each mile you drive, taken out of each load like a wage.`, moves: "The miles you drive yourself. It leaves the business, and nothing arrives later." },
  "standing.miles": { what: "Your standing in the beta: loaded miles hauled this season.", how: "It counts every loaded mile you deliver. Empty miles don't count.", moves: "Hauling, as long as you're hauling loaded." },
  "standing.reputation": cfg.windows.enabled
    ? { what: "How shippers and brokers rate you.", how: `It's the share of your loads delivered on time, out of every load you've delivered, released or not picked up. It also counts ${cfg.reputation.priorLoads} loads at the starting value, so one load can't swing it.`, moves: "Delivering on time raises it. A late delivery, a released load or a no-show lowers it." }
    : { what: "How shippers and brokers rate you.", how: `It's your lifetime on-time share. It also counts ${cfg.reputation.priorLoads} loads at the starting value, so one load can't swing it.`, moves: "Delivering on time. Nothing else moves it." },
  "standing.onTime": { what: "The share of your loads delivered by the appointment.", how: "It's the loads you delivered on time, divided by all the loads you delivered.", moves: "Planning for hours, docks and weather." },
  "intel.creditBand": { what: "Your credit, from A (the best) to E (the worst).", how: "It looks at whether you pay from cash on hand, your authority's age, open claims, bankruptcies, revocations, and what you hold to cover what you owe.", moves: "Pay from cash, not overdraft. Avoid claims, and keep your cash and stake above what you owe. Time helps too." },
  "intel.safetyBand": { what: "Your safety rating from inspections and reviews.", how: "It counts violations at inspections and audits over two years, plus crashes per truck. Recent violations count more.", moves: "Rested drivers, maintained trucks, no speeding and no crashes." },
  "intel.insuranceBand": { what: "How much your record adds to your premium.", how: "It's your at-fault surcharge: clean, surcharged or heavily surcharged.", moves: "Fewer crashes and claims. It eases with time." },
  "intel.creditBand.other": { what: "A company's credit, from A (the best) to E (the worst).", how: "", moves: "Paying from cash on hand, its authority's age, its claims, and what it holds to cover what it owes." },
  "intel.safetyBand.other": { what: "A company's safety rating from inspections and reviews.", how: "", moves: "Violations found at inspections and audits, and crashes. Recent ones count the most." },
  "intel.insuranceBand.other": { what: "How much a company's record adds to its premium.", how: "", moves: "Its crashes and claims. The surcharge eases with time." },
  "money.held": {
    what: "This is your own money, held toward your truck. It's a share of each leased load, not a fee.",
    how: `It's ${Math.round(cfg.freeEntry.leases.byValue.escrowShareOfPay * 100)}% of what each leased load pays, until it reaches ${Math.round(cfg.freeEntry.leases.byValue.depositShare * 100)}% of the truck's value.`,
    moves: "Every leased load adds to it until the deposit is full. It counts in full when you buy.",
  },
  "truck.leaseDeposit": { what: "This is your own money, held toward your truck. It's a share of each leased load, not a fee.", how: `It's ${Math.round(cfg.freeEntry.leases.byValue.escrowShareOfPay * 100)}% of what each leased load pays, until it reaches ${Math.round(cfg.freeEntry.leases.byValue.depositShare * 100)}% of the truck's value.`, moves: "Every leased load adds to it until the deposit is full. It counts in full when you buy." },
  // Cash it now: the writer's what and moves; the how is the rate's parts.
  "invoice.cashNowFee": { what: "The fee to cash an open invoice today instead of on its due day.", how: "It's the invoice times the rate. The rate is your contract's or the spot rate, plus a little for each day since the invoice was issued.", moves: "Having a contract rate instead of the spot rate, and cashing the invoice while it's fresh." },
  "invoice.cashNowLands": { what: "What reaches your cash today if you cash this invoice now.", how: "It's the invoice, minus the fee.", moves: "The fee. That depends on whether you have a contract rate, and on the invoice's age." },
  // QA's guidance replay: the Dealer's rows carried no figure to tap.
  "dealer.price": { what: "What this rig costs here today, before tax.", how: "It's the make's list price, times the dealer's monthly index, which follows the order backlog and stock.", moves: "The month's backlog and stock. You can also try another seller, or a used rig instead." },
  // Client batch 8b item 18 (the director): book value, what the lender and the lot price it at; not a price anyone pays.
  "truck.value": { what: "This is book value, the price the lender and the lot put on your truck.", how: "It's the truck's list price today, minus miles, age and wear.", moves: "New-truck prices (it goes up when they do), time, miles and condition." },
  "loan.downPayment": { what: "The share of the price you pay yourself on a purchase loan.", how: `${pctOf(cfg.equipmentFinance.purchase.downShare[0])} to ${pctOf(cfg.equipmentFinance.purchase.downShare[1])} of the price. The better your credit score, the less you put down.`, moves: "A better credit score before you sign." },
  "loan.cashNow": { what: "The cash a purchase loan needs at signing.", how: `It's the down payment, a ${pctOf(cfg.equipmentFinance.purchase.stakeShare)} loan stake and sales tax. Your lease deposit comes off when this truck replaces the lessor's.`, moves: "Your credit score, and the price of the truck you choose." },
  "loan.rate": { what: "What the loan costs each week on what you still owe.", how: `${pct2(cfg.equipmentFinance.purchase.weeklyRate[0])} to ${pct2(cfg.equipmentFinance.purchase.weeklyRate[1])} a week. The better your credit score when you sign, the lower the rate.`, moves: "A better score lowers the rate on your next loan. The rate on a loan you already have never changes." },
  "finance.factoringRate": { what: "The share the factor keeps of every load under contract.", how: "It depends on your fleet size the day you sign, and it's fixed for the term.", moves: "Having more trucks when you renew lowers it." },
  "finance.quickPayFee": { what: "The cost of being paid on delivery, one load at a time.", how: `It's ${pctOf(cfg.token.payment.quickPayPct)} of the load.`, moves: "Nothing moves it, because it's fixed. Use it for emergencies." },
  "guide.gapToTruck": { what: "How far you are from your next truck.", how: `It's the cash you need now for the cheapest truck in good shape for the freight you haul, minus your deposit and any cash above ${cfg.guide.gapCushionWeeks} weeks of costs.`, moves: "Hauling closes it. It also moves when a different truck becomes the cheapest one in good shape for your freight, and with your spending once your first week closes." },
  "guide.cushion": { what: "How many weeks your cash covers your own spending.", how: `It's your cash, divided by your average weekly spending over the last ${cfg.guide.cushionAvgWeeks} weeks.`, moves: "Earning more, spending less, and buying nothing in a slump." },
  "move.cost": { what: "What this empty run should cost before the next load.", how: "It adds up fuel, your driver's pay and tolls over the empty miles, at today's prices.", moves: "The distance, the price of diesel, the truck's mpg, and the tolls on the way." },
  // Page batch P30, item 3: with the wind-up settling in full, the check also counts the deposit a lease holds for you.
  "guide.debtCountdown": cfg.insolvency.countReserve === true && cfg.cashReserve.enabled && cfg.insolvency.windUpSettlesFully === true
    ? { what: "How many weekly checks in a row found your cash, the Reserve and any lessor's deposit past the debt limit when added together.", how: `There's one check a week. If the three together are under −${cfg.insolvency.debtLimitFd.toLocaleString("en-US")} FD, it counts as one. After ${cfg.insolvency.weeksInDebt} in a row, your company is liquidated: it's shut down, and what it owns is sold to pay what it owes. The lessor's deposit is the one your lease holds toward your truck.`, moves: "Getting the three back within the debt limit resets it. Moving FD between cash and the Reserve changes nothing." }
    : cfg.insolvency.countReserve === true && cfg.cashReserve.enabled
    ? { what: "How many weekly checks in a row found your cash and the Reserve past the debt limit when added together.", how: `There's one check a week. If the two together are under −${cfg.insolvency.debtLimitFd.toLocaleString("en-US")} FD, it counts as one. After ${cfg.insolvency.weeksInDebt} in a row, your company is liquidated: it's shut down, and what it owns is sold to pay what it owes.`, moves: "Getting the two back within the debt limit resets it. Moving FD between them changes nothing." }
    : { what: "How many weekly checks in a row found your cash past the debt limit.", how: `There's one check a week. If your cash is under −${cfg.insolvency.debtLimitFd.toLocaleString("en-US")} FD, it counts as one. After ${cfg.insolvency.weeksInDebt} in a row, your company is liquidated: it's shut down, and what it owns is sold to pay what it owes.`, moves: "Getting cash back within the debt limit resets it." },
  // R10's month report: each earned and spent row (engineering's drafts for the writer).
  "month.loads": { what: "Pay for the loads you delivered this month, paid or still owed.", how: "It's the pay you received for loads, plus invoices still owed to you at the close, minus earlier months' invoices that were paid this month. Quick pay's fee is already taken off.", moves: "How many loads you deliver, and their rates." },
  "month.detention": { what: "Pay for waiting at a closed dock past the free hours.", how: "It's paid by the hour past the free hours, up to a cap for each stop.", moves: "Dock hours, and whether you get there when the dock is open." },
  "month.goods": { what: "What the market paid for your goods, meaning the freight your company shipped.", how: "It's the market's price for each load of goods delivered, paid or still owed at the close, minus earlier months' goods that were paid this month.", moves: "What your facilities make, and getting it delivered." },
  "month.fees": { what: "What getting paid early cost you, the board's fee on loads you post, and the Reserve's fee on money moved between your companies.", how: `It adds up the factor's discount on each invoice it bought, the Cash now fee, ${pctOf(cfg.board.posterFeePct)} of each load you posted, and ${pctOf(cfg.brokerage.transferFeePct)} of each transfer between your companies.`, moves: "Waiting for net terms instead, your contract's rate, and what you post and move." },
  "month.otherIn": { what: "Money that came in and doesn't fit any other row.", how: "It adds up those payments.", moves: "It depends on what they were for." },
  "month.fuel": { what: "Diesel for every mile, loaded and empty, and for idling.", how: "It's the gallons at each fill-up's price, including what the truck burns climbing grades.", moves: "Empty miles, the truck's mpg, and the price of diesel." },
  "month.fuelTax": { what: "The month's fuel tax on the gallons you burned.", how: "It's billed on the month's gallons when the month closes.", moves: "The gallons you burn, which come down to miles and mpg." },
  "month.wages": { what: "Pay for drivers and staff, per diem away from home, signing bonuses and severance.", how: "Drivers are paid by the mile and staff by the week. Per diem covers idle days away, and bonuses and severance count when they're paid.", moves: "Who you hire, what you pay, and home time." },
  "month.lessor": { what: "The lessor's cut of each leased load, and trailer rent.", how: `It's ${pctOf(cfg.costs.npcLeaseShareOfGross)} of each load on a leased truck, plus the rent on a rented trailer.`, moves: "Owning the truck ends it." },
  "month.maintenance": { what: "Upkeep by the mile, breakdowns and rebuilds.", how: "It adds up a cost per mile for wear, each breakdown's tow and repair, and each rebuild.", moves: "Condition, rebuilds, and the truck's age." },
  "month.insurance": { what: "Your policy, billed weekly, plus what a crash cost you beyond it, minus what cargo insurance paid you for lost goods.", how: "It's each insured truck's yearly premium, charged by the week, plus a crash's deductible and any verdict over the policy's limit. Payouts come off that.", moves: "Your safety record, your crashes, and the trucks you insure." },
  "month.tolls": { what: "Toll roads on your routes.", how: "Each leg's tolls are added as the truck drives it.", moves: "The routes your trucks take." },
  "month.yard": { what: "Yard rent for every truck after your first, yard security, and paid parking at night.", how: "It's the weekly yard rent for each truck after the first, plus each night's paid stop.", moves: "The size of your fleet, and where your trucks stop." },
  "month.fines": { what: "Tickets and fines paid, and cash taken when an authority is revoked.", how: "Each one counts when it's paid.", moves: "Legal settings, and having a stop in reach before the hours run out." },
  "month.claims": { what: "What you paid receivers for spoiled or damaged freight, and a broker's charge when a posted load found no carrier.", how: "Each claim or charge counts when it's paid.", moves: "Getting perishables there on time, fewer crashes, how often you haul on an open deck in bad weather, and whether the loads you post get filled." },
  "month.interest": { what: "Interest on your loans this month, and any risk premium the lender adds.", how: "It's the interest part of each payment, plus the premium when it's charged. The principal is listed below Kept.", moves: "Paying your loans down." },
  "month.overhead": { what: "The fleet's office overhead, permits, surety bonds, and the upkeep of any businesses or facilities you own.", how: "Some of it is billed weekly and some yearly.", moves: "The size of your fleet." },
  "month.idle": { what: "The fee on an owned truck that sits unused.", how: `It's ${cfg.costs.idleFeePerDay} FD a day once the truck has sat for ${cfg.costs.idleFeeAfterDays} days.`, moves: "Running the truck, or selling it." },
  "month.carrierPay": { what: "What your brokerage pays the carriers that haul its loads.", how: "It's the pay you sent, plus bills you still owe at the close, minus earlier bills you paid this month.", moves: "The rates you tender loads at." },
  "month.taxes": { what: "Sales tax on what you buy, and taxes on cash and profit.", how: "Each one counts when it's charged.", moves: "What you spend, and the cash you hold above the Reserve." },
  "month.otherOut": { what: "Costs that don't fit any other row.", how: "It adds up those payments.", moves: "It depends on what they were for." },
  // R9's money events (the writer's news.*): the sheet's rows are what made it likely, read when it was paid.
  "news.breakdown": { what: "A breakdown on the road: the tow and the repair.", how: "The odds rise with wear (squared), the truck's miles, its defects and mountain grades.", moves: "A rebuild resets the wear. Fixing defects and taking flatter routes help too." },
  "news.crash": { what: "A crash's repair bill.", how: "The odds of a crash rise with a tired driver, speed, defects and wear, and fall with a skilled driver.", moves: "Rested drivers, a legal pace, and fixing defects." },
  "news.fine": { what: "A fine or ticket paid to the state.", how: "It depends on the offense. Hours and speeding fines scale with what the run earned.", moves: "Legal settings on Company, and having a stop in reach before the hours run out." },
  "news.claim": { what: "A cargo claim is the receiver's loss, paid by the carrier.", how: "It's a share of a spoiled load's value, or the deductible for damage.", moves: "Getting perishables there on time, fewer crashes, and how often you haul on an open deck in bad weather." },
});

/** Labels for Julia's figures where they show on Money (figures.ts). Drafts for the writer. */
export const GUIDE_LABEL = {
  cushion: "Cushion",
  cushionValue: (weeks: number | null) => (weeks === null ? "Cushion: no spending yet" : `Cushion: ${weeks.toFixed(1)} weeks of your own spending`),
  debt: "Weekly checks in debt",
  debtValue: (n: number, of: number) => `Weekly checks in debt: ${n} of ${of}`,
  gap: "Gap to the next truck",
  gapValue: (fd: string) => `Your next truck: ${fd} FD away`,
  /** What moved the gap since the player last looked (the writer's copy-player1.md, row 4): the line shown. copy-pending.ts gapWhyCheapestSince is its old wording, unused; a change there moves the notes stamp. */
  gapWhyCheapest: "The cheapest truck in good shape for your freight isn't the same one as when you last opened this figure. Listings come and go, and the used lot sells out and restocks.",
  gapWhyCushion: (weeks: number) => `Your first week closed, so the gap now sets aside ${weeks} weeks of your spending.`,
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
    at: "You have your own truck. No lessor takes a share, and no lessor fixes it.",
    reason: "Maintenance, insurance and lost value are on you now, and a truck costs money even when it sits.",
    button: "Find its next load",
  },
  hiredWeek: {
    name: "First week of wages",
    before: (name: string, day: string) => `${name} is paid by the mile, every week starting ${day}, plus a daily allowance (per diem) for idle days away from home.`,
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
    before: (n: number) => `Your first month closes in ${n === 1 ? "1 day" : `${n} days`}. The monthly bills come with it.`,
    at: (earned: string, spent: string, kept: string) => `In your first month you earned ${earned}, spent ${spent} and kept ${kept} FD.`,
    /** The director: until the engine's first month-close record exists. */
    atNoRecord: "Your first month has closed. You'll find all of it under Money.",
    /** "Read the month" opens Money's month report (R10). */
    reason: "The month's fuel tax is billed when it closes.",
    beforeButton: "See the month so far",
    button: "Read the month",
  },
  day28: {
    name: "Businesses open",
    before: (businessDay: string) => `Businesses open ${businessDay}. Most carriers should hold off in their first month.`,
    at: "Businesses are open. Nobody needs a warehouse in week four. Most people need a second truck.",
    reason: (gap: string) => `A business takes years to pay off. Your gap to the next truck is ${gap} FD.`,
    beforeButton: "See the Dealer",
    button: "See the Dealer",
  },
  firstBoom: {
    name: "The first boom",
    at: "Rates are up everywhere. Book what pays, and don't sign or buy anything you'd regret in a slump.",
    reason: "Booms end too. My grandmother bought a summer house in a good year and sold it the next.",
    button: "Show the board",
  },
  slump: {
    name: "The first slump",
    at: "Rates are falling for everyone, not just you. Slumps end.",
    reason: (n: string) => `The carriers still here when it ends are the ones who didn't go shopping during it. Your cushion is ${n} weeks.`,
    button: "See your cushion",
  },
  debt: {
    name: "In debt at a weekly check",
    before: (day: string) => `The weekly check is ${day}. With the cash you have today, you'd be past the debt limit.`,
    at: (weeksInDebt: number) => `You were in debt at a weekly check. That's 1 of ${weeksInDebt}. Here's the way out.`,
    reason: (weeksInDebt: number, debtLine: string) => `If you're under ${debtLine} FD at ${weeksInDebt} checks in a row, the company is liquidated.`,
    button: "What now?",
  },
  day91: {
    name: "Brokerages open",
    before: (brokerDay: string) => `Brokerages open ${brokerDay}. The bond is the hard part.`,
    at: "Brokerages are open. Here's what one takes, and how far you are.",
    // The director: the line stands without the gap until the economy sizes the brokerage's costs.
    reason: "The card shows what a brokerage takes.",
    /** The writer's, for when the gap can be shown: */
    reasonGap: (gap: string) => `Between the bond, license and premium, you're ${gap} FD short.`,
    reasonReady: "You have what it takes.",
    beforeButton: "What it takes",
    button: "What it takes",
  },
  /** More › Julia (guidance-ux.md section 4): drafts. */
  timeline: "Your company so far",
  timelineNone: "There's nothing here yet. Your company's firsts show up here as they happen.",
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
  ifNotPost: (pct: string) => `If you don't decide, your standing order posts it with a margin of ${pct}.`,
  ifNotOwn: (carrier: string) => `If you don't decide, your standing order offers it to ${carrier} first.`,
  // Page batch P84, item A13: a declined or lapsed tender goes on the open board as the shipper's own load (brokerage.ts declineHeld).
  ifNotDecline: "If you don't decide, it goes on the open board as the shipper's own load.",
  // The standing order at the hold's end, where the shipper's whole rate is under the lane's floor (brokerdesk.ts orderDeclines).
  ifNotDeclineFloor: "If you don't decide, your standing order declines it as long as the shipper's full rate is under the lane's floor. Then it goes on the open board as the shipper's own load.",
  fromChip: (carrier: string) => `Passed by ${carrier}`,
  ownFirst: (carrier: string) => `Offer to ${carrier} first`,
  posted: (rate: string, hh: string, wait: string) => `Posted at ${rate}/mi · clears ${hh} · in ${wait}`,
  /** `reach`: the miles within which shippers look for a truck before they offer a load (brokerrules.ts tenderReach); null, they don't look. */
  bookEmpty: (hh: string, reach: number | null = null) =>
    reach === null
      ? `No loads yet. Shippers offer loads to brokers every round, and yours start at ${hh}.`
      : `No loads yet. Every round, shippers offer loads to brokers. They only offer you one when a truck with the right trailer is within ${reach} miles of the pickup, or will be once it delivers. The next round is at ${hh}.`,
  whoMayHaul: "Who can haul your loads",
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
  rowLicence: (licence: string) => `License: ${licence} FD`,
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
  homeFixed: "You can't change this later",
  step2: "What it costs, and how you fund it",
  rowLicenceCost: (licence: string) => `License · ${licence} FD per season · a cost`,
  rowBondHeld: (bond: string) => `Bond · ${bond} FD · held, not spent, while you broker`,
  rowSurety: (fd: string, band: string) => `Surety · about ${fd} FD per year at credit ${band} · a cost`,
  bondNote: "If you can't pay a carrier, the bond does. You can never owe carriers more than the bond.",
  graceNote: (days: number) => `If you fall under your bond, you get no new loads until it's made up. Make it up within ${days} days and new loads start again right away. After that, they start again the day after.`,
  betaNote: "This is a beta bond. Like every beta stake, it goes back to the game's reserve when the token launches. To keep brokering after the launch, you have to post it again.",
  moving: (carrier: string, fd: string) => `Moving from ${carrier} · ${fd} FD`,
  feeRow: (pct: string, fd: string) => `Fee ${pct} · ${fd} FD`,
  cashAfter: (name: string, fd: string) => `${poss(name)} cash after · ${fd} FD`,
  brokerCashAfter: (name: string, fd: string, bond: string) => `${poss(name)} cash after · ${fd} FD, ${bond} of it the bond`,
  capitalNote: "This is your own money, moved between your companies. It isn't revenue or a cost for either one.",
  noGrant: "There's no starting grant. The money comes from your carrier.",
  ownCredit: "Your brokerage starts with its own credit, not your carrier's.",
  wouldBeShort: (carrier: string, fd: string) => `${carrier} would be ${fd} FD short.`,
  nextDisabled: "Not enough for the bond yet.",
  step3: "Your terms",
  rowMargin: (pct: string) => `Your margin: ${pct} of each load`,
  rowOpenLoads: (n: number) => `Open loads, at most: ${n}`,
  whoMayHaulRow: "Who can haul your loads",
  vetting: ["Open", "Standard", "Strict"] as const,
  /** `clean`: the loads that pass a carrier at Standard before its days (brokerrules.ts cleanLoads); 0, the days alone. */
  vettingLines: (std: number, strict: number, delivered: number, clean = 0) =>
    ["Any carrier", clean > 0 ? `${std} days of authority, or ${countWord(clean)} loads delivered, with none released or missed` : `${std} days of authority`, `${strict} days and ${delivered} loads delivered`] as const,
  tighter: "Tighter is safer, but loads take longer to fill.",
  confirmTitle: (name: string) => `Start ${name}`,
  sumName: (name: string, hub: string) => `Name · ${name}, home ${hub}`,
  sumFunding: (fd: string, carrier: string, fee: string) => `Costs and funding · ${fd} FD from ${carrier}, ${fee} FD fee`,
  sumTerms: (pct: string, n: number, vet: string) => `Terms · ${pct} margin, up to ${n} loads, ${vet}`,
  startButton: (name: string) => `Start ${name}`,
  switched: (name: string) => `You're in ${name} now. Your carrier is one tap away, at the top left.`,
  refuseActive: "Your carrier's authority must be active to start a brokerage.",
  refuseWinding: "Your carrier is being liquidated.",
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
  riskLine: (pct: string) => `About ${pct} of loads never get paid, and more in a slump.`,
  bondMeter: (fd: string, bond: string) => `${fd} of your ${bond} FD bond in use`,
  atBond: "You won't get new loads until this comes down.",
  ownPaper: (days: number) => `It's paid at net ${days} and never factored, because it's between your own companies.`,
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
  moveNote1: "It counts as equity, not revenue, so it adds nothing to your profit, your Miles or your Intel page.",
  moveNote2: "It's logged under Money in both companies. Nobody else sees it.",
  moveButton: (fd: string) => `Move ${fd} FD`,
  refuseMoveWinding: (name: string) => `${name} is being liquidated, so no money can leave it.`,
  refuseMoveStake: (name: string) => `${name} is below its minimum stake. No money can leave until it's back above it.`,
  refuseMoveOverdue: (name: string) => `${name} was past the debt limit at its last weekly check. No money can leave until a weekly check finds it back within it.`,
  refuseMoveNegative: (name: string) => `That would leave ${name} below zero.`,
  refuseMoveBond: (fd: string) => `The bond has to stay while loads are open. You can move up to ${fd} FD.`,
  // Pass to the brokerage (the carrier's direct-contract tender).
  passButton: (b: string) => `Pass to ${b}`,
  passUnder: (b: string) => `${b} takes the load under its bond. The shipper pays ${b}. You don't bill or owe anyone.`,
  passRows: (b: string, fd: string, used: string, bond: string) => [`Shipper pays ${b} · ${fd} FD`, `Bond in use after · ${used} of ${bond} FD`] as const,
  passThen: (b: string) => [`Then · ${b} posts it, or tenders it to another carrier`, "Your contract · counts it covered once delivered"] as const,
  notNow: "Not now",
  refusePassBoard: "You can only pass a load from your direct contract.",
  refusePassBond: (b: string) => `${b} would go over bond. Pay carriers first.`,
  refusePassClosed: (b: string, why: string) => `${b} isn't taking loads: ${why}.`,
  refusePassWindow: "The tender's window has closed.",
  // Tender to the carrier (the brokerage's Book).
  tenderButton: (carrier: string) => `Tender to ${carrier}`,
  tenderRows: (fd: string, carrier: string) => [`Shipper pays you · ${fd} FD`, `You pay ${carrier}`] as const,
  allowed: (lo: string, hi: string) => `Allowed on this lane · ${lo}–${hi}/mi`,
  /** The margin's label; the figure beside it, in its own colour, carries the unit. */
  yourMargin: "Your margin · ",
  /** UX's line on a posting tendered to the owner's carrier. */
  tendered: (carrier: string) => `Tendered to ${carrier}`,
  /** UX's line (brokerage-ux.md section 7): the own carrier let the tender lapse, and the load went to the board at the offered rate. */
  lapsed: (carrier: string, rate: string) => `${carrier} didn't take it · posted at ${rate}/mi`,
  refuseNoTruck: (carrier: string) => `${carrier} has no free truck in reach of the pickup.`,
  /** The writer's (brokerage-strings.md), after QA's hold replay; ownFirstSkips names what the order's rule checks, a truck at the pickup's hub. */
  ownFirstSkips: (carrier: string, trailer: string, hub: string) => `${carrier} has no free ${trailer} at ${hub}, so your standing order would post it.`,
  ownFirstSkipsFloor: (carrier: string, trailer: string, hub: string) => `${carrier} has no free ${trailer} at ${hub}, and the shipper's full rate is under the lane's floor, so your standing order would decline it.`,
  ownFirstRate: (carrier: string) => `It goes to ${carrier} at your posting rate, within the lane's band. ${carrier} can still decline it.`,
  saved: "Standing order saved.",
  licenceFromIt: (licence: string) => `License · ${licence} FD · paid out of the amount you move`,
  tenderNote1: (days: number) => `It's paid at net ${days} and never factored, because it's between your own companies.`,
  tenderNote2: "The load counts once for you, not twice.",
  tenderAt: (rate: string) => `Tender at ${rate}/mi`,
  refuseBand: (lo: string, hi: string) => `That's outside this lane's range: ${lo}–${hi}/mi.`,
  refuseNotDirect: "Only freight a shipper sent you directly can go straight to your carrier.",
  refuseCarrierCant: (carrier: string, why: string) => `${carrier} can't take it: ${why}.`,
  refusePassedBack: (carrier: string) => `${carrier} passed you this load, so it can't go back. Post it, or tender it to someone else.`,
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
  wayOut: (owed: string, n: number, lands: string, fee: string) => `You're owed ${owed} FD. Cash ${n === 1 ? "one invoice" : `${n} invoices`} now to get ${lands} FD today, after ${fee} FD in fees. That puts you back within the debt limit.`,
  sheetTitle: "Cash this invoice now",
  /** An invoice whose load the page no longer knows has its number for `o` and no `d`. */
  invoiceRow: (o: string, d: string, fd: string, date: string) => `Invoice${d ? ` · ${o} to ${d}` : ` ${o}`} · ${fd} FD, due ${date}`,
  /** When an invoice falls due, after "due": the weekday and the days to go, not the date (the game's months are 30 days,
   * so "Feb 30" exists and reads as a bug; the diaries, 2026-11-09). */
  dueWhen: (weekday: string, days: number) => (days <= 0 ? "today" : days === 1 ? `${weekday}, tomorrow` : `${weekday}, in ${days} days`),
  feeContract: (rate: string, aging: string, n: number, fd: string) => `Fee · ${rate} contract + ${aging} at ${n} days old · ${fd} FD`,
  feeSpot: (spot: string, aging: string, n: number, fd: string) => `Fee · ${spot} spot + ${aging} at ${n} days old · ${fd} FD`,
  youGet: (fd: string) => `You get today · ${fd} FD`,
  note: (date: string) => `The shipper pays the factor when it's due, ${date}. The fee goes to the reserve.`,
  /** A brokerage's sheet only (brokerage-strings.md). */
  brokerNote: "Cashing it doesn't change what you owe carriers, or when.",
  button: (fd: string) => `Cash it now · ${fd} FD`,
  notNow: "Not now",
  cashed: (date: string, fd: string) => `Cashed ${date} · ${fd} FD received`,
  refusePaid: "This invoice is already paid.",
  refuseOwn: "You can't cash invoices between your own companies early.",
  refusePlayer: "You can't cash invoices from player shippers early yet.",
  refuseLiquidation: "Your company is being liquidated, so nothing can be cashed early.",
  refuseDueToday: "It's due today. You'll get it fee-free.",
  /** Finance › Open invoices (UX). */
  openHeader: (n: number, fd: string) => `Open invoices: ${n} · ${fd} FD`,
};
