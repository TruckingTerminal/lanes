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
  aim: "Know where you can beat the dispatcher, and win a load by hand that it would have priced worse or passed up.",
  minutes: 4,
  wiki: "out-dispatch-your-dispatcher",
  steps: [
    say("Here's the plain truth, and the game is built on it: a careful player working by hand beats the best dispatcher money can hire. It's there to save you time, not to outthink you. It works the rounds you sleep through, and it never forgets a floor. Whenever something takes judgment, you're better.", { mood: "wave" }),
    say(
      (x) => {
        const s = sight(x);
        const sums = x.cfg.dispatcher.limits.enabled
          ? cashOn(x)
            ? `Its math is exact: the card's break-even, or the cash cost once a truck you drive has sat for ${x.cfg.bookNow.desperation.idleHours} hours.`
            : "Its math is exact. It prices on the load card's own break-even."
          : "It prices on its own read of each load's costs, and it makes small mistakes.";
        return `${sums} It can't see very far. At first, it looks about ${s.days} days ahead in the season and ${s.loads === 1 ? "one load" : `${s.loads} loads`} ahead. A city card's year picture shows you every month, and you can plan three loads as one route.`;
      },
    ),
    // dispatcher.backhaul: with the cheap way out ticked, a free truck may take a load under its floor toward a market where it
    // waits less (engine standingOrders.ts backhaulOn, backhaulFloorOf); otherwise a load under the floor is passed over.
    say((x) =>
      x.cfg.dispatcher.backhaul?.enabled === true
        ? `It works one truck at a time, inside your limits. It may book two trucks into the same busy city. It skips loads a few miles outside your region, even ones that end where you want the truck. It goes under your floor only by the cheap way out, if you allow it. You can take those by hand.`
        : `It also works one truck at a time, inside your limits. It may book two trucks into the same busy city. It passes up a load ${x.cfg.dispatcher.limits.enabled ? "a few miles outside your region or a little under your floor" : "a little under your floor"}, even when that load leaves the truck exactly where you want it. You can take any of those by hand.`, {
      mood: "point",
      picture: worked(
        [
          { label: "Rounds while you sleep", value: "Dispatcher" },
          { label: "A load in your limits at the floor", value: "Dispatcher" },
          { label: "Where the fleet is next week", value: "You", tone: "accent" },
          { label: "A load a little past a limit", value: "You", tone: "accent" },
        ],
        undefined,
        "A rough division of labor",
      ),
    }),
    show("rail.mark", "On a load's sheet, the marks on the bid rail are rates worth knowing: break-even, where loads like it clear, and Book now. Your dispatcher bids off a mark, by the rule you gave it. You can look at this load, this truck and next week, and pick a rate of your own.", {
      open: go.to("rail.mark"),
      notHere: "The marks are on the bid rail of a load's sheet. Right now there's no load that a free truck of yours can bid on. Your trucks may be busy, there may be nothing in reach, or your company may still be getting set up. The board may have one after the next round.",
    }),
    doIt("Pick a load you'd price better than your dispatcher would, or one it would pass up, and bid by hand. You don't spend anything now. If you win, the truck hauls it at your rate. Until the round, you can take the bid back for free.", {
      open: go.to("sheet.bid"),
      target: ["sheet.bid", "table.bid"],
      done: did.bid(),
      doneSay: "Your bid is in. While it's waiting, the dispatcher leaves that truck alone, so you two never bid against each other.",
      showMe: {
        say: "This is Bid. It places your rate for the next round, after you've had one more look at the numbers. If you win, the truck hauls the load at that rate. Until the round, you can take it back for free.",
        target: ["sheet.bid", "table.bid"],
        notHere: "Bid is at the bottom of a load's sheet. No sheet is open right now that a free truck can bid from. The board opens one when a truck is free.",
      },
    }),
    say("After the round, the result card says whether you won, or who took the load and at what rate. Compare that with the line under your dispatcher's name for the same round. Over a week, you'll see which loads you win better by hand, and where the dispatcher does fine on its own.", { mood: "idle" }),
    say("So here's the plan. Set limits that match your goals, and let it run the routine. Read the round line and the log, answer the call slip, and take a truck by hand for the big moves. I'd rather you spent ten minutes a day on the three decisions that matter than an hour on all of them.", { mood: "laugh" }),
    ask("Which of these is most worth doing by hand?", [
      right("Moving a truck toward a city before its busy month.", "Yes. The dispatcher sees a few weeks ahead at best, and the city card's year picture shows you every month. If each load ends a little closer, the truck gets there with freight on board."),
      wrong("Bidding in every overnight round.", "That's routine, and the dispatcher never sleeps. Save your time for the decisions that shape the week."),
      wrong("Loosening every limit so it finds more.", "It would find more of what you didn't want. Set limits that match your plan, and take the exceptions by hand."),
    ]),
  ],
});
