import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, fromZero, gal, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * O2, hours and nights (outline: E trips, sites; C hos, businesses.parking; P Fleet HoursGauge). Written to the engine as it
 * runs (trips.ts drivingMinutesLeft, dutyResetAt, cycleLimitMin, moveTrucks; safety.ts legalDrivingMin; sites.ts planNight,
 * parkForTheNight), not to the Guide's hours page, which still tells the older 24-hour duty day.
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.hos;
  const park = cfg.businesses.parking;
  const t = cfg.theft;
  const idle = cfg.costs.idleFuelGalPerDay;
  const stopMult = cfg.businesses.kinds.truckStop.idleFuelMult;
  const fuel = cfg.fuel.baseFd;
  const team = cfg.safety.hos.teamHours;
  const ops = cfg.equipmentOps;
  const teamWeek = (k.cycleHours * 2) / team; // days a team runs flat out before its weekly clock is out
  const soloWeek = k.cycleHours / k.drivingHoursPerDay;
  return article({
    id: "hours-and-nights",
    section: "trucks",
    title: "Hours and nights",
    summary: "How many hours a driver may drive, when the hours come back, what a team changes, and where a truck sleeps.",
    level: "game",
    body: [
      p(`A truck doesn't get tired; its driver does. So the law limits the driving, and every plan in LANES runs on that limit. This article is the clock behind every ETA you see: how long a driver may drive, when the hours come back, and where the truck spends the night.`),
      fromZero(
        [
          p(`In the United States, truck drivers work under the ${term("hours-of-service")} rules. In short: a driver may drive up to eleven hours in a shift, must take a half-hour break after eight hours of driving, and must then be off duty for ten hours in a row. A weekly limit caps the total, and a long rest of thirty-four hours resets it. The hours are recorded electronically, so the limit is real.`),
          p(`The rules shape everything. A load across the country isn't a two-day job because the truck is slow; it's because the driver has to sleep.`),
        ],
        "Hours of service",
      ),

      h2("A driver's day in LANES"),
      table(
        ["Rule", "In LANES"],
        [
          [`Driving a shift`, `Up to ${hours(k.drivingHoursPerDay)} of driving, empty or loaded.`],
          [`The break`, `${num(k.breakMinutes)} minutes once a shift's driving reaches ${hours(k.breakAfterHours)}, if there's still road to drive.`],
          [`The rest`, `The hours come back ${hours(k.restHours)} after the truck last moved.`],
          [`The week`, `${hours(k.cycleHours)} of driving in all, then the driver stops until ${hours(k.restartHours)} have passed without driving (the <b>restart</b>), which gives the week back.`],
          [`Fuel`, `A ${num(cfg.fuel.stopMinutes)}-minute stop every ${mi(cfg.fuel.stopEveryMi)}.`],
        ],
      ),
      p(`At the nominal ${num(k.avgMph)} miles an hour, a shift is about ${mi(k.drivingHoursPerDay * k.avgMph)}. Real roads change that: a mountain grade is slower, a busy interstate is faster. Each driver has a pace of their own too, up to ${pct(cfg.labor.driver.mphRange / 2)} either side of the road's.`),
      p(`A driver who drives a full shift every day runs out of the week after about ${num(Math.floor(soloWeek))} days, then sits for the restart. That's built into every long trip, so it's worth knowing when a driver's week is nearly done.`),
      h3("Where LANES keeps it simpler"),
      list([
        `The real rules count all working time, loading and paperwork included, toward a fourteen-hour window and the weekly limit. LANES counts only driving: the time at a dock, at a break or at a fuel stop costs the truck its hours on the clock, but not its driving hours.`,
        `The rest counts from the last mile driven, so a long wait at a dock counts as rest. In the real world it usually wouldn't.`,
        `The weekly clock runs until a restart rather than over a rolling eight days.`,
      ]),
      julia(`I like the simpler version. Real drivers carry the whole rulebook in their heads; yours only have to carry the load.`),

      h2("Teams"),
      p(`A team truck has two drivers who take turns: one drives while the other sleeps in the berth. Together they may drive ${hours(team)} a day, and their weekly clock is double, ${hours(k.cycleHours * 2)}, about ${num(Math.floor(teamWeek))} days flat out. A team is what makes a ${term("hot-load")} possible; ${link("hot-loads-and-teams")} covers pairing drivers and what it costs.`),

      h2("Where a truck sleeps"),
      p(`When the hours run out the truck has to stop somewhere, and where makes a difference to cost and risk. As the day goes on, the driver looks ahead for the last stop with room that the hours still reach and calls it a night there, a little early if the next one is too far.`),
      table(
        ["Where", "What it costs", "Thieves"],
        [
          [`<b>A truck stop</b>`, `A space at the owner's nightly price. The night's idling burns only ${pct(stopMult)} of the usual fuel.`, `About ${pct(t.parking.truckStop)} of the usual risk: lit, busy and watched.`],
          [`<b>A rest area</b>`, `Free, but the engine idles all night: about ${gal(idle)} of diesel.`, `The usual risk.`],
          [`<b>A town</b>`, `The same as a rest area.`, `The usual risk.`],
          [`<b>The shoulder</b>`, `Idles all night, and illegal: a patrol comes by about ${pct(park.patrolOdds)} of nights and writes a ${fd(park.shoulderFineFd)} ticket.`, `About ${num(t.parking.shoulder)} times the usual risk.`],
        ],
      ),
      p(`Stops (truck stops and rest areas) sit about every ${mi(cfg.businesses.sites.everyMi)} along the main roads. Each has from ${num(park.spaces[0])} to ${num(park.spaces[1])} spaces, more where the traffic is heavy. A full one is no use, so a busy corridor can leave a truck without a space. A truck stop is a business: the company that owns it sets the nightly price, and its own trucks sleep there free (${link("businesses")}). A truck fitted with an APU, a small generator that heats and cools the cab without the big engine, burns half the idle fuel anywhere (${link("yards-and-upgrades")}).`),
      bars(
        [
          { label: "Truck stop", value: idle * stopMult * fuel, tone: "good", text: `${gal(idle * stopMult)} · ${fd(idle * stopMult * fuel)} + the space` },
          { label: "Rest area or town", value: idle * fuel, text: `${gal(idle)} · ${fd(idle * fuel)}` },
          { label: "Shoulder", value: idle * fuel + park.patrolOdds * park.shoulderFineFd, tone: "bad", text: `${fd(idle * fuel)} + a ${pct(park.patrolOdds)} chance of ${fd(park.shoulderFineFd)}` },
        ],
        { caption: `A night's idle fuel at the base diesel price, before any space price. The shoulder's bar includes the ticket's average.` },
      ),
      p(`A truck broken down on the shoulder is never ticketed: that's where a breakdown leaves it.${ops.enabled ? ` A loaded reefer's cooling unit runs all night wherever it sleeps.` : ""}`),
      h3("Stop in a town at night"),
      p(`One setting changes where a truck sleeps when no stop is in reach. With <b>Stop in a town at night</b> on, a truck that would start a leg it can't finish, with no stop in reach on the way, sleeps where it is, in town. And when its hours run out mid-leg with no stop at hand, it turns off to a town within ${mi(park.stopInTownMaxMi)}; the miles there and back count as driven. With no town that close, it's the shoulder after all. ${park.townByDefault ? "A new company starts with it on." : ""}`),

      h2("A night, in figures"),
      example({
        title: `Five nights on the road`,
        lines: [
          { say: `Five nights at rest areas: ${gal(idle * 5)} of diesel`, fig: fd(idle * 5 * fuel) },
          { say: `Five nights at truck stops: ${gal(idle * stopMult * 5)}, plus five nights' space`, fig: `${fd(idle * stopMult * 5 * fuel)} + spaces` },
          { say: `Five nights on the shoulder: the fuel, plus the tickets on average`, fig: fd(idle * 5 * fuel + 5 * park.patrolOdds * park.shoulderFineFd) },
        ],
        note: `Diesel at its base price of ${num(fuel)} FD a gallon; the real price moves with the market (${link("fuel")}). A truck stop's space price is set by its owner.`,
      }),
      p(`The money is small either way. The risk isn't: a loaded truck on the shoulder is the easiest target thieves get, and a theft is a cargo claim, not a ticket (${link("cargo-theft-today")}).`),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "the truck card's Hours left bar" }, [
        list([
          `<b>"… of ${num(k.drivingHoursPerDay)} h today"</b>: the driving hours left in this shift, or in the week if that's less.`,
          `<b>Resting until …</b>: the driver is off; the time the hours come back.`,
          `<b>At the dock until …</b>: waiting or loading, and the hours it will have when it rolls.`,
          `<b>Week's hours used up: rolls again …</b>: the restart, and when it ends.`,
        ]),
      ]),
      inLanes({ screen: "Truck tab", control: "a loaded truck's card" }, [
        p(`The card names tonight's stop as planned: <b>a truck stop</b> or <b>a rest area</b> near a town, a town, or the shoulder with its ticket named ahead. On the plan of the next three days, stripes are rest.`),
      ]),
      inLanes({ screen: "Truck tab", control: "Your dispatcher › Stop in a town at night" }, [
        p(`The switch sits on the dispatcher's card, just under More rules. It applies to every truck in the company, whether or not the dispatcher bids for you.`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Count the hours, not the miles.</b> A truck with two hours left this shift can't start a ten-hour load today, whatever the map says.`,
        `<b>Watch the week.</b> A driver near the weekly limit will sit for the restart soon. Book a short load, or one that ends near home.`,
        `<b>Leave the town switch on</b> unless you have a reason. The shoulder is cheap until it isn't.`,
        `<b>Loaded and valuable?</b> A truck stop is worth its price.`,
      ]),
      h2("Common mistakes"),
      list([
        `Reading "Hours left" as hours until the load arrives. It's the driving left today.`,
        `Booking a long load for a truck that's about to start its restart.`,
        `Treating a ticket as the cost of the shoulder. The theft risk is the real cost.`,
      ]),
      p(`Some companies run their drivers past the legal limits. LANES lets a company choose how it runs, and that choice has consequences on inspection, in crashes and in the driver's fatigue; ${link("how-you-run")} explains them.`),
      h2("Read next"),
      list([
        `Before this: ${link("a-trip")}. In the real world: ${link("hours-of-service")}.`,
        `After this: ${link("roads-tolls-weather")}, then ${link("hot-loads-and-teams")}.`,
        `Related: ${link("fatigue-and-home")}, ${link("cargo-theft-today")}, ${link("inspections")}.`,
      ]),
    ],
  });
};
