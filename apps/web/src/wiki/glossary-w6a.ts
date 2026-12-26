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
    { id: "depreciation", word: "Depreciation", def: "The value a truck loses as it ages, piles on miles and wears. In LANES a truck's value is worked out every day from its list price, its life used, its age and its condition.", article: "a-trucks-life", heading: "what-a-tractor-is-worth" },
    { id: "market-value", word: "Market value", def: `What the game says a truck is worth today: its share of the new list price left after life used and age (never under ${pct(tr.scrapShare)} of list), cut further by wear. Trade-ins, lease caps and crash payouts are worked from it.`, article: "a-trucks-life", heading: "what-a-tractor-is-worth" },
    { id: "scrap-value", word: "Scrap value", def: `What the scrapyard pays for a tractor: ${pct(tr.scrapShare)} of what that model lists at new, whatever its state.`, article: "a-trucks-life", heading: "scrapping-by-hand" },
    { id: "trade-in", word: "Trade-in", def: `Selling a truck straight to another company's dealership for ${pct(dealer.tradeInShare)} of its market value, paid at once.`, article: "a-trucks-life", heading: "trade-ins" },
    { id: "written-off", word: "Written off", def: "A rig destroyed in a crash. The tractor and its own trailer leave the game; physical damage cover pays their value less the deductible.", article: "a-trucks-life", heading: "written-off-in-a-crash" },
    // Leasing between players.
    { id: "player-lease", word: "Player lease", def: `One carrier renting a tractor it owns to another by the week, for a minimum term. The owner keeps the title; the lessee runs the truck and pays its costs. Rent from ${fd(cfg.assets.playerLeases.weeklyFdRange[0])} a week.`, article: "player-leases" },
    // Fleet size.
    { id: "truck-limit", word: "Truck limit", def: `How many trucks a company may run: the smallest of what its yard holds, what its stake allows, what its operations managers cover${cfg.token.fees.enabled ? `, ${num(cfg.token.fees.includedTrucks)} until it files its authority,` : ""} and the company limit of ${num(cfg.company.maxTrucks)}.`, article: "fleet-scale", heading: "the-limits-on-your-fleet" },
    { id: "starter-reserve", word: "Starter reserve", def: `The share of the dealer's Workhorse tractors and van trailers, ${pct(cfg.starterReserveShare)}, held back for companies buying the first truck they'll own.`, article: "fleet-scale", heading: "the-first-truck-reserve" },
    { id: "scale-discount", word: "Scale discount", def: sd.enabled ? `A fleet's discount on fuel, on insurance with a clean record and on new trucks from the game's dealer: none up to ${num(sd.from)} trucks, then rising toward ${pct(sd.at50)} at fifty.` : "A discount for fleet size, off in this ruleset.", article: "fleet-scale", heading: "what-size-saves" },
    // Yards and upgrades.
    { id: "yard", word: "Yard", def: `Your company's lot at its home city, where trucks park and spare trailers wait. Without one you may run ${num(cat.trucksWithoutYard)} trucks; a small yard holds ${num(cat.items.yardSmall.trucks)}, a large one ${num(cat.items.yardLarge.trucks)}.`, article: "yards-and-upgrades", heading: "the-yard" },
    { id: "yard-bond", word: "Yard bond", def: "FD held aside while you own a yard. You can't spend it, and it comes back when the yard is sold.", article: "yards-and-upgrades", heading: "what-you-pay" },
    { id: "price-index", word: "Price index", def: `The figure that moves every price on the Business screen with freight: the average rate loads cleared at over four weeks, against ${fd(cat.indexBaseRate, 2)} a mile.`, article: "yards-and-upgrades", heading: "the-price-index" },
    { id: "apu", word: "APU", def: "Auxiliary power unit: a small engine that heats and cools the cab without idling the truck's own. In LANES it halves the diesel a truck burns idling or resting.", article: "yards-and-upgrades", heading: "truck-upgrades" },
    // Businesses.
    { id: "business-bond", word: "Business bond", def: "FD held aside while you own a business. It comes back when you sell; a buyer posts its own.", article: "businesses", heading: "what-buying-one-costs" },
    { id: "truck-stop", word: "Truck stop", def: "A business on an interstate site: fuel for passing trucks, a shop that comes out to breakdowns, and parking at a nightly price.", article: "businesses", heading: "truck-stops" },
    { id: "site", word: "Site", def: `A place on an interstate, about one every ${mi(cfg.businesses.sites.everyMi)}, where trucks rest and a truck stop can be built. Without a stop it's a free public rest area.`, article: "businesses", heading: "sites" },
    { id: "dealership", word: "Dealership", def: "A company's business that sells new trucks from its own stock at its own markup, and buys used ones in trade.", article: "businesses", ...(cfg.assets.enabled ? { heading: "dealerships" } : {}) },
    // Facilities.
    { id: "facility", word: "Facility", def: "A warehouse, a cold store or a factory a company owns in a city. It ships its own freight every round; the market buys the goods on delivery.", article: "facilities" },
    { id: "goods-value", word: "Goods value", def: "What the market pays a facility's owner for the goods when its load is delivered: the lane's reference rate times the miles, a little more for the goods.", article: "facilities", heading: "how-a-facility-s-freight-pays" },
    // Your brokerage.
    { id: "broker-bond", word: "Broker bond", def: `The ${fd(cfg.token.staking.roles.broker)} a brokerage holds as its stake. It pays carriers if the brokerage can't, and caps what the brokerage may owe them at once.`, article: "your-brokerage", heading: "the-bond-and-its-limit" },
    // The ladder.
    { id: "unlock-ladder", word: "Unlock ladder", def: ladderOn ? `The order the game's bigger systems open in: businesses on day ${num(L.layers.businesses.afterDays)} of the world, brokerages on day ${num(L.layers.brokerage.afterDays)}, and screens as your company reaches them.` : "The order the game's screens open in as your company reaches them.", article: "the-unlock-ladder" },
    // Among other companies.
    { id: "rival", word: "Rival", def: "One of three carriers you race each week on Intel, by loads, Miles and loads on time. Chosen for you, near your size and your city; yours to swap.", article: "rivals-and-ranks", heading: "your-rivals-the-week-s-race" },
    { id: "intel", word: "Intel", def: "The screen that shows every company's size, standing and last month's record. Never cash, worth or loans.", article: "intel" },
  ];
}
