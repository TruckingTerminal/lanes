import { ask, fig, flow, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/** 8.1: read your safety record, and know what a weigh station does with it. Taught calmly: a clean record is quiet and cheap. */
export const RECORD_AND_INSPECTIONS = lesson({
  id: "record-and-inspections",
  course: "safety",
  title: "Your record and the scales",
  aim: "Read your safety record's four areas, and know what a weigh station or an inspection can add to it.",
  minutes: 5,
  wiki: "inspections",
  steps: [
    say("Every carrier has a safety record, yours included. It sounds stern, but for a company that runs legal and fixes its defects it's mostly quiet. It matters because it sets how often your trucks are pulled in, what your insurance costs and who will load you. Quiet is cheap.", {
      mood: "wave",
    }),
    say("The record counts four areas: how your drivers keep their hours, how they drive, how the trucks are kept, and crashes. Each has a line. Points come from inspections that find something, tickets, audits and crashes that were your fault.", {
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
    show("company.fold.safety", "Here it is: Company, the Safety and authority fold. Your authority to haul, your rating, then each area as its figure against its line, marked alert if it's over. Below are the fines paid, any out-of-service orders and your latest entries. It opens by itself when something needs you.", {
      open: go.to("company.fold.safety"),
      notHere: "This would be the Safety and authority fold on Company, under More. Company opens once you've booked your first load or placed your first bid. Until then, your record is a blank page, which is the best kind.",
      mood: "point",
    }),
    say(
      (x) => {
        const e = x.cfg.safety.enforcement;
        // safety.ts pullInOdds: a new authority is pulled in at least pullIn.newEntrant until its new-entrant audit's day.
        return `Weigh stations stand on the big interstates, and your trucks pass the ones on their routes. A station is open ${fig.pct(e.stationOpen)} of the time. A clean carrier is pulled in ${fig.pct(e.pullIn.clean)} of the time, a new one ${fig.pct(e.pullIn.newEntrant)} for its first ${x.cfg.safety.review.newEntrantDay} days, one with an open alert ${fig.pct(e.pullIn.alert)}. Of the trucks pulled in, ${fig.pct(e.inspectShare)} are inspected.`;
      },
      {
        picture: flow(["Open scale", "Pulled in", "Inspected"], ["by your record", (x) => fig.pct(x.cfg.safety.enforcement.inspectShare)], "Most open scales wave a clean truck through"),
      },
    ),
    say((x) => {
      const o = x.cfg.safety.enforcement.oosHours;
      return `A clean inspection goes on the record too, and helps: it thins out old points. If something turns up, there's a fine and points. A driver over the day's hours is put out of service to rest ${o.hos} hours; a dangerous defect is repaired at the roadside, ${o.defect[0]} to ${o.defect[1]} hours lost. The load's deadline doesn't wait.`;
    }),
    show("truck.todayFold", "Every inspection, clean or not, comes to you as a notice, and shows here in Today, the day's log for your trucks, unless it's already waiting under Needs you. That's where you'll see a scale stop, and what came of it.", {
      open: go.to("truck.todayFold"),
      notHere: "This would be the Today fold, the day's log for your trucks. It shows once a truck of yours has done something today that isn't already waiting on you. Once your trucks have rolled a while, take this step again.",
    }),
    say((x) => {
      const pull = x.cfg.safety.enforcement.pullIn.alert;
      const ins = x.cfg.insurance.perAlert;
      return `An area over its line is an alert. While it's on, scales pull you in at least ${fig.pct(pull)} of the time, insurance costs ${fig.pct(ins)} more per alert from the next renewal, and an auditor may call. No button clears it: recent points weigh most, they drop off after two years, and clean inspections dilute them.`;
    }),
    ask("Your Vehicle maintenance figure is creeping toward its line. What's the best move?", [
      right("Fix the trucks' defects before an inspector finds them.", "Yes. Defects are where maintenance points come from. Fixed, they can't be found, and every clean inspection thins out the old ones."),
      wrong("Nothing: the record resets every week.", "It's recounted each week, but points weigh for two years, most while recent. It needs fewer new points, not a new week."),
      wrong("Pay the fines early to wipe the points.", "Fines are paid at once and that's that. The points stay on the record and fade with time."),
    ]),
    say("That's the record. Run legal, fix what breaks, and it'll be the dullest page in the game. Dull is the goal.", { mood: "laugh" }),
  ],
});
