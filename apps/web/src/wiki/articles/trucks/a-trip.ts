import type { EconomyConfig } from "@lanes/config";
import { article, clock, flow, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, steps, table, term, timeline } from "../../kit.js";

interface Step {
  t: number;
  what: string;
}

/**
 * The worked trip, run by the rules trips.ts moveTrucks drives by: the legal hours a shift (hos.drivingHoursPerDay), one
 * break of hos.breakMinutes once a shift's driving reaches hos.breakAfterHours (not when the day's hours end there), a rest
 * of hos.restHours from the last mile driven (24 hours from the shift's start when it is 0), and a fuel stop of
 * fuel.stopMinutes every fuel.stopEveryMi. The road's pace is the nominal hos.avgMph; dock times at the middle of their
 * ranges, with both docks open. Minutes from midnight of the first day.
 */
function runTrip(cfg: EconomyConfig, startH: number, emptyH: number, loadedH: number): { steps: Step[]; end: number; nights: number } {
  const k = cfg.hos;
  const mph = k.avgMph;
  const limit = k.drivingHoursPerDay * 60;
  const breakAt = k.breakMinutes > 0 ? k.breakAfterHours * 60 : Infinity;
  const fuelEvery = cfg.fuel.stopEveryMi > 0 ? cfg.fuel.stopEveryMi : Infinity;
  const mid = (r: readonly number[]) => (r[0]! + r[1]!) / 2;
  const out: Step[] = [];
  let t = startH * 60;
  let shiftStart = t;
  let driven = 0;
  let broke = false;
  let fuelMi = 0;
  let nights = 0;
  const drive = (minutes: number, to: string) => {
    let left = minutes;
    while (left > 1e-9) {
      if (driven >= limit - 1e-9) {
        const rest = k.restHours > 0 ? k.restHours * 60 : Math.max(0, shiftStart + k.dutyDayHours * 60 - t);
        out.push({ t, what: `Out of hours: the night's rest begins` });
        t += rest;
        nights++;
        shiftStart = t;
        driven = 0;
        broke = false;
        out.push({ t, what: `Hours are back: the truck rolls again` });
        continue;
      }
      let step = Math.min(left, limit - driven, ((fuelEvery - fuelMi) / mph) * 60);
      if (!broke && driven < breakAt) step = Math.min(step, breakAt - driven);
      t += step;
      driven += step;
      left -= step;
      fuelMi += (step / 60) * mph;
      let pause = 0;
      const notes: string[] = [];
      if (fuelMi >= fuelEvery - 1e-6) {
        fuelMi = 0;
        pause += cfg.fuel.stopMinutes;
        notes.push("fuel");
      }
      if (!broke && driven >= breakAt - 1e-6 && driven < limit - 1e-6 && left > 1e-9) {
        broke = true;
        pause += k.breakMinutes;
        notes.push("the driver's break");
      }
      if (pause > 0) {
        out.push({ t, what: `Stopped ${num(pause)} minutes for ${notes.join(" and ")}` });
        t += pause;
      }
    }
    out.push({ t, what: to });
  };
  out.push({ t, what: "Booked at the round: the truck heads out empty for the pickup" });
  drive(emptyH * 60, "At the shipper: loading starts");
  t += mid(cfg.dwell.loadMinutes);
  out.push({ t, what: "Loaded: on the way to the receiver" });
  drive(loadedH * 60, "At the receiver: unloading starts");
  t += mid(cfg.dwell.unloadMinutes);
  out.push({ t, what: "Delivered and paid" });
  return { steps: out, end: t, nights };
}

const DAYS = ["Day 1", "Day 2", "Day 3", "Day 4"];
const when = (min: number): string => `${DAYS[Math.floor(min / 1440)] ?? `Day ${Math.floor(min / 1440) + 1}`} ${clock((min % 1440) / 60)}`;

/**
 * O1, a trip (outline: E trips, step; C hos, dwell; P Fleet, Rolling, Plan). The truck's statuses as the page names them
 * (copy-bid.ts status), the rolling card (Rolling.tsx), the plan (dayplan.ts, Plan.tsx) and the pay card (copy.ts DELIVERED).
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.hos;
  const start = cfg.time.boardRoundHours[0]!;
  const emptyH = 2;
  const loadedH = k.drivingHoursPerDay * 1.5;
  const trip = runTrip(cfg, start, emptyH, loadedH);
  const total = (trip.end - start * 60) / 60;
  const bd = cfg.breakdowns;
  return article({
    id: "a-trip",
    section: "trucks",
    title: "A trip, start to finish",
    summary: "What a truck does from the moment a load is booked to the moment it's paid, and where to watch each step on the Truck tab.",
    level: "game",
    body: [
      p(`Booking a load is a promise. The trip is how you keep it. In LANES you don't drive the truck yourself. Your driver does, by the rules of the road and the clock. Your job is to know what the truck is doing, what it'll do next, and when to step in.`),
      fromZero(
        [
          p(`A real trip has a rhythm. The truck drives empty to the shipper (${term("deadhead")}), backs into a dock, waits while it's loaded, and sets off. The driver drives until the legal hours run out, sleeps, drives some more, and backs into another dock at the other end. The paperwork changes hands, and the carrier gets paid.`),
          p(`Dispatchers spend their days watching that rhythm for every truck, because the next load should start the moment this one ends.`),
        ],
        "The rhythm of a load",
      ),

      h2("The stages"),
      flow(
        [
          { label: "To pickup", sub: "empty miles" },
          { label: "Loading", sub: "at the shipper", via: "arrives" },
          { label: "Loaded", sub: "on the road", via: "rolls" },
          { label: "Unloading", sub: "at the receiver", via: "arrives" },
          { label: "Delivered", sub: "paid", tone: "good", via: "done" },
        ],
        { caption: "The stages a truck goes through on one load. Its card names the first four. Once the load is delivered, the truck is idle." },
      ),
      steps([
        `<b>To pickup.</b> The truck drives empty from where it is to the shipper's town. These miles burn fuel and don't pay anything. If you book a load where the truck already is, it starts loading right away.`,
        `<b>Loading.</b> At the shipper, the truck waits for the load to be ${term("ready")} and for the dock to open. Then it loads, which takes ${num(cfg.dwell.loadMinutes[0] / 60)} to ${hours(cfg.dwell.loadMinutes[1] / 60)}. ${link("docks-and-detention")} explains the waits.`,
        `<b>Loaded.</b> This is the long part. The driver follows real roads within the legal hours, and stops for a break, for fuel every ${mi(cfg.fuel.stopEveryMi)}, and for the night (${link("hours-and-nights")}).`,
        `<b>Unloading.</b> At the receiver, the truck may have to wait for a slot or for the place to open. Then it unloads, which takes ${num(cfg.dwell.unloadMinutes[0] / 60)} to ${hours(cfg.dwell.unloadMinutes[1] / 60)}.`,
        `<b>Delivered.</b> You get paid for the load (${link("getting-paid")}), and the trip's costs are settled. The truck is now idle where it delivered. If its next load is already booked, it sets out for that one instead.`,
      ]),
      p(`You'll see two more statuses between loads. <b>Running empty</b> means a truck was sent somewhere without a load, either to a busier market or home. The other is <b>in the shop</b>.`),

      h2("One trip, hour by hour"),
      p(`Here's a trip worked out by the game's own rules. A truck wins a load at the ${clock(start)} round. The shipper is ${hours(emptyH)} away, and the drive from there to the receiver is ${hours(loadedH, 1)} at the wheel (about ${mi(loadedH * k.avgMph)}). Both docks are open when the truck arrives, loading and unloading each take an average amount of time, and nothing breaks.`),
      table(
        ["When", "What happens"],
        trip.steps.map((s) => [when(s.t), s.what]),
        "These times use a standard driving speed. Real roads, the driver's pace and the docks will change them.",
      ),
      timeline(
        trip.steps.filter((s, i) => i === 0 || /shipper|Loaded|rest begins|receiver|Delivered/.test(s.what)).map((s) => ({
          at: s.t / 60,
          label: /rest/.test(s.what) ? "Night" : /Delivered/.test(s.what) ? "Paid" : /Loaded/.test(s.what) ? "Rolling" : /shipper/.test(s.what) ? "Shipper" : /receiver/.test(s.what) ? "Receiver" : "Booked",
          tone: /Delivered/.test(s.what) ? ("good" as const) : /rest/.test(s.what) ? ("sun" as const) : undefined,
        })),
        { from: start, to: Math.ceil(trip.end / 60), unit: (h) => when(h * 60), caption: `About ${hours(total, 1)} from booking to payment, with ${num(trip.nights)} ${trip.nights === 1 ? "night" : "nights"} on the road.` },
      ),
      p(`Notice how much of the trip isn't driving. ${hours(emptyH + loadedH, 1)} at the wheel takes about ${hours(total, 1)} on the clock. The rest goes to the docks, the break, the fuel stops and the night. That's why the ${term("deliver-by", "Deliver by")} deadline adds a full day for every day the drive runs into the next.`),
      julia(`A load that looks like a day and a half on the map is a day and a half of driving. It takes longer than that to get there. I've watched better planners than either of us forget it.`),

      h2("What the trip costs, and when"),
      p(`When the load is delivered, the trip settles up for every mile you drove for it, including the empty miles to the shipper. That happens at the same moment the pay comes in. An empty run with no load settles when it ends. Here's what gets settled:`),
      list([
        `<b>Fuel</b> for every mile, empty or loaded, at the price where the truck fills up. Mountain climbs burn a little more, and more again when the truck is loaded (${link("fuel")}).`,
        `<b>Tolls</b> on the roads this part of the trip used (${link("roads-tolls-weather")}).`,
        `<b>The driver's pay</b> by the mile. When you drive the truck yourself, your pay stays in the company.`,
        `<b>Upkeep</b> by the mile: tires, oil, and the steady wear of the road (${link("wear-and-repair")}).`,
      ]),
      p(`The nights don't wait for delivery. You pay each night's idle fuel, plus a space if the truck sleeps at a truck stop, on the night it happens (${link("hours-and-nights")}).`),
      p(`Insurance and a truck's other fixed costs aren't trip costs. They come with the weekly bill whether the truck moves or not (${link("the-weekly-bill")}). That's why a parked truck still costs you money.`),

      h2("What you can do while it rolls"),
      list([
        `<b>Before it's loaded</b>, you can release the load, but you'll pay a claim (${link("delivery-windows", "Delivery windows", "releasing-a-load")}).`,
        `<b>Once it's loaded</b>, the load goes to its receiver. There's no turning back with someone else's freight on board.`,
        `<b>Book its next load</b> any time, so it can keep rolling after it delivers.`,
        `<b>If a truck is running empty</b> without a load (sent to a busier market, or home), you can turn it toward home from wherever it is.`,
      ]),

      h2("What can change the plan"),
      list([
        `<b>A breakdown</b> stops the truck for ${num(bd.delayHours[0])} to ${hours(bd.delayHours[1])}. If you lease the truck from the lessor, the lessor pays for the repair. If you own it, or lease it from another carrier, you pay. Worn trucks break down far more often (${link("wear-and-repair")}).`,
        `<b>Weather.</b> In winter, a mountain pass can close for a few hours under a chain law (${link("roads-tolls-weather")}).`,
        `<b>Inspections.</b> A weigh station or a roadside stop may pull the truck in. If the inspector finds a serious problem, the truck is ordered off the road until it's fixed (${link("inspections")}).`,
        `<b>A slow dock or a missed slot</b> costs you hours at either end.`,
        `<b>A breakdown before pickup</b> can put the load out of reach. Then the dispatcher releases it, or the game asks you whether to release it or keep it (${link("delivery-windows", "Delivery windows", "releasing-a-load")}).`,
      ]),

      h2("From one trip to the next"),
      p(`A truck's week is a chain of trips, and the money is made in how well you connect them. Every hour between a delivery and the next pickup is an hour that costs you money and doesn't pay. Three habits close the gaps:`),
      list([
        `<b>Book ahead.</b> If you book the next load while this one is rolling, the truck heads out for it the minute it's empty.`,
        `<b>Pay attention to where it ends.</b> A load into a town that doesn't ship much is a cheap trip followed by an expensive wait (${link("reload-odds")}). The load's sheet tells you when a destination is one of those, and how long your own trucks have sat there before.`,
        `<b>Let the dispatcher cover the hours you're away.</b> It plans the next load once a truck is almost free (${link("you-vs-your-dispatcher")}).`,
      ]),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "a truck's row" }, [
        p(`Press a truck's row to open its card. You'll see where it is, its load, its next few days and its buttons. While a truck is loaded, its card shows the lane and miles, a bar that fills up as it goes, and the <b>ETA</b> (when it should arrive) with an <b>On time</b> or <b>Late</b> chip. It also shows where the truck plans to stop tonight, called <b>tonight's stop</b>: a truck stop, a rest area, a town, or the shoulder, with a warning about the ticket.`),
        p(`The <b>Hours left</b> bar tells you how many of today's driving hours are left, or when the driver rolls again. If a truck will be at a dock for hours, it tells you until when.`),
      ]),
      inLanes({ screen: "Truck tab", control: "The next three days" }, [
        p(`There's one row per truck, covering the next three days, with now at the left. One block is the load the truck is on, another is the load booked after it, and each one shows the town it ends in. Stripes mean rest, dots mean waiting at a dock, and slants mean empty miles. After the last block comes the gap, which is marked <b>Open</b> while a load can still fill it. Press a block to find out what it is. Press an open gap to open the board for that truck, set to where and when it'll be free.`),
      ]),
      inLanes({ screen: "Truck tab", control: "today's log, and the pay card" }, [
        p(`Today's log lists every booking, delivery and stop, with the newest first. When a load is delivered, its ${term("pay-card", "pay card")} opens. It shows what the load paid, each cost, and what reached your account. Its <b>Next load</b> button opens the truck's card so you can get it rolling again.`),
      ]),
      h3("What now?"),
      p(`The What now? chip watches the whole fleet for trouble. It points out a truck that might miss a pickup or a deadline, with the claim that would cost you, or a truck that's sitting with nothing to do.`),

      h2("What it means for your decisions"),
      list([
        `<b>The best time to find the next load is before this one ends.</b> Book ahead (${link("delivery-windows", "Delivery windows", "booking-ahead")}) and the truck goes from delivered straight to its next pickup without sitting.`,
        `<b>Watch the open gaps.</b> An open stretch on the plan is a stretch when the truck isn't earning.`,
        `<b>Watch the chip, not the truck.</b> A truck that's on time doesn't need anything from you. Step in when its chip turns or What now? speaks up.`,
      ]),
      h2("Common mistakes"),
      list([
        `Planning by distance on the map and forgetting about nights and docks.`,
        `Letting a truck deliver and then sit until you happen to look. Book ahead, or let the dispatcher do it.`,
        `Ignoring a "Late" chip until the claim hits. Sometimes it's still cheaper to release the load, or to book a different next load.`,
      ]),
      h2("Read next"),
      list([
        `Before this: ${link("delivery-windows")}, ${link("docks-and-detention")}.`,
        `After this: ${link("hours-and-nights")}, then ${link("getting-paid")}.`,
        `Related: ${link("when-a-truck-sits")}, ${link("wear-and-repair")}, ${link("the-dispatcher-at-work")}.`,
      ]),
    ],
  });
};
