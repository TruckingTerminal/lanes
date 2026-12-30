import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
import { WIKI_SERVER } from "../../../copy-server.js";
import { article, clock, flow, h2, h3, hours, inLanes, julia, link, list, p, term } from "../../kit.js";

/** R10: one shared world, orders and how they land, and rulesets. */
export default (cfg: EconomyConfig) => {
  const [r1] = cfg.time.boardRoundHours;
  const fairTurn = cfg.dispatcher.limits.enabled && cfg.dispatcher.limits.fairTurn?.enabled === true;
  return article({
    id: "one-fair-world",
    section: "reference",
    title: "One fair world",
    summary: "Why every player sees the same world: there's one market, orders take effect at the same moment everywhere, luck is the same on every screen, nothing can be paused or undone, and the world runs on one set of rules.",
    level: "reference",
    body: [
      p(`The live world of LANES is one world. Every player's trucks run on the same roads, bid on the same board and wait at the same docks. Nobody gets a private copy of the live market, there's no second server with better loads, and nobody can rewind it. This page explains how that works and what it means for you.`),
      h2("One market"),
      list([
        // Page batch P85a, item 12: population.humansOnly: no company of the game's in the shared world.
        `Every company, ${cfg.population.humansOnly?.enabled === true ? "yours and other players'" : "yours, other players' and the AI's"}, competes for the same freight, on the same board, in the same rounds.`,
        `When someone else books a load, it's gone for you right away. When you win a load, the market learns from the rate you won it at.`,
        `Some rules protect companies run by people, such as the limits on your dispatcher. Wherever one applies, the game tells you so.${fairTurn ? ` Here's one of them: when dispatchers check for Book now loads, people's trucks take turns in one line, and the truck that has waited longest for a load goes first (${link("the-owners-limits")}).` : ""}`,
      ]),
      h2("Orders"),
      p(globalThis.__LANES_SERVER__ ? WIKI_SERVER.orders : `Anything you do that changes the world is an <b>order</b>: a bid, a booking, a hire, a standing order. In the live world, an order doesn't take effect the instant you press the button. The game stamps it with a time a little way ahead, about half a real minute later, so it can reach every player's screen first. Then it takes effect at that game minute, on every screen at the same time. If several orders are stamped with the same minute, they're applied in one agreed order that's the same everywhere.`),
      flow(
        globalThis.__LANES_SERVER__ ? WIKI_SERVER.flow.map((x) => ({ ...x })) : [
          { label: "You press", sub: "Bid, Book, Hire…" },
          { label: "Stamped", sub: "a game minute ahead", via: "the order" },
          { label: "Shared", sub: "reaches every screen", via: "sent" },
          { label: "Lands", sub: "the same minute, everywhere", tone: "good", via: "then" },
        ],
        { caption: "What happens to an order in the live world." },
      ),
      p(globalThis.__LANES_SERVER__ ? WIKI_SERVER.orderWait(clock(r1)) : `That short wait only matters when you cut it close. If you place a bid in the last moments before the ${clock(r1)} round, it can arrive after the round and wait for the next one.`),
      h2("Chance"),
      p(`There's plenty of luck in LANES: breakdowns, inspections, a driver's mood, which loads a shipper posts. But the dice belong to the world, not to your screen. Every screen works out the world from the same orders and the same dice. If your truck breaks down, it breaks down on everyone's screen, and if you reload the page, you get the exact same world back.`),
      julia(`My grandmother said fair doesn't mean everyone gets the same luck. It means everyone rolls the same dice. She was talking about canasta, but it works for freight.`),
      h2("No pause, no undo"),
      list([
        `The live world never pauses. A game day goes by every ${hours(cfg.time.realHoursPerGameDayLive)} whether you're watching or not, and your trucks and your dispatcher keep working the whole time (${link("game-time")}).`,
        `Nothing resets and nothing gets undone. If you sell something, it's sold. If you release a load, it's released. The game asks you to confirm before a big purchase or anything you can't take back.`,
        `There are no saves. The world is its history: every order anyone has ever given, applied in order.`,
      ]),
      p(`Test worlds are the opposite. A test world is your own private copy of the rules, with nobody in it but you and ${cfg.population.humansOnly?.enabled === true ? `${standInsSaid(cfg, "one-truck carriers the game runs")}, standing in for other players` : "the AI"}. You can pause it, speed it up and start it over (${link("worlds")}). Nothing you do in a test world touches the live one.`),
      h2("Rulesets"),
      p(`The rules a world runs on, down to every figure and every switch, are called its ${term("ruleset")}. A world keeps the ruleset it was opened on, because replaying its history under different rules would change its past. You'd get a different breakdown here and a different winning bid there, and by the end of the week it would be a different world.`),
      h3("When the rules change"),
      list([
        `A new version of the rules is a new ruleset.`,
        `A test world from older rules can't be replayed under new ones, so you start a new world.`,
        globalThis.__LANES_SERVER__ ? WIKI_SERVER.update : `The live world runs on the rules it was opened on. If your page has different rules, it won't run the live world. The title screen says <i>Update in progress</i>, names both rulesets, and asks you to reload in a little while.`,
      ]),
      p(`Every figure in this wiki comes from the ruleset the game is running, and those are the same figures the game itself uses. When the rules change, the wiki changes with them.`),
      julia(`I like a game where the rulebook and the referee agree. You'd be amazed how rare that is in trucking.`, "proud"),
      inLanes({ screen: "Title screen", control: globalThis.__LANES_SERVER__ ? "Continue" : "Continue, or Update in progress" }, [
        p(`The title screen tells you if the live world can't be reached, or if the page and the world are on different rules. Once you're in, the clock on the top bar is the world's clock, and it's the same on every screen.`),
        p(`<b>Read next:</b> ${link("game-time")}, ${link("worlds")}, ${link("who-else-is-out-there")}.`),
      ]),
    ],
  });
};
