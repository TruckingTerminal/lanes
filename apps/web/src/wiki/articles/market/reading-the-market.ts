import type { EconomyConfig } from "@lanes/config";
import { lostFreightLifts, ratioEnd } from "../../../rateset.js";
import { article, days, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, steps, table, term } from "../../kit.js";

// The page's own thresholds (not config): marketlens.ts and Rates.tsx, copy.ts SECURITY, CityPane.tsx.
const REACH_MI = 700; // marketlens.ts REACH_MI: "Where the money is" looks this far from where the truck is free
const MARKETS = 60; // the map's markets; a quarter of them are Hot, a quarter Slow (marketlens.ts quarterOf)
const TREND = 15 / 100; // marketlens.ts trendOf: a move of at least 15% and 0.15 loads a truck
const QUIET_UNDER = 1.2; // copy.ts SECURITY.band
const WATCH_UNDER = 2;
const PRODUCES_FROM = 1.1; // CityPane.tsx "Out against in"
const CONSUMES_TO = 0.9;
const BEST_LANES = 12; // Rates.tsx "Best-paying lanes on the board"

/** M17: Reading the market: the Rates screen, the map's lens, a city's card, the monthly report, and lost loads. Page: Rates.tsx, marketlens.ts, CityPane.tsx, EconomyReport.tsx. */
export default (cfg: EconomyConfig) => {
  const humansOnly = cfg.population.humansOnly?.enabled === true;
  const openMap = cfg.freight.openMap?.enabled === true;
  const win = cfg.windows;
  const rounds = cfg.time.boardRoundHours.length;
  const trendDays = cfg.rates.reloadSmoothingRounds / rounds;
  const ratioTop = win.enabled ? (win.ratioClampTop ?? cfg.rates.ratioClamp[1]) : cfg.rates.ratioClamp[1];
  const quarter = Math.round(MARKETS / 4);
  // The worked example: two markets for a dry van (illustrations).
  const still = (n: number) => n / (n + 1);
  const A = { name: "Market A", profit: 900, daysLoaded: 2, ratio: 0.6, n: 2 };
  const B = { name: "Market B", profit: 700, daysLoaded: 2, ratio: 1.5, n: 8 };
  const dayPay = (m: typeof A) => (m.profit / m.daysLoaded) * Math.min(1, m.ratio);
  const worth = (m: typeof A) => dayPay(m) * still(m.n);
  const runMi = 300;
  const runFd = runMi * cfg.rates.deadheadFdPerMile; // an estimate; the Send button prices the run itself
  const runDays = 0.6;
  const pickB = (B.profit * Math.min(1, B.ratio) * still(B.n) - runFd) / (B.daysLoaded + runDays);

  return article({
    id: "reading-the-market",
    section: "market",
    title: "Reading the market",
    summary: "Where to see the whole market at once (the Rates screen and the map's Markets view, a city's card, and the monthly economy report), what each figure means and how to use it.",
    level: "game",
    body: [
      p(`The load board shows you loads. To decide where your trucks should be, you need the market: which cities are busy, which are crowded, which are heating up and which are cooling off. LANES puts that in four places, each a different distance from the road.`),
      fromZero(
        [
          p(`Real carriers and dispatchers read the market every day. Load boards publish how many loads are posted against how many trucks in each region, rate trends by lane, and maps of the hot and cold markets. A dispatcher uses them to decide where to send a truck before it's empty, not after.`),
        ],
        "Reading a market",
      ),
      h2("The Rates screen"),
      p(`Under More › Rates. It reads for one trailer type: your truck in view's, or your home's.`),
      h3("Where the money is"),
      p(`The three markets your truck does best to head for, from where it's free next. Each is within ${mi(REACH_MI)}, about a day's drive, and ranked by profit a day: what its best three loads would pay over their days loaded, counting the share of trucks there that get a load, the empty run to get there and its days, and the chance those loads are still there when you arrive. Each has a Send button that runs the truck there empty, priced before you confirm.`),
      h3("On the move"),
      p(`Markets heating up or cooling: last round's loads per truck against the same figure smoothed over about the week before, when it has moved by at least ${pct(TREND)} and ${num(TREND, 2)} loads a truck. A new world shows its moves after ${days(trendDays)}.`),
      h3("Every market"),
      table(
        ["Column", "What it says"],
        [
          ["Loads/truck", `Last round's ${term("load-to-truck-ratio")} for the trailer. "${ratioEnd(ratioTop)}+" means the top of the reading.`],
          [
            "Hot, Fair, Slow",
            openMap
              ? `What a day's work out of the market pays now, ranked against every open market: the best quarter of the open cities (at least one) are Hot, the last quarter and any with no load Slow; the key says how many are Hot. A city not open yet has its own grey dot. A market with only a load or two counts for less, since they may be gone before you arrive.`
              : `What a day's work out of the market pays now, ranked against every market: the best ${num(quarter)} are Hot, the last ${num(quarter)} and any with no load Slow. A market with only a load or two counts for less, since they may be gone before you arrive.`,
          ],
          ["Out/in", `How much freight the market ships for each load it receives. Above 1 it produces; below, it consumes.`],
          ["Reload", `How easily a truck finds its next load there (${link("reload-odds", "Reload odds")}).`],
          ["Posted", `The average Book now a mile of its open loads, and how many.`],
          ["Security", `How often cargo goes missing on the market's roads: Quiet under ${num(QUIET_UNDER, 1)}, Watch under ${num(WATCH_UNDER)}, Risky above. Insurers charge more for nights spent in Watch and Risky markets.`],
        ],
      ),
      p(`Under it, "Best-paying lanes on the board": the ${num(BEST_LANES)} lanes with the highest average Book now right now. Pressing a market's name picks it on the map.`),
      h2("The Markets view", "the-lens"),
      p(`While Rates is open, the map turns into a market map, the ${term("market-lens", "Markets view")}: each city glows warm when it's Hot, gold when it's Fair, cool when it's Slow, and the three picks for your truck carry the numbers 1, 2 and 3. You can turn the view off on Rates, or pin it on from the map's own Markets button to keep it while you work elsewhere.`),
      julia(`I keep the Markets view on while I plan. One glance and the map tells me where the freight is and where everyone's parked.`),
      h2("A city's card"),
      p(`Tap a city on the map. Its card leads with its band and what a day's work out of it pays for your trailer, then the best loads out of it for the truck in view, who's based there, your stamp, and its year (${link("seasons", "Seasons")}). Under "The market in figures":`),
      list([
        `<b>What it ships:</b> its share of the country's freight and the industries behind it.`,
        `<b>Out against in:</b> freight shipped for every load received, by trailer: "produces" from ${num(PRODUCES_FROM, 1)}, "consumes" at ${num(CONSUMES_TO, 1)} or less.`,
        humansOnly
          ? `<b>Trucks:</b> sitting here, inbound and outbound, all and yours. ${cfg.population.humansOnly.standIns > 0 ? `In a test world the AI column counts the computer-run stand-ins; in the shared world it stays at nothing, since every truck is a person's.` : `Every truck is a person's.`} More inbound than outbound means a crowded board ahead.`
          : `<b>Trucks:</b> sitting here, inbound and outbound: all, yours, and the computer-run carriers'. More inbound than outbound means a crowded board ahead.`,
        `<b>The board right now:</b> open loads, loads per truck, the reload word and the season, for each trailer.`,
      ]),
      ...(openMap ? [p(`A city that isn't open yet posts no freight and takes none until it opens; the hub chooser marks it and says why.`)] : []),
      h2("The monthly report"),
      p(`Under More › Intel, "The freight economy" comes out when each game month closes, beside last month and the same month a year ago:`),
      list([
        `<b>Freight:</b> loads posted, loads cleared, loads left unhauled, each trailer's rate as an index (the first month is 100), the share delivered on time, and the freight volume multiplier.`,
        `<b>Trucks, Companies, Work:</b> truck prices and sales, companies trading, started and wound up, drivers employed and looking for work.`,
        `<b>Money and Wealth:</b> what came into the economy and went out, and how it's spread.`,
        `<b>Next month's announced changes</b>, if any.`,
      ]),
      p(`Julia adds one line on your own trailer's rates against last month. For more of what the Intel screen shows, see ${link("intel", "Intel")}.`),
      h2("The quick read"),
      p(`Under More › Company, the Market fold is the market in six lines: the country's freight demand and its word (${link("booms-and-busts", "Booms and busts")}), yesterday's average rate, diesel, your hub's loads per truck, loads cleared yesterday against loads posted, and how many companies are being wound up. Under it, "Seasons now" names the hottest and coldest markets for each trailer against their own year. When the country's rates move sharply over a week, the feed says so.`),
      h2("Lost loads"),
      p(`A load nobody takes before its pickup closes is lost for good; it never comes back to the board. Lost loads are a signal: a market losing freight is short of trucks.${lostFreightLifts(cfg) ? ` The game counts them too. A shipper's load lost in a market stays in that market's loads-per-truck reading as if it were still open, fading by half every ${days(win.lostMemoryHalfLifeDays)}, so the loads posted there next price higher.` : win.enabled ? ` The rates don't count them, though: once a load is lost it leaves the loads-per-truck reading, and what's posted there next is priced from the loads waiting and the trucks free near the city right now.` : ""} "Loads left unhauled" in the report, and "Loads cleared yesterday" against loads posted under More › Company › Market, show how much freight is going begging.`),
      example({
        title: "Two markets, ranked",
        lines: [
          { say: `${A.name}: best three loads ${fd(A.profit)} profit over ${num(A.daysLoaded)} days; ${num(A.ratio, 1)} loads a truck`, fig: `${fd(dayPay(A))} a day` },
          { say: `Only ${num(A.n)} loads posted: × ${num(A.n)}/${num(A.n + 1)}`, fig: `${fd(worth(A))} a day`, op: "×" },
          { say: `${B.name}: ${fd(B.profit)} over ${num(B.daysLoaded)} days; ${num(B.ratio, 1)} loads a truck, so every truck gets one`, fig: `${fd(dayPay(B))} a day` },
          { say: `${num(B.n)} loads posted: × ${num(B.n)}/${num(B.n + 1)}`, fig: `${fd(worth(B))} a day`, op: "×" },
        ],
        result: { say: `${B.name} ranks higher`, fig: `${fd(worth(B) - worth(A))} a day`, op: "=" },
        note: `${A.name}'s loads pay better, but a truck there has a ${pct(Math.min(1, A.ratio))} chance of one, and its two may be gone. For a truck ${mi(runMi)} away, "Where the money is" also takes off the empty run (about ${fd(runFd)} and ${num(runDays, 1)} days here): ${B.name} comes to about ${fd(pickB)} a day. The figures are illustrations.`,
      }),
      h2("A routine that works"),
      steps([
        `Before a truck delivers, open Rates for its trailer and read "Where the money is" from its destination.`,
        `Check "On the move": a market heating up near the destination is worth a short empty run.`,
        `Tap the pick's city: is the board crowded, are trucks heading in, is its season turning?`,
        `Once a month, read the report: is freight being left unhauled, and which way are rates going?`,
      ]),
      h2("Common mistakes"),
      list([
        `Chasing the hottest market across the map. It cools as trucks arrive, often before you do.`,
        `Reading Posted without Loads/truck. A high posted rate with many trucks sitting won't last.`,
        `Ignoring Out/in. A city can be hot today and hard to leave tomorrow.`,
      ]),
      p(`Before this: ${link("how-rates-are-set", "How rates are set")}, ${link("reload-odds", "Reload odds")} and ${link("seasons", "Seasons")}. Next: ${link("read-a-market", "Read a market")} and ${link("intel", "Intel")}.`),
    ],
  });
};
