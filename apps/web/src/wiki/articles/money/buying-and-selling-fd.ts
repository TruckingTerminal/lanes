import type { EconomyConfig } from "@lanes/config";
import { SALE } from "../../../copy-sale.js";
import { article, days, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, steps, term } from "../../kit.js";
import { buyLaunchFee, dayLimitShare, launchYear, normalSaleRate, points, PRICE_FACTS, saleMeetsLaunch, share, TEST_WORLD, waitSaid } from "../../tokenfacts.js";

/**
 * X8, buying and selling FD on the game's exchange after the launch (engine token.ts buyFd, sellFd, settleSale, dailyBridge,
 * sellLimitShare, frequencyFee, launchTaxRate, priceBand; fees.ts feeFree and feeBridgeHeld). The allowance and the haulers'
 * pot are X7's. Rates: wiki/tokenfacts.ts.
 */
export default (cfg: EconomyConfig) => {
  const t = cfg.token;
  const ex = t.exchange;
  const br = t.bridge;
  const allow = ex.allowance.enabled;
  const fees = t.fees.enabled;
  const head = { id: "buying-and-selling-fd", section: "money" as const, title: "Buying and selling FD", level: "game" as const };
  if (!t.enabled)
    return article({
      ...head,
      summary: "This world doesn't have a token launch, so FD can't be bought or sold for dollars here.",
      body: [p(`Nobody can buy or sell ${term("fd")} for dollars in this world, because its token never launches. You use FD to run your company.`), list([`Related: ${link("the-token")} and ${link("where-fd-goes")}.`])],
    });
  const year = launchYear(cfg);
  const fl = ex.fallingLimit;
  const fq = ex.frequency;
  const shared = ex.sellLimitPer === "person"; // a carrier and its owner's brokerage sell under one daily limit
  const tax = ex.launchTax.enabled && !allow ? ex.launchTax : null;
  const top = Math.max(ex.sellFeePct, ex.allowance.penaltyPct);
  const buyFee0 = buyLaunchFee(cfg, 0);
  // The sale of the example: the pool and the amounts are made up.
  const pool = 2_000_000;
  const sale = 30_000;
  const room = pool * dayLimitShare(cfg);
  const first = room > 0 ? Math.min(sale, room) : sale;
  const rate = normalSaleRate(cfg, first, pool);
  const fee = first * rate;
  const dip = 0.8;
  return article({
    ...head,
    summary: "How companies buy and sell FD for dollars after the token's launch, what a sale costs, how long it takes, and what limits it.",
    body: [
      p(`After the token's launch, companies can trade ${term("fd")}, the game's ${term("crypto-token")}, for dollars on an ${term("exchange", "exchange")} inside the game. Before the launch, at the end of the world's year ${num(year)}, nobody can.`),
      p(`Buying is quick. Selling is slower, and it has a fee and limits. You never have to do either one to run your company.`),
      fromZero(
        [p(`Think of the money counter at an airport. It keeps a drawer of dollars and a drawer of another currency. When people hand in a lot of that currency, its drawer fills up, the dollar drawer empties, and the next person gets fewer dollars. When people buy it, the price goes the other way. FD's exchange works like those two drawers, which together are called a pool. Nobody at the counter decides the price.`)],
        "Two drawers",
      ),

      h2("Buying FD", "buying"),
      p(`Type an amount of dollars and press <b>Buy FD with $</b>. The FD lands in your company's cash right away. ${share(ex.buyFeePct)} of your dollars goes to the game's treasury as a fee.${buyFee0 > 0 ? ` For the first ${days(ex.launchFee.days)} after the launch, that fee is higher. It starts at ${share(buyFee0)} and drops each day.` : ""}`),

      h2("Selling FD", "selling"),
      ...(br.enabled
        ? [
            flow(
              [
                { label: "You ask to sell", sub: "the FD is set aside" },
                { label: "It waits", sub: `${num(br.delayDays.start)} days, later ${num(br.delayDays.end)}`, tone: "warn" },
                { label: "It's sold", sub: "at that day's price" },
                { label: "You get dollars", sub: "after the fee", tone: "good" },
              ],
              { caption: "What happens to a sale of FD." },
            ),
          ]
        : []),
      steps([
        ...(fees ? [`<b>File your authority.</b> A company can't sell until it has (${link("the-weekly-fee-and-authority-fee", undefined, "the-authority-fee")}).`] : []),
        `<b>Check what you can sell.</b> ${term("spend-only", "Spend-only")} FD doesn't count. That's the working capital you kept at the launch, the part of an airdrop you haven't unlocked${t.lockGrants ? ", and the starting money of a company founded after the launch" : ""}.`,
        `<b>Ask to sell.</b> ${br.enabled ? `Press <b>Withdraw FD (a sale)</b>. The FD leaves your cash and waits in line. This line is called the ${term("bridge", "bridge")}. You wait ${waitSaid(cfg)}. These are days on the game's calendar.` : "The sale goes through right away."}`,
        ...(br.enabled ? [`<b>It sells.</b> The game sells it when the wait is over, at the price and the fee of <i>that</i> day, not the day you asked. The day's limits can hold part of it back a while longer.`] : []),
      ]),
      ...(br.enabled && br.cancelBurn > 0 ? [p(`You can change your mind while a sale is waiting. Taking it back takes back every sale you have waiting. ${share(br.cancelBurn)} of that FD is ${term("burn", "burned")}, and the rest goes back to your cash.`)] : []),
      ...(fees ? [p(`If you have a fee that's due and unpaid, your sales stop moving until you pay it. If the company is closed over it, you lose them (${link("when-a-fee-goes-unpaid", undefined, "what-is-forfeited")}).`)] : []),

      h2("What a sale costs", "what-a-sale-costs"),
      list([
        `<b>The normal fee</b> starts at ${share(ex.sellFeePct)}. It's higher for a big sale, because a big sale moves the price more${fq.enabled ? `, and it's higher if you sell often. You can sell on ${num(fq.freeSellDays)} days out of any ${num(fq.windowDays)} without paying more. Each selling day after that adds ${points(fq.perSellDay)}, up to ${num(fq.maxExtra * 100)}. The days that count are the ones your FD is sold on, so a big sale spread over several days uses up several of them` : ""}. The normal fee is never more than ${share(ex.sellFeeMax)}, and all of it is burned.`,
        ...(allow ? [`<b>Your allowance</b> is how much FD you can sell at the normal fee. You earn it with loaded miles. Anything past it is charged ${share(top)}. The part you'd have paid as the normal fee is burned, and the rest goes to the ${term("haulers-pot", "haulers' pot")}, which pays it out to the carriers that are hauling (${link("selling-fd-and-the-allowance")}).`] : []),
        ...(tax ? [`<b>The early-sale tax</b> takes the place of the normal fee for as long as the tax is higher. It starts at ${share(tax.startPct)} on launch day and falls a little each day, to ${share(ex.sellFeePct)} after ${days(tax.days)}. All of it is burned.${tax.boughtExempt ? " FD you bought on the exchange doesn't pay it." : ""}`] : []),
        ...(saleMeetsLaunch(cfg) ? [`<b>The launch fee</b> is the least any sale pays in the first ${days(ex.launchFee.days)}. It starts at ${share(ex.launchFee.startPct)} and drops each day.`] : []),
      ]),

      h2("The daily limits", "the-daily-limits"),
      list([
        ...(ex.dailySellShareOfPool > 0
          ? [
              shared
                ? `<b>For one person:</b> ${share(ex.dailySellShareOfPool)} of the FD in the exchange's pool a day. If you have a carrier and a brokerage, the two share that limit.`
                : `<b>For one company:</b> ${share(ex.dailySellShareOfPool)} of the FD in the exchange's pool a day.`,
            ]
          : []),
        ...(fl.enabled && ex.dailySellShareOfPool > 0
          ? [`<b>When the price is falling:</b> if today's price is lower than its average over the last ${num(fl.lookbackDays)} days, that limit shrinks. At ${pct(1 - dip)} below the average, for example, it's ${pct(dayLimitShare(cfg, dip), 2)} of the pool. It never shrinks to less than ${pct(ex.dailySellShareOfPool * fl.minShare, 2)}.`]
          : []),
        ...(br.enabled ? [`<b>For the whole game:</b> ${share(br.dailyOutflowShareOfPool)} of the pool a day, for everyone's sales together.`] : []),
        ...(ex.priceBand.enabled ? [`<b>For the price:</b> for the first ${days(ex.priceBand.days)} after the launch, trades can't move it more than ${share(ex.priceBand.pct)} up or down from where the day started.`] : []),
      ]),
      p(`A sale that hits a limit isn't lost. What fits is sold, and the rest waits for the next day.`),
      example({
        title: `Selling ${fd(sale)} into a pool of ${fd(pool)}`,
        lines: [
          { say: room > 0 ? `The most one ${shared ? "person" : "company"} can sell that day` : `The sale`, fig: fd(first) },
          { say: `The normal fee on it, ${pct(rate, 1)}`, fig: fd(fee), op: "−" },
        ],
        result: { say: `Goes on the market the first day`, fig: fd(first - fee), op: "=" },
        note: `${sale > first ? `The other ${fd(sale - first)} waits for the next day. ` : ""}The ${fd(fee)} fee is burned. The pool and the sale are made up, and the example leaves out ${allow ? "FD sold beyond an allowance" : tax ? "the early-sale tax" : "how often you sell"}.`,
      }),

      h2("What the price can do", "what-the-price-can-do"),
      PRICE_FACTS,
      ...(br.enabled ? [p(`A sale waits before it goes through, so you won't know its price when you ask for it. It can be lower than what you see that day.`)] : []),
      TEST_WORLD,

      h2("Where it is in the game"),
      inLanes({ screen: "Money tab", control: "FD exchange" }, [
        p(`<b>Sellable FD</b> shows how much you can sell and how much is locked. When you type an amount to sell, the card shows the fee before you press anything.${allow ? ` <b>${SALE.allowRow}</b> shows how much fits at the normal fee.` : ""}`),
      ]),
      julia(`Read the numbers before you press the button. I do, every time.`),

      h2("What it means for your decisions"),
      list([
        `<b>Keep enough cash to run.</b> FD you've put up for sale can't pay for fuel or wages while it waits.`,
        ...(br.enabled ? [`<b>Don't count on a sale to pay a bill that's due soon.</b> It takes ${days(br.delayDays.end)} at the very least.`] : []),
        `<b>Read the quote.</b> It shows the fee on the exact amount you typed.`,
        `<b>Spending in the game has no fee like this one.</b> The FD you use to run your company never goes through the exchange.`,
      ]),
      h2("Read next"),
      list([`Before this: ${link("the-token")}.`, `After this: ${allow ? `${link("selling-fd-and-the-allowance")} and ` : ""}${link("burned-fd-and-buybacks")}.`]),
    ],
  });
};
