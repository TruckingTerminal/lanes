import { ask, fig, flow, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/** 8.1: read your safety record, and know what a weigh station does with it. Taught calmly: a clean record is quiet and cheap. */
export const RECORD_AND_INSPECTIONS = lesson({
  id: "record-and-inspections",
  course: "safety",
  title: "Your record and the scales",
  aim: "Read the four areas of your safety record, and know what a weigh station or an inspection can add to it.",
  minutes: 5,
  wiki: "inspections",
  steps: [
    say("Every carrier has a safety record, including you. It sounds stern, but if you run legal and fix your defects, it's mostly quiet. It matters because it decides how often your trucks get pulled in at the scales, what your insurance costs and who will give you loads. Quiet is cheap.", {
      mood: "wave",
    }),
    say("The record counts four areas: whether your drivers stick to their hours, how they drive, how well the trucks are maintained, and crashes. Each area has an alert limit. Points come from inspections that find something, tickets, audits and crashes that were your fault.", {
      picture: worked(
        [
          { label: "Hours of service", value: (x) => `alert at ${x.cfg.safety.score.thresholds.hos}`, tone: "plain" },
          { label: "Unsafe driving", value: (x) => `alert at ${x.cfg.safety.score.thresholds.unsafe}`, tone: "plain" },
          { label: "Vehicle maintenance", value: (x) => `alert at ${x.cfg.safety.score.thresholds.maintenance}`, tone: "plain" },
          { label: "Crashes per truck", value: (x) => `alert at ${x.cfg.safety.score.thresholds.crash}`, tone: "plain" },
        ],
        undefined,
        "The four areas",
      ),
    }),
    show("company.fold.safety", "Here it is: the Safety and authority section on Company. It shows your authority to haul, your rating, and each area's number against its limit, marked alert if it's over. Below that are the fines you've paid, any out-of-service orders and your latest entries. The section opens by itself when something needs you.", {
      open: go.to("company.fold.safety"),
      notHere: "This would be the Safety and authority section on Company, under More. Company opens once you've booked your first load or placed your first bid. Until then, your record is a blank page, which is the best kind.",
      mood: "point",
    }),
    say(
      (x) => {
        const e = x.cfg.safety.enforcement;
        // safety.ts pullInOdds: a new authority is pulled in at least pullIn.newEntrant until its new-entrant audit's day.
        return `Weigh stations sit along the big interstates, and your trucks pass the ones on their routes. A station is open ${fig.pct(e.stationOpen)} of the time. It pulls in a clean carrier ${fig.pct(e.pullIn.clean)} of the time, a new one ${fig.pct(e.pullIn.newEntrant)} for its first ${x.cfg.safety.review.newEntrantDay} days, and one with an open alert ${fig.pct(e.pullIn.alert)}. Of the trucks pulled in, ${fig.pct(e.inspectShare)} are inspected.`;
      },
      {
        picture: flow(["Open scale", "Pulled in", "Inspected"], ["by your record", (x) => fig.pct(x.cfg.safety.enforcement.inspectShare)], "Most open scales wave a clean truck through"),
      },
    ),
    say((x) => {
      const o = x.cfg.safety.enforcement.oosHours;
      return `A clean inspection goes on your record too, and helps by thinning out old points. If something turns up, you get a fine and points. A driver over the day's hours is put out of service and rests ${o.hos} hours. A dangerous defect is repaired at the roadside, which takes ${o.defect[0]} to ${o.defect[1]} hours. The load's deadline doesn't wait.`;
    }),
    show("truck.todayFold", "You get a notice for every inspection, clean or not. It also shows here in Today, the day's log for your trucks, unless it's already waiting under Needs you. This is where you'll see that a truck stopped at a scale, and how it went.", {
      open: go.to("truck.todayFold"),
      notHere: "This would be the Today section, the day's log for your trucks. It shows up once one of your trucks has done something today that isn't already waiting on you. Once your trucks have rolled for a while, take this step again.",
    }),
    say((x) => {
      const pull = x.cfg.safety.enforcement.pullIn.alert;
      const ins = x.cfg.insurance.perAlert;
      return `An area over its limit is an alert. While you have one, scales pull you in at least ${fig.pct(pull)} of the time, insurance costs ${fig.pct(ins)} more per alert from the next renewal, and an auditor may show up. No button clears it. Recent points count most, points drop off after two years, and clean inspections dilute them.`;
    }),
    ask("Your Vehicle maintenance number is creeping toward its limit. What's the best move?", [
      right("Fix the defects on your trucks before an inspector finds them.", "Yes. Maintenance points come from defects. An inspector can't find one you've already fixed, and every clean inspection thins out the old points."),
      wrong("Nothing. The record resets every week.", "It's recounted every week, but points count for two years, and most while they're recent. You need fewer new points, not a new week."),
      wrong("Pay the fines early to wipe the points.", "You pay fines right away, and that's the end of them. The points stay on your record and fade with time."),
    ]),
    say("That's your record. Run legal, fix what breaks, and it'll be the dullest page in the game. Dull is the goal.", { mood: "laugh" }),
  ],
});
