/**
 * What companies hold at the token's launch besides their cash (config token.launch.betaLocks, all off by default).
 *
 * The launch makes the working capital a company keeps spend-only (token.ts launchToken): it pays for anything in the game
 * and can't be sold. Each switch here does the same for something else a company holds that day, through what the rules
 * already read when such a thing turns back into FD: the locked part of a lease's deposit (Truck.depositLockedFd), the
 * spend-only basis of a truck, a trailer, a facility, a business and a dealership's stock (`lockedBasisFd`, `stockLockedFd`),
 * and the locks of the account a stake or a bond stands in (ledger.ts). What comes back is spend-only up to that and free
 * over it.
 *
 * It is done once, on the launch day. What a company gets after that day is untouched, but for a dealership's stock, which
 * has one basis for all its units, so a unit added later carries a share of it. A switch changed after the launch changes
 * nothing: the rules read what the launch wrote down (LaunchRecord.betaLocks).
 */
import { dealershipsOpen, stockWholesaleFd } from "./dealerships.js";
import { lotPrice, orderPrice, trailerValue, truckValue } from "./dealer.js";
import { stakeAccount } from "./staking.js";
import type { LaunchRecord } from "./types.js";
import { loanStakeAccount, type World } from "./world.js";

/** Whether something a company got on game day `day` was its own at a launch that ran with betaLocks.assets on. The launch comes at midnight, before any order of its day. */
export function heldAtLaunch(w: World, day: number): boolean {
  return w.token.launchDay !== null && w.token.launch?.betaLocks?.assetsFd !== undefined && day < w.token.launchDay;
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
  if (k?.deposits === true) did.depositsFd = lockDeposits(w);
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

/** Gives everything companies own its value today as its spend-only basis, or leaves it the higher one it has. Returns the bases in all. */
function setBases(w: World): number {
  let sum = 0;
  const basis = (has: number | undefined, valueFd: number): number => {
    const fd = Math.max(has ?? 0, valueFd);
    sum += fd;
    return fd;
  };
  // A company's trucks: in its fleet, out on lease, or a trade-in on its dealership's used lot, which stands in no fleet.
  const lot = new Set(w.listings.filter((l) => l.status === "open" && l.sellerId > 0 && l.truckId > 0).map((l) => l.truckId));
  const apart = w.cfg.assets.enabled;
  for (const t of w.trucks) {
    if (t.lease !== "owned" || t.status === "retired" || !(t.companyId || t.lessorId || lot.has(t.id))) continue;
    t.lockedBasisFd = basis(t.lockedBasisFd, truckValue(w, apart ? { ...t, trailerId: 0 } : t)); // a trailer it pulls has its own, below
  }
  for (const tr of w.trailers) {
    if (tr.lease !== "owned" || tr.status === "gone" || !(tr.companyId || lot.has(tr.truckId))) continue;
    tr.lockedBasisFd = basis(tr.lockedBasisFd, trailerValue(w, tr));
    tr.launchBasis = true;
  }
  // A truck or trailer paid for and still on its way: what the same one sells for today. It brings its basis with it (dealer.ts handOver).
  for (const o of w.orders) o.lockedPaidFd = basis(o.lockedPaidFd, o.used ? lotPrice(w, o.tier, o.trailer) : orderPrice(w, o));
  for (const f of w.facilities) if (f.ownerId) f.lockedBasisFd = basis(f.lockedBasisFd, w.cfg.facilities.types[f.type].priceFd);
  for (const b of w.businesses) if (b.ownerId) b.lockedBasisFd = basis(b.lockedBasisFd, b.purchaseFd);
  for (const b of dealershipsOpen(w)) b.stockLockedFd = basis(b.stockLockedFd, stockWholesaleFd(w, b));
  return cents(sum);
}
