import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Equipment, FacilityType } from "@lanes/config";
import { assetPriceUsd, companyAccount, condition, dealerBacklog, deliveryDays, expectedRepairPerMile, facilityOutlook, fuelPrice, hubOpen, openHubs, lessorTrucksOf, NEW_TRUCK, ordersOf, tokenLive, tripCost, truckCap, truckValue, type TruckSpec, type World } from "@lanes/engine";
import { facilityUrl } from "../../art.js";
import { cls, FAC_NAME, fd, fdDown, fdFull, fdUp, hhmm, pct, TIER_NAME, TRAILER_NAME, usd } from "../../format.js";
import { act, bumpData, isPhone, markKey, me, myTrucks, order, S, useData } from "../../state.js";
import { Btn, Card, feeShutFor, Kv, Num, Panel, Pixel } from "../bits.js";
import { Rig } from "../Loop.js";
import { Window } from "../Window.js";
import { Fig } from "../Explain.js";
import { BuyItem, buyRoom, DealerNotes, floorItems, LotBar, OfferAct, payWay, ShutLine, TIERS, TrailerShop, TYPES, type Floor, type FloorItem, type PayMode } from "./Showroom.js";
import { confirmAct } from "../Confirm.js";
import { leaseDepositNow, leaseTruck, leaseWeeklyMin } from "../../confirmspecs.js";
import { ANSWER, CLOSED, CONFIRM, DEALER } from "../../copy.js";
import { buyingNew, firstTruckLine, fleetCaps, inFirstMonth } from "../../figures.js";
import { PENDING } from "../../copy-pending.js";
import { CapsLine } from "../Caps.js";
import { help } from "../../helplines.js";
import { SHUT } from "../../help/office.js";
import { assetUsdShut } from "../../usdroom.js";
import { youngRatesLine } from "../../hubcard.js";
import { goalMove, goalMoveLine, leftOf, ofGoal, toGoOf, nextGoal, storeChoice, storedChoice, truckChoices, truckGoal } from "../../nexttruck.js";
import { LotPro } from "../pro/LotPro.js";

/** The showroom's own short words. */
const SHOW = {
  floors: { lot: "Used", listing: "Listed", new: "New", lease: "Lease" } satisfies Record<Floor, string>,
  floorsLabel: "Trucks for sale",
  floorReady: "You can get one here now",
  empty: { lot: "No used lot right now.", listing: "Nothing is listed right now.", new: "No new trucks.", lease: "No trucks to lease." } satisfies Record<Floor, string>,
  prev: "Previous truck",
  next: "Next truck",
  others: "The others on this floor",
  tier: "Tier",
  trailer: "Trailer",
  week: "A week",
  weekCash: "paid in cash",
  weekLoan: (weeks: number) => `first of ${weeks}, then less`,
  weekLease: "at least",
  term: "Term",
  termWeeks: (n: number) => `${n} weeks`,
  termAll: (fd: string) => `${fd} FD total`,
  cond: "Condition",
  condNew: "New",
  condLessor: "lessor keeps it",
  run: "Fuel + upkeep",
  runValue: (x: string) => `${x} FD/mi`,
  runYours: (x: string) => `yours ${x}`,
  priceFd: "FD",
  priceDeposit: "FD deposit",
  priceWeek: "FD per week",
  value: (fd: string) => `value ${fd}`,
  canBuy: "You can buy this now",
  canOrder: "You can order this now",
  canLease: "You can lease this now",
  ofTakes: (have: string, of: string) => `${have} of ${of} FD`,
  toGo: (fd: string) => `${fd} FD to go`,
  takes: "What it takes",
  all: "Total",
  yourCash: "Your cash",
  held: "Held toward your truck",
  aim: "Aim Money at this truck",
  aiming: "You're saving for this truck.",
  needsOwned: "You must own a truck first.",
  lessorNone: "The lessor is out of trucks.",
  leaseGo: (fd: string) => `Lease · ${fd} FD deposit`,
  limits: "Your yard and truck limits",
  notes: "How the dealer works",
  trailers: "Trailers alone",
  facilities: "Facilities",
};

/** The truck in view and its floor, kept while the page is open so the Dealer reopens on it. */
const VIEW: { sel: string | null; floor: Floor | null; at: number } = { sel: null, floor: null, at: 0 };

/** Fuel, maintenance and expected repairs a mile, by the engine's own figures, at today's diesel price. */
function runPerMile(w: World, spec: TruckSpec): number {
  const r = tripCost(w.cfg, spec, fuelPrice(w), 1000, 1000);
  return (r.fuel + r.maintenance) / 1000 + expectedRepairPerMile(w.cfg, spec);
}

export function Dealer(): JSX.Element {
  useData();
  const w = S.game!.w;
  const c = me();
  const cash = w.ledger.balance(companyAccount(c.id));
  // The farming season's dollar window for facilities (Jeff, 2026-11-01): every dollar held for the launch pool.
  const uw = w.cfg.token.catalogue.usdWindow;
  const dollarWindow = !tokenLive(w) && w.cfg.token.enabled && uw.enabled && uw.assets.enabled && !inFirstMonth(w, c);
  const fleet = myTrucks();
  const lead = deliveryDays(w);
  const today = Math.floor(w.t / 1440);
  const [, redraw] = useState(0);
  const [picked, setMode] = useState<PayMode | null>(null);
  // A way to pay asked for once (a lesson's opener, school/kit.ts go.dealerLoan): shown as a press on Cash or Loan shows it.
  let mode = picked;
  if (S.buyMode) {
    mode = S.buyMode;
    S.buyMode = null;
    if (mode !== picked) setMode(mode);
  }
  const [dir, setDir] = useState<"l" | "r" | null>(null);
  const items = floorItems(w, c);
  const all = [...items.lot, ...items.listing, ...items.new, ...items.lease];
  // Money's "See it" and the first-truck card's open the Dealer on their truck (figures.ts ShownTruck.open).
  if (S.dealerFocus) {
    const id = S.dealerFocus;
    S.dealerFocus = null;
    const hit = all.find((x) => x.id === id);
    if (hit) {
      VIEW.sel = hit.id;
      VIEW.floor = hit.floor;
    }
  }
  // Otherwise the truck Money aims at, then the first truck shown.
  const goalKey = nextGoal(w, c, storedChoice(markKey("nexttruck"))).goal?.key ?? null;
  const fallback = all.find((x) => x.id === goalKey) ?? items.lot[0] ?? items.listing[0] ?? items.new[0] ?? items.lease[0] ?? null;
  const floor: Floor = VIEW.floor ?? fallback?.floor ?? "new";
  const list = items[floor];
  // A truck bought or gone from the floor gives its place to the next one, so the floor doesn't jump back to its start.
  const gone = VIEW.sel !== null && VIEW.floor === floor && !list.some((x) => x.id === VIEW.sel);
  const it = list.find((x) => x.id === VIEW.sel) ?? (gone ? list[Math.min(VIEW.at, list.length - 1)] : undefined) ?? (fallback && fallback.floor === floor ? fallback : list[0]) ?? null;
  const idx = it ? list.indexOf(it) : -1;
  if (it) {
    VIEW.sel = it.id;
    VIEW.at = idx;
  }
  const show = (x: FloorItem, d: "l" | "r" | null) => {
    VIEW.sel = x.id;
    VIEW.floor = x.floor;
    setDir(d);
    setMode(null);
    redraw((n) => n + 1);
  };
  const step = (d: number) => {
    if (list.length < 2 || idx < 0) return;
    show(list[(idx + d + list.length) % list.length]!, d > 0 ? "l" : "r");
  };
  const pickFloor = (f: Floor) => {
    VIEW.floor = f;
    const goal = items[f].find((x) => x.id === goalKey);
    VIEW.sel = (goal ?? items[f][0])?.id ?? null;
    setDir(null);
    setMode(null);
    redraw((n) => n + 1);
  };
  // A swipe across the floor steps through its trucks; the page still scrolls up and down (touch-action: pan-y).
  const x0 = useRef<number | null>(null);
  // The truck as large as the floor takes it: twice its painted size, one and a half (whole device pixels on a 2x screen),
  // or its own size on a phone.
  const stage = useRef<HTMLDivElement>(null);
  const [rigScale, setRigScale] = useState(isPhone() ? 1 : 1.5);
  useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const room = el.clientWidth - 16;
      setRigScale(isPhone() ? 1 : room >= 512 ? 2 : room >= 384 ? 1.5 : 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // The film strip keeps the truck in view in sight, without moving the page.
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const s = strip.current;
    const on = s?.querySelector<HTMLElement>(".dthumb.on");
    if (s && on) s.scrollTo({ left: on.offsetLeft - s.clientWidth / 2 + on.clientWidth / 2, behavior: "smooth" });
  }, [it?.id]);
  // The count each floor holds: the lot's trucks this week, the listings, the new rigs in stock, the leases on offer.
  const count = (f: Floor): number =>
    f === "lot" ? (items.lot.length ? w.usedLot.stock : 0) : f === "new" ? items.new.filter((x) => x.block !== DEALER.whySupply && x.block !== DEALER.whySupplyHeld).length : f === "lease" ? Math.max(0, w.lessor.fleet - w.lessor.out) + items.lease.filter((x) => x.kind === "offer").length : items[f].length;
  const floors = (["lot", "listing", "new", "lease"] as Floor[]).filter((f) => f !== "lot" || items.lot.length);
  // R7: what stops a lease, in the writer's words, before the press (the binding one first).
  const leaseWhy = (tr: Equipment): string | null => {
    const cap = truckCap(w, c);
    const running = fleet.length + ordersOf(w, c.id).length;
    if (!fleet.some((t) => t.lease === "owned")) return SHOW.needsOwned;
    if (w.lessor.out >= w.lessor.fleet) return SHOW.lessorNone;
    if (lessorTrucksOf(w, c.id).length >= w.cfg.freeEntry.leases.maxPerCompany) return ANSWER.leaseMax(w.cfg.freeEntry.leases.maxPerCompany);
    if (buyRoom(w, c).leaseFeeWhy) return buyRoom(w, c).leaseFeeWhy; // token.fees: the limit before filing authority
    if (running >= cap) return ANSWER.leaseYard(cap, running + 1);
    const deposit = leaseDepositNow(w, tr);
    return deposit > cash + 0.005 ? ANSWER.leaseDeposit(fdFull(deposit), fdFull(cash)) : null;
  };
  const [leaseAnswer, setLeaseAnswer] = useState<{ text: string; bad: boolean } | null>(null);
  const lease = async (tr: Equipment) => {
    const r = await order({ type: "lease_truck", trailer: tr }, "Your leased truck is ready at your home hub");
    setLeaseAnswer(r.ok ? { text: r.at === null ? ANSWER.lease(`Workhorse with a ${TRAILER_NAME[tr].toLowerCase()}`, w.net.hubs[c.homeHub]!.name, fdFull(leaseDepositNow(w, tr))) : `Sent · in effect ${hhmm(r.at)}`, bad: false } : { text: r.reason, bad: true });
  };
  const facTypes: FacilityType[] = ["warehouse", "coldStorage", "factory"];
  // freight.openMap: a city still closed is left out of the facility sites, and the list says so.
  const someClosed = openHubs(w).length < w.net.hubs.length;
  const caps = fleetCaps(w, c);
  const { onLease, feeWhy } = buyRoom(w, c);
  // The figures and the way to pay for the truck in view, by its money alone (a block is said under its button).
  const way = it && (it.kind === "lot" || it.kind === "listing" || (it.kind === "new" && w.cfg.assets.enabled)) ? payWay(w, c, it.price, onLease, it.shown?.col ?? NEW_TRUCK, null, mode, it.shown ? buyingNew(w, c, it.shown.route, it.shown.spec, it.price, it.shown.sale) : undefined, it.shown?.sale) : null;
  // A lit dot on a floor that holds a truck the company can buy, order or lease right now.
  const readyOn = (f: Floor): boolean => {
    if (f === "lease") return TYPES.some((tr) => leaseWhy(tr) === null);
    return items[f].some((x) => {
      if (!x.shown || x.block) return false;
      return leftOf(truckGoal(w, c, x.shown, onLease)) <= 0;
    });
  };
  const priceNote = !it ? "" : it.kind === "lessor" ? SHOW.priceDeposit : it.kind === "offer" ? SHOW.priceWeek : SHOW.priceFd;
  const price = it ? (it.kind === "lessor" ? leaseDepositNow(w, it.eq) : it.price) : 0;
  return (
    <Panel title="Dealer" screen="market">
      <div class="row dfloors" role="group" aria-label={SHOW.floorsLabel}>
        {floors.map((f) => (
          <button type="button" key={f} class={cls("dfloorbtn", f === floor && "on")} aria-pressed={f === floor} {...help(`dealer.floor.${f}`)} onClick={() => pickFloor(f)}>
            {SHOW.floors[f]} <span class="dcount">{count(f)}</span>
            {readyOn(f) ? <i class="dcan" role="img" aria-label={SHOW.floorReady} title={SHOW.floorReady} /> : null}
          </button>
        ))}
      </div>
      <div
        ref={stage}
        class="rigstage showroom dstage"
        onPointerDown={(e) => (x0.current = e.clientX)}
        onPointerCancel={() => (x0.current = null)}
        onPointerUp={(e) => {
          if (x0.current === null) return;
          const dx = e.clientX - x0.current;
          x0.current = null;
          if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
        }}
      >
        {/* The menu system §3: the showroom under spotlights for new rigs, the used row out back for used ones. */}
        <Window name={floor === "lot" || floor === "listing" ? "mkt-usedrow" : "showroom-floor"} fallback="dealer" />
        <i class="dspot" aria-hidden="true" />
        {it ? (
          <div class={cls("drig", dir && `from-${dir}`)} key={it.id}>
            <Rig eq={it.eq} paint={it.grey ? "grey" : undefined} scale={rigScale} alt={it.name} />
          </div>
        ) : (
          <p class="dempty">{SHOW.empty[floor]}</p>
        )}
        {list.length > 1 ? (
          <>
            <button type="button" class="dnav prev" aria-label={SHOW.prev} {...help("dealer.prev")} onClick={() => step(-1)}>
              ‹
            </button>
            <button type="button" class="dnav next" aria-label={SHOW.next} {...help("dealer.next")} onClick={() => step(1)}>
              ›
            </button>
          </>
        ) : null}
      </div>
      {/* With the fees on, the lot's falling prices: Julia's word on them and their two orders (Showroom.tsx LotBar). */}
      {floor === "listing" ? <LotBar onSort={() => redraw((n) => n + 1)} /> : null}
      {/* The others on the floor, a tap away; new rigs are chosen by their tier and trailer instead (nine alike). */}
      {list.length > 1 && floor !== "new" ? (
        <div class="dstrip" ref={strip} role="group" aria-label={SHOW.others}>
          {list.map((x) => (
            <button type="button" key={x.id} id={x.id} class={cls("dthumb", x === it && "on")} aria-pressed={x === it} aria-label={`${x.name}, ${fdFull(x.kind === "lessor" ? leaseDepositNow(w, x.eq) : x.price)} FD`} {...help("dealer.thumb", { arg: x.name })} onClick={() => show(x, list.indexOf(x) >= idx ? "l" : "r")}>
              <Rig eq={x.eq} paint={x.grey ? "grey" : undefined} scale={0.25} alt="" />
              <span class="dthumbname">{x.kind === "new" || x.kind === "offer" ? TIER_NAME[x.tier] : x.kind === "listing" ? `${Math.round(x.spec.odometer / 1000)}k mi` : TRAILER_NAME[x.eq]}</span>
              <span class="dthumbprice">{fd(x.kind === "lessor" ? leaseDepositNow(w, x.eq) : x.price)}</span>
            </button>
          ))}
        </div>
      ) : null}
      {it ? (
        <div class="stack dview" key={it.id}>
          <div class="dhead">
            <div class="dname">
              <h3>{it.name}</h3>
              <p class="small muted">{it.sub}</p>
            </div>
            <div class="dprice">
              {it.kind === "lessor" || it.kind === "offer" ? (
                <b class="num">{fdFull(price)}</b>
              ) : (
                <Fig k="dealer.price" label={DEALER.price}>
                  <b class="num">{fdFull(price)}</b>
                </Fig>
              )}
              <span class="small muted">
                {priceNote}
                {it.listing ? ` · ${SHOW.value(fd(truckValue(w, it.listing.t)))}` : ""}
              </span>
            </div>
          </div>
          {/* A listing waiting on the leased truck's run still shows what it takes; a truck that can't be had doesn't. */}
          {way && it.shown && (!it.block || (it.kind === "listing" && it.block !== feeWhy)) ? <TruckLine it={it} replacing={onLease} /> : null}
          {it.kind === "lessor" ? (
            <>
              {leaseWhy(it.eq) ? null : <p class="dready">{SHOW.canLease}</p>}
              <div class="row buyrow">
                <Btn primary disabled={leaseWhy(it.eq) !== null} help="dealer.lease" act="lease_truck" shut={leaseWhy(it.eq)} onClick={(ev) => confirmAct({ verb: "Lease", item: `a ${TRAILER_NAME[it.eq].toLowerCase()} truck`, costFd: leaseDepositNow(w, it.eq), ...leaseTruck(w, it.eq, leaseDepositNow(w, it.eq), leaseWeeklyMin(w, it.eq)), go: `Lease · ${fdFull(leaseDepositNow(w, it.eq))} FD`, run: () => void lease(it.eq) }, ev)}>
                  {SHOW.leaseGo(fdFull(leaseDepositNow(w, it.eq)))}
                </Btn>
              </div>
              {leaseWhy(it.eq) ? <ShutLine why={leaseWhy(it.eq)!} /> : null}
              {/* The director's ruling 22: Julia, under the lease's weekly figure, while the market is young. */}
              {youngRatesLine(w) ? <p class="small">{youngRatesLine(w)}</p> : null}
              {leaseAnswer ? <p class={leaseAnswer.bad ? "bad small" : "small"}>{leaseAnswer.text}</p> : null}
            </>
          ) : it.kind === "offer" && it.offer ? (
            <OfferAct o={it.offer} />
          ) : (
            <BuyItem it={it} mode={mode} onMode={setMode} />
          )}
          <Figures it={it} way={way} />
          {/* The tier and the trailer, chosen on the floor without leaving it. */}
          {it.kind === "new" ? (
            <div class="row dpick">
              <div class="seg" role="group" aria-label={SHOW.tier}>
                {TIERS.map((tier) => (
                  <Btn key={tier} sm on={tier === it.tier} help="dealer.tier" onClick={() => show(list.find((x) => x.tier === tier && x.eq === it.eq)!, null)}>
                    {TIER_NAME[tier]}
                  </Btn>
                ))}
              </div>
              <div class="seg" role="group" aria-label={SHOW.trailer}>
                {TYPES.map((tr) => (
                  <Btn key={tr} sm on={tr === it.eq} help="dealer.trailer" onClick={() => show(list.find((x) => x.eq === tr && x.tier === it.tier && x.kind === it.kind)!, null)}>
                    {TRAILER_NAME[tr]}
                  </Btn>
                ))}
              </div>
            </div>
          ) : null}
          {way && it.shown && (!it.block || (it.kind === "listing" && it.block !== feeWhy)) ? <TakesFold it={it} goalKey={goalKey} replacing={onLease} /> : null}
        </div>
      ) : null}
      {caps.running >= caps.cap ? (
        <CapsLine />
      ) : (
        <details class="fold cockfold">
          <summary {...help("dealer.fold.limits")}>{SHOW.limits}</summary>
          <CapsLine />
        </details>
      )}
      <details class="fold cockfold">
        <summary {...help("dealer.fold.notes")}>{SHOW.notes}</summary>
        {/* R7: each offer says when it delivers, and the wait says its cause when there's one. */}
        {dealerBacklog(w).counted > 0 ? <p class="muted small">{DEALER.newLead(lead)}</p> : null}
        {w.cfg.assets.enabled ? <DealerNotes /> : null}
        <p class="muted small">{ANSWER.leaseRow(fdFull(leaseDepositNow(w, "van")), fdFull(leaseWeeklyMin(w, "van")))}. {SHOW.needsOwned} The lessor has {w.lessor.fleet - w.lessor.out} free right now.</p>
      </details>
      {w.cfg.assets.enabled ? (
        <details class="fold cockfold">
          <summary {...help("dealer.fold.trailers")}>{SHOW.trailers}</summary>
          <TrailerShop />
        </details>
      ) : null}
      <details class="fold cockfold">
        <summary {...help("dealer.fold.facilities")}>{SHOW.facilities}</summary>
        {facTypes.map((type) => {
          const spec = w.cfg.facilities.types[type];
          const usdOver = assetUsdShut(w, c, spec.priceFd);
          // The three best sites among the cities the map has opened (freight.openMap: nothing is bought at a closed one).
          const best = w.net.hubs
            .map((h, i) => ({ h, i, o: facilityOutlook(w, type, i, today) }))
            .filter((x) => hubOpen(w, x.i))
            .sort((a, b) => b.o.loadsPerRound - a.o.loadsPerRound)
            .slice(0, 3);
          return (
            <Card key={type}>
              <div class="truckhead">
                <Pixel src={facilityUrl(type, 2)} alt={FAC_NAME[type]} />
                <div>
                  <h3>{FAC_NAME[type]}</h3>
                  <p>
                    <Num>{fd(spec.priceFd)}</Num> FD · upkeep {fd(spec.upkeepPerWeekFd)}/wk · {w.facilitySupply[type]} left
                  </p>
                </div>
              </div>
              <p class="muted small">It ships its own freight from its hub. You earn the margin on the goods, plus shipper Miles.</p>
              {someClosed ? <p class="muted small facclosed">{CLOSED.openOnly} {CLOSED.opens}</p> : null}
              <div class="row">
                {best.map((b) => (
                  <Btn act="buy_facility" key={b.h.id} disabled={!(cash >= spec.priceFd && w.facilitySupply[type] > 0)} help="dealer.facility" helpArg={b.h.name} shut={w.facilitySupply[type] > 0 ? SHUT.cash : SHUT.noneLeft} onClick={(ev) => confirmAct({ verb: "Open", item: `a ${FAC_NAME[type].toLowerCase()} at ${b.h.name}`, costFd: spec.priceFd, does: CONFIRM.facility(FAC_NAME[type].toLowerCase(), b.h.name), risk: CONFIRM.upkeepRisk(fd(spec.upkeepPerWeekFd)), run: () => act({ type: "buy_facility", facility: type, hubId: b.h.id }, `${FAC_NAME[type]} open at ${b.h.name}`) }, ev)}>
                    {b.h.name} · {(b.o.loadsPerRound * 2).toFixed(1)} loads/day
                  </Btn>
                ))}
              </div>
              {dollarWindow ? (
                <div class="row">
                  <span class="muted small">{PENDING.orUsd(usd(assetPriceUsd(w, spec.priceFd)))}:</span>
                  {best.map((b) => (
                    <Btn act="buy_facility" key={`usd-${b.h.id}`} disabled={!(c.usd.wallet >= assetPriceUsd(w, spec.priceFd) && w.facilitySupply[type] > 0) || usdOver !== null} help="dealer.facilityUsd" helpArg={b.h.name} shut={w.facilitySupply[type] > 0 ? (usdOver ?? SHUT.cash) : SHUT.noneLeft} onClick={() => act({ type: "buy_facility", facility: type, hubId: b.h.id, pay: "usd" }, `${FAC_NAME[type]} open at ${b.h.name}, paid in dollars`)}>
                      {b.h.name} · {usd(assetPriceUsd(w, spec.priceFd))}
                    </Btn>
                  ))}
                </div>
              ) : null}
            </Card>
          );
        })}
      </details>
      <LotPro />
    </Panel>
  );
}

/**
 * The three figures under a truck, each the engine's own: what it costs a week (the loan's payment, the lease's rent or
 * none in cash; another carrier's term), its condition and miles, and its fuel and upkeep a mile against the company's
 * own truck.
 */
function Figures({ it, way }: { it: FloorItem; way: ReturnType<typeof payWay> | null }): JSX.Element {
  const w = S.game!.w;
  const mine = myTrucks()[0];
  const run = runPerMile(w, it.spec);
  const yours = mine ? runPerMile(w, mine) : null;
  const first: [string, string, string] =
    it.kind === "offer" && it.offer
      ? [SHOW.term, SHOW.termWeeks(it.offer.minWeeks), SHOW.termAll(fdFull(it.offer.weeklyFd * it.offer.minWeeks))]
      : it.kind === "lessor"
        ? [SHOW.week, `${fdFull(leaseWeeklyMin(w, it.eq))} FD`, SHOW.weekLease]
        : way && way.mode === "loan" && way.p.loan
          ? [SHOW.week, `${fdFull(way.p.loan.weekly)} FD`, SHOW.weekLoan(way.p.loan.termWeeks)]
          : [SHOW.week, "0 FD", SHOW.weekCash];
  const fresh = it.spec.odometer < 1 && it.spec.lease === "owned";
  return (
    <div class="dfigs">
      <div class="dfig">
        <span class="label">{first[0]}</span>
        <b class="num">{first[1]}</b>
        <span class="small muted">{first[2]}</span>
      </div>
      <div class="dfig">
        <span class="label">{SHOW.cond}</span>
        <b class="num">{fresh ? SHOW.condNew : pct(condition(w.cfg, it.spec))}</b>
        <span class="small muted">{it.spec.lease === "lessor" ? SHOW.condLessor : fresh ? "0 mi" : `${Math.round(it.spec.odometer / 1000).toLocaleString("en-US")}k mi`}</span>
      </div>
      <div class="dfig">
        <span class="label">{SHOW.run}</span>
        <b class="num">{SHOW.runValue(run.toFixed(2))}</b>
        {yours !== null ? <span class={cls("small", run < yours - 0.005 ? "good" : run > yours + 0.005 ? "bad" : "muted")}>{SHOW.runYours(yours.toFixed(2))}</span> : null}
      </div>
    </div>
  );
}

/**
 * The one line under a truck: "You can buy this now", or the road that fills toward what it takes, the same sum Money's
 * "Your next truck" shows (nexttruck.ts truckGoal).
 */
function TruckLine({ it, replacing }: { it: FloorItem; replacing: boolean }): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const g = truckGoal(w, c, it.shown!, replacing);
  const left = leftOf(g);
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  // What moved this truck's figure since about a month ago, from the engine's parts (nexttruck.ts goalMove).
  const moved = goalMove(w, c, g);
  const movedLine = moved ? <p class="small muted goalmove">{goalMoveLine(moved)}</p> : null;
  // token.fees: while the fees stop or close the company its Buy is shut, so the line says why rather than "You can buy".
  const feeShut = feeShutFor("buy_asset");
  if (left <= 0)
    return (
      <>
        <p class={feeShut ? "small bad" : "dready"}>{feeShut ?? (it.shown!.arrivesDay > today ? SHOW.canOrder : SHOW.canBuy)}</p>
        {movedLine}
      </>
    );
  const share = g.ofFd > 0 ? Math.min(1, g.haveFd / g.ofFd) : 1;
  return (
    <div class="stack dline">
      <div class="goalroad" style={{ "--p": String(share) }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(share * 100)} aria-label={SHOW.ofTakes(...ofGoal(g, true))}>
        <i class="goalfill" />
        <i class="goalflag" />
        <span class="goalcar">
          <Rig eq={it.eq} paint={it.grey ? "grey" : undefined} scale={0.25} alt="" />
        </span>
      </div>
      <p class="goalof">
        <b>{SHOW.ofTakes(...ofGoal(g, true))}</b> · {SHOW.toGo(fdFull(toGoOf(g)))}
      </p>
      {movedLine}
    </div>
  );
}

/** What the truck takes, in Money's parts, and the first-truck verdict for its own truck; aiming Money's goal at it. */
function TakesFold({ it, goalKey, replacing }: { it: FloorItem; goalKey: string | null; replacing: boolean }): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const g = truckGoal(w, c, it.shown!, replacing);
  const deposit = g.haveFd - Math.max(0, w.ledger.balance(companyAccount(c.id)));
  const short = leftOf(g) > 0;
  const first = myTrucks().some((t) => t.lease === "owned") ? null : firstTruckLine(w, c);
  const mine = first && !first.ordered && first.open === it.id ? first : null;
  const scope = markKey("nexttruck");
  const aimable = truckChoices(w, c).all.some((x) => x.key === g.key);
  const aim = () => {
    storeChoice(scope, g.key);
    bumpData();
  };
  return (
    <details class="fold cockfold">
      <summary {...help("dealer.takes")}>{SHOW.takes}</summary>
      <Kv
        rows={[
          ...g.parts.map(([k, v]) => [k, `${fdFull(v)} FD`] as [string, string]),
          [<b>{SHOW.all}</b>, <b>{`${short ? fdUp(g.ofFd) : fdFull(g.ofFd)} FD`}</b>],
          [SHOW.yourCash, `${short ? fdDown(g.haveFd - deposit) : fdFull(g.haveFd - deposit)} FD`],
          ...(deposit >= 0.5 ? ([[SHOW.held, `${fdFull(deposit)} FD`]] as [string, string][]) : []),
        ]}
      />
      {g.need?.downLine ? <p class="muted small">{g.need.downLine}</p> : null}
      {mine ? <p class="small">{mine.verdict}</p> : null}
      {mine?.watch ? <p class="muted small">{mine.watch}</p> : null}
      {mine
        ? mine.why.map((line) => (
            <p class="muted small" key={line}>
              {line}
            </p>
          ))
        : null}
      {g.key === goalKey ? (
        <p class="muted small">{SHOW.aiming}</p>
      ) : aimable ? (
        <div class="row">
          <Btn sm help="dealer.aim" onClick={aim}>
            {SHOW.aim}
          </Btn>
        </div>
      ) : null}
    </details>
  );
}
