import type { EconomyConfig, Equipment } from "@lanes/config";
import { localFreightRuns } from "../../../localfreight.js";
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
    summary: "How to use the calendar: when each city's freight peaks and slumps for each kind of trailer, how far ahead to move, and why it pays to be early.",
    level: "strategy",
    body: [
      p(`Freight has a calendar. Every city in LANES has strong months and slow months. They're different for each kind of trailer, and they come around every year. If you know the calendar, you can have trucks in a city as its season starts and get them out before it fades. This page shows you how to read the calendar and use it.`),
      fromZero(
        [
          p(`Real freight follows the year. Harvests fill refrigerated trailers in the growing months, retailers stock their shelves in the fall ahead of the holidays, and the last weeks of December go quiet as plants and warehouses close. Rates follow along. When there's more freight than there are trucks to haul it, prices go up.`),
          p(`Every carrier knows the season is coming. The ones that do well are already in place when it gets there.`),
        ],
        "Seasons in trucking",
      ),

      h2("How a season moves a market", "how-a-season-moves"),
      p(`Each city has a swing for each kind of trailer, which changes from week to week. The swing is how far that week usually runs above or below the city's own yearly average. When it goes up, two things go up together:`),
      list([
        `<b>Rates</b> change by ${num(s.rateGain, 1)} times the swing, but never go past ${signed(s.rateClamp[0] - 1)} or ${signed(s.rateClamp[1] - 1)}.`,
        `<b>Loads posted</b> change by ${num(s.volumeGain, 1)} times the swing, but never go past ${signed(s.volumeClamp[0] - 1)} or ${signed(s.volumeClamp[1] - 1)}.`,
      ]),
      p(`On top of that, every city posts ${pct(1 - s.lateDecVolume)} fewer loads in the last weeks of every year. Flatbeds don't have their own curve. They follow the dry van curve at ${pct(s.flatbedFromVan)} of its swing.`),
      p(`More loads also mean more loads for each truck, so a strong month pays you twice. You get the season's higher rates, and you get a market where trucks are harder to find (${link("read-a-market")}).`),

      h2(om.enabled ? "The calendar of the opening cities" : "The calendar of a few cities", "the-calendar"),
      table(["City", "Trailer", "Strongest month (rates)", "Lull (rates)"], rows, `Each month's figure is for the middle day of the month, the same as in the year picture on the city's card.`),
      example({
        title: `${nameOf(ex)}, reefer`,
        lines: [
          { say: `Strongest month, ${MONTHS[eHi]}: rates`, fig: signed(ey[eHi]!.rate) },
          { say: `…and loads posted`, fig: signed(ey[eHi]!.volume) },
          { say: `Lull, ${MONTHS[eLo]}: rates`, fig: signed(ey[eLo]!.rate) },
          { say: `…and loads posted`, fig: signed(ey[eLo]!.volume) },
        ],
        note: `These figures are compared with the city's yearly average. Other cities peak in other months, and each city's card shows you when.`,
      }),

      bars(
        ey.map((x, i) => ({ label: MONTHS[i]!, value: x.rate - Math.min(...ey.map((y) => y.rate)) + 0.01, tone: x.rate >= 0 ? ("good" as const) : ("warn" as const), text: signed(x.rate) })),
        { caption: `${nameOf(ex)}'s reefer rates, month by month, compared with its yearly average. The bars are measured up from the slowest month.` },
      ),
      h3("A season plan, worked through", "a-season-plan"),
      p(`Say you run a reefer out of ${nameOf(ex)}. The chart above shows that ${MONTHS[eHi]} is its best month and ${MONTHS[eLo]} is its worst. Here's a plan:`),
      steps([
        `<b>${MONTHS[(eHi + 11) % 12]}</b> (${signed(ey[(eHi + 11) % 12]!.rate)}): take loads that end near ${nameOf(ex)}. Give the driver days off now, before the peak instead of during it.`,
        `<b>${MONTHS[eHi]}</b> (${signed(ey[eHi]!.rate)}): be there from the first week. There are more loads, Book now opens higher, and it's easy to find another load after each delivery.`,
        `<b>${MONTHS[(eHi + 1) % 12]}</b> (${signed(ey[(eHi + 1) % 12]!.rate)}): ${ey[(eHi + 1) % 12]!.rate > 0 ? "it's still good, but watch On the move. When the city shows up as Cooling, start looking at other cities." : "the season is over. Start taking loads that end in cities whose good months are coming up."}`,
        `<b>Around ${MONTHS[eLo]}</b> (${signed(ey[eLo]!.rate)}): be somewhere else. Find a city where reefers are busy around that time, or give the driver a longer break.`,
      ]),
      p(`You don't have to break a rule or turn down a load to do any of this. It's all about where you choose to end each load.`),

      h2("Being early", "being-early"),
      p(`You can see a season on the board the day it starts, and so can every other carrier. The trucks that do best get there as it starts, not when it's at its peak.`),
      steps([
        `<b>Read the year picture</b> for the cities where your trucks work. Notice when the strong months are for each kind of trailer.`,
        `<b>Plan a few loads back.</b> If you want a truck in a city at the start of its strong month, take loads that end closer to it during the week before.`,
        `<b>Leave before the lull.</b> The last good weeks are the best time to get a load out. A truck that's still there when things slow down has to wait.`,
        `<b>Watch your drivers' home time.</b> If a driver is due home in the middle of the season, you miss the season. Plan days off for the slow months.`,
      ]),
      p(`Your dispatcher sees the season too, but only so far ahead. At the skill you start with, it looks ${days(ownerSees)} ahead, and a more skilled one looks further (${link("out-dispatch-your-dispatcher")}). It never plans a route into a season. That's your job.`),
      ft.enabled
        ? p(`In this world, the ${localFreightRuns(cfg) ? "freight that trucks bring to each city" : "total amount of freight that shippers post"} also rises and falls over a cycle of ${num(ft.cycleDays)} days, on top of each city's season. It goes from ${num(Math.max(ft.band[0], Math.min(ft.band[1], ft.perTruckDay * (1 - ft.cycleAmp))), 2)} to ${num(Math.max(ft.band[0], Math.min(ft.band[1], ft.perTruckDay * (1 + ft.cycleAmp))), 2)} loads a day for each truck at work (${link("read-a-market", "who posts the loads", "who-posts")}). You can see it in the news, in the number of loads delivered.`)
        : "",
      om.enabled ? p(`Only open cities have seasons that matter to you, because a closed city doesn't post freight in any month. The calendar above covers the cities that are open when a world begins.`) : "",
      h2("What the dispatcher sees of a season", "what-the-dispatcher-sees"),
      p(`The dispatcher only uses the season for one thing, which is guessing how far a truck will have to run empty after a load. To do that, it looks at the reload odds where the load ends (how easy it is to find another load there), then adjusts them for how much busier or slower that city's season will be some days ahead. How many days ahead it looks depends on the team's skill.`),
      example({
        title: `${nameOf(ex)}, reefer, in the middle of ${MONTHS[(eHi + 11) % 12]}`,
        lines: [
          { say: `Loads posted ${days(ownerSees)} from now compared with today (as far as your dispatcher sees at the start)`, fig: signed(lift(ownerSees)) },
          { say: `Loads posted ${days(strongSees)} from now compared with today (as far as a highly skilled dispatcher sees)`, fig: signed(lift(strongSees)) },
        ],
        note: `The further ahead it sees, the better a load into ${nameOf(ex)} looks, because the truck won't have to run as far empty afterward. You can see the whole year on the city's card.`,
      }),
      h2("Late December", "late-december"),
      p(`In the last weeks of the year, every city posts ${pct(1 - s.lateDecVolume)} fewer loads than its curve says, just as real plants and warehouses close for the holidays. Rates still follow the curve, but with fewer loads around, each truck waits longer. It's a good time for days off at home and a bad time to be far away with a driver who's due home.`),
      julia(`Seasons are the most honest thing in this game. They come every year, they're printed right on every city's card, and most players still show up late.`),

      inLanes({ screen: "A city's card on the map", control: "The year" }, [
        p(`Tap a city on the map, and its card shows <b>The year</b>. There's a row of twelve months for each kind of trailer, with warm colors when rates are high and cool colors when they're low. This month has a ring around it. Under the rows are the figures, with each trailer's strongest month, its slowest month and how big the swing is.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Match trailers to calendars.</b> A reefer (a refrigerated trailer) earns its extra money in the cities and months when reefer freight is up.`,
        `<b>Spread out the year.</b> If your trucks work in cities that peak at different times, you'll have fewer slow months.`,
        `<b>Buy for the season ahead, not the one you're in.</b> If you buy a truck at the peak, it might not arrive until things have slowed down.`,
      ]),
      h2("Common mistakes"),
      list([
        `Showing up at the peak of a season with everyone else.`,
        `Only looking at how rates swing. The number of loads swings too, and loads are what keep a truck busy.`,
        `Forgetting how slow late December gets.`,
      ]),
      h2("Read next"),
      p(`Read ${link("seasons")} for how the curves are built, ${link("read-a-market")} for more on judging a market, and ${link("seasons-and-cycles")} for the real-world background.`),
    ],
  });
};
