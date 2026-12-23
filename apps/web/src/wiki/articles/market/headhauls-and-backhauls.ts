import type { EconomyConfig } from "@lanes/config";
import { RELOAD_FAIR_AT, RELOAD_GOOD_AT } from "@lanes/engine";
import { rateCurve } from "../../../guide/market.js";
import { article, bars, example, fd, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, table, term } from "../../kit.js";
import { MILES, PICKUP, slowTown } from "../../slowtown.js";

/**
 * M18 (docs batch W90): headhauls, backhauls and the way out of a slow town. The two words and the load's mark
 * (standingOrders.ts loadHaul: the two markets' Reload words, freight.ts reloadGrade, RELOAD_GOOD_AT, RELOAD_FAIR_AT); why
 * the load in pays more and the load out less (freight.ts refRate: the origin's ratio, reloadFactor, the exit charge;
 * bookNow.openAtRatio); the three ways out, weighed as bestExitHub weighs a run (expectedWaitDays, opportunityFdPerDay,
 * trips.ts emptyRunCost); what the dispatcher does, each switch both ways: dispatcher.limits.cashFloor
 * (dispatcherFloorBasis, cashBreakEven) and dispatcher.backhaul (backhaulOn, freeOfLoads, backhaulFloorOf, priceBackhaul,
 * backhaulRank, runAllows, backhaulHolds, truckSits.ts truckFloor); and what a player does better by hand. The worked
 * example is wiki/slowtown.ts, the engine's own figures, shared with the School's lesson. The screens' words are P90's
 * (copy-haul.ts, help/desk.ts).
 */

/** A span of days as people say it: next to none, hours under a day, else days to a tenth. */
const span = (d: number): string => (d < 1 / 24 ? "next to none" : d < 1 ? `about ${hours(d * 24)}` : `about ${num(d, 1)} days`);

export default (cfg: EconomyConfig) => {
  const T = slowTown(cfg);
  const k = cfg.bookNow.desperation;
  const r = cfg.rates;
  const lim = cfg.dispatcher.limits;
  const bh = cfg.dispatcher.backhaul;
  const bhOn = bh?.enabled === true;
  const limitsOn = lim.enabled;
  const drawStays = cfg.labor.owner.drawStays;
  const cashSwitch = limitsOn && lim.cashFloor?.enabled === true;
  const cashOn = cashSwitch && drawStays;
  const rollStep = cfg.board.rolloverCeilingStep;
  const tax = cfg.costs.fuelTax.enabled;
  const first = limitsOn && lim.bookNowFirst?.enabled === true;
  const openMap = cfg.freight.openMap?.enabled === true;
  const ahead = cfg.windows.enabled;
  const curve = rateCurve(cfg);
  const smoothDays = r.reloadSmoothingRounds / cfg.time.boardRoundHours.length;
  const [o0, o1, o2] = cfg.bookNow.openAtRatio;
  const exitCap = r.exitDeadheadMaxShareOfMiles;
  const opp = k.opportunityFdPerDay;
  const share = lim.emptyRun.cashShare;
  const settle = T.kept < 1;
  const best = (["wait", "empty", "take"] as const).reduce((a, b) => (T.ways[b].totalFd > T.ways[a].totalFd ? b : a));
  const BOUND_WORDS = { wait: "the waiting it saves", emptyRun: "the empty run's cost", cash: "the share of your cash", share: `${bh ? pct(bh.minCashShare) : ""} of the load's cash cost`, brokered: "the load's cash break-even, as on every load a brokerage posts" } as const;
  const ceilingUnder = T.out.ceiling < T.floors.card;
  // An empty-run order holds for a load the rule would take: through truckSits.ts truckFloor (readersFloor) where the
  // order runs only when no load pays (repositionPays), else through board.ts backhaulHolds, as the game's companies.
  const repositionPays = limitsOn && lim.repositionPays === true;
  const readers = limitsOn && lim.readersFloor?.enabled === true;
  const holdsHere = repositionPays && readers;
  const holdsTarget = !repositionPays;
  const MARK = { headhaul: "Headhaul", backhaul: "Backhaul", neither: "none" } as const;

  return article({
    id: "headhauls-and-backhauls",
    section: "market",
    title: "Headhauls, backhauls and the way out of a slow town",
    summary: "What a headhaul and a backhaul are, why the load into a slow town pays more and the load out pays less, and how to choose between waiting, driving empty and taking a cheap load out, by hand or by your dispatcher.",
    level: "game",
    body: [
      p(`Deliver into a slow town and your truck is standing where few loads start and plenty of trucks wait. It has three ways out: wait for a load, drive away empty, or take a cheap load out. This page is about choosing well between them: what the two trucking words mean, why the price runs one way, how the screens show it, and what your dispatcher does about it.`),
      fromZero(
        [
          p(`Freight doesn't flow evenly. A big city full of shops takes in far more than it ships, so trucks arrive loaded and leave looking for work. Truckers call the loaded run into such a place the ${term("headhaul")} and the run back out the ${term("backhaul")}. The headhaul pays well, because the shipper knows the truck may come out empty. The backhaul pays little, because every truck in town wants it.`),
          p(`So carriers do something that looks odd from the outside: they take a backhaul that pays less than their full costs, to get the truck back to where the good freight is. An empty truck earns nothing at all. A cheap load pays for part of the road, and a truck standing for days costs more than either.`),
        ],
        "On a real road",
      ),

      h2("The two words in LANES"),
      p(`Every load's sheet has a <b>Reload at</b> line: where the load leaves your truck, with a word for how easily a truck finds its next load there, <b>good</b>, <b>fair</b> or <b>poor</b> (more below). The game reads the same word for the town where the load starts, and compares the two:`),
      list([
        `<b>Backhaul</b>: the load ends where the word is better than where it starts. It runs toward busier freight.`,
        `<b>Headhaul</b>: the load ends where the word is worse. It runs into slower freight.`,
        `<b>No mark</b>: both towns have the same word.`,
      ]),
      p(`The mark shows, small, in the foot of the load's card on the board and in a city's pane, and beside the Reload line when you open the load. A Backhaul never ends at "poor", and a Headhaul never ends at "good". The mark says which way the load runs, not what it pays: it usually goes with the price, for the reasons below, but the rate is still the rate, so read it too.`),

      h2("Why the load in pays more and the load out pays less", "why-the-prices-differ"),
      p(`The game's shippers price every load from one recipe (${link("how-rates-are-set", "How rates are set")}). Four parts of it lean against a slow town:`),
      list([
        `<b>The pickup's market.</b> The rate moves with the loads per truck where the load starts (counted between ${num(curve.lo, 1)} and ${num(curve.hi, 1)}), to the power ${num(curve.exponent, 2)}. Out of a slow town that figure is low, and so is the rate.`,
        `<b>The destination.</b> A load into a market with poor ${term("reload-odds", "reload odds")} pays more: the rate times the odds to the power −${num(r.reloadExponent, 2)}, held between ×${num(r.reloadClamp[0], 2)} and ×${num(r.reloadClamp[1], 2)}. Into a busy market, a little less.`,
        `<b>The way out.</b> Every load also carries ${pct(r.exitDeadheadShare)} of the empty run a truck should expect after delivering it, at ${perMile(r.deadheadFdPerMile)}${exitCap !== null ? `, counting at most ${pct(exitCap)} of the load's own miles` : ""}. Into a hard market that run is long; into a busy one it is a short hop, so the charge is small.`,
        `<b>Book now.</b> The price you can take on the spot opens as a share of the reference rate, lower where trucks pile up: about ${pct(o0[1])} at ${num(o0[0], 1)} loads per truck, ${pct(o1[1])} at ${num(o1[0])}, ${pct(o2[1])} at ${num(o2[0])}, never above the ${term("ceiling")}.`,
      ]),
      table(
        ["", "Into the slow town", "Out of the slow town"],
        [
          ["The mark", MARK[T.inHaul], MARK[T.outHaul]],
          ["Loads per truck where it starts", num(T.busyOdds, 1), num(T.slowOdds, 1)],
          ["Reload at the destination", `${num(T.slowOdds, 1)}, ${T.slowWord}`, `${num(T.busyOdds, 1)}, ${T.busyWord}`],
          ["The destination's factor", `×${num(T.into.factor, 2)}`, `×${num(T.out.factor, 2)}`],
          ["The way-out charge", perMile(T.into.exit), perMile(T.out.exit)],
          ["Reference rate", perMile(T.into.ref), perMile(T.out.ref)],
          ["Ceiling", perMile(T.into.ceiling), perMile(T.out.ceiling)],
          ["Book now as it opens", perMile(T.into.bookNow), perMile(T.out.bookNow)],
        ],
        `The same ${mi(MILES)} each way between a busy market and a slow one, each with an even balance of freight, so its reload odds equal its loads per truck. Out of the slow town the game expects an empty run of about ${mi(T.into.runMi)}${T.into.exitMi < T.into.runMi ? `, and the charge counts ${mi(T.into.exitMi)} of it` : ""}; out of the busy one, about ${mi(T.out.runMi)}. A new world's rate level, base fuel, no tolls or hills.`,
      ),
      p(`Same road, same miles, and the load in pays about ${num(T.into.bookNow / T.out.bookNow, 1)} times the load out. Nobody is cheating anybody: the price in pays for the way out, and the price out is what a crowd of waiting trucks will take.`),

      h2("Reading it on the screens", "reading-it"),
      list([
        `<b>The Reload word.</b> "Reload at" names the destination with its word: <b>good</b> from reload odds of ${num(RELOAD_GOOD_AT, 2)}, <b>fair</b> from ${num(RELOAD_FAIR_AT, 2)}, <b>poor</b> under that. The odds are the market's balance of freight times its loads per truck lately (smoothed over about ${num(smoothDays)} days), against the average of ${openMap ? "the cities open so far" : "every market"} (${link("reload-odds", "Reload odds")}).`,
        `<b>The mark.</b> Headhaul or Backhaul beside it, by the two towns' words.`,
        `<b>The rate</b> against your ${term("break-even")}, as on every load.`,
      ]),
      p(`No mark doesn't mean no difference: between two "fair" towns, one can still be a good deal busier than the other. The word and the mark are a quick read; the rate and the miles are the decision.`),
      julia(`Mark, word, rate. Which way it runs, what waits at the end, what it pays. Four seconds, and you've done what most people skip.`),

      h2("Three ways out of a slow town", "three-ways-out"),
      steps([
        `<b>Wait.</b> Loads do come; the question is when. The game expects a carrier's wait from the market's loads per truck. A carrier based nearby waits nothing at one load per truck or more; a visitor sees only the loads not held for local carriers (${link("contracts-and-tenders", "Contracts and tenders")}), so at one load per truck it still waits ${span(T.waitAtBalance)}, and under that longer, to ${num(k.maxWaitDays)} days at most. Each day's end costs ${fd(T.waitDay.fuelFd)} of idle fuel at the base price${tax ? ` and ${fd(T.waitDay.taxFd)} of fuel tax on it` : ""}, plus the driver's ${term("per-diem", "per diem")}, ${fd(T.waitDay.perDiemFd)}, once the truck has stood a full day away from home. And the load that finally comes is still a load out of a slow town.`,
        `<b>Drive empty</b> to a busier market. Fuel, upkeep, the shop's sales tax and the driver's hours, and no pay (${term("deadhead")}).`,
        `<b>Take the cheap load.</b> A backhaul that pays less than you'd like, maybe less than your break-even, but pays for its own road and leaves the truck where the next load comes sooner.`,
      ]),
      h3("How to weigh them"),
      p(`Count each way in two parts: what it does to your cash, and the days the truck earns nothing, standing or driving empty. Then put a price on those days. The game counts a truck's day at ${fd(opp)}: it's the figure its own sums use when they weigh an empty run against the wait.`),
      example({
        title: "The backhaul out of the slow town, at its Book now",
        lines: [
          { say: `Book now, ${perMile(T.out.bookNow)} × ${mi(MILES)}`, fig: fd(T.out.bookNow * MILES) },
          ...(settle ? [{ say: `Less the ${term("settlement-fee", "settlement fee")}`, fig: fd(T.out.bookNow * MILES - T.keptFd), op: "−" as const }] : []),
          {
            say: `What leaves your cash for it: fuel, ${cfg.costs.fuelTax.enabled ? "the fuel tax, " : ""}upkeep and expected repairs over ${mi(PICKUP)} empty to the pickup and ${mi(MILES)} loaded${drawStays ? "; your own pay as the driver stays with the company" : ", and the driver's pay"}`,
            fig: fd(T.loadCashFd),
            op: "−",
          },
        ],
        result: { say: T.addsFd >= 0 ? "It adds to your cash" : "It takes from your cash", fig: fd(Math.abs(T.addsFd)), op: "=" },
        note: `The load card reads it differently. Its break-even, ${perMile(T.cardBe)}, counts fuel, the driver's pay${drawStays ? " (yours included)" : ""}, upkeep, insurance's share, expected repairs and tolls, over the empty miles to the pickup, the loaded miles and ${pct(T.afterWeight)} of the empty run expected after delivery (about ${mi(T.afterMi)}). At Book now it shows ${fd(Math.abs(T.cardFd))} ${T.cardFd < 0 ? "under" : "over"} break-even. Both are true: ${T.cardFd < 0 && T.addsFd > 0 ? "it loses on paper and still puts cash in the bank" : "the card counts more than cash"}. The truck is a Workhorse ${term("tractor")} and a ${term("dry-van", "dry van")} the company owns, new, at base fuel, on a road with no tolls or hills.`,
      }),
      table(
        ["Way out", "Cash", "Days earning nothing", `At ${fd(opp)} a day`],
        [
          ["Wait in the slow town", fd(T.ways.wait.cashFd), num(T.ways.wait.idleDays, 1), fd(T.ways.wait.totalFd)],
          [`Drive ${mi(MILES)} empty to the busy town`, fd(T.ways.empty.cashFd), num(T.ways.empty.idleDays, 1), fd(T.ways.empty.totalFd)],
          ["Take the backhaul there", fd(T.ways.take.cashFd), num(T.ways.take.idleDays, 1), fd(T.ways.take.totalFd)],
        ],
        `A visitor's wait in the slow town is ${span(T.waitHere)}, in the busy one ${span(T.waitThere)}. A driving day is ${mi(T.dayMi)}. The wait counts its idle fuel${tax ? " and the fuel tax on it" : ""} each day and the per diem for each full day (${num(T.perDiemDays)}); the week's insurance bill runs whichever way you choose, so none of the three counts it.`,
      ),
      bars(
        (["wait", "empty", "take"] as const).map((w) => ({ label: w === "wait" ? "Wait" : w === "empty" ? "Drive empty" : "Backhaul", value: T.ways[w].totalFd, tone: w === best ? ("good" as const) : ("warn" as const), text: fd(T.ways[w].totalFd) })),
        { caption: `Each way out, its cash and its days earning nothing at ${fd(opp)} a day.` },
      ),
      p(
        best === "take"
          ? `Here the cheap load wins by a distance: it adds cash and saves the days. In cash alone it beats the empty run at any rate over ${perMile(T.matchesEmptyRun)}; under that it would leave you poorer than driving there empty.`
          : `Here ${best === "wait" ? "waiting" : "driving empty"} comes out ahead: the cheap load doesn't pay enough for its road. Run the same sum on the loads in front of you.`,
      ),

      h2("What your dispatcher does", "what-the-dispatcher-does"),
      p(`Your dispatcher bids and books only at or above its ${term("floor")}: the card's break-even plus your margin, eased as the truck sits, the margin gone after ${hours(k.idleHours)} with no load (${link("the-owners-limits", "The owner's limits", "the-floor")}). In the slow town, fully eased, that floor is the backhaul's break-even, ${perMile(T.floors.card)}${ceilingUnder ? `, and even the load's ceiling, ${perMile(T.out.ceiling)}, is under it. On that floor alone, the truck sits. That's as the load opens: a shipper's own load nobody takes rolls over at the round with its ceiling up ${pct(rollStep)}, to ${perMile(T.out.ceiling * (1 + rollStep))}${T.out.ceiling * (1 + rollStep) >= T.floors.card ? ", over the floor" : ""}.` : `; the load's ceiling, ${perMile(T.out.ceiling)}, clears it, so a truck that has sat a day bids on it at the ${term("board-round", "board round")}.`}`),
      h3("The cash floor", "cash-floor"),
      cashSwitch && !drawStays
        ? p(`Switched on in this world, but here a driver's pay always leaves the company, the owner's own included, so no truck is on it: every truck is priced on the card's break-even.`)
        : cashOn
        ? p(
            `On in this world. A truck you drive yourself, whose pay stays with the company, moves to a lower floor once it has had no load for ${hours(k.idleHours)}: the load's cash cost a mile, the rate at which a load adds nothing to cash and takes nothing from it. That cost is fuel${tax ? ", the fuel tax" : ""}, upkeep, expected repairs and tolls; not your own pay, the week's insurance bill or the empty run after delivery. On the cash floor alone, no load the truck takes costs the company cash${bhOn ? "; the backhaul rule below can go under it" : ""}. A booking stops the clock, so once it takes a load it's back on the card's break-even. A truck a hired driver drives stays on the card's break-even. The Dispatcher's desk says, under the floor's line, which one the truck prices on. In the slow town the cash floor is ${perMile(T.floors.cash)}${T.out.bookNow >= T.floors.cash ? `, and the backhaul's Book now, ${perMile(T.out.bookNow)}, clears it` : ""}.`,
          )
        : p(`Off in this world: every truck is priced on the card's break-even, however long it has sat. With the cash floor on, a truck you drive yourself would move, after ${hours(k.idleHours)} with no load, to the load's cash cost a mile (fuel${tax ? " and its tax" : ""}, upkeep, repairs and tolls; not your own pay or the week's insurance), so it would take any load that adds cash, and be back on the card's break-even once it books.`),
      h3("The cheap way out", "cheap-way-out"),
      p(`One box on the dispatcher's card, under More rules, reads <b>Cheap way out to a busier market</b> (the ${term("cheap-way-out", "cheap way out")}).`),
      bhOn && bh
        ? [
            p(`In this world it switches on the backhaul rule for your dispatcher; the companies the game runs work by the same rule always. A new company starts with the box ticked; a company already bidding keeps its own choice. In its bids and bookings the rule acts only when no load in reach pays the truck's floor (a ${term("tender", "contract tender")} is the one exception: it's taken down to the same least whatever else is on the board). Then:`),
            list([
              `<b>Which trucks.</b> Only a truck with no load in hand and none booked ahead.`,
              `<b>Which loads.</b> One toward a market where the truck should wait less for its next load, by the expected wait above.`,
              `<b>The least it takes.</b> The highest of: the rate at which the load loses no more than the waiting it saves is worth, at ${fd(opp * bh.waitWeight)} a day (${pct(k.atHomeMult)} of that at home); the rate that leaves you no poorer than driving there empty; ${pct(bh.minCashShare)} of the load's own cash cost a mile${share !== null ? `; and the rate at which it loses no more than ${pct(share)} of your cash` : ""}. Never more than its ordinary floor.`,
              `<b>The price.</b> It doesn't undercut. At the round it bids the load's ceiling, or its usual ask where that's lower, never under the least.${first ? ` With the order <b>Book at Book now when it pays your floor plus …</b> ticked, it also books such a load outright between rounds, at its Book now, when that clears the least.` : ""}`,
              `<b>Which one.</b> The load whose cash result plus the days it saves, at ${fd(opp)} a day, is largest. A load that pays the ordinary floor always comes first.`,
              `<b>A run of them.</b> It never goes back to a market of the run, and each load must end where the wait is shorter than anywhere on the run so far. Any other load ends the run.`,
              holdsHere
                ? `<b>Empty runs wait too.</b> Your truck's empty-run order holds while a load in its reach that the rule would take pays the rule's least; the companies the game runs hold theirs while such a load goes where they'd run to, or somewhere with a shorter wait.`
                : holdsTarget
                  ? `<b>Empty runs wait too.</b> An empty run, yours or the game's companies', holds while such a load goes where the truck would run to, or somewhere with a shorter wait.`
                  : `<b>Empty runs.</b> The companies the game runs hold an empty run while such a load goes where they'd run to, or somewhere with a shorter wait.`,
              `<b>Your other rules hold:</b> the home region and the home time still apply. Your own bookings and bids answer to none of it.`,
            ]),
            T.rule
              ? p(`In the slow town the least is ${perMile(T.rule.least)}, set by ${BOUND_WORDS[T.rule.bound]}${T.rule.bound === "cash" ? ` (a company holding its starting cash, ${fd(T.rule.cashFd)})` : ""}. The backhaul's Book now, ${perMile(T.out.bookNow)}, clears it easily: ${first ? "booked between rounds by the Book at Book now order, it goes at Book now; bid at the round, at its ceiling" : "bid at the round, it goes at its ceiling"}, not at the least.${cashOn ? ` With the cash floor on too, a truck you drive that has sat a day takes this load on its cash floor before the rule is needed; the rule reaches the loads that pay under even the cash cost.` : ""}`)
              : "",
          ].join("")
        : p(
            `Ticked, a truck whose floor has eased may take a load a little under break-even: by the share its floor has eased, at most ${pct(lim.cheapOutShare)} under once fully eased, and only on a load to a market with at least ${pct(k.betterBy - 1)} more loads per truck lately than where it picks up. The companies the game runs do the same, up to ${pct(k.belowBreakEven)} under. In the slow town that puts the fully eased floor at ${perMile(T.floors.cheap)}: ${T.out.bookNow < T.floors.cheap ? `the backhaul's Book now, ${perMile(T.out.bookNow)}, is under it, so the dispatcher won't book it on the spot${T.out.ceiling >= T.floors.cheap ? `, but at the round it may bid between that floor and the ceiling, ${perMile(T.out.ceiling)}` : `, and its ceiling is under it too, so the truck sits`}` : `the backhaul clears it`}.`,
          ),
      table(
        ["The dispatcher's floor, fully eased", "In the slow town", "The backhaul", "In this world"],
        [
          ["The card's break-even", perMile(T.floors.card), ceilingUnder ? "Under it, ceiling and all: sits" : "Bids at the round", "Always"],
          ["Cheap way out, the older rule", perMile(T.floors.cheap), T.out.bookNow >= T.floors.cheap ? "Bids or books" : T.out.ceiling >= T.floors.cheap ? "Bids at the round, not at Book now" : "Sits", bhOn ? "Replaced by the backhaul rule" : "With the box ticked"],
          ["The cash floor, a truck you drive", perMile(T.floors.cash), T.out.bookNow >= T.floors.cash ? "Bids or books" : T.out.ceiling >= T.floors.cash ? "Bids at the round" : "Sits", cashOn ? "After a day with no load" : cashSwitch ? "On, but no truck is on it" : "Off"],
          ...(T.rule
            ? [[`The backhaul rule (a truck with nothing booked, nothing in reach paying its floor)`, perMile(T.rule.least), T.out.ceiling >= T.rule.least ? (first ? "With the Book at Book now order, books at Book now; else bids the ceiling at the round" : "Bids the ceiling at the round") : "Sits", bhOn ? "With the box ticked" : "Off"]]
            : []),
        ],
        `Each floor alone, for the backhaul out of the slow town in the example above. A bid wins only if it's the best at the round.`,
      ),

      h2("What you can do better by hand", "by-hand"),
      p(`A careful player beats any hired dispatcher here (${link("out-dispatch-your-dispatcher", "Out-dispatch your dispatcher")}). The dispatcher reads a rule; you can read the map.`),
      list([
        bhOn
          ? `<b>Plan the way out before you go in.</b> The backhaul rule reaches for a cheap load only once the truck is free with nothing booked.${ahead ? ` You can line up the backhaul while the headhaul still rolls: the board reads from where the truck will come free.` : ""}`
          : `<b>Plan the way out before you go in.</b> The dispatcher goes under break-even only as far as its floor has eased${cashOn ? ", or, for a truck you drive that has sat a day, down to the load's cash cost" : ""}.${ahead ? ` You can line up the backhaul while the headhaul still rolls: the board reads from where the truck will come free.` : ""}`,
        `<b>Price the round trip.</b> A rich headhaul plus a cheap backhaul against two ordinary loads: count both halves before you take the first.`,
        bhOn
          ? `<b>Read the board, not the average.</b> The rule weighs a market's expected wait. You can see the actual loads in the next town, a season turning, a contract tender due.`
          : `<b>Read the board, not the average.</b> The dispatcher's cheap way out goes by the markets' loads per truck lately. You can see the actual loads in the next town, a season turning, a contract tender due.`,
        ...(bhOn ? [`<b>Go back when it pays.</b> On a run of cheap loads the rule never returns to a market it left. You can, the day that market turns busy.`] : []),
        `<b>Chain them.</b> A backhaul into a busy market can set up two good loads after it: the triangle (${link("lanes-and-empty-miles", "Lanes and empty miles", "triangles")}).`,
        `<b>Know your own floor.</b> Your own bookings answer to no rule, so you can take a load under any floor when you know why.`,
      ]),
      inLanes({ screen: "Loads", control: "a load's card, and the load opened" }, [p(`The Headhaul or Backhaul mark, small, in the foot of the load's card on the board and in a city's pane. Open the load and "Reload at" shows its word with the mark beside it (in the laptop table, on the opened load's Reload row; the table's own rows carry no mark).`)]),
      inLanes({ screen: "Truck tab", control: "Your dispatcher › More rules › Cheap way out to a busier market" }, [
        p(
          bhOn
            ? `The box that lets your dispatcher take a cheap load under its floor, by the rule above; the line under it says what the rule does. When it does, the truck's card and the dispatcher's log say so in a line that starts "A cheap way out:", with what the load adds to or takes from cash, the waiting it saves and what driving there empty would cost.`
            : `The box that lets a truck that has sat, or whose driver is long from home, go a little under break-even toward a busier market. The line under it says the most it could lose on a long load.`,
        ),
      ]),
      h2("Common mistakes"),
      list([
        `Waiting in a slow town for a headhaul price. The loads out of it will never pay like the load in.`,
        `Driving empty past a cheap load going the same way.`,
        `Reading Backhaul as "a great place". It means a better word than where you are; the word itself says how good.`,
        `Taking the rich load in with no plan for the way out.`,
      ]),
      julia(`A cheap load out is not a defeat. It's a ticket back to where the money is, and somebody else is paying for most of the fuel.`),
      h2("Read next"),
      p(`Before this: ${link("lanes-and-empty-miles", "Lanes and empty miles")} and ${link("reload-odds", "Reload odds")}. After: ${link("when-a-truck-sits", "When a truck sits")} and ${link("the-owners-limits", "The owner's limits")}.`),
    ],
  });
};
