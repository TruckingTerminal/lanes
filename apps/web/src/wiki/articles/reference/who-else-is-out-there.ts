import type { EconomyConfig } from "@lanes/config";
import { hubs } from "@lanes/data";
import { POPULATION } from "../../../game.js";
import { mapTrucksSaid, standInsArrive } from "../../../copy.js";
import { article, days, h2, h3, inLanes, julia, link, list, mi, num, p, pct, table, term } from "../../kit.js";
import { worldSwitches } from "../../w6b-shared.js";

/**
 * R11, who else is out there. True to apps/web/src/game.ts openingPopulation and POPULATION (the companies a world
 * opens with), config population.humansOnly (none in the shared world; stand-ins in a test world; agents ruleBots.ts
 * gameJoins stops every way a game-run company joins), engine population.ts (the dial, on rule-bot carriers only),
 * brokerEntry.ts (new game-run brokerages, which read the game's own brokers' margins: none with humansOnly on),
 * freight.ts tenderToBroker (a load with no broker to take it stays on the board as the shipper's own), companyNames.ts
 * (invented names), and freight.openMap / followTrucks / workingTrucks.
 */
export default (cfg: EconomyConfig) => {
  const sw = worldSwitches(cfg);
  const dial = cfg.population.dial;
  const entry = cfg.brokerRisk.entry;
  const om = cfg.freight.openMap;
  const ft = cfg.freight.followTrucks;
  const wt = cfg.freight.workingTrucks;
  // followTrucks' caps are per month, taken a day at a time (a day's step is the cap over the month's days): compounded.
  const md = cfg.time.daysPerMonth;
  const monthUp = (1 + ft.growthCapPerMonth / md) ** md - 1;
  const monthDown = 1 - (1 - ft.fallCapPerMonth / md) ** md;
  const cityName = (id: string) => hubs.find((h) => h.id === id)?.name ?? id;
  const openCities = om.start.map(cityName);
  const joinList = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs.join(""));
  const starters = hubs.filter((h) => h.isStarter).length;
  // Checker (w6b): the used lot's wait (dealerships.ts lotDeliveryDays: usedMarket.npcLot.deliveryDays when set), and
  // Equipment Finance's loans against an owned truck, shut while the lending pools stand down (finance.ts, pools.ts poolsOn).
  const lotDays = cfg.usedMarket.npcLot.deliveryDays;
  const pay = cfg.token.payment;
  const poolsOn = cfg.token.pools.enabled && !(pay.enabled && pay.factoring.contract.enabled);
  const efOpen = !(cfg.equipmentFinance.closedWithPools && !poolsOn);

  const services = table(
    ["Who", "What they do for you", "Read more"],
    [
      ["Shippers", "Own the freight and post it on the board, or tender it to a broker. Every load starts with one.", link("who-moves-freight")],
      ["The lessor", "Leases you a truck with no money down and takes a share of each load's pay. Your first truck usually comes from here.", link("leasing")],
      ["The dealer", "Sells new tractors and trailers, built to order and delivered after a wait.", link("buying-new")],
      ["The used lot", `Sells worn trucks at worn prices, ${lotDays === null ? "after the dealer's wait" : `ready in ${days(lotDays)}`}.`, link("the-used-market")],
      [
        "Equipment Finance",
        efOpen ? "Lends against trucks: a loan to buy one, or cash against one you own." : "Lends you the price of a truck you buy, against that truck. It doesn't lend cash against a truck you already own.",
        link("credit-and-loans"),
      ],
      ["The insurer", "Writes your policy once you run your own truck, priced on your record.", link("insurance")],
      ["The factor", "Pays an invoice now, for a cut, instead of when the shipper pays.", link("getting-paid")],
      ["Shops and road service", "Fix what breaks, rebuild what wears out, and tow what stops.", link("wear-and-repair")],
    ],
  );

  const gameCompanies = sw.humansOnly
    ? [
        h2("The companies: people only"),
        p(
          `In the shared world every company, carrier or broker, is run by a person. The game runs none of its own, and none joins later: no newcomers, no companies added to steady the market. When a carrier goes under, its owner may start again; nobody is put in its place.`,
        ),
        p(
          `With no game-run brokers, a shipper that can't find a broker posts its load on the board itself, so most of the freight you see comes straight from shippers. A person's brokerage takes freight from shippers and posts it too, and its loads sit beside the shippers' own. ${link("brokers")} and ${link("your-brokerage")} explain both sides.`,
        ),
        h3("In a test world: stand-ins"),
        p(
          `A test world is yours alone, so it would be empty without help. It opens with ${num(cfg.population.humansOnly.standIns)} ${term("stand-in", "stand-ins")}: one-truck carriers run by the game's ${term("rule-bot", "rule bots")}, spread over the ${sw.openMap ? "open" : "starter"} cities, to give the board some competition.${standInsArrive(cfg)} They play by the same rules you do. They're there for practice; the shared world has none.`,
        ),
      ]
    : [
        h2("The companies: people and the game"),
        p(
          `The shared world opened with companies run by the game beside the people's: ${num(POPULATION.freeOwnerOperators)} one-truck ${term("owner-operator", "owner-operators")}, ${num(POPULATION.fleets)} fleets and ${num(POPULATION.brokers)} brokerages. They're run by ${term("rule-bot", "rule bots")}, simple programs that bid, book and post by the same rules you play by: the same board, the same rounds, the same costs. They go broke the way you can.${cfg.insolvency.windUpNpcFleets ? " A one-truck owner-operator usually starts again; a game-run fleet that fails is wound up for good." : " Most start again."}`,
        ),
        p(
          "Their numbers drift. Companies fail and restart, and fleets grow and shrink, so the counts above describe the opening day, not today. Intel lists every company now in the world.",
        ),
        ...(dial.enabled
          ? [
              h3("The population dial"),
              p(
                `The ${term("population-dial")} watches one figure for the whole country: the freight shippers post a day for each truck in service, averaged over ${days(dial.windowDays)}. While it stays inside its band, the dial does nothing and the seasons swing the market as they will. From day ${num(dial.startDay)}, when the figure falls under the band, failed game-run carriers retire instead of restarting and the weakest wind down, up to ${num(dial.windDownPerWeek)} a week. When it climbs over the band, up to ${num(dial.entrantsPerWeek)} new game-run carriers a week join on the lease. The dial touches only the game's own carriers: never a person's company, never freight, cash, rates or costs.`,
              ),
            ]
          : []),
        ...(entry.enabled
          ? [
              h3("New brokerages"),
              p(
                `When brokering pays well for long enough, the game opens a new brokerage of its own, at most ${num(entry.maxPerWeek)} a week. Its page says "New broker" for its first ${days(entry.newLabelDays)}. ${link("brokers")} has the rest.`,
              ),
            ]
          : []),
      ];

  const cities = sw.openMap
    ? [
        h2("Where they are"),
        p(
          `Not every city is open. The world starts with ${joinList(openCities)}. A closed city ships and receives no freight from the game's shippers, offers no contracts, and nobody is based or buys anything there. When the open cities average more than ${mapTrucksSaid(cfg, sw.workingTrucks ? "trucks at work" : "trucks")} each for ${days(om.windowDays)}, the closed city nearest by road opens. ${link("the-map-opens-city-by-city")} explains the order.`,
        ),
      ]
    : [
        h2("Where they are"),
        p(
          `Every one of the map's ${num(hubs.length)} cities is open. A new company picks its home among the ${num(starters)} starter cities. A city's page shows who's based there.`,
        ),
      ];

  const freight = sw.followTrucks
    ? [
        h2("How much freight there is"),
        p(
          `The game's shippers post freight to match the trucks at work. Once a day the game counts the trucks in service and aims its shippers at about ${num(ft.perTruckDay, 1)} loads a day for each, swung up and down by up to ${pct(ft.cycleAmp)} over a slow cycle of ${days(ft.cycleDays)}, and kept between ${num(ft.band[0], 2)} and ${num(ft.band[1], 2)} loads a day a truck. The seasons and the weather still move freight on top of that. The shippers' volume moves toward the target a little each day, at most about ${pct(monthUp)} up or ${pct(monthDown)} down over a game month, so a rush of new trucks thins the board for a while before the freight catches up. ${link("booms-and-busts")} has the cycle.`,
        ),
        ...(sw.workingTrucks
          ? [
              p(
                `A truck counts by its work, not by its existence: a truck with a load counts as one, and an idle one counts as its loaded miles over the last ${days(wt.days)} divided by ${mi(wt.barMiles)}, at most one. A fleet that sits adds less and less to the count as its recent miles run out, so it draws less freight.`,
              ),
            ]
          : []),
      ]
    : [
        h2("How much freight there is"),
        p(
          `The game's shippers post freight by their own demand: each city's size and trades, the seasons and the long cycle. ${link("seasons-and-cycles")} and ${link("booms-and-busts")} say what moves it. The trucks chasing that freight move the price: more trucks idle in a city push its rates down, fewer push them up (${link("how-rates-are-set")}).`,
        ),
      ];

  return article({
    id: "who-else-is-out-there",
    section: "reference",
    title: "Who else is out there",
    summary: "Which companies share the world with you, who runs them, and which of the game's own businesses you deal with every day.",
    level: "reference",
    body: [
      p(
        "Your trucks never work alone. Shippers make the freight, brokers sell it, other carriers bid for it, and a row of businesses behind the scenes leases, sells, lends, insures and repairs. Some of those are people like you; some are the game. This page says which is which, in the world you're reading it for.",
      ),
      h2("The game's own businesses"),
      p(
        "These aren't companies you race. They're the market's furniture, always open, the same for everyone, and they never appear in Ranks.",
      ),
      services,
      ...gameCompanies,
      ...cities,
      ...freight,
      h2("Telling them apart"),
      inLanes(
        { screen: "More › Intel", control: "a company's row" },
        p(
          `Every company's page says who runs it: <b>Player</b> or <b>AI</b>, then <b>Carrier</b> or <b>Broker</b>, then its home city. Intel's list has a filter for players only. Names don't tell you: the game's companies have invented names drawn when they form, and people name their own. ${link("intel")} covers the screen.`,
        ),
      ),
      list([
        "A company run by the game plays by your rules and pays the same costs.",
        "A person's company may own a brokerage too. The two pages link to each other: common ownership is public.",
        "Nobody sees your net worth. Others see your size, your record and your rank, as the page they get shows; see " + link("your-company-page") + ".",
      ]),
      julia(
        sw.humansOnly
          ? "Everyone you bid against is a person with a coffee and an opinion. Some of them will undercut you on principle. Let them; principle doesn't pay for diesel."
          : "Whoever is on the other side of a bid, the board only reads the number. Know your break-even before you type yours, and the rest is just driving.",
      ),
    ],
  });
};
