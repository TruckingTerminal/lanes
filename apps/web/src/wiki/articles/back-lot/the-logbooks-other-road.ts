import type { EconomyConfig } from "@lanes/config";
import { article, h2, julia, link, p, table, term } from "../../kit.js";

/**
 * B9, the Logbook's other road: the criminal milestones, what a conviction forfeits, and the take's spend-only rule
 * (pack W7). A future season for the crews' milestones (logbook.ts MILESTONES, their `open` needs robbery on);
 * token.ts convictionForfeit (what is still locked is forfeited and the book closes);
 * robbery.ts payBoard (`robbery.takeLocked`: the take is spend-only). The milestones' words are the game's
 * (milestoneText). Nothing here ties the criminal road to FD that can be withdrawn, cashed out or sold.
 */
export default (cfg: EconomyConfig) => {
  return article({
    id: "the-logbooks-other-road",
    section: "back-lot",
    title: "The Logbook's other road",
    summary: "How the Back Lot will connect to the Logbook: the criminal milestones, what you lose if you're convicted, and what you can and can't do with what a crew brings in.",
    level: "game",
    future: true,
    body: [
      p(`The Logbook records your company's milestones: things it has done, like handling a certain number of loads, finishing a clean quarter or owning a truck. Those are the honest milestones. The Back Lot adds a second road beside them, with its own milestones and a much steeper drop at the edge.`),
      p(`<b>Today:</b> the Logbook and its honest milestones are already in the game (${link("the-token")} explains how they work). The criminal milestones below belong to the Back Lot, which is a future season. Nobody can hire a crew yet, so nobody can reach any of them. The details may change before the season opens.`),

      h2("The criminal milestones"),
      table(
        ["Milestone, in the game's words", "What counts"],
        [
          ["a hit by one of your crews", "A crew you hired pulls off one robbery."],
          ["five hits by your crews", "Every robbery your crews pull off, added up."],
          ["a rig taken and chopped", "A robbery where your crew takes the truck itself."],
          ["100,000 FD fenced", "What you've been paid by the fence and the chop shop, after the wash fee."],
        ],
      ),
      p(`Misses don't count, and neither does a crew that gives up.`),

      h2("What a conviction forfeits"),
      p(`This is the steep drop. A ${term("conviction")} (${link("heat-and-the-law")}) closes your company's Logbook. You lose whatever part of your allocation the milestones haven't unlocked yet, on either road, and you can't reach any more milestones after that. Your honest progress is at stake too. If your company is halfway along the honest road, it loses the half it hasn't reached.`),
      p(`That comes on top of everything else: the fine, the suspension, the contracts it ends, and the mark on your record.`),
      julia(`I'll keep this one short. One conviction closes the book on both roads.`, "concerned"),

      ...(cfg.robbery.takeLocked
        ? [
            h2("What a crew brings in"),
            p(`What the fence and the chop shop pay you is spend-only FD. You can spend it in the game, but you can't cash it out.`),
          ]
        : []),

      h2("For the defending side"),
      p(`The Back Lot adds an honest milestone too: "a truck with every security slot fitted". ${link("defending-your-fleet")} covers the fittings.`),
      p(`Before this: ${link("channel-19-and-bounties")}. Back to the start: ${link("the-back-lot")}.`),
    ],
  });
};
