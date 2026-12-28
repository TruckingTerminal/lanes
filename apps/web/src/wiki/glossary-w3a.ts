import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { days, pct } from "./kit.js";

/**
 * Pack W3A's terms: the words its articles (the rest of loads and the market, M8 to M17) introduce, in glossary.ts's shape.
 * Reload odds, vetting and standing replace the first entries of the same id. Figures come from the config.
 */
export function glossaryW3a(cfg: EconomyConfig): Term[] {
  const s = cfg.standing;
  const k = s.perks;
  return [
    { id: "reference-rate", word: "Reference rate", def: "What a lane pays per mile right now, before the poster's own choices: the lane's base, the market's loads per truck, the trailer, the season, the destination and the pass-throughs. Every load's price is built from it.", article: "how-rates-are-set", heading: "the-reference-rate-piece-by-piece" },
    { id: "reload-odds", word: "Reload odds", def: "How easily a truck of a given trailer finds its next load at a market: its balance of freight out against in, times how busy its board has been lately against the country's average. 1 is ordinary.", article: "reload-odds", heading: "how-the-game-reads-a-market" },
    { id: "freight-demand", word: "Freight demand", def: "The country's demand reading: a slow wave, different in every world, that multiplies how many loads every market posts. Over 1 is busier than usual, under 1 quieter.", article: "booms-and-busts", heading: "freight-demand-country-wide" },
    // population.dial: on in a world of the game's companies; off in a world of people's companies (live.ts).
    cfg.population.dial.enabled
      ? { id: "population-dial", word: "Population dial", def: "A published rule that keeps the number of carriers the game runs in proportion to the freight when the national loads per truck leave their band. It never touches players' companies, freight, rates or cash.", article: "booms-and-busts", heading: "the-population-dial" }
      : { id: "population-dial", word: "Population dial", def: "A published rule, switched off in this world, that would keep the number of carriers the game runs in proportion to the freight when the national loads per truck leave their band. It never touches players' companies, freight, rates or cash.", article: "booms-and-busts", heading: "the-population-dial" },
    { id: "rack-spread", word: "Rack spread", def: `The dial that sets diesel's price around its base: it moves ${pct(cfg.stabilizers.rackStepPerMonth)} a month at most and stays within ${pct(cfg.stabilizers.rackSpreadBand)} either side.`, article: "fuel", heading: "the-price" },
    { id: "contract-reference", word: "Contract reference", def: `A market's contract rate level for a lane and trailer. It follows the spot market slowly, catching up over weeks, and prices brokers' contracts with shippers and carriers' contract offers.`, article: "brokers", heading: "why-broker-rates-lag" },
    { id: "acceptance", word: "Acceptance", def: `The share of a contract's tenders a carrier takes, as the shipper scores it, recent answers counting most. Under ${pct(cfg.contracts.cutBelow)} the contract loses a load a week; at ${pct(cfg.contracts.renewAbove)} or more when its term ends, the shipper offers a new one.`, article: "contracts-and-tenders", heading: "acceptance" },
    { id: "performance-stake", word: "Performance stake", def: `FD locked when you sign a direct contract or a dedicated lane, ${cfg.contracts.direct.stakeWeeks} weeks of its freight, returned at the end. A tender turned down is paid from it; when it's spent, the contract ends.`, article: "contracts-and-tenders", heading: "the-stake" },
    { id: "vetting", word: "Vetting", def: `The level a poster sets for who may take its load: open to anyone, standard (authority ${days(cfg.fraud.vetting.standard.minAuthorityDays)} old) or strict (a proven record).`, article: "vetting", heading: "the-three-levels" },
    { id: "standing", word: "Standing", def: `A market's scorecard on you, tier 1 to ${s.loadFloors.length}, built from its shippers' own loads you've delivered over the last ${days(s.windowDays)}, on time and without marks.`, article: "standing" },
    { id: "dock-priority", word: "Dock priority", def: `A standing perk from tier ${k.dockTier}: at that market's docks your trucks' loading and unloading take up to ${k.dockMinutes} minutes less.`, article: "standing", heading: "what-the-tiers-open" },
    { id: "first-call", word: "First call", def: `A standing perk from tier ${k.firstCallTier}: a market's shippers hold one of their new loads for you alone until the next clearing, before it goes to the board. Passing costs nothing.`, article: "standing", heading: "first-call" },
    { id: "dedicated-lane", word: "Dedicated lane", def: `A standing perk at tier ${k.dedicatedTier}: your busiest lane out of a market as a contract, ${k.dedicated.loadsPerWeek} loads a week for ${days(k.dedicated.termDays)}, with a performance stake.`, article: "standing", heading: "what-the-tiers-open" },
    { id: "market-lens", word: "Markets view", def: "The map's market view: each city glows by how well a day's work out of it pays (Hot, Fair or Slow), with your truck's three best picks numbered. On while Rates is open, or pinned from the map.", article: "reading-the-market", heading: "the-lens" },
  ];
}
