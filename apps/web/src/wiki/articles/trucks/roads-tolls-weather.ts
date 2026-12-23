import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, fromZero, gal, h2, h3, hours, inLanes, julia, link, list, mph, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * O3, roads, tolls and weather (outline: E trips; C roads; G roads). Written to the engine: the route search
 * (data roadNetwork.ts edgeCost: hours + a two-lane stretch's stop + toll ÷ timeValueFdPerHour), the leg (trips.ts beginLeg:
 * tolls, highway share, terrain, a pass closure in winter), the pace (trips.ts moveTrucks: the route's speed, the driver,
 * the grades), the tolls paid with the miles (trips.ts payTripCosts), the road's crash risk (safety.ts roadRisk, winterNow),
 * the climb and the grades' breakdowns (trips.ts terrainBreakdownMult), and the rate (freight.ts tollPerMile,
 * terrainPerMile). The Guide's roads page says the load board flags two-lane loads; no screen does, so this doesn't.
 */
export default (cfg: EconomyConfig) => {
  const r = cfg.roads;
  const [iMph, hMph] = r.routing.mph;
  const tr = r.terrain;
  const ops = cfg.equipmentOps;
  const stopMin = r.routing.highwayStopHours * 60;
  const winter = r.winter;
  const north = (lat: number) => Math.min(1, Math.max(0, (lat - winter.fromLat) / (winter.toLat - winter.fromLat)));

  // Worked example 1 (scenario): a toll road that saves 20 minutes for a 50 FD toll, and one that saves 40 minutes.
  const tollFd = 50;
  const tollAsMin = (tollFd / r.routing.timeValueFdPerHour) * 60;
  // Worked example 2 (scenario): a 300-mile leg on the interstate against the same miles on two-lane highway.
  const legMi = 300;
  const iHours = legMi / iMph;
  const hHours = legMi / hMph;
  // Worked example 3 (scenario): crash odds on a leg at 45° north, in summer and in winter.
  const lat = 45;
  const n45 = north(lat);
  const iSummer = 1;
  const hSummer = r.crashHighwayMult;
  const iWinter = 1 + n45 * winter.gain.interstate;
  const hWinter = r.crashHighwayMult * (1 + n45 * winter.gain.highway);
  // Worked example 4 (scenario): a 1,500-meter climb, loaded, and 40 miles above the pass line.
  const climbM = 1500;
  const climbGal = tr.fuelGalPerClimbM * climbM * (ops.enabled ? ops.loadedClimbMult : 1);
  const passMi = 40;
  const closeOdds = 1 - Math.exp(-tr.closureOddsPerPassMi * passMi);
  const monthName = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const winterMonths = [...winter.months].sort((a, b) => ((a + 1) % 12) - ((b + 1) % 12)).map((m) => monthName[m]!);
  const monthsSaid = winterMonths.length > 1 ? `${winterMonths.slice(0, -1).join(", ")} and ${winterMonths.at(-1)}` : winterMonths[0]!;

  return article({
    id: "roads-tolls-weather",
    section: "trucks",
    title: "Roads, tolls and weather",
    summary: "Which roads a truck takes and why, what tolls and mountains cost, and how winter in the north raises the risk.",
    level: "game",
    body: [
      p(`A load says "Dallas to Atlanta", but a truck doesn't drive a straight line. It drives roads: some fast, some slow, some that charge by the mile, some that climb over mountains. In LANES every truck runs on the real road map, so the road it takes changes how long a trip lasts, what it costs and how risky it is.`),
      fromZero(
        [
          p(`The United States has two kinds of long-distance road that matter to a trucker. The <i>interstate</i> highways are divided, with no traffic lights and no driveways, built for steady speed. The US highways are older, numbered routes; long stretches of them are a <i>two-lane highway</i>, one lane each way, through towns, with crossings and slower traffic.`),
          p(`Some roads charge a <i>toll</i>, and trucks pay far more than cars, because a toll is usually priced by axles or weight. The long toll roads are called <i>turnpikes</i>. Truckers weigh the toll against the time it saves, and often take the free road when it's nearly as quick.`),
          p(`Mountains slow a loaded truck to a crawl on the climb and burn extra fuel. In winter, mountain states can order trucks to carry or fit tire chains before a pass (a <i>chain law</i>), and a pass can close outright in a storm. Snow and ice up north make every mile riskier.`),
        ],
        "Roads, from zero",
      ),

      h2("How a truck picks its road"),
      p(`Every lane is routed over the real network of interstates and US highways. The route is the quickest one, with two adjustments:`),
      list([
        `<b>Two-lane stretches cost a little extra.</b> Each stretch of two-lane highway between junctions counts ${num(stopMin)} minutes more than its driving time, for the towns and crossings. So a truck stays on the interstate unless the highway is a real shortcut.`,
        `<b>A toll counts as time.</b> Every ${fd(r.routing.timeValueFdPerHour)} of toll counts as an hour of driving when routes are compared. A toll road wins only when it saves more time than its toll is worth.`,
      ]),
      table(
        ["Road", "Speed", "Crash risk", "In LANES"],
        [
          [`Interstate`, mph(iMph), `×1`, `The default. Fast and steady.`],
          [`Two-lane highway`, mph(hMph), `×${num(r.crashHighwayMult, 1)}`, `A shortcut sometimes, never a pleasure.`],
          ...(tr.enabled ? [[`Mountain grade (over ${pct(tr.mountainGrade)})`, mph(tr.mountainMph), `up with the leg's share on grades`, `Wherever the road climbs.`]] : []),
        ],
        "The road's own pace and risk, before the driver and the weather.",
      ),
      p(`The speeds are the road's. A skilled driver goes up to ${pct(cfg.labor.driver.mphRange / 2)} faster, a rookie that much slower, and a tired one slower again (${link("fatigue-and-home")}).`),
      example({
        title: `A toll road, or the free one?`,
        lines: [
          { say: `A toll road saves 20 minutes and charges ${fd(tollFd)}`, fig: `${fd(tollFd)}` },
          { say: `${fd(tollFd)} counted as time, at ${fd(r.routing.timeValueFdPerHour)} an hour`, fig: `${num(tollAsMin)} min`, op: "÷" },
        ],
        result: { say: `It saves 20 minutes and "costs" ${num(tollAsMin)}: the truck takes the free road`, fig: "free road", op: "=" },
        note: `Had it saved 40 minutes, the toll road would win. You don't choose the road; the routing does, the same way for every truck.`,
      }),

      h2("Tolls"),
      p(`Tolls are charged by the mile on the toll roads, at a rate for each state's roads. A truck pays them as it drives, a share with each stretch of miles. They're part of every cost the game shows you:`),
      list([
        `A load's ${link("break-even")} counts the tolls on the way to the pickup and on the loaded route.`,
        `The break-even's breakdown lists them on a row called <b>Tolls and climbs</b>.`,
        `A load's sheet has a <b>Tolls</b> row: the tolls to the pickup and on the route.`,
        `The pay card after a delivery, and the month's report, show what was paid in tolls.`,
      ]),
      p(r.tollsInRates
        ? `Shippers know about tolls too. The rate a shipper offers on a toll lane carries that lane's tolls, a little extra per mile, the way a fuel surcharge carries the fuel. So a toll lane isn't a worse lane; it's a lane whose price includes the toll.`
        : `Shippers don't add tolls to their rates, so a toll lane pays the same as a free one and the toll is yours.`),

      ...(tr.enabled
        ? [
            h2("Mountains"),
            p(`The map knows how high the road goes. Every route has its climb (the meters it goes up), its miles on grades steeper than ${pct(tr.mountainGrade)} and its miles above ${num(tr.passElevM)} meters, the high passes.`),
            list([
              `<b>The climb burns fuel:</b> about ${gal(tr.fuelGalPerClimbM * 1000, 1)} for every thousand meters up${ops.enabled ? `, more with a full trailer (×${num(ops.loadedClimbMult, 1)}) and less running empty (×${num(ops.emptyClimbMult, 1)})` : ""}.${tr.inRates ? ` Shippers pay for the climb in the rate, as they do for tolls.` : ""}`,
              `<b>Grades are slow:</b> the miles on a steep grade run at ${mph(tr.mountainMph)}.`,
              `<b>Grades are hard on trucks:</b> the share of a leg on grades raises the odds of a breakdown (up to ×${num(1 + tr.breakdownPerMountainShare, 1)} on a leg that's all grade) and of a crash (up to ×${num(1 + tr.crashPerMountainShare, 1)}).`,
            ]),
            h3("Passes in winter"),
            p(`In winter a leg that crosses a high pass may find it closed when it sets out: a chain law, and the truck waits. The odds grow with the miles above ${num(tr.passElevM)} meters, and the wait is ${num(tr.closureHours[0])} to ${num(tr.closureHours[1])} hours. A notice tells you when it happens, and the truck's card reads "held by weather" until the pass opens.`),
            example({
              title: `Over the mountains, loaded`,
              lines: [
                { say: `A route that climbs ${num(climbM)} meters, loaded`, fig: gal(climbGal, 1) },
                { say: `At ${fd(cfg.fuel.baseFd, 2)} a gallon (the base price)`, fig: fd(climbGal * cfg.fuel.baseFd), op: "×" },
                { say: `In winter, ${num(passMi)} miles above the pass line: the chance it's closed when the truck sets out`, fig: pct(closeOdds, 1) },
              ],
              note: `${tr.inRates ? `The shipper's rate on that lane carries the climb at its plain figure, before the trailer's weight (${gal(tr.fuelGalPerClimbM * climbM, 1)} here)` : "The climb is yours to pay"}; the closure costs you time, and time is a late load if the window is tight.`,
            }),
          ]
        : []),

      h2("Winter up north"),
      p(`Winter on the roads is ${monthsSaid}. During those months the risk of a crash rises with how far north the leg runs. Below ${num(winter.fromLat)}° north nothing changes (Las Vegas and Nashville sit just above that line). From there it climbs to its full effect at ${num(winter.toLat)}°, the long straight line of the Canadian border in the West.`),
      p(`At full effect the odds rise ${pct(winter.gain.interstate)} on an interstate and ${pct(winter.gain.highway)} on a two-lane highway: ploughed divided roads hold up far better than country ones.`),
      bars(
        [
          { label: "Interstate, summer", value: iSummer, text: `×${num(iSummer, 2)}` },
          { label: "Interstate, winter", value: iWinter, tone: "warn", text: `×${num(iWinter, 2)}` },
          { label: "Two-lane, summer", value: hSummer, text: `×${num(hSummer, 2)}` },
          { label: "Two-lane, winter", value: hWinter, tone: "bad", text: `×${num(hWinter, 2)}` },
        ],
        { caption: `The road's crash multiplier on a leg at ${num(lat)}° north, before the driver, fatigue, speed and defects.` },
      ),
      p(`These are multipliers on a small number: a crash is rare on any road. But a fleet running north in winter on back roads is rolling more dice than one running the southern interstates. What a crash costs is in ${link("crashes")}.`),
      ...(ops.enabled ? [p(`Winter up north is also when a flatbed's open deck takes the most weather damage (${link("reefer-and-flatbed")}).`)] : []),

      h2("Time, and the delivery window"),
      p(`A route's driving time is its own: its miles at its roads' speeds. A load's delivery deadline is built from that time, so a lane on two-lane highway or over the mountains gets a longer window than an interstate lane of the same miles. The window is fair to the road; it isn't generous to a truck that breaks down or waits out a pass.`),
      example({
        title: `${num(legMi)} miles, two ways`,
        lines: [
          { say: `On the interstate at ${mph(iMph)}`, fig: hours(iHours, 1) },
          { say: `On two-lane highway at ${mph(hMph)}`, fig: hours(hHours, 1) },
        ],
        result: { say: `The two-lane leg takes longer, before its stretches' extra minutes`, fig: `+${hours(hHours - iHours, 1)}`, op: "=" },
        note: `Two hours is most of a short day's margin. It's why the window comes from the route, not the miles.`,
      }),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's sheet › the break-even" }, [
        p(`Open a load and tap its break-even to see the parts. <b>Tolls and climbs</b> is the row for the road: the tolls to the pickup and on the route, and the fuel for the climb. The sheet's <b>Driving</b> row gives the route's hours and, where it runs on two-lane highway, what share of it does.`),
      ]),
      inLanes({ screen: "Truck tab", control: "the truck on the map" }, [
        p(`Trucks drive along the real roads on the map. A truck stopped on the way says why on its card: <b>held by weather near</b> a town for a closed pass, <b>broken down near</b> one for a breakdown, each with about when it moves again.`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Trust the break-even, not the map.</b> A short lane over a pass can cost more than a longer one on the flat; the break-even already knows.`,
        `<b>Don't fear toll lanes.</b> The rate carries the toll. Compare loads by profit, not by whether they cross a turnpike.`,
        `<b>Give northern winter loads room.</b> A tight window on a mountain lane in January leaves no time for a closed pass.`,
        `<b>Keep good drivers on the hard roads.</b> A skilled driver is faster and safer; the difference counts most where the road is worst.`,
      ]),
      h2("Common mistakes"),
      list([
        `Reading a load's miles as its time. Two-lane and mountain miles are slow miles.`,
        `Booking a mountain load with no slack in its window in winter.`,
        `Thinking tolls come out of your margin. On a toll lane the shipper's rate pays them.`,
      ]),
      julia(`I drove a mountain pass once in January. I recommend the summer.`),
      h2("Where LANES keeps it simpler"),
      list([
        `Tolls are by the mile, whatever the truck weighs. Real tolls depend on axles and weight.`,
        `Weather means winter: crash risk up north, closed passes and a flatbed's tarps. There's no rain, fog or summer storm.`,
        `No low bridges, weight limits or truck-route restrictions: every road on the map takes every truck.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("hours-and-nights")}. In the real world: ${link("roads-and-weather")}.`,
        `After this: ${link("hot-loads-and-teams")}, then ${link("wear-and-repair")}.`,
        `Related: ${link("break-even")}, ${link("delivery-windows")}, ${link("crashes")}, ${link("inspections")}.`,
      ]),
    ],
  });
};
