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
  const detentionNone = p(`In real trucking, a carrier whose truck is held at a dock past a couple of free hours bills the shipper or receiver for ${term("detention")}: pay by the hour for the wait. LANES pays no detention today, so time at a dock costs you the hours and nothing comes back for them.`);
  return article({
    id: "docks-and-detention",
    section: "market",
    title: "Docks and detention",
    summary: `The three kinds of dock, their hours and appointment slots, how long loading takes, and ${det.enabled && det.fromOpening !== true ? "when a wait earns detention" : "why a wait at a dock earns no detention"}.`,
    level: "game",
    body: [
      p(`A load starts and ends at a dock: a door in a warehouse wall where a trailer backs up to be loaded or emptied. In LANES every dock is one of three kinds, set by the load's ${term("commodity")}. Know the three and you'll know why a truck sometimes stands still for hours a few miles from its delivery.`),
      fromZero(
        [
          p(`Some docks run by appointment: the receiver books a time for each truck and expects it then. Others work first come, first served: trucks queue in the yard during opening hours. Either way the driver is on the clock while waiting, and the day's legal hours may be running out.`),
          p(`Carriers commonly bill the shipper or receiver for <b>detention</b> when a truck is held past a couple of free hours. It's one of trucking's oldest arguments.`),
        ],
        "A door in a wall, and a queue",
      ),

      h2("The three kinds"),
      table(
        ["Kind", "Who uses it", "When it works"],
        [
          [`<b>Appointment</b>`, `Every ${term("reefer")} load, and dry van groceries, beverages and parcels bound for the same distribution centres.`, `Loads at any hour. Unloads by ${term("slot")}.`],
          [`<b>First come</b>`, `The rest of the ${term("dry-van")} freight.`, `${clock(d.hours.fcfs.open)} to ${clock(d.hours.fcfs.close)}, ${dayList(d.hours.fcfs.days)}. The busiest dry-van places never close: together they take about ${pct(alwaysOpenShare(cfg))} of the first-come stops.`],
          [`<b>Daylight</b>`, `Every ${term("flatbed")} load.`, `${clock(d.hours.daylight.open)} to ${clock(d.hours.daylight.close)}, ${dayList(d.hours.daylight.days)}.`],
        ],
      ),
      p(`A truck that reaches a shut dock waits at the gate until it opens. ${d.lateFromArrival ? "At the receiver that wait never makes a load late: on time counts from the truck's arrival. It still eats the truck's time, and the next load's." : ""}`),

      h2("Appointment docks"),
      p(`When a truck sets out on a job with an appointment delivery, the receiver gives it a slot: the hour after its expected arrival plus ${hours(a.leadMinutes / 60)}, and never later than the load's own appointment. The truck may unload from ${hours(a.earlyMinutes / 60)} before the slot to ${hours(a.graceMinutes / 60)} after it.`),
      list([
        `Say the truck is expected at the receiver at ${at(eta)}. Its slot is ${at(slot)}, so it may unload from ${clock((opens % 1440) / 60)} to ${clock((shuts % 1440) / 60)}.`,
        `It arrives at ${clock((opens % 1440) / 60 - 1)}: it waits an hour for the window to open.`,
        `It arrives at ${clock((shuts % 1440) / 60 + 1)}, past the grace: it has missed the slot and waits ${num(a.nextSlotHours[0])} to ${hours(a.nextSlotHours[1])} for the next one. A missed slot is the carrier's own doing.`,
      ]),
      p(`Appointment docks load at any hour, so a reefer pickup never waits for opening time, only for the load to be ready.`),

      h2("First-come docks"),
      p(`A first-come dock loads and unloads whoever is there while it's open. The catch is the hours. A truck that reaches a business-hours dock on ${at(friday)} waits until it opens again: about ${hours(fcfsWait)}. That's a weekend parked at a gate. The big distribution places that never close spare you this, so where a dry-van load starts and ends matters.`),
      h2("Daylight docks"),
      p(`Flatbed freight is loaded by crane and forklift in the open, so its docks keep daylight hours, ${num(d.hours.daylight.days.length)} days a week. A flatbed that reaches one at ${at(saturday)} waits about ${hours(dayWait)}, until the next opening.`),
      julia(`A weekend at a gate is the quietest way to lose money I know. Check the delivery day before you book a dry van or flatbed load into a small town on a Friday.`, "concerned"),

      h2("Loading and unloading"),
      p(`Once the dock takes the truck, loading takes ${num(l0 / 60)} to ${hours(l1 / 60)} and unloading ${num(u0 / 60)} to ${hours(u1 / 60)}, a different time each stop. The driver is working but not driving.`),
      list([
        ...(ops.enabled ? [`A flatbed takes longer: ${num(ops.flatbedSecureMinutes[0] / 60)} to ${hours(ops.flatbedSecureMinutes[1] / 60)} more at the shipper for chains, straps and tarps, and ${num(ops.flatbedUntarpMinutes[0] / 60, 1)} to ${hours(ops.flatbedUntarpMinutes[1] / 60)} at the receiver to untarp.`] : []),
        ...(cfg.standing.enabled ? [`A carrier with ${term("standing")} tier ${num(perks.dockTier)} or better with a market's shippers goes ahead of the queue at that market's docks: ${num(perks.dockMinutes)} minutes off each loading and unloading there.`] : []),
        ...(ops.enabled ? [`A loaded reefer's cooling unit keeps running while it waits at the gate, about ${gal(ops.reeferUnitGalPerHour, 1)} of diesel an hour.`] : []),
        `A night spent loaded at a shut dock is a night in the open, where cargo thieves can find it (${link("cargo-theft-today")}).`,
      ]),

      h2("Detention"),
      ...(det.enabled
        ? detentionLive
          ? [p(`A wait at a shut dock past ${hours(det.freeHours)} free earns ${fd(det.fdPerHour)} an hour, up to ${hours(det.maxHours)} a stop, paid by the load's poster with the load. A missed slot earns none, and neither does waiting for a load that isn't ready.`)]
          : [detentionNone]
        : [detentionNone]),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's sheet" }, [
        p(`The sheet's route part gives the pickup and delivery times, with the days they fall on. The kind of dock follows the commodity named on the card: the table in ${link("places-and-commodities")} lists each one's.`),
      ]),
      inLanes({ screen: "Truck tab", control: "the truck card and the next three days" }, [
        p(`A truck at a dock for hours says so on its hours line: at the dock until when, then the driving hours it will have. On the plan, dots mark a wait at a dock.`),
      ]),
      h3("Tight waits"),
      p(`When the game checks whether a truck can make a load, it counts every dock at its longest and every shut dock's hours. So a plan it allows makes the deadline, even if the plan includes a weekend at a gate. Whether that wait is worth it is your call: check the day you'll arrive.`),

      h2("Common mistakes"),
      list([
        `Booking a dry van load into a business-hours town that arrives on a Friday evening.`,
        `Taking a load that brings the truck to an appointment dock hours before its slot, then waiting at the gate for it.`,
        `Counting on detention to pay for a long wait.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("delivery-windows")}.`,
        `After this: ${link("a-trip")}, and ${link("hours-and-nights")} for how dock time and driving hours meet.`,
        `In the real world: ${link("docks")}.`,
      ]),
    ],
  });
};
