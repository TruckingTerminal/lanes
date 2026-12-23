import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { clock, fd, pct } from "./kit.js";
import { standInsSaid } from "../copy.js";

/**
 * Pack W2A's terms: the words its articles (getting started, and the first articles on loads and the market) introduce,
 * in glossary.ts's shape. Figures come from the config, as an article's do.
 */
export function glossaryW2a(cfg: EconomyConfig): Term[] {
  const [r1, r2] = cfg.time.boardRoundHours;
  const realDay = cfg.time.realHoursPerGameDayLive;
  const k = cfg.freeEntry.leases.byValue;
  const starterValue = k.starterValueShare * (cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van);
  return [
    // Getting started.
    { id: "live-world", word: "Live world", def: `The one world every player shares. It runs on the real clock, a game day every ${realDay} real hours, and never pauses or resets.`, article: "worlds" },
    { id: "test-world", word: "Test world", def: `A private practice copy of the rules, kept on your own device, with only you and ${cfg.population.humansOnly?.enabled === true ? `${standInsSaid(cfg, "one-truck carriers the game runs")}, standing in for other players,` : "the AI companies"} in it. You can pause it and speed it up.`, article: "worlds" },
    { id: "home-hub", word: "Home hub", def: "The city your company is based in. It sets your local edge with shippers, your yard rent and where your insurance is written.", article: "home-hub" },
    { id: "local-first", word: "Local-first", def: `A share of a market's loads that shippers offer only to carriers based within ${cfg.map.nearbyRadiusMi} miles for a round before anyone else may take them.`, article: "home-hub", heading: "the-local-edge" },
    { id: "yard-rent", word: "Yard rent", def: `A weekly charge for each truck past your first, set by your home hub's size and how crowded it is; the base is ${fd(cfg.homeBase.yardPerTruckWeek)} a truck.`, article: "home-hub", heading: "yard-rent" },
    { id: "lease-deposit", word: "Lease deposit", def: `Money the lessor holds back from your pay, ${pct(k.escrowShareOfPay)} of each load, until it holds ${pct(k.depositShare)} of the leased truck's value. It is yours, not a cost${k.depositToPurchase ? ", and it counts toward your first truck of your own" : ""}.`, article: "first-week", heading: "the-lease" },
    { id: "julia", word: "Julia", def: "Your operations adviser in the game. She talks in the strip at the top of each screen, teaches the walkthrough and answers What now?.", article: "the-screen", heading: "julia-and-what-now" },
    { id: "what-now", word: "What now?", def: "A button in Julia's strip that answers with the one thing she would do next for your company, and a button that goes there.", article: "the-screen", heading: "julia-and-what-now" },
    { id: "more", word: "More", def: "The fourth tab: the back office, with a tile for every other screen, from Help and Company to the Dealer and Rates.", article: "the-screen", heading: "the-four-tabs" },
    { id: "explain-sheet", word: "Explain sheet", def: "The sheet that rises when you tap a figure with a dotted underline: what the figure is, how it is worked out from your own numbers, and what moves it.", article: "the-screen", heading: "figures-that-explain-themselves" },
    // Loads and the market.
    { id: "load-board", word: "Load board", def: "The list of open loads waiting for a truck. In LANES it is the Loads tab.", article: "load-board" },
    { id: "book-now", word: "Book now", def: "A load's posted price. Take it and the load is yours at once, with no round to wait for.", article: "book-now" },
    { id: "bid", word: "Bid", def: "A sealed offer to haul a load at a rate per mile you name. Bids are opened and settled at the next board round.", article: "bidding" },
    { id: "board-round", word: "Board round", def: `The moment the sealed bids are opened and each load goes to its best bid: twice a game day, at ${clock(r1)} and ${clock(r2)}.`, article: "bidding", heading: "how-a-round-clears" },
    { id: "hand-bid", word: "Hand bid", def: "A bid you place yourself on the load sheet, as opposed to one your dispatcher places by its standing orders. It replaces the dispatcher's bids for that truck that round.", article: "bidding", heading: "bidding-by-hand" },
    { id: "bid-rail", word: "Bid rail", def: "The slider on a load's sheet that sets your bid, with your break-even, where loads like it clear and Book now marked on it.", article: "bidding", heading: "the-bid-rail" },
    { id: "profit-chip", word: "Profit chip", def: "The big figure on a load card: what the load would leave your company at its Book now, after every cost a load carries. Green pays, red loses money.", article: "break-even", heading: "the-profit-chip" },
    { id: "board-fee", word: "Board fee", def: `What a load's poster pays the board: ${pct(cfg.board.posterFeePct)} of what the freight pays them. Carriers pay nothing to bid or book.`, article: "load-board", heading: "who-pays-for-the-board" },
    { id: "minimum-rent", word: "Minimum rent", def: `The least the lessor takes from a leased truck in a game week: ${pct(k.weeklyShareOfValue, 1)} of the truck's value, about ${fd(k.weeklyShareOfValue * starterValue)} on the first truck. A week whose shares fall short pays the difference.`, article: "first-week", heading: "the-lease" },
  ];
}
