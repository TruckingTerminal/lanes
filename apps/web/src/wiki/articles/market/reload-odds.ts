import type { EconomyConfig } from "@lanes/config";
import { RELOAD_FAIR_AT, RELOAD_GOOD_AT } from "@lanes/engine";
import { article, bars, example, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, table, term } from "../../kit.js";

// The Reload word's thresholds (docs batch W90): the engine's own (freight.ts reloadGrade), not the page's.
const GOOD_FROM = RELOAD_GOOD_AT;
const FAIR_FROM = RELOAD_FAIR_AT;

/** M9: Reload odds: how easily a truck finds its next load at a market, and the empty run it can expect. Engine: freight.ts reloadOdds, expectedReloadDeadheadMi, bestExitHub. */
export default (cfg: EconomyConfig) => {
  const b = cfg.board;
  const r = cfg.rates;
  const d = cfg.bookNow.desperation;
  const openMap = cfg.freight.openMap?.enabled === true;
  const rounds = cfg.time.boardRoundHours.length;
  const smoothDays = r.reloadSmoothingRounds / rounds;
  const clampDh = (x: number) => Math.max(b.reloadDeadheadClamp[0], Math.min(b.reloadDeadheadClamp[1], x));
  // The expected empty run at a few readings of the odds, with an illustrative way out of the market.
  const exitMi = 300; // an illustration: the nearest market worth running to
  const expected = (odds: number) => {
    const local = b.reloadDeadheadMi / Math.max(0.01, odds);
    const stuck = Math.max(0, Math.min(1, 1 - odds));
    return clampDh(stuck > 0 ? (1 - stuck) * local + stuck * Math.max(local, exitMi) : local);
  };
  const readings = [0.4, 0.6, FAIR_FROM, 1, GOOD_FROM, 1.6];
  const factor = (odds: number) => Math.max(r.reloadClamp[0], Math.min(r.reloadClamp[1], odds ** -r.reloadExponent));
  // The worked example: a market that ships less than it takes in, in a slow week.
  const balance = 0.7; // ships 70 loads for every 100 it receives (an illustration)
  const live = 0.8; // its loads per truck lately, against the country's average
  const odds = balance * live;
  const local = b.reloadDeadheadMi / odds;
  const stuck = Math.max(0, Math.min(1, 1 - odds));
  const dh = expected(odds);
  const dhFd = dh * r.deadheadFdPerMile;

  return article({
    id: "reload-odds",
    section: "market",
    title: "Reload odds",
    summary: "How easily a truck finds its next load after a delivery, how the game turns that into an expected empty run, and why every rate takes it into account.",
    level: "game",
    body: [
      p(`Every load ends somewhere, and that's where your truck is when it's done. ${term("reload-odds", "Reload odds")} tell you how easily a truck with your type of trailer finds its next load at that market. They affect the price of every load and your break-even, and you can see them on the load's sheet before you book.`),
      fromZero(
        [
          p(`Freight doesn't flow evenly. Some places make things: ports, farm country, factory towns. Others mostly consume: big cities at the end of the line, resort states. If you haul a load into a place that doesn't ship much out, your truck has to wait for a load or drive empty to find one. Those empty miles are called ${term("deadhead")}.`),
          p(`Carriers call the loaded trip in a ${term("headhaul")} and the trip back out a ${term("backhaul")}. A headhaul into a market that mostly consumes often pays well because the backhaul will be poor. Experienced carriers price the trip and the way home together.`),
        ],
        "Why the next load matters",
      ),
      h2("How the game reads a market"),
      p(`To get the reload odds for a market and a trailer type, the game multiplies two things:`),
      steps([
        `<b>Its balance.</b> This compares how much freight of that type the market ships with how much it receives. A market that ships more than it takes in scores above 1, and one that mostly consumes scores below 1. The map sets this number, based on what the towns in the market make and use, and it doesn't change.`,
        `<b>Its board lately.</b> This compares the market's loads per truck with the average of every market. It's smoothed over about ${num(smoothDays, 0)} days (${num(r.reloadSmoothingRounds)} board rounds) so one busy round doesn't swing it. A market that's been busier than usual scores above 1.`,
      ]),
      p(`So 1 is an ordinary market in an ordinary week. The game turns the number into a word, the ${term("reload", "Reload")} word: <b>good</b> at ${num(GOOD_FROM, 2)} or more, <b>fair</b> at ${num(FAIR_FROM, 2)} or more, and <b>poor</b> below that.${openMap ? ` For the word, the average only counts the cities that are open so far. A city that isn't open yet posts no freight, and counting it would make every open market look good.` : ""}`),
      p(`Next to the word, a load can carry a <b>Headhaul</b> or <b>Backhaul</b> mark. The mark compares the word where the load ends with the word where it starts. A backhaul ends in a town with a better word, and a headhaul ends in one with a worse word. A load between two towns with the same word has no mark (${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")}).`),
      julia(`There's nothing wrong with delivering to a poor market. It's just a bad place to finish the week, so plan your next move before you get there.`),
      h2("The empty run it means"),
      p(`The game turns the odds into the number of empty miles a truck can expect to drive before its next load. It works that out in three steps:`),
      list([
        `<b>A short hop.</b> Even in a good market, the next load is rarely at the same dock. Expect about ${mi(b.reloadDeadheadMi)} when the odds are 1, and more as the odds fall (${mi(b.reloadDeadheadMi)} divided by the odds).`,
        `<b>Sometimes, a way out.</b> When the odds are under 1, the chance that a truck gets stuck is the difference between the odds and 1. A stuck truck looks at the markets within ${mi(d.repositionWithinMi)} and runs to the one that pays off best, where the days it saves by not waiting are worth more than the empty miles at ${perMile(r.deadheadFdPerMile)}. If no market beats staying, the truck stays and waits.`,
        `<b>The expected run.</b> The game averages the two by how likely each one is, then keeps the answer between ${mi(b.reloadDeadheadClamp[0])} and ${mi(b.reloadDeadheadClamp[1])}.`,
      ]),
      table(
        ["Reload odds", "Word", "Expected empty run", "Rate factor into it"],
        readings.map((x) => [num(x, 2), x >= GOOD_FROM ? "good" : x >= FAIR_FROM ? "fair" : "poor", mi(expected(x)), `×${num(factor(x), 3)}`]),
        `This assumes the way out is ${mi(exitMi)} away when a truck gets stuck. The last column shows how the destination changes the rate of a load going there (${link("how-rates-are-set", "How rates are set")}).`,
      ),
      bars(
        readings.map((x) => ({ label: `Odds ${num(x, 2)}`, value: expected(x), tone: x >= GOOD_FROM ? ("good" as const) : x >= FAIR_FROM ? ("plain" as const) : ("warn" as const), text: mi(expected(x)) })),
        { caption: "The expected empty run after delivering, at different reload odds." },
      ),
      h3("Looking ahead"),
      p(`A load you book today delivers days from now. When the game works out your break-even for a load, it can look a few days ahead at the destination's season. A market heading into its busy weeks will be easier to reload from than it is today, and one heading into a slow stretch will be harder. How far ahead it looks is your dispatcher's foresight, which is a skill (${link("dispatchers", "Dispatchers")}).${openMap ? ` A city that isn't open yet never counts as a way out, because no truck runs empty to a closed city.` : ""}`),
      h2("Where the odds show up"),
      list([
        `<b>In the rate.</b> A load into a poor market pays more per mile, for two reasons: the destination raises the rate, and part of the expected empty run is added on top. A load into a good market pays a little less.`,
        `<b>In your break-even.</b> The break-even on each load includes part of the expected empty run out of the destination as one of the load's costs (${link("break-even", "Your break-even")}).`,
        `<b>In who gets the loads.</b> When trucks pile up in a market, its shippers offer more of their loads to local carriers first (${link("contracts-and-tenders", "Contracts and tenders")}). If you're just visiting a poor market, you'll wait longer than a local will.`,
      ]),
      example({
        title: "Delivering into a market that mostly consumes",
        lines: [
          { say: `The market's balance for your trailer: it ships ${num(balance * 100)} loads for every 100 it receives`, fig: num(balance, 2) },
          { say: `Its board lately, compared with the country's average`, fig: `×${num(live, 2)}`, op: "×" },
          { say: `Reload odds`, fig: num(odds, 2), op: "=" },
          { say: `The short hop: ${mi(b.reloadDeadheadMi)} ÷ ${num(odds, 2)}`, fig: mi(local) },
          { say: `Chance of getting stuck: 1 − ${num(odds, 2)}`, fig: pct(stuck) },
          { say: `If it's stuck, the run to a better market`, fig: mi(exitMi) },
        ],
        result: { say: `Expected empty run (${pct(1 - stuck)} × ${mi(local)} + ${pct(stuck)} × ${mi(Math.max(local, exitMi))})`, fig: mi(dh), op: "=" },
        note: `The game prices empty miles at ${perMile(r.deadheadFdPerMile)}, so you can expect about ${num(dhFd)} FD of empty running after this delivery. The balance and the board figure are made up for this example. In the game, every market has its own figures.`,
      }),
      inLanes({ screen: "Loads", control: "a load's sheet" }, [
        p(`"Reload at" gives the destination, its word and "about N mi empty to the next", with the Headhaul or Backhaul mark next to it if the load has one. The Rates screen (More › Rates) shows every market's reload figure in its Reload column. A city's card on the map shows the word under "The board right now".`),
      ]),
      h2("What it means for your decisions"),
      list([
        `Price the round trip, not the load. A load that pays a lot into a poor market, followed by a modest one back out, can earn you less than two ordinary loads between good markets.`,
        `Good odds and a good rate together are what you're looking for. Watch for loads into markets that are heating up.`,
        `If you do go into a poor market, know your way out before you arrive. "Where the money is" on the Rates screen counts the empty run to each market for you (${link("reading-the-market", "Reading the market")}). A cheap backhaul out is often better than either running empty or waiting (${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town", "three-ways-out")}).`,
        `A market's word changes. Busy weeks raise the board half of the odds. The other half, the balance, never moves.`,
      ]),
      h2("Common mistakes"),
      list([
        `Sorting the board by rate alone. The highest rates often go to the hardest places to leave.`,
        `Reading "poor" as "never go there". The rate already pays you for part of the empty run, and sometimes that's enough.`,
        `Expecting the word to be the same for every trailer. A market can be good for reefers (refrigerated trailers) and poor for vans.`,
      ]),
      p(`Before this: ${link("lanes-and-empty-miles", "Lanes and empty miles")} and ${link("how-rates-are-set", "How rates are set")}. Next: ${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")}, ${link("seasons", "Seasons")} and ${link("reading-the-market", "Reading the market")}.`),
    ],
  });
};
