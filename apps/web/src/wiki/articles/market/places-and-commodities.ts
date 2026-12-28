import type { EconomyConfig } from "@lanes/config";
import { article, bars, enginePay, example, fd, fromGuide, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, table, term } from "../../kit.js";
import { DISTRICT } from "../../../copy-district.js";
import { districtLine, placeCount } from "../../../network.js";

/**
 * M5, places and commodities (outline: E freight, C commodities, freight, data places; P Board; G commodities). The Guide's
 * own page carries the commodity table (it reads the data package), so the article opens its reference part with it and
 * reads the count of commodities off that table.
 */
export default (cfg: EconomyConfig) => {
  const g = fromGuide(cfg, "commodities");
  const guideHtml = g.html;
  // freight.districts: each market's freight over its towns, suburbs and city districts, the count of places read from the network.
  const districts = cfg.freight.districts?.enabled === true;
  const kinds = (g.html.match(/<tr><td>/g) ?? []).length;
  const eq = cfg.freight.equipmentShare;
  const m = cfg.fraud.cargoMultiple;
  const spoil = cfg.commodities.spoilClaimShare;
  // One day's drive at the nominal pace: the example load's pay.
  const dayMi = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  // Its reference as the engine prices it in a new world (kit.ts enginePay), the bill freight.ts finish counts the cargo value from.
  const rate = enginePay(cfg).board({ miles: dayMi, eq: "reefer" }).ref;
  const pay = dayMi * rate;
  const brokered = pay * m.reefer;
  const direct = pay * m.npcDirect;
  // risk.ts highValueMult: 1 + highValuePremium × (attraction − 1), attraction = value / attractBaseFd within attractRange.
  const t = cfg.theft;
  const hvTop = t.highValuePremium * (t.attractRange[1] - 1);
  const hvFrom = t.attractBaseFd;
  const hvFull = t.attractBaseFd * t.attractRange[1];
  const remoteFull = cfg.rates.remotePremiumCap / cfg.rates.remotePremiumPer100Mi; // hundreds of miles to the cap
  return article({
    id: "places-and-commodities",
    section: "market",
    title: "Places and commodities",
    summary: "Where freight starts and ends on the map, what rides in the trailer, and how the goods set a load's trailer, dock, deadline and risk.",
    level: "game",
    body: [
      p(`Every ${term("load")} answers two questions before it gets to the one about money: where, and what. The "where" is a pair of ${term("place", "places")}, a shipper's town and a receiver's town. The "what" is a ${term("commodity")}, like frozen pizza, steel coil or Christmas trees. Once you're comfortable with both, the board stops looking like a wall of numbers.`),
      fromZero(
        [
          p(`Real freight doesn't start in the center of a city. It starts at a warehouse on the edge of town, a farm forty miles out, or a mill by the river. Truckers talk about <b>markets</b> (Dallas, Atlanta, the Inland Empire) because rates and truck supply act alike across a region. But the pickup itself is always at an address.`),
          p(`What's in the trailer matters just as much. Food that has to stay cold rides in a ${term("reefer")}, which is a refrigerated trailer. Most goods in boxes or on pallets ride in a ${term("dry-van")}. Steel, lumber and machines that load from the side or by crane ride on a ${term("flatbed")}. A carrier with only one kind of trailer can haul only that kind of freight.`),
        ],
        "Freight has an address and a temperature",
      ),

      h2("Places and markets"),
      p(`The map has a few dozen markets. Each one is a ${term("hub")} with its own load board. Under them are thousands of places: ${districts ? DISTRICT.wikiPlaces : "towns and metros"}, each with things it makes and things it buys. A place belongs to the market you can reach soonest from it by road, so a farm town an hour from a hub trades on that hub's board.`),
      ...(districts ? [p(districtLine(cfg, (at, side) => DISTRICT.wikiFreight(num(placeCount(cfg)), at, side)))] : []),
      list([
        `<b>A load's market is its shipper's market.</b> The board it's posted on and the rate it's priced from both come from the pickup town's market. The receiver's market matters later, when your truck needs its next load there.`,
        `<b>Trucks drive to the town, not the hub.</b> If a small town is forty miles from its hub, a load out of it means forty more miles to get there. The empty miles on the card are counted to that town, by road.`,
        `<b>Remote pickups pay a little more.</b> A shipper whose dock is far from its hub pays for the trip out. Every price on the load goes up by ${pct(cfg.rates.remotePremiumPer100Mi)} for each hundred miles between the pickup town and the hub, up to ${pct(cfg.rates.remotePremiumCap)} (reached about ${num(remoteFull * 100)} miles out).`,
        `<b>Your dispatcher looks a little wider for the same reason.</b> It checks markets up to ${mi(cfg.commodities.placeSlackMi)} farther than your empty-mile limit. Then it measures the real miles to each pickup town and keeps only the ones within the limit.`,
      ]),
      julia(`A load "out of Dallas" may start in a town you've never heard of. The board isn't being sneaky. Texas is just big.`),

      h2("Commodities"),
      p(`There are ${num(kinds)} commodities, and each one sets five things about a load:`),
      list([
        `<b>The trailer.</b> Produce and meat need a reefer. Steel and lumber need a flatbed. Most of the rest rides in a dry van. A truck can take only the loads that fit the trailer it's pulling.`,
        `<b>The dock.</b> Cold freight loads and unloads by appointment, and so does dry van freight going to the same distribution centers. Other dry van freight is first come, first served. Flatbed docks work in daylight. ${link("docks-and-detention")} has the hours.`,
        `<b>The deadline's slack.</b> Each commodity adds its own hours to the ${term("deliver-by", "Deliver by")} deadline, on top of the pickup's close and the legal drive. Parcels get very little. Paper gets plenty. ${link("delivery-windows")} walks you through it.`,
        `<b>Whether it spoils.</b> A perishable load has a spoil time after its deadline. If you arrive after that, the receiver refuses it.`,
        `<b>Its value and its risk.</b> Expensive goods draw more thieves. The shippers of the most expensive ones pay a small premium for that in the rate.`,
      ]),
      p(`Here's how the freight splits up by trailer across the country:`),
      bars(
        [
          { label: "Dry van", value: eq.van, tone: "accent", text: pct(eq.van) },
          { label: "Reefer", value: eq.reefer, text: pct(eq.reefer) },
          { label: "Flatbed", value: eq.flatbed, text: pct(eq.flatbed) },
        ],
        { caption: "Every load posted is one of these three." },
      ),
      h3("The whole table"),
      p(`This is the in-game Guide's own page. It lists every commodity, with its trailer, dock, deadline slack and spoil time:`),
      guideHtml,

      h2("Value, claims and the cargo on the sheet"),
      p(`Every load's sheet shows a <b>cargo value</b>. That's what the goods are worth to whoever might file a claim for them, and it's worked out from the load's pay at the market's going rate. When a shipper posts the load directly, the value is about ${num(m.npcDirect, 1)} times that pay. When a broker posts it, it's more: ${num(m.van)} times on a dry van, ${num(m.reefer)} on a reefer and ${num(m.flatbed)} on a flatbed. For a ${term("hot-load")}, multiply that by at least ${num(m.hot, 1)}.`),
      p(`It matters in one case you control: spoilage. If a perishable load reaches its receiver after its spoil time, it's refused. You don't get paid, the load counts as late, and you owe a cargo ${term("claim")} of ${pct(spoil)} of the cargo value.`),
      example({
        title: "A reefer load that spoils",
        lines: [
          { say: `A day's drive, ${mi(dayMi)}, at a reefer's rate out of an even market in a new world, ${num(rate, 2)} FD per mile`, fig: fd(pay) },
          { say: `Cargo value if a shipper posted it directly (× ${num(m.npcDirect, 1)})`, fig: fd(direct) },
          { say: `Cargo claim if it spoils, ${pct(spoil)} of that`, fig: fd(direct * spoil), op: "=" },
          { say: `Cargo value if a broker posted it (× ${num(m.reefer)})`, fig: fd(brokered) },
          { say: `Cargo claim if it spoils, ${pct(spoil)} of that`, fig: fd(brokered * spoil), op: "=" },
        ],
        note: `Before you book, the sheet shows you the exact cargo value, and its "What you're agreeing to" box shows you the exact claim. Either way, you lose the pay too.`,
      }),
      p(`So a brokered reefer load that spoils can cost you several times what it would have paid. Don't gamble on a tight schedule with a perishable load.`),
      h3("High-value goods"),
      p(`Each commodity also has a typical value per load, which is separate from the figure on the sheet. Goods that are typically worth more than about ${fd(hvFrom)} a load attract cargo thieves. The more they're worth, the more they attract, up to a cap at about ${fd(hvFull)}. Shippers of these goods pay for the risk: every price on the load goes up, by as much as ${pct(hvTop)} at the top. Where a loaded truck sleeps matters more when these are on board. ${link("cargo-theft-today")} covers the risk and the defenses.`),

      h2("Seasons move the freight"),
      p(`What a place ships changes through the year. Produce follows the calendar of the region where it grows, and the Guide's page above lists it. Building materials pick up in spring and summer, retail goods build toward the holidays, and Christmas trees show up for a few weeks and then vanish completely. ${link("seasons")} has the curves and how to read them ahead of time.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's card and sheet" }, [
        list([
          `The card names the shipper's town and the receiver's town, with the trailer it needs.`,
          `The route part of the sheet gives you the times and the miles. Its <b>More about this load</b> section gives you the cargo, its value, the tolls, the two-lane miles and the season.`,
          `For a perishable load, the commodity row says how long after its Deliver by it spoils, and the agreement box says what that would cost you.`,
        ]),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>Your trailer chooses your freight.</b> A van sees the most loads. A reefer sees fewer, but they pay more, and they can spoil. Much of a flatbed's freight follows the building season, and its docks work in daylight.`,
        `<b>Read the town, not just the market.</b> A pickup in an outlying town costs you real empty miles, and a delivery to one can leave you a long way from the next load.`,
        `<b>Perishable loads need slack.</b> A load that spoils turns a good day into a bad week. Give produce and dairy to a truck that can make the deadline comfortably.`,
        `<b>Be careful at night with expensive goods.</b> A high-value load pays you a little more, and it asks you to be a little more careful about where the truck stops.`,
      ]),
      h2("Common mistakes"),
      list([
        `Reading "Dallas to Memphis" as hub to hub and missing that the pickup is an hour out of Dallas.`,
        `Booking a perishable load on a schedule with no room for a slow dock or a closed road.`,
        `Expecting reefer loads from a market that ships mostly dry goods this month. Check the season.`,
      ]),
      julia(`The commodity is the first thing I read on a card, even before the pay. Fresh produce on a tight deadline is how a cargo claim gets started.`, "concerned"),
      h2("Read next"),
      list([
        `Before this: ${link("load-board")}, and ${link("break-even")} for what a load costs you.`,
        `After this: ${link("delivery-windows")}, then ${link("docks-and-detention")}.`,
        `Related: ${link("how-rates-are-set")}, ${link("reload-odds")}, ${link("seasons")}.`,
      ]),
    ],
  });
};
