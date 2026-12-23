import type { EconomyConfig } from "@lanes/config";
import { article, clock, enginePay, example, fd, fromGuide, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, steps, table, term, timeline } from "../../kit.js";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** A minute counted from a Monday's midnight, as "Tuesday 07:00". */
const at = (min: number): string => `${DAYS[Math.floor(min / 1440) % 7]} ${clock((min % 1440) / 60)}`;
const short = (h: number): string => `${DAYS[Math.floor(h / 24) % 7]!.slice(0, 3)} ${clock(h % 24)}`;

/**
 * M6, delivery windows (outline: E windows; C windows; P DockClock, Fleet; G hours). Every rule here is windows.ts as the
 * live config runs it (oneDeadline, claimsInFull, spoilAfterDeadline, releaseCurrent on; fullOpenDay off). The worked
 * example's commodity hours are read off the Guide's commodity table (guide/market.ts, windowHoursOf).
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.windows;
  const rounds = cfg.time.boardRoundHours;
  const lastDays = k.urgencyRounds / rounds.length;
  const sameDay = k.leadDays[0]![2];
  const maxLead = k.leadDays[k.leadDays.length - 1]![1];
  const fc = cfg.docks.hours.fcfs;

  // The example: a load of general merchandise (a first-come dock) posted at Monday's first round with a one-day lead.
  const guideHtml = fromGuide(cfg, "commodities").html;
  const m = /<td>General merchandise<\/td>(?:<td>[^<]*<\/td>){1,2}<td>(\d+) h after/.exec(guideHtml);
  if (!m) throw new Error("delivery-windows: the Guide's commodity table has no row for General merchandise");
  const goodsH = Number(m[1]);
  const postedMin = rounds[0]! * 60;
  const readyMin = 1440 + Math.max(rounds[0]!, fc.open) * 60; // a day's lead, then the dock's opening
  const closeMin = readyMin + k.pickupHours.firstCome * 60;
  const perDay = cfg.hos.drivingHoursPerDay;
  const driveH = perDay * 1.5;
  const fullDays = Math.max(0, Math.ceil(driveH / perDay) - 1);
  const transitH = fullDays * cfg.hos.dutyDayHours + (driveH - fullDays * perDay);
  const deliverMin = closeMin + (transitH + goodsH) * 60;
  const lastStart = closeMin - k.urgencyRounds * (1440 / rounds.length);
  const miles = driveH * cfg.hos.avgMph;
  // Its pay: an even market's reference in a new world, as the engine prices it (kit.ts enginePay).
  const rate = enginePay(cfg).board({ miles }).ref;
  const pay = miles * rate;

  return article({
    id: "delivery-windows",
    section: "market",
    title: "Delivery windows: Ready, Pick up by, Deliver by",
    summary: "The three times on every load, what each one asks of your truck, and what releases, no-shows, late deliveries and lost loads cost.",
    level: "game",
    body: [
      p(`Every load on the board carries three times: when it is ${term("ready", "Ready")}, when you must ${term("pick-up-by", "Pick up by")}, and when you must ${term("deliver-by", "Deliver by")}. Together they are the load's ${term("delivery-window")}. Book a load and you have promised to meet all three. Most of the money that goes wrong in LANES goes wrong here, so this one is worth ten minutes.`),
      fromZero(
        [
          p(`A shipper doesn't hand freight over whenever a truck turns up. The goods are ready on a given day, the dock has a pickup appointment or a window, and the receiver expects the trailer by a given time, because people, forklifts and shelf space are waiting for it.`),
          p(`Carriers that miss those times pay for it: some receivers charge for a missed appointment, and a shipper let down too often stops calling. Book a load and back out, and the broker has to find another truck in a hurry, which it remembers too.`),
        ],
        "Freight runs on appointments",
      ),

      h2("The three times"),
      table(
        ["Time", "What it means", "If you miss it"],
        [
          [`<b>Ready</b>`, `The load can be loaded from then. About ${pct(sameDay)} of loads are ready the day they're posted; the rest are posted a day or more ahead, up to ${num(maxLead)} days.`, `Arrive early and the truck waits at the dock. That wait is your own time: no pay for it.`],
          [`<b>Pick up by</b>`, `The pickup closes ${hours(k.pickupHours.appointment)} after the load is ready at a shipper that loads by appointment, ${hours(k.pickupHours.firstCome)} at a first-come dock.`, `A ${term("load")} booked and not picked up by then is a <b>no-show</b>: a claim of ${pct(k.noShowClaimShare)} of its pay and a mark on your record. A load nobody booked is lost.`],
          [`<b>Deliver by</b>`, `The pickup's close, plus the drive at the legal hours, plus the commodity's own hours (${link("places-and-commodities")}).`, `At the receiver after it is late: delivered and paid, then a claim of ${pct(k.lateClaimShare)} of its pay and a mark on your record.`],
        ],
      ),
      p(`${k.oneDeadline ? `There is one deadline. On time means the truck reached the receiver by Deliver by, for your record, your Miles and the claim alike.` : ""}${cfg.docks.lateFromArrival ? ` It counts from the truck's <i>arrival</i> at the receiver, so a wait at the receiver's dock never makes a load late.` : ""} A ${term("hot-load")} is the exception: its deadline counts from when it's ready, at a pace meant for a team (${link("hot-loads-and-teams")}).`),
      p(`A load ready the same day it's posted pays ${pct(k.sameDayPremium - 1)} more: the shipper is in a hurry, and hurry costs.`),
      julia(`The three times never move once a load is posted. The only thing that moves is your truck, so plan around them, not the other way round.`),

      h2("A load from posting to deadline"),
      p(`Follow one load of general merchandise. It ships from a first-come dock that keeps business hours, ${clock(fc.open)} to ${clock(fc.close)} on weekdays, and the drive is a day and a half of legal driving: about ${mi(miles)}.`),
      steps([
        `<b>Posted</b> at the ${clock(rounds[0]!)} round on ${at(postedMin).split(" ")[0]}, with a one-day lead.`,
        `<b>Ready</b> a day later, at the dock's next opening: ${at(readyMin)}.`,
        `<b>Pick up by</b> ${hours(k.pickupHours.firstCome)} after that: ${at(closeMin)}.`,
        `<b>Deliver by</b>: the close, plus ${hours(transitH, 1)} for ${hours(driveH, 1)} of driving at the legal hours (a full ${hours(cfg.hos.dutyDayHours)} for each day the drive runs into the next), plus ${hours(goodsH)} for general merchandise: ${at(deliverMin)}.`,
      ]),
      timeline(
        [
          { at: postedMin / 60, label: "Posted" },
          { at: readyMin / 60, label: "Ready", tone: "good" },
          ...(lastStart > readyMin ? [{ at: lastStart / 60, label: "Last days begin", tone: "warn" as const }] : []),
          { at: closeMin / 60, label: "Pick up by", tone: "warn" },
          { at: deliverMin / 60, label: "Deliver by", tone: "bad" },
        ],
        { from: 0, to: Math.ceil(deliverMin / 60 / 24) * 24, unit: short, caption: "One load's window, from the Monday it was posted." },
      ),
      p(`A truck that picks this load up on ${at(readyMin).split(" ")[0]} morning has a great deal of room. One that rolls in near the close still has the commodity's hours as its cushion. Freight like parcels or auto parts leaves far less; read the table in ${link("places-and-commodities")}.`),

      h2("Reading a window at a glance"),
      p(`Three quick questions, in this order, before you book anything:`),
      steps([
        `<b>Is it ready when my truck is?</b> A load ready in two days is no use to a truck that's free now, unless you want it parked at the dock. A truck sitting at a shipper waiting for freight earns nothing and still costs its daily keep.`,
        `<b>Can the truck reach the pickup before it closes?</b> Count the empty miles at about ${mi(cfg.hos.drivingHoursPerDay * cfg.hos.avgMph)} a driving day, and remember the driver may already have used some of today's hours (${link("hours-and-nights")}).`,
        `<b>How much room is there after the drive?</b> That room is the commodity's own hours, more or less. Six hours of slack on a parcel load is gone with one slow dock; thirty on a load of paper is a comfortable margin.`,
      ]),
      p(`You don't have to do the sums. The sheet does them for the truck you've picked and says how much time it would have to spare. But knowing what the sums are makes the board far quicker to read.`),
      h3("Perishables"),
      p(`For a perishable the deadline has a second edge. It spoils a set number of hours after its Deliver by, counted at the truck's arrival: produce and dairy soonest, potatoes and Christmas trees much later. Late but before the spoil time is an ordinary late delivery. Past the spoil time the receiver refuses the load: no pay, a cargo claim, and it counts as late. ${link("places-and-commodities")} has each commodity's figure and a worked claim.`),

      h2("What a broken promise costs"),
      p(`Every claim is a share of the load's pay as you booked it, paid to whoever posted the load (a release's goes nowhere: the load is simply back on the board). Each one is also a mark on your record, which lowers your reputation and your ${term("standing")} with that market.${k.claimsInFull ? ` A claim is paid in full like any bill, even if it takes your cash below zero.` : ""}`),
      example({
        title: `Claims on the example load, out of an even market in a new world`,
        lines: [
          { say: `${mi(miles)} at ${num(rate, 2)} FD a mile`, fig: fd(pay) },
          { say: `Released before its last ${num(lastDays)} days (${pct(k.cancelClaimShare.early)})`, fig: fd(pay * k.cancelClaimShare.early) },
          { say: `Released in its last ${num(lastDays)} days (${pct(k.cancelClaimShare.urgent)})`, fig: fd(pay * k.cancelClaimShare.urgent) },
          { say: `A no-show (${pct(k.noShowClaimShare)})`, fig: fd(pay * k.noShowClaimShare) },
          { say: `Delivered late (${pct(k.lateClaimShare)}), on top of the pay you still get`, fig: fd(pay * k.lateClaimShare) },
        ],
        note: `${k.pickupHours.firstCome <= lastDays * 24 ? `On this load the whole ${hours(k.pickupHours.firstCome)} pickup window falls in the last ${num(lastDays)} days: from the moment it's ready, a release costs the larger share. ` : ""}The sheet's "What you're agreeing to" box gives the exact figures for the load in front of you.`,
      }),
      p(`Notice the difference between the last two. A late delivery is still delivered and still paid, less the claim. A no-show is a bigger claim and earns nothing at all. If a load is going wrong, deliver it late rather than not at all.`),

      h2("Booking ahead"),
      p(`A truck on a job can have its next load booked while it drives: ${term("booking-ahead")}. One ahead, never two. The game checks the plan for you: it works out when and where the truck comes free, runs it to the new pickup at its driver's legal pace, with the docks' hours and waits at their longest, and refuses the booking if the truck can't reach the pickup or the receiver with at least ${num(k.planMarginMinutes)} minutes to spare. The refusal names the times it would miss.`),
      p(`Your dispatcher books ahead too, once a truck's usual free time is within ${hours(k.planAheadHoursHuman)} (${link("standing-orders")}).`),

      h2("Releasing a load"),
      p(`To ${term("release")} a load is to give it back before it's picked up. You can release the load booked ahead, and the load your truck is driving to, right up until loading starts.`),
      list([
        `The claim is ${pct(k.cancelClaimShare.early)} of the load's pay, or ${pct(k.cancelClaimShare.urgent)} in its last ${num(lastDays)} days before the pickup closes, and a mark on your record.`,
        ...(k.releaseCurrent ? [`Release the load the truck is driving to and it stops at the nearest town. The empty miles so far are paid and earn nothing.`] : []),
        `The load goes back on the board for anyone else who can still make it. You can't book it again.`,
      ]),
      h3("When a breakdown gets in the way"),
      p(`A breakdown can put a booked load out of reach. If your dispatcher booked it, the dispatcher releases it at once at the smaller share and tells you. If you booked it by hand, it's your call: the truck card asks <b>Release</b> or <b>Keep it</b>. Release within a round of the ask for the smaller share; keep it, and the pickup's close decides. No answer by the close counts as keep, and a missed pickup is then a no-show.`),

      h2("The last days and lost loads", "lost-loads"),
      p(`A load's Book now price rises as its pickup window closes. In its last ${num(lastDays)} days the board marks it as closing, with its rate rising. A player's own posted load keeps its price.`),
      p(`A load nobody books by its pickup's close is a ${term("lost-load")}. It isn't posted again. A broker whose load is lost pays a fall-off charge of ${pct(cfg.brokerRisk.fallOffShare)} of what the shipper agreed to pay, and a shipper's goods go unsold. Waiting for a better price trades it against another carrier booking the load first, or the load expiring before anyone does.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's card and sheet" }, [
        list([
          `The card's line under the lane: <b>Ready</b> · <b>pick up by</b> · <b>deliver by</b>, with a same-day mark where the premium applies and a closing mark in the last days.`,
          `The ${term("dock-clock")} draws the deadline as a clock face. An amber lamp on its rim means the plan has little time to spare.`,
          `The sheet's <b>What you're agreeing to</b> box: the pickup and deadline with the claim for missing each, the spoil time for a perishable, and what releasing would cost. For a truck on a job it adds when and where it comes free and how much time it would have to spare.`,
          `A load the truck can't make carries one chip that says why: the time it would reach the pickup or the receiver, against the time it must.`,
        ]),
      ]),
      inLanes({ screen: "Truck tab", control: "the truck card" }, [
        p(`The truck card shows <b>Now</b> and <b>Next</b> (the load booked ahead), with a <b>Release</b> button that names its claim. After a breakdown, the card asks you to release or keep. What now? warns when a truck may miss a pickup or a deadline, and says the claim.`),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>Slack is worth money.</b> A load with hours to spare survives a slow dock, a closed pass or a breakdown; a tight one doesn't.`,
        `<b>Book ahead to keep wheels turning,</b> but only what the truck can make comfortably. The game's check allows the plan; it doesn't promise the road.`,
        `<b>Release early, if at all.</b> The claim jumps in the last days, and every release marks your record.`,
        `<b>Late beats never.</b> A late delivery is paid; a no-show isn't.`,
      ]),
      h2("Common mistakes"),
      list([
        `Booking a load ready in two days for a truck that's free now, then paying it to wait at the dock.`,
        `Reading only Deliver by and missing that the pickup closes first.`,
        `Keeping a hand-booked load after a breakdown "to see", then missing the pickup: the no-show's share is bigger than the release's.`,
        `Letting a perishable run late. Past its spoil time a late load becomes a refused one (${link("places-and-commodities")}).`,
      ]),
      julia(`I'd rather you turned down a load than released one. Saying no is free; saying yes and then no is a claim and a mark.`, "concerned"),
      h2("Read next"),
      list([
        `Before this: ${link("places-and-commodities")}, ${link("load-board")}.`,
        `After this: ${link("docks-and-detention")}, then ${link("a-trip")}.`,
        `Related: ${link("hot-loads-and-teams")}, ${link("standing")}, ${link("reputation")}, and in the real world, ${link("life-of-a-load")}.`,
      ]),
    ],
  });
};
