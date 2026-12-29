import type { EconomyConfig } from "@lanes/config";
import { article, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, table, term } from "../../kit.js";
import { feeFd, feeSaid } from "../../feefacts.js";
import { circles, PRICE_FACTS, share } from "../../tokenfacts.js";

/**
 * X9, burned FD and buybacks (engine ledger.ts CIRCULAR_BURNS; settlement.ts; fees.ts chargeFee and chargeUsd; token.ts
 * weeklyToken, dailyBuyback, settleSale, cancelWithdrawal, chargeProfitTax and burnLockedAirdrop; items.ts and businesses.ts
 * for the catalog's split; staking.ts). The old weekly buyback auction (buyback.ts) is off and isn't spoken of.
 */
export default (cfg: EconomyConfig) => {
  const t = cfg.token;
  const f = t.fees;
  const settle = t.settlementFee?.enabled ? t.settlementFee.share : 0;
  const ring = circles(cfg);
  const cat = t.catalogue;
  const bb = t.treasury.buybackShare;
  const taxBurn = ring ? t.circular.taxBurnShare : 1;
  const head = { id: "burned-fd-and-buybacks", section: "money" as const, title: "Burned FD and buybacks", level: "game" as const };
  const pay = 1_500;
  const week = f.enabled ? feeFd(cfg, f.weekUsd) : 0;
  return article({
    ...head,
    summary: "What it means when FD is burned, which payments burn it, and how the game buys FD back to burn.",
    body: [
      p(`When ${term("fd")} is ${term("burn", "burned")}, it's taken out of the game for good. Nobody gets it${ring ? ", and nobody can make more to replace it, because all the FD there is was made on the world's first day" : ""}.`),
      p(`A few payments in the game burn part of what you pay.${t.enabled ? ` After the token's launch, the game also buys some FD on the exchange and burns that, which is called a ${term("buyback")}.` : ""}`),
      fromZero([p(`Say a town has a fixed number of parking tokens, and the meter shreds one out of every ten it takes in. The other nine go back to town hall, where people can get them again. The shredded one is gone, so the town has one token fewer than it did this morning.`)], "The parking meter"),

      h2("Burned or paid to the game", "burned-or-paid"),
      ring
        ? p(`Most of what you pay the game isn't burned. Fuel, wages, repairs and insurance go back to the ${term("game-reserve", "game's reserve")}, and it uses that FD to pay for more freight (${link("where-fd-goes")}). Burned FD doesn't go back anywhere.`)
        : p(`In this world, whatever you pay the game is gone for good, and the game makes new FD when its shippers pay for freight (${link("where-fd-goes")}).`),

      h2("What burns FD", "what-burns-fd"),
      table(
        ["When this happens", "What's burned"],
        [
          ...(settle > 0 ? [[`A carrier is paid for a load, or one company sells something to another`, `${share(settle)} of the pay or the price. This is the ${term("settlement-fee", "settlement fee")}. If the company that owes you is liquidated and never pays, the fee on what you lost comes back to you.`]] : []),
          ...(f.enabled ? [[`A company pays the weekly fee or the authority fee in FD`, `${share(f.burnShare)} of it`]] : []),
          ...(cat.enabled ? [[`A company buys a yard, an upgrade or a business from the game with FD${cfg.assets.enabled && cfg.businesses.enabled ? ", or its dealership stocks new trucks and trailers" : ""}`, `${share(cat.split.burn)} of the price`]] : []),
          ...(cfg.assets.expedite.enabled ? [[`A company pays the Dealer extra to get a new truck or trailer sooner`, `All of that fee`]] : []),
          ...(t.staking.enabled && t.staking.instantHaircut > 0 ? [[`A company takes FD out of its stake right away instead of waiting`, `${share(t.staking.instantHaircut)} of it`]] : []),
          ...(f.enabled ? [[`A company is closed for unpaid fees and loses what it has left`, `${share(f.forfeitBurnShare)} of it`]] : []),
          ...(t.enabled
            ? [
                [`After the launch, a company sells FD on the exchange`, `${t.exchange.launchTax.enabled && !t.exchange.allowance.enabled ? `The exchange's fee or the early-sale tax, whichever is higher` : `The exchange's normal fee, from ${share(t.exchange.sellFeePct)} up`} (${link("buying-and-selling-fd", undefined, "what-a-sale-costs")})`],
                ...(t.bridge.enabled && t.bridge.cancelBurn > 0 ? [[`A company takes back a sale that's still waiting`, `${share(t.bridge.cancelBurn)} of it`]] : []),
                ...(t.profitTaxRate > 0 && taxBurn > 0 ? [[`After the launch, a company's operating profit for a week is more than ${fd(t.profitTaxAllowanceFd)}`, `The profit tax: ${share(t.profitTaxRate)} of what's over that at first, and between ${share(t.taxStabilizer.range[0])} and ${share(t.taxStabilizer.range[1])} later on${taxBurn < 1 ? `. ${share(taxBurn)} of the tax is burned` : ""}`]] : []),
                ...(t.airdrop.logbook.enabled && t.airdrop.logbook.paidLocked ? [[`Part of an airdrop is still locked and unspent at its deadline, or when the company is liquidated`, `All of that part`]] : []),
              ]
            : []),
        ],
      ),
      ...(settle > 0 || f.enabled ? [example({
        title: settle > 0 && f.enabled ? "What two payments burn" : "What one payment burns",
        lines: [
          ...(settle > 0 ? [{ say: `A load that pays ${fd(pay)}: the settlement fee`, fig: fd(pay * settle) }] : []),
          ...(f.enabled ? [{ say: `The weekly fee, ${feeSaid(cfg, f.weekUsd)}: ${share(f.burnShare)} of it`, fig: fd(week * f.burnShare), ...(settle > 0 ? { op: "+" as const } : {}) }] : []),
        ],
        result: { say: `Burned`, fig: fd(pay * settle + week * f.burnShare), op: "=" },
        ...(f.enabled ? { note: `The studio holds the other ${fd(week * (1 - f.burnShare))} of the weekly fee and never sells it.` } : {}),
      })] : []),

      ...(t.enabled && bb > 0
        ? [
            h2("Buybacks", "buybacks"),
            p(`After the launch, the game takes in some dollars. One source is the fee people pay when they buy FD. The game spends part of those dollars on the same exchange everyone else uses, buys FD with them, and burns what it bought.`),
            flow(
              [
                { label: "Fees in dollars", sub: "paid to the game" },
                { label: "A share set aside", sub: "added up each week" },
                { label: "FD is bought", sub: "a little every day" },
                { label: "It's burned", sub: "gone for good", tone: "accent" },
              ],
              { caption: "How a buyback works." },
            ),
            list([
              `<b>From the exchange's fee on buying:</b> ${share(bb)} of it goes to buybacks.`,
              ...(f.enabled ? [`<b>From a company fee paid partly in dollars:</b> ${share(f.burnShare)} of the dollar part. Before the launch, that share goes into the exchange's pool for opening day instead (${link("the-weekly-fee-and-authority-fee", undefined, "where-a-fee-goes")}).`] : []),
              `<b>How fast:</b> the game adds up what's set aside each week and spends a seventh of it a day, at whatever FD's price is that day.`,
            ]),
            p(`A buyback is only as big as the fees that pay for it. In a week when nobody pays fees in dollars, there's nothing new to spend.`),
          ]
        : []),

      h2("What burning doesn't tell you", "what-it-doesnt-tell-you"),
      p(`Burning means there's less FD than there was. It doesn't tell you what FD's price will be.`),
      PRICE_FACTS,

      h2("Where it is in the game"),
      inLanes({ screen: "More › Economy", control: "Supply" }, [p(ring ? `<b>Gone for good since genesis</b> is all the FD burned since the world's first day. <b>All FD there is</b> shows what's left.` : `<b>In circulation</b> is the FD companies hold and trade.`)]),
      julia(`People ask me if we could just stop burning it. I tell them the same thing I tell them about the coffee. Some things you only get to use once.`),

      h2("What it means for your decisions"),
      list([
        ...(settle > 0 ? [`<b>Count the settlement fee in your price.</b> It comes out of every load, so your rate has to cover it.`] : []),
        ...(t.staking.enabled && t.staking.instantHaircut > 0 ? [`<b>Plan ahead when you take FD out of a stake.</b> Waiting doesn't burn any of it, and rushing burns ${share(t.staking.instantHaircut)} of it.`] : []),
        `<b>Don't run your company around the burn.</b> It happens to everyone's payments, and your own share of it is small next to fuel and wages.`,
      ]),
      h2("Read next"),
      list([`Before this: ${link("where-fd-goes")}.`, `After this: ${t.enabled ? link("buying-and-selling-fd") : link("getting-paid")}.`]),
    ],
  });
};
