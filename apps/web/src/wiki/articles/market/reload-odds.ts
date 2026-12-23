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
    summary: "How easily a truck finds its next load where it delivers, how the game turns that into an expected empty run, and why it's in every rate.",
    level: "game",
    body: [
      p(`Every load ends somewhere, and your truck is still there when it does. ${term("reload-odds", "Reload odds")} say how easily a truck of your trailer type finds its next load at that market. They're in the price of every load, in your break-even, and on the load's sheet before you book.`),
      fromZero(
        [
          p(`Freight doesn't flow evenly. Some places make things: ports, farm country, factory towns. Others mostly consume: big cities at the end of the line, resort states. A truck that hauls into a place that ships little out has to wait for a load or drive empty to find one. Those empty miles are ${term("deadhead")}.`),
          p(`Carriers call the loaded trip in a ${term("headhaul")} and the trip back out a ${term("backhaul")}. A headhaul into a consuming market often pays well exactly because the backhaul will be poor. Experienced carriers price the trip and the way home together.`),
        ],
        "Why the next load matters",
      ),
      h2("How the game reads a market"),
      p(`Reload odds for a market and trailer type are two things multiplied:`),
      steps([
        `<b>Its balance.</b> How much freight of that type the market ships against what it receives. A market that ships more than it takes in reads above 1; one that mostly consumes reads below. This is fixed by the map: what the places under the market make and use.`,
        `<b>Its board lately.</b> The market's loads per truck, smoothed over about ${num(smoothDays, 0)} days (${num(r.reloadSmoothingRounds)} board rounds) so one busy round doesn't swing it, against the average of every market. A market busier than usual lately reads above 1.`,
      ]),
      p(`So 1 is an ordinary market on an ordinary week. The page puts a word on it, the ${term("reload", "Reload")} word: <b>good</b> from ${num(GOOD_FROM, 2)}, <b>fair</b> from ${num(FAIR_FROM, 2)}, <b>poor</b> under that.${openMap ? ` For the word, the average is that of the cities open so far: a city not open yet posts no freight, and counting it would make every open market look good.` : ""}`),
      p(`Beside the word a load can carry a <b>Headhaul</b> or <b>Backhaul</b> mark. That one compares the word where the load ends with the word where it starts: a backhaul ends at a better word, a headhaul at a worse one, and a load between two towns of the same word carries no mark (${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")}).`),
      julia(`A poor market isn't a bad delivery. It's a bad place to finish the week. Plan the next move before you get there.`),
      h2("The empty run it means"),
      p(`The game turns the odds into the empty miles a truck can expect to run before its next load:`),
      list([
        `<b>A short hop.</b> Even in a good market the next load is rarely at the same dock: about ${mi(b.reloadDeadheadMi)} at odds of 1, longer as the odds fall (${mi(b.reloadDeadheadMi)} divided by the odds).`,
        `<b>Sometimes, a way out.</b> Under 1, the shortfall is the chance a truck gets stuck. Then it runs to the market that pays best to run to: the one, within ${mi(d.repositionWithinMi)}, where the days saved waiting beat the cost of the empty miles at ${perMile(r.deadheadFdPerMile)}. If no market beats staying, it stays and waits.`,
        `<b>The expectation.</b> The two blended by their chances, and held between ${mi(b.reloadDeadheadClamp[0])} and ${mi(b.reloadDeadheadClamp[1])}.`,
      ]),
      table(
        ["Reload odds", "Word", "Expected empty run", "Rate factor into it"],
        readings.map((x) => [num(x, 2), x >= GOOD_FROM ? "good" : x >= FAIR_FROM ? "fair" : "poor", mi(expected(x)), `×${num(factor(x), 3)}`]),
        `With a way out ${mi(exitMi)} away when a truck gets stuck. The last column is the destination's factor in the rate of a load going there (${link("how-rates-are-set", "How rates are set")}).`,
      ),
      bars(
        readings.map((x) => ({ label: `Odds ${num(x, 2)}`, value: expected(x), tone: x >= GOOD_FROM ? ("good" as const) : x >= FAIR_FROM ? ("plain" as const) : ("warn" as const), text: mi(expected(x)) })),
        { caption: "The expected empty run after delivering, by the market's reload odds." },
      ),
      h3("Looking ahead"),
      p(`A load you book today delivers days from now. When the game prices your break-even for a load, it can look a few days ahead at the destination's season: a market heading into its busy weeks reloads easier then than it does today, and one heading into a lull, harder. How far ahead it looks is your dispatcher's foresight, a skill (${link("dispatchers", "Dispatchers")}).${openMap ? ` A city that isn't open yet is never a way out: no truck runs empty to a closed city.` : ""}`),
      h2("Where the odds show up"),
      list([
        `<b>In the rate.</b> A load into a poor market pays more per mile, twice over: the destination factor, and a share of the expected empty run added on top. Into a good market, a little less.`,
        `<b>In your break-even.</b> The figure on each load counts part of the expected empty run out of the destination as a cost of the load (${link("break-even", "Your break-even")}).`,
        `<b>In who gets the loads.</b> Where trucks pile up, shippers hold more of their loads for local carriers first (${link("contracts-and-tenders", "Contracts and tenders")}). A visitor in a poor market waits longer than a local.`,
      ]),
      example({
        title: "Delivering into a market that mostly consumes",
        lines: [
          { say: `Its balance for your trailer: it ships ${num(balance * 100)} loads for every 100 it receives`, fig: num(balance, 2) },
          { say: `Its board lately, against the country's average`, fig: `×${num(live, 2)}`, op: "×" },
          { say: `Reload odds`, fig: num(odds, 2), op: "=" },
          { say: `The short hop: ${mi(b.reloadDeadheadMi)} ÷ ${num(odds, 2)}`, fig: mi(local) },
          { say: `Chance of getting stuck: 1 − ${num(odds, 2)}`, fig: pct(stuck) },
          { say: `Stuck, the run to a better market`, fig: mi(exitMi) },
        ],
        result: { say: `Expected empty run (${pct(1 - stuck)} × ${mi(local)} + ${pct(stuck)} × ${mi(Math.max(local, exitMi))})`, fig: mi(dh), op: "=" },
        note: `At ${perMile(r.deadheadFdPerMile)}, the figure the game prices empty miles at, that's about ${num(dhFd)} FD of empty running to expect after this delivery. Both inputs are illustrations; the game reads them live for every market.`,
      }),
      inLanes({ screen: "Loads", control: "a load's sheet" }, [
        p(`"Reload at" names the destination with its word and "about N mi empty to the next", with the Headhaul or Backhaul mark beside it where the load has one. The Rates screen (More › Rates) shows every market's reload figure in its Reload column, and a city's card on the map shows the word under "The board right now".`),
      ]),
      h2("What it means for your decisions"),
      list([
        `Price the round trip, not the load. A rich load into a poor market and a modest load out of it can lose to two ordinary loads in good markets.`,
        `Good odds plus a good rate is the find. Watch for loads into markets that are heating up.`,
        `When you do go into a poor market, know your way out before you arrive. The Rates screen's "Where the money is" counts the empty run to each market for you (${link("reading-the-market", "Reading the market")}). A cheap backhaul out often beats both the empty run and the wait (${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town", "three-ways-out")}).`,
        `A market's word changes. Busy weeks lift the second half of the odds; the first half, the balance, never moves.`,
      ]),
      h2("Common mistakes"),
      list([
        `Sorting the board by rate alone. The highest rates often point at the hardest places to leave.`,
        `Treating "poor" as "never". The rate already pays you for part of the empty run; sometimes it pays enough.`,
        `Expecting the word to be the same for every trailer. A market can be good for reefers and poor for vans.`,
      ]),
      p(`Before this: ${link("lanes-and-empty-miles", "Lanes and empty miles")} and ${link("how-rates-are-set", "How rates are set")}. Next: ${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")}, ${link("seasons", "Seasons")} and ${link("reading-the-market", "Reading the market")}.`),
    ],
  });
};
