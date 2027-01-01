import { fallOffSaid, fallOffVaries, tenderWalk } from "../../../brokerrules.js";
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
      p(`Every load on the board has three times on it: when it's ${term("ready", "Ready")}, when you have to ${term("pick-up-by", "Pick up by")}, and when you have to ${term("deliver-by", "Deliver by")}. Together they're the load's ${term("delivery-window")}. When you book a load, you promise to meet all three. Most of the money that goes wrong in LANES goes wrong here, so this page is worth ten minutes.`),
      fromZero(
        [
          p(`A shipper doesn't hand over freight whenever a truck happens to show up. The goods are ready on a certain day, the dock has a pickup appointment or a window, and the receiver expects the trailer by a certain time. People, forklifts and shelf space are waiting for it.`),
          p(`Carriers that miss those times pay for it. Some receivers charge for a missed appointment, and a shipper that's been let down too often stops calling. If you book a load and back out, the broker has to find another truck in a hurry, and it remembers that too.`),
        ],
        "Freight runs on appointments",
      ),

      h2("The three times"),
      table(
        ["Time", "What it means", "If you miss it"],
        [
          [`<b>Ready</b>`, `You can load from this time on. About ${pct(sameDay)} of loads are ready the day they're posted. The rest are posted a day or more ahead, up to ${num(maxLead)} days.`, `If you get there early, the truck waits at the dock. That wait is on your own time, and you don't get paid for it.`],
          [`<b>Pick up by</b>`, `The pickup closes ${hours(k.pickupHours.appointment)} after the load is ready at a shipper that loads by appointment, and ${hours(k.pickupHours.firstCome)} after at a first-come dock.`, `If you booked the ${term("load")} and didn't pick it up by then, it's a <b>no-show</b>. You owe a claim of ${pct(k.noShowClaimShare)} of its pay and get a mark on your record. A load that nobody booked is lost.`],
          [`<b>Deliver by</b>`, `When the pickup closes, plus the drive at legal hours, plus the extra hours that commodity gets (${link("places-and-commodities")}).`, `If you reach the receiver after this, you're late. The load still gets delivered and paid, but then you owe a claim of ${pct(k.lateClaimShare)} of its pay and get a mark on your record.`],
        ],
      ),
      p(`${k.oneDeadline ? `There's only one deadline. You're on time if the truck reaches the receiver by Deliver by. That goes for your record, your Miles and the claim.` : ""}${cfg.docks.lateFromArrival ? ` What counts is when the truck <i>arrives</i> at the receiver, so a wait at the receiver's dock never makes a load late.` : ""} A ${term("hot-load")} is the exception. Its deadline counts from when it's ready, at a pace meant for a team of two drivers (${link("hot-loads-and-teams")}).`),
      p(`A load that's ready the same day it's posted pays ${pct(k.sameDayPremium - 1)} more. The shipper is in a hurry, and hurrying costs extra.`),
      julia(`The three times never move once a load is posted. The only thing that moves is your truck, so plan around the times, not the other way around.`),

      h2("A load from posting to deadline"),
      p(`Let's follow one load of general merchandise. It ships from a first-come dock that keeps business hours, ${clock(fc.open)} to ${clock(fc.close)} on weekdays. The drive is a day and a half of legal driving, which is about ${mi(miles)}.`),
      steps([
        `<b>Posted</b> at the ${clock(rounds[0]!)} round on ${at(postedMin).split(" ")[0]}, one day ahead.`,
        `<b>Ready</b> a day later, when the dock next opens: ${at(readyMin)}.`,
        `<b>Pick up by</b> ${hours(k.pickupHours.firstCome)} after that: ${at(closeMin)}.`,
        `<b>Deliver by</b> starts from that close. Add ${hours(transitH, 1)} for ${hours(driveH, 1)} of driving at legal hours (a full ${hours(cfg.hos.dutyDayHours)} for each day the drive runs into the next). Then add ${hours(goodsH)} for general merchandise. That makes it ${at(deliverMin)}.`,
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
      p(`A truck that picks this load up on ${at(readyMin).split(" ")[0]} morning has plenty of room. One that rolls in just before the close still has the commodity's hours as a cushion. Freight like parcels or auto parts gives you a lot less. The table in ${link("places-and-commodities")} shows how much.`),

      h2("Reading a window at a glance"),
      p(`Before you book anything, ask yourself three quick questions, in this order:`),
      steps([
        `<b>Is it ready when my truck is?</b> A load that's ready in two days is no use to a truck that's free now, unless you want to park it at the dock. A truck sitting at a shipper waiting for freight doesn't earn anything, and it still costs its daily keep.`,
        `<b>Can the truck reach the pickup before it closes?</b> Figure that an empty truck covers about ${mi(cfg.hos.drivingHoursPerDay * cfg.hos.avgMph)} in a full day of driving. And remember that the driver may have already used some of today's hours (${link("hours-and-nights")}).`,
        `<b>How much room is there after the drive?</b> That room is the commodity's own hours, more or less. Six hours of slack on a parcel load is gone after one slow dock. Thirty on a load of paper is a comfortable margin.`,
      ]),
      p(`You don't have to do the math. The sheet does it for the truck you've picked and tells you how much time you'd have to spare. But once you know how the math works, you can read the board a lot faster.`),
      h3("Perishables"),
      p(`For a perishable load (one that can spoil), there's a second deadline after the first. The load spoils a set number of hours after its Deliver by, counted when the truck arrives. Produce and dairy spoil soonest, and potatoes and Christmas trees last much longer. If you're late but get there before the spoil time, it's an ordinary late delivery. If you get there after it, the receiver refuses the load. You don't get paid, you owe a cargo claim, and it counts as late. ${link("places-and-commodities")} has each commodity's figure and a worked claim.`),

      h2("What a broken promise costs"),
      p(`Every claim is a share of the load's pay as you booked it, and it goes to whoever posted the load. The exception is the claim for a release. It doesn't go to anyone, because the load is simply back on the board. Each claim also puts a mark on your record, which lowers your reputation and your ${term("standing")} with that market.${k.claimsInFull ? ` You pay a claim in full like any other bill, even if it takes your cash below zero.` : ""}`),
      example({
        title: `Claims on the example load, from an even market in a new world`,
        lines: [
          { say: `${mi(miles)} at ${num(rate, 2)} FD per mile`, fig: fd(pay) },
          { say: `Released before its last ${num(lastDays)} days (${pct(k.cancelClaimShare.early)})`, fig: fd(pay * k.cancelClaimShare.early) },
          { say: `Released in its last ${num(lastDays)} days (${pct(k.cancelClaimShare.urgent)})`, fig: fd(pay * k.cancelClaimShare.urgent) },
          { say: `A no-show (${pct(k.noShowClaimShare)})`, fig: fd(pay * k.noShowClaimShare) },
          { say: `Delivered late (${pct(k.lateClaimShare)}), though you still get the pay`, fig: fd(pay * k.lateClaimShare) },
        ],
        note: `${k.pickupHours.firstCome <= lastDays * 24 ? `On this load, the whole ${hours(k.pickupHours.firstCome)} pickup window falls in the last ${num(lastDays)} days, so a release costs the larger share from the moment it's ready. ` : ""}The sheet's "What you're agreeing to" box gives you the exact figures for the load in front of you.`,
      }),
      p(`Notice the difference between the last two. A late delivery still gets delivered and still gets paid, less the claim. A no-show is a bigger claim, and you don't earn anything at all. If a load is going wrong, it's better to deliver it late than not at all.`),

      h2("Booking ahead"),
      p(`You can book a truck's next load while it's still driving the current one. That's called ${term("booking-ahead")}. You can book one load ahead, never two. The game checks the plan for you. It works out when and where the truck will be free, then runs it to the new pickup at its driver's legal pace, with the docks' hours and the longest waits. The truck has to reach both the pickup and the receiver with at least ${num(k.planMarginMinutes)} minutes to spare. If it can't, the game refuses the booking and tells you which times the truck would miss.`),
      p(`Your dispatcher books ahead too, once a truck would usually be free within ${hours(k.planAheadHoursHuman)} (${link("standing-orders")}).`),

      h2("Releasing a load"),
      p(`To ${term("release")} a load is to give it back before it's picked up. You can release a load you've booked ahead. You can also release the load your truck is driving to, right up until loading starts.`),
      list([
        `You pay a claim of ${pct(k.cancelClaimShare.early)} of the load's pay, or ${pct(k.cancelClaimShare.urgent)} in the last ${num(lastDays)} days before the pickup closes. You also get a mark on your record.`,
        ...(k.releaseCurrent ? [`If you release the load the truck is driving to, the truck stops at the nearest town. You've already paid for the empty miles it drove, and they don't earn you anything.`] : []),
        `The load goes back on the board for anyone else who can still make it. You can't book it again.`,
      ]),
      h3("When a breakdown gets in the way"),
      p(`A breakdown can put a booked load out of reach. If your dispatcher booked it, the dispatcher releases it right away at the smaller share and tells you. If you booked it by hand, it's your call. The truck card asks you to <b>Release</b> it or <b>Keep it</b>. Release it within a round of being asked, and you pay the smaller share. Keep it, and it comes down to whether you get there before the pickup closes. If you haven't answered by then, that counts as keeping it. Either way, a missed pickup is a no-show.`),

      h2("The last days and lost loads", "lost-loads"),
      p(`A load's Book now price goes up as its pickup window closes. In its last ${num(lastDays)} days, the board marks it as closing, with its rate rising. A load that a player posted keeps its price${tenderWalk(cfg) ? ", unless a shipper gave it to that player's brokerage. That one goes up too" : ""}.`),
      p(`A load nobody books before its pickup closes is a ${term("lost-load")}. It doesn't get posted again. A broker that loses a load pays a fall-off charge of ${fallOffSaid(cfg)} of what the shipper agreed to pay, and a shipper's goods go unsold.${fallOffVaries(cfg) ? ` ${link("your-brokerage", "Your brokerage")} explains how the charge is set.` : ""} You can hold out for a better price, but another carrier may book the load first, or it may expire before anyone does.`),

      h2("Where it is in the game"),
      inLanes({ screen: "Loads tab", control: "a load's card and sheet" }, [
        list([
          `The card's line under the lane shows <b>Ready</b> · <b>pick up by</b> · <b>deliver by</b>. It has a same-day mark if the premium applies, and a closing mark in the last days.`,
          `The ${term("dock-clock")} draws the deadline as a clock face. An amber light on its rim means the plan doesn't have much time to spare.`,
          `The sheet's <b>What you're agreeing to</b> box shows the pickup and the deadline, with the claim for missing each one. It also shows the spoil time for a perishable, and what it would cost to release the load. If the truck is on a job, the box adds when and where the truck will be free, and how much time it would have to spare.`,
          `A load the truck can't make has one chip that tells you why. It shows the time the truck would reach the pickup or the receiver, and the time it has to be there.`,
        ]),
      ]),
      inLanes({ screen: "Truck tab", control: "the truck card" }, [
        p(`The truck card shows <b>Now</b> and <b>Next</b> (the load you've booked ahead), with a <b>Release</b> button that tells you the claim. After a breakdown, the card asks whether you want to release the load or keep it. What now? warns you when a truck may miss a pickup or a deadline, and tells you what the claim would be.`),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>Slack is worth money.</b> A load with hours to spare can survive a slow dock, a closed mountain pass or a breakdown. A tight one can't.`,
        `<b>Book ahead to keep your wheels turning,</b> but only book what the truck can make comfortably. The game's check tells you the plan can work. It doesn't promise you a smooth road.`,
        `<b>If you have to release, do it early.</b> The claim jumps in the last days, and every release puts a mark on your record.`,
        `<b>Late beats never.</b> A late delivery gets paid. A no-show doesn't.`,
      ]),
      h2("Common mistakes"),
      list([
        `Booking a load that's ready in two days for a truck that's free now, then paying for the truck to sit at the dock.`,
        `Reading only Deliver by, and missing that the pickup closes first.`,
        `Keeping a load you booked by hand after a breakdown "to see what happens", then missing the pickup. A no-show costs a bigger share than releasing the load when the card asks.`,
        `Letting a perishable load run late. After its spoil time, a late load becomes a refused one (${link("places-and-commodities")}).`,
      ]),
      julia(`I'd rather you turn down a load than release one. Saying no is free. Saying yes and then no is a claim and a mark on your record.`, "concerned"),
      h2("Read next"),
      list([
        `Before this: ${link("places-and-commodities")}, ${link("load-board")}.`,
        `After this: ${link("docks-and-detention")}, then ${link("a-trip")}.`,
        `Related: ${link("hot-loads-and-teams")}, ${link("standing")}, ${link("reputation")}, and in the real world, ${link("life-of-a-load")}.`,
      ]),
    ],
  });
};
