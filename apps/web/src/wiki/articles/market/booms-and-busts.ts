import type { EconomyConfig } from "@lanes/config";
import { loadsWord, localFigures } from "../../../localfreight.js";
import { standInsSaid } from "../../../copy.js";
import { balanceDialHeld } from "../../../rateset.js";
import { article, days, DEMAND_BOOM_AT, DEMAND_SLUMP_AT, enginePay, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, table, term } from "../../kit.js";

// The Market fold's words for the country's freight demand (ui/panels/Company.tsx MarketFold), read from the page's own
// constants (demandwords.ts) since page batch P84.
const BOOM_ABOVE = DEMAND_BOOM_AT;
const SLUMP_UNDER = DEMAND_SLUMP_AT;

/** M11: Booms and busts: the country's freight demand, the published stabilizers, and the population dial. Engine: demand.ts, step.ts monthlyStabilizers, population.ts, followTrucks.ts. */
export default (cfg: EconomyConfig) => {
  const st = cfg.stabilizers;
  const news = cfg.rates.news;
  const br = cfg.brokerRisk;
  const dial = cfg.population.dial;
  const ho = cfg.population.humansOnly;
  const humansOnly = ho?.enabled === true;
  const ft = cfg.freight.followTrucks;
  const follow = ft?.enabled === true;
  const openMap = cfg.freight.openMap?.enabled === true;
  const local = localFigures(cfg);
  const win = cfg.windows;
  const ex = win.enabled ? win.ratioExponent : cfg.rates.ratioExponent;
  const rs = cfg.token.circular.rateStabilizer;
  const rateDial = cfg.token.circular.enabled && rs.enabled;
  // The worked example: a slump and a boom on the demand reading (illustrations).
  const slump = 0.85;
  const boom = 1.15;
  // A day's drive of dry van out of an even market, priced as the engine prices it in a new world (kit.ts enginePay); the
  // demand reading moves the loads posted, and the ratio with them.
  const miles = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const pay = enginePay(cfg);
  const ref = pay.board({ miles }).ref;
  const rateAt = (x: number) => pay.board({ miles, ratio: x }).ref;
  const defaultAt = (x: number) => br.defaultRate * (1 + br.downturnSensitivity * Math.max(0, 1 - x));
  // freight.followTrucks: the target's swing and where its band clips it.
  const followHi = ft.perTruckDay * (1 + ft.cycleAmp);
  const followLo = ft.perTruckDay * (1 - ft.cycleAmp);
  // Its daily caps compounded over a game month (followTrucks.ts: about +28% or -22% at 0.25).
  const dpm = cfg.time.daysPerMonth;
  const followUp = (1 + ft.growthCapPerMonth / dpm) ** dpm - 1;
  const followDown = 1 - (1 - ft.fallCapPerMonth / dpm) ** dpm;
  // The balance dial (step.ts monthlyStabilizers): with the emission cap on it may lower NPC rates and never raise them
  // (dialOneWay) or holds (emission.ts dialMayMoveTo); from the launch, under the supply ceiling, it moves weekly between
  // rateFloor of its launch level and that level (ceiling.ts), so with rateFloor 1 it holds.
  const em = cfg.token.emission;
  const rateOneWay = em.enabled && em.dialOneWay;
  const rateHeld = balanceDialHeld(cfg);
  const sc = cfg.token.supplyCeiling;
  const heldAtLaunch = sc.enabled && sc.rateFloor >= 1;

  return article({
    id: "booms-and-busts",
    section: "market",
    title: "Booms and busts",
    // The last clause follows what keeps trucks and freight in proportion in this world: the population dial
    // (population.dial), else the freight that follows the trucks (freight.followTrucks), else nothing does.
    summary: `How the country's freight demand rises and falls in a slow wave, what moves with it, the published dials that keep the economy in balance, and ${dial.enabled ? "the dial that keeps trucks and freight in proportion" : follow ? "the freight that follows the trucks at work" : "why no dial sets the number of carriers here"}.`,
    level: "game",
    body: [
      p(`Seasons come back at the same time every year. Booms and busts don't follow a calendar. The country's freight demand rises and falls in its own slow wave. It moves in every market at the same time, and every carrier feels it.`),
      fromZero(
        [
          p(`Real trucking runs in a freight cycle. When there's plenty of freight and not enough trucks, rates climb, carriers make money, and new trucks and new companies flood in. Then the extra trucks catch up with the freight, or the economy slows down. Rates fall, and the weakest carriers fail or sell their trucks. The ones that survive are the ones that saved cash in the good years.`),
          p(`Nobody rings a bell at the top. The signs are in the rates and in how full the load boards are.`),
        ],
        "The freight cycle",
      ),
      h2("Freight demand, nationwide", "freight-demand-country-wide"),
      p(`Every world has a ${term("freight-demand", "demand reading")} that starts at a different point on its wave. It moves slowly, and it drifts a little as it goes. The reading multiplies the number of loads every market posts. At 1, demand is normal. At ${num(boom, 2)}, there's ${pct(boom - 1)} more freight everywhere. At ${num(slump, 2)}, there's ${pct(1 - slump)} less.`),
      p(`When fewer loads get posted, there are fewer loads for each truck, and the ${term("load-to-truck-ratio")} is what sets rates (${link("how-rates-are-set", "How rates are set")}). So a slump lowers rates without anyone deciding to, and a boom raises them the same way.`),
      table(
        ["Demand reading", "The page's word", "Loads posted", `A ${mi(miles)} load's reference`],
        [slump, 1, boom].map((x) => [num(x, 2), x > BOOM_ABOVE ? "boom" : x < SLUMP_UNDER ? "slump" : "normal", `×${num(x, 2)}`, perMile(rateAt(x))]),
        `Loads per truck rise and fall with the reading, and the rate moves with them to the power ${num(ex, 2)}. The game calls a reading over ${num(BOOM_ABOVE, 1)} a boom and a reading under ${num(SLUMP_UNDER, 1)} a slump.`,
      ),
      h3("What else moves with it"),
      list([
        `<b>Shippers who don't pay.</b> On a broker's load, the shipper fails to pay the broker about ${pct(br.defaultRate)} of the time in a normal market, and more often in a slump. That share grows ${num(br.downturnSensitivity)} times as fast as the reading falls below 1. At ${num(slump, 2)}, which is ${pct(1 - slump)} under, it's ${pct(defaultAt(slump), 1)}. The broker still owes you, and still pays you (${link("brokers", "Brokers")}).`,
        `<b>The news.</b> The game compares the country's cleared rates (what loads actually went for) over the last ${num(news.shortDays)} days with the ${num(news.longDays)} days before that. If they're at least ${pct(news.boomAt)} higher, the feed says rates are climbing. If they're at least ${pct(-news.slumpAt)} lower, it says they're falling.`,
        `<b>Who survives.</b> Thin boards and low rates show you which companies saved a cushion and which ones didn't (${link("going-broke", "Going broke")}).`,
      ]),
      julia(`I've seen three good years make people forget that bad years exist. Keep a month of costs in the bank. And if you borrow in a boom, borrow like it's already the top.`, "concerned"),
      ...(local
        ? [
            h3("Freight that follows the trucks"),
            p(`In this world, each city's shippers also post more freight when more trucks work there. Once a game day, the game sets how many loads each city aims for. Every city starts from a small flow of its own, set by its size, and each truck counted there adds about ${num(ft.perTruckDay, 1)} loads a day. That figure swings ${pct(ft.cycleAmp)} either way on its own ${num(ft.cycleDays)}-day cycle, and it always stays between ${num(ft.band[0], 2)} and ${num(ft.band[1], 2)} loads per truck per day. That limit cuts off the top of the swing, which would otherwise peak at ${num(followHi, 2)}. The low point is ${num(followLo, 2)}.`),
            p(`A city's size also sets the most it can post. Its freight moves toward its aim by about ${loadsWord(local.stepLoads)} a day at most, up or down${local.firstDays > 0 ? `. The first ${days(local.firstDays)} after a city's first truck are the exception, because its freight can grow faster then` : ""}. So when a lot of trucks join a city, its freight grows over the next days and weeks, and when they leave, it shrinks the same way. Seasons and the demand reading still raise and lower each market on top of that. ${link("the-map-opens-city-by-city")} has the figures.`),
          ]
        : follow
        ? [
            h3("Freight that follows the trucks"),
            p(`In this world, shippers also post more freight when more trucks are working. Once a game day, the game sets one multiplier on the number of loads every market is expected to post. It aims for about ${num(ft.perTruckDay, 1)} loads a day for each working truck. That aim swings ${pct(ft.cycleAmp)} either way on its own ${num(ft.cycleDays)}-day cycle, and it always stays between ${num(ft.band[0], 2)} and ${num(ft.band[1], 2)} loads per truck per day. That limit cuts off the top of the swing, which would otherwise peak at ${num(followHi, 2)}. The low point is ${num(followLo, 2)}.`),
            p(`The multiplier moves toward its aim slowly, by no more than about ${pct(followUp)} a month on the way up or ${pct(followDown)} a month on the way down. It never drops below the level that would post ${num(ft.minLoadsDay)} loads a day across the open cities, before seasons and the other factors. So when a lot of trucks join, freight grows over the next few weeks, and when trucks park, it shrinks the same way. Seasons and the demand reading still raise and lower each market on top of that.${openMap ? ` When a new city opens, it adds its loads right away.` : ""}`),
          ]
        : []),
      h2("The economy's dials"),
      p(`LANES runs on ${term("fd")}. FD comes into the game when shippers pay for freight. It leaves through fees, taxes and the other ways the game takes money out, which are called sinks. Once a game month, the game compares how much came in and how much went out over the last month. Then it nudges a few published dials toward balance:`),
      list([
        `<b>Freight volume.</b> If too little FD is leaving, NPC freight (the loads the game's own shippers post) eases down by up to ${pct(st.volumeStepPerMonth)} a month, within published limits. If too much is leaving, it eases up.`,
        `<b>The diesel rack spread.</b> This dial moves the price of diesel, and it goes in the opposite direction from freight volume. It can move by up to ${pct(st.rackStepPerMonth)} a month, up or down, and it never gets more than ${pct(st.rackSpreadBand)} away from its base (${link("fuel", "Fuel")}).`,
        ...(rateDial
          ? [
              rateHeld
                ? `<b>The balance dial.</b> It could move what shippers pay each month, but it's held level, so it changes nothing. The freight budget below does that job instead.`
                : `<b>The balance dial.</b> NPC rates move${rateOneWay ? " down" : ""} by up to ${pct(rs.stepPerMonth)} a month toward balance, based on the last ${num(rs.windowDays)} days.${rateOneWay ? ` While the freight budget below is in force, this dial never raises them.` : ""}${sc.enabled ? (heldAtLaunch ? ` Once the token launches, the dial stays where it is.` : ` After the token launches, it follows the published supply path instead.`) : ""}`,
            ]
          : []),
        ...(em.enabled
          ? [
              `<b>The freight budget.</b> There's a published monthly budget for what NPC shippers pay carriers. When their spending runs ahead of it, the game trims NPC freight volume first, down to ×${num(em.volRange[0], 2)} at the lowest. After that it trims NPC rates, down to ×${num(em.multRange[0], 2)} at the lowest. The game checks this one every day and moves it by up to ${pct(em.pacing.stepPerDay)} a day.`,
            ]
          : []),
      ]),
      p(`These changes are small, gradual and public. They don't cause booms or busts. They push back when money starts to pile up or drain out. After the token launches, the profit tax moves first, and freight volume and the diesel spread move only once that tax hits a limit. ${link("the-open-economy", "The open economy")} has the details. The Economy screen (More › Economy) shows the balance dial and the money coming in and going out.`),
      ...(humansOnly
        ? [
            h2("The population dial"),
            // population.dial: off in a world of people's companies (live.ts); with it on it acts only on the game's own
            // rule-bot carriers (population.ts dialBot), and the shared world has none.
            p(`Every carrier in the shared world is a person's company, so the number of trucks chasing freight is the number that players run. ${dial.enabled ? `The game's ${term("population-dial", "population dial")} adds or retires carriers the game runs, to keep trucks and freight in proportion, but it has nothing to act on there.` : `The game has a ${term("population-dial", "population dial")} that can add or retire carriers the game runs, to keep trucks and freight in proportion, but it is switched off in this world.`} In a boom, the players decide whether to grow. In a slump, they decide whether to hold on.${follow ? ` What moves instead is the freight: shippers post more when more trucks are working (see above).` : ""} ${dial.enabled ? `A private test world has ${standInsSaid(cfg, "stand-in companies")}. They can wind down in a long glut, which is when the country's loads a day for each truck average under ${num(dial.band[0], 2)} over ${num(dial.windowDays)} days${ho.standInsPerMonth > 0 ? "" : ", but no new ones join"}.` : `A private test world has ${standInsSaid(cfg, "stand-in companies")}. They keep their own books, just like you do, and no dial retires them${ho.standInsPerMonth > 0 ? "" : ", but no new ones join"}.`}`),
          ]
        : [
            h2("The population dial"),
            p(`You should feel the booms and busts. But a world shouldn't drift to the point where a newcomer can't find a load, or a truck can't earn its driver's wage. So the game's ${term("population-dial", "population dial")} watches one national figure: how many NPC loads are posted each day for every truck in service, averaged over ${num(dial.windowDays)} days. ${dial.enabled ? `From day ${num(dial.startDay)} on, the dial does nothing as long as that figure is between ${num(dial.band[0], 2)} and ${num(dial.band[1], 2)}.` : `The dial is off in this world.`}`),
            ...(dial.enabled
              ? [
                  list([
                    `<b>Under the band</b> (too many trucks): a computer-run carrier that goes under retires instead of starting over. Each week, up to ${num(dial.windDownPerWeek)} of the weakest computer-run carriers also wind down.`,
                    `<b>Over the band</b> (too few trucks): up to ${num(dial.entrantsPerWeek)} new computer-run carriers start up each week, each with one leased truck.`,
                  ]),
                  p(`It never touches a player's company, the freight, the rates or anyone's cash. Nobody gets bailed out. Inside the band, the cycle and the seasons can swing the market as much as they like.`),
                ]
              : []),
          ]),
      example({
        title: `A ${mi(miles)} dry-van load from slump to boom`,
        lines: [
          { say: `In a slump, with demand at ${num(slump, 2)}: ${pct(1 - slump)} fewer loads, so fewer loads per truck`, fig: perMile(rateAt(slump)) },
          { say: `In a normal market, with demand at 1`, fig: perMile(ref) },
          { say: `In a boom, with demand at ${num(boom, 2)}`, fig: perMile(rateAt(boom)) },
        ],
        result: { say: "The gap between boom and slump, per mile", fig: perMile(rateAt(boom) - rateAt(slump)), op: "=" },
        note: `On the ${mi(miles)} load, that's a difference of ${fd((rateAt(boom) - rateAt(slump)) * miles)}. And that's before you count the longer wait for each load on the slump's thinner board. The example starts from an even market, at the rate level a new world opens with, and leaves every other part of the rate alone.`,
      }),
      inLanes({ screen: "More › Company", control: "Market" }, [
        p(`"Freight demand, nationwide" shows the reading and the game's word for it. Next to it you'll see yesterday's average rate, diesel, your hub's loads per truck, loads cleared against loads posted, and how many companies are in liquidation. The feed also tells you when rates move sharply.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `Grow with the cash you have, not the cash a boom promises you. The wave turns without warning.`,
        `In a slump, cut your empty miles first. Every market is thin, so the one you're in may be the best you'll find.`,
        `Watch the liquidations. When companies start failing, their trucks leave the market, and rates recover sooner for everyone who's left.`,
      ]),
      h2("Common mistakes"),
      list([
        `Mistaking a season for the cycle, or the other way around. Check the city's year (${link("seasons", "Seasons")}) before you blame the country.`,
        `Signing every contract you can in a slump to lock in work. Contract rates lag behind the market, both on the way down and on the way back up (${link("contracts-and-tenders", "Contracts and tenders")}).`,
        `Waiting for the dials to rescue a market. They move a few percent at a time, and they're aimed at the money supply, not at you.`,
      ]),
      p(`Before this: ${link("seasons-and-cycles", "Seasons and cycles")} and ${link("seasons", "Seasons")}. Next: ${link("fuel", "Fuel")}, ${link("grow-without-going-broke", "Grow without going broke")} and ${link("the-open-economy", "The open economy")}.`),
    ],
  });
};
