import type { EconomyConfig } from "@lanes/config";
import { article, example, fd, fromZero, gal, h2, h3, hours, inLanes, julia, link, list, mi, mph, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * O7, reefer and flatbed (outline: E equipment, trips; C equipmentOps). Written to the engine: the reefer unit's fuel
 * on the road (economics.ts tripCost: loaded miles ÷ reeferUnitMph × reeferUnitGalPerHour), overnight and at a dock wait
 * (sites.ts nightly rest; trips.ts dock waits; equipment.ts reeferUnit), spoiling (trips.ts deliver: past "Deliver by" by
 * the commodity's hours, refused, spoilClaimShare of the cargo value), the flatbed's securing and untarping (trips.ts
 * load and unload), its weather damage (equipment.ts flatbedDamage: odds × the northern winter × the driver; a share of
 * the cargo value), loaded and empty fuel and the drivers' pay by trailer (economics.ts tripCost, wagesFor), the rate
 * premium by trailer (freight.ts, rates.equipmentPremium) and the share of freight by trailer (freight.equipmentShare).
 */
export default (cfg: EconomyConfig) => {
  const ops = cfg.equipmentOps;
  const eqs = ["van", "reefer", "flatbed"] as const;
  const eqName = { van: "Dry van", reefer: "Reefer", flatbed: "Flatbed" } as const;
  const w = cfg.roads.winter;

  // Worked example 1 (scenario): a 1,000-mile loaded reefer run with one night on the way.
  const runMi = 1000;
  const unitRoadGal = (runMi / ops.reeferUnitMph) * ops.reeferUnitGalPerHour;
  const unitNightGal = ops.nightHours * ops.reeferUnitGalPerHour;
  const fuel = cfg.fuel.baseFd;
  // Worked example 2 (scenario): a flatbed load with 60,000 FD of cargo, an average driver, summer and a northern winter.
  const cargo = 60_000;
  const avgSkill = 0.5;
  const lat = 45;
  const north = Math.min(1, Math.max(0, (lat - w.fromLat) / (w.toLat - w.fromLat)));
  const oddsSummer = ops.flatbedDamageOdds * (1.5 - avgSkill);
  const oddsWinter = oddsSummer * (1 + ops.flatbedDamageWinterGain * north);
  const claim = ops.flatbedDamageShare * cargo;

  return article({
    id: "reefer-and-flatbed",
    section: "trucks",
    title: "Reefer and flatbed",
    summary: "What it costs to run a reefer's cooling unit and a flatbed's open deck, what can go wrong, and why both pay more than a dry van.",
    level: "game",
    body: [
      p(`Most freight rides in a ${term("dry-van")}. It's a closed box, with nothing to plug in and nothing to tie down. The other two trailers in LANES earn more because they're more work. A ${term("reefer")} has to keep its load cold the whole way. A ${term("flatbed")} carries what won't fit in a box, out in the weather.`),
      fromZero(
        [
          p(`A reefer (short for refrigerated trailer) has its own diesel cooling unit on the front. It runs whenever there's cold freight inside: on the road, overnight while the driver sleeps, and at the dock while the truck waits. Food, flowers and medicine travel this way. If a load warms up, the receiver can refuse it at the door.`),
          p(`A flatbed is an open deck for machinery, steel, lumber and building materials. The driver chains or straps the load down, and often covers it with heavy tarps. That takes time and hard work at both ends, so flatbed drivers usually earn more.`),
        ],
        "Specialized trailers, from zero",
      ),

      h2("Side by side"),
      table(
        ["", "Share of freight", "Rates", "Driver pay per mile"],
        eqs.map((e) => [eqName[e], pct(cfg.freight.equipmentShare[e]), e === "van" ? "the base" : `about +${pct(cfg.rates.equipmentPremium[e] - 1)}`, ops.enabled ? (e === "van" ? "the driver's rate" : `+${pct(ops.driverPayMult[e] - 1)}`) : "the driver's rate"]),
        "Rates: what shippers offer on the same lane, before the market moves them. Driver pay: what's added to the driver's own rate.",
      ),
      p(`Every truck burns more fuel loaded than empty${ops.enabled ? ` (×${num(ops.loadedFuelMult, 2)} loaded, ×${num(ops.emptyFuelMult, 2)} empty)` : ""}, no matter what it pulls. The differences below come on top of that.`),

      ...(ops.enabled
        ? [
            h2("The reefer"),
            h3("The unit burns fuel"),
            p(`A loaded reefer's cooling unit burns ${gal(ops.reeferUnitGalPerHour, 1)} an hour. On the road, the game counts that by the mile, as if the truck were moving at ${mph(ops.reeferUnitMph)}. Overnight, it's ${hours(ops.nightHours)} of running. At a dock, it's every hour the truck waits. When the reefer is empty, the unit is off.`),
            example({
              title: `A ${mi(runMi)} loaded reefer run, with one night on the way`,
              lines: [
                { say: `Fuel for the unit on the road`, fig: gal(unitRoadGal, 1) },
                { say: `Fuel for the unit overnight`, fig: gal(unitNightGal, 1), op: "+" },
                { say: `At ${fd(fuel, 2)} per gallon (the base price)`, fig: fd((unitRoadGal + unitNightGal) * fuel), op: "×" },
              ],
              note: `A long wait at a closed dock adds the overnight figure again for every ${hours(ops.nightHours)}. The load's ${link("break-even")} counts the unit's fuel on the road. Nights and waits come out of what the trip earns.`,
            }),
            h3("Cold freight spoils"),
            p(`All reefer freight in LANES is perishable. If a load gets to its receiver too long after its deadline, the receiver refuses it as spoiled. You don't get paid at all, and you owe a cargo claim of ${pct(cfg.commodities.spoilClaimShare)} of its cargo value. Fresh produce and dairy give you the least time. Frozen food and medicine give you a little more. A notice tells you how late the load was.`),
            p(`Reefer freight is also the most likely to be posted as a ${term("hot-load")} (${link("hot-loads-and-teams")}). The cargo is often valuable too, which matters if a thief is watching (${link("cargo-theft-today")}).`),

            h2("The flatbed"),
            h3("Chains, straps and tarps"),
            p(`Tying down a flatbed load adds ${num(ops.flatbedSecureMinutes[0])} to ${num(ops.flatbedSecureMinutes[1])} minutes at the shipper, and taking the tarps off adds ${num(ops.flatbedUntarpMinutes[0])} to ${num(ops.flatbedUntarpMinutes[1])} minutes at the receiver. A hot flatbed load's deadline already allows for that time. On any other load, it comes out of the slack in the window, just like the loading does. So it costs you hours, and if the window is tight, it can cost you your on-time mark.`),
            h3("Weather damage"),
            p(`On each delivery, there's a chance that the weather got under the tarps. If it did, the receiver files a damage claim for ${pct(ops.flatbedDamageShare)} of the cargo's value. The odds are ${pct(ops.flatbedDamageOdds)} per load for an average driver, lower for a skilled one and higher for a rookie. In winter, on a lane through the far north, they can be up to ${num(1 + ops.flatbedDamageWinterGain, 0)} times as high.`),
            example({
              title: `A flatbed load with ${fd(cargo)} of cargo and an average driver`,
              lines: [
                { say: `The claim, if the weather gets in`, fig: fd(claim) },
                { say: `The odds in summer`, fig: pct(oddsSummer, 1) },
                { say: `The odds in winter on a lane at ${num(lat)}° north`, fig: pct(oddsWinter, 1) },
              ],
              result: { say: `What the risk costs you per load on average, summer and winter`, fig: `${fd(oddsSummer * claim)} · ${fd(oddsWinter * claim)}`, op: "=" },
              note: `You won't see that average on any one load. Most loads arrive dry, and now and then one costs you the full claim.`,
            }),
          ]
        : [p(`In this ruleset, the extra running costs for trailers are switched off. A reefer and a flatbed cost the same to run as a dry van, and only their rates and freight are different.`)]),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's row and sheet" }, [
        p(`A load shows the trailer it needs and its <b>Cargo value</b>. A truck can only book loads that match the trailer it's pulling. On a reefer load, the break-even includes the cooling unit's fuel.`),
      ]),
      inLanes({ screen: "Truck tab", control: "a truck's card › Rent, Hook the …" }, [
        p(`To change what a truck can carry, change its trailer (${link("trailers-and-the-yard")}).`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Compare loads by profit, not by rate.</b> The reefer's higher rate has to pay for its fuel. The break-even shows you what's left.`,
        `<b>Give cold freight to your fastest, most reliable trucks.</b> One breakdown on a produce load can cost you the whole load.`,
        `<b>Put skilled drivers on flatbeds,</b> especially up north in winter.`,
        `<b>Watch what your market posts.</b> There are fewer reefer and flatbed loads than van loads. If a market doesn't have freight for a specialized trailer, the truck sits (${link("when-a-truck-sits")}).`,
      ]),
      h2("Common mistakes"),
      list([
        `Forgetting that a reefer burns fuel even when it isn't moving.`,
        `Booking a perishable load with no slack in its window.`,
        `Calling a flatbed claim bad luck when the driver is a rookie and it's January.`,
      ]),
      julia(`A reefer is a fridge that drives itself to the grocery store. Mostly. Keep an eye on it.`),
      h2("Where LANES keeps it simpler"),
      list([
        `The reefer's unit never breaks down. A load only spoils if it arrives late.`,
        `There are no temperatures to set, no oversize permits and no weights. A flatbed can carry any flatbed load.`,
        `Weather gets one chance per load to damage flatbed freight. The game doesn't follow the weather for each day of the trip.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("trailers-and-the-yard")}.`,
        `After this: ${link("when-a-truck-sits")}.`,
        `Related: ${link("trucks-and-trailers")}, ${link("places-and-commodities")}, ${link("seasons")}, ${link("fuel")}.`,
      ]),
    ],
  });
};
