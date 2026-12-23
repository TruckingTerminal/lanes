import type { EconomyConfig, Equipment } from "@lanes/config";
import { HUB_SEASONS, hubs } from "@lanes/data";
import { article, bars, days, example, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, steps, table } from "../../kit.js";

/**
 * S4: playing the seasons. Each hub's weekly swing by trailer (data/seasons.ts HUB_SEASONS over rates.seasons.refRpm,
 * flatbed at flatbedFromVan of the van curve; demand.ts seasonSwing, interpolated between weeks from the week of Jan 7),
 * turned into rates and volume (demand.ts seasonality: rateGain, volumeGain, their clamps, lateDecVolume), month by month
 * as the city card's year picture reads it (ui/CityPane.tsx yearSwings: each month's middle day). The dispatcher's
 * foresight (labor.dispatcher.foresightDays at the team's skill; freight.ts expectedReloadDeadheadMi reads the season that
 * far ahead). freight.followTrucks' cycle; freight.openMap's opening cities, which the examples use.
 */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default (cfg: EconomyConfig) => {
  const s = cfg.rates.seasons;
  const D = cfg.time.daysPerSeason;
  const clamp = (x: number, r: readonly [number, number]) => Math.min(r[1], Math.max(r[0], x));
  const swingAt = (id: string, eq: Equipment, day: number): number => {
    const h = HUB_SEASONS[id];
    if (!h) return 0;
    const series = (wk: number) => (eq === "reefer" ? h.reefer[wk]! / s.refRpm.reefer : eq === "flatbed" ? (s.flatbedFromVan * h.van[wk]!) / s.refRpm.van : h.van[wk]! / s.refRpm.van);
    const pos = (((((day % D) - 6) % D) + D) % D) * (52 / D);
    const i0 = Math.floor(pos);
    const f = pos - i0;
    const a = series(((i0 % 52) + 52) % 52);
    const b = series((((i0 + 1) % 52) + 52) % 52);
    return a + (b - a) * f;
  };
  const month = (id: string, eq: Equipment) =>
    MONTHS.map((_, m) => {
      const sw = swingAt(id, eq, Math.round((m + 0.5) * (D / 12)));
      return { rate: clamp(1 + s.rateGain * sw, s.rateClamp) - 1, volume: clamp(1 + s.volumeGain * sw, s.volumeClamp) - 1 };
    });
  const nameOf = (id: string) => hubs.find((h) => h.id === id)?.name ?? id;
  const om = cfg.freight.openMap;
  const cities = om.start.filter((id) => HUB_SEASONS[id]);
  const signed = (x: number) => (x > 0.0049 ? `+${pct(x)}` : x < -0.0049 ? pct(x) : "level");
  const rows: string[][] = [];
  for (const id of cities)
    for (const eq of ["van", "reefer"] as Equipment[]) {
      const ms = month(id, eq);
      const hi = ms.reduce((b, x, i) => (x.rate > ms[b]!.rate ? i : b), 0);
      const lo = ms.reduce((b, x, i) => (x.rate < ms[b]!.rate ? i : b), 0);
      rows.push([nameOf(id), eq === "van" ? "Dry van" : "Reefer", `${MONTHS[hi]} (${signed(ms[hi]!.rate)})`, `${MONTHS[lo]} (${signed(ms[lo]!.rate)})`]);
    }
  // The worked example: the last opening city's reefer year.
  const ex = cities[cities.length - 1] ?? cities[0]!;
  const ey = month(ex, "reefer");
  const eHi = ey.reduce((b, x, i) => (x.rate > ey[b]!.rate ? i : b), 0);
  const eLo = ey.reduce((b, x, i) => (x.rate < ey[b]!.rate ? i : b), 0);
  const D2 = cfg.labor.dispatcher.foresightDays;
  const ownerSees = Math.round(D2[0] + (D2[1] - D2[0]) * cfg.labor.owner.humanSkill);
  const ft = cfg.freight.followTrucks;
  const strongSees = Math.round(D2[0] + (D2[1] - D2[0]) * cfg.labor.owner.potential);
  // What the run-after reading sees: the season's volume some days ahead over today's, in the month before the peak.
  const volAt = (day: number) => clamp(1 + s.volumeGain * swingAt(ex, "reefer", day), s.volumeClamp);
  const today = Math.round(((eHi + 11) % 12 + 0.5) * (D / 12));
  const lift = (ahead: number) => volAt(today + ahead) / volAt(today) - 1;

  return article({
    id: "play-the-seasons",
    section: "strategy",
    title: "Play the seasons",
    summary: "How to use the calendar: where each city's freight peaks and slumps by trailer, how far ahead to move, and why being early beats being right on the day.",
    level: "strategy",
    body: [
      p(`Freight has a calendar. Every city in LANES has its strong months and its lulls, different for each kind of trailer, and they come round every year. A player who knows the calendar has trucks in a city as its season starts, and gone before it fades. This page shows how to read it and act on it.`),
      fromZero(
        [
          p(`Real freight follows the year. Harvests fill refrigerated trailers in the growing months, retailers stock their shelves in the autumn ahead of the holidays, and the last weeks of December go quiet as plants and warehouses close. Rates follow: when more freight wants trucks than there are trucks, prices rise.`),
          p(`Every carrier knows the season is coming. The ones who do well are already in position when it arrives.`),
        ],
        "Seasons in trucking",
      ),

      h2("How a season moves a market", "how-a-season-moves"),
      p(`Each city has a swing for each trailer, week by week. A swing up lifts two things together:`),
      list([
        `<b>Rates</b>, by ${num(s.rateGain, 1)} times the swing, held between ${signed(s.rateClamp[0] - 1)} and ${signed(s.rateClamp[1] - 1)}.`,
        `<b>Loads posted</b>, by ${num(s.volumeGain, 1)} times the swing, held between ${signed(s.volumeClamp[0] - 1)} and ${signed(s.volumeClamp[1] - 1)}.`,
      ]),
      p(`In the last weeks of every year, every city posts ${pct(1 - s.lateDecVolume)} fewer loads on top. Flatbed has no curve of its own; it follows the dry-van curve at ${pct(s.flatbedFromVan)} of its swing.`),
      p(`More loads also means a higher load-to-truck ratio, so a strong month pays twice: the season's own lift and a tighter market (${link("read-a-market")}).`),

      h2(om.enabled ? "The calendar of the opening cities" : "The calendar of a few cities", "the-calendar"),
      table(["City", "Trailer", "Strongest month (rates)", "Lull (rates)"], rows, `Each month read at its middle day, as the city card's year picture reads it.`),
      example({
        title: `${nameOf(ex)}, reefer`,
        lines: [
          { say: `Strongest month, ${MONTHS[eHi]}: rates`, fig: signed(ey[eHi]!.rate) },
          { say: `…and loads posted`, fig: signed(ey[eHi]!.volume) },
          { say: `Lull, ${MONTHS[eLo]}: rates`, fig: signed(ey[eLo]!.rate) },
          { say: `…and loads posted`, fig: signed(ey[eLo]!.volume) },
        ],
        note: `Against the city's own yearly average. Other cities peak in other months; the city card shows each one.`,
      }),

      bars(
        ey.map((x, i) => ({ label: MONTHS[i]!, value: x.rate - Math.min(...ey.map((y) => y.rate)) + 0.01, tone: x.rate >= 0 ? ("good" as const) : ("warn" as const), text: signed(x.rate) })),
        { caption: `${nameOf(ex)}'s reefer rates, month by month, against its yearly average. The bars start from the lull.` },
      ),
      h3("A season plan, worked through", "a-season-plan"),
      p(`Say you run a reefer out of ${nameOf(ex)}. The year above says ${MONTHS[eHi]} is its best month and ${MONTHS[eLo]} its worst. A plan:`),
      steps([
        `<b>${MONTHS[(eHi + 11) % 12]}</b> (${signed(ey[(eHi + 11) % 12]!.rate)}): work loads that end near ${nameOf(ex)}. Take the driver's days off now, before the peak, not in it.`,
        `<b>${MONTHS[eHi]}</b> (${signed(ey[eHi]!.rate)}): be there from the first week. More loads are posted, Book now opens higher, and the reload after each delivery is easy.`,
        `<b>${MONTHS[(eHi + 1) % 12]}</b> (${signed(ey[(eHi + 1) % 12]!.rate)}): ${ey[(eHi + 1) % 12]!.rate > 0 ? "still good, but watch On the move: when the city starts Cooling, start looking outward." : "the season has turned; start taking loads that end in cities whose months are coming."}`,
        `<b>Around ${MONTHS[eLo]}</b> (${signed(ey[eLo]!.rate)}): be somewhere else. Find a city whose reefer months fall there, or give the driver a longer break then.`,
      ]),
      p(`None of this needs a rule broken or a load turned down. It's where you choose to end each load.`),

      h2("Being early", "being-early"),
      p(`A season shows on the board the day it starts. So does every other carrier's response. The trucks that do best arrive as it starts, not when it's at its height.`),
      steps([
        `<b>Read the year picture</b> of the cities your trucks work. Note where each trailer's strong months fall.`,
        `<b>Plan a few loads back.</b> A truck that has to be in a city at the start of its month needs loads that end nearer it in the week before.`,
        `<b>Leave before the lull.</b> The last good weeks are when the loads out are best; a truck still there in the lull waits.`,
        `<b>Mind home time.</b> A driver due home in the middle of the season costs the season. Time the days off for the lull.`,
      ]),
      p(`Your dispatcher sees the season too, but only so far. With your own eye at the start it reads ${days(ownerSees)} ahead; a strong hand reads further (${link("out-dispatch-your-dispatcher")}). It never plans a route into a season. That's yours.`),
      ft.enabled
        ? p(`In this world the amount of freight the shippers post also swings world-wide on a cycle of ${num(ft.cycleDays)} days, on top of every city's season: from ${num(Math.max(ft.band[0], Math.min(ft.band[1], ft.perTruckDay * (1 - ft.cycleAmp))), 2)} to ${num(Math.max(ft.band[0], Math.min(ft.band[1], ft.perTruckDay * (1 + ft.cycleAmp))), 2)} loads a day for each truck at work (${link("read-a-market", "who posts the loads", "who-posts")}). The news shows it in the loads delivered.`)
        : "",
      om.enabled ? p(`Only open cities have seasons that matter to you: a closed city posts no freight in any month. The calendar above is of the cities the world opens with.`) : "",
      h2("What the dispatcher sees of a season", "what-the-dispatcher-sees"),
      p(`The dispatcher meets the season in one place: the empty run it expects after a load. When it counts that run, it reads the destination's reload odds, scaled by how much busier or quieter the city's season will be some days ahead. How many days depends on the team's skill.`),
      example({
        title: `${nameOf(ex)}, reefer, in the middle of ${MONTHS[(eHi + 11) % 12]}`,
        lines: [
          { say: `Loads posted ${days(ownerSees)} ahead (your own eye at the start), against today`, fig: signed(lift(ownerSees)) },
          { say: `Loads posted ${days(strongSees)} ahead (a strong hand), against today`, fig: signed(lift(strongSees)) },
        ],
        note: `The further it sees, the more a load into ${nameOf(ex)} looks worth ending in, because the run out of it will be shorter. You can read the whole year on the city card.`,
      }),
      h2("Late December", "late-december"),
      p(`In the last weeks of the year every city posts ${pct(1 - s.lateDecVolume)} fewer loads than its curve says, the way real plants and warehouses close for the holidays. Rates follow the curve, but with fewer loads each truck waits longer. It's a good time for days off at home, and a poor time to be far from home with a driver due.`),
      julia(`Seasons are the most honest thing in this game. They come every year, they're printed on every city's card, and most players still arrive late.`),

      inLanes({ screen: "A city's card on the map", control: "The year" }, [
        p(`Tap a city on the map and its card shows <b>The year</b>: a row of twelve months for each trailer, warm where rates run high and cool where they run low, with this month ringed. Under it, the figures: each trailer's strongest month and its lull, with the swing.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Match trailers to calendars.</b> A reefer earns its premium in the cities and months where reefer freight swings up.`,
        `<b>Spread the year.</b> A fleet whose trucks' cities peak at different times has fewer empty months.`,
        `<b>Buy for the season ahead, not the one you're in.</b> A truck bought at the peak may arrive for the lull.`,
      ]),
      h2("Common mistakes"),
      list([
        `Arriving at the height of a season with everyone else.`,
        `Reading only the rate swing. Loads posted move with it, and loads are what keep a truck busy.`,
        `Forgetting late December.`,
      ]),
      h2("Read next"),
      p(`${link("seasons")} for how the curves are built; ${link("read-a-market")}; ${link("seasons-and-cycles")} for the real-world background.`),
    ],
  });
};
