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
  for (let h = 0; h < 24; h += step) if (!rounds.includes(h)) marks.push({ at: h, label: "Check", tone: "plain" });
  for (const h of rounds) marks.push({ at: h, label: first ? "Check, then the round" : "Round", tone: "accent" });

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
    summary: "What your dispatcher does hour by hour: when it checks for Book now loads, how it bids at each round, the round line under its name, the call slip that asks you to decide, the extra orders Julia offers, and the log.",
    level: "game",
    body: [
      p(`You've set the limits (${link("the-owners-limits")}). Now the dispatcher goes to work. This page follows it through a day: when it checks the board, what it does at a round, and the three places where the game shows you what it did. Those are the ${term("round-line", "round line")}, the ${term("call-slip", "call slip")} and the log.`),
      fromZero(
        [
          p(`A real dispatcher's day is a loop. Check where each truck will be free. Scan the boards for loads near there. Work out what each one pays and what it costs. Book the good ones, bid on the rest, and line up the next load before the current one delivers. Then do it all again.`),
          p(`The game's dispatcher runs the same loop on a fixed clock. It never gets tired and never skips a check, and that's the whole point of having one. It also never knows anything you didn't tell it.`),
        ],
        "What dispatching is",
      ),

      h2("A day on the clock", "a-day-on-the-clock"),
      p(`Two things happen on the board each day: the ${term("dispatcher", "dispatcher")} does its checks, and the board runs its rounds. A round is when the sealed bids are opened and the loads are awarded, at ${rounds.map((h) => clock(h)).join(" and ")}. A check is a quick search for loads the dispatcher can book on the spot at their Book now price.`),
      timeline(marks, { from: 0, to: 24, unit: (h) => clock(h), caption: first ? `The dispatcher checks every ${hours(step)}. At each round, the check comes first and then the bids.` : `The day's rounds, and the dispatcher's checks every ${hours(step)}.` }),
      first
        ? p(`The dispatcher only books at one of these checks if you've turned on <b>Book at Book now when it pays your floor plus …</b>. If you haven't, it only bids, and only at the rounds.${after ? ` If you have, it also checks right after each round, once the new loads are posted, for the trucks that didn't win anything.` : ""}`)
        : p(`The dispatcher only books at one of these checks if you've turned on the order to book between rounds. If you haven't, it only bids at the rounds.`),

      h2("At a check", "at-a-look"),
      steps([
        `It takes each truck that's free. It also takes each truck that's on a job with no next load booked yet, and plans from where that job will leave it.`,
        `It reads the loads within the truck's ${term("reach")} that will be ready by the day of the round${ahead > 0 ? `. For an idle truck, it also reads the loads that will be ready in the next ${ahead === 1 ? "day" : `${num(ahead)} days`}` : ""}.`,
        `It keeps the loads that pass your limits and whose Book now pays the floor plus the extra margin you set for booking.`,
        `It books the best of those loads for the truck. The best one makes the most profit, with a little extra weight for a load that ends where the next load is easy to find.`,
      ]),
      lim.enabled && lim.fairTurn?.enabled
        ? p(`When trucks from several players' companies want the same load, they take turns, and the one that's waited longest goes first (${link("the-owners-limits", "the fair turn", "fair-turn")}).`)
        : "",

      h2("At a round", "at-a-round"),
      p(`At each round, this is what it does for every truck that's free or has no next load booked:`),
      steps([
        `It skips a truck if you have your own bid on it, if its driver is home on days off, or if your team can't get to it this round (see below).`,
        `It prices every load within reach by your bid rule (to start, that's <b>Bid at what loads usually clear near, plus …</b>). It never goes under your floor, which is the card's break-even plus your margin${first ? `, and it never goes under the load's Book now` : ""}.${cashFloor ? ` If you drive the truck yourself and it's gone ${hours(cfg.bookNow.desperation.idleHours)} without a load, it moves to a floor on the load's cash cost (${link("the-owners-limits", "the cash floor", "cash-floor")}).` : ""}${bhOn ? ` If you've checked the ${link("the-owners-limits", "cheap way out", "cheap-way-out")}, a truck with no load, nothing booked ahead and nothing within reach that pays its floor can bid under that floor on a load to a market where it won't wait as long.` : ""} It drops any load whose price would come out over the load's ${term("ceiling")}, and any load outside your limits.`,
        `It ranks what's left by profit, plus what the market at the other end is worth for the loads that come after.`,
        `It bids on the best ones, up to ${num(cfg.board.maxBidsPerTruckPerRound)} loads per truck.`,
        bestWin ? `The board awards the bids. If a truck would win several, it gets the one its dispatcher ranked first.` : `The board awards the bids.`,
        `Every bid, win and loss goes in the log, and the round line sums it up.`,
      ]),
      h3("A team that can't cover every truck", "coverage"),
      p(`A dispatcher has a ${term("span")}, which is how many trucks it can keep working. You're your own first dispatcher, with a span of ${num(ownerSpan)}. If your company runs more trucks than your whole team's span, the team can't get to all of them. At each round and each check, some trucks get passed over by chance, and the odds match the share of your fleet the team can't cover. A truck that's passed over doesn't get anything that round, and the log says "Your dispatch team didn't get to it".`),
      example({
        title: "One truck too many",
        lines: [
          { say: "Your span, if you haven't hired a dispatcher", fig: num(ownerSpan) },
          { say: "Trucks running", fig: num(fleet) },
          { say: "Share of rounds when each truck gets passed over, on average", fig: pct(passed) },
        ],
        note: `If you hire a dispatcher, your team's span grows (${link("dispatchers")}). Or you can work the extra truck by hand, because your own bids and bookings never get skipped.`,
      }),

      h2("A truck's morning", "a-trucks-morning"),
      example({
        title: `Free at ${clock(freeAt)}`,
        lines: [
          { say: "The truck delivers and is free", fig: clock(freeAt) },
          { say: "The dispatcher's next check", fig: clock(nextLook) },
          ...(looksBefore.length > 1 ? [{ say: "More checks before the round", fig: looksBefore.slice(1).map((h) => clock(h)).join(", ") }] : []),
          { say: first ? "The round, with a check first and then the bids" : "The round", fig: clock(nextRound % 24) },
          ...(after ? [{ say: "If the truck didn't win anything, one more check once the new loads are posted", fig: "just after" }] : []),
        ],
        note: first ? `At any of these checks, the dispatcher can book a load whose Book now pays your floor plus your extra margin, and then the truck is set for now. If nothing pays enough, it comes down to the round.` : `The dispatcher bids at the round, and it all comes down to that.`,
      }),

      h2("The round line", "the-round-line"),
      p(`On the Truck tab, there's one line under the dispatcher's name. For a while after a round the dispatcher bid in, that line tells you about the round: what time it was and what happened.`),
      list([
        `<b>Won them all</b>: "${clock(rounds[0]!)} round: won 2 of 2."`,
        `<b>Won one</b>: the lane, the rate and the profit.`,
        `<b>Lost one</b>: who took the load that mattered most, the rate they took it at, and what your dispatcher bid.`,
        `<b>Nobody took it</b>: a load that no carrier won at that round.`,
      ]),
      p(`The rest of the time, the line says when the dispatcher will bid next, followed by its newest log entry. If one carrier keeps taking loads you bid on, you'll see a line about it under the round, and the same note on Ranks.${humansOnly ? ` In a world of players' companies, those carriers are other players${cfg.population.humansOnly.standIns > 0 ? ` (or the stand-ins, in a test world)` : ""}.` : ""}`),

      h2("Your call", "your-call"),
      p(`Once per round, the game may put one decision in front of you on the Truck tab. It's called the call slip, and it's headed <b>Your call</b>. It shows two choices side by side. <b>Your dispatcher</b> is what the dispatcher will do, and <b>Or you</b> is one other thing you could do. Each one shows a figure. You only get a call when there's enough money at stake.`),
      p(`The dispatcher's side is one of three things. It books a load at a check, it bids on a load at the round, or it doesn't book anything because no load inside its limits pays enough. Your side is the first one of these that fits:`),
      list([
        `a Book now load that's just past one of your limits (the region, the reach or the floor) and clearly pays more;`,
        `a load that ends where it's easier to find the next one, when the dispatcher's load ends somewhere quiet;`,
        `the same load the dispatcher is going to bid on, booked now at Book now, when the bid doesn't have great odds;`,
        `a bid you place by hand, when the dispatcher wouldn't place any.`,
      ]),
      p(`It never offers you a choice that loses money. The buttons are <b>Book it</b>, <b>Open the bid</b> and <b>Leave it to the dispatcher</b>. There's also a second kind of call, about the run home. You get it when a driver is tired or you've ordered days off, and your side is <b>Send home</b> (${link("home-time-rules")}).`),
      p(`Once you answer, the slip shrinks to one line. If you leave it to the dispatcher twice in a row, the calls drop to one per game day. They aren't a test. They're a shortcut to the one decision that's most worth looking at that round.`),
      julia(`I put the call there because it's the decision I'd want to make myself. If you leave it, I'm not offended. If you leave it twice, I can take a hint.`),

      h2("Further orders Julia offers", "further-orders"),
      p(`When you start, the dispatcher only bids. Julia offers you three more orders, once each, at a moment when that order would have helped:`),
      list([
        `<b>Move idle trucks</b> comes up after your trucks have been stuck twice where nothing pays. Each move runs empty, and what it costs comes out of your cash.`,
        `<b>Contracts</b> comes up when a shipper offers you one for the first time (${link("contracts-or-spot")}).`,
        `<b>Book between rounds</b> comes up after you bid on a load and somebody else books it before the round.`,
      ]),
      p(`<b>Turn it on</b> adds the order, and <b>Not now</b> leaves it off. Either way, you can change it later on the dispatcher card.`),

      h2("The log", "the-log"),
      p(`<b>What the dispatcher did</b> on the dispatcher card lists its five newest entries, and <b>Earlier</b> opens the ten before that. Each entry tells you what the dispatcher did for which truck, at what rate, and what the floor was. The entries that tell you why nothing happened are the useful ones:`),
      list([
        `<b>Under the floor</b>: there were loads within reach, but none of them paid the floor. The entry names the closest one: "Closest to your floor: …".`,
        `<b>Outside the region</b>: "The loads in reach end outside your home region."`,
        `<b>Over the ceiling</b>: by your bid rule, the dispatcher would have asked for more than the shippers and brokers will pay.`,
        `<b>Home</b>: the driver is home on days off, or is due home and nothing was going that way.`,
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
        { caption: "The log gives you the reason where the load dropped out." },
      ),

      inLanes({ screen: "Truck tab and the dispatcher card", control: "the line under the dispatcher's name, Your call, Next load, What the dispatcher did" }, [
        p(`The round line is under the dispatcher's name. When there's a call slip, it's on the Truck tab, and the tab shows a dot. On the truck card, <b>Next load</b> shows the load the dispatcher would bid on or book, and why: <b>Most profit per day</b>, <b>Best with the reload</b>, <b>Toward home</b> or <b>Another good day's profit</b>. The log is <b>What the dispatcher did</b>.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Check in after a round, not during it.</b> The round line tells you in one sentence whether anything needs you.`,
        `<b>Read the entries that say why nothing happened.</b> They tell you which limit is holding the truck back and whether you should change it.`,
        `<b>Use the call slip as your to-do list.</b> It's the one choice that's worth your time that round.`,
        `<b>Watch your span.</b> If you run even one truck more than your team can cover, trucks start missing rounds.`,
      ]),
      h2("Common mistakes"),
      list([
        `Thinking the dispatcher is broken because it lost a bid. It stuck to your floor. Somebody else bid lower, had a better record or had a truck closer by (${link("price-a-bid")}).`,
        `Expecting it to book loads between rounds when you haven't checked that box.`,
        `Ignoring "Your dispatch team didn't get to it" in the log. It means you need a bigger team or a smaller fleet.`,
      ]),
      h2("Read next"),
      p(`${link("the-owners-limits")} covers the rules the dispatcher follows. ${link("home-time-rules")} covers the way home. ${link("out-dispatch-your-dispatcher")} covers when you'll do better by hand. ${link("dispatchers")} covers hiring help.`),
    ],
  });
};
