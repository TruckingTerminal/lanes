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
    : `The AI companies choose from the same three settings. Some of them run outside the rules, and their records and ratings show it.`;
  return article({
    id: "how-you-run",
    section: "safety",
    title: "How you run: the company's policy",
    summary: "The three settings for hours, speed and maintenance, and what each choice risks and costs.",
    level: "game",
    body: [
      p(`Every company has a policy for how its trucks run: driving hours, speed and maintenance. Every company starts on <b>Legal hours, legal speed and full maintenance</b>, and that's the default. It breaks no law and adds nothing to the odds of a crash. An inspector finds no hours or speeding to fine, an auditor finds no falsified logs or skipped weeks, and with the odd defect fixed as it comes there's nothing left to fine at all. It never costs you a driver's goodwill either.`),
      p(`The other settings exist because real carriers face the same temptation. Each one breaks the law. This article says what each buys and what it costs, so the choice is an informed one and the answer is easy.`),
      julia(`Legal isn't the noble option. It's the one with no surprises.`, "calm"),

      h2("The three settings"),
      table(
        ["Setting", "Legal", "The others", "What the others buy"],
        [
          ["Driving hours", `${hours(legalH)} a day`, `${hours(overH)} on hot loads; ${hours(overH)} every day`, `${hours(sf.hos.overHours)} more at the wheel a day, on falsified logs. A team never needs it: two drivers run ${hours(sf.hos.teamHours)} a day legally.`],
          ["Speed", `A legal pace, about ${mph(avg)} over a trip`, `${mph(fast)} on hot loads; ${mph(fast)} always`, `A trip about ${pct(quicker)} quicker.`],
          ["Maintenance", "Full", "Deferred", `Preventive maintenance ${pct(saved)} cheaper.`],
        ],
      ),
      p(`The "hot loads" settings apply only while a truck works a ${link("hot-loads-and-teams", "hot load")}. The rest of the time it runs legal.`),

      h2("Falsified hours"),
      p(`Driving ${hours(overH)} a day means a log that says otherwise. What it costs:`),
      list([
        `<b>Crashes.</b> Every hour past the limit adds ${pct(k.fatiguePerOverHour)} to the odds while it's driven. A crash with tired hours behind it is ${num(k.fatalWorseMult, 1)} times as likely to kill someone and ${pct(k.atFaultWithViolation)} likely to be your fault, and a jury multiplies the settlement by ${num(k.negligenceMult[0])} to ${num(k.negligenceMult[1])}.`,
        `<b>A crime, if the worst happens.</b> A fatal at-fault crash on falsified hours revokes the authority, seizes everything and jails the people who ran the truck that way (${link("crashes")}).`,
        `<b>Tired drivers.</b> Days over ${hours(cfg.fatigue.longDayHours)} at the wheel build fatigue${legalH > cfg.fatigue.longDayHours ? `, and a ${hours(overH)} day builds it ${num((overH - cfg.fatigue.longDayHours) / (legalH - cfg.fatigue.longDayHours))} times as fast as a legal one` : ""}, more with each long day in a row. Tired drivers crash more, drive slower and lose heart (${link("fatigue-and-home")}).`,
        `<b>Inspections.</b> A driver found over the hours is put out of service for ${hours(e.oosHours.hos)}, and the record takes ${num(e.points.hos + e.points.falseLog)} hours points. A falsified log found costs ${num(e.points.falseLog)} points and a fine${scaled ? ` of at least ${times} times what those extra hours earned` : ` of ${fd(e.fines.falseLog[0])} to ${fd(e.fines.falseLog[1])}`}.`,
        `<b>Audits.</b> An auditor fines each day of falsified logs found${scaled ? `, again at least ${times} times what it earned` : ` ${fd(rv.fines.falseLogDay)}`}, adds ${pct(rv.surchargePerFinding)} to your insurance for each, and puts it on the record (${link("reviews-and-ratings")}).`,
      ]),

      h2("Speeding"),
      list([
        `<b>Crashes.</b> Odds ×${num(k.fastMult, 1)}, deadlier when they happen, and ${pct(k.atFaultWithViolation)} likely to be your fault.`,
        `<b>Police.</b> A speeding truck is stopped ${num(e.fastStopMult, 1)} times as often, and a stopped one is ticketed ${pct(e.speedingTicket)} of the time: ${num(e.points.speeding)} unsafe-driving points and a fine${scaled ? ` of at least ${times} times what the speed earned that day` : ` of ${fd(e.fines.speeding[0])} to ${fd(e.fines.speeding[1])}`}.`,
      ]),

      h2("Deferred maintenance"),
      list([
        `<b>Defects.</b> On full maintenance a truck picks up a defect now and then. Deferred, about ${num(mt.defectPer1000Mi.deferred / mt.defectPer1000Mi.full)} times as often, and more as it wears. Each defect adds ${pct(mt.breakdownPerDefect)} to breakdowns and ${pct(mt.crashPerDefect)} to crash odds until it's fixed at ${fd(mt.fixFdPerDefect)}.`,
        `<b>Inspections.</b> A defect found is ${num(e.points.defect)} points and a fine of ${fd(e.fines.defect[0])} to ${fd(e.fines.defect[1])}, and can park the truck for a roadside repair (${link("inspections")}).`,
        `<b>Audits.</b> Deferred maintenance leaves its trace in the maintenance records. An auditor fines each week of it found${scaled ? `, at least ${times} times what it saved` : ` ${fd(rv.fines.maintenanceWeek)}`}, and adds ${pct(rv.surchargePerFinding)} to your insurance for each.${mt.deferredAnyDay === true ? " A week counts if any day of it ran on deferred, even if you switch back before it ends." : ""}`,
        `<b>A crime, if the worst happens.</b> A fatal at-fault crash with ${num(mt.knowinglyUnsafeDefects)} or more defects on the truck is treated like one on falsified hours.`,
      ]),

      h2("What any of it does to the company"),
      h3("Your people"),
      p(`A company that runs illegal hours or speed takes up to ${pct(cfg.labor.morale.pushedPenalty)} off its people's morale target, every week, whatever they're paid. The skilled ones mind most, and they're the ones other companies want to hire away (${link("hiring-and-keeping")}).`),
      h3("Your record, and everything it touches"),
      p(`Points lead to ${link("safety-record", "alerts")}, alerts to an audit, and a poor rating to dearer insurance, fewer posters who'll load you, ${cfg.contracts.closedToBadRating ? "no contract offers, " : ""}more time in weigh-station bays and, in the end, a revoked authority (${link("shutdowns")}).`),
      h3("Going back"),
      p(`Setting the policy back to Legal takes effect at once. What's already on the record stays and fades with time, like any other entry.`),

      inLanes({ screen: "More › Company", control: "Safety and authority › Policy" }, [
        p(`Three drop-downs (<b>Driving hours</b>, <b>Speed</b>, <b>Maintenance</b>) and <b>Set policy</b>. A line under each says what the current choice means. Choosing anything but Legal asks you to confirm first, on a card that says what that choice tends to cost. ${others}`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Leave it on Legal.</b> It's the default for a reason.`,
        `<b>Win hot loads with teams.</b> Two drivers make a tight window legally, with none of the above (${link("hot-loads-and-teams")}).`,
        `<b>Fix defects as they come.</b> Full maintenance plus a fixed truck is the cheapest way to keep a record clean.`,
        `<b>Watch the record</b> on the same card. It says more about how a company runs than any policy setting.`,
      ]),
      p(`Before this: ${link("shutdowns")}. After it: ${link("reputation")}. A new company's first ${days(rv.newEntrantDay)} end in an audit, the first test of all this (${link("reviews-and-ratings")}).`),
    ],
  });
};
