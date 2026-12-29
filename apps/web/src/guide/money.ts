import type { EconomyConfig } from "@lanes/config";
import { type GuidePage, h, n, p, pct, see, table, ul } from "./util.js";
import { equipmentFinanceLends } from "./growth.js";
import { saleMeetsLaunchFee } from "../saleview.js";

const S = "Money";

/**
 * The airdrop as the config pays it (token.ts launchToken): with the logbook on (token.airdrop.logbook) the whole share at
 * once, `atLaunch` of it free and the rest spend-only (paidLocked), or only as the milestones are reached, and no early claim
 * (claimAirdropNow); with it off, weekly slices and a claim of the rest at a cut.
 */
function airdropLine(cfg: EconomyConfig): string {
  const a = cfg.token.airdrop;
  const lb = a.logbook;
  const pot = `<b>Airdrop:</b> up to ${n(a.fd)} FD, split ${pct(a.weights.miles)} by Miles and ${pct(a.weights.profit)} by operating profit during the beta. No company gets more than ${pct(a.capShare)}. A company that's being liquidated on launch day, or whose authority is still revoked that day, doesn't get any.`;
  if (!lb.enabled)
    return `${pot} ${pct(a.atLaunch)} unlocks at launch. The rest unlocks over ${a.unlockWeeks} weeks, a slice for each week you handle at least ${a.loadsPerWeek} loads. If you miss a week, you lose that week's slice. Or you can claim the rest right away for ${pct(1 - a.instantClaimHaircut)} of it.`;
  if (!lb.paidLocked) return `${pot} ${pct(lb.atLaunch)} of your share is paid at launch, and the rest only as you reach the Logbook's milestones. Whatever is left ${n(lb.deadlineDays)} game days after launch is never paid. There's no early claim.`;
  return `${pot} All of your share is paid into your cash at launch. You can sell ${pct(lb.atLaunch)} of it. You can only spend the rest in the game until the Logbook's milestones unlock it. Whatever is still locked and unspent ${n(lb.deadlineDays)} game days after launch is gone for good. There's no early claim.`;
}

/** What FD sold beyond the allowance is charged (allowance.ts allowanceRate): the penalty, or the exchange's fee where that is more. */
export const allowanceCharge = (cfg: EconomyConfig): number => Math.max(cfg.token.exchange.sellFeePct, cfg.token.exchange.allowance.penaltyPct);

/**
 * Buying and selling FD once the token trades (token.ts): the buy's fee (buyFeeRate); a sale's filing (sellFd, fees.ts
 * feeFree), its fee and what raises it (settleSale), the early-sale tax where the allowance doesn't take its place
 * (launchTaxRate); the bridge's wait (bridgeDelayDays, dailyBridge); and the allowance (allowance.ts allowanceRate).
 */
function exchangeLines(cfg: EconomyConfig): string[] {
  const { exchange: ex, bridge, fees } = cfg.token;
  const { launchFee, launchTax, allowance: a } = ex;
  const wait = bridge.delayDays;
  return [
    `<b>Buy</b> FD with dollars on the Money tab, for a ${pct(ex.buyFeePct)} fee.${launchFee.enabled ? ` For the first ${launchFee.days} game days after the launch, the fee is higher. It starts at ${pct(launchFee.startPct)} and drops each day.` : ""}`,
    `<b>Sell</b> unlocked FD there too${fees.enabled ? ", once you've filed your authority on the Fees page" : ""}. The exchange's fee starts at ${pct(ex.sellFeePct)} and goes up with the size of the sale${ex.frequency.enabled ? " and how often you sell" : ""}, to ${pct(ex.sellFeeMax)} at most. That fee is gone for good.${saleMeetsLaunchFee(cfg) ? ` For the first ${launchFee.days} game days after the launch, no sale pays less than a launch fee. It starts at ${pct(launchFee.startPct)} and drops each day.` : ""}${
      launchTax.enabled && !a.enabled
        ? ` For ${n(launchTax.days)} game days after the launch, an early-sale tax replaces that fee for as long as the tax is higher. It starts at ${pct(launchTax.startPct)} and falls to ${pct(ex.sellFeePct)}.${launchTax.boughtExempt ? " FD you bought on the exchange pays only the exchange's fee." : ""}`
        : ""
    }`,
    ...(bridge.enabled ? [`<b>The wait:</b> a sale you ask for on launch day clears after ${wait.start} game days. Over the next ${n(wait.overDays)} days, the wait drops to ${wait.end}. A sale pays the rates in effect the day it clears, and the daily limits can hold part of it longer.`] : []),
    ...(a.enabled
      ? [`<b>The allowance:</b> that fee covers FD up to your company's allowance, which you earn with the loaded miles you deliver${a.beforeLaunch > 0 ? "" : " after the launch"}. Any FD you sell beyond it is charged ${pct(allowanceCharge(cfg))}. The part that would have been the exchange's fee is gone for good, and the rest goes to the haulers' pot, which pays carriers by the loaded mile.`]
      : []),
  ];
}

/**
 * The opening auction (token.ts bidAuction, clearAuction), where it is on: with bids its clearing price is the launch price
 * and the pool opens at it, with the pool's share of the dollars bid.
 */
function auctionLines(cfg: EconomyConfig): string[] {
  const k = cfg.token.launch.auction;
  if (!k.enabled) return [];
  return [
    `<b>The opening auction</b> takes bids in dollars before the launch, at most $${n(k.capUsd)} a person, for up to ${n(k.trancheFd)} FD at one price for everyone. If there are bids, that price becomes the launch price instead, and the pool opens at it with ${k.poolShare >= 1 ? "" : `${pct(k.poolShare)} of `}the dollars bid on top of the season's.`,
  ];
}

export function moneyPages(cfg: EconomyConfig): GuidePage[] {
  const ins = cfg.insurance;
  const t = cfg.token;
  const m = cfg.miles;
  return [
    {
      id: "fd",
      section: S,
      title: "Where FD comes from and goes",
      html:
        p(`Freight Dollars (FD) are the game's money. Every time FD moves, it comes from somewhere and goes somewhere.`) +
        ul([
          `<b>In:</b> NPC shippers paying for freight, the NPC market buying facility goods, starting grants, and (after launch) FD bought with dollars.`,
          ...(cfg.token.circular.enabled
            ? [
                `<b>Back to the game's reserve:</b> fuel, wages, maintenance and repairs, insurance, yard rent, overhead, dispatcher pay, lease shares, the dealer, fines and judgments, board fees, the holding cost.`,
                `<b>Burned, gone for good:</b> ${cfg.token.settlementFee?.enabled ? "the settlement fee and " : ""}the profit tax after launch, among other things.`,
              ]
            : [`<b>Out, gone for good:</b> fuel, wages, maintenance and repairs, insurance, yard rent, overhead, dispatcher pay, lease shares, the dealer, fines and judgments, board fees${cfg.token.settlementFee?.enabled ? ", the settlement fee" : ""}, the holding cost, the profit tax after launch.`]),
          `<b>Between companies:</b> brokers and shippers paying carriers, used-truck sales, loans and deposits.`,
        ]) +
        p(`The Company tab's market report shows the freight cycle and rates. Stabilizers keep what the game takes back close to what it pays out (${see("cycle", "Booms, busts and stabilizers")}).`),
    },
    ...(cfg.token.payment.enabled
      ? [
          {
            id: "paid",
            section: S,
            title: "Getting paid",
            html: (() => {
              const k = cfg.token.payment;
              const fc = k.factoring.contract;
              const [lo, hi] = [fc.rateByTrucks[0]!, fc.rateByTrucks[fc.rateByTrucks.length - 1]!];
              return ul([
                ...(k.lessorPaysOnDelivery ? [`<b>On the lessor's truck</b> you're paid the day you deliver.`] : []),
                `<b>On a truck you own</b>, shippers and brokers pay you ${k.termsDays} days after delivery. The invoice waits under Money, and your bills keep coming in the meantime. Before you buy, have a month of costs in cash.`,
                `<b>Quick pay</b>: you get paid for each new load on delivery, minus ${pct(k.quickPayPct)}. There's no contract, and you can change back anytime. Invoices that are already open keep their dates.`,
                ...(k.cashNow.enabled ? [`<b>Cash now</b>: sell one open invoice for cash today. The fee is at least ${pct(k.cashNow.spotPct)} of it, and up to ${pct(k.cashNow.agingCap)} more as the invoice gets older.`] : []),
                ...(fc.enabled
                  ? [`<b>Factoring</b>: an outside company pays every invoice on delivery, ${fc.wholeFleet ? "for every truck you run, " : ""}for ${fc.months} game months, and you can't get out early. It keeps ${pct(lo[1])} of each load for a one-truck company, and that drops to ${(hi[1] * 100).toFixed(1)}% at ${hi[0]} trucks.${k.cashNow.enabled ? " Under a contract, cash now starts from the contract's rate instead." : ""}`]
                  : []),
              ]);
            })(),
          },
        ]
      : []),
    {
      id: "insurance",
      section: S,
      title: "Insurance",
      html:
        p(`Every company has an insurance policy that lasts one game year. The price is set when you sign, and it stays the same for the whole year. You pay it weekly for each truck on the road. When the policy renews, you pay whatever the price is then.`) +
        p(`<b>Price per truck per year</b> = ${n(ins.baseAnnualPerTruck)} FD × your record × your home hub's garaging factor × the insurance market.`) +
        table(
          ["Your record", "Factor"],
          [
            ["New authority (not yet rated)", `×${ins.rating.none}`],
            ["Satisfactory", `×${ins.rating.satisfactory}`],
            ["Conditional", `×${ins.rating.conditional}`],
            ["Unsatisfactory", `×${ins.rating.unsatisfactory}`],
            ["Each safety alert", `+${pct(ins.perAlert)}`],
            ["At-fault crashes", `+${pct(cfg.safety.crash.surcharge.pdo)} (property), +${pct(cfg.safety.crash.surcharge.injury)} (injury), +${pct(cfg.safety.crash.surcharge.fatal)} (fatal), wearing off ${pct(cfg.safety.crash.surchargeDecayPerMonth)} a month`],
            [`Satisfactory, no crashes or alerts, ${ins.cleanYears}+ years`, `×${ins.cleanDiscount}`],
          ],
        ) +
        ul([
          `The record factor stays within ×${ins.clamp[0]}–${ins.clamp[1]}.`,
          `<b>Garaging:</b> where you're based. Florida, Louisiana, New Jersey, Texas, Georgia and California cost more. The upper Midwest and Mountain West cost less (${see("home", "Choosing a home hub")}).`,
          `<b>The market:</b> when insurers pay out more than ${pct(ins.market.targetLossRatio)} of what they take in over a year, prices go up ${pct(ins.market.stepPerMonth)} a month. When they pay out less, prices come back down. The market stays within ×${ins.market.range[0]}–${ins.market.range[1]}. Everyone's crashes move everyone's rates.`,
          `<b>Mid-term:</b> after an at-fault crash with injuries or deaths, or a review that changes your rating (including a new authority's first clean audit), your insurer rewrites the policy at the new price for a new year.`,
          `Dispatchers spread the premium over a typical truck's ${n(ins.loadedMilesPerYear)} loaded miles a year when they price loads.`,
        ]),
    },
    {
      id: "holding",
      section: S,
      title: "The holding cost",
      html: p(
        `Sitting on cash isn't free. Each week, you lose ${pct(cfg.holdingCost.weeklyRate)} of any cash above your working capital, and ${cfg.token.circular.enabled ? "it goes back to the game's reserve" : "it's gone for good"}. Your working capital is ${n(cfg.holdingCost.minProtectedFd)} FD or what you paid the game to run your company in the last ${n(cfg.seasonClose.workingCapitalWeeks)} weeks, whichever is larger. So a cushion for hard times is free, but a hoard isn't. Put spare FD to work: ${equipmentFinanceLends(cfg) ? "trucks, facilities, or Equipment Finance loans to others" : "trucks or facilities"}.`,
      ),
    },
    {
      id: "broke",
      section: S,
      title: "Going broke",
      // Page batch P30, item 8: with the wind-up settling in full (insolvency.windUpSettlesFully) the check counts the lease's
      // deposit, the wind-up hands it and the world's invoices in for the debts, and the restart sends other companies'
      // invoices to the factor; with insolvency.paysFromHoldings, bills between companies are paid from what the payer holds.
      html: ul([
        `If your company is more than ${n(cfg.insolvency.debtLimitFd)} FD in the red at ${cfg.insolvency.weeksInDebt} weekly checks in a row${cfg.insolvency.countReserve === true && cfg.cashReserve.enabled ? (cfg.insolvency.windUpSettlesFully === true ? ", counting cash, the Reserve and the deposit your lease holds together," : ", counting cash and the Reserve together,") : cfg.insolvency.windUpSettlesFully === true ? ", counting cash and the deposit your lease holds together," : ","} it's liquidated: your company is shut down, and what it owns is sold to pay what it owes. Bidding stops, staff are let go, the trucks you own go into a fire sale (starting at ${pct(cfg.insolvency.fireSaleStartPctOfValue)} of their value and dropping ${pct(cfg.insolvency.fireSaleStepPctOfValue)} a week), facilities close, and extra leases go back.`,
        ...(cfg.insolvency.windUpSettlesFully === true
          ? [`When the liquidation starts, your lease deposit comes back into cash, and invoices that shippers or your own other company owe you are paid right away. All of that goes toward your debts. Invoices other companies owe you are paid on their due date.`]
          : []),
        `A court judgment bigger than your company can pay puts it into liquidation the same way.`,
        // Page batch P85a, item 12: insolvency.windUpNpcFleets winds up the opening's NPC fleets (population.ts npcFleet); with
        // population.humansOnly the game opens none (game.ts openingPopulation: fleets 0; a test world's stand-ins are
        // one-truck owner-operators), so there is no such fleet to say anything of.
        ...(cfg.insolvency.windUpNpcFleets === true && cfg.population.humansOnly?.enabled !== true ? [`When one of the game's own companies goes broke, it closes for good. It doesn't start over.`] : []),
        cfg.insolvency.windUpSettlesFully === true
          ? `Then you start over on the NPC lease with whatever cash is left and no grant. Invoices other companies owe you that aren't due yet go to the factor, and you don't get anything for them. ${cfg.insolvency.paysFromHoldings === true ? "Bills you held back for others are paid as far as your cash goes, and they lose the rest. You lose whatever others held back for you. " : ""}The rest of your debts are written off, your lease deposit starts over from zero, your reputation starts fresh, and you lose any airdrop that hasn't unlocked yet.`
          : `Then you start over on the NPC lease with whatever is left and no grant. Debts are written off, your reputation starts fresh, and you lose any airdrop that hasn't unlocked yet.`,
        // Page batch P32, item E: insolvency.capitalCallBack (brokerage.ts callBackCapital), `callBackDays` from the config.
        ...(cfg.insolvency.capitalCallBack?.enabled === true
          ? [`This one matters if you own both a carrier and a brokerage. Say you moved money from the company being liquidated to the other one in the ${cfg.insolvency.capitalCallBack.callBackDays} days before the liquidation began. At the restart, that money, minus what came back, is called back to pay what the company still owes, before the rest is written off. That can put the other company in the red.`]
          : []),
        ...(cfg.insolvency.paysFromHoldings === true
          ? [`When one company bills another and either one belongs to a player, the bill is paid from what the payer has in cash and the Reserve. Whatever that doesn't cover is held back for the company it's owed to. It gets paid each week, oldest bill first, as the payer climbs back out of the red. Money lists what's held back either way.`]
          : []),
      ]),
    },
    {
      id: "miles",
      section: S,
      title: "Miles",
      html:
        p(`Miles are points for hauling well, and they become the airdrop at launch. Each load you deliver earns its loaded miles, multiplied by each of these:`) +
        ul([
          cfg.windows.enabled && cfg.windows.oneDeadline
            ? `<b>On time:</b> by the delivery deadline ×${m.onTime.onTime}, late ×${m.onTime.late};`
            : `<b>On time:</b> early (${cfg.freight.earlyThresholdMinutes / 60}+ hours) ×${m.onTime.early}, on time ×${m.onTime.onTime}, late ×${m.onTime.late};`,
          `<b>Margin:</b> your margin ÷ ${pct(m.marginTarget)}, within ×${m.marginClamp[0]}–${m.marginClamp[1]};`,
          `<b>Reputation level:</b> ×${m.reputationRange[0]}–${m.reputationRange[1]};`,
          `<b>Every truck counts the same:</b> Miles are flat per loaded mile, however many trucks you run.`,
        ]) +
        p(`You don't earn Miles on a load that cleared more than ${pct(m.rateOutlierPct)} off its reference rate (a hot load's premium counts as part of its reference). A company can earn at most ${n(m.dailyCapPerCompany)} Miles a day, and only the first ${m.maxLoadsPerLanePairPerDay} loads a day on the same lane count. Brokers earn ${m.brokerPerMile} per mile brokered.`),
    },
    {
      id: "token",
      section: S,
      title: "The token",
      html:
        h("Beta") +
        p(`FD, the money every load pays, is the game's crypto token, a kind of digital money that people can hold, buy and sell. The first ${t.betaYears} game years are the beta: FD is play money and Miles pile up.`) +
        h("Launch") +
        ul([
          `FD above each company's working capital ${t.circular.enabled ? "goes back to the game's reserve" : "is gone for good"}. The FD you keep is locked, which means you can spend it in the game but you can't sell it.`,
          `Stakes, bonds and contract stakes are beta FD too, so they go ${t.circular.enabled ? "back " : ""}with the rest.${t.staking.enabled && !t.staking.lockDiscounts.enabled ? ` If your stake let you run more trucks, you have ${t.staking.graceDays} days to post it again.${cfg.brokerage.enabled ? " A brokerage gets no new loads until its stake is back." : ""}` : ""}`,
          `The exchange's pool opens with the dollars taken in before the launch on one side and the pool allocation's FD on the other. It's as deep as the FD that survives the reset, and the launch price is what those dollars support.`,
          ...auctionLines(cfg),
          airdropLine(cfg),
        ]) +
        h("After launch") +
        p(`FD's price is set by the people who buy and sell it. It can go down as well as up, and it can go to zero.`) +
        ul([
          ...exchangeLines(cfg),
          `<b>Profit tax:</b> ${pct(t.profitTaxRate)} of each week's operating profit above ${n(t.profitTaxAllowanceFd)} FD is taken, and it's gone for good. The rate moves ${pct(t.taxStabilizer.stepPerMonth)} a month, within ${pct(t.taxStabilizer.range[0])}–${pct(t.taxStabilizer.range[1])}, to keep the money supply steady.`,
          `Half of the game's revenue buys FD back from the pool, and that FD is gone for good.`,
        ]),
    },
  ];
}
