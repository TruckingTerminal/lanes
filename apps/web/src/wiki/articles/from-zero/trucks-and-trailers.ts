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
    summary: "How tractors, dry vans, reefers and flatbeds differ, what each one hauls and costs, and how equipment wears out, in real trucking and in LANES.",
    level: "basics",
    body: [
      p(`The thing everyone calls "a truck" is really two machines. The front part, with the engine and the driver, is the ${term("tractor")}. The long box or deck behind it is the trailer. They hook together and come apart, and a carrier can swap one trailer for another the way you'd swap one suitcase for another. The trailer you pull decides which freight you can haul.`),
      fromZero(
        [
          p(`A tractor is a very strong, very thirsty car that pulls a building. Highway tractors have a ${term("sleeper-berth", "sleeper")} behind the seats, a small bedroom for the nights on the road. Short-haul tractors don't have one, because their drivers get home every night.`),
          p(`The trailer is where the freight rides. In North America, the standard long-haul trailer is a fifty-three-foot box.`),
        ],
        "Two machines, one rig",
      ),
      h2("The three trailers"),
      table(
        ["Trailer", "What it hauls", "In LANES"],
        [
          [term("dry-van", "Dry van"), "A closed box for anything that doesn't need cooling, like paper, drinks, parts and boxed goods. It's the most common trailer on the road.", `About ${pct(cfg.freight.equipmentShare.van)} of the freight; pays the base rate`],
          [term("reefer", "Reefer"), "A refrigerated box with its own diesel cooling unit, for food, flowers and medicine.", `About ${pct(cfg.freight.equipmentShare.reefer)} of the freight; pays ×${num(cfg.rates.equipmentPremium.reefer, 2)}`],
          [term("flatbed", "Flatbed"), "An open deck for steel, lumber, machines and anything too big for a box. The load is chained and strapped down, and often covered with a tarp.", `About ${pct(cfg.freight.equipmentShare.flatbed)} of the freight; pays ×${num(cfg.rates.equipmentPremium.flatbed, 2)}`],
        ],
      ),
      p(`Each kind of trailer has its own market. In produce season, a city can be swamped with idle dry vans and still be short on reefers. So the same trip can pay differently depending on the trailer.`),
      h3("Reefers"),
      p(`A reefer's cooling unit burns its own diesel the whole time it's loaded, so cold freight costs more to haul. If the freight spoils, the receiver refuses it. ${ops.enabled ? `In LANES, the unit burns ${num(ops.reeferUnitGalPerHour, 1)} gallons an hour while loaded: on the road, through the night and while it waits at a dock. If a perishable load runs late and spoils, it pays nothing, and you also owe a cargo claim of ${pct(cfg.commodities.spoilClaimShare)} of its value. Reefer drivers earn ${pct(ops.driverPayMult.reefer - 1)} more per mile.` : ""}`),
      h3("Flatbeds"),
      p(`Flatbed loads have to be tied down with chains, straps, edge protectors and tarps, and ${term("securement", "securement")} rules spell out how. It's hard, skilled work, done at the shipper before the truck leaves. ${ops.enabled ? `In LANES, securing a load takes ${hours(ops.flatbedSecureMinutes[0] / 60)} to ${hours(ops.flatbedSecureMinutes[1] / 60)} at the shipper, and taking the tarps off takes ${num(ops.flatbedUntarpMinutes[0])} to ${num(ops.flatbedUntarpMinutes[1])} minutes at the receiver. An open deck is out in the weather, so about ${pct(ops.flatbedDamageOdds)} of loads end up with a damage claim of ${pct(ops.flatbedDamageShare)} of their value. The odds are higher in a northern winter and lower with a skilled driver. Flatbed drivers earn ${pct(ops.driverPayMult.flatbed - 1)} more per mile.` : ""}`),
      ...(cfg.docks.enabled
        ? [p(`The trailer also decides how the docks handle you. In LANES, reefer freight unloads ${docks[cfg.docks.byEquipment.reefer]}, and so do the dry groceries, drinks and parcels that go to the same warehouses. Other dry van freight unloads ${docks[cfg.docks.byEquipment.van]}, and flatbed freight unloads ${docks[cfg.docks.byEquipment.flatbed]} (${link("docks")}).`)]
        : []),
      h2("The tractors in LANES"),
      p(`There are three tiers of tractor, from the honest Workhorse up to the Flagship. The more expensive ones burn less fuel and break down less often.`),
      table(
        ["Tractor", "New, list", "mpg", "Breakdowns", "Maintenance"],
        tiers.map((k) => [tierName[k], fd(cfg.dealerFd.tractor[k]), num(cfg.tractors[k].mpg, 1), `×${num(cfg.tractors[k].breakdownMult, 1)}`, perMile(cfg.tractors[k].maintPerMile)]),
        "These are list prices. What you pay moves with the dealer's backlog and supply.",
      ),
      bars(
        tiers.map((k) => ({ label: tierName[k], value: 1_000 / cfg.tractors[k].mpg * cfg.fuel.baseFd, tone: k === "workhorse" ? ("accent" as const) : ("plain" as const), text: fd(1_000 / cfg.tractors[k].mpg * cfg.fuel.baseFd) })),
        { caption: `What the diesel for a thousand miles costs at the base price.` },
      ),
      p(`And here are the trailers:`),
      table(
        ["Trailer", "New, list", "Maintenance", ...(A.enabled ? ["Wears out over", "Rent per week"] : [])],
        kinds.map((k) => [kindName[k], fd(cfg.dealerFd.trailer[k]), perMile(cfg.trailers[k].maintPerMile), ...(A.enabled ? [mi(A.trailer.wearMi[k]), fd(A.rental.weeklyFd[k])] : [])]),
      ),
      p(`Your first truck belongs to the ${term("lessor")}, the leasing company that rents it to you. It's a Workhorse with a dry van. When you're ready for a truck of your own, read ${link("buying-new", "buying new")} and ${link("the-used-market", "the used market")}. ${A.enabled ? `In LANES, a tractor and its trailer are separate machines. Each one wears out, loses value and reaches the end of its life on its own schedule. When a tractor needs a different kind of trailer, you can swap trailers, drop one in your yard, or rent one by the week (for at least ${num(A.rental.minWeeks)} weeks).` : ""}`),
      h3("What buying adds"),
      p(`The list price isn't the whole bill.${cfg.costs.salesTax.enabled ? ` You also pay a sales tax of ${pct(cfg.costs.salesTax.pct)} on every truck and trailer, new or used.` : ""}${cfg.costs.newEquipmentTax.enabled ? ` On a new tractor or trailer there's a new equipment tax of ${pct(cfg.costs.newEquipmentTax.pct)} too, just like the excise tax on real heavy trucks the first time they're sold${cfg.costs.newEquipmentTax.firstNewFree ? ". You don't pay it on your first new truck, or on a trailer you buy in the same order" : ""}.` : ""} You pay for a new truck when you order it. It arrives ${num(cfg.dealerDelivery.baseDays)} days later in a quiet market, and it takes longer when the dealer is busy. Used trucks cost far less and arrive sooner, but they're already worn. They burn more fuel, need more repairs and end up in the shop sooner.`),
      h2("Wear"),
      p(`Equipment wears out, slowly and then all at once. A worn truck burns more fuel, needs more maintenance and breaks down far more often. Real carriers track it all and decide when a big repair is worth it and when it's time to sell.`),
      p(`In LANES, a tractor you own drops from 100% <b>condition</b> to 0 over the ${mi(wear.lifeMiles)} after its last rebuild. A fully worn tractor burns ${pct(1 / (1 - wear.mpgLossWorn) - 1)} more fuel and needs ${pct(wear.maintRiseWorn)} more maintenance. Breakdowns climb with the square of the wear, and they climb with the odometer too.`,),
      list([
        `<b>Breakdowns:</b> a new Workhorse breaks down about once every ${mi(1_000 / bd.per1000MiNew)}. As it wears, multiply that rate by (1 + ${num(bd.wornMultiplier)}·wear²). Each breakdown stops the truck for ${num(bd.delayHours[0])} to ${hours(bd.delayHours[1])} and costs ${fd(bd.repairFd[0])} to ${fd(bd.repairFd[1])} on a truck you own. On the lessor's truck, the lessor pays.`,
        `<b>Rebuilds:</b> once a truck you own is down to ${pct(wear.rebuildMaxCondition)} condition or worse and it's idle, you can send it to the shop for ${num(wear.rebuildDays)} days. It comes back at 100%. It costs ${fd(wear.rebuildFd.workhorse)} for a Workhorse (${fd(wear.rebuildFd.highwayPro)} Highway Pro, ${fd(wear.rebuildFd.flagship)} Flagship). The price goes up with the odometer, and at ${mi(wear.rebuildAgeMi)} it's double.`,
        ...(A.enabled
          ? [
              `<b>A tractor's life:</b> you can't rebuild a tractor past ${mi(A.tractor.lifeMi)} or after ${num(A.tractor.maxRebuilds)} rebuilds. From then on, it runs until it's worn out, and then it goes for scrap.`,
              `<b>Trailers</b> wear separately from the tractor. You can refurbish each one once, for ${kinds.map((k) => `${fd(A.trailer.refurbFd[k])} (${kindName[k].toLowerCase()})`).join(", ")}.`,
            ]
          : []),
        `<b>Million-mile trucks:</b> a truck gains a level every ${mi(wear.milesPerLevel)}, up to level ${num(wear.maxLevel)}. Every five levels improve its fuel economy by ${pct(wear.fuelBonusPerFiveLevels)}, up to ${pct(wear.maxFuelBonus)} in all.`,
      ]),
      p(`The lessor's truck stays at ${pct(wear.npcLeaseCondition)} condition and never wears any further. The lessor pays for breakdown repairs, but you still pay for the upkeep on every mile.`),
      example({
        title: `A Workhorse after ${mi(DRIVEN)}, compared to a new one`,
        lines: [
          { say: `Condition after ${mi(DRIVEN)} with no rebuild`, fig: pct(cond) },
          { say: `Fuel per mile: ${perMile(fuelFresh, 3)} when new, now`, fig: perMile(fuelWorn, 3) },
          { say: `Maintenance per mile: ${perMile(maintFresh, 3)} when new, now`, fig: perMile(maintWorn, 3) },
          { say: `Expected repairs per mile: ${perMile(repFresh, 3)} when new, now`, fig: perMile(repWorn, 3) },
        ],
        result: { say: "Extra cost on every mile", fig: perMile(extra, 3), op: "=" },
        note: `This counts only the tractor's costs, at the base fuel price with a typical driver. A rebuild now would cost about ${fd(rebuild)}. Without one, the wear is already costing you about ${fd(extra * 10_000)} more than a new truck would every ${mi(10_000)}, and the gap keeps growing. A worn truck also has a higher break-even, so it loses bids to fresher trucks.`,
      }),
      inLanes({ screen: "Truck tab", control: "a truck's card" }, [
        p(`Each truck shows its tractor, its trailer, its condition and its odometer. You'll find rebuilds and defect repairs under the truck's actions. The Yard holds your trailers and rents you more. To buy a tractor or a trailer, new or used, go to More › Dealer.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>The trailer picks your market.</b> Reefers pay more and cost more. Flatbeds pay more and take longer at the docks. A dry van has the most loads to choose from.`,
        `<b>Fuel economy is a trade-off.</b> A Highway Pro lists for ${fd(premium)} more than a Workhorse. When it's new and diesel is at the base price, it saves you about ${perMile(saving)} in fuel, upkeep and expected repairs. That adds up to about ${fd(saving * 100_000)} every ${mi(100_000)}.`,
        `<b>Rebuild on your schedule, not the breakdown's.</b> A worn truck costs you on every mile and every bid.`,
      ]),
      h2("Common mistakes"),
      list([
        `Buying the cheapest worn truck and spending the savings on repairs and fuel.`,
        `Running a reefer like a dry van. A loaded reefer burns diesel all night, even when it's parked.`,
        `Forgetting a truck's age. A rebuild resets the wear, not the odometer, so old trucks break down more even right after a rebuild.`,
      ]),
      julia(`People name their trucks. I recommend it. It's harder to run a truck into the ground when it's called Gloria.`),
      h2("In LANES"),
      list([
        `<b>Kept:</b> tractors and trailers as separate machines, the three common trailers and their markets, reefer units burning fuel, flatbed securement and weather damage, wear that costs on every mile, breakdowns, rebuilds and old age.`,
        `<b>Simplified:</b> there are only three tractor tiers and three trailers. Tires don't wear out separately, no load has a weight limit, and oversize freight doesn't need a permit.`,
        `<b>Read next:</b> ${link("docks")}, then ${link("wear-and-repair", "wear and repair")} and ${link("trailers-and-the-yard", "trailers and the yard")}.`,
      ]),
    ],
  });
};
