import type { EconomyConfig } from "@lanes/config";
import { hubs } from "@lanes/data";
import { CLOSED, FIRST_ENTRY, HUB_CARD, mapTrucksPerHub, mapTrucksSaid, NAMING } from "../../../copy.js";
import { article, days, example, h2, h3, inLanes, julia, link, list, mi, num, p, steps, table, term } from "../../kit.js";
import { openingOrder } from "../../openorder.js";
import { ui } from "../../w6b-shared.js";

/**
 * G7, the map opens city by city (freight.openMap). True to engine openMap.ts: the `start` hubs open on the first day and
 * none ever closes (hubOpen, dailyOpenMap); what a closed hub does not do (the file's head: demand.ts planFreight through
 * followTrucks.ts followFactor, freight.ts, contracts.ts, actions.ts buy_facility, businesses.ts buyBusiness and
 * buyTruckStop, actions.ts reposition_truck, board.ts orderMiss, bestExitHub; the page's join, game.ts joinCompany through
 * closedHubRefusal); the window (dailyOpenMap: counted trucks over the open hubs a day, windowDays days, a mean over
 * mapTrucksPerHub, the window empty again after an opening); the trucks counted (countedTrucks, workingTrucks.ts
 * truckWeight); the next hub (nearest by road, ties the larger weight, then the earlier hub: wiki/openorder.ts, held to
 * the engine by apps/web/test/w92-wiki.test.ts); a test world's figure (copy.ts mapTrucksPerHub, mapTrucksSaid, the
 * engine's mapTrucksPerHub); the day a hub opens (followTrucks.ts loadsAtOne counts the open hubs; agents ruleBots.ts
 * admitStandIns homes a stand-in at the open starter with the fewest trucks based there). The screens: ui/ChooseHub.tsx
 * (All hubs lists the closed cities last, a closed starter's card names the starters open today, NAMING.startOpen),
 * ui/CityPane.tsx (CLOSED.shut, the engine's closedHubRefusal line), marketlens.ts and ui/LensKey.tsx (the grey dot).
 */
const ordinal = (n: number): string => {
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${num(n)}${s}`;
};
const and = (xs: string[], word = "and"): string => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${word} ${xs.at(-1)}` : (xs[0] ?? ""));

/** The order table's mark for a starter city, in the city's own cell. */
export const STARTER_MARK = "★";

export default (cfg: EconomyConfig) => {
  const om = cfg.freight.openMap;
  const on = om?.enabled === true;
  const wt = cfg.freight.workingTrucks;
  const working = wt?.enabled === true;
  const follow = cfg.freight.followTrucks?.enabled === true;
  const ho = cfg.population.humansOnly;
  const testWorld = ho?.enabled === true;
  const byName = (id: string) => hubs.find((h) => h.id === id);
  const startHubs = om.start.map((id) => byName(id)!).filter(Boolean);
  const startNames = startHubs.map((h) => h.name);
  const starters = hubs.filter((h) => h.isStarter);
  const allStartersAtStart = startHubs.every((h) => h.isStarter);
  const openStartersAtStart = startHubs.filter((h) => h.isStarter).map((h) => h.name);
  // A closed starter's card names the open starters as the screen does (ui/ChooseHub.tsx openStarterNames: the network's
  // starter list, which is the hub data's order), not in the config's `start` order.
  const cardStarters = hubs.filter((h) => h.isStarter && om.start.includes(h.id)).map((h) => h.name);
  const fig = mapTrucksPerHub(cfg);

  if (!on) {
    // freight.openMap off: every hub is open (openMap.ts hubOpen); a company starts at any starter (game.ts joinCompany).
    return article({
      id: "the-map-opens-city-by-city",
      section: "start",
      title: "The map opens city by city",
      summary: "Whether every city on the map is open in this world, and how a world that opens city by city would work.",
      level: "game",
      body: [
        h2("In this world: every city is open"),
        p(`Every one of the map's ${num(hubs.length)} cities is open from the first day. Each city's shippers post freight, any city can take a delivery, and a new company may make its home in any of the ${num(starters.length)} ${term("starter-city", "starter cities")} (${link("home-hub")} has the choice).`),
        h2("The rule that's switched off here"),
        p(`The game's rules hold a way of opening the map city by city, and this world has it switched off. With it on, a world would start with ${and(startNames)} open, and a city not open yet would post and take no freight from the game's shippers and have nobody based there. Once the open cities averaged more than ${mapTrucksSaid(cfg, "trucks")} each over ${days(om.windowDays)}, the closed city nearest by road to an open one would open, and it would stay open.`),
        p(`Nothing about it touches this world. ${link("who-else-is-out-there")} says who shares the map with you, and ${link("roadmap")} says what the world runs today.`),
      ],
    });
  }

  const order = openingOrder(cfg);
  const closedCount = order.length;
  const laterStarters = order.map((o, k) => ({ ...o, at: k + 1 })).filter((o) => o.starter);
  const first = order[0];
  // How many trucks, counted, the open cities need over the window before the next opens: more than the figure × open cities.
  const sizes = [...new Set([om.start.length, om.start.length + 1, om.start.length + 2, om.start.length + 4, 10, 15, 20, 30, 40, hubs.length - 1])]
    .filter((n) => n >= om.start.length && n < hubs.length)
    .sort((a, b) => a - b);
  const standInsPerCity = testWorld && fig.test !== null && om.start.length > 0 ? ho.standIns / om.start.length : null;
  // A new test world before the first month's arrivals: at most the stand-ins and your truck, against more than the line
  // times the open cities, averaged over the window (openMap.ts dailyOpenMap).
  const beforeArrivals = ho.standIns + 1;
  const firstNeed = fig.test !== null ? fig.test * om.start.length : 0;
  // From the stand-ins' arrivals alone (agents ruleBots.ts admitStandIns: standInsPerMonth each game month, up to the cap),
  // each further city needs the test world's line more trucks counted: at best one city every line ÷ arrivals months.
  const monthsPerCity = testWorld && fig.test !== null && ho.standInsPerMonth > 0 ? fig.test / ho.standInsPerMonth : null;
  // Never faster than one city a window (the count starts again after each opening).
  const paceMonths = monthsPerCity === null ? null : Math.max(monthsPerCity, om.windowDays / cfg.time.daysPerMonth);

  return article({
    id: "the-map-opens-city-by-city",
    section: "start",
    title: "The map opens city by city",
    summary: "Which cities are open when a world begins, what a city not open yet can't do, what opens the next one, the order they open in, and how to plan around it.",
    level: "game",
    body: [
      p(`A new world doesn't open the whole map at once. It starts with a handful of cities, and the rest open one at a time as the trucks in the open ones add up. This page says which cities you start with, what a closed city does and doesn't do, the exact rule that opens the next one, the order they come in, and what you can do with all that.`),

      h2("The first day"),
      p(`A world opens with ${num(om.start.length)} cities: ${and(startNames)}. ${allStartersAtStart ? `Every one of them is a ${term("starter-city", "starter city")}, a city a new company may call home, so you can start in any of them.` : `Of these, ${and(openStartersAtStart)} ${openStartersAtStart.length === 1 ? "is a" : "are"} ${term("starter-city", "starter cities")}, the cities a new company may call home.`} The other ${num(hubs.length - om.start.length)} cities on the map are ${term("closed-city", "closed")}. A city that opens never closes again.`),
      p(`The map has ${num(starters.length)} starter cities in all. ${laterStarters.length > 0 ? `The ones closed on the first day open later in the order below: ${and(laterStarters.map((o) => `${o.name} (${ordinal(o.at)} to open)`))}. Until then none of them can be anyone's home.` : ""}`),

      h2("What a closed city does and doesn't do"),
      p(`A closed city is still on the map, and the roads still run past it. It just isn't a market yet:`),
      table(
        ["At a closed city", "What happens"],
        [
          ["The game's shippers", "Post no freight out of it and send none into it. The towns around it belong to its market, so they're quiet too."],
          ["Contracts", "None is offered, taken, tendered or renewed from or to it, dedicated lanes included."],
          ["A company's home", "Nobody can start there, not even at a starter city. Its card says what opens it instead."],
          ["Facilities", "Can't be bought there, and a facility elsewhere sends it no loads."],
          ["Businesses", "No shop, fuel station, truck stop or dealership can be bought there, and no truck stop built on an interstate site nearer to it than to any other city."],
          ["Empty runs", "No truck runs empty there: not by hand, not on a standing order that names it, and not as a stuck truck's way out."],
        ],
      ),
      p(`So a closed city is somewhere your trucks pass through, never somewhere they work. ${link("when-a-truck-sits")} and ${link("facilities")} say the same from their side.`),

      h2("What opens the next city"),
      p(`Once a game day, the game counts the trucks in the world and divides them by the number of open cities. It keeps the last ${days(om.windowDays)} of those daily figures. When it holds a full ${days(om.windowDays)} and the average over those days is over the line, the next city opens and the count starts again from nothing.`),
      list([
        `<b>The line:</b> ${fig.test !== null ? `${num(fig.shared)} trucks a city in the shared world, and ${num(fig.test)} in a private test world` : `${num(fig.shared)} trucks a city`}.`,
        `<b>Which trucks count:</b> every truck a company runs, owned or leased, yours and everyone else's, wherever it is. A truck that's retired, parked or listed for sale doesn't count.`,
        working
          ? `<b>How much each counts:</b> a ${term("working-truck", "truck at work")}. One with a load in hand counts as one. An idle one counts its loaded miles over the last ${days(wt.days)} divided by ${mi(wt.barMiles)}, at most one, so a truck that sits counts for less each day it sits. A truck new to its company counts nothing until its first load in hand.`
          : `<b>How much each counts:</b> one truck, one count, busy or idle.`,
        `<b>How fast:</b> the count starts again after each opening, so the map opens at most one city in any ${days(om.windowDays)}. With ${num(closedCount)} cities to open, the whole map takes at least ${days(closedCount * om.windowDays)}.`,
      ]),
      p(`Here's what that asks of the world, as the map grows. The figures are the trucks counted, averaged over the ${days(om.windowDays)}; the next city opens when the average is over them.`),
      table(
        fig.test !== null ? ["Cities open", "Trucks counted, shared world", "Trucks counted, test world"] : ["Cities open", "Trucks counted"],
        sizes.map((n) => [num(n), `more than ${num(n * fig.shared)}`, ...(fig.test !== null ? [`more than ${num(n * fig.test)}`] : [])]),
      ),
      ...(standInsPerCity !== null
        ? [
            example({
              title: "A new test world's first city",
              lines: [
                { say: "Stand-in companies a test world opens with, one truck each", fig: num(ho.standIns) },
                { say: "Cities open on the first day", fig: num(om.start.length), op: "÷" },
              ],
              result: { say: "Trucks a city before yours", fig: num(standInsPerCity, Number.isInteger(standInsPerCity) ? 0 : 1), op: "=" },
              note: `That's at the test world's line of ${num(fig.test!)} a city, not over it, and the average over the last ${days(om.windowDays)} has to be over it.${working ? " New trucks count nothing until their first load, so the count starts low and climbs as the stand-ins find work." : ""} ${ho.standInsPerMonth > 0 ? (beforeArrivals <= firstNeed ? `Before the first month's arrivals the world holds at most ${num(beforeArrivals)} trucks, yours included, against more than ${num(firstNeed)} needed, so the first city waits for those arrivals.` : `Before the first month's arrivals the world holds at most ${num(beforeArrivals)} trucks, yours included, against more than ${num(firstNeed)} needed on average, so the first city opens before then only if nearly every truck works from its first days; otherwise it waits for those arrivals.`) : `Your truck pushes the figure up${working ? "; trucks that sit pull it down" : ""}.`} After that, when each city opens depends on how hard everyone works, so it differs from world to world.`,
            }),
          ]
        : []),

      h2("Which city opens next"),
      p(`The city that opens is the closed one nearest by road to any open city. If two are the same distance, the one with more freight opens first, and after that the one earlier in the map's list. Nothing a world does changes this, so every world opens its cities in the same order; only the days differ. Here is that order, from the road miles the game itself uses:`),
      table(
        ["Opens", "City", "Nearest open city then", "Miles"],
        // Four columns, to fit a phone's text column: a starter city is marked in its own cell, and a distance is a bare
        // figure under "Miles", one line each (with "mi" in every cell the table runs a few pixels past the column).
        order.map((o, k) => [ordinal(k + 1), `${o.name}${o.starter ? `&nbsp;${STARTER_MARK}` : ""}`, o.from, num(o.miles)]),
        `${STARTER_MARK} marks a starter city. Miles are by road from the row's nearest open city. From the first day's ${and(startNames)}.`,
      ),
      p(`So the map grows outward from where it starts, one neighbour at a time.${first ? ` ${first.name}, ${mi(first.miles)} from ${first.from}, is first in line.` : ""}`),

      h2("The day a city opens"),
      list([
        `<b>Freight.</b> Its shippers and the towns around it start posting loads, and loads from the open cities can go there.${follow ? ` The country's freight rises by the new city's share at once. Since the game's shippers post in step with the trucks, that extra eases back over the following weeks, so the same freight ends up spread over one more city (${link("a-world-of-players")} explains how freight follows the trucks).` : ""}`,
        `<b>Contracts.</b> Its shippers can offer contracts, and contracts can run to and from it.`,
        `<b>Homes.</b> If it's a starter city, a new company can make its home there from that day.${testWorld && ho.standInsPerMonth > 0 ? " In a test world, the stand-ins that arrive each month go to the open starter with the fewest trucks based there, so a starter that just opened gets the next ones first." : ""} A company already running keeps its home: home is for good.`,
        `<b>Buying.</b> Facilities and businesses can be bought there, and a truck stop built on an interstate site nearer to it than to any other city.`,
        `<b>Trucks.</b> A truck can run empty there, and a standing order that names it starts working.`,
      ]),

      h2("Where you see it"),
      inLanes({ screen: "Map", control: "a city, and the market lens" }, [
        p(`With the ${term("market-lens", "market lens")} on, a closed city is a small grey dot with no glow, and the lens's key reads ${ui(CLOSED.shut)}. Tap the city and its pane says ${ui(CLOSED.shut)} where an open city shows how its market reads, then a line saying it isn't open yet and naming the open cities nearest it by road.`),
      ]),
      // The sheet's title as the page sets it (logic.tsx sheetLine, which types it; no copy constant holds it).
      inLanes({ screen: "Choose your home hub", control: `${FIRST_ENTRY.allHubs}, a city's card` }, [
        p(`${ui(FIRST_ENTRY.allHubs)} lists the open starter cities first, the other open cities busiest first, and the closed ones last, by name, each as ${ui(CLOSED.option(first?.name ?? startNames[0] ?? ""))}. A closed city's card has no market figures, only what opens it. A closed starter's card adds where you can start instead; on the first day it reads "${NAMING.startOpen(cardStarters)}" On an open starter's card, ${ui(HUB_CARD.startHere)} leads on to naming your company there (${link("home-hub")} walks through it).`),
      ]),
      p(`Elsewhere, closed cities simply aren't offered: a truck's list of places to send it and the list of facility sites leave them out, and a business's button at one reads ${ui(CLOSED.shut)}. No screen counts down to the next opening; the table above tells you which city is next, and the trucks on the map tell you how busy the world is.`),

      h2("Planning around it"),
      steps([
        `<b>Choose home from what's open.</b> Home is for good, and only an open starter city can be home. If you'd rather live in a starter city that opens later, you'd have to wait for it.`,
        `<b>Know your next city.</b> The order is fixed: the first closed city in the table opens next, beside the open city named in its row. That's the market about to gain a neighbour.`,
        ...(monthsPerCity !== null
          ? [
              `<b>In a test world, mind the stand-ins' pace.</b> Each new city needs ${num(fig.test!)} more trucks counted, and ${num(ho.standInsPerMonth)} stand-ins arrive a game month, so from their arrivals alone the map can open at best about one city every ${num(paceMonths!, Number.isInteger(paceMonths!) ? 0 : 1)} game months, until they reach their cap of ${num(ho.standInsCap)}. Your own trucks${working ? ", while they work," : ""} speed it up.`,
            ]
          : []),
        `<b>Keep trucks working.</b> ${working ? "Every truck counts toward the next opening by its work, yours included. A busy fleet moves the world along; a parked truck adds nothing, and an idle one less each day." : "Every truck in service counts toward the next opening, yours included; a parked one doesn't."}`,
        `<b>Wait to buy where you can't.</b> A facility or a business in a closed city can't be bought until it opens. Plan the money for the day it does, not before.`,
      ]),
      h3("Common mistakes"),
      list([
        `<b>Waiting for a far starter city.</b> ${laterStarters.length > 0 ? `${laterStarters.at(-1)!.name} is ${ordinal(laterStarters.at(-1)!.at)} in line. ` : ""}A company that waits earns nothing meanwhile.`,
        `<b>Sending a truck toward a closed city.</b> The game won't run it there empty, and no load goes there. Pick an open city nearby instead.`,
        `<b>Counting parked trucks.</b> A parked truck isn't counted${working ? ", and an idle one counts less every day it sits" : ""}.`,
      ]),
      julia(`The map fills in the way a town gets a second diner: once the first one has a queue out the door. Keep your trucks busy and you're part of the queue.`),

      h2("Read next"),
      list([
        `Before: ${link("home-hub", "Choosing your home")}.`,
        `Beside it: ${link("a-world-of-players")}, who fills the open cities.`,
        `Deeper: ${link("who-else-is-out-there")}, ${link("businesses")}, ${link("facilities")} and ${link("the-unlock-ladder")}.`,
      ]),
    ],
  });
};
