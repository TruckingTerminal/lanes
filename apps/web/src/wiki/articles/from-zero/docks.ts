import type { EconomyConfig } from "@lanes/config";
import { article, clock, COMMODITY_NAME, days, example, flow, fromZero, h2, h3, hours, inLanes, julia, link, list, p, pct, table, term, timeline } from "../../kit.js";
import { alwaysOpenShare } from "../../../network.js";

/** Z9: docks, appointments, first come, dwell and detention, for someone who has never backed up to one. */
export default (cfg: EconomyConfig) => {
  const k = cfg.docks;
  const a = k.appointment;
  const fc = k.hours.fcfs;
  const dl = k.hours.daylight;
  const always = alwaysOpenShare(cfg);
  const ops = cfg.equipmentOps;
  const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  /** "Monday to Friday" from a dock's day list (0 = Monday, as the calendar counts from time.weekdayOfDay0). */
  const dayRun = (ds: readonly number[]) => (ds.length === 7 ? "every day" : `${WEEK[ds[0]!]} to ${WEEK[ds[ds.length - 1]!]}`);
  const [loadLo, loadHi] = cfg.dwell.loadMinutes;
  const [unLo, unHi] = cfg.dwell.unloadMinutes;

  // Worked example 1: a dry van reaches a first-come receiver that keeps hours, on the last open day, after closing.
  const lastDay = fc.days[fc.days.length - 1]!;
  const arriveH = fc.close + 1;
  let waitH = 24 - arriveH; // the rest of that day
  let d = (lastDay + 1) % 7;
  while (!fc.days.includes(d)) {
    waitH += 24;
    d = (d + 1) % 7;
  }
  waitH += fc.open;
  const nextOpenDay = WEEK[d]!;

  // Worked example 2: an appointment load. The slot is set at booking: the arrival estimate plus the lead, rounded up to the hour.
  const etaH = 14 + 10 / 60;
  const slotH = Math.ceil(etaH + a.leadMinutes / 60);
  const earliestH = slotH - a.earlyMinutes / 60;
  const latestH = slotH + a.graceMinutes / 60;

  const detentionOn = cfg.detention.enabled;
  const detentionNever = detentionOn && cfg.detention.fromOpening === true;
  const dockPerk = cfg.standing.enabled ? cfg.standing.perks : null;

  return article({
    id: "docks",
    section: "from-zero",
    title: "Docks: appointments, first come and waiting",
    summary: "How a truck gets loaded and unloaded: appointment docks, first-come docks, how long a dock takes, what waiting costs, and how LANES runs all three.",
    level: "basics",
    body: [
      p(`Every load starts and ends at a dock: a raised door in the side of a warehouse, a factory or a store's distribution center, where a trailer backs up so a forklift can drive straight in. Drivers spend a surprising part of their lives at these doors. Knowing how they work tells you why a 400-mile load can still eat a whole day.`),
      fromZero(
        [
          p(`A shipper loads the trailer at its dock; the ${term("receiver")} unloads it at theirs. Neither of them runs on the truck's schedule. They have their own shifts, their own forklifts and their own line of trucks already waiting.`),
          p(`So the dock decides when the truck is done, not the driver. A driver who shows up at 3 in the morning to a door that opens at 7 doesn't get loaded at 3. They wait, usually in the cab, often in the lot or on the street outside.`),
        ],
        "The door decides",
      ),
      h2("Two ways a dock lets trucks in"),
      p(`Real docks run on one of two systems, and many run a mix.`),
      h3("By appointment"),
      p(`An ${term("appointment")} dock gives each truck a time, usually booked when the load is booked. Big grocery and retail distribution centers work this way: they plan their labor around a schedule of doors and times. Arrive inside your window and you go to a door. Arrive late and you may lose the slot and wait for the next free one, which can be hours away. Arriving very early doesn't buy you anything either.`),
      h3("First come, first served"),
      p(`A ${term("first-come-first-served")} dock (truckers say "FCFS") loads trucks in the order they arrive, during its open hours. No appointment, but no promise either: if six trucks got there before you, you're seventh. Smaller plants and many dry-goods warehouses work this way. Some run around the clock; plenty keep office hours and lock the gate at night and on weekends.`),
      h2("How long a dock takes"),
      p(`The time a truck spends at a shipper or receiver is its ${term("dwell-time")}. A smooth live load or unload takes an hour or two. A slow one, with a backed-up yard or a short-handed crew, can take most of a shift, and the clock the driver is on doesn't stop for it: in the real world that time counts against the driver's daily on-duty limit.`),
      p(`Some freight adds its own work. A flatbed driver has to chain, strap and often tarp the load before leaving, and undo it all at the other end. A refrigerated trailer, a ${term("reefer")}, keeps its cooling unit running the whole time it waits, burning fuel.`),
      h2("Detention: getting paid to wait"),
      p(`Because waiting costs a carrier real money, most rate agreements give the shipper or receiver a couple of hours of free time and then pay the carrier by the hour after that. That pay is called ${term("detention")}. In practice it is one of the most argued-over lines on a trucking invoice: the dock says the truck was late, the carrier says the door wasn't ready, and somebody has to prove it.`),
      p(`One rule runs through every version of it: a dock pays for the time it held you up, not for the time you chose to arrive early. Showing up the night before for a morning appointment is your own overnight.`),
      flow(
        [
          { label: "Arrive", sub: "check in at the gate" },
          { label: "Wait", sub: "for a door, or for opening", tone: "warn", via: "if busy or shut" },
          { label: "At the door", sub: "load or unload", via: "called in" },
          { label: "Paperwork", sub: "signed and sealed", tone: "good", via: "done" },
        ],
        { caption: "A dock visit, as a driver lives it." },
      ),
      julia(`I once spent nine hours at a distribution center in July with a truck full of ice cream and a reefer that sounded like a lawnmower having opinions. The ice cream was fine. I've been less fine about docks ever since.`),
      h2("How LANES runs its docks"),
      p(`Every load in LANES uses one of three kinds of dock, decided by what it carries:`),
      table(
        ["Kind", "Who uses it", "Hours"],
        [
          [
            "<b>Appointment</b>",
            `Every reefer load, and these dry-van goods that go to the same distribution centers: ${k.appointmentCommodities.map((id) => ((x) => x.charAt(0).toLowerCase() + x.slice(1))(COMMODITY_NAME[id] ?? id)).join(", ")}.`,
            `Loads at any hour; unloads by slot.`,
          ],
          [
            "<b>First come</b>",
            `Other dry-van freight.`,
            `${clock(fc.open)}–${clock(fc.close)}, ${dayRun(fc.days)}. The busiest places (the biggest by dry-van freight, together about ${always === 0.5 ? "half" : pct(always)} of all first-come stops) never close.`,
          ],
          ["<b>Daylight</b>", `Flatbed freight.`, `${clock(dl.open)}–${clock(dl.close)}, ${dayRun(dl.days)}.`],
        ],
      ),
      p(`A dock's hours read the game's own calendar, which starts its first day on a ${WEEK[cfg.time.weekdayOfDay0]}. ${link("game-time", "Game time")} has the rest of the clock.`),
      h3("Dock time"),
      list([
        `Loading takes ${hours(loadLo / 60)} to ${hours(loadHi / 60)}, unloading ${hours(unLo / 60)} to ${hours(unHi / 60)}. The driver is on duty but not driving.`,
        ...(ops.enabled
          ? [
              `A flatbed adds ${ops.flatbedSecureMinutes[0]}–${ops.flatbedSecureMinutes[1]} minutes to secure the load at the shipper and ${ops.flatbedUntarpMinutes[0]}–${ops.flatbedUntarpMinutes[1]} to untarp it at the receiver.`,
              `A loaded reefer's unit keeps burning diesel while it waits at a receiver's gate.`,
            ]
          : []),
        ...(dockPerk
          ? [`A carrier with standing of tier ${dockPerk.dockTier} or better at a market goes ahead in the queue at that market's docks: ${dockPerk.dockMinutes} minutes off each loading and unloading there. ${link("standing", "Standing")} explains the tiers.`]
          : []),
      ]),
      h3("Appointment slots"),
      p(`When your truck takes an appointment load, the receiver gives it a slot: the truck's estimated arrival plus ${hours(a.leadMinutes / 60)}, rounded up to the hour, and never later than the shipper's own appointment. The truck may unload from ${hours(a.earlyMinutes / 60)} before the slot to ${hours(a.graceMinutes / 60)} after it. Earlier than that, it waits for its window. Later, it has missed the slot and waits ${a.nextSlotHours[0]} to ${a.nextSlotHours[1]} hours for the next free one. Those hours are the truck's loss, not the dock's.${k.lateFromArrival ? ` Whether the load is late still reads only when the truck reached the receiver, against its Deliver by.` : ` They don't move the load's due time.`}`),
      timeline(
        [
          { at: etaH, label: `Arrival estimate ${clock(etaH)}` },
          { at: earliestH, label: `Door from ${clock(earliestH)}`, tone: "good" },
          { at: slotH, label: `Slot ${clock(slotH)}`, tone: "accent" },
          { at: latestH, label: `Missed after ${clock(latestH)}`, tone: "bad" },
        ],
        { from: Math.floor(etaH), to: Math.ceil(latestH) + 1, unit: clock, caption: "An appointment slot, from the estimate at booking to the end of the grace." },
      ),
      h3("Closed docks"),
      p(`A truck that reaches a first-come or daylight dock while it is shut waits at the gate until it opens. At the receiver that wait is the dock's, not yours: ${k.lateFromArrival ? "lateness counts from when the truck reached the receiver, so a night outside a shut door never makes a load late" : "it moves the due time back by the wait"}. At the shipper it is different: the load's delivery deadline stays where it was, so hours spent outside a shut shipper come out of the time you have to deliver.`),
      example({
        title: "A dry van at a first-come dock after hours",
        lines: [
          { say: `The receiver keeps hours, ${dayRun(fc.days)}`, fig: `${clock(fc.open)}–${clock(fc.close)}` },
          { say: `Your truck pulls in on ${WEEK[lastDay]} at ${clock(arriveH)}, an hour after closing`, fig: clock(arriveH) },
          { say: `Next opening: ${nextOpenDay} at ${clock(fc.open)}`, fig: hours(waitH), op: "+" },
          { say: `Unloading once the door opens`, fig: `${hours(unLo / 60)}–${hours(unHi / 60)}`, op: "+" },
        ],
        result: { say: "Late?", fig: k.lateFromArrival ? "No" : "Due time moved", op: "=" },
        note: `The truck is stuck for ${days(Math.floor(waitH / 24))} and change, but the load isn't late: it was at the receiver in time. The cost is the truck's: a weekend it could have spent on another load. That's why a load that delivers at a shut first-come dock late in the week deserves a second look before you book it.`,
      }),
      h3("Detention in LANES"),
      detentionNever
        ? p(`LANES pays no detention today. Time at a dock costs you the hours, and nothing comes back for them, so plan every wait at a gate as unpaid.`)
        : detentionOn
          ? p(`A wait at a closed dock past ${hours(cfg.detention.freeHours)} of free time pays ${cfg.detention.fdPerHour} FD an hour, up to ${hours(cfg.detention.maxHours)} a stop, from whoever posted the load. Waiting for a slot pays none, and neither does waiting for a load that isn't ready.`)
          : p(`LANES pays no detention today. Time at a dock costs you the hours, and nothing comes back for them, so plan every wait at a gate as unpaid.`),
      julia(`The cheapest hour in trucking is the one you don't spend parked outside a locked gate. Read the delivery end of a load as carefully as the pay.`, "concerned"),
      h2("What it means for your decisions"),
      list([
        `<b>Dock time is truck time.</b> A load with two slow docks and a short drive can pay worse per day than a longer one with fast docks.`,
        `<b>Watch the week's end.</b> A first-come receiver can hold a truck from ${WEEK[lastDay]} evening to ${WEEK[fc.days[0]!]} morning, as the example shows${dl.days.length < 7 ? `; a daylight one from ${WEEK[dl.days[dl.days.length - 1]!]} evening` : ""}.`,
        `<b>Appointments reward honest estimates.</b> Your slot is set from the truck's estimate when it takes the load. Lose time on the way (a breakdown, a long inspection) and you can miss it.`,
        `<b>Reefers wait at a cost.</b> The cooling unit runs at the gate, so a reefer stuck outside a receiver pays for every hour in fuel.`,
      ]),
      h2("Common mistakes"),
      list([
        `Booking a flatbed load that reaches its receiver after dark and expecting it unloaded the same evening.`,
        `Treating "on time" as "unloaded on time". In LANES it means at the receiver by the load's Deliver by; ${link("delivery-windows", "delivery windows")} has the details.`,
        `Counting detention pay into a load's value. Here it won't come.`,
      ]),
      inLanes({ screen: "Loads tab", control: "a load's sheet" }, [
        p(`The sheet names the shipper and receiver and their times, and a load's route shows where it ends. The truck card on the Truck tab shows a truck waiting at a dock and why.`),
        p(`<b>What LANES keeps:</b> appointments, first-come docks with real opening hours, daylight flatbed docks, slow and fast doors, missed slots, flatbed securing and the reefer's running unit. <b>What it simplifies:</b> every dock is one of three kinds, dock time falls in a fixed range, and no detention is paid. <b>Read next:</b> the game's own ${link("docks-and-detention")} and ${link("delivery-windows")}.`),
      ]),
      p(`Before this: ${link("trucks-and-trailers")}. After it: ${link("authority-insurance-tax")}.`),
    ],
  });
};
