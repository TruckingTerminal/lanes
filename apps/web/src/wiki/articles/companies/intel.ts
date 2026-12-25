import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
import { lostFreightLifts } from "../../../rateset.js";
import { article, fromZero, h2, h3, inLanes, julia, link, list, p, table, term } from "../../kit.js";

/** K2: Intel: what every company can see of every other, the list, a company's page, and where loads went unhauled. */
export default (cfg: EconomyConfig) => {
  const humansOnly = cfg.population.humansOnly.enabled;
  const windows = cfg.windows.enabled;
  const seasons = cfg.seasonClose.enabled;
  const om = cfg.freight.openMap;
  const lostLifts = lostFreightLifts(cfg);

  const who = humansOnly
    ? `In the shared world every company on the list is another player's: the game runs none there, so every row carries the Player chip. In a test world the list is you and the ${standInsSaid(cfg, "stand-in carriers")}, marked AI.`
    : `The list holds every company in the world: players' companies, marked Player, and the ones the game runs, marked AI. Carriers and brokers both.`;

  return article({
    id: "intel",
    section: "companies",
    title: "Intel",
    summary: "What you can learn about any other company and what stays private, how to find one, what its page shows, and where loads went unhauled this week.",
    level: "game",
    body: [
      p(
        `${term("intel", "Intel")} is the screen for looking at other companies. Every company sees every other the same way, and sees itself the way others do. It shows size, standing and record; it never shows money in the bank.`,
      ),
      fromZero(
        [
          p(
            `Real carriers and brokers check each other before they do business. Public records show a company's authority, its age, its safety rating and inspection history. A broker deciding whether to load a carrier looks at those; a carrier deciding whether to haul for a broker asks around about how it pays. Bank balances aren't public.`,
          ),
        ],
        "What the trade can see",
      ),
      h2("What's shown, and what never is"),
      table(
        ["Shown for every company", "Never shown"],
        [
          ["Its home city, carrier or broker, player or AI", "Cash"],
          ["Trucks, trailers by type, drivers", "What the company is worth"],
          ["Businesses and facilities it owns, as counts", "Loans and debts"],
          [link("miles", "Miles"), "Its stake"],
          ["Last month: revenue, loads, share on time", "This month's money, live"],
          ["Safety rating and alerts, insurance band, credit band", "Its bids, its plans"],
          ["Authority: age, status, past revocations", ""],
        ],
        "Money shows only as last month's record, a month behind.",
      ),
      p(`The last month comes from the month's close: what came in, the loads delivered and how many were on time. Before a company's first month closes, it has no record yet.`),
      h2("Every company"),
      p(`${who}`),
      list([
        `<b>Find</b> by name.`,
        `<b>Filter</b> to your hub, any hub, players only or brokers only.`,
        `<b>Sort</b> by Miles, trucks or last month's result.`,
      ]),
      p(`Each row gives the company's name, its chips and a line: home, trucks and Miles for a carrier; home and credit band for a broker.`),
      h2("A company's page"),
      p(`Tap a row and its page opens. From the top:`),
      list([
        `<b>Who it is.</b> Player or AI, carrier or broker, its home. A broker's credit band, whether it's bonded, and its ${link("vetting", "vetting")}.`,
        `<b>Running.</b> Its trucks, trailers by type and drivers, and the kinds of businesses and facilities it owns, as counts.`,
        `<b>You and them.</b> Trucks, ${seasons ? "Miles this season" : "Miles"}, place in Miles, loads and on time this week, and last month, side by side with yours.`,
        `<b>How they've grown.</b> Its loads a week over the last weeks, and its trucks now against when your screen first saw it.`,
        `<b>How reliable.</b> Last month's revenue, loads and share on time; its safety rating and alerts; its insurance band (clean, surcharged or heavily surcharged); its credit band, A best to E worst; and its authority's age and status.`,
        `<b>Make it a rival</b>, for a carrier. ${link("rivals-and-ranks", "Rivals and ranks")} explains the race.`,
        `<b>Their loads on the board</b>, for a broker: the Loads board filtered to what it has posted, ready to book or bid on.`,
      ]),
      h3("How others see you"),
      p(
        `How others see you, a link on Intel, opens your own page as any other company sees it, plus a few lines only you see: what your credit band gets you on a truck loan, whether any broker's vetting turns you away and why, and how your insurance premium compares with a clean record's. "Your full books" goes on to the Company screen with every figure behind the bands. ${link("your-company-page", "Your company's page")} covers those.`,
      ),
      julia(`Everyone can read your safety record and your on-time share. Nobody can read your bank balance. Run the company accordingly.`),
      ...(windows
        ? [
            h2("Lost loads this week", "lost-loads"),
            p(
              `A fold on Intel lists the cities where the game's shippers lost the most loads this week: loads nobody booked before their pickup closed. ${lostLifts ? `Beside each, how much that has lifted the rates the shippers there post next. Freight that went unhauled is freight a carrier could have had; ${link("how-rates-are-set", "How rates are set")} explains the lift.` : `Freight that went unhauled is freight a carrier could have had. It doesn't lift what's posted there next: a lost load stops counting once it's gone, and pay follows the loads waiting and the trucks free near the city right now (${link("how-rates-are-set", "How rates are set")}).`}`,
            ),
            ...(om.enabled ? [p(`Only open cities post freight, so only open cities appear. ${link("the-map-opens-city-by-city", "The map opens city by city")}.`)] : []),
          ]
        : []),
      h2("The freight economy"),
      p(`The last fold is the world's public monthly report: rates, loads and costs for all companies together, nobody's own. ${link("the-open-economy", "The open economy")} reads it in full.`),
      inLanes({ screen: "More › Intel", control: "Your rivals; Every company; a company's page; Lost loads; The freight economy" }, [
        p(`Intel shows your rivals first, then Every company with its count, then the folds.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Check a broker before you haul for it.</b> Credit band, bonded or not, and how long its authority has stood.`,
        `<b>Check what shippers and brokers see of you.</b> A safety alert or a surcharge shows on your page to everyone.`,
        `<b>Watch the lost-loads fold.</b> A city losing freight is a city where carriers are short${lostLifts || !windows ? ", and rates are on the way up" : `. The loads already gone don't lift its rates, so read what's waiting there now before you send a truck`}.`,
        `<b>Size up a market's competition.</b> Filter to a hub to see who's based there and how big they are.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Reading last month as this month.</b> It's a month behind by design.`,
        `<b>Reading truck counts as strength.</b> Last month's record says more about how a company is doing.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("rivals-and-ranks", "Rivals and ranks")}.`,
        `Next: ${link("your-company-page", "Your company's page")}, ${link("radio-and-news", "Radio and news")}.`,
        `Alongside: ${link("safety-record", "Your safety record")}, ${link("credit-and-loans", "Credit and loans")}, ${link("vetting", "Vetting")}.`,
      ]),
    ],
  });
};
