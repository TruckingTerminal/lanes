import type { EconomyConfig } from "@lanes/config";
import { article, clock, enginePay, example, fd, flow, fromZero, gal, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, perMile, steps, table, term, timeline } from "../../kit.js";

/** G5: the walkthrough's path from an empty truck to a first load delivered, paid and followed by the reload. */
export default (cfg: EconomyConfig) => {
  const [r1, r2] = cfg.time.boardRoundHours;
  const hos = cfg.hos;
  const share = cfg.costs.npcLeaseShareOfGross;
  const fee = cfg.token.settlementFee?.enabled ? cfg.token.settlementFee.share : 0;
  const lease = cfg.freeEntry.leases.byValue;
  // The example load: a day's driving loaded, with a short run empty to the pickup (the board's usual reload run).
  const loaded = hos.drivingHoursPerDay * hos.avgMph;
  const empty = cfg.board.reloadDeadheadMi;
  const driveH = (loaded + empty) / hos.avgMph;
  const restStops = Math.max(0, Math.ceil(driveH / hos.drivingHoursPerDay) - 1);
  const [loadLo, loadHi] = cfg.dwell.loadMinutes;
  const [unLo, unHi] = cfg.dwell.unloadMinutes;
  // What it pays: an even market's reference in a new world, as the engine prices it (kit.ts enginePay).
  const rate = enginePay(cfg).board({ miles: loaded }).ref;
  const pay = loaded * rate;
  const lessorCut = pay * share;
  const feeCut = pay * fee;
  const hold = pay * lease.escrowShareOfPay;
  const lands = pay - lessorCut - feeCut - hold;
  // Fuel, as the trip burns it: loaded miles burn more than empty ones; the lessor's truck at its steady condition, and you
  // at the wheel, a new owner's driving skill (wear.ts effectiveMpg: the mpg range around a typical driver's 0.5).
  const ops = cfg.equipmentOps;
  const mpg = cfg.tractors.workhorse.mpg * (1 - cfg.wear.mpgLossWorn * (1 - cfg.wear.npcLeaseCondition)) * (1 + cfg.labor.driver.mpgRange * (cfg.labor.owner.humanSkill - 0.5));
  const gallons = (ops.enabled ? loaded * ops.loadedFuelMult + empty * ops.emptyFuelMult : loaded + empty) / mpg;
  const fuel = gallons * cfg.fuel.baseFd;
  const fuelStops = Math.floor((loaded + empty) / cfg.fuel.stopEveryMi);
  const w = cfg.windows;
  return article({
    id: "first-load",
    section: "start",
    title: "Your first load",
    summary: "The walkthrough's road, end to end: from an empty truck at home to a load chosen, booked, hauled, delivered, paid, and the next one found.",
    level: "game",
    body: [
      p(`Your first load is the game in miniature. You find it, take it, watch it roll, get paid for it and look for the next. Julia walks you through every step, and nothing else opens until the first one is done. This page follows the same road, with what each screen shows and why.`),
      fromZero(
        [
          p(`A real load's life goes like this. A shipper has goods to move and posts the job. A carrier agrees a price and sends a truck. The truck drives empty to the pickup (that's ${term("deadhead")}), loads at the shipper's dock, drives to the receiver, unloads and gets a signature that it arrived. Then somebody gets paid, and the truck needs another load from wherever it is now.`),
          p(`That last part catches newcomers: a load ends far from where it began, and the truck has to find work from there.`),
        ],
        "A load from start to finish",
      ),
      flow(
        [
          { label: "Find", sub: "the board" },
          { label: "Take", sub: "Book now or bid", via: "choose", tone: "accent" },
          { label: "Haul", sub: "pickup to delivery", via: "drive" },
          { label: "Paid", tone: "good", via: "deliver" },
          { label: "Reload", sub: "the next one", via: "repeat" },
        ],
        { caption: "The loop the whole game runs on." },
      ),
      h2("1. Home, and an empty truck"),
      p(`Once you've chosen your home and named the company (${link("home-hub", "Choosing your home")}), Julia greets you there: one leased Workhorse, a dry van, you driving, and the lessor's ${pct(share)}. Her button, <b>Show me the board</b>, opens the Loads tab.`),
      p(`On the Truck tab your truck's card says <b>Waiting at</b> your home city. That means no load. A waiting truck earns nothing and still costs money, so the first job is to give it something to do.`),
      p(`Your dispatcher, the rules that bid for your trucks while you're away, is ${cfg.guard.dispatcherDefaultOn ? "on" : "off"} for now. The first load is your call, so you learn what a good one looks like before a rule picks one for you.`),
      h2("2. Read the board"),
      p(`The board lists every open load for a dry van within reach of your truck, ${w.enabled ? "the pickups closing soonest first" : "nearest first"}. Each card is one load:`),
      list([
        `<b>The big figure</b> is your profit at the posted price, in FD, after fuel, tolls, the lessor's share${fee > 0 ? ", the settlement fee" : ""} and the empty miles. <b>Green pays. Red loses money</b>, however handsome the rate looks.`,
        `Beside it: where it loads, where it delivers, the loaded miles, the empty miles to the pickup and the rate per mile.`,
        `The strip under it is the trip to scale: dashes for the empty miles, solid for the haul, with when to pick up and when to deliver.`,
        `A grey label means you can't take it yet, and says why.`,
      ]),
      p(`${link("load-board", "The load board")} covers every part of the board in depth.`),
      julia(`Read the miles before the money. A rich load that starts four hundred miles away is often a poor one in a nice coat.`),
      h2("3. Open a load"),
      p(`Tap a green card near your truck. Its sheet opens with four parts:`),
      table(
        ["Part", "What it shows"],
        [
          ["Route", `When to pick up and when to deliver by, loaded and empty miles, the driving time, and how easily the truck will reload where it ends up.`],
          ["The money", `Book now, your ${term("break-even")}, profit at Book now, what loads like it usually clear near, and the ${term("ceiling")}.`],
          ["Shipper", `Who posted it, their on-time record, and how strict they are about the carriers they load (${link("vetting", "Vetting")}).`],
          ["More about this load", `The cargo and its value, tolls, any two-lane roads, and the season.`],
        ],
      ),
      h2("4. Take it: Book now or a bid"),
      p(`At the bottom of the sheet are two ways to take the load:`),
      list([
        `<b>${term("book-now", "Book now")}</b> takes it at the posted rate, this minute. The first tap opens a short row with what will happen; the row's button books it.`,
        `<b>${term("bid", "Bid")}</b> names your own rate and waits for the next board round, at ${clock(r1)} or ${clock(r2)} game time. Every bid is sealed; at the round the best one wins. Bid too high and you watch someone else haul it.`,
      ]),
      p(`For a first load, Book now is the simple choice: it's yours at once, and you'll see the whole trip sooner. ${link("book-now", "Book now")} and ${link("bidding", "Bidding")} explain when waiting pays.`),
      p(`The moment a load is yours, or your bid is in, Julia says so, and Money and More open.`),
      h2("5. Your dispatcher"),
      p(`Next, Julia points you at your dispatcher's card on the Truck tab. Its standing orders bid for every truck you don't handle yourself: how far to run empty, how low to go, when to book between rounds, when drivers go home. You can switch it on now or keep booking by hand while you learn; either way you can always book or bid yourself. ${link("standing-orders", "Standing orders")} has every field.`),
      h2("6. The truck rolls"),
      p(`Now the slow part, and the realistic one. A load of ${mi(loaded)} with ${mi(empty)} empty to the pickup goes roughly like this:`),
      steps([
        `<b>To the pickup:</b> the empty miles, at about ${num(hos.avgMph)} miles an hour on average.`,
        `<b>Loading:</b> ${num(loadLo)} to ${num(loadHi)} minutes at the shipper's dock. Docks keep their own hours: a truck that arrives at a closed dock waits for it to open.`,
        `<b>The haul:</b> ${hours(hos.drivingHoursPerDay)} of driving a day at most, a ${num(hos.breakMinutes)}-minute break after ${hours(hos.breakAfterHours)} at the wheel, and ${hours(hos.restHours)} of rest before the next day's driving. About ${num(driveH, 1)} hours of driving here means ${restStops === 1 ? "one night's rest" : `${restStops} nights' rest`} on the way.`,
        `<b>Fuel:</b> a stop about every ${mi(cfg.fuel.stopEveryMi)}, so ${fuelStops === 1 ? "one stop" : `${fuelStops} stops`} on this trip.`,
        `<b>Unloading:</b> ${num(unLo)} to ${num(unHi)} minutes at the receiver.`,
      ]),
      timeline(
        [
          { at: 0, label: "Booked" },
          { at: empty / hos.avgMph, label: "At the pickup" },
          { at: empty / hos.avgMph + loadHi / 60, label: "Loaded", tone: "accent" },
          { at: empty / hos.avgMph + loadHi / 60 + hos.drivingHoursPerDay - empty / hos.avgMph, label: "Night's rest", tone: "sun" },
          { at: driveH + loadHi / 60 + restStops * hos.restHours + unHi / 60, label: "Delivered", tone: "good" },
        ],
        { from: 0, to: driveH + loadHi / 60 + restStops * hos.restHours + unHi / 60, unit: (h) => hours(h), caption: "The example trip in hours from booking, at the longest dock times. Breaks, fuel stops and waits at closed docks add to it." },
      ),
      p(`At night the truck has to stop somewhere: a truck stop is safe, a rest area is free, and the shoulder of the road gets a ticket. The rolling card on the Truck tab says where it plans to sleep and shows an ETA that already counts the waits.`),
      inLanes({ screen: "Truck tab", control: "the truck's card" }, [p(`While it's on the road, the card shows the lane, the ETA and whether it's on time. Follow puts the map on the truck. ${link("a-trip", "A trip")} explains every line of the card.`)]),
      h3("The deadline"),
      p(`Every load has a <b>Deliver by</b>. ${w.enabled ? `Delivered late, it's still paid, but it carries a ${term("claim")} (${pct(w.lateClaimShare)} of its pay) and a mark on your record. A load you take and never pick up is a no-show, which costs more.` : "Miss it and the load carries a claim."} ${link("delivery-windows", "Delivery windows")} has the whole set of times.`),
      h2("7. Paid"),
      p(`On the lessor's truck you're paid the day you deliver: the lessor collects from the shipper and settles with you at once. What lands is the pay less the lessor's share${fee > 0 ? ", the settlement fee" : ""} and, until your deposit is whole, the part held toward your own truck.`),
      example({
        title: `The example load, at an even market's rate in a new world, ${perMile(rate)}`,
        lines: [
          { say: `Pay: ${mi(loaded)} loaded`, fig: fd(pay) },
          { say: `The lessor's share, ${pct(share)}`, fig: fd(lessorCut), op: "−" },
          ...(fee > 0 ? [{ say: `Settlement fee, ${pct(fee)}`, fig: fd(feeCut), op: "−" as const }] : []),
          { say: `Held toward your deposit, ${pct(lease.escrowShareOfPay)}`, fig: fd(hold), op: "−" },
        ],
        result: { say: "Lands in cash at delivery", fig: fd(lands), op: "=" },
        note: `Fuel went out along the way: about ${gal(gallons)} with you at the wheel, at the base price of ${fd(cfg.fuel.baseFd, 2)} a gallon, ${fd(fuel)}. Your own driving pay stays in the company, since you're the owner. Real rates move with the market; ${link("how-rates-are-set", "How rates are set")} explains why.`,
      }),
      inLanes({ screen: "Money", control: "the pay card" }, [p(`Each delivered load has a pay card: what it paid, each thing taken from it, and what's owed to you and when. Open one after your first delivery; it's the best ten seconds of the week.`)]),
      h2("8. The reload"),
      p(`Your truck is now empty at the far end of the trip. The next load starts from there, and every mile it drives empty to reach it costs fuel and pays nothing. So:`),
      list([
        `On the Loads tab, sort by <b>Nearest</b>, or set <b>Empty miles, max</b> in the filter.`,
        `Prefer a load that ends somewhere with plenty of freight leaving, so the load after this one is easy too. The sheet's Route part says how the truck reloads there.`,
        `You can bid or book a truck's next load while it's still on the current one: one load ahead, never two.`,
      ]),
      julia(`The first load is the hardest one to pick. After that, it's only the second hardest.`, "proud"),
      h2("If you bid instead"),
      steps([
        `Set your rate on the bid rail, anywhere from its low end up to the ceiling, and press Bid; you confirm it first. A bid under Book now is allowed; when Book now pays, the sheet says how much more booking gives.`,
        `The sheet now shows your bid, the round it clears at and how long until then, with <b>Change bid</b> and <b>Withdraw</b>. Money and More open at once: a bid in counts.`,
        `At the round you'll see the result: won, nobody took it, or lost to a named carrier with the reason. Meanwhile anyone may book the load at Book now, and then it's gone.`,
        `If it's lost, the board offers the truck's next best load, or <b>Bid again</b>, sorted by where loads like it clear.`,
      ]),
      h2("When the road has other plans"),
      list([
        `<b>A breakdown</b> stops the truck for some hours, ${cfg.breakdowns.delayHours[0]} to ${cfg.breakdowns.delayHours[1]} of them. On the lessor's truck the lessor pays the repair; on your own truck, you do.${w.enabled ? " If the truck already has its next load booked and the delay puts that pickup at risk, you're asked whether to keep it or release it." : ""}`,
        `<b>A weigh station</b> may pull the truck in for an inspection. New authorities get pulled in more often. A sound truck with a rested driver usually rolls on.`,
        `<b>A closed dock</b> means waiting for it to open; the ETA on the card already counts that.`,
      ]),
      p(`None of these is a disaster on a first load. Each one shows in Today on the Truck tab, so you'll know what happened and why.`),
      h2("What this means for your decisions"),
      list([
        `Profit, not rate, is the figure to sort by in your head. The board already counts the empty miles and the lessor's share.`,
        `Time is part of the price. A load that pays a little less but ends where freight is plentiful can earn more over a week.`,
        `Deliver on time, every time, while you're new. Your record is how the market gets to know you.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Chasing the highest rate.</b> A high rate a long way off can be red once the empty miles are counted.`,
        `<b>Bidding at the ceiling on a first load.</b> It rarely wins, and the truck sits while you wait for the round.`,
        `<b>Forgetting where the load ends.</b> A load into a quiet market can strand the truck for days.`,
        `<b>Missing the pickup.</b> A booked load the truck never picks up is the costliest mistake on the board.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("first-week", "Your first week")} and ${link("home-hub", "Choosing your home")}.`,
        `Next: ${link("load-board", "The load board")}, ${link("book-now", "Book now")}, ${link("bidding", "Bidding")} and ${link("break-even", "Break-even")}.`,
        `Then: ${link("reload-odds", "Reload odds")} and ${link("getting-paid", "Getting paid")}.`,
      ]),
    ],
  });
};
