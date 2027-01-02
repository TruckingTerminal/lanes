import {
  reserveHeldFd,
  windUpFd,
  cashNowRate,
  ownerDrawFd,
  companyAccount,
  condition,
  creditBand,
  dayOf,
  dealerPrice,
  creditScore,
  dispatchProfile,
  expectedReloadDeadheadMi,
  expectedRepairPerMile,
  fuelPrice,
  operatingTrucks,
  emptyMiles,
  peekDiscount,
  placeToll,
  scaleDiscount,
  tractorLifeUsed,
  trailerValue,
  tripCost,
  truckValue,
  type Company,
  type Collateral,
  settlementShare,
  standingCard,
  breakEvenOverCredit,
  rentCreditFd,
  type World,
  windowsOn,
} from "@lanes/engine";
import { clearsNear, clearsNearSource, loadFor, pickupFromPlace, profitOver } from "./board.js";
import { PENDING_RULES } from "./copy-pending-rules.js";
import { PENDING, PENDING_EXPLAIN } from "./copy-pending.js";
import { windUpParts } from "./reserveui.js";
import { DEALER, EXPLAIN, NEWS } from "./copy.js";
import { FIXES } from "./copy-fixes.js";
import { moneyEvents, type MoneyEvent } from "./books.js";
import { emptyRun } from "./rolling.js";
import { cushion, debtCountdown } from "./figures.js";
import { goalGap } from "./nexttruck.js";
import { buyPlan, lentWords, taxLines, type Sale } from "./finance.js";
import { fdFull, TRAILER_NAME, weekdayDate, wholeDown, wholeUp } from "./format.js";
import { claimsAt, clearsTiming, readyAt, urgentFrom, whenAt } from "./windowsui.js";
import { WINDOWS } from "./copy-windows.js";
import { reputationRows } from "./reputationui.js";
import { threePartsOn, type NewParts } from "@lanes/engine";
import { limitsShown, rentWeekSaid } from "./limitsui.js";

/**
 * Help on every figure (specs/guidance.md section 2): one table keyed like copy.ts. The writer's what / how / moves are
 * in copy.ts EXPLAIN; here, per key, the breakdown of this company's inputs from the world, ending in a total that is
 * the figure on screen. A key with no breakdown still explains (its what, its how sentence, its moves). Another
 * company's figures (`.other`) never get one: Intel's row 1.
 */

/** What a figure on screen was computed from: the load, the truck, an amount, as the component that shows it knows. */
export interface FigureCtx {
  loadId?: number;
  truckId?: number;
  /** An amount the figure is built on (a price for a loan, a gross for the lessor's share). */
  fd?: number;
  /** The figure itself as its row shows it, when the component worked it out (the pay card's whole FD), so the sheet's total is the row's. */
  total?: number;
  /** Page batch P8, item 1: the part of the lessor's share that paid the week's lease minimum, as the pay card shows it (whole FD). */
  minimum?: number;
  replacing?: boolean;
  /** The truck a loan figure reads (equipmentFinance.purchase.collateral). */
  truck?: Collateral;
  /** costs.newEquipmentTax: what the purchase buys new, for its tax (finance.ts newPartsFor). */
  buying?: NewParts;
  /** Where that purchase is made and what the lender counts it worth (finance.ts Sale). */
  sale?: Sale;
  /** The open invoice a cash-now figure is for. */
  invoiceId?: number;
  /** Lines on what moved the figure since the player last looked (the gap's reasons, row 4). */
  notes?: string[];
  /** R9: the money event a news figure is (books.ts: its ref and minute). */
  news?: { ref: string; t: number };
  /** R24: where an empty run goes (a hub's index). */
  toHub?: number;
  /** Standing (standing.ts): the market whose scorecard the figure reads (a hub's index). */
  hub?: number;
  /** The figure's own rows, where the component worked them out with it (LANES Pro's next truck and its guess, ui/pro/AheadPro.tsx). */
  parts?: Breakdown;
}

export interface Row {
  label: string;
  value: string;
  /** The row's own explain key, when it has one: the sheet links it. */
  key?: string;
}
export interface Breakdown {
  rows: Row[];
  total: Row;
  notes?: string[];
  /** The sheet's "How it's worked out" in place of the entry's, when the rows need their own words (the profit sheet's miles). */
  how?: string;
}

const fd = (x: number) => `${x < 0 ? "−" : ""}${Math.round(Math.abs(x)).toLocaleString("en-US")} FD`;
// The page's minus sign (U+2212), never an ASCII hyphen (QA's "-0.73" on the break-even sheet's credit row).
const perMi = (x: number) => `${x.toFixed(2).replace("-", "−")}/mi`;
/**
 * Page batch P5, S7: a per-mile row's label, its FD figure marked "about" when the rate and the miles it shows (to the cent, whole
 * miles) do not multiply to it (QA: "3.78/mi × 506 mi +1,914", where 3.78 × 506 is 1,912.68); unmarked when they do.
 */
const aboutIf = (rate: number, miles: number, fd: number, label: string): string => (Math.round(Number(rate.toFixed(2)) * Math.round(miles)) === Math.round(Math.abs(fd)) ? label : PENDING.figAbout(label));
/** A whole FD with its sign either way ("+1 FD", "−922 FD"): the profit sheet's rows with the limits on. */
const signedWhole = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toLocaleString("en-US")} FD`;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const pct1 = (x: number) => `${(Math.round(x * 1000) / 10).toFixed(1)}%`;

type Fn = (w: World, c: Company, ctx: FigureCtx) => Breakdown | null;

/**
 * Page batch P4, Q1: figures in whole cents that add to `total`'s whole cents, the remainder on the largest figure (the
 * largest cost), as rolling.ts wholeLine does with whole FD.
 */
export function centsAddingTo(xs: readonly number[], total: number): number[] {
  const out = xs.map((x) => Math.round(x * 100));
  if (!out.length) return out;
  const rem = Math.round(total * 100) - out.reduce((s, x) => s + x, 0);
  let big = 0;
  for (let i = 1; i < xs.length; i++) if (xs[i]! > xs[big]!) big = i;
  out[big] = out[big]! + rem;
  return out;
}

/** The break-even's parts, per loaded mile, on exactly the inputs breakeven.ts trueBreakEven uses. */
function breakEvenParts(w: World, c: Company, ctx: FigureCtx): { parts: [string, number][]; total: number; loaded: number; credit?: number } | null {
  const l = ctx.loadId !== undefined ? w.loads.get(ctx.loadId) : undefined;
  const t = ctx.truckId !== undefined ? w.trucks[ctx.truckId - 1] : undefined;
  if (!l || !t) return null;
  const prof = dispatchProfile(w, c, operatingTrucks(w, c.id));
  const fuel = fuelPrice(w);
  // Page batch P2, G7: the empty miles as the company prices them (world.ts emptyMiles), the board row's; page batch P3,
  // H6: from the place the board row reads them from (board.ts pickupFromPlace: where a truck on a job will be free).
  const from = pickupFromPlace(w, t);
  const dh = emptyMiles(w, c, from, l.originPlace);
  const reload = prof.reloadWeight * expectedReloadDeadheadMi(w, l.dest, l.equipment, prof.foresightDays);
  const tr = w.cfg.roads.terrain;
  const lane = w.net.lanes[l.laneId];
  const climb = tr.enabled && lane ? tr.fuelGalPerClimbM * lane.climbM * fuel : 0;
  const driven = l.miles + dh + reload;
  const cost = tripCost(w.cfg, t, fuel, driven, l.miles);
  // token.settlementFee: a share of gross like the lessor's, as the board's break-even counts it (economics.ts).
  const keep = (t.lease !== "owned" ? 1 - w.cfg.costs.npcLeaseShareOfGross : 1) - settlementShare(w.cfg);
  const per = (x: number) => x / (l.miles * keep);
  const tolls = placeToll(w, from, l.originPlace) + l.routeTollFd + climb;
  // Page batch P91: with labor.owner.drawOwnShare on and the owner in one seat of a team, the owner's draw is the owner's own
  // share of the team's pay (economics.ts ownerDrawFd): that share under the draw's label, the rest under the drivers' pay.
  const draw = ownerDrawFd(w, t, driven);
  const ownShare = w.cfg.labor.owner.drawOwnShare?.enabled === true && t.coDriverId > 0 && draw > 0 && draw < cost.wages;
  const pay: [string, number][] = ownShare
    ? [
        ["Your draw as the driver (stays with you)", per(draw)],
        ["Driver's pay", per(cost.wages - draw)],
      ]
    : [[draw > 0 ? "Your draw as the driver (stays with you)" : "Driver's pay", per(cost.wages)]];
  const parts: [string, number][] = [
    ["Fuel", per(cost.fuel)],
    ...pay,
    ["Maintenance", per(cost.maintenance)],
    ["Insurance", per(cost.insurance)],
    ["Expected repairs", per(expectedRepairPerMile(w.cfg, t) * driven)],
    ["Tolls and climbs", per(tolls)],
  ];
  // dispatcher.limits.rentCredit: the card's break-even counts the lessor's share only past the week's unpaid rent
  // (standingOrders.ts trueBreakEven, economics.ts breakEvenOverCredit), so the parts gain the credit's row and still add
  // to the figure the card shows.
  const credit = rentCreditFd(w, t, l);
  if (credit !== null) {
    const costs = cost.fuel + cost.wages + cost.maintenance + cost.insurance + expectedRepairPerMile(w.cfg, t) * driven + tolls;
    const be = breakEvenOverCredit(w.cfg, t, costs, l.miles, credit);
    const sum = parts.reduce((s, [, x]) => s + x, 0);
    return { parts: [...parts, [PENDING.beRentCreditRow(Math.round(credit).toLocaleString("en-US"), rentWeekSaid(w, l, t)), be - sum]], total: be, loaded: l.miles, credit };
  }
  return { parts, total: parts.reduce((s, [, x]) => s + x, 0), loaded: l.miles };
}

function cashNowParts(w: World, c: Company, ctx: FigureCtx, total: "fee" | "lands"): Breakdown | null {
  const r = ctx.invoiceId !== undefined ? w.receivables.find((x) => x.id === ctx.invoiceId) : undefined;
  if (!r) return null;
  const rate = cashNowRate(w, c, r);
  if (typeof rate === "string") return null;
  const k = w.cfg.token.payment;
  const base = c.factoring && c.factoring.rate !== undefined ? c.factoring.rate : k.cashNow.spotPct;
  const age = Math.max(0, dayOf(w.t, w.cfg) - (r.dueDay - k.termsDays));
  const fee = r.amountFd * rate;
  const rows: Row[] = [
    { label: "The invoice", value: fd(r.amountFd) },
    { label: c.factoring ? "Your contract's rate" : "The spot rate", value: pct1(base) },
    { label: `Aging: ${age} days since it was raised`, value: pct1(rate - base) },
    { label: "The fee", value: fd(-fee) },
  ];
  return total === "fee" ? { rows: rows.slice(0, 3), total: { label: "Fee", value: fd(fee) } } : { rows, total: { label: "Lands today", value: fd(r.amountFd - fee) } };
}

/** The money event a news figure names, as books.ts kept it. */
const eventOf = (w: World, c: Company, ctx: FigureCtx): MoneyEvent | undefined => (ctx.news ? moneyEvents(w, c, ctx.news.t, 0).find((x) => x.ref === ctx.news!.ref && x.t === ctx.news!.t) : undefined);

/** Client batch W: a claim's figures, at the rate Book now takes (the sheet's), or the rate it was booked at. */
function claimParts(w: World, c: Company, ctx: FigureCtx, kind: "noShow" | "late" | "lost"): Breakdown | null {
  const l = ctx.loadId !== undefined ? w.loads.get(ctx.loadId) : undefined;
  if (!l || !w.cfg.windows || l.latestPickupT === undefined) return null;
  // Page batch P30, item 6: a booked load's claims at its own claim rate (windows.ts claimFd: Book now where a hand bid won
  // it under Book now), said so.
  const open = l.status === "open";
  const rate = open ? loadFor(w, c, l).bookNow : (l.claimRate ?? l.clearedRate);
  const k = w.cfg.windows;
  const cl = open ? claimsAt(w, l, rate) : claimsAt(w, l);
  const onBookNow = !open && l.claimRate !== undefined && Math.abs(l.claimRate - l.clearedRate) >= 0.005;
  const rows: Row[] = [{ label: onBookNow ? PENDING.explainClaimBookNow : "The load's pay", value: fd(rate * l.miles) }];
  if (kind === "noShow") return { rows: [...rows, { label: "No-show share", value: pct(k.noShowClaimShare) }], total: { label: "No-show claim", value: fd(cl.noShowFd) } };
  if (kind === "late") return { rows: [...rows, { label: "Late share", value: pct(k.lateClaimShare) }], total: { label: "Late claim", value: fd(cl.lateFd) } };
  return {
    rows: [...rows, { label: `Before ${whenAt(w, urgentFrom(w, l), true)}`, value: `${pct(k.cancelClaimShare.early)} · ${fd(cl.releaseEarlyFd)}` }, { label: "In its last rounds", value: `${pct(k.cancelClaimShare.urgent)} · ${fd(cl.releaseUrgentFd)}` }],
    total: { label: "Release now", value: fd(w.t < urgentFrom(w, l) ? cl.releaseEarlyFd : cl.releaseUrgentFd) },
  };
}

const BREAKDOWNS: Record<string, Fn> = {
  // Standing with a market's shippers (standing.ts): the scorecard's window, what it counts and what it nets.
  "shipper.standing": (w, c, ctx) => {
    const card = ctx.hub !== undefined ? standingCard(w, c, ctx.hub) : null;
    if (!card) return null;
    const h = w.cfg.standing.hits;
    const n = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
    const rows: Row[] = [
      { label: "Loads delivered", value: String(card.loads) },
      { label: "On contract (count double)", value: String(card.contractLoads) },
      { label: "On time", value: card.onTimeShare === null ? "—" : pct(card.onTimeShare) },
    ];
    if (card.claims) rows.push({ label: `Claims (−${h.claim} each)`, value: String(card.claims) });
    if (card.noShows) rows.push({ label: `No-shows (−${h.noShow} each)`, value: String(card.noShows) });
    if (card.releases) rows.push({ label: `Released (−${h.release} each)`, value: String(card.releases) });
    if (card.late) rows.push({ label: `Late (−${h.late} each)`, value: String(card.late) });
    if (card.declined) rows.push({ label: `First calls turned down (−${h.declinedFirstCall} each)`, value: String(card.declined) });
    return { rows, total: { label: `Loads as the tiers count them (tier ${card.tier} of 10)`, value: n(card.score) } };
  },
  // Client batch W: the windows' figures (the director's explain keys).
  "load.window": (w, _c, ctx) => {
    const l = ctx.loadId !== undefined ? w.loads.get(ctx.loadId) : undefined;
    if (!l || l.latestPickupT === undefined || l.latestDeliveryT === undefined) return null;
    return { rows: [{ label: "Ready", value: readyAt(w, l.readyT ?? w.t, true) }, { label: "Pick up by", value: whenAt(w, l.latestPickupT, true) }], total: { label: "Deliver by", value: whenAt(w, l.latestDeliveryT, true) } };
  },
  "claim.noShow": (w, c, ctx) => claimParts(w, c, ctx, "noShow"),
  "claim.late": (w, c, ctx) => claimParts(w, c, ctx, "late"),
  "claim.lost": (w, c, ctx) => claimParts(w, c, ctx, "lost"),
  // R9's money events. A breakdown: the terms of its odds as they stood when it was paid (wear.ts breakdownsPer1000Mi,
  // the grades of trips.ts), and the one that weighed most; under 1.25× all round, it was the base rate: bad luck.
  "news.breakdown": (w, c, ctx) => {
    const e = eventOf(w, c, ctx);
    if (!e?.why) return null;
    const k = e.why;
    const cfg = w.cfg;
    const wear = 1 - k.condition;
    const terms: { key: "worn" | "age" | "defects" | "grades"; label: string; mult: number }[] = [
      { key: "worn", label: `${NEWS.factors.condition}: ${pct(k.condition)}`, mult: 1 + cfg.breakdowns.wornMultiplier * wear * wear },
      { key: "age", label: `${NEWS.factors.age}: ${Math.round(k.odometer).toLocaleString("en-US")}`, mult: 1 + k.odometer / k.ageMi },
      { key: "defects", label: `${NEWS.factors.defects}: ${k.defects}`, mult: 1 + cfg.safety.maintenance.breakdownPerDefect * k.defects },
      ...(cfg.roads.terrain.enabled ? [{ key: "grades" as const, label: `${NEWS.factors.grades}: ${pct(k.mountainShare)}`, mult: 1 + cfg.roads.terrain.breakdownPerMountainShare * k.mountainShare }] : []),
    ];
    const top = [...terms].sort((a, b) => b.mult - a.mult)[0]!;
    const why =
      top.mult < 1.25
        ? NEWS.why.luck
        : top.key === "worn"
          ? k.canRebuild
            ? NEWS.why.worn(pct(k.condition))
            : NEWS.why.pastRebuild
          : top.key === "age"
            ? NEWS.why.age(Math.round(k.odometer).toLocaleString("en-US"))
            : top.key === "defects"
              ? NEWS.why.defects(k.defects)
              : NEWS.why.grades(pct(k.mountainShare));
    return { rows: terms.map((x) => ({ label: x.label, value: `×${x.mult.toFixed(2)}` })), total: { label: NEWS.factors.paid, value: fd(-e.fd) }, notes: [why] };
  },
  // R24: an empty run's price, by the per-mile parts of break-even (rolling.ts emptyRun): fuel, the driver's pay, tolls.
  "move.cost": (w, _c, ctx) => {
    const t = ctx.truckId !== undefined ? w.trucks.find((x) => x.id === ctx.truckId) : undefined;
    if (!t || ctx.toHub === undefined) return null;
    const r = emptyRun(w, t, t.hub, ctx.toHub);
    if (r.cash) {
      // Page batch P2, G2: the rows add to what the run takes from cash (trips.ts emptyRunCost cashFd): the driver's pay that
      // leaves the company, the tolls, and the rest (fuel with the climb and its discounts, maintenance with its tax), each in
      // whole FD; an owner's own pay for the miles stays in the company, and the note says so.
      const whole = Math.round(r.cashFd);
      const pay = Math.round(Math.max(0, r.parts.wages - r.drawFd));
      const tolls = Math.round(r.parts.tolls);
      const rows: Row[] = [
        { label: PENDING.runSheetFuel(r.mi), value: fd(whole - pay - tolls) },
        ...(pay > 0 ? [{ label: "The driver's pay", value: fd(pay) }] : []),
        ...(tolls > 0 ? [{ label: "Tolls", value: fd(tolls) }] : []),
      ];
      const notes = r.drawFd >= 0.5 ? [PENDING.runSheetOwnPay(fdFull(r.drawFd))] : [];
      return { rows, total: { label: PENDING.runSheetTotal(r.time), value: fd(whole) }, notes: [...notes, PENDING.runSheetLeftOut] };
    }
    return {
      rows: [
        { label: `Fuel, ${r.mi} mi empty`, value: fd(r.parts.fuel) },
        { label: "The driver's pay", value: fd(r.parts.wages) },
        { label: "Tolls", value: fd(r.parts.tolls) },
      ],
      total: { label: `About, ${r.time}`, value: fd(r.costFd) },
    };
  },
  "news.fine": (w, c, ctx) => {
    const e = eventOf(w, c, ctx);
    if (!e) return null;
    const why = e.sub === "shoulder" ? NEWS.why.shoulder : e.sub === "hos" || e.sub === "falselog" ? NEWS.why.hos : e.sub === "speeding" ? NEWS.why.speeding : undefined;
    return { rows: [], total: { label: NEWS.factors.paid, value: fd(-e.fd) }, notes: why ? [why] : undefined };
  },
  "news.crash": (w, c, ctx) => {
    const e = eventOf(w, c, ctx);
    return e ? { rows: [], total: { label: NEWS.factors.paid, value: fd(-e.fd) } } : null;
  },
  "news.claim": (w, c, ctx) => {
    const e = eventOf(w, c, ctx);
    return e ? { rows: [], total: { label: NEWS.factors.paid, value: fd(-e.fd) } } : null;
  },
  "truck.breakEven": (w, c, ctx) => {
    const b = breakEvenParts(w, c, ctx);
    if (!b) return null;
    const t = w.trucks[ctx.truckId! - 1]!;
    // Page batch P4, Q1: each row to the cent, the cents' remainder against the total's on the largest cost (as rolling.ts
    // wholeLine puts the whole FD's), so the rows shown add to the break-even shown; the total stays the card's.
    const cents = centsAddingTo(b.parts.map(([, x]) => x), b.total);
    const rows: Row[] = b.parts.map(([label], i) => ({ label, value: perMi(cents[i]! / 100), key: label === "Fuel" ? "pay.fuel" : label === "Maintenance" ? "pay.maintenance" : label === "Insurance" ? "pay.insurance" : label === "Tolls and climbs" ? "pay.tolls" : undefined }));
    const lessor = w.cfg.costs.npcLeaseShareOfGross;
    const fee = settlementShare(w.cfg);
    if (t.lease !== "owned" && fee > 0) rows.push({ label: WINDOWS.lessorAndFeeOffBreakEven(pct(1 - lessor - fee), pct(lessor), pct(fee)), value: "included", key: "pay.lessorShare" });
    else if (t.lease !== "owned") rows.push({ label: `÷ ${pct(1 - lessor)}, the lessor's ${pct(lessor)} off each load`, value: "included", key: "pay.lessorShare" });
    else if (fee > 0) rows.push({ label: WINDOWS.feeOffBreakEven(pct(1 - fee), pct(fee)), value: "included", key: "pay.settlement" });
    return { rows, total: { label: "Break-even", value: perMi(b.total) } };
  },
  "board.profitChip": (w, c, ctx) => {
    const b = breakEvenParts(w, c, ctx);
    const l = ctx.loadId !== undefined ? w.loads.get(ctx.loadId) : undefined;
    if (!b || !l) return null;
    const rate = ctx.fd ?? loadFor(w, c, l).bookNow;
    // Client batch 8b item 52: on a leased truck the lessor's share of what's over break-even, as the chip takes it.
    const t = ctx.truckId !== undefined ? w.trucks[ctx.truckId - 1] : undefined;
    const margin = (rate - b.total) * l.miles;
    // dispatcher.limits.rentCredit: the chip's own profit for this load (profitOver with the load, so its rent credit).
    const profit = profitOver(w, t, rate, b.total, l.miles, l);
    // The lessor's share and the settlement fee's (token.settlementFee), each its own row: together, margin less profit.
    // With the credit, the lessor's row is its share past the week's unpaid rent, less what break-even already set aside of
    // it: max(0, s × gross − credit) − max(0, s × break-even × miles − credit), the margin less the fee's row and the profit.
    const feeFd = margin * settlementShare(w.cfg);
    const lessorFd = b.credit !== undefined && t && t.lease !== "owned" ? margin - feeFd - profit : t && t.lease !== "owned" ? margin * w.cfg.costs.npcLeaseShareOfGross : 0;
    // Page batch P2, G10: the label says what the row is. With the credit, when break-even holds the lessor's share of its
    // own revenue (s × break-even × miles over the credit, economics.ts breakEvenOverCredit's second branch), the row is the
    // share of what the load pays over break-even; when the credit covers that share, break-even holds none of it and the
    // row is the share of the whole load past the credit.
    const share = w.cfg.costs.npcLeaseShareOfGross;
    const wholeLoad = b.credit !== undefined && share * b.total * l.miles <= b.credit;
    const lessorLabel = wholeLoad ? PENDING.lessorPastCredit(pct(share), Math.round(b.credit!).toLocaleString("en-US"), rentWeekSaid(w, l, t)) : PENDING.lessorOfMargin(pct(share));
    const mi = Math.round(l.miles).toLocaleString("en-US");
    if (limitsShown(w)) {
      // P5 (dispatcher preview, QA row 12): whole FD on every row, each with its sign, adding to the chip's whole profit;
      // the rounding's remainder goes on the break-even row, the largest; the heading names the loaded miles it uses.
      const gross = Math.round(rate * l.miles);
      const lessor = Math.abs(lessorFd) >= 0.5 ? -Math.round(lessorFd) : 0;
      const fee = Math.abs(feeFd) >= 0.5 ? -Math.round(feeFd) : 0;
      const whole = Math.round(profit);
      const be = whole - gross - lessor - fee;
      return {
        rows: [
          { label: aboutIf(rate, l.miles, gross, `${rate.toFixed(2)}/mi × ${mi} mi`), value: signedWhole(gross) },
          { label: aboutIf(b.total, l.miles, be, `Minus break-even ${perMi(b.total)} × ${mi} mi`), value: signedWhole(be), key: "truck.breakEven" },
          ...(lessor !== 0 ? [{ label: lessorLabel, value: signedWhole(lessor), key: "pay.lessorShare" }] : []),
          ...(fee !== 0 ? [{ label: WINDOWS.feeOfMargin(pct(settlementShare(w.cfg))), value: signedWhole(fee), key: "pay.settlement" }] : []),
        ],
        total: { label: "Profit", value: fd(whole) },
        how: PENDING.profitSheetHow(mi),
      };
    }
    // Page batch P4, Q1: the rows in whole FD adding to the Profit shown, the remainder on the break-even row (the largest),
    // as the limits' sheet above does.
    const gross = Math.round(rate * l.miles);
    const lessorW = Math.abs(lessorFd) >= 0.5 ? -Math.round(lessorFd) : 0;
    const feeW = Math.abs(feeFd) >= 0.5 ? -Math.round(feeFd) : 0;
    const wholeP = Math.round(profit);
    return {
      rows: [
        { label: aboutIf(rate, l.miles, gross, `${rate.toFixed(2)}/mi × ${Math.round(l.miles).toLocaleString("en-US")} mi`), value: fd(gross) },
        { label: aboutIf(b.total, l.miles, wholeP - gross - lessorW - feeW, `Minus break-even ${perMi(b.total)} × ${Math.round(l.miles).toLocaleString("en-US")} mi`), value: fd(wholeP - gross - lessorW - feeW), key: "truck.breakEven" },
        ...(lessorW !== 0 ? [{ label: lessorLabel, value: fd(lessorW), key: "pay.lessorShare" }] : []),
        ...(feeW !== 0 ? [{ label: WINDOWS.feeOfMargin(pct(settlementShare(w.cfg))), value: fd(feeW), key: "pay.settlement" }] : []),
      ],
      total: { label: "Profit", value: fd(wholeP) },
    };
  },
  // freight.ts clearsNear: the lane's trailing clears for this trailer, else the origin market's, else the load's own
  // reference rate; held at the load's ceiling.
  "board.clearsNear": (w, c, ctx) => {
    const x = ctx.loadId !== undefined ? w.loads.get(ctx.loadId) : undefined;
    if (!x) return null;
    const l = loadFor(w, c, x);
    const src = clearsNearSource(w, l);
    const trailer = TRAILER_NAME[l.equipment].toLowerCase();
    const label =
      src.from === "lane"
        ? `This lane, ${trailer}: ${src.n.toLocaleString("en-US")} loads cleared, with the recent ones counting most`
        : src.from === "market"
          ? `Not enough clears on this lane yet. ${w.net.hubs[l.origin]!.name}'s ${trailer} loads: ${src.n.toLocaleString("en-US")} cleared`
          : "Not enough clears yet. This load's reference rate";
    const sh = src.shares;
    const rows: Row[] = sh
      ? [
          { label: PENDING_RULES.clearsShareLane(trailer), value: `${Math.round(sh.lane * 100)}%` },
          { label: PENDING_RULES.clearsShareMarket(w.net.hubs[l.origin]!.name, trailer), value: `${Math.round(sh.market * 100)}%` },
          { label: PENDING_RULES.clearsShareRef, value: `${Math.round(sh.load * 100)}%` },
          { label: PENDING_RULES.clearsBlend, value: perMi(src.rate) },
        ]
      : [{ label, value: perMi(src.rate) }];
    if (src.capped) rows.push({ label: "Held at this load's ceiling", value: perMi(l.ceiling), key: "board.ceiling" });
    // Delivery windows: the share behind the timing clause the sheet shows (economy-windows-clearsnear-2026-11-13.md).
    const timing = clearsTiming(w, l);
    return { rows, total: { label: "Usually clears near", value: perMi(clearsNear(w, l)) }, ...(timing ? { notes: [timing.share] } : {}) };
  },
  // The truck's worth, as dealer.ts truckValue: the price new today, less the share of its life its miles used, less
  // its age, held at its floor, less wear; with the assets on, its trailer is valued on its own and added.
  "truck.value": (w, _c, ctx) => {
    const t = ctx.truckId !== undefined ? w.trucks[ctx.truckId - 1] : undefined;
    if (!t || t.lease !== "owned") return null;
    const d = w.cfg.depreciation;
    const today = dayOf(w.t, w.cfg);
    const years = Math.max(0, today - t.builtDay) / w.cfg.time.daysPerSeason;
    const assets = w.cfg.assets.enabled;
    const P = assets ? w.cfg.dealerFd.tractor[t.tier] * w.dealerIndex.tractor[t.tier] : dealerPrice(w, t);
    const life = assets ? tractorLifeUsed(w.cfg, t) : t.odometer / d.lifetimeMiles;
    const floor = assets ? w.cfg.assets.tractor.scrapShare : d.floorPct;
    const raw = 1 - life - years * d.perYear;
    const left = Math.max(floor, raw);
    const wear = left * d.conditionWeight * (1 - condition(w.cfg, t));
    const rows: Row[] = [
      { label: assets ? "The tractor new today" : "Price new today", value: fd(P) },
      { label: `Minus miles: ${Math.round(t.odometer).toLocaleString("en-US")} mi, ${pct(life)} of its life`, value: fd(-P * life) },
      { label: `Minus age: ${years.toFixed(1)} years`, value: fd(-P * years * d.perYear) },
      ...(raw < floor ? [{ label: `Held at its floor, ${pct(floor)} of new`, value: fd(P * (floor - raw)) }] : []),
      { label: `Minus wear: condition ${pct(condition(w.cfg, t))}`, value: fd(-P * wear) },
    ];
    const tr = assets && t.trailerId ? w.trailers[t.trailerId - 1] : undefined;
    if (tr) rows.push({ label: "Its trailer, valued the same way", value: fd(trailerValue(w, tr)) });
    return { rows, total: { label: "Worth", value: fd(truckValue(w, t)) } };
  },
  // Cash it now (receivables.ts cashNowRate): the invoice, the rate's parts with this invoice's days, the fee and what lands.
  "invoice.cashNowFee": (w, c, ctx) => cashNowParts(w, c, ctx, "fee"),
  "invoice.cashNowLands": (w, c, ctx) => cashNowParts(w, c, ctx, "lands"),
  "money.cash": (w, c) => ({ rows: [], total: { label: "Cash", value: fd(w.ledger.balance(companyAccount(c.id))) } }),
  // The hold toward the player's own truck (the director's row 2): what each leased truck has held, against what its lease asks.
  "truck.leaseDeposit": (w, c) => {
    const k = w.cfg.freeEntry.leases.byValue;
    const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.lease === "npc" && t.depositDueFd > 0.005);
    if (!trucks.length) return null;
    const held = trucks.reduce((s, t) => s + t.depositFd, 0);
    return {
      rows: [
        { label: "Held from each leased load, until the deposit is full", value: pct(k.escrowShareOfPay) },
        ...trucks.map((t) => ({ label: trucks.length === 1 ? `Held so far, of ${fd(t.depositDueFd)}` : `Truck #${t.id}, of ${fd(t.depositDueFd)}`, value: fd(t.depositFd) })),
      ],
      total: { label: "Held toward your truck", value: fd(held) },
    };
  },
  "guide.cushion": (w, c) => {
    const cu = cushion(w, c);
    return {
      rows: [
        { label: "Cash", value: fd(cu.cashFd), key: "money.cash" },
        { label: `Average weekly spending, last ${w.cfg.guide.cushionAvgWeeks} weeks`, value: fd(cu.avgWeeklyFd) },
      ],
      total: { label: "Cushion", value: cu.weeks === null ? "no spending yet" : `${cu.weeks.toFixed(1)} weeks` },
    };
  },
  "guide.debtCountdown": (w, c) => {
    const d = debtCountdown(w, c);
    const cashFd = w.ledger.balance(companyAccount(c.id));
    // The writer's §15 item 4: with insolvency.countReserve (and the Reserve on), the check reads cash and the Reserve
    // together, and what's settling out of it (solvency.ts windUpFd); the rows say so. Page batch P30, item 3: with the
    // wind-up settling in full, a person's company's check also counts the lessor's deposit (leaseDepositFd): its own row.
    const parts = windUpParts(w, c);
    return {
      rows: [
        { label: "Cash", value: fd(cashFd), key: "money.cash" },
        ...(parts.reserve ? [{ label: FIXES.explainReserveRow, value: fd(reserveHeldFd(w, c.id)) }] : []),
        ...(parts.depositFd > 0 ? [{ label: PENDING.explainDepositRow, value: fd(parts.depositFd), key: "truck.leaseDeposit" }] : []),
        ...(parts.count > 1 ? [{ label: parts.count === 2 && parts.reserve ? FIXES.explainTogetherRow : `${parts.words} together`, value: fd(windUpFd(w, c)) }] : []),
        { label: "Debt limit", value: fd(-w.cfg.insolvency.debtLimitFd) },
        { label: "Next weekly check", value: weekdayDate(d.nextDay) },
      ],
      total: { label: "Weekly checks in debt", value: `${d.n} of ${d.of}` },
    };
  },
  "guide.gapToTruck": (w, c, ctx) => {
    // The one figure (nexttruck.ts goalGap, figures.ts truckNeed): the goal truck's parts at signing, less what's held toward
    // it and the cash, as Money's "What it takes" and the Dealer's say it.
    const gg = goalGap(w, c);
    if (!gg) return null;
    const g = gg.goal;
    const held = g.need?.depositFd ?? 0;
    return {
      rows: [
        ...g.parts.map(([label, v]) => ({ label, value: fd(v) })),
        { label: "What it takes at signing", value: fd(gg.gapFd > 0 ? wholeUp(g.ofFd) : g.ofFd), key: "loan.cashNow" },
        // The hold toward the truck counts in full when you buy (QA's rows 2/4 replay: the row was missing).
        ...(held > 0.5 ? [{ label: "Minus what's held toward your truck", value: fd(-held), key: "truck.leaseDeposit" }] : []),
        { label: "Minus your cash", value: fd(-(gg.gapFd > 0 ? wholeDown(g.haveFd - held) : g.haveFd - held)) },
      ],
      total: { label: (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "owned") ? "Gap to the next truck" : PENDING.firstTruckName, value: fd(gg.toGoFd) },
      notes: [`The truck: ${g.name}, ${g.sub}, at ${fd(g.priceFd)}.`, ...(g.need?.downLine ? [g.need.downLine] : []), ...(ctx.notes ?? [])],
    };
  },
  "loan.cashNow": (w, c, ctx) => {
    if (ctx.fd === undefined) return null;
    const p = buyPlan(w, c, ctx.fd, ctx.replacing ?? false, ctx.truck, ctx.buying, ctx.sale);
    if (!p.loan) return null;
    // costs.newEquipmentTax.financed: the tax is in the loan, so it isn't cash now; the note says where it is.
    const inLoan = p.loan.taxInFd > 0.5;
    const taxes = inLoan ? null : taxLines(w, p, "Sales tax");
    // equipmentFinance.purchase.loanOnValue: written on less than the price, the rest of it is cash, and that part's tax.
    const rest = p.loan.restFd > 0.005;
    const taxLeft = inLoan ? p.newTax.totalFd - p.loan.taxInFd : 0;
    return {
      rows: [
        { label: inLoan && !rest ? "Down payment, on the price and the new equipment tax" : "Down payment", value: fd(p.loan.down), key: "loan.downPayment" },
        ...(rest ? [{ label: "The rest of the price, in cash", value: fd(p.loan.restFd) }] : []),
        { label: "Loan stake", value: fd(p.loan.stake) },
        ...(taxes ?? [["Sales tax", `${fd(p.tax)} FD`]]).map(([label, value]) => ({ label, value: value.replace(/ FD(?=:|$)/, "") })),
        ...(taxLeft > 0.5 ? [{ label: "New equipment tax, the part not in the loan", value: fd(taxLeft) }] : []),
        ...(p.deposit > 0.5 ? [{ label: "Minus your lease deposit", value: fd(-p.deposit), key: "truck.leaseDeposit" }] : []),
      ],
      total: { label: "Cash needed now", value: fd(p.loan.why === "short" ? wholeUp(p.loanNowFd ?? 0) : p.loanNowFd ?? 0) },
      ...(inLoan || rest
        ? {
            notes: [
              ...(rest ? [DEALER.lentOn(...lentWords(p.loan))] : []),
              ...(inLoan ? [taxLeft > 0.5 ? `Of the new equipment tax, ${fd(p.loan.taxInFd)} is in the loan, so you pay that part off every week along with the price.` : `The new equipment tax, ${fd(p.loan.taxInFd)}, is in the loan, so you pay it off every week along with the price.`] : []),
            ],
          }
        : {}),
    };
  },
  "pay.lessorShare": (w, _c, ctx) => {
    if (ctx.fd === undefined) return null;
    const head = [{ label: "What the load paid", value: fd(ctx.fd) }, { label: "× the lessor's share", value: pct(w.cfg.costs.npcLeaseShareOfGross) }];
    // Page batch P8, item 1: the pay card's row when a part of the share paid the week's lease minimum: the whole share (the
    // row's figure plus that part, the card's own whole FD), the part, and what is left, the row's figure, as the total.
    if (ctx.minimum !== undefined && ctx.total !== undefined) {
      return {
        rows: [...head, { label: PENDING.lessorSheetShare, value: fd(ctx.total + ctx.minimum) }, { label: PENDING.lessorSheetMinimum, value: fd(-ctx.minimum) }],
        total: { label: PENDING.lessorSheetCounted, value: fd(ctx.total) },
      };
    }
    return { rows: head, total: { label: "The lessor's share", value: fd(ctx.total ?? ctx.fd * w.cfg.costs.npcLeaseShareOfGross) } };
  },
  "standing.onTime": (_w, c) => ({ rows: [{ label: "Loads on time", value: String(c.onTime) }, { label: "Loads delivered", value: String(c.delivered) }], total: { label: "On time", value: c.delivered ? pct(c.onTime / c.delivered) : "—" } }),
  "standing.reputation": (w, c) => {
    const k = w.cfg.reputation;
    // reputation.threeParts: the three parts, each with what it takes off.
    if (threePartsOn(w)) return { rows: reputationRows(w, c), total: { label: "Reputation", value: pct(c.reputation) } };
    return {
      rows: [
        { label: "Loads on time", value: String(c.onTime) },
        { label: "Loads delivered", value: String(c.delivered) },
        // Client batch X2 (QA's batch X re-check, item 6): a release or a no-show counts against it (Company.failed), so the
        // rows reach the figure shown: (on time + smoothing) ÷ (delivered + released or not picked up + smoothing).
        ...(windowsOn(w) || (c.failed ?? 0) > 0 ? [{ label: WINDOWS.repFailedRow, value: String(c.failed ?? 0) }] : []),
        { label: `Smoothed by ${k.priorLoads} loads at`, value: pct(k.start) },
      ],
      total: { label: "Reputation", value: pct(c.reputation) },
    };
  },
  "intel.creditBand": (w, c) => {
    const s = Math.round(creditScore(w, c));
    const band = creditBand(s);
    const cut: Record<string, string> = { A: "80 and up", B: "65–79", C: "50–64", D: "35–49", E: "under 35" };
    return { rows: [{ label: `${band} is ${cut[band]}. You're at`, value: String(s) }], total: { label: "Credit", value: band } };
  },
};

/**
 * The sheets of the figures LANES Pro shows, and of the kept cash line every company has where Pro shows (ui/pro/): what a
 * figure is and why it matters, how it is counted with one honest limit, and what moves it. The sheet reads its entries from
 * the copy files' tables (ui/Explain.tsx), so these join copy-pending.ts's here. No key of theirs is in another table.
 */
export const PRO_EXPLAIN: Record<string, { what: string; how: string; moves: string }> = {
  "pro.cash": { what: "Your cash at the end of each day, as far back as the line goes.", how: "It takes one point a day from the record, plus what you have now. A day that wasn't recorded leaves a gap.", moves: "The same things that move your cash, seen over time." },
  "pro.rate": {
    what: "The average price per mile that loads out of this city were first posted at. It shows you what this place usually pays.",
    how: "Every row averages the loads posted in that time, at their first price. A load that waits can cost more later, so the board can show higher prices than these.",
    moves: "The season, and how many trucks are around.",
  },
  "pro.ratio": {
    what: "How many loads there were for each truck. The higher it is, the easier it is to find a load there.",
    how: "Today's figure is from the last round. The older ones average the figure at the end of each recorded day, so a busy morning can be missing from them.",
    moves: "More freight raises it. More trucks heading there bring it down.",
  },
  "pro.way": {
    what: "Where this city's loads per truck have been going. It helps you tell a busy week from a busy day.",
    how: "I compare the last 7 days with the 21 days before them. At least 15% more, and at least 0.15 more loads per truck, is heating up. The same move the other way is cooling off. Anything else is steady. On the move, higher up, compares the last round with about a week, so the two can disagree.",
    moves: "The season, new trucks coming in, and trucks leaving. It says what happened, not what will happen.",
  },
  "pro.laneRate": {
    what: "The average rate per mile that loads on this lane went for. It gives you something to hold today's price against.",
    how: "It counts only the days when 5 or more loads went on the lane, because a couple of loads can't show you a rate. Loads given to one carrier under a contract aren't in it.",
    moves: "The season, and how many carriers want the lane.",
  },
  "pro.round": {
    what: "How many of your bids won at this round. Under it is each bid, what came of it, and the load's Book now, which is what it cost to take it on the spot.",
    how: "A round compares each bid's price, the carrier's record, the empty miles to the pickup, and whether it's their home market. The reason you see is the one that helped the winner most, worked out right after the round. A bid isn't counted if its truck won another load at this round, or if another of your trucks won that load.",
    moves: "Your price, your on-time record, and how close your trucks are.",
  },
  "pro.win": {
    what: "The share of your bids that won. It tells you whether your prices fit the market.",
    how: "Once a truck wins a load, its other bids at that round can't win, so they aren't counted. With only a few bids, this can swing a lot.",
    moves: "Your price next to Book now, your on-time record, and how close your trucks are.",
  },
  "pro.haulProfit": {
    what: "What the loads made after their own costs. It's the Profit on your pay cards, added up.",
    how: "Each load counts for the truck that hauled it and the driver in the seat. With two people in a truck, it counts for the main driver. Weekly bills, repairs, quick pay and factoring fees, and empty runs without a load at the end aren't in it.",
    moves: "What the loads pay, the empty miles before them, and the price of fuel.",
  },
  "pro.haulEmpty": {
    what: "The share of the miles that were driven empty. You only get paid for the loaded ones.",
    how: "It's the empty miles to each pickup, divided by all the miles for those loads. An empty run without a load at the end isn't in it, so the real share can be higher.",
    moves: "How close the next pickup is to your last drop-off.",
  },
  "pro.haulIdle": {
    what: "How long a truck stood without a load, added up in days. A truck that stands still earns nothing, and its weekly bills keep coming.",
    how: "I count the hours a truck was waiting, parked or without a driver, and 24 of them make a day. Days off at home and time in the shop aren't in it. A driver gets the days of the truck they were in at the end of each day.",
    moves: "Loads close to where the truck gets empty, and a driver in every seat.",
  },
  "pro.haulCost": {
    what: "The cost per mile, and what the money went to.",
    how: "It's the costs on your pay cards, divided by all the miles for those loads, empty ones too. Driver pay includes your own when you drive. Upkeep is the wear on the truck, charged by the mile. The settlement fee is what the freight payment network keeps from each load's pay. A lessor's share counts only past the part that paid the week's lease minimum. Every part is rounded, so they can miss the total by a cent.",
    moves: "The price of fuel, the tolls on your lanes, and how many miles are empty.",
  },
  "pro.payRate": {
    what: "What this payer's loads paid per loaded mile.",
    how: "It's the pay for the loads you delivered in these days, divided by their loaded miles. It's the pay before costs, and empty miles and detention aren't in it. Short lanes often pay more per mile than long ones, so compare with care.",
    moves: "The lanes you haul for them, and the season.",
  },
  "pro.payDays": {
    what: "How many days went by between the delivery and the money, on average.",
    how: "It counts the invoices paid in these days, whenever the load was delivered. An invoice that isn't paid in full yet doesn't count, and neither does a load that was paid on delivery.",
    moves: "Their payment terms, and whether they have the cash on the day an invoice is due.",
  },
  "pro.payLate": {
    what: "How many of their invoices came in late, out of the ones that were settled in these days.",
    how: "An invoice is late if the money came after its due day, or if they held back part of it first. One they never finished paying counts as late too. An invoice that's still open isn't counted until it's settled.",
    moves: "Whether they have the cash on the day an invoice is due.",
  },
  "pro.payLost": {
    what: "Money this payer owed you that you won't get, because the company was liquidated or left the market.",
    how: "It's what they were holding back of your invoices at that moment. If they had already paid you a piece of what they held back, the rest of that invoice isn't in here.",
    moves: "How many payers you depend on. Cashing an invoice early, or getting paid on delivery, leaves less waiting.",
  },
  "pro.lostLoads": {
    what: "The loads on this lane that they won at a round where you bid too. It shows you where you both want the same freight.",
    how: "Each load counts once, even if several of your trucks bid on it. It counts only if one of those trucks didn't win anything else at that round, because a truck can't haul two loads at once.",
    moves: "Your price, your on-time record, and how close your trucks are.",
  },
  "pro.lostRate": {
    what: "The average rate per mile they won those loads at.",
    how: "It's the winning rate that your own results showed you after each round, averaged over the loads. It's the only bid of theirs I know. A carrier's losing bids stay private.",
    moves: "Their price, and how many carriers want the lane.",
  },
  "pro.lostBid": {
    what: "What you bid on those same loads, on average.",
    how: "If several of your trucks bid on a load, I take the lowest bid that could have won. The lowest bid doesn't always win: a round also looks at the carrier's record, the empty miles to the pickup, and whether it's their home market.",
    moves: "The prices you bid by hand, and your standing orders.",
  },
  "pro.aheadNow": {
    what: "The company's cash right now. Everything else in this picture starts from it.",
    how: "It's the same cash you see at the top of the screen. Your Reserve, your stake and the money you're still owed aren't in it.",
    moves: "Every load that pays you, and every bill.",
  },
  "pro.aheadLow": {
    what: "The least cash you'd have at the end of any day on the solid line, and which day that is. It shows you when things are tightest.",
    how: "I start from your cash now and add or take off each thing on its day. Loads you haven't delivered and your trucks' costs on the road aren't in it, so the real low point can be higher or lower, or on another day.",
    moves: "Every load that pays you before that day.",
  },
  "pro.aheadEnd": {
    what: "The cash you'd have at the end of the picture if nothing happened but what's already on your books. It's the end of the solid line.",
    how: "It's your cash now, plus everything here that comes in, minus everything that goes out. A company that keeps hauling gets paid for more loads and spends more on the road, and a truck that sits unused costs a little too, so you'll almost never land right on this.",
    moves: "New loads, new trucks, new loans and new hires all put more dates on your books.",
  },
  "pro.aheadGuess": {
    what: "My guess at the cash you'd have at the end of the dashed line, if each week goes like a typical one from your last four.",
    how: "For each of your last four full weeks, I take the cash you kept and add the change in what you're owed. I leave out the best week and the worst one, and the average of the other two is a typical week. That way one big repair or one lucky load barely moves the line. Your open invoices, bills and loan payments are already part of weeks like that, so I don't add them again. The holding cost isn't in those weeks. It comes off at each weekly check, on the cash this line has by then. The weekly fee, a yearly permit, Reserve money on its way and lease rent go in on their own days. Today counts only for the hours it has left.",
    moves: "Better or worse weeks, and anything new you take on, like a truck, a hire or a loan.",
  },
  "pro.aheadPayback": {
    what: "How many weeks it would take this truck to earn back its price, if it earns what your trucks earned in the last four weeks. It's a guess.",
    how: "I divide the price, with tax, by the profit one of your trucks made in a week: what the loads paid, less what it cost to run them. It's counted the same way as the profit on Staff, over the last 28 days. If the lessor took a share of those loads, I add it back, because a truck you own keeps it. Your weekly bills, loan interest and the weekly fee aren't in it, so the real wait can be longer. What the truck is still worth when you sell it isn't in it either.",
    moves: "The price of the truck, and how well your trucks are doing now.",
  },
  "pro.aheadBuy": {
    what: "About what this truck would cost you in a week if you bought it, for the costs that change with owning.",
    how: "It's the first loan payment, if the lender would finance this truck today, plus one more truck on your liability insurance, plus damage insurance on its price, plus upkeep and the repairs to expect at the miles your trucks ran in a week. The loan payment gets a little smaller every week and then ends. The down payment and the taxes are paid once, so they aren't in it.",
    moves: "The truck's price, age and miles, your credit, and how far your trucks run.",
  },
  "pro.aheadLease": {
    what: "About what a truck from the lessor would cost you in a week, for the costs that change with leasing.",
    how: "The lessor takes a share of what the truck's loads pay, and at least a weekly minimum, so I use whichever is more at what one of your trucks brought in. Then I add one more truck on your liability insurance, and upkeep at the miles your trucks ran. The lessor pays for the repairs. The deposit isn't in it, because you get it back when you return the truck.",
    moves: "What your loads pay, and how far your trucks run.",
  },
  "pro.ahead.invoice": {
    what: "The money you're owed for loads that are already delivered.",
    how: "Each invoice counts in full on its due day, and lands as that day starts. Invoices you cashed early or sold to a factor aren't here, because you've already been paid for them.",
    moves: "Each load you deliver on terms adds one. Cashing one takes it out.",
  },
  "pro.ahead.reserve": {
    what: "Money you've already asked to take out of the Reserve, on its way to your cash.",
    how: "Only a withdrawal you've made counts, on the day it lands. What's still in the Reserve isn't here.",
    moves: "Withdrawing more from the Reserve.",
  },
  "pro.ahead.rent": {
    what: "The weekly rent other carriers pay you for trucks you've leased out to them.",
    how: "It counts each weekly payment until the lease's minimum term is over, less the settlement fee. After that the truck can come back any day, so I stop counting.",
    moves: "Leasing out another truck, or getting one back.",
  },
  "pro.ahead.bills": {
    what: "What the company pays at every weekly check: things like insurance, the yard, truck and trailer rent, and your dispatchers.",
    how: "The first one is the coming check as it stands now. The later ones repeat the bills you have today, with a leased truck's full weekly minimum, because no new load is there to pay part of it. Money lists them one by one.",
    moves: "Every truck, trailer, hire or building you add or let go.",
  },
  "pro.ahead.holding": {
    what: "A weekly charge on cash above what you need to run the company.",
    how: "It's worked out on the cash this picture has on the night of each weekly check. Real cash will be different once you haul and spend, so this one moves the most.",
    moves: "Putting cash to work, or into the Reserve, makes it smaller.",
  },
  "pro.ahead.loan": {
    what: "The weekly payments on your truck loans, until each one is paid off.",
    how: "Each payment is a piece of the loan plus a week of interest, so it gets a little smaller every week. If the cash isn't there on the night of a weekly check, the payment is missed and the interest is added to what you owe. This picture doesn't show that, or a loan's stake coming back when it's paid off.",
    moves: "Borrowing more, or paying a loan off early.",
  },
  "pro.ahead.fee": {
    what: "The fee for playing, on each day it falls due.",
    how: "The next one goes by the most trucks you've run this fee week, and the later ones by the trucks you have today. Weeks you've paid ahead come off first. The FD is at today's price, and it's here even if you chose to pay it yourself. If the cash can't cover it that night, nothing is taken and it stays due. This picture doesn't show that.",
    moves: "How many trucks you run, and the dollar price of FD.",
  },
  "pro.ahead.tax": {
    what: "The fuel tax on the fuel you've burned this month so far, due when the month closes.",
    how: "Only fuel you've already burned counts. The more you drive before the month closes, the bigger the real bill is. Later months have no fuel on record yet, so they aren't here.",
    moves: "Every mile your trucks run, and the hours they idle.",
  },
  "pro.ahead.permit": {
    what: "The yearly permit that lets the company stay in business.",
    how: "It's due on the last night of the game year, and it's only here when that night is inside the picture.",
    moves: "Nothing you do. It's the same for every company of your kind.",
  },
  "pro.ahead.carriers": {
    what: "What your brokerage owes carriers for loads they've already delivered for you.",
    how: "Each one counts in full on its due day, and goes out as that day starts.",
    moves: "Each load a carrier delivers for you adds one.",
  },
  "pro.reportCash": {
    what: "The cash the company had at the end of that day.",
    how: "The one at the start is from the night before these four days, and the one at the end is from the last night. Your Reserve, your stake and the money you're owed aren't in them.",
    moves: "Every load that pays you, and every bill.",
  },
  "pro.reportIn": {
    what: "What the company was paid in these four days.",
    how: "It counts pay on the day the money came, so a load you delivered weeks ago can be in it, and a load from these four days may not be yet. Fees for getting paid early and for moving money between your two companies are already taken off. Not in it: loans, trucks you sold, rent another company pays you for a truck, and money from your Reserve or your brokerage. They're under Everything else.",
    moves: "Invoices getting paid, and loads that pay on delivery.",
  },
  "pro.reportOut": {
    what: "What it cost to run the company in these four days.",
    how: "It's fuel, driver pay, tolls, repairs, insurance and your other bills, the weekly holding cost, every loan payment, and the tax on a truck you buy. Not in it: the truck itself, the weekly fee, rent you pay another company for a truck, insurance from the players' pool, and money you move to your brokerage. They're under Everything else. Each figure is rounded, so the list can be off by 1 or 2 FD.",
    moves: "How far your trucks run, and which weekly bills fell in these four days.",
  },
  "pro.reportElse": {
    what: "The rest of what changed your cash between the two nights.",
    how: "It's trucks you bought or sold, money you borrowed, your weekly fee, deposits, and FD you moved to or from your Reserve, your stake or your brokerage. Rent between companies for a truck is in it too, paid or received, and so is insurance from the players' pool.",
    moves: "The big decisions, more than the daily work.",
  },
  "pro.reportOwed": {
    what: "How much the money you're waiting for went up or down between the two nights. When it goes up, your cash hasn't caught up with your work yet.",
    how: "It's your open invoices at the end, minus your open invoices at the start. If your company owed other companies money, I take that off on both nights.",
    moves: "Each load you deliver on terms adds to it, and each invoice that gets paid takes some away.",
  },
  "pro.reportPaid": {
    what: "What the loads paid, before any costs.",
    how: "It counts loads by the day they were delivered, even if the money hasn't come yet. Pay for time at the dock, called detention, is in it. Where a lane is named, it's that one load.",
    moves: "The lane, the season, and the price the load was won at.",
  },
  "pro.reportProfit": {
    what: "What was left of the pay after the cost of hauling. It's the same Profit you see on your pay cards and in Trucks and people on Staff.",
    how: "The costs are driver pay, fuel, tolls, upkeep, the lessor's share and the settlement fee, for the empty miles to the pickup too. Weekly bills and repairs aren't in it. The best and the weakest load are picked by this figure.",
    moves: "What the loads pay, the empty miles before them, and the price of fuel.",
  },
  "pro.reportRate": {
    what: "What this load paid for each loaded mile.",
    how: "It's the load's pay divided by its loaded miles. Empty miles and pay for time at the dock aren't in it. Short lanes often pay more per mile than long ones.",
    moves: "The lane, the season, and the price the load was won at.",
  },
  "pro.reportIdle": {
    what: "How long this truck stood without a load in these four days, added up. I only list trucks that stood for a full day or longer.",
    how: "I count the hours a truck was waiting, parked or without a driver, and 24 of them make a day. Days off at home and time in the shop aren't in it.",
    moves: "Loads close to where the truck gets empty, and a driver in every seat.",
  },
  "pro.reportFuel": {
    what: "About what the truck's engine burned while it stood.",
    how: "It's those idle days times a day of idling at today's fuel price, as if the driver was waiting in the truck the whole time. It's fuel only. Per diem for the driver isn't in it, and neither are your weekly bills.",
    moves: "The price of fuel, and how long the truck waits.",
  },
  "pro.reportDue": {
    what: "What's coming in minus what's going out on these dates.",
    how: "It's the same list you see on Finance, in Your money, further ahead. Loads you haven't delivered yet aren't in it, and neither is what your trucks will spend on the road.",
    moves: "New loads, new hires and new loans all put more dates on your books.",
  },
  "pro.lotGone": {
    what: "How many trucks left the used lot in these days.",
    how: "It counts trucks a lender took back, and trucks a company sold off while it was closing down. A truck counts once it's gone, whether somebody bought it or it was taken down. The trucks on the dealer's Used floor aren't in it.",
    moves: "How many companies fall behind on their loans or close.",
  },
  "pro.lotTypical": {
    what: "The price in the middle: half of these trucks were last listed for more than this, and half for less.",
    how: "It uses each truck's last price before it left. With only a few trucks on record, one odd price can move it a lot.",
    moves: "The age and miles of the trucks that come up, and how long they wait.",
  },
  "pro.lotDays": {
    what: "How long a truck was listed before it left the lot.",
    how: "It's the days from the day it was listed to the day it was gone. For a group of trucks, it's the average.",
    moves: "The price it starts at, and who's shopping.",
  },
  "pro.lotAsk": {
    what: "The price this truck was listed at when it left the lot.",
    how: "If somebody bought it, this is about what they paid before tax. The record doesn't say whether anybody did, so treat it as an asking price.",
    moves: "A price on the lot only goes down until the truck is gone.",
  },
  "pro.lotFirst": {
    what: "The price this truck had when it first went on record. Next to the last price, it shows you how far it came down.",
    how: "For a truck that was already listed when the record began, it's the price on that day, so it may have started higher.",
    moves: "What the truck is worth, and who's selling it.",
  },
  "pro.lotNow": {
    what: "What this truck is listed at right now. It's the same price you see on the Listed floor.",
    how: "Tax and a loan's down payment aren't in it. Press See it for everything it costs to buy.",
    moves: "A price on the lot drops as the weeks go by, and the truck is gone once somebody buys it.",
  },
};
Object.assign(PENDING_EXPLAIN, PRO_EXPLAIN);

/** The first month's figure keys (the writer's table): what the coverage test holds the screens to. */
export const FIRST_MONTH_KEYS = (cfg: Parameters<typeof EXPLAIN>[0]): string[] => Object.keys(EXPLAIN(cfg)).filter((k) => !k.endsWith(".other"));

/**
 * What the game's dealer takes off a truck's price for this company, in sentences: its fleet's discount (engine scale.ts)
 * and its staking lock's (staking.ts peekDiscount, on one FD its rate). None for a company with neither.
 */
export function priceOff(w: World, c: Company): string[] {
  const share = (x: number): string => `${Number((x * 100).toFixed(2))}%`;
  const fleet = scaleDiscount(w, c);
  const lock = peekDiscount(w, c, 1);
  const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").length;
  return [...(fleet > 0 ? [DEALER.fleetOff(share(fleet), trucks)] : []), ...(lock > 0 ? [DEALER.lockOff(share(lock), fleet > 0)] : [])];
}

/** The breakdown for a figure, or null: another company's never has one; a key without a function has its sentences alone. */
export function breakdown(w: World, c: Company, key: string, ctx: FigureCtx): Breakdown | null {
  if (key.endsWith(".other")) return null;
  if (ctx.parts) return ctx.parts;
  const f = BREAKDOWNS[key];
  return f ? f(w, c, ctx) : null;
}
