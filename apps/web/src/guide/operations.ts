import type { EconomyConfig } from "@lanes/config";
import { fairTurnOn, type World } from "@lanes/engine";
import { type GuidePage, h, n, p, pct, pctx, see, table, ul } from "./util.js";
import { PENDING } from "../copy-pending.js";
import { PENDING_RULES } from "../copy-pending-rules.js";
import { DISPATCHER, LOAD } from "../copy.js";
import { DH_CAP, dhCapLimits } from "../dispatcherform.js";
import { cashShareWords, emptyRunShown, roundHoursWords, runCounted } from "../limitsui.js";
import { oddsWords } from "../rolling.js";
import { PLAYER_DISPATCHER_ORDERS } from "../game.js";

const S = "Running trucks";
/** Page batch P18, item 2: the bid's share a new game's rules give (game.ts PLAYER_DISPATCHER_ORDERS), which Defaults puts back. */
const defaultsBidPct = ((): number => {
  const bid = PLAYER_DISPATCHER_ORDERS.find((o): o is Extract<(typeof PLAYER_DISPATCHER_ORDERS)[number], { kind: "bid" }> => o.kind === "bid");
  return bid && bid.price.mode !== "ceilingPct" ? Math.round(bid.price.pct * 100) : 0;
})();
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

/**
 * The Standing orders table's rows that the dispatcher's limits change (dispatcher.limits.enabled): the empty miles to the
 * form's own top (dhCapLimits) and, with the reach on, how it widens (dispatcherLimits.ts reachLimit); the empty-run tick
 * as the form draws it, with its hint (ui/panels/Dispatcher.tsx, with dispatcher.limits.repositionPays); and the home
 * region (rule 3). The form's helpers read only the config, so they are given it as the world. Off, the rows as before.
 */
function limitsRows(cfg: EconomyConfig): { emptyMi: string; run: [string, string] | null; region: [string, string] | null } {
  const lim = cfg.dispatcher.limits;
  if (!lim.enabled) return { emptyMi: PENDING.guideEmptyMi(n(DH_CAP)), run: null, region: null };
  const w = { cfg } as World;
  const idle = cfg.bookNow.desperation.idleHours;
  const top = PENDING.guideEmptyMi(n(dhCapLimits(w)));
  // Page batch P9, item 5: with the rate (reach.perDay of the figure a day), as the form, the sheet and the truck card say it.
  const reach = lim.reach.enabled ? PENDING.guideEmptyMiReach(idle === 24 ? "a day" : `${idle} hours`, PENDING.reachTimes(lim.reach.capMult), lim.reach.capMi == null ? null : n(lim.reach.capMi), lim.reach.perDay) : null;
  return {
    // Page batch P12, item 4: and what 0 does (a figure the form now saves as 0, not the default).
    emptyMi: `${reach ? `${top}. ${reach}` : `${top}.`} ${PENDING.guideEmptyMiZero}`,
    run: emptyRunShown(w) ? [`${PENDING.runFormLead} … ${PENDING.runFormRounds} … mi`, `${PENDING.guideRunOff} ${PENDING.limitsRunHint(cashShareWords(w), runCounted(w))} ${PENDING.limitsNoRunStays}`] : null,
    region: [PENDING.limitsRegionLabel, PENDING.guideRegion(cfg.board.roadMilesHuman === true)],
  };
}

/** The Book loads between rounds row's words (the limits on or off). */
const bookNowGuide = "Takes a load at its book-now price when it clears break-even plus your margin; the margin shrinks the longer the truck sits and the farther its driver is from home";
/**
 * Page batch P20, item 11: the next ruleset's switches as the guide reads them, from the config alone (the guide's reader
 * is a person, whose company the dispatcher's limits bind when they are on): Book now first (dispatcher.limits.bookNowFirst),
 * the planner's two free times (windows.planFromUsual), the loads ready ahead (readyAheadDays), a new company's night in a
 * town (businesses.parking.townByDefault) and the way home (labor.homeRun).
 */
const bookFirstCfg = (cfg: EconomyConfig): boolean => cfg.dispatcher.limits.enabled && cfg.dispatcher.limits.bookNowFirst?.enabled === true;
/** Page batch P24, item 2: the look for Book now runs again at each round once its new loads are posted (dispatcher.limits.lookAfterRound). */
const lookAfterCfg = (cfg: EconomyConfig): boolean => bookFirstCfg(cfg) && cfg.dispatcher.limits.lookAfterRound?.enabled === true;
/** dispatcher.limits.fairTurn with the limits on: the trucks take their turns at a look, the longest wait first (dispatcherLimits.ts fairTurnOn). */
const fairTurnCfg = (cfg: EconomyConfig): boolean => fairTurnOn({ cfg } as World);
const homeRunCfg = (cfg: EconomyConfig): { callOff: boolean; leadNoFarther: boolean; noIdleFuelOnDaysOff: boolean } | null => {
  const k = (cfg.labor as { homeRun?: { callOff: boolean; leadNoFarther: boolean; noIdleFuelOnDaysOff: boolean } }).homeRun;
  return cfg.dispatcher.limits.enabled && k ? k : null;
};
/** "When it works": the rounds' hours, the looks for Book now and the planner's free times, and the way home, from the config. */
function whenItWorks(cfg: EconomyConfig): string {
  const lim = cfg.dispatcher.limits;
  const usual = lim.enabled && cfg.windows?.enabled === true && cfg.windows.planFromUsual === true ? cfg.windows.planAheadHoursHuman : null;
  const ahead = lim.enabled ? Math.max(0, Math.floor(lim.readyAheadDays ?? 0)) : 0;
  // The way home (labor.homeRun), where it binds: its own paragraphs, the table's home row left as it was.
  const k = homeRunCfg(cfg);
  const home = k ? PENDING.guideHomeRun(String(cfg.map.nearbyRadiusMi), k.callOff, k.leadNoFarther && cfg.labor.dueHomePlan?.enabled === true, k.noIdleFuelOnDaysOff) : [];
  return [...PENDING.guideRounds(roundHoursWords({ cfg }), bookFirstCfg(cfg) ? cfg.bookNow.autoEveryHours : null, usual, ahead, lookAfterCfg(cfg), fairTurnCfg(cfg)), ...home].map(p).join("");
}

/** The old move order's row (the limits off, or the run rule off). */
const moveIdleGuide = "After a number of idle rounds, sends the truck empty to the hub nearby with the most uncovered freight for its trailer";
/** The home rule's row (the limits on or off). */
const homeGuide = (cfg: EconomyConfig): string =>
  cfg.labor.homeAtOnce
    ? `After so many days out, the truck heads home and its driver takes days off, at once if it stops within ${cfg.map.nearbyRadiusMi} miles of your home hub; the dispatcher leaves it alone until they're over`
    : "After so many days out, the truck heads for your home hub and its driver takes days off; the dispatcher leaves it alone until they're over";

/**
 * Page batch P10, item 5: with the dispatcher's limits on (the live rules), one row for each field the dispatcher's form
 * draws (ui/panels/Dispatcher.tsx: the desk's four controls, then More rules, then the night switch), in the form's order, each named
 * by the very string the form draws for it, with "…" where its figure is typed. The bid field's label follows the saved
 * bid order's way of pricing: the row is named as a player's switch-on draws it and says what it reads after Defaults. No
 * page path saves a share of the ceiling, so that row goes. The empty-run field is the run order with
 * dispatcher.limits.repositionPays (limitsRows.run), else the old move order, as the form draws one or the other. The night
 * switch (businesses.parking.stopInTown) is named by the switch's own name, its line beside it the row's words.
 */
export function formRows(cfg: EconomyConfig): [string, string][] {
  const lim = limitsRows(cfg);
  const night = cfg.businesses.parking;
  // The desk's four big controls first (the floor, the empty miles, Book now between rounds, home time), then More rules.
  const rows: [string, string][] = [
    [`${PENDING.floorLabel} … %`, PENDING.floorGuide],
    [`${PENDING.emptyUpToPickup} … mi`, lim.emptyMi],
    // Page batch P20, items 2 and 11: with Book now first, the form's own label and what the order then does.
    bookFirstCfg(cfg) ? [`${PENDING.bookFirstLabel} … %`, PENDING.guideBookFirst(cfg.bookNow.autoEveryHours, roundHoursWords({ cfg }), cfg.bookNow.desperation.idleHours, lookAfterCfg(cfg))] : [`${DISPATCHER.bookNow} … %`, bookNowGuide],
    [`${DISPATCHER.homeAfter} … days`, homeGuide(cfg)],
    [`${DISPATCHER.bidAtClears} … %`, PENDING.guideBidClears(defaultsBidPct)],
    ...(lim.region ? [lim.region] : []),
    // Docs batch W90: with dispatcher.backhaul on the box switches on the backhaul rule (standingOrders.ts backhaulOn,
    // backhaulFloorOf); off, the cheap way out under break-even (dispatcherLimits.ts cheapOutBelow).
    [
      PENDING.limitsCheapOut,
      cfg.dispatcher.backhaul?.enabled === true
        ? `When nothing in reach pays a truck's floor, lets a truck with nothing booked take a cheap load toward a market where it should wait less: it bids the load's ceiling at the round, and never loses more than driving there empty would`
        : PENDING.guideCheapOut(pct(cfg.dispatcher.limits.cheapOutShare)),
    ],
    lim.run ?? [`${DISPATCHER.moveIdle} … ${DISPATCHER.idleRounds}`, moveIdleGuide],
    [`${PENDING.contractsFormLabel} …`, PENDING.guideContracts],
  ];
  // Page batch P20, items 7 and 11: a new company starts with it ticked (businesses.parking.townByDefault), and what the
  // shoulder costs, the ticket and the patrol's odds from the config (sites.ts).
  const town = cfg.dispatcher.limits.enabled && night.townByDefault === true && cfg.businesses.enabled ? PENDING.guideNightTown(String(night.shoulderFineFd), oddsWords(night.patrolOdds)) : "";
  if (night.stopInTown) rows.push([PENDING.nightStopSwitchName, `${night.stopInTownMidLeg ? PENDING.nightStopLabelMidLeg(night.stopInTownMaxMi ?? null) : PENDING_RULES.nightStopLabel}${town}`]);
  // Page batch P11, item 9: one style in the second column: every row ends with a period, as the rows of more than one
  // sentence already did.
  return rows.map(([rule, does]) => [rule, ended(does)]);
}

/**
 * Page batch P84, item A1: the driving hours as the engine counts them (trips.ts drivingMinutesLeft, dutyResetAt,
 * moveTrucks; safety.ts legalDrivingMin). With hos.restHours on, a shift's hours come back that many hours after the truck
 * last drove (offDutySinceT moves only when it drives, so dock time counts toward the rest); at 0, 24 hours after the duty
 * day opened, as before. The break (hos.breakMinutes after hos.breakAfterHours of driving in the shift, once a shift),
 * the weekly clock (hos.cycleHours, a team truck twice that, given back by hos.restartHours in a row without driving:
 * cycleLastT also moves only when it drives) and the fuel stops (fuel.stopEveryMi), each said only with its figure on.
 */
export function drivingHours(cfg: EconomyConfig): string[] {
  const hos = cfg.hos;
  const team = cfg.safety.hos.teamHours;
  // Page batch P84, part 2 (e): a trip runs at its route's own pace (trips.ts: the route's miles over its hours, between
  // roads.routing.mph's interstate and two-lane speeds; the grades at roads.terrain.mountainMph); hos.avgMph is a fallback.
  const [fast, slow] = cfg.roads.routing.mph;
  const speed = `about ${n(hos.drivingHoursPerDay * slow)} to ${n(hos.drivingHoursPerDay * fast)} miles, at ${fast} mph on interstates and ${slow} on two-lane highways${cfg.roads.terrain.enabled ? `, ${cfg.roads.terrain.mountainMph} on mountain grades` : ""} (your driver's skill moves speed ±${pct(cfg.labor.driver.mphRange / 2)})`;
  return [
    hos.restHours > 0
      ? `A driver gets ${hos.drivingHoursPerDay} driving hours a shift: ${speed}. They come back ${hos.restHours} hours after the truck last drove, so time at a dock counts toward the rest. A team of two drivers gets ${team}.`
      : `A driver gets ${hos.drivingHoursPerDay} driving hours in a ${hos.dutyDayHours}-hour duty day that opens when the truck first rolls: ${speed}. A team of two drivers gets ${team}.`,
    ...(hos.breakMinutes > 0 ? [`After ${hos.breakAfterHours} hours of driving in a shift the driver takes a ${hos.breakMinutes}-minute break, on duty but not driving.`] : []),
    ...(hos.cycleHours > 0 ? [`<b>The week.</b> A driver may drive ${hos.cycleHours} hours in all (a team truck ${hos.cycleHours * 2}) until ${hos.restartHours} hours in a row without driving give them back.`] : []),
    ...(cfg.fuel.stopEveryMi > 0 ? [`A truck stops for fuel every ${n(cfg.fuel.stopEveryMi)} miles, ${cfg.fuel.stopMinutes} minutes each time.`] : []),
  ];
}

/** The glossary's duty day (guide/reference.ts), as drivingHours says it. */
export const dutyDayWords = (cfg: EconomyConfig): string =>
  cfg.hos.restHours > 0
    ? `A driver's shift: up to ${cfg.hos.drivingHoursPerDay} driving hours, which come back ${cfg.hos.restHours} hours after the truck last drove`
    : `The ${cfg.hos.dutyDayHours} hours from when a truck first rolls; driving hours reset after it`;

/**
 * Page batch P84, item A3: detention with detention.fromOpening on. A wait it may count is a shut first-come dock's, and
 * only past the dock's opening (docks.ts detentionMinutes), where the wait has already ended, so it never pays; loading,
 * unloading, a slot and a load not yet ready are never counted (trips.ts startLoading, startUnloading).
 */
export const DETENTION_NONE =
  "<b>Detention.</b> In real trucking a carrier held at a dock past its free time (the hours a dock may keep a truck at no charge) bills the extra hours. LANES pays none today: a wait at a shut dock ends when it opens, and loading, unloading, waiting for a slot or for a load that isn't ready are all part of the job. Time at a dock costs you only the truck's hours.";

/** A row's words ending with a period (page batch P11, item 9). */
const ended = (x: string): string => (/[.!?]$/.test(x) ? x : `${x}.`);

export function operationsPages(cfg: EconomyConfig): GuidePage[] {
  const lab = cfg.labor;
  const hl = cfg.safety.hotLoads;
  const wear = cfg.wear;
  const bd = cfg.breakdowns;
  const lim = limitsRows(cfg);
  return [
    {
      id: "dispatch",
      section: S,
      title: "You against your dispatcher",
      html:
        p(`Standing orders are your dispatcher's rules. ${cfg.guard.dispatcherDefaultOn ? "Whoever dispatches" : "Once you switch your dispatcher on (on the Truck tab), whoever dispatches"} (you as owner, plus any dispatchers you hire) runs them every round for every idle truck you didn't bid on by hand. Their skill decides how well:`) +
        ul([
          // Page batch P84, item A2: with dispatcher.limits on, a person's company's dispatcher prices on the true break-even
          // (standingOrders.ts and board.ts: trueBreakEven, no noise); estimateBreakEven's noise reaches AI companies only.
          cfg.dispatcher.limits.enabled
            ? `<b>Pricing:</b> they read your costs exactly, with no guessing; their skill changes how much of the empty run out they price in and how far ahead they look. ${cfg.population.humansOnly?.enabled === true ? `(The stand-in carriers in a test world misjudge their costs by about ${pctx(lab.dispatcher.noise[0])} when green and ${pctx(lab.dispatcher.noise[1])} at their best.)` : `(An AI company's dispatcher misjudges its costs by about ${pctx(lab.dispatcher.noise[0])} when green and ${pctx(lab.dispatcher.noise[1])} at its best.)`}`
            : `<b>Pricing:</b> they misjudge their own costs by about ${pctx(lab.dispatcher.noise[0])} when green and ${pctx(lab.dispatcher.noise[1])} at their best. The loads they win are disproportionately the ones they underpriced.`,
          `<b>Reload awareness:</b> they price in ${lab.dispatcher.reloadAware[0]}× to ${lab.dispatcher.reloadAware[1]}× of the empty run out of a destination.`,
          `<b>Foresight:</b> they look 0 to ${lab.dispatcher.foresightDays[1]} days ahead on each market's season when pricing loads and moving idle trucks.`,
          `<b>Span:</b> you can run ${lab.owner.span} trucks; a hired dispatcher ${lab.dispatcher.span[0] === lab.dispatcher.span[1] ? `up to ${lab.dispatcher.span[0]}` : `${lab.dispatcher.span[0]}–${lab.dispatcher.span[1]}`}. Past the team's span, some idle trucks sit out each round.`,
        ]) +
        p(`<b>You can always beat the best of them by hand.</b> You see everything they see: exact ceilings, reload odds, every market's season a year out, and where ${cfg.population.humansOnly?.enabled === true ? "other carriers are" : "the AI is"} crowding. You aren't held to their rule set or their mistakes. The Staff tab shows your team's numbers.`),
    },
    {
      id: "orders",
      section: S,
      title: "Standing orders",
      html:
        // Page batch P85a, item 12: with population.humansOnly the game runs no company in the shared world; a test world's
        // stand-ins are the rule bots' carriers (game.ts openingPopulation).
        p(`Set them under Dispatcher, on the Truck tab. ${cfg.population.humansOnly?.enabled === true ? "They're the same rules the stand-in carriers in a test world run on." : "They're the same rules the AI companies use."}`) +
        table(
          ["Rule", "What it does"],
          cfg.dispatcher.limits.enabled
            ? formRows(cfg)
            : [
                ["Bid at break-even plus %", "Asks your break-even on the load plus a margin, capped at the ceiling"],
                ["Bid at % of the ceiling", "Asks a share of the posted ceiling, whatever it costs you"],
                [`${PENDING.floorLabel} %`, PENDING.floorGuide],
                ["Max empty miles", lim.emptyMi],
                ["Move idle trucks", moveIdleGuide],
                ["Book loads between rounds", bookNowGuide],
                ["Bring drivers home", homeGuide(cfg)],
              ],
        ) +
        p(`Each truck bids on up to ${cfg.board.maxBidsPerTruckPerRound} loads a round, most profitable first; it wins at most one. You get ${cfg.board.freeStandingOrders} standing orders plus a floor.`) +
        // Page batch P20, item 11: when the dispatcher works, from the config.
        (cfg.dispatcher.limits.enabled ? whenItWorks(cfg) : ""),
    },
    {
      id: "hours",
      section: S,
      title: "Hours, dock time and delivery windows",
      html:
        ul([
          ...drivingHours(cfg),
          `Loading and unloading take ${cfg.dwell.loadMinutes[0] / 60}–${cfg.dwell.loadMinutes[1] / 60} hours each, on duty but not driving.${cfg.equipmentOps.enabled ? ` A flatbed adds ${cfg.equipmentOps.flatbedSecureMinutes[0]}–${cfg.equipmentOps.flatbedSecureMinutes[1]} minutes at the shipper to chain and tarp it, and ${cfg.equipmentOps.flatbedUntarpMinutes[0]}–${cfg.equipmentOps.flatbedUntarpMinutes[1]} at the receiver to untarp.` : ""}`,
          ...(cfg.docks.enabled
            ? [
                `<b>Docks.</b> Every load's docks are one of three kinds, set by its commodity (${see("commodities", "Places, commodities and appointments")}). An <b>appointment</b> dock loads at any hour and unloads by slot: the receiver gives your truck a slot when it starts the job; more than ${cfg.docks.appointment.earlyMinutes / 60} hours before it the truck waits, and more than ${cfg.docks.appointment.graceMinutes / 60} hours after it, it waits ${cfg.docks.appointment.nextSlotHours[0]}–${cfg.docks.appointment.nextSlotHours[1]} hours for the next one. A <b>first-come</b> dock is open ${hh(cfg.docks.hours.fcfs.open)}–${hh(cfg.docks.hours.fcfs.close)}, ${cfg.docks.hours.fcfs.days.length} days a week, though the busiest places never close; a <b>daylight</b> dock ${hh(cfg.docks.hours.daylight.open)}–${hh(cfg.docks.hours.daylight.close)}, ${cfg.docks.hours.daylight.days.length} days a week. A truck that reaches a closed dock waits for it to open.${cfg.docks.lateFromArrival ? " Lateness counts from when the truck reaches the receiver, so waiting at its dock never makes a load late." : ""}`,
              ]
            : []),
          ...(cfg.detention.enabled
            ? [cfg.detention.fromOpening === true
                ? DETENTION_NONE
                : `<b>Detention.</b> A wait at a closed dock past ${cfg.detention.freeHours} free hours earns ${n(cfg.detention.fdPerHour)} FD an hour, up to ${cfg.detention.maxHours} hours a stop, paid by the load's poster with the load. Waiting for a slot earns none, and neither does waiting for a load that isn't ready.`]
            : []),
          cfg.windows.enabled && cfg.windows.oneDeadline
            ? `On time means at the receiver by the load's delivery deadline (below), for your record, your Miles and the claim alike; after it is late.`
            : cfg.windows.enabled
            ? `Your on-time record counts from its own due time: the drive at the legal pace from when the truck starts the job (or the load is ready), the worst-case dock time and ${cfg.freight.deliverySlackMinutes / 60} hours of slack, and never later than the delivery deadline (below). ${cfg.freight.earlyThresholdMinutes / 60} hours early or more counts as early; past that due time is late on your record, but the poster claims only past the delivery deadline.`
            : `A load is due after the drive at the legal pace, the worst-case dock time and ${cfg.freight.deliverySlackMinutes / 60} hours of slack. ${cfg.freight.earlyThresholdMinutes / 60} hours early or more counts as early; past due is late.`,
          `A breakdown stops the truck ${bd.delayHours[0]}–${bd.delayHours[1]} hours and can make it late.`,
          ...(cfg.businesses.parking.stopInTown
            ? [`<b>Nights.</b> When a driver's hours run out, the truck stops at a truck stop with room; with none in reach it sleeps on the shoulder, where a patrol can ticket it ${n(cfg.businesses.parking.shoulderFineFd)} FD. On your dispatcher's card you can choose towns instead: a truck that has already driven today won't leave a town on a leg it can't finish without a shoulder night${cfg.businesses.parking.stopInTownMidLeg ? `, and a day that runs out mid-leg ends in the nearest town within ${cfg.businesses.parking.stopInTownMaxMi} miles, the miles there and back counted as driven` : ""}.`]
            : []),
        ]) +
        (cfg.windows.enabled
          ? h("Delivery windows") +
            ul([
              `<b>Ready.</b> About ${pct(cfg.windows.leadDays[0]![2])} of loads are ready the day they're posted; the rest are posted a day or more ahead, up to ${cfg.windows.leadDays[cfg.windows.leadDays.length - 1]![1]} days. A load ready the same day pays ${pct(cfg.windows.sameDayPremium - 1)} more.`,
              `<b>Pick up by.</b> The pickup closes ${cfg.windows.pickupHours.appointment} hours after the load is ready at a shipper with appointments, ${cfg.windows.pickupHours.firstCome} at a first-come dock.${cfg.windows.fullOpenDay && cfg.docks.enabled ? ` At a dock that keeps hours the close never falls while it's shut: it comes back to the end of the last open hours in that time. If the dock can't give a loading's ${cfg.dwell.loadMinutes[1] / 60} hours in that time, the window becomes the dock's next full open day instead, and the load is ready at its opening. The card's pickup times are always ones the dock can meet.` : ""} Waiting at the shipper before the load is ready pays no detention.`,
              `<b>Deliver by.</b> The deadline is the pickup's close, plus the drive at the legal hours, plus the commodity's own hours (${see("commodities", "Places, commodities and appointments")}). A hot load's is counted from when it's ready, at the hot pace.`,
              `<b>The pay in the last days.</b> A load's price holds until the last ${cfg.windows.urgencyRounds / cfg.time.boardRoundHours.length} days before its pickup closes, then rises as the pickup window closes (not on a player's posted load). Waiting for the rise trades a better price against another carrier booking the load first, or the pickup closing with nobody on it.`,
              `<b>Claims.</b> Whoever posted the load claims a share of its pay as booked: ${pct(cfg.windows.lateClaimShare)} for a late delivery, ${pct(cfg.windows.noShowClaimShare)} for a no-show (your truck not at the shipper when the pickup closes). Each is a mark on your record too.${cfg.windows.claimsInFull ? " A claim, a release's included, is paid in full like any bill, even if it takes your cash below zero." : ""}`,
              `<b>Booking ahead.</b> A truck on a job can book its next load: one ahead, never two. Releasing it costs ${pct(cfg.windows.cancelClaimShare.early)} of its pay, or ${pct(cfg.windows.cancelClaimShare.urgent)} in the last ${cfg.windows.urgencyRounds / cfg.time.boardRoundHours.length} days before its pickup closes, and marks your record. When a breakdown puts it out of reach, your dispatcher releases a load it booked itself at ${pct(cfg.windows.cancelClaimShare.early)}; one you booked by hand waits for you: release it at ${pct(cfg.windows.cancelClaimShare.early)} within a round, or keep it and let the pickup's close decide.${cfg.windows.releaseCurrent ? ` The load a truck is on its way to can be released too, until loading starts, at the same shares: the truck stops at the nearest town, its empty miles so far earn nothing, and you can't book that load again.` : ""}`,
              `<b>Lost loads.</b> A load nobody books by its pickup's close is lost. A broker whose load is lost pays a fall-off charge of ${pct(cfg.brokerRisk.fallOffShare)} of what the shipper agreed to pay; a shipper's goods go unsold.`,
            ])
          : "") +
        h("Hot loads") +
        p(`About ${pct(hl.share)} of long-haul freight (${hl.minMiles} miles or more) is hot: it pays ${hl.premium[0]}–${hl.premium[1]}× for a window that assumes ${hl.hoursPerDay} driving hours a day with only ${hl.slackMinutes / 60} hours of slack. A solo driver can't make it legally; a team can. ${hl.premiumFromArrival ? "Reaching its receiver late" : "Delivered late"}, a hot load pays only ${pct(hl.lateKeepsPremium)} of its premium. Hot loads are at least standard-vetted.`),
    },
    {
      id: "roads",
      section: S,
      title: "Roads, tolls and weather",
      html:
        p(`Every lane runs on the real road network: the interstates and the US highways, drawn on the map, with each route the fastest way between its two hubs at interstate speed (${cfg.roads.routing.mph[0]} mph) or two-lane highway speed (${cfg.roads.routing.mph[1]} mph). Trucks move along the road on the map, and weigh stations sit on the roads a route actually takes.`) +
        ul([
          `<b>Tolls.</b> Toll roads (the Pennsylvania Turnpike, the Ohio and Indiana toll roads, the New Jersey Turnpike, Florida's Turnpike, the Kansas and Oklahoma turnpikes, the New York Thruway and others) charge a truck by the mile at their real rates. Routing weighs a toll against the time it saves, so a free road wins when it's nearly as quick. Tolls are paid as the miles are driven, the load board shows them on every load, and your break-even counts them. Shippers pay toll routes a little more, the way they pay a fuel surcharge.`,
          `<b>Two-lane highway.</b> A stretch of US highway is slower and ${cfg.roads.crashHighwayMult}× as likely to see a crash as an interstate. A load's sheet shows how much of its route runs on it, under "${LOAD.more}"; in the board's table, the opened row's driving line says it too.`,
          `<b>Winter.</b> From December to February, crash odds climb with latitude north of ${cfg.roads.winter.fromLat}°: up to +${pct(cfg.roads.winter.gain.interstate)} on interstates and +${pct(cfg.roads.winter.gain.highway)} on highways at the Canadian border. A Minneapolis run in January is not a Houston run in June.`,
          `<b>Hours.</b> A load's delivery window comes from its route's own driving time, not a flat speed, so a two-lane lane allows more time than an interstate lane of the same length.`,
        ]),
    },
    {
      id: "reputation",
      section: S,
      title: "Reputation and on-time",
      html:
        p(
          cfg.reputation.threeParts?.enabled
            ? (() => {
                const r = cfg.reputation.threeParts;
                return `Your reputation is how brokers and shippers rate you when they choose a carrier, and it's ${pct(cfg.board.scoreWeights.reputation)} of every bid's score. It starts from 100% and loses up to three parts. <b>The safety record</b>, up to ${pct(r.safety)}: violations per inspection and at-fault crashes per truck, as your safety record counts them; an open alert or a poor rating holds it down until it clears. <b>Service failures</b>, up to ${pct(r.service)}: no-shows, releases, deliveries past Deliver by and cargo claims, against the loads you deliver, fading over weeks. <b>Experience</b>, up to ${pct(r.experience)}: a new company starts with all of it off and earns it back with loads paid by NPC shippers and brokers (never your own freight), each counted by its miles, fading over months, until ${r.experienceCap} recent loads give full experience. A clean, experienced carrier wins at a price a corner-cutter can't. The Company page shows your figure and its three parts.`;
              })()
            : cfg.windows.enabled
            ? `Your reputation is your smoothed on-time rate: a new company counts as ${cfg.reputation.priorLoads} loads at ${pct(cfg.reputation.start)}. Every load delivered on time${cfg.windows.oneDeadline ? " (by its Deliver by)" : ""} lifts it; a late one pulls it down, and so does every load you release or don't pick up, as a late delivery would. It's ${pct(cfg.board.scoreWeights.reputation)} of every bid's score, so a good record wins loads at higher rates. The Company page shows the figure and the marks behind it.`
            : `Your reputation is your smoothed on-time rate: a new company counts as ${cfg.reputation.priorLoads} loads at ${pct(cfg.reputation.start)}, then every delivery moves it. It's ${pct(cfg.board.scoreWeights.reputation)} of every bid's score, so a good record wins loads at higher rates.`,
        ) +
        p(`Your level is the square root of loads delivered ÷ ${cfg.reputation.loadsPerLevelSq}, up to ${cfg.reputation.maxLevel}, and it multiplies the Miles you earn (×${cfg.miles.reputationRange[0]}–${cfg.miles.reputationRange[1]}). Going broke resets both.`),
    },
    {
      id: "wear",
      section: S,
      title: "Wear, breakdowns and rebuilds",
      html:
        ul([
          `An owned truck's condition falls from 100% to 0 over ${n(wear.lifeMiles)} miles since its last rebuild. Fully worn, it uses ${pct(1 / (1 - wear.mpgLossWorn) - 1)} more fuel and doubles maintenance.`,
          `Breakdowns: a new Workhorse about once every ${n(1000 / bd.per1000MiNew)} miles, ×(1 + ${bd.wornMultiplier}·wear²) as it wears and more as it ages; a Highway Pro breaks down ${pct(1 - cfg.tractors.highwayPro.breakdownMult)} less, a Flagship ${pct(1 - cfg.tractors.flagship.breakdownMult)} less. Each costs ${n(bd.repairFd[0])}–${n(bd.repairFd[1])} FD on an owned truck; the lessor pays on a leased one. A skilled driver means fewer.`,
          `<b>Rebuild</b> an idle owned truck at ${pct(wear.rebuildMaxCondition)} condition or worse: ${wear.rebuildDays} days in the shop, back to 100%. It costs ${n(wear.rebuildFd.workhorse)} FD for a Workhorse (${n(wear.rebuildFd.highwayPro)} Highway Pro, ${n(wear.rebuildFd.flagship)} Flagship), more the higher the odometer: double at ${n(wear.rebuildAgeMi)} miles.`,
          `A worn truck's break-even is higher, so it loses bids to fresher trucks. That, not a rule, is the reason to rebuild.`,
          `<b>Million-mile trucks:</b> a level every ${n(wear.milesPerLevel)} miles, up to ${wear.maxLevel}; every five levels adds ${pct(wear.fuelBonusPerFiveLevels)} fuel economy, up to ${pct(wear.maxFuelBonus)}.`,
          `Defects (worn brakes, tires, lights) build up slowly on any truck, faster if maintenance is skipped. They raise breakdown and crash odds and get trucks put out of service at inspections. Fix them from the Truck tab for ${n(cfg.safety.maintenance.fixFdPerDefect)} FD each.`,
        ]),
    },
  ];
}
