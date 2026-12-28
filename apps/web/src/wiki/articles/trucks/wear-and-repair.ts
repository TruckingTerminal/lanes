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
    summary: "How a truck wears out, what wear costs you in fuel, upkeep and breakdowns, and when to rebuild, sell or scrap a truck.",
    level: "game",
    body: [
      p(`Every mile a truck drives takes a little out of it. In LANES, that's tracked as a single figure, the truck's ${term("condition")}. It quietly affects almost every cost the truck has: the fuel it burns, the upkeep it needs, and how often it breaks down on the road.`),
      fromZero(
        [
          p(`A big diesel truck is built to run a long time, often a million miles or more, but not without work. Engines, transmissions and brakes wear out. Fleets plan for it. When the engine is worn, they rebuild it (an "in-frame overhaul"), or they sell the truck to someone who can run it more cheaply and buy a new one.`),
          p(`A worn truck burns more fuel, costs more to keep up, and breaks down more often. Breaking down on the road is the expensive kind of trouble. You're paying for a tow or a road-service call, plus the repair, and the load is stuck on a truck that isn't moving.`),
        ],
        "Wear, from zero",
      ),

      h2("Condition"),
      p(`When you own a truck, its condition starts at ${pct(1)} and drops with the miles it drives after it's built or last rebuilt. It reaches ${pct(0)} after ${mi(wr.lifeMiles)}.`),
      p(`When you lease a truck, keeping it up is the lessor's job. Its condition stays at ${pct(wr.npcLeaseCondition)} for as long as you run it, and the lessor pays the repair bill for a breakdown. But you still lose the time.`),
      table(
        ["Miles since rebuild", "Condition", "Fuel", "Upkeep per mile"],
        [0, 1, 2, 3].map((q) => {
          const f = q / 4;
          const miles = f * wr.lifeMiles;
          const c = cond(miles);
          return [mi(miles), pct(c), `−${pct(wr.mpgLossWorn * (1 - c), 0)} mpg`, `×${num(1 + wr.maintRiseWorn * (1 - c), 2)}`];
        }),
        "What wear does by itself, before you count the driver and the make.",
      ),
      p(`The make matters too. Compared with a ${tierName.workhorse}, a ${tierName.flagship} gets more miles to the gallon, costs less per mile to keep up and breaks down less (${link("trucks-and-trailers")}).`),

      h2("Breakdowns"),
      p(`A ${term("breakdown")} can happen on any mile. The odds are small on a new truck, and these things raise or lower them:`),
      list([
        `<b>Wear, squared.</b> The odds climb faster and faster as a truck wears out. At half condition, a truck breaks down about ${num(1 + bd.wornMultiplier * 0.5 * 0.5, 0)} times as often as a fresh one. A worn-out truck breaks down about ${num(1 + bd.wornMultiplier, 0)} times as often.`,
        `<b>Age, if you own the truck.</b> The miles on the odometer add to the odds, and a rebuild doesn't reset the odometer. So an old truck breaks down more than a young one in the same condition.`,
        `<b>The make.</b> ${tiers.map((t) => `${tierName[t]} ×${num(cfg.tractors[t].breakdownMult, 1)}`).join(", ")}.`,
        `<b>The driver.</b> A skilled driver is easier on a truck and has up to ${pct(cfg.labor.driver.maintRange / 2)} fewer breakdowns. A rookie can have that many more.`,
        `<b>Defects</b> you haven't fixed. Each one adds ${pct(mnt.breakdownPerDefect)} (see below).`,
        ...(cfg.roads.terrain.enabled ? [`<b>Grades.</b> Mountain miles are harder on the truck (${link("roads-tolls-weather")}).`] : []),
        ...(cfg.labor.managers.enabled ? [`<b>A maintenance manager,</b> or not having one when your fleet is past ${num(cfg.labor.managers.maint.requiredAbove)} trucks (${link("managers")}).`] : []),
      ]),
      h3("What one costs"),
      p(`A breakdown stops the truck for ${num(bd.delayHours[0])} to ${num(bd.delayHours[1])} hours. If you own the truck, the repair costs ${fd(bd.repairFd[0])} to ${fd(bd.repairFd[1])}, and someone has to come out to do it:`),
      list([
        cfg.businesses.enabled
          ? `If there's a repair shop or truck stop within ${mi(rs.rangeMi)} along the truck's route, the cheapest one comes out, whether it's yours or another company's. You pay a call-out of ${fd(rs.callOutFd)}, plus ${perMile(rs.callOutPerMi)} for the drive, plus the repair at that shop's prices. The drive out adds to the wait. Your own shop does the work at cost and doesn't charge a call-out.`
          : `The repair is done right where the truck is.`,
        ...(cfg.businesses.enabled ? [`If there isn't one, the game's road service comes. The repair costs ${num(rs.npcMarkup, 1)} times the usual price, and it takes ${num(rs.npcHours)} more hours before the truck moves.`] : []),
      ]),
      p(`If the truck was loaded, the load waits with it. The deadline doesn't wait (${link("delivery-windows")}).`),
      example({
        title: `A ${tierName.workhorse} with ${mi(odo)} on the odometer, over the next ${mi(runMi)}`,
        lines: conds.map((c) => ({
          say: `At ${pct(c)} condition: how many breakdowns to expect, with an average ${fd(midRepair)} repair each`,
          fig: `${num(per1000("workhorse", c, odo) * (runMi / 1000), 2)} · ${fd(per1000("workhorse", c, odo) * (runMi / 1000) * midRepair)}`,
        })),
        note: `This assumes an average driver, no defects and flat roads, before any road service. The bills are the small part. Each breakdown also means up to a day when the truck isn't earning, and maybe a late load.`,
      }),
      bars(
        conds.map((c) => ({ label: `${pct(c)} condition`, value: per1000("workhorse", c, odo), tone: c < 0.35 ? ("bad" as const) : c < 0.6 ? ("warn" as const) : undefined, text: `${num(per1000("workhorse", c, odo) * 100, 1)} per 100,000 mi` })),
        { caption: `How many breakdowns to expect from the same truck at three conditions.` },
      ),

      h2("Defects"),
      p(`Small problems (a light that's out, a worn brake, a leaking line) build up as <i>defects</i>. They build up slowly on a well-kept truck and faster on a worn one. Each one adds to the odds of a breakdown and a crash. An inspector who finds them can order the truck off the road until they're repaired (${link("inspections")}).`),
      p(`Fixing them is cheap. It costs ${fd(mnt.fixFdPerDefect)} per defect before sales tax, at any hub, while the truck isn't moving. Your maintenance setting decides how fast defects show up. On <b>Deferred</b>, they build up about ${num(mnt.defectPer1000Mi.deferred / mnt.defectPer1000Mi.full, 0)} times as fast as on <b>Full</b>, and it shows on your safety record (${link("how-you-run")}).`),

      h2("Rebuilds"),
      p(`A ${term("rebuild")} takes a truck you own back to ${pct(1)} condition. You can do it once the truck is down to ${pct(wr.rebuildMaxCondition)} or less and sitting idle at a hub. The truck then spends ${num(wr.rebuildDays)} days in the shop.`),
      p(`The price goes up with the odometer. You pay the make's base price, plus that same amount again for every ${mi(wr.rebuildAgeMi)} the truck has run.`),
      table(
        ["Make", "At 0 mi", `At ${mi(wr.rebuildAgeMi)}`, `At ${mi(tr.lifeMi * 0.8)}`],
        tiers.map((t) => [tierName[t], fd(rebuild(t, 0)), fd(rebuild(t, wr.rebuildAgeMi)), fd(rebuild(t, tr.lifeMi * 0.8))]),
        "What a rebuild costs before sales tax, by how many miles are on the odometer.",
      ),
      ...(assetsOn
        ? [
            h3("A tractor's life"),
            p(`You can rebuild a tractor ${num(tr.maxRebuilds)} times, but not after its odometer passes ${mi(tr.lifeMi)}. After the last rebuild, it runs until it's worn out. When its condition drops to ${pct(tr.scrapAtCondition)}, it goes for scrap at the next hub it reaches, for ${pct(tr.scrapShare)} of the price of a new one. A notice tells you it's reached the end of its life.`),
            p(`So a tractor's life is about ${num(tr.maxRebuilds + 1)} runs of ${mi(wr.lifeMiles)}, with a rebuild between each one. You can sell it or scrap it sooner, and often you should (${link("a-trucks-life")}).`),
          ]
        : []),

      h2("Levels"),
      p(`A truck earns a ${term("truck-level", "level")} for every ${mi(wr.milesPerLevel)} on its odometer. Every ${num(5)} levels, it burns ${pct(wr.fuelBonusPerFiveLevels)} less fuel${assetsOn ? "" : `, up to ${pct(wr.maxFuelBonus)} at level ${num(levelForMaxBonus)}`}. After that many miles, the drivers know the truck, and the truck knows the roads.`),
      ...(assetsOn
        ? [
            p(`How far a tractor gets depends on who owns it. If you own it, it can run about ${mi(ownedMaxMi)} before it goes for scrap, counting every rebuild. That gets it to level ${num(levelAt(ownedMaxMi))}, and by the end it burns ${pct(levelBonusAt(ownedMaxMi))} less fuel.${lot.enabled && lot.odometer < tr.lifeMi ? ` A rig from the used lot comes with ${mi(lot.odometer)} on it and ${lot.rebuilds === 1 ? "one rebuild" : `${num(lot.rebuilds)} rebuilds`} already used. It gets to about ${mi(lotMaxMi)}, which is level ${num(levelAt(lotMaxMi))}.` : ""}`),
            p(`A leased tractor is kept up by its lessor and never goes for scrap, so it keeps earning levels. At ${mi(topLevelMi)} it reaches level ${num(levelAt(topLevelMi))}, which is the last one, and burns ${pct(levelBonusAt(topLevelMi))} less fuel.`),
          ]
        : []),
      p(`It's a small bonus next to the growing risk of a breakdown. Levels reward a truck you've taken care of, not one you've run into the ground.`),

      h2("How wear reaches the money"),
      p(`A load's ${link("break-even")} counts the truck's fuel and upkeep at its condition today, and the repairs you should expect per mile. A worn truck has a higher break-even, so the same load is worth less to it, and it loses bids to fresher trucks. Nothing stops you from running a worn truck. The numbers just stop working.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "a truck's card › the line with its condition and odometer" }, [
        p(`Press that line to open the section. You'll see the truck's <b>Condition</b> as a bar and a figure, its <b>Odometer</b>, and lines for the tractor (rebuilds left, life left) and the trailer.`),
      ]),
      inLanes({ screen: "Truck tab", control: "a truck's card › Rebuild, Fix defects" }, [
        p(`<b>Rebuild</b> shows up on a truck you own when it's idle, at ${pct(wr.rebuildMaxCondition)} or less, and has a rebuild left. It asks before it spends your money. <b>Fix</b> shows up on a truck that's at a hub and has defects, with the price.`),
      ]),
      inLanes({ screen: "More › Company", control: "Safety and authority › Policy" }, [
        p(`This is where you set maintenance to Full or Deferred.`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Rebuild before the worst of the wear, but not the first chance you get.</b> Breakdowns climb fastest in the second half of a truck's wear, and a rebuild gets more expensive as the odometer climbs. But a truck only gets ${num(tr.maxRebuilds)} rebuilds${assetsOn ? "" : " worth planning"}. If you use one while the truck is still in good shape, it doesn't buy you many extra miles.`,
        `<b>Fix defects when the truck is at a hub.</b> A few hundred FD now beats having the truck ordered off the road later.`,
        `<b>Put your best drivers on your oldest trucks.</b> That's where a skilled driver saves you the most in fuel and breakdowns.`,
        `<b>Know when to let go.</b> After the last rebuild, compare what the truck would still sell for with what it'll cost you to run it until it's worn out (${link("the-used-market")}).`,
        `<b>Leasing takes the repair bills off you, not the delays.</b> The lessor pays for repairs, but when a leased truck breaks down, the load is still late.`,
      ]),
      h2("Common mistakes"),
      list([
        `Waiting until a truck is at ${pct(0)} to rebuild it. By then it's been breaking down for months.`,
        `Ignoring defects because nothing has happened yet.`,
        `Comparing the break-evens of two trucks without looking at their condition.`,
      ]),
      julia(`Trucks are like people. Take care of them in their thirties and they'll still be working in their sixties.`),
      h2("Where LANES keeps it simpler"),
      list([
        `Condition is one figure for the whole tractor. Real trucks wear part by part: tires, brakes, engine, transmission.`,
        `A rebuild restores the whole truck. A real overhaul fixes the engine, and everything else keeps on aging.`,
        `There are no warranties and no scheduled services. The upkeep you pay per mile covers both.`,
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
