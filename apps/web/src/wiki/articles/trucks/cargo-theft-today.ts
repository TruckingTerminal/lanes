import type { EconomyConfig } from "@lanes/config";
import { article, bars, enginePay, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * O9, cargo theft today (outline: E risk, sites, trips; C theft, businesses.parking, labor.managers.security). Awareness
 * and defence only: what the game's own thieves do and how a carrier protects a truck, never how a theft is done. Written
 * to the engine: the risk by place (risk.ts theftRiskAt: the worst hotspot near, fading with the squared distance), by
 * what's aboard (commodityAttract) and by where the truck sleeps (theft.parking; sites.ts parkForTheNight: a truck stop, a
 * rest area or a town, or the shoulder), the night's odds for a loaded truck (risk.ts nightTheft), a wait at a closed dock
 * (trips.ts dockWaitTheft), what a theft costs (risk.ts stealCargo: the cargo deductible, no pay, the police report's
 * hours), the insurer's view of where a fleet sleeps (theftInsuranceFactor), the rates on risky lanes and valuable loads
 * (theftRatePerMile, highValueMult) and the security manager (labor.ts securityTheftMult, securityPremiumMult). Crews
 * players hire are the Back Lot's, a future season's, and get one line pointing there.
 *
 * Two worlds: freight.openMap (which hotspot cities the world opens with).
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.theft;
  const sec = cfg.labor.managers.security;
  const secOn = cfg.labor.managers.enabled && cfg.labor.managers.roles;
  const openMap = cfg.freight.openMap;
  // The hubs' names (the data's), with the code where a hotspot names a hub this list doesn't know.
  const NAMES: Record<string, string> = { ONT: "Ontario, CA", LAX: "Los Angeles", DAL: "Dallas", HOU: "Houston", LRD: "Laredo", ATL: "Atlanta", MIA: "Miami", JAX: "Jacksonville", CHI: "Chicago", MEM: "Memphis", EWR: "Newark" };
  const name = (hub: string) => NAMES[hub] ?? hub;
  const spots = [...k.hotspots].sort((a, b) => b.mult - a.mult || a.hub.localeCompare(b.hub));
  const openSpots = spots.filter((s) => openMap.start.includes(s.hub));
  const deductible = cfg.safety.crash.cargoDeductibleFd;

  // Worked example (scenario): a loaded truck with cargo worth twice the base, one night in the middle of the worst hotspot.
  const attract = Math.min(k.attractRange[1], Math.max(k.attractRange[0], 2));
  const worst = spots[0];
  const place = worst ? worst.mult : 1;
  const odds = (where: keyof typeof k.parking, risk: number) => k.oddsPerLoadedNight * risk * k.parking[where] * attract;
  const kinds = [
    { where: "shoulder" as const, label: "On the shoulder" },
    { where: "restArea" as const, label: "At a rest area, or in a town" },
    { where: "truckStop" as const, label: "At a truck stop" },
  ];
  const oneIn = (x: number) => (x > 0 ? `about 1 in ${num(Math.round(1 / x / 10) * 10)}` : "none");

  return article({
    id: "cargo-theft-today",
    section: "trucks",
    title: "Cargo theft today",
    summary: "Where the game's cargo thieves strike, what a theft costs a carrier, and how to keep your loads out of their way.",
    level: "game",
    body: [
      p(`Freight is worth stealing. In LANES, as on real roads, thieves go for loaded trucks that are standing still, mostly at night, mostly around the busiest freight cities. You can't make theft impossible, but you can make your trucks much less likely to be the ones they pick.`),
      fromZero(
        [
          p(`Real cargo theft is mostly opportunity: a loaded trailer left where nobody is watching. Thieves favour goods that are easy to sell (electronics, food and drink, household goods) and places where many trucks stop near big warehouses and ports.`),
          p(`Carriers fight it with where their drivers park, how long a load sits, and who watches the fleet. Insurers watch too: a carrier with thefts on its record pays more for its cover.`),
        ],
        "Cargo theft, from zero",
      ),

      h2("What the thieves go for"),
      p(`Three things set the odds that a loaded truck is hit on a given night:`),
      list([
        `<b>Where it is.</b> Most of the map carries a base risk. Around a few freight cities, the ${term("theft-hotspot", "theft hotspots")}, the risk is higher, highest in the middle and fading to the base at the edge.`,
        `<b>What it carries.</b> Cargo worth more draws more interest, up to ×${num(k.attractRange[1])} for the most valuable goods; cheap freight down to ×${num(k.attractRange[0], 1)}.`,
        `<b>Where it sleeps.</b> The shoulder of the road is the worst place to spend a night with a load aboard, a truck stop the best.`,
      ]),
      p(`Only a loaded truck can lose a load: an empty truck's nights count toward your insurance (below), but there's nothing to take.${cfg.assets.enabled && cfg.assets.trailerTheftPerNight > 0 ? ` A spare trailer standing in your yard can be taken too, at your home hub's risk (${link("trailers-and-the-yard")}).` : ""}`),
      table(
        ["Hotspot", "Risk at its middle", "Reaches out"],
        spots.map((s) => [name(s.hub), `×${num(s.mult, 1)}`, mi(s.radiusMi)]),
        "Where two overlap, the worse one counts; they don't add up.",
      ),
      ...(openMap.enabled && openSpots.length > 0
        ? [p(`The cities this world opens with are among them: ${openSpots.map((s) => name(s.hub)).join(", ")}. Early on, a night near any open hub is a night in a hotspot.`)]
        : []),

      h2("Where a truck sleeps"),
      p(`When its driver's hours run out, a truck stops for the night where it can:`),
      table(
        ["Where", "Risk", "And"],
        [
          [`A truck stop`, `×${num(k.parking.truckStop, 2)}`, `a company's business: lit, watched, a fee for the space`],
          [`A rest area, or a town`, `×${num(k.parking.restArea, 2)}`, `free; the base risk`],
          [`The shoulder`, `×${num(k.parking.shoulder, 2)}`, cfg.businesses.enabled ? `and a ${fd(cfg.businesses.parking.shoulderFineFd)} ticket if a patrol comes by` : `only when nothing else is in reach`],
        ],
        "The risk of the place, times this.",
      ),
      p(`A truck sleeps on the shoulder only when no rest area or truck stop is in reach before its hours end. ${cfg.businesses.parking.stopInTown ? `The switch <b>Stop in a town at night</b>, in your dispatcher's rules, has a truck that couldn't reach a site stop in a town instead${cfg.businesses.parking.stopInTownMidLeg && cfg.businesses.parking.stopInTownMaxMi ? `, turning off the road up to ${mi(cfg.businesses.parking.stopInTownMaxMi)} if it must` : ""}. ${cfg.businesses.parking.townByDefault ? "A new company starts with it on." : "It starts off."}` : ""}`),
      bars(
        kinds.map((x) => ({ label: x.label, value: odds(x.where, place), tone: x.where === "shoulder" ? ("bad" as const) : x.where === "truckStop" ? ("good" as const) : undefined, text: oneIn(odds(x.where, place)) })),
        { caption: `The chance a loaded truck loses its load in one night at the middle of ${worst ? name(worst.hub) : "a hotspot"}'s hotspot, with cargo worth twice the base.` },
      ),
      ...(k.dockWaits
        ? [
            h3("Waiting at a closed dock"),
            p(`A loaded truck that waits ${num(6)} hours or more for a dock to open is a truck standing in the open with its load, and it counts as a night at the hub, at the hub's own risk. Early arrival at a hotspot receiver isn't free (${link("docks-and-detention")}).`),
          ]
        : []),

      h2("What a theft costs you"),
      p(`If a load is stolen:`),
      steps([
        `You pay the cargo deductible, ${fd(deductible)} (or the cargo's value, if that's less).`,
        `You're not paid for the load.`,
        `Your insurer pays the rest of the cargo's value to the shipper, and the claim counts in the market: enough of them and every carrier's cover costs more (${link("insurance")}).`,
        `The truck stands ${num(k.reportHours)} hours for the police report, then goes on empty. Its card reads "stopped for the police report".`,
      ]),
      example({
        title: `One stolen load`,
        lines: [
          { say: `The cargo deductible`, fig: fd(deductible) },
          { say: `The pay you don't get: say a ${mi(600)} dry-van load out of an even market, in a new world`, fig: fd(600 * enginePay(cfg).board({ miles: 600 }).ref), op: "+" },
          { say: `The trip's fuel and wages, already spent`, fig: "the trip's costs", op: "+" },
        ],
        note: `And ${num(k.reportHours)} hours of a truck going nowhere. A theft is rare, but one costs more than many nights at a truck stop.`,
      }),
      h3("What your insurer sees"),
      p(`Your insurer keeps an eye on where your trucks spend their nights, loaded or not. A fleet that sleeps in risky places pays up to ${pct(k.insuranceClamp[1] - 1)} more for its cover; one that sleeps safely pays up to ${pct(1 - k.insuranceClamp[0])} less. It moves slowly, night by night, so a habit counts and a single night doesn't.`),

      h2("How the risk is paid for"),
      p(`Shippers know where theft happens. A lane through a hotspot pays a little more a mile, by how risky it is and what the trailer usually carries, and a valuable load lifts every price on it. That premium is meant to cover the risk on average. It covers it best for the carrier that keeps its trucks safe at night.`),

      h2("Protecting your trucks"),
      steps([
        `<b>Mind the nights on valuable loads.</b> Where a truck stops is set by the road and its hours. What you choose is the load: a valuable one that spends its night in the middle of a hotspot carries the most risk.`,
        `<b>Keep Stop in a town at night on</b> so a truck with no site in reach doesn't end up on the shoulder.`,
        `<b>Don't arrive early at a hotspot receiver.</b> Hours waiting at a closed dock with a full trailer are hours in the open.`,
        `<b>Deliver valuable loads straight through</b> where the hours allow, so fewer nights are spent loaded.`,
        ...(secOn ? [`<b>Hire a security manager</b> as the fleet grows: a good one cuts the theft odds by up to ${pct(sec.theftCut)} and the insurance premium by up to ${pct(sec.premiumCut)} (${link("managers")}).`] : []),
      ]),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's sheet › Cargo value" }, [
        p(`What the goods are worth, and so what a theft would put at stake.`),
      ]),
      inLanes({ screen: "Truck tab", control: "Your dispatcher › More rules › Stop in a town at night" }, [
        p(`The night-stop switch, for every truck.`),
      ]),
      inLanes({ screen: "Money tab", control: "This week's costs › Insurance" }, [p(`What your cover costs this week, the theft factor included (${link("insurance")}).`)]),

      h2("Common mistakes"),
      list([
        `Thinking theft only happens on the road. A full trailer waiting at a closed dock is just as exposed.`,
        `Turning Stop in a town at night off on a fleet that hauls valuable loads.`,
        `Judging your insurance by one week. It follows the habit.`,
      ]),
      julia(`I like truck stops. The lights stay on all night, and so does the diner.`),
      h2("Coming later"),
      p(`Thieves that players hire are a future season's, in ${link("the-back-lot")}.`),
      h2("Read next"),
      list([
        `Before this: ${link("when-a-truck-sits")}. In the real world: ${link("theft-and-fraud")}.`,
        `After this, people: ${link("drivers")}.`,
        `Related: ${link("insurance")}, ${link("hours-and-nights")}, ${link("docks-and-detention")}, ${link("vetting")}.`,
      ]),
    ],
  });
};
