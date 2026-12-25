import type { CommodityId } from "./commodities.js";

/**
 * Who ships and who receives, by kind of business (freight.districts; districts.ts). Each row is one kind of business: the
 * NAICS codes it covers (2017 codes, as the Census Bureau's ZIP Codes Business Patterns 2022 uses them; the longest prefix
 * wins, so 3118 goes to its own row and the rest of 311 to theirs), and its part in each commodity's freight.
 *
 * A number is the share of the whole country's loads of that commodity that this kind of business ships or receives, a
 * designer's reading of how the goods move, deliberately coarse. In each column the shares add up to 1, with
 * PEOPLE_RECEIVE for what goes where people live and not to a counted business. A business's share is split over the
 * places by its jobs there (establishments weighted by size class: districts.ts), so a place's weight for a commodity is
 * the sum over the rows of share × its jobs ÷ the country's jobs in that row; flows.ts scales the weights to the market's
 * own total for the commodity.
 *
 * Ships: only what follows businesses today. Fields, ranches, mines and forests (flows.ts LAND_BASED) ship from the towns
 * they ship from in economy.ts, so produce, hay, potatoes, trees, feed, oilfield and lumber have no column here; dairy and
 * meat have one for the part that scales with people (the plants and cold stores near the cities).
 *
 * economy.ts has no buyers for import containers, nor for oilfield equipment outside the oil states, so off those loads end
 * at the market city's own point; their column here is what gives them receivers (flows.ts buildDistrictEconomy).
 *
 * The order is the order of the packed figures in districts.ts: a row added, dropped or moved, or a code changed, needs
 * the data built again (tools/build-districts.mjs); a share changed doesn't.
 */
export interface FreightBusiness {
  id: string;
  naics: readonly string[];
  ships?: Partial<Record<CommodityId, number>>;
  receives?: Partial<Record<CommodityId, number>>;
  /** Freight comes with it wherever it stands: a town under 10,000 people with enough of these is a place of its own. */
  freight?: true;
}

export const FREIGHT_BUSINESSES: readonly FreightBusiness[] = [
  // --- Stores and kitchens: they receive ---
  // Contractors' yards (building, heavy and trade construction): the material goes to them or to their sites near by.
  { id: "contractors", naics: ["23"], receives: { building: 0.4, lumber: 0.15, machinery: 0.15, steel: 0.05 } },
  // Restaurants and caterers: small drops, most of it through a distributor (groceryWholesale), some full loads.
  { id: "restaurants", naics: ["722"], receives: { grocery: 0.05, frozen: 0.05, meat: 0.1, dairy: 0.05, produce: 0.05, potatoes: 0.1, beverages: 0.1 } },
  // Supermarkets, grocers, butchers, liquor stores.
  { id: "foodStores", naics: ["445"], receives: { grocery: 0.25, frozen: 0.25, dairy: 0.35, meat: 0.25, produce: 0.25, potatoes: 0.2, beverages: 0.3, trees: 0.2 } },
  // Department stores, warehouse clubs, supercenters, dollar stores.
  { id: "generalStores", naics: ["452"], receives: { retail: 0.25, grocery: 0.15, frozen: 0.1, dairy: 0.05, meat: 0.05, produce: 0.05, beverages: 0.1, electronics: 0.1, textiles: 0.15, trees: 0.2, paper: 0.05 } },
  // Bookshops, sporting goods, office supplies, gifts, pets, florists.
  { id: "otherStores", naics: ["451", "453"], receives: { retail: 0.15, paper: 0.05, trees: 0.05 } },
  // Clothing, shoe and jewellery stores.
  { id: "clothingStores", naics: ["448"], receives: { textiles: 0.2, retail: 0.05 } },
  // Furniture and home furnishing stores.
  { id: "furnitureStores", naics: ["442"], receives: { furniture: 0.35 } },
  // Electronics and appliance stores.
  { id: "electronicsStores", naics: ["443"], receives: { electronics: 0.2 } },
  // Home centres, hardware and lumber stores, nurseries, farm supply stores.
  { id: "buildingStores", naics: ["444"], receives: { building: 0.2, lumber: 0.25, trees: 0.4, hay: 0.2 } },
  // Pharmacies.
  { id: "pharmacies", naics: ["446"], receives: { pharma: 0.15 } },
  // Hospitals.
  { id: "hospitals", naics: ["622"], receives: { pharma: 0.15 } },
  // Car dealers, parts and tyre stores.
  { id: "autoStores", naics: ["441"], receives: { autoParts: 0.15 } },

  // --- Warehouses, parcels and ports ---
  // General warehouses and distribution centres (49311) and other storage (49319): most dry freight passes through one.
  { id: "warehouses", naics: ["4931", "49311", "49319"], freight: true, ships: { retail: 0.45, grocery: 0.25, imports: 0.35, beverages: 0.15, paper: 0.15, autoParts: 0.15, electronics: 0.25, furniture: 0.25, textiles: 0.25, chemicals: 0.1, pharma: 0.05, building: 0.05 }, receives: { imports: 0.5, retail: 0.3, grocery: 0.15, beverages: 0.15, paper: 0.2, autoParts: 0.1, electronics: 0.15, furniture: 0.2, textiles: 0.2, chemicals: 0.1, pharma: 0.05, building: 0.05 } },
  // Cold stores. The Census counts few of them (a store run by a distributor or a plant is counted with its owner), so
  // their part is held down and the distributors' (groceryWholesale) is up.
  { id: "coldStores", naics: ["49312"], freight: true, ships: { frozen: 0.15, dairy: 0.05, meat: 0.1, pharma: 0.05 }, receives: { frozen: 0.1, dairy: 0.05, meat: 0.1, produce: 0.05, potatoes: 0.05 } },
  // Grain elevators and other farm product storage.
  { id: "farmStores", naics: ["49313"], freight: true, receives: { feed: 0.1, potatoes: 0.1, hay: 0.05 } },
  // Online and mail-order sellers: their buildings are warehouses that take in pallets and send out parcels.
  { id: "onlineSellers", naics: ["4541"], freight: true, ships: { parcels: 0.3, retail: 0.05 }, receives: { imports: 0.1, retail: 0.1, electronics: 0.1, textiles: 0.1 } },
  // Courier and express hubs, local delivery: the parcel networks' own buildings.
  { id: "couriers", naics: ["492"], freight: true, ships: { parcels: 0.7 }, receives: { parcels: 0.7 } },
  // Seaport terminals, cargo handling and ship services.
  { id: "ports", naics: ["4883"], freight: true, ships: { imports: 0.35 } },
  // Freight forwarders and customs brokers: they stand by the ports, the big airports and the border crossings.
  { id: "forwarders", naics: ["4885"], freight: true, ships: { imports: 0.3 } },

  // --- Wholesalers: they receive by the truckload and ship again ---
  // Car and truck parts wholesalers.
  { id: "autoWholesale", naics: ["4231"], freight: true, ships: { autoParts: 0.2 }, receives: { imports: 0.05, autoParts: 0.25 } },
  // Furniture wholesalers.
  { id: "furnitureWholesale", naics: ["4232"], freight: true, ships: { furniture: 0.25 }, receives: { imports: 0.05, furniture: 0.25 } },
  // Lumber yards and building material wholesalers.
  { id: "buildingWholesale", naics: ["4233"], freight: true, ships: { building: 0.25 }, receives: { building: 0.2, lumber: 0.35 } },
  // Computer, office, medical and electrical goods wholesalers.
  { id: "electronicsWholesale", naics: ["4234", "4236"], freight: true, ships: { electronics: 0.35 }, receives: { imports: 0.1, electronics: 0.25 } },
  // Steel service centres.
  { id: "steelWholesale", naics: ["4235"], freight: true, ships: { steel: 0.3 }, receives: { steel: 0.25 } },
  // Plumbing, heating and hardware wholesalers.
  { id: "hardwareWholesale", naics: ["4237"], freight: true, ships: { building: 0.1 }, receives: { building: 0.05 } },
  // Machinery and equipment dealers: farm, construction, industrial.
  { id: "machineryWholesale", naics: ["4238"], freight: true, ships: { machinery: 0.35 }, receives: { machinery: 0.4 } },
  // Toys, sporting goods, scrap and other durable goods wholesalers.
  { id: "goodsWholesale", naics: ["4239", "4249"], freight: true, ships: { retail: 0.25 }, receives: { imports: 0.1, retail: 0.05 } },
  // Paper and packaging wholesalers.
  { id: "paperWholesale", naics: ["4241"], freight: true, ships: { paper: 0.15 }, receives: { paper: 0.15 } },
  // Drug wholesalers.
  { id: "drugWholesale", naics: ["4242"], freight: true, ships: { pharma: 0.35 }, receives: { pharma: 0.45 } },
  // Clothing and fabric wholesalers.
  { id: "clothingWholesale", naics: ["4243"], freight: true, ships: { textiles: 0.3 }, receives: { imports: 0.05, textiles: 0.2 } },
  // Food distributors: general line, frozen, dairy, meat and fish, produce and the rest.
  { id: "groceryWholesale", naics: ["4244"], freight: true, ships: { grocery: 0.35, frozen: 0.45, dairy: 0.35, meat: 0.35 }, receives: { grocery: 0.25, frozen: 0.45, dairy: 0.3, meat: 0.35, produce: 0.45, potatoes: 0.4 } },
  // Grain buyers and other farm product wholesalers.
  { id: "farmWholesale", naics: ["4245"], freight: true, receives: { feed: 0.25, hay: 0.1 } },
  // Feed, seed and farm supply dealers.
  { id: "farmSupply", naics: ["42491"], freight: true, receives: { feed: 0.25, hay: 0.55 } },
  // Chemical, plastics and fuel wholesalers.
  { id: "chemicalWholesale", naics: ["4246", "4247"], freight: true, ships: { chemicals: 0.15 }, receives: { chemicals: 0.2 } },
  // Beer, wine and liquor distributors.
  { id: "beverageWholesale", naics: ["4248"], freight: true, ships: { beverages: 0.3 }, receives: { beverages: 0.25 } },

  // --- Plants: they ship what they make and receive what they make it from ---
  // Feed mills, flour and grain mills: grain in, feed and flour out.
  { id: "mills", naics: ["3111", "3112"], freight: true, ships: { grocery: 0.05 }, receives: { feed: 0.35 } },
  // Frozen food plants.
  { id: "frozenPlants", naics: ["31141"], freight: true, ships: { frozen: 0.4 }, receives: { produce: 0.05, potatoes: 0.1 } },
  // Bakeries, canneries, candy, snacks, coffee and other food plants.
  { id: "foodPlants", naics: ["311", "3113", "3114", "31142", "3118", "3119"], freight: true, ships: { grocery: 0.35 }, receives: { grocery: 0.05, dairy: 0.05, meat: 0.05, produce: 0.05, feed: 0.05 } },
  // Dairies, cheese and ice cream plants.
  { id: "dairyPlants", naics: ["3115"], freight: true, ships: { dairy: 0.6 }, receives: { dairy: 0.1 } },
  // Meat, poultry and fish plants.
  { id: "meatPlants", naics: ["3116", "3117"], freight: true, ships: { meat: 0.55 }, receives: { meat: 0.05 } },
  // Bottlers, breweries, wineries.
  { id: "beveragePlants", naics: ["312"], freight: true, ships: { beverages: 0.55 }, receives: { paper: 0.05 } },
  // Textile mills, clothing and leather makers.
  { id: "textilePlants", naics: ["313", "314", "315", "316"], freight: true, ships: { textiles: 0.45 }, receives: { textiles: 0.05, chemicals: 0.05 } },
  // Sawmills, truss, door and window makers.
  { id: "woodPlants", naics: ["321"], freight: true, ships: { building: 0.1 }, receives: { lumber: 0.15 } },
  // Paper mills and box plants.
  { id: "paperPlants", naics: ["322"], freight: true, ships: { paper: 0.7 }, receives: { paper: 0.15 } },
  // Printers.
  { id: "printers", naics: ["323"], freight: true, receives: { paper: 0.2 } },
  // Refineries, asphalt and roofing plants.
  { id: "refineries", naics: ["324"], freight: true, ships: { chemicals: 0.1, building: 0.05 }, receives: { oilfield: 0.05 } },
  // Chemical and plastics plants.
  { id: "chemicalPlants", naics: ["325", "326"], freight: true, ships: { chemicals: 0.65 }, receives: { chemicals: 0.45, paper: 0.05 } },
  // Drug makers.
  { id: "drugPlants", naics: ["3254"], freight: true, ships: { pharma: 0.55 }, receives: { pharma: 0.1, chemicals: 0.05 } },
  // Concrete, cement, brick, glass and gypsum plants.
  { id: "mineralPlants", naics: ["327"], freight: true, ships: { building: 0.3 } },
  // Quarries, sand and gravel pits, and the other mines that are not oil and gas.
  { id: "quarries", naics: ["212"], freight: true, ships: { building: 0.05 }, receives: { machinery: 0.05 } },
  // Steel mills and foundries.
  { id: "steelMills", naics: ["331"], freight: true, ships: { steel: 0.5 }, receives: { steel: 0.1 } },
  // Metal fabricators: structural steel, sheet metal, machine shops.
  { id: "metalPlants", naics: ["332"], freight: true, ships: { steel: 0.2, building: 0.1, machinery: 0.1 }, receives: { steel: 0.35 } },
  // Machinery makers.
  { id: "machineryPlants", naics: ["333"], freight: true, ships: { machinery: 0.5 }, receives: { steel: 0.15, machinery: 0.1 } },
  // Electronics, appliance and electrical equipment makers.
  { id: "electronicsPlants", naics: ["334", "335"], freight: true, ships: { electronics: 0.4 }, receives: { imports: 0.05, electronics: 0.1, chemicals: 0.05 } },
  // Car and truck assembly and parts plants.
  { id: "autoPlants", naics: ["3361", "3362", "3363"], freight: true, ships: { autoParts: 0.65 }, receives: { autoParts: 0.45, steel: 0.1 } },
  // Aircraft, rail car and boat makers.
  { id: "vehiclePlants", naics: ["336"], freight: true, ships: { machinery: 0.05 }, receives: { machinery: 0.05 } },
  // Furniture makers.
  { id: "furniturePlants", naics: ["337"], freight: true, ships: { furniture: 0.5 }, receives: { lumber: 0.05, textiles: 0.05 } },
  // Medical supplies, toys, signs, sporting goods.
  { id: "otherPlants", naics: ["339"], freight: true, ships: { retail: 0.25 }, receives: { chemicals: 0.05 } },
  // Oil and gas producers and their service yards.
  { id: "oilYards", naics: ["211", "213"], freight: true, receives: { oilfield: 0.95 } },
];

/** What goes where people live, and not to a business counted above, as a share of the country's loads of it. */
export const PEOPLE_RECEIVE: Partial<Record<CommodityId, number>> = {
  grocery: 0.1, frozen: 0.05, dairy: 0.05, meat: 0.05, produce: 0.05, potatoes: 0.05, beverages: 0.1, retail: 0.1, parcels: 0.3, paper: 0.1, building: 0.1, lumber: 0.05,
  furniture: 0.2, textiles: 0.05, electronics: 0.1, pharma: 0.1, chemicals: 0.05, autoParts: 0.05, machinery: 0.25, trees: 0.15, hay: 0.1,
};
