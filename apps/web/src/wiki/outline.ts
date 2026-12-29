import type { SectionId } from "./sections.js";

/**
 * The wiki's tree as planned: every article by its code, id and section, and the Guide page it grows from. Writers
 * write these ids. Until the wiki is complete, a link, a glossary entry or a coverage entry naming an id here that isn't
 * written yet is listed by the guard tests, not failed; set WIKI_COMPLETE and they fail.
 */
export interface Planned {
  code: string;
  id: string;
  section: SectionId;
  /** The Guide page (guide/*.ts id) it grows from. */
  guide?: string;
}

/** Set when every planned article is written: then a link to an unwritten one fails the guard tests. */
export const WIKI_COMPLETE = false;

export const OUTLINE: Planned[] = [
  { code: "Z1", id: "who-moves-freight", section: "from-zero" },
  { code: "Z2", id: "life-of-a-load", section: "from-zero" },
  { code: "Z3", id: "how-freight-is-priced", section: "from-zero", guide: "rates" },
  { code: "Z4", id: "how-carriers-get-paid", section: "from-zero", guide: "paid" },
  { code: "Z5", id: "what-a-truck-costs", section: "from-zero" },
  { code: "Z6", id: "lanes-and-empty-miles", section: "from-zero", guide: "reload" },
  { code: "Z7", id: "hours-of-service", section: "from-zero", guide: "hours" },
  { code: "Z8", id: "trucks-and-trailers", section: "from-zero", guide: "buying" },
  { code: "Z9", id: "docks", section: "from-zero" },
  { code: "Z10", id: "authority-insurance-tax", section: "from-zero" },
  { code: "Z11", id: "safety-enforcement", section: "from-zero", guide: "record" },
  { code: "Z12", id: "seasons-and-cycles", section: "from-zero", guide: "seasons" },
  { code: "Z13", id: "drivers-and-dispatchers", section: "from-zero", guide: "drivers" },
  { code: "Z14", id: "how-carriers-grow-and-fail", section: "from-zero", guide: "broke" },
  { code: "Z15", id: "roads-and-weather", section: "from-zero", guide: "roads" },
  { code: "Z16", id: "theft-and-fraud", section: "from-zero" },
  // Round story1 (2026-12-29): the story behind the world, before anything a new player does in it.
  { code: "G0", id: "the-story-so-far", section: "start" },
  { code: "G1", id: "first-week", section: "start", guide: "start" },
  { code: "G2", id: "worlds", section: "start", guide: "worlds" },
  { code: "G3", id: "the-screen", section: "start", guide: "screen" },
  { code: "G4", id: "home-hub", section: "start", guide: "home" },
  { code: "G5", id: "first-load", section: "start" },
  // Today's rules since the world of people's companies (ruleset 0.31.0): who a world holds (population.humansOnly) and how
  // its map opens (freight.openMap), filed where a reader looks for how a world works, not under "Later, not now".
  { code: "G6", id: "a-world-of-players", section: "start" },
  { code: "G7", id: "the-map-opens-city-by-city", section: "start" },
  { code: "M1", id: "load-board", section: "market", guide: "board" },
  { code: "M2", id: "book-now", section: "market", guide: "booknow" },
  { code: "M3", id: "bidding", section: "market", guide: "board" },
  { code: "M4", id: "break-even", section: "market" },
  { code: "M5", id: "places-and-commodities", section: "market", guide: "commodities" },
  { code: "M6", id: "delivery-windows", section: "market", guide: "hours" },
  { code: "M7", id: "docks-and-detention", section: "market", guide: "hours" },
  { code: "M8", id: "how-rates-are-set", section: "market", guide: "rates" },
  { code: "M9", id: "reload-odds", section: "market", guide: "reload" },
  { code: "M10", id: "seasons", section: "market", guide: "seasons" },
  { code: "M11", id: "booms-and-busts", section: "market", guide: "cycle" },
  { code: "M12", id: "fuel", section: "market", guide: "fuel" },
  { code: "M13", id: "brokers", section: "market", guide: "brokers" },
  { code: "M14", id: "contracts-and-tenders", section: "market", guide: "leverage" },
  { code: "M15", id: "standing", section: "market", guide: "standing" },
  { code: "M16", id: "vetting", section: "market", guide: "vetting" },
  { code: "M17", id: "reading-the-market", section: "market" },
  { code: "M18", id: "headhauls-and-backhauls", section: "market" },
  { code: "O1", id: "a-trip", section: "trucks" },
  { code: "O2", id: "hours-and-nights", section: "trucks", guide: "hours" },
  { code: "O3", id: "roads-tolls-weather", section: "trucks", guide: "roads" },
  { code: "O4", id: "hot-loads-and-teams", section: "trucks", guide: "hours" },
  { code: "O5", id: "wear-and-repair", section: "trucks", guide: "wear" },
  { code: "O6", id: "trailers-and-the-yard", section: "trucks" },
  { code: "O7", id: "reefer-and-flatbed", section: "trucks" },
  { code: "O8", id: "when-a-truck-sits", section: "trucks" },
  { code: "O9", id: "cargo-theft-today", section: "trucks" },
  { code: "D1", id: "you-vs-your-dispatcher", section: "dispatcher", guide: "dispatch" },
  { code: "D2", id: "standing-orders", section: "dispatcher", guide: "orders" },
  { code: "D3", id: "the-owners-limits", section: "dispatcher" },
  { code: "D4", id: "the-dispatcher-at-work", section: "dispatcher" },
  { code: "D5", id: "home-time-rules", section: "dispatcher" },
  { code: "P1", id: "drivers", section: "staff", guide: "drivers" },
  { code: "P2", id: "fatigue-and-home", section: "staff", guide: "hometime" },
  { code: "P3", id: "dispatchers", section: "staff", guide: "dispatchers" },
  { code: "P4", id: "managers", section: "staff" },
  { code: "P5", id: "hiring-and-keeping", section: "staff", guide: "people" },
  { code: "P6", id: "auto-staff", section: "staff", guide: "autostaff" },
  { code: "F1", id: "where-fd-goes", section: "money", guide: "fd" },
  { code: "F2", id: "getting-paid", section: "money", guide: "paid" },
  { code: "F3", id: "the-weekly-bill", section: "money", guide: "overhead" },
  { code: "F4", id: "taxes-and-fees", section: "money" },
  // The company fees, today's rules since ruleset 0.32.0 (token.fees), and further down the allowance on FD sold
  // (token.exchange.allowance): bills and money, so in Money and not under "Later, not now". They keep their planned X
  // codes; X4 and X5 were G7's and G6's and X6 is lanes-pro's, so the allowance is X7.
  { code: "X1", id: "the-weekly-fee-and-authority-fee", section: "money" },
  { code: "X3", id: "prepaying", section: "money" },
  { code: "X2", id: "when-a-fee-goes-unpaid", section: "money" },
  { code: "F5", id: "insurance", section: "money", guide: "insurance" },
  { code: "F6", id: "holding-cost-and-reserve", section: "money", guide: "holding" },
  { code: "F7", id: "credit-and-loans", section: "money", guide: "finance" },
  { code: "F8", id: "going-broke", section: "money", guide: "broke" },
  { code: "F9", id: "reading-money", section: "money" },
  { code: "F10", id: "stakes-and-bonds", section: "money" },
  { code: "F11", id: "miles", section: "money", guide: "miles" },
  { code: "F12", id: "the-token", section: "money", guide: "token" },
  // Round tok1 (2026-12-29): trading FD after the launch, before the allowance on what's sold, and what is burned.
  { code: "X8", id: "buying-and-selling-fd", section: "money" },
  { code: "X7", id: "selling-fd-and-the-allowance", section: "money" },
  { code: "X9", id: "burned-fd-and-buybacks", section: "money" },
  { code: "F13", id: "the-open-economy", section: "money" },
  { code: "C1", id: "leasing", section: "growth", guide: "leasing" },
  { code: "C2", id: "your-first-truck", section: "growth" },
  { code: "C3", id: "buying-new", section: "growth", guide: "buying" },
  { code: "C4", id: "the-used-market", section: "growth", guide: "used" },
  { code: "C5", id: "a-trucks-life", section: "growth" },
  { code: "C6", id: "player-leases", section: "growth" },
  { code: "C7", id: "fleet-scale", section: "growth" },
  { code: "C8", id: "yards-and-upgrades", section: "growth" },
  { code: "C9", id: "businesses", section: "growth" },
  { code: "C10", id: "facilities", section: "growth", guide: "facilities" },
  { code: "C11", id: "your-brokerage", section: "growth" },
  { code: "C12", id: "the-unlock-ladder", section: "growth", guide: "roadmap" },
  { code: "L1", id: "safety-record", section: "safety", guide: "record" },
  { code: "L2", id: "inspections", section: "safety", guide: "inspections" },
  { code: "L3", id: "reviews-and-ratings", section: "safety", guide: "reviews" },
  { code: "L4", id: "crashes", section: "safety", guide: "crashes" },
  { code: "L5", id: "shutdowns", section: "safety", guide: "shutdowns" },
  { code: "L6", id: "how-you-run", section: "safety" },
  { code: "L7", id: "reputation", section: "safety", guide: "reputation" },
  { code: "K1", id: "rivals-and-ranks", section: "companies" },
  { code: "K2", id: "intel", section: "companies" },
  { code: "K3", id: "your-company-page", section: "companies" },
  { code: "K4", id: "radio-and-news", section: "companies" },
  { code: "S1", id: "out-dispatch-your-dispatcher", section: "strategy" },
  { code: "S2", id: "read-a-market", section: "strategy" },
  { code: "S3", id: "price-a-bid", section: "strategy" },
  { code: "S4", id: "play-the-seasons", section: "strategy" },
  { code: "S5", id: "contracts-or-spot", section: "strategy" },
  { code: "S6", id: "grow-without-going-broke", section: "strategy" },
  { code: "S7", id: "the-first-ninety-days", section: "strategy" },
  { code: "S8", id: "running-a-big-fleet", section: "strategy" },
  { code: "R1", id: "numbers", section: "reference", guide: "numbers" },
  { code: "R2", id: "glossary", section: "reference", guide: "glossary" },
  { code: "R3", id: "questions", section: "reference", guide: "faq" },
  { code: "R4", id: "screens-truck", section: "reference" },
  { code: "R5", id: "screens-loads", section: "reference" },
  { code: "R6", id: "screens-money", section: "reference" },
  { code: "R7", id: "screens-more", section: "reference" },
  { code: "R8", id: "screens-shell", section: "reference" },
  { code: "R9", id: "game-time", section: "reference" },
  { code: "R10", id: "one-fair-world", section: "reference" },
  { code: "R11", id: "who-else-is-out-there", section: "reference" },
  { code: "R12", id: "roadmap", section: "reference", guide: "roadmap" },
  { code: "R13", id: "feedback", section: "reference", guide: "feedback" },
  { code: "B1", id: "the-back-lot", section: "back-lot" },
  { code: "B2", id: "hiring-a-crew", section: "back-lot" },
  { code: "B3", id: "the-night-of-a-strike", section: "back-lot" },
  { code: "B4", id: "the-fence-and-the-chop-shop", section: "back-lot" },
  { code: "B5", id: "heat-and-the-law", section: "back-lot" },
  { code: "B6", id: "when-youre-hit", section: "back-lot" },
  { code: "B7", id: "defending-your-fleet", section: "back-lot" },
  { code: "B8", id: "channel-19-and-bounties", section: "back-lot" },
  { code: "B9", id: "the-logbooks-other-road", section: "back-lot" },
  { code: "B10", id: "double-brokering-and-stolen-loads", section: "back-lot" },
  { code: "X6", id: "lanes-pro", section: "later" },
];

/** A planned article, by id. */
export const planned = (id: string): Planned | undefined => OUTLINE.find((o) => o.id === id);

/**
 * Where each Guide page lives in the wiki: the planned article of the same id if there is one, else the first planned
 * article outside Trucking from zero that grows from it. Until that article is written, the Guide page itself stands in
 * for it there (articles/standins.ts).
 */
export function guideHome(guideId: string): Planned | undefined {
  const grows = OUTLINE.filter((o) => o.guide === guideId);
  return grows.find((o) => o.id === guideId) ?? grows.find((o) => o.section !== "from-zero") ?? grows[0];
}

/** An id as words, for a link to an article not written yet: "load-board" "Load board". */
export const idWords = (id: string): string => (id.charAt(0).toUpperCase() + id.slice(1)).replace(/-/g, " ");
