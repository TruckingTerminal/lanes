import type { EconomyConfig, Equipment, TractorTier } from "@lanes/config";
import { scaleDiscountFor, type World } from "@lanes/engine";
import { mapTrucksPerHub } from "../../../copy.js";
import { TIER_NAME, TRAILER_NAME } from "../../../format.js";
import { article, clock, days, enginePay, example, fd, gal, h2, h3, hours, julia, link, mi, mph, num, p, pct, perMile, table, term } from "../../kit.js";
import { worldSwitches } from "../../w6b-shared.js";

/**
 * R1, every player-facing figure at a glance, all read from the config the world runs. Each row was checked against
 * the engine code that reads it: clock.ts and config time; trips and hos; rates and economics.ts (fscPerMile, the
 * settlement fee: settlement.ts); fuel (economics.ts fuelPrice; costs.fuelTax); dealer and dealerDelivery; costs and
 * newEquipmentTax; wear; assets.rental; freeEntry.leases; step.ts (idle fuel and the idle fee); labor.ts (per diem,
 * pay ranges); overhead.ts (brackets); home.ts (yard rent); insurance.ts; safety.maintenance; token.payment
 * (receivables.ts: cash now, factoring); solvency.ts (holding cost, the weekly check); equipmentFinance; staking.ts;
 * permits (world.ts payPermits); contracts; miles; unlockLadder; and, from the checker's second round, the rebuild and
 * refurbish limits (wear.ts rebuildable, actions.ts rebuild_truck, trailers.ts), physical-damage cover (insurance.ts),
 * fleet discounts (scale.ts scaleDiscountFor, read here), the factoring contract's stake (receivables.ts factoringStake),
 * staking discounts (staking.ts stakeDiscount), claims (windows.ts claimOn, releaseLoad, noShow; trips.ts deliver;
 * board.ts claimRate) and reputation's three parts (reputation.ts). A rule switched off is left out.
 */
export default (cfg: EconomyConfig) => {
  const sw = worldSwitches(cfg);
  const T = cfg.time;
  const c = cfg.costs;
  const pay = cfg.token.payment;
  const pf = cfg.equipmentFinance.purchase;
  const st = cfg.token.staking;
  // The names the Dealer and the yard use (format.ts), in the config's own order of tiers and trailers.
  const tiers = (Object.keys(cfg.dealerFd.tractor) as TractorTier[]).map((k) => [TIER_NAME[k], k] as const);
  const trailers = (Object.keys(TRAILER_NAME) as Equipment[]).map((k) => [TRAILER_NAME[k], k] as const);
  const range = (a: number, b: number, f: (x: number) => string) => `${f(a)} to ${f(b)}`;
  // The wiki's reference load: a day's drive of dry van out of an even market, as the engine prices it in a new world (kit.ts enginePay).
  const engine = enginePay(cfg);
  const dayMi = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
  const day = engine.board({ miles: dayMi });
  // Page batch P84 (re-cut): neutral feeds on the page, so diesel is the base times the rack spread (economics.ts fuelPrice).
  const fuelLo = cfg.fuel.baseFd * (1 - cfg.stabilizers.rackSpreadBand);
  const fuelHi = cfg.fuel.baseFd * (1 + cfg.stabilizers.rackSpreadBand);
  const h = cfg.holdingCost;
  // Checker (w6b): Equipment Finance's loans against an owned truck stand down with the lending pools (finance.ts closed,
  // pools.ts poolsOn: off while the factoring contract is on), so its rows show only while it lends.
  const poolsOn = cfg.token.pools.enabled && !(pay.enabled && pay.factoring.contract.enabled);
  const efOpen = !(cfg.equipmentFinance.closedWithPools && !poolsOn);
  // windows.oneDeadline: with delivery windows, on time means by "Deliver by" and there is no early tier (trips.ts).
  const earlyTier = !(cfg.windows?.enabled && cfg.windows.oneDeadline);
  const yards = cfg.token.catalogue;
  const assetsOn = cfg.assets.enabled;
  const win = cfg.windows?.enabled ? cfg.windows : null;
  const rep3 = cfg.reputation.threeParts?.enabled ? cfg.reputation.threeParts : null;
  const sd = cfg.scaleDiscounts;
  // The engine's own fleet discount (scale.ts), which reads only the config.
  const scaleAt = (n: number) => scaleDiscountFor({ cfg } as World, n);
  // The engine's breaks (scale.ts): a step a truck to ten trucks, then a straight line to fifty, flat after.
  const scaleRows = sd.enabled ? [10, 20, 30, 40, 50].filter((n) => n > sd.from) : [];

  return article({
    id: "numbers",
    section: "reference",
    title: "The numbers",
    summary: "Every figure a player meets, in tables by topic, read straight from the rules the world runs today.",
    level: "reference",
    body: [
      p(
        "Every figure on this page is read from the rules the world runs right now, so it changes when they do. Most of them are explained properly elsewhere; the last column of each table, or the line under it, says where. FD is the game's currency, Freight Dollars.",
      ),

      h2("Time"),
      table(
        ["", "Figure"],
        [
          ["A game day, in the live world", `${hours(T.realHoursPerGameDayLive)} real time`],
          ["Board rounds a day", `${num(T.boardRoundHours.length)}, at ${T.boardRoundHours.map(clock).join(" and ")}`],
          ["A month", days(T.daysPerMonth)],
          ["A season", days(T.daysPerSeason)],
        ],
      ),
      p(`See ${link("game-time")}.`),

      h2("Starting out"),
      table(
        ["", "Figure"],
        [
          ["Starting grant (the authority filing below comes out of it)", fd(cfg.company.startingGrantFd)],
          ["Carrier authority, at the start and each season", fd(cfg.permits.carrierAuthorityFd)],
          ["Most trucks a company may run", num(cfg.company.maxTrucks)],
        ],
      ),
      p(`See ${link("first-week")} and ${link("authority-insurance-tax")}.`),

      h2("Hours and speed"),
      table(
        ["", "Figure"],
        [
          ["Driving a day, at most", `${hours(cfg.hos.drivingHoursPerDay)}, or ${hours(cfg.safety.hos.teamHours)} for a team of two`],
          ["A break after this much driving", hours(cfg.hos.breakAfterHours)],
          ["The break", `${num(cfg.hos.breakMinutes)} minutes`],
          ["Rest between driving days", hours(cfg.hos.restHours)],
          ["Hours driven before the weekly cycle runs out (twice that for a team)", hours(cfg.hos.cycleHours)],
          ["A restart, which resets the cycle", hours(cfg.hos.restartHours)],
          ["Road speed: interstates, two-lane highways", `${mph(cfg.roads.routing.mph[0])}, ${mph(cfg.roads.routing.mph[1])}`],
          ["A fuel stop", `every ${mi(cfg.fuel.stopEveryMi)}, ${num(cfg.fuel.stopMinutes)} minutes`],
        ],
      ),
      p(`See ${link("hours-of-service")} and ${link("hours-and-nights")}.`),

      h2("Rates"),
      table(
        ["", "Figure"],
        [
          ["The base rate a loaded mile, before the market and the economy's dials move it", `${perMile(cfg.rates.baseRatePerMile)}, plus ${fd(cfg.rates.shortHaulBonus)} spread over the lane's miles (so short lanes pay more a mile)`],
          ["The economy's dials on a shipper's rate as a new world opens", `× ${num(engine.level, 2)}`],
          [`A ${mi(dayMi)} dry-van load out of an even market, in a new world: reference, ceiling, Book now`, `${perMile(day.ref)}, ${perMile(day.ceiling)}, ${perMile(day.bookNow)}`],
          ...trailers.map(([name, k]) => [`${name}: pays the base times`, num(cfg.rates.equipmentPremium[k], 2)]),
          ["Fuel surcharge: share of a diesel rise shippers pay", pct(cfg.fuel.surchargePassThrough)],
          ["Fuel surcharge: the mileage it assumes", `${num(cfg.fuel.surchargeMpg, 1)} mpg`],
          ["Board fee, paid by whoever posts a load", pct(cfg.board.posterFeePct)],
          ...(cfg.token.settlementFee?.enabled ? [["Settlement fee on a payment for a load or a sale, paid by the seller", pct(cfg.token.settlementFee.share)]] : []),
          ...((cfg.board.handBidFloor ?? 0) > 0 ? [["Least a bid by hand may be, as a share of Book now", pct(cfg.board.handBidFloor ?? 0)]] : []),
        ],
      ),
      p(`See ${link("how-rates-are-set")}, ${link("how-freight-is-priced")} and ${link("bidding")}.`),

      h2("Diesel"),
      table(
        ["", "Figure"],
        [
          ["Diesel's base price", `${fd(cfg.fuel.baseFd, 2)} a gallon`],
          [`The most the ${term("rack-spread", "rack spread")}, the dial that sets diesel around its base, moves it in a game month`, pct(cfg.stabilizers.rackStepPerMonth)],
          ["The band it stays in", `about ${fd(fuelLo, 2)} to ${fd(fuelHi, 2)} a gallon`],
          ...(c.fuelTax.enabled ? [["Fuel tax, billed at the month's close", `${fd(c.fuelTax.perGal, 2)} a gallon burned`]] : []),
          ["Idling a day, a crewed truck", gal(c.idleFuelGalPerDay)],
        ],
      ),
      p(`See ${link("fuel")}.`),

      h2("Trucks and trailers"),
      table(
        ["Tractor", "New, the dealer's list price", "Miles a gallon", "Upkeep a mile", "Rebuild, from"],
        tiers.map(([name, k]) => [name, fd(cfg.dealerFd.tractor[k]), num(cfg.tractors[k].mpg, 1), perMile(cfg.tractors[k].maintPerMile), fd(cfg.wear.rebuildFd[k])]),
      ),
      table(
        ["Trailer", "New, the dealer's list price", "Upkeep a mile", "Rent a week"],
        trailers.map(([name, k]) => [name, fd(cfg.dealerFd.trailer[k]), perMile(cfg.trailers[k].maintPerMile), fd(cfg.assets.rental.weeklyFd[k])]),
      ),
      table(
        ["", "Figure"],
        [
          ["The dealer's prices", "move each month with its orders waiting and the new stock left"],
          ["A new order's wait at the dealer", `${days(cfg.dealerDelivery.baseDays)}, longer when many orders are waiting, up to ${days(cfg.dealerDelivery.maxDays)}`],
          ["Shortest trailer rental", `${num(cfg.assets.rental.minWeeks)} weeks`],
          ["Miles from new or a rebuild until a tractor's condition runs out", mi(cfg.wear.lifeMiles)],
          ["A rebuild takes", days(cfg.wear.rebuildDays)],
          ["A rebuild's price rises with the odometer: the price above again for every", mi(cfg.wear.rebuildAgeMi)],
          ["A tractor can be rebuilt once its condition is down to", pct(cfg.wear.rebuildMaxCondition)],
          ...(assetsOn
            ? [
                ["Rebuilds a tractor takes, at most", num(cfg.assets.tractor.maxRebuilds)],
                ["No more rebuilds once the odometer reads", mi(cfg.assets.tractor.lifeMi)],
                ["Past its last rebuild a tractor runs until its condition is down to", `${pct(cfg.assets.tractor.scrapAtCondition)}, then goes for scrap`],
                [`Refurbishing a trailer: ${trailers.map(([name]) => name.toLowerCase()).join(", ")}`, trailers.map(([, k]) => fd(cfg.assets.trailer.refurbFd[k])).join(", ")],
                ["Refurbishes a trailer takes, at most", num(cfg.assets.trailer.maxRefurbs)],
                [`No more refurbishing once a trailer's odometer reads: ${trailers.map(([name]) => name.toLowerCase()).join(", ")}`, trailers.map(([, k]) => mi(cfg.assets.trailer.lifeMi[k])).join(", ")],
              ]
            : []),
          ["Fixing a defect", fd(cfg.safety.maintenance.fixFdPerDefect)],
          ["Fee on a sale through the used market", pct(cfg.usedMarket.feePct)],
          ...(c.salesTax.enabled ? [["Sales tax on purchases: trucks, parts, repairs, services", pct(c.salesTax.pct)]] : []),
          ...(c.newEquipmentTax.enabled
            ? [[`New equipment tax on new tractors and trailers${c.newEquipmentTax.firstNewFree ? " (not on your first new tractor, and the trailer ordered with it)" : ""}`, pct(c.newEquipmentTax.pct)]]
            : []),
        ],
      ),
      p(`See ${link("buying-new")}, ${link("the-used-market")}, ${link("wear-and-repair")}, ${link("trailers-and-the-yard")} and ${link("taxes-and-fees")}.`),

      h2("Leasing"),
      table(
        ["", "Figure"],
        [
          ["The lessor's share of each load's pay", pct(c.npcLeaseShareOfGross)],
          ...(cfg.freeEntry.leases.enabled
            ? [
                ["Least rent a week on an extra truck leased from the lessor", fd(cfg.freeEntry.leases.minWeeklyFd)],
                ["Shortest lease", days(cfg.freeEntry.leases.minTermDays)],
                ["Most trucks leased from the lessor at once", num(cfg.freeEntry.leases.maxPerCompany)],
                ...(cfg.freeEntry.leases.byValue.enabled
                  ? [
                      ["Least rent a week on any leased truck, as a share of its value", pct(cfg.freeEntry.leases.byValue.weeklyShareOfValue, 1)],
                      ["Held back from each settlement until the deposit is whole", pct(cfg.freeEntry.leases.byValue.escrowShareOfPay)],
                      ["Deposit, as a share of the truck's value", pct(cfg.freeEntry.leases.byValue.depositShare)],
                    ]
                  : []),
              ]
            : []),
        ],
      ),
      p(`See ${link("leasing")}.`),

      h2("Running costs"),
      table(
        ["", "Figure"],
        [
          ["A hired driver's pay a mile, before the wage index and each person's own ask move it", range(cfg.labor.driver.payPerMile[0], cfg.labor.driver.payPerMile[1], perMile)],
          ["Per diem, a driver idle away from home", `${fd(cfg.labor.driver.perDiemFd)} a day`],
          ["A dispatcher's pay a week, before the same", range(cfg.labor.dispatcher.payPerWeek[0], cfg.labor.dispatcher.payPerWeek[1], fd)],
          ["Idle fee on an owned truck unused", `${fd(c.idleFeePerDay)} a day, from day ${num(c.idleFeeAfterDays)}`],
          ["Yard rent a week, each truck past the first", `around ${fd(cfg.homeBase.yardPerTruckWeek)}, scaled by your city's size and how crowded it is`],
        ],
      ),
      table(
        ["Truck number", "Fleet overhead a week, for that truck"],
        [
          [`1 to ${num(cfg.fleetOverhead.brackets[0]!.fromTruck - 1)}`, "None"],
          ...cfg.fleetOverhead.brackets.map((b, i, all) => {
            const next = all[i + 1];
            return [next ? `${num(b.fromTruck)} to ${num(next.fromTruck - 1)}` : `${num(b.fromTruck)} and up`, fd(b.weeklyFd)];
          }),
        ],
      ),
      p(`See ${link("the-weekly-bill")}, ${cfg.token.fees.enabled ? `${link("the-weekly-fee-and-authority-fee")}, ` : ""}${link("what-a-truck-costs")}, ${link("drivers")} and ${link("when-a-truck-sits")}.`),

      h2("Insurance"),
      table(
        ["", "Figure"],
        [
          ["A year's premium a truck, for a satisfactory record, before your city, where your trucks sleep, the insurance market and your fleet's size move it", fd(cfg.insurance.baseAnnualPerTruck)],
          ["Times that, with no rating yet", num(cfg.insurance.rating.none, 2)],
          ["Times that, conditional", num(cfg.insurance.rating.conditional, 2)],
          ["Times that, unsatisfactory", num(cfg.insurance.rating.unsatisfactory, 2)],
          ["Each open safety alert adds", pct(cfg.insurance.perAlert)],
          [`With a clean record and authority ${num(cfg.insurance.cleanYears)} seasons old, the premium falls to`, pct(cfg.insurance.cleanDiscount)],
          ...(assetsOn
            ? [
                ["Physical-damage cover on the tractors and trailers you own, a year, of their value", pct(cfg.assets.physicalDamage.annualShareOfValue, 1)],
                ["What a write-off or a theft pays: the truck's or trailer's value, less", fd(cfg.assets.physicalDamage.deductibleFd)],
              ]
            : []),
        ],
      ),
      ...(sd.enabled
        ? [
            h3("Fleet discounts"),
            p(
              `A bigger fleet pays less for diesel on the road, for a new tractor or trailer from the dealer, and, with a clean record, for insurance. Every truck you have counts, parked or not. Up to ${num(sd.from)} trucks there's none; from the next truck it grows a step a truck.`,
            ),
            table(
              ["Trucks", "Discount"],
              scaleRows.map((n) => [num(n), pct(scaleAt(n), 1)]),
            ),
            p(`Past ${num(50)} trucks it stays at ${pct(scaleAt(50), 1)}. See ${link("fleet-scale")}.`),
          ]
        : []),
      p(`The truck you start with, leased from the lessor, rides on the lessor's policy; an extra truck leased from it, or one of your own, is on yours. See ${link("insurance")}.`),

      ...(pay.enabled
        ? [
            h2("Getting paid"),
            table(
              ["", "Figure"],
              [
                ["Shippers pay an invoice", `${days(pay.termsDays)} after delivery`],
                ...(pay.lessorPaysOnDelivery ? [["On the truck you start with, leased from the lessor, the lessor pays", "the day you deliver"]] : []),
                ...(pay.cashNow.enabled ? [["Cash now on an invoice: the fee", `${pct(pay.cashNow.spotPct)}, plus ${pct(pay.cashNow.agingPerDay, 1)} a day of the invoice's age, at most ${pct(pay.cashNow.agingCap)} more`]] : []),
                ...(pay.factoring.contract.enabled
                  ? [
                      [
                        "A factoring contract's discount an invoice",
                        `${pct(pay.factoring.contract.rateByTrucks[0]![1], 1)} at ${num(pay.factoring.contract.rateByTrucks[0]![0])} truck, falling to ${pct(pay.factoring.contract.rateByTrucks.at(-1)![1], 1)} at ${num(pay.factoring.contract.rateByTrucks.at(-1)![0])}`,
                      ],
                      ["A factoring contract's term", `${num(pay.factoring.contract.months)} months`],
                      ["A factoring contract's stake", "None"],
                    ]
                  : []),
              ],
            ),
            p(`See ${link("getting-paid")}.`),
          ]
        : []),

      ...(win
        ? [
            h2("When a load goes wrong"),
            table(
              ["", "Claim, a share of the load's pay as booked"],
              [
                ["Delivered after its deliver-by", pct(win.lateClaimShare)],
                ["Not at the shipper when its pickup closes (the load is lost)", pct(win.noShowClaimShare)],
                ["Released before pickup", pct(win.cancelClaimShare.early)],
                [`Released in the last ${num(win.urgencyRounds)} rounds before its pickup closes`, pct(win.cancelClaimShare.urgent)],
              ],
            ),
            p(
              `The pay as booked includes fuel and tolls. A release your truck's breakdown forced counts at the ${pct(win.cancelClaimShare.early)} share.${
                win.claimsOnBookNow ? " On a load you won by hand under its Book now price, the claim is figured on the Book now price." : ""
              } A claim is billed like any other bill, and each one also counts against your reputation. See ${link("delivery-windows")}.`,
            ),
          ]
        : []),
      ...(rep3
        ? [
            h2("Reputation"),
            p(
              `Reputation starts at the top, and three parts take from it. A new company starts at ${pct(1 - rep3.experience, 1)}: only the experience part is full on day one.`,
            ),
            table(
              ["Part", "Takes off, at most", "What fills it"],
              [
                [
                  "Safety record",
                  pct(rep3.safety, 1),
                  `Violations and crashes on your safety record. At least ${pct(rep3.floors.conditional)} of it under a conditional rating, ${pct(rep3.floors.alert)} with a safety alert open, all of it when unsatisfactory.`,
                ],
                [
                  "Service failures",
                  pct(rep3.service, 1),
                  `No-shows, releases, late deliveries and cargo claims, against the loads you've delivered (every company starts with ${num(cfg.reputation.priorLoads)} clean ones). Full when failures reach ${pct(rep3.serviceWorstShare)} of loads. Both counts fade by half every ${days(rep3.serviceHalfLifeDays)}.`,
                ],
                [
                  "Experience",
                  pct(rep3.experience, 1),
                  `Full for a new company. Each load you haul for the game's shippers shrinks it (a run of ${mi(rep3.fullLoadMi)} or more counts whole, a shorter one by its miles), and it's gone at ${num(rep3.experienceCap)} such loads. Your own freight doesn't count. The count fades by half every ${days(rep3.experienceHalfLifeDays)}.`,
                ],
              ],
            ),
            p(`See ${link("reputation")} and ${link("safety-record")}.`),
          ]
        : []),

      h2("Holding cash, and going broke"),
      table(
        ["", "Figure"],
        [
          ["Holding cost a week, on cash over working capital", pct(h.weeklyRate)],
          ["Working capital, at least", fd(h.minProtectedFd)],
          ["Working capital, otherwise", "what you spent in the last four weeks"],
          ...(cfg.cashReserve.enabled ? [["The Reserve shelters from it, at most", `${num(cfg.cashReserve.capWeeks)} weeks of your average spending`]] : []),
          ["A week counts as in debt below", fd(-cfg.insolvency.debtLimitFd)],
          ["Weeks in debt in a row before the company is wound up", num(cfg.insolvency.weeksInDebt)],
          ["Least wait to start again after a winding-up", days(cfg.insolvency.restartAfterDays)],
        ],
      ),
      example({
        title: "A week's holding cost",
        lines: [
          { say: "Cash at the weekly charge", fig: fd(h.minProtectedFd * 2) },
          { say: "Working capital (spending was low, so the floor)", fig: fd(h.minProtectedFd), op: "−" },
          { say: "Cash over working capital", fig: fd(h.minProtectedFd), op: "=" },
          { say: "Holding cost rate", fig: pct(h.weeklyRate), op: "×" },
        ],
        result: { say: "Charged that week", fig: fd(h.minProtectedFd * h.weeklyRate), op: "=" },
        note: "Spend more and the working capital grows with it; spend it on a truck and it's not cash any more.",
      }),
      p(`See ${link("holding-cost-and-reserve")} and ${link("going-broke")}.`),

      h2("Loans"),
      table(
        ["", "Figure"],
        [
          ...(pf.enabled
            ? [
                ["A purchase loan: down payment", range(pf.downShare[0], pf.downShare[1], (x) => pct(x))],
                ...(pf.collateral?.enabled && pf.collateral.newBusiness.downAdd > 0
                  ? [[`A purchase loan in your authority's first ${pf.collateral.newBusiness.years === 1 ? "year" : `${num(pf.collateral.newBusiness.years)} years`}: down payment`, `${pct(pf.collateral.newBusiness.downAdd)} more`]]
                  : []),
                ["A purchase loan: interest a week", range(pf.weeklyRate[0], pf.weeklyRate[1], (x) => pct(x, 1))],
                ["A purchase loan: term", `${num(pf.termWeeks)} weeks${pf.collateral?.enabled ? ", shorter on an older truck" : ""}`],
                ["A purchase loan: FD stake locked until it's paid, of the loan", pct(pf.stakeShare)],
                ["Purchase loans at once, at most", `${num(pf.maxLoans[1])} to ${num(pf.maxLoans[0])}, by credit`],
                ...(pf.collateral?.enabled ? [["An older or high-mileage truck", "needs more down"]] : []),
              ]
            : []),
          ...(efOpen
            ? [
                ["A loan against a truck you own: interest a week", pct(cfg.equipmentFinance.weeklyRate)],
                ["A loan against a truck you own: at most, of its value", pct(cfg.equipmentFinance.maxLoanToValue)],
                ["A loan against a truck you own: term", `${num(cfg.equipmentFinance.termWeeks)} weeks`],
              ]
            : []),
        ],
      ),
      p(`The better your credit, the nearer the low end. See ${link("credit-and-loans")}.`),

      ...(st.enabled
        ? [
            h2("Stakes"),
            table(
              ["Trucks you may run", "FD staked"],
              st.truckTiers.map(([trucks, stake]) => [num(trucks), stake > 0 ? fd(stake) : "None"]),
            ),
            table(
              ["", "Figure"],
              [
                ...(yards.enabled
                  ? [["Trucks your yard holds: none, small, large", `${num(yards.trucksWithoutYard)}, ${num(yards.items.yardSmall.trucks)}, ${num(yards.items.yardLarge.trucks)}`]]
                  : []),
                ...(!st.lockDiscounts.enabled
                  ? st.discounts.map(([stake, d]) => [`With ${fd(stake)} staked, off diesel, upkeep, rebuilds, insurance and posting fees`, pct(d)])
                  : []),
                ["A brokerage's bond", fd(st.roles.broker)],
                ["Unstaking takes", days(st.exitDays)],
                ["Unstaking at once costs", pct(st.instantHaircut)],
              ],
            ),
            p(`${yards.enabled ? "The stake and the yard both cap your trucks: the lower one counts. " : ""}See ${link("stakes-and-bonds")}.`),
          ]
        : []),

      h2("Contracts"),
      table(
        ["", "Figure"],
        [
          ["A contract's term", days(cfg.contracts.termDays)],
          ["Loads a week on a contract", range(cfg.contracts.loadsPerWeek[0], cfg.contracts.loadsPerWeek[1], num)],
          ["An offer stays open", days(cfg.contracts.offerDays)],
          ["A tendered load waits for an answer", hours(cfg.contracts.tenderHours)],
          ...(cfg.contracts.direct.enabled
            ? [
                ["Contracts at once, at most", `${num(cfg.labor.managers.sales.contractsEach)} for each sales rep you employ`],
                [`Loads a week your contracts may carry, for each truck with that trailer${sw.workingTrucks ? " (a truck counts by its recent work)" : ""}`, num(cfg.contracts.direct.loadsPerTruckWeek)],
              ]
            : [["Contracts at once, at most", num(cfg.contracts.maxPerCompany)]]),
        ],
      ),
      p(`See ${link("contracts-and-tenders")}.`),

      h2("Miles"),
      table(
        ["", "Figure"],
        [
          ["A late delivery earns, of a load's Miles", pct(cfg.miles.onTime.late)],
          ...(earlyTier ? [["An early delivery earns", pct(cfg.miles.onTime.early)]] : []),
          ["Most Miles a company earns in a day", num(cfg.miles.dailyCapPerCompany)],
        ],
      ),
      p(`See ${link("miles")}.`),

      ...(cfg.unlockLadder.enabled && cfg.unlockLadder.beta.enabled
        ? [
            h2("What opens when"),
            table(
              ["Layer", "Opens on day of the beta"],
              [
                ...(cfg.businesses.enabled ? [["Businesses", num(cfg.unlockLadder.layers.businesses.afterDays)]] : []),
                ...(cfg.brokerage.enabled ? [["Brokerage", num(cfg.unlockLadder.layers.brokerage.afterDays)]] : []),
              ],
            ),
            p(`See ${link("the-unlock-ladder")} and ${link("roadmap")}.`),
          ]
        : []),

      ...(sw.openMap || sw.followTrucks
        ? [
            h2("The world's size"),
            table(
              ["", "Figure"],
              [
                ...(sw.openMap
                  ? [
                      ["Cities open at the start", num(cfg.freight.openMap.start.length)],
                      ["Trucks a city, on average, before the next opens", num(mapTrucksPerHub(cfg).shared)],
                      ...(mapTrucksPerHub(cfg).test !== null ? [["The same, in a test world", num(mapTrucksPerHub(cfg).test!)]] : []),
                      ["For this long", days(cfg.freight.openMap.windowDays)],
                    ]
                  : []),
                ...(sw.followTrucks ? [["Loads a day the shippers aim at, for each truck", num(cfg.freight.followTrucks.perTruckDay, 1)]] : []),
              ],
            ),
            p(`See ${link("who-else-is-out-there")}, ${link("the-map-opens-city-by-city")} and ${link("a-world-of-players")}.`),
          ]
        : []),

      julia("If a number here surprises you, it's probably because it surprised me first. The articles behind each table say why it's set where it is, and what it does to your week."),
    ],
  });
};
