import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { apCapBlock, brokerageLog, tenderedRate, uncoveredHubsFor, brokerApFd, brokerBooks, contractOn, postedBondFd, type Action, brokerLicensed, canFormBrokerage, companyAccount, creditBand, crewed, dayOf, fallOffShareOf, laneRate, handReachMi, ownBand, emptyMiles, type Company, type Load, type World } from "@lanes/engine";
import { BROKERAGE, FINANCE } from "../../copy.js";
import { DESK } from "../../copy-broker.js";
import { hasTwo, kindInView, switchCompany } from "../../companies.js";
import { cls, fdFull, hhmm, pct, profitSigned, shortDate, TRAILER_NAME } from "../../format.js";
import { FIXES } from "../../copy-fixes.js";
import { MonthReports, MonthSoFar } from "../MonthReport.js";
import { PENDING } from "../../copy-pending.js";
import { nextRoundHour } from "../../logic.js";
import { clearsNear } from "../../board.js";
import { bumpData, isPhone, me, openIntel, order, S, setTab, toast, useData } from "../../state.js";
import { layerDay } from "../../tabs.js";
import type { ComponentChildren } from "preact";
import { Btn, Card, Kv, Num, Panel } from "../bits.js";
import { confirmAct } from "../Confirm.js";
import { InvoiceRows } from "./CashNow.js";
import { ProgressBar } from "./Rolling.js";
import { NAME_MAX, NameField, nameOf, Switch } from "../fields.js";
import { brokerMarketIuliia, brokerMarketLine, brokeragePathLine } from "../../brokersignal.js";
import { callBackSheetLine } from "../../owedui.js";
import { brokerageClosing, spanLabel } from "../../windowsui.js";
import { help, type HelpKey } from "../../helplines.js";
import { SHUT } from "../../help/office.js";
import { BackButton } from "../Back.js";
import { LEAST_FOR_RAISE, cleanLoads, fallOffSaid, fallOffVaries, tenderReach, tenderWalk } from "../../brokerrules.js";
import { START_MARGIN, deskHaulers, deskMargin, deskMoney, deskFloor, deskResults, deskToday, deskWalk, fallOffOf, orderDeclines, raiseLine, raisedOn, shipperPays, ticketOf, trucksNear, vetShutsAll, walkOf, type RaiseLine } from "../../brokerdesk.js";
import { DEVICE } from "../../copy-server.js";
import { olderThanNotes, partlyCounted, sinceDate } from "../../server/notes.js";
import { CountedSince } from "../CountedSince.js";

/**
 * A player's brokerage (specs/brokerage-rule.md, brokerage-ux.md draft 2, the writer's brokerage-strings.md), on the
 * engine's rule (brokerage.ts): starting one from the carrier, its bar (Book · Carriers · Money · More), Move money
 * between the owner's two companies, and Pass to the brokerage on the carrier's direct-contract tender. Behind
 * `brokerage.enabled`; with it off none of this is reachable.
 *
 * Book is the broker's desk: the day's margin and the money in one card, one warning with its button, the loads to
 * decide and those on the board as tickets (the spread big, a rail of what the shipper pays, what trucks ask and what
 * you pay), and the run of loads covered and lost (brokerdesk.ts).
 */

const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
const fd = (x: number): string => fdFull(x);
const lane = (w: World, l: Load): string => `${w.net.places[l.originPlace]!.name} → ${w.net.places[l.destPlace]!.name}`;
const rate = (x: number): string => x.toFixed(2);

/**
 * Why the owner's carrier can't take a tender now, in the writer's words, or null (brokerage-ux.md section 7): the same
 * test as the carrier's own tender card, an idle crewed truck of the trailer within reach of the pickup.
 */
export function carrierCantTake(w: World, carrier: Company, load: Load): string | null {
  if (carrier.authority.status !== "active" || carrier.liquidatingSince !== null) return BROKERAGE.refuseCarrierCant(carrier.name, "its authority isn't active");
  const free = (w.trucksByCompany.get(carrier.id) ?? []).some((t) => t.status === "idle" && crewed(t) && t.trailer === load.equipment && emptyMiles(w, carrier, t.place, load.originPlace) <= handReachMi(w, carrier, t));
  return free ? null : BROKERAGE.refuseNoTruck(carrier.name);
}

/** What the standing order's "offer first" finds at the window's end (brokerage.ts holdsAtEnd): an idle crewed truck of the trailer at the pickup's hub. */
const ownFirstFinds = (w: World, carrier: Company, load: Load): boolean =>
  (w.trucksByCompany.get(carrier.id) ?? []).some((t) => t.status === "idle" && t.driverId !== 0 && t.trailer === load.equipment && t.hub === load.origin);

/** The rate a load was offered to the own carrier at, once that tender lapsed and it went to the board (S4; the engine's Load.ownTenderLapsed). */
const lapsedAt = (l: Load): number | undefined => l.ownTenderLapsed;

/** The brokerage's loads by state: offered (held), tendered to its own carrier, on the board, moving (S1: posted and offered are two counts). */
export function bookStates(w: World, c: Company) {
  const mine = [...w.loads.values()].filter((l) => l.brokerId === c.id);
  const open = mine.filter((l) => l.status === "open");
  return {
    mine,
    held: open.filter((l) => l.hold?.brokerId === c.id),
    tendered: open.filter((l) => !l.hold && l.ownTenderRate !== undefined && l.tenderedTo !== 0),
    onBoard: open.filter((l) => !l.hold && !(l.ownTenderRate !== undefined && l.tenderedTo !== 0)),
    moving: mine.filter((l) => l.status === "assigned" || l.status === "inTransit"),
  };
}

/** A new brokerage's first-year surety premium and its credit band: it starts with its own credit (credit.ts, a new record). */
function newSurety(w: World): { fd: number; band: string } {
  const k = w.cfg.token.credit;
  const score = Math.max(0, Math.min(100, k.base + k.recordPoints * k.newRecord));
  const [best, worst] = w.cfg.permits.suretyPctPerYear;
  return { fd: w.cfg.permits.brokerBondFd * (worst - (worst - best) * (score / 100)), band: creditBand(score) };
}

/** The tab More opens: "Start a brokerage" from its layer, or, once started, the switch to it. */
export function BrokerageTab(): JSX.Element {
  useData();
  const g = S.game!;
  if (hasTwo(g))
    return (
      // Client batch 8b item 35: with a brokerage, the panel is the player's own, never "Start a brokerage".
      <Panel title={PENDING.brokerageOwnedTitle} screen="brokerage.owned">
        <OwnedBrokerage b={g.brokerage!} />
      </Panel>
    );
  return <StartBrokerage />;
}

/** The player's brokerage seen from the carrier: its week, its cash, its loads now, and the way to its desk. */
function OwnedBrokerage({ b }: { b: Company }): JSX.Element {
  const w = S.game!.w;
  const week = deskToday(w, b, 7);
  const now = bookStates(w, b);
  const cells: [string, string, string?][] = [
    [DESK.frontWeek, profitSigned(week.fd), week.fd < -0.5 ? "bad" : "good"],
    [DESK.frontCovered, week.covered + week.lost ? `${week.covered} of ${week.covered + week.lost}` : "0"],
    [DESK.cash, fd(cash(w, b))],
  ];
  return (
    <Card class="ownbrk" title={b.name}>
      <div class="pgrid">
        {cells.map(([k, v, tone]) => (
          <span class="pcell" key={k}>
            <b class={cls("num", tone)}>{v}</b>
            <span class="label">{k}</span>
          </span>
        ))}
      </div>
      <CountedSince day={partlyCounted(w, b, dayOf(w.t, w.cfg) - 6)} />
      <p class="small muted">{DESK.deskNow(now.held.length, now.onBoard.length + now.tendered.length, now.moving.length)}</p>
      <Btn primary help="broker.frontGo" onClick={() => switchCompany("brokerage")}>
        {DESK.frontGo}
      </Btn>
    </Card>
  );
}

/** The engine's reason, in the writer's words (brokerage-strings.md, "Refusals"). */
export function startRefusal(w: World, why: string): string {
  if (why.startsWith("one carrier and one")) return BROKERAGE.refuseHasOne;
  if (why === "the carrier's authority isn't active") return BROKERAGE.refuseActive;
  if (why === "the carrier is being liquidated") return BROKERAGE.refuseWinding;
  if (why.startsWith("the carrier must be")) return BROKERAGE.refuseAge(w.cfg.brokerage.minCarrierAgeDays);
  if (why.startsWith("the capital must cover")) return BROKERAGE.nextDisabled;
  if (why === "the carrier doesn't have that much FD") return BROKERAGE.nextDisabled;
  // The ladder's layer still closed.
  return BROKERAGE.refuseBefore(layerDay(w, "brokerage"));
}

/** The funding field's longest entry: digits with separators, well past any FD a carrier holds. */
export const FUNDING_MAX_CHARS = 16;

/**
 * The funding field (QA's 0.24.1 replay, fail 1): its own keyed input with its own maxLength, so it never inherits the
 * name field's. Every keystroke is kept as typed; the amount moves only when the text is a number in range.
 */
export function FundingField(p: { text: string; minCap: number; maxCap: number; onText: (text: string) => void; onCapital: (fd: number) => void }): JSX.Element {
  return (
    <input
      key="funding"
      id="bfund"
      type="text"
      inputMode="numeric"
      maxLength={FUNDING_MAX_CHARS}
      value={p.text}
      {...help("broker.fund")}
      onInput={(e) => {
        const text = (e.currentTarget as HTMLInputElement).value;
        p.onText(text);
        const n = /^\s*\d[\d,\s]*\s*$/.test(text) ? Number(text.replace(/[,\s]/g, "")) : NaN;
        if (Number.isFinite(n) && n >= p.minCap && n <= p.maxCap) p.onCapital(n);
      }}
    />
  );
}

/** A name within `max` characters, cut at the last whole word that fits (a single long word is cut at the limit). */
export function fitName(name: string, max: number): string {
  if (name.length <= max) return name;
  const cut = name.slice(0, max + 1).lastIndexOf(" ");
  return (cut > 0 ? name.slice(0, cut) : name.slice(0, max)).trim();
}

/**
 * The brokerage's suggested name: the carrier's name with the template's word (BROKERAGE.defaultName), the carrier's part cut
 * at a word so the template's word stays. Cutting the whole at the limit could cut the word off and leave the carrier's
 * own name (the broker's round of 2026-11-24: a 32-character carrier name made the suggestion the carrier's, and the
 * two "cash after" lines named the carrier twice).
 */
export function brokerageSuggestion(carrier: string, max = NAME_MAX): string {
  const whole = BROKERAGE.defaultName(carrier);
  if (whole.length <= max) return whole;
  const room = max - (whole.length - carrier.length);
  const part = room > 0 ? fitName(carrier, room) : "";
  return part ? BROKERAGE.defaultName(part) : fitName(whole, max);
}

/**
 * Starting a brokerage (brokerage-ux.md section 3), on one sheet: what it takes, what it earns, the fee on moving money
 * and the risk in four lines, the amount moved as its one field, and the start behind a confirm. The name, the terms
 * and the fine print fold under it, each as it was on the old steps.
 */
function StartBrokerage(): JSX.Element {
  const g = S.game!;
  const w = g.w;
  const carrier = g.carrier!;
  const k = w.cfg;
  const bond = k.token.staking.roles.broker;
  const licence = k.permits.brokerLicenseRenewalFd;
  const surety = newSurety(w);
  const feePct = k.brokerage.transferFeePct;
  // Client batch 8b item 34: the suggestion whole, cut at a word inside the limit. The player round of 2026-11-24: it is the
  // box's placeholder, so the first key starts the name; nothing typed, the suggestion is the name.
  const suggestion = brokerageSuggestion(carrier.name);
  const [typed, setTyped] = useState("");
  const { name, over: nameOver } = nameOf(typed, suggestion);
  // Prefilled with the engine's figure: the bond, the licence and brokerage.startCashFd of working cash (formationCostFd
  // adds the fee on top). The terms start from the first order formBrokerage sets, and only a change is sent.
  const [capital, setCapital] = useState(bond + licence + k.brokerage.startCashFd); // with the fee, brokersignal.ts brokerageSheetFd: What now?'s hint quotes it
  // Client batch 8a item 30 (the middleman): the field holds what's typed; the amount takes it only when it's one the
  // carrier can move, and otherwise the field says the range in words.
  const [capText, setCapText] = useState<string | null>(null);
  const [margin, setMargin] = useState<number>(START_MARGIN);
  const [open, setOpen] = useState<number>(k.brokerage.defaultOpenLoads);
  const [vet, setVet] = useState<0 | 1 | 2>(k.brokerage.defaultVetting as 0 | 1 | 2);
  const [note, setNote] = useState<string | null>(null);
  // Full on a phone (brokerage-ux.md section 3): the sheet doesn't fit the lower panel.
  useEffect(() => {
    if (isPhone() && S.sheet !== "full") {
      S.sheet = "full";
      bumpData();
    }
  }, []);
  const blocked = canFormBrokerage(w, carrier);
  // The amounts the field takes: at least the bond and the licence, at most what the carrier's cash covers with the fee.
  const minCap = bond + licence;
  const maxCap = Math.floor(Math.max(0, cash(w, carrier)) / (1 + feePct));
  const typedCap = capText === null ? capital : /^\s*\d[\d,\s]*\s*$/.test(capText) ? Number(capText.replace(/[,\s]/g, "")) : NaN;
  const capWhy = capText === null ? null : !Number.isFinite(typedCap) ? PENDING.fundNotANumber : typedCap < minCap || typedCap > maxCap ? PENDING.fundRange(fdFull(minCap), fdFull(Math.max(minCap, maxCap))) : null;
  const fee = capital * feePct;
  const short = capital + fee - cash(w, carrier);
  const tooSmall = capital - licence < bond;
  const hub = w.net.hubs[carrier.homeHub]!.name;
  const formCallBack = callBackSheetLine(w, carrier, { name }, capital);
  const lines = BROKERAGE.vettingLines(k.fraud.vetting.standard.minAuthorityDays, k.fraud.vetting.strict.minAuthorityDays, k.fraud.vetting.strict.minDelivered, cleanLoads(k));
  const facts = marginFacts(margin);
  const earned = (
    <button type="button" class="linkish" {...help("company.brokersEarned")} onClick={() => openIntel({ brokers: true, sort: "month" })}>
      {BROKERAGE.earnedLink}
    </button>
  );
  const shut = blocked !== null || nameOver || short > 0.5 || tooSmall || capWhy !== null;
  const start = async () => {
    setNote(null);
    const r = await order({ type: "form_brokerage", name, capitalFd: capital }, BROKERAGE.switched(name), "carrier");
    if (!r.ok && r.unsent) return setNote(r.reason);
    if (!r.ok) return setNote(startRefusal(w, r.reason.charAt(0).toLowerCase() + r.reason.slice(1)));
    // formBrokerage sets its first order and vetting from config; the terms are sent, as the brokerage, only if changed.
    if (margin !== k.brokerage.defaultMarginPct || open !== k.brokerage.defaultOpenLoads) await order({ type: "set_standing_orders", orders: [{ kind: "broker", marginPct: margin, maxOpenLoads: open }] }, BROKERAGE.save, "brokerage");
    if (vet !== k.brokerage.defaultVetting) await order({ type: "set_vetting", tier: vet }, BROKERAGE.save, "brokerage");
    if (r.at === null) {
      switchCompany("brokerage");
      toast(BROKERAGE.switched(g.brokerage?.name ?? name));
    } else {
      S.brokerSwitch = true;
      toast(`Sent · in effect ${hhmm(r.at)}`);
    }
    bumpData();
  };
  const ask = (ev: MouseEvent) =>
    confirmAct({ verb: "Start", item: DESK.confirmItem(name), costFd: capital + fee, costLine: BROKERAGE.sumTerms(pct(margin), open, BROKERAGE.vetting[vet]), does: DESK.confirmDoes(name, hub), risk: DESK.confirmRisk, go: BROKERAGE.startButton(name), run: () => void start() }, ev);
  return (
    <Panel title={BROKERAGE.startCard} screen="brokerage">
      {blocked ? <p class="bad small">{startRefusal(w, blocked)}</p> : null}
      <Card class="bstart">
        <p class="bstartlead">{DESK.startLead}</p>
        <dl class="bfacts">
          <dt class="label">{DESK.takes}</dt>
          <dd>{DESK.takesLine(fd(bond), fd(licence))}</dd>
          <dt class="label">{DESK.earns}</dt>
          <dd>{facts ? DESK.earnsLine(fd(facts.perLoad), pct(margin)) : DESK.earnsNone(pct(margin), pct(w.cfg.board.posterFeePct))}</dd>
          <dt class="label">{DESK.moving}</dt>
          <dd>{DESK.movingLine(pct(feePct), fd(fee))}</dd>
          <dt class="label">{DESK.risk}</dt>
          <dd>{DESK.riskLine(fallOffSaid(k))}</dd>
        </dl>
        <label class="field" for="bfund">
          <span class="label">{DESK.amountField(carrier.name)}</span>
          <FundingField text={capText ?? String(Math.round(capital))} minCap={minCap} maxCap={maxCap} onText={setCapText} onCapital={setCapital} />
        </label>
        {capWhy ? <p class="bad small">{capWhy}</p> : null}
        {short > 0.5 ? (
          <>
            <p class="bad small">{BROKERAGE.wouldBeShort(carrier.name, fd(short))}</p>
            {earned}
          </>
        ) : (
          <>
            <p class="small muted">{DESK.after(carrier.name, fd(cash(w, carrier) - capital - fee), name, fd(capital - licence))}</p>
            {/* Page batch P32, item D: the formation's capital is moved capital too (insolvency.capitalCallBack). */}
            {formCallBack ? <p class="small callback">{formCallBack}</p> : null}
          </>
        )}
        {tooSmall ? <p class="bad small">{BROKERAGE.nextDisabled}</p> : null}
        {nameOver ? <p class="bad small">{PENDING.nameLimit(NAME_MAX)}</p> : null}
        <Btn primary disabled={shut} help="broker.start" act="form_brokerage" actAs="carrier" shut={blocked ? startRefusal(w, blocked) : (capWhy ?? (short > 0.5 ? BROKERAGE.wouldBeShort(carrier.name, fd(short)) : tooSmall ? BROKERAGE.nextDisabled : nameOver ? PENDING.nameLimit(NAME_MAX) : null))} onClick={(ev) => ask(ev)}>
          {BROKERAGE.startButton(name)}
        </Btn>
        {note ? <p class="bad small">{note}</p> : null}
      </Card>
      <details class="mfold">
        <summary {...help("broker.fine")}>{DESK.fine}</summary>
        <div class="stack">
          <label class="field">
            <span class="label">{BROKERAGE.nameField}</span>
            <NameField id="bname" typed={typed} suggestion={suggestion} onTyped={setTyped} />
          </label>
          <p class={nameOver ? "bad small" : "muted small"}>{PENDING.nameLimit(NAME_MAX)}</p>
          <p class="small">
            {BROKERAGE.homeHub(hub)} · {BROKERAGE.homeFixed}
          </p>
          <Terms margin={margin} setMargin={setMargin} open={open} setOpen={setOpen} vet={vet} setVet={setVet} lines={lines} />
          {/* The director's players-first ruling (brokerRisk.entry.playersFirst): §2, the brokers' market as the AI entrants
              read it, and Julia's line under it; §3, what a brokerage takes while the carrier can't yet afford one. */}
          {brokerMarketLine(w) ? <p class="small">{brokerMarketLine(w)}</p> : null}
          {brokerMarketIuliia(w) ? <p class="muted small">{brokerMarketIuliia(w)}</p> : null}
          {brokeragePathLine(w, carrier) ? <p class="small">{brokeragePathLine(w, carrier)}</p> : null}
          <p class="small">{BROKERAGE.rowLicenceCost(fd(licence))}</p>
          <p class="small">{BROKERAGE.rowBondHeld(fd(bond))}</p>
          <p class="small">{BROKERAGE.rowSurety(fd(surety.fd), surety.band)}</p>
          <p class="muted small">{BROKERAGE.bondNote}</p>
          {/* The player round of 2026-11-24 (item 10a): the bond is a cap on freight in flight (receivables.ts apCapBlock). */}
          {contractOn(w) ? <p class="muted small">{PENDING.bondCapsFreight(fd(bond))}</p> : null}
          <p class="muted small">{BROKERAGE.graceNote(k.token.staking.graceDays)}</p>
          {w.token.launchDay === null ? <p class="muted small">{BROKERAGE.betaNote}</p> : null}
          <p class="small">{BROKERAGE.feeRow(pct(feePct), fd(fee))}</p>
          <p class="small">{BROKERAGE.licenceFromIt(fd(licence))}</p>
          <p class="small">{BROKERAGE.cashAfter(carrier.name, fd(cash(w, carrier) - capital - fee))}</p>
          <p class="small">{BROKERAGE.brokerCashAfter(name, fd(capital - licence), fd(bond))}</p>
          <p class="muted small">{BROKERAGE.capitalNote}</p>
          <p class="muted small">{BROKERAGE.noGrant}</p>
          <p class="muted small">{BROKERAGE.ownCredit}</p>
          {earned}
        </div>
      </details>
    </Panel>
  );
}

/**
 * The margin in figures and against the market (client batch 8b items 31 and 62, the director's K), from the world's own
 * brokered loads out of the carrier's home hub: what carriers see a load at this margin, the AI brokers' margins, the
 * fall-off fee on those loads, and the pay it posts at against what loads like them clear at; `perLoad`, what the margin
 * leaves on an average such load after the board's fee. Null with no such loads.
 */
function marginFacts(margin: number): { facts: string; under: string | null; perLoad: number } | null {
  const g = S.game!;
  const w = g.w;
  const hub = (g.carrier ?? g.player!).homeHub;
  const loads = [...w.loads.values()].filter((l) => l.origin === hub && l.brokerId !== null && l.shipperId === null);
  if (!loads.length) return null;
  const gross = loads.map((l) => tenderedRate(l) * l.miles); // as tendered: what a new one comes in at
  const avg = gross.reduce((a, b) => a + b, 0) / gross.length;
  const fall = loads.map((l) => fallOffShareOf(w, l, false) * tenderedRate(l) * l.miles); // each as lost with no carrier on it (engine tenderCover.ts)
  const ai = w.companies.filter((c) => c.role === "broker" && c.partnerId === undefined).map((c) => c.orders.find((o) => o.kind === "broker")).filter((o): o is Extract<Company["orders"][number], { kind: "broker" }> => !!o).map((o) => o.marginPct);
  const lo = ai.length ? Math.min(...ai) : margin;
  const hi = ai.length ? Math.max(...ai) : margin;
  const facts = PENDING.marginFacts(pct(margin), pct(1 - margin), fdFull(Math.round((avg * (1 - margin)) / 10) * 10), pct(lo), pct(hi), fdFull(Math.min(...fall)), fdFull(Math.max(...fall)), fallOffVaries(w.cfg));
  const post = loads.reduce((s, l) => s + tenderedRate(l) * (1 - margin), 0) / loads.length;
  const clears = loads.reduce((s, l) => s + clearsNear(w, l), 0) / loads.length;
  return { facts, under: post < clears - 0.005 ? PENDING.marginUnder(post.toFixed(2), clears.toFixed(2)) : null, perLoad: Math.round((avg * (margin - w.cfg.board.posterFeePct)) / 10) * 10 };
}

/** The terms: the margin, the cap on open loads, and who may haul (the start's fold, and Carriers' standing order). */
function Terms(p: { margin: number; setMargin: (x: number) => void; open: number; setOpen: (x: number) => void; vet?: 0 | 1 | 2; setVet?: (x: 0 | 1 | 2) => void; lines?: readonly string[] }): JSX.Element {
  const facts = marginFacts(p.margin);
  const walk = tenderWalk(S.game!.w.cfg);
  const raise = walk !== null && walk.raises && walk.minPassOn > 0;
  return (
    <div class="stack">
      <label class="field">
        <span class="label">{BROKERAGE.rowMargin(pct(p.margin))}</span>
        <input type="number" min={0} max={90} step={1} value={Math.round(p.margin * 100)} {...help("broker.margin", { arg: raise ? "raise" : null })} onInput={(e) => p.setMargin(Math.max(0, Math.min(90, Number((e.currentTarget as HTMLInputElement).value) || 0)) / 100)} />
      </label>
      {/* Client batch 8b items 31 and 62: the margin in figures and against the market, before it's saved. */}
      {facts ? <p class="muted small">{facts.facts}</p> : null}
      {facts?.under ? <p class="bad small">{facts.under}</p> : null}
      {raise ? <p class="muted small">{DESK.raiseTerms}</p> : null}
      <label class="field">
        <span class="label">{BROKERAGE.rowOpenLoads(p.open)}</span>
        <input type="number" min={1} max={200} step={1} value={p.open} {...help("broker.openLoads")} onInput={(e) => p.setOpen(Math.max(1, Math.min(200, Math.round(Number((e.currentTarget as HTMLInputElement).value) || 1))))} />
      </label>
      {p.vet !== undefined && p.setVet && p.lines ? <Vetting vet={p.vet} setVet={p.setVet} lines={p.lines} /> : null}
    </div>
  );
}

/** Who may haul: Open · Standard · Strict, a line under each. */
function Vetting({ vet, setVet, lines }: { vet: 0 | 1 | 2; setVet: (x: 0 | 1 | 2) => void; lines: readonly string[] }): JSX.Element {
  const w = S.game!.w;
  const reach = tenderReach(w.cfg);
  return (
    <div class="stack">
      <span class="label">{BROKERAGE.whoMayHaulRow}</span>
      <div class="row" role="radiogroup" aria-label={BROKERAGE.whoMayHaulRow}>
        {BROKERAGE.vetting.map((v, i) => (
          <Btn key={v} sm on={vet === i} help={VET_HELP[i]} onClick={() => setVet(i as 0 | 1 | 2)}>
            {v}
          </Btn>
        ))}
      </div>
      <p class="muted small">{lines[vet]}</p>
      {vetShutsAll(w, vet) ? <p class="small warn vetshut">{DESK.vetShutTier(BROKERAGE.vetting[vet] ?? "", reach !== null)}</p> : null}
      <p class="muted small">{BROKERAGE.tighter}</p>
      {reach ? <p class="muted small">{DESK.vetOffers(reach.miles)}</p> : null}
    </div>
  );
}

/** Each vetting tier's help line, in the order of BROKERAGE.vetting. */
const VET_HELP: readonly HelpKey[] = ["broker.vet.open", "broker.vet.standard", "broker.vet.strict"];

/** The brokerage's margin since this month's mark (intel.ts monthMark): its operating result, less fines kept outside costs, as the month record counts. */
function marginThisMonth(c: Company): number {
  const m = c.monthMark;
  return c.operating.revenueFd - (m?.revenueFd ?? 0) - (c.operating.costFd - (m?.costFd ?? 0)) - ((c.finesOffCostsFd ?? 0) - (m?.finesFd ?? 0));
}

/**
 * The player's long runs, item 2 (no freight for six rounds and nothing said; 20,000 FD moved in and still nothing): a
 * brokerage under its licence stake (staking.ts brokerLicensed) takes no new loads once its grace is over. Where the
 * loads would be, it says by how much and from when, and stakes the difference; cash moved in isn't the stake.
 */
function UnderStakeCard({ c }: { c: Company }): JSX.Element | null {
  const w = S.game!.w;
  if (c.tierGraceDay === null || brokerLicensed(w, c)) return null;
  const need = w.cfg.token.staking.roles.broker;
  const short = Math.max(0, need - c.stakedFd);
  const over = dayOf(w.t, w.cfg) >= c.tierGraceDay;
  const can = w.ledger.balance(companyAccount(c.id)) >= short;
  return (
    <Card alert>
      <p class="small">{FIXES.underStake(fdFull(short), fdFull(need), fdFull(c.stakedFd), shortDate(c.tierGraceDay), over)}</p>
      <Btn act="stake_fd" primary disabled={!can || short <= 0} help="broker.underStake" shut={!can ? SHUT.cash : null} onClick={() => void order({ type: "stake_fd", fd: Math.ceil(short) }, FIXES.underStakeDone)}>
        {FIXES.underStakeGo(fdFull(Math.ceil(short)))}
      </Btn>
    </Card>
  );
}

/**
 * Ruleset 0.26.0 (windows.coverEveryBroker): the hubs that send this brokerage no shipper tenders now under the cover
 * rule, and why, read from the engine (windows.ts uncoveredHubsFor); null while every hub sends them, or with the rule
 * off for it.
 */
export function coverLine(w: World, c: Company): string | null {
  const shut = uncoveredHubsFor(w, c.id);
  if (shut.length === 0) return null;
  const names = shut.slice(0, 3).map((x) => w.net.hubs[x.hub]!.name);
  return PENDING.coverClosed(names, shut.length - names.length, pct(w.cfg.windows.brokerMaxLostShare), w.cfg.windows.coverDays);
}

/** Hours (or minutes) to a minute, as the windows' screens say them; two days or more in days. */
const until = (w: World, t: number): string => (t - w.t >= 48 * 60 ? `${Math.round((t - w.t) / (24 * 60))} d` : spanLabel(t - w.t));

export function Book(): JSX.Element {
  useData();
  const g = S.game!;
  const w = g.w;
  const c = me();
  const partner = hasTwo(g) ? g.carrier : null;
  // Item 37: the carrier has no idle truck with a driver anywhere.
  const noFree = !!partner && !(w.trucksByCompany.get(partner.id) ?? []).some((t) => t.status === "idle" && crewed(t));
  const { mine, held, tendered, onBoard, moving } = bookStates(w, c);
  const owed = w.receivables.filter((r) => r.holder === c.id && r.amountFd > 0.005);
  const [tendering, setTendering] = useState<number | null>(S.openLoad);
  const cover = coverLine(w, c);
  const reach = tenderReach(w.cfg);
  // The tickets most at risk first: the soonest to be lost, then the thinnest spread.
  const board = [...onBoard].sort((a, b) => (a.latestPickupT ?? Infinity) - (b.latestPickupT ?? Infinity) || a.id - b.id);
  const offers = [...held].sort((a, b) => a.hold!.until - b.hold!.until || a.id - b.id);
  // The carrier's reason said once (client batch 8b item 37), not under every ticket: no idle truck at all, or none in
  // reach of some of these pickups. The tickets it can't take then leave their Tender buttons out.
  const tenderable = partner ? [...offers.filter((l) => l.passedBy !== partner.id), ...board.filter((l) => l.tenderedTo === 0 && lapsedAt(l) === undefined && l.shipperId === null && l.passedBy !== partner.id)] : [];
  const shutCount = partner ? tenderable.filter((l) => carrierCantTake(w, partner, l) !== null).length : 0;
  const onceWhy = !partner || !shutCount ? null : noFree ? PENDING.carrierNoFreeTruck(partner.name) : shutCount === tenderable.length ? DESK.noneInReach(partner.name) : DESK.someInReach(partner.name, tenderable.length - shutCount);
  // A map pin opens its load here (mapview.ts): bring its ticket into view once.
  useEffect(() => {
    if (S.openLoad === null) return;
    requestAnimationFrame(() => document.querySelector(`[data-load="${S.openLoad}"]`)?.scrollIntoView({ block: "center" }));
  }, [S.openLoad]);
  return (
    <Panel title={c.name} screen="book">
      <UnderStakeCard c={c} />
      <DeskHero c={c} counts={{ covered: moving.length, open: onBoard.length + tendered.length, decide: held.length }} />
      <DeskWarning c={c} offers={offers} />
      {onceWhy ? <p class="muted small">{onceWhy}</p> : null}
      {offers.length ? (
        <section class="bsection">
          <h3 class="bhead">{DESK.offerHead}</h3>
          <div class="bcards">
            {offers.map((l, i) => (
              <OfferedCard key={l.id} load={l} partner={partner && carrierCantTake(w, partner, l) === null ? partner : null} passedFrom={partner} i={i} />
            ))}
          </div>
        </section>
      ) : null}
      <section class="bsection">
        <h3 class="bhead">
          {DESK.boardHead} <Num>{onBoard.length + tendered.length}</Num>
        </h3>
        <div class="bcards">
          {/* S3: a load tendered to the own carrier is tendered, not posted, until the carrier takes it or lets it lapse. */}
          {partner
            ? tendered.map((l) => (
                <div class="bticket tendered" key={l.id} data-load={l.id}>
                  <b class="l1">{lane(w, l)}</b>
                  <span class="small">
                    {BROKERAGE.tendered(partner.name)} · {l.ownTenderRate!.toFixed(2)}/mi · {hhmm(l.tenderUntil)}
                  </span>
                </div>
              ))
            : null}
          {board.map((l, i) => {
            const cant = partner ? carrierCantTake(w, partner, l) : null;
            const shut = cant !== null;
            const canTender = !!partner && l.tenderedTo === 0 && lapsedAt(l) === undefined && l.shipperId === null && l.passedBy !== partner.id;
            return (
              <PostedTicket key={l.id} load={l} i={i}>
                {partner && lapsedAt(l) !== undefined ? <span class="small">{BROKERAGE.lapsed(partner.name, lapsedAt(l)!.toFixed(2))}</span> : null}
                {canTender && partner ? (
                  tendering === l.id && !cant ? (
                    <TenderSheet load={l} carrier={partner} onDone={() => setTendering(null)} />
                  ) : shut ? null : (
                    <Btn sm help="broker.tender" act="tender_own" actAs="brokerage" helpArg={partner.name} onClick={() => setTendering(l.id)}>
                      {BROKERAGE.tenderButton(partner.name)}
                    </Btn>
                  )
                ) : null}
              </PostedTicket>
            );
          })}
        </div>
        {!board.length && !tendered.length ? <p class="muted small">{mine.length || owed.length ? DESK.noneOnBoard : BROKERAGE.bookEmpty(nextRoundHour(), reach?.miles ?? null)}</p> : null}
        {/* brokerage.tenderReach: with no carrier the vetting lets through, no shipper offers it a load. */}
        {reach && !board.length && !tendered.length && !offers.length && vetShutsAll(w, c.vetting) ? <p class="small warn vetshut">{DESK.vetShutTier(BROKERAGE.vetting[c.vetting] ?? "", true)}</p> : null}
      </section>
      <CoveredRun c={c} moving={moving} owed={owed} partner={partner} />
      {cover ? (
        <details class="mfold">
          <summary {...help("broker.coverFold")}>{DESK.coverFold(uncoveredHubsFor(w, c.id).length)}</summary>
          <p class="muted small">{cover}</p>
        </details>
      ) : null}
    </Panel>
  );
}

/** The desk in one card: the day's margin big, the loads by state, the money out against the money in, the bond's room and cash. */
function DeskHero({ c, counts }: { c: Company; counts: { covered: number; open: number; decide: number } }): JSX.Element {
  const w = S.game!.w;
  const today = deskToday(w, c);
  const week = deskToday(w, c, 7);
  const m = deskMoney(w, c);
  const top = Math.max(1, m.toCarriersFd, m.fromShippersFd);
  const used = m.bondFd > 0 ? Math.min(1, (m.bondFd - Math.max(0, m.roomFd)) / m.bondFd) : 0;
  const month = marginThisMonth(c);
  return (
    <Card class="bdesk">
      <div class="bdtop">
        <div class="bdfig">
          <span class="label">{DESK.today}</span>
          <span class={cls("bdbig num", today.fd < -0.5 && "bad", today.fd > 0.5 && "good")}>
            {profitSigned(today.fd)}
            <small> FD</small>
          </span>
          <span class="small muted">{DESK.todayCount(today.covered, today.lost)}</span>
          <span class={cls("small", week.fd < -0.5 ? "bad" : "muted")}>{DESK.week(profitSigned(week.fd))}</span>
          <CountedSince day={partlyCounted(w, c, dayOf(w.t, w.cfg) - 6)} />
        </div>
        <dl class="bdcounts">
          <div>
            <dt class="label">{DESK.covered}</dt>
            <dd class="num">{counts.covered}</dd>
          </div>
          <div>
            <dt class="label">{DESK.open}</dt>
            <dd class="num">{counts.open}</dd>
          </div>
          <div class={counts.decide ? "hot" : undefined}>
            <dt class="label">{DESK.offered}</dt>
            <dd class="num">{counts.decide}</dd>
          </div>
        </dl>
      </div>
      <div class="bdmoney">
        <span class="small">{DESK.toCarriers}</span>
        <ProgressBar share={m.toCarriersFd / top} tone="var(--accent-warn)" label={DESK.toCarriers} />
        <span class="num small">{fd(m.toCarriersFd)}</span>
        <span class="small">{DESK.fromShippers}</span>
        <ProgressBar share={m.fromShippersFd / top} tone="var(--accent-success)" label={DESK.fromShippers} />
        <span class="num small">{fd(m.fromShippersFd)}</span>
        <span class="small">{DESK.bondRoom}</span>
        <ProgressBar share={1 - used} tone={used >= 0.9 ? "var(--accent-danger)" : "var(--accent)"} label={DESK.bondRoom} />
        <span class={cls("num small", m.roomFd < 0.1 * m.bondFd && "bad")}>{fd(Math.max(0, m.roomFd))}</span>
      </div>
      <p class="small muted bdfoot">
        {DESK.month(profitSigned(month))} · {DESK.cash} <span class={cls("num", m.cashFd < 0 && "bad")}>{fd(m.cashFd)}</span>
      </p>
    </Card>
  );
}

/**
 * One warning, the first that holds, with its button: the bond about to fill (the posting cap, receivables.ts apCapBlock),
 * carrier pay due within the week past cash, a posted load with no carrier and its pickup closing within the day
 * (windowsui.ts brokerageClosing, the warning What now? gives) with no truck free near it, or a load to decide that no
 * truck near would take at its posting.
 */
function DeskWarning({ c, offers }: { c: Company; offers: Load[] }): JSX.Element | null {
  const w = S.game!.w;
  const m = deskMoney(w, c);
  const today = dayOf(w.t, w.cfg);
  // Carrier pay due within the week against cash and what shippers pay in by then: past both, the bond pays (receivables.ts).
  const week = w.receivables.filter((r) => r.payer === c.id && r.amountFd > 0.005 && r.dueDay <= today + 7);
  const due = week.reduce((s, r) => s + r.amountFd, 0);
  const comes = w.receivables.filter((r) => r.payeeId === c.id && r.holder === c.id && r.amountFd > 0.005 && r.dueDay <= today + 7).reduce((s, r) => s + r.amountFd, 0);
  if (due > Math.max(0, m.cashFd) + comes + 0.5)
    return (
      <Card alert class="bwarn">
        <p class="small">{DESK.warnCash(fd(due), shortDate(Math.max(...week.map((r) => r.dueDay))), fd(Math.max(0, m.cashFd) + comes))}</p>
        <Btn sm primary help="broker.warnMoney" onClick={() => setTab("money")}>
          {DESK.warnCashGo}
        </Btn>
      </Card>
    );
  if (contractOn(w) && m.bondFd > 0 && m.roomFd < 0.1 * m.bondFd)
    return (
      <Card alert class="bwarn">
        <p class="small">{DESK.warnBond(fd(Math.max(0, m.roomFd)))}</p>
        <Btn sm primary help="broker.warnMoney" onClick={() => setTab("money")}>
          {DESK.warnBondGo}
        </Btn>
      </Card>
    );
  const closing = brokerageClosing(w, c).find((x) => trucksNear(w, x.load).free === 0);
  if (closing)
    return (
      <Card alert class="bwarn">
        <p class="small">{DESK.warnClosing(lane(w, closing.load), hhmm(closing.load.latestPickupT!), fd(Math.round(closing.fallOffFd)), fallOffVaries(w.cfg))}</p>
        <Btn sm help="broker.warnClosing" onClick={() => document.querySelector(`[data-load="${closing.load.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" })}>
          {DESK.warnClosingGo}
        </Btn>
      </Card>
    );
  const atRisk = offers.find((l) => {
    const near = trucksNear(w, l);
    if (!l.hold!.declinable || near.free + near.due > 0) return false;
    const t = ticketOf(w, l, deskMargin(w, c, l));
    return t.askPerMi > t.postPerMi + 0.005;
  });
  if (atRisk) {
    const t = ticketOf(w, atRisk, deskMargin(w, c, atRisk));
    return (
      <Card alert class="bwarn">
        <p class="small">{DESK.warnOffer(lane(w, atRisk), rate(t.askPerMi), rate(t.postPerMi), tenderReach(w.cfg) !== null)}</p>
        <Btn act="decline_tender" sm help="broker.warnDecline" helpArg={tenderReach(w.cfg) ? "due" : null} onClick={() => void order({ type: "decline_tender", loadId: atRisk.id }, BROKERAGE.decline, "brokerage")}>
          {DESK.warnOfferGo}
        </Btn>
      </Card>
    );
  }
  return null;
}

/**
 * The rail: carriers' pay per mile, low at the left; a tick where the shipper's pay ends it, the shaded run from your pay
 * to that tick your margin, and a white tick for what trucks ask (the board's "clears near"). With `onMargin` your pay is
 * a thumb over its own stretch: a margin from 0 at the shipper's tick to `maxPct` at its left end (the most this tender
 * posts at, brokerage.ts postHeld). `floorPerMi`, on a tender: the lane's floor (brokerdesk.ts deskFloor), its figure beside
 * your pay, a red tick on the rail where it falls inside it and the stretch under it shaded; `low`: your pay is under it.
 */
function Rail({ shipPerMi, askPerMi, postPerMi, maxPct, marginPct, onMargin, loss, floorPerMi, low, walks }: { shipPerMi: number; askPerMi: number; postPerMi: number; maxPct?: number; marginPct?: number; onMargin?: (m: number) => void; loss?: boolean; floorPerMi?: number; low?: boolean; walks?: boolean }): JSX.Element {
  const thumbLo = onMargin && maxPct !== undefined ? shipPerMi * (1 - maxPct) : postPerMi;
  // A live thumb keeps at least two fifths of the rail: an ask far under it is drawn at the rail's left end.
  const least = Math.max(Math.min(thumbLo, askPerMi, postPerMi), onMargin ? thumbLo - 1.5 * (shipPerMi - thumbLo) : -Infinity);
  const high = Math.max(shipPerMi, askPerMi, floorPerMi ?? 0);
  const pad = Math.max(0.02, (high - least) * 0.08);
  const lo = least - pad;
  const hi = high + (high > shipPerMi ? pad : 0);
  // A floor under the whole rail has no place on it: its figure stands in the key alone.
  const floorIn = floorPerMi !== undefined && floorPerMi > lo;
  const at = (perMi: number) => Math.max(0, Math.min(1, (perMi - lo) / Math.max(0.0001, hi - lo)));
  const under = postPerMi < askPerMi - 0.005;
  const style = { "--p": at(postPerMi).toFixed(4), "--a": at(askPerMi).toFixed(4), "--s": at(shipPerMi).toFixed(4), "--l": at(thumbLo).toFixed(4), ...(floorIn ? { "--f": at(floorPerMi!).toFixed(4) } : {}) } as JSX.CSSProperties;
  return (
    <div class={cls("brail", under && "under", loss && "loss", onMargin && "live", low && "low")} style={style}>
      <div class="brailbox">
        <span class="brailtrack" />
        {floorIn ? <span class="brailbelow" /> : null}
        <span class="brailmargin" />
        <span class="brailship" />
        <span class="brailask" />
        {floorIn ? <span class="brailfloor" /> : null}
        {onMargin ? (
          <input
            type="range"
            dir="rtl"
            min={0}
            max={Math.round((maxPct ?? 0) * 100)}
            step={1}
            value={Math.round((marginPct ?? 0) * 100)}
            aria-label={DESK.marginLabel(pct(marginPct ?? 0))}
            {...help("broker.rail", { arg: floorIn ? DESK.railFloor : null })}
            onInput={(e) => onMargin(Math.max(0, Math.min(maxPct ?? 0, Number((e.currentTarget as HTMLInputElement).value) / 100)))}
          />
        ) : (
          <span class="brailpin" />
        )}
      </div>
      <div class={cls("brailkey small", floorPerMi !== undefined && "four")}>
        <span>{(walks ? DESK.upTo : DESK.yours)(rate(postPerMi))}</span>
        {floorPerMi !== undefined ? <span class="floorat">{DESK.floor(rate(floorPerMi))}</span> : null}
        <span class="muted">{DESK.ask(rate(askPerMi))}</span>
        <span class="muted">{DESK.ship(rate(shipPerMi))}</span>
      </div>
    </div>
  );
}

/** A ticket's head: the lane, the trailer and the clock it runs on. */
function TicketHead({ w, l, clock, urgent }: { w: World; l: Load; clock: string | null; urgent: boolean }): JSX.Element {
  return (
    <div class="bthead">
      <b class="l1">{lane(w, l)}</b>
      <span class="badge">{TRAILER_NAME[l.equipment]}</span>
      {clock ? <span class={cls("btclock", urgent && "warn")}>{clock}</span> : null}
    </div>
  );
}

/** A ticket's figure: the spread at this pay, big, green or red, with what the shipper pays and the trucks near. */
function TicketFig({ w, l, spread, shipFd }: { w: World; l: Load; spread: number; shipFd: number }): JSX.Element {
  const near = trucksNear(w, l);
  const n = near.free;
  return (
    <div class="btmid">
      <div class="btfig">
        <span class={cls("btbig num", spread > 0.5 ? "good" : "bad")}>{profitSigned(spread)}</span>
        <span class="lcunit">{DESK.ifCovered}</span>
      </div>
      <div class="btside small">
        <span class="muted">{DESK.ofShipper(fd(shipFd))}</span>
        <span class={cls("btnear", n + near.due === 0 && "warn")}>
          {n > 0 ? <i class="pips" style={{ "--n": Math.min(8, n) } as JSX.CSSProperties} aria-hidden="true" /> : null}
          {tenderReach(w.cfg) ? DESK.nearDue(n, near.due, near.hauling) : DESK.near(n)}
        </span>
      </div>
    </div>
  );
}

/** A posted load as a ticket: the spread at its posting now, the rail, and the clock to its pickup's close. */
function PostedTicket({ load, i, children }: { load: Load; i: number; children?: ComponentChildren }): JSX.Element {
  const w = S.game!.w;
  const t = ticketOf(w, load);
  const left = load.latestPickupT !== undefined ? load.latestPickupT - w.t : null;
  const under = t.postPerMi < t.askPerMi - 0.005;
  // brokerage.tenderWalk: a load whose pay moves shows Book now beside the most it pays, and the shipper's raise so far.
  const walks = walkOf(w, load) !== null;
  const ahead = deskWalk(w, load);
  const raised = raisedOn(load);
  const cost = fd(fallOffOf(w, load));
  return (
    <div class={cls("bticket", load.id === S.openLoad && "sel")} data-load={load.id} data-need={`closing:${load.id}`} style={{ "--i": i } as JSX.CSSProperties}>
      <TicketHead w={w} l={load} clock={left !== null && left > 0 ? DESK.lostIn(until(w, load.latestPickupT!)) : null} urgent={left !== null && left <= w.cfg.time.gameMinutesPerDay} />
      <TicketFig w={w} l={load} spread={t.fd} shipFd={t.shipFd} />
      <div class={cls("brailkey small", under && "under", walks && "pairs")}>
        {walks ? <span>{DESK.bookNowAt(rate(load.bookNow))}</span> : null}
        <span>{(walks ? DESK.atMost : DESK.yours)(rate(t.postPerMi))}</span>
        <span class="muted">{DESK.ask(rate(t.askPerMi))}</span>
        <span class="muted">{DESK.ship(rate(t.shipPerMi))}</span>
      </div>
      {raised ? <p class="small good">{DESK.raised(rate(tenderedRate(load)), rate(load.shipperRate))}</p> : null}
      {under ? <p class="small warn">{ahead ? DESK.staysWalk(rate(ahead.bookNow), ahead.raises, raised, ahead.climbs, cost, fallOffVaries(w.cfg)) : DESK.stays(cost, fallOffVaries(w.cfg))}</p> : null}
      {vetShutsAll(w, load.vet) ? <p class="small warn vetshut">{DESK.vetShut(BROKERAGE.vetting[load.vet] ?? "")}</p> : null}
      {load.hot > 0 ? <p class="small muted hotteam">{DESK.hotTeam}</p> : null}
      {children}
    </div>
  );
}

/**
 * A held tender (brokerage.ts startHold) as a ticket: the spread at the margin under the thumb, the rail, and Post it,
 * Tender to the carrier or Decline. The thumb goes no further than the margin the tender was drawn at (postHeld). A load
 * the carrier passed shows its chip and Post only (it can't be declined, nor go back). With brokerage.playerCarrierFloor on
 * it shows the lane's floor beside the pay, and says where a post at this margin falls under it before Post is pressed.
 * With brokerage.tenderWalk on and a test in it, it says whether the margin gets the shipper's raise, and the thumb starts
 * on one that does (brokerdesk.ts deskMargin).
 */
function OfferedCard({ load, partner, passedFrom, i }: { load: Load; partner: Company | null; passedFrom: Company | null; i: number }): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const o = c.orders.find((x) => x.kind === "broker");
  const maxPct = Math.min(0.9, load.hold!.marginPct ?? 0.9);
  const [margin, setMargin] = useState<number>(() => deskMargin(w, c, load));
  const [tendering, setTendering] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const t = ticketOf(w, load, margin);
  const passed = load.passedBy !== undefined && passedFrom !== null && load.passedBy === passedFrom.id;
  const ownFirst = !!(o && o.kind === "broker" && o.ownFirst && passedFrom && !passed);
  const floor = deskFloor(w, c, load, margin);
  const declines = orderDeclines(w, c, load);
  const ahead = deskWalk(w, load, margin);
  // A margin whose post is refused gets no line on the shipper's raise: the floor comes first.
  const raise = floor?.under && floor.refused ? null : raiseLine(w, load, margin);
  const orderAt = o && o.kind === "broker" ? Math.min(maxPct, o.marginPct) : null;
  const orderLine = orderAt !== null && !ownFirst && !declines ? raiseLine(w, load, orderAt) : null;
  const ifNot = o && o.kind === "broker" ? (ownFirst ? BROKERAGE.ifNotOwn(passedFrom!.name) : declines ? BROKERAGE.ifNotDeclineFloor : BROKERAGE.ifNotPost(pct(o.marginPct))) : load.hold!.declinable ? BROKERAGE.ifNotDecline : BROKERAGE.ifNotPost(pct(w.cfg.brokerage.defaultMarginPct));
  // S2: Tender is greyed with the reason when the carrier can't take it now; the offer-first order says when it would skip.
  const cant = partner && !passed ? carrierCantTake(w, partner, load) : null;
  const skips = ownFirst && !ownFirstFinds(w, passedFrom!, load);
  const act = async (a: Parameters<typeof order>[0], ok: string) => {
    const r = await order(a, ok, "brokerage");
    if (!r.ok) setNote(r.reason);
  };
  // A refusal names the margin it was asked at, so it goes once the margin moves.
  const slide = (m: number) => {
    setMargin(m);
    setNote(null);
  };
  const left = load.hold!.until - w.t;
  return (
    <div class="bticket offer" data-load={load.id} data-need={`offer:${load.id}`} style={{ "--i": i } as JSX.CSSProperties}>
      <TicketHead w={w} l={load} clock={DESK.decideIn(until(w, load.hold!.until))} urgent={left <= 120} />
      {passed ? <span class="badge">{BROKERAGE.fromChip(passedFrom!.name)}</span> : null}
      <TicketFig w={w} l={load} spread={t.fd} shipFd={t.shipFd} />
      {tendering && partner && !cant ? (
        <TenderSheet load={load} carrier={partner} onDone={() => setTendering(false)} />
      ) : (
        <>
          <Rail shipPerMi={t.shipPerMi} askPerMi={t.askPerMi} postPerMi={t.postPerMi} maxPct={maxPct} marginPct={margin} onMargin={slide} loss={t.fd < 0} floorPerMi={floor?.floor} low={floor?.under} walks={ahead !== null} />
          {raise ? <p class={cls("small raiseline", raise !== "never" && raise.passes ? "good" : "warn")}>{raiseWords(raise, margin, maxPct)}</p> : null}
          {floor?.under ? (
            <p class="small bad underfloor">{floor.whole ? DESK.underFloorWhole(rate(floor.floor), floor.refused, load.hold!.declinable) : DESK.underFloor(rate(floor.floor), floor.clears ? pct(floor.clears) : null, floor.refused)}</p>
          ) : t.postPerMi < t.askPerMi - 0.005 ? (
            <p class="small warn">{ahead ? DESK.underWalk(rate(ahead.bookNow), ahead.raises, ahead.climbs, raise !== null) : DESK.under}</p>
          ) : null}
          <div class="row btacts">
            <Btn act="post_tender" sm primary help="broker.post" helpArg={floor?.under && floor.refused ? rate(floor.floor) : null} onClick={() => void act({ type: "post_tender", loadId: load.id, marginPct: margin }, BROKERAGE.postIt)}>
              {DESK.postAt(pct(margin))}
            </Btn>
            {partner && !passed ? (
              <Btn sm disabled={!!cant} help="broker.tender" act="tender_own" actAs="brokerage" helpArg={partner.name} shut={cant} onClick={() => setTendering(true)}>
                {BROKERAGE.tenderButton(partner.name)}
              </Btn>
            ) : null}
            {load.hold!.declinable ? (
              <Btn act="decline_tender" sm ghost help="broker.decline" onClick={() => void act({ type: "decline_tender", loadId: load.id }, BROKERAGE.decline)}>
                {BROKERAGE.decline}
              </Btn>
            ) : null}
          </div>
          {cant ? <p class="muted small">{cant}</p> : null}
        </>
      )}
      <details class="btfold">
        <summary class="small muted" {...help("broker.details")}>{DESK.details}</summary>
        <p class="small">
          {BROKERAGE.boardFee(fd(t.feeFd))} · {DESK.fallOff(fd(fallOffOf(w, load)), fallOffVaries(w.cfg))}
        </p>
        <p class="muted small">
          {ifNot}
          {orderLine !== null && orderLine !== "never" && orderLine.widest !== null && !orderLine.passes ? ` ${DESK.raiseIfNot}` : null}
        </p>
        {skips ? <p class="muted small">{(declines ? BROKERAGE.ownFirstSkipsFloor : BROKERAGE.ownFirstSkips)(passedFrom!.name, TRAILER_NAME[load.equipment].toLowerCase(), w.net.hubs[load.origin]!.name)}</p> : null}
      </details>
      {note ? <p class="bad small">{note}</p> : null}
    </div>
  );
}

/** What a tender's ticket says of the shipper's raise at this margin (brokerdesk.ts raiseLine); `maxPct`, the widest its slider goes. */
export function raiseWords(line: RaiseLine | "never", margin: number, maxPct: number): string {
  if (line === "never") return DESK.raiseNever;
  if (line.passes) return DESK.raisePasses(pct(margin), rate(line.perMi), line.widest !== null && line.widest < maxPct - 1e-9 ? pct(line.widest) : null);
  if (line.widest === null || line.widest < LEAST_FOR_RAISE) return DESK.raiseWont(rate(line.perMi), line.widest === null ? null : pct(line.widest));
  return DESK.raiseFails(pct(margin), rate(line.perMi), pct(line.widest));
}

/** Tender to the owner's carrier (Rule B): the hauler's pay inside the lane's band, then the carrier accepts or lets it lapse. */
function TenderSheet({ load, carrier, onDone }: { load: Load; carrier: Company; onDone: () => void }): JSX.Element {
  const w = S.game!.w;
  const [lo, hi] = ownBand(w, load);
  // Whole cents inside the engine's band (QA's brokerage gate: the form opened at 2.7715 of a 2.7781 top and sent 2.78,
  // which the band check refused). It opens at the lane's market rate (brokerage.ts laneRate, the band's own centre)
  // and sends exactly what it shows. A band narrower than a cent offers its floor.
  const cLo = Math.min(Math.ceil(lo * 100 - 1e-6) / 100, hi);
  const cHi = Math.max(Math.floor(hi * 100 + 1e-6) / 100, cLo);
  const [rate, setRate] = useState(Math.min(cHi, Math.max(cLo, Math.round(laneRate(w, load) * 100) / 100)));
  const [note, setNote] = useState<string | null>(null);
  const shipper = tenderedRate(load) * load.miles; // on its own carrier's haul the brokerage is paid what the load was tendered at
  const [r1, r2] = BROKERAGE.tenderRows(fd(shipper), carrier.name);
  const margin = shipper - rate * load.miles - shipper * w.cfg.board.posterFeePct;
  const send = async () => {
    const r = await order({ type: "tender_own", loadId: load.id, rate }, BROKERAGE.tenderAt(rate.toFixed(2)), "brokerage");
    if (r.ok) return onDone();
    const why = r.reason.toLowerCase();
    setNote(
      why.includes("outside the lane's band")
        ? BROKERAGE.refuseBand(cLo.toFixed(2), cHi.toFixed(2))
        : why.includes("never goes back")
          ? BROKERAGE.refusePassedBack(carrier.name)
          : why.includes("isn't operating")
            ? BROKERAGE.refuseCarrierCant(carrier.name, "its authority isn't active")
            : why.includes("only your brokerage's open loads")
              ? BROKERAGE.refuseNotDirect
              : r.reason,
    );
  };
  return (
    <div class="stack sheetcard">
      <header class="card-head backhead">
        <BackButton kind="close" onBack={onDone} />
        <b>{BROKERAGE.tenderButton(carrier.name)}</b>
      </header>
      <p class="small">{r1}</p>
      {raisedOn(load) ? <p class="muted small">{DESK.ownNoRaise(carrier.name, cHi.toFixed(2))}</p> : null}
      {raisedOn(load) ? <p class="muted small ownlapse">{DESK.ownLapse(carrier.name, tenderedRate(load).toFixed(2))}</p> : null}
      <label class="field">
        <span class="small">
          {r2} · <b>{rate.toFixed(2)}</b>/mi
        </span>
        <input class="brange" type="range" min={cLo} max={cHi} step={0.01} value={rate} {...help("broker.tenderRate")} onInput={(e) => setRate(Math.min(cHi, Math.max(cLo, Math.round(Number((e.currentTarget as HTMLInputElement).value) * 100) / 100)))} />
      </label>
      <p class="small">{BROKERAGE.allowed(cLo.toFixed(2), cHi.toFixed(2))}</p>
      <p class="small">
        {BROKERAGE.yourMargin}
        <b class={cls("num", margin > 0.5 ? "good" : "bad")}>{fd(margin)} FD</b>
      </p>
      <p class="muted small">{BROKERAGE.tenderNote1(w.cfg.token.payment.termsDays)}</p>
      <p class="muted small">{BROKERAGE.tenderNote2}</p>
      <div class="row">
        <Btn sm primary help="broker.tenderSend" act="tender_own" actAs="brokerage" onClick={() => void send()}>
          {BROKERAGE.tenderAt(rate.toFixed(2))}
        </Btn>
        <Btn sm ghost help="broker.notNow" onClick={onDone}>
          {BROKERAGE.notNow}
        </Btn>
      </div>
      {note ? <p class="bad small">{note}</p> : null}
    </div>
  );
}

/** When a result happened: the hour today, else the weekday. */
function resultWhen(w: World, t: number): string {
  const per = w.cfg.time.gameMinutesPerDay;
  return Math.floor(t / per) === Math.floor(w.t / per) ? hhmm(t) : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][Math.floor(t / per) % 7]!;
}

/**
 * What was covered: the run of results, newest first, each its spread (green) or its fall-off charge (red), today's lit;
 * then the loads moving and the invoices waiting for pay, each in a fold.
 */
function CoveredRun({ c, moving, owed, partner }: { c: Company; moving: Load[]; owed: { id: number; amountFd: number; dueDay: number }[]; partner: Company | null }): JSX.Element {
  const w = S.game!.w;
  const today = deskToday(w, c);
  const per = w.cfg.time.gameMinutesPerDay;
  const day = Math.floor(w.t / per);
  const run = [...deskResults(w, c)].reverse().slice(0, 15);
  const owedFd = owed.reduce((s, r) => s + r.amountFd, 0);
  const feePct = w.cfg.board.posterFeePct;
  return (
    <section class="bsection brun">
      <div class="bhead row">
        <h3>{DESK.runHead}</h3>
        <span class="grow" />
        <span class={cls("small num", today.fd > 0.5 ? "good" : today.fd < -0.5 ? "bad" : "muted")}>{DESK.runToday(today.covered, profitSigned(today.fd))}</span>
      </div>
      {run.length ? (
        <ol class="bchips">
          {run.map((r) => (
            <li key={`${r.kind}${r.loadId}-${r.t}`} class={cls("bchip", r.kind === "lost" ? "bad" : "good", r.undone && "undone", Math.floor(r.t / per) === day && "today")} title={`${w.net.places[r.originPlace]?.name ?? ""} → ${w.net.places[r.destPlace]?.name ?? ""}`}>
              <b class="num">{profitSigned(r.fd)}</b>
              <span>{r.kind === "lost" ? DESK.chipLost(resultWhen(w, r.t)) : resultWhen(w, r.t)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p class="muted small">{DESK.runEmpty}</p>
      )}
      {moving.length ? (
        <details class="mfold">
          <summary {...help("broker.moving")}>{DESK.movingFold(moving.length)}</summary>
          <div class="stack">
            {moving.map((l) => {
              const hauler = l.carrierId ? w.companies[l.carrierId - 1] : undefined;
              const shipper = shipperPays(w, l) * l.miles;
              const carrierPay = l.clearedRate * l.miles;
              const fee = shipper * feePct;
              const [a, b] = BROKERAGE.cardLine2(fd(shipper), fd(carrierPay), fd(fee), fd(shipper - carrierPay - fee));
              return (
                <div class="stack bookcard" key={l.id} data-load={l.id}>
                  <b>{lane(w, l)}</b>
                  <span class="small">
                    {BROKERAGE.takenBy(hauler?.name ?? "", l.clearedRate.toFixed(2))}
                    {partner && l.carrierId === partner.id ? (
                      <>
                        {" "}
                        <span class="badge">{BROKERAGE.yoursChip}</span>
                      </>
                    ) : null}
                  </span>
                  <span class="small">
                    {a}
                    <b class={shipper - carrierPay - fee < 0 ? "bad" : ""}>{b}</b>
                  </span>
                  {/* Client batch 8b item 32: no margin left once the carrier and the board's fee are paid, said so. */}
                  {carrierPay >= shipper - fee - 0.5 ? <span class="muted small">{PENDING.marginGone}</span> : null}
                </div>
              );
            })}
          </div>
        </details>
      ) : null}
      {owed.length ? (
        <details class="mfold">
          <summary {...help("broker.paid")}>{DESK.paidFold(owed.length, fd(owedFd))}</summary>
          <div class="stack">
            {owed.map((r) => (
              <p class="small" key={r.id}>
                {DESK.dueRow(fd(r.amountFd), shortDate(r.dueDay))}
              </p>
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}

/** Carriers (brokerage-ux.md section 2): who has hauled for you and their record, who may haul, and the standing order. */
export function Carriers(): JSX.Element {
  useData();
  const g = S.game!;
  const w = g.w;
  const c = me();
  const k = w.cfg.fraud.vetting;
  const lines = BROKERAGE.vettingLines(k.standard.minAuthorityDays, k.strict.minAuthorityDays, k.strict.minDelivered, cleanLoads(w.cfg));
  const o = c.orders.find((x) => x.kind === "broker");
  const [margin, setMargin] = useState<number>(o && o.kind === "broker" ? o.marginPct : w.cfg.brokerage.defaultMarginPct);
  const [open, setOpen] = useState<number>(o && o.kind === "broker" ? o.maxOpenLoads : w.cfg.brokerage.defaultOpenLoads);
  const [ownFirst, setOwnFirst] = useState<boolean>(!!(o && o.kind === "broker" && o.ownFirst));
  const partner = hasTwo(g) ? g.carrier : null;
  // Each hauler with its loads for you and its last month on record (intel.ts monthlyIntel: c.lastMonth, what Intel shows).
  const rows = deskHaulers(w, c).map((h) => {
    const co = w.companies[h.id - 1]!;
    const lm = co.lastMonth;
    const share = lm && lm.loads > 0 ? lm.onTime / lm.loads : null;
    return { ...h, co, share };
  });
  // Who to call first: the most loads for you among those on time nine loads in ten or better last month, else the most loads.
  const first = rows.find((r) => r.share !== null && r.share >= 0.9) ?? rows[0];
  const callRow = (r: (typeof rows)[number]) => (
    <li key={r.id}>
      <button type="button" class="morerow bcallrow" {...help("broker.call", { arg: r.co.name })} onClick={() => openIntel({ card: r.id })}>
        <span class="bcallname">
          <b>{r.co.name}</b>
          <span class="small muted">
            {DESK.loadsForYou(r.n)} · {r.share === null ? DESK.noRecord : DESK.onTimeLast(pct(r.share))}
          </span>
        </span>
        {r === first ? <span class="badge good">{DESK.callFirst}</span> : null}
        {partner && r.id === partner.id ? <span class="badge">{BROKERAGE.yoursChip}</span> : null}
        {r.share === null ? null : (
          <span class="bcallbar" aria-hidden="true">
            <ProgressBar share={r.share} tone={r.share < 0.8 ? "var(--accent-warn)" : "var(--accent-success)"} />
          </span>
        )}
        <span class="chev" aria-hidden="true">
          ›
        </span>
      </button>
    </li>
  );
  return (
    <Panel title="Carriers" screen="carriers">
      <Card class="bcall" title={DESK.callHead}>
        {rows.length ? (
          <>
            <p class="small muted">{DESK.callSub}</p>
            <CountedSince day={olderThanNotes(w, c)} />
            <ol class="bcalls">{rows.slice(0, 8).map((r) => callRow(r))}</ol>
            {rows.length > 8 ? (
              <details class="btfold">
                <summary class="small muted" {...help("broker.callMore")}>{DESK.callMore(rows.length - 8)}</summary>
                <ol class="bcalls">{rows.slice(8, 60).map((r) => callRow(r))}</ol>
              </details>
            ) : null}
          </>
        ) : (
          <p class="muted small">{olderThanNotes(w, c) !== null ? DEVICE.callEmpty(sinceDate(olderThanNotes(w, c)!)) : DESK.callEmpty}</p>
        )}
      </Card>
      <details class="mfold">
        <summary {...help("broker.vetting")}>{DESK.vettingFold(BROKERAGE.vetting[c.vetting])}</summary>
        <Vetting vet={c.vetting} setVet={(t) => void order({ type: "set_vetting", tier: t }, BROKERAGE.save, "brokerage")} lines={lines} />
      </details>
      <details class="mfold">
        <summary {...help("broker.terms")}>
          {DESK.termsFold}
          <span class="muted">{o && o.kind === "broker" ? DESK.termsLine(pct(o.marginPct), o.maxOpenLoads) : ""}</span>
        </summary>
        <div class="stack">
          <span class="label">{BROKERAGE.standingOrder}</span>
          <Terms margin={margin} setMargin={setMargin} open={open} setOpen={setOpen} />
          {partner ? (
            <>
              <label class="row switchrow">
                <span class="grow">{BROKERAGE.ownFirst(partner.name)}</span>
                <Switch on={ownFirst} name={BROKERAGE.ownFirst(partner.name)} help="broker.ownFirst" helpArg={partner.name} onFlip={setOwnFirst} />
              </label>
              <p class="muted small">{BROKERAGE.ownFirstRate(partner.name)}</p>
            </>
          ) : null}
          <Btn act="set_standing_orders" sm primary help="broker.save" onClick={() => void order({ type: "set_standing_orders", orders: [...c.orders.filter((x) => x.kind !== "broker"), { kind: "broker", marginPct: margin, maxOpenLoads: open, ...(ownFirst ? { ownFirst: true } : {}) }] }, BROKERAGE.saved, "brokerage").then((r) => (r.ok ? r.at === null && toast(BROKERAGE.saved) : toast(r.reason, true)))}>
            {BROKERAGE.save}
          </Btn>
        </div>
      </details>
    </Panel>
  );
}

/** Money for the brokerage in view: cash, what shippers owe it, what it owes carriers against its bond, Move money, transfers. */
export function BrokerMoney(): JSX.Element {
  useData();
  const g = S.game!;
  const w = g.w;
  const c = me();
  const partner = hasTwo(g) ? g.carrier : null;
  // The cap is the posted bond (receivables.ts postedBondFd: the licence stake and anything posted over it).
  const bond = postedBondFd(c);
  const used = brokerBooks(w).get(c.id)?.apFd ?? 0;
  const share = used / Math.max(1, bond);
  const owedBy = w.receivables.filter((r) => r.payer === c.id && r.amountFd > 0.005);
  const owedTo = w.receivables.filter((r) => r.payeeId === c.id && r.holder === c.id && r.amountFd > 0.005);
  const pair = brokerageLog(w).formed.find((f) => f.brokerId === c.id);
  const cashFd = cash(w, c);
  const toFd = owedTo.reduce((s, r) => s + r.amountFd, 0);
  const byFd = owedBy.reduce((s, r) => s + r.amountFd, 0);
  const top = Math.max(1, toFd, byFd);
  // The invoices open by themselves when there is something to do with them: a plan chosen elsewhere, or cash under zero.
  const plan = S.cashPlan.some((id) => owedTo.some((r) => r.id === id));
  return (
    <Panel title="Money" screen="broker.money">
      <Card class="cashcard moneyhero">
        <span class="label">{DESK.cash}</span>
        <p class={cls("bigcash num", cashFd < 0 && "bad")}>{fd(cashFd)} FD</p>
        <div class="bdmoney">
          <span class="small">{BROKERAGE.owedToYou}</span>
          <ProgressBar share={toFd / top} tone="var(--accent-success)" label={BROKERAGE.owedToYou} />
          <span class="num small">{fd(toFd)}</span>
          <span class="small">{BROKERAGE.owedByYou}</span>
          <ProgressBar share={byFd / top} tone="var(--accent-warn)" label={BROKERAGE.owedByYou} />
          <span class="num small">{fd(byFd)}</span>
        </div>
      </Card>
      <details class="mfold" open={plan || cashFd < 0}>
        <summary {...help("broker.owedTo")}>
          {BROKERAGE.owedToYou}
          <span class="muted">{owedTo.length}</span>
        </summary>
        <InvoiceRows c={c} />
        <p class="muted small">{BROKERAGE.riskLine(pct(w.cfg.brokerRisk.defaultRate))}</p>
      </details>
      <Card title={BROKERAGE.owedByYou}>
        <p class={`small ${share >= 1 ? "bad" : share > 0.8 ? "warn" : ""}`}>{BROKERAGE.bondMeter(fd(used), fd(bond))}</p>
        <ProgressBar share={share} tone={share >= 1 ? "var(--accent-danger)" : share > 0.8 ? "var(--accent-warn)" : "var(--accent)"} label={BROKERAGE.bondMeter(fd(used), fd(bond))} />
        {share >= 1 ? <p class="bad small">{BROKERAGE.atBond}</p> : null}
        <PostBond c={c} />
        {owedBy.length ? (
          <details class="btfold">
            <summary class="small muted" {...help("broker.owedBy")}>{DESK.owedByFold(owedBy.length, fd(byFd))}</summary>
            {owedBy.map((r) => (
              <p class="small" key={r.id}>
                {w.companies[r.payeeId - 1]?.name ?? ""} · {fd(r.amountFd)} · due {shortDate(r.dueDay)}
                {partner && r.payeeId === partner.id ? (
                  <>
                    {" "}
                    <span class="badge">{BROKERAGE.yoursChip}</span>
                  </>
                ) : null}
              </p>
            ))}
          </details>
        ) : null}
        {partner && owedBy.some((r) => r.payeeId === partner.id) ? <p class="muted small">{BROKERAGE.ownPaper(w.cfg.token.payment.termsDays)}</p> : null}
      </Card>
      {partner ? <MoveMoneyLink /> : null}
      {/* The player's long runs, item 3: where the brokerage's money went, this month by line, then its month reports. */}
      <MonthSoFar />
      <MonthReports part="top" />
      <MonthReports part="past" />
      {partner && pair ? (
        <details class="fold">
          <summary {...help("broker.transfers")}>{BROKERAGE.transfersFold}</summary>
          <p class="small">{BROKERAGE.capitalFrom(partner.name, fd(pair.capitalFd + pair.toBrokerFd))}</p>
          <p class="small">{BROKERAGE.capitalTo(partner.name, fd(pair.toCarrierFd))}</p>
        </details>
      ) : null}
    </Panel>
  );
}

/**
 * The player round of 2026-11-24 (item 10b, 10c): what a full bond does and how to raise it. The engine takes a stake on
 * the brokerage (stake_fd), which is its posted bond; the page asks first, with the amount, what it raises and how it
 * comes back, and takes back only what's over the licence stake and what's owed carriers, through the exit queue.
 */
function PostBond({ c }: { c: Company }): JSX.Element | null {
  const w = S.game!.w;
  const k = w.cfg.token.staking;
  const [ask, setAsk] = useState<number | null>(null);
  const [back, setBack] = useState<number | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  if (!k.enabled) return null;
  const bond = postedBondFd(c);
  const cashFd = cash(w, c);
  const free = Math.max(0, bond - Math.max(k.roles.broker, brokerApFd(w, c.id)));
  const field = (id: string) => Number((document.getElementById(id) as HTMLInputElement | null)?.value) || 0;
  const send = async (a: Action, ok: string): Promise<boolean> => {
    const r = await order(a, ok);
    setNote(r.ok ? { text: r.at === null ? ok : `Sent · in effect ${hhmm(r.at)}`, bad: false } : { text: r.reason, bad: true });
    return r.ok;
  };
  // The producer's review of part 1: Take bond back has its own box and asks first, as Post more bond does. The bond drops
  // when it's sent (staking.ts unstakeFd) and the FD reaches cash after the exit queue's days.
  const leaves = shortDate(dayOf(w.t, w.cfg) + k.exitDays);
  return (
    <>
      {contractOn(w) ? <p class="muted small">{PENDING.bondFull}</p> : null}
      <div class="row">
        <input type="number" id="bond-fd" min="1" step="1000" defaultValue="10000" aria-label={PENDING.bondPostField} {...help("broker.bondFd")} />
        <Btn primary disabled={cashFd < 1} help="broker.bondPost" act="stake_fd" shut={SHUT.cash} onClick={() => (setBack(null), setAsk(Math.max(0, Math.min(field("bond-fd"), cashFd))))}>
          {PENDING.bondPost}
        </Btn>
      </div>
      {free >= 1 ? (
        <>
          <p class="muted small">{PENDING.bondTakeBackOver(fd(free))}</p>
          <div class="row">
            <input type="number" id="bond-back-fd" min="1" step="1000" max={String(Math.floor(free))} defaultValue={String(Math.floor(free))} aria-label={PENDING.bondBackField} {...help("broker.bondBackFd")} />
            <Btn help="broker.bondBack" act="unstake_fd" onClick={() => (setAsk(null), setBack(Math.max(0, Math.min(field("bond-back-fd"), free))))}>{PENDING.bondTakeBack(k.exitDays)}</Btn>
          </div>
        </>
      ) : null}
      {ask !== null && ask > 0 ? (
        <Card>
          <header class="card-head backhead">
            <BackButton kind="close" onBack={() => setAsk(null)} />
            <h3>{PENDING.bondSheetTitle}</h3>
          </header>
          <p class="small">{PENDING.bondSheetAmount(fd(ask), fd(bond), fd(bond + ask))}</p>
          <p class="small">{PENDING.bondSheetRaises(fd(bond + ask))}</p>
          <p class="small">{PENDING.bondSheetBack(k.exitDays, fd(k.roles.broker))}</p>
          <div class="row">
            <Btn act="stake_fd" primary onClick={() => void send({ type: "stake_fd", fd: ask }, PENDING.bondPosted(fd(ask))).then((ok) => ok && setAsk(null))} help="broker.bondPostGo">
              {/* QA's players-bc pass: the bond's own word, not the stake's ("STAKE 1,000 FD" under "Post more bond?"). */}
              {PENDING.bondPostGo(fd(ask))}
            </Btn>
            <Btn ghost help="broker.notNow" onClick={() => setAsk(null)}>
              {FINANCE.notNow}
            </Btn>
          </div>
        </Card>
      ) : null}
      {back !== null && back > 0 ? (
        <Card>
          <header class="card-head backhead">
            <BackButton kind="close" onBack={() => setBack(null)} />
            <h3>{PENDING.bondBackTitle}</h3>
          </header>
          <p class="small">{PENDING.bondBackAmount(fd(back), fd(bond), fd(bond - back))}</p>
          <p class="small">{PENDING.bondBackCaps(fd(bond - back), fd(brokerApFd(w, c.id)))}</p>
          <p class="small">{PENDING.bondBackLeaves(fd(back), leaves, k.exitDays)}</p>
          <div class="row">
            <Btn act="unstake_fd" primary onClick={() => void send({ type: "unstake_fd", fd: back, instant: false }, PENDING.bondTakeBackDone(fd(back), leaves)).then((ok) => ok && setBack(null))} help="broker.bondBackGo">
              {PENDING.bondBackGo(fd(back))}
            </Btn>
            <Btn ghost help="broker.notNow" onClick={() => setBack(null)}>
              {FINANCE.notNow}
            </Btn>
          </div>
        </Card>
      ) : null}
      {note ? <p class={note.bad ? "bad small" : "small"}>{note.text}</p> : null}
    </>
  );
}

/** "Move money ›" and its sheet, on either company's Money when the player has both. */
export function MoveMoneyLink(): JSX.Element | null {
  const [open, setOpen] = useState(false);
  if (!hasTwo(S.game)) return null;
  return open ? (
    <MoveMoney onDone={() => setOpen(false)} />
  ) : (
    <button type="button" class="morerow" {...help("broker.moveLink")} onClick={() => setOpen(true)}>
      <span>{BROKERAGE.moveLink}</span>
    </button>
  );
}

/** Why money can't leave `from` now, in the writer's words (brokerage.ts transferCapital's guards), or null. */
function moveRefusal(w: World, from: Company, fdAmount: number): string | null {
  const fee = fdAmount * w.cfg.brokerage.transferFeePct;
  const paper = from.role === "broker" && (from.openBrokerLoads > 0 || w.receivables.some((r) => r.payer === from.id));
  if (from.liquidatingSince !== null) return BROKERAGE.refuseMoveWinding(from.name);
  if (from.tierGraceDay !== null && (dayOf(w.t, w.cfg) < from.tierGraceDay || paper || from.role !== "broker")) return from.role === "broker" && !brokerLicensed(w, from) ? FIXES.refuseMoveStakeBy(from.name, fdFull(Math.max(0, w.cfg.token.staking.roles.broker - from.stakedFd))) : BROKERAGE.refuseMoveStake(from.name);
  if (from.role === "broker" && !brokerLicensed(w, from) && paper) return BROKERAGE.refuseMoveBond(fd(0));
  if (from.weeksInDebt > 0) return BROKERAGE.refuseMoveOverdue(from.name);
  if (cash(w, from) < fdAmount + fee) return BROKERAGE.refuseMoveNegative(from.name);
  return null;
}

/** Move money (brokerage-ux.md section 8): the owner's capital, either way, for the fee; equity, never revenue. */
function MoveMoney({ onDone }: { onDone: () => void }): JSX.Element {
  useData();
  const g = S.game!;
  const w = g.w;
  const [fromKind, setFromKind] = useState(kindInView(g));
  const from = fromKind === "brokerage" ? g.brokerage! : g.carrier!;
  const to = fromKind === "brokerage" ? g.carrier! : g.brokerage!;
  const feePct = w.cfg.brokerage.transferFeePct;
  const all = Math.max(0, Math.floor(cash(w, from) / (1 + feePct)));
  const [amount, setAmount] = useState(Math.min(1_000, all));
  const fee = amount * feePct;
  const why = amount > 0 ? moveRefusal(w, from, amount) : null;
  const callBack = why === null ? callBackSheetLine(w, from, to, amount) : null;
  const send = async () => {
    const r = await order({ type: "transfer_capital", fd: amount }, BROKERAGE.moveButton(fd(amount)), fromKind);
    if (r.ok) onDone();
  };
  return (
    <Card>
      <header class="card-head backhead">
        <BackButton kind="close" onBack={onDone} />
        <h3>{BROKERAGE.moveTitle}</h3>
      </header>
      <div class="row">
        <span class="small">{BROKERAGE.moveDirection(from.name, to.name)}</span>
        <Btn sm ghost help="broker.swap" onClick={() => setFromKind(fromKind === "brokerage" ? "carrier" : "brokerage")}>
          ⇅ {BROKERAGE.swap}
        </Btn>
      </div>
      <label class="field">
        <span class="label">{BROKERAGE.amount}</span>
        <input type="number" min={0} step={100} value={amount} {...help("broker.amount")} onInput={(e) => setAmount(Math.max(0, Number((e.currentTarget as HTMLInputElement).value) || 0))} />
      </label>
      <div class="row">
        <Btn sm help="broker.amountSet" helpArg={fd(1_000)} onClick={() => setAmount(Math.min(1_000, all))}>{fd(1_000)}</Btn>
        <Btn sm help="broker.amountSet" helpArg={fd(5_000)} onClick={() => setAmount(Math.min(5_000, all))}>{fd(5_000)}</Btn>
        <Btn sm help="broker.amountAll" onClick={() => setAmount(all)}>{BROKERAGE.allYouCan}</Btn>
      </div>
      <Kv
        rows={[
          [BROKERAGE.moveFee(pct(feePct), fd(fee)), ""],
          [BROKERAGE.arrives(fd(amount)), ""],
          [BROKERAGE.moveAfter(from.name, fd(cash(w, from) - amount - fee)), ""],
          [BROKERAGE.moveAfter(to.name, fd(cash(w, to) + amount)), ""],
        ]}
      />
      <p class="muted small">{BROKERAGE.moveNote1}</p>
      <p class="muted small">{BROKERAGE.moveNote2}</p>
      {/* Page batch P32, item D: what a wind-up of the sender could call back (insolvency.capitalCallBack). */}
      {callBack ? <p class="small callback">{callBack}</p> : null}
      {why ? <p class="bad small">{why}</p> : null}
      <div class="row">
        <Btn sm primary disabled={!(amount > 0) || why !== null} help="broker.moveGo" act="transfer_capital" actAs={fromKind} shut={why ?? SHUT.noAmount} onClick={() => void send()}>
          {BROKERAGE.moveButton(fd(amount))}
        </Btn>
        <Btn sm ghost help="broker.notNow" onClick={onDone}>
          {BROKERAGE.notNow}
        </Btn>
      </div>
    </Card>
  );
}

/** Pass to the brokerage (Rule A), on the carrier's direct-contract tender: the shipper's payable moves with the load. */
export function PassToBrokerage({ load }: { load: Load }): JSX.Element | null {
  const g = S.game!;
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!hasTwo(g) || load.contractId === 0) return null;
  const w = g.w;
  const b = g.brokerage!;
  const contract = w.contracts.find((k) => k.id === load.contractId);
  const o = b.orders.find((x) => x.kind === "broker");
  const ceiling = (contract?.ratePerMile ?? 0) * (1 - (o && o.kind === "broker" ? o.marginPct : 0));
  const bond = w.cfg.token.staking.roles.broker;
  const books = brokerBooks(w);
  const usedAfter = (books.get(b.id)?.apFd ?? 0) + ceiling * load.miles;
  // Greyed out, with the reason, when a check fails (the engine's passTender checks, read ahead).
  const grey = !brokerLicensed(w, b)
    ? BROKERAGE.refusePassClosed(b.name, "it's below its minimum stake")
    : b.authority.status !== "active" || b.liquidatingSince !== null
      ? BROKERAGE.refusePassClosed(b.name, "its authority isn't active")
      : apCapBlock(w, b, books.get(b.id), ceiling * load.miles, true)
        ? BROKERAGE.refusePassBond(b.name)
        : w.t >= load.tenderUntil
          ? BROKERAGE.refusePassWindow
          : null;
  const [r1, r2] = BROKERAGE.passRows(b.name, fd((contract?.ratePerMile ?? 0) * load.miles), fd(usedAfter), fd(bond));
  const [t1, t2] = BROKERAGE.passThen(b.name);
  const send = async () => {
    const r = await order({ type: "pass_tender", loadId: load.id }, BROKERAGE.passButton(b.name), "carrier");
    if (r.ok) return setOpen(false);
    if (r.unsent) return setNote(r.reason);
    const why = r.reason.toLowerCase();
    setNote(why.includes("bond cap") ? BROKERAGE.refusePassBond(b.name) : why.includes("window") ? BROKERAGE.refusePassWindow : why.includes("only your direct contract") ? BROKERAGE.refusePassBoard : BROKERAGE.refusePassClosed(b.name, why.replace(/\.$/, "")));
  };
  if (!open)
    return (
      <div class="stack">
        <Btn disabled={grey !== null} help="broker.pass" act="pass_tender" actAs="carrier" helpArg={b.name} shut={grey} onClick={() => setOpen(true)}>
          {BROKERAGE.passButton(b.name)}
        </Btn>
        <span class="muted small">{grey ?? BROKERAGE.passUnder(b.name)}</span>
      </div>
    );
  return (
    <div class="stack sheetcard">
      <header class="card-head backhead">
        <BackButton kind="close" onBack={() => setOpen(false)} />
        <b>{BROKERAGE.passButton(b.name)}</b>
      </header>
      <p class="small">{r1}</p>
      <p class="small">{r2}</p>
      <p class="small">{t1}</p>
      <p class="small">{t2}</p>
      <div class="row">
        <Btn sm primary help="broker.passGo" act="pass_tender" actAs="carrier" helpArg={b.name} onClick={() => void send()}>
          {BROKERAGE.passButton(b.name)}
        </Btn>
        <Btn sm ghost help="broker.notNow" onClick={() => setOpen(false)}>
          {BROKERAGE.notNow}
        </Btn>
      </div>
      {note ? <p class="bad small">{note}</p> : null}
    </div>
  );
}
