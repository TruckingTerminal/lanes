import { ask, fig, go, lesson, right, say, show, wrong, type Ctx } from "../../kit.js";

/**
 * 3.6: the rarer rules (W: D3, the-owners-limits). Under More rules: the home region (region.ts placeEndsInRegion: a load that
 * ends inside the radius, or nearer home than the truck's town), the cheap way out (dispatcherLimits.ts cheapOutBelow: at most
 * dispatcher.limits.cheapOutShare under break-even, as the floor eases, to a market bookNow.desperation.betterBy easier), the
 * empty-run order (repositionPays, emptyRun, repositionNoticeRounds); just under the fold, the night's stop
 * (businesses.parking.stopInTown). Docs batch W90: with dispatcher.backhaul on, the box is the backhaul rule's
 * (standingOrders.ts backhaulOn, backhaulFloorOf).
 */
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " A one-truck company's card opens up after its first load by hand." : "");
const inFold = (name: string) => (x: Ctx): string => `${name} sits under More rules on the dispatcher's card, which isn't drawn yet.${desk(x)}`;

export const MORE_RULES = lesson({
  id: "more-rules",
  course: "dispatcher",
  title: "More rules",
  aim: "Use the home region, the cheap way out, empty runs and the night's stop, and know each one binds the dispatcher, not you.",
  minutes: 4,
  wiki: "the-owners-limits",
  steps: [
    say("Every rule on the card is a fence. Your dispatcher keeps to each one, every round, without exception; that's what makes it safe to leave alone. None of them binds you: a load you book by hand is booked, fence or no fence.", { mood: "wave" }),
    show("desk.moreRules", "More rules keeps the rarer ones folded away: the bid price, the home region, the cheap way out, empty runs and contracts. Worth one careful read, then a glance now and then.", {
      open: go.to("desk.moreRules"),
      notHere: (x) => `More rules is a fold on your dispatcher's card, under your trucks on the Truck tab. It isn't drawn yet.${desk(x)}`,
    }),
    show("desk.region", "Home region: the dispatcher takes a load only if it ends within these road miles of home, or nearer home than where the truck stands. So a truck that wandered out works its way back. Close keeps drivers near home; anywhere keeps trucks busy.", {
      open: go.to("desk.region"),
      notHere: inFold("Home region"),
    }),
    show(
      ["desk.cheapOut", "desk.cheapOutRule"],
      (x) =>
        x.cfg.dispatcher.backhaul?.enabled === true
          ? "Cheap way out: ticked, a truck with nothing booked, when no load in reach pays its floor, may take a cheap load into a town where it waits less. It asks the most that load will pay. The load may still cost you a little, but never more than driving there empty would."
          : `Cheap way out: a truck that has sat, or whose driver is long from home, may take a load a little under break-even, at most ${fig.pct(x.cfg.dispatcher.limits.cheapOutShare)} under once its floor has fully eased, and only into a market where loads are at least ${fig.pct(x.cfg.bookNow.desperation.betterBy - 1)} easier to find. A small loss to escape a long wait.`,
      { open: go.desk("desk.moreRules"), notHere: inFold("Cheap way out") },
    ),
    show(
      "desk.runOrder",
      (x) => {
        const lim = x.cfg.dispatcher.limits;
        const cash = lim.repositionPays && lim.emptyRun.cashShare !== null ? `, never for more than ${fig.pct(lim.emptyRun.cashShare)} of your cash` : "";
        const notice = lim.repositionNoticeRounds > 0 ? ", and it posts the run a round ahead" : "";
        return `Empty runs: ticked, a truck that has sat that many rounds is driven empty to a market where a load pays it${cash}${notice}. Unticked, the truck waits for you. Each run burns fuel and pays nothing, so it starts unticked.`;
      },
      { open: go.to("desk.runOrder"), notHere: inFold("The empty-run order") },
    ),
    show(
      "desk.nightStop",
      "Stop in a town at night: where trucks sleep when no truck stop is in reach. On, in a town; off, on the shoulder, where a passing patrol may write a ticket. It's for every truck, whether the dispatcher bids or not.",
      {
        open: go.to("desk.nightStop"),
        notHere: (x) =>
          x.cfg.businesses.parking.stopInTown
            ? `The night's stop sits on the dispatcher's card, right below More rules. The card isn't drawn yet.${desk(x)}`
            : "In this world there's no choice about where trucks sleep, so the switch isn't drawn.",
      },
    ),
    ask("Your home region is close. A truck far from home takes a load that ends outside it. Why?", [
      right("It ends nearer home than where the truck stands.", "Right. A load that brings the truck closer always passes, so the region never strands a truck. It walks it home."),
      wrong("The dispatcher broke the rule.", "It never does. The region asks where a load ends: inside the radius, or nearer home than the truck is now. This one was nearer."),
      wrong("The cheap way out lets it.", "The cheap way out is about price, not place. The region passes any load that brings a truck nearer home."),
    ]),
  ],
});
