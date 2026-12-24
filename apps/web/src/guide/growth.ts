import type { EconomyConfig } from "@lanes/config";
import { garagingFactor, hubs } from "@lanes/data";
import { EQUIPMENT } from "@lanes/engine";
import { type GuidePage, h, n, p, pct, see, table, ul } from "./util.js";

const S = "Growing the company";

/** Whether Equipment Finance writes loans (pools.ts poolsOn and equipmentFinance.closedWithPools): the pools stand down while factoring contracts run. */
export const equipmentFinanceLends = (cfg: EconomyConfig): boolean =>
  !cfg.equipmentFinance.closedWithPools || (cfg.token.pools.enabled && !(cfg.token.payment.enabled && cfg.token.payment.factoring.contract.enabled));

/**
 * Page batch P31, item A: equipmentFinance.purchase.cure, as the guide says it (purchaseLoans.ts weeklyPurchaseLoans,
 * cureLoan): the check that defaults the loan takes no truck; until the next weekly check, what the missed payments left
 * unpaid and the late fee (`lateFeeShare` of it, from the config) restore it from cash, and the credit record counts the
 * payment as late; unpaid, the lender takes the truck from that check (at it if the truck stands idle or parked at a hub,
 * else, with `atDelivery`, when it next delivers, or at the first weekly check that finds it so).
 */
export const cureSentence = (missed: number, lateFeeShare: number, atDelivery: boolean): string =>
  `<b>Miss ${missed} payments</b> and the loan defaults, but the lender takes nothing at that check. You have until the next weekly check to pay, from cash, what the missed payments left unpaid and a late fee of ${pct(lateFeeShare)} of it; then the loan goes on as before. Your credit record counts that payment as late. Unpaid by then, the lender takes the truck: at that check if it's idle or parked at a hub, or else ${atDelivery ? "when it next delivers, once that load is paid" : "at the first weekly check that finds it so"}. It takes it at its market value, and your stake covers what that doesn't.${atDelivery ? " A load booked ahead for it goes back on the board with no claim on you." : ""}`;

/**
 * Page batch P32, item E: equipmentFinance.lenderHoldsTruck, as the guide says it (finance.ts loanHoldBlock; market.ts
 * loanFloorFd, with the market's fee `feePct` from the config; dealerships.ts tradeInLoanBlock; purchaseLoans.ts payOffLoan).
 */
export const lenderHoldsSentence = (feePct: number): string =>
  `<b>The lender holds a truck with a loan on it</b> until the loan is paid off: it can't be leased out or scrapped, a trade-in has to cover what its loans owe, and so does its lowest price on the used market, after the ${pct(feePct)} fee. What it brings pays its loans first. You can pay a purchase loan off early from cash, its balance and a week's interest, and its stake comes back to you.`;

export function growthPages(cfg: EconomyConfig): GuidePage[] {
  const L = cfg.freeEntry.leases;
  const d = cfg.dealerDelivery;
  const ef = cfg.equipmentFinance;
  const hb = cfg.homeBase;
  const starters = hubs.filter((x) => x.isStarter);
  // freight.openMap: a company starts only at an open starter (game.ts joinCompany, closedHubRefusal); the ones open on the
  // world's first day are the map's `start` hubs that are starters, in the config's order (as the wiki names them). The
  // busiest of those, or of every starter with the map off, by the engine's freight a round (demand.ts hubDemandPerRound)
  // before the day's season, sector, weather and dials: the hub's weight times each trailer's share of the freight times
  // the hub's outbound strength for that trailer.
  const om = cfg.freight.openMap;
  const openAtStart = om?.enabled === true ? om.start.flatMap((id) => starters.filter((x) => x.id === id)) : starters;
  const freight = (x: (typeof starters)[number]): number => x.weight * EQUIPMENT.reduce((s, eq) => s + cfg.freight.equipmentShare[eq] * x.imbalance[eq], 0);
  const busiest = openAtStart.reduce((a, b) => (freight(b) > freight(a) ? b : a), openAtStart[0]!);
  const names = (xs: readonly { name: string }[]) => (xs.length > 1 ? `${xs.slice(0, -1).map((x) => x.name).join(", ")} and ${xs.at(-1)!.name}` : (xs[0]?.name ?? ""));
  return [
    {
      id: "home",
      section: S,
      title: "Choosing a home hub",
      html:
        p(`You pick a home hub when you start: ${om?.enabled === true ? `one of the starter hubs the map has opened (${names(openAtStart)} on the world's first day, the others as the map opens them)` : `one of the ${starters.length} starter hubs`}. Your trucks start there, new and leased trucks are delivered there${cfg.assets.handOverAtTruck && cfg.businesses.enabled ? " (one bought at a player's dealership waits at that dealership's hub)" : ""}, and it sets three costs and one edge.`) +
        ul([
          `<b>Local edge:</b> shippers favor carriers with a yard nearby. Loads from within ${cfg.map.nearbyRadiusMi} miles of your home score ${(hb.preference * 100).toFixed(0)} points higher (out of 100) when your hub has its fair share of carriers, up to ${(hb.preference * hb.preferenceClamp[1] * 100).toFixed(0)} when it's wide open and as little as ${(hb.preference * hb.preferenceClamp[0] * 100).toFixed(0)} when it's crowded.`,
          `<b>Crowding</b> is the carriers based at a hub against its fair share of all carriers by freight volume. ${busiest.name} has the most freight${om?.enabled === true ? " of the starters open on the world's first day" : ""}, and it can also have the most competition.`,
          `<b>Yard rent:</b> ${hb.yardPerTruckWeek} FD a week for each truck past your first × the metro factor (${hb.yardTier[0]} + ${hb.yardTier[1]} × the hub's freight size) × crowding (within ×${hb.yardCrowdClamp[0]}–${hb.yardCrowdClamp[1]}). Parked trucks pay it too.`,
          `<b>Insurance garaging:</b> premiums follow each state's lawsuit climate. See ${see("insurance", "Insurance")}.`,
        ]) +
        table(
          ["Hub", "Outbound van / reefer / flatbed", "Insurance"],
          starters.map((x) => [x.name, `${x.imbalance.van} / ${x.imbalance.reefer} / ${x.imbalance.flatbed}`, `×${(garagingFactor[x.id] ?? 1).toFixed(2)}`]),
        ) +
        p(`Outbound above 1 means a market ships more than it takes in: easy reloads. Below 1, trucks pile up and outbound pays little. The join screen shows each hub's crowding and yard rent live.`),
    },
    {
      id: "leasing",
      section: S,
      title: "Leasing",
      html: ul([
        ...(L.byValue.enabled
          ? [
              `<b>Your first truck</b> is an NPC lease: a Workhorse with a dry van, which the lease values at ${pct(L.byValue.starterValueShare)} of a new rig (about ${n(L.byValue.starterValueShare * (cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van))} FD at list). The lessor takes ${pct(cfg.costs.npcLeaseShareOfGross)} of every load's pay, pays the truck's breakdown repairs and its insurance, and keeps its condition steady; the upkeep by the mile is yours. A week whose shares come to less than ${(L.byValue.weeklyShareOfValue * 100).toFixed(1)}% of the truck's value pays the difference.`,
              `<b>The deposit.</b> The lessor holds back ${pct(L.byValue.escrowShareOfPay)} of each load's pay until it holds ${pct(L.byValue.depositShare)} of the truck's value (about ${n(L.byValue.depositShare * L.byValue.starterValueShare * (cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van))} FD). It isn't a cost: it's yours${L.byValue.depositToPurchase ? ", and it counts toward your first truck of your own, released into your account when you buy" : ", paid back when the truck goes back"}.`,
              `<b>Extra leases</b>, once you own a truck: a new Workhorse with any trailer, a deposit of ${pct(L.byValue.depositShare)} of its value paid up front and refunded when it goes back, the same ${pct(cfg.costs.npcLeaseShareOfGross)}, at least ${(L.byValue.weeklyShareOfValue * 100).toFixed(1)}% of its value a week (and never under ${n(L.minWeeklyFd)} FD), a ${L.minTermDays}-day minimum term, up to ${L.maxPerCompany} at a time. The lessor pays their breakdown repairs; you hire a driver for each and insure it.`,
            ]
          : [
              `<b>Your first truck</b> is an NPC lease: a Workhorse with a dry van. The lessor takes ${pct(cfg.costs.npcLeaseShareOfGross)} of every load's pay, pays the truck's breakdown repairs and its insurance, and keeps its condition steady; the upkeep by the mile is yours.`,
              `<b>Extra leases</b>, once you own a truck: any trailer, no money down, the same ${pct(cfg.costs.npcLeaseShareOfGross)}, at least ${n(L.minWeeklyFd)} FD a week, a ${L.minTermDays}-day minimum term, up to ${L.maxPerCompany} at a time. The lessor pays their breakdown repairs; you hire a driver for each and insure it.`,
            ]),
        `The lessor's fleet grows when nearly all of it is out and freight is going uncovered, and shrinks when leases come back, so in a boom you may find none left.`,
      ]),
    },
    {
      id: "buying",
      section: S,
      title: "Buying trucks",
      html:
        table(
          ["", "List price", "mpg", "Breakdowns", "Maintenance FD/mi"],
          (["workhorse", "highwayPro", "flagship"] as const).map((t) => [
            t === "workhorse" ? "Workhorse" : t === "highwayPro" ? "Highway Pro" : "Flagship",
            `${n(cfg.dealerFd.tractor[t])} FD`,
            cfg.tractors[t].mpg,
            `×${cfg.tractors[t].breakdownMult}`,
            cfg.tractors[t].maintPerMile.toFixed(2),
          ]),
        ) +
        p(`Trailers: dry van ${n(cfg.dealerFd.trailer.van)} FD, reefer ${n(cfg.dealerFd.trailer.reefer)}, flatbed ${n(cfg.dealerFd.trailer.flatbed)}.`) +
        h("Prices move") +
        p(`Each tractor tier and trailer type has its own price index. Every month it moves a third of the way toward a target: up ${pct(cfg.dealerPrices.backlogWeight)} as the dealer's backlog doubles the wait, up as supply runs short (fewer than ${pct(cfg.dealerPrices.scarceBelow)} of the cap left) and down when there's plenty, within ×${cfg.dealerPrices.range[0]}–${cfg.dealerPrices.range[1]} of list. Used values move with new prices. Buying into a boom costs more.`) +
        h("Delivery and supply") +
        ul([
          ...(cfg.costs.salesTax.enabled ? [`<b>Sales tax</b> of ${pct(cfg.costs.salesTax.pct)} is added to every truck, trailer and facility you buy, new or used.`] : []),
          ...(cfg.costs.newEquipmentTax.enabled
            ? [
                `<b>New equipment tax</b> of ${pct(cfg.costs.newEquipmentTax.pct)} is added to every new tractor and new trailer, on top of the sales tax. Used ones don't pay it.${cfg.costs.newEquipmentTax.financed ? " On a purchase loan it goes into the loan with the price; the sales tax is still cash." : ""}${cfg.costs.newEquipmentTax.firstNewFree ? " Your first new truck, with its trailer, is free of it." : ""}${cfg.costs.newEquipmentTax.scrapCredit.enabled ? ` Scrap a tractor or trailer you've had ${cfg.costs.newEquipmentTax.scrapCredit.heldDays} days or more, and the next new one you buy within ${cfg.costs.newEquipmentTax.scrapCredit.goodForDays} days is free of it too.` : ""}`,
              ]
            : []),
          `You pay when you order. The truck arrives ${d.baseDays} days later, plus a day for every ${n(1 / d.daysPerPendingOrder)} trucks already on order nationally (up to ${d.maxDays}). Orders placed in a boom often land as it turns.`,
          `Supply is capped: ${n(cfg.tractors.workhorse.pocCap)} Workhorses, ${n(cfg.tractors.highwayPro.pocCap)} Highway Pros and ${n(cfg.tractors.flagship.pocCap)} Flagships in the whole world. ${pct(cfg.starterReserveShare)} of Workhorses and dry vans are held for companies buying their first truck.`,
          ...(cfg.assets.expedite.enabled
            ? [`<b>Early delivery.</b> A new truck or trailer on order from the dealer can be brought forward to its earliest open slot, for a fee: ${(cfg.assets.expedite.feePerWeekSaved * 100).toFixed(1)}% of its price for each week saved, at least ${n(cfg.assets.expedite.minFeeFd)} FD and at most ${pct(cfg.assets.expedite.maxFeeShare)} of the price. You pay at once and it's never refunded. It's never sooner than ${cfg.assets.expedite.floorDays} days from paying, and slots each week are limited, so nobody else's date moves.`]
            : []),
          cfg.assets.handOverAtTruck
            ? `<b>The hand-over.</b> A truck you buy waits at your home hub (at a player's dealership, at its hub). Ordering a first truck while on the NPC lease replaces the lease at the hand-over: the leased truck must stand idle at that hub, and the lease and its cut run until then. With your dispatcher on, the leased truck takes no new load once its replacement is ready and runs there empty; with it off, you drive it there. A company can run up to ${cfg.company.maxTrucks} trucks.`
            : `Ordering a first truck while on the NPC lease replaces the lease when it arrives. A company can run up to ${cfg.company.maxTrucks} trucks.`,
        ]),
    },
    {
      id: "used",
      section: S,
      title: "The used market",
      html:
        p(`List an idle owned truck at an asking price, a floor, and a weekly price cut; a buyer gets it today, where it stands. The seller gets ${pct(1 - cfg.usedMarket.feePct)} and the ${pct(cfg.usedMarket.feePct)} fee is gone for good.`) +
        // Page batch P85a, item 9: the value model as the engine runs it (dealer.ts truckValue). Assets on: the tractor's own
        // (wear.ts tractorMarketValue: its life used, the larger of its miles against assets.tractor.lifeMi and its rebuilds
        // worn through, and its age, down to its scrap share of list, then wear; at list times the dealer's index), plus a
        // trailer of the owner's, valued the same way and aging at half the rate (trailerMarketValue). Off: marketValue.
        (cfg.assets.enabled
          ? p(
              `A tractor's value falls with the share of its life used, its miles against ${n(cfg.assets.tractor.lifeMi)} or how far it is through its ${cfg.assets.tractor.maxRebuilds} rebuilds, whichever is further on, and ${pct(cfg.depreciation.perYear)} a year with age, down to its scrap value of ${pct(cfg.assets.tractor.scrapShare)} of list; then up to ${pct(cfg.depreciation.conditionWeight)} more comes off for wear. All of it is against the tractor's list price as the dealer prices it today. A trailer of your own is valued the same way against its own life (${n(cfg.assets.trailer.lifeMi.van)} miles for a dry van, ${n(cfg.assets.trailer.lifeMi.reefer)} for a reefer, ${n(cfg.assets.trailer.lifeMi.flatbed)} for a flatbed), ages half as fast, and adds its value to the truck that pulls it.`,
            )
          : p(`A truck's value falls with mileage (to ${pct(cfg.depreciation.floorPct)} of new at ${n(cfg.depreciation.lifetimeMiles)} miles), ${pct(cfg.depreciation.perYear)} a year with age, and up to ${pct(cfg.depreciation.conditionWeight)} more for wear, all against what the same truck costs new today.`)),
    },
    {
      id: "finance",
      section: S,
      title: ef.purchase.enabled ? "Loans" : "Equipment Finance",
      html:
        (ef.purchase.enabled
          ? h("Buying on credit") +
            ul([
              `<b>A purchase loan</b> buys a truck, new or used, with the lender paying what you don't put down. You put down ${pct(ef.purchase.downShare[0])}–${pct(ef.purchase.downShare[1])} of the price, lock a stake of ${pct(ef.purchase.stakeShare)} of the loan until it's repaid, and pay it back weekly at ${(ef.purchase.weeklyRate[0] * 100).toFixed(1)}–${(ef.purchase.weeklyRate[1] * 100).toFixed(1)}% interest over ${ef.purchase.termWeeks} weeks. The cash at signing is the down payment, the stake${cfg.costs.salesTax.enabled ? " and the sales tax" : ""}.`,
              `<b>Your credit score</b> (0–100) sets the down payment, the rate and how many loans you may carry: ${ef.purchase.maxLoans[0]} at the strongest, ${ef.purchase.maxLoans[1]} at the weakest. It rises as you pay on time and as your authority ages, and falls with open claims, a bankruptcy, a revocation, or thin cash against what you owe.`,
              ...(ef.purchase.collateral.enabled
                ? [
                    `<b>The truck matters too.</b> One over ${ef.purchase.collateral.freeYears} years old needs ${pct(ef.purchase.collateral.downPerYear)} more down for each year past that, and one past ${n(ef.purchase.collateral.freeMiles)} miles ${pct(ef.purchase.collateral.downPer100kMi)} more for each 100,000 miles, up to ${pct(ef.purchase.collateral.maxDownShare)} down in all; an older truck's rate is a little higher and its loan shorter, paid off by the time it's ${ef.purchase.collateral.payoffYears} years old. Over ${ef.purchase.collateral.declineOverYears} years or ${n(ef.purchase.collateral.declineOverMiles)} miles, it's cash only. A company under ${ef.purchase.collateral.newBusiness.years === 1 ? "a year" : `${ef.purchase.collateral.newBusiness.years} years`} old puts ${pct(ef.purchase.collateral.newBusiness.downAdd)} more down.`,
                  ]
                : []),
              // Page batch P31, item A: equipmentFinance.purchase.cure, a week to restore a loan in default (cureSentence).
              ef.purchase.cure?.enabled === true
                ? cureSentence(ef.purchase.missedToDefault, ef.purchase.cure.lateFeeShare, ef.purchase.seizeAtDelivery === true)
                : // Page batch P30, item 8: equipmentFinance.purchase.seizeAtDelivery, the truck taken at its next delivery too.
                  ef.purchase.seizeAtDelivery === true
                  ? `<b>Miss ${ef.purchase.missedToDefault} payments</b> and the loan defaults: the lender takes the truck when it next delivers, once that load is paid, or at a weekly check that finds it idle at a hub, whichever comes first, at its market value, and your stake covers what that doesn't. A load booked ahead for it goes back on the board with no claim on you.`
                  : `<b>Miss ${ef.purchase.missedToDefault} payments</b> and the loan defaults: the lender takes the truck the next time it's idle at a hub, at its market value, and your stake covers what that doesn't.`,
              // Page batch P32, item E: equipmentFinance.lenderHoldsTruck.
              ...(ef.lenderHoldsTruck === true ? [lenderHoldsSentence(cfg.usedMarket.feePct)] : []),
            ])
          : "") +
        (equipmentFinanceLends(cfg)
          ? h("Equipment Finance") +
            ul([
              `<b>Borrow</b> up to ${pct(ef.maxLoanToValue)} of an owned truck's value${ef.netOfPurchaseLoans ? ", less what you still owe on it," : ""} at ${pct(ef.weeklyRate)} a week, repaid over ${ef.termWeeks} weeks.`,
              `<b>Miss ${ef.missedPaymentsToRepossess} payments</b> and the truck is repossessed and sold.`,
              // Page batch P32, item E: equipmentFinance.lenderHoldsTruck (finance.ts leaseHoldBlock).
              ...(ef.lenderHoldsTruck === true ? [`A truck offered for lease, leased out or listed for sale can't be borrowed against until it's back.`] : []),
            ])
          : p("Equipment Finance, which lends against a truck you already own, writes no new loans in this world for now.")),
    },
    {
      id: "overhead",
      section: S,
      title: "Overhead and parking",
      html:
        p(`Running a fleet costs more than its trucks. Each week every truck past your third pays overhead by bracket:`) +
        table(
          ["Truck number", "FD a week each"],
          cfg.fleetOverhead.brackets.map((b, i, all) => [`${b.fromTruck}${all[i + 1] ? `–${all[i + 1]!.fromTruck - 1}` : "+"}`, n(b.weeklyFd)]),
        ) +
        p(`A <b>parked</b> truck is off the road: no overhead, no insurance, no driver needed, but it still pays yard rent, and an owned truck unused for ${cfg.costs.idleFeeAfterDays}+ days pays ${cfg.costs.idleFeePerDay} FD a day. Dispatcher pay and yard rent are on top (${see("dispatchers", "Dispatchers")}, ${see("home", "Choosing a home hub")}).`),
    },
    {
      id: "facilities",
      section: S,
      title: "Facilities: becoming a shipper",
      html:
        p(`Any company can buy a facility and post its own freight. The NPC market buys the goods on delivery; you pay the carrier and keep the margin, plus ${cfg.facilities.shipperMilesPerMile} Miles per mile shipped.`) +
        table(
          ["", "Price", "Upkeep/week", "Loads/round", "Freight"],
          (["warehouse", "coldStorage", "factory"] as const).map((t) => {
            const f = cfg.facilities.types[t];
            return [t === "coldStorage" ? "Cold storage" : t[0]!.toUpperCase() + t.slice(1), `${n(f.priceFd)} FD`, `${n(f.upkeepPerWeekFd)} FD`, f.loadsPerRound, f.equipment === "bySector" ? "by the hub's industry" : f.equipment];
          }),
        ) +
        p(`Your freight takes over part of the hub's NPC demand (NPCs always keep at least ${pct(1 - cfg.facilities.maxPlayerShareOfHub)}). ${cfg.windows.enabled ? "A load nobody hauls by its pickup's close is lost and its goods go unsold; the pay you post never rises on its own." : `A load nobody hauls rolls with its ceiling up ${pct(cfg.board.rolloverCeilingStep)} a round, at your cost; after ${cfg.board.giveUpAfterRounds} rounds the goods go unsold.`} Up to ${cfg.facilities.maxPerCompany} facilities per company.`),
    },
  ];
}
