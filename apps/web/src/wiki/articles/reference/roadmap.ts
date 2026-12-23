import type { EconomyConfig } from "@lanes/config";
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
    layerRow("Brokerage", "A second company of yours that takes freight from shippers and posts it for carriers.", L.layers.brokerage.afterDays, cfg.brokerage.enabled, "your-brokerage"),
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
    summary: "What the game runs today, which parts open later in the beta, and how to read a plan that has no date.",
    level: "reference",
    body: [
      p(
        "LANES opens in layers. The hauling game runs end to end from the first day; some screens open later, on days counted from the beta's start, and some systems are written up but not in the game yet. This page says which is which, from the rules the world runs right now.",
      ),
      h2("What's open, and when"),
      table(["Layer", "What it is", "When", "Read more"], rows),
      p(
        `A locked tile under More says what it will be and what opens it, so you never have to come here to find out. ${link("the-unlock-ladder")} explains the ladder itself: why the layers wait, and what a company can do before they open. A layer counts days from the beta's start, not from the day you joined: a company that starts late finds more of the game open.`,
      ),
      h2("The world itself"),
      p(
        sw.humansOnly
          ? `Every company in the shared world is run by a person. The game runs no carriers and no brokers of its own there; shippers post their freight on the board directly. ${link("who-else-is-out-there")} has the details.`
          : `Today the shared world holds companies run by people and companies run by the game: owner-operators, fleets and brokers that bid and post beside you. A world of people's companies only is planned; ${link("a-world-of-players")} describes it, and ${link("who-else-is-out-there")} says who you meet today.`,
      ),
      p(
        sw.openMap
          ? `The map opens city by city: the world starts with a few cities open, and the next one opens when the open ones are busy enough. ${link("the-map-opens-city-by-city")} says how.`
          : `Every city on the map is open today. A world that opens city by city, starting small and growing as its trucks fill the open cities, is planned; ${link("the-map-opens-city-by-city")} describes it.`,
      ),
      h2("How to read a plan"),
      list([
        "<b>Nothing on this page has a date</b> unless the game itself counts it, like the layers' days above.",
        "<b>Plans change.</b> A system written up in this wiki may ship differently, later, or not at all. Articles about something not yet in the game carry a banner that says so.",
        "<b>Nothing here is a promise about money.</b> FD is the game's currency; what you earn in the game depends on how you play and how the market moves.",
        `<b>Rules move for everyone at once.</b> When the world moves to new rules, the title screen says so, and the wiki follows the rules the world runs. ${link("one-fair-world")} explains how one world keeps one set of rules for everyone.`,
      ]),
      julia(
        `My page under More keeps a line on what's next on the road for your company. It's mostly this page, with fewer tables and more optimism. If there's a layer you're waiting for, spend the wait on clean deliveries. The shippers remember.`,
      ),
      h2("Telling us what you want"),
      p(
        `What players ask for moves the plan. ${link("feedback")} shows how to send an idea from inside the game, and what makes one easy to act on.`,
      ),
    ],
  });
};
