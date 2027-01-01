import { fallOffHow, fallOffSaid, tenderWalk } from "../brokerrules.js";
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
const bookNowGuide = "Takes a load at its book-now price when it covers break-even plus your margin, and that margin shrinks the longer the truck sits and the farther its driver is from home";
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
const moveIdleGuide = "After a set number of idle rounds, sends the truck empty to the nearby hub with the most freight nobody has taken for its trailer";
/** The home rule's row (the limits on or off). */
const homeGuide = (cfg: EconomyConfig): string =>
  cfg.labor.homeAtOnce
    ? `After so many days out, the truck heads home and its driver takes days off, starting right away if it stops within ${cfg.map.nearbyRadiusMi} miles of your home hub, and the dispatcher leaves the truck alone until they're over`
    : "After so many days out, the truck heads for your home hub and its driver takes days off, and the dispatcher leaves the truck alone until they're over";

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
        ? `When nothing in reach pays a truck's floor, lets a truck with nothing booked take a cheap load toward a market where it shouldn't have to wait as long. It bids the load's ceiling at the round, and it never loses more than driving there empty would cost`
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
      ? `A driver gets ${hos.drivingHoursPerDay} driving hours a shift: ${speed}. Those hours come back ${hos.restHours} hours after the truck last drove, so time at a dock counts toward the rest. A team of two drivers gets ${team}.`
      : `A driver gets ${hos.drivingHoursPerDay} driving hours in a ${hos.dutyDayHours}-hour duty day that starts when the truck first rolls: ${speed}. A team of two drivers gets ${team}.`,
    ...(hos.breakMinutes > 0 ? [`After ${hos.breakAfterHours} hours of driving in a shift, the driver takes a ${hos.breakMinutes}-minute break, on duty but not driving.`] : []),
    ...(hos.cycleHours > 0 ? [`<b>The week.</b> A driver can drive ${hos.cycleHours} hours in all (a team truck gets ${hos.cycleHours * 2}). It takes ${hos.restartHours} hours in a row without driving to get them back.`] : []),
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
  "<b>Detention.</b> In real trucking, a dock can keep your truck for a few free hours, and if it takes longer, you bill for the extra time. LANES doesn't pay detention today. If a dock is closed, your wait ends when it opens, and loading, unloading, waiting for a slot and waiting for a load that isn't ready are all part of the job. Time at a dock only costs you the truck's hours.";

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
        p(`Standing orders are your dispatcher's rules. ${cfg.guard.dispatcherDefaultOn ? "Whoever dispatches" : "Once you switch your dispatcher on (on the Truck tab), whoever dispatches"} (you as owner, plus any dispatchers you hire) runs them every round for every idle truck you didn't place a bid for by hand. Their skill decides how well it goes:`) +
        ul([
          // Page batch P84, item A2: with dispatcher.limits on, a person's company's dispatcher prices on the true break-even
          // (standingOrders.ts and board.ts: trueBreakEven, no noise); estimateBreakEven's noise reaches AI companies only.
          cfg.dispatcher.limits.enabled
            ? `<b>Pricing:</b> they know your costs exactly, with no guessing. Their skill changes how much of the empty run afterward they price in and how far ahead they look. ${cfg.population.humansOnly?.enabled === true ? `(The stand-in carriers in a test world misjudge their costs by about ${pctx(lab.dispatcher.noise[0])} when green and ${pctx(lab.dispatcher.noise[1])} at their best.)` : `(The dispatcher at one of the game's own companies misjudges its costs by about ${pctx(lab.dispatcher.noise[0])} when green and ${pctx(lab.dispatcher.noise[1])} at its best.)`}`
            : `<b>Pricing:</b> they misjudge their own costs by about ${pctx(lab.dispatcher.noise[0])} when green and ${pctx(lab.dispatcher.noise[1])} at their best. The loads they win tend to be the ones they priced too low.`,
          `<b>Reload awareness:</b> they price in ${lab.dispatcher.reloadAware[0]}× to ${lab.dispatcher.reloadAware[1]}× of the empty run out of a destination.`,
          `<b>Foresight:</b> they look 0 to ${lab.dispatcher.foresightDays[1]} days ahead on each market's season when pricing loads and moving idle trucks.`,
          `<b>Span:</b> you can run ${lab.owner.span} trucks, and a hired dispatcher can run ${lab.dispatcher.span[0] === lab.dispatcher.span[1] ? `up to ${lab.dispatcher.span[0]}` : `${lab.dispatcher.span[0]}–${lab.dispatcher.span[1]}`}. If you have more trucks than your team can run, some idle ones sit out each round.`,
        ]) +
        p(`<b>You can always beat the best of them by hand.</b> You see everything they see: exact ceilings, reload odds, every market's season a year out, and where ${cfg.population.humansOnly?.enabled === true ? "other carriers are" : "the game's own companies are"} crowding. You're not stuck with their rules or their mistakes. The Staff tab shows your team's numbers.`),
    },
    {
      id: "orders",
      section: S,
      title: "Standing orders",
      html:
        // Page batch P85a, item 12: with population.humansOnly the game runs no company in the shared world; a test world's
        // stand-ins are the rule bots' carriers (game.ts openingPopulation).
        p(`Set them under Dispatcher, on the Truck tab. ${cfg.population.humansOnly?.enabled === true ? "They're the same rules the stand-in carriers in a test world run on." : "They're the same rules the game's own companies use."}`) +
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
        p(`Each truck bids on up to ${cfg.board.maxBidsPerTruckPerRound} loads a round, most profitable first, and it wins at most one. You get ${cfg.board.freeStandingOrders} standing orders plus a floor.`) +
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
          `Loading and unloading take ${cfg.dwell.loadMinutes[0] / 60}–${cfg.dwell.loadMinutes[1] / 60} hours each, on duty but not driving.${cfg.equipmentOps.enabled ? ` A flatbed adds ${cfg.equipmentOps.flatbedSecureMinutes[0]}–${cfg.equipmentOps.flatbedSecureMinutes[1]} minutes at the shipper to chain the load down and tarp it, and ${cfg.equipmentOps.flatbedUntarpMinutes[0]}–${cfg.equipmentOps.flatbedUntarpMinutes[1]} minutes at the receiver to take the tarp off.` : ""}`,
          ...(cfg.docks.enabled
            ? [
                `<b>Docks.</b> There are three kinds of docks, and a load's commodity decides which kind it uses (${see("commodities", "Places, commodities and appointments")}). An <b>appointment</b> dock loads at any hour but unloads by slot. The receiver gives your truck a slot when it starts the job. If the truck gets there more than ${cfg.docks.appointment.earlyMinutes / 60} hours before its slot, it waits. If it gets there more than ${cfg.docks.appointment.graceMinutes / 60} hours after, it waits ${cfg.docks.appointment.nextSlotHours[0]}–${cfg.docks.appointment.nextSlotHours[1]} hours for the next one. A <b>first-come</b> dock is open ${hh(cfg.docks.hours.fcfs.open)}–${hh(cfg.docks.hours.fcfs.close)}, ${cfg.docks.hours.fcfs.days.length} days a week, though the busiest places never close. A <b>daylight</b> dock is open ${hh(cfg.docks.hours.daylight.open)}–${hh(cfg.docks.hours.daylight.close)}, ${cfg.docks.hours.daylight.days.length} days a week. If a truck gets to a closed dock, it waits for it to open.${cfg.docks.lateFromArrival ? " What counts as late depends on when the truck reaches the receiver, so waiting at its dock never makes a load late." : ""}`,
              ]
            : []),
          ...(cfg.detention.enabled
            ? [cfg.detention.fromOpening === true
                ? DETENTION_NONE
                : `<b>Detention.</b> A wait at a closed dock past ${cfg.detention.freeHours} free hours earns ${n(cfg.detention.fdPerHour)} FD an hour, up to ${cfg.detention.maxHours} hours a stop, paid by the load's poster with the load. You don't earn any for waiting for a slot or for a load that isn't ready.`]
            : []),
          cfg.windows.enabled && cfg.windows.oneDeadline
            ? `On time means you're at the receiver by the load's delivery deadline (below). That goes for your record, your Miles and any claim. After the deadline, you're late.`
            : cfg.windows.enabled
            ? `Your on-time record has a separate due time. That's the drive at the legal pace from when the truck starts the job (or the load is ready), plus the worst-case dock time and ${cfg.freight.deliverySlackMinutes / 60} hours of slack, and it's never later than the delivery deadline (below). ${cfg.freight.earlyThresholdMinutes / 60} hours early or more counts as early. Past that due time, you're late on your record, but the poster can only file a claim once you're past the delivery deadline.`
            : `A load is due after the drive at the legal pace, the worst-case dock time and ${cfg.freight.deliverySlackMinutes / 60} hours of slack. ${cfg.freight.earlyThresholdMinutes / 60} hours early or more counts as early. Anything past due is late.`,
          `A breakdown stops the truck ${bd.delayHours[0]}–${bd.delayHours[1]} hours and can make it late.`,
          ...(cfg.businesses.parking.stopInTown
            ? [`<b>Nights.</b> When a driver's hours run out, the truck stops at a truck stop with room. If there isn't one in reach, it sleeps on the shoulder, where a patrol can give it a ${n(cfg.businesses.parking.shoulderFineFd)} FD ticket. On your dispatcher's card, you can choose towns instead. Then a truck that has already driven today won't leave town on a leg if it would have to spend a night on the shoulder to finish it${cfg.businesses.parking.stopInTownMidLeg ? `. If its hours run out in the middle of a leg, it spends the night in the nearest town within ${cfg.businesses.parking.stopInTownMaxMi} miles, and the miles there and back count as driven` : ""}.`]
            : []),
        ]) +
        (cfg.windows.enabled
          ? h("Delivery windows") +
            ul([
              `<b>Ready.</b> About ${pct(cfg.windows.leadDays[0]![2])} of loads are ready the day they're posted. The rest are posted a day or more ahead, up to ${cfg.windows.leadDays[cfg.windows.leadDays.length - 1]![1]} days. A load ready the same day pays ${pct(cfg.windows.sameDayPremium - 1)} more.`,
              `<b>Pick up by.</b> At a shipper with appointments, the pickup closes ${cfg.windows.pickupHours.appointment} hours after the load is ready. At a first-come dock, it's ${cfg.windows.pickupHours.firstCome} hours.${cfg.windows.fullOpenDay && cfg.docks.enabled ? ` If the dock has set hours, the pickup never closes while the dock is closed. It moves up to the end of the dock's last open hours before then. If that doesn't leave the ${cfg.dwell.loadMinutes[1] / 60} hours that loading can take, the window becomes the dock's next full open day instead, and the load is ready when the dock opens. The pickup times on the card are always ones the dock can meet.` : ""} You don't get detention pay for waiting at the shipper before the load is ready.`,
              `<b>Deliver by.</b> The deadline is when the pickup closes, plus the drive at legal hours, plus extra hours that depend on the commodity (${see("commodities", "Places, commodities and appointments")}). For a hot load, it's counted from when the load is ready, at the hot pace.`,
              `<b>The pay in the last days.</b> A load's price stays the same until the last ${cfg.windows.urgencyRounds / cfg.time.boardRoundHours.length} days before its pickup closes. Then it goes up as the pickup window closes (${tenderWalk(cfg) ? "a load a player posted keeps its price, unless a shipper gave it to that player's brokerage" : "unless a player posted the load"}). If you wait, you could get a better price, but another carrier could book the load first, or the pickup could close with nobody on it.`,
              `<b>Claims.</b> Whoever posted the load claims a share of the pay it was booked at: ${pct(cfg.windows.lateClaimShare)} for a late delivery and ${pct(cfg.windows.noShowClaimShare)} for a no-show (your truck isn't at the shipper when the pickup closes). Each one is also a mark on your record.${cfg.windows.claimsInFull ? " You pay a claim in full like any other bill, including one for a release, even if it takes your cash below zero." : ""}`,
              `<b>Booking ahead.</b> A truck on a job can book its next load: one ahead, never two. Releasing it costs ${pct(cfg.windows.cancelClaimShare.early)} of its pay, or ${pct(cfg.windows.cancelClaimShare.urgent)} in the last ${cfg.windows.urgencyRounds / cfg.time.boardRoundHours.length} days before its pickup closes, and it puts a mark on your record. If a breakdown puts the load out of reach and your dispatcher booked it, the dispatcher releases it for ${pct(cfg.windows.cancelClaimShare.early)}. If you booked it by hand, it waits for you. You can release it for ${pct(cfg.windows.cancelClaimShare.early)} within a round, or keep it and see if you make it before the pickup closes.${cfg.windows.releaseCurrent ? ` You can also release the load a truck is on its way to, for the same shares, until loading starts. The truck stops at the nearest town, its empty miles so far earn nothing, and you can't book that load again.` : ""}`,
              `<b>Lost loads.</b> If nobody books a load by the time its pickup closes, it's lost. A broker whose load is lost pays a fall-off charge of ${fallOffSaid(cfg)} of what the shipper agreed to pay.${fallOffHow(cfg)} If it's a shipper's load, the goods go unsold.`,
            ])
          : "") +
        h("Hot loads") +
        p(`About ${pct(hl.share)} of long-haul freight (${hl.minMiles} miles or more) is hot. It pays ${hl.premium[0]}–${hl.premium[1]}× for a window that assumes ${hl.hoursPerDay} driving hours a day with only ${hl.slackMinutes / 60} hours of slack. A solo driver can't make it legally, but a team can. ${hl.premiumFromArrival ? "If it reaches its receiver late" : "If it's delivered late"}, a hot load pays only ${pct(hl.lateKeepsPremium)} of its premium. Every hot load needs at least standard vetting.`),
    },
    {
      id: "roads",
      section: S,
      title: "Roads, tolls and weather",
      html:
        p(`Every lane runs on the real road network, the interstates and US highways you see on the map. Each route is the fastest way between its two hubs at interstate speed (${cfg.roads.routing.mph[0]} mph) or two-lane highway speed (${cfg.roads.routing.mph[1]} mph). Trucks move along the road on the map, and weigh stations sit on the roads a route actually takes.`) +
        ul([
          `<b>Tolls.</b> Toll roads (the Pennsylvania Turnpike, the Ohio and Indiana toll roads, the New Jersey Turnpike, Florida's Turnpike, the Kansas and Oklahoma turnpikes, the New York Thruway and others) charge a truck by the mile at their real rates. Routes weigh a toll against the time it saves, so a free road wins when it's nearly as fast. You pay tolls as you drive the miles, the load board shows them on every load, and your break-even counts them. Shippers pay a little more for toll routes, the way they pay a fuel surcharge.`,
          `<b>Two-lane highway.</b> A stretch of US highway is slower and ${cfg.roads.crashHighwayMult}× as likely to see a crash as an interstate. A load's sheet shows how much of its route runs on it, under "${LOAD.more}". In the board's table, open a row and the driving line says it too.`,
          `<b>Winter.</b> From December to February, crash odds go up the farther you are north of ${cfg.roads.winter.fromLat}° latitude: up to +${pct(cfg.roads.winter.gain.interstate)} on interstates and +${pct(cfg.roads.winter.gain.highway)} on highways at the Canadian border. A Minneapolis run in January is not a Houston run in June.`,
          `<b>Hours.</b> A load's delivery window is based on how long its route really takes to drive, not a flat speed. So a lane on two-lane highway gives you more time than an interstate lane of the same length.`,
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
                return `Your reputation is how brokers and shippers rate you when they choose a carrier, and it's ${pct(cfg.board.scoreWeights.reputation)} of every bid's score. It starts at 100% and can drop in three ways. <b>Your safety record</b> can take off up to ${pct(r.safety)}. It counts violations per inspection and at-fault crashes per truck, and an open alert or a poor rating holds it down until it clears. <b>Service failures</b> can take off up to ${pct(r.service)}. Those are no-shows, releases, deliveries past Deliver by and cargo claims, compared with the loads you deliver, and they fade over weeks. <b>Experience</b> can take off up to ${pct(r.experience)}. A new company starts with all of that off and earns it back with loads paid by NPC shippers and brokers (never your own freight). Each load counts by its miles and fades over months, and ${r.experienceCap} recent loads give you full experience. A clean, experienced carrier wins at a price a corner-cutter can't. The Company page shows your reputation and its three parts.`;
              })()
            : cfg.windows.enabled
            ? `Your reputation is your on-time rate, smoothed out. A new company starts out as if it had ${cfg.reputation.priorLoads} loads at ${pct(cfg.reputation.start)}. Every load you deliver on time${cfg.windows.oneDeadline ? " (by its Deliver by)" : ""} raises it. A late one lowers it, and every load you release or don't pick up lowers it just as much. It's ${pct(cfg.board.scoreWeights.reputation)} of every bid's score, so a good record wins loads at higher rates. The Company page shows your reputation and the marks behind it.`
            : `Your reputation is your on-time rate, smoothed out. A new company starts out as if it had ${cfg.reputation.priorLoads} loads at ${pct(cfg.reputation.start)}, and then every delivery moves it. It's ${pct(cfg.board.scoreWeights.reputation)} of every bid's score, so a good record wins loads at higher rates.`,
        ) +
        p(`Your level is the square root of loads delivered ÷ ${cfg.reputation.loadsPerLevelSq}, up to ${cfg.reputation.maxLevel}, and it multiplies the Miles you earn (×${cfg.miles.reputationRange[0]}–${cfg.miles.reputationRange[1]}). Going broke resets both.`),
    },
    {
      id: "wear",
      section: S,
      title: "Wear, breakdowns and rebuilds",
      html:
        ul([
          `If you own a truck, its condition drops from 100% to 0 over the ${n(wear.lifeMiles)} miles after its last rebuild. When it's fully worn, it uses ${pct(1 / (1 - wear.mpgLossWorn) - 1)} more fuel and costs twice as much to maintain.`,
          `A new Workhorse breaks down about once every ${n(1000 / bd.per1000MiNew)} miles. The odds go up by ×(1 + ${bd.wornMultiplier}·wear²) as it wears, and more as it ages. A Highway Pro breaks down ${pct(1 - cfg.tractors.highwayPro.breakdownMult)} less often, and a Flagship ${pct(1 - cfg.tractors.flagship.breakdownMult)} less often. Each breakdown costs ${n(bd.repairFd[0])}–${n(bd.repairFd[1])} FD on a truck you own. On a leased truck, the lessor pays. A skilled driver has fewer breakdowns.`,
          `<b>Rebuild</b> an idle truck you own once it's at ${pct(wear.rebuildMaxCondition)} condition or worse. It spends ${wear.rebuildDays} days in the shop and comes back at 100%. It costs ${n(wear.rebuildFd.workhorse)} FD for a Workhorse (${n(wear.rebuildFd.highwayPro)} for a Highway Pro, ${n(wear.rebuildFd.flagship)} for a Flagship), and the price goes up with the odometer: it doubles at ${n(wear.rebuildAgeMi)} miles.`,
          `A worn truck's break-even is higher, so it loses bids to fresher trucks. That's the reason to rebuild. No rule makes you do it.`,
          `<b>Million-mile trucks:</b> a truck gains a level every ${n(wear.milesPerLevel)} miles, up to level ${wear.maxLevel}. Every five levels add ${pct(wear.fuelBonusPerFiveLevels)} to its fuel economy, up to ${pct(wear.maxFuelBonus)}.`,
          `Defects (worn brakes, tires, lights) build up slowly on any truck, faster if maintenance is skipped. They raise breakdown and crash odds and get trucks put out of service at inspections. Fix them from the Truck tab for ${n(cfg.safety.maintenance.fixFdPerDefect)} FD each.`,
        ]),
    },
  ];
}
