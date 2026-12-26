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
      summary: "Nothing goes unpaid here: this world has the company fees switched off, so no fee can stop or close a company.",
      body: [
        p(`In this world the company fees are switched off, so there is no weekly fee to miss, and no company is stopped or closed for one.`),
        p(`Where they are on, a bill left unpaid stops a company from taking new work until it's paid, and a second one in a row closes it. A closed company has a way back.`),
        p(`Debts can still end a company here: ${link("going-broke")} has that.`),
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
    summary: "An unpaid weekly fee stops a company until it's paid, and a second in a row closes it: what stops, what a close takes, what stays yours, and the way back.",
    body: [
      p(`A weekly bill that finds neither credit nor enough cash goes unpaid. Then two things can happen. The company <b>stops</b>, at once, and paying starts it again at once. If it stays unpaid until ${weeks === 2 ? "the next bill" : `bill number ${num(weeks)}`} falls due, the company <b>closes</b>. A closed company can come back, but without most of what it had.`),
      p(`If you're reading this while stopped: the bill is ${feeSaid(cfg, base)} for a company of up to ${num(n)} trucks, and you have ${days(wd)} of game time from the day it fell due. Go to ${link("when-a-fee-goes-unpaid", "how a stop ends", "how-a-stop-ends")}.`),
      fromZero(
        [
          p(`Think of a market stall whose rent wasn't paid. First the landlord ropes it off: the goods are still yours, the orders already taken still go out, but you can't open for new trade. Pay and the rope comes down the same minute. Leave it another month and the stall is cleared and let to someone else.`),
        ],
        "Roped off, then cleared",
      ),
      timeline(
        [
          { at: 0, label: "Unpaid: the company stops", tone: "warn" },
          { at: closeDay - wd, label: "Still unpaid: it closes", tone: "bad" },
          { at: backDay - wd, label: "The way back, at the soonest", tone: "good" },
        ],
        { from: 0, to: backDay - wd, unit: (d) => `day ${num(d)}`, caption: "Game days from the first unpaid bill." },
      ),

      h2("The stop"),
      p(`It begins at the midnight the bill falls due and isn't covered. Your brokerage, if you have one, stops with your carrier.`),
      table(
        ["What stops", "What keeps running"],
        [
          [`Your trucks take no new load and make no empty run.`, `Loads already booked are delivered and paid.`],
          [`Your contracts send no load, and each ${term("tender")} they miss counts as turned down. None is offered, signed or renewed.`, `Drivers due days off still go home.`],
          [`You hire no one, take no loan, and buy or sell no truck or equipment.`, `The bills: pay, insurance, loan payments, lease rent, idle fuel, upkeep.`],
          [`You sell no FD, and cash-outs already asked for wait.`, `The weekly check on a company in debt (${link("going-broke")}).`],
          [`Your brokerage takes no tender.`, `Settings that move no money: standing orders, compliance, auto-staff, vetting, the night stop, and the switch that pays bills from cash.`],
          [`Leases you had on offer are withdrawn. Businesses and facilities you own serve only your own trucks.`, `Their upkeep.`],
        ],
      ),
      h3("How a stop ends", "how-a-stop-ends"),
      p(`Either of two ways, whichever comes first:`),
      steps([
        `<b>You pay.</b> The button is on the band at the top. It takes the FD the company holds first, and anything that doesn't cover comes from the dollars in your wallet at the day's price. The company starts again at once.`,
        `<b>The cash covers it.</b> With bills from cash switched on, the first midnight that the company's cash holds <b>all</b> that's due, after that day's costs, takes it by itself.`,
      ]),
      p(`The old bill is settled before a new one is looked at. So if the cash covers the old bill but not the new one falling due the same night, the old one is paid and the new one is the first unpaid: still stopped, but with a full ${days(wd)} again.`),
      h3("Bringing your own money in", "bringing-money-in"),
      p(`A stop never locks you out of your own money. These still work, and the band's sheet lists those that would bring something, with how much and when:`),
      list([
        `<b>${FEES.from.reserve}</b>, back in the cash ${cfg.cashReserve.settleDays === 1 ? "as the next day begins" : `after ${days(cfg.cashReserve.settleDays)}`}.`,
        `<b>${FEES.from.invoices}</b>, today, for the ${term("cash-now", "cash-now")} fee.`,
        `<b>${FEES.from.cashouts}</b>, taken back, less ${pct(cfg.token.bridge.cancelBurn)} that is burned.`,
        `<b>${FEES.from.buy}</b>, which can buy FD once the token trades. The pay button takes them without that step.`,
        `<b>${FEES.from.brokerage}</b>, with ${pct(cfg.brokerage.transferFeePct)} on top for moving it, if nothing holds it there.`,
        `<b>${FEES.from.stake}</b>: after ${days(cfg.token.staking.exitDays)} at the soonest, or at once with ${pct(cfg.token.staking.instantHaircut)} burned.${slow(cfg.token.staking.exitDays) ? ` The slow way is in time only if you start it the day the company stops and bills come from cash: it lands at the closing midnight itself.` : ""}`,
        `<b>${FEES.from.finance}</b>, up to what its pool has free.`,
        `<b>Your deposits in the lending pools</b>, after ${days(cfg.token.pools.exitDays)} at the soonest${slow(cfg.token.pools.exitDays) ? ", so with the same catch as the stake's slow way" : ""}.`,
        ...(book.enabled ? [] : [`<b>${FEES.from.airdrop}</b>, by the airdrop's own rules.`]),
      ]),
      p(`None of that and no cash? A load that was already booked still pays: on delivery on the leased truck a company starts with, by invoice on most others (${link("getting-paid")}).`),

      h2("The closing"),
      p(`If the next week's bill falls due ${days(wd)} later with the first still unpaid, that's ${num(weeks)} in a row, and the company closes at that midnight. It can't be undone. This is what happens to what it had:`),
      table(
        ["What it had", "What becomes of it"],
        [
          [`Its authority`, `Revoked, until it comes back.`],
          [`Its own trucks and trailers`, `Listed on the used lot as each comes to rest, at ${pct(ins.fireSaleStartPctOfValue)} of what it's worth, down ${num(ins.fireSaleStepPctOfValue * 100)} points a week, never below ${pct(ins.fireSaleFloorPctOfValue)}. What nobody buys goes for scrap. A loan on one is paid from the sale.`],
          [`Extra leased trucks`, `Go back to the lessor, or the player they came from, once idle.`],
          [`The leased truck it started with`, `Stays until the wind-up ends, then goes back. Its ${term("minimum-rent", "weekly minimum")}, about ${fd(rent)} on a basic truck, is still charged until then.`],
          [`Its staff`, `Let go.`],
          [`Its contracts`, `End.${k.repostContracts ? " Each is offered to another carrier where the freight starts, if one there fits it." : ""}`],
          [`Its yard, businesses and facilities`, `Lost. The bonds behind them come back into its cash.`],
          [`Its Reserve, stake, contract stakes, lease deposit and Equipment Finance deposit`, `Into its cash.`],
          book.enabled && book.paidLocked ? [`What it still holds of an airdrop's spend-only FD`, `Burned.`] : [`The rest of an airdrop`, `Never paid.`],
          [`Its brokerage`, `Closes with it: licence revoked, loads on the road run to delivery, and the same wind-up.`],
        ],
      ),
      p(`This selling-off is the ${term("wind-up")}. It takes at least ${days(wait)}, and longer while a truck is still on the lot or the brokerage has a load on the road. Until it's over there is one order the company takes, and that's paying its way back when that opens.`),
      h3("What is forfeited", "what-is-forfeited"),
      p(`When the wind-up ends, the company first keeps back what it owes on open invoices. Everything it holds over that is forfeited, waiting cash-outs with it: ${burn} is burned, and ${pot} goes to the ${term("haulers-pot", "haulers' pot")}, which pays carriers that are paid up (${link("selling-fd-and-the-allowance", undefined, "the-haulers-pot")}). FD that still arrives while it stays closed goes the same way. Coming back returns none of it.`),
      ...(k.shutAuctionGraceDays > 0
        ? [p(`There's one exception. FD it won in the token's opening auction, if it's paid to it at the closing midnight or later, is kept for its way back for ${days(k.shutAuctionGraceDays)} after the wind-up ends, or after it lands if that's later.`)]
        : []),
      h3("What stays yours", "what-stays-yours"),
      list([
        `The dollars in your wallet.`,
        `Deposits the company has in the lending pools.`,
        `The company's name, and its way back.`,
      ]),

      h2("The way back"),
      p(`It opens when the wind-up is over: ${days(wait)} after the company closed, at the soonest. It has no last day.`),
      p(`The price is the weeks left unpaid, each with ${pctOf(k.interestPctMonth)} interest a real month (${days(k.monthDays)} of game time) from the day it fell due${k.comebackUsd > 0 ? `, and ${usdCents(k.comebackUsd)} to come back` : ", and nothing more"}. It's paid like a bill due: FD the company still holds first, then your wallet's dollars.`),
      example({
        title: `A company of up to ${num(n)} trucks, ${num(weeks)} weeks unpaid`,
        lines: [
          ...owed.map(([usd, d], i) => ({ say: `The bill of day ${num(d)}, with interest to day ${num(backDay)}`, fig: usdCents(comebackUsd(cfg, [[usd, d]], backDay)), ...(i > 0 ? { op: "+" as const } : {}) })),
        ],
        result: { say: `The way back on day ${num(backDay)}, the first it can open (${feeFdSaid(cfg, back)})`, fig: usdCents(back), op: "=" },
        note: `The company was founded on day 0 and closed on day ${num(closeDay)}. A real month after day ${num(backDay)}, the same way back costs ${usdCents(month)}.`,
      }),
      h3("What it comes back with", "what-it-comes-back-with"),
      list([
        `<b>A leased truck, like a new company's,</b> with the deposit toward its first own truck starting over. None of its old trucks, people, contracts or places.`,
        `<b>No filed authority.</b> Up to ${num(n)} trucks and no selling FD until it files again; the ${term("authority-fee")} counts afresh from that day, and its weeks from the next.`,
        `<b>Everything it owed.</b> Nothing is written off: a cash balance below zero, judgments, invoices to pay. That's the difference from going broke, where debts are cleared.`,
        `<b>Its brokerage,</b> if that closed with it, with no cash${cfg.token.staking.enabled ? " and no licence stake" : ""}.`,
      ]),
      h3("Which records it keeps", "which-records-it-keeps"),
      list([
        ...(lookback !== null
          ? [
              `<b>Experience starts over.</b> Late loads and other failures still count in its ${term("reputation")}.`,
              `<b>Its old safety record counts for ${days(lookback)} more</b>, wherever it was worse than the new one.`,
            ]
          : [`Its safety and delivery records start fresh.`]),
        `<b>Its authority's age starts over,</b> and the closing stays on its record as a revocation. Brokers that vet carriers look at both: some won't load an authority under ${days(cfg.fraud.vetting.standard.minAuthorityDays)} old, and the strictest won't load one revoked in the last ${days(cfg.fraud.vetting.strict.revokedLookbackDays)} (${link("vetting")}).`,
        `<b>Its ${term("standing")}</b> with every market's shippers starts over.`,
        ...(cfg.token.exchange.allowance.enabled ? [`<b>Its ${term("haul-odometer")} and ${term("selling-allowance", "allowance")} are kept,</b> though selling still waits for the filing.`] : []),
      ]),
      p(`If the authority was already barred for safety when the company closed, that bar still runs its course (${link("shutdowns")}).`),

      h2("Wound up for debts while a fee is due", "wound-up-for-debts"),
      p(`A company that's being wound up because it went broke, or because its authority was revoked, is another case. What's left in it belongs to the people it owes, so no fee is taken from it. The bill stays due, and you can still pay it:`),
      list([
        `<b>From your brokerage's FD first,</b> if you have one and it's free to send money. FD that the company had moved over to it, and that the restart would call back for its debts, can't be used.`,
        `<b>From your wallet's dollars</b> for the rest.`,
      ]),
      p(`Paying lets your brokerage work again at once. No new week falls due while the wind-up runs, apart from one that ends on its first night. Filing the authority waits for the restart. A bill nobody pays waits too, and holds the restarted company stopped until it's paid.`),
      h3("Barred for good", "barred-for-good"),
      p(`A carrier whose authority is barred for good doesn't restart. You may still pay a bill it has due, and that frees your brokerage from the fee's stop. It can't file authority or pay weeks ahead, and if it closed for unpaid fees it can't come back, nor can the brokerage that closed with it.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Any screen", control: "the band at the top" }, [
        p(`<b>${FEES.stoppedHead}</b>, the price to start again on its button, and the day the company closes. <b>${FEES.more}</b> opens the sheet: <b>${FEES.foldStopped}</b>, <b>${FEES.foldRuns}</b>, <b>${FEES.foldClose}</b> and <b>${FEES.fromHead}</b>.`),
      ]),
      inLanes({ screen: "Money tab", control: `${FEES.cardTitle} › ${FEES.seeFees}` }, [
        p(`<b>${FEES.stepsHead}</b> walks through all of this with your own dates, and reckons what a close would take from your company as it stands. For a closed company, <b>${FEES.unpaidHead}</b> lists each week with its interest and holds the button to come back.`),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>Pay a stop the day it happens if you can.</b> Every idle day costs wages and rent, and every missed contract load is marked against you.`,
        `<b>Look at the sheet before you look for a loan.</b> A stopped company can't take a loan or sell a truck, and the money is often already yours: in the Reserve, in an invoice, in the brokerage.`,
        `<b>Bring it in with a day to spare.</b> What lands after the closing midnight doesn't stop the closing.`,
        `<b>A fee is small beside what it guards.</b> ${feeFdSaid(cfg, base)} a week stands between a company and the table above.`,
      ]),
      h2("Common mistakes"),
      list([
        `Waiting for a booked load's invoice to land. It may be due weeks later; cash it today if it has to pay the fee.`,
        `Leaving the cash a few FD short. The cash has to cover all of it, or none is taken.`,
        `Expecting a closing to clear debts. It clears nothing.`,
      ]),
      julia(`If you're stopped, open the sheet and go down the list from the top. Each line says what it would bring in, and when.`, "concerned"),
      h2("Read next"),
      list([
        `Before this: ${link("the-weekly-fee-and-authority-fee")} and ${link("prepaying")}.`,
        `After this: ${link("going-broke")}, for the other way a company ends.`,
        `Related: ${link("holding-cost-and-reserve")}, ${link("the-used-market")}.`,
      ]),
    ],
  });
};
