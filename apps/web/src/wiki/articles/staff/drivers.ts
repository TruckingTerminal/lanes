import type { EconomyConfig } from "@lanes/config";
import { article, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, table, term } from "../../kit.js";

/**
 * P1, drivers (outline: E labor, world, wear, safety; C labor.driver, labor.pool, labor.morale, labor.hiring,
 * labor.wageIndex). Written to the engine: stars by skill (labor.ts stars), market pay and the ask (world.ts marketPay,
 * askingPay: the pay range by skill × the wage index, × the person's own figure), the pay floor (labor.ts payFloor), what
 * skill does (wear.ts effectiveMpg, maintenancePerMile, breakdownsPer1000Mi: the driver's offset from the middle;
 * safety.ts mphFor, crashMultiplier: the crash range), learning by the mile (labor.ts weeklyLabor: skill moves toward
 * potential by the miles over learnMiles), the pool (labor.ts entrant: rookies and veterans), morale and quitting
 * (weeklyLabor), hiring away and its sign-on bonus, the match, severance (labor.ts offerStaff, signOnBonus, severance),
 * a driver with no truck (unseatedWeeks), the wage index (monthlyLabor) and the owner as the first driver (world.ts
 * addOwner). Only a person's company hires away; the game's companies staff from the pool.
 *
 * Two worlds: population.humansOnly (who else hires from the same pool, and who might hire yours away).
 */
export default (cfg: EconomyConfig) => {
  const d = cfg.labor.driver;
  const pool = cfg.labor.pool;
  const mo = cfg.labor.morale;
  const hi = cfg.labor.hiring;
  const wi = cfg.labor.wageIndex;
  const owner = cfg.labor.owner;
  const humansOnly = cfg.population.humansOnly.enabled;
  const lerp = (r: readonly [number, number], x: number) => r[0] + (r[1] - r[0]) * x;
  const market = (skill: number) => lerp(d.payPerMile, skill);
  const star = (skill: number) => 1 + Math.min(4, Math.floor(skill * 5));

  // The stars, at the middle of each band.
  const mids = [1, 2, 3, 4, 5].map((n) => (n - 1) / 5 + 0.1);
  const signed = (x: number, digits = 0) => (Math.abs(x) < 1e-9 ? "same" : `${x > 0 ? "+" : "−"}${pct(Math.abs(x), digits)}`);
  const rows = mids.map((s) => [
    "★".repeat(star(s)),
    perMile(market(s)),
    signed(d.mpgRange * (s - 0.5)),
    signed(-d.maintRange * (s - 0.5)),
    signed(d.mphRange * (s - 0.5), 1),
    `×${num(lerp(d.crash, s), 2)}`,
  ]);

  // Worked example 1 (scenario): a rookie learning on the job, 2,500 miles a week for a year.
  const rookie = { skill: 0.12, potential: 0.7 };
  const weekMi = 2500;
  let s = rookie.skill;
  for (let wk = 0; wk < 52; wk++) s = s + (rookie.potential - s) * (weekMi / d.learnMiles);
  const afterYear = s;
  // Worked example 2 (scenario): what pay does to staying, for a driver paid at market and one paid under it.
  const quitYear = (payShare: number) => {
    const target = Math.min(1, Math.max(0, 0.6 + mo.payWeight * (payShare - 1)));
    const weekly = mo.quitBase + mo.quitSlope * Math.max(0, 0.5 - target) + pool.retireWeekly;
    return 1 - (1 - weekly) ** 52;
  };
  const under = 0.9;
  // Worked example 3 (scenario): hiring away a happy 4-star driver paid 0.85 FD a mile.
  const theirPay = 0.85;
  const happy = 0.8;
  const needPay = theirPay * (1 + lerp(mo.loyalty, happy));
  const bonus = needPay * hi.milesPerWeek * hi.signOnWeeks;

  return article({
    id: "drivers",
    section: "staff",
    title: "Drivers",
    summary: "Who drives your trucks: what a driver's skill changes, what drivers cost, how they learn, and what makes them stay or go.",
    level: "game",
    body: [
      p(`Every truck needs someone behind the wheel. At first that's you. As the company grows you hire drivers, and they turn out to matter more than almost anything else you buy: a good one saves fuel, spares the truck and keeps it out of ditches; a poor one does the opposite.`),
      fromZero(
        [
          p(`In North America most long-haul truck drivers are paid by the mile, so a driver earns when the truck moves. Experienced drivers with clean records cost more and are worth it: insurers, shippers and the truck itself all notice the difference.`),
          p(`Turnover is the industry's old headache. Drivers leave for better pay, more time at home, or a newer truck, and a carrier that loses drivers loses the trucks' earnings while the seats are empty.`),
        ],
        "Drivers, from zero",
      ),

      h2("Skill"),
      p(`Each driver has a skill from 0 to 100%, shown as one to five stars. Skill changes how a truck runs:`),
      table(
        ["Stars", "Market pay", "Miles a gallon", "Upkeep and breakdowns", "Speed", "Crash odds"],
        rows,
        `At the middle of each star band, with the wage index at 1. Against an average driver.`,
      ),
      p(`The crash odds are the biggest difference: the best drivers crash at a fraction of a rookie's rate (${link("crashes")}). Fewer crashes also mean a cleaner safety record (${link("safety-record")}).`),
      h3("Learning"),
      p(`Drivers get better by driving. Every mile closes a little of the gap between a driver's skill and their ${term("potential")}, the best they'll ever be: about ${pct(1 - Math.exp(-100_000 / d.learnMiles), 0)} of the gap every ${mi(100_000)}, so the gains shrink as the gap narrows. Potential is fixed: the miles bring the skill toward it, never past it.`),
      example({
        title: `A rookie's first year`,
        lines: [
          { say: `Starting skill`, fig: `${pct(rookie.skill)} · ${"★".repeat(star(rookie.skill))}` },
          { say: `Potential`, fig: pct(rookie.potential) },
          { say: `After 52 weeks of ${mi(weekMi)}`, fig: `${pct(afterYear)} · ${"★".repeat(star(afterYear))}` },
        ],
        note: `A rookie with high potential is a bet: cheap now, good later, if they stay. Most of the gain comes in the first years.`,
      }),

      h2("Pay"),
      p(`Drivers are paid by the mile they drive, loaded or empty. What a driver asks follows the market:`),
      list([
        `<b>Market pay</b> runs from ${perMile(d.payPerMile[0])} for a beginner to ${perMile(d.payPerMile[1])} for the best, times the <b>wage index</b>.`,
        `<b>The wage index</b> moves once a month, by ${pct(wi.stepPerMonth, 1)} at a time, between ${num(wi.range[0], 2)} and ${num(wi.range[1], 2)}. It rises while few drivers are looking for work and eases while many are.`,
        `<b>Each person's ask</b> is their market pay, a little over or under by temperament.`,
        `<b>The pay floor:</b> no driver may be paid or offered less than ${pct(cfg.labor.payFloorShareOfMarket)} of their market pay.`,
      ]),
      ...(cfg.equipmentOps.enabled ? [p(`Reefer and flatbed work pays more per mile, on top of the driver's rate (${link("reefer-and-flatbed")}). A team splits the pay differently (${link("hot-loads-and-teams")}).`)] : []),
      p(`A driver also costs ${fd(d.perDiemFd)} a day in per diem when their truck sits a full day away from home (${link("fatigue-and-home")}).`),

      h2("Hiring"),
      p(`The <b>Hiring hall</b> lists the people looking for work. Most are new to the job (${pct(1 - pool.veteranShare)} come in at ${pct(pool.rookieSkill[0])} to ${pct(pool.rookieSkill[1])} skill); some are veterans (${pct(pool.veteranSkill[0])} to ${pct(pool.veteranSkill[1])}).`),
      steps([
        `Pick a truck with an empty seat, at a hub.`,
        `Offer at least the person's ask. An offer that meets it is taken on the spot.`,
        `They start on the truck, or ride the bus to it if they were let go somewhere else lately.`,
      ]),
      p(humansOnly
        ? `In this world the hall is shared only by players${cfg.population.humansOnly.standIns > 0 ? ", and in a test world the stand-in companies too" : ""}. A good veteran hired by someone else is gone from the hall.`
        : `The hall is shared by every company in the world, the game's own included. A good veteran hired by someone else is gone from the hall.`),
      h3("Hiring away"),
      p(`A driver who works for someone else can be hired away, but not cheaply. Your offer has to beat their pay by ${pct(mo.loyalty[0])} for an unhappy driver, up to ${pct(mo.loyalty[1])} for a happy one, and you pay a <b>sign-on bonus</b> of ${num(hi.signOnWeeks)} weeks' pay up front. Their employer gets ${num(mo.noticeDays)} days to match.`),
      example({
        title: `Hiring away a happy driver paid ${perMile(theirPay)}`,
        lines: [
          { say: `Their pay`, fig: perMile(theirPay) },
          { say: `The least they'd move for, happy`, fig: perMile(needPay) },
          { say: `The sign-on bonus: ${num(hi.signOnWeeks)} weeks at ${mi(hi.milesPerWeek)} a week`, fig: fd(bonus) },
        ],
        note: `If their employer matches within ${num(mo.noticeDays)} days, they stay and you've spent nothing.`,
      }),
      p(humansOnly
        ? `Your own drivers can be hired away the same way, by another player${cfg.population.humansOnly.standIns > 0 ? " (or, in a test world, a stand-in)" : ""}. A notice tells you, and you can match.`
        : `Your own drivers can be hired away the same way, by another company. A notice tells you, and you can match.`),
      h3("Letting go"),
      p(`Let a driver go within ${num(hi.severanceWithinDays)} days of hiring and you pay ${num(hi.severanceWeeks)} weeks' severance. After that, they go without it.`),

      h2("Why drivers leave"),
      p(`Each driver has a mood, and it drifts each week toward what their job deserves:`),
      list([
        `<b>Pay against market,</b> by far the biggest part: every ${pct(0.05)} over or under market moves it about ${num(mo.payWeight * 0.05 * 100)} points.`,
        `<b>Being pushed to break the rules</b> sours it, by how much the driver minds (${link("how-you-run")}).`,
        `<b>A worn-out truck</b> (one you own under ${pct(0.35)} condition), and <b>a poor safety rating</b>, each pull it down.`,
        `<b>Staying</b> lifts it a little each year, up to ${pct(mo.tenureCap)}.`,
        `<b>Running tired</b> wears it down day by day (${link("fatigue-and-home")}).`,
      ]),
      p(`A happy driver rarely quits. Under half mood the weekly odds climb fast. A driver with no truck to drive quits after ${num(mo.unseatedWeeks)} weeks. Every driver also retires one day.`),
      example({
        title: `Pay and staying, over a year`,
        lines: [
          { say: `Paid at market: the chance they leave within a year`, fig: pct(quitYear(1)) },
          { say: `Paid ${pct(1 - under)} under market`, fig: pct(quitYear(under)) },
        ],
        note: `Over a whole fleet, the second line is a lot of empty seats and a lot of hiring. Underpay that drives a driver out is remembered: for a while, the next hires ask more.`,
      }),

      h2("You, the first driver"),
      p(`You start as the driver of your first truck, at ${pct(owner.humanSkill)} skill. You learn by the mile like anyone else, toward ${pct(owner.potential)}. You never quit and nobody can hire you away, but you do get tired (${link("fatigue-and-home")}).`),

      h2("Where it is in the game"),
      inLanes({ screen: "More › Staff", control: "Hiring hall" }, [
        p(`<b>Drivers</b>, <b>Dispatchers</b>, <b>Managers</b> and <b>Hire away</b>. Each person shows skill as stars, their ask against market, and what they'd cost a week.`),
      ]),
      inLanes({ screen: "More › Staff", control: "a driver's card" }, [
        p(`Skill, <b>Mood</b>, <b>Fresh</b> (how rested), days out, and a one-word sign when something's wrong: <b>Leaving</b>, <b>Tired</b>, <b>Tiring</b>. <b>Pay, seat, let go</b> opens the terms. <b>Match</b> shows when someone has an offer.`),
      ]),
      inLanes({ screen: "More › Staff", control: "How hiring works" }, [p(`The wage index today, and the rules above in short.`)]),

      h2("What it means for your decisions"),
      steps([
        `<b>Pay at market or a little over.</b> The savings from underpaying go out the door with the drivers.`,
        `<b>Hire for the truck.</b> Your best drivers on your oldest trucks, your hardest lanes and your hot loads.`,
        `<b>Rookies are an investment.</b> Cheap and risky now; worth it if you keep them.`,
        `<b>Don't let drivers sit without a truck.</b> Park a truck and its driver starts counting the weeks.`,
      ]),
      h2("Common mistakes"),
      list([
        `Hiring the cheapest driver for the dearest truck.`,
        `Cutting pay to save a little and losing a driver worth far more.`,
        `Hiring away a happy driver at the bare minimum, and being matched.`,
      ]),
      julia(`Good drivers are like good coffee. You notice them most on the day you run out.`),
      h2("Read next"),
      list([
        `Before this: ${link("cargo-theft-today")}. In the real world: ${link("drivers-and-dispatchers")}.`,
        `After this: ${link("fatigue-and-home")}, then ${link("dispatchers")}.`,
        `Related: ${link("hiring-and-keeping")}, ${link("auto-staff")}, ${link("crashes")}, ${link("hot-loads-and-teams")}.`,
      ]),
    ],
  });
};
