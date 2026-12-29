import type { Ctx } from "../../kit.js";
import { ask, fig, flow, lesson, right, say, show, worked, wrong } from "../../kit.js";
import { feeRulesOf, feesOn, launched } from "../money/feewords.js";
import { onMoneyLater, tokenSection } from "./tokenwords.js";

/** What a company keeps at the least on launch day (solvency.ts workingCapital), and the cash the example starts with. */
const keep = (x: Ctx): number => x.cfg.holdingCost.minProtectedFd;
const had = (x: Ctx): number => 3 * keep(x);
const auction = (x: Ctx) => x.cfg.token.launch.auction;
const year = (x: Ctx): string => fig.n(x.cfg.token.betaYears);

/** What the opening auction is, said where its button is and where it isn't. */
const auctionIs = (x: Ctx): string =>
  `Companies bid dollars for up to ${fig.fd(auction(x).trancheFd)} FD, and on launch day, every bid gets the same price. You don't know that price when you bid, and you can't take a bid back.`;

/** T.4: the launch: what a company keeps and loses, what stays, which fees start over, the opening auction, and the exchange. */
export const LAUNCH_DAY = lesson({
  id: "launch-day",
  course: "token",
  title: "The day the token launches",
  aim: "Know what the launch does to your cash, your stakes and your filing, and what it leaves alone.",
  minutes: 5,
  wiki: "the-token",
  steps: [
    say(
      (x) =>
        launched(x)
          ? "This world's token has already launched. This lesson goes through what happened that day, in order. If your company started after the launch, none of it happened to you, but it explains a lot of what you'll see."
          : `The token launches at the end of the world's year ${year(x)}. That day, the beta ends, some of what you have changes, and most of it doesn't. We'll go through it in order, so that nothing about it surprises you.`,
      { mood: "wave", picture: flow(["Cash resets", "Airdrop", "Exchange"], ["then", "then"], "Launch day, in order") },
    ),
    say(
      (x) =>
        `Your cash comes first${x.cfg.cashReserve.enabled ? ", with anything you have in the Reserve" : ""}. You keep your working capital: ${fig.fd(keep(x))} FD, or what you paid the game to run your company in the last ${fig.n(x.cfg.seasonClose.workingCapitalWeeks)} weeks if that's more.${x.cfg.ledger?.capitalNotSpending ? " Buying a truck doesn't count." : ""} The rest goes back to the game's reserve. What you keep becomes spend-only, so you can't sell it.`,
      {
        picture: worked(
          [
            { label: "The night before", value: (x) => `${fig.fd(had(x))} FD` },
            { label: "Back to the game's reserve", value: (x) => `−${fig.fd(had(x) - keep(x))} FD`, tone: "bad" },
          ],
          { label: "Yours, spend-only", value: (x) => `${fig.fd(keep(x))} FD`, tone: "accent" },
          (x) => `A company that paid the game less than ${fig.fd(keep(x))} FD in those weeks`,
        ),
      },
    ),
    say((x) => {
      const k = x.cfg.token.staking;
      const again = k.enabled ? ` If your stake let you run more trucks, you have ${fig.n(k.graceDays)} game days to post it again before the extra ones park. A brokerage gets no new loads until its stake is back.` : "";
      return `FD you've put up as a stake or a bond goes, too.${again} A factoring contract ends that day. Your trucks, trailers, yard, businesses and people stay yours.`;
    }),
    say((x) => {
      const f = feeRulesOf(x).token.fees;
      const lead = feesOn(x) ? "" : "This world doesn't have company fees, but worlds that do have this rule. ";
      return f.launchEndsBetaPaid
        ? `${lead}Company fees you paid in FD before the launch don't carry over. Your filing ends that day, and so do weeks you've paid ahead. Until you file your authority again, you can't sell FD or add a truck past ${fig.n(f.includedTrucks)}. The fee starts over from the launch.`
        : `${lead}Company fees you paid before the launch carry over. Your filing still counts, and so do any weeks you've paid ahead.`;
    }),
    show(
      "money.auctionBid",
      (x) => `This is the opening auction, which runs until the launch. ${auctionIs(x)} You don't need to bid to play, so there's no need to press it now.`,
      {
        open: tokenSection("auction", (x) => auction(x).enabled && !launched(x)),
        notHere: (x) =>
          !auction(x).enabled
            ? `There's nothing to point at, because this world doesn't have an opening auction. In worlds that have one, it runs before the launch, on Money. ${auctionIs(x)}`
            : launched(x)
              ? `The opening auction was here, on Money, and it closed when the token launched. ${auctionIs(x)}`
              : onMoneyLater(`Until the launch, Money also has an opening auction. ${auctionIs(x)}`)(x),
        mood: "point",
      },
    ),
    say(
      (x) =>
        `After all that, the airdrop goes out, and then the FD exchange opens on Money. It holds dollars and FD, and the two amounts set the price. ${
          auction(x).enabled && auction(x).poolShare >= 1 ? "Dollars bid in the auction go into it. " : ""
        }When somebody buys FD, the price goes up. When somebody sells, it goes down. If nobody has put any dollars in yet, nobody can sell.`,
    ),
    ask((x) => `The night before the launch, you have ${fig.fd(had(x))} FD in cash, and you haven't spent much lately. What's left of it the day after?`, [
      right((x) => `${fig.fd(keep(x))} FD that I can spend but not sell.`, "Right. You keep your working capital, and it's spend-only. If you have a share of the airdrop, that comes on top."),
      wrong("All of it, ready to sell.", "No. FD from the beta is play money, and it never becomes FD you can sell. You keep enough to run on, and the rest goes back to the game's reserve."),
      wrong("Nothing. Everyone starts over.", "It isn't that bad. You keep your working capital to run on, along with your trucks, your yard and your people."),
    ]),
  ],
});
