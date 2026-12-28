import { PENDING } from "../../../copy-pending.js";
import { ask, flow, go, lesson, right, say, show, wrong, type Ctx } from "../../kit.js";

/**
 * 3.7: reading what the dispatcher did (W: D4, the-dispatcher-at-work). The round line under its name (roundresult.ts), the
 * call slip "Your call" (ui/YourCall.tsx, yourcall.ts: two roads, Why, the back-off after two Leaves), the log "What it did"
 * (dispatcherLimits.ts logDispatch; limitsui.ts didLines), its small print "How these work", and Julia's line under the map.
 */
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " If you only have one truck, the card opens once you've booked or bid on a load by hand." : "");

/** How two of the log's reasons begin (copy-pending.ts didNoBidNothing and didNoBidFloorAt, which go on with their figures). */
export const NO_LOAD = "No load it can haul";
export const CLOSEST = "Closest to your floor";

export const READING_YOUR_DISPATCHER = lesson({
  id: "reading-your-dispatcher",
  course: "dispatcher",
  title: "Reading your dispatcher",
  aim: "Read what your dispatcher did and why, in its round line, its call slip and its log, and know which rule to change.",
  minutes: 5,
  wiki: "the-dispatcher-at-work",
  steps: [
    say("Your dispatcher writes down everything it does. The most useful lines are the ones that say why nothing happened. They tell you which of your rules is getting in the way, and whether it's time to change it. Reading them takes a minute a day.", { mood: "wave" }),
    show("desk.fold", "This is the line under its name. After a round it bid in, and until the next round, it says how that round went: how many loads it won, or which load another carrier took, with the winning rate next to its own bid. Otherwise, it shows when the next round is and the newest line from its log.", {
      open: go.desk(),
      notHere: (x) => `This is your dispatcher's card, under your trucks on the Truck tab. It isn't showing yet.${desk(x)} Its line doesn't say much until the dispatcher is on.`,
    }),
    show(["call.why", "call.book", "call.bid", "call.home", "call.leave"], "This is Your call. Between rounds, I may bring you one decision here. You'll see what your dispatcher plans to do with a truck, next to what you could do instead, each with its numbers. If the dispatcher picked a load, press its half to see why.", {
      open: go.to("call.why"),
      notHere: "Your call shows up on the Truck tab when there's a decision worth asking you about between rounds: two choices for a truck, or a run home. There isn't one right now. When there is, the Truck tab has a dot.",
    }),
    say("Your half has its own button: Book it, Open the bid or Send home. Under both halves is Leave it to the dispatcher, and there's nothing wrong with pressing it. That's what you hired it for. Leave two load calls in a row, and I'll cut back to one a game day. It's a shortcut, not a test.", { mood: "laugh" }),
    show("desk.didFold", "This is What it did, the log, with the newest on top. It shows every bid with its rate and the floor it cleared, every booking and empty run, and why a truck got nothing at a round. Earlier opens the older entries.", {
      open: go.desk("desk.didFold"),
      notHere: (x) =>
        x.cfg.dispatcher.limits.enabled
          ? `What it did is a section on your dispatcher's card, which isn't showing yet.${desk(x)}`
          : "In this world, the dispatcher's card doesn't keep a log, so there's no What it did to show.",
    }),
    say(
      `The log says where a load dropped out. "${NO_LOAD}": there's none within your empty miles. "${PENDING.didNoBidRegion}": that's your region rule. "${CLOSEST}": there are loads, but even the best one falls short. "${PENDING.didNoBidSkipped}": the desk has too many trucks.`,
      { picture: flow(["Reach?", "Region?", "Floor?", "Bid"], ["yes", "yes", "yes"], "A load's way through the dispatcher") },
    ),
    show("desk.how", "This is How these work, the small print. It gives you each rule in full, with the numbers your world uses. Read it once with something hot to drink, and the card won't surprise you again.", {
      open: go.desk("desk.how"),
      notHere: (x) => `How these work is a section on your dispatcher's card, which isn't showing yet.${desk(x)}`,
    }),
    show(["said.more", "now.chip"], "The line under the map is mine. It tells you what's been happening, including news from your dispatcher. When there's more to it, More tells you why. When I'm quiet, you'll see What now? there instead. Press it to ask me for the one best thing to do.", {
      open: go.to("now.chip"),
      notHere: "My line under the map comes and goes with the news, and What now? takes its place when I'm quiet. Neither one is up right now. They come back on the map's screen, once your company is running.",
    }),
    ask("Round after round, the log says the same thing about one truck: it names the load that came closest to your floor. What is it telling you?", [
      right("There are loads, but none of them pays my floor.", "Exactly. The market is under your floor today. Lower it a step, book a load by hand, or wait for the floor to ease on its own."),
      wrong("The dispatcher is broken.", "It's following your rule to the letter. The log names the closest load so you can see how far the market is under your floor."),
      wrong("I should raise the empty miles.", "There are already loads in reach. They don't pay enough. A longer empty drive would only raise a load's break-even."),
    ]),
  ],
});
