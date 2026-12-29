import type { EconomyConfig } from "@lanes/config";
import { hubs } from "@lanes/data";
import { mapTrucksSaid } from "../../../copy.js";
import { brokeredSaid, loadsWord, localFigures, tenderMost } from "../../../localfreight.js";
import { baselineFollows, lostFreightLifts, ratioEnd } from "../../../rateset.js";
import { article, days, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * S2: reading a market. The ratio (freight.ts step 2: loads over trucks within map.nearbyRadiusMi, by trailer, the trucks
 * a background count npc.trucksPerHubWeight × hub weight × trailer share, scaled with the freight posted under
 * freight.followTrucks.capacityFollows, plus the idle trucks not priced out, at
 * truckWeight with freight.workingTrucks; clamped to rates.ratioClamp, its top windows.ratioClampTop with windows on), the
 * rate it gives (ratio ^ the exponent), Book now's opening (bookNow.openAtRatio), the reload odds and the rate into a
 * destination (reloadOdds, reloadFactor), the season (demand.ts seasonality), local-first (contracts.ts localShare), who
 * posts (freight.npcBrokerOnlyShare; population.humansOnly; freight.followTrucks; freight.openMap) and the Rates screen
 * (ui/panels/Rates.tsx).
 */
export default (cfg: EconomyConfig) => {
  const radius = cfg.map.nearbyRadiusMi;
  const win = cfg.windows?.enabled === true;
  const lostLifts = lostFreightLifts(cfg);
  const baseMoves = baselineFollows(cfg);
  const exp = win ? cfg.windows!.ratioExponent : cfg.rates.ratioExponent;
  const lo = cfg.rates.ratioClamp[0];
  const top = win ? (cfg.windows!.ratioClampTop ?? cfg.rates.ratioClamp[1]) : cfg.rates.ratioClamp[1];
  const lev = cfg.leverage;
  const local = (r: number) => Math.min(lev.localShareClamp[1], Math.max(lev.localShareClamp[0], lev.localShareAtBalance - lev.localShareSlope * Math.log2(r)));
  const rows = cfg.bookNow.openAtRatio.map(([r, b]) => [num(r, 1), `× ${num(Math.pow(r, exp), 2)}`, pct(b), pct(local(r))]);
  const [rlo, rhi] = cfg.rates.reloadClamp;
  const humansOnly = cfg.population.humansOnly.enabled;
  const ft = cfg.freight.followTrucks;
  // followTrucks' caps are per month, taken a day at a time (a day's step is the cap over the month's days): compounded.
  const md = cfg.time.daysPerMonth;
  const monthUp = (1 + ft.growthCapPerMonth / md) ** md - 1;
  const monthDown = 1 - (1 - ft.fallCapPerMonth / md) ** md;
  const om = cfg.freight.openMap;
  const byCity = localFigures(cfg);
  const wt = cfg.freight.workingTrucks;
  const ftLo = Math.max(ft.band[0], Math.min(ft.band[1], ft.perTruckDay * (1 - ft.cycleAmp)));
  const ftHi = Math.max(ft.band[0], Math.min(ft.band[1], ft.perTruckDay * (1 + ft.cycleAmp)));
  const s = cfg.rates.seasons;
  const rx = cfg.rates.reloadExponent;
  const [dlo, dhi] = cfg.board.reloadDeadheadClamp;
  const reloadRows = [1, 1.5, 2].map((odds) => [
    num(odds, 1),
    `× ${num(Math.min(rhi, Math.max(rlo, Math.pow(odds, -rx))), 2)}`,
    mi(Math.min(dhi, Math.max(dlo, cfg.board.reloadDeadheadMi / odds))),
  ]);

  return article({
    id: "read-a-market",
    section: "strategy",
    title: "Read a market",
    summary: "How to read a city's freight before you send a truck there: how many loads there are for each truck, how easily a truck reloads afterward, the season, and how many other trucks are heading the same way.",
    level: "strategy",
    body: [
      p(`A good load into a bad market is only half a good load. Before you send a truck anywhere, you want to know four things about the place it's going: how much freight there is for each truck, how easily a truck gets out again, which way the season is turning, and who else is headed there. This page covers them one at a time, then puts them together.`),
      fromZero(
        [
          p(`Freight markets are local. A city with more loads than trucks pays well, because shippers compete for the trucks. A city with more trucks than loads pays poorly, and trucks wait. Load boards publish a ${term("load-to-truck-ratio", "load-to-truck ratio")} for exactly this reason: it's the quickest way to see who has the upper hand.`),
          p(`The ratio changes as trucks come and go. When word gets out that a city is hot, it fills up with trucks and cools off. So what matters is how the market will look when you arrive, not how it looks now.`),
        ],
        "Supply and demand, by city",
      ),

      h2("Loads for each truck", "the-ratio"),
      p(`For each city and each kind of trailer, LANES counts the loads and the trucks within ${mi(radius)}, then divides the loads by the trucks.`),
      list([
        `<b>Loads</b>: the freight posted this round${byCity ? `, and the open loads left from earlier rounds. Those count only as far as the trucks working there call for freight, so leftover loads in a quiet city barely count${lostLifts ? `. The freight lost there lately because no truck came counts too, so a market that's short on trucks still shows up as short` : ``}` : lostLifts ? `, the open loads ready today, and the freight lost there lately because no truck came, so a market that's short on trucks still shows up as short` : win ? ` and the open loads ready today` : `, the open loads ready today`}.${win && !lostLifts ? ` Once a load is lost because no truck came, it stops counting.` : ""}`,
        `<b>Trucks</b>: ${byCity ? "a background count that moves with the freight the city posts" : baseMoves ? "a background count based on the city's size, which moves with the freight that working trucks bring" : "a steady background count based on the city's size"}, plus every idle truck there${wt.enabled ? `. Each idle truck is counted by the work it does: a truck with a load in hand counts in full, and any other truck counts by its loaded miles over the last ${num(wt.days)} days, measured against ${mi(wt.barMiles)}` : ""}. A truck that passed on every load in reach because none of them paid enough isn't counted, because it isn't really available at today's rates.`,
      ]),
      p(`The ratio is held between ${ratioEnd(lo)} and ${ratioEnd(top)}. Posted rates move with the ratio raised to the power of ${num(exp, 2)}, so doubling the ratio raises rates by about ${pct(Math.pow(2, exp) - 1)}. It doesn't double them.${byCity ? ` Where few trucks work, the game keeps the ratio near its normal level, so one truck or a few loads don't swing the rates.` : ""} The ratio also sets where Book now opens, and how many loads the city's shippers offer to local carriers first.`),
      table(
        ["Loads per truck", "Rate against a balanced market", "Book now opens at, of the reference rate", "Held for local carriers first"],
        rows,
        `These are the three points the game sets. Between them, it draws a straight line.`,
      ),
      p(`Read the ratio by trailer. A city can be swamped with dry vans while its ${term("reefer")} market is tight during produce season. The only ratio that matters to your truck is the one for its own trailer.`),

      h2("Getting out again", "reload"),
      p(`Every load ends somewhere, and then the truck has to leave. ${term("reload-odds", "Reload odds")} tell you how easy that will be. They start with the city's balance of freight in and out, then multiply it by how many loads the city has had for each truck lately, compared with the average city. Two things follow from that:`),
      list([
        `<b>Loads into a hard-to-leave city pay more.</b> The shipper has to tempt a truck into a dead end. The effect on the rate runs from ${pct(rlo - 1)} to +${pct(rhi - 1)}. If trucks can hardly get out of the city at all, the load also pays part of the empty run out.`,
        `<b>Your ${term("break-even")} counts the run out.</b> For a load into a quiet city, it includes the empty miles you'll likely drive to your next load. A load that looks great can turn out to be ordinary once those miles are counted (${link("reload-odds")}).`,
      ]),
      table(["Reload odds", "Rate into the city", "Empty miles a truck expects after"], reloadRows, `This covers even odds and better. Below even, the empty miles a truck expects also depend on how far it is to the nearest busier market, up to ${mi(dhi)}.`),
      p(`Here's how to read that table. A city where trucks reload easily pays a little <i>less</i> to get into, because everyone wants to go there. The savings come afterward, because the run to your next load is short. A city nobody leaves pays more to get into, and then costs you on the way out.`),
      p(`So the rate alone never tells you much. Look at the profit on the card, which already counts the run out, and at the city where the load ends.`),

      h2("The season", "season"),
      p(`Each city's freight goes up and down through the year, and each kind of trailer has its own seasons. A strong month raises both the posted rates and the number of loads: rates by ${num(s.rateGain, 1)} times the swing, and loads by ${num(s.volumeGain, 1)} times. The last weeks of December are quiet everywhere. ${link("play-the-seasons")} goes through the calendar in detail. When you read a market today, what matters is which way the city's season is heading over the days it'll take your truck to get there and back.`),

      h2("Who else is coming", "crowding"),
      p(`Your own trucks are part of the count. If you send three idle trucks to one city, its ratio falls, its rates soften, and its shippers lean toward carriers based nearby. Other owners are looking at the same screen you are. A city that tops the list at noon may have a dozen trucks heading for it by evening.`),
      p(`Here are two ways to handle that:`),
      list([
        `<b>Watch the direction, not the level.</b> A city that's <b>Heating up</b> is getting tighter. One that's at the top but already <b>Cooling</b> is filling up with trucks.`,
        `<b>Spread your fleet.</b> Two trucks in two good cities usually beat two trucks in the best one.`,
      ]),
      p(`Where trucks pile up, shippers also hold more of their freight for local carriers during the first round. A carrier based within ${mi(radius)} can take it first (${link("contracts-or-spot")}).`),

      h3("Local first", "local-first"),
      p(`A load held for local carriers stays on hold for ${num(lev.localRounds)} round. After that, anyone can go for it. Local means you're based within ${mi(radius)} of the city${cfg.leverage.unreliableDays > 0 ? ` and shippers aren't passing you over. Turning down too many of a shipper's tenders costs you your local standing for ${num(cfg.leverage.unreliableDays)} days` : ""}. ${lev.localHoldHandBids ? `If you're from out of town and you bid by hand on a held load during the last round of the hold, your bid waits for the round when the load opens to everyone.` : ""} So being based in a crowded city is worth something. In a tight one, it hardly matters.`),

      h2("Who posts the loads", "who-posts"),
      humansOnly
        ? p(`In a world of people's companies, the freight comes from two places. The first is the shippers the game runs, who post straight to the board${cfg.freight.npcBrokerOnlyShare > 0 ? ` or offer the load first to a player's brokerage, if one takes it` : ""}. The second is facilities that players own. Every truck counted against that freight belongs to a player${cfg.population.humansOnly.standIns > 0 ? ` (or, in a test world, to a stand-in)` : ""}.`)
        : p(`The freight comes from the shippers the game runs, from facilities that players own, and from brokers. ${brokeredSaid(cfg)} of the shippers' loads go to a broker's desk first, and those show up on the board under the broker's name.${tenderMost(cfg)}`),
      byCity
        ? p(`Every city is open, and each one's freight follows the trucks that work there. A city always aims for a small flow of its own, set by its size: about ${num(byCity.floorAverage)} loads a day in an average-size city. Each truck counted there adds up to ${num(ft.perTruckDay, 1)} loads a day. That figure swings ${pct(ft.cycleAmp)} either way over a ${num(ft.cycleDays)}-day cycle but never goes past ${num(ft.band[1], 2)}, so it runs from ${num(ftLo, 2)} to ${num(ftHi, 2)}. A truck counts partly for the city where its company is based and partly for the city where it'll be free next. A city's freight moves toward its aim by about ${loadsWord(byCity.stepLoads)} a day at most${byCity.firstDays > 0 ? `, except in the first ${days(byCity.firstDays)} after its first truck, when it can grow faster` : ""}. More working trucks mean more freight in that city, but not right away. The background count of trucks moves with it, so freight that grows this way doesn't raise a city's rates by itself. The swing of the cycle still does. ${link("the-map-opens-city-by-city")} has the figures city by city.`)
        : ft.enabled
        ? p(`The amount of freight shippers post follows the number of trucks at work in the world. The target is ${num(ft.perTruckDay, 1)} loads a day for each truck counted. It swings ${pct(ft.cycleAmp)} either way over a ${num(ft.cycleDays)}-day cycle but never goes past ${num(ft.band[1], 2)}, so it runs from ${num(ftLo, 2)} to ${num(ftHi, 2)}. The amount of freight moves toward the target a little each day, by at most about ${pct(monthUp)} up or ${pct(monthDown)} down over a game month. However few trucks there are, they post at least about ${num(ft.minLoadsDay)} loads a day across the open cities, before the seasons are counted.${ft.opening?.enabled === true ? ` The monthly limit works differently in a new world. For its first ${days(ft.opening.days)}, the freight can go up as fast as it needs to, and on the day after that, it can drop right away.` : ""} More working trucks means more freight, but not right away.${baseMoves ? ` The background count of trucks moves with it, so freight that grows this way doesn't raise a city's rates by itself. The swing of the cycle still does.` : ""}`)
        : "",
      om.enabled
        ? p(`Not every city is open. The world opens with ${om.start.length} cities: ${om.start.map((id) => hubs.find((h) => h.id === id)?.name ?? id).join(", ")}. A closed city doesn't post any shipper freight, doesn't receive any, and doesn't take new companies. When the open cities average more than ${mapTrucksSaid(cfg, "trucks at work")} over ${num(om.windowDays)} days, the nearest closed city by road opens, and its loads show up right away.`)
        : "",

      h2("Putting it together", "together"),
      steps([
        `<b>Start with the truck.</b> Where will it be free, and when? That's the market to read, and then the one after it.`,
        `<b>Check the ratio for its trailer</b>, and see whether it's heating up or cooling.`,
        `<b>Look past the load to where it ends.</b> Can a truck get out of that city easily? The profit on the card already counts it.`,
        `<b>Check the season</b> for the days ahead.`,
        `<b>Count who else is going.</b> Start with your own trucks.`,
      ]),
      julia(`The market at the top of the list is the one everyone else is looking at too. I usually like the second-best one, with nobody on the road to it.`),

      inLanes({ screen: "Rates", control: "Where the money is, On the move, Every market" }, [
        p(`<b>Rates</b> shows every market for your truck's trailer, starting from where the truck will be free. <b>Where the money is</b> ranks cities by about how much a truck makes there in a day, and shows the rate, the loads per truck and the loads posted. <b>On the move</b> lists the cities that are <b>Heating up</b> and <b>Cooling</b>, by comparing loads per truck last round with the week before. <b>Every market</b> lists them all.`),
        p(`On the map, the Markets view colors each city the same way. A city's card shows its figures and <b>The year</b>, which is its season month by month.`),
      ]),
      h3("A worked reading", "a-worked-reading"),
      p(`Say two cities are about the same drive away. One has ${num(cfg.bookNow.openAtRatio[2]![0], 1)} loads per truck and is Cooling. The other has ${num(cfg.bookNow.openAtRatio[1]![0], 1)} and is Heating up. The first is better today: its rates are higher, and its Book now opens at ${pct(cfg.bookNow.openAtRatio[2]![1])} of a higher reference rate, compared with ${pct(cfg.bookNow.openAtRatio[1]![1])} in the second. But trucks are arriving in the first city, and the second is getting tighter. If your truck arrives tomorrow, the gap may well have closed by then. The figures alone don't decide it. You also need to know which way each city is moving and when you'll get there.`),
      h3("A morning's reading", "a-mornings-reading"),
      steps([
        `Open <b>Rates</b> with the truck that frees up next. Note the top three cities under <b>Where the money is</b>, and how far away each one is.`,
        `Check <b>On the move</b>. Cross off any of the three that's Cooling, and note any city within reach that's Heating up.`,
        `On the map, open the card for each city that's left. Look at <b>The year</b>: is this a strong month, and is the next one?`,
        `Go back to the Loads tab and read the loads that end in those cities. The profit already counts the run out, and the city you end up in decides how tomorrow goes.`,
        `Check where your other trucks are headed. Don't send two to the same place unless you have a reason.`,
      ]),
      p(`It takes a few minutes, and then your dispatcher goes into the next round with a plan you made.`),
      h2("Common mistakes"),
      list([
        `Chasing the top city from far away. By the time you get there, the ratio has moved, and you've paid for the empty miles.`,
        `Reading the rate instead of the profit. The profit counts the run out, and the rate doesn't.`,
        `Reading the wrong trailer's market.`,
        `Sending the whole fleet to one city. Your trucks are part of the count.`,
      ]),
      h2("Read next"),
      p(`${link("reading-the-market")} covers the screens in detail, and ${link("how-rates-are-set")} covers the math. See also ${link("play-the-seasons")} and ${link("price-a-bid")}.`),
    ],
  });
};
