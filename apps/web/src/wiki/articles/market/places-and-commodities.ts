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
      p(`Every ${term("load")} answers two questions before it answers the one about money: where, and what. Where is a pair of ${term("place", "places")}, a shipper's town and a receiver's town. What is a ${term("commodity")}: frozen pizza, steel coil, Christmas trees. Get comfortable with both and the board stops looking like a wall of numbers.`),
      fromZero(
        [
          p(`Real freight doesn't start at a city's centre. It starts at a warehouse on the edge of town, a farm forty miles out, a mill by the river. Truckers talk about <b>markets</b> (Dallas, Atlanta, the Inland Empire) because rates and truck supply behave alike across a region, but the pickup itself is always an address.`),
          p(`What's in the trailer matters just as much. Food that must stay cold rides in a ${term("reefer")}, a refrigerated trailer. Most boxed and palletised goods ride in a ${term("dry-van")}. Steel, lumber and machines that load from the side or by crane ride on a ${term("flatbed")}. A carrier with only one kind of trailer can only haul that kind of freight.`),
        ],
        "Freight has an address and a temperature",
      ),

      h2("Places and markets"),
      p(`The map has a few dozen markets, each a ${term("hub")} with its own load board. Under them sit thousands of places: ${districts ? DISTRICT.wikiPlaces : "towns and metros"}, each with what it makes and what it buys. A place belongs to the market reached soonest from it by road, so a farm town an hour from a hub trades on that hub's board.`),
      ...(districts ? [p(districtLine(cfg, (at, side) => DISTRICT.wikiFreight(num(placeCount(cfg)), at, side)))] : []),
      list([
        `<b>A load's market is its shipper's.</b> The board it is posted on and the rate it is priced from are the pickup town's market. The receiver's market matters later, for what the truck finds there next.`,
        `<b>Trucks drive to the town, not the hub.</b> A load out of a small town forty miles from its hub means forty miles more to get there. Its empty miles on the card are counted to that town by road.`,
        `<b>Remote pickups pay a little more.</b> A shipper whose dock is far from its hub pays for the trip out: ${pct(cfg.rates.remotePremiumPer100Mi)} on every price of the load for each hundred miles between the pickup town and the hub, up to ${pct(cfg.rates.remotePremiumCap)} (reached about ${num(remoteFull * 100)} miles out).`,
        `<b>Your dispatcher looks a little wider for the same reason.</b> It reads markets up to ${mi(cfg.commodities.placeSlackMi)} farther than your empty-mile limit, then measures the real miles to each pickup town and keeps only those within the limit.`,
      ]),
      julia(`A load "out of Dallas" may start in a town you have never heard of. That's not the board being sneaky; that's Texas being large.`),

      h2("Commodities"),
      p(`There are ${num(kinds)} commodities, and each one sets five things about a load:`),
      list([
        `<b>The trailer.</b> Produce and meat need a reefer, steel and lumber a flatbed, most of the rest a dry van. A truck can take only loads for the trailer it pulls.`,
        `<b>The dock.</b> Cold freight, and the dry van freight bound for the same distribution centres, load and unload by appointment; other dry van freight is first come, first served; flatbed docks work in daylight. ${link("docks-and-detention")} has the hours.`,
        `<b>The deadline's slack.</b> Each commodity adds its own hours to the ${term("deliver-by", "Deliver by")} deadline, after the pickup closes and the legal drive. Parcels get little; paper gets plenty. ${link("delivery-windows")} works it through.`,
        `<b>Whether it spoils.</b> A perishable has a spoil time after its deadline. Arrive past it and the receiver refuses the load.`,
        `<b>Its value and its risk.</b> Pricier goods draw more thieves, and the shippers of the priciest pay a small premium for it in the rate.`,
      ]),
      p(`Here's how the freight splits by trailer across the country:`),
      bars(
        [
          { label: "Dry van", value: eq.van, tone: "accent", text: pct(eq.van) },
          { label: "Reefer", value: eq.reefer, text: pct(eq.reefer) },
          { label: "Flatbed", value: eq.flatbed, text: pct(eq.flatbed) },
        ],
        { caption: "Every load posted is one of these three." },
      ),
      h3("The whole table"),
      p(`The in-game Guide's own page, with every commodity, its trailer, dock, deadline slack and spoil time:`),
      guideHtml,

      h2("Value, claims and the cargo on the sheet"),
      p(`Every load's sheet shows a <b>cargo value</b>. It is what the goods are worth to whoever might claim for them, and it is counted from the load's pay at the market's going rate: about ${num(m.npcDirect, 1)} times that pay for a load a shipper posts directly, and more for one a broker posts (${num(m.van)} times on a dry van, ${num(m.reefer)} on a reefer, ${num(m.flatbed)} on a flatbed). A ${term("hot-load")}'s is at least ${num(m.hot, 1)} times higher again.`),
      p(`It matters in one case you control: spoilage. A perishable that reaches its receiver past its spoil time is refused. There is no pay, the load counts as late, and the carrier owes a cargo ${term("claim")} of ${pct(spoil)} of the cargo value.`),
      example({
        title: "A reefer load that spoils",
        lines: [
          { say: `A day's drive, ${mi(dayMi)}, at a reefer's rate out of an even market in a new world, ${num(rate, 2)} FD a mile`, fig: fd(pay) },
          { say: `Cargo value if a shipper posted it directly (× ${num(m.npcDirect, 1)})`, fig: fd(direct) },
          { say: `Cargo claim on spoiling, ${pct(spoil)} of that`, fig: fd(direct * spoil), op: "=" },
          { say: `Cargo value if a broker posted it (× ${num(m.reefer)})`, fig: fd(brokered) },
          { say: `Cargo claim on spoiling, ${pct(spoil)} of that`, fig: fd(brokered * spoil), op: "=" },
        ],
        note: `The sheet shows the exact cargo value and, in its "What you're agreeing to" box, the exact claim, before you book. Either way the pay itself is lost too.`,
      }),
      p(`So a brokered reefer load that spoils can cost several times what it would have paid. A perishable is not a load to gamble on a tight schedule.`),
      h3("High-value goods"),
      p(`Each commodity also has a typical value a load, apart from the sheet's figure. Goods typically worth more than about ${fd(hvFrom)} a load are attractive to cargo thieves, and the more they're worth the more so, up to a cap at about ${fd(hvFull)}. Shippers of such goods pay for the risk: every price on the load lifts, by up to ${pct(hvTop)} at the top. Where a loaded truck sleeps matters more with these aboard; ${link("cargo-theft-today")} covers the risk and the defences.`),

      h2("Seasons move the freight"),
      p(`What a place ships changes through the year. Produce follows its growing region's calendar, as the Guide's page above lists. Building materials swell in spring and summer, retail goods build toward the holidays, and Christmas trees appear for a few weeks and then vanish entirely. ${link("seasons")} has the curves and how to read them ahead.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's card and sheet" }, [
        list([
          `The card names the shipper's town and the receiver's town, with the trailer it needs.`,
          `The sheet's route part gives the times and the miles; its <b>More about this load</b> fold gives the cargo, its value, the tolls, the two-lane miles and the season.`,
          `For a perishable, the commodity row says how long after its Deliver by it spoils, and the agreement box says what spoiling would cost.`,
        ]),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>Your trailer chooses your freight.</b> A van sees the most loads; a reefer sees fewer, pays more and carries spoil risk; much of a flatbed's freight follows the building season, and it works in daylight.`,
        `<b>Read the town, not just the market.</b> A pickup in an outlying town costs real empty miles, and a delivery to one can leave you far from the next load.`,
        `<b>Perishables want slack.</b> A load that spoils turns from a good day into a bad week. Give produce and dairy a truck that can make the deadline comfortably.`,
        `<b>Expensive goods, careful nights.</b> A high-value load pays a little more and asks a little more of where the truck stops.`,
      ]),
      h2("Common mistakes"),
      list([
        `Reading "Dallas to Memphis" as hub to hub and missing that the pickup is an hour out of Dallas.`,
        `Booking a perishable on a schedule with no room for a slow dock or a closed road.`,
        `Expecting reefer loads from a market that ships mostly dry goods this month. Check the season.`,
      ]),
      julia(`The commodity is the first thing I read on a card, before the pay. Fresh produce and a tight deadline is a sentence that ends in a cargo claim.`, "concerned"),
      h2("Read next"),
      list([
        `Before this: ${link("load-board")}, and ${link("break-even")} for what a load costs you.`,
        `After this: ${link("delivery-windows")}, then ${link("docks-and-detention")}.`,
        `Related: ${link("how-rates-are-set")}, ${link("reload-odds")}, ${link("seasons")}.`,
      ]),
    ],
  });
};
