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
    summary: "Where the game's cargo thieves strike, what a theft costs you, and how to keep your loads out of their way.",
    level: "game",
    body: [
      p(`Freight is worth stealing. In LANES, just like on real roads, thieves go for loaded trucks that aren't moving, mostly at night and mostly around the busiest freight cities. You can't make theft impossible, but you can make your trucks much less likely to be the ones they pick.`),
      fromZero(
        [
          p(`Real cargo theft is mostly about opportunity: a loaded trailer left where nobody's watching. Thieves like goods that are easy to sell, such as electronics, food and drinks, and household goods. They also like places where many trucks stop near big warehouses and ports.`),
          p(`Carriers fight it by being careful about where their drivers park, how long a load sits, and who's watching the fleet. Insurers pay attention too: a carrier with thefts on its record pays more for coverage.`),
        ],
        "Cargo theft, from zero",
      ),

      h2("What the thieves go for"),
      p(`Three things decide how likely a loaded truck is to get hit on a given night:`),
      list([
        `<b>Where it is.</b> Most of the map carries a base risk. A few freight cities, the ${term("theft-hotspot", "theft hotspots")}, are riskier. The risk is highest in the middle of a hotspot and fades back to the base at the edge.`,
        `<b>What it's carrying.</b> The more the cargo is worth, the more thieves want it. The most valuable goods can be up to ${num(k.attractRange[1])} times as tempting as ordinary cargo, and cheap freight as little as ${num(k.attractRange[0], 1)} times.`,
        `<b>Where it sleeps.</b> The shoulder of the road is the worst place to spend a night with a load on board. A truck stop is the best.`,
      ]),
      p(`Only a loaded truck can lose a load. An empty truck's nights still count toward your insurance (see below), but there's nothing to take.${cfg.assets.enabled && cfg.assets.trailerTheftPerNight > 0 ? ` A spare trailer sitting in your yard can be stolen too, and the odds depend on the risk at your home hub (${link("trailers-and-the-yard")}).` : ""}`),
      table(
        ["Hotspot", "Risk at its middle", "Reaches out"],
        spots.map((s) => [name(s.hub), `×${num(s.mult, 1)}`, mi(s.radiusMi)]),
        "Where two hotspots overlap, only the worse one counts. They don't add up.",
      ),
      ...(openMap.enabled && openSpots.length > 0
        ? [p(`The cities this world opens with are on that list: ${openSpots.map((s) => name(s.hub)).join(", ")}. Early on, a night near any city that's open is a night in a hotspot.`)]
        : []),

      h2("Where a truck sleeps"),
      p(`When its driver runs out of hours, a truck stops for the night wherever it can:`),
      table(
        ["Where", "Risk", "And"],
        [
          [`A truck stop`, `×${num(k.parking.truckStop, 2)}`, `a company's business: it's lit and watched, and it charges for the space`],
          [`A rest area, or a town`, `×${num(k.parking.restArea, 2)}`, `free, with the base risk`],
          [`The shoulder`, `×${num(k.parking.shoulder, 2)}`, cfg.businesses.enabled ? `plus a ${fd(cfg.businesses.parking.shoulderFineFd)} ticket if a patrol comes by` : `only when nothing else is in reach`],
        ],
        "Multiply the risk of the place by this.",
      ),
      p(`A truck sleeps on the shoulder only when it can't reach a rest area or a truck stop before its hours run out. ${cfg.businesses.parking.stopInTown ? `Your dispatcher's rules have a switch called <b>Stop in a town at night</b>. With it on, a truck that can't reach either one stops in a town instead${cfg.businesses.parking.stopInTownMidLeg && cfg.businesses.parking.stopInTownMaxMi ? `, going up to ${mi(cfg.businesses.parking.stopInTownMaxMi)} off its route if it has to` : ""}. ${cfg.businesses.parking.townByDefault ? "It's on when you start a new company." : "It's off when you start."}` : ""}`),
      bars(
        kinds.map((x) => ({ label: x.label, value: odds(x.where, place), tone: x.where === "shoulder" ? ("bad" as const) : x.where === "truckStop" ? ("good" as const) : undefined, text: oneIn(odds(x.where, place)) })),
        { caption: `The chance that a loaded truck loses its load in one night in the middle of ${worst ? name(worst.hub) : "a hotspot"}'s hotspot, with cargo worth twice the base value.` },
      ),
      ...(k.dockWaits
        ? [
            h3("Waiting at a closed dock"),
            p(`A loaded truck that waits ${num(6)} hours or more for a dock to open is sitting out in the open with its load. That counts as a night at the hub, at the hub's own risk. So getting to a receiver in a hotspot early can cost you (${link("docks-and-detention")}).`),
          ]
        : []),

      h2("What a theft costs you"),
      p(`If a load is stolen, here's what happens:`),
      steps([
        `You pay the cargo deductible, which is ${fd(deductible)} (or the cargo's value, if that's less).`,
        `You don't get paid for the load.`,
        `Your insurer pays the shipper the rest of the cargo's value, and the claim counts across the whole market. If there are enough claims, every carrier's coverage gets more expensive (${link("insurance")}).`,
        `The truck waits ${num(k.reportHours)} hours for the police report, then goes on empty. Its card says "stopped for the police report".`,
      ]),
      example({
        title: `One stolen load`,
        lines: [
          { say: `The cargo deductible`, fig: fd(deductible) },
          { say: `The pay you don't get, using a ${mi(600)} dry-van load out of an even market in a new world`, fig: fd(600 * enginePay(cfg).board({ miles: 600 }).ref), op: "+" },
          { say: `The trip's fuel and wages, which you've already spent`, fig: "the trip's costs", op: "+" },
        ],
        note: `On top of that, your truck goes nowhere for ${num(k.reportHours)} hours. Thefts are rare, but one of them costs more than a lot of nights at a truck stop.`,
      }),
      h3("What your insurer sees"),
      p(`Your insurer keeps an eye on where your trucks spend their nights, loaded or not. A fleet that sleeps in risky places pays up to ${pct(k.insuranceClamp[1] - 1)} more for its coverage, and one that sleeps in safe places pays up to ${pct(1 - k.insuranceClamp[0])} less. The price moves slowly, night by night, so a habit counts and a single night doesn't.`),

      h2("How the risk is paid for"),
      p(`Shippers know where theft happens. A lane through a hotspot pays a little more per mile, depending on how risky it is and what that kind of trailer usually carries. On a valuable load, every price is higher. That extra money is meant to cover the risk on average. It goes furthest for a carrier that keeps its trucks safe at night.`),

      h2("Protecting your trucks"),
      steps([
        `<b>Think about the nights before you take a valuable load.</b> The road and the driver's hours decide where a truck stops, but you choose the load. A valuable load that spends its night in the middle of a hotspot carries the most risk.`,
        `<b>Keep Stop in a town at night on</b> so a truck that can't reach a rest area or a truck stop doesn't end up on the shoulder.`,
        `<b>Don't show up early at a receiver in a hotspot.</b> Every hour spent waiting at a closed dock with a full trailer is an hour out in the open.`,
        `<b>Deliver valuable loads straight through</b> when the hours allow it, so you spend fewer nights loaded.`,
        ...(secOn ? [`<b>Hire a security manager</b> as your fleet grows. A good one cuts the odds of a theft by up to ${pct(sec.theftCut)} and your insurance premium by up to ${pct(sec.premiumCut)} (${link("managers")}).`] : []),
      ]),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's sheet › Cargo value" }, [
        p(`This is what the goods are worth, so it's also what you'd have at stake in a theft.`),
      ]),
      inLanes({ screen: "Truck tab", control: "Your dispatcher › More rules › Stop in a town at night" }, [
        p(`This is the switch for night stops. It covers every truck.`),
      ]),
      inLanes({ screen: "Money tab", control: "This week's costs › Insurance" }, [p(`This is what your coverage costs this week, with theft risk already figured in (${link("insurance")}).`)]),

      h2("Common mistakes"),
      list([
        `Thinking that theft only happens on the road. A full trailer waiting at a closed dock is out in the open too.`,
        `Turning off Stop in a town at night when your fleet hauls valuable loads.`,
        `Judging your insurance by one week. It follows your habits.`,
      ]),
      julia(`I like truck stops. The lights stay on all night, and so does the diner.`),
      h2("Coming later"),
      p(`Thieves that players can hire are planned for a future season, in ${link("the-back-lot")}.`),
      h2("Read next"),
      list([
        `Before this: ${link("when-a-truck-sits")}. In the real world: ${link("theft-and-fraud")}.`,
        `Next up, people: ${link("drivers")}.`,
        `Related: ${link("insurance")}, ${link("hours-and-nights")}, ${link("docks-and-detention")}, ${link("vetting")}.`,
      ]),
    ],
  });
};
