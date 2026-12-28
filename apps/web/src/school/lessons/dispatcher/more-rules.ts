import { ask, fig, go, lesson, right, say, show, wrong, type Ctx } from "../../kit.js";

/**
 * 3.6: the rarer rules (W: D3, the-owners-limits). Under More rules: the home region (region.ts placeEndsInRegion: a load that
 * ends inside the radius, or nearer home than the truck's town), the cheap way out (dispatcherLimits.ts cheapOutBelow: at most
 * dispatcher.limits.cheapOutShare under break-even, as the floor eases, to a market bookNow.desperation.betterBy easier), the
 * empty-run order (repositionPays, emptyRun, repositionNoticeRounds); just under the fold, the night's stop
 * (businesses.parking.stopInTown). Docs batch W90: with dispatcher.backhaul on, the box is the backhaul rule's
 * (standingOrders.ts backhaulOn, backhaulFloorOf).
 */
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " If you only have one truck, the card opens once you've booked or bid on a load by hand." : "");
const inFold = (name: string) => (x: Ctx): string => `${name} is under More rules on the dispatcher's card, which isn't showing yet.${desk(x)}`;

export const MORE_RULES = lesson({
  id: "more-rules",
  course: "dispatcher",
  title: "More rules",
  aim: "Use the home region, the cheap way out, empty runs and the night's stop, and know that each one limits the dispatcher, not you.",
  minutes: 4,
  wiki: "the-owners-limits",
  steps: [
    say("Think of every rule on the card as a fence. Your dispatcher stays inside every one, every round, with no exceptions. That's what makes it safe to leave alone. The rules don't apply to you, though. A load you book by hand is booked, fence or no fence.", { mood: "wave" }),
    show("desk.moreRules", "More rules holds the ones you won't need as often: the bid price, the home region, the cheap way out, empty runs and contracts. Read them carefully once, then check back now and then.", {
      open: go.to("desk.moreRules"),
      notHere: (x) => `More rules is a section on your dispatcher's card, under your trucks on the Truck tab. It isn't showing yet.${desk(x)}`,
    }),
    show("desk.region", "Home region limits where loads can end. The dispatcher takes a load only if it ends within this many road miles of home, or closer to home than the truck is now. So a truck that has wandered off works its way back. A small region keeps drivers near home. Anywhere keeps trucks busy.", {
      open: go.to("desk.region"),
      notHere: inFold("Home region"),
    }),
    show(
      ["desk.cheapOut", "desk.cheapOutRule"],
      (x) =>
        x.cfg.dispatcher.backhaul?.enabled === true
          ? "This is Cheap way out. Say a truck has nothing booked, and nothing in reach pays its floor. With this on, it can take a cheap load to a town where it won't wait as long. The dispatcher asks the most that load will pay. You may lose a little, but never more than driving there empty would cost you."
          : `Cheap way out lets a truck that has been sitting, or whose driver has been gone too long, take a load a little under break-even. That's at most ${fig.pct(x.cfg.dispatcher.limits.cheapOutShare)} under, once its floor has fully eased, and only to a market where loads are at least ${fig.pct(x.cfg.bookNow.desperation.betterBy - 1)} easier to find. It's a small loss to escape a long wait.`,
      { open: go.desk("desk.moreRules"), notHere: inFold("Cheap way out") },
    ),
    show(
      "desk.runOrder",
      (x) => {
        const lim = x.cfg.dispatcher.limits;
        const cash = lim.repositionPays && lim.emptyRun.cashShare !== null ? ` A run never costs over ${fig.pct(lim.emptyRun.cashShare)} of your cash.` : "";
        const notice = lim.repositionNoticeRounds > 0 ? " Runs are posted a round ahead." : "";
        return `With Empty runs on, a truck that sits through the rounds you set drives empty to a market where a load makes up for it.${cash}${notice} With this off, the truck waits for you. Runs burn fuel and pay nothing, so it's off at first.`;
      },
      { open: go.to("desk.runOrder"), notHere: inFold("The Empty runs rule") },
    ),
    show(
      "desk.nightStop",
      "Stop in a town at night decides where trucks sleep when there's no truck stop in reach. When it's on, they sleep in a town if one is close enough. Otherwise, they sleep on the shoulder, where a passing patrol may write a ticket. It applies to every truck, whether the dispatcher is bidding or not.",
      {
        open: go.to("desk.nightStop"),
        notHere: (x) =>
          x.cfg.businesses.parking.stopInTown
            ? `This switch is on the dispatcher's card, right below More rules. The card isn't showing yet.${desk(x)}`
            : "In this world, you don't get to choose where trucks sleep, so there's no switch to show.",
      },
    ),
    ask("You've picked a small home region. A truck far from home takes a load that ends outside it. Why?", [
      right("It ends closer to home than the truck is now.", "Right. A load that brings the truck closer to home is always allowed, so the region never strands a truck. It leads the truck home."),
      wrong("The dispatcher broke the rule.", "It never does. The region checks where a load ends. That has to be inside the radius, or closer to home than the truck is now. This one was closer."),
      wrong("The cheap way out allows it.", "The cheap way out is about price, not place. The region allows any load that brings a truck closer to home."),
    ]),
  ],
});
