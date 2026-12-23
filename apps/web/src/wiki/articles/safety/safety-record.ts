import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, table, term } from "../../kit.js";

/** L1: the safety record's four areas, how they are counted, alerts and what they move (engine safety.ts measures, weeklySafety; config safety.score). */
export default (cfg: EconomyConfig) => {
  const sf = cfg.safety;
  const th = sf.score.thresholds;
  const pts = sf.enforcement.points;
  const pull = sf.enforcement.pullIn;
  const rv = sf.review;
  const ins = cfg.insurance;
  const three = cfg.reputation.threeParts;
  // safety.ts measures: crashes per truck, with a cushion of two trucks; a recent crash counts three times.
  const CUSHION_TRUCKS = 2;
  const RECENT = 3;
  const crashMeasure = (trucks: number) => (pts.crash.injury * RECENT) / (trucks + CUSHION_TRUCKS);
  const small = 1;
  const big = 10;
  return article({
    id: "safety-record",
    section: "safety",
    title: "Your safety record",
    summary: "The four areas your company is scored in, how the figures are counted, what an alert is and what it changes.",
    level: "game",
    body: [
      p(`Every carrier has a safety record, and so does yours. It sounds stern. Mostly it's quiet: a company that runs legal and fixes its defects sees four small numbers sitting well under their lines, week after week. This article is here so the record never surprises you.`),
      fromZero(
        [
          p(`Real regulators keep a file on every carrier. Each roadside inspection and each crash goes in it, and the file is boiled down to scores by area: how the drivers keep their hours, how they drive, how the trucks are kept, how often they crash. The regulators use those scores to decide whom to look at more closely, and insurers, brokers and shippers check a carrier's record before they do business.`),
        ],
        "A file on every carrier",
      ),

      h2("The four areas"),
      table(
        ["Area", "What puts points there", "Points", "Alert at"],
        [
          ["Hours of service", "Driving past the day's legal hours; a falsified log", `${num(pts.hos)}; ${num(pts.falseLog)}`, num(th.hos, 1)],
          ["Unsafe driving", "Speeding", num(pts.speeding), num(th.unsafe, 1)],
          ["Vehicle maintenance", "A defect found on a truck; a week of skipped maintenance found by an auditor", num(pts.defect), num(th.maintenance, 1)],
          ["Crashes", "An at-fault crash: damage only, injuries, a death", `${num(pts.crash.pdo)}, ${num(pts.crash.injury)}, ${num(pts.crash.fatal)}`, `${num(th.crash, 1)} per truck`],
        ],
        "A crash you didn't cause puts nothing on the record.",
      ),
      p(`Points mostly arrive from an ${link("inspections", "inspection")} that finds something, a police stop that ends in a ticket, or an ${link("reviews-and-ratings", "audit")} that finds old trouble in the books. An at-fault crash puts its points on as it happens.`),

      h2("How the figures are counted"),
      h3("Recent counts most"),
      p(`A violation counts three times as much in its first six months, twice in the next six, once in the year after that, then drops off. The record keeps two years.`),
      h3("Inspections dilute"),
      p(`The first three areas are points per inspection: the weighted points, divided by your weighted inspections plus a cushion of ${num(sf.score.inspectionPrior)}. A clean inspection still counts as an inspection, so every clean one thins out the bad ones.`),
      h3("Crashes are per truck"),
      p(`The crash area is weighted points per truck, with a cushion of ${num(CUSHION_TRUCKS)} trucks so one fender-bender doesn't flag an owner-operator. It does mean a serious crash weighs much more on a small company than a big one.`),
      example({
        title: `One at-fault crash with injuries, this month`,
        lines: [
          { say: `Its points, counted three times while recent: ${num(pts.crash.injury)} × ${num(RECENT)}`, fig: num(pts.crash.injury * RECENT) },
          { say: `A ${num(small)}-truck company: ÷ (${num(small)} + ${num(CUSHION_TRUCKS)})`, fig: num(crashMeasure(small), 1) },
          { say: `A ${num(big)}-truck company: ÷ (${num(big)} + ${num(CUSHION_TRUCKS)})`, fig: num(crashMeasure(big), 1) },
        ],
        result: { say: `Alert at ${num(th.crash, 1)}: the small company, the big one`, fig: `${crashMeasure(small) >= th.crash ? "yes" : "no"}, ${crashMeasure(big) >= th.crash ? "yes" : "no"}`, op: "=" },
        note: `Same crash, same fault. The fleet's other trucks are its cushion.`,
      }),
      bars(
        [
          { label: "Hours of service", value: th.hos, text: num(th.hos, 1) },
          { label: "Unsafe driving", value: th.unsafe, text: num(th.unsafe, 1) },
          { label: "Vehicle maintenance", value: th.maintenance, text: num(th.maintenance, 1) },
          { label: "Crashes per truck", value: th.crash, text: num(th.crash, 1) },
        ],
        { caption: "Where each area's figure turns into an alert." },
      ),

      h2("Alerts", "alerts"),
      p(`An area at or over its line is a ${term("safety-alert")}. The record is recounted once a week, so an alert comes on, and goes off, at the weekly check. While it's on:`),
      list([
        `Your trucks are pulled in at open weigh stations far more often: ${pct(pull.alert)} of the time against ${pct(pull.clean)} for a clean carrier.`,
        `Your insurance costs ${pct(ins.perAlert)} more for each alert, at the next renewal or rewrite.`,
        `Posters who vet strictly won't load you (${link("vetting")}).`,
        rv.auditDays !== null
          ? `An auditor reviews your books within ${num(rv.auditDays)} days, if you've never been rated or your last rating is ${num(rv.alertCooldownDays)} days old or more.`
          : `${num(rv.alertsToReview)} alerts at once bring an auditor, at most every ${num(rv.alertCooldownDays)} days.`,
        ...(three?.enabled ? [`Your ${link("reputation")} drops: the safety part counts at least ${pct(three.floors.alert)} of its worst while an alert is open.`] : []),
      ]),
      h3("How an alert clears"),
      p(`There's no button. It clears as the record changes: old points lose weight at six months and a year, clean inspections dilute what's left, and the weekly check reads the figure again. Fixing what caused it, whether defects, hours or speed, is what stops new points arriving.`),
      julia(`An alert is a warning light, not a verdict. Nobody's angry yet. They'd just like a word.`),

      inLanes({ screen: "More › Company", control: "Safety and authority" }, [
        p(`Your ${term("authority", "authority")}, your rating and the date of any review, then each area as "figure of line", marked <b>alert</b> when it's on; the fines and tickets you've paid and any out-of-service orders; and your last few entries on the record. The fold opens by itself when something there needs you. Each inspection, clean or not, also arrives as a notice.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>The record is two years long.</b> A bad month lingers; a clean year makes it fade.`,
        `<b>Small companies have less cushion.</b> Few inspections and few trucks mean one bad day weighs a lot. Early on, fix defects before an inspector finds them.`,
        `<b>The record has a price.</b> It sits under your insurance, your freight, your people's mood and your reputation all at once.`,
      ]),
      h2("Common mistakes"),
      list([
        `Treating an alert as a fine. It isn't one, but it brings costs and a visitor.`,
        `Looking at the record only after an alert. The figures are on the Company page every day.`,
      ]),
      p(`Before this: ${link("safety-enforcement")}, the real-world version. After it: ${link("inspections")}.`),
    ],
  });
};
