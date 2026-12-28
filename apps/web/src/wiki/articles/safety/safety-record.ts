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
      p(`Every carrier has a safety record, and so do you. It sounds scarier than it is. If you run legal and fix your defects, you'll see four small numbers, all well under their limits, week after week. This article is here so the record never surprises you.`),
      fromZero(
        [
          p(`Real regulators keep a file on every carrier. Each roadside inspection and each crash goes in it, and the file is boiled down to scores by area: whether the drivers stick to their hours, how they drive, how well the trucks are maintained, and how often they crash. The regulators use those scores to decide who needs a closer look, and insurers, brokers and shippers check a carrier's record before they do business.`),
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
        "A crash you didn't cause doesn't put any points on your record.",
      ),
      p(`Points mostly come from an ${link("inspections", "inspection")} that finds something, a police stop that ends in a ticket, or an ${link("reviews-and-ratings", "audit")} that finds old trouble in your records. An at-fault crash adds its points right away.`),

      h2("How the figures are counted"),
      h3("Recent counts most"),
      p(`A violation counts three times for its first six months, twice for the next six, and once for the year after that. Then it drops off. Your record goes back two years.`),
      h3("Inspections dilute"),
      p(`The first three areas are scored in points per inspection. The game takes your weighted points and divides them by your weighted inspections plus a cushion of ${num(sf.score.inspectionPrior)}. A clean inspection still counts as an inspection, so every clean one waters down the bad ones.`),
      h3("Crashes are per truck"),
      p(`The crash area is weighted points per truck, with a cushion of ${num(CUSHION_TRUCKS)} trucks so one fender bender doesn't flag an owner-operator. A serious crash still counts for much more at a small company than at a big one.`),
      example({
        title: `One at-fault crash with injuries, this month`,
        lines: [
          { say: `Its points, counted three times while recent: ${num(pts.crash.injury)} × ${num(RECENT)}`, fig: num(pts.crash.injury * RECENT) },
          { say: `A ${num(small)}-truck company: ÷ (${num(small)} + ${num(CUSHION_TRUCKS)})`, fig: num(crashMeasure(small), 1) },
          { say: `A ${num(big)}-truck company: ÷ (${num(big)} + ${num(CUSHION_TRUCKS)})`, fig: num(crashMeasure(big), 1) },
        ],
        result: { say: `At or over the alert limit of ${num(th.crash, 1)} (small company, big company)`, fig: `${crashMeasure(small) >= th.crash ? "yes" : "no"}, ${crashMeasure(big) >= th.crash ? "yes" : "no"}`, op: "=" },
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
      p(`When an area is at or over its alert limit, you have a ${term("safety-alert")}. Your record is recounted once a week, so an alert turns on or off at the weekly check. While it's on:`),
      list([
        `Your trucks are pulled in at open weigh stations far more often: ${pct(pull.alert)} of the time, compared with ${pct(pull.clean)} for a clean carrier.`,
        `Your insurance costs ${pct(ins.perAlert)} more for each alert, starting the next time your policy is renewed or rewritten.`,
        `Posters (the companies that put loads on the board) who vet strictly won't give you loads (${link("vetting")}).`,
        rv.auditDays !== null
          ? `An auditor reviews your books within ${num(rv.auditDays)} days, if you've never been rated or your last rating is ${num(rv.alertCooldownDays)} days old or more.`
          : `${num(rv.alertsToReview)} alerts at the same time bring an auditor, at most once every ${num(rv.alertCooldownDays)} days.`,
        ...(three?.enabled ? [`Your ${link("reputation", "reputation")} drops. While an alert is open, the safety part takes off at least ${pct(three.floors.alert)} of the most it can.`] : []),
      ]),
      h3("How an alert clears"),
      p(`There's no button for it. An alert clears as your record changes. Old points count for less after six months and again after a year, clean inspections dilute what's left, and the weekly check looks at the figure again. To stop new points from coming in, fix whatever caused the alert: defects, hours or speed.`),
      julia(`An alert is a warning light, not a verdict. Nobody's angry yet. They'd just like a word.`),

      inLanes({ screen: "More › Company", control: "Safety and authority" }, [
        p(`Your ${term("authority", "authority")}, your rating and the date of any review are at the top. Next comes each area, with its figure and its limit, marked <b>alert</b> when one is on. After that are the fines and tickets you've paid, any out-of-service orders and the last few entries on your record. The section opens by itself when something in it needs you. You also get a notice after each inspection, clean or not.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>The record is two years long.</b> A bad month lingers, but a clean year makes it fade.`,
        `<b>Small companies have less cushion.</b> When you have few inspections and few trucks, one bad day counts for a lot. Early on, fix defects before an inspector finds them.`,
        `<b>The record has a price.</b> It affects your insurance, your freight, your people's mood and your reputation all at once.`,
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
