import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { BROKERAGE } from "../../copy.js";
import { hasTwo } from "../../companies.js";
import { hubOpen, partnerOf, VETTING_NAMES, type Company, type World } from "@lanes/engine";
import { INTEL } from "../../copy.js";
import { COMPANY, countWord, countWords, onDay, RIVALS } from "../../copy-rivals.js";
import { DEVICE } from "../../copy-server.js";
import { sinceDate, weekCountedFrom } from "../../server/notes.js";
import { cls, fdFull, grouped, pct, shortDate } from "../../format.js";
import { isHuman } from "../../game.js";
import { newBrokerLine, posterOf } from "../../board.js";
import { insuranceBand, intelRows, monthKept, ownCosts, pastSeasons, ranked, safetyBand, type IntelRow } from "../../intel.js";
import { closedCo, spotOf } from "../../ranks.js";
import { canRival, FIGS, firstSeen, lastLoad, loadsToWin, milesPerLoad, pastResults, pastWeeks, readKept, resultOf, rivalsOf, runOf, score, swapRival, swapChoices, thisWeek, topLane, truckMove, weekOf, type Week } from "../../rivals.js";
import { DRIVER_FACES, truckFrameUrl } from "../../assets.js";
import { ASSETS } from "../../mapart.js";
import { worldMark } from "../../onboard.js";
import { bumpData, openIntel, S, setTab, useData } from "../../state.js";
import { Btn, Card, Kv, Panel } from "../bits.js";
import { Fig } from "../Explain.js";
import { PENDING } from "../../copy-pending.js";
import { EconomyReport } from "../EconomyReport.js";
import { WINDOWS } from "../../copy-windows.js";
import { lostFreightLifts } from "../../rateset.js";
import { hubLosses } from "../../windowsui.js";
import { Stamp } from "../Stamp.js";
import { faceOf } from "./Ranks.js";
import { help, type HelpKey } from "../../helplines.js";
import { PayersPro } from "../pro/PayersPro.js";
import { RivalPro } from "../pro/RivalPro.js";

/**
 * Intel: the player's three rivals and the week's race against each (rivals.ts), then the market's lost loads, the
 * freight economy and every company, players and AI, carriers and brokers, folded under them. A tap on any company opens
 * its page. Never a figure from which live cash can be derived (the director's row 1): no cash, worth, balance, stake
 * amount, loan or debt of another company.
 */
export function Intel(): JSX.Element {
  useData();
  const g = S.game!;
  const w = g.w;
  const f = S.intel;
  const rows = intelRows(w);
  if (f.card !== null) {
    const row = rows.find((r) => r.c.id === f.card);
    if (row) return <Panel title={INTEL.title} screen="intel.card">{<CompanyCard row={row} own={row.c === g.carrier || (!!g.brokerage && row.c === g.brokerage)} rows={rows} />}</Panel>;
  }
  const lost = hubLosses(w);
  return (
    <Panel title={RIVALS.title} screen="intel">
      <Rivals />
      {lost.length ? (
        <details class="cockfold">
          <summary {...help("intel.lost", { arg: WINDOWS.hubLostHelp(lostFreightLifts(w.cfg)) })}>{RIVALS.lostFold(w.net.hubs[lost[0]!.hub]!.name, lost[0]!.lost)}</summary>
          {lost.map((x) => (
            <p key={x.hub} class="small">
              {WINDOWS.hubLost(w.net.hubs[x.hub]!.name, x.lost, x.liftPct)}
            </p>
          ))}
        </details>
      ) : null}
      {/* The public monthly report (Jeff's yes, 2026-11-13; econreport.ts): aggregates only. */}
      <details class="cockfold">
        <summary {...help("intel.econ")}>{RIVALS.econFold}</summary>
        <EconomyReport />
      </details>
      <EveryCompany rows={rows} />
      <PayersPro />
    </Panel>
  );
}

/** A company's page's way back: to the screen it was opened from, else Intel's list. */
export function intelBack(): void {
  const to = S.intel.back;
  S.intel = { ...S.intel, card: null, back: null };
  if (to) setTab(to);
  else bumpData();
}

// --- The rivals ------------------------------------------------------------------------------

/** The device's key for the carrier's rivals in this world. */
const scopeOf = (w: World, me: Company): string => worldMark(w, me, "rivals");
const today = (w: World): number => Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
const hubName = (w: World, c: Company): string => w.net.hubs[c.homeHub]?.name ?? "";
const trucksOf = (w: World, c: Company): number => (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").length;
/**
 * A company's face: Ranks' painted driver for it, unless one of the player's rivals listed before it already wears that
 * face, then the next free one in the same look; the same on the rivals' cards and on the company's page.
 */
function faceUrl(w: World, c: Company): string {
  const me = S.game!.carrier;
  const ids = me && me.role === "carrier" ? (readKept(scopeOf(w, me)) ?? []) : [];
  const at = ids.indexOf(c.id);
  const taken = new Set(ids.slice(0, Math.max(0, at)).map((id) => faceOf(w, w.companies[id - 1]!)));
  let face = faceOf(w, c);
  for (let k = 1; at > 0 && taken.has(face) && k < DRIVER_FACES; k++) face = face.replace(/\d+$/, (n) => String((Number(n) % DRIVER_FACES) + 1));
  return `${ASSETS}people/${face}.png`;
}
const truckWord = (n: number): string => (n === 1 ? "1 truck" : `${grouped(n)} trucks`);

/** The closed weeks this page saw whole: its notes may begin in the middle of one. */
const wholeWeek = (w: World) => (x: { wk: number }): boolean => weekCountedFrom(w, x.wk) === null;
const pastRace = (w: World, me: Company, c: Company) => pastResults(w, me, c).filter(wholeWeek(w));

/** The week's race against three rivals: one card each, with the week's heading and the colours' key above them. */
function Rivals(): JSX.Element | null {
  const g = S.game!;
  const w = g.w;
  const me = g.carrier;
  const [, redraw] = useState(0);
  if (!me || me.role !== "carrier" || closedCo(me)) return null;
  const scope = scopeOf(w, me);
  const ids = rivalsOf(w, me, scope);
  const d = today(w);
  const wk = weekOf(d);
  const from = weekCountedFrom(w);
  return (
    <section class="duels" aria-label={RIVALS.head}>
      <header class="duelshead">
        <h3>{RIVALS.head}</h3>
        <p class="small muted">
          {RIVALS.week(shortDate(wk * 7), 6 - (d % 7))}
          {from !== null ? <span style={{ display: "block" }}>{DEVICE.race(sinceDate(from))}</span> : null}
        </p>
        <p class="duelkey small" aria-hidden="true">
          <i class="me" />
          {RIVALS.key.you}
          <i class="them" />
          {RIVALS.key.them}
        </p>
      </header>
      {ids.length ? (
        ids.map((id, i) => (
          <RivalCard
            key={`${i}:${id}`}
            id={id}
            i={i}
            ids={ids}
            swap={(to) => {
              swapRival(scope, ids, i, to);
              redraw((x) => x + 1);
            }}
          />
        ))
      ) : (
        <p class="small muted">{RIVALS.none}</p>
      )}
      <button type="button" class="linkish small" {...help("intel.howOthers")} onClick={() => openIntel({ card: me.id })}>
        {RIVALS.howOthers}
      </button>
    </section>
  );
}

/** Two figures as one bar: the player's share from the left in teal, the rival's from the right. */
function DuelBar({ a, b, label }: { a: number; b: number; label: string }): JSX.Element {
  const sum = a + b;
  const share = sum > 0 ? a / sum : 0.5;
  return (
    <span class={cls("duelbar", sum <= 0 && "none")} role="img" aria-label={label}>
      <i class="me" style={{ width: `${(share * 100).toFixed(1)}%` }} />
      <i class="them" style={{ width: `${((1 - share) * 100).toFixed(1)}%` }} />
    </span>
  );
}

/** One true line about a rival, the most telling first: a truck bought or let go, a run of weeks, a lane, a habit, a size. */
export function rivalLine(w: World, me: Company, c: Company): string {
  const d = today(w);
  const move = truckMove(w, c);
  if (move && d - move.day < 7) {
    const when = onDay(move.day, d, shortDate(move.day));
    return move.to > move.from ? RIVALS.line.grew(move.to, when) : RIVALS.line.shrank(move.to, when);
  }
  const run = runOf(pastRace(w, me, c));
  if (run && run.n >= 2 && run.result !== "level") return run.result === "lost" ? RIVALS.line.beatYou(run.n) : RIVALS.line.youBeat(run.n);
  const lane = topLane(w, c);
  // A week this page saw only a part of is told from the day it began to see it.
  const from = weekCountedFrom(w);
  if (from !== null) {
    const since = sinceDate(from);
    const [them, mine] = [thisWeek(w, c), thisWeek(w, me)];
    if (lane && lane.n >= 2 && !lane.last) return DEVICE.lane(w.net.hubs[lane.a]?.name ?? "", w.net.hubs[lane.b]?.name ?? "", lane.n === 2 ? "twice" : `${countWord(lane.n)} times`, since);
    if (them.loads >= 3 && them.loads - them.onTime >= 2) return DEVICE.late(countWord(them.loads - them.onTime), countWord(them.loads), since);
    if (them.loads >= 2 && them.loads > mine.loads) return DEVICE.loads(countWords(them.loads), countWord(mine.loads), since);
  } else if (lane && lane.n >= 2 && (!lane.last || wholeWeek(w)({ wk: weekOf(d) - 1 }))) return RIVALS.line.lane(w.net.hubs[lane.a]?.name ?? "", w.net.hubs[lane.b]?.name ?? "", lane.n, lane.last);
  const them = thisWeek(w, c);
  if (from === null && them.loads >= 3 && them.loads - them.onTime >= 2) return RIVALS.line.late(them.loads - them.onTime, them.loads);
  const mine = thisWeek(w, me);
  if (from === null && them.loads >= 2 && them.loads > mine.loads) return RIVALS.line.loads(them.loads, mine.loads);
  const load = lastLoad(w, c);
  if (load && d - load.day < 3) return RIVALS.line.hauled(w.net.hubs[load.a]?.name ?? "", w.net.hubs[load.b]?.name ?? "", onDay(load.day, d, shortDate(load.day)));
  if (me.milesTotal > 0 && c.milesTotal > 0) {
    const r = c.milesTotal / me.milesTotal;
    if (r >= 2) return RIVALS.line.times(Math.floor(r));
    if (r <= 0.5) return RIVALS.line.half;
  }
  if (them.loads === 0 && d % 7 >= 2) return from !== null ? DEVICE.idle(sinceDate(from)) : RIVALS.line.idle;
  if (c.createdDay > me.createdDay && d - c.createdDay < 14) return RIVALS.line.young(d - c.createdDay);
  const s = spotOf(w, c, "miles");
  const m = spotOf(w, me, "miles");
  return s && m ? RIVALS.line.place(s.rank, m.rank) : RIVALS.line.young(d - c.createdDay);
}

/** What closes the gap this week, from where the two stand. */
export function gapLine(w: World, me: Company, c: Company, a: Week, b: Week): string {
  const none = a.loads + b.loads + a.miles + b.miles <= 0;
  // Counted from the middle of the week: how it stands here says nothing sure of who wins it.
  if (weekCountedFrom(w) !== null) return none ? DEVICE.raceNone : "";
  if (none) return RIVALS.nobodyYet;
  const sunday = today(w) % 7 === 6;
  if (resultOf(a, b) === "won") {
    const k = loadsToWin(b, a, milesPerLoad(w, c));
    return k === null ? RIVALS.safe : RIVALS.holdOn(k);
  }
  const k = loadsToWin(a, b, milesPerLoad(w, me));
  return k === null ? RIVALS.outOfReach : RIVALS.toWin(k, sunday);
}

function RivalCard({ id, i, ids, swap }: { id: number; i: number; ids: readonly number[]; swap: (to: number) => void }): JSX.Element | null {
  const g = S.game!;
  const w = g.w;
  const me = g.carrier!;
  const [picking, setPicking] = useState(false);
  const c = w.companies[id - 1];
  if (!c) return null;
  if (picking) return <SwapPicker c={c} ids={ids} pick={(to) => (setPicking(false), swap(to))} cancel={() => setPicking(false)} />;
  const shut = closedCo(c);
  const a = thisWeek(w, me);
  const b = thisWeek(w, c);
  const s = score(a, b);
  const none = a.loads + b.loads + a.miles + b.miles <= 0;
  const res = none ? "level" : resultOf(a, b);
  const said = res === "won" ? RIVALS.lead : res === "lost" ? RIVALS.behind : RIVALS.level;
  const past = pastRace(w, me, c);
  const d = today(w);
  // The week just closed, said through the new week's first day.
  const last = d % 7 === 0 ? past.find((x) => x.wk === weekOf(d) - 1) : undefined;
  const lastA = last ? pastWeeks(w, me).find((x) => x.wk === last.wk) : undefined;
  const lastB = last ? pastWeeks(w, c).find((x) => x.wk === last.wk) : undefined;
  const lastScore = lastA && lastB ? score(lastA, lastB) : null;
  return (
    <article class={cls("duel", res === "won" && "lead", res === "lost" && "behind", shut && "shut")} style={{ "--i": i } as JSX.CSSProperties}>
      <div class="duelhead">
        <button type="button" class="duelwho" {...help("intel.open", { arg: c.name })} onClick={() => openIntel({ card: c.id })}>
          <img class="duelface" src={faceUrl(w, c)} alt="" />
          <span class="duelname">
            <b>{c.name}</b>
            <small>
              {hubName(w, c)} · {truckWord(trucksOf(w, c))}
              {isHuman(c) ? <span class="chip good">{INTEL.player}</span> : null}
            </small>
          </span>
        </button>
        {shut ? null : (
          <span class="duelscore" role="img" aria-label={`${said}, ${RIVALS.scoreSaid(s.won, s.lost)}`}>
            <b aria-hidden="true">
              {s.won}–{s.lost}
            </b>
            <small aria-hidden="true">{said}</small>
          </span>
        )}
      </div>
      {shut ? (
        <>
          <p class="small">{RIVALS.closed(c.name)}</p>
          <Btn sm primary help="intel.swapClosed" helpArg={c.name} onClick={() => setPicking(true)}>
            {RIVALS.swap}
          </Btn>
        </>
      ) : (
        <>
          <p class="duelline small">{rivalLine(w, me, c)}</p>
          {last && lastScore ? (
            <p class="duellast small">
              <Stamp word={RIVALS.lastWeek[last.result]} ink={last.result === "won" ? "green" : "grey"} kind="result" id={`duel:${c.id}:${last.wk}`} size={40} inline />
              <span>{RIVALS.lastWeekSaid(last.result, lastScore.won, lastScore.lost)}</span>
            </p>
          ) : null}
          <div class="duelrows">
            {FIGS.map((f) => (
              <div class="duelrow" key={f}>
                <span class="duellabel">{RIVALS.fig[f]}</span>
                <span class={cls("duelv me", a[f] > b[f] && "up")}>{grouped(Math.round(a[f]))}</span>
                <DuelBar a={a[f]} b={b[f]} label={`${RIVALS.fig[f]}: ${RIVALS.key.you} ${grouped(Math.round(a[f]))}, ${c.name} ${grouped(Math.round(b[f]))}`} />
                <span class={cls("duelv them", b[f] > a[f] && "up")}>{grouped(Math.round(b[f]))}</span>
              </div>
            ))}
          </div>
          {past.length ? (
            <p class="duelpills small" role="img" aria-label={`${RIVALS.pastLabel}: ${past.map((x) => RIVALS.pillSaid[x.result]).join(", ")}`}>
              <span class="label" aria-hidden="true">
                {RIVALS.pastLabel}
              </span>
              {past.map((x) => (
                <i key={x.wk} class={x.result} aria-hidden="true">
                  {RIVALS.pill[x.result]}
                </i>
              ))}
            </p>
          ) : null}
          <div class="duelfoot">
            <p class="duelgap small">{gapLine(w, me, c, a, b)}</p>
            <Btn sm ghost help="intel.swap" helpArg={c.name} onClick={() => setPicking(true)}>
              {RIVALS.swap}
            </Btn>
          </div>
        </>
      )}
    </article>
  );
}

/** A company as a row to pick: its face, name, city and trucks. */
function PickRow({ c, pick, out = false }: { c: Company; pick: () => void; out?: boolean }): JSX.Element {
  const w = S.game!.w;
  return (
    <button type="button" class="duelpick" {...help(out ? "intel.replace" : "intel.pick", { arg: c.name })} onClick={pick}>
      <img class="duelface sm" src={faceUrl(w, c)} alt="" />
      <span class="duelname">
        <b>{c.name}</b>
        <small>
          {hubName(w, c)} · {truckWord(trucksOf(w, c))}
          {isHuman(c) ? <span class="chip good">{INTEL.player}</span> : null}
        </small>
      </span>
    </button>
  );
}

/** Swapping a rival: the nearest in size first, or any carrier by name. */
function SwapPicker({ c, ids, pick, cancel }: { c: Company; ids: readonly number[]; pick: (id: number) => void; cancel: () => void }): JSX.Element {
  const g = S.game!;
  const w = g.w;
  const me = g.carrier!;
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const list = query
    ? intelRows(w)
        .filter((r) => canRival(me, r.c) && !ids.includes(r.c.id) && r.c.name.toLowerCase().includes(query))
        .slice(0, 6)
        .map((r) => r.c)
    : swapChoices(w, me, ids).map((x) => w.companies[x - 1]!);
  return (
    <article class="duel picking">
      <p class="label">{RIVALS.swapFor(c.name)}</p>
      <input type="search" class="intelfind" placeholder={RIVALS.find} aria-label={RIVALS.find} {...help("intel.findRival")} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      <div class="duelpicks">{list.length ? list.map((x) => <PickRow key={x.id} c={x} pick={() => pick(x.id)} />) : <p class="small muted">{RIVALS.noMatch(q.trim())}</p>}</div>
      <Btn sm ghost help="intel.cancel" onClick={cancel}>
        {RIVALS.cancel}
      </Btn>
    </article>
  );
}

// --- Every company ---------------------------------------------------------------------------

/** The list: search, filters and sort, folded under the rivals; a door with a filter (openIntel) unfolds it and brings it into view. */
function EveryCompany({ rows }: { rows: IntelRow[] }): JSX.Element {
  const g = S.game!;
  const w = g.w;
  const me = g.player;
  const f = S.intel;
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!S.intel.jump) return;
    S.intel = { ...S.intel, jump: false };
    ref.current?.scrollIntoView({ block: "start" });
  }, [f.jump]);
  const set = (p: Partial<typeof f>) => {
    S.intel = { ...S.intel, ...p, shown: 50 };
    bumpData();
  };
  const q = f.q.trim().toLowerCase();
  const myHub = me ? me.homeHub : -1;
  const hubIdx = f.hub !== null ? w.net.hubs.findIndex((h) => h.id === f.hub) : -1;
  const shown = f.list
    ? ranked(rows, f.sort).filter(
        ({ r }) =>
          (!q || r.c.name.toLowerCase().includes(q)) && (!f.myHub || r.c.homeHub === myHub) && (hubIdx < 0 || r.c.homeHub === hubIdx) && (!f.players || r.player) && (!f.brokers || r.broker),
      )
    : [];
  // With two companies, both are the player's own (brokerage-ux.md section 4).
  const mine = (c: Company) => c === me || (hasTwo(g) && (c === g.carrier || c === g.brokerage));
  const chip = (on: boolean, label: string, flip: () => void, key: HelpKey) => (
    <Btn sm on={on} help={key} onClick={flip}>
      {label}
    </Btn>
  );
  // No match, the filters in words (the writer's strings): a name first, else who and where.
  const where = hubIdx >= 0 ? w.net.hubs[hubIdx]!.name : f.myHub && me ? w.net.hubs[myHub]!.name : null;
  const noneText = q ? INTEL.noneCalled(f.q.trim()) : where ? INTEL.noneAt(f.brokers ? "brokers" : f.players ? "players" : "companies", where) : INTEL.none;
  return (
    <details
      ref={ref}
      class="cockfold intellist"
      open={f.list}
      onToggle={(e) => {
        const open = (e.currentTarget as HTMLDetailsElement).open;
        if (open !== S.intel.list) {
          S.intel = { ...S.intel, list: open };
          bumpData();
        }
      }}
    >
      <summary {...help("intel.every")}>{RIVALS.every(rows.length)}</summary>
      {f.list ? (
        <>
          <input type="search" class="intelfind" placeholder={INTEL.find} aria-label={INTEL.find} {...help("intel.find")} value={f.q} onInput={(e) => set({ q: (e.target as HTMLInputElement).value })} />
          <div class="row chips">
            {me ? chip(f.myHub, INTEL.myHub, () => set({ myHub: !f.myHub, hub: null }), "intel.myHub") : null}
            <select aria-label={INTEL.hub} {...help("intel.hub")} value={f.hub ?? ""} onChange={(e) => set({ hub: (e.target as HTMLSelectElement).value || null, myHub: false })}>
              <option value="">{INTEL.anyHub}</option>
              {/* Page batch P85a, item 13: a city the open map hasn't opened yet (freight.openMap) is no company's home, so it is
                  left out, unless a company is based there all the same. */}
              {w.net.hubs
                .filter((_, i) => hubOpen(w, i) || w.companies.some((x) => x.homeHub === i))
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            {chip(f.players, INTEL.players, () => set({ players: !f.players }), "intel.players")}
            {chip(f.brokers, INTEL.brokers, () => set({ brokers: !f.brokers }), "intel.brokers")}
          </div>
          <div class="row">
            <span class="label">{INTEL.sortBy}</span>
            {(["miles", "trucks", "month"] as const).map((s) => (
              <Btn sm key={s} on={f.sort === s} help="intel.sort" helpArg={s === "miles" ? INTEL.sortMiles : s === "trucks" ? INTEL.sortTrucks : INTEL.sortMonth} onClick={() => set({ sort: s })}>
                {s === "miles" ? INTEL.sortMiles : s === "trucks" ? INTEL.sortTrucks : INTEL.sortMonth}
              </Btn>
            ))}
          </div>
          {f.sort === "month" && !rows.some((r) => r.c.lastMonth) ? <p class="muted small">{PENDING.noMonthYet}</p> : null}
          {shown.length ? (
            <div class="intelrows">
              {shown.slice(0, f.shown).map((x) => (
                <Row key={x.r.c.id} x={x} own={mine(x.r.c)} />
              ))}
            </div>
          ) : (
            <>
              <p class="muted">{noneText}</p>
              <Btn help="intel.clear" onClick={() => set({ q: "", myHub: false, hub: null, players: false, brokers: false })}>{INTEL.clear}</Btn>
            </>
          )}
          {shown.length > f.shown ? (
            <Btn
              help="intel.moreRows"
              onClick={() => {
                S.intel = { ...S.intel, shown: S.intel.shown + PAGE };
                bumpData();
              }}
            >
              {INTEL.more(PAGE)}
            </Btn>
          ) : null}
        </>
      ) : null}
    </details>
  );
}

const r0 = (x: { r: IntelRow }): IntelRow => x.r;

/** A row: rank, name and marks; then the home city, trucks and Miles (a broker: its credit, which a carrier reads first). */
function Row({ x, own }: { x: { r: IntelRow; rank: number }; own?: boolean }): JSX.Element {
  const w = S.game!.w;
  // Client batch 8b item 33: sorted by the month, each row says the figure it's ranked by.
  const month = S.intel.sort === "month" && r0(x).c.lastMonth ? ` · ${PENDING.monthKept(fdFull(monthKept(r0(x).c)))}` : "";
  const { r, rank } = x;
  const hub = w.net.hubs[r.c.homeHub]?.name ?? "";
  return (
    <button type="button" class={cls("intelrow", own && "you")} {...help("intel.open", { arg: r.c.name })} onClick={() => openCard(r.c.id)}>
      <span>
        #{rank} · <b>{r.c.name}</b>
        {r.player ? <span class="chip good">{INTEL.player}</span> : null}
        {r.broker ? <span class="chip">{INTEL.broker}</span> : null}
        {own ? (
          <>
            <span class="chip muted">{safetyBand(r.c).rating}</span>
            <span class="chip muted">
              {INTEL.credit} {r.credit}
            </span>
          </>
        ) : null}
      </span>
      <span class="muted small">
        {r.broker ? INTEL.line2Broker(hub, r.credit) : INTEL.line2(hub, r.trucks, fdFull(r.miles))}
        {month}
      </span>
    </button>
  );
}

function openCard(id: number): void {
  S.intel = { ...S.intel, card: id, back: S.intel.card === null ? null : S.intel.back };
  if (window.matchMedia("(max-width: 899px)").matches) S.sheet = "full";
  bumpData();
}

/** The list's page size. */
const PAGE = 50;

// --- A company's page -------------------------------------------------------------------------

/** How long the authority has stood: days under a month, then months, then years (a game year is a season's days). */
function authorityAge(days: number, perMonth: number, perYear: number): string {
  if (days < perMonth) return INTEL.ageDays(days);
  if (days < perYear) return INTEL.ageMonths(Math.floor(days / perMonth));
  return INTEL.ageYears(Math.floor(days / perYear));
}

/** Its trucks as the map draws them, one each, up to eight. */
function Fleet({ c, mine }: { c: Company; mine: boolean }): JSX.Element | null {
  const w = S.game!.w;
  const ts = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  if (!ts.length) return null;
  const owner = mine ? "mine" : isHuman(c) ? "other" : "ai";
  return (
    <div class="cofleet" aria-hidden="true">
      {ts.slice(0, 8).map((t) => {
        const src = truckFrameUrl(2, owner, t.trailer, "west");
        return src ? <img key={t.id} src={src} alt="" /> : null;
      })}
      {ts.length > 8 ? <span class="small muted">+{ts.length - 8}</span> : null}
    </div>
  );
}

/** Making a company a rival: straight in while fewer than three are kept, else in place of the one picked. */
function MakeRival({ c }: { c: Company }): JSX.Element | null {
  const g = S.game!;
  const w = g.w;
  const me = g.carrier;
  const [asking, setAsking] = useState(false);
  const [, redraw] = useState(0);
  if (!me || me.role !== "carrier" || !canRival(me, c)) return null;
  const scope = scopeOf(w, me);
  const ids = rivalsOf(w, me, scope);
  if (ids.includes(c.id)) return <span class="chip good corival">{COMPANY.isRival}</span>;
  const put = (slot: number) => {
    swapRival(scope, ids, slot, c.id);
    setAsking(false);
    redraw((x) => x + 1);
  };
  if (!asking)
    return (
      <Btn sm primary help="intel.makeRival" onClick={() => (ids.length < 3 ? put(ids.length) : setAsking(true))}>
        {COMPANY.makeRival}
      </Btn>
    );
  return (
    <div class="coslots">
      <p class="label">{COMPANY.pickSlot}</p>
      {ids.map((id, slot) => (
        <PickRow key={id} c={w.companies[id - 1]!} pick={() => put(slot)} out />
      ))}
      <Btn sm ghost help="intel.cancel" onClick={() => setAsking(false)}>
        {RIVALS.cancel}
      </Btn>
    </div>
  );
}

/** The two records side by side, the better of each in bold. */
function SideBySide({ me, c, rows }: { me: Company; c: Company; rows: IntelRow[] }): JSX.Element {
  const w = S.game!.w;
  const a = thisWeek(w, me);
  const b = thisWeek(w, c);
  const ra = rows.find((r) => r.c === me);
  const rb = rows.find((r) => r.c === c);
  const from = weekCountedFrom(w);
  const place = (x: Company) => spotOf(w, x, "miles")?.rank ?? null;
  const onTimeMonth = (x: Company) => (x.lastMonth && x.lastMonth.loads ? x.lastMonth.onTime / x.lastMonth.loads : null);
  type Line = [string, number | null, number | null, (v: number) => string, boolean?];
  const lines: Line[] = [
    [COMPANY.trucks, ra?.trucks ?? 0, rb?.trucks ?? 0, grouped],
    [COMPANY.milesSeason, me.milesTotal, c.milesTotal, (v) => grouped(Math.round(v))],
    [COMPANY.place, place(me), place(c), (v) => `#${grouped(v)}`, true],
    [from !== null ? DEVICE.weekLoads(sinceDate(from)) : COMPANY.weekLoads, a.loads, b.loads, grouped],
    [from !== null ? DEVICE.weekOnTime(sinceDate(from)) : COMPANY.weekOnTime, a.onTime, b.onTime, grouped],
    [COMPANY.monthLoads, me.lastMonth?.loads ?? null, c.lastMonth?.loads ?? null, grouped],
    [COMPANY.monthOnTime, onTimeMonth(me), onTimeMonth(c), pct],
  ];
  return (
    <Card class="coside" title={COMPANY.sideTitle}>
      <table class="cotable">
        <thead>
          <tr>
            <th />
            <th scope="col">{COMPANY.you}</th>
            <th scope="col">{COMPANY.them}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map(([label, x, y, fmt, low]) => {
            const better = x !== null && y !== null && x !== y ? ((low ? x < y : x > y) ? "a" : "b") : null;
            return (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td class={cls(better === "a" && "best")}>{x === null ? "—" : fmt(x)}</td>
                <td class={cls(better === "b" && "best")}>{y === null ? "—" : fmt(y)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

/** The tallest week's column, in pixels. */
const BAR_PX = 72;

/** How a carrier has grown: its loads a week as columns, and its trucks against the first day they were read. */
function Grown({ c, own }: { c: Company; own: boolean }): JSX.Element {
  const w = S.game!.w;
  const weeks = [...pastWeeks(w, c)].filter(wholeWeek(w)).slice(-8);
  const most = Math.max(1, ...weeks.map((x) => x.loads));
  const first = firstSeen(w, c);
  const n = trucksOf(w, c);
  return (
    <Card class={cls("cogrown", own && "own")} title={own ? COMPANY.grownYou : COMPANY.grownTitle}>
      {weeks.length ? (
        <>
          <div class="cobars" role="img" aria-label={`${COMPANY.weeksDrawn(weeks.length)}: ${weeks.map((x) => x.loads).join(", ")}`}>
            {weeks.map((x, i) => (
              <span key={x.wk} style={{ "--i": i } as JSX.CSSProperties}>
                <b>{x.loads}</b>
                <i style={{ height: `${Math.max(3, Math.round((x.loads / most) * BAR_PX))}px` }} />
              </span>
            ))}
          </div>
          <p class="small muted">{COMPANY.weeksDrawn(weeks.length)}</p>
        </>
      ) : (
        <p class="small muted">{COMPANY.noWeeks}</p>
      )}
      {first ? <p class="small">{COMPANY.trucksSince(first.trucks, n, shortDate(first.day))}</p> : null}
    </Card>
  );
}

/** A company's page: who, what it runs and from where, how it has grown, how reliable it is, and the player's record beside it. */
function CompanyCard({ row, own, rows }: { row: IntelRow; own: boolean; rows: IntelRow[] }): JSX.Element {
  const w = S.game!.w;
  const c: Company = row.c;
  const d = today(w);
  const a = c.authority;
  const status = a.status === "active" ? "active" : a.status;
  const byType = (["van", "reefer", "flatbed"] as const).filter((t) => row.trailers[t] > 0).map((t) => `${row.trailers[t]} ${t}`).join(", ");
  const trailers = row.trailers.van + row.trailers.reefer + row.trailers.flatbed;
  // Only kinds with a public name: a fence or a chop shop is the Back Lot's and never shows (the director's page).
  const fac: [string, number][] = [...(c.yard !== "none" ? ([["yard", 1]] as [string, number][]) : []), ...Object.entries(row.facilities)];
  const facilities = fac.filter(([k]) => INTEL.facilityKind[k]).map(([k, n]) => INTEL.facilityCount(n, INTEL.facilityKind[k]!)).join(" · ");
  const rank = ranked(rows, "miles").find((x) => x.r.c === c)!.rank;
  const lm = c.lastMonth;
  const safety = safetyBand(c);
  const ins = insuranceBand(c);
  const insLabel = ins === "clean" ? INTEL.insClean : ins === "surcharged" ? INTEL.insSurcharged : INTEL.insHeavy;
  const bonded = row.broker && c.stakedFd + 1e-9 >= w.cfg.token.staking.roles.broker;
  const vetting = VETTING_NAMES[c.vetting];
  const costs = own ? ownCosts(w, c) : null;
  const age = authorityAge(d - a.since, w.cfg.time.daysPerMonth, w.cfg.time.daysPerSeason);
  const past = pastSeasons(w, c);
  const me = S.game!.carrier;
  const side = !own && !!me && me.role === "carrier" && c.role === "carrier";
  // A broker's or a player shipper's loads open on the board (the writer's "Their loads on the board").
  let theirLoads = 0;
  for (const l of w.loads.values()) if (l.status === "open" && posterOf(l) === c.id) theirLoads++;
  const partner = partnerOf(w, c);
  const running = INTEL.runningValue(row.trucks, trailers, byType, row.drivers);
  // A company's page opens at its top, wherever the list was scrolled to, with its Back (the frame's, above it) in view.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const page = top.current;
    (page?.closest(".panelbox")?.querySelector<HTMLElement>(".backrow") ?? page)?.scrollIntoView({ block: "start" });
  }, [c.id]);
  return (
    <div class="stack">
      {/* Its way back is the screen's own (Rack.tsx screenBack): to where the page was opened from, else the list. */}
      <div ref={top} />
      {own ? <p class="label">{INTEL.howOthers}</p> : null}
      <Card class="cohero">
        <div class="cohead">
          <img class="duelface lg" src={faceUrl(w, c)} alt="" />
          <span class="duelname">
            <b class="coname">{c.name}</b>
            <small>
              {row.player ? INTEL.player : INTEL.ai} · {row.broker ? INTEL.broker : INTEL.carrier} · {hubName(w, c)}
            </small>
          </span>
        </div>
        <Fleet c={c} mine={own} />
        <p class="small">{facilities ? `${running} · ${facilities}` : running}</p>
        {newBrokerLine(w, c) ? <p class="small">{newBrokerLine(w, c)}</p> : null}
        {row.broker ? <p class="bighead">{INTEL.brokerLine(row.credit, bonded, vetting)}</p> : null}
        {/* A player's carrier and brokerage: common ownership is public (brokerage-rule.md section 5). */}
        {partner ? (
          <button type="button" class="linkish small" {...help("intel.partner", { arg: partner.name })} onClick={() => openIntel({ card: partner.id })}>
            {BROKERAGE.sameOwner(partner.name)}
          </button>
        ) : null}
        {!own && theirLoads > 0 ? (
          <Btn
            sm
            primary
            help="intel.theirLoads"
            helpArg={c.name}
            onClick={() => {
              S.boardPoster = c.id;
              S.intel = { ...S.intel, card: null, back: null };
              setTab("loads");
            }}
          >
            {INTEL.theirLoads}
          </Btn>
        ) : null}
        {own ? null : <MakeRival c={c} />}
      </Card>
      {side ? <SideBySide me={me!} c={c} rows={rows} /> : null}
      {c.role === "carrier" ? <Grown c={c} own={own} /> : null}
      <Card title={COMPANY.reliableTitle}>
        <Kv
          rows={[
            [INTEL.lastMonth, lm ? INTEL.lastMonthValue(fdFull(lm.revenueFd), lm.loads, pct(lm.loads ? lm.onTime / lm.loads : 0)) : INTEL.firstMonth],
            // Bands explain on tap; another company's in general terms only, never its inputs (Intel's row 1).
            [INTEL.safety, <Fig k={own ? "intel.safetyBand" : "intel.safetyBand.other"} label={INTEL.safety}>{[safety.rating, ...safety.alerts.map(alertName)].join(" · ")}</Fig>],
            [INTEL.insurance, <Fig k={own ? "intel.insuranceBand" : "intel.insuranceBand.other"} label={INTEL.insurance}>{insLabel}</Fig>],
            ...(row.broker ? [] : ([[INTEL.credit, <Fig k={own ? "intel.creditBand" : "intel.creditBand.other"} label={INTEL.credit}>{INTEL.creditValue(row.credit)}</Fig>]] as [string, JSX.Element][])),
            [INTEL.authority, <span class={a.status !== "active" ? "bad" : ""}>{INTEL.authorityValue(age, status)}{a.revocations > 0 ? ` · ${INTEL.revokedBefore(a.revocations)}` : ""}</span>],
            [INTEL.milesSeason, INTEL.milesValue(fdFull(row.miles), rank, rows.length)],
          ]}
        />
        {past.length ? (
          <details class="fold">
            <summary {...help("intel.past")}>{INTEL.pastSeasons}</summary>
            {past.map((p) => (
              <p key={p.season} class="small">
                {INTEL.pastRow(p.season, fdFull(p.miles), p.rank)}
              </p>
            ))}
          </details>
        ) : null}
        {costs ? (
          <>
            <p class="muted small">{INTEL.ownCredit(row.credit, pct(costs.credit.down), `${(costs.credit.weeklyRate * 100).toFixed(2)}%`, costs.credit.maxLoans)}</p>
            <p class="muted small">{costs.vetting ? INTEL.ownSafety(costs.vetting.tier === "strict" ? "Strict" : "Standard", costs.vetting.reason) : INTEL.ownSafetyClear}</p>
            <p class="muted small">{costs.premiumOver <= 0.005 ? INTEL.ownInsuranceClean : c.safety.rating === "none" ? INTEL.ownInsuranceUnrated(pct(costs.premiumOver)) : INTEL.ownInsurance(pct(costs.premiumOver))}</p>
            <Btn sm ghost help="intel.fullBooks" onClick={() => setTab("company")}>
              {INTEL.fullBooks}
            </Btn>
          </>
        ) : null}
      </Card>
      {side ? <RivalPro key={c.id} c={c} /> : null}
    </div>
  );
}

const ALERT_NAMES: Record<string, string> = { hos: "hours of service", unsafe: "unsafe driving", maintenance: "vehicle maintenance", crash: "crashes" };
const alertName = (b: string): string => ALERT_NAMES[b] ?? b;
