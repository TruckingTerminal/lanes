import { readdirSync, readFileSync } from "node:fs";
import type { DayMetrics, RunReport } from "@lanes/engine";
import { burnsOf } from "./gate.js";

// Side-by-side means across seeds for two or more run folders.
//   npx tsx apps/sim/src/compare.ts runs/cycle-seasons-on runs/cycle-seasons-off
const dirs = process.argv.slice(2);
type Run = RunReport & { daily: DayMetrics[] };
const runs: Run[][] = dirs.map((dir) =>
  readdirSync(dir)
    .filter((f) => f.startsWith("report-seed") && f.endsWith(".json"))
    .map((f) => {
      const { report, days } = JSON.parse(readFileSync(`${dir}/${f}`, "utf8")) as { report: RunReport; days: DayMetrics[] };
      return { ...report, daily: days };
    }),
);
/** Mean of f over the days where the demand dial is in a boom (> 1.1) or a bust (< 0.9). */
const phase = (r: Run, boom: boolean, f: (d: DayMetrics) => number) => {
  const ds = r.daily.filter((d) => (boom ? d.cycle > 1.1 : d.cycle < 0.9));
  return ds.length ? ds.reduce((s, d) => s + f(d), 0) / ds.length : NaN;
};

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const range = (xs: number[], f: (x: number) => string) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? `${f(mean(xs))} (${f(s[0]!)}–${f(s.at(-1)!)})` : "n/a";
};
const fd = (x: number) => (Math.abs(x) >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : Math.abs(x) >= 1e3 ? `${(x / 1e3).toFixed(0)}k` : x.toFixed(0));
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const x2 = (x: number) => `${x.toFixed(2)}×`;
const n0 = (x: number) => x.toFixed(0);
const usd4 = (x: number) => `$${x.toPrecision(2)}`;

type Row = [string, (rs: Run[]) => string];
type Valuation = NonNullable<NonNullable<Run["realMoney"]>["token"]>["valuation"];
// The burns that leave the circular economy's cap for good (ledger CIRCULAR_BURNS); a launch reset refills the reserve instead.
const CAP_BURNS = ["season_close", "buyback", "exchange_fee", "airdrop_forfeit", "unstake_haircut", "profit_tax_burn", "asset_burn", "lock_slash"];
/** Market cap and FDV: the report's own, or for reports written before them, from the daily price, supply, locked FD and burns. */
const valuationOf = (r: Run): Valuation | null => {
  const tk = r.realMoney?.token;
  if (!tk) return null;
  if (tk.valuation) return tk.valuation;
  const cap = 1_000_000_000;
  let burned = 0;
  const pts = r.daily.map((d) => {
    for (const k of CAP_BURNS) burned += (d.burnByTag as Record<string, number> | undefined)?.[k] ?? 0;
    const circulating = Math.max(0, d.supplyFd - (d.lockedFd ?? 0));
    const total = cap - burned;
    return { day: d.day, price: d.priceUsd, circulating, total };
  });
  const live = pts.filter((p) => p.day >= tk.launchDay);
  const first = live[0] ?? pts.at(-1)!;
  const end = pts.at(-1)!;
  return {
    launch: { marketCapUsd: tk.price.launchUsd * first.circulating, fdvUsd: tk.price.launchUsd * first.total, circulatingFd: first.circulating, totalSupplyFd: first.total },
    end: { marketCapUsd: end.price * end.circulating, fdvUsd: end.price * end.total, circulatingFd: end.circulating, totalSupplyFd: end.total },
    peakMarketCapUsd: Math.max(0, ...live.map((p) => p.price * p.circulating)),
    peakFdvUsd: Math.max(0, ...live.map((p) => p.price * p.total)),
  };
};
/** The player share of markets: the report's own, or for reports written before it existed, what the daily data and the sinks give (no insurance). */
const share = (r: Run): { newTrucks: number; shopWork: number; freight: number } => {
  if (r.playerShare) return r.playerShare;
  const sumD = (k: keyof DayMetrics) => r.daily.reduce((s, d) => s + (((d as unknown as Record<string, number>)[k as string]) ?? 0), 0);
  const orders = sumD("ordersPlaced");
  const shopList = (r.sinksByTag.parts ?? 0) / 0.7;
  const npcShop = (r.sinksByTag.maintenance ?? 0) + (r.sinksByTag.repairs ?? 0) + (r.sinksByTag.rebuild ?? 0) + (r.sinksByTag.road_service ?? 0);
  const posted = sumD("posted");
  return { newTrucks: orders > 0 ? sumD("dealershipSales") / orders : 0, shopWork: shopList + npcShop > 0 ? shopList / (shopList + npcShop) : 0, freight: posted > 0 ? sumD("facilityPosted") / posted : 0 };
};
/**
 * What follows a burned figure where token.circular.burnsToReserve sent the runs' burns to the reserve (gate.ts burnsOf):
 * `kept`, the part of the figure that was destroyed, from what the run destroyed (none, unless the row says). Where every burn
 * was destroyed nothing follows, and the row reads as it did.
 */
const went = (rs: Run[], kept: (destroyedFd: number, r: Run) => number = () => 0): string => {
  const burns = rs.map((r) => burnsOf(r.daily));
  if (!burns.some((b) => b.toReserveFd > 0)) return "";
  const k = mean(rs.map((r, i) => kept(burns[i]!.destroyedFd, r)));
  return k > 0 ? ` (${fd(k)} destroyed, the rest to the reserve)` : " (to the reserve)";
};
const years = Math.max(...runs.map((rs) => rs[0]?.inflation.years.length ?? 0));
const rows: Row[] = [];
for (let y = 0; y < years; y++) {
  rows.push([`Supply before year ${y + 1} close`, (rs) => range(rs.map((r) => r.inflation.years[y]?.preCloseFd ?? NaN).filter(Number.isFinite), fd)]);
}
for (let y = 1; y < years; y++) {
  rows.push([`Supply growth, year ${y + 1} vs ${y}`, (rs) => range(rs.map((r) => r.inflation.years[y]?.growthVsPriorYear ?? NaN).filter(Number.isFinite), x2)]);
}
for (let y = 0; y < years; y++) {
  rows.push([`Avg rate, year ${y + 1} (FD/mi)`, (rs) => range(rs.map((r) => r.inflation.years[y]?.avgRate ?? NaN).filter(Number.isFinite), (x) => x.toFixed(2))]);
}
rows.push(
  ["Sinks/faucets (operating and the settlement fee), all quarters", (rs) => range(rs.flatMap((r) => r.cycleQuarters.map((q) => q.sinkFaucetRatio)), pct)],
  ["Sinks incl. burn / faucets, whole run", (rs) => range(rs.map((r) => {
    const f = r.seasons.reduce((s, x) => s + x.faucetFd, 0);
    const k = r.seasons.reduce((s, x) => s + x.sinkFd + (x.burnedFd ?? 0), 0);
    return f > 0 ? k / f : NaN;
  }), pct)],
  ["Wealth Gini", (rs) => range(rs.map((r) => r.wealth.gini), (x) => x.toFixed(2))],
  ["Top 1% share of wealth", (rs) => range(rs.map((r) => r.wealth.top1Share), pct)],
  ["Top 10% share of wealth", (rs) => range(rs.map((r) => r.wealth.top10Share), pct)],
  ["Miles Gini", (rs) => range(rs.map((r) => r.wealth.milesGini), (x) => x.toFixed(2))],
  ["Avg wealth: owner-operator", (rs) => range(rs.map((r) => r.wealth.avgBySegment.oo ?? 0), fd)],
  ["Avg wealth: fleet", (rs) => range(rs.map((r) => r.wealth.avgBySegment.fleet ?? 0), fd)],
  ["Avg wealth: broker", (rs) => range(rs.map((r) => r.wealth.avgBySegment.broker ?? 0), fd)],
  ["Repossessions", (rs) => range(rs.map((r) => r.failures.repossessions), n0)],
  ["Companies repossessed", (rs) => range(rs.map((r) => r.failures.companiesRepossessed), n0)],
  ["Carriers wiped out", (rs) => range(rs.map((r) => r.failures.wipedOut), n0)],
  ["Companies in debt at end", (rs) => range(rs.map((r) => r.failures.inDebtAtEnd), n0)],
  ["Debt in red balances at end", (rs) => range(rs.map((r) => r.failures.debtFd), fd)],
  ["Liquidations", (rs) => range(rs.map((r) => r.failures.bankruptcies ?? 0), n0)],
  ["Companies liquidated at least once", (rs) => range(rs.map((r) => r.failures.companiesBankrupt ?? 0), n0)],
  ["…of them owner-operators / fleets / brokers", (rs) => ["oo", "fleet", "broker"].map((s) => n0(mean(rs.map((r) => r.failures.bankruptBySegment?.[s] ?? 0)))).join(" / ")],
  ["Debt written off at restart (faucet)", (rs) => range(rs.map((r) => r.failures.debtWrittenOffFd ?? 0), fd)],
  ["Holding cost paid (sink)", (rs) => range(rs.map((r) => r.sinksByTag.holding_cost ?? 0), fd)],
  ["Fuel tax paid, IFTA-style (sink)", (rs) => range(rs.map((r) => r.sinksByTag.fuel_tax ?? 0), fd)],
  ["Sales tax paid (sink)", (rs) => range(rs.map((r) => r.sinksByTag.sales_tax ?? 0), fd)],
  ["New equipment tax paid (sink)", (rs) => range(rs.map((r) => r.sinksByTag.new_equipment_tax ?? 0), fd)],
  ["Managers' pay (sink)", (rs) => range(rs.map((r) => r.sinksByTag.management ?? 0), fd)],
  ["Businesses: upkeep / parts (sinks)", (rs) => `${fd(mean(rs.map((r) => r.sinksByTag.business_upkeep ?? 0)))} / ${fd(mean(rs.map((r) => r.sinksByTag.parts ?? 0)))}`],
  ["Businesses open at end: shops / truck stops / fuel stations (owners' FD per business-year, purchase included)", (rs) => {
    const k = (kind: string) => `${Math.round(mean(rs.map((r) => r.businesses?.[kind]?.open ?? 0)))} (${fd(mean(rs.map((r) => r.businesses?.[kind]?.netFdPerYear ?? 0)))})`;
    return `${k("shop")} / ${k("truckStop")} / ${k("fuelStation")}`;
  }],
  ["Businesses: the trade alone per business-year, shops / truck stops / fuel stations (average purchase)", (rs) => {
    const k = (kind: string) => `${fd(mean(rs.map((r) => r.businesses?.[kind]?.tradeFdPerYear ?? 0)))} (${fd(mean(rs.map((r) => r.businesses?.[kind]?.purchaseFd ?? 0)))})`;
    return `${k("shop")} / ${k("truckStop")} / ${k("fuelStation")}`;
  }],
  ["Legs held by a winter pass closure", (rs) => range(rs.map((r) => r.wear.passClosures ?? 0), n0)],
  ["Dock waits / hours per wait / missed appointment slots", (rs) => {
    const waits = mean(rs.map((r) => r.operations?.dockWaits ?? 0));
    const hours = mean(rs.map((r) => r.operations?.dockWaitHours ?? 0));
    return `${n0(waits)} / ${waits > 0 ? (hours / waits).toFixed(1) : "0"} / ${n0(mean(rs.map((r) => r.operations?.missedSlots ?? 0)))}`;
  }],
  ["Cargo thefts / cargo value stolen / flatbed damage claims", (rs) => `${n0(mean(rs.map((r) => r.operations?.cargoThefts ?? 0)))} / ${fd(mean(rs.map((r) => r.operations?.cargoTheftFd ?? 0)))} / ${n0(mean(rs.map((r) => r.operations?.flatbedDamage ?? 0)))}`],
  ["Reefer unit fuel (sink)", (rs) => range(rs.map((r) => r.sinksByTag.reefer_fuel ?? 0), fd)],
  // Assets and destruction (the EVE plan, step 4): the bar is new equipment at 15% or more of all sinks.
  ["Robbery: crews hired / hits / rigs chopped", (rs) => `${n0(mean(rs.map((r) => r.robbery?.hires ?? 0)))} / ${n0(mean(rs.map((r) => r.robbery?.hits ?? 0)))} / ${n0(mean(rs.map((r) => r.robbery?.rigsTaken ?? 0)))}`],
  ["Robbery: cargo taken / paid to hirers / crew fees / security fittings bought", (rs) => `${fd(mean(rs.map((r) => r.robbery?.cargoTakenFd ?? 0)))} / ${fd(mean(rs.map((r) => r.robbery?.takePaidFd ?? 0)))} / ${fd(mean(rs.map((r) => r.robbery?.feesFd ?? 0)))} / ${fd(mean(rs.map((r) => r.robbery?.fittingsFd ?? 0)))}`],
  // The Back Lot (2026-11-01).
  ["Back Lot: fences paid / chop shops paid / their resales / victims paid from stakes / bounties posted → paid", (rs) => `${fd(mean(rs.map((r) => r.robbery?.fencePaidFd ?? 0)))} / ${fd(mean(rs.map((r) => r.robbery?.chopPaidFd ?? 0)))} / ${fd(mean(rs.map((r) => r.robbery?.resaleFd ?? 0)))} / ${fd(mean(rs.map((r) => r.robbery?.victimsPaidFd ?? 0)))} / ${fd(mean(rs.map((r) => r.robbery?.bountiesPostedFd ?? 0)))} → ${fd(mean(rs.map((r) => r.robbery?.bountiesPaidFd ?? 0)))}`],
  // The Back Lot v2 (robbery.lot, 2026-11-01).
  ["Back Lot v2: crews caught / talked / gave up; investigations / convictions / fines / suspensions", (rs) => `${n0(mean(rs.map((r) => r.robbery?.caught ?? 0)))} / ${n0(mean(rs.map((r) => r.robbery?.talked ?? 0)))} / ${n0(mean(rs.map((r) => r.robbery?.gaveUp ?? 0)))}; ${n0(mean(rs.map((r) => r.robbery?.investigations ?? 0)))} / ${n0(mean(rs.map((r) => r.robbery?.convictions ?? 0)))} / ${fd(mean(rs.map((r) => r.robbery?.finesFd ?? 0)))} / ${n0(mean(rs.map((r) => r.robbery?.suspensions ?? 0)))}`],
  ["Back Lot v2: hirers' net (take − fees) / yard security bought (yards with any) / deductibles the lessor carried; companies hot at end / max heat", (rs) => `${fd(mean(rs.map((r) => (r.robbery?.takePaidFd ?? 0) - (r.robbery?.feesFd ?? 0))))} / ${fd(mean(rs.map((r) => r.robbery?.yardSecurityFd ?? 0)))} (${n0(mean(rs.map((r) => r.robbery?.yardsSecured ?? 0)))}) / ${fd(mean(rs.map((r) => r.robbery?.lessorWaivedFd ?? 0)))}; ${n0(mean(rs.map((r) => r.robbery?.heatOver ?? 0)))} / ${n0(mean(rs.map((r) => r.robbery?.heatMax ?? 0)))}`],
  ["Leases by value: NPC lease deposits held at end", (rs) => range(rs.map((r) => r.truckMoney?.leaseDepositsEndFd ?? 0), fd)],
  ["Purchase loans: made / still owed at end (open loans)", (rs) => `${fd(mean(rs.map((r) => r.truckMoney?.loansMadeFd ?? 0)))} / ${fd(mean(rs.map((r) => r.truckMoney?.loansOwedEndFd ?? 0)))} (${n0(mean(rs.map((r) => r.truckMoney?.loansOpenEnd ?? 0)))})`],
  ["Purchase loans: interest / defaults / trucks taken back / stakes slashed / written off", (rs) => `${fd(mean(rs.map((r) => r.truckMoney?.interestFd ?? 0)))} / ${n0(mean(rs.map((r) => r.truckMoney?.defaults ?? 0)))} / ${n0(mean(rs.map((r) => r.truckMoney?.seized ?? 0)))} / ${fd(mean(rs.map((r) => r.truckMoney?.stakeSlashedFd ?? 0)))} / ${fd(mean(rs.map((r) => r.truckMoney?.writtenOffFd ?? 0)))}`],
  ["Assets: new equipment bought / its share of all sinks (bar: 15%+)", (rs) => `${fd(mean(rs.map((r) => r.assets?.newEquipmentFd ?? 0)))} / ${pct(mean(rs.map((r) => r.assets?.newEquipmentShareOfSinks ?? 0)))} (${pct(Math.min(...rs.map((r) => r.assets?.newEquipmentShareOfSinks ?? 0)))}–${pct(Math.max(...rs.map((r) => r.assets?.newEquipmentShareOfSinks ?? 0)))})`],
  ["Assets: all equipment costs (new, NPC lease share, trailer rent, rebuilds) / share of sinks", (rs) => `${fd(mean(rs.map((r) => r.assets?.allEquipmentFd ?? 0)))} / ${pct(mean(rs.map((r) => r.assets?.allEquipmentShareOfSinks ?? 0)))}`],
  ["Player share: new trucks / shop work / insurance / freight (EVE bar: players make most of it)", (rs) => `${pct(mean(rs.map((r) => share(r).newTrucks)))} / ${pct(mean(rs.map((r) => share(r).shopWork)))} / ${rs.some((r) => r.playerShare) ? pct(mean(rs.map((r) => r.playerShare?.insurance ?? 0))) : "n/a"} / ${pct(mean(rs.map((r) => share(r).freight)))}`],
  ["Assets: tractors / trailers scrapped, rigs written off, trailers stolen from yards", (rs) => `${n0(mean(rs.map((r) => r.assets?.scrappedTractors ?? 0)))} / ${n0(mean(rs.map((r) => r.assets?.scrappedTrailers ?? 0)))} / ${n0(mean(rs.map((r) => r.assets?.totalLosses ?? 0)))} / ${n0(mean(rs.map((r) => r.assets?.yardThefts ?? 0)))}`],
  ["Assets: factory built tractors / trailers; sold by player dealerships (FD)", (rs) => `${n0(mean(rs.map((r) => r.assets?.factoryTractors ?? 0)))} / ${n0(mean(rs.map((r) => r.assets?.factoryTrailers ?? 0)))}; ${n0(mean(rs.map((r) => r.assets?.dealershipSales ?? 0)))} (${fd(mean(rs.map((r) => r.assets?.dealershipSalesFd ?? 0)))})`],
  ["Assets: trade-ins / player leases taken / businesses, facilities and yards resold", (rs) => `${n0(mean(rs.map((r) => r.assets?.tradeIns ?? 0)))} / ${n0(mean(rs.map((r) => r.assets?.playerLeases ?? 0)))} / ${n0(mean(rs.map((r) => r.assets?.assetSales ?? 0)))}`],
  ["Assets: owned trailers / rentals out / tractors on lease, at end; swaps and refurbishments", (rs) => `${n0(mean(rs.map((r) => r.assets?.ownedTrailersEnd ?? 0)))} / ${n0(mean(rs.map((r) => r.assets?.rentalsOutEnd ?? 0)))} / ${n0(mean(rs.map((r) => r.assets?.leasedOutEnd ?? 0)))}; ${n0(mean(rs.map((r) => r.assets?.trailerSwaps ?? 0)))} / ${n0(mean(rs.map((r) => r.assets?.refurbs ?? 0)))}`],
  ["Nights at a site / on the shoulder / shoulder tickets / sites found full", (rs) => `${n0(mean(rs.map((r) => r.parking?.siteNights ?? 0)))} / ${n0(mean(rs.map((r) => r.parking?.shoulderNights ?? 0)))} / ${n0(mean(rs.map((r) => r.parking?.tickets ?? 0)))} / ${n0(mean(rs.map((r) => r.parking?.sitesFull ?? 0)))}`],
  ["Breakdowns served by truck stops / hub shops / NPC road service", (rs) => `${Math.round(mean(rs.map((r) => r.wear.roadService?.stop ?? 0)))} / ${Math.round(mean(rs.map((r) => r.wear.roadService?.hub ?? 0)))} / ${Math.round(mean(rs.map((r) => r.wear.roadService?.npc ?? 0)))}`],
  ["Shops, NPC: maintenance / repairs / rebuilds (sinks)", (rs) => `${fd(mean(rs.map((r) => r.sinksByTag.maintenance ?? 0)))} / ${fd(mean(rs.map((r) => r.sinksByTag.repairs ?? 0)))} / ${fd(mean(rs.map((r) => r.sinksByTag.rebuild ?? 0)))}`],
  ["Shipper defaults on brokered loads", (rs) => range(rs.map((r) => r.failures.shipperDefaults ?? 0), n0)],
  ["Equipment Finance written off", (rs) => range(rs.map((r) => r.failures.writtenOffFd), fd)],
  ["Used-truck sales", (rs) => range(rs.map((r) => r.usedMarket.sales), n0)],
  ["NPC used lot: rigs sold / FD taken (sink)", (rs) => `${n0(mean(rs.map((r) => r.usedMarket.npcLotSold ?? 0)))} / ${fd(mean(rs.map((r) => r.sinksByTag.used_lot ?? 0)))}`],
  ["Owned trucks at end", (rs) => range(rs.map((r) => r.daily.at(-1)!.ownedTrucks), n0)],
  ["Extra leases out, average", (rs) => range(rs.map((r) => r.daily.reduce((s, d) => s + (d.leasedTrucks ?? 0), 0) / r.daily.length), n0)],
  ["Tractor cap at end", (rs) => range(rs.map((r) => r.daily.at(-1)!.tractorCap ?? NaN).filter(Number.isFinite), n0)],
  ["Player trucks running in booms / busts", (rs) =>
    `${n0(mean(rs.map((r) => phase(r, true, (d) => d.ownedTrucks + (d.leasedTrucks ?? 0)))))} / ${n0(mean(rs.map((r) => phase(r, false, (d) => d.ownedTrucks + (d.leasedTrucks ?? 0)))))}`],
  ["Avg rate in booms / busts (FD/mi)", (rs) =>
    `${mean(rs.map((r) => phase(r, true, (d) => d.avgClearedRate))).toFixed(2)} / ${mean(rs.map((r) => phase(r, false, (d) => d.avgClearedRate))).toFixed(2)}`],
  ["Loads expired unhauled per day, booms", (rs) => range(rs.map((r) => phase(r, true, (d) => d.expired)), n0)],
  ["Fleet profit per truck-week after overhead", (rs) => range(rs.map((r) => r.carriersBySegment.fleet?.afterOverheadPerTruckWeek ?? 0), fd)],
  ["Owner-operator profit per truck-week", (rs) => range(rs.map((r) => r.carriersBySegment.oo?.afterOverheadPerTruckWeek ?? 0), fd)],
  ["FD burned outside operations (buyback, launch, fees)", (rs) => range(rs.map((r) => Object.values(r.burnsByTag ?? {}).reduce((a, b) => a + b, 0)), fd) + went(rs, (d) => d)],
  ["Buyback: FD bought and burned", (rs) => range(rs.map((r) => r.realMoney?.buyback?.boughtFd ?? 0), fd) + went(rs, (d, r) => Math.min(d, r.realMoney?.buyback?.boughtFd ?? 0))],
  ["Buyback: average clearing price ($/FD)", (rs) => range(rs.map((r) => r.realMoney?.buyback?.avgPriceUsd ?? NaN).filter(Number.isFinite), usd4)],
  ["Buyback: price, lowest / highest quarter ($/FD)", (rs) => {
    const qs = rs.flatMap((r) => (r.realMoney?.buyback?.byQuarter ?? []).map((q) => q.priceUsd ?? NaN)).filter(Number.isFinite);
    return qs.length ? `${usd4(Math.min(...qs))} / ${usd4(Math.max(...qs))}` : "n/a";
  }],
  ["Buyback: share of FD offered that was bought", (rs) => range(rs.map((r) => {
    const qs = r.realMoney?.buyback?.byQuarter ?? [];
    const off = qs.reduce((s, q) => s + q.offeredFd, 0);
    return off > 0 ? qs.reduce((s, q) => s + q.boughtFd, 0) / off : NaN;
  }).filter(Number.isFinite), pct)],
  ["$ taken out per company-week: owner-operator / fleet / broker", (rs) =>
    ["oo", "fleet", "broker"].map((s) => `$${mean(rs.map((r) => r.realMoney?.usdOutPerCompanyWeek?.[s] ?? 0)).toFixed(2)}`).join(" / ")],
  ["Token: price at launch → end ($/FD)", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? `${usd4(mean(t.map((x) => x!.price.launchUsd)))} → ${range(t.map((x) => x!.price.endUsd), usd4)}` : "n/a";
  }],
  ["Token: seeds that hold the launch price / whose pool dollars grew", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? `${t.filter((x) => x!.gates?.holdsLaunchPrice).length}/${t.length} / ${t.filter((x) => x!.gates?.poolDollarsGrew).length}/${t.length}` : "n/a";
  }],
  ["Token: new buying that holds the end price ($ per 1,000 companies a month)", (rs) => range(rs.map((r) => r.realMoney?.token?.demand?.usdPerThousandCompaniesMonth ?? NaN).filter(Number.isFinite), (x) => `$${fd(x)}`)],
  ["Token: FD sold into the pool net of buys, per month", (rs) => range(rs.map((r) => r.realMoney?.token?.demand?.netSoldFdPerMonth ?? NaN).filter(Number.isFinite), fd)],
  // Market cap = price × circulating FD; FDV = price × the cap less burns (Jeff, 2026-10-31).
  ["Token: market cap at launch → end (peak)", (rs) => {
    const v = rs.map(valuationOf).filter((x): x is Valuation => !!x);
    if (!v.length) return "n/a";
    return `$${fd(mean(v.map((x) => x.launch.marketCapUsd)))} → $${fd(mean(v.map((x) => x.end.marketCapUsd)))} (peak $${fd(mean(v.map((x) => x.peakMarketCapUsd)))})`;
  }],
  ["Token: FDV at launch → end (peak); circulating share of total at end", (rs) => {
    const v = rs.map(valuationOf).filter((x): x is Valuation => !!x);
    if (!v.length) return "n/a";
    return `$${fd(mean(v.map((x) => x.launch.fdvUsd)))} → $${fd(mean(v.map((x) => x.end.fdvUsd)))} (peak $${fd(mean(v.map((x) => x.peakFdvUsd)))}); ${pct(mean(v.map((x) => (x.end.totalSupplyFd > 0 ? x.end.circulatingFd / x.end.totalSupplyFd : 0))))}`;
  }],
  ["Token: lowest / highest price", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? `${usd4(mean(t.map((x) => x!.price.minUsd)))} / ${usd4(mean(t.map((x) => x!.price.maxUsd)))}` : "n/a";
  }],
  ["Token: supply right after launch → end (pool included)", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? `${fd(mean(t.map((x) => x!.supply.afterLaunchFd)))} → ${fd(mean(t.map((x) => x!.supply.endFd)))}` : "n/a";
  }],
  ["Token: growth of FD outstanding, launch → end", (rs) => range(rs.map((r) => {
    const s = r.realMoney?.token?.supply;
    return s && s.afterLaunchFd > 0 ? s.endFd / s.afterLaunchFd - 1 : NaN;
  }).filter(Number.isFinite), pct)],
  // The supply ceiling (Jeff, 2026-10-31: "complete supply control").
  ["Supply ceiling: growth allowed; outstanding at end vs the path", (rs) => {
    const c = rs.map((r) => r.realMoney?.token?.ceiling).filter((x) => x);
    return c.length ? `${pct(c[0]!.growth)} over ${c[0]!.overDays} days; ${fd(mean(c.map((x) => x!.endFd)))} vs ${fd(mean(c.map((x) => x!.endCeilingFd)))}` : "off";
  }],
  ["Supply ceiling: worst day over the path / days over", (rs) => {
    const c = rs.map((r) => r.realMoney?.token?.ceiling).filter((x) => x);
    return c.length ? `${(mean(c.map((x) => x!.maxOverShare)) * 100).toFixed(1)}% / ${n0(mean(c.map((x) => x!.daysOver)))}` : "off";
  }],
  ["Supply ceiling: weeks the payouts waited / weeks the dial sat at its floor / vest weeks held", (rs) => {
    const c = rs.map((r) => r.realMoney?.token?.ceiling).filter((x) => x);
    return c.length ? `${n0(mean(c.map((x) => x!.weeksHolding)))} / ${n0(mean(c.map((x) => x!.weeksAtFloor)))} / ${n0(mean(c.map((x) => x!.vestHeldWeeks)))}` : "off";
  }],
  ["Supply ceiling: airdrop queued (peak / at end) and paid back out", (rs) => {
    const c = rs.map((r) => r.realMoney?.token?.ceiling).filter((x) => x);
    return c.length ? `${fd(mean(c.map((x) => x!.queuedPeakFd)))} / ${fd(mean(c.map((x) => x!.queuedEndFd)))}; ${fd(mean(c.map((x) => x!.releasedFd)))}` : "off";
  }],
  ["Balance dial: NPC rate multiplier, lowest / at end", (rs) => {
    const c = rs.map((r) => r.realMoney?.token?.ceiling).filter((x) => x);
    if (c.length) return `${mean(c.map((x) => x!.rateMultMin)).toFixed(2)} / ${mean(c.map((x) => x!.rateMultEnd)).toFixed(2)}`;
    const m = rs.map((r) => r.daily.at(-1)?.rateMult).filter((x): x is number => typeof x === "number");
    return m.length ? `n/a / ${mean(m).toFixed(2)}` : "n/a";
  }],
  // The daily price band (Jeff, 2026-10-31: ±15% a day for the first three real months).
  ["Price band: width / trades clipped / biggest day's move in its days", (rs) => {
    const b = rs.map((r) => r.realMoney?.token?.band).filter((x) => x);
    return b.length ? `±${pct(b[0]!.pct)} / ${n0(mean(b.map((x) => x!.clips)))} / ${(mean(b.map((x) => x!.maxDayMove)) * 100).toFixed(1)}%` : "off";
  }],
  // The opening auction (Jeff, 2026-10-31) and the pool's launch fees (2026-11-01, option A).
  ["Opening auction: dollars bid / bidders / clearing price / pool dollars at open", (rs) => {
    const a = rs.map((r) => r.realMoney?.token?.auction).filter((x) => x);
    return a.length ? `$${fd(mean(a.map((x) => x!.usd)))} / ${n0(mean(a.map((x) => x!.bidders)))} / ${usd4(mean(a.map((x) => x!.priceUsd)))} / $${fd(mean(a.map((x) => x!.poolUsd)))}` : "off";
  }],
  ["Launch fee: start, days; dollars taken on buys / FD burned on sales above the normal fees", (rs) => {
    const f = rs.map((r) => r.realMoney?.token?.launchFee).filter((x) => x);
    return f.length ? `${pct(f[0]!.startPct)}, ${f[0]!.days}; $${fd(mean(f.map((x) => x!.buyUsd)))} / ${fd(mean(f.map((x) => x!.sellFd)))}${went(rs)}` : "off";
  }],
  // The bridge (Jeff, 2026-11-01: every withdrawal is a sale, with a timer and a daily cap).
  ["Bridge: timer (days at launch → end) / FD requested → cleared / mean wait (days) / days capped / waiting at end", (rs) => {
    const b = rs.map((r) => r.realMoney?.token?.bridge).filter((x) => x);
    return b.length ? `${b[0]!.delayStart} → ${b[0]!.delayEnd} / ${fd(mean(b.map((x) => x!.requestedFd)))} → ${fd(mean(b.map((x) => x!.clearedFd)))} / ${mean(b.map((x) => x!.meanWaitDays)).toFixed(1)} / ${n0(mean(b.map((x) => x!.cappedDays)))} / ${fd(mean(b.map((x) => x!.queuedEndFd)))}` : "off";
  }],
  ["Locked (spend-only) FD at end", (rs) => range(rs.map((r) => r.realMoney?.token?.lockedEndSupplyFd ?? NaN).filter(Number.isFinite), fd)],
  // The airdrop logbook (Jeff, 2026-10-31: 1% at launch, the rest only for milestones).
  ["Logbook: paid at launch / by honest milestones / by criminal / still locked at end", (rs) => {
    const b = rs.map((r) => r.realMoney?.token?.logbook).filter((x) => x);
    return b.length ? `${fd(mean(b.map((x) => x!.openFd)))} / ${fd(mean(b.map((x) => x!.honestFd)))} / ${fd(mean(b.map((x) => x!.criminalFd)))} / ${fd(mean(b.map((x) => x!.lockedEndFd)))}` : "off";
  }],
  ["Logbook: forfeited on conviction / median share of an allocation unlocked / books", (rs) => {
    const b = rs.map((r) => r.realMoney?.token?.logbook).filter((x) => x);
    return b.length ? `${fd(mean(b.map((x) => x!.convictedFd)))} / ${pct(mean(b.map((x) => x!.medianUnlockedShare)))} / ${n0(mean(b.map((x) => x!.books)))}` : "off";
  }],
  ["Logbook: companies reaching each milestone", (rs) => {
    const b = rs.map((r) => r.realMoney?.token?.logbook).filter((x) => x);
    if (!b.length) return "off";
    const ids = [...new Set(b.flatMap((x) => Object.keys(x!.reached)))];
    return ids.map((id) => `${id} ${n0(mean(b.map((x) => x!.reached[id] ?? 0)))}`).join(", ") || "none";
  }],
  // The unlock ladder (Jeff, 2026-10-31).
  ["Unlock ladder: days after launch businesses / re-brokering / crews opened", (rs) => {
    const l = rs.map((r) => r.realMoney?.token?.ladder).filter((x) => x);
    return l.length ? ["businesses", "brokerage", "robbery"].map((k) => { const d = l.map((x) => x![k]).filter((v): v is number => typeof v === "number"); return d.length ? n0(mean(d)) : "closed"; }).join(" / ") : "off";
  }],
  ["Token: FD held by companies at end", (rs) => range(rs.map((r) => r.realMoney?.token?.supply.companiesEndFd ?? NaN).filter(Number.isFinite), fd)],
  ["Token: launch burned / locked", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? `${fd(mean(t.map((x) => x!.launch.resetBurnedFd)))} / ${fd(mean(t.map((x) => x!.launch.lockedFd)))}` : "n/a";
  }],
  ["Token: operating sinks / faucets since launch", (rs) => range(rs.map((r) => {
    const t = r.realMoney?.token;
    return t ? t.sinceLaunch.operatingSinkFd / t.sinceLaunch.operatingFaucetFd : NaN;
  }).filter(Number.isFinite), pct)],
  ["Token: burned since launch (profit tax / buyback / sell fee)", (rs) => {
    const t = rs.filter((r) => r.realMoney?.token);
    if (!t.length) return "n/a";
    // Under the cap part of the tax refills the reserve (a sink) and part burns (a burn tag): count both.
    const tax = mean(t.map((r) => (r.sinksByTag.profit_tax ?? 0) + (r.realMoney.token!.sinceLaunch.burnedByTag.profit_tax_burn ?? 0)));
    const b = mean(t.map((r) => r.realMoney.token!.sinceLaunch.burnedByTag.buyback ?? 0));
    const f = mean(t.map((r) => r.realMoney.token!.sinceLaunch.burnedByTag.exchange_fee ?? 0));
    return `${fd(tax)} / ${fd(b)} / ${fd(f)}${went(t, (d) => d)}`;
  }],
  ["Token: treasury revenue (product + fees) / to buybacks", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? `$${fd(mean(t.map((x) => x!.treasury.productUsd + x!.treasury.feeUsd)))} / $${fd(mean(t.map((x) => x!.treasury.buybackUsd)))}` : "n/a";
  }],
  ["Token: worst drawdown from a peak / pool dollars at their peak", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? `${Math.round(mean(t.map((x) => x!.price.maxDrawdown ?? 0)) * 100)}% / $${fd(mean(t.map((x) => x!.pool.peakUsd ?? 0)))}` : "n/a";
  }],
  ["Token: net $ taken out — farmers / sybils / speculators (momentum, crowd, whale)", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? ["farm", "sybil", "spec"].map((s) => `$${fd(mean(t.map((x) => x!.usdBySegment[s]?.net ?? 0)))}`).join(" / ") : "n/a";
  }],
  ["Token: pool dollars at launch → end", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? `$${fd(mean(t.map((x) => x!.treasury.seedUsd)))} → ${range(t.map((x) => x!.pool.endUsd), (x) => `$${fd(x)}`)}` : "n/a";
  }],
  ["Token: developer's vest — FD sold into the pool / dollars taken", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? `${fd(mean(t.map((x) => x!.treasury.vestedFd ?? 0)))} / $${fd(mean(t.map((x) => x!.treasury.devUsd ?? 0)))}` : "n/a";
  }],
  ["Token: net $ taken out — owner-operators / fleets / brokers / newcomers", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? ["oo", "fleet", "broker", "new"].map((s) => `$${fd(mean(t.map((x) => x!.usdBySegment[s]?.net ?? 0)))}`).join(" / ") : "n/a";
  }],
  ["Token: airdrop minted / forfeited / haircut (of 10M)", (rs) => {
    const t = rs.map((r) => r.realMoney?.token).filter((x) => x);
    return t.length ? `${fd(mean(t.map((x) => x!.airdrop.mintedFd)))} / ${fd(mean(t.map((x) => x!.airdrop.forfeitedFd)))} / ${fd(mean(t.map((x) => x!.airdrop.haircutFd)))}` : "n/a";
  }],
  ["Token: newcomers after launch", (rs) => range(rs.map((r) => r.realMoney?.token?.newCompanies ?? NaN).filter(Number.isFinite), n0)],
  ["Free path: bought within 84 days (of all free starters)", (rs) => range(rs.map((r) => r.freePath.withinLimit), n0)],
  ["Free path median days (seeds where half bought)", (rs) => range(rs.map((r) => r.freePath.medianDays ?? NaN).filter(Number.isFinite), n0)],
  [
    "First bid by hand: free starters that bid / median and mean days the truck waited",
    (rs) => (rs.some((r) => r.freePath.handBid?.bid) ? `${range(rs.map((r) => r.freePath.handBid.bid), n0)} of ${range(rs.map((r) => r.freePath.handBid.companies), n0)} / ${range(rs.map((r) => r.freePath.handBid.medianDays ?? NaN).filter(Number.isFinite), n0)} / ${range(rs.map((r) => r.freePath.handBid.meanDays ?? NaN).filter(Number.isFinite), (x) => x.toFixed(1))}` : "off"),
  ],
  ["Top strategy vs segment median", (rs) => range(rs.map((r) => r.strategies[0]?.vsMedian ?? 0), x2)],
  // Staff, safety and fraud (config 0.9.0). Older runs have none of these fields.
  ["Crashes (fatal / at fault / willful)", (rs) => {
    const sum = (r: Run, f: (d: DayMetrics) => number | undefined) => r.daily.reduce((s, d) => s + (f(d) ?? 0), 0);
    return `${n0(mean(rs.map((r) => sum(r, (d) => d.crashes))))} (${n0(mean(rs.map((r) => sum(r, (d) => d.fatalCrashes))))} / ${n0(mean(rs.map((r) => sum(r, (d) => d.atFaultCrashes))))} / ${n0(mean(rs.map((r) => sum(r, (d) => d.willfulCrashes))))})`;
  }],
  ["Compliance reviews / unsatisfactory / shutdowns", (rs) => {
    const sum = (r: Run, f: (d: DayMetrics) => number | undefined) => r.daily.reduce((s, d) => s + (f(d) ?? 0), 0);
    return [(d: DayMetrics) => d.reviews, (d: DayMetrics) => d.unsatisfactory, (d: DayMetrics) => d.shutdowns].map((f) => n0(mean(rs.map((r) => sum(r, f))))).join(" / ");
  }],
  ["Thefts / double-brokered loads / convictions", (rs) => {
    const sum = (r: Run, f: (d: DayMetrics) => number | undefined) => r.daily.reduce((s, d) => s + (f(d) ?? 0), 0);
    return [(d: DayMetrics) => d.thefts, (d: DayMetrics) => d.doubleBrokers, (d: DayMetrics) => d.convictions].map((f) => n0(mean(rs.map((r) => sum(r, f))))).join(" / ");
  }],
  ["Carriers at end: conditional / unsat / revoked / cutting corners", (rs) =>
    [(d: DayMetrics) => d.conditionalCarriers, (d: DayMetrics) => d.unsatCarriers, (d: DayMetrics) => d.revokedCarriers, (d: DayMetrics) => d.cheatingCarriers].map((f) => n0(mean(rs.map((r) => f(r.daily.at(-1)!) ?? 0)))).join(" / ")],
  ["Fines / liability / seized / cargo claims (sinks)", (rs) => ["fines", "liability", "seized", "cargo_claim"].map((t) => fd(mean(rs.map((r) => r.sinksByTag[t] ?? 0)))).join(" / ")],
  ["Driver wages / dispatcher salaries (sinks)", (rs) => ["driver_wages", "dispatch"].map((t) => fd(mean(rs.map((r) => r.sinksByTag[t] ?? 0)))).join(" / ")],
  ["Fence payouts / cargo insurance (faucets)", (rs) => ["fence", "cargo_insurance"].map((t) => fd(mean(rs.map((r) => r.faucetsByTag?.[t] ?? 0)))).join(" / ")],
  ["Drivers employed / in pool / trucks without one, at end", (rs) =>
    [(d: DayMetrics) => d.drivers, (d: DayMetrics) => d.poolDrivers, (d: DayMetrics) => d.crewlessTrucks].map((f) => n0(mean(rs.map((r) => f(r.daily.at(-1)!) ?? 0)))).join(" / ")],
  ["Trucks without a driver, average", (rs) => range(rs.map((r) => r.daily.reduce((s, d) => s + (d.crewlessTrucks ?? 0), 0) / r.daily.length), n0)],
  ["Insurance (sink) / yard rent (sink)", (rs) => ["insurance", "yard"].map((t) => fd(mean(rs.map((r) => r.sinksByTag[t] ?? 0)))).join(" / ")],
  ["Insurance market index: low / high / end", (rs) => {
    const xs = rs.filter((r) => r.daily[0]?.insuranceIndex !== undefined).map((r) => r.daily.map((d) => d.insuranceIndex));
    if (!xs.length) return "n/a";
    return `${mean(xs.map((x) => Math.min(...x))).toFixed(2)} / ${mean(xs.map((x) => Math.max(...x))).toFixed(2)} / ${mean(xs.map((x) => x.at(-1)!)).toFixed(2)}`;
  }],
  ["Dealer price index (Workhorse + van): low / high / end", (rs) => {
    const xs = rs.filter((r) => r.daily[0]?.dealerIndex !== undefined).map((r) => r.daily.map((d) => d.dealerIndex));
    if (!xs.length) return "n/a";
    return `${mean(xs.map((x) => Math.min(...x))).toFixed(2)} / ${mean(xs.map((x) => Math.max(...x))).toFixed(2)} / ${mean(xs.map((x) => x.at(-1)!)).toFixed(2)}`;
  }],
  ["Wage index / mean employed driver skill, at end", (rs) => {
    const xs = rs.filter((r) => r.daily.at(-1)!.wageIndex !== undefined);
    return xs.length ? `${mean(xs.map((r) => r.daily.at(-1)!.wageIndex)).toFixed(2)} / ${mean(xs.map((r) => r.daily.at(-1)!.avgDriverSkill)).toFixed(2)}` : "n/a";
  }],
  // Factoring (receivables.ts; the contract under token.payment.factoring.contract, 2026-11-02).
  ...factoringRows(),
  // The population dial (population.ts, 2026-11-02).
  ...populationRows(),
  // Staking locks (staking.ts, 2026-11-02).
  ["Fleets at end: carriers over 5 / 10 / 20 trucks; the largest", (rs) => (rs.every((r) => r.fleets) ? `${n0(mean(rs.map((r) => r.fleets!.over5)))} / ${n0(mean(rs.map((r) => r.fleets!.over10)))} / ${n0(mean(rs.map((r) => r.fleets!.over20)))}; ${n0(mean(rs.map((r) => r.fleets!.largest)))}` : "n/a")],
  ["Locks made by term, 1 / 3 / 6 / 12 months: locks (FD)", (rs) => (rs.some((r) => r.locks) ? ["1", "3", "6", "12"].map((m) => `${n0(mean(rs.map((r) => r.locks?.made[m]?.locks ?? 0)))} (${fd(mean(rs.map((r) => r.locks?.made[m]?.fd ?? 0)))})`).join(" / ") : "off")],
  ["Locks: rolled / matured / broken; locked at end", (rs) => (rs.some((r) => r.locks) ? `${n0(mean(rs.map((r) => r.locks?.rolled ?? 0)))} / ${n0(mean(rs.map((r) => r.locks?.matured ?? 0)))} / ${n0(mean(rs.map((r) => r.locks?.broken ?? 0)))}; ${fd(mean(rs.map((r) => r.locks?.lockedEndFd ?? 0)))}` : "off")],
  ["Locks: discounts given / slashes burned (discounts the broken locks had given)", (rs) => (rs.some((r) => r.locks) ? `${fd(mean(rs.map((r) => r.locks?.discountsFd ?? 0)))} / ${fd(mean(rs.map((r) => r.locks?.slashedFd ?? 0)))}${went(rs)} (${fd(mean(rs.map((r) => r.locks?.brokenDiscountsFd ?? 0)))})` : "off")],
);

function populationRows(): Row[] {
  // The measure the dial reads: loads posted a day per truck in service, its 28-day mean, from day 112 (the opening's fleet formed).
  const FROM = 112;
  const series = (r: Run) => {
    const m = r.daily.map((d) => (d.trucksInService ? d.posted / d.trucksInService : NaN));
    const out: { day: number; x: number; cycle: number }[] = [];
    for (let i = 27; i < m.length; i++) {
      const sl = m.slice(i - 27, i + 1);
      if (sl.some((v) => !Number.isFinite(v))) continue;
      if (r.daily[i]!.day >= FROM) out.push({ day: r.daily[i]!.day, x: sl.reduce((a, b) => a + b, 0) / 28, cycle: r.daily[i]!.cycle });
    }
    return out;
  };
  const has = (rs: Run[]) => rs.every((r) => r.daily[0]?.trucksInService !== undefined);
  const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor(p * (xs.length - 1))]!;
  const band = (rs: Run[]): readonly [number, number] => rs.find((r) => r.population)?.population!.band ?? [0.55, 1.25];
  const at = (r: Run, day: number, f: (d: DayMetrics) => number) => {
    const d = r.daily.find((x) => x.day === day) ?? r.daily.at(-1)!;
    return f(d);
  };
  const strat = (seg: string) => (rs: Run[]) => {
    const xs = rs.filter((r) => r.byStrategy?.[seg]);
    if (!xs.length) return "n/a";
    return ["conservative", "random", "greedy"]
      .map((s) => `${fd(mean(xs.map((r) => r.byStrategy![seg]![s]?.wealthFd ?? 0)))} (${pct(mean(xs.map((r) => r.byStrategy![seg]![s]?.liquidatedShare ?? 0)))})`)
      .join(" / ");
  };
  return [
    ["Loads per truck in service, 28-day mean from day 112: mean / p5–p95 / min–max", (rs) => {
      if (!has(rs)) return "n/a";
      const xs = rs.flatMap((r) => series(r).map((p) => p.x));
      return `${mean(xs).toFixed(2)} / ${q(xs, 0.05).toFixed(2)}–${q(xs, 0.95).toFixed(2)} / ${q(xs, 0).toFixed(2)}–${q(xs, 1).toFixed(2)}`;
    }],
    ["Loads per truck: booms / busts (demand dial over 1.1 / under 0.9); spread (sd)", (rs) => {
      if (!has(rs)) return "n/a";
      const ps = rs.flatMap((r) => series(r));
      const boom = ps.filter((p) => p.cycle > 1.1).map((p) => p.x);
      const bust = ps.filter((p) => p.cycle < 0.9).map((p) => p.x);
      const all = ps.map((p) => p.x);
      const mu = mean(all);
      const sd = Math.sqrt(mean(all.map((x) => (x - mu) ** 2)));
      return `${mean(boom).toFixed(2)} / ${mean(bust).toFixed(2)}; ${sd.toFixed(2)}`;
    }],
    ["Loads per truck: share of days under the floor / over the ceiling (the dial's band)", (rs) => {
      if (!has(rs)) return "n/a";
      const [lo, hi] = band(rs);
      const xs = rs.flatMap((r) => series(r).map((p) => p.x));
      return `${pct(xs.filter((x) => x < lo).length / xs.length)} / ${pct(xs.filter((x) => x > hi).length / xs.length)} (band ${lo}–${hi})`;
    }],
    ["Loads per truck by quarter (28-day mean at each quarter's end)", (rs) => {
      if (!has(rs)) return "n/a";
      const ends = [91, 182, 273, 364, 455, 546, 637, 728].filter((d) => rs.every((r) => r.daily.length > d));
      return ends.map((d) => mean(rs.map((r) => series(r).find((p) => p.day === d)?.x ?? NaN)).toFixed(2)).join(" ");
    }],
    ["Carriers trading at day 112 / 365 / 546 / end", (rs) => (has(rs) ? [112, 365, 546, 100_000].map((d) => n0(mean(rs.map((r) => at(r, d, (x) => x.activeCarriers))))).join(" / ") : "n/a")],
    ["Trucks in service at day 112 / 365 / 546 / end", (rs) => (has(rs) ? [112, 365, 546, 100_000].map((d) => n0(mean(rs.map((r) => at(r, d, (x) => x.trucksInService))))).join(" / ") : "n/a")],
    ["Dial: days under / over the band; bots retired instead of restarted / wound down / entered", (rs) =>
      rs.some((r) => r.population)
        ? `${n0(mean(rs.map((r) => r.population?.daysUnder ?? 0)))} / ${n0(mean(rs.map((r) => r.population?.daysOver ?? 0)))}; ${n0(mean(rs.map((r) => r.population?.retired ?? 0)))} / ${n0(mean(rs.map((r) => r.population?.woundDown ?? 0)))} / ${n0(mean(rs.map((r) => r.population?.entered ?? 0)))}`
        : "off"],
    ["Sinks/faucets by quarter (operating and the settlement fee)", (rs) => {
      const n = Math.min(...rs.map((r) => r.cycleQuarters.length));
      return Array.from({ length: n }, (_, i) => pct(mean(rs.map((r) => r.cycleQuarters[i]!.sinkFaucetRatio)))).join(" ");
    }],
    ["Join wave: newcomers / bought a first truck (median days; within 84 days) / liquidated at least once", (rs) =>
      rs.some((r) => r.wave)
        ? `${n0(mean(rs.map((r) => r.wave?.companies ?? 0)))} / ${n0(mean(rs.map((r) => r.wave?.bought ?? 0)))} (${n0(mean(rs.map((r) => r.wave?.medianDays ?? NaN)))}; ${n0(mean(rs.map((r) => r.wave?.within84 ?? 0)))}) / ${n0(mean(rs.map((r) => r.wave?.liquidated ?? 0)))}`
        : "none"],
    ["Prudence, owner-operators: mean wealth (share liquidated), conservative / random / greedy", strat("oo")],
    ["Prudence, fleets: mean wealth (share liquidated), conservative / random / greedy", strat("fleet")],
  ];
}

function factoringRows(): Row[] {
  type F = NonNullable<Run["factoring"]>;
  const has = (rs: Run[]) => rs.filter((r) => r.factoring).map((r) => r.factoring!);
  const m = (rs: Run[], f: (x: F) => number) => mean(has(rs).map(f));
  const total = (r: Run) => Object.values(r.sinksByTag).reduce((s, v) => s + v, 0);
  return [
    ["Operating sinks, all tags (FD)", (rs) => range(rs.map(total), fd)],
    ["Sinks: factoring discounts / insurance / surety / NPC lessor's share", (rs) => ["factoring_fee", "insurance", "surety", "npc_lease"].map((t) => fd(mean(rs.map((r) => r.sinksByTag[t] ?? 0)))).join(" / ")],
    ["Factoring discounts' share of operating sinks", (rs) => range(rs.map((r) => (r.sinksByTag["factoring_fee"] ?? 0) / Math.max(1, total(r))), (x) => `${(x * 100).toFixed(1)}%`)],
    ["Factoring: carriers / brokers that signed; contracts signed / renewed / lapsed", (rs) => (has(rs).length ? `${n0(m(rs, (x) => x.signers.carriers))} / ${n0(m(rs, (x) => x.signers.brokers))}; ${n0(m(rs, (x) => x.contracts.signed))} / ${n0(m(rs, (x) => x.contracts.renewals))} / ${n0(m(rs, (x) => x.contracts.lapses))}` : "n/a")],
    ["Factoring: carriers' first signing by fleet, 1 / 2 / 3-5 / 6-10 / 11-20 / 21+ trucks", (rs) => (has(rs).length ? ["1", "2", "3-5", "6-10", "11-20", "21+"].map((b) => n0(m(rs, (x) => x.firstSignByFleet[b] ?? 0))).join(" / ") : "n/a")],
    ["Factoring: invoices factored, carriers / brokers (FD)", (rs) => (has(rs).length ? `${fd(m(rs, (x) => x.invoicesFd.carriers))} / ${fd(m(rs, (x) => x.invoicesFd.brokers))}` : "n/a")],
    ["Factoring: discounts paid, carriers / brokers (FD); carriers' mean rate", (rs) => (has(rs).length ? `${fd(m(rs, (x) => x.feesFd.carriers))} / ${fd(m(rs, (x) => x.feesFd.brokers))}; ${(100 * m(rs, (x) => x.feesFd.carriers) / Math.max(1, m(rs, (x) => x.invoicesFd.carriers))).toFixed(2)}%` : "n/a")],
    ["Starters: bought a first truck / had it running / signed within 30 days of its first day", (rs) => (has(rs).length ? `${n0(m(rs, (x) => x.starters.bought))} / ${n0(m(rs, (x) => x.starters.inService ?? 0))} / ${n0(m(rs, (x) => x.starters.signedWithin30))} (${pct(m(rs, (x) => x.starters.signedWithin30) / Math.max(1, m(rs, (x) => x.starters.inService ?? x.starters.bought)))})` : "n/a")],
    ["One-truck owners liquidated after buying: signed at one truck / never signed", (rs) => (has(rs).length ? `${n0(m(rs, (x) => x.oneTruck.signersLiquidated))} of ${n0(m(rs, (x) => x.oneTruck.signers))} (${pct(m(rs, (x) => x.oneTruck.signersLiquidated) / Math.max(1, m(rs, (x) => x.oneTruck.signers)))}) / ${n0(m(rs, (x) => x.oneTruck.othersLiquidated))} of ${n0(m(rs, (x) => x.oneTruck.others))} (${pct(m(rs, (x) => x.oneTruck.othersLiquidated) / Math.max(1, m(rs, (x) => x.oneTruck.others)))})` : "n/a")],
    ["Broker AP cap: tenders a broker passed up / of them no broker could take (to the open board) / bids and bookings refused", (rs) => (has(rs).length ? `${n0(m(rs, (x) => x.brokerCap.tendersCapped))} / ${n0(m(rs, (x) => x.brokerCap.tendersToBoard ?? 0))} / ${n0(m(rs, (x) => x.brokerCap.bookingsCapped))}` : "n/a")],
    ["Broker bonds: paid for broker paper (to the NPC factor or lessor) / NPC paper unpaid / paid from an overdraft / posted at end", (rs) => (has(rs).length ? `${fd(m(rs, (x) => x.brokerCap.bondPaidFd))} (${fd(m(rs, (x) => x.brokerCap.bondToNpcFd))}) / ${fd(m(rs, (x) => x.brokerCap.uncoveredFd))} / ${fd(m(rs, (x) => x.brokerCap.overdraftFd))} / ${fd(m(rs, (x) => x.brokerCap.bondEndFd))}` : "n/a")],
    ["NPC freight delivered: brokered / direct loads; carrier pay per mile", (rs) => (has(rs).length ? `${n0(m(rs, (x) => x.brokered.loads))} / ${n0(m(rs, (x) => x.direct.loads))}; ${m(rs, (x) => x.brokered.payPerMile).toFixed(2)} / ${m(rs, (x) => x.direct.payPerMile).toFixed(2)}` : "n/a")],
  ];
}

console.log(`| Measure | ${dirs.join(" | ")} |`);
console.log(`|---|${dirs.map(() => "---").join("|")}|`);
for (const [label, f] of rows) console.log(`| ${label} | ${runs.map((rs) => f(rs)).join(" | ")} |`);
