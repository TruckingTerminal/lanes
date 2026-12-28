import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, mph, num, p, pct, perMile, table, term, timeline } from "../../kit.js";

/** Z7. Daily and weekly limits, breaks, restarts, ELDs and teams; and the hours LANES keeps. */
export default (cfg: EconomyConfig) => {
  const hos = cfg.hos;
  const team = cfg.safety.hos.teamHours;
  const f = cfg.fatigue;
  const hl = cfg.safety.hotLoads;
  const park = cfg.businesses.parking;
  // How long a run takes from the first turn of the wheel to arrival, with a shift of `limit` driving hours, a rest of
  // hos.restHours between shifts, a break once a shift past breakAfterHours and a fuel stop every stopEveryMi.
  const elapsed = (miles: number, limit: number) => {
    const drive = miles / hos.avgMph;
    const shifts = Math.ceil(drive / limit);
    const rest = hos.restHours > 0 ? hos.restHours : hos.dutyDayHours - limit;
    let breaks = 0;
    for (let s = 0; s < shifts; s++) {
      const h = Math.min(limit, drive - s * limit);
      if (hos.breakMinutes > 0 && h > hos.breakAfterHours) breaks++;
    }
    const fuel = cfg.fuel.stopEveryMi > 0 ? Math.floor(miles / cfg.fuel.stopEveryMi) * (cfg.fuel.stopMinutes / 60) : 0;
    return { drive, shifts, total: drive + (shifts - 1) * rest + breaks * (hos.breakMinutes / 60) + fuel, breaks, fuel };
  };
  const MI = 1_200;
  const solo = elapsed(MI, hos.drivingHoursPerDay);
  const duo = elapsed(MI, team);
  const dayMi = hos.drivingHoursPerDay * hos.avgMph;
  const soloPay = cfg.labor.driver.payPerMile[0] + (cfg.labor.driver.payPerMile[1] - cfg.labor.driver.payPerMile[0]) / 2;
  const teamPay = 2 * cfg.labor.driver.teamPayShare * soloPay;
  return article({
    id: "hours-of-service",
    section: "from-zero",
    title: "Hours of service",
    summary: "How long a truck driver can legally drive: daily and weekly limits, breaks, restarts, electronic logs and teams, and the clock LANES keeps for every truck.",
    level: "basics",
    body: [
      p(`A truck can run all day and all night. A driver can't. Tired drivers crash, and a crashed truck is the worst thing on the road, so the law sets how long a driver can drive before resting. Those rules are the ${term("hours-of-service", "hours of service")}, and they quietly shape everything in trucking: how far a load can go in a day, which deadlines are possible, and why two drivers in one truck are worth paying for.`),
      fromZero(
        [
          p(`If you've ever driven eight hours straight on a road trip, you know the feeling around hour six: the white lines start to hum. Professional drivers do that every day, for weeks. The rules are there so the hum never wins.`),
        ],
        "The hum of the white lines",
      ),
      h2("The real rules, in short"),
      p(`These are the main rules for a truck carrying freight in the United States. Other countries have their own, built on the same ideas.`),
      list([
        `<b>The daily driving limit:</b> up to eleven hours of driving after ten hours off duty in a row.`,
        `<b>The duty window:</b> once a driver comes on duty, they can't drive after the fourteenth hour, even if they spent part of that time waiting at docks.`,
        `<b>The ${term("break", "break")}:</b> a half hour away from the wheel after eight hours of driving.`,
        `<b>The weekly limit:</b> no driving after sixty hours on duty in seven days, or seventy in eight, depending on the carrier.`,
        `<b>The ${term("restart")}:</b> thirty-four hours off duty in a row sets the weekly clock back to zero.`,
        `<b>The sleeper berth:</b> the bed in the back of the cab, and rules that let a driver split the ten hours off into two rests.`,
      ]),
      h3("Electronic logs"),
      p(`Drivers used to keep their hours on a paper logbook, and paper is easy to bend. Today most trucks must carry an ${term("eld", "electronic logging device")} wired to the engine: it records when the truck moves, and the driver can't quietly edit it. Inspectors read it at the roadside.`),
      h2("The clock in LANES"),
      p(`LANES keeps a driver's clock for every truck, and it follows the real rules closely, with one big simplification: there is no fourteen-hour window. Time at the docks counts as on duty but not driving, and it doesn't use up the day's driving hours.`),
      table(
        ["Rule", "In LANES"],
        [
          ["Driving per day", `${hours(hos.drivingHoursPerDay)}${hos.restHours > 0 ? `; the hours come back ${hours(hos.restHours)} after the truck last drove` : `, in a ${hours(hos.dutyDayHours)} duty day from when the truck first rolls`}`],
          ...(hos.breakMinutes > 0 ? [["The break", `${num(hos.breakMinutes)} minutes after ${hours(hos.breakAfterHours)} of driving in a shift`]] : []),
          ...(hos.cycleHours > 0 ? [["The week", `${hours(hos.cycleHours)} of driving since the last restart; ${hours(hos.restartHours)} in a row without driving restarts it`]] : []),
          ["A team", `${hours(team)} of driving per day${hos.cycleHours > 0 ? `, and twice the weekly hours` : ""}`],
          ...(cfg.fuel.stopEveryMi > 0 ? [["Fuel stops", `${num(cfg.fuel.stopMinutes)} minutes every ${mi(cfg.fuel.stopEveryMi)}, on duty, not driving`]] : []),
          ["At the docks", `Loading and unloading take ${hours(cfg.dwell.loadMinutes[0] / 60)} to ${hours(cfg.dwell.loadMinutes[1] / 60)} each, on duty, not driving`],
        ],
      ),
      p(`At a standard pace of ${mph(hos.avgMph)}, a full driving day is about ${mi(dayMi)}. On the road, each route has its own speed: faster on interstates and slower on two-lane highways (${link("roads-and-weather", "roads and weather")}). When the hours run out, the truck stops for the night${park.stopInTown ? `. It parks at a truck stop with room, or on the shoulder if there isn't one within reach, and a patrol can give it a ${fd(park.shoulderFineFd)} ticket there. ${park.townByDefault === true ? "In a new company, trucks are set to sleep in towns instead. That's a switch on your dispatcher's card" : "You can have it sleep in towns instead with a switch on your dispatcher's card"}` : ""}.`),
      h3("Tired drivers"),
      p(`LANES also tracks fatigue. A day with more than ${hours(f.longDayHours)} at the wheel builds it up, and each long day in a row adds a little more. Weeks on the road build it up too: after ${num(f.roadDays)} days away, it climbs every day. Taking ${num(f.resetDays)} days off at home clears it. A tired driver is slower and more likely to crash, and their mood suffers. ${link("drivers-and-dispatchers", "Drivers and dispatchers")} has the rest.`),
      h3("Where a truck sleeps"),
      p(`A real driver spends the night in the sleeper berth, parked at a truck stop if there's a space, at a rest area, or anywhere else that's legal. There's famously never enough truck parking. Where a truck sleeps matters in LANES too. A truck stop costs a little and is the safest place. The shoulder is free until a patrol writes a ticket. And a loaded truck parked for the night is just what cargo thieves look for, more in some places than in others (${link("cargo-theft-today", "cargo theft today")}).`),
      h2("Teams"),
      p(`A ${term("team")} is two drivers in one truck: one drives while the other sleeps in the berth. The truck keeps rolling, so long runs finish in far less time. Teams cost more, since you're paying two people, so they make sense for long, urgent freight.`),
      p(`In LANES a team truck gets ${hours(team)} of driving a day. Each of its drivers earns ${pct(cfg.labor.driver.teamPayShare)} of their own rate on every mile the truck runs, so per mile the pair costs ${pct(2 * cfg.labor.driver.teamPayShare)} of what one driver does. Teams are how you haul ${term("hot-load", "hot loads")} legally. A hot load's deadline assumes ${hours(hl.hoursPerDay)} of driving a day, which a solo driver can't do, and it pays ${num(hl.premium[0], 1)} to ${num(hl.premium[1], 1)} times the usual rate for that.`),
      example({
        title: `A ${mi(MI)} run, solo and team`,
        lines: [
          { say: `Driving time at ${mph(hos.avgMph)}`, fig: hours(solo.drive, 1) },
          { say: `Solo: ${num(solo.shifts)} shifts, ${num(solo.shifts - 1)} rests, ${num(solo.breaks)} breaks${solo.fuel > 0 ? ", fuel stops" : ""}`, fig: hours(solo.total, 1) },
          { say: `Team: ${num(duo.shifts)} shift${duo.shifts === 1 ? "" : "s"}, ${num(duo.shifts - 1)} rest${duo.shifts - 1 === 1 ? "" : "s"}, ${num(duo.breaks)} break${duo.breaks === 1 ? "" : "s"}${duo.fuel > 0 ? ", fuel stops" : ""}`, fig: hours(duo.total, 1) },
        ],
        result: { say: "Time the team saves", fig: hours(solo.total - duo.total, 1), op: "=" },
        note: `At a middle-of-the-road rate, driver pay is ${perMile(soloPay)} solo and ${perMile(teamPay)} for the team. This leaves out docks, traffic and weather.`,
      }),
      bars(
        [
          { label: "Solo", value: solo.total, tone: "plain", text: hours(solo.total, 1) },
          { label: "Team", value: duo.total, tone: "good", text: hours(duo.total, 1) },
        ],
        { caption: `Hours from the first turn of the wheel to arrival, ${mi(MI)}.` },
      ),
      timeline(
        [
          { at: 0, label: "Rolls" },
          { at: Math.min(hos.drivingHoursPerDay, solo.drive), label: "Hours out: rest", tone: "warn" },
          ...(solo.shifts > 1 ? [{ at: hos.drivingHoursPerDay + (hos.restHours > 0 ? hos.restHours : hos.dutyDayHours - hos.drivingHoursPerDay), label: "Rolls again" }] : []),
          { at: solo.total, label: "Arrives", tone: "good" as const },
        ],
        { from: 0, to: Math.ceil(solo.total), unit: (h) => hours(h), caption: "The solo driver's run, hour by hour." },
      ),
      h2("Hours and deadlines"),
      p(`Shippers know the rules when they set deadlines. In LANES, a load's <b>Deliver by</b> is counted from the time its pickup window closes. It allows a full day for each day of legal driving the trip needs, plus some hours of slack that depend on the commodity (${link("delivery-windows", "delivery windows")}). So a solo driver who picks up on time and drives the legal day can usually make the deadline with time to spare. What eats the slack is everything else: a late start, a long empty run to the pickup, a dock that keeps the truck waiting, a breakdown, a driver who's low on weekly hours.`),
      p(`Here's a rough way to size up a load: divide its miles by about ${mi(dayMi)} to get its driving days, and add a night's rest between them. Then ask whether your driver has those hours, today and this week.`),
      h2("Running over the hours"),
      p(`In real life some carriers push drivers past the limits and fake the logs. It's illegal, it's dangerous, and inspectors look for it. LANES lets a company choose how it runs, and the consequences follow: inspections that find bent logs, fines, a worse safety record, unhappy drivers and more crashes. ${link("how-you-run", "How you run")} has the details; the short version is that it's never as cheap as it looks.`),
      inLanes({ screen: "Truck tab", control: "a truck's card" }, [
        p(`Each truck shows its driver's hours left as a bar${hos.cycleHours > 0 ? " (the day's or the week's, whichever runs out first)" : ""}, or when they come back if the driver is resting. A load's sheet works out whether your truck can make its pickup and its <b>Deliver by</b> within the legal hours.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Hours are the truck's real budget.</b> Empty miles spend the same hours as paid ones.`,
        `<b>A deadline is a number of driving days.</b> Divide the miles by a day's driving and add the rests before you book.`,
        `<b>Teams are a tool, not a habit.</b> They pay on long, urgent loads and cost you on short ones.`,
      ]),
      h2("Common mistakes"),
      list([
        `Booking a load that needs more driving than the hours allow before its Deliver by.`,
        `Forgetting the weekly clock: a driver who's run hard all week may have to stop for a restart at the worst moment.`,
        `Keeping a driver out for weeks without home time. Tired drivers are slow, unhappy and crash more.`,
      ]),
      julia(`The rules are there so everyone gets home. I find that a very good reason to follow them, and the fines are a second one.`),
      h2("In LANES"),
      list([
        `<b>Kept:</b> the daily driving limit after a long rest, the break, the weekly limit and its restart, team trucks, stopping for the night when the hours run out, and fatigue.`,
        `<b>Simplified:</b> no fourteen-hour window and no split sleeper-berth rests; the game keeps every log for you, like an electronic logging device.`,
        `<b>Read next:</b> ${link("trucks-and-trailers", "trucks and trailers")}, then ${link("hours-and-nights", "hours and nights")} and ${link("hot-loads-and-teams", "hot loads and teams")}.`,
      ]),
    ],
  });
};
