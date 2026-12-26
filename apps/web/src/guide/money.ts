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
  const pot = `<b>Airdrop:</b> ${n(a.fd)} FD, shared ${pct(a.weights.miles)} by Miles and ${pct(a.weights.profit)} by operating profit in the beta, at most ${pct(a.capShare)} to any one company. A company being wound up, or with its authority revoked, on launch day gets none.`;
  if (!lb.enabled)
    return `${pot} ${pct(a.atLaunch)} unlocks at launch; the rest over ${a.unlockWeeks} weeks, a slice each week you handle at least ${a.loadsPerWeek} loads (a missed week's slice is forfeited). Or claim the rest at once for ${pct(1 - a.instantClaimHaircut)} of it.`;
  if (!lb.paidLocked) return `${pot} ${pct(lb.atLaunch)} of your share is paid at launch and the rest only as you reach the Logbook's milestones; what's left ${n(lb.deadlineDays)} game days after is never paid. There's no early claim.`;
  return `${pot} All of your share is paid into your cash at launch: ${pct(lb.atLaunch)} of it can be sold, and the rest only spent in the game until the Logbook's milestones unlock it. What's still locked and unspent ${n(lb.deadlineDays)} game days after is gone for good. There's no early claim.`;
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
    `<b>Buy</b> FD with dollars on the Money tab, for a ${pct(ex.buyFeePct)} fee.${launchFee.enabled ? ` In the first ${launchFee.days} game days after the launch the fee is higher: ${pct(launchFee.startPct)} at first, less each day.` : ""}`,
    `<b>Sell</b> unlocked FD there too${fees.enabled ? ", once your authority is filed on the Fees page" : ""}. The exchange's fee starts at ${pct(ex.sellFeePct)} and rises with the size of the sale${ex.frequency.enabled ? " and with how often you sell" : ""}, to ${pct(ex.sellFeeMax)} at most; it's gone for good.${saleMeetsLaunchFee(cfg) ? ` In the first ${launchFee.days} game days after the launch no sale pays less than a launch fee: ${pct(launchFee.startPct)} at first, less each day.` : ""}${
      launchTax.enabled && !a.enabled
        ? ` For ${n(launchTax.days)} game days after the launch an early-sale tax stands in its place while it's higher: ${pct(launchTax.startPct)} at first, falling to ${pct(ex.sellFeePct)}.${launchTax.boughtExempt ? " FD you bought on the exchange pays only its fee." : ""}`
        : ""
    }`,
    ...(bridge.enabled ? [`<b>The wait:</b> a sale asked for on launch day clears after ${wait.start} game days; the wait falls to ${wait.end} over the ${n(wait.overDays)} after. It pays the rates of the day it clears, and the daily limits can hold part of it longer.`] : []),
    ...(a.enabled
      ? [`<b>The allowance:</b> that fee covers FD up to your company's allowance, earned by the loaded miles you deliver${a.beforeLaunch > 0 ? "" : " after the launch"}. FD sold beyond it is charged ${pct(allowanceCharge(cfg))}: the part the exchange's fee would have been is gone for good, and the rest goes to the haulers' pot, which pays carriers by the loaded mile.`]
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
    `<b>The opening auction</b> takes bids in dollars before the launch, at most $${n(k.capUsd)} a person, for up to ${n(k.trancheFd)} FD at one price for everyone. Where there are bids, that price is the launch price instead, and the pool opens at it with ${k.poolShare >= 1 ? "" : `${pct(k.poolShare)} of `}the dollars bid on top of the season's.`,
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
        p(`Freight Dollars (FD) are the game's money. Every FD movement is double-entry: it comes from somewhere and goes somewhere.`) +
        ul([
          `<b>In:</b> NPC shippers paying for freight, the NPC market buying facility goods, starting grants, and (after launch) FD bought with dollars.`,
          `<b>Out, gone for good:</b> fuel, wages, maintenance and repairs, insurance, yard rent, overhead, dispatcher pay, lease shares, the dealer, fines and judgments, board fees${cfg.token.settlementFee?.enabled ? ", the settlement fee" : ""}, the holding cost, the profit tax after launch.`,
          `<b>Between companies:</b> brokers and shippers paying carriers, used-truck sales, loans and deposits.`,
        ]) +
        p(`The Company tab's market report shows the freight cycle and rates; stabilizers keep what's gone for good close to what's created (${see("cycle", "Booms, busts and stabilizers")}).`),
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
                `<b>On a truck of your own</b>, shippers and brokers pay ${k.termsDays} days after delivery: the invoice waits under Money while your costs land as they come. Before you buy, have a month of costs in cash.`,
                `<b>Quick pay</b>: each new load paid on delivery, less ${pct(k.quickPayPct)}. No contract; change back any time. Invoices already open keep their dates.`,
                ...(k.cashNow.enabled ? [`<b>Cash now</b>: sell one open invoice for cash today. The fee is ${pct(k.cashNow.spotPct)} of it, plus ${(k.cashNow.agingPerDay * 100).toFixed(1)}% for each day since the delivery, up to ${pct(k.cashNow.agingCap)} more.`] : []),
                ...(fc.enabled
                  ? [`<b>Factoring</b>: an outside company pays every invoice on delivery, ${fc.wholeFleet ? "for every truck you run, " : ""}for ${fc.months} game months, with no early exit. It keeps ${pct(lo[1])} of each load for a one-truck company, falling to ${(hi[1] * 100).toFixed(1)}% at ${hi[0]} trucks.${k.cashNow.enabled ? " Under a contract, cash now starts from the contract's rate instead." : ""}`]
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
        p(`Every company holds a one-game-year policy, priced when it's signed and fixed for the term, billed weekly for each truck on the road. It renews at the then-current price.`) +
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
          `<b>Garaging:</b> where you're based. Florida, Louisiana, New Jersey, Texas, Georgia and California cost more; the upper Midwest and Mountain West less (${see("home", "Choosing a home hub")}).`,
          `<b>The market:</b> when insurers pay out more than ${pct(ins.market.targetLossRatio)} of what they take in over a year, the market hardens ${pct(ins.market.stepPerMonth)} a month, and softens when they pay out less, within ×${ins.market.range[0]}–${ins.market.range[1]}. Everyone's crashes move everyone's rates.`,
          `<b>Mid-term:</b> after an at-fault crash with injuries or deaths, or a review that changes your rating (including a new authority's first clean audit), your insurer re-writes the policy at the new price for a new year.`,
          `Dispatchers spread the premium over a typical truck's ${n(ins.loadedMilesPerYear)} loaded miles a year when they price loads.`,
        ]),
    },
    {
      id: "holding",
      section: S,
      title: "The holding cost",
      html: p(
        `Cash isn't free to sit on. Each week ${pct(cfg.holdingCost.weeklyRate)} of any cash above your working capital is taken, and it's gone for good. Working capital is the larger of ${n(cfg.holdingCost.minProtectedFd)} FD and what you spent in the last four weeks, so a buffer for a bust is free and a hoard isn't. Put spare FD to work: ${equipmentFinanceLends(cfg) ? "trucks, facilities, or Equipment Finance loans to others" : "trucks or facilities"}.`,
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
        `More than ${n(cfg.insolvency.debtLimitFd)} FD in the red at ${cfg.insolvency.weeksInDebt} weekly checks in a row${cfg.insolvency.countReserve === true && cfg.cashReserve.enabled ? (cfg.insolvency.windUpSettlesFully === true ? ", counting cash, the Reserve and the deposit your lease holds together," : ", counting cash and the Reserve together,") : cfg.insolvency.windUpSettlesFully === true ? ", counting cash and the deposit your lease holds together," : ""} and the company is liquidated: bidding stops, staff are let go, owned trucks are fire-sold (from ${pct(cfg.insolvency.fireSaleStartPctOfValue)} of value, down ${pct(cfg.insolvency.fireSaleStepPctOfValue)} a week), facilities close, and extra leases go back.`,
        ...(cfg.insolvency.windUpSettlesFully === true
          ? [`As the wind-up starts, the lease's deposit comes back into cash and invoices owed to you by shippers, or by your own other company, are paid at once: both go to your debts. Invoices other companies owe you are paid on their due day.`]
          : []),
        `A judgment bigger than the company can pay winds it up the same way.`,
        // Page batch P85a, item 12: insolvency.windUpNpcFleets winds up the opening's NPC fleets (population.ts npcFleet); with
        // population.humansOnly the game opens none (game.ts openingPopulation: fleets 0; a test world's stand-ins are
        // one-truck owner-operators), so there is no such fleet to say anything of.
        ...(cfg.insolvency.windUpNpcFleets === true && cfg.population.humansOnly?.enabled !== true ? [`An AI fleet that goes broke closes for good. It doesn't start over.`] : []),
        cfg.insolvency.windUpSettlesFully === true
          ? `Then you start over on the NPC lease with whatever cash is left, no grant. Invoices other companies still owe you, not yet due, go to the factor and pay you nothing. ${cfg.insolvency.paysFromHoldings === true ? "Bills you held back for others are paid as far as your cash goes and the rest is lost to them; what others held back for you is lost. " : ""}The rest of your debts are written off, the lease's deposit starts again from nothing, your reputation starts fresh, and any airdrop not yet unlocked is forfeited.`
          : `Then you start over on the NPC lease with whatever is left, no grant. Debts are written off, your reputation starts fresh, and any airdrop not yet unlocked is forfeited.`,
        // Page batch P32, item E: insolvency.capitalCallBack (brokerage.ts callBackCapital), `callBackDays` from the config.
        ...(cfg.insolvency.capitalCallBack?.enabled === true
          ? [`With a brokerage and a carrier of your own, money you moved from the company being wound up to the other one in the ${cfg.insolvency.capitalCallBack.callBackDays} days before the wind-up began, less what came back, is called back at the restart to pay what it still owes, before the rest is written off. That can take the other company into the red.`]
          : []),
        ...(cfg.insolvency.paysFromHoldings === true
          ? [`A bill from one company to another, where either is a player's, is paid from what the payer holds, cash and the Reserve. The rest is held back for the one it's owed to and paid each week, oldest bill first, as what the payer holds climbs back to zero. Money lists what's held back either way.`]
          : []),
      ]),
    },
    {
      id: "miles",
      section: S,
      title: "Miles",
      html:
        p(`Miles are points for hauling well, and they become the airdrop at launch. Each delivered load earns its loaded miles ×:`) +
        ul([
          cfg.windows.enabled && cfg.windows.oneDeadline
            ? `<b>On time:</b> by the delivery deadline ×${m.onTime.onTime}, late ×${m.onTime.late};`
            : `<b>On time:</b> early (${cfg.freight.earlyThresholdMinutes / 60}+ hours) ×${m.onTime.early}, on time ×${m.onTime.onTime}, late ×${m.onTime.late};`,
          `<b>Margin:</b> your margin ÷ ${pct(m.marginTarget)}, within ×${m.marginClamp[0]}–${m.marginClamp[1]};`,
          `<b>Reputation level:</b> ×${m.reputationRange[0]}–${m.reputationRange[1]};`,
          `<b>Every truck counts the same:</b> Miles are flat per loaded mile, however many trucks you run.`,
        ]) +
        p(`No Miles for a load that cleared more than ${pct(m.rateOutlierPct)} off its reference rate (a hot load's premium counts as its reference). At most ${n(m.dailyCapPerCompany)} Miles a day per company, and only the first ${m.maxLoadsPerLanePairPerDay} loads a day on the same lane count. Brokers earn ${m.brokerPerMile} per mile brokered.`),
    },
    {
      id: "token",
      section: S,
      title: "The token",
      html:
        h("Beta") +
        p(`The first ${t.betaYears} game years are the beta: FD is play money and Miles pile up.`) +
        h("Launch") +
        ul([
          `FD above each company's working capital is gone for good; what's kept is locked: it can be spent in the game, not sold.`,
          `Stakes, bonds and contract stakes are beta FD too: they go with the rest, and every licence gets its grace period to be re-posted with real FD.`,
          `An FD/USDC pool opens with the farming season's dollars on one side and the pool allocation's FD on the other, as deep as the FD that survives the reset: the launch price is what those dollars support.`,
          ...auctionLines(cfg),
          airdropLine(cfg),
        ]) +
        h("After launch") +
        ul([
          ...exchangeLines(cfg),
          `<b>Profit tax:</b> ${pct(t.profitTaxRate)} of each week's operating profit above ${n(t.profitTaxAllowanceFd)} FD is taken, gone for good. The rate moves ${pct(t.taxStabilizer.stepPerMonth)} a month within ${pct(t.taxStabilizer.range[0])}–${pct(t.taxStabilizer.range[1])} to keep the money supply steady.`,
          `Half of the game's revenue buys FD back from the pool, and that FD is gone for good.`,
        ]),
    },
  ];
}
