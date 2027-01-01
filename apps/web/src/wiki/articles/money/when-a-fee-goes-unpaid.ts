import { cleanLoads, countWord } from "../../../brokerrules.js";
import type { EconomyConfig } from "@lanes/config";
import { weeklyMinimumRentFd } from "@lanes/engine";
import { FEES } from "../../../copy-fees.js";
import { usdCents } from "../../../copy-sale.js";
import { pctOf } from "../../../feeview.js";
import { billDays, comebackUsd, comebackWait, feeFdSaid, feeSaid, weekBillUsd } from "../../feefacts.js";
import { article, days, example, fd, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, steps, table, term, timeline } from "../../kit.js";

/**
 * X2, when a fee goes unpaid (engine fees.ts): the stop (feesDay, feeOrderRefusal, feeMoneyFrom; board.ts, contracts.ts,
 * freight.ts, labor.ts and playerLeases.ts read feeCeased), the closing (liquidateForFees, solvency.ts startLiquidation
 * and processLiquidations), the forfeit (shutWhenDone, forfeit), the way back (feeComebackUsd, feeComebackDay, payFee,
 * solvency.ts refile and restart with keepDebts), a wind-up for debts with a fee due (feeWindUpFunds, windUpHolds) and a
 * company barred for good. Something has gone wrong for the reader of this page: it is plain, with no aside.
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.token.fees;
  const head = {
    id: "when-a-fee-goes-unpaid",
    section: "money" as const,
    title: "When a fee goes unpaid",
    level: "game" as const,
  };
  if (!k.enabled)
    return article({
      ...head,
      summary: "This world has the company fees switched off, so no fee can go unpaid, and no fee can stop or close a company.",
      body: [
        p(`The company fees are switched off in this world. There's no weekly fee to miss, and no company is stopped or closed over one.`),
        p(`In a world where they're on, an unpaid bill stops a company from taking new work until it's paid. A second unpaid bill in a row closes the company. A closed company has a way back.`),
        p(`Debts can still end a company here. To see how, read ${link("going-broke")}.`),
      ],
    });
  const ins = cfg.insolvency;
  const wd = billDays(cfg);
  const weeks = k.liquidateAfterWeeks;
  const base = weekBillUsd(cfg, 1);
  const closeDay = weeks * wd;
  const wait = comebackWait(cfg);
  const backDay = closeDay + wait;
  const owed = Array.from({ length: weeks }, (_, i): [number, number] => [base, (i + 1) * wd]);
  const back = comebackUsd(cfg, owed, backDay);
  const month = comebackUsd(cfg, owed, backDay + k.monthDays);
  const rent = weeklyMinimumRentFd(cfg, { tier: "workhorse", trailer: "van", lease: "npc" });
  const lookback = cfg.reputation.threeParts.enabled ? cfg.reputation.threeParts.refileLookbackDays : null;
  const n = k.includedTrucks;
  const burn = pct(k.forfeitBurnShare);
  const pot = pct(1 - k.forfeitBurnShare);
  // The logbook pays an airdrop out at once, spend-only (paidLocked): nothing of it waits to be claimed, and a closing burns what is unspent (token.ts claimAirdropNow, forfeitAirdrop).
  const book = cfg.token.airdrop.logbook;
  // Money asked for on the stop's first day that lands only at the closing midnight, before its fees (step.ts dailyStaking, dailyPools, dailyFees).
  const slow = (exit: number): boolean => exit >= closeDay - wd;
  return article({
    ...head,
    summary: "An unpaid weekly fee stops your company until it's paid, and a second one in a row closes it: here's what stops, what a close takes, what stays yours, and how to come back.",
    body: [
      p(`If your credit and your cash together can't cover a weekly bill, the bill goes unpaid. Then two things can happen. First, your company <b>stops</b> right away. As soon as you pay, it starts again. If the bill is still unpaid when ${weeks === 2 ? "the next bill" : `bill number ${num(weeks)}`} is due, your company <b>closes</b>. A closed company can come back, but without most of what it had.`),
      p(`Are you stopped right now? The bill is ${feeSaid(cfg, base)} for a company of up to ${num(n)} trucks, and you have ${days(wd)} of game time to pay it, counted from the day it was due. Go to ${link("when-a-fee-goes-unpaid", "how a stop ends", "how-a-stop-ends")}.`),
      fromZero(
        [
          p(`Think of a stall at a market whose owner didn't pay the rent. First, the landlord ropes it off. The goods still belong to the owner, and orders already taken still go out, but the stall can't take new customers. Pay, and the rope comes down that same minute. Wait another month, and the stall is cleared out and rented to someone else.`),
        ],
        "Roped off, then cleared",
      ),
      timeline(
        [
          { at: 0, label: "Unpaid: the company stops", tone: "warn" },
          { at: closeDay - wd, label: "Still unpaid: it closes", tone: "bad" },
          { at: backDay - wd, label: "The earliest way back", tone: "good" },
        ],
        { from: 0, to: backDay - wd, unit: (d) => `day ${num(d)}`, caption: "Game days from the first unpaid bill." },
      ),

      h2("The stop"),
      p(`If the bill isn't covered, the stop begins at the midnight when its due day begins. If you have a brokerage, it stops along with your carrier.`),
      table(
        ["What stops", "What keeps running"],
        [
          [`Your trucks don't take new loads or make empty runs.`, `Loads you've already booked are delivered and paid.`],
          [`Your contracts don't send you loads, and each ${term("tender")} you miss counts as turned down. You aren't offered new contracts, and you can't sign or renew one.`, `Drivers who are due days off still go home.`],
          [`You can't hire anyone, take out a loan, or buy or sell trucks or equipment.`, `The bills keep coming: pay, insurance, loan payments, lease rent, idle fuel and upkeep.`],
          [`You can't sell FD, and cash-outs you've already asked for wait.`, `The weekly check on a company in debt still happens (${link("going-broke")}).`],
          [`Your brokerage doesn't take tenders.`, `You can still change settings that don't move money: standing orders, compliance, auto-staff, vetting, the night stop, and the switch that pays bills from cash.`],
          [`Any leases you were offering are withdrawn. Businesses and facilities you own only serve your own trucks.`, `You still pay their upkeep.`],
        ],
      ),
      h3("How a stop ends", "how-a-stop-ends"),
      p(`A stop ends in one of two ways, whichever comes first:`),
      steps([
        `<b>You pay.</b> The button is on the banner at the top of the screen. It takes the FD your company has first. If that isn't enough, the rest comes from the dollars in your wallet, at that day's price. Your company starts again right away.`,
        `<b>The cash covers it.</b> If the switch that pays bills from cash is on, the game checks your cash every midnight, after the costs of the day that just ended. The first time it covers <b>all</b> of what's due, the bill is paid on its own.`,
      ]),
      p(`The old bill is always paid before a new one. Say a new bill is due at the same midnight, and your cash covers the old bill but not the new one. The old one gets paid, and the new one becomes the first unpaid bill. Your company is still stopped, but you have a full ${days(wd)} again.`),
      h3("Bringing your own money in", "bringing-money-in"),
      p(`A stop never locks you out of your own money. The sheet behind the banner lists the sources that would bring something in, with how much and when. You can still use all of these:`),
      list([
        `<b>${FEES.from.reserve}</b>. It's back in your cash ${cfg.cashReserve.settleDays === 1 ? "as the next day begins" : `after ${days(cfg.cashReserve.settleDays)}`}.`,
        `<b>${FEES.from.invoices}</b>. The money comes today, minus the ${term("cash-now", "cash-now")} fee.`,
        `<b>${FEES.from.cashouts}</b>. You can take them back, but ${pct(cfg.token.bridge.cancelBurn)} is burned.`,
        `<b>${FEES.from.buy}</b>. They can buy FD once the token trades. You don't need to do that for a fee, though, because the pay button takes the dollars directly.`,
        `<b>${FEES.from.brokerage}</b>. Moving it costs ${pct(cfg.brokerage.transferFeePct)} on top, and it only works if nothing is holding the money there.`,
        `<b>${FEES.from.stake}</b>. You get it back after ${days(cfg.token.staking.exitDays)} at the earliest, or right away, but then ${pct(cfg.token.staking.instantHaircut)} of it is burned.${slow(cfg.token.staking.exitDays) ? ` The slow way only works if you start it the day your company stops and the switch that pays bills from cash is on. The money arrives at the same midnight your company would close.` : ""}`,
        `<b>${FEES.from.finance}</b>. You can take out as much as its pool has free.`,
        `<b>Your deposits in the lending pools</b>. You get them back after ${days(cfg.token.pools.exitDays)} at the earliest${slow(cfg.token.pools.exitDays) ? ", so they have the same catch as taking your stake back the slow way" : ""}.`,
        ...(book.enabled ? [] : [`<b>${FEES.from.airdrop}</b>. The airdrop's own rules apply.`]),
      ]),
      p(`What if you have none of that, and no cash? A load you've already booked still pays. On the leased truck your company started with, it pays on delivery. On most other trucks, it pays by invoice (${link("getting-paid")}).`),

      h2("The closing"),
      p(`If the first bill is still unpaid when the next one is due ${days(wd)} later, that's ${num(weeks)} in a row, and your company closes at that midnight. You can't undo this. Here's what happens to everything it had:`),
      table(
        ["What it had", "What happens to it"],
        [
          [`Its authority`, `It's revoked until your company comes back.`],
          [`Its own trucks and trailers`, `Each one goes on the used lot as soon as it's idle. It's listed at ${pct(ins.fireSaleStartPctOfValue)} of what it's worth, and the price drops ${num(ins.fireSaleStepPctOfValue * 100)} points a week, but never below ${pct(ins.fireSaleFloorPctOfValue)}. If nobody buys it, it's sold for scrap. If there's a loan on it, the sale pays the loan.`],
          [`Extra leased trucks`, `They go back to the lessor, or to the player they came from, once they're idle.`],
          [`The leased truck it started with`, `It stays until the liquidation is over, then goes back. Until then you're still charged its ${term("minimum-rent", "weekly minimum")}, about ${fd(rent)} on a basic truck.`],
          [`Its staff`, `They're let go.`],
          [`Its contracts`, `They end.${k.repostContracts ? " Each one is offered to another carrier where the freight starts, if there's one that fits." : ""}`],
          [`Its yard, businesses and facilities`, `They're lost. The bonds behind them go back into the company's cash.`],
          [`Its Reserve, stake, contract stakes, lease deposit and Equipment Finance deposit`, `They go into the company's cash.`],
          book.enabled && book.paidLocked ? [`Any FD left from an airdrop that it could spend but not sell`, `It's burned.`] : [`The rest of an airdrop`, `It's never paid.`],
          [`Its brokerage`, `It closes too. Its license is revoked, loads already on the road are delivered, and it goes through the same liquidation.`],
        ],
      ),
      p(`Shutting a company down and selling off what it has is called ${term("wind-up", "liquidation")}. It takes at least ${days(wait)}, and longer if a truck is still on the lot or the brokerage has a load on the road. Until it's over, the only thing you can do with the company is pay for its way back, once that opens.`),
      h3("What is forfeited", "what-is-forfeited"),
      p(`When the liquidation ends, the company first sets aside what it owes on open invoices. Everything else it has is forfeited, including any cash-outs still waiting. Of that, ${burn} is burned and ${pot} goes to the ${term("haulers-pot", "haulers' pot")}, which pays carriers whose fees are paid up (${link("selling-fd-and-the-allowance", undefined, "the-haulers-pot")}). If more FD comes in while the company is closed, the same thing happens to it. You don't get any of this back when the company comes back.`),
      ...(k.shutAuctionGraceDays > 0
        ? [p(`There's one exception: FD the company won in the token's opening auction. If that FD arrives at the midnight when the company closes, or later, it's kept for the company's way back. It stays there for ${days(k.shutAuctionGraceDays)} after the liquidation ends, or after the FD arrives if that's later.`)]
        : []),
      h3("What stays yours", "what-stays-yours"),
      list([
        `The dollars in your wallet`,
        `Deposits the company has in the lending pools`,
        `The company's name, and its way back`,
      ]),

      h2("The way back"),
      p(`The way back opens when the liquidation is over. That's ${days(wait)} after the company closed, at the earliest. There's no deadline for using it.`),
      p(`The price is the weeks you left unpaid, and each one grows by ${pctOf(k.interestPctMonth)} interest a real month (${days(k.monthDays)} of game time) from the day it was due${k.comebackUsd > 0 ? `. Coming back costs ${usdCents(k.comebackUsd)} on top of that` : ". There's nothing else to pay"}. You pay it like any bill that's due: FD the company still has goes first, then your wallet's dollars.`),
      example({
        title: `A company of up to ${num(n)} trucks, ${num(weeks)} weeks unpaid`,
        lines: [
          ...owed.map(([usd, d], i) => ({ say: `The bill from day ${num(d)}, with interest up to day ${num(backDay)}`, fig: usdCents(comebackUsd(cfg, [[usd, d]], backDay)), ...(i > 0 ? { op: "+" as const } : {}) })),
        ],
        result: { say: `The way back on day ${num(backDay)}, the earliest it can open (${feeFdSaid(cfg, back)})`, fig: usdCents(back), op: "=" },
        note: `The company was founded on day 0 and closed on day ${num(closeDay)}. If you wait a real month after day ${num(backDay)}, coming back costs ${usdCents(month)}.`,
      }),
      h3("What it comes back with", "what-it-comes-back-with"),
      list([
        `<b>A leased truck, like a new company gets.</b> The deposit toward its first own truck starts over. It doesn't get back any of its old trucks, people, contracts or places.`,
        `<b>No filed authority.</b> It can have up to ${num(n)} trucks and can't sell FD until you file again. The ${term("authority-fee")} starts over from that day, and the first week of the weekly fee starts the day after.`,
        `<b>Everything it owed.</b> Nothing is written off. That includes a cash balance below zero, judgments and invoices it hasn't paid. This is different from going broke, where debts are cleared.`,
        `<b>Its brokerage,</b> if that closed too. The brokerage comes back with no cash${cfg.token.staking.enabled ? " and no license stake" : ""}.`,
      ]),
      h3("Which records it keeps", "which-records-it-keeps"),
      list([
        ...(lookback !== null
          ? [
              `<b>Experience starts over.</b> Late loads and other failures still count toward its ${term("reputation")}.`,
              `<b>Its old safety record counts for ${days(lookback)} more</b> wherever it was worse than the new one.`,
            ]
          : [`Its safety and delivery records start fresh.`]),
        `<b>Its authority's age starts over,</b> and the closing stays on its record as a revoked authority. Brokers that vet carriers look at both. Some won't load an authority that's less than ${days(cfg.fraud.vetting.standard.minAuthorityDays)} old${cleanLoads(cfg) ? ` until the company has delivered ${countWord(cleanLoads(cfg))} loads since it came back and hasn't released or missed one` : ""}, and the strictest won't load one that was revoked in the last ${days(cfg.fraud.vetting.strict.revokedLookbackDays)} (${link("vetting")}).`,
        `<b>Its ${term("standing")}</b> with every market's shippers starts over.`,
        ...(cfg.token.exchange.allowance.enabled ? [`<b>Its ${term("haul-odometer")} and ${term("selling-allowance", "allowance")} are kept,</b> but it still can't sell until you file.`] : []),
      ]),
      p(`If the company was already waiting to get its authority back after a safety shutdown when it closed, it still has to finish that wait (${link("shutdowns")}).`),

      h2("Liquidated for debts while a fee is due", "wound-up-for-debts"),
      p(`This is a different case: a company that's being liquidated because it went broke or because its authority was revoked. What's left in it belongs to the people it owes, so no fee is taken from it. The bill is still due, though, and you can still pay it:`),
      list([
        `<b>From your brokerage's FD first,</b> if you have a brokerage and it's free to send money. You can't use FD that the company moved over to it if the restart would call that FD back to pay the company's debts.`,
        `<b>From your wallet's dollars</b> for whatever is left.`,
      ]),
      p(`Once you pay, your brokerage can work again right away. No new weekly fee comes due during the liquidation, except for a week that ends on its first night. You can't file your authority until the restart. If nobody pays the bill, it's still there after the restart, and the company stays stopped until it's paid.`),
      h3("Barred for good", "barred-for-good"),
      p(`If a carrier's authority is barred for good, the carrier doesn't restart. You can still pay a bill it has due, and that lets your brokerage work again. But you can't file its authority or pay weeks ahead. If it closed for unpaid fees, it can't come back, and neither can the brokerage that closed with it.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Any screen", control: "the banner at the top" }, [
        p(`The banner says <b>${FEES.stoppedHead}</b>. It gives the day the company closes, and its button shows the price to start again. <b>${FEES.more}</b> opens the sheet, which has <b>${FEES.foldStopped}</b>, <b>${FEES.foldRuns}</b>, <b>${FEES.foldClose}</b> and <b>${FEES.fromHead}</b>.`),
      ]),
      inLanes({ screen: "Money tab", control: `${FEES.cardTitle} › ${FEES.seeFees}` }, [
        p(`<b>${FEES.stepsHead}</b> walks you through all of this with your own dates. It also estimates what a close would take from your company as it is today. If your company is closed, <b>${FEES.unpaidHead}</b> lists each week with its interest and has the button to come back.`),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>If you can, pay the day you're stopped.</b> Every idle day costs you wages and rent, and every contract load you miss counts against you.`,
        `<b>Check the sheet before you go looking for money.</b> A stopped company can't take out a loan or sell a truck, and you may already have what you need in the Reserve, an invoice or your brokerage.`,
        `<b>Bring the money in with a day to spare.</b> Money that arrives after the midnight when your company closes is too late.`,
        `<b>The fee is small next to what it protects.</b> ${feeFdSaid(cfg, base)} a week keeps your company from losing everything in the table above.`,
      ]),
      h2("Common mistakes"),
      list([
        `Waiting for the invoice from a load you've booked. It might not pay for weeks. If you need it for the fee, cash the invoice as soon as the load is delivered.`,
        `Leaving your cash a few FD short. It has to cover the whole bill, or nothing is taken.`,
        `Expecting a close to clear your debts. It doesn't clear any of them.`,
      ]),
      julia(`If you're stopped, open the sheet and work down the list from the top. Each line tells you how much it would bring in, and when.`, "concerned"),
      h2("Read next"),
      list([
        `Before this: ${link("the-weekly-fee-and-authority-fee")} and ${link("prepaying")}.`,
        `After this: ${link("going-broke")}, for the other way a company can end.`,
        `Related: ${link("holding-cost-and-reserve")}, ${link("the-used-market")}.`,
      ]),
    ],
  });
};
