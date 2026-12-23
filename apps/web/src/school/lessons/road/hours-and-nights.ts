import { ask, fig, go, lesson, right, say, show, timeline, worked, wrong } from "../../kit.js";

/** A multiplier as the card writes it: ×0.35, ×3. */
const times = (v: number): string => `×${Math.round(v * 100) / 100}`;

/**
 * 4.1: a driver's day and night. The hours as the engine counts them (cfg.hos: trips.ts drivingMinutesLeft, dutyResetAt),
 * where a truck sleeps (cfg.theft.parking, cfg.businesses.parking) and the dispatcher's night switch (Dispatcher.tsx).
 */
export const HOURS_AND_NIGHTS = lesson({
  id: "hours-and-nights",
  course: "road",
  title: "Hours and nights",
  aim: "Know how long a driver may drive, when the hours come back, and where a truck spends the night.",
  minutes: 4,
  wiki: "hours-and-nights",
  steps: [
    say(
      (x) => {
        const k = x.cfg.hos;
        return `A truck never gets tired, but its driver does, so the law caps the driving. Here a driver gets up to ${k.drivingHoursPerDay} hours behind the wheel a shift, with a ${k.breakMinutes}-minute break once ${k.breakAfterHours} are done. The hours come back ${k.restHours} hours after the truck last moved. Every ETA you see runs on that clock.`;
      },
      {
        mood: "wave",
        picture: timeline(
          [
            { at: 0, label: "Rolls" },
            { at: (x) => x.cfg.hos.breakAfterHours, label: "Break" },
            { at: (x) => x.cfg.hos.drivingHoursPerDay, label: "Stops" },
            { at: (x) => x.cfg.hos.drivingHoursPerDay + x.cfg.hos.restHours, label: "Hours back" },
          ],
          "A driver's shift, in hours from rolling",
        ),
      },
    ),
    say((x) => {
      const k = x.cfg.hos;
      return `There's a weekly limit too: ${k.cycleHours} hours of driving in all. Then the driver stops until ${k.restartHours} hours pass without driving, the restart, and the week starts fresh. Full shifts every day use the week up in about ${Math.floor(k.cycleHours / k.drivingHoursPerDay)} days, so a long trip has the restart built in.`;
    }),
    show(["truck.row", "truck.termsFold"], (x) => `This is a truck's card. While it works, its Hours left bar says how much driving is left today, out of ${x.cfg.hos.drivingHoursPerDay}, or when the driver rolls again. A loaded truck's card also names tonight's stop, as planned now.`, {
      open: go.truck(),
      notHere: "This would be a truck's card, with its Hours left bar while it works. You have no truck yet: once your company has one, take this step again.",
      mood: "point",
    }),
    say(
      (x) => {
        const p = x.cfg.businesses.parking;
        return `When the hours run out, the truck stops at the last stop with room that it can reach. A truck stop charges for the space but is lit and watched. A rest area or a town is free. The shoulder is free until a patrol comes by, about ${fig.pct(p.patrolOdds)} of nights, with a ${fig.fd(p.shoulderFineFd)} FD ticket. Thieves like it best.`;
      },
      {
        picture: worked(
          [
            { label: "Truck stop", value: (x) => times(x.cfg.theft.parking.truckStop / x.cfg.theft.parking.restArea), tone: "good" },
            { label: "Rest area or town", value: () => times(1), tone: "plain" },
            { label: "Shoulder", value: (x) => times(x.cfg.theft.parking.shoulder / x.cfg.theft.parking.restArea), tone: "bad" },
          ],
          undefined,
          "A loaded truck's odds of theft overnight, against a rest area's",
        ),
      },
    ),
    show(
      "desk.nightStop",
      (x) =>
        `Stop in a town at night. On, a truck that can't reach a stop sleeps in a town instead${x.cfg.businesses.parking.stopInTownMidLeg && x.cfg.businesses.parking.stopInTownMaxMi ? `, turning off up to ${x.cfg.businesses.parking.stopInTownMaxMi} miles if it must` : ""}. Off, it's the shoulder. It counts for every truck you have, whether or not the dispatcher bids for you.`,
      {
        open: go.to("desk.nightStop"),
        notHere: (x) =>
          `This would be Stop in a town at night, on your dispatcher's card. The card opens once you've placed your first bid by hand; until then it waits for you.${x.cfg.businesses.parking.townByDefault ? " The switch starts on, so you're covered meanwhile." : ""}`,
      },
    ),
    ask(
      (x) => `A truck has 2 hours of driving left today. A load would need ${x.cfg.hos.drivingHoursPerDay - 2} hours of driving. When can it deliver?`,
      [
        right("After tonight's rest: 2 hours now, the rest tomorrow.", (x) => `Right. It drives its 2 hours, rests ${x.cfg.hos.restHours}, then drives on. Count the hours, not the miles.`),
        wrong("Today: the load is short enough.", "Short on the map, long on the clock. Hours left is the driving left today, and this load needs more."),
        wrong("Never: it can't take the load.", "It can; it takes longer. The load's window is built for drivers who rest, so a night's sleep is allowed for."),
      ],
    ),
    say("That's the clock behind every trip. Keep the town switch on, mind the week, and let your drivers sleep somewhere with a diner. They'll thank you, and so will your insurer.", { mood: "laugh" }),
  ],
});
