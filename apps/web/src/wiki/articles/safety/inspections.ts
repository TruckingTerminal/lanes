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
      p(`Inspections are part of every trucking day. A legal truck with its defects fixed rolls in, gets looked over, and rolls out with a clean inspection on its record, which actually helps. The rest of this article is what happens when something turns up.`),
      fromZero(
        [
          p(`Along the big freight highways stand scale houses where trucks are weighed and, now and then, waved into a bay for a closer look. Many carriers use systems that let a truck with a good record bypass the scale, so the trucks pulled in are often the ones with something on file. Police can also stop a truck anywhere and inspect it at the roadside.`),
          p(`Inspections come in levels, from a full check of driver and vehicle, through a walk-around that checks the driver's papers and what can be seen of the truck without going under it, down to a look at just the driver and their papers. A serious problem gets an out-of-service order on the spot: the truck or the driver goes nowhere until it's put right.`),
        ],
        "The scale house",
      ),

      h2("Where it happens"),
      h3("Weigh stations"),
      p(`Weigh stations sit on the main interstate corridors at about their real places, and a truck passes the ones on its route. A station is open ${pct(e.stationOpen)} of the time. When it's open, whether you're pulled in depends on your record:`),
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
      p(`A truck pulled in is weighed, and ${pct(e.inspectShare)} of those are inspected.${m.enabled ? ` An ${link("managers", "operations manager")} keeps the paperwork straight and cuts pull-ins by up to ${pct(1 - m.ops.pullInMult)}.` : ""}`),
      flow(
        [
          { label: "Open station", sub: pct(e.stationOpen) },
          { label: "Pulled in", sub: "by your record", via: "if called" },
          { label: "Inspected", sub: pct(e.inspectShare), via: "then" },
        ],
        { caption: "Most open scales wave a clean carrier through." },
      ),
      h3("Police stops"),
      p(`Police stop trucks out on the road too: rarely for a legal truck, and ${num(e.fastStopMult, 1)} times as often for one doing ${mph(sf.speed.fastMph)}. A speeding truck that's stopped gets a ticket ${pct(e.speedingTicket)} of the time. Some stops end in an inspection of the driver and logs.`),

      h2("The three levels"),
      table(
        ["Level", "What it checks", "Share at a scale"],
        [
          ["1, full", "The driver, the logs and the whole truck", pct(e.levels[0])],
          ["2, walk-around", "The truck", pct(e.levels[1])],
          ["3, driver", "The driver and the logs", pct(e.levels[2])],
        ],
        "A real walk-around looks at the driver's papers too; in LANES it checks only the truck.",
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
        "Fines are a sink: the FD is gone from the economy.",
      ),
      p(`Each violation goes on your ${link("safety-record")}, and on the driver's own record too, which any company sees before hiring them.`),
      h3("Out of service", "out-of-service"),
      p(`An ${term("out-of-service")} order stops the truck where it stands until it's sorted: a driver over hours rests, a truck with a dangerous defect gets a mobile mechanic at roadside prices. The load's deadline doesn't move meanwhile, so a long stop can make a delivery late (${link("delivery-windows")}). Real enforcement parks an over-hours driver for a full rest; LANES parks them for ${hours(e.oosHours.hos)}.`),
      example({
        title: `A truck rolls into a level ${e.levels.length > 1 ? "2" : "1"} inspection with ${num(found)} defects`,
        lines: [
          { say: `Fines, if the inspector finds both`, fig: `${fd(found * e.fines.defect[0])} to ${fd(found * e.fines.defect[1])}` },
          { say: `Points on vehicle maintenance`, fig: num(found * e.points.defect) },
          { say: `If it's put out of service: the roadside repair`, fig: `${fd(found * e.oosRepairFd[0])} to ${fd(found * e.oosRepairFd[1])}` },
          { say: `…and the hours lost`, fig: `${num(e.oosHours.defect[0])} to ${hours(e.oosHours.defect[1])}` },
        ],
        result: { say: `The same ${num(found)} defects fixed at home first`, fig: fd(found * sf.maintenance.fixFdPerDefect), op: "=" },
        note: `Fixing them first costs a known sum, no points and no lost hours.`,
      }),
      julia(`Inspectors aren't the enemy. They're the reason the truck in the next lane has brakes.`),

      inLanes({ screen: "Truck tab", control: "a truck › Fix defects" }, [
        p(`A truck's defects show on its card, with the button to fix them at ${fd(sf.maintenance.fixFdPerDefect)} each while it stands. Every inspection, clean or not, arrives as a notice that names the truck, the level and the place. Your totals (fines and tickets paid, out-of-service orders) are on More › Company › Safety and authority.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Clean inspections are worth having.</b> Each one thins out old points on your record.`,
        `<b>A new authority gets looked at.</b> For its first ${num(rv.newEntrantDay)} days a company is pulled in more, so its first months are when fixing defects early pays best.`,
        `<b>Your record sets the traffic.</b> A clean carrier is waved through most scales; a poor rating means a bay most of the time, and every stop costs hours.`,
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
