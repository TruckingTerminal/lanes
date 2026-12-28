import type { EconomyConfig } from "@lanes/config";
import { article, clock, fd, fromZero, gal, h2, h3, hours, inLanes, julia, link, list, num, p, pct, table, term } from "../../kit.js";
import { alwaysOpenShare } from "../../../network.js";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** A minute counted from a Monday's midnight, as "Wednesday 18:00". */
const at = (min: number): string => `${DAYS[Math.floor(min / 1440) % 7]} ${clock((min % 1440) / 60)}`;
/** docks.ts nextOpen, on a week that starts on a Monday: the first minute at or after `t` the dock is open. */
function nextOpen(t: number, h: { open: number; close: number; days: readonly number[] }): number {
  const first = Math.floor(t / 1440);
  for (let day = first; day < first + 8; day++) {
    if (!h.days.includes(day % 7)) continue;
    if (t < day * 1440 + h.close * 60) return Math.max(t, day * 1440 + h.open * 60);
  }
  return t;
}
const dayList = (days: readonly number[]): string => (days.length === 0 ? "never" : `${DAYS[days[0]!]} to ${DAYS[days[days.length - 1]!]}`);

/**
 * M7, docks and detention (outline: E docks, trips; C docks, dwell, detention; G hours). docks.ts as the live config runs it
 * (docks on, lateFromArrival on), trips.ts startLoading and startUnloading for the dwell, and detention with fromOpening.
 * The example's arrival times are a scenario; the slot, the waits and the hours come from the config.
 */
export default (cfg: EconomyConfig) => {
  const d = cfg.docks;
  const a = d.appointment;
  const det = cfg.detention;
  const [l0, l1] = cfg.dwell.loadMinutes;
  const [u0, u1] = cfg.dwell.unloadMinutes;
  const ops = cfg.equipmentOps;
  const perks = cfg.standing.perks;
  // The appointment example: the arrival estimate at booking, then the slot (docks.ts setSlot).
  const eta = 2 * 1440 + 14 * 60 + 20;
  const slot = Math.ceil((eta + a.leadMinutes) / 60) * 60;
  const opens = slot - a.earlyMinutes;
  const shuts = slot + a.graceMinutes;
  // The first-come example: a truck reaching a business-hours dock on a Friday evening.
  const friday = 4 * 1440 + (d.hours.fcfs.close + 1) * 60;
  const fcfsWait = (nextOpen(friday, d.hours.fcfs) - friday) / 60;
  const saturday = 5 * 1440 + (d.hours.daylight.close + 1) * 60;
  const dayWait = (nextOpen(saturday, d.hours.daylight) - saturday) / 60;
  const detentionLive = det.enabled && det.fromOpening !== true;
  const detentionNone = p(`In real trucking, when a dock holds a truck for more than a couple of free hours, the carrier bills the shipper or receiver for ${term("detention")}, which is pay by the hour for the wait. LANES doesn't pay detention today. Time at a dock costs you the hours, and you don't get anything back for them.`);
  return article({
    id: "docks-and-detention",
    section: "market",
    title: "Docks and detention",
    summary: `The three kinds of dock, their hours and appointment slots, how long loading takes, and ${det.enabled && det.fromOpening !== true ? "when a wait earns detention" : "why a wait at a dock doesn't earn detention"}.`,
    level: "game",
    body: [
      p(`A load starts and ends at a dock, which is a door in a warehouse wall where a trailer backs up to be loaded or emptied. Every dock in LANES is one of three kinds, and the load's ${term("commodity")} decides which one. Once you know the three, you'll know why a truck sometimes sits for hours a few miles from its delivery.`),
      fromZero(
        [
          p(`Some docks run by appointment. The receiver books a time for each truck and expects it then. Others are first come, first served, and trucks line up in the yard during opening hours. Either way, the driver is on the clock while waiting, and the day's legal hours may be running out.`),
          p(`Carriers often bill the shipper or receiver for <b>detention</b> when a truck is held for more than a couple of free hours. It's one of trucking's oldest arguments.`),
        ],
        "A door in a wall, and a line of trucks",
      ),

      h2("The three kinds"),
      table(
        ["Kind", "Who uses it", "When it works"],
        [
          [`<b>Appointment</b>`, `Every ${term("reefer")} load, plus dry van groceries, beverages and parcels going to the same distribution centers.`, `Loads at any hour. Unloads by ${term("slot")}.`],
          [`<b>First come</b>`, `The rest of the ${term("dry-van")} freight.`, `${clock(d.hours.fcfs.open)} to ${clock(d.hours.fcfs.close)}, ${dayList(d.hours.fcfs.days)}. The busiest dry-van places never close. Together they handle about ${pct(alwaysOpenShare(cfg))} of the first-come stops.`],
          [`<b>Daylight</b>`, `Every ${term("flatbed")} load.`, `${clock(d.hours.daylight.open)} to ${clock(d.hours.daylight.close)}, ${dayList(d.hours.daylight.days)}.`],
        ],
      ),
      p(`A truck that reaches a closed dock waits at the gate until it opens. ${d.lateFromArrival ? "At the receiver, that wait never makes a load late, because what counts is when the truck arrives. But it still uses up the truck's time, and it can eat into the next load's." : ""}`),

      h2("Appointment docks"),
      p(`When a truck sets out on a job with an appointment delivery, the receiver gives it a slot. The slot is ${hours(a.leadMinutes / 60)} after the truck should arrive, rounded up to the next full hour, and it's never later than the load's own appointment. The truck can unload from ${hours(a.earlyMinutes / 60)} before the slot to ${hours(a.graceMinutes / 60)} after it.`),
      list([
        `Say the truck should reach the receiver on ${at(eta)}. Its slot is ${at(slot)}, so it can unload from ${clock((opens % 1440) / 60)} to ${clock((shuts % 1440) / 60)}.`,
        `If it arrives at ${clock((opens % 1440) / 60 - 1)}, it waits an hour for the window to open.`,
        `If it arrives at ${clock((shuts % 1440) / 60 + 1)}, past the grace period, it has missed the slot and waits ${num(a.nextSlotHours[0])} to ${hours(a.nextSlotHours[1])} for the next one. A missed slot is the carrier's own fault.`,
      ]),
      p(`Appointment docks load at any hour, so a reefer pickup never has to wait for a dock to open. It only waits for the load to be ready.`),

      h2("First-come docks"),
      p(`A first-come dock loads and unloads whoever is there while it's open. The catch is the hours. A truck that reaches a business-hours dock on ${at(friday)} waits until it opens again, which is about ${hours(fcfsWait)}. That's a whole weekend parked at a gate. The big distribution places that never close save you from this, so it matters where a dry-van load starts and ends.`),
      h2("Daylight docks"),
      p(`Flatbed freight is loaded outdoors by crane and forklift, so its docks are open in daylight, ${num(d.hours.daylight.days.length)} days a week. A flatbed that reaches one on ${at(saturday)} waits about ${hours(dayWait)} for it to open again.`),
      julia(`A weekend at a gate is the quietest way to lose money I know. Check the delivery day before you book a dry van or flatbed load into a small town on a Friday.`, "concerned"),

      h2("Loading and unloading"),
      p(`Once the dock takes the truck, loading takes ${num(l0 / 60)} to ${hours(l1 / 60)} and unloading takes ${num(u0 / 60)} to ${hours(u1 / 60)}. It's a different time at every stop. The driver is working, but not driving.`),
      list([
        ...(ops.enabled ? [`A flatbed takes longer. Add ${num(ops.flatbedSecureMinutes[0] / 60)} to ${hours(ops.flatbedSecureMinutes[1] / 60)} at the shipper for chains, straps and tarps, and ${num(ops.flatbedUntarpMinutes[0] / 60, 1)} to ${hours(ops.flatbedUntarpMinutes[1] / 60)} at the receiver to take the tarps off.`] : []),
        ...(cfg.standing.enabled ? [`If you're at ${term("standing")} tier ${num(perks.dockTier)} or better with a market's shippers, you go to the front of the line at that market's docks. That saves you ${num(perks.dockMinutes)} minutes on every loading and unloading there.`] : []),
        ...(ops.enabled ? [`A loaded reefer's cooling unit keeps running while the truck waits at the gate. It burns about ${gal(ops.reeferUnitGalPerHour, 1)} of diesel an hour.`] : []),
        `A night spent loaded at a closed dock is a night out in the open, where cargo thieves can find the truck (${link("cargo-theft-today")}).`,
      ]),

      h2("Detention"),
      ...(det.enabled
        ? detentionLive
          ? [p(`The first ${hours(det.freeHours)} of a wait at a closed dock are free. After that, the wait earns ${fd(det.fdPerHour)} an hour, up to ${hours(det.maxHours)} a stop, and the load's poster pays it along with the load. A missed slot doesn't earn any, and neither does waiting for a load that isn't ready.`)]
          : [detentionNone]
        : [detentionNone]),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's sheet" }, [
        p(`The route part of the sheet gives you the pickup and delivery times, with the days they fall on. The kind of dock depends on the commodity named on the card. The table in ${link("places-and-commodities")} lists the dock for each one.`),
      ]),
      inLanes({ screen: "Truck tab", control: "the truck card and the next three days" }, [
        p(`When a truck is at a dock for hours, its hours line says so. It tells you when the truck will be done there and how many driving hours it will have after that. On the plan, dots mark a wait at a dock.`),
      ]),
      h3("Tight waits"),
      p(`When the game checks whether a truck can make a load, it uses the longest time at every dock and counts the hours each one is closed. So a plan it allows makes the deadline, even if that plan includes a weekend at a gate. Whether the wait is worth it is up to you, so check the day you'll arrive.`),

      h2("Common mistakes"),
      list([
        `Booking a dry van load that gets to a business-hours town on a Friday evening.`,
        `Taking a load that gets the truck to an appointment dock hours before its slot, then waiting at the gate for it.`,
        `Counting on detention pay to cover a long wait.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("delivery-windows")}.`,
        `After this: ${link("a-trip")}, and ${link("hours-and-nights")} for how dock time and driving hours fit together.`,
        `In the real world: ${link("docks")}.`,
      ]),
    ],
  });
};
