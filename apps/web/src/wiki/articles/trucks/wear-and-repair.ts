import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, table, term } from "../../kit.js";

/**
 * O5, wear and repair (outline: E trips, wear, assets; C wear, breakdowns, assets.tractor; G wear). Written to the engine:
 * condition by the miles since the last rebuild, a leased truck's fixed condition (wear.ts condition), what wear does to
 * fuel and upkeep (wear.ts effectiveMpg, maintenancePerMile), the breakdown odds (wear.ts breakdownsPer1000Mi: the tier,
 * the square of wear, age on an owned truck, the driver, defects; trips.ts breakDown with the grades' and the maintenance
 * manager's multipliers), the repair bill and road service (trips.ts breakDown; businesses.ts roadService), the rebuild
 * (actions.ts rebuild_truck; wear.ts rebuildCost, rebuildable), the end of a tractor's life (wear.ts tractorWornOut;
 * assets.ts), levels (wear.ts truckLevel, levelFuelBonus), defects (safety.ts safetyTick; actions.ts fix_defects) and the
 * break-even's expected repairs (economics.ts breakEvenPerMile). The Guide's wear page is a stand-in this replaces.
 */
export default (cfg: EconomyConfig) => {
  const wr = cfg.wear;
  const bd = cfg.breakdowns;
  const tr = cfg.assets.tractor;
  const assetsOn = cfg.assets.enabled;
  const mnt = cfg.safety.maintenance;
  const rs = cfg.businesses.roadService;
  const tierName = { workhorse: "Workhorse", highwayPro: "Highway Pro", flagship: "Flagship" } as const;
  const tiers = ["workhorse", "highwayPro", "flagship"] as const;

  const cond = (milesSince: number) => Math.max(0, 1 - milesSince / wr.lifeMiles);
  // Breakdowns per 1,000 miles for an owned truck with an average driver and no defects.
  const per1000 = (tier: (typeof tiers)[number], c: number, odo: number) => {
    const wear = 1 - c;
    return bd.per1000MiNew * cfg.tractors[tier].breakdownMult * (1 + bd.wornMultiplier * wear * wear) * (1 + odo / bd.ageMi);
  };
  const rebuild = (tier: (typeof tiers)[number], odo: number) => wr.rebuildFd[tier] * (1 + odo / wr.rebuildAgeMi);
  const midRepair = (bd.repairFd[0] + bd.repairFd[1]) / 2;

  // Worked example (scenario): a Workhorse with 300,000 miles on the odometer, at three conditions.
  const odo = 300_000;
  const conds = [1, 0.5, 0.2];
  const runMi = 10_000;
  const levelAt = (odo: number) => Math.min(wr.maxLevel, Math.floor(odo / wr.milesPerLevel));
  const levelBonusAt = (odo: number) => Math.min(wr.maxFuelBonus, Math.floor(levelAt(odo) / 5) * wr.fuelBonusPerFiveLevels);
  // The most miles an owned tractor runs from new: each run of wear to 0%, rebuilt between, the last to the scrap line.
  const ownedMaxMi = Math.min(tr.lifeMi, wr.lifeMiles * (tr.maxRebuilds + 1 - tr.scrapAtCondition));
  const levelForMaxBonus = Math.ceil(wr.maxFuelBonus / wr.fuelBonusPerFiveLevels) * 5;
  // The NPC used lot's rig (usedMarket.npcLot; dealer.ts lotSpec): the rest of its run, its rebuilds left, the last run to the scrap line.
  const lot = cfg.usedMarket.npcLot;
  const lotMaxMi = Math.min(tr.lifeMi, lot.odometer + (wr.lifeMiles - lot.milesSinceRebuild) + wr.lifeMiles * Math.max(0, tr.maxRebuilds - lot.rebuilds) - wr.lifeMiles * tr.scrapAtCondition);
  // The odometer at which the levels stop (wear.ts truckLevel).
  const topLevelMi = wr.maxLevel * wr.milesPerLevel;

  return article({
    id: "wear-and-repair",
    section: "trucks",
    title: "Wear and repair",
    summary: "How a truck wears out, what wear costs in fuel, upkeep and breakdowns, and when to rebuild, sell or scrap it.",
    level: "game",
    body: [
      p(`Every mile a truck drives takes a little out of it. In LANES that's a single figure, the truck's ${term("condition")}, and it quietly moves almost every cost the truck has: the fuel it burns, the upkeep it needs and how often it breaks down on the road.`),
      fromZero(
        [
          p(`A big diesel truck is built to run a long time, often a million miles or more, but not without work. Engines, transmissions and brakes wear. Fleets plan for it: they rebuild the engine (an "in-frame overhaul") when it's tired, or sell the truck to someone who'll run it cheaper and buy new.`),
          p(`A worn truck burns more fuel, costs more to keep up, and breaks down more. A breakdown on the road is the expensive kind: a tow or a road-service call, a repair bill, and a load sitting on a truck that isn't moving.`),
        ],
        "Wear, from zero",
      ),

      h2("Condition"),
      p(`An owned truck's condition starts at ${pct(1)} and falls with the miles it drives since it was built or last rebuilt, reaching ${pct(0)} after ${mi(wr.lifeMiles)}.`),
      p(`A leased truck is the lessor's to keep up. Its condition holds at ${pct(wr.npcLeaseCondition)} for as long as you run it, and the lessor pays a breakdown's repair bill. The time the truck loses is still yours.`),
      table(
        ["Miles since rebuild", "Condition", "Fuel", "Upkeep a mile"],
        [0, 1, 2, 3].map((q) => {
          const f = q / 4;
          const miles = f * wr.lifeMiles;
          const c = cond(miles);
          return [mi(miles), pct(c), `−${pct(wr.mpgLossWorn * (1 - c), 0)} mpg`, `×${num(1 + wr.maintRiseWorn * (1 - c), 2)}`];
        }),
        "What wear does on its own, before the driver and the make.",
      ),
      p(`The make matters too. A ${tierName.flagship} starts with more miles to the gallon, costs less a mile to keep up and breaks down less than a ${tierName.workhorse} (${link("trucks-and-trailers")}).`),

      h2("Breakdowns"),
      p(`A ${term("breakdown")} can happen on any mile. The odds start small on a new truck and rise with:`),
      list([
        `<b>Wear, squared.</b> A truck at half condition breaks down about ×${num(1 + bd.wornMultiplier * 0.5 * 0.5, 0)} as often as a fresh one; a worn-out one about ×${num(1 + bd.wornMultiplier, 0)}.`,
        `<b>Age, on an owned truck.</b> The odometer adds to the odds, and a rebuild doesn't reset the odometer: an old truck breaks down more than a young one at the same condition.`,
        `<b>The make.</b> ${tiers.map((t) => `${tierName[t]} ×${num(cfg.tractors[t].breakdownMult, 1)}`).join(", ")}.`,
        `<b>The driver.</b> A skilled driver is easier on a truck, up to ${pct(cfg.labor.driver.maintRange / 2)} fewer breakdowns; a rookie that many more.`,
        `<b>Defects</b> left unfixed, ${pct(mnt.breakdownPerDefect)} more for each (below).`,
        ...(cfg.roads.terrain.enabled ? [`<b>Grades.</b> Mountain miles are harder on the truck (${link("roads-tolls-weather")}).`] : []),
        ...(cfg.labor.managers.enabled ? [`<b>A maintenance manager,</b> or the lack of one in a fleet past ${num(cfg.labor.managers.maint.requiredAbove)} trucks (${link("managers")}).`] : []),
      ]),
      h3("What one costs"),
      p(`A breakdown stops the truck for ${num(bd.delayHours[0])} to ${num(bd.delayHours[1])} hours. On an owned truck the repair is ${fd(bd.repairFd[0])} to ${fd(bd.repairFd[1])}, and someone has to come out to do it:`),
      list([
        cfg.businesses.enabled
          ? `If a repair shop or truck stop, yours or another company's, lies within ${mi(rs.rangeMi)} on the truck's way, the cheapest one comes out: a call-out of ${fd(rs.callOutFd)} plus ${perMile(rs.callOutPerMi)} for the drive, and the repair at its prices; its drive out adds to the wait. Your own shop does it at cost, with no call-out.`
          : `The repair is done where the truck stands.`,
        ...(cfg.businesses.enabled ? [`Otherwise the game's road service comes: the repair at ×${num(rs.npcMarkup, 1)} and ${num(rs.npcHours)} hours more before the truck moves.`] : []),
      ]),
      p(`If the truck was loaded, the load waits with it. Its deadline doesn't (${link("delivery-windows")}).`),
      example({
        title: `A ${tierName.workhorse} with ${mi(odo)} on the odometer, over the next ${mi(runMi)}`,
        lines: conds.map((c) => ({
          say: `At ${pct(c)} condition: breakdowns expected, at a middling ${fd(midRepair)} repair each`,
          fig: `${num(per1000("workhorse", c, odo) * (runMi / 1000), 2)} · ${fd(per1000("workhorse", c, odo) * (runMi / 1000) * midRepair)}`,
        })),
        note: `An average driver, no defects, flat roads, before road service. The bills are the small part: each breakdown is also up to a day of a truck not earning, and maybe a late load.`,
      }),
      bars(
        conds.map((c) => ({ label: `${pct(c)} condition`, value: per1000("workhorse", c, odo), tone: c < 0.35 ? ("bad" as const) : c < 0.6 ? ("warn" as const) : undefined, text: `${num(per1000("workhorse", c, odo) * 100, 1)} per 100,000 mi` })),
        { caption: `Expected breakdowns, the same truck at three conditions.` },
      ),

      h2("Defects"),
      p(`Small faults (a light out, a worn brake, a leaking line) build up as <i>defects</i>, slowly on a well-kept truck and faster on a worn one. Each one adds to the odds of a breakdown and of a crash, and an inspector who finds them can order the truck off the road until they're repaired (${link("inspections")}).`),
      p(`Fixing them is cheap: ${fd(mnt.fixFdPerDefect)} a defect before sales tax, at any hub, with the truck standing. Your maintenance setting decides how fast they come: on <b>Deferred</b> they build up about ×${num(mnt.defectPer1000Mi.deferred / mnt.defectPer1000Mi.full, 0)} as fast as on <b>Full</b>, and the record notices (${link("how-you-run")}).`),

      h2("Rebuilds"),
      p(`A ${term("rebuild")} takes an owned truck back to ${pct(1)} condition. It can be done once the truck is down to ${pct(wr.rebuildMaxCondition)} or less, at a hub, with the truck idle, and the truck spends ${num(wr.rebuildDays)} days in the shop.`),
      p(`The price rises with the odometer: the make's base price, plus as much again for every ${mi(wr.rebuildAgeMi)} the truck has run.`),
      table(
        ["Make", "At 0 mi", `At ${mi(wr.rebuildAgeMi)}`, `At ${mi(tr.lifeMi * 0.8)}`],
        tiers.map((t) => [tierName[t], fd(rebuild(t, 0)), fd(rebuild(t, wr.rebuildAgeMi)), fd(rebuild(t, tr.lifeMi * 0.8))]),
        "What a rebuild costs before sales tax, by the miles on the odometer.",
      ),
      ...(assetsOn
        ? [
            h3("A tractor's life"),
            p(`A tractor gets ${num(tr.maxRebuilds)} rebuilds, and none once its odometer passes ${mi(tr.lifeMi)}. After its last one it runs until it's worn out, and when its condition falls to ${pct(tr.scrapAtCondition)} it goes for scrap at the next hub it reaches, for ${pct(tr.scrapShare)} of a new one's price. A notice says it reached the end of its life.`),
            p(`So a tractor's life is about ${num(tr.maxRebuilds + 1)} runs of ${mi(wr.lifeMiles)}, with a rebuild between them. You can sell it or scrap it earlier, and often should (${link("a-trucks-life")}).`),
          ]
        : []),

      h2("Levels"),
      p(`A truck earns a ${term("truck-level", "level")} for every ${mi(wr.milesPerLevel)} on its odometer. Every ${num(5)} levels it burns ${pct(wr.fuelBonusPerFiveLevels)} less fuel${assetsOn ? "" : `, up to ${pct(wr.maxFuelBonus)} at level ${num(levelForMaxBonus)}`}. The drivers know a high-mileage truck, and it knows the roads.`),
      ...(assetsOn
        ? [
            p(`How far a tractor gets depends on whose it is. An owned tractor's runs of wear, with its rebuilds between them, come to about ${mi(ownedMaxMi)} before it goes for scrap: level ${num(levelAt(ownedMaxMi))}, ${pct(levelBonusAt(ownedMaxMi))} less fuel by the end.${lot.enabled && lot.odometer < tr.lifeMi ? ` A rig off the used lot comes with ${mi(lot.odometer)} and ${lot.rebuilds === 1 ? "one rebuild" : `${num(lot.rebuilds)} rebuilds`} spent, and gets to about ${mi(lotMaxMi)}: level ${num(levelAt(lotMaxMi))}.` : ""}`),
            p(`A leased tractor is kept up by its lessor and never goes for scrap, so its levels keep coming: at ${mi(topLevelMi)} it reaches level ${num(levelAt(topLevelMi))}, the last, and ${pct(levelBonusAt(topLevelMi))} less fuel.`),
          ]
        : []),
      p(`It's a small bonus against a growing breakdown risk. Levels reward a truck you've kept up, not one you've run into the ground.`),

      h2("How wear reaches the money"),
      p(`A load's ${link("break-even")} counts the truck's fuel and upkeep at its condition today, and its expected repairs per mile. A worn truck's break-even is higher, so the same load is worth less to it, and it loses bids to fresher trucks. Nothing forbids running a worn truck; the numbers just stop working.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "a truck's card › the line with its condition and odometer" }, [
        p(`Open the fold under a truck's card: <b>Condition</b> as a bar and a figure, the <b>Odometer</b>, and lines for the tractor (rebuilds left, life left) and the trailer.`),
      ]),
      inLanes({ screen: "Truck tab", control: "a truck's card › Rebuild, Fix defects" }, [
        p(`<b>Rebuild</b> shows on an owned, idle truck at ${pct(wr.rebuildMaxCondition)} or less with a rebuild left; it asks before it spends. <b>Fix</b> shows on a truck at a hub with defects, with the price.`),
      ]),
      inLanes({ screen: "More › Company", control: "Safety and authority › Policy" }, [
        p(`Where maintenance is set to Full or Deferred.`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Rebuild before the worst of the wear, not at the first chance.</b> Breakdowns climb fastest in the second half of a truck's wear, and the rebuild gets dearer with the odometer. But a truck has only ${num(tr.maxRebuilds)} rebuilds${assetsOn ? "" : " worth planning"}: one spent while the truck is still in good shape buys few extra miles.`,
        `<b>Fix defects when the truck is at a hub.</b> A few hundred FD now against an out-of-service order on the road.`,
        `<b>Put your best drivers on your oldest trucks.</b> A skilled driver saves fuel and breakdowns where there are most to save.`,
        `<b>Know when to let go.</b> After the last rebuild, compare what the truck still sells for against what it will cost to run out (${link("the-used-market")}).`,
        `<b>Leasing moves the risk, not the delay.</b> A lessor pays for repairs, but a broken-down leased truck is still a late load.`,
      ]),
      h2("Common mistakes"),
      list([
        `Waiting until a truck is at ${pct(0)} to rebuild. By then it's been breaking down for months.`,
        `Ignoring defects because nothing has happened yet.`,
        `Comparing two trucks' break-evens without looking at their condition.`,
      ]),
      julia(`Trucks are like people. Look after them in their thirties and they'll still be working in their sixties.`),
      h2("Where LANES keeps it simpler"),
      list([
        `Condition is one figure for the whole tractor. Real trucks wear part by part: tires, brakes, engine, transmission.`,
        `A rebuild restores the whole truck. A real overhaul is the engine, and the rest goes on aging.`,
        `There are no warranties and no scheduled services; the upkeep a mile stands in for both.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("hot-loads-and-teams")}. In the real world: ${link("what-a-truck-costs")}.`,
        `After this: ${link("trailers-and-the-yard")}.`,
        `Related: ${link("a-trucks-life")}, ${link("the-used-market")}, ${link("inspections")}, ${link("managers")}.`,
      ]),
    ],
  });
};
