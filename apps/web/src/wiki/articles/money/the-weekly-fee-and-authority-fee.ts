import type { EconomyConfig } from "@lanes/config";
import { FEES } from "../../../copy-fees.js";
import { SALE, usdCents } from "../../../copy-sale.js";
import { pctOf } from "../../../feeview.js";
import { authorityUsd, billDays, feeFd, feeFdSaid, feePriceSaid, feeSaid, noticeDays, weekBillUsd } from "../../feefacts.js";
import { article, bars, days, enginePay, example, fd, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, steps, table, term, timeline } from "../../kit.js";

/**
 * X1, the weekly fee and the authority fee (engine fees.ts): who pays (feePayer), the week's bill on its peak trucks
 * (feesDay, billParts), the price (feePriceUsd), how a bill is paid (drawCredit, payFromCash, set_fee_from_cash), the
 * notice (feeview.ts comingDays), filing (payFee's `file`, feeAuthority, feeTruckRefusal, token.ts sellFd, feesAtLaunch)
 * and where a fee goes (chargeFee, chargeUsd). Figures: wiki/feefacts.ts. With token.fees off the article says so and
 * stays short.
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.token.fees;
  const head = {
    id: "the-weekly-fee-and-authority-fee",
    section: "money" as const,
    title: "The weekly fee and the authority fee",
    level: "game" as const,
  };
  if (!k.enabled)
    return article({
      ...head,
      summary: "Two company fees that this world has switched off: no weekly bill for running a company, and no authority fee to file.",
      body: [
        p(`In this world the company fees are switched off. No carrier pays a weekly fee, no carrier has an authority fee to file, and nothing here waits for either.`),
        p(`Where they are on, each person's carrier pays a small bill every real week for its place in the world, and one filing fee before it runs a bigger fleet or sells ${term("fd")}.`),
        p(`The costs you do have here are in ${link("the-weekly-bill")} and ${link("taxes-and-fees")}.`),
      ],
    });
  const n = k.includedTrucks;
  const wd = billDays(cfg);
  const realDays = (wd * cfg.time.realHoursPerGameDayLive) / 24;
  const notice = noticeDays(cfg);
  const base = weekBillUsd(cfg, 1);
  const miles = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const pay = miles * enginePay(cfg).board({ miles }).ref;
  const year = cfg.token.betaYears;
  const noYard = cfg.token.catalogue.trucksWithoutYard;
  // The example's week: a fleet that runs a few trucks over, one of them for a single day.
  const peak = n + 4;
  const after = [0, k.monthDays, 2 * k.monthDays, 3 * k.monthDays];
  const permit = cfg.permits.carrierAuthorityFd;
  return article({
    ...head,
    summary: "What a person's carrier pays to run, a weekly bill by the size of its fleet and one authority fee to grow and to sell FD: when each falls due, how it's paid and where it goes.",
    body: [
      p(`Every carrier run by a person pays a small bill once a real week, and a filing fee when it wants to grow or sell ${term("fd")}. They're the same for everyone, they're written in dollars, and today they're paid in FD.`),
      fromZero(
        [
          p(`Most real businesses have a bill that comes whether or not they worked that week: the rent on the office, the plan for the phones. It's small beside the wages and the fuel, it hardly changes, and forgetting it causes trouble out of all proportion to its size.`),
          p(`The ${term("weekly-fee")} is that bill. The ${term("authority-fee")} is the other kind: paperwork you pay for once, when the business is ready for its next step.`),
        ],
        "The bill that always comes",
      ),

      h2("Who pays"),
      list([
        `<b>Your ${term("carrier")} pays.</b> Each person's carrier has its own account of fees, open from the day it's founded.`,
        `<b>Your brokerage has no bill of its own.</b> It goes by its carrier: when the carrier is paid up the brokerage works, and when the carrier's bill is unpaid the brokerage stops with it.`,
        `<b>Nobody else.</b> The shippers the game runs pay none${cfg.population.humansOnly?.enabled === true ? `, and neither do the ${term("stand-in", "stand-ins")} in a private test world` : ", and neither do the companies it runs"}.`,
      ]),

      h2("The weekly fee"),
      p(`The bill is ${feeSaid(cfg, k.weekUsd)} a week. That covers up to ${num(n)} trucks. Each truck beyond them adds ${feeSaid(cfg, k.extraTruckUsd)}.`),
      p(`The week is ${days(wd)} of game time. In the shared world that's ${days(realDays)} of real time; a private test world runs at its own speed, and there the bill follows the game's days, not your calendar.`),
      bars(
        [1, n, n + 2, n + 7, n + 17].map((t) => ({ label: `${num(t)} ${t === 1 ? "truck" : "trucks"}`, value: weekBillUsd(cfg, t) })),
        { unit: usdCents, caption: "One week's bill by the most trucks in service that week." },
      ),
      h3("Which trucks count", "which-trucks-count"),
      p(`The bill counts the <b>most</b> trucks you had in service at the end of any one day that week. Owned or leased, rolling, idle, parked or listed for sale: a truck counts until it has left the company. A truck still on order doesn't.`),
      p(`So a truck you sold halfway through the week is still in this week's bill. The next week starts its count again from the fleet you have when the bill falls.`),
      h3("When it falls due", "when-it-falls-due"),
      p(`At the end of the week, for the week just run. A company founded today has nothing to pay in its first ${days(wd)}; the first bill comes at the midnight that ends them, and one more every ${days(wd)} after that.`),
      timeline(
        [
          { at: 0, label: "Founded: the first week starts" },
          { at: wd - notice, label: "The notice may appear", tone: "sun" },
          { at: wd, label: "The first bill", tone: "accent" },
          { at: 2 * wd, label: "The second" },
        ],
        { from: 0, to: 2 * wd, unit: (d) => `day ${num(d)}`, caption: "A new company's first two bills, in game days." },
      ),
      example({
        title: `A week that touched ${num(peak)} trucks`,
        lines: [
          { say: `The base, for the first ${num(n)} trucks`, fig: usdCents(k.weekUsd) },
          { say: `${num(peak - n)} trucks over, at ${usdCents(k.extraTruckUsd)} each`, fig: usdCents(weekBillUsd(cfg, peak) - k.weekUsd), op: "+" },
        ],
        result: { say: `The bill, ${feeFdSaid(cfg, weekBillUsd(cfg, peak))} at today's price`, fig: usdCents(weekBillUsd(cfg, peak)), op: "=" },
        note: `It's the same bill whether all ${num(peak)} ran the whole week or the last one joined for a single day.`,
      }),
      p(`For scale: one load of a day's drive (${num(miles)} miles) out of an even market in a new world pays about ${fd(pay)} before its costs. The base bill is ${feeFdSaid(cfg, base)}, once in ${days(wd)}.`),

      h2("Dollars on the label, FD in the till", "dollars-and-fd"),
      p(`Fees are priced in dollars and ${k.payIn === "fd" ? "paid in FD" : "may be paid in FD"}. A screen shows both, the dollars first and the FD beside them, as this page does.`),
      p(`Until the token launches, the game counts one FD at ${feePriceSaid(cfg)} for a fee, so a dollar of fee is ${feeFdSaid(cfg, 1)}. Every FD figure on this page is at that price. Once the token trades, the price is the one in the game's own exchange that day. The dollars of a fee then stay put and its FD figure moves, which is why a screen says "about" for a bill still to come.`),
      p(`FD you can spend but not sell pays a fee like any other. In a test world, both the FD and the dollars in your wallet are play money.`),

      h2("How a bill pays itself", "how-a-bill-pays-itself"),
      p(`You don't have to press anything. At the midnight a bill falls due, after that day's other costs are paid:`),
      steps([
        `<b>Credit first.</b> Any ${term("fee-credit", "credit")} you've paid ahead covers what it can (${link("prepaying")}).`,
        `<b>Then the company's cash.</b> What credit leaves is taken from the cash in FD, if the cash covers <b>all</b> of it. If it's even a little short, nothing is taken.`,
        `<b>Otherwise the bill is unpaid,</b> and the company stops until it's paid. ${link("when-a-fee-goes-unpaid")} has the whole of that.`,
      ]),
      p(`Nothing is taken from your wallet's dollars by itself, and nothing from the ${link("holding-cost-and-reserve", "Reserve")}. ${cfg.cashReserve.settleDays === 1 ? "Money you take out of it reaches the cash as the next day begins, just before the fee, so the last day to ask for it is the day before the bill." : "Money kept there has to be back in the cash before that midnight to count."}`),
      h3("The switch", "the-switch"),
      p(`The Fees page has a switch, <b>${FEES.cashSwitch}</b>. It starts on. Turn it off and only credit pays a bill by itself. A bill beyond your credit then goes unpaid at its midnight, and the company is stopped until you press the button that pays it. There's no pressing it early, either: before the bill falls due there's nothing due to pay, except by paying weeks ahead.`),
      p(`It's there for an owner whose cash is spoken for. It doesn't lower the bill, and the button takes the same cash first.`),

      h2("The notice"),
      p(`The Fees card on Money names your next bill from your first day. Closer in, a band appears at the top of the screen, but only for a bill your credit won't cover:`),
      table(
        ["Before the bill", "What the band says"],
        [
          [`${days(notice)} (${days((notice * cfg.time.realHoursPerGameDayLive) / 24)} real in the shared world)`, `<b>${FEES.comingHead}</b>: the amount, the day, and whether your cash covers it as things stand.`],
          [`${days(notice / 2)} (${days((notice * cfg.time.realHoursPerGameDayLive) / 48)} real)`, `The same, headed by the time left.`],
        ],
      ),
      p(`If the cash is short, it says by how many FD, and that the bill is all or nothing. A button beside it, <b>${FEES.bringMoney}</b>, shows where your own money can come from; with nothing to bring in it's <b>${FEES.findLoad}</b> instead.`),

      h2("The authority fee"),
      p(`A new carrier hauls for pay from its first hour. Two things wait until it files its authority on the Fees page:`),
      list([
        `<b>More than ${num(n)} trucks.</b> Trucks on order count toward the ${num(n)}. Swapping the leased truck you started with for one of your own is always allowed, and no truck you already run is taken away.`,
        `<b>Selling FD.</b> Selling opens with the token's launch, and a company needs its authority filed to do it (${link("selling-fd-and-the-allowance")}).`,
      ]),
      p(`Filing costs ${feeSaid(cfg, k.authorityUsd)} on your company's first day. It grows ${pctOf(k.interestPctMonth)} a real month (${days(k.monthDays)} of game time), a little each day, until you file:`),
      table(
        ["Game days since your first", "The authority fee"],
        after.map((d) => [num(d), feeSaid(cfg, authorityUsd(cfg, d))]),
      ),
      p(`It's paid whole, in FD, from the company's cash, with any weekly bill that's due in the same press. It can't be undone. Once filed there's nothing more to pay for it while the company runs; after a closure or a wind-up it has to be filed again.`),
      p(`Filing lifts the ${num(n)}-truck limit and only that one. The rest of your ${term("truck-limit", "truck limit")} still stands: with no yard you may run ${num(noYard)} trucks (${link("fleet-scale")}).`),
      ...(k.launchEndsBetaPaid
        ? [
            h3("Filed before the token's launch", "filed-before-the-launch"),
            p(`The token launches at the end of the world's year ${num(year)}. A filing paid in FD before then lifts the truck limit until the launch and ends there. The fee is asked for again after it, counted afresh from the launch day. So before the launch, file for the trucks: nothing sells until then anyway.`),
            p(`A company that hasn't filed by the launch keeps the fee it has, with the interest from its first day.`),
          ]
        : []),
      p(`One thing it isn't: the ${fd(permit)} permit every company pays from its starting grant and again each game year. That one gives you an operating authority to haul under, and it's in ${link("authority-insurance-tax")}.`),

      h2("Where a fee goes", "where-a-fee-goes"),
      p(`Of a fee paid in FD, ${pct(k.burnShare)} is burned: gone from the game for good. The other ${pct(1 - k.burnShare)} is held by the studio, which never sells it.`),
      p(`Dollars come into it in one place: a bill already due, or the way back for a closed company, takes the company's FD first and the rest from your wallet when you press. Of that dollar part, ${pct(k.burnShare)} goes into the pool the token opens with (after the launch it buys FD back to burn instead) and ${pct(1 - k.burnShare)} is the studio's revenue.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Money tab", control: `${FEES.cardTitle} › ${FEES.seeFees}` }, [
        p(`The card says when the next bill comes and how it will be paid. The page behind it has <b>${FEES.billHead}</b> with its trucks counted, <b>${FEES.dueHead}</b>, <b>${FEES.cashHead}</b> (the switch), <b>${FEES.creditHead}</b>, <b>${FEES.aheadHead}</b>, <b>${SALE.fileTitle}</b> with today's price on its button, <b>${FEES.whereHead}</b> and <b>${FEES.stepsHead}</b>.`),
      ]),
      inLanes({ screen: "Any screen", control: "the band at the top" }, [p(`Only when a bill is close and your credit won't cover it, or when one is unpaid.`)]),
      julia(`I'll bring the bill up before it's due, in plain figures. You keep ${feeFdSaid(cfg, base)} in the cash that night and we never have to talk about it again.`),

      h2("What it means for your decisions"),
      list([
        `<b>Leave room at the week's end.</b> The day's wages, fuel and other bills come out before the fee does. Cash that covers it at noon can be short by midnight.`,
        `<b>Buy the truck after the bill, not before it.</b> A purchase that empties the account the day before can stop a company that was otherwise doing fine.`,
        `<b>An idle truck isn't free.</b> Beyond the first ${num(n)} it adds ${usdCents(k.extraTruckUsd)} a week, on top of its own costs.`,
        `<b>File when you need it.</b> The day to think about it is the day you plan truck number ${num(n + 1)}, or the token has launched and you want to sell.`,
      ]),
      h2("Common mistakes"),
      list([
        `Counting on part payment. The cash covers all of the bill or none of it.`,
        `Counting the Reserve as cash. It has to be taken out first, and ${cfg.cashReserve.settleDays === 1 ? "it lands as the next day begins" : `that takes ${days(cfg.cashReserve.settleDays)}`}.`,
        `Switching the cash off and forgetting. With no credit, every bill then stops the company until you press.`,
        `Expecting a mid-week sale to shrink this week's bill. It shrinks the next one.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("the-weekly-bill")}, the costs of the trucks themselves, and ${link("taxes-and-fees")}.`,
        `After this: ${link("prepaying")}, then ${link("when-a-fee-goes-unpaid")}.`,
        `Related: ${link("selling-fd-and-the-allowance")}, ${link("fleet-scale")}.`,
      ]),
    ],
  });
};
