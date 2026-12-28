import { Stamp } from "../Stamp.js";
import { MENUS } from "../../copy-menus.js";
import type { JSX } from "preact";
import { useEffect } from "preact/hooks";
import type { Company, Truck, World } from "@lanes/engine";
import { DELIVERED, DISPATCHER, ROLLING } from "../../copy.js";
import { PENDING } from "../../copy-pending.js";
import { cls, fdFull, pct, profitNotRed, profitSigned } from "../../format.js";
import { cityOfName } from "../../placewords.js";
import { whenAt } from "../../windowsui.js";
import { GAME_CONFIG } from "../../game.js";
import { etaMin, lessorRowsOf, nearestPlace, nightFirstShown, nightStop, oddsWords, payProfit, shoulderPointerShown, wholeLine, type NightStop, type PayLine } from "../../rolling.js";
import { boardSaidLine, cashTerms } from "../../sitsui.js";
import { bumpData, isPhone, me, myTrucks, ownerOf, S, selectTruck, setSheet, truckNo, useData } from "../../state.js";
import { bookedNextLine, eyeingLine, limitsShown, nextThree, slotOpen, slotTakenLine } from "../../limitsui.js";
import { PAYDAY } from "../../copy-payday.js";
import { moving } from "../../motion.js";
import { CountUp } from "../CountUp.js";
import { play, paySize } from "../../sound.js";
import { Bar, Btn, Card, Kv } from "../bits.js";
import { help } from "../../helplines.js";
import { BackButton } from "../Back.js";
import { Fig } from "../Explain.js";
import { StepMoment, stepIntoView } from "../Walkthrough.js";
import { PayPostcard } from "../Postcard.js";
import { onTimeBy, settlementShare } from "@lanes/engine";


/** The truck rolling (S6): its lane, a progress bar, the ETA with an on-time chip, and tonight's planned stop. */
export function RollingCards(): JSX.Element | null {
  useData();
  const moving = myTrucks().filter((t) => t.status === "loaded" && t.loadId !== null);
  if (!moving.length) return null;
  return (
    <>
      {moving.map((t) => (
        <RollingCard key={t.id} t={t} />
      ))}
    </>
  );
}

function RollingCard({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  // Client batch 8a item 29: the truck's own company, whichever company is in view.
  const c = ownerOf(t);
  const l = w.loads.get(t.loadId!);
  if (!l) return null;
  const place = (i: number) => w.net.places[i]!.name;
  const eta = etaMin(w, t, c);
  // windows.oneDeadline (the director's ruling 1): late by the "Deliver by" the engine marks it on (onTimeBy).
  const lateH = Math.ceil((eta - onTimeBy(w, l)) / 60);
  const done = t.legMiles > 0 ? 1 - t.remainingMi / t.legMiles : 0;
  return (
    <Card class="rolling" title={`Truck ${truckNo(t.id)}`}>
      <p>{ROLLING.lane(place(l.originPlace), place(l.destPlace), Math.round(l.miles).toLocaleString("en-US"))}</p>
      <Bar share={done} />
      <div class="row">
        {/* Page batch P11, item 9: the ETA in the card's other lines' time form, a weekday for a time this week (windowsui.ts
            whenAt), a date past it. */}
        <Fig k="truck.eta" label={ROLLING.eta("")} ctx={{ truckId: t.id, loadId: l.id }}>{ROLLING.eta(whenAt(w, eta))}</Fig>
        <span class={cls("chip", lateH > 0 ? "bad" : "good")}>{lateH > 0 ? ROLLING.late(lateH) : ROLLING.onTime}</span>
      </div>
      <TonightLine t={t} />
    </Card>
  );
}

/**
 * The truck's cockpit route (Fleet.tsx): a loaded truck's lane with its miles, a progress bar that fills as it goes, and the
 * ETA with its on-time chip, as the rolling card gives them.
 */
export function RouteLines({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const c = ownerOf(t);
  const l = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
  if (t.status !== "loaded" || !l) return null;
  const place = (i: number) => w.net.places[i]!.name;
  const eta = etaMin(w, t, c);
  const lateH = Math.ceil((eta - onTimeBy(w, l)) / 60);
  const done = t.legMiles > 0 ? 1 - t.remainingMi / t.legMiles : 0;
  return (
    <div class="cockroute">
      <p class="cocklane">{ROLLING.lane(place(l.originPlace), place(l.destPlace), Math.round(l.miles).toLocaleString("en-US"))}</p>
      <ProgressBar share={done} />
      <div class="row cocketa">
        <span class="small muted">{Math.round(t.remainingMi).toLocaleString("en-US")} mi to go</span>
        <span class="grow" />
        <Fig k="truck.eta" label={ROLLING.eta("")} ctx={{ truckId: t.id, loadId: l.id }}>{ROLLING.eta(whenAt(w, eta))}</Fig>
        <span class={cls("chip", lateH > 0 ? "bad" : "good")}>{lateH > 0 ? ROLLING.late(lateH) : ROLLING.onTime}</span>
      </div>
    </div>
  );
}

/** A bar that fills by a transform (page.html .pbar): it grows from empty as it arrives, and moves when its share does. */
export function ProgressBar({ share, tone, label }: { share: number; tone?: string; label?: string }): JSX.Element {
  const s = Math.max(0, Math.min(1, share));
  return (
    <span class="pbar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s * 100)}>
      <i style={{ transform: `scaleX(${s.toFixed(4)})`, background: tone }} />
    </span>
  );
}

/** Tonight's planned stop for a truck on the road, the rolling card's last line. */
export function TonightLine({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const c = ownerOf(t);
  const place = (i: number) => w.net.places[i]!.name;
  const stop = nightStop(w, t, c);
  return (
    <>
      {/* The shoulder names its ticket ahead (the diaries: a 250 FD ticket nobody was told of); the choice of a stop is the engine's (the batch's report). */}
      {/* Page batch P20, item 7: with the night's stop from the engine's plan (rolling.ts nightFirstShown), its own words. */}
      {stop && nightFirstShown(w) ? <p class="muted small tonight">{tonightLine(w, t, c, stop)}</p> : stop ? <p class="muted small">{stop.kind === "site" ? ROLLING.tonightSite(w.sites[stop.siteId - 1]!.businessId !== 0, nearestPlace(w, stop.lat, stop.lon)) : stop.kind === "town" ? PENDING.tonightTown(place(stop.place)) : stop.kind === "townNear" ? PENDING.tonightTownNear(stop.maxMi) : `${PENDING.shoulderAhead(fdFull(w.cfg.businesses.parking.shoulderFineFd))}${shoulderPointerShown(w, t, c) ? ` ${PENDING.shoulderPointer(PENDING.nightStopSwitchName, DISPATCHER.title, DISPATCHER.moreRules)}` : ""}`}</p> : null}
    </>
  );
}

/**
 * Page batch P20, item 7: tonight's line from the engine's plan (rolling.ts nightStop, trips.ts nightPlanOf), with the
 * night-stop pointer where ticking it would give a town tonight (shoulderPointerShown).
 */
export function tonightLine(w: World, t: Truck, c: Company, stop: NonNullable<NightStop>): string {
  const k = w.cfg.businesses.parking;
  if (stop.kind === "site") return ROLLING.tonightSite(w.sites[stop.siteId - 1]!.businessId !== 0, nearestPlace(w, stop.lat, stop.lon));
  if (stop.kind === "town") return PENDING.tonightTownPlan(w.net.places[stop.place]!.name, stop.offMi !== undefined && stop.offMi >= 0.5 ? Math.round(stop.offMi).toLocaleString("en-US") : null);
  if (stop.kind === "townNear") return PENDING.tonightTownNear(stop.maxMi);
  const line = stop.place === undefined ? PENDING.shoulderAhead(fdFull(k.shoulderFineFd)) : PENDING.tonightShoulderPlan(w.net.places[stop.place]!.name, fdFull(k.shoulderFineFd), oddsWords(k.patrolOdds), c.nightStop === "town" && k.stopInTownMidLeg ? (k.stopInTownMaxMi ?? null) : null);
  return shoulderPointerShown(w, t, c) ? `${line} ${PENDING.shoulderPointer(PENDING.nightStopSwitchName, DISPATCHER.title, DISPATCHER.moreRules)}` : line;
}

/** From this many pay cards waiting (the open one with them), one summary stands in their place (PaySummary). */
export const PAY_SUMMARY_FROM = 4;
/** The most pay cards kept waiting; past it the oldest goes (main.tsx). */
export const PAY_QUEUE_MAX = 60;

/** The open pay card and those waiting behind it, oldest first. */
const payCards = (): Shown[] => (S.delivered ? [S.delivered, ...S.paidQueue] : []);

/** Whether the summary stands in the cards' place: past PAY_SUMMARY_FROM cards, until the player asks to see each. */
export const summaryShown = (n: number, each: boolean): boolean => n >= PAY_SUMMARY_FROM && !each;

/**
 * The summary's figures: how many loads, their profit in all as the cards count it (payFigures), and the best one by its
 * profit, the first of equals.
 */
export function paySummary(cards: readonly Shown[]): { n: number; profit: number; best: { i: number; from: string; to: string; profit: number } | null } {
  let profit = 0;
  let best: { i: number; from: string; to: string; profit: number } | null = null;
  cards.forEach((d, i) => {
    const p = payFigures(d).profit;
    profit += p;
    if (!best || p > best.profit) best = { i, from: d.from, to: d.to, profit: p };
  });
  return { n: cards.length, profit, best };
}

/** Opens one card from the summary: it shows first, the others wait behind it in their order, and the cards go one by one. */
export function openPayCard(i: number): void {
  const all = payCards();
  const d = all[i];
  if (!d) return;
  S.delivered = d;
  S.paidQueue = all.filter((_, j) => j !== i);
  S.payEach = true;
  bumpData();
}

/**
 * Many loads paid at once (the clock run fast, or the player away for days): one card in the pay cards' place, with how
 * many, the profit in all, the best one named, each load a row that opens its own card (and its Postcard), See each and
 * Clear all.
 */
function PaySummary(): JSX.Element {
  const cards = payCards();
  const s = paySummary(cards);
  const loss = !profitNotRed(s.profit);
  // Esc closes the summary as its Close does (Back.tsx: focus goes back to what opened it), unless something open over it
  // takes the Esc for itself (as the pay card's own Esc, PayActions).
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      const at = ev.target as HTMLElement | null;
      if (ev.key !== "Escape" || ev.defaultPrevented || (at && /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName))) return;
      if (overPay()) return;
      const close = document.querySelector<HTMLElement>(".paysum .payhead > .backbtn");
      if (close) close.click();
      else closePayCard(true);
    };
    addEventListener("keydown", key, true);
    return () => removeEventListener("keydown", key, true);
  }, []);
  return (
    <Card class={cls("delivered payday paysum", loss && "loss")}>
      <LandInView k="paysum" />
      <div class="payhero">
        <p class="payhead">
          {/* Its Close at the head's left, as the pay card's: the summary goes, and every card it stands for with it (Clear all). */}
          <BackButton kind="close" onBack={() => closePayCard(true)} />
          <span class="label">{PAYDAY.delivered}</span>
        </p>
        <div class="payrow">
          <p class={cls("payfig", loss && "bad")}>
            <span class="countup">{profitSigned(s.profit)}</span>
            <span class="payunit">{loss ? PAYDAY.loss : PAYDAY.profit}</span>
          </p>
        </div>
        {/* A count in Inter, never the display face (its 5 reads as an S). */}
        <p class="paysumloads">{PAYDAY.sumLoads(s.n)}</p>
        {s.best ? <p class="small paysumbest">{PAYDAY.sumBest(PAYDAY.lane(s.best.from, s.best.to), profitSigned(s.best.profit))}</p> : null}
      </div>
      <div class="payacts">
        <div class="row">
          <Btn primary class="paynext" onClick={() => openPayCard(0)} help="pay.each">
            {PAYDAY.sumEach}
          </Btn>
          <Btn ghost onClick={() => closePayCard(true)} help="pay.clear">
            {PAYDAY.sumClear}
          </Btn>
        </div>
      </div>
      <details class="fold cockfold payfold">
        <summary class="tap40" {...help("pay.list")}>{PAYDAY.sumList(s.n)}</summary>
        <div class="paysumlist">
          {cards.map((d, i) => {
            const p = payFigures(d).profit;
            return (
              <button type="button" class="paysumrow" key={d.key ?? i} onClick={() => openPayCard(i)} {...help("pay.row")}>
                <span class="paysumlane">{PAYDAY.lane(cityOfName(d.from), cityOfName(d.to))}</span>
                <b class={profitNotRed(p) ? "good" : "bad"}>{profitSigned(p)}</b>
                <span aria-hidden="true">›</span>
              </button>
            );
          })}
        </div>
      </details>
      <StepMoment only="paid" />
    </Card>
  );
}

/** The last delivery's pay line (S7), on the Truck tab until OK; past PAY_SUMMARY_FROM cards, their summary. */
export function DeliveredCard(): JSX.Element | null {
  useData();
  const shown = S.delivered;
  if (!shown) return null;
  if (summaryShown(1 + S.paidQueue.length, S.payEach)) return <PaySummary />;
  // The card's figures in whole FD that add line by line to Yours (rolling.ts wholeLine); the guide's costs step reads the same.
  const d = { ...shown, line: wholeLine(shown.line) };
  const minus = (x: number) => `−${fdFull(x)}`;
  // Each pay row explains itself (explain.ts); the lessor's share from what the load paid, its total the row's own figure.
  const f = (k: string, label: string, v: string, fdIn?: number, total?: number): [string, JSX.Element] => [label, <Fig k={k} label={label} ctx={{ fd: fdIn, total }}>{v}</Fig>];
  const det = d.line.detentionAt;
  // The old card counts no lease minimum (dispatcher.limits.rentCredit alone): its rows are the card's as live, and the
  // rent's whole figure leaves the others' unchanged (rolling.ts wholeLine).
  const profit = payProfit({ ...d.line, rent: undefined });
  // dispatcher.limits (the director's ruling 1 of 2026-12-08): the card that ends on Profit, then one cash line.
  if (d.limits) return <ProfitCard d={{ ...d, limits: d.limits }} />;
  const showProfit = d.line.held >= 0.5 || d.line.draw >= 0.5 || !!d.estimate;
  const rows: [string, string | JSX.Element][] = [
    [DELIVERED.load, fdFull(d.line.load)],
    ...(d.line.detention >= 0.5 ? ([[DELIVERED.detention(det.pickupH + det.deliveryH, det.pickupH && det.deliveryH ? "both" : det.pickupH ? "pickup" : "receiver"), `+${fdFull(d.line.detention)}`]] as [string, string][]) : []),
    f("pay.fuel", DELIVERED.fuel, minus(d.line.fuel)),
    f("pay.tolls", DELIVERED.tolls, minus(d.line.tolls)),
    ...(d.line.driver >= 0.5 ? [d.hiredDriver ? ([DELIVERED.driverHired(d.hiredDriver), minus(d.line.driver)] as [string, string]) : f("pay.ownerDraw", DELIVERED.driverOwner, minus(d.line.driver))] : []),
    ...(d.line.upkeep >= 0.5 ? [f("pay.maintenance", DELIVERED.upkeep, minus(d.line.upkeep))] : []),
    ...(d.line.lessor >= 0.5 ? [f("pay.lessorShare", DELIVERED.lessor(pct(GAME_CONFIG.costs.npcLeaseShareOfGross)), minus(d.line.lessor), d.line.load, d.line.lessor)] : []),
    ...(d.line.settlement >= 0.5 ? [f("pay.settlement", DELIVERED.settlement(pct(settlementShare(GAME_CONFIG))), minus(d.line.settlement), d.line.load)] : []),
    // 10a, and QA's players-bc pass (the rows added to 2,996 over a profit of 2,653): the owner's draw is a cost in the
    // profit, as the board's chip counts it, so it is shown above the profit; it stays with the company, so it comes back
    // below the hold. Every row adds, line by line, down to Yours.
    ...(showProfit && d.line.draw >= 0.5 ? ([[PENDING.payDrawCost, minus(d.line.draw)]] as [string, string][]) : []),
    ...(showProfit ? ([[PENDING.payProfitLoad, `${profit >= 0 ? "+" : "−"}${fdFull(Math.abs(profit))}`]] as [string, string][]) : []),
    ...(d.line.held >= 0.5 ? [f("truck.leaseDeposit", DELIVERED.held, minus(d.line.held))] : []),
    ...(showProfit && d.line.draw >= 0.5 ? ([[PENDING.payDrawBack, `+${fdFull(d.line.draw)}`]] as [string, string][]) : []),
  ];
  // What the board's chip said at booking, as its own line: an estimate, beside what the load made (state.ts bookedBe).
  const est = d.estimate ?? null;
  const k = `paid:${d.from}:${d.to}:${Math.round(d.line.yours)}:${d.key ?? ""}`;
  return (
    <Card class={cls("delivered payday", !profitNotRed(profit) && "loss")}>
      <PayHero d={shown} profit={profit} cash={d.line.yours} stamp={k} />
      <LandInView k={k} />
      <PayActions d={shown} />
      {/* The bill, line by line, behind one tap. */}
      <details class="fold cockfold payfold">
        <summary class="tap40" {...help("pay.adds")}>{PAYDAY.howItAdds}</summary>
        <Kv rows={rows} />
        <p class="payyours">
          <b>
            {DELIVERED.yours} {fdFull(d.line.yours)} FD
          </b>
        </p>
        {est ? <p class="muted small boardsaid">{PENDING.payBoardSaid(`${est.fd >= 0 ? "+" : "−"}${fdFull(Math.abs(est.fd))}`, est.repairs)}</p> : null}
        <p class="muted small">{d.paid}</p>
      </details>
      {/* R5: "Getting paid" plays on the first settlement card. */}
      <StepMoment only="paid" />
    </Card>
  );
}

type Shown = NonNullable<typeof S.delivered>;

/** A pay card's two answers as the card counts them (whole FD, rolling.ts wholeLine): its Profit, and the cash it brought. */
export function payFigures(shown: Shown): { profit: number; cash: number; held: number } {
  const l = wholeLine(shown.line);
  if (!shown.limits) return { profit: payProfit({ ...l, rent: undefined }), cash: l.yours, held: 0 };
  const rent = shown.limits.minimum ? l.rent ?? 0 : 0;
  const profit = profitOfCard(l, shown.limits.minimum);
  const fee = shown.limits.fee ? Math.round(shown.limits.fee.fd) : 0;
  return { profit, cash: profit + l.draw - l.held - rent - fee, held: l.held };
}

/**
 * How the card's Profit becomes its cash, where the hold alone doesn't say it: your pay as the driver, a cost in the profit
 * that stays with the company, less the hold, the lessor's share that went to the week's minimum, and any quick-pay or
 * factor fee. The terms are payFigures', in whole FD, so they add to the cash. Null where none but the hold is over 0.
 */
export function cashFromLine(shown: Shown): string | null {
  if (!shown.limits) return null;
  const l = wholeLine(shown.line);
  const rent = shown.limits.minimum ? l.rent ?? 0 : 0;
  const fee = shown.limits.fee && shown.limits.fee.fd >= 0.5 ? shown.limits.fee : null;
  if (l.draw < 0.5 && rent < 0.5 && !fee) return null;
  const less = [
    ...(l.held >= 0.5 ? [PAYDAY.heldTerm(fdFull(l.held))] : []),
    ...(rent >= 0.5 ? [PAYDAY.minimumTerm(fdFull(rent))] : []),
    ...(fee ? [(fee.kind === "quick" ? PENDING.cashQuickPay : PENDING.cashFactor)(fdFull(fee.fd))] : []),
  ];
  const profit = payFigures(shown).profit;
  return PAYDAY.cashFrom(profitNotRed(profit) ? null : profitSigned(profit), l.draw >= 0.5 ? fdFull(l.draw) : null, less);
}

/** The card's largest cost row, as the card names and counts it: what a loss says first. */
export function biggestCost(shown: Shown): { what: string; fd: number } | null {
  const l = wholeLine(shown.line);
  const lessorRows = shown.limits ? lessorRowsOf(l, shown.limits.minimum) : null;
  const lessor = lessorRows ? (lessorRows.minimum === null ? lessorRows.share : lessorRows.counted) : l.lessor;
  const rows: [string, number][] = [
    [DELIVERED.fuel, l.fuel],
    [DELIVERED.tolls, l.tolls],
    [shown.hiredDriver ? DELIVERED.driverHired(shown.hiredDriver) : DELIVERED.driverOwner, l.driver],
    [DELIVERED.upkeep, l.upkeep],
    [DELIVERED.lessor(pct(GAME_CONFIG.costs.npcLeaseShareOfGross)), lessor],
    [DELIVERED.settlement(pct(settlementShare(GAME_CONFIG))), l.settlement],
    ...(shown.limits ? ([[PENDING.payYourPay, l.draw]] as [string, number][]) : []),
  ];
  const top = rows.filter(([, fd]) => fd >= 0.5).sort((a, b) => b[1] - a[1])[0];
  return top ? { what: top[0].charAt(0).toLowerCase() + top[0].slice(1), fd: top[1] } : null;
}

/**
 * The pay card's head: Delivered and the on-time chip; the Profit large, counting up from 0 (ui/CountUp.tsx), red under 0,
 * with the PAID stamp landing beside it, clear of the figure; the lane under it; the cash that reached the account (or the
 * day it lands) and what the lease held toward the player's own truck, then how the profit becomes that cash; on a loss,
 * its largest cost in one line.
 */
export function PayHero({ d, profit, cash, stamp }: { d: Shown; profit: number; cash: number; stamp: string }): JSX.Element {
  const loss = !profitNotRed(profit);
  const signed = `${cash < -0.5 ? "−" : "+"}${fdFull(Math.abs(cash))}`;
  const when = d.limits?.when ?? null;
  const held = d.limits ? wholeLine(d.line).held : 0;
  const cause = loss ? biggestCost(d) : null;
  const from = cashFromLine(d);
  // The drawer with the figure's count-up, once a card (main.tsx plays it with the toast when the card opens out of view).
  useEffect(() => {
    play(loss ? "loss" : "pay", { size: paySize(profit), key: `pay:${d.key ?? stamp}` });
  }, [stamp]);
  return (
    <div class="payhero">
      <p class="payhead">
        {/* Its Close at the head's left does what OK and Esc do: this card goes, the next waiting one takes its place. */}
        <BackButton kind="close" onBack={() => closePayCard()} />
        <span class="label">{PAYDAY.delivered}</span>
        <span class={cls("chip", d.lateH > 0 ? "bad" : "good")}>{d.lateH > 0 ? ROLLING.late(d.lateH) : ROLLING.onTime}</span>
        <PayPostcard d={d} profit={profit} />
      </p>
      <div class="payrow">
        <p class={cls("payfig", loss && "bad")}>
          <CountUp value={profit} id={`fig:${stamp}`} format={profitSigned} />
          <span class="payunit">{loss ? PAYDAY.loss : PAYDAY.profit}</span>
        </p>
        {/* The menu system §2.4: PAID lands beside the figure, where it covers no word. */}
        <Stamp word={MENUS.stampPaid} id={stamp} ink={loss ? "grey" : "red"} size={64} inline />
      </div>
      <h3 class="paylane">{PAYDAY.lane(d.from, d.to)}</h3>
      <p class="small paycashline">
        <b class={cash < -0.5 ? "bad" : "good"}>{when !== null ? PAYDAY.cashLands(signed, when) : cash < -0.5 ? PAYDAY.cashOut(signed) : PAYDAY.cashIn(signed)}</b>
        {held >= 0.5 ? <span class="muted"> · {PAYDAY.held(fdFull(held))}</span> : null}
      </p>
      {from ? <p class="small muted paycashfrom">{from}</p> : null}
      {cause ? <p class="small bad paycause">{PAYDAY.lossCause(cause.what, fdFull(cause.fd))}</p> : null}
    </div>
  );
}

/**
 * Whether something open over a pay card or the summary takes an Esc for itself, so the card stays: a list from the top bar
 * (the speeds, Needs you, the companies), the postcard or the film, a figure's sheet, a Confirm card (main.tsx escapeTop
 * closes it).
 */
function overPay(): boolean {
  return !!S.explain || !!S.confirm || !!document.querySelector(".speedlist, .needslist, .colist, .pcscrim");
}

/** Closes the pay card on view; the next waiting card, if any, takes its place. `all` closes every waiting card too. */
export function closePayCard(all = false): void {
  S.delivered = all ? null : (S.paidQueue.shift() ?? null);
  if (all) S.paidQueue = [];
  // The last card gone, the next pile starts as a summary again.
  if (!S.delivered) S.payEach = false;
  bumpData();
  // Page batch P16, item 3: Julia's step on this tab, out of view behind the pay card, comes under the bar.
  if (!S.delivered) stepIntoView();
}

/** The truck's Next load on the Truck tab: its cockpit opened, the Next fold opened and its first card brought into view. */
function openNextLoad(t: Truck): void {
  S.delivered = null;
  S.paidQueue = [];
  S.payEach = false;
  // On a phone the sheet rises to full, so the load's card and its Book now stand in view together.
  if (isPhone()) setSheet("full");
  selectTruck(t.id);
  if (typeof requestAnimationFrame === "undefined") return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(`[data-need="truck:${t.id}"]`);
      if (!card) return;
      for (const d of card.querySelectorAll<HTMLDetailsElement>("details.cockrowfold, details.nextfold")) d.open = true;
      const to = card.querySelector<HTMLElement>(".nextload") ?? card;
      to.scrollIntoView({ block: "start", behavior: moving() ? "smooth" : "auto" });
    }),
  );
}

/**
 * The card's way on: with more cards waiting, the count and the total of all of them, Next card and Close all; on the last,
 * the truck's next load as the Truck tab's Next line names it (limitsui.ts nextThree, the engine's own first pick), one tap to
 * its card, or the line that says the truck's next load is already taken; then OK. Escape closes the card too.
 */
function PayActions({ d }: { d: Shown }): JSX.Element {
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      const at = ev.target as HTMLElement | null;
      if (ev.key !== "Escape" || (at && /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName))) return;
      // Something open over the card takes this Esc for itself and the card stays (overPay). Heard first (capture), while it
      // still stands.
      if (overPay()) return;
      closePayCard();
    };
    addEventListener("keydown", key, true);
    return () => removeEventListener("keydown", key, true);
  }, []);
  const w = S.game!.w;
  const waiting = S.paidQueue.length;
  if (waiting) {
    const total = [d, ...S.paidQueue].reduce((a, x) => a + payFigures(x).profit, 0);
    return (
      <div class="payacts">
        <p class="small payqueue">{PAYDAY.queue(waiting + 1, profitSigned(total))}</p>
        <div class="row">
          <Btn primary onClick={() => closePayCard()} help="pay.queueNext">
            {PAYDAY.queueNext(waiting)}
          </Btn>
          <Btn sm ghost onClick={() => closePayCard(true)} help="pay.closeAll">
            {PAYDAY.closeAll}
          </Btn>
        </div>
      </div>
    );
  }
  const t = d.truckId !== undefined ? w.trucks[d.truckId - 1] : undefined;
  const live = t && t.id === d.truckId && t.status !== "retired" && limitsShown(w) ? t : null;
  const c = live ? ownerOf(live) : null;
  // The writer's pass of 2026-12-21: with its next load in hand (booked at this delivery, or ahead), the card names that load,
  // never a look past it (limitsui.ts bookedNextLine); else what the dispatcher is eyeing, in the truck card's words.
  const booked = live ? bookedNextLine(w, live) : null;
  const first = live && c && !booked && slotOpen(w, live) ? nextThree(w, c, live)[0] : undefined;
  const taken = live && c && !slotOpen(w, live) ? slotTakenLine(w, c, live) : null;
  return (
    <div class="payacts">
      {taken ? <p class="small muted">{taken}</p> : booked ? <p class="small paynextline">{booked}</p> : null}
      {first && c && live ? <p class="small paynextline">{eyeingLine(w, c, live, first)}</p> : null}
      <div class="row">
        {first && live ? (
          <Btn primary class="paynext" onClick={() => openNextLoad(live)} help="pay.nextLoad">
            {PAYDAY.nextLoad}
          </Btn>
        ) : null}
        <Btn primary={!first} ghost={!!first} onClick={() => closePayCard()} help="pay.ok">
          {DELIVERED.ok}
        </Btn>
      </div>
    </div>
  );
}

/**
 * Page batch P11, item 6: the pay card lands with its first row in view. At a delivery the card is drawn at the top of the
 * Truck tab, above the truck's own cards, while the phone's sheet stays scrolled where the player was (the browser keeps
 * what was in view where it was), so the card opened above the view with only its OK showing. Once per card (`k`, its
 * stamp's id), after two frames (the tab drawn, then the sheet its height), on a phone, the card's top is brought to the
 * sheet's top (scroll-margin-top in page.html), as a Needs you row brings its card (logic.tsx openNeed). Nothing else
 * moves focus or the scroll.
 */
function LandInView({ k }: { k: string }): null {
  useEffect(() => {
    if (!isPhone() || typeof requestAnimationFrame === "undefined") return;
    const land = () => {
      const el = document.querySelector<HTMLElement>(".delivered");
      if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "start" });
    };
    requestAnimationFrame(() => requestAnimationFrame(land));
    // Once more when what stands above it has settled (Julia's strip folding, the banner drawn), if that pushed the card's top out of view.
    const again = setTimeout(() => {
      const el = document.querySelector<HTMLElement>(".delivered");
      const box = el?.closest<HTMLElement>(".sheetbody");
      if (el && box && el.getBoundingClientRect().top < box.getBoundingClientRect().top - 1) land();
    }, 400);
    return () => clearTimeout(again);
  }, [k]);
  return null;
}

/**
 * The pay card with the limits on (the director's ruling 1 of 2026-12-08, rule 4): the rows run from the load down to
 * Profit, every cost a row (tolls only when over 0), the owner's pay as the driver among them; Profit in bold. Then the
 * cash line, from Profit to the change in cash in one sentence (plus your pay, less the hold toward your own truck, the
 * lessor's share that went to the week's minimum, any quick-pay or factor fee; terms at 0 left out; the day the money
 * lands if not today), and the board-said line with each set-aside the settlement doesn't charge. With the week's
 * minimum credit on (`minimum`) and a part of the share to the minimum, one lessor row counting the share past it, the
 * whole share in its words, and a note under it with no figure (page batch P8, item 1); else the whole share. Whole FD: the rows
 * add to Profit, and Profit plus the cash line's terms is the cash (rolling.ts wholeLine).
 */
export function ProfitCard({ d }: { d: Shown & { limits: NonNullable<Shown["limits"]> } }): JSX.Element {
  const l = d.line;
  const minus = (x: number) => `−${fdFull(x)}`;
  const signed = (x: number) => `${x < 0 ? "−" : "+"}${fdFull(Math.abs(x))}`;
  const f = (k: string, label: string, v: string, fdIn?: number, total?: number, minimum?: number): [string, JSX.Element] => [label, <Fig k={k} label={label} ctx={{ fd: fdIn, total, ...(minimum !== undefined ? { minimum } : {}) }}>{v}</Fig>];
  const det = l.detentionAt;
  const rent = d.limits.minimum ? l.rent ?? 0 : 0;
  const lessorRows = lessorRowsOf(l, d.limits.minimum);
  const share = pct(GAME_CONFIG.costs.npcLeaseShareOfGross);
  const profit = profitOfCard(l, d.limits.minimum);
  const rows: ([string, string | JSX.Element] | [string, JSX.Element, boolean])[] = [
    [DELIVERED.load, fdFull(l.load)],
    ...(l.detention >= 0.5 ? ([[DELIVERED.detention(det.pickupH + det.deliveryH, det.pickupH && det.deliveryH ? "both" : det.pickupH ? "pickup" : "receiver"), `+${fdFull(l.detention)}`]] as [string, string][]) : []),
    f("pay.fuel", DELIVERED.fuel, minus(l.fuel)),
    ...(l.tolls >= 0.5 ? [f("pay.tolls", DELIVERED.tolls, minus(l.tolls))] : []),
    ...(l.driver >= 0.5 ? [d.hiredDriver ? ([DELIVERED.driverHired(d.hiredDriver), minus(l.driver)] as [string, string]) : f("pay.ownerDraw", DELIVERED.driverOwner, minus(l.driver))] : []),
    ...(l.upkeep >= 0.5 ? [f("pay.maintenance", DELIVERED.upkeep, minus(l.upkeep))] : []),
    // Page batch P8, item 1 (a row with a plus is money that came in): one lessor row, with its figure sheet, whose figure is
    // what Profit counts. When a part of the share paid the week's lease minimum, the row names the whole share in its words
    // and counts the part past the minimum (0 with no sign when all of it did: "−0" read as "the lessor took nothing"), and a
    // note under it, across the card with no figure, says why that part isn't this load's cost. No part: the whole share.
    ...(l.lessor >= 0.5
      ? lessorRows.minimum === null
        ? [f("pay.lessorShare", DELIVERED.lessor(share), minus(lessorRows.share), l.load, lessorRows.counted)]
        : [
            f(
              "pay.lessorShare",
              lessorRows.counted >= 0.5 ? PENDING.payLessorPast(share, fdFull(lessorRows.share)) : PENDING.payLessorAllMinimum(share, fdFull(lessorRows.share)),
              lessorRows.counted >= 0.5 ? minus(lessorRows.counted) : "0",
              l.load,
              lessorRows.counted,
              lessorRows.minimum,
            ),
            ["", <span class="small muted paylessornote">{PENDING.payLessorNote(lessorRows.counted >= 0.5 ? fdFull(lessorRows.minimum) : null)}</span>, true] as [string, JSX.Element, boolean],
          ]
      : []),
    ...(l.settlement >= 0.5 ? [f("pay.settlement", DELIVERED.settlement(pct(settlementShare(GAME_CONFIG))), minus(l.settlement), l.load)] : []),
    ...(l.draw >= 0.5 ? ([[PENDING.payYourPay, minus(l.draw)]] as [string, string][]) : []),
  ];
  const fee = d.limits.fee ? { ...d.limits.fee, fd: Math.round(d.limits.fee.fd) } : null;
  const cash = profit + l.draw - l.held - rent - (fee?.fd ?? 0);
  const said = d.limits.said;
  const k = `paid:${d.from}:${d.to}:${Math.round(l.yours)}:${d.key ?? ""}`;
  return (
    <Card class={cls("delivered profitcard payday", !profitNotRed(profit) && "loss")}>
      <PayHero d={d} profit={profit} cash={cash} stamp={k} />
      <LandInView k={k} />
      <PayActions d={d} />
      {/* The bill, line by line, behind one tap: the rows down to Profit, the cash line and what the board said. */}
      <details class="fold cockfold payfold">
        <summary class="tap40" {...help("pay.adds")}>{PAYDAY.howItAdds}</summary>
        <Kv rows={rows} />
        <p class="payyours">
          <b>
            {PENDING.payProfit} {signed(profit)} FD
          </b>
        </p>
        <p class="small paycash">{PENDING.payCash(signed(cash), d.limits.when, cashTerms(l.draw, l.held, rent, fee, null, false, { share, allFd: l.lessor }))}</p>
        {said ? <p class="muted small boardsaid">{boardSaidLine(said, { profit, detention: l.detention, load: l.load })}</p> : null}
      </details>
      <StepMoment only="paid" />
    </Card>
  );
}

/**
 * The limits card's Profit from a whole pay line: the load and detention less every cost row, the lessor's past the
 * week's minimum when `minimum`, and the owner's pay. The same figure as payProfit (Yours plus the hold, less the pay, plus
 * the minimum's part) when `minimum`; without it, the whole share is a cost.
 */
export function profitOfCard(l: PayLine, minimum: boolean): number {
  const rent = minimum ? l.rent ?? 0 : 0;
  return l.load + l.detention - l.fuel - l.tolls - l.driver - l.upkeep - (l.lessor - rent) - l.settlement - l.draw;
}
