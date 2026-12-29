import type { EconomyConfig } from "@lanes/config";
import { hubs } from "@lanes/data";
import { WARM_HOURS } from "../../../game.js";
import { cityOf, loadsWord, localFigures } from "../../../localfreight.js";
import { article, bars, days, example, fd, h2, h3, hours, julia, link, list, mi, num, p, pct, term } from "../../kit.js";

/**
 * G6, a world of players (population.humansOnly, freight.followTrucks, freight.workingTrucks). True to apps/web/src/game.ts
 * openingPopulation (none in the shared world; a test world's `standIns`, their homes taken in turn from the open starters)
 * and WARM_HOURS; agents ruleBots.ts populate and admitStandIns (the month's arrivals while fewer than standInsCap
 * companies of the game have a truck, each at the open starter with the fewest trucks based there), gameJoins (no other
 * company of the game joins), carrierProfile (a stand-in is honest and a one-truck carrier for good), standInTrailer (the
 * trailer furthest under its share of the open cities' freight), the free path (engine world.ts formCompany: the
 * starting grant, the lessor's truck, a new authority), standInLeasesAgain (capacity.ts leaseAgain, or a wind-down);
 * engine solvency.ts (a bankrupt's wind-up and restart on its lease trailer), dispatcherLimits.ts standInCashOn and
 * standingOrders.ts dispatcherFloorBasis (the cash floor), standingOrders.ts backhaulOn (the backhaul rule binds every
 * company the game runs); followTrucks.ts (the target, the band, the wave with its phase from the world's seed, the caps,
 * the floor, the opening) and workingTrucks.ts (a truck's weight); population.dial off in the live levers.
 */
export default (cfg: EconomyConfig) => {
  const ho = cfg.population.humansOnly;
  const people = ho?.enabled === true;
  const ft = cfg.freight.followTrucks;
  const follow = ft?.enabled === true;
  const wt = cfg.freight.workingTrucks;
  const working = wt?.enabled === true;
  const om = cfg.freight.openMap;
  const openMap = om?.enabled === true;
  const local = localFigures(cfg);
  const dial = cfg.population.dial;
  const md = cfg.time.daysPerMonth;

  // A test world's stand-ins: their homes are the starters open on the first day, taken in turn (game.ts openingPopulation).
  const homes = hubs.filter((h) => h.isStarter && (!openMap || om.start.includes(h.id)));
  const anyStandIns = people && (ho.standIns > 0 || ho.standInsPerMonth > 0);
  const evenSpread = homes.length > 0 && ho.standIns % homes.length === 0;
  const mix = ho.standInTrailers === "mix";
  const lim = cfg.dispatcher.limits;
  const standInCash = lim.cashFloor?.enabled === true && ho.standInCashFloor === true && cfg.labor.owner.drawStays;
  const backhaul = cfg.dispatcher.backhaul?.enabled === true;
  const leasesAgain = ho.standInLeasesAgain === true;
  const warmDays = Math.floor(WARM_HOURS / 24);
  // The owner's hand at the desk (labor.owner): a person's company starts at humanSkill (world.ts formCompany's default;
  // game.ts joinCompany passes none); a stand-in's is drawn between botSkill's two ends (agents ruleBots.ts ownerSkill).
  // Both learn the same way toward the same potential (labor.ts creditDispatch, weeklyLabor).
  const ow = cfg.labor.owner;
  const botMean = (ow.botSkill[0] + ow.botSkill[1]) / 2;
  const skillDiffers = ow.botSkill[0] !== ow.humanSkill || ow.botSkill[1] !== ow.humanSkill;
  const skillWord = botMean > ow.humanSkill ? "better than" : botMean < ow.humanSkill ? "weaker than" : "as good as";
  // The dispatcher's rules that bind a stand-in's dispatcher as they bind a person's (the owner's limits bind only a
  // person's company: dispatcherLimits.ts limitsOn).
  const bindIt = [...(standInCash ? ["the cash floor"] : []), ...(backhaul ? ["the backhaul rule"] : [])];
  /** A figure with the decimals it needs, at most four: 0.9, 0.4125. */
  const dec = (x: number) => num(x, (x.toFixed(4).replace(/0+$/, "").split(".")[1] ?? "").length);

  // followTrucks: the target a truck a day over the wave (followTarget), its caps compounded over a game month, the floor.
  const clip = (x: number) => Math.max(ft.band[0], Math.min(ft.band[1], x));
  const mid = clip(ft.perTruckDay);
  const lo = clip(ft.perTruckDay * (1 - ft.cycleAmp));
  const hi = clip(ft.perTruckDay * (1 + ft.cycleAmp));
  const crestCut = hi < ft.perTruckDay * (1 + ft.cycleAmp);
  const monthUp = (1 + ft.growthCapPerMonth / md) ** md - 1;
  const monthDown = 1 - (1 - ft.fallCapPerMonth / md) ** md;
  const openingDays = ft.opening?.enabled === true ? ft.opening.days : 0;
  // A bar's figure, short enough to sit beside the longest bar at a phone's width (the caption says they are loads a day).
  const perDay = (x: number) => {
    const r = Math.round(x * 10) / 10;
    return `${num(r, Number.isInteger(r) ? 0 : 1)} a day`;
  };
  const loadsFor = (trucks: number) => Math.max(ft.minLoadsDay, mid * trucks);
  const floorTrucks = ft.minLoadsDay / mid;
  const testTrucks = ho.standIns + 1;
  const sharedLine = openMap ? om.trucksPerHub * om.start.length : null;

  const who = people
    ? [
        h2("Who is in a world"),
        p(`<b>The shared world</b> has only players' companies in it. A player runs every carrier (a company that hauls freight) and every brokerage. The game runs the shippers, who own the freight, and the businesses every company deals with: the lessor (the company that leases you your first truck), the dealer, the lenders, the insurer and the shops. ${link("who-else-is-out-there")} lists them all. The game never adds companies of its own later. It won't add one to steady the market, and when a carrier goes under, the game doesn't replace it.`),
        p(`<b>A test world</b> is yours alone, so the game ${anyStandIns ? "adds" : "can add"} ${term("stand-in", "stand-in companies")}${anyStandIns ? "" : ". The rules here don't include any, though, so a test world is just you and the shippers"}. Stand-ins give you rivals to bid against while you practice, and they never appear in the shared world.`),
      ]
    : [
        h2("Who is in this world"),
        p(`The game runs companies of its own in this world, alongside the players' companies. They're owner-operators, fleets and brokerages run by the game's ${term("rule-bot", "rule bots")}, and you'll find them in both the shared world and a test world. ${link("who-else-is-out-there")} tells you who they are and how many there are.`),
        p(`The game's rules also allow a world with only players' companies, but that's switched off here. If it were on, a player would own every carrier and brokerage in the shared world, and the game would run only the shippers and the businesses behind them. A private test world would add ${term("stand-in", "stand-in companies")} run by the game, so you'd have rivals to practice against.`),
      ];

  const standIns =
    people && anyStandIns
      ? [
          h2("The stand-ins"),
          p(`A stand-in is a one-truck carrier run by a ${term("rule-bot")}, a simple program that bids, books and hauls under the same rules you do.${lim.enabled ? ` Its dispatcher doesn't have to follow the owner's limits that yours does, such as a home region or a floor based on the card's break-even (${link("the-owners-limits")}).${bindIt.length ? ` Of the dispatcher's rules, only ${bindIt.join(" and ")} ${bindIt.length === 1 ? "applies" : "apply"} to it, and ${bindIt.length === 1 ? "it's" : "they're"} explained below.` : ""}` : ""} Here's what a test world gets.`),
          h3("How many, and where"),
          list([
            `<b>At the opening:</b> ${num(ho.standIns)} stand-ins. Their homes are spread across the ${num(homes.length)} ${openMap ? "starter cities that are open on the first day" : "starter cities"}${evenSpread && homes.length > 0 ? `, ${num(ho.standIns / homes.length)} in each` : ""}.`,
            ho.standInsPerMonth > 0
              ? `<b>Each game month:</b> up to ${num(ho.standInsPerMonth)} more arrive at the start of the month, every ${days(md)}, but never more than it takes to bring the total to ${num(ho.standInsCap)} with a truck. Each new one makes its home in the ${openMap ? "open " : ""}starter city with the fewest trucks based there${openMap ? ", so a starter city that just opened fills up first" : ""}.`
              : `<b>Later:</b> none arrive after the opening.`,
            `<b>Before you:</b> a new test world runs for ${hours(WARM_HOURS)} (${days(warmDays)} and a few hours) before you arrive, so the stand-ins are already working when you get there.`,
          ]),
          h3("What each one starts with"),
          p(`The game gives each stand-in the same start you get: the ${term("lessor")}'s truck, a starting grant of ${fd(cfg.company.startingGrantFd)}, and a brand-new authority (a license to haul) with no history.${mix || skillDiffers ? ` ${mix && skillDiffers ? "Two things are different" : "One thing is different"}:` : ""}`),
          ...(mix || skillDiffers
            ? [
                list([
                  ...(mix
                    ? [
                        `<b>The trailer.</b> When a stand-in starts up, it picks a ${term("dry-van", "dry van")}, a ${term("reefer")} (a refrigerated trailer) or a ${term("flatbed")}. For each kind of trailer, it compares that trailer's share of the freight posted that day${openMap ? " in the open cities" : ""} with its share of the trucks in service, and it takes the one with the biggest shortage of trucks. The very first stand-in has no trucks to compare, so it takes the trailer with the most freight. A stand-in keeps the same kind of trailer for good, even when it buys its first truck.`,
                      ]
                    : []),
                  ...(skillDiffers
                    ? [
                        `<b>How skilled its owner is.</b> Every new player starts with a dispatching skill of ${pct(ow.humanSkill)}. A stand-in's owner starts anywhere from ${pct(ow.botSkill[0])} to ${pct(ow.botSkill[1])}, so on average it starts out ${skillWord} a new player. You both learn the same way, from the loads your desks book, and you both top out at ${pct(ow.potential)}. ${link("you-vs-your-dispatcher")} explains what that skill changes, how yours grows, and when you can do better by hand than any dispatcher.`,
                      ]
                    : []),
                ]),
              ]
            : [p(`Every one pulls a ${term("dry-van", "dry van")}.`)]),
          p(`A stand-in only ever runs one truck. It never buys, leases or orders a second one, and it never starts a brokerage. When it can afford to buy a truck, that truck replaces the leased one, just like yours would (${link("leasing")}).`),
          h3("How it plays"),
          list([
            `<b>By the book.</b> It drives legal hours at legal speeds, and it keeps up with its maintenance. In a world of players' companies, nothing the game runs ever breaks a rule.`,
            `<b>Its own style.</b> Each one's dispatcher has standing orders like yours do, but they don't all play the same way. Some hold out for a fat margin, and others take the sure thing.`,
            ...(standInCash
              ? [`<b>On the ${term("cash-floor", "cash floor")}.</b> After ${hours(cfg.bookNow.desperation.idleHours)} with no load, its dispatcher starts pricing from the load's cash cost instead of the full break-even. Yours does the same for a truck you drive (${link("the-owners-limits", "The owner's limits", "cash-floor")}).`]
              : []),
            ...(backhaul
              ? [`<b>The way out of a slow town.</b> When it has no load, it takes a cheap ${term("backhaul")} (a low-paying load out of a slow market) toward a market where it won't wait as long. Your dispatcher follows the same rule when you check its cheap way out box (${link("headhauls-and-backhauls")}).`]
              : []),
            `<b>Its own money.</b> It earns its own money, pays the same costs you do, and can go broke just like you can.`,
          ]),
          h3("When one fails"),
          p(`A stand-in that goes broke is liquidated like any other company. It's shut down, and if it owns a truck, that truck is sold to help pay what it owes. Once that's done and at least ${days(cfg.insolvency.restartAfterDays)} have passed since the liquidation began, it starts over in one of the lessor's trucks, with the same kind of trailer it started with.${leasesAgain ? ` A stand-in that has no truck and none on order leases from the lessor again. If the game can't give it a lease, it winds down and leaves the market for good, and one of the next month's arrivals can take its place under the cap of ${num(ho.standInsCap)}.` : ""} ${link("going-broke")} covers the whole liquidation.`),
        ]
      : [];

  // freight.localFreight: each city's freight by its own trucks (engine localFreight.ts), for one city's bars and one truck's example.
  const BAR = cityOf("DAL");
  const EX = cityOf("PHX");
  const SMALL = cityOf("FAR");
  const oneDec = (x: number) => num(x, 1);
  const localFull = local ? Math.ceil((local.mostOf(BAR) - local.floorOf(BAR)) / local.perTruck / 5) * 5 : 0;
  const countedWords = working
    ? `every truck a company runs, based on how much it's working. A truck with a load in hand counts as one. An idle truck counts as its loaded miles over the last ${days(wt.days)} divided by ${mi(wt.barMiles)}, up to one. A truck that's retired, parked or listed for sale doesn't count.`
    : `every truck a company runs counts as one. A truck that's retired, parked or listed for sale doesn't count.`;

  const localRule = local
    ? [
        h2("Freight follows the trucks"),
        p(`The game doesn't add or remove companies to keep the market in balance, so it adjusts the freight instead. ${dial.enabled ? `` : `The ${term("population-dial", "population dial")} is switched off in this world (${link("booms-and-busts")}). `}It does that one city at a time. Once a game day, it counts the trucks${working ? " at work" : ""} for each city and tells that city's shippers about how many loads a day to post. Here's how it works that out:`),
        list([
          `<b>The floor:</b> every city posts some freight, even with no trucks around. An average-size city aims for about ${num(local.floorAverage)} loads a day, a big one like Chicago for about ${num(local.floorOf(cityOf("CHI")))}, and a small one like ${SMALL.name} for about ${num(local.floorOf(SMALL))}.`,
          `<b>What a truck adds:</b> ${dec(ft.perTruckDay)} loads a day for each truck counted, on top of the floor.`,
          `<b>Which city it counts for:</b> ${pct(local.homeShare)} of a truck counts for the city where its company is based. The other ${pct(1 - local.homeShare)} counts for the city where it'll be free next. That's where its load is headed, or where it's sitting if it doesn't have one.`,
          `<b>Which trucks count:</b> ${countedWords}`,
          `<b>The slow wave:</b> what a truck adds rises and falls by up to ${pct(ft.cycleAmp)} over ${days(ft.cycleDays)}, and each world starts at a different point in the wave. It always stays between ${dec(ft.band[0])} and ${dec(ft.band[1])}, so it works out to ${dec(lo)} to ${dec(hi)} loads a day for each truck${crestCut ? ", because that limit cuts off the top of the wave" : ""}.`,
          `<b>The most:</b> a city's size also sets a limit. ${BAR.name} aims for no more than about ${num(local.mostOf(BAR))} loads a day, and ${SMALL.name} for no more than about ${num(local.mostOf(SMALL))}. Past that, more trucks don't bring more freight.`,
          `<b>The pace:</b> a city's freight moves toward its aim by about ${loadsWord(local.stepLoads)} a day at most, up or down. When new trucks show up, there's less freight to go around for a while before it catches up.`,
          ...(local.firstDays > 0 ? [`<b>A city's first month:</b> for ${days(local.firstDays)} after a city's first truck is based there, its freight can grow faster than that. Then it settles at its usual level.`] : []),
        ]),
        p(`On top of all this, the seasons, the weather and the country's long freight cycle still push every market up and down, and the game's freight budget can trim what shippers post everywhere. ${link("booms-and-busts")} explains the cycle and the budget, and ${link("the-map-opens-city-by-city")} shows you what this rule means city by city.`),
      ]
    : null;
  const localMeaning = local
    ? [
        h2("What it means for you"),
        p(`The more trucks work in and out of a city, the more loads its shippers post. Here's what that comes to for ${BAR.name} at the middle of the wave (${dec(mid)} loads a day for each truck), before the seasons and the weather:`),
        bars(
          [0, 5, 10, 20, localFull]
            .filter((n, i, xs) => xs.indexOf(n) === i && n <= localFull)
            .map((n) => {
              const x = local.aimOf(BAR, n);
              const top = x >= local.mostOf(BAR) - 1e-9;
              return { label: n === 0 ? "No trucks" : `${num(n)} trucks`, value: x, tone: n === 0 ? ("warn" as const) : ("good" as const), text: `${perDay(x)}${n === 0 ? ", the floor" : top ? ", the most" : ""}` };
            }),
          { caption: `How many loads a day the game's shippers aim for in ${BAR.name}, by the number of trucks counted for the city.` },
        ),
        example({
          title: `One truck based in ${EX.name}`,
          lines: [
            { say: `Loads per day ${EX.name} aims for with no trucks`, fig: oneDec(local.floorOf(EX)) },
            { say: `Your truck, while it's based there and due back there`, fig: oneDec(local.perTruck), op: "+" },
          ],
          result: { say: `Loads per day ${EX.name} aims for`, fig: oneDec(local.aimOf(EX, 1)), op: "=" },
          note: `While your truck is headed for another city, ${pct(1 - local.homeShare)} of it counts there instead, and that city gets the extra freight. These figures are for the middle of the wave, before the seasons and the weather change them.`,
        }),
        list([
          `<b>Every city has some work.</b> A quiet city posts a small, steady flow of loads whether anyone is there or not. Each city still sets its own rates, based on the loads and the idle trucks nearby (${link("how-rates-are-set")}).`,
          `<b>Another company changes two things.</b> Its truck bids against yours wherever it works. It also brings about ${dec(mid)} loads a day${working ? " while it's working" : ""}, split between the city where it's based and the city it's headed for. So a rival in your home city means more competition and more freight.`,
          working
            ? `<b>Trucks that sit draw less freight.</b> When a company's trucks sit idle, they count for less every day, and the freight in those cities shrinks to match. That affects everyone who loads there.`
            : `<b>Parked trucks draw nothing.</b> A parked truck isn't counted, so the freight doesn't follow it.`,
          `<b>New arrivals take a while to pay off.</b> A city's freight grows by about ${loadsWord(local.stepLoads)} a day at most once its first month is over, so when a lot of new trucks show up at once, expect a slow stretch first.`,
        ]),
        p(`${link("rivals-and-ranks")} shows you how you compare with everyone else.`),
      ]
    : null;

  const freight = localRule
    ? localRule
    : follow
    ? [
        h2("Freight follows the trucks"),
        p(`The game doesn't add or remove companies to keep the market in balance, so it adjusts the freight instead. ${dial.enabled ? `` : `The ${term("population-dial", "population dial")} is switched off in this world (${link("booms-and-busts")}). `}Once a game day, it counts the trucks${working ? " at work" : ""} and tells its shippers about how many loads a day to post. Here's how it works that out:`),
        list([
          `<b>The aim:</b> ${dec(ft.perTruckDay)} loads a day for each truck counted, split across the open cities by size.`,
          `<b>The band:</b> the aim always stays between ${dec(ft.band[0])} and ${dec(ft.band[1])} loads a day for each truck.`,
          `<b>The slow wave:</b> the aim rises and falls by up to ${pct(ft.cycleAmp)} over ${days(ft.cycleDays)}, and each world starts at a different point in the wave. Inside the band, that works out to ${dec(lo)} to ${dec(hi)} loads a day for each truck${crestCut ? ", because the band cuts off the top of the wave" : ""}.`,
          `<b>The pace:</b> the shippers move toward the aim a little each day. Over a game month, that's at most about ${pct(monthUp)} up or ${pct(monthDown)} down, so when new trucks show up, there's less freight to go around for a while before it catches up.`,
          `<b>The floor:</b> no matter how few trucks there are, the shippers aim for no fewer than ${num(ft.minLoadsDay)} loads a day.`,
          ...(working
            ? [
                `<b>Which trucks count:</b> every truck a company runs, based on how much it's working. A truck with a load in hand counts as one. An idle truck counts as its loaded miles over the last ${days(wt.days)} divided by ${mi(wt.barMiles)}, up to one. A truck that's retired, parked or listed for sale doesn't count.`,
              ]
            : [`<b>Which trucks count:</b> every truck a company runs counts as one. A truck that's retired, parked or listed for sale doesn't count.`]),
          ...(openingDays > 0
            ? [
                `<b>A new world's opening:</b> for a world's first ${days(openingDays)}, every truck counts as one, whether it's working or not, and the freight rises to match right away, with no monthly limit.${working ? " The day after that, trucks go back to counting by how much they work, and if that count is lower, the freight drops right away." : ""}${people && anyStandIns && warmDays < openingDays ? ` A test world runs for about ${days(warmDays)} before you arrive, so you show up while its opening is still going on.` : ""}`,
              ]
            : []),
        ]),
        p(`On top of all this, the seasons, the weather and the country's long freight cycle still push every market up and down. ${link("booms-and-busts")} explains the cycle, and ${link("who-else-is-out-there")} has a short version of this rule.`),
      ]
    : [
        h2("How much freight there is"),
        p(`In this world, how much the game's shippers post depends on each city's size and industries, the seasons and the long cycle (${link("booms-and-busts")}). ${dial.enabled ? `The ${term("population-dial", "population dial")} keeps trucks and freight in balance by adding or removing carriers the game runs.` : ""}`),
        p(`The rules also have a switch that makes freight follow the trucks, but it's off here. If it were on, the shippers would post a set number of loads a day for each truck, so the board would grow and shrink with the number of trucks on the road.`),
      ];

  const meaning = localMeaning
    ? localMeaning
    : follow
    ? [
        h2("What it means for you"),
        p(`The more trucks there are in the world, the more loads there are on the board. Here's what the aim works out to at the middle of the wave (${dec(mid)} loads a day for each truck), before the seasons and the weather:`),
        bars(
          [
            { label: `${num(Math.ceil(floorTrucks / 2))} trucks`, value: loadsFor(Math.ceil(floorTrucks / 2)), tone: "warn", text: `${perDay(loadsFor(Math.ceil(floorTrucks / 2)))}, the floor` },
            ...(people && anyStandIns ? [{ label: `${num(testTrucks)} trucks`, value: loadsFor(testTrucks), tone: "accent" as const, text: perDay(loadsFor(testTrucks)) }] : []),
            ...(sharedLine !== null ? [{ label: `${num(sharedLine)} trucks`, value: loadsFor(sharedLine), tone: "good" as const, text: perDay(loadsFor(sharedLine)) }] : []),
            ...(sharedLine !== null ? [{ label: `${num(sharedLine * 2)} trucks`, value: loadsFor(sharedLine * 2), tone: "good" as const, text: perDay(loadsFor(sharedLine * 2)) }] : []),
          ],
          { caption: `How many loads a day the game's shippers aim for across the open cities, by the number of trucks counted. Under about ${num(floorTrucks)} trucks, the floor of ${num(ft.minLoadsDay)} applies.` },
        ),
        ...(people && anyStandIns
          ? [
              example({
                title: "A new test world",
                lines: [
                  { say: "Stand-in trucks at the opening, plus yours", fig: num(testTrucks) },
                  { say: "Loads per day for each truck, at the middle of the wave", fig: dec(mid), op: "×" },
                ],
                result: { say: "Loads per day the shippers aim for", fig: num(loadsFor(testTrucks), 1), op: "=" },
                note: `${ho.standInsPerMonth > 0 ? `Once a month's ${num(ho.standInsPerMonth)} new stand-ins are working, the aim goes up by about ${num(ho.standInsPerMonth * mid, 1)} loads a day, and the freight catches up at the monthly pace. ` : ""}This is all the freight the game's shippers post in the whole country, spread over the open cities by size, before the seasons and the weather change it.`,
              }),
            ]
          : []),
        list([
          `<b>A few trucks, a short board.</b> A new world doesn't have many loads, but it doesn't have many trucks bidding on them either. Each city still sets its own rates, based on the loads and the idle trucks nearby (${link("how-rates-are-set")}).`,
          `<b>Another company changes two things.</b> Its truck bids against yours wherever it works. Once the world is past the floor of ${num(ft.minLoadsDay)} loads a day, its truck also adds about ${dec(mid)} loads a day to the country's freight${working ? " while it's working" : ""}. Those loads come in at the monthly pace and are split across every open city by size. Under the floor, the new truck adds competition but no freight. The extra freight is spread all over the country, but the competition is wherever that truck is.`,
          working
            ? `<b>Trucks that sit draw less freight.</b> When a company's trucks sit idle, they count for less every day, and the freight shrinks to match. That affects everyone.`
            : `<b>Parked trucks draw nothing.</b> A parked truck isn't counted, so the freight doesn't follow it.`,
          `<b>New arrivals take a while to pay off.</b> Freight can only grow by about ${pct(monthUp)} a month, so when a lot of new trucks show up at once, expect a slow month first.`,
        ]),
        p(`${link("rivals-and-ranks")} shows you how you compare with everyone else.${openMap ? ` As the number of trucks grows, the map opens more cities too. ${link("the-map-opens-city-by-city")} explains how.` : ""}`),
      ]
    : [];

  return article({
    id: "a-world-of-players",
    section: "start",
    title: "A world of players",
    summary: people
      ? "Who shares a world with you, the stand-in companies a test world adds and exactly how they play, and how the game's freight follows the trucks at work."
      : "Who shares this world with you, and how a world with only players' companies would work, which the rules allow but this world has switched off.",
    level: "game",
    body: [
      p(
        people
          ? `In LANES, players run the companies. The game provides the freight and the businesses around it, and players provide the carriers and the brokerages. This page explains who is in a world, what the stand-in companies in a test world do, and how the amount of freight keeps up with the number of trucks.`
          : `This page explains who shares a world with you. It also covers another way to run a world, which the game's rules allow but this world has switched off.`,
      ),
      ...who,
      ...standIns,
      ...freight,
      ...meaning,
      ...(people
        ? [
            julia(
              local
                ? `A new rival means more competition today. It also means a little more freight in the cities where that truck works. Keep your truck busy and let the others worry about you.`
                : follow
                ? `A new rival means more competition today. Once the world is busy enough, it also means a little more freight later on. Keep your truck busy and let the others worry about you.`
                : `There's a real person behind every company you meet here. Treat their bids like the weather. You can't change it, but you can dress for it.`,
            ),
          ]
        : []),
      h2("Read next"),
      list([
        `Before: ${link("worlds", "Live and test worlds")}, and ${link("the-story-so-far")}, about why people run the trucks.`,
        `Related: ${link("the-map-opens-city-by-city")}.`,
        `Deeper: ${link("who-else-is-out-there")}, ${link("booms-and-busts")}, ${link("how-rates-are-set")} and ${link("rivals-and-ranks")}.`,
      ]),
    ],
  });
};
