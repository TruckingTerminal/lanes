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
    summary: "What diesel costs in LANES, what moves it, what your truck burns and why, and how much of a price rise the fuel surcharge gives back.",
    level: "game",
    body: [
      p(`Diesel is one of the two biggest bills a truck runs up, with the driver's pay. In LANES you pay it at the day's price for every gallon your trucks burn, loaded, empty, idling or keeping a reefer cold.`),
      fromZero(
        [
          p(`A loaded tractor-trailer gets single-digit miles per gallon, so a long run burns a lot of diesel. When diesel rises, carriers don't eat all of it: most freight carries a ${term("fsc", "fuel surcharge")}, an extra amount per mile tied to a published average diesel price. Above a base price, the shipper pays the difference, worked out per mile at an agreed fuel economy.`),
          p(`Carriers also pay fuel tax on every gallon, filed by the quarter and split among the states they drove in. And reefers burn extra: their refrigeration unit has its own small engine, running by the hour.`),
        ],
        "Diesel in trucking",
      ),
      h2("The price"),
      p(`Diesel in LANES is the same at every pump on the map. It starts at ${num(f.baseFd, 2)} FD a gallon and doesn't follow the real pump price. It moves only with the ${term("rack-spread", "rack spread")}, one of the economy's published dials: once a game month it may move up to ${pct(st.rackStepPerMonth)}, and it never leaves ${pct(st.rackSpreadBand)} either side of the base. So diesel always sits between ${num(lo, 2)} and ${num(hi, 2)} FD a gallon.`),
      p(`It moves against the economy's balance: when too little FD is leaving the economy, diesel edges up; when too much is, it edges down (${link("booms-and-busts", "Booms and busts")}).`),
      h2("What a truck burns"),
      table(
        ["Tractor", "Miles a gallon, new"],
        tiers.map(([name, m]) => [name, num(m, 1)]),
        `The tractor's own figure, before the adjustments below.`,
      ),
      list([
        `<b>Wear.</b> A worn truck burns more: fully worn, its miles a gallon fall by ${pct(w.mpgLossWorn)}. A rebuild restores it (${link("wear-and-repair", "Wear and repair")}).`,
        `<b>Experience.</b> Every ${mi(w.milesPerLevel)} a truck levels up, and every five levels it gains ${pct(w.fuelBonusPerFiveLevels)} in efficiency, up to ${pct(w.maxFuelBonus)}.`,
        `<b>The driver.</b> A skilled driver gets up to ${pct(cfg.labor.driver.mpgRange / 2)} more from a gallon than an average one; a poor one, that much less. A new owner driving their own first truck starts ${ownerOff < 0 ? `${pct(-ownerOff)} under average` : ownerOff > 0 ? `${pct(ownerOff)} over average` : "at average"} and gets better with the miles.`,
        ...(ops.enabled
          ? [
              `<b>The load.</b> A loaded mile burns ×${num(ops.loadedFuelMult, 2)} the truck's base, an empty one ×${num(ops.emptyFuelMult, 2)}.`,
              `<b>A reefer's unit</b> burns ${num(ops.reeferUnitGalPerHour, 1)} gallons an hour while loaded: on the road, through the driver's ${num(ops.nightHours)}-hour night, and while it waits at a dock.`,
            ]
          : []),
        `<b>Climbs.</b> A mountain lane burns extra fuel on its grades; shippers pay that in the rate, like tolls.`,
        `<b>Sitting.</b> A crewed truck that ends the day idle burns ${gal(cfg.costs.idleFuelGalPerDay)} keeping the cab warm or cool. A truck that sits costs money from day one.`,
      ]),
      ...(tax.enabled ? [p(`On top of the pump price, every gallon a company burns in a month, on the road and idling, pays a fuel tax of ${num(tax.perGal, 2)} FD at the month's close (${link("taxes-and-fees", "Taxes and fees")}).`)] : []),
      example({
        title: `A ${mi(loaded)} dry-van load with ${mi(empty)} empty, on a new Workhorse`,
        lines: [
          ...(ops.enabled
            ? [
                { say: `${num(loaded)} loaded miles × ${num(ops.loadedFuelMult, 2)}`, fig: num(loaded * ops.loadedFuelMult) },
                { say: `${num(empty)} empty miles × ${num(ops.emptyFuelMult, 2)}`, fig: num(empty * ops.emptyFuelMult), op: "+" as const },
              ]
            : [{ say: `${num(loaded + empty)} miles`, fig: num(loaded + empty) }]),
          { say: `At ${num(mpg, 2)} miles a gallon: the Workhorse's ${num(cfg.tractors.workhorse.mpg, 1)}${ownerOff !== 0 ? `, ${ownerOff < 0 ? "less" : "plus"} ${pct(Math.abs(ownerOff))} for a new owner at the wheel` : ""}`, fig: gal(gallons, 1), op: "÷" },
          { say: `At ${num(f.baseFd, 2)} FD a gallon`, fig: `${num(cost)} FD`, op: "×" },
          ...(tax.enabled ? [{ say: `Fuel tax, ${num(tax.perGal, 2)} FD a gallon, at the month's close`, fig: `${num(taxFd)} FD`, op: "+" as const }] : []),
        ],
        result: { say: "Fuel for the trip", fig: `${num(cost + taxFd)} FD`, op: "=" },
        note: `That's ${perMile((cost + taxFd) / loaded)} for each loaded mile, with you driving. An average driver would burn about ${gal(weighted / cfg.tractors.workhorse.mpg, 0)}.${ops.enabled ? ` The same trip in a reefer adds about ${gal(reeferRoad, 0)} for the unit on the road and ${gal(reeferNight, 0)} for each night loaded.` : ""}`,
      }),
      h2("The fuel surcharge"),
      p(`Every load's reference rate carries a fuel surcharge: ${pct(f.surchargePassThrough)} of the difference between today's diesel and the base price, divided by ${num(f.surchargeMpg, 1)} miles a gallon, per loaded mile. At the base price it's nothing; at the top of the rack spread it's ${perMile(fsc(hi), 3)}; at the bottom it goes negative, ${perMile(fsc(lo), 3)}, and loads pay a little less.`),
      p(`It never covers the whole rise. It pays back ${pct(f.surchargePassThrough)} and assumes ${num(f.surchargeMpg, 1)} miles a gallon, so empty miles, a thirsty truck or a reefer's unit are yours to cover. On the example trip at the top of the spread, diesel costs ${num(extra)} FD more and the surcharge brings back ${num(back)} FD.`),
      julia(`The surcharge is a cushion, not a refund. The cheapest gallon is the one an empty mile didn't burn.`),
      inLanes({ screen: "More › Company", control: "Market" }, [
        p(`"Diesel" shows today's price per gallon, and the fold's line shows it closed. Every load's break-even counts its fuel at today's price.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `Diesel moves slowly and within a narrow band here. Rates, empty miles and wear move your fuel bill more than the price does.`,
        `A newer or better tractor saves fuel on every mile; whether that pays for the truck is a question of how many miles you run (${link("what-a-truck-costs", "What a truck costs")}).`,
        `Don't let crewed trucks sit. A day idle burns fuel and earns nothing.`,
        `Reefers cost more to run. Their premium on the rate is there to pay for it.`,
      ]),
      h2("Common mistakes"),
      list([
        `Counting on the surcharge to cover a price rise. It covers part of it, on loaded miles only.`,
        `Forgetting the reefer unit's night. A loaded reefer parked for the driver's rest still burns.`,
        `Running a worn truck to save on a rebuild. Its fuel bill grows with its wear.`,
      ]),
      p(`Before this: ${link("what-a-truck-costs", "What a truck costs")} and ${link("how-rates-are-set", "How rates are set")}. Next: ${link("break-even", "Your break-even")} and ${link("taxes-and-fees", "Taxes and fees")}.`),
    ],
  });
};
