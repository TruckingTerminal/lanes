import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, perMile, table, term } from "../../kit.js";

/** Z8. Tractors, dry vans, reefers and flatbeds, and wear; and the equipment LANES sells and wears out. */
export default (cfg: EconomyConfig) => {
  const tiers = ["workhorse", "highwayPro", "flagship"] as const;
  const tierName = { workhorse: "Workhorse", highwayPro: "Highway Pro", flagship: "Flagship" } as const;
  const kinds = ["van", "reefer", "flatbed"] as const;
  const kindName = { van: "Dry van", reefer: "Reefer", flatbed: "Flatbed" } as const;
  const ops = cfg.equipmentOps;
  const wear = cfg.wear;
  const bd = cfg.breakdowns;
  const A = cfg.assets;
  const docks = { appointment: "by appointment", fcfs: "first come, first served", daylight: "in daylight" } as Record<string, string>;
  // The worked example: a Workhorse fresh against the same truck half worn, a typical driver, at base fuel.
  const t = cfg.tractors.workhorse;
  const DRIVEN = 100_000;
  const cond = Math.max(0, 1 - DRIVEN / wear.lifeMiles);
  const worn = 1 - cond;
  const fuelFresh = cfg.fuel.baseFd / t.mpg;
  const fuelWorn = cfg.fuel.baseFd / (t.mpg * (1 - wear.mpgLossWorn * worn));
  const maintFresh = t.maintPerMile;
  const maintWorn = t.maintPerMile * (1 + wear.maintRiseWorn * worn);
  const repair = (bd.repairFd[0] + bd.repairFd[1]) / 2;
  const repFresh = (bd.per1000MiNew * t.breakdownMult * repair) / 1000;
  const repWorn = (bd.per1000MiNew * t.breakdownMult * (1 + bd.wornMultiplier * worn * worn) * (1 + DRIVEN / bd.ageMi) * repair) / 1000;
  const extra = fuelWorn + maintWorn + repWorn - (fuelFresh + maintFresh + repFresh);
  const rebuild = wear.rebuildFd.workhorse * (1 + DRIVEN / wear.rebuildAgeMi);
  // A dearer tractor against the Workhorse, both new, at base fuel: what it costs more and saves a mile.
  const hp = cfg.tractors.highwayPro;
  const premium = cfg.dealerFd.tractor.highwayPro - cfg.dealerFd.tractor.workhorse;
  const saving = cfg.fuel.baseFd / t.mpg - cfg.fuel.baseFd / hp.mpg + (t.maintPerMile - hp.maintPerMile) + (bd.per1000MiNew * (t.breakdownMult - hp.breakdownMult) * repair) / 1000;
  return article({
    id: "trucks-and-trailers",
    section: "from-zero",
    title: "Trucks and trailers",
    summary: "Tractors, dry vans, reefers and flatbeds, what each hauls and costs, and how equipment wears out, in trucking and in LANES.",
    level: "basics",
    body: [
      p(`The thing everyone calls "a truck" is really two machines. The front part, with the engine and the driver, is the ${term("tractor")}. The long box or deck behind it is the trailer. They hook together and come apart, and a carrier can swap one trailer for another the way you'd swap one suitcase for another. Which trailer decides which freight you can haul.`),
      fromZero(
        [
          p(`A tractor is a very strong, very thirsty car that pulls a building. Highway tractors have a ${term("sleeper-berth", "sleeper")} behind the seats, a small bedroom for the nights on the road. Short-haul tractors go without and get home each night.`),
          p(`The trailer is where the freight rides. In North America the long-haul standard is a fifty-three-foot box.`),
        ],
        "Two machines, one rig",
      ),
      h2("The three trailers"),
      table(
        ["Trailer", "What it hauls", "In LANES"],
        [
          [term("dry-van", "Dry van"), "A closed box for anything that needs no cooling: boxes, paper, drinks, parts. The most common trailer on the road.", `About ${pct(cfg.freight.equipmentShare.van)} of the freight; the base rate`],
          [term("reefer", "Reefer"), "A refrigerated box with its own diesel cooling unit, for food, flowers, medicine.", `About ${pct(cfg.freight.equipmentShare.reefer)} of the freight; pays ×${num(cfg.rates.equipmentPremium.reefer, 2)}`],
          [term("flatbed", "Flatbed"), "An open deck for steel, lumber, machines and anything too big for a box. The load is chained, strapped and often tarped.", `About ${pct(cfg.freight.equipmentShare.flatbed)} of the freight; pays ×${num(cfg.rates.equipmentPremium.flatbed, 2)}`],
        ],
      ),
      p(`Each kind has its own market. A city can be swamped with idle dry vans while its reefers are scarce in produce season, so the same trip pays differently by trailer.`),
      h3("Reefers"),
      p(`A reefer's cooling unit runs on its own diesel, all the time it's loaded, so cold freight costs more to haul. Spoil it and the receiver refuses it. ${ops.enabled ? `In LANES the unit burns ${num(ops.reeferUnitGalPerHour, 1)} gallons an hour while loaded: on the road, through the night and while it waits at a dock. A late perishable that spoils pays nothing and costs a cargo claim of ${pct(cfg.commodities.spoilClaimShare)} of its value. Reefer drivers earn ${pct(ops.driverPayMult.reefer - 1)} more a mile.` : ""}`),
      h3("Flatbeds"),
      p(`Flatbed loads have to be tied down: chains, straps, edge protectors and tarps, which ${term("securement", "securement")} rules spell out. It's hard, skilled work, done at the shipper before the truck leaves. ${ops.enabled ? `In LANES securing takes ${hours(ops.flatbedSecureMinutes[0] / 60)} to ${hours(ops.flatbedSecureMinutes[1] / 60)} at the shipper and untarping ${num(ops.flatbedUntarpMinutes[0])} to ${num(ops.flatbedUntarpMinutes[1])} minutes at the receiver. An open deck meets the weather: about ${pct(ops.flatbedDamageOdds)} of loads take a damage claim of ${pct(ops.flatbedDamageShare)} of their value, more in a northern winter, less with a skilled driver. Flatbed drivers earn ${pct(ops.driverPayMult.flatbed - 1)} more a mile.` : ""}`),
      ...(cfg.docks.enabled
        ? [p(`The trailer also sets the docks you deal with: in LANES reefer freight (and the dry groceries, drinks and parcels that go to the same warehouses) unloads ${docks[cfg.docks.byEquipment.reefer]}, other dry van freight ${docks[cfg.docks.byEquipment.van]}, flatbed ${docks[cfg.docks.byEquipment.flatbed]} (${link("docks")}).`)]
        : []),
      h2("The tractors in LANES"),
      p(`Three tiers of tractor, from the honest Workhorse to the Flagship. Dearer ones burn less fuel and break down less.`),
      table(
        ["Tractor", "New, list", "mpg", "Breakdowns", "Maintenance"],
        tiers.map((k) => [tierName[k], fd(cfg.dealerFd.tractor[k]), num(cfg.tractors[k].mpg, 1), `×${num(cfg.tractors[k].breakdownMult, 1)}`, perMile(cfg.tractors[k].maintPerMile)]),
        "Prices move with the dealer's backlog and supply; these are list.",
      ),
      bars(
        tiers.map((k) => ({ label: tierName[k], value: 1_000 / cfg.tractors[k].mpg * cfg.fuel.baseFd, tone: k === "workhorse" ? ("accent" as const) : ("plain" as const), text: fd(1_000 / cfg.tractors[k].mpg * cfg.fuel.baseFd) })),
        { caption: `Diesel for a thousand miles at base price.` },
      ),
      p(`And the trailers:`),
      table(
        ["Trailer", "New, list", "Maintenance", ...(A.enabled ? ["Wears out over", "Rent a week"] : [])],
        kinds.map((k) => [kindName[k], fd(cfg.dealerFd.trailer[k]), perMile(cfg.trailers[k].maintPerMile), ...(A.enabled ? [mi(A.trailer.wearMi[k]), fd(A.rental.weeklyFd[k])] : [])]),
      ),
      p(`Your first truck is the ${term("lessor")}'s: a Workhorse with a dry van. Buying your own, new or used, is ${link("buying-new", "buying new")} and ${link("the-used-market", "the used market")}. ${A.enabled ? `A tractor and its trailer are separate things in LANES: each has its own wear, its own value and its own life, and a trailer can be swapped, dropped in your yard or rented by the week (at least ${num(A.rental.minWeeks)} weeks) when a tractor needs a different kind.` : ""}`),
      h3("What buying adds"),
      p(`List price isn't the whole bill.${cfg.costs.salesTax.enabled ? ` A sales tax of ${pct(cfg.costs.salesTax.pct)} goes on every truck and trailer, new or used.` : ""}${cfg.costs.newEquipmentTax.enabled ? ` A new tractor or trailer also pays a new equipment tax of ${pct(cfg.costs.newEquipmentTax.pct)}, as real new heavy trucks pay an excise tax at their first sale${cfg.costs.newEquipmentTax.firstNewFree ? "; a company's first new truck, with its trailer, is free of it" : ""}.` : ""} A new truck is paid for when ordered and arrives ${num(cfg.dealerDelivery.baseDays)} days later in a quiet market, longer when the dealer is busy. Used trucks cost far less and come sooner, and they're worn: more fuel, more repairs, sooner to the shop.`),
      h2("Wear"),
      p(`Equipment wears out, slowly and then all at once. A worn truck burns more fuel, needs more maintenance and breaks down far more often. Real carriers track it all and decide when a big repair is worth it and when it's time to sell.`),
      p(`In LANES an owned tractor's <b>condition</b> falls from 100% to 0 over ${mi(wear.lifeMiles)} since its last rebuild. Fully worn it uses ${pct(1 / (1 - wear.mpgLossWorn) - 1)} more fuel and ${pct(wear.maintRiseWorn)} more maintenance, and breakdowns climb with the square of the wear and with the odometer.`,),
      list([
        `<b>Breakdowns:</b> a new Workhorse about once every ${mi(1_000 / bd.per1000MiNew)}, ×(1 + ${num(bd.wornMultiplier)}·wear²) as it wears. Each one stops the truck ${num(bd.delayHours[0])} to ${hours(bd.delayHours[1])} and costs ${fd(bd.repairFd[0])} to ${fd(bd.repairFd[1])} on an owned truck; the lessor pays on a leased one.`,
        `<b>Rebuilds:</b> at ${pct(wear.rebuildMaxCondition)} condition or worse, an idle owned truck can go to the shop for ${num(wear.rebuildDays)} days and come back at 100%. It costs ${fd(wear.rebuildFd.workhorse)} for a Workhorse (${fd(wear.rebuildFd.highwayPro)} Highway Pro, ${fd(wear.rebuildFd.flagship)} Flagship), more the higher the odometer: double at ${mi(wear.rebuildAgeMi)}.`,
        ...(A.enabled
          ? [
              `<b>A tractor's life:</b> no rebuild past ${mi(A.tractor.lifeMi)} or past ${num(A.tractor.maxRebuilds)} rebuilds; after that it runs until it's worn out and goes for scrap.`,
              `<b>Trailers</b> wear on their own, and can be refurbished once, for ${kinds.map((k) => `${fd(A.trailer.refurbFd[k])} (${kindName[k].toLowerCase()})`).join(", ")}.`,
            ]
          : []),
        `<b>Million-mile trucks:</b> a truck gains a level every ${mi(wear.milesPerLevel)}, up to ${num(wear.maxLevel)}; every five levels adds ${pct(wear.fuelBonusPerFiveLevels)} fuel economy, up to ${pct(wear.maxFuelBonus)}.`,
      ]),
      p(`The lessor's truck is kept at ${pct(wear.npcLeaseCondition)} condition and never wears further, and the lessor pays its breakdown repairs; the upkeep by the mile is still yours.`),
      example({
        title: `A Workhorse after ${mi(DRIVEN)}, against new`,
        lines: [
          { say: `Condition after ${mi(DRIVEN)} with no rebuild`, fig: pct(cond) },
          { say: `Fuel a mile: ${perMile(fuelFresh, 3)} new, now`, fig: perMile(fuelWorn, 3) },
          { say: `Maintenance a mile: ${perMile(maintFresh, 3)} new, now`, fig: perMile(maintWorn, 3) },
          { say: `Expected repairs a mile: ${perMile(repFresh, 3)} new, now`, fig: perMile(repWorn, 3) },
        ],
        result: { say: "Extra cost on every mile", fig: perMile(extra, 3), op: "=" },
        note: `The tractor's own costs only, at base fuel with a typical driver. A rebuild now would cost about ${fd(rebuild)}; left alone, the wear already costs about ${fd(extra * 10_000)} more than new every ${mi(10_000)}, and the gap keeps growing. A worn truck's higher break-even also loses bids to fresher ones.`,
      }),
      inLanes({ screen: "Truck tab", control: "a truck's card" }, [
        p(`Each truck shows its tractor, its trailer, its condition and its odometer. Rebuild and fixing defects are under the truck's actions; the Yard holds your trailers and rents more. More › Dealer sells tractors and trailers, new and used.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>The trailer picks your market.</b> Reefers pay more and cost more; flatbeds pay more and take longer at the docks. A dry van has the most loads to choose from.`,
        `<b>Fuel economy is a trade.</b> A Highway Pro lists for ${fd(premium)} more than a Workhorse. New, at base diesel, it saves about ${perMile(saving)} in fuel, upkeep and expected repairs: some ${fd(saving * 100_000)} every ${mi(100_000)}.`,
        `<b>Rebuild on your schedule, not the breakdown's.</b> A worn truck costs you on every mile and every bid.`,
      ]),
      h2("Common mistakes"),
      list([
        `Buying the cheapest worn truck and spending the savings on repairs and fuel.`,
        `Running a reefer like a dry van: idle loaded reefers burn diesel all night.`,
        `Forgetting a truck's age: a rebuild resets the wear, not the odometer, so old trucks break down more even when fresh.`,
      ]),
      julia(`People name their trucks. I recommend it. It's harder to run a truck into the ground when it's called Gloria.`),
      h2("In LANES"),
      list([
        `<b>Kept:</b> tractors and trailers as separate machines, the three common trailers and their markets, reefer units burning fuel, flatbed securement and weather damage, wear that costs on every mile, breakdowns, rebuilds and old age.`,
        `<b>Simplified:</b> three tractor tiers and three trailers, no tire wear of its own, no weight limits or permits for oversize freight.`,
        `<b>Read next:</b> ${link("docks")}, then ${link("wear-and-repair", "wear and repair")} and ${link("trailers-and-the-yard", "trailers and the yard")}.`,
      ]),
    ],
  });
};
