import { ask, fig, lesson, right, say, worked, wrong } from "../../kit.js";

/** 10.4: where stolen goods go: the fence, the chop shop, the board's sag and hot items. A future season: say and check only. */
export const FENCE_AND_CHOP_SHOP = lesson({
  id: "fence-and-chop-shop",
  course: "backlot",
  title: "The fence and the chop shop",
  aim: "Say who buys what a crew takes, how the demand board sets the price, and what reaches the hirer.",
  minutes: 4,
  wiki: "the-fence-and-the-chop-shop",
  steps: [
    say("A future season's lesson, not in the game yet. A crew's take has to be sold. On the Back Lot the only buyers are the game's own: the fence for cargo, the chop shop for rigs.", { mood: "wave" }),
    say((x) => {
      const f = x.cfg.robbery.fenceByCommodity;
      return `The fence pays a share of the cargo's value: easy-to-sell goods fetch the most, traceable or bulky goods the least. Electronics fetch ${fig.pct(f.electronics ?? x.cfg.robbery.fenceShare)}, machinery ${fig.pct(f.machinery ?? x.cfg.robbery.fenceShare)}. The chop shop pays a share of a rig's value, more for a better tractor.`;
    }),
    say((x) => {
      const B = x.cfg.robbery.lot.board;
      return `Both pay by a public demand board. Each week ${B.hotCount} kinds of cargo run hot at ${B.hotMult}× the price. And the more of a kind comes in, the more its price sags, as low as ${fig.pct(B.minMult)} of normal, recovering over the weeks.`;
    }),
    say((x) => `Before anything reaches the hirer, the wash fee, ${fig.pct(x.cfg.robbery.washFee)}, comes off.${x.cfg.robbery.takeLocked ? " What's left is spend-only FD: it can be spent in the game, and it can't be cashed out." : ""}`, {
      picture: worked(
        [
          { label: "The fence's price", value: () => "100%", tone: "plain" },
          { label: "The wash fee", value: (x) => `−${fig.pct(x.cfg.robbery.washFee)}`, tone: "bad" },
        ],
        { label: "Reaches the hirer", value: (x) => fig.pct(1 - x.cfg.robbery.washFee), tone: "accent" },
        "Every take, every time",
      ),
    }),
    say("One more thing worth knowing: the goods are gone whole and the victim loses the load's pay, while the fence pays only a share of the goods' value. Robbery destroys far more than it moves.", { mood: "point" }),
    ask(
      "Ten crews all hit electronics loads this month. What happens to the fence's price for electronics?",
      [
        right("It sags, the more that comes in.", "Right. A run on one kind of cargo drags its price down for everyone chasing it."),
        wrong("It rises, because electronics are hot.", "Hot items pay more for a week, but a flood of them sags the price."),
        wrong("Nothing: the price is fixed.", "The board moves: hot items each week, and a sag as stolen goods of a kind pour in."),
      ],
    ),
  ],
});
