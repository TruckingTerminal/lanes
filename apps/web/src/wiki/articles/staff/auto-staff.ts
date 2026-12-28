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
      p(`${term("auto-staff", "Auto-staff")} is a switch that keeps your seats filled. ${g.autoStaffDefault ? "It's on when you start. Turn it off if you'd rather do it all by hand." : "It's off when you start, so staffing is up to you until you turn it on."} While it's on, it works through a short list once a day.`),
      h2("What it does each day"),
      steps([
        `<b>Puts your idle drivers</b> in trucks that need one${bus ? `, but only if the driver and the truck are in the same city` : ""}.`,
        ...(busTo ? [`<b>Sends a driver by bus</b> to an empty truck of yours in another city, before it hires anyone new. It picks the nearest driver who has no truck, and the ride can't take more than ${days(lab.busToTruck.maxDays)}.`] : []),
        `<b>Hires a driver</b> from the pool for any seat still empty on a truck that's on the road (parked trucks wait). It picks the best value by comparing what each driver asks for with roughly what their skill saves you in fuel and repairs.`,
        `<b>Hires a dispatcher</b> when your fleet outgrows your dispatch team's span, the number of trucks the team can run. It <b>lets one go</b> when the fleet shrinks and the team doesn't need them anymore (the least skilled first).`,
        ...(m.enabled
          ? [
              `<b>Hires the managers your fleet must have</b>: an operations manager when you have more than ${num(m.ops.requiredAbove)} trucks and a maintenance manager when you have more than ${num(m.maint.requiredAbove)}.${m.roles ? ` It also hires for the optional roles once the fleet is big enough for each.` : ""} It picks the best value first, and it only hires while your cash covers several weeks of their pay. It lets a must-have manager go once the fleet has shrunk well below that size${m.roles ? ", and an optional one whenever the fleet is under the size it hires that role at" : ""}.`,
            ]
          : []),
      ]),
      ...(g.hireCoverWeeks > 0
        ? [
            p(`<b>The cash guard.</b> It only hires a driver or a dispatcher while your cash covers ${num(g.hireCoverWeeks)} weeks of the new wages, counting everyone it hires that day. A driver's weekly wage is what they ask for times ${num(lab.hiring.milesPerWeek)} miles, so even the cheapest rookie is about ${fd(weekDriver)} a week before the wage index. When it holds off on a hire, the Staff page tells you which one, shows you the figures behind it, and says what would let it go ahead.`),
          ]
        : []),
      h2("What it never does"),
      list([
        `Give a raise, match an offer or hire someone away from another company. Those are up to you (${link("hiring-and-keeping")}).`,
        `Pick the sharpest dispatcher. It hires the one who costs the least for the number of trucks they can run${evenSpans ? `. Every dispatcher here runs ${num(lab.dispatcher.span[0])} trucks, so that's just the one who asks for the least, usually someone less skilled` : ""}. If you want a good one, choose them yourself.`,
        `Ask before it spends. You pay a wage every week from the day someone is hired.`,
      ]),
      ...(lab.seatPaidDrivers
        ? [p(`<b>When it's off</b>, one rule still runs. Each day, a hired driver with no truck takes an empty one in the city where they are, so they aren't sitting around on your payroll. A truck you parked stays parked until you restart it.`)]
        : []),
      inLanes({ screen: "More › Staff", control: "Dispatch › Auto-staff" }, [
        p(`The checkbox is at the bottom of Staff, in the <b>Dispatch</b> section, next to your team's span and skill. The section's summary line tells you if it's on.`),
      ]),
      h2("On or off?"),
      list([
        `<b>On</b> works well if your fleet is growing fast or you'd rather watch the board. Seats never sit empty for long, and when your fleet gets big enough to need a manager, it gets one.`,
        `<b>Off</b> works well if you want to choose your people yourself: the skilled dispatcher, the driver with the clean record, the manager hired a week early.`,
        `You can also mix the two. Hire the people you care about by hand, and let auto-staff fill the rest.`,
      ]),
      julia(`Auto-staff is a fine office temp. It fills the chair. It won't notice the chair is wobbly.`),
      h2("Common mistakes"),
      list([
        `Hiring a manager early by hand while auto-staff is on. It lets go of a manager the fleet doesn't need yet.`,
        `Leaving it on when you're short on cash${g.hireCoverWeeks > 0 ? ". The guard stops new hires, and a seat sits empty" : ""}.`,
        `Expecting it to keep people from leaving. It never gives anyone a raise.`,
      ]),
      p(`Before this: ${link("hiring-and-keeping")}. For everything about people in a growing company, see ${link("running-a-big-fleet")}.`),
    ],
  });
};
