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
    summary: "What the reefer's cooling unit and the flatbed's open deck cost to run, what can go wrong, and why both pay more than a dry van.",
    level: "game",
    body: [
      p(`Most freight rides in a ${term("dry-van")}: a closed box, nothing to plug in, nothing to tie down. The other two trailers in LANES earn more because they ask more. A ${term("reefer")} has to keep its load cold the whole way, and a ${term("flatbed")} carries what won't fit in a box, out in the weather.`),
      fromZero(
        [
          p(`A reefer (refrigerated trailer) has its own diesel cooling unit on the front. It runs whenever there's cold freight inside: on the road, overnight while the driver sleeps, and at the dock while the truck waits. Food, flowers and medicine travel this way, and a load that warms up can be refused at the door.`),
          p(`A flatbed is an open deck for machinery, steel, lumber and building materials. The driver chains or straps the load down and often covers it with heavy tarps, which takes time and hard work at both ends. Flatbed drivers usually earn more for it.`),
        ],
        "Specialised trailers, from zero",
      ),

      h2("Side by side"),
      table(
        ["", "Share of freight", "Rates", "Driver pay a mile"],
        eqs.map((e) => [eqName[e], pct(cfg.freight.equipmentShare[e]), e === "van" ? "the base" : `about +${pct(cfg.rates.equipmentPremium[e] - 1)}`, ops.enabled ? (e === "van" ? "the driver's rate" : `+${pct(ops.driverPayMult[e] - 1)}`) : "the driver's rate"]),
        "Rates: what shippers offer on the same lane, before the market moves them. Pay: on top of the driver's own rate.",
      ),
      p(`Every truck burns more fuel loaded than empty${ops.enabled ? ` (×${num(ops.loadedFuelMult, 2)} loaded, ×${num(ops.emptyFuelMult, 2)} empty)` : ""}, whatever it pulls. The differences below are on top of that.`),

      ...(ops.enabled
        ? [
            h2("The reefer"),
            h3("The unit burns fuel"),
            p(`A loaded reefer's unit burns ${gal(ops.reeferUnitGalPerHour, 1)} an hour. On the road that's counted with the miles, as if the truck covered ${mph(ops.reeferUnitMph)}; overnight it's ${hours(ops.nightHours)} of running; at a dock it's every hour the truck waits. An empty reefer's unit is off.`),
            example({
              title: `A ${mi(runMi)} loaded reefer run, one night on the way`,
              lines: [
                { say: `The unit on the road`, fig: gal(unitRoadGal, 1) },
                { say: `The unit overnight`, fig: gal(unitNightGal, 1), op: "+" },
                { say: `At ${fd(fuel, 2)} a gallon (the base price)`, fig: fd((unitRoadGal + unitNightGal) * fuel), op: "×" },
              ],
              note: `A long wait at a closed dock adds the same again for every ${hours(ops.nightHours)}. The load's ${link("break-even")} counts the unit's fuel on the road; nights and waits come out of what the trip earns.`,
            }),
            h3("Cold freight spoils"),
            p(`All reefer freight in LANES is perishable. A load that reaches its receiver too long after its deadline is refused as spoiled: no pay at all, and a cargo claim of ${pct(cfg.commodities.spoilClaimShare)} of its cargo value. Fresh produce and dairy give the least grace; frozen food and medicine a little more. A notice tells you how late it was.`),
            p(`Reefer freight is also the most likely to be posted as a ${term("hot-load")} (${link("hot-loads-and-teams")}), and the cargo is often valuable, which matters if a thief is watching (${link("cargo-theft-today")}).`),

            h2("The flatbed"),
            h3("Chains, straps and tarps"),
            p(`Securing a flatbed load adds ${num(ops.flatbedSecureMinutes[0])} to ${num(ops.flatbedSecureMinutes[1])} minutes at the shipper, and untarping ${num(ops.flatbedUntarpMinutes[0])} to ${num(ops.flatbedUntarpMinutes[1])} minutes at the receiver. A hot flatbed load's deadline counts that time in; on any other load it comes out of the window's slack, like the loading itself, so it costs you hours, and on a tight window it can cost the on-time mark.`),
            h3("Weather damage"),
            p(`On each delivery there's a chance the weather got under the tarps, and the receiver files a damage claim for ${pct(ops.flatbedDamageShare)} of the cargo's value. The odds are ${pct(ops.flatbedDamageOdds)} a load for an average driver, less with a skilled one and more with a rookie, and up to ×${num(1 + ops.flatbedDamageWinterGain, 0)} on a lane through the far north in winter.`),
            example({
              title: `A flatbed load with ${fd(cargo)} of cargo, an average driver`,
              lines: [
                { say: `The claim, if the weather gets in`, fig: fd(claim) },
                { say: `The odds in summer`, fig: pct(oddsSummer, 1) },
                { say: `The odds in winter on a lane at ${num(lat)}° north`, fig: pct(oddsWinter, 1) },
              ],
              result: { say: `What the risk costs a load on average, summer and winter`, fig: `${fd(oddsSummer * claim)} · ${fd(oddsWinter * claim)}`, op: "=" },
              note: `An average is not what happens: most loads arrive dry, and now and then one costs the full claim.`,
            }),
          ]
        : [p(`With the trailers' running costs switched off in this ruleset, a reefer and a flatbed cost the same to run as a dry van, and only their rates and freight differ.`)]),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's row and sheet" }, [
        p(`A load shows the trailer it needs and its <b>Cargo value</b>. A truck can only book loads for the trailer it pulls. The break-even on a reefer load includes the unit's fuel.`),
      ]),
      inLanes({ screen: "Truck tab", control: "a truck's card › Rent, Hook the …" }, [
        p(`To change what a truck carries, change its trailer (${link("trailers-and-the-yard")}).`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Compare loads by profit, not by rate.</b> The reefer's premium pays for its fuel; the break-even shows what's left.`,
        `<b>Give cold freight your fastest, most reliable trucks.</b> A breakdown on a produce load can cost the whole load.`,
        `<b>Put skilled drivers on flatbeds,</b> above all in a northern winter.`,
        `<b>Watch what your market posts.</b> Fewer loads are reefer and flatbed than van; a specialised trailer in a market without its freight sits (${link("when-a-truck-sits")}).`,
      ]),
      h2("Common mistakes"),
      list([
        `Forgetting that a reefer burns fuel standing still.`,
        `Booking a perishable load with no slack in its window.`,
        `Reading a flatbed claim as bad luck when the driver is a rookie in January.`,
      ]),
      julia(`A reefer is a fridge that drives itself to the grocery store. Mostly. Keep an eye on it.`),
      h2("Where LANES keeps it simpler"),
      list([
        `The reefer's unit never fails on its own; a load spoils only by arriving late.`,
        `No temperatures, no oversize permits, no weight. A flatbed carries anything a flatbed load says.`,
        `The flatbed's weather is one chance a load, not the weather of each day on the way.`,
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
