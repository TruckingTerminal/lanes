import type { EconomyConfig } from "@lanes/config";
import { article, clock, days, example, flow, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * D2, standing orders (outline: E standingOrders; C board, bookNow; P Dispatcher, game). Every field of the dispatcher's
 * card in the order the card shows it (ui/panels/Dispatcher.tsx), each as the engine reads it for a person's company with
 * dispatcher.limits on: the floor and its easing (standingOrders.ts floorRate, partsAt), the empty miles and the reach
 * (dispatcherLimits.ts reachMult, reachMi), Book now first (priceLoad, board.ts autoBook), the bid price (priceLoad,
 * clearsNear), the region, the cheap way out (cheapOutBelow) and the empty run (repositionPays, emptyRun). The worked
 * floor's margin is a player's choice, not a config figure.
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.bookNow.desperation;
  const lim = cfg.dispatcher.limits;
  // Docs batch W90: the backhaul rule (dispatcher.backhaul) behind the Cheap way out box, and the cash floor
  // (dispatcher.limits.cashFloor), each said both ways.
  const bhOn = cfg.dispatcher.backhaul?.enabled === true;
  const cashFloor = lim.enabled && lim.cashFloor?.enabled === true && cfg.labor.owner.drawStays;
  const rounds = cfg.time.boardRoundHours;
  const margin = 0.1; // the example's floor: a player's choice
  const spot = 0.02; // the example's Book-on-the-spot margin: a player's choice
  const eased = (des: number, cheap = false) => margin * (1 - des) - (cheap ? lim.cheapOutShare * des : 0);
  const signed = (x: number) => (x > 1e-9 ? `+${pct(x, 1)}` : Math.abs(x) <= 1e-9 ? "break-even" : pct(x, 1));
  const idleRows = [0, 0.5, 1].map((f) => {
    const h = f * k.idleHours;
    return [hours(h), signed(eased(f)), signed(eased(f * k.atHomeMult)), ...(bhOn ? [] : [signed(eased(f, true))])];
  });
  const awayRows = [0, 0.5, 1].map((f) => [days(k.awayAfterDays + f * k.awayDays), signed(eased(f))]);
  const reachDays = (lim.reach.capMult - 1) / lim.reach.perDay;
  const capMi = lim.reach.capMi ?? null;
  const emptyMi = lim.defaultEmptyMi ?? 0;
  return article({
    id: "standing-orders",
    section: "dispatcher",
    title: "Standing orders: your dispatcher's rules",
    summary: "Every rule on your dispatcher's card, in the order the card shows them: what each one does, how it bends when a truck sits, and how to set it.",
    level: "game",
    body: [
      p(`Your dispatcher does exactly what its rules say, no more and no less. Those rules are your ${term("standing-orders", "standing orders")}, and they live on one card. This article walks down the card from top to bottom. Read it once with the card open beside you and you'll know what every control does.`),
      fromZero(
        [
          p(`Real carriers give their dispatchers rules too, even if nobody writes them down: don't take anything under two dollars a mile, don't send a truck more than a couple of hundred miles empty, get Mike home by Friday. A standing order is that kind of rule, written down so it can be followed exactly.`),
        ],
        "Rules for the desk",
      ),

      h2("How the dispatcher decides"),
      p(`Before the fields, the order it works in. For each truck that is idle, or will be free soon, at each look:`),
      flow(
        [
          { label: "Loads in reach", sub: "empty miles, region" },
          { label: "Can it make them?", sub: "windows, hours", via: "then" },
          { label: "Pays the floor?", sub: "break-even + margin", via: "then" },
          { label: "Book or bid", sub: "best profit first", tone: "good", via: "then" },
        ],
        { caption: "The dispatcher's look, truck by truck." },
      ),
      steps([
        `<b>Reach.</b> Loads whose pickup is within the empty miles you allow and, if you've set a home region, that end inside it.`,
        `<b>Fit.</b> Loads the truck can pick up and deliver in time, by the same check as a hand booking (${link("delivery-windows")}).`,
        `<b>The floor.</b> Loads that pay at least your break-even plus your margin, with the empty miles to the pickup counted.`,
        `<b>Book or bid.</b> Between rounds, and before each round's bids, it books the best load whose Book now price pays the floor, if you've allowed it. At a round it bids for the best ones, up to ${num(cfg.board.maxBidsPerTruckPerRound)} a truck, and when it wins several it keeps the one it ranked first.`,
      ]),
      p(`"Best" means the most profit, plus a little for a destination where the next load will be easy, less a little for hours spent waiting at a dock for a load that isn't ready. It reads loads ready up to ${days(lim.readyAheadDays ?? 0)} ahead, so a truck can be booked for tomorrow's load today.`),

      h2("The switch: Bid for me while I'm away"),
      p(`On, the dispatcher works by the rules below. Off, nobody bids for your trucks unless you do. A new company starts with it off${cfg.freeEntry.firstBidByHand ? ", and a one-truck company's first load is always yours to choose" : ""}.`),
      p(`The first time you turn it on, a short sheet, <b>Let the dispatcher bid</b>, asks the two things that matter most: <b>the floor: the least a load must pay</b>, and how far from home it may send a truck. Then <b>Let it bid</b>. Everything else starts at sensible defaults, and the card is where you change them.`),

      h2("Style"),
      p(`Three buttons that set the next three controls at once. They're shortcuts: pick one, adjust anything you like, and Save.`),
      table(
        ["Style", "What it sets"],
        [
          [`<b>Keep rolling</b>`, `No margin over break-even, more empty miles than the default, and booking on the spot. Trucks rarely sit; each load earns less.`],
          [`<b>Balanced</b>`, `A new company's own rules: a fair margin and the default empty miles (${mi(emptyMi)}).`],
          [`<b>Picky</b>`, `The highest margin, fewer empty miles. More profit a load, more time sitting.`],
        ],
      ),

      h2("How picky: the floor", "how-picky-the-floor"),
      p(`<b>Floor: ask at least break-even plus … %.</b> The ${term("floor")} is the least a load must pay before the dispatcher touches it. Your ${term("break-even")} for a load is what it costs this truck to haul it, the empty miles to the pickup included (${link("break-even")}). The margin you set goes on top.`),
      p(`Under the figure, the card says how many loads in reach pay that floor right now at their Book now price. If it says none, your floor is above the market today.`),
      h3("How the floor eases"),
      p(`A floor that never moved would leave a truck in a quiet town forever. So it eases as the truck's need to move grows, by whichever of two clocks is further along:`),
      list([
        `<b>No load.</b> Hours since the truck last had a load. The margin shrinks in step and is gone after ${hours(k.idleHours)}.`,
        `<b>Days from home.</b> The driver's days away. After ${days(k.awayAfterDays)} the margin starts to shrink, and is gone ${days(k.awayDays)} later.`,
        `<b>At home</b> (within ${mi(cfg.map.nearbyRadiusMi)} of your home city) it eases only ${pct(k.atHomeMult)} as far: a truck at home can afford to wait.`,
      ]),
      p(
        `It never goes under break-even, unless you tick <b>Cheap way out</b> (below)${bhOn ? ", which in this world takes a cheap load toward a shorter wait once nothing in reach pays the floor" : ""}.${
          cashFloor ? ` One more exception: a truck you drive yourself, once it has had no load for ${hours(k.idleHours)}, moves to a floor on the load's cash cost, which leaves out your own pay and the week's insurance, so it takes any load that adds cash (${link("the-owners-limits", "The cash floor", "cash-floor")}).` : ""
        }`,
      ),
      table(
        ["No load for", "Floor away from home", "Floor at home", ...(bhOn ? [] : ["With Cheap way out, to a busier market"])],
        idleRows,
        `A floor of break-even +${pct(margin)}, as the hours without a load pass.`,
      ),
      table(["Driver away for", "Floor"], awayRows, `The same floor, as the driver's days from home pass.`),
      julia(`The floor is the most important number on the card. Too high and trucks sit; too low and they run hard for nothing. Start in the middle and watch what the log says.`),

      example({
        title: `One look, one truck`,
        lines: [
          { say: `Your floor: break-even plus`, fig: pct(margin) },
          { say: `The truck has had no load for ${hours(k.idleHours / 2)}, away from home: the floor eases to`, fig: signed(eased(0.5)) },
          { say: `With Book on the spot at +${pct(spot)}, a Book now load must pay at least`, fig: signed((1 + eased(0.5)) * (1 + spot) - 1) },
          { say: `Load A's Book now pays break-even plus`, fig: signed((1 + eased(0.5)) * (1 + spot) - 1 + 0.02) },
          { say: `Load B's Book now pays break-even plus`, fig: signed(eased(0.5) - 0.01) },
        ],
        note: `Each load's own break-even, with its empty miles counted. The dispatcher books A on the spot. B's Book now doesn't clear even the eased floor, so it isn't booked on the spot. Had A not been there, the truck would wait for the round and bid at the floor or above on loads whose ceiling allows it, B among them if its ceiling is high enough.`,
      }),
      h2("How far empty"),
      p(`<b>Empty miles to a pickup, up to … mi.</b> The furthest a truck may drive empty to reach a load. More finds more loads; each empty mile burns fuel and pays nothing, and it's already counted in the floor. ${capMi !== null ? `The figure can be at most ${mi(capMi)}.` : ""}`),
      p(`Under it the card counts the loads on the board within that distance of the truck now.`),
      ...(lim.reach.enabled
        ? [
            h3("Reach widens for a truck that sits"),
            p(`Once a truck has gone ${hours(k.idleHours)} without a load, its reach grows: by your figure again for each further day, up to ${num(lim.reach.capMult)} times it about ${days(reachDays)} later${capMi !== null ? `, and never past ${mi(capMi)}` : ""}. A booking resets it.`),
          ]
        : []),

      h2("Book on the spot"),
      p(`<b>Book at Book now when it pays your floor plus … %.</b> Ticked, every ${hours(cfg.bookNow.autoEveryHours)}, and at each round before its bids${lim.lookAfterRound?.enabled ? " and again once the round's new loads are posted" : ""}, the dispatcher books any load whose Book now pays the floor plus this extra margin. No waiting for the round, and no risk of losing the bid. Unticked, it only bids at the rounds, ${rounds.map((h) => clock(h)).join(" and ")}.`),
      p(`It also never bids under a load's Book now: if the load pays that much on the spot, asking less would be silly.`),

      h2("Home time"),
      p(`<b>Head for home after … days.</b> After that many days out, the driver is due home: the dispatcher looks for loads toward home, and once there the driver takes days off. Drivers away too long tire and quit; ${link("home-time-rules")} has the whole rule, and ${link("fatigue-and-home")} the driver's side.`),

      h2("How these work"),
      p(`A fold of small print under the controls: each rule in full, with the figures your world uses. Worth one read.`),

      h2("More rules"),
      p(`A second fold with the rarer rules.`),
      h3("The bid price"),
      p(`<b>Bid at what loads usually clear near, plus … %.</b> At a round the dispatcher bids near the rate loads like this one have recently been won at, plus this percentage. It never bids under your floor${bhOn ? " (bar the cheap way out, below)" : ""}; where loads clear under the floor, it bids the floor, or nothing if the load can't pay it. It never bids over a load's ceiling. A higher figure earns more a load and wins fewer (${link("bidding")}).`),
      h3("Home region"),
      p(`<b>Home region.</b> How far from home the dispatcher may send your trucks: a distance from your home city, or anywhere. The dispatcher takes only loads that end inside the region, or nearer home than where the truck stands, so a truck outside it works its way back. Close keeps trucks near home, where drivers rest and you know the lanes; anywhere keeps them busy. ${lim.defaultRegionMi === null ? "A new company starts with anywhere." : ""}`),
      h3("Cheap way out"),
      bhOn
        ? p(`<b>Cheap way out to a busier market.</b> Ticked, a truck with no load in hand and none booked ahead, when no load in its reach pays the floor, may take a cheap load toward a market where it should wait less for its next one. It doesn't undercut: at the round it bids the load's ceiling. It never takes a loss bigger than driving there empty would cost, nor more than the waiting it saves is worth${cfg.dispatcher.limits.emptyRun.cashShare !== null ? `, nor more than ${pct(cfg.dispatcher.limits.emptyRun.cashShare)} of your cash` : ""}. It never runs back to a market it left on the same run. Unticked, the floor holds (${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")}).`)
        : p(`<b>Cheap way out to a busier market.</b> Ticked, a truck stuck in a quiet town may take a load a little <i>under</i> break-even, as the floor eases: the further it has eased, the further under it may go, to at most ${pct(lim.cheapOutShare)} under once it has fully eased. So only a truck that has sat a while, or whose driver has been out long, ever goes under. And only on a load to a market where loads are at least ${pct(k.betterBy - 1)} easier to find than where it stands. A small loss to escape, rather than a long wait. The card says the most it could lose on a long load.`),
      h3("Empty runs"),
      p(`<b>Run an idle truck empty to a better market after … bidding rounds with no load, up to … mi.</b> Ticked, a truck that has sat that many rounds is driven empty to the market where most loads would pay it, if one is within the miles. It only goes where a load there pays the truck's floor${lim.emptyRun.paysShare > 0 ? ` with ${lim.emptyRun.paysShare >= 1 ? "the run" : `${pct(lim.emptyRun.paysShare)} of the run's miles`} counted` : ""}${lim.emptyRun.cashShare !== null ? `, never for more than ${pct(lim.emptyRun.cashShare)} of your cash` : ""}, and it tells you a round before it goes. Unticked, the truck waits for you. ${link("when-a-truck-sits")} covers every way out.`),
      h3("Contracts"),
      p(`<b>Contracts: take offers from local shippers and …</b> Ticked, the dispatcher signs contracts local shippers offer and puts their tenders on an idle truck in reach. The choice beside it says when a tender may lapse because the open market pays more (${link("contracts-and-tenders")}).`),

      h2("Stop in a town at night"),
      p(`Just under More rules: where trucks sleep when no truck stop or rest area is in reach. On, in a town; off, on the shoulder, where a ticket is likely and thieves are worse. It applies to every truck, whether the dispatcher bids or not (${link("hours-and-nights")}).`),

      h2("What it did, Save and Defaults"),
      list([
        `<b>What it did</b>: the dispatcher's log, newest first. Every bid with its rate and the floor it cleared, every booking, every move, and why a truck was passed over.`,
        `<b>Save</b> keeps your changes; the dispatcher works by them from its next look. A change not yet saved says so.`,
        `<b>Defaults</b> puts back the rules a new company starts with, after asking once.`,
      ]),

      h2("The rules and your own hand"),
      list([
        `<b>The rules are the company's.</b> One card, for every truck. A rule you change applies to them all from the dispatcher's next look.`,
        `<b>Your own bookings don't answer to them.</b> Book a load under your floor and it's booked: the floor binds the dispatcher, not you. Your hand also reaches at least as far empty as the dispatcher can.`,
        `<b>Your bid stands.</b> While a bid of yours waits for a round, the dispatcher leaves that truck alone.`,
        `<b>A truck on a job</b> is planned for once it's nearly free, by the same rules, from where and when it will be free.`,
        `<b>A driver on days off</b> gets no bids until they end, and a truck with no driver gets none at all.`,
      ]),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "Your dispatcher" }, [
        p(`The card under your trucks. Its top line opens the desk: the switch, each truck's next move, the style buttons, the four controls, <b>How these work</b>, <b>More rules</b>, <b>Stop in a town at night</b> and <b>What it did</b>.`),
      ]),

      h2("Setting it up"),
      steps([
        `Pick <b>Balanced</b> to start.`,
        `Look at the count under <b>How picky</b>. If no loads in reach pay it, lower it a step.`,
        `Tick <b>Book on the spot</b> if trucks are sitting between rounds.`,
        `Check <b>What it did</b> after a day or two. Losing every bid? Lower the bid figure. Winning loads you'd rather not haul? Raise the floor.`,
      ]),
      h2("Common mistakes"),
      list([
        `A floor so high nothing pays it, then wondering why trucks sit. The easing helps, but only after hours of nothing.`,
        `Empty miles so wide the truck drives half a day for a load that barely pays.`,
        `Changing the rules and not pressing Save.`,
        bhOn
          ? `Ticking Cheap way out and expecting it to take any loss. It goes only toward a shorter wait, and never loses more than an empty run there would.`
          : `Ticking Cheap way out and expecting it to take any loss. It's small, rare, and only toward busier markets.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("you-vs-your-dispatcher")}.`,
        `After this: ${link("the-owners-limits")}, then ${link("the-dispatcher-at-work")} and ${link("home-time-rules")}.`,
        `Related: ${link("when-a-truck-sits")}, ${link("book-now")}, ${link("bidding")}.`,
      ]),
    ],
  });
};
