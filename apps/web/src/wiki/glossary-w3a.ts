import { orLoads } from "../brokerrules.js";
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
    { id: "reference-rate", word: "Reference rate", def: "What a lane pays per mile right now, before the company posting a load makes its own choices. It's built from the lane's base rate, the market's loads per truck, the trailer, the season, the destination and the pass-through costs. Every load's price starts from it.", article: "how-rates-are-set", heading: "the-reference-rate-piece-by-piece" },
    { id: "reload-odds", word: "Reload odds", def: "How easily a truck with a certain trailer finds its next load in a market. It's the market's freight going out compared with its freight coming in, times how busy its board has been lately compared with the national average. 1 is average.", article: "reload-odds", heading: "how-the-game-reads-a-market" },
    { id: "freight-demand", word: "Freight demand", def: "How much freight the whole country has right now. It's a slow wave, different in every world, that multiplies how many loads every market posts. Over 1 is busier than usual, and under 1 is quieter.", article: "booms-and-busts", heading: "freight-demand-country-wide" },
    // population.dial: on in a world of the game's companies; off in a world of people's companies (live.ts).
    cfg.population.dial.enabled
      ? { id: "population-dial", word: "Population dial", def: "A public rule that keeps the number of carriers the game runs in proportion to the freight. It kicks in when the national loads per truck go outside their normal range. It never touches players' companies, freight, rates or cash.", article: "booms-and-busts", heading: "the-population-dial" }
      : { id: "population-dial", word: "Population dial", def: "A public rule that's switched off in this world. When it's on, it keeps the number of carriers the game runs in proportion to the freight if the national loads per truck go outside their normal range. It never touches players' companies, freight, rates or cash.", article: "booms-and-busts", heading: "the-population-dial" },
    { id: "rack-spread", word: "Rack spread", def: `The dial that nudges the price of diesel up or down from its base. It moves ${pct(cfg.stabilizers.rackStepPerMonth)} a month at most, and it stays within ${pct(cfg.stabilizers.rackSpreadBand)} either way.`, article: "fuel", heading: "the-price" },
    { id: "contract-reference", word: "Contract reference", def: `The going contract rate in a market for a lane and a trailer. It follows the spot market slowly and takes weeks to catch up. It sets the price of brokers' contracts with shippers and of contract offers to carriers.`, article: "brokers", heading: "why-broker-rates-lag" },
    { id: "acceptance", word: "Acceptance", def: `How many of a contract's tenders a carrier accepts, as a percentage. The shipper keeps score, and your recent answers count the most. Below ${pct(cfg.contracts.cutBelow)}, the contract loses a load a week. If you're at ${pct(cfg.contracts.renewAbove)} or more when it ends, the shipper offers you a new one.`, article: "contracts-and-tenders", heading: "acceptance" },
    { id: "performance-stake", word: "Performance stake", def: `FD you lock up when you sign a direct contract or a dedicated lane. It's worth ${cfg.contracts.direct.stakeWeeks} weeks of the contract's freight, and you get it back at the end. If you turn down a tender, the cost comes out of the stake. When the stake runs out, the contract ends.`, article: "contracts-and-tenders", heading: "the-stake" },
    { id: "vetting", word: "Vetting", def: `How picky the company posting a load is about who can take it. It can be open to anyone, standard (your authority has to be ${days(cfg.fraud.vetting.standard.minAuthorityDays)} old${orLoads(cfg, "unless")}) or strict (you need a proven record).`, article: "vetting", heading: "the-three-levels" },
    { id: "standing", word: "Standing", def: `A market's scorecard on you, from tier 1 to ${s.loadFloors.length}. It counts only its shippers' own loads, not a broker's, that you've delivered over the last ${days(s.windowDays)}, on time and without any marks.`, article: "standing" },
    { id: "dock-priority", word: "Dock priority", def: `A standing perk that starts at tier ${k.dockTier}. At that market's docks, it takes up to ${k.dockMinutes} minutes less to load and unload your trucks.`, article: "standing", heading: "what-the-tiers-open" },
    { id: "first-call", word: "First call", def: `A standing perk that starts at tier ${k.firstCallTier}. A market's shippers hold one of their new loads just for you until the next clearing, before it goes on the board. There's no fee for passing, but at your tier, carriers who take more of their first calls are called first.`, article: "standing", heading: "first-call" },
    { id: "dedicated-lane", word: "Dedicated lane", def: `A standing perk at tier ${k.dedicatedTier}. You get your busiest lane out of a market as a contract, with ${k.dedicated.loadsPerWeek} loads a week for ${days(k.dedicated.termDays)}. You put up a performance stake for it.`, article: "standing", heading: "what-the-tiers-open" },
    { id: "market-lens", word: "Markets view", def: "The map's view of the market. Each city glows to show how well a day's work out of it pays (Hot, Fair or Slow), and your truck's three best picks are numbered. It's on while Rates is open, or you can pin it from the map.", article: "reading-the-market", heading: "the-lens" },
  ];
}
