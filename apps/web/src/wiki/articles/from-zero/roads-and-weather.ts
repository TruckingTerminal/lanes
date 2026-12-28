import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, fromZero, gal, h2, h3, hours, inLanes, julia, link, list, mi, mph, num, p, pct, table, term } from "../../kit.js";

/** Z15: the roads a truck drives and the weather on them, and how LANES routes, tolls and freezes its trucks. */
export default (cfg: EconomyConfig) => {
  const r = cfg.roads;
  const [fast, slow] = r.routing.mph;
  const tr = r.terrain;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const winterMonths = [...r.winter.months].sort((a, b) => ((a + 1) % 12) - ((b + 1) % 12)); // December first
  const winterWords = `${MONTHS[winterMonths[0]!]} to ${MONTHS[winterMonths[winterMonths.length - 1]!]}`;

  // Worked example: a 500-mile run, mostly interstate with a stretch of two-lane, over a range of hills.
  const runMi = 500;
  const twoLaneMi = 100;
  const interstateMi = runMi - twoLaneMi;
  const allInterstateH = runMi / fast;
  const mixedH = interstateMi / fast + twoLaneMi / slow;
  const climbM = 1000; // meters climbed on the way
  const ops = cfg.equipmentOps;
  const loadedClimb = ops.enabled ? ops.loadedClimbMult : 1; // a loaded trailer climbs harder (trips.ts, the climb's weight)
  const climbGal = tr.fuelGalPerClimbM * climbM * loadedClimb;
  const climbFd = climbGal * cfg.fuel.baseFd;
  const twoLaneShare = twoLaneMi / runMi;
  const crashMix = 1 + (r.crashHighwayMult - 1) * twoLaneShare;

  return article({
    id: "roads-and-weather",
    section: "from-zero",
    title: "Roads and weather",
    summary: "Interstates and two-lanes, tolls, mountain grades, chain laws and winter: what the road does to a truck's time, fuel and risk, and how LANES puts its trucks on the real road network.",
    level: "basics",
    body: [
      p(`A map makes every mile look the same. A driver knows better: a mile of empty interstate in Texas, a mile of two-lane through a small town and a mile up a mountain pass in January are three different jobs. The road sets how fast a truck goes, how much fuel it burns, what it costs in tolls and how likely it is to get hurt.`),
      fromZero(
        [
          p(`Think of the road network as the trucking world's plumbing. The ${term("interstate")} highways are the big mains: wide, fast, divided, with ramps instead of crossings. The older US highways and state roads are the smaller pipes that reach everywhere the mains don't. Freight runs on the mains whenever it can and takes the small pipes for the first and last miles.`),
        ],
        "The plumbing",
      ),
      h2("The kinds of road"),
      list([
        `<b>Interstates</b> carry most long-haul freight. Trucks cruise near the speed limit, which varies by state, and many fleets set their trucks' top speed a little lower to save fuel.`,
        `<b>Two-lane highways</b>: a ${term("two-lane-highway")} has one lane each way, oncoming traffic a few feet away, towns, intersections and farm equipment. These roads are slower, and more dangerous per mile.`,
        `<b>Toll roads</b>: a ${term("toll")} road charges by the trip or the mile, and trucks pay several times what cars do, based on how many axles they have. The ${term("turnpike", "turnpikes")} of the East and Midwest are the classic examples.`,
      ]),
      p(`Routing a truck is a trade-off between them: the toll road may be quicker, the free road cheaper, the short road slower. Big trucks also have roads they can't use at all, such as low bridges, parkways and weight-limited routes, which is why truckers use truck-specific maps.`),
      h2("Hills"),
      p(`A loaded truck slows on a long climb, sometimes to a crawl in the right lane, and burns far more fuel doing it. Coming down is the dangerous part: brakes overheat on a long ${term("grade")}, so drivers gear down and use engine braking, and mountain highways have runaway-truck ramps for the times that fails. Mountain miles also wear the truck harder.`),
      h2("Weather"),
      p(`Snow and ice are the big ones. Northern routes slow down or close in winter storms, and crashes rise with them. Mountain states post ${term("chain-law", "chain laws")}: when the snow comes, trucks must carry tire chains or put them on to use the pass, and sometimes a pass simply closes for hours. Wind matters too: an empty trailer is a big sail, and high-wind warnings keep light trucks off exposed roads.`),
      julia(`The first time I chained up on a mountain pass it took me forty minutes and most of my vocabulary. By the tenth time it took ten, and I'd kept the vocabulary.`),
      h2("How LANES does it"),
      p(`Every lane in LANES runs on the real road network: the interstates and the US highways, drawn on the map. Each route is the best way between its two ends once you count both time and tolls (more on that below). You can watch your trucks move along the road, and they pass the weigh stations that are actually on their route.`),
      table(
        ["", "Speed", "Crash odds"],
        [
          ["Interstate", mph(fast), "×1"],
          ["Two-lane highway", mph(slow), `×${num(r.crashHighwayMult, 1)}`],
          ...(tr.enabled ? [[`Mountain grades (over ${pct(tr.mountainGrade)})`, mph(tr.mountainMph), "higher, with the share of the leg on them"]] : []),
        ],
      ),
      h3("Tolls"),
      p(`Toll roads, such as the Pennsylvania and New Jersey Turnpikes, the Ohio and Indiana toll roads, Florida's Turnpike, the Kansas and Oklahoma turnpikes and the New York Thruway, charge a truck by the mile at their real rates. Routing weighs a toll against the time it saves, counting an hour of a truck's time as worth ${fd(r.routing.timeValueFdPerHour)}, so a free road wins when it's nearly as quick. You pay tolls as the truck drives the miles. Every load on the board shows them, and your break-even counts them.${r.tollsInRates ? " Shippers pay toll routes a little more, the way they pay a fuel surcharge." : ""}`),
      ...(tr.enabled
        ? [
            h3("Terrain"),
            list([
              `The game knows how much every route climbs, from real elevation data. Climbing burns about ${gal(tr.fuelGalPerClimbM * 1000, 0)} of extra diesel for every thousand meters up${ops.enabled ? `, ×${num(ops.loadedClimbMult, 1)} with a loaded trailer and ×${num(ops.emptyClimbMult, 1)} empty` : ""}${tr.inRates ? ", and shippers pay for it in the rate, like tolls" : ""}.`,
              `Grades steeper than ${pct(tr.mountainGrade)} slow a truck to ${mph(tr.mountainMph)} and raise its odds of a breakdown and a crash.`,
              `In winter, a route over a pass above ${num(tr.passElevM)} meters can be closed by a chain law for ${tr.closureHours[0]}–${tr.closureHours[1]} hours before the truck can go on.`,
            ]),
          ]
        : []),
      h3("Winter"),
      p(`From ${winterWords}, crash odds go up the farther north you get past ${r.winter.fromLat}° latitude. At ${r.winter.toLat}°, the Canadian border, they're up to ${pct(r.winter.gain.interstate)} higher on interstates and ${pct(r.winter.gain.highway)} higher on two-lane highways. A Minneapolis run in January is not a Houston run in June.`),
      bars(
        [
          { label: "Interstate, south", value: 1, tone: "plain", text: "×1" },
          { label: "Interstate, border, winter", value: 1 + r.winter.gain.interstate, tone: "warn", text: `×${num(1 + r.winter.gain.interstate, 2)}` },
          { label: "Two-lane, south", value: r.crashHighwayMult, tone: "warn", text: `×${num(r.crashHighwayMult, 2)}` },
          { label: "Two-lane, border, winter", value: r.crashHighwayMult * (1 + r.winter.gain.highway), tone: "bad", text: `×${num(r.crashHighwayMult * (1 + r.winter.gain.highway), 2)}` },
        ],
        { caption: "What the road alone does to a truck's crash odds, before you count the driver, the truck and the hours." },
      ),
      example({
        title: `A ${mi(runMi)} run with a two-lane stretch and a climb`,
        lines: [
          { say: `All interstate: ${mi(runMi)} at ${mph(fast)}`, fig: hours(allInterstateH, 1) },
          { say: `With ${mi(twoLaneMi)} of it on two-lane at ${mph(slow)}`, fig: hours(mixedH, 1) },
          ...(tr.enabled ? [{ say: `A climb of ${num(climbM)} meters on the way, loaded: ${gal(climbGal, 1)} more diesel at ${fd(cfg.fuel.baseFd, 2)} per gallon`, fig: fd(climbFd), op: "+" as const }] : []),
          { say: `The road's crash odds on the mixed route, compared with all interstate`, fig: `×${num(crashMix, 2)}` },
        ],
        note: `Grades, tolls, winter and the driver's own speed come on top. A load's delivery window is based on how long its route takes to drive, so a slower route gets more time to deliver.`,
      }),
      h2("What it means for your decisions"),
      list([
        `<b>Read the route, not the miles.</b> Two loads of the same length can pay the same, yet one can take hours longer than the other.`,
        `<b>Two-lane and winter add up.</b> The riskiest miles are northern two-lanes in winter; a crash costs far more than the hours saved.`,
        `<b>Tolls are in your break-even already.</b> A toll route still pays if the rate covers it, and shippers pay a little more for those lanes.`,
      ]),
      h2("Common mistakes"),
      list([
        `Planning a mountain run in winter on a tight window: a closed pass costs hours.`,
        `Comparing loads by rate per mile without looking at the route behind the miles.`,
      ]),
      julia(`The road doesn't care what the load pays. Respect it anyway, and it'll mostly return the favor.`, "proud"),
      inLanes({ screen: "Loads tab", control: "a load's sheet, its route" }, [
        p(`A load's sheet shows its tolls and how much of its route runs on two-lane highway, under "More about this load". The map draws the roads and the trucks on them.`),
        p(`<b>What LANES keeps:</b> the real interstates and US highways, real toll roads at real rates, two-lane danger, real elevation, mountain grades, winter by latitude and passes that close. <b>What it simplifies:</b> no truck-restricted roads, bridges or construction, no wind, and two road speeds instead of every limit. <b>Read next:</b> ${link("roads-tolls-weather")}, ${link("crashes")}.`),
      ]),
      p(`Before this: ${link("how-carriers-grow-and-fail")}. After it: the ${link("glossary")}, or ${link("first-week")} to start playing.`),
    ],
  });
};
