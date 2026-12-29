import type { EconomyConfig } from "@lanes/config";
import { localFreightRuns } from "../../../localfreight.js";
import { article, h2, julia, link, list, num, p, table } from "../../kit.js";
import { worldSwitches } from "../../w6b-shared.js";

/**
 * R12, what's live and what's next. True to config unlockLadder (the layers and their days, counted from the beta's
 * first day: apps/web/src/ladder.ts), businesses.enabled, brokerage.enabled, robbery.enabled (the Back Lot, off), and
 * the switches population.humansOnly and freight.openMap. Names no date and promises no feature and no money.
 */
export default (cfg: EconomyConfig) => {
  const L = cfg.unlockLadder;
  const sw = worldSwitches(cfg);
  // A game day in the live world is cfg.time.realHoursPerGameDayLive real hours: the layers' days as real weeks.
  const realWeeks = (d: number) => {
    const w = Math.round((d * cfg.time.realHoursPerGameDayLive) / 24 / 7);
    return `about ${num(w)} real week${w === 1 ? "" : "s"}`;
  };
  const ladderOn = L.enabled && L.beta.enabled;
  const layerRow = (name: string, what: string, afterDays: number, on: boolean, art: string) => [
    name,
    what,
    !on ? "Not in this world's rules" : ladderOn ? `From day ${num(afterDays)} of the beta (${realWeeks(afterDays)})` : "Open from the start",
    link(art),
  ];

  const rows = [
    ["Hauling", "The freight market, your trucks and trailers, drivers, dispatchers and managers, docks, weather and terrain, the used lot and loans, insurance, inspections, Miles.", "Open from the start", link("first-week")],
    layerRow("Businesses", "Yards, shops, fuel stations, truck stops, dealerships, and facilities that ship their own freight.", L.layers.businesses.afterDays, cfg.businesses.enabled, "businesses"),
    layerRow("Brokerage", "A second company you own, which takes freight from shippers and posts it for carriers.", L.layers.brokerage.afterDays, cfg.brokerage.enabled, "your-brokerage"),
    [
      "The Back Lot",
      "The underside of the freight world, player against player.",
      cfg.robbery.enabled ? "In this world's rules" : "A future season",
      link("the-back-lot"),
    ],
  ];

  return article({
    id: "roadmap",
    section: "reference",
    title: "What's live, what's next",
    summary: "What's in the game today, which parts open later in the beta, and how to read a plan that has no date.",
    level: "reference",
    body: [
      p(
        "LANES opens in layers. You can haul freight from start to finish on day one. Some screens open later, on days counted from the start of the beta. Some systems are described in this wiki but aren't in the game yet. This page tells you which is which, based on the rules the world runs on right now.",
      ),
      h2("What's open, and when"),
      table(["Layer", "What it is", "When", "Read more"], rows),
      p(
        `A locked tile under More tells you what it will be and what opens it, so you don't have to come here to find out. ${link("the-unlock-ladder")} explains why the layers wait and what your company can do before they open. The days count from the start of the beta, not from the day you joined. If you start late, more of the game is already open.`,
      ),
      h2("The world itself"),
      p(
        sw.humansOnly
          ? `Every company in the shared world is run by a person. The game doesn't run any carriers or brokers there, so shippers post their freight straight to the board. ${link("who-else-is-out-there")} has the details.`
          : `Today the shared world has companies run by people and companies run by the game. The game's owner-operators, fleets and brokers bid and post loads right alongside you. A world with only people's companies is planned. ${link("a-world-of-players")} describes it, and ${link("who-else-is-out-there")} tells you who you'll meet today.`,
      ),
      p(
        sw.openMap
          ? `The map opens city by city. The world starts with a few cities open, and the next one opens when those are busy enough. ${link("the-map-opens-city-by-city")} explains how.`
          : localFreightRuns(cfg)
            ? `Every city on the map is open from a world's first day, and each city's freight follows the trucks that work there. ${link("the-map-opens-city-by-city")} explains how.`
            : `Every city on the map is open today. We're planning a world that starts small and opens more cities as trucks fill the ones it has. ${link("the-map-opens-city-by-city")} describes it.`,
      ),
      h2("How to read a plan"),
      list([
        "<b>Nothing on this page has a date</b> unless the game itself counts the days, as it does for the layers above.",
        "<b>Plans change.</b> A system described in this wiki may turn out different, come later, or never come at all. An article about something that isn't in the game yet has a banner that says so.",
        "<b>Nothing here is a promise about money.</b> FD is the game's currency; what you earn in the game depends on how you play and how the market moves.",
        `<b>Everyone in a world plays by the same rules.</b> A world keeps the rules it was opened on, and the wiki describes those rules. ${link("one-fair-world")} explains how that works.`,
      ]),
      julia(
        `My page under More always has a line about what's next for your company. It's mostly this page, with fewer tables and more optimism. If you're waiting for a layer to open, spend the time making clean deliveries. Shippers remember.`,
      ),
      h2("Telling us what you want"),
      p(
        `What players ask for shapes the plan. ${link("feedback")} shows you how to send an idea from inside the game, and what makes an idea easy to act on.`,
      ),
    ],
  });
};
