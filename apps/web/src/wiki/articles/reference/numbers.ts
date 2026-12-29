import type { EconomyConfig, Equipment, TractorTier } from "@lanes/config";
import { hubs } from "@lanes/data";
import { scaleDiscountFor, type World } from "@lanes/engine";
import { mapTrucksPerHub } from "../../../copy.js";
import { loadsWord, localFigures } from "../../../localfreight.js";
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
  const local = localFigures(cfg);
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
    summary: "Every figure you'll see in the game, in tables by topic, straight from the rules the world runs on today.",
    level: "reference",
    body: [
      p(
        "Every figure on this page comes from the rules the world runs on right now, so when the rules change, this page changes too. Most of the figures are explained in other articles, and the line under each table tells you which ones. FD is the game's currency. It stands for Freight Dollars.",
      ),

      h2("Time"),
      table(
        ["", "Figure"],
        [
          ["A game day, in the live world", `${hours(T.realHoursPerGameDayLive)} real time`],
          ["Board rounds per day", `${num(T.boardRoundHours.length)}, at ${T.boardRoundHours.map(clock).join(" and ")}`],
          ["A month", days(T.daysPerMonth)],
          ["A season", days(T.daysPerSeason)],
        ],
      ),
      p(`See ${link("game-time")}.`),

      h2("Starting out"),
      table(
        ["", "Figure"],
        [
          ["Starting grant (you pay the authority filing below out of it)", fd(cfg.company.startingGrantFd)],
          ["Carrier authority, at the start and each season", fd(cfg.permits.carrierAuthorityFd)],
          ["Most trucks a company can run", num(cfg.company.maxTrucks)],
        ],
      ),
      p(`See ${link("first-week")} and ${link("authority-insurance-tax")}.`),

      h2("Hours and speed"),
      table(
        ["", "Figure"],
        [
          ["Most driving in a day", `${hours(cfg.hos.drivingHoursPerDay)}, or ${hours(cfg.safety.hos.teamHours)} for a team of two`],
          ["Driving time before a break is due", hours(cfg.hos.breakAfterHours)],
          ["The break", `${num(cfg.hos.breakMinutes)} minutes`],
          ["Rest between driving days", hours(cfg.hos.restHours)],
          ["Hours a driver can drive before the weekly cycle runs out (twice that for a team)", hours(cfg.hos.cycleHours)],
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
          ["The base rate per loaded mile, before the market and the economy's dials change it", `${perMile(cfg.rates.baseRatePerMile)}, plus ${fd(cfg.rates.shortHaulBonus)} spread over the lane's miles (so short lanes pay more per mile)`],
          ["What the economy's dials do to a shipper's rate when a new world opens", `× ${num(engine.level, 2)}`],
          [`A ${mi(dayMi)} dry-van load out of an even market, in a new world: reference, ceiling, Book now`, `${perMile(day.ref)}, ${perMile(day.ceiling)}, ${perMile(day.bookNow)}`],
          ...trailers.map(([name, k]) => [`${name}: pays the base rate times`, num(cfg.rates.equipmentPremium[k], 2)]),
          ["Fuel surcharge: how much of a rise in diesel prices shippers cover", pct(cfg.fuel.surchargePassThrough)],
          ["Fuel surcharge: the fuel mileage it assumes", `${num(cfg.fuel.surchargeMpg, 1)} mpg`],
          ["Board fee, paid by whoever posts a load", pct(cfg.board.posterFeePct)],
          ...(cfg.token.settlementFee?.enabled ? [["Settlement fee when a load or a sale is paid for, paid by the seller", pct(cfg.token.settlementFee.share)]] : []),
          ...((cfg.board.handBidFloor ?? 0) > 0 ? [["The lowest bid you can make by hand, as a share of Book now", pct(cfg.board.handBidFloor ?? 0)]] : []),
        ],
      ),
      p(`See ${link("how-rates-are-set")}, ${link("how-freight-is-priced")} and ${link("bidding")}.`),

      h2("Diesel"),
      table(
        ["", "Figure"],
        [
          ["Diesel's base price", `${fd(cfg.fuel.baseFd, 2)} per gallon`],
          [`The most the price can move in a game month (it's set by the ${term("rack-spread", "rack spread")}, a dial that moves diesel around its base price)`, pct(cfg.stabilizers.rackStepPerMonth)],
          ["The range it stays in", `about ${fd(fuelLo, 2)} to ${fd(fuelHi, 2)} per gallon`],
          ...(c.fuelTax.enabled ? [["Fuel tax, billed at the end of the month", `${fd(c.fuelTax.perGal, 2)} per gallon burned`]] : []),
          ["What a truck with a driver burns in a day of idling", gal(c.idleFuelGalPerDay)],
        ],
      ),
      p(`See ${link("fuel")}.`),

      h2("Trucks and trailers"),
      table(
        ["Tractor", "New, the dealer's list price", "Miles per gallon", "Upkeep per mile", "Rebuild, from"],
        tiers.map(([name, k]) => [name, fd(cfg.dealerFd.tractor[k]), num(cfg.tractors[k].mpg, 1), perMile(cfg.tractors[k].maintPerMile), fd(cfg.wear.rebuildFd[k])]),
      ),
      table(
        ["Trailer", "New, the dealer's list price", "Upkeep per mile", "Rent per week"],
        trailers.map(([name, k]) => [name, fd(cfg.dealerFd.trailer[k]), perMile(cfg.trailers[k].maintPerMile), fd(cfg.assets.rental.weeklyFd[k])]),
      ),
      table(
        ["", "Figure"],
        [
          ["The dealer's prices", "change each month, depending on how many orders are waiting and how much new stock is left"],
          ["How long a new order takes at the dealer", `${days(cfg.dealerDelivery.baseDays)}, longer when many orders are waiting, up to ${days(cfg.dealerDelivery.maxDays)}`],
          ["Shortest trailer rental", `${num(cfg.assets.rental.minWeeks)} weeks`],
          ["Miles a tractor lasts, from new or from a rebuild, before its condition runs out", mi(cfg.wear.lifeMiles)],
          ["A rebuild takes", days(cfg.wear.rebuildDays)],
          ["A rebuild costs more as the odometer climbs. The price above is added again for every", mi(cfg.wear.rebuildAgeMi)],
          ["You can rebuild a tractor once its condition is down to", pct(cfg.wear.rebuildMaxCondition)],
          ...(assetsOn
            ? [
                ["Most rebuilds a tractor can have", num(cfg.assets.tractor.maxRebuilds)],
                ["You can't rebuild a tractor after its odometer reaches", mi(cfg.assets.tractor.lifeMi)],
                ["After its last rebuild, a tractor runs until its condition is down to", `${pct(cfg.assets.tractor.scrapAtCondition)}, then it's sold for scrap`],
                [`Refurbishing a trailer: ${trailers.map(([name]) => name.toLowerCase()).join(", ")}`, trailers.map(([, k]) => fd(cfg.assets.trailer.refurbFd[k])).join(", ")],
                ["Most times you can refurbish a trailer", num(cfg.assets.trailer.maxRefurbs)],
                [`You can't refurbish a trailer after its odometer reaches this: ${trailers.map(([name]) => name.toLowerCase()).join(", ")}`, trailers.map(([, k]) => mi(cfg.assets.trailer.lifeMi[k])).join(", ")],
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
                ["Minimum weekly rent on an extra truck leased from the lessor", fd(cfg.freeEntry.leases.minWeeklyFd)],
                ["Shortest lease", days(cfg.freeEntry.leases.minTermDays)],
                ["Most trucks you can lease from the lessor at once", num(cfg.freeEntry.leases.maxPerCompany)],
                ...(cfg.freeEntry.leases.byValue.enabled
                  ? [
                      ["Minimum weekly rent on any leased truck, as a share of its value", pct(cfg.freeEntry.leases.byValue.weeklyShareOfValue, 1)],
                      ["Held back from each payment until the deposit is full", pct(cfg.freeEntry.leases.byValue.escrowShareOfPay)],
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
          ["A hired driver's pay per mile, before the wage index and what each person asks for change it", range(cfg.labor.driver.payPerMile[0], cfg.labor.driver.payPerMile[1], perMile)],
          ["Per diem, once a driver has been idle away from home for a full day", `${fd(cfg.labor.driver.perDiemFd)} per day`],
          ["A dispatcher's pay per week for a full span of trucks, before the same changes", range(cfg.labor.dispatcher.payPerWeek[0], cfg.labor.dispatcher.payPerWeek[1], fd)],
          ["Idle fee on a truck you own but aren't using", `${fd(c.idleFeePerDay)} per day, from day ${num(c.idleFeeAfterDays)}`],
          ["Yard rent per week, for each truck after the first", `around ${fd(cfg.homeBase.yardPerTruckWeek)}, depending on how big your city is and how crowded it is`],
        ],
      ),
      table(
        ["Truck number", "Fleet overhead per week, for that truck"],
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
          ["A year's premium per truck with a satisfactory rating, before your city, where your trucks sleep, the insurance market and the size of your fleet change it", fd(cfg.insurance.baseAnnualPerTruck)],
          ["Multiplied by this if you have no rating yet", num(cfg.insurance.rating.none, 2)],
          ["Multiplied by this if you're rated conditional", num(cfg.insurance.rating.conditional, 2)],
          ["Multiplied by this if you're rated unsatisfactory", num(cfg.insurance.rating.unsatisfactory, 2)],
          ["Each open safety alert adds", pct(cfg.insurance.perAlert)],
          [`With a clean record and authority ${num(cfg.insurance.cleanYears)} seasons old, the premium drops to`, pct(cfg.insurance.cleanDiscount)],
          ...(assetsOn
            ? [
                ["Physical-damage coverage on the tractors and trailers you own, per year, as a share of their value", pct(cfg.assets.physicalDamage.annualShareOfValue, 1)],
                ["If a truck or trailer is totaled or stolen, insurance pays its value minus", fd(cfg.assets.physicalDamage.deductibleFd)],
              ]
            : []),
        ],
      ),
      ...(sd.enabled
        ? [
            h3("Fleet discounts"),
            p(
              `A bigger fleet pays less for diesel on the road and for new tractors and trailers from the dealer. With a clean record, it pays less for insurance too. Every truck you have counts, parked or not. With ${num(sd.from)} trucks or fewer, there's no discount. After that, it grows a step with each truck you add.`,
            ),
            table(
              ["Trucks", "Discount"],
              scaleRows.map((n) => [num(n), pct(scaleAt(n), 1)]),
            ),
            p(`Above ${num(50)} trucks, it stays at ${pct(scaleAt(50), 1)}. See ${link("fleet-scale")}.`),
          ]
        : []),
      p(`The truck you start with, leased from the lessor, is covered by the lessor's policy. An extra truck you lease from the lessor, or one of your own, is covered by yours. See ${link("insurance")}.`),

      ...(pay.enabled
        ? [
            h2("Getting paid"),
            table(
              ["", "Figure"],
              [
                ["Shippers pay an invoice", `${days(pay.termsDays)} after delivery`],
                ...(pay.lessorPaysOnDelivery ? [["For the truck you start with, leased from the lessor, the lessor pays you", "the day you deliver"]] : []),
                ...(pay.cashNow.enabled ? [["The fee for Cash now on an invoice, without a factoring contract", `${pct(pay.cashNow.spotPct)}, plus ${pct(pay.cashNow.agingPerDay, 1)} for each day since the delivery, up to ${pct(pay.cashNow.agingCap)} more${cfg.standing.enabled ? `. If your standing gets you paid in ${num(cfg.standing.perks.netDays)} days, it starts at ${pct(pay.cashNow.spotPct + Math.min(pay.cashNow.agingCap, pay.cashNow.agingPerDay * Math.max(0, pay.termsDays - cfg.standing.perks.netDays)), 1)}` : ""}`]] : []),
                ...(pay.factoring.contract.enabled
                  ? [
                      [
                        "A factoring contract's share of each invoice",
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
              ["", "Claim, as a share of the load's pay when you booked it"],
              [
                ["Delivered after its deliver-by time", pct(win.lateClaimShare)],
                ["Your truck isn't at the shipper when pickup closes (you lose the load)", pct(win.noShowClaimShare)],
                ["Released before pickup", pct(win.cancelClaimShare.early)],
                [`Released in the last ${num(win.urgencyRounds)} rounds before its pickup closes`, pct(win.cancelClaimShare.urgent)],
              ],
            ),
            p(
              `The pay when you booked the load includes fuel and tolls. If a breakdown forces you to release a load, the claim is the ${pct(win.cancelClaimShare.early)} one.${
                win.claimsOnBookNow ? " If you won the load by hand for less than its Book now price, the claim is based on the Book now price." : ""
              } You're billed for a claim like any other bill, and each one also counts against your reputation. See ${link("delivery-windows")}.`,
            ),
          ]
        : []),
      ...(rep3
        ? [
            h2("Reputation"),
            p(
              `Reputation starts at the top, and three things take away from it. A new company starts at ${pct(1 - rep3.experience, 1)}, because the experience part takes off its full amount on day one and the other two take off nothing.`,
            ),
            table(
              ["Part", "The most it takes off", "What makes it take off more"],
              [
                [
                  "Safety record",
                  pct(rep3.safety, 1),
                  `Violations and crashes on your safety record. It takes off at least ${pct(rep3.floors.conditional)} of its maximum if you're rated conditional, at least ${pct(rep3.floors.alert)} if you have a safety alert open, and all of it if you're rated unsatisfactory.`,
                ],
                [
                  "Service failures",
                  pct(rep3.service, 1),
                  `No-shows, releases, late deliveries and cargo claims, compared with the loads you've delivered (every company starts with ${num(cfg.reputation.priorLoads)} clean ones). It takes off its maximum when failures reach ${pct(rep3.serviceWorstShare)} of your loads. Your failures and your loads both fade by half every ${days(rep3.serviceHalfLifeDays)}.`,
                ],
                [
                  "Experience",
                  pct(rep3.experience, 1),
                  `A new company starts with the full amount taken off. Each load you haul for the game's shippers shrinks it, and it's gone after ${num(rep3.experienceCap)} of those loads. A run of ${mi(rep3.fullLoadMi)} or more counts as a full load, and a shorter one counts in proportion. Your own freight doesn't count. The count fades by half every ${days(rep3.experienceHalfLifeDays)}.`,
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
          ["Holding cost per week, on cash above your working capital", pct(h.weeklyRate)],
          ["Working capital, at least", fd(h.minProtectedFd)],
          ["Working capital, otherwise", `what you paid the game to run your company in the last ${num(cfg.seasonClose.workingCapitalWeeks)} weeks`],
          ...(cfg.cashReserve.enabled ? [["The most the Reserve can protect from it", `${num(cfg.cashReserve.capWeeks)} weeks of your average spending`]] : []),
          [`A week counts as in debt if ${cfg.insolvency.countReserve && cfg.cashReserve.enabled ? (cfg.insolvency.windUpSettlesFully ? "your cash, the Reserve and your lease deposit together are" : "your cash and the Reserve together are") : cfg.insolvency.windUpSettlesFully ? "your cash and your lease deposit together are" : "your cash is"} below`, fd(-cfg.insolvency.debtLimitFd)],
          ["Weeks in debt in a row before the company is liquidated (shut down and sold off)", num(cfg.insolvency.weeksInDebt)],
          ["Shortest wait to start again after a liquidation", days(cfg.insolvency.restartAfterDays)],
        ],
      ),
      example({
        title: "A week's holding cost",
        lines: [
          { say: "Your cash when the weekly charge comes", fig: fd(h.minProtectedFd * 2) },
          { say: "Working capital (you didn't spend much, so it's the minimum)", fig: fd(h.minProtectedFd), op: "−" },
          { say: "Cash above working capital", fig: fd(h.minProtectedFd), op: "=" },
          { say: "Holding cost rate", fig: pct(h.weeklyRate), op: "×" },
        ],
        result: { say: "Charged that week", fig: fd(h.minProtectedFd * h.weeklyRate), op: "=" },
        note: "If you spend more, your working capital grows with it. If you spend the cash on a truck, it isn't cash anymore, so it isn't charged.",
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
                  ? [[`A purchase loan during your authority's first ${pf.collateral.newBusiness.years === 1 ? "year" : `${num(pf.collateral.newBusiness.years)} years`}: down payment`, `${pct(pf.collateral.newBusiness.downAdd)} more`]]
                  : []),
                ["A purchase loan: interest per week", range(pf.weeklyRate[0], pf.weeklyRate[1], (x) => pct(x, 1))],
                ["A purchase loan: term", `${num(pf.termWeeks)} weeks${pf.collateral?.enabled ? ", shorter on an older truck" : ""}`],
                ["A purchase loan: FD stake locked until it's paid off, as a share of the loan", pct(pf.stakeShare)],
                ["Most purchase loans at once", `${num(pf.maxLoans[1])} to ${num(pf.maxLoans[0])}, depending on your credit`],
                ...(pf.collateral?.enabled ? [["An older or high-mileage truck", `needs a bigger down payment${pf.collateral.weeklyRatePerYear > 0 ? ", and an older one pays more interest" : ""}`]] : []),
              ]
            : []),
          ...(efOpen
            ? [
                ["A loan against a truck you own: interest per week", pct(cfg.equipmentFinance.weeklyRate)],
                ["A loan against a truck you own: the most you can borrow, as a share of its value", pct(cfg.equipmentFinance.maxLoanToValue)],
                ["A loan against a truck you own: term", `${num(cfg.equipmentFinance.termWeeks)} weeks`],
              ]
            : []),
        ],
      ),
      p(`${pf.enabled ? "The better your credit, the smaller your down payment, the lower your interest and the more purchase loans you can have. " : ""}See ${link("credit-and-loans")}.`),

      ...(st.enabled
        ? [
            h2("Stakes"),
            table(
              ["Trucks you can run", "FD staked"],
              st.truckTiers.map(([trucks, stake]) => [num(trucks), stake > 0 ? fd(stake) : "None"]),
            ),
            table(
              ["", "Figure"],
              [
                ...(yards.enabled
                  ? [["Trucks your yard holds: none, small, large", `${num(yards.trucksWithoutYard)}, ${num(yards.items.yardSmall.trucks)}, ${num(yards.items.yardLarge.trucks)}`]]
                  : []),
                ...(!st.lockDiscounts.enabled
                  ? st.discounts.map(([stake, d]) => [`Discount on diesel, upkeep, rebuilds, insurance and posting fees with ${fd(stake)} staked`, pct(d)])
                  : []),
                ["A brokerage's bond", fd(st.roles.broker)],
                ["Unstaking takes", days(st.exitDays)],
                ["Unstaking right away costs", pct(st.instantHaircut)],
              ],
            ),
            p(`${yards.enabled ? "Your stake and your yard each limit how many trucks you can run, and the lower limit applies. " : ""}See ${link("stakes-and-bonds")}.`),
          ]
        : []),

      h2("Contracts"),
      table(
        ["", "Figure"],
        [
          ["A contract's term", days(cfg.contracts.termDays)],
          ["Loads per week on a contract", range(cfg.contracts.loadsPerWeek[0], cfg.contracts.loadsPerWeek[1], num)],
          ["An offer stays open", days(cfg.contracts.offerDays)],
          ["A tendered load waits for an answer", hours(cfg.contracts.tenderHours)],
          ...(cfg.contracts.direct.enabled
            ? [
                ["Most contracts at once", `${num(cfg.labor.managers.sales.contractsEach)} for each sales rep you employ`],
                [`Most loads per week your contracts can have, for each truck with that trailer${sw.workingTrucks ? " (how much a truck counts depends on its recent work)" : ""}`, num(cfg.contracts.direct.loadsPerTruckWeek)],
              ]
            : [["Most contracts at once", num(cfg.contracts.maxPerCompany)]]),
        ],
      ),
      p(`See ${link("contracts-and-tenders")}.`),

      h2("Miles"),
      table(
        ["", "Figure"],
        [
          ["What a late delivery earns, as a share of the load's Miles", pct(cfg.miles.onTime.late)],
          ...(earlyTier ? [["What an early delivery earns", pct(cfg.miles.onTime.early)]] : []),
          ["Most Miles a company can earn in a day", num(cfg.miles.dailyCapPerCompany)],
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
                      ["Average trucks per city before the next one opens", num(mapTrucksPerHub(cfg).shared)],
                      ...(mapTrucksPerHub(cfg).test !== null ? [["The same, in a test world", num(mapTrucksPerHub(cfg).test!)]] : []),
                      ["How many days the average is taken over", days(cfg.freight.openMap.windowDays)],
                    ]
                  : []),
                ...(local
                  ? [
                      ["Cities open from the first day", num(hubs.length)],
                      ["Loads per day an average-size city aims to post with no trucks there", num(local.floorAverage)],
                      ["The most a city's freight moves in a day, in all but the largest cities", loadsWord(local.stepLoads)],
                      ...(local.firstDays > 0 ? [["How long a city's freight can grow faster than that, from its first truck", days(local.firstDays)]] : []),
                      ["The fewest places a city ships from and receives at", num(local.leastPlaces)],
                    ]
                  : []),
                ...(sw.followTrucks ? [["Loads per day the shippers aim to post for each truck", num(cfg.freight.followTrucks.perTruckDay, 1)]] : []),
              ],
            ),
            p(`See ${link("who-else-is-out-there")}, ${link("the-map-opens-city-by-city")} and ${link("a-world-of-players")}.`),
          ]
        : []),

      julia("If a number here surprises you, it's probably because it surprised me first. The articles under each table explain why it's set that way and what it does to your week."),
    ],
  });
};
