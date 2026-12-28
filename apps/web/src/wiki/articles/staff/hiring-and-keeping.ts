import type { EconomyConfig } from "@lanes/config";
import { article, bars, days, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, perMile, steps, table, term } from "../../kit.js";

/** P5: the labor pool, what people ask, hiring, morale, quitting, poaching and the pay floor (engine labor.ts, config labor). */
export default (cfg: EconomyConfig) => {
  const lab = cfg.labor;
  const mo = lab.morale;
  const hi = lab.hiring;
  const pool = lab.pool;
  const lerp = (r: readonly [number, number], x: number) => r[0] + (r[1] - r[0]) * x;
  const stars = (skill: number) => 1 + Math.min(4, Math.floor(skill * 5)); // labor.ts stars
  // The morale target's middle, at market pay with nothing else counted (labor.ts weeklyLabor and hire).
  const BASE = 0.6;
  const humansOnly = cfg.population.humansOnly?.enabled === true;

  // A hire: a three-star driver asking the top of the personal premium, at a wage index of 1.
  const skillA = 0.5;
  const marketA = lerp(lab.driver.payPerMile, skillA);
  const askA = marketA * pool.personal[1];
  const weekA = askA * hi.milesPerWeek;
  const moraleA = Math.min(0.95, Math.max(0.3, BASE + mo.payWeight * (askA / marketA - 1)));

  // Morale's target for a driver paid 5% under market, a year in, at a company with a conditional rating.
  const under = 0.05;
  const tenure = Math.min(mo.tenureCap, mo.tenurePerYear * 1);
  const target = BASE - mo.payWeight * under + tenure - mo.badRatingPenalty;

  // A poach: a four-star driver paid at market, in a good mood.
  const skillB = 0.7;
  const moraleB = 0.8;
  const payB = lerp(lab.driver.payPerMile, skillB);
  const raiseB = lerp(mo.loyalty, moraleB);
  const needB = payB * (1 + raiseB);
  const bonusB = needB * hi.milesPerWeek * hi.signOnWeeks;

  const quit = (m: number) => mo.quitBase + mo.quitSlope * Math.max(0, 0.5 - m);
  const floorOn = lab.payFloorShareOfMarket > 0;
  const noticeOn = lab.unhappyNoticeDays > 0;
  const memoryOn = lab.underpayMemory.days > 0;
  const rivals = humansOnly
    ? `In the shared world, everyone else who's hiring is another player's company. In a private test world, the stand-ins the game runs hire too.`
    : `Everyone hires from it, both the other players' companies and the AI companies.`;

  return article({
    id: "hiring-and-keeping",
    section: "staff",
    title: "Hiring and keeping people",
    summary: "Where your people come from, what pay they ask for, what keeps them happy, how they quit or get hired away, and the rules on pay.",
    level: "game",
    body: [
      p(`Trucks are the part of a trucking company you can buy. People are the part you have to keep. Everyone you hire in LANES has a skill, a potential, a mood and the pay they're asking for, and any of them can leave.`),
      fromZero(
        [
          p(`Real trucking is famous for drivers changing jobs. Most drivers are paid by the mile, so a few more cents a mile at another carrier is a real raise. A driver who feels underpaid, worn out or pushed to cut corners usually doesn't argue. They just answer another carrier's ad. Carriers fight this with better pay, home time, decent equipment and respect, and the ones that get it right keep their people for years.`),
        ],
        "Why drivers move",
      ),

      h2("The pool"),
      p(`Every driver, dispatcher and manager who's looking for work is in one shared pool. ${rivals} New people join the pool each week. Most are rookies with low skill, and some (about ${pct(pool.veteranShare)}) are veterans coming back to the industry. A few people leave it each week too, because they retire or give up waiting. The game tries to keep the number of drivers in the pool near ${pct(pool.targetShare.driver)} of the number who have jobs. It also brings in more new drivers when there are trucks without one.`),
      p(`Each person has a <b>skill</b> (shown as one to five stars) and a <b>potential</b>, the skill they'll grow toward with experience. ${link("drivers")} explains what a driver's skill does on the road.`),

      h2("What people ask"),
      p(`Market pay is the going rate for someone's skill, and it goes up as skill does. For a driver, it runs from ${perMile(lab.driver.payPerMile[0])} at the lowest skill to ${perMile(lab.driver.payPerMile[1])} at the highest. For a dispatcher, it runs from ${fd(lab.dispatcher.payPerWeek[0])} to ${fd(lab.dispatcher.payPerWeek[1])} a week. ${link("managers")} lists what managers earn. All of these are multiplied by the <b>wage index</b>, which stays between ×${num(lab.wageIndex.range[0], 2)} and ×${num(lab.wageIndex.range[1], 2)}. It creeps up when few drivers are looking for work and down when a lot of them are.`),
      p(`Each person also adds their own premium on top, from ${pct(pool.personal[0] - 1)} to +${pct(pool.personal[1] - 1)} over market pay. The total is their <b>ask</b>, and nobody takes less.`),

      h2("Hiring"),
      steps([
        `Open More › Staff. An empty seat shows its best candidate, and the hiring hall below lists everyone by role.`,
        `Pick someone. You need an open truck seat to hire a driver. You don't need one for a dispatcher or a manager.`,
        `Offer their ask or more${floorOn ? `. An offer can't be under the pay floor` : ""}. They start right away${lab.busHome.enabled && lab.truckLessHomeByHub && lab.busToTruck.enabled ? `, with one exception: a driver who was let go in another city in the last ${num(lab.busToTruck.poolWeeks)} weeks takes the bus to your truck first, and you pay for the ticket` : ""}.`,
      ]),
      p(`Your offer decides how happy they are on day one. At market pay their mood starts near ${pct(BASE)}. It moves ${num(mo.payWeight)} points for every point you pay over or under that.`),
      example({
        title: `Hiring a ${"★".repeat(stars(skillA))} driver at their ask`,
        lines: [
          { say: `Market pay at that skill (wage index 1)`, fig: perMile(marketA) },
          { say: `Their own premium, at the top of the range`, fig: `×${num(pool.personal[1], 2)}` },
          { say: `Their ask`, fig: perMile(askA), op: "=" },
          { say: `A week's pay at that rate, for ${num(hi.milesPerWeek)} miles`, fig: fd(weekA) },
        ],
        result: { say: `Mood on day one`, fig: pct(moraleA), op: "=" },
        note: `If you pay a little over the ask, they start out happier. At exactly market pay, they'd start at ${pct(BASE)}.`,
      }),

      h2("Morale"),
      p(`Each week, a person's mood moves about ${pct(mo.adjust)} of the way toward a target. The target starts at ${pct(BASE)}, and these things raise or lower it:`),
      table(
        ["What", "Moves the target"],
        [
          ["Pay against market", `${num(mo.payWeight)} points for every point over or under`],
          ["Tenure", `+${pct(mo.tenurePerYear)} per year, up to +${pct(mo.tenureCap)}`],
          ["Driving a worn-out truck you own", `−${pct(mo.wornTruckPenalty)}`],
          ["A conditional or unsatisfactory safety rating", `−${pct(mo.badRatingPenalty)}`],
          ["A company that runs illegal hours or speed", `up to −${pct(mo.pushedPenalty)}. It hits people with high integrity the hardest, and those are mostly your skilled people`],
        ],
      ),
      p(`Tired drivers get unhappy too. Their mood drops a little every day they run at high fatigue (${link("fatigue-and-home")}).`),
      bars(
        [
          { label: "Start", value: BASE, tone: "plain", text: pct(BASE) },
          { label: `Paid ${pct(under)} under market`, value: BASE - mo.payWeight * under, tone: "warn", text: pct(BASE - mo.payWeight * under) },
          { label: "A year's tenure", value: BASE - mo.payWeight * under + tenure, tone: "plain", text: pct(BASE - mo.payWeight * under + tenure) },
          { label: "A conditional rating", value: target, tone: "bad", text: pct(target) },
        ],
        { max: 1, caption: "One driver's morale target, step by step." },
      ),

      h2("Quitting"),
      p(`Happy people rarely leave. When someone's mood is at half or better, the odds they'll quit in a given week are ${pct(mo.quitBase, 1)}. Below half, the odds climb quickly:`),
      table(
        ["Mood", "Odds of quitting this week"],
        [0.5, 0.4, 0.2, 0].map((m) => [pct(m), pct(quit(m), 1)]),
      ),
      list([
        ...(noticeOn
          ? [
              `Someone whose mood is under ${pct(mo.unhappyBelow)} is <b>unhappy</b>. They give notice, and they leave ${days(lab.unhappyNoticeDays)} later unless you raise their pay to their ask. The notice tells you how much that is. Until then, a rival can hire them for the same ask.`,
            ]
          : []),
          ...(noticeOn && floorOn ? [`If the market moves and someone's pay ends up under the pay floor, they give the same notice, and it tells you what the floor is.`] : []),
        `A driver with no truck to drive quits after ${num(mo.unseatedWeeks)} weeks.`,
        `A driver who's on the road finishes the load first. They leave when their truck stops at a hub.`,
        ...(memoryOn ? [`Word gets around when someone leaves unhappy. For ${days(lab.underpayMemory.days)} after that, everyone asks your company for ${pct(lab.underpayMemory.askPremium)} more.`] : []),
      ]),

      ...(floorOn
        ? [
            h2("The pay floor", "pay-floor"),
            p(`You can't pay or offer ${lab.payFloorAllStaff === true ? "anyone on your staff (drivers, dispatchers or managers)" : "anyone who drives for you"} less than ${pct(lab.payFloorShareOfMarket)} of their market pay. That's the ${term("pay-floor")}. New hires already want their full ask, so the floor usually matters later. A driver gains skill or the wage index rises, and the pay you set months ago is suddenly too low. On Staff, the pay box on each person's card shows the least you can pay them.`),
          ]
        : []),

      h2("Raises and cuts"),
      list([
        `A raise lifts someone's mood right away, but only the part that's above the most they've earned lately, and only up to a point. The weekly change does the rest.`,
        `A pay cut hurts right away. If you cut someone's pay and restore it later, they still end up less happy than they were before the cut.`,
        `If you match an offer to keep someone, then cut that pay within ${days(hi.matchedPayHoldDays)}, you've broken a promise, and they leave.`,
        ...(memoryOn && noticeOn ? [`If a raise got someone to take back their notice and you cut it while they still remember, the notice comes right back.`] : []),
      ]),

      h2("Hiring people away", "poaching"),
      p(`${term("poaching", "Poaching")} means hiring someone away from the company they work for, and it goes both ways. Anyone at another company will move for a big enough raise, as long as the offer is at least their ask. How big depends on their mood. A miserable person moves for ${pct(mo.loyalty[0])} more, and a happy one wants ${pct(mo.loyalty[1])} more.`),
      flow(
        [
          { label: "The offer", sub: "beats their pay" },
          { label: "Notice", sub: `${days(mo.noticeDays)} to match`, via: "accepted" },
          { label: "They move", sub: "at the next hub stop", tone: "accent", via: "no match" },
        ],
        { caption: "A poach from start to finish. If their employer matches the offer, they stay." },
      ),
      list([
        `Their employer hears about the offer and has ${days(mo.noticeDays)} to match it, which means paying at least as much. If they match, the person stays.`,
        `The company that hires someone away pays a ${term("sign-on-bonus")} when they move. It's ${num(hi.signOnWeeks)} weeks of the new pay.${hi.bonusHeld === true ? ` To make an offer, you need enough in cash and the Reserve to cover its bonus and the bonuses on your other open offers. If you don't have it when they're due to move, the offer is canceled and they stay where they are.` : ""}`,
        `${hi.settleAtStop ? "They move the hour their truck next stops at a hub." : "They move at the end of a day when their truck is stopped."} Nobody abandons a load.`,
      ]),
      example({
        title: `Hiring away a happy ${"★".repeat(stars(skillB))} driver`,
        lines: [
          { say: `Their pay now, at market`, fig: perMile(payB) },
          { say: `The raise it takes when their mood is ${pct(moraleB)}`, fig: `+${pct(raiseB, 1)}` },
          { say: `The offer`, fig: perMile(needB), op: "=" },
        ],
        result: { say: `Sign-on bonus: ${num(hi.signOnWeeks)} weeks at ${num(hi.milesPerWeek)} miles`, fig: fd(bonusB), op: "=" },
        note: `If the same driver were miserable, they'd move for ${perMile(payB * (1 + mo.loyalty[0]))}, or for their ask if that's more. The Hire away list shows how happy each person is at their current job.`,
      }),
      julia(`The best way I know to keep people is boring. Pay them what they're worth before someone else does.`),

      h2("Letting people go"),
      p(`You can let anyone go from their card on Staff. Open its <b>Pay, seat, let go</b> section. If you hired them within the last ${days(hi.severanceWithinDays)}, you owe severance, which is ${num(hi.severanceWeeks)} weeks of ${hi.severanceFromPeak === true ? "the most you've paid them or their current pay, whichever is more" : "their pay"}. After that it doesn't cost you anything except an empty seat. If you go broke or lose your authority, everyone is let go right away.`),

      inLanes({ screen: "More › Staff", control: "a person, the hiring hall, Hire away" }, [
        list([
          `<b>Your people:</b> each card shows the person's mood and the main reason for it ("paid 4% under market", "tired"). Open its <b>Pay, seat, let go</b> section to set their pay and seat or to let them go. Their own page lets you give a raise, and it has <b>Match</b> when another company has made them an offer.`,
          `<b>Hiring hall:</b> drivers, dispatchers${cfg.labor.managers.enabled ? ", managers" : ""} and <b>Hire away</b>, with what each person asks for, or what it would take to hire them away.`,
          `<b>How hiring works:</b> the section at the bottom, which shows the wage index.`,
        ]),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>Pay is morale.</b> Nothing else you control moves it as much. A small raise for a good driver is cheap next to a sign-on bonus for their replacement.`,
        `<b>Skill grows, and so does the ask.</b> The rookie you trained turns into a veteran, and other companies will pay them like one. Give them a raise before a rival does.`,
        `<b>People notice how you run things.</b> A poor safety rating or running outside the rules makes people unhappier every week, and it hits your best people the hardest (${link("how-you-run")}).`,
        `<b>Unhappy people are cheap to steal.</b> That works both ways, so keep an eye on your own people and look for your rivals' unhappy ones.`,
      ]),
      h2("Common mistakes"),
      list([
        `Hiring someone at their ask and never checking on them again until they give notice.`,
        `Matching an offer, then trimming the pay back a month later.`,
        `Letting go of someone you hired last week. The severance is two weeks' pay, and you get nothing for it.`,
        `Making an offer when you can't keep enough money on hand for the bonus.`,
      ]),
      p(`Read ${link("managers")} before this one and ${link("auto-staff")} after it.`),
    ],
  });
};
