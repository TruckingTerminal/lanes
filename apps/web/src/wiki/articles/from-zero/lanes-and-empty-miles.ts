import type { EconomyConfig } from "@lanes/config";
import { article, bars, enginePay, example, fd, flow, fromGuide, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, term } from "../../kit.js";

/** Z6. Lanes, deadhead, headhaul and backhaul, markets out of balance, the load-to-truck ratio; and reload odds in LANES. */
export default (cfg: EconomyConfig) => {
  const r = cfg.rates;
  const b = cfg.board;
  const ops = cfg.equipmentOps;
  const t = cfg.tractors.workhorse;
  const diesel = cfg.fuel.baseFd;
  // A mile's running cost on a new owned Workhorse and dry van at base fuel (as in what-a-truck-costs).
  const wage = cfg.labor.owner.driverPayPerMile;
  const maint = t.maintPerMile + cfg.trailers.van.maintPerMile;
  const repairs = (cfg.breakdowns.per1000MiNew * t.breakdownMult * (cfg.breakdowns.repairFd[0] + cfg.breakdowns.repairFd[1])) / 2 / 1000;
  const loadedMile = (diesel * (ops.enabled ? ops.loadedFuelMult : 1)) / t.mpg + wage + maint + repairs + (cfg.insurance.baseAnnualPerTruck * cfg.insurance.rating.none) / cfg.insurance.loadedMilesPerYear;
  const emptyMile = (diesel * (ops.enabled ? ops.emptyFuelMult : 1)) / t.mpg + wage + maint + repairs;
  const dayMi = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  // Two loads out of the same balanced market, the same length: one into a market trucks pile up in, one into a busy one.
  const MI = 600;
  const reloadMult = (odds: number) => Math.min(r.reloadClamp[1], Math.max(r.reloadClamp[0], Math.pow(odds, -r.reloadExponent)));
  const exitPerMile = (dh: number) => (r.exitDeadheadShare * r.deadheadFdPerMile * (r.exitDeadheadMaxShareOfMiles === null ? dh : Math.min(dh, r.exitDeadheadMaxShareOfMiles * MI))) / MI;
  const POOR = 0.6;
  const GOOD = 1.5;
  const OUT = 300; // the drive out of the poor market to the nearest busy one, in this example
  const afterGood = Math.min(b.reloadDeadheadClamp[1], Math.max(b.reloadDeadheadClamp[0], b.reloadDeadheadMi / GOOD));
  // The empty run the game expects after A (freight.ts expectedReloadDeadheadMi): the short hop at its odds, blended with
  // the way out by how stuck the market is; the exit charge reads that, not the whole drive out.
  const stuckA = Math.min(1, Math.max(0, 1 - POOR));
  const localA = b.reloadDeadheadMi / POOR;
  const expectedA = Math.min(b.reloadDeadheadClamp[1], Math.max(b.reloadDeadheadClamp[0], (1 - stuckA) * localA + stuckA * Math.max(localA, OUT)));
  // Each load as the engine prices it in a new world (kit.ts enginePay: the dials at their start), out of an even market;
  // the exit charge is added after the dials, as freight.ts refRate adds it.
  const rateA = enginePay(cfg).board({ miles: MI, reload: reloadMult(POOR) }).ref + exitPerMile(expectedA);
  const rateB = enginePay(cfg).board({ miles: MI, reload: reloadMult(GOOD) }).ref + exitPerMile(afterGood);
  const keptA = MI * rateA - MI * loadedMile - OUT * emptyMile;
  const keptB = MI * rateB - MI * loadedMile - afterGood * emptyMile;
  const daysA = (MI + OUT) / dayMi;
  const daysB = (MI + afterGood) / dayMi;
  const perDayA = keptA / daysA;
  const perDayB = keptB / daysB;
  return article({
    id: "lanes-and-empty-miles",
    section: "from-zero",
    title: "Lanes and empty miles",
    summary: "Lanes, deadhead, headhaul and backhaul, markets out of balance and the load-to-truck ratio: why where a load ends matters as much as what it pays.",
    level: "basics",
    body: [
      p(`Once a truck delivers its load, it's sitting somewhere empty, and it needs another one. Whether that somewhere is a busy city full of freight or a quiet one full of idle trucks decides what the next day looks like. Trucking people say a load's destination is half its price. This article is about that half.`),
      fromZero(
        [
          p(`Picture a taxi driver who takes a fare to the airport. Getting there pays well. But there's a long line of taxis waiting for fares back into town, so the driver either waits an hour or drives back empty. A smart driver knows this, and so does the fare: airport runs cost a little extra for exactly that reason.`),
        ],
        "The airport run",
      ),
      h2("Lanes"),
      p(`A ${term("lane")} is a route between two markets, one way: Dallas to Atlanta is one lane, Atlanta to Dallas another, and they don't pay the same. Carriers and shippers talk in lanes because freight flows in lanes: the same factories ship to the same stores week after week.`),
      p(`In LANES, every load runs on a lane between two markets on the map, over the real roads. A load can start or end in a smaller town that belongs to a market, so your truck might drive right past the city itself.`),
      h2("Deadhead: the empty miles"),
      p(`${term("deadhead", "Deadhead")} is driving with no load: to the next pickup, or home, or out of a dead market. ${term("empty-miles", "Empty miles")} burn fuel, wear the truck and use the driver's hours, and nobody pays for them. Every carrier has them. The good ones have fewer.`),
      p(`With a new Workhorse in LANES, an empty mile costs about ${perMile(emptyMile)}: fuel${ops.enabled ? " (a little less than loaded)" : ""}, your draw, maintenance and expected repairs. The board shows how many empty miles every load is from your truck, and counts them in its ${term("break-even")}.`),
      h2("Headhaul and backhaul"),
      p(`Some places make more than they buy: farm country at harvest, factory towns, ports. Others buy far more than they make: big cities, and whole states full of people and stores. Freight flows from the first kind to the second, and trucks pile up in the second with little to haul back out.`),
      list([
        `The ${term("headhaul")} is the trip into a market that takes in more than it ships. Shippers there compete for trucks, so it pays well.`,
        `The ${term("backhaul")} is the trip out. Trucks are plentiful and loads are few, so it pays poorly, and sometimes there's none.`,
      ]),
      p(`Florida is the classic case. It's full of people and stores, and outside its produce season it doesn't send much north. A load into Florida pays well partly because everyone knows the truck may have to come back out empty or cheap.`),
      p(`So carriers take the backhaul even when it barely pays, and sometimes when it pays less than the trip costs on paper. The alternatives are worse: a truck that waits days earns nothing, and a truck that drives out empty pays for every mile itself. A cheap load out at least pays for part of the road, and it ends where the next good load is. In LANES, the Reload word tells you how easily a truck finds its next load in a market. If that word is worse where a load ends than where it starts, the load is marked <b>Headhaul</b>. If it's better, the load is marked <b>Backhaul</b> (${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")}).`),
      flow(
        [
          { label: "Busy market", sub: "ships plenty" },
          { label: "Consumer market", sub: "trucks pile up", tone: "warn", via: "headhaul: pays well" },
          { label: "Back out", sub: "cheap, or empty", tone: "bad", via: "backhaul" },
        ],
        { caption: "The round trip a consumer market makes: the money is all on the way in." },
      ),
      h2("Markets out of balance"),
      p(`The balance shows up in the ${term("load-to-truck-ratio", "load-to-truck ratio")}, which compares the loads posted with the trucks nearby looking for them. A high ratio means a truck reloads fast. A low one means it waits, or leaves. Ratios move with the seasons, the week and the weather, so a market that's dead in September can be the best place to be in May.`),
      h3("Reload odds in LANES"),
      p(`Every load shows its destination's ${term("reload-odds", "reload odds")}: how easily a truck with that type of trailer finds its next load there. They're based on how the market's freight in and out balances, and on how tight it's been lately compared with the national average, smoothed over about a week. They affect what you see in three ways:`),
      list([
        `<b>The empty run after.</b> The board works out how far you'll probably drive empty after delivery: about ${mi(b.reloadDeadheadMi)} ÷ the odds, kept between ${mi(b.reloadDeadheadClamp[0])} and ${mi(b.reloadDeadheadClamp[1])}. Where trucks really get stuck, it also counts part of the way out to a busier market. Your break-even includes it.`,
        `<b>The rate.</b> Freight into a market with poor odds pays more, and freight into one with good odds pays a little less. The rate is multiplied by the odds to the power −${num(r.reloadExponent, 2)}, kept between ×${num(r.reloadClamp[0], 2)} and ×${num(r.reloadClamp[1], 2)}.`,
        `<b>The exit charge.</b> On top of that, a load into a hard market pays for ${pct(r.exitDeadheadShare)} of the expected empty run out, at ${perMile(r.deadheadFdPerMile)}${r.exitDeadheadMaxShareOfMiles !== null ? `, counting at most ${pct(r.exitDeadheadMaxShareOfMiles)} of the load's own miles` : ""}.`,
      ]),
      p(`Where trucks pile up, shippers also hold the cards. For one round, they offer a share of their loads only to carriers based nearby, so a visiting truck in a crowded market sees even fewer loads than the ratio suggests (${link("contracts-and-tenders", "contracts and tenders")}).`),
      example({
        title: `Two ${mi(MI)} loads out of the same market`,
        lines: [
          { say: `<b>A</b>, into a market with reload odds of ${num(POOR, 1)}: ${perMile(rateA)}`, fig: fd(MI * rateA) },
          { say: `A's costs: ${mi(MI)} loaded, then say ${mi(OUT)} empty to the nearest busy market`, fig: fd(MI * loadedMile + OUT * emptyMile), op: "−" },
          { say: `<b>A</b> leaves`, fig: fd(keptA), op: "=" },
          { say: `<b>B</b>, into a market with odds of ${num(GOOD, 1)}: ${perMile(rateB)}`, fig: fd(MI * rateB) },
          { say: `B's costs: ${mi(MI)} loaded, then about ${mi(afterGood)} to its next pickup`, fig: fd(MI * loadedMile + afterGood * emptyMile), op: "−" },
          { say: `<b>B</b> leaves`, fig: fd(keptB), op: "=" },
        ],
        note: `At about ${mi(dayMi)} of driving a day, A takes ${num(daysA, 1)} days to finish and reload, and B takes ${num(daysB, 1)}. That leaves you ${fd(perDayA)} per driving day with A and ${fd(perDayB)} with B. ${perDayB > perDayA ? `A pays more on paper, but B pays more for your time.` : `Here, the shipper's extra pay more than covers A's way out.`} Both trucks start right at the pickup, in an even market in a new world, with fuel at its base price and average seasons.`,
      }),
      bars(
        [
          { label: "A, per day", value: perDayA, tone: perDayA >= perDayB ? "good" : "warn", text: fd(perDayA) },
          { label: "B, per day", value: perDayB, tone: perDayB > perDayA ? "good" : "warn", text: fd(perDayB) },
        ],
        { caption: "What each load leaves you for each day of driving it takes." },
      ),
      h2("Empty miles before the load"),
      p(`The empty miles to a pickup cost you twice in LANES. They cost fuel and hours, just like anywhere else. They also count against your bid: when a round clears, each bid is scored ${pct(b.scoreWeights.price)} on price, ${pct(b.scoreWeights.reputation)} on reputation and ${pct(b.scoreWeights.deadhead)} on the empty miles to the pickup. Zero empty miles is best. At ${mi(b.deadheadScaleMi)} that part of your score is zero, and beyond that it counts against you. Shippers prefer a truck that's close, because a close truck shows up.`),
      h3("Triangles"),
      p(`Real dispatchers beat the backhaul problem with triangles: instead of out and back on one lane, they chain three loads around a loop, each into a market that ships to the next. Into the consumer market, out to a busy neighbor, back toward home. The same idea works in LANES: before booking a load into a quiet market, look at what leaves the markets around it.`),
      inLanes({ screen: "Loads tab", control: "a load's sheet" }, [
        list([`<b>Empty miles</b> from your truck to the pickup`, `The destination's <b>reload odds</b>, and the empty run after it that break-even counts`, `<b>Break-even</b>, with both empty runs in it`]),
        p(`More › Rates and the map's Markets view show which markets are tight and which are swamped, by trailer.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Ask where the truck will be tomorrow.</b> A load is a ride to your next load. Pick the ride as well as the fare.`,
        `<b>Rich loads into dead ends are paying you for the way out.</b> That can be a fine deal, but the way out uses your driver's hours, not just fuel.`,
        `<b>Chain loads.</b> A cheap load into a busy market can set up two good ones after it.`,
        `<b>Take a cheap load out.</b> If you're stuck in a quiet town, a backhaul below your break-even can still beat both waiting and driving out empty. Count the cash and the days.`,
      ]),
      h2("Common mistakes"),
      list([
        `Judging a load by its rate per mile alone and ending the week stuck in a swamped market.`,
        `Driving a long way empty for a load that pays only a little more than one close by.`,
        `Forgetting seasons: a market's odds today aren't its odds next month.`,
      ]),
      julia(`I've watched a lot of drivers take the rich load into the quiet town and then sit there looking at the sunset. Lovely sunset. Expensive.`),
      h2("How LANES puts it"),
      p(`This is the same page you'll find in the in-game Guide:`),
      fromGuide(cfg, "reload").html,
      h2("In LANES"),
      list([
        `<b>Kept:</b> lanes one way at a time, deadhead as a pure cost, headhaul and backhaul, markets out of balance, loads into dead ends paying for the way out, cheap backhauls taken to get a truck back to busy freight, shippers favoring local carriers where trucks pile up.`,
        `<b>Simplified:</b> reload odds are worked out for you and shown on every load with a word, the headhaul and backhaul marks compare the Reload words of the load's two towns, and the market's balance is one figure per trailer type.`,
        `<b>Read next:</b> ${link("hours-of-service", "hours of service")}, then ${link("reload-odds", "reload odds")} and ${link("headhauls-and-backhauls", "the way out of a slow town")} for the details in the game.`,
      ]),
    ],
  });
};
