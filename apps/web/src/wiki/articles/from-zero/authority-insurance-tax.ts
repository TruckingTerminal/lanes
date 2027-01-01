import { orLoads } from "../../../brokerrules.js";
import type { EconomyConfig } from "@lanes/config";
import { article, days, example, fd, fromZero, gal, h2, h3, inLanes, julia, link, list, num, p, pct, stack, table, term } from "../../kit.js";

/** Z10: the paperwork of being a carrier: authority, insurance and the taxes, then how LANES keeps each. */
export default (cfg: EconomyConfig) => {
  const ins = cfg.insurance;
  const k = cfg.safety.crash;
  const pd = cfg.assets.physicalDamage;
  const tax = cfg.costs;
  const net = tax.newEquipmentTax;
  const authority = cfg.permits.carrierAuthorityFd;
  const grant = cfg.company.startingGrantFd;
  const year = cfg.time.daysPerSeason;

  // Worked example: a year's paperwork on one owned new Workhorse with a dry van, at list, a satisfactory record, a garaging
  // factor and an insurance market of 1.
  const rig = cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van;
  const premium = ins.baseAnnualPerTruck * ins.rating.satisfactory;
  const physical = pd.annualShareOfValue * rig;
  const gallons = ins.loadedMilesPerYear / cfg.tractors.workhorse.mpg;
  const fuelTax = tax.fuelTax.enabled ? gallons * tax.fuelTax.perGal : 0;
  const yearTotal = authority + premium + physical + fuelTax;
  const salesTax = tax.salesTax.enabled ? rig * tax.salesTax.pct : 0;
  const newTax = net.enabled ? rig * net.pct : 0;

  return article({
    id: "authority-insurance-tax",
    section: "from-zero",
    title: "Authority, insurance and tax",
    summary: "The paperwork every carrier needs: the numbers that let it haul, the insurance that pays when things go wrong, the taxes on fuel and trucks, and how LANES handles each one.",
    level: "basics",
    body: [
      p(`Anyone can buy a truck. Hauling other people's freight for money is another matter: it takes a license, insurance that a lawyer would call adequate, and an ongoing relationship with several tax offices. None of it is glamorous, but you can't haul off the board without it.`),
      fromZero(
        [
          p(`Think of a carrier as a small airline with one plane. Before the first paying passenger, it needs permission to fly for hire, insurance big enough to cover a disaster, and a way to pay its fuel and equipment taxes. Trucking works the same way, on a smaller and louder scale.`),
        ],
        "Before the first load",
      ),
      h2("The numbers that let you haul"),
      p(`In the United States, a company that runs trucks across state lines registers with the federal regulator for trucking, and it needs two things before it hauls for pay:`),
      list([
        `A ${term("registration-number")}: the company's safety identity. Inspections, crashes and audits are filed under it, so it's how regulators and the public look up a carrier.`,
        `Its ${term("authority")}: the permission to haul other people's freight for pay across state lines, on the public record. Brokers and shippers check that it's active before they hand over a load.`,
      ]),
      p(`A new authority is new in every sense. Many brokers won't give a carrier a load until its authority has been active for a while, and the regulators watch new carriers more closely in their first year or so. That's why the first months of a trucking company feel like being the new kid at a school where everyone checks your record.`),
      h2("Insurance"),
      p(`Trucks are heavy and crashes are expensive, so the law sets a minimum for a carrier's liability insurance, which pays for the harm its trucks do to other people and their property. For general freight hauled across state lines, the federal minimum is $750,000, and most brokers and shippers ask for $1 million. On top of that, carriers usually buy:`),
      list([
        `${term("cargo-insurance")}, which pays for the freight if it's lost, stolen or damaged in the carrier's care.`,
        `${term("physical-damage-cover")} on their own tractors and trailers, which pays to repair or replace the equipment after a crash.`,
      ]),
      p(`Each policy has a ${term("deductible")}: the part of a claim the carrier pays itself before the insurer pays the rest. The premium depends on the carrier's safety record, its claims history, the kind of freight it hauls and, in a big way, where it's based. Some states are known for big jury verdicts, and insurers price that in.`),
      p(`Freight brokers need something different: a ${term("surety-bond")} (the broker bond), which backs up the broker's promise to pay its carriers. The federal broker bond is $75,000.`),
      h2("Taxes a carrier pays"),
      list([
        `<b>Fuel tax.</b> Each state taxes diesel. A truck that buys fuel in one state and burns it in five would make that a mess, so states and Canadian provinces share one system, a ${term("fuel-tax-agreement")}: the carrier files every quarter with its home state, reporting miles and gallons in each place, and the home state settles up with the rest.`,
        `<b>Excise tax on new trucks.</b> A new heavy truck or trailer pays a federal ${term("excise-tax")} at its first retail sale: 12% of the price. A used one doesn't pay it again.`,
        `<b>Sales tax</b> on equipment and parts, by state.`,
        `<b>Road use.</b> Heavy trucks also pay a yearly federal use tax and their own registration fees, and of course tolls.`,
      ]),
      julia(`The first trucking company I worked for kept every fuel receipt in a shoebox. It was a very large shoebox. The week the fuel taxes were due was the only time the owner ever looked scared.`),
      h2("How LANES does it"),
      h3("Your authority"),
      p(`Every company in LANES starts with an operating authority. Filing it costs ${fd(authority)}, taken from your ${fd(grant)} starting grant on day one, and it renews for the same fee at the end of each game year (a year is ${days(year)}). Your authority's age matters. Some brokers won't give you a load until it's ${days(cfg.fraud.vetting.standard.minAuthorityDays)} old${orLoads(cfg, "you")}, and the strictest ones want ${days(cfg.fraud.vetting.strict.minAuthorityDays)} and a track record (${link("vetting")}). A new authority also gets its first safety audit when it's ${days(cfg.safety.review.newEntrantDay)} old (${link("safety-enforcement")}).${cfg.token.fees.enabled ? ` The filing on the Fees page is a separate fee. It lets you run more than ${num(cfg.token.fees.includedTrucks)} trucks and sell FD: ${link("the-weekly-fee-and-authority-fee", undefined, "the-authority-fee")}.` : ""}`),
      p(`You can lose it, too. Your authority can be revoked after a failed safety review or a crime, and then your company can't get new authority for a while. ${link("shutdowns")} tells you how long.`),
      h3("Your insurance"),
      p(`While you're driving the truck you lease, the lessor (the company that leases it to you) insures it, and you don't pay a premium. Once you run a truck of your own, your company has a policy that lasts one game year. The price is set when you sign and stays the same for the whole term, and you're billed weekly for each truck on the road:`),
      table(
        ["Part", "In LANES"],
        [
          ["Base price", `${fd(ins.baseAnnualPerTruck)} per truck per year`],
          ["Your record", `×${ins.rating.none} while your authority is unrated, ×${ins.rating.satisfactory} satisfactory, ×${ins.rating.conditional} conditional, ×${ins.rating.unsatisfactory} unsatisfactory; +${pct(ins.perAlert)} for each safety alert; +${pct(k.surcharge.pdo)} for each at-fault crash (+${pct(k.surcharge.injury)} with injuries, +${pct(k.surcharge.fatal)} fatal), shrinking ${pct(k.surchargeDecayPerMonth)} a month; ×${ins.cleanDiscount} for ${ins.cleanYears} clean years`],
          ["Where you're based", `Your home hub's garaging factor (${link("home-hub", "Choosing a home hub")})`],
          ["The market", `Moves within ×${ins.market.range[0]}–${ins.market.range[1]} as insurers' claims run above or below what they collect`],
          ["Liability", `Your insurer pays an at-fault crash up to ${fd(k.insuranceLimitFd)}; you pay the first ${fd(k.deductibleFd)} and anything over the limit`],
          ["Cargo", `You don't get paid for a load lost in a crash, and you pay the ${fd(k.cargoDeductibleFd)} cargo deductible (${fd(k.cargoDeductibleFd / 2)} if nobody was hurt)`],
          ...(cfg.assets.enabled ? [["Physical damage", `${pct(pd.annualShareOfValue, 1)} of the value of what you own, every year; if a rig is totaled, you get its value minus ${fd(pd.deductibleFd)}`]] : []),
        ],
      ),
      p(`However good or bad your record is, that part stays within ×${ins.clamp[0]}–${ins.clamp[1]}. If you have a serious at-fault crash or your safety rating changes, your insurer rewrites the policy on the spot. ${link("insurance")} covers every factor.`),
      h3("Your taxes"),
      list([
        ...(tax.fuelTax.enabled ? [`<b>Fuel tax</b>, modeled on the shared fuel-tax return: ${fd(tax.fuelTax.perGal, 2)} on every gallon your trucks burn, on the road and idling, billed at the end of each game month. It's one flat rate, so you don't file state by state.`] : []),
        ...(tax.salesTax.enabled ? [`<b>Sales tax</b>: ${pct(tax.salesTax.pct)} on what you buy: trucks and trailers new or used, repairs, rebuilds, maintenance, businesses, a night at a truck stop. You don't pay it on fuel, freight, wages or premiums.`] : []),
        ...(net.enabled
          ? [
              `<b>New equipment tax</b>, modeled on the excise tax: ${pct(net.pct)} on every new tractor and every new trailer, on top of the sales tax${tax.salesTax.enabled ? ` (${pct(net.pct + tax.salesTax.pct)} in all on a new rig)` : ""}. You don't pay it on anything used, leased or rented.${net.financed ? " If you buy with a purchase loan, the tax goes into the loan along with the price." : ""}${net.firstNewFree ? " You also don't pay it on your first new truck, or on a trailer you buy in the same order. You get that break once, not once for each company you run." : ""}${net.scrapCredit.enabled ? ` And if you scrap a tractor or trailer you've owned for ${days(net.scrapCredit.heldDays)} or more, the next new one you buy within ${days(net.scrapCredit.goodForDays)} is free of the tax too.` : ""}`,
            ]
          : []),
      ]),
      p(`${cfg.token.circular.enabled ? `When you pay any of these, the FD goes back to the game's reserve, which pays for freight (${link("where-fd-goes")}).` : "When you pay any of these, the money is gone for good, because it leaves the game's money supply."} ${link("taxes-and-fees")} lists them along with the game's other fees.`),
      example({
        title: "A year's paperwork on one new rig",
        lines: [
          { say: `Authority renewal`, fig: fd(authority) },
          { say: `Insurance at the base price, satisfactory record, garaging and market at 1`, fig: fd(premium), op: "+" },
          ...(cfg.assets.enabled ? [{ say: `Physical damage on a Workhorse and dry van worth ${fd(rig)}`, fig: fd(physical), op: "+" as const }] : []),
          ...(tax.fuelTax.enabled ? [{ say: `Fuel tax: ${num(ins.loadedMilesPerYear)} loaded miles at ${num(cfg.tractors.workhorse.mpg, 1)} mpg is ${gal(gallons)}`, fig: fd(fuelTax), op: "+" as const }] : []),
        ],
        result: { say: "Total for the year, no crashes", fig: fd(yearTotal), op: "=" },
        note: `Buying that rig new added ${fd(salesTax)} in sales tax${net.enabled ? ` and ${fd(newTax)} in new equipment tax${net.firstNewFree ? " (unless it's your first new truck)" : ""}` : ""}. The miles here are the loaded miles per year that LANES's dispatchers assume when they spread the premium over a truck's loads. Empty miles burn taxed fuel too.`,
      }),
      stack(
        [
          { label: "Authority", value: authority, tone: "plain" },
          { label: "Insurance", value: premium, tone: "accent" },
          ...(cfg.assets.enabled ? [{ label: "Physical damage", value: physical, tone: "sun" as const }] : []),
          ...(tax.fuelTax.enabled ? [{ label: "Fuel tax", value: fuelTax, tone: "warn" as const }] : []),
        ],
        { unit: (x) => fd(x), caption: "Where one rig's yearly paperwork money goes, from the example." },
      ),
      h2("What it means for your decisions"),
      list([
        `<b>Your record is a price.</b> Your rating multiplies the price of insuring the same truck: ×${ins.rating.unsatisfactory} if it's unsatisfactory, ×${ins.rating.satisfactory} if it's satisfactory. Running safe pays off twice: you have fewer crashes, and your policy costs less.`,
        `<b>Home is a price too.</b> The garaging factor comes from your home hub, and your home hub doesn't change.`,
        `<b>A new rig costs more than its sticker price.</b> Count the taxes before you order.`,
        `<b>Fuel tax grows with your miles.</b> Empty miles burn taxed fuel too, which is one more reason to keep them down.`,
      ]),
      h2("Common mistakes"),
      list([
        `Forgetting the policy when you buy your first truck: the lessor's coverage ends with the lease.`,
        `Budgeting a new rig at its list price.`,
        `Treating a new authority's restrictions as a bug. Think of it as a waiting room. Time and a clean record will get you out of it.`,
      ]),
      julia(`Nobody in this business ever said "I wish I'd read the insurance page less carefully". I'd know; I've asked.`, "proud"),
      inLanes({ screen: "More › Company", control: "Safety and authority, Insurance" }, [
        p(`Your authority's status and rating, and your policy's weekly cost and renewal day, are on Company. This week's costs on Money show the premium, and the dealer shows the taxes on every price before you buy.`),
        p(`<b>What LANES keeps:</b> an authority that can be lost, a new carrier's waiting period, premiums priced by record, garaging and market, deductibles, a fuel tax by the gallon and a tax on new equipment. <b>What it simplifies:</b> one authority fee instead of a separate registration and authority, one flat fuel-tax rate with a monthly bill, no use tax or registration, and no cargo or liability policy to shop for. <b>Read next:</b> ${link("safety-enforcement")}, then the game's own ${link("insurance")} and ${link("taxes-and-fees")}.`),
      ]),
      p(`Before this: ${link("docks")}. After it: ${link("safety-enforcement")}.`),
    ],
  });
};
