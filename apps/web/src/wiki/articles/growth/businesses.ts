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

  // Whether a shop may charge over list at all (engine businesses.ts setShopMarkup holds it to the range).
  const overList = shop.markupRange[1] > 1;

  // What each business needs to sell in a week to cover its upkeep, at its least favourable setting.
  const shopMargin = 1 - shop.partsShare; // at list (markup 1): the margin per FD of list work
  const shopBreakEven = shop.upkeepPerWeekFd / shopMargin;
  const fuelBreakEven = fuel.upkeepPerWeekFd / fuel.marginPct;
  const stopFuelBreakEven = stop.upkeepPerWeekFd / stop.fuelMarginPct;
  const stopNights = stop.upkeepPerWeekFd / park.defaultPriceFd;
  // Where a truck sleeps when no site with room is in reach (sites.ts planNight; trips.ts nightInTown with parking.stopInTown).
  const townNight =
    park.stopInTown && park.stopInTownMidLeg
      ? `A truck with no space in reach stops for the night in a town within ${mi(park.stopInTownMaxMi ?? 0)} of its route, as long as its company is set to spend nights in town${park.townByDefault ? " (a new player's company is)" : ""}. Otherwise it sleeps on the shoulder.`
      : `A truck with no space in reach sleeps on the shoulder.`;

  const rivals = humansOnly
    ? `In the shared world, every other business belongs to another player. The game doesn't run any companies there. In a test world, the only other companies that can buy one are the stand-in carriers the game runs, once they have the cash.`
    : `Other players buy businesses, and so do the companies the game runs. The shop, station or dealership across the street could belong to either one. Each tile on the Business screen says how many that city already has and how many it allows.`;

  const closed = om.enabled
    ? `The world opens one city at a time, starting with ${and(om.start.map((id) => CITY[id] ?? id))}. You can't buy a shop, a fuel station, a truck stop or a dealership in a city that isn't open yet. If you try, the game says no and tells you which cities are open. A new city opens once the open cities have averaged more than ${mapTrucksSaid(cfg, "trucks")} each for ${days(om.windowDays)}, and then it stays open. ${link("the-map-opens-city-by-city", "The map opens city by city")} explains how that works.`
    : "";

  return article({
    id: "businesses",
    section: "growth",
    title: "Businesses",
    summary: "The four businesses a company can own (shop, fuel station, truck stop and dealership), how each one makes money from other carriers, and what it costs to buy and keep.",
    level: "game",
    body: [
      p(
        `Hauling isn't the only way to make money in LANES. Every carrier needs repairs, fuel, a place to sleep and, sooner or later, a new truck. Your company can own the business that sells those things. This article covers the four kinds${openDay > 0 ? ` (they open on day ${num(openDay)} of the world)` : ""}, what each one earns, and what it costs you before it earns anything.`,
      ),
      fromZero(
        [
          p(
            `Around every freight hub there's a second economy: repair shops, fuel stations, truck stops on the interstate with fuel islands and parking, and dealerships that sell new tractors and take old ones in trade. Their customers are carriers. Their income goes up and down with the number of trucks that pass by.`,
          ),
          p(`Truck parking is scarce in real life, and a driver who runs out of legal hours has to stop somewhere. A truck stop that still has spaces at night is valuable, because the shoulder of the road isn't a legal place to sleep.`),
        ],
        "The business of serving trucks",
      ),
      h2("The four kinds"),
      table(
        ["", "Where", "Price", "Bond", "Upkeep per week", "How many"],
        [
          ["Shop", "A city", fd(shop.priceFd), fd(shop.bondFd), fd(shop.upkeepPerWeekFd), `${num(shop.perHub)} per city`],
          ["Fuel station", "A city", fd(fuel.priceFd), fd(fuel.bondFd), fd(fuel.upkeepPerWeekFd), `${num(fuel.perHub)} per city`],
          ["Truck stop", "A site on an interstate", `${fd(stop.priceFd)}, by traffic`, fd(stop.bondFd), fd(stop.upkeepPerWeekFd), "One a site"],
          ...(cfg.assets.enabled ? [["Dealership", "A city", fd(dealer.priceFd), fd(dealer.bondFd), fd(dealer.upkeepPerWeekFd), `${num(dealer.perHub)} per city`]] : []),
        ],
        `These are prices at a price index of 1, before sales tax. A company can own ${num(b.maxPerCompany)} businesses in all.`,
      ),
      h3("What buying one costs"),
      list([
        `<b>The price</b> moves with the ${link("yards-and-upgrades", "price index", "the-price-index")}, just like the price of a yard. The money goes to the game: ${pct(split.burn)} of it is burned, and the rest goes to the game's treasury and reserve.${tax.enabled ? ` You also pay a sales tax of ${pct(tax.pct)} on top.` : ""}`,
        `<b>The ${term("business-bond", "bond")}</b> is set aside while you own the business, and you get it back when you sell.`,
        `<b>The upkeep</b> is due every week, whether the business sells anything or not. That money goes to the game, too.`,
      ]),
      p(`${rivals}`),
      ...(closed ? [p(closed)] : []),
      h2("The shop"),
      p(
        `A shop does maintenance, repairs and rebuilds in its city. The game runs a shop too, and the price it charges is called list. You set your price as a share of that, from ${pct(shop.markupRange[0])} to ${pct(shop.markupRange[1])} of list.`,
      ),
      list([
        `<b>Who comes.</b> When a carrier needs work done in that city, it goes to the cheapest shop there that a company owns${overList ? ", as long as that shop charges list or less" : ""}. A shop priced at list ties with the game's shop and still gets the work. Your own trucks always use your shop.`,
        `<b>What you keep.</b> Parts cost ${pct(shop.partsShare)} of list, and that money goes to the game. Whatever the customer pays above the parts is yours. At list, that's ${pct(shopMargin)} of every job.`,
        `<b>Your own trucks</b> only pay for parts.`,
        `<b>Road calls.</b> Your shop also goes out to trucks that break down within ${mi(rs.rangeMi)} of its city on a run to or from it, when it's the cheapest help in reach. It charges the same call-out fee a truck stop does (see below).`,
      ]),
      p(`If you price below list, you can take work away from rival shops, but every point you cut comes out of your margin.`),
      h2("The fuel station"),
      p(
        `A fuel station keeps ${pct(fuel.marginPct)} of every fill-up in its city. A city only has room for ${num(fuel.perHub)}, so the one you buy gets all of that city's fuel business. Your own trucks fuel up there at the wholesale price.`,
      ),
      p(
        `One rule decides where trucks buy their fuel. A truck on a run buys the first ${mi(b.fuelRule.blockMi)} of fuel in the city where it starts, at the station if there is one. It buys each ${mi(b.fuelRule.blockMi)} after that at the nearest truck stop within ${mi(b.fuelRule.stopRangeMi)} of that point on its route, or at an ordinary pump if there isn't one.`,
      ),
      h2("The truck stop", "truck-stops"),
      p(
        `A ${term("truck-stop", "truck stop")} is built on a ${term("site", "site")}, which is a spot on an interstate. There's one every ${mi(sites.everyMi)} or so. A truck stop is really three businesses in one.`,
      ),
      list([
        `<b>Fuel.</b> It keeps ${pct(stop.fuelMarginPct)} of what trucks pay for the fuel they buy there under the rule above.`,
        `<b>A shop on the road.</b> Its work is priced at ${pct(stop.markupRange[0])} to ${pct(stop.markupRange[1])} of list. It goes out to trucks that break down within ${mi(rs.rangeMi)}, and that call-out costs the carrier ${fd(rs.callOutFd)} plus ${fd(rs.callOutPerMi)} a mile. A truck that's stranded with no shop in reach has to wait for the game's road service, which charges ${pct(rs.npcMarkup - 1)} over list and takes ${num(rs.npcHours)} hours to arrive.`,
        `<b>Parking.</b> You set a nightly price from ${fd(park.priceRange[0])} to ${fd(park.priceRange[1])}. A truck resting there burns only ${pct(stop.idleFuelMult)} of the usual idling fuel, which saves its owner money. Your own trucks park free.`,
      ]),
      h3("Sites"),
      p(
        `Sites are ranked by how much freight passes them. The ${num(sites.openAtStart)} busiest are for sale from the start. More can come up for sale each month as the world's fleet grows and as more stops get built, busiest first. A busy site costs more. The game compares its traffic with the middle of the open sites, and sets its price between ${num(sites.priceRange[0], 1)} and ${num(sites.priceRange[1], 1)} times the list price.`,
      ),
      p(
        `Every site starts out as a free public rest area with room for ${num(park.spaces[0])} to ${num(park.spaces[1])} trucks, depending on its traffic. When a driver runs out of hours, the truck stops at the last site on its way that has room. If you build a truck stop there, you set the price for those spaces. Each night a truck parks there, the company that runs it pays your price, and your own trucks park free. You can buy more spaces, ${num(park.spacesPerPurchase)} at a time, for ${fd(park.spacePriceFd)} a space before the price index. ${townNight} A truck that ends its day on the shoulder risks a ${fd(park.shoulderFineFd)} ticket.`,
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
            p(`A ${term("dealership", "dealership")} sells new tractors and trailers from its own stock, and it takes used trucks in trade.`),
            list([
              `<b>Its stock.</b> New trucks come from the factory once a month. ${pct(f.dealershipShare)} of each month's new trucks go first to the dealerships that companies own, split by how many each one sold the month before. Each dealership buys its share at ${pct(dealer.wholesaleShare)} of list, up to what it has the cash and the room for (${num(dealer.maxStock)} of each model).`,
              `<b>Its price.</b> You set a markup from ${pct(dealer.markupRange[0])} to ${pct(dealer.markupRange[1])} of list. A buyer gets the truck from the cheapest source that has it. While any company-owned dealership is open, the game's dealer charges ${pct(f.npcPremium - 1)} over list and takes ${days(f.npcExtraDays)} longer to deliver. A company's dealership delivers in ${days(dealer.deliveryDays)}.`,
              `<b>Trade-ins.</b> It buys trucks from other carriers at ${pct(dealer.tradeInShare)} of their value and lists them at full value, as long as its used lot has room (it holds ${num(dealer.lotMax)}) and its owner has the cash. ${link("a-trucks-life", "A truck's life", "trade-ins")} covers the seller's side.`,
              `<b>Your own trucks</b> come out of your own stock at the wholesale price you paid.`,
            ]),
            p(`If a dealership closes with unsold stock, the game's dealer takes the new trucks back, and the owner takes a loss.`),
          ]
        : []),
      h2("Which one, for whom"),
      table(
        ["", "Earns from", "Lives on", "Also helps your own fleet"],
        [
          ["Shop", "Other carriers' repairs in its city", "Trucks that break and wear there", "Parts-only repairs in that city"],
          ["Fuel station", "Every fill-up in its city", "Loads starting there", "Wholesale fuel in that city"],
          ["Truck stop", "Fuel, road calls and nights on its stretch", "Trucks passing on the interstate", "Free parking, cheaper road service nearby"],
          ...(cfg.assets.enabled ? [["Dealership", "New trucks sold and trade-ins resold", "Fleets growing and replacing trucks", "Your own trucks at wholesale"]] : []),
        ],
      ),
      p(`The shop and the station earn from the city. The truck stop earns from the road. A city where many loads start and many trucks are based keeps a shop busy. A stretch of interstate that many lanes share keeps a truck stop full at night.`),
      h2("Will it pay?"),
      p(`Every business has to cover its weekly upkeep before it makes any money. Here's what each one has to sell in a week just to do that, at the simplest settings:`),
      example({
        title: "Weekly sales needed to cover the upkeep",
        lines: [
          { say: `Shop at list: ${fd(shop.upkeepPerWeekFd)} upkeep ÷ ${pct(shopMargin)} margin`, fig: `${fd(shopBreakEven)} of work` },
          { say: `Fuel station: ${fd(fuel.upkeepPerWeekFd)} ÷ ${pct(fuel.marginPct)}`, fig: `${fd(fuelBreakEven)} of fuel` },
          { say: `Truck stop on fuel alone: ${fd(stop.upkeepPerWeekFd)} ÷ ${pct(stop.fuelMarginPct)}`, fig: `${fd(stopFuelBreakEven)} of fuel` },
          { say: `…or on parking alone at ${fd(park.defaultPriceFd)} per night`, fig: `${num(Math.ceil(stopNights))} truck-nights` },
        ],
        note: `This doesn't count the purchase price, the money tied up in the bond, or sales tax. Covering the upkeep only stops the losses. After that, you start earning back the price.`,
      }),
      julia(`I've seen shops on corners where nothing broke down for a month. Count the trucks that pass before you sign.`, "concerned"),
      inLanes({ screen: "More › Business", control: "Places to own › a city; a site › Build" }, [
        p(
          `Pick a city at the top of the card. Each kind of business has a tile that shows what it costs, what it earns, how many the city has out of the most allowed, and an Open button. Below that are the city's interstate sites, busiest first, with a Build button on the ones for sale. If you tap a site on the map, it opens here too.`,
        ),
        p(`Each business you own has a card. It shows what the business has brought in since you bought it, after upkeep, next to what you paid for it. It also shows about how much that comes to a week. A shop${cfg.assets.enabled ? " or a dealership" : ""} has a slider for its price, and a truck stop has one for its parking price, along with Add spaces. A fuel station doesn't have a price to set. Every card has a box to sell the business.`),
      ]),
      h3("Selling a business"),
      p(`You can put a business up for sale at your asking price. Another company buys it as is and posts its own bond, and you get yours back. The market keeps ${pct(cfg.usedMarket.feePct)} of the price.`),
      h2("What it means for your decisions"),
      list([
        `<b>Traffic is everything.</b> A business earns from the trucks that come through. Buy where the freight is, not where it's cheap.`,
        `<b>A shop or station in your home city does two jobs.</b> It earns from other carriers, and it cuts your own trucks' bills to parts or wholesale.`,
        `<b>Price for the market, not the maximum.</b> ${overList ? `Carriers go to the cheapest shop that charges list or less. A shop that charges more than list only gets its owner's work.` : `Carriers go to the cheapest shop in the city, so one that charges less than yours gets the work.`}`,
        `<b>Upkeep is the danger.</b> It comes every week. A business that doesn't cover it is a slow leak on the whole company.`,
      ]),
      h2("Common mistakes"),
      list([
        ...(overList ? [`<b>Pricing a shop over list.</b> Other carriers will never come.`] : []),
        `<b>Building a truck stop on a quiet stretch.</b> It's cheaper because fewer trucks pass.`,
        `<b>Counting the bond as spent, or the price as saved.</b> You get the bond back when you sell. You don't get the price back unless a buyer pays it.`,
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
