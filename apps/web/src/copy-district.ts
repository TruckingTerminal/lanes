/**
 * The words for freight spread over towns, suburbs and the sections and districts of big cities (config freight.districts,
 * on): lines said only of a part of a city (placewords.ts sectionOf), and what the Guide and the wiki say of places with the
 * switch on, `at` and `side` a district of the world's own network (network.ts placeFacts).
 */
export const DISTRICT = {
  /** After a section's people, on its page over the map; a district by direction as a side of its city. */
  partOf: (city: string) => `Part of ${city}`,
  sideOf: (side: string, city: string) => `The ${side} side of ${city}`,
  theSide: (side: string, city: string) => `the ${side} side of ${city}`,
  /** A district by direction where its city is named beside it: on a line of its own ("Northwest"), and in a sentence ("northwest"). */
  side: (name: string) => `${name} side`,
  onSide: (side: string) => `on the ${side} side`,
  inSection: (section: string) => `in ${section}`,
  /** Under a load's lane where the row has room for the cities alone: which part of each (placewords.ts partIn). */
  ends: (from: string | null, to: string | null) => (from && to ? `Pickup ${from} · delivery ${to}` : from ? `Pickup ${from}` : to ? `Delivery ${to}` : null),
  /** A section with the market it trades on, where that isn't its own city's. */
  inMarket: (place: string, market: string) => `${place}, ${market} market`,
  /** The Guide's first line on places, its count and what it counts. */
  guidePlaces: (n: string) => `${n} towns, suburbs and city districts`,
  guideFreight: (at: string, side: string) => `Freight starts at plants, warehouses and wholesalers, and it ends where people and businesses need it, in towns, suburbs and city districts all over a market. So a truck that delivers in one town usually drives a few miles to its next pickup. When a load starts or ends inside a big city, the city's name comes first: Chicago (New City), IL, or ${at} for ${side}.`,
  wikiPlaces: "towns, suburbs and the districts of big cities",
  wikiFreight: (n: string, at: string, side: string) => `There are ${n} of them. Freight starts at plants, warehouses and wholesalers, and it ends where people and businesses need it, in towns, suburbs and city districts all over a market. So a truck that has just delivered usually drives a few miles to its next pickup: across town, not across the street. When a place is inside a big city, the city's name comes first, like Chicago (New City), IL, or ${at} for ${side}.`,
  /** The wiki's who moves freight and what a load is: who ships and receives, and where a load starts and ends. */
  castShipper: "The towns, suburbs and city districts under each market (computer-run), and later any company that buys a facility.",
  castReceiver: "The town or city district where the load is going. Its dock is open set hours, and it signs for the delivery.",
  castPlaces: "towns, suburbs and city districts",
  castWhere: (at: string, side: string) => `A load starts and ends at one of them: a section or a side of a big city, a suburb of it, or a town around it. When one says ${at}, that's ${side}, not a town you've never heard of.`,
  castSimplified: "towns and city districts",
  loadShipper: "The towns, suburbs and city districts under each market, and any company that buys a facility.",
  loadWhere: (at: string, side: string) => `In LANES a load starts and ends where the freight is: in a section or on a side of a big city, in one of its suburbs, or in a town around it. The city always comes first, so ${at} is ${side}. No local knowledge needed; I checked.`,
  glossaryPlace: "A town, a suburb or a district of a big city, where freight starts or ends. Each place belongs to one market: the hub whose board lists its loads.",
};
