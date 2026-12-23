import { ask, fig, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * 8.4: weigh the policy's costs. The three settings and what each one costs: consequences only (the outline's rule), and
 * nothing on how a rule might be broken unnoticed.
 */
export const HOW_YOU_RUN = lesson({
  id: "how-you-run",
  course: "safety",
  title: "How you run",
  aim: "Read the company's policy on hours, speed and maintenance, and weigh what each setting past legal would cost.",
  minutes: 5,
  wiki: "how-you-run",
  steps: [
    say("Every company has a policy for how its trucks run: driving hours, speed and maintenance. Every one starts on legal hours, legal speed and full maintenance. That breaks no rule and adds nothing of its own to the odds of a crash. The other settings exist because real carriers face the same temptation.", {
      mood: "wave",
    }),
    show("company.policy.hours", (x) => `Driving hours. Legal is ${x.cfg.hos.drivingHoursPerDay} hours a day. The others are ${x.cfg.hos.drivingHoursPerDay + x.cfg.safety.hos.overHours} hours, on hot loads or every day, on a log that says otherwise. A team truck needs none of that: two drivers run ${x.cfg.safety.hos.teamHours} hours a day, legally.`, {
      open: go.to("company.policy.hours"),
      notHere: "This would be the Driving hours choice in the Policy part of Company's Safety and authority fold. Company opens once you've booked your first load or placed your first bid, and every company starts on Legal.",
      mood: "point",
    }),
    say((x) => {
      const k = x.cfg.safety.crash;
      const o = x.cfg.safety.enforcement.oosHours.hos;
      return `What extra hours cost: each hour past the limit adds ${fig.pct(k.fatiguePerOverHour)} to the crash odds, and a crash with them behind it is your fault ${fig.pct(k.atFaultWithViolation)} of the time. A driver found over the hours is put out of service for ${o} hours. An auditor fines each day of false logs. And drivers tire fast.`;
    }),
    // As the Speed choice says it (Company.tsx: "averages about 50 mph", "56 mph"): safety.ts mphFor runs each road at its own
    // speed and a speeding truck at fastMph / avgMph of it, so the trip is that much quicker.
    show("company.policy.speed", (x) => `Speed. A legal pace averages about ${x.cfg.hos.avgMph} mph over a trip. The others run ${x.cfg.safety.speed.fastMph} mph, on hot loads or always: a trip about ${fig.pct(x.cfg.safety.speed.fastMph / x.cfg.hos.avgMph - 1)} quicker.`, {
      open: go.to("company.policy.speed"),
      notHere: "This would be the Speed choice in the Policy part of Company's Safety and authority fold. Company opens once you've booked your first load or placed your first bid.",
    }),
    say((x) => `What speed costs: crash odds ${x.cfg.safety.crash.fastMult.toFixed(1)} times as high, and deadlier when they happen. Police stop a fast truck far more often, and a ticket is points on your record and a fine.`),
    show("company.policy.maint", (x) => `Maintenance. Full keeps the trucks sound. Deferred makes preventive maintenance ${fig.pct(1 - x.cfg.safety.maintenance.deferredCostMult)} cheaper, while defects quietly pile up.`, {
      open: go.to("company.policy.maint"),
      notHere: "This would be the Maintenance choice in the Policy part of Company's Safety and authority fold. Company opens once you've booked your first load or placed your first bid.",
    }),
    say((x) => {
      const m = x.cfg.safety.maintenance;
      return `What deferring costs: defects about ${Math.round(m.defectPer1000Mi.deferred / m.defectPer1000Mi.full)} times as often, each adding to breakdowns and crash odds until it's fixed. An inspector who finds one fines it and may park the truck. An auditor fines each week of it found in the records.`;
    }),
    say((x) => `And the company pays twice more. Running illegal hours or speed takes up to ${fig.pct(x.cfg.labor.morale.pushedPenalty)} off your people's mood target, every week, most among the skilled. Points lead to alerts, alerts to audits, and a poor rating to dearer insurance and fewer loads. Back to Legal takes effect at once; the record fades with time.`),
    ask("Is speeding on hot loads only a safe middle ground?", [
      right("No: while it runs, it's speeding like any other.", "Right. Same crash odds, same chance of a stop and a ticket, the same weight on your people's mood. Fewer hours of it, not a different thing."),
      wrong("Yes: hot loads are exempt from the limits.", "No load is exempt. The setting only decides when your trucks speed, not whether it counts."),
      wrong("Yes: only the driver bears the risk.", "The company pays the fines, the settlements and the insurance, and the record is the company's."),
    ]),
    say("Legal isn't the noble option. It's the one with no surprises, and surprises in trucking are rarely the nice kind.", { mood: "idle" }),
  ],
});
