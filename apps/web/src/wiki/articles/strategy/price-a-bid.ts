import type { EconomyConfig } from "@lanes/config";
import { article, bars, enginePay, example, fd, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, table, term } from "../../kit.js";

/**
 * S3: pricing a bid, from break-even to the ceiling. The clearing's score (standingOrders.ts scoreBid: board.scoreWeights
 * price × (ceiling − rate) / ceiling, reputation × reputation, deadhead × (1 − empty miles / deadheadScaleMi), plus the home
 * edge, home.ts homeEdge with homeBase.preference), the ceiling (rates.npcCeilingMarkup; board.refuseOverCeiling,
 * overCeilingMax), Book now (bookNow.openAtRatio, never above the ceiling), the hand bid's least (board.handBidFloor of Book
 * now). The lane's reference, ceiling and Book now as the engine prices them in a new world (kit.ts enginePay), at the base
 * fuel price (no surcharge) with the market's other factors at 1. The break-evens are M4's.
 */
export default (cfg: EconomyConfig) => {
  // The break-even article's two trucks (M4), a day's driving loaded, the board's usual empty runs.
  const ops = cfg.equipmentOps;
  // dispatcher.limits.cashFloor (standingOrders.ts dispatcherFloorBasis) and dispatcher.backhaul's cheap way out
  // (backhaulOn, backhaulFloorOf): the two ways the dispatcher's floor leaves the card's break-even plus your margin.
  const lim = cfg.dispatcher.limits;
  const cashFloor = lim.enabled && lim.cashFloor?.enabled === true && cfg.labor.owner.drawStays;
  const bhOn = cfg.dispatcher.backhaul?.enabled === true;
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
  const leaseCosts = (fuelMiles / (tr.mpg * (1 - cfg.wear.mpgLossWorn * (1 - cond)))) * cfg.fuel.baseFd + wages + driven * (tr.maintPerMile * (1 + cfg.wear.maintRiseWorn * (1 - cond)) + cfg.trailers.van.maintPerMile);
  const beLease = leaseCosts / (loaded * (1 - cfg.costs.npcLeaseShareOfGross - fee));
  const [rep0, rep1] = cfg.breakdowns.repairFd;
  const ownCosts =
    (fuelMiles / tr.mpg) * cfg.fuel.baseFd +
    wages +
    driven * (tr.maintPerMile + cfg.trailers.van.maintPerMile) +
    (loaded * cfg.insurance.baseAnnualPerTruck) / cfg.insurance.loadedMilesPerYear +
    (driven * cfg.breakdowns.per1000MiNew * tr.breakdownMult * (rep0 + rep1)) / 2 / 1000;
  const beOwn = ownCosts / (loaded * (1 - fee));

  // The lane: its reference at a balanced market and at the tightest of Book now's points, in a new world.
  const pts = cfg.bookNow.openAtRatio;
  const mid = pts[1]!;
  const hi = pts[pts.length - 1]!;
  const atMid = enginePay(cfg).board({ miles: loaded, ratio: mid[0] });
  const atHi = enginePay(cfg).board({ miles: loaded, ratio: hi[0] });
  const refMid = atMid.ref;
  const refHi = atHi.ref;
  const ceilMid = atMid.ceiling;
  const bookMid = atMid.bookNow;
  const ceilHi = atHi.ceiling;
  const bookHi = atHi.bookNow;
  const margin = 0.05; // the example's floor: a player's choice
  const handLeast = (cfg.board.handBidFloor ?? 0) * bookMid;

  // The score's exchange rates.
  const sw = cfg.board.scoreWeights;
  const scale = cfg.board.deadheadScaleMi;
  const milesPerPct = (sw.price * 0.01) / (sw.deadhead / scale);
  const repPerPct = (sw.price * 0.01) / sw.reputation; // reputation points worth 1% of the ceiling
  const homePct = cfg.homeBase.preference / (sw.price * 0.01);
  const overMax = cfg.board.overCeilingMax;
  const refuse = cfg.board.refuseOverCeiling;
  const humansOnly = cfg.population.humansOnly.enabled;

  return article({
    id: "price-a-bid",
    section: "strategy",
    title: "Price a bid",
    summary: "How to set a bid between your break-even and the poster's ceiling: what the board looks at besides price, when Book now is the better buy, and the habits that keep a fleet paid.",
    level: "strategy",
    body: [
      p(`Every load sits on a ladder of prices. At the bottom is what it costs you to haul it. At the top is the most the poster will pay. In between are your floor, the load's Book now price, and the rate it will actually go for. When you price a bid, you're picking a rung on that ladder. This page shows you the ladder with real figures, explains what the board looks at besides price, and tells you when not to bid at all.`),
      fromZero(
        [
          p(`On a spot load board, a carrier who wants a load either takes the posted price or offers a different one. Offer too high and someone else gets the load. Offer too low and you haul it for nothing. The carriers who stay in business know their cost per mile to the cent. They walk away from any load that pays less, unless they're taking a small loss on purpose to get somewhere better.`),
        ],
        "Spot bidding",
      ),

      h2("The ladder", "the-ladder"),
      list([
        `<b>Your ${term("break-even")}</b>: what this load costs this truck, including the empty miles before and after it (${link("break-even")}).`,
        `<b>Your floor</b>: your break-even plus the margin you want${cashFloor ? `. If you drive the truck yourself and it hasn't had a load for ${hours(cfg.bookNow.desperation.idleHours)}, the same margin is figured on the load's cash cost instead, when that's lower` : ""}. Your dispatcher never goes below your floor${bhOn ? `, except by the cheap way out, if you turn it on` : ""} (${link("the-owners-limits")}).`,
        `<b>Book now</b>: the price that makes the load yours this minute, with no round to wait for and no rivals. It opens near the reference rate, or higher in a tight market, and it never goes above the ceiling (${link("book-now")}).`,
        `<b>The ${term("ceiling")}</b>: the most the poster will pay. On a shipper's own load, it's ${pct(cfg.rates.npcCeilingMarkup - 1)} over the reference rate. On a broker's load, it's lower by the broker's cut.${refuse ? ` The board refuses any bid over the ceiling.` : overMax > 1 ? ` A bid over the ceiling scores very badly, and a bid over ${num(overMax, 2)} times the ceiling is refused.` : ""}`,
      ]),
      p(`Your bid belongs between Book now and the ceiling. If you bid at Book now or below it, you've given money away for nothing, because Book now gets you the load for certain, at that price or better.`),
      example({
        title: `A ${mi(loaded)} dry-van load, balanced market`,
        lines: [
          { say: "Break-even, a leased truck", fig: perMile(beLease) },
          { say: "Break-even, a new truck of your own", fig: perMile(beOwn) },
          { say: `Floor at break-even plus ${pct(margin)} (picked for this example), leased truck`, fig: perMile(beLease * (1 + margin)) },
          { say: `Reference rate (${num(mid[0], 1)} loads per truck)`, fig: perMile(refMid) },
          { say: "Book now opens at", fig: perMile(bookMid) },
          { say: "Ceiling", fig: perMile(ceilMid) },
        ],
        note: `These figures use the base fuel price (so there's no fuel surcharge on either side), the rate level a world opens with, and average values for everything else about the lane. ${bookMid > beLease * (1 + margin) ? "" : ceilMid > beLease * (1 + margin) ? "On this lane, in a balanced market, Book now doesn't reach the leased truck's floor, so there isn't much in it for a leased truck. " : "On this lane, in a balanced market, even the ceiling doesn't reach the leased truck's floor. No bid makes the load pay, so a leased truck should pass on it, while a truck you own clears its own floor with room to spare. "}Here's the same lane at ${num(hi[0], 1)} loads per truck: reference ${perMile(refHi)}, Book now ${perMile(bookHi)}, ceiling ${perMile(ceilHi)}.`,
      }),
      bookMid < beLease * (1 + margin)
        ? p(`Here's what that means for a new company. In an even market, a leased truck's floor can be higher than what shippers pay. Look for your first profits in tighter markets, on better lanes (into cities where the next load is easy to find), and on shorter hauls, which pay more per mile.`)
        : "",
      bars(
        [
          { label: "Break-even, leased", value: beLease, tone: "warn" },
          { label: "Break-even, own", value: beOwn, tone: "warn" },
          { label: "Book now", value: bookMid, tone: "accent" },
          { label: "Ceiling", value: ceilMid, tone: "good" },
        ],
        { unit: (x) => perMile(x), caption: "The ladder in a balanced market. Your bid goes between your floor and the ceiling." },
      ),

      h2("What the board weighs", "what-the-board-weighs"),
      p(`At each round, the board opens the sealed bids on a load and picks the one with the best score, which isn't always the lowest price. Three things count, and here's how much each one weighs:`),
      table(
        ["", "Weight", "What earns it"],
        [
          ["Price", pct(sw.price), "How far your bid is below the ceiling, as a share of the ceiling"],
          ["Record", pct(sw.reputation), `Your reputation, from 0 to 1 (${link("reputation")})`],
          ["Nearness", pct(sw.deadhead), `Your empty miles to the pickup, measured against ${mi(scale)}`],
        ],
      ),
      p(`If you're based within ${mi(cfg.map.nearbyRadiusMi)} of the pickup, you also get a small home edge. It's bigger in places where few carriers are based.`),
      h3("Exchange rates", "exchange-rates"),
      p(`Put the weights side by side and they work like exchange rates. You can see what everything else is worth in price:`),
      list([
        `Being about ${mi(milesPerPct)} closer to the pickup lets you bid higher by ${pct(0.01)} of the ceiling.`,
        `A reputation that's ${num(repPerPct, 3)} better is worth the same ${pct(0.01)}.`,
        `The home edge, where a fair share of carriers are based, is worth about ${pct(homePct / 100)} of the ceiling.`,
      ]),
      p(`So a truck that's close and has a good record can bid higher and still win, while a truck that's far away with a thin record has to bid lower. When your dispatcher loses a bid, the round line tells you who took the load and at what rate. If they bid more than you did, what beat you was their record, a closer truck or a home edge.`),
      example({
        title: "Two trucks, one load",
        lines: [
          { say: "Truck A's empty miles to the pickup", fig: mi(scale / 3) },
          { say: "Truck B's", fig: mi(scale) },
          { say: "What A's nearness is worth, as a share of the ceiling", fig: pct((sw.deadhead * (2 / 3)) / sw.price, 1) },
          { say: "What that comes to per mile at this ceiling", fig: perMile(ceilMid * ((sw.deadhead * (2 / 3)) / sw.price)) },
        ],
        note: `If their records are equal, truck A can bid that much more per mile and still tie truck B. Being close is worth real money when the round runs.`,
      }),

      h2("Book now or bid", "book-or-bid"),
      p(`A bid can earn you more, but Book now is certain. Use Book now when:`),
      list([
        `you'd be happy with its profit, and the truck has nothing better in reach;`,
        `the truck is far from the pickup, so a nearer truck would beat your bid anyway;`,
        `the market is tight and loads are going fast, because a lost bid costs you a round;`,
        `the truck has been sitting, and another idle round costs more than the extra money a bid might bring.`,
      ]),
      p(`Bid when your truck is close, your record is good, the load was posted recently, and you can afford to lose it. The bid sheet shows its estimate of your odds, and the rate that loads like this one usually clear near.`),
      p(`Waiting for a load's price to go up isn't the same as bidding, and it's rarely a good plan. Every other carrier sees the same load, and your truck doesn't earn anything while you watch it.`),

      h2("Pricing by situation", "by-situation"),
      table(
        ["Your truck and the market", "A sensible ask"],
        [
          ["Near the pickup, good record, balanced market", "Above Book now: your nearness and record make up for part of the price"],
          ["Far from the pickup", "Book now if it pays, or pass: a closer truck will outscore you"],
          ["Tight market, loads going fast", "Book now: losing a round costs more than the extra you'd make"],
          ["Soft market, many trucks waiting", "Near your floor, or Book now if it's above your floor"],
          ["Truck idle a day or more", "Book now on anything over your eased floor: the next round may be hours away"],
          ["New company, thin record", "Lower, or Book now, until your record grows"],
        ],
        "These are rules of thumb. In every row, your break-even and your floor come first.",
      ),
      h3("The same load, a tight market", "tight-market"),
      example({
        title: `The ${mi(loaded)} load at ${num(hi[0], 1)} loads per truck`,
        lines: [
          { say: "Break-even, a leased truck", fig: perMile(beLease) },
          { say: "Book now", fig: perMile(bookHi) },
          { say: "Book now over break-even, per mile", fig: perMile(bookHi - beLease) },
          { say: "Ceiling", fig: perMile(ceilHi) },
          { say: "Room between Book now and the ceiling, per mile", fig: perMile(ceilHi - bookHi) },
        ],
        note: `In a tight market, Book now already pays well, and there isn't much room above it. A bid gains you little and risks losing the round. In a balanced market, there's more room (${perMile(ceilMid - bookMid)} on the same load), but Book now pays less to begin with.`,
      }),
      p(`The bid sheet also shows what loads like this one <b>usually clear near</b>. That's the rate similar loads have been won at lately, with the most recent ones counting most. It's the best single guess at where this load will go. Only bid well over it if you have an edge the board counts: a truck that's close, a strong record, or a home edge.`),

      h2("Your own bids", "your-own-bids"),
      list([
        `When you bid by hand, you have to bid at least ${pct(cfg.board.handBidFloor ?? 0)} of the load's Book now price${handLeast > 0 ? `. On the load in the example, that's ${perMile(handLeast)}` : ""}. The board won't take a lower bid.`,
        `While you have a bid in for a truck, your dispatcher leaves that truck alone.`,
        `One truck wins at most one load a round${cfg.dispatcher.limits.bestWin ? `. If it would win several, it gets the one ranked first` : ""}.`,
      ]),
      humansOnly
        ? p(`Who are you bidding against? In a world of people's companies, it's other players and their dispatchers${cfg.population.humansOnly.standIns > 0 ? ` (plus the stand-ins, in a test world)` : ""}. They're all looking at the same ladder.`)
        : p(`Who are you bidding against? Other players and their dispatchers, and the carriers the game runs, whose dispatchers work out prices their own way.`),

      h2("Habits that keep a fleet paid", "habits"),
      steps([
        `<b>Know your break-even before you look at the rate.</b> The card shows both. Read the green or red figure first.`,
        `<b>Bid the truck, not the load.</b> A truck that's close can ask for more. One that's far away should Book now or pass.`,
        `<b>Look at where the load ends.</b> A high-paying load into a dead end is just an ordinary load (${link("read-a-market")}).`,
        `<b>Keep your record clean.</b> It's ${pct(sw.reputation)} of the score on every bid.`,
        `<b>Let the dispatcher bid on the routine loads</b>, and price the important ones yourself.`,
      ]),
      julia(`I've never seen a fleet go broke from losing bids. I've seen plenty go broke from winning the wrong ones.`, "concerned"),
      inLanes({ screen: "Loads tab, a load's card and its bid sheet", control: "Book now, Bid, the odds" }, [
        p(`Each load's card shows its Book now price and what your truck would make on it. <b>Bid</b> opens the bid sheet, with your rate, your estimated odds, and what loads like it usually clear near. After a round, the line under your dispatcher's name tells you who took any load it lost, and at what rate.`),
      ]),
      h2("Common mistakes"),
      list([
        `Bidding below Book now. You take less, and you can still lose the round.`,
        `Bidding the same rate from far away as you would from next door.`,
        `Treating the ceiling as a target. A bid at the ceiling scores zero on price.`,
        `Chasing a high rate into a city nobody leaves.`,
      ]),
      h2("Read next"),
      p(`${link("bidding")} covers the bid sheet itself. See also ${link("book-now")}, ${link("contracts-or-spot")} for freight you don't bid on at all, and ${link("reputation")}.`),
    ],
  });
};
