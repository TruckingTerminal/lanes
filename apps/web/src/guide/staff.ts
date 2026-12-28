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
  const grows = optional.length ? `, plus ${optional.length === 1 ? optional[0] : `${optional.slice(0, -1).join(", ")} and ${optional[optional.length - 1]}`} as the fleet grows` : "";
  return ` It handles managers, too. It hires the operations and maintenance managers your fleet needs${grows}, each one when your cash can cover them. It lets a manager go when the fleet is too small for one, even one you hired by hand${optional.length ? `. That means ${optional.length === 1 ? optional[0] : `${optional.slice(0, -1).join(", ")} or ${optional[optional.length - 1]}`} you hire early is let go the next day` : ""}.`;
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
        p(`Every truck needs a driver. A truck without one sits. You drive your first truck yourself, at a fixed owner's draw of ${lab.owner.driverPayPerMile.toFixed(2)} FD/mi, and you never quit on yourself. You hire a driver for every other seat.`) +
        table(["Skill", "Market pay", "Fuel economy", "Maintenance and breakdowns", "Crash odds"], stars) +
        p(`Skill moves a driver's speed by up to ±${pct(lab.driver.mphRange / 2)}, too. Market pay is multiplied by the wage index. It goes as high as ×${lab.wageIndex.range[1]} when there aren't many drivers looking for work, and as low as ×${lab.wageIndex.range[0]} when there are plenty.`) +
        p(`<b>Experience:</b> every mile closes a little of the gap between a driver's skill and their potential (gap × miles ÷ ${n(lab.driver.learnMiles)}). A rookie with promise turns into a veteran in a year or two of steady driving. From then on, the market pays them like one.`) +
        p(`<b>Teams:</b> put a co-driver in a truck that already has a driver, and it can run ${cfg.safety.hos.teamHours} hours a day legally. Each driver earns ${pct(lab.driver.teamPayShare)} of their rate on every mile, so a team costs about ${pct(lab.driver.teamPayShare * 2 - 1)} more per mile than one driver and covers twice the ground. Teams are how hot loads get delivered legally.`) +
        p(`Every driver has a record of violations and crashes that any employer can see before hiring them.`),
    },
    {
      id: "hometime",
      section: S,
      title: "Fatigue, home time and per diem",
      html:
        p(`Drivers wear down on the road. You can see each driver's fatigue on the Staff tab and on their truck.`) +
        ul([
          `<b>Weeks out:</b> after ${cfg.fatigue.roadDays} days in a row away from home${cfg.labor.homeAtOnce ? ` (a truck is home when it's within ${cfg.map.nearbyRadiusMi} miles of your home hub)` : ""}, fatigue builds every day. The longer they're out, the faster it builds.`,
          `<b>Long days:</b> a day with more than ${cfg.fatigue.longDayHours} driving hours builds it, too, and each long day in a row adds more than the one before. If you run over hours on falsified logs, long days become routine.`,
          `<b>Days off:</b> ${cfg.fatigue.resetDays} straight days off at home bring fatigue back to zero. Each extra day off builds a cushion (up to ${cfg.fatigue.bufferMax} days' worth) that soaks up the next stretch before fatigue starts to climb. A day off on the road helps a little, but it doesn't reset the clock.${cfg.labor.daysOffFull ? ` Days off don't get cut short: give a hired driver ${cfg.fatigue.resetDays} and they get all ${cfg.fatigue.resetDays}.` : ""}`,
          `<b>What it does:</b> at full fatigue, crash odds go to ×${1 + cfg.fatigue.crashMult} and the truck runs up to ${pct(cfg.fatigue.paceLoss)} slower. A hired driver who stays tired loses morale every day. Keep that up and they may leave.`,
        ]) +
        h("Home time") +
        p(`The standing order "${DISPATCHER.homeAfter} … days" brings a truck home after a set number of days out and rests its driver for a set number of days. Your dispatcher leaves the truck alone in the meantime. A truck that's due home keeps hauling, but it only takes loads that deliver near home or at least ${cfg.fatigue.homeward.closerByMi} miles closer to it. It runs empty for the last ${cfg.fatigue.homeward.deadheadWithinMi} miles, or after ${cfg.fatigue.homeward.deadheadAfterRounds / 2} days without a load toward home. "Send home" on a truck's card sends it straight home.${cfg.labor.pastDueRefuses ? " A hired driver who's past due home only takes loads toward home, no matter who books them, until you send them home." : ""}${cfg.labor.homeTimeHolds ? " You can't call a hired driver in from days off. A load that's ready before the days off end is refused. One that's ready after they end can be booked now, and it waits for them." : ""}${cfg.labor.homeAtOnce ? ` Home means your home market. If a driver is due home and their truck stops within ${cfg.map.nearbyRadiusMi} miles of your home hub, the days off start right away.` : ""}${cfg.labor.homeNeedsDispatcher ? ` When your dispatcher is off, nobody sends a truck home but you. A truck that's due home stays where it is until you send it home or book it a load toward home. If you drive it yourself, your fatigue keeps building in the meantime.` : ""}${cfg.labor.dueHomePlan.enabled ? ` If a truck that's due home passes through your home market, it stops there and its driver starts the days off. A load that's already booked goes first, and the days off wait until the truck is home with nothing booked. Your dispatcher won't book a load that the days off coming up would turn into a no-show.` : ""} Teams rest together. You drive your first truck yourself, and the same rules apply to you.`) +
        h("Per diem") +
        p(`Every day a truck sits idle away from home costs the company ${cfg.labor.driver.perDiemFd} FD in per diem. That's layover money for the hotel, the parking and the meals. On the road, wages cover it.${cfg.labor.truckLessHomeByHub ? ` A driver who's off their truck only counts as home if they got off within ${cfg.map.nearbyRadiusMi} miles of your home hub. Anywhere else, every day off the truck is a day away, and you pay per diem for it.${cfg.labor.busHome.enabled ? ` So they take the bus home, about ${n(cfg.labor.busHome.miPerDay)} miles a day. The fare is ${cfg.labor.busHome.fareDays === 1 ? "a day's" : `${cfg.labor.busHome.fareDays} days'`} per diem, plus another day's for every ${n(cfg.labor.busHome.miPerDay)} miles. If auto-staff is on, they go right away, unless an empty truck of yours there needs a driver. If you staff by hand, they go after ${cfg.labor.busHome.waitDays === 1 ? "a day" : `${cfg.labor.busHome.waitDays} days`} without a truck. Days on the bus count as days away. If days off are due, they start when the driver gets there.${cfg.labor.busToTruck.enabled ? ` A driver with no truck can also ride the bus to an empty truck of yours at another hub, for the same fare and at the same speed. Send them from their Staff row or the truck's card, and the seat waits for them. Auto-staff sends one within ${cfg.labor.busToTruck.maxDays} days' ride before it hires. If you let a driver go, they stay in the pool at that hub for ${cfg.labor.busToTruck.poolWeeks} weeks. Hire them for a truck somewhere else in that time and they ride there first, at your cost.` : ""}` : ""}` : ""} A truck that waits around far from home costs you money and wears its driver out. That's why a local carrier can wait for a good load and a visitor can't.`),
    },
    {
      id: "dispatchers",
      section: S,
      title: "Dispatchers",
      html:
        p(`You dispatch your first ${lab.owner.span} trucks yourself. After that you need dispatchers, or some of your idle trucks sit out each round. ${lab.dispatcher.span[0] === lab.dispatcher.span[1] ? `Every dispatcher can run up to ${lab.dispatcher.span[0]} trucks, and skill decides how well they do it` : "A dispatcher's skill decides how many trucks they can run and how well they do it"} (${see("dispatch", "You against your dispatcher")}):`) +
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
        p(`The pay shown is for a dispatcher running all the trucks they can. Each week you're billed for the trucks they actually run past your own ${lab.owner.span}, and never less than a quarter of full pay. Your best dispatcher gets trucks first. Dispatchers learn with every load they book (gap × loads ÷ ${n(lab.dispatcher.learnLoads)}). Your own dispatching skill grows the same way, but only from the loads your dispatcher books. Loads you book by hand don't count toward it.`),
    },
    {
      id: "people",
      section: S,
      title: "Hiring, poaching and keeping people",
      html:
        ul([
          `<b>Hiring:</b> anyone in the pool takes a job at their asking pay or more. That's market pay for their skill, moved by anywhere from ${pct(lab.pool.personal[0] - 1)} to ${pct(lab.pool.personal[1] - 1)} depending on the person. The pool fills back up every week with rookies and returning veterans.`,
          `<b>Morale</b> moves a little each week toward a target. Most of that target is their pay compared with market (every 10% under costs about ${pct(m.payWeight * 0.1)}). Time with you adds up to ${pct(m.tenureCap)}. A worn-out truck takes off ${pct(m.wornTruckPenalty)}, a conditional or unsatisfactory safety rating takes off ${pct(m.badRatingPenalty)}, and running outside the rules takes off up to ${pct(m.pushedPenalty)}. That last one bothers the best drivers most.`,
          `<b>Quitting:</b> happy people rarely leave. The chance that an unhappy driver quits goes up to about ${pct(m.quitBase + m.quitSlope * 0.5)} a week, and it's the same for anyone else you've hired.${lab.unhappyNoticeDays > 0 ? ` If ${lab.payFloorAllStaff === true ? "someone you've hired" : "a driver you've hired"} drops below ${pct(m.unhappyBelow)} morale, they give you ${lab.unhappyNoticeDays} days' notice. A big enough raise can keep them. If not, they leave when the notice ends.` : ""} A driver left without a truck walks out after ${m.unseatedWeeks} weeks. Anyone in the middle of a trip finishes the load first.`,
          `<b>Poaching:</b> anyone working somewhere else will move for a raise of ${pct(m.loyalty[0])} (if they're miserable) to ${pct(m.loyalty[1])} (if they're happy), as long as it's at least their asking pay. Their employer gets ${m.noticeDays} days to match your offer. If it does, they stay.`,
          // Page batch P30, item 8: the pay floor for every kind of staff (labor.payFloorAllStaff) and the sign-on bonus held
          // (labor.hiring.bonusHeld).
          ...(lab.payFloorShareOfMarket > 0
            ? [`<b>The pay floor:</b> you can't pay or offer ${lab.payFloorAllStaff === true ? "a driver, a dispatcher or a manager" : "a driver"} less than ${pct(lab.payFloorShareOfMarket)} of their market rate. The pay box on Staff shows the least you can pay each person.`]
            : []),
          ...(lab.hiring.bonusHeld === true
            ? [`<b>The sign-on bonus:</b> hiring someone away costs ${lab.hiring.signOnWeeks} weeks of their new pay, due when they move. You can only make the offer if you have enough in cash and the Reserve to cover it, along with the bonuses for your other open offers. If you don't have the money anymore when they're due to move, the offer lapses and they stay where they are.`]
            : []),
          `<b>Your people get offers too.</b> The Staff tab flags them with a Match button. Raises keep people. A pay cut lowers morale on the spot.`,
          `If you go broke or lose your authority, everyone is let go.`,
        ]),
    },
    {
      id: "autostaff",
      section: S,
      title: "Auto-staff",
      html: p(
        `${cfg.guard.autoStaffDefault ? "This is on by default." : "This is off until you turn it on, on the Staff tab."} Each day it puts any idle driver in a truck that needs one, ${cfg.labor.busToTruck.enabled ? `sends a driver with no truck by bus to an empty one of yours within ${cfg.labor.busToTruck.maxDays} days' ride, ` : ""}hires the best-value driver in the pool for any seat that's still empty (asking pay against what their skill saves), hires a dispatcher when your fleet outgrows your team's span, and lets a dispatcher go when you don't need them anymore.${cfg.guard.hireCoverWeeks > 0 ? ` It only hires when your cash covers ${cfg.guard.hireCoverWeeks} weeks of the new wages.` : ""}${autoManagersWords(cfg)} It doesn't give raises, match offers or poach. Those are up to you. ${cfg.guard.autoStaffDefault ? "Turn it off on the Staff tab to do it all by hand." : "While it's off, staffing is up to you."}${cfg.labor.seatPaidDrivers ? " Even then, a hired driver with no truck takes an empty one where they are each day, instead of sitting around on pay. A parked truck stays parked until you restart it." : ""}`,
      ),
    },
  ];
}
