import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
import { balanceDialHeld } from "../../../rateset.js";
import { article, DEMAND_BOOM_AT, DEMAND_SLUMP_AT, enginePay, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, table, term } from "../../kit.js";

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
    summary: `The country's freight demand rises and falls on a slow wave: what moves with it, the published dials that keep the economy in balance, and ${dial.enabled ? "the dial that keeps trucks and freight in proportion" : follow ? "the freight that follows the trucks at work" : "why no dial sets the number of carriers here"}.`,
    level: "game",
    body: [
      p(`Seasons come back every year on the calendar. Booms and busts don't keep a calendar. The country's freight demand rises and falls on its own slow wave, every market at once, and every carrier feels it.`),
      fromZero(
        [
          p(`Real trucking runs in a freight cycle. When freight is plentiful and trucks are short, rates climb, carriers make money, and new trucks and new companies flood in. Then the extra trucks catch up with the freight, or the economy slows, rates fall, and the weakest carriers fail or sell their trucks. The survivors are the ones who kept cash through the good years.`),
          p(`Nobody rings a bell at the top. The signs are in the rates and in how full the load boards are.`),
        ],
        "The freight cycle",
      ),
      h2("Freight demand, country-wide"),
      p(`Every world has a ${term("freight-demand", "demand reading")} that starts at a different point on its wave and moves slowly, with a little drift of its own. It multiplies how many loads every market posts. At 1 the country is ordinary; ${num(boom, 2)} means ${pct(boom - 1)} more freight everywhere; ${num(slump, 2)} means ${pct(1 - slump)} less.`),
      p(`Fewer loads mean fewer loads for each truck, and the ${term("load-to-truck-ratio")} sets rates (${link("how-rates-are-set", "How rates are set")}). So a slump lowers rates without anyone deciding to. A boom raises them the same way.`),
      table(
        ["Demand reading", "The page's word", "Loads posted", `A ${mi(miles)} load's reference`],
        [slump, 1, boom].map((x) => [num(x, 2), x > BOOM_ABOVE ? "boom" : x < SLUMP_UNDER ? "slump" : "normal", `×${num(x, 2)}`, perMile(rateAt(x))]),
        `Loads per truck fall and rise with the reading; the rate follows at the power ${num(ex, 2)}. The page calls a reading over ${num(BOOM_ABOVE, 1)} a boom and one under ${num(SLUMP_UNDER, 1)} a slump.`,
      ),
      h3("What else moves with it"),
      list([
        `<b>Shippers who don't pay.</b> On a broker's load, the shipper fails to pay the broker about ${pct(br.defaultRate)} of the time in an ordinary market, and more in a slump: the share grows ${num(br.downturnSensitivity)} times as fast as the reading falls below 1. At ${num(slump, 2)}, ${pct(1 - slump)} under, it's ${pct(defaultAt(slump), 1)}. The broker still owes you, and pays (${link("brokers", "Brokers")}).`,
        `<b>The news.</b> When the country's cleared rates over the last ${num(news.shortDays)} days run ${pct(news.boomAt)} above the ${num(news.longDays)} days before, the feed says rates are climbing; ${pct(-news.slumpAt)} below, falling.`,
        `<b>Who survives.</b> Thin boards and low rates find out which companies kept a cushion (${link("going-broke", "Going broke")}).`,
      ]),
      julia(`I've seen three good years make people forget that bad years exist. Keep a month of costs in the bank, and borrow in a boom like it's the top.`, "concerned"),
      ...(follow
        ? [
            h3("Freight that follows the trucks"),
            p(`Shippers in this world also post in step with the trucks at work. Once a game day the game sets one multiplier on every market's expected loads, aiming at about ${num(ft.perTruckDay, 1)} loads a day for each working truck. That aim swings ${pct(ft.cycleAmp)} either way on a ${num(ft.cycleDays)}-day cycle of its own, held between ${num(ft.band[0], 2)} and ${num(ft.band[1], 2)} loads a truck a day, which clips the top of the swing (${num(followHi, 2)} would be its peak; ${num(followLo, 2)} its low).`),
            p(`The multiplier moves toward its aim slowly: by at most about ${pct(followUp)} a month up or ${pct(followDown)} down, and it never drops below the level that would post ${num(ft.minLoadsDay)} loads a day across the open cities, before seasons and the other factors. So when many trucks join, freight grows over the following weeks; when trucks park, it shrinks the same way. Seasons and the demand reading still lift and lower each market on top.${openMap ? ` A city that opens adds its loads at once.` : ""}`),
          ]
        : []),
      h2("The economy's dials"),
      p(`LANES runs on ${term("fd")}, and FD comes into the game when shippers pay for freight and leaves it through fees, taxes and the other ways the game takes it out, its sinks. Once a game month the game compares the two over the last month and nudges a few published dials toward balance:`),
      list([
        `<b>Freight volume.</b> If too little FD is leaving, NPC freight eases down by up to ${pct(st.volumeStepPerMonth)} a month, within published limits; if too much is leaving, it eases up.`,
        `<b>The diesel rack spread.</b> Diesel moves the other way, by up to ${pct(st.rackStepPerMonth)} a month, never more than ${pct(st.rackSpreadBand)} from its base (${link("fuel", "Fuel")}).`,
        ...(rateDial
          ? [
              rateHeld
                ? `<b>The balance dial.</b> It could move what shippers pay each month, but it's held level, so it changes nothing. The freight budget below does that job instead.`
                : `<b>The balance dial.</b> NPC rates move${rateOneWay ? " down" : ""} by up to ${pct(rs.stepPerMonth)} a month toward balance, read over the last ${num(rs.windowDays)} days${rateOneWay ? `; while the freight budget below is in force it never raises them` : ""}.${sc.enabled ? (heldAtLaunch ? ` From the token's launch it holds where it stands.` : ` After the token launches it answers to the published supply path instead.`) : ""}`,
            ]
          : []),
        ...(em.enabled
          ? [
              `<b>The freight budget.</b> What NPC shippers pay carriers is held to a published monthly budget. When their spending runs ahead of it, NPC freight volume is trimmed first, down to ×${num(em.volRange[0], 2)}, then NPC rates, down to ×${num(em.multRange[0], 2)}; this one is checked daily and moves by up to ${pct(em.pacing.stepPerDay)} a day.`,
            ]
          : []),
      ]),
      p(`These are small, gradual and public. They don't make booms or busts; they lean against money piling up or draining out. After the token launches, the profit tax moves first, and freight volume and the diesel spread only once the tax is at a limit. ${link("the-open-economy", "The open economy")} has the details, and the Economy screen (More › Economy) shows the balance dial and the money coming in and going out.`),
      ...(humansOnly
        ? [
            h2("The population dial"),
            // population.dial: off in a world of people's companies (live.ts); with it on it acts only on the game's own
            // rule-bot carriers (population.ts dialBot), and the shared world has none.
            p(`Every carrier in the shared world is a person's company, so the number of trucks chasing freight is the number players run. ${dial.enabled ? `The game's ${term("population-dial", "population dial")}, which adds or retires carriers the game runs to keep trucks and freight in proportion, has nothing to act on there` : `The game's ${term("population-dial", "population dial")}, which can add or retire carriers the game runs to keep trucks and freight in proportion, is switched off in this world`}: in a boom, it's players who decide whether to grow; in a slump, whether to hold on.${follow ? ` What moves instead is the freight: shippers post in step with the trucks at work (above).` : ""} ${dial.enabled ? `In a private test world, the ${standInsSaid(cfg, "stand-in companies")} can wind down in a long glut, when the country's loads a day for each truck average under ${num(dial.band[0], 2)} over ${num(dial.windowDays)} days${ho.standInsPerMonth > 0 ? "" : ", but no new ones join"}.` : `In a private test world, the ${standInsSaid(cfg, "stand-in companies")} keep their own books, as you do; no dial retires them${ho.standInsPerMonth > 0 ? "" : ", but no new ones join"}.`}`),
          ]
        : [
            h2("The population dial"),
            p(`Booms and busts should be felt, but a world shouldn't drift into one where a newcomer can't find a load or a truck can't find a driver's wage. So the game's ${term("population-dial", "population dial")} watches one national figure: NPC loads posted each day for every truck in service, averaged over ${num(dial.windowDays)} days. ${dial.enabled ? `From day ${num(dial.startDay)}, while that figure sits between ${num(dial.band[0], 2)} and ${num(dial.band[1], 2)} the dial does nothing.` : `The dial is off in this world.`}`),
            ...(dial.enabled
              ? [
                  list([
                    `<b>Under the band</b> (too many trucks): a computer-run carrier that goes under retires instead of restarting, and each week up to ${num(dial.windDownPerWeek)} of the weakest computer-run carriers wind down.`,
                    `<b>Over the band</b> (too few trucks): up to ${num(dial.entrantsPerWeek)} new computer-run carriers a week start up on the free path.`,
                  ]),
                  p(`It never touches a player's company, the freight, the rates or anyone's cash. Nobody is bailed out. Inside the band, the cycle and the seasons swing the market as they please.`),
                ]
              : []),
          ]),
      example({
        title: `A ${mi(miles)} dry-van load from slump to boom`,
        lines: [
          { say: `In a slump, demand ${num(slump, 2)}: ${pct(1 - slump)} fewer loads, ratio down with it`, fig: perMile(rateAt(slump)) },
          { say: `At normal, demand 1`, fig: perMile(ref) },
          { say: `In a boom, demand ${num(boom, 2)}`, fig: perMile(rateAt(boom)) },
        ],
        result: { say: "Boom against slump, per mile", fig: perMile(rateAt(boom) - rateAt(slump)), op: "=" },
        note: `On the ${mi(miles)} load that's ${fd((rateAt(boom) - rateAt(slump)) * miles)} between the two, before the slump's thinner board makes the wait for each load longer. The example starts from an even market at the rate level a new world opens with, and holds every other part of the rate still.`,
      }),
      inLanes({ screen: "More › Company", control: "Market" }, [
        p(`"Freight demand, country-wide" shows the reading and its word, beside yesterday's average rate, diesel, your hub's load-to-truck figure, loads cleared against loads posted, and how many companies are in liquidation. The feed carries the news line when rates move sharply.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `Grow with cash you have, not cash a boom promises. The wave turns without notice.`,
        `In a slump, cut empty miles first. Every market is thin; the one you're in may be the best you'll find.`,
        `Watch liquidations. When companies start failing, their trucks leave the market, and the survivors' rates recover sooner.`,
      ]),
      h2("Common mistakes"),
      list([
        `Mistaking a season for the cycle, or the other way round. Check the city's year (${link("seasons", "Seasons")}) before blaming the country.`,
        `Signing every contract in a slump to lock in work. Contract rates trail the market down and back up (${link("contracts-and-tenders", "Contracts and tenders")}).`,
        `Waiting for the dials to rescue a market. They move a few percent at a time and they're aimed at the money, not at you.`,
      ]),
      p(`Before this: ${link("seasons-and-cycles", "Seasons and cycles")} and ${link("seasons", "Seasons")}. Next: ${link("fuel", "Fuel")}, ${link("grow-without-going-broke", "Grow without going broke")} and ${link("the-open-economy", "The open economy")}.`),
    ],
  });
};
