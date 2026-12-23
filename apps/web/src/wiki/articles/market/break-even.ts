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
    summary: "The rate per mile at which a load just pays for itself: what it counts, how the run after the load gets in, why the lessor's truck needs more, and how the profit chip reads it.",
    level: "game",
    body: [
      p(`Every load card has a big green or red figure, and behind it sits one number: your ${term("break-even")}. It's the rate per loaded mile at which this load, on this truck, just pays for itself. Above it you make money; below it you're paying to haul someone else's freight. This page takes it apart.`),
      fromZero(
        [
          p(`Carriers think in cost per mile. Some costs come with every mile driven: fuel, the driver's pay by the mile, tires and upkeep. Others come every week whether the truck moves or not: the truck payment, insurance, permits. Add them up, divide by the miles, and you know the least a load must pay to be worth taking.`),
          p(`The trap is empty miles. A load pays for its loaded miles only, but the truck also drives empty to the pickup, and often empty again afterwards to find the next one. Those miles cost the same fuel and pay nothing.`),
        ],
        "Cost per mile",
      ),
      h2("What it counts"),
      list([
        `<b>Fuel</b> for every mile driven, at the truck's miles per gallon.${ops.enabled ? ` A loaded mile burns ${pct(ops.loadedFuelMult - 1)} more than the rated figure, an empty one ${pct(1 - ops.emptyFuelMult)} less, and a reefer's cooling unit burns its own by the hour.` : ""} A worn truck burns more.`,
        `<b>Driver pay</b> for every mile driven, a little more on reefer and flatbed freight. When you drive yourself it's counted too, though the money stays in your company.`,
        `<b>Upkeep</b>: the tractor's and the trailer's maintenance per mile, rising as each wears.`,
        `<b>Insurance</b>: your yearly premium's share for each loaded mile. None on the lessor's truck, which the lessor insures.`,
        `<b>Expected repairs</b>: the average breakdown bill per mile for your truck's age and wear. None on the lessor's truck.`,
        `<b>Tolls</b> on the route, and the fuel to climb its hills.`,
        `<b>The empty miles</b>: to the pickup, and the run you're likely to make after delivering.`,
      ]),
      p(`Then the total is divided by the loaded miles <i>and</i> by the share of the pay you keep: on the lessor's truck, what's left after its ${pct(share)}${fee > 0 ? ` and the ${pct(fee)} settlement fee` : ""}; on your own, ${fee > 0 ? `what's left after the fee` : "all of it"}. That's why the lessor's truck needs a higher rate to break even, even though its fuel and upkeep are similar.`),
      h2("The run after the load", "the-run-after"),
      p(`A load into a busy market leaves your truck where the next load is easy. A load into a quiet one strands it. Break-even counts that: it adds the empty miles a truck typically runs to its next load out of the destination, from the board's ${term("reload-odds", "reload odds")} there. Where reloading is easy that's a short run; where it's poor, it's longer, up to a run to the nearest better market.`),
      p(`How much of that run counts depends on who's pricing. When you price by hand, the game uses your own eye as a new owner: about ${pct(weight)} of it, looking a little ahead. A skilled dispatcher weighs it more and sees further into the season (${link("you-vs-your-dispatcher", "You and your dispatcher")}).`),
      h2("A worked example"),
      p(`A load of ${mi(loaded)}, ${mi(toPickup)} empty to the pickup, into a market where a truck typically runs ${mi(runAfter)} to its next load. Fuel at the base price of ${fd(fuelPrice, 2)} a gallon, a typical driver, no tolls or hills; your own truck insured at the base premium.`),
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
        note: `Your own truck's break-even is ${perMile(leaseBe - ownBe)} lower, almost all of it the lessor's share. That is the first-truck goal in one number.`,
      }),
      stack(
        [
          { label: "Fuel", value: leaseFuel, tone: "warn" },
          { label: "Driver pay", value: wages, tone: "accent" },
          { label: "Upkeep", value: leaseMaint, tone: "plain" },
        ],
        { unit: (x) => fd(x), caption: "What the lessor's truck's costs are made of, on this load." },
      ),
      ...(rentCredit
        ? [
            h3("The week's minimum rent", "the-minimum-rent"),
            p(`One twist on the lessor's truck. The lessor bills a minimum each week, about ${fd(minRent)} on your first truck, and its share of your loads counts toward it. So until a week's shares reach the minimum, the share on a load costs little or nothing extra: you'd owe that money anyway. The game counts this, which is why the break-even on a card can read lower early in a week. On this load, with none of the week's minimum paid yet, it would be ${perMile(leaseBeInRent)}. Once the shares pass the minimum, every load carries the full share again.`),
          ]
        : []),
      julia(`Notice your own pay is inside those costs. A load that breaks even still paid you for driving it. A red one paid you less than a hired driver would cost.`),
      h2("The profit chip", "the-profit-chip"),
      p(`The big figure on a card is the ${term("profit-chip", "profit chip")}: what the load leaves your company at its Book now. It's the rate over break-even, times the loaded miles, times the share of pay you keep:`),
      example({
        title: `The same load at a Book now of ${perMile(rate)}, out of a market at ${num(tightAt, 1)} loads a truck in a new world`,
        lines: [
          { say: `The lessor's truck: (${perMile(rate)} − ${perMile(leaseBe)}) × ${mi(loaded)} × ${pct(leaseKept)}`, fig: fd(leaseProfit) },
          { say: `Your own truck: (${perMile(rate)} − ${perMile(ownBe)}) × ${mi(loaded)} × ${pct(ownKept)}`, fig: fd(ownProfit) },
        ],
        note: `On the lessor's truck the lessor takes its share of every FD above break-even too, which is why the margin is multiplied by the share you keep. The lessor's line is the full-share figure, as it reads once a week's minimum rent is reached.`,
      }),
      list([
        `<b>Green</b>: the load pays more than it costs. <b>Red</b>: it costs more than it pays.`,
        `A figure that rounds to zero shows as 0.`,
        `On the sheet, Profit at book-now is the same figure; the Bid button shows the profit at your bid instead.`,
        `Every screen that shows a load's profit (the card, the sheet, the table, What now?, a lost bid) uses this one sum, so they always agree.`,
      ]),
      h2("What moves it"),
      table(
        ["Change", "Effect on break-even"],
        [
          // Page batch P84 (re-cut): the page's world runs neutral feeds (game.ts newWorld), so diesel is the base price times the
          // rack spread alone (economics.ts fuelPrice; step.ts: within ±stabilizers.rackSpreadBand).
          ["Diesel", `Diesel moves only with the economy's ${term("rack-spread", "rack spread")}, the published dial that sets its price around its base: at most ${pct(cfg.stabilizers.rackSpreadBand)} either side of it (${link("fuel", "Fuel")}). On the example load, on the lessor's truck, that's between ${perMile((leaseCosts - leaseFuel + leaseFuel * (1 - cfg.stabilizers.rackSpreadBand)) / (loaded * leaseKept))} and ${perMile((leaseCosts - leaseFuel + leaseFuel * (1 + cfg.stabilizers.rackSpreadBand)) / (loaded * leaseKept))}.`],
          ["The driver", `A skilled driver gets up to ${pct(cfg.labor.driver.mpgRange / 2)} more miles a gallon than a typical one; a green one, up to that much fewer.`],
          ["Wear", "A worn tractor burns more fuel, costs more upkeep and breaks down more. A rebuild brings it back."],
          ["The trailer", "A reefer adds its cooling unit's fuel; reefer and flatbed freight pay drivers a little more a mile."],
          ["The route", "Tolls, and hills that take fuel to climb."],
          ["The destination", "Poor reload odds there mean a longer run after the load."],
        ],
      ),
      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's sheet › The money" }, [p(`<b>Your break-even</b> is a line in the money part, and the <b>break-even</b> mark on the bid rail. Tap a figure with a dotted underline for its explain sheet, which works the sum with your own numbers.`)]),
      h2("What this means for your decisions"),
      list([
        `Compare loads by profit, not rate: break-even already prices the empty miles both sides.`,
        `A cheap load into a busy market can beat a rich one into a quiet market, because the run after is shorter.`,
        `A worn truck has a higher break-even than a fresh one. Upkeep and repairs rise with wear.`,
        `Fuel moves with the market. When diesel rises, every break-even rises with it, and so does the fuel surcharge shippers pay (${link("fuel", "Fuel")}).`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Bidding at break-even to win.</b> At break-even you're working for nothing but your wage. Leave a margin.`,
        `<b>Forgetting the week's costs.</b> Break-even covers a load's own costs. The weekly bills (the lessor's minimum when shares fall short, yard rent, overhead on a bigger fleet) are paid from the margin above it (${link("the-weekly-bill", "The weekly bill")}).`,
        `<b>Treating a red figure as a typo.</b> The game isn't confused; the load is.`,
      ]),
      julia(`Break-even is a floor, not a target. Nobody ever bought a truck with zero.`, "proud"),
      h2("Read next"),
      list([`Before: ${link("bidding", "Bidding")}.`, `Next: ${link("places-and-commodities", "Places and commodities")}, ${link("reload-odds", "Reload odds")}.`, `Deeper: ${link("what-a-truck-costs", "What a truck costs")}, ${link("wear-and-repair", "Wear and repair")}, ${link("your-first-truck", "Your first truck")}.`]),
    ],
  });
};
