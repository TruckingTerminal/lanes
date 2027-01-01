import { leaseTakeNeed, leaseTakeTap } from "../../leaseui.js";
import { TwoTap } from "../SitsUI.js";
import type { ComponentChildren, JSX } from "preact";
import type { Equipment, TractorTier } from "@lanes/config";
import {
  assetPriceUsd,
  bestSource,
  companyAccount,
  purchaseTerms,
  collateralOf,
  NEW_TRUCK,
  type Collateral,
  lenderHoldsOn,
  lotSpec,
  tokenLive,
  condition,
  dealershipsOpen,
  hasStock,
  npcBackstop,
  openLeaseOffers,
  openListings,
  ordersOf,
  ownedTrailers,
  trailerCap,
  trailerCondition,
  tractorOrdersOf,
  trailerOrdersOf,
  trailerValue,
  yardTrailers,
  type Source,
  lotDeliveryDays,
  type LeaseOffer,
  type Listing,
  type Truck,
  type TruckSpec,
  availableSupply,
  deliveryDays,
} from "@lanes/engine";
import { fd, fdDown, fdFull, fdUp, pct, shortDate, TIER_NAME, TRAILER_NAME, plural } from "../../format.js";
import { act, me, myTrucks, order, S, toast, truckNo } from "../../state.js";
import { FIXES } from "../../copy-fixes.js";
import { iuliiaSay } from "../../iuliia.js";
import { DEALER } from "../../copy.js";
import { PENDING_RULES } from "../../copy-pending-rules.js";
import { buyPlan, lentWords, lotAsk, newPartsFor, plainAsk, rigHeld, rigLeft as inStock, rigSource, saleFor, saleOf, saleOfListing, taxLines, trailerBuy, type Sale } from "../../finance.js";
import { useEffect, useRef, useState } from "preact/hooks";
import { hubMiles, placeMiles, placeOfHub, type Action, type Company, type NewParts, type World } from "@lanes/engine";
import { Btn, Kv, Num } from "../bits.js";
import { Fig } from "../Explain.js";
import { confirmAct } from "../Confirm.js";
import { help } from "../../helplines.js";
import { SHUT } from "../../help/office.js";
import { assetUsdShut } from "../../usdroom.js";
import { buyRisks, capRefusal, cureBinds } from "../../ruleslines.js";
import { newTruck, trailer as trailerLines, usedTruck, type Lines } from "../../confirmspecs.js";
import { dealerUsed, inFirstMonth, leasedNo, leaseOnRun, listingWhy, nextWeeklyCheckDay, truckPlace, type ShownTruck } from "../../figures.js";
import { PENDING } from "../../copy-pending.js";
import { fleetCaps } from "../../figures.js";
import { CAPS, DOOR } from "../../copy.js";
import { expediteOn, listingBlock } from "@lanes/engine";
import { partsBeforeOrder, expediteLines, waitSentence } from "../../expediteui.js";
import { youngRatesLine } from "../../hubcard.js";
import { LOT } from "../../copy-lot.js";
import { dropWhen, feeLimit, feeLimitWhy, feeShutWhy, isFeeLimit, LOT_VIEW, lotOn, lotRows, type LotRow, type LotSort } from "../../lotview.js";
import { openFiling } from "../FdSale.js";

export const TIERS: TractorTier[] = ["workhorse", "highwayPro", "flagship"];
export const TYPES: Equipment[] = ["van", "reefer", "flatbed"];

function sourceLabel(src: Source): string {
  const w = S.game!.w;
  if (!src.dealershipId) return `the dealer${npcBackstop(w) ? " (pricier and slower)" : ""}`;
  const b = w.businesses[src.dealershipId - 1]!;
  const owner = w.companies[b.ownerId - 1];
  return `${owner?.name ?? "a player"}'s dealership in ${w.net.hubs[b.hub]?.name ?? "?"}`;
}

/** The Dealer's floors: the used lot, other companies' listings, new rigs, and leases (the lessor's and other carriers'). */
export type Floor = "lot" | "listing" | "new" | "lease";

/**
 * One truck on the Dealer's floor. `id` is its row id on the page (figures.ts ShownTruck.open for the trucks Money can aim
 * at), so "See it" from Money or the first-truck card lands on it. `shown` prices Money's goal for it (nexttruck.ts).
 */
export interface FloorItem {
  id: string;
  floor: Floor;
  kind: "lot" | "listing" | "new" | "lessor" | "offer";
  eq: Equipment;
  tier: TractorTier;
  grey: boolean;
  name: string;
  /** Where it is or who sells it, one short line. */
  sub: string;
  /** The large figure: the price, the lease's deposit, or another carrier's weekly rent. */
  price: number;
  spec: TruckSpec;
  shown: ShownTruck | null;
  /** What stops a purchase before cash is counted (the lot empty, the factory out, a cap or the yard), in the rules' words. */
  block: string | null;
  listing?: { l: Listing; t: Truck };
  offer?: LeaseOffer;
  /** With the fees on: the listing's falling price (lotview.ts). */
  lot?: LotRow;
}

/** The fleet's caps and the trailer room as the buy buttons read them (R7: a cap that binds disables an order with its words). */
export function buyRoom(w: World, c: Company): { capWhy: string | null; feeWhy: string | null; leaseFeeWhy: string | null; roomWhy: string | null; trailerRoom: number; rigRoom: number; onLease: boolean } {
  const fleet = myTrucks();
  const onLease = fleet.some((t) => t.lease === "npc");
  const ownTrailers = ownedTrailers(w, c).length + trailerOrdersOf(w, c.id).length;
  // Without a yard there's nowhere to keep a spare: only as many trailers as tractors.
  const tractors = fleet.filter((t) => t.lease !== "npc").length + ordersOf(w, c.id).filter((o) => o.kind !== "trailer").length;
  const trailerRoom = c.yard === "none" ? Math.min(trailerCap(w, c), tractors) - ownTrailers : trailerCap(w, c) - ownTrailers;
  // A rig brings its own tractor, so only the company's trailer cap limits it (actions.ts buy_asset); the "no more
  // trailers than tractors" rule without a yard is for a trailer bought alone (QA's Finance replay: the first rig was blocked).
  const rigRoom = trailerCap(w, c) - ownTrailers;
  const caps = fleetCaps(w, c);
  // token.fees: the limit before filing authority, in its own words where it binds first. A truck bought to replace the
  // lessor's adds none; one leased adds one whatever the company runs.
  // A fee unpaid shuts them all first, in the words a refused press would get (feeview.ts feeRefusal).
  const shut = feeShutWhy(w, c);
  const leaseFeeWhy = shut ?? feeLimitWhy(w, c, caps.cap);
  const feeWhy = shut ?? (onLease ? null : leaseFeeWhy);
  // A truck that replaces the lessor's adds none, and only one replacement can be on order (actions.ts buy_asset).
  const capWhy = feeWhy ?? (onLease ? (tractorOrdersOf(w, c.id).some((o) => o.replaceNpcLease) ? DEALER.whyReplacing : null) : caps.running + 1 > caps.cap ? (caps.binding.kind === "yard" ? DOOR.yardFull(caps.cap, caps.running + 1) : DOOR.capFull(CAPS.binding[caps.binding.kind](caps.cap), caps.running + 1)) : null);
  const roomWhy = rigRoom <= 0 ? DOOR.yardTrailer(trailerCap(w, c), ownTrailers + 1) : null;
  return { capWhy, feeWhy, leaseFeeWhy, roomWhy, trailerRoom, rigRoom, onLease };
}

const nameOf = (tier: TractorTier, tr: Equipment) => `${TIER_NAME[tier]} + ${TRAILER_NAME[tr]}`;

/** Every truck the Dealer shows, by floor, in the order each list showed them before. */
export function floorItems(w: World, c: Company): Record<Floor, FloorItem[]> {
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const room = buyRoom(w, c);
  const onLease = room.onLease;
  const out: Record<Floor, FloorItem[]> = { lot: [], listing: [], new: [], lease: [] };
  if (w.cfg.assets.enabled && w.cfg.usedMarket.npcLot.enabled) {
    for (const tr of TYPES) {
      const u = lotSpec(w, tr);
      const spec: TruckSpec = { tier: "workhorse", trailer: tr, lease: "owned", odometer: u.odometer, milesSinceRebuild: u.milesSinceRebuild, rebuilds: u.rebuilds };
      const price = lotAsk(w, c, tr);
      const arrives = today + lotDeliveryDays(w, onLease);
      out.lot.push({
        id: `lot-${tr}`,
        floor: "lot",
        kind: "lot",
        eq: tr,
        tier: "workhorse",
        grey: true,
        name: nameOf("workhorse", tr),
        sub: `Used lot · ${w.usedLot.stock} this week`,
        price,
        spec,
        shown: w.usedLot.stock > 0 ? { route: "lot", spec, place: null, arrivesDay: arrives, price, col: collateralOf(w, u), open: `lot-${tr}` } : null,
        block: w.usedLot.stock < 1 ? DEALER.whyLotEmpty : room.capWhy ?? room.roomWhy,
      });
    }
  }
  // With the fees on, the lot's every truck with its falling price, in the order chosen (lotview.ts); else the Dealer's list.
  const lot = lotOn(w) ? lotRows(w, c) : null;
  const used = lot ? lot.map((r) => ({ l: w.listings[r.listingId - 1]!, t: r.truck, r })) : dealerUsed(w, c).map((x) => ({ ...x, r: undefined }));
  for (const { l, t, r } of used) {
    const seller = l.sellerId === 0 ? null : w.companies[l.sellerId - 1]?.name;
    const why = listingBlock(w, c.id, l.id, Infinity);
    out.listing.push({
      id: `used-${l.id}`,
      floor: "listing",
      kind: "listing",
      eq: t.trailer,
      tier: t.tier,
      grey: true,
      name: nameOf(t.tier, t.trailer),
      sub: `${truckPlace(w, t.place)}${seller ? ` · ${seller}` : " · repo"}`,
      price: l.askFd,
      spec: { ...t, lease: "owned" },
      shown: { route: "listing", spec: { ...t, lease: "owned" }, place: t.place, arrivesDay: today, price: l.askFd, col: collateralOf(w, t), open: `used-${l.id}`, sale: saleOfListing(w, l) },
      block: isFeeLimit(w, c, why) && room.feeWhy ? room.feeWhy : listingWhy(w, c, why),
      listing: { l, t },
      ...(r ? { lot: r } : {}),
    });
  }
  for (const tier of TIERS)
    for (const tr of TYPES) {
      const spec: TruckSpec = { tier, trailer: tr, lease: "owned", odometer: 0, milesSinceRebuild: 0, rebuilds: 0 };
      const id = `new-${tier}-${tr}`;
      if (w.cfg.assets.enabled) {
        const rig = rigSource(w, c, "rig", tier, tr);
        out.new.push({ id, floor: "new", kind: "new", eq: tr, tier, grey: false, name: nameOf(tier, tr), sub: `New · from ${sourceLabel(rig)}`, price: rig.price, spec, shown: { route: "new", spec, place: null, arrivesDay: today + rig.days, price: rig.price, col: NEW_TRUCK, open: id, sale: saleOf(w, rig, "rig", tier, tr) }, block: supplyWhy(w, c, rig, "rig", tier, tr) ?? room.capWhy ?? room.roomWhy });
      } else {
        // Assets off: the dealer's one price and the month's supply.
        const price = plainAsk(w, c, tier, tr);
        const left = availableSupply(w, tier, tr, !myTrucks().some((t) => t.lease === "owned") && ordersOf(w, c.id).length === 0);
        out.new.push({ id, floor: "new", kind: "new", eq: tr, tier, grey: false, name: nameOf(tier, tr), sub: `New · ${left} left · ${deliveryDays(w)} days to deliver`, price, spec, shown: null, block: left > 0 ? room.feeWhy : availableSupply(w, tier, tr, true) > 0 ? DEALER.whySupplyHeld : DEALER.whySupply });
      }
    }
  for (const tr of TYPES) {
    out.lease.push({ id: `lease-${tr}`, floor: "lease", kind: "lessor", eq: tr, tier: "workhorse", grey: false, name: nameOf("workhorse", tr), sub: `The lessor · ${w.lessor.fleet - w.lessor.out} free`, price: 0, spec: { tier: "workhorse", trailer: tr, lease: "lessor", odometer: 0, milesSinceRebuild: 0 }, shown: null, block: null });
  }
  for (const o of openLeaseOffers(w).filter((x) => x.lessorId !== c.id).sort((a, b) => a.weeklyFd - b.weeklyFd).slice(0, 8)) {
    const t = w.trucks[o.truckId - 1]!;
    out.lease.push({ id: `offer-${o.id}`, floor: "lease", kind: "offer", eq: t.trailer, tier: t.tier, grey: true, name: `${TIER_NAME[t.tier]} tractor`, sub: `${truckPlace(w, t.place)} · ${w.companies[o.lessorId - 1]?.name ?? "?"}`, price: o.weeklyFd, spec: t, shown: null, block: null, offer: o });
  }
  return out;
}

/** The parts of a truck bought for the floor: what the Buy control takes for each kind (the lines, the action, the words). */
export function BuyItem({ it, mode, onMode }: { it: FloorItem; mode: PayMode | null; onMode: (m: PayMode) => void }): JSX.Element | null {
  const w = S.game!.w;
  const c = me();
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const { onLease, capWhy, roomWhy, trailerRoom } = buyRoom(w, c);
  if (it.kind === "lot") {
    const tr = it.eq;
    const days = lotDeliveryDays(w, onLease);
    return (
      <Buy
        what={`Workhorse + ${TRAILER_NAME[tr]}`}
        // Client batch 7 (QA): an order, said as one, with "(replaces your lease)" as the new rigs' buttons carry it.
        verb={PENDING.orderVerb}
        label={PENDING.lotButton(onLease)}
        price={it.price}
        replacing={onLease}
        block={it.block}
        action={{ type: "buy_asset", tier: "workhorse", trailer: tr, replaceNpcLease: onLease, used: true }}
        // Client batch 6 (QA): the engine's own lot wait for this buyer (dealerships.ts lotDeliveryDays): the NPC
        // dealer's queue for a starter replacing its lease, the lot's own days for a rig that adds to a fleet.
        when={DEALER.arrives(shortDate(today + days))}
        ordered={days > 0}
        lines={orderLines(usedTruck(w, c, { ...lotSpec(w, tr), tier: "workhorse", trailer: tr, lease: "owned" }), shortDate(today + days), onLease, w.cfg.assets.swapAtNextIdle, onLease ? leasedNo(w, c) : null)}
        truck={collateralOf(w, lotSpec(w, tr))}
        ok={PENDING.lotOrdered(days)}
        mode={mode}
        onMode={onMode}
      />
    );
  }
  if (it.kind === "listing" && it.listing) {
    const { l, t } = it.listing;
    const run = leaseOnRun(w, c);
    return (
      // The same loan and deposit rules as the lot (QA's Dealer replay); the engine's own checks, cash aside, name any block.
      // With the fees on, its falling price above the button (LotCard).
      <>
        {it.lot ? <LotCard r={it.lot} /> : null}
        <Buy
          what={it.name}
          label={run ? PENDING.buyWhenIdleLabel : "Buy today"}
          price={l.askFd}
          replacing={onLease}
          block={it.block}
          action={{ type: "buy_listing", listingId: l.id }}
          // Client batch 7b: while the leased truck isn't idle, the listing isn't ready today either.
          when={run ? PENDING.readyWhenIdle(run.no) : DEALER.deliversToday}
          lines={usedTruck(w, c, t, t.hub, t.place)}
          truck={collateralOf(w, t)}
          ok="Bought. It's yours, waiting right where it is."
          mode={mode}
          onMode={onMode}
        />
      </>
    );
  }
  if (it.kind !== "new") return null;
  const { tier, eq: tr } = it;
  if (!w.cfg.assets.enabled) {
    // Assets off: one order at the dealer's price, paid in cash.
    const lead = deliveryDays(w);
    const p = buyPlan(w, c, it.price, onLease, NEW_TRUCK, newPartsFor(w, c, { type: "buy_asset", tier, trailer: tr, replaceNpcLease: onLease }, it.price));
    return (
      <div class="row buyrow">
        <Btn act="buy_asset" primary disabled={!(p.cashOk && it.block === null)} help="shop.order" shut={it.block ?? SHUT.cash} onClick={(ev) => confirmAct({ verb: "Buy", item: `a ${TIER_NAME[tier]}`, costFd: p.cashNowFd, ...newTruck(w, tier, tr, lead), run: () => act({ type: "buy_asset", tier, trailer: tr, replaceNpcLease: onLease }, `Ordered. It arrives in ${plural(lead, "day")}.`) }, ev)}>
          Order{onLease ? " (replaces your lease)" : ""} · {fd(it.price)}
        </Btn>
      </div>
    );
  }
  const rig = rigSource(w, c, "rig", tier, tr);
  const rigLeft = inStock(w, c, rig, "rig", tier, tr);
  return (
    <Buy
      what={it.name}
      label={`Order the rig${onLease ? " (replaces your lease)" : ""}`}
      price={rig.price}
      replacing={onLease}
      block={it.block}
      action={{ type: "buy_asset", tier, trailer: tr, replaceNpcLease: onLease, dealershipId: rig.dealershipId || undefined }}
      when={DEALER.arrives(shortDate(today + rig.days))}
      ordered={rig.days > 0}
      lines={newTruck(w, tier, tr, rig.days)}
      truck={NEW_TRUCK}
      ok={PENDING.orderedReady(plural(rig.days, "day"))}
      mode={mode}
      onMode={onMode}
    >
      <NewRigMore tier={tier} tr={tr} rigLeft={rigLeft} blocked={capWhy !== null || roomWhy !== null} trailerRoom={trailerRoom} />
    </Buy>
  );
}

/** Why a new truck isn't there to order from this source: the factory has none left, or what is left is kept for first trucks; null when it is. */
const supplyWhy = (w: World, c: Company, src: Source, kind: "rig" | "tractor", tier: TractorTier, tr: Equipment): string | null =>
  inStock(w, c, src, kind, tier, tr) ? null : rigHeld(w, c, src, kind, tier, tr) ? DEALER.whySupplyHeld : DEALER.whySupply;

/**
 * A new rig's other ways to buy, behind one fold: the order delivered early, the dollar price in the farming season's
 * window, and the tractor alone that hooks a spare trailer.
 */
function NewRigMore({ tier, tr, rigLeft, blocked, trailerRoom }: { tier: TractorTier; tr: Equipment; rigLeft: boolean; blocked: boolean; trailerRoom: number }): JSX.Element | null {
  const w = S.game!.w;
  const c = me();
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const { onLease, capWhy, feeWhy, roomWhy } = buyRoom(w, c);
  const rig = rigSource(w, c, "rig", tier, tr);
  const tractor = rigSource(w, c, "tractor", tier, tr);
  const spares = yardTrailers(w, c).length;
  const noneWhy = supplyWhy(w, c, rig, "rig", tier, tr);
  const noneShut = noneWhy === DEALER.whySupplyHeld ? noneWhy : SHUT.noneLeft;
  const uw = w.cfg.token.catalogue.usdWindow;
  const dollarWindow = !tokenLive(w) && w.cfg.token.enabled && uw.enabled && uw.assets.enabled && !inFirstMonth(w, c);
  // Client batch 8b section D: the second button, an order delivered early, beside the NPC dealer's order.
  const parts = expediteOn(w) && !rig.dealershipId && rig.days > 0 ? partsBeforeOrder(w, c, { kind: "rig", tier, trailer: tr, priceFd: rig.price, dueDay: today + rig.days, replaceNpcLease: onLease }) : null;
  const usd = dollarWindow && !rig.dealershipId;
  const usdOver = assetUsdShut(w, c, rig.price);
  // The early order is paid in cash: the price, its taxes and the fee, after the lease deposit it replaces, as the engine takes them.
  const early = parts ? payWay(w, c, rig.price, onLease, NEW_TRUCK, noneWhy ?? (blocked ? (capWhy ?? roomWhy) : null), "cash", newPartsFor(w, c, { type: "buy_asset", tier, trailer: tr, replaceNpcLease: onLease }, rig.price), { earlyFd: parts.feeFd }) : null;
  const earlyShort = !!early && rigLeft && !blocked && early.cashWhy !== null;
  return (
    <details class="fold cockfold shopmore">
      <summary {...help("shop.moreWays")}>{SHOP.moreWays}</summary>
      {parts && early ? (
        <Btn act="buy_asset"
          sm
          disabled={!rigLeft || blocked || earlyShort}
          help="shop.expedite"
          shut={noneWhy !== null ? noneShut : capWhy ?? roomWhy ?? early.cashWhy}
          onClick={(ev) =>
            confirmAct(
              {
                verb: PENDING.orderVerb,
                item: `${TIER_NAME[tier]} + ${TRAILER_NAME[tr]}`,
                costFd: early.p.cashNowFd,
                does: [
                  ...expediteLines({ readyDay: parts.readyDay, daysSaved: parts.daysSaved, feeFd: parts.feeFd, priceFd: rig.price }, today + rig.days),
                  ...(early.p.tax + early.p.newTax.totalFd > 0.5 ? [DEALER.earlyTaxes(fdFull(early.p.tax), early.p.newTax.totalFd > 0.5 ? fdFull(early.p.newTax.totalFd) : null)] : []),
                ].join(" "),
                risk: waitSentence(w, c, parts),
                go: PENDING.expediteButton(shortDate(parts.readyDay), fdFull(parts.feeFd)),
                run: () => act({ type: "buy_asset", tier, trailer: tr, replaceNpcLease: onLease, expedite: true }, PENDING.expediteDone(shortDate(parts.readyDay))),
              },
              ev,
            )
          }
        >
          {PENDING.expediteButton(shortDate(parts.readyDay), fdFull(parts.feeFd))}
        </Btn>
      ) : null}
      {earlyShort ? <ShutLine why={early.cashWhy!} /> : null}
      {/* Client batch 8b items 26 and 64 (the director's J): on a first-truck screen the dollar price is plain text,
          never a button; elsewhere a button. */}
      {usd ? (
        !myTrucks().some((t) => t.lease === "owned") ? (
          <p class="muted small">{PENDING.orUsd(`$${assetPriceUsd(w, rig.price).toLocaleString("en-US", { maximumFractionDigits: 0 })}`)}</p>
        ) : (
          <div class="row">
            <Btn act="buy_asset" disabled={!(c.usd.wallet >= assetPriceUsd(w, rig.price) && rigLeft && trailerRoom > 0) || feeWhy !== null || usdOver !== null} help="shop.usd" shut={feeWhy ?? (noneWhy !== null ? noneShut : trailerRoom <= 0 ? SHUT.trailerRoom : usdOver ?? SHUT.cash)} onClick={() => act({ type: "buy_asset", tier, trailer: tr, replaceNpcLease: onLease, pay: "usd" }, PENDING.orderedReadyUsd(plural(rig.days, "day")))}>
              {PENDING.orUsd(`$${assetPriceUsd(w, rig.price).toLocaleString("en-US", { maximumFractionDigits: 0 })}`)}
            </Btn>
          </div>
        )
      ) : null}
      <Buy
        what={`${TIER_NAME[tier]} tractor alone${spares ? ` (${spares} spare${spares > 1 ? "s" : ""} in the yard)` : ""}`}
        price={tractor.price}
        replacing={onLease}
        block={supplyWhy(w, c, tractor, "tractor", tier, tr) ?? capWhy}
        action={{ type: "buy_asset", tier, trailer: tr, replaceNpcLease: onLease, tractorOnly: true, dealershipId: tractor.dealershipId || undefined }}
        when={DEALER.arrives(shortDate(today + tractor.days))}
        ordered={tractor.days > 0}
        lines={newTruck(w, tier, tr, tractor.days)}
        truck={NEW_TRUCK}
        ok="Tractor ordered. It'll hook up to a spare from your yard, or a rental."
      />
    </details>
  );
}

/** Another carrier's tractor for lease by the week: the weeks' rent taking it needs, and one ask before it binds. */
export function OfferAct({ o }: { o: LeaseOffer }): JSX.Element {
  const w = S.game!.w;
  // Page batch P30, item 4: the weeks' rent taking it needs in hand, beside what the company holds (leaseui.ts).
  const need = leaseTakeNeed(w, me(), o);
  const offers = [o];
  // token.fees: a tractor taken on lease counts against the limit before filing authority.
  const feeWhy = buyRoom(w, me()).leaseFeeWhy;
  return (
    <div class="stack">
      {offers.length && youngRatesLine(w) ? <p class="small">{youngRatesLine(w)}</p> : null}
      <div class="row buyrow">
        {/* Page batch P30: one ask before the lease binds the company for its term (leaseui.ts leaseTakeTap). */}
        {feeWhy ? (
          <Btn sm disabled help="shop.leaseTake" shut={feeWhy}>
            {PENDING.leaseTakeGo}
          </Btn>
        ) : need?.short === true ? (
          <Btn sm disabled help="shop.leaseTake" shut={need.line}>
            {PENDING.leaseTakeGo}
          </Btn>
        ) : (
          <TwoTap t={{ id: o.truckId }} x={leaseTakeTap(w, me(), o)} go={() => act({ type: "take_lease", offerId: o.id }, "Leased. It joins your fleet where it is, and you supply the trailer.")}>
            {(tap) => (
              <Btn act="take_lease" primary help="shop.leaseTake" onClick={tap}>
                {PENDING.leaseTakeGo}
              </Btn>
            )}
          </TwoTap>
        )}
      </div>
      {feeWhy ? <ShutLine why={feeWhy} /> : need ? <p class={need.short ? "small warn leasetake" : "small muted leasetake"}>{need.line}</p> : null}
    </div>
  );
}

/**
 * How the dealer works, the paragraphs the old lists opened with: new equipment from the factory, the dealerships and the
 * NPC dealer's premium, the tractors' life, and the used lot's rigs.
 */
export function DealerNotes(): JSX.Element {
  const w = S.game!.w;
  const lifeMi = w.cfg.assets.tractor.lifeMi;
  const life = lifeMi % 1_000_000 === 0 ? `${lifeMi === 1_000_000 ? "a million" : `${lifeMi / 1_000_000} million`} miles` : `${Math.round(lifeMi / 1000)}k miles`;
  const open = dealershipsOpen(w);
  return (
    <>
      <p class="muted small">
        New equipment comes from the factory each month. {open.length ? `You can buy it from stock at ${open.length} player dealership${open.length > 1 ? "s" : ""} and get it in ${w.cfg.businesses.kinds.dealership.deliveryDays} days. The NPC dealer is the backup. It charges ${Math.round((w.cfg.assets.factory.npcPremium - 1) * 100)}% over list price, and the wait is longer.` : "The NPC dealer sells it at list price until a player opens a dealership."} A tractor is good for {w.cfg.assets.tractor.maxRebuilds} rebuilds or {life}. After that, it runs until it's worn out, and then it goes for scrap.
      </p>
      {w.cfg.usedMarket.npcLot.enabled ? (
        <p class="muted small">
          The used lot sells worn rigs for what they're worth used. A Workhorse there has about {lotSpec(w, "van").odometer.toLocaleString("en-US")} miles on it and is about {Math.round((w.t / w.cfg.time.gameMinutesPerDay - lotSpec(w, "van").builtDay) / 365)} years old. {PENDING.lotCondition(pct(condition(w.cfg, { lease: "owned", milesSinceRebuild: lotSpec(w, "van").milesSinceRebuild })))}. The lot has {w.usedLot.stock} this week, and {PENDING.lotReadyNote}.
        </p>
      ) : null}
      {open.length ? (
        <p class="muted small">
          In stock: {open.map((b) => `${w.net.hubs[b.hub]?.name ?? "?"}: ${TIERS.filter((t) => hasStock(b, "tractor", t, "van")).length ? TIERS.map((t) => b.stock.tractor[t]).join("/") : "no tractors"} tractors, ${TYPES.map((t) => b.stock.trailer[t]).join("/")} trailers`).join(" · ")}
        </p>
      ) : null}
    </>
  );
}

/** Trailers bought alone, new from the cheapest source or used from a listing, within the room the yard gives. */
export function TrailerShop(): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const cash = w.ledger.balance(companyAccount(c.id));
  const { trailerRoom } = buyRoom(w, c);
  const usedTrailers = openListings(w).filter((l) => l.trailerId > 0 && l.sellerId !== c.id).slice(0, 8);
  return (
    <>
      <p class="muted small" id="dealer-trailers">
        You have room for {Math.max(0, trailerRoom)} more of your own. {c.yard === "none" ? "Without a yard, you can only own as many trailers as tractors." : "Spares wait in the yard, and you can swap them at your home hub."}
      </p>
      <div class="row">
        {TYPES.map((tr) => {
          const src = bestSource(w, c.id, "trailer", "workhorse", tr);
          const left = src.dealershipId ? true : w.supply.trailer[tr] > 0;
          const buy = trailerBuy(w, c, src, tr, DEALER.tax); // costs.newEquipmentTax: the cash with both taxes, and its lines
          const lines = trailerLines(tr);
          return (
            <Btn act="buy_trailer" key={tr} disabled={!(cash >= buy.needFd && left && trailerRoom > 0)} help="shop.trailer" helpArg={TRAILER_NAME[tr].toLowerCase()} shut={trailerRoom <= 0 ? SHUT.trailerRoom : !left ? SHUT.noneLeft : SHUT.cash} onClick={(ev) => confirmAct({ verb: "Buy", item: `a ${TRAILER_NAME[tr].toLowerCase()} trailer`, costFd: buy.needFd, ...lines, ...(buy.lines ? { does: `${lines.does} ${buy.lines.map(([k, v]) => `${k} ${v}.`).join(" ")}` } : {}), run: () => act({ type: "buy_trailer", trailer: tr, dealershipId: src.dealershipId || undefined }, PENDING.trailerOrderedReady(src.days)) }, ev)}>
              {TRAILER_NAME[tr]} · {fd(src.price)} · {src.days} d
            </Btn>
          );
        })}
      </div>
      <h4 class="small">Used trailers</h4>
      {usedTrailers.length ? (
        usedTrailers.map((l) => {
          const tr = w.trailers[l.trailerId - 1]!;
          return (
            <div class="row" key={l.id}>
              <span>
                {TRAILER_NAME[tr.type]} · {PENDING.conditionSince(pct(trailerCondition(w, tr)))} · {Math.round(tr.odometer / 1000)}k mi · asking <Num>{fd(l.askFd)}</Num> (value {fd(trailerValue(w, tr))})
              </span>
              <Btn act="buy_listing" sm disabled={cash < l.askFd || trailerRoom <= 0} help="shop.usedTrailer" shut={trailerRoom <= 0 ? SHUT.trailerRoom : SHUT.cash} onClick={(ev) => confirmAct({ verb: "Buy", item: `this ${TRAILER_NAME[tr.type].toLowerCase()}`, costFd: l.askFd, ...trailerLines(tr.type), run: () => act({ type: "buy_listing", listingId: l.id }, "Bought. It's in your yard.") }, ev)}>
                Buy
              </Btn>
            </div>
          );
        })
      ) : (
        <p class="muted">None listed.</p>
      )}
    </>
  );
}

/** The showroom's own short words. */
export const SHOP = {
  payWith: "Pay with",
  cash: "Cash",
  loan: "Loan",
  moreWays: "Other ways to buy it",
  loanTerms: "The loan's terms",
};

/**
 * A buy control (QA's Finance and Dealer replays): for cash, and on a purchase loan when the rule offers one, its numbers
 * shown on a sheet before it acts; the lot, a new rig, a tractor alone or another carrier's listing. A disabled button
 * always says why, under it; a refusal from the rules shows there too, never as a toast.
 */
/** The used lot's confirm lines with the order's day and, for a starter, the lease's end at the hand-over (client batch 7). */
const orderLines = (base: Lines, date: string, replacing: boolean, swap = false, n: number | null = null): Lines => ({ ...base, does: `${base.does} ${PENDING.lotOrderNote(date, replacing, swap, n)}` });

/**
 * assets.handOverAtTruck (the director's sprint §6): where the bought truck waits (a player dealership's hub, the dealer at
 * home for the NPC dealer and the used lot, a listing's own town) and how far it is from the truck that goes to it (the
 * leased one it replaces, else the nearest of the company's), for the Confirm; null with the switch off.
 */
export function handOverAt(w: World, c: Company, a: Extract<Action, { type: "buy_asset" }> | Extract<Action, { type: "buy_listing" }>): string | null {
  if (w.cfg.assets.handOverAtTruck !== true) return null;
  const listed = a.type === "buy_listing" ? w.trucks[(w.listings.find((l) => l.id === a.listingId)?.truckId ?? 0) - 1] : undefined;
  const hub = a.type === "buy_asset" ? (a.dealershipId ? w.businesses[a.dealershipId - 1]?.hub : c.homeHub) : listed?.hub;
  if (hub === undefined) return null;
  // QA's 0.25.4 replay: the town it waits in (a listing's own, else the hub's), as the sentence before names it, and the
  // miles from the truck's own town.
  const at = listed ? listed.place : placeOfHub(hub);
  const mine = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired" && t.status !== "listed");
  const lease = a.type === "buy_asset" && a.replaceNpcLease ? mine.find((t) => t.lease === "npc") : undefined;
  const from = lease ?? [...mine].sort((x, y) => hubMiles(w, x.hub, hub) - hubMiles(w, y.hub, hub) || x.id - y.id)[0];
  return from ? FIXES.handOverAt(w.net.places[at]!.name, Math.round(placeMiles(w, from.place, at)), truckNo(from.id)) : null;
}

/** How a truck is paid for: in cash, or on a purchase loan where the lender gives one. */
export type PayMode = "cash" | "loan";

/**
 * The way a purchase is shown and its reasons: the player's pick; else cash where cash covers it, else the loan where the
 * lender gives one (Money's "Your next truck" counts the loan's cash where there is one). The reasons use the sheet's net
 * figures (QA's Dealer re-check): what's needed after the lease deposit, against cash alone. `buying`: what is bought new,
 * which costs.newEquipmentTax reads.
 */
export function payWay(w: World, c: Company, price: number, replacing: boolean, truck: Collateral | undefined, block: string | null, picked: PayMode | null, buying?: NewParts, sale?: Sale) {
  // equipmentFinance.purchase.collateral: the lender reads this truck (age and miles); past its caps, cash only.
  const p = buyPlan(w, c, price, replacing, truck, buying, sale);
  // The reasons use the sheet's net figures (QA's Dealer re-check): what's needed after the lease deposit, against cash alone.
  const cash = p.have - p.deposit;
  // Client batch 8b item 5: with the lease's hold counted, the figure is the cash after it, said so.
  const cashWhy = block ?? (p.cashOk ? null : p.deposit > 0.5 ? PENDING.whyCashAfterHold(fdDown(cash), fdUp(p.cashNowFd), fdFull(p.deposit)) : DEALER.whyCash(fdDown(cash), fdUp(p.cashNowFd)));
  const loanWhy = !p.loan ? null : block ?? (p.loan.why === "full" ? DEALER.whyLoans(purchaseTerms(w, c, truck).maxLoans) : p.loan.why === "short" ? (p.loan.restFd > 0.005 ? DEALER.whyLoanRest : DEALER.whyLoan)(fdUp(p.loanNowFd ?? 0), fdDown(cash)) : null);
  const loanOn = !!p.loan && !block;
  // Short of cash, the loan is shown: it's the way Money's "Your next truck" counts what the truck takes. With every loan
  // its credit allows, the company sees the cash side, as Money counts it then.
  const mode: PayMode = !loanOn || picked === "cash" ? "cash" : picked === "loan" ? "loan" : cashWhy === null || p.loan!.why === "full" ? "cash" : "loan";
  return { p, cashWhy, loanWhy, loanOn, mode };
}

/** `ordered`: the truck comes on a later day (the dealer's queue or the lot's wait), so it's an order, not a truck owned today. */
export function Buy({ what, label, verb = "Buy", price, replacing, block, action, ok, lines, when, truck, ordered = false, mode: picked = null, onMode, children }: { what: string; label?: string; verb?: string; price: number; replacing: boolean; block: string | null; action: Extract<Action, { type: "buy_asset" }> | Extract<Action, { type: "buy_listing" }>; ok: string; lines: Lines; when?: string; truck?: Collateral; ordered?: boolean; mode?: PayMode | null; onMode?: (m: PayMode) => void; children?: ComponentChildren }): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const [own, setOwn] = useState<PayMode | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const buying = newPartsFor(w, c, action, price);
  const sale = saleFor(w, action);
  const { p, cashWhy, loanWhy, loanOn, mode } = payWay(w, c, price, replacing, truck, block, onMode ? picked : own, buying, sale);
  const pick = (m: PayMode) => (onMode ? onMode(m) : setOwn(m));
  // The loan's terms open below the row: on a phone that's below the fold, so bring them into view (QA's R6 replay).
  const sheet = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (mode === "loan" && (onMode ? picked : own) === "loan") sheet.current?.scrollIntoView({ block: "nearest" });
  }, [mode]);
  const ef = w.cfg.equipmentFinance.purchase;
  // Julia's line for the purchase: the first truck of its own, or one more (iuliia-lines.md, Dealer). Client batch 8a
  // item 2 (QA): buyFirst ("Yours. The lessor's cut ends today…") is for a truck owned that day; an order gets the
  // "Truck ordered" caption alone.
  const first = !(myTrucks().some((t) => t.lease === "owned") || ordersOf(w, c.id).length);
  const said = ordered ? (first ? null : "dealer:buyLater") : first ? "dealer:buyFirst" : "dealer:buyLater";
  // R6: every truck bought asks first, on the card: what leaves cash now, what's left, what it is and its one risk.
  // assets.handOverAtTruck (the director's sprint §6): before buying, where the truck is and how far from yours.
  const at = handOverAt(w, c, action);
  // The player round of 2026-11-24 (item 5): no driver free for it, and the dispatch span it stretches, as its risks.
  const ask = (a: typeof action, ev: MouseEvent) => {
    const risks = [lines.risk, ...buyRisks(w, c, !!a.finance, replacing)].filter((x): x is string => !!x);
    confirmAct({ verb, item: what, costFd: a.finance ? p.loanNowFd ?? 0 : p.cashNowFd, ...lines, risk: risks.length ? risks.join(" ") : null, ...(at ? { does: `${lines.does} ${at}` } : {}), run: () => void go(a) }, ev);
  };
  const go = async (a: typeof action) => {
    const r = await order(a, ok);
    if (!r.ok) return setRefused(capRefusal(w, c, r.reason)); // question 11: the cap that binds, named (the fee limit's own words: feeview.ts feeRefusal)
    setRefused(null);
    toast(ok);
    if (said) iuliiaSay(said);
  };
  const onLoan = mode === "loan" && p.loan;
  const loanNow = (p.loan?.why === "short" ? fdUp : fdFull)(p.loanNowFd ?? 0); // as the note under it says it, when short
  const taxes = taxLines(w, p, DEALER.tax, !!onLoan); // costs.newEquipmentTax: the sales tax and the new equipment tax, each its own line
  return (
    <div class="stack buy">
      <div class="row buyrow">
        {/* One button acts on what is shown; cash or the loan is the choice beside it. */}
        {onLoan ? (
          <Btn primary disabled={loanWhy !== null} help="shop.buyLoan" shut={loanWhy} act={action.type} onClick={(ev) => ask({ ...action, finance: true }, ev)}>
            {ordered ? PENDING.orderLoanButton(loanNow) : DEALER.buyLoan(loanNow)}
          </Btn>
        ) : (
          <Btn primary disabled={cashWhy !== null} help="shop.buyCash" shut={cashWhy} act={action.type} onClick={(ev) => ask(action, ev)}>
            {label ?? what} · {fdFull(price)}
          </Btn>
        )}
        {loanOn ? (
          <div class="seg payseg" role="group" aria-label={SHOP.payWith}>
            <Btn sm on={mode === "cash"} help="shop.payCash" onClick={() => pick("cash")}>
              {SHOP.cash}
            </Btn>
            <Btn sm on={mode === "loan"} help="shop.payLoan" onClick={() => pick("loan")}>
              {SHOP.loan}
            </Btn>
          </div>
        ) : null}
      </div>
      {when ? <p class="small">{when}</p> : null}
      {/* costs.newEquipmentTax: both taxes in view on a new truck, and whether the loan carries the second. */}
      {taxes ? <p class="small">{taxes.map(([k, v]) => `${k} ${v}`).join(" · ")}</p> : null}
      {!onLoan && cashWhy ? <ShutLine why={cashWhy} /> : null}
      {onLoan && loanWhy ? <ShutLine why={loanWhy} /> : null}
      {p.cashOnly && !block ? <p class="muted small">{PENDING_RULES.cashOnly(p.cashOnly, (p.cashOk ? fdFull : fdUp)(p.cashNowFd))}</p> : null}
      {refused ? <p class="bad small">{refused}</p> : null}
      {onLoan && p.loan ? (
        <>
          <details class="fold cockfold loanterms" ref={sheet}>
            <summary {...help("shop.loanTerms")}>{ordered ? PENDING.orderLoanTitle(what) : DEALER.loanTitle(what)}</summary>
            <Kv
              rows={[
                [DEALER.price, <Fig k="dealer.price" label={DEALER.price}>{`${fdFull(price)} FD`}</Fig>],
                ...(taxes ?? [[DEALER.tax, `${fdFull(p.tax)} FD`] as [string, string]]),
                [DEALER.down, <Fig k="loan.downPayment" label={DEALER.down}>{`${fdFull(p.loan.down)} FD`}</Fig>],
                [DEALER.loan, `${fdFull(p.loan.loanFd)} FD`],
                [DEALER.stake, DEALER.stakeValue(fdFull(p.loan.stake))],
                [DEALER.weekly, <Fig k="loan.rate" label={DEALER.weekly}>{DEALER.weeklyValue(fdFull(p.loan.weekly), p.loan.termWeeks, `${(p.loan.weeklyRate * 100).toFixed(2)}%`)}</Fig>],
                // Client batch 8a item 22: the first payment's day, and that payments run while an ordered truck waits.
                [PENDING.loanFirstLabel, PENDING.loanFirstValue(shortDate(nextWeeklyCheckDay(w)), ordered)],
                ...(p.deposit > 0.5 ? ([[DEALER.deposit, DEALER.depositValue(fdFull(p.deposit))]] as [string, string][]) : []),
                [DEALER.now, <Fig k="loan.cashNow" label={DEALER.now} ctx={{ fd: price, replacing, truck, buying, sale }}>{`${loanNow} FD`}</Fig>],
              ]}
            />
            {/* equipmentFinance.purchase.loanOnValue: the loan is written on less than the price, and the rest is cash now. */}
            {p.loan.restFd > 0.005 ? <p class="small lenton">{DEALER.lentOn(...lentWords(p.loan))}</p> : null}
            {/* The director's ruling 22: Julia, under the weekly payment, while the market is young. */}
            {youngRatesLine(w) ? <p class="small">{youngRatesLine(w)}</p> : null}
          </details>
          <p class="warn small">{cureBinds(w, me()) ? PENDING.dealerMissedCure(ef.missedToDefault) : DEALER.missed(ef.missedToDefault)}</p>
          {/* Page batch P32, item A: the lender holds the truck until the loan is paid off (equipmentFinance.lenderHoldsTruck). */}
          {lenderHoldsOn(w, c.id) ? <p class="small">{PENDING.loanHoldsTruck}</p> : null}
        </>
      ) : null}
      {children}
    </div>
  );
}

/**
 * Why a buy or lease control is shut, under it; when it is the truck limit before filing authority (token.fees), the way
 * to filing beside it. With the fees off, the line alone, as before.
 */
export function ShutLine({ why }: { why: string }): JSX.Element {
  const w = S.game!.w;
  const f = feeLimit(w, me());
  const fee = f !== null && why === feeLimitWhy(w, me());
  return fee ? (
    <div class="lotshut">
      <p class="muted small">{why}</p>
      <Btn sm help="lot.fileDoor" helpArg={String(f.limit)} onClick={openFiling}>
        {LOT.fileDoor}
      </Btn>
    </div>
  ) : (
    <p class="muted small">{why}</p>
  );
}

/** The lot's floor with the fees on (Dealer.tsx, the Listed floor): Julia on a falling price, and its two orders. Null with the fees off or an empty lot. */
export function LotBar({ onSort }: { onSort: () => void }): JSX.Element | null {
  const w = S.game!.w;
  if (!lotOn(w) || !lotRows(w, me()).length) return null;
  const pick = (x: LotSort) => {
    LOT_VIEW.sort = x;
    onSort();
  };
  return (
    <div class="lotbar">
      <p class="small lotnerve">{LOT.nerve}</p>
      <div class="seg lotsort" role="group" aria-label={LOT.sortLabel}>
        <Btn sm on={LOT_VIEW.sort === "price"} help="lot.sortPrice" onClick={() => pick("price")}>
          {LOT.sortPrice}
        </Btn>
        <Btn sm on={LOT_VIEW.sort === "drop"} help="lot.sortDrop" onClick={() => pick("drop")}>
          {LOT.sortDrop}
        </Btn>
      </div>
    </div>
  );
}

/**
 * One truck's falling price on the lot: what kind of sale it is, the ask now, the next drop (its day, the time to it and
 * the ask then) or the day it leaves the lot, the floor, and that the first taker wins. The track draws the ask's way down
 * from now to the floor, the next drop marked on it.
 */
export function LotCard({ r }: { r: LotRow }): JSX.Element {
  const w = S.game!.w;
  const when = dropWhen(w, r);
  const leaves = r.nextAskFd === null;
  const holds = !leaves && r.nextAskFd! >= r.askFd - 0.005;
  const span = r.askFd - r.floorFd;
  const at = leaves || holds || span <= 0.005 ? 1 : Math.min(1, Math.max(0, (r.askFd - r.nextAskFd!) / span));
  return (
    <div class={`lotcard lot-${r.kind}`}>
      <p class="lotkind">
        <b>{LOT.kind[r.kind]}</b> <span class="muted">{LOT.kindWhy[r.kind]}</span>
      </p>
      {r.startAskFd !== null && r.startAskFd > r.askFd + 0.5 ? <p class="small muted lotstart">{LOT.listedAt(fdFull(r.startAskFd), fdFull(r.startAskFd - r.askFd))}</p> : null}
      <div class="lottrack" role="img" aria-label={LOT.ladder(fdFull(r.askFd), fdFull(r.floorFd))} style={{ "--at": String(at) }}>
        <i class="lotfall" />
        <i class="lotnow" />
        {leaves || holds ? null : <i class="lotnext" />}
        <i class="lotfloor" />
      </div>
      <div class="dfigs lotfigs">
        <div class="dfig">
          <span class="label">{LOT.askNow}</span>
          <b class="num">{`${fdFull(r.askFd)} FD`}</b>
          <span class="small muted">{LOT.askNote}</span>
        </div>
        <div class="dfig">
          <span class="label">{leaves ? LOT.leaves : holds ? LOT.holds : LOT.nextDrop}</span>
          <b class="num">{leaves ? when.date : holds ? LOT.atFloor : `${fdFull(r.nextAskFd!)} FD`}</b>
          <span class="small muted">{leaves ? LOT.leavesWhen(when.left) : holds ? LOT.holdsNote : LOT.dropOn(when.date, when.left)}</span>
        </div>
        <div class="dfig">
          <span class="label">{LOT.floor}</span>
          <b class="num">{`${fdFull(r.floorFd)} FD`}</b>
          <span class="small muted">{LOT.floorNote}</span>
        </div>
      </div>
      <p class="small lotfirst">{LOT.firstTaker}</p>
    </div>
  );
}
