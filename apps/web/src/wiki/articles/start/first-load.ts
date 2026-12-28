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
    summary: "The whole walkthrough from start to finish: you start with an empty truck at home, then choose a load, book it, haul it, deliver it, get paid and find the next one.",
    level: "game",
    body: [
      p(`Your first load is the whole game in miniature. You find it, take it, watch it roll, get paid for it and look for the next one. Julia walks you through every step, and the rest of the game stays closed until you've booked that first load or bid on it. This page follows the same steps and explains what each screen shows and why.`),
      fromZero(
        [
          p(`Here's how a real load works. A shipper has goods to move and posts the job. A carrier (a trucking company) agrees on a price and sends a truck. The truck drives empty to the pickup (that's called ${term("deadhead")}), loads at the shipper's dock, drives to the receiver, unloads and gets a signature to prove the load arrived. Then somebody gets paid, and the truck needs another load from wherever it is now.`),
          p(`That last part surprises new players. A load ends a long way from where it started, and the truck has to find its next job from there.`),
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
      p(`Once you've chosen your home and named the company (${link("home-hub", "Choosing your home")}), Julia greets you there and goes over what you have. You've got one leased Workhorse and a dry van (a plain box trailer), you're the driver, and the lessor (the company that owns the truck) keeps ${pct(share)} of the pay. Her button, <b>Show me the board</b>, opens the Loads tab.`),
      p(`On the Truck tab your truck's card says <b>Waiting at</b> your home city. That means it doesn't have a load. A truck that's waiting doesn't earn anything and still costs you money, so your first job is to give it something to do.`),
      p(`Your dispatcher is the set of rules that bids for your trucks while you're away. It's ${cfg.guard.dispatcherDefaultOn ? "on" : "off"} for now. The first load is your call, so you learn what a good one looks like before a rule picks one for you.`),
      h2("2. Read the board"),
      p(`The board lists every open load for a dry van within reach of your truck, with ${w.enabled ? "the pickups that close soonest" : "the nearest ones"} first. Each card is one load:`),
      list([
        `<b>The big figure</b> is your profit at the posted price, in FD, after fuel, tolls, the lessor's share${fee > 0 ? ", the settlement fee" : ""} and the empty miles. <b>Green makes money. Red loses money</b>, no matter how good the rate looks.`,
        `Next to it, you'll see where the load picks up, where it delivers, the loaded miles, the empty miles to the pickup and the rate per mile.`,
        `The strip under it shows the trip to scale, along with when to pick up and when to deliver. The dashes are the empty miles, and the solid line is the haul.`,
        `A gray label means you can't take the load yet, and it tells you why.`,
      ]),
      p(`${link("load-board", "The load board")} covers every part of the board in depth.`),
      julia(`Read the miles before the money. A high-paying load that starts four hundred miles away is often a bad load in a nice coat.`),
      h2("3. Open a load"),
      p(`Tap a green card near your truck. Its sheet opens with four parts:`),
      table(
        ["Part", "What it shows"],
        [
          ["Route", `When to pick up, when to deliver by, the loaded and empty miles, the driving time, and how easily the truck will find another load where it ends up.`],
          ["The money", `Book now, your ${term("break-even")}, your profit at Book now, <b>Usually clears near</b> (about what loads like it go for), and the ${term("ceiling")}.`],
          ["Shipper", `Who posted it, their on-time record, and how picky they are about which carriers they'll use (${link("vetting", "Vetting")}).`],
          ["More about this load", `The cargo and its value, tolls, any two-lane roads, and the season.`],
        ],
      ),
      h2("4. Take it: Book now or a bid"),
      p(`At the bottom of the sheet are two ways to take the load:`),
      list([
        `<b>${term("book-now", "Book now")}</b> takes it at the posted rate right now. The first tap opens a short row that tells you what will happen, and the button in that row books the load.`,
        `<b>${term("bid", "Bid")}</b> lets you name your own rate and wait for the next board round, at ${clock(r1)} or ${clock(r2)} game time. Nobody can see anyone else's bid, and at the round the best one wins. If you bid too high, you get to watch someone else haul it.`,
      ]),
      p(`For a first load, Book now is the simple choice. The load is yours right away, and you'll see the whole trip sooner. ${link("book-now", "Book now")} and ${link("bidding", "Bidding")} explain when it pays to wait.`),
      p(`As soon as a load is yours or your bid is in, Julia tells you, and Money and More open up.`),
      h2("5. Your dispatcher"),
      p(`Next, Julia points you at your dispatcher's card on the Truck tab. The dispatcher bids for every truck you don't handle yourself, and it follows your standing orders. They cover how far to run empty, how low to bid, when to book between rounds and when drivers go home. You can switch it on now or keep booking by hand while you learn. Either way, you can always book or bid yourself. ${link("standing-orders", "Standing orders")} explains every setting.`),
      h2("6. The truck rolls"),
      p(`Now comes the slow, realistic part. A ${mi(loaded)} load with ${mi(empty)} empty to the pickup goes roughly like this:`),
      steps([
        `<b>To the pickup:</b> the truck drives the empty miles at about ${num(hos.avgMph)} miles an hour on average.`,
        `<b>Loading:</b> this takes ${num(loadLo)} to ${num(loadHi)} minutes at the shipper's dock. Docks have opening hours, so a truck that gets there while the dock is closed waits for it to open.`,
        `<b>The haul:</b> you can drive ${hours(hos.drivingHoursPerDay)} a day at most. You take a ${num(hos.breakMinutes)}-minute break after ${hours(hos.breakAfterHours)} behind the wheel, and you rest for ${hours(hos.restHours)} before the next day's driving. This trip is about ${num(driveH, 1)} hours of driving, so that means ${restStops === 1 ? "one night's rest" : `${restStops} nights' rest`} on the way.`,
        `<b>Fuel:</b> the truck stops for fuel about every ${mi(cfg.fuel.stopEveryMi)}, so that's ${fuelStops === 1 ? "one stop" : `${fuelStops} stops`} on this trip.`,
        `<b>Unloading:</b> this takes ${num(unLo)} to ${num(unHi)} minutes at the receiver.`,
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
      p(`At night the truck has to park somewhere. A truck stop is safe, a rest area is free, and parking on the shoulder of the road gets you a ticket. The truck's card on the Truck tab tells you where it plans to sleep and shows an ETA that already includes the waiting.`),
      inLanes({ screen: "Truck tab", control: "the truck's card" }, [p(`While the truck is on the road, its card shows where it's coming from and going to, its ETA and whether it's on time. Tap Follow to keep the map on the truck. ${link("a-trip", "A trip")} explains every line of the card.`)]),
      h3("The deadline"),
      p(`Every load has a <b>Deliver by</b>. ${w.enabled ? `If you deliver late, you still get paid, but you lose ${pct(w.lateClaimShare)} of the pay to a ${term("claim")} and get a mark on your record. A load you take and never pick up is a no-show, and that costs more.` : "If you miss it, you'll have a claim to pay on the load."} ${link("delivery-windows", "Delivery windows")} covers all the times you need to know.`),
      h2("7. Paid"),
      p(`On the lessor's truck, you're paid the day you deliver. The lessor collects from the shipper and settles up with you right away. You get the pay minus the lessor's share${fee > 0 ? ", minus the settlement fee" : ""} and, until your deposit is full, minus the part that's held toward your own truck.`),
      example({
        title: `The example load, at the rate for a balanced market in a new world, ${perMile(rate)}`,
        lines: [
          { say: `Pay: ${mi(loaded)} loaded`, fig: fd(pay) },
          { say: `The lessor's share, ${pct(share)}`, fig: fd(lessorCut), op: "−" },
          ...(fee > 0 ? [{ say: `Settlement fee, ${pct(fee)}`, fig: fd(feeCut), op: "−" as const }] : []),
          { say: `Held toward your deposit, ${pct(lease.escrowShareOfPay)}`, fig: fd(hold), op: "−" },
        ],
        result: { say: "Lands in cash at delivery", fig: fd(lands), op: "=" },
        note: `You also paid for fuel along the way. With you driving, that's about ${gal(gallons)} at the base price of ${fd(cfg.fuel.baseFd, 2)} a gallon, or ${fd(fuel)}. Your own driving pay stays in the company, since you're the owner. Actual rates move with the market, and ${link("how-rates-are-set", "How rates are set")} explains why.`,
      }),
      inLanes({ screen: "Money", control: "the pay card" }, [p(`Every load you deliver gets a pay card. It shows what the load paid, everything that was taken out, and what you're owed and when. Open one after your first delivery. It's the best ten seconds of the week.`)]),
      h2("8. The reload"),
      p(`Your truck is now empty at the far end of the trip. Your next load starts from there, and every empty mile it takes to get to the pickup burns fuel and pays nothing. Here's what to do:`),
      list([
        `On the Loads tab, sort by <b>Nearest</b>, or set <b>Empty miles, max</b> in the filter.`,
        `Look for a load that ends somewhere with plenty of freight going out, so the load after it is easy to find too. The Route part of the load's sheet tells you how easily the truck will reload there.`,
        `You can bid on or book a truck's next load while it's still hauling the current one. You can go one load ahead, but never two.`,
      ]),
      julia(`The first load is the hardest one to pick. After that, it's only the second hardest.`, "proud"),
      h2("If you bid instead"),
      steps([
        `Set your rate on the bid rail (the slider on the load's sheet), anywhere from the low end up to the ceiling. Then press Bid and confirm it. You can bid under Book now. If Book now would make you money, the sheet tells you how much more you'd get by booking.`,
        `The sheet now shows your bid, which round will decide it and how long until then. It also has <b>Change bid</b> and <b>Withdraw</b>. Money and More open right away, because placing a bid counts.`,
        `At the round, you'll see the result: you won, you lost, or nobody took the load. If you lost, it names the carrier that won and tells you why. Until the round, anyone can still book the load at Book now, and then it's gone.`,
        `If you lose, the board offers the truck's next best load, or <b>Bid again</b>, which sorts loads by your profit at the rate they usually go for.`,
      ]),
      h2("When the road has other plans"),
      list([
        `<b>A breakdown</b> stops the truck for ${cfg.breakdowns.delayHours[0]} to ${cfg.breakdowns.delayHours[1]} hours. On the lessor's truck, the lessor pays for the repair. On your own truck, you do.${w.enabled ? " If the truck already has its next load booked and the delay could make it miss that pickup, the game asks if you want to keep the load or release it." : ""}`,
        `<b>A weigh station</b> can pull the truck in for an inspection. Carriers with a new authority get pulled in more often. If the truck is in good shape and the driver is rested, it's usually back on the road soon.`,
        `<b>A closed dock</b> means the truck has to wait for it to open. The ETA on the card already includes that.`,
      ]),
      p(`None of these is a disaster on a first load. Each one shows up in Today on the Truck tab, so you'll know what happened and why.`),
      h2("What this means for your decisions"),
      list([
        `Compare loads by profit, not by rate. The profit on the board already includes the empty miles and the lessor's share.`,
        `Time is part of the price. A load that pays a little less but ends where there's plenty of freight can earn you more over a week.`,
        `Deliver on time, every time, while you're new. Your record is how the market gets to know you.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Chasing the highest rate.</b> A load with a high rate that's a long way off can turn red once you count the empty miles.`,
        `<b>Bidding at the ceiling on a first load.</b> It rarely wins, and the truck sits while you wait for the round.`,
        `<b>Forgetting where the load ends.</b> A load into a slow market can leave your truck stuck there for days.`,
        `<b>Missing the pickup.</b> Booking a load and never picking it up is the most expensive mistake on the board.`,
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
