import type { EconomyConfig } from "@lanes/config";
import { hubs } from "@lanes/data";
import { POPULATION } from "../../../game.js";
import { mapTrucksSaid, standInsArrive } from "../../../copy.js";
import { loadsWord, localFigures } from "../../../localfreight.js";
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
  const local = localFigures(cfg);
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
      ["Shippers", "Own the freight. They post it on the board or offer it to a broker, and every load starts with one of them.", link("who-moves-freight")],
      ["The lessor", "Leases you a truck with no money down and takes a share of each load's pay. Your first truck usually comes from here.", link("leasing")],
      ["The dealer", "Sells new tractors and trailers, built to order and delivered after a wait.", link("buying-new")],
      ["The used lot", `Sells worn trucks at worn prices, ${lotDays === null ? "after the dealer's wait" : `ready in ${days(lotDays)}`}.`, link("the-used-market")],
      [
        "Equipment Finance",
        efOpen ? "Lends against trucks: a loan to buy one, or cash against one you own." : "Lends you the price of a truck you buy, against that truck. It doesn't lend cash against a truck you already own.",
        link("credit-and-loans"),
      ],
      ["The insurer", "Sells you a policy once you run your own truck, at a price based on your record.", link("insurance")],
      ["The factor", "Pays you for an invoice now, for a cut, so you don't have to wait for the shipper to pay.", link("getting-paid")],
      ["Shops and road service", "Fix what breaks, rebuild what wears out, and tow what stops.", link("wear-and-repair")],
    ],
  );

  const gameCompanies = sw.humansOnly
    ? [
        h2("The companies: people only"),
        p(
          `In the shared world, every company is run by a person, whether it's a carrier or a broker. The game doesn't run any of its own, and it won't add any later, not even to steady the market. When a carrier goes under, its owner can start again. The game doesn't put anyone in its place.`,
        ),
        p(
          `The game has no brokers here, so a shipper that can't find a broker posts its load on the board itself. That's why most of the freight you see comes straight from shippers. A player's brokerage also takes freight from shippers and posts it, and its loads show up right beside the ones from shippers. ${link("brokers")} and ${link("your-brokerage")} explain both sides.`,
        ),
        h3("In a test world: stand-ins"),
        p(
          `A test world is yours alone, so it would be empty without some help. It opens with ${num(cfg.population.humansOnly.standIns)} ${term("stand-in", "stand-ins")}, one-truck carriers run by the game's ${term("rule-bot", "rule bots")}. They're spread across the ${sw.openMap ? "open" : "starter"} cities to give you some competition on the board.${standInsArrive(cfg)} They play by the same rules you do. They're only there for practice, and the shared world doesn't have any.`,
        ),
      ]
    : [
        h2("The companies: people and the game"),
        p(
          `When the shared world opened, it had companies run by the game as well as companies run by people. The game ran ${num(POPULATION.freeOwnerOperators)} one-truck ${term("owner-operator", "owner-operators")}, ${num(POPULATION.fleets)} fleets and ${num(POPULATION.brokers)} brokerages. They're run by ${term("rule-bot", "rule bots")}, simple programs that bid, book and post by the same rules you play by. They use the same board, the same rounds and the same costs, and they can go broke just like you can.${cfg.insolvency.windUpNpcFleets ? " A one-truck owner-operator usually starts again, but a game-run fleet that fails is liquidated (shut down and sold off) and doesn't come back." : " Most start again."}`,
        ),
        p(
          "Those numbers change over time. Companies fail and restart, and fleets grow and shrink, so the counts above are from opening day, not today. Intel lists every company that's in the world now.",
        ),
        ...(dial.enabled
          ? [
              h3("The population dial"),
              p(
                `The ${term("population-dial")} watches one figure for the whole country: how much freight shippers post each day for each truck in service, averaged over ${days(dial.windowDays)}. As long as that figure stays within a set range, the dial does nothing, and the market moves with the seasons. Starting on day ${num(dial.startDay)}, if the figure falls below the range, game-run carriers that fail retire instead of restarting, and the weakest ones wind down, up to ${num(dial.windDownPerWeek)} a week. If it climbs above the range, up to ${num(dial.entrantsPerWeek)} new game-run carriers join each week, each with a leased truck. The dial only affects the game's own carriers. It never touches a person's company, and it never changes freight, cash, rates or costs.`,
              ),
            ]
          : []),
        ...(entry.enabled
          ? [
              h3("New brokerages"),
              p(
                `If brokering pays well for long enough, the game opens a new brokerage, at most ${num(entry.maxPerWeek)} a week. Its page says "New broker" for its first ${days(entry.newLabelDays)}. ${link("brokers")} has the rest.`,
              ),
            ]
          : []),
      ];

  const cities = sw.openMap
    ? [
        h2("Where they are"),
        p(
          `Not every city is open. The world starts with ${joinList(openCities)}. The game's shippers don't send any freight to or from a closed city. It has no contracts, and nobody can be based there or buy anything there. When the open cities average more than ${mapTrucksSaid(cfg, sw.workingTrucks ? "trucks at work" : "trucks")} each for ${days(om.windowDays)}, the nearest closed city by road opens. ${link("the-map-opens-city-by-city")} explains the order.`,
        ),
      ]
    : [
        h2("Where they are"),
        p(
          `All ${num(hubs.length)} cities on the map are open. A new company picks its home from the ${num(starters)} starter cities. A city's page shows who's based there.`,
        ),
      ];

  const freight = sw.followTrucks
    ? [
        h2("How much freight there is"),
        p(
          local
            ? `The game's shippers post freight city by city. Every city aims for a small flow of its own, set by its size, and each truck that works there adds about ${num(ft.perTruckDay, 1)} loads a day. That figure rises and falls by up to ${pct(ft.cycleAmp)} over a slow cycle of ${days(ft.cycleDays)}, but it always stays between ${num(ft.band[0], 2)} and ${num(ft.band[1], 2)} loads a day for each truck. The seasons and the weather still move freight on top of that. A city's freight moves toward its aim by about ${loadsWord(local.stepLoads)} a day at most${local.firstDays > 0 ? `, except in the first ${days(local.firstDays)} after its first truck, when it can grow faster` : ""}. So when a lot of new trucks show up in a city, its board gets thin for a while before the freight catches up. ${link("booms-and-busts")} explains the cycle, and ${link("the-map-opens-city-by-city")} has the figures for each city.`
            : `The game's shippers post enough freight to match the trucks at work. Once a day, the game counts the trucks in service and sets a target of about ${num(ft.perTruckDay, 1)} loads a day for each one. The target rises and falls by up to ${pct(ft.cycleAmp)} over a slow cycle of ${days(ft.cycleDays)}, but it always stays between ${num(ft.band[0], 2)} and ${num(ft.band[1], 2)} loads a day for each truck. The seasons and the weather still move freight on top of that. The amount of freight moves toward the target a little each day, by at most about ${pct(monthUp)} up or ${pct(monthDown)} down over a game month. So when a lot of new trucks show up, the board gets thin for a while before the freight catches up. ${link("booms-and-busts")} explains the cycle.`,
        ),
        ...(sw.workingTrucks
          ? [
              p(
                `A truck counts for the work it does, not just for being there. A truck with a load counts as one. An idle truck counts as its loaded miles over the last ${days(wt.days)} divided by ${mi(wt.barMiles)}, up to one. When a fleet sits, its recent miles run out, so it adds less and less to the count and brings in less freight.`,
              ),
            ]
          : []),
      ]
    : [
        h2("How much freight there is"),
        p(
          `How much freight the game's shippers post depends on demand: each city's size and industries, the seasons and the long cycle. ${link("seasons-and-cycles")} and ${link("booms-and-busts")} explain what moves it. The price depends on the trucks chasing that freight. More idle trucks in a city push its rates down, and fewer push them up (${link("how-rates-are-set")}).`,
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
        "Your trucks are never out there alone. Shippers make the freight, brokers sell it, and other carriers bid on it. Behind the scenes, other businesses lease and sell trucks, lend money, sell insurance and make repairs. Some of those are people like you, and some are the game. This page tells you which is which in your world.",
      ),
      h2("The game's own businesses"),
      p(
        "You don't race these companies. They're always open, they're the same for everyone, and they never show up in Ranks.",
      ),
      services,
      ...gameCompanies,
      ...cities,
      ...freight,
      h2("Telling them apart"),
      inLanes(
        { screen: "More › Intel", control: "a company's row" },
        p(
          `Every company's page tells you who runs it: <b>Player</b> or <b>Game-run</b>, then <b>Carrier</b> or <b>Broker</b>, then its home city. You can also filter Intel's list to show only players. The name alone won't tell you. The game makes up names for its companies when they form, and people name their own. ${link("intel")} covers the screen.`,
        ),
      ),
      list([
        "A company run by the game plays by the same rules you do and pays the same costs.",
        "A person can own a carrier and a brokerage. The two pages link to each other, so anyone can see they have the same owner.",
        "Nobody else sees your net worth. They see your size, your record and your rank. " + link("your-company-page") + " shows you what's on the page they get.",
      ]),
      julia(
        sw.humansOnly
          ? "Everyone you bid against is a person with a coffee and an opinion. Some of them will undercut you on principle. Let them. Principle doesn't pay for diesel."
          : "Don't worry about who's on the other side of a bid. Know your break-even before you type your number, and the rest is just driving.",
      ),
    ],
  });
};
