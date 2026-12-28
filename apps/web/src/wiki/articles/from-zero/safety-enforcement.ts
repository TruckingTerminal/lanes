import type { EconomyConfig } from "@lanes/config";
import { article, bars, days, example, fd, flow, fromZero, h2, h3, hours, inLanes, julia, link, list, num, p, pct, table, term } from "../../kit.js";

/** Z11: how trucking is policed, from the scale house to the auditor, and how LANES keeps the record. */
export default (cfg: EconomyConfig) => {
  const sf = cfg.safety;
  const e = sf.enforcement;
  const th = sf.score.thresholds;
  const rv = sf.review;
  const pts = e.points;
  const ins = cfg.insurance;

  // Worked example: a new company's first inspection finds vehicle defects. The record counts a violation from the last six
  // months three times (safety.ts timeWeight), against its inspections counted the same way plus the score's prior.
  const recent = 3; // the weight of the last six months, as the Guide's "Your safety record" says it in words
  const defectsFound = Math.ceil((th.maintenance * (sf.score.inspectionPrior + recent)) / (pts.defect * recent));
  const measure = (pts.defect * defectsFound * recent) / (sf.score.inspectionPrior + recent);
  const afterClean = (pts.defect * defectsFound * recent) / (sf.score.inspectionPrior + recent * 4);

  return article({
    id: "safety-enforcement",
    section: "from-zero",
    title: "Safety and enforcement",
    summary: "How trucking is policed: weigh stations, roadside inspections, out-of-service orders, the safety score, audits, ratings and crashes, and how LANES handles each one.",
    level: "basics",
    body: [
      p(`A loaded tractor-trailer weighs as much as a couple of dozen cars. So trucking is watched closely: on the road, in the office, and in a public record anyone can read. A carrier's safety record is its reputation with the regulators, its insurers and its customers, all at once.`),
      fromZero(
        [
          p(`Picture a restaurant. Inspectors can walk in any day, write up what they find, and close the kitchen on the spot if it's bad enough. Every visit goes in a file. Enough bad visits and the city sends someone to go through the books. Trucking runs the same play, with scales instead of kitchens.`),
        ],
        "The kitchen inspection, on wheels",
      ),
      h2("On the road"),
      h3("Weigh stations"),
      p(`A ${term("weigh-station")} sits beside a highway, usually just before a state line or on a busy freight corridor. Trucks pull in, roll over a scale, and are either waved on or told to park for a closer look. Many carriers use transponders that let a truck with a clean record skip the station altogether, so the trucks that do get pulled in are often the ones with something on file.`),
      h3("Inspections"),
      p(`An ${term("inspection")} is a check of the driver, the truck, or both. There are several levels. The most thorough one checks the driver's license, hours and logs and goes over the whole vehicle: brakes, tires, lights and all. Lighter ones look only at the vehicle, or only at the driver and their paperwork. Police can do the same at a traffic stop.`),
      p(`Anything they find goes on the carrier's record as a violation. The serious ones bring an ${term("out-of-service")} order on the spot: the truck doesn't move until it's fixed, or the driver doesn't drive until they've rested. A ${term("defect")}, like a worn brake or a dead light, is the most common reason a truck gets parked.`),
      flow(
        [
          { label: "Weigh station", sub: "open or closed" },
          { label: "Pulled in", sub: "or waved past", via: "if called" },
          { label: "Inspected", sub: "driver, truck or both", via: "sometimes" },
          { label: "Clean", tone: "good", via: "or" },
        ],
        { caption: "Most trucks roll past. Some stop. A few get the full look." },
      ),
      h2("The record"),
      p(`In the US, every inspection and crash feeds the federal regulator's safety measurement system. The result is a carrier's ${term("safety-scores")}: a set of scores, one per area, such as unsafe driving, hours of service, vehicle maintenance and crashes. Each violation carries a severity weight, recent ones count more, and a carrier whose numbers go past the limit in some area gets flagged. Clean inspections help too: they dilute the bad ones.`),
      h3("Audits and ratings"),
      p(`Regulators check the paperwork as well as the trucks. A brand-new carrier gets a ${term("new-entrant-audit")} in its first year. Later, a carrier with poor scores or a serious crash can get a full ${term("compliance-review")}: an investigator goes through its logs, maintenance files and driver records, then gives it a ${term("safety-rating")}:`),
      list([
        `${term("satisfactory")}: the controls work.`,
        `${term("conditional-rating", "Conditional")}: something isn't right yet. Some shippers and brokers stop using a carrier with this rating.`,
        `${term("unsatisfactory")}: the carrier must fix things fast or be ordered off the road.`,
      ]),
      h3("Crashes"),
      p(`Crashes go on the record too. What one costs depends on fault and on why it happened: a crash with fatigue, speed or a known defect behind it is a different thing in court from bad luck on ice. A serious crash also tends to bring investigators to your door.`),
      julia(`An inspector once asked me to show him my lights. All of them. In the rain. I learned to love a pre-trip walk-around that week, and I've never stopped.`),
      h2("How LANES keeps it"),
      p(`LANES runs the same machinery on your company, from the scale house to the auditor's desk.`),
      h3("Stations, stops and inspections"),
      list([
        `Weigh stations are on the main interstate corridors, close to where the real ones are, and your truck passes the ones on its route. A station is open ${pct(e.stationOpen)} of the time. Clean carriers mostly get waved past. A carrier with alerts, a poor rating or an authority under ${days(rv.newEntrantDay)} old gets pulled in far more often.`,
        `Police make traffic stops on the road, more often for a truck that is speeding.`,
        `An inspection checks the driver and logs, the truck, or both. Problems found mean fines and violations; serious ones put the truck out of service on the spot. A driver who's over their hours has to rest for ${hours(e.oosHours.hos)}. A truck with defects gets fixed by a mobile mechanic at roadside prices and loses ${e.oosHours.defect[0]}–${e.oosHours.defect[1]} hours.`,
        `Defects build up on every truck, though slowly if you keep it on full maintenance. You can fix them from the Truck tab for ${fd(sf.maintenance.fixFdPerDefect)} each before an inspector finds them.`,
      ]),
      h3("Your safety record"),
      p(`Your company is scored in four areas, like a real carrier. Each violation adds points to its area:`),
      table(
        ["What was found", "Area", "Points"],
        [
          ["A falsified log", "Hours of service", pts.falseLog],
          ["Driving over the hours limit", "Hours of service", pts.hos],
          ["Speeding", "Unsafe driving", pts.speeding],
          ["A vehicle defect", "Vehicle maintenance", pts.defect],
          ["An at-fault crash: damage, injury, death", "Crashes", `${pts.crash.pdo}, ${pts.crash.injury}, ${pts.crash.fatal}`],
        ],
      ),
      p(`A violation counts triple for the first six months, double for the next six, and once for the year after that. Then it drops off. The points are divided by your inspections, counted the same way, plus a starting cushion of ${sf.score.inspectionPrior}, so clean inspections water them down. Crashes are counted per truck. Each area has an alert limit. If an area reaches or passes its limit, you get an <b>alert</b>:`),
      bars(
        [
          { label: "Hours of service", value: th.hos },
          { label: "Unsafe driving", value: th.unsafe },
          { label: "Vehicle maintenance", value: th.maintenance },
          { label: "Crashes per truck", value: th.crash },
        ],
        { unit: (x) => num(x, 1), caption: "The limit where each area sets off an alert." },
      ),
      example({
        title: "A new company's first bad inspection",
        lines: [
          { say: `Weighted inspections: the cushion of ${sf.score.inspectionPrior}, plus this one counted three times`, fig: num(sf.score.inspectionPrior + recent) },
          { say: `Defects found, at ${pts.defect} points each, counted three times while recent`, fig: num(defectsFound) },
          { say: `Maintenance measure: points ÷ weighted inspections`, fig: num(measure, 1), op: "=" },
        ],
        result: { say: `Alert at ${th.maintenance}?`, fig: measure >= th.maintenance ? "Yes" : "No", op: "=" },
        note: `With three more clean inspections in the same six months, the same defects would come to ${num(afterClean, 1)}, which is under the limit. A young record doesn't have much to water down a bad day, so fixing defects before they're found matters most early on.`,
      }),
      h3("What an alert does"),
      list([
        `More weigh stations pull you in.`,
        `Your insurance goes up at renewal: +${pct(ins.perAlert)} for each alert.`,
        `Strict brokers stop giving you loads (${link("vetting")}).`,
        rv.auditDays !== null ? `An alert brings an auditor within ${days(rv.auditDays)}, unless you were rated in the last ${days(rv.alertCooldownDays)}.` : `${rv.alertsToReview} alerts at the same time bring an auditor, at most every ${days(rv.alertCooldownDays)}.`,
      ]),
      h3("Audits and ratings"),
      p(`Your authority gets its new-entrant audit when it's ${days(rv.newEntrantDay)} old. An auditor goes through your records, fines you for what turns up (at most ${fd(rv.finesCap)} per review) and rates you satisfactory, conditional or unsatisfactory. A conditional rating means a follow-up in ${days(rv.rereviewDays.conditional)}. An unsatisfactory one gives you ${days(rv.rereviewDays.unsatisfactory)} to clean things up, and if you're still unsatisfactory at the follow-up, your authority is revoked.${rv.probationDays !== null && rv.auditDays !== null ? ` For ${days(rv.probationDays)} after a conditional or unsatisfactory rating, any new alert brings the auditor back within ${days(rv.auditDays)}. If your rating was unsatisfactory and you get a second unsatisfactory in that time, your authority is revoked right away.` : ""} ${link("reviews-and-ratings")} covers the whole process, and ${link("shutdowns")} explains what a revocation means.`),
      p(`Your insurer looks at the rating too, and your price changes right away: ×${ins.rating.conditional} for conditional and ×${ins.rating.unsatisfactory} for unsatisfactory. Drivers notice as well, and a poor rating hurts morale.`),
      h3("Crashes"),
      p(`In LANES, a typical truck that runs legally crashes about once every ${num(Math.round(1e6 / sf.crash.per1MMi / 1e5) / 10, 1)} million miles. Fatigue, speed, defects, wear and a green driver raise the odds; a veteran lowers them. Who pays depends on who was at fault, and a fatal crash caused by falsified hours or known defects is a crime. ${link("crashes")} has the table.`),
      julia(`Your record does forget, just slowly. After six clean months, a bad day already counts only two-thirds as much. Patience is a safety program too.`, "proud"),
      h2("What it means for your decisions"),
      list([
        `<b>Fix defects early.</b> A defect fixed on the Truck tab costs a known ${fd(sf.maintenance.fixFdPerDefect)}; if they find it at a scale, it costs you a fine, points and hours parked.`,
        `<b>The first months count most.</b> A young record is thin, so one bad inspection weighs a lot, and a new authority gets pulled in more often.`,
        `<b>A rating is a price.</b> It affects your insurance, your brokers and your drivers' morale all at the same time.`,
      ]),
      h2("Common mistakes"),
      list([
        `Thinking a clean week means a clean record: the record is two years long.`,
        `Waiting for an inspector to find the defects.`,
        `Thinking an alert is a fine. It's a warning light, and the auditor comes to see why it's on.`,
      ]),
      inLanes({ screen: "More › Company", control: "Safety and authority" }, [
        p(`This is where you'll find your authority, rating, next review, each area's score and its alert limit, fines paid and out-of-service orders, along with your recent history. Every inspection, clean or not, also shows up on the Truck tab's Today and the ticker.`),
        p(`<b>What LANES keeps:</b> weigh stations at their real places, levels of inspection, out-of-service orders, time-weighted scores by area, alerts, new-entrant audits, compliance reviews and the three ratings. <b>What it simplifies:</b> four areas instead of seven, one auditor's rule for ratings, no driver-fitness or drug-and-alcohol checks. <b>Read next:</b> ${link("safety-record")}, ${link("inspections")}, ${link("how-you-run")}.`),
      ]),
      p(`Before this: ${link("authority-insurance-tax")}. After it: ${link("seasons-and-cycles")}.`),
    ],
  });
};
