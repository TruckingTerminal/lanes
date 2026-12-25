/**
 * The words for freight spread over towns, suburbs and the sections of big cities (config freight.districts, on): lines said
 * only of a section of a city (placewords.ts sectionOf), and what the Guide and the wiki say of places with the switch on.
 */
export const DISTRICT = {
  /** Under a section's people, on its page over the map. */
  partOf: (city: string) => `Part of ${city}`,
  /** Under a load's lane where the row has room for the cities alone: which part of each. */
  ends: (from: string | null, to: string | null) => (from && to ? `Pickup in ${from} · delivery in ${to}` : from ? `Pickup in ${from}` : to ? `Delivery in ${to}` : null),
  /** A section with the market it trades on, where that isn't its own city's. */
  inMarket: (place: string, market: string) => `${place}, ${market} market`,
  /** The Guide's first line on places, its count and what it counts. */
  guidePlaces: (n: string) => `${n} towns, suburbs and city districts`,
  guideFreight: "Freight starts where the plants, warehouses and wholesalers are and ends where people and businesses take it, across a market's towns, suburbs and city districts. So a truck that delivers in one town usually drives a few miles to its next pickup. A load in part of a big city names the city first: Chicago (New City), IL.",
  wikiPlaces: "towns, suburbs and the districts of big cities",
  wikiFreight: (n: string) => `There are ${n} of them. Freight starts where the plants, warehouses and wholesalers are and ends where people and businesses take it, across a market's towns, suburbs and city districts. So a truck that has just delivered usually drives a few miles to its next pickup: across town, not across the street. A place inside a big city reads with its city first, as Chicago (New City), IL.`,
  glossaryPlace: "A town, a suburb or a district of a big city, where freight starts or ends. Each place belongs to one market, the hub whose board its loads trade on.",
};
