import type { EconomyConfig } from "@lanes/config";
import { FEES } from "../../../copy-fees.js";
import { SALE, usdCents } from "../../../copy-sale.js";
import { WIKI_SERVER } from "../../../copy-server.js";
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
      summary: "This world has both company fees switched off, so there's no weekly bill for running a company and no authority fee to pay.",
      body: [
        p(`The company fees are switched off in this world. No carrier pays a weekly fee or has an authority fee to file, and nothing here waits for either one.`),
        p(`In a world where they're on, each carrier run by a person pays a small bill every real week for its place in the world. It also pays one filing fee before it can run a bigger fleet or sell ${term("fd")}.`),
        p(`To see the costs you do have here, read ${link("the-weekly-bill")} and ${link("taxes-and-fees")}.`),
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
    summary: "What your carrier pays to run: a weekly bill based on the size of your fleet, and one authority fee that lets you grow and sell FD, plus when each one is due, how you pay it and where the money goes.",
    body: [
      p(`Every carrier run by a person pays a small bill once a real week, plus a filing fee when it wants to grow or sell ${term("fd")}. The fees are the same for everyone. They're priced in dollars, and today you pay them in FD.`),
      fromZero(
        [
          p(`Most real businesses have a bill that comes whether or not they worked that week, like the rent on the office or the phone plan. It's small next to payroll and fuel, and it hardly ever changes. But if you forget to pay it, it causes a lot more trouble than you'd expect from such a small bill.`),
          p(`The ${term("weekly-fee")} is that bill. The ${term("authority-fee")} is the other kind. It's paperwork you pay for once, when your business is ready for its next step.`),
        ],
        "The bill that always comes",
      ),

      h2("Who pays"),
      list([
        `<b>Your ${term("carrier")} pays.</b> Every carrier run by a person has a fee account from the day it's founded.`,
        `<b>Your brokerage doesn't get a bill.</b> It depends on your carrier. As long as your carrier is paid up, the brokerage works. If your carrier's bill is unpaid, the brokerage stops too.`,
        `<b>Nobody else.</b> The shippers the game runs don't pay fees${cfg.population.humansOnly?.enabled === true ? `, and neither do the ${term("stand-in", "stand-ins")} in a private test world` : ", and neither do the companies it runs"}.`,
      ]),

      h2("The weekly fee"),
      p(`The bill is ${feeSaid(cfg, k.weekUsd)} a week, and that covers up to ${num(n)} trucks. Each truck beyond that adds ${feeSaid(cfg, k.extraTruckUsd)}.`),
      p(`A week is ${days(wd)} of game time. In the shared world, that's ${days(realDays)} of real time. A private test world runs at its own speed, so there the bill follows the game's days, not your calendar.`),
      bars(
        [1, n, n + 2, n + 7, n + 17].map((t) => ({ label: `${num(t)} ${t === 1 ? "truck" : "trucks"}`, value: weekBillUsd(cfg, t) })),
        { unit: usdCents, caption: "One week's bill, by the most trucks you had in service that week." },
      ),
      h3("Which trucks count", "which-trucks-count"),
      p(`Each day of the week, the game counts the trucks you have in service when the day ends. The bill uses the <b>highest</b> of those counts. It doesn't matter if a truck is owned or leased, rolling, idle, parked or listed for sale. It counts until it has left the company. A truck that's still on order doesn't count.`),
      p(`So if you sell a truck halfway through the week, it's still in this week's bill. The next week's count starts over with the fleet you have when the bill comes.`),
      h3("When it's due", "when-it-falls-due"),
      p(`The bill is due at the end of the week, and it's for the week you just finished. If you founded your company today, you have nothing to pay in your first ${days(wd)}. The first bill comes at the midnight that ends them, and then you get one every ${days(wd)}.`),
      timeline(
        [
          { at: 0, label: "Founded: the first week starts" },
          { at: wd - notice, label: "The banner can appear", tone: "sun" },
          { at: wd, label: "The first bill", tone: "accent" },
          { at: 2 * wd, label: "The second" },
        ],
        { from: 0, to: 2 * wd, unit: (d) => `day ${num(d)}`, caption: "A new company's first two bills, in game days." },
      ),
      example({
        title: `A week when you had ${num(peak)} trucks at some point`,
        lines: [
          { say: `The base, for the first ${num(n)} trucks`, fig: usdCents(k.weekUsd) },
          { say: `${num(peak - n)} extra trucks, at ${usdCents(k.extraTruckUsd)} each`, fig: usdCents(weekBillUsd(cfg, peak) - k.weekUsd), op: "+" },
        ],
        result: { say: `The bill, ${feeFdSaid(cfg, weekBillUsd(cfg, peak))} at today's price`, fig: usdCents(weekBillUsd(cfg, peak)), op: "=" },
        note: `You'd pay the same bill whether you had all ${num(peak)} trucks the whole week or the last one was only there for a single day.`,
      }),
      p(`To give you a sense of scale, one load that takes a day to drive (${num(miles)} miles) out of an even market in a new world pays about ${fd(pay)} before its costs. The base bill is ${feeFdSaid(cfg, base)}, once every ${days(wd)}.`),

      h2("Priced in dollars, paid in FD", "dollars-and-fd"),
      p(`Fees are priced in dollars and ${k.payIn === "fd" ? "paid in FD" : "can be paid in FD"}. The game's screens show both, with the dollars first and the FD next to them, just like this page.`),
      p(`Until the token launches, the game counts one FD at ${feePriceSaid(cfg)} for a fee, so each dollar of a fee is ${feeFdSaid(cfg, 1)}. Every FD figure on this page uses that price. Once the token trades, the game uses that day's price on its own exchange. From then on, a fee stays the same in dollars, but the amount in FD changes. That's why a screen says "about" for a bill that hasn't come yet.`),
      p(`You can also pay a fee with FD that you're allowed to spend but not sell. ${globalThis.__LANES_SERVER__ ? WIKI_SERVER.feeMoney : "In a test world, both the FD and the dollars in your wallet are play money."}`),

      h2("How a bill pays itself", "how-a-bill-pays-itself"),
      p(`You don't have to press anything. The bill gets paid at the midnight when its due day begins, after the costs of the day that just ended. Here's the order:`),
      steps([
        `<b>Credit first.</b> If you've paid ahead, your ${term("fee-credit", "credit")} covers as much as it can (${link("prepaying")}).`,
        `<b>Then the company's cash.</b> Whatever's left is taken from your cash in FD, but only if the cash covers <b>all</b> of it. If you're even a little short, nothing is taken.`,
        `<b>Otherwise the bill is unpaid,</b> and your company stops until the bill is paid. ${link("when-a-fee-goes-unpaid")} explains everything about that.`,
      ]),
      p(`The game never takes a fee from your wallet's dollars or from the ${link("holding-cost-and-reserve", "Reserve")} on its own. ${cfg.cashReserve.settleDays === 1 ? "Money you take out of the Reserve reaches your cash as the next day begins, just before the fee, so ask for it by the day before the bill at the latest." : "If you keep money there, it has to be back in your cash before that midnight to count."}`),
      h3("The switch", "the-switch"),
      p(`The Fees page has a switch called <b>${FEES.cashSwitch}</b>. It starts out on. If you turn it off, only credit can pay a bill on its own. Any bill your credit doesn't cover goes unpaid at the midnight it's due, and your company is stopped until you press the button to pay it. You can't pay that bill early, because there's nothing to pay until it's due. What you can do is pay weeks ahead.`),
      p(`The switch is there for owners who need their cash for something else. It doesn't make the bill smaller, and the button takes money from the same cash first.`),

      h2("The banner", "the-notice"),
      p(`The Fees card on Money shows your next bill from your first day on. When the bill gets close, a banner appears at the top of the screen, but only if your credit won't cover it:`),
      table(
        ["Before the bill", "What the banner says"],
        [
          [`${days(notice)} (${days((notice * cfg.time.realHoursPerGameDayLive) / 24)} real in the shared world)`, `<b>${FEES.comingHead}</b>: the amount, the day, and whether the cash you have now covers it.`],
          [`${days(notice / 2)} (${days((notice * cfg.time.realHoursPerGameDayLive) / 48)} real)`, `The same, with the time left at the top.`],
        ],
      ),
      p(`If you don't have enough cash, the banner says how many FD you're short, and that the bill is all or nothing. A button next to it, <b>${FEES.bringMoney}</b>, shows you where you can get money of your own to cover it. If you have nothing to bring in, the button says <b>${FEES.findLoad}</b> instead.`),

      h2("The authority fee"),
      p(`A new carrier can haul for pay from its first hour. Two things have to wait until you file your authority on the Fees page:`),
      list([
        `<b>Having more than ${num(n)} trucks.</b> Trucks on order count toward the ${num(n)}. You can always swap the leased truck you started with for one of your own, and this limit never takes away a truck you already run.`,
        `<b>Selling FD.</b> Selling opens when the token launches, and your company needs a filed authority to do it (${link("selling-fd-and-the-allowance")}).`,
      ]),
      p(`Filing costs ${feeSaid(cfg, k.authorityUsd)} on your company's first day. It goes up ${pctOf(k.interestPctMonth)} a real month (${days(k.monthDays)} of game time), a little each day, until you file:`),
      table(
        ["Game days since you started", "The authority fee"],
        after.map((d) => [num(d), feeSaid(cfg, authorityUsd(cfg, d))]),
      ),
      p(`You pay the whole fee in FD, from the company's cash. If a weekly bill is due, you pay that at the same time. You can't undo a filing. Once you've filed, there's nothing more to pay for it while your company runs. If your company closes or is liquidated (shut down and sold off to pay what it owes), you'll have to file again.`),
      p(`Filing removes the ${num(n)}-truck limit and only that one. The rest of your ${term("truck-limit", "truck limit")} still applies. For example, you can only run ${num(noYard)} trucks without a yard (${link("fleet-scale")}).`),
      ...(k.launchEndsBetaPaid
        ? [
            h3("Filed before the token's launch", "filed-before-the-launch"),
            p(`The token launches at the end of the world's year ${num(year)}. If you pay for your filing in FD before then, it lifts the truck limit until the launch, and then it ends. After the launch you'll be asked for the fee again, and it starts over from launch day. So before the launch, file only if you want more trucks. You can't sell FD until then anyway.`),
            p(`If you haven't filed by the launch, you keep the fee you already have, with interest from your first day.`),
          ]
        : []),
      p(`Don't mix this up with the ${fd(permit)} permit. Every company pays that one from its starting grant and again each game year. It gives you an operating authority to haul under, and you can read about it in ${link("authority-insurance-tax")}.`),

      h2("Where a fee goes", "where-a-fee-goes"),
      p(`When you pay a fee in FD, ${pct(k.burnShare)} of it is burned, which means it's gone from the game for good. The studio holds the other ${pct(1 - k.burnShare)} and never sells it.`),
      p(`Dollars only come into it when you press the button to pay a bill that's already due, or to bring back a closed company. The button takes the company's FD first and the rest from your wallet. Of the part you pay in dollars, ${pct(k.burnShare)} goes into the pool the token opens with. After the launch, that share buys FD back and burns it instead. The other ${pct(1 - k.burnShare)} is the studio's revenue.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Money tab", control: `${FEES.cardTitle} › ${FEES.seeFees}` }, [
        p(`The card says when the next bill comes and how it will be paid. The page behind it has <b>${FEES.billHead}</b> with your trucks counted, <b>${FEES.dueHead}</b>, <b>${FEES.cashHead}</b> (the switch), <b>${FEES.creditHead}</b>, <b>${FEES.aheadHead}</b>, <b>${SALE.fileTitle}</b> with today's price on the button, <b>${FEES.whereHead}</b> and <b>${FEES.stepsHead}</b>.`),
      ]),
      inLanes({ screen: "Any screen", control: "the banner at the top" }, [p(`You'll only see it when a bill is close and your credit won't cover it, or when a bill is unpaid.`)]),
      julia(`I'll remind you about the bill before it's due, with the numbers spelled out. Keep ${feeFdSaid(cfg, base)} in your cash that night and we never have to talk about it again.`),

      h2("What it means for your decisions"),
      list([
        `<b>Leave some room at the end of the week.</b> The day's wages, fuel and other bills come out before the fee does. Cash that covers it at noon can fall short by midnight.`,
        `<b>Buy the truck after the bill, not before it.</b> If you empty your account on a truck the day before, your company can end up stopped even though it was doing fine.`,
        `<b>An idle truck isn't free.</b> After the first ${num(n)}, each one adds ${usdCents(k.extraTruckUsd)} a week on top of what the truck itself costs you.`,
        `<b>File when you need it.</b> Think about it when you're planning truck number ${num(n + 1)}, or when the token has launched and you want to sell.`,
      ]),
      h2("Common mistakes"),
      list([
        `Counting on paying part of it. Your cash covers all of the bill or none of it.`,
        `Counting the Reserve as cash. You have to take the money out first, and ${cfg.cashReserve.settleDays === 1 ? "it arrives as the next day begins" : `that takes ${days(cfg.cashReserve.settleDays)}`}.`,
        `Turning the switch off and forgetting about it. If you don't have credit, every bill then stops your company until you pay it yourself.`,
        `Expecting a truck you sell midweek to lower this week's bill. It lowers the next one.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("the-weekly-bill")}, for what the trucks themselves cost, and ${link("taxes-and-fees")}.`,
        `After this: ${link("prepaying")}, then ${link("when-a-fee-goes-unpaid")}.`,
        `Related: ${link("selling-fd-and-the-allowance")}, ${link("fleet-scale")}.`,
      ]),
    ],
  });
};
