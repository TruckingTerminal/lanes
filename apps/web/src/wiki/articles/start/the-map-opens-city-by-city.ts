import type { EconomyConfig } from "@lanes/config";
import { hubs } from "@lanes/data";
import { CLOSED, FIRST_ENTRY, HUB_CARD, mapTrucksPerHub, mapTrucksSaid, NAMING } from "../../../copy.js";
import { cityOf, loadsWord, localFigures, opensCityByCity } from "../../../localfreight.js";
import { article, bars, days, example, h2, h3, inLanes, julia, link, list, mi, num, p, pct, steps, table, term } from "../../kit.js";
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
 *
 * With freight.localFreight on no city is ever closed, and the page says so under the same address (everyCityOpen, below):
 * each city's floor, limit and pace, what a truck adds and where it counts, true to engine localFreight.ts through
 * localfreight.ts localFigures (held to the engine by apps/web/test/map1d-local.test.ts).
 */
const ordinal = (n: number): string => {
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${num(n)}${s}`;
};
const and = (xs: string[], word = "and"): string => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${word} ${xs.at(-1)}` : (xs[0] ?? ""));

/** The order table's mark for a starter city, in the city's own cell. */
export const STARTER_MARK = "★";

/** The cities the table of floors and limits shows, the largest first: some a company can start in, and some smaller ones. */
const SHOWN = ["CHI", "DAL", "ATL", "MEM", "PHX", "DEN", "SLC", "OMA", "FAR"] as const;

/** The article with freight.localFreight on: every city open, and each city's freight by the trucks that work there. */
function everyCityOpen(cfg: EconomyConfig) {
  const f = localFigures(cfg)!;
  const wt = cfg.freight.workingTrucks;
  const working = wt?.enabled === true;
  const starters = hubs.filter((h) => h.isStarter);
  const one = (x: number) => num(x, 1);
  const MEM = cityOf("MEM");
  const FAR = cityOf("FAR");
  const TRUCKS = 5;
  const away = TRUCKS * f.homeShare;
  const toAim = Math.ceil((TRUCKS * f.perTruck) / f.stepLoads);
  return article({
    id: "the-map-opens-city-by-city",
    section: "start",
    title: "Every city is open, and freight follows the trucks",
    summary: "Why every city on the map is open from the first day, how much freight a quiet city posts, how trucks bring more of it, how fast that happens, and how to plan around it.",
    level: "game",
    body: [
      p(`Every one of the map's ${num(hubs.length)} cities is open from a world's first day. You never have to unlock one. What's different from city to city is how much freight there is. That depends on the city's size and on the trucks that work there. This page shows you what a quiet city posts, how trucks bring more, how long it takes, and how to use all that.`),

      h2("What you can do in any city"),
      list([
        `<b>Haul.</b> Shippers in every city post loads, and every city receives them. Your trucks can also run to any city empty.`,
        `<b>Build.</b> Once those parts of the game open, you can buy a facility or a business in any city (${link("facilities")} and ${link("businesses")}).`,
        `<b>Sign contracts.</b> Shippers in every city can offer them (${link("contracts-and-tenders")}).`,
        `<b>Start a company in a starter city.</b> This is the one thing that isn't open everywhere. A new company makes its home in one of ${num(starters.length)} ${term("starter-city", "starter cities")}: ${and(starters.map((h) => h.name))}. ${link("home-hub")} helps you choose.`,
      ]),

      h2("How much freight a city posts"),
      p(`Every city's shippers aim for a small, steady flow of loads, even when no trucks are around. A bigger city posts more. A city's size also sets the most it aims for, however many trucks show up. Here are some examples, in loads a day:`),
      table(
        ["City", "With no trucks", "At most"],
        SHOWN.map((id) => cityOf(id)).map((h) => [`${h.name}${h.isStarter ? `&nbsp;${STARTER_MARK}` : ""}`, one(f.floorOf(h)), one(f.mostOf(h))]),
        `${STARTER_MARK} marks a starter city. An average-size city aims for ${one(f.floorAverage)} loads a day with no trucks. These figures come before the seasons, the weather and the country's freight cycle, and the game's freight budget can trim them. ${link("booms-and-busts")} explains the cycle and the budget.`,
      ),

      h2("How trucks bring freight"),
      p(`On top of that steady flow, a city aims for about ${num(f.perTruck, 1)} loads a day for each truck counted there. That figure rises and falls on a slow wave, between ${num(f.perTruckRange[0], 2)} and ${num(f.perTruckRange[1], 2)}.`),
      list([
        `<b>Where a truck counts:</b> ${pct(f.homeShare)} of it counts for the city where its company is based. The other ${pct(1 - f.homeShare)} counts for the city where it'll be free next, which is where its load is headed, or where it's sitting if it doesn't have one.`,
        `<b>Whose trucks count:</b> everyone's, yours included. A truck that's retired, parked or listed for sale doesn't count.`,
        working
          ? `<b>How much each counts:</b> it depends on whether it's a ${term("working-truck", "truck at work")}. A truck with a load in hand counts as one. An idle truck counts as its loaded miles over the last ${days(wt.days)} divided by ${mi(wt.barMiles)}, up to one, so a truck that sits counts for less each day.`
          : `<b>How much each counts:</b> every truck counts as one, busy or idle.`,
        `<b>What they pull:</b> the loads a city's trucks bring fit the trailers those trucks pull. The rest of its freight follows the mix of trailers across the country.`,
      ]),
      example({
        title: `${num(TRUCKS)} trucks based in ${MEM.name}, all out on loads to other cities`,
        lines: [
          { say: `Loads per day ${MEM.name} aims for with no trucks`, fig: one(f.floorOf(MEM)) },
          { say: `${num(TRUCKS)} trucks × ${pct(f.homeShare)} for their home city × ${num(f.perTruck, 1)} loads`, fig: one(away * f.perTruck), op: "+" },
        ],
        result: { say: `Loads per day ${MEM.name} aims for`, fig: one(f.aimOf(MEM, away)), op: "=" },
        note: `The rest of each truck counts for the city where its load ends, so those cities aim for ${one(TRUCKS * (1 - f.homeShare) * f.perTruck)} more loads a day between them.`,
      }),

      h2("How fast it changes"),
      list([
        `<b>Day by day.</b> A city's freight moves toward its aim by about ${loadsWord(f.stepLoads)} a day at most, up or down. If ${num(TRUCKS)} more trucks come to work in and out of one city, it can take ${days(toAim)} for the freight to catch up.`,
        ...(f.firstDays > 0 ? [`<b>A city's first month.</b> For ${days(f.firstDays)} after a city's first truck is based there, its freight can grow faster than that. Then it settles at its usual level.`] : []),
        `<b>More places to load.</b> A quiet city ships and receives at only a few places, starting with ${num(f.leastPlaces)}. As its freight grows, more of its districts and nearby towns join in.`,
      ]),
      bars(
        [0, 10, 20].map((n) => ({ label: n === 0 ? "No trucks" : `${num(n)} trucks`, value: f.aimOf(MEM, n), tone: n === 0 ? ("warn" as const) : ("good" as const), text: `${one(f.aimOf(MEM, n))} a day${f.aimOf(MEM, n) >= f.mostOf(MEM) - 1e-9 ? ", the most" : ""}` })),
        { caption: `The loads a day ${MEM.name} aims for at the middle of the wave, by the number of trucks counted there.` },
      ),

      h2("What it does to rates"),
      p(`More freight in a city doesn't mean better pay by itself. The game compares loads with trucks to set rates, and its background count of trucks grows along with a city's freight. A quiet city's rates also stay near normal, because one idle truck or a few loads can't swing them much. What moves pay is trucks sitting idle nearby, the seasons, and where the load ends (${link("how-rates-are-set")}).`),

      h2("Where you see it"),
      inLanes({ screen: "Map", control: "a city, and the Markets view" }, [
        p(`The ${term("market-lens", "Markets view")} marks every city, since all of them are markets. Tap a city to see the loads waiting there. A quiet city may show only a handful, or none for your trailer on a slow day.`),
      ]),
      inLanes({ screen: "Rates", control: "Every market" }, [
        p(`Rates lists every city with the loads posted there last round. If you're choosing between two places to send a truck, start with that column (${link("reading-the-market")}).`),
      ]),

      h2("Planning around it"),
      steps([
        `<b>Pick a home that fits you.</b> A big city has more loads and usually more rivals. A smaller one has fewer of both. Home is for good, so look at a few cards first.`,
        `<b>Check what's waiting before you go.</b> In a quiet city, new loads for your trailer can be days apart. Plan the way out before you take a load in (${link("headhauls-and-backhauls")}).`,
        `<b>Give a city time.</b> Your trucks bring freight to the cities where they work, but it takes days. Don't move five trucks to a quiet city and expect loads for all of them tomorrow.`,
        `<b>Keep trucks working.</b> ${working ? "A busy truck brings the most freight. A parked one brings none, and an idle one brings less each day it sits." : "A parked truck doesn't bring any freight."}`,
      ]),
      h3("Common mistakes"),
      list([
        `<b>Thinking "open" means "busy."</b> ${FAR.name} is open, but it aims for only about ${num(f.floorOf(FAR))} loads a day until more trucks work there.`,
        `<b>Sending every truck to one city.</b> Past the most a city can post, more trucks only mean more rivals for the same loads, and some of those rivals are your own.`,
      ]),
      julia(`A quiet city is like a small diner. The menu is short, but you can always get a table.`),

      h2("Read next"),
      list([
        `Before: ${link("home-hub", "Choosing your home")}.`,
        `Related: ${link("a-world-of-players")}, about who shares the map with you.`,
        `Deeper: ${link("booms-and-busts")}, ${link("how-rates-are-set")}, ${link("read-a-market")} and ${link("who-else-is-out-there")}.`,
      ]),
    ],
  });
}

export default (cfg: EconomyConfig) => {
  if (localFigures(cfg)) return everyCityOpen(cfg);
  const om = cfg.freight.openMap;
  const on = opensCityByCity(cfg);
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
        p(`Every one of the map's ${num(hubs.length)} cities is open from the first day. Shippers post freight in every city, any city can take a delivery, and a new company can make its home in any of the ${num(starters.length)} ${term("starter-city", "starter cities")} (${link("home-hub")} helps you choose).`),
        h2("The rule that's switched off here"),
        p(`The game's rules have a way to open the map one city at a time, but this world has it switched off. If it were on, a world would start with ${and(startNames)} open. A city that wasn't open yet would have no freight from the game's shippers going in or out, and nobody could be based there. Once the open cities averaged more than ${mapTrucksSaid(cfg, "trucks")} each over ${days(om.windowDays)}, the closed city nearest by road to an open one would open, and it would stay open.`),
        p(`None of that affects this world. ${link("who-else-is-out-there")} tells you who shares the map with you, and ${link("roadmap")} tells you what's live today.`),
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
  // The trucks counted that a new test world's first opening needs more than: the line times the cities open at the start.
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
    summary: "Which cities are open when a world begins, what you can't do in a city that isn't open yet, what opens the next one, the order they open in, and how to plan around it.",
    level: "game",
    body: [
      p(`A new world doesn't open the whole map at once. It starts with a handful of cities, and the rest open one at a time as the number of trucks grows. This page tells you which cities you start with, what a closed city does and doesn't do, exactly what opens the next one, what order they open in, and how to use all that.`),

      h2("The first day"),
      p(`A world opens with ${num(om.start.length)} cities: ${and(startNames)}. ${allStartersAtStart ? `Every one of them is a ${term("starter-city", "starter city")}, which means a new company can make its home there, so you can start in any of them.` : `Of these, ${and(openStartersAtStart)} ${openStartersAtStart.length === 1 ? `is a ${term("starter-city", "starter city")}, which means a new company can make its home there` : `are ${term("starter-city", "starter cities")}, which means a new company can make its home there`}.`} The other ${num(hubs.length - om.start.length)} cities on the map are ${term("closed-city", "closed")}. A city that opens never closes again.`),
      p(`The map has ${num(starters.length)} starter cities in all. ${laterStarters.length > 0 ? `The ones that are closed on the first day open later, in the order below: ${and(laterStarters.map((o) => `${o.name} (${ordinal(o.at)} to open)`))}. Until a city opens, nobody can make their home there.` : ""}`),

      h2("What a closed city does and doesn't do"),
      p(`A closed city is still on the map, and you can still drive past it. It just isn't a market yet:`),
      table(
        ["At a closed city", "What happens"],
        [
          ["The game's shippers", "They don't post any freight out of the city or send any into it. The towns around it belong to its market, so there's no freight there either."],
          ["Contracts", "No contract to or from the city can be offered, accepted, tendered or renewed. That includes dedicated lanes."],
          ["A company's home", "Nobody can start there, even if it's a starter city. Its card tells you what will open it."],
          ["Facilities", "You can't buy one there, and a facility somewhere else won't send loads there."],
          ["Businesses", "You can't buy a shop, fuel station, truck stop or dealership there. You also can't build a truck stop on an interstate site nearer to it than to any other city."],
          ["Empty runs", "No truck can run there empty. You can't send one by hand, a standing order that names the city won't do it, and a stuck truck can't use it as a way out."],
        ],
      ),
      p(`So your trucks can pass through a closed city, but they can't work there. ${link("when-a-truck-sits")} and ${link("facilities")} explain what that means for idle trucks and for facilities.`),

      h2("What opens the next city"),
      p(`Once a game day, the game counts the trucks in the world and divides that by the number of open cities. It keeps the last ${days(om.windowDays)} of those daily figures. Once it has a full ${days(om.windowDays)} and the average over those days is over the line, the next city opens and the count starts over from zero.`),
      list([
        `<b>The line:</b> ${fig.test !== null ? `${num(fig.shared)} trucks a city in the shared world, and ${num(fig.test)} in a private test world` : `${num(fig.shared)} trucks a city`}.`,
        `<b>Which trucks count:</b> every truck a company runs, owned or leased, wherever it is. That means yours and everyone else's. A truck that's retired, parked or listed for sale doesn't count.`,
        working
          ? `<b>How much each counts:</b> it depends on whether it's a ${term("working-truck", "truck at work")}. A truck with a load in hand counts as one. An idle truck counts as its loaded miles over the last ${days(wt.days)} divided by ${mi(wt.barMiles)}, up to one, so a truck that sits counts for less each day. A truck that's new to its company doesn't count until it has its first load in hand.`
          : `<b>How much each counts:</b> every truck counts as one, busy or idle.`,
        `<b>How fast:</b> the count starts over after each opening, so the map can't open more than one city in any ${days(om.windowDays)}. With ${num(closedCount)} cities to open, the whole map takes at least ${days(closedCount * om.windowDays)}.`,
      ]),
      p(`Here's how many trucks it takes as the map grows. The figures are the trucks counted, averaged over the ${days(om.windowDays)}. The next city opens when the average is higher than the figure.`),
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
              note: `The test world's line is ${num(fig.test!)} a city, and the average over the last ${days(om.windowDays)} has to be over it, not just at it.${working ? " New trucks don't count until their first load, so the count starts low and climbs as the stand-ins find work." : ""} ${ho.standInsPerMonth > 0 ? (ho.standIns <= firstNeed ? `In practice, the first city doesn't open until the first month's new stand-ins arrive.` : `The stand-ins start out over the line, so the first city can open before the first month's new ones arrive, once enough of them are working.`) : `Your truck pushes the figure up${working ? ", and trucks that sit pull it down" : ""}.`} After that, when each city opens depends on how hard everyone works, so it's different in every world.`,
            }),
          ]
        : []),

      h2("Which city opens next"),
      p(`The next city to open is always the closed one that's nearest by road to any open city. If two are the same distance away, the one with more freight opens first. If they're still tied, the one that comes first in the map's list opens first. Nothing that happens in a world changes this, so every world opens its cities in the same order, just on different days. Here's that order, based on the road miles the game uses:`),
      table(
        ["Opens", "City", "Nearest open city then", "Miles"],
        // Four columns, to fit a phone's text column: a starter city is marked in its own cell, and a distance is a bare
        // figure under "Miles", one line each (with "mi" in every cell the table runs a few pixels past the column).
        order.map((o, k) => [ordinal(k + 1), `${o.name}${o.starter ? `&nbsp;${STARTER_MARK}` : ""}`, o.from, num(o.miles)]),
        `${STARTER_MARK} marks a starter city. Miles are by road from the open city named in that row. The order starts from the first day's cities, ${and(startNames)}.`,
      ),
      p(`So the map grows outward from where it starts, one neighbor at a time.${first ? ` ${first.name}, ${mi(first.miles)} from ${first.from}, is first in line.` : ""}`),

      h2("The day a city opens"),
      list([
        `<b>Freight.</b> Its shippers and the towns around it start posting loads, and loads from the open cities can go there.${follow ? ` The country's total freight goes up right away by the new city's share. But the game's shippers post freight to match the number of trucks, so that extra freight fades over the next few weeks, and the same total ends up spread over one more city (${link("a-world-of-players")} explains how freight follows the trucks).` : ""}`,
        `<b>Contracts.</b> Its shippers can offer contracts, and contracts can run to and from it.`,
        `<b>Homes.</b> If it's a starter city, a new company can make its home there from that day.${testWorld && ho.standInsPerMonth > 0 ? " In a test world, the stand-ins that arrive each month go to the open starter city with the fewest trucks based there, so a starter city that just opened gets the next ones first." : ""} If your company is already running, it stays where it is, because home is for good.`,
        `<b>Buying.</b> You can buy facilities and businesses there, and you can build a truck stop on an interstate site nearer to it than to any other city.`,
        `<b>Trucks.</b> A truck can run there empty, and any standing order that names the city starts working.`,
      ]),

      h2("Where you see it"),
      inLanes({ screen: "Map", control: "a city, and the Markets view" }, [
        p(`When you turn on the ${term("market-lens", "Markets view")}, a closed city shows up as a small gray dot with no glow, and the key for the view says ${ui(CLOSED.shut)}. Tap the city, and its pane says ${ui(CLOSED.shut)} in the spot where an open city shows how its market is doing. Under that, a line tells you the city isn't open yet and names the open cities nearest to it by road.`),
      ]),
      // The sheet's title as the page sets it (logic.tsx sheetLine, which types it; no copy constant holds it).
      inLanes({ screen: "Choose your home hub", control: `${FIRST_ENTRY.allHubs}, a city's card` }, [
        p(`${ui(FIRST_ENTRY.allHubs)} lists the open starter cities first, then the other open cities with the busiest first, and then the closed ones by name, shown like this: ${ui(CLOSED.option(first?.name ?? startNames[0] ?? ""))}. A closed city's card doesn't have any market figures. It only tells you what will open the city. A closed starter city's card also tells you where you can start instead, and on the first day it reads "${NAMING.startOpen(cardStarters)}" On an open starter city's card, tap ${ui(HUB_CARD.startHere)} to go on and name your company there (${link("home-hub")} walks you through it).`),
      ]),
      p(`On other screens, you can't pick a closed city at all. They're left off the list of places to send a truck and the list of facility sites, and the button for a business in a closed city says ${ui(CLOSED.shut)}. No screen counts down to the next opening. The table above tells you which city is next, and the trucks on the map give you an idea of how busy the world is.`),

      h2("Planning around it"),
      steps([
        `<b>Choose home from what's open.</b> Home is for good, and only an open starter city can be home. If you want to live in a starter city that opens later, you'll have to wait for it.`,
        `<b>Know your next city.</b> The order never changes. The first closed city in the table opens next, and its row names the open city that's nearest to it. That's the market that's about to get a new neighbor.`,
        ...(monthsPerCity !== null
          ? [
              `<b>In a test world, watch how fast the stand-ins arrive.</b> Each new city takes ${num(fig.test!)} more trucks counted, and ${num(ho.standInsPerMonth)} stand-ins arrive each game month. With only the stand-ins, the map can open about one city every ${num(paceMonths!, Number.isInteger(paceMonths!) ? 0 : 1)} game months at best, until they reach their cap of ${num(ho.standInsCap)}. Your own trucks speed that up${working ? " while they're working" : ""}.`,
            ]
          : []),
        `<b>Keep trucks working.</b> ${working ? "Every truck counts toward the next opening based on how much it works, and that includes yours. A busy fleet moves the world along. A parked truck adds nothing, and an idle one adds less each day." : "Every truck in service counts toward the next opening, including yours. A parked one doesn't."}`,
        `<b>Don't plan on buying there yet.</b> You can't buy a facility or a business in a closed city until the city opens. Plan to have the money ready for that day, not before.`,
      ]),
      h3("Common mistakes"),
      list([
        `<b>Waiting for a faraway starter city.</b> ${laterStarters.length > 0 ? `${laterStarters.at(-1)!.name} is ${ordinal(laterStarters.at(-1)!.at)} in line. ` : ""}You don't earn anything while you wait.`,
        `<b>Sending a truck toward a closed city.</b> The game won't send it there empty, and there aren't any loads going there. Pick an open city nearby instead.`,
        `<b>Counting parked trucks.</b> A parked truck doesn't count${working ? ", and an idle one counts for less every day it sits" : ""}.`,
      ]),
      julia(`The map grows the way a town gets a second diner. It happens once the first one has a line out the door. Keep your trucks busy and you're part of that line.`),

      h2("Read next"),
      list([
        `Before: ${link("home-hub", "Choosing your home")}.`,
        `Related: ${link("a-world-of-players")}, about who fills the open cities.`,
        `Deeper: ${link("who-else-is-out-there")}, ${link("businesses")}, ${link("facilities")} and ${link("the-unlock-ladder")}.`,
      ]),
    ],
  });
};
