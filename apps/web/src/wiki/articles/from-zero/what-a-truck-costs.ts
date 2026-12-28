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
    summary: "Fixed and running costs, cost per mile and break-even: what it really takes to keep one truck on the road, worked out for a Workhorse in LANES.",
    level: "basics",
    body: [
      p(`A truck is a business on wheels. Like any business, it has some bills that come whether it works or not, and others that come only when it does. Once you know both, you know your ${term("break-even")}: the least a load has to pay before it's worth taking. Every good decision in trucking starts there.`),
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
      p(`Truckers boil the running costs down to one figure: the ${term("cost-per-mile", "cost per mile")}. Add up everything a mile of driving costs you, and you can price any load in your head. Fixed costs get spread over the miles too. That's why an idle truck is so expensive. Its fixed costs keep coming, and there are no miles to spread them over.`),
      h2("Running costs in LANES"),
      p(`Here's what one mile costs on a brand-new Workhorse pulling a ${term("dry-van")}. It assumes you're at the wheel, you drive as well as a typical driver, and you keep up full maintenance. (A new owner starts out a little below typical and gets better with the miles. The board uses the real numbers for your own truck.) Fuel is at its base price of ${fd(diesel, 2)} a gallon.`),
      table(
        ["Cost", "A loaded mile", "An empty mile", "Where it comes from"],
        [
          ["Fuel", perMile(fuelLoaded, 3), perMile(fuelEmpty, 3), `${num(t.mpg, 1)} mpg${ops.enabled ? `; pulling a loaded trailer burns more than pulling an empty one` : ""}`],
          ["Your draw as driver", perMile(wage, 3), perMile(wage, 3), "Paid on every mile driven, loaded or empty"],
          ["Maintenance", perMile(maint, 3), perMile(maint, 3), "Upkeep on the tractor and the trailer, per mile"],
          ["Insurance's share", perMile(ins, 3), "—", `A new company's yearly policy (×${num(cfg.insurance.rating.none, 2)} until it has a safety rating, before your home city and the market adjust it) spread over ${num(cfg.insurance.loadedMilesPerYear)} loaded miles`],
          ["Expected repairs", perMile(repairs, 3), perMile(repairs, 3), "Breakdowns, averaged out"],
        ],
        "A new Workhorse and dry van that you own, with fuel at its base price.",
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
      p(`Fuel and the driver are the two big ones, just like in real trucking. Your draw is your own pay. In LANES the money stays with the company when you're the one driving, but every break-even counts it, so you never give your own labor away in a bid.${fee > 0 ? ` A ${term("settlement-fee")} of ${pct(fee)} also comes off each load's pay.` : ""}${fuelTaxMile > 0 ? ` There's also a fuel tax of ${fd(cfg.costs.fuelTax.perGal, 2)} a gallon, billed at the end of the month. It adds about ${perMile(fuelTaxMile, 3)}.` : ""} Tolls depend on the route, and each load shows its own.`),
      h3("The things that move it"),
      list([
        `<b>Wear.</b> As a truck wears, it burns more fuel and needs more maintenance and repairs (${link("trucks-and-trailers", "trucks and trailers")}).`,
        `<b>The driver.</b> A skilled driver is easier on fuel and on the truck. A rookie costs you more on both.`,
        `<b>Diesel.</b> The pump price moves with the real world. The surcharge on each load passes most of a spike on to the shipper.`,
        `<b>The trailer.</b> A reefer costs more to maintain, and its cooling unit burns diesel by the hour while it's loaded. Flatbed and reefer drivers earn a little more per mile.`,
      ]),
      h2("Break-even"),
      p(`A load's break-even is its costs divided by its loaded miles. That's the rate per mile where the load pays for itself and not a cent more. The empty miles to the pickup cost money and earn nothing, so the loaded miles have to cover them. The board in LANES works out each load's break-even for your truck, and it also counts the empty miles you'll probably run afterward (${link("lanes-and-empty-miles", "lanes and empty miles")}).`),
      example({
        title: `A ${mi(LOADED)} load, ${mi(EMPTY)} empty to the pickup`,
        lines: [
          { say: `${mi(LOADED)} loaded at ${perMile(loadedMile)}`, fig: fd(LOADED * loadedMile) },
          { say: `${mi(EMPTY)} empty at ${perMile(emptyMile)}`, fig: fd(EMPTY * emptyMile), op: "+" },
          { say: "The load's costs", fig: fd(costs), op: "=" },
          ...(fee > 0 ? [{ say: `Spread over ${mi(LOADED)}, after the ${pct(fee)} fee`, fig: `÷ ${num(LOADED * (1 - fee))}`, op: "÷" as const }] : [{ say: `Spread over ${mi(LOADED)}`, fig: `÷ ${num(LOADED)}`, op: "÷" as const }]),
        ],
        result: { say: "Break-even", fig: perMile(breakEven), op: "=" },
        note: `This leaves out tolls and the empty run after delivery, which the board does count. Any load that pays more than this covers the truck. Whatever is left over is the load's real profit, before the fixed costs below.`,
      }),
      h2("Fixed costs in LANES"),
      p(`These bills come no matter what the truck does. Here they are for the same Workhorse, if you own it:`),
      table(
        ["Fixed cost", "About", "Notes"],
        [
          ["Insurance", `${fd(premiumWeek)} per week`, `A base of ${fd(cfg.insurance.baseAnnualPerTruck)} per truck per year, ×${num(cfg.insurance.rating.none, 2)} for a company with no safety rating yet, then adjusted for your home city, where the truck is kept, and for the market (${link("insurance")})`],
          ...(pdWeek > 0 ? [["Coverage on the truck itself", `${fd(pdWeek)} per week`, `${pct(cfg.assets.physicalDamage.annualShareOfValue, 1)} of what the rig is worth, per year`]] : []),
          ["The truck's price", "Your loan payment, or the cash you paid", `A new rig lists at ${fd(rig)}, and it loses value with miles and years`],
          ["Yard rent", "Free for your first truck", `You pay rent at your home hub for every truck after your first (${link("home-hub")})`],
          ["Fleet overhead", `Free for your first ${num(overheadFrom - 1)} trucks`, `A weekly charge per truck, starting with truck ${num(overheadFrom)} (${link("the-weekly-bill", "the weekly bill")})`],
        ],
      ),
      p(`Sitting still costs money too. If a truck with a driver is idle at the end of the day, it keeps its engine running for the cab, and that burns about ${fd(idleFuelDay)} of diesel a day at the base price. If you own a truck and don't use it for ${num(cfg.costs.idleFeeAfterDays)} days or more, you pay an idle fee of ${fd(cfg.costs.idleFeePerDay)} a day. And when a truck sits away from home, you pay its driver a per diem (a daily allowance) of ${fd(cfg.labor.driver.perDiemFd)} for each full day.`),
      h2("The lessor's truck is different"),
      p(`The ${term("lessor")} pays for the repairs and the insurance on its truck and keeps it in good shape. In return, it keeps ${pct(cfg.costs.npcLeaseShareOfGross)} of every load's pay.${minRent > 0 ? ` There's also a weekly minimum. If the lessor's shares for the week come to less than ${pct(byValue.weeklyShareOfValue, 1)} of the truck's value (about ${fd(minRent)}), you pay the difference. So a week when the truck just sits costs you that much.` : ""} You still pay for fuel, your draw, routine maintenance and tolls. The lessor's share is a running cost that grows with the pay. That's why a good load leaves you less on a leased truck than on one you own, and why owning can pay more once you can afford a truck's fixed costs (${link("leasing")}).`),
      p(`The share also changes the break-even math. On a truck you own, every FD of pay above the costs is yours. On the lessor's truck, you only keep what's left after the share, so a smaller slice of each FD has to cover the costs:`),
      example({
        title: `The same load on the lessor's truck`,
        lines: [
          { say: `${mi(LOADED)} loaded at ${perMile(leasedLoaded)}: fuel, your draw, maintenance`, fig: fd(LOADED * leasedLoaded) },
          { say: `${mi(EMPTY)} empty at ${perMile(leasedEmpty)}`, fig: fd(EMPTY * leasedEmpty), op: "+" },
          { say: "The load's costs", fig: fd(leasedCosts), op: "=" },
          { say: `Spread over ${mi(LOADED)}, keeping ${pct(kept)} of each FD of pay`, fig: `÷ ${num(LOADED * kept)}`, op: "÷" },
        ],
        result: { say: "Break-even", fig: perMile(leasedBreakEven), op: "=" },
        note: `The lessor's truck stays at ${pct(cfg.wear.npcLeaseCondition)} condition, so its fuel and maintenance cost a little more than a new truck's. You don't pay for its repairs or its insurance. ${leasedBreakEven > breakEven ? `Its break-even is higher than the owned truck's ${perMile(breakEven)}. That's the price of starting with nothing.` : `Its break-even is close to the owned truck's ${perMile(breakEven)}, but the owned truck has fixed costs the leased one doesn't.`}${creditCovers ? ` Until a week's shares reach the weekly minimum, the share costs you nothing extra, because you'd pay the minimum anyway. During that time, the board's break-even for this load can be as low as ${perMile(creditBreakEven)}.` : ""}`,
      }),
      inLanes({ screen: "Loads tab", control: "a load's sheet" }, [
        p(`<b>Break-even</b> on every load is worked out for the truck you've picked: its fuel, wear, driver, maintenance, insurance, expected repairs, the lessor's share, the empty miles before it and the likely empty run after it. The Money tab shows this week's costs line by line.`),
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
      julia(`Every truck has a number, and it shouldn't move for less than that. Learn yours, and I'll stop clearing my throat when you bid.`),
      h2("In LANES"),
      list([
        `<b>Kept:</b> fuel and the driver as the big costs, maintenance and repairs that grow with wear, insurance by the year, a weekly bill, and the cost of a truck that sits.`,
        `<b>Simplified:</b> tires, oil and permits are part of maintenance and the weekly bills, and there's no office rent or accountant to pay.`,
        `<b>Read next:</b> ${link("lanes-and-empty-miles", "lanes and empty miles")}, then ${link("break-even")} for every part of the figure on the board.`,
      ]),
    ],
  });
};
