import type { EconomyConfig } from "@lanes/config";
import { article, days, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, stack, steps, table, term } from "../../kit.js";
import { circles, keptAtLaunch, launchYear, milestones, PRICE_FACTS, share, TEST_WORLD } from "../../tokenfacts.js";

/**
 * F12, the token (engine token.ts launchToken, clearAuction and seasonAirdrop; logbook.ts; fees.ts feesAtLaunch; step.ts for
 * the day). What the launch does, in the engine's order; buying and selling after it is buying-and-selling-fd's, burning
 * burned-fd-and-buybacks'.
 */
export default (cfg: EconomyConfig) => {
  const t = cfg.token;
  const head = { id: "the-token", section: "money" as const, title: "The token", level: "game" as const };
  if (!t.enabled)
    return article({
      ...head,
      summary: "FD is the game's crypto token, but this world doesn't have a token launch.",
      body: [
        p(`LANES is a crypto game, and ${term("fd")}, the money every load pays, is its ${term("crypto-token")}. This world doesn't have a launch, so nobody can buy or sell FD for dollars here. You use it to run your company.`),
        p(`In a world that has one, FD is play money at first. After the launch, companies can buy and sell it on an exchange in the game.`),
        list([`Before this: ${link("where-fd-goes")}.`]),
      ],
    });
  const year = launchYear(cfg);
  const a = t.airdrop;
  const book = a.logbook;
  const au = t.launch.auction;
  const fees = t.fees;
  const floor = cfg.holdingCost.minProtectedFd;
  const to = circles(cfg) ? `goes back to the ${term("game-reserve", "game's reserve")}` : "is gone for good";
  const later: readonly number[] = a.laterSeasons;
  // The example: made-up cash, set aside and spending.
  const cash = 60_000;
  const aside = cfg.cashReserve.enabled ? 10_000 : 0;
  const spent = 18_000;
  const keep = t.launch.keepWorkingCapital ? Math.min(cash + aside, keptAtLaunch(cfg, [spent])) : 0;
  const goals = book.enabled ? milestones(cfg, ["haul25", "haul100", "onTime", "truck1", "year1"]) : [];
  return article({
    ...head,
    summary: "What it means that FD is a crypto token, what happens to your company on launch day, and what stays the same.",
    body: [
      p(`LANES is a crypto game. ${term("fd", "FD")}, the money every load pays, is its ${term("crypto-token")}, which is a kind of digital money that people can hold, buy and sell.`),
      p(`For the first ${num(year)} years of a world, FD is play money that you can only use in the game. At the end of year ${num(year)}, the token ${term("launch", "launches")}. From then on, companies can buy and sell FD for dollars.`),
      fromZero(
        [p(`Picture the tokens at an arcade. You win them, you spend them on the machines, and that's all they do. Then one day the arcade opens a counter where people can trade tokens for dollars. The machines still work the same way. But now the tokens have a price, and it's whatever the people at the counter agree on that day.`)],
        "The arcade token",
      ),

      h2("Before, during and after"),
      flow(
        [
          { label: "The beta", sub: `years 1 to ${num(year)}, play money` },
          { label: "Launch day", sub: `the end of year ${num(year)}`, tone: "accent" },
          { label: "After the launch", sub: "FD trades for dollars" },
        ],
        { caption: "Your company runs the whole way through." },
      ),
      p(`The beta is the time before the launch. Two things from it count on launch day: your ${term("miles", "Miles")} and your operating profit, which is what your freight and facilities brought in minus what they cost to run.`),

      h2("What happens on launch day", "launch-day"),
      steps(
        [
          `<b>Spare cash goes back to the game.</b> ${t.launch.keepWorkingCapital ? `You keep your working capital, which is ${fd(floor)} or what you paid the game to run your company in the last ${num(cfg.seasonClose.workingCapitalWeeks)} weeks, whichever is more. ${cfg.ledger.capitalNotSpending ? "Trucks, facilities and businesses you bought don't count, and neither does FD you paid to other companies." : "FD you paid to other companies doesn't count."}${cfg.cashReserve.enabled ? " Anything in the Reserve on your Money tab counts as cash that day." : ""} The rest ${to}.` : `All of it ${to}.`}`,
          ...(t.launch.keepWorkingCapital ? [`<b>The cash you keep becomes ${term("spend-only")}.</b> You can use it to run your company, but you can't sell it.`] : []),
          `<b>Stakes and bonds go too.</b> A stake or a bond is FD you've set aside as a promise. The ones you made in the beta go back to the game with the spare cash.${t.staking.enabled && !t.staking.lockDiscounts.enabled ? ` If your stake let you run more trucks, you have ${days(t.staking.graceDays)} to post a new one before the extra trucks park.${cfg.brokerage.enabled ? " A brokerage can't take new loads until its stake is back." : ""}` : ""}`,
          `<b>Factoring contracts end.</b> If a company was buying all your invoices, that stops, and shippers pay you on their usual terms.`,
          `<b>The airdrop is paid.</b> The game pays FD to the companies that hauled during the beta.`,
          ...(au.enabled ? [`<b>The opening auction closes.</b> The people who bid dollars in it get their FD.`] : []),
          `<b>The exchange opens.</b> That's where companies buy and sell FD from then on.`,
          ...(fees.enabled && fees.launchEndsBetaPaid ? [`<b>Fees you paid ahead in FD end.</b> That goes for an authority filing you paid for in FD, too. You'll need to file again before you can sell FD or add a truck past ${num(fees.includedTrucks)} (${link("the-weekly-fee-and-authority-fee", undefined, "the-authority-fee")}).`] : []),
        ],
      ),
      ...(t.launch.keepWorkingCapital
        ? [
            example({
              title: "One company's cash on launch day, with made-up figures",
              lines: [
                { say: `Cash`, fig: fd(cash) },
                ...(aside > 0 ? [{ say: `Set aside in the Reserve`, fig: fd(aside), op: "+" as const }] : []),
                { say: `Its working capital, which it keeps`, fig: fd(keep), op: "−" },
              ],
              result: { say: circles(cfg) ? `Goes back to the game's reserve` : `Is gone for good`, fig: fd(cash + aside - keep), op: "=" },
              note: `It paid the game ${fd(spent)} to run in the last ${num(cfg.seasonClose.workingCapitalWeeks)} weeks${spent < floor ? `, which is less than ${fd(floor)}, so it keeps ${fd(floor)}` : ""}. It can spend that ${fd(keep)}, but it can't sell it.`,
            }),
          ]
        : []),
      h3("What stays the same", "what-stays-the-same"),
      list([
        `Your trucks, trailers, yard and businesses are still yours.`,
        `Your drivers and staff stay.`,
        `Loads on the road keep going, and invoices still get paid.`,
        `What you owe on loans stays the same.`,
        `Your safety record and your reputation carry over.`,
      ]),

      h2("The airdrop", "the-airdrop"),
      p(`An ${term("airdrop")} is FD the game gives out to companies for what they've already done. On launch day, it gives out up to ${fd(a.fd)}. It's split two ways:`),
      stack(
        [
          { label: "By Miles", value: a.fd * a.weights.miles },
          { label: "By operating profit", value: a.fd * a.weights.profit },
        ],
        { unit: (x) => fd(x), caption: "What the launch airdrop is split by." },
      ),
      list([
        `<b>Your share</b> depends on how much of everyone's Miles and how much of everyone's operating profit are yours. ${link("miles", "Miles", "what-they-become")} has a worked example.`,
        `<b>The most one company can get</b> is ${share(a.capShare)}, or ${fd(a.fd * a.capShare)}. What's over that isn't paid to anyone.`,
        ...(cfg.brokerage.enabled ? [`<b>A carrier and a brokerage with the same owner</b> count as one company.`] : []),
        `<b>Who doesn't get any:</b> a company that's being liquidated on launch day, which means it's shut down and what it owns is being sold to pay what it owes, and a company whose ${term("authority")} is revoked.`,
      ]),
      ...(book.enabled
        ? [
            h3("Unlocking it", "unlocking-the-airdrop"),
            p(
              book.paidLocked
                ? `Your whole airdrop lands in your cash on launch day. You can sell ${share(book.atLaunch)} of it from the start. The rest is spend-only until you unlock it with milestones in the ${term("logbook", "Logbook")}, a list of things to do after the launch. Each one unlocks a set part of your airdrop. Here are a few:`
                : `${share(book.atLaunch)} of your airdrop is paid on launch day. The rest is paid as you reach milestones in the ${term("logbook", "Logbook")}, a list of things to do after the launch. Here are a few:`,
            ),
            table(
              ["Milestone, counted from launch day", "Unlocks"],
              goals.map((g) => [`${g.text[0]!.toUpperCase()}${g.text.slice(1)}`, pct(g.share, 1)]),
            ),
            p(`You have ${days(book.deadlineDays)} on the game's calendar, about ${num(Math.round((book.deadlineDays * cfg.time.realHoursPerGameDayLive) / 24))} real days. ${book.paidLocked ? "Whatever is still locked and unspent after that is burned, which means it's gone for good. If you've already spent some of it in the game, you don't owe it back." : "Whatever is left after that is never paid."}${later.length > 0 ? " If you get a later airdrop, the deadline moves to that one's." : ""}`),
          ]
        : [p(`${share(a.atLaunch)} of your airdrop is paid on launch day. The rest comes over ${num(a.unlockWeeks)} weeks, one slice for each week you handle at least ${num(a.loadsPerWeek)} loads. If you miss a week, you lose that week's slice.`)]),
      ...(later.length > 0
        ? [
            h3("Later airdrops", "later-airdrops"),
            p(`${later.length === 1 ? "One more airdrop follows" : `${num(later.length)} more airdrops follow`}, one at the end of each year after the launch. The most they can pay is ${later.map((x) => fd(x)).join(", then ")}. Each one counts only that year's Miles and operating profit. If FD's average price that year was lower than its price at the launch, the airdrop is smaller. It's never bigger.${book.enabled ? " It unlocks through the Logbook, too." : ""}`),
          ]
        : []),

      ...(au.enabled
        ? [
            h2("The opening auction", "the-opening-auction"),
            p(`Before the launch, anyone who runs a company can bid dollars for FD in the ${term("opening-auction")}. ${fd(au.trancheFd)} is for sale. All the bids are added up on launch day, and every bid buys FD at the same price: the dollars bid, divided by the FD for sale. Nobody knows that price until the bidding closes.${au.reservePriceUsd > 0 ? ` There's a lowest price, though. If the bids come in under it, less FD is sold.` : ""}`),
            list([
              `<b>The most one person can bid</b> is $${num(au.capUsd)}.`,
              `<b>You can't take a bid back.</b> The dollars leave your wallet when you place it.`,
              `<b>Where the dollars go:</b> ${au.poolShare >= 1 ? "all of them go" : `${pct(au.poolShare)} of them go`} into the exchange, for people to trade against.`,
              `<b>FD you buy in the auction</b> can be sold later, under the same rules as any other FD (${link("buying-and-selling-fd", undefined, "selling")}).`,
              `<b>You don't have to bid.</b> Your company launches the same way whether you do or not.`,
            ]),
          ]
        : []),

      h2("What the price can do", "what-the-price-can-do"),
      PRICE_FACTS,
      p(`These are the game's rules as they stand today. If they change before the launch, this page changes with them.`),
      TEST_WORLD,

      h2("Where it is in the game"),
      inLanes({ screen: "Money tab", control: "FD exchange" }, [p(`Before the launch, this card counts down the days and shows your Miles so far${au.enabled ? " and the opening auction" : ""}. After it, the card shows FD's price and how much you can sell.`)]),
      ...(book.enabled ? [inLanes({ screen: "More › Logbook" }, [p(`This screen has your airdrop, its milestones and its deadline once the token has launched.`)])] : []),
      julia(`I keep a calendar for launch day. It's mostly a list of people who will tell me they meant to file their paperwork earlier.`),

      h2("What it means for your decisions"),
      list([
        `<b>Miles and operating profit cross the launch. A pile of cash doesn't.</b> Neither does a big stake.`,
        `<b>Trucks, staff and businesses cross it whole.</b> So a company you've built up in the beta is still built up the day after.`,
        ...(book.enabled ? [`<b>The work goes on after the launch.</b> Most of an airdrop unlocks through loads hauled and time on the road after that day.`] : []),
        ...(fees.enabled ? [`<b>Check your filing after the launch.</b> You can't sell any FD until your authority is filed.`] : []),
      ]),
      h2("Common mistakes"),
      list([
        `Thinking the FD in your cash now is what you'll sell later. It's play money until the launch, and what you keep that day is spend-only.`,
        `Reading the FD exchange card's airdrop figure as a promise. It's a rough figure for today, and it changes with what everyone hauls.`,
      ]),
      h2("Read next"),
      list([`Before this: ${link("where-fd-goes")} and ${link("miles")}.`, `After this: ${link("buying-and-selling-fd")} and ${link("burned-fd-and-buybacks")}.`]),
    ],
  });
};
