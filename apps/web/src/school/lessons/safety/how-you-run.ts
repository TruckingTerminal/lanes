import { ask, fig, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * 8.4: weigh the policy's costs. The three settings and what each one costs: consequences only (the outline's rule), and
 * nothing on how a rule might be broken unnoticed.
 */
export const HOW_YOU_RUN = lesson({
  id: "how-you-run",
  course: "safety",
  title: "How you run",
  aim: "Read your company's policy on hours, speed and maintenance, and weigh what each setting past legal would cost you.",
  minutes: 5,
  wiki: "how-you-run",
  steps: [
    say("Every company has a policy for how its trucks run: driving hours, speed and maintenance. Every company starts on legal hours, legal speed and full maintenance. Those settings break no rules and add nothing to the odds of a crash. The other settings are here because real carriers face the same temptation.", {
      mood: "wave",
    }),
    show("company.policy.hours", (x) => `This is Driving hours. Legal is ${x.cfg.hos.drivingHoursPerDay} hours a day. The other settings run ${x.cfg.hos.drivingHoursPerDay + x.cfg.safety.hos.overHours} hours, on hot loads or every day, with a log that says otherwise. A team truck doesn't need any of that: two drivers run ${x.cfg.safety.hos.teamHours} hours a day, legally.`, {
      open: go.to("company.policy.hours"),
      notHere: "This would be the Driving hours choice, in the Policy part of Company's Safety and authority section. Company opens once you've booked your first load or placed your first bid, and every company starts on Legal.",
      mood: "point",
    }),
    say((x) => {
      const k = x.cfg.safety.crash;
      const o = x.cfg.safety.enforcement.oosHours.hos;
      return `Here's what extra hours cost. Each hour past the limit adds ${fig.pct(k.fatiguePerOverHour)} to crash odds, and if those hours are behind a crash, it's your fault ${fig.pct(k.atFaultWithViolation)} of the time. A driver caught over the hours is put out of service, off the road, for ${o} hours. An auditor fines each day of false logs. And drivers tire fast.`;
    }),
    // As the Speed choice says it (Company.tsx: "averages about 50 mph", "56 mph"): safety.ts mphFor runs each road at its own
    // speed and a speeding truck at fastMph / avgMph of it, so the trip is that much quicker.
    show("company.policy.speed", (x) => `This is Speed. A legal pace averages about ${x.cfg.hos.avgMph} mph over a trip. The other settings run ${x.cfg.safety.speed.fastMph} mph, on hot loads or always, which makes a trip about ${fig.pct(x.cfg.safety.speed.fastMph / x.cfg.hos.avgMph - 1)} quicker.`, {
      open: go.to("company.policy.speed"),
      notHere: "This would be the Speed choice, in the Policy part of Company's Safety and authority section. Company opens once you've booked your first load or placed your first bid.",
    }),
    say((x) => `Here's what speed costs. Your crash odds are ${x.cfg.safety.crash.fastMult.toFixed(1)} times as high, and the crashes are deadlier when they happen. Police stop a fast truck far more often, and a ticket means a fine and points on your record.`),
    show("company.policy.maint", (x) => `This is Maintenance. Full keeps the trucks sound. Deferred makes preventive maintenance ${fig.pct(1 - x.cfg.safety.maintenance.deferredCostMult)} cheaper, while defects quietly pile up.`, {
      open: go.to("company.policy.maint"),
      notHere: "This would be the Maintenance choice, in the Policy part of Company's Safety and authority section. Company opens once you've booked your first load or placed your first bid.",
    }),
    say((x) => {
      const m = x.cfg.safety.maintenance;
      return `Here's what deferring costs. You get defects about ${Math.round(m.defectPer1000Mi.deferred / m.defectPer1000Mi.full)} times as often, and each one raises the odds of breakdowns and crashes until it's fixed. An inspector who finds one fines you for it and may park the truck. An auditor fines you for each week of deferred maintenance they find in your records.`;
    }),
    say((x) => `Your company pays in two more ways. Running illegal hours or speed takes up to ${fig.pct(x.cfg.labor.morale.pushedPenalty)} off your people's mood target every week, and skilled people feel it most. Points lead to alerts, alerts to audits, and a poor rating to pricier insurance and fewer loads. Going back to Legal works right away, but the record fades with time.`),
    ask("Is speeding only on hot loads a safe middle ground?", [
      right("No. While a truck does it, it's speeding like any other.", "Right. You get the same crash odds, the same chance of a stop and a ticket, and the same hit to your people's mood. It's fewer hours of speeding, not something different."),
      wrong("Yes. Hot loads are exempt from the limits.", "No load is exempt. The setting only decides when your trucks speed, not whether it counts."),
      wrong("Yes. Only the driver takes the risk.", "The company pays the fines, the settlements and the insurance, and it all goes on the company's record."),
    ]),
    say("Running legal isn't about being noble. It's the choice with no surprises, and surprises in trucking are rarely the nice kind.", { mood: "idle" }),
  ],
});
