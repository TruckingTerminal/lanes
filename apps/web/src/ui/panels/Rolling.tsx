import { Stamp } from "../Stamp.js";
import { MENUS } from "../../copy-menus.js";
import type { JSX } from "preact";
import { useEffect } from "preact/hooks";
import type { Company, Truck, World } from "@lanes/engine";
import { DELIVERED, DISPATCHER, ROLLING } from "../../copy.js";
import { PENDING } from "../../copy-pending.js";
import { cls, fdFull, pct, profitNotRed, profitSigned } from "../../format.js";
import { whenAt } from "../../windowsui.js";
import { GAME_CONFIG } from "../../game.js";
import { etaMin, lessorRowsOf, nearestPlace, nightFirstShown, nightStop, oddsWords, payProfit, shoulderPointerShown, wholeLine, type NightStop, type PayLine } from "../../rolling.js";
import { boardSaidLine, cashTerms } from "../../sitsui.js";
import { bumpData, isPhone, me, myTrucks, ownerOf, S, truckNo, useData } from "../../state.js";
import { Bar, Btn, Card, Kv } from "../bits.js";
import { Fig } from "../Explain.js";
import { StepMoment, stepIntoView } from "../Walkthrough.js";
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

/** The last delivery's pay line (S7), on the Truck tab until OK. */
export function DeliveredCard(): JSX.Element | null {
  useData();
  const shown = S.delivered;
  if (!shown) return null;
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
  return (
    <Card
      class="delivered"
      title={DELIVERED.title(d.from, d.to)}
      right={
        <>
          {/* The menu system §2.4: PAID, in the head beside the chip, where it covers no word (batch M1). */}
          <Stamp word={MENUS.stampPaid} id={`paid:${d.from}:${d.to}:${Math.round(d.line.yours)}`} size={40} inline />
          <span class={cls("chip", d.lateH > 0 ? "bad" : "good")}>{d.lateH > 0 ? ROLLING.late(d.lateH) : ROLLING.onTime}</span>
        </>
      }
    >
      <PayLead profit={profit} cash={d.line.yours} />
      <LandInView k={`paid:${d.from}:${d.to}:${Math.round(d.line.yours)}`} />
      <Kv rows={rows} />
      <p class="payyours">
        <b>
          {DELIVERED.yours} {fdFull(d.line.yours)} FD
        </b>
      </p>
      {est ? <p class="muted small boardsaid">{PENDING.payBoardSaid(`${est.fd >= 0 ? "+" : "−"}${fdFull(Math.abs(est.fd))}`, est.repairs)}</p> : null}
      <p class="muted small">{d.paid}</p>
      {/* R5: "Getting paid" plays on the first settlement card. */}
      <StepMoment only="paid" />
      <div class="row">
        <Btn
          primary
          onClick={() => {
            S.delivered = null;
            bumpData();
            // Page batch P16, item 3: Julia's step on this tab, out of view behind the pay card, comes under the bar.
            stepIntoView();
          }}
        >
          {DELIVERED.ok}
        </Btn>
      </div>
    </Card>
  );
}

type Shown = NonNullable<typeof S.delivered>;

/**
 * Page batch P12, item 8: the pay card's lead line under its title, on both cards: the card's Profit (format.ts
 * profitSigned: "0" with no sign at a rounded 0) drawn red under 0 and plain otherwise, and the cash from the load (the
 * ProfitCard's cash line's figure; the old card's Yours), so the answer comes before the rows. The rows, the bold Profit
 * and the cash line below are as they were.
 */
export function PayLead({ profit, cash }: { profit: number; cash: number }): JSX.Element {
  const signed = `${cash < -0.5 ? "−" : "+"}${fdFull(Math.abs(cash))}`;
  return (
    <p class="paylead">
      <span class={profitNotRed(profit) ? undefined : "bad"}>{PENDING.payLeadProfit(profitSigned(profit))}</span>
      {PENDING.payLeadCash(signed)}
    </p>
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
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(".delivered");
        if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "start" });
      }),
    );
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
  return (
    <Card
      class="delivered profitcard"
      title={DELIVERED.title(d.from, d.to)}
      right={
        <>
          <Stamp word={MENUS.stampPaid} id={`paid:${d.from}:${d.to}:${Math.round(l.yours)}`} size={40} inline />
          <span class={cls("chip", d.lateH > 0 ? "bad" : "good")}>{d.lateH > 0 ? ROLLING.late(d.lateH) : ROLLING.onTime}</span>
        </>
      }
    >
      <PayLead profit={profit} cash={cash} />
      <LandInView k={`paid:${d.from}:${d.to}:${Math.round(l.yours)}`} />
      <Kv rows={rows} />
      <p class="payyours">
        <b>
          {PENDING.payProfit} {signed(profit)} FD
        </b>
      </p>
      <p class="small paycash">{PENDING.payCash(signed(cash), d.limits.when, cashTerms(l.draw, l.held, rent, fee, null, false, { share, allFd: l.lessor }))}</p>
      {said ? <p class="muted small boardsaid">{boardSaidLine(said, { profit, detention: l.detention, load: l.load })}</p> : null}
      <StepMoment only="paid" />
      <div class="row">
        <Btn
          primary
          onClick={() => {
            S.delivered = null;
            bumpData();
            // Page batch P16, item 3: Julia's step on this tab, out of view behind the pay card, comes under the bar.
            stepIntoView();
          }}
        >
          {DELIVERED.ok}
        </Btn>
      </div>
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
