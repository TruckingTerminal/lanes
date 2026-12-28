import { ask, did, doIt, go, lesson, place, right, say, show, wrong } from "../../kit.js";

/**
 * 4.6: the plan of each truck's next three days (ui/panels/Plan.tsx, dayplan.ts, copy-cockpit.ts PLAN), at the top of the
 * Truck tab; one truck: a strip in its card. The do: the player opens the Truck tab themselves (did.opened(place.plan())).
 */
export const THE_NEXT_THREE_DAYS = lesson({
  id: "the-next-three-days",
  course: "road",
  title: "The next three days",
  aim: "See each truck's next three days on the plan, and fill the open time before it costs you.",
  minutes: 4,
  wiki: "a-trip",
  steps: [
    say("A truck's week is a chain of trips, and the time between them decides how much you make. Every hour between a delivery and the next pickup costs you money and pays nothing. The plan shows those hours before they happen, while you can still do something about them.", { mood: "wave" }),
    doIt("Open the plan yourself: press the Truck tab. If you have two or more trucks, the plan is above them, with one row per truck. If you have one, it's a strip on the truck's card. If the Truck tab is already open, switch to another tab and back.", {
      target: "nav.fleet",
      done: did.opened(place.plan()),
      doneSay: "There it is: the next three days, with now at the left edge.",
      showMe: {
        say: "This is the Truck tab. It opens your trucks and the plan for their next three days.",
        target: "nav.fleet",
        notHere: "The Truck tab is with the other tabs on the screen's main bar. It isn't on screen yet. It will be once your company is set up.",
      },
      mood: "point",
    }),
    show("plan.truck", "Each row starts with its truck. Press the name, and the truck's card opens below while the map moves to it.", {
      open: go.to("plan.truck"),
      notHere: "If you have two or more trucks, each row of the plan starts with its truck's name. With only one, the plan is a strip on its card, so there's no name to press. Once you run a second truck, take this step again.",
    }),
    show("plan.block", "A block is a job: the load the truck is on now, the load booked next, an empty run or a wait. Press one to see what it is and when it ends. Inside a block, stripes are rest, dots are a wait at a dock, and slanted lines are empty miles.", {
      open: go.to("plan.block"),
      notHere: "Each job in a truck's next three days shows as a block. None of your trucks has one right now: they're free, or your company is still being set up. Book a load and the plan fills in.",
    }),
    show("plan.gapFill", "After the last block comes the gap, marked Open while a load can fill it. Press it, and the board opens for that truck, set to where and when it'll be free. A truck isn't earning during an open stretch.", {
      open: go.to("plan.gapFill"),
      notHere: "An open gap is time when a truck has no load yet and could take one. None of your trucks has one right now. The next step shows the other kind.",
    }),
    show("plan.gap", "Some gaps can't be filled yet because of the driver's hours, days off, or a load that's still on its way. Press one and it says why. When the reason passes, the gap turns Open.", {
      open: go.to("plan.gap"),
      notHere: "If a gap can't be filled yet, press it and it says why: the driver's hours, days off, or a load that's still on its way. None of your trucks has one right now.",
    }),
    ask("A truck delivers tomorrow at noon, and nothing is booked after that. When is the best time to find its next load?", [
      right("Now, while it's still rolling.", "Right. Book ahead, and the truck heads for the pickup the minute it's empty. The gap on the plan closes before it costs you a thing."),
      wrong("Tomorrow at noon, once it's empty.", "That works, but the truck sits while you look, and the good loads nearby may be gone. The plan shows you the gap a day early for a reason."),
      wrong("After it sits for a day, in case rates go up.", "A day of sitting is a day of costs and no pay, and rates seldom rise enough to cover it. If you're away, your dispatcher plans the next load once a truck is nearly free."),
    ]),
    say("That's the plan: three days at a glance, with the gaps in plain sight. Fill them early, and your trucks spend their days earning instead of waiting.", { mood: "laugh" }),
  ],
});
