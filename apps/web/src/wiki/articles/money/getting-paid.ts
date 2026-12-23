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
    summary: "When the money for a delivered load reaches your account, and the four ways to have it sooner: the lessor, quick pay, cash now and factoring.",
    level: "game",
    body: [
      p(`Delivering a load earns its pay. Receiving the pay is a separate event, and on your own truck it can be weeks later. How you choose to be paid decides how much cash you have on hand, and in trucking, cash on hand is what keeps the wheels turning while the invoices catch up.`),
      fromZero(
        [
          p(`In real trucking a carrier delivers, sends an <b>invoice</b> (the bill for the load) with the signed delivery receipt, and waits. Brokers and shippers commonly pay on ${term("net-terms", "net terms")}: thirty days or more after the invoice. Meanwhile the carrier has already paid for the fuel, the driver and the truck.`),
          p(`So carriers have ways to be paid sooner: a broker's ${term("quick-pay", "quick pay")}, where the broker pays in days for a small cut, or ${term("factoring")}, where a finance company buys the invoices outright and collects them itself. Many small carriers factor everything, because waiting a month is not something they can afford.`),
        ],
        "Delivered is not paid",
      ),

      h2("The rules in brief"),
      p(`The in-game Guide's own page, word for word:`),
      fromGuide(cfg, "paid").html,

      h2("On the lessor's truck: paid on delivery"),
      p(`If you drive a ${term("lessor")}'s truck, the lessor pays you the day you deliver, whatever terms you've chosen. The lessor already takes ${pct(lease)} of every load; paying you at once is part of that deal, and it collects the invoice itself. That's why a new company sees its money the moment a load is done.`),
      p(`While a lease's deposit is still short, the lessor also holds back part of each payment toward it. That money is yours, kept for your own truck, and the pay card says so (${link("leasing")}).`),

      h2("On your own truck: four ways"),
      table(
        ["How", "When the money arrives", "What it costs"],
        [
          [`<b>Wait</b> (net terms)`, `${num(k.termsDays)} game days after delivery: about ${num((k.termsDays * realH) / 24, 1)} real days at the live pace.`, `Nothing. All of it.`],
          [`<b>Quick pay</b>`, `On delivery, for every new load.`, `${pct(k.quickPayPct)} of each load.`],
          [`<b>Cash now</b>`, `Today, for one open invoice you pick.`, `From ${pct(cn.spotPct)} of it, more the older it is.`],
          [`<b>Factoring</b>`, `On delivery, for every truck, for ${num(c.months)} game months.`, `From ${pct(rateAt(1))} of each load, less for a bigger fleet.`],
        ],
      ),
      h3("Waiting"),
      p(`The default. Each delivery becomes an open invoice under Money with the day it pays. You get every FD, but your costs land as they come: fuel at the pump, the driver every week, the truck's bills. Before you buy a truck, have a month of costs in cash.${cfg.standing.enabled ? ` A shipper whose ${term("standing")} you've earned to tier ${num(perk.netTier)} pays its own freight in ${num(perk.netDays)} days instead.` : ""}`),
      h3("Quick pay"),
      p(`Each new load is paid on delivery, less ${pct(k.quickPayPct)}. No contract: switch back any time. Invoices already open keep their dates.`),
      h3("Cash now", "cash-now"),
      p(`${term("cash-now", "Cash now")} sells one open invoice today. The fee is ${pct(cn.spotPct)} of it, plus ${pct(cn.agingPerDay, 1)} for each day since the delivery, up to ${pct(cn.agingCap)} more${capDays < k.termsDays ? ` (after ${num(capDays)} days)` : ""}. Under a factoring contract it starts from the contract's rate instead. It works on paper from shippers and from brokers who have posted a bond; another player's shipping company's invoices can't be sold, and an invoice due today just pays.`),
      table(
        ["Days since delivery", "Fee", `On a ${fd(pay)} invoice`],
        [0, 10, 20, oldest].map((d) => [num(d), pct(cashAt(d), 1), fd(pay * cashAt(d))]),
      ),
      h3("Factoring", "factoring"),
      p(`A ${term("factoring-contract", "factoring contract")}: a finance house pays every invoice on delivery, for every truck you run, for ${num(c.months)} game months. Its share is set by your fleet when you sign and fixed for the term:`),
      table(
        ["Trucks running", "Its share of each load"],
        fleets.map((n) => [num(n), pct(rateAt(n), 1)]),
        `A straight line between ${num(c.rateByTrucks[0]![0])} and ${num(c.rateByTrucks[c.rateByTrucks.length - 1]![0])} trucks.`,
      ),
      list([
        `<b>No early exit.</b> Ask for net or quick pay and the contract runs to its end, then lapses into what you asked for. Ask for nothing and it lapses into waiting.`,
        `<b>Renewing</b> is a new term at the rate your fleet sets then.`,
        `It buys shippers' paper and bonded brokers' on delivery. A player shipper's invoice still waits for its day.`,
        `A shipper's quicker terms (the standing perk) make its loads cheaper to factor, in step.`,
      ]),

      h2("Who's paying you"),
      p(`An invoice is only as good as whoever owes it. In LANES there are three kinds of payer:`),
      list([
        `<b>Shippers the world runs</b> always pay on their day. Their paper can be quick-paid, cashed or factored.`,
        `<b>Brokers</b> stand behind their invoices with a bond, so their paper can be cashed and factored too (${link("brokers")}).`,
        `<b>Another player's shipping company</b> has no bond behind its invoices yet. They wait for their day: no cash now, and a factoring contract doesn't buy them.`,
      ]),
      p(`Invoices between two companies of your own always wait their full term.`),

      h2("Choosing"),
      table(
        ["Your situation", "A sensible choice"],
        [
          [`On the lessor's truck`, `Nothing to choose: paid on delivery.`],
          [`First own truck, a month of costs in cash`, `Wait. Every FD is yours, and the cash covers the gap.`],
          [`First own truck, thin on cash`, `Quick pay until the cash builds, then switch back. No contract to undo.`],
          [`One bill due before an invoice pays`, `Cash now on that one invoice.`],
          [`A growing fleet, always short of cash`, `Factoring. The bigger the fleet, the smaller its share.`],
        ],
      ),
      p(`Waiting costs nothing on a shipper's own freight: the shippers the world runs pay every invoice in full on its day.`),

      h2("A load, four ways"),
      p(`One load, a day's drive (${num(miles)} miles) out of an even market in a new world, on a truck you own:`),
      example({
        title: `${fd(pay)} of pay`,
        lines: [
          { say: `Wait: in ${num(k.termsDays)} days`, fig: fd(pay) },
          { say: `Quick pay: on delivery, less ${pct(k.quickPayPct)}`, fig: fd(pay * (1 - k.quickPayPct)) },
          { say: `Cash now, ${num(10)} days after delivery`, fig: fd(pay * (1 - cashAt(10))) },
          { say: `Factoring, one truck: on delivery, less ${pct(rateAt(1))}`, fig: fd(pay * (1 - rateAt(1))) },
        ],
        note: `Before the trip's own costs. Whichever way, the ${fee.enabled ? `${pct(fee.share)} settlement fee and the ` : ""}costs come off the same.`,
      }),
      timeline(
        [
          { at: 0, label: "Delivered: quick pay, factoring", tone: "good" },
          { at: 10, label: "Cash now, at a fee" },
          { at: k.termsDays, label: "Net: paid in full", tone: "accent" },
        ],
        { from: 0, to: k.termsDays, unit: (d) => `day ${num(d)}`, caption: "When the same load's money arrives." },
      ),

      h2("The pay card", "the-pay-card"),
      p(`When a load is delivered, its ${term("pay-card", "pay card")} opens. Line by line:`),
      list([
        `<b>The load</b>: what it paid, the rate times the miles.`,
        `<b>Fuel</b>, <b>Tolls</b>, <b>Driver's pay</b> and <b>Truck upkeep</b>: the trip's own costs.`,
        `<b>The lessor's ${pct(lease)}</b>, on a leased truck.`,
        ...(fee.enabled ? [`<b>The settlement fee, ${pct(fee.share)}</b>: the market's fee for settling the load.`] : []),
        `<b>Held toward your own truck (kept)</b>: the deposit hold, where it applies.`,
        `<b>Yours</b>: what's left, and whether it's in your account now or due on a date.`,
      ]),
      julia(`The pay card is the most honest screen in the game. If a lane looks good on the board and bad on the card, believe the card.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Money tab", control: "Getting paid ›" }, [
        p(`The row says how you're paid now. It opens the cards: <b>Wait ${num(k.termsDays)} days</b>, <b>Quick pay</b> and <b>Factoring</b>, each with what it would cost on your average load, and <b>The terms</b> for the small print. The one in use says <b>In force</b>.`),
      ]),
      inLanes({ screen: "Money tab", control: "what you're owed" }, [
        p(`Each open invoice, the day it pays, and <b>Cash now</b> for its fee today. <b>What you can do</b> sums up the cash you could raise today.`),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>On the lessor's truck, none of this applies yet.</b> You're paid on delivery.`,
        `<b>Your first owned truck changes your cash flow.</b> A month of invoices waiting while the bills arrive. Plan for it before you buy (${link("your-first-truck")}).`,
        `<b>Cash now is for a gap, not a habit.</b> One invoice to cover a bill is sensible; every invoice, every time, is quick pay at a worse price.`,
        `<b>Factoring gets cheaper as you grow,</b> but a contract binds you for the term. Sign it when you're sure.`,
      ]),
      h2("Common mistakes"),
      list([
        `Buying a truck with just enough cash, then running short while the first invoices wait.`,
        `Signing factoring for one tight week and paying its share for ${num(c.months)} months.`,
        `Cashing an invoice the day before it pays anyway.`,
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
