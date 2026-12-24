import type { EconomyConfig } from "@lanes/config";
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
    summary: "What the dispatcher does well, where its short sight and fixed rules leave money a careful owner can earn, and a way of working that uses it for time and your judgement for the big calls.",
    level: "strategy",
    body: [
      p(`Here is the plain truth, and the game is built on it: a careful player dispatching by hand beats the best dispatcher money can hire. The dispatcher is there to save your time, not to out-think you. It works the rounds you sleep through and never forgets a floor. Where it falls short is everywhere judgement matters. This page shows where those places are, so you know which decisions to keep.`),
      fromZero(
        [
          p(`Real owner-operators who use a dispatch service are buying hours, not genius. The service works many trucks for many owners and is usually paid a share of each load, so it wants loads booked. It can't know that you'd rather be in Atlanta next week, or that a lane you know gets busy on Fridays.`),
          p(`The best owner-operators let the service handle the routine and keep the decisions that shape the month: where to be, when to come home, which customers to keep.`),
        ],
        "Hiring hours, not judgement",
      ),

      h2("What it does well", "what-it-does-well"),
      list([
        `<b>It never misses a round.</b> Every round, every day, and the looks between them. You can't match that awake.`,
        lim
          ? `<b>Its arithmetic is exact.</b> It prices on the same ${term("break-even")} the load card shows${cashFloor ? `, or, for a truck you drive yourself that has had no load for ${hours(cfg.bookNow.desperation.idleHours)}, on the load's cash cost (${link("the-owners-limits", "the cash floor", "cash-floor")})` : ""}. No mistakes, no rounding in its favour or yours.`
          : `<b>Its arithmetic is close.</b> It prices on its own read of each load's costs, with a dispatcher's small mistakes.`,
        `<b>It keeps your limits.</b> Every one, every time (${link("the-owners-limits")}).`,
        `<b>It writes everything down.</b> The log tells you what happened while you were away.`,
      ]),
      p(`That's worth a lot. A truck that sits through a night round because you were asleep earns nothing.`),

      h2("Where its sight ends", "its-sight"),
      p(`A dispatcher, you included, looks ahead in two ways. It weighs the market a load ends in, a few loads ahead, so a load into a busy city ranks above an equal one into a quiet town. And when it counts the empty run after a load, it reads the season a number of days ahead. How far it sees depends on the team's skill.`),
      table(
        ["", `Your own eye at the start (skill ${pct(owner)})`, `A strong hand (skill ${pct(strong)})`],
        [
          ["Days ahead on the season", days(o.days), days(st.days)],
          ["Loads ahead it weighs a destination", num(o.loads), num(st.loads)],
          ["Weight it gives the empty run after a load", pct(o.reload), pct(st.reload)],
          [`Extra rank for a load into a market half again busier than average`, fd(value(o.loads)), fd(value(st.loads))],
        ],
        `The team's figures, from the config. The extra rank is a tie-breaker between loads, not money paid.`,
      ),
      p(`You can see further than either. The city card's year picture shows every month of every market (${link("play-the-seasons")}), and you can plan three or four loads as a route, not one load at a time. ${m.enabled ? `A fleet past ${num(m.ops.requiredAbove)} trucks with no operations manager weighs one load less.` : ""}`),

      h2("Where its rules end", "its-rules"),
      p(`Your limits are walls to the dispatcher. That's what makes it safe to leave alone, and it's also what costs it money now and then:`),
      list([
        `A load that ends just outside your home region, into a market about to get busy: passed over.`,
        `A load that pays a little under your floor but leaves the truck exactly where you want it tomorrow: passed over${bhOn ? `, unless you've ticked the cheap way out, the truck is free (no load in hand and none booked ahead), nothing in reach pays the floor and the load ends where the truck should wait less for the next one` : ""}.`,
        `A pickup a few miles past its reach: not even seen.`,
      ]),
      p(`You can take any of those by hand; your own bookings answer to no limit. The call slip exists to put exactly this choice in front of you: a load past a limit that pays clearly more than what the dispatcher will do (${link("the-dispatcher-at-work", "Your call", "your-call")}).`),

      h2("One truck, one round at a time", "one-at-a-time"),
      p(`For each truck the dispatcher picks the best load it can see for that truck, then moves on to the next truck. It doesn't plan the fleet together. Three trucks can each pick a load into the same city, and arrive to find each other there. It doesn't plan a week: it books the best it can see now, and never sends a truck ahead of a season it can't see.`),
      p(`You can. A careful owner spreads trucks over markets, plans a route of loads that ends at home when the driver is due, and moves a truck toward a city before its season turns.`),

      h2("Book or bid", "book-or-bid"),
      p(`At a round the dispatcher bids by your bid rule, never under your floor${bhOn ? ` (bar the cheap way out, if you tick it)` : ""}, on the loads it ranks best${cfg.dispatcher.limits.bookNowFirst?.enabled ? `, never under Book now` : ""}. Whether a load is worth the certainty of booking it now, or worth the chance of earning more at the round, is a judgement about that load and that truck, and the dispatcher's only rule is the order you gave it. You can look at who else is near the pickup, how many loads are posted, and how badly this truck needs this load (${link("price-a-bid")}).`),

      h2("The span", "the-span"),
      p(`You are your own first dispatcher, with a ${term("span")} of ${num(span)} trucks. Past that, unless you hire, some trucks are passed over at each round by chance. A hired dispatcher costs ${fd(pay0)} to ${fd(pay1)} a week for a full span, billed for the trucks it actually runs (${link("dispatchers")}). Or work those trucks by hand: your hand is never skipped.`),

      h2("Four moments the hand wins", "four-moments"),
      p(`None of these breaks a rule. Each is a decision the dispatcher can't make because it can't see far enough, or because your limits stop it.`),
      h3("The route into a season", "route-into-a-season"),
      p(`A city's strong month is three weeks off. A team at the start reads ${days(o.days)} ahead, so today it sees nothing special about the city and keeps your truck on ordinary loads elsewhere. You can see the month coming on the city card. Over the next week or two, pick loads that each end a little nearer, so the truck is there, with freight, as the month opens. No empty miles spent, and the truck arrives as the board gets busy instead of after it.`),
      h3("Two trucks, one city", "two-trucks-one-city"),
      p(`Two of your trucks are free in the same afternoon, a hundred miles apart. Each one's best load ends in the same busy city. The dispatcher books both; tomorrow both trucks stand in that city, counted against each other in its ratio. You'd book one there and the other's second-best load somewhere else, and keep two markets working instead of crowding one.`),
      h3("The driver due home", "the-driver-due-home"),
      p(`The home rule starts turning the truck toward home ${cfg.labor.dueHomePlan.enabled ? `${days(cfg.labor.dueHomePlan.leadDays)} before` : "when"} the driver is due. If you know the driver is due in ten days and a good load home turns up today, book it, and push the next stretch out from home a little longer. A planned run home with freight is worth more than a rule-driven one that finds the best load it can in the last few days.`),
      h3("The load past the fence", "past-the-fence"),
      p(`A load ends just outside your home region, into a market the year picture says is about to turn busy. The dispatcher passes it over and logs it as outside your home region. You take it by hand. Your limit was right for a hundred ordinary days; this is the hundred-and-first.`),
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
        "A rough division of labour.",
      ),

      h3("What a hire changes", "what-a-hire-changes"),
      p(`A hired dispatcher changes the team's skill, and with it the sight in the table above: a skilled hire lifts it, a green one lowers it. It also brings its own span, so fewer trucks are skipped. ${cfg.labor.ladder.enabled ? `And it works worse the fuller its span: at full strength up to ${pct(cfg.labor.ladder.fullUpTo)} of its span, sliding to ${pct(cfg.labor.ladder.atFull)} of its skill at a full span, a skilled hire sliding less.` : ""} What it doesn't bring is your plan. Hire for the hours; keep the plan.`),

      h2("A way of working", "a-way-of-working"),
      steps([
        `<b>Set limits that match your plan</b>, not the loosest you can stand. The dispatcher is only as good as its fence.`,
        `<b>Let it run the routine.</b> Nights, weekends, the trucks doing ordinary work.`,
        `<b>Read the round line after each round</b> and the log once a day. The "why nothing" entries tell you which limit is doing the work.`,
        `<b>Answer the call slip</b> when there is one. It is the round's one decision most worth you.`,
        `<b>Take a truck by hand for the big moves:</b> a route into a season, a run home with freight, a load past a limit. A bid by hand holds the dispatcher off that truck while it stands.`,
        `<b>Change a limit when the market changes</b>, not every round.`,
      ]),
      julia(`I'd rather you spent ten minutes a day on the three decisions that matter than an hour on all of them. Let the dispatcher have the rest.`),

      h3("Who you're up against", "who-youre-up-against"),
      humansOnly
        ? p(`In a world of people's companies every other bid on the board comes from a person or their dispatcher, working inside the same rules you are${cfg.population.humansOnly.standIns > 0 ? ` (in a test world, the ${num(cfg.population.humansOnly.standIns)} stand-ins too)` : ""}. The edge is judgement, not tricks: knowing the markets and the calendar better than the next owner.`)
        : p(`The board's other bids come from people's companies and from carriers the game runs. The game's own carriers price by their dispatchers' reading, small mistakes and all. People's dispatchers keep the same rules as yours. The edge is judgement: knowing the markets and the calendar better than the next owner.`),

      inLanes({ screen: "Truck tab and the dispatcher card", control: "Your call, the round line, What the dispatcher did, the switch Bid for me while I'm away" }, [
        p(`The switch on the dispatcher card turns it on and off. The round line and the call slip are on the Truck tab; the log is <b>What the dispatcher did</b>. Bid or book by hand from the Loads tab at any time.`),
      ]),
      h2("Common mistakes"),
      list([
        `Switching the dispatcher off to "do better" and then missing the night round. Use your hand for decisions, not for routine.`,
        `Widening every limit so the dispatcher "finds more". It finds more of what you didn't want.`,
        `Never reading the log. It's the only way to know whether your floor and region fit the market.`,
        `Expecting a skilled hire to outthink you. It sees further than a beginner, and never as far as a careful owner who plans.`,
      ]),
      h2("Read next"),
      p(`${link("read-a-market")} and ${link("play-the-seasons")} for what to look at; ${link("price-a-bid")} for the round itself; ${link("you-vs-your-dispatcher")} for the comparison in brief.`),
    ],
  });
};
