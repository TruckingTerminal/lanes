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
        return `Every new company gets an audit when its authority to haul is ${x.cfg.safety.review.newEntrantDay} days old. For a company that runs legal and fixes its trucks, it's good news: a clean audit earns a satisfactory rating, and your insurance drops ${fig.pct(1 - r.satisfactory / r.none)} on the spot.`;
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
    say("The auditor reads your books: the drivers' logs and the trucks' maintenance records. Whatever turns up is fined and goes on your record. The rating then counts each finding once, and each open alert twice.", { mood: "point" }),
    show(
      "company.fold.safety",
      // safety.ts weeklySafety: the new-entrant audit comes at the weekly check once the authority is old enough, with no
      // reviewDay; an alert's audit and a follow-up set reviewDay, which the Rating row (Company.tsx) and a notice (logic.tsx auditDue) show.
      (x) => `Your rating lives in Company's Safety and authority fold, beside your authority. Before the first audit it reads Not yet rated. That first one comes by itself at day ${x.cfg.safety.review.newEntrantDay}; an audit booked for an alert or a follow-up shows its date here, and a notice gives it too.`,
      {
        open: go.to("company.fold.safety"),
        notHere: "This would be the Safety and authority fold on Company, under More, where your rating and any audit date stand. Company opens once you've booked your first load or placed your first bid.",
      },
    ),
    say("Three ratings, by that count:", {
      picture: worked(
        [
          { label: (x) => `Under ${x.cfg.safety.review.conditionalAt}`, value: "Satisfactory", tone: "good" },
          { label: (x) => `${x.cfg.safety.review.conditionalAt} to ${x.cfg.safety.review.unsatisfactoryAt - 1}`, value: "Conditional", tone: "plain" },
          { label: (x) => `${x.cfg.safety.review.unsatisfactoryAt} or more`, value: "Unsatisfactory", tone: "bad" },
        ],
        undefined,
        "Findings once, open alerts twice",
      ),
    }),
    say(
      (x) => {
        const p = x.cfg.safety.enforcement.pullIn;
        return `What each one changes: insurance, how often the scales pull you in (${fig.pct(p.clean)} satisfactory, ${fig.pct(p.conditional)} conditional, ${fig.pct(p.unsatisfactory)} unsatisfactory), and who will load you. A poor rating also wears on your people's mood.`;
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
      return `A rating isn't forever. A conditional one gets a follow-up in ${r.rereviewDays.conditional} days, which can clear it. An unsatisfactory one gets its follow-up in ${r.rereviewDays.unsatisfactory}: still unsatisfactory then, and the authority is revoked. That's the one to take seriously, and there's time to put things right.`;
    }),
    say((x) => {
      const r = x.cfg.safety.review;
      const alert = r.auditDays !== null ? `an alert on your record can bring one within ${r.auditDays} days` : `${r.alertsToReview} alerts at once bring one`;
      return `Other things bring the auditor too: ${alert}, and so does an at-fault crash with injuries. Same visit, same count.`;
    }),
    ask("Your first audit is booked, and one area of your record shows an alert. What helps most before the date?", [
      right("Fix what's causing the alert.", "Yes. An open alert counts twice in the auditor's count, and the cause keeps adding points until it's fixed. Fix it, keep the books clean, and the count stays low."),
      wrong("Nothing: audits only look at crashes.", "They read the logs and the maintenance records too, and count open alerts twice."),
      wrong("Run extra hours to finish loads before it.", "Hours past legal are exactly what the logs show. That's a finding, not a head start."),
    ]),
    say("Pass the first audit clean and it pays you back every week in insurance. Not many exams do that.", { mood: "laugh" }),
  ],
});
