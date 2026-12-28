import { ask, fig, go, lesson, right, say, show, timeline, worked, wrong, type Ctx } from "../../kit.js";

/** A multiplier as the card writes it: ×0.35, ×3. */
const times = (v: number): string => `×${Math.round(v * 100) / 100}`;

/** A one-truck company's desk waits for its first load by hand (standingOrders.ts ordersWaitForHand). */
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " If you only have one truck, the card opens once you've booked or bid on a load by hand." : "");

/**
 * 4.1: a driver's day and night. The hours as the engine counts them (cfg.hos: trips.ts drivingMinutesLeft, dutyResetAt),
 * where a truck sleeps (cfg.theft.parking, cfg.businesses.parking) and the dispatcher's night switch (Dispatcher.tsx).
 */
export const HOURS_AND_NIGHTS = lesson({
  id: "hours-and-nights",
  course: "road",
  title: "Hours and nights",
  aim: "Know how long a driver can drive, when their hours come back, and where a truck spends the night.",
  minutes: 4,
  wiki: "hours-and-nights",
  steps: [
    say(
      (x) => {
        const k = x.cfg.hos;
        return `A truck never gets tired, but its driver does, so the law limits the driving. Here a driver gets up to ${k.drivingHoursPerDay} hours behind the wheel per shift, with a ${k.breakMinutes}-minute break after ${k.breakAfterHours} of them. The hours come back ${k.restHours} hours after the truck last moved. Every ETA you see takes that into account.`;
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
          "A driver's shift, in hours from the start",
        ),
      },
    ),
    say((x) => {
      const k = x.cfg.hos;
      return `There's a weekly limit too: ${k.cycleHours} hours of driving in all. After that, the driver has to go ${k.restartHours} hours without driving. That's called a restart, and then the week starts fresh. Full shifts every day use up the week in about ${Math.floor(k.cycleHours / k.drivingHoursPerDay)} days, so a long trip has the restart built in.`;
    }),
    show(["truck.row", "truck.termsFold"], (x) => `This is a truck's card. While the truck is working, its Hours left bar shows how much driving is left today, out of ${x.cfg.hos.drivingHoursPerDay}, or when the driver rolls again. If the truck is loaded, the card also says where it plans to stop tonight.`, {
      open: go.truck(),
      notHere: "This would be a truck's card, with its Hours left bar while it's working. You don't have a truck yet. Once your company has one, take this step again.",
      mood: "point",
    }),
    say(
      (x) => {
        const p = x.cfg.businesses.parking;
        return `When the hours run out, the truck parks at the last stop with room it can reach. A truck stop charges a fee, but it's lit and watched. A rest area or a town is free. The shoulder is free until a patrol comes by, on about ${fig.pct(p.patrolOdds)} of nights, with a ${fig.fd(p.shoulderFineFd)} FD ticket. Thieves like it best.`;
      },
      {
        picture: worked(
          [
            { label: "Truck stop", value: (x) => times(x.cfg.theft.parking.truckStop / x.cfg.theft.parking.restArea), tone: "good" },
            { label: "Rest area or town", value: () => times(1), tone: "plain" },
            { label: "Shoulder", value: (x) => times(x.cfg.theft.parking.shoulder / x.cfg.theft.parking.restArea), tone: "bad" },
          ],
          undefined,
          "A loaded truck's odds of theft overnight, compared to a rest area",
        ),
      },
    ),
    show(
      "desk.nightStop",
      (x) =>
        `This is Stop in a town at night. When it's on, a truck that can't reach a stop sleeps in a town instead${x.cfg.businesses.parking.stopInTownMidLeg && x.cfg.businesses.parking.stopInTownMaxMi ? `, going up to ${x.cfg.businesses.parking.stopInTownMaxMi} miles off its route if it has to` : ""}. When it's off, the truck sleeps on the shoulder. It applies to every truck you have, whether or not the dispatcher bids for you.`,
      {
        open: go.to("desk.nightStop"),
        notHere: (x) =>
          `This would be Stop in a town at night, on your dispatcher's card, which isn't showing yet.${desk(x)}${x.cfg.businesses.parking.townByDefault ? " The switch starts on, so you're covered until then." : ""}`,
      },
    ),
    ask(
      (x) => `A truck has 2 hours of driving left today. A load would need ${x.cfg.hos.drivingHoursPerDay - 2} hours of driving. When can it deliver?`,
      [
        right("Tomorrow. It drives 2 hours now and the rest after a night's sleep.", (x) => `Right. It drives its 2 hours, rests for ${x.cfg.hos.restHours}, then drives on. Count the hours, not the miles.`),
        wrong("Today. The load is short enough.", "It's short on the map but long on the clock. Hours left is the driving left today, and this load needs more than that."),
        wrong("Never. It can't take the load.", "It can. It takes longer, that's all. The load's window is built for drivers who rest, so there's time for a night's sleep."),
      ],
    ),
    say("That's the clock behind every trip. Keep the town switch on, keep an eye on the weekly hours, and let your drivers sleep somewhere with a diner. They'll thank you, and so will your insurer.", { mood: "laugh" }),
  ],
});
