import type { EconomyConfig } from "@lanes/config";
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
    summary: "Why a truck stands idle with no load, what that costs each day, and the ways to get it moving again.",
    level: "game",
    body: [
      p(`Sooner or later a truck delivers somewhere and nothing that pays takes it on. It sits. That's normal in trucking; what matters is knowing why, and what to do about it before the days add up.`),
      fromZero(
        [
          p(`A truck earns only when it moves freight. After a delivery it needs a next load from where it stands, or within a short ${term("deadhead")} of it. Some places ship out far more than they take in, and a truck reloads there in hours. Others mostly receive, and a truck can wait days, or give up and drive empty to a better market.`),
          p(`Dispatchers call that a choice between waiting, taking a cheap load out, and running empty. Each costs something. The trick is to pick the cheapest of the three, and to pick it early.`),
        ],
        "Sitting, from zero",
      ),

      h2("What sitting costs"),
      p(`A truck with no load still costs money every day:`),
      table(
        ["What", "How much", "When"],
        [
          [`Idle fuel`, `${fd(idleFuelFd)} a day at the base price (${num(cfg.costs.idleFuelGalPerDay)} gallons)`, `each day's end, a truck with a driver`],
          [`Per diem`, `${fd(perDiem)} a day`, `for each driver, once the truck has sat a full day away from home`],
          [`Idle fee`, `${fd(cfg.costs.idleFeePerDay)} a day`, `an owned truck unused ${num(cfg.costs.idleFeeAfterDays)} days or more`],
          [`The weekly bills`, `rent or loan, insurance, the office's pay`, `the same as if it were running (${link("the-weekly-bill")})`],
        ],
        "The fuel keeps the cab warm or cool; the per diem feeds the driver.",
      ),
      p(`The weekly bills are the heavy part. A truck that sits a week has paid for a week and earned nothing.`),

      h2("Why it sits"),
      p(`If your dispatcher runs the truck (${link("you-vs-your-dispatcher")}), the truck's card says why it isn't booking. The reasons come in this order, and the card names the first one that holds:`),
      list([
        `<b>Nothing in reach.</b> No load for its trailer that your dispatcher would take within its empty miles today.`,
        `<b>Outside the home region.</b> The best load in reach ends too far from home for your standing orders.`,
        `<b>Under break-even.</b> The best load loses money even at the most its poster will pay.`,
        `<b>Under your floor.</b> It pays, but less than the margin your floor asks for.`,
        `<b>Bids losing.</b> Your dispatcher is bidding, and others are winning at lower rates.`,
      ]),
      p(`The card also says when a load in reach is ready only on a later day, when the driver's home time holds the truck, and when loads in reach are held for local carriers for a round.`),

      h2("What changes while it sits"),
      p(`The game doesn't leave a truck to sit forever on the same terms. The longer it has no load, the more your dispatcher will consider${lim.enabled ? "" : ", where your standing orders allow it"}:`),
      ...(reach.enabled
        ? [
            h3("It looks farther"),
            p(`Your dispatcher looks for pickups as far as your empty-miles setting${capMi !== null ? `, at most ${mi(capMi)}` : ""}. Once a truck has had no load for ${num(des.idleHours)} hours, it adds your figure again for each further day, by the hour, up to ×${num(reach.capMult)} your figure${capMi !== null ? ` and never past ${mi(capMi)}` : ""}.`),
            table(["The truck", "How far it looks"], dayRows, `With the empty-miles setting a new dispatcher starts with, ${mi(ownerMi)}.`),
          ]
        : []),
      h3("It asks less"),
      p(`Your floor asks for a margin over break-even. As a truck sits, that margin shrinks: after ${num(des.idleHours)} hours with no load it's gone, and the truck takes loads that just cover its costs. A driver long from home counts the same way, from ${num(des.awayAfterDays)} days away, fully ${num(des.awayDays)} days later. At home it eases only half as far.`),
      cashFloor
        ? p(`A truck you drive yourself goes further: after ${num(des.idleHours)} hours with no load its floor drops to the load's cash cost, leaving out your own pay and the week's insurance, so it takes any load that adds cash, until it books (${link("the-owners-limits", "The cash floor", "cash-floor")}).`)
        : "",
      bhOn
        ? p(`With the <b>cheap way out</b> ticked in your orders, a truck with nothing booked may take a load under its floor when nothing in reach pays it: a cheap load toward a market where it should wait less, bidding the load's ceiling at the round, never losing more than driving there empty would (${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")}).`)
        : p(`With the <b>cheap way out</b> ticked in your orders, a truck that has sat, or whose driver is long from home, may go up to ${pct(lim.cheapOutShare)} under break-even, but only for a load into a busier market than the one it's in, where its next load should come easier.`),
      example({
        title: `A floor of break-even plus ${pct(plus)}`,
        lines: [
          { say: `Just delivered`, fig: signed(marginAt(0, false, false)) },
          { say: `Half a day with no load, away from home`, fig: signed(marginAt(des.idleHours / 2, false, false)) },
          { say: `A full day with no load, away from home`, fig: signed(marginAt(des.idleHours, false, false)) },
          { say: `A full day with no load, at home`, fig: signed(marginAt(des.idleHours, true, false)) },
          ...(bhOn ? [] : [{ say: `A full day away, cheap way out on, a load into a busier market`, fig: signed(marginAt(des.idleHours, false, true)) }]),
        ],
        note: `The figure is the least your dispatcher asks over the load's break-even. It never goes under break-even without the cheap way out${cashFloor ? " or, for a truck you drive, the cash floor" : ""}.`,
      }),

      h2("The ways out"),
      p(`When a truck sits, the card offers at most three ways out, each a button:`),
      steps([
        `<b>The load.</b> Book or bid on the best load in reach, yourself. Your own bookings pass none of your dispatcher's rules.`,
        `<b>One change to your orders.</b> The one that would let the truck take that load: widen the home region, set the floor to break-even, allow the cheap way out, or raise the empty miles. It changes the rule for every truck, and the button says so.`,
        `<b>A run.</b> Drive empty to a market where loads pay this truck: home, or the best hub nearby, with the empty miles, what the run costs and how many loads would pay from there.`,
      ]),
      p(`After a couple of days with no load, a card at the top of the Truck tab says so plainly, with the same ways out.`),
      h3("Running empty"),
      p(`An empty run costs its fuel, its tolls and its time, and pays nothing. It's worth it when the market at the other end is good enough that the next load pays back the run. The Ways out card counts that for you: besides home, it offers only hubs where at least one load pays the truck from there.`),
      p(lim.repositionPays
        ? `Your dispatcher won't run a truck empty to find a load unless you tick the empty run in your orders. Then it runs only to a hub where a load pays the truck ${lim.emptyRun.paysShare >= 1 ? "with the run counted" : lim.emptyRun.paysShare > 0 ? "with part of the run counted" : "from there (the run's own miles aren't counted against that load)"}, only when the run takes no more than ${pct(lim.emptyRun.cashShare ?? 1)} of your cash, and it posts a notice first.`
        : `Your dispatcher's empty moves follow your standing orders (${link("standing-orders")}).`),
      ...(openMap ? [p(`A city that isn't open yet takes no trucks: no empty run goes there (${link("the-map-opens-city-by-city")}).`)] : []),

      h2("Why some markets leave trucks sitting"),
      p(`Every hub has a ${term("reload-odds", "reload")} figure: how easily a truck finds its next load there. A load into a market with poor reload odds is a load that may leave the truck sitting, and its break-even on the load card counts that in (${link("reload-odds")}).`),
      p(follow
        ? `In this world the freight follows the trucks. The game's shippers post more loads across the map as more trucks are working, and fewer as they leave, a step at a time each day${working ? `; a truck counts by the loaded miles it ran over the last ${num(cfg.freight.workingTrucks.days)} days, so trucks that have stood idle for weeks add little` : ""}. It's the whole map that follows, not one market, so a hub crowded with idle trucks stays crowded until they move (${link("booms-and-busts")}).`
        : `Freight doesn't follow the trucks: a market posts what its shippers ship, by season and cycle, however many trucks wait there (${link("seasons")}).`),
      p(humansOnly
        ? `Every other truck waiting at a hub is another player's${cfg.population.humansOnly.standIns > 0 ? " (in a test world, some are the stand-ins')" : ""}. ${lim.repositionPays ? "Your dispatcher's empty run counts them: it picks the hub where the paying loads most outnumber the trucks already idle there, its distance counted too. " : ""}The Ways out count only the loads that pay, so a hub crowded with idle trucks is worth less than its count says.`
        : `Other carriers' trucks wait at the same hubs. ${lim.repositionPays ? "Your dispatcher's empty run counts them: it picks the hub where the paying loads most outnumber the trucks already idle there, its distance counted too. " : ""}The Ways out count only the loads that pay, so a hub crowded with idle trucks is worth less than its count says.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "an idle truck's card › why it sits" }, [
        p(`The reason in a sentence, with the best load in reach named, how far your dispatcher looks now, and what sitting costs a day.`),
      ]),
      inLanes({ screen: "Truck tab", control: "Ways out" }, [
        p(`The runs: home and the nearby hubs, each with its empty miles, what it takes from cash, the time, and the loads that pay from there. <b>Run home now, then keep working</b> or <b>Send to</b> a hub; each asks first.`),
      ]),
      inLanes({ screen: "Truck tab", control: "Your dispatcher › empty miles, floor, home region, More rules" }, [
        p(`Where the rules live that decide when a truck sits (${link("standing-orders")}).`),
      ]),

      h2("What it means for your decisions"),
      steps([
        `<b>Read the reason first.</b> "Nothing in reach" and "under your floor" need different fixes.`,
        `<b>Decide on day one, not day four.</b> The weekly bills don't wait.`,
        `<b>Book where the truck will be wanted next.</b> A good load into a dead market can cost more than a modest load into a busy one.`,
        `<b>Keep your rules honest.</b> A home region and floor that leave trucks sitting every week are costing more than they protect.`,
      ]),
      h2("Common mistakes"),
      list([
        `Waiting for the perfect load. A truck that sits three days needs a far better load to catch up.`,
        `Running empty to a hub that looked busy last week.`,
        `Ticking the cheap way out and forgetting it's on for every truck.`,
        `Driving empty out of a slow town past a cheap load going the same way (${link("headhauls-and-backhauls", "Headhauls, backhauls and the way out of a slow town")}).`,
      ]),
      julia(`A truck sitting in a yard is the most expensive lawn ornament you will ever own.`),
      h2("Read next"),
      list([
        `Before this: ${link("reefer-and-flatbed")}. In the real world: ${link("lanes-and-empty-miles")}.`,
        `After this: ${link("cargo-theft-today")}.`,
        `Related: ${link("the-dispatcher-at-work")}, ${link("reload-odds")}, ${link("reading-the-market")}, ${link("break-even")}.`,
      ]),
    ],
  });
};
