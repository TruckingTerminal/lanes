import type { EconomyConfig } from "@lanes/config";
import { standInsArrive } from "../../../copy.js";
import { article, clock, days, example, fd, flow, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, table, term } from "../../kit.js";

/**
 * D3: the limits an owner sets on the dispatcher of a person's company (dispatcher.limits, live): the floor on the card's
 * break-even and how it eases (standingOrders.ts floorRate, partsAt), the cheap way out (dispatcherLimits.ts cheapOutBelow),
 * the reach (reachMult, reachMi, orderEmptyMi), the home region (region.ts placeEndsInRegion), the owner first (rule 4),
 * the notice before an empty run (repositionNoticeRounds, repositionPays, emptyRun), the log (logDays, logCap, logPerTruck,
 * record), Book now first (bookNowFirst, lookAfterRound, readyAheadDays, readyWaitFloor) and the fair turn (fairTurn,
 * board.ts lookInLine). Docs batch W90: the cash floor (cashFloor, dispatcherFloorBasis) and, with dispatcher.backhaul on,
 * the backhaul rule in place of the cheap way out (backhaulOn, backhaulFloorOf, priceBackhaul, runAllows). The example's break-even is the lessor's truck of the break-even article (M4), worked the same way.
 */
export default (cfg: EconomyConfig) => {
  const lim = cfg.dispatcher.limits;
  const k = cfg.bookNow.desperation;
  const rounds = cfg.time.boardRoundHours;
  const radius = cfg.map.nearbyRadiusMi;
  const on = lim.enabled;
  const humansOnly = cfg.population.humansOnly.enabled;

  // The example's break-even: the lessor's truck, a day's driving loaded, the board's usual empty runs (as M4 works it).
  const ops = cfg.equipmentOps;
  const fee = cfg.token.settlementFee?.enabled ? cfg.token.settlementFee.share : 0;
  const loaded = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const [ra0, ra1] = cfg.labor.dispatcher.reloadAware;
  const weight = cfg.board.reloadWeight * (ra0 + (ra1 - ra0) * cfg.labor.owner.humanSkill);
  const dh = cfg.board.reloadDeadheadMi + weight * cfg.board.reloadDeadheadMi;
  const driven = loaded + dh;
  const wages = driven * cfg.costs.driverWagePerMile * (ops.enabled ? ops.driverPayMult.van : 1);
  const fuelMiles = ops.enabled ? loaded * ops.loadedFuelMult + dh * ops.emptyFuelMult : driven;
  const tr = cfg.tractors.workhorse;
  const cond = cfg.wear.npcLeaseCondition;
  const fuel = (fuelMiles / (tr.mpg * (1 - cfg.wear.mpgLossWorn * (1 - cond)))) * cfg.fuel.baseFd;
  const upkeep = driven * (tr.maintPerMile * (1 + cfg.wear.maintRiseWorn * (1 - cond)) + cfg.trailers.van.maintPerMile);
  const be = (fuel + wages + upkeep) / (loaded * (1 - cfg.costs.npcLeaseShareOfGross - fee));

  // The example's floor: a player's choice on the sheet, not a config figure.
  const margin = 0.1;
  const half = 0.5;
  const desperate = half * k.atHomeMult; // half a day's clock gone, the truck inside the home market
  const eased = margin * (1 - half);
  const easedHome = margin * (1 - desperate);
  const cheapUnder = lim.cheapOutShare * 1;

  // The reach: an owner's empty miles at the new dispatcher's figure, read by the hours with no load.
  const ownMi = lim.defaultEmptyMi ?? cfg.board.reloadDeadheadMi;
  const cap = lim.reach.capMi ?? null;
  const reachAt = (h: number) => {
    const over = h - k.idleHours;
    const mult = lim.reach.enabled && over > 0 ? Math.min(lim.reach.capMult, 1 + (lim.reach.perDay * over) / 24) : 1;
    const wide = ownMi * mult;
    return cap === null ? wide : Math.min(wide, Math.max(ownMi, cap));
  };
  const reachHours = [0, k.idleHours, k.idleHours + 24, k.idleHours + 48, k.idleHours + 24 * ((lim.reach.capMult - 1) / lim.reach.perDay)];
  const reachRows = reachHours.map((h) => [h === 0 ? "Just free" : `${hours(h)} with no load`, mi(reachAt(h))]);
  const fullDays = (lim.reach.capMult - 1) / lim.reach.perDay;

  const region = lim.defaultRegionMi;
  const turn = lim.fairTurn?.enabled === true;
  const first = lim.bookNowFirst?.enabled === true;
  const after = lim.lookAfterRound?.enabled === true;
  const ahead = lim.readyAheadDays ?? 0;
  const notice = lim.repositionNoticeRounds;
  const run = lim.emptyRun;
  // Docs batch W90: the cash floor (dispatcher.limits.cashFloor, standingOrders.ts dispatcherFloorBasis) and the backhaul
  // rule (dispatcher.backhaul, backhaulOn, backhaulFloorOf), each said both ways.
  const cashFloor = on && lim.cashFloor?.enabled === true;
  const drawStays = cfg.labor.owner.drawStays;
  const bh = cfg.dispatcher.backhaul;
  const bhOn = bh?.enabled === true;

  return article({
    id: "the-owners-limits",
    section: "dispatcher",
    title: "The owner's limits",
    summary: "The limits you set for your dispatcher: the floor on each load's break-even, how far empty it can send a truck, the home region, your own bids first, notice before an empty run, Book now first and the fair turn.",
    level: "game",
    body: [
      p(`Your dispatcher works while you're away, but it never works without rules. You set them, and it follows them every round, with no exceptions. This page goes through each of those ${term("limits", "limits")} in turn: what it says, how the game checks it, and what it does to your trucks. ${link("standing-orders", "Standing orders")} shows you the card where you set them. ${link("the-dispatcher-at-work", "The dispatcher at work")} shows you what the dispatcher does inside them.`),
      fromZero(
        [
          p(`Plenty of real owner-operators pay someone else to find their freight. They don't just hand over the keys and hope. They give the dispatcher a short list: the least a load has to pay per mile, the parts of the country they will and won't run, how long they want to stay out. A good dispatcher works inside that list and calls before stepping outside it.`),
          p(`That's the deal in LANES too, except the list is written down as rules that the game checks. The other difference is that the game's dispatcher never calls to ask. If something is inside your limits, it goes ahead. If it's outside them, it doesn't.`),
        ],
        "A dispatcher with a rule book",
      ),
      on
        ? p(`In this game, these limits apply to the dispatcher at every company a player runs. They don't apply to the companies the game runs${humansOnly ? `. In a world of players' companies, the only ones the game runs are the stand-ins in a test world. There are ${num(cfg.population.humansOnly.standIns)} when the world opens.${standInsArrive(cfg)}` : "."}`)
        : p(`These limits are switched off in this world. A player's dispatcher prices loads by its own judgment, with the usual small mistakes a dispatcher makes, and none of the rules below apply.`),
      h2("The rules at a glance"),
      steps([
        `<b>The dispatcher prices from the card's break-even and never goes under your floor.</b> It uses exactly the ${term("break-even")} that the load card shows and adds your margin on top.${cashFloor && drawStays ? ` If you drive a truck yourself and it's been sitting, it moves to the load's cash cost instead (see the cash floor, below).` : ""}${bhOn ? ` The cheap way out, if you check its box, is the only way under the floor (see below).` : ""}`,
        `<b>Reach.</b> It only sends a truck as far empty to a pickup as you allow, plus a little farther the longer the truck goes without a load.`,
        `<b>Home region.</b> It only takes a load that ends inside your ${term("home-region", "home region")}, or closer to home than where the truck starts.`,
        `<b>You first.</b> While you have your own bid on a truck, the dispatcher leaves that truck alone.`,
        `<b>Notice.</b> It only runs a truck empty to another market if you ordered it to, and it tells you a round before the truck goes.`,
        `<b>The log.</b> It writes down what it did and why it passed over a load.`,
      ]),
      p(`There are two more rules on top of those: ${first ? `<b>Book now first</b>, which keeps its bids from undercutting a load's own Book now price,` : `<b>Book now first</b> (switched off in this world)`} and ${turn ? `<b>the fair turn</b>, which settles who picks first when several trucks want the same load` : `<b>the fair turn</b> (switched off in this world)`}.`),

      h2("The floor, on the card's own break-even", "the-floor"),
      p(`The load card's break-even counts everything a load costs this truck: fuel, the driver, upkeep, the lessor's share if you lease the truck, tolls, the hills, the empty miles to the pickup, and the empty run the truck will probably make after it delivers (${link("break-even")}). The dispatcher uses that same figure. It doesn't estimate or guess. If the card says a load pays your floor, the dispatcher agrees.`),
      p(`Your floor is that break-even plus a margin you pick on the sheet. The choices run from no margin at all up to a healthy cushion. If a load can't pay the floor, the dispatcher doesn't bid on it or book it.`),
      h3("The cash floor", "cash-floor"),
      cashFloor
        ? p(
            drawStays
              ? `When you drive a truck yourself, your pay stays with the company, so the truck can change floors. After ${hours(k.idleHours)} with no load, the dispatcher stops using the card's break-even and uses the load's cash cost per mile. That's the rate where a load leaves you with exactly as much cash as you had before. It counts fuel${cfg.costs.fuelTax.enabled ? ", the fuel tax" : ""}, upkeep, expected repairs and tolls. It doesn't count your own pay, the week's insurance bill (which you owe no matter what the truck hauls) or the empty run after delivery. The floor is then the lower of the two, and it never eases below the cash cost. On the cash floor alone, no load the truck takes costs your company cash${bhOn ? ", but the cheap way out below can go under that floor" : ""}. On the Dispatcher's desk, the text under the floor tells you which one each truck is using. Booking a load stops the clock, so the truck goes back to the card's break-even once it takes one. If a hired driver drives the truck, it always uses the card's break-even.`
              : `The cash floor is switched on in this world, but no truck uses it. Here a driver's pay always leaves the company, even when the driver is the owner, so every truck stays on the card's break-even.`,
          )
        : p(`The cash floor is switched off in this world, so every truck uses the card's break-even, no matter how long it has sat. If it were on, a truck you drive yourself would move to a floor on the load's cash cost after ${hours(k.idleHours)} with no load. That leaves out your own pay and the week's insurance, so the truck would take any load that adds cash. Once it booked a load, it would go back to the card's break-even.`),
      h3("How the floor eases"),
      p(`If a floor never moved, it could leave a truck stuck in a quiet town forever. So the floor eases, which means it comes down, as the truck needs to get moving. Two clocks measure how much it needs to move, and the one that's further along counts:`),
      list([
        `<b>Hours with no load.</b> This clock starts when the truck is free. After ${hours(k.idleHours)} with nothing, the margin is gone and the floor is break-even itself.`,
        `<b>Days from home.</b> The driver's days out start to count after ${days(k.awayAfterDays)}. After ${days(k.awayDays)} more, they count in full.`,
      ]),
      p(`Inside the home market (within ${mi(radius)} of home), the floor eases only ${pct(k.atHomeMult)} as far. A driver at home doesn't cost you a layover, so it's cheaper to wait there. ${link("standing-orders", "Standing orders")} has the tables, hour by hour and day by day.`),
      h3("The cheap way out", "cheap-way-out"),
      bhOn && bh
        ? [
            p(`One box on the sheet, the ${term("cheap-way-out", "cheap way out")}, lets a truck take a load <i>under</i> its floor. In this world, it turns on the backhaul rule for your dispatcher. (The companies the game runs always use that rule.) It only works for a truck with no load and nothing booked ahead, and only when no load within reach pays the truck's floor. The load also has to go to a market where the truck shouldn't wait as long for its next one. There's one exception, for a contract tender (a load that comes with a contract). If a tender saves the truck some waiting, the dispatcher takes it as long as it pays at least that same lowest rate, no matter what else is on the board.`),
            list([
              `<b>The lowest rate it takes</b> is the highest of three rates. At the first, the load loses no more than the time it saves is worth, at ${fd(cfg.bookNow.desperation.opportunityFdPerDay * bh.waitWeight)} for each day saved (${pct(k.atHomeMult)} of that at home). At the second, you're no worse off than if you drove there empty. The third is ${pct(bh.minCashShare)} of the load's own cash cost per mile${run.cashShare !== null ? `. The truck also never loses more than ${pct(run.cashShare)} of your cash on one load` : ""}. And that lowest rate is never higher than the floor the truck would use otherwise.`,
              `<b>It doesn't undercut anyone.</b> At the round, it bids the load's ceiling, or its usual price if that's lower.${first ? " Between rounds, if you've checked <b>Book at Book now</b>, it books at the load's Book now." : ""}`,
              `<b>Several in a row.</b> If a truck takes one of these after another, it never goes back to a market it has already been to on that run. Each load also has to end somewhere with a shorter wait than anywhere on the run so far.`,
              ...(lim.repositionPays && lim.readersFloor?.enabled === true
                ? [`<b>Empty runs wait.</b> If there's a load within the truck's reach that this rule would take, and it pays at least that lowest rate, the truck doesn't run empty.`]
                : !lim.repositionPays
                  ? [`<b>Empty runs wait.</b> The truck doesn't run empty if this rule would take a load that goes to the same place, or somewhere with a shorter wait.`]
                  : []),
            ]),
            p(`When the box isn't checked, the truck sticks to its floor. ${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")} walks you through an example.`),
          ].join("")
        : p(`One box on the sheet lets the floor go <i>under</i> break-even: the ${term("cheap-way-out", "cheap way out")}. When it's checked, a truck whose floor has eased can take a load that loses a little money, as long as the load goes to a market where loads are at least ${pct(k.betterBy - 1)} easier to find than in the town where it picks up. The more the floor has eased, the further under it can go, up to ${pct(lim.cheapOutShare)} under break-even once the clocks have run out. If neither clock has started, the truck never goes under. When the box isn't checked, the floor stops at break-even.`),
      example({
        title: "One truck as the clocks run",
        lines: [
          { say: `The load card's break-even (a leased truck, ${mi(loaded)} loaded)`, fig: perMile(be) },
          { say: `Your floor in this example is break-even plus`, fig: pct(margin) },
          { say: `The truck just got free, away from home, so the floor is`, fig: perMile(be * (1 + margin)) },
          { say: `After ${hours(k.idleHours * half)} with no load, away from home, the margin drops by half to ${pct(eased, 1)}, so the floor is`, fig: perMile(be * (1 + eased)) },
          { say: `After the same hours inside the home market, where the floor eases only ${pct(k.atHomeMult)} as far, the margin is ${pct(easedHome, 1)} and the floor is`, fig: perMile(be * (1 + easedHome)) },
          ...(bhOn ? [] : [{ say: `After ${hours(k.idleHours)} with no load, away from home, with the cheap way out checked, a load to a busier market can pay as little as`, fig: perMile(be * (1 - cheapUnder)) }]),
        ],
        note: `These figures are for the leased truck in the break-even article, with fuel at the base price. Every load has its own break-even, so a real truck's floor changes with each load as well as with each hour.`,
      }),

      h2("Reach: how far empty", "reach"),
      p(`The empty miles you set on the dispatcher card are its ${term("reach")}, which is the farthest it'll send a truck empty to a pickup. It measures ${cfg.board.roadMilesHuman ? "by road" : "in miles between cities"}, from the town where the truck is free.${cap !== null ? ` Even if you type a bigger number, it won't go past ${mi(cap)}.` : ""} A new dispatcher starts at ${mi(ownMi)} until you set your own.`),
      lim.reach.enabled
        ? p(`A truck that sits gets more reach. After ${hours(k.idleHours)} with no load, its reach grows by ${pct(lim.reach.perDay)} of your figure for every extra day, up to ${num(lim.reach.capMult)} times your figure after another ${days(fullDays)}${cap !== null ? `, but never more than ${mi(cap)}` : ""}. The moment it books a load, its reach goes back to your figure.`)
        : p(`In this world, the reach stays at your figure no matter how long the truck sits.`),
      table(["The truck has been", "Its reach"], reachRows, `For a dispatcher set to ${mi(ownMi)} of empty miles.`),
      p(`When you book by hand, you can reach at least as far as the dispatcher can, so you see everything it sees.`),

      h2("The home region", "home-region"),
      p(`The home region keeps a truck from wandering off. What counts is where a load <i>ends</i>, not where the truck is now. A load passes if either of these is true:`),
      list([
        `its delivery town is no farther from your home town, by road, than the distance you set for the region; or`,
        `its delivery town is closer to home than the town the truck starts from.`,
      ]),
      flow(
        [
          { label: "A load in reach", sub: "pays the floor" },
          { label: "Ends inside the region?", sub: "delivery town to home, by road", via: "then" },
          { label: "Bid or book", tone: "good", via: "yes" },
        ],
        { caption: "If the answer is no, there's one more question: does the load end closer to home than where the truck starts? If it does, it passes too. If it doesn't, the dispatcher passes it over and logs it." },
      ),
      p(`The second test is what lets a truck come back from far away. A truck that's outside the region can still take any load that brings it closer to home, so the region never strands it.`),
      p(`The sheet gives you a few distances to choose from, plus <b>Anywhere</b>. ${region === null || region === undefined ? `A new dispatcher starts at Anywhere until you choose.` : `A new dispatcher starts at ${mi(region)} until you choose.`}`),

      h2("You first", "you-first"),
      p(`When you place a bid by hand for a truck, the dispatcher backs off from that truck. It won't bid, book or move it while your bid is in. The two of you never bid against each other. When you book by hand, none of these limits apply. If you book a load under your floor or outside your region, it's booked. The limits are for the dispatcher, not for you.`),
      cfg.freeEntry.firstBidByHand
        ? p(`If your company has only one truck, there's one more rule. The dispatcher doesn't do anything until you've made your first bid or booking by hand. The first load is always yours to choose.`)
        : "",

      h2("Notice before an empty run", "notice"),
      p(`An ${term("empty-run", "empty run")} moves an idle truck to a busier market without a load. It costs fuel and pays nothing, so the dispatcher only makes one if you order it. You do that with the box <b>Run an idle truck empty to a better market</b> on its card, which starts out unchecked.${lim.repositionPays ? ` Even then, a truck has to meet three conditions. It has sat without a load for as many rounds as you set. No load within its reach pays enough where it is. And there's a market within the miles you set (the card starts at ${mi(run.maxMi)}) with a load posted that pays the truck's floor${run.paysShare > 0 ? "" : `. That floor counts that load alone, so the miles of the empty run are an extra cost`}${run.cashShare !== null ? `. It never spends more than ${pct(run.cashShare)} of your cash on one` : ""}.` : ""}`),
      notice > 0
        ? p(`You get a notice on the truck ${num(notice)} round before it goes, with the run's miles and its cost, and it goes in the log. The notice goes away if the truck gets a load first, or if you do anything with the truck yourself, like placing a bid for it. Changing any of the dispatcher's rules clears the notices on all your trucks. <b>Stop empty runs</b> on the card switches the order off.`)
        : p(`In this world, the truck goes without any notice.`),
      lim.repositionPays ? p(`Nothing else in the game runs your trucks empty to chase freight. The only other empty run is the trip home under the home rule (${link("home-time-rules")}).`) : "",

      h2("The log", "the-log"),
      p(`Everything the dispatcher does goes in its log. That covers each bid with its rate and the floor it met, each booking, each notice and run, each load it passed over because of a limit, and why a truck didn't get a bid at a round. The log keeps ${days(lim.logDays)} of entries${lim.logPerTruck ? `. It has room for ${num(lim.logPerTruck)} for each truck, shared across the fleet, up to ${num(lim.logCap)} in all` : `, ${num(lim.logCap)} at most`}.${lim.record?.enabled ? ` Every round when an idle truck didn't get a bid has its own entry, which shows what the loads were checked against.` : ""}`),

      h2("Book now first", "book-now-first"),
      first
        ? [
            p(`${term("book-now-first", "Book now first")} is two promises. The first is that the dispatcher never bids under a load's Book now price. If your floor would put the bid lower, it asks for Book now instead. Asking for less than the shipper already offers on the spot would just be giving money away.`),
            p(`The second applies if you've turned on <b>Book at Book now when it pays your floor plus …</b>. The dispatcher checks for a load to book on the spot every ${hours(cfg.bookNow.autoEveryHours)}, before each round's bids${after ? `, and again once a round's new loads are posted` : ""}. It books the best load whose Book now pays the floor plus that extra margin.${ahead > 0 ? ` For an idle truck, it also reads the loads that will be ready by the end of the next ${ahead === 1 ? "day" : `${num(ahead)} days`}${lim.readyWaitFloor?.enabled ? `. If a load isn't ready until later, the floor goes up to cover the wait` : ""}.` : ""}`),
            p(`If a load's Book now is under the floor, the dispatcher never books it on the spot. It can still bid on that load at the round, at the floor or higher, if the load's ${term("ceiling")} allows it.`),
          ].join("")
        : p(`Book now first is switched off in this world. The dispatcher prices its bids from the floor alone, and it only books between rounds by the older order.`),

      h2("The fair turn", "fair-turn"),
      turn
        ? [
            p(`Sometimes several trucks want the same Book now load in the same minute. The ${term("fair-turn", "fair turn")} decides who picks first, and it's the truck that has waited longest for a load. At each check, the trucks from every player's company get in one line, with the longest wait at the front, and take turns.`),
            humansOnly
              ? p(`In the shared world, every company belongs to a player, so every truck is in that one line. In a test world, the game runs the stand-ins, and their trucks aren't in the line. They keep their own turns in each check.`)
              : p(`The line is only for players' trucks. The companies the game runs keep their own turns in each check.`),
            p(`Only time moves a truck up the line. No setting does. Booking a load puts the truck back at the end.`),
          ].join("")
        : p(`The fair turn is switched off in this world. Trucks pick in the order their companies were formed.`),

      inLanes({ screen: "Dispatcher, and the sheet Let the dispatcher bid", control: "Home region, The floor, Cheap way out, Let it bid" }, [
        p(`The first time you switch the dispatcher on, the sheet <b>Let the dispatcher bid</b> asks you for the two limits that matter most: <b>Home region: how far from home can it send the truck?</b> and <b>The floor: the least a load must pay</b>, with the <b>Cheap way out to a busier market</b> box under it. <b>Let it bid</b> saves them.`),
        p(`After that, you'll find every limit on the dispatcher card: the floor, the empty miles, the home region, Book now, the empty-run order and <b>Stop empty runs</b>. Under it, <b>What the dispatcher did</b> is the log, with the newest entries first.`),
      ]),
      julia(`I like a floor I can explain out loud. If you can't say why a load at that rate is worth your truck's day, it's probably the wrong number.`),

      h2("What it means for your decisions"),
      list([
        `<b>The floor matters more than anything else you set.</b> Set it too high, and your trucks sit while the clocks bring it down anyway. Set it too low, and they run hard for very little. The log tells you which one you have. If you see a lot of "Closest to your floor" entries, the market is paying less than your floor.`,
        `<b>The region decides where your fleet spends its time.</b> A small region keeps your drivers near home and rested. A big one finds more freight. ${link("home-time-rules")} works together with it.`,
        `<b>More reach costs you something.</b> Every empty mile is already in the break-even, so a long reach doesn't make a bad load look good. It just lets the dispatcher see more loads.`,
        `<b>You can always step in.</b> When you know something the rules can't, like a city that's about to get busy, book the load yourself.`,
      ]),
      h2("Common mistakes"),
      list([
        `Setting a home region and then wondering why a truck far away took a load "away from home". It didn't. A load that ends closer to home always passes.`,
        bhOn
          ? `Expecting the cheap way out to take any loss. It only takes a cheap load to get to a shorter wait, and it never loses more than it would cost to drive there empty.`
          : `Expecting the cheap way out to help a truck that just got free. It only opens up as the clocks run.`,
        `Leaving your own bid on a truck and then wondering why the dispatcher didn't do anything with it. That's rule four.`,
        `Checking the empty-run box and forgetting that every run costs fuel. The notice is your chance to stop one.`,
      ]),
      h2("Read next"),
      p(`${link("standing-orders")} covers the card itself. ${link("the-dispatcher-at-work")} walks you through a round as it happens. ${link("home-time-rules")} covers the way home. ${link("out-dispatch-your-dispatcher")} covers when your own judgment beats the rules. The rounds run at ${rounds.map((h) => clock(h)).join(" and ")}.`),
    ],
  });
};
