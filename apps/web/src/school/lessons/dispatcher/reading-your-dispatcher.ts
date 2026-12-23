import { ask, flow, go, lesson, right, say, show, wrong, type Ctx } from "../../kit.js";

/**
 * 3.7: reading what the dispatcher did (W: D4, the-dispatcher-at-work). The round line under its name (roundresult.ts), the
 * call slip "Your call" (ui/YourCall.tsx, yourcall.ts: two roads, Why, the back-off after two Leaves), the log "What it did"
 * (dispatcherLimits.ts logDispatch; limitsui.ts didLines), its small print "How these work", and Julia's line under the map.
 */
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " A one-truck company's card opens up after its first load by hand." : "");

export const READING_YOUR_DISPATCHER = lesson({
  id: "reading-your-dispatcher",
  course: "dispatcher",
  title: "Reading your dispatcher",
  aim: "Read what your dispatcher did and why, in its round line, its call slip and its log, and know which rule to move.",
  minutes: 5,
  wiki: "the-dispatcher-at-work",
  steps: [
    say("Your dispatcher writes down everything it does. The most useful lines are the ones that say why nothing happened: they tell you which of your rules is doing the work, and whether it's time to move it. Reading them takes a minute a day.", { mood: "wave" }),
    show("desk.fold", "The line under its name. After a round it bid in, until the next one, it says how that round went: how many it won, or which load another carrier took, at what rate against its own bid. Otherwise it gives the next round's hour and its newest log line.", {
      open: go.desk(),
      notHere: (x) => `This is your dispatcher's card, under your trucks on the Truck tab. It isn't drawn yet.${desk(x)} Its line says nothing much until the dispatcher is on.`,
    }),
    show(["call.why", "call.book", "call.bid", "call.home", "call.leave"], "Your call. Between one round and the next I may put one decision to you here: what your dispatcher will do for a truck, beside what you could do, each with its figure. Where it picked a load, a press on its half shows why.", {
      open: go.to("call.why"),
      notHere: "Your call turns up on the Truck tab when a round window holds one decision worth putting to you: two roads for a truck, or a run home. None is waiting now. While one stands, the Truck tab carries a dot.",
    }),
    say("Your half has its button: Book it, Open the bid or Send home. Under both sits Leave it to the dispatcher, which is perfectly respectable; that's what you hired it for. Leave two in a row and those calls back off to one a game day. It's a shortcut, not a test.", { mood: "laugh" }),
    show("desk.didFold", "What it did: the log, newest first. Every bid with its rate and the floor it cleared, every booking and empty run, and why a truck got nothing at a round. Earlier opens the entries before these.", {
      open: go.desk("desk.didFold"),
      notHere: (x) =>
        x.cfg.dispatcher.limits.enabled
          ? `What it did is a fold on your dispatcher's card, which isn't drawn yet.${desk(x)}`
          : "In this world the dispatcher's card keeps no log, so there's no What it did to show.",
    }),
    say(
      "Where a load drops out is the reason the log gives. Nothing in reach: the empty miles are short for this town. Outside your home region: the region at work. Closest to your floor: loads are there but pay less than you ask. Your dispatch team didn't get to it: more trucks than the desk covers.",
      { picture: flow(["Reach?", "Region?", "Floor?", "Bid"], ["yes", "yes", "yes"], "A load's way through the dispatcher") },
    ),
    show("desk.how", "How these work: the small print. Each rule in full, with the figures your world uses. Read it once with something hot to drink, and the card holds no more surprises.", {
      open: go.desk("desk.how"),
      notHere: (x) => `How these work is a fold on your dispatcher's card, which isn't drawn yet.${desk(x)}`,
    }),
    show(["said.more", "now.chip"], "Under the map I keep a line on what has happened, your dispatcher's news included. When there's more to it, More opens the why. When I'm quiet, What now? asks me for the one best thing to do.", {
      open: go.to("now.chip"),
      notHere: "My line under the map comes and goes with the news, with What now? in its place when I'm quiet. Neither is up this moment; the map's screen, once your company is running, brings them back.",
    }),
    ask("For one truck, round after round, the log says the load in reach closest to your floor. What is it telling you?", [
      right("Loads are there, but none pays my floor.", "Exactly. The market sits under your floor today. Lower it a step, book one by hand, or wait for the floor to ease on its own."),
      wrong("The dispatcher is broken.", "It's keeping your rule to the letter. The log names the closest load so you can see how far under the floor the market is."),
      wrong("Raise the empty miles.", "Loads are in reach already; it's the pay that falls short. More empty miles would only raise their break-even."),
    ]),
  ],
});
