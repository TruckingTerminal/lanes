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
      summary: k.enabled ? "In this world, you can't pay the company fee ahead." : "There's nothing to pay ahead here, because this world has the company fees switched off.",
      body: [
        k.enabled
          ? p(`In this world, you can't pay weeks of the fee ahead. Each bill is paid when it's due (${link("the-weekly-fee-and-authority-fee")}).`)
          : p(`The company fees are switched off in this world, so there are no weeks to pay ahead.`),
        p(`In a world where you can pay ahead, a carrier buys whole weeks of the weekly fee in advance. Each bill then uses up that credit before it takes anything else.`),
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
    summary: `How to pay weeks of the company fee in advance: how many you can buy, how much you save, how long the credit lasts when your fleet grows, and what ends it.`,
    body: [
      p(`You can pay the ${term("weekly-fee")} before it's due, in whole weeks, up to ${num(pre.maxWeeks)} of them. The weeks sit in your account as ${term("fee-credit", "credit")}, and each bill uses the credit before it touches your cash. As long as the credit lasts, a week when you're low on cash can't stop your trucks over a fee.`),
      fromZero(
        [p(`It works like a punch card at a coffee shop. You pay for several cups today, a little cheaper than buying them one at a time, and you get a punch each visit. The shop won't buy the card back, so only pay for as many cups as you'll drink.`)],
        "The punch card",
      ),

      h2("What it costs"),
      p(`Each week you buy ahead is priced at <b>today's</b> bill, based on the trucks you have in service right now. If you pay for ${num(from)} weeks or more at once, ${off} comes off the total. If you buy fewer than ${num(from)}, you pay full price.`),
      table(
        ["Weeks at once", "Worth", "You pay", "In FD today"],
        picks.map((x) => {
          const q = aheadPrice(cfg, n, x);
          return [num(x), usdCents(q.faceUsd), `${usdCents(q.usd)}${q.off ? ` (${off} off)` : ""}`, `${fdPay(q.fd)} FD`];
        }),
        `For a company of up to ${num(n)} trucks.`,
      ),
      p(`The discount depends on how many weeks you buy at one time, not on how many you already have.`),
      ...(k.payIn === "fd" ? [p(`You pay in FD, and all of it comes from the company's cash. You can't use the dollars in your wallet to pay for weeks ahead.`)] : []),

      h2("What you're holding", "what-youre-holding"),
      list([
        `<b>Credit is kept in dollars, at full value.</b> The weeks you got at ${off} off still count as whole weeks. If the price of an FD changes after the token launches, your credit doesn't.`,
        `<b>You can have up to ${num(pre.maxWeeks)} weeks of it,</b> counted at today's bill. When you're at the limit, you can't buy more until a bill has used some up.`,
        `<b>You can't get it refunded.</b> It pays weekly bills and nothing else. It won't pay the ${term("authority-fee")}, and it won't pay to bring a closed company back.`,
        `<b>A bill that's due comes first.</b> You can't pay ahead while a bill is unpaid. Pay the bill, and you can pay ahead again.`,
      ]),

      h2("How far it reaches", "how-far-it-reaches"),
      p(`There are two different counts here, and mixing them up catches people out. When you <b>buy</b> weeks, the price is based on the trucks you have today. When each bill comes, it <b>charges</b> you for the most trucks you had that week (${link("the-weekly-fee-and-authority-fee", undefined, "which-trucks-count")}). If you grow, the same credit covers fewer weeks. If you shrink, it covers more.`),
      example({
        title: `${num(from)} weeks bought with ${num(n)} trucks`,
        lines: [
          { say: `${num(from)} weeks at ${usdCents(bill)}`, fig: usdCents(buy.faceUsd) },
          { say: `Minus ${off}`, fig: usdCents(buy.faceUsd - buy.usd), op: "−" },
        ],
        result: { say: `Paid today: ${fdPay(buy.fd)} FD, for ${usdCents(buy.faceUsd)} of credit`, fig: usdCents(buy.usd), op: "=" },
        note: `If you stay at ${num(n)} trucks, it pays ${num(same.bills)} bills. If you grow to ${num(grown)} the next day, a week costs ${usdCents(billGrown)}. Then the credit pays ${num(more.bills)} bills in full, and leaves ${feeSaid(cfg, more.shortUsd)} of the next one for your cash to pay.`,
      }),
      p(`Whatever your credit doesn't cover is an ordinary bill. The company's cash pays the rest at the midnight the bill is due, either all of it or none of it. If you've switched off paying bills from cash, the bill waits until you press the button to pay it (${link("the-weekly-fee-and-authority-fee", "how a bill pays itself", "how-a-bill-pays-itself")}).`),

      h2("What ends it", "what-ends-it"),
      list([
        ...(k.launchEndsBetaPaid
          ? [`<b>The token's launch.</b> The token launches at the end of the world's year ${num(cfg.token.betaYears)}. Any credit you paid for in FD before then ends that night, before the night's bill uses it. As that day gets close, buy only the weeks you'll use before it. The game reminds you of this when it asks you to confirm.`]
          : []),
        `<b>A closing.</b> A company can only close for unpaid fees after its credit has run out, so there's none left to lose. A company that's ${link("going-broke", "liquidated for its debts")} (shut down and sold off to pay them) keeps the credit it has. The credit waits for the restart, then pays the bills after it.`,
      ]),
      p(`If your company is being liquidated, you can still pay weeks ahead, in FD from your brokerage. If it's barred for good, you can't, because it will never have another bill to use them on.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Money tab", control: `${FEES.cardTitle} › ${FEES.seeFees} › ${FEES.aheadHead}` }, [
        p(`Pick how many weeks you want, and you'll see the price in dollars and FD before you pay anything. The game asks you to confirm once, and tells you how long the credit will then last. <b>${FEES.creditHead}</b>, just above the button, always says how much credit you have and which bills it covers.`),
      ]),
      inLanes({ screen: "Any screen", control: "the banner at the top" }, [p(`When a bill is coming up, you can pay a week ahead right from the banner.`)]),
      julia(`I like credit for one reason: it does its job while you're asleep, on vacation, or arguing with a dock.`),

      h2("What it means for your decisions"),
      list([
        `<b>Buy it for the peace of mind first, then for the ${off} off.</b> On ${num(from)} weeks, a small company saves ${feeFdSaid(cfg, buy.faceUsd - buy.usd)}. Knowing your company won't be stopped while you're away is worth more than that.`,
        `<b>Going away?</b> Count the bills that will come due while you're gone, one every ${days(wd)} of game time, and have enough credit for all of them. Your cash can still pay them, but credit doesn't depend on how your week went.`,
        `<b>About to grow?</b> Check <b>${FEES.creditHead}</b> again once the new trucks arrive. Your credit will cover fewer weeks than it did.`,
        `<b>Short on cash?</b> Then don't pay ahead. FD you've turned into credit can't buy fuel.`,
      ]),
      h2("Common mistakes"),
      list([
        `Thinking of "${num(from)} weeks" as a guarantee. What you have is ${usdCents(buy.faceUsd)}, and the size of your fleet decides how many weeks that is.`,
        `Buying ${num(from)} weeks one at a time and expecting the discount.`,
        ...(k.launchEndsBetaPaid ? [`Having ${num(pre.maxWeeks)} weeks of credit the day before the launch.`] : []),
      ]),
      h2("Read next"),
      list([`Before this: ${link("the-weekly-fee-and-authority-fee")}.`, `After this: ${link("when-a-fee-goes-unpaid")}.`, `Related: ${link("the-token")}, for what else the launch changes.`]),
    ],
  });
};
