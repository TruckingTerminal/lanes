import type { EconomyConfig } from "@lanes/config";
import { article, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, stack, table, term } from "../../kit.js";

/** Z5. Fixed and running costs, cost a mile and break-even; a new Workhorse with a dry van, priced from the config. */
export default (cfg: EconomyConfig) => {
  const ops = cfg.equipmentOps;
  const t = cfg.tractors.workhorse;
  const fee = cfg.token.settlementFee?.enabled ? cfg.token.settlementFee.share : 0;
  const diesel = cfg.fuel.baseFd;
  // Running costs a mile, on a new owned Workhorse with a dry van, a typical driver, full maintenance (economics.ts tripCost).
  const fuelLoaded = (diesel * (ops.enabled ? ops.loadedFuelMult : 1)) / t.mpg;
  const fuelEmpty = (diesel * (ops.enabled ? ops.emptyFuelMult : 1)) / t.mpg;
  const wage = cfg.labor.owner.driverPayPerMile * (ops.enabled ? ops.driverPayMult.van : 1);
  const maint = t.maintPerMile + cfg.trailers.van.maintPerMile;
  // Break-even reads the company's own policy (world.ts syncTruck insuranceMult): a new company's is ×rating.none.
  const ins = (cfg.insurance.baseAnnualPerTruck * cfg.insurance.rating.none) / cfg.insurance.loadedMilesPerYear;
  const repairs = (cfg.breakdowns.per1000MiNew * t.breakdownMult * (cfg.breakdowns.repairFd[0] + cfg.breakdowns.repairFd[1])) / 2 / 1000;
  const loadedMile = fuelLoaded + wage + maint + ins + repairs;
  const emptyMile = fuelEmpty + wage + maint + repairs;
  // The worked example: a load with empty miles before it.
  const LOADED = 500;
  const EMPTY = 100;
  const costs = LOADED * loadedMile + EMPTY * emptyMile;
  const breakEven = costs / (LOADED * (1 - fee));
  // The same load on the lessor's truck: held at the lessor's condition, no repairs or insurance of yours, the share off the pay.
  const leaseWear = 1 - cfg.wear.npcLeaseCondition;
  const leaseMpg = t.mpg * (1 - cfg.wear.mpgLossWorn * leaseWear);
  const leaseMaint = t.maintPerMile * (1 + cfg.wear.maintRiseWorn * leaseWear) + cfg.trailers.van.maintPerMile;
  const leasedLoaded = (diesel * (ops.enabled ? ops.loadedFuelMult : 1)) / leaseMpg + wage + leaseMaint;
  const leasedEmpty = (diesel * (ops.enabled ? ops.emptyFuelMult : 1)) / leaseMpg + wage + leaseMaint;
  const leasedCosts = LOADED * leasedLoaded + EMPTY * leasedEmpty;
  const kept = 1 - cfg.costs.npcLeaseShareOfGross - fee;
  const leasedBreakEven = leasedCosts / (LOADED * kept);
  // The lessor's weekly minimum (economics.ts weeklyMinimumRentFd) and, with dispatcher.limits.rentCredit, the break-even
  // while the week's shares are short of it (economics.ts breakEvenOverCredit): the share costs nothing more up to it.
  const byValue = cfg.freeEntry.leases.byValue;
  const minRent = byValue.enabled ? byValue.weeklyShareOfValue * byValue.starterValueShare * (cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van) : 0;
  const creditBreakEven = leasedCosts / (LOADED * (1 - fee));
  const creditCovers = minRent > 0 && cfg.dispatcher.limits.rentCredit.enabled && (cfg.costs.npcLeaseShareOfGross * leasedCosts) / (1 - fee) <= minRent;
  // Fixed costs a week on the same truck.
  const rig = cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van;
  const premiumWeek = (cfg.insurance.baseAnnualPerTruck * cfg.insurance.rating.none) / 52;
  const pdWeek = cfg.assets.enabled ? (cfg.assets.physicalDamage.annualShareOfValue * rig) / 52 : 0;
  const idleFuelDay = cfg.costs.idleFuelGalPerDay * diesel;
  const overheadFrom = cfg.fleetOverhead.brackets[0]!.fromTruck;
  const fuelTaxMile = cfg.costs.fuelTax.enabled ? cfg.costs.fuelTax.perGal / t.mpg : 0;
  return article({
    id: "what-a-truck-costs",
    section: "from-zero",
    title: "What a truck costs",
    summary: "Fixed and running costs, cost per mile and break-even: what it really takes to keep one truck on the road, worked out on a Workhorse in LANES.",
    level: "basics",
    body: [
      p(`A truck is a business on wheels, and like any business it has bills that come whether it works or not, and bills that come only when it does. Know both and you know your ${term("break-even")}: the least a load must pay before it's worth taking. Every good decision in trucking starts there.`),
      fromZero(
        [
          p(`Owning a car is a small version of this. The payment, the insurance and the parking come every month even if the car never leaves the garage. The fuel, the tires and the oil changes come with the miles. A truck has the same two kinds of cost, only bigger, and it has to earn them back.`),
        ],
        "A car, only bigger",
      ),
      h2("Two kinds of cost"),
      table(
        ["", "Fixed costs", "Running costs"],
        [
          ["When they come", "Every week or month, rolling or not", "With every mile driven"],
          ["Real-world examples", "The truck payment, insurance, permits, parking, office costs", "Diesel, driver pay, maintenance, tires, repairs, tolls"],
          ["How to think of them", "The price of being in business", "The price of a load"],
        ],
      ),
      p(`Trucking boils the running costs down to one figure: the ${term("cost-per-mile", "cost per mile")}. Add up everything a mile of driving burns, and you can price any load in your head. Fixed costs get spread over the miles too, which is why an idle truck is so expensive: its fixed costs keep coming with no miles to spread them over.`),
      h2("Running costs in LANES"),
      p(`Here is what one mile costs on a brand-new Workhorse pulling a ${term("dry-van")}, with you at the wheel driving as a typical driver does, and full maintenance. (A new owner starts a little below typical and gets better with the miles; the board prices your own truck as it is.) Fuel is at its base price of ${fd(diesel, 2)} a gallon.`),
      table(
        ["Cost", "A loaded mile", "An empty mile", "Where it comes from"],
        [
          ["Fuel", perMile(fuelLoaded, 3), perMile(fuelEmpty, 3), `${num(t.mpg, 1)} mpg${ops.enabled ? `, a loaded trailer burning more than an empty one` : ""}`],
          ["Your draw as driver", perMile(wage, 3), perMile(wage, 3), "Paid on every mile driven, loaded or empty"],
          ["Maintenance", perMile(maint, 3), perMile(maint, 3), "The tractor's and the trailer's, per mile"],
          ["Insurance's share", perMile(ins, 3), "—", `A new company's yearly policy (×${num(cfg.insurance.rating.none, 2)} until it has a safety rating, before garaging and the market) spread over ${num(cfg.insurance.loadedMilesPerYear)} loaded miles`],
          ["Expected repairs", perMile(repairs, 3), perMile(repairs, 3), "Breakdowns, averaged out"],
        ],
        "A new owned Workhorse and dry van, at base fuel.",
      ),
      stack(
        [
          { label: "Fuel", value: fuelLoaded, tone: "warn" },
          { label: "Your draw", value: wage, tone: "accent" },
          { label: "Maintenance", value: maint, tone: "plain" },
          { label: "Insurance", value: ins, tone: "sun" },
          { label: "Repairs", value: repairs, tone: "bad" },
        ],
        { unit: (x) => perMile(x, 3), caption: `One loaded mile: ${perMile(loadedMile)} in all.` },
      ),
      p(`Fuel and the driver are the two big ones, as they are in real trucking. Your draw is your own pay: in LANES it stays with the company when you drive, but every break-even counts it, so you never bid your own labor away for free.${fee > 0 ? ` A ${term("settlement-fee")} of ${pct(fee)} also comes off each load's pay.` : ""}${fuelTaxMile > 0 ? ` And a fuel tax of ${fd(cfg.costs.fuelTax.perGal, 2)} a gallon is billed with the month's close, about ${perMile(fuelTaxMile, 3)} more.` : ""} Tolls come with the route and show on each load.`),
      h3("The things that move it"),
      list([
        `<b>Wear.</b> As a truck wears, it burns more fuel and needs more maintenance and repairs (${link("trucks-and-trailers", "trucks and trailers")}).`,
        `<b>The driver.</b> A skilled driver is easier on fuel and on the truck; a green one costs you on both.`,
        `<b>Diesel.</b> The pump price moves with the real world; the surcharge on each load passes most of a spike to the shipper.`,
        `<b>The trailer.</b> A reefer's maintenance runs higher and its unit burns diesel by the hour while loaded; flatbed and reefer drivers earn a little more a mile.`,
      ]),
      h2("Break-even"),
      p(`A load's break-even is its costs divided by its loaded miles: the rate per mile at which it pays for itself and not a cent more. The empty miles to the pickup cost money and earn none, so they land on the loaded miles' bill. The board in LANES works out each load's break-even for your truck and adds the empty miles you'll probably run after it, too (${link("lanes-and-empty-miles", "lanes and empty miles")}).`),
      example({
        title: `A ${mi(LOADED)} load, ${mi(EMPTY)} empty to the pickup`,
        lines: [
          { say: `${mi(LOADED)} loaded at ${perMile(loadedMile)}`, fig: fd(LOADED * loadedMile) },
          { say: `${mi(EMPTY)} empty at ${perMile(emptyMile)}`, fig: fd(EMPTY * emptyMile), op: "+" },
          { say: "The load's costs", fig: fd(costs), op: "=" },
          ...(fee > 0 ? [{ say: `Spread over ${mi(LOADED)}, after the ${pct(fee)} fee`, fig: `÷ ${num(LOADED * (1 - fee))}`, op: "÷" as const }] : [{ say: `Spread over ${mi(LOADED)}`, fig: `÷ ${num(LOADED)}`, op: "÷" as const }]),
        ],
        result: { say: "Break-even", fig: perMile(breakEven), op: "=" },
        note: `It leaves out tolls and the empty run after delivery, which the board adds. Any load paying more than this pays the truck; what's over it is the load's real profit, before the fixed costs below.`,
      }),
      h2("Fixed costs in LANES"),
      p(`The bills that come whatever the truck does. On the same Workhorse, owned:`),
      table(
        ["Fixed cost", "About", "Notes"],
        [
          ["Insurance", `${fd(premiumWeek)} a week`, `A base of ${fd(cfg.insurance.baseAnnualPerTruck)} a truck a year, ×${num(cfg.insurance.rating.none, 2)} for a company with no safety rating yet, then your home city's garaging and the market (${link("insurance")})`],
          ...(pdWeek > 0 ? [["Cover on the truck itself", `${fd(pdWeek)} a week`, `${pct(cfg.assets.physicalDamage.annualShareOfValue, 1)} of what the rig is worth, a year`]] : []),
          ["The truck's price", "Your loan payment, or the cash you paid", `A new rig lists at ${fd(rig)}, and loses value with miles and years`],
          ["Yard rent", "Free for your first truck", `Each truck past the first pays rent at your home hub (${link("home-hub")})`],
          ["Fleet overhead", `Free for your first ${num(overheadFrom - 1)} trucks`, `A weekly charge per truck from truck ${num(overheadFrom)} on (${link("the-weekly-bill", "the weekly bill")})`],
        ],
      ),
      p(`And the costs of sitting still: a truck with a driver that stands idle at the day's end idles its engine for the cab, about ${fd(idleFuelDay)} of diesel a day at base price. An owned truck unused for ${num(cfg.costs.idleFeeAfterDays)} days or more pays an idle fee of ${fd(cfg.costs.idleFeePerDay)} a day. A driver away from home costs a per diem of ${fd(cfg.labor.driver.perDiemFd)} for each full day the truck sits there.`),
      h2("The lessor's truck is different"),
      p(`On the ${term("lessor")}'s truck the lessor pays the repairs and the insurance and keeps the truck in good order, and in return keeps ${pct(cfg.costs.npcLeaseShareOfGross)} of every load's pay.${minRent > 0 ? ` It also asks a weekly minimum: a week whose shares come to less than ${pct(byValue.weeklyShareOfValue, 1)} of the truck's value (about ${fd(minRent)}) pays the difference, so a week the truck sits still costs that much.` : ""} You still pay fuel, your draw, routine maintenance and tolls. That share is a running cost that grows with the pay, which is why a good load on a leased truck leaves less than the same load on an owned one, and why owning can pay more once you can carry a truck's fixed costs (${link("leasing")}).`),
      p(`The share also changes the break-even sum. On an owned truck, every FD of pay over the costs is yours. On the lessor's, only what's left after the share is, so the costs have to be covered by a smaller slice of each FD of pay:`),
      example({
        title: `The same load on the lessor's truck`,
        lines: [
          { say: `${mi(LOADED)} loaded at ${perMile(leasedLoaded)}: fuel, your draw, maintenance`, fig: fd(LOADED * leasedLoaded) },
          { say: `${mi(EMPTY)} empty at ${perMile(leasedEmpty)}`, fig: fd(EMPTY * leasedEmpty), op: "+" },
          { say: "The load's costs", fig: fd(leasedCosts), op: "=" },
          { say: `Spread over ${mi(LOADED)}, keeping ${pct(kept)} of each FD of pay`, fig: `÷ ${num(LOADED * kept)}`, op: "÷" },
        ],
        result: { say: "Break-even", fig: perMile(leasedBreakEven), op: "=" },
        note: `The lessor's truck is held at ${pct(cfg.wear.npcLeaseCondition)} condition, so its fuel and maintenance run a little over a new one's; it pays no repairs or insurance of yours. ${leasedBreakEven > breakEven ? `Its break-even sits above the owned truck's ${perMile(breakEven)}: the price of starting with nothing.` : `Its break-even sits near the owned truck's ${perMile(breakEven)}, but the owned truck has fixed costs the leased one doesn't.`}${creditCovers ? ` Until a week's shares reach the weekly minimum, the share costs you nothing extra (you'd pay the minimum anyway), so the board's break-even for this load reads as low as ${perMile(creditBreakEven)} then.` : ""}`,
      }),
      inLanes({ screen: "Loads tab", control: "a load's sheet" }, [
        p(`<b>Break-even</b> on every load is worked out for the truck you've picked: its fuel, wear, driver, maintenance, insurance, expected repairs, the lessor's share, the empty miles before and the likely empty run after. The Money tab shows this week's costs line by line.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Know your break-even before you look at the pay.</b> The pay means nothing until you know what the load costs.`,
        `<b>Idle is expensive.</b> A load a little over break-even often beats waiting, because waiting has a cost too.`,
        `<b>A fresh truck is cheaper to run.</b> Wear raises the break-even, and a higher break-even loses bids.`,
      ]),
      h2("Common mistakes"),
      list([
        `Forgetting the empty miles. A load that looks rich can be poor once the drive to it is counted.`,
        `Treating your own draw as free. It's the wage you'd pay anyone else to drive.`,
        `Looking only at running costs and forgetting the weekly bills that come whether the truck moves or not.`,
      ]),
      julia(`Every truck has a number under which it shouldn't move. Learn yours and I'll stop clearing my throat at your bids.`),
      h2("In LANES"),
      list([
        `<b>Kept:</b> fuel and the driver as the big costs, maintenance and repairs that grow with wear, insurance by the year, a weekly bill, the cost of a truck that sits.`,
        `<b>Simplified:</b> tires, oil and permits live inside maintenance and the weekly bills; there's no office rent or accountant.`,
        `<b>Read next:</b> ${link("lanes-and-empty-miles", "lanes and empty miles")}, then ${link("break-even")} for every part of the figure on the board.`,
      ]),
    ],
  });
};
