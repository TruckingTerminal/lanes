import type { EconomyConfig } from "@lanes/config";
import { article, clock, days, enginePay, example, fd, flow, fromGuide, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, p, pct, stack, steps, table, term, timeline } from "../../kit.js";

/** G1: the owner-operator start, the grant, the authority, the lease and the first goals, as a new company meets them. */
export default (cfg: EconomyConfig) => {
  const grant = cfg.company.startingGrantFd;
  const authority = cfg.permits.carrierAuthorityFd;
  const inHand = grant - authority;
  const share = cfg.costs.npcLeaseShareOfGross;
  const fee = cfg.token.settlementFee?.enabled ? cfg.token.settlementFee.share : 0;
  const lease = cfg.freeEntry.leases.byValue;
  const rig = cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van;
  const starterValue = lease.starterValueShare * rig;
  const deposit = lease.depositShare * starterValue;
  const minRent = lease.weeklyShareOfValue * starterValue;
  const [r1, r2] = cfg.time.boardRoundHours;
  const realDay = cfg.time.realHoursPerGameDayLive;
  const dayMiles = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  // One example load: a day's driving at the base rate, paid on the lessor's truck at delivery.
  // What a day's load pays: an even market's reference in a new world, as the engine prices it (kit.ts enginePay).
  const pay = dayMiles * enginePay(cfg).board({ miles: dayMiles }).ref;
  const lessorCut = pay * share;
  const feeCut = pay * fee;
  const hold = Math.min(deposit, pay * lease.escrowShareOfPay);
  const lands = pay - lessorCut - feeCut - hold;
  const loadsToDeposit = Math.ceil(deposit / hold);
  const idleFuel = cfg.costs.idleFuelGalPerDay * cfg.fuel.baseFd;
  const v = cfg.fraud.vetting;
  const auditDay = cfg.safety.review.newEntrantDay;
  return article({
    id: "first-week",
    section: "start",
    title: "Your first week",
    summary: "How every company begins: one leased truck, a little money, a fresh authority, you driving, and the first few goals in order.",
    level: "game",
    body: [
      p(`Every company in LANES starts the same way: small. One leased truck with a dry van behind it, a little money, a brand-new licence to haul, and you behind the wheel. This page walks through that start, what each piece costs, and what to aim for in your first game week, so nothing on the first screens comes as a surprise.`),
      fromZero(
        [
          p(`Most trucking companies in America are tiny. A great many are one person and one truck: an ${term("owner-operator")}, who owns the business and drives for it too. They find loads, haul them, send the paperwork and chase the money, often from the cab.`),
          p(`To haul freight for others across state lines, a company needs its own operating authority (a federal registration that says it may), unless it ${term("lease-on", "leases on")} to a carrier: it signs its truck over to that carrier for a time and runs under that carrier's authority. Brand-new authorities are watched closely, and many shippers and brokers won't hand a load to a company that registered last week. That's not personal. New companies fail often, and freight is valuable.`),
        ],
        "The smallest trucking company there is",
      ),
      h2("What you start with"),
      table(
        ["What", "Figure", "What it means"],
        [
          ["Starting money", fd(grant), `${term("fd")}, Freight Dollars, the game's money.`],
          ["Operating authority", `−${fd(authority)}`, "Your licence to haul, paid on day one and renewed each game year."],
          ["Cash in hand", fd(inHand), "What you can spend on day one."],
          ["One truck", "Workhorse + dry van", `Leased from the ${term("lessor")}, who keeps ${pct(share)} of every load's pay.`],
          ["One driver", "You", "Your pay stays in the company: you're the owner."],
          ["A home city", "Your pick", `One of the starter cities${cfg.freight.openMap?.enabled === true ? " the map has opened" : ""}. ${link("home-hub", "Choosing your home")} explains the choice.`],
        ],
        "The owner-operator start, the only start in the live world.",
      ),
      p(`A test world also offers a small-fleet start with two used trucks of your own; ${link("worlds", "Live and test worlds")} has the difference.`),
      h2("The lease", "the-lease"),
      p(`The truck isn't yours yet. It belongs to the lessor, a company that rents trucks to carriers. The deal is simple and a little expensive:`),
      list([
        `<b>Its share.</b> ${pct(share)} of every load's pay goes to the lessor, the day the load is paid.`,
        `<b>Its repairs.</b> In return the lessor pays for breakdowns and covers the truck on its own insurance, and its condition stays steady however far you drive. The routine upkeep by the mile is still yours, as the fuel is.`,
        `<b>The ${term("minimum-rent", "minimum rent")}.</b> If a game week's shares come to less than ${pct(lease.weeklyShareOfValue, 1)} of the lessor's value of the truck (about ${fd(minRent)}), you pay the difference when the week closes. A truck that sits still still owes rent.`,
        `<b>The ${term("lease-deposit", "deposit")}.</b> The lessor also holds back ${pct(lease.escrowShareOfPay)} of each load's pay until it holds ${pct(lease.depositShare)} of the lessor's value of the truck, about ${fd(deposit)}. It isn't a cost. It's your money, parked${lease.depositToPurchase ? `, and it counts toward your first truck of your own when you buy one` : ""}.`,
      ]),
      example({
        title: `One day's load, paid on the lessor's truck`,
        lines: [
          { say: `${mi(dayMiles)} at an even market's rate in a new world`, fig: fd(pay) },
          { say: `The lessor's share, ${pct(share)}`, fig: fd(lessorCut), op: "−" },
          ...(fee > 0 ? [{ say: `The ${term("settlement-fee", "settlement fee")}, ${pct(fee)}`, fig: fd(feeCut), op: "−" as const }] : []),
          { say: `Held toward the deposit, ${pct(lease.escrowShareOfPay)}`, fig: fd(hold), op: "−" },
        ],
        result: { say: "Lands in your cash on delivery", fig: fd(lands), op: "=" },
        note: `Fuel comes out of that as the truck burns it. At this pace the deposit fills after about ${loadsToDeposit} loads like this one; after that, the hold stops and the whole of what's left lands.`,
      }),
      stack(
        [
          { label: "The lessor's share", value: lessorCut, tone: "plain" },
          ...(fee > 0 ? [{ label: "Settlement fee", value: feeCut, tone: "warn" as const }] : []),
          { label: "Held toward your deposit", value: hold, tone: "sun" },
          { label: "Lands in cash", value: lands, tone: "good" },
        ],
        { unit: (x) => fd(x), caption: `Where ${fd(pay)} of pay goes on the lessor's truck.` },
      ),
      p(`On the lessor's truck you're paid the same day you deliver, because the lessor collects from the shipper itself. On a truck of your own you'll send the invoice and wait for it; ${link("getting-paid", "Getting paid")} explains both.`),
      julia(`The lessor's share is one of the biggest things you pay, and the only one that ends the day you own a truck. Keep that in mind; I certainly do.`),
      h2("Your authority"),
      p(`The ${fd(authority)} on day one buys your operating authority. Without an active authority a company can't book or bid on anything. It's new, and the market knows it:`),
      list([
        `Brokers who vet at the <b>standard</b> level won't load you until your authority is ${days(v.standard.minAuthorityDays)} old.`,
        `The <b>strict</b> ones want ${days(v.strict.minAuthorityDays)} and ${v.strict.minDelivered} loads delivered.`,
        `Weigh stations wave new authorities in more often during their first ${days(auditDay)}, and around then the regulator reviews your record for the first time.`,
      ]),
      p(`None of that stops you: plenty of loads come from posters who vet nobody, and a load you can't take yet says why in a grey label on its card. ${link("vetting", "Vetting")} and ${link("safety-record", "Your safety record")} have the details.`),
      h2("The first week, step by step"),
      p(`Julia walks you through it, one step at a time, on a card under her name. Here is the road she takes, with where each step happens:`),
      steps([
        `<b>Choose your home.</b> Tap a ringed city, then Start here, then name the company. (${link("home-hub", "Choosing your home")}.)`,
        `<b>Book or bid your first load.</b> Until you do, only the Truck and Loads tabs open; Money, More and the rest wait for that first load. (${link("first-load", "Your first load")}.)`,
        `<b>Set your dispatcher.</b> After your first load by hand, your dispatcher can bid for you while you're away. ${cfg.guard.dispatcherDefaultOn ? "It starts on." : "It stays off until you switch it on, on the Truck tab."} (${link("standing-orders", "Standing orders")}.)`,
        `<b>Watch the truck roll.</b> ${hours(cfg.hos.drivingHoursPerDay)} of driving a day, a fuel stop about every ${mi(cfg.fuel.stopEveryMi)}, and docks that keep their own hours.`,
        `<b>Get paid,</b> then <b>reload</b>: the next load from wherever the last one left you.`,
        `<b>Read the week's costs</b> on Money, and keep a cushion.`,
      ]),
      timeline(
        [
          { at: 0, label: "Home chosen" },
          { at: 0.5, label: "First load booked", tone: "accent" },
          { at: 2, label: "Delivered and paid", tone: "good" },
          { at: 2.5, label: "The reload" },
          { at: 7, label: "Week closes", tone: "sun" },
        ],
        { from: 0, to: 7, unit: (d) => `Day ${d}`, caption: "A typical first week. Your loads set the real dates." },
      ),
      h3("The clock doesn't wait"),
      p(`In the live world a game day passes every ${hours(realDay)} of real time. Bids are settled twice a game day, at ${clock(r1)} and ${clock(r2)}. A week closes, and its rent and other bills come due, every seven game days. You don't need to watch it all: the walkthrough waits for you, and your dispatcher can take over once it's on.`),
      h3("Your first hour, in practice"),
      p(`Most new players do the same few things: pick a home from Julia's three, keep her name for the company or type their own, open the board, read two or three loads, and book the greenest one near the truck. Then they watch the truck leave on the map, which is more satisfying than it has any right to be. If you do only that in your first hour, you've done it right.`),
      h2("What sitting still costs"),
      p(`A truck with nothing to do still costs money. Its driver idles the engine (about ${fd(idleFuel)} of fuel a day at the base price), the minimum rent keeps counting, and the week's bills arrive whether or not anything moved. That is why the walkthrough puts a load first and everything else after it.`),
      flow(
        [
          { label: "Idle truck", sub: "no load", tone: "warn" },
          { label: "Costs anyway", sub: "fuel, rent", via: "a day passes", tone: "bad" },
          { label: "Book a load", sub: "the fix", via: "you act", tone: "good" },
        ],
        { caption: "The first lesson of trucking, in three boxes." },
      ),
      h2("Your first goals"),
      list([
        `<b>A load a day, roughly.</b> Your first few loads teach you the board. Look for the green figures near your truck.`,
        `<b>A cushion.</b> Keep enough cash for a few weeks of bills. Money shows what's going out each week.`,
        `<b>Your own truck.</b> The big one. A new Workhorse with a dry van lists at ${fd(rig)}, but the used lot on the Dealer sells worn ones for much less, your lease deposit counts toward it, and a purchase loan can cover most of the rest. The first-truck card on the Dealer names the cheapest sound truck and the cash it takes to sign. (${link("your-first-truck", "Your first truck")}.)`,
        `<b>Then more.</b> A second truck needs a second driver; past ${cfg.labor.owner.span} trucks you'll want a dispatcher too.`,
      ]),
      inLanes({ screen: "Truck tab", control: "Julia's card" }, [
        p(`Her card shows the step you're on, what to tap and why. You may read ahead; ticked steps are done, faded ones skipped, and any can be read again under More › Julia.`),
      ]),
      h2("What this means for your decisions"),
      list([
        `Every load on the lessor's truck shares ${pct(share)} with the lessor, so a load needs a wider margin than it would on a truck you own. The board's figures already count that share.`,
        `The deposit hold makes your cash grow slower than your profit for a while. That's expected, and the money comes back when you buy.`,
        `A new authority shuts some doors for a few weeks. Take what's open, deliver it on time, and the doors open on their own.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Waiting for the perfect first load.</b> A good one today beats a great one next week; the truck costs money while you wait.`,
        `<b>Reading the deposit hold as a loss.</b> It's yours, held.`,
        `<b>Spending the cushion.</b> Fuel and the week's bills go out before every load pays. A company that hits zero has a hard time.`,
        `<b>Leaving the dispatcher off forever.</b> It's fine to bid by hand while you learn, but the clock runs while you sleep.`,
      ]),
      julia(`Small is not the same as weak. Small is cheap to run and quick to turn. Enjoy it while it lasts.`, "proud"),
      h2("Read next"),
      list([
        `Before: ${link("who-moves-freight", "Who moves freight")}, if trucking is new to you.`,
        `Next: ${link("worlds", "The live world and test worlds")}, ${link("the-screen", "The screen")}, ${link("home-hub", "Choosing your home")} and ${link("first-load", "Your first load")}.`,
        `Later: ${link("leasing", "Leasing")} and ${link("your-first-truck", "Your first truck")}.`,
      ]),
      h2("How the Guide puts it"),
      fromGuide(cfg, "start").html,
    ],
  });
};
