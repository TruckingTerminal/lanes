import { orLoads } from "../brokerrules.js";
import type { EconomyConfig } from "@lanes/config";
import { type GuidePage, n, p, pct, see, storyLink, table, ul } from "./util.js";
import { FLEET_START_EXTRA_FD } from "../game.js";
import { standInsSaid } from "../copy.js";
import { WIKI_SERVER } from "../copy-server.js";

const S = "Getting started";

/** population.humansOnly: no company run by the game in the shared world; a test world's stand-ins (game.ts openingPopulation). */
const humansOnly = (cfg: EconomyConfig): boolean => cfg.population.humansOnly?.enabled === true;

/**
 * Page batch P84, item A8: who pays what on the NPC lease. The lessor takes its share of each load's pay
 * (economics.ts grossKept), pays breakdown repairs on any leased truck (trips.ts breakDown bills only an owned one), and
 * insures its own (insurance.ts billInsurance and world.ts syncTruck leave the "npc" lease out), and the truck holds a fixed
 * condition (wear.ts condition); maintenance by the mile is charged on every truck (trips.ts payTripCosts). Priced by value
 * (freeEntry.leases.byValue), a week whose shares fall short of the minimum pays the difference (capacity.ts
 * chargeMinimumRent, economics.ts weeklyMinimumRentFd: weeklyShareOfValue of the lease's value, starterValueShare of a new
 * Workhorse and dry van at list).
 */
function leaseWords(cfg: EconomyConfig): string {
  const L = cfg.freeEntry.leases.byValue;
  const min = L.weeklyShareOfValue * L.starterValueShare * (cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van);
  return `The lessor keeps ${pct(cfg.costs.npcLeaseShareOfGross)} of every load. In return, it pays for the truck's insurance and breakdown repairs, and the truck stays in the same condition no matter how far you drive. You pay for the fuel and for upkeep by the mile.${L.enabled ? ` If the lessor's cut for a week comes to less than ${(L.weeklyShareOfValue * 100).toFixed(1)}% of what the lease says the truck is worth (about ${n(min)} FD), you pay the difference. So even if the truck sits all week, it costs you that much.` : ""}`;
}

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
        p(`LANES is one shared freight market. You run a carrier, which is a trucking company. You bid on loads, haul them, and grow from one leased truck into a fleet. ${humansOnly(cfg) ? "Every other company belongs to another player, and you're all competing" : "Every other company is a player or an AI, and you're all competing"} for the same freight.`) +
        p(`LANES is also a crypto game. FD, the money every load pays, is its crypto token, and ${see("token", "The token")} explains what that means.`) +
        p(`There's a story behind the freight. Machines used to run trucking, until a hack wiped out everything they knew in one night. People call it the Wipe. Now it takes a person to run a trucking company, and you're one of the first to start one. In a test world, the other companies are the game's own, there for you to practice against.${storyLink()}`) +
        p(`You start as an owner-operator, which means you own the company and drive the truck. You get one leased Workhorse with a dry van (a plain box trailer), ${n(cfg.company.startingGrantFd)} FD of starting money, and a seat behind the wheel. Your operating authority takes ${n(cfg.permits.carrierAuthorityFd)} FD of that on day one, so you have ${n(cfg.company.startingGrantFd - cfg.permits.carrierAuthorityFd)} FD in hand. ${leaseWords(cfg)}`) +
        ul([
          `<b>Day 1:</b> pick a home city, open Loads, choose a load near your truck, and bid on it or book it. Bids clear at ${hh(r1)} and ${hh(r2)} game time.`,
          cfg.guard.dispatcherDefaultOn
            ? `<b>Every day:</b> once you've bid on or booked your first load by hand, your dispatcher bids for idle trucks you don't bid on yourself. Set its rules on the Truck tab.`
            : `<b>Every day:</b> your dispatcher stays off until you turn it on, on the Truck tab. Bidding on or booking your first load by hand unlocks the switch. Once it's on, it bids for the idle trucks you don't bid on yourself, by the rules you set there.`,
          `<b>First goal:</b> your own truck. The used lot sells a worn one for about a quarter of the ${n(cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van)} FD a new rig costs. Your lease deposit counts toward it, and a purchase loan covers the rest. That's only the price. The first-truck card on Dealer names the cheapest sound truck and the cash it takes to sign, and Julia tells you how much you still need. Once you own your truck, the lessor stops taking a cut. See ${see("buying", "Buying trucks")}.`,
          `<b>Then:</b> more trucks, drivers to run them (${see("drivers", "Drivers")}), a dispatcher once you pass ${cfg.labor.owner.span} trucks (${see("dispatchers", "Dispatchers")}).`,
        ]) +
        p(`Your operating authority, which is your license to haul, is new. Some brokers won't load you until it's ${cfg.fraud.vetting.standard.minAuthorityDays} days old${orLoads(cfg, "you")}. The strictest ones want ${cfg.fraud.vetting.strict.minAuthorityDays} days and a track record. See ${see("vetting", "Vetting")}.`),
    },
    {
      id: "worlds",
      section: S,
      title: "The live world and test worlds",
      html:
        p(`<b>The live world</b> is shared by every player and runs on the real clock. A game day takes ${realDay} real hours, and a game year takes about ${Math.round((cfg.time.daysPerSeason * realDay) / 24)} real days. ${globalThis.__LANES_SERVER__ ? "It keeps running while you're away, and every order stands." : "It never pauses, nothing resets, and every order stands."} ${globalThis.__LANES_SERVER__ ? WIKI_SERVER.guide : "Your orders reach everyone and take effect about half a real minute later, at the same moment on every screen."}`) +
        p(`<b>A test world</b> is a private copy of the rules with only you and ${humansOnly(cfg) ? `${standInsSaid(cfg, "one-truck carriers the game runs in it")}, standing in for other players` : "the AI in it"}. You can pause it and run it up to a game day every two seconds. On the public test site your test world is kept in your browser. Starting a new one replaces it, and a test world from older rules can't be replayed.`) +
        p(`<b>Starts:</b> the live world only offers the owner-operator start. A test world also offers a small fleet: two used trucks and ${n(cfg.company.startingGrantFd + FLEET_START_EXTRA_FD - cfg.permits.carrierAuthorityFd)} FD.`) +
        p(`Every time your world loads, the game works it out again from the orders given in it. That's why it always comes out the same.`),
    },
    {
      id: "screen",
      section: S,
      title: "The screen and controls",
      html:
        ul([
          `<b>The map</b> shows every hub, the lanes between them, and the trucks on them: yours${humansOnly(cfg) ? " and other players'" : ", other players', and the AI's"}. Tap a hub to see its open loads; tap your truck to select it.`,
          `<b>Today</b> on the Truck tab (and the ticker along the bottom on a laptop) lists what just happened to your company: loads won and delivered, breakdowns, inspections, staff news.`,
          `<b>The tabs:</b> Truck (your trucks and the dispatcher), Loads (the board), Money (cash, what's owed, this week's costs, loans), and More: Julia, this Help, Company (your record), Ranks (the leaderboard: your place among the carriers), and the tabs still to come, which open when you can use them.`,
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
