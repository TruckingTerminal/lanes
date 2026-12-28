import { ask, fig, go, lesson, right, say, show, timeline, worked, wrong } from "../../kit.js";

/** 8.2: pass an audit. The new-entrant audit, what the auditor counts, the three ratings and what each changes. */
export const REVIEWS_AND_RATINGS = lesson({
  id: "reviews-and-ratings",
  course: "safety",
  title: "Audits and ratings",
  aim: "Know when the auditor comes, what they count, and what each of the three ratings does to your costs.",
  minutes: 5,
  wiki: "reviews-and-ratings",
  steps: [
    say(
      (x) => {
        const r = x.cfg.insurance.rating;
        return `Every new company gets an audit when its authority to haul is ${x.cfg.safety.review.newEntrantDay} days old. If you run legal and fix your trucks, that's good news. A clean audit earns you a satisfactory rating, and your insurance drops ${fig.pct(1 - r.satisfactory / r.none)} on the spot.`;
      },
      {
        mood: "wave",
        picture: timeline(
          [
            { at: 0, label: "Authority" },
            { at: (x) => x.cfg.safety.review.newEntrantDay, label: (x) => `Audit, day ${x.cfg.safety.review.newEntrantDay}` },
          ],
          "A new company's first months",
        ),
      },
    ),
    say("The auditor reads your books: the drivers' logs and the trucks' maintenance records. You're fined for whatever turns up, and it goes on your record. Then, for your rating, each finding counts once and each open alert counts twice.", { mood: "point" }),
    show(
      "company.fold.safety",
      // safety.ts weeklySafety: the new-entrant audit comes at the weekly check once the authority is old enough, with no
      // reviewDay; an alert's audit and a follow-up set reviewDay, which the Rating row (Company.tsx) and a notice (logic.tsx auditDue) show.
      (x) => `Your rating is in Company's Safety and authority section, next to your authority. Before the first audit, it says Not yet rated. That first audit comes by itself at day ${x.cfg.safety.review.newEntrantDay}. If an audit is booked for an alert or a follow-up, its date shows here, and you get a notice with the date too.`,
      {
        open: go.to("company.fold.safety"),
        notHere: "This would be the Safety and authority section on Company, under More, where you'll find your rating and any audit date. Company opens once you've booked your first load or placed your first bid.",
      },
    ),
    say("There are three ratings, based on that count.", {
      picture: worked(
        [
          { label: (x) => `Under ${x.cfg.safety.review.conditionalAt}`, value: "Satisfactory", tone: "good" },
          { label: (x) => `${x.cfg.safety.review.conditionalAt} to ${x.cfg.safety.review.unsatisfactoryAt - 1}`, value: "Conditional", tone: "plain" },
          { label: (x) => `${x.cfg.safety.review.unsatisfactoryAt} or more`, value: "Unsatisfactory", tone: "bad" },
        ],
        undefined,
        "Findings count once, open alerts twice",
      ),
    }),
    say(
      (x) => {
        const p = x.cfg.safety.enforcement.pullIn;
        return `Here's what each one changes: your insurance, how often the scales pull you in (${fig.pct(p.clean)} satisfactory, ${fig.pct(p.conditional)} conditional, ${fig.pct(p.unsatisfactory)} unsatisfactory), and who will give you loads. A poor rating also wears on your people's mood.`;
      },
      {
        picture: worked(
          [
            { label: "Not yet rated", value: (x) => `×${x.cfg.insurance.rating.none.toFixed(2)}`, tone: "plain" },
            { label: "Satisfactory", value: (x) => `×${x.cfg.insurance.rating.satisfactory.toFixed(2)}`, tone: "good" },
            { label: "Conditional", value: (x) => `×${x.cfg.insurance.rating.conditional.toFixed(2)}`, tone: "bad" },
            { label: "Unsatisfactory", value: (x) => `×${x.cfg.insurance.rating.unsatisfactory.toFixed(2)}`, tone: "bad" },
          ],
          undefined,
          "Insurance, by rating",
        ),
      },
    ),
    say((x) => {
      const r = x.cfg.safety.review;
      return `A rating isn't forever. If yours is conditional, you get a follow-up audit in ${r.rereviewDays.conditional} days, and that can clear it. If it's unsatisfactory, the follow-up comes in ${r.rereviewDays.unsatisfactory}. If you're still unsatisfactory then, your authority is revoked. That's the one to take seriously, and you have time to put things right.`;
    }),
    say((x) => {
      const r = x.cfg.safety.review;
      const alert = r.auditDays !== null ? `an alert on your record can bring one within ${r.auditDays} days` : `${r.alertsToReview} alerts at once bring one`;
      return `Other things bring the auditor too: ${alert}, and an at-fault crash with injuries brings one as well. It's the same visit, and the count works the same way.`;
    }),
    ask("Your first audit is booked, and one area of your record shows an alert. What helps most before the audit?", [
      right("Fix what's causing the alert.", "Yes. An open alert counts twice in the auditor's count, and whatever caused it keeps adding points until you fix it. Fix it, keep your books clean, and your count stays low."),
      wrong("Nothing. Audits only look at crashes.", "They read the logs and the maintenance records too, and they count open alerts twice."),
      wrong("Run extra hours to finish loads before the audit.", "Hours past the legal limit are exactly what the logs show. That's a finding, not a head start."),
    ]),
    say("Pass your first audit clean, and it pays you back every week in cheaper insurance. Not many exams do that.", { mood: "laugh" }),
  ],
});
