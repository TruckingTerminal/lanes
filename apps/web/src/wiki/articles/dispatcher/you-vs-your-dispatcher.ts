import type { EconomyConfig } from "@lanes/config";
import { article, clock, days, fd, fromZero, h2, h3, hours, inLanes, julia, link, list, num, p, pct, table, term } from "../../kit.js";

/**
 * D1, you and your dispatcher (outline: E labor, standingOrders; C labor.dispatcher). Written to the engine as it runs for
 * a person's company (dispatcher.limits on): the dispatcher prices on the card's break-even with no error (standingOrders.ts
 * bid read, rule 1; estimateBreakEven's noise is for AI companies only), so what skill changes is the reload weight, the
 * foresight and the loads looked ahead (labor.ts dispatchProfile), and the span sets the coverage.
 */
const lerp = (r: readonly [number, number], s: number): number => r[0] + (r[1] - r[0]) * s;

export default (cfg: EconomyConfig) => {
  const d = cfg.labor.dispatcher;
  const o = cfg.labor.owner;
  // dispatcher.limits.cashFloor: a truck its owner drives, its pay kept by the company, is priced on the load's cash cost
  // once it has had no load for bookNow.desperation.idleHours (standingOrders.ts dispatcherFloorBasis).
  const cashFloor = cfg.dispatcher.limits.enabled && cfg.dispatcher.limits.cashFloor?.enabled === true && o.drawStays;
  const at = (s: number) => ({
    reload: cfg.board.reloadWeight * lerp(d.reloadAware, s),
    foresight: Math.round(lerp(d.foresightDays, s)),
    ahead: Math.max(1, Math.round(lerp(d.lookaheadLoads, s))),
  });
  const start = at(o.humanSkill);
  const best = at(o.potential);
  // The owner's learning (labor.ts weeklyLabor): each week skill closes (potential − skill) × that week's loads / learnLoads.
  const learnAfter = (loads: number, perWeek: number): number => {
    let s = o.humanSkill;
    for (let done = 0; done < loads; done += perWeek) s += (o.potential - s) * (Math.min(perWeek, loads - done) / d.learnLoads);
    return s;
  };
  const perWeek = 4;
  const marks = [100, 500, d.learnLoads];
  const rounds = cfg.time.boardRoundHours;
  const opsAbove = cfg.labor.managers.ops.requiredAbove;
  return article({
    id: "you-vs-your-dispatcher",
    section: "dispatcher",
    title: "You and your dispatcher",
    summary: "What a dispatcher does for your company, what its skill really changes, how many trucks one can handle, and when your own hand does better.",
    level: "game",
    body: [
      p(`Every carrier in LANES has a ${term("dispatcher")}: a desk that finds loads for idle trucks, bids for them and books them by the rules you give it. At first the desk is you. Later you can hire people to sit at it. This article is about what the desk is good at, where you still beat it, and what makes one dispatcher better than another.`),
      fromZero(
        [
          p(`A real dispatcher spends the day on the load boards and the phone, matching trucks to loads. A good one knows which lanes pay, which towns are dead ends, which brokers pay late and which drivers need to get home. Small carriers often dispatch their own trucks; bigger ones hire dispatchers, each handling a set number of trucks.`),
        ],
        "The person on the phone",
      ),

      h2("What the dispatcher does"),
      list([
        `<b>Bids at every round.</b> At ${rounds.map((h) => clock(h)).join(" and ")} the board clears. Before each, the dispatcher bids for every truck that is idle or nearly free, up to ${num(cfg.board.maxBidsPerTruckPerRound)} loads a truck, and keeps the best one it wins.`,
        `<b>Books on the spot.</b> Every ${num(cfg.bookNow.autoEveryHours)} game hours, and at each round, it looks for a load whose Book now price pays your floor and books it outright, if you've told it to.`,
        `<b>Plans ahead.</b> For a truck on a job it books the next load once the truck is nearly free (${link("delivery-windows", "Delivery windows", "booking-ahead")}).`,
        `<b>Sends drivers home</b> when they've been out too long, and runs idle trucks somewhere busier if you allow it.`,
        `<b>Keeps a log</b> of every bid, booking and move, and tells you after each round what it won and what it lost.`,
      ]),
      p(`It does all of this by your ${term("standing-orders", "standing orders")}: the rules on its card. ${link("standing-orders")} goes through every one. It never bids for a truck that has your own bid waiting, and it never touches a load you booked by hand.`),
      p(`It starts switched off. ${cfg.freeEntry.firstBidByHand ? "A one-truck company's first load is always yours to choose; after that the switch is yours to flip." : "The switch is yours to flip."}`),

      h2("What skill changes"),
      p(`Your dispatcher prices every load from your true ${term("break-even")}, the same figure your load sheet shows, with no guesswork in the costs${cashFloor ? `; a truck you drive yourself that has had no load for ${hours(cfg.bookNow.desperation.idleHours)} it prices from the load's cash cost instead (${link("the-owners-limits", "the cash floor", "cash-floor")})` : ""}. What skill changes is how it sees <i>where a load leaves the truck</i>:`),
      table(
        ["", "Starting skill", "Best skill", "What it means"],
        [
          [`<b>Reload weight</b>`, num(start.reload, 2), num(best.reload, 2), `How much of the expected empty miles after delivery it counts against a load. A careless desk shrugs at a dead-end town; a sharp one charges for it.`],
          [`<b>Foresight</b>`, days(start.foresight), days(best.foresight), `How far ahead it reads the destination's season: whether freight there will be rising or drying up by the time the truck arrives.`],
          [`<b>Loads ahead</b>`, num(start.ahead), num(best.ahead), `How many loads past this one it values a busy destination for.`],
        ],
        `A new owner's desk, and an owner's best, from the config.`,
      ),
      p(`Because every screen's break-even is the desk's arithmetic, a sharper desk also changes the break-even you see. A load into a dead-end town looks more expensive to a skilled desk, because it is.`),
      h3("Learning"),
      p(`An owner starts at a skill of ${pct(o.humanSkill)} and can reach ${pct(o.potential)}. The desk learns from the loads it books by your rules; your own hand bookings don't teach it. Each load closes a little of the gap, less as it nears the top.`),
      table(
        ["Loads the desk has booked", "Owner's skill"],
        marks.map((n) => [num(n), pct(learnAfter(n, perWeek))]),
        `Worked at ${num(perWeek)} loads a week with you alone at the desk; a busier desk learns as fast per load. With hired dispatchers beside you, each load's lesson is shared by span, so your own share is smaller.`,
      ),
      p(`Hired dispatchers come with their own skill and pay, from ${fd(d.payPerWeek[0])} to ${fd(d.payPerWeek[1])} a week, more for the better ones (${link("dispatchers")}).`),

      h2("Span: how many trucks a desk can handle"),
      p(`Every dispatcher has a ${term("span")}: the trucks they can handle. You alone can dispatch ${num(o.span)}; a hired dispatcher handles ${num(d.span[0])}. The desk's skill is the span-weighted mix of everyone on it.`),
      list([
        `<b>Past the span,</b> trucks get passed over: with more trucks than the desk can handle, each round some idle trucks aren't looked at. With you alone and ${num(o.span + 1)} trucks, a truck is looked at about ${pct(o.span / (o.span + 1))} of the time.`,
        ...(cfg.labor.ladder.enabled
          ? [`<b>Past half its span,</b> a busy desk works below its skill: by up to ${pct(1 - cfg.labor.ladder.atFull)} at a full span, less for a skilled desk. You alone with ${num(o.span)} trucks are at a full span.`]
          : []),
        `<b>Past ${num(opsAbove)} trucks,</b> a fleet with no operations manager values a busy destination one load less far ahead (${link("managers")}).`,
      ]),

      h2("When your hand wins"),
      p(`A dispatcher is there to save your time. By design, a careful player who dispatches by hand can out-earn the best dispatcher you can hire.`),
      p(`The dispatcher is tireless and never forgets a round. You are better at some things:`),
      list([
        `<b>Speed.</b> The board changes between the desk's looks: a load another carrier releases comes back, and others' trucks take what's there. You can book the minute you see something good; the desk waits for its next look.`,
        `<b>Context.</b> You know a driver needs to be home Friday, that you're about to buy a second truck, that a lane will be busy next week. The desk knows only its rules.`,
        `<b>Judgement on the bid.</b> The desk bids near what loads usually clear at. You can read a quiet board and ask more, or bid low on a load into a hot market.`,
        `<b>Odd loads.</b> A load with an awkward ready time or a tight window may be a fine fit for your plan and a poor one by the rules.`,
      ]),
      p(`And the desk is better at others: it never sleeps, never misses a round, and never books a load under your floor in a moment of hope${cfg.dispatcher.backhaul?.enabled === true ? `; the one way under it is the cheap way out, and only if you tick it` : ""}.`),
      julia(`The best arrangement I've seen: the dispatcher does the steady work, and you step in for the loads worth your attention. You don't have to choose.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "Your dispatcher" }, [
        list([
          `The card's top line: who sits at the desk, on or off, and what it did last.`,
          `Open it for the switch, <b>Bid for me while I'm away</b>, the next move for each truck, and the rules.`,
          `<b>What it did</b>: the log, newest first.`,
        ]),
      ]),
      inLanes({ screen: "More", control: "Staff" }, [
        p(`Hire dispatchers and an operations manager; see each one's skill, span and pay (${link("hiring-and-keeping")}).`),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>Turn it on early.</b> It covers the rounds you miss, and it only learns by booking.`,
        `<b>Hire before the span bites.</b> A truck the desk passes over sits like any other idle truck.`,
        `<b>Keep your hand in.</b> Watch the board for the loads only you can see the point of.`,
      ]),
      h2("Common mistakes"),
      list([
        `Leaving the dispatcher off and the game closed: no one bids while you're away.`,
        `Adding trucks past the desk's span and wondering why some sit.`,
        `Blaming the desk for a dead-end load you booked by hand.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("bidding")}, ${link("break-even")}.`,
        `After this: ${link("standing-orders")}, then ${link("the-owners-limits")} and ${link("the-dispatcher-at-work")}.`,
        `In the real world: ${link("drivers-and-dispatchers")}.`,
      ]),
    ],
  });
};
