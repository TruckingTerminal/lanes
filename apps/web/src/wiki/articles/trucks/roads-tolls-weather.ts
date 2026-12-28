import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, fromZero, gal, h2, h3, hours, inLanes, julia, link, list, mph, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * O3, roads, tolls and weather (outline: E trips; C roads; G roads). Written to the engine: the route search
 * (data roadNetwork.ts edgeCost: hours + a two-lane stretch's stop + toll ÷ timeValueFdPerHour), the leg (trips.ts beginLeg:
 * tolls, highway share, terrain, a pass closure in winter), the pace (trips.ts moveTrucks: the route's speed, the driver,
 * the grades), the tolls paid with the miles (trips.ts payTripCosts), the road's crash risk (safety.ts roadRisk, winterNow),
 * the climb and the grades' breakdowns (trips.ts terrainBreakdownMult), and the rate (freight.ts tollPerMile,
 * terrainPerMile). A load's two-lane share shows on its sheet (Board.tsx) and the table's opened row (Loads.tsx).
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
      p(`A load says "Dallas to Atlanta", but a truck doesn't drive a straight line. It drives roads. Some are fast, some are slow, some charge by the mile, and some climb over mountains. In LANES every truck runs on the real road map, so the road it takes changes how long a trip lasts, what it costs and how risky it is.`),
      fromZero(
        [
          p(`Two kinds of long-distance road matter to a trucker in the United States. The <i>interstate</i> highways are divided, with no traffic lights and no driveways, and they're built for steady speed. The US highways are older, numbered routes. Long stretches of them are <i>two-lane highway</i>, with one lane each way, running through towns, with crossings and slower traffic.`),
          p(`Some roads charge a <i>toll</i>. Trucks pay far more than cars, because tolls are usually priced by axles or weight. The long toll roads are called <i>turnpikes</i>. Truckers weigh the toll against the time it saves, and they often take the free road when it's nearly as quick.`),
          p(`Mountains slow a loaded truck to a crawl on the way up and burn extra fuel. In winter, mountain states can order trucks to carry tire chains or put them on before a pass (a <i>chain law</i>), and a storm can close a pass completely. Snow and ice up north make every mile riskier.`),
        ],
        "Roads, from zero",
      ),

      h2("How a truck picks its road"),
      p(`Every lane follows the real network of interstates and US highways. The truck takes the quickest route, with two adjustments:`),
      list([
        `<b>Two-lane stretches cost a little extra.</b> Each stretch of two-lane highway between junctions counts as ${num(stopMin)} minutes longer than its driving time, because of the towns and crossings. So a truck stays on the interstate unless the highway is a real shortcut.`,
        `<b>A toll counts as time.</b> When the game compares routes, every ${fd(r.routing.timeValueFdPerHour)} of toll counts as an hour of driving. A toll road wins only when it saves more time than its toll is worth.`,
      ]),
      table(
        ["Road", "Speed", "Crash risk", "In LANES"],
        [
          [`Interstate`, mph(iMph), `×1`, `The usual choice. Fast and steady.`],
          [`Two-lane highway`, mph(hMph), `×${num(r.crashHighwayMult, 1)}`, `Sometimes a shortcut, never a pleasure.`],
          ...(tr.enabled ? [[`Mountain grade (over ${pct(tr.mountainGrade)})`, mph(tr.mountainMph), `goes up with the share of the leg on grades`, `Wherever the road climbs.`]] : []),
        ],
        "The road's own speed and risk, before you count the driver and the weather. A grade is a steep stretch of road.",
      ),
      p(`Those are the road's speeds. A skilled driver goes up to ${pct(cfg.labor.driver.mphRange / 2)} faster, and a rookie goes up to that much slower. A tired driver is slower still (${link("fatigue-and-home")}).`),
      example({
        title: `A toll road, or the free one?`,
        lines: [
          { say: `A toll road saves 20 minutes and charges ${fd(tollFd)}`, fig: `${fd(tollFd)}` },
          { say: `${fd(tollFd)} counted as time, at ${fd(r.routing.timeValueFdPerHour)} per hour`, fig: `${num(tollAsMin)} min`, op: "÷" },
        ],
        result: { say: `It saves 20 minutes but "costs" ${num(tollAsMin)}, so the truck takes the free road`, fig: "free road", op: "=" },
        note: `If it had saved 40 minutes, the toll road would win. You don't pick the road yourself. The game does it the same way for every truck.`,
      }),

      h2("Tolls"),
      p(`Tolls are charged by the mile on the toll roads, and each state's roads have their own rate. A truck pays them as it drives, a little with each stretch of miles. They're part of every cost the game shows you:`),
      list([
        `A load's ${link("break-even")} counts the tolls on the way to the pickup and on the loaded route.`,
        `When you open the break-even to see its parts, the tolls are on a row called <b>Tolls and climbs</b>.`,
        `A load's sheet has a <b>Tolls</b> row, with the tolls to the pickup and on the route.`,
        `The pay card after a delivery and the monthly report both show what you paid in tolls.`,
      ]),
      p(r.tollsInRates
        ? `Shippers know about tolls too. When a lane has tolls, the shipper's rate includes them as a little extra per mile, the same way a fuel surcharge covers fuel. So a toll lane isn't a worse lane. Its price already includes the toll.`
        : `Shippers don't add tolls to their rates, so a toll lane pays the same as a free one, and the toll comes out of your pocket.`),

      ...(tr.enabled
        ? [
            h2("Mountains"),
            p(`The map knows how high the road goes. For every route, it tracks the climb (how many meters the road goes up), the miles on grades steeper than ${pct(tr.mountainGrade)}, and the miles above ${num(tr.passElevM)} meters, which are the high passes.`),
            list([
              `<b>The climb burns fuel.</b> It takes about ${gal(tr.fuelGalPerClimbM * 1000, 1)} for every thousand meters up${ops.enabled ? `, more with a full trailer (×${num(ops.loadedClimbMult, 1)}) and less with an empty one (×${num(ops.emptyClimbMult, 1)})` : ""}.${tr.inRates ? ` Shippers pay for the climb in the rate, just like tolls.` : ""}`,
              `<b>Grades are slow.</b> Trucks do ${mph(tr.mountainMph)} on the steep miles.`,
              `<b>Grades are hard on trucks.</b> The more of a leg is on grades, the higher the odds of a breakdown (up to ×${num(1 + tr.breakdownPerMountainShare, 1)} on a leg that's all grade) and of a crash (up to ×${num(1 + tr.crashPerMountainShare, 1)}).`,
            ]),
            h3("Passes in winter"),
            p(`In winter, a truck setting out on a leg over a high pass may find the pass closed by a chain law. When that happens, the truck waits. The more miles the leg has above ${num(tr.passElevM)} meters, the higher the odds, and the wait is ${num(tr.closureHours[0])} to ${num(tr.closureHours[1])} hours. A notice tells you when it happens, and the truck's card says "held by weather" until the pass opens.`),
            example({
              title: `Over the mountains, loaded`,
              lines: [
                { say: `A route that climbs ${num(climbM)} meters, loaded`, fig: gal(climbGal, 1) },
                { say: `At ${fd(cfg.fuel.baseFd, 2)} per gallon (the base price)`, fig: fd(climbGal * cfg.fuel.baseFd), op: "×" },
                { say: `In winter, with ${num(passMi)} miles above the pass line: the chance it's closed when the truck sets out`, fig: pct(closeOdds, 1) },
              ],
              note: `${tr.inRates ? `The shipper's rate on that lane covers the climb at the basic figure, before the extra for a loaded trailer (${gal(tr.fuelGalPerClimbM * climbM, 1)} here)` : "You pay for the climb yourself"}. A closed pass costs you time, and if the window is tight, that means a late load.`,
            }),
          ]
        : []),

      h2("Winter up north"),
      p(`Winter on the roads is ${monthsSaid}. During those months, the risk of a crash goes up the farther north a leg runs. Below ${num(winter.fromLat)}° north, nothing changes (Las Vegas and Nashville are just above that line). From there, the extra risk grows until it reaches its full effect at ${num(winter.toLat)}°, the long straight line of the Canadian border in the West.`),
      p(`At full effect, the odds of a crash go up ${pct(winter.gain.interstate)} on an interstate and ${pct(winter.gain.highway)} on a two-lane highway. Plowed, divided roads hold up far better than country ones.`),
      bars(
        [
          { label: "Interstate, summer", value: iSummer, text: `×${num(iSummer, 2)}` },
          { label: "Interstate, winter", value: iWinter, tone: "warn", text: `×${num(iWinter, 2)}` },
          { label: "Two-lane, summer", value: hSummer, text: `×${num(hSummer, 2)}` },
          { label: "Two-lane, winter", value: hWinter, tone: "bad", text: `×${num(hWinter, 2)}` },
        ],
        { caption: `How much the road multiplies the odds of a crash on a leg at ${num(lat)}° north, before you count the driver, fatigue, speed and defects.` },
      ),
      p(`These multiply a small number, because a crash is rare on any road. But a fleet that runs north on back roads in winter is rolling more dice than one that runs the southern interstates. To see what a crash costs, read ${link("crashes")}.`),
      ...(ops.enabled ? [p(`Winter up north is also when a flatbed's open deck lets in the most weather damage (${link("reefer-and-flatbed")}).`)] : []),

      h2("Time, and the delivery window"),
      p(`Each route has its own driving time, worked out from its miles and the speeds of its roads. A load's delivery deadline is built from that time. So a lane on two-lane highway or over the mountains gets a longer window than an interstate lane with the same miles. The window is fair to the road, but it isn't generous to a truck that breaks down or waits for a pass to open.`),
      example({
        title: `${num(legMi)} miles, two ways`,
        lines: [
          { say: `On the interstate at ${mph(iMph)}`, fig: hours(iHours, 1) },
          { say: `On two-lane highway at ${mph(hMph)}`, fig: hours(hHours, 1) },
        ],
        result: { say: `The two-lane leg takes longer, even before you add the extra minutes for each stretch`, fig: `+${hours(hHours - iHours, 1)}`, op: "=" },
        note: `Two hours can eat up most of the spare time on a short day. That's why the window is based on the route, not just the miles.`,
      }),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's sheet › the break-even" }, [
        p(`Open a load and tap its break-even to see the parts. <b>Tolls and climbs</b> is the row for the road. It counts the tolls to the pickup and on the route, plus the fuel for the climb. The <b>Driving</b> row on the load's sheet shows how many hours the route takes. If part of the route is two-lane highway, it shows how much.`),
      ]),
      inLanes({ screen: "Truck tab", control: "the truck on the map" }, [
        p(`Trucks follow the real roads on the map. If a truck stops on the way, its card tells you why: <b>held by weather near</b> a town means a closed pass, and <b>broken down near</b> a town means a breakdown. Either way, it shows about when the truck will move again.`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Trust the break-even, not the map.</b> A short lane over a pass can cost more than a longer one on flat ground. The break-even already counts that.`,
        `<b>Don't be afraid of toll lanes.</b> The rate covers the toll. Compare loads by profit, not by whether they use a turnpike.`,
        `<b>Give yourself extra time on winter loads up north.</b> A tight window on a mountain lane in January doesn't leave any time for a closed pass.`,
        `<b>Keep good drivers on the hard roads.</b> A skilled driver is faster and safer, and that matters most where the road is worst.`,
      ]),
      h2("Common mistakes"),
      list([
        `Reading a load's miles as if they were its time. Two-lane and mountain miles are slow miles.`,
        `Booking a mountain load in winter with no slack in its window.`,
        `Thinking tolls come out of your margin. On a toll lane, the shipper's rate pays for them.`,
      ]),
      julia(`I drove a mountain pass in January once. I recommend the summer.`),
      h2("Where LANES keeps it simpler"),
      list([
        `Tolls are by the mile, no matter what the truck weighs. Real tolls depend on axles and weight.`,
        `Weather means winter: crash risk up north, closed passes, and damage to flatbed loads. There's no rain, fog or summer storm.`,
        `There are no low bridges, weight limits or truck-route restrictions. Every road on the map is open to every truck.`,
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
