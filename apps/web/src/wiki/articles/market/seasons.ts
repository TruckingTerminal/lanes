import type { EconomyConfig } from "@lanes/config";
import { localFreightRuns } from "../../../localfreight.js";
import { article, enginePay, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, table, term } from "../../kit.js";

/** M10: Seasons: each market's year, how it moves rates and freight, produce, the holidays, and seeing it coming. Engine: demand.ts seasonality; data seasons.ts. */
export default (cfg: EconomyConfig) => {
  const s = cfg.rates.seasons;
  const follow = cfg.freight.followTrucks?.enabled === true;
  const rateOf = (swing: number) => Math.max(s.rateClamp[0], Math.min(s.rateClamp[1], 1 + s.rateGain * swing));
  const volOf = (swing: number) => Math.max(s.volumeClamp[0], Math.min(s.volumeClamp[1], 1 + s.volumeGain * swing));
  // Swings to show: illustrations across the range the seasonal map gives.
  const swings = [-0.3, -0.1, 0, 0.1, 0.3];
  // Where the rate factor hits its limits.
  const rateTopAt = (s.rateClamp[1] - 1) / s.rateGain;
  const rateFloorAt = (1 - s.rateClamp[0]) / s.rateGain;
  const lateDays = 14; // demand.ts: the last 14 days of the year
  const ex = 0.2; // the worked example's swing
  // The worked example's load: a day's drive of dry van out of an even market, at a season factor, as the engine prices it
  // in a new world (kit.ts enginePay).
  const miles = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const payAt = (swing: number) => miles * enginePay(cfg).board({ miles, season: rateOf(swing) }).ref;
  const base = payAt(0);

  return article({
    id: "seasons",
    section: "market",
    title: "Seasons",
    summary: "Every market has its own yearly pattern: when rates and freight run high and low, how produce moves across the map, why the holidays are slow, and how to see it all coming.",
    level: "game",
    body: [
      p(`Freight has a calendar. In LANES, every market has its own yearly pattern for each trailer type, and it's the same every year. It changes both what loads pay and how many there are. Most of the market is hard to predict, but you can read the seasons months ahead.`),
      fromZero(
        [
          p(`Real trucking is seasonal. The produce season starts in the South in late winter and spring, then works its way north through the summer. Refrigerated trucks, called reefers, follow it, and reefer rates climb wherever the harvest is. Retail freight builds through late summer and fall as stores stock up for the holidays. The weeks right after New Year's are usually the quietest of all.`),
          p(`Carriers who know the calendar get into position early. A reefer fleet heads south before the spring harvest, and a van fleet keeps its trucks near the distribution centers in the fall.`),
        ],
        "Freight's calendar",
      ),
      h2("How a season works in LANES"),
      p(`Each market has a seasonal swing for each trailer type. It changes week by week, and it's measured against that market's own yearly average. The game's map of swings comes from public data on how real spot rates (the prices for single loads) move by region through the year. Flatbed follows the same curve as dry van, at ${pct(s.flatbedFromVan)} of its size.`),
      p(`The swing does two things:`),
      list([
        `<b>Rates.</b> The game multiplies the swing by ${num(s.rateGain, 1)} and applies it to the reference rate, which is the market's going rate for the load. The result always stays between ×${num(s.rateClamp[0], 2)} and ×${num(s.rateClamp[1], 2)}. A swing of +${pct(rateTopAt)} is enough to reach the top, and −${pct(rateFloorAt)} is enough to reach the bottom.`,
        `<b>Freight.</b> ${s.volumeGain === 1 ? "The swing applies in full to how many loads the market posts." : `The game multiplies the swing by ${num(s.volumeGain, 1)} and applies it to how many loads the market posts.`} That result stays between ×${num(s.volumeClamp[0], 2)} and ×${num(s.volumeClamp[1], 2)}. In a strong week you'll see more loads on the board, and they'll pay better too.`,
      ]),
      table(
        ["Seasonal swing", "Rates ×", "Loads posted ×"],
        swings.map((x) => [`${x > 0 ? "+" : x < 0 ? "−" : ""}${pct(Math.abs(x))}`, num(rateOf(x), 2), num(volOf(x), 2)]),
        "These swings are examples from across the range you'll see on the map.",
      ),
      p(`When there are more loads, there are also more loads for each truck. That pushes rates up again through the ${term("load-to-truck-ratio")} (${link("how-rates-are-set", "How rates are set")}). So you feel a season's peak twice.`),
      julia(`The seasons are the one part of this market that tells you its plans a year ahead. I'd listen.`, "proud"),
      h2("The shape of the year"),
      p(`Every market has its own year, but you'll see some patterns across the map:`),
      list([
        `<b>The North and the Midwest</b> run highest in the middle of winter and lowest in late spring, for both vans and reefers.`,
        `<b>Florida</b> is all about reefers. Its reefer rates climb through the spring, peak in early summer, then drop off through the fall.`,
        `<b>The West Coast</b> has its highest van rates around December and its lowest in early spring. Reefers in its farm markets peak in midsummer.`,
        `<b>Texas</b> swings gently, with a high in the summer. <b>The Southeast</b> peaks in the summer too, and its port and farm markets swing the hardest.`,
      ]),
      p(`The produce itself moves too. What a market ships depends on what its towns make and on the season, and produce follows the growing regions. In winter and spring, it comes from South Florida, the Rio Grande Valley and the desert Southwest. From spring into fall, it comes from California's valleys. In summer and early fall, it comes from Georgia, the Carolinas and the northern growing states.`),
      h3("The holidays"),
      p(`In the last ${num(lateDays)} days of the year, every market posts fewer loads: ×${num(s.lateDecVolume, 2)} of what its season would normally bring. Shippers close for the holidays, just as they do in real life. The season's effect on rates doesn't change, but with fewer loads for each truck, rates come down a little anyway.`),
      example({
        title: "The same lane in and out of season",
        lines: [
          { say: `What a ${mi(miles)} load pays at the market's yearly average`, fig: fd(base) },
          { say: `In a peak week, a swing of +${pct(ex)}: rates × ${num(rateOf(ex), 2)}`, fig: fd(payAt(ex)) },
          { say: `In a lull, a swing of −${pct(ex)}: rates × ${num(rateOf(-ex), 2)}`, fig: fd(payAt(-ex)) },
        ],
        result: { say: "The difference between peak and lull", fig: fd(payAt(ex) - payAt(-ex)), op: "=" },
        note: `This is a dry-van load out of an even market, at the rates a new world opens with. In the peak week the market also posts ${num(volOf(ex), 2)} times its usual loads, and in the lull it posts ${num(volOf(-ex), 2)} times. That changes the loads for each truck, which makes the gap even wider. The example leaves that part out.`,
      }),
      h2("Seeing it coming"),
      p(`The seasons are known in advance, and the game shows them to you in four places:`),
      list([
        `<b>A city's card on the map</b> has "The year": a row of twelve months for each trailer. A month is warm when rates run high there and cool when they run low, and this month has a ring around it. Open the sections for the figures month by month.`,
        `<b>More › Company › Market</b> has "Seasons now". For each trailer type, it lists the three hottest markets and the two coldest, each compared with its own year.`,
        `<b>A load's sheet</b> has a Season row. It says "normal" when the origin's season is near its average, and otherwise "in season" or "off season" with the figure.`,
        `<b>Your break-even</b> on a load can look a few days ahead to the destination's season. How far depends on your dispatcher's foresight (${link("reload-odds", "Reload odds")}).`,
      ]),
      inLanes({ screen: "Map", control: "a city › The year" }, [p(`Tap a city, then read its year. Each trailer has its own row, because a reefer and a van out of the same city can peak months apart.`)]),
      ...(follow
        ? [p(`${localFreightRuns(cfg) ? "The amount of freight in each city also follows the trucks that work there" : "The amount of freight in the country also follows the number of trucks at work"}, and it rises and falls on a separate cycle (${link("booms-and-busts", "Booms and busts")}). The seasons sit on top of that, so a market's year still raises and lowers how many loads it posts.`)]
        : []),
      h2("What it means for your decisions"),
      list([
        `Use the calendar to choose where to be. If your truck is based in a market that's about to peak, it earns more without you changing a thing.`,
        `Run the trailer that's in season. In the produce markets, reefer freight swings harder than dry van.`,
        `Expect the slow months. They come every year, so set money aside before they start, not once you're in them.`,
        `A contract you sign near a market's peak locks in some of the peak's rate. One you sign in a lull locks in the lull (${link("contracts-and-tenders", "Contracts and tenders")}).`,
      ]),
      h2("Common mistakes"),
      list([
        `Judging a market by one week. A city that looks dead in May could be the best on the map in January.`,
        `Forgetting the holidays. There are fewer loads everywhere in the last two weeks of the year.`,
        `Mixing up the season with the cycle. The season repeats on the calendar. The country's demand for freight rises and falls on a slow wave that has nothing to do with the calendar (${link("booms-and-busts", "Booms and busts")}).`,
      ]),
      p(`Before this: ${link("seasons-and-cycles", "Seasons and cycles")} and ${link("how-rates-are-set", "How rates are set")}. Next: ${link("booms-and-busts", "Booms and busts")} and ${link("play-the-seasons", "Play the seasons")}.`),
    ],
  });
};
