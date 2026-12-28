import type { EconomyConfig } from "@lanes/config";
import { lostFreightLifts } from "../../../rateset.js";
import { article, clock, days, example, fd, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, p, pct, steps, table, term, timeline } from "../../kit.js";

/** Z2. A load from the order to the payment, in the real world and in LANES. */
export default (cfg: EconomyConfig) => {
  const [r1, r2] = cfg.time.boardRoundHours;
  const win = cfg.windows;
  const lead = win.leadDays;
  const sameDay = lead[0]![2];
  const maxLead = lead[lead.length - 1]![1];
  const loadH = cfg.dwell.loadMinutes.map((m) => m / 60);
  const pay = cfg.token.payment;
  const terms = pay.termsDays;
  const fee = cfg.token.settlementFee?.enabled ? cfg.token.settlementFee.share : 0;
  const urgentDays = win.urgencyRounds / cfg.time.boardRoundHours.length;
  // The example: a load booked at the morning round, ready the next morning, a day and a half's drive.
  const MI = 800;
  const PAY = 2_400;
  const driveH = MI / cfg.hos.avgMph;
  const late = PAY * win.lateClaimShare;
  const noShow = PAY * win.noShowClaimShare;
  return article({
    id: "life-of-a-load",
    section: "from-zero",
    title: "The life of a load",
    summary: "A load from the shipper's order to the carrier's payment: tender, rate confirmation, bill of lading, delivery, proof and invoice, and how LANES runs each step.",
    level: "basics",
    body: [
      p(`A load lives a short, busy life. It's ordered, priced, promised to a truck, picked up, driven, delivered, signed for and paid. Each step has a piece of paper in the real world and a moment on the screen in LANES. Follow one load from start to finish and the rest of the game makes a lot more sense.`),
      fromZero(
        [
          p(`In the real world the papers matter because nobody trusts a handshake across a thousand miles. The shipper wants proof the goods left in good shape. The receiver wants proof of what arrived. The carrier wants proof it delivered, because that proof is what gets it paid.`),
        ],
        "Why there's paperwork",
      ),
      h2("The steps, in the real world"),
      steps([
        `<b>The order.</b> A customer orders goods from the ${term("shipper")}. The shipper now has freight to move.`,
        `<b>The ${term("tender")}.</b> The shipper offers the load to a carrier it has a deal with, or to a ${term("broker")}, at a price. Whoever gets the offer accepts it or passes.`,
        `<b>The ${term("rate-confirmation", "rate confirmation")}.</b> When a broker books a carrier, both sign a short sheet: the pickup, the delivery, the times and the pay. It's the load's contract.`,
        `<b>The pickup.</b> The truck arrives at the shipper's dock in its ${term("pickup-window", "pickup window")}, is loaded, and the driver signs the ${term("bill-of-lading", "bill of lading")}: the receipt for the goods and the terms they travel on. A seal often goes on the trailer doors.`,
        `<b>The haul.</b> The driver drives within the legal ${term("hours-of-service", "hours")}, stops when they run out, and keeps going the next day.`,
        `<b>The delivery.</b> The receiver unloads, checks the goods against the bill of lading and signs it. That signed copy is the ${term("proof-of-delivery", "proof of delivery")}.`,
        `<b>The ${term("invoice")}.</b> The carrier sends the bill with the proof attached. Then it waits for its money, often for weeks (${link("how-carriers-get-paid", "how carriers get paid")}).`,
      ]),
      h2("The steps, in LANES"),
      p(`LANES keeps the same steps and the same flow of money, and it does the paperwork for you. Here's that same load, the way the game tells it.`),
      h3("Posted"),
      p(`Shippers and brokers post loads on the board at each bidding round, at ${clock(r1)} and ${clock(r2)} game time. ${win.enabled ? `About ${pct(sameDay)} of loads are ready the day they're posted; the rest are posted a day or more ahead, up to ${days(maxLead)}. A load ready the same day pays ${pct(win.sameDayPremium - 1)} more.` : ""} Each load shows its pay, its <b>Book now</b> price and its times.`),
      h3("Booked"),
      p(`You take a load in one of two ways. <b>Book now</b> takes it right away at the posted price. A <b>bid</b> asks for more and waits for the next round, where sealed bids are scored and the best one wins (${link("bidding", "bidding")}). Either way, once a load is yours, that's the game's version of a rate confirmation: the pay, the times and your truck are set.`),
      ...(cfg.contracts && cfg.contracts.tenderHours ? [p(`A load on one of your contract lanes arrives as a <b>tender</b>, held for you for ${hours(cfg.contracts.tenderHours)} at the contract rate. Accept it or let it go (${link("contracts-and-tenders", "contracts and tenders")}).`)] : []),
      h3("Picked up"),
      p(`The truck drives empty to the shipper (that's ${term("deadhead")}), waits if the load isn't ready yet, and loads: ${hours(loadH[0]!)} to ${hours(loadH[1]!)} at the dock, on duty but not driving.${win.enabled ? ` It has to be there before the <b>Pick up by</b> time. That's ${hours(win.pickupHours.appointment)} after the load is ready at a shipper that takes appointments, and ${hours(win.pickupHours.firstCome)} after at a first-come dock.` : ""} The game signs the bill of lading for you.`),
      h3("On the road"),
      p(`The truck drives the real roads. When the driver's hours run out, it stops so they can sleep, then it keeps going. The Truck tab shows it moving, its hours left and when it should arrive.`),
      h3("Delivered"),
      p(`It unloads at the receiver${win.enabled && win.oneDeadline ? `. On time means the truck is there by the load's <b>Deliver by</b>, which is the only deadline the card shows` : ""}. The delivery itself counts as the proof of delivery. The game records it the moment unloading ends, along with whether it was on time${cfg.docks.lateFromArrival ? " (counted from when the truck reached the receiver, so a wait at its dock never makes a load late)" : ""}.`),
      h3("Paid"),
      p(`If you're driving the lessor's truck (the one you lease), you get paid right then.${pay.enabled ? ` If you own the truck, the shipper or broker pays ${days(terms)} later. The game sends the invoice for you, and you'll see it under Money until it's paid. You can choose to get paid sooner, for a fee (${link("getting-paid", "getting paid")}).` : ""}${fee > 0 ? ` A ${term("settlement-fee")} of ${pct(fee)} comes off a carrier's pay for each load.` : ""}`),
      table(
        ["Real-world paper", "What it proves", "In LANES"],
        [
          ["Tender", "The shipper offered you the load", "A contract tender, or the load on the board"],
          ["Rate confirmation", "The price and times you agreed", "The booking: the load is yours at a rate"],
          ["Bill of lading", "What left the shipper, and on what terms", "Loading at the pickup"],
          ["Proof of delivery", "What arrived, signed for", "The delivery, marked on time or late"],
          ["Invoice", "What you're owed", "The pay, or an invoice under Money that comes due"],
        ],
      ),
      h2("A load's week, start to finish"),
      timeline(
        [
          { at: 0, label: `Booked at ${clock(r1)}` },
          { at: 1, label: "Ready, picked up" },
          { at: 1 + driveH / 24 + 0.5, label: "Delivered", tone: "good" },
          ...(pay.enabled ? [{ at: 1 + driveH / 24 + 0.5 + terms, label: "Paid, on your own truck", tone: "sun" as const }] : []),
        ],
        { from: 0, to: pay.enabled ? 2 + driveH / 24 + terms : 3, unit: (d) => `Day ${Math.round(d)}`, caption: `An example: a load of ${mi(MI)}, posted a day ahead.` },
      ),
      h2("When a load goes wrong"),
      p(`Things go wrong in trucking every day: a breakdown, a missed appointment, a shipper whose freight isn't ready. In LANES, mistakes cost you, but the cost is fair. If you're late, don't show up or release the load, you pay a claim. It's a share of the load's pay${win.claimsOnBookNow === true ? ", or of its Book now price if you won the load with a lower bid you placed by hand" : ""}:`),
      ...(win.enabled
        ? [
            table(
              ["What happened", "The claim", "On a load paying " + fd(PAY)],
              [
                ["Delivered after Deliver by", pct(win.lateClaimShare), fd(late)],
                ["Not at the shipper when the pickup closes (a no-show)", pct(win.noShowClaimShare), fd(noShow)],
                ["Released before pickup, early", pct(win.cancelClaimShare.early), fd(PAY * win.cancelClaimShare.early)],
                [`Released in the last ${days(urgentDays)} before the pickup closes`, pct(win.cancelClaimShare.urgent), fd(PAY * win.cancelClaimShare.urgent)],
              ],
            ),
            p(`Each one goes on your record as well, and the market remembers it (${link("standing")}). If nobody books a load before its pickup window closes, the load is lost. Nobody hauls it, nobody gets paid, ${lostFreightLifts(cfg) ? "and the market where it was posted pays a little more next time, because it was short on trucks" : "and it stops counting. What the market pays next depends on the loads still waiting and the trucks free near the city"}.`),
          ]
        : []),
      h3("Spoiled freight"),
      p(`Cold freight has a second clock. If a perishable load arrives too long after its deadline, the receiver refuses it as spoiled. The carrier doesn't get paid at all, and it owes a cargo claim of ${pct(cfg.commodities.spoilClaimShare)} of what the goods are worth. The load's sheet says whether a commodity spoils and how long it keeps (${link("places-and-commodities", "places and commodities")}).`),
      h2("The next load, while this one rolls"),
      p(`Real dispatchers don't wait for a truck to empty before finding its next load; they line it up while the truck is still rolling, so it unloads and moves on. ${win.enabled ? `In LANES, a truck on a job can book its next load too, but only one ahead, never two. Booking ahead is a promise like any other. Releasing the load costs ${pct(win.cancelClaimShare.early)} of its pay, or ${pct(win.cancelClaimShare.urgent)} in the last ${days(urgentDays)} before its pickup closes.` : ""} The trick is to book the next load from where this one ends, at the time it really ends, not from where the truck is now. The load's sheet works that out for you when you pick a truck that's on a job.`),
      p(`And if nobody wants a load? Its poster waits, then gets nervous. ${win.enabled ? `Its Book now price goes up as its pickup window runs out. If nobody has taken it when the window closes, it's lost.` : `Each round it sits, its price goes up.`} If you wait, you might get a better price. But another carrier could take the load first, or it could expire with nobody on it.`),
      example({
        title: `The same ${fd(PAY)} load, two endings`,
        lines: [
          { say: "Delivered on time", fig: fd(PAY) },
          ...(win.enabled ? [{ say: `Delivered late: the pay, less a ${pct(win.lateClaimShare)} claim`, fig: fd(PAY - late) }] : []),
        ],
        note: `The truck costs you the same either way. Being late is a pure loss, and it leaves a mark on your record that costs you more later.`,
      }),
      inLanes({ screen: "Loads tab", control: "a load's sheet" }, [
        list([`<b>Ready</b>, <b>Pick up by</b> and <b>Deliver by</b>: the load's three times`, `<b>Book now</b> and the bid field: the two ways to take it`, `The shipper's and receiver's towns, and the route between`]),
        p(`Once it's yours, the Truck tab follows it to the end, and Money shows what it paid or what's still owed to you.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Read the times before the pay.</b> A load your truck can't reach before Pick up by is a no-show waiting to happen.`,
        `<b>A booking is a promise.</b> Releasing a load costs a claim, and it costs more as the pickup time gets closer.`,
        `<b>Cash and pay aren't the same thing.</b> When you own the truck, the pay is real, but it arrives weeks after the costs.`,
      ]),
      h2("Common mistakes"),
      list([
        `Booking two loads a truck can't both make. One of them becomes a claim.`,
        `Counting an invoice as cash. It isn't, until its due day or until you sell it.`,
        `Forgetting the empty miles to the pickup. They're part of the load's life, and its cost.`,
      ]),
      julia(`Real dispatchers keep a stack of paper on every load. I keep the stack for you. You only have to keep the promise.`),
      h2("In LANES"),
      list([
        `<b>Kept:</b> the order of a load's life, tenders, pickup and delivery windows, claims for lateness and no-shows, and the wait for payment on your own truck.`,
        `<b>Simplified:</b> the bill of lading, the seal, the proof of delivery and the invoice are all handled by the game, and nobody refuses to sign.`,
        `<b>Read next:</b> ${link("how-freight-is-priced", "how freight is priced")}, ${link("delivery-windows", "delivery windows")} and ${link("how-carriers-get-paid", "how carriers get paid")}.`,
      ]),
    ],
  });
};
