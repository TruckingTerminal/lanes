import type { Ctx } from "../../kit.js";
import { ask, bar, fig, go, lesson, moreTile, right, say, show, worked, wrong } from "../../kit.js";
import { launched, realDays } from "../money/feewords.js";
import { onMoneyLater } from "./tokenwords.js";

/** The loaded miles of the load the figures are worked on. */
const TRIP = 500;
const drop = (x: Ctx) => x.cfg.token.airdrop;
const book = (x: Ctx) => drop(x).logbook;
const miles = (x: Ctx) => x.cfg.miles;

/** How a share of the airdrop is paid (token.ts launchToken): all at once with most of it spend-only, only as milestones are reached, or in weekly slices. */
const paid = (x: Ctx): string => {
  const lb = book(x);
  if (!lb.enabled)
    return `You can use ${fig.pct(drop(x).atLaunch)} of your share on launch day. The rest comes in ${fig.n(drop(x).unlockWeeks)} weekly slices, one for each week you handle at least ${fig.n(drop(x).loadsPerWeek)} loads. If you miss a week, you lose that week's slice.`;
  if (!lb.paidLocked)
    return `You get ${fig.pct(lb.atLaunch)} of your share on launch day. The Logbook's milestones, like loads handled, bring the rest piece by piece. Whatever hasn't come after ${fig.n(lb.deadlineDays)} game days is never paid.`;
  return `Your whole share lands in your cash on launch day, but you can only sell ${fig.pct(lb.atLaunch)} of it. The rest is spend-only until the Logbook's milestones, like loads handled, unlock it piece by piece. Whatever is still locked and unspent after ${fig.n(lb.deadlineDays)} game days (${realDays(x, lb.deadlineDays)}) is burned.`;
};

/** T.3: Miles: what earns them, what they become at the launch, how the airdrop is split, and what unlocks a share of it. */
export const MILES_AND_THE_AIRDROP = lesson({
  id: "miles-and-the-airdrop",
  course: "token",
  title: "Miles and the airdrop",
  aim: "Know how your loads earn Miles, and how Miles help decide your share of the airdrop.",
  minutes: 5,
  wiki: "miles",
  steps: [
    say(
      (x) =>
        launched(x)
          ? "Your loads pay FD, and they also earn Miles. Miles aren't money. You can't spend them or sell them. They're a score for loaded miles, hauled well. When the token launched here, everyone's Miles from the beta helped decide the airdrop, which is FD the game hands out to companies on launch day."
          : "Your loads pay FD, and they also earn Miles. Miles aren't money. You can't spend them or sell them. They're a score for loaded miles, hauled well. When the token launches, your Miles help decide your share of the airdrop, which is FD the game hands out to companies that day.",
      { mood: "wave" },
    ),
    say(
      (x) =>
        `A delivery starts with its loaded miles. If it's late, it counts for ${fig.pct(miles(x).onTime.late)}. Then its profit counts. A load that barely covers its costs gets ${fig.pct(miles(x).marginClamp[0])} of that, and a rich one gets up to ${fig.pct(miles(x).marginClamp[1])}. As you deliver more loads, your record adds a little to every one, up to ${fig.pct(miles(x).reputationRange[1] - 1)} more. Empty miles don't earn any Miles.`,
      {
        picture: worked(
          [
            { label: `${TRIP} loaded miles, on time`, value: (x) => `${fig.n(TRIP * miles(x).onTime.onTime)} Miles`, tone: "good" },
            { label: `${TRIP} loaded miles, late`, value: (x) => `${fig.n(TRIP * miles(x).onTime.late)} Miles`, tone: "bad" },
          ],
          undefined,
          "Before the load's costs and your record are counted",
        ),
      },
    ),
    say((x) => `There are a few limits. A company can earn up to ${fig.n(miles(x).dailyCapPerCompany)} Miles a day. Only its first ${fig.n(miles(x).maxLoadsPerLanePairPerDay)} loads a day on the same lane count. And a load earns none if its rate was more than ${fig.pct(miles(x).rateOutlierPct)} above or below the usual rate for that load.`),
    show(
      "money.tokenFold",
      (x) =>
        launched(x)
          ? "Your airdrop shows here, in the token section of Money, if your company got one: how much there is, and how much of it is unlocked. Your Miles are close by, under Standing."
          : "Your Miles so far are in here, in the token section of Money, next to your share of everyone's Miles. Below them is what your Miles alone would bring you if the launch were today. That's only an estimate. It moves every day, because everybody else is hauling, too.",
      {
        open: go.to("money.tokenFold"),
        notHere: onMoneyLater("Before the launch, the token section on Money shows your Miles so far, your share of everyone's Miles, and what your Miles alone would bring you if the launch were today. That's only an estimate, and it moves every day."),
        mood: "point",
      },
    ),
    say((x) => `The airdrop is up to ${fig.fd(drop(x).fd)} FD. ${fig.pct(drop(x).weights.miles)} of it is split by Miles. The other ${fig.pct(drop(x).weights.profit)} is split by operating profit, which here means what a company took in for its work during the beta, minus what the work cost. The most any one company can get is ${fig.pct(drop(x).capShare)} of the airdrop.`, {
      picture: bar(
        [
          { label: "By Miles", value: (x) => drop(x).weights.miles, tone: "accent" },
          { label: "By operating profit during the beta", value: (x) => drop(x).weights.profit, tone: "plain" },
        ],
        "How the airdrop is split",
      ),
    }),
    say("There's one thing to watch. A company that's being liquidated on launch day, or whose authority is still revoked that day, gets no airdrop at all. If you lose your authority for breaking the rules, you lose your Miles, too. If you own a carrier and a brokerage, the two of them count as one company for the airdrop."),
    show(moreTile("logbook"), paid, {
      open: go.more(),
      notHere: (x) => `The Logbook is under More. ${paid(x)}`,
      mood: "point",
    }),
    ask("You deliver a load late. What happens to your Miles?", [
      right("I get fewer Miles for that load.", (x) => `Right. A late load counts for ${fig.pct(miles(x).onTime.late)} of what it would have. The Miles you already have don't change.`),
      wrong("Nothing. Miles only go by the distance.", (x) => `Distance is only the start. A late load counts for ${fig.pct(miles(x).onTime.late)}, and what it left after costs matters, too.`),
      wrong("I lose some of the Miles I already have.", "No, those are yours. A late load earns less, but it doesn't reach back and take anything."),
    ]),
  ],
});
