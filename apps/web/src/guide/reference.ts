import type { EconomyConfig } from "@lanes/config";
import { type GuidePage, n, p, pct, see, table } from "./util.js";
import { dutyDayWords } from "./operations.js";

const S = "Reference";

/**
 * Docs batch W90: the three trucking words, the Guide's glossary and the wiki's alike (wiki/glossary.ts firstTerms). A
 * load's Headhaul or Backhaul mark is the engine's loadHaul: the two markets' Reload words for the trailer (freight.ts
 * reloadGrade), the destination's better (a backhaul) or worse (a headhaul). The cheap way out says dispatcher.backhaul
 * both ways: with it on, the rule bids the load's ceiling at the round and books at Book now between rounds
 * (standingOrders.ts priceBackhaul, board.ts lookPick).
 */
export function glossaryHaul(cfg: EconomyConfig): { headhaul: string; backhaul: string; deadhead: string; reload: string; cheapOut: string } {
  return {
    headhaul: "A loaded run into a slower market than the one you're leaving. It pays well, partly because the trip back out won't. A load marked Headhaul ends where the Reload word is worse than where it starts.",
    backhaul: "The run back out of a slow market toward a busier one. It pays less, but carriers take it anyway to get the truck back to where the freight is. A load marked Backhaul ends where the Reload word is better than where it starts.",
    deadhead: "Miles you drive empty: to a pickup, home, or out of a slow market. They cost you fuel and don't pay anything.",
    reload: `The word on a load's "Reload at" line: good, fair or poor. It tells you how easily a truck finds its next load where this one ends.`,
    cheapOut:
      cfg.dispatcher.backhaul?.enabled === true
        ? "A box on the dispatcher's card. If you check it, a truck with nothing booked can take a cheap load when no load in reach pays its floor. The load has to head toward a market where the truck won't wait as long. The truck bids the load's ceiling at the round, and it never loses more than driving there empty would cost."
        : `A box on the dispatcher's card. It lets a truck that's been sitting, or whose driver has been away from home a long time, take a load a little under break-even, by ${pct(cfg.dispatcher.limits.cheapOutShare)} at most, to get to a busier market.`,
  };
}

export function referencePages(cfg: EconomyConfig): GuidePage[] {
  const [r1, r2] = cfg.time.boardRoundHours;
  const haul = glossaryHaul(cfg);
  return [
    {
      id: "numbers",
      section: S,
      title: "Numbers at a glance",
      html: table(
        ["", ""],
        [
          ["A game day (live)", `${cfg.time.realHoursPerGameDayLive} real hours`],
          ["Board rounds", `${String(r1).padStart(2, "0")}:00 and ${String(r2).padStart(2, "0")}:00`],
          // What the player sees: the grant less the authority filing fee taken at the start (diary 1, row 28).
          ["Starting cash", `${n(cfg.company.startingGrantFd - cfg.permits.carrierAuthorityFd)} FD (a ${n(cfg.company.startingGrantFd)} FD grant, minus the ${n(cfg.permits.carrierAuthorityFd)} FD authority filing)`],
          ["NPC lease", `${pct(cfg.costs.npcLeaseShareOfGross)} of each load's pay`],
          ["Workhorse + dry van, list", `${n(cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van)} FD`],
          ["Dealer lead time", `${cfg.dealerDelivery.baseDays}+ days`],
          ["Driving per duty day", `${cfg.hos.drivingHoursPerDay} h solo, ${cfg.safety.hos.teamHours} h team${cfg.hos.restHours > 0 ? `; back ${cfg.hos.restHours} h after the truck last drove` : ""}`],
          // Page batch P84, part 2 (e): trips run at the road's pace (trips.ts), not hos.avgMph, a fallback.
          ["Road speed", `${cfg.roads.routing.mph[0]} mph interstate, ${cfg.roads.routing.mph[1]} mph two-lane${cfg.roads.terrain.enabled ? `, ${cfg.roads.terrain.mountainMph} mph on grades` : ""}`],
          ["Diesel base", `${cfg.fuel.baseFd.toFixed(2)} FD/gal`],
          ["Driver market pay", `${cfg.labor.driver.payPerMile[0].toFixed(2)}–${cfg.labor.driver.payPerMile[1].toFixed(2)} FD/mi`],
          ["Dispatcher pay (full span)", `${n(cfg.labor.dispatcher.payPerWeek[0])}–${n(cfg.labor.dispatcher.payPerWeek[1])} FD/wk`],
          ["Insurance base", `${n(cfg.insurance.baseAnnualPerTruck)} FD per truck per year`],
          ["Yard rent base", `${cfg.homeBase.yardPerTruckWeek} FD per truck per week`],
          ["Trucks you dispatch yourself", cfg.labor.owner.span],
          ["Truck cap per company", cfg.company.maxTrucks],
          ["Insolvency", `${n(cfg.insolvency.debtLimitFd)} FD in the red, ${cfg.insolvency.weeksInDebt} weeks in a row`],
          ["Token launch", `end of year ${cfg.token.betaYears}`],
        ],
      ),
    },
    {
      id: "glossary",
      section: S,
      title: "Glossary",
      html: table(
        ["Term", "Meaning"],
        [
          ["Backhaul", haul.backhaul.replace(/\.$/, "")],
          ["Break-even", "The rate per mile that just covers a load's costs, including the empty miles before and after"],
          ["Ceiling", "The most a poster will pay per mile for a load"],
          [
            "Claim",
            cfg.windows.enabled
              ? `What a carrier pays when a load goes wrong. For a late delivery (${pct(cfg.windows.lateClaimShare)}) or a no-show (${pct(cfg.windows.noShowClaimShare)}), it's a share of the load's pay. It goes to the load's broker or shipper when that's a company (${cfg.population.humansOnly?.enabled === true ? "a player's" : "a player's, or one of the game's own brokerages"}). Otherwise it goes to the game. For a release (${pct(cfg.windows.cancelClaimShare.early)}, or ${pct(cfg.windows.cancelClaimShare.urgent)} in the last days), it always goes to the game, since the load goes back on the board. Each one is also a mark on the record, ${cfg.windows.claimsInFull ? "and it's paid in full, like any bill, even into the red (a company that's owed one gets at most what the carrier had, and the rest goes to the game)" : "and none is more than the carrier has"}. For a spoiled load, it's ${pct(cfg.commodities.spoilClaimShare)} of its value`
              : `What a carrier pays for a spoiled load: ${pct(cfg.commodities.spoilClaimShare)} of its value`,
          ],
          ["Cheap way out", haul.cheapOut.replace(/\.$/, "")],
          ["Deadhead", haul.deadhead.replace(/\.$/, "")],
          // Page batch P84, item A3: with detention.fromOpening on it never pays (guide/operations.ts DETENTION_NONE).
          ...(cfg.detention.enabled ? [["Detention", cfg.detention.fromOpening === true ? "In real trucking, hourly pay for a truck that's held at a dock past its free hours. LANES doesn't pay it today, so time at a dock just costs you the hours" : `Pay for waiting at a closed dock: ${n(cfg.detention.fdPerHour)} FD an hour past ${cfg.detention.freeHours} free hours, from the load's poster`]] : []),
          ...(cfg.windows.enabled ? [["Delivery window", "A load's times: when it's ready, when its pickup closes, and the deadline to deliver it"]] : []),
          ["Duty day", dutyDayWords(cfg)],
          ...(cfg.token.payment.enabled && cfg.token.payment.factoring.contract.enabled ? [["Factoring", `A contract with an outside company that pays every invoice on delivery and keeps a share (${see("paid", "Getting paid")})`]] : []),
          ["FD", "Freight Dollars, the game's money and its crypto token"],
          ["FSC", "Fuel surcharge, paid on top of the linehaul rate"],
          ["Garaging", "Where a carrier is based, for insurance"],
          ["Headhaul", haul.headhaul.replace(/\.$/, "")],
          ["Hot load", "Freight with a tight window, at a premium"],
          ["Load-to-truck ratio", "Loads posted compared with trucks available nearby. The higher it is, the tighter the market and the better the rates"],
          ["Miles", "Points earned for hauling well, converted to the airdrop at launch"],
          ...(cfg.token.payment.enabled ? [[`Net ${cfg.token.payment.termsDays}`, `Paid ${cfg.token.payment.termsDays} days after delivery, as shippers pay a truck you own`]] : []),
          ["Out of service", "Ordered off the road at an inspection until a problem is fixed"],
          ...(cfg.token.payment.enabled ? [["Quick pay", `Each load paid on delivery, minus ${pct(cfg.token.payment.quickPayPct)}`]] : []),
          ["Reload", haul.reload.replace(/\.$/, "")],
          ["Reload odds", "How easily a truck finds its next load after delivering at a hub"],
          ...(cfg.token.settlementFee?.enabled ? [["Settlement fee", `${pct(cfg.token.settlementFee.share)} of a carrier's pay for each load, and of every sale between companies. It's gone for good`]] : []),
          ["Span", "How many trucks a dispatcher can run"],
          ...(cfg.standing.enabled ? [["Standing", `A market's scorecard on you, tier 1 to ${cfg.standing.loadFloors.length}, from its own loads you've hauled (${see("standing", "Standing with shippers")})`]] : []),
          ["Standing orders", "Your dispatcher's rules for bidding and moving trucks"],
          ["Vetting", "A poster's requirements for who can haul its freight"],
        ],
      ),
    },
    {
      id: "faq",
      section: S,
      title: "Questions",
      html:
        p(`<b>Why did I lose a bid at a lower rate than the winner?</b> Price is ${pct(cfg.board.scoreWeights.price)} of the score. Reputation, empty miles and the home-market edge make up the rest.`) +
        p(`<b>Why are my trucks sitting idle?</b> ${cfg.guard.dispatcherDefaultOn ? "" : "Your dispatcher might be off. It stays off until you switch it on, on the Truck tab. If it's already on, it's one of these: "}${cfg.guard.dispatcherDefaultOn ? "No" : "no"} freight in range that clears your floor, no driver, a driver on days off, or more trucks than your dispatch team can run (the Staff tab says which).`) +
        p(`<b>Why did my insurance go up?</b> Your insurer sets a new price each time the policy renews. Check the Company tab for your record, garaging and the market. A serious crash or a bad rating changes the price right away.`) +
        p(`<b>Can I pause the live world?</b> No. Only test worlds pause. See ${see("worlds", "The live world and test worlds")}.`) +
        p(`<b>Is a hired dispatcher better than me?</b> No. The bids you place by hand can always beat theirs. See ${see("dispatch", "You against your dispatcher")}.`),
    },
  ];
}
