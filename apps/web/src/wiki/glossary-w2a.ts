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
    { id: "live-world", word: "Live world", def: `The one world every player shares. It runs on the real clock, with a game day every ${realDay} real hours, and it never pauses or resets.`, article: "worlds" },
    { id: "test-world", word: "Test world", def: `A private practice world with the same rules, kept on your own device, with only you and ${cfg.population.humansOnly?.enabled === true ? `${standInsSaid(cfg, "one-truck carriers the game runs")}, standing in for other players,` : "the game's own companies"} in it. You can pause it and speed it up.`, article: "worlds" },
    { id: "home-hub", word: "Home hub", def: "The city your company is based in. It decides where you get a local edge with shippers and how much yard rent you pay, and it helps set the price of your insurance.", article: "home-hub" },
    { id: "local-first", word: "Local-first", def: `The head start you get close to home. For one round, shippers in a market offer some of their loads only to carriers based within ${cfg.map.nearbyRadiusMi} miles. After that, anyone can take them.`, article: "home-hub", heading: "the-local-edge" },
    { id: "yard-rent", word: "Yard rent", def: `A weekly charge for each truck after your first. It depends on how big and how crowded your home hub is, and the base is ${fd(cfg.homeBase.yardPerTruckWeek)} a truck.`, article: "home-hub", heading: "yard-rent" },
    { id: "lease-deposit", word: "Lease deposit", def: `Money the lessor holds back from your pay. It keeps ${pct(k.escrowShareOfPay)} of each load until it's holding ${pct(k.depositShare)} of the leased truck's value. The money is still yours, so it's not a cost${k.depositToPurchase ? ", and it counts toward the first truck you buy" : ""}.`, article: "first-week", heading: "the-lease" },
    { id: "julia", word: "Julia", def: "Your operations advisor in the game. She runs the walkthrough, answers What now? and talks to you in the strip at the top of each screen.", article: "the-screen", heading: "julia-and-what-now" },
    { id: "what-now", word: "What now?", def: "A button in Julia's strip. Press it and she tells you the one thing she'd do next for your company, with a button that takes you there.", article: "the-screen", heading: "julia-and-what-now" },
    { id: "more", word: "More", def: "The fourth tab. It's the back office, with a tile for every other screen, from Help and Company to the Dealer and Rates.", article: "the-screen", heading: "the-four-tabs" },
    { id: "explain-sheet", word: "Explain sheet", def: "The sheet that slides up when you tap a number with a dotted underline. It tells you what the number is, how it's worked out from your own numbers and what makes it change.", article: "the-screen", heading: "figures-that-explain-themselves" },
    // Loads and the market.
    { id: "load-board", word: "Load board", def: "The list of open loads waiting for a truck. In LANES, it's the Loads tab.", article: "load-board" },
    { id: "book-now", word: "Book now", def: "A load's posted price. Take it and the load is yours right away. You don't have to wait for a round.", article: "book-now" },
    { id: "bid", word: "Bid", def: "A sealed offer to haul a load at a rate per mile that you name. All the bids are opened and settled at the next board round.", article: "bidding" },
    { id: "board-round", word: "Board round", def: `When the sealed bids are opened and each load goes to its best bid. It happens twice a game day, at ${clock(r1)} and ${clock(r2)}.`, article: "bidding", heading: "how-a-round-clears" },
    { id: "hand-bid", word: "Hand bid", def: "A bid you place yourself on the load sheet, instead of leaving it to your dispatcher's standing orders. It replaces the dispatcher's bids for that truck in that round.", article: "bidding", heading: "bidding-by-hand" },
    { id: "bid-rail", word: "Bid rail", def: "The slider on a load's sheet that sets your bid. It shows your break-even, the price similar loads usually clear at and the Book now price.", article: "bidding", heading: "the-bid-rail" },
    { id: "profit-chip", word: "Profit chip", def: "The big number on a load card. It's what your company would have left if you took the load at its Book now price and paid every cost that comes with it. Green makes money, and red loses money.", article: "break-even", heading: "the-profit-chip" },
    { id: "board-fee", word: "Board fee", def: `What the company that posts a load pays the board: ${pct(cfg.board.posterFeePct)} of what the freight pays them. Carriers don't pay anything to bid or book.`, article: "load-board", heading: "who-pays-for-the-board" },
    { id: "minimum-rent", word: "Minimum rent", def: `The least the lessor takes for a leased truck in a game week. It's ${pct(k.weeklyShareOfValue, 1)} of the truck's value, or about ${fd(k.weeklyShareOfValue * starterValue)} on the first truck. If the lessor's share of that truck's loads comes to less than that, you pay the difference.`, article: "first-week", heading: "the-lease" },
  ];
}
