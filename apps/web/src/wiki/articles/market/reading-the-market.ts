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
      p(`The load board shows you loads. To decide where your trucks should be, you need to see the market: which cities are busy, which are crowded, which are heating up and which are cooling off. LANES shows you that in four places. Some are close-ups, and some give you the view from farther back.`),
      fromZero(
        [
          p(`Real carriers and dispatchers read the market every day. Load boards publish how many loads are posted against how many trucks in each region, how rates are trending by lane, and maps of the hot and cold markets. A dispatcher uses all of that to decide where to send a truck before it's empty, not after.`),
        ],
        "Reading a market",
      ),
      h2("The Rates screen"),
      p(`This is under More › Rates. It shows you one trailer type: the one on the truck you're looking at, or the one you pick yourself.`),
      h3("Where the money is"),
      p(`These are the three best markets for your truck to head to, from where it will be free next. Each one is within ${mi(REACH_MI)}, about a day's drive, and they're ranked by profit a day. The ranking takes what a market's best three loads would pay over the days they'd keep you loaded. It also counts the share of trucks there that get a load, the empty run to get there and the days that takes, and the chance those loads are still there when you arrive. Each market has a Send button that runs the truck there empty, and you see the price before you confirm.`),
      h3("On the move"),
      p(`These are the markets that are heating up or cooling down the most, up to three each way. The game compares last round's loads per truck with the same figure smoothed over about the week before. To make the list, a market has to have moved by at least ${pct(TREND)} and ${num(TREND, 2)} loads per truck. In a new world, you'll start seeing moves after ${days(trendDays)}.`),
      h3("Every market"),
      table(
        ["Column", "What it says"],
        [
          ["Loads/truck", `Last round's ${term("load-to-truck-ratio")} for the trailer. "${ratioEnd(ratioTop)}+" means the reading is at its highest.`],
          [
            "Hot, Fair, Slow",
            openMap
              ? `What a day's work out of the market pays now, ranked against every open market. The best quarter of the open cities (at least one) are Hot. The last quarter, and any with no loads, are Slow. The key says how many are Hot. A city that isn't open yet has its own gray dot. A market with only a load or two counts for less, because they may be gone before you arrive.`
              : `What a day's work out of the market pays now, ranked against every market. The best ${num(quarter)} are Hot. The last ${num(quarter)}, and any with no loads, are Slow. A market with only a load or two counts for less, because they may be gone before you arrive.`,
          ],
          ["Out/in", `How much freight the market ships for each load it receives. Above 1, it produces. Below 1, it consumes.`],
          ["Reload", `How easily a truck finds its next load there (${link("reload-odds", "Reload odds")}).`],
          ["Posted", `The average Book now per mile on its open loads, and how many there are.`],
          ["Security", `How often cargo goes missing on the market's roads. It's Quiet under ${num(QUIET_UNDER, 1)}, Watch under ${num(WATCH_UNDER)}, and Risky above that. Insurers charge more for nights spent in Watch and Risky markets.`],
        ],
      ),
      p(`Below that is "Best-paying lanes on the board", which lists the ${num(BEST_LANES)} lanes with the highest average Book now at the moment. Press a market's name to pick it on the map.`),
      h2("The Markets view", "the-lens"),
      p(`While Rates is open, the map turns into a market map called the ${term("market-lens", "Markets view")}. Each city glows warm when it's Hot, gold when it's Fair, and cool when it's Slow. The three picks for your truck are numbered 1, 2 and 3. You can turn the view off on Rates. You can also pin it on with the map's own Markets button, and it stays on while you work somewhere else.`),
      julia(`I keep the Markets view on while I plan. One glance and the map tells me where the freight is and where everyone's parked.`),
      h2("A city's card"),
      p(`Tap a city on the map to open its card. At the top you'll see its band (Hot, Fair or Slow) and what a day's work out of it pays for your trailer. After that come the best loads out of it for the truck you're looking at, who's based there, your stamp, and its year (${link("seasons", "Seasons")}). Under "The market in figures" you'll find:`),
      list([
        `<b>What it ships:</b> its share of the country's freight, and the industries behind it.`,
        `<b>Freight out vs. in:</b> how much freight it ships for every load it receives, for each trailer. It says "produces" from ${num(PRODUCES_FROM, 1)} up, and "consumes" at ${num(CONSUMES_TO, 1)} or less.`,
        humansOnly
          ? `<b>Trucks:</b> how many are sitting here, inbound and outbound, for everyone and for you. ${cfg.population.humansOnly.standIns > 0 ? `In a test world, the AI column counts the computer-run stand-ins. In the shared world it stays at zero, because every truck belongs to a person.` : `Every truck belongs to a person.`} More inbound than outbound means the board there is about to get crowded.`
          : `<b>Trucks:</b> how many are sitting here, inbound and outbound, for everyone, for you and for the computer-run carriers. More inbound than outbound means the board there is about to get crowded.`,
        `<b>The board right now:</b> open loads, loads per truck, the reload word and the season, for each trailer.`,
      ]),
      ...(openMap ? [p(`A city that isn't open yet doesn't post or take any freight until it opens. The hub chooser marks it and says why.`)] : []),
      h2("The monthly report"),
      p(`"The freight economy" is under More › Intel. It comes out when each game month closes, and it sets that month next to the one before and the same month a year ago:`),
      list([
        `<b>Freight:</b> loads posted, loads cleared, loads left unhauled, each trailer's rate as an index (the first month is 100), the share delivered on time, and the freight volume multiplier.`,
        `<b>Trucks, Companies, Work:</b> truck prices and sales, how many companies are trading, started up or were liquidated (shut down and sold off), and how many drivers have jobs or are looking for one.`,
        `<b>Money and Wealth:</b> what came into the economy, what went out, and how it's spread around.`,
        `<b>Next month's announced changes</b>, if there are any.`,
      ]),
      p(`Julia adds a line on how your own trailer's rates compare with last month. ${link("intel", "Intel")} covers the rest of what that screen shows.`),
      h2("The quick read"),
      p(`Under More › Company, the Market section gives you the market in six lines. You'll see the country's freight demand and the game's word for it (${link("booms-and-busts", "Booms and busts")}), yesterday's average rate, diesel, your hub's loads per truck, loads cleared yesterday against loads posted, and how many companies are being liquidated. Below that, "Seasons now" names the hottest and coldest markets for each trailer, compared with their own year. When the country's rates move sharply over a week, the feed tells you.`),
      h2("Lost loads"),
      p(`If nobody takes a load before its pickup closes, it's lost for good. It never comes back to the board. Lost loads are a signal, because a market that's losing freight is short of trucks.${lostFreightLifts(cfg) ? ` The game counts them too. When a shipper's load is lost, it stays in that market's loads-per-truck reading as if it were still open, fading by half every ${days(win.lostMemoryHalfLifeDays)}. So the next loads posted there are priced higher.` : win.enabled ? ` The rates don't count them, though. Once a load is lost, it leaves the loads-per-truck reading. The next loads posted there are priced from the loads waiting and the trucks free near the city right now.` : ""} To see how much freight nobody is hauling, look at "Loads left unhauled" in the report, and at "Loads cleared yesterday" against loads posted under More › Company › Market.`),
      example({
        title: "Two markets, ranked",
        lines: [
          { say: `${A.name}: its best three loads make ${fd(A.profit)} in profit over ${num(A.daysLoaded)} days, and there are ${num(A.ratio, 1)} loads per truck`, fig: `${fd(dayPay(A))} per day` },
          { say: `Only ${num(A.n)} loads posted: × ${num(A.n)}/${num(A.n + 1)}`, fig: `${fd(worth(A))} per day`, op: "×" },
          { say: `${B.name}: ${fd(B.profit)} over ${num(B.daysLoaded)} days, and ${num(B.ratio, 1)} loads per truck, so every truck gets one`, fig: `${fd(dayPay(B))} per day` },
          { say: `${num(B.n)} loads posted: × ${num(B.n)}/${num(B.n + 1)}`, fig: `${fd(worth(B))} per day`, op: "×" },
        ],
        result: { say: `${B.name} ranks higher`, fig: `${fd(worth(B) - worth(A))} per day`, op: "=" },
        note: `${A.name}'s loads pay better, but a truck there has only a ${pct(Math.min(1, A.ratio))} chance of getting one, and its two may be gone. For a truck that's ${mi(runMi)} away, "Where the money is" also takes off the empty run (about ${fd(runFd)} and ${num(runDays, 1)} days here), so ${B.name} comes to about ${fd(pickB)} a day. These figures are just an illustration.`,
      }),
      h2("A routine that works"),
      steps([
        `Before a truck delivers, open Rates for its trailer and read "Where the money is" from its destination.`,
        `Check "On the move". If a market is heating up near the destination, it's worth a short empty run.`,
        `Tap the city that "Where the money is" put first. Is the board crowded? Are trucks heading in? Is its season turning?`,
        `Once a month, read the report. Is freight being left unhauled? Which way are rates going?`,
      ]),
      h2("Common mistakes"),
      list([
        `Chasing the hottest market across the map. It cools as trucks arrive, often before you do.`,
        `Reading Posted without Loads/truck. A high posted rate won't last if a lot of trucks are sitting there.`,
        `Ignoring Out/in. A city can be hot today and hard to leave tomorrow.`,
      ]),
      p(`Before this: ${link("how-rates-are-set", "How rates are set")}, ${link("reload-odds", "Reload odds")} and ${link("seasons", "Seasons")}. Next: ${link("read-a-market", "Read a market")} and ${link("intel", "Intel")}.`),
    ],
  });
};
