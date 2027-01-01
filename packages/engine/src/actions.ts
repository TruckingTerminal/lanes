import { startEmptyRun, turnTruck } from "./trips.js";
import { layerBlock } from "./ladder.js";
import { buyLogbookBoost } from "./logbook.js";
import { fitSecurity, hireCrew, postBounty } from "./robbery.js";
import { scaleDiscount } from "./scale.js";
import { acceptOffer, acceptTender, declineOffer, filesForOpening, mayTake, rejectTender } from "./contracts.js";
import { closedHubRefusal } from "./openMap.js";
import { addParking, buyBusiness, buyTruckStop, serviceBill, setParkingPrice, setShopMarkup } from "./businesses.js";
import { chargeSalesTax, salesTaxOn } from "./salesTax.js";
import { chargeNewEquipmentTax, newEquipmentTaxFd, newEquipmentTaxLive, newPartsOf } from "./newEquipmentTax.js";
import { expediteOn, expediteOrder, quoteFor } from "./expedite.js";
import { bookLoad } from "./board.js";
import { offerFd } from "./buyback.js";
import { leaseTruck, returnLease } from "./capacity.js";
import { bidAuction, buyFd, cancelWithdrawal, claimAirdropNow, sellFd } from "./token.js";
import { feeOrderRefusal, feeTruckRefusal, payFee, setFeeFromCash } from "./fees.js";
import { payWithPro, setProTest } from "./pro.js";
import { payAssetUsd } from "./items.js";
import { dayOf } from "./clock.js";
import { dealerPrice, lotPrice, lotSpec, ordersOf, placeOrder, tractorOrdersOf, tractorPrice, trailerOrdersOf, trailerPrice, truckValue } from "./dealer.js";
import { fitTrailer, hook, hookedTrailer, ownedTrailers, rentTrailer, scrapTrailer, syncTrailer, trailerById, trailerCap, trailerCondition, trailerRefurbishable, unhook } from "./trailers.js";
import { scrapOwnedTractor } from "./assets.js";
import { dealershipPrice, listPrice, lotDeliveryDays, npcDealerDays, npcDealerMult, sellFromStock, stockBasisGoes, stockBlock, stockParts, tradeIn } from "./dealerships.js";
import { holdCreditScore } from "./credit.js";
import { boughtBasisFd, cancelPurchaseLoan, collateralOf, cureLoan, financeBlock, financePurchase, keepLoanLocked, loanLandsFd, NEW_TRUCK, payOffLoan } from "./purchaseLoans.js";
import { endPlayerLease, leasedOut, offerLease, ownsTruck, takeLease, withdrawLeaseOffer } from "./playerLeases.js";
import { buyAssetSale, listAssetSale, withdrawAssetSale } from "./assetSales.js";
import { facilitiesOf, facilityEquipment } from "./demand.js";
import { borrow, deposit, loanHoldBlock, repayLoan, withdraw } from "./finance.js";
import { companyAccount, postedFd } from "./ledger.js";
import { rebrokerLoad, stealLoad, vettingBlock } from "./fraud.js";
import { centUp, clearsAt, declineHeld, formBrokerage, ownLoadBlock, partnerOf, passTender, postHeld, tenderOwn, transferCapital } from "./brokerage.js";
import { depositReserve, withdrawReserve } from "./cashReserve.js";
import { finiteIn } from "./economics.js";
import { callOffHome, fmtPay, offerStaff, payFloor, releaseStaff, seatBlock, sendByBus, setPay, severance, startHomeTime } from "./labor.js";
import { buyListing, listingBlock, listTrailer, listTruck, loanFloorBlock, withdrawListing } from "./market.js";
import { canRefile, deferredSwitched, notice } from "./safety.js";
import { canMakeHot, homeBlock } from "./standingOrders.js";
import { standingSeen } from "./standing.js";
import { inCloseWindow } from "./season.js";
import { refile } from "./solvency.js";
import { facilityCap, locksOn, noteDiscount, peekDiscount, stakeDiscount, stakeFd, truckCap, unstakeFd } from "./staking.js";
import { buyItem } from "./items.js";
import { dollarTruckBlock, engineLimitsOn, managersBlock, onlyTruckBlock, openLoadsBlock, payTermsBlock, unparkBlock } from "./engineLimits.js";
import { depositPool, withdrawPool } from "./pools.js";
import { cashInvoice, contractOn, endFactoring, setContractTerms, signFactoring } from "./receivables.js";
import type { Action, Company, Load, RuleScope, Truck } from "./types.js";
import { AHEAD_STATUSES, canMake, keepLoad, reachRefusal, releaseLoad, windowsOn, type Reach } from "./windows.js";
import { condition, rebuildable, rebuildCost } from "./wear.js";
import { availableSupplyFor, cashWith, companyById, crewed, depositCredit, hubMiles, invalidOrders, knownOrders, releaseDepositFor, seatDriver, staffById, syncFleet, takeSupplyFor, truckById, unseatDriver, type World, emptyMiles, placeOfHub, placeLegMiles } from "./world.js";
import type { EconomyConfig } from "@lanes/config";
import { carryNoLoadClock, limitsOn, MANUAL_BID_MAX_DEADHEAD_MI, ownerActs, reachLimit } from "./dispatcherLimits.js";

const TIERS = new Set(["workhorse", "highwayPro", "flagship"]);
const TRAILERS = new Set(["van", "reefer", "flatbed"]);
const FACILITIES = new Set(["warehouse", "coldStorage", "factory"]);
const isId = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 1e9;
const isFd = (x: unknown): x is number => finiteIn(x, 0, 1e12);
const isStr = (x: unknown): x is string => typeof x === "string" && x.length <= 64;

/**
 * Why an action's fields can't be trusted, or null. Actions arrive from players'
 * browsers as JSON: a string where a number belongs, NaN, a negative price or a
 * prototype key would reach the ledger or a bid score and stop the shared world
 * for everyone, so every field is checked before anything looks at it.
 */
export function badInput(cfg: EconomyConfig, a: Action, hubs?: readonly { id: string }[]): string | null {
  if (!a || typeof a !== "object" || typeof a.type !== "string") return "bad action";
  switch (a.type) {
    case "wait":
    case "claim_airdrop_now":
    case "refile_authority":
      return null;
    case "set_standing_orders":
      return invalidOrders(cfg, a.orders, hubs);
    case "buy_asset":
      return TIERS.has(a.tier) && TRAILERS.has(a.trailer) && typeof a.replaceNpcLease === "boolean" && (a.tractorOnly === undefined || typeof a.tractorOnly === "boolean") && (a.dealershipId === undefined || isId(a.dealershipId)) && (a.finance === undefined || typeof a.finance === "boolean") && (a.used === undefined || typeof a.used === "boolean") && (a.expedite === undefined || typeof a.expedite === "boolean") ? null : "bad truck";
    case "buy_trailer":
      return TRAILERS.has(a.trailer) && (a.dealershipId === undefined || isId(a.dealershipId)) && (a.expedite === undefined || typeof a.expedite === "boolean") ? null : "bad trailer";
    case "expedite_order":
      return isId(a.orderId) ? null : "bad order id";
    case "trade_in":
      return isId(a.truckId) && isId(a.dealershipId) ? null : "bad trade-in";
    case "offer_lease":
      return isId(a.truckId) && finiteIn(a.weeklyFd, 0.01, 1e9) && Number.isInteger(a.minWeeks) && a.minWeeks >= 1 && a.minWeeks <= 520 ? null : "bad lease offer";
    case "withdraw_lease_offer":
    case "take_lease":
      return isId(a.offerId) ? null : "bad offer id";
    case "list_asset_sale":
      return (a.kind === "business" || a.kind === "facility" || a.kind === "yard") && isId(a.refId) && finiteIn(a.askFd, 0.01, 1e9) ? null : "bad sale";
    case "withdraw_asset_sale":
    case "buy_asset_sale":
      return isId(a.saleId) ? null : "bad sale id";
    case "swap_trailer":
      return isId(a.truckId) && isId(a.trailerId) ? null : "bad swap";
    case "rent_trailer":
      return isId(a.truckId) && TRAILERS.has(a.trailer) ? null : "bad rental";
    case "refurbish_trailer":
    case "scrap_trailer":
      return isId(a.trailerId) ? null : "bad trailer id";
    case "scrap_truck":
      return isId(a.truckId) ? null : "bad truck id";
    case "list_trailer":
      return isId(a.trailerId) && isFd(a.askFd) && isFd(a.floorFd) && isFd(a.stepFd) ? null : "bad listing";
    case "book_load":
    case "accept_tender":
      return isId(a.truckId) && isId(a.loadId) ? null : "bad booking";
    case "accept_contract":
    case "decline_contract":
      return isId(a.contractId) ? null : "bad contract";
    case "decline_tender":
      return isId(a.loadId) ? null : "bad load";
    case "reserve_deposit":
    case "reserve_withdraw":
      return isFd(a.fd) && a.fd > 0 ? null : "bad amount";
    case "send_driver":
      return isId(a.staffId) && isId(a.truckId) ? null : "bad driver or truck";
    case "cash_invoice":
      return isId(a.receivableId) ? null : "bad invoice";
    case "form_brokerage":
      return isStr(a.name) && a.name.trim().length > 0 && isFd(a.capitalFd) ? null : "bad brokerage";
    case "transfer_capital":
      return isFd(a.fd) && a.fd > 0 ? null : "bad amount";
    case "pass_tender":
      return isId(a.loadId) ? null : "bad load";
    case "post_tender":
      return isId(a.loadId) && (a.marginPct === undefined || finiteIn(a.marginPct, 0, 0.9)) ? null : "bad posting";
    case "tender_own":
      return isId(a.loadId) && finiteIn(a.rate, 0.01, 100) ? null : "bad tender";
    case "send_home":
      return isId(a.truckId) && (a.work === undefined || typeof a.work === "boolean") ? null : "bad truck id";
    case "call_off_home":
      return isId(a.truckId) ? null : "bad truck id";
    case "release_load":
    case "keep_load":
      return isId(a.loadId) ? null : "bad load";
    case "rebuild_truck":
    case "park_truck":
    case "unpark_truck":
    case "cancel_bid":
    case "fix_defects":
    case "return_lease":
    case "steal_load":
      return isId(a.truckId) ? null : "bad truck id";
    case "hire_crew":
      return isId(a.truckId) && (a.crewId === undefined || isId(a.crewId)) ? null : "bad truck id";
    case "post_bounty":
      return isId(a.targetId) && isFd(a.fd) ? null : "bad bounty";
    case "buy_logbook_boost":
      return isStr(a.milestone) ? null : "bad milestone";
    case "fit_security":
      return isId(a.truckId) && (a.item === "tracker" || a.item === "locks" || a.item === "camera") ? null : "bad fitting";
    case "reposition_truck":
      return isId(a.truckId) && isStr(a.hubId) ? null : "bad destination";
    case "list_truck":
      return isId(a.truckId) && isFd(a.askFd) && isFd(a.floorFd) && isFd(a.stepFd) ? null : "bad listing";
    case "withdraw_listing":
      return isId(a.listingId) ? null : "bad listing id";
    case "buy_listing":
      return isId(a.listingId) && (a.finance === undefined || typeof a.finance === "boolean") ? null : "bad listing id";
    case "deposit_finance":
    case "withdraw_finance":
      return finiteIn(a.amountFd, 0.01, 1e12) ? null : "bad amount";
    case "borrow":
      return isId(a.truckId) && finiteIn(a.amountFd, 0.01, 1e12) ? null : "bad loan";
    case "repay_loan":
    case "cure_loan":
    case "pay_off_loan":
      return isId(a.loanId) ? null : "bad loan id";
    case "buy_facility":
      return FACILITIES.has(a.facility) && isStr(a.hubId) ? null : "bad facility";
    case "lease_truck":
      return TRAILERS.has(a.trailer) ? null : "bad trailer";
    case "place_bid":
      return isId(a.truckId) && isId(a.loadId) && finiteIn(a.rate, 0.01, 100) ? null : "bad bid";
    case "buy_fd":
    case "bid_auction":
      return finiteIn(a.usd, 0.01, 1e9) ? null : "bad amount";
    case "cancel_withdrawal":
      return null;
    case "sell_fd":
      return finiteIn(a.fd, 0.01, 1e12) ? null : "bad amount";
    case "pay_fee":
      return (a.in === "usd" || a.in === "fd") && (a.file === undefined || typeof a.file === "boolean") && (a.prepayWeeks === undefined || (Number.isInteger(a.prepayWeeks) && a.prepayWeeks >= 1 && a.prepayWeeks <= 520)) && (a.pro === undefined || typeof a.pro === "boolean") ? null : "bad fee payment";
    case "set_pro":
    case "set_fee_from_cash":
      return typeof a.on === "boolean" ? null : "bad switch";
    case "stake_fd":
      // board.knownFieldsOnly: the lock keeps roll (staking.ts openLock), so it is a boolean or left out; off, unchecked as before.
      if (cfg.board.knownFieldsOnly === true && a.roll !== undefined && typeof a.roll !== "boolean") return "bad stake";
      return finiteIn(a.fd, 0.01, 1e12) ? null : "bad amount";
    case "unstake_fd":
      return finiteIn(a.fd, 0.01, 1e12) && typeof a.instant === "boolean" ? null : "bad amount";
    case "deposit_pool":
    case "withdraw_pool":
      return (a.line === "insurance" || a.line === "factoring" || a.line === "surety") && finiteIn(a.amountFd, 0.01, 1e12) ? null : "bad pool deposit";
    case "set_pay_terms":
      return a.terms === "net" || a.terms === "quick" || a.terms === "factor" ? null : "bad terms";
    case "buy_item":
      return ["yardSmall", "yardLarge", "trailerSpace", "apu", "aero", "tires", "sleeper", "yardGate", "yardCameras", "yardLighting", "yardGuard"].includes(a.item) && (a.pay === "fd" || a.pay === "usd") && (a.truckId === undefined || isId(a.truckId)) ? null : "bad item";
    case "buy_business":
      return a.kind === "truckStop" ? (isId(a.siteId) ? null : "bad site") : (a.kind === "shop" || a.kind === "fuelStation" || a.kind === "dealership" || a.kind === "fence" || a.kind === "chopShop") && typeof a.hubId === "string" ? null : "bad business";
    case "set_shop_markup":
      return isId(a.businessId) && finiteIn(a.markup, 0.5, 2) ? null : "bad markup";
    case "set_parking_price":
      return isId(a.businessId) && finiteIn(a.fd, 0, 1_000) ? null : "bad price";
    case "add_parking":
      return isId(a.businessId) ? null : "bad business";
    case "offer_fd":
      return isFd(a.amountFd) && finiteIn(a.minPriceUsd, 0, 1e6) ? null : "bad offer";
    case "offer_staff":
      return isId(a.staffId) && finiteIn(a.pay, 0.01, 1e6) && (a.truckId === undefined || isId(a.truckId)) ? null : "bad offer";
    case "release_staff":
      return isId(a.staffId) ? null : "bad staff id";
    case "set_staff_pay":
      return isId(a.staffId) && finiteIn(a.pay, 0.01, 1e6) ? null : "bad pay";
    case "assign_driver":
      return isId(a.staffId) && isId(a.truckId) && (a.team === undefined || typeof a.team === "boolean") ? null : "bad assignment";
    case "set_auto_staff":
      return typeof a.on === "boolean" ? null : "bad setting";
    case "standing_seen":
      return Number.isInteger(a.tier) && a.tier >= 1 && a.tier <= 10 ? null : "bad tier";
    case "set_compliance":
      return a.policy && typeof a.policy === "object" ? null : "bad policy";
    case "set_night_stop":
      return a.choice === "town" || a.choice === "shoulder" ? null : "bad choice";
    case "set_vetting":
      return a.tier === 0 || a.tier === 1 || a.tier === 2 ? null : "bad vetting tier";
    case "rebroker_load":
      return isId(a.loadId) && finiteIn(a.rate, 0.01, 100) && typeof a.pay === "boolean" ? null : "bad repost";
    default:
      return "unknown action";
  }
}

/** What a company being wound up can't do: it isn't buying, bidding or borrowing again, nor restoring a loan in default or paying one off, until it restarts. */
const LIQUIDATING_BLOCKED = new Set<Action["type"]>(["place_bid", "book_load", "reposition_truck", "buy_asset", "buy_trailer", "rent_trailer", "buy_facility", "lease_truck", "borrow", "buy_listing", "unpark_truck", "offer_staff", "take_lease", "buy_asset_sale", "list_asset_sale", "expedite_order", "cure_loan", "pay_off_loan"]);

/** What a company whose authority was revoked can still do: wait out the bar, file again, and handle its money. */
const ALLOWED_REVOKED = new Set<Action["type"]>(["wait", "transfer_capital", "reserve_withdraw", "cash_invoice", "cure_loan", "pay_off_loan", "refile_authority", "buy_fd", "bid_auction", "sell_fd", "cancel_withdrawal", "offer_fd", "claim_airdrop_now", "withdraw_finance", "withdraw_listing", "set_compliance", "set_vetting", "set_auto_staff", "standing_seen", "pay_fee", "set_pro", "set_fee_from_cash"]);
const SCOPES: RuleScope[] = ["legal", "hot", "always"];
/**
 * The bad-actor actions: an illegal policy, re-brokering and theft. Players may
 * take them like the AI does (config `fraud.players`); with it off they're AI-only.
 */
function badActor(a: Action): boolean {
  switch (a.type) {
    case "rebroker_load":
    case "steal_load":
      return true;
    case "set_compliance":
      return a.policy.hos !== "legal" || a.policy.speed !== "legal" || a.policy.maintenance !== "full";
    case "set_standing_orders":
      return a.orders.some((o) => o.kind === "rebroker");
    default:
      return false;
  }
}

/** A truck parked at a hub (or in the shop), where a crew can change. */
const atHub = (status: string) => status === "idle" || status === "parked" || status === "repair";

// How far a truck may run empty to a load bid by hand: kept in dispatcherLimits.ts, where truckSits.ts reads it too.
export { MANUAL_BID_MAX_DEADHEAD_MI };

/**
 * How far this truck may run empty to a load booked or bid by hand now: with dispatcher.limits on for the company
 * (limitsOn), as far as its dispatcher may (reachLimit.currentMi: the owner's figure, widened by the reach for an idle
 * truck that has sat, never past reach.capMi), and never under MANUAL_BID_MAX_DEADHEAD_MI; otherwise
 * MANUAL_BID_MAX_DEADHEAD_MI. A truck on a job reads the owner's figure (the reach widens only an idle truck's limit).
 * With the reach on and reach.capMi set, an order's figure over the cap reads as the cap (dispatcherLimits.ts
 * orderEmptyMi), so the hand reach is never over max(MANUAL_BID_MAX_DEADHEAD_MI, capMi).
 */
export function handReachMi(w: World, company: Company, truck: Truck): number {
  if (!limitsOn(w, company)) return MANUAL_BID_MAX_DEADHEAD_MI;
  return Math.max(MANUAL_BID_MAX_DEADHEAD_MI, reachLimit(w, company, truck)?.currentMi ?? 0);
}

/**
 * board.handBidFloor: why a person's company may not bid `rate` per mile by hand on `load`, or null. The floor is the
 * config's share of the load's Book now as it stands when the bid is placed; a load with no Book now price takes no floor,
 * and a bot's bid none. The words give the floor rounded up to the cent, the least whole-cent bid taken. Off (0): null.
 */
export function handBidFloorBlock(w: World, company: Company, load: Load, rate: number): string | null {
  const floor = handBidFloorFd(w, company, load);
  if (!(floor > 0)) return null;
  const share = w.cfg.board.handBidFloor ?? 0;
  if (rate >= floor - 1e-9) return null;
  const part = share === 0.5 ? "half" : `${Math.round(share * 1000) / 10}%`;
  return `A bid must be at least ${part} of Book now: ${centUp(floor).toFixed(2)}/mi.`;
}

/**
 * board.handBidFloor: the least a hand bid may be per mile on `load` for `company` (handBidFloorBlock refuses under it): the
 * config's share of the load's Book now; 0 with no floor (off, a bot, a load with no Book now price). The least whole-cent
 * bid taken is this rounded up to the cent.
 */
export function handBidFloorFd(w: World, company: Company, load: Load): number {
  const share = w.cfg.board.handBidFloor ?? 0;
  if (!(share > 0) || !company.human || !(load.bookNow > 0)) return 0;
  return share * load.bookNow;
}

/** A hand reach as the refusals say it: whole miles (a pickup's empty miles are whole, so none at or under this is refused). */
const reachWords = (mi: number): string => String(Math.floor(mi));

export type ActionResult = { ok: true } | { ok: false; reason: string };

const LOCKED: ActionResult = { ok: false, reason: "no permanent purchases during the season close" };
const result = (error: string | null): ActionResult => (error === null ? { ok: true } : { ok: false, reason: error });

/** The single action API for players and agents (§Tech — engineering rules). */
export function applyAction(w: World, companyId: number, action: Action): ActionResult {
  // dispatcher.limits, rule 5: an accepted act of the owner on a truck or the orders clears the move posted on it; which
  // trucks it touches is read before the act, while they are still the company's.
  const acted = w.cfg.dispatcher.limits.enabled && companyId > 0 && companyId <= w.companies.length ? ownerActs(w, companyById(w, companyId), action) : null;
  // A truck purchase that is refused leaves the world as it was, the credit scores the order read included.
  const putScoreBack = action.type === "buy_asset" || action.type === "buy_listing" ? holdCreditScore(w, companyId) : null;
  const r = applyOne(w, companyId, action);
  if (r.ok && acted) acted();
  if (!r.ok && putScoreBack) putScoreBack();
  return r;
}

function applyOne(w: World, companyId: number, action: Action): ActionResult {
  const company = companyById(w, companyId);
  const { cfg } = w;
  const acct = companyAccount(company.id);
  const bad = badInput(cfg, action, w.net.hubs);
  if (bad) return { ok: false, reason: bad };
  // token.fees: a company (or a brokerage whose carrier is) stopped for a fee may only pay it and bring money in to pay
  // with; closed for fees, only pay it (its booked loads still run).
  const feeStop = feeOrderRefusal(w, company, action);
  if (feeStop) return { ok: false, reason: feeStop };
  if (company.authority.status === "revoked" && !ALLOWED_REVOKED.has(action.type)) return { ok: false, reason: "your authority is revoked" };
  if (company.liquidatingSince !== null && LIQUIDATING_BLOCKED.has(action.type)) return { ok: false, reason: "the company is being liquidated" };
  // insolvency.blocksStandingOrders: a person's company being wound up sets no standing orders; its own come back at the
  // restart (solvency.ts restart, from Company.suspendedOrders).
  if (company.liquidatingSince !== null && action.type === "set_standing_orders" && company.human && cfg.insolvency.blocksStandingOrders === true) return { ok: false, reason: "the company is being liquidated" };
  // A bot the population dial retired has left the market for good: nothing it could do may post to its account again
  // (the red team's leak, 2026-11-08: retired owner-operators leased a truck back and paid its lease for years).
  if (company.retiredDay !== undefined && action.type !== "wait") return { ok: false, reason: "the company has left the market" };
  if (company.human && !cfg.fraud.players && badActor(action)) return { ok: false, reason: "that isn't available to players" };
  // Player brokerages (brokerage.ts): re-posting a load taken off the board isn't a player carrier's action any more.
  if (cfg.brokerage.enabled && cfg.brokerage.closeDoubleBrokering && (company.human || company.partnerId !== undefined) && company.role === "carrier" && (action.type === "rebroker_load" || (action.type === "set_standing_orders" && action.orders.some((o) => o.kind === "rebroker")))) return { ok: false, reason: "a carrier can only broker loads through its own brokerage" };
  switch (action.type) {
    case "wait":
      return { ok: true };

    case "offer_staff": {
      const s = staffById(w, action.staffId);
      if (!s) return { ok: false, reason: "no such person" };
      return result(offerStaff(w, company, s, action.pay, action.truckId ?? 0));
    }

    case "release_staff": {
      const s = staffById(w, action.staffId);
      if (!s || s.companyId !== company.id || s.status !== "employed") return { ok: false, reason: "they don't work for you" };
      if (s.owner) return { ok: false, reason: "you can't fire yourself" };
      if (s.truckId && !atHub(truckById(w, s.truckId).status)) return { ok: false, reason: "wait until their truck is at a hub" };
      // Hired and fired within a month: severance.
      const sev = severance(w, s);
      if (sev > 0) {
        w.ledger.post(w.t, acct, "sink:severance", sev, `severance:${s.id}`);
        company.operating.costFd += sev;
      }
      releaseStaff(w, s);
      return { ok: true };
    }

    case "set_staff_pay": {
      const s = staffById(w, action.staffId);
      if (!s || s.companyId !== company.id || s.status !== "employed") return { ok: false, reason: "they don't work for you" };
      if (s.owner) return { ok: false, reason: "your own pay is fixed" };
      if (!finiteIn(action.pay, 0.01, s.kind === "driver" ? 20 : 50_000)) return { ok: false, reason: "that pay is too high" };
      const floor = payFloor(w, s, company); // R16 (labor.payFloorShareOfMarket; labor.payFloorAllStaff)
      if (action.pay < floor - 1e-9) return { ok: false, reason: `that's below the pay floor of ${fmtPay(s, floor)}, ${Math.round(cfg.labor.payFloorShareOfMarket * 100)}% of their market rate` };
      setPay(w, s, action.pay);
      return { ok: true };
    }

    case "assign_driver": {
      const s = staffById(w, action.staffId);
      if (!s || s.companyId !== company.id || s.status !== "employed" || s.kind !== "driver") return { ok: false, reason: "not one of your drivers" };
      if (s.truckId && !atHub(truckById(w, s.truckId).status)) return { ok: false, reason: "their truck is on the road" };
      if (action.truckId === 0) {
        unseatDriver(w, s);
        return { ok: true };
      }
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      // labor.ts seatBlock (QA's 0.25.3 replay): the page offers only the seats it allows. labor.busHome: on the bus home,
      // they're seated once they're there. R12 (its hos keys on): a driver moves between trucks at the same hub only (red
      // team pass 3); off a truck, they stand where they left it (red team re-read). Refusals name towns, never codes.
      const block = seatBlock(w, company, s, truck, action.team === true);
      if (block) return { ok: false, reason: block };
      seatDriver(w, s, truck, action.team === true);
      return { ok: true };
    }

    // labor.busToTruck (the director's sprint §19): a driver with no truck rides the bus to an empty seat at another hub.
    case "send_driver": {
      const s = staffById(w, action.staffId);
      const truck = truckById(w, action.truckId);
      if (!s || !truck) return { ok: false, reason: "no such driver or truck" };
      return result(sendByBus(w, company, s, truck));
    }

    case "set_auto_staff":
      company.autoStaff = action.on;
      return { ok: true };

    case "standing_seen":
      standingSeen(company, action.tier);
      return { ok: true };

    case "set_night_stop": {
      if (!cfg.businesses.parking.stopInTown) return { ok: false, reason: "you can't choose the night stop yet" };
      if (action.choice === "town") company.nightStop = "town";
      else delete company.nightStop;
      return { ok: true };
    }

    case "set_compliance": {
      const p = action.policy;
      if (!SCOPES.includes(p.hos) || !SCOPES.includes(p.speed) || (p.maintenance !== "full" && p.maintenance !== "deferred")) return { ok: false, reason: "unknown policy" };
      const was = company.policy.maintenance;
      company.policy = { hos: p.hos, speed: p.speed, maintenance: p.maintenance };
      if (was !== "deferred" && p.maintenance === "deferred") deferredSwitched(w, company); // safety.maintenance.deferredAnyDay: the switch's day counts
      syncFleet(w, company.id);
      return { ok: true };
    }

    case "fix_defects": {
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      if (!atHub(truck.status)) return { ok: false, reason: "the truck must be at a hub" };
      if (truck.defects === 0) return { ok: false, reason: "nothing to fix" };
      const cost = truck.defects * cfg.safety.maintenance.fixFdPerDefect;
      if (w.ledger.balance(acct) < cost) return { ok: false, reason: "not enough FD" };
      company.operating.costFd += serviceBill(w, company, truck.hub, cost, "repairs", `fix:${truck.id}`); // the hub's shop, or the NPC shop
      truck.defects = 0;
      return { ok: true };
    }

    case "set_vetting":
      if (action.tier !== 0 && action.tier !== 1 && action.tier !== 2) return { ok: false, reason: "unknown vetting tier" };
      company.vetting = action.tier;
      return { ok: true };

    case "refile_authority": {
      const why = canRefile(w, company);
      if (why) return { ok: false, reason: why };
      refile(w, company);
      notice(w, company.id, "authority", "Your new authority is granted, and you start over with a leased truck. Brokers can still see the old revocation.", "info");
      return { ok: true };
    }

    case "rebroker_load": {
      const load = w.loads.get(action.loadId);
      if (!load) return { ok: false, reason: "no such load" };
      return result(rebrokerLoad(w, company, load, action.rate, action.pay));
    }

    case "steal_load": {
      const truck = truckById(w, action.truckId);
      if (!truck) return { ok: false, reason: "no such truck" };
      return result(stealLoad(w, company, truck));
    }

    case "hire_crew": {
      const truck = truckById(w, action.truckId);
      if (!truck) return { ok: false, reason: "no such truck" };
      return result(hireCrew(w, company, truck, action.crewId));
    }

    case "fit_security": {
      const truck = truckById(w, action.truckId);
      if (!truck) return { ok: false, reason: "no such truck" };
      return result(fitSecurity(w, company, truck, action.item));
    }

    case "set_standing_orders": {
      const over = openLoadsBlock(w, company, action.orders); // company.engineLimits (off: none)
      if (over) return { ok: false, reason: over };
      // Checked field by field in badInput (invalidOrders). board.knownFieldsOnly: stored as rebuilt from the checked fields
      // (world.ts knownOrders), sharing nothing with the action; off, the list as sent.
      company.orders = cfg.board.knownFieldsOnly === true ? knownOrders(action.orders) : action.orders;
      return { ok: true };
    }

    case "book_load": {
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      const load = w.loads.get(action.loadId);
      if (!load || load.status !== "open") return { ok: false, reason: "that load is gone" };
      if (load.brokerId === company.id || load.doubleBroker?.companyId === company.id) return { ok: false, reason: "you posted that load" };
      const block = vettingBlock(w, company, load);
      if (block) return { ok: false, reason: `you don't pass the poster's vetting: ${block}` };
      if (load.hot > 0 && !canMakeHot(company, truck)) return { ok: false, reason: "a hot load needs a team" };
      const home = homeBlock(w, company, truck, load); // the director's rules H and C, each behind its switch
      if (home) return { ok: false, reason: home };
      // Delivery windows (batch 2): a truck on a job books the load after it, if it can make it; any truck, a windowed load
      // only if it can make it. The reach is from where the truck will be free.
      const reach = bookAheadReach(w, truck, load);
      if (reach && !reach.ok) return { ok: false, reason: reachRefusal(w, load, reach) };
      const dh = emptyMiles(w, company, reach ? reach.freePlace : truck.place, load.originPlace); // board.roadMilesHuman: the road's
      const handMi = handReachMi(w, company, truck); // with the limits on, as far as the dispatcher may
      if (dh > handMi) return { ok: false, reason: `it's more than ${reachWords(handMi)} empty miles to the pickup` };
      const booked = bookLoad(w, company, truck, load, dh, true);
      if (booked === null) company.firstHandBidDay ??= dayOf(w.t, cfg); // a booking by hand is the owner's call too
      return result(booked);
    }

    case "accept_contract":
    case "decline_contract": {
      const contract = w.contracts.find((k) => k.id === action.contractId);
      if (!contract) return { ok: false, reason: "no such offer" };
      return result(action.type === "accept_contract" ? acceptOffer(w, company, contract) : declineOffer(w, company, contract));
    }

    case "accept_tender": {
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      const load = w.loads.get(action.loadId);
      if (!load || load.status !== "open" || load.tenderedTo !== company.id) return { ok: false, reason: "that tender isn't open to you" };
      const contract = w.contracts.find((k) => k.id === load.contractId);
      // Rule B: the own brokerage's tender carries its pay. Standing's first call (standing.ts) is the board's book-now.
      const rate = load.ownTenderRate ?? contract?.ratePerMile ?? (load.firstCall?.state === "open" ? load.bookNow : undefined);
      if (rate === undefined) return { ok: false, reason: "that contract is gone" };
      const home = homeBlock(w, company, truck, load); // the director's rules H and C
      if (home) return { ok: false, reason: home };
      const dh = emptyMiles(w, company, truck.place, load.originPlace); // board.roadMilesHuman: the road's
      const handMi = handReachMi(w, company, truck); // with the limits on, as far as the dispatcher may
      if (dh > handMi) return { ok: false, reason: `it's more than ${reachWords(handMi)} empty miles to the pickup` };
      // contracts.acceptAfterBooking: for a person's company acceptTender checks only, and the booking settles the tender;
      // a booking refused gives its own reason and leaves the tender open.
      const why = acceptTender(w, company, load, truck);
      if (why) return { ok: false, reason: why };
      return result(bookLoad(w, company, truck, load, dh, true, rate));
    }

    // Cash now (receivables.ts).
    case "cash_invoice":
      return result(cashInvoice(w, company, action.receivableId));

    // The Reserve (cashReserve.ts).
    case "reserve_deposit":
      return result(depositReserve(w, company, action.fd));
    case "reserve_withdraw":
      return result(withdrawReserve(w, company, action.fd));

    // Player brokerages (brokerage.ts).
    case "form_brokerage": {
      const b = formBrokerage(w, company, action.name.trim(), action.capitalFd);
      return typeof b === "string" ? { ok: false, reason: b } : { ok: true };
    }

    case "transfer_capital": {
      const other = partnerOf(w, company);
      if (!other) return { ok: false, reason: "you have no other company" };
      return result(transferCapital(w, company, other, action.fd));
    }

    case "post_tender": {
      const load = w.loads.get(action.loadId);
      if (!load) return { ok: false, reason: "that tender is gone" };
      return result(postHeld(w, company, load, action.marginPct));
    }

    case "pass_tender": {
      const load = w.loads.get(action.loadId);
      if (!load) return { ok: false, reason: "that tender is gone" };
      return result(passTender(w, company, load));
    }

    case "tender_own": {
      const load = w.loads.get(action.loadId);
      if (!load) return { ok: false, reason: "that load is gone" };
      return result(tenderOwn(w, company, load, action.rate));
    }

    case "decline_tender": {
      const load = w.loads.get(action.loadId);
      if (load?.hold && load.hold.brokerId === company.id) return result(declineHeld(w, company, load)); // a player brokerage's held tender (brokerage.ts)
      if (!load || load.status !== "open" || load.tenderedTo !== company.id) return { ok: false, reason: "that tender isn't open to you" };
      rejectTender(w, load);
      return { ok: true };
    }

    case "send_home": {
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      if (!crewed(truck)) return { ok: false, reason: "nobody is driving it" };
      const work = action.work === true;
      if (work && !cfg.labor.sendHomeToWork) return { ok: false, reason: "you can't send it home to work yet" };
      const crewOf = () => [truck.driverId, truck.coDriverId].filter((id) => id > 0).map((id) => w.staff[id - 1]!);
      // labor.turnWhileEmpty: a truck running empty turns for home now, from where it is (trips.ts turnTruck).
      if (truck.status === "repositioning" && cfg.labor.turnWhileEmpty) {
        if (truck.targetHub === company.homeHub && (work || crewOf().every((d) => d.wantsHome))) return { ok: false, reason: "it's already heading home" };
        if (truck.targetHub !== company.homeHub) turnTruck(w, truck, company.homeHub);
        if (!work) for (const d of crewOf()) d.wantsHome = true;
        return { ok: true };
      }
      if (truck.status !== "idle" && work) {
        // labor.sendHomeToWork: home to work once the job in hand ends (trips.ts setIdle), never abandoning it.
        if (truck.homeAfter === "work") return { ok: false, reason: "it's already heading home after this job" };
        truck.homeAfter = "work";
        return { ok: true };
      }
      if (truck.status === "idle" && work) {
        if (truck.hub === company.homeHub) return { ok: false, reason: "the truck is already home" };
        w.manualBids.delete(truck.id);
        startEmptyRun(w, truck, company.homeHub);
        return { ok: true };
      }
      if (truck.status !== "idle") {
        // R9's Send home when idle (labor.sendHomeWhileMoving): on a truck at work, its drivers' standing intent. The
        // home-time rules take it home once it's idle (labor.ts homeArrival, board.ts maybeReposition via needsHome).
        const working = truck.status === "toPickup" || truck.status === "loading" || truck.status === "loaded" || truck.status === "unloading" || truck.status === "repositioning";
        if (!cfg.labor.sendHomeWhileMoving || !working) return { ok: false, reason: "wait until the truck is idle" };
        const crew = [truck.driverId, truck.coDriverId].filter((id) => id > 0).map((id) => w.staff[id - 1]!);
        if (crew.every((d) => d.wantsHome)) return { ok: false, reason: "it's already heading home after this job" };
        for (const d of crew) d.wantsHome = true;
        return { ok: true };
      }
      w.manualBids.delete(truck.id);
      for (const id of [truck.driverId, truck.coDriverId]) if (id) w.staff[id - 1]!.wantsHome = true;
      // Sent by hand, the truck runs straight home; the dispatcher's rule would wait for a load that way.
      const miles = hubMiles(w, truck.hub, company.homeHub);
      if (miles > cfg.map.nearbyRadiusMi) {
        truck.status = "repositioning";
        truck.targetHub = company.homeHub;
        truck.targetPlace = placeOfHub(company.homeHub);
        truck.remainingMi = placeLegMiles(w, truck.place, truck.targetPlace);
        truck.idleRounds = 0;
      } else startHomeTime(w, company, truck);
      return { ok: true };
    }

    case "call_off_home": {
      // labor.homeRun.callOff (ruling 3 rule 1): the order for days off taken off the truck until they start.
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      return result(callOffHome(w, company, truck));
    }

    case "buy_asset": {
      // A dealer order: paid now, delivered after the lead time (see dealer.ts). Assets on, a rig brings its
      // own new trailer, and a tractor alone hooks a spare from the yard or a rental.
      if (company.role !== "carrier") return { ok: false, reason: "only a carrier can run trucks" };
      if (inCloseWindow(w)) return LOCKED;
      const fleet = w.trucksByCompany.get(company.id)!;
      const pending = tractorOrdersOf(w, company.id);
      const replacing = action.replaceNpcLease && fleet.some((t) => t.lease === "npc");
      if (replacing && pending.some((o) => o.replaceNpcLease)) return { ok: false, reason: "a replacement truck is already on order" };
      const feeLimit = feeTruckRefusal(w, company, replacing); // token.fees: the limit before filing (off: none)
      if (feeLimit) return { ok: false, reason: feeLimit };
      const managers = replacing ? null : managersBlock(w, company, fleet.length + pending.length); // company.engineLimits (off: none)
      if (managers) return { ok: false, reason: managers };
      if (!replacing && fleet.length + pending.length >= truckCap(w, company, false)) return { ok: false, reason: "the company is at its truck limit" };
      const kind = cfg.assets.enabled && action.tractorOnly ? "tractor" : "rig";
      if (kind === "rig" && cfg.assets.enabled && ownedTrailers(w, company).length + trailerOrdersOf(w, company.id).length >= trailerCap(w, company)) {
        return { ok: false, reason: "no room in the yard for another trailer" };
      }
      // Assets: from a player dealership's stock, delivered in a week.
      if (cfg.assets.enabled && action.dealershipId) {
        const b = w.businesses[action.dealershipId - 1];
        if (!b) return { ok: false, reason: "no such dealership" };
        if (action.expedite) return { ok: false, reason: "dealership orders always take a week: there's no early delivery" }; // assets.expedite
        // On a purchase loan: the lender's share lands first, so the dealership is paid in full. With
        // equipmentFinance.purchase.loanOnValue on, the unit is worth the game dealer's list price to the lender.
        // Every check comes before anything moves, the loan counted as it will land.
        const [price, parts, worth] = [dealershipPrice(w, b, company.id, kind, action.tier, action.trailer), stockParts(w, b, company.id, kind, action.tier, action.trailer), listPrice(w, kind, action.tier, action.trailer)];
        const block = (action.finance ? financeBlock(w, company, price, 0, NEW_TRUCK, parts, worth) : null) ?? stockBlock(w, company, b, kind, action.tier, action.trailer, action.finance ? loanLandsFd(w, company, price, NEW_TRUCK, parts, worth) : 0);
        if (block) return { ok: false, reason: block };
        const freeBefore = action.finance ? w.ledger.free(acct) : undefined; // for equipmentFinance.purchase.loanKeepsLock
        const loan = action.finance ? financePurchase(w, company, price, NEW_TRUCK, parts, worth) : null;
        if (typeof loan === "string") return { ok: false, reason: loan };
        const goesFd = loan ? stockBasisGoes(w, b, company.id, kind, action.tier, action.trailer) : 0; // what the stock's basis adds to what is paid
        const why = sellFromStock(w, company, b, kind, action.tier, action.trailer);
        const lockedPaid = b.lastSaleLockedFd ?? 0;
        if (why) {
          // Undoes the loan if the sale refuses after its checks passed. No order reaches it today: every check runs before the loan lands.
          if (loan) cancelPurchaseLoan(w, loan);
          return { ok: false, reason: why };
        }
        keepLoanLocked(w, company.id, freeBefore);
        const order = placeOrder(w, company, action.tier, action.trailer, replacing, kind, cfg.businesses.kinds.dealership.deliveryDays, b.hub);
        order.lockedPaidFd = loan ? goesFd + boughtBasisFd(w, lockedPaid - goesFd, price, loan.originalFd) : lockedPaid;
        if (expediteOn(w)) order.dealershipId = b.id; // assets.expedite: its own stock and week, not the NPC queue
        if (loan) loan.orderId = order.id;
        company.firstOwnedTruckDay ??= dayOf(w.t, cfg);
        return { ok: true };
      }
      // The NPC used lot (usedMarket.npcLot): a worn rig at its used value, from the lot's stock, delivered like a new one.
      if (action.used) {
        if (!cfg.usedMarket.npcLot.enabled || !cfg.assets.enabled) return { ok: false, reason: "there's no used lot" };
        if (action.expedite) return { ok: false, reason: "used-lot rigs come from stock: there's no early delivery" }; // assets.expedite
        if (kind !== "rig" || action.dealershipId) return { ok: false, reason: "the used lot only sells whole rigs" };
        if (w.usedLot.stock < 1) return { ok: false, reason: "the used lot is empty this week" };
        const lotList = lotPrice(w, action.tier, action.trailer) * npcDealerMult(w);
        const lotSave = peekDiscount(w, company, lotList); // a staking lock's discount on the used lot, within its budget (staking.ts)
        const price = lotList - lotSave;
        // Refused before the lease deposit moves (QA's Dealer replay: a refusal had released it, the lease still running).
        // The lender reads the lot rig's age and miles (equipmentFinance.purchase.collateral).
        const lotCol = collateralOf(w, lotSpec(w, action.trailer));
        const creditFd = replacing ? depositCredit(w, company) : 0;
        if (action.finance) {
          const why = financeBlock(w, company, price, creditFd, lotCol);
          if (why) return { ok: false, reason: why };
        }
        // Every check comes before anything moves, the deposit and the loan counted as they will land: the cash covers the
        // price and its sales tax, to the cent, or nothing moves.
        const landsFd = creditFd + (action.finance ? loanLandsFd(w, company, price, lotCol) : 0);
        if (cashWith(w, company.id, landsFd) < postedFd(price, salesTaxOn(w, price))) return { ok: false, reason: "not enough FD" };
        if (replacing) releaseDepositFor(w, company);
        const freeBefore = action.finance ? w.ledger.free(acct) : undefined; // for equipmentFinance.purchase.loanKeepsLock
        const loan = action.finance ? financePurchase(w, company, price, lotCol) : null;
        if (typeof loan === "string") return { ok: false, reason: loan };
        const ref = `buy:used:${company.id}:${action.tier}:${action.trailer}`;
        const lockedPaid = w.ledger.post(w.t, acct, "sink:used_lot", price, ref);
        noteDiscount(w, company, lotSave);
        chargeSalesTax(w, company.id, price, ref);
        keepLoanLocked(w, company.id, freeBefore);
        w.usedLot.stock--;
        w.usedLot.sold++;
        const order = placeOrder(w, company, action.tier, action.trailer, replacing, kind, lotDeliveryDays(w, replacing));
        order.used = lotSpec(w, action.trailer);
        order.lockedPaidFd = boughtBasisFd(w, lockedPaid, price, loan?.originalFd ?? 0);
        if (loan) loan.orderId = order.id;
        company.firstOwnedTruckDay ??= dayOf(w.t, cfg);
        return { ok: true };
      }
      const firstTruck = !fleet.some((t) => ownsTruck(w, t)) && ordersOf(w, company.id).length === 0; // assets.leasedInNotOwned
      if (availableSupplyFor(w, kind, action.tier, action.trailer, firstTruck) <= 0) return { ok: false, reason: "none of those are left" };
      // The NPC dealer: list price; while a player dealership is open, the backstop's premium and longer wait.
      // A big fleet buys at fleet pricing (scale.ts).
      const dealerList = (kind === "tractor" ? tractorPrice(w, action.tier) : dealerPrice(w, action)) * npcDealerMult(w) * (1 - scaleDiscount(w, company));
      const dealerSave = peekDiscount(w, company, dealerList); // a staking lock's discount at the NPC dealer, within its budget (staking.ts)
      const price = dealerList - dealerSave;
      // assets.expedite: early delivery asked at the order is quoted before any money moves, and its fee counted in the cash.
      const early = action.expedite ? quoteFor(w, { kind, tier: action.tier, trailer: action.trailer, priceFd: price, dueDay: dayOf(w.t, cfg) + npcDealerDays(w) }) : null;
      if (early && "why" in early) return { ok: false, reason: early.why };
      const earlyFd = early ? early.feeFd : 0;
      // The farming season's dollar window (token.catalogue.usdWindow.assets): a new rig for dollars, every dollar held for the launch pool.
      if (action.pay === "usd") {
        const first = dollarTruckBlock(w, company); // company.engineLimits (off: none)
        if (first) return { ok: false, reason: first };
        if (earlyFd > 0 && w.ledger.balance(acct) < earlyFd) return { ok: false, reason: "not enough FD for the early delivery fee" };
        const why = payAssetUsd(w, company, price);
        if (why) return { ok: false, reason: why };
        takeSupplyFor(w, kind, action.tier, action.trailer, firstTruck);
        const order = placeOrder(w, company, action.tier, action.trailer, replacing, kind, npcDealerDays(w));
        order.lockedPaidFd = 0;
        if (expediteOn(w)) order.priceFd = price;
        if (early) expediteOrder(w, company, order.id);
        company.firstOwnedTruckDay ??= dayOf(w.t, cfg);
        return { ok: true };
      }
      // costs.newEquipmentTax: the tax on the new tractor and trailer, each part its share of the price by list.
      const parts = newPartsOf(w, kind, action.tier, action.trailer, price);
      const newTax = newEquipmentTaxFd(w, company, parts);
      const creditFd = replacing ? depositCredit(w, company) : 0;
      if (action.finance) {
        const why = financeBlock(w, company, price, creditFd, NEW_TRUCK, parts);
        if (why) return { ok: false, reason: why };
      }
      // Every check comes before anything moves, the deposit and the loan counted as they will land: the cash covers the price,
      // its taxes and an early delivery's fee, to the cent, or nothing moves.
      const landsFd = creditFd + (action.finance ? loanLandsFd(w, company, price, NEW_TRUCK, parts) : 0);
      if (cashWith(w, company.id, landsFd) < postedFd(price, salesTaxOn(w, price), newTax, earlyFd)) {
        return { ok: false, reason: early ? "not enough FD for the truck and its early delivery" : "not enough FD" };
      }
      if (replacing) releaseDepositFor(w, company);
      const freeBefore = action.finance ? w.ledger.free(acct) : undefined; // for equipmentFinance.purchase.loanKeepsLock
      const loan = action.finance ? financePurchase(w, company, price, NEW_TRUCK, parts) : null;
      if (typeof loan === "string") return { ok: false, reason: loan };
      const ref = `buy:${company.id}:${action.tier}:${kind === "tractor" ? "tractor" : action.trailer}`;
      const lockedPaid = w.ledger.post(w.t, acct, "sink:equipment_dealer", price, ref);
      noteDiscount(w, company, dealerSave);
      chargeSalesTax(w, company.id, price, ref);
      chargeNewEquipmentTax(w, company, parts.tractorFd, parts.trailerFd, ref);
      keepLoanLocked(w, company.id, freeBefore);
      takeSupplyFor(w, kind, action.tier, action.trailer, firstTruck);
      const order = placeOrder(w, company, action.tier, action.trailer, replacing, kind, npcDealerDays(w));
      order.lockedPaidFd = boughtBasisFd(w, lockedPaid, price, loan?.originalFd ?? 0);
      if (expediteOn(w)) order.priceFd = price;
      if (loan) loan.orderId = order.id;
      if (early) expediteOrder(w, company, order.id);
      company.firstOwnedTruckDay ??= dayOf(w.t, cfg);
      return { ok: true };
    }

    case "expedite_order":
      return result(expediteOrder(w, company, action.orderId));

    case "trade_in": {
      const truck = truckById(w, action.truckId);
      const b = w.businesses[action.dealershipId - 1];
      if (!truck || !b) return { ok: false, reason: "no such truck or dealership" };
      if (leasedOut(truck)) return { ok: false, reason: "only its owner can sell a leased truck" };
      return result(tradeIn(w, company, truck, b));
    }

    case "offer_lease": {
      const truck = truckById(w, action.truckId);
      if (!truck) return { ok: false, reason: "no such truck" };
      const only = onlyTruckBlock(w, company, truck, "lease out"); // company.engineLimits (off: none)
      if (only) return { ok: false, reason: only };
      return result(offerLease(w, company, truck, action.weeklyFd, action.minWeeks));
    }

    case "withdraw_lease_offer":
      return result(withdrawLeaseOffer(w, company, action.offerId));

    case "take_lease": {
      const o = w.leaseOffers[action.offerId - 1];
      if (!o) return { ok: false, reason: "no such offer" };
      return result(takeLease(w, company, o));
    }

    case "list_asset_sale":
      return result(listAssetSale(w, company, action.kind, action.refId, action.askFd));

    case "withdraw_asset_sale":
      return result(withdrawAssetSale(w, company, action.saleId));

    case "buy_asset_sale": {
      const s = w.assetSales[action.saleId - 1];
      if (!s) return { ok: false, reason: "no such sale" };
      return result(buyAssetSale(w, company, s));
    }

    case "buy_trailer": {
      // Assets: a trailer alone. Without a yard there's nowhere to keep a spare: only as many as the tractors.
      if (!cfg.assets.enabled) return { ok: false, reason: "trailers come with the truck" };
      if (company.role !== "carrier") return { ok: false, reason: "only a carrier can run trucks" };
      if (inCloseWindow(w)) return LOCKED;
      const owned = ownedTrailers(w, company).length + trailerOrdersOf(w, company.id).length;
      if (owned >= trailerCap(w, company)) return { ok: false, reason: "no room in the yard" };
      const tractors = w.trucksByCompany.get(company.id)!.filter((t) => ownsTruck(w, t)).length + tractorOrdersOf(w, company.id).length; // assets.leasedInNotOwned
      if (company.yard === "none" && owned >= tractors) return { ok: false, reason: "you need a yard for a spare trailer" };
      if (action.dealershipId) {
        const b = w.businesses[action.dealershipId - 1];
        if (!b) return { ok: false, reason: "no such dealership" };
        if (action.expedite) return { ok: false, reason: "dealership orders always take a week: there's no early delivery" }; // assets.expedite
        const why = sellFromStock(w, company, b, "trailer", "workhorse", action.trailer);
        if (why) return { ok: false, reason: why };
        const order = placeOrder(w, company, "workhorse", action.trailer, false, "trailer", cfg.businesses.kinds.dealership.deliveryDays);
        order.lockedPaidFd = b.lastSaleLockedFd ?? 0;
        if (expediteOn(w)) order.dealershipId = b.id;
        return { ok: true };
      }
      if (availableSupplyFor(w, "trailer", "workhorse", action.trailer, false) <= 0) return { ok: false, reason: "none of those are left" };
      const price = trailerPrice(w, action.trailer) * npcDealerMult(w);
      // assets.expedite: quoted before any money moves (as a truck's).
      const early = action.expedite ? quoteFor(w, { kind: "trailer", tier: "workhorse", trailer: action.trailer, priceFd: price, dueDay: dayOf(w.t, cfg) + npcDealerDays(w) }) : null;
      if (early && "why" in early) return { ok: false, reason: early.why };
      const earlyFd = early ? early.feeFd : 0;
      if (action.pay === "usd") {
        if (earlyFd > 0 && w.ledger.balance(acct) < earlyFd) return { ok: false, reason: "not enough FD for the early delivery fee" };
        const why = payAssetUsd(w, company, price);
        if (why) return { ok: false, reason: why };
        takeSupplyFor(w, "trailer", "workhorse", action.trailer, false);
        const order = placeOrder(w, company, "workhorse", action.trailer, false, "trailer", npcDealerDays(w));
        order.lockedPaidFd = 0;
        if (expediteOn(w)) order.priceFd = price;
        if (early) expediteOrder(w, company, order.id);
        return { ok: true };
      }
      // costs.newEquipmentTax: on the new trailer; with it on, the cash covers the price and both taxes or nothing moves.
      const newTax = newEquipmentTaxFd(w, company, { tractorFd: 0, trailerFd: price });
      if (w.ledger.balance(acct) < (newEquipmentTaxLive(w) ? price + salesTaxOn(w, price) + newTax + earlyFd : price + (early ? salesTaxOn(w, price) + earlyFd : 0))) return { ok: false, reason: early ? "not enough FD for the trailer and its early delivery" : "not enough FD" };
      const ref = `buy:${company.id}:trailer:${action.trailer}`;
      const lockedPaid = w.ledger.post(w.t, acct, "sink:equipment_dealer", price, ref);
      chargeSalesTax(w, company.id, price, ref);
      chargeNewEquipmentTax(w, company, 0, price, ref);
      takeSupplyFor(w, "trailer", "workhorse", action.trailer, false);
      const order = placeOrder(w, company, "workhorse", action.trailer, false, "trailer", npcDealerDays(w));
      order.lockedPaidFd = lockedPaid;
      if (expediteOn(w)) order.priceFd = price;
      if (early) expediteOrder(w, company, order.id);
      return { ok: true };
    }

    case "swap_trailer": {
      // Assets: swaps happen at the yard, with the truck idle at the home hub.
      if (!cfg.assets.enabled) return { ok: false, reason: "trailers come with the truck" };
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      if (truck.lease !== "owned") return { ok: false, reason: "the lessor's trailer stays with its truck" };
      if (truck.status !== "idle" || truck.hub !== company.homeHub) return { ok: false, reason: "you swap trailers at the yard: the truck must be idle at your home hub" };
      const tr = trailerById(w, action.trailerId);
      if (!tr || tr.companyId !== company.id || tr.status !== "dropped" || tr.refurbUntilT !== null) return { ok: false, reason: "that trailer isn't waiting in your yard" };
      unhook(w, truck);
      hook(w, truck, tr);
      w.manualBids.delete(truck.id);
      w.metrics.onTrailerSwap();
      return { ok: true };
    }

    case "rent_trailer": {
      // Assets: the NPC lessor rents by the week at any hub; an own trailer has to be dropped at the yard first.
      if (!cfg.assets.enabled) return { ok: false, reason: "trailers come with the truck" };
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      if (truck.lease !== "owned") return { ok: false, reason: "the lessor's trailer stays with its truck" };
      if (truck.status !== "idle") return { ok: false, reason: "the truck must be idle at a hub" };
      const cur = hookedTrailer(w, truck);
      if (cur && cur.lease === "owned" && (truck.hub !== company.homeHub || company.yard === "none")) return { ok: false, reason: "your own trailer has to be dropped in your yard first" };
      if (cur && cur.lease === "rental" && cur.type === action.trailer) return { ok: false, reason: "it's already pulling a rented one of those" };
      unhook(w, truck);
      rentTrailer(w, truck, action.trailer);
      w.manualBids.delete(truck.id);
      return { ok: true };
    }

    case "refurbish_trailer": {
      if (!cfg.assets.enabled) return { ok: false, reason: "trailers come with the truck" };
      const tr = trailerById(w, action.trailerId);
      if (!tr || tr.companyId !== company.id || tr.lease !== "owned") return { ok: false, reason: "not your trailer" };
      const truck = tr.truckId ? truckById(w, tr.truckId) : null;
      if (tr.status !== "dropped" && !(truck && truck.status === "idle")) return { ok: false, reason: "the trailer must be in the yard, or behind a truck idle at a hub" };
      if (tr.refurbUntilT !== null) return { ok: false, reason: "it's in the shop" };
      if (!trailerRefurbishable(w, tr)) return { ok: false, reason: "it can't be refurbished anymore: wear it out or scrap it" };
      if (trailerCondition(w, tr) > cfg.assets.trailer.refurbMaxCondition) return { ok: false, reason: "it isn't worn enough to refurbish" };
      const refurbSave = peekDiscount(w, company, cfg.assets.trailer.refurbFd[tr.type]); // a staking lock's discount (staking.ts)
      const cost = locksOn(w) ? cfg.assets.trailer.refurbFd[tr.type] - refurbSave : cfg.assets.trailer.refurbFd[tr.type] * (1 - stakeDiscount(w, company));
      if (w.ledger.balance(acct) < cost) return { ok: false, reason: "not enough FD" };
      noteDiscount(w, company, refurbSave);
      company.operating.costFd += serviceBill(w, company, truck ? truck.hub : company.homeHub, cost, "rebuild", `refurb:${tr.id}`);
      tr.milesSinceRefurb = 0;
      tr.refurbs++;
      const until = w.t + cfg.assets.trailer.refurbDays * cfg.time.gameMinutesPerDay;
      if (truck) {
        truck.status = "repair";
        truck.repairUntilT = Math.max(truck.repairUntilT ?? 0, until);
        syncTrailer(w, truck);
      } else tr.refurbUntilT = until;
      w.metrics.onRefurb();
      return { ok: true };
    }

    case "scrap_truck": {
      if (!cfg.assets.enabled) return { ok: false, reason: "trucks are rebuilt, not scrapped" };
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      if (truck.lease !== "owned" || leasedOut(truck)) return { ok: false, reason: "only trucks you own can be scrapped" };
      if (truck.status !== "idle" && truck.status !== "parked") return { ok: false, reason: "the truck must be idle or parked at a hub" };
      const held = loanHoldBlock(w, company.id, truck); // equipmentFinance.lenderHoldsTruck
      if (held) return { ok: false, reason: held };
      scrapOwnedTractor(w, company, truck);
      return { ok: true };
    }

    case "scrap_trailer": {
      if (!cfg.assets.enabled) return { ok: false, reason: "trailers come with the truck" };
      const tr = trailerById(w, action.trailerId);
      if (!tr || tr.companyId !== company.id || tr.lease !== "owned") return { ok: false, reason: "not your trailer" };
      if (tr.status !== "dropped") return { ok: false, reason: "the trailer must be in the yard" };
      scrapTrailer(w, tr, true);
      return { ok: true };
    }

    case "list_trailer": {
      if (!cfg.assets.enabled) return { ok: false, reason: "trailers come with the truck" };
      const tr = trailerById(w, action.trailerId);
      if (!tr) return { ok: false, reason: "no such trailer" };
      const listing = listTrailer(w, company.id, tr, action.askFd, action.floorFd, action.stepFd);
      return typeof listing === "string" ? { ok: false, reason: listing } : { ok: true };
    }

    case "rebuild_truck": {
      // §Assets — wear and rebuild: costs FD, restores condition, never destroys the asset.
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      if (truck.lease !== "owned") return { ok: false, reason: "the lessor maintains the trucks it leases out" };
      if (leasedOut(truck)) return { ok: false, reason: "only its owner can rebuild a leased truck" };
      if (truck.status !== "idle") return { ok: false, reason: "the truck must be idle at a hub" };
      if (condition(cfg, truck) > cfg.wear.rebuildMaxCondition) return { ok: false, reason: "it isn't worn enough to rebuild" };
      if (!rebuildable(cfg, truck)) return { ok: false, reason: "it can't be rebuilt anymore: wear it out, sell it, or scrap it" };
      const rebuildSave = peekDiscount(w, company, rebuildCost(cfg, truck)); // a staking lock's discount (staking.ts)
      const cost = locksOn(w) ? rebuildCost(cfg, truck) - rebuildSave : rebuildCost(cfg, truck) * (1 - stakeDiscount(w, company)); // locked FD earns its discount (staking.ts)
      if (w.ledger.balance(acct) < cost) return { ok: false, reason: "not enough FD" };
      noteDiscount(w, company, rebuildSave);
      company.operating.costFd += serviceBill(w, company, truck.hub, cost, "rebuild", `rebuild:${truck.id}`); // the hub's shop, or the NPC shop
      truck.status = "repair";
      truck.repairUntilT = w.t + cfg.wear.rebuildDays * cfg.time.gameMinutesPerDay;
      truck.milesSinceRebuild = 0;
      truck.rebuilds++;
      w.metrics.onRebuild();
      return { ok: true };
    }

    case "park_truck": {
      // Deregister an idle owned truck: it stops running and stops counting toward fleet overhead.
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      if (truck.lease !== "owned") return { ok: false, reason: "the lessor's truck can't be parked" };
      if (truck.status !== "idle") return { ok: false, reason: "the truck must be idle at a hub" };
      // Parking doesn't restart the idle-fee clock: the truck is still unused.
      truck.status = "parked";
      return { ok: true };
    }

    case "unpark_truck": {
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      if (truck.status !== "parked") return { ok: false, reason: "the truck isn't parked" };
      const full = unparkBlock(w, company); // company.engineLimits (off: none)
      if (full) return { ok: false, reason: full };
      truck.status = "idle";
      truck.idleRounds = 0;
      if (cfg.assets.enabled && truck.trailerId === 0) fitTrailer(w, truck, truck.trailer); // it sold without a rental: a spare or a new rental
      return { ok: true };
    }

    case "list_truck": {
      const truck = truckById(w, action.truckId);
      if (!truck) return { ok: false, reason: "no such truck" };
      const only = onlyTruckBlock(w, company, truck, "sell"); // company.engineLimits (off: none)
      if (only) return { ok: false, reason: only };
      // equipmentFinance.lenderHoldsTruck: the floor covers the truck's loans. A truck that isn't the company's own goes to
      // listTruck's refusal as before.
      const floorHeld = truck.companyId === company.id && (truck.lessorId === 0 || truck.lessorId === company.id) ? loanFloorBlock(w, company.id, truck, action.floorFd) : null;
      if (floorHeld) return { ok: false, reason: floorHeld };
      const listing = listTruck(w, company.id, truck, action.askFd, action.floorFd, action.stepFd);
      return typeof listing === "string" ? { ok: false, reason: listing } : { ok: true };
    }

    case "withdraw_listing":
      return result(withdrawListing(w, company.id, action.listingId));

    case "buy_listing": {
      if (inCloseWindow(w)) return LOCKED;
      const l = w.listings[action.listingId - 1];
      // A free starter's lease deposit counts toward the truck that replaces it, but moves only once nothing will refuse
      // the purchase (QA's Dealer replay: "on a trip" refused it after the deposit had been released).
      const credit = l && l.status === "open" && !l.trailerId ? depositCredit(w, company) : 0;
      // The lender reads the listed truck's age and miles (equipmentFinance.purchase.collateral).
      const col = l && l.truckId > 0 ? collateralOf(w, w.trucks[l.truckId - 1]!) : undefined;
      // What the listing sells is worth, for equipmentFinance.purchase.loanOnValue: the tractor, and its own trailer when it goes with it.
      const worth = action.finance && l && l.truckId > 0 ? truckValue(w, w.trucks[l.truckId - 1]!) : undefined;
      if (action.finance) {
        if (!l || l.status !== "open" || l.trailerId) return { ok: false, reason: "no such truck listing" };
        const why = financeBlock(w, company, l.askFd, credit, col, undefined, worth);
        if (why) return { ok: false, reason: why };
      }
      // Every check comes before anything moves, the deposit and the loan counted as they will land.
      const landsFd = credit + (action.finance ? loanLandsFd(w, company, l!.askFd, col, undefined, worth) : 0);
      const block = listingBlock(w, company.id, action.listingId, landsFd);
      if (block) return { ok: false, reason: block };
      if (credit > 0) releaseDepositFor(w, company);
      if (!action.finance) return result(buyListing(w, company.id, action.listingId));
      // On a purchase loan: a used truck (not a trailer alone), secured by itself once it's bought.
      if (!l || l.status !== "open" || l.trailerId) return { ok: false, reason: "no such truck listing" };
      const freeBefore = w.ledger.free(acct); // for equipmentFinance.purchase.loanKeepsLock
      const loan = financePurchase(w, company, l.askFd, col, undefined, worth);
      if (typeof loan === "string") return { ok: false, reason: loan };
      const why = buyListing(w, company.id, action.listingId, freeBefore, loan.originalFd);
      if (why) {
        // Undoes the loan if the sale refuses after its checks passed. No order reaches it today: every check runs before the loan lands.
        cancelPurchaseLoan(w, loan);
        return { ok: false, reason: why };
      }
      loan.truckId = l.truckId;
      return { ok: true };
    }

    case "deposit_finance":
      return result(deposit(w, company.id, action.amountFd));

    case "withdraw_finance":
      return result(withdraw(w, company.id, action.amountFd));

    case "borrow": {
      const truck = truckById(w, action.truckId);
      if (!truck) return { ok: false, reason: "no such truck" };
      return result(borrow(w, company.id, truck, action.amountFd));
    }

    case "repay_loan":
      return result(repayLoan(w, company.id, action.loanId));

    case "cure_loan":
      return result(cureLoan(w, company, action.loanId));

    case "pay_off_loan":
      return result(payOffLoan(w, company, action.loanId));

    case "place_bid": {
      const truck = truckById(w, action.truckId);
      const load = w.loads.get(action.loadId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      // Delivery windows (batch 2): a truck on a job may bid for the load after it, one ahead, never two.
      const ahead = windowsOn(w) && truck.status !== "idle" && AHEAD_STATUSES.has(truck.status);
      if (truck.status !== "idle" && !ahead) return { ok: false, reason: "the truck must be idle at a hub" };
      if (truck.nextLoadId !== undefined) return { ok: false, reason: "this truck already has its next load booked: release it first" }; // ahead, or rule H's hold
      if (!crewed(truck)) return { ok: false, reason: "the truck has no driver" };
      if (company.authority.status !== "active") return { ok: false, reason: "your authority is suspended" };
      if (!load || load.status !== "open") return { ok: false, reason: "that load is no longer on the board" };
      if (load.equipment !== truck.trailer) return { ok: false, reason: `this needs a ${load.equipment} trailer` };
      if (load.brokerId === company.id || load.doubleBroker?.companyId === company.id) return { ok: false, reason: "you posted that load" };
      if (load.releasedBy?.includes(company.id)) return { ok: false, reason: "you released that load: it's another carrier's now" }; // the red team's finding 1
      const blocked = vettingBlock(w, company, load);
      if (blocked) return { ok: false, reason: `you don't pass the poster's vetting: ${blocked}` };
      if (load.hot > 0 && !canMakeHot(company, truck)) return { ok: false, reason: "a hot load needs a team" };
      const home = homeBlock(w, company, truck, load); // the director's rules H and C
      if (home) return { ok: false, reason: home };
      // leverage.localHoldHandBids: in the last round of a locals-first hold, the bid is filed for the opening clearing, where
      // manualRoundBids checks mayTake again (a local who takes it first wins it).
      if (!mayTake(w, company, load) && !filesForOpening(w, company, load)) return { ok: false, reason: load.tenderedTo ? "that load is tendered to another carrier" : "the shipper is letting local carriers go first this round" };
      // Delivery windows: whether the truck can make it, from where it will be free.
      const reach = bookAheadReach(w, truck, load);
      if (reach && !reach.ok) return { ok: false, reason: reachRefusal(w, load, reach) };
      const fromPlace = reach ? reach.freePlace : truck.place;
      // board.bidReachFromTown: one reach with Book now, from the truck's own town to the pickup; off, market to market.
      const bidReach = cfg.board.bidReachFromTown ? emptyMiles(w, company, fromPlace, load.originPlace) : hubMiles(w, reach ? w.net.places[fromPlace]!.market : truck.hub, load.origin);
      const handMi = handReachMi(w, company, truck); // with the limits on, as far as the dispatcher may
      if (bidReach > handMi) return { ok: false, reason: `it's more than ${reachWords(handMi)} empty miles to the pickup` };
      if (!(action.rate > 0)) return { ok: false, reason: "bid a rate per mile above zero" };
      const below = handBidFloorBlock(w, company, load, action.rate); // board.handBidFloor
      if (below) return { ok: false, reason: below };
      if (cfg.board.refuseOverCeiling && action.rate > load.ceiling + 1e-9) return { ok: false, reason: `it's above the ceiling of ${load.ceiling.toFixed(2)}/mi` }; // R17
      const own = ownLoadBlock(w, company, load, action.rate); // brokerage.ownCarrierFloor: first, so a load whose limit is under the floor gets one answer at any rate
      if (own) return { ok: false, reason: own };
      const most = clearsAt(w, load, company.id, action.rate); // brokerage.tenderWalk: on its own brokerage's load
      if (most < action.rate - 1e-9) return { ok: false, reason: `your own brokerage's load pays you at most ${(Math.floor(most * 100 + 1e-6) / 100).toFixed(2)}/mi` };
      w.manualBids.set(truck.id, { loadId: load.id, rate: action.rate });
      company.firstHandBidDay ??= dayOf(w.t, cfg); // the owner's first call on the board (freeEntry.firstBidByHand)
      return { ok: true };
    }

    case "cancel_bid": {
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      w.manualBids.delete(action.truckId);
      return { ok: true };
    }

    // Delivery windows (batch 2): drop a load booked ahead, with the cancel claim (windows.ts releaseLoad).
    case "release_load": {
      const load = w.loads.get(action.loadId);
      if (!windowsOn(w) || !load) return { ok: false, reason: "only a load booked ahead can be released" };
      return result(releaseLoad(w, company, load));
    }

    // Delivery windows, batch 4: keep a load booked ahead after a breakdown's ask (windows.ts afterBreakdown).
    case "keep_load": {
      const load = w.loads.get(action.loadId);
      if (!windowsOn(w) || !load) return { ok: false, reason: "nothing to keep: no breakdown has asked about that load" };
      return result(keepLoad(w, company, load));
    }

    case "reposition_truck": {
      const truck = truckById(w, action.truckId);
      if (!truck || truck.companyId !== company.id) return { ok: false, reason: "not your truck" };
      const shutTo = closedHubRefusal(w, action.hubId); // freight.openMap: no truck runs empty to a closed hub
      if (shutTo) return { ok: false, reason: shutTo };
      // labor.turnWhileEmpty: a truck running empty turns for the new hub now, from where it is (trips.ts turnTruck).
      if (truck.status === "repositioning" && cfg.labor.turnWhileEmpty) {
        const to = w.net.hubs.findIndex((h) => h.id === action.hubId);
        if (to < 0) return { ok: false, reason: "unknown hub" };
        if (to === truck.targetHub) return { ok: false, reason: "the truck is already headed there" };
        if (!crewed(truck)) return { ok: false, reason: "the truck has no driver" };
        carryNoLoadClock(w, truck); // the idle clock runs on over the owner's empty move, as over the dispatcher's
        turnTruck(w, truck, to);
        return { ok: true };
      }
      if (truck.status !== "idle") return { ok: false, reason: "the truck must be idle at a hub" };
      const hub = w.net.hubs.findIndex((h) => h.id === action.hubId);
      if (hub < 0) return { ok: false, reason: "unknown hub" };
      if (hub === truck.hub) return { ok: false, reason: "the truck is already there" };
      if (!crewed(truck)) return { ok: false, reason: "the truck has no driver" };
      carryNoLoadClock(w, truck); // the idle clock runs on over the owner's empty move, as over the dispatcher's (board.ts moveEmpty)
      truck.status = "repositioning";
      truck.targetHub = hub;
      truck.targetPlace = placeOfHub(hub);
      truck.remainingMi = placeLegMiles(w, truck.place, truck.targetPlace);
      truck.idleRounds = 0;
      w.manualBids.delete(truck.id);
      return { ok: true };
    }

    case "lease_truck":
      // Free entry: an extra NPC lease, no capital down (see capacity.ts).
      return result(leaseTruck(w, company, action.trailer));

    case "return_lease": {
      const truck = truckById(w, action.truckId);
      if (!truck) return { ok: false, reason: "no such truck" };
      // A player lessor's tractor goes back to its owner; an NPC extra lease to the NPC lessor.
      if (leasedOut(truck)) return truck.companyId === company.id ? result(endPlayerLease(w, truck)) : { ok: false, reason: "not a truck you lease" };
      return result(returnLease(w, company, truck));
    }

    case "buy_fd":
      return result(buyFd(w, company, action.usd));

    case "bid_auction":
      return result(bidAuction(w, company, action.usd));

    case "post_bounty":
      return result(postBounty(w, company, action.targetId, action.fd));

    case "buy_logbook_boost":
      return result(buyLogbookBoost(w, company, action.milestone));

    case "cancel_withdrawal":
      return result(cancelWithdrawal(w, company));

    case "sell_fd":
      return result(sellFd(w, company, action.fd));

    case "pay_fee":
      return result(action.pro === true ? payWithPro(w, company, action.in, action.file === true, action.prepayWeeks) : payFee(w, company, action.in, action.file === true, action.prepayWeeks));

    case "set_pro":
      return result(setProTest(w, company, action.on));

    case "set_fee_from_cash":
      return result(setFeeFromCash(w, company, action.on));

    case "stake_fd":
      return result(stakeFd(w, company, action.fd, action.months, action.roll ?? false));

    case "unstake_fd":
      return result(unstakeFd(w, company, action.fd, action.instant, action.breakLocks ?? false));

    case "deposit_pool":
      return result(depositPool(w, action.line, company.id, action.amountFd));

    case "withdraw_pool":
      return result(withdrawPool(w, action.line, company.id, action.amountFd));

    case "buy_item":
      return result(buyItem(w, company, action.item, action.pay, action.truckId));

    case "buy_business":
      return result(action.kind === "truckStop" ? buyTruckStop(w, company, action.siteId, action.pay) : buyBusiness(w, company, action.kind, action.hubId, action.pay));

    case "set_shop_markup":
      return result(setShopMarkup(w, company, action.businessId, action.markup));

    case "set_parking_price":
      return result(setParkingPrice(w, company, action.businessId, action.fd));

    case "add_parking":
      return result(addParking(w, company, action.businessId));

    case "set_pay_terms": {
      const shut = payTermsBlock(w, company, action.terms); // company.engineLimits (off: none)
      if (shut) return { ok: false, reason: shut };
      // The contract (token.payment.factoring.contract) can't be left early: while one runs, "factor" renews it at its
      // end and "net" or "quick" lets it lapse into them then.
      if (contractOn(w) && company.factoring) {
        setContractTerms(company, action.terms);
        return result(null);
      }
      // Factoring is a contract: choosing it signs one (stake and all); leaving it before the term forfeits the stake.
      if (action.terms === "factor") return result(company.factoring ? null : signFactoring(w, company));
      if (company.factoring) endFactoring(w, company, dayOf(w.t, cfg) < company.factoring.until);
      company.payTerms = action.terms;
      return result(null);
    }

    case "claim_airdrop_now":
      return result(claimAirdropNow(w, company));

    case "offer_fd":
      return result(offerFd(w, company.id, action.amountFd, action.minPriceUsd));

    case "buy_facility": {
      // Any company can add the shipper role by owning facilities (§Roles).
      if (inCloseWindow(w)) return LOCKED;
      const closed = layerBlock(w, "businesses"); // the unlock ladder (ladder.ts)
      if (closed) return { ok: false, reason: closed };
      const hub = w.net.hubs.findIndex((h) => h.id === action.hubId);
      if (hub < 0) return { ok: false, reason: "unknown hub" };
      const shut = closedHubRefusal(w, action.hubId); // freight.openMap: nothing is bought at a closed hub
      if (shut) return { ok: false, reason: shut };
      if (w.facilitySupply[action.facility] <= 0) return { ok: false, reason: "none of those are left" };
      if (facilitiesOf(w, company.id).length >= facilityCap(w, company)) return { ok: false, reason: "the company is at its facility limit" };
      const price = cfg.facilities.types[action.facility].priceFd;
      let lockedPaid = 0;
      if (action.pay === "usd") {
        // The farming season's dollar window (token.catalogue.usdWindow.assets): every dollar held for the launch pool.
        const why = payAssetUsd(w, company, price);
        if (why) return { ok: false, reason: why };
      } else {
        if (w.ledger.balance(acct) < price) return { ok: false, reason: "not enough FD" };
        // company.engineLimits: the cash covers the price and its sales tax, as posted.
        if (engineLimitsOn(w, company) && w.ledger.balance(acct) < postedFd(price, salesTaxOn(w, price))) return { ok: false, reason: "not enough FD for the facility and its sales tax" };
        lockedPaid = w.ledger.post(w.t, acct, "sink:facility_dealer", price, `facility:${company.id}:${action.facility}`);
        chargeSalesTax(w, company.id, price, `facility:${company.id}:${action.facility}`);
      }
      w.facilitySupply[action.facility]--;
      w.facilities.push({
        id: w.facilities.length + 1,
        type: action.facility,
        lockedBasisFd: lockedPaid,
        ownerId: company.id,
        hub,
        equipment: facilityEquipment(w, action.facility, hub),
        boughtDay: dayOf(w.t, cfg),
        netFd: 0,
      });
      return { ok: true };
    }

    default:
      return { ok: false, reason: "unknown action" };
  }
}

/**
 * Delivery windows (batch 2): canMake's answer for a booking by hand when it applies (windows on, and a busy truck or a
 * windowed load), else null: today's rules alone.
 */
function bookAheadReach(w: World, truck: Truck, load: Load): Reach | null {
  if (!windowsOn(w) || (truck.status === "idle" && load.latestPickupT === undefined)) return null;
  return canMake(w, truck, load);
}
