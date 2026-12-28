import type { EconomyConfig } from "@lanes/config";
import { article, enginePay, example, fd, fromZero, gal, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, stack, table, term } from "../../kit.js";

/**
 * M4: break-even: what it counts, the share of pay a company keeps, the run after, the rent credit and the profit chip.
 * The arithmetic is the engine's (economics.ts tripCost, breakEvenCosts, breakEvenPerMile, breakEvenOverCredit; wear.ts
 * effectiveMpg, maintenancePerMile, expectedRepairPerMile; standingOrders.ts trueBreakEven), redone here from the config
 * for two trucks with a typical driver and no tolls or climb.
 */
export default (cfg: EconomyConfig) => {
  const ops = cfg.equipmentOps;
  const fee = cfg.token.settlementFee?.enabled ? cfg.token.settlementFee.share : 0;
  const share = cfg.costs.npcLeaseShareOfGross;
  const fuelPrice = cfg.fuel.baseFd;
  // The example load: a day's driving loaded, the board's usual empty run to the pickup, and the run after at even reload odds.
  const loaded = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const toPickup = cfg.board.reloadDeadheadMi;
  const runAfter = cfg.board.reloadDeadheadMi;
  // A new owner's reload weight (breakeven.ts newOwnerDispatch): the board's weight at the owner's skill on the dispatcher's range.
  const [ra0, ra1] = cfg.labor.dispatcher.reloadAware;
  const weight = cfg.board.reloadWeight * (ra0 + (ra1 - ra0) * cfg.labor.owner.humanSkill);
  const dh = toPickup + weight * runAfter;
  const driven = loaded + dh;
  const wages = driven * cfg.costs.driverWagePerMile * (ops.enabled ? ops.driverPayMult.van : 1);
  const weighted = ops.enabled ? loaded * ops.loadedFuelMult + dh * ops.emptyFuelMult : driven;
  const tr = cfg.tractors.workhorse;
  const van = cfg.trailers.van;
  // The lessor's truck: its steady condition, no insurance or repairs of yours.
  const leaseCond = cfg.wear.npcLeaseCondition;
  const leaseMpg = tr.mpg * (1 - cfg.wear.mpgLossWorn * (1 - leaseCond));
  const leaseGal = weighted / leaseMpg;
  const leaseFuel = leaseGal * fuelPrice;
  const leaseMaint = driven * (tr.maintPerMile * (1 + cfg.wear.maintRiseWorn * (1 - leaseCond)) + van.maintPerMile);
  const leaseCosts = leaseFuel + wages + leaseMaint;
  const leaseKept = 1 - share - fee;
  const leaseBe = leaseCosts / (loaded * leaseKept);
  // A new Workhorse of your own: fresh, insured at the base rate, its expected repairs counted.
  const ownGal = weighted / tr.mpg;
  const ownFuel = ownGal * fuelPrice;
  const ownMaint = driven * (tr.maintPerMile + van.maintPerMile);
  const ownIns = (loaded * cfg.insurance.baseAnnualPerTruck) / cfg.insurance.loadedMilesPerYear;
  const [rep0, rep1] = cfg.breakdowns.repairFd;
  const ownRepairs = (driven * cfg.breakdowns.per1000MiNew * tr.breakdownMult * (rep0 + rep1)) / 2 / 1000;
  const ownCosts = ownFuel + wages + ownMaint + ownIns + ownRepairs;
  const ownKept = 1 - fee;
  const ownBe = ownCosts / (loaded * ownKept);
  // The chip at a Book now opening in a tight market (the last of Book now's readings), as the engine prices it in a new
  // world (kit.ts enginePay).
  const tightAt = cfg.bookNow.openAtRatio[cfg.bookNow.openAtRatio.length - 1]![0];
  const rate = enginePay(cfg).board({ miles: loaded, ratio: tightAt }).bookNow;
  const leaseProfit = (rate - leaseBe) * loaded * leaseKept;
  const ownProfit = (rate - ownBe) * loaded * ownKept;
  const minRent = cfg.freeEntry.leases.byValue.weeklyShareOfValue * cfg.freeEntry.leases.byValue.starterValueShare * (cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van);
  // The rent credit (economics.ts breakEvenOverCredit) with the whole week's minimum still to pay.
  const rentCredit = cfg.dispatcher.limits.enabled && cfg.dispatcher.limits.rentCredit.enabled && cfg.freeEntry.leases.enabled;
  const credit = cfg.dispatcher.limits.rentCredit.share * minRent;
  const leaseBeInRent = (share * leaseCosts) / (1 - fee) <= credit ? leaseCosts / (loaded * (1 - fee)) : (leaseCosts - credit) / (loaded * leaseKept);
  return article({
    id: "break-even",
    section: "market",
    title: "Break-even",
    summary: "The rate per mile where a load just pays for itself: what goes into it, why it counts the empty run after the load, why the lessor's truck needs a higher rate, and how the profit chip uses it.",
    level: "game",
    body: [
      p(`Every load card has a big green or red figure, and there's one number behind it: your ${term("break-even")}. That's the rate per loaded mile where this load, on this truck, just pays for itself. Above it, you make money. Below it, you're paying to haul someone else's freight. This page takes it apart piece by piece.`),
      fromZero(
        [
          p(`Carriers think in cost per mile. Some costs come with every mile you drive: fuel, the driver's pay by the mile, tires and upkeep. Others come every week whether the truck moves or not: the truck payment, insurance, permits. Add them up, divide by the miles, and you know the least a load has to pay to be worth taking.`),
          p(`The trap is empty miles. A load pays only for its loaded miles, but the truck also drives empty to the pickup, and often drives empty again afterward to find the next load. Those miles burn fuel too, and they don't pay anything.`),
        ],
        "Cost per mile",
      ),
      h2("What it counts"),
      list([
        `<b>Fuel</b> for every mile driven, at the truck's miles per gallon.${ops.enabled ? ` A loaded mile burns ${pct(ops.loadedFuelMult - 1)} more than the rated figure, and an empty one burns ${pct(1 - ops.emptyFuelMult)} less. A reefer (a refrigerated trailer) has a cooling unit that burns its own fuel by the hour.` : ""} A worn truck burns more.`,
        `<b>Driver pay</b> for every mile driven, and a little more on reefer and flatbed freight. When you drive the truck yourself, your pay still counts, even though the money stays in your company.`,
        `<b>Upkeep</b>: maintenance on the tractor and the trailer for every mile. It goes up as each one wears.`,
        `<b>Insurance</b>: each loaded mile's share of your yearly premium. The game works that share out from a typical truck's loaded miles in a year, not from the miles you run. You don't pay any on the lessor's truck (the one you lease), because the lessor insures it.`,
        `<b>Expected repairs</b>: the average breakdown bill per mile for a truck with your truck's age and wear. You don't pay any on the lessor's truck.`,
        `<b>Tolls</b> on the route, and the extra fuel it takes to climb its hills.`,
        `<b>The empty miles</b>: the run to the pickup, and the run you'll probably make after you deliver.`,
      ]),
      p(`Then the total is divided by the loaded miles <i>and</i> by the share of the pay you keep. On the lessor's truck, that's what's left after its ${pct(share)}${fee > 0 ? ` and the ${pct(fee)} settlement fee` : ""}. On your own truck, it's ${fee > 0 ? `what's left after the fee` : "all of it"}. That's why the lessor's truck needs a higher rate to break even, even though its fuel and upkeep cost about the same.`),
      h2("The run after the load", "the-run-after"),
      p(`A load into a busy market leaves your truck where the next load is easy to find. A load into a quiet one strands it. Break-even counts that. It adds the empty miles a truck typically runs from the destination to its next load, based on the board's ${term("reload-odds", "reload odds")} there. Where it's easy to find a load, that's a short run. Where it's hard, the run is longer, up to a trip to the nearest better market.`),
      p(`How much of that run counts depends on who's pricing the load. When you price it yourself, the game uses a new owner's eye: it counts about ${pct(weight)} of the run, and it looks only a little way ahead into the season. A skilled dispatcher counts more of it and sees further into the season (${link("you-vs-your-dispatcher", "You and your dispatcher")}).`),
      h2("A worked example"),
      p(`Take a load of ${mi(loaded)}, with ${mi(toPickup)} empty to the pickup, into a market where a truck typically runs ${mi(runAfter)} to its next load. Fuel is at the base price of ${fd(fuelPrice, 2)} a gallon, the driver is typical, and there are no tolls or hills. Your own truck is insured at the base premium.`),
      table(
        ["", "The lessor's truck", "A new Workhorse of your own"],
        [
          ["Miles driven, counting the run after", mi(driven), mi(driven)],
          ["Fuel", `${fd(leaseFuel)} (${gal(leaseGal)})`, `${fd(ownFuel)} (${gal(ownGal)})`],
          ["Driver pay", fd(wages), fd(wages)],
          ["Upkeep", fd(leaseMaint), fd(ownMaint)],
          ["Insurance", "the lessor's", fd(ownIns)],
          ["Expected repairs", "the lessor's", fd(ownRepairs)],
          ["<b>Costs</b>", `<b>${fd(leaseCosts)}</b>`, `<b>${fd(ownCosts)}</b>`],
          ["Share of pay kept", pct(leaseKept), pct(ownKept)],
          ["<b>Break-even</b>", `<b>${perMile(leaseBe)}</b>`, `<b>${perMile(ownBe)}</b>`],
        ],
        "Costs ÷ (loaded miles × share kept) = break-even per loaded mile.",
      ),
      example({
        title: "The lessor's truck, step by step",
        lines: [
          { say: "Costs for the whole trip", fig: fd(leaseCosts) },
          { say: `Loaded miles × the ${pct(leaseKept)} of pay you keep`, fig: num(loaded * leaseKept), op: "÷" },
        ],
        result: { say: "Break-even", fig: perMile(leaseBe), op: "=" },
        note: `Your own truck's break-even is ${perMile(leaseBe - ownBe)} lower, and almost all of that is the lessor's share. That gap is what you're working toward when you save up for a truck of your own.`,
      }),
      stack(
        [
          { label: "Fuel", value: leaseFuel, tone: "warn" },
          { label: "Driver pay", value: wages, tone: "accent" },
          { label: "Upkeep", value: leaseMaint, tone: "plain" },
        ],
        { unit: (x) => fd(x), caption: "Where the costs on the lessor's truck come from, on this load." },
      ),
      ...(rentCredit
        ? [
            h3("The week's minimum rent", "the-minimum-rent"),
            p(`There's one twist on the lessor's truck. The lessor bills you a minimum each week, about ${fd(minRent)} on your first truck, and its share of your loads counts toward that. Until a week's shares reach the minimum, the share on a load costs you little or nothing extra, because you'd owe that money anyway. The game counts this, which is why the break-even on a card can be lower early in the week. On this load, with none of the week's minimum paid yet, it would be ${perMile(leaseBeInRent)}. Once the shares pass the minimum, every load carries the full share again.`),
          ]
        : []),
      julia(`Notice that your own pay is in those costs. A load that breaks even still paid you to drive it. A red one paid you less than you'd pay a hired driver.`),
      h2("The profit chip", "the-profit-chip"),
      p(`The big figure on a card is the ${term("profit-chip", "profit chip")}. It shows what the load leaves your company if you take it at its Book now price. It's the rate above break-even, times the loaded miles, times the share of the pay you keep:`),
      example({
        title: `The same load at a Book now of ${perMile(rate)}, from a market with ${num(tightAt, 1)} loads per truck in a new world`,
        lines: [
          { say: `The lessor's truck: (${perMile(rate)} − ${perMile(leaseBe)}) × ${mi(loaded)} × ${pct(leaseKept)}`, fig: fd(leaseProfit) },
          { say: `Your own truck: (${perMile(rate)} − ${perMile(ownBe)}) × ${mi(loaded)} × ${pct(ownKept)}`, fig: fd(ownProfit) },
        ],
        note: `On the lessor's truck, the lessor also takes its share of every FD above break-even, so the margin is multiplied by the share you keep. The lessor's line uses the full share, which is how it reads once you've reached the week's minimum rent.`,
      }),
      list([
        `<b>Green</b>: the load pays more than it costs. <b>Red</b>: it costs more than it pays.`,
        `A figure that rounds to zero shows as 0.`,
        `On the sheet, Profit at book-now is the same figure. The Bid button shows the profit at your bid instead.`,
        `Every screen that shows a load's profit (the card, the sheet, the table, What now?, a lost bid) does the same math, so they always agree.`,
      ]),
      h2("What moves it"),
      table(
        ["Change", "Effect on break-even"],
        [
          // Page batch P84 (re-cut): the page's world runs neutral feeds (game.ts newWorld), so diesel is the base price times the
          // rack spread alone (economics.ts fuelPrice; step.ts: within ±stabilizers.rackSpreadBand).
          ["Diesel", `Diesel moves only with the economy's ${term("rack-spread", "rack spread")}, a published dial that keeps its price within ${pct(cfg.stabilizers.rackSpreadBand)} of the base either way (${link("fuel", "Fuel")}). For the example load on the lessor's truck, that puts break-even between ${perMile((leaseCosts - leaseFuel + leaseFuel * (1 - cfg.stabilizers.rackSpreadBand)) / (loaded * leaseKept))} and ${perMile((leaseCosts - leaseFuel + leaseFuel * (1 + cfg.stabilizers.rackSpreadBand)) / (loaded * leaseKept))}.`],
          ["The driver", `A skilled driver gets up to ${pct(cfg.labor.driver.mpgRange / 2)} more miles per gallon than a typical one. A green driver can get up to that much less.`],
          ["Wear", "A worn tractor burns more fuel, costs more to maintain and breaks down more often. A rebuild brings it back."],
          ["The trailer", "A reefer adds the fuel for its cooling unit. Drivers also earn a little more per mile on reefer and flatbed freight."],
          ["The route", "Tolls cost money, and hills take extra fuel to climb."],
          ["The destination", "If reload odds are poor there, you'll have a longer empty run after the load."],
        ],
      ),
      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's sheet › The money" }, [p(`<b>Your break-even</b> has a line in the money part, and it's the <b>break-even</b> mark on the bid rail. Tap any figure with a dotted underline to open its explain sheet, which does the math with your own numbers.`)]),
      h2("What this means for your decisions"),
      list([
        `Compare loads by profit, not by rate. Break-even already counts the empty miles before and after the load.`,
        `A cheap load into a busy market can beat a well-paid load into a quiet one, because the empty run after it is shorter.`,
        `A worn truck has a higher break-even than a fresh one, because upkeep and repairs go up with wear.`,
        `The price of fuel moves. When diesel goes up, every break-even goes up with it, and so does the fuel surcharge shippers pay (${link("fuel", "Fuel")}).`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Bidding at break-even to win.</b> At break-even you're working for nothing but your wage. Leave yourself a margin.`,
        `<b>Forgetting the week's costs.</b> Break-even covers a load's own costs. The weekly bills (the lessor's minimum when your shares fall short, yard rent, overhead on a bigger fleet) come out of the margin above it (${link("the-weekly-bill", "The weekly bill")}).`,
        `<b>Treating a red figure as a typo.</b> The game isn't confused; the load is.`,
      ]),
      julia(`Break-even is a floor, not a target. Nobody ever bought a truck with zero.`, "proud"),
      h2("Read next"),
      list([`Before: ${link("bidding", "Bidding")}.`, `Next: ${link("places-and-commodities", "Places and commodities")}, ${link("reload-odds", "Reload odds")}.`, `Deeper: ${link("what-a-truck-costs", "What a truck costs")}, ${link("wear-and-repair", "Wear and repair")}, ${link("your-first-truck", "Your first truck")}.`]),
    ],
  });
};
