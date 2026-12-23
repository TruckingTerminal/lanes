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
    ? `In the shared world, everyone else hiring is another person's company; in a private test world, the stand-ins the game runs hire too.`
    : `Everyone hires from it: the other players' companies and the AI companies alike.`;

  return article({
    id: "hiring-and-keeping",
    section: "staff",
    title: "Hiring and keeping people",
    summary: "Where your people come from, what they ask, what keeps them happy, how they quit or get hired away, and the rules on pay.",
    level: "game",
    body: [
      p(`Trucks are the part of a trucking company you can buy. People are the part you have to keep. Everyone you hire in LANES is a person with a skill, a potential, an asking pay and a mood, and every one of them can leave.`),
      fromZero(
        [
          p(`Real trucking is famous for drivers changing jobs. Pay is mostly by the mile, a few cents more down the road is a real raise, and a driver who feels underpaid, worn out or pushed to cut corners usually doesn't argue: they just answer another carrier's ad. Carriers fight it with pay, home time, decent equipment and respect, and the ones that get it right keep their people for years.`),
        ],
        "Why drivers move",
      ),

      h2("The pool"),
      p(`Everyone looking for work sits in one shared pool: drivers, dispatchers and managers. ${rivals} Each week the pool takes in newcomers, mostly rookies of low skill and some veterans coming back to the industry (about ${pct(pool.veteranShare)} of them), and loses a few people who retire or give up waiting. It aims to stay near ${pct(pool.targetShare.driver)} of the drivers in work, so the pool refills faster when seats go empty.`),
      p(`Each person has a <b>skill</b> (shown as one to five stars) and a <b>potential</b>, the skill they'll grow toward with experience. ${link("drivers")} has what a driver's skill does on the road.`),

      h2("What people ask"),
      p(`Market pay rises with skill. A driver's runs from ${perMile(lab.driver.payPerMile[0])} at the lowest skill to ${perMile(lab.driver.payPerMile[1])} at the highest; a dispatcher's from ${fd(lab.dispatcher.payPerWeek[0])} to ${fd(lab.dispatcher.payPerWeek[1])} a week; ${link("managers")} has theirs. All of it moves with the <b>wage index</b>, between ×${num(lab.wageIndex.range[0], 2)} and ×${num(lab.wageIndex.range[1], 2)}: it creeps up when few drivers are looking for work, and down when many are.`),
      p(`On top, each person asks a premium of their own, from ${pct(pool.personal[0] - 1)} to +${pct(pool.personal[1] - 1)} over market. That's their <b>ask</b>, and nobody takes less.`),

      h2("Hiring"),
      steps([
        `Open More › Staff. An empty seat shows its best candidate; the hiring hall below lists everyone, by role.`,
        `Pick someone. A driver needs a truck seat to go to; a dispatcher or manager doesn't.`,
        `Offer their ask or more${floorOn ? `, and never under the pay floor` : ""}. They start at once${lab.busHome.enabled && lab.truckLessHomeByHub && lab.busToTruck.enabled ? `; a driver let go in another city within the last ${num(lab.busToTruck.poolWeeks)} weeks first rides the bus to your truck, at your cost` : ""}.`,
      ]),
      p(`How happy they start depends on the offer: their mood begins near ${pct(BASE)} at market pay and moves ${num(mo.payWeight)} points for every point you pay over or under it.`),
      example({
        title: `Hiring a ${"★".repeat(stars(skillA))} driver at their ask`,
        lines: [
          { say: `Market pay at that skill (wage index 1)`, fig: perMile(marketA) },
          { say: `Their own premium, the top of the range`, fig: `×${num(pool.personal[1], 2)}` },
          { say: `Their ask`, fig: perMile(askA), op: "=" },
          { say: `A week of it, at ${num(hi.milesPerWeek)} miles`, fig: fd(weekA) },
        ],
        result: { say: `Mood on day one`, fig: pct(moraleA), op: "=" },
        note: `Paying a little over the ask buys a happier start. Paying exactly market would start them at ${pct(BASE)}.`,
      }),

      h2("Morale"),
      p(`Each week a person's mood drifts about ${pct(mo.adjust)} of the way toward a target. The target starts at ${pct(BASE)} and moves with:`),
      table(
        ["What", "Moves the target"],
        [
          ["Pay against market", `${num(mo.payWeight)} points for every point over or under`],
          ["Tenure", `+${pct(mo.tenurePerYear)} a year, up to +${pct(mo.tenureCap)}`],
          ["Driving a worn-out truck you own", `−${pct(mo.wornTruckPenalty)}`],
          ["A conditional or unsatisfactory safety rating", `−${pct(mo.badRatingPenalty)}`],
          ["A company that runs illegal hours or speed", `up to −${pct(mo.pushedPenalty)}; the most for people of high integrity, who are mostly the skilled ones`],
        ],
      ),
      p(`Tired drivers lose mood too, a little every day they run at high fatigue (${link("fatigue-and-home")}).`),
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
      p(`Settled people rarely leave: at half mood or better, the weekly odds are ${pct(mo.quitBase, 1)}. Below half they climb quickly:`),
      table(
        ["Mood", "Odds of quitting this week"],
        [0.5, 0.4, 0.2, 0].map((m) => [pct(m), pct(quit(m), 1)]),
      ),
      list([
        ...(noticeOn
          ? [
              `Under ${pct(mo.unhappyBelow)} someone is <b>unhappy</b>: they give notice, and leave ${days(lab.unhappyNoticeDays)} later unless you raise their pay to their ask. The notice says the figure. Meanwhile a rival can hire them at that ask.`,
            ]
          : []),
          ...(noticeOn && floorOn ? [`If the market moves and leaves someone's pay under the pay floor, they give the same notice, naming the floor.`] : []),
        `A driver with no truck to drive walks after ${num(mo.unseatedWeeks)} weeks.`,
        `Someone on the road finishes the load first: they leave when their truck stops at a hub.`,
        ...(memoryOn ? [`Someone who leaves unhappy talks. For ${days(lab.underpayMemory.days)}, everyone asks your company ${pct(lab.underpayMemory.askPremium)} more.`] : []),
      ]),

      ...(floorOn
        ? [
            h2("The pay floor", "pay-floor"),
            p(`Nobody ${lab.payFloorAllStaff === true ? "on your staff, drivers, dispatchers or managers," : "driving for you"} may be paid or offered less than ${pct(lab.payFloorShareOfMarket)} of their market pay. That's the ${term("pay-floor")}. Since a hire already wants their ask, the floor mostly bites later: a driver gains skill, or the wage index rises, and pay you set months ago is suddenly under it. The pay box on each person's card on Staff shows their least.`),
          ]
        : []),

      h2("Raises and cuts"),
      list([
        `A raise lifts a mood at once, but only for pay above the most they've earned lately, and only so far; the weekly drift does the rest.`,
        `A cut stings at once. Cutting pay and restoring it later leaves someone worse off than before, never back where they were.`,
        `Cutting pay you matched to keep someone, within ${days(hi.matchedPayHoldDays)} of the match, is a broken promise: they leave.`,
        ...(memoryOn && noticeOn ? [`Cutting the raise that withdrew an unhappy notice, while they still remember it, puts the notice back at once.`] : []),
      ]),

      h2("Hiring people away", "poaching"),
      p(`${term("poaching", "Poaching")} goes both ways. Anyone working for another company will move for enough of a raise, and at least their ask. How much is enough depends on their mood: a miserable person moves for ${pct(mo.loyalty[0])} more, a happy one wants ${pct(mo.loyalty[1])}.`),
      flow(
        [
          { label: "The offer", sub: "beats their pay" },
          { label: "Notice", sub: `${days(mo.noticeDays)} to match`, via: "accepted" },
          { label: "They move", sub: "at the next hub stop", tone: "accent", via: "no match" },
        ],
        { caption: "A poach, start to finish. A match ends it: they stay." },
      ),
      list([
        `Their employer is told and has ${days(mo.noticeDays)} to match. Matching means paying at least the offer. If they match, the person stays.`,
        `The company that hires someone away pays a ${term("sign-on-bonus")}: ${num(hi.signOnWeeks)} weeks of the new pay, when they move.${hi.bonusHeld === true ? ` You make an offer only while you hold its bonus, with the bonuses of your other open offers, in cash and the Reserve. If you no longer hold it when they're due to move, the offer lapses and they stay put.` : ""}`,
        `${hi.settleAtStop ? "They move the hour their truck next stops at a hub." : "They move at a day's close with their truck stopped."} Nobody abandons a load.`,
      ]),
      example({
        title: `Hiring away a happy ${"★".repeat(stars(skillB))} driver`,
        lines: [
          { say: `Their pay now, at market`, fig: perMile(payB) },
          { say: `The raise it takes at ${pct(moraleB)} mood`, fig: `+${pct(raiseB, 1)}` },
          { say: `The offer`, fig: perMile(needB), op: "=" },
        ],
        result: { say: `Sign-on bonus: ${num(hi.signOnWeeks)} weeks at ${num(hi.milesPerWeek)} miles`, fig: fd(bonusB), op: "=" },
        note: `The same driver, miserable, would move for ${perMile(payB * (1 + mo.loyalty[0]))}, or their ask if that's more. The Hire away list shows how each person feels where they are.`,
      }),
      julia(`The best retention plan I know is boring: pay people what they're worth before someone else does.`),

      h2("Letting people go"),
      p(`You can let anyone go from their card on Staff, in its <b>Pay, seat, let go</b> fold. Within ${days(hi.severanceWithinDays)} of hiring them it costs severance: ${num(hi.severanceWeeks)} weeks of ${hi.severanceFromPeak === true ? "the most you paid them, or their pay, whichever is more" : "their pay"}. After that it costs nothing but the seat. Going broke, or losing your authority, lets everyone go at once.`),

      inLanes({ screen: "More › Staff", control: "a person, the hiring hall, Hire away" }, [
        list([
          `<b>Your people:</b> each card shows mood and the one reason behind it ("paid 4% under market", "tired"). Its <b>Pay, seat, let go</b> fold sets their pay and seat and lets them go; their own page has a raise, and <b>Match</b> when someone's made an offer.`,
          `<b>Hiring hall:</b> drivers, dispatchers${cfg.labor.managers.enabled ? ", managers" : ""} and <b>Hire away</b>, with what each one asks, or what an offer would take.`,
          `<b>How hiring works:</b> the fold at the foot, with the wage index.`,
        ]),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>Pay is morale.</b> It's the largest lever by far. A small raise to a good driver is cheap next to a sign-on bonus for their replacement.`,
        `<b>Skill grows, and so does the ask.</b> A rookie you trained becomes a veteran the market wants to pay like one. Raise them before a rival does.`,
        `<b>How you run shows.</b> A poor safety rating, or a company running outside the rules, costs mood every week, most of all among your best people (${link("how-you-run")}).`,
        `<b>Unhappy people are cheap to steal.</b> That cuts both ways: watch your own, and look for theirs.`,
      ]),
      h2("Common mistakes"),
      list([
        `Hiring at the ask and never looking again, until the notice arrives.`,
        `Matching an offer, then trimming the pay back a month later.`,
        `Letting go someone hired last week: severance is a fortnight's pay for nothing.`,
        `Making an offer you can't hold the bonus for.`,
      ]),
      p(`Before this: ${link("managers")}. After it: ${link("auto-staff")}.`),
    ],
  });
};
