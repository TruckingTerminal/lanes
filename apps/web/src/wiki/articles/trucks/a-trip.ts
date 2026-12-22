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
        out.push({ t, what: `Hours used up: the night's rest begins` });
        t += rest;
        nights++;
        shiftStart = t;
        driven = 0;
        broke = false;
        out.push({ t, what: `A fresh day's hours: back on the road` });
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
        notes.push("a fuel stop");
      }
      if (!broke && driven >= breakAt - 1e-6 && driven < limit - 1e-6 && left > 1e-9) {
        broke = true;
        pause += k.breakMinutes;
        notes.push("the driver's break");
      }
      if (pause > 0) {
        out.push({ t, what: `${notes.join(" and ")}, ${num(pause)} minutes` });
        t += pause;
      }
    }
    out.push({ t, what: to });
  };
  out.push({ t, what: "Booked at the round; the truck sets out empty for the pickup" });
  drive(emptyH * 60, "At the shipper: loading starts");
  t += mid(cfg.dwell.loadMinutes);
  out.push({ t, what: "Loaded: rolling for the receiver" });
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
      p(`Booking a load is a promise. The trip is keeping it. In LANES you don't drive the truck yourself: your driver does, by the rules of the road and the clock. Your job is to know what the truck is doing, what it will do next, and when to step in.`),
      fromZero(
        [
          p(`A real trip has a rhythm. The truck drives empty to the shipper (${term("deadhead")}), backs into a dock, waits while it's loaded, and sets off. The driver drives until the legal hours run out, sleeps, drives again, and backs into another dock at the other end. Paperwork changes hands, and the carrier gets paid.`),
          p(`Dispatchers spend their days watching that rhythm for every truck, because the moment one load ends is the moment the next one should start.`),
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
        { caption: "A truck's stages on one load. Its card names the first four; once delivered, it stands idle." },
      ),
      steps([
        `<b>To pickup.</b> The truck drives empty from where it stands to the shipper's town. These miles cost fuel and pay nothing. A load booked where the truck already stands starts loading at once.`,
        `<b>Loading.</b> At the shipper the truck waits for the load to be ${term("ready")} and for the dock to open, then loads, ${num(cfg.dwell.loadMinutes[0] / 60)} to ${hours(cfg.dwell.loadMinutes[1] / 60)}. ${link("docks-and-detention")} explains the waits.`,
        `<b>Loaded.</b> The long part. The driver drives the real roads within the legal hours, stops for a break, for fuel every ${mi(cfg.fuel.stopEveryMi)}, and for the night (${link("hours-and-nights")}).`,
        `<b>Unloading.</b> At the receiver it may wait for a slot or opening hours, then unloads, ${num(cfg.dwell.unloadMinutes[0] / 60)} to ${hours(cfg.dwell.unloadMinutes[1] / 60)}.`,
        `<b>Delivered.</b> The load is paid (${link("getting-paid")}), the trip's costs are settled, and the truck stands idle where it delivered, unless its next load is already booked, in which case it sets out for that one.`,
      ]),
      p(`Two more statuses turn up between loads: <b>running empty</b>, when a truck is sent somewhere without a load (to a busier market, or home), and <b>in the shop</b>.`),

      h2("One trip, hour by hour"),
      p(`Here's a trip worked through by the game's own rules. A truck wins a load at the ${clock(start)} round. The shipper is ${hours(emptyH)} away, the drive to the receiver is ${hours(loadedH, 1)} of driving (about ${mi(loadedH * k.avgMph)}), both docks are open when the truck arrives, and loading and unloading each take the middle of their range. Nothing breaks.`),
      table(
        ["When", "What happens"],
        trip.steps.map((s) => [when(s.t), s.what]),
        "Times at the nominal pace; real roads, the driver's pace and the docks move them.",
      ),
      timeline(
        trip.steps.filter((s, i) => i === 0 || /shipper|Loaded|rest begins|receiver|Delivered/.test(s.what)).map((s) => ({
          at: s.t / 60,
          label: /rest/.test(s.what) ? "Night" : /Delivered/.test(s.what) ? "Paid" : /Loaded/.test(s.what) ? "Rolling" : /shipper/.test(s.what) ? "Shipper" : /receiver/.test(s.what) ? "Receiver" : "Booked",
          tone: /Delivered/.test(s.what) ? ("good" as const) : /rest/.test(s.what) ? ("sun" as const) : undefined,
        })),
        { from: start, to: Math.ceil(trip.end / 60), unit: (h) => when(h * 60), caption: `About ${hours(total, 1)} from booking to payment, with ${num(trip.nights)} ${trip.nights === 1 ? "night" : "nights"} on the road.` },
      ),
      p(`Notice how much of the trip isn't driving. ${hours(emptyH + loadedH, 1)} at the wheel takes about ${hours(total, 1)} on the clock. That gap, the docks, the break, the fuel and the night, is why the ${term("deliver-by", "Deliver by")} deadline adds a full day for every day the drive runs into the next.`),
      julia(`A load that looks like a day and a half on the map is a day and a half of driving, not of time. I've watched better planners than either of us forget that.`),

      h2("What the trip costs, and when"),
      p(`When the load is delivered, the trip settles every mile driven for it, the empty miles to the shipper included, at the same moment the pay comes in. An empty run with no load settles when it ends. What it settles:`),
      list([
        `<b>Fuel</b> for every mile, empty or loaded, at the price where the truck fills up, plus a little more for mountain climbs, more again when loaded (${link("fuel")}).`,
        `<b>Tolls</b> on the roads the leg used (${link("roads-tolls-weather")}).`,
        `<b>The driver's pay</b> by the mile. When you drive the truck yourself, your pay stays in the company.`,
        `<b>Upkeep</b> by the mile: tires, oil, the steady wear of the road (${link("wear-and-repair")}).`,
      ]),
      p(`The nights don't wait for delivery: each one's idle fuel, and a space if the truck sleeps at a truck stop, is paid the night it's spent (${link("hours-and-nights")}).`),
      p(`Insurance and a truck's other fixed costs aren't trip costs: they come with the weekly bill whether the truck moves or not (${link("the-weekly-bill")}). That's why a parked truck still costs money.`),

      h2("What you can do while it rolls"),
      list([
        `<b>Before loading</b> you can release the load, at a claim (${link("delivery-windows", "Delivery windows", "releasing-a-load")}).`,
        `<b>Once loaded</b>, the load rides to its receiver. There's no turning back with someone else's freight aboard.`,
        `<b>Book its next load</b> any time, so it rolls straight on after delivery.`,
        `<b>A truck running empty</b> without a load (sent to a busier market, or home) can be turned for home from where it is.`,
      ]),

      h2("What can change the plan"),
      list([
        `<b>A breakdown</b> stops the truck ${num(bd.delayHours[0])} to ${hours(bd.delayHours[1])}. On a truck you own you also pay for the repair; major repairs on the lessor's truck are the lessor's. Worn trucks break down far more often (${link("wear-and-repair")}).`,
        `<b>Weather.</b> In winter a mountain pass can close for a few hours under a chain law (${link("roads-tolls-weather")}).`,
        `<b>Inspections.</b> A weigh station or a roadside stop may pull the truck in, and a serious problem orders it off the road until fixed (${link("inspections")}).`,
        `<b>A slow dock or a missed slot</b> costs hours at either end.`,
        `<b>A breakdown before pickup</b> can put the load out of reach. Then the dispatcher releases it, or you are asked to release or keep it (${link("delivery-windows", "Delivery windows", "releasing-a-load")}).`,
      ]),

      h2("From one trip to the next"),
      p(`A truck's week is a chain of trips, and the money is made in the joins. Every hour between a delivery and the next pickup is an hour of costs and no pay. Three habits close the gaps:`),
      list([
        `<b>Book ahead.</b> The next load booked while this one rolls means the truck sets out for it the minute it's empty.`,
        `<b>Mind where it ends.</b> A load into a town few loads leave is a cheap trip followed by an expensive wait (${link("reload-odds")}). The load's sheet says when a destination is one of those, and how long your own trucks have sat there before.`,
        `<b>Let the dispatcher cover the hours you're away.</b> It plans the next load once a truck is nearly free (${link("you-vs-your-dispatcher")}).`,
      ]),

      h2("Where it is in the game"),
      inLanes({ screen: "Truck tab", control: "a truck's row" }, [
        p(`Press a truck's row to open its card: where it is, its load, its next days and its buttons. While a truck is loaded, its card shows the lane and miles, a bar that fills as it goes, the <b>ETA</b> with an <b>On time</b> or <b>Late</b> chip, and <b>tonight's stop</b> as planned: a truck stop, a rest area, a town, or the shoulder, with its ticket named ahead.`),
        p(`The <b>Hours left</b> bar says how many of today's driving hours remain, or when the driver rolls again. A truck at a dock for hours says until when.`),
      ]),
      inLanes({ screen: "Truck tab", control: "The next three days" }, [
        p(`One row per truck across the next three days, now at the left. A block for the load under way and one for the load booked after it, each with the town it ends in. Stripes are rest, dots a wait at a dock, slants empty miles. After the last block comes the gap, marked <b>Open</b> while a load can fill it. Press a block to hear what it is; press an open gap to open the board for that truck, from where and when it comes free.`),
      ]),
      inLanes({ screen: "Truck tab", control: "today's log, and the pay card" }, [
        p(`Today's log lists every booking, delivery and stop, newest first. When a load is delivered its ${term("pay-card", "pay card")} opens: what the load paid, each cost, and what reached your account. Its <b>Next load</b> button opens the truck's card so it can roll again.`),
      ]),
      h3("What now?"),
      p(`The What now? chip watches for trouble across the fleet: a truck that may miss a pickup or a deadline, with the claim it would cost, or a truck that sits with nothing to do.`),

      h2("What it means for your decisions"),
      list([
        `<b>The best time to find the next load is before this one ends.</b> Book ahead (${link("delivery-windows", "Delivery windows", "booking-ahead")}) and the truck goes from delivered to empty-to-pickup without sitting.`,
        `<b>Watch the open gaps.</b> An open stretch on the plan is a stretch with no pay.`,
        `<b>Watch the chip, not the truck.</b> A truck on time needs nothing from you. Step in when its chip turns or What now? speaks up.`,
      ]),
      h2("Common mistakes"),
      list([
        `Planning by map distance and forgetting the nights and docks.`,
        `Letting a truck deliver and sit until you next look. Book ahead, or let the dispatcher do it.`,
        `Ignoring a "Late" chip until the claim lands. Sometimes a release or a different next load is still cheaper.`,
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
