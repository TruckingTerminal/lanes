import type { EconomyConfig } from "@lanes/config";
import { article, example, fd, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * P3, dispatchers (outline: E labor, standingOrders, freight; C labor.dispatcher, labor.owner, labor.ladder). The people,
 * not the orders (D's articles have those). Written to the engine: the owner's own span and learning (labor.ts
 * dispatchProfile, creditDispatch, weeklyLabor: ownerDispatch), a hired dispatcher's span (spanOf), the team's skill and
 * coverage (dispatchProfile: span-weighted, the ladder's loadFactor, an operations manager's lift), what skill does
 * (reloadWeight on the break-even's expected empty run out of the destination, freight.ts expectedReloadDeadheadMi's
 * foresight by the season ahead, standingOrders.ts lookaheadValue's loads ahead; the noise reads only for the game's own
 * companies), the weekly bill (labor.ts payDispatchers: the best first, at least DISPATCH_RETAINER of pay, said here as
 * "a quarter"), learning by the loads dispatched, and hiring (as drivers). The Guide's dispatchers page is the stand-in
 * this replaces; its noise table is the game companies' only.
 *
 * Two worlds: population.humansOnly (who shares the hall).
 */
export default (cfg: EconomyConfig) => {
  const ds = cfg.labor.dispatcher;
  const owner = cfg.labor.owner;
  const lad = cfg.labor.ladder;
  const m = cfg.labor.managers;
  const humansOnly = cfg.population.humansOnly.enabled;
  const lerp = (r: readonly [number, number], x: number) => r[0] + (r[1] - r[0]) * x;
  const spanAt = (skill: number) => Math.round(lerp(ds.span, skill));
  const payAt = (skill: number) => lerp(ds.payPerWeek, skill);
  const retainer = 1 / 4; // labor.ts DISPATCH_RETAINER, an engine constant
  const evenSpan = ds.span[0] === ds.span[1];

  // Worked example 1 (scenario): dispatchers of middling skill, the bill by fleet size (wage index 1).
  const mid = 0.5;
  const fleetBill = (trucks: number) => {
    let left = Math.max(0, trucks - owner.span);
    const n = Math.ceil(left / spanAt(mid));
    let bill = 0;
    for (let i = 0; i < n; i++) {
      const run = Math.min(spanAt(mid), left);
      left -= run;
      bill += payAt(mid) * Math.max(retainer, run / spanAt(mid));
    }
    return { n, bill };
  };
  const sizes = [owner.span, owner.span + 3, owner.span + spanAt(mid), owner.span + spanAt(mid) + 3, owner.span + 2 * spanAt(mid)];
  // Worked example 2 (scenario): how the ladder dims a team as its span fills.
  const factor = (load: number, skill: number) => {
    if (!lad.enabled || load <= lad.fullUpTo) return 1;
    const over = Math.min(1, (load - lad.fullUpTo) / (1 - lad.fullUpTo));
    return 1 - (1 - lad.atFull) * over * (1 - lad.skillCushion * skill);
  };
  // Worked example 3 (scenario): the owner learning, a load a day dispatched alone for a year.
  let ownerSkill = owner.humanSkill;
  for (let wk = 0; wk < 52; wk++) ownerSkill += (owner.potential - ownerSkill) * (7 / ds.learnLoads);

  return article({
    id: "dispatchers",
    section: "staff",
    title: "Dispatchers",
    summary: "Who books your trucks when you're not: what a dispatcher costs, how many trucks one can run, and what a good one does better.",
    level: "game",
    body: [
      p(`A ${term("dispatcher")} finds the next load for each truck, prices the bid and keeps the trucks moving. In LANES you are your company's first dispatcher. When the fleet outgrows you, you hire people to do it, and they follow the standing orders you write (${link("standing-orders")}).`),
      fromZero(
        [
          p(`In a real trucking company the dispatcher is the person on the phone and the load boards all day, matching trucks to freight and drivers to schedules. A good one knows which markets leave trucks stranded, which shippers pay, and when to take a cheap load because the next one from there will be better.`),
          p(`One dispatcher can only keep so many trucks busy. Past that, trucks wait for attention, and attention is money.`),
        ],
        "Dispatching, from zero",
      ),

      h2("You, the first dispatcher"),
      p(`You can dispatch ${num(owner.span)} trucks yourself. Your skill at it starts at ${pct(owner.humanSkill)} and grows with every load your standing orders book, toward ${pct(owner.potential)}. Your own bookings and bids by hand don't need a dispatcher at all (${link("you-vs-your-dispatcher")}).`),
      example({
        title: `Your first year at the desk`,
        lines: [
          { say: `Starting skill`, fig: pct(owner.humanSkill) },
          { say: `After a year of a load a day booked by your standing orders, dispatching alone`, fig: pct(ownerSkill) },
        ],
        note: `With dispatchers hired, the credit for each load is shared by span, so you learn more slowly.`,
      }),

      h2("Hired dispatchers"),
      p(evenSpan
        ? `Each dispatcher you hire can run up to ${num(spanAt(0))} trucks, whatever their skill. Their skill decides how well they run them.`
        : `Each dispatcher you hire can run ${num(spanAt(0))} to ${num(spanAt(1))} trucks, more the more skilled they are.`),
      p(`Your team's reach is your own ${num(owner.span)} plus each dispatcher's span. If you run more trucks than that, the team can't cover them all: each round, some idle trucks sit out, and the Staff screen says roughly how many.`),
      h3("What they cost"),
      p(`A dispatcher's market pay runs from ${fd(ds.payPerWeek[0])} to ${fd(ds.payPerWeek[1])} a week by skill, times the wage index. You're billed each week for the trucks they actually run past your own ${num(owner.span)}: the most skilled dispatcher takes the first trucks, and each is billed their share of a full span, never less than a quarter of their pay.`),
      example({
        title: `The weekly dispatch bill, by fleet size`,
        lines: sizes.map((n) => {
          const b = fleetBill(n);
          return { say: `${num(n)} trucks: ${b.n === 0 ? "you alone" : `${num(b.n)} ${b.n === 1 ? "dispatcher" : "dispatchers"}, ${fd(b.bill / n)} a truck`}`, fig: fd(b.n === 0 ? 0 : b.bill) };
        }),
        note: `Dispatchers of middling skill at ${fd(payAt(mid))} a week each, the wage index at 1. Hire one early and you pay at least a quarter of their pay for a part-empty desk.`,
      }),

      h2("What skill changes"),
      p(`Your dispatcher prices loads on the same break-even you see on the load card, so you and they always agree on what a load costs. Skill changes what goes into that figure, and which loads look good:`),
      table(
        ["", "Least skilled", "Most skilled"],
        [
          [`Weighs the empty run out of where a load ends`, `×${num(lerp(ds.reloadAware, 0), 1)}`, `×${num(lerp(ds.reloadAware, 1), 1)}`],
          [`Sees a market's season coming`, `${num(lerp(ds.foresightDays, 0))} days ahead`, `${num(lerp(ds.foresightDays, 1))} days ahead`],
          [`Looks loads ahead at a destination's market`, `${num(lerp(ds.lookaheadLoads, 0))}`, `${num(lerp(ds.lookaheadLoads, 1))}`],
        ],
        "A team's skill, with the owner's counted in by span.",
      ),
      list([
        `<b>The empty run out:</b> a skilled team counts more fully the miles a truck will likely run empty after delivering into a dead market (${link("reload-odds")}).`,
        `<b>Seasons:</b> a skilled team sees that a market is about to boom, or fade, before it does (${link("seasons")}).`,
        `<b>Loads ahead:</b> a skilled team values a load into a strong market for the loads that follow it, not just this one.`,
      ]),
      p(`Because the load card reads your team's skill, a better team can also change the break-even you see.`),
      ...(lad.enabled
        ? [
            h3("A full desk"),
            p(`A team works at full strength until it's running ${pct(lad.fullUpTo)} of its span. Past that it slips, down to ${pct(lad.atFull)} of its skill at a full span. Skill takes back part of the slip: a top dispatcher keeps more of their edge on a full desk.`),
            table(
              ["Share of the span in use", "Middling team", "Top team"],
              [lad.fullUpTo, (lad.fullUpTo + 1) / 2, 1].map((x) => [pct(x), pct(factor(x, mid)), pct(factor(x, 1))]),
              "How much of its skill a team brings, by how full its span is.",
            ),
          ]
        : []),
      ...(m.enabled ? [p(`Past ${num(m.ops.requiredAbove)} trucks, a fleet without an operations manager looks one load less far ahead; a good one lifts the whole team (${link("managers")}).`)] : []),

      h2("Learning and keeping them"),
      p(`Hired dispatchers learn the way you do: every load the standing orders book closes part of the gap to their potential, shared across the team by span. They're hired from the same hall as drivers, on the same terms: an ask by skill, a pay floor of ${pct(cfg.labor.payFloorShareOfMarket)} of market${cfg.labor.payFloorAllStaff ? "" : " for drivers"}, a mood that follows their pay, and a sign-on bonus to hire one away (${link("drivers")}).`),
      p(humansOnly
        ? `In this world, the only other companies in the hall are players'${cfg.population.humansOnly.standIns > 0 ? ", and in a test world the stand-ins" : ""}.`
        : `Every company in the world hires from the same hall.`),

      h2("Where it is in the game"),
      inLanes({ screen: "More › Staff", control: "Dispatch" }, [
        p(`How many trucks your team can run against how many you run, whether auto-staff is on, and about how many idle trucks sit out each round when the team is short.`),
      ]),
      inLanes({ screen: "More › Staff", control: "Hiring hall › Dispatchers" }, [
        p(`Each shows <b>Runs up to</b> so many trucks, skill, the ask and the weekly cost.`),
      ]),
      inLanes({ screen: "Truck tab", control: "Your dispatcher" }, [p(`The standing orders they follow, and the switch that puts them to work.`)]),

      h2("What it means for your decisions"),
      steps([
        `<b>Hire when truck ${num(owner.span + 1)} arrives,</b> not before: until then, you're the dispatcher.`,
        `<b>Don't hire for a full desk.</b> A team at full span works below its skill; a little room keeps it sharp.`,
        `<b>Pay for skill when your lanes are tricky.</b> Seasonal markets and dead-end destinations are where a good dispatcher earns their pay.`,
        `<b>Write good orders.</b> The best dispatcher follows bad orders faithfully (${link("standing-orders")}).`,
      ]),
      h2("Common mistakes"),
      list([
        `Running twenty trucks with one dispatcher and wondering why trucks sit.`,
        `Hiring the cheapest dispatcher for a big fleet. Their weakness counts on every truck.`,
        `Blaming the dispatcher for a floor or region you set.`,
      ]),
      julia(`A dispatcher with a full desk and one phone is a juggler. Leave them a little room and nothing hits the floor.`),
      h2("Read next"),
      list([
        `Before this: ${link("fatigue-and-home")}. In the real world: ${link("drivers-and-dispatchers")}.`,
        `After this: ${link("managers")}.`,
        `Related: ${link("you-vs-your-dispatcher")}, ${link("the-dispatcher-at-work")}, ${link("auto-staff")}, ${link("hiring-and-keeping")}.`,
      ]),
    ],
  });
};
