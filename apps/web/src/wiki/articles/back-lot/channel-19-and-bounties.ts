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
    summary: "What the road's gossip will hear on the Back Lot and when, when it names a hirer, and what notoriety counts.",
    level: "game",
    future: true,
    body: [
      p(`Truckers have talked on CB channel 19 for decades. On the Back Lot, ${term("channel-19", "Channel 19")} is the road's gossip: a public forum where news of crews and hits gets around. It hears plenty. It just never hears anything in time to help.`),
      p(`<b>Today:</b> Channel 19 and notoriety are part of the Back Lot, a future season, and not in the game yet; how they work may change before it ships. The CB lines you can read on the Economy screen today are the market's chatter, a different thing. The game's own cargo thieves are live, and a theft by them is between you and your insurer.`),

      h2("What Channel 19 hears"),
      p(`Everything on Channel 19 happens after the fact. It never carries a hire, so nobody is warned that a crew is coming.`),
      table(
        ["News", "What it says", "Names"],
        [
          ["A hit", "A crew hit a company's truck, near which market, and what was taken.", "The company robbed. Never the hirer."],
          ["A crew caught, kept quiet", "A crew was pinched going for a company's truck.", "The crew and the target."],
          ["A crew caught, talked", "The same, and who the crew was working for.", "The hirer, too."],
          ["A hirer stops operating", "The crew it put on a company's truck is off the job.", "The hirer and the target. The target is told directly."],
        ],
      ),
      p(`A miss that nobody was caught on never reaches Channel 19, and nor does a crew that gives up.`),
      h3("A night on the channel"),
      p(`A made-up evening, to give you the flavour. The companies are invented, named the way the game names its own.`),
      list([
        `<i>A crew hit ${owns(hit)} truck near Dallas: its load and the rig itself, chopped.</i>`,
        `<i>The Laredo cousins got pinched near Memphis after going for ${owns(lucky)} truck.</i>`,
        `<i>The Odessa crew got pinched near Atlanta after going for ${owns(target)} truck; word is they were working for ${hirer}.</i>`,
        `<i>The crew ${hirer} put on ${owns(late)} truck is off the job: its hirer is done.</i>`,
      ]),
      p(`Read it slowly and it says a lot. Somebody had a bad night in Dallas. ${lucky} got lucky. ${late} learned it had a crew on its truck only once the crew was gone. And ${owns(hirer)} name came up twice in one evening: once from a crew that talked, then again when its crews were called off, which means it has stopped operating. That's twice more than any hirer wants.`),
      julia(`Channel 19 is wonderful for finding out what already happened. For what's about to happen, there are locks.`),

      h2("Notoriety"),
      p(`${term("notoriety", "Notoriety")} is a plain count: how many crews a company has hired in the last ${days(r.notorietyDays)}. Your Logbook shows you yours. The game attaches no penalty to it. What the law watches is ${term("heat")}, which nobody can see and works differently: ${link("heat-and-the-law")}.`),

      h2("What it means for your decisions"),
      list([
        `<b>Read Channel 19 like a map.</b> Where hits cluster, and what kinds of freight they take, tells you where to be careful.`,
        `<b>Channel 19 names a hirer in two cases:</b> a caught crew that talks, and crews called off because the hirer stopped operating, a suspension say. A hit on its own never names the hirer.`,
        `<b>A hit on you is news, but not your shame.</b> Channel 19 names the company robbed; there's nothing wrong with being a victim.`,
      ]),
      p(`Before this: ${link("defending-your-fleet")}. Next: ${link("the-logbooks-other-road")}. For the CB and the front page as they are today: ${link("radio-and-news")}.`),
    ],
  });
};
