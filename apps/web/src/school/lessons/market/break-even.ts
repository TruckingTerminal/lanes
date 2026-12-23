import { ask, fig, flow, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/**
 * 2.2: what a load costs you. Break-even as the engine reads it (standingOrders.ts trueBreakEven, economics.ts), the run after
 * the load, the lessor's share, and the profit chip. Figures from the config (x.cfg); no rate figure.
 */
/** The lessor's share counts first toward the week's minimum rent (economics.ts breakEvenOverCredit). */
const rentCredit = (x: Ctx): boolean =>
  x.cfg.dispatcher.limits.enabled && x.cfg.dispatcher.limits.rentCredit.enabled && x.cfg.freeEntry.leases.enabled;

export const BREAK_EVEN = lesson({
  id: "break-even",
  course: "market",
  title: "Break-even: what a load costs you",
  aim: "Say what a load's break-even counts, why it differs from load to load, and read the profit it leaves.",
  minutes: 4,
  wiki: "break-even",
  steps: [
    say("Every load has one number behind its big figure: your break-even. It's the rate per loaded mile at which this load, on this truck, pays for itself and not a coin more. Above it you make money. Below it you're paying for the privilege of hauling someone else's freight.", { mood: "wave" }),
    say("Here's what it counts: fuel for every mile, the driver's pay for every mile, upkeep on tractor and trailer, tolls and hills on the route. On a truck of your own, insurance and the average repair bill too. Then all of it is shared out over the loaded miles, the only ones that pay.", {
      picture: worked(
        [
          { label: "Fuel", value: "every mile", tone: "bad" },
          { label: "Driver pay", value: "every mile", tone: "bad" },
          { label: "Upkeep", value: "every mile", tone: "bad" },
          { label: "Tolls, hills", value: "the route", tone: "bad" },
        ],
        { label: "Break-even", value: "÷ loaded miles", tone: "accent" },
        "What a load's break-even counts",
      ),
    }),
    say("The empty miles count too, both sides. The run to the pickup, and the run you'll likely make after delivering to find the next load. Into a busy market that's a short hop; into a quiet one, a long drive empty. So a modest load into a busy town can beat a rich one into a quiet town.", {
      picture: flow(["Empty in", "Loaded", "Empty out"], ["", ""], "Every mile costs; only the middle pays"),
    }),
    say(
      (x) =>
        `On the lessor's truck, the lessor keeps ${fig.pct(x.cfg.costs.npcLeaseShareOfGross)} of the pay, so the costs are shared over less, and break-even sits higher. That gap is the first-truck goal in one number.${rentCredit(x) ? " Early in a week it can read lower: the lessor's share first fills the week's minimum rent, which you'd owe anyway." : ""}`,
    ),
    show(["board.card", "table.row"], "The big figure on each card is the profit: the rate over your break-even, times the loaded miles, times the share you keep. Green, the load pays more than it costs. Red, the other way round. Compare loads by this figure, not by the rate per mile.", {
      open: go.to("board.card"),
      notHere: "This would be a load card with its profit figure. None of your trucks can take a load right now: they're busy, or the company is still being set up. The board fills again as a truck comes free.",
      mood: "point",
    }),
    show("rail.mark", "On a bid's rail, these marks jump your bid to rates worth knowing: your break-even, where loads like this usually clear, and Book now. Left of break-even the rail runs red. A bid won there is a load that loses money.", {
      open: go.to("rail.mark"),
      notHere: "These would be the marks on a bid's rail, break-even among them. They show on a load a free truck could bid for, and there's none now. Take this step again when a truck is free.",
    }),
    say(
      (x) =>
        `It moves. Diesel drifts up to ${fig.pct(x.cfg.stabilizers.rackSpreadBand)} either side of its base price with the economy's monthly dial. A skilled driver saves fuel. A worn truck burns more and costs more upkeep. A reefer runs its cooling unit. So one load can break even at a different rate for each of your trucks, and that's not a typo.`,
    ),
    ask("A load pays a high rate per mile, but its figure on the card is red. Why?", [
      right("Its costs, empty miles included, are more than it pays.", "Right. A high rate can still lose money: a long run empty to the pickup, or a quiet town at the end of it. Red is red."),
      wrong("Red marks a load another carrier has bid on.", "Nobody sees anyone else's bids. Red only means the load would cost you more than it pays."),
      wrong("The figure lags; a high rate is always worth taking.", "I wish. The figure already counts the empty miles both sides. It's the rate that can mislead, not the figure."),
    ]),
  ],
});
