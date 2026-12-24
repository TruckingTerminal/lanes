import type { EconomyConfig } from "@lanes/config";
import { article, clock, example, flow, fromZero, h2, h3, hours, inLanes, julia, link, list, num, p, pct, steps, term, timeline, type Mark } from "../../kit.js";

/**
 * D4: the dispatcher's day: the looks for Book now (board.ts nextLookT, autoBook, lookInLine; dispatcher.limits
 * bookNowFirst, lookAfterRound), the round's bids (standingOrders.ts bidsFromStandingOrders, readTruck: the coverage
 * draw, the ranking by profit and lookaheadValue, maxBidsPerTruckPerRound; bestWin in board.ts clearRound), the log
 * (dispatcherLimits.ts logDispatch, settleLoggedBids), and the page's round line (roundresult.ts, copy-round.ts), the call
 * slip (yourcall.ts, copy-call.ts) and Julia's further orders (ui/OrderOffers.tsx).
 */
export default (cfg: EconomyConfig) => {
  const lim = cfg.dispatcher.limits;
  const rounds = cfg.time.boardRoundHours;
  const step = cfg.bookNow.autoEveryHours;
  const first = lim.enabled && lim.bookNowFirst?.enabled === true;
  const after = first && lim.lookAfterRound?.enabled === true;
  const bestWin = lim.enabled && lim.bestWin;
  const humansOnly = cfg.population.humansOnly.enabled;
  const ahead = lim.readyAheadDays ?? 0;
  // dispatcher.limits.cashFloor: a truck its owner drives, its pay kept by the company, is priced on the load's cash cost
  // once it has had no load for bookNow.desperation.idleHours (standingOrders.ts dispatcherFloorBasis, basisFloor).
  // dispatcher.backhaul: with the cheap way out ticked, a truck with no load may take one under its floor toward a market
  // where it waits less, bid at the ceiling or its usual ask (standingOrders.ts backhaulOn, backhaulFloorOf).
  const cashFloor = lim.enabled && lim.cashFloor?.enabled === true && cfg.labor.owner.drawStays;
  const bhOn = cfg.dispatcher.backhaul?.enabled === true;

  // The day's marks: a look every `step` hours, the rounds; the look before each round's bids falls on the round's minute.
  const marks: Mark[] = [];
  for (let h = 0; h < 24; h += step) if (!rounds.includes(h)) marks.push({ at: h, label: "Look", tone: "plain" });
  for (const h of rounds) marks.push({ at: h, label: first ? "Look, then the round" : "Round", tone: "accent" });

  // The example: a truck free mid-morning; its next look and its round.
  const freeAt = rounds[0]! + step / 2 + 1;
  const nextGrid = (Math.floor(freeAt / step) + 1) * step;
  const nextRound = rounds.find((h) => h > freeAt) ?? rounds[0]! + 24;
  const nextLook = first ? Math.min(nextGrid, nextRound) : nextGrid;
  const looksBefore: number[] = [];
  for (let h = nextLook; h < nextRound; h += step) looksBefore.push(h);

  const ownerSpan = cfg.labor.owner.span;
  const fleet = ownerSpan + 1;
  const passed = 1 - ownerSpan / fleet;

  return article({
    id: "the-dispatcher-at-work",
    section: "dispatcher",
    title: "The dispatcher at work",
    summary: "What your dispatcher does hour by hour: its looks for Book now loads, its bids at each round, the round line under its name, the call slip that asks you, Julia's further orders and the log.",
    level: "game",
    body: [
      p(`You've set the limits (${link("the-owners-limits")}). Now the dispatcher works. This page follows it through a day: when it looks, what it does at a round, and the three places the game shows you what it did, the ${term("round-line", "round line")}, the ${term("call-slip", "call slip")} and the log.`),
      fromZero(
        [
          p(`A real dispatcher's day is a loop. Check where each truck will be free. Scan the boards for loads near there. Work out what each pays against what it costs. Book the good ones, bid on the rest, and line up the next load before the current one delivers. Then do it again.`),
          p(`The game's dispatcher runs the same loop on a fixed clock. It never gets tired and never skips a check, which is the point of it. It also never knows anything you didn't tell it.`),
        ],
        "What dispatching is",
      ),

      h2("A day on the clock", "a-day-on-the-clock"),
      p(`Two things happen on the board each day: the ${term("dispatcher", "dispatcher")}'s looks and the board's rounds. A round is when sealed bids are opened and loads are awarded, at ${rounds.map((h) => clock(h)).join(" and ")}. A look is a quick check for loads to book outright at their Book now price.`),
      timeline(marks, { from: 0, to: 24, unit: (h) => clock(h), caption: first ? `A look every ${hours(step)}; at each round the look runs first, then the bids.` : `A look every ${hours(step)} and the rounds.` }),
      first
        ? p(`A look only books if you've ticked <b>Book at Book now when it pays your floor plus …</b>. Without it, the dispatcher only bids, at the rounds.${after ? ` With it, a look also runs just after each round, once the round's new loads are posted, for the trucks that won nothing.` : ""}`)
        : p(`A look only books if you've ticked the order to book between rounds; without it, the dispatcher only bids at the rounds.`),

      h2("At a look", "at-a-look"),
      steps([
        `It takes each truck that is free, and each truck on a job with no next load booked yet, planning from where that job will leave it.`,
        `It reads the loads in the truck's ${term("reach")} that are ready by the round's day${ahead > 0 ? `, and an idle truck's for the next ${ahead === 1 ? "day" : `${num(ahead)} days`} too` : ""}.`,
        `It keeps those that pass your limits and whose Book now pays the floor plus the order's margin.`,
        `It books the best of them for that truck. The best means the most profit, with a little extra weight for a load that ends where reloads are easy.`,
      ]),
      lim.enabled && lim.fairTurn?.enabled
        ? p(`When trucks of several people's companies want the same load, they take turns, longest wait first (${link("the-owners-limits", "the fair turn", "fair-turn")}).`)
        : "",

      h2("At a round", "at-a-round"),
      p(`At each round, for every truck that is free or has no next load booked:`),
      steps([
        `It skips a truck you hold with a bid of your own, a truck whose driver is home on days off, and any truck its team can't cover this round (below).`,
        `It prices every load in reach by your bid rule (to start, <b>Bid at what loads usually clear near, plus …</b>), never under your floor, the card's break-even plus your margin${first ? `, and never under the load's Book now` : ""}.${cashFloor ? ` A truck you drive yourself that has had no load for ${hours(cfg.bookNow.desperation.idleHours)} moves to a floor on the load's cash cost (${link("the-owners-limits", "the cash floor", "cash-floor")}).` : ""}${bhOn ? ` With the ${link("the-owners-limits", "cheap way out", "cheap-way-out")} ticked, a truck with no load in hand and none booked ahead, and nothing in reach that pays its floor, may bid under it on a load toward a market where it waits less.` : ""} It drops a load whose price would be over its ${term("ceiling")}, and any load outside your limits.`,
        `It ranks what's left by profit, plus what the destination's market is worth for the loads after it.`,
        `It bids on the best, up to ${num(cfg.board.maxBidsPerTruckPerRound)} loads a truck.`,
        bestWin ? `The board awards the bids. When a truck would win several, it gets the one its dispatcher ranked first.` : `The board awards the bids.`,
        `Every bid, win and loss goes in the log, and the round line sums it up.`,
      ]),
      h3("A team that can't cover every truck", "coverage"),
      p(`A dispatcher has a ${term("span")}: the trucks it can keep working. You are your own first dispatcher, with a span of ${num(ownerSpan)}. When a company runs more trucks than its whole team's span, the team can't get to all of them: at each round and each look, each truck is passed over by chance in the same share as the trucks left uncovered. A passed-over truck gets nothing that round, and the log says "Your dispatch team didn't get to it".`),
      example({
        title: "One truck too many",
        lines: [
          { say: "Your span, with no dispatcher hired", fig: num(ownerSpan) },
          { say: "Trucks running", fig: num(fleet) },
          { say: "Share of rounds each truck is passed over, on average", fig: pct(passed) },
        ],
        note: `Hire a dispatcher and the team's span grows (${link("dispatchers")}). Or work the extra truck by hand: your own bids and bookings are never skipped.`,
      }),

      h2("A truck's morning", "a-trucks-morning"),
      example({
        title: `Free at ${clock(freeAt)}`,
        lines: [
          { say: "The truck delivers and is free", fig: clock(freeAt) },
          { say: "The dispatcher's next look", fig: clock(nextLook) },
          ...(looksBefore.length > 1 ? [{ say: "Further looks before the round", fig: looksBefore.slice(1).map((h) => clock(h)).join(", ") }] : []),
          { say: first ? "The round: a look first, then the bids" : "The round", fig: clock(nextRound % 24) },
          ...(after ? [{ say: "If it won nothing, one more look once the round's new loads are posted", fig: "just after" }] : []),
        ],
        note: first ? `At any of these looks it may book a load whose Book now pays your floor plus the order's margin, and then the truck is done for now. If nothing pays, the round decides.` : `At the round it bids; the round decides.`,
      }),

      h2("The round line", "the-round-line"),
      p(`Under the dispatcher's name on the Truck tab sits one line. In the window after a round it bid in, that line is the round: the hour and what happened.`),
      list([
        `<b>Won them all</b>: "${clock(rounds[0]!)} round: won 2 of 2."`,
        `<b>Won one</b>: the lane, the rate and the profit.`,
        `<b>Lost one</b>: who took the load that mattered most, at their rate, and what your dispatcher bid.`,
        `<b>Nobody took it</b>: a load no carrier won at that round.`,
      ]),
      p(`Outside that window the line says when the dispatcher next bids, then its newest log entry. A carrier that keeps taking loads you bid on gets a line of its own under the round, and the same note on Ranks.${humansOnly ? ` In a world of people's companies those carriers are other players${cfg.population.humansOnly.standIns > 0 ? `, or in a test world the stand-ins` : ""}.` : ""}`),

      h2("Your call", "your-call"),
      p(`Once in a round window the game may put one decision to you on the Truck tab, the call slip, headed <b>Your call</b>. It shows two roads side by side: <b>Your dispatcher</b>, what it will do, and <b>Or you</b>, one other choice, each with its figure. A call comes only when enough money is at stake.`),
      p(`The dispatcher's road is one of three things: it books a load at a look, it bids on a load at the round, or it books nothing because no load in its limits pays. Your road is the first that fits of these:`),
      list([
        `a Book now load just past one of your limits (the region, the reach or the floor) that pays clearly more;`,
        `a load that ends where trucks find loads more easily, when the dispatcher's ends somewhere quiet;`,
        `the same load as the dispatcher's bid, booked now at Book now, when the bid's odds look thin;`,
        `a bid by hand, when the dispatcher would place nothing.`,
      ]),
      p(`It never offers a road that loses money. The buttons are <b>Book it</b>, <b>Open the bid</b>, or <b>Leave it to the dispatcher</b>. A second kind of call is the run home: a tired driver, or days off you ordered, with <b>Send home</b> as your road (${link("home-time-rules")}).`),
      p(`Answer and the slip folds to one line. Leave it twice in a row and the calls back off to one a game day. They aren't a test; they're a shortcut to the one decision that round most worth your eyes.`),
      julia(`I put the call there because it's the decision I'd want to make myself. If you leave it, I'm not offended. Twice, and I take the hint.`),

      h2("Further orders Julia offers", "further-orders"),
      p(`The dispatcher starts with bidding only. Three more orders are offered once each, by Julia, at the moment they'd have helped:`),
      list([
        `<b>Move idle trucks</b>, after your trucks have twice stood where nothing pays. Each move runs empty, and its costs come out of cash.`,
        `<b>Take contracts</b>, when a shipper first offers you one (${link("contracts-or-spot")}).`,
        `<b>Book between rounds</b>, after a load you bid on went to someone who booked it before the round.`,
      ]),
      p(`<b>Turn it on</b> adds the order; <b>Not now</b> leaves it. Either way, it's on the dispatcher card to change later.`),

      h2("The log", "the-log"),
      p(`<b>What the dispatcher did</b> on the dispatcher card lists its five newest entries; <b>Earlier</b> opens the ten before. Each says what it did for which truck, at what rate, against which floor. The entries that say why nothing happened are the useful ones:`),
      list([
        `<b>Under the floor</b>: loads were in reach, but none paid the floor. The entry names the closest: "Closest to your floor: …".`,
        `<b>Outside the region</b>: "The loads in reach end outside your home region."`,
        `<b>Over the ceiling</b>: your bid orders would ask more than the posters will pay.`,
        `<b>Home</b>: the driver is home on days off, or due home and nothing went that way.`,
        `<b>Not covered</b>: "Your dispatch team didn't get to it." The team couldn't cover this truck this round.`,
        `<b>Nothing in reach</b>: "No load it can haul within … mi empty."`,
      ]),
      flow(
        [
          { label: "Loads in reach?", sub: "else: Nothing in reach" },
          { label: "Inside your limits?", sub: "else: Outside the region, or Home", via: "yes" },
          { label: "Pays the floor?", sub: "else: Under the floor", via: "yes" },
          { label: "Bid or book", tone: "good", via: "yes" },
        ],
        { caption: "Where a load drops out is the reason the log gives." },
      ),

      inLanes({ screen: "Truck tab and the dispatcher card", control: "the line under the dispatcher's name, Your call, Next load, What the dispatcher did" }, [
        p(`The round line sits under the dispatcher's name. The call slip, when there is one, sits on the Truck tab with a dot on the tab. The truck card's <b>Next load</b> shows the load the dispatcher would bid on or book, and why: <b>Most profit a day</b>, <b>Best with the reload</b>, <b>Toward home</b> or <b>Another good day's profit</b>. The log is <b>What the dispatcher did</b>.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Check after a round, not during.</b> The round line tells you in one sentence whether anything needs you.`,
        `<b>Read the "why nothing" entries.</b> They tell you which limit is doing the work, and whether to move it.`,
        `<b>Use the call slip as your to-do list.</b> It is the one choice that round worth your time.`,
        `<b>Mind the span.</b> One truck past your team's span is a truck that misses rounds.`,
      ]),
      h2("Common mistakes"),
      list([
        `Reading a lost bid as a broken dispatcher. It kept to your floor; somebody bid lower, or had a better record or a nearer truck (${link("price-a-bid")}).`,
        `Expecting bookings between rounds without the order ticked.`,
        `Ignoring "Your dispatch team didn't get to it" in the log. It means you need a bigger team or a smaller fleet.`,
      ]),
      h2("Read next"),
      p(`${link("the-owners-limits")} for the rules it keeps; ${link("home-time-rules")} for the way home; ${link("out-dispatch-your-dispatcher")} for when your own hand does better; ${link("dispatchers")} for hiring help.`),
    ],
  });
};
