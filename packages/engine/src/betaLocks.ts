/**
 * What companies hold at the token's launch besides their cash (config token.launch.betaLocks, all off by default).
 *
 * The launch makes the working capital a company keeps spend-only (token.ts launchToken): it pays for anything in the game
 * and can't be sold. Each switch here does the same for something else a company holds that day, through what the rules
 * already read when such a thing turns back into FD: the locked part of a lease's deposit (Truck.depositLockedFd), the
 * spend-only basis of a truck, a trailer, a yard, a facility, a business and a dealership's stock (`lockedBasisFd`,
 * `yardLockedBasisFd`, `stockLockedFd`), and the locks of the account a stake or a bond stands in (ledger.ts). What comes back
 * is spend-only up to that and free over it.
 *
 * It is done once, on the launch day. A switch changed after the launch changes nothing: the rules read what the launch wrote
 * down (LaunchRecord.betaLocks). In a world whose launch ran with `assets` on, a basis also follows its thing through a sale
 * (basisLeft, below), what a company adds in spend-only FD to a thing it owns adds to its basis (addToTruck), and a
 * dealership's stock keeps one basis for all its units, those added after the launch with them.
 */
import type { AssetSale } from "./assetSales.js";
import { businessPriceFd, parkingPriceFd } from "./businesses.js";
import { contractStakeAccount } from "./contracts.js";
import { dealershipsOpen, stockWholesaleFd } from "./dealerships.js";
import { lotPrice, orderPrice, trailerValue, truckValue } from "./dealer.js";
import { itemPriceFd, TRUCK_MODS } from "./items.js";
import { companyAccount } from "./ledger.js";
import { leasedOut } from "./playerLeases.js";
import { SECURITY_ITEMS } from "./robbery.js";
import { addedSpaces, sitePriceFd, siteOf } from "./sites.js";
import { stakeAccount } from "./staking.js";
import { countsWithRig, hookedTrailer } from "./trailers.js";
import type { Business, Company, LaunchRecord, Listing, PurchaseLoan, Truck } from "./types.js";
import { loanKeepsLock, loanStakeAccount, purchaseLoanOn, truckById, type World } from "./world.js";

/** Whether the token launched with betaLocks.assets on. */
export const assetsLocked = (w: World): boolean => w.token.launch?.betaLocks?.assetsFd !== undefined;

/** What a yard costs new today, the trailer space added to it included; 0 without a yard. */
export function yardWorthFd(w: World, c: Company): number {
  if (c.yard === "none") return 0;
  return itemPriceFd(w, c.yard === "large" ? "yardLarge" : "yardSmall") + c.trailerSpaces * itemPriceFd(w, "trailerSpace");
}

/** What a business costs new today, the spaces added to a truck stop included, without its bond or its stock. */
export function businessWorthFd(w: World, b: Business): number {
  if (b.kind !== "truckStop") return businessPriceFd(w, b.kind);
  const site = siteOf(w, b.site);
  if (!site) return 0;
  return sitePriceFd(w, site) + (addedSpaces(w, site) / w.cfg.businesses.parking.spacesPerPurchase) * parkingPriceFd(w);
}

/** What the upgrades and the security fittings on a truck cost new today: they go with it when it is sold. They don't wear: each does as much on its truck's last mile as on its first. */
export function upgradesWorthFd(w: World, truck: Truck): number {
  const fittings = SECURITY_ITEMS.reduce((s, item) => s + (truck.security?.[item] ? w.cfg.security.items[item].fd : 0), 0);
  return TRUCK_MODS.reduce((s, mod) => s + (truck.mods[mod] ? itemPriceFd(w, mod) : 0), fittings);
}

/**
 * betaLocks.assets, after a launch that ran with it on: a company has just paid `lockedFd` of spend-only FD for an upgrade or a
 * fitting on a truck. On a truck of its own that adds to the truck's basis. On one it leases, from another company or from the
 * game's lessor, it adds nothing: what the truck brings its owner is free or spend-only by what the owner put into it.
 * (What is added to a yard: items.ts buyItem; to a truck stop: businesses.ts addParking.)
 */
export function addToTruck(w: World, truck: Truck, lockedFd: number): void {
  if (lockedFd > 0 && assetsLocked(w) && truck.lease === "owned" && !leasedOut(truck)) truck.lockedBasisFd = (truck.lockedBasisFd ?? 0) + lockedFd;
}

/** One of the things a sale sells: the spend-only basis behind it and what it is worth today. */
export interface SoldPart {
  basisFd: number;
  worthFd: number;
}

/** A truck sold with the trailer it pulls: the tractor's part, its upgrades in it, and the trailer's where its basis counts with the rig's (trailers.ts countsWithRig). */
export function rigParts(w: World, truck: Truck): SoldPart[] {
  const tr = hookedTrailer(w, truck);
  const worthFd = truckValue(w, truck) + upgradesWorthFd(w, truck);
  if (!countsWithRig(w, tr)) return [{ basisFd: truck.lockedBasisFd ?? 0, worthFd }];
  const trailerFd = trailerValue(w, tr);
  return [
    { basisFd: truck.lockedBasisFd ?? 0, worthFd: worthFd - trailerFd },
    { basisFd: tr.lockedBasisFd ?? 0, worthFd: trailerFd },
  ];
}

/** What a listing or an asset sale sells, part by part: a rig's tractor and trailer (rigParts), a dealership and its stock. */
export function soldParts(w: World, sale: Listing | AssetSale): SoldPart[] {
  if (!("kind" in sale)) {
    if (!sale.trailerId) return rigParts(w, truckById(w, sale.truckId));
    const tr = w.trailers[sale.trailerId - 1]!;
    return [{ basisFd: tr.lockedBasisFd ?? 0, worthFd: trailerValue(w, tr) }];
  }
  if (sale.kind === "facility") {
    const f = w.facilities[sale.refId - 1]!;
    return [{ basisFd: f.lockedBasisFd ?? 0, worthFd: w.cfg.facilities.types[f.type].priceFd }];
  }
  if (sale.kind === "yard") {
    const c = w.companies[sale.sellerId - 1]!;
    return [{ basisFd: c.yardLockedBasisFd ?? 0, worthFd: yardWorthFd(w, c) }];
  }
  const b = w.businesses[sale.refId - 1]!;
  const business = { basisFd: b.lockedBasisFd ?? 0, worthFd: businessWorthFd(w, b) };
  // A dealership goes with its stock. Where a basis follows its thing, the stock's counts in the sale; elsewhere it stays with the stock.
  return b.kind === "dealership" && assetsLocked(w) ? [business, { basisFd: b.stockLockedFd ?? 0, worthFd: stockWholesaleFd(w, b) }] : [business];
}

export const partsBasisFd = (parts: SoldPart[]): number => parts.reduce((s, p) => s + p.basisFd, 0);

/**
 * betaLocks.assets, after a launch that ran with it on: what a sale from one company to another leaves of a basis on what it
 * sells, for each of its parts, when the seller gets `netFd`. The seller's proceeds are spend-only up to the basis. What a sale
 * at the thing's worth, less the market's fee, would have made spend-only over that goes with the thing: it is added to the
 * buyer's basis, on top of what the buyer paid in spend-only FD. A sale near the worth leaves nothing. `loan` (loanOnSale): of
 * the worth and of what the sale brings, the part that pays the truck's purchase loan is the lender's, and spend-only FD the
 * seller adds to pay the loan off counts with the basis, as a payment on the loan does (purchaseLoans.ts countPrincipal).
 */
export function basisLeft(w: World, parts: SoldPart[], netFd: number, loan: LoanOnSale = NO_LOAN): number[] {
  const share = 1 - w.cfg.usedMarket.feePct;
  const worthFd = parts.reduce((s, p) => s + p.worthFd, 0) * share - loan.owedFd;
  const addedFd = Math.min(Math.max(0, loan.owedFd - netFd), loan.lockedCashFd);
  const basisFd = partsBasisFd(parts) + (loan.counts ? addedFd : 0);
  const leftFd = assetsLocked(w) ? Math.min(basisFd, worthFd + addedFd) - Math.max(0, netFd - loan.owedFd) : 0;
  if (!(leftFd > 0.005)) return parts.map(() => 0);
  // Shared by what each part would have returned on its own.
  const alone = parts.map((p) => Math.min(p.basisFd, p.worthFd * share));
  const all = alone.reduce((s, fd) => s + fd, 0);
  return alone.map((fd, i) => (all > 0 ? (leftFd * fd) / all : i === 0 ? leftFd : 0));
}

/** The purchase loan a sale of its truck pays off: what is owed on it, the spend-only FD its seller holds in cash, and whether what repays it counts in the basis (PurchaseLoan.lockedPaidFd). */
export interface LoanOnSale {
  owedFd: number;
  lockedCashFd: number;
  counts: boolean;
}
const NO_LOAN: LoanOnSale = { owedFd: 0, lockedCashFd: 0, counts: false };

/** equipmentFinance.purchase.loanKeepsLock: the purchase loan open on a truck its owner is selling, as basisLeft counts it; nothing owed with the switch off. */
export function loanOnSale(w: World, truckId: number, sellerId: number): LoanOnSale {
  const loan = loanKeepsLock(w) ? purchaseLoanOn(w, truckId) : undefined;
  return loan && loan.borrowerId === sellerId ? { owedFd: loan.principalFd, lockedCashFd: w.ledger.locked(companyAccount(sellerId)), counts: loan.lockedPaidFd !== undefined } : NO_LOAN;
}

/** For the page: the spend-only basis what a listing or an asset sale sells would bring its buyer at the asking price, over what the buyer pays in spend-only FD. Reads only. */
export function saleLeavesFd(w: World, sale: Listing | AssetSale): number {
  if (sale.sellerId === 0) return 0; // no company sells it (market.ts buyListing)
  const loan = "kind" in sale || !sale.truckId ? undefined : loanOnSale(w, sale.truckId, sale.sellerId);
  return basisLeft(w, soldParts(w, sale), sale.askFd * (1 - w.cfg.usedMarket.feePct), loan).reduce((s, fd) => s + fd, 0);
}

/**
 * The launch's step (token.ts launchToken), once the reset has run: the switches that are on make what companies hold
 * spend-only. `bonds`: the part of each brokerage's bond the reset kept behind its open paper (brokerage.ts launchHold), by
 * company; `paperFd`: the invoices paid ahead of the reset. Returns what each did, for the launch's record, or undefined
 * with all of them off.
 */
export function lockBetaHoldings(w: World, bonds: ReadonlyMap<number, number>, paperFd: number): LaunchRecord["betaLocks"] {
  const k = w.cfg.token.launch.betaLocks;
  const did: NonNullable<LaunchRecord["betaLocks"]> = {};
  // What stands behind a direct contract stays with it, and comes back spend-only when it ends (contracts.ts endContract).
  if (k?.deposits === true) did.depositsFd = cents(lockDeposits(w) + lockAll(w, w.contracts.map((c) => contractStakeAccount(c.id))));
  if (k?.assets === true) {
    did.assetsFd = setBases(w);
    did.stakesFd = lockAll(w, w.purchaseLoans.map((l) => loanStakeAccount(l.id)));
  }
  if (k?.paper === true) {
    did.paperFd = cents(paperFd);
    did.bondsFd = lockAll(w, [...bonds.keys()].map(stakeAccount));
  }
  return Object.keys(did).length > 0 ? did : undefined;
}

const cents = (fd: number) => Math.round(fd * 100) / 100;

/** Every lease deposit a lessor holds is spend-only in full: it comes back as such (world.ts refundLeaseDeposit). */
function lockDeposits(w: World): number {
  let fd = 0;
  for (const t of w.trucks) {
    if (!t.companyId || !(t.depositFd > 0)) continue;
    t.depositLockedFd = t.depositFd;
    fd += t.depositFd;
  }
  return cents(fd);
}

/** All that these accounts hold is spend-only. */
function lockAll(w: World, accounts: string[]): number {
  let fd = 0;
  for (const acct of accounts) {
    w.ledger.lock(acct, w.ledger.balance(acct));
    fd += w.ledger.locked(acct);
  }
  return cents(fd);
}

/**
 * Gives everything companies own its value today as its spend-only basis, or leaves it the higher one it has. A truck's value
 * counts its upgrades. A truck with a purchase loan open on it, or on order with one, gets its value less what is owed on it:
 * what is owed over the tractor's own value comes off the trailer it pulls. A business gets what was paid for it where that is
 * more than it costs new. Returns the bases in all.
 */
function setBases(w: World): number {
  let sum = 0;
  // The value less what is owed has every payment made so far in it: only those to come add to it (purchaseLoans.ts countPrincipal).
  const basisHasPaid = (loan: PurchaseLoan): void => {
    if (loanKeepsLock(w)) loan.lockedPaidFd = Math.max(0, loan.originalFd - loan.principalFd);
  };
  const basis = (has: number | undefined, valueFd: number): number => {
    const fd = Math.max(has ?? 0, valueFd);
    sum += fd;
    return fd;
  };
  // A company's trucks: in its fleet, out on lease, or a trade-in on its dealership's used lot, which stands in no fleet.
  const lot = new Set(w.listings.filter((l) => l.status === "open" && l.sellerId > 0 && l.truckId > 0).map((l) => l.truckId));
  const apart = w.cfg.assets.enabled;
  const owedOnTrailer = new Map<number, number>();
  for (const t of w.trucks) {
    if (t.lease !== "owned" || t.status === "retired" || !(t.companyId || t.lessorId || lot.has(t.id))) continue;
    const valueFd = truckValue(w, apart ? { ...t, trailerId: 0 } : t) + upgradesWorthFd(w, t); // a trailer it pulls has its own, below
    const loan = purchaseLoanOn(w, t.id);
    const owedFd = loan?.principalFd ?? 0;
    if (loan) basisHasPaid(loan);
    t.lockedBasisFd = basis(t.lockedBasisFd, valueFd - owedFd);
    if (apart && t.trailerId && owedFd > valueFd) owedOnTrailer.set(t.trailerId, owedFd - valueFd);
  }
  for (const tr of w.trailers) {
    if (tr.lease !== "owned" || tr.status === "gone" || !(tr.companyId || lot.has(tr.truckId))) continue;
    tr.lockedBasisFd = basis(tr.lockedBasisFd, trailerValue(w, tr) - (owedOnTrailer.get(tr.id) ?? 0));
  }
  // A truck or trailer paid for and still on its way: what the same one sells for today. It brings its basis with it (dealer.ts handOver).
  for (const o of w.orders) {
    const loan = w.purchaseLoans.find((l) => l.orderId === o.id && l.truckId === 0);
    if (loan) basisHasPaid(loan);
    o.lockedPaidFd = basis(o.lockedPaidFd, (o.used ? lotPrice(w, o.tier, o.trailer) : orderPrice(w, o)) - (loan?.principalFd ?? 0));
  }
  for (const c of w.companies) if (c.yard !== "none") c.yardLockedBasisFd = basis(c.yardLockedBasisFd, yardWorthFd(w, c));
  for (const f of w.facilities) if (f.ownerId) f.lockedBasisFd = basis(f.lockedBasisFd, w.cfg.facilities.types[f.type].priceFd);
  for (const b of w.businesses) if (b.ownerId) b.lockedBasisFd = basis(b.lockedBasisFd, Math.max(b.purchaseFd, businessWorthFd(w, b)));
  for (const b of dealershipsOpen(w)) b.stockLockedFd = basis(b.stockLockedFd, stockWholesaleFd(w, b));
  return cents(sum);
}
