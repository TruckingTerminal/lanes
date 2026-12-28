import { ask, fig, lesson, right, say, worked, wrong } from "../../kit.js";

/** 10.4: where stolen goods go: the fence, the chop shop, the board's sag and hot items. A future season: say and check only. */
export const FENCE_AND_CHOP_SHOP = lesson({
  id: "fence-and-chop-shop",
  course: "backlot",
  title: "The fence and the chop shop",
  aim: "Know who buys what a crew takes, how the demand board sets the price, and how much reaches the hirer.",
  minutes: 4,
  wiki: "the-fence-and-the-chop-shop",
  steps: [
    say("This lesson is about a future season, so none of it is in the game yet. A crew has to sell what it takes. On the Back Lot there are only two buyers, and the game runs them both. The fence buys cargo, and the chop shop buys rigs.", { mood: "wave" }),
    say((x) => {
      const f = x.cfg.robbery.fenceByCommodity;
      return `The fence pays part of what the cargo is worth. Goods that are easy to sell bring the most. Goods that are bulky or easy to trace bring the least. Electronics bring ${fig.pct(f.electronics ?? x.cfg.robbery.fenceShare)} of their value, and machinery brings ${fig.pct(f.machinery ?? x.cfg.robbery.fenceShare)}. The chop shop pays part of what a rig is worth, and more for a better tractor.`;
    }),
    say((x) => {
      const B = x.cfg.robbery.lot.board;
      return `A public demand board sets what they both pay. Each week, ${B.hotCount} kinds of cargo run hot and pay ${B.hotMult}× the usual price. It works the other way, too. The more of one kind that comes in, the lower its price drops, down to ${fig.pct(B.minMult)} of normal. It takes weeks to recover.`;
    }),
    say((x) => `Before any money reaches the hirer, a wash fee of ${fig.pct(x.cfg.robbery.washFee)} comes off the top.${x.cfg.robbery.takeLocked ? " What's left is spend-only FD. You can spend it in the game, but you can't cash it out." : ""}`, {
      picture: worked(
        [
          { label: "The fence's price", value: () => "100%", tone: "plain" },
          { label: "The wash fee", value: (x) => `−${fig.pct(x.cfg.robbery.washFee)}`, tone: "bad" },
        ],
        { label: "Reaches the hirer", value: (x) => fig.pct(1 - x.cfg.robbery.washFee), tone: "accent" },
        "Every take, every time",
      ),
    }),
    say("One more thing worth knowing. The stolen goods are gone for good, and the victim loses all the pay for that load. The fence only pays part of what the goods were worth. So robbery destroys a lot more value than it moves around.", { mood: "point" }),
    ask(
      "Ten crews all hit electronics loads this month. What happens to the fence's price for electronics?",
      [
        right("It drops as more of them come in.", "Right. When everyone steals the same kind of cargo, its price drops for all of them."),
        wrong("It goes up, because electronics are hot.", "Hot items pay more for a week, but a flood of them brings the price back down."),
        wrong("Nothing. The price is fixed.", "The price moves. Some items run hot each week, and prices drop as stolen goods of the same kind pour in."),
      ],
    ),
  ],
});
