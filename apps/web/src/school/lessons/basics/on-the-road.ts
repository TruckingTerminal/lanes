import type { Ctx, Opener } from "../../kit.js";
import { ask, fig, flow, go, lesson, right, say, show, timeline, wrong } from "../../kit.js";

/** A driver's day by the config's hours: the end of the day's driving (its break counted in), and the next start. */
const stopH = (x: Ctx): number => x.cfg.hos.drivingHoursPerDay + x.cfg.hos.breakMinutes / 60;
const againH = (x: Ctx): number => (x.cfg.hos.restHours > 0 ? stopH(x) + x.cfg.hos.restHours : x.cfg.hos.dutyDayHours);
const trucks = (x: Ctx): number => (x.w && x.c ? (x.w.trucksByCompany.get(x.c.id) ?? []).length : 0);

/** The Truck tab, where the plan stands: one row a truck with two or more, a strip in the card with one. */
const thePlan: Opener = { ...go.tab("fleet"), id: "onTheRoad:plan" };

/** 1.7: follow a truck from booking to delivery on the Truck tab. Figures from the config (x.cfg). */
export const ON_THE_ROAD = lesson({
  id: "on-the-road",
  course: "basics",
  title: "On the road",
  aim: "Follow a truck from booking to delivery: its card, today's log and its next three days, and what a day of driving really takes.",
  minutes: 4,
  wiki: "a-trip",
  steps: [
    say("Booking a load is making a promise. The trip is keeping it. You don't drive the truck. Your driver does, and has to follow the rules of the road and the clock. Your job is to know what the truck is doing, what it does next, and when to step in. On a good day, that isn't often.", {
      mood: "wave",
      picture: flow(["To pickup", "Loading", "Rolling", "Delivered"], ["arrives", "loaded", "unloads"], "One load, stage by stage"),
    }),
    show(["truck.row", "truck.termsFold"], (x) => `${trucks(x) > 1 ? "Press a truck's row to open its card." : "Your truck's card is already open. I've circled the line with its terms and condition, and everything else is above that."} While the truck is loaded, the top of the card shows what the load pays, the ETA with an On time or Late chip, tonight's stop, and Hours left in the driver's day.`, {
      open: go.truck(),
      notHere: "This would be a truck's card on the Truck tab. You don't have a truck on screen yet, because your company is still being set up. Once it has one, take this step again.",
      mood: "point",
    }),
    say(
      (x) =>
        `Drivers have legal limits. It's ${fig.n(x.cfg.hos.drivingHoursPerDay)} hours of driving a day, then a night's rest wherever the truck stops. So a load with a day and a half of driving takes longer than a day and a half. ${x.cfg.windows.enabled ? `Deliver by is your promise. If you get there after it, a claim takes ${fig.pct(x.cfg.windows.lateClaimShare)} of the pay.` : "The docks at each end add their time, too."}`,
      {
        picture: timeline(
          [
            { at: 0, label: "Rolls" },
            { at: stopH, label: "Night's rest" },
            { at: againH, label: "Rolls again" },
          ],
          "A driver's day, in hours from the first mile",
        ),
      },
    ),
    show("truck.todayFold", "This is Today's log. It shows what happened to your company today, with the newest on top: bookings, pickups, deliveries and nights on the road. If you've been away for a while, start here, then look at the cards.", {
      open: go.to("truck.todayFold"),
      notHere: (x) =>
        x.c
          ? "Today's log opens here once something has happened today that isn't already waiting for you under Needs you. It's been a quiet day so far. Once a truck has booked, loaded or delivered, take this step again."
          : "Today's log is on the Truck tab, which comes with your company. Pick a home, name the company and book a load, then take this step again.",
    }),
    show(["plan.truck", "plan.block", "plan.gapFill", "plan.gap"], "These are the next three days, with now on the left. Each load is a block labeled with the town it ends in. Stripes mean rest, dots mean a wait at a dock, and slants mean empty miles. After the last block comes the gap, and an empty stretch there is time with no pay.", {
      open: thePlan,
      notHere: "The next three days are on the Truck tab. Each truck gets a row, or a strip on its card if you only have one truck. Your company doesn't have a truck on screen yet. Once a truck has a load, take this step again.",
    }),
    say("Until the truck is loaded, you can still give a load back, but you'll pay a claim. Once it's loaded, it goes to its receiver. There's no turning back with someone else's freight on board. You can book the next load any time, so the truck rolls right on after delivery. Closing those gaps is how you make money."),
    ask("Your truck is loaded, on time, and halfway there. What does it need from you?", [
      right("Nothing right now. Line up its next load.", "Exactly. A truck that's on time doesn't need anything. Your attention pays off in the gap between this load and the next one."),
      wrong("Watch it every minute, in case something goes wrong.", "That's kind, but tiring. Its chip turns to Late if anything changes, and What now? speaks up. Your time is better spent on the next load."),
      wrong("Give the load back and find a better one.", "Once it's loaded, it goes to its receiver. You can't give back someone else's freight halfway there. Find the next one instead."),
    ]),
  ],
});
