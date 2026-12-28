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
  aim: "Say what goes into a load's break-even, why it changes from load to load, and how much profit the load leaves you.",
  minutes: 4,
  wiki: "break-even",
  steps: [
    say("Behind every load's big number there's another one: your break-even. That's the rate per loaded mile where this load, on this truck, pays for itself and not a penny more. Above it, you make money. Below it, you're paying for the privilege of hauling someone else's freight.", { mood: "wave" }),
    say("Here's what goes into it. You pay for fuel, the driver, and upkeep on the tractor and trailer for every mile, plus tolls and hills on the route. If you own the truck, insurance and average repairs count too. Then you divide all of that by the loaded miles, because those are the only miles that pay.", {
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
    say("Empty miles count too, on both ends. There's the drive to the pickup, and the drive you'll probably make after delivery to find your next load. From a busy market that's a short hop. From a quiet one it's long and empty. So a so-so load into a busy town can beat a rich one into a quiet town.", {
      picture: flow(["Empty in", "Loaded", "Empty out"], ["", ""], "Every mile costs; only the middle pays"),
    }),
    say(
      (x) =>
        `If you lease from the lessor, the lessor keeps ${fig.pct(x.cfg.costs.npcLeaseShareOfGross)} of the pay. You cover the same costs with less money, so your break-even is higher. That gap is what your first truck is for.${rentCredit(x) ? " Early in the week it can look lower, because the lessor's share first goes toward the week's minimum rent, which you'd owe anyway." : ""}`,
    ),
    show(["board.card", "table.row"], "The big number on each card is your profit. It's the rate over your break-even, times the loaded miles, times the share of the pay you keep. Green means the load pays more than it costs you. Red means it costs you more than it pays. Compare loads by this number, not by the rate per mile.", {
      open: go.to("board.card"),
      notHere: "This would be a load card with its profit. None of your trucks can take a load right now. They're busy, or your company is still being set up. The board fills up again when a truck is free.",
      mood: "point",
    }),
    show("rail.mark", "This is the rail you slide to set a bid. These marks jump your bid to rates worth knowing: your break-even, the rate where loads like this usually clear, and Book now. To the left of break-even, the rail turns red. If you win a bid there, you've won a load that loses money.", {
      open: go.to("rail.mark"),
      notHere: "These would be the marks on a bid's rail, with break-even among them. They show up on a load that a free truck could bid on, and you don't have one right now. Come back to this step when a truck is free.",
    }),
    say(
      (x) =>
        `Your break-even moves around. Diesel drifts up to ${fig.pct(x.cfg.stabilizers.rackSpreadBand)} above or below its base price as the economy shifts each month. A skilled driver saves fuel. A worn truck burns more and needs more upkeep. A reefer, a refrigerated trailer, runs a cooling unit. So the same load can break even at a different rate on each truck.`,
    ),
    ask("A load pays a high rate per mile, but the number on its card is red. Why?", [
      right("It costs more than it pays, once you count the empty miles.", "Right. A high rate can still lose you money if there's a long empty drive to the pickup or a quiet town at the other end. Red is red."),
      wrong("Red means another carrier has bid on it.", "Nobody can see anyone else's bids. Red only means the load would cost you more than it pays."),
      wrong("The number is behind. A high rate is always worth taking.", "I wish. That number already counts the empty miles on both ends. If one of the two is fooling you, it's the rate."),
    ]),
  ],
});
