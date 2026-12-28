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
  aim: "Know the three kinds of dock, when each one works, and why a truck can sit for hours a few miles from its delivery.",
  minutes: 4,
  wiki: "docks-and-detention",
  steps: [
    say("Every load starts and ends at a dock, a door in a warehouse wall where a trailer backs up. There are three kinds, and the cargo decides which one you get. Once you know them, you'll know why a truck sometimes sits for hours a stone's throw from its delivery.", { mood: "wave" }),
    say("Appointment docks handle refrigerated loads, plus dry-van groceries, drinks and parcels. They load at any hour, but you need a time slot to unload. First-come docks handle all other dry-van freight during business hours. Daylight docks handle flatbed loads, out in the open with cranes and forklifts.", {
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
        return `If the receiver works by appointment, your truck gets a slot when it sets out. It can unload from ${fig.n(a.earlyMinutes / 60)} hours before the slot to ${fig.n(a.graceMinutes / 60)} after. If you miss that, you wait ${fig.n(a.nextSlotHours[0])} to ${fig.n(a.nextSlotHours[1])} hours for the next one. And if you miss a slot, I'm sorry to say, that one's on you.`;
      },
    ),
    say("First-come and daylight docks have one catch: their hours. If a dry van gets to a business-hours dock on Friday evening, it waits until the dock opens on Monday. That's a whole weekend parked at a gate. The busiest distribution centers never close, so where a load starts and ends matters as much as how far it goes.", { mood: "laugh" }),
    show("sheet.more", "You'll find the cargo here, under More about this load. The cargo tells you which dock you'll get. Groceries, drinks, parcels and anything cold go by appointment. Other dry-van freight is first come, first served. Flatbed freight works in daylight.", {
      open: go.loadSheet("sheet.more"),
      notHere: "This would be the cargo line on a load's sheet. None of your trucks can take a load right now, so there's no sheet to open. Come back to this step when a truck is free.",
      mood: "point",
    }),
    show("sheet.route", "The route shows the pickup and delivery times, with the days they fall on. If the receiver is closed at your deadline, the route says so and tells you when it opens. If you get there by the deadline and wait at the gate, you're still on time.", {
      open: go.to("sheet.route"),
      notHere: "This would be the route on a load's sheet, with its days and the docks' hours. None of your trucks can take a load right now. Come back when a truck is free.",
    }),
    say(
      (x) => {
        const [l0, l1] = x.cfg.dwell.loadMinutes;
        const pay = detentionPays(x)
          ? ` If you wait at a closed dock for more than ${fig.n(x.cfg.detention.freeHours)} hours, you earn ${fig.fd(x.cfg.detention.fdPerHour)} FD for each hour after that.`
          : " In real life, carriers charge for a long wait at a dock. It's called detention. LANES doesn't pay any today, so if you lose hours at a dock, you don't get anything back for them.";
        return `Once the dock takes your truck, it takes ${fig.n(l0 / 60)} to ${fig.n(l1 / 60)} hours to load. A flatbed takes longer because of its straps and tarps.${pay}`;
      },
    ),
    ask("A dry-van load would get to a small town's business-hours dock late on a Friday. What happens?", [
      right("The truck waits at the gate until the dock opens on Monday.", "Right. If it got there by the deadline, it's on time. But you've lost the weekend, and the next load it could have hauled. Check the arrival day before you book."),
      wrong("The game pays the truck for waiting all weekend.", (x) => (detentionPays(x) ? "It only pays for the hours after the free time, and only at a closed dock. You still lose most of the weekend." : "Not a penny. LANES doesn't pay detention, so a weekend at the gate is lost time, plain and simple.")),
      wrong("Docks never close, so it unloads right away.", "The busiest distribution centers never close, but a small town's business-hours dock does. That's how you end up parked at the gate."),
    ]),
  ],
});
