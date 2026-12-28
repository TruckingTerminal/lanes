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
  aim: "Tell how easily a truck will find its next load where this one delivers, and weigh that before you book.",
  minutes: 4,
  wiki: "reload-odds",
  steps: [
    say("Every load ends somewhere, and that's where your truck will be when it's done. Truckers call the loaded run out the headhaul and the run after it the backhaul. A headhaul into a town that doesn't ship much often pays well, because the backhaul will be poor. So I price the trip and the way out together.", {
      mood: "wave",
      picture: flow(["Your load", "Their town", "Next load"], ["delivers", "empty run"], "The load after the load"),
    }),
    say(
      (x) => {
        const days = x.cfg.rates.reloadSmoothingRounds / x.cfg.time.boardRoundHours.length;
        return `Reload odds tell you how easily your trailer finds its next load in a market. They multiply two things. One is how much freight the market ships compared with what it receives, which the map sets. The other is how busy its board has been over about ${fig.n(days)} days compared with the country's. Odds of 1 are average.`;
      },
    ),
    say(
      (x) =>
        `You can turn odds into empty miles. At odds of 1, your next load is usually a short hop away, about ${fig.n(hop(x, 1))} miles. Lower odds mean a longer hop. Under 1, your truck could also get stuck. Then it runs to the best market within ${fig.n(x.cfg.bookNow.desperation.repositionWithinMi)} miles, or it sits if nowhere beats staying put.`,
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
    say("The game counts this three ways. A load into a poor market pays more per mile, to cover part of the way out. Your break-even includes the run after it. And crowded markets hold more loads for local carriers first, so visitors wait longer. Two plain loads into busy towns can beat one rich load into a poor one."),
    show("sheet.route", `Open the route on a load's sheet. "Reload at" tells you how easy it is to find a load where this one ends: good from ${RELOAD_GOOD_AT}, fair from ${RELOAD_FAIR_AT}, poor below that. You also see the likely empty miles to your next load. A Headhaul or Backhaul mark compares it with the pickup town. Read it before you book.`, {
      open: go.to("sheet.route"),
      notHere: "This would be the route on a load's sheet, with its \"Reload at\" line. None of your trucks can take a load right now, so there's no sheet to open. Come back to this step when a truck is free.",
      mood: "point",
    }),
    show("board.sort", "This sorts the board. Hot markets puts loads first if they're going where freight is busiest for your trailer, because that's where your next load is easiest to find. Best pay sorts by what the loads pay. Be careful with that one: the richest loads often go to the hardest places to leave.", {
      open: go.to("board.sort"),
      notHere: "This would be the board's sort, at the top of the load board. None of your trucks can take a load right now. They're busy, or your company is still being set up. The board fills up again when a truck is free.",
    }),
    show("board.filter", "Filter lets you search by destination, among other things. Type a town or a state, and the board shows only the loads going there. It's handy when you already know where you want the truck to end up, like a busy market or home.", {
      open: go.to("board.filter"),
      notHere: "This would be the board's Filter, next to the sort. None of your trucks can take a load right now, so the board isn't showing. Come back when a truck is free.",
    }),
    ask("A load into a quiet farm town pays a fat rate per mile. What's the catch?", [
      right("My truck may sit there, or run far empty, to get its next load.", "Right. The rate pays you for part of that run, and sometimes that's enough. Check \"Reload at\" and look at both halves of the trip before you decide."),
      wrong("There isn't one. A high rate is all that matters.", "If only. Part of the reason the rate is high is that the backhaul is poor. Put a price on the trip and the way out together."),
      wrong("The receiver will pay late.", "When you get paid depends on the poster, not the town. The catch is the empty run afterward, so check \"Reload at\" first."),
    ]),
  ],
});
