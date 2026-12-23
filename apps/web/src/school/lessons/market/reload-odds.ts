import { RELOAD_FAIR_AT, RELOAD_GOOD_AT } from "@lanes/engine";
import { ask, fig, flow, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/**
 * 2.4: the load after the load. Reload odds (engine freight.ts reloadOdds, expectedReloadDeadheadMi, bestExitHub): the
 * market's balance times its board lately, and the empty run they mean. Figures from the config (x.cfg); no rate figure.
 * Docs batch W90: the Reload word's thresholds are the engine's (freight.ts RELOAD_GOOD_AT, RELOAD_FAIR_AT), and the load's
 * Headhaul or Backhaul mark (standingOrders.ts loadHaul) is named; "The way out of a slow town" follows it.
 */

/** The expected short hop at reload odds `odds` (board.reloadDeadheadMi ÷ odds), in miles. */
const hop = (x: Ctx, odds: number): number => x.cfg.board.reloadDeadheadMi / odds;

export const RELOAD_ODDS = lesson({
  id: "reload-odds",
  course: "market",
  title: "Reload odds: the load after the load",
  aim: "Read how easily a truck will find its next load where a load delivers, and weigh it before booking.",
  minutes: 4,
  wiki: "reload-odds",
  steps: [
    say("Every load ends somewhere, and your truck is still there when it does. Truckers call the loaded run out the headhaul and the run after it the backhaul. A headhaul into a town that ships little often pays well, precisely because the backhaul will be poor. So I price the trip and the way out together.", {
      mood: "wave",
      picture: flow(["Your load", "Their town", "Next load"], ["delivers", "empty run"], "The load after the load"),
    }),
    say(
      (x) => {
        const days = x.cfg.rates.reloadSmoothingRounds / x.cfg.time.boardRoundHours.length;
        return `Reload odds say how easily a truck of your trailer finds its next load in a market. Two things, multiplied: how much freight the market ships against what it receives, which the map fixes, and how busy its board has been over about ${fig.n(days)} days against the country's. One is an ordinary market in an ordinary week.`;
      },
    ),
    say(
      (x) =>
        `Odds turn into empty miles. At 1, the next load is usually a short hop, about ${fig.n(hop(x, 1))} miles. Lower odds stretch the hop, and under 1 there's a chance of getting stuck: then the truck runs to the best market within ${fig.n(x.cfg.bookNow.desperation.repositionWithinMi)} miles, or sits if none beats staying.`,
      {
        picture: worked(
          [
            { label: "Odds 1", value: (x) => `about ${fig.n(hop(x, 1))} mi`, tone: "good" },
            { label: "Odds 0.5", value: (x) => `${fig.n(hop(x, 0.5))} mi or more`, tone: "bad" },
          ],
          undefined,
          "The empty run to the next load",
        ),
      },
    ),
    say("The game counts this three ways. A load into a poor market pays more per mile, for part of the way out. Your break-even counts the run after. And crowded markets hold more loads for local carriers first, so a visitor waits longer. A rich load into a poor town can lose to two plain ones into busy towns."),
    show("sheet.route", `Open the route on a load's sheet. "Reload at" names where the load leaves you, with a word (good from ${RELOAD_GOOD_AT}, fair from ${RELOAD_FAIR_AT}, else poor), about how many miles empty to the next load, and a Headhaul or Backhaul mark that compares it with the pickup town's. Read it before you book, not after you arrive.`, {
      open: go.to("sheet.route"),
      notHere: "This would be the route on a load's sheet, with its \"Reload at\" line. No truck of yours can take a load right now, so there's no sheet to open. Take this step again when a truck is free.",
      mood: "point",
    }),
    show("board.sort", "The board's sort. Hot markets puts first the loads going where freight is busiest for your trailer, which is where the next load is easiest. Best pay sorts by what the loads pay, and the richest loads often point at the hardest places to leave.", {
      open: go.to("board.sort"),
      notHere: "This would be the board's sort, at the top of the load board. No truck of yours can take a load right now: they're busy, or the company is still being set up. The board fills again as a truck comes free.",
    }),
    show("board.filter", "Filter opens the destination box, among others: type a town or a state, and the board shows only loads going there. Useful when you already know where you'd like the truck to end up, say, a busy market or home.", {
      open: go.to("board.filter"),
      notHere: "This would be the board's Filter, beside the sort. No truck of yours can take a load right now, so the board isn't showing. Come back when a truck is free.",
    }),
    ask("A load into a quiet farm town pays a fat rate per mile. What's the catch?", [
      right("The truck may sit, or run far empty, to find its next load.", "Right. The rate pays you for part of that run, and sometimes enough. Check \"Reload at\" and decide with both halves in view."),
      wrong("None. A high rate is the whole story.", "If only. The rate is high partly because the backhaul is poor. Price the trip and the way out together."),
      wrong("The receiver will pay late.", "Pay terms come from the poster, not the town. The catch is the empty run after: read \"Reload at\" first."),
    ]),
  ],
});
