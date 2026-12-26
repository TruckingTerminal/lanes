import type { EconomyConfig } from "@lanes/config";
import { FEES } from "../../../copy-fees.js";
import { usdCents } from "../../../copy-sale.js";
import { fdPay } from "../../../feeview.js";
import { aheadPrice, billDays, creditReach, feeFdSaid, feeSaid, weekBillUsd } from "../../feefacts.js";
import { article, days, example, fromZero, h2, inLanes, julia, link, list, num, p, pct, table, term } from "../../kit.js";

/**
 * X3, prepaying (engine fees.ts): weeks paid ahead (prepayFee, feePrepayRoom, prepayDiscount), the credit each bill draws
 * first (drawCredit), how far it reaches (feeCreditCover) and what the token's launch ends (feesAtLaunch,
 * launchEndsBetaPaid). Prices and reaches: wiki/feefacts.ts, from the page's prepayPrice and the engine's getters.
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.token.fees;
  const pre = k.prepay;
  const head = {
    id: "prepaying",
    section: "money" as const,
    title: "Paying fees ahead",
    level: "game" as const,
  };
  if (!k.enabled || !pre.enabled)
    return article({
      ...head,
      summary: k.enabled ? "This world doesn't take weeks of the company fee ahead." : "Nothing to pay ahead here: this world has the company fees switched off.",
      body: [
        k.enabled
          ? p(`This world doesn't take weeks of the fee ahead: each bill is paid as it falls due (${link("the-weekly-fee-and-authority-fee")}).`)
          : p(`In this world the company fees are switched off, so there are no weeks to pay ahead.`),
        p(`Where paying ahead is open, a carrier buys whole weeks of the weekly fee in advance, and each bill is drawn from that credit before anything else.`),
      ],
    });
  const wd = billDays(cfg);
  const from = Math.max(1, pre.discountFromWeeks);
  const off = pct(pre.discountPct / 100);
  const n = k.includedTrucks;
  const picks = [...new Set([1, Math.max(1, from - 1), from, 2 * from, pre.maxWeeks])].filter((x) => x <= pre.maxWeeks).sort((a, b) => a - b);
  // The example: the weeks that first take the discount, bought by a small carrier that then grows.
  const buy = aheadPrice(cfg, n, from);
  const grown = n + 4;
  const same = creditReach(cfg, buy.faceUsd, n);
  const more = creditReach(cfg, buy.faceUsd, grown);
  const bill = weekBillUsd(cfg, n);
  const billGrown = weekBillUsd(cfg, grown);
  return article({
    ...head,
    summary: `Buying weeks of the company fee in advance: how many, what comes off, how far the credit reaches when your fleet grows, and what ends it.`,
    body: [
      p(`The ${term("weekly-fee")} can be paid before it falls due, in whole weeks, up to ${num(pre.maxWeeks)} of them. The weeks sit in your account as ${term("fee-credit", "credit")}, and each bill draws on it before it touches your cash. While the credit lasts, a thin week at the bank can't stop your trucks over a fee.`),
      fromZero(
        [p(`It works like a punch card at a coffee shop. You pay for several cups today, a little cheaper than one at a time, and each visit punches the card. The shop won't buy the card back, so you buy the cups you'll drink.`)],
        "The punch card",
      ),

      h2("What it costs"),
      p(`Each week ahead is priced at <b>today's</b> bill: the trucks you have in service at this moment. Pay for ${num(from)} weeks or more in one press and ${off} comes off the lot. Fewer than ${num(from)} go at the full price.`),
      table(
        ["Weeks at once", "Worth", "You pay", "In FD today"],
        picks.map((x) => {
          const q = aheadPrice(cfg, n, x);
          return [num(x), usdCents(q.faceUsd), `${usdCents(q.usd)}${q.off ? ` (${off} off)` : ""}`, `${fdPay(q.fd)} FD`];
        }),
        `For a company of up to ${num(n)} trucks.`,
      ),
      p(`The discount goes by how many weeks one press buys, not by how many you hold.`),
      ...(k.payIn === "fd" ? [p(`It's paid in FD, all of it from the company's cash. Your wallet's dollars don't pay for weeks ahead.`)] : []),

      h2("What you're holding", "what-youre-holding"),
      list([
        `<b>Credit is kept in dollars, at full value.</b> The weeks you got ${off} off still count as whole weeks. If the price of an FD moves after the token launches, your credit doesn't.`,
        `<b>You may hold up to ${num(pre.maxWeeks)} weeks of it,</b> counted at today's bill. With that much in hand, the button waits until a bill has drawn some down.`,
        `<b>It isn't refunded.</b> It pays weekly bills and nothing else: not the ${term("authority-fee")}, and not a way back.`,
        `<b>A bill that's due comes first.</b> While one is unpaid you can't pay ahead; pay it, and paying ahead opens again.`,
      ]),

      h2("How far it reaches", "how-far-it-reaches"),
      p(`Two different counts are at work, and the difference catches people out. You <b>buy</b> weeks at the trucks you have today. Each bill then <b>charges</b> for the most trucks you ran that week (${link("the-weekly-fee-and-authority-fee", undefined, "which-trucks-count")}). Grow, and the same credit covers fewer weeks. Shrink, and it covers more.`),
      example({
        title: `${num(from)} weeks bought with ${num(n)} trucks`,
        lines: [
          { say: `${num(from)} weeks at ${usdCents(bill)}`, fig: usdCents(buy.faceUsd) },
          { say: `Less ${off}`, fig: usdCents(buy.faceUsd - buy.usd), op: "−" },
        ],
        result: { say: `Paid today: ${fdPay(buy.fd)} FD, for ${usdCents(buy.faceUsd)} of credit`, fig: usdCents(buy.usd), op: "=" },
        note: `Stay at ${num(n)} trucks and it pays ${num(same.bills)} bills. Grow to ${num(grown)} the next day and a week costs ${usdCents(billGrown)}: the credit pays ${num(more.bills)} bills in full, and leaves ${feeSaid(cfg, more.shortUsd)} of the one after to your cash.`,
      }),
      p(`What credit doesn't cover is an ordinary bill. The company's cash pays the rest at that midnight, all of it or nothing, or it waits for your press if you've switched that off (${link("the-weekly-fee-and-authority-fee", "how a bill pays itself", "how-a-bill-pays-itself")}).`),

      h2("What ends it", "what-ends-it"),
      list([
        ...(k.launchEndsBetaPaid
          ? [`<b>The token's launch.</b> Credit paid in FD before the launch ends with it, at the end of the world's year ${num(cfg.token.betaYears)}, before that night's bill is drawn. Near that day, buy only the weeks you'll use before it. The button's question says so too.`]
          : []),
        `<b>A closing.</b> A company can only close for unpaid fees when its credit has run out, so there's none left to lose. But a company that's ${link("going-broke", "wound up for its debts")} keeps what it holds: the credit waits for the restart and pays the bills after it.`,
      ]),
      p(`A company being wound up may still pay weeks ahead, in FD from its owner's brokerage. One that's barred for good may not: no bill will ever come to use them.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Money tab", control: `${FEES.cardTitle} › ${FEES.seeFees} › ${FEES.aheadHead}` }, [
        p(`Pick the weeks, and the price shows in dollars and FD before anything is paid. The button asks once, and says how far the credit will then reach. <b>${FEES.creditHead}</b>, just above it, always says how much you have and which bills it covers.`),
      ]),
      inLanes({ screen: "Any screen", control: "the band at the top" }, [p(`When a bill is close, the band can pay a week ahead on the spot.`)]),
      julia(`I like credit for one reason: it does its work while you're asleep, on holiday, or arguing with a dock.`),

      h2("What it means for your decisions"),
      list([
        `<b>Buy it for the calm, then for the ${off}.</b> The saving on ${num(from)} weeks for a small company is ${feeFdSaid(cfg, buy.faceUsd - buy.usd)}. Not being stopped while you're away is worth more than that.`,
        `<b>Going away?</b> Count the bills that fall while you're gone, one every ${days(wd)} of game time, and hold credit for each. Your cash can still pay them, but credit doesn't depend on how the week went.`,
        `<b>About to grow?</b> Look at <b>${FEES.creditHead}</b> again once the new trucks arrive. It will cover fewer weeks than it did.`,
        `<b>Short of cash?</b> Then don't. FD in credit can't buy fuel.`,
      ]),
      h2("Common mistakes"),
      list([
        `Reading "${num(from)} weeks" as a promise. It's ${usdCents(buy.faceUsd)}, and your fleet decides how many weeks that is.`,
        `Buying ${num(from)} weeks one at a time and looking for the discount.`,
        ...(k.launchEndsBetaPaid ? [`Holding ${num(pre.maxWeeks)} weeks on the eve of the launch.`] : []),
      ]),
      h2("Read next"),
      list([`Before this: ${link("the-weekly-fee-and-authority-fee")}.`, `After this: ${link("when-a-fee-goes-unpaid")}.`, `Related: ${link("the-token")}, for what else the launch changes.`]),
    ],
  });
};
