import { ask, did, doIt, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/**
 * 3.9: out-bidding your own dispatcher (W: S1, out-dispatch-your-dispatcher). The owner's rule: a careful hand always beats
 * the best hired dispatcher; the dispatcher buys time. Its sight is the team's profile at the team's skill (labor.ts
 * dispatchProfile: foresightDays and lookaheadLoads, lerped at labor.owner.humanSkill for the owner as first dispatcher); with
 * dispatcher.limits on it prices on the load card's break-even with no noise. A bid by hand holds the dispatcher off that truck
 * while it stands (copy-call.ts yBidHold) and can be withdrawn for free before the round (actions.ts cancel_bid).
 */
const lerp = (r: readonly [number, number], s: number): number => r[0] + (r[1] - r[0]) * s;
const sight = (x: Ctx): { days: number; loads: number } => {
  const D = x.cfg.labor.dispatcher;
  const s = x.cfg.labor.owner.humanSkill;
  return { days: Math.round(lerp(D.foresightDays, s)), loads: Math.max(1, Math.round(lerp(D.lookaheadLoads, s))) };
};

/** dispatcher.limits.cashFloor: a truck its owner drives, its pay kept by the company, moves to a floor on the load's cash cost once it has sat (standingOrders.ts dispatcherFloorBasis). */
const cashOn = (x: Ctx): boolean => x.cfg.dispatcher.limits.enabled && x.cfg.dispatcher.limits.cashFloor?.enabled === true && x.cfg.labor.owner.drawStays;

export const BEAT_IT = lesson({
  id: "beat-it",
  course: "dispatcher",
  title: "Beat your dispatcher",
  aim: "Know where your own hand beats the dispatcher, and win a load by hand that it would have priced worse or passed over.",
  minutes: 4,
  wiki: "out-dispatch-your-dispatcher",
  steps: [
    say("Here's the plain truth, and the game is built on it: a careful player dispatching by hand beats the best dispatcher money can hire. It's there to save your time, not to out-think you. It works the rounds you sleep through and never forgets a floor. Everywhere judgement matters, you're better.", { mood: "wave" }),
    say(
      (x) => {
        const s = sight(x);
        const sums = x.cfg.dispatcher.limits.enabled
          ? cashOn(x)
            ? `Its sums are exact: the card's break-even, or the cash cost once a truck you drive has sat ${x.cfg.bookNow.desperation.idleHours} hours.`
            : "Its sums are exact: it prices on the load card's own break-even."
          : "It prices on its own read of each load's costs, small mistakes and all.";
        return `${sums} Its eye is short. At the start it reads the season about ${s.days} days ahead, and weighs where a load ends ${s.loads === 1 ? "one load" : `${s.loads} loads`} on. A city card's year picture shows every month; you can plan three loads as a route.`;
      },
    ),
    // dispatcher.backhaul: with the cheap way out ticked, a free truck may take a load under its floor toward a market where it
    // waits less (engine standingOrders.ts backhaulOn, backhaulFloorOf); otherwise a load under the floor is passed over.
    say((x) =>
      x.cfg.dispatcher.backhaul?.enabled === true
        ? `And it works one truck at a time, inside walls: two trucks may book into the same busy city. A load a few miles outside your region it passes over, even one ending exactly where you want the truck. Under your floor it goes only by the cheap way out, if you allow it. Those you can take by hand.`
        : `And it works one truck at a time, inside walls. Two trucks may both book into the same busy city. A load ${x.cfg.dispatcher.limits.enabled ? "a few miles outside your region, or a little under your floor," : "a little under your floor"} it passes over even when it leaves the truck exactly where you want it. You can take any of those by hand.`, {
      mood: "point",
      picture: worked(
        [
          { label: "Rounds while you sleep", value: "Dispatcher" },
          { label: "A load in your limits at the floor", value: "Dispatcher" },
          { label: "Where the fleet is next week", value: "You", tone: "accent" },
          { label: "A load a little past a limit", value: "You", tone: "accent" },
        ],
        undefined,
        "A rough division of labour",
      ),
    }),
    show("rail.mark", "On a load's sheet, the marks on the bid rail are the rates worth knowing: break-even, where loads like it clear, and Book now. Your dispatcher bids off a mark by the rule you gave it. You can read this load, this truck and next week, and pick your own.", {
      open: go.to("rail.mark"),
      notHere: "The marks sit on a load's bid rail, on its sheet. No load a free truck of yours can bid on is open now: your trucks are busy, none is in reach of a free one, or the company is still being set up. A round from now the board may have them.",
    }),
    doIt("Pick a load you'd price better than your dispatcher would, or one it would pass over, and bid by hand. Nothing is spent now; if it wins, the truck hauls it at your rate. Until the round you can take it back for free.", {
      open: go.to("sheet.bid"),
      target: ["sheet.bid", "table.bid"],
      done: did.bid(),
      doneSay: "Your bid is in, and while it stands the dispatcher leaves that truck alone. You two never bid against each other; only one of you reads the calendar.",
      showMe: {
        say: "This is Bid. It places your rate for the next round, after one more look at the figures. If it wins, the truck hauls the load at that rate; until the round you can take it back for free.",
        target: ["sheet.bid", "table.bid"],
        notHere: "Bid sits at the foot of a load's sheet. No sheet a free truck can bid from is open now; the board opens one when a truck is free.",
      },
    }),
    say("After the round, the result card says whether you won, or who took it and at what. Set that beside the line under your dispatcher's name for the same round. Over a week you'll see which loads your hand wins better, and where the dispatcher is fine alone.", { mood: "idle" }),
    say("So: set limits that match your plan, let it run the routine, read the round line and the log, answer the call slip, and take a truck by hand for the big moves. I'd rather you spent ten minutes a day on the three decisions that matter than an hour on all of them.", { mood: "laugh" }),
    ask("Which of these is most worth keeping for your own hand?", [
      right("Moving a truck toward a city before its busy month.", "Yes. The dispatcher sees a few weeks ahead at best; the city card's year picture shows you every month. Loads that each end a little nearer get the truck there with freight."),
      wrong("Bidding at every night round.", "That's routine, and the dispatcher never sleeps. Keep your hand for the decisions that shape the week."),
      wrong("Widening every limit so it finds more.", "It finds more of what you didn't want. Set limits that match your plan, and take the exceptions by hand."),
    ]),
  ],
});
