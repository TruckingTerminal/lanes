import { ask, did, doIt, go, lesson, place, right, say, show, wrong } from "../../kit.js";

/**
 * 4.6: the plan of each truck's next three days (ui/panels/Plan.tsx, dayplan.ts, copy-cockpit.ts PLAN), at the top of the
 * Truck tab; one truck: a strip in its card. The do: the player opens the Truck tab themselves (did.opened(place.plan())).
 */
export const THE_NEXT_THREE_DAYS = lesson({
  id: "the-next-three-days",
  course: "road",
  title: "The next three days",
  aim: "Read each truck's next three days on the plan, and fill the open time before it costs you.",
  minutes: 4,
  wiki: "a-trip",
  steps: [
    say("A truck's week is a chain of trips, and the money is made in the joins. Every hour between a delivery and the next pickup is an hour of costs and no pay. The plan shows those hours before they happen, while you can still do something about them.", { mood: "wave" }),
    doIt("Open the plan yourself: press the Truck tab. With two trucks or more the plan stands above them, a row a truck; with one, it's a strip in the truck's card. If the Truck tab is open already, step to another tab and back.", {
      target: "nav.fleet",
      done: did.opened(place.plan()),
      doneSay: "There it is: the next three days, with now at the left edge.",
      showMe: {
        say: "This is the Truck tab. It opens your trucks and the plan of their next three days.",
        target: "nav.fleet",
        notHere: "The Truck tab sits with the others on the screen's main bar. It isn't on screen yet; it is once your company is set up.",
      },
      mood: "point",
    }),
    show("plan.truck", "Each row starts with its truck. Press the name and the truck's card opens below, the map moving to it.", {
      open: go.to("plan.truck"),
      notHere: "With two trucks or more, each row of the plan starts with its truck's name. With one, the plan is a strip in its card, and there's no row to name. Once you run a second truck, take this step again.",
    }),
    show("plan.block", "A block is a job: the load under way, the load booked next, an empty run, a wait. Press one to hear what it is and when it ends. Inside, stripes are rest, dots a wait at a dock, slants empty miles.", {
      open: go.to("plan.block"),
      notHere: "A block stands for each job in a truck's next three days. None of your trucks has one now: they're free, or the company is still being set up. Book a load and the plan fills in.",
    }),
    show("plan.gapFill", "After the last block comes the gap, marked Open while a load can fill it. Press it and the board opens for that truck, from where and when it comes free. An open stretch is a stretch with no pay.", {
      open: go.to("plan.gapFill"),
      notHere: "An open gap shows where a truck's time has no load yet and a load could fill it. None of your trucks has one a load can fill right now. The next step shows the other kind.",
    }),
    show("plan.gap", "Some gaps can't be filled yet: the driver's hours, days off, or a load still to arrive. Press one and it says why. When the reason passes, it turns Open.", {
      open: go.to("plan.gap"),
      notHere: "A gap that can't be filled yet says why when pressed: the hours, days off, or a load still on its way. None of your trucks has one now.",
    }),
    ask("A truck delivers tomorrow at noon and nothing is booked after. When is the best time to find its next load?", [
      right("Now, while it's still rolling.", "Right. Book ahead and the truck heads for the pickup the minute it's empty. The gap on the plan closes before it costs a thing."),
      wrong("Tomorrow at noon, once it's empty.", "That works, but the truck sits while you look, and the good loads near it may be gone. The plan shows the gap a day early for a reason."),
      wrong("After it has sat a day, in case rates rise.", "A day sitting is a day of costs and no pay. Rates seldom rise enough to cover it. If you're away, your dispatcher plans the next load once a truck is nearly free."),
    ]),
    say("That's the plan: three days at a glance, the gaps in plain sight. Fill them early and your trucks spend their days earning, not waiting.", { mood: "laugh" }),
  ],
});
