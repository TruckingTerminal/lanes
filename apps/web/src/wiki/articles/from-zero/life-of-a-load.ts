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
        `<b>The ${term("tender")}.</b> The shipper offers the load to a carrier it has a deal with, or to a ${term("broker")}, at a price. The one it's offered to accepts or passes.`,
        `<b>The ${term("rate-confirmation", "rate confirmation")}.</b> When a broker books a carrier, both sign a short sheet: the pickup, the delivery, the times and the pay. It's the load's contract.`,
        `<b>The pickup.</b> The truck arrives at the shipper's dock in its ${term("pickup-window", "pickup window")}, is loaded, and the driver signs the ${term("bill-of-lading", "bill of lading")}: the receipt for the goods and the terms they travel on. A seal often goes on the trailer doors.`,
        `<b>The haul.</b> The driver drives within the legal ${term("hours-of-service", "hours")}, stops when they run out, and keeps going the next day.`,
        `<b>The delivery.</b> The receiver unloads, checks the goods against the bill of lading and signs it. That signed copy is the ${term("proof-of-delivery", "proof of delivery")}.`,
        `<b>The ${term("invoice")}.</b> The carrier sends the bill with the proof attached. Then it waits for its money, often for weeks (${link("how-carriers-get-paid", "how carriers get paid")}).`,
      ]),
      h2("The steps, in LANES"),
      p(`LANES keeps the order of things and the money, and does the paperwork for you. Here is the same load in the game's words.`),
      h3("Posted"),
      p(`Shippers and brokers post loads on the board at each bidding round, at ${clock(r1)} and ${clock(r2)} game time. ${win.enabled ? `About ${pct(sameDay)} of loads are ready the day they're posted; the rest are posted a day or more ahead, up to ${days(maxLead)}. A load ready the same day pays ${pct(win.sameDayPremium - 1)} more.` : ""} Each shows its pay, its <b>Book now</b> price and its times.`),
      h3("Booked"),
      p(`You take a load in one of two ways. <b>Book now</b> takes it at once at the posted price. A <b>bid</b> asks for more and waits for the next round, where sealed bids are scored and the best one wins (${link("bidding", "bidding")}). Either way, the moment a load is yours is the game's rate confirmation: the pay, the times and your truck are fixed.`),
      ...(cfg.contracts && cfg.contracts.tenderHours ? [p(`A load on one of your contract lanes arrives as a <b>tender</b>, held for you for ${hours(cfg.contracts.tenderHours)} at the contract rate. Accept it or let it go (${link("contracts-and-tenders", "contracts and tenders")}).`)] : []),
      h3("Picked up"),
      p(`The truck drives empty to the shipper (that's ${term("deadhead")}), waits if the load isn't ready yet, and loads: ${hours(loadH[0]!)} to ${hours(loadH[1]!)} at the dock, on duty but not driving.${win.enabled ? ` It must be there before the <b>Pick up by</b> time: ${hours(win.pickupHours.appointment)} after the load is ready at a shipper with appointments, ${hours(win.pickupHours.firstCome)} at a first-come dock.` : ""} The game signs the bill of lading for you.`),
      h3("On the road"),
      p(`The truck drives the real roads, stops when the driver's hours run out, sleeps and goes on. The Truck tab shows it moving, its hours left and when it should arrive.`),
      h3("Delivered"),
      p(`It unloads at the receiver${win.enabled && win.oneDeadline ? `. On time means there by the load's <b>Deliver by</b>, the one deadline the card shows` : ""}. The delivery itself is the proof of delivery: the game marks it the moment unloading ends, along with whether it was on time${cfg.docks.lateFromArrival ? " (counted from when the truck reached the receiver, so a wait at its dock never makes a load late)" : ""}.`),
      h3("Paid"),
      p(`On the lessor's truck you're paid that same moment.${pay.enabled ? ` On a truck you own, the shipper or broker pays ${days(terms)} later: the game raises the invoice for you and it waits under Money until its day. You can choose to be paid sooner, for a fee (${link("getting-paid", "getting paid")}).` : ""}${fee > 0 ? ` A ${term("settlement-fee")} of ${pct(fee)} comes off a carrier's pay for each load.` : ""}`),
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
      p(`Things go wrong in trucking every day: a breakdown, a missed appointment, a shipper whose freight isn't ready. LANES keeps the consequences and keeps them fair. Whoever posted the load claims a share of its pay as booked:`),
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
            p(`Each is a mark on your record as well, and a market remembers it (${link("standing")}). A load nobody books by its pickup's close is lost: no haul, no pay, ${lostFreightLifts(cfg) ? "and the market where it was posted pays a little more next time, because trucks were short there" : "and it stops counting. What the market pays next follows the loads still waiting and the trucks free near the city"}.`),
          ]
        : []),
      h3("Spoiled freight"),
      p(`Cold freight has a second clock. A perishable that arrives too long after its deadline is refused at the receiver as spoiled: no pay at all, and a cargo claim of ${pct(cfg.commodities.spoilClaimShare)} of the goods' value on the carrier. The load's sheet says whether a commodity spoils and how long it keeps (${link("places-and-commodities", "places and commodities")}).`),
      h2("The next load, while this one rolls"),
      p(`Real dispatchers don't wait for a truck to empty before finding its next load; they line it up while the truck is still rolling, so it unloads and moves on. ${win.enabled ? `LANES lets a truck on a job book its next load too: one ahead, never two. A booking ahead is a promise like any other: releasing it costs ${pct(win.cancelClaimShare.early)} of its pay, or ${pct(win.cancelClaimShare.urgent)} in the last ${days(urgentDays)} before its pickup closes.` : ""} The trick is to book the next load from where this one ends, at the time it really ends, not from where the truck is now. The sheet works that out for you when you pick a truck that's on a job.`),
      p(`And if nobody wants a load? Its poster waits, then gets nervous. ${win.enabled ? `Its Book now price rises as its pickup window closes. If it's still untaken when the pickup closes, it's lost.` : `Each round it sits, its price goes up.`} Waiting trades a better price against another carrier taking the load first, or the load expiring with nobody on it.`),
      example({
        title: `The same ${fd(PAY)} load, two endings`,
        lines: [
          { say: "Delivered on time", fig: fd(PAY) },
          ...(win.enabled ? [{ say: `Delivered late: the pay, less a ${pct(win.lateClaimShare)} claim`, fig: fd(PAY - late) }] : []),
        ],
        note: `The truck's costs are the same either way. Lateness is pure loss, and a mark on the record that costs more later.`,
      }),
      inLanes({ screen: "Loads tab", control: "a load's sheet" }, [
        list([`<b>Ready</b>, <b>Pick up by</b> and <b>Deliver by</b>: the load's three times`, `<b>Book now</b> and the bid field: the two ways to take it`, `The shipper's and receiver's towns, and the route between`]),
        p(`Once it's yours, the Truck tab follows it to the end, and Money shows what it paid or what's still owed to you.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Read the times before the pay.</b> A load your truck can't reach before Pick up by is a no-show waiting to happen.`,
        `<b>A booking is a promise.</b> Releasing a load costs a claim, and costs more the closer it is to pickup.`,
        `<b>Cash and pay are not the same thing</b> on your own truck: the pay is real, but it arrives weeks after the costs.`,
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
        `<b>Simplified:</b> the bill of lading, the seal, the proof of delivery and the invoice are kept by the game; nobody refuses to sign.`,
        `<b>Read next:</b> ${link("how-freight-is-priced", "how freight is priced")}, ${link("delivery-windows", "delivery windows")} and ${link("how-carriers-get-paid", "how carriers get paid")}.`,
      ]),
    ],
  });
};
