import { countWord, type NewCarrier } from "./brokerrules.js";
import { HAUL } from "./copy-haul.js";
import { withGrammar } from "./format.js";

/**
 * The diaries batch's strings (engineering's placeholders of 2026-11-09, worded by the writer the same day). Keys are
 * engineering's; each comment names where the string shows. They fold into copy.ts the next time engineering touches
 * these call sites; until then this file is copy like copy.ts, the writer's to word.
 */
const paysThere = (n: number): string => (n === 0 ? "nothing pays there now" :`${n} ${n === 1 ? "load pays" : "loads pay"} there`);
/** Page batch P2, G3: a count, or nothing where no true count can be given (a truck that is not idle). */
const paysPart = (n: number | null): string => (n === null ? "" : ` · ${paysThere(n)}`);
/**
 * Page batch P2, G2: an empty run's figure, "about 190 FD", and with the limits on what it takes from cash, said so ("about
 * 190 FD from cash": fuel, maintenance, the driver's pay that leaves the company and the tolls).
 */
/**
 * Page batch P6, C1: which week's lease minimum a load's lessor's share goes to, as the page says it: "next" when no truck
 * could deliver it this week (standingOrders.ts rentDueWeek `next`); "either" when it could, but the truck's own plan
 * unloads it in a later week (rentPlanNext); else "this". A boolean reads as before (true "next", false "this").
 */
export type RentWeek = "this" | "next" | "either";
const weekOf = (x: boolean | RentWeek): RentWeek => (x === true ? "next" : x === false ? "this" : x);
/**
 * "this week's lease minimum", "next week's lease minimum", or this week's with next week's in brackets. The writer's pass
 * of 2026-12-09: weeks run Monday to Sunday, and the share goes to the week the load delivers in, so "after Sunday" is the
 * whole condition; the figure beside it stays this week's.
 */
const weekMinimum = (x: boolean | RentWeek): string => {
  const k = weekOf(x);
  return k === "next" ? "next week's lease minimum" : k === "either" ? `this week's lease minimum (${EITHER_WEEK})` : "this week's lease minimum";
};
const EITHER_WEEK = "next week's if it delivers after Sunday, as planned";
/** Page batch P7, item 2: the week's minimum with no bracket ("the lease minimum" when it may be either week's). */
const weekMinimumShort = (x: boolean | RentWeek): string => {
  const k = weekOf(x);
  return k === "next" ? "next week's lease minimum" : k === "either" ? "the lease minimum" : "this week's lease minimum";
};
/** "a", "a and b", "a, b and c". */
const andList = (xs: string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0] ?? "");
/** The rows' own form: "lease minimum" (this week), "next week's lease minimum", or with the either-week clause after. */
const rowMinimum = (fd: string, x: boolean | RentWeek, tail: string): string => {
  const k = weekOf(x);
  return k === "next" ? `${fd} FD of next week's lease minimum ${tail}` : k === "either" ? `${fd} FD of lease minimum ${tail} (${EITHER_WEEK})` : `${fd} FD of lease minimum ${tail}`;
};
/**
 * Page batch P6, B1: the promise's lead, the engine's own count (standingOrders.ts dispatcherWouldBid) read as the board
 * stands: one load named, or how many with the first named. "As things stand": a reading, never a promise.
 */
const bidsOnLead = (n: number, trailer: string, hh: string, from: string, to: string, short = false): string =>
  n === 1 ? `As things stand, your dispatcher bids on ${from} → ${to} at ${hh}.` : `As things stand, your dispatcher bids on ${n} ${trailer} loads at ${hh}, ${short ? `${from} → ${to} first` : `starting with ${from} → ${to}`}.`;
/**
 * Why a load is not the dispatcher's to take (the engine's NotDispatchers), for the lines that name it. A load tendered to
 * another carrier or held for a brokerage's answer is not on the owner's board, so no line names or counts it.
 */
type NotYours = "local" | "released" | "ownBrokerage" | "vetting" | "credit" | "hot" | "tracking";
const runFd = (fd: string, cash: boolean): string => `about ${fd} FD${cash ? " from cash" : ""}`;
/** Page batch P13, item 6: the close of the "after this run" rows: no action calls the queued trip home off once it is set. */
const AFTER_SET = "You can't call it off later.";
/** Page batch P20, item 8 (labor.homeRun.callOff; labor.ts callOffHome, refused once the days off have started). */
const CALL_OFF_UNTIL = "You can call it off until the days off start.";
/**
 * Page batch P16, item 1: what follows if the next round wins nothing, for the Leave-it lines (limitsui.ts insteadLine): an
 * idle truck sits, a truck on a job sits once it is empty, and an idle truck under a standing notice that runs runs empty
 * as the notice line says ("runs": nothing said here).
 */
type Sits = "idle" | "job" | "runs";
/**
 * Page batch P16, item 10(d): after "won at 2.65/mi, above your 2.60" (a carrier that bid more won): the poster's award rule
 * (standingOrders.ts scoreBid: the rate weighed with the carrier's reputation, its truck's empty miles to the pickup and its
 * home edge there) and what gave the winner the most (`why`, lostBeat's words, board.ts lostBidWhy), when kept.
 */
const dearerWon = (why: string | null): string => `: loads are awarded on rate, the carrier's record, its home market and how close its truck is${why ? `, and this carrier won ${why}` : ""}`;
/**
 * Page batch P16, item 1: the caution every Leave-it form that names a bid ends on, once (`n`, the round's bids).
 * Page batch P17, item 1(c): both ways a bid named for a later round comes to nothing: another carrier books the load at
 * its Book now between the reading and the round (board.ts autoBook), or the bid loses at the round.
 */
// Page batch P22, item 1: `short`, the caution cut to what is needed to be true, for a Leave-it line that runs past six
// lines with the long one.
// Page batch P24, item 2: `after`, dispatcher.limits.lookAfterRound binds the company and it has an order to book (limitsui.ts
// lookAfterShown): the look for Book now runs again once the round's new loads are posted, in the round's own minute
// (board.ts autoBook), so the truck is never said to sit past the round; the caution says that look instead.
const winNone = (n: number, sits: Sits, short = false, after = false): string =>
  short
    ? n === 1
      ? "It might not win it."
      : "It'll win one at most, maybe none."
    : n === 1
      ? `Another carrier could book it first, or the bid could lose${after && sits !== "runs" ? `. ${THEN_LOOKS}` : sits === "idle" ? ". Either way, the truck sits" : sits === "job" ? ". Either way, the truck sits once it's empty" : ""}.`
      : `It'll win one at most, maybe none: bids can lose, and other carriers can book loads first${after && sits !== "runs" ? `. ${THEN_LOOKS}` : sits === "idle" ? ". If none wins, the truck sits" : sits === "job" ? ". If none wins, the truck sits once it's empty" : ""}.`;
/** Page batch P24, item 2: the look after the round (board.ts autoBook with dispatcher.limits.lookAfterRound), in a clause. */
const LOOK_AFTER = "then it checks again once new loads post";
/** The same as a sentence of its own, after the caution (winNone). */
const THEN_LOOKS = "Then it checks again once new loads post";
/**
 * Page batch P22, item 1: the truck card's Leave-it line holds to six lines at a phone's width (44 characters a line, 264
 * in all). `lines44` wraps on spaces as the page's 375 px column does; `firstFit` takes the first form that fits, else the
 * last (the shortest). Each Leave-it form lists its own forms longest first: with the dispatcher's limits, then without
 * them (they stand on the dispatcher's card and in the "Looking N mi out" line), then with the caution cut to what is
 * needed to be true (shortCaution).
 */
const SIX_LINES = 264;
export const lines44 = (s: string): number => {
  let n = 1;
  let cur = 0;
  for (const word of s.split(" ")) {
    const add = cur === 0 ? word.length : cur + 1 + word.length;
    if (add > 44 && cur > 0) {
      n++;
      cur = word.length;
    } else cur = add;
  }
  return n;
};
export const fitsSix = (s: string): boolean => s.length <= SIX_LINES && lines44(s) <= 6;
const firstFit = (...forms: string[]): string => forms.find(fitsSix) ?? forms[forms.length - 1]!;
/**
 * Page batch P24, item 1 (dispatcher.limits.readyWaitFloor): beside a floor's words, the wait for a load ready on a later day
 * that the engine adds to what the load must clear (standingOrders.ts readyWaitPerMile, a figure a loaded mile; `wait`,
 * shown to the cent, limitsui.ts waitShown). `short`: without "at the pickup", for a line pressed for room.
 */
/** A floor and the wait added to it, to the cent, from the two figures as shown ("2.94" and "0.62": "3.56"). */
const sumShown = (floor: string, wait: string): string => (Math.round((parseFloat(floor) + parseFloat(wait)) * 100) / 100).toFixed(2);
/**
 * What a load has to pay a mile, the sum first, after the rate it pays: with no wait, ", under your floor of 2.94 for it";
 * with one, "; it needs 3.56: your floor of 2.94 and 0.62 for the wait at the pickup", so the line never reads as 3.01 under
 * 2.94. `yours`: the eased-floor words, beside the floor.
 */
const underNeed = (floor: string, yours: string | null, wait: string | null, short = false): string =>
  wait
    ? `; it needs ${sumShown(floor, wait)}: your floor of ${floor}${yours ? ` (${yours})` : ""} and ${wait} for the wait${short ? "" : " at the pickup"}`
    : `, under your floor of ${floor} for this load${yours ? ` (${yours})` : ""}`;
/** A load that clears what it has to pay: "your 2.50 floor", or with the wait "the 2.90 it needs (your 2.50 floor and 0.40 for the wait)". */
const overNeed = (floorWords: string, floor: string, wait: string | null, short = false): string =>
  wait ? `the ${sumShown(floor, wait)} it needs (${floorWords} and ${wait} for the wait${short ? "" : " at the pickup"})` : floorWords;
/** Page batch P22, item 5: the idle card's next look for Book now (stuckPaysReach, stuckBidsReach). */
const stuckLook = (hh: string): string => ` It checks again at ${hh} for a load it can book at Book now.`;
/**
 * Page batch P22, item 2 (limitsui.ts notFreeLine): a truck on a job not yet planned, with Book now first and an order to
 * book: the first look in the planning window (`first`), the looks' step in hours (`every`), the order's own margin over
 * the floor (`margin`, "5%", or null at none).
 */
export type NotFreeLook = { first: string; every: number; margin: string | null };
const lookAheadWords = (x: NotFreeLook, round: string, short: false | "mid" | true | "tight" = false): string =>
  short === true || short === "tight"
    ? `Leave it and from ${x.first} it checks every ${x.every} h to book a load whose Book now pays your floor${x.margin ? (short === "tight" ? ` +${x.margin}` : ` plus ${x.margin}`) : ""}, and bids for more at rounds from ${round}. It might get none.`
    : `Leave it and${short === "mid" ? "" : ", as things stand,"} your dispatcher checks every ${x.every} h from ${x.first} for a load to book whose Book now pays your floor${x.margin ? ` plus ${x.margin}` : ""}, and bids for more at rounds from ${round}. It might get none.`;
/**
 * Page batch P22, item 1: the caution of a Leave-it line cut to fit, with the dispatch team's (sitMayBeSkipped: it may pass
 * the truck over) in it where `skip`.
 */
const shortCaution = (n: number, skip: boolean): string =>
  skip ? (n === 1 ? "It might skip this truck, or not win it." : "It might skip this truck. It'll win one at most, maybe none.") : winNone(n, "runs", true);
/** Page batch P13, item 3: how the week's lease minimum gets paid, said beside it while part is unpaid. */
const minimumPaysIt = (share: string): string => `the lessor's ${share} of each load goes toward it`;
/**
 * Page batch P11, item 1: the words for a Book now that is red, one form wherever a line or a confirm names one (the idle
 * card's named load, sitNothingLaterNamed; the Next load card's confirm row, sitConfirmBook). `loss`: the profit's size.
 */
const bookNowRed = (loss: string): string => `Book now would be ${loss} in the red`;
/**
 * Page batch P12, item 4: an empty-mile figure of 0 (the engine's reach is then 0 every day: dispatcherLimits.ts reachMi,
 * so only loads that start where the truck stands). The lines that said "within 0 mi" or "0 mi out" say this instead.
 */
const ZERO_MI = "0";
// Page batch P15, item 10: when the driver's days out count from 0 again (labor.ts dailyDrivers: at any day's end the truck
// stands idle, parked or in the shop within map.nearbyRadiusMi of the home hub, whether or not days off were taken).
const homeCountAgain = (radius: string): string => `Days out start over at 0 at the end of any day the truck is sitting within ${radius} mi of home, with or without days off.`;
const STANDS = "at the truck's location";
/** The idle card's later-load lines' lead (sitNothingLater, sitNothingLaterNamed), with page batch P12's form at 0. */
const noneWithin = (trailer: string, mi: string, hh: string): string =>
  mi === ZERO_MI ? `Right now, there's no ${trailer} load that starts ${STANDS} and that your dispatcher would bid on at ${hh}.` : `Right now, there's no ${trailer} load within ${mi} mi that your dispatcher would bid on at ${hh}.`;
/**
 * Page batch P11, items 1 and 3: the home-time rule for a truck sent home for days off after its run (board.ts
 * maybeReposition, fatigue.homeward): the queued line's own clause, in the queued line, its toast and the confirm row.
 */
/** Page batch P17, item 10(a): the same rule, short, for the after-this-load row and the truck card's order line. */
const homeQueuedShort = (mi: string, days: number): string => `On a load toward home, or empty once it's within ${mi} mi or waits ${days} ${days === 1 ? "day" : "days"}`;
const homeQueuedRule = (mi: string, days: number): string => `on a load headed that way, or empty once it's within ${mi} mi of home or has waited ${days} ${days === 1 ? "day" : "days"} for one`;
/**
 * Page batch P8, item 2, and P11, item 8: the pay card's board-said line's lease clause (paySaid's `rent`), two short
 * sentences a case: what the lessor's share put toward the lease minimum at delivery against what the board counted at
 * booking (`fd`, its size; `more`: more went to the minimum), and what that does to profit against the board's figure.
 * `newWeek`: the lease week turned over between booking and delivery (the new week's minimum, not this week's).
 * `counted`: the board counted some of the share toward the minimum at booking (with none, "318 of the lessor's share",
 * as the producer worded it; with some, "318 more ... than the board counted"). `sole`: this clause is the only thing the
 * line names between the board's figure and Profit (no set-aside, detention, pay change or trip cost), so "That is why
 * profit is ..." is the whole gap; else the clause says its own part ("That adds 318 to profit against the board's").
 */
const rentSaid = (r: { fd: string; more: boolean; newWeek: boolean; counted?: boolean; sole?: boolean }): string => {
  const week = r.newWeek ? "the new week's minimum" : "this week's lease minimum";
  const share = r.more && r.newWeek && r.counted === false ? `${r.fd} of the lessor's share` : `${r.fd} ${r.more ? "more" : "less"} of the lessor's share than the board counted`;
  const first = r.newWeek ? `A new lease week started before the load delivered, so ${share} went toward ${week}` : `${share.charAt(0).toUpperCase()}${share.slice(1)} went toward ${week}`;
  const why = r.sole ? `That's why profit is ${r.fd} ${r.more ? "above" : "below"} the board's figure.` : r.more ? `That puts profit ${r.fd} above the board's figure.` : `That puts profit ${r.fd} below the board's figure.`;
  return `${first}${r.more ? ", which you owe anyway" : ""}. ${why}`;
};
/**
 * Page batch P9, item 5: the reach's widening (engine dispatcherLimits.ts reachMult) in one set of words wherever a
 * first-time player reads it: it starts once a truck has had no load for bookNow.desperation.idleHours (`hours`), then grows
 * by reach.perDay of the owner's figure a day, to the widest. "after the first" (day), or "after the first 36 hours".
 */
const afterFirst = (hours: number): string => (hours === 24 ? "after the first" : `after the first ${hours} hours`);
/** bookNow.desperation.idleHours in words: "a day", or "36 hours". */
/** Page batch P18, item 3: "2nd", "4th". */
const ordinal = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;
// Page batch P19, item 2: from when the dispatcher bids on a load ready on a later day, for an idle truck: with
// dispatcher.limits.readyAheadDays (`ahead`) it reads the loads ready that many days ahead as the day's, so from that many
// days before its ready day; 0, from the ready day itself. `one`: the sentence names one load; else each of several.
const bidsFrom = (ahead: number, one: boolean, short = false): string =>
  ahead <= 0 ? (one ? "then" : short ? "from its ready day" : "from the day it's ready") : `from ${ahead === 1 ? "the day" : `${ahead} days`} before${one ? "" : " it's ready"}`;
const idleWords = (hours: number): string => (hours === 24 ? "a day" : `${hours} hours`);
/** reach.perDay of a figure with no number in the line: "this far again", "half this far again", "2 times this far again". */
const stepAgain = (perDay: number, what: string): string => (perDay === 1 ? `${what} again` : perDay === 0.5 ? `half ${what} again` : `${perDay} times ${what} again`);

/** dispatcher.limits.fairTurn (dispatcherLimits.ts lookLine): the trucks take their turns at a look, the longest wait first. */
const FAIR_TURN_WORDS = "When several trucks want the same load in the same minute, the one that has waited longest for a load picks first.";

/** whenIdle's words, shared with readyWhenIdle (client batch 7b), so the two can't drift apart. */
const PENDING_WHEN_IDLE = (truck: number): string => `once truck ${truck} is idle`;

/**
 * The set-asides' one name each (page batch P1, D2): what the board set aside that the settlement doesn't charge, said the
 * same on the load sheet's cash estimate ("plus 92 set aside for the empty run after this load") and on the pay card's
 * board-said line ("after setting aside 92 for the empty run after this load").
 */
const ASIDE_WHAT = { run: "for the empty run after this load", repairs: "toward repairs", insurance: "toward insurance" } as const;

export const PENDING = withGrammar({
  // tabs.ts: the Dealer's and Finance's teaser card, after "Opens " (the director, 2026-11-09: they open the moment the
  // first truck is affordable, whatever the walkthrough's step; firstTruckOpen also opens them at Julia's first-truck
  // step and with the businesses layer).
  dealerOpens: "when you can afford your first truck",
  financeOpens: "with the Dealer",
  // ui/panels/Company.tsx, the insurance market row (page batch P85a, item 8): lossRatio over the months the engine keeps
  // (insurance.ts: one a month, the month running included, at most 12); `months` is how many it holds.
  lossRatioLine: (pct: string, months: number) => (months >= 12 ? `insurers paid out ${pct} of premiums over about the last year` : `insurers have paid out ${pct} of premiums since the world began`),
  // ui/panels/Yard.tsx, Offer for lease: its answer, with the order's own minimum term (leaseui.ts offerMinWeeks).
  leaseOffered: (weeks: number) => `Offered for lease: ${weeks} ${weeks === 1 ? "week" : "weeks"} minimum`,
  // tabs.ts: Staff's teaser card, after "Opens " (its `open`: a second truck, or a truck with no driver); Contracts and the
  // Guide's contracts page say the same where they send a player to Staff (page batch P85a, item 1).
  staffOpens: "with a second truck or no driver",
  staffShut: "Staff opens with your second truck, or when a truck has no driver. Then hire a sales rep there.",
  // ui/More.tsx TeaserCard (the Dealer, before it opens): the price of the goal, never a dead tap. figures.ts gapToTruck:
  // the cheapest route's cash on the day on a purchase loan (down payment, stake, tax, less the lease deposit). The
  // teaser then shows firstTruckToGo under it. (Client pass 2: the cushion left the figure; it is firstTruckCushion now.)
  dealerPrice: (needFd: string) => `Your first truck takes about ${needFd} FD in cash when you sign, with a loan for the rest.`,
  dealerPriceNone: "There are no trucks for sale anywhere right now.",
  // The one first-truck figure (the director, 2026-11-09; figures.ts firstTruckLine): on the Dealer's teaser, Julia's
  // page ("Next on the road") and the Dealer's own card. The cheapest truck's cash on the day, less the player's cash.
  firstTruckToGo: (fd: string) => `To your first truck: ${fd} FD`,
  // Once met; the Dealer opens on the same figure. Client batch 6b (the director): only for a truck that delivers today.
  firstTruckMet: "You can buy today",
  // Met, for a truck from the queue (the used lot or new from the NPC dealer, or a player dealership's stock): the day it
  // is delivered. The Dealer opens on this too. Same places as firstTruckMet.
  // Client batch 7 (the writer, QA's one word for one event): "ready" everywhere an order's day is said.
  firstTruckOrderToday: (date: string) => `You can order today · ready ${date}`,
  // The Dealer's card, a second line when another truck delivers sooner than the priced one (figures.ts firstTruckLine
  // `sooner`): the soonest, and of those the least cash today. `trailer` is its trailer ("dry van"; the engine keeps no
  // model year, so none is said); `fd` its cash today; `date` null when it delivers today.
  // The writer: "a truck with a" (the trailer isn't the truck), and the figure is cash at signing, not a gap ("0": the hold covers it).
  // Client batch 7: `hauls` names the company's freight when the sooner truck's trailer isn't it (as pricesLeastCash does),
  // and `date` can be whenIdle for a listing while the leased truck is on a run.
  soonerTruck: (trailer: string, fd: string, date: string | null, hauls: string | null = null) => `Or there's a truck with a ${trailer}${hauls ? ` (your company hauls ${hauls})` : ""}, ready ${date ?? "today"}: ${fd === "0" ? "the money held toward your truck already covers it" : `it takes ${fd} FD in cash`}.`,
  // Julia's page, under the figure, while the priced truck comes from the queue: what waiting keeps paying the lessor.
  // figures.ts waitCostFd: the lease's share of gross × the company's weekly gross lately (last month's revenue over its
  // weeks, else revenue so far over the weeks since it started) × the share of its fleet on the lease × days / 7, to 10 FD.
  // Client batch 7 (QA: "lately" read a month the truck sat idle): `basis` is figures.ts weeklyGross's, the basis that covers
  // more weeks: "start" (the company's gross since it started; nearly always) or "month" (last month's).
  waitCost: (date: string, share: string, days: number, fd: string, basis: "month" | "start" = "start") => `If you wait until ${date}, you keep paying the lessor ${share} of gross for ${days} ${days === 1 ? "day" : "days"}. That's about ${fd} FD, going by your average week ${basis === "month" ? "last month" : "since you started"}.`,
  // Once a truck is ordered to replace the lease (figures.ts orderedFirstTruck): the Dealer's card, the teaser and
  // Julia's page say the wait in place of the figure; What now? says it too (whatNowOrdered).
  // The writer: "ready", not "arrives": the date is the earliest, and the hand-over waits for a day's close with the
  // leased truck idle (deliverOrders at endOfDay), so no line promises the day itself.
  truckOrdered: (date: string, days: number) => `Your truck is ready ${date}, in ${days} ${days === 1 ? "day" : "days"}. Until then the leased one runs`,
  // Its day has come: it takes over when the leased truck is next idle at a day's close (dealer.ts deliverOrders).
  // Client batch 8b item 17 (the writer's 7b item 6, the director's shape): "ready since" an ordered truck past its ready
  // day; `date` null on the ready day itself ("ready today"); `n` the leased truck's number, which the new one keeps;
  // `swap` assets.swapAtNextIdle, which hands it over the moment the leased one next stands idle.
  truckOrderedDue: (date: string | null, n: number, swap: boolean) => `${date === null ? "Your truck is ready today" : `Your truck has been ready since ${date}`} · ${(swap ? `you get it the next time leased truck ${n} is idle` : `you get it the first time leased truck ${n} is idle at the end of a day`)}`,
  // What now?, rule 5, while a truck ordered to replace the lease is at the dealer (nextstep.ts "ordered").
  whatNowOrderedAction: (days: number, date: string | null = null, n = 1, swap = false) =>
    days > 0 ? `Your truck will be ready in ${days} ${days === 1 ? "day" : "days"}. Until then, you run the leased one.` : `${date === null ? "Your truck is ready today" : `Your truck has been ready since ${date}`}. You get it ${(swap ? `the next time leased truck ${n} is idle` : `the first time leased truck ${n} is idle at the end of a day`)}.`,
  whatNowOrderedReason: (swap = false) => `Keep the leased truck booked: it earns until it goes back. ${swap ? "You swap the next time it's idle." : "You swap the first time it's idle at the end of a day."}`,
  // Julia's advice under it, never part of it: guide.gapCushionWeeks of the company's own spending, rounded. Shown once a
  // week of spending is known.
  firstTruckCushion: (fd: string) => `Before you sign, I'd set aside about ${fd} FD for fuel and repairs.`,

  // What now? and the ways-out sheet (the director, 2026-11-09: "stranded" is its own state; the cheapest exit first).
  strandedAction: (truck: number, place: string) => `Truck ${truck} is stranded in ${place}. No load it can take there would pay.`,
  // `exit` is exitHome or exitTo. exitTo already counts its loads; exits.ts lists a hub only when a load pays there, so
  // a 0 is always home, said plainly rather than left out.
  strandedReason: (exit: string) => `Cheapest way out: ${exit}.`,
  strandedNext: (exit: string) => `Next cheapest: ${exit}.`,
  // No exit at all: home is where the truck stands, and no hub within an empty run's reach has a load that pays it.
  strandedNone: "Right now, no hub this truck can run to empty has a load that would pay. Check again after the next round.",
  waysOutTitle: "Ways out",
  waysOutBoard: "The board from here",
  // Client pass 2 (the writer's note 1): home says its loads too, and a 0 reads "nothing pays there yet". Send empty's
  // list (Fleet.tsx) uses exitTo for every hub, so its count is the ways-out sheet's (exits.ts paysFrom).
  // Page batch P2: `cash`, the figure is what the run takes from cash (G2); `pays` null, no count (G3, a truck not idle).
  exitHome: (mi: string, fd: string, time: string, pays: number | null, cash = false) => `Home · ${mi} mi empty · ${runFd(fd, cash)} · ${time}${paysPart(pays)}`,
  exitTo: (hub: string, mi: string, fd: string, time: string, pays: number | null, cash = false) => `${hub} · ${mi} mi empty · ${runFd(fd, cash)} · ${time}${paysPart(pays)}`,
  // Page batch P12, item 2: the truck card's "Send to" list (Fleet.tsx SendEmpty), short enough for a phone's select: the
  // town, its empty miles, the run's FD and the count; "empty", "about", "from cash" and the time stay in the line under the
  // button (movePrice). `pays` null: no count.
  // Page batch P13, item 9: a town where nothing pays ends "· 0 loads pay", the same form as "· 2 loads pay" (was "· nothing pays").
  exitToShort: (hub: string, mi: string, fd: string, pays: number | null) => `${hub} · ${mi} mi · ${fd} FD${pays === null ? "" : ` · ${pays} ${pays === 1 ? "load pays" : "loads pay"}`}`,
  // Page batch P2, G2 and G8: the Truck card's run price (copy.ts MOVE.price and MOVE.empty, with the cash said), and the
  // time with the arrival by the driver's legal hours and rest ("8 h driving, arrives Wed 06:00").
  movePrice: (mi: string, fd: string, time: string, cash: boolean) => `${mi} mi empty · ${runFd(fd, cash)} · ${time}`,
  moveEmpty: (hub: string, mi: string, fd: string, time: string, cash: boolean) => `To ${hub} · ${mi} mi empty · ${runFd(fd, cash)} · ${time}`,
  // The writer's pass of 2026-12-21: an arrival that waits on a rest says so (`rest`: its hours, `first`: the driver rests
  // before setting out, else on the way), so "2 h driving" beside an arrival 12 h off has its reason.
  runArrives: (driving: string, when: string, rest: { h: string; first: boolean } | null = null) =>
    rest ? `${driving} driving ${rest.first ? `after ${rest.h} of rest` : `and ${rest.h} of rest on the way`}: arrives ${when}` : `${driving} driving, arrives ${when}`,
  handOverGoCash: (fd: string, time: string) => `Go to the hand-over · ${runFd(fd, true)} · ${time}`,
  // The run's "?" sheet with the limits on (explain.ts move.cost): its rows add to what the run takes from cash.
  runSheetFuel: (mi: string) => `Fuel and upkeep, ${mi} mi empty`,
  runSheetTotal: (time: string) => `From cash, about (${time})`,
  runSheetOwnPay: (fd: string) => `Your pay as the driver for these miles, ${fd} FD, isn't counted, because it stays in the company.`,
  runSheetLeftOut: "This also leaves out a night's parking, any breakdown on the way, and the month's fuel tax on these gallons.",
  // logic.tsx idleWhy, a truck the board strands: loads in range, none this truck may take now (the board's block:
  // locals first, a tender, vetting, the authority's age). Break-even is the next branch's line, not this one.
  idleStranded: (trailer: string) => `There are ${trailer} loads in range, but this truck can't take any of them right now. They're held for local carriers or closed to you.`,

  // Send home (the director, 2026-11-09). An owner-operator's two buttons:
  // Page batch P16, item 8: each button says what it does ("back to work" read as "cancel home"). Both run the truck home
  // empty now (actions.ts send_home: startEmptyRun, or straight home for days off).
  sendHomeWork: "Run home now, then keep working",
  homeTimeDays: (days: number) => `Run home now for ${days} ${days === 1 ? "day" : "days"} off`,
  sendHomeWorkToast: "Running home empty, then back to work from there",
  sendHomeWorkDoes: "Runs the truck empty to your home hub. No days off: it keeps working from there.",
  homeTimeDoes: (days: number) => `Runs the truck empty to your home hub, then ${days} ${days === 1 ? "day" : "days"} off.`,
  // On the road, queued after the delivery (labor.sendHomeWhileMoving): home time, with its days (Fleet.tsx sets the
  // button as "{sendHomeAfter} · {homeTimeDays}"), until the engine can queue "back to work". "Run", not "delivery":
  // Fleet.tsx shows it on any moving truck, a loaded one or one running empty.
  // Page batch P16, item 8, in place of "Send home after this run · Home time · N days off": the drivers want home once the
  // job ends (actions.ts send_home sets wantsHome), and the home rules take them on a load headed that way or empty
  // (homeQueuedRule), so "Head home", not "Run home". `load`: a load in hand (Truck.loadId), else a run with none.
  headHomeAfterDays: (days: number, load = true) => `Head home after this ${load ? "load" : "run"} for ${days} ${days === 1 ? "day" : "days"} off`,

  // The net-30 warning (Needs you and Money): figures.ts cashDipAhead, cash today less the daily spend plus each invoice
  // on its due day; the first day under zero, the lowest point, and the next invoice due after that day.
  net30Warn: (date: string, lowFd: string, landsDate: string) => `At this rate, your cash drops below zero around ${date}, as low as −${lowFd} FD, before your next invoice gets paid on ${landsDate}.`,
  net30WarnButton: "See the invoices",
  net30Explain: "A truck you own bills on net 30. You get paid for a load 30 days after you deliver it, but you pay for fuel, drivers and insurance as you run.",
  // The test players of 2026-12-21: with factoring signed (or quick pay), the warning reads it (figures.ts paidOnDelivery,
  // cashPath's "delivered" flow); `fd` the pay counted a day, `all` when every truck is paid on delivery.
  net30ExplainPaid: (why: "factoring" | "quick" | "lease", fd: string, all: boolean) =>
    `${why === "factoring" ? "Factoring pays" : why === "quick" ? "Quick pay pays" : "The lessor pays"} you for ${all ? "your loads" : "some of your loads"} on delivery${why === "lease" ? "" : ", minus its fee"}. This forecast counts on about ${fd} FD a day from that, going by your recent pace. ${all ? "Older invoices still get paid on their own due dates." : "The rest of your loads bill on net 30."}`,

  // The ticket at the shoulder, said ahead (Rolling.tsx, a hand-booked load): parking.shoulderFineFd at patrolOdds.
  // Page batch P18, item 4 (ui/panels/Rolling.tsx): a dispatcher's load with no legal stop in reach gets shoulderAhead too, in
  // place of copy.ts tonightDispatcher ("your dispatcher picks the stop on the way"), which no rule makes true there.
  // Needs you's ticket card (logic.tsx, rolling.ts shoulderNeedOf): the ticket, its day, the month's count and sum where more
  // than one, and where the tick is.
  // Page batch P20, item 7: `near`, the town nearest where it stopped (the ticket's place, dispatcherLimits.ts noteTicket), and
  // the tick's place as shoulderPointer gives it: on the card, just under the More rules fold, not inside it.
  needShoulder: (truck: number, fd: string, when: string, count: number, sum: string, name: string, near: string | null = null) =>
    `Truck ${truck} got a ${fd} FD ticket ${when} for a night on the shoulder${near ? ` near ${near}` : ""}${count > 1 ? ` (${count} this month, ${sum} FD)` : ""}. Turn on "${name}" here, or on Your dispatcher's card, just under More rules.`,
  // Page batch P20, item 7 (ui/panels/Rolling.tsx, rolling.ts nightFirstShown): tonight's stop from the engine's plan
  // (trips.ts nightPlanOf). A town: its miles off the leg each way (offMi; trips.ts nightInTown adds them both ways to the
  // leg). The shoulder: the town nearest where the hours run out, the ticket (businesses.parking.shoulderFineFd) and the
  // patrol's odds (patrolOdds), as sites.ts charges it; `maxMi`, the town rule's miles when a town is chosen and the
  // mid-leg rule is on.
  tonightTownPlan: (place: string, offMi: string | null) => `Tonight's plan is to stay in town at ${place}${offMi ? `, ${offMi} mi off the road each way` : ""}, with no ticket.`,
  // Page batch P26, item 3: the resting line where the weekly hours hold the truck: the minute they come back (rolling.ts
  // weekHeldUntil), on the truck's card (Fleet.tsx HoursLines) and in the return card (ReturnCard.tsx).
  weekRests: (at: string) => `Out of weekly hours. Rolls again ${at}.`,
  doingWeekRest: (place: string, at: string) => `It's resting near ${place}, out of hours for the week. It rolls again ${at}.`,
  tonightShoulderPlan: (near: string, fd: string, odds: string, maxMi: number | null) =>
    `Tonight's plan is the shoulder near ${near}, with ${maxMi !== null ? `no legal stop or town within ${maxMi} mi of where its hours run out` : "no legal stop in reach"}. That's a ${fd} FD ticket if a patrol comes by, ${odds}.`,
  // Page batch P20, item 10 (the player's change 9): a hand bid's confirm row (sitsui.ts handBidTap; the Next load card's Bid
  // and the load sheet's): the rate, the lane, the round it clears at, that it can be withdrawn until then (cancel_bid), and
  // what a win does (board.ts award: the load is booked for the truck).
  handBidAsk: (rate: string, from: string, to: string, hh: string) => `Bid ${rate}/mi on ${from} → ${to}? The round clears at ${hh}, and you can withdraw your bid until then. If it wins, the load is booked for the truck.`,
  handBidGo: "Bid",
  // Turning the dispatcher off (ui/panels/Dispatcher.tsx flip): the switch sets the bidding orders aside (DISPATCHER_ORDERS:
  // bids, the floor, empty runs, Book now and tenders) and brings them back when switched on.
  dispatcherOffAsk: "Turn your dispatcher off? It stops bidding, booking and taking tenders, and your trucks wait for you. Your rules are saved for when you turn it back on.",
  dispatcherOffGo: "Turn it off",
  // Page batch P22, item 5 (ui/panels/Dispatcher.tsx flip): the toast once it is off; its rules are set aside (putAside) and
  // come back when it is turned on.
  dispatcherOffToast: "Dispatcher off. Your rules are saved for when you turn it back on.",
  // Page batch P20, item 11 (guide/operations.ts): the guide's words for Book now first, the night stop, days off and the free
  // time, with the config's figures.
  // Page batch P23, item 5: `idleH`, bookNow.desperation.idleHours: the floor the look reads is the truck's at the look,
  // eased by the hours it has had no load (board.ts lookPick, standingOrders.ts floorRate at its desperation).
  // Page batch P24, item 2: `after`, dispatcher.limits.lookAfterRound: the look runs again at each round once its new loads
  // are posted (board.ts autoBook). Here and in guideRounds, bookFirstOn and limitsBookFirst.
  // In fewer words with it, to stay within six lines at a phone's width.
  guideBookFirst: (every: number, rounds: string, idleH: number, after = false) =>
    after
      ? `Every ${every} hours, before each round's bids, and once its new loads post, your dispatcher books the best load in reach whose Book now is at least its floor plus this margin. With no load, the floor eases all the way by ${idleH} hours. It never bids under Book now`
      : `Every ${every} hours, and at ${rounds} before the bids, your dispatcher books the best load in reach whose Book now is at least its floor at the time plus this margin. With no load, the floor eases all the way by ${idleH} hours. It never bids under Book now`,
  // `every`, bookNow.autoEveryHours with Book now first (else null); `hours`, windows.planAheadHoursHuman with
  // windows.planFromUsual (else null); `ahead`, dispatcher.limits.readyAheadDays.
  // `fair`, dispatcher.limits.fairTurn with the limits on: the trucks' turns at a look (dispatcherLimits.ts lookLine), in
  // fairTurnWords.
  guideRounds: (rounds: string, every: number | null, hours: number | null, ahead: number, after = false, fair = false): string[] => [
    `<b>When it works.</b> The bids clear at ${rounds}.${every !== null ? ` If you let your dispatcher book at Book now, it also checks for loads every ${every} hours, and at each round before the bids${after ? " and again once its new loads post" : ""}.` : ""}${fair ? ` ${FAIR_TURN_WORDS}` : ""}`,
    // Page batch P23, item 5: the late free time is the one the plan counts with each dock's time at its longest, not a
    // time the truck cannot pass (windows.ts freeOf).
    ...(hours !== null ? [`Your dispatcher plans a busy truck's next load once it should be free within ${hours} hours, with each dock at the middle of its usual range. It only takes loads the truck could still make if every dock took its longest, though the truck can run later than that.`] : []),
    ...(ahead > 0 ? [`For an idle truck, your dispatcher also looks at loads that will be ready by the end of ${ahead === 1 ? "the next day" : `the next ${ahead} days`}, but the wait at the pickup counts against them.`] : []),
  ],
  // dispatcher.limits.fairTurn (dispatcherLimits.ts lookLine), the guide's sentence: FAIR_TURN_WORDS.
  fairTurnWords: FAIR_TURN_WORDS,
  guideNightTown: (fd: string, odds: string) => ` A new company starts with this on. When it's off, a truck with no legal stop in reach sleeps on the shoulder. That's a ${fd} FD ticket if a patrol comes by, ${odds}`,
  // Page batch P24, item 3: `noFuel`, labor.homeRun.noIdleFuelOnDaysOff: no idle fuel for a whole day off, one that begins
  // with the driver already off (labor.ts offAtHomeTrucks), so not the day days off are ordered.
  guideHomeRun: (radius: string, callOff: boolean, lead: boolean, noFuel: boolean): string[] =>
    [
      lead ? `<b>Days off.</b> In the days before a driver is due home, your dispatcher takes only loads that end within ${radius} miles of home or no farther from home than where the truck becomes free.` : "",
      `${callOff ? "If you order days off, you can call them off on the truck's card until they start." : ""}${callOff && noFuel ? " " : ""}${noFuel ? "A truck at home doesn't burn any idle fuel on a full day off, which is a day that starts with its driver already off." : ""}`,
    ].filter((x) => x !== "").map((x, i) => (i === 0 && !lead ? `<b>Days off.</b> ${x}` : x)),
  // Page batch P20, item 2 (dispatcher.limits.bookNowFirst; board.ts lookPick, lookBeforeRound): the order to book between
  // rounds, said as a margin over the owner's floor (the look's threshold is the truck's eased floor times one plus the
  // order's margin). `every`, bookNow.autoEveryHours; `rounds`, the round hours (time.boardRoundHours).
  bookFirstLabel: "Book at Book now when it pays your floor plus",
  // Page batch P23, item 5: `idleH`, as guideBookFirst's.
  // Page batch P24, item 2: `after`, as guideBookFirst's, in fewer words.
  bookFirstOn: (every: number, rounds: string, idleH: number, after = false) =>
    after
      ? `Every ${every} h, before each round's bids, and once its new loads post, your dispatcher books the best load in reach whose Book now is at least its floor plus this margin. With no load, the floor eases all the way by ${idleH} h. It never bids under Book now.`
      : `Every ${every} h, and at ${rounds} before the bids, your dispatcher books the best load in reach whose Book now is at least its floor at the time plus this margin. With no load, the floor eases all the way by ${idleH} h. It never bids under Book now.`,
  bookFirstOff: (rounds: string) => `When this is off, your dispatcher only bids, at ${rounds}, and never under a load's Book now. At Book now, a load goes to whoever books it first.`,
  // The switch-on sheet (ui/LimitsUI.tsx SheetBody), under the floor's choice: the first rules carry the order (limitsui.ts
  // switchOnOrders): `plus`, its margin over the floor when the owner had set one, else null.
  // Page batch P23, item 5: `idleH`, as guideBookFirst's.
  // Page batch P24, item 2: `after`, as guideBookFirst's, in fewer words.
  limitsBookFirst: (every: number, plus: string | null, idleH: number, after = false) =>
    after
      ? `Every ${every} h, at each round before its bids, and once its new loads post, it also books any load whose Book now pays this floor${plus ? ` plus ${plus}` : ""}. The floor eases while a truck has no load, all the way by ${idleH} h. It never bids under a load's Book now.`
      : `Every ${every} h, and at each round before its bids, it also books any load whose Book now pays this floor${plus ? ` plus ${plus}` : ""}. The floor eases the longer the truck goes without a load, all the way by ${idleH} h. It never bids under a load's Book now.`,
  // Page batch P20, item 7: the night-stop tick's hint while it is off (ui/panels/Dispatcher.tsx), with the ticket and the
  // patrol's odds from the config (businesses.parking.shoulderFineFd, patrolOdds; sites.ts).
  nightStopOffHint: (fd: string, odds: string) => `When this is off, a truck with no legal stop in reach sleeps on the shoulder: a ${fd} FD ticket if a patrol comes by, ${odds}.`,
  // Its confirm row: what the tick does, with the mid-leg town's miles where that rule is on.
  shoulderAsk: (midLeg: boolean, maxMi: number | null) =>
    midLeg
      ? `Have every truck stop in a town at night? If its hours run out partway, it pulls off to a town ${maxMi !== null ? `within ${maxMi} miles` : "nearby"}, and the miles there and back count as driven. If there isn't one, it sleeps on the shoulder.`
      : "Have every truck stop in a town at night? A truck stops in a town if its next leg would start after its hours run out. A long leg can still end on the shoulder.",
  shoulderTick: "Turn it on",
  shoulderLeaveOff: "Leave it off",
  shoulderAhead: (fd: string) => `There's no legal stop in reach tonight, so it sleeps on the shoulder. That's a ${fd} FD ticket if a patrol comes by.`,
  // Page batch P11, item 4 (Rolling.tsx, after shoulderAhead): with the night-stop choice offered and not chosen, and the page's
  // reading (rolling.ts nightStop) giving a town with it chosen, where to choose it, by the switch's own name. The switch sits
  // on the dispatcher's card, under its More rules fold (ui/panels/Dispatcher.tsx), not inside it.
  // Page batch P15, item 8(b): where the switch is, checked against the form: on the Truck tab's "Your dispatcher" card, just
  // under the More rules fold (outside it, so nothing needs opening). `card` and `fold`, the card's title and the fold's own
  // words (copy.ts DISPATCHER.title, moreRules).
  shoulderPointer: (name: string, card = "Your dispatcher", fold = "More rules") => `To stop in a town when one is in reach, turn on ${name} on ${card}'s card, on the Truck tab, just under ${fold}.`,
  // The load page's dock lines when the dock is shut (the diaries: "Pick up · now" against a dock opening in 53 h).
  pickupWhenOpens: (when: string) => `${when}, when the dock opens`,
  deliverByOpens: (when: string) => `${when}, when the receiver opens`,

  // The load page, under Bid: the engine's bid reach is market to market (actions.ts place_bid, hubMiles); Book now's is
  // the truck's own town to the pickup, so a load can be out of a bid's reach and still in Book now's.
  bidReach: (mi: number) => `You can only bid by hand on loads within ${mi} miles, market to market, and this one is farther. You can still take it at Book now.`,

  // --- Client pass 2 (engineering's placeholders, 2026-11-09, for the writer) ---
  // What now?'s gap reason (ui/WhatNow.tsx, rule 5): the one first-truck figure, which no longer holds back weeks of
  // costs (NOW.gapReason in copy.ts said so; it no longer reads).
  // What now?'s rule 3 for an owner-operator on a lease (ui/WhatNow.tsx idleReason): NOW.idleReasonHeld(Plus) with the
  // owner's draw, which the cash includes (board.ts chipPair: cash = profit − held + draw). `out` when cash is negative.
  idleReasonHeldDraw: (profit: string, cash: string, out: boolean, draw: string, held: string) => `${profit} over break-even, plus your ${draw} draw as the driver. That's ${cash} ${out ? "out of" : "to"} cash now and ${held} toward your truck.`,
  // Home time, said where it was hard-coded (Fleet.tsx's crew-going-home line and the tired card, the home-time toast
  // there and in logic.tsx sendHomePriced): only after "Home time" was chosen, so "for days off" is true.
  homeTimeHeading: "Heading home for days off.",
  homeTimeToast: "Heading home for days off",
  // logic.tsx idleWhy's last two lines, moved here from the code (QA: "1 dry van load in range pay enough"). `n` loads of
  // the trailer within the dispatcher's reach; `pct` the floor over break-even.
  idleUnderFloor: (n: number, trailer: string, pct: number) => {
    const floor = pct > 0 ? `your floor, break-even + ${pct}%,` : "your break-even,";
    return n === 1 ? `There's 1 ${trailer} load in range, and it doesn't cover ${floor} even at its ceiling.` : `There are ${n} ${trailer} loads in range. None this truck can take covers ${floor} even at its ceiling.`;
  },
  idleBidsLosing: (n: number, trailer: string) =>
    n === 1
      ? `1 ${trailer} load in range pays enough, but the dispatcher's bid on it hasn't won: another carrier bid lower, was closer or has a better record.`
      : `${n} ${trailer} loads in range pay enough, but the dispatcher's bids haven't won: other carriers bid lower, were closer or have a better record.`,
  // Pass 2b, the bid (the director, 2026-11-09). Under a bid above Book now on the load sheet (Board.tsx LoadSheet):
  // `fd` the bid's gross less Book now's, `hh` the round it clears at, `rate` Book now's per mile. Keep "A gamble" and the
  // order: what it pays, then what beats it. No odds: the engine computes none from real clears.
  bidGamble: (fd: string, hh: string, rate: string) => `A gamble: this pays ${fd} FD more than Book now, before shares and fees, if it wins at ${hh}. Until then, anyone can book the load at ${rate}/mi, and at ${hh} a lower bid, a closer truck or a better record can beat yours.`,
  // Julia's line when nothing above Book now is worth betting on (the usual-clears figure at or under Book now, or under
  // break-even): no suggested bid, an empty field. Also the laptop table's "Profit at your bid" then.
  bidBookBetter: "I wouldn't bid on this one: loads like it usually clear at or under Book now, or under your break-even.",
  // The laptop table's Bid pressed with the field empty.
  bidEmpty: "Type a rate to bid, or book it now.",
  // Client batch 8b item 10 (the exploit hunter: the bid field took −5 and "abc" in silence): under the bid field (the
  // sheet) or as the table's toast, when what's typed isn't a rate a mile; nothing is placed.
  bidNotARate: "That isn't a rate. Type how many FD a mile you'd haul it for, like 2.45.",
  gapReason: (gap: string) => `You're ${gap} FD short of the cash you need to sign for your next truck, counting what's already held toward it.`,

  // --- Client batch 4 (engineering's placeholders, 2026-11-09, for the writer) ---
  // What now? rule 3 when the load sheet has no suggested bid (board.ts suggestBid null): the sheet's own call.
  idleBookAction: (origin: string, dest: string) => `Book ${origin} to ${dest}.`,
  // What now? rule 5 after the first truck (NOW.gapAction says "your own truck").
  gapActionNext: "Keep hauling toward your next truck.",
  // The figure's one name before the first truck: the label of its explanation and of Julia's figure (GUIDE_LABEL.gap
  // and the explanation's total, "Gap to the next truck", stay for a company that owns one).
  firstTruckName: "To your first truck",
  // gapNotes' change note, with its reference point: since the player last opened the figure's explanation.
  gapWhyCheapestSince: "The cheapest truck isn't the same one as when you last opened this figure. Listings come and go, and the used lot sells out and restocks.",
  // The Dealer's card names the truck the first-truck figure prices (figures.ts gapToTruck's pick). `kmi` "480k".
  // Client batch 5 (QA: "the cheapest" was untrue when the hold covered several trucks): the pick is the truck that takes
  // the least cash today, and among several the hold already covers (0 FD each), the cheapest. The words follow the rule;
  // `arrives` is the used lot's (or a dealer's) delivery date, when it has one.
  truckNew: (tier: string, trailer: string) => `a new ${tier} with a ${trailer}`,
  truckUsed: (tier: string, trailer: string, kmi: string, cond: string, at: string | null) => `a used ${tier} with a ${trailer}, ${kmi} miles, ${cond} condition${at ? `, in ${at}` : ""}`,
  // Client batch 6 (QA: "in Colorado Springs" on the card was "at Denver" in the list). Where a truck stands, the same
  // words on the Dealer's card (truckUsed's `at`), its used list and the Showroom's lease rows (figures.ts truckPlace):
  // the town, and its market where the town isn't the hub itself.
  townInMarket: (town: string, market: string) => `${town} (${market} market)`,
  // The used list's and the lease rows' place, after the condition: "… · 34% condition · in Colorado Springs (Denver market)".
  truckIn: (place: string) => `in ${place}`,
  // What now? rule 2 after a lost bid, when the better load's sheet suggests no bid (NOW.lostAction says "Bid on … instead").
  lostBookAction: (origin: string, dest: string) => `Book ${origin} to ${dest} instead.`,
  // Client batch 6 (QA): its reason quotes the booking it recommends, Book now's rate and profit (the sheet's "Profit at
  // book-now"); copy.ts NOW.lostReason's clears-near figures stay with "Bid on … instead.".
  lostBookReason: (rate: string, fd: string) => `You lost the last one. You can book this load now at ${rate}/mi, and it pays ${fd} FD over break-even.`,
  // The guide's Book-now prices page (guide/market.ts) where board.refuseOverCeiling is on: no bid over the ceiling wins.
  // `board` is the link to the load board page. And its dispatcher paragraph, eased as the dispatcher's floor line says it.
  // Page batch P84, item A9: `range`, the rates a hand bid may name (guide/market.ts bidRange).
  guideBookNowIntro: (board: string, range: string) => `Every load shows a <b>book-now</b> price: what the poster is offering right now. Take it and the load is yours right away, with no round to wait for. Or bid your own rate, ${range}, and wait for the round. The poster takes the best bid at or under its ceiling, weighing price, on-time record and empty miles, and refuses any bid over the ceiling (${board}). Anyone who'd take the posted price just books it.`,
  guideBookNowEases: (idleH: number, awayFrom: number, awayTo: number, below: number, everyH: number) => `The standing order "Book loads between rounds" takes a load whenever its book-now clears your break-even plus a margin. The margin shrinks as the truck needs to move, down to nothing by the time the truck has been idle for ${idleH} hours, or as its driver goes from ${awayFrom} to ${awayTo} days away from home. At home, it only shrinks halfway. It never books under break-even, or under your dispatcher's floor as that eases. Dispatchers check every ${everyH} hours.`,
  // Client batch 6b: `hauls` (the director) names the company's freight when the priced truck's trailer isn't it: "…a
  // reefer, 480k miles, 48% condition; your company hauls dry van." Null when it matches.
  pricesLeastCash: (truck: string, arrives: string | null, hauls: string | null = null) => `That's for the truck that takes the least cash today: ${truck}${arrives ? `, ready ${arrives}` : ""}.${hauls ? ` Your company hauls ${hauls}.` : ""}`,
  pricesCovered: (truck: string, arrives: string | null, hauls: string | null = null) => `That's for the cheapest truck that the money held toward your truck already covers: ${truck}${arrives ? `, ready ${arrives}` : ""}.${hauls ? ` Your company hauls ${hauls}.` : ""}`,
  // Julia's catch on a used truck under 60% condition (figures.ts WORN_BELOW): its repairs by the engine's own wear figures
  // (wear.ts: breakdowns at the average repair bill, and maintenance per mile, worn as it is). Per `per` miles, not a month:
  // the engine keeps no month's miles (the economy's figure, if wanted).
  // Client batch 6 (QA: it restated the miles and condition the Dealer's card had just given). Client batch 7 (QA: on
  // Julia's page it follows "You can buy today", with no truck named): it stands alone, naming the truck and its
  // condition only; `kmi` is kept for the signature and unused.
  wornCatch: (kmi: string, cond: string, fd: string, per: string) => `The truck I've priced as your first is worn, at ${cond} condition. Expect about ${fd} FD in breakdowns and upkeep every ${per} miles, and more as it wears. I'd wait for one in better shape.`,
  // Home time queued (Fleet.tsx): the engine sends a home-due truck home on a load headed that way, or empty once it's
  // within `mi` of home or has sat `days` days idle (board.ts maybeReposition, fatigue.homeward). "Heading home" only when
  // it is (homeTimeHeading: running empty toward home).
  homeTimeQueued: (mi: string, days: number) => `Heads home for days off after this run, ${homeQueuedRule(mi, days)}.`,
  // Page batch P11, item 3 (Fleet.tsx homeTimeLine, the truck card and the tired-driver card, a truck on a job with its
  // driver sent home for days off): the line names the job the trip home follows (`lane`, "Los Angeles → Cheyenne": the load
  // booked ahead when there is one, else the job in hand; null for an empty run with no load), and says the engine's rule
  // that a load booked ahead goes first (trips.ts setIdle).
  homeTimeQueuedJob: (lane: string | null, mi: string, days: number) => `Heads home for days off after ${lane ?? "this run"}, ${homeQueuedRule(mi, days)}. A load that's already booked goes first.`,
  homeTimeWaiting: (days: number) => `Waiting for a load toward home, for days off. After ${days} idle ${days === 1 ? "day" : "days"} without one, it runs home empty.`,
  homeTimeNextRound: "Heads home for days off at the next round.",
  // Page batch P17, item 5 (ui/panels/Fleet.tsx OrderedLine, the truck card under its lease line, from the confirm until the
  // driver is home): days off ordered (labor.ts send_home on a truck at work: Staff.wantsHome) and how the truck gets home,
  // board.ts maybeReposition's rule (`mi`, fatigue.homeward.deadheadWithinMi; `wait`, its idle rounds in days); `heading`,
  // already running empty for home; `days`, the company's days off (its home rule's restDays).
  daysOffOrdered: (home: string, mi: string, wait: number, days: number, heading: boolean) =>
    heading
      ? `Days off ordered: it's running home to ${home} empty now, then takes ${days} ${days === 1 ? "day" : "days"} off.`
      : `Days off ordered: it heads home to ${home} on a load going that way, or empty once it's within ${mi} mi or has waited ${wait} ${wait === 1 ? "day" : "days"}. Then it takes ${days} ${days === 1 ? "day" : "days"} off.`,
  // The same for "Run home after this load, then keep working" (Truck.homeAfter "work", trips.ts setIdle): its own words.
  runHomeOrdered: (home: string) => `Run home ordered: it runs empty to ${home} after this load, then goes back to work with no days off.`,
  // Client batch 8b item 49 (the stubborn specialist: the card said its rule in two wordings): the toast says the card's.
  homeTimeQueuedToast: (mi: string, days: number) => `Heads home for days off after this run, ${homeQueuedRule(mi, days)}`,
  // Rolling.tsx under businesses.parking.stopInTown, "town" chosen: tonight's stop in the town it stands in.
  tonightTown: (place: string) => `Tonight, as you chose, it stays in town at ${place}, with no ticket`,
  // The laptop table and the guide where board.refuseOverCeiling is on (live): a bid over the ceiling is refused.
  tableHowRefused: "Book now and the load is yours right away. Or bid and wait for the round. The poster takes the best bid at or under its ceiling, weighing price, on-time record and empty miles. A bid over the ceiling is refused. Each truck gets one bid per round, and yours replaces your dispatcher's.",
  ceilingRefused: "A bid over the ceiling is refused.",
  guideCeilingRefused: "A bid over the ceiling is refused, because the poster never pays more than that.",
  // The dispatcher's floor (Dispatcher.tsx, the guide): it relaxes as the truck needs to move (standingOrders.ts floorRate,
  // desperation): to break-even after `idleH` hours idle (halfway at home), or from `awayFrom` to `awayTo` days from home;
  // and for a load into a busier market down to `below`% under break-even.
  // Page batch P10, item 5: the field leads with the rule's name, as the switch-on sheet's heading (limitsMarginAsk) does.
  floorLabel: "Floor: ask at least break-even plus",
  // Page batch P4, L5: the dispatcher form's empty miles to a pickup, in place of copy.ts DISPATCHER.emptyUpTo
  // ("Send the truck empty up to"), which read as an empty-run order.
  emptyUpToPickup: "Empty miles to a pickup, up to",
  floorRelaxes: (idleH: number, awayFrom: number, awayTo: number, below: number) => `It eases as the truck needs to move: down to break-even by the time the truck has been idle for ${idleH} hours, or as its driver goes from ${awayFrom} to ${awayTo} days away from home. At home, it only eases halfway. For a load into a market with more freight per truck, the eased floor can go as far as ${below}% under break-even.`,
  floorGuide: "The least your dispatcher will take for a load. It eases when a truck sits idle or its driver has been away from home a long time",
  // The month report's claims row and its news lines, now with the delivery windows' claims (books.ts).
  claimsRow: "Claims: cargo, late, no-show, released and unfilled loads",
  // Client batch 6. The title (test build), above Continue and New test world, standing until a new world starts: why
  // the saved world was set aside. Stale: a version bump changed the rules (RULESET), so its log can't be replayed.
  titleStale: "The rules have changed since you last played, so your saved test world can't be continued. Start a new one.",
  // Unreadable: the saved log failed its check or its replay.
  titleUnreadable: "Your saved test world couldn't be opened. Start a new one.",
  // Client batch 6 (QA: "Freight is booming across the country" over hub rows that say "A little thin in January").
  // The country's reading, from freight.ts marketMood: the last week's cleared rate across the country against the four
  // weeks before (booming from +rates.news.boomAt, slumping from slumpAt). It reads rates, not how much freight there
  // is, so it says rates and says it's the country's. Once under the hub list (ChooseHub), and on its own line under a
  // hub's own season line on its page. copy.ts MARKET.card is no longer read; MARKET.feed (the news line on the day the
  // mood crosses) says rates too (the writer's pass).
  countryRatesUp: (pct: string) => `Across the country, rates over the last week are up ${pct} from the four weeks before.`,
  countryRatesDown: (pct: string) => `Across the country, rates over the last week are down ${pct} from the four weeks before.`,
  // Client batch 6 (QA: "most need a second truck… Your gap to the next truck is 0 FD" to a company that owns none, beside
  // the card's "You can buy today"). Julia's day-28 line, before any truck is owned (ui/Milestones.tsx); copy.ts
  // MILESTONE.day28.at and .reason stay for a company that owns one.
  day28AtFirst: "Businesses are open. Nobody needs a warehouse in week four, and you need a truck of your own first.",
  // `figure` is firstTruckLine's: "To your first truck: N FD" or "You can buy today"; null with no truck for sale anywhere.
  day28ReasonFirst: (figure: string | null) => (figure ? `A business takes years to pay off. ${figure}.` : "A business takes years to pay off."),
  // Client batch 7 (QA: "You can buy today" and "NPC-leased truck is on a trip" while the leased truck was on a run). A
  // listing changes hands only while the lessor's truck is idle (market.ts listingBlock). The first-truck figure when the
  // priced truck is a listing and the leased truck is on a run (figures.ts firstTruckLine):
  // Client batch 7b: `to` is null when the leased truck isn't idle but isn't on a run either (in the shop, parked).
  firstTruckWhenIdle: (truck: number, to: string | null) => (to !== null ? `You can buy once truck ${truck} is idle; it's on a run to ${to} now` : `You can buy once truck ${truck} is idle`),
  // A used listing's row on the Dealer, under its button, in place of the engine's "NPC-leased truck is on a trip".
  listingWhenIdle: (truck: number, to: string | null) => (to !== null ? `A truck can only change hands while your leased one is idle, and truck ${truck} is on a run to ${to} now.` : `A truck can only change hands while your leased one is idle, and truck ${truck} isn't idle now.`),
  // That row's button while it waits (otherwise "Buy today").
  buyWhenIdleLabel: "Buy",
  // soonerTruck's `date` for a listing while the leased truck runs.
  whenIdle: (truck: number) => PENDING_WHEN_IDLE(truck),
  // Client batch 7b: a used listing's "when" line while the leased truck isn't idle, in place of "Ready today" (Dealer.tsx).
  readyWhenIdle: (truck: number) => `Ready ${PENDING_WHEN_IDLE(truck)}`,
  // The Showroom's inline strings, moved here for the writer (the one word "ready"): the used lot's lead line, its end…
  // The writer (7b): live, a lot rig that adds to a fleet is ready in the lot's own days (usedMarket.npcLot.deliveryDays,
  // 7) and one that replaces the lease waits the NPC dealer's queue (lotDeliveryDays), so "when a new one would be" held
  // for one buyer only. Each row says its own date.
  lotReadyNote: "each row says when it's ready",
  // …and the new rig's order toasts, for FD and for dollars.
  orderedReady: (days: string) => `Ordered. Ready in ${days}`,
  orderedReadyUsd: (days: string) => `Ordered for dollars. Ready in ${days}`,
  // The used lot's rows (Showroom): the button, and the confirm sheet's verb and line (QA: "Buy Workhorse + Dry van?").
  lotButton: (replacing: boolean) => `Order this rig${replacing ? " (replaces your lease)" : ""}`,
  orderVerb: "Order",
  // QA's 0.24.1 replay, fail 2: with assets.swapAtNextIdle on, the hand-over is at the leased truck's next idle moment
  // (the writer's 7b item 6 tail, "handed over when leased truck {n} next stands idle").
  lotOrderNote: (date: string, replacing: boolean, swap = false, n: number | null = null) =>
    `It's an order: ready ${date}${replacing ? (swap ? `, and you get it the next time ${n !== null ? `leased truck ${n}` : "your leased truck"} is idle. Your lease ends then.` : ", and you get it the first time after that when your leased truck is idle at the end of a day. Your lease ends then.") : "."}`,
  // The yard line on the Truck tab (QA: "1 trailers of your own").
  trailersOwn: (n: number) => `${n} ${n === 1 ? "trailer" : "trailers"} of your own`,
  // The walkthrough's "Getting paid" step (QA: "Delivered, and paid today." stood for weeks until the second delivery).
  walkPaidBrief: (share: string) => `Each load pays on delivery. Money shows the lessor's share and the ${share} held toward your own truck.`,
  // Page batch P12, item 9: "The reload" from where the truck is (walkthrough.ts reloadWhere): its town and miles from home
  // (`mi`, region.ts homeMiles), or at home (`mi` null, `town` the home town). The brief, and the first line of her paragraph.
  walkReloadBrief: (town: string, mi: string | null) =>
    mi === null ? `Your trailer is empty at home in ${town}. Start with the nearest load: empty miles pay nothing and burn fuel.` : `Your trailer is empty in ${town}, ${mi} mi from home. Start with the nearest load: driving home empty turns a good load into a bad week.`,
  walkReloadOpen: (town: string, mi: string | null) => (mi === null ? `Your truck is empty at home in ${town}, with a driver asking what's next.` : `Your truck is empty in ${town}, ${mi} mi from home, with a driver asking what's next.`),
  // Client batch 7 (QA: "Your own truck" was logged when the truck was ordered, three months before it ran). The milestone
  // log's entry for the order (milestones.ts "truckOrdered"), on its day; "Your own truck" now dates the hand-over.
  msOrderedName: "Truck ordered",
  // Its line while the truck waits at the dealer (Julia's caption on the order day, and the log), and once it's run.
  msOrderedAt: (date: string, n = 1, past = false, swap = false) =>
    past ? `Your first truck has been ready since ${date}. You get it ${(swap ? `the next time leased truck ${n} is idle` : `the first time leased truck ${n} is idle at the end of a day`)}. Until then, the leased one keeps running.` : `Your first truck is ordered and will be ready ${date}. Until you get it, the leased one keeps running.`,
  msOrderedDone: (swap = false) => (swap ? "You ordered your first truck on this day. You got it later, as soon as the leased one was idle." : "You ordered your first truck on this day. You got it later, at the end of a day when the leased one was idle."),
  msOrderedReason: "An order isn't a truck yet. Until it's handed over, the lessor still takes its share of every load.",
  // The red team's persistence fixes (studio/reviews/redteam-persistence.md). The test page with this browser's world open
  // in another tab (§4, a Web Lock): this tab shows it but never saves it and takes no orders.
  testWatching: "Your world is open in another tab, so this one can only watch.",
  // Client batch 8a item 22 (the borrower paid 505 FD a week for twelve weeks on a truck still on the lot): the loan
  // sheet's row under the weekly payment, saying when the first one falls and, for a truck that comes later, that the
  // payments run from the order while it waits (engine: the weekly step charges every open purchase loan).
  loanFirstLabel: "First payment",
  loanFirstValue: (date: string, waits: boolean) => (waits ? `${date}, and every week after, even while the truck waits at the dealer` : date),
  // Client batch 8a item 46 (the stubborn specialist: Book now was live on a truck with no driver and refused after the
  // tap): under the board's head when the chosen truck has no driver, and as the reason under a shut Book now.
  boardNeedsDriver: (n: number) => `Truck ${n} has no driver: hire one on Staff before it can book a load.`,
  bookNeedsDriver: "This truck has no driver, so it can't book. Hire one on Staff.",
  // Client batch 8a item 30 (the middleman: the funding field took -50000 as 0 and then no typing at all): under the
  // brokerage's funding field (step 2) when the typed amount isn't one the carrier can move; the field keeps what was typed.
  fundRange: (min: string, max: string) => `Fund it with ${min} to ${max} FD. That's at least the bond and the license, and at most what your carrier can spare after the fee.`,
  fundNotANumber: "Type an amount in FD, digits only.",
  // Client batch 8a item 61 (the director's G; items 44 and 53): the bid's floor is break-even itself, and a bid under it
  // is allowed with the loss said, under the bid field (and in the laptop table's toast); a lane whose loads clear under
  // the player's break-even says so in the sheet in place of the gamble line.
  bidUnderBreakEven: (fd: string) => `Under break-even: you'd lose ${fd} FD.`,
  // Page batch P5, B2: shown only where Book now loses too (Board.tsx bookUp false), so it says so; it opens as the line
  // below does, and the two differ only on Book now.
  laneUnderBreakEven: (clears: string, be: string) => `Bids here clear near ${clears}, under your break-even of ${be}, and Book now loses too, so this load will likely lose money either way.`,
  // Page batch P5, B2: the same, on a load whose Book now pays 0 or more: the line is about bids, and Book now's figure ends it.
  laneUnderBreakEvenBook: (clears: string, be: string, rate: string, profit: string) => `Bids here clear near ${clears}, under your break-even of ${be}, so a winning bid would likely lose money. Book now at ${rate} pays ${profit}.`,
  // Page batch P8, item 3: the load sheet's line under the bid box (Board.tsx laneLine, sitsui.ts laneRedLine) where Book
  // now is red too but by less than the owner's pay as the driver (the sheet's "Your pay as the driver" row): `loss`, the
  // Profit at book-now row's figure without its sign; `pay`, the Your pay row's; `ahead`, the pay less the loss.
  laneUnderBreakEvenPay: (clears: string, be: string, loss: string, pay: string, ahead: string) =>
    `Bids here clear near ${clears}, under your break-even of ${be}, and Book now is red too. At Book now it is red by ${loss}, less than your pay of ${pay}, so it still leaves you about ${ahead} ahead.`,
  // Page batch P12, item 3: in place of laneUnderBreakEvenPay, the bids part alone: the sheet's red line under Profit at
  // book-now (P13, item 1: bookRedCash) says what the load does, in profit and in cash, so this line doesn't say it again.
  // laneUnderBreakEvenPay and bookRed below are no longer shown anywhere.
  laneUnderBreakEvenRed: (clears: string, be: string) => `Bids here clear near ${clears}, under your break-even of ${be}, and Book now is in the red too.`,
  // Page batch P12, items 1 and 3: Book now red, in one sentence wherever it is said: the load sheet's line under its Profit
  // at book-now row, and every Book now confirm row (the sheet's, the Next load card's, the idle card's; sitsui.ts bookRedLine).
  // `loss`: the profit's size; `pay`: your pay as the driver (the sheet's Your pay row), null for a hired driver; `diff`: the
  // pay less the loss, in whole FD.
  bookRed: (loss: string, pay: string | null, diff: number): string =>
    pay === null
      ? `Red by ${loss} at Book now: taking it costs you about ${loss}.`
      : diff > 0
        ? `Red by ${loss} at Book now. With your pay of ${pay} you end about ${diff.toLocaleString("en-US")} ahead.`
        : diff < 0
          ? `Red by ${loss} at Book now, more than your pay of ${pay}: you end about ${(-diff).toLocaleString("en-US")} behind.`
          : `Red by ${loss} at Book now, as much as your pay of ${pay}: you end about even.`,
  // Page batch P13, item 1, in place of bookRed wherever it showed (the load sheet's line under its Profit at book-now row,
  // and every Book now confirm row: the sheet's, the table's, the Next load card's, the idle card's; sitsui.ts bookRedLine):
  // a red load told in the pay card's two figures, profit and cash, and no third. `loss`: the profit's size; `pay`: your
  // pay as the driver (the sheet's Your pay row), null for a hired driver or an owner with no pay on the load; `cash`: the
  // sheet's own "Cash from this load" figure (sitsui.ts sheetCashOf), signed ("+120", "0", "−1"), null where the page
  // cannot work it out (the sentence then ends after its first part).
  bookRedCash: (loss: string, pay: string | null, cash: string | null): string =>
    `${pay === null ? `Book now puts you ${loss} in the red: the load pays less than it costs to run.` : `Book now puts you ${loss} in the red, counting your pay of ${pay} as a cost.`}${cash === null ? "" : ` Cash from this load: about ${cash}.`}`,
  // Page batch P9, item 7: the same line where Book now's profit rounds to 0 FD, either side of zero (sitsui.ts redLaneLine,
  // Board.tsx laneLine): neither red line, and no red or green in words. `rate`, Book now a mile; `pay`, the sheet shows your
  // pay as the driver (the profit counts it as a cost). Two lines at 375 px.
  laneUnderBreakEvenZero: (clears: string, be: string, rate: string, pay: boolean) =>
    `Bids here clear near ${clears}, under your break-even of ${be}. Book now at ${rate} just about covers its costs${pay ? " and your pay" : ""}, for a profit of 0.`,
  // Client batch 8b items 26 and 64 (the director's J): the dollar price under the FD button, plain text on a first-truck
  // screen (a company that owns no truck yet), a button elsewhere; "to the launch pool" goes.
  orUsd: (usd: string) => `Or ${usd}`,
  // Client batch 8b item 18 (the director's listing-worth ruling §1–2): the truck card names its figure for what it is
  // (book value: what the lender and the lot price it at) and beside it what such trucks really sell for, by how sure
  // that is: inside the starters' band, near book within two weeks; above it, few buyers and a range. The sell sheet, in
  // her order: the price's path, the cost of waiting, the end, and the buyer line above the band. Item 8: the sheet says
  // before listing that the sale repays the truck's loan first, with a purchase loan's stake back.
  ownedBook: (fd: string) => `owned · book value ${fd} FD`,
  bookValueLabel: "Book value",
  sellsUsually: (fd: string) => `Usually sells for about ${fd} FD within two weeks.`,
  sellsFew: (lo: string, hi: string) => `There aren't many buyers at this price. Fleets pay about ${lo}–${hi} FD for trucks like this when one is buying. It can take weeks, or it might not sell.`,
  sellPath: (pct: string, floorPct: string, floor: string, weeks: number) => `The price drops ${pct} a week, to ${floorPct} of today's book value (${floor} FD) in week ${weeks}.`,
  sellWaiting: (fd: string) => `While it waits, a listed truck costs you the idle fee, ${fd} FD a day.`,
  sellEnd: (floor: string) => `If it gets down to ${floor} FD and no one has bought it, it comes off sale and gets parked.`,
  sellFewBuyers: "Few carriers have the cash for a truck this expensive.",
  sellLoan: (owed: string, stake: boolean) => `The sale pays off the truck's loan first (${owed} FD owed)${stake ? ", and the loan's stake comes back to you" : ""}.`,
  // Client batch 8b item 32 (the middleman: "Shipper 1,964 · carrier 1,964 · fee 59 · yours -59"): under a moving load's
  // money line when the carrier's pay and the board's fee come to what the shipper pays, or more. A person's brokerage's
  // pay stays as posted, or goes up by the same part as the shipper's (windows.ts urgencyStep, walkTender), so it's the margin the load was posted or tendered at that left nothing:
  // one no wider than the fee (board.posterFeePct). Your terms, on the Carriers screen, set the margin.
  marginGone: "The carrier's pay and the board's fee use up all the shipper pays, so you keep nothing. You can set a wider margin under Carriers.",
  // Client batch 8b item 25 (the borrower: a driver hired seconds ago read "14 d out · fatigue 57%"): on the hire list, a
  // candidate's days out and fatigue from their last job, carried into the next (the pool doesn't rest them).
  candidateTired: (days: number, fatigue: string) => `${days} d out · fatigue ${fatigue}`,
  // Client batch 8b item 36 (the middleman: a brokerage's cash it now ran about 10%, where he expected the brokers' rate):
  // under a brokerage's invoice rows when it holds no factoring contract. Cash now for any company is the spot rate plus
  // aging; the brokers' decided rate is the contract's, flat (token.payment.factoring.contract.brokerRate).
  brokerSpotRate: (spot: string, perDay: string, cap: string, contract: string) => `Cash now costs ${spot} of an invoice, plus ${perDay} for each day old it is, up to ${cap} more. With a factoring contract, a brokerage pays a flat ${contract} of each invoice.`,
  // Client batch 8b item 41 (the absentee: contracts on for six months, none came): under "No contracts held", where the
  // carrier stands for an offer at its home market for its trailer, as the engine picks (contracts.ts weeklyContracts):
  // about `expected` offers a week go to the `fit` local carriers with room, the best standing first (reputation × tender
  // record, a carrier without a contract ranked up).
  contractStanding: (hub: string, expected: string, fit: number, rank: number) => `In ${hub}, about ${expected} offers a week go to ${fit} local ${fit === 1 ? "carrier" : "carriers"} with room, best record first. You rank ${rank} of ${fit}.`,
  contractNotLocal: "You won't get offers while local shippers are passing you over for the tenders you turned down.",
  // Client batch 8b item 27 (the borrower: the owner's card went once drivers were hired, and a hired driver sat on the
  // payroll with no truck): on Staff's "You" card, what the game does with the owner's seat today (labor.ts: an owner
  // without a truck takes a hired driver's at the next hub, and that driver waits for the next empty seat); and on a
  // driver's card, plainly, a wage paid with no truck.
  ownerSeat: "Hiring a driver doesn't take your seat. If you lose your truck, you take over a hired driver's at the next hub, and that driver waits for the next empty seat.",
  ownerOffRoad: "You're off the road: none of your trucks has a free seat at a hub yet.",
  // Page batch P85a, item 6: a driver is paid by the mile driven (trips.ts: the trip's wages), so one with no truck draws
  // no pay. Off the truck away from home (labor.truckLessHomeByHub: past the home radius of where they stepped off), each
  // day costs a layover's per diem (labor.ts dailyLabor), or the bus fare home that the per diem prices (busRide); `perDiem`
  // is labor.driver.perDiemFd then, and null at home, where a driver with no truck costs nothing.
  paidNoTruck: (perDiem: string | null) =>
    perDiem === null
      ? "Drivers are paid by the mile, so with no truck there's no pay. They wait at home, at no cost to you, until a seat opens up."
      : `No truck means no mileage pay, but they're away from home. You pay about ${perDiem} FD a day in per diem until they're home or in a seat.`,
  // Client batch 8b items 31 and 62 (the director's K; the middleman's 90% margin): under the margin field (step 3 and
  // the standing order), before it's saved, the margin in figures and against the market, from the world's own loads at
  // the brokerage's hub. `marginUnder` when the pay it posts at sits under what loads like them clear at there.
  marginFacts: (margin: string, carrier: string, perLoad: string, lo: string, hi: string, feeLo: string, feeHi: string, moves = false) =>
    `At ${margin}, carriers see ${carrier} of the shipper's rate, about ${perLoad} FD a load. Brokers here take ${lo}–${hi}. Loads that no carrier takes fall off the board, and each one costs you a fall-off fee (${feeLo}–${feeHi} FD on ${moves ? "recent loads, as things stand today" : "recent loads"}).`,
  marginUnder: (post: string, clears: string) => `At this margin, your loads post near ${post}/mi. Loads like them clear at ${clears}/mi here, so few carriers will take yours.`,
  // Client batch 8b item 33 (the middleman: "See what brokers earned last month" listed every broker as "#1" with no
  // figure): on each row when the list is sorted by the month, what the company kept in its last closed month; and over
  // the list before any month has closed.
  monthKept: (fd: string) => `kept ${fd} FD last month`,
  noMonthYet: "No month has closed yet. The monthly ranking starts when the first one does.",
  // Client batch 8b item 37 (the middleman: "{carrier} has no free truck in reach of the pickup" under every card): once,
  // over the brokerage's loads on the board, when the carrier has no idle truck with a driver at all.
  carrierNoFreeTruck: (carrier: string) => `${carrier} has no free truck right now, so it can't take these yet.`,
  // Client batch 8b item 40 (the absentee: the hold sat at 15,925 FD for months and nothing said it was full): on Money's
  // held row once the deposit is whole (trips.ts holds back only until depositDueFd), what's held and what happens to it.
  heldFull: (fd: string) => `Full: the lease holds no more than ${fd} FD, so nothing more is held back from your loads. The ${fd} FD counts toward your own truck when you buy one.`,
  // Client batch 8b item 60 (the director's E): "while you were away", after a game day or more, in her order: the time
  // away; what went wrong (claims, late deliveries, empty miles, breakdowns, trucks the lender took, a missed payment,
  // fines); the money (delivered, paid, kept, cash then and now); on time; one next step (What now?, as before). Julia's
  // line is drawn from the interval's worst item, else its best, never the same line twice running (awayLines).
  awayFor: (days: number, hours: number) => `You were away ${days > 0 ? `${days} ${days === 1 ? "day" : "days"}` : ""}${days > 0 && hours > 0 ? " and " : ""}${hours > 0 || days === 0 ? `${hours} ${hours === 1 ? "hour" : "hours"}` : ""} of game time.`,
  awayWrong: (items: string) => `What went wrong: ${items}.`,
  awayClaims: (n: number, fd: string) => `${n} ${n === 1 ? "claim" : "claims"} (${fd} FD)`,
  awayLate: (n: number) => `${n} late ${n === 1 ? "delivery" : "deliveries"}`,
  awayEmpty: (mi: string) => `${mi} empty miles`,
  awayBreakdowns: (n: number) => `${n} ${n === 1 ? "breakdown" : "breakdowns"}`,
  awayTaken: (n: number) => `${n} ${n === 1 ? "truck" : "trucks"} taken by the lender`,
  awayMissed: (n: number) => `${n} loan ${n === 1 ? "payment" : "payments"} missed`,
  awayFines: (fd: string) => `${fd} FD in fines`,
  awayNothingWrong: "Nothing went wrong.",
  awayMoney: (n: number, paid: string, kept: string, then: string, now: string) => `${n} ${n === 1 ? "load" : "loads"} delivered, ${paid} FD paid, ${kept} FD kept. Cash ${then} FD then, ${now} FD now.`,
  awayOnTime: (pct: string) => `On time: ${pct}.`,
  awayLines: {
    taken: ["The lender took a truck. Let's keep more cash on hand from now on."],
    cure: ["The lender gave us a week and an amount to pay. Let's use the week to find the money."],
    missed: ["We missed a loan payment. The next one decides whether we keep the truck."],
    claims: ["Claims are how shippers tell us the clock matters. They're right."],
    breakdowns: ["Breakdowns happen when trucks run. Repairs are part of the job."],
    late: ["Running late turns into a habit if we let it."],
    empty: ["Empty miles burn fuel and pay in scenery."],
    fines: ["The patrol was busy, and we paid for it."],
    kept: ["We made money while you slept. That's my favorite kind."],
    delivered: ["The trucks kept working. The invoices prove it."],
    quiet: ["It was quiet. Quiet is fine, but it doesn't pay."],
  } as Record<string, string[]>,
  // Client batch 8b item 63 (the director's M): Julia offers each further standing order once, at its moment, on the
  // Truck tab: after a second stranding, at the first contract offer, after a load lost between rounds.
  offerReposition: "That's twice now a truck has been stuck where nothing pays. I can have the dispatcher move an idle truck toward freight after two rounds. Want me to turn that on?",
  // Page batch P12, item 9 (ui/OrderOffers.tsx), in place of offerReposition: what the move costs. The engine's empty leg
  // takes its fuel, its tolls, any upkeep and a hired driver's pay from cash (trips.ts emptyRunCash), so "its fuel" alone
  // left out the rest.
  offerRepositionCost: "That's twice now a truck has been stuck where nothing pays. I can have the dispatcher move an idle truck toward freight after two rounds. It runs empty, and the fuel, tolls and other running costs come out of your cash. Want me to turn that on?",
  offerContracts: "A shipper has offered you a contract. I can have the dispatcher take offers like it as they come in. Want me to turn that on?",
  offerBookNow: "Someone else booked that load between rounds. I can have the dispatcher book paying loads between rounds, too. Want me to turn that on?",
  offerYes: "Turn it on",
  offerNo: "Not now",
  offerDone: "Done. That's one of your dispatcher's orders now.",
  // Page batch P14, item 6 (ui/OrderOffers.tsx, the second tap on "Turn it on" for the move; sitsui.ts offerRunTap): what it
  // switches on, after `rounds` idle rounds and as far as `mi` (the order's own), where a load pays (`pays`, repositionPays)
  // and within `share` of cash (emptyRun.cashShare in words; null: no cap); `cost`, offerRunNow or offerRunMile; where to
  // switch it off.
  offerRunAsk: (rounds: number, mi: string, pays: boolean, share: string | null, cost: string | null) =>
    `Turn on empty runs? After ${rounds} idle rounds, your dispatcher moves an idle truck empty to a market up to ${mi} mi away${pays ? " where a load pays even after the cost of the run" : " with more open freight"}${share ? `, and only if the run takes no more than ${share} of your cash` : ""}.${cost ? ` ${cost}` : ""} You can turn it off in Your dispatcher, under More rules.`,
  // The truck's run now, as the order would make it (`cash`: from cash, else its cost).
  offerRunNow: (truck: number, to: string, mi: string, fd: string, perMi: string, cash: boolean) =>
    `Right now, truck ${truck} would run to ${to}: about ${mi} mi, about ${fd} FD ${cash ? "from cash" : "in costs"}, about ${perMi} FD an empty mile.`,
  // With no run now: what an empty mile costs, from the truck's hub to the nearest other.
  offerRunMile: (fd: string, cash: boolean) => `Each empty mile costs about ${fd} FD ${cash ? "from cash" : "in costs"}.`,
  // Client batch 8b section D, the early-delivery fee's screens (behind assets.expedite.enabled): the Dealer's second
  // button beside a new rig's order, the ordered truck's "Expedite" on Truck's order rows until the floor, and the confirm's
  // lines in the director's fixed order: the dates and days sooner; the fee, paid now, not refunded; what waiting costs
  // (Julia's sentence from expediteWaitParts, its figures each named and never summed; the order and the "if" are the
  // director's, the words the writer's). Item 65 (the director's L): the sentence when no truck is seated at all.
  expediteButton: (date: string, fee: string) => `Order early · ready ${date} · ${fee} FD`,
  expediteCardButton: (date: string, fee: string) => `Expedite · ready ${date} · ${fee} FD`,
  expediteVerb: "Expedite",
  expediteDates: (date: string, was: string, days: number) => `Ready ${date} instead of ${was}: ${days} ${days === 1 ? "day" : "days"} sooner.`,
  expediteFee: (fee: string) => `The fee is ${fee} FD, paid now and not refundable.`,
  expediteDone: (date: string) => `Expedited: ready ${date}.`,
  orderOnRow: (what: string, date: string) => `On order: ${what}, ready ${date}`,
  waitPayments: (span: string, fd: string) => `Waiting ${span} costs about ${fd} FD in payments`,
  waitLessor: (span: string, fd: string) => `Waiting ${span} costs about ${fd} FD to the lessor`,
  waitBoth: (span: string, pay: string, lessor: string) => `Waiting ${span} costs about ${pay} FD in payments and ${lessor} FD to the lessor`,
  waitNothing: (span: string) => `Waiting ${span} costs nothing in payments or to the lessor`,
  waitCounts: (perWeek: string, weeks: number, fd: string, fee: string) =>
    `Your trucks have each kept about ${perWeek} a week over the last ${weeks} weeks. If this one does the same, with a driver hired the day it arrives, that's about ${fd}. The fee is ${fee}.`,
  waitAllICount: "that's all I can count.",
  waitEmptyTruck: (n: number) => `Truck ${n} has no driver today. Fill that seat before you count on another truck.`,
  waitNoneSeated: "None of your trucks has a driver today. Hire one before you count on another truck.",
  waitBooks: (weeks: number) => `I need to see ${weeks} weeks of loads from your company before I can say how much a truck keeps.`,
  waitFeeOnly: (fee: string) => `The fee is ${fee}.`,
  waitPays: "It's worth it if the freight holds up.",
  waitDoesNot: "Going by your recent weeks, it isn't worth it. I'd wait.",
  // Client batch 8b item 35 (the middleman: More still offered "Start a brokerage" above the one he owned): the panel's
  // title under More once the player has a brokerage, above its row.
  brokerageOwnedTitle: "Your brokerage",
  // Client batch 8b item 16 (the writer): a trailer's order toast, with its wait.
  trailerOrderedReady: (days: number) => `Trailer ordered. Ready in ${days} ${days === 1 ? "day" : "days"}`,
  // Client batch 8b item 5 (QA): an order said as one on the loan's controls (the lot's rig and new rigs, which come on a
  // later day): the button, the sheet's title and its confirm button; the lot order's toast with its wait; and the cash
  // line under a buy when the lease's hold counts toward it (the lower figure is the cash after the hold, not the price).
  orderOnLoan: "Order on a loan ›",
  orderLoanTitle: (what: string) => `Order ${what} on a purchase loan`,
  orderLoanButton: (fd: string) => `Order on a loan · ${fd} FD now`,
  lotOrdered: (days: number) => `Ordered from the used lot. Ready in ${days} ${days === 1 ? "day" : "days"}`,
  whyCashAfterHold: (have: string, need: string, held: string) => `You have ${have} FD. You need ${need} FD in cash with tax, on top of the ${held} FD your lease holds toward it.`,
  // Client batch 8b item 28 (the borrower: "100% condition" beside "33% of its life left, no rebuilds", two measures read
  // as one): each named. Condition is the wear since its last rebuild (what a rebuild resets); life is the share of its
  // miles left before it goes for scrap. `conditionSince` on the Dealer's used rows, the lot's line, the used trailers'
  // and the lease rows; `usedLastNamed` in a used truck's confirm when it has no rebuild left.
  conditionSince: (pct: string) => `${pct} condition`,
  usedLastNamed: (make: string, cond: string, life: string) => `This used ${make} is at ${cond} condition since its last rebuild. It has ${life} of its working life left and can't be rebuilt again.`,
  // Client batch 8b item 12 (the exploit hunter: the lot rig's condition was only in the confirm): on the used lot's line.
  lotCondition: (pct: string) => `They come at ${pct} condition`,
  // Client batch 8b item 9 (the exploit hunter: a name of only spaces became the default without a word): under the
  // company name field when what's typed is only spaces; the company isn't started.
  nameBlank: "Give your company a name. Spaces alone don't count.",
  // Client batch 8b item 34 (the middleman: the brokerage's name was prefilled cut mid-word and is fixed for life): under
  // the brokerage's name field, the limit and that it stays.
  nameLimit: (n: number) => `Up to ${n} characters. You can't change the name of your brokerage later.`,
  // The player round of 2026-11-24 (engineering's placeholder, for the writer): under the dispatcher's form while it holds
  // changes not yet saved. They are kept while the player is on another tab; Save writes them.
  // Page batch P6, A8: no "Tap" (it showed at laptop width); words that fit a tap and a click.
  dispatcherUnsaved: "Not saved yet. Press Save to use these rules.",
  // Client batch 8a item 57 (the director's ruling A): the first-truck card's one verdict, on the Dealer's card (the Dealer
  // opens on it), its teaser under More, Julia's page and What now?. The name says what it prices; the verdict is one of
  // three; the figures sit under "Why" (whyLabel), never beside the verdict; "See it" brings the truck's row into view.
  soundTitle: "A sound first truck",
  // The player round of 2026-11-24 (10b): the figure is what's still to find, not the truck's price; said so.
  soundName: (fd: string) => `To a sound first truck: ${fd} FD to go`,
  soundBuy: "Buy it now.",
  soundOrder: (date: string) => `Order it now · ready ${date}`,
  // Client batch 8b item 52: the profit chip's sheet, on a leased truck, the row between break-even and the profit.
  lessorOfMargin: (share: string) => `Minus the lessor's ${share} of what's over break-even`,
  // Writer 8a: "buy at N FD" read as a price; N is the cash to hold (the price's cash plus the cushion), so "once you have".
  // The director's sound-lot ruling (2026-11-12): how far off, in loads and weeks at the recent average. Since client batch
  // 8c it says this only before the first delivery (no average yet); after, soundNotYetPlan.
  // The test players of 2026-12-21: the figure is what the truck takes at signing (figures.ts truckNeed); the cushion of
  // costs is its own line under Why, never inside the figure.
  soundNotYet: (fd: string, loads: number | null, weeks: number | null = null) =>
    loads === null ? `Not yet: buy once you have ${fd} FD in cash, enough to sign.` : `Not yet: buy once you have ${fd} FD in cash, enough to sign. That's about ${loads} ${loads === 1 ? "load" : "loads"}${weeks !== null ? ` and ${weeks} ${weeks === 1 ? "week" : "weeks"}` : ""} from here.`,
  // Signing is in reach, but it would leave less than the cushion of costs: said, with both figures, so "Buy it now" never
  // hides a thin month. `ready`: the truck's day when it comes later.
  soundBuyThin: (after: string, hold: string, weeks: number, ready: string | null) =>
    `${ready ? `You can order it now (ready ${ready})` : "You can buy it now"}, but that leaves you with ${after} FD. I'd keep ${hold} FD on hand, which is ${weeks} weeks of running costs.`,
  // "For sale", not "on the lot": the card reads the lot's rigs, the used listings and the new rig, and "the lot" names
  // only the first (lotReadyNote, lotButton).
  soundNone: (trailer: string) => `No sound ${trailer} truck is for sale today. I'll tell you when one is.`,
  // Client batch 8c item 70 (the director, director-qa-0241-2026-11-12.md §3): "Not yet" ties each load to the goal and says
  // where the player stands; a bar shows it on the card and Julia's page; she marks the quarter points; the listing watch
  // stays. Never a word about buying FD to close the gap.
  soundNotYetPlan: (loads: number, span: string | null, perLoadFd: string, pct: string) =>
    `Not yet: a sound truck is about ${loads} ${loads === 1 ? "load" : "loads"} away at your recent average${span ? `, around ${span}` : ""}. Each load adds about ${perLoadFd} FD toward it. You're ${pct} of the way there.`,
  soundProgress: (pct: string) => `${pct} of the way to a sound truck`,
  soundWatch: "I'll tell you when a sound used truck lists for less.",
  // The director's rules H and C (director-playtest-rulings-2026-11-10.md), the load's one wall (board.ts blockReason), in
  // her words; and her warning before an owner-operator cuts their own days off.
  homeUntil: (name: string, back: string, pickup: string) => `${name} is home until ${back}, and this pickup is ${pickup}.`,
  pastDueHome: (name: string) => `${name} is overdue at home, and only takes loads that way until you send them home.`,
  // Page batch P28, item 1: the days-off line in the one confirm row of a Book now or a hand bid that cuts an owner's days
  // off (sitsui.ts cutDaysOffWords), the load named (`lane`). `ends`, labor.homeRun.ownerOutEndsDaysOff for the company:
  // the days off end as the truck sets out (labor.ts ownerBackOut), after `had` days off ended at home (Staff.restDays),
  // `left` of them left as the truck card counts them (board.ts daysOffLeft); the days out (Staff.awayDays, `away`) stand
  // as they are, 0 once a day has ended at home, and count again from the end of the day it drives out (labor.ts
  // dailyDrivers); fatigue rests fully only after `rest` days off at home in a row (fatigue.resetDays); nothing stays
  // ordered, so the home rule (`after`, its days out, or null with none) calls the driver home again at its figure. Not
  // `ends`: the days off stand until `until` wherever the truck is then.
  cutDaysOffLine: (lane: string, bid: boolean, ends: boolean, had: number, left: number | null, away: number, rest: number, after: number | null, until: string | null) => {
    const ds = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
    if (!ends)
      return `${bid ? `If this bid on ${lane} wins, the truck goes out` : `Booking ${lane} takes the truck out`} during your days off. Your days off keep running${until ? ` until ${until}` : ""}, so after the load the truck waits out the rest of them wherever it ends up.`;
    const lead = `${bid ? `If this bid on ${lane} wins, your days off end as the truck heads out` : `Booking ${lane} ends your days off now`}, ${had === 0 ? "before a full day at home" : `after ${ds(had)} at home`}${left !== null ? `, with ${ds(left)} off left` : ""}.`;
    const out = away === 0 ? "Your days out stay at 0 and count again from the end of today." : `Your days out stay at ${away}, since no day has ended at home yet.`;
    const fresh = had < rest ? ` You'll miss the ${rest} days off in a row at home it takes to rest fully.` : "";
    const home = after === null ? "" : away >= after ? ` You're already at your home rule's limit of ${after} days out, so it can order days off again.` : ` Your home rule will send you home again at ${after} days out.`;
    return `${lead} ${out}${fresh}${home}`;
  },
  // Page batch P28, item 1: the row's action where it cuts the days off. The producer's amendment after the browser check:
  // short enough for the row's button at a phone's width, where the longer words were cut off at both ends.
  cutDaysOffBookGo: "Book and go out",
  cutDaysOffBidGo: "Bid and go out",
  // Page batch P28, item 1: a Book now or bid whose load left the board while its confirm or sheet stood open.
  // The writer's pass of 2026-12-21: `asked` false where the player pressed nothing (a load sheet left open as the load went),
  // so the line doesn't speak of a booking no one tried.
  loadGone: (lane: string | null, asked = true) =>
    `${lane ? `${lane} is` : "That load is"} gone from the board: another carrier took it, or it closed.${asked ? " Nothing was booked." : ""}`,
  // Client batch 8e (QA's 8d replay, items 71 to 77): placeholders for the writer.
  soundHeldListing: "It's a used listing, so it's gone if someone else buys it first.",
  soundListingGone: "The used truck behind \"Buy it now\" is no longer for sale, so the plan is back to the trucks that are always for sale.",
  clearsNearMarket: "Loads like it in this market clear near",
  speedFirstLoad: "Time now runs at a day a minute, so you can watch it roll. Change it in the top bar.",
  dispatcherTurnOn: "Turn your dispatcher on (its card is on the Truck tab), or keep booking by hand, then watch a round clear.",
  // token.settlementFee on a sale: the market's fee and the settlement fee as one named line (the director's rule).
  sellFees: (pctShown: string, fd: string) => `The market's fee and the settlement fee come to ${pctShown}, about ${fd} FD of the price.`,
  // Client batch 8d (QA's 8b replay, qa-8b-2026-11-13.md): placeholders for the writer.
  hireUnparks: (n: number) => `Truck ${n} goes back on the road with them.`,
  letGoDoes: (name: string, seated: boolean) => `${name} leaves your company today${seated ? ", and their truck has no driver" : ""}.`,
  letGoRisk: "To get them back, you'd have to hire them again, at whatever they ask then.",
  letGoGo: (name: string) => `Let ${name} go`,
  bidThinLane: "Not enough loads like this have cleared on this lane to say what they go for. Book now is the sure price.",
  bidFieldLabel: "Your bid, FD per mile",
  bidChipEmpty: "Bid",
  dispatchedByRules: (n: number) => `${n} ${n === 1 ? "load" : "loads"} dispatched by your rules`,
  soundQuarter: (n: 1 | 2 | 3) => (n === 1 ? "A quarter of the way to your truck." : n === 2 ? "Halfway to your truck." : "Three quarters of the way to your truck."),
  soundListed: (truck: string, fd: string) => `A sound used truck just listed for less: ${truck}, ${fd} FD. It's on your first-truck card.`,
  // Client batch 8c item 69 (the director): a lost bid names what beat it, from the clearing's own terms (board.ts lostWhy).
  lostWhy: (kind: "record" | "nearer" | "home" | "local" | "outright") =>
    kind === "record"
      ? "The shipper chose a carrier with a longer safety record."
      : kind === "nearer"
        ? "The shipper chose a carrier whose truck was closer to the pickup, so it could load sooner."
        : kind === "home"
          ? "The shipper chose a carrier based near the pickup."
          : kind === "local"
            ? "A local carrier took it while it was still held for local carriers."
            : "Another carrier took it before the round.",
  whyLabel: "Why",
  whyTruck: (truck: string) => `The truck: ${truck}.`,
  whyPrice: (price: string, gross: string, held: string | null) => `The price is ${price} FD. It takes ${gross} FD to sign${held ? `, and ${held} of that is already held toward your truck` : ""}.`,
  whyCushion: (after: string, hold: string) => `That leaves you with ${after} FD. I'd keep ${hold} FD on hand for running costs.`,
  // Short of the truck itself, no "left after it" below zero: the cushion is said as what to keep beyond it.
  whyHold: (hold: string, weeks: number) => `On top of that, I'd keep ${hold} FD on hand for running costs. That's ${weeks} weeks of yours.`,
  // The writer's flag 2c: which it is, worn, for other freight, or both.
  whyWorn: (truck: string, price: string, kind: "worn" | "freight" | "both" = "worn") => `There's a cheaper one, but it's ${kind === "worn" ? "worn" : kind === "freight" ? "for other freight" : "worn and for other freight"}: ${truck} at ${price} FD.`,
  // The director's sound-lot ruling (2026-11-12): the lot's rig is the first line under "Why" whenever the lot has one in
  // the company's freight, a fact with its figures; What now? never points at it.
  whyLot: (cond: string, ready: string, cash: string, times: string, month: string) =>
    `There's a worn rig on the lot: ${cond} condition, ${ready}, about ${cash} FD in cash with a loan. Expect its repairs to run about ${times} a new truck's, or about ${month} FD a month.`,
  seeIt: "See it",
  // Client batch 8a item 59 (the director's F and C; items 21, 45 and 55): What now?'s new answers. The debt line names
  // the nearest clock: a purchase loan with a payment missed, the truck the lender takes and when, the payment and its
  // day. The home rule with the dispatcher off, from five days ahead and on the day. A breakdown's ask on a load booked
  // ahead. A lost bid's follow-up now names its truck (lostForTruck wraps NOW.lostAction / lostBookAction).
  loanDefaultAction: (missed: number, truck: number | null, date: string) => `${missed} ${missed === 1 ? "payment" : "payments"} missed: the lender takes ${truck === null ? "the truck on order" : `truck ${truck}`} on ${date} if you miss the next one.`,
  loanDefaultReason: (fd: string, date: string) => `The next payment is ${fd} FD, on ${date}. Have that much in cash by then.`,
  loanDefaultButton: "Money",
  // Writer 8a: What now? shows these after "Truck N: " (lostForTruck), so the day's line takes a full stop, not a second colon.
  homeDueAction: (date: string, days: number) => (days === 0 ? "Due home today. Take a load toward home, or press Send home." : `Due home ${date} (${days} ${days === 1 ? "day" : "days"}).`),
  // With no load toward home: the engine (board.ts maybeReposition) turns an idle truck due home for home, empty when it's
  // near or has waited a couple of rounds; with the dispatcher off, no one but the player books it a homeward load.
  homeDueReason: (home: string, load: string | null) => (load ? `With a load toward ${home}, the trip home pays: ${load}.` : `Your dispatcher is off, so only you can book it a load toward ${home}. Once it's due and idle, it heads home empty.`),
  homeDueButton: (load: boolean) => (load ? "Show the load" : "Send home"),
  atRiskAction: (truck: number) => `Truck ${truck} broke down and can't make its next pickup.`,
  // The ask's claim is the early share (windows.ts afterBreakdown); a no-show at the pickup's close is the larger one.
  atRiskReason: (fd: string, by: string) => `Release the load now for a ${fd} FD claim, or keep it. If the truck hasn't made the pickup by ${by}, it's a no-show and a bigger claim.`,
  atRiskButton: "Show the truck",
  lostForTruck: (truck: number, action: string) => `Truck ${truck}: ${action}`,
  // Client batch 8a item 19 (the borrower): the month report's line under its loads line, when the lender took trucks
  // in the month: how many, and what their loans owed when it did (they leave the books with the trucks).
  monthTaken: (n: number, fd: string) => `The lender took ${n === 1 ? "1 truck" : `${n} trucks`} and closed ${n === 1 ? "a loan" : "loans"} that still owed ${fd} FD.`,
  // Client batch 8a item 6: a listed truck or trailer's control to take it off sale (engine withdraw_listing); on the truck's
  // card (its ⋯ on a phone) and the trailer's yard row, beside "for sale at {ask} FD". A truck taken off is parked where
  // it stands; a trailer goes back to the yard.
  forSaleAt: (ask: string) => `For sale at ${ask} FD`,
  takeOffSale: "Take it off sale",
  offSaleTruck: "Off sale: the truck is parked where it is",
  offSaleTrailer: "Off sale: the trailer is back in your yard",
  // QA's 0.24.1 replay, fail 3: listing a truck takes its crew off it (engine market.ts listTruck), and a driver with no
  // truck to drive for labor.morale.unseatedWeeks weeks quits. The sell confirm says so; off sale puts a free driver
  // standing by it back in and the truck back on the road; What now? sees a parked truck with no driver, or a paid
  // driver sitting in a parked one.
  // The producer (2026-11-12): said plainly, before listing, that the driver leaves the truck, and quits after the weeks
  // with no truck unless seated on another.
  sellCrew: (names: string[], weeks: number, bus = false) => {
    const who = names.join(" and ");
    return `Listing it takes ${who} off the truck. ${names.length === 1 ? `${who} stays` : "They stay"} on your payroll, but quit${names.length === 1 ? "s" : ""} after ${weeks} weeks with no truck unless you put them in another one${bus ? " or send them to one by bus" : ""}. Taking it off sale puts ${names.length === 1 ? who : "them"} back in it.`;
  },
  sellOwnerOff: "Listing it takes you off the truck, free to drive another. Taking it off sale puts you back in it.",
  offSaleBack: (n: number, name: string) => `Off sale: Truck ${n} is back on the road, with ${name} driving`,
  parkedNoDriver: (n: number, place: string) => `Truck ${n} is parked in ${place} with no driver, so it isn't earning anything.`,
  seatBackAction: (name: string, n: number) => `Put ${name} back in truck ${n}.`,
  seatBackReason: (name: string, n: number, place: string, weeks: number) =>
    `${name} is on the payroll with no truck, and truck ${n} is parked in ${place}. A driver who goes ${weeks} weeks without a truck quits.`,
  seatBackOwnerReason: (n: number, place: string) => `You have no truck to drive, and truck ${n} is parked in ${place}.`,
  seatBackButton: "Back on the road",
  parkedCrewAction: (n: number) => `Put truck ${n} back on the road.`,
  parkedCrewReason: (name: string, weeks: number) => `${name} is sitting in a parked truck, and a driver who stays parked for ${weeks} weeks quits.`,
  // QA's 0.24.1 replay, item 9: home time taken within the home radius (map.nearbyRadiusMi) but not at the home hub.
  homeTimeNear: (home: string, place: string) => `Home time near ${home}, at ${place}`,
  // QA's 0.24.1 replay, fail 2: the walkthrough's first-truck step, as the rules now run (placeholders for the writer's
  // pass after 8b). The lot's rig is worn and ready in its days; the first-truck card names the sound truck; with
  // equipmentFinance.purchase.collateral on, the lender reads the truck's age and miles.
  walkOwnBrief: (share: string) => `You stop paying the lessor its ${share} the day you own a truck. The first-truck card shows you a sound one and when you can buy it.`,
  walkOwnLot: (share: string, rig: string, lotDays: number | null, cond: string) =>
    `The lessor's ${share} is your biggest cost, and the only one that ends when you own a truck. A new Workhorse with a van is about ${rig} FD. The used lot on Dealer, under More, sells a worn one for about a quarter of that${lotDays !== null ? `, ready ${lotDays} days after you order it` : ""}. It comes at ${cond} condition, so its repairs cost a lot more than a new truck's. The first-truck card shows the price of the cheapest sound truck you can buy, and tells you when you can buy it.`,
  walkOwnLoanCollateral: (down: string, freeYears: number, freeMiles: string, perYear: string, per100k: string, newBiz: string, maxDown: string, declineYears: number, declineMiles: string) =>
    `Your lease deposit counts toward it, and the Dealer's purchase loan covers the rest. How much you put down depends on the truck: ${down} on one under ${freeYears} years and ${freeMiles} miles, plus ${perYear} for each year past that and ${per100k} for each 100,000 miles. Add ${newBiz} while your authority is under a year old. It's never over ${maxDown}. Past ${declineYears} years or ${declineMiles} miles, the lender won't lend, so it's cash only. When you own a truck, you pay for its maintenance and insurance, it costs you money when it sits, and it loses value every year. But no lessor takes a share of what it earns.`,
  walkOwnLoanPlain: (down: string) =>
    `Your lease deposit counts toward it, and the Dealer's purchase loan covers the rest with ${down} down. When you own a truck, you pay for its maintenance and insurance, it costs you money when it sits, and it loses value every year. But no lessor takes a share of what it earns.`,
  walkOwnDo: "Buy the truck the first-truck card names, with a purchase loan if you're short on cash.",
  // The live page's refusals (§1, §2). A tab that isn't this player's writer (another tab or device holds the lease, or this
  // one lost it and another holds it now): an order is refused; shown in the order's error toast ("Couldn't send that
  // order: …") and where a tap on a live screen is refused (state.ts act and order).
  // Writer 8a: the reason, both ways it happens (live.ts takeLease: "busy", another tab or device holds the lease; "denied",
  // the store couldn't be reached).
  liveWatching: "This tab is only watching (your company is open in another tab or on another device, or this one lost its connection).",
  // An order whose time would land more than a lead past the shared clock (an earlier order was stamped on a wrong clock):
  // refused, shown in the order's error toast.
  liveClockOff: "This order's time doesn't match the shared clock. Reload the page and try again.",
  // The shared checkpoint (keeper.ts SHARED_CUTS; none of these is said with it off). Placeholders for the writer.
  liveDayFull: "That's as many orders as one company can give in a game day. The next ones will go through after midnight, game time.",
  liveOrderTooLong: "That order is too long to send. Shorten it and send it again.",
  liveListsFull: "That's as many changes to your standing orders as one company can make in a game day. The next ones will go through after midnight, game time.",
  liveDocFull: "Your order book is full until the world's next daily checkpoint. This order wasn't sent. Try again later.",
  liveHistoryUnread: (reason: string) => `This page couldn't read the world's history (${reason}). Reload the page to try again.`,
  // The test page's clock stopped on an engine error in an hour (§6): the save stands at the hour before.
  testBroken: "The world hit an error and stopped. It can't take orders. Your save runs up to the hour before.",
  // A restored world whose replay refused some of the saved orders (§6): they're kept in the save, not lost silently.
  testRefusedOnRestore: (n: number) => `When your world reopened, ${n} of your saved ${n === 1 ? "order" : "orders"} couldn't be carried out again; ${n === 1 ? "it's" : "they're"} kept in your save.`,
  newsServiceClaim: (kind: string, load: string, fd: string) => `${kind === "late" ? `Late delivery, load #${load}` : kind === "noshow" ? `No-show, load #${load}` : `Released load #${load}`}: −${fd} FD claim to the poster.`,
  // Engineering's placeholders for the writer (client batch X, QA's 0.25.0 replay; engineering-client-batchX-2026-11-13.md).
  // Fail 5: the truck card's tonight line with businesses.parking.stopInTownMidLeg on and the town chosen: the engine picks
  // the town at the night, from where the hours run out (trips.ts nightInTown), so the line says the rule, not a town.
  tonightTownNear: (maxMi: number | null) => `Tonight, as you chose, it stays in a town ${maxMi !== null ? `within ${maxMi} mi of` : "near"} where its hours run out, or on the shoulder if no town is that close`,
  // Fail 5: the dispatcher's night switch, with the mid-leg town on (copy-pending-rules.ts nightStopLabel without it).
  nightStopLabelMidLeg: (maxMi: number | null) => `Stops in a town for the night if the next leg would start after your hours run out. If they run out partway, it pulls off to a town ${maxMi !== null ? `within ${maxMi} miles` : "nearby"}, and the miles there and back count as driven. If no town is that close, it sleeps on the shoulder.`,
  // Item 78: the bid's gamble line, its figure net of the lessor's share and the settlement fee, as the chip beside it is.
  bidGambleNet: (fd: string, hh: string, rate: string) => `A gamble: this pays you ${fd} FD more than Book now, after shares and fees, if it wins at ${hh}. Until then, anyone can book the load at ${rate}/mi, and at ${hh} a lower bid, a closer truck or a better record can beat yours.`,
  // Engineering's placeholders for the writer (the player round of 2026-11-24, second page batch: screens that hid a rule).
  // Item 1: a loan in default (purchaseLoans.ts, finance.ts serviceLoans: no payment is taken on it again). Finance's row,
  // Money's link to it and the truck's card. `truck` null for a truck still on order.
  // Inside the week to restore it (page batch P31, item A) a payment is still taken, so that tail is left off (`cure`).
  loanDefaulted: (truck: number | null, kind: string, owed: string, cure = false) => `${truck === null ? "Truck on order" : `Truck ${truck}`} · ${kind} · in default · ${owed} FD owed${cure ? "" : " · no more payments are taken"}`,
  // A purchase loan's truck goes at a weekly check (weeklyPurchaseLoans → seize): `day` the next check's.
  loanTakeWeekly: (truck: number, day: string) => `The lender takes Truck ${truck} at the weekly check on ${day} if it's idle or parked at a hub then. If it isn't, the lender takes it at the first weekly check when it is.`,
  // An equipment loan's truck goes at a day's end (market.ts repossessDefaults), and is sold on the used lot.
  loanTakeDaily: (truck: number) => `The lender takes Truck ${truck} at the end of the first day it's idle or parked at a hub, or up for sale, and sells it on the used lot.`,
  loanTakeOnOrder: "After the dealer hands this truck over, the lender takes it at the first weekly check when it's idle or parked at a hub.",
  linkLoansDefaulted: (n: number) => `Loans: ${n} in default ›`,
  // The truck's card, in place of "owned · book value".
  truckInDefault: (fd: string) => `loan in default · book value ${fd} FD`,
  // Item 2: the repossession sheet's own figures (books.ts seizureOf, read from the postings seize() makes).
  repoSeizedPlain: (truck: number, missed: number) => `After ${missed} missed ${missed === 1 ? "payment" : "payments"}, the lender took Truck ${truck} and closed its loan.`,
  repoFigures: (truck: number, value: string, owed: string) => `Truck ${truck} was worth ${value} FD, and its loan still owed ${owed} FD.`,
  repoOver: (over: string, stake: string) => `You got back the ${over} FD it was worth over the loan, along with the loan's ${stake} FD stake.`,
  repoShort: (covered: string, stakeKept: string, cashTaken: string | null, writtenOff: string | null) =>
    `The truck covered ${covered} FD of the loan. The lender kept ${stakeKept} FD of the loan's stake${cashTaken ? ` and took ${cashTaken} FD from your cash` : ""}${writtenOff ? `, and wrote off the rest, ${writtenOff} FD` : ""}.`,
  repoStakeBack: (fd: string) => `The rest of the loan's stake, ${fd} FD, came back to you.`,
  repoCashNow: (fd: string) => `Cash now: ${fd} FD.`,
  // Item 3: a hire auto-staff held (labor.ts autoStaff, guard.hireCoverWeeks; Company.hireBlock). `who` is hireHeldWho's.
  hireHeldWho: (kind: string, truck: number | null) => (truck !== null ? `a driver for Truck ${truck}` : kind === "dispatcher" ? "a dispatcher" : `${/^[aeiou]/i.test(kind) ? "an" : "a"} ${kind}`),
  hireHeld: (who: string, weeks: number, need: string, weekly: string, cash: string) => `Auto-staff is holding off on hiring ${who}. It only hires when your cash covers ${weeks} weeks of the new wages. That's ${need} FD, at ${weekly} FD a week, and you have ${cash} FD.`,
  hireHeldWay: (need: string) => `You can hire by hand now, or auto-staff will hire when your cash reaches ${need} FD.`,
  hireHeldWayNow: "Your cash covers it now. Auto-staff will hire at the end of today, or you can hire by hand now.",
  hireHeldButton: "Hire by hand",
  // Item 4: the bus's time and its arrival date, from the same ride (labor.ts busRide, startRide).
  rideArrives: (time: string, date: string) => `${time}, arriving ${date}`,
  // Item 5: buying a truck no driver is free for. `pay` the day its loan's payments start (the next weekly check), null for cash.
  buyNoDriver: (pay: string | null) => `No driver is free for this truck. It earns nothing until someone drives it${pay ? `, and its loan payments start ${pay}` : ""}. Hire a driver before it's handed over, or drive it yourself.`,
  // The dispatch span it stretches (labor.ts dispatchProfile coverage, as Needs you's dispatch line says it).
  buyStretches: (span: number, run: number, share: string) => `With this one you'd run ${run} trucks, but you and any dispatchers you've hired can only cover ${span}. Until you hire a dispatcher, about ${share} of your idle trucks would sit out each round.`,
  // Item 6: a dispatcher's hire, the trade in figures (dispatchProfile's span and skill, before and after).
  hireDispatchTrade: (span: number, after: number, from: string, to: string) => `Covers ${span} more ${span === 1 ? "truck" : "trucks"} (${after} total). ${from === to ? `Your dispatch skill stays at ${to}` : `Your dispatch skill goes from ${from} to ${to}`}.`,
  hireDispatchLower: "That's a step down. They're less skilled than your dispatch is now, and the whole team bids at its blended skill.",
  // Item 7: a driver due home on hire (standingOrders.ts needsHome: days out at or past the home rule's).
  hireHomeFirst: (name: string, out: number, after: number) => `${name} has been out ${out} days, and your home rule sends drivers home at ${after}, so they go home first.`,
  hireHomeHere: (days: number, truck: number, date: string) => `They take ${days} days off at home starting today. Truck ${truck} can roll ${date}.`,
  hireHomeAway: (days: number, truck: number, home: string) => `Truck ${truck} only takes loads toward ${home}, or runs there empty. Then they take ${days} days off.`,
  hireHomeAwayHand: (days: number, truck: number, home: string) => `Your dispatcher is off, so Truck ${truck} only goes to ${home} when you send it, with Send home or on a load you book that way. Then they take ${days} days off.`,
  // Item 8: the stake's confirm sheet (staking.ts stakeFd, truckCap, facilityCap, stakeDiscount; unstakeFd).
  stakeSheetTitle: "Stake FD?",
  stakeSheetAmount: (fd: string, after: string) => `Stake ${fd} FD · ${after} FD total staked`,
  stakeOpensTrucks: (from: number, to: number) => `Trucks you can run: from ${from} to ${to}.`,
  stakeOpensFacilities: (from: number, to: number) => `Facilities you can own: from ${from} to ${to}.`,
  stakeOpensDiscount: (from: string, to: string) => `Discount on running costs: from ${from} to ${to}.`,
  stakeOpensNothing: "On its own, this stake doesn't raise any limit or discount.",
  stakeYardHolds: (yard: number, tier: number) => `Your yard holds ${yard} trucks. The stake allows ${tier}, but you need more yard space first.`,
  stakeBack: (days: number, now: string) => `To get it back, you unstake it, and it waits ${days} days in the exit queue. Or take it out right away and get only ${now} back. The rest is gone for good.`,
  stakeGo: (fd: string) => `Stake ${fd} FD`,
  // Item 9: what the next weekly check needs for the debt count to stop (solvency.ts checkSolvency after the week's bills).
  // Page batch P30, item 3: `reserve`, true for cash and the Reserve, or the parts the check counts in words (reserveui.ts
  // windUpParts, "cash, the Reserve and the lessor's deposit together").
  debtStop: (day: string, line: string, now: string, bills: string, need: string, reserve: boolean | string) =>
    `To stop the debt count at the ${day} check, ${typeof reserve === "string" ? reserve : reserve ? "cash and the Reserve together" : "your cash"} must be above ${line} FD after that day's bills. You have ${now} FD, and the bills come to about ${bills} FD, so you need about ${need} FD more to come in by then.`,
  debtStopHold: (day: string, line: string, now: string, bills: string, reserve: boolean | string) =>
    `To stop the debt count at the ${day} check, ${typeof reserve === "string" ? reserve : reserve ? "cash and the Reserve together" : "your cash"} must be above ${line} FD after that day's bills. You have ${now} FD, and the bills come to about ${bills} FD. Keep it there and the count stops.`,
  debtStopLoans: (n: number, fd: string) => `${n === 1 ? "Your loan's payment is" : `Your ${n} loans' payments come to`} ${fd} FD that day. A payment is only taken if your cash covers all of it. If it doesn't, that payment is missed.`,
  loanDefaultAll: (fd: string, n: number, all: string) => `The next payment is ${fd} FD. With your other ${n === 1 ? "loan" : `${n} loans`}, ${all} FD is due that day. Each loan is paid in turn, only if your cash covers it.`,
  // Item 10: a brokerage's bond caps what it owes carriers (receivables.ts apCapBlock, postedBondFd).
  bondCapsFreight: (bond: string) => `That limits how much freight you can run at one time. What you owe carriers, including booked loads, can't go over ${bond} FD.`,
  bondFull: "When it's full, carriers can't book your loads and you can't post new ones until you pay down what you owe carriers. Post more bond to run more at one time.",
  bondPostField: "FD to post",
  bondPost: "Post more bond",
  bondSheetTitle: "Post more bond?",
  bondSheetAmount: (fd: string, before: string, after: string) => `Post ${fd} FD · your bond goes from ${before} to ${after} FD`,
  bondSheetRaises: (fd: string) => `Then you can owe carriers up to ${fd} FD at one time, including booked loads.`,
  // The page takes bond back only through the exit queue, and only what's over the licence stake and what's owed carriers.
  bondSheetBack: (days: number, licence: string) => `To get it back, use Take bond back. It waits ${days} days in the exit queue. The ${licence} FD your license needs, and what you owe carriers, stay posted.`,
  // Question 11: the engine's "company truck cap" refusal names the cap that binds (truckCap is the least of the stake's
  // tier, the yard and the company limit), as the caps line does.
  truckCapRefused: (binding: string) => `No room for another truck: ${binding}.`,
  bondTakeBack: (days: number) => `Take bond back (in ${days} days)`,
  bondTakeBackDone: (fd: string, date: string) => `Bond down by ${fd} FD. It reaches your cash on ${date}.`,
  bondPosted: (fd: string) => `${fd} FD posted to your bond.`,
  bondTakeBackOver: (fd: string) => `Free to take back: ${fd} FD (the bond over your license and what you owe carriers)`,
  // Engineering's placeholders for the writer (the player round of 2026-11-24, second page batch, part 2: board, forms and
  // figures).
  // Item 5: a name box holding only spaces (fields.tsx NameField).
  nameSpacesOnly: "That's only spaces so far. Type a name.",
  // Item 14: Take bond back asks first (Brokerage.tsx PostBond). The bond drops when it's sent; the FD reaches cash after
  // the exit queue (staking.ts unstakeFd).
  bondBackField: "FD to take back",
  bondBackTitle: "Take bond back?",
  bondBackAmount: (fd: string, before: string, after: string) => `Take back ${fd} FD · your bond goes from ${before} to ${after} FD now`,
  bondBackCaps: (after: string, owed: string) => `Then you can only owe carriers up to ${after} FD at one time, including booked loads. You owe them ${owed} FD now.`,
  bondBackLeaves: (fd: string, date: string, days: number) => `The ${fd} FD reaches your cash on ${date}, after ${days} days in the exit queue.`,
  bondBackGo: (fd: string) => `Take back ${fd} FD`,
  // Item 7: a deadline that falls while the receiver is shut (windowsui.ts deadlineShutLine).
  deadlineShutOnTime: (opens: string) => `The receiver is closed then and opens ${opens}. If you arrive by the deadline and wait at the gate, that counts as on time, with no claim.`,
  deadlineShut: (opens: string) => `The receiver is closed then; it opens ${opens}.`,
  // Item 8: the guide's costs step (walkthrough.ts costsStepDo): the month report once a month has closed; before it, the
  // last load's settlement and the day the month report comes.
  costsMonth: "Last month's report is on Money: what came in, what went out, and what you kept. Read the bottom line first; I always do.",
  costsNoLoad: (date: string) => `Deliver a load first. Its settlement shows what it paid and what it cost. The month report shows up on Money on ${date}.`,
  // Page batch P15, item 2: the figure after the hold is the pay card's cash ("Cash from this load"), never "you kept": Kept
  // is the month card's earned less spent.
  costsLastLoad: (from: string, to: string, paid: string, fuel: string, lessor: string, upkeep: string, held: string, cash: string, date: string) =>
    `Your last load, ${from} → ${to}, paid ${paid} FD. Fuel took ${fuel}, the lessor ${lessor}, upkeep ${upkeep}, and ${held} was held toward your own truck. Cash from this load: ${cash} FD. The month report shows up on Money on ${date}, with the full picture.`,
  // Item 9: the first load's lock lifted by a bid still waiting for its round (tutorial.ts unlockedBy); TUTORIAL.unlocked's
  // "Yours." only once a load is booked or won.
  unlockedBid: (hour: string) => `Your bid is in. The round clears at ${hour}, and I'll let you know. Money and More are open now.`,
  unlockedOpen: "Money and More are open now.",
  // Item 10c: the bar's share with its figures: cash and the hold toward the truck, of what the truck takes in all.
  soundProgressOf: (pct: string, have: string, of: string) => `${pct} of the way: ${have} of ${of} FD, counting what's held toward your truck`,
  // Engineering's placeholders for the writer (the player round of 2026-11-24, third page batch: what QA saw).
  // Item 1: the switches' own short names (aria-label); their long text describes them (aria-describedby).
  nightStopSwitchName: "Stop in a town at night",
  // Item 2: on a load's sheet while the player's own bid on it waits for its round.
  bidInHere: (rate: string, hour: string) => `Your bid of ${rate}/mi is in. The round clears at ${hour}.`,
  // Item 3: Post more bond's confirm button (Brokerage.tsx PostBond).
  bondPostGo: (fd: string) => `Post ${fd} FD`,
  // Item 4: the pay card adds up line by line: the owner's draw is a cost in the profit (as the board's chip counts it),
  // then comes back below it, since it stays with the company. The profit row is the load's own, from its settlement.
  payDrawCost: "Your draw as the driver",
  payDrawBack: "Your draw, which stays with you",
  payProfitLoad: "Profit on this load",
  // The board's chip at booking, beside it: an estimate that also set aside what the settlement doesn't charge the load.
  payBoardSaid: (fd: string, repairs: boolean) =>
    `When you booked it, the board said ${fd}. That was an estimate at that day's fuel price, and it also set aside money for insurance${repairs ? ", repairs" : ""} and the empty miles to your next load.`,
  // Item 5: "Not yet" says the goal the bar counts toward, held FD included (figures.ts firstTruckLine atAll).
  soundNotYetHeld: (fd: string) => `Not yet: buy once you have ${fd} FD, counting what's held toward your truck. That's what it takes to sign.`,
  // Item 6: the guide's costs step names every cost, so its figures add up to what was kept.
  // `rest`: the other costs after fuel, each with its figure (costsLessor and the rest below).
  // Page batch P15, item 2 (walkthrough.ts costsStepDo): the last figure is the load's pay card's cash (rolling.ts
  // deliveredCash: what reached cash, signed, whole FD, any quick-pay or factor fee among the costs before it), so paid less
  // the costs and the hold is it on the screen. "You kept" went: Kept is the month card's earned less spent.
  costsLastLoadAll: (from: string, to: string, paid: string, fuel: string, rest: string[], held: string, cash: string, date: string) =>
    `Your last load, ${from} → ${to}, paid ${paid} FD. Fuel took ${fuel}${rest.map((x) => `, ${x}`).join("")}${held === "0" ? "" : `, and ${held} was held toward your own truck`}. Cash from this load: ${cash} FD. The month report shows up on Money on ${date}, with the full picture.`,
  // Page batch P15, item 2: a quick-pay or factor fee on the load, among the costs in costsLastLoadAll (rolling.ts payTermsAt).
  costsQuickPay: (fd: string) => `quick pay ${fd}`,
  costsFactor: (fd: string) => `the factor ${fd}`,
  costsLessor: (fd: string) => `the lessor ${fd}`,
  costsUpkeep: (fd: string) => `upkeep ${fd}`,
  costsDriver: (fd: string) => `your driver ${fd}`,
  costsTolls: (fd: string) => `tolls ${fd}`,
  costsFee: (fd: string) => `the settlement fee ${fd}`,
  // Item 7: Rates, a figure at the measure's top (freight.ts ratio clamp): it says "at least".
  ratesCapped: (top: string) => `${top}+`,
  ratesCappedNote: (top: string) => `${top}+ means ${top} or more: the count stops there.`,
  // Ruleset 0.26.0 (windows.coverEveryBroker; Brokerage.tsx coverLine): the brokerage's book, while one or more hubs send
  // it no shipper tenders under the cover rule (windows.ts uncoveredHubsFor). Absent while every hub sends them.
  // `hubs`: up to three hub names; `more`: how many past those; `share`: the rule's lost share ("25%"); `days`: its window.
  coverClosed: (hubs: string[], more: number, share: string, days: number) =>
    `You won't get shipper tenders from ${hubs.join(", ")}${more > 0 ? ` and ${more} more ${more === 1 ? "hub" : "hubs"}` : ""} for now: ${share} or more of the brokered loads there didn't get hauled in the last ${days} days. Tenders come back as that share drops.`,
  // dispatcher.limits (the page batch C1, the director's Q1; limitsui.ts, ui/LimitsUI.tsx). Nothing here shows while the
  // switch is off. The switch-on sheet, opened by "Let the dispatcher bid" in place of turning it straight on; the same
  // choices sit in the dispatcher's form under More rules.
  limitsSheetTitle: "Let the dispatcher bid",
  limitsSheetLead: "It bids and books for you inside these limits. You can still book by hand any time.",
  // Page batch P3, H4: the empty miles the sheet saves (the owner's own, else dispatcher.limits.defaultEmptyMi).
  // Page batch P12, item 4: at 0, what 0 does (only loads that start where the truck stands).
  limitsEmptyMi: (mi: string) =>
    mi === ZERO_MI ? `It only takes loads that start ${STANDS}. You can change that in the dispatcher's form.` : `It sends a truck up to ${mi} mi empty to a pickup. You can change that in the dispatcher's form.`,
  // Page batch P5, B3: with the reach rule widening it, the empty miles and their widening in one sentence where the reach is
  // given (`widest`: sitsui.ts reachWidest, never past reach.capMi), in place of limitsEmptyMi; the sheet's last line then
  // keeps only limitsNoRunStays.
  // Page batch P9, item 5 (the switch-on sheet): the widening's rate from the rules, `step` the miles it adds a day (reach.perDay
  // of the empty miles) after the first `hours` (bookNow.desperation.idleHours). The old line said only "and farther each day
  // the truck has no load".
  limitsEmptyMiWidens: (mi: string, widest: string, step: string, hours: number) => `It sends a truck up to ${mi} mi empty to a pickup. Once the truck has gone ${idleWords(hours)} without a load, that grows by ${step} mi a day, a little every hour, up to ${widest} mi. You can change the ${mi} in the dispatcher's form.`,
  // The writer's pass of 2026-12-09: a truck whose driver is due home runs home on its own (board.ts maybeReposition).
  limitsNoRunStays: "A truck with no load in reach stays where it is until you move it or its driver heads home.",
  // Page batch P5, S2: under the region's buttons when the truck stands farther from home (region.ts homeMiles) than the
  // region picked.
  limitsTruckOutside: (truck: number, mi: string, home: string) => `Truck ${truck} is ${mi} mi from ${home} now, outside this region. Until it's back inside, your dispatcher only takes loads that end closer to home.`,
  // Page batch P10, item 5: the heading leads with the rule's name, the form's label for it (limitsRegionLabel).
  limitsRegionAsk: "Home region: how far from home can it send the truck?",
  limitsRegionMi: (mi: string) => `${mi} mi`,
  limitsRegionAny: "Anywhere",
  // Under the region choices: the radius is road miles from the delivery town to the home hub's town (engine part 6), and a
  // load that ends nearer home is always allowed.
  limitsRegionNote: "This counts road miles from where a load delivers to your home hub. A load that brings the truck closer to home is always fine.",
  // Page batch P10, item 5: the heading leads with the rule's name, as the form's field does (floorLabel).
  limitsMarginAsk: "The floor: the least a load must pay",
  limitsMarginBreakEven: "Break-even",
  limitsMarginPlus: (pct: number) => `+${pct}%`,
  // The margin as a floor in a sentence (the truck card's line under the three): "break-even", "break-even +5%".
  limitsFloorWords: (pct: number) => (pct <= 0 ? "break-even" : `break-even +${pct}%`),
  // Page batch P4, U2. Under the sheet's floor buttons when the pick is over break-even: the floor eases as a truck
  // sits (bookNow.desperation: all the way after `idleH` hours idle; at home, halfway).
  limitsFloorEases: (idleH: number) => `It eases the longer a truck goes without a load, down to break-even after ${idleH === 24 ? "a day" : `${idleH} hours`}, and when its driver has been away from home a long time. At home, it eases half as much.`,
  // Beside a floor shown under the owner's pick (`yours`, the pick's percent over break-even) when no part of the ease is
  // above 0 (the fallback; the floor then reads under the pick only by rounding): the pick, as the owner set it.
  limitsFloorYours: (yours: number) => `+${yours}% as you set it`,
  // Page batch P4b, item 2: beside a floor eased under the owner's pick, what eased it (standingOrders.ts
  // desperationParts, the larger part): `cause` is easedNoLoad or easedAway; `home`: at home the ease is halved.
  // Page batch P23, item 4: `under`, the floor shown stands under break-even (dispatcher.limits.readersFloor: the cheap way
  // out ticked, a load into a busier market, truckSits.ts truckFloor), said after the cause, as floorUnderBreakEven says it.
  // Page batch P91: `under` may be the words for what took it under break-even (haulwords.ts underCause), said in their place.
  limitsFloorEased: (yours: number, cause: string, home: boolean, under: boolean | string = false) =>
    `eased from your +${yours}%: ${cause}${home ? ", half as much at home" : ""}${under ? `; ${under === true ? "under break-even with Cheap way out on" : under}` : ""}`,
  // Page batch P23, item 4: a floor the cheap way out has eased under break-even, never called "break-even": in a bracket
  // beside its rate, and in a sentence as its rate with these words (floorCheapOut).
  floorUnderBreakEven: "under break-even with Cheap way out on",
  // Page batch P91: `why`, the words for what took it under break-even (haulwords.ts underCause), where given.
  floorCheapOut: (rate: string, why: string | null = null) => `${rate}/mi, ${why ?? "under break-even with Cheap way out on"}`,
  // The hours without a load, as the idle card words them ("2 d 8 h").
  easedNoLoad: (time: string) => `no load for ${time}`,
  // The driver's days away from home ("16 days").
  easedAway: (days: string) => `the driver has been out ${days}`,
  limitsCheapOut: "Cheap way out to a busier market",
  // Beside the tick: the most one load can lose (limitsui.ts cheapOutLossFd: cheapOutShare under the truck's break-even
  // on an 800-mile load) and when the rule applies (bookNow.desperation: idle time or the driver's days from home; the
  // load to a busier market is in the tick's own label).
  limitsCheapOutLoss: (fd: string, miles: string) => `It can lose up to ${fd} FD on a ${miles}-mile load, but only when its driver has been away a long time or the truck has sat.`,
  // The empty-run order's hint (ruling 3 of 2026-12-08, dispatcher.limits.repositionPays), under its row in the dispatcher's
  // form (More rules). The producer's decision of 2026-12-08: no empty run by default, so the switch-on sheet has no tick.
  // `share`: the cash cap in words (cashShareWords), null with no cap.
  limitsRunHint: (share: string | null, afterRun = true) => `It only goes where a load pays this truck${afterRun ? " even after the run" : ""}, ${share ? `never for more than ${share} of your cash, ` : ""}and it tells you first.`,
  // The switch-on sheet, in place of the tick: what a truck with nothing in reach does instead. `times`: reachTimes of the
  // reach's cap, null with the reach rule off (the truck waits).
  // Page batch P2, G4: `widest`, the most miles it ever looks (the reach's cap in miles counted); null with `owner`, the
  // empty miles set, when they are never widened. Each form says a driver due home still heads home (limitsNoRunStays).
  limitsNoRun: (widest: string | null, owner: string | null) =>
    widest
      ? `A truck with no load in reach stays where it is until you move it or its driver heads home. Each day it sits, your dispatcher looks farther for a load, up to ${widest} mi empty.`
      : owner === ZERO_MI
        ? // Page batch P12, item 4: at 0 it never looks past where the truck stands.
          `If there's no load ${STANDS}, the truck stays there until you move it or its driver heads home. Your dispatcher doesn't look any farther while it sits.`
        : owner
        ? `A truck with no load in reach stays where it is until you move it or its driver heads home. Your dispatcher keeps looking ${owner} mi out for a load.`
        : "A truck with no load in reach stays where it is until a load turns up, you move it or its driver heads home.",
  cashShareWords: (x: number) => (Math.abs(x - 0.1) < 1e-9 ? "a tenth" : Math.abs(x - 0.05) < 1e-9 ? "a twentieth" : Math.abs(x - 0.2) < 1e-9 ? "a fifth" : Math.abs(x - 0.25) < 1e-9 ? "a quarter" : Math.abs(x - 0.5) < 1e-9 ? "half" : `${Math.round(x * 100)}%`),
  // The dispatcher's form under More rules, the same order: the tick, [rounds], [miles]; unticked, the line under it.
  runFormLead: "Run an idle truck empty to a better market after",
  runFormRounds: "bidding rounds with no load, up to",
  runFormOff: "When this is off, a truck with no load stays where it is, and its card offers you the run.",
  limitsGo: "Let it bid",
  limitsNotNow: "Not now",
  limitsSaved: "Dispatcher on, inside your limits",
  // The dispatcher's form under More rules (Dispatcher.tsx): the region's label.
  limitsRegionLabel: "Home region",
  // Under the floor in the form, with the switch on (in place of floorRelaxes): it eases to break-even, never under it
  // unless the cheap way out is ticked. `cash` (dispatcher.limits.cashFloor, a truck its owner drives with the owner's pay
  // kept by the company): after the same hours such a truck takes any load that adds cash, in the desk's basis line's
  // words (copy-haul.ts HAUL.basisSat).
  floorRelaxesLimits: (idleH: number, awayFrom: number, awayTo: number, cash = false) =>
    `It eases as the truck needs to move: down to break-even by the time the truck has gone ${idleH} hours with no load, or as its driver goes from ${awayFrom} to ${awayTo} days away from home. At home, it only eases halfway. ${cash ? `A truck you drive yourself goes further: after ${idleH} hours with no load, it takes any load that adds cash. That means fuel, tolls and wear are covered, and your own pay isn't counted. Otherwise, it never goes under break-even unless you turn on Cheap way out.` : "It never goes under break-even unless you turn on Cheap way out."}`,
  limitsWhereWithin: (mi: string, home: string) => `within ${mi} mi of ${home}, or nearer home`,
  limitsWhereAnywhere: "anywhere",
  // In nextLoadsInstead's "loads that end …" for a truck whose driver is due home (limitsui.ts insteadLine).
  limitsWhereHome: "nearer home (the driver is due home)",
  // The truck card's "Next load" (Q1's rule 8; the director's ruling 4 of 2026-12-08): one card, the other two under a
  // fold. `nextPick` is why the card is there: the best a day among the loads the dispatcher would also bid on, the best
  // with what the destination's reloads are worth, the best toward home, or the next best a day (no label twice).
  nextLoadsTitle: "Next load",
  nextPick: { best: "Most profit per day", reload: "Best with the reload", home: "Toward home", next: "Another good day's profit" } as Record<"best" | "reload" | "home" | "next", string>,
  // The lane with states ("Cedar Rapids, IA → Billings, MT"), then its empty and loaded miles.
  nextCardLane: (from: string, to: string) => `${from} → ${to}`,
  nextCardMiles: (empty: string, loaded: string) => `${empty} mi empty · ${loaded} mi loaded`,
  // Page batch P17, item 2(d): "about": the arrival is the planner's (windows.ts canMake, from freeOf for a truck on a job:
  // its dwell at its longest), so the truck is often there sooner. Shown at a Book now that read "Pick up Tue 12:42".
  nextCardWhen: (pickup: string, deliverBy: string) => `Pick up about ${pickup} · Deliver by ${deliverBy}`,
  // Page batch P2, G5: loading starts later than the truck arrives (the load not ready yet, or the dock shut): it waits.
  // Page batch P17, item 2(d): "about", as nextCardWhen.
  nextCardWhenWaits: (arrive: string, loads: string, deliverBy: string) => `Arrives about ${arrive}, waits until ${loads} to load · Deliver by ${deliverBy}`,
  // A load not ready today, for an idle truck: when it is ready, and (with the dispatcher bidding) that it bids on it only
  // from that day (the bid loop offers an idle truck only loads ready today).
  // `bids`: the dispatcher bids on loads now and would take this one (page batch P4, L4: a load it won't take says only when).
  // Page batch P19, item 2: `ahead`, the days dispatcher.limits.readyAheadDays reads ahead (from the day before, at 1).
  nextCardNotReady: (ready: string, bids: boolean, ahead = 0, first = false) =>
    first && bids
      ? // Page batch P20, item 3 (ruling 1 rule 5): with Book now first the look reads it from the same day the bids do, so
        // until then it is the owner's; Book now holds it and the truck waits at the pickup (windows.ts canMake).
        `It's ready ${ready}, past ${ahead <= 0 ? "today" : ahead === 1 ? "tomorrow" : `the next ${ahead} days`}, so your dispatcher won't book or bid on it until ${ahead <= 0 ? "that day" : ahead === 1 ? "the day before" : `${ahead} days before`}. Until then, you can book it yourself. Book now holds it, and the truck waits at the pickup.`
      : `It's not ready until ${ready}${bids ? `, and your dispatcher won't bid on it until ${ahead <= 0 ? "that day" : ahead === 1 ? "the day before" : `${ahead} days before`}` : ""}.`,
  // `net`: the board's profit at book-now (the chip's figure).
  // Page batch P9, item 4 (the truck card's Next load): "+4,836 a day" beside the profit read as daily income, so the line
  // gives the time the job takes in its place, the span its rank is worked out over (limitsui.ts nextTakes: from when the
  // truck is free to its delivery), "7 h" or "3 d 3 h". The old line was `Profit ${net} · ${perDay} a day`.
  // The writer's pass of 2026-12-21: `dock`, when unloading starts where the receiver's hours keep the truck waiting past the
  // arrival the time is counted to (limitsui.ts NextCard.unloadT).
  nextCardNet: (net: string, takes: string, dock: string | null = null) => `Profit ${net} · takes about ${takes}${dock ? `, then waits for the dock: unloads ${dock}` : ""}`,
  // A truck its owner drives: the owner's pay as the driver on the load's empty and loaded miles.
  nextCardYourPay: (fd: string) => `Your pay as the driver ${fd}`,
  // Page batch P9, item 3 (the truck card's Next load, under the profit and your pay): on a truck whose lease holds a share
  // of each load toward a truck of the owner's own, what it holds of this load (the load sheet's own figure, sitsui.ts
  // heldOf) and that share of what the load pays (`pct`, "30%"). No line when nothing is held.
  nextCardHeld: (fd: string, pct: string) => `${fd} of what it pays (${pct}) is held toward your own truck. It's still yours (see Money).`,
  // Where the load leaves the truck: the destination's loads per truck.
  nextCardLeaves: (place: string, ratio: string) => `Leaves you in ${place}: ${ratio} loads there per truck`,
  // A card outside the dispatcher's limits: the first limit that stops it, in this order (region, empty miles, floor).
  nextWontRegion: (mi: string, home: string, region: string) => `Your dispatcher won't take it: it ends ${mi} mi from ${home}, and your home region stops at ${region} mi.`,
  // Page batch P12, item 4: at 0, it takes only loads that start where the truck stands.
  // Page batch P20, item 3: `pays`, with Book now first, the card's profit at Book now: the owner's to book.
  nextWontEmpty: (mi: string, now: string, pays: string | null = null) =>
    pays !== null
      ? now === ZERO_MI
        ? `Book now pays ${pays}, but it's ${mi} mi empty to the pickup, and your dispatcher only takes loads that start ${STANDS}. Book it yourself.`
        : `Book now pays ${pays}, but it's ${mi} mi empty to the pickup, past the ${now} mi your dispatcher looks right now. Book it yourself.`
      : now === ZERO_MI
        ? `Your dispatcher won't take it: it's ${mi} mi empty to the pickup, and it only takes loads that start ${STANDS}.`
        : `Your dispatcher won't take it: it's ${mi} mi empty to the pickup, past the ${now} mi it looks out right now.`,
  // Page batch P2, G5: the driver's home rules hold it (`none`: due home and at home, nothing leaves).
  // Page batch P15, item 10: due home, with when the days out count from 0 again (`radius`: map.nearbyRadiusMi, labor.ts
  // dailyDrivers: any day's end the truck stands idle, parked or in the shop that near home, days off or not).
  // `run`: the truck is still running home empty, so the driver is not home yet.
  nextWontHome: (none: boolean, radius: string | null = null, run = false) =>
    none ? (run ? "Your dispatcher won't take it: the driver starts days off when this run ends at home, so the truck doesn't leave until they're over." : "Your dispatcher won't take it: the driver is home and due for days off, so the truck doesn't leave until they're over.") : `Your dispatcher won't take it: the driver is due home, so it only takes loads toward home.${radius ? ` ${homeCountAgain(radius)}` : ""}`,
  // `yours`: limitsFloorEased (limitsui.ts easedYours) when the floor shown is eased under the owner's pick (page batches P4, P4b).
  // Page batch P14, item 3: "won't book it" in place of "won't take it: Book now pays": the page reads this only where the
  // engine's answer does not read the load now, so the dispatcher may yet bid on it (limitsui.ts nextMarkLine).
  // Page batch P25, item 2: `wait`, the wait at the pickup the look adds to the floor for a load ready on a later day.
  // The writer's pass of 2026-12-21: with a wait, the sum first (underNeed), never "3.01, under your floor of 2.94, plus 0.62".
  nextWontFloor: (rate: string, floor: string, yours: string | null = null, wait: string | null = null) => `Your dispatcher won't book it at ${rate} a mile${underNeed(floor, yours, wait)}.`,
  // Page batch P14, item 3 (ui/LimitsUI.tsx NextLoadCard, limitsui.ts nextBidLine): a load the engine's answer bids on at
  // the next round: the rate (`rate`), the round's day and time (`when`) and the page's profit at that rate (`profit`), and
  // that it has to win; first, where Book now is under the floor the bid came from, `under` (nextWontBook).
  // `about`: the rate is priced from what loads usually clear near, which moves with every load booked before the round.
  nextBidsAt: (rate: string, when: string, profit: string, under: string | null, about = false) =>
    under
      ? `${under} Leave it and it bids ${about ? "about " : ""}${rate} at ${when}, about ${profit} if it wins.`
      : `Leave it and your dispatcher bids ${about ? "about " : ""}${rate} at ${when}, about ${profit} if it wins.`,
  // Page batch P18, item 7 (limitsui.ts nextBidLine): after the bid's line, where the bid is under the card's Book now; `more`,
  // Book now's profit on the card less the bid's.
  nextBookMore: (more: string) => `Book now makes ${more} more, and the load is yours right away. The bid could win it for less, or lose it.`,
  // Page batch P18, item 10 (windowsui.ts reachChip): a pickup the truck reaches after it closes, with the load's lane.
  cantPickupLoad: (truck: number, from: string, to: string, at: string, closes: string) => `Truck ${truck} can't make the ${from} → ${to} load: its pickup closes ${closes}, and the truck reaches ${from} ${at}.`,
  // Page batch P20, item 3 (limitsui.ts nextBidLine, with Book now first: standingOrders.ts priceLoad never bids under Book
  // now): `under`, Book now under the floor the bid came from, so the bid is the gamble for more; `raised`, the ask was raised
  // to the load's Book now; `about`, priced from what loads usually clear near (raised, "at least": that figure can move past
  // Book now before the round, and the ask is the larger).
  // Page batch P24, item 1: `under.wait`, the wait for a load ready on a later day added to the floor (plusWait).
  nextBidsFirst: (rate: string, when: string, profit: string, under: { rate: string; floor: string; wait?: string | null } | null, raised: boolean, about: boolean) =>
    under
      ? `Book now pays ${under.rate} a mile${underNeed(under.floor, null, under.wait ?? null)}${under.wait ? ". Your dispatcher won't book it." : ", so your dispatcher won't book it."} Leave it and it bids ${about ? "about " : ""}${rate} at ${when} to get more, about ${profit} if it wins.`
      : raised
        ? `Leave it and your dispatcher bids ${about ? "at least " : ""}${rate} at ${when}. That's the load's Book now, and it never bids under that. It's about ${profit} if it wins.`
        : `Leave it and your dispatcher bids ${about ? "about " : ""}${rate} at ${when}, no lower than its Book now, about ${profit} if it wins.`,
  // Page batch P20, item 3 (limitsui.ts nextLookLine): the next look for Book now (board.ts dispatcherWouldBook) books this
  // card's load, or another one, before the round.
  // Page batch P21: the first look that books, through the round's own; `eased`, the truck's floor at that look where it is
  // later than the next one (the floor eases with each hour the truck has no load, standingOrders.ts partsAt).
  // Page batch P24, item 1: `wait`, said beside the eased floor (plusWait).
  nextLookBooksThis: (when: string, eased: string | null = null, wait: string | null = null) =>
    `Leave it and your dispatcher books it at its Book now at ${when}${eased ? `, with ${overNeed(`your floor eased to ${eased} by then`, eased, wait)}` : ""}, unless another carrier books it first.`,
  nextLookBooksOther: (when: string, lane: string, eased: string | null = null, wait: string | null = null) =>
    `Leave it and your dispatcher books ${lane} at its Book now at ${when} instead${eased ? `, with ${overNeed(`your floor eased to ${eased} by then`, eased, wait)}` : ""}, not this one.`,
  // Page batch P20, item 3 (limitsui.ts lookLine): the truck card's line for the same. `atRound`, the look is the round's own
  // minute, run before its bids (board.ts lookBeforeRound); `rate`, its Book now; `floor`, the truck's floor it clears;
  // `profit`, the engine's profit at Book now (pricedAt), the figure its log gives; `skip`, the dispatch team may pass the
  // truck over (board.ts DispatcherBook mayBeSkipped: its coverage under all); `wait`, a load ready after the truck reaches
  // it (limitsui.ts readyWait), said only where there is no skip, to keep the line to six lines at a phone's width.
  // `lead`: false on the idle card (sitsui.ts sitFigure), where the line has no "Leave it". Page batch P21: `later`, the look
  // is later than the next one, so the floor it clears is the floor eased by then.
  // Page batch P22, item 1: where the line runs past six lines (a long lane), "before the bids" goes first, then the wait at
  // the pickup, with "eased to" and the skip's caution in fewer words.
  // Page batch P24, item 1: `plus`, the wait for a load ready on a later day that the Book now clears over the floor
  // (board.ts WouldBook readyWaitPerMile; plusWait), said after the floor; in the shortest form without "at the pickup".
  // Page batch P91: `how`, with dispatcher.limits.cashFloor or dispatcher.backhaul on: `cash` (the truck's floor on the cash
  // basis at the look, so `profit` is the load's cash figure: the held clause, HAUL.heldFig, or ""), said as the floor on cash
  // costs and what the load adds to cash; `rule` (a load the backhaul rule books, HAUL.lookRuleUnder), the truck's own floor
  // it is under in place of the floor it clears. Null: the line as before.
  lookBooks: (when: string, atRound: boolean, lane: string, rate: string, dh: string, floor: string, profit: string, skip: boolean, wait: string | null, lead = true, later = false, plus: string | null = null, how: { cash?: string; rule?: string } | null = null) => {
    const at = `${lead ? "Leave it: at" : "At"} ${when}`;
    const cash = how?.cash;
    const fig = cash !== undefined ? HAUL.lookCashAdds(profit, cash) : `about ${profit}`;
    const body = (over: string, short = false): string => `your dispatcher books ${lane} at Book now, ${rate}/mi, ${dh} mi empty, ${how?.rule ?? `over ${overNeed(`your ${over}`, floor, plus, short)}`}: ${fig} if no one books it first.`;
    const eased = later ? `floor${cash !== undefined ? " on cash costs" : ""}, eased to ${floor} by then` : cash !== undefined ? HAUL.lookCashFloor(floor) : `${floor} floor`;
    const tail = skip ? " It might skip this truck." : wait ? ` The truck waits about ${wait} there.` : "";
    const last = `${at} ${body(later ? `${floor} floor by then` : cash !== undefined ? HAUL.lookCashFloor(floor) : `${floor} floor`, true)}`;
    return firstFit(
      `${at}${atRound ? ", before the bids," : ""} ${body(eased)}${tail}`,
      `${at} ${body(eased)}${tail}`,
      `${last}${skip ? " It might skip this truck." : ""}`,
      `${last}${skip ? " It can skip this truck." : ""}`,
    );
  },
  // Page batch P20, item 3: a pickup that closes before the next round (`round`, its hour): with Book now under the truck's
  // floor (`floor`) the look won't book it; else no look books it before then as things stand. Page batch P21: said only where
  // no look before the pickup closes books it (limitsui.ts wouldBookOf), and `floor` is the truck's floor at the last look
  // before the close, the lowest it gets in time (`eased`, that look is later than the next one).
  // Page batch P25, item 2: `wait`, the wait at the pickup that look adds to the floor for a load ready on a later day.
  wontClosesFirst: (closes: string, round: string, floor: string | null, eased = false, wait: string | null = null) =>
    floor !== null
      ? wait
        ? `Its pickup closes ${closes}, before the ${round} round, and Book now is under the ${sumShown(floor, wait)} it needs: your floor of ${floor}${eased ? " (eased as far as it gets by then)" : ""} and ${wait} for the wait at the pickup. Your dispatcher won't book it.`
        : `Its pickup closes ${closes}, before the ${round} round, and Book now is under your floor of ${floor} for this load${eased ? ", eased as far as it gets by then" : ""}. Your dispatcher won't book it.`
      : `Its pickup closes ${closes}, before the ${round} round, and as things stand, your dispatcher won't book it before then.`,
  // Page batch P20, item 3 (change 2's second half): the time the truck misses by the engine's own test (windows.ts canMake):
  // when it would be there (`at`), how late (`late`), the time the planner needs (`need`: the close less
  // windows.planMarginMinutes, `margin`) and the close itself.
  wontCantMakeFirst: (why: "pickup" | "delivery", at: string, late: string, need: string, margin: string | null, close: string) =>
    why === "pickup"
      ? `Your dispatcher won't take it: the truck would reach the pickup around ${at}, ${late} late. The planner needs it there by ${need}${margin ? `, ${margin} before the pickup closes at ${close}` : ""}.`
      : `Your dispatcher won't take it: the truck would reach the receiver around ${at}, ${late} late. The planner needs it there by ${need}${margin ? `, ${margin} before the Deliver by time of ${close}` : ""}.`,
  // Page batch P24, item 1: `wait`, the wait for a load ready on a later day added to the floor (plusWait).
  nextWontBook: (rate: string, floor: string, wait: string | null = null) => `Your dispatcher won't book it at ${rate} a mile${underNeed(floor, null, wait)}.`,
  // Page batch P6, B1: the engine's own reason for a load in reach it places no bid on at the next round
  // (standingOrders.ts dispatcherWouldBid, NoBidWhy), after "Your dispatcher won't take it: " (nextWont).
  nextWont: (why: string) => `Your dispatcher won't take it: ${why}.`,
  // The floor over the most it may bid (`rate`: the load's ceiling, the engine's mostRate; `floor`: its floorRate).
  // Page batch P24, item 1: `wait`, the wait for a load ready on a later day added to the floor (plusWait).
  wontFloorMost: (rate: string, floor: string, yours: string | null = null, wait: string | null = null) => `it pays at most ${rate} a mile${underNeed(floor, yours, wait)}`,
  wontCloses: "its pickup closes before the next round",
  wontHome: "the driver is due home, so it only takes loads toward home",
  wontRegion: "it ends outside your home region",
  wontCantMake: "the truck can't make its pickup or delivery in time",
  wontOrder: "your bid orders don't cover it",
  wontOverCeiling: "your bid orders would ask over its ceiling",
  // brokerage.ownCarrierFloor and brokerage.playerCarrierFloor (brokerage.ts ownLoadBlock): a load your own brokerage or
  // another player's posted pays its carrier at least the lane's floor.
  wontOwnFloor: "a player's brokerage posted it, and the bid would be under the lane's floor, the least it has to pay you",
  // `max`: board.maxBidsPerTruckPerRound.
  wontPastBids: (max: number) => `it bids on at most ${max} ${max === 1 ? "load" : "loads"} per truck each round, and this one ranks lower`,
  // Not the dispatcher's to take at the next round (NotDispatchers); held for local carriers with when it opens (`opens`).
  wontNotDispatchers: (why: NotYours, opens: string | null = null): string =>
    ({
      local: `it's held for local carriers next round${opens ? `; open to everyone from ${opens}` : ""}`,
      released: "you released it",
      ownBrokerage: "your own brokerage posted it",
      vetting: "your authority doesn't pass its broker's vetting yet",
      // The owner sets no figure for this (Company.minBrokerCredit is the config's), so no "your floor".
      credit: "its broker's credit is too low",
      hot: "it's a hot load, and a solo driver can't make it",
      // The writer's pass of 2026-12-09: only that the load is tracked and the owner's hours rule keeps the dispatcher off it.
      tracking: "it's tracked, and your hours rule keeps your dispatcher off it",
    })[why],
  // The fold under the first card.
  nextMore: (n: number) => `${n} more ${n === 1 ? "load" : "loads"}`,
  nextCardBook: (rate: string) => `Book now · ${rate}/mi`,
  nextCardBid: (rate: string) => `Bid ${rate}/mi`,
  nextCardBidIn: (rate: string, hour: string) => `Bid in at ${rate}/mi. It clears at ${hour}.`,
  // `mi`: the dispatcher's empty miles now; `widened`: nextReachWidened when they have grown past the owner's figure.
  // `yours`: limitsFloorEased (limitsui.ts easedYours) when the floor now is eased under the owner's pick (page batches P4, P4b).
  // Page batch P12, item 4: at 0 empty miles, "only on loads that start where the truck stands" in place of "up to 0 mi empty".
  // Page batch P14, item 3: `other`, under a first card the round places no bid on: the round is for other loads.
  // Page batch P18, item 1: `byThen`, the reach at the round is wider than now (limitsui.ts roundWorld): "up to 360 mi empty by
  // then", with nextReachByThen in the brackets.
  // Page batch P22, item 1: where the rules run the line past six lines, first their brackets go (what eased the floor, why
  // the reach grows), then the rules: the line names the round and says the loads are within the dispatcher's rules (they
  // stand on its card and in the "Looking N mi out" line).
  nextLoadsInstead: (when: string, where: string, floor: string, mi: string, widened: string | null, yours: string | null = null, other = false, byThen = false) =>
    firstFit(
      `${other ? `Leave it and your dispatcher bids at ${when} on other loads, not this one: loads that end` : `Leave it, and your dispatcher bids at ${when} on loads that end`} ${where}, at ${floor} or better${yours ? ` (${yours})` : ""}, ${mi === ZERO_MI ? `and only if they start ${STANDS}` : `up to ${mi} mi empty${byThen ? " by then" : ""}${widened ? ` (${widened})` : ""}`}.`,
      // The rules without their brackets (the eased floor's cause, the reach's growth), then none.
      `${other ? `Leave it and your dispatcher bids at ${when} on other loads, not this one: loads that end` : `Leave it, and your dispatcher bids at ${when} on loads that end`} ${where}, at ${floor} or better, ${mi === ZERO_MI ? `and only if they start ${STANDS}` : `up to ${mi} mi empty${byThen ? " by then" : ""}`}.`,
      `${other ? `Leave it and your dispatcher bids at ${when} on other loads, not this one, within its rules` : `Leave it, and your dispatcher bids at ${when} on loads within its rules`}.`,
    ),
  // Page batch P15, item 1 (ui/LimitsUI.tsx NextLoads, limitsui.ts insteadLine): under a first card the next round places no
  // bid on, where the engine's answer reads that round for the truck (wouldBidOf, no skip), what the round holds as the board
  // stands. `rules`: insteadRules, the dispatcher's limits as nextLoadsInstead gives them. With no bid in the answer:
  // Page batch P16, item 1: `sits`, what follows if the round wins nothing (winNone): an idle truck sits; a truck on a job
  // sits once it is empty; an idle truck under a standing notice that runs (limitsui.ts noticeGoes) runs empty as the notice
  // line says, so no "may sit" here and the run is not said twice.
  // Page batch P22, item 1: "It bids on" the rules goes where it runs the line past six lines.
  // Page batch P24, item 2: `after`, the look after the round (winNone's): said in place of "the truck may sit".
  // Page batch P27, item 2: `look`, the next look for Book now before the round (limitsui.ts nextLookBefore: its minute and
  // the looks' step in hours), said first, so no booking at a look comes before the minutes the line names.
  insteadNoBid: (when: string, rules: string, sits: Sits = "idle", after = false, look: { at: string; every: number } | null = null) => {
    const tail = `${after && sits !== "runs" ? `; ${LOOK_AFTER}` : sits === "idle" ? ", so the truck might sit" : sits === "job" ? ", so the truck might sit once it's empty" : ""}.`;
    const lead = look
      ? `Leave it and your dispatcher checks every ${look.every} h from ${look.at} for a load to book at Book now. As things stand, it has no load to bid on at ${when}${tail}`
      : `If you leave it, your dispatcher has no load to bid on at ${when} as things stand${tail}`;
    return firstFit(`${lead} It bids on ${rules}.`, lead);
  },
  // With bids, none on this card's load: how many (`n`), and of those the page can price (`priced`), the one with the most
  // profit at its bid's rate (`top`: its lane, rate and the page's profit there, the card's own arithmetic). The truck takes
  // one load a round at most (board.ts clearRound), so the most is a ceiling, said as one. A bid the page can't price is
  // counted, never named; with none priced, the count alone.
  // Page batch P16, item 1(a): for a truck on a job too. `skip`, sitMayBeSkipped where the dispatch team may pass the truck
  // over; then the caution every form that names a bid ends on (winNone). `card`: false where no card stands above the line
  // (a truck on a job with nothing in reach that pays by the cards' test): no "other", no "not this one".
  // Page batch P24, item 2: `after`, as winNone's.
  insteadOtherBids: (when: string, n: number, priced: number, top: { lane: string; rate: string; profit: string } | null, rules: string, sits: Sits = "idle", skip: string | null = null, card = true, after = false) => {
    const loads = `${n === 1 ? "1" : n}${card ? " other" : ""} ${n === 1 ? "load" : "loads"}`;
    // Page batch P17, item 1(c): "as the board stands" cut; the caution at the end (winNone) now says how the board moves.
    const lead = `Leave it and your dispatcher bids at ${when} on ${loads}${card ? ", not this one" : ""}`;
    const most = priced < n ? `The best of the ${priced} on your board makes about` : "The best one makes about";
    // Page batch P17, item 1(c): "and can win one at most" moves into the caution (winNone).
    const head = !top ? `${lead}.` : n === 1 ? `${lead}: ${top.lane} at ${top.rate}/mi, about ${top.profit} if it wins.` : `${lead}. ${most} ${top.profit} (${top.lane} at ${top.rate}/mi).`;
    // Page batch P22, item 1: where the line runs past six lines, the limits go first, then the caution shortens.
    // Last, for a lane too long to fit, the most it can win without the lane and its rate.
    const bare = !top ? head : n === 1 ? `${lead}, about ${top.profit} if it wins.` : `${lead}. ${most} ${top.profit}.`;
    return firstFit(
      `${head} It takes ${rules}.${skip ? ` ${skip}` : ""} ${winNone(n, sits, false, after)}`,
      `${head}${skip ? ` ${skip}` : ""} ${winNone(n, sits, false, after)}`,
      `${head} ${shortCaution(n, skip !== null)}`,
      `${bare} ${shortCaution(n, skip !== null)}`,
    );
  },
  // Page batch P16, item 1(b) (ui/LimitsUI.tsx NextLoads, limitsui.ts insteadLine): under a first card whose load the round
  // bids on, whose own line (nextBidsAt) gives that bid and its profit: only what that line does not. `others`, the round's
  // other bids; `top`, the most one of them can win (otherBidsBest, the card's arithmetic), given only where it is more than
  // the card's; `priced`, how many of the others the page can price; then that it wins one load at most and may win none.
  // Page batch P24, item 2: `after`, as winNone's.
  insteadAlsoBids: (when: string, others: number, priced: number, top: { lane: string; rate: string; profit: string } | null, sits: Sits = "idle", skip: string | null = null, after = false) => {
    // Page batch P22, item 1: where the line runs past six lines, the caution shortens.
    const tail = (short: boolean): string => (short ? shortCaution(others + 1, skip !== null) : `${skip ? `${skip} ` : ""}${winNone(others + 1, sits, false, after)}`);
    // Page batch P17, item 1(c): "As the board stands" cut from both leads; the caution (winNone) says how the board moves.
    if (others === 0) return firstFit(`It's the only load it bids on at ${when}. ${tail(false)}`, `It's the only load it bids on at ${when}. ${tail(true)}`);
    const lead = `Your dispatcher also bids at ${when} on ${others === 1 ? "1 other load" : `${others} other loads`}`;
    const most = priced < others ? `The best of the ${priced} on your board makes about` : "The best one makes about";
    const more = !top ? "" : others === 1 ? `, which makes more if it wins: ${top.lane} at ${top.rate}/mi, about ${top.profit}` : `. ${most} ${top.profit} (${top.lane} at ${top.rate}/mi)`;
    // Page batch P17, item 1(c): "It can win one load at most." moves into the caution (winNone).
    // Last, for a lane too long to fit, the most one of them can win without the lane and its rate.
    const bare = !top ? "" : others === 1 ? `, which makes more if it wins: about ${top.profit}` : `. ${most} ${top.profit}`;
    return firstFit(`${lead}${more}. ${tail(false)}`, `${lead}${more}. ${tail(true)}`, `${lead}${bare}. ${tail(true)}`);
  },
  // Page batch P16, item 1(d): a truck on a job the engine's answer does not read yet (skip notFree, windows.ts dispatchPlan):
  // `hours`, windows.planAheadHoursHuman; `free`, when the truck is free by the engine's own figure (windows.ts freeOf);
  // `round`, the first round at or after `hours` before that, the first it can bid at as things stand.
  // The producer's amendment (page batch P16), under a truck's Next load cards where the round reads no load for the truck
  // (limitsui.ts insteadLine): its driver on days off or due home with the truck home (`left`, the days off left as the
  // truck's card counts them, null when no end is set), and any other skip (`when`, the round).
  // Page batch P18, item 8 (windowsui.ts daysOffClock): a driver's days off by the engine's clock, from 00:00 on the first to
  // 00:00 after the last; `left`, the days off from today to the end, today counted, once they have started (else null).
  daysOffClock: (days: number, from: string, to: string, left: number | null) =>
    `${days} ${days === 1 ? "day" : "days"} off, from ${from} to ${to}${left !== null ? `, ${left} ${left === 1 ? "day" : "days"} left` : ""}`,
  // The card's line on days off inside the home radius (windowsui.ts homeMarketLine), with daysOffClock's words.
  homeInMarketClock: (who: string, place: string, market: string, clock: string) => `${who} home (${place}, ${market} market): ${clock}.`,
  // The days-off form below with daysOffClock's words (`clock`) in place of the days left.
  // Page batch P22, item 1: "on" the rules goes where it runs the line past six lines (here and in insteadDaysOff).
  insteadDaysOffClock: (clock: string, rules: string) =>
    firstFit(
      `Leave it and your dispatcher won't bid for this truck while its driver is on days off (${clock}). After that, it bids again on ${rules}.`,
      `Leave it and your dispatcher won't bid for this truck while its driver is on days off (${clock}). After that, it bids again.`,
    ),
  // At home, the floor's away part names no count of days from home (limitsui.ts easedYours).
  easedAwayHome: "the driver's days on the road before coming home",
  insteadDaysOff: (left: number | null, rules: string) => {
    const lead = `Leave it and your dispatcher won't bid for this truck while its driver is on days off${left !== null ? ` (${left} ${left === 1 ? "day" : "days"} left)` : ""}. After that, it bids again`;
    return firstFit(`${lead} on ${rules}.`, `${lead}.`);
  },
  // Page batch P22, item 1: "When it bids" and the rules go where they run the line past six lines.
  insteadSkip: (when: string, rules: string) =>
    firstFit(`If you leave it, your dispatcher won't bid for this truck at ${when} as things stand. When it does bid, it bids on ${rules}.`, `If you leave it, your dispatcher won't bid for this truck at ${when} as things stand.`),
  // The producer's amendment: the truck's free time first, then the hours before it and the round by name, so "the next round
  // after that" never stands beside a free time later than the round.
  // Page batch P17, item 2(b): the free time is the planner's (windows.ts freeOf: dwell at its longest, a dock closing within
  // the margin counted shut), so the real one is often sooner; a breakdown, a closed pass or an inspection can make it later,
  // and the first round moves with it either way.
  // The producer's amendment to P17 (limitsui.ts notFreeLine; the Leave-it line of a truck on a job not yet planned): days
  // off are ordered and the job in hand ends inside the home radius, so they start at the delivery (labor.ts homeArrival)
  // and the round the line would name is no promise; a load booked ahead is hauled first (trips.ts setIdle, labor.dueHomePlan).
  // `days`: the days off; `round`: the first round it could bid at.
  insteadHomeOnDelivery: (days: number, round: string) =>
    `If you leave it, the ${days} days off already ordered start when this load delivers at home, unless a load is booked ahead first. Your dispatcher bids at ${round} only if it hasn't delivered by then, and not during the days off.`,
  // The same once the round reads no load for the truck (it is inside the home radius, still running): no bid until they end.
  insteadHomeRunEnds: (days: number) =>
    `If you leave it, the ${days} days off already ordered start when this run gets home, unless a load is booked ahead first. Your dispatcher won't bid for this truck until the days off end.`,
  // Page batch P28, item 4: the same for a truck whose load ends at home, where the round reads it at home (labor.dueHomePlan:
  // a due driver at home gets no bid): no bid until the days off end.
  insteadHomeDeliveryEnds: (days: number) =>
    `If you leave it, the ${days} days off already ordered start when this load delivers at home, unless a load is booked ahead first. Your dispatcher won't bid for this truck until the days off end.`,
  // The same for a truck running home empty (it holds no load): the days off start when it arrives.
  insteadHomeOnArrival: (days: number, round: string) =>
    `If you leave it, the ${days} days off already ordered start when this run gets home, unless a load is booked ahead first. Your dispatcher bids at ${round} only if the truck isn't home by then, and not during the days off.`,
  // Page batch P18, item 3 (limitsui.ts homeRunLine): days off ordered (a seated driver's wantsHome, set by the owner's order
  // or by the home-time rule when due, so "due home"), the truck idle or free outside the home radius. `bids`,
  // homeRunBids or null; `run`, homeRunNoBid, homeRunIfNone or homeRunJob; `days`, the days off; `lead`, false on the idle
  // card, where the line has no "Leave it".
  // Page batch P22, item 1: `short`, the same in fewer words (homeRunBids with no best, homeRunJob with no place), said where
  // the line runs past six lines.
  // Page batch P28, item 4: `post`, the minute the run's notice is posted (labor.homeRun.noticeRounds), where it is still to
  // come; dropped before the short form where the line runs past six lines.
  homeRunInstead: (bids: string | null, run: string, days: number, lead = true, short: { bids: string | null; run: string } | null = null, post: string | null = null) => {
    const form = (b: string | null, r: string, p: string | null): string => `${lead ? "The driver is due home. Leave it and your dispatcher bids only on loads toward home" : "Its driver is due home, so your dispatcher bids only on loads toward home"}${b ? `: ${b}` : ""}. ${r}${p ? ` The run is posted at ${p}.` : ""} Then ${days} days off.`;
    return short ? firstFit(form(bids, run, post), form(bids, run, null), form(short.bids, short.run, post), form(short.bids, short.run, null)) : firstFit(form(bids, run, post), form(bids, run, null));
  },
  // The round's bids toward home (`n`), and the most one of them makes if it wins (`best`, the card's arithmetic).
  homeRunBids: (when: string, n: number, best: string | null) => `at ${when} on ${n === 1 ? "1 load" : `${n} loads`}${best ? `, ${n === 1 ? "about" : "the best about"} ${best} if it wins` : ""}`,
  // An idle truck with no load toward home to bid on at the round (`when`): the run at that round (`first`), or at `runAt`.
  homeRunNoBid: (when: string, first: boolean, runAt: string, mi: string, fd: string) =>
    first ? `There are none to bid on at ${when}, so the truck runs home empty then: ${mi} mi, about ${fd} FD.` : `There are none to bid on at ${when}. If it gets none by ${runAt}, the truck runs home empty then: ${mi} mi, about ${fd} FD.`,
  homeRunIfNone: (first: boolean, runAt: string, mi: string, fd: string) =>
    first ? `If it wins none, the truck runs home empty then: ${mi} mi, about ${fd} FD.` : `If it gets none by ${runAt}, the truck runs home empty then: ${mi} mi, about ${fd} FD.`,
  // A truck on a job, free at `from`: the first round after it is empty, or the `rounds`th; `runAt` reads "about".
  // Page batch P22, item 1: `from` null, the place unnamed (homeRunInstead's short form).
  homeRunJob: (from: string | null, first: boolean, runAt: string, rounds: number, mi: string, fd: string) =>
    first
      ? `If it gets none, the truck runs home empty${from ? ` from ${from}` : ""} at the first round after it's empty, about ${runAt}: ${mi} mi, about ${fd} FD.`
      : `If it gets none, the truck ${from ? `waits at ${from} and ` : ""}runs home empty at the ${ordinal(rounds)} round after it's empty, about ${runAt}: ${mi} mi, about ${fd} FD.`,
  // Page batch P18, item 5 (rolling.ts holdWords): a truck stopped on the road. Page batch P19, item 4: by the engine's own
  // record of the stop (dispatcherLimits.ts stopOf: its cause, the town it stands nearest, when it began and when it is
  // expected to end); without one (dispatcher.limits.record off), the hours left the engine holds (Truck.breakdownMin).
  holdWords: (cause: "breakdown" | "weather" | "inspection" | "outOfService" | "police", town: string, end: string) =>
    `${cause === "breakdown" ? "broken down" : cause === "weather" ? "held by weather" : cause === "inspection" ? "driver out of service" : cause === "outOfService" ? "out of service" : "stopped for the police report"} near ${town}, moves about ${end}`,
  holdWordsHours: (hours: number) => `stopped, about ${hours} h`,
  // The idle card's reason for the same (logic.tsx whySits).
  holdWhy: (cause: "breakdown" | "weather" | "inspection" | "outOfService" | "police", town: string, since: string, end: string) =>
    cause === "breakdown"
      ? `It broke down near ${town} at ${since}. The tow and repair should be done about ${end}.`
      : cause === "weather"
        ? `Weather has held it near ${town} since ${since}. The pass should open about ${end}.`
        : cause === "inspection"
          ? `An inspection near ${town} at ${since} put the driver out of service for being over hours. The truck moves again about ${end}.`
          : cause === "outOfService"
            ? `An inspection near ${town} at ${since} put the truck out of service. Its defects should be repaired about ${end}.`
            : `It stopped near ${town} at ${since} for the police report on the stolen load. It moves again about ${end}.`,
  holdWhyHours: (hours: number) => `It's stopped. It can move again in about ${hours} h.`,
  // Page batch P18, item 3: the idle card's line with days off ordered and the truck outside the home radius (sitsui.ts
  // sitFigure): the round it runs home empty at as things stand (`when`), unless a load toward home is won first.
  sitHomeRun: (when: string, mi: string, fd: string) => `Its driver is due home. Unless the truck wins a load toward home first, it runs home empty at ${when}: ${mi} mi, about ${fd} FD.`,
  // Page batch P18, item 10: the 12 hours are when the bidding may start and the round when it first bids, so the two do not
  // read as one time.
  // Page batch P22, item 1: "It bids on" the rules goes where it runs the line past six lines. Item 2: `look`, with Book now
  // first and an order to book (lookAhead), the looks book for a truck planned ahead too (board.ts lookPick, windows.ts
  // dispatchPlan): from the first look in the planning window (`first`, on the grid of bookNow.autoEveryHours, `every`), a
  // load whose Book now is at least the truck's floor (`margin`, the order's own margin over it, or null at none), booked at
  // its Book now; the rounds' bids, from `round`, ask more (standingOrders.ts priceLoad never bids under Book now).
  insteadNotFree: (hours: number, free: string, round: string, rules: string, look: NotFreeLook | null = null) => {
    const lead = `The truck is free about ${free}, often sooner.`;
    if (look) return firstFit(`${lead} ${lookAheadWords(look, round)}`, `${lead} ${lookAheadWords(look, round, "mid")}`, `${lead} ${lookAheadWords(look, round, true)}`);
    return firstFit(
      `${lead} Leave it and your dispatcher bids from ${hours} h before that, first at ${round}, give or take a round. It bids on ${rules}. It might win none.`,
      `${lead} Leave it and your dispatcher bids from ${hours} h before that, first at ${round}, give or take a round. It might win none.`,
    );
  },
  // Page batch P20, item 5 (windows.planFromUsual; windows.ts freeTimesOf, dispatchPlan): the usual free time (`usual`, the
  // dwells and a missed slot's wait at the middle of their ranges), the latest where it is an hour or more later (`latest`,
  // freeOf's: the late time the planner holds the next load to, so its next load must fit it; the truck can run later),
  // and when the dispatcher starts on it (`hours` before the usual time; `round`, the first round from then). Six lines at a phone's width with the shortest rules.
  // Page batch P22, items 1 and 2: as insteadNotFree.
  insteadNotFreeUsual: (usual: string, latest: string | null, hours: number, round: string, rules: string, look: NotFreeLook | null = null) => {
    // Page batch P23, item 5: the late time is the one the dispatcher plans for (each dock's time at its longest), never
    // said as a time the truck cannot pass.
    const lead = (fit: boolean): string => `It's usually free about ${usual}${latest ? (fit ? `, but its next load must still work from ${latest}` : `, planned as late as ${latest}`) : ""}.`;
    // With the looks, where the line runs past six lines: the looks in fewer words, then the latest time without its reason.
    if (look) return firstFit(`${lead(true)} ${lookAheadWords(look, round)}`, `${lead(true)} ${lookAheadWords(look, round, "mid")}`, `${lead(true)} ${lookAheadWords(look, round, true)}`, `${lead(false)} ${lookAheadWords(look, round, true)}`, `${lead(false)} ${lookAheadWords(look, round, "tight")}`);
    return firstFit(
      `${lead(true)} Leave it and your dispatcher bids from ${hours} h before ${latest ? "the usual time" : "that"} (first at ${round} for now) on ${rules}. It might win none.`,
      `${lead(true)} Leave it and bids start ${hours} h before ${latest ? "the usual time" : "that"} (first at ${round} for now) on ${rules}. It might win none.`,
      `${lead(true)} Leave it and bids start ${hours} h before ${latest ? "the usual time" : "that"} (${round} for now) on ${rules}. It might win none.`,
      `${lead(true)} Leave it and your dispatcher bids from ${hours} h before ${latest ? "the usual time" : "that"}, first at ${round} as things stand. It might win none.`,
    );
  },
  // freeCounts with windows.planFromUsual: the usual time counts the dock time at the middle of its range.
  freeCountsUsual: (usual: string, eta: string) => `The truck is usually free about ${usual}, later than its ${eta} ETA. That counts the dock time and any wait for the receiver's hours or appointment.`,
  // Its own line under it (limitsui.ts freeCountsLine), where the free time is over 6 hours past the strip's ETA: what the
  // planner counts that the ETA does not (windows.ts freeOf: Run.receive, unloadDwell at its longest, dockOpen and the
  // slot); the strip's ETA (rolling.ts deliveryEtaMin) is the arrival, with the nights off but neither.
  freeCounts: (free: string, eta: string) => `The truck is free about ${free}, later than its ${eta} ETA. That counts the longest dock time and any wait for the receiver's hours or appointment.`,
  insteadRules: (where: string, floor: string, mi: string, widened: string | null, yours: string | null = null, byThen = false) =>
    `loads that end ${where}, at ${floor} or better${yours ? ` (${yours})` : ""}, ${mi === ZERO_MI ? `and only if they start ${STANDS}` : `up to ${mi} mi empty${byThen ? " by then" : ""}${widened ? ` (${widened})` : ""}`}`,
  nextReachWidened: (yours: string) => `${yours} mi in your dispatcher's rules, widened while it sits`,
  // Page batch P18, item 1: the reach the round will use where it is wider than now (dispatcherLimits.ts reachMult: it grows
  // once the truck has had no load for bookNow.desperation.idleHours, `hours`): the owner's figure and why it grows.
  nextReachByThen: (yours: string, hours: number) => `your ${yours} mi, wider after ${idleWords(hours)} with no load`,
  // Page batch P18, item 1: the floor's easing (limitsFloorEased) as it will stand at the round, where it eases more by then.
  easedByThen: (eased: string) => `${eased} by then`,
  nextLoadsOff: "Your dispatcher is off, so the truck waits.",
  nextBookedBy: (byYou: boolean, from: string, to: string, fd: string) => `Next load, booked by ${byYou ? "you" : "your dispatcher"}: ${from} → ${to}. Releasing it now costs ${fd} FD.`,
  // Julia, the first time a truck's next slot is open with its card showing (walkthrough.ts nextThreeLine). It
  // shows with the dispatcher on or off, so it points at the line under the cards rather than promising the dispatcher.
  iuliiaNextThree: "This is the best load your truck can make without losing money. Any others are one tap below. If your dispatcher wouldn't take a load, its card says so. Pick one, or read the line underneath to see what happens if you don't. Choosing is the fun part.",
  // "What the dispatcher did" on the dispatcher's panel (rule 6's log, newest first). `when` is a day and time.
  didTitle: "What the dispatcher did",
  didNone: "Nothing yet.",
  didALoad: "a load",
  didBid: (when: string, truck: number, lane: string, rate: string, result: string, past: string) => `${when} · Truck ${truck} bid ${lane} at ${rate}/mi${past}: ${result}`,
  didWon: (net: string) => `won, profit about ${net} FD`,
  didLost: "lost",
  // Page batch P4, L7: a lost bid whose entry keeps no winner. The load stayed open at that round: no carrier took
  // it; or the same truck won another of its bids at that round.
  didLostOpen: "lost, no carrier took the load this round",
  didLostWonOther: "lost, the truck won another load this round",
  // Page batch P15, item 5 (limitsui.ts didLines): after a won line, the bids of the same truck and round lost only because
  // of the win, which no longer get lines of their own. `n`, how many lines were folded.
  // Page batch P16, item 10(b): only what was folded, said as what happened to it: the round clears a truck's bids best first
  // and a truck takes one load (board.ts clearRound, truckTaken), so its other bids that round were dropped when this one won.
  // A bid lost to a named carrier keeps its own line and is not counted here.
  // Page batch P18, item 11: a won round that also holds bids lost to other carriers (their own lines, as P15 keeps them):
  // one account on the won line, how many bids the round placed for the truck, how many the win dropped (`dropped`) and how
  // many other carriers won (`lost`).
  // Page batch P22, item 4: the bids the win dropped are folded into this count and have no line (P15's fold, limitsui.ts
  // didLines alsoRan); only the bids lost to other carriers have their own lines, and the account says so of them alone.
  didRoundAccount: (dropped: number, lost: number) =>
    ` (${dropped + lost + 1} bids this round: this one won, ${dropped > 0 ? `${dropped} ${dropped === 1 ? "was" : "were"} dropped when it did, ` : ""}and ${lost === 1 ? "1 lost to another carrier and has its own line" : `${lost} lost to other carriers and have their own lines`})`,
  didAlsoBid: (n: number) => ` (${n === 1 ? "its bid on 1 other load was" : `its bids on ${n} other loads were`} dropped when this one won)`,
  // Page batch P15, item 5 (ui/LimitsUI.tsx DispatcherDid): the closed fold with the next ten lines, newest first.
  didEarlier: "Earlier",
  // Page batch P16, item 10(d): `mine`, this bid's rate where the winner bid more (dearerWon): the award rule in plain words
  // (standingOrders.ts scoreBid: the rate, the carrier's reputation, its empty miles to the pickup, its home edge there),
  // then what gave the winner the most (`why`, lostBeat, board.ts lostBidWhy).
  didLostTo: (who: string, rate: string, why: string | null = null, mine: string | null = null) =>
    mine ? `lost to ${who} at ${rate}/mi, above your ${mine}${dearerWon(why)}` : `lost to ${who} at ${rate}/mi${why ? ` ${why}` : ""}`,
  // Page batch P14, item 2: after a lost bid's result in the log, when its entry says the floor set the rate (atFloor).
  didAtFloor: ". Your bid was your floor for that load.",
  // Page batch P15, item 4: after a bid another carrier won at a lower rate whose entry says the floor did not set it (atFloor
  // false): what did (standingOrders.ts priceLoad: the bid order's ask, eased toward the floor as the truck waits and held to
  // the load's ceiling, so "priced from", not "at"). `clears`: the order that placed it prices from what loads usually clear
  // near ("Bid at what loads usually clear near, plus N %"). Page batch P17, round 2: as the page recorded the order at the
  // bid's first hour (limitsui.ts noteClauses).
  didOverFloor: (clears: boolean) =>
    clears ? ". Your bid was over your floor, based on what loads like it usually clear near. This one cleared lower." : ". Your bid was over your floor, priced from your bid order. This one cleared lower.",
  // Page batch P17, item 8(b) (limitsui.ts didLine): the same with no record of how the order priced (a reload, or an entry
  // older than the page's memory): the entry keeps the order's place, not how it priced.
  didOverFloorPlain: ". Your bid was over your floor. This one cleared lower.",
  // Page batch P22, item 4 (limitsui.ts didLine): the same where the entry says the ask was raised to the load's Book now
  // (raisedToBookNow: standingOrders.ts priceLoad never bids under Book now with dispatcher.limits.bookNowFirst): the Book
  // now set the ask, not the bid order's price.
  didOverFloorRaised: ". Your bid was raised to the load's Book now. This one cleared lower.",
  // Page batch P17, item 1(d) (limitsui.ts didLines): after a round's line for a truck whose Leave-it line the page showed
  // naming a load the round then placed no bid on: what became of it, as the page read it (`how`): booked by another carrier
  // between the reading and the round; held for local carriers again at the round (a first call's hold coming back, standing.ts
  // declineFirstCall); or gone from the board some other way, or seen too late to say.
  didGone: (lane: string, how: "booked" | "local" | "gone") =>
    ` The load it was going to bid on, ${lane}, ${how === "booked" ? "was booked by another carrier before the round" : how === "local" ? "went back to local carriers first as the round opened" : "was off the board by the round"}.`,
  didPending: "waiting for the round",
  // A bid's empty miles to its pickup, as the entry kept them.
  didEmptyMi: (mi: string) => `, ${mi} mi empty`,
  // Page batch P5, B3: after a won bid's empty miles when they are over the owner's own figure (`own`): how long the truck
  // had had no load at the bid. Page batch P8, item 4: `hours` is given only at a day or more (limitsui.ts pastOfEntry);
  // under a day it is null and the line falls to its form without hours.
  // Page batch P19, item 3: both figures are the entry's own (dispatcherLimits.ts Judged ownerMi and noLoadHours), and the
  // hours are the no-load clock the reach widens by, over an empty run too, so the line says "with no load", not "idle".
  didPastYours: (own: string, hours: string | null) => ` (past your ${own} mi${hours ? `, after ${hours} with no load` : ": your dispatcher looks farther by the hour while a truck has no load"})`,
  // The same on the truck card while it heads empty to that pickup, once, under its status (Page batch P8, item 4: `hours`
  // null under a day, as above).
  // Page batch P9, item 5: the widening in the reach line's words, "for each day with no load after the first"; it said
  // "looks farther each day a truck has no load".
  // Page batch P20, item 9 (the player's change 8): the reach grows by the hour (dispatcherLimits.ts reachMult: perDay of the
  // figure a day, read at the minute), so the words that said "each day" say "a day, added by the hour" wherever they stand
  // beside a figure: reachIdle, reachNoLoad, reachSheet, limitsEmptyMiWidens, didPastYours, wonPastYoursCard, guideEmptyMiReach.
  wonPastYoursCard: (mi: string, own: string, hours: string | null) =>
    `It's ${mi} mi empty to this pickup, past your ${own} mi. Your dispatcher looks farther by the hour after a truck's first day with no load${hours ? `, and this one had gone ${hours} without one` : ""}.`,
  // Page batch P6, B2: a round the dispatcher placed no bid for an idle truck (the engine's own entry, dispatcherLimits.ts
  // NoBidEntry), and why, by its cause; a run of such rounds keeps one line, at the latest round.
  // Page batch P18, item 3: the home rule's run home for days off as it set out. Page batch P19, item 3: from the engine's own
  // entry (a reposition with via "home": its empty miles and what it takes from cash, else its cost).
  didHomeRun: (when: string, truck: number, mi: string, fd: string) => `${when} · Truck ${truck} runs home empty for days off: ${mi} mi, about ${fd} FD.`,
  // Page batch P19, item 3: the run home posted ahead (labor.homeRun.noticeRounds; the notice entry with via "home" and step
  // "post"), in the words of the director's draft for its notice; and taken away (step "withdraw", why in noticeCause).
  didHomeRunPost: (when: string, truck: number, hub: string, at: string, mi: string, fd: string) =>
    `${when} · Truck ${truck} heads home to ${hub} for days off. Until ${at}, your dispatcher still takes a load that ends closer to home. If it finds none by then, the truck runs home empty: ${mi} mi, about ${fd} FD.`,
  didHomeRunOff: (when: string, truck: number, hub: string, cause: string) => `${when} · Truck ${truck} won't run home empty to ${hub}: ${cause}.`,
  // The writer's pass of 2026-12-21: the run home given up for a load the home rule let through (one that ends nearer home,
  // standingOrders.ts homeTakes): what changed and why, in one line.
  homeRunBooked: "your dispatcher booked it a load that ends closer to home, so the days off come after it",
  // The notice on the truck's cards (limitsui.ts noticeLine), the director's draft: the run home as posted, and the days off
  // the home rule gives (the homeTime order's restDays, else fatigue.resetDays).
  noticeHome: (hub: string, when: string, days: number, mi: string, fd: string) =>
    `This truck heads home to ${hub} for ${days} days off. Until ${when}, your dispatcher still takes a load that ends closer to home. With none by then, it runs home empty: ${mi} mi, about ${fd} FD.`,
  // Page batch P18, item 9 (limitsui.ts emptyRunWhy): with the empty-run order ticked and no run posted, why it plans none.
  // `k`, the order's idle rounds; `passed`, those gone by; `when`, the round it first looks. `mi`, the order's miles (null
  // for an order that names a hub).
  runWhyWaits: (k: number, passed: number, when: string) =>
    `No empty run is planned yet. Your empty-run order waits for ${k} ${k === 1 ? "round" : "rounds"} with no load, and ${passed} ${passed === 1 ? "has" : "have"} passed. It first checks at ${when}.`,
  // "As things stand": the page reads the board now; the order reads it at the round, after the round's new loads.
  runWhyHere: "No empty run is planned as things stand. A load within reach pays from where the truck is, so your order keeps it here.",
  // Page batch P19, item 3 (limitsui.ts emptyRunWhyLine): the reason the engine's record keeps for the round (NoRunWhy,
  // runWhy's words), read for the next round.
  runWhyMiss: (why: string) => `No empty run is planned as things stand: ${why}.`,
  // Why the empty-run order planned no run (dispatcherLimits.ts NoRunWhy, board.ts orderMiss), `past` for a round gone by:
  // `hub`, the market it read (its named market, the nearest starter market, or the nearest within its miles); `mi`, the
  // open-loads order's miles (null for an order that names a market); `share`, the cash cap in words.
  runWhy: (why: "paysHere" | "atStarter" | "atHub" | "noHub" | "closed" | "nothing" | "region" | "loads" | "cash", hub: string | null, mi: string | null, share: string | null, past: boolean): string => {
    const is = past ? "was" : "is";
    if (why === "paysHere") return past ? "a load within reach paid from where the truck was" : "a load within reach pays from where the truck is, so the order keeps it here";
    if (why === "atStarter") return `the truck ${is} already at a starter market`;
    if (why === "atHub") return `the truck ${is} already at ${hub ?? "the market it names"}`;
    if (why === "noHub") return `the market it names ${is}n't on the map`;
    // freight.openMap: the market it names hasn't opened yet; the map opens the next once the trucks fill the open ones.
    if (why === "closed") return `${hub ?? "the market it names"} ${is}n't open yet: the map opens the next city once the trucks fill the open ones`;
    if (why === "nothing") return mi ? `no other market ${is} within ${mi} mi` : `no other market ${is} in its reach`;
    // The market read: for the open-loads order, the nearest within its miles, none of which would do.
    const at = hub === null ? "the market it names " : mi ? `none within ${mi} mi ${past ? "worked" : "works"}; the nearest, ${hub}, ` : `${hub} `;
    if (why === "region") return `${at}${is} outside your home region`;
    if (why === "loads") return `${at}${past ? "had no load that paid" : "has no load that pays"} this truck after the cost of the run`;
    return `${at}${past ? "would have cost" : "would cost"} more than ${share ? `${share} of your cash` : "your cash allows"} to reach`;
  },
  // The log (limitsui.ts didLines): the engine's record of a round the order was due and planned no run, after that round's
  // no-bid line for the truck, or on its own line; a run of such rounds folds into one.
  didNoRunClause: (why: string) => `Your empty-run order planned no run: ${why}`,
  didNoRun: (when: string, truck: number, why: string) => `${when} · Truck ${truck}: your empty-run order planned no run: ${why}.`,
  didNoRunRun: (from: string, to: string, truck: number, n: number, why: string) => `${from} to ${to} · Truck ${truck}: your empty-run order planned no run, ${n} rounds: ${why}.`,
  // Page batch P19, item 3: `ahead`, a truck planned ahead on a job (the entry's Judged.ahead): no bid for its next load.
  // Page batch P20, item 5: `free`, a truck planned ahead's free time from the entry (Judged.freeT, the latest).
  didNoBid: (when: string, truck: number, why: string, ahead = false, free: { at: string; latest: boolean } | null = null) =>
    `${when} · Truck ${truck}: no bid${ahead ? ` for its next load${free ? `, ${free.latest ? `which must still work from ${free.at}` : `free about ${free.at}`}` : ""}` : ""}. ${why}.`,
  // Page batch P19, item 3: a run of rounds with no bid for a truck, folded (limitsui.ts foldRuns; the director's form): the
  // first and the last round's time, how many rounds, the cause; "nothing" with the oldest round's reach, then the newest's.
  didNoBidRun: (from: string, to: string, truck: number, n: number, why: string, ahead = false) => `${from} to ${to} · Truck ${truck}: no bid${ahead ? " for its next load" : ""}, ${n} rounds. ${why}.`,
  didNoBidNothingRun: (first: string, last: string) => `No load it can haul within ${first} mi empty, then ${last}`,
  // The load a no-bid entry names (dispatcherLimits.ts NamedLoad: the nearest held at its cause's stage), and for loads held
  // for local carriers the one that opens soonest and when.
  didNoBidNearest: (lane: string) => `; the nearest is ${lane}`,
  didNoBidOpens: (lane: string, opens: string) => `; ${lane} opens to everyone from ${opens}`,
  didNoBidNone: "No load for its trailer in reach",
  // Page batch P13, item 10, in place of didNoBidNone ("for its trailer" read as a trailer fault): the engine's "nothing"
  // (no load the truck can haul within the reach it used that round), worded as the card words its reach. `mi`: that reach
  // (the eased one, where it had eased; since page batch P19, item 3, the entry's own Judged.reachMi), null for an entry
  // that keeps none (the record off, or written before it was kept). At 0, only loads that start where the truck stands
  // were in reach.
  didNoBidNothing: (mi: string | null) =>
    mi === ZERO_MI ? `No load it can haul starts ${STANDS} (empty miles 0)` : mi === null ? "No load it can haul in reach" : `No load it can haul within ${mi} mi empty`,
  didNoBidSkipped: "Your dispatch team didn't get to it",
  // The load that came nearest: its lane ("Dallas, TX → Waco, TX", or didALoad), the most it could bid a mile (its ceiling)
  // and the floor.
  // Page batch P24, item 1: `waited`, the most it could bid is at or over the floor, so the wait for a load ready on a later
  // day (dispatcher.limits.readyWaitFloor) held it; the entry keeps no figure for the wait (dispatcherLimits.ts NoBidCause).
  // The writer's pass of 2026-12-21: which side of the floor it is on, in words ("paying at most 5.93/mi against 4.08/mi" read
  // as a load over the floor left for no reason).
  didNoBidFloorAt: (lane: string, most: string, floor: string, waited = false) =>
    waited
      ? `Closest to your floor: ${lane} pays at most ${most}/mi. That's over your floor of ${floor}/mi, but not once the wait at the pickup is added`
      : `Closest to your floor: ${lane} pays at most ${most}/mi, under your floor of ${floor}/mi`,
  didNoBidOrder: "Your bid orders don't cover any of the loads in reach",
  didNoBidOverCeiling: "Your bid orders would ask more than the loads' ceilings",
  didNoBidOwnFloor: "Players' brokerages posted the loads in reach, and your bids would be under the lane's floor, the least they have to pay you",
  didNoBidRegion: "The loads in reach end outside your home region",
  didNoBidCantMake: "The truck can't make the loads' pickups or deliveries in time",
  didNoBidHomeward: "Its driver is due home, so it takes only loads toward home",
  // sitHomeNone's words.
  didNoBidHomeNone: "Its driver is home and due days off",
  didNoBidCloses: "The pickups in reach close before the round",
  // Not the dispatcher's to take that round (NotDispatchers): `parts`, each didNoBidWhich, joined; `opens`: when those held
  // for local carriers open to everyone (the log passes null since page batch P19, item 3, and names the load that opens
  // soonest with didNoBidOpens, from the entry's NamedLoad).
  didNoBidNotYours: (parts: string[], opens: string | null) => `${parts.join("; ")}${opens ? `; open to everyone from ${opens}` : ""}`,
  didNoBidWhich: (why: NotYours, n: number): string => {
    const loads = n === 1 ? "1 load in reach" : `${n} loads in reach`;
    return {
      local: `${loads} held for local carriers`,
      released: `${loads} you released`,
      ownBrokerage: `${loads} your own brokerage posted`,
      vetting: `${loads} whose broker's vetting you don't pass yet`,
      credit: `${loads} whose broker's credit is too low`,
      hot: `${n === 1 ? "1 hot load" : `${n} hot loads`} in reach that a solo driver can't make`,
      tracking: `${n === 1 ? "1 tracked load" : `${n} tracked loads`} in reach that your hours rule keeps your dispatcher off`,
    }[why];
  },
  // What beat a lost bid when the winner bid more (the entry's lostTo.why; board.ts lostBidWhy), after "lost to X at Y/mi"
  // in the log and after "X won at Y" in the idle reason (sitLosing).
  lostBeat: { nearer: "with a truck closer to the pickup", record: "with a better record", home: "from its home market" } as Record<"nearer" | "record" | "home", string>,
  // Page batch P20, item 4 (limitsui.ts didLine): a booking at Book now with the entry's Book now and the truck's floor it
  // cleared (dispatcherLimits.ts DispatchLogEntry book: bookNow, floorRate). The entry keeps no empty miles.
  // Page batch P20, item 8 (ui/panels/Fleet.tsx CallOffHome; labor.ts homeOrderOf canCallOff, the call_off_home action):
  // the truck card's button and its confirm row. `due`: a seated driver is at or past the home rule's days out (homeOrderOf
  // due), so the home rule can order the days off again at a round the truck stands idle (board.ts maybeReposition, which
  // runs for idle trucks at each round and, with the dispatcher's bid order, sets the order again);
  // `running`: the truck is running home empty now, and runs on to the home hub as the owner's own empty move.
  callOffHome: "Call off",
  callOffHomeAsk: (due: boolean, running: boolean) =>
    `Call off the days off? The driver stays on the road.${running ? " The truck still heads home as your own empty move, and you can turn it around." : ""}${due ? " The driver has reached your home rule's days out, so it can order the days off again at any round when the truck is idle." : ""}`,
  callOffHomeDone: "Days off called off.",
  // Page batch P20, item 8 (limitsui.ts insteadLine): the lead days with labor.homeRun.leadNoFarther (standingOrders.ts
  // homePlan noFarther, homeTakes): a load that ends inside the home radius, or no farther from home than where the truck
  // will be free. `home`, the home town; `radius`, map.nearbyRadiusMi.
  limitsWhereNoFarther: (home: string, radius: string) => `within ${radius} mi of ${home} or no farther from it than where the truck is free (the driver is due home soon)`,
  wontHomeNoFarther: "the driver is due home soon, so it takes only loads that end no farther from home than where the truck is free",
  // Page batch P20, item 8: the home line once home (labor.homeRun on: ruling 3's Home): since when the truck has stood at
  // home (`since`, Truck.idleSinceT), the days out (labor.ts dailyDrivers: 0 at the end of a day the truck stands within the
  // home radius; `zero`, they are 0 now), the days off (`clock`, daysOffClock's words), and, with
  // labor.homeRun.noIdleFuelOnDaysOff for the company, that no idle fuel is charged for the days off at home. Page batch P24,
  // item 3: `noFuel` only where the engine waives today's (labor.ts offAtHomeTrucks: a whole day off, begun with the driver
  // already off), so the line says today.
  homeSince: (who: string, place: string, market: string, since: string | null, zero: boolean, clock: string, noFuel: boolean) =>
    `${who} home (${place}, ${market} market)${since ? `, there since ${since}` : ""}. Days out ${zero ? "are back to 0" : "go back to 0 at day's end"}. ${clock.charAt(0).toUpperCase()}${clock.slice(1)}.${noFuel ? " No idle fuel today: it's a full day off." : ""}`,
  // Page batch P24, item 1: `wait`, the entry's wait for a load ready on a later day, added to the floor (plusWait).
  didBookAtBookNow: (when: string, truck: number, lane: string, rate: string, net: string, floor: string, wait: string | null = null) =>
    `${when} · Truck ${truck} booked ${lane} at its Book now, ${rate}/mi: profit about ${net} FD, clearing ${overNeed(`your floor of ${floor}`, floor, wait)}`,
  // Page batch P20, item 4: in a bid's line, the load's Book now as the bid was priced against the floor it was priced from
  // (`under`: Book now under the floor, so it bid for more); `raised`, the ask raised to the Book now; `over`, a bid over it.
  // Page batch P24, item 1: `wait`, the entry's wait for a load ready on a later day, added to the floor (plusWait); `under`
  // then reads against the floor with it.
  didBidBookNow: (bookNow: string, floor: string, under: boolean, raised: boolean, over: boolean, wait: string | null = null) =>
    under ? (wait ? ` (its Book now ${bookNow} was under the ${sumShown(floor, wait)} it needed: your floor of ${floor} and ${wait} for the wait at the pickup)` : ` (its Book now ${bookNow} was under your floor of ${floor})`) : raised ? ` (raised to its Book now: it never bids under Book now)` : over ? ` (over its Book now ${bookNow})` : "",
  didBook: (when: string, truck: number, lane: string, rate: string, tender: boolean, net: string) => `${when} · Truck ${truck} booked ${lane} at ${rate}/mi${tender ? " on a contract tender" : ""}, profit about ${net} FD`,
  // An entry written before the entries kept their figures (no dueT, no emptyMi, no floorRate): the old words.
  didNotice: (when: string, truck: number, hub: string, at: string, updated: boolean) => `${when} · Truck ${truck}: ${updated ? "move changed, now" : "move posted"} to ${hub}, ${at}`,
  didMoved: (when: string, truck: number, hub: string) => `${when} · Truck ${truck} ran empty to ${hub}`,
  // `tender`: a contract or own-brokerage tender the contracts order refused; `floor`: the floor it was under, when kept.
  // Page batch P3, H2: `miles`, a region pass's measure as the entry kept it (the delivery's miles from home, the region's
  // radius then); null for an older entry, which keeps the old words.
  didPassed: (when: string, truck: number, lane: string, rate: string, region: boolean, tender = false, floor: string | null = null, miles: { dest: string; radius: string | null } | null = null) =>
    `${when} · Truck ${truck} passed ${tender ? "the tender " : ""}${lane} at ${rate}/mi: ${region ? (miles ? `it ends ${miles.dest} mi from home, ${miles.radius ? `and your home region stops at ${miles.radius} mi` : "outside your home region"}` : "it ends outside your home region") : floor ? `under your floor of ${floor}` : "under your floor"}`,
  // The director's ruling 2 of 2026-12-08: each line from its entry alone, so it reads the same a day later. A pass for
  // the floor: the rate the dispatcher would have bid under the old floor (`rate`, the engine's passed rate: its ask, not
  // the load's ceiling; page batch P7, item 3(b)) and the floor (`floor`), a mile.
  // Page batch P24, item 1: `waited`, the rate is at or over the floor, so the wait for a load ready on a later day held it
  // (dispatcher.limits.readyWaitFloor); the entry keeps no figure for the wait.
  didPassedFloor: (when: string, truck: number, lane: string, rate: string, floor: string, waited = false) => `${when} · Truck ${truck} passed ${lane}: it would have bid ${rate} a mile, under your floor of ${floor}${waited ? " plus the wait at the pickup" : ""}`,
  // A notice posted, re-posted for another hub (`was` the hub it named, `cause` why that one went), withdrawn, and the run.
  // Page batch P2, G2: `cost`, the run's figure as the entry kept it (what it takes from cash, `cash`; else its cost), null
  // for an entry written before either was kept.
  // Page batch P16, item 2: a posted notice is a plan, not a promise: the engine tests it again at each round and runs only
  // while a load there still pays (board.ts repositionPaid), so the post and the re-post say "planned" and "goes only if",
  // never "will run".
  didNoticePost: (when: string, truck: number, hub: string, at: string, cost: { fd: string; cash: boolean } | null = null) =>
    `${when} · Truck ${truck}: your dispatcher planned an empty run to ${hub} at ${at}${cost ? `, ${runFd(cost.fd, cost.cash)}` : ""}. It goes only if a load there still pays then and nothing in reach pays from where the truck is.`,
  didNoticeRepost: (when: string, truck: number, was: string, cause: string, hub: string, at: string, cost: { fd: string; cash: boolean } | null = null) =>
    `${when} · Truck ${truck} won't go to ${was}: ${cause}. Your dispatcher planned an empty run to ${hub} at ${at} instead${cost ? `, ${runFd(cost.fd, cost.cash)}` : ""}. It goes only if a load there still pays then.`,
  didNoticeWithdraw: (when: string, truck: number, hub: string, cause: string) => `${when} · Truck ${truck} won't run empty to ${hub}: ${cause}.`,
  didMovedMi: (when: string, truck: number, hub: string, mi: string, cost: { fd: string; cash: boolean } | null = null) => `${when} · Truck ${truck} ran empty to ${hub}, ${mi} mi${cost ? `, ${runFd(cost.fd, cost.cash)}` : ""}.`,
  // Why a notice went (dispatcherLimits.ts NoticeCause), in a log line. `share`: the cash cap in words, null with none.
  noticeCause: (cause: "loads" | "cash" | "region" | "paysHere" | "booked" | "owner" | "held", share: string | null) =>
    cause === "loads"
      ? "no load there pays this truck now"
      : cause === "cash"
        ? `the run costs more than ${share ?? "you let it spend"}${share ? " of your cash" : ""}`
        : cause === "region"
          ? "it's outside your home region"
          : cause === "paysHere"
            ? "a load in reach pays now"
            : cause === "booked"
              ? "your dispatcher booked it a load"
              : cause === "owner"
                ? "you stepped in"
                : "it isn't free to go now",
  // Page batch P14, item 1: the month report's "Delivered this month" line went; monthCards carries its figures.
  // The notice before an empty move as posted (ruling 2 of 2026-12-08, dispatcher.limits.repositionPays): its own frozen
  // figures, never re-priced; on the truck card, the idle card, the sat card and the Ways out card. `changed`: a re-post,
  // why the plan changed (noticeChanged).
  // `afterRun`: the run test counts the whole run against the load (emptyRun.paysShare at 1); the line says so only then.
  // Page batch P2: `cash`, the figure is what the run takes from cash (G2); `pays`, the count as it stands now (G3).
  noticeRuns: (hub: string, when: string, mi: string, fd: string, pays: number, changed: string | null, afterRun = true, cash = false) =>
    `${changed ? `The plan changed: ${changed}. The truck now runs` : "This truck runs"} empty to ${hub} at ${when} unless a load turns up or you step in: ${mi} mi, ${cash ? `about ${fd} FD from cash` : `costing about ${fd} FD`}. ${pays} ${pays === 1 ? "load there pays" : "loads there pay"} this truck${cash ? " now" : ""}${afterRun ? `${cash ? "," : ""} even after the run` : ""}.`,
  // Page batch P16, item 2 (limitsui.ts noticeLine, in noticeRuns' place): the engine's test read now for the next round
  // (limitsui.ts noticeFate: truckSits.ts payingMoves, as board.ts repositionPaid reads it) fails, so the line never leads
  // with "Runs": the plan as posted (`hub`, `when`, `mi`, `fd`, `cash`), why it won't run as things stand (`cause`; `share`
  // the cash cap in words), and the engine's next look (`next`, the next round): "another", the reposition order may post a
  // run to another market then (board.ts orderTarget passes one as things stand); "none", no other market passes now, so the
  // notice goes; null (a load near the truck pays it where it stands), the notice goes. `changed`, a re-post's reason.
  noticeWontRun: (hub: string, when: string, mi: string, fd: string, cash: boolean, cause: "paysHere" | "region" | "loads" | "cash", share: string | null, next: string, then: "another" | "none" | null, changed: string | null = null) =>
    `${changed ? `The plan changed: ${changed}. ` : ""}Your dispatcher planned an empty run to ${hub} at ${when} (${mi} mi, ${runFd(fd, cash)}). ${
      cause === "loads" ? "No load there pays this truck now" : cause === "cash" ? `The run costs more than ${share ?? "you let it spend"}${share ? " of your cash" : ""}` : cause === "region" ? "That market is outside your home region" : "A load in reach now pays from where this truck is"
    }, so as things stand it won't run. It checks again at ${next}${then === "another" ? " and might pick another market then" : then === "none" ? ", but no other market works right now either" : ""}.`,
  noticeChanged: (cause: "loads" | "cash" | "region" | "paysHere" | "booked" | "owner" | "held", hub: string, share: string | null) =>
    cause === "loads" ? `no load at ${hub} pays this truck anymore` : cause === "cash" ? `the run to ${hub} would cost more than ${share ?? "you let it spend"}${share ? " of your cash" : ""}` : cause === "region" ? `${hub} is outside your home region` : `${hub} no longer works`,
  // The notice before an empty move (rule 5), on top of the Ways out card and the idle card. `when`: a day and time. The
  // dispatcher.limits notice without repositionPays (no frozen figures).
  noticeLine: (hub: string, when: string, mi: string, fd: string, pays: number | null, cash = false) => `It runs empty to ${hub} ${when} unless you book or bid: ${mi} mi, ${runFd(fd, cash)}${pays === null ? "" : `, ${paysThere(pays)}`}.`,
  // Page batch P1, C2 (the producer's decision of 2026-12-08): beside a posted notice, on the truck's cards and in Needs
  // you, a button that takes the empty-run order out of the standing orders (which withdraws every notice), and its toast:
  // the dispatcher sends no truck empty to another market on its own, and where to turn it back on.
  stopRuns: "Stop empty runs",
  // Page batch P17, item 12 (ui/LimitsUI.tsx stopRunsTap, the second tap on "Stop empty runs"): what saving the orders without
  // the empty-run order does (dispatcherLimits.ts ownerActs: every notice of the company's trucks is withdrawn): `when`, the
  // one planned run's time; `n`, how many trucks have one. Ticked again and saved, the order posts a notice afresh at a later
  // round (a notice is posted at a round and runs at the next), so the run it dropped goes a round or more later.
  stopRunsConfirm: (n: number, when: string | null) =>
    `Stop empty runs? This turns the order off for every truck and drops ${n === 1 && when ? `the run planned for ${when}` : n <= 1 ? "any planned run" : `the ${n} planned runs`}. If you turn it back on under More rules on Your dispatcher's card, it makes a new plan at a later round.`,
  stopRunsDone: "Your dispatcher won't send empty trucks to another market. Turn empty runs back on in More rules.",
  // Needs you's line for a truck with a notice and no other line there: where and when it runs.
  // Page batch P2, G2: `fd`, the run's figure as the notice posted it (null before it was kept); `cash`, what it takes from cash.
  needNotice: (truck: string, hub: string, when: string, fd: string | null = null, cash = false) => `${truck} runs empty to ${hub} at ${when}${fd ? `, ${runFd(fd, cash)},` : ""} unless a load turns up`,
  // Page batch P16, item 2: Needs you's line for the same notice when the engine's test fails as things stand (limitsui.ts
  // noticeFate): the plan, and that it won't run; never "runs".
  needNoticeWont: (truck: string, hub: string, when: string, cause: "paysHere" | "region" | "loads" | "cash") =>
    `${truck}'s planned empty run to ${hub} at ${when} won't go as things stand: ${cause === "loads" ? "no load there pays it now" : cause === "cash" ? "it costs more than your dispatcher can spend" : cause === "region" ? "that market is outside your home region" : "a load in reach pays from where it is"}`,
  // A truck that sits, and the first board (the page batch C2, the director's rulings 1 to 4 of 2026-12-07; sitsui.ts,
  // ui/SitsUI.tsx). Each line shows only with its switch on for the world. `fd` figures come signed ("+100", "−506").
  // One money figure (the director's ruling 1 of 2026-12-08, dispatcher.limits.enabled): a load's profit, every cost of
  // hauling it counted, the owner's pay as the driver included. On a truck its owner drives, "your pay" stands beside the
  // profit, never added to it. No screen shows a cash figure for a load before it delivers, but the load sheet's last
  // money line (the producer's amendment) and the pay card's cash line. Under the board row's chip, small and grey:
  yourPayChip: (fd: string) => `your pay ${fd}`,
  // The load sheet's "The money", the row under the profit, and the note full width under it.
  yourPayRow: "Your pay as the driver",
  yourPayNote: "The profit above counts it as a cost, but you still get it.",
  // The board's header line when no load in view shows a profit: the owner drives the truck, or a hired driver does.
  boardNothingPaysYourPay: "Every load here is red. None of them covers its costs plus your pay as the driver, but you still get your pay.",
  boardNothingPays: "No load here covers this truck's break-even.",
  // Page batch P8, item 5: the board's legend, one small muted line under its header line ("Loads from Los Angeles · 50 ·
  // next round 18:00", Board.tsx boardhead), with the limits on, above the all-red line when that shows. The chip's own
  // label is a hover title only, which a phone never shows.
  boardChipLegend: "The green or red figure on each load is its profit.",
  // Julia's board beats on a first board with the limits on (ui/Walkthrough.tsx tutorialBeat), in place of the chip beat
  // and, when nothing is green, of the first-load beat. `lessor`: a leased truck; `own`: the owner drives it.
  // Page batch P1, D7: for a truck its owner drives, the beat says what "your pay" under the chip is (the owner's own pay
  // for driving the load, which the profit counts as a cost) and that red is a loss only after it.
  // Page batch P13, the producer's review: "A load red by less than your pay still leaves you ahead." went (in cash it can be
  // false: red by 342 with pay 281 left cash −92); the load's sheet says what it does to cash (sitsui.ts bookRedLine).
  iuliiaBoardChip: (lessor: boolean, own: boolean) =>
    own
      ? `The chip on each load is the number that matters: its profit at the posted rate, after every cost of hauling it, ${lessor ? "the lessor's share and " : ""}your pay as the driver included. Your pay is the small figure under the chip, and you get it either way. Green means the load covers all of that. Red means the company comes up short after paying you, no matter how good the rate looks. A red load can still put cash in your hand, since you still get your pay. Its sheet shows what it does to your cash. A gray chip tells you why you can't take that load yet.`
      : `The chip on each load is the number that matters: its profit at the posted rate, after every cost of hauling it, ${lessor ? "the lessor's share and " : ""}the driver's pay included. Green means the load covers all of that. Red means it doesn't, no matter how good the rate looks. A gray chip tells you why you can't take that load yet.`,
  // Added to the chip beat when every load in view is red, after the writer's "All red? Breathe.".
  iuliiaBoardAllRed: "All red? Breathe. You still get your pay no matter what the chip says, so a red load that loses less than your pay, the figure under its chip, beats sitting. A parked truck doesn't pay anybody, least of all its driver.",
  iuliiaBoardFirstAllRed:
    "If nothing's green for your first load, look for the chip closest to green, few empty miles, and a destination that reloads easily. The load's page tells you that last part. Tap a card, read the money, then press Book now or Bid. I'll be right here. The rest of the game is waiting behind this one load, so take your time, but not all of it.",
  // The week's lease minimum (dispatcher.limits.rentCredit). The load sheet, under the break-even, when the credit is above 0.
  // Page batch P3, H3: `next`, the load falls due in a later week than the clock's (standingOrders.ts rentDueWeek), so it
  // counts toward next week's minimum. Page batch P6, C1: a RentWeek, "either" with the truck's plan unloading next week.
  rentCreditSheet: (share: string, fd: string, next: boolean | RentWeek = false) => `The lessor's ${share} goes first toward ${weekMinimum(next)}. You owe ${fd} of that anyway, so only what's left of the share is a cost here.`,
  // The truck card's one line for the lessor and the minimum, in place of the lease's line (`paid` null: met).
  // Page batch P12, item 10: while part is unpaid, when the rest leaves cash (`closes`: the week's close, capacity.ts
  // chargeMinimumRent at step.ts's weekly close, as the page writes times, "Mon 00:00"); null keeps the line as it was.
  // Page batch P13, item 3: while part is unpaid, how it gets paid: the lessor's share of each load (`share`, the lease's own).
  leasedMinimum: (second: boolean, share: string, paid: string | null, minimum: string, closes: string | null = null) =>
    `${second ? "Second lease" : "Leased"}: the lessor keeps ${share} · this week's minimum ${paid === null ? "met" : `${paid} of ${minimum} paid${closes ? ` · ${minimumPaysIt(share)} · the rest comes out of cash when the week closes, ${closes}` : ""}`}`,
  // The cash line's terms, from the profit to the cash (the pay card's, and the load sheet's estimate): `pay` the owner's
  // pay as the driver, `less` the terms taken off (cashHeld, cashMinimum, cashQuickPay, cashFactor), each at 0 left out.
  // `asides`: the load sheet's estimate only, what the board set aside that the settlement doesn't charge (sitsui.ts
  // setAsides), each a cashAside term, in the pay card's own names (ASIDE_WHAT; page batch P1, D2).
  cashTerms: (pay: string | null, less: string[], asides: string[] = []) =>
    `the profit${asides.map((a) => `, plus ${a}`).join("")}${pay ? `, plus your pay ${pay}` : ""}${less.length ? `, minus ${less.length > 1 ? `${less.slice(0, -1).join(", ")} and ${less[less.length - 1]}` : less[0]}` : ""}`,
  cashAside: (fd: string, what: "run" | "repairs" | "insurance") => `${fd} set aside ${ASIDE_WHAT[what]}`,
  // Page batch P1, D1: the hold is the owner's own money, and Money says so.
  cashHeld: (fd: string) => `${fd} held toward your own truck, still yours (see Money)`,
  cashMinimum: (fd: string, next: boolean | RentWeek = false) => `${fd} to the lessor toward ${weekMinimum(next)}`,
  cashQuickPay: (fd: string) => `${fd} for quick pay`,
  cashFactor: (fd: string) => `${fd} to the factor`,
  // The load sheet's last money line: the cash at delivery as the pay card will give it, an estimate.
  sheetCash: (fd: string, terms: string) => `Cash from this load, about ${fd}: ${terms}.`,
  // Page batch P5, S1: the same estimate as a row under Profit (its figure "≈ −15 FD"), the terms as its note under it.
  sheetCashRow: "Cash from this load",
  // Page batch P5, S7: the profit sheet's per-mile row's label when its rate and miles, as shown, do not multiply to its FD
  // figure: the figure beside it is about the product ("3.78/mi × 506 mi, about   +1,914 FD").
  figAbout: (label: string) => `${label}, about`,
  sheetCashNote: (terms: string) => `${terms.charAt(0).toUpperCase()}${terms.slice(1)}.`,
  // Page batch P6, A5: after the cash note, when the cash is over zero and the profit under it: what makes the difference,
  // the terms the profit takes off and the cash doesn't (`parts`: "the 590 set aside for the empty run after this load",
  // "your pay 204"), and the trip's own loss.
  // Page batch P7, item 2 (QA's row 15): `less`, what the cash takes off and the profit doesn't (sheetCashOverHeld,
  // sheetCashOverMinimum, sheetCashOverFee), each over 0, so the loss, the parts and the cash add up on screen.
  sheetCashOverLoss: (cash: string, parts: string[], loss: string, less: string[] = []) =>
    `The trip loses ${loss}, but your cash still comes out ${cash}. That's because the profit counts ${andList(parts)} as costs and the cash doesn't${less.length ? `. The cash does take off ${andList(less)}` : ""}.`,
  sheetCashOverAside: (fd: string, what: "run" | "repairs" | "insurance") => `the ${fd} set aside ${ASIDE_WHAT[what]}`,
  sheetCashOverPay: (fd: string) => `your pay ${fd}`,
  sheetCashOverHeld: (fd: string) => `${fd} held toward your own truck (still yours)`,
  sheetCashOverMinimum: (fd: string, week: boolean | RentWeek) => `${fd} to ${weekMinimumShort(week)} (owed with or without a load)`,
  sheetCashOverFee: (fd: string, kind: "quick" | "factor") => (kind === "quick" ? `${fd} for quick pay` : `${fd} to the factor`),
  // Page batch P7, item 2: the sibling of sheetCashOverLoss. The cash is under zero only because of the hold (`held`) and
  // the week's minimum (`minimum`), each null at 0; `without`, the cash plus them, signed.
  // Page batch P12, item 3: `without` null on a load red at Book now (the red line under its Profit row gives where the load
  // leaves you), so the reason stays and "Without them it would be +287" goes.
  sheetCashUnderOnly: (held: string | null, minimum: string | null, week: boolean | RentWeek, without: string | null) => {
    const parts = [...(held ? [`${held} is held toward your own truck (still yours)`] : []), ...(minimum ? [`${minimum} goes to ${weekMinimumShort(week)} (owed with or without a load)`] : [])];
    return `Cash is under zero only because ${andList(parts)}.${without === null ? "" : ` Without ${parts.length > 1 ? "them" : "it"} it would be ${without}.`}`;
  },
  // Page batch P5, S8, and P7, item 1: on the pay card, the minimum's part of the lessor's share in the cash sentence's
  // list. The card's lessor row and its note give the whole share and this part (payLessorPast, payLessorNote), so the
  // clause names only the money (Page batch P8, item 1: unchanged; it reads after the note's "It still leaves cash, below.").
  cashMinimumOf: (fd: string) => `the ${fd} lease minimum`,
  // The pay card, with the limits on (ui/panels/Rolling.tsx ProfitCard): its rows run from the load down to Profit.
  // Page batch P8, item 1 (a row with a plus is money that came in): when a part of the lessor's share paid the week's
  // lease minimum, one cost row whose figure is the share past the minimum, with the whole share (`fd`, its `pct`) in its
  // words. The card is written at delivery, and the settlement bills the week of the delivery: this week's.
  payLessorPast: (pct: string, fd: string) => `The lessor's ${pct} is ${fd}. This load's cost is only the part past this week's lease minimum`,
  // Page batch P8, item 1: the same row when all of the share paid the minimum; its figure reads 0, with no sign.
  payLessorAllMinimum: (pct: string, fd: string) => `The lessor's ${pct} is ${fd}. All of it paid this week's lease minimum`,
  // Page batch P8, item 1: the note under that row, across the card with no figure: `other`, the part that paid the
  // minimum, when the row's figure is over 0; null when all of the share did.
  payLessorNote: (other: string | null) =>
    `${other ? `The other ${other} paid this week's lease minimum. ` : ""}You owe that with or without a load, so it isn't this load's cost. It still comes out of cash, below.`,
  // Page batch P8, item 1: the lessor row's figure sheet (explain.ts pay.lessorShare) when a part paid the minimum: the
  // whole share, the part that paid the minimum, and the figure the card counts, the row's own.
  lessorSheetShare: "The lessor's share",
  lessorSheetMinimum: "Minus what paid this week's lease minimum",
  lessorSheetCounted: "This load's cost",
  payYourPay: "Your pay as the driver",
  payProfit: "Profit",
  // Page batch P12, item 8: the pay card's lead line under its title (Rolling.tsx ProfitCard and DeliveredCard): the profit
  // (format.ts profitSigned: "0" with no sign at a rounded 0) and the cash from the load, signed, the card's own figures.
  payLead: (profit: string, cash: string) => `Profit ${profit} FD · cash ${cash}`,
  // Its two parts as the card draws them (the profit red under 0, the cash plain): payLead is the two together.
  payLeadProfit: (profit: string) => `Profit ${profit} FD`,
  payLeadCash: (cash: string) => ` · cash ${cash}`,
  // Page batch P12, item 10: the cost chip's word for diesel a crewed idle truck burns at the day's end (step.ts, its ledger
  // ref "idle:{truck}" on sink:idle_fuel), in place of "fuel". "Parked" is the Park button's state, which burns none.
  chipIdleFuel: "fuel while idle",
  // Page batch P13, item 4: the chip's word for diesel a truck burns while its driver rests for the night on the road
  // (sites.ts, its ledger ref "rest:{truck}" on sink:idle_fuel), in place of "fuel".
  chipRestFuel: "fuel while resting",
  // Page batch P13, item 4: two costs merged in one tick (moneymotion.ts costChipText), each named with its figure, the
  // largest first, in the words each takes alone: "−62 FD · fuel while idle 32 · per diem 30". Three or more keep the count.
  costChipTwo: (fd: string, a: string, aFd: string, b: string, bFd: string) => `−${fd} FD · ${a} ${aFd} · ${b} ${bFd}`,
  // Page batch P13, item 4: Money's "This week's costs" row for the diesel trucks have burned standing still this lease week
  // (books.ts idleFuelWeek: every sink:idle_fuel posting), shown once any has; its name is the chip's two words. The note
  // under it: when the engine charges it (step.ts, the day's end: a truck standing idle with a driver seated burns
  // costs.idleFuelGalPerDay, half with an APU; sites.ts: the same for a night's rest on the road).
  moneyIdleFuel: "Fuel while idle or resting",
  moneyIdleFuelValue: (fd: string) => `${fd} FD so far`,
  // Page batch P16, item 9: step.ts charges sink:idle_fuel at each day's end for every truck that stands idle with a driver
  // on it (Truck.driverId), whatever the driver is doing, so on the driver's days off at home too; the night's rest on the
  // road is the trip's own fuel (books.ts noteFuel).
  moneyIdleFuelNote: "You pay this at the end of each day for a truck that sits idle with a driver on it, even on the driver's days off, and for each night's rest on the road.",
  // Page batch P16, item 5 (Money's This week's costs, under the Lease minimum row): how it is paid, from the truck cards'
  // own figures (sitsui.ts leaseWeekPaid: weekRent per truck, its paid capped at its minimum, whole FD): `share`, the
  // lessor's share (costs.npcLeaseShareOfGross); `paid` of `minimum` this week so far; `closes`, the week's close.
  moneyLeaseMinNote: (share: string, paid: string, minimum: string, all: boolean, closes: string) =>
    all
      ? `The lessor's ${share} of each load pays it first. All ${minimum} is paid this week, so nothing comes out of cash at ${closes}.`
      : `The lessor's ${share} of each load pays it first. So far this week, ${paid} of ${minimum} is paid. Only what's still unpaid when the week closes, ${closes}, comes out of cash.`,
  // Page batch P14, item 4 (ui/panels/Money.tsx, This week's costs): the fuel tax the month's gallons so far bear (ledger.ts
  // fuelTaxSoFar), and its note: the rate (`rate`, costs.fuelTax.perGal) and the minute the month closes (`when`, dated).
  moneyFuelTax: "Fuel tax so far this month",
  // Page batch P15, item 9(a): the books close every `days` game days (time.daysPerMonth), not on the calendar's month, so the
  // note gives the period and the next close.
  // Page batch P20, item 10 (the player's change 10): the tax is billed at the books' close every `days` days (step.ts's
  // month close), the period the row's "this month", Julia's count and the month card read; one form of words for it.
  moneyFuelTaxNote: (rate: string, when: string, days: number) => `You pay ${rate} FD for each gallon you burn. The bill comes when this ${days}-day month closes: ${when}.`,
  // Page batch P14, item 5: per diem's row, the rule (labor.ts dailyDrivers): the rate a driver a day (`fd`), a sleeper's
  // half (`sleeper`: its figure where some trucks have one, "all" where every truck does, null where none), and what it
  // costs a day now (`now`, null: not charging now).
  moneyPerDiem: (fd: string, sleeper: string | null, now: string | null) =>
    `${sleeper === "all" ? `Half of ${fd} FD (a sleeper)` : `${fd} FD${sleeper ? ` (${sleeper} with a sleeper)` : ""}`} per driver for each full day a truck sits idle away from home · ${now ? `charging now, ${now} FD per day` : "not charging now"}`,
  // The cash line under Profit: `when` null when the money lands today, else the day it lands ("Jan 18").
  payCash: (fd: string, when: string | null, terms: string) => `${when === null ? "Paid today" : `Pay lands ${when}`}. Cash from this load ${fd}: ${terms}.`,
  // The board-said line: the booking figure, and each set-aside the settlement doesn't charge (paySaidRun and the rest),
  // so the figure plus them is the profit but for the estimate's error. `dispatcher`: a load the dispatcher booked.
  // Page batch P4, U1: `rent`, what the lessor's share put toward the lease minimum at delivery against what the
  // board counted at booking, as one figure `fd` and its way (`more`: more went to the minimum, so more profit; Page batch
  // P8, item 2: worded as what the card does and doesn't count against the load, never as "more profit");
  // `newWeek`: it was booked in an earlier lease week than it delivered in. `card`, each null under 1 FD:
  // `detention`, detention paid with the load (the board doesn't count it); `paid`, the load's row against what it was
  // booked at (`less` when it paid less); `trip`, what is left, the trip's own cost against the board's estimate (`more`
  // when the trip cost more). So the line's figures add to the card's Profit.
  paySaid: (
    fd: string,
    dispatcher: boolean,
    asides: string[],
    rent: { fd: string; more: boolean; newWeek: boolean; counted?: boolean; sole?: boolean } | null,
    card: { detention: string | null; paid: { fd: string; less: boolean } | null; trip: { fd: string; more: boolean } | null } | null = null,
  ) =>
    `${dispatcher ? "When your dispatcher booked it, the board said" : "At booking, the board said"} ${fd}${asides.length ? `, after setting aside ${asides.length > 1 ? `${asides.slice(0, -1).join(", ")} and ${asides[asides.length - 1]}` : asides[0]}. This card doesn't charge ${asides.length > 1 ? "those; they come" : "that; it comes"} later` : ""}.${rent ? ` ${rentSaid(rent)}` : ""}${card?.detention ? ` Detention added ${card.detention}, which the board doesn't count.` : ""}${card?.paid ? ` The load paid ${card.paid.fd} ${card.paid.less ? "less" : "more"} than it was booked at.` : ""}${card?.trip ? ` The trip cost ${card.trip.fd} ${card.trip.more ? "more" : "less"} than the board's estimate.` : ""}`,
  paySaidRun: (fd: string) => `${fd} ${ASIDE_WHAT.run}`,
  paySaidRepairs: (fd: string) => `${fd} ${ASIDE_WHAT.repairs}`,
  paySaidInsurance: (fd: string) => `${fd} ${ASIDE_WHAT.insurance}`,
  // Page batch P1, D3 (dispatcher.limits): the delivery's toast and the Today line give what reached cash ("cash +22"), the
  // pay card's cash line's figure, with the hold toward the owner's own truck apart. `due`: the day an invoice is due.
  paidToastCash: (from: string, to: string, cash: string, held: string | null, due: string | null) =>
    `Delivered · ${from} → ${to} · cash ${cash}${due ? ` on ${due}` : ""}${held ? ` · ${held} held toward your own truck` : ""}`,
  feedDeliveredCash: (from: string, to: string, total: string, cash: string, held: string | null, paid: string) =>
    `Delivered ${from} to ${to}: ${total} FD, cash ${cash}${held ? `, and ${held} held toward your own truck, still yours` : ""}. ${paid}`,
  // The profit sheet's heading with the limits on (explain.ts board.profitChip): the miles it multiplies by.
  profitSheetHow: (mi: string) => `The rate times the ${mi} loaded miles, less the break-even times the same ${mi} miles. The break-even is a cost per loaded mile, and it already counts the empty miles to the pickup and after the drop.`,
  // The break-even sheet's row with the credit (explain.ts truck.breakEven), and the profit sheet's lessor row past it.
  beRentCreditRow: (fd: string, next: boolean | RentWeek = false) => `Minus ${rowMinimum(fd, next, "you owe anyway")}`,
  // Page batch P2, G10: only when the credit covers the share break-even holds, so the row is the share of the whole load.
  lessorPastCredit: (share: string, fd: string, next: boolean | RentWeek = false) => `Minus the lessor's ${share} of the whole load, past the ${rowMinimum(fd, next, "you owe anyway")}`,
  // Reach (ruling 2, dispatcher.limits.reach). The truck card, under an idle truck's status: how far the dispatcher looks
  // now and the owner's own figure. `stage`: not grown yet, growing, or at its cap.
  reachIdle: (now: string, yours: string, stage: "soon" | "growing" | "widest") =>
    `Looking ${now} mi out for a load (your ${yours}; ${stage === "soon" ? "wider after a day idle" : stage === "growing" ? "wider by the hour as it sits" : "as wide as it goes"})`,
  // The dispatcher's form, under the empty-mile choice. `times`: reachTimes of the cap; `region` with the limits on.
  // Page batch P2, G4: `cap`, the reach's cap in miles (null: none), which no widened figure passes and which a figure at or
  // over it is never widened past.
  // Page batch P9, item 5: the rate from the rules, `perDay` (reach.perDay: "this far again" each day) after `hours`
  // (bookNow.desperation.idleHours, "a day"). The old lines said "it looks farther each day" with no rate.
  reachSheet: (times: string, region: boolean, cap: string | null = null, perDay = 1, hours = 24) =>
    cap
      ? `After ${idleWords(hours)} idle, your dispatcher adds ${stepAgain(perDay, "this distance")} each day, a little every hour, up to ${times} this distance, never past ${cap} mi${region ? ", and only inside your home region" : ""}. If you set ${cap} mi, it stays at ${cap}.`
      : `After ${idleWords(hours)} idle, your dispatcher adds ${stepAgain(perDay, "this distance")} each day, a little every hour, up to ${times} this distance${region ? ", and only inside your home region" : ""}.`,
  // Page batch P12, item 4: the form's line under the empty-mile field when the field shows 0 (Dispatcher.tsx), in place of
  // reachSheet: 0 never widens (dispatcherLimits.ts reachMi of 0 is 0).
  reachSheetZero: `At 0, your dispatcher takes only loads that start ${STANDS}, and it doesn't look farther while the truck sits.`,
  // Page batch P12, item 4: the truck card's idle line at 0 (sitsui.ts reachIdleLine), in place of reachNoLoad and reachIdle.
  reachZero: `Looking only at loads that start ${STANDS}. It doesn't look farther while it sits.`,
  reachTimes: (x: number) => (x === 2 ? "twice" : x === 3 ? "three times" : `${x} times`),
  // One idle clock (ruling 5 of 2026-12-08, dispatcher.limits.enabled): the reach line's three forms. `widest`: the cap's
  // miles; `times`: reachTimesDone of the cap; `hours`: bookNow.desperation.idleHours, when it starts to widen (page
  // batch P1, B4: the hours from the config). Page batch P7, item 7: the owner's figure "in your dispatcher's rules", never
  // "as you set it": the page can't tell a figure the owner typed from the one the switch-on sheet saved.
  // Page batch P2, G4: `widest` is the most it ever looks (the reach's cap in miles counted); `times` is null when that cap,
  // not the multiple, stops it; "never": a figure at or over the cap (`cap`), which is never widened. The writer's pass of
  // 2026-12-08: at its widest the line says "widened as far as it goes" either way ("times 5" read poorly); `times` stays.
  // Page batch P9, item 5: "188 after a day and an hour gives no rate". `step`, the miles it adds a day (reach.perDay of the
  // owner's figure, sitsui.ts reachStepMi), in the "soon" and "growing" forms; the old forms said "it looks farther each
  // day" and "wider each day with no load".
  reachNoLoad: (now: string, yours: string, stage: "soon" | "growing" | "widest" | "never", widest: string, times: string | null, hours: number, cap: string | null = null, step: string = yours) =>
    stage === "never"
      ? `Looking ${now} mi out for a load, in your dispatcher's rules. That doesn't grow while the truck sits, because only empty miles set under ${cap ?? widest} do.`
      : stage === "soon"
        ? `Looking ${now} mi out for a load, in your dispatcher's rules. Once the truck has had no load for ${hours} hours, it looks ${step} mi farther each day, a little every hour, up to ${widest} mi.`
        : stage === "growing"
          ? `Looking ${now} mi out for a load. That's the ${yours} mi in your dispatcher's rules, plus ${step} mi for each day with no load ${afterFirst(hours)}, added by the hour, up to ${widest} mi.`
          : `Looking ${now} mi out for a load. That's the ${yours} mi in your dispatcher's rules, widened as far as it goes.`,
  // Page batch P6, C1: an empty-mile figure over the reach's cap (an order saved before the form's top was the cap), which
  // the engine reads as the cap (dispatcherLimits.ts orderEmptyMi): how far it looks, and the figure set.
  reachOverCap: (now: string, yours: string) => `Looking ${now} mi out for a load. That's the farthest it goes, so your ${yours} mi counts as ${now}.`,
  reachTimesDone: (x: number) => (x === 2 ? "doubled" : x === 3 ? "tripled" : `times ${x}`),
  // The idle card's title and Needs you's line: "Truck 1 at Dallas, TX: no load for 2 d 8 h". Under its reason, an owned
  // truck's idle fee (costs.idleFeePerDay after costs.idleFeeAfterDays), in place of "It has sat out N bidding rounds".
  idleFeeAfter: (fd: number, days: number) => `After ${days} ${days === 1 ? "day" : "days"} idle it costs ${fd} FD a day.`,
  idleNoLoad: (truck: string, place: string, time: string) => `${truck} at ${place}: no load for ${time}`,
  // Page batch P6, A7: Today's one line for an idle truck with the limits on (the idle card above it carries the reason).
  todayIdle: (truck: string, place: string, time: string) => `${truck} idle at ${place}: no load for ${time}`,
  // Page batch P6, B3: Today's line the moment a week closes with a truck's lease minimum unmet (the engine's GameEvent
  // "leaseMinimum"): what went to the lessor (`taken`), and that no load paid it (`paid` false) or the part of the week's
  // `minimum` the loads' shares did not cover. `truck`: its number when the company runs more than one truck, else null.
  // The writer's pass of 2026-12-09: "from cash", as it leaves cash at that moment; the truck in the possessive.
  // Page batch P16, item 5: the week's figures as the event gives them: the minimum, the part the loads' shares paid
  // (`paid`, the minimum less what cash paid, in the whole figures shown, so the two add up; null when no load paid toward
  // it), and what came out of cash (`taken`) at the close (`when`, "Mon 00:00").
  todayLeaseMinimum: (taken: string, minimum: string, paid: string | null, when: string, truck: number | null = null) =>
    `${truck !== null ? `Truck ${truck}'s lease minimum last week` : "Last week's lease minimum"} was ${minimum}. ${paid !== null ? `The lessor's share of your loads paid ${paid}, and ${taken} came out of cash at ${when}.` : `No load paid toward it, so ${taken} came out of cash at ${when}.`}`,
  // Page batch P16, item 5 (Today, the day a lease week closes; sitsui.ts leasePaidLines): a truck billed a minimum at the
  // close with no charge then (capacity.ts chargeMinimumRent posts only the unpaid part, so none means the week's shares
  // met it; books.ts rentChargedAt). `minimum`, its weekly minimum (economics.ts weeklyMinimumRentFd).
  todayLeasePaid: (minimum: string, truck: number | null = null) =>
    `${truck !== null ? `Truck ${truck}'s lease minimum last week` : "Last week's lease minimum"}, ${minimum}, was paid by the lessor's share of your loads. Nothing came out of cash.`,
  // A truck that has sat (ruling 3; ruling 6 of 2026-12-08). From 24 h with no load, the idle card's reason: the best load
  // in the dispatcher's reach now, what loads like it clear near, the most the dispatcher could bid (its ceiling), how far
  // under the floor that is and the floor (`floorWords`: limitsFloorWords); or the region; or none; or its bids losing.
  // Page batch P6, A1: no floor a mile with the empty miles folded in (it read as the dispatcher asking more the longer the
  // truck sat). What the load pays at most a mile (its ceiling, the most the dispatcher could bid), and what the trip makes
  // or loses at that in FD (the chip's own arithmetic, the profit its sheet gives at that rate), its empty miles to the
  // pickup named (`dh`, null under 1 mi). The easing is the truck card's Leave-it line's.
  // `loss`: the trip loses at the ceiling.
  // The writer's pass of 2026-12-09: one thought, the load and what it makes or loses at the most it pays (its ceiling, the
  // load sheet's own word).
  sitShortLoss: (from: string, to: string, ceiling: string, loss: string, dh: string | null) =>
    `Best in reach: ${from} → ${to} loses ${loss} FD even at its ceiling of ${ceiling}/mi${dh ? `, counting its ${dh} empty miles to the pickup` : ""}.`,
  // The trip pays at the ceiling, but under the owner's margin (`floorWords`: limitsFloorWords, the floor as it stands now).
  // Page batch P24, item 1: `wait`, the wait for a load ready on a later day added to the floor (WhySits readyWaitPerMile,
  // "0.35/mi"; plusWait).
  sitShortUnder: (from: string, to: string, ceiling: string, profit: string, dh: string | null, floorWords: string, wait: string | null = null) =>
    `Best in reach: ${from} → ${to} makes ${profit} FD at its ceiling of ${ceiling}/mi${dh ? `, counting its ${dh} empty miles to the pickup` : ""}. That's not enough for your floor of ${floorWords}${wait ? ` and ${wait} more for the wait at the pickup` : ""}.`,
  // Page batch P24, item 1: the best load in reach pays at its ceiling at or over the floor but not the wait for it, ready on
  // a later day (WhySits readyWaitPerMile, "0.35/mi"): the floor (`floorWords`) and the wait.
  sitShortWait: (from: string, to: string, ceiling: string, floorWords: string, wait: string) =>
    `Best in reach: ${from} → ${to} pays at most ${ceiling}/mi. That clears your floor of ${floorWords}, but not the ${wait} more for the wait at the pickup, because it isn't ready until a later day.`,
  // `mi`: the load's end in hub miles from home; `region`: the home region's miles.
  sitRegion: (from: string, to: string, clears: string, mi: string, home: string, region: string) =>
    `Best in reach: ${from} → ${to}, clearing near ${clears} a mile, but it ends ${mi} mi from ${home}, and your home region stops at ${region} mi.`,
  // Page batch P6, B1: the promise is the engine's own (standingOrders.ts dispatcherWouldBid): the loads it bids on at the
  // next round (`hh`) as the board stands now, `n` of them, the first named (`from`, `to`). Never a guarantee: the board
  // moves before the round, and Book now between rounds is not part of it.
  // Bids losing: the promise, then its newest lost bid since the clock started (dispatcherLimits.ts lastLostBid): its rate
  // a mile, its lane, who won and at what (`winner` null: nobody took it), and what beat it when the winner bid more (`why`,
  // lostBeat).
  // Page batch P14, item 2: `atFloor`, the bid's log entry says the floor set its rate (dispatcherLimits.ts DispatchLogEntry
  // atFloor); `what`, losingWhat's sentence on what the owner can do (null: none).
  sitLosing: (n: number, trailer: string, hh: string, from: string, to: string, rate: string, lane: string, winner: string | null, winRate: string, why: string | null, atFloor = false, what: string | null = null) =>
    `${bidsOnLead(n, trailer, hh, from, to)} Its bids are losing. Its last bid was ${rate} a mile on ${lane}${atFloor ? ", your floor for that load" : ""}; ${winner === null ? "no carrier took it" : Number(winRate) > Number(rate) + 0.005 ? `${winner} won at ${winRate}, above your ${rate}${dearerWon(why)}` : `${winner} won at ${winRate}${why ? ` ${why}` : ""}`}.${what ? ` ${what}` : ""}`,
  // Page batch P4, U3; P5, B1. No lost bid yet, and the named load loses at Book now: what Book now would lose there (`book`,
  // null with no board row) and its break-even (`be`, the load sheet's own figure and name), the bid it covers its costs from.
  sitLosingNone: (n: number, trailer: string, hh: string, from: string, to: string, be: string, book: { loss: string; rate: string } | null = null) =>
    `${bidsOnLead(n, trailer, hh, from, to)} ${book ? `That load loses ${book.loss} at Book now (${book.rate}/mi) and makes` : "That load makes"} money only if the bid is over its break-even of ${be}/mi.`,
  // Page batch P5, B1: the same when the named load pays 0 or more at Book now: Book now's figure first (`profit` signed, as
  // the board's chip gives it, at `rate`), then its break-even (`be`, the load sheet's own figure and name).
  sitPaysBookNow: (n: number, trailer: string, hh: string, from: string, to: string, profit: string, rate: string, be: string) =>
    firstFit(...[false, true].map((short) => `${bidsOnLead(n, trailer, hh, from, to, short)} Book now gets that load for sure at ${rate}/mi: profit ${profit}. A bid under its break-even of ${be}/mi loses money.`)),
  // Page batch P12, item 7, in place of sitPaysBookNow in the promise (sitsui.ts promiseLine): the dispatcher's own bid beside
  // Book now, from the engine's answer (standingOrders.ts dispatcherWouldBid: the first bid's rate, `bid`, and its profit
  // at that rate, `bidProfit`, pricedAt's), and Book now's rate and profit (the board row's). The break-even sentence goes.
  sitBidsBeside: (n: number, trailer: string, hh: string, from: string, to: string, bid: string, bidProfit: string, rate: string, profit: string) =>
    n === 1
      ? `As things stand, your dispatcher bids about ${bid}/mi on ${from} → ${to} at ${hh}: profit about ${bidProfit} if it wins. Book now gets it for sure at ${rate}/mi: profit ${profit}.`
      : `As things stand, your dispatcher bids on ${n} ${trailer} loads at ${hh}, ${from} → ${to} first, at about ${bid}/mi: profit about ${bidProfit} if it wins. Book now gets that load for sure at ${rate}/mi: profit ${profit}.`,
  // Page batch P12, item 7: the same where the page has no bid from the engine to read (sitFigure's path with no answer):
  // how the dispatcher prices (the player's bid order prices near where bids clear: standingOrders.ts priceLoad; its floor
  // eases as the truck waits, floorRate), then Book now. The producer's "break-even plus your floor" is not the engine's
  // rule, so it isn't said.
  sitBidsOwnRate: (n: number, trailer: string, hh: string, from: string, to: string, rate: string, profit: string) =>
    firstFit(...[false, true].map((short) => `${bidsOnLead(n, trailer, hh, from, to, short)} It ${short ? "bids" : "sets its own rate"} near where bids here clear. That can be well under Book now, which gets ${short ? "it" : "that load"} for sure at ${rate}/mi: profit ${profit}.`)),
  // Page batch P6, B1: the wall card's heading (in place of copy.ts NEEDS.stuckPays) when nothing in reach pays at Book now
  // but the engine's answer bids at the next round (`hh`), so the heading never says nothing pays over a body that bids.
  // The writer's pass of 2026-12-09: "plans to", a reading like the body's "As things stand", never a promise.
  // Page batch P28, item 3 (logic.tsx wallLine): where the next look for Book now books a load for the truck (board.ts
  // dispatcherWouldBook, through limitsui.ts wouldBookOf), the heading names it and the look's hour (`when`), as the truck
  // card's look line does; `atRound`, the look is the round's own minute, run before its bids.
  stuckLookBooks: (n: number, place: string, when: string, atRound: boolean, lane: string) =>
    `Truck ${n} is idle at ${place}. As things stand, at ${when}${atRound ? ", before the bids," : ""} your dispatcher books ${lane} at Book now.`,
  stuckBids: (n: number, place: string, hh: string) => `Truck ${n} is idle at ${place}: nothing pays at Book now, but your dispatcher plans to bid at ${hh}.`,
  // Page batch P11, item 2 (logic.tsx wallLine: the wall card's heading and Needs you's row), with the limits on and a reach
  // for the truck (dispatcherLimits.ts reachLimit): the reach it counted (`mi`, the figure the truck card's reach line gives),
  // in place of stuckBids and copy.ts NEEDS.stuckPays, so "nothing pays" never stands over a Next load card past it that pays.
  // Page batch P12, item 4: at 0 empty miles, "nothing that starts where it stands" in place of "within your dispatcher's 0 mi".
  // Page batch P15, item 1: "it bids at 18:00" is the engine's answer as the board stands (wouldBidOf), so it says so, as
  // the Next load card's line under it does.
  // Page batch P22, item 5: `look`, with Book now first and an order to book, the hour of the dispatcher's next look for a
  // load to book at Book now (board.ts nextLookT; limitsui.ts nextLookHH), here and in stuckPaysReach.
  stuckBidsReach: (n: number, place: string, mi: string, hh: string, look: string | null = null) =>
    `${mi === ZERO_MI ? `Truck ${n} is idle at ${place}. Nothing that starts where it is pays at Book now. As things stand, your dispatcher bids at ${hh}.` : `Truck ${n} is idle at ${place}. Nothing within your dispatcher's ${mi} mi pays at Book now. As things stand, your dispatcher bids at ${hh}.`}${look ? stuckLook(look) : ""}`,
  // Page batch P15, item 1: `hh`, the next round's hour, where the engine's answer reads that round for the truck and holds
  // no bid (the Next load card's insteadNoBid under it): the round is named and nothing promised for it.
  stuckPaysReach: (n: number, place: string, mi: string, hh: string | null = null, look: string | null = null) =>
    `${mi === ZERO_MI ? `Truck ${n} is idle at ${place}. Nothing that starts where it is pays.` : `Truck ${n} is idle at ${place}. Nothing within your dispatcher's ${mi} mi pays.`}${hh ? ` The next round is at ${hh}. As things stand, your dispatcher has no load to bid on.` : ""}${look ? stuckLook(look) : ""}`,
  // After either, on the wall card (Fleet.tsx IdleAlerts) and the sat card, when the truck's first Next load card (limitsui.ts
  // nextThree, one pick) is past that reach, pays over 0 at Book now and the owner may book it now (sitsui.ts bookableNow):
  // its lane, empty miles and profit, the card's own figures.
  // Page batch P16, item 4 (the wall card's heading and Needs you's row, logic.tsx wallLine, in place of NEEDS.stuck with
  // WALL's vetting words): every load in reach is held back by its poster's vetting (board.ts vetWall; fraud.ts
  // vettingBlock, fraud.vetting): `held`, how many of them; `kind`, "strict" (`days` in business and `loads` delivered,
  // against yours, `d` and `l`), "strictDate" (the loads are there; only the days, reached on `date`), "standard" (`days`
  // in business, reached on `date`). Strict vetting also passes a carrier a year in business (strict.orAuthorityDays),
  // which no first-year company reaches, so the line leaves it out.
  // `people`: a world of people's companies (population.humansOnly), where the game runs no broker and the loads that vet are
  // hot loads, vetted by their shippers, and freight a player posts with vetting set; the line says the loads vet.
  // `nc`: standard vetting's other way in, loads delivered (brokerrules.ts newCarrier); shut once a booked load wasn't hauled.
  stuckVet: (truck: number, place: string, held: number, kind: "standard" | "strictDate" | "strict", days: number, loads: number, d: number, l: number, date: string, people = false, nc: NewCarrier | null = null) =>
    `Truck ${truck} is idle at ${place}. ${people ? (held === 1 ? "1 load near here vets its carrier" : `${held} loads near here vet their carriers`) : held === 1 ? "1 load near here is from a broker that vets" : `${held} loads near here are from brokers that vet`}${kind === "standard" ? "" : " strictly"}. ${
      kind === "strict" ? `You need ${days} days in business and ${loads} loads delivered, and you have ${d} ${d === 1 ? "day" : "days"} and ${l} ${l === 1 ? "load" : "loads"}.` : kind === "standard" && nc && !nc.missed ? `You need ${countWord(nc.need)} loads delivered, and you have ${nc.have}. Or you can wait: you reach ${days} days in business on ${date}.` : `You need ${days} days in business, and you reach that on ${date}.${kind === "standard" && nc ? " Delivering loads won't get you in sooner, because you've released or missed one." : ""}`
    }`,
  // Page batch P16, item 4: under that heading on the wall card (ui/panels/Fleet.tsx IdleAlerts), the ways the card itself
  // shows: `farther`, a load farther out the owner may Book now (the card's wallFarther line, or a Book now way among its
  // ways); `move`, its run buttons (`label`, where they are: "Ways out" over WaysOutRows, "Run empty" in the sat ways).
  // Null with neither on the card.
  vetOpen: (farther: boolean, move: string | null): string | null =>
    farther && move ? `Other loads are open to you. Press Book now on one farther out, or move the truck (${move}, below).` : farther ? "Other loads are open to you. Press Book now on one farther out." : move ? `Other loads are open to you if you move the truck (${move}, below).` : null,
  stuckFarther: (from: string, to: string, mi: string, profit: string) => `Farther out you can book ${from} → ${to} yourself: ${mi} mi empty, profit ${profit}.`,
  // Page batch P6, C3: the board's grey for a load the owner may not take that is neither held for local carriers nor
  // released by them (a tender to another carrier or a brokerage's hold, which the board skips, so in practice unseen).
  // No "yet": the tender or the hold may never come to the owner.
  wallNotOffered: "You can't take this one right now.",
  // After the promise, when the company's dispatch team covers under all its trucks (the engine's mayBeSkipped).
  // Page batch P15, item 8(a) (the idle card: ui/panels/Fleet.tsx's wall card, ui/SitsUI.tsx SatCard; sitsui.ts sitCostLine):
  // what sitting costs a day by the engine's rules: the diesel an idle crewed truck burns, charged as each day ends, and per
  // diem where it is charging now (a full day idle away from home).
  sitCost: (fuel: string, perDiem: string | null) =>
    `Sitting costs about ${fuel} FD a day in fuel, charged at the end of each day${perDiem ? `, and ${perDiem} FD a day in per diem while it sits away from home` : ""}.`,
  sitMayBeSkipped: "Your dispatch team can't cover every truck each round and might skip this one.",
  // Page batch P6, B1: the best load in reach pays the truck, but the engine's answer places no bid on it: its reason
  // (`why`, one of the won't clauses: wontFloorMost, wontNotDispatchers and the rest).
  sitWontBest: (from: string, to: string, why: string) => `Best in reach: ${from} → ${to}. Your dispatcher won't take it: ${why}.`,
  // Page batch P5, S3: before a best-in-reach load the owner's rules refuse, a load the dispatcher will bid on from its
  // ready day (the truck card's first Next load card ready later with no mark).
  // Page batch P7, item 5: "is ready Mon; your dispatcher bids on it then" read as "the truck sits till Monday", so the
  // next round leads (`hh`, its hour) and the later load comes second.
  // Page batch P19, item 2: `ahead` as bidsFrom's.
  sitLaterLead: (from: string, to: string, when: string, hh: string, ahead = 0) =>
    `As things stand, there's nothing your dispatcher would bid on at ${hh}. ${from} → ${to} is ready ${when}. It bids on that one ${bidsFrom(ahead, true)}, and on anything that turns up sooner.`,
  // Page batch P4, U3. After the reason ("Best in reach: …"), when the named load's profit is under 0 at every rate up to
  // its ceiling.
  sitNoRatePays: "That load doesn't pay this truck even at its ceiling.",
  // A truck due home whose dispatcher takes only loads toward home (standingOrders.ts homeward), none of them paying.
  // Page batch P15, item 10: `radius` as nextWontHome's.
  // Page batch P20, item 8: `lead`, the lead days with labor.homeRun.leadNoFarther (standingOrders.ts homeTakes).
  sitHomeOnly: (trailer: string, radius: string | null = null, lead = false) =>
    lead
      ? `Its driver is due home soon, so your dispatcher takes only loads that end no farther from home than this truck is now. No ${trailer} load in reach like that pays this truck.${radius ? ` ${homeCountAgain(radius)}` : ""}`
      : `Its driver is due home, so your dispatcher takes only loads toward home. No ${trailer} load in reach that way pays this truck.${radius ? ` ${homeCountAgain(radius)}` : ""}`,
  // Page batch P15, item 10 (ui/panels/Dispatcher.tsx, under "Head for home after"; limitsui.ts homeAfterLine): what the field
  // does, by the engine's rules (standingOrders.ts homePlan, labor.ts dailyDrivers, homeArrival, startHomeTime). `lead`, the
  // days before it in which the dispatcher takes only loads toward home (labor.dueHomePlan.leadDays; null with the plan off:
  // from the day itself); `rest`, the days off the home rule gives (its restDays); `radius`, map.nearbyRadiusMi.
  homeAfterRule: (lead: number | null, rest: number, radius: string) =>
    `${lead !== null ? `Starting ${lead} ${lead === 1 ? "day" : "days"} before that, your dispatcher takes only loads toward home. Once the days are up and the truck is within ${radius} mi of home, the driver starts ${rest} ${rest === 1 ? "day" : "days"} off.` : `Once the days are up, your dispatcher takes only loads toward home. When the truck is within ${radius} mi of home, the driver starts ${rest} ${rest === 1 ? "day" : "days"} off.`} ${homeCountAgain(radius)} To give days off anytime, use Home time on the truck's card.`,
  // Page batch P2, G9: the driver is due home and at home (whySits' home rule "none"): nothing leaves until the days off
  // end; `when` they end, once they have started (null: not yet).
  sitHomeNone: (when: string | null) => `Its driver is home and due days off, so your dispatcher won't book anything until they end${when ? `, ${when}` : ""}.`,
  // Page batch P5, B4: what is counted, never "the board is empty": loads the dispatcher would take today.
  // Page batch P12, item 4: at 0 empty miles, loads that start where the truck stands (here and in the two lines after).
  sitNothing: (trailer: string, mi: string) => (mi === ZERO_MI ? `There's no ${trailer} load your dispatcher would take today that starts ${STANDS}.` : `There's no ${trailer} load within ${mi} mi your dispatcher would take today.`),
  // Page batch P4b, item 3; P5, B4: nothing it would take today, and loads in reach it would take on a later day
  // (truckSits.ts WhySits.later: `n` of them, the earliest from `when`); it bids on a load only from its ready day.
  // Page batch P7, item 5: the next round (`hh`) leads, the later loads second.
  // Page batch P19, item 2: `ahead` as bidsFrom's.
  sitNothingLater: (trailer: string, mi: string, n: number, when: string, hh: string, ahead = 0) =>
    firstFit(...[false, true].map((short) => `${noneWithin(trailer, mi, hh)} ${n === 1 ? `1 load it would take is ready ${when}. It bids on that one ${bidsFrom(ahead, true)}, and on anything that turns up sooner.` : `${n} loads it would take are ready later, the first ${when}. It bids on each ${bidsFrom(ahead, false, short)}, and on anything that turns up sooner.`}`)),
  // Page batch P9, item 1 (the idle card), in place of sitNothingLater when the page can name a load the count counts
  // (sitsui.ts laterNamed): of those loads, the one with the most profit at Book now, its lane, its empty miles to the
  // pickup (`away`, the Next load card's), when it is ready and its profit (the Next load card's figure, sitsui.ts
  // profitSigned). `more`: how many more the count counts. `book`: Book now is on offer for it (its button sits under this
  // line, above the run); without, the line still names it and says when it is ready.
  // The producer's amendment: a load whose Book now is red (`profit` under zero, with no Book now on offer) gives no "profit
  // −144" beside "your dispatcher bids on it then": it says Book now would be red by that much, and that the dispatcher bids.
  // Page batch P19, item 2: `ahead` as bidsFrom's.
  // Page batch P20, item 6: cut to six lines at a phone's width (it ran to nine): the lead short, the others counted, and the
  // "if no one has booked it first" and "anything that turns up sooner" clauses left to Book it's own words. `wait`, about
  // how long the truck would wait at the pickup for the ready time if booked now (limitsui.ts readyWait, windows.ts canMake: it
  // sets out now), said with Book it, or null;
  // `first`, dispatcher.limits.bookNowFirst binds the company: from the day before the dispatcher may book it at Book now
  // (the look) or bid on it, so "tries for".
  sitNothingLaterNamed: (trailer: string, mi: string, hh: string, from: string, to: string, away: string, when: string, profit: string, more: number, book: boolean, ahead = 0, wait: string | null = null, first = false) => {
    void trailer;
    const loss = !book && profit.startsWith("−") ? profit.slice(1) : null;
    const lead = mi === ZERO_MI ? `Nothing ${STANDS} to bid on at ${hh}.` : `Nothing within ${mi} mi to bid on at ${hh}.`;
    const others = more > 0 ? ` ${more} more later.` : "";
    const verb = first ? "tries for" : "bids on";
    // Where the line runs past six lines, the last words shorten.
    return firstFit(...[0, 1, 2].map((cut) => `${lead} ${from} → ${to}, ${away} mi away, is ready ${when}${loss ? `. ${bookNowRed(loss)}.` : `: profit ${profit}.`}${others} ${book ? `Book it to hold it${wait ? ` (a wait of about ${wait})` : ""}${cut > 1 ? ", or your" : ", or leave it and your"}` : "Your"} dispatcher ${verb} ${more > 0 ? `each ${ahead > 0 ? bidsFrom(ahead, true) : cut > 1 ? "from its day" : bidsFrom(0, false, cut > 0)}` : `it ${bidsFrom(ahead, true)}`}.`));
  },

  // Page batch P9, item 1: the button for that load, as the truck card's Next load names its Book now (nextCardBook), with the
  // idle card's second line under it (sitBookFacts).
  // Page batch P9, item 2 (the idle card, the sat card): the first tap on a way out that books a load, runs the truck empty or
  // sends it home turns its place into this row, and only its second button does it. The figures are the button's own:
  // the lane and its profit; the run's miles and what it takes from cash (runFd). `home`: the run is to the home hub.
  // Page batch P11, item 1: the row is the same for the truck card's Next load cards' Book now and the idle card's, and names
  // the empty miles to the pickup (`mi`, the card's own figure) beside the profit; a profit under zero (a Next load card's
  // Book now can be red) takes bookNowRed's words, as the idle card's named load says it. The action is "Book it". `to`
  // on a run (sitConfirmRun): the town it runs to, for the rows whose button named it (the truck card's Send to, the ways-out
  // list's, the idle card's run, What now?'s); null keeps "Send it?".
  // Page batch P12, items 1, 3 and 5: `red`, bookRed's sentence for a load red at Book now (sitsui.ts bookRedLine), in place of
  // the profit clause on every Book now row (the load sheet's, the Next load card's, the idle card's); null keeps the old
  // clause. `wait`, sitConfirmWait for a truck that would wait for the load to be ready.
  sitConfirmBook: (from: string, to: string, mi: string, profit: string, red: string | null = null, wait: string | null = null) =>
    `Book it? ${from} → ${to} · ${mi} mi empty${red ? `. ${red}` : ` · ${profit.startsWith("−") ? bookNowRed(profit.slice(1)) : `profit ${profit}`}${wait ? "." : ""}`}${wait ? ` ${wait}` : ""}`,
  // Page batch P12, item 5: after the confirm's figures, for a load the truck would wait for (its plan's loading later than its
  // arrival, windowsui.ts truckPlan): `here`, the pickup is where the truck stands; `when`, loading starts.
  sitConfirmWait: (here: boolean, when: string) => `The truck waits ${here ? "here" : "at the pickup"} until ${when}.`,
  // Page batch P16, item 8: the run home's row in the buttons' words: "Run it home, then keep working?".
  sitConfirmRun: (mi: string, fd: string, cash: boolean, home: boolean, to: string | null = null) => `${home ? "Run it home, then keep working?" : to ? `Send it to ${to}?` : "Send it?"} ${mi} mi empty · ${runFd(fd, cash)}`,
  // Page batch P13, item 9: after sitConfirmRun's figures on a run to a town (the truck card's Send to, the ways-out list,
  // What now?), when no load there pays this truck (exits.ts paysFrom at 0).
  runNothingPays: "Nothing there pays this truck today.",
  sitConfirmCancel: "Cancel",
  sitConfirmBookGo: "Book it",
  sitConfirmRunGo: "Run empty",
  sitConfirmHomeGo: "Run home",
  // Page batch P11, item 1, the truck card's two "Send home after this run" buttons (and Needs you's "Send home when idle",
  // which queues the second): the order has no action that calls it off (actions.ts send_home sets Truck.homeAfter or the
  // drivers' wantsHome; nothing clears either but the trip itself), and a load booked ahead goes first (trips.ts setIdle).
  // Back to work: the run home starts once a job ends with nothing booked ahead, from that job's end (`from`, its town, and
  // `mi`, the engine's own leg miles to the home hub's town, world.ts placeLegMiles, as trips.ts startEmptyRun drives it;
  // null when no job is named or it ends at home). Home time: the queued line's own rule (homeQueuedRule), and the days off.
  // Page batch P13, item 6: the run's cost from the job's end beside its miles (`fd`, by the idle row's estimate, trips.ts
  // emptyRunCost, for the truck as it will stand there; `cash`, the figure is what leaves cash, as runFd says), and the
  // close "Once set, it can't be called off." in place of "You can't call it off." (it sat over a Cancel button). Item 3:
  // `due`, homeMinimumDue's sentence for a leased truck whose days off run past the week's close, before the close.
  // Page batch P16, item 8: in the buttons' words; `load`, a load in hand (Truck.loadId), as the button says.
  afterHomeConfirm: (from: string | null, mi: string | null, fd: string | null = null, cash = false, load = false) =>
    // Page batch P17, item 10(a): the run's figures join the sentence before them, as on the days-off row.
    `Run it home after this ${load ? "load" : "run"}, then keep working? It runs home empty once a job ends with no load booked ahead${from && mi ? `: from ${from} about ${mi} mi${fd ? `, ${runFd(fd, cash)}` : ""}` : ""}. ${AFTER_SET}`,
  // Page batch P14, item 7: `run`, afterDaysRun, before the lease line: the run home from the job's end, as the Send home row gives it.
  // Page batch P20, item 8: `callOff`, labor.homeRun.callOff binds the company (dispatcherLimits.ts homeCallOffOn): the
  // call_off_home action takes the order off until the days off start, so the row says so in place of AFTER_SET.
  afterDaysConfirm: (mi: string, waitDays: number, days: number, due: string | null = null, run: string | null = null, load = false, callOff = false) =>
    // Page batch P17, item 10(a): the rule short (homeQueuedShort) and the run's figures (afterDaysRun) in its sentence.
    `Head home after this ${load ? "load" : "run"} for ${days} ${days === 1 ? "day" : "days"} off? ${homeQueuedShort(mi, waitDays)}${run ? `: ${run}` : ""}.${due ? ` ${due}` : ""} ${callOff ? CALL_OFF_UNTIL : AFTER_SET}`,
  // Page batch P14, item 7 (the truck card's Home time after this run, sitsui.ts afterHomeTap): the run home empty from the
  // job's end (`from`), its miles and its cost (sitsui.ts afterRunHome), the Send home after this run row's own figures.
  // Page batch P17, item 10(a): a clause of afterDaysConfirm's rule sentence, after its "or empty once…".
  afterDaysRun: (from: string, mi: string, fd: string, cash: boolean) => `from ${from} ${mi} mi, ${runFd(fd, cash)}`,
  // Page batch P11, item 1, Return lease (the truck card, and What now?'s lease answer): what actions.ts return_lease does
  // (capacity.ts returnLease, world.ts detachTruck): the truck goes back to the lessor; its crew stays on with no truck
  // (`crew`: "you" for the owner, else the driver's name; null with none seated); its lease deposit comes back to cash
  // (world.ts refundLeaseDeposit; `deposit` null at 0).
  // `trailer`: an owned trailer hooked to it goes off your books with it (assets on).
  returnLeaseConfirm: (truck: number, crew: string | null, deposit: string | null, trailer = false) =>
    `Return Truck ${truck}'s lease? It goes back to the lessor${crew === null ? "" : crew === "you" ? ", and you stay on with no truck" : `, and ${crew} ${crew.includes(" and ") ? "stay" : "stays"} on with no truck`}.${trailer ? " Your trailer goes with it and comes off your books." : ""}${deposit ? ` Its ${deposit} FD deposit comes back to cash.` : ""} It can't be undone.`,
  returnLeaseGo: "Return lease",
  // Page batch P13, item 11: on the truck card, in Return lease's place while the engine refuses it inside the lease's
  // minimum term (capacity.ts returnLease; freeEntry.leases.minTermDays): the day it opens ("Thu Feb 8") and the term.
  returnLeaseOpens: (day: string, days: number) => `You can return this lease from ${day}. It runs at least ${days} days.`,
  // Page batch P11, item 1: Fix N defects (the truck card, Needs you): the button's own figure, from cash (actions.ts
  // fix_defects bills it at the hub's shop).
  fixConfirm: (n: number, fd: string) => `Fix ${n === 1 ? "1 defect" : `${n} defects`}? ${fd} FD from cash`,
  fixGo: "Fix",
  // Page batch P11, item 1: Send (driver) from (town) on a truck with no driver (labor.busToTruck): the ride's own figures, the
  // button's (busui.ts rideWords), the fare from cash.
  riderConfirm: (name: string | null, from: string, time: string, fare: string) => `Send ${name ?? "yourself"} from ${from}? ${time} · ${fare} FD from cash`,
  riderGo: "Send",
  // Page batch P11, item 1: Needs you's Accept on a contract tender: it books the load for the truck named.
  tenderConfirm: (truck: number, from: string, to: string) => `Accept it? Truck ${truck} takes ${from} → ${to} at your contract rate`,
  tenderGo: "Accept",
  // Page batch P11, item 9 (Fleet.tsx, the muted line under a load's Release button, booked ahead or the one it heads to):
  // the release's rule (windows.ts releaseLoad: windows.cancelClaimShare, early until windows.urgencyRounds before the
  // pickup closes, urgent in them), in the explain's own terms (claim.lost), with its shares (`early`, `urgent`: "5%")
  // and when the larger starts (`from`, null once it has).
  releaseRule: (early: string, urgent: string, from: string | null) =>
    from ? `Releasing this load costs ${early} of its pay as booked until ${from}, then ${urgent} in the last rounds before its pickup closes.` : `Releasing it now costs ${urgent} of its pay as booked: it's in the last rounds before its pickup closes.`,
  // Page batch P11, item 5: the load sheet's market line, beside its reload line (LOAD.reloadAt, LOAD.reloadValue): the
  // delivery's town and the hub card's word and figure (hubcard.ts marketLine; HUB_CARD.perTruck's words).
  marketAt: (town: string) => `Market at ${town}`,
  marketValue: (word: string, ratio: string) => `${word} · ${ratio} loads per truck`,
  // Page batch P11, item 1: Rent on the truck card (assets on): the trailer picked, its week from cash (trailers.ts
  // billRentals) and the minimum term (assets.rental.minWeeks).
  rentConfirm: (trailer: string, fd: string, weeks: number) => `Rent a ${trailer}? ${fd} FD per week from cash, ${weeks} ${weeks === 1 ? "week" : "weeks"} minimum`,
  rentGo: "Rent",
  // Page batch P11, item 1: "Return to its owner" (the truck card's, for a truck leased in from another player): what
  // actions.ts return_lease does for it (playerLeases.ts endPlayerLease): inside the lease's minimum term the weeks left come
  // from cash (`owed`, null past it); its crew stays on with no truck (`crew`: "you", the names, or null); it goes back to
  // its owner's fleet.
  ownerReturnConfirm: (truck: number, crew: string | null, owed: string | null) =>
    `Return Truck ${truck} to its owner?${owed ? ` The rest of the lease's minimum term, ${owed} FD, comes from cash.` : ""}${crew === null ? "" : crew === "you" ? " You stay on with no truck." : ` ${crew} ${crew.includes(" and ") ? "stay" : "stays"} on with no truck.`} It can't be undone.`,
  ownerReturnGo: "Return it",
  // Page batch P11, item 1: a yard trailer's Refurbish (the Truck tab's yard card): its price from cash and its day in the
  // shop (actions.ts refurbish_trailer; assets.trailer.refurbFd). `trailer`: its name, as the yard's row gives it.
  refurbConfirm: (trailer: string, fd: string) => `Refurbish the ${trailer.toLowerCase()}? ${fd} FD from cash · in the shop for a day`,
  refurbGo: "Refurbish",
  // Page batch P10, item 1 (the truck card's "Home time · N days off", "Send home now · Home time · N days off" and What
  // now?'s home-due "Send home", each of which runs the truck home empty and then gives days off): the same row, with the
  // run home's miles and what it takes from cash (runFd) and the days off. "Send home · back to work" and "Send home now ·
  // back to work" take sitConfirmRun's home row and sitConfirmHomeGo.
  // Page batch P13, item 3: `due`, homeMinimumDue's sentence for a leased truck whose days off run past the week's close.
  // Page batch P16, item 8: in the button's words, "Run it home for N days off?".
  homeConfirmDays: (mi: string, fd: string, cash: boolean, days: number, due: string | null = null) => `Run it home for ${days} ${days === 1 ? "day" : "days"} off? ${mi} mi empty · ${runFd(fd, cash)}${due ? `. ${due}` : ""}`,
  // Page batch P13, item 3: after a Home time row's figures (idle, and after this run), for a leased truck whose week's
  // minimum is not all paid and whose days off run past the week's close (`closes`, "Mon 00:00"): what is still unpaid, the
  // truck card's minimum less its paid as shown.
  // Page batch P15, item 7: `pays`, what the lessor's share of the load in hand pays of it when it delivers before the close
  // (sitsui.ts minimumPaidByLoad): "all", or a figure under the unpaid; null, the line as before.
  // Page batch P17, item 10(a): shorter. A load's share pays only where minimumPaidByLoad finds it delivers before the close;
  // `rest`, the unpaid less what it pays (whole FD), what is still due at the close.
  homeMinimumDue: (closes: string, unpaid: string, pays: string | null = null, rest: string | null = null) =>
    pays === "all"
      ? `This load pays the ${unpaid} still owed on the lease minimum.`
      : pays !== null
        ? `This load pays ${pays} of your unpaid ${unpaid} lease minimum, leaving ${rest ?? unpaid} due ${closes}.`
        : `The ${unpaid} still owed on the lease minimum is due ${closes}.`,
  homeConfirmDaysGo: "Run home",
  // The producer's amendment (page batch P16): the after-this-load row for days off (afterDaysConfirm) goes home on a load
  // or empty, so its button does not say "Run home".
  afterDaysConfirmGo: "Head home",
  // Page batch P5, B4: after either, when the board holds `n` more loads in reach for the trailer that it won't take. Only
  // the Next load cards (profitable loads, three at most) say why, so the line names none.
  sitNothingOthers: (n: number) => `The board has ${n} ${n === 1 ? "load" : "loads"} in reach that it won't take.`,
  // Page batch P6, A2 and B1: in place of those, the loads in reach the engine's answer holds for local carriers at the next
  // round (NoBidWhy notDispatchers "local"), and when the first opens to everyone (`when`, a day and time).
  sitNothingLocal: (n: number, when: string) => `${n === 1 ? "1 load in reach is" : `${n} loads in reach are`} held for local carriers next round${n === 1 ? ". It opens" : ". They start opening"} to everyone at ${when}.`,
  // Page batch P6, A6: on the idle card from a day with no load, with the empty-run rule on and no reposition order: the
  // dispatcher never moves the truck empty, so the run is the owner's call. The writer's pass of 2026-12-09: "to find a
  // load", as a driver due home still runs home on its own; "keeps looking", true at the reach's widest too.
  sitRunYours: "Your dispatcher won't run this truck empty to find a load. That's your call: run it, or wait while it keeps looking.",
  // Page batch P6, A6: the run button's name, with its facts on a second line set apart (sitRunFacts, satRunFacts).
  sitRunName: (hub: string) => `Run empty to ${hub}`,
  // The run by the run test (truckSits.ts bestRunFor): its miles, what it takes, the drive, and the loads there.
  sitRunFacts: (mi: string, fd: string, pays: number, afterRun = true, cash = false, time: string | null = null) =>
    `${mi} mi · ${runFd(fd, cash)}${time ? ` · ${time}` : ""} · ${pays} ${pays === 1 ? "load there pays" : "loads there pay"}${afterRun ? " even after the run" : " this truck"}`,
  // The first way out (exits.ts exitsFor), when the run test names none. Page batch P2: `cash` (G2), `time` the driving
  // time with the arrival (G8), `pays` null for no count (G3).
  satRunFacts: (mi: string, fd: string, pays: number | null, cash = false, time: string | null = null) => `${mi} mi · ${runFd(fd, cash)}${time ? ` · ${time}` : ""}${paysPart(pays)}`,
  // At 48 h idle, the truck's one card, first in Needs you and on the Truck tab. `days`: the one clock, "2 d 22 h" (page
  // batch P6, A7: the figure the card's body gives).
  satTitle: (truck: number, days: string, place: string) => `Truck ${truck}: no load for ${days}, now at ${place}`,
  // `paid` null: the minimum is met (never "X of Y" with X over Y).
  // Page batch P12, item 10: `closes`, as leasedMinimum's.
  // Page batch P13, item 3: `share`, the lessor's share of each load, which pays it, said while part is unpaid.
  satRent: (paid: string | null, minimum: string, closes: string | null = null, share: string | null = null) =>
    `This week's lease minimum: ${paid === null ? "met" : `${paid} of ${minimum} paid${closes ? `${share ? ` · ${minimumPaysIt(share)}` : ""} · the rest comes out of cash when the week closes, ${closes}` : ""}`}.`,
  // Page batch P12, item 4: at 0 empty miles.
  satLooks: (mi: string) => (mi === ZERO_MI ? `Your dispatcher looks only at loads that start ${STANDS}.` : `Your dispatcher looks ${mi} mi out now.`),
  // Its ways out by reason (ruling 7 of 2026-12-08), the same on the idle card from 24 h: at most three, one tap each, in
  // this order: the owner's own move on the named load, the one order change, a run empty. They stack full width, wrap
  // and stand at least 40 px (page.html .satways).
  // `pay`: the owner's pay as the driver on the load, beside its profit (ruling 1 of 2026-12-08), null for a hired driver.
  satBook: (from: string, to: string, profit: string, pay: string | null) => `Book now: ${from} → ${to} · profit ${profit}${pay ? ` · your pay ${pay}` : ""}`,
  // Bids losing: the bid sheet for the named load. Page batch P1, B1: the toast when that load has gone by the press.
  sitBid: (from: string, to: string) => `Bid by hand on ${from} → ${to}`,
  // Page batch P7, item 6: the Bid by hand button's second line, from the load sheet's figures (a mile).
  sitBidNote: (clears: string, be: string) => `Bids clear near ${clears}; break-even ${be}.`,
  // Page batch P7, item 4: the Book now button's second line, from the load sheet's figures (empty miles, the cash at delivery).
  sitBookFacts: (mi: string, cash: string) => `${mi} mi empty · cash ≈ ${cash}`,
  // Page batch P12, item 5, in place of sitBookFacts on the idle card: the empty miles, and for a load ready later when it is
  // ready ("0 mi empty · ready Wed 18:00"). The cash stays on the load sheet.
  sitBookFactsReady: (mi: string, ready: string | null) => `${mi} mi empty${ready ? ` · ready ${ready}` : ""}`,
  // Page batch P12, item 5: the idle card's Book now for a load ready later (in place of nextCardBook there): its profit, and
  // your pay where the owner drives (satBook's figures without the lane, which the line above names).
  sitBookShort: (profit: string, pay: string | null) => `Book now · profit ${profit}${pay ? ` · your pay ${pay}` : ""}`,
  sitBidGone: (from: string, to: string) => `${from} → ${to} is gone from the board.`,
  sitBidGoneAny: "That load is gone from the board.",
  // The Loads tab opened from that button: it lists to the truck's empty miles now (the widened figure), and says so;
  // page batch P3, H1: the owner may now take them by hand as far (actions.ts handReachMi), so the line says only that.
  // Page batch P3, H1: the guide's sentence on the hand reach, after the base figure (actions.ts handReachMi).
  guideHandReach: "When your dispatcher looks farther for a truck, because of your empty miles or because the truck has been sitting, you can book or bid that far by hand too.",
  // The guide's Standing orders table (guide/operations.ts), with dispatcher.limits on. The "Max empty miles" row's figure,
  // the top of the form's field (dispatcherform.ts: dhCapLimits with the limits on, else DH_CAP).
  guideEmptyMi: (cap: string) => `How far a truck will run empty to a pickup (up to ${cap})`,
  // After it, with the reach on (dispatcherLimits.ts reachLimit): `after`, bookNow.desperation.idleHours in words ("a day");
  // `times`, reachTimes of reach.capMult; `cap`, reach.capMi (null: no cap in miles).
  // Page batch P9, item 5: the rate, `perDay` (reach.perDay) of the figure each day; the old line said "looks farther each day".
  guideEmptyMiReach: (after: string, times: string, cap: string | null, perDay = 1) =>
    `Once a truck has had no load for ${after}, your dispatcher adds ${stepAgain(perDay, "your figure")} each day, a little every hour, up to ${times} your figure${cap ? ` and never past ${cap} mi` : ""}.`,
  // Page batch P12, item 4: the same row's last sentence, what 0 does (dispatcherLimits.ts reachMi of 0 is 0 every day).
  guideEmptyMiZero: `At 0, it takes only loads that start ${STANDS}, and it never looks farther.`,
  // Page batch P12, item 4: Save's toast when the empty miles typed are not the miles saved (Dispatcher.tsx): `mi` the figure
  // written, `most` true when the field's top held it, false when its least (0) did.
  // Page batch P17, item 13(a) (ui/panels/Dispatcher.tsx savedToast): a floor typed over the engine's bound, saved at it.
  savedFloorCut: (most: number) => `Floor saved as +${most}%, the most allowed.`,
  savedEmptyMi: (saved: string, mi: string, most: boolean) => `${saved} Empty miles saved as ${mi}, the ${most ? "most" : "least"} allowed.`,
  // The empty-run row's lead, before the form's own hint (limitsRunHint) and limitsNoRunStays: a new dispatcher has no run order.
  guideRunOff: "This is off unless you turn it on.",
  // Page batch P10, item 5: the dispatcher form's contracts tick (ui/panels/Dispatcher.tsx, More rules), its select after it,
  // read by the form and the guide's table alike; and the guide's rows for the form's fields that had none. The bid row: the
  // field's label follows the saved bid order's way of pricing (clearsNear as a player switches it on, break-even plus after
  // Defaults; DISPATCHER.bidAtClears, DISPATCHER.bidAt). The cheap way out: `share`, dispatcher.limits.cheapOutShare in
  // words ("12%").
  contractsFormLabel: "Contracts: take offers from local shippers and",
  // Page batch P18, item 2: Defaults puts back a new game's rules (limitsui.ts defaultsOrders), so the field keeps its words
  // and reads `pct`.
  guideBidClears: (pct: number) => `Your dispatcher asks for what loads like it usually clear near, plus this share, and never less than your break-even on the load. Defaults sets it back to ${pct}%, the same as a new game.`,
  // Page batch P18, item 2 (ui/panels/Dispatcher.tsx, limitsui.ts defaultsTap): the form's Defaults asks first, in the form's
  // own words for each rule it sets: the bid's share (`pct`), the empty miles (`mi`), the home region (`region`, null with the
  // limits off, where the form has none) and the floor (`floor`, limitsFloorWords). Every tick under More rules goes off.
  // Page batch P22, item 5: what Put back does to each tick, from the orders it writes (limitsui.ts defaultsTap): `book`, the
  // order to book ticked, at the margin it is written with ("at your floor"), or null where it goes off; `off`, the ticks
  // under More rules it leaves unticked, by the form's short names; `nightStop`, the night-stop switch shown just under More
  // rules, which Put back leaves as it is (set_night_stop is its own action; the orders hold no night stop).
  defaultsAsk: (pct: number, mi: string, region: string | null, floor: string, book: string | null = null, off: readonly string[] = [], nightStop = false) =>
    `Put back a new game's rules? Bid at what loads usually clear near, plus ${pct}%, up to ${mi} mi empty.${region ? ` Home region: ${region}.` : ""} Floor: ${floor}.${book ? ` Book now: on, ${book}.` : ""}${off.length ? ` ${off.join(", ")}: off.` : ""}${nightStop ? " Stop in a town at night: no change." : ""}`,
  // The ticks' short names in it, and the order to book's margin.
  defaultsTicks: { bookNow: "Book now", cheapOut: "cheap way out", emptyRun: "empty run", contracts: "contracts" },
  defaultsBookAt: (pct: number, first: boolean) => (first ? (pct > 0 ? `at your floor plus ${pct}%` : "at your floor") : `at break-even plus ${pct}%`),
  defaultsGo: "Put back",
  guideCheapOut: (share: string) => `If a truck has been sitting, or its driver has been away from home a long time, this lets it take a load to a busier market for up to ${share} under break-even.`,
  guideContracts: "Your dispatcher signs the contracts local shippers offer you and puts their tenders (loads under a contract) on an idle truck within reach. The choice next to it sets when a tender can lapse because spot pays more. Letting one lapse counts as refusing it.",
  // The home region row (rule 3, region.ts placeEndsInRegion): a delivery within the radius of the home hub's town, or nearer
  // home than where the truck stands; `road`: the miles are the road's (board.roadMilesHuman). The second sentence is
  // limitsRegionNote's own; "Anywhere" is the region's own button (limitsRegionAny).
  guideRegion: (road: boolean) =>
    `Your dispatcher takes only loads that deliver within this many ${road ? "road " : ""}miles of your home hub. A load that brings the truck closer to home is always fine. Anywhere means it takes loads to any destination.`,
  boardReachFromCard: (truck: number, mi: string) => `Showing loads up to ${mi} mi empty. That's as far as your dispatcher looks for Truck ${truck} right now.`,
  // Page batch P1, A3: the Loads tab's view toggle on a laptop, cards or the table (the table's own button is BOARD.table).
  boardCards: "Cards",
  boardViewLabel: "Show the loads as",
  // Page batch P1, B3: under each button that changes the standing orders (the reach, the floor, the region, the cheap
  // way out, the empty runs), a second line.
  sitOrderNote: "This changes your standing orders for every truck. You can change it back in the dispatcher's form.",
  // Page batch P1, C3: under the owner's own run button when the notice names another town (the notice is the dispatcher's
  // pick when it posted; the button is the best run now). `hub`: the notice's town.
  sitRunNotNotice: (hub: string) => `The notice names ${hub}, the best run when it was posted. This one is the best now.`,
  // Region: the smallest region that takes the load in (`mi` null: anywhere), and its toast.
  sitWiden: (mi: string | null, home: string) => (mi === null ? "Let it go anywhere · a load can take the truck anywhere" : `Widen home region to ${mi} mi · a load can take the truck that far from ${home}`),
  sitWidenDone: (mi: string | null) => (mi === null ? "Home region: anywhere" : `Home region widened to ${mi} mi`),
  // Nothing in reach: the owner's empty miles raised to reach the nearest load that pays (rounded up to 50), and its toast.
  // Page batch P1, B2: the label gives the owner's new figure (`was`: the figure now); the toast gives the figure set and
  // how far the truck looks now (dispatcherLimits.ts reachLimit), and why it is wider (`sat`: how long with no load, null
  // when it is not wider).
  sitReach: (mi: string, was: string) => `Set empty miles to ${mi} (now ${was})`,
  sitReachDone: (mi: string, truck: number, now: string, sat: string | null) =>
    sat ? `Empty miles set to ${mi}. Truck ${truck} looks ${now} mi out now, wider because it has had no load for ${sat}.` : `Empty miles set to ${mi}. Truck ${truck} looks ${now} mi out now.`,
  // Margin: `from` the floor's margin now ("+5%").
  satFloor: (from: string) => `Set floor to break-even (now ${from}) · it can take loads that only cover costs`,
  satFloorDone: "Floor set to break-even",
  satCheapOut: (fd: string, miles: string) => `Allow Cheap way out · it can lose up to ${fd} FD on ${/^(8|11|18)/.test(miles) ? "an" : "a"} ${miles}-mi load`,
  satCheapOutDone: "Cheap way out is on. Your dispatcher can go a bit under break-even on a load to a busier market",
  // Page batch P2, G6: a truck at the shipper whose load's ready time is still to come (status "loading").
  waitingForLoad: (place: string, ready: string) => `Waiting at ${place} for the load, ready ${ready}`,
  // Page batch P2, G10: canMake's refusal for an arrival before the close with less than windows.planMarginMinutes to spare.
  cantPickupTight: (truck: number, place: string, at: string, margin: string, closes: string) => `Truck ${truck} reaches ${place} ${at}, less than ${margin} before the pickup closes, ${closes}. That's too tight to plan on.`,
  // Page batch P2, G5: the load sheet's line for the truck when loading starts later than it arrives (copy-windows.ts
  // agreeTruck, with the wait said).
  agreeTruckWaits: (truck: number, free: string, place: string, at: string, arrive: string, loads: string, delivers: string, spare: string) =>
    `Truck ${truck}: ${free ? `free ${free} at ${place}, ` : ""}at ${at} by ${arrive}, waits until ${loads} to load, delivers about ${delivers}, ${spare} to spare.`,
  // Page batch P14, item 2 (ui/panels/Dispatcher.tsx, under "Bid at what loads usually clear near, plus"), the bid order's
  // rule (standingOrders.ts priceLoad): the ask is the clearing rate plus the percent, never under break-even, and the rate
  // never under the floor (floorRate: break-even, read with the empty miles to the pickup, plus the margin, eased by
  // desperation); a floor over what the load may pay at most gets no bid (board.refuseOverCeiling).
  bidFloorLine: "It never bids under your floor for the load. That's your break-even, counting the empty miles to the pickup, plus your margin, and it eases as the truck waits. If loads clear under that, your dispatcher bids the floor, or nothing if the load can't pay it.",
  // Page batch P14, item 2: in Needs you and on the idle card, after sitLosing's last bid: the floor's margin as set
  // (`floor`, limitsFloorWords) and the form's least (0), and the owner's own way past it.
  losingWhat: (floor: string, least: boolean) =>
    `Your floor is set at ${floor}${least ? ", the lowest setting." : ". You can lower it as far as break-even."} You can still book a load under it by hand with Book now.`,
  // Page batch P14, item 1 (ui/MonthReport.tsx MonthCard), for a month in which the owner drew pay as the driver: the
  // heading leads with profit as the pay cards do (`profit` and `kept` signed whole FD, "+749", "−80"; a Kept under zero
  // reads "lost", as MONTH.header).
  monthHeaderProfit: (month: string, profit: string, kept: string) => `${month} · profit ${profit} FD · ${/^[−-]/.test(kept) ? `lost ${kept.slice(1)}` : `kept ${kept.replace(/^\+/, "")}`} FD`,
  // Page batch P14, item 1: the two rows under Kept, in place of MONTH.draw's muted line: the month's draw (labor.owner
  // drawStays: priced into every card's Profit, kept in the company's cash), then Kept less it.
  monthPayRow: "Your pay as the driver, which stayed with the company",
  monthProfitRow: "Profit, with your pay counted as a cost",
  // Page batch P14, item 1: the muted sentence under them, from the pay cards to that profit, in place of monthDelivered.
  // The cards' sum (`sum`, signed) and its split by who booked; one side with no loads is left out.
  monthCards: (sum: string, dLoads: number, dProfit: string, oLoads: number, oProfit: string) =>
    `Your loads' pay cards add up to ${sum} (${dLoads > 0 && oLoads > 0 ? `${dLoads} your dispatcher booked, ${dProfit}; ${oLoads} you booked, ${oProfit}` : dLoads > 0 ? `${dLoads === 1 ? "1 load" : `${dLoads} loads`}, all booked by your dispatcher` : `${oLoads === 1 ? "1 load" : `${oLoads} loads`}, all booked by you`}).`,
  // The cards' sum less the profit row (Kept with no owner's pay), in whole FD as shown, when over 0: the costs no card
  // carried, by kind (monthKind), and when the month also had income on no card, that it is net of it (`income`).
  monthOffCosts: (fd: string, kinds: string, income: string | null) =>
    income === null ? `${fd} of the month's costs weren't on any load's card: ${kinds}.` : `${fd} of the month's costs weren't on any load's card, after taking off income that wasn't on one either: ${kinds}, minus ${income}.`,
  // Under 0: income on no card came to more than the costs on none.
  monthOffIncome: (fd: string, income: string, kinds: string | null) =>
    `Outside your loads' cards, the month took in ${fd} more than it spent: ${income}${kinds ? `, minus ${kinds}` : ""}.`,
  // A difference no kind carries: each card's rounding to whole FD (a few FD at most).
  monthOffRounding: (fd: string) => `The cards and the books differ by ${fd} FD, because each card is rounded to whole FD.`,
  // The producer's amendment: a difference past the cards' rounding with no kind to name (a month kept before this batch).
  monthOffCostsBare: (fd: string) => `${fd} of the month's costs weren't on any load's card.`,
  monthOffIncomeBare: (fd: string) => `Outside your loads' cards, the month took in ${fd} more than it spent.`,
  monthLeaves: (profit: string) => `That leaves ${profit}.`,
  monthLeavesKept: (kept: string) => `That leaves Kept at ${kept}.`,
  // The kinds, each in its Spent row's or Money's words (books.ts OffCard). `runsPay`: the runs with the owner's pay for
  // driving them (the month's draw over the cards' own).
  monthKind: {
    minimum: "the weekly lease minimum",
    minimumShort: "the unpaid lease minimum at the week's close",
    lessor: "other charges from the lessor",
    fuelTax: "fuel tax",
    idleFuel: "fuel while idle or resting",
    runs: "runs with no load (their fuel, tolls and upkeep)",
    runsPay: "runs with no load (their fuel, tolls and upkeep, and your pay for driving them)",
    pay: "your pay for miles no load's card counted",
    perDiem: "per diem",
    bus: "bus fares",
    wages: "other wages",
    overhead: "office, permits and bonds",
    taxes: "taxes",
    insurance: "insurance",
    maintenance: "maintenance and repairs",
    yard: "yard and parking",
    fines: "fines and tickets",
    claims: "claims",
    interest: "loan interest",
    idle: "idle fees",
    otherOut: "other costs",
    settlement: "settlement fees",
    carrierPay: "carrier pay",
    fuel: "other fuel",
    tolls: "tolls",
    fees: "fees",
    goods: "goods sold to the market",
    otherIn: "other income",
  } as Record<string, string>,
  // A cost kind that came back into cash on net in the month (a refund, a claim paid to you), named as income.
  monthKindBack: (kind: string) => `${kind} paid back to you`,
  // Page batch P15, item 3(a) (ui/MonthReport.tsx monthBridge): a kind with its figure in whole FD, in the sentence's list,
  // where the figures make the sentence's total as shown ("the weekly lease minimum, 1,273").
  monthKindFd: (kind: string, fd: string) => `${kind}, ${fd}`,
  // The producer's amendment to item 3(a): after the list, where the kinds' whole figures miss the sentence's total by no
  // more than rounding to whole FD can make: what they come to (`listed`) and how far that is from the total (`rest`). It
  // names no cause: a few FD of the owner's pay on miles no card counted can sit inside it (monthBridge's `noise`).
  // Page batch P17, item 7 (ui/MonthReport.tsx lessorNoteOf, under the month's lessor row): the pay cards' lessor rows
  // (`cards`), and the rest of the row, the week's lease minimum (`other`), out of the lessor's share (`share`, "25%"); `split`
  // where part of the minimum went unpaid at a week's close and was charged from cash: the share's part and the cash part.
  // Page batch P18, item 6: `apart`, the two figures' sum (`total`) less the row as shown; where it is not 0, their sum and
  // how far it is from the row, each card's share being rounded to whole FD on its own.
  monthLessorNote: (cards: string, other: string, share: string, split: { share: string; cash: string } | null, apart = 0, total = "") =>
    (split
      ? `The lessor rows on your pay cards add up to ${cards}. The other ${other} is the weekly lease minimum: ${split.share} of it came out of the same ${share}, and ${split.cash} came from cash at a week's close.`
      : `The lessor rows on your pay cards add up to ${cards}. The other ${other} is the weekly lease minimum, paid out of the same ${share}.`) +
    (apart === 0 ? "" : ` Together that's ${total}, which is ${Math.abs(apart).toLocaleString("en-US")} ${apart > 0 ? "over" : "under"} this row because each card's share is rounded to whole FD.`),
  monthKindsRound: (listed: string, rest: string) => `Those add up to ${listed}, within ${rest} FD of it, because each figure is rounded.`,
  // Page batch P15, item 3(b) (ui/MonthReport.tsx, under the Maintenance row): the pay cards' cost rows against the books.
  // `upkeep`, the cards' Truck upkeep rows summed; `rows`, the card rows' names, Truck upkeep first; `cards`, those rows
  // summed; `parts`, the same costs as the books posted them on the loads (monthOnCardPart), each whole; `books`, their sum;
  // `apart`, the cards' sum less it, the cards' rounding one by one (0: nothing said).
  monthUpkeepNote: (upkeep: string, rows: string[], cards: string, parts: string[], books: string, apart: number) =>
    `The ${rows[0]} rows on your pay cards add up to ${upkeep}, and with their ${rows.slice(1).length > 1 ? `${rows.slice(1, -1).join(", ")} and ${rows[rows.length - 1]}` : rows[1]} rows they come to ${cards}. Each card estimates how its load's costs split into those rows, so only the total matches the rows here. For your loads, the books show ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]}. That adds up to ${books}${apart === 0 ? "" : `, ${Math.abs(apart).toLocaleString("en-US")} ${apart > 0 ? "under" : "over"} the cards because each card is rounded to whole FD`}.`,
  monthCardRow: { upkeep: "Truck upkeep", fuel: "Fuel", tolls: "Tolls", driver: "driver's pay" } as Record<"upkeep" | "fuel" | "tolls" | "driver", string>,
  monthOnCardPart: (line: string, fd: string) =>
    (({ fuel: `fuel ${fd}`, maintenance: `maintenance and repairs ${fd}`, tolls: `tolls ${fd}`, taxes: `sales tax on the upkeep ${fd} (under Taxes)`, wages: `a hired driver's pay ${fd}`, claims: `late claims ${fd}` }) as Record<string, string>)[line] ?? `${line} ${fd}`,
  // Page batch P15, item 3(b) (under the Taxes row): the month's taxes by part, each whole FD, when they make the row.
  monthTaxParts: (parts: string[]) => (parts.length > 1 ? `Of this: ${parts.slice(0, -1).join("; ")}; and ${parts[parts.length - 1]}.` : `All of it: ${parts[0]}.`),
  monthTaxPart: (k: string, fd: string) =>
    (({
      cards: `${fd} sales tax on your loads' truck upkeep, inside your pay cards' costs`,
      sales_tax: `${fd} sales tax on other bills`,
      holding_cost: `${fd} holding cost on cash over your working capital`,
      profit_tax: `${fd} profit tax`,
    }) as Record<string, string>)[k] ?? `${fd} other taxes`,
  // Page batch P15, item 9(b): under the month card's heading, the days it covers (ui/MonthReport.tsx monthSpan).
  monthSpan: (from: string, to: string) => `${from} to ${to}`,
  // Page batch P15, item 3(c): under the Starting money row in a company's first month (ui/MonthReport.tsx openingLine): the
  // starting money, what the books charged in the minute the company began (`cost`, by kind: `kinds`) and the cash after it.
  monthOpening: (grant: string, cost: string, kinds: string, opened: string) => `Of the ${grant}, ${cost} went to ${kinds} the day your company started, so you began the game with ${opened}.`,
  // Page batch P14, item 5: the cost chip's word for a per diem posting (labor.ts, ref "perdiem:{driver}"), in place of its
  // row's "wages and per diem" (moneymotion.ts costChipWord).
  chipPerDiem: "per diem",
  // Page batch P14, item 1: under Spent's Fuel row, the month's diesel burned idle or resting (books.ts OffCard idleFuelFd,
  // counted as Money's week counts it), whole FD.
  monthFuelIdle: (fd: string) => `of which ${fd} FD while idle or resting`,
  // Page batch P30, item 1: a bill between two companies the payer paid only in part, from what it held (solvency.ts
  // payCompany; the heldBack event), to the payer and to the payee; the rest held back, paid as the payer's cash recovers
  // (releaseOwed: owedPaid) or lost at a wind-up (settleOwed: owedLost, owedForfeited). `bill`, owedui.ts owedBill's words;
  // `paid` null when nothing was paid at once.
  heldBackYouPaid: (payee: string, bill: string, billFd: string, paid: string | null, held: string) =>
    `${paid ? `You paid ${payee} ${paid} FD of ${bill} (${billFd} FD). The other ${held} FD is held back for them` : `You couldn't pay ${payee} any of ${bill} (${billFd} FD). It is held back for them`} and goes to them as your cash recovers. If your company is liquidated first, they lose that money.`,
  heldBackPaidYou: (payer: string, bill: string, billFd: string, paid: string | null, held: string) =>
    `${paid ? `${payer} paid you ${paid} FD of ${bill} (${billFd} FD). The other ${held} FD is held back for you` : `${payer} couldn't pay you any of ${bill} (${billFd} FD). It is held back for you`}. You get it as ${payer}'s cash recovers, but you lose it if ${payer} is liquidated.`,
  owedPaid: (payer: string, paid: string, bill: string) => `${payer} paid you ${paid} FD it had held back for ${bill}.`,
  owedLost: (payer: string, lost: string, retired: boolean) => `${payer} ${retired ? "has left the market" : "was liquidated"}: the ${lost} FD it still held back for you is lost.`,
  owedForfeited: (payer: string, lost: string) => `${payer} still held back ${lost} FD for you. Your company was liquidated, so that money is lost.`,
  // The bills' words (owedui.ts owedBill, from the bill's ledger ref).
  owedBillLeaseWeek: (truck: number) => `the week's rent on Truck ${truck}`,
  owedBillLeaseTerm: (truck: number) => `the rest of Truck ${truck}'s lease term`,
  owedBillDetention: (load: number) => `detention on load #${load}`,
  owedBillLoadPay: (load: number) => `the pay for load #${load}`,
  owedBillParking: (truck: number) => `a night's parking for Truck ${truck}`,
  owedBillInvoice: "an invoice",
  owedBillLoad: (load: number) => `a bill on load #${load}`,
  owedBillShop: "a shop bill",
  owedBillOther: "a bill",
  // Page batch P30, item 1: at a person's company's wind-up start (solvency.ts startLiquidation; windUpSettled): what was
  // handed in to pay its debts. Either part left out at zero.
  windUpSettled: (deposit: string | null, paper: string | null) =>
    deposit && paper
      ? `The lessor's deposit of ${deposit} FD and ${paper} FD of invoices owed to you went to your company's debts.`
      : deposit
        ? `The lessor's deposit of ${deposit} FD went to your company's debts.`
        : `${paper} FD of invoices owed to you went to your company's debts.`,
  // At its restart (solvency.ts restart; restarted): the free lease, the days since the wind-up began, which wind-up this
  // was, and the invoices other companies owed it, not yet due, that went to the factor (`paper` null at none).
  restarted: (days: number, nth: string, paper: string | null) =>
    `Your company restarts on the free lease after ${days === 1 ? "1 day" : `${days} days`}. This was its ${nth} liquidation.${paper ? ` Other companies owed you ${paper} FD on invoices that weren't due yet. Those went to the factor, so your company gets nothing for them.` : ""}`,
  // Page batch P30, item 2: Money's card of bills held back (owedui.ts heldBackFor; Company.owedTo).
  heldTitle: "Held back",
  heldYouOwe: "You hold back for others",
  heldOwedYou: "Others hold back for you",
  heldRow: (name: string, fd: string, since: string) => `${name} · ${fd} FD · since ${since}`,
  heldTotal: (fd: string) => `${fd} FD total`,
  heldYouOweNote: "These are bills you couldn't pay in full from your cash and the Reserve. They get paid each week, oldest first, as your cash and the Reserve climb back to zero. If your company is liquidated first, the companies you owe lose that money.",
  heldOwedYouNote: "These are bills other companies couldn't pay you in full. You get each one as that company's cash recovers, but you lose it if the company is liquidated.",
  // Page batch P30, item 3: the debt countdown's explain row for the deposit the wind-up check counts (solvency.ts windUpFd,
  // leaseDepositFd), and the parts' words (reserveui.ts windUpParts).
  explainDepositRow: "The lessor's deposit",
  windUpCash: "Cash",
  windUpCashReserve: "Cash and the Reserve",
  windUpCashDeposit: "Cash and the lessor's deposit",
  windUpAll: "Cash, the Reserve and the lessor's deposit",
  // Page batch P30, item 4: a tractor leased to or from another company (playerLeases.ts, for a person's company): the most
  // the weekly rent may be, at the field (offerLease); what taking it needs in hand (takeLease, solvency.ts holdsFd); a
  // hand-back inside the minimum term (endPlayerLease).
  leaseRentCap: (cap: string, share: string, value: string) => `At most ${cap} FD a week: ${share} of the tractor's ${value} FD value.`,
  leaseTakeNeeds: (weeks: string, need: string, holds: string) => `To take it, you need ${weeks} in hand: ${need} FD. You have ${holds} FD.`,
  leaseTakeGo: "Lease it",
  // The ask before a lease is taken (leaseui.ts leaseTakeTap): the rent and the minimum term and their total, the day it
  // can go back free, the cost of a hand-back before then, and, where the bounds bind the company, what it holds.
  leaseTakeAsk: (rent: string, weeks: number, total: string, free: string, holds: string | null) =>
    `Lease this tractor at ${rent} FD a week for at least ${weeks === 1 ? "1 week" : `${weeks} weeks`}: ${total} FD in all. You can hand it back for free starting ${free}. Handing it back before then costs the rest of the term.${holds === null ? "" : ` You have ${holds} FD.`}`,
  leaseBackShort: (truck: number, day: string, owed: string, holds: string) => `Handing Truck ${truck} back before ${day} costs the rest of its term, ${owed} FD, and you have ${holds} FD. You can hand it back for free starting ${day}.`,
  ownerReturnConfirmHeld: (truck: number, crew: string | null, owed: string, holds: string, free: string) =>
    `Return Truck ${truck} to its owner? Before ${free}, that costs the rest of the lease's minimum term, ${owed} FD, from cash. You have ${holds} FD. Starting ${free}, you can return it for free.${crew === null ? "" : crew === "you" ? " You stay on with no truck." : ` ${crew} ${crew.includes(" and ") ? "stay" : "stays"} on with no truck.`} It can't be undone.`,
  // Page batch P30, item 6: a load whose claims are priced on Book now, its hand bid having won it under Book now
  // (windows.claimsOnBookNow; Load.claimRate).
  claimOnBookNow: (rate: string) => `You won this load with a bid under Book now, so a release, no-show or late claim on it is based on Book now, ${rate}/mi.`,
  explainClaimBookNow: "Book now's pay, which claims on this load are based on",
  // Page batch P30, item 7: under a person's pay control (labor.ts payFloor with the company, fmtPay), and a poach offer's
  // sign-on bonus before the tap (labor.hiring.bonusHeld: the bonus with those of the company's other open offers, against
  // what it holds).
  payFloorLine: (pay: string, share: string) => `The least you can pay is ${pay}, ${share} of their market rate.`,
  // Page batch P85a, item 7: a driver's bonus and severance weeks are worked from labor.hiring.milesPerWeek (labor.ts
  // signOnBonus, severance): `basis` says so for a driver, else null.
  poachBonus: (name: string, bonus: string, others: string | null, holds: string, basis: string | null = null) => `You'll owe a sign-on bonus of ${bonus} FD${basis ? ` (${basis})` : ""} when ${name} moves${others ? `, and your other open offers need ${others} FD more` : ""}. You have ${holds} FD.`,
  bonusBasis: (weeks: number, mi: string) => `${weeks} weeks' pay at ${mi} miles a week`,
  letGoSeverancePeak: (fd: string, weeks: number, days: number, mi: string | null = null) => `You pay ${fd} FD of severance because you're letting them go within ${days} days of hiring. That's ${weeks} weeks at the most you've paid them since you hired them${mi ? `, at ${mi} miles a week` : ""}.`,
  // Page batch P30, item 9: a load held for local carriers whose pickup closes before the round it opens to everyone at
  // (board.ts localClosesFirst): `when`, the pickup's close.
  wallLocalCloses: (when: string) => `It's held for local carriers until its pickup closes, ${when}, so it won't open to everyone.`,
  // Page batch P30, item 8: the lender's take at a delivery (equipmentFinance.purchase.seizeAtDelivery; purchaseLoans.ts loanToSeizeAtDelivery).
  loanTakeDelivery: (truck: number, day: string) =>
    `The lender takes Truck ${truck} when it next delivers, once the load is paid, or at the weekly check on ${day} if it's idle or parked at a hub then, whichever comes first. If a load is booked ahead for it, that load goes back on the board and you don't owe a claim.`,
  // Page batch P31, item A: a purchase loan in default inside its week (equipmentFinance.purchase.cure; purchaseLoans.ts
  // cureCost, cureLoan): what the missed payments left unpaid, the late fee, the sum, the day of the weekly check by which
  // it is paid, and what happens otherwise. `truck` is "Truck 2" or cureTruckOnOrder.
  cureTruckOnOrder: "the truck on order",
  cureFeed: (truck: string, owed: string, fee: string, due: string, day: string, otherwise: string) =>
    `The loan on ${truck} is in default. You owe ${owed} FD of missed payments and a ${fee} FD late fee, ${due} FD in all. Pay it from cash before the weekly check on ${day} and the loan goes on as before. ${otherwise}`,
  cureLine: (due: string, day: string, truck: string, otherwise: string) => `This loan is in default. To keep ${truck}, pay ${due} FD (missed payments and the late fee) before the weekly check on ${day}. ${otherwise}`,
  cureElseWeekly: (truck: number) => `Otherwise the lender takes Truck ${truck} at that check if it's idle or parked at a hub. If it isn't, the lender takes it at the first weekly check when it is.`,
  cureElseDelivery: (truck: number) => `Otherwise the lender takes Truck ${truck} at that check if it's idle or parked at a hub. If it isn't, the lender takes it when it next delivers.`,
  cureElseOnOrder: (atDelivery: boolean) => `Otherwise, once the dealer hands the truck over, the lender takes it at the first weekly check that finds it idle or parked at a hub${atDelivery ? ", or when it next delivers" : ""}.`,
  // Finance's row for the loan inside its week, its button, the question before it and the answer after.
  cureCard: (truck: string, owed: string, fee: string, due: string, day: string, cash: string) =>
    `To keep ${truck}, pay ${due} FD from cash before the weekly check on ${day}. That's ${owed} FD of missed payments and a ${fee} FD late fee. You have ${cash} FD.`,
  cureShort: (more: string) => `You need ${more} FD more.`,
  cureButton: (due: string, truck: string) => `Pay ${due} FD, keep ${truck}`,
  cureAsk: (due: string, truck: string) => `Pay ${due} FD from cash to restore the loan on ${truck}? Its weekly payments go on as before, and your credit record counts this payment as late.`,
  cureGo: (due: string) => `Pay ${due} FD`,
  cureDone: (truck: string) => `Loan restored: ${truck} stays yours.`,
  // What now?'s first item while a loan is inside its week: the sum and the day; its reason, what happens otherwise.
  cureNowAction: (due: string, day: string, truck: string) => `Pay ${due} FD before the weekly check on ${day} to keep ${truck}`,
  cureNowReason: (owed: string, fee: string, otherwise: string) => `The loan is in default. You owe ${owed} FD of missed payments and a ${fee} FD late fee. ${otherwise}`,
  cureNowButton: "See the loan",
  // The lines before a default, where the rule binds the company: the loan defaults, and a week follows.
  loanArrearsCure: (truck: number, missed: number, left: number) =>
    `Truck ${truck}'s loan: ${missed} missed ${missed === 1 ? "payment" : "payments"}. ${left <= 1 ? "One more" : `${left} more`} and the loan defaults. You then have a week to pay what you owe plus a late fee, or the lender takes the truck.`,
  loanArrearsCureOnOrder: (missed: number, left: number) =>
    `A loan on a truck on order: ${missed} missed ${missed === 1 ? "payment" : "payments"}. ${left <= 1 ? "One more" : `${left} more`} and the loan defaults. You then have a week to pay what you owe plus a late fee, or the lender takes the truck.`,
  loanDefaultActionCure: (missed: number, truck: number | null, date: string) =>
    `You've missed ${missed} ${missed === 1 ? "payment" : "payments"}. If you miss the next one, the loan on ${truck === null ? "the truck on order" : `truck ${truck}`} defaults on ${date}. You then have a week to pay what you owe plus a late fee.`,
  financeMissedCure: (n: number, all: number) => `You've missed ${n} ${n === 1 ? "payment" : "payments"}. At ${all} in a row, the loan defaults. You then have a week to pay what you owe plus a late fee.`,
  dealerMissedCure: (n: number) => `Miss ${n} payments in a row and the loan defaults. You then have a week to pay what you owe plus a late fee, or the lender takes the truck.`,
  // A brokerage in debt (Company.role "broker") has no truck to sell or park: its moves on the debt line (copy.ts DEBT.line,
  // and with the Reserve counted in place of RESERVE.debtMoves; logic.tsx attentionItems) and on its Needs you row; that
  // row's button, and the low-cash row's, open Money, where Move money is, in place of What now?, which answers for the
  // carrier only (ui/WhatNow.tsx).
  debtMovesBroker: "Post the loads shippers offer you, collect what you're owed, or move money over from your carrier.",
  debtMovesBrokerReserve: "Post the loads shippers offer you, collect what you're owed, or move money over from your carrier. Moving FD between cash and the Reserve doesn't change the total.",
  debtBrokerButton: "Money",
  // Page batch P31, item C: the low-cash line, against what the next weekly check will charge (ledger.ts weekBills).
  cashLowBills: (cash: string, bills: string, day: string) => `Cash is low: ${cash} FD, with about ${bills} FD of bills due at the weekly check on ${day}.`,
  // Money's "This week's costs": a row for each bill the check charges, and their sum with the day.
  weekBill: {
    leaseMinimum: "Lease minimum still unpaid",
    trailerRent: "Trailer rentals",
    leaseIn: "Tractors leased in",
    dispatchers: "Dispatchers",
    managers: "Managers",
    insurance: "Insurance",
    yard: "Yard",
    overhead: "Fleet overhead",
    facilities: "Facility upkeep",
    businesses: "Business upkeep",
    holding: "Holding cost",
  },
  weekBillsAll: "At the weekly check",
  weekBillsSum: (fd: string, day: string) => `${fd} FD on ${day}`,
  // Page batch P32, item A: a truck with a loan on it (equipmentFinance.lenderHoldsTruck). The yard's link beside the engine's
  // sentence (finance.ts loanHoldBlock), to the loan's row on Finance.
  loanHeldLink: "See the loan",
  // Sell, where the floor that covers the truck's loans (market.ts loanFloorFd) is over the usual 60%: the lowest price the
  // weekly cut reaches (`low`), in which week, and the floor; the answer once it's listed (`low` null: no cut fits); and why
  // Sell is shut when even the value is under it.
  sellPathLoan: (pct: string, low: string, weeks: number, floor: string) =>
    weeks > 0
      ? `The price drops ${pct} a week, down to ${low} FD in week ${weeks}. It won't go below its floor of ${floor} FD, which covers what you owe on the truck's loans after the market's fee.`
      : `The price stays at ${low} FD. Its floor is ${floor} FD, which covers what you owe on the truck's loans after the market's fee.`,
  sellListed: (ask: string, low: string | null) => `Listed at ${ask} FD; the price ${low === null ? "doesn't drop" : `drops 5% a week, down to ${low} FD at the lowest`}`,
  sellShutLoan: (truck: number, owed: string, value: string, net: string) => `Truck ${truck} can't be sold yet. You owe ${owed} FD on its loans, and a sale at its value of ${value} FD brings in ${net} FD after the market's fee.`,
  // Finance, an active purchase loan on a delivered truck (purchaseLoans.ts payOffCost, payOffLoan): the sum, the stake
  // back, what it frees; the question before it, the answer after, and its refusals in a player's words.
  payOffLine: (sum: string, stake: string | null, truck: number, frees = true) =>
    `Paying it off now takes ${sum} FD from cash: the balance and a week's interest${stake ? `. Your ${stake} FD stake comes back to you` : ""}.${frees ? ` After that, you can lease out or scrap Truck ${truck}.` : ""}`,
  payOffAsk: (sum: string, truck: number, stake: string | null) => `Pay ${sum} FD from cash to pay off the loan on Truck ${truck}?${stake ? ` Its ${stake} FD stake comes back to you.` : ""}`,
  payOffDone: (truck: number, frees = true) => (frees ? `Loan paid off: the lender no longer holds Truck ${truck}.` : `Loan paid off. Truck ${truck} still has another loan on it.`),
  payOffGone: "This loan is already closed.",
  payOffWeekly: "This loan is paid weekly over its term, so you can't pay it off early.",
  payOffDefaulted: "The loan is in default. Restore it first, then pay it off.",
  payOffOnOrder: "The truck hasn't been delivered yet. You can pay off the loan once it has.",
  payOffWinding: "Your company is being liquidated, so no loan can be paid off now.",
  // The buy sheet on a purchase loan.
  loanHoldsTruck: "The lender holds the truck until the loan is paid off, so you can't lease it out or scrap it until then.",
  // Page batch P32, item B: a load accepted as its contract's tender, released or not picked up (contracts.releaseCountsRefused;
  // contracts.ts tenderReleaseCost): the release cards' lines, and Contracts' sentence on acceptance.
  tenderRelease: (acceptance: string, slash: string | null, ends: boolean) =>
    `This load is a tender you accepted, so releasing it counts as refusing it. The contract's acceptance drops to ${acceptance}${slash ? `, and you lose ${slash} FD of the performance stake for good` : ""}.${ends ? " That uses up the stake, so the contract ends." : ""}`,
  tenderNoShow: "Missing its pickup counts as refusing it too.",
  tenderReleaseRule: "An accepted tender counts as refused if you release it before pickup or don't pick it up in time, unless a breakdown forces the release.",
  // Page batch P32, item C: deferred maintenance (safety.maintenance.deferredAnyDay; safety.ts deferredSwitched, dailySafety).
  deferredConfirm: (day: string) => `If you switch now, this week's skipped maintenance goes on your safety record at the weekly check on ${day}, even if you switch back to full before then. The same goes for any week when a day ends on deferred.`,
  deferredThisWeek: (day: string) => `This week's skipped maintenance goes on your safety record at the weekly check on ${day}, because the policy was on deferred this week.`,
  // Page batch P32, item D: capital called back at a restart (insolvency.capitalCallBack; brokerage.ts capitalCallBackOf,
  // callBackCapital). The Move money sheet's and the brokerage's sheet's line, from the reader's figures.
  callBackLine: (from: string, day: string, fd: string, to: string) => `If ${from} is liquidated by ${day}, up to ${fd} FD you moved can be called back from ${to} to pay what ${from} owes.`,
  // The feed (GameEvent capitalCalledBack): the company wound up, and the other one.
  calledBackWoundUp: (fd: string, other: string, written: string | null) =>
    `At the restart, ${fd} FD you had moved to ${other} was called back to pay your company's debts.${written ? ` The rest, ${written} FD, was written off.` : ""}`,
  calledBackOther: (fd: string, woundUp: string, under: string | null) =>
    `${fd} FD was called back from this company to pay ${woundUp}'s debts at its restart. That was capital you moved here from ${woundUp} before it was liquidated.${under ? ` This company is now ${under} FD under zero.` : ""}`,
  // The month's report, under "Moved between your companies".
  monthCalledIn: (fd: string, other: string) => `Includes ${fd} FD called back from ${other} to pay this company's debts at its restart.`,
  monthCalledOut: (fd: string, woundUp: string) => `Includes ${fd} FD called back to pay ${woundUp}'s debts at its restart.`,
  // What now? while the company is being wound up.
  liquidatingCallBack: (fd: string, other: string) => `At the restart, up to ${fd} FD you moved to ${other} can be called back from it to pay what this company still owes.`,
} as const);

/** Explanations that replace copy.ts EXPLAIN's (ui/Explain.tsx reads these first); fold in with the rest. */
export const PENDING_EXPLAIN: Record<string, { what: string; how: string; moves: string }> = {
  // Page batch P15, item 3(b): the month card's Taxes and Maintenance rows name the sales tax on each load's upkeep, which
  // the pay cards carry inside their costs (trips.ts: a load's upkeep is billed with its sales tax).
  "month.taxes": { what: "Sales tax on the upkeep each load pays for and on what you buy, and taxes on cash and profit.", how: "Each tax counts when it was charged. A load's pay card includes the sales tax on its upkeep in its costs. Here, that tax is under Taxes, not Maintenance and repairs.", moves: "Spending, and cash held above the Reserve." },
  "month.maintenance": { what: "Upkeep by the mile, breakdowns and rebuilds.", how: "It adds up a cost per mile for wear, the tow and repair for each breakdown, and each rebuild. The sales tax on it is under Taxes.", moves: "Condition, rebuilds, the truck's age." },
  // The gap left its cushion (client pass 2): the rows are the cheapest truck's cash on the day, the hold, your cash.
  // Client batch 4: the claims row carries the delivery windows' claims too.
  "month.claims": { what: "What you paid in claims: receivers for spoiled or damaged freight, a broker's charge when a posted load found no carrier, and a poster's claim on a load delivered late, never picked up, or released.", how: "Each claim or charge counts when you paid it. A claim paid to you comes off the total here.", moves: "Getting perishables there on time; fewer crashes; hauling an open deck in bad weather; booking only what the truck can make; releasing a load early, not at the last minute." },
  "guide.gapToTruck": { what: "How far you are from your next truck.", how: "It's the cash you need at signing for the cheapest truck in good shape for the freight you haul (down payment, loan stake and sales tax), less what's held toward your truck, less your cash. If you've picked another truck to aim for on Money, the goal there counts toward that one instead.", moves: "The loads you haul; what you spend; the cheapest truck in good shape for your freight, which changes." },
};
