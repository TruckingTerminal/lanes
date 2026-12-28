import type { EconomyConfig } from "@lanes/config";
import { article, example, fd, flow, fromZero, h2, h3, hours, inLanes, julia, link, list, mph, num, p, pct, table, term } from "../../kit.js";

/** L2: weigh stations, police stops, the three levels, what an inspection finds and out-of-service orders (engine safety.ts; config safety.enforcement). */
export default (cfg: EconomyConfig) => {
  const sf = cfg.safety;
  const e = sf.enforcement;
  const pull = e.pullIn;
  const rv = sf.review;
  const m = cfg.labor.managers;
  const range = (r: readonly [number, number]) => `${fd(r[0])} to ${fd(r[1])}`;
  const scaled = e.fineEarnedMult > 0;
  const earned = (what: string) => (scaled ? `, or ${num(e.fineEarnedMult)} times what ${what} earned if that's more` : "");
  // The worked example: a truck with two defects at a level 1 or 2 inspection.
  const found = 2;
  return article({
    id: "inspections",
    section: "safety",
    title: "Weigh stations and inspections",
    summary: "Where your trucks get inspected, how often, what an inspector checks, and what an out-of-service order means.",
    level: "game",
    body: [
      p(`Inspections are part of every trucking day. A legal truck with its defects fixed rolls in, gets looked over, and rolls out with a clean inspection on its record, which actually helps. The rest of this article covers what happens when something turns up.`),
      fromZero(
        [
          p(`The big freight highways have scale houses, where trucks are weighed and, now and then, waved into a bay for a closer look. Many carriers use systems that let a truck with a good record bypass the scale, so the trucks pulled in are often the ones with something on file. Police can also stop a truck anywhere and inspect it on the side of the road.`),
          p(`Inspections come in levels. The fullest one checks the driver and the whole vehicle. A walk-around checks the driver's papers and whatever the inspector can see without going under the truck. The lightest one only looks at the driver and their papers. If there's a serious problem, the inspector writes an out-of-service order on the spot, and the truck or the driver can't go anywhere until it's fixed.`),
        ],
        "The scale house",
      ),

      h2("Where it happens"),
      h3("Weigh stations"),
      p(`Weigh stations are on the main interstate routes, close to where they are in real life, and a truck passes the ones on its route. A station is open ${pct(e.stationOpen)} of the time. When it's open, your record decides how often you're pulled in:`),
      table(
        ["Your record", "Pulled in"],
        [
          ["Clean", pct(pull.clean)],
          ["An open alert", pct(pull.alert)],
          ["Rated conditional", pct(pull.conditional)],
          ["Rated unsatisfactory", pct(pull.unsatisfactory)],
          [`An authority under ${num(rv.newEntrantDay)} days old`, `at least ${pct(pull.newEntrant)}`],
        ],
      ),
      p(`Every truck that's pulled in is weighed, and ${pct(e.inspectShare)} of them are inspected.${m.enabled ? ` An ${link("managers", "operations manager")} keeps the paperwork straight and cuts pull-ins by up to ${pct(1 - m.ops.pullInMult)}.` : ""}`),
      flow(
        [
          { label: "Open station", sub: pct(e.stationOpen) },
          { label: "Pulled in", sub: "by your record", via: "if called" },
          { label: "Inspected", sub: pct(e.inspectShare), via: "then" },
        ],
        { caption: "Most open scales wave a clean carrier through." },
      ),
      h3("Police stops"),
      p(`Police stop trucks out on the road, too. They rarely stop a legal truck, but they stop one ${num(e.fastStopMult, 1)} times as often if it's doing ${mph(sf.speed.fastMph)}. A speeding truck that's stopped gets a ticket ${pct(e.speedingTicket)} of the time. Some stops end in an inspection of the driver and logs.`),

      h2("The three levels"),
      table(
        ["Level", "What it checks", "Share at a scale"],
        [
          ["1, full", "The driver, the logs and the whole truck", pct(e.levels[0])],
          ["2, walk-around", "The truck", pct(e.levels[1])],
          ["3, driver", "The driver and the logs", pct(e.levels[2])],
        ],
        "A real walk-around looks at the driver's papers too. In LANES, it only checks the truck.",
      ),

      h2("What an inspector can find"),
      table(
        ["Finding", "Record", "Fine", "Out of service"],
        [
          ["Driving past the legal hours today", `${num(e.points.hos)} + ${num(e.points.falseLog)} hours points`, `${range(e.fines.hosOos)}${earned("the extra hours")}`, `The driver rests ${hours(e.oosHours.hos)}`],
          ["A falsified log", `${num(e.points.falseLog)} hours points`, `${range(e.fines.falseLog)}${earned("that day's extra hours")}`, "No"],
          ["A vehicle defect", `${num(e.points.defect)} maintenance points each`, `${range(e.fines.defect)} each`, `Sometimes: repaired on the spot, ${range(e.oosRepairFd)} a defect, and ${num(e.oosHours.defect[0])} to ${hours(e.oosHours.defect[1])} lost`],
          ["Speeding (police)", `${num(e.points.speeding)} unsafe-driving points`, `${range(e.fines.speeding)}${earned("the speed")}`, "No"],
        ],
        "The FD you pay in fines leaves the economy for good.",
      ),
      p(`Each violation goes on your ${link("safety-record", "safety record")}, and on the driver's own record too. Any company can see a driver's record before hiring them.`),
      h3("Out of service", "out-of-service"),
      p(`An ${term("out-of-service")} order stops the truck right where it is until the problem is fixed. A driver who's over the hours limit has to rest. A truck with a dangerous defect gets a mobile mechanic, at roadside prices. The load's deadline doesn't move in the meantime, so a long stop can make a delivery late (${link("delivery-windows")}). In real life, a driver over the limit is parked for a full rest. LANES parks them for ${hours(e.oosHours.hos)}.`),
      example({
        title: `A truck rolls into a level ${e.levels.length > 1 ? "2" : "1"} inspection with ${num(found)} defects`,
        lines: [
          { say: `Fines, if the inspector finds both`, fig: `${fd(found * e.fines.defect[0])} to ${fd(found * e.fines.defect[1])}` },
          { say: `Points on vehicle maintenance`, fig: num(found * e.points.defect) },
          { say: `If it's put out of service: the roadside repair`, fig: `${fd(found * e.oosRepairFd[0])} to ${fd(found * e.oosRepairFd[1])}` },
          { say: `…and the hours lost`, fig: `${num(e.oosHours.defect[0])} to ${hours(e.oosHours.defect[1])}` },
        ],
        result: { say: `The same ${num(found)} defects fixed at home first`, fig: fd(found * sf.maintenance.fixFdPerDefect), op: "=" },
        note: `If you fix them first, you know what it costs, and you don't get any points or lose any hours.`,
      }),
      julia(`Inspectors aren't the enemy. They're the reason the truck in the next lane has brakes.`),

      inLanes({ screen: "Truck tab", control: "a truck › Fix defects" }, [
        p(`A truck's defects show on its card. When the truck is stopped, there's a button to fix them for ${fd(sf.maintenance.fixFdPerDefect)} each. After every inspection, clean or not, you get a notice that names the truck, the level and the place. Your totals (fines and tickets paid, out-of-service orders) are on More › Company › Safety and authority.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Clean inspections are worth having.</b> Each one thins out old points on your record.`,
        `<b>New companies get looked at more.</b> For its first ${num(rv.newEntrantDay)} days, a company is pulled in more often, so that's when fixing defects early pays off the most.`,
        `<b>Your record decides how often you're stopped.</b> A clean carrier is waved through most scales. With a poor rating, you're in a bay most of the time, and every stop costs hours.`,
      ]),
      h2("Common mistakes"),
      list([
        `Running a truck with known defects "until the next stop at home".`,
        `Forgetting that an out-of-service order and a delivery deadline run on the same clock.`,
      ]),
      p(`Before this: ${link("safety-record")}. After it: ${link("reviews-and-ratings")}.`),
    ],
  });
};
