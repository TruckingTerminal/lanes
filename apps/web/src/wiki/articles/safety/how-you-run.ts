import type { EconomyConfig } from "@lanes/config";
import { article, days, fd, h2, h3, hours, inLanes, julia, link, list, mph, num, p, pct, table } from "../../kit.js";

/**
 * L6: the company's policy on hours, speed and maintenance: what each setting buys, risks and costs. Consequences only
 * (the outline's rule): nothing here on how a rule is broken unnoticed. Engine safety.ts, labor.ts weeklyLabor; config
 * safety.hos, safety.speed, safety.maintenance, safety.enforcement, safety.review, safety.crash.
 */
export default (cfg: EconomyConfig) => {
  const sf = cfg.safety;
  const e = sf.enforcement;
  const rv = sf.review;
  const k = sf.crash;
  const mt = sf.maintenance;
  const legalH = cfg.hos.drivingHoursPerDay;
  const overH = legalH + sf.hos.overHours;
  const fast = sf.speed.fastMph;
  const avg = cfg.hos.avgMph;
  const quicker = fast / avg - 1;
  const saved = 1 - mt.deferredCostMult;
  const scaled = e.fineEarnedMult > 0;
  const times = num(e.fineEarnedMult);
  const humansOnly = cfg.population.humansOnly?.enabled === true;
  const others = humansOnly
    ? `In a private test world, the stand-in companies the game runs choose from the same three settings.`
    : `The game's own companies choose from the same three settings. Some of them run outside the rules, and their records and ratings show it.`;
  return article({
    id: "how-you-run",
    section: "safety",
    title: "How you run: the company's policy",
    summary: "The three settings for hours, speed and maintenance, and what each choice risks and costs.",
    level: "game",
    body: [
      p(`Every company has a policy for how its trucks run: driving hours, speed and maintenance. Every company starts on <b>legal hours, legal speed and full maintenance</b>, and that's the default. It doesn't break any laws or raise the odds of a crash. An inspector won't find hours or speeding to fine, and an auditor won't find falsified logs or skipped weeks of maintenance. If you also fix the occasional defect as it comes up, there's nothing left to fine at all. It never costs you a driver's goodwill, either.`),
      p(`The other settings are there because real carriers face the same temptation. Each one breaks the law. This article explains what each one gets you and what it costs, so you can make an informed choice. The answer is easy.`),
      julia(`Legal isn't the noble option. It's the one with no surprises.`, "calm"),

      h2("The three settings"),
      table(
        ["Setting", "Legal", "The others", "What the others buy"],
        [
          ["Driving hours", `${hours(legalH)} per day`, `${hours(overH)} on hot loads; ${hours(overH)} every day`, `${hours(sf.hos.overHours)} more driving a day, on falsified logs. A team never needs it, because two drivers can legally run ${hours(sf.hos.teamHours)} a day.`],
          ["Speed", `A legal pace, about ${mph(avg)} over a trip`, `${mph(fast)} on hot loads; ${mph(fast)} always`, `A trip that's about ${pct(quicker)} faster.`],
          ["Maintenance", "Full", "Deferred", `Preventive maintenance ${pct(saved)} cheaper.`],
        ],
      ),
      p(`The "hot loads" settings only apply while a truck is working a ${link("hot-loads-and-teams", "hot load")}. The rest of the time, it runs legal.`),

      h2("Falsified hours"),
      p(`A driver can't log ${hours(overH)} a day legally, so the log, the record of their hours, has to be false. Here's what that costs you:`),
      list([
        `<b>Crashes.</b> Every hour a driver runs past the limit adds ${pct(k.fatiguePerOverHour)} to the odds, until they stop and rest. If extra hours were behind a crash, it's ${num(k.fatalWorseMult, 1)} times as likely to kill someone and ${pct(k.atFaultWithViolation)} likely to be your fault. A jury also multiplies the settlement by ${num(k.negligenceMult[0])} to ${num(k.negligenceMult[1])}.`,
        `<b>A crime, if the worst happens.</b> After a fatal at-fault crash on falsified hours, your authority is revoked, everything is seized, and the people who ran the truck that way go to jail (${link("crashes")}).`,
        `<b>Tired drivers.</b> Driving more than ${hours(cfg.fatigue.longDayHours)} in a day builds fatigue${legalH > cfg.fatigue.longDayHours ? `, and a ${hours(overH)} day builds it ${num((overH - cfg.fatigue.longDayHours) / (legalH - cfg.fatigue.longDayHours))} times as fast as a legal one` : ""}. It builds faster with each long day in a row. Tired drivers crash more, drive slower and get unhappy (${link("fatigue-and-home")}).`,
        `<b>Inspections.</b> A driver who's caught over the limit is put out of service, which means they have to stop, for ${hours(e.oosHours.hos)}. Your record gets ${num(e.points.hos + e.points.falseLog)} hours points. If the inspector finds a falsified log, that costs ${num(e.points.falseLog)} points and a fine${scaled ? ` of at least ${times} times what those extra hours earned` : ` of ${fd(e.fines.falseLog[0])} to ${fd(e.fines.falseLog[1])}`}.`,
        `<b>Audits.</b> An auditor fines you for each day of falsified logs they find${scaled ? `, again at least ${times} times what it earned` : ` (${fd(rv.fines.falseLogDay)} a day)`}. Each one also adds ${pct(rv.surchargePerFinding)} to your insurance and goes on your record (${link("reviews-and-ratings")}).`,
      ]),

      h2("Speeding"),
      list([
        `<b>Crashes.</b> The odds are ×${num(k.fastMult, 1)}. When a crash does happen, it's deadlier, and it's ${pct(k.atFaultWithViolation)} likely to be your fault.`,
        `<b>Police.</b> A speeding truck gets stopped ${num(e.fastStopMult, 1)} times as often, and ${pct(e.speedingTicket)} of those stops end in a ticket. A ticket is ${num(e.points.speeding)} unsafe-driving points and a fine${scaled ? ` of at least ${times} times what the speed earned that day` : ` of ${fd(e.fines.speeding[0])} to ${fd(e.fines.speeding[1])}`}.`,
      ]),

      h2("Deferred maintenance"),
      list([
        `<b>Defects.</b> On full maintenance, a truck picks up a defect now and then. On deferred, it happens about ${num(mt.defectPer1000Mi.deferred / mt.defectPer1000Mi.full)} times as often, and more as the truck wears. Each defect adds ${pct(mt.breakdownPerDefect)} to the odds of a breakdown and ${pct(mt.crashPerDefect)} to the odds of a crash until you fix it for ${fd(mt.fixFdPerDefect)}.`,
        `<b>Inspections.</b> Each defect an inspector finds is ${num(e.points.defect)} points and a fine of ${fd(e.fines.defect[0])} to ${fd(e.fines.defect[1])}, and it can park the truck for a roadside repair (${link("inspections")}).`,
        `<b>Audits.</b> Deferred maintenance shows up in the maintenance records. An auditor fines you for each week of it they find${scaled ? `, at least ${times} times what it saved` : ` (${fd(rv.fines.maintenanceWeek)} a week)`}. Each one also adds ${pct(rv.surchargePerFinding)} to your insurance.${mt.deferredAnyDay === true ? " A week counts if you ran on deferred for any day of it, even if you switched back before it ended." : ""}`,
        `<b>A crime, if the worst happens.</b> A fatal at-fault crash with ${num(mt.knowinglyUnsafeDefects)} or more defects on the truck is treated the same as one on falsified hours.`,
      ]),

      h2("What breaking the rules does to your company", "what-any-of-it-does-to-the-company"),
      h3("Your people"),
      p(`Running illegal hours or speeds takes up to ${pct(cfg.labor.morale.pushedPenalty)} off your people's morale target every week, no matter what you pay them. Your skilled people mind it the most, and they're the ones other companies want to hire away (${link("hiring-and-keeping")}).`),
      h3("Your record, and everything it touches"),
      p(`Points lead to ${link("safety-record", "alerts")}, and alerts lead to an audit. A poor rating means more expensive insurance, fewer companies that will give you loads, ${cfg.contracts.closedToBadRating ? "no contract offers, " : ""}more time in weigh-station bays and, in the end, a revoked authority (${link("shutdowns")}).`),
      h3("Going back"),
      p(`When you set the policy back to Legal, it takes effect right away. What's already on your record stays there and fades with time, like any other entry.`),

      inLanes({ screen: "More › Company", control: "Safety and authority › Policy" }, [
        p(`You'll find three drop-downs (<b>Driving hours</b>, <b>Speed</b>, <b>Maintenance</b>) and <b>Set policy</b>. A line under each drop-down says what the current choice means. If you choose anything but Legal, a card tells you what that choice tends to cost and asks you to confirm. ${others}`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Leave it on Legal.</b> It's the default for a reason.`,
        `<b>Win hot loads with teams.</b> Two drivers can make a tight window legally, with none of the trouble above (${link("hot-loads-and-teams")}).`,
        `<b>Fix defects as they come up.</b> Full maintenance and quick repairs are the cheapest way to keep your record clean.`,
        `<b>Watch your record</b> on the same card. It says more about how a company runs than any policy setting.`,
      ]),
      p(`Before this: ${link("shutdowns")}. After it: ${link("reputation")}. After its first ${days(rv.newEntrantDay)}, a new company gets an audit, the first test of all this (${link("reviews-and-ratings")}).`),
    ],
  });
};
