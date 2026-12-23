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
    summary: "How the Back Lot will meet the Logbook: the criminal milestones, what a conviction forfeits, and what a crew's take can and can't be used for.",
    level: "game",
    future: true,
    body: [
      p(`The Logbook records a company's milestones: things it has done, like loads handled, a clean quarter, a truck owned. Hauling has its milestones. The Back Lot adds a second road beside them, with milestones of its own and a much steeper drop at the edge.`),
      p(`<b>Today:</b> the Logbook and its honest milestones are live (${link("the-token")} has how they work). The criminal milestones below belong to the Back Lot, a future season: no crew can be hired yet, so none of them can be reached. Their details may change before it ships.`),

      h2("The criminal milestones"),
      table(
        ["Milestone, in the game's words", "What counts"],
        [
          ["a crew of yours hit", "One hit by a crew you hired."],
          ["five hits by your crews", "Hits by your crews, added up."],
          ["a rig taken and chopped", "A hit that took the rig itself."],
          ["100,000 FD fenced", "What reached you from the fence and the chop shop, after the wash fee."],
        ],
      ),
      p(`Misses never count, and neither does a crew that gave up.`),

      h2("What a conviction forfeits"),
      p(`This is the steep drop. A ${term("conviction")} (${link("heat-and-the-law")}) closes the company's Logbook. Whatever of its allocation the milestones haven't unlocked yet, on either road, is forfeited, and nothing after the conviction can be reached. Honest progress is at stake too: a company halfway along the honest road loses the half it hadn't reached.`),
      p(`It comes on top of everything else: the fine, the suspension and the contracts it ends, the record.`),
      julia(`I'll keep this one short. One conviction closes the book on both roads.`, "concerned"),

      ...(cfg.robbery.takeLocked
        ? [
            h2("What a crew brings in"),
            p(`What reaches a hirer from the fence and the chop shop is spend-only FD. It can be spent in the game, and it can't be cashed out.`),
          ]
        : []),

      h2("For the defending side"),
      p(`The Back Lot adds an honest milestone too: "a truck with every security slot fitted". ${link("defending-your-fleet")} has the fittings.`),
      p(`Before this: ${link("channel-19-and-bounties")}. Back to the start: ${link("the-back-lot")}.`),
    ],
  });
};
