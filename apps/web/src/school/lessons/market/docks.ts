import { ask, fig, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/**
 * 2.8: docks. The three kinds (engine docks.ts, config docks), loading and unloading (config dwell), and detention, which
 * the game doesn't pay while detention.fromOpening holds (docks.ts detentionMinutes). Figures from the config (x.cfg).
 */

/** Detention paid for a wait at a shut dock: on, and not held to the minutes after the dock's opening. */
const detentionPays = (x: Ctx): boolean => x.cfg.detention.enabled && x.cfg.detention.fromOpening !== true;
/** A dock's hours as the game writes them. */
const hours = (h: { open: number; close: number; days: readonly number[] }): string => `${fig.hour(h.open)}–${fig.hour(h.close)}, ${h.days.length} days`;

export const DOCKS = lesson({
  id: "docks",
  course: "market",
  title: "Docks",
  aim: "Know the three kinds of dock, when each works, and why a truck can sit for hours a few miles from its delivery.",
  minutes: 4,
  wiki: "docks-and-detention",
  steps: [
    say("Every load starts and ends at a dock: a door in a warehouse wall where a trailer backs up. Each dock is one of three kinds, set by the cargo. Know the three and you'll know why a truck sometimes stands still for hours, a stone's throw from its delivery.", { mood: "wave" }),
    say("Appointment docks take every reefer load, and dry-van groceries, drinks and parcels. They load at any hour and unload by slot. First-come docks take the rest of the dry vans, in business hours. Daylight docks take every flatbed load, by crane and forklift in the open.", {
      picture: worked(
        [
          { label: "Appointment", value: "any hour, by slot", tone: "good" },
          { label: "First come", value: (x) => hours(x.cfg.docks.hours.fcfs), tone: "plain" },
          { label: "Daylight", value: (x) => hours(x.cfg.docks.hours.daylight), tone: "plain" },
        ],
        undefined,
        "The three kinds of dock",
      ),
    }),
    say(
      (x) => {
        const a = x.cfg.docks.appointment;
        return `An appointment receiver gives the truck a slot when it sets out. It may unload from ${fig.n(a.earlyMinutes / 60)} hours before the slot to ${fig.n(a.graceMinutes / 60)} after. Miss that, and it waits ${fig.n(a.nextSlotHours[0])} to ${fig.n(a.nextSlotHours[1])} hours for the next slot. A missed slot is the carrier's own doing, sadly.`;
      },
    ),
    say("First-come and daylight docks have one catch: the hours. A dry van reaching a business-hours dock on Friday evening waits for Monday's opening. That's a weekend parked at a gate. The busiest distribution places never close, so where a load starts and ends matters as much as how far it goes.", { mood: "laugh" }),
    show("sheet.more", "A load's sheet names its cargo here, under More about this load. The cargo tells you the dock: groceries, drinks, parcels and anything cold go by appointment; other dry-van freight is first come; flatbed works daylight.", {
      open: go.loadSheet("sheet.more"),
      notHere: "This would be the cargo line on a load's sheet. No truck of yours can take a load right now, so there's no sheet to open. Take this step again when a truck is free.",
      mood: "point",
    }),
    show("sheet.route", "And the route gives the pickup and delivery times with the days they fall on. When the receiver is shut at the deadline, it says so and when it opens. Arrive by the deadline and wait at the gate: that still counts as on time.", {
      open: go.to("sheet.route"),
      notHere: "This would be the route on a load's sheet, with its days and the docks' hours. No truck of yours can take a load right now. Come back when a truck is free.",
    }),
    say(
      (x) => {
        const [l0, l1] = x.cfg.dwell.loadMinutes;
        const pay = detentionPays(x)
          ? ` A wait at a shut dock past ${fig.n(x.cfg.detention.freeHours)} free hours earns ${fig.fd(x.cfg.detention.fdPerHour)} FD an hour.`
          : " Real carriers bill detention for a long wait at a dock. LANES pays none today, so a dock's hours are yours to lose, and nothing comes back for them.";
        return `Once the dock takes the truck, loading takes ${fig.n(l0 / 60)} to ${fig.n(l1 / 60)} hours, a flatbed longer for its straps and tarps.${pay}`;
      },
    ),
    ask("A dry-van load would reach a small town's business-hours dock late on a Friday. What happens?", [
      right("The truck waits at the gate until Monday's opening.", "Right. If it arrived by the deadline it's on time, but the weekend is gone, and so is the next load it could have hauled. Check the arrival day before you book."),
      wrong("The game pays the truck for the weekend's wait.", (x) => (detentionPays(x) ? "Only the hours past the free time, and only at a shut dock. The weekend is still mostly yours to lose." : "Not a penny: LANES pays no detention. The weekend at the gate is lost time, plain and simple.")),
      wrong("Docks never close, so it unloads at once.", "The busiest distribution places never close, but a small town's business-hours dock does. Hence the gate."),
    ]),
  ],
});
