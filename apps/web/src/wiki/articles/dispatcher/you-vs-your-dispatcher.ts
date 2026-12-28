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
    summary: "What a dispatcher does for your company, what its skill really changes, how many trucks one can handle, and when you'll do better booking by hand.",
    level: "game",
    body: [
      p(`Every carrier in LANES has a ${term("dispatcher")}: the desk that finds loads for your idle trucks, then bids on them and books them by the rules you set. At first, that desk is you. Later you can hire people to sit at it. This article is about what the desk is good at, where you still beat it, and what makes one dispatcher better than another.`),
      fromZero(
        [
          p(`A real dispatcher spends the day on the load boards and the phone, matching trucks to loads. A good one knows which lanes pay, which towns are dead ends, which brokers pay late and which drivers need to get home. Small carriers often dispatch their own trucks; bigger ones hire dispatchers, each handling a set number of trucks.`),
        ],
        "The person on the phone",
      ),

      h2("What the dispatcher does"),
      list([
        `<b>Bids at every round.</b> At ${rounds.map((h) => clock(h)).join(" and ")} the board clears, which means it picks the winning bids. Before each round, the dispatcher bids for every truck that's idle or almost free, on up to ${num(cfg.board.maxBidsPerTruckPerRound)} loads per truck, and keeps the best one it wins.`,
        `<b>Books on the spot.</b> If you've told it to, it also checks every ${num(cfg.bookNow.autoEveryHours)} game hours, and at each round, for a load whose Book now price meets your floor (the least you'll accept). When it finds one, it books it right away.`,
        `<b>Plans ahead.</b> When a truck is on a job, it books that truck's next load once the truck is almost free (${link("delivery-windows", "Delivery windows", "booking-ahead")}).`,
        `<b>Sends drivers home</b> when they've been out too long, and moves idle trucks somewhere busier if you let it.`,
        `<b>Keeps a log</b> of every bid, booking and move, and tells you after each round what it won and what it lost.`,
      ]),
      p(`It does all of this by following your ${term("standing-orders", "standing orders")}, which are the rules on its card. ${link("standing-orders")} goes through every one. If you've already placed a bid for a truck, the dispatcher won't bid for that truck too, and it never touches a load you booked by hand.`),
      p(`It starts out switched off. ${cfg.freeEntry.firstBidByHand ? "If your company has just one truck, the dispatcher won't start until you've placed a bid or booked a load by hand. Your company only has to do that once. After that, you can turn the dispatcher on whenever you like." : "You can turn it on whenever you like."}`),

      h2("What skill changes"),
      p(`Your dispatcher prices every load from your true ${term("break-even")}. That's the same number you see on the load sheet, and there's no guesswork in the costs.${cashFloor ? ` But if a truck you drive yourself has gone ${hours(cfg.bookNow.desperation.idleHours)} without a load, it prices from the load's cash cost instead (${link("the-owners-limits", "the cash floor", "cash-floor")}).` : ""} What skill changes is how well it judges <i>where a load leaves the truck</i>:`),
      table(
        ["", "Starting skill", "Best skill", "What it means"],
        [
          [`<b>Reload weight</b>`, num(start.reload, 2), num(best.reload, 2), `How much of the expected empty miles after delivery it counts against a load. A careless desk shrugs at a dead-end town; a sharp one charges for it.`],
          [`<b>Foresight</b>`, days(start.foresight), days(best.foresight), `How far ahead it looks at the destination's season, to see whether freight there will be picking up or drying up by the time the truck arrives.`],
          [`<b>Loads ahead</b>`, num(start.ahead), num(best.ahead), `How many loads after this one it thinks about when it values a busy destination.`],
        ],
        `Where a new owner starts, and the best an owner can reach alone.`,
      ),
      p(`Every break-even you see in the game is worked out by your desk, so a sharper desk also changes those numbers. A load into a dead-end town looks more expensive to a skilled desk, because it is.`),
      h3("Learning"),
      p(`As an owner, you start at a skill of ${pct(o.humanSkill)} and can reach ${pct(o.potential)}. The desk learns from the loads it books by your rules. The loads you book by hand don't teach it anything. Each load closes a little of the gap, and the steps get smaller as you near the top.`),
      table(
        ["Loads the desk has booked", "Owner's skill"],
        marks.map((n) => [num(n), pct(learnAfter(n, perWeek))]),
        `This assumes ${num(perWeek)} loads a week with you alone at the desk. A busier desk learns just as much from each load. If you've hired dispatchers too, what each load teaches is split between all of you by span, so your share is smaller.`,
      ),
      p(`Hired dispatchers come with their own skill and pay. For as many trucks as they can handle, they ask ${fd(d.payPerWeek[0])} to ${fd(d.payPerWeek[1])} a week, and the better ones ask more (${link("dispatchers")}).`),

      h2("Span: how many trucks a desk can handle"),
      p(`Every dispatcher has a ${term("span")}, which is the number of trucks they can handle. On your own, you can dispatch ${num(o.span)}. A hired dispatcher handles ${num(d.span[0])}. The desk's skill is the average of everyone on it, weighted by how many trucks each of them can handle.`),
      list([
        `<b>Past the span,</b> trucks get passed over. If you have more trucks than the desk can handle, it won't get to some of the idle ones each round. If you're on your own with ${num(o.span + 1)} trucks, each truck gets looked at about ${pct(o.span / (o.span + 1))} of the time.`,
        ...(cfg.labor.ladder.enabled
          ? [`<b>Past half its span,</b> a busy desk works below its skill. At a full span it loses up to ${pct(1 - cfg.labor.ladder.atFull)}, though a skilled desk loses less. If you're on your own with ${num(o.span)} trucks, you're at a full span.`]
          : []),
        `<b>Past ${num(opsAbove)} trucks,</b> a fleet without an operations manager looks one load less far ahead when it values a busy destination (${link("managers")}).`,
      ]),

      h2("When your hand wins"),
      p(`A dispatcher is there to save you time. By design, a careful player who dispatches by hand can out-earn the best dispatcher you can hire.`),
      p(`The dispatcher is tireless and never forgets a round. But you're better at some things:`),
      list([
        `<b>Speed.</b> The board keeps changing between the desk's checks. A load comes back when another carrier releases it, and other people's trucks take what's there. You can book something good the minute you see it, while the desk waits for its next check.`,
        `<b>Context.</b> You know a driver needs to be home Friday, that you're about to buy a second truck, that a lane will be busy next week. The desk only knows its rules.`,
        `<b>Judgment on the bid.</b> The desk bids close to what loads usually go for. You can read a quiet board and ask more, or bid low on a load into a hot market.`,
        `<b>Odd loads.</b> A load with an awkward ready time or a tight window can be a great fit for your plan and still look bad by the rules.`,
      ]),
      p(`The desk is better at other things. It never sleeps, it never misses a round, and it never books a load below your floor just because it's feeling hopeful${cfg.dispatcher.backhaul?.enabled === true ? `. The one exception is the cheap way out, and only if you check its box` : ""}. The floor itself comes down while a truck sits without a load, though (${link("standing-orders", "Standing orders", "how-the-floor-eases")}).`),
      julia(`Here's the best setup I've seen: the dispatcher does the steady work, and you step in for the loads that deserve your attention. You don't have to pick one or the other.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "Your dispatcher" }, [
        list([
          `The top line of the card shows who's at the desk, whether it's on or off, and what it did last.`,
          `Open the card to find the switch, <b>Bid for me while I'm away</b>, along with the next move for each truck and the rules.`,
          `<b>What it did</b> is the log, with the newest entries first.`,
        ]),
      ]),
      inLanes({ screen: "More", control: "Staff" }, [
        p(`This is where you hire dispatchers and an operations manager, and see each one's skill, span and pay (${link("hiring-and-keeping")}).`),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>Turn it on early.</b> It covers the rounds you miss, and it only learns by booking.`,
        `<b>Hire before you run out of span.</b> A truck the desk passes over just sits, like any other idle truck.`,
        `<b>Keep your hand in.</b> Watch the board for good loads that only you would spot.`,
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
