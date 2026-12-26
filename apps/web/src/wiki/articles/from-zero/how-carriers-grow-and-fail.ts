import type { EconomyConfig } from "@lanes/config";
import { article, days, enginePay, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, table, term, timeline } from "../../kit.js";

/** Z14: how a trucking company starts, grows and fails, and the same road in LANES. */
export default (cfg: EconomyConfig) => {
  const L = cfg.freeEntry.leases;
  const bv = L.byValue;
  const lessor = cfg.costs.npcLeaseShareOfGross;
  const ef = cfg.equipmentFinance.purchase;
  const col = ef.collateral;
  const ins = cfg.insolvency;
  const terms = cfg.token.payment.termsDays;

  // Worked example 1: the first truck's lease, priced by its value (freeEntry.leases.byValue), on one day's load at the base rate.
  const rigList = cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van;
  const leaseValue = bv.starterValueShare * rigList;
  const deposit = bv.depositShare * leaseValue;
  const weekMin = bv.weeklyShareOfValue * leaseValue; // the free path's truck: the share of its value alone (economics.ts weeklyMinimumRentFd)
  const dayMiles = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  // A day's load: an even market's reference in a new world, as the engine prices it (kit.ts enginePay).
  const dayRate = enginePay(cfg).board({ miles: dayMiles }).ref;
  const dayPay = dayMiles * dayRate;
  const lessorCut = dayPay * lessor;
  const heldBack = dayPay * bv.escrowShareOfPay;
  const loadsToFill = Math.ceil(deposit / heldBack);

  // Worked example 2: a new rig at list on a purchase loan, for a company whose authority is under a year old.
  const fresh = col.enabled ? col.newBusiness.downAdd : 0;
  const downBest = Math.min(col.enabled ? col.maxDownShare : 1, ef.downShare[0] + fresh);
  const downWeak = Math.min(col.enabled ? col.maxDownShare : 1, ef.downShare[1] + fresh);
  const loanAt = (down: number) => rigList * (1 - down);
  const cashAt = (down: number) => rigList * down + loanAt(down) * ef.stakeShare + (cfg.costs.salesTax.enabled ? rigList * cfg.costs.salesTax.pct : 0);

  return article({
    id: "how-carriers-grow-and-fail",
    section: "from-zero",
    title: "How carriers grow and fail",
    summary: "From one driver with a leased truck to a fleet, and the ways it goes wrong: leasing on, buying, borrowing, cash flow and failure, in the real world and in LANES.",
    level: "basics",
    body: [
      p(`Trucking is one of the easiest businesses to start and one of the easiest to lose. A truck, a licence and an insurance policy put you on the board. Keeping cash in the bank while the bills arrive before the money does is the hard part. Many carriers that fail weren't losing money on their loads; they ran out of cash before they were paid for them.`),
      fromZero(
        [
          p(`Imagine opening a café where you buy the coffee beans today, sell the coffee tomorrow, and the customer pays you next month. You can sell a lot of coffee and still not make rent. That's trucking's cash-flow problem in one sentence.`),
        ],
        "A café that gets paid next month",
      ),
      h2("Starting out"),
      p(`Most people come into trucking as drivers. Many then become an ${term("owner-operator")}: someone who owns, or is buying, their own truck. There are two ways to run one:`),
      list([
        `<b>Leased on.</b> In a ${term("lease-on")}, the owner-operator runs under a bigger carrier's authority and insurance, and the carrier keeps a share of each load's pay. Less paperwork, less freedom, and a steady supply of freight.`,
        `<b>Own authority.</b> The owner-operator gets their own numbers (${link("authority-insurance-tax")}), insurance and customers, and keeps the whole rate, and the whole risk.`,
      ]),
      p(`Some carriers also offer lease-purchase deals, where a driver pays for a truck out of their earnings over a few years. They can be a way in or a trap, depending entirely on the terms.`),
      h2("Growing"),
      p(`A carrier grows a truck at a time: buy another, hire a driver for it, find freight for both. Somewhere around a handful of trucks the owner stops driving and starts dispatching; a little later they need someone else to dispatch. Each step adds costs that don't move with the miles: insurance, an office, a yard, salaries. A ${term("fleet")} has to keep all its trucks busy to carry them.`),
      p(`Trucks are usually bought on credit. The lender holds the truck as security, and if payments stop, it takes the truck back: a ${term("repossession")}. To even out cash flow, many small carriers sell their invoices to a factoring company for cash now, at a discount (${link("how-carriers-get-paid")}).`),
      h2("Failing"),
      p(`Carriers rarely fail from one bad load. They fail from a squeeze: rates fall in a slump while the truck payments don't; diesel jumps; a big customer pays late; a crash or a lawsuit lands on a thin balance sheet. The most common story of all is growth bought at the top of a boom: new trucks arrive just as rates fall, with their payments already running (${link("seasons-and-cycles")}).`),
      flow(
        [
          { label: "Rates fall", tone: "warn" },
          { label: "Cash runs thin", via: "bills don't" },
          { label: "Payments missed", tone: "bad", via: "then" },
          { label: "Trucks taken", tone: "bad", via: "the lender" },
        ],
        { caption: "The usual way down: not a loss, a squeeze." },
      ),
      julia(`I watched a man buy four trucks in a boom with a grin and sell three in the slump with a different expression. The fourth he kept. It was paid for.`),
      h2("How LANES does it"),
      h3("Step one: the lessor's truck"),
      p(`Every player's company in the live world starts on the NPC lease: a Workhorse with a dry van, with you driving. It works like a lease-on: the ${term("lessor")} takes ${pct(lessor)} of every load's pay and pays for major repairs, and you're paid the day you deliver.${bv.enabled ? ` The lease values the truck at ${pct(bv.starterValueShare)} of a new rig, and a week whose shares come to less than ${pct(bv.weeklyShareOfValue, 1)} of that value pays the difference. The lessor also holds back ${pct(bv.escrowShareOfPay)} of each load's pay as a deposit until it holds ${pct(bv.depositShare)} of the truck's value. The deposit isn't a cost: it's yours${bv.depositToPurchase ? ", and it counts toward your first truck of your own" : ", paid back when the truck goes back"}.` : ""}`),
      ...(bv.enabled
        ? [
            example({
              title: "The first truck's lease",
              lines: [
                { say: `The truck as the lease values it: ${pct(bv.starterValueShare)} of a new Workhorse and dry van at ${fd(rigList)}`, fig: fd(leaseValue) },
                { say: `The deposit the lessor will hold, ${pct(bv.depositShare)} of that`, fig: fd(deposit) },
                { say: `The least a week's shares must come to`, fig: fd(weekMin) },
                { say: `A day's load in an even market, in a new world: ${mi(dayMiles)} at ${perMile(dayRate)}`, fig: fd(dayPay) },
                { say: `The lessor's share of it`, fig: fd(lessorCut), op: "−" },
                { say: `Held back toward the deposit`, fig: fd(heldBack), op: "−" },
              ],
              result: { say: `Loads like it to fill the deposit`, fig: num(loadsToFill), op: "=" },
              note: `Fuel and your own costs come out of what's left. Once the deposit is full, the hold-back stops and the whole remainder is yours.`,
            }),
          ]
        : []),
      h3("Step two: a truck of your own"),
      p(`Owning ends the lessor's cut. The used lot sells worn rigs for a fraction of a new one; the dealer sells new ones after a wait. ${ef.enabled ? `A purchase loan covers what you don't put down: ${pct(ef.downShare[0])}–${pct(ef.downShare[1])} down by your credit score${col.enabled ? `, ${pct(col.newBusiness.downAdd)} more while your authority is under ${col.newBusiness.years === 1 ? "a year" : `${col.newBusiness.years} years`} old, and more for an older or high-mileage truck` : ""}, a stake of ${pct(ef.stakeShare)} of the loan locked until it's repaid, and weekly payments over ${num(ef.termWeeks)} weeks.` : ""} The catch: on your own truck, shippers pay ${days(terms)} after delivery, while fuel and wages land as they come. Have a month of costs in cash before you buy.`),
      ...(ef.enabled
        ? [
            table(
              ["A new rig at list, your authority under a year old", "Strongest credit", "Weakest credit"],
              [
                ["Down payment", `${pct(downBest)}: ${fd(rigList * downBest)}`, `${pct(downWeak)}: ${fd(rigList * downWeak)}`],
                ["The loan", fd(loanAt(downBest)), fd(loanAt(downWeak))],
                [`Stake, ${pct(ef.stakeShare)} of the loan`, fd(loanAt(downBest) * ef.stakeShare), fd(loanAt(downWeak) * ef.stakeShare)],
                ...(cfg.costs.salesTax.enabled ? [[`Sales tax, ${pct(cfg.costs.salesTax.pct)}, in cash`, fd(rigList * cfg.costs.salesTax.pct), fd(rigList * cfg.costs.salesTax.pct)]] : []),
                ["Cash at signing", `<b>${fd(cashAt(downBest))}</b>`, `<b>${fd(cashAt(downWeak))}</b>`],
              ],
              cfg.costs.newEquipmentTax.enabled && cfg.costs.newEquipmentTax.firstNewFree ? "A company's first new truck is free of the new equipment tax, so none is shown." : undefined,
            ),
          ]
        : []),
      h3("Step three: a fleet"),
      list([
        `<b>Drivers</b> for every truck past your own (${link("drivers-and-dispatchers")}).`,
        `<b>Dispatchers</b> once you pass the ${num(cfg.labor.owner.span)} trucks you can run yourself.`,
        `<b>Overhead</b> from your ${num(cfg.fleetOverhead.brackets[0]!.fromTruck)}th truck on: ${fd(cfg.fleetOverhead.brackets[0]!.weeklyFd)} a week for each truck from there, more a truck in each higher bracket (${link("the-weekly-bill")}).`,
        `<b>Yard rent</b> at your home hub for every truck past the first.`,
        `<b>Extra leases</b>, once you own a truck: up to ${num(L.maxPerCompany)} more of the lessor's trucks, at the same ${pct(lessor)}, for at least ${days(L.minTermDays)} each${bv.enabled ? `, each with a deposit of ${pct(bv.depositShare)} of a new rig's value paid up front (${fd(bv.depositShare * rigList)} for a Workhorse and dry van) and handed back with the truck` : ""}.`,
      ]),
      h3("When it goes wrong"),
      p(`LANES checks every company each week. More than ${fd(ins.debtLimitFd)} in the red at ${num(ins.weeksInDebt)} weekly checks in a row${ins.countReserve && cfg.cashReserve.enabled ? ` (cash and the Reserve counted together${ins.windUpSettlesFully ? ", with the lease deposit" : ""})` : ""}, and the company is wound up: bidding stops, staff are let go, owned trucks are fire-sold from ${pct(ins.fireSaleStartPctOfValue)} of their value, ${pct(ins.fireSaleStepPctOfValue)} of it lower each week, never under ${pct(ins.fireSaleFloorPctOfValue)}. A loan that misses ${num(ef.missedToDefault)} payments defaults, and the lender takes the truck${ef.cure?.enabled ? ` unless you pay what's missed, and a late fee, by the next weekly check` : ""}. Then you start over on the lessor's truck, with whatever cash is left and no grant.`),
      timeline(
        Array.from({ length: ins.weeksInDebt }, (_, i) => ({ at: (i + 1) * 7, label: `Check ${i + 1}: in the red`, tone: i + 1 === ins.weeksInDebt ? ("bad" as const) : ("warn" as const) })),
        { from: 0, to: ins.weeksInDebt * 7 + 2, unit: (d) => `Day ${d}`, caption: `The road to a wind-up: ${num(ins.weeksInDebt)} weekly checks in a row, each over ${fd(ins.debtLimitFd)} in the red.` },
      ),
      p(`${link("going-broke")} has the wind-up in full, and ${link("grow-without-going-broke")} how to avoid it.${cfg.token.fees.enabled ? ` A weekly company fee left unpaid can close a company too, whatever its debts: ${link("when-a-fee-goes-unpaid")}.` : ""}`),
      h2("What it means for your decisions"),
      list([
        `<b>Cash first, trucks second.</b> A truck you can't keep running through a month of unpaid invoices is a truck you'll sell cheap.`,
        `<b>Grow into demand, not into a headline.</b> Order when you can see the freight for the truck when it arrives.`,
        `<b>Debt is a fixed cost.</b> Loan payments don't fall in a slump; rates do.`,
      ]),
      h2("Common mistakes"),
      list([
        `Buying the first truck the day you can afford the down payment, with nothing left for the weeks before the first invoice is paid.`,
        `Counting the lease deposit as spent money. It's savings toward your truck.`,
        `Reading a week in the red as the end. It takes ${num(ins.weeksInDebt)} in a row, past the limit, and the early ones are a warning to act on.`,
      ]),
      julia(`Growing slowly is boring, and boring is underrated. The trucks don't know you're in a hurry.`, "concerned"),
      inLanes({ screen: "Money tab", control: "cash, what's owed, this week" }, [
        p(`Money shows your cash, the invoices you're waiting on, this week's bills and your goals, with the next truck you could buy. The Dealer under More has the first-truck card, the used lot and the showroom; Finance has your loans and credit.`),
        p(`<b>What LANES keeps:</b> starting leased on, a deposit, the move to your own truck, credit, slow-paying customers, growth's fixed costs, repossession and failure. <b>What it simplifies:</b> one lessor with fixed terms, one lender, and a failed company that can start again on the lease. <b>Read next:</b> ${link("leasing")}, ${link("your-first-truck")}, ${link("credit-and-loans")}.`),
      ]),
      p(`Before this: ${link("drivers-and-dispatchers")}. After it: ${link("roads-and-weather")}.`),
    ],
  });
};
