import type { EconomyConfig } from "@lanes/config";
import { article, bars, days, example, fd, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, term, timeline } from "../../kit.js";

/** Z4. Invoices, net terms, quick pay, factoring and cash flow; and how LANES pays a carrier. */
export default (cfg: EconomyConfig) => {
  const k = cfg.token.payment;
  // population.humansOnly: no brokerage is run by the game (game.ts openingPopulation: brokers 0; agents ruleBots.ts
  // gameJoins), so every broker is a player's, whose paper is paid from its cash, then its bond (receivables.ts
  // settleBrokerPaper); the shippers are the game's.
  const humansOnly = cfg.population.humansOnly.enabled;
  const brokerPays = humansOnly ? ` Every broker here is a brokerage run by a player. It pays from its own cash first, then from its bond.` : "";
  const terms = k.termsDays;
  const fc = k.factoring.contract;
  const [lo, hi] = [fc.rateByTrucks[0]!, fc.rateByTrucks[fc.rateByTrucks.length - 1]!];
  const cn = k.cashNow;
  const q = cfg.standing.perks;
  // The example: one invoice, four ways to turn it into cash.
  const INV = 2_400;
  const AGE = 5;
  const quick = INV * (1 - k.quickPayPct);
  const factored = INV * (1 - lo[1]);
  const cashNowRate = cn.spotPct + Math.min(cn.agingCap, cn.agingPerDay * AGE);
  const cashNow = INV * (1 - cashNowRate);
  // A month of a one-truck company's cash on net terms: a load a few days, costs as they come.
  const COSTS = 1_500;
  const EVERY = 3;
  const loadsInTerm = Math.floor(terms / EVERY);
  const gap = loadsInTerm * COSTS;
  return article({
    id: "how-carriers-get-paid",
    section: "from-zero",
    title: "How carriers get paid",
    summary: "Invoices, net terms, quick pay, factoring and the cash-flow gap between hauling a load and seeing its money, in trucking and in LANES.",
    level: "basics",
    body: [
      p(`Here's a fact that surprises everyone new to trucking: a carrier can be profitable on paper and still run out of money. The loads pay well. The money just arrives weeks after the diesel, the driver and the insurance were paid for. Getting paid is a skill too, and it decides who survives their first months.`),
      fromZero(
        [
          p(`Imagine a job where you buy your own lunch, your own gas and your own tools every day, and your boss pays you a month later. Your wage is fine. But for that first month you're living on savings, and if you run out before the first paycheck, the wage doesn't help you.`),
          p(`That's what it's like for a carrier that owns its truck.`),
        ],
        "Paid a month late",
      ),
      h2("Invoices and net terms"),
      p(`When a load is delivered the carrier sends an ${term("invoice")} with the proof of delivery. The shipper or broker pays on ${k.enabled ? term("net-terms", "terms") : "terms"}: "net thirty" means within thirty days of the invoice; some pay sooner, some later, and some slower than they promised. Until it's paid, the money is a <b>receivable</b>: it's real and it's yours, but you can't spend it yet.`),
      p(`In LANES, when you own the truck, the shipper or broker pays ${days(terms)} after delivery. The game sends the invoice the moment the load is delivered, and the ${humansOnly ? "game's shippers" : "computer-run shippers and brokers"} always pay it on the day it's due.${brokerPays}${cfg.standing.enabled ? ` Once a market rates you highly enough (tier ${num(q.netTier)} of its ${term("standing")}), its own freight pays in ${days(q.netDays)} instead.` : ""} When you're driving the truck you lease from the ${term("lessor")}, there's no wait at all${k.lessorPaysOnDelivery ? ". The lessor pays you on delivery and collects on the invoice itself. That's part of what you get for its share" : ""}.`),
      timeline(
        [
          { at: 0, label: "Load delivered" },
          { at: 0, label: "Invoice sent", tone: "accent" },
          ...(cfg.standing.enabled ? [{ at: q.netDays, label: `Due, at standing tier ${num(q.netTier)}`, tone: "good" as const }] : []),
          { at: terms, label: "Due, on usual terms", tone: "sun" },
        ],
        { from: 0, to: terms, unit: (d) => `Day ${Math.round(d)}`, caption: "When an invoice on your own truck turns into cash." },
      ),
      p(`Real carriers also worry about whether they'll be paid at all. Brokers and shippers go under, or pay slowly, and carriers check a customer's payment record before hauling for it. That's one more reason small carriers like factoring, which means selling their invoices: the factor that buys them checks out the customer and chases the money.`),
      ...(cfg.freeEntry.leases.byValue.enabled
        ? [
            h3("On the lessor's truck"),
            p(`Paid on delivery doesn't mean paid in full. The lessor keeps its ${pct(cfg.costs.npcLeaseShareOfGross)} share, and until your deposit is paid up, it also holds back ${pct(cfg.freeEntry.leases.byValue.escrowShareOfPay)} of each load's pay. That money is still yours: ${cfg.freeEntry.leases.byValue.depositToPurchase ? "it goes toward your first truck when you buy one" : "you get it back when you return the truck"} (${link("leasing")}). You just can't spend it yet, so don't count it when you count your cash.`),
          ]
        : []),
      h2("Getting paid sooner"),
      p(`Normally, you wait. If you can't, you can pay to get your money sooner, and the price is a slice of the invoice.`),
      h3("Quick pay"),
      p(`Many brokers offer ${k.enabled ? term("quick-pay", "quick pay") : "quick pay"}: they'll pay in a day or two if you give up a small percentage. In LANES, quick pay means each new load pays on delivery, minus ${pct(k.quickPayPct)}. There's no contract, so you can switch to it and back whenever you like. Invoices that are already open keep their due dates.`),
      ...(fc.enabled
        ? [
            h3("Factoring"),
            p(`A ${term("factoring")} company buys a carrier's invoices: it pays most of each one now, collects the full amount from the shipper later, and keeps the difference. Many small carriers factor every load, for years, because steady cash is worth more to them than the fee.`),
            p(`In LANES, you sign a contract with an outside factor for ${num(fc.months)} game months${fc.wholeFleet ? ", covering every truck you run" : ""}, and you can't get out of it early. The factor pays every invoice on delivery and keeps ${pct(lo[1])} of each one if you have one truck. That drops to ${pct(hi[1], 1)} at ${num(hi[0])} trucks, so bigger fleets get a better rate. You can't use quick pay while the contract is running. When it ends, it renews if you asked it to. If you didn't, you go back to net terms or quick pay.`),
          ]
        : []),
      ...(cn.enabled
        ? [
            h3("Cash now"),
            p(`There's one more door: you can sell a single open invoice today. In LANES, <b>cash now</b> costs at least ${pct(cn.spotPct)} of the invoice, and up to ${pct(cn.agingCap)} more as the invoice gets older. Under a factoring contract it starts from the contract's rate instead. It's the fire exit, not the front door.`),
          ]
        : []),
      example({
        title: `One ${fd(INV)} invoice, four ways`,
        lines: [
          { say: `Net terms: the whole invoice, ${days(terms)} later`, fig: fd(INV) },
          { say: `Quick pay: on delivery, less ${pct(k.quickPayPct)}`, fig: fd(quick) },
          ...(fc.enabled ? [{ say: `Factoring, one truck: on delivery, less ${pct(lo[1])}`, fig: fd(factored) }] : []),
          ...(cn.enabled ? [{ say: `Cash now, ${days(AGE)} after delivery: less ${pct(cashNowRate, 1)}`, fig: fd(cashNow) }] : []),
        ],
        note: `Every fee is money gone for good. Paying it to keep a truck moving can be a good trade; paying it out of habit is a slow leak.`,
      }),
      bars(
        [
          { label: "Net", value: INV, tone: "good", text: `${fd(INV)}, later` },
          { label: "Quick pay", value: quick, tone: "plain", text: fd(quick) },
          ...(fc.enabled ? [{ label: "Factoring", value: factored, tone: "plain" as const, text: fd(factored) }] : []),
          ...(cn.enabled ? [{ label: "Cash now", value: cashNow, tone: "warn" as const, text: fd(cashNow) }] : []),
        ],
        { unit: (x) => fd(x), caption: "What reaches your cash from the same invoice." },
      ),
      h2("The cash-flow gap"),
      p(`The moment you own a truck, the lessor stops paying you on delivery, but your costs keep coming just like before: fuel at the pump, your draw (your own pay as the driver), repairs, the weekly bills. Until that first invoice comes due, money only goes out.`),
      example({
        title: `The first ${days(terms)} on your own truck, on net terms`,
        lines: [
          { say: `Say a load every ${days(EVERY)}, each costing about ${fd(COSTS)} in fuel, upkeep and bills`, fig: `${num(loadsInTerm)} loads` },
          { say: `Costs paid before the first invoice comes due`, fig: fd(gap), op: "=" },
        ],
        note: `These figures are made up, but they're ordinary. The pay is coming. The question is whether your cash lasts until it gets here.`,
      }),
      p(`That's why the Guide tells you to have a month of costs in cash before you buy. The other ways to get through it are the ones above: quick pay or factoring from the first day, or cash now for a bad week.`),
      inLanes({ screen: "More › Finance", control: "Getting paid" }, [
        p(`Pick net terms, quick pay or a factoring contract here. The Money tab shows <b>Owed to you</b>: every open invoice and its due day, with <b>Cash now</b> beside each one you can sell. The pay card after each delivery says what the load paid and where it went.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Plan the gap before you buy.</b> The first truck you own is paid on net terms, not on delivery: add up the weeks of costs you'll carry before the first invoice comes in, and keep that much cash on top of the price.`,
        `<b>Fees add up.</b> Even a small one takes its cut out of every load you haul. Factoring suits a company that needs steady cash; quick pay suits a company that needs it now and then.`,
        `<b>A receivable isn't a reserve.</b> When you add up what you have, count your cash. Count an invoice only from the day it's due.`,
      ]),
      h2("Common mistakes"),
      list([
        `Buying a truck with all your cash because the loads "pay well". They do, in ${days(terms)}.`,
        `Signing a factoring contract for one bad week. It runs its full term.`,
        `Cashing invoices that are nearly due. A few days' wait is usually cheaper than the fee.`,
      ]),
      julia(`Profit is an opinion; cash is a fact. I say that kindly, and usually right before someone buys a truck.`, "concerned"),
      h2("In LANES"),
      list([
        `<b>Kept:</b> invoices on delivery, net terms, quick pay at a fee, factoring by contract with better rates for bigger fleets, and the cash gap a new owner has to carry.`,
        humansOnly
          ? `<b>Simplified:</b> the game's shippers pay in full on the due day, and nobody disputes an invoice.`
          : `<b>Simplified:</b> the computer-run shippers and brokers pay in full on the due day; nobody disputes an invoice or pays it slow.`,
        `<b>Read next:</b> ${link("what-a-truck-costs", "what a truck costs")}, then ${link("getting-paid", "getting paid")} for every option on the screen.`,
      ]),
    ],
  });
};
