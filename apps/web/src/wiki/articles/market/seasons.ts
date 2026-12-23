import type { EconomyConfig } from "@lanes/config";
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
    summary: "Every market has its own year: when its rates and freight run high and low, how produce moves across the map, the holiday lull, and how to see it all coming.",
    level: "game",
    body: [
      p(`Freight has a calendar. In LANES every market has its own year for each trailer type, the same every year, and it moves both what loads pay and how many there are. Unlike the rest of the market, the seasons can be read months ahead.`),
      fromZero(
        [
          p(`Real trucking is seasonal. The produce season starts in the South in late winter and spring and works north through the summer, pulling refrigerated trucks after it; where the harvest is, reefer rates climb. Retail freight builds through late summer and fall as stores stock up for the holidays. The weeks right after the new year are usually the quietest of all.`),
          p(`Carriers who know the calendar position for it: a reefer fleet heads south before the spring harvest, a van fleet keeps its trucks near the distribution centers in the fall.`),
        ],
        "Freight's calendar",
      ),
      h2("How a season works in LANES"),
      p(`Each market has a seasonal swing for each trailer type, week by week, measured against that market's own yearly average. The game's map of swings comes from public data on how real spot rates move by region through the year. Flatbed follows dry van's curve at ${pct(s.flatbedFromVan)} of its size.`),
      p(`The swing then does two things at once:`),
      list([
        `<b>Rates.</b> The swing counts ${num(s.rateGain, 1)} times over on the reference rate, held between ×${num(s.rateClamp[0], 2)} and ×${num(s.rateClamp[1], 2)}. A swing of +${pct(rateTopAt)} already reaches the top; one of −${pct(rateFloorAt)} reaches the floor.`,
        `<b>Freight.</b> The swing counts ${num(s.volumeGain, 1)} ${s.volumeGain === 1 ? "time" : "times"} on how many loads the market posts, held between ×${num(s.volumeClamp[0], 2)} and ×${num(s.volumeClamp[1], 2)}. A strong week has more loads on the board as well as better ones.`,
      ]),
      table(
        ["Seasonal swing", "Rates ×", "Loads posted ×"],
        swings.map((x) => [`${x > 0 ? "+" : x < 0 ? "−" : ""}${pct(Math.abs(x))}`, num(rateOf(x), 2), num(volOf(x), 2)]),
        "Swings are illustrations across the range the map gives.",
      ),
      p(`More loads also mean more loads for each truck, which pushes rates up again through the ${term("load-to-truck-ratio")} (${link("how-rates-are-set", "How rates are set")}). A season's peak is felt twice.`),
      julia(`The seasons are the one part of this market that tells you its plans a year in advance. I'd listen.`, "proud"),
      h2("The shape of the year"),
      p(`Each market's year is its own, but some patterns run across the map:`),
      list([
        `<b>The north and the Midwest</b> run highest in deep winter and lowest in late spring, for vans and reefers alike.`,
        `<b>Florida</b> is a reefer story: its reefer rates climb through spring to a peak in early summer, then fall away through the autumn.`,
        `<b>The West Coast</b> runs its vans high around December and low in early spring; its farm markets' reefers peak in midsummer.`,
        `<b>Texas</b> swings gently, with a summer high. <b>The Southeast</b> peaks in summer too, harder in its port and farm markets.`,
      ]),
      p(`The produce itself moves too. What a market ships is drawn from what its towns make, weighted by the season, and produce follows growing regions: South Florida, the Rio Grande Valley and the desert Southwest through winter and spring; California's valleys from spring into fall; Georgia, the Carolinas and the northern growing states in summer and early fall.`),
      h3("The holidays"),
      p(`In the last ${num(lateDays)} days of the year, every market posts fewer loads: ×${num(s.lateDecVolume, 2)} of what its season would give. Shippers close for the holidays, as they do in real life. The season's own rate factor doesn't change, but with fewer loads for each truck the market's ratio pulls rates down a little too.`),
      example({
        title: "The same lane in and out of season",
        lines: [
          { say: `A ${mi(miles)} load's pay at the market's yearly average`, fig: fd(base) },
          { say: `In a peak week, a swing of +${pct(ex)}: rates × ${num(rateOf(ex), 2)}`, fig: fd(payAt(ex)) },
          { say: `In a lull, a swing of −${pct(ex)}: rates × ${num(rateOf(-ex), 2)}`, fig: fd(payAt(-ex)) },
        ],
        result: { say: "Peak against lull", fig: fd(payAt(ex) - payAt(-ex)), op: "=" },
        note: `A dry-van load out of an even market, at the rate level a new world opens with. In the peak week the market also posts ×${num(volOf(ex), 2)} its usual loads; in the lull, ×${num(volOf(-ex), 2)}. Before the ratio's own pull, which makes the gap wider still.`,
      }),
      h2("Seeing it coming"),
      p(`Seasons are known in advance, and the game shows them:`),
      list([
        `<b>A city's card on the map</b> has "The year": a row of twelve months for each trailer, warm where its rates run high and cool where they run low, this month ringed. Its folds give the figures month by month.`,
        `<b>More › Company › Market</b> has "Seasons now": the hottest three markets and the coldest two for each trailer type, against each market's own year.`,
        `<b>A load's sheet</b> has a Season row: "normal" when the origin's season is near its average, otherwise "in season" or "off season" with its figure.`,
        `<b>Your break-even</b> on a load can look a few days ahead to the destination's season, as far as your dispatcher's foresight reaches (${link("reload-odds", "Reload odds")}).`,
      ]),
      inLanes({ screen: "Map", control: "a city › The year" }, [p(`Tap a city, then read its year. Each trailer has its own row; a reefer and a van out of the same city can peak months apart.`)]),
      ...(follow
        ? [p(`The country's freight also follows the trucks at work, on a cycle of its own (${link("booms-and-busts", "Booms and busts")}). The seasons sit on top of that: a market's year still lifts and lowers its own loads.`)]
        : []),
      h2("What it means for your decisions"),
      list([
        `Choose where to be by the calendar. A truck based in a market that's about to peak earns more by doing nothing different.`,
        `Run the trailer the season wants. Reefer freight swings harder than dry van in the produce markets.`,
        `Expect the lull. A market's slow months come every year; set money aside before them, not during.`,
        `A contract signed near a market's peak carries some of the peak's rate with it; one signed in a lull carries the lull (${link("contracts-and-tenders", "Contracts and tenders")}).`,
      ]),
      h2("Common mistakes"),
      list([
        `Judging a market from one week. A city that looks dead in May may be the best on the map in January.`,
        `Forgetting the holidays. The last two weeks of the year post fewer loads everywhere.`,
        `Mixing up the season with the cycle. The season repeats on the calendar; the country's freight demand rises and falls on its own slow wave (${link("booms-and-busts", "Booms and busts")}).`,
      ]),
      p(`Before this: ${link("seasons-and-cycles", "Seasons and cycles")} and ${link("how-rates-are-set", "How rates are set")}. Next: ${link("booms-and-busts", "Booms and busts")} and ${link("play-the-seasons", "Play the seasons")}.`),
    ],
  });
};
