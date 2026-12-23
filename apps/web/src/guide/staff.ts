import type { EconomyConfig } from "@lanes/config";
import { type GuidePage, n, p, pct, pctx, see, table, ul, h } from "./util.js";
import { DISPATCHER } from "../copy.js";

const S = "Staff";

/**
 * Page batch P84, item A12: the managers auto-staff hires and lets go (labor.ts autoStaff → autoManagers): the operations
 * and maintenance managers the fleet needs (managersNeeded), with the cash in hand for them, and the weakest let go once
 * the fleet no longer needs them, a hand-hired one too; with labor.managers.roles, the optional roles as the fleet grows
 * (a sales rep only with contracts.direct), each let go when the fleet no longer calls for one. Its thresholds are engine
 * constants, so they are said in words.
 */
function autoManagersWords(cfg: EconomyConfig): string {
  const m = cfg.labor.managers;
  if (!m.enabled) return "";
  const optional = m.roles ? [...(cfg.contracts.direct.enabled ? ["a sales rep"] : []), "a security manager", "a chief executive"] : [];
  const grows = optional.length ? `, and as the fleet grows ${optional.length === 1 ? optional[0] : `${optional.slice(0, -1).join(", ")} and ${optional[optional.length - 1]}`}` : "";
  return ` Managers too: it hires the operations and maintenance managers your fleet needs${grows}, each when your cash can carry them, and lets go one the fleet is too small for, one you hired by hand included${optional.length ? `: ${optional.length === 1 ? optional[0] : `${optional.slice(0, -1).join(", ")} or ${optional[optional.length - 1]}`} hired early goes the next day` : ""}.`;
}

export function staffPages(cfg: EconomyConfig): GuidePage[] {
  const lab = cfg.labor;
  const m = lab.morale;
  const stars = [0, 0.25, 0.5, 0.75, 1].map((s, i) => [
    "★".repeat(i + 1),
    `${(lab.driver.payPerMile[0] + (lab.driver.payPerMile[1] - lab.driver.payPerMile[0]) * s).toFixed(2)} FD/mi`,
    `${pct(lab.driver.mpgRange * (s - 0.5))}`,
    `${pct(-lab.driver.maintRange * (s - 0.5))}`,
    `×${(lab.driver.crash[0] + (lab.driver.crash[1] - lab.driver.crash[0]) * s).toFixed(1)}`,
  ]);
  return [
    {
      id: "drivers",
      section: S,
      title: "Drivers",
      html:
        p(`Every truck needs a driver; a truck without one sits. You drive your first truck yourself, at a fixed owner's draw of ${lab.owner.driverPayPerMile.toFixed(2)} FD/mi, and you never quit on yourself. Every other seat is a hire.`) +
        table(["Skill", "Market pay", "Fuel economy", "Maintenance and breakdowns", "Crash odds"], stars) +
        p(`Speed moves ±${pct(lab.driver.mphRange / 2)} with skill too. Market pay is multiplied by the wage index, which rises up to ×${lab.wageIndex.range[1]} when the pool of unemployed drivers runs thin and falls to ×${lab.wageIndex.range[0]} when it's deep.`) +
        p(`<b>Experience:</b> each mile closes a little of the gap between a driver's skill and their own potential (gap × miles ÷ ${n(lab.driver.learnMiles)}). A rookie with promise becomes a veteran in a year or two of steady driving, and from then on the market will pay them like one.`) +
        p(`<b>Teams:</b> seat a co-driver on a truck that already has a driver and it runs ${cfg.safety.hos.teamHours} hours a day legally. Each driver earns ${pct(lab.driver.teamPayShare)} of their rate on every mile, so a team costs about ${pct(lab.driver.teamPayShare * 2 - 1)} more per mile than one driver and covers twice the ground. Teams are how hot loads get delivered legally.`) +
        p(`Every driver carries a record of violations and crashes that any employer can see before hiring.`),
    },
    {
      id: "hometime",
      section: S,
      title: "Fatigue, home time and per diem",
      html:
        p(`Drivers wear down on the road. Each one has a fatigue level you can see on the Staff tab and on their truck.`) +
        ul([
          `<b>Weeks out:</b> past ${cfg.fatigue.roadDays} consecutive days away from home${cfg.labor.homeAtOnce ? ` (a truck is home when it stands within ${cfg.map.nearbyRadiusMi} miles of your home hub)` : ""}, fatigue builds every day, faster the longer they're out.`,
          `<b>Long days:</b> a day over ${cfg.fatigue.longDayHours} driving hours builds it too, and each consecutive long day builds more than the last. Running over hours on falsified logs makes long days routine.`,
          `<b>Days off:</b> ${cfg.fatigue.resetDays} straight days off at home reset fatigue to zero. Each extra day off banks a buffer (up to ${cfg.fatigue.bufferMax} days' worth) that absorbs the next stretch before fatigue starts climbing. A day off on the road takes a little off but doesn't reset the clock.${cfg.labor.daysOffFull ? ` Days off are kept whole: give a hired driver ${cfg.fatigue.resetDays} and they get all ${cfg.fatigue.resetDays}.` : ""}`,
          `<b>What it does:</b> crash odds ×${1 + cfg.fatigue.crashMult} at full fatigue, the truck runs up to ${pct(cfg.fatigue.paceLoss)} slower, and a tired hire's morale drops every day until they quit.`,
        ]) +
        h("Home time") +
        p(`The standing order "${DISPATCHER.homeAfter} … days" brings a truck home after a set number of days out and rests its driver for a set number of days; the dispatcher leaves the truck alone meanwhile. A truck due home keeps hauling, but only loads that deliver near home or at least ${cfg.fatigue.homeward.closerByMi} miles closer to it; it runs empty the last ${cfg.fatigue.homeward.deadheadWithinMi} miles, or after ${cfg.fatigue.homeward.deadheadAfterRounds / 2} days without a homeward load. "Send home" on a truck's card runs it straight home.${cfg.labor.pastDueRefuses ? " A hired driver past due home takes only loads toward home, whoever books them, until you send them home." : ""}${cfg.labor.homeTimeHolds ? " A hired driver on days off isn't called out: a load ready before the days off end is refused, though one ready after them can be booked now and waits for them." : ""}${cfg.labor.homeAtOnce ? ` Home is your home market: a driver due home whose truck stops within ${cfg.map.nearbyRadiusMi} miles of your home hub starts the days off at once.` : ""}${cfg.labor.homeNeedsDispatcher ? ` With your dispatcher off, nobody drives a truck home but you: one due home stays where it is until you send it home or book it a load toward home. If you drive it yourself, your fatigue keeps building meanwhile.` : ""}${cfg.labor.dueHomePlan.enabled ? ` A truck due home that passes through your home market stops there and its driver starts the days off; a load already booked goes first, and the days off wait until the truck is home with nothing booked. Your dispatcher won't book a load that the coming days off would turn into a no-show.` : ""} Teams rest together. You drive your first truck yourself, and the same rules apply to you.`) +
        h("Per diem") +
        p(`Every day a truck sits idle away from home costs the company ${cfg.labor.driver.perDiemFd} FD in per diem (a layover: the hotel, the parking, the meals). On the road, wages cover it.${cfg.labor.truckLessHomeByHub ? ` A driver off their truck is home only if they stepped off within ${cfg.map.nearbyRadiusMi} miles of your home hub; anywhere else every day off the truck is a day away, with its per diem.${cfg.labor.busHome.enabled ? ` So they take the bus home: about ${n(cfg.labor.busHome.miPerDay)} miles a day, for a fare of ${cfg.labor.busHome.fareDays === 1 ? "a day's" : `${cfg.labor.busHome.fareDays} days'`} per diem plus a day's for every ${n(cfg.labor.busHome.miPerDay)} miles. With auto-staff on they go at once (unless an empty truck of yours there needs a driver); staffing by hand, after ${cfg.labor.busHome.waitDays === 1 ? "a day" : `${cfg.labor.busHome.waitDays} days`} without a truck. Days on the bus are days away, and the days off start on arrival if they're due.${cfg.labor.busToTruck.enabled ? ` A driver with no truck can also ride the bus to an empty truck of yours at another hub, at the same fare and pace: send them from their Staff row or the truck's card, and the seat waits for them. Auto-staff sends one within ${cfg.labor.busToTruck.maxDays} days' ride before it hires. A driver you let go stays at that hub in the pool for ${cfg.labor.busToTruck.poolWeeks} weeks; hire them for a truck elsewhere in that time and they ride there first, at your cost.` : ""}` : ""}` : ""} A truck waiting around far from home is spending money and wearing its driver out; that's why a local carrier can wait for a good load and a visitor can't.`),
    },
    {
      id: "dispatchers",
      section: S,
      title: "Dispatchers",
      html:
        p(`You dispatch your first ${lab.owner.span} trucks yourself. Past that you need dispatchers, or some of your idle trucks sit out each round. ${lab.dispatcher.span[0] === lab.dispatcher.span[1] ? `Every dispatcher runs up to ${lab.dispatcher.span[0]} trucks; skill sets how well` : "A dispatcher's skill sets how many trucks they can run and how well"} (${see("dispatch", "You against your dispatcher")}):`) +
        // Page batch P84, item A2: with dispatcher.limits on, a person's dispatcher prices with no error (guide/operations.ts),
        // so the pricing error's column goes; off, it shows to a tenth of a percent.
        table(
          ["Skill", "Runs", ...(cfg.dispatcher.limits.enabled ? [] : ["Pricing error"]), "Reload priced in", "Season foresight", "Full-span pay"],
          [0, 0.5, 1].map((s) => [
            s === 0 ? "★" : s === 0.5 ? "★★★" : "★★★★★",
            `${Math.round(lab.dispatcher.span[0] + (lab.dispatcher.span[1] - lab.dispatcher.span[0]) * s)} trucks`,
            ...(cfg.dispatcher.limits.enabled ? [] : [`~${pctx(lab.dispatcher.noise[0] + (lab.dispatcher.noise[1] - lab.dispatcher.noise[0]) * s)}`]),
            `${(lab.dispatcher.reloadAware[0] + (lab.dispatcher.reloadAware[1] - lab.dispatcher.reloadAware[0]) * s).toFixed(2)}×`,
            `${Math.round(lab.dispatcher.foresightDays[1] * s)} days`,
            `${n(lab.dispatcher.payPerWeek[0] + (lab.dispatcher.payPerWeek[1] - lab.dispatcher.payPerWeek[0]) * s)} FD/wk`,
          ]),
        ) +
        p(`Pay is quoted for a full span and billed weekly for the trucks a dispatcher actually runs past your own ${lab.owner.span}, with a quarter as a retainer. Your best dispatcher takes the trucks first. Dispatchers learn with every load they book (gap × loads ÷ ${n(lab.dispatcher.learnLoads)}). So do you: your own dispatching skill grows the same way.`),
    },
    {
      id: "people",
      section: S,
      title: "Hiring, poaching and keeping people",
      html:
        ul([
          `<b>Hiring:</b> anyone in the pool takes a job at their asking pay or more: market pay for their skill, times a personal premium of ${pct(lab.pool.personal[0] - 1)} to ${pct(lab.pool.personal[1] - 1)}. The pool refills every week with rookies and returning veterans.`,
          `<b>Morale</b> drifts each week toward a target set mostly by pay against market (every 10% under costs about ${pct(m.payWeight * 0.1)}), plus up to ${pct(m.tenureCap)} for tenure, minus ${pct(m.wornTruckPenalty)} for a worn-out truck, ${pct(m.badRatingPenalty)} for a conditional or unsatisfactory safety rating, and up to ${pct(m.pushedPenalty)} for running outside the rules, which the best drivers mind most.`,
          `<b>Quitting:</b> settled people rarely leave; unhappy ones quit at up to about ${pct(m.quitBase + m.quitSlope * 0.5)} a week. A driver left without a truck walks after ${m.unseatedWeeks} weeks. Anyone mid-trip finishes the load first.`,
          `<b>Poaching:</b> anyone working elsewhere will move for a raise of ${pct(m.loyalty[0])} (miserable) to ${pct(m.loyalty[1])} (happy) over what they make, and at least their asking pay. Their employer gets ${m.noticeDays} days to match. If they match, they stay.`,
          // Page batch P30, item 8: the pay floor for every kind of staff (labor.payFloorAllStaff) and the sign-on bonus held
          // (labor.hiring.bonusHeld).
          ...(lab.payFloorShareOfMarket > 0
            ? [`<b>The pay floor:</b> nobody ${lab.payFloorAllStaff === true ? "on your staff, drivers, dispatchers or managers," : "driving for you"} may be paid or offered less than ${pct(lab.payFloorShareOfMarket)} of their market rate. The pay box on Staff shows each person's least.`]
            : []),
          ...(lab.hiring.bonusHeld === true
            ? [`<b>The sign-on bonus:</b> hiring someone away costs ${lab.hiring.signOnWeeks} weeks of their new pay, due when they move. You make the offer only holding it, with the bonuses of your other open offers, in cash and the Reserve; if you no longer hold it when they're due to move, the offer lapses and they stay where they are.`]
            : []),
          `<b>Your people get offers too.</b> The Staff tab flags them with a Match button. Raises keep people; a cut lowers morale on the spot.`,
          `Going broke or losing your authority lets everyone go.`,
        ]),
    },
    {
      id: "autostaff",
      section: S,
      title: "Auto-staff",
      html: p(
        `${cfg.guard.autoStaffDefault ? "On by default." : "Off until you turn it on, on the Staff tab."} Each day it seats any idle driver on a truck that needs one, ${cfg.labor.busToTruck.enabled ? `sends a driver with no truck by bus to an empty one of yours within ${cfg.labor.busToTruck.maxDays} days' ride, ` : ""}hires the best-value driver in the pool for any remaining empty seat (asking pay against what their skill saves), hires a dispatcher when your fleet outgrows your team's span, and lets go a dispatcher you no longer need.${cfg.guard.hireCoverWeeks > 0 ? ` It hires only while your cash covers ${cfg.guard.hireCoverWeeks} weeks of the new wages.` : ""}${autoManagersWords(cfg)} It doesn't give raises, match offers, or poach: those are yours. ${cfg.guard.autoStaffDefault ? "Turn it off on the Staff tab to do it all by hand." : "Off, staffing is yours."}${cfg.labor.seatPaidDrivers ? " Even then, a hired driver with no truck takes an empty one where they stand each day, rather than sit on pay; a parked truck stays parked until you restart it." : ""}`,
      ),
    },
  ];
}
