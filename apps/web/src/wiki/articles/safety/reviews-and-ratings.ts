import { cleanLoads, orLoads } from "../../../brokerrules.js";
import type { EconomyConfig } from "@lanes/config";
import { article, days, example, fd, fromZero, h2, inLanes, julia, link, list, num, p, pct, table, term, timeline } from "../../kit.js";

/** L3: audits, what the auditor does, the three ratings and what each changes (engine safety.ts weeklySafety, complianceReview; config safety.review). */
export default (cfg: EconomyConfig) => {
  const sf = cfg.safety;
  const rv = sf.review;
  const pull = sf.enforcement.pullIn;
  const pts = sf.enforcement.points;
  const ins = cfg.insurance;
  const mo = cfg.labor.morale;
  const v = cfg.fraud.vetting;
  const three = cfg.reputation.threeParts;
  const scaled = sf.enforcement.fineEarnedMult > 0;
  const firstCut = 1 - ins.rating.satisfactory / ins.rating.none;
  // The worked example: one open alert and one finding at the audit.
  const alerts = 1;
  const findings = 1;
  const count = findings + 2 * alerts;
  const rating = count >= rv.unsatisfactoryAt ? "Unsatisfactory" : count >= rv.conditionalAt ? "Conditional" : "Satisfactory";
  const contracts = cfg.contracts.closedToBadRating;
  const repOff = (s: number) => (three?.enabled ? `−${pct(three.safety * s, 1)} at least` : "lower");
  return article({
    id: "reviews-and-ratings",
    section: "safety",
    title: "Audits and ratings",
    summary: "When an auditor reviews your company, what they look at, the three ratings they give and what each one changes.",
    level: "game",
    body: [
      p(`Every new company gets an audit. If you run legal and keep your trucks fixed, that's good news. A clean first audit earns a satisfactory rating, and your insurance goes down ${pct(firstCut)} right away. This article covers the rest too, so nothing about an audit comes as a surprise.`),
      fromZero(
        [
          p(`Besides checking trucks on the road, regulators audit carriers at the office. They go through drivers' logs, maintenance files and driver records. A new carrier gets one in its first year. Later, poor scores or a serious crash can bring a full review. The result is a safety rating: satisfactory, conditional or unsatisfactory. Shippers, brokers and insurers all read it, and an unsatisfactory carrier that doesn't fix things is ordered off the road.`),
        ],
        "The office visit",
      ),

      h2("When the auditor comes"),
      list([
        `<b>The new-entrant audit:</b> when your ${term("authority", "authority")} is ${days(rv.newEntrantDay)} old. Until then you're "Not yet rated".`,
        rv.auditDays !== null
          ? `<b>An alert:</b> any ${link("safety-record", "safety alert")} brings an audit within ${days(rv.auditDays)}, if you've never been rated or your last rating is at least ${days(rv.alertCooldownDays)} old. ${num(rv.alertsToReview)} alerts at the same time bring one too, with the same wait since your last rating.`
          : `<b>Alerts:</b> ${num(rv.alertsToReview)} at the same time bring an audit, at most once every ${days(rv.alertCooldownDays)}.`,
        `<b>A serious crash:</b> an at-fault crash with injuries or a death brings one.`,
        `<b>A follow-up:</b> ${days(rv.rereviewDays.conditional)} after a conditional rating, and ${days(rv.rereviewDays.unsatisfactory)} after an unsatisfactory one.`,
        ...(rv.probationDays !== null && rv.auditDays !== null ? [`<b>Probation:</b> for ${days(rv.probationDays)} after a conditional or unsatisfactory rating, any new alert brings the auditor back within ${days(rv.auditDays)}, no matter how recent your last rating is.`] : []),
      ]),
      p(`When an audit is scheduled, you get a notice with the date. The date also shows beside your rating on the Company page.`),

      h2("What the auditor does"),
      p(`The auditor goes through your drivers' logs and your trucks' maintenance records. You're fined for whatever turns up. It also goes on your record and raises the price of your insurance:`),
      table(
        ["Finding", "Fine", "On your record", "Insurance"],
        [
          ["A day of falsified logs", `${fd(rv.fines.falseLogDay)}${scaled ? `, or ${num(sf.enforcement.fineEarnedMult)} times what the extra hours earned if that's more` : ""}`, `${num(pts.falseLog)} hours points`, `+${pct(rv.surchargePerFinding)}`],
          ["A week of skipped maintenance", `${fd(rv.fines.maintenanceWeek)}${scaled ? `, or ${num(sf.enforcement.fineEarnedMult)} times what the skipped maintenance saved if that's more` : ""}`, `${num(pts.defect)} maintenance points`, `+${pct(rv.surchargePerFinding)}`],
        ],
        `The fines from one audit stop at ${fd(rv.finesCap)}, and the insurance increases stop at +${pct(rv.surchargeCap)} in all.`,
      ),

      h2("The rating"),
      p(`The rating ${rv.auditDays !== null ? "only looks at what happened since your last rating. It " : ""}counts each finding once and each open alert twice, and the total decides your rating:`),
      table(
        ["Count", "Rating"],
        [
          [`Under ${num(rv.conditionalAt)}`, "Satisfactory"],
          [`${num(rv.conditionalAt)} to ${num(rv.unsatisfactoryAt - 1)}`, "Conditional"],
          [`${num(rv.unsatisfactoryAt)} or more`, "Unsatisfactory"],
        ],
      ),
      example({
        title: `An audit with ${num(alerts)} open alert and ${num(findings)} finding`,
        lines: [
          { say: `The finding, once`, fig: num(findings) },
          { say: `The alert, twice`, fig: num(2 * alerts), op: "+" },
        ],
        result: { say: `A count of ${num(count)}`, fig: rating, op: "=" },
        note: `If the alert had cleared before the audit and the books were clean, the same company would be rated satisfactory.`,
      }),

      h2("What each rating changes"),
      table(
        ["", "Satisfactory", "Conditional", "Unsatisfactory"],
        [
          ["Insurance (×, compared with satisfactory)", `×${num(ins.rating.satisfactory, 2)}`, `×${num(ins.rating.conditional, 2)}`, `×${num(ins.rating.unsatisfactory, 2)}`],
          ["Pulled in at open scales", pct(pull.clean), pct(pull.conditional), pct(pull.unsatisfactory)],
          ["Freight", "Any vetting", "No strict vetting", "Open freight only"],
          ...(contracts ? [["Contract offers", "Yes", "None", "None"]] : []),
          ["Your people's mood", "—", `−${pct(mo.badRatingPenalty)} on the target`, `−${pct(mo.badRatingPenalty)} on the target`],
          ...(three?.enabled ? [["Reputation", "—", repOff(three.floors.conditional), `−${pct(three.safety, 1)}`]] : []),
          ["Follow-up", "—", `In ${days(rv.rereviewDays.conditional)}; it can clear the rating`, `In ${days(rv.rereviewDays.unsatisfactory)}; if you're still unsatisfactory, your authority is revoked`],
        ],
        `While you're "Not yet rated", your insurance is at ×${num(ins.rating.none, 2)}. When you get a new rating, your insurer rewrites your policy right away.`,
      ),
      p(`Vetting is how a poster, the company that put a load on the board, checks you out before giving it to you. At standard vetting, your authority has to be at least ${days(v.standard.minAuthorityDays)} old${orLoads(cfg, "unless")}${cleanLoads(cfg) ? ". Either way," : ", and"} you can't have an unsatisfactory rating. Strict vetting asks for ${days(v.strict.minAuthorityDays)}, and you can't have a conditional rating or an alert either (${link("vetting")}).`),

      h2("Coming back from a bad rating"),
      timeline(
        [
          { at: 0, label: "Unsatisfactory", tone: "bad" },
          { at: rv.rereviewDays.unsatisfactory, label: "Follow-up", tone: "warn" },
          ...(rv.probationDays !== null ? [{ at: rv.probationDays, label: "Probation ends", tone: "good" as const }] : []),
        ],
        { from: 0, to: rv.probationDays ?? rv.rereviewDays.unsatisfactory * 2, unit: (d) => `Day ${num(d)}`, caption: "The days that matter after an unsatisfactory rating." },
      ),
      list([
        rv.auditDays !== null
          ? `The follow-up only looks at what happened since the rating. If you run clean, fix the defects and let the alerts fade, it can come out satisfactory.`
          : `The follow-up looks at your whole record, so the alerts need to have faded by then.`,
        `The follow-up to a conditional rating can clear it the same way.`,
        ...(rv.probationDays !== null ? [`If you're on probation after an unsatisfactory rating and you get a second one, your authority is revoked right away. You don't get the ${days(rv.rereviewDays.unsatisfactory)}.`] : []),
        `If you're still unsatisfactory at the follow-up, your authority is revoked (${link("shutdowns")}).`,
      ]),
      julia(`A conditional rating is a warning. Plenty of good companies have had one. The ones that are still around fixed whatever caused it.`, "concerned"),

      inLanes({ screen: "More › Company", control: "Safety and authority" }, [
        p(`<b>Rating</b> shows your rating and the date of the next review. You get a notice when an audit is scheduled, and another with the result and what the auditor found. The result also goes on the record list under the areas. The Insurance section shows how much your record changes your premium ("your record ×"), and your rating is part of that.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>The first audit is a gift.</b> Arrive clean and your insurance drops.`,
        `<b>Alerts count double.</b> Clearing an alert before an audit does more than anything else for your rating.`,
        `<b>A bad rating is expensive in many places at once</b>: insurance, freight, contracts, people. It's cheaper to never earn one.`,
      ]),
      h2("Common mistakes"),
      list([
        `Ignoring the date of a scheduled audit. It's the one deadline in the game you can see coming weeks away.`,
        `Treating the follow-up as a formality.`,
      ]),
      p(`Before this: ${link("inspections")}. After it: ${link("crashes")}.`),
    ],
  });
};
