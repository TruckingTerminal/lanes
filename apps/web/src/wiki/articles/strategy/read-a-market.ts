import type { EconomyConfig } from "@lanes/config";
import { hubs } from "@lanes/data";
import { mapTrucksSaid } from "../../../copy.js";
import { baselineFollows, lostFreightLifts, ratioEnd } from "../../../rateset.js";
import { article, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, steps, table, term } from "../../kit.js";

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
  const om = cfg.freight.openMap;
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
    summary: "How to read a city's freight before you send a truck there: the loads against the trucks, how easily a truck reloads after, the season, and how many other trucks are heading the same way.",
    level: "strategy",
    body: [
      p(`A good load into a bad market is half a good load. Before you send a truck anywhere, you want to know four things about the place it ends up: how much freight there is for each truck, how easily a truck gets out again, which way the season is turning, and who else is going. This page reads each, and then puts them together.`),
      fromZero(
        [
          p(`Freight markets are local. A city with more loads than trucks pays well, because shippers compete for the trucks. A city with more trucks than loads pays poorly, and trucks wait. Load boards publish a ${term("load-to-truck-ratio", "load-to-truck ratio")} for exactly this reason: it's the quickest read on who has the upper hand.`),
          p(`The ratio changes as trucks come and go. A city everyone hears is hot fills with trucks, and cools. That's why reading a market is about where it will be when you arrive, not where it is now.`),
        ],
        "Supply and demand, by city",
      ),

      h2("Loads for each truck", "the-ratio"),
      p(`For each city and each kind of trailer, LANES counts the loads and the trucks within ${mi(radius)} and divides one by the other.`),
      list([
        `<b>Loads</b>: the freight posted this round${lostLifts ? `, the open loads ready today, and the freight lately lost there because no truck came, which keeps a short market reading short` : win ? ` and the open loads ready today` : `, the open loads ready today`}.${win && !lostLifts ? ` A load lost because no truck came stops counting once it's gone.` : ""}`,
        `<b>Trucks</b>: ${baseMoves ? "a background count sized to the city and scaled with the freight the trucks at work bring" : "a steady background count sized to the city"}, plus every idle truck there${wt.enabled ? `, each counted by its work: a truck with a load in hand counts in full, any other by its loaded miles in the last ${num(wt.days)} days against ${mi(wt.barMiles)}` : ""}. A truck that passed over every load in reach because none paid it isn't counted: it isn't really available at today's rates.`,
      ]),
      p(`The ratio is held between ${ratioEnd(lo)} and ${ratioEnd(top)}. It moves the posted rates by the ratio to the power ${num(exp, 2)}, so doubling the ratio lifts rates by about ${pct(Math.pow(2, exp) - 1)}, not double. It also sets where Book now opens, and how many loads the city's shippers hold back for local carriers first.`),
      table(
        ["Loads a truck", "Rate against a balanced market", "Book now opens at, of the reference rate", "Held for local carriers first"],
        rows,
        `The three points the config names. Between them the game draws a straight line.`,
      ),
      p(`Read the ratio by trailer. A city can be swamped with dry vans while its ${term("reefer")} market is tight in produce season. Your truck's trailer is the only ratio that matters to it.`),

      h2("Getting out again", "reload"),
      p(`Every load ends somewhere, and the truck has to leave. ${term("reload-odds", "Reload odds")} say how easily: the city's own balance of freight in and out, times how busy it is now against the average city. Two things follow:`),
      list([
        `<b>Loads into a hard-to-leave city pay more.</b> The shipper there has to tempt a truck into a dead end. The effect on the rate runs from ${pct(rlo - 1)} to +${pct(rhi - 1)}, and a load into a city trucks can hardly leave also carries part of the empty run out on top.`,
        `<b>Your ${term("break-even")} counts the run out.</b> A load into a quiet city carries the empty miles you'll likely drive to the next load. A load that looks rich can be ordinary once that's counted (${link("reload-odds")}).`,
      ]),
      table(["Reload odds", "Rate into the city", "Empty miles a truck expects after"], reloadRows, `At even odds and better. Below even, the expected run after also leans toward the run to the nearest busier market, up to ${mi(dhi)}.`),
      p(`Read the table the right way round. A city where trucks reload easily pays a little <i>less</i> to get into, because everyone wants to go there; the saving shows up after, in the short run to the next load. A city nobody leaves pays more to get into, and charges you for it on the way out.`),
      p(`So a rate alone never tells you much. Look at the profit the card shows, which already counts the run after, and at the city the load ends in.`),

      h2("The season", "season"),
      p(`Each city's freight swings through the year, by trailer. A strong month lifts the posted rates and the number of loads together: the rate by ${num(s.rateGain, 1)} times the swing, the loads by ${num(s.volumeGain, 1)} times. The last weeks of December are quiet everywhere. ${link("play-the-seasons")} reads the calendar in detail; for reading a market today, know which way the city's season is heading over the days your truck will take to get there and back.`),

      h2("Who else is coming", "crowding"),
      p(`Your own trucks are part of the count. Send three idle trucks to one city and its ratio falls, its rates soften, and its shippers lean toward carriers based nearby. Other owners read the same screen you do; a city that tops the list at noon may have a dozen trucks heading for it by evening.`),
      p(`Two ways to read this:`),
      list([
        `<b>Watch the move, not the level.</b> A city <b>Heating up</b> is getting tighter; one at the top that's already <b>Cooling</b> is filling up.`,
        `<b>Spread your fleet.</b> Two trucks in two good cities usually beat two trucks in the best one.`,
      ]),
      p(`Where trucks pile up, shippers also hold more of their freight for local carriers for the first round: a carrier based within ${mi(radius)} sees it first (${link("contracts-or-spot")}).`),

      h3("Local first", "local-first"),
      p(`A load held for local carriers is held for ${num(lev.localRounds)} round; after that it's open to all. Local means based within ${mi(radius)} of the city${cfg.leverage.unreliableDays > 0 ? `, and not lately passed over for turning down a shipper's tenders, which costs local standing for ${num(cfg.leverage.unreliableDays)} days` : ""}. ${lev.localHoldHandBids ? `A visitor's bid by hand on a held load, placed in the hold's last round, waits for the round where the load opens to everyone.` : ""} So in a crowded city, being based there is worth something; in a tight one, it hardly matters.`),

      h2("Who posts the loads", "who-posts"),
      humansOnly
        ? p(`In a world of people's companies the freight comes from the shippers the game runs, posted straight on the board${cfg.freight.npcBrokerOnlyShare > 0 ? `, or tendered first to a person's brokerage where one takes it` : ""}, and from facilities people own. Every truck counted against it is a person's${cfg.population.humansOnly.standIns > 0 ? ` (or, in a test world, a stand-in's)` : ""}.`)
        : p(`The freight comes from the shippers the game runs, from facilities people own, and from brokers. About ${pct(cfg.freight.npcBrokerOnlyShare)} of the shippers' loads go first to a broker's desk, and appear on the board under the broker's name.`),
      ft.enabled
        ? p(`How much freight the shippers post follows the trucks at work in the world. The target is ${num(ft.perTruckDay, 1)} loads a day for each truck counted, swung ${pct(ft.cycleAmp)} either way over a ${num(ft.cycleDays)}-day cycle but never past ${num(ft.band[1], 2)}, so it runs from ${num(ftLo, 2)} to ${num(ftHi, 2)}. The shippers move toward it slowly, by roughly ${pct(ft.growthCapPerMonth)} a month at most, and however few trucks there are, they post at least about ${num(ft.minLoadsDay)} loads a day across the open cities before the seasons. More trucks working means more freight, but not at once.${baseMoves ? ` The background count of trucks moves with it, so freight that grows this way doesn't lift a city's rates by itself; the cycle's swing still does.` : ""}`)
        : "",
      om.enabled
        ? p(`Not every city is open. The world opens with ${om.start.length} cities, ${om.start.map((id) => hubs.find((h) => h.id === id)?.name ?? id).join(", ")}; a closed city posts no shipper freight, receives none, and takes no new company. When the open cities average more than ${mapTrucksSaid(cfg, "trucks at work")} over ${num(om.windowDays)} days, the nearest closed city by road opens, and its loads arrive at once.`)
        : "",

      h2("Putting it together", "together"),
      steps([
        `<b>Start from the truck.</b> Where will it be free, and when? That's the market you're reading, and the next one after.`,
        `<b>Check the ratio for its trailer</b>, and whether it's heating up or cooling.`,
        `<b>Look past the load to its end.</b> Is that city one a truck gets out of easily? The card's profit already counts it.`,
        `<b>Check the season</b> over the days ahead.`,
        `<b>Count who's going.</b> Your own trucks first.`,
      ]),
      julia(`The best market on the list is the one everyone else is reading too. I usually like the second-best one with nobody on the road to it.`),

      inLanes({ screen: "Rates", control: "Where the money is, On the move, Every market" }, [
        p(`<b>Rates</b> reads every market for your truck's trailer from where it is free. <b>Where the money is</b> ranks cities by about how much a day a truck makes there, with the rate, the loads a truck and the loads posted. <b>On the move</b> lists the cities <b>Heating up</b> and <b>Cooling</b>: loads a truck last round against the week before. <b>Every market</b> lists them all.`),
        p(`On the map, the Markets view colours each city the same way, and a city's card shows its figures and <b>The year</b>, its season month by month.`),
      ]),
      h3("A worked reading", "a-worked-reading"),
      p(`Two cities a similar drive away. One reads ${num(cfg.bookNow.openAtRatio[2]![0], 1)} loads a truck and is Cooling; the other reads ${num(cfg.bookNow.openAtRatio[1]![0], 1)} and is Heating up. The first is better today: its rates run higher, and its Book now opens at ${pct(cfg.bookNow.openAtRatio[2]![1])} of a higher reference, against ${pct(cfg.bookNow.openAtRatio[1]![1])} in the second. But trucks are arriving there, and the second is getting tighter. If your truck arrives tomorrow, the gap may well have closed by then. Neither figure decides alone; the direction and your arrival time do.`),
      h3("A morning's reading", "a-mornings-reading"),
      steps([
        `Open <b>Rates</b> with the truck that frees up next. Note the top three cities in <b>Where the money is</b> and how far each is.`,
        `Check <b>On the move</b>. Strike any of the three that is Cooling; note any city Heating up within reach.`,
        `Open each survivor's card on the map. Look at <b>The year</b>: is this month strong, and the next?`,
        `Back on the Loads tab, read the loads that end in those cities. The profit already counts the run out; the city you end in decides tomorrow.`,
        `Check where your other trucks are headed. Don't send two to the same place without a reason.`,
      ]),
      p(`A few minutes, and the dispatcher's next round runs inside a plan of yours.`),
      h2("Common mistakes"),
      list([
        `Chasing the top city from far away. By the time you arrive the ratio has moved, and the empty miles are yours.`,
        `Reading the rate and not the profit. The profit counts the run out; the rate doesn't.`,
        `Reading the wrong trailer's market.`,
        `Sending the whole fleet to one city. Your trucks are part of the count.`,
      ]),
      h2("Read next"),
      p(`${link("reading-the-market")} for the screens in detail; ${link("how-rates-are-set")} for the arithmetic; ${link("play-the-seasons")}; ${link("price-a-bid")}.`),
    ],
  });
};
