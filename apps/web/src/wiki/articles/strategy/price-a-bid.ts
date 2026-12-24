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
    summary: "How to set a bid between your break-even and the poster's ceiling: what the board weighs besides price, when Book now is the better buy, and the habits that keep a fleet paid.",
    level: "strategy",
    body: [
      p(`Every load sits on a ladder of prices. At the bottom is what it costs you to haul it; at the top is the most the poster will pay. Somewhere between are your floor, the load's Book now price, and the rate it will actually go for. Pricing a bid is choosing a rung. This page shows the ladder with real figures, what else the board weighs, and when not to bid at all.`),
      fromZero(
        [
          p(`On a spot load board, a carrier who wants a load either takes the posted price or offers a price of its own. Offer too high and someone else gets the load; too low and you haul it for nothing. The carriers who last know their cost per mile to the cent, and walk away from loads under it, unless they're taking a small loss on purpose to get somewhere better.`),
        ],
        "Spot bidding",
      ),

      h2("The ladder", "the-ladder"),
      list([
        `<b>Your ${term("break-even")}</b>: what this load costs this truck, the empty miles before and after included (${link("break-even")}).`,
        `<b>Your floor</b>: break-even plus the margin you want${cashFloor ? `, or, for a truck you drive yourself that has had no load for ${hours(cfg.bookNow.desperation.idleHours)}, the same figured on the load's cash cost, where that's lower` : ""}. Your dispatcher never goes under it${bhOn ? `, except by the cheap way out, if you tick it` : ""} (${link("the-owners-limits")}).`,
        `<b>Book now</b>: the price at which the load is yours this minute, no round, no rivals. It opens near the reference rate, higher in a tight market, and is never above the ceiling (${link("book-now")}).`,
        `<b>The ${term("ceiling")}</b>: the most the poster will pay. On a shipper's own load it is ${pct(cfg.rates.npcCeilingMarkup - 1)} over the reference; a broker's sits lower, by the broker's cut.${refuse ? ` A bid over it is refused.` : overMax > 1 ? ` A bid over it scores very badly, and over ${num(overMax, 2)} times it is refused.` : ""}`,
      ]),
      p(`Between Book now and the ceiling is where bids live. Bid at Book now or under and you've given money away for nothing: Book now gets you the load for certain, at that price or better.`),
      example({
        title: `A ${mi(loaded)} dry-van load, balanced market`,
        lines: [
          { say: "Break-even, a leased truck", fig: perMile(beLease) },
          { say: "Break-even, a new truck of your own", fig: perMile(beOwn) },
          { say: `Floor at break-even plus ${pct(margin)} (the example's choice), leased truck`, fig: perMile(beLease * (1 + margin)) },
          { say: `Reference rate (${num(mid[0], 1)} load a truck)`, fig: perMile(refMid) },
          { say: "Book now opens at", fig: perMile(bookMid) },
          { say: "Ceiling", fig: perMile(ceilMid) },
        ],
        note: `At the base fuel price, so no fuel surcharge on either side, at the rate level a world opens with, and with the lane's other factors at their middle. ${bookMid > beLease * (1 + margin) ? "" : ceilMid > beLease * (1 + margin) ? "On this lane, at a balanced market, Book now doesn't clear the leased truck's floor: there's little in it for a lessor's truck. " : "On this lane, at a balanced market, not even the ceiling reaches the leased truck's floor: no bid pays it, so a leased truck lets it go, while a truck of your own clears it with room. "}The same lane at ${num(hi[0], 1)} loads a truck: reference ${perMile(refHi)}, Book now ${perMile(bookHi)}, ceiling ${perMile(ceilHi)}.`,
      }),
      bookMid < beLease * (1 + margin)
        ? p(`What that means for a new company: in an even market, a leased truck's floor can sit above what shippers pay. The first profits are in tighter markets, on better lanes (into cities where the next load is easy to find) and on shorter hauls, whose lanes pay more a mile.`)
        : "",
      bars(
        [
          { label: "Break-even, leased", value: beLease, tone: "warn" },
          { label: "Break-even, own", value: beOwn, tone: "warn" },
          { label: "Book now", value: bookMid, tone: "accent" },
          { label: "Ceiling", value: ceilMid, tone: "good" },
        ],
        { unit: (x) => perMile(x), caption: "The balanced market's ladder. Your bid goes between your floor and the ceiling." },
      ),

      h2("What the board weighs", "what-the-board-weighs"),
      p(`At each round the board opens the sealed bids on a load and picks the best score, not simply the lowest price. Three things count, with these weights:`),
      table(
        ["", "Weight", "What earns it"],
        [
          ["Price", pct(sw.price), "How far under the ceiling, as a share of the ceiling"],
          ["Record", pct(sw.reputation), `Your reputation, from 0 to 1 (${link("reputation")})`],
          ["Nearness", pct(sw.deadhead), `Empty miles to the pickup, against ${mi(scale)}`],
        ],
      ),
      p(`A carrier based within ${mi(cfg.map.nearbyRadiusMi)} of the pickup gets a small home edge on top, larger where few carriers are based.`),
      h3("Exchange rates", "exchange-rates"),
      p(`Put the weights side by side and they become exchange rates between price and everything else:`),
      list([
        `About ${mi(milesPerPct)} nearer the pickup is worth bidding ${pct(0.01)} of the ceiling higher.`,
        `A reputation ${num(repPerPct, 3)} better is worth the same ${pct(0.01)}.`,
        `The home edge, at a fair share of carriers, is worth about ${pct(homePct / 100)} of the ceiling.`,
      ]),
      p(`So a near truck with a good record can bid higher and still win, and a far truck with a thin record has to bid lower. When your dispatcher loses a bid, the round line names who took the load and at what rate; if they bid more than you, their record, a nearer truck or a home edge is what beat you.`),
      example({
        title: "Two trucks, one load",
        lines: [
          { say: "Truck A's empty miles to the pickup", fig: mi(scale / 3) },
          { say: "Truck B's", fig: mi(scale) },
          { say: "A's nearness is worth, as a share of the ceiling", fig: pct((sw.deadhead * (2 / 3)) / sw.price, 1) },
          { say: "At this ceiling that is, a mile", fig: perMile(ceilMid * ((sw.deadhead * (2 / 3)) / sw.price)) },
        ],
        note: `With equal records, truck A can bid that much more a mile and still tie truck B. Nearness is money at the round.`,
      }),

      h2("Book now or bid", "book-or-bid"),
      p(`A bid can earn more; Book now is certain. Book now when:`),
      list([
        `its profit is one you'd be glad of, and the truck has nothing better in reach;`,
        `the truck is far from the pickup, so a nearer truck would beat your bid anyway;`,
        `the market is tight and loads are going fast: a lost bid costs a round;`,
        `the truck has sat, and another round idle costs more than the extra a bid might bring.`,
      ]),
      p(`Bid when your truck is near, your record is good, the load is still young, and you can afford to lose it. The bid sheet shows your odds as it reads them, and what loads like it usually clear near.`),
      p(`Waiting for a load's price to rise is a different thing from bidding, and rarely a plan. Every other carrier sees the same load, and your truck earns nothing while you watch it.`),

      h2("Pricing by situation", "by-situation"),
      table(
        ["Your truck and the market", "A sensible ask"],
        [
          ["Near the pickup, good record, market balanced", "Above Book now: your nearness and record carry part of the price"],
          ["Far from the pickup", "Book now if it pays, or pass: a nearer truck outscores you"],
          ["Market tight, loads going fast", "Book now: a lost round costs more than the extra"],
          ["Market soft, many trucks waiting", "Near your floor, or Book now if it clears it"],
          ["Truck idle a day or more", "Book now on anything over the eased floor; the next round may be hours away"],
          ["New company, thin record", "Lower, or Book now, until the record grows"],
        ],
        "Rules of thumb, not rules. Your break-even and floor come first in every row.",
      ),
      h3("The same load, a tight market", "tight-market"),
      example({
        title: `The ${mi(loaded)} load at ${num(hi[0], 1)} loads a truck`,
        lines: [
          { say: "Break-even, a leased truck", fig: perMile(beLease) },
          { say: "Book now", fig: perMile(bookHi) },
          { say: "Book now over break-even, a mile", fig: perMile(bookHi - beLease) },
          { say: "Ceiling", fig: perMile(ceilHi) },
          { say: "Room between Book now and the ceiling, a mile", fig: perMile(ceilHi - bookHi) },
        ],
        note: `In a tight market Book now already pays well, and the room above it is narrow. A bid buys little, and risks the round. In a balanced market the room is wider (${perMile(ceilMid - bookMid)} on the same load) but Book now pays less to begin with.`,
      }),
      p(`The bid sheet also shows what loads like this one <b>usually clear near</b>: the rate similar loads were won at lately, weighted toward the latest. It's the best single guess at where this load will go. Bid well over it only with an edge the board counts: a near truck, a strong record, a home edge.`),

      h2("Your own bids", "your-own-bids"),
      list([
        `A bid by hand is at least ${pct(cfg.board.handBidFloor ?? 0)} of the load's Book now${handLeast > 0 ? `: on the example's load, ${perMile(handLeast)}` : ""}. The board takes no bid under that.`,
        `While your bid stands, your dispatcher leaves that truck alone.`,
        `One truck wins at most one load a round${cfg.dispatcher.limits.bestWin ? `; when it would win several, it gets the one ranked first` : ""}.`,
      ]),
      humansOnly
        ? p(`Who you bid against: in a world of people's companies, other players and their dispatchers${cfg.population.humansOnly.standIns > 0 ? ` (and in a test world the stand-ins)` : ""}. Every one of them reads the same ladder.`)
        : p(`Who you bid against: other players and their dispatchers, and the carriers the game runs, whose dispatchers price by their own reading.`),

      h2("Habits that keep a fleet paid", "habits"),
      steps([
        `<b>Know the break-even before the rate.</b> The card shows both; read the green or red figure first.`,
        `<b>Bid the truck, not the load.</b> A near truck can ask more; a far one should Book now or pass.`,
        `<b>Look where the load ends.</b> A rich load into a dead end is an ordinary load (${link("read-a-market")}).`,
        `<b>Keep your record clean.</b> It's ${pct(sw.reputation)} of every bid's score.`,
        `<b>Let the dispatcher bid the routine</b>, and price the ones that matter yourself.`,
      ]),
      julia(`I've never seen a fleet go broke from losing bids. I've seen plenty go broke from winning the wrong ones.`, "concerned"),
      inLanes({ screen: "Loads tab, a load's card and its bid sheet", control: "Book now, Bid, the odds" }, [
        p(`Each load's card shows its Book now and its profit for your truck. <b>Bid</b> opens the bid sheet: your rate, the odds it reads, and what loads like it usually clear near. The round line under your dispatcher's name tells you, after the round, who took a load it lost and at what rate.`),
      ]),
      h2("Common mistakes"),
      list([
        `Bidding under Book now: you take less, and can still lose the round.`,
        `Bidding the same rate from far away as from next door.`,
        `Treating the ceiling as a target. A bid at the ceiling scores nothing on price.`,
        `Chasing a high rate into a city nobody leaves.`,
      ]),
      h2("Read next"),
      p(`${link("bidding")} for the bid sheet itself; ${link("book-now")}; ${link("contracts-or-spot")} for freight you don't bid on at all; ${link("reputation")}.`),
    ],
  });
};
