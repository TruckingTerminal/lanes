import type { EconomyConfig } from "@lanes/config";
import { mapTrucksSaid } from "../../../copy.js";
import { article, days, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, table, term } from "../../kit.js";

/** The open cities' names, for the starting cities freight.openMap names (ids otherwise). */
const CITY: Record<string, string> = { DAL: "Dallas", HOU: "Houston", MEM: "Memphis", ATL: "Atlanta" };
const and = (xs: string[]): string => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** C9: Businesses: the shop, the fuel station, the truck stop and the dealership, what each earns and what it costs to keep. */
export default (cfg: EconomyConfig) => {
  const b = cfg.businesses;
  const K = b.kinds;
  const shop = K.shop;
  const fuel = K.fuelStation;
  const stop = K.truckStop;
  const dealer = K.dealership;
  const park = b.parking;
  const sites = b.sites;
  const rs = b.roadService;
  const f = cfg.assets.factory;
  const tax = cfg.costs.salesTax;
  const split = cfg.token.catalogue.split;
  const openDay = cfg.unlockLadder.enabled ? cfg.unlockLadder.layers.businesses.afterDays : 0;
  const humansOnly = cfg.population.humansOnly.enabled;
  const om = cfg.freight.openMap;

  // What each business needs to sell in a week to cover its upkeep, at its least favourable setting.
  const shopMargin = 1 - shop.partsShare; // at list (markup 1): the margin per FD of list work
  const shopBreakEven = shop.upkeepPerWeekFd / shopMargin;
  const fuelBreakEven = fuel.upkeepPerWeekFd / fuel.marginPct;
  const stopFuelBreakEven = stop.upkeepPerWeekFd / stop.fuelMarginPct;
  const stopNights = stop.upkeepPerWeekFd / park.defaultPriceFd;
  // Where a truck sleeps when no site with room is in reach (sites.ts planNight; trips.ts nightInTown with parking.stopInTown).
  const townNight =
    park.stopInTown && park.stopInTownMidLeg
      ? `A truck with no space in reach stops for the night in a town within ${mi(park.stopInTownMaxMi ?? 0)} of its road if its company keeps its nights in town${park.townByDefault ? ", as a new player's company does" : ""}; otherwise it sleeps on the shoulder.`
      : `A truck with no space in reach sleeps on the shoulder.`;

  const rivals = humansOnly
    ? `In the shared world every other business belongs to another player: the game runs no companies there. In a test world the other owners can only be the stand-in carriers the game's rules run, once one has the cash.`
    : `Other players buy businesses, and so do the companies the game runs. A shop, a station or a dealership across the street may belong to either. Each tile on the Business screen says how many already stand in that city, of the most allowed.`;

  const closed = om.enabled
    ? `The world opens one city at a time, starting with ${and(om.start.map((id) => CITY[id] ?? id))}. A shop, a fuel station, a truck stop or a dealership can't be bought in a city that isn't open yet: the game refuses and names the cities that are. A city opens once the trucks in the open ones have averaged more than ${mapTrucksSaid(cfg, "trucks")} each for ${days(om.windowDays)}, and it stays open. ${link("the-map-opens-city-by-city", "The map opens city by city")} explains.`
    : "";

  return article({
    id: "businesses",
    section: "growth",
    title: "Businesses",
    summary: "The four businesses a company can own (shop, fuel station, truck stop and dealership), how each makes money from other carriers, and what it costs to buy and keep.",
    level: "game",
    body: [
      p(
        `Hauling isn't the only way to earn in LANES. Every carrier needs repairs, fuel, a place to sleep and, sooner or later, a new truck. A company can own the business that sells it. This article covers the four kinds, ${openDay > 0 ? `open from day ${num(openDay)} of the world,` : "each"} what each earns, and what it costs before it earns anything.`,
      ),
      fromZero(
        [
          p(
            `Around every freight hub there is a second economy: repair shops, fuel stations, truck stops on the interstate with fuel islands and parking, and dealerships that sell new tractors and take old ones in trade. Their customers are carriers. Their income rises and falls with how many trucks pass.`,
          ),
          p(`Truck parking is scarce in real life, and drivers out of hours have to stop somewhere. A truck stop with spaces left at night is valuable; a shoulder is not a legal place to sleep.`),
        ],
        "The business of serving trucks",
      ),
      h2("The four kinds"),
      table(
        ["", "Where", "Price", "Bond", "Upkeep a week", "How many"],
        [
          ["Shop", "A city", fd(shop.priceFd), fd(shop.bondFd), fd(shop.upkeepPerWeekFd), `${num(shop.perHub)} a city`],
          ["Fuel station", "A city", fd(fuel.priceFd), fd(fuel.bondFd), fd(fuel.upkeepPerWeekFd), `${num(fuel.perHub)} a city`],
          ["Truck stop", "A site on an interstate", `${fd(stop.priceFd)}, by traffic`, fd(stop.bondFd), fd(stop.upkeepPerWeekFd), "One a site"],
          ...(cfg.assets.enabled ? [["Dealership", "A city", fd(dealer.priceFd), fd(dealer.bondFd), fd(dealer.upkeepPerWeekFd), `${num(dealer.perHub)} a city`]] : []),
        ],
        `Prices at a price index of 1, before sales tax. A company may own ${num(b.maxPerCompany)} businesses in all.`,
      ),
      h3("What buying one costs"),
      list([
        `<b>The price</b> moves with the ${link("yards-and-upgrades", "price index", "the-price-index")}, as a yard's does. It leaves the game: ${pct(split.burn)} is destroyed, the rest goes to the treasury and the reserve.${tax.enabled ? ` Sales tax of ${pct(tax.pct)} comes on top.` : ""}`,
        `<b>The ${term("business-bond", "bond")}</b> is held aside while you own it, and comes back when you sell.`,
        `<b>The upkeep</b> is due every week, whether the business sells anything or not. It leaves the game too.`,
      ]),
      p(`${rivals}`),
      ...(closed ? [p(closed)] : []),
      h2("The shop"),
      p(
        `A shop does maintenance, repairs and rebuilds at its city. You set its price as a share of what the game's own shop charges, its list: from ${pct(shop.markupRange[0])} to ${pct(shop.markupRange[1])} of list.`,
      ),
      list([
        `<b>Who comes.</b> Every carrier with work at that city goes to the cheapest shop there that a company owns and that charges list or less. A shop priced at list ties with the game's shop and still gets the work. Your own trucks always use your shop.`,
        `<b>What you keep.</b> Parts are ${pct(shop.partsShare)} of list and leave the game. What the customer pays above parts is yours. At list, that's ${pct(shopMargin)} of every job.`,
        `<b>Your own trucks</b> pay parts only.`,
        `<b>Road calls.</b> It also comes out to a truck that breaks down within ${mi(rs.rangeMi)} of its city on a run to or from it, for the call-out a truck stop charges (below), when it is the cheapest help in reach.`,
      ]),
      p(`Price under list and you take work from any rival shop; every point you cut comes out of your margin.`),
      h2("The fuel station"),
      p(
        `A fuel station keeps ${pct(fuel.marginPct)} of every fill-up at its city. There's room for ${num(fuel.perHub)} per city, so the one you buy has the city's fuel to itself. Your own trucks fuel there at wholesale.`,
      ),
      p(
        `Which fuel is bought where follows one rule. A truck on a run buys the first ${mi(b.fuelRule.blockMi)} of fuel at its starting city, at the station if there is one. Each further ${mi(b.fuelRule.blockMi)} it buys at the nearest truck stop within ${mi(b.fuelRule.stopRangeMi)} of that point on its route, or at an ordinary pump if there's none.`,
      ),
      h2("The truck stop", "truck-stops"),
      p(
        `A ${term("truck-stop", "truck stop")} stands on a ${term("site", "site")}: a spot on an interstate, one every ${mi(sites.everyMi)} or so. It bundles three businesses at once.`,
      ),
      list([
        `<b>Fuel.</b> It keeps ${pct(stop.fuelMarginPct)} of the fuel trucks buy from it under the fuel rule above.`,
        `<b>A shop on the road.</b> It prices its work at ${pct(stop.markupRange[0])} to ${pct(stop.markupRange[1])} of list, and comes out to trucks that break down within ${mi(rs.rangeMi)}: a call-out of ${fd(rs.callOutFd)} plus ${fd(rs.callOutPerMi)} a mile. A truck stranded with no shop in reach waits for the game's road service, which charges ${pct(rs.npcMarkup - 1)} over list and takes ${num(rs.npcHours)} hours to arrive.`,
        `<b>Parking.</b> You set a nightly price from ${fd(park.priceRange[0])} to ${fd(park.priceRange[1])}. A truck resting there idles at ${pct(stop.idleFuelMult)} of the usual, which saves its owner fuel. Your own trucks park free.`,
      ]),
      h3("Sites"),
      p(
        `Sites are ranked by the freight that passes them. The ${num(sites.openAtStart)} busiest are for sale from the start. More come up each month as the world's fleet grows, busiest first, and there are always at least ${num(sites.openPerBuilt)} for sale for every stop built. A busy site costs more: its price is the list price scaled by its traffic against the middle of the open sites, between ${num(sites.priceRange[0], 1)} and ${num(sites.priceRange[1], 1)} times.`,
      ),
      p(
        `Every site starts as a free public rest area with room for ${num(park.spaces[0])} to ${num(park.spaces[1])} trucks, by its traffic. A truck out of hours stops at the last site with room on its way. Build a stop there and those spaces become yours to price. Each night a truck parks there, the company that runs it pays your price; your own trucks park free at your own stop. Buy more, ${num(park.spacesPerPurchase)} at a time, at ${fd(park.spacePriceFd)} a space before the index. ${townNight} A truck that ends its day on the shoulder risks a ${fd(park.shoulderFineFd)} ticket.`,
      ),
      flow(
        [
          { label: "A truck on the interstate", sub: "out of hours", tone: "plain" },
          { label: "The last site in reach", sub: "with a space free", via: "looks for" },
          { label: "Your truck stop", sub: "pays your nightly price", via: "parks at", tone: "good" },
        ],
        { caption: "How a truck stop earns its parking." },
      ),
      ...(cfg.assets.enabled
        ? [
            h2("The dealership", "dealerships"),
            p(`A ${term("dealership", "dealership")} sells new tractors and trailers from its own stock, and buys used trucks in trade.`),
            list([
              `<b>Its stock.</b> New trucks come from the factory once a month. ${pct(f.dealershipShare)} of each month's new trucks go to the dealerships companies own first, split by how many each sold the month before. Each buys its share at ${pct(dealer.wholesaleShare)} of list, as far as its cash and its room (${num(dealer.maxStock)} of each model) go.`,
              `<b>Its price.</b> You set a markup from ${pct(dealer.markupRange[0])} to ${pct(dealer.markupRange[1])} of list. A buyer gets the cheapest source that has the truck. While any such dealership is open, the game's dealer charges ${pct(f.npcPremium - 1)} over list and takes ${days(f.npcExtraDays)} longer to deliver; a dealership delivers in ${days(dealer.deliveryDays)}.`,
              `<b>Trade-ins.</b> It buys trucks from other carriers at ${pct(dealer.tradeInShare)} of their value, while its used lot has room (${num(dealer.lotMax)}) and its owner has the cash, and lists them at full value. ${link("a-trucks-life", "A truck's life", "trade-ins")} has the seller's side.`,
              `<b>Your own trucks</b> come out of your own stock at what you paid wholesale.`,
            ]),
            p(`If a dealership closes with stock unsold, the game's dealer takes the new trucks back at a loss to the owner.`),
          ]
        : []),
      h2("Which one, for whom"),
      table(
        ["", "Earns from", "Lives on", "Also helps your own fleet"],
        [
          ["Shop", "Other carriers' repairs at its city", "Trucks that break and wear there", "Parts-only repairs at that city"],
          ["Fuel station", "Every fill-up at its city", "Loads starting there", "Wholesale fuel at that city"],
          ["Truck stop", "Fuel, road calls and nights on its stretch", "Trucks passing on the interstate", "Free parking, cheaper road service nearby"],
          ...(cfg.assets.enabled ? [["Dealership", "New trucks sold and trade-ins resold", "Fleets growing and replacing trucks", "Your own trucks at wholesale"]] : []),
        ],
      ),
      p(`The shop and the station earn from the city; the truck stop earns from the road. A city where many loads start and many trucks are based keeps a shop busy. A stretch of interstate that many lanes share keeps a truck stop full at night.`),
      h2("Will it pay?"),
      p(`Every business has a weekly upkeep to cover before it earns. Here is what each must sell in a week just to cover that, at the simplest settings:`),
      example({
        title: "Sales a week to cover the upkeep",
        lines: [
          { say: `Shop at list: ${fd(shop.upkeepPerWeekFd)} upkeep ÷ ${pct(shopMargin)} margin`, fig: `${fd(shopBreakEven)} of work` },
          { say: `Fuel station: ${fd(fuel.upkeepPerWeekFd)} ÷ ${pct(fuel.marginPct)}`, fig: `${fd(fuelBreakEven)} of fuel` },
          { say: `Truck stop on fuel alone: ${fd(stop.upkeepPerWeekFd)} ÷ ${pct(stop.fuelMarginPct)}`, fig: `${fd(stopFuelBreakEven)} of fuel` },
          { say: `…or on parking alone at ${fd(park.defaultPriceFd)} a night`, fig: `${num(Math.ceil(stopNights))} truck-nights` },
        ],
        note: `Before the purchase price, the bond's idle money and sales tax. Covering the upkeep only stops the loss; the price is earned back after that.`,
      }),
      julia(`I've seen shops on corners where nothing broke down for a month. Count the trucks that pass before you sign.`, "concerned"),
      inLanes({ screen: "More › Business", control: "Places to own › a city; a site › Build" }, [
        p(
          `Pick a city at the top of the card. Each kind of business has a tile with its cost, what it earns, how many stand there of the most allowed, and its Open button. Below come the city's interstate sites, busiest first, with Build on those for sale; a site tapped on the map opens here too.`,
        ),
        p(`A business you own has its own card: its week's takings, a slider for its price (and for a truck stop, its parking price), Add spaces, and a box to sell it.`),
      ]),
      h3("Selling a business"),
      p(`You can put a business up for sale at your asking price. Another company buys it as it stands, posts the bond, and yours comes back to you. The market keeps ${pct(cfg.usedMarket.feePct)} of the price.`),
      h2("What it means for your decisions"),
      list([
        `<b>Traffic is everything.</b> A business earns from the trucks that come through. Buy where the freight is, not where it's cheap.`,
        `<b>A shop or station at your home city works twice.</b> It earns from others and cuts your own trucks' bills to parts or wholesale.`,
        `<b>Price for the market, not the maximum.</b> Carriers go to the cheapest shop under list; a shop over list gets only its owner's work.`,
        `<b>Upkeep is the danger.</b> It comes every week. A business that doesn't cover it is a slow leak on the whole company.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Pricing a shop over list.</b> Other carriers never come.`,
        `<b>Building a truck stop on a quiet stretch.</b> It's cheaper because fewer trucks pass.`,
        `<b>Counting the bond as spent, or the price as saved.</b> The bond comes back on a sale; the price doesn't, unless a buyer pays it.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("yards-and-upgrades", "Yards and upgrades")}, ${link("the-unlock-ladder", "The unlock ladder")}.`,
        `Alongside: ${link("fuel", "Fuel")}, ${link("wear-and-repair", "Wear and repair")}, ${link("hours-and-nights", "Hours and nights")}.`,
        `Next: ${link("facilities", "Facilities")}, ${link("your-brokerage", "Your brokerage")}.`,
      ]),
    ],
  });
};
