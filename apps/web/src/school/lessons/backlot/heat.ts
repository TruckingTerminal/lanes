import { ask, flow, lesson, right, say, wrong } from "../../kit.js";

/**
 * 10.5: how the law closes in: heat, pull-ins and reviews, investigations and convictions. A future season: say and check
 * only. Heat in words (no per-hire, threshold or decay figure); a conviction's costs as figures from x.cfg.
 */
export const HEAT = lesson({
  id: "heat",
  course: "backlot",
  title: "Heat",
  aim: "Know what raises heat, how it fades, what it leads to, and what a conviction costs.",
  minutes: 4,
  wiki: "heat-and-the-law",
  steps: [
    say("This lesson is about a future season, so none of it is in the game yet. Heat is how interested the law is in your company. Every crew you hire adds some, and a crew that gets caught and talks adds a lot more. No screen shows your heat, not even to you.", { mood: "wave" }),
    say("Heat fades with time, but slowly. It goes up in big steps and comes down a little at a time. And a hire that misses adds as much as one that hits."),
    say("While your heat is up, weigh stations pull your trucks in more often. More heat also makes a compliance review more likely. That's a full audit of your logs and maintenance."),
    say("If your company has enough heat when it's reviewed, the review turns into an investigation. The more heat you have, the more likely the auditor is to find the Back Lot's books.", {
      picture: flow(["Heat", "Review", "The case", "Convicted"], ["brings", "becomes", "can end"], "From heat to a conviction"),
    }),
    say((x) => {
      const H = x.cfg.robbery.lot.heat;
      return `A conviction costs you three things. The fine is ${H.fineMultOfFees} times your crew fees from the last 90 days, whether those crews hit or missed. Your authority is suspended for ${H.suspendDays} days, which ends every contract you have running. And you lose the locked share in your Logbook, even the part you earned from honest milestones.`;
    }, { mood: "point" }),
    ask(
      "You hired a bunch of crews, then stopped a week ago. Are you safe from an investigation?",
      [
        right("Not yet. Heat fades slowly.", "Right. Heat doesn't care that you stopped. It only cares how long ago."),
        wrong("Yes. Stopping clears it.", "Heat only fades a little at a time. A bunch of hires stays with you for a while."),
        wrong("Yes, if the crews all missed.", "Misses still add heat, and the fine is based on your fees, not on what the crews took."),
      ],
    ),
  ],
});
