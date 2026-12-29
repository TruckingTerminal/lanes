import type { EconomyConfig } from "@lanes/config";
import { type CompanyNameKind, companyName, type World } from "@lanes/engine";
import { article, days, h2, h3, julia, link, list, p, table, term } from "../../kit.js";

/**
 * B8, Channel 19: the forum, what it hears and when; notoriety (pack W7). A future season: `robbery.lot` with
 * `robbery.notorietyDays` (robbery.ts post, lotStrike, dailyRobbery's cancelled crews, notoriety). Bounties are left out
 * until the owner decides whether they're in the season; the article keeps its outline id. Figures from the config.
 * The made-up evening's companies are named by the game's own generator (engine companyNames.ts), from fixed inputs.
 */

/** The generator's seed for the evening: fixed, so the page reads the same on every build. */
const EVENING_SEED = 7;

/** Names for made-up companies, drawn by the game's own name generator (the one it names its companies with). */
function madeUpCompanies(kinds: readonly CompanyNameKind[]): string[] {
  // The generator reads only the seed, the companies formed so far (their names) and the hubs (for a city's name).
  const companies: { name: string }[] = [];
  const w = { seed: EVENING_SEED, companies, net: { hubs: [] } } as unknown as World;
  for (const kind of kinds) companies.push({ name: companyName(w, kind, "") });
  return companies.map((c) => c.name);
}

/** A company name's possessive: "Carriers'", "Hauling's". */
const owns = (name: string) => (name.endsWith("s") ? `${name}'` : `${name}'s`);
export default (cfg: EconomyConfig) => {
  const r = cfg.robbery;
  const [hit, lucky, target, hirer, late] = madeUpCompanies(["fleet", "oo", "fleet", "fleet", "oo"]) as [string, string, string, string, string];
  return article({
    id: "channel-19-and-bounties",
    section: "back-lot",
    title: "Channel 19",
    summary: "What Channel 19 will hear about the Back Lot and when, the two cases where it names a hirer, and what notoriety counts.",
    level: "game",
    future: true,
    body: [
      p(`Truckers have talked on CB channel 19 for decades. On the Back Lot, ${term("channel-19", "Channel 19")} is where the road gossips: a public forum where word of crews and robberies gets around. It hears plenty. It just never hears anything in time to help.`),
      p(`<b>Today:</b> Channel 19 and notoriety are part of the Back Lot, which is a future season. They aren't in the game yet, and how they work may change before they are. The CB lines you can read on the Economy screen today are chatter about the market, which is a different thing. The game's own cargo thieves are already out there, but when they rob you, it's between you and your insurance company.`),

      h2("What Channel 19 hears"),
      p(`Channel 19 only hears about things after they happen. It never reports that a crew was hired, so nobody gets a warning that one is coming.`),
      table(
        ["News", "What it says", "Names"],
        [
          ["A hit", "Whose truck a crew hit, which market it was near, and what the crew took.", "The company that was robbed. Never the hirer."],
          ["A crew caught, kept quiet", "A crew got arrested going after a company's truck.", "The crew and the target."],
          ["A crew caught, talked", "The same news, plus who the crew was working for.", "The crew, the target and the hirer."],
          ["A hirer stops operating", "The crew it hired to rob a company's truck is off the job.", "The hirer and the target. The target also gets a message."],
        ],
      ),
      p(`If a crew misses and nobody gets caught, Channel 19 never hears about it. It doesn't hear about a crew that gives up, either.`),
      h3("A night on the channel"),
      p(`Here's a made-up evening, to give you the flavor. The companies are invented, and their names come from the same place the game gets names for its own.`),
      list([
        `<i>A crew hit ${owns(hit)} truck near Dallas: its load and the rig itself, chopped.</i>`,
        `<i>The Laredo cousins got pinched near Memphis after going for ${owns(lucky)} truck.</i>`,
        `<i>The Odessa crew got pinched near Atlanta after going for ${owns(target)} truck; word is they were working for ${hirer}.</i>`,
        `<i>The crew ${hirer} put on ${owns(late)} truck is off the job: its hirer stopped operating.</i>`,
      ]),
      p(`Read it slowly and it tells you a lot. Somebody had a bad night in Dallas. ${lucky} got lucky. ${late} didn't find out a crew was after its truck until that crew was gone. And ${owns(hirer)} name came up twice in one evening. The first time, a crew talked. The second time, its crews were called off, which means the company has stopped operating. That's two more times than any hirer wants.`),
      julia(`Channel 19 is wonderful for finding out what already happened. For what's about to happen, buy locks.`),

      h2("Notoriety"),
      p(`${term("notoriety", "Notoriety")} is just a count: how many crews a company has hired in the last ${days(r.notorietyDays)}. Your Logbook shows you yours. The game doesn't penalize you for it. What the law watches is ${term("heat")}, which nobody can see and which works differently. ${link("heat-and-the-law")} explains it.`),

      h2("What it means for your decisions"),
      list([
        `<b>Read Channel 19 like a map.</b> It shows you where robberies cluster and what kinds of freight get taken, so you know where to be careful.`,
        `<b>Channel 19 names a hirer in only two cases.</b> Either a crew gets caught and talks, or the hirer stops operating (because it was suspended, for example) and its crews are called off. When all it reports is a robbery, it never names the hirer.`,
        `<b>If you get robbed, it makes the news, but it's nothing to be ashamed of.</b> Channel 19 names the company that was robbed. Being a victim isn't a mark against you.`,
      ]),
      p(`Before this: ${link("defending-your-fleet")}. Next: ${link("the-logbooks-other-road")}. For the CB and the front page as they work today, see ${link("radio-and-news")}.`),
    ],
  });
};
