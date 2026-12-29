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
    ? `In the shared world, every company on the list belongs to another player. The game doesn't run any there, so every row has the Player chip. In a test world, the list is you and the ${standInsSaid(cfg, "stand-in carriers")}, which are marked Game-run.`
    : `The list has every company in the world, both carriers and brokers. Players' companies are marked Player, and the ones the game runs are marked Game-run.`;

  return article({
    id: "intel",
    section: "companies",
    title: "Intel",
    summary: "What you can learn about any other company and what stays private, how to find a company, what its page shows, and where loads went unhauled this week.",
    level: "game",
    body: [
      p(
        `${term("intel", "Intel")} is the screen for looking at other companies. Every company sees every other company the same way, and you can see your own the way others do. It shows how big a company is, where it ranks and what its record looks like. It never shows how much money is in the bank.`,
      ),
      fromZero(
        [
          p(
            `Real carriers and brokers check each other out before they do business. Public records show whether a company has its authority (its license to haul or broker freight), how old it is, its safety rating and its inspection history. A broker looks at those before giving a carrier a load. A carrier asks around about how a broker pays before hauling for it. Bank balances aren't public.`,
          ),
        ],
        "What the trade can see",
      ),
      h2("What's shown, and what never is"),
      table(
        ["Shown for every company", "Never shown"],
        [
          ["Its home city, whether it's a carrier or a broker, and whether a player or the game runs it", "Cash"],
          ["Its trucks, trailers by type and drivers", "What the company is worth"],
          ["How many businesses and facilities it owns", "Its loans and debts"],
          [link("miles", "Miles"), "Its stake"],
          ["Last month's revenue, loads and share delivered on time", "This month's money, live"],
          ["Its safety rating and alerts, insurance band and credit band", "Its bids and its plans"],
          ["Its authority's age and status, and any past revocations", ""],
        ],
        "The only money you see is last month's, so it's always a month behind.",
      ),
      p(`Last month's figures are set when the month closes: how much money came in, how many loads were delivered and how many of those were on time. A company doesn't have a record until its first month closes.`),
      h2("Every company"),
      p(`${who}`),
      list([
        `<b>Find</b> a company by name.`,
        `<b>Filter</b> to your hub, any other hub, players only or brokers only.`,
        `<b>Sort</b> by Miles, trucks or last month's result.`,
      ]),
      p(`Each row shows the company's name, its chips and a short line. For a carrier, the line has its home, trucks and Miles. For a broker, it has its home and credit band.`),
      h2("A company's page"),
      p(`Tap a row to open that company's page. From the top, it shows:`),
      list([
        `<b>Who it is.</b> Whether a player or the game runs it, whether it's a carrier or a broker, and where its home is. For a broker, you also see its credit band, whether it's bonded, and its ${link("vetting", "vetting")}.`,
        `<b>Running.</b> Its trucks, trailers by type and drivers, and how many of each kind of business and facility it owns.`,
        `<b>You and them.</b> Their figures next to yours: trucks, ${seasons ? "Miles this season" : "Miles"}, place in the Miles race, this week's loads and on-time deliveries, and last month.`,
        `<b>How they've grown.</b> How many loads it delivered in each of the last several weeks, and how many trucks it has now compared to when your screen first saw it.`,
        `<b>How reliable.</b> Last month's revenue, loads and share on time; its safety rating and alerts; its insurance band (clean, surcharged or heavily surcharged); its credit band, where A is best and E is worst; and its authority's age and status.`,
        `<b>Make it a rival.</b> You'll see this on a carrier's page. ${link("rivals-and-ranks", "Rivals and ranks")} explains the race.`,
        `<b>Their loads on the board.</b> You'll see this on a broker's page. It opens the Loads board filtered to what that broker has posted, ready for you to book or bid on.`,
      ]),
      h3("How others see you"),
      p(
        `How others see you, a link on Intel, opens your own page the way any other company sees it. It also has a few lines that only you can see: what terms your credit band gets you on a truck loan, whether any broker's vetting turns you away and why, and how your insurance premium compares to what a company with a clean record pays. "Your full books" takes you to the Company screen, which has every figure behind the bands. ${link("your-company-page", "Your company's page")} covers those.`,
      ),
      julia(`Everyone can see your safety record and how often you're on time. Nobody can see your bank balance. Run your company accordingly.`),
      ...(windows
        ? [
            h2("Lost loads this week", "lost-loads"),
            p(
              `A section on Intel, which you tap to open, lists the cities where the game's shippers lost the most loads this week. A lost load is one that nobody booked before its pickup closed. ${lostLifts ? `Next to each city, you'll see how much that has lifted the rates the shippers there post next. Every one of those is a load that a carrier could have had. ${link("how-rates-are-set", "How rates are set")} explains why the rates go up.` : `Every one of those is a load that a carrier could have had. Losing one doesn't lift what gets posted there next, because a lost load stops counting once it's gone. What a load pays depends on how many loads are waiting and how many trucks are free near the city right now (${link("how-rates-are-set", "How rates are set")}).`}`,
            ),
            ...(om.enabled ? [p(`Only open cities post freight, so only open cities show up here. ${link("the-map-opens-city-by-city", "The map opens city by city")} explains how a city opens.`)] : []),
          ]
        : []),
      h2("The freight economy"),
      p(`The last section is the world's public monthly report. It shows rates, loads and costs for all the companies together, and it never shows any one company's figures. ${link("the-open-economy", "The open economy")} walks you through it.`),
      inLanes({ screen: "More › Intel", control: "Your rivals; Every company; a company's page; Lost loads; The freight economy" }, [
        p(`Intel shows your rivals first, then Every company with its count, then the sections you tap to open.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Check a broker before you haul for it.</b> Look at its credit band, whether it's bonded, and how long it has had its authority.`,
        `<b>Check what shippers and brokers see when they look at you.</b> A safety alert or an insurance surcharge shows on your page to everyone.`,
        `<b>Watch the list of lost loads.</b> A city losing freight is a city where carriers are short${lostLifts || !windows ? ", and rates are on the way up" : `. The loads already gone don't lift its rates, so check what's waiting there now before you send a truck`}.`,
        `<b>Size up the competition in a market.</b> Filter to a hub to see who's based there and how big they are.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Reading last month as this month.</b> The figures are a month behind on purpose.`,
        `<b>Thinking more trucks means a stronger company.</b> Last month's record tells you more about how a company is doing.`,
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
