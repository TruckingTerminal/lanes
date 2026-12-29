import type { Ctx } from "../../kit.js";
import { ask, fig, go, lesson, right, say, show, timeline, wrong } from "../../kit.js";
import { launched } from "../money/feewords.js";
import { onMoneyLater } from "./tokenwords.js";

const year = (x: Ctx): string => fig.n(x.cfg.token.betaYears);

/** T.1: FD is a crypto token: what it does today, what the launch changes, where it stands on Money, and what nobody can promise. */
export const WHAT_FD_IS = lesson({
  id: "what-fd-is",
  course: "token",
  title: "FD is a crypto token",
  aim: "Know what FD is, where to find yours, and what nobody can promise you about its price.",
  minutes: 3,
  wiki: "the-token",
  steps: [
    say("LANES is a crypto game. FD, the money every load pays you, is its crypto token. That's digital money people can own and trade. FD is short for Freight Dollars, but it isn't a dollar. It also pays for your fuel, your tolls and your trucks. It does everything money does at a truck stop, except jam the vending machine.", { mood: "wave" }),
    show("money.cashFold", "Here's your company's FD. The big number at the top of Money is how much you have, and this section shows it in detail. Loads add to it, and bills take from it. Day to day, that's all FD is: the money you run your trucks with.", {
      open: go.fees("front", "money.cashFold"),
      notHere: onMoneyLater("The big number at the top of Money is your company's FD. Loads add to it, and bills take from it. Day to day, that's all FD is: the money you run your trucks with."),
      mood: "point",
    }),
    say(
      (x) =>
        `A world starts with a beta. FD is play money then: you can spend it, but you can't sell it. ${
          launched(x)
            ? "Then the token launches, and in this world, it already has. Since then, FD can be bought and sold for dollars."
            : `At the end of the world's year ${year(x)}, the token launches. After that, FD can be bought and sold for dollars.`
        }${x.w && !x.live ? " This is a test world, so its dollars are play money, too, and what you earn stays here." : ""}`,
      {
        picture: timeline(
          [
            { at: 0, label: "Beta: FD is play money" },
            { at: (x) => x.cfg.token.betaYears, label: (x) => `Launch: the end of year ${year(x)}` },
          ],
          "A world's first years",
        ),
      },
    ),
    show(
      "money.tokenFold",
      (x) =>
        launched(x)
          ? "Everything about the token is in this section of Money. It shows FD's price now, how much of your FD you can sell, your airdrop if you got one, and the buttons to buy and sell. The next lessons go through all of it."
          : "Everything about the token is in this section of Money. For now, it shows the days left until the launch, your Miles, and what they'd get you if the launch were today. After the launch, it shows FD's price and the buttons to buy and sell.",
      {
        open: go.to("money.tokenFold"),
        notHere: onMoneyLater("Everything about the token is in a section near the bottom of Money. Before the launch, it shows the days left and your Miles. After the launch, it shows FD's price and the buttons to buy and sell."),
        mood: "point",
      },
    ),
    say(
      (x) =>
        `Now the serious part. ${launched(x) ? "FD's price is set by its market" : "After the launch, FD's price will be set by its market"}, which means the people buying and selling it. The price can go down as well as up, and it can go to zero. Nothing in this game, and nothing I tell you, is a promise about FD's price or about what you'll earn.`,
    ),
    ask("A friend tells you there's only so much FD, so its price has to go up after the launch. Is that right?", [
      right("No. The price can fall, even to zero.", "Right. The market sets the price, and nobody can promise you which way it will go. That includes me."),
      wrong("Yes. If there's only so much of it, the price has to go up.", "There is a limit on how much FD there can be, and the next lesson explains it. But a limit doesn't hold a price up. If people don't want to buy, the price falls."),
      wrong("The game picks a price and holds it there.", "It doesn't. After the launch, the price moves with every purchase and every sale, and it can move a long way."),
    ]),
  ],
});
