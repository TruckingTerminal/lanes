import type { EconomyConfig } from "@lanes/config";
import { article, days, fd, h2, inLanes, julia, link, list, num, p, steps, term } from "../../kit.js";

/** P6: what auto-staff seats, hires and lets go, and what it leaves to you (engine labor.ts autoStaff, autoManagers; config guard, labor). */
export default (cfg: EconomyConfig) => {
  const g = cfg.guard;
  const lab = cfg.labor;
  const m = lab.managers;
  const bus = lab.busHome.enabled && lab.truckLessHomeByHub;
  const busTo = bus && lab.busToTruck.enabled;
  const evenSpans = lab.dispatcher.span[0] === lab.dispatcher.span[1];
  // The lowest ask: market pay at the lowest skill × the lowest personal premium (world.ts askingPay).
  const weekDriver = lab.driver.payPerMile[0] * lab.pool.personal[0] * lab.hiring.milesPerWeek;
  return article({
    id: "auto-staff",
    section: "staff",
    title: "Auto-staff",
    summary: "What the auto-staff switch does each day for you, what it costs, and what it always leaves to you.",
    level: "game",
    body: [
      p(`${term("auto-staff", "Auto-staff")} is a switch that keeps your seats filled. ${g.autoStaffDefault ? "It's on when you start; turn it off to do it all by hand." : "It's off when you start: staffing is yours until you turn it on."} Once a day, with it on, it works through a short list.`),
      h2("What it does each day"),
      steps([
        `<b>Seats your idle drivers</b> on trucks that need one${bus ? `, each where they stand: a driver who stepped off in another city isn't seated across the map` : ""}.`,
        ...(busTo ? [`<b>Sends a driver with no truck by bus</b> to an empty truck of yours, the nearest within ${days(lab.busToTruck.maxDays)}' ride, before it hires anyone new.`] : []),
        `<b>Hires a driver</b> from the pool for any seat still empty on a truck that's on the road (parked trucks wait). It picks the best value: what they ask, against roughly what their skill saves in fuel and repairs.`,
        `<b>Hires a dispatcher</b> when your fleet outgrows your dispatch team's span, and <b>lets one go</b> when the fleet shrinks and the team no longer needs them (the least skilled first).`,
        ...(m.enabled
          ? [
              `<b>Hires the managers your fleet must have</b>: an operations manager past ${num(m.ops.requiredAbove)} trucks and a maintenance manager past ${num(m.maint.requiredAbove)}${m.roles ? `, and the optional roles once the fleet is big enough for each` : ""}, best value first, and only while your cash covers several weeks of their pay. It lets go a must-have manager once the fleet has shrunk well below the line${m.roles ? ", and an optional one whenever the fleet is under the size it hires that role at" : ""}.`,
            ]
          : []),
      ]),
      ...(g.hireCoverWeeks > 0
        ? [
            p(`<b>The cash guard.</b> It hires a driver or a dispatcher only while your cash covers ${num(g.hireCoverWeeks)} weeks of the new wages, summed over the day's hires. A driver's week is their ask over ${num(lab.hiring.milesPerWeek)} miles: even the cheapest rookie is about ${fd(weekDriver)} a week before the wage index. When it holds a hire back, the Staff page says which one, why in figures, and what would let it go ahead.`),
          ]
        : []),
      h2("What it never does"),
      list([
        `Give a raise, match an offer or hire someone away from another company. Those are yours (${link("hiring-and-keeping")}).`,
        `Pick the sharpest dispatcher. It hires the cheapest one for the trucks they run${evenSpans ? `; every dispatcher here runs ${num(lab.dispatcher.span[0])} trucks, so that's simply the lowest ask, usually a less skilled one` : ""}. If you want a good one, choose them yourself.`,
        `Ask before it spends. A hire costs a wage every week from the day it's made.`,
      ]),
      ...(lab.seatPaidDrivers
        ? [p(`<b>With it off</b>, one rule still runs: a hired driver with no truck takes an empty one where they stand each day, rather than sit on pay. A truck you parked stays parked until you restart it.`)]
        : []),
      inLanes({ screen: "More › Staff", control: "Dispatch fold › Auto-staff" }, [
        p(`The tick box at the foot of Staff, inside the <b>Dispatch</b> fold, beside your team's span and skill. The fold's summary line says whether it's on.`),
      ]),
      h2("On or off?"),
      list([
        `<b>On</b> suits a fleet that's growing fast or an owner who'd rather watch the board. Seats never sit empty for long, and a truck past a manager line gets its manager.`,
        `<b>Off</b> suits an owner who wants to choose people: the skilled dispatcher, the driver with the clean record, the manager hired a week early.`,
        `Mixing works: hire the people you care about by hand, and leave auto-staff to fill the rest.`,
      ]),
      julia(`Auto-staff is a fine office temp. It fills the chair. It won't notice the chair is wobbly.`),
      h2("Common mistakes"),
      list([
        `Hiring a manager early by hand with auto-staff on: it lets go a manager the fleet doesn't need yet.`,
        `Leaving it on with thin cash${g.hireCoverWeeks > 0 ? ": the guard stops new hires, and a seat sits empty" : ""}.`,
        `Expecting it to keep people: nobody gets a raise from it.`,
      ]),
      p(`Before this: ${link("hiring-and-keeping")}. For the whole people side of a growing company, ${link("running-a-big-fleet")}.`),
    ],
  });
};
