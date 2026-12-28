import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { fd, mi, num, pct } from "./kit.js";

/**
 * Pack W6A's terms: the words its articles (growing the company, C5 to C12, and among other companies, K1 and K2)
 * introduce, in glossary.ts's shape. Figures come from the config, as an article's do.
 */
export function glossaryW6a(cfg: EconomyConfig): Term[] {
  const tr = cfg.assets.tractor;
  const dealer = cfg.businesses.kinds.dealership;
  const cat = cfg.token.catalogue;
  const sd = cfg.scaleDiscounts;
  const L = cfg.unlockLadder;
  const ladderOn = L.enabled || L.beta.enabled;
  return [
    // A truck's life.
    { id: "depreciation", word: "Depreciation", def: "The value a truck loses as it gets older, piles on miles and wears out. In LANES, a truck's value is worked out every day from its list price, how much of its life it has used, its age and its condition.", article: "a-trucks-life", heading: "what-a-tractor-is-worth" },
    { id: "market-value", word: "Market value", def: `What the game says a truck is worth today. It starts with the list price new and takes off for how much of its life is used and how old it is, but never goes below ${pct(tr.scrapShare)} of list. Then it takes off more for wear. Trade-ins, lease caps and crash payouts are all based on it.`, article: "a-trucks-life", heading: "what-a-tractor-is-worth" },
    { id: "scrap-value", word: "Scrap value", def: `What the scrapyard pays for a tractor: ${pct(tr.scrapShare)} of that model's list price new, no matter what shape it's in.`, article: "a-trucks-life", heading: "scrapping-by-hand" },
    { id: "trade-in", word: "Trade-in", def: `Selling a truck straight to another company's dealership for ${pct(dealer.tradeInShare)} of its market value. You get paid right away.`, article: "a-trucks-life", heading: "trade-ins" },
    { id: "written-off", word: "Written off", def: "A rig that's destroyed in a crash. The tractor and its own trailer are gone from the game, and your physical damage coverage pays what they were worth minus the deductible.", article: "a-trucks-life", heading: "written-off-in-a-crash" },
    // Leasing between players.
    { id: "player-lease", word: "Player lease", def: `When one carrier rents a tractor it owns to another carrier by the week, for a minimum term. The owner keeps the title. The carrier renting it runs the truck and pays its costs. Rent starts at ${fd(cfg.assets.playerLeases.weeklyFdRange[0])} a week.`, article: "player-leases" },
    // Fleet size.
    { id: "truck-limit", word: "Truck limit", def: `How many trucks a company can run. It's the lowest of these: what its yard holds, what its stake allows, what its operations managers cover${cfg.token.fees.enabled ? `, ${num(cfg.token.fees.includedTrucks)} until it files its authority,` : ""} and the company limit of ${num(cfg.company.maxTrucks)}.`, article: "fleet-scale", heading: "the-limits-on-your-fleet" },
    { id: "starter-reserve", word: "Starter reserve", def: `The ${pct(cfg.starterReserveShare)} of the dealer's Workhorse tractors and van trailers that's set aside for companies buying their first truck.`, article: "fleet-scale", heading: "the-first-truck-reserve" },
    { id: "scale-discount", word: "Scale discount", def: sd.enabled ? `A discount bigger fleets get on fuel, on new trucks from the game's dealer and, with a clean record, on insurance. There's no discount up to ${num(sd.from)} trucks. After that it climbs toward ${pct(sd.at50)} at fifty trucks.` : "A discount for bigger fleets. It's turned off in this ruleset.", article: "fleet-scale", heading: "what-size-saves" },
    // Yards and upgrades.
    { id: "yard", word: "Yard", def: `Your company's lot at its home city, where trucks park and spare trailers wait. Without one you can run ${num(cat.trucksWithoutYard)} trucks. A small yard holds ${num(cat.items.yardSmall.trucks)}, and a large one holds ${num(cat.items.yardLarge.trucks)}.`, article: "yards-and-upgrades", heading: "the-yard" },
    { id: "yard-bond", word: "Yard bond", def: "FD that's set aside while you own a yard. You can't spend it, and you get it back when you sell the yard.", article: "yards-and-upgrades", heading: "what-you-pay" },
    { id: "price-index", word: "Price index", def: `The number that makes every price on the Business screen move with freight. It compares the average rate loads cleared at over four weeks with ${fd(cat.indexBaseRate, 2)} a mile.`, article: "yards-and-upgrades", heading: "the-price-index" },
    { id: "apu", word: "APU", def: "Short for auxiliary power unit. It's a small engine that heats and cools the cab so the main engine doesn't have to idle. In LANES, it cuts the diesel a truck burns while idling or resting by half.", article: "yards-and-upgrades", heading: "truck-upgrades" },
    // Businesses.
    { id: "business-bond", word: "Business bond", def: "FD that's set aside while you own a business. You get it back when you sell, and the buyer puts up its own.", article: "businesses", heading: "what-buying-one-costs" },
    { id: "truck-stop", word: "Truck stop", def: "A business on an interstate site. It sells fuel to passing trucks, has a shop that comes out to breakdowns, and rents parking by the night.", article: "businesses", heading: "truck-stops" },
    { id: "site", word: "Site", def: `A place on an interstate where trucks rest and somebody can build a truck stop. There's one about every ${mi(cfg.businesses.sites.everyMi)}. Without a truck stop, it's a free public rest area.`, article: "businesses", heading: "sites" },
    { id: "dealership", word: "Dealership", def: "A business a company owns that sells new trucks from its own stock at its own markup, and takes used ones as trade-ins.", article: "businesses", ...(cfg.assets.enabled ? { heading: "dealerships" } : {}) },
    // Facilities.
    { id: "facility", word: "Facility", def: "A warehouse, a cold storage warehouse or a factory that a company owns in a city. It ships its own freight every round, and the market buys the goods when they're delivered.", article: "facilities" },
    { id: "goods-value", word: "Goods value", def: "What the market pays a facility's owner for the goods when its load is delivered. It's the lane's reference rate times the miles, plus a little more for the goods.", article: "facilities", heading: "how-a-facility-s-freight-pays" },
    // Your brokerage.
    { id: "broker-bond", word: "Broker bond", def: `The ${fd(cfg.token.staking.roles.broker)} a brokerage holds as its stake. It pays carriers if the brokerage can't, and it limits how much the brokerage can owe them at one time.`, article: "your-brokerage", heading: "the-bond-and-its-limit" },
    // The ladder.
    { id: "unlock-ladder", word: "Unlock ladder", def: ladderOn ? `The order the bigger parts of the game unlock in. Businesses open on day ${num(L.layers.businesses.afterDays)} of the world, brokerages open on day ${num(L.layers.brokerage.afterDays)}, and screens unlock as your company grows into them.` : "The order the game's screens unlock in as your company grows into them.", article: "the-unlock-ladder" },
    // Among other companies.
    { id: "rival", word: "Rival", def: "One of three carriers you race each week on Intel, by loads, Miles and loads on time. The game picks carriers near your size and your city, and you can swap any of them.", article: "rivals-and-ranks", heading: "your-rivals-the-week-s-race" },
    { id: "intel", word: "Intel", def: "The screen that shows every company's size, its standing and how it did last month. It never shows cash, net worth or loans.", article: "intel" },
  ];
}
