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
      p(`Your dispatcher does exactly what its rules say, no more and no less. Those rules are called your ${term("standing-orders", "standing orders")}, and they're all on one card. This article goes down the card from top to bottom. Read it once with the card open next to you and you'll know what every control does.`),
      fromZero(
        [
          p(`Real carriers give their dispatchers rules too, even if nobody writes them down. Don't take anything under two dollars a mile. Don't send a truck more than a couple hundred miles empty. Get Mike home by Friday. A standing order is that kind of rule, written down so the dispatcher can follow it exactly.`),
        ],
        "Rules for the desk",
      ),

      h2("How the dispatcher decides"),
      p(`Before we get to the controls, here's how the dispatcher decides. Each time it checks the board, it goes through these steps for every truck that's idle or will be free soon:`),
      flow(
        [
          { label: "Loads in reach", sub: "empty miles, region" },
          { label: "Can it make them?", sub: "windows, hours", via: "then" },
          { label: "Pays the floor?", sub: "break-even + margin", via: "then" },
          { label: "Book or bid", sub: "best profit first", tone: "good", via: "then" },
        ],
        { caption: "The dispatcher's check, truck by truck." },
      ),
      steps([
        `<b>Reach.</b> It finds the loads whose pickup is within the empty miles you allow. If you've set a home region, the load also has to end inside it or closer to home than where the truck is.`,
        `<b>Fit.</b> It keeps the loads that the truck can pick up and deliver on time. This is the same check the game makes when you book by hand (${link("delivery-windows")}).`,
        `<b>The floor.</b> It keeps the loads that pay at least your break-even plus your margin, counting the empty miles to the pickup.`,
        `<b>Book or bid.</b> Between rounds, and right before each round's bids, it books the best load whose Book now price pays the floor, if you've allowed that. At a round, it bids on the best loads, up to ${num(cfg.board.maxBidsPerTruckPerRound)} per truck. If it wins several, it keeps the one it ranked first.`,
      ]),
      p(`"Best" means the most profit. A load scores a little higher if the next one will be easy to find where it ends, and a little lower if the truck would have to wait hours at a dock because the freight isn't ready. The dispatcher looks at loads that will be ready up to ${days(lim.readyAheadDays ?? 0)} ahead, so it can book a truck today for tomorrow's load.`),

      h2("The switch: Bid for me while I'm away"),
      p(`When this is on, the dispatcher works by the rules below. When it's off, nobody bids for your trucks unless you do. A new company starts with it off${cfg.freeEntry.firstBidByHand ? ", and a one-truck company's first load is always yours to choose" : ""}.`),
      p(`The first time you turn it on, a short sheet called <b>Let the dispatcher bid</b> asks about the two things that matter most. One is <b>the floor: the least a load must pay</b>. The other is how far from home the dispatcher can send a truck. Then you press <b>Let it bid</b>. Everything else starts with sensible settings, and you can change them on the card.`),

      h2("Style"),
      p(`These three buttons set the next three controls for you all at once. They're shortcuts. Pick one, adjust anything you like, and press Save.`),
      table(
        ["Style", "What it sets"],
        [
          [`<b>Keep rolling</b>`, `No margin over break-even, more empty miles than the default, and booking on the spot. Your trucks rarely sit, but each load earns less.`],
          [`<b>Balanced</b>`, `The rules a new company starts with: a fair margin and the default empty miles (${mi(emptyMi)}).`],
          [`<b>Picky</b>`, `The highest margin and fewer empty miles. You make more on each load, but your trucks sit more.`],
        ],
      ),

      h2("How picky: the floor", "how-picky-the-floor"),
      p(`<b>Floor: ask at least break-even plus … %.</b> The ${term("floor")} is the least a load can pay before the dispatcher will touch it. Your ${term("break-even")} for a load is what it costs this truck to haul it, including the empty miles to the pickup (${link("break-even")}). The margin you set goes on top of that.`),
      p(`Under the figure, the card says how many loads within reach pay your floor right now at their Book now price. If it says none, your floor is higher than the market today.`),
      h3("How the floor eases"),
      p(`If a floor never moved, it could leave a truck stuck in a quiet town forever. So the floor eases, which means it comes down, as the truck needs to get moving. Two clocks control that, and the one that's further along counts:`),
      list([
        `<b>No load.</b> This clock counts the hours since the truck last had a load. The margin shrinks steadily and is gone after ${hours(k.idleHours)}.`,
        `<b>Days from home.</b> This clock counts the days the driver has been away. After ${days(k.awayAfterDays)}, the margin starts to shrink, and it's gone ${days(k.awayDays)} later.`,
        `<b>At home</b> (within ${mi(cfg.map.nearbyRadiusMi)} of your home city), the floor eases only ${pct(k.atHomeMult)} as far, because a truck at home can afford to wait.`,
      ]),
      p(
        `The floor never goes under break-even unless you check <b>Cheap way out</b> (below)${bhOn ? ". In this world, that lets a truck take a cheap load to a place where it won't wait as long, once nothing within reach pays the floor" : ""}.${
          cashFloor ? ` There's one more exception, for a truck you drive yourself. After ${hours(k.idleHours)} with no load, its floor moves to the load's cash cost. That leaves out your own pay and the week's insurance, so the truck takes any load that adds cash (${link("the-owners-limits", "The cash floor", "cash-floor")}).` : ""
        }`,
      ),
      table(
        ["No load for", "Floor away from home", "Floor at home", ...(bhOn ? [] : ["With Cheap way out, to a busier market"])],
        idleRows,
        `How a floor of break-even +${pct(margin)} changes as the truck goes longer without a load.`,
      ),
      table(["Driver away for", "Floor"], awayRows, `How the same floor changes as the driver spends more days away from home.`),
      julia(`The floor is the most important number on the card. Set it too high and your trucks sit. Set it too low and they run hard for nothing. Start in the middle and see what the log says.`),

      example({
        title: `One look, one truck`,
        lines: [
          { say: `Your floor is break-even plus`, fig: pct(margin) },
          { say: `The truck is away from home and has gone ${hours(k.idleHours / 2)} without a load, so the floor eases to`, fig: signed(eased(0.5)) },
          { say: `With Book on the spot set to +${pct(spot)}, a load's Book now has to pay at least`, fig: signed((1 + eased(0.5)) * (1 + spot) - 1) },
          { say: `Load A's Book now pays break-even plus`, fig: signed((1 + eased(0.5)) * (1 + spot) - 1 + 0.02) },
          { say: `Load B's Book now pays break-even plus`, fig: signed(eased(0.5) - 0.01) },
        ],
        note: `Each load has its own break-even, which counts its empty miles. The dispatcher books load A on the spot. Load B's Book now doesn't even pay the eased floor, so it doesn't get booked on the spot. If load A hadn't been there, the truck would have waited for the round. Then the dispatcher would bid at the floor or higher on any load whose ceiling allows it, and that includes load B if its ceiling is high enough.`,
      }),
      h2("How far empty"),
      p(`<b>Empty miles to a pickup, up to … mi.</b> This is the farthest a truck can drive empty to get to a load. A bigger number finds more loads, but every empty mile burns fuel and pays nothing. The floor already counts those miles. ${capMi !== null ? `The figure can be at most ${mi(capMi)}.` : ""}`),
      p(`Under it, the card shows how many loads on the board are within that distance of the truck right now.`),
      ...(lim.reach.enabled
        ? [
            h3("Reach widens for a truck that sits"),
            p(`Once a truck has gone ${hours(k.idleHours)} without a load, its reach starts to grow. Each extra day adds your figure again, up to ${num(lim.reach.capMult)} times your figure about ${days(reachDays)} later${capMi !== null ? `, but never more than ${mi(capMi)}` : ""}. Booking a load resets it.`),
          ]
        : []),

      h2("Book on the spot"),
      p(`<b>Book at Book now when it pays your floor plus … %.</b> When this box is on, the dispatcher checks every ${hours(cfg.bookNow.autoEveryHours)}, and at each round before its bids${lim.lookAfterRound?.enabled ? " and again once the round's new loads are posted" : ""}. It books any load whose Book now pays the floor plus this extra margin, so you don't wait for the round or risk losing the bid. When the box is off, the dispatcher only bids at the rounds, ${rounds.map((h) => clock(h)).join(" and ")}.`),
      p(`It also never bids less than a load's Book now. If the load pays that much on the spot, it would be silly to ask for less.`),

      h2("Home time"),
      p(`<b>Head for home after … days.</b> Once a driver has been out that many days, they're due home. The dispatcher looks for loads toward home, and when the driver gets there, they take days off. Drivers who are away too long get tired and quit. ${link("home-time-rules")} covers the whole rule, and ${link("fatigue-and-home")} covers the driver's side.`),

      h2("How these work"),
      p(`This section under the controls is the fine print. Press it to open it. It has each rule in full, with the figures your world uses, and it's worth reading once.`),

      h2("More rules"),
      p(`Press this one to open it too. It has the rules you'll need less often.`),
      h3("The bid price"),
      p(`<b>Bid at what loads usually clear near, plus … %.</b> At a round, the dispatcher bids close to what loads like this one have gone for lately, plus this percentage. It never bids under your floor${bhOn ? " (except by the cheap way out, below)" : ""}. If loads usually go for less than the floor, it bids the floor, or it doesn't bid at all if the load can't pay that much. It never bids over a load's ceiling, which is the most the shipper or broker will pay. A higher percentage earns more on each load but wins fewer of them (${link("bidding")}).`),
      h3("Home region"),
      p(`<b>Home region.</b> This is how far from home the dispatcher can send your trucks. You can set a distance from your home city, or let them go anywhere. The dispatcher only takes loads that end inside the region or closer to home than where the truck is, so a truck outside the region works its way back. A small region keeps your trucks near home, where your drivers rest and you know the lanes. Anywhere keeps them busy. ${lim.defaultRegionMi === null ? "A new company starts with Anywhere." : ""}`),
      h3("Cheap way out"),
      bhOn
        ? p(`<b>Cheap way out to a busier market.</b> When this box is checked, a truck can take a cheap load to a market where it shouldn't wait as long for its next one. It only does that when it has no load, nothing booked ahead, and nothing within reach that pays the floor. It doesn't undercut anyone: at the round, it bids the load's ceiling. It never loses more than it would cost to drive there empty, or more than the time it saves is worth${cfg.dispatcher.limits.emptyRun.cashShare !== null ? `, or more than ${pct(cfg.dispatcher.limits.emptyRun.cashShare)} of your cash` : ""}. It never goes back to a market it already left on the same run. When the box isn't checked, the truck sticks to its floor (${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")}).`)
        : p(`<b>Cheap way out to a busier market.</b> When this box is checked, a truck stuck in a quiet town can take a load that pays a little <i>under</i> break-even. How far under depends on how much the floor has eased, and it's at most ${pct(lim.cheapOutShare)} once the floor has eased all the way. So only a truck that has sat for a while, or whose driver has been out a long time, ever goes under. It also only does that for a load to a market where loads are at least ${pct(k.betterBy - 1)} easier to find than where it is now. The idea is to take a small loss to get out instead of waiting a long time. The card says the most it could lose on a long load.`),
      h3("Empty runs"),
      p(`<b>Run an idle truck empty to a better market after … bidding rounds with no load, up to … mi.</b> When this box is checked, a truck that has sat for that many rounds drives empty to the market where the most loads would pay enough, if there's one within those miles. It only goes if a load there pays the truck's floor${lim.emptyRun.paysShare > 0 ? ` with ${lim.emptyRun.paysShare >= 1 ? "the run" : `${pct(lim.emptyRun.paysShare)} of the run's miles`} counted` : ""}${lim.emptyRun.cashShare !== null ? `, and it never spends more than ${pct(lim.emptyRun.cashShare)} of your cash` : ""}. It tells you a round before it goes. When the box isn't checked, the truck waits for you. ${link("when-a-truck-sits")} covers every way out.`),
      h3("Contracts"),
      p(`<b>Contracts: take offers from local shippers and …</b> When this box is checked, the dispatcher signs the contracts that local shippers offer. It also puts their tenders (the loads that come with a contract) on an idle truck within reach. The choice next to it says when the dispatcher can let a tender go because the open market pays more (${link("contracts-and-tenders")}).`),

      h2("Stop in a town at night"),
      p(`This one is just under More rules. It decides where your trucks sleep when they can't reach a truck stop or rest area. When it's on, they sleep in a town. When it's off, they sleep on the shoulder, where you'll probably get a ticket and thieves are a bigger problem. It applies to every truck, whether the dispatcher bids or not (${link("hours-and-nights")}).`),

      h2("What it did, Save and Defaults"),
      list([
        `<b>What it did</b> is the dispatcher's log, with the newest entries first. It has every bid with its rate and the floor it met, every booking, every move, and why a truck got passed over.`,
        `<b>Save</b> keeps your changes, and the dispatcher uses them from its next check. If you haven't saved a change yet, the card says so.`,
        `<b>Defaults</b> brings back the rules a new company starts with. It asks you once before it does.`,
      ]),

      h2("The rules and your own hand"),
      list([
        `<b>The rules cover the whole company.</b> There's one card for every truck. When you change a rule, it applies to all of them from the dispatcher's next check.`,
        `<b>Your own bookings don't have to follow the rules.</b> If you book a load under your floor, it's booked. The floor applies to the dispatcher, not to you. When you book by hand, you can also reach at least as far empty as the dispatcher can.`,
        `<b>Your bid comes first.</b> While you have a bid waiting for a round, the dispatcher leaves that truck alone.`,
        `<b>A truck on a job gets planned ahead.</b> Once it's almost free, the dispatcher looks for its next load by the same rules, starting from where and when it'll be free.`,
        `<b>A driver on days off doesn't get any bids</b> until those days end. A truck without a driver doesn't get any at all.`,
      ]),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "Your dispatcher" }, [
        p(`It's the card under your trucks. Press its top line to open the desk. There you'll find the switch, each truck's next move, the style buttons, the four controls, <b>How these work</b>, <b>More rules</b>, <b>Stop in a town at night</b> and <b>What it did</b>.`),
      ]),

      h2("Setting it up"),
      steps([
        `Pick <b>Balanced</b> to start.`,
        `Look at the count under <b>How picky</b>. If no loads within reach pay your floor, lower it a step.`,
        `Check <b>Book on the spot</b> if your trucks are sitting between rounds.`,
        `Read <b>What it did</b> after a day or two. If you're losing every bid, lower the bid figure. If you're winning loads you'd rather not haul, raise the floor.`,
      ]),
      h2("Common mistakes"),
      list([
        `Setting a floor so high that nothing pays it, then wondering why your trucks sit. The easing helps, but only after hours of nothing.`,
        `Allowing so many empty miles that a truck drives half a day for a load that barely pays.`,
        `Changing the rules and forgetting to press Save.`,
        bhOn
          ? `Checking Cheap way out and expecting it to take any loss. It only goes where the wait should be shorter, and it never loses more than an empty run there would.`
          : `Checking Cheap way out and expecting it to take any loss. It rarely takes one, the loss is small, and it only goes to busier markets.`,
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
