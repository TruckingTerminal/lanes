import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, fromZero, gal, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * O2, hours and nights (outline: E trips, sites; C hos, businesses.parking; P Fleet HoursGauge). Written to the engine as it
 * runs (trips.ts drivingMinutesLeft, dutyResetAt, cycleLimitMin, moveTrucks; safety.ts legalDrivingMin; sites.ts planNight,
 * parkForTheNight).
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
    summary: "How many hours a driver can drive, when the hours come back, what changes with a team, and where a truck sleeps.",
    level: "game",
    body: [
      p(`A truck doesn't get tired, but its driver does. So the law limits driving time, and every plan in LANES runs on that limit. This article is about the clock behind every ETA (arrival time) you see: how long a driver can drive, when the hours come back, and where the truck spends the night.`),
      fromZero(
        [
          p(`In the United States, truck drivers work under the ${term("hours-of-service")} rules. In short, a driver can drive up to eleven hours in a shift, has to take a half-hour break after eight hours of driving, and then has to be off duty for ten hours in a row. A weekly limit caps the total, and a long rest of thirty-four hours resets it. The hours are recorded electronically, so the limit is hard to get around.`),
          p(`These rules shape everything. A load across the country doesn't take days because the truck is slow. It takes days because the driver has to sleep.`),
        ],
        "Hours of service",
      ),

      h2("A driver's day in LANES"),
      table(
        ["Rule", "In LANES"],
        [
          [`Driving a shift`, `Up to ${hours(k.drivingHoursPerDay)} of driving, empty or loaded.`],
          [`The break`, `${num(k.breakMinutes)} minutes, once the driver has driven ${hours(k.breakAfterHours)} in a shift and there's still road ahead.`],
          [`The rest`, `The hours come back ${hours(k.restHours)} after the truck last moved.`],
          [`The week`, `${hours(k.cycleHours)} of driving in all. Then the driver stops until ${hours(k.restartHours)} have passed without driving. That's called the <b>restart</b>, and it gives the driver a fresh week.`],
          [`Fuel`, `A ${num(cfg.fuel.stopMinutes)}-minute stop every ${mi(cfg.fuel.stopEveryMi)}.`],
        ],
      ),
      p(`At an average of ${num(k.avgMph)} miles an hour, a shift covers about ${mi(k.drivingHoursPerDay * k.avgMph)}. Real roads change that: a mountain grade is slower, and a busy interstate is faster. Each driver has their own pace too, up to ${pct(cfg.labor.driver.mphRange / 2)} faster or slower than the road's.`),
      p(`A driver who drives a full shift every day uses up the week in about ${num(Math.floor(soloWeek))} days, then sits for the restart. That's built into every long trip, so it's worth knowing when a driver's week is almost up.`),
      h3("Where LANES keeps it simpler"),
      list([
        `The real rules count all working time, including loading and paperwork, toward a fourteen-hour window and the weekly limit. LANES counts only driving. Time at a dock, on a break or at a fuel stop still takes time on the clock, but it doesn't use up driving hours.`,
        `The rest counts from the last mile driven, so a long wait at a dock counts as rest. In the real world, it usually wouldn't.`,
        `The weekly clock runs until a restart, instead of over a rolling eight days.`,
      ]),
      julia(`I like the simpler version. Real drivers carry the whole rulebook in their heads. Yours only have to carry the load.`),

      h2("Teams"),
      p(`A team truck has two drivers who take turns. One drives while the other sleeps in the berth. Together they can drive ${hours(team)} a day. Their weekly clock is doubled to ${hours(k.cycleHours * 2)}, which is about ${num(Math.floor(teamWeek))} days of driving flat out. A team is what makes a ${term("hot-load")} possible. ${link("hot-loads-and-teams")} covers how to pair drivers and what it costs.`),

      h2("Where a truck sleeps"),
      p(`When the hours run out, the truck has to stop somewhere, and where it stops affects both cost and risk. As the day goes on, the driver looks ahead for the last stop that has room and is still within reach, and calls it a night there. If the next stop is too far, that can mean stopping a little early.`),
      table(
        ["Where", "What it costs", "Thieves"],
        [
          [`<b>A truck stop</b>`, `A space at the owner's nightly price. Idling through the night burns only ${pct(stopMult)} of the usual fuel.`, `About ${pct(t.parking.truckStop)} of the usual risk. It's lit, busy and watched.`],
          [`<b>A rest area</b>`, `Free, but the engine idles all night: about ${gal(idle)} of diesel.`, `The usual risk.`],
          [`<b>A town</b>`, `The same as a rest area.`, `The usual risk.`],
          [`<b>The shoulder</b>`, `The engine idles all night, and it's illegal to park there. A patrol comes by on about ${pct(park.patrolOdds)} of nights and writes a ${fd(park.shoulderFineFd)} ticket.`, `About ${num(t.parking.shoulder)} times the usual risk.`],
        ],
      ),
      p(`There's a stop (a truck stop or a rest area) about every ${mi(cfg.businesses.sites.everyMi)} along the main roads. Each one has from ${num(park.spaces[0])} to ${num(park.spaces[1])} spaces, with more where the traffic is heavy. A full stop is no use to you, so on a busy corridor a truck may not find a space. A truck stop is a business. The company that owns it sets the nightly price, and its own trucks sleep there free (${link("businesses")}). You can also fit a truck with an APU, a small generator that heats and cools the cab without the big engine. With one, the truck burns half the idle fuel wherever it sleeps (${link("yards-and-upgrades")}).`),
      bars(
        [
          { label: "Truck stop", value: idle * stopMult * fuel, tone: "good", text: `${gal(idle * stopMult)} · ${fd(idle * stopMult * fuel)} + the space` },
          { label: "Rest area or town", value: idle * fuel, text: `${gal(idle)} · ${fd(idle * fuel)}` },
          { label: "Shoulder", value: idle * fuel + park.patrolOdds * park.shoulderFineFd, tone: "bad", text: `${fd(idle * fuel)} + a ${pct(park.patrolOdds)} chance of ${fd(park.shoulderFineFd)}` },
        ],
        { caption: `A night's idle fuel at the base diesel price, before the price of a space. The shoulder's bar includes what tickets cost on average.` },
      ),
      p(`A truck that's broken down on the shoulder never gets a ticket, since it had no choice about stopping there.${ops.enabled ? ` A loaded reefer's cooling unit runs all night wherever the truck sleeps.` : ""}`),
      h3("Stop in a town at night"),
      p(`One setting changes where a truck sleeps when it can't reach a stop. Say a truck is in a town, it can't finish its next leg in the hours it has, and there's no stop within reach on the way. With <b>Stop in a town at night</b> on, it sleeps right there in town. If its hours run out partway through a leg with no stop nearby, it turns off to a town within ${mi(park.stopInTownMaxMi)}, and the miles there and back count as driven. If there's no town that close, it sleeps on the shoulder after all. ${park.townByDefault ? "The setting is on when you start a new company." : ""}`),

      h2("A night, in figures"),
      example({
        title: `Five nights on the road`,
        lines: [
          { say: `Five nights at rest areas, burning ${gal(idle * 5)} of diesel`, fig: fd(idle * 5 * fuel) },
          { say: `Five nights at truck stops, burning ${gal(idle * stopMult * 5)}, plus five nights of parking`, fig: `${fd(idle * stopMult * 5 * fuel)} + spaces` },
          { say: `Five nights on the shoulder: the fuel, plus what tickets cost on average`, fig: fd(idle * 5 * fuel + 5 * park.patrolOdds * park.shoulderFineFd) },
        ],
        note: `This uses diesel's base price of ${num(fuel)} FD a gallon. The real price moves with the market (${link("fuel")}). Each truck stop's owner sets the price of a space.`,
      }),
      p(`The money is small either way. The risk isn't. A loaded truck on the shoulder is the easiest target a thief will ever get, and a theft means a cargo claim, not a ticket (${link("cargo-theft-today")}).`),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "the truck card's Hours left bar" }, [
        list([
          `<b>"… of ${num(k.drivingHoursPerDay)} h today"</b>: the driving hours left in this shift, or in the week if that's less.`,
          `<b>Resting until …</b>: the driver is off duty, and this is when the hours come back.`,
          `<b>At the dock until …</b>: the truck is waiting or loading. It also shows the hours the driver will have when the truck rolls.`,
          `<b>Week's hours used up: rolls again …</b>: the driver is on the restart, and this is when it ends.`,
        ]),
      ]),
      inLanes({ screen: "Truck tab", control: "a loaded truck's card" }, [
        p(`The card shows where the truck plans to stop tonight: <b>a truck stop</b> or <b>a rest area</b> near a town, a town, or the shoulder, with a warning about the ticket. On the three-day plan, stripes mean rest.`),
      ]),
      inLanes({ screen: "Truck tab", control: "Your dispatcher › Stop in a town at night" }, [
        p(`The switch is on the dispatcher's card, just under More rules. It applies to every truck in the company, whether or not the dispatcher bids for you.`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Count the hours, not the miles.</b> A truck with two hours left in this shift can't start a ten-hour load today, no matter what the map says.`,
        `<b>Watch the week.</b> A driver who's near the weekly limit will sit for the restart soon. Book a short load, or one that ends near home.`,
        `<b>Leave the town switch on</b> unless you have a reason to turn it off. The shoulder is cheap until it isn't.`,
        `<b>Is the truck loaded with something valuable?</b> Then a truck stop is worth what it charges.`,
      ]),
      h2("Common mistakes"),
      list([
        `Reading "Hours left" as the hours until the load arrives. It's how much driving is left today.`,
        `Booking a long load for a truck that's about to start its restart.`,
        `Thinking the ticket is what the shoulder costs you. The theft risk is the real cost.`,
      ]),
      p(`Some companies run their drivers past the legal limits. LANES lets you choose how your company runs, and that choice has consequences for inspections, crashes and driver fatigue. ${link("how-you-run")} explains them.`),
      h2("Read next"),
      list([
        `Before this: ${link("a-trip")}. In the real world: ${link("hours-of-service")}.`,
        `After this: ${link("roads-tolls-weather")}, then ${link("hot-loads-and-teams")}.`,
        `Related: ${link("fatigue-and-home")}, ${link("cargo-theft-today")}, ${link("inspections")}.`,
      ]),
    ],
  });
};
