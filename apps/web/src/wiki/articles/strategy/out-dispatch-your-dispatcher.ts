import type { EconomyConfig } from "@lanes/config";
import { DISPATCH_RETAINER } from "@lanes/engine";
import { article, days, fd, fromZero, h2, h3, hours, inLanes, julia, link, list, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * S1: where a careful owner does better than the dispatcher, inside the rules. The dispatcher's sight is its team's
 * profile (labor.ts dispatchProfile: foresightDays, lookaheadLoads, reloadAware at the team's skill; managers.ops
 * requiredAbove takes a load of lookahead off), its ranking is one truck at a time (standingOrders.ts readTruck,
 * lookaheadValue; board.ts lookPick), its limits are walls (dispatcherLimits.ts), and its coverage is its span. With
 * dispatcher.limits on, a person's dispatcher prices on the card's break-even with no noise. The owner's standing rule
 * (2026-12-22): a careful hand always beats the best hired dispatcher; the dispatcher buys time.
 */
export default (cfg: EconomyConfig) => {
  const D = cfg.labor.dispatcher;
  const lerp = (r: readonly [number, number], s: number) => r[0] + (r[1] - r[0]) * s;
  const owner = cfg.labor.owner.humanSkill;
  const strong = cfg.labor.owner.potential; // a strong hand: the most an owner's own eye grows to
  const sight = (s: number) => ({
    days: Math.round(lerp(D.foresightDays, s)),
    loads: Math.max(1, Math.round(lerp(D.lookaheadLoads, s))),
    reload: cfg.board.reloadWeight * lerp(D.reloadAware, s),
  });
  const o = sight(owner);
  const st = sight(strong);
  // The example's market: its reload index half again over the average for the trailer.
  const edge = 0.5;
  const value = (loads: number) => {
    let v = 0;
    let wgt = 1;
    for (let i = 0; i < loads; i++) {
      wgt *= cfg.board.lookaheadDiscount;
      v += wgt * edge * cfg.board.lookaheadFdPerRatio;
    }
    return v;
  };
  const lim = cfg.dispatcher.limits.enabled;
  // dispatcher.limits.cashFloor: a truck its owner drives, its pay kept by the company, is priced on the load's cash cost
  // once it has had no load for bookNow.desperation.idleHours (standingOrders.ts dispatcherFloorBasis). dispatcher.backhaul:
  // with the cheap way out ticked, a truck with no load in hand or booked, when no load in reach clears its floor, may take
  // one under it toward a market where it should wait less (standingOrders.ts backhaulOn, backhaulFloorOf).
  const cashFloor = lim && cfg.dispatcher.limits.cashFloor?.enabled === true && cfg.labor.owner.drawStays;
  const bhOn = cfg.dispatcher.backhaul?.enabled === true;
  const humansOnly = cfg.population.humansOnly.enabled;
  const m = cfg.labor.managers;
  const [pay0, pay1] = D.payPerWeek;
  const span = cfg.labor.owner.span;

  return article({
    id: "out-dispatch-your-dispatcher",
    section: "strategy",
    title: "Out-dispatch your dispatcher",
    summary: "What the dispatcher does well, where it can't see far enough and its fixed rules leave money for a careful owner to earn, and how to let it save you time while you make the big calls.",
    level: "strategy",
    body: [
      p(`Here's the plain truth, and the game is built on it. A careful player who dispatches by hand beats the best dispatcher money can hire. The dispatcher is there to save you time, not to outthink you. It works the rounds you sleep through, and it never forgets your floor (the lowest rate you'll let it take). It falls short wherever judgment matters. This page shows you where that is, so you know which decisions to keep for yourself.`),
      fromZero(
        [
          p(`Real owner-operators who use a dispatch service are paying for hours, not genius. The service works a lot of trucks for a lot of owners and is usually paid a share of each load, so it wants to get loads booked. It can't know that you'd rather be in Atlanta next week, or that a lane you know gets busy on Fridays.`),
          p(`The best owner-operators let the service handle the routine. They keep the decisions that shape the month, like where to be, when to come home and which customers to hold on to.`),
        ],
        "Hiring hours, not judgment",
      ),

      h2("What it does well", "what-it-does-well"),
      list([
        `<b>It never misses a round.</b> It works every round, every day, and it checks the board between rounds too. You can't stay awake long enough to match that.`,
        lim
          ? `<b>Its arithmetic is exact.</b> It prices on the same ${term("break-even")} the load card shows${cashFloor ? `. The one exception is a truck you drive yourself that's had no load for ${hours(cfg.bookNow.desperation.idleHours)}. For that one, it prices on the load's cash cost (${link("the-owners-limits", "the cash floor", "cash-floor")})` : ""}. It doesn't make mistakes, and it doesn't round in its favor or yours.`
          : `<b>Its arithmetic is close.</b> It prices on its own estimate of each load's costs, and it makes small mistakes like any dispatcher.`,
        `<b>It sticks to your limits.</b> It follows every one of them, every time (${link("the-owners-limits")}).`,
        `<b>It writes everything down.</b> The log tells you what happened while you were away.`,
      ]),
      p(`That's worth a lot. If a truck sits through a night round because you were asleep, it doesn't earn a dime.`),

      h2("Where its sight ends", "its-sight"),
      p(`Any dispatcher looks ahead in two ways, and that includes the one you start with. First, it looks at the market where a load ends and what that means for the next few loads, so it ranks a load into a busy city above an equal one into a slow town. Second, when it figures the empty miles after a load, it checks what the season will be like a number of days ahead. How far it can see depends on your dispatch team's skill.`),
      table(
        ["", `Your skill at the start (${pct(owner)})`, `A highly skilled dispatcher (${pct(strong)})`],
        [
          ["Days ahead on the season", days(o.days), days(st.days)],
          ["How many loads ahead it looks", num(o.loads), num(st.loads)],
          ["Weight it gives the empty run after a load", pct(o.reload), pct(st.reload)],
          [`Extra rank for a load into a market half again busier than average`, fd(value(o.loads)), fd(value(st.loads))],
        ],
        `These figures come straight from the game's settings. The extra rank only helps the dispatcher choose between loads. Nobody pays it to you.`,
      ),
      p(`You can see further than either one. The year picture on a city's card shows you every month for that market (${link("play-the-seasons")}), and you can plan three or four loads as a route instead of one at a time. ${m.enabled ? `If your fleet is past ${num(m.ops.requiredAbove)} trucks and you don't have an operations manager, your team looks one fewer load ahead.` : ""}`),

      h2("Where its rules end", "its-rules"),
      p(`The dispatcher never goes past your limits. That's why it's safe to leave alone, but it's also why it misses some money now and then. Here's what it passes over:`),
      list([
        `A load that ends just outside your home region, in a market that's about to get busy.`,
        `A load that pays a little under your floor but leaves the truck exactly where you want it tomorrow.${bhOn ? ` There's one exception. If you've checked the cheap way out box, the dispatcher can take a load like that when the truck is free (no load in hand and none booked ahead), nothing in reach pays the floor, and the load ends where the truck shouldn't have to wait as long for the next one.` : ""}`,
        `A pickup a few miles past its reach. It doesn't even see that one.`,
      ]),
      p(`You can take any of those by hand, because your limits don't apply to loads you book yourself. That's what the call slip is for. It shows you a load that's past one of your limits but clearly pays more than what the dispatcher is going to do (${link("the-dispatcher-at-work", "Your call", "your-call")}).`),

      h2("One truck, one round at a time", "one-at-a-time"),
      p(`The dispatcher picks the best load it can see for one truck, then moves on to the next truck. It doesn't plan the fleet as a group. Three trucks can each get a load into the same city and find each other there when they arrive. It doesn't plan a week ahead either. It books the best load it can see now, and it never sends a truck ahead of a season it can't see.`),
      p(`You can do all of that. A careful owner spreads trucks across markets, plans a string of loads that ends at home when the driver is due there, and moves a truck toward a city before its season picks up.`),

      h2("Book or bid", "book-or-bid"),
      p(`At each round, the dispatcher bids on the loads it ranks best, using your bid rule. It never bids under your floor${bhOn ? ` (except on the cheap way out, if you check that box)` : ""}${cfg.dispatcher.limits.bookNowFirst?.enabled ? ` or under Book now` : ""}. Should you book a load now to be sure of it, or wait for the round and maybe earn more? That's a judgment call about that load and that truck, and all the dispatcher can do is follow the order you gave it. You can look at who else is near the pickup, how many loads are posted, and how badly this truck needs this load (${link("price-a-bid")}).`),

      h2("The span", "the-span"),
      p(`You're your own first dispatcher, and your ${term("span")} is ${num(span)} trucks, which is how many you can cover. If you go past that without hiring, some trucks get skipped at random each round. A hired dispatcher costs ${fd(pay0)} to ${fd(pay1)} a week for a full span. Your bill depends on how many trucks they actually run, but it's never less than ${pct(DISPATCH_RETAINER)} of their pay (${link("dispatchers")}). You can also work those trucks by hand. A bid you place yourself never gets skipped.`),

      h2("Four moments the hand wins", "four-moments"),
      p(`None of these breaks a rule. They're all decisions the dispatcher can't make, either because it can't see far enough or because your limits stop it.`),
      h3("The route into a season", "route-into-a-season"),
      p(`Say a city's strong month is three weeks away. A new dispatch team looks ${days(o.days)} ahead, so today it doesn't see anything special about the city, and it keeps your truck on ordinary loads somewhere else. You can see that month coming on the city's card. Over the next week or two, pick loads that each end a little closer to the city, so the truck gets there with freight on it as the month starts. You don't waste empty miles, and you get there as the board gets busy instead of after.`),
      h3("Two trucks, one city", "two-trucks-one-city"),
      p(`Say two of your trucks are free on the same afternoon, a hundred miles apart, and the best load for each one ends in the same busy city. The dispatcher books both. Tomorrow both trucks are sitting in that city, and each one makes its loads-per-truck ratio worse for the other. You'd send one there and give the other its second-best load to somewhere else. Then you're working two markets instead of crowding one.`),
      h3("The driver due home", "the-driver-due-home"),
      p(`The home rule starts steering the truck toward home ${cfg.labor.dueHomePlan.enabled ? `${days(cfg.labor.dueHomePlan.leadDays)} before` : "when"} the driver is due there. Say the driver is due in ten days and a good load home shows up today. Book it, and let the next stretch away from home run a little longer. A run home that you planned, with freight on the truck, is worth more than one where the rule grabs the best load it can find in the last few days.`),
      h3("The load past the fence", "past-the-fence"),
      p(`Say a load ends just outside your home region, in a market that the year picture says is about to get busy. The dispatcher passes it over and logs it as outside your home region. You take it by hand. Your limit was right for a hundred ordinary days, but this is day one hundred and one.`),
      table(
        ["Decision", "Leave to the dispatcher", "Keep for yourself"],
        [
          ["Rounds while you're away", "Yes", ""],
          ["A load inside your limits that pays the floor", "Yes", ""],
          ["Where the fleet should be next week", "", "Yes"],
          ["A load just past a limit", "", "Yes, if the call slip or the log shows one"],
          ["When a driver goes home", "The rule", "The plan"],
          ["Which contracts to hold", "Accepting tenders", "Signing them"],
        ],
        "A rough split of the work.",
      ),

      h3("What a hire changes", "what-a-hire-changes"),
      p(`A hired dispatcher changes your team's skill, and that changes how far the team can see in the table above. A skilled hire raises it, and an inexperienced one lowers it. Hires also bring a span of their own, so fewer trucks get skipped. ${cfg.labor.ladder.enabled ? `They get less effective as that span fills up, though. They work at full strength up to ${pct(cfg.labor.ladder.fullUpTo)} of it, then slide down to ${pct(cfg.labor.ladder.atFull)} of their skill when it's full. A skilled hire slides less.` : ""} What they don't bring is your plan. Hire them for their hours, and keep the planning for yourself.`),

      h2("A way of working", "a-way-of-working"),
      steps([
        `<b>Set limits that match your plan</b>, not the loosest ones you can live with. The dispatcher is only as good as the limits you give it.`,
        `<b>Let it run the routine.</b> That means nights, weekends and the trucks doing ordinary work.`,
        `<b>Read the round line after each round</b> and the log once a day. The "why nothing" entries tell you which limit is holding a truck back.`,
        `<b>Answer the call slip</b> when there is one. It's the one decision that round that most needs you.`,
        `<b>Take a truck by hand for the big moves:</b> a route into a season, a run home with freight, or a load past a limit. As long as you have a bid in for a truck, the dispatcher leaves that truck alone.`,
        `<b>Change a limit when the market changes</b>, not every round.`,
      ]),
      julia(`I'd rather see you spend ten minutes a day on the three decisions that matter than an hour on all of them. Let the dispatcher have the rest.`),

      h3("Who you're up against", "who-youre-up-against"),
      humansOnly
        ? p(`In a world of players' companies, every other bid on the board comes from another player or their dispatcher, and they follow the same rules you do${cfg.population.humansOnly.standIns > 0 ? ` (in a test world, some come from the ${num(cfg.population.humansOnly.standIns)} stand-ins too)` : ""}. You win with judgment, not tricks. Know the markets and the calendar better than the next owner.`)
        : p(`The other bids on the board come from players' companies and from carriers the game runs. The game's carriers use their dispatchers' estimates, small mistakes and all. Other players' dispatchers follow the same rules as yours. You win with judgment. Know the markets and the calendar better than the next owner.`),

      inLanes({ screen: "Truck tab and the dispatcher card", control: "Your call, the round line, What the dispatcher did, the switch Bid for me while I'm away" }, [
        p(`The switch on the dispatcher card turns it on and off. You'll find the round line and the call slip on the Truck tab, and the log is called <b>What the dispatcher did</b>. You can bid or book by hand from the Loads tab at any time.`),
      ]),
      h2("Common mistakes"),
      list([
        `Switching the dispatcher off to "do better" and then missing the night round. Do the big decisions by hand, not the routine.`,
        `Loosening every limit so the dispatcher "finds more". It just finds more of what you didn't want.`,
        `Never reading the log. It's the only way to know if your floor and your region fit the market.`,
        `Expecting a skilled hire to outthink you. They see further than a beginner does, but never as far as a careful owner who plans ahead.`,
      ]),
      h2("Read next"),
      p(`Read ${link("read-a-market")} and ${link("play-the-seasons")} to learn what to look at, ${link("price-a-bid")} for the round itself, and ${link("you-vs-your-dispatcher")} for a short comparison.`),
    ],
  });
};
