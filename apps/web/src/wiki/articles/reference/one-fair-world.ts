import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
import { article, clock, flow, h2, h3, hours, inLanes, julia, link, list, p, term } from "../../kit.js";

/** R10: one shared world, orders and how they land, and rulesets. */
export default (cfg: EconomyConfig) => {
  const [r1] = cfg.time.boardRoundHours;
  const fairTurn = cfg.dispatcher.limits.enabled && cfg.dispatcher.limits.fairTurn?.enabled === true;
  return article({
    id: "one-fair-world",
    section: "reference",
    title: "One fair world",
    summary: "Why every player sees the same world: one market, orders that land at the same moment everywhere, chance that belongs to the world, no pause or undo, and the rulesets a world runs on.",
    level: "reference",
    body: [
      p(`The live world of LANES is one world. Every player's trucks run on the same roads, bid on the same board and wait at the same docks. There is no private copy of the live market, no second server with better loads, and no way to rewind it. This page explains how that holds together, and what it means for you.`),
      h2("One market"),
      list([
        // Page batch P85a, item 12: population.humansOnly: no company of the game's in the shared world.
        `Every company, ${cfg.population.humansOnly?.enabled === true ? "yours and other players'" : "yours, other players' and the AI's"}, competes for the same freight on the same board, through the same rounds.`,
        `A load booked by someone else is gone for you, the moment it's booked. A rate you win at is a rate the market learns from.`,
        `Rules that protect a person's company, such as the limits on your dispatcher, are named as such wherever they apply.${fairTurn ? ` One of them: when dispatchers look for Book now loads, people's trucks take their turns in one line, the truck that has waited longest for a load first (${link("the-owners-limits")}).` : ""}`,
      ]),
      h2("Orders"),
      p(`Everything you do that changes the world, a bid, a booking, a hire, a standing order, is an <b>order</b>. In the live world an order doesn't land the instant you press the button. It is stamped with a game minute a little ahead, about half a real minute later, so it can reach every player's screen first, and then it takes effect at that minute on every screen at once. Orders that land at the same minute are applied in one agreed order, the same everywhere.`),
      flow(
        [
          { label: "You press", sub: "Bid, Book, Hire…" },
          { label: "Stamped", sub: "a game minute ahead", via: "the order" },
          { label: "Shared", sub: "reaches every screen", via: "sent" },
          { label: "Lands", sub: "the same minute, everywhere", tone: "good", via: "then" },
        ],
        { caption: "An order's road in the live world." },
      ),
      p(`That small wait matters only at the edges: a bid placed in the last moments before the ${clock(r1)} round can land after it, and then waits for the next one.`),
      h2("Chance"),
      p(`LANES has plenty of chance in it: breakdowns, inspections, a driver's mood, which loads a shipper posts. But the dice belong to the world, not to your screen. Every screen works the world out from the same orders with the same dice, so a breakdown that happens to your truck happens on everyone's screen, and a reload of the page brings back the very same world.`),
      julia(`My grandmother said fair isn't everyone getting the same luck; it's everyone rolling the same dice. She said it about canasta. It works for freight.`),
      h2("No pause, no undo"),
      list([
        `The live world never pauses. A game day passes every ${hours(cfg.time.realHoursPerGameDayLive)} whether you're watching or not, and your trucks and your dispatcher keep working meanwhile (${link("game-time")}).`,
        `Nothing resets and nothing is undone. A sale is a sale; a load released is released. Big spends and presses that can't be taken back ask you to confirm first.`,
        `There are no saves. The world is its history: every order anyone has given, applied in order.`,
      ]),
      p(`Test worlds are the opposite: your own private copy of the rules, with only you and ${cfg.population.humansOnly?.enabled === true ? `${standInsSaid(cfg, "one-truck carriers the game runs")}, standing in for other players,` : "the AI"} in it, which you can pause, speed up and start again (${link("worlds")}). Nothing in a test world touches the live one.`),
      h2("Rulesets"),
      p(`The rules a world runs on, every figure and every switch, are its ${term("ruleset")}. A world keeps the ruleset it was opened on, because replaying its history under different rules would change its past: a different breakdown here, a different winning bid there, and a different world by the end of the week.`),
      h3("When the rules change"),
      list([
        `A new version of the rules is a new ruleset.`,
        `A test world from older rules can't be replayed under new ones; you start a new one.`,
        `The live world runs the rules it was opened on. If your page has been updated to newer rules than the live world's, the title screen says <i>Update in progress</i> and names both rulesets, and asks you to reload in a little while.`,
      ]),
      p(`Every figure this wiki prints comes from the ruleset the game is running, the same figures the engine uses. When the rules change, the wiki changes with them.`),
      julia(`I like a game whose rulebook and referee agree. You'd be amazed how rare that is in trucking.`, "proud"),
      inLanes({ screen: "Title screen", control: "Continue, or Update in progress" }, [
        p(`The title screen tells you when the live world can't be reached and when the page and the world disagree on rules. Inside, the clock on the top bar is the world's clock, the same on every screen.`),
        p(`<b>Read next:</b> ${link("game-time")}, ${link("worlds")}, ${link("who-else-is-out-there")}.`),
      ]),
    ],
  });
};
