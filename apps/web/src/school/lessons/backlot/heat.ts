import { ask, flow, lesson, right, say, wrong } from "../../kit.js";

/**
 * 10.5: how the law closes in: heat, pull-ins and reviews, investigations and convictions. A future season: say and check
 * only. Heat in words (no per-hire, threshold or decay figure); a conviction's costs as figures from x.cfg.
 */
export const HEAT = lesson({
  id: "heat",
  course: "backlot",
  title: "Heat",
  aim: "Say what raises heat, that it fades, what it brings, and what a conviction costs.",
  minutes: 4,
  wiki: "heat-and-the-law",
  steps: [
    say("A future season's lesson, not in the game yet. Heat is the law's interest in a company. Every crew you hire adds some, and a caught crew that talks adds far more. No screen shows it, not even to you.", { mood: "wave" }),
    say("Heat fades with time, slowly. It goes up by the step and comes down by the drip, and a hire that misses adds as much as one that hits."),
    say("While it's up, weigh stations pull your trucks in more often, and the hotter you are, the likelier a compliance review: a full audit of your logs and maintenance."),
    say("A review of a company with enough heat becomes an investigation. The hotter the company, the likelier the auditor finds the Back Lot's books.", {
      picture: flow(["Heat", "Review", "The case", "Convicted"], ["brings", "becomes", "can end"], "From heat to a conviction"),
    }),
    say((x) => {
      const H = x.cfg.robbery.lot.heat;
      return `A conviction: a fine of ${H.fineMultOfFees} times your crew fees of the last 90 days, your authority suspended ${H.suspendDays} days, which ends every running contract, and your Logbook's locked share forfeited, honest milestones too. The fine counts fees, so it's the same whether the crews hit or missed.`;
    }, { mood: "point" }),
    ask(
      "You hired a burst of crews, then stopped a week ago. Are you safe from an investigation?",
      [
        right("Not yet: heat fades slowly.", "Right. Heat doesn't care that you stopped, only how long ago."),
        wrong("Yes: stopping clears it.", "Heat only fades a little at a time. A burst stays with you for a while."),
        wrong("Yes, if the crews all missed.", "Misses still cost heat, and the fine counts fees, not takes."),
      ],
    ),
  ],
});
