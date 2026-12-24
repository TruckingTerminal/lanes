import type { EconomyConfig } from "@lanes/config";
import { hubs } from "@lanes/data";
import { WARM_HOURS } from "../../../game.js";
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
  const skillWord = botMean > ow.humanSkill ? "a better hand than" : botMean < ow.humanSkill ? "a weaker hand than" : "as good a hand as";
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
        p(`<b>The shared world</b> holds only people's companies. Every carrier and every brokerage in it is run by a player. The game runs the shippers, who own the freight, and the businesses every company deals with: the lessor, the dealer, the lenders, the insurer and the shops (${link("who-else-is-out-there")} lists them). No company of the game's own joins later: nobody is added to steady the market, and when a carrier goes under, nobody is put in its place.`),
        p(`<b>A test world</b> is yours alone, so the game adds ${term("stand-in", "stand-in companies")}${anyStandIns ? "" : " where its rules give it any; this world's rules give it none, so a test world here is you and the shippers"}. They're there so a practice world has rivals to bid against, and they never appear in the shared world.`),
      ]
    : [
        h2("Who is in this world"),
        p(`The game runs companies of its own in this world, beside the people's: owner-operators, fleets and brokerages run by the game's ${term("rule-bot", "rule bots")}, in the shared world and in a test world alike. ${link("who-else-is-out-there")} says who they are and how many.`),
        p(`A world of people's companies is written into the game's rules and switched off here. With it on, every carrier and brokerage in the shared world would be a player's, the game would run only the shippers and the businesses behind them, and a private test world would add ${term("stand-in", "stand-in companies")} run by the game so there are rivals to practise against.`),
      ];

  const standIns =
    people && anyStandIns
      ? [
          h2("The stand-ins"),
          p(`A stand-in is a one-truck carrier run by a ${term("rule-bot")}, a simple program that bids, books and hauls under the game's rules, as you do.${lim.enabled ? ` Its dispatcher isn't held to the owner's limits yours works inside, such as a home region and the floor on the card's break-even (${link("the-owners-limits")})${bindIt.length ? `; of the dispatcher's rules, only ${bindIt.join(" and ")}, below, apply to it` : ""}.` : ""} Here is what a test world gets.`),
          h3("How many, and where"),
          list([
            `<b>At the opening:</b> ${num(ho.standIns)}, their homes taken in turn among the ${num(homes.length)} ${openMap ? "starter cities open on the first day" : "starter cities"}${evenSpread && homes.length > 0 ? `, ${num(ho.standIns / homes.length)} to each` : ""}.`,
            ho.standInsPerMonth > 0
              ? `<b>Each game month:</b> ${num(ho.standInsPerMonth)} more arrive as the month begins, every ${days(md)}, but never more than it takes to bring them to ${num(ho.standInsCap)} with a truck. Each makes its home at the open starter city with the fewest trucks based there${openMap ? ", so a starter that has just opened fills first" : ""}.`
              : `<b>Later:</b> none arrive after the opening.`,
            `<b>Before you:</b> a new test world runs its first ${hours(WARM_HOURS)} (${days(warmDays)} and a few hours) before you arrive, so the stand-ins are already working when you get there.`,
          ]),
          h3("What each one starts with"),
          p(`In what the game hands over, its start is yours: the ${term("lessor")}'s truck, a starting grant of ${fd(cfg.company.startingGrantFd)}, and a brand-new authority with no history.${mix || skillDiffers ? ` ${mix && skillDiffers ? "Two differences shape its work" : "One difference shapes its work"}:` : ""}`),
          ...(mix || skillDiffers
            ? [
                list([
                  ...(mix
                    ? [
                        `<b>The trailer.</b> Each stand-in, when it's founded, compares each trailer's share of the freight the open cities' shippers are posting that day with its share of the trucks in service, and takes the one furthest behind: a ${term("dry-van", "dry van")}, a ${term("reefer")} or a ${term("flatbed")}. The very first one, with no trucks to compare, takes the trailer with the most freight. It keeps that trailer for good, on its first truck of its own too.`,
                      ]
                    : []),
                  ...(skillDiffers
                    ? [
                        `<b>Its owner's hand at the desk.</b> A brand-new owner's desk, yours included, starts at a skill of ${pct(ow.humanSkill)}. A stand-in's owner is drawn anywhere from ${pct(ow.botSkill[0])} to ${pct(ow.botSkill[1])}, so on average its desk starts out ${skillWord} a newcomer's. Both learn the same way, from the loads their desks book, toward the same top of ${pct(ow.potential)}. ${link("you-vs-your-dispatcher")} says what that skill changes, how yours grows, and when your own hand on the board can do better than any desk.`,
                      ]
                    : []),
                ]),
              ]
            : [p(`Every one pulls a ${term("dry-van", "dry van")}.`)]),
          p(`A stand-in stays a one-truck carrier for good. It never buys, leases or orders a second truck and never starts a brokerage. When it can afford a truck of its own, that truck replaces the lease, as yours would (${link("leasing")}).`),
          h3("How it plays"),
          list([
            `<b>By the book.</b> It runs legal hours, at legal speed, with its maintenance done. In a world of people's companies, nothing the game runs breaks a rule.`,
            `<b>Its own temper.</b> Each one's dispatcher has standing orders like yours, with its own appetite: some hold out for a fat margin, others take a sure thing.`,
            ...(standInCash
              ? [`<b>On the ${term("cash-floor", "cash floor")}.</b> After ${hours(cfg.bookNow.desperation.idleHours)} with no load, its dispatcher prices on the load's cash cost instead of the full break-even, as yours does for a truck you drive (${link("the-owners-limits", "The owner's limits", "cash-floor")}).`]
              : []),
            ...(backhaul
              ? [`<b>The way out of a slow town.</b> With no load, it takes a cheap ${term("backhaul")} toward a market where it waits less, by the same rule your dispatcher follows when you tick the cheap way out on its floor (${link("headhauls-and-backhauls")}).`]
              : []),
            `<b>Its own books.</b> It earns, pays the same costs from its own account, and can run out of money exactly as you can.`,
          ]),
          h3("When one fails"),
          p(`A stand-in that goes broke is wound up like any company: any truck of its own is sold, and once that's done and at least ${days(cfg.insolvency.restartAfterDays)} have passed since the wind-up began, it starts over on the lessor's truck, with the trailer it started on${leasesAgain ? `. One left with no truck at all and none on order takes the lessor's lease again; where the game can't give it one, it winds down and leaves the market for good, and the next month's arrivals can take its place under the cap of ${num(ho.standInsCap)}` : ""}. ${link("going-broke")} has the wind-up in full.`),
        ]
      : [];

  const freight = follow
    ? [
        h2("Freight follows the trucks"),
        p(`With no companies of the game's own to add or retire, the game moves the other side instead: the freight. ${dial.enabled ? `` : `The ${term("population-dial", "population dial")} is switched off in this world (${link("booms-and-busts")}). `}Once a game day it counts the trucks${working ? " at work" : ""} and sets the game's shippers to post about this many loads a day:`),
        list([
          `<b>The aim:</b> ${dec(ft.perTruckDay)} loads a day for each truck counted, across the open cities, shared out by each city's size.`,
          `<b>The band:</b> the aim a truck a day is held between ${dec(ft.band[0])} and ${dec(ft.band[1])} loads.`,
          `<b>The slow wave:</b> the aim swings up to ${pct(ft.cycleAmp)} either way over ${days(ft.cycleDays)}, starting at its own point in each world. Inside the band that's ${dec(lo)} to ${dec(hi)} loads a truck a day${crestCut ? ": the band cuts off the wave's crest" : ""}.`,
          `<b>The pace:</b> the shippers move toward the aim a little each day, at most about ${pct(monthUp)} up or ${pct(monthDown)} down over a game month, so new trucks thin the board for a while before the freight catches up.`,
          `<b>The floor:</b> however few trucks there are, the shippers aim at no fewer than ${num(ft.minLoadsDay)} loads a day.`,
          ...(working
            ? [
                `<b>Which trucks count:</b> every truck a company runs, each by its work. A truck with a load in hand counts as one; an idle one counts its loaded miles over the last ${days(wt.days)} divided by ${mi(wt.barMiles)}, at most one. A truck that's retired, parked or listed for sale doesn't count.`,
              ]
            : [`<b>Which trucks count:</b> every truck a company runs, one each. A truck that's retired, parked or listed for sale doesn't count.`]),
          ...(openingDays > 0
            ? [
                `<b>A new world's opening:</b> for a world's first ${days(openingDays)}, every truck counts as one, working or not, and the freight climbs to match at once, with no monthly limit. ${working ? " The day after, trucks count by their work again, and the freight drops at once where that count is lower." : ""}${people && anyStandIns && warmDays < openingDays ? ` A test world runs about ${days(warmDays)} before you arrive, so you arrive inside its opening.` : ""}`,
              ]
            : []),
        ]),
        p(`The seasons, the weather and the country's long freight cycle still raise and lower every market on top of all this. ${link("booms-and-busts")} has the cycle, and ${link("who-else-is-out-there")} the same rule in brief.`),
      ]
    : [
        h2("How much freight there is"),
        p(`In this world the game's shippers post by their own demand: each city's size and trades, the seasons and the long cycle (${link("booms-and-busts")}). ${dial.enabled ? `The ${term("population-dial", "population dial")} keeps trucks and freight in proportion by adding or retiring the game's own carriers.` : ""}`),
        p(`The rules hold a switch for freight that follows the trucks, off here: with it on, the shippers would post a set number of loads a day for each truck, so the board would grow and shrink with the companies running.`),
      ];

  const meaning = follow
    ? [
        h2("What it means for you"),
        p(`The size of the board follows the size of the world. Here is what the aim comes to at the wave's middle (${dec(mid)} loads a truck a day), before the seasons and the weather:`),
        bars(
          [
            { label: `${num(Math.ceil(floorTrucks / 2))} trucks`, value: loadsFor(Math.ceil(floorTrucks / 2)), tone: "warn", text: `${perDay(loadsFor(Math.ceil(floorTrucks / 2)))}, the floor` },
            ...(people && anyStandIns ? [{ label: `${num(testTrucks)} trucks`, value: loadsFor(testTrucks), tone: "accent" as const, text: perDay(loadsFor(testTrucks)) }] : []),
            ...(sharedLine !== null ? [{ label: `${num(sharedLine)} trucks`, value: loadsFor(sharedLine), tone: "good" as const, text: perDay(loadsFor(sharedLine)) }] : []),
            ...(sharedLine !== null ? [{ label: `${num(sharedLine * 2)} trucks`, value: loadsFor(sharedLine * 2), tone: "good" as const, text: perDay(loadsFor(sharedLine * 2)) }] : []),
          ],
          { caption: `Loads a day the game's shippers aim at across the open cities, by the trucks counted. Under about ${num(floorTrucks)} trucks the floor of ${num(ft.minLoadsDay)} holds.` },
        ),
        ...(people && anyStandIns
          ? [
              example({
                title: "A new test world",
                lines: [
                  { say: "Stand-in trucks at the opening, plus yours", fig: num(testTrucks) },
                  { say: "Loads a truck a day, at the wave's middle", fig: dec(mid), op: "×" },
                ],
                result: { say: "Loads a day the shippers aim at", fig: num(loadsFor(testTrucks), 1), op: "=" },
                note: `${ho.standInsPerMonth > 0 ? `When the month's ${num(ho.standInsPerMonth)} new stand-ins are working, the aim grows by about ${num(ho.standInsPerMonth * mid, 1)} loads a day, reached at the monthly pace. ` : ""}That's the whole country's freight from the game's shippers, spread over the open cities by their size, before the seasons and the weather move it.`,
              }),
            ]
          : []),
        list([
          `<b>A few trucks, a short board.</b> A young world has few loads on offer, and few trucks bidding for them. Rates are still set city by city, by the loads and the idle trucks near each (${link("how-rates-are-set")}).`,
          `<b>Another company is two things.</b> Its truck bids against yours wherever it works. Once the world is past the floor of ${num(ft.minLoadsDay)} loads a day, its truck also adds about ${dec(mid)} loads a day to the country's freight${working ? " while it works" : ""}, arriving at the monthly pace and shared over every open city by size; under the floor it adds competition and no freight. The freight goes everywhere; the competition goes where its truck goes.`,
          working
            ? `<b>Trucks that sit draw less freight.</b> A company whose trucks stand idle counts for less every day they stand, and the freight shrinks to match, for everyone.`
            : `<b>Parked trucks draw nothing.</b> A parked truck isn't counted, so the freight doesn't follow it.`,
          `<b>New arrivals take a while to pay off.</b> At most about ${pct(monthUp)} more freight a month, so a rush of new trucks means a thin month first.`,
        ]),
        p(`${link("rivals-and-ranks")} is where you measure yourself against the others.${openMap ? ` As the trucks add up, the map opens more cities too: ${link("the-map-opens-city-by-city")}.` : ""}`),
      ]
    : [];

  return article({
    id: "a-world-of-players",
    section: "start",
    title: "A world of players",
    summary: people
      ? "Who shares a world with you, the stand-in companies a test world adds and exactly how they play, and how the game's freight follows the trucks at work."
      : "Who shares this world with you, and how a world of people's companies only, written into the rules and switched off here, would work.",
    level: "game",
    body: [
      p(
        people
          ? `In LANES the companies are the players. The game supplies the freight and the businesses around it, and people supply the carriers and the brokerages. This page says who is in a world, what the stand-in companies in a test world are and do, and how the amount of freight keeps pace with the trucks.`
          : `This page is about who shares a world with you, and about a way of running a world that the game's rules hold but this world has switched off.`,
      ),
      ...who,
      ...standIns,
      ...freight,
      ...meaning,
      ...(people
        ? [
            julia(
              follow
                ? `A new rival is competition today and, once the world is busy enough, a little more freight later. Keep your truck busy and let the others worry about you.`
                : `Every company you meet here is a person's. Treat their bids like weather: you can't change it, you can only dress for it.`,
            ),
          ]
        : []),
      h2("Read next"),
      list([
        `Before: ${link("worlds", "Live and test worlds")}.`,
        `Beside it: ${link("the-map-opens-city-by-city")}.`,
        `Deeper: ${link("who-else-is-out-there")}, ${link("booms-and-busts")}, ${link("how-rates-are-set")} and ${link("rivals-and-ranks")}.`,
      ]),
    ],
  });
};
