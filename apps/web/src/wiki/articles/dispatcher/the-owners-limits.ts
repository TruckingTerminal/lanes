import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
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
    summary: "The fence you build around your dispatcher: the floor on each load's break-even, how far empty it may send a truck, the home region, your hand first, notice before an empty run, Book now first and the fair turn.",
    level: "game",
    body: [
      p(`Your dispatcher works while you are away, but it never works without rules. You set them; it keeps them, every round, without exception. This page goes through each of those ${term("limits", "limits")} in turn: what it says, how the game tests it, and what it does to your trucks. ${link("standing-orders", "Standing orders")} shows the card where you set them; ${link("the-dispatcher-at-work", "The dispatcher at work")} shows what it does inside them.`),
      fromZero(
        [
          p(`Plenty of real owner-operators pay someone else to find their freight. They don't hand over the keys and hope. They give the dispatcher a short list: the least a load must pay a mile, the parts of the country they will and won't run, how long they want to stay out. A good dispatcher works inside that list and calls before stepping outside it.`),
          p(`That is the deal in LANES too, written down as rules the game checks. The difference is that the game's dispatcher never calls to ask. Inside your limits it acts; outside them it doesn't.`),
        ],
        "A dispatcher with a rule book",
      ),
      on
        ? p(`In this game the limits bind the dispatcher of every company a person runs. They don't bind the companies the game runs${humansOnly ? `, and in a world of people's companies only the test world's ${standInsSaid(cfg, "stand-ins")} are those` : ""}.`)
        : p(`In a world where these limits are switched off, a person's dispatcher prices loads by its own reading, with a dispatcher's usual small mistakes, and none of the rules below apply.`),
      h2("The rules at a glance"),
      steps([
        `<b>Price on the card's break-even, never under your floor.</b> The dispatcher uses exactly the ${term("break-even")} the load card shows, and adds your margin on top.${cashFloor && drawStays ? ` A truck you drive yourself that has sat moves to the load's cash cost (the cash floor, below).` : ""}${bhOn ? ` The cheap way out, if you tick it, is the one way under the floor (below).` : ""}`,
        `<b>Reach.</b> It sends a truck empty to a pickup only as far as you allow, a little further the longer the truck has had no load.`,
        `<b>Home region.</b> It takes a load only if the load ends inside your ${term("home-region", "home region")}, or nearer home than where the truck starts.`,
        `<b>You first.</b> While you have a bid of your own on a truck, the dispatcher leaves that truck alone.`,
        `<b>Notice.</b> It runs a truck empty to another market only if you ordered it, and posts the run a round before it goes.`,
        `<b>The log.</b> It writes down what it did and why it passed over a load.`,
      ]),
      p(`Two more rules sit on top: ${first ? `<b>Book now first</b>, which keeps its bids from undercutting a load's own Book now price,` : `<b>Book now first</b> (switched off in this world)`} and ${turn ? `<b>the fair turn</b>, which settles who picks first when several trucks want the same load` : `<b>the fair turn</b> (switched off in this world)`}.`),

      h2("The floor, on the card's own break-even", "the-floor"),
      p(`The load card's break-even counts everything a load costs this truck: fuel, the driver, upkeep, the lessor's share if the truck is leased, tolls, the hills, the empty miles to the pickup and the empty run it will likely make after delivering (${link("break-even")}). The dispatcher prices on that same figure. It does not estimate or guess. If the card says a load clears your floor, the dispatcher agrees.`),
      p(`Your floor is that break-even plus a margin you pick on the sheet: a short list, from break-even itself up to a healthy cushion. A load that can't pay the floor gets no bid and no booking.`),
      h3("The cash floor", "cash-floor"),
      cashFloor
        ? p(
            drawStays
              ? `A truck you drive yourself, whose pay stays with the company, changes floors once it has had no load for ${hours(k.idleHours)}: its dispatcher prices it on the load's cash cost a mile, the rate at which a load adds nothing to cash, not on the card's break-even. That cash cost is fuel${cfg.costs.fuelTax.enabled ? ", the fuel tax" : ""}, upkeep, expected repairs and tolls; not your own pay, the week's insurance bill (owed whatever the truck hauls) or the empty run after delivery. The floor is then the lower of the two, never eased under the cash cost; on the cash floor alone, no load the truck takes costs the company cash${bhOn ? ", though the cheap way out below can go under it" : ""}. The Dispatcher's desk says, under the floor's line, which one each truck prices on. A booking stops the clock, so the truck is back on the card's break-even once it takes a load. A truck a hired driver drives stays on the card's break-even throughout.`
              : `Switched on in this world, but here a driver's pay always leaves the company, the owner's own included, so no truck is on it: every truck stays on the card's break-even.`,
          )
        : p(`Switched off in this world: every truck is priced on the card's break-even, however long it has sat. With it on, a truck you drive yourself would move, after ${hours(k.idleHours)} with no load, to a floor on the load's cash cost, leaving out your own pay and the week's insurance, so it would take any load that adds cash, and back to the card's break-even once it books.`),
      h3("How the floor eases"),
      p(`A floor that never moved would leave a truck in a quiet town forever. So it eases as the truck's need to move grows. Two clocks measure that need, and the one further along counts:`),
      list([
        `<b>Hours with no load.</b> From the moment the truck is free, the clock runs. After ${hours(k.idleHours)} with nothing, the margin is gone and the floor is break-even itself.`,
        `<b>Days from home.</b> The driver's days out start to count after ${days(k.awayAfterDays)}, and after ${days(k.awayDays)} more they count in full.`,
      ]),
      p(`Inside the home market (within ${mi(radius)} of home) the need counts at ${pct(k.atHomeMult)}: a driver at home costs no layover, so waiting there is cheaper. ${link("standing-orders", "Standing orders")} has the tables, hour by hour and day by day.`),
      h3("The cheap way out", "cheap-way-out"),
      bhOn && bh
        ? [
            p(`One box on the sheet, the ${term("cheap-way-out", "cheap way out")}, lets a truck take a load <i>under</i> its floor. In this world it switches on the backhaul rule for your dispatcher (the companies the game runs work by it always). It acts for a truck with no load in hand and none booked ahead, only when no load in its reach pays the truck's floor, and only on a load toward a market where the truck should wait less for its next load. A contract tender is the exception: one that saves the truck waiting is taken down to the same least whatever else is on the board.`),
            list([
              `<b>The least it takes</b> is the highest of: the rate at which the load loses no more than the waiting saved is worth, at ${fd(cfg.bookNow.desperation.opportunityFdPerDay * bh.waitWeight)} a day saved (${pct(k.atHomeMult)} of that at home); the rate that leaves you no poorer than driving there empty; and ${pct(bh.minCashShare)} of the load's own cash cost a mile${run.cashShare !== null ? `. Nor does it lose more than ${pct(run.cashShare)} of your cash on one load` : ""}. Never more than the floor it would otherwise keep.`,
              `<b>It doesn't undercut.</b> At the round it bids the load's ceiling, or its usual ask where that's lower.${first ? " Between rounds, where you've ticked <b>Book at Book now</b>, it books at the load's Book now." : ""}`,
              `<b>A run of them</b> never goes back to a market of the run, and each load must end where the wait is shorter than anywhere on the run so far.`,
              ...(lim.repositionPays && lim.readersFloor?.enabled === true
                ? [`<b>Empty runs wait.</b> While a load in the truck's reach that the rule would take pays the rule's least, the empty-run order holds.`]
                : !lim.repositionPays
                  ? [`<b>Empty runs wait.</b> The empty-run order holds while a load the rule would take goes where the truck would run to, or somewhere with a shorter wait.`]
                  : []),
            ]),
            p(`Unticked, the floor holds. ${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")} works an example through.`),
          ].join("")
        : p(`One box on the sheet lets the floor go <i>under</i> break-even: the ${term("cheap-way-out", "cheap way out")}. Ticked, a truck whose floor has eased may take a load that loses a little money, if that load goes to a market where loads are at least ${pct(k.betterBy - 1)} easier to find than in the town it picks up in. The further the floor has eased, the further under it may go, to at most ${pct(lim.cheapOutShare)} under break-even once the clocks have run out. A truck whose clocks are both fresh never goes under. Unticked, the floor stops at break-even.`),
      example({
        title: "One truck, as the clocks run",
        lines: [
          { say: `The load card's break-even (a leased truck, ${mi(loaded)} loaded)`, fig: perMile(be) },
          { say: `Your floor, the example's choice: break-even plus`, fig: pct(margin) },
          { say: `Just free, away from home: the floor is`, fig: perMile(be * (1 + margin)) },
          { say: `${hours(k.idleHours * half)} with no load, away from home: the margin halves to ${pct(eased, 1)}, so the floor is`, fig: perMile(be * (1 + eased)) },
          { say: `The same hours inside the home market (the need at ${pct(k.atHomeMult)}): margin ${pct(easedHome, 1)}, floor`, fig: perMile(be * (1 + easedHome)) },
          ...(bhOn ? [] : [{ say: `${hours(k.idleHours)} with no load, away from home, cheap way out ticked, on a load to a busier market: as low as`, fig: perMile(be * (1 - cheapUnder)) }]),
        ],
        note: `The figures are the break-even article's leased truck, with fuel at the base price. Each load has its own break-even, so a real truck's floor moves load by load as well as hour by hour.`,
      }),

      h2("Reach: how far empty", "reach"),
      p(`The empty miles you set on the dispatcher card are its ${term("reach")}: the furthest it sends a truck empty to a pickup. It measures ${cfg.board.roadMilesHuman ? "by road" : "in miles between cities"}, from the town where the truck is free.${cap !== null ? ` Whatever figure you type, it reads at most ${mi(cap)}.` : ""} A new dispatcher starts at ${mi(ownMi)} until you set your own.`),
      lim.reach.enabled
        ? p(`A truck that sits gets a longer arm. Once it has had no load for ${hours(k.idleHours)}, its reach grows by ${pct(lim.reach.perDay)} of your figure for every further day, to at most ${num(lim.reach.capMult)} times your figure after a further ${days(fullDays)}${cap !== null ? `, and never past ${mi(cap)}` : ""}. The moment it books a load, the reach is back to yours.`)
        : p(`In this world the reach stays at your figure however long the truck sits.`),
      table(["The truck has been", "Its reach"], reachRows, `A dispatcher at ${mi(ownMi)} of empty miles.`),
      p(`Your own hand reaches at least as far as the dispatcher can, so when you book by hand you see everything it sees.`),

      h2("The home region", "home-region"),
      p(`The home region keeps a truck from wandering. Its test is about where a load <i>ends</i>, not where the truck stands. A load passes when either is true:`),
      list([
        `its delivery town is within your region's miles of your home town, by road; or`,
        `its delivery town is nearer home than the town the truck starts from.`,
      ]),
      flow(
        [
          { label: "A load in reach", sub: "pays the floor" },
          { label: "Ends inside the region?", sub: "delivery town to home, by road", via: "then" },
          { label: "Bid or book", tone: "good", via: "yes" },
        ],
        { caption: "If the answer is no, one more question: does it end nearer home than where the truck starts? Yes passes too. No, and the load is passed over and logged." },
      ),
      p(`The second test is what lets a truck far from home come back. A truck that wandered out of the region can still take any load that brings it closer, so the region never strands it.`),
      p(`The sheet offers a few radii and <b>Anywhere</b>. ${region === null || region === undefined ? `A new dispatcher starts at Anywhere until you choose.` : `A new dispatcher starts at ${mi(region)} until you choose.`}`),

      h2("You first", "you-first"),
      p(`Place a bid by hand for a truck and the dispatcher steps back from that truck: no bids, no bookings, no moves for it while your bid stands. The two of you never bid against each other. A booking you make by hand answers to none of these limits: book a load under your floor or outside your region and it's booked. The limits bind the dispatcher, not you.`),
      cfg.freeEntry.firstBidByHand
        ? p(`A company with one truck has one more rule: its dispatcher waits for your first bid or booking by hand before it does anything. The first load is always yours.`)
        : "",

      h2("Notice before an empty run", "notice"),
      p(`An ${term("empty-run", "empty run")} moves an idle truck with no load to a busier market. It costs fuel and pays nothing, so the dispatcher makes one only on your order: the box <b>Run an idle truck empty to a better market</b> on its card, which starts unticked.${lim.repositionPays ? ` Even then it runs only once the truck has sat the order's rounds with no load, only when no load in its reach pays the truck where it stands, and only to a market within the order's miles (the card starts them at ${mi(run.maxMi)}) where a load is posted that pays the truck's floor${run.paysShare > 0 ? "" : `, judged on that load alone: the run's own miles are a cost on top`}${run.cashShare !== null ? `. It never spends more than ${pct(run.cashShare)} of your cash on one` : ""}.` : ""}`),
      notice > 0
        ? p(`Before it goes, the run is posted on the truck ${num(notice)} round ahead, with its miles and its cost, and logged. If a load is booked or won for the truck first, or you act on the truck yourself, the notice is withdrawn. <b>Stop empty runs</b> on the card switches the order off.`)
        : p(`In this world the run goes without notice.`),
      lim.repositionPays ? p(`Nothing else in the game runs your trucks empty to chase freight. The one other empty run is the way home, under the home rule (${link("home-time-rules")}).`) : "",

      h2("The log", "the-log"),
      p(`Everything the dispatcher does goes in its log: each bid with its rate and the floor it cleared, each booking, each notice and run, each load it passed over for a limit, and why a truck got no bid at a round. The log keeps ${days(lim.logDays)}${lim.logPerTruck ? `, room for ${num(lim.logPerTruck)} entries for each truck, shared by the fleet, up to ${num(lim.logCap)} in all` : `, at most ${num(lim.logCap)} entries`}.${lim.record?.enabled ? ` Every round in which an idle truck got no bid keeps its own entry, with what it was judged against.` : ""}`),

      h2("Book now first", "book-now-first"),
      first
        ? [
            p(`${term("book-now-first", "Book now first")} is two promises. First, the dispatcher never bids under a load's Book now price: if the floor would put a bid lower, it asks Book now instead. Selling for less than the shipper offers on the spot would only hand away money.`),
            p(`Second, with the order <b>Book at Book now when it pays your floor plus …</b> ticked, it looks for a load to book outright: every ${hours(cfg.bookNow.autoEveryHours)}, before each round's bids${after ? `, and again once a round's new loads are posted` : ""}. It books the best load whose Book now pays the floor plus that extra margin.${ahead > 0 ? ` An idle truck also reads the loads ready by the end of the next ${ahead === 1 ? "day" : `${num(ahead)} days`}${lim.readyWaitFloor?.enabled ? `, and for a load ready later the wait is priced into the floor` : ""}.` : ""}`),
            p(`A load whose Book now is under the floor is never booked on the spot, but it can still get a bid at the round, at the floor or above, if its ${term("ceiling")} allows.`),
          ].join("")
        : p(`Switched off in this world: the dispatcher prices its bids on the floor alone, and books between rounds only by the older order.`),

      h2("The fair turn", "fair-turn"),
      turn
        ? [
            p(`Sometimes several trucks want the same Book now load in the same minute. The ${term("fair-turn", "fair turn")} decides who picks first: the truck that has waited longest for a load. At each look, the trucks of every company a person runs stand in one line, longest wait first, and take turns.`),
            humansOnly
              ? p(`In the shared world every company is a person's, so every truck is in that one line. In a test world the stand-ins are run by the game and keep their own places in the look.`)
              : p(`Companies the game runs keep their own places in the look; the line is for people's trucks.`),
            p(`Nothing you set moves a truck up the line except time. Booking a load puts the truck back at the end.`),
          ].join("")
        : p(`Switched off in this world: trucks look in the order their companies were formed.`),

      inLanes({ screen: "Dispatcher, and the sheet Let the dispatcher bid", control: "Home region, The floor, Cheap way out, Let it bid" }, [
        p(`The first time you switch the dispatcher on, the sheet <b>Let the dispatcher bid</b> asks the two limits that matter most: <b>Home region: how far from home may it send the truck?</b> and <b>The floor: the least a load must pay</b>, with the <b>Cheap way out to a busier market</b> box under it. <b>Let it bid</b> saves them.`),
        p(`Later, every limit lives on the dispatcher card: the floor, the empty miles, the home region, Book now, the empty-run order and <b>Stop empty runs</b>. <b>What the dispatcher did</b> under it is the log, newest first.`),
      ]),
      julia(`I like a floor I can explain out loud. If you can't say why a load at that rate is worth your truck's day, the number is probably wrong.`),

      h2("What it means for your decisions"),
      list([
        `<b>The floor is your strongest lever.</b> Too high and trucks sit while the clocks ease it anyway; too low and they run hard for little. The log tells you which: lots of "Closest to your floor" entries mean the market is under it.`,
        `<b>The region decides where your fleet lives.</b> A tight region keeps drivers near home and fatigue low; a wide one finds more freight. ${link("home-time-rules")} works with it.`,
        `<b>Reach is a cost as well as a chance.</b> Every empty mile is already in the break-even, so a long reach doesn't make a bad load look good. It only lets the dispatcher see more.`,
        `<b>Your hand is the exception.</b> When you know something the rules can't, such as a city about to get busy, book it yourself.`,
      ]),
      h2("Common mistakes"),
      list([
        `Setting a home region and then wondering why a truck far away takes a load "away from home". It doesn't: a load that ends nearer home always passes.`,
        bhOn
          ? `Expecting the cheap way out to take any loss. It takes a cheap load only toward a shorter wait, and never at a bigger loss than driving there empty.`
          : `Expecting the cheap way out on a fresh truck. It only opens as the clocks run.`,
        `Leaving a hand bid on a truck and then wondering why the dispatcher did nothing for it. Rule four.`,
        `Ticking the empty-run order and forgetting it costs fuel each time. The notice is your chance to stop one.`,
      ]),
      h2("Read next"),
      p(`${link("standing-orders")} for the card itself; ${link("the-dispatcher-at-work")} for a round as it happens; ${link("home-time-rules")} for the way home; ${link("out-dispatch-your-dispatcher")} for where your own judgement beats the rules. The rounds run at ${rounds.map((h) => clock(h)).join(" and ")}.`),
    ],
  });
};
