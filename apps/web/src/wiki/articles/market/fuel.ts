import type { EconomyConfig } from "@lanes/config";
import { article, example, fromZero, gal, h2, inLanes, julia, link, list, mi, num, p, pct, perMile, table, term } from "../../kit.js";

/** M12: Fuel: the diesel price, what a truck burns, the fuel surcharge and the rack spread. Engine: economics.ts fuelPrice, fscPerMile, tripCost; equipment.ts; step.ts idle fuel. */
export default (cfg: EconomyConfig) => {
  const f = cfg.fuel;
  const st = cfg.stabilizers;
  const ops = cfg.equipmentOps;
  const tax = cfg.costs.fuelTax;
  const w = cfg.wear;
  const lo = f.baseFd * (1 - st.rackSpreadBand);
  const hi = f.baseFd * (1 + st.rackSpreadBand);
  const fsc = (price: number) => (f.surchargePassThrough * (price - f.baseFd)) / f.surchargeMpg;
  const tiers = [
    ["Workhorse", cfg.tractors.workhorse.mpg],
    ["Highway Pro", cfg.tractors.highwayPro.mpg],
    ["Flagship", cfg.tractors.flagship.mpg],
  ] as const;
  // The worked example: a fresh Workhorse, a dry van (illustrative miles), with a new owner at the wheel: the owner's driving
  // skill starts at labor.owner.humanSkill (world.ts addOwner), against an average driver's 0.5 (wear.ts effectiveMpg).
  const loaded = 500;
  const empty = 60;
  const ownerOff = cfg.labor.driver.mpgRange * (cfg.labor.owner.humanSkill - 0.5);
  const mpg = cfg.tractors.workhorse.mpg * (1 + ownerOff);
  const weighted = ops.enabled ? loaded * ops.loadedFuelMult + empty * ops.emptyFuelMult : loaded + empty;
  const gallons = weighted / mpg;
  const cost = gallons * f.baseFd;
  const taxFd = tax.enabled ? gallons * tax.perGal : 0;
  const reeferRoad = ops.enabled ? (loaded / ops.reeferUnitMph) * ops.reeferUnitGalPerHour : 0;
  const reeferNight = ops.enabled ? ops.nightHours * ops.reeferUnitGalPerHour : 0;
  // At the top of the rack spread: what the surcharge pays back against what the truck burns extra.
  const extra = gallons * (hi - f.baseFd);
  const back = fsc(hi) * loaded;

  return article({
    id: "fuel",
    section: "market",
    title: "Fuel",
    summary: "What diesel costs in LANES, what moves the price, what your truck burns and why, and how much of a price increase the fuel surcharge gives back.",
    level: "game",
    body: [
      p(`Diesel and the driver's pay are the two biggest bills a truck runs up. In LANES, you pay the day's price for every gallon your trucks burn, whether they're loaded, empty, idling or keeping a reefer cold.`),
      fromZero(
        [
          p(`A loaded tractor-trailer gets single-digit miles per gallon, so a long run burns a lot of diesel. When diesel goes up, carriers don't eat all of it. Most freight comes with a ${term("fsc", "fuel surcharge")}, which is an extra amount per mile tied to a published average diesel price. Above a base price, the shipper pays the difference, worked out per mile at an agreed fuel economy.`),
          p(`Carriers also pay fuel tax on every gallon. They file it every quarter, and it's split among the states they drove in. Reefers burn extra, because the refrigeration unit has its own small engine that runs by the hour.`),
        ],
        "Diesel in trucking",
      ),
      h2("The price"),
      p(`Diesel costs the same at every pump on the map. It starts at ${num(f.baseFd, 2)} FD a gallon, and it doesn't follow the real pump price. The only thing that moves it is the ${term("rack-spread", "rack spread")}, one of the economy's published dials. Once a game month, the spread can move by up to ${pct(st.rackStepPerMonth)}, and it never goes more than ${pct(st.rackSpreadBand)} above or below the base. So diesel is always between ${num(lo, 2)} and ${num(hi, 2)} FD a gallon.`),
      p(`The spread moves to balance the economy. When too little FD is leaving the economy, diesel edges up. When too much is leaving, it edges down (${link("booms-and-busts", "Booms and busts")}).`),
      h2("What a truck burns"),
      table(
        ["Tractor", "Miles per gallon, new"],
        tiers.map(([name, m]) => [name, num(m, 1)]),
        `This is the tractor's own figure, before the adjustments below.`,
      ),
      list([
        `<b>Wear.</b> A worn truck burns more. When it's fully worn, its miles per gallon are down by ${pct(w.mpgLossWorn)}. A rebuild brings them back (${link("wear-and-repair", "Wear and repair")}).`,
        `<b>Experience.</b> A truck levels up every ${mi(w.milesPerLevel)}. Every five levels, it gets ${pct(w.fuelBonusPerFiveLevels)} more efficient, up to ${pct(w.maxFuelBonus)}.`,
        `<b>The driver.</b> A skilled driver gets up to ${pct(cfg.labor.driver.mpgRange / 2)} more out of a gallon than an average one, and a poor driver can get up to that much less. A new owner driving their own first truck starts ${ownerOff < 0 ? `${pct(-ownerOff)} under average` : ownerOff > 0 ? `${pct(ownerOff)} over average` : "at average"} and gets better with the miles.`,
        ...(ops.enabled
          ? [
              `<b>The load.</b> A loaded mile burns ×${num(ops.loadedFuelMult, 2)} the truck's base figure, and an empty one burns ×${num(ops.emptyFuelMult, 2)}.`,
              `<b>A reefer's cooling unit</b> burns ${num(ops.reeferUnitGalPerHour, 1)} gallons an hour while it's loaded. That includes the road, the driver's ${num(ops.nightHours)}-hour night, and any wait at a dock.`,
            ]
          : []),
        `<b>Climbs.</b> A mountain lane burns extra fuel on the grades. Shippers pay for that in the rate, the same way they pay for tolls.`,
        `<b>Sitting.</b> When a truck with a driver ends the day idle, it burns ${gal(cfg.costs.idleFuelGalPerDay)} keeping the cab warm or cool. A truck that sits costs you money from day one.`,
      ]),
      ...(tax.enabled ? [p(`There's a fuel tax on top of the pump price. It's ${num(tax.perGal, 2)} FD for every gallon your company burns in a month, on the road and idling, and you pay it when the month closes (${link("taxes-and-fees", "Taxes and fees")}).`)] : []),
      example({
        title: `A ${mi(loaded)} dry-van load with ${mi(empty)} empty, on a new Workhorse`,
        lines: [
          ...(ops.enabled
            ? [
                { say: `${num(loaded)} loaded miles × ${num(ops.loadedFuelMult, 2)}`, fig: num(loaded * ops.loadedFuelMult) },
                { say: `${num(empty)} empty miles × ${num(ops.emptyFuelMult, 2)}`, fig: num(empty * ops.emptyFuelMult), op: "+" as const },
              ]
            : [{ say: `${num(loaded + empty)} miles`, fig: num(loaded + empty) }]),
          { say: `At ${num(mpg, 2)} miles per gallon: the Workhorse's ${num(cfg.tractors.workhorse.mpg, 1)}${ownerOff !== 0 ? `, ${ownerOff < 0 ? "less" : "plus"} ${pct(Math.abs(ownerOff))} for a new owner at the wheel` : ""}`, fig: gal(gallons, 1), op: "÷" },
          { say: `At ${num(f.baseFd, 2)} FD per gallon`, fig: `${num(cost)} FD`, op: "×" },
          ...(tax.enabled ? [{ say: `Fuel tax, ${num(tax.perGal, 2)} FD per gallon, paid when the month closes`, fig: `${num(taxFd)} FD`, op: "+" as const }] : []),
        ],
        result: { say: "Fuel for the trip", fig: `${num(cost + taxFd)} FD`, op: "=" },
        note: `That's ${perMile((cost + taxFd) / loaded)} for each loaded mile, with you driving. An average driver would burn about ${gal(weighted / cfg.tractors.workhorse.mpg, 0)}.${ops.enabled ? ` In a reefer, the same trip adds about ${gal(reeferRoad, 0)} for the cooling unit on the road, and ${gal(reeferNight, 0)} for each night it's loaded.` : ""}`,
      }),
      h2("The fuel surcharge"),
      p(`Every load's reference rate includes a fuel surcharge. The game takes ${pct(f.surchargePassThrough)} of the difference between today's diesel price and the base price, and divides it by ${num(f.surchargeMpg, 1)} miles per gallon. That's the surcharge for each loaded mile. When diesel is at the base price, it's nothing. At the top of the rack spread, it's ${perMile(fsc(hi), 3)}. At the bottom it goes negative, ${perMile(fsc(lo), 3)}, and loads pay a little less.`),
      p(`The surcharge never covers the whole increase. It pays back ${pct(f.surchargePassThrough)}, and it assumes ${num(f.surchargeMpg, 1)} miles per gallon. Empty miles, a thirsty truck and a reefer's cooling unit are on you. On the example trip, at the top of the spread, diesel costs ${num(extra)} FD more and the surcharge brings back ${num(back)} FD.`),
      julia(`The surcharge is a cushion, not a refund. The cheapest gallon is the one an empty mile didn't burn.`),
      inLanes({ screen: "More › Company", control: "Market" }, [
        p(`"Diesel" shows today's price per gallon. When the section is closed, you'll still see the price on its line. Every load's break-even counts its fuel at today's price.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `Diesel moves slowly here, and it stays in a narrow band. The empty miles you run and the wear on your truck can move your fuel bill more than the price does.`,
        `A newer or better tractor saves fuel on every mile. Whether that pays for the truck depends on how many miles you run (${link("what-a-truck-costs", "What a truck costs")}).`,
        `Don't let trucks with drivers sit. An idle day burns fuel and doesn't earn a dime.`,
        `Reefers cost more to run. The premium on their rates is there to pay for it.`,
      ]),
      h2("Common mistakes"),
      list([
        `Counting on the surcharge to cover a price increase. It covers only part of it, and only on loaded miles.`,
        `Forgetting about the reefer's cooling unit at night. When a loaded reefer is parked for the driver's rest, the unit is still burning fuel.`,
        `Running a worn truck to save on a rebuild. Its fuel bill goes up as it wears.`,
      ]),
      p(`Before this: ${link("what-a-truck-costs", "What a truck costs")} and ${link("how-rates-are-set", "How rates are set")}. Next: ${link("break-even", "Your break-even")} and ${link("taxes-and-fees", "Taxes and fees")}.`),
    ],
  });
};
