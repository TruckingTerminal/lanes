import type { EconomyConfig } from "@lanes/config";
import { loadsWord, localFigures } from "../../../localfreight.js";
import { mapTrucksSaid, standInsSaid } from "../../../copy.js";
import { balanceDialHeld, baselineFollows, lostFreightLifts, ratioEnd } from "../../../rateset.js";
import { article, bars, enginePay, example, flow, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, term } from "../../kit.js";

/** M8: How rates are set: the reference rate and everything that moves it. Engine: freight.ts generateRoundFreight. */
export default (cfg: EconomyConfig) => {
  const r = cfg.rates;
  const win = cfg.windows;
  const windowsOn = win.enabled === true;
  // The ratio's exponent and its top: windows.* while delivery windows run (freight.ts), rates.* otherwise.
  const ex = windowsOn ? win.ratioExponent : r.ratioExponent;
  const lo = r.ratioClamp[0];
  const hi = windowsOn ? (win.ratioClampTop ?? r.ratioClamp[1]) : r.ratioClamp[1];
  const f = cfg.freight;
  const humansOnly = cfg.population.humansOnly?.enabled === true;
  const openMap = f.openMap?.enabled === true;
  const working = f.workingTrucks?.enabled === true;
  const follow = f.followTrucks?.enabled === true;
  const byCity = localFigures(cfg);
  // Whether lost freight still counts in the ratio (windows.lostMemoryWeight), and whether the baseline of trucks moves
  // with the freight posted (freight.followTrucks.capacityFollows).
  const lostLifts = lostFreightLifts(cfg);
  const baseMoves = baselineFollows(cfg);

  // The worked example's lane and market: illustrations, not game figures.
  const miles = 500;
  const ratioTight = 2;
  const ratioLoose = 0.6;
  const swing = 0.04; // the seasonal map a little above the year's average
  const destOdds = 0.8; // reload odds at the destination
  const exitMi = 250; // the nearest better market out of the destination
  const base = r.baseRatePerMile + r.shortHaulBonus / miles;
  const tightF = Math.max(lo, Math.min(hi, ratioTight)) ** ex;
  const seasonF = Math.max(r.seasons.rateClamp[0], Math.min(r.seasons.rateClamp[1], 1 + r.seasons.rateGain * swing));
  const reloadF = Math.max(r.reloadClamp[0], Math.min(r.reloadClamp[1], destOdds ** -r.reloadExponent));
  const local = cfg.board.reloadDeadheadMi / destOdds;
  const stuck = Math.max(0, Math.min(1, 1 - destOdds));
  const expectedDh = Math.max(cfg.board.reloadDeadheadClamp[0], Math.min(cfg.board.reloadDeadheadClamp[1], (1 - stuck) * local + stuck * Math.max(local, exitMi)));
  const exitCap = r.exitDeadheadMaxShareOfMiles;
  const exitPerMile = (r.exitDeadheadShare * r.deadheadFdPerMile * (exitCap === null ? expectedDh : Math.min(expectedDh, exitCap * miles))) / miles;
  // The lane as the engine prices it in a new world (kit.ts enginePay): the dials at their start, the way out added after.
  const pay = enginePay(cfg);
  const tight = pay.board({ miles, ratio: ratioTight, season: seasonF, reload: reloadF, exit: exitPerMile });
  const beforeDials = tight.base;
  const linehaul = beforeDials * pay.level;
  const ref = tight.ref;
  const ceiling = tight.ceiling;
  const bookNowTight = tight.bookNow;
  const loose = pay.board({ miles, ratio: ratioLoose, season: seasonF, reload: reloadF, exit: exitPerMile }).ref;
  // The ratio's pull on the rate, at readings from the floor to the top.
  const readings = [lo, 1, 2, 4, hi].filter((x, i, a) => x >= lo && x <= hi && a.indexOf(x) === i);
  const eqs = (["van", "reefer", "flatbed"] as const).map((e) => ({ e, prem: r.equipmentPremium[e] }));
  const eqName = { van: "Dry van", reefer: "Reefer", flatbed: "Flatbed" } as const;
  const remoteAt100 = Math.min(r.remotePremiumCap, r.remotePremiumPer100Mi);
  const remoteFar = r.remotePremiumCap / r.remotePremiumPer100Mi;
  // The economy's dials on the linehaul (freight.ts rf): the reserve's (reserveFactor, at most its clamp's top), the balance
  // dial (step.ts; with the emission cap on it never rises from its start, or holds there, emission.ts dialMayMoveTo) and
  // the cap's rate lever (at most multRange's top). Their product's highest reading.
  const tok = cfg.token;
  const rs = tok.circular.rateStabilizer;
  const reserveTop = tok.circular.enabled ? tok.circular.reserveFactor.clamp[1] : 1;
  const balanceTop = tok.circular.enabled && rs.enabled ? (tok.emission.enabled ? Math.min(rs.start, rs.range[1]) : rs.range[1]) : 1;
  const capTop = tok.emission.enabled ? tok.emission.multRange[1] : 1;
  const dialTop = reserveTop * balanceTop * capTop;
  const held = balanceDialHeld(cfg);
  // freight.followTrucks: its daily caps compounded over a game month (followTrucks.ts).
  const dpm = cfg.time.daysPerMonth;
  const followUp = (1 + f.followTrucks.growthCapPerMonth / dpm) ** dpm - 1;
  const followDown = 1 - (1 - f.followTrucks.fallCapPerMonth / dpm) ** dpm;

  return article({
    id: "how-rates-are-set",
    section: "market",
    title: "How rates are set",
    summary: "The reference rate behind every load: the lane, how many loads there are for each truck, the trailer, the season, where the load ends up, and the ceiling over it all.",
    level: "game",
    body: [
      p(`Every load a shipper posts in LANES starts from one number, its ${term("reference-rate", "reference rate")}. That's what the lane pays per mile right now. The posted price, the ${term("ceiling")}, a broker's contract and the rate the board compares its figures against are all built from it. Once you learn what moves it, the board stops looking random.`),
      fromZero(
        [
          p(`In real trucking, there's no price list. A ${term("rate-per-mile")} gets worked out load by load between whoever has freight and whoever has a truck. What mostly decides it is supply and demand in the place where the load starts: how many loads are looking for trucks, compared with how many trucks are looking for loads. Freight people watch that as the ${term("load-to-truck-ratio")}.`),
          p(`The usual adjustments go on top of that. Refrigerated and open-deck freight pays more than a plain box trailer. Some seasons are busy. A load into a place where trucks pile up pays extra, because the truck will probably have to run empty to get out. The cost of fuel is passed through as a ${term("fsc", "fuel surcharge")}, and sometimes tolls are too.`),
        ],
        "What sets a freight rate",
      ),
      h2("The reference rate, piece by piece"),
      p(`Each board round (there are ${num(cfg.time.boardRoundHours.length)} a game day), the game prices every lane out of every market, for each trailer type, the same way:`),
      flow(
        [
          { label: "The lane", sub: "base + short-haul bonus" },
          { label: "× the market", sub: "loads per truck", via: "" },
          { label: "× trailer, season", sub: "and where it ends", via: "" },
          { label: "+ pass-throughs", sub: "fuel, tolls, climbs, risk", via: "" },
          { label: "Reference rate", tone: "accent", via: "=" },
        ],
        { caption: "The reference rate, in the order the game builds it." },
      ),
      steps([
        `<b>The lane.</b> Every lane starts at ${perMile(r.baseRatePerMile)} plus a short-haul bonus of ${num(r.shortHaulBonus)} FD spread over its miles. On a ${mi(miles)} lane, that comes to ${perMile(base)}. On a short hop, the bonus adds a lot more per mile. That's how it works in real life too, because a short load still has to be loaded and unloaded.`,
        `<b>The market.</b> The game multiplies that by the load-to-truck ratio at the origin, raised to the power ${num(ex, 2)}. This is the biggest mover, and there's more about it below.`,
        `<b>The trailer.</b> ${eqs.map((x) => `${eqName[x.e]} ×${num(x.prem, 2)}`).join(", ")}.`,
        `<b>The season.</b> Each market has its own year, so the season is a factor between ×${num(r.seasons.rateClamp[0], 2)} and ×${num(r.seasons.rateClamp[1], 2)} (${link("seasons", "Seasons")}).`,
        `<b>Where it ends.</b> A load into a market that trucks have trouble leaving pays more. A load into a market that's hungry for trucks pays a little less. That comes from the destination's ${term("reload-odds", "reload odds")}, turned into a factor between ×${num(r.reloadClamp[0], 2)} and ×${num(r.reloadClamp[1], 2)}.`,
        `<b>The way out.</b> After it delivers, a truck can expect to run some empty miles to its next load. The rate covers ${pct(r.exitDeadheadShare)} of them at ${perMile(r.deadheadFdPerMile)}${exitCap === null ? "" : `, counting at most ${pct(exitCap)} of the load's own miles`}. That's added on top, spread over the loaded miles.`,
        `<b>Pass-throughs.</b> Next come the lane's tolls, the fuel for its climbs where the road goes over mountains, a small premium where cargo goes missing more often, and the fuel surcharge (${link("fuel", "Fuel")}).`,
        `<b>The economy's dials.</b> The whole linehaul part (the pay for the haul itself) is also multiplied by a few slow, published dials that keep the game's money supply in balance.${dialTop < 1 ? ` Together, they never go above ×${num(dialTop, 2)}.` : ""}${held ? ` One of them, the balance dial, is held level, so it doesn't move pay.` : ""} ${link("the-open-economy", "The open economy")} explains them.`,
      ]),
      julia(`Notice what's missing: your costs. The market doesn't care what your truck burns. It pays what freight is worth today, and your job is to know whether that's enough.`),
      h2("Loads per truck: the big one"),
      p(`For each market and each trailer type, the game counts the open loads that are ready to go today within ${mi(cfg.map.nearbyRadiusMi)} of it. ${byCity ? `This round's new loads all count. Loads left over from earlier rounds count only as far as the trucks working there call for freight, so in a quiet city they barely count. ` : ""}Then it divides them by the trucks that could take them. The truck count starts with a baseline that every market has, sized to the market${byCity ? " and scaled with the freight it posts" : baseMoves ? " and scaled with the freight the trucks at work bring" : ""}. The companies' trucks sitting idle there are added to it.${working ? ` An idle truck counts by how much it has worked lately. If it has a load in hand, it counts as a full truck. If it doesn't, it counts as a share of a truck: the loaded miles it delivered over the last ${num(f.workingTrucks.days)} days, divided by ${mi(f.workingTrucks.barMiles)}, and never more than one. If it delivered nothing in that time, it adds nothing to the count.` : ""}`),
      p(`${lostLifts ? `Freight that went unhauled lately counts too. A load that's lost when its pickup closes stays in the count as if it were still open, fading by half every ${num(win.lostMemoryHalfLifeDays)} days. So a market that has been losing freight reads as short of trucks, and its next loads post higher. ` : windowsOn ? `A load counts only while it's on the board. One that's lost when its pickup closes stops counting once it's gone. ${byCity ? `Pay follows the new loads and the trucks free near the city right now. ` : `Pay follows the loads waiting and the trucks free near the city right now. `}` : ""}${byCity ? `Where few trucks work, the game keeps the reading near its normal level, so one idle truck or a few loads don't swing the pay. ` : ""}The reading is held between ${ratioEnd(lo)} and ${ratioEnd(hi)} loads per truck.`),
      p(`The rate moves with the ratio to the power ${num(ex, 2)}, so it moves less than the ratio does. Twice the loads per truck adds about ${pct(2 ** ex - 1)} to the rate. It doesn't double it:`),
      bars(
        readings.map((x) => ({ label: `${num(x, 1)} loads per truck`, value: x ** ex, tone: x === 1 ? ("accent" as const) : x > 1 ? ("good" as const) : ("warn" as const), text: `×${num(x ** ex, 2)}` })),
        { caption: "What the ratio multiplies the rate by, from the lowest reading to the highest." },
      ),
      h3(humansOnly ? "Who adds trucks to the count" : "Whose trucks those are"),
      p(
        humansOnly
          ? `Every company in the shared world belongs to a person. ${baseMoves ? "The baseline isn't anybody's trucks. It grows and shrinks with the freight " + (byCity ? "that market posts. So" : "posted for all the trucks at work, wherever they are. So") : "The baseline doesn't change with who's playing, so"} the companies' trucks in the count all belong to players. A private test world has ${standInsSaid(cfg, "one-truck stand-in carriers run by the computer")}. They share the map with you and count like anyone else.`
          : `The companies' trucks in the count belong to everyone: you, other players, and the carriers the computer runs. A market where a lot of trucks sit idle reads loose, no matter who owns them.`,
      ),
      h2("The trailer, the season and the destination"),
      p(`The trailer premium is fixed. Seasons and destinations move, and they stack. Say a reefer load leaves a market in its peak season and goes to a market trucks can't get out of. It can pay well above a van load over the same miles.`),
      p(`The destination factor works both ways. Where trucks reload easily, the shipper pays a bit less, because the carrier's next load is waiting. Where they don't, the shipper pays more, and the separate "way out" charge adds a share of the expected empty run on top. Both are based on the destination's reload odds, which ${link("reload-odds", "Reload odds")} explains.`),
      h2("From the reference to the posted price"),
      list([
        `<b>The ceiling.</b> A shipper posting its own load will pay at most ${pct(r.npcCeilingMarkup - 1)} over the reference.`,
        `<b>A far pickup.</b> A pickup away from the market's hub pays more per mile. It adds ${pct(r.remotePremiumPer100Mi)} for every hundred miles out, up to ${pct(r.remotePremiumCap)}${remoteFar > 0 ? ` (reached at about ${mi(remoteFar * 100)})` : ""}. So a pickup a hundred miles out pays ${pct(remoteAt100)} more.`,
        `<b>Hot and same-day loads</b> pay a premium on top of all of that (${link("hot-loads-and-teams", "Hot loads and teams")}).`,
        `<b>Book now</b> is the price you can take this minute. It opens at a share of the reference rate, and the same ratio sets that share (${link("book-now", "Book now")}).`,
        `<b>A broker's load</b> is priced from the shipper's contract with that broker, which lags behind the market, less the broker's margin (${link("brokers", "Brokers")}).`,
      ]),
      example({
        title: `A ${mi(miles)} dry-van lane out of a tight market`,
        lines: [
          { say: `The lane: ${perMile(r.baseRatePerMile)} + ${num(r.shortHaulBonus)} FD ÷ ${num(miles)} mi`, fig: perMile(base) },
          { say: `${num(ratioTight, 0)} loads per truck at the origin: ${num(ratioTight, 0)} to the power ${num(ex, 2)}`, fig: `×${num(tightF, 3)}`, op: "×" },
          { say: `Season: a seasonal swing of +${pct(swing)}, multiplied by ${num(r.seasons.rateGain, 1)}`, fig: `×${num(seasonF, 3)}`, op: "×" },
          { say: `Destination reload odds ${num(destOdds, 1)}: ${num(destOdds, 1)} to the power −${num(r.reloadExponent, 1)}`, fig: `×${num(reloadF, 3)}`, op: "×" },
          { say: `Before the economy's dials`, fig: perMile(beforeDials), op: "=" },
          { say: `The economy's dials as a new world opens with them`, fig: `×${num(pay.level, 2)}`, op: "×" },
          { say: `Linehaul`, fig: perMile(linehaul), op: "=" },
          { say: `The way out: about ${mi(expectedDh)} expected empty, with ${pct(r.exitDeadheadShare)} of it paid at ${perMile(r.deadheadFdPerMile)}, spread over ${num(miles)} mi`, fig: perMile(exitPerMile), op: "+" },
        ],
        result: { say: "Reference rate", fig: perMile(ref), op: "=" },
        note: `Its ceiling is ${perMile(ceiling)}, and Book now opens at ${perMile(bookNowTight)}. The same lane out of a loose market (${num(ratioLoose, 1)} loads per truck) would have a reference rate of ${perMile(loose)}. The economy's dials are set where a new world opens them.${held ? ` The balance dial is held there. The others move as the world runs${dialTop < 1 ? `, and together they never go above ×${num(dialTop, 2)}` : ""}` : ` They move as the world runs${dialTop < 1 ? `, and they never go above ×${num(dialTop, 2)}` : ""}`}. The example leaves out tolls, climbs, the theft premium and the fuel surcharge, which is nothing while diesel is at its base price. The expected empty run is a blend of two trips: a ${mi(local)} hop to reload (with odds ${num(destOdds, 1)}) and a ${mi(exitMi)} run to a better market, for the ${pct(stuck)} of the time a truck gets stuck.`,
      }),
      h2("What doesn't move it"),
      list([
        `<b>Your costs.</b> A load pays the same to a new truck and an old one.`,
        `<b>The weather.</b> Winter makes northern roads riskier and can close a mountain pass for hours (${link("roads-tolls-weather", "Roads, tolls and weather")}), but it doesn't change what loads pay when they're posted.`,
        `<b>Who you are.</b> The reference rate is the same for every carrier. What your record changes is which loads you can take and, with good ${term("standing")}, which ones you're offered first.`,
      ]),
      h2(openMap || follow ? "How much freight there is" : "Where the loads come from"),
      p(`The rate depends on the ratio, and the ratio depends on how many loads shippers post. How many loads a market posts depends on its size, its trailer mix, whether it ships more than it receives, its season and the country's freight demand (${link("booms-and-busts", "Booms and busts")}).${
        byCity
          ? ` Shippers here also post more in a city when more trucks work there. Every city aims for a small flow of its own, set by its size, and each truck counted there adds about ${num(f.followTrucks.perTruckDay, 1)} loads a day, up to a limit that's also set by size. That figure swings up and down on a ${num(f.followTrucks.cycleDays)}-day cycle. A city's freight moves toward its aim by about ${loadsWord(byCity.stepLoads)} a day at most${byCity.firstDays > 0 ? `, except in the first ${num(byCity.firstDays)} days after its first truck, when it can grow faster` : ""}. The baseline of trucks in the count grows and shrinks along with each city's freight, leaving out the cycle's swing, so a city doesn't pay more just because more trucks work there. The cycle still moves rates. ${link("the-map-opens-city-by-city")} has the figures.`
          : follow
          ? ` Shippers here also post more when more trucks are working. Once a game day, the game sets one national multiplier that aims for about ${num(f.followTrucks.perTruckDay, 1)} loads a day for each working truck. That aim swings up and down on a ${num(f.followTrucks.cycleDays)}-day cycle. The multiplier moves toward it by no more than about ${pct(followUp)} a month up or ${pct(followDown)} a month down. So more trucks at work bring more freight, but slowly.${baseMoves ? " The baseline of trucks in the count grows and shrinks along with it, leaving out the cycle's swing, so freight that grows because more trucks are working doesn't lift rates by itself. The cycle still moves them." : ""}`
          : ""
      }${
        openMap
          ? ` Not every city is open yet. The map opens with ${f.openMap.start.map(hubName).join(", ")}. A closed city doesn't post or receive freight. When the open cities average more than ${mapTrucksSaid(cfg, "trucks")} each for ${num(f.openMap.windowDays)} days, the closed city nearest by road opens, and its loads join the board right away.`
          : ""
      }`),
      inLanes({ screen: "Loads", control: "the load's sheet" }, [
        p(`A load's sheet shows how its posted price compares with the market. To see the ratio for every market at once, open the Rates screen, under More. ${link("reading-the-market", "Reading the market")} shows you how to use it.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `Rates are set where the load starts. A good lane is one out of a tight market, not one into a pretty city.`,
        `Destinations matter twice: once in the rate, and again when your truck has to find its next load there.`,
        `A market goes loose when trucks pile up there.`,
        lostLifts || !windowsOn
          ? `A market that loses freight posts higher next time. Rates respond to unhauled loads within days.`
          : byCity
            ? `A market that has lost freight doesn't post higher for it. Look at the trucks free near it now. They move the pay more than the loads left waiting do.`
            : `A market that has lost freight doesn't post higher for it. Look at the loads waiting there now and the trucks free near them. That's what sets the pay.`,
      ]),
      h2("Common mistakes"),
      list([
        `Reading a high rate into a dead-end market as a good deal. Count the empty miles it takes to get back out (${link("lanes-and-empty-miles", "Lanes and empty miles")}).`,
        `Expecting rates to follow your costs. They follow the board.`,
        `Comparing rates per mile across very different distances. A short hop's rate has the bonus in it, and that alone doesn't make it a better lane.`,
      ]),
      p(`Before this: ${link("how-freight-is-priced", "How freight is priced")} and ${link("load-board", "The load board")}. Next: ${link("reload-odds", "Reload odds")}, ${link("seasons", "Seasons")} and ${link("break-even", "Your break-even")}.`),
    ],
  });
};

/** The opening cities by their hub ids (freight.openMap.start); a name the page knows, or the id. */
function hubName(id: string): string {
  const names: Record<string, string> = { DAL: "Dallas", HOU: "Houston", MEM: "Memphis", ATL: "Atlanta" };
  return names[id] ?? id;
}
