import type { EconomyConfig } from "@lanes/config";
import { localFreightRuns } from "../../../localfreight.js";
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
  const BOUND_WORDS = { wait: "the waiting it saves", emptyRun: "the empty run's cost", cash: "the share of your cash", share: `${bh ? pct(bh.minCashShare) : ""} of the load's cash cost`, brokered: "the load's cash break-even, like on every load a brokerage posts" } as const;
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
    summary: "What a headhaul and a backhaul are, why the load into a slow town pays more and the load out pays less, and how to choose between waiting, driving empty and taking a cheap load out, whether you book it yourself or your dispatcher does.",
    level: "game",
    body: [
      p(`When you deliver into a slow town, your truck ends up where few loads start and plenty of trucks are waiting. You have three ways out: wait for a load, drive away empty, or take a cheap load out. This page helps you choose between them. It covers what the two trucking words mean, why prices are higher one way than the other, how the screens show it, and what your dispatcher does about it.`),
      fromZero(
        [
          p(`Freight doesn't flow evenly. A big city full of shops takes in far more than it ships, so trucks arrive loaded and leave looking for work. Truckers call the loaded run into a place like that the ${term("headhaul")}, and the run back out the ${term("backhaul")}. The headhaul pays well, because the shipper knows the truck may come out empty. The backhaul doesn't pay much, because every truck in town wants it.`),
          p(`So carriers do something that looks odd from the outside. They take a backhaul that pays less than their full costs, just to get the truck back to where the good freight is. An empty truck doesn't earn anything at all. A cheap load pays for part of the road. And a truck that sits for days costs more than either one.`),
        ],
        "On a real road",
      ),

      h2("The two words in LANES"),
      p(`Every load's sheet has a <b>Reload at</b> line. It names the place where the load leaves your truck, and gives you a word for how easily a truck finds its next load there: <b>good</b>, <b>fair</b> or <b>poor</b> (more on that below). The game looks up the same word for the town where the load starts, and compares the two:`),
      list([
        `<b>Backhaul</b>: the load ends in a town with a better word than the one where it starts. It takes you toward busier freight.`,
        `<b>Headhaul</b>: the load ends in a town with a worse word. It takes you into slower freight.`,
        `<b>No mark</b>: both towns have the same word.`,
      ]),
      p(`The mark is small. You'll see it at the bottom of the load's card, both on the board and in a city's pane. When you open the load, it's next to the Reload line. A Backhaul never ends at "poor", and a Headhaul never ends at "good". The mark tells you which way the load runs, not what it pays. It usually goes along with the price, for the reasons below, but you should still read the rate too.`),

      h2("Why the load in pays more and the load out pays less", "why-the-prices-differ"),
      p(`The game's shippers price every load with the same recipe (${link("how-rates-are-set", "How rates are set")}). Four parts of it work against a slow town:`),
      list([
        `<b>The pickup's market.</b> The rate moves with the loads per truck where the load starts (counted between ${num(curve.lo, 1)} and ${num(curve.hi, 1)}), to the power ${num(curve.exponent, 2)}. In a slow town that figure is low, so the rate out of it is low too.`,
        `<b>The destination.</b> A load into a market with poor ${term("reload-odds", "reload odds")} pays more. The game multiplies the rate by the odds to the power −${num(r.reloadExponent, 2)}, and holds that factor between ×${num(r.reloadClamp[0], 2)} and ×${num(r.reloadClamp[1], 2)}. A load into a busy market pays a little less.`,
        `<b>The way out.</b> A truck should expect an empty run after it delivers. Every load pays for ${pct(r.exitDeadheadShare)} of that run, at ${perMile(r.deadheadFdPerMile)}${exitCap !== null ? `, counting at most ${pct(exitCap)} of the load's own miles` : ""}. Into a hard market, the run is long. Into a busy one it's a short hop, so the charge is small.`,
        `<b>Book now.</b> This is the price you can take on the spot. It opens as a share of the reference rate, and the share is lower where trucks pile up: about ${pct(o0[1])} at ${num(o0[0], 1)} loads per truck, ${pct(o1[1])} at ${num(o1[0])}, and ${pct(o2[1])} at ${num(o2[0])}. It never goes above the ${term("ceiling")}.`,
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
        `This is the same ${mi(MILES)} each way between a busy market and a slow one. Each has an even balance of freight, so its reload odds equal its loads per truck. Out of the slow town, the game expects an empty run of about ${mi(T.into.runMi)}${T.into.exitMi < T.into.runMi ? `, and the charge counts ${mi(T.into.exitMi)} of it` : ""}. Out of the busy one, it expects about ${mi(T.out.runMi)}. The figures use a new world's rate level and base fuel, with no tolls or hills.`,
      ),
      p(`It's the same road and the same miles, but the load in pays about ${num(T.into.bookNow / T.out.bookNow, 1)} times as much as the load out. Nobody is cheating anybody. The price in pays for the way out, and the price out is what a crowd of waiting trucks will take.`),

      h2("Reading it on the screens", "reading-it"),
      list([
        `<b>The Reload word.</b> "Reload at" names the destination and gives you its word: <b>good</b> for reload odds of ${num(RELOAD_GOOD_AT, 2)} or more, <b>fair</b> for ${num(RELOAD_FAIR_AT, 2)} or more, and <b>poor</b> for anything lower. The odds are the market's balance of freight times its loads per truck lately (smoothed over about ${num(smoothDays)} days), compared with the average of ${openMap ? "the cities open so far" : "every market"} (${link("reload-odds", "Reload odds")}).`,
        `<b>The mark.</b> Next to that you'll see Headhaul or Backhaul, based on the two towns' words.`,
        `<b>The rate.</b> Compare it with your ${term("break-even")}, the way you do on every load.`,
      ]),
      p(`No mark doesn't mean there's no difference. Between two "fair" towns, one can still be a good deal busier than the other. The word and the mark give you a quick read. Make the decision on the rate and the miles.`),
      julia(`Mark, word, rate. Which way it runs, what's waiting at the end, and what it pays. It takes four seconds, and most people skip it.`),

      h2("Three ways out of a slow town", "three-ways-out"),
      steps([
        `<b>Wait.</b> Loads do come. The question is when. ${localFreightRuns(cfg) ? `The game estimates a carrier's wait in two ways and uses the longer one. The first is the time between new loads for your trailer near that market, which can be days in a quiet city. The second comes from the market's loads per truck. At one load per truck or more, it's nothing for a carrier based nearby. A visitor can take only the loads that aren't held for local carriers (${link("contracts-and-tenders", "Contracts and tenders")}), so at one load per truck it still waits at least ${span(T.waitAtBalance)}.` : `The game estimates a carrier's wait from the market's loads per truck. A carrier based nearby doesn't wait at all at one load per truck or more. A visitor can take only the loads that aren't held for local carriers (${link("contracts-and-tenders", "Contracts and tenders")}), so at one load per truck it still waits ${span(T.waitAtBalance)}.`} Under that, the wait gets longer, up to ${num(k.maxWaitDays)} days at most. At the end of each day the truck is still sitting, you pay ${fd(T.waitDay.fuelFd)} of idle fuel at the base price${tax ? ` and ${fd(T.waitDay.taxFd)} of fuel tax on it` : ""}. Once it has sat for a full day away from home, each day's end also costs you the driver's ${term("per-diem", "per diem")}, ${fd(T.waitDay.perDiemFd)}, until the truck moves again. And the load that finally comes is still a load out of a slow town.`,
        `<b>Drive empty</b> to a busier market. You pay for fuel, upkeep, the shop's sales tax and the driver's hours, and you don't get paid (${term("deadhead")}).`,
        `<b>Take the cheap load.</b> This is a backhaul that pays less than you'd like, maybe even less than your break-even. But it pays for its own road, and it leaves the truck where the next load comes sooner.`,
      ]),
      h3("How to weigh them"),
      p(`Look at each way in two parts: what it does to your cash, and how many days the truck earns nothing, either sitting or driving empty. Then put a price on those days. The game counts a truck's day at ${fd(opp)}. That's the figure it uses in its own math when it weighs an empty run against the wait.`),
      example({
        title: "The backhaul out of the slow town, at its Book now",
        lines: [
          { say: `Book now, ${perMile(T.out.bookNow)} × ${mi(MILES)}`, fig: fd(T.out.bookNow * MILES) },
          ...(settle ? [{ say: `Minus the ${term("settlement-fee", "settlement fee")}`, fig: fd(T.out.bookNow * MILES - T.keptFd), op: "−" as const }] : []),
          {
            say: `The cash you spend on it: fuel, ${cfg.costs.fuelTax.enabled ? "the fuel tax, " : ""}upkeep and expected repairs over ${mi(PICKUP)} empty to the pickup and ${mi(MILES)} loaded${drawStays ? " (your own pay as the driver stays with the company)" : ", and the driver's pay"}`,
            fig: fd(T.loadCashFd),
            op: "−",
          },
        ],
        result: { say: T.addsFd >= 0 ? "It adds to your cash" : "It takes from your cash", fig: fd(Math.abs(T.addsFd)), op: "=" },
        note: `The load card reads it differently. Its break-even, ${perMile(T.cardBe)}, counts fuel, the driver's pay${drawStays ? " (yours included)" : ""}, upkeep, a share of your insurance, expected repairs and tolls. It counts them over the empty miles to the pickup, the loaded miles and ${pct(T.afterWeight)} of the empty run expected after delivery (about ${mi(T.afterMi)}). At Book now, it shows ${fd(Math.abs(T.cardFd))} ${T.cardFd < 0 ? "under" : "over"} break-even. Both are true: ${T.cardFd < 0 && T.addsFd > 0 ? "the load loses money on paper and still puts cash in the bank" : "the card counts more than cash"}. The truck is a new Workhorse ${term("tractor")} with a new ${term("dry-van", "dry van")}, and the company owns both. Fuel is at the base price, and the road has no tolls or hills.`,
      }),
      table(
        ["Way out", "Cash", "Days earning nothing", `At ${fd(opp)} per day`],
        [
          ["Wait in the slow town", fd(T.ways.wait.cashFd), num(T.ways.wait.idleDays, 1), fd(T.ways.wait.totalFd)],
          [`Drive ${mi(MILES)} empty to the busy town`, fd(T.ways.empty.cashFd), num(T.ways.empty.idleDays, 1), fd(T.ways.empty.totalFd)],
          ["Take the backhaul there", fd(T.ways.take.cashFd), num(T.ways.take.idleDays, 1), fd(T.ways.take.totalFd)],
        ],
        `A visitor's wait in the slow town is ${span(T.waitHere)}, and in the busy one it's ${span(T.waitThere)}. A driving day is ${mi(T.dayMi)}. The wait counts idle fuel${tax ? " and the fuel tax on it" : ""} for each day, and the per diem for each full day (${num(T.perDiemDays)}). The week's insurance bill comes whichever way you choose, so none of the three counts it.`,
      ),
      bars(
        (["wait", "empty", "take"] as const).map((w) => ({ label: w === "wait" ? "Wait" : w === "empty" ? "Drive empty" : "Backhaul", value: T.ways[w].totalFd, tone: w === best ? ("good" as const) : ("warn" as const), text: fd(T.ways[w].totalFd) })),
        { caption: `What each way out comes to: its cash, less ${fd(opp)} for every day that earns nothing.` },
      ),
      p(
        best === "take"
          ? `Here the cheap load wins easily. It adds cash and saves the days. On cash alone, it beats the empty run at any rate over ${perMile(T.matchesEmptyRun)}. Under that, you'd end up poorer than if you'd driven there empty.`
          : `Here ${best === "wait" ? "waiting" : "driving empty"} comes out ahead, because the cheap load doesn't pay enough for its road. Do the same math on the loads in front of you.`,
      ),

      h2("What your dispatcher does", "what-the-dispatcher-does"),
      p(`Your dispatcher bids and books only at or above its ${term("floor")}. The floor is the card's break-even plus your margin. It eases as the truck sits, and after ${hours(k.idleHours)} with no load, the margin is gone (${link("the-owners-limits", "The owner's limits", "the-floor")}). In the slow town, fully eased, that floor is the backhaul's break-even, ${perMile(T.floors.card)}${ceilingUnder ? `, and even the load's ceiling, ${perMile(T.out.ceiling)}, is under it. On that floor alone, the truck sits. ${ahead ? `But the ceiling can go up later. If nobody takes a shipper's own load, its ceiling rises ${pct(rollStep)} a round in the last ${num(cfg.windows.urgencyRounds / cfg.time.boardRoundHours.length)} days before its pickup closes. The first of those steps takes it to` : `But that's only when the load first opens. If nobody takes a shipper's own load, it rolls over at the round with its ceiling up ${pct(rollStep)}, to`} ${perMile(T.out.ceiling * (1 + rollStep))}${T.out.ceiling * (1 + rollStep) >= T.floors.card ? ", which is over the floor" : ""}.` : `. The load's ceiling, ${perMile(T.out.ceiling)}, clears it, so a truck that has sat a day bids on it at the ${term("board-round", "board round")}.`}`),
      h3("The cash floor", "cash-floor"),
      cashSwitch && !drawStays
        ? p(`The cash floor is switched on in this world. But here a driver's pay always leaves the company, even when the driver is the owner, so no truck uses it. Every truck is priced on the card's break-even.`)
        : cashOn
        ? p(
            `This is on in this world. It's for a truck you drive yourself, where your pay stays with the company. Once that truck has gone ${hours(k.idleHours)} with no load, it moves to a lower floor: the load's cash cost per mile. At that rate, a load adds nothing to your cash and takes nothing from it. The cash cost covers fuel${tax ? ", the fuel tax" : ""}, upkeep, expected repairs and tolls. It leaves out your own pay, the week's insurance bill and the empty run after delivery. On the cash floor alone, no load the truck takes costs the company cash${bhOn ? ", though the backhaul rule below can go under it" : ""}. Booking a load stops the clock, so then the truck goes back to the card's break-even. A truck with a hired driver always stays on the card's break-even. The Dispatcher's desk tells you which one a truck is using, under the floor's line. In the slow town, the cash floor is ${perMile(T.floors.cash)}${T.out.bookNow >= T.floors.cash ? `, and the backhaul's Book now, ${perMile(T.out.bookNow)}, clears it` : ""}.`,
          )
        : p(`This is off in this world. Every truck is priced on the card's break-even, no matter how long it has sat. If the cash floor were on, a truck you drive yourself would move to the load's cash cost per mile after ${hours(k.idleHours)} with no load. That counts fuel${tax ? " and its tax" : ""}, upkeep, repairs and tolls, but not your own pay or the week's insurance. So it would take any load that adds cash, and go back to the card's break-even once it books.`),
      h3("The cheap way out", "cheap-way-out"),
      p(`The dispatcher's card has a box under More rules that says <b>Cheap way out to a busier market</b> (the ${term("cheap-way-out", "cheap way out")}).`),
      bhOn && bh
        ? [
            p(`In this world, that box switches on the backhaul rule for your dispatcher. The companies the game runs always work by the same rule. A new company starts with the box checked, and a company that's already bidding keeps its own choice. The rule affects your dispatcher's bids and bookings only when no load in reach pays the truck's floor. The one exception is a ${term("tender", "contract tender")}, which your dispatcher takes down to the same least rate no matter what else is on the board. Here's how the rule works:`),
            list([
              `<b>Which trucks.</b> Only a truck that has no load now and none booked ahead.`,
              `<b>Which loads.</b> A load toward a market where the truck should wait less for its next load, based on the expected wait above.`,
              `<b>The least it takes.</b> This is the highest of these: the rate where the load loses no more than the waiting it saves is worth, at ${fd(opp * bh.waitWeight)} a day (${pct(k.atHomeMult)} of that at home); the rate that leaves you no poorer than driving there empty; ${share === null ? "and " : ""}${pct(bh.minCashShare)} of the load's own cash cost per mile${share !== null ? `; and the rate where it loses no more than ${pct(share)} of your cash` : ""}. It's never more than the truck's ordinary floor.`,
              `<b>The price.</b> It doesn't undercut. At the round, it bids the load's ceiling, or its usual ask if that's lower, but never under the least.${first ? ` If the order <b>Book at Book now when it pays your floor plus …</b> is checked, it also books a load like this outright between rounds, at its Book now, when that clears the least.` : ""}`,
              `<b>Which one.</b> It takes the load with the highest total, counting the load's cash result plus ${fd(opp)} for each day it saves. A load that pays the ordinary floor always comes first.`,
              `<b>A run of them.</b> The truck may take several cheap loads in a row. It never goes back to a market it has already been to on the run, and each load has to end where the wait is shorter than anywhere on the run so far. Any other load ends the run.`,
              holdsHere
                ? `<b>Empty runs wait too.</b> Your truck's empty-run order holds off while there's a load in reach that the rule would take and that pays the rule's least. The companies the game runs hold theirs off while a load like that goes where they'd run to, or somewhere with a shorter wait.`
                : holdsTarget
                  ? `<b>Empty runs wait too.</b> An empty run, whether it's yours or one of the game's companies', holds off while a load like that goes where the truck would run to, or somewhere with a shorter wait.`
                  : `<b>Empty runs.</b> The companies the game runs hold off on an empty run while a load like that goes where they'd run to, or somewhere with a shorter wait.`,
              `<b>Your other rules still apply,</b> including the home region and the home time. None of this affects the loads you book or bid on yourself.`,
            ]),
            T.rule
              ? p(`In the slow town, the least is ${perMile(T.rule.least)}, set by ${BOUND_WORDS[T.rule.bound]}${T.rule.bound === "cash" ? ` (a company holding its starting cash, ${fd(T.rule.cashFd)})` : ""}. The backhaul's Book now, ${perMile(T.out.bookNow)}, clears it easily, so the load doesn't go at the least. ${first ? "If the Book at Book now order books it between rounds, it goes at Book now. If the dispatcher bids at the round, it goes at the ceiling." : "The dispatcher bids at the round, and it goes at the ceiling."}${cashOn ? ` The cash floor is on too, so a truck you drive that has sat a day takes this load on its cash floor before it needs the rule. The rule is for the loads that pay even less than the cash cost.` : ""}`)
              : "",
          ].join("")
        : p(
            `When the box is checked, a truck whose floor has eased can take a load a little under break-even. How far under depends on how much the floor has eased: at most ${pct(lim.cheapOutShare)} under once it's fully eased. It works only on a load to a market with at least ${pct(k.betterBy - 1)} more loads per truck lately than the market where it picks up. The companies the game runs do the same, up to ${pct(k.belowBreakEven)} under. In the slow town, that puts the fully eased floor at ${perMile(T.floors.cheap)}. ${T.out.bookNow < T.floors.cheap ? `The backhaul's Book now, ${perMile(T.out.bookNow)}, is under it, so the dispatcher won't book it on the spot${T.out.ceiling >= T.floors.cheap ? `. But at the round, it can bid between that floor and the ceiling, ${perMile(T.out.ceiling)}` : `. The ceiling is under it too, so the truck sits`}` : `The backhaul clears it`}.`,
          ),
      table(
        ["The dispatcher's floor, fully eased", "In the slow town", "The backhaul", "In this world"],
        [
          ["The card's break-even", perMile(T.floors.card), ceilingUnder ? "Even its ceiling is under this: sits" : "Bids at the round", "Always"],
          ["Cheap way out, the older rule", perMile(T.floors.cheap), T.out.bookNow >= T.floors.cheap ? "Bids or books" : T.out.ceiling >= T.floors.cheap ? "Bids at the round, not at Book now" : "Sits", bhOn ? "Replaced by the backhaul rule" : "With the box checked"],
          ["The cash floor, a truck you drive", perMile(T.floors.cash), T.out.bookNow >= T.floors.cash ? "Bids or books" : T.out.ceiling >= T.floors.cash ? "Bids at the round" : "Sits", cashOn ? "After a day with no load" : cashSwitch ? "On, but no truck uses it" : "Off"],
          ...(T.rule
            ? [[`The backhaul rule (a truck with nothing booked and nothing in reach that pays its floor)`, perMile(T.rule.least), T.out.ceiling >= T.rule.least ? (first ? "With the Book at Book now order, books it. If not, bids the ceiling at the round" : "Bids the ceiling at the round") : "Sits", bhOn ? "With the box checked" : "Off"]]
            : []),
        ],
        `This shows each floor on its own, for the backhaul out of the slow town in the example above. A bid wins only if it's the best one at the round.`,
      ),

      h2("What you can do better by hand", "by-hand"),
      p(`A careful player beats any hired dispatcher here (${link("out-dispatch-your-dispatcher", "Out-dispatch your dispatcher")}). The dispatcher follows a rule. You can read the map.`),
      list([
        bhOn
          ? `<b>Plan the way out before you go in.</b> The backhaul rule looks for a cheap load only once the truck is free with nothing booked.${ahead ? ` You can line up the backhaul while the headhaul is still rolling, because the board shows you loads from where the truck will be free.` : ""}`
          : `<b>Plan the way out before you go in.</b> The dispatcher goes under break-even only as far as its floor has eased${cashOn ? ", or down to the load's cash cost for a truck you drive that has sat a day" : ""}.${ahead ? ` You can line up the backhaul while the headhaul is still rolling, because the board shows you loads from where the truck will be free.` : ""}`,
        `<b>Price the round trip.</b> Compare a rich headhaul plus a cheap backhaul with two ordinary loads. Count both halves before you take the first one.`,
        bhOn
          ? `<b>Read the board, not the average.</b> The rule goes by a market's expected wait. You can see the actual loads in the next town, a season that's turning, or a contract tender that's due.`
          : `<b>Read the board, not the average.</b> The dispatcher's cheap way out goes by each market's loads per truck lately. You can see the actual loads in the next town, a season that's turning, or a contract tender that's due.`,
        ...(bhOn ? [`<b>Go back when it pays.</b> On a run of cheap loads, the rule never returns to a market it left. You can, the day that market gets busy.`] : []),
        `<b>Chain them.</b> A backhaul into a busy market can set up two good loads after it. That's called a triangle (${link("lanes-and-empty-miles", "Lanes and empty miles", "triangles")}).`,
        `<b>Know your own floor.</b> The dispatcher's rules don't cover the loads you book yourself, so you can take a load under any floor if you have a good reason.`,
      ]),
      inLanes({ screen: "Loads", control: "a load's card, and the load opened" }, [p(`The Headhaul or Backhaul mark is small, and it's at the bottom of the load's card on the board and in a city's pane. Open the load, and "Reload at" shows its word with the mark next to it. In the laptop table, that's on the opened load's Reload row. The table's own rows don't have the mark.`)]),
      inLanes({ screen: "Truck tab", control: "Your dispatcher › More rules › Cheap way out to a busier market" }, [
        p(
          bhOn
            ? `This box lets your dispatcher take a cheap load under its floor, by the rule above. The line under the box says what the rule does. When the dispatcher takes one, the truck's card and the dispatcher's log tell you in a line that starts "A cheap way out:". It says what the load adds to your cash or takes from it, how much waiting it saves, and what it would cost to drive there empty.`
            : `This box lets a truck go a little under break-even toward a busier market when it has sat, or when its driver has been away from home a long time. The line under it says the most the truck could lose on a long load.`,
        ),
      ]),
      h2("Common mistakes"),
      list([
        `Waiting in a slow town for a headhaul price. The loads out will never pay like the load in.`,
        `Driving empty past a cheap load that's going the same way.`,
        `Reading Backhaul as "a great place". It only means the word is better there than where you are. The word itself tells you how good it is.`,
        `Taking the rich load in with no plan for getting back out.`,
      ]),
      julia(`A cheap load out isn't a defeat. It's a ticket back to where the money is, and somebody else is paying for most of the fuel.`),
      h2("Read next"),
      p(`Before this: ${link("lanes-and-empty-miles", "Lanes and empty miles")} and ${link("reload-odds", "Reload odds")}. After: ${link("when-a-truck-sits", "When a truck sits")} and ${link("the-owners-limits", "The owner's limits")}.`),
    ],
  });
};
