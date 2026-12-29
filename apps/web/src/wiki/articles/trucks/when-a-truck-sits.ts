import type { EconomyConfig } from "@lanes/config";
import { localFreightRuns } from "../../../localfreight.js";
import { article, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * O8, when a truck sits (outline: E truckSits, dispatcherLimits, standingOrders; C dispatcher.limits, bookNow.desperation;
 * G the idle card and Ways out). Written to the engine: what a sitting truck costs (step.ts: idle fuel at each day's end
 * for a crewed idle truck, the idle fee on an owned truck unused for idleFeeAfterDays; labor.ts dailyDrivers per diem),
 * the idle clock (dispatcherLimits.ts sitSince, noLoadFor), why it sits (truckSits.ts whySits: nothing in reach, the region,
 * break-even, the margin, bids losing; the home rules; loads ready later), the reach that widens (dispatcherLimits.ts
 * reachMult, reachMi, orderEmptyMi: the owner's figure, at most capMi), the floor that eases (standingOrders.ts partsAt,
 * floorRate; the cheap way out, dispatcherLimits.ts cheapOutBelow), the empty run (truckSits.ts payingMoves; the config's
 * repositionPays and emptyRun) and the page's Ways out (exits.ts; sitsui.ts). The page's own thresholds (the sat card's
 * two days, the ways' reach) are said in words.
 *
 * Two worlds: freight.followTrucks (NPC shippers' loads follow the trucks), freight.openMap (no run to a closed city),
 * freight.workingTrucks (a hub's idle trucks counted by their work) and population.humansOnly (whose trucks are around).
 */
export default (cfg: EconomyConfig) => {
  const lim = cfg.dispatcher.limits;
  const des = cfg.bookNow.desperation;
  const reach = lim.reach;
  const capMi = reach.capMi ?? null;
  const fuel = cfg.fuel.baseFd;
  const idleFuelFd = cfg.costs.idleFuelGalPerDay * fuel;
  const perDiem = cfg.labor.driver.perDiemFd;
  const follow = cfg.freight.followTrucks.enabled;
  const openMap = cfg.freight.openMap.enabled;
  const working = cfg.freight.workingTrucks.enabled;
  const humansOnly = cfg.population.humansOnly.enabled;
  // Docs batch W90: the backhaul rule (dispatcher.backhaul) and the cash floor (dispatcher.limits.cashFloor), both ways.
  const bhOn = cfg.dispatcher.backhaul?.enabled === true;
  const cashFloor = lim.enabled && lim.cashFloor?.enabled === true && cfg.labor.owner.drawStays;

  // Worked example 1: the empty-mile figure a new dispatcher's first rules give (limitsui.ts defaultEmptyMi), day by day.
  const ownerMi = Math.min(lim.defaultEmptyMi ?? 150, capMi ?? Infinity);
  const reachAt = (hours: number) => {
    const over = hours - des.idleHours;
    const mult = reach.enabled && over > 0 ? Math.min(reach.capMult, 1 + (reach.perDay * over) / 24) : 1;
    const wide = ownerMi * mult;
    return capMi === null ? wide : Math.min(wide, Math.max(ownerMi, capMi));
  };
  const dayRows = [0, 1, 2, 3, 4, 5, 6].map((d) => [d === 0 ? "Just delivered" : `${num(d)} ${d === 1 ? "day" : "days"} with no load`, mi(reachAt(d * 24))]);
  // Worked example 2 (scenario): a floor of break-even plus 10%, as the truck sits away from home and at home.
  const plus = 0.1;
  const marginAt = (hours: number, home: boolean, cheap: boolean) => {
    const d = Math.min(1, hours / des.idleHours) * (home ? des.atHomeMult : 1);
    return plus * (1 - d) - (cheap ? lim.cheapOutShare * d : 0);
  };
  const signed = (x: number) => `${x >= 0 ? "+" : "−"}${pct(Math.abs(x), 0)}`;

  return article({
    id: "when-a-truck-sits",
    section: "trucks",
    title: "When a truck sits",
    summary: "Why a truck sits idle with no load, what that costs you each day, and how to get it moving again.",
    level: "game",
    body: [
      p(`Sooner or later, one of your trucks will deliver somewhere and there won't be a load there that pays. So it sits. That's normal in trucking. What matters is knowing why, and doing something about it before the days add up.`),
      fromZero(
        [
          p(`A truck only earns when it's moving freight. After a delivery, it needs a next load right where it is, or within a short ${term("deadhead")} of it. Some places ship out far more than they take in, and a truck reloads there within hours. Others mostly receive freight. A truck there can wait for days, or give up and drive empty to a better market.`),
          p(`So dispatchers have three choices: wait, take a cheap load out, or run empty. Each one costs something. The trick is to pick the cheapest of the three, and to pick it early.`),
        ],
        "Sitting, from zero",
      ),

      h2("What sitting costs"),
      p(`A truck with no load still costs you money every day:`),
      table(
        ["What", "How much", "When"],
        [
          [`Idle fuel`, `${fd(idleFuelFd)} per day at the base price (${num(cfg.costs.idleFuelGalPerDay)} gallons)`, `at the end of each day, if the truck has a driver`],
          [`Per diem`, `${fd(perDiem)} per day`, `for each driver, once the truck has sat a full day away from home`],
          [`Idle fee`, `${fd(cfg.costs.idleFeePerDay)} per day`, `when a truck you own hasn't been used for ${num(cfg.costs.idleFeeAfterDays)} days or more`],
          [`The weekly bills`, `rent or loan, insurance, office pay`, `the same as if it were running (${link("the-weekly-bill")})`],
        ],
        "The fuel keeps the cab warm or cool. The per diem feeds the driver.",
      ),
      p(`The weekly bills are the big part. When a truck sits for a week, you've paid for the week and earned nothing.`),

      h2("Why it sits"),
      p(`If your dispatcher runs the truck (${link("you-vs-your-dispatcher")}), the truck's card tells you why it isn't booking. The game checks these reasons in order, and the card shows the first one that's true:`),
      list([
        `<b>Nothing in reach.</b> There's no load for its trailer that your dispatcher would take within its empty miles today.`,
        `<b>Outside the home region.</b> The best load in reach ends too far from home for your standing orders.`,
        `<b>Under break-even.</b> The best load loses money even at the most its poster will pay.`,
        `<b>Under your floor.</b> The load makes money, but less than the margin your floor asks for.`,
        `<b>Bids losing.</b> Your dispatcher is bidding, but others are winning at lower rates.`,
      ]),
      p(`The card also tells you when a load in reach won't be ready until a later day, when the truck is being held for its driver's home time, and when loads in reach are being held for local carriers for a round.`),

      h2("What changes while it sits"),
      p(`The game doesn't leave a truck to sit forever on the same terms. The longer it goes without a load, the more your dispatcher will consider${lim.enabled ? "" : ", where your standing orders allow it"}:`),
      ...(reach.enabled
        ? [
            h3("It looks farther"),
            p(`Your dispatcher looks for pickups as far away as your empty-miles setting${capMi !== null ? `, up to ${mi(capMi)}` : ""}. Once a truck has gone ${num(des.idleHours)} hours without a load, that distance starts to grow. Each extra day adds your setting again, counted by the hour, until it reaches ${num(reach.capMult)} times your setting${capMi !== null ? `. It never goes past ${mi(capMi)}` : ""}.`),
            table(["The truck", "How far it looks"], dayRows, `This uses the empty-miles setting a new dispatcher starts with, ${mi(ownerMi)}.`),
          ]
        : []),
      h3("It asks less"),
      p(`Your floor asks for a margin over break-even. That margin shrinks while a truck sits. After ${num(des.idleHours)} hours without a load, it's gone, and the truck takes loads that just cover its costs. A driver who's been away from home a long time has the same effect: it starts after ${num(des.awayAfterDays)} days away and reaches its full strength ${num(des.awayDays)} days later. When the truck is at home, the margin only shrinks half as much.`),
      cashFloor
        ? p(`If you drive the truck yourself, it goes even further. After ${num(des.idleHours)} hours without a load, its floor drops to the load's cash cost, which leaves out your own pay and the week's insurance. It'll then take any load that adds cash, until it books one (${link("the-owners-limits", "The cash floor", "cash-floor")}).`)
        : "",
      bhOn
        ? p(`You can also turn on the <b>cheap way out</b> in your orders. Then, if a truck has nothing booked and nothing in reach pays its floor, it can take a load that's under the floor. It has to be a cheap load toward a market where the truck should wait less. The truck bids the load's ceiling at the round, and it never loses more than it would by driving there empty (${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")}).`)
        : p(`You can also turn on the <b>cheap way out</b> in your orders. Then, if a truck has been sitting, or its driver has been away from home a long time, it can go up to ${pct(lim.cheapOutShare)} under break-even. It only does that for a load into a busier market than the one it's in, where the next load should be easier to find.`),
      example({
        title: `A floor of break-even plus ${pct(plus)}`,
        lines: [
          { say: `Just delivered`, fig: signed(marginAt(0, false, false)) },
          { say: `Half a day with no load, away from home`, fig: signed(marginAt(des.idleHours / 2, false, false)) },
          { say: `A full day with no load, away from home`, fig: signed(marginAt(des.idleHours, false, false)) },
          { say: `A full day with no load, at home`, fig: signed(marginAt(des.idleHours, true, false)) },
          ...(bhOn ? [] : [{ say: `A full day away, cheap way out on, a load into a busier market`, fig: signed(marginAt(des.idleHours, false, true)) }]),
        ],
        note: `This is the least your dispatcher asks for over the load's break-even. It never goes below break-even without the cheap way out${cashFloor ? " or, for a truck you drive, the cash floor" : ""}.`,
      }),

      h2("The ways out"),
      p(`When a truck sits, its card gives you up to three ways out, each with its own button:`),
      steps([
        `<b>The load.</b> Book or bid on the best load in reach yourself. Your dispatcher's rules don't apply to loads you book.`,
        `<b>One change to your orders.</b> This is the change that would let the truck take that load. It might widen the home region, set the floor to break-even, allow the cheap way out, or raise the empty miles. It changes the rule for every truck, and the button says so.`,
        `<b>A run.</b> Drive empty to a market where loads pay this truck, either home or the best hub nearby. You'll see the empty miles, what the run costs and how many loads would pay from there.`,
      ]),
      p(`When a truck has gone a couple of days without a load, a card at the top of the Truck tab tells you so, with the same ways out.`),
      h3("Running empty"),
      p(`An empty run costs you fuel, tolls and time, and doesn't pay anything. It's worth it when the market at the other end is good enough that the next load makes up for the run. The Ways out card works that out for you. Besides home, it only offers hubs where at least one load pays the truck from there.`),
      p(lim.repositionPays
        ? `Your dispatcher won't run a truck empty to find a load unless you turn on the empty run in your orders. Then it only runs to a hub where a load pays the truck ${lim.emptyRun.paysShare >= 1 ? "with the cost of the run counted" : lim.emptyRun.paysShare > 0 ? "with part of the cost of the run counted" : "from there (the run's own miles aren't counted against that load)"}, and only when the run takes no more than ${pct(lim.emptyRun.cashShare ?? 1)} of your cash. It posts a notice before it goes.`
        : `Your dispatcher's empty moves follow your standing orders (${link("standing-orders")}).`),
      ...(openMap ? [p(`You can't send a truck empty to a city that isn't open yet (${link("the-map-opens-city-by-city")}).`)] : []),

      h2("Why some markets leave trucks sitting"),
      p(`Every hub has a ${term("reload-odds", "reload")} figure, which tells you how easily a truck finds its next load there. If you take a load into a market with poor reload odds, your truck may end up sitting. The break-even on the load card already counts that (${link("reload-odds")}).`),
      p(localFreightRuns(cfg)
        ? `In this world, each city's freight follows its own trucks. Shippers post more loads in a city when more trucks work there and fewer when trucks leave, a step at a time each day${working ? `. A truck counts by the loaded miles it ran over the last ${num(cfg.freight.workingTrucks.days)} days, so trucks that have been idle for weeks don't add much` : ""}. An idle truck also brings less freight the longer it sits. So don't count on a hub that's crowded with idle trucks to clear by itself (${link("the-map-opens-city-by-city")}).`
        : follow
        ? `In this world, freight follows the trucks. The game's shippers post more loads across the map when more trucks are working and fewer when trucks leave, a step at a time each day${working ? `. A truck counts by the loaded miles it ran over the last ${num(cfg.freight.workingTrucks.days)} days, so trucks that have been idle for weeks don't add much` : ""}. That works across the whole map, not one market at a time, so a hub that's crowded with idle trucks stays crowded until they move (${link("booms-and-busts")}).`
        : `Freight doesn't follow the trucks. A market posts whatever its shippers ship for the season and the cycle, no matter how many trucks are waiting there (${link("seasons")}).`),
      p(humansOnly
        ? `Every other truck waiting at a hub belongs to another player${cfg.population.humansOnly.standIns > 0 ? " (in a test world, some belong to the stand-ins)" : ""}. ${lim.repositionPays ? "Your dispatcher's empty run takes them into account. It picks the hub where paying loads most outnumber the idle trucks already there, and it counts the distance too. " : ""}The Ways out card counts only the loads that pay, not the trucks waiting for them. So a hub that's crowded with idle trucks isn't as good as its count makes it look.`
        : `Other carriers' trucks are waiting at the same hubs. ${lim.repositionPays ? "Your dispatcher's empty run takes them into account. It picks the hub where paying loads most outnumber the idle trucks already there, and it counts the distance too. " : ""}The Ways out card counts only the loads that pay, not the trucks waiting for them. So a hub that's crowded with idle trucks isn't as good as its count makes it look.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "an idle truck's card › why it sits" }, [
        p(`You'll see the reason in a sentence, along with the best load in reach, how far your dispatcher is looking now, and what sitting costs you a day.`),
      ]),
      inLanes({ screen: "Truck tab", control: "Ways out" }, [
        p(`This lists the runs you can make, home or to nearby hubs. Each one shows its empty miles, what it takes from your cash, how long it takes, and the loads that pay from there. Press <b>Run home now, then keep working</b> or <b>Send to</b> a hub. Either one asks you to confirm first.`),
      ]),
      inLanes({ screen: "Truck tab", control: "Your dispatcher › empty miles, floor, home region, More rules" }, [
        p(`These are the rules that decide when a truck sits (${link("standing-orders")}).`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Read the reason first.</b> "Nothing in reach" and "under your floor" need different fixes.`,
        `<b>Decide on day one, not day four.</b> The weekly bills don't wait.`,
        `<b>Book loads to places where the truck will be wanted next.</b> A good load into a dead market can cost you more than a modest load into a busy one.`,
        `<b>Be honest about your rules.</b> If your home region and your floor leave trucks sitting every week, they're costing you more than they're saving you.`,
      ]),
      h2("Common mistakes"),
      list([
        `Waiting for the perfect load. After a truck sits for three days, it needs a far better load just to catch up.`,
        `Running empty to a hub that looked busy last week.`,
        `Turning on the cheap way out and forgetting that it's on for every truck.`,
        `Driving empty out of a slow town when a cheap load is going the same way (${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")}).`,
      ]),
      julia(`A truck sitting in a yard is the most expensive lawn ornament you'll ever own.`),
      h2("Read next"),
      list([
        `Before this: ${link("reefer-and-flatbed")}. In the real world: ${link("lanes-and-empty-miles")}.`,
        `After this: ${link("cargo-theft-today")}.`,
        `Related: ${link("the-dispatcher-at-work")}, ${link("reload-odds")}, ${link("reading-the-market")}, ${link("break-even")}.`,
      ]),
    ],
  });
};
