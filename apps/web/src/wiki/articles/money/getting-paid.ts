import type { EconomyConfig } from "@lanes/config";
import { article, enginePay, example, fd, fromGuide, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, table, term, timeline } from "../../kit.js";

/**
 * F2, getting paid (outline: E receivables; C token.payment; P Finance, CashNow; G paid). receivables.ts bill as the live
 * config runs it: the lessor pays on delivery (lessorPaysOnDelivery), else the company's terms: net (termsDays, or a
 * standing perk's netDays on a shipper's own freight), quick pay (quickPayPct), or the factoring contract (factoringRate
 * by fleet size, months, wholeFleet, no early exit: setContractTerms). Cash now: cashNowRate, cashInvoice. The pay card's
 * rows: trips.ts deliver, payLeaseShare, the settlement fee. The example's load is a scenario: a day's legal drive at the
 * base rate.
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.token.payment;
  const c = k.factoring.contract;
  const cn = k.cashNow;
  const fee = cfg.token.settlementFee;
  const lease = cfg.costs.npcLeaseShareOfGross;
  const realH = cfg.time.realHoursPerGameDayLive;
  // The example's load: a day's legal drive at the nominal pace, at an even market's reference in a new world, as the
  // engine prices it (kit.ts enginePay).
  const miles = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const pay = miles * enginePay(cfg).board({ miles }).ref;
  const rateAt = (n: number): number => {
    const pts = c.rateByTrucks;
    if (n <= pts[0]![0]) return pts[0]![1];
    for (let i = 1; i < pts.length; i++) {
      const [n0, r0] = pts[i - 1]!;
      const [n1, r1] = pts[i]!;
      if (n <= n1) return r0 + ((r1 - r0) * (n - n0)) / (n1 - n0);
    }
    return pts[pts.length - 1]![1];
  };
  const fleets = [1, 5, 10, 25, c.rateByTrucks[c.rateByTrucks.length - 1]![0]];
  const cashAt = (age: number) => cn.spotPct + Math.min(cn.agingCap, cn.agingPerDay * age);
  const capDays = cn.agingCap / cn.agingPerDay;
  // An invoice can be cashed until the day before it falls due (receivables.ts cashNowRate), so the oldest is termsDays − 1.
  const oldest = Math.min(capDays, k.termsDays - 1);
  const perk = cfg.standing.perks;
  return article({
    id: "getting-paid",
    section: "money",
    title: "Getting paid",
    summary: "When the money for a delivered load reaches your account, and the four ways to get it sooner: the lessor, quick pay, cash now and factoring.",
    level: "game",
    body: [
      p(`You earn a load's pay when you deliver it. When you actually receive the money is a separate thing, and once you own your truck, it can be weeks later. The way you choose to get paid decides how much cash you have on hand. In trucking, that cash is what keeps the wheels turning until the invoices catch up.`),
      fromZero(
        [
          p(`In real trucking, a carrier delivers the load, sends an <b>invoice</b> (the bill for the load) with the signed delivery receipt, and waits. Brokers and shippers usually pay on ${term("net-terms", "net terms")}, which means 15 to 45 days after the invoice. By then, the carrier has already paid for the fuel, the driver and the truck.`),
          p(`So carriers have ways to get paid sooner. With a broker's ${term("quick-pay", "quick pay")}, the broker pays within days and keeps a small cut. With ${term("factoring")}, a finance company buys the invoices outright and collects on them itself. Many small carriers factor everything, because they can't afford to wait a month.`),
        ],
        "Delivered is not paid",
      ),

      h2("The rules in brief"),
      p(`This is the same page you'll find in the in-game Guide:`),
      fromGuide(cfg, "paid").html,

      h2("On the lessor's truck: paid on delivery"),
      p(`If you drive a ${term("lessor")}'s truck, the lessor (the company you lease it from) pays you the day you deliver, whatever payment terms you've chosen. The lessor already takes ${pct(lease)} of every load. Paying you right away is part of that deal, and it collects on the invoice itself. That's why a new company sees its money as soon as a load is done.`),
      p(`Until a lease's deposit is full, the lessor also holds back part of each payment toward it. That money is still yours. It's being saved for a truck of your own, and the pay card shows it (${link("leasing")}).`),

      h2("On your own truck: four ways"),
      table(
        ["How", "When the money arrives", "What it costs"],
        [
          [`<b>Wait</b> (net terms)`, `${num(k.termsDays)} game days after delivery: about ${num((k.termsDays * realH) / 24, 1)} real days at the live pace.`, `Nothing. You keep all of it.`],
          [`<b>Quick pay</b>`, `On delivery, for every new load.`, `${pct(k.quickPayPct)} of each load.`],
          [`<b>Cash now</b>`, `Today, for the one open invoice you pick.`, `From ${pct(cn.spotPct)} of the invoice. The older it is, the more it costs.`],
          [`<b>Factoring</b>`, `On delivery, for every truck, for ${num(c.months)} game months.`, `${pct(rateAt(1))} of each load for one truck, less for a bigger fleet.`],
        ],
      ),
      h3("Waiting"),
      p(`This is the default. Each delivery becomes an open invoice under Money that shows the day it pays. You get every FD, but your costs don't wait: you pay for fuel at the pump, the driver every week, and the truck's bills. Before you buy a truck, have a month of costs in cash.${cfg.standing.enabled ? ` There's one faster case. When you reach tier ${num(perk.netTier)} ${term("standing")} with a market's shippers, they pay for their own freight in ${num(perk.netDays)} days instead.` : ""}`),
      h3("Quick pay"),
      p(`You get paid for each new load on delivery, minus ${pct(k.quickPayPct)}. There's no contract, so you can switch back any time. Invoices that are already open keep their dates.`),
      h3("Cash now", "cash-now"),
      p(`${term("cash-now", "Cash now")} sells one open invoice today. The fee is ${pct(cn.spotPct)} of the invoice, plus ${pct(cn.agingPerDay, 1)} for each day since the delivery, up to ${pct(cn.agingCap)} more${capDays < k.termsDays ? ` (after ${num(capDays)} days)` : ""}. ${cfg.standing.enabled ? `If a shipper pays you in ${num(perk.netDays)} days because of your standing, its invoice costs more to sell. That fee starts at ${pct(cashAt(Math.max(0, k.termsDays - perk.netDays)), 1)}. ` : ""}If you have a factoring contract, the fee starts from the contract's rate instead. You can sell invoices from shippers and from brokers who have posted a bond, which is money set aside to back what they owe. You can't sell an invoice owed by another player's shipping company. An invoice that's due today just gets paid.`),
      table(
        ["Days since delivery", "Fee", `On a ${fd(pay)} invoice`],
        [0, 10, 20, oldest].map((d) => [num(d), pct(cashAt(d), 1), fd(pay * cashAt(d))]),
      ),
      h3("Factoring", "factoring"),
      p(`With a ${term("factoring-contract", "factoring contract")}, a finance company pays every invoice on delivery, for every truck you run, for ${num(c.months)} game months. Your fleet size when you sign sets its share, and that share stays the same for the whole contract:`),
      table(
        ["Trucks running", "Its share of each load"],
        fleets.map((n) => [num(n), pct(rateAt(n), 1)]),
        `The share falls steadily between ${num(c.rateByTrucks[0]![0])} and ${num(c.rateByTrucks[c.rateByTrucks.length - 1]![0])} trucks.`,
      ),
      list([
        `<b>There's no early exit.</b> If you ask for net or quick pay, the contract runs to its end and then switches to what you asked for. If you don't ask for anything, it switches to waiting.`,
        `<b>Renewing</b> starts a new contract, at the rate for the fleet you have then.`,
        `It pays you on delivery for invoices from shippers and from brokers with a bond. An invoice owed by a player's shipping company still waits for its day.`,
        `If a shipper pays you faster because of your standing, its loads also cost less to factor.`,
      ]),

      h2("Who's paying you"),
      p(`An invoice is only as good as whoever owes it. In LANES, three kinds of companies can owe you money:`),
      list([
        `<b>Shippers the world runs</b> always pay on the day they're supposed to. You can use quick pay, cash now or factoring on their invoices.`,
        `<b>Brokers</b> back their invoices with a bond, so you can use cash now and factoring on them too (${link("brokers")}).`,
        `<b>Another player's shipping company</b> doesn't have a bond behind its invoices yet. You wait for the day they're due. You can't use cash now on them, and a factoring contract doesn't buy them.`,
      ]),
      p(`If you own two companies, invoices between them always wait the full term.`),

      h2("Choosing"),
      table(
        ["Your situation", "A sensible choice"],
        [
          [`On the lessor's truck`, `There's nothing to choose. You're paid on delivery.`],
          [`The first truck you own, with a month of costs in cash`, `Wait. You keep every FD, and your cash covers the gap.`],
          [`The first truck you own, but low on cash`, `Quick pay until you've built up some cash, then switch back. There's no contract to get out of.`],
          [`A bill is due before an invoice pays`, `Cash now on that one invoice.`],
          [`A growing fleet, always short of cash`, `Factoring. The bigger your fleet, the smaller its share.`],
        ],
      ),
      p(`Waiting costs nothing on a shipper's own freight. The shippers the world runs pay every invoice in full, on the day it's due.`),

      h2("A load, four ways"),
      p(`Here's one load on a truck you own. It's a day's drive (${num(miles)} miles) out of an even market in a new world:`),
      example({
        title: `${fd(pay)} of pay`,
        lines: [
          { say: `Wait: paid in ${num(k.termsDays)} days`, fig: fd(pay) },
          { say: `Quick pay: paid on delivery, minus ${pct(k.quickPayPct)}`, fig: fd(pay * (1 - k.quickPayPct)) },
          { say: `Cash now, ${num(10)} days after delivery`, fig: fd(pay * (1 - cashAt(10))) },
          { say: `Factoring, one truck: paid on delivery, minus ${pct(rateAt(1))}`, fig: fd(pay * (1 - rateAt(1))) },
        ],
        note: `This is before the trip's own costs. Whichever way you choose, the ${fee.enabled ? `${pct(fee.share)} settlement fee and the ` : ""}costs come out the same.`,
      }),
      timeline(
        [
          { at: 0, label: "Delivered: quick pay, factoring", tone: "good" },
          { at: 10, label: "Cash now, at a fee" },
          { at: k.termsDays, label: "Net: paid in full", tone: "accent" },
        ],
        { from: 0, to: k.termsDays, unit: (d) => `day ${num(d)}`, caption: "When the money for the same load arrives." },
      ),

      h2("The pay card", "the-pay-card"),
      p(`When you deliver a load, its ${term("pay-card", "pay card")} opens. Here's what each line means:`),
      list([
        `<b>The load</b>: what it paid, which is the rate times the miles.`,
        `<b>Fuel</b>, <b>Tolls</b>, <b>Driver's pay</b> and <b>Truck upkeep</b>: what the trip cost you.`,
        `<b>The lessor's ${pct(lease)}</b>: its share, if you're on a leased truck.`,
        ...(fee.enabled ? [`<b>The settlement fee, ${pct(fee.share)}</b>: what the market charges to process the payment for the load.`] : []),
        `<b>Held toward your own truck (kept)</b>: what the lessor held back for your deposit, if there was any.`,
        `<b>Yours</b>: what's left for you, and whether it's in your account now or due on a later date.`,
      ]),
      julia(`The pay card is the most honest screen in the game. If a lane looks good on the board and bad on the card, believe the card.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Money tab", control: "Getting paid ›" }, [
        p(`The row says how you're getting paid now. It opens three cards, <b>Wait ${num(k.termsDays)} days</b>, <b>Quick pay</b> and <b>Factoring</b>, and each one shows what it would cost on your average load. <b>The terms</b> has the fine print. The card you're using now says <b>Current</b>.`),
      ]),
      inLanes({ screen: "Money tab", control: "what you're owed" }, [
        p(`This lists each open invoice, the day it pays, and <b>Cash now</b> with today's fee. <b>What you can do</b> adds up how much cash you could raise today.`),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>On the lessor's truck, none of this affects you yet.</b> You're paid on delivery.`,
        `<b>The first truck you own changes your cash flow.</b> You'll have about a month of invoices waiting while the bills keep coming. Plan for that before you buy (${link("your-first-truck")}).`,
        `<b>Cash now is for a gap, not a habit.</b> Selling one invoice to cover a bill makes sense. Selling every invoice, every time, is just quick pay at a worse price.`,
        `<b>Factoring gets cheaper as you grow,</b> but the contract holds you for the full term. Sign it when you're sure.`,
      ]),
      h2("Common mistakes"),
      list([
        `Buying a truck with just enough cash, then running short while you wait on the first invoices.`,
        `Signing up for factoring because of one tight week, then paying its share for ${num(c.months)} months.`,
        `Paying a fee to cash an invoice the day before it would have paid anyway.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("where-fd-goes")}. In the real world: ${link("how-carriers-get-paid")}.`,
        `After this: ${link("the-weekly-bill")}, then ${link("credit-and-loans")}.`,
        `Related: ${link("leasing")}, ${link("standing")}, ${link("going-broke")}.`,
      ]),
      p(`Every figure here is in FD. In a test world, FD is play money.`),
    ],
  });
};
