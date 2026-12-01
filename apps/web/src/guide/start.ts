import type { EconomyConfig } from "@lanes/config";
import { type GuidePage, n, p, pct, see, table, ul } from "./util.js";

const S = "Getting started";

export function startPages(cfg: EconomyConfig): GuidePage[] {
  const [r1, r2] = cfg.time.boardRoundHours;
  const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
  const realDay = cfg.time.realHoursPerGameDayLive;
  return [
    {
      id: "start",
      section: S,
      title: "Your first week",
      html:
        p(`LANES is one shared freight market. You run a carrier: you bid on loads, haul them, and grow from one leased truck into a fleet. Every other company is a player or an AI competing for the same freight.`) +
        p(`You start as an owner-operator: one leased Workhorse with a dry van, ${n(cfg.company.startingGrantFd)} FD of starting money, and you behind the wheel. Your operating authority takes ${n(cfg.permits.carrierAuthorityFd)} FD of that on day one, so you have ${n(cfg.company.startingGrantFd - cfg.permits.carrierAuthorityFd)} FD in hand. The lessor keeps ${pct(cfg.costs.npcLeaseShareOfGross)} of every load and maintains the truck.`) +
        ul([
          `<b>Day 1:</b> pick a home city, open Loads, choose a load near your truck, and bid or book it. Bids clear at ${hh(r1)} and ${hh(r2)} game time.`,
          cfg.guard.dispatcherDefaultOn
            ? `<b>Every day:</b> after your first load by hand, your dispatcher bids for idle trucks you don't bid on yourself. Set its rules on the Truck tab.`
            : `<b>Every day:</b> your dispatcher stays off until you switch it on, on the Truck tab; your first load by hand unlocks the switch. Once on, it bids for the idle trucks you don't bid on yourself, by the rules you set there.`,
          `<b>First goal:</b> your own truck. The used lot sells a worn one for about a quarter of the ${n(cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van)} FD a new rig costs; your lease deposit counts toward it and a purchase loan covers the rest. That's only its price: the first-truck card on Dealer names the cheapest sound truck and the cash it takes to sign, and Julia says how much you still need. Owning ends the lessor's cut. See ${see("buying", "Buying trucks")}.`,
          `<b>Then:</b> more trucks, drivers to run them (${see("drivers", "Drivers")}), a dispatcher once you pass ${cfg.labor.owner.span} trucks (${see("dispatchers", "Dispatchers")}).`,
        ]) +
        p(`Your operating authority, the licence to haul, is new: some brokers won't load you until it is ${cfg.fraud.vetting.standard.minAuthorityDays} days old, the strictest not before ${cfg.fraud.vetting.strict.minAuthorityDays} days and a record. See ${see("vetting", "Vetting")}.`),
    },
    {
      id: "worlds",
      section: S,
      title: "The live world and test worlds",
      html:
        p(`<b>The live world</b> is shared by every player and runs on the real clock: a game day every ${realDay} real hours, a game year about every ${Math.round((cfg.time.daysPerSeason * realDay) / 24)} real days. It never pauses, nothing resets, and every order stands. Your orders reach everyone and take effect about half a real minute later, at the same moment on every screen.`) +
        p(`<b>A test world</b> is a private copy of the rules with only you and the AI in it. You can pause it and run it up to a game day every two seconds. On the public test site your test world is kept in your browser; starting a new one replaces it, and a test world from older rules can't be replayed.`) +
        p(`<b>Starts:</b> the live world only offers the owner-operator start. A test world also offers a small fleet: two used trucks and ${n(cfg.company.startingGrantFd + 20_000 - cfg.permits.carrierAuthorityFd)} FD.`) +
        p(`Your world is rebuilt from its own orders each time it loads, so it always comes out the same.`),
    },
    {
      id: "screen",
      section: S,
      title: "The screen and controls",
      html:
        ul([
          `<b>The map</b> shows every hub, the lanes between them, and the trucks on them: yours, other players', and the AI's. Tap a hub to see its open loads; tap your truck to select it.`,
          `<b>Today</b> on the Truck tab (and the ticker along the bottom on a laptop) lists what just happened to your company: loads won and delivered, breakdowns, inspections, staff news.`,
          `<b>The tabs:</b> Truck (your trucks and the dispatcher), Loads (the board), Money (cash, what's owed, this week's costs, loans), and More: Julia, this Help, Company (your record, the leaderboard), and the tabs still to come, each opening when it's useful.`,
        ]) +
        table(
          ["Control", "What it does"],
          [
            ["Drag / pinch / wheel", "Pan and zoom the map"],
            ["+ / − / 0", "Zoom in, out, fit the map"],
            ["F", "Full screen"],
            ["Space, 1–4", "Pause and set the speed (test worlds only)"],
          ],
        ),
    },
  ];
}
