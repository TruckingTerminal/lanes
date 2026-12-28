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
  `<b>Miss ${missed} payments in a row</b> and the loan defaults, but the lender doesn't take anything at that check. You have until the next weekly check to pay what you missed, from cash, plus a late fee of ${pct(lateFeeShare)} of it. If you do, the loan goes on as before, but your credit record counts that payment as late. If you don't, the lender takes the truck. If the truck is idle or parked at a hub, that happens at that check. Otherwise it happens ${atDelivery ? "the next time the truck delivers, once that load is paid" : "at the first weekly check that finds it there"}. The truck goes at its market value, and your stake covers whatever that doesn't.${atDelivery ? " If you had a load booked ahead for it, that load goes back on the board and there's no claim against you." : ""}`;

/**
 * Page batch P32, item E: equipmentFinance.lenderHoldsTruck, as the guide says it (finance.ts loanHoldBlock; market.ts
 * loanFloorFd, with the market's fee `feePct` from the config; dealerships.ts tradeInLoanBlock; purchaseLoans.ts payOffLoan).
 */
export const lenderHoldsSentence = (feePct: number): string =>
  `<b>The lender holds a truck with a loan on it</b> until you pay the loan off. You can't lease it out or scrap it. A trade-in has to cover what you still owe on it, and so does its lowest price on the used market, after the ${pct(feePct)} fee. Whatever the truck sells for pays off its loans first. You can pay off a purchase loan early from cash. You pay the balance plus a week's interest, and you get your stake back.`;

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
        p(`You pick a home hub when you start: ${om?.enabled === true ? `one of the starter hubs the map has opened (${names(openAtStart)} on the world's first day, and the rest as the map opens them)` : `one of the ${starters.length} starter hubs`}. Your trucks start there, new and leased trucks are delivered there${cfg.assets.handOverAtTruck && cfg.businesses.enabled ? " (if you buy one at a player's dealership, it waits at that dealership's hub)" : ""}, and your hub decides three of your costs and one advantage.`) +
        ul([
          `<b>Local edge:</b> shippers favor carriers with a yard nearby. Loads from within ${cfg.map.nearbyRadiusMi} miles of your home score ${(hb.preference * 100).toFixed(0)} points higher (out of 100) when your hub has its fair share of carriers, up to ${(hb.preference * hb.preferenceClamp[1] * 100).toFixed(0)} when it's wide open and as little as ${(hb.preference * hb.preferenceClamp[0] * 100).toFixed(0)} when it's crowded.`,
          `<b>Crowding</b> compares how many carriers are based at a hub with the hub's fair share, which depends on how much freight it has. ${busiest.name} has the most freight${om?.enabled === true ? " of the starters open on the world's first day" : ""}, and it can also have the most competition.`,
          `<b>Yard rent:</b> ${hb.yardPerTruckWeek} FD a week for each truck past your first × the metro factor (${hb.yardTier[0]} + ${hb.yardTier[1]} × the hub's freight size) × crowding (within ×${hb.yardCrowdClamp[0]}–${hb.yardCrowdClamp[1]}). Parked trucks pay it too.`,
          `<b>Insurance garaging:</b> premiums follow each state's lawsuit climate. See ${see("insurance", "Insurance")}.`,
        ]) +
        table(
          ["Hub", "Outbound van / reefer / flatbed", "Insurance"],
          starters.map((x) => [x.name, `${x.imbalance.van} / ${x.imbalance.reefer} / ${x.imbalance.flatbed}`, `×${(garagingFactor[x.id] ?? 1).toFixed(2)}`]),
        ) +
        p(`When outbound is above 1, the market ships more than it takes in, so it's easy to find your next load. When it's below 1, trucks pile up and outbound loads don't pay much. The join screen shows each hub's crowding and yard rent live.`),
    },
    {
      id: "leasing",
      section: S,
      title: "Leasing",
      html: ul([
        ...(L.byValue.enabled
          ? [
              `<b>Your first truck</b> is an NPC lease, which means you rent it from a company the game runs, the lessor. It's a Workhorse with a dry van, and the lease values it at ${pct(L.byValue.starterValueShare)} of a new rig (about ${n(L.byValue.starterValueShare * (cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van))} FD at list price). The lessor takes ${pct(cfg.costs.npcLeaseShareOfGross)} of every load's pay. In return, it pays for breakdown repairs and insurance, and it keeps the truck's condition steady. You pay for upkeep by the mile. If the lessor's share for a week comes to less than ${(L.byValue.weeklyShareOfValue * 100).toFixed(1)}% of the truck's value, you pay the difference.`,
              `<b>The deposit.</b> The lessor holds back ${pct(L.byValue.escrowShareOfPay)} of each load's pay until it holds ${pct(L.byValue.depositShare)} of the truck's value (about ${n(L.byValue.depositShare * L.byValue.starterValueShare * (cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van))} FD). It isn't a cost. It's still your money${L.byValue.depositToPurchase ? ", and it counts toward the first truck you own. You get it back in your account when you buy" : ", and you get it back when the truck goes back"}.`,
              `<b>Extra leases</b> open up once you own a truck. You get a new Workhorse with any trailer. You pay a deposit of ${pct(L.byValue.depositShare)} of its value up front, and you get it back when the truck goes back. The lessor takes the same ${pct(cfg.costs.npcLeaseShareOfGross)}, and at least ${(L.byValue.weeklyShareOfValue * 100).toFixed(1)}% of the truck's value a week (never under ${n(L.minWeeklyFd)} FD). Each lease runs at least ${L.minTermDays} days, and you can have up to ${L.maxPerCompany} at a time. The lessor pays for breakdown repairs. You hire a driver for each truck and insure it.`,
            ]
          : [
              `<b>Your first truck</b> is an NPC lease, which means you rent it from a company the game runs, the lessor. It's a Workhorse with a dry van. The lessor takes ${pct(cfg.costs.npcLeaseShareOfGross)} of every load's pay. In return, it pays for breakdown repairs and insurance, and it keeps the truck's condition steady. You pay for upkeep by the mile.`,
              `<b>Extra leases</b> open up once you own a truck. You can pick any trailer, and there's no money down. The lessor takes the same ${pct(cfg.costs.npcLeaseShareOfGross)}, and at least ${n(L.minWeeklyFd)} FD a week. Each lease runs at least ${L.minTermDays} days, and you can have up to ${L.maxPerCompany} at a time. The lessor pays for breakdown repairs. You hire a driver for each truck and insure it.`,
            ]),
        `The lessor's fleet grows when nearly all of its trucks are out and freight is sitting without a truck. It shrinks when leases come back. So in a boom, there might not be any left.`,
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
        p(`Each tractor tier and trailer type has its own price index. Every month it moves a third of the way toward a target. The target goes up ${pct(cfg.dealerPrices.backlogWeight)} when the dealer's backlog doubles the wait. It also goes up when supply runs short (less than ${pct(cfg.dealerPrices.scarceBelow)} of the cap left) and goes down when there's plenty. It stays within ×${(cfg.assets.enabled ? cfg.assets.factory.priceRange : cfg.dealerPrices.range).join("–")} of list price. Used values move with new prices. If you buy during a boom, you pay more.`) +
        h("Delivery and supply") +
        ul([
          ...(cfg.costs.salesTax.enabled ? [`<b>Sales tax</b> of ${pct(cfg.costs.salesTax.pct)} is added to every truck, trailer and facility you buy, new or used.`] : []),
          ...(cfg.costs.newEquipmentTax.enabled
            ? [
                `<b>New equipment tax</b> of ${pct(cfg.costs.newEquipmentTax.pct)} is added to every new tractor and new trailer, on top of the sales tax. Used ones don't pay it.${cfg.costs.newEquipmentTax.financed ? " With a purchase loan, it goes into the loan along with the price. You still pay the sales tax in cash." : ""}${cfg.costs.newEquipmentTax.firstNewFree ? " You don't pay it on your first new truck or the trailer that comes with it." : ""}${cfg.costs.newEquipmentTax.scrapCredit.enabled ? ` If you scrap a tractor or trailer you've had for ${cfg.costs.newEquipmentTax.scrapCredit.heldDays} days or more, you don't pay it on the next new one you buy within ${cfg.costs.newEquipmentTax.scrapCredit.goodForDays} days either.` : ""}`,
              ]
            : []),
          `You pay when you order. The truck arrives ${d.baseDays} days later, plus a day for every ${n(1 / d.daysPerPendingOrder)} trucks already on order nationally (up to ${d.maxDays}). Trucks ordered during a boom often show up just as it ends.`,
          `There's a limit on supply: ${n(cfg.tractors.workhorse.pocCap)} Workhorses, ${n(cfg.tractors.highwayPro.pocCap)} Highway Pros and ${n(cfg.tractors.flagship.pocCap)} Flagships in the whole world. ${pct(cfg.starterReserveShare)} of Workhorses and dry vans are set aside for companies buying their first truck.`,
          ...(cfg.assets.expedite.enabled
            ? [`<b>Early delivery.</b> If you've ordered a new truck or trailer from the dealer, you can pay a fee to move it up to the earliest open slot. The fee is ${(cfg.assets.expedite.feePerWeekSaved * 100).toFixed(1)}% of its price for each week saved, at least ${n(cfg.assets.expedite.minFeeFd)} FD and at most ${pct(cfg.assets.expedite.maxFeeShare)} of the price. You pay it right away, and it's never refunded. The earliest it can come is ${cfg.assets.expedite.floorDays} days after you pay. There are only so many slots each week, so nobody else's date moves.`]
            : []),
          cfg.assets.handOverAtTruck
            ? `<b>The hand-over.</b> A truck you buy waits for you at your home hub. If you buy it at a player's dealership, it waits at that dealership's hub. If you order your first truck while you're on the NPC lease, it replaces the lease at the hand-over. The leased truck has to be idle at that hub, and you keep paying the lease and its cut until then. With your dispatcher on, the leased truck stops taking loads once its replacement is ready and drives there empty. With your dispatcher off, you drive it there. A company can run up to ${cfg.company.maxTrucks} trucks.`
            : `If you order your first truck while you're on the NPC lease, it replaces the lease when it arrives. A company can run up to ${cfg.company.maxTrucks} trucks.`,
        ]),
    },
    {
      id: "used",
      section: S,
      title: "The used market",
      html:
        p(`You can list any idle truck you own. You set an asking price, a floor and a weekly price cut. The buyer gets it the same day, right where it's parked. The seller gets ${pct(1 - cfg.usedMarket.feePct)} of the price, and the ${pct(cfg.usedMarket.feePct)} fee is gone for good.`) +
        // Page batch P85a, item 9: the value model as the engine runs it (dealer.ts truckValue). Assets on: the tractor's own
        // (wear.ts tractorMarketValue: its life used, the larger of its miles against assets.tractor.lifeMi and its rebuilds
        // worn through, and its age, down to its scrap share of list, then wear; at list times the dealer's index), plus a
        // trailer of the owner's, valued the same way and aging at half the rate (trailerMarketValue). Off: marketValue.
        (cfg.assets.enabled
          ? p(
              `A tractor loses value as it uses up its life. That's its miles out of ${n(cfg.assets.tractor.lifeMi)} or how far it is through its ${cfg.assets.tractor.maxRebuilds} rebuilds, whichever is further along. It also loses ${pct(cfg.depreciation.perYear)} a year with age. Together, those can take it down to its scrap value of ${pct(cfg.assets.tractor.scrapShare)} of list price. Then up to ${pct(cfg.depreciation.conditionWeight)} more comes off for wear. All of this is based on the dealer's list price for the tractor today. A trailer you own is valued the same way, based on its own life (${n(cfg.assets.trailer.lifeMi.van)} miles for a dry van, ${n(cfg.assets.trailer.lifeMi.reefer)} for a reefer, ${n(cfg.assets.trailer.lifeMi.flatbed)} for a flatbed). It ages half as fast, and its value is added to the truck that pulls it.`,
            )
          : p(`A truck loses value with mileage (down to ${pct(cfg.depreciation.floorPct)} of new at ${n(cfg.depreciation.lifetimeMiles)} miles), ${pct(cfg.depreciation.perYear)} a year with age, and up to ${pct(cfg.depreciation.conditionWeight)} more with wear. It's all based on what the same truck costs new today.`)),
    },
    {
      id: "finance",
      section: S,
      title: ef.purchase.enabled ? "Loans" : "Equipment Finance",
      html:
        (ef.purchase.enabled
          ? h("Buying on credit") +
            ul([
              `<b>A purchase loan</b> lets you buy a truck, new or used, and the lender pays whatever you don't put down. You put down ${pct(ef.purchase.downShare[0])}–${pct(ef.purchase.downShare[1])} of the price, lock up a stake of ${pct(ef.purchase.stakeShare)} of the loan until it's repaid, and pay it back weekly at ${(ef.purchase.weeklyRate[0] * 100).toFixed(1)}–${(ef.purchase.weeklyRate[1] * 100).toFixed(1)}% interest over ${ef.purchase.termWeeks} weeks. When you sign, you need cash for the down payment and the stake${cfg.costs.salesTax.enabled ? ", plus the sales tax" : ""}.`,
              `<b>Your credit score</b> (0–100) sets the down payment, the rate and how many loans you can have: ${ef.purchase.maxLoans[0]} with the strongest credit, ${ef.purchase.maxLoans[1]} with the weakest. It goes up as you pay on time and as your authority gets older. It goes down with open claims, a bankruptcy, a revocation, or not much cash compared with what you owe.`,
              ...(ef.purchase.collateral.enabled
                ? [
                    `<b>The truck matters too.</b> If it's over ${ef.purchase.collateral.freeYears} years old, you put ${pct(ef.purchase.collateral.downPerYear)} more down for each year past that. If it's past ${n(ef.purchase.collateral.freeMiles)} miles, you put ${pct(ef.purchase.collateral.downPer100kMi)} more down for each 100,000 miles. The most you'd put down is ${pct(ef.purchase.collateral.maxDownShare)} in all. An older truck also has a slightly higher rate and a shorter loan, paid off by the time the truck is ${ef.purchase.collateral.payoffYears} years old. Over ${ef.purchase.collateral.declineOverYears} years or ${n(ef.purchase.collateral.declineOverMiles)} miles, it's cash only. A company under ${ef.purchase.collateral.newBusiness.years === 1 ? "a year" : `${ef.purchase.collateral.newBusiness.years} years`} old puts ${pct(ef.purchase.collateral.newBusiness.downAdd)} more down.`,
                  ]
                : []),
              // Page batch P31, item A: equipmentFinance.purchase.cure, a week to restore a loan in default (cureSentence).
              ef.purchase.cure?.enabled === true
                ? cureSentence(ef.purchase.missedToDefault, ef.purchase.cure.lateFeeShare, ef.purchase.seizeAtDelivery === true)
                : // Page batch P30, item 8: equipmentFinance.purchase.seizeAtDelivery, the truck taken at its next delivery too.
                  ef.purchase.seizeAtDelivery === true
                  ? `<b>Miss ${ef.purchase.missedToDefault} payments in a row</b> and the loan defaults. The lender takes the truck the next time it delivers, once that load is paid, or at a weekly check that finds it idle at a hub, whichever comes first. The truck goes at its market value, and your stake covers whatever that doesn't. If you had a load booked ahead for it, that load goes back on the board and there's no claim against you.`
                  : `<b>Miss ${ef.purchase.missedToDefault} payments in a row</b> and the loan defaults. The lender takes the truck the next time it's idle at a hub. The truck goes at its market value, and your stake covers whatever that doesn't.`,
              // Page batch P32, item E: equipmentFinance.lenderHoldsTruck.
              ...(ef.lenderHoldsTruck === true ? [lenderHoldsSentence(cfg.usedMarket.feePct)] : []),
            ])
          : "") +
        (equipmentFinanceLends(cfg)
          ? h("Equipment Finance") +
            ul([
              `<b>Borrow</b> up to ${pct(ef.maxLoanToValue)} of the value of a truck you own${ef.netOfPurchaseLoans ? ", minus what you still owe on it," : ""} at ${pct(ef.weeklyRate)} a week. You pay it back over ${ef.termWeeks} weeks.`,
              `<b>Miss ${ef.missedPaymentsToRepossess} payments in a row</b> and the truck is repossessed and sold.`,
              // Page batch P32, item E: equipmentFinance.lenderHoldsTruck (finance.ts leaseHoldBlock).
              ...(ef.lenderHoldsTruck === true ? [`You can't borrow against a truck that's offered for lease, leased out or listed for sale until you have it back.`] : []),
            ])
          : p("Equipment Finance lends money against trucks you already own, but it isn't making new loans in this world for now.")),
    },
    {
      id: "overhead",
      section: S,
      title: "Overhead and parking",
      html:
        p(`A fleet costs more to run than just its trucks. Each week, you pay overhead on every truck past your third. How much depends on the truck's number:`) +
        table(
          ["Truck number", "FD per week each"],
          cfg.fleetOverhead.brackets.map((b, i, all) => [`${b.fromTruck}${all[i + 1] ? `–${all[i + 1]!.fromTruck - 1}` : "+"}`, n(b.weeklyFd)]),
        ) +
        p(`A <b>parked</b> truck is off the road. It doesn't need overhead, insurance or a driver, but you still pay yard rent on it. If you own a truck and don't use it for ${cfg.costs.idleFeeAfterDays} days or more, it costs you ${cfg.costs.idleFeePerDay} FD a day. Dispatcher pay and yard rent are extra (${see("dispatchers", "Dispatchers")}, ${see("home", "Choosing a home hub")}).`),
    },
    {
      id: "facilities",
      section: S,
      title: "Facilities: becoming a shipper",
      html:
        p(`Any company can buy a facility and post its own freight. The NPC market buys the goods when they're delivered. You pay the carrier and keep the margin, plus ${cfg.facilities.shipperMilesPerMile} Miles for every mile shipped.`) +
        table(
          ["", "Price", "Upkeep/week", "Loads/round", "Freight"],
          (["warehouse", "coldStorage", "factory"] as const).map((t) => {
            const f = cfg.facilities.types[t];
            return [t === "coldStorage" ? "Cold storage" : t[0]!.toUpperCase() + t.slice(1), `${n(f.priceFd)} FD`, `${n(f.upkeepPerWeekFd)} FD`, f.loadsPerRound, f.equipment === "bySector" ? "by the hub's industry" : f.equipment];
          }),
        ) +
        p(`Your freight takes over part of the hub's NPC demand (NPCs always keep at least ${pct(1 - cfg.facilities.maxPlayerShareOfHub)}). ${cfg.windows.enabled ? "If nobody hauls a load by the time its pickup closes, the load is lost and its goods go unsold. The pay you post never goes up on its own." : `If nobody hauls a load, it rolls over to the next round with its ceiling up ${pct(cfg.board.rolloverCeilingStep)}, at your cost. After ${cfg.board.giveUpAfterRounds} rounds, the goods go unsold.`} A company can own up to ${cfg.facilities.maxPerCompany} facilities.`),
    },
  ];
}
