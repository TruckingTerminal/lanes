import { orLoads } from "../../../brokerrules.js";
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
    summary: "How every company begins, with one leased truck, a little money, a brand-new authority and you behind the wheel, and what your first few goals are, in order.",
    level: "game",
    body: [
      p(`Every company in LANES starts the same way: small. You get one leased truck with a dry van (a plain box trailer) behind it, a little money, a brand-new license to haul, and you behind the wheel. This page walks you through that start, what each piece costs and what to aim for in your first game week, so nothing on the first screens surprises you.`),
      fromZero(
        [
          p(`Most trucking companies in America are tiny. A lot of them are just one person and one truck. That person is an ${term("owner-operator")}, who owns the business and drives for it too. They find loads, haul them, send the paperwork and chase the money, often from the cab.`),
          p(`To haul freight for others across state lines, a company needs its own operating authority (a federal registration that says it's allowed to). The other way is to ${term("lease-on", "lease on")} to a carrier, which means signing its truck over to that carrier for a while and running under that carrier's authority. Brand-new authorities are watched closely, and many shippers and brokers won't give a load to a company that registered last week. That's not personal. New companies fail often, and freight is valuable.`),
        ],
        "The smallest trucking company there is",
      ),
      h2("What you start with"),
      table(
        ["What", "Figure", "What it means"],
        [
          ["Starting money", fd(grant), `${term("fd")}, Freight Dollars, the game's money.`],
          ["Operating authority", `−${fd(authority)}`, "Your license to haul. You pay for it on day one and renew it each game year."],
          ["Cash in hand", fd(inHand), "What you can spend on day one."],
          ["One truck", "Workhorse + dry van", `Leased from the ${term("lessor")}, who keeps ${pct(share)} of every load's pay.`],
          ["One driver", "You", "Your pay stays in the company, because you own it."],
          ["A home city", "Your pick", `One of the starter cities${cfg.freight.openMap?.enabled === true ? " the map has opened" : ""}. ${link("home-hub", "Choosing your home")} explains the choice.`],
        ],
        "This is the owner-operator start, which is the only one in the live world.",
      ),
      p(`A test world also lets you start as a small fleet with two used trucks of your own. ${link("worlds", "Live and test worlds")} explains the difference.`),
      h2("The lease", "the-lease"),
      p(`The truck isn't yours yet. It belongs to the lessor, a company that rents trucks to carriers. The deal is simple and a little expensive. Here's how it works:`),
      list([
        `<b>Its share.</b> ${pct(share)} of every load's pay goes to the lessor on the day you're paid for the load.`,
        `<b>Its repairs.</b> In return, the lessor pays for breakdowns and insures the truck, and the truck's condition stays the same no matter how far you drive. You still pay for fuel and for routine upkeep, which is charged by the mile.`,
        `<b>The ${term("minimum-rent", "minimum rent")}.</b> If a game week's shares come to less than ${pct(lease.weeklyShareOfValue, 1)} of what the lessor says the truck is worth (about ${fd(minRent)}), you pay the difference at the end of the week. You owe rent even if the truck never moves.`,
        `<b>The ${term("lease-deposit", "deposit")}.</b> The lessor also holds back ${pct(lease.escrowShareOfPay)} of each load's pay until it holds ${pct(lease.depositShare)} of what it says the truck is worth, about ${fd(deposit)}. It isn't a cost. It's still your money${lease.depositToPurchase ? `, and it counts toward the first truck you buy` : ""}.`,
      ]),
      example({
        title: `One day's load, paid on the lessor's truck`,
        lines: [
          { say: `${mi(dayMiles)} at the rate for a balanced market in a new world`, fig: fd(pay) },
          { say: `The lessor's share, ${pct(share)}`, fig: fd(lessorCut), op: "−" },
          ...(fee > 0 ? [{ say: `The ${term("settlement-fee", "settlement fee")}, ${pct(fee)}`, fig: fd(feeCut), op: "−" as const }] : []),
          { say: `Held toward the deposit, ${pct(lease.escrowShareOfPay)}`, fig: fd(hold), op: "−" },
        ],
        result: { say: "Lands in your cash on delivery", fig: fd(lands), op: "=" },
        note: `You pay for fuel out of that as the truck burns it. At this pace, the deposit is full after about ${loadsToDeposit} loads like this one. After that nothing more is held back, and you get that money too.`,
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
      p(`On the lessor's truck, you're paid the same day you deliver, because the lessor collects from the shipper. On your own truck, you send the invoice and wait to be paid. ${link("getting-paid", "Getting paid")} explains both.`),
      julia(`The lessor's share is one of the biggest things you pay, and it's the only one that ends the day you own a truck. Keep that in mind. I certainly do.`),
      h2("Your authority"),
      p(`The ${fd(authority)} on day one buys your operating authority. Without an active authority, a company can't book or bid on anything. Yours is brand-new, and the market knows it:`),
      list([
        `Brokers who check carriers at the <b>standard</b> level won't give you a load until your authority is ${days(v.standard.minAuthorityDays)} old${orLoads(cfg, "you")}.`,
        `The <b>strict</b> ones want your authority to be ${days(v.strict.minAuthorityDays)} old, and they want you to have delivered ${v.strict.minDelivered} loads.`,
        `Weigh stations pull in carriers with a new authority more often during its first ${days(auditDay)}. Around the end of that time, the regulator reviews your record for the first time.`,
      ]),
      p(`None of that has to stop you. Plenty of loads come from companies that don't check carriers at all. If you can't take a load yet, a gray label on its card tells you why. ${link("vetting", "Vetting")} and ${link("safety-record", "Your safety record")} have the details.`),
      h2("The first week, step by step"),
      p(`Julia walks you through it one step at a time, on a card under her name. Here are the steps and where each one happens:`),
      steps([
        `<b>Choose your home.</b> Tap a circled city, then Start here, then name the company. (${link("home-hub", "Choosing your home")}.)`,
        `<b>Book or bid your first load.</b> Until you do, you can only open the Truck and Loads tabs. Money, More and the rest open after that first load. (${link("first-load", "Your first load")}.)`,
        `<b>Set your dispatcher.</b> Once you've taken your first load by hand, your dispatcher can bid for you while you're away. ${cfg.guard.dispatcherDefaultOn ? "It starts out on." : "It stays off until you turn it on from the Truck tab."} (${link("standing-orders", "Standing orders")}.)`,
        `<b>Watch the truck roll.</b> You can drive ${hours(cfg.hos.drivingHoursPerDay)} a day, you stop for fuel about every ${mi(cfg.fuel.stopEveryMi)}, and docks have their own opening hours.`,
        `<b>Get paid,</b> then <b>reload</b>, which means finding your next load from wherever the last one left you.`,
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
      p(`In the live world, a game day goes by every ${hours(realDay)} of real time. Bids are decided twice a game day, at ${clock(r1)} and ${clock(r2)}. A week ends every seven game days, and that's when its rent and other bills are due. You don't need to watch it all. The walkthrough waits for you, and your dispatcher can take over once you turn it on.`),
      h3("Your first hour, in practice"),
      p(`Most new players do the same few things. They pick a home from Julia's three, keep her name for the company or type their own, open the board, read two or three loads, and book the greenest one near the truck. Then they watch the truck leave on the map, which is more satisfying than it has any right to be. If you do only that in your first hour, you've done it right.`),
      h2("What sitting still costs"),
      p(`A truck with nothing to do still costs money. The driver idles the engine, which burns about ${fd(idleFuel)} of fuel a day at the base price. You still owe the minimum rent, and the week's bills show up whether or not anything moved. That's why the walkthrough gets you a load first and leaves everything else for later.`),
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
        `<b>A cushion.</b> Keep enough cash to pay a few weeks of bills. The Money tab shows what goes out each week.`,
        `<b>Your own truck.</b> This is the big one. A new Workhorse with a dry van lists at ${fd(rig)}, but the Dealer's used lot sells worn ones for much less. Your lease deposit counts toward the price, and a purchase loan can cover most of the rest. The first-truck card on the Dealer shows you the cheapest truck in good shape and how much cash you need to sign for it. (${link("your-first-truck", "Your first truck")}.)`,
        `<b>Then more.</b> A second truck needs a second driver, and once you're past ${cfg.labor.owner.span} trucks you'll want a dispatcher too.`,
      ]),
      inLanes({ screen: "Truck tab", control: "Julia's card" }, [
        p(`Her card shows the step you're on, what to tap and why. You can read ahead. Steps with a check mark are done, and faded ones were skipped. You can read any of them again under More › Julia.`),
      ]),
      h2("What this means for your decisions"),
      list([
        `The lessor takes ${pct(share)} of every load you haul on its truck, so a load needs a bigger margin than it would on a truck you own. The profit you see on the board already takes that share out.`,
        `Because of the deposit, your cash grows more slowly than your profit for a while. That's normal, and you get the money back when you buy.`,
        `A new authority closes some doors at first. Take the loads you can get and haul every load you book, and those doors open one by one.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Waiting for the perfect first load.</b> A good one today beats a great one next week, because the truck costs money while you wait.`,
        `<b>Thinking the deposit is a loss.</b> It's still your money. The lessor is just holding it.`,
        `<b>Spending the cushion.</b> Fuel and the week's bills go out before all of your loads have paid. A company that hits zero has a hard time.`,
        `<b>Leaving the dispatcher off forever.</b> It's fine to bid by hand while you learn, but the clock runs while you sleep.`,
      ]),
      julia(`Small isn't the same as weak. A small company is cheap to run and quick to turn around. Enjoy it while it lasts.`, "proud"),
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
