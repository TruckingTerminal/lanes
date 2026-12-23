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
  aim: "Follow a truck from booking to delivery: its card, today's log and its next three days, and what a day's driving really takes.",
  minutes: 4,
  wiki: "a-trip",
  steps: [
    say("Booking a load is a promise; the trip is keeping it. You don't drive: your driver does, by the rules of the road and the clock. Your job is to know what the truck is doing, what it does next, and when to step in. Which, on a good day, is not often.", {
      mood: "wave",
      picture: flow(["To pickup", "Loading", "Rolling", "Delivered"], ["arrives", "loaded", "unloads"], "One load, stage by stage"),
    }),
    show(["truck.row", "truck.termsFold"], (x) => `${trucks(x) > 1 ? "Press a truck's row to open its card." : "Your truck's card is open already; I've ringed the line with its terms and condition, and the rest sits above it."} While the truck is loaded, the card's head gives what the load pays, the ETA with an On time or Late chip, tonight's stop, and Hours left in the driver's day.`, {
      open: go.truck(),
      notHere: "This would be a truck's card on the Truck tab. There's no truck of yours on screen yet: the company is still being set up. Once it has a truck, take this step again.",
      mood: "point",
    }),
    say(
      (x) =>
        `A driver keeps legal hours: ${fig.n(x.cfg.hos.drivingHoursPerDay)} hours of driving a day, then a night's rest wherever the truck stops. So a load that's a day and a half of driving is more than a day and a half of clock. ${x.cfg.windows.enabled ? `Deliver by is the promise: arrive after it, and a claim takes ${fig.pct(x.cfg.windows.lateClaimShare)} of the pay.` : "The docks at each end add their hours too."}`,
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
    show("truck.todayFold", "Today's log: what happened to your company today, newest first. Bookings, pickups, deliveries, the nights. Been away a while? Start here, then look at the cards.", {
      open: go.to("truck.todayFold"),
      notHere: (x) =>
        x.c
          ? "Today's log opens here once something's happened today that isn't already waiting for you under Needs you. A quiet day so far. Once a truck has booked, loaded or delivered, take this step again."
          : "Today's log lives on the Truck tab, which comes with your company. Pick a home and name it, book a load, and take this step again.",
    }),
    show(["plan.truck", "plan.block", "plan.gapFill", "plan.gap"], "The next three days, with now at the left: a block for each load, with the town it ends in. Stripes are rest, dots a wait at a dock, slants empty miles. After the last block comes the gap, and an open stretch is a stretch with no pay.", {
      open: thePlan,
      notHere: "The next three days stand on the Truck tab, one row a truck, or a strip in the card with one truck. Your company has no truck on screen yet. Once a truck has a load, take this step again.",
    }),
    say("While it rolls: before loading you can still give a load back, at a claim. Once loaded, it rides to its receiver; there's no turning back with someone else's freight aboard. You can book its next load any time, so the truck rolls straight on after delivery. The money is made in the joins."),
    ask("Your truck is loaded, on time, and halfway there. What does it need from you?", [
      right("Nothing now. Line up its next load.", "Exactly. A truck on time needs nothing; the hour between this load and the next is where your attention pays."),
      wrong("Watch it every minute, in case.", "Kind, but tiring. Its chip turns to Late if anything changes, and What now? speaks up. Your time's better spent on the next load."),
      wrong("Give the load back and find a better one.", "Once it's loaded, it rides to its receiver: no giving back someone else's freight halfway. Find the next one instead."),
    ]),
  ],
});
