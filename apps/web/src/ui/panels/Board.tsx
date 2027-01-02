import { feeWordsGone } from "../../feeview.js";
import { DockClock } from "../DockClock.js";
import { HelpNote, HelpQ, NoteHead } from "../HelpDoor.js";
import { NoTrucks } from "../NoTrucks.js";
import { Window } from "../Window.js";
import { markStamp, Stamp } from "../Stamp.js";
import { MENUS } from "../../copy-menus.js";
import type { ComponentChildren, JSX } from "preact";
import { marketLine } from "../../hubcard.js";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { crewed, handReachMi, hubMiles, MANUAL_BID_MAX_DEADHEAD_MI, VETTING_NAMES, windowsOn, type Load, type Truck, type World } from "@lanes/engine";
import { COMMODITIES } from "@lanes/data";
import { allInRate, bidCeiling, bidFieldWhy, bidFloorWhy, bidOfField, laneFloorLine, localOpensWords, bidRange, blockLine, boardRows, loadFor, overCeilingWords, newBrokerLine, typedRate, clampToCeiling, chipCash, chipFd, chipPair, clearsNear, clearsNearSource, dockWaits, overCeiling, posterOf, profitOver, vetPoster, rateShown, sortRows, type BoardRow, type BoardSort, type ChipPair } from "../../board.js";
import { DockWarning } from "../ProfitChip.js";
import { ownRaiseLine } from "../../brokerdesk.js";
import { newCarrier } from "../../brokerrules.js";
import { ANSWER, BOARD, CHIP, DELIVERED, INTEL, LOAD, ROUND, WALL } from "../../copy.js";
import { cls, fdFull, grouped, hhmm, pct, profitNotRed, profitSigned, roundsToZero, shortDate, TRAILER_NAME, weekdayDate } from "../../format.js";
import { FRAME } from "../../frame.js";
import { boardCards, guardScrolls, type ListEl } from "../../latecards.js";
import { nextRoundHour, nextRoundLabel, nextRoundWait, reloadLabel, roundProgress, seasonSwing } from "../../logic.js";
import { bumpData, isPhone, markVisited, me, myTrucks, openIntel, order, redrawBegan, S, selectTruck, setTab, toast, truckNo, useData, visited } from "../../state.js";
import { deliveryEtaMin, etaMin } from "../../rolling.js";
import { tabOpen } from "../../tabs.js";
import { iuliiaFirst, iuliiaOnce, iuliiaOnChange, iuliiaSay, iuliiaSayText } from "../../iuliia.js";
import { WINDOWS } from "../../copy-windows.js";
import { aheadable, agreement, agreeShown, bidMiss, bidMissLine, boardable, bookBar, busyNextLine, clearsTiming, deadlineShutLine, dockShutLine, freeAt, ratePath, windowLine } from "../../windowsui.js";
import { PENDING_RULES } from "../../copy-pending-rules.js";
import { Btn, Card, Kv } from "../bits.js";
import { BackRow } from "../Back.js";
import { help } from "../../helplines.js";
import { HotMark, LoadsTable } from "./Loads.js";
import { HaulMark } from "../HaulMark.js";
import { haulOf } from "../../haulwords.js";
import { scrollBoxesOf } from "../Walkthrough.js";
import { Fig } from "../Explain.js";
import { PENDING } from "../../copy-pending.js";
import { FirstCallCards, FirstCallLine, SheetStandingLine } from "../Standing.js";
import { perkChips, wonLine } from "../../standingui.js";
import { STANDING_UX } from "../../copy-standing.js";
import { FIXES } from "../../copy-fixes.js";
import { selectOnFocus } from "../fields.js";
import { boardLegend, boardShown, bookedSitOf, bookRedLine, handBidTap, loadGoneLine, nextBookTap, nothingPaysLine, redLaneLine, rentCreditLine, rowYourPay, sheetCashOf, signedFd } from "../../sitsui.js";
import { TwoTap } from "../SitsUI.js";
import { boardPicks, limitsShown, nextThree, type NextPick } from "../../limitsui.js";
import { motion } from "../../motion.js";
import { WaysOutCard, WaysOutRows } from "../WaysOut.js";
import { BidRail, RoundRing } from "../BidRail.js";
import { BIDRAIL } from "../../copy-bid.js";
import { oddsBook, railOf } from "../../bidrail.js";
import { firstLoadLocked } from "../../tutorial.js";
import { truckFrameUrl } from "../../assets.js";
import { dropResults, nextResult, resultsWaiting } from "../../bidresults.js";
import { LEAVES } from "../../copy-leaves.js";
import { isCold, satShown, satWords } from "../../leaves.js";
import { hubWithState } from "../../limitsui.js";
import { DISTRICT } from "../../copy-district.js";
import { cityName, cityOfName, partIn, partShort, placeLabel } from "../../placewords.js";
import { BidsPro } from "../pro/BidsPro.js";

/**
 * The board (specs/first-ten-minutes.md, S2–S5): load cards with the profit chip, three sorts and a filter, blocked
 * loads last with their reason; a card opens the load's sheet with Book now and a stepped bid; a bid in stays pinned
 * at the top with a ring to the round, and the round's result takes its place until OK. The numbers come from
 * board.ts, on the one break-even (breakeven.ts). The laptop keeps the DAT table behind "Table".
 */
/** R22: the board's one line when every load in view is closed to the truck for the same reason. */
function wallLineOf(rows: BoardRow[]): JSX.Element | null {
  if (!rows.length || !rows.every((r) => r.block)) return null;
  const reason = rows[0]!.block!;
  return rows.every((r) => r.block === reason) ? <p class="small warn wallline">{WALL.everyLoad(reason)}</p> : null;
}

/**
 * The writer's pass of 2026-12-21: a load sheet open (S.openLoad) but not on screen, as the board last closed (Loads' effect)
 * or last drew without it; null while the sheet stands on screen. A load that goes while its sheet is off screen goes quietly.
 */
let sheetLeftOpen: number | null = null;

export function Loads(): JSX.Element {
  useData();
  // FRAME.boardOffscreen (latecards.ts): many new cards at once get their layout in slices, the first of them here.
  const drawStart = redrawBegan();
  const cardList = useRef<HTMLDivElement>(null);
  const cardIds = useRef<number[]>([]);
  // The scroll guard goes on with the board's first draw, before the first card is held: a layout effect, ahead of the next.
  useLayoutEffect(() => (FRAME.boardOffscreen ? guardScrolls(boardCards) : undefined), []);
  useLayoutEffect(() => {
    // The list's children are its cards' buttons.
    if (FRAME.boardOffscreen) boardCards.drawn(cardList.current as ListEl<HTMLElement> | null, cardIds.current, drawStart);
  });
  const [table, setTable] = useState(false);
  // R22's "See the ways out" (until R23) opens the board once on its sort.
  const [sort, setSort] = useState<BoardSort>(() => {
    const once = S.boardSortOnce;
    S.boardSortOnce = null;
    // Client batch W: the pickup's close first once windows are on (the director).
    return once ?? (S.game && windowsOn(S.game.w) ? "pickup" : "nearest");
  });
  const [filterOpen, setFilterOpen] = useState(false);
  const [dest, setDest] = useState("");
  const [minRpm, setMinRpm] = useState(0);
  const [maxMiles, setMaxMiles] = useState(0);
  // Page batch P1, B1: opened from an idle or sat card's "Bid by hand", the board lists once to the truck's empty miles
  // now (the dispatcher's widened reach), with a line saying so (S.boardReachOnce).
  const [reachFrom] = useState(() => {
    const once = S.boardReachOnce;
    S.boardReachOnce = null;
    return once;
  });
  // Page batch P4, Q3: null until the player moves the slider; then the board starts at the truck's hand reach when that is
  // past the default (actions.ts handReachMi, the dispatcher's reach with the limits on), so the idle card's load is listed.
  const [maxDhSet, setMaxDh] = useState<number | null>(reachFrom ? Math.max(reachFrom.mi, Math.min(300, MANUAL_BID_MAX_DEADHEAD_MI)) : null);
  const [query, setQuery] = useState("");
  // The list shows its first few cards; the rest wait behind "Show n more".
  const [more, setMore] = useState(false);
  // The first visit sorts loads that pay at book-now first; leaving the board ends the first visit.
  const firstVisit = !visited("board");
  useEffect(() => () => markVisited("board"), []);
  // A load sheet left open as the player went to another screen: noted as the board closes, so coming back to it says
  // nothing of a load that went meanwhile (sheetLeftOpen).
  useEffect(
    () => () => {
      sheetLeftOpen = S.openLoad;
    },
    [],
  );
  // Page batch P1, A3: the board's Cards / Table toggle is a .seg group, as the sorts are, so the pressed one reads in the
  // accent plate and the other in the panel's (outside one, the pixel kit's secondary plate drew the pressed button's dark
  // text on a transparent ground). The laptop only: a phone has no table.
  const viewToggle = (
    <div class="seg laptop-only boardview" role="group" aria-label={PENDING.boardViewLabel}>
      <Btn sm on={!table} onClick={() => setTable(false)} help="board.cards">
        {PENDING.boardCards}
      </Btn>
      <Btn sm on={table} onClick={() => setTable(true)} help="board.table">
        {BOARD.table}
      </Btn>
    </div>
  );
  if (table && !isPhone()) {
    return (
      <div class="stack boardtable">
        <div class="row">{viewToggle}</div>
        <LoadsTable />
      </div>
    );
  }
  const g = S.game!;
  const w = g.w;
  const c = me();
  const trucks = myTrucks();
  const idle = trucks.filter((t) => t.status === "idle");
  // Client batch W: with windows on, a truck on a job books its next load here too (the director's §2: no separate screen).
  // Client batch X (fail 3): an idle truck that can book comes before one holding its next load, whose board says why.
  const truck = trucks.find((t) => t.id === S.selTruck && boardable(w, t)) ?? idle.find((t) => boardable(w, t)) ?? trucks.find((t) => aheadable(w, t)) ?? idle[0];
  const name = (i: number) => w.net.hubs[i]!.name;
  if (S.result) S.result.seen = true;

  if (!truck) {
    const t = trucks[0];
    const eta = t ? etaOf(t) : null;
    return (
      <div class="stack">
        <NoteHead id="loads" title="Load board" />
        <ResultCard />
        <BidsOut />
        {/* No truck at all: why, and the way on (ui/NoTrucks.tsx); else the truck's on the road. */}
        {t ? <p class="muted">{BOARD.busy(eta ?? "—")}</p> : <NoTrucks />}
        {/* Client batch X2 (QA's batch X re-check, item 3): its next load is booked already; which one. */}
        {t && t.nextLoadId !== undefined && w.loads.get(t.nextLoadId) ? <p class="small">{busyNextLine(w, t, truckNo(t.id))}</p> : null}
        {S.boardPoster ? <PosterLoads poster={S.boardPoster} /> : null}
        {leaving ? <BookedTicket r={leaving.r} /> : null}
        <BidsPro />
      </div>
    );
  }
  const maxDh = maxDhSet ?? Math.max(Math.min(300, MANUAL_BID_MAX_DEADHEAD_MI), Math.ceil(handReachMi(w, c, truck)));
  // The empty-miles slider's top, in whole miles: the truck's hand reach, the card's reach it was opened at, the default.
  const dhTop = Math.max(Math.ceil(handReachMi(w, c, truck)), reachFrom?.mi ?? 0, Math.min(300, MANUAL_BID_MAX_DEADHEAD_MI));
  const rows = boardRows(w, c, truck, { dest, maxDh, query, minRpm, maxMiles, poster: S.boardPoster });
  // After the render, not in it: her line bumps the data, and the board has early returns before any hook could go here.
  const empty = rows.length === 0;
  queueMicrotask(() => iuliiaOnChange(`board:${truck.id}`, empty, empty ? "board:empty" : null));
  const posterName = S.boardPoster ? w.companies[S.boardPoster - 1]?.name ?? "" : null;
  // Page batch P1, B1: a load opened by its id (What now?, an idle card's "Bid by hand") opens whatever the filter: a load
  // the list doesn't hold is read alone (board.ts BoardFilter.id).
  const open = S.openLoad !== null ? (rows.find((r) => r.l.id === S.openLoad) ?? (limitsShown(w) ? boardRows(w, c, truck, { dest: "any", maxDh: Infinity, query: "", id: S.openLoad })[0] : undefined)) : undefined;
  if (open) {
    sheetLeftOpen = null;
    return <LoadSheet r={open} truck={truck} />;
  }
  // Page batch P28, item 1: a load sheet whose load left the board while it stood open (another carrier took it, or it
  // closed) says so, in place of turning back into the list without a word.
  // The writer's pass of 2026-12-21: only a sheet that stood on screen as its load went says so, in words that speak of no
  // booking (the player pressed nothing); one left open behind another screen closes without a word.
  const gone = S.openLoad !== null ? loadGoneLine(w, S.openLoad, null, c.id, false) : null;
  if (gone !== null) {
    // Page batch P85a, item 4: a load the player bid on, gone as its round cleared, has its result card on the list, which
    // says who took it and at what: no second word for it.
    const said = S.openLoad !== sheetLeftOpen && !(S.openLoad !== null && resultFor(S.openLoad));
    S.openLoad = null;
    if (said) queueMicrotask(() => toast(gone, true));
  }
  // A load still open whose sheet this view doesn't show (another truck chosen meanwhile): the sheet is not on screen.
  sheetLeftOpen = S.openLoad;
  const pending = w.manualBids.get(truck.id);
  const pinned = pending ? rows.find((r) => r.l.id === pending.loadId) : undefined;
  // The menu system §3 and rule 4.4: loads that arrive while the board is open wait behind a pill, so the list never
  // shifts under a finger; a tap lets them in. A board opened afresh (not drawn for 2 s) starts with everything shown.
  // A truck on a job: the board reads from where it will be free (board.ts boardRows).
  const busyFree = truck.status !== "idle" ? freeAt(w, truck) : null;
  const hub = busyFree ? busyFree.placeName : w.net.places[truck.place]!.name;
  // Batch M1 (the player's pass: "66 new loads" over an empty board): the list it holds is this view's, the truck, the
  // place the board reads from and the filters; a new view starts with everything shown, and a pill never stands over an
  // empty list.
  const now = Date.now();
  const view = `${truck.id}|${hub}|${dest}|${maxDh}|${query}|${minRpm}|${maxMiles}|${S.boardPoster ?? ""}`;
  const seen = boardSeen.get(view);
  if (!seen || now - boardDrawnAt > 2000) boardSeen.set(view, new Set(rows.map((r) => r.l.id)));
  boardDrawnAt = now;
  const shown = boardSeen.get(view)!;
  if (!rows.some((r) => shown.has(r.l.id))) for (const r of rows) shown.add(r.l.id);
  const waiting = rows.filter((r) => !shown.has(r.l.id)).length;
  const sortedAll = sortRows(rows, sort, firstVisit).filter((r) => r !== pinned && shown.has(r.l.id) && !(r.l.firstCall?.state === "open" && r.l.firstCall.companyId === me().id));
  // The truck's best loads by the Next load cards' own picks (limitsui.ts nextThree): the best a day leads the list, named.
  // A best that is pocket change beside the board's biggest profit gets no mark (limitsui.ts boardPicks); the best's mark carries its figure.
  const { picks, bestDayFd } = boardPicks(w, c, truck, rows);
  const bestId = [...picks].find(([, p]) => p === "best")?.[0];
  const best = sortedAll.find((r) => r.l.id === bestId);
  const sorted = best ? [best, ...sortedAll.filter((r) => r !== best)] : sortedAll;
  const listed = sorted.slice(0, more ? 60 : BOARD_FIRST);
  cardIds.current = listed.map((r) => r.l.id);
  const wall = wallLineOf(rows);
  const takeable = rows.filter((r) => !r.block).length;
  const nothingPays = nothingPaysLine(w, rows);
  // Julia's board beats read whether nothing here is green (sitsui.ts boardBeats); told again only when it changes.
  if (boardShown.allRed !== (nothingPays !== null)) {
    boardShown.allRed = nothingPays !== null;
    queueMicrotask(bumpData);
  }
  if (trucks.some((t) => aheadable(w, t))) queueMicrotask(() => iuliiaOnce("win:busy", WINDOWS.iuliiaFirstBusy(truckNo(trucks.find((t) => aheadable(w, t))!.id))));
  const shownSorts: BoardSort[] = windowsOn(w) ? ["pickup", "nearest", "pay", "hot"] : ["nearest", "pay", "hot"];
  // Nothing open to the truck pays at Book now: the board says so in a card, with what to do.
  const nonePays = takeable > 0 && !rows.some((r) => !r.block && r.profitBook >= 0);
  const filtersOn = [dest, query].filter((x) => x.trim()).length + (minRpm > 0 ? 1 : 0) + (maxMiles > 0 ? 1 : 0) + (maxDhSet !== null && maxDh < dhTop ? 1 : 0);
  const narrowed = filtersOn > 0;
  const widen = () => {
    setDest("");
    setQuery("");
    setMinRpm(0);
    setMaxMiles(0);
    setMaxDh(dhTop);
  };
  // The ways-out sheet: the exits head the board while the truck it was opened for stands idle here.
  const out = S.waysOut === truck.id;
  if (S.waysOut !== null && !out) S.waysOut = null;
  return (
    <div class="stack">
      {out ? <WaysOutCard t={truck} /> : null}
      {out ? <h3 class="label">{PENDING.waysOutBoard}</h3> : null}
      {/* Client batch 8a item 46: a truck with no driver can't book; its board says so first. */}
      {!crewed(truck) ? <p class="bad small">{PENDING.boardNeedsDriver(truckNo(truck.id))}</p> : null}
      <ResultCard onBidAgain={() => setSort("clears")} />
      <FirstCallCards c={me()} />
      <BidsOut />
      {/* The board's head in two rows (under 200 px on a phone): each truck a chip with its picture and when it's free;
          then where the loads are from, how many, the round's clock, sort and filter. The cards say the figure is the profit. */}
      <BoardHead trucks={trucks} truck={truck} place={busyFree ? busyFree.place : truck.place} ahead={truck.loadId !== null ? busyFree : null} n={takeable} aside={viewToggle}>
        <label class="sortpick">
          <span class="small muted">{BOARD.sortLabel}</span>
          <select value={sort} {...help("board.sort")} onChange={(ev) => setSort((ev.currentTarget as HTMLSelectElement).value as BoardSort)}>
            {shownSorts.map((k) => (
              <option key={k} value={k}>
                {k === "pickup" ? WINDOWS.sortPickup : BOARD.sorts[k as "nearest" | "pay" | "hot"]}
              </option>
            ))}
            {sort === "clears" ? <option value="clears">{LOAD.clearsNear}</option> : null}
          </select>
        </label>
        <Btn sm on={filterOpen} onClick={() => setFilterOpen(!filterOpen)} help="board.filter">
          {filtersOn ? BOARD.filterOn(filtersOn) : BOARD.filter}
        </Btn>
      </BoardHead>
      {filterOpen ? (
        <Card class="boardfilter">
          <div class="field">
            <label class="label" for="bdest">
              {BOARD.destination}
            </label>
            <input id="bdest" type="text" {...help("board.dest")} placeholder={BOARD.destPlaceholder} value={dest} onInput={(ev) => setDest((ev.currentTarget as HTMLInputElement).value)} />
          </div>
          <div class="row">
            <div class="field grow">
              <label class="label" for="brpm">
                {BOARD.minRpm}
              </label>
              <input id="brpm" type="number" {...help("board.minRpm")} min="0" step="0.05" placeholder="any" value={minRpm || ""} onInput={(ev) => setMinRpm(Number((ev.currentTarget as HTMLInputElement).value) || 0)} />
            </div>
            <div class="field grow">
              <label class="label" for="bmiles">
                {BOARD.maxMiles}
              </label>
              <input id="bmiles" type="number" {...help("board.maxMiles")} min="0" step="50" placeholder="any" value={maxMiles || ""} onInput={(ev) => setMaxMiles(Number((ev.currentTarget as HTMLInputElement).value) || 0)} />
            </div>
          </div>
          <div class="field">
            <label class="label" for="bdh">
              {BOARD.maxEmpty} · {maxDh}
            </label>
            {/* Page batch P5, S5: the slider's top is the truck's reach itself (345 read 340 on a step of 10 from 0): its
                steps start at the top's remainder, so the top is one of them. */}
            <input id="bdh" type="range" {...help("board.maxEmpty")} min={dhTop % 10} max={dhTop} step="10" value={maxDh} onInput={(ev) => setMaxDh(Number((ev.currentTarget as HTMLInputElement).value))} />
          </div>
          <div class="field">
            <label class="label" for="bq">
              {BOARD.query}
            </label>
            <input id="bq" type="text" {...help("board.query")} placeholder={BOARD.queryPlaceholder} value={query} onInput={(ev) => setQuery((ev.currentTarget as HTMLInputElement).value)} />
          </div>
          {tabOpen("rates", w, c) ? (
            <div class="row">
              <Btn sm ghost onClick={() => setTab("rates")} help="board.rates">
                {BOARD.ratesByHub}
              </Btn>
            </div>
          ) : null}
        </Card>
      ) : null}
      {/* Page batch P1, B1: listed to the truck's empty miles now, from an idle or sat card's "Bid by hand". */}
      {reachFrom && reachFrom.truckId === truck.id && maxDh === reachFrom.mi && reachFrom.mi > MANUAL_BID_MAX_DEADHEAD_MI ? <p class="small boardreach">{PENDING.boardReachFromCard(truckNo(truck.id), fdFull(reachFrom.mi))}</p> : null}
      {/* R22: when every load in reach fails the same wall, one line says it above the cards. */}
      {wall}
      {/* When no load open to the truck pays at Book now: said plainly, with what to do (a bid that pays, a wider search, the ways out). */}
      {nonePays ? (
        <NonePaysCard truck={truck} rows={rows} nothingPays={nothingPays} narrowed={narrowed} widen={widen} />
      ) : nothingPays ? (
        <p class="small warn nothingpays">{nothingPays}</p>
      ) : null}
      {posterName !== null ? <PosterChip name={posterName} /> : null}
      {posterName !== null && !rows.length ? <p class="muted small">{BOARD.noneFromPoster(posterName)}</p> : null}
      {sort === "hot" && sorted.length && !sorted.some((r) => r.heat >= 1.5) ? <p class="muted small">{BOARD.noHot}</p> : null}
      {waiting > 0 ? (
        <button
          type="button"
          class="newpill"
          {...help("board.newLoads")}
          onClick={() => {
            for (const r of rows) shown.add(r.l.id);
            bumpData();
          }}
        >
          {MENUS.newLoads(waiting)}
        </button>
      ) : null}
      {sorted.length ? (
        <div class="loadcards" ref={cardList}>
          {listed.map((r, i) => (
            <LoadCard key={r.l.id} r={r} truck={truck} name={name} pick={picks.get(r.l.id) ?? null} pickDayFd={bestDayFd} i={i} said={wall !== null} />
          ))}
        </div>
      ) : (
        <div class="stack">
          <p class="muted">{BOARD.nothing(TRAILER_NAME[truck.trailer].toLowerCase(), maxDh, hub, nextRoundHour())}</p>
          <div class="row">
            <Btn onClick={widen} help="board.widen">{BOARD.widen}</Btn>
          </div>
        </div>
      )}
      {sorted.length > listed.length && !more ? (
        <Btn class="boardmore" onClick={() => setMore(true)} help="board.more">
          {BOARD.more(Math.min(60, sorted.length) - listed.length)}
        </Btn>
      ) : null}
      {leaving ? <BookedTicket r={leaving.r} /> : null}
      <BidsPro />
    </div>
  );
}

/**
 * The board's head: each truck as a chip, its picture and when it's free (a truck that can't book says why, and is shut);
 * then the place the loads are read from, how many it has, the round's clock, and the sort and filter given as children.
 * `ahead`: when and where the truck on a job comes free, for the line that says a booking here is its next load.
 */
function BoardHead({ trucks, truck, place, ahead, n, aside, children }: { trucks: Truck[]; truck: Truck; place: number; ahead: { label: string; placeName: string } | null; n: number; aside: ComponentChildren; children: ComponentChildren }): JSX.Element {
  const w = S.game!.w;
  const net = w.net;
  const part = partShort(net, place);
  return (
    <div class="boardhead">
      <div class="truckchips" role="group" aria-label="Truck">
        {trucks.map((t) => {
          const can = boardable(w, t);
          const bar = can ? null : bookBar(w, t, truckNo(t.id));
          const free = t.status === "idle" ? BIDRAIL.freeNow : aheadable(w, t) ? BIDRAIL.freeAt(freeAt(w, t).label) : null;
          const pic = truckFrameUrl(2, "mine", t.trailer, "west");
          return (
            <button key={t.id} type="button" class={cls("truckchip", t.id === truck.id && "on")} aria-pressed={t.id === truck.id} disabled={!can} {...help("board.truck", { arg: String(truckNo(t.id)), shut: bar ? bar.short : null })} onClick={() => selectTruck(t.id)}>
              {pic ? <img src={pic} alt="" /> : null}
              <span class="tcwords">
                <b>{BIDRAIL.truckChip(truckNo(t.id))}</b>
                <span class={cls("small", bar ? "warn" : "muted")}>{bar ? bar.short : free ?? statusWord(t)}</span>
              </span>
            </button>
          );
        })}
        {aside}
      </div>
      <div class="row boardctl">
        <span class="boardfrom">
          {/* One line, cut at its end: a section of a city by its city alone, its own name (a district as a side of it) before the count under it. */}
          <b>{BIDRAIL.from(cityName(net, place))}</b>
          <span class="ptitle">
            <span class="small muted">{part ? `${part} · ` : ""}{BIDRAIL.count(n)}</span>
            <HelpQ id="loads" />
          </span>
        </span>
        {/* The round's clock, here while no bid is out (the bids out strip above carries it then). */}
        {myTrucks().some((x) => w.manualBids.has(x.id)) ? null : <RoundRing p={roundProgress()} left={nextRoundWait()} hour={nextRoundHour()} size={38} />}
        {children}
      </div>
      {ahead ? <p class="muted small boardahead">{WINDOWS.boardAhead(truckNo(truck.id), ahead.label, ahead.placeName)}</p> : null}
      <HelpNote id="loads" />
    </div>
  );
}
/** A truck chip's second line when it is neither free nor booking ahead: its state in a word. */
const statusWord = (t: Truck): string => BIDRAIL.status[t.status] ?? t.status;

const place = (i: number): string => {
  return placeLabel(S.game!.w.net, i);
};
const money = (x: number): string => fdFull(Math.abs(x));
/** The busy line's ETA: the delivery's, as the Truck card reads it (rolling.ts), never the deliver-by (QA row 18). */
function etaOf(t: Truck): string | null {
  const w = S.game!.w;
  const l = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
  // QA's 0.24.1 replay, item 12: a truck running empty has its arrival's ETA, not a dash.
  const at = l ? deliveryEtaMin(w, t, me(), l) : t.status === "repositioning" ? etaMin(w, t, me()) : null;
  if (at === null) return null;
  return `${shortDate(Math.floor(at / 1440))} ${hhmm(at)}`;
}
/**
 * Page batch P12, item 1: after a booking from the load sheet the Truck tab opens at its top. Every tab draws in one scroll
 * box (the phone's sheet, .sheetbody; the laptop's panel, .panelbox), and a change of tab keeps its scroll, so the Truck tab
 * opened as far down as the sheet had been scrolled (the first-time player landed at "The yard"). Once the tab is drawn,
 * the box goes back to its top; the board's own panel on a laptop keeps its place.
 */
function tabAtTop(): void {
  if (typeof document === "undefined" || typeof requestAnimationFrame === "undefined") return;
  requestAnimationFrame(() => {
    for (const el of document.querySelectorAll<HTMLElement>(".sheetbody, .panelbox")) if (!el.closest(".board.panel") && typeof el.scrollTo === "function") el.scrollTo({ top: 0 });
  });
}
/**
 * Page batch P15, item 6: where the list stood when a load's sheet opened from it: each box that scrolls around the card
 * tapped (scrollBoxesOf, walkTop's test), with its scrollTop then. The sheet opens at its top (LoadSheet's sheetAtTop); Back,
 * or a bid placed, puts the list back (listBack); a booking goes to the Truck tab at its top (tabAtTop) and forgets it.
 * Page memory only.
 */
let listAt: { box: HTMLElement; top: number }[] = [];
const overflowOf = (el: HTMLElement): string => getComputedStyle(el).overflowY;
/** Opens a load's sheet: full on a phone (S3). `from`: the card tapped, whose list is put back when the sheet closes. */
function openLoad(id: number | null, from: Element | null = null): void {
  if (id !== null) listAt = from instanceof HTMLElement && typeof getComputedStyle !== "undefined" ? scrollBoxesOf(from, overflowOf).map((box) => ({ box, top: box.scrollTop })) : [];
  S.openLoad = id;
  if (id !== null && isPhone()) S.sheet = "full";
  bumpData();
  if (id === null) listBack();
}
/** Page batch P15, item 6: once the list is drawn again, each box it scrolled in goes back to where it stood. */
function listBack(): void {
  const at = listAt;
  listAt = [];
  if (!at.length || typeof requestAnimationFrame === "undefined") return;
  requestAnimationFrame(() => {
    for (const { box, top } of at) if (box.isConnected) box.scrollTop = top;
  });
}
/** Page batch P15, item 6: a sheet opens at its top: each box that scrolls around it, nearest first, to 0. */
function sheetAtTop(el: HTMLElement | null): void {
  if (!el || typeof getComputedStyle === "undefined") return;
  for (const box of scrollBoxesOf(el, overflowOf)) box.scrollTop = 0;
}

/** The pair at book-now for a board row (the row's own profit and hold); with the limits on, the profit alone (board.ts chipPair). */
export const bookPair = (r: BoardRow, limits = false): ChipPair => (limits ? { profit: r.profitBook, cash: r.profitBook, held: 0 } : { profit: r.profitBook, cash: r.profitBook - r.heldBook + r.draw, held: r.heldBook, draw: r.draw });

/** How many cards the board lists before "Show n more". */
const BOARD_FIRST = 7;
const pct100 = (x: number): string => `${Math.max(0, Math.min(100, x)).toFixed(2)}%`;

/**
 * The load's timing drawn to scale, from when the truck is free: the empty run, the wait at the shipper, the haul and
 * the wait at the receiver (canMake's plan, BoardRow.reach) on a line to the deliver-by, a tick at its end (the bare line
 * before it is the slack), and the pickup's close as a tick of its own. With no plan (windows off, or a load the truck can't make), the
 * empty and loaded miles to scale.
 */
function TripStrip({ w, r }: { w: World; r: BoardRow }): JSX.Element {
  const { l } = r;
  const win = windowLine(w, l);
  const x = r.reach;
  const dh = Math.round(r.dh);
  const deliverBy = win ? win.deliverBy : `${shortDate(Math.floor(l.appointmentT / 1440))} ${hhmm(l.appointmentT)}`;
  const parts: { k: string; a: number; b: number }[] = [];
  let pick: number | null = null;
  let due: number | null = null;
  if (x && x.loadT !== undefined && x.deliverT > x.freeT) {
    const dueT = l.latestDeliveryT ?? l.appointmentT;
    const endT = Math.max(dueT, x.unloadT ?? x.deliverT, x.deliverT);
    const at = (t: number) => ((t - x.freeT) / Math.max(1, endT - x.freeT)) * 100;
    parts.push({ k: "empty", a: 0, b: at(x.pickupT) }, { k: "wait", a: at(x.pickupT), b: at(x.loadT) }, { k: "haul", a: at(x.loadT), b: at(x.deliverT) }, { k: "wait", a: at(x.deliverT), b: at(x.unloadT ?? x.deliverT) });
    if (l.latestPickupT !== undefined) pick = at(l.latestPickupT);
    due = at(dueT);
  } else {
    const all = Math.max(1, r.dh + l.miles);
    parts.push({ k: "empty", a: 0, b: (r.dh / all) * 100 }, { k: "haul", a: (r.dh / all) * 100, b: 100 });
  }
  const label = BOARD.stripA11y(dh, win ? win.pickupBy : null, deliverBy);
  return (
    <span class="tripstrip" role="img" aria-label={label} title={label}>
      <span class="track">
        {parts.filter((p) => p.b - p.a > 0.2).map((p, i) => (
          <span key={i} class={`seg-${p.k}`} style={{ left: pct100(p.a), width: pct100(p.b - p.a) }} />
        ))}
        {pick !== null ? <span class={cls("pick", win?.closing && "closing")} style={{ left: pct100(pick) }} /> : null}
        {due !== null ? <span class="due" style={{ left: pct100(due) }} /> : null}
      </span>
      <span class="ends">
        <span class={win?.closing ? "warn" : undefined}>{win ? (win.closing ? BOARD.stripCloses(win.closing, ratePath(w, me(), l) === "rising") : BOARD.stripPickup(win.pickupBy)) : dh > 0 ? BOARD.stripEmpty(dh) : ""}</span>
        <span>{BOARD.stripDeliver(deliverBy)}</span>
      </span>
    </span>
  );
}

/** The card's one big figure: the profit at Book now, green or red; with the lease holding, the cash under it (R14's pair). */
function ProfitFigure({ r }: { r: BoardRow }): JSX.Element {
  const p = bookPair(r, S.game!.w.cfg.dispatcher.limits.enabled);
  const up = profitNotRed(p.profit);
  const held = p.held >= 0.5;
  return (
    <span class={cls("lcfig", up ? "good" : "bad")} aria-label={held ? CHIP.a11y(chipCash(p.profit), chipCash(p.cash), chipFd(p.held)) : CHIP.a11yNoHold(chipCash(p.profit))}>
      <span class="lcbig num">{roundsToZero(p.profit) ? "0" : `${p.profit >= 0 ? "+" : "−"}${money(p.profit)}`}</span>
      <span class="lcunit">{held ? <span class={p.cash < -0.5 ? "warn" : undefined}>{CHIP.cash(chipCash(p.cash))}</span> : BOARD.profitLabel}</span>
    </span>
  );
}

/**
 * Under a card's lane, whose one line has room for the cities alone: which part of a city the load is picked up in or
 * delivered to, where either end is a section of one (placewords.ts partIn); nothing for a lane between other places.
 */
function SectionsLine({ l }: { l: Load }): JSX.Element | null {
  const net = S.game!.w.net;
  const line = DISTRICT.ends(partIn(net, l.originPlace), partIn(net, l.destPlace));
  return line ? <span class="small muted">{line}</span> : null;
}

export function LoadCard({ r, truck, name, pick = null, pickDayFd = null, i = 0, said = false }: { r: BoardRow; truck: Truck; name: (i: number) => string; pick?: NextPick | null; pickDayFd?: number | null; i?: number; said?: boolean }): JSX.Element {
  const { l } = r;
  const w = S.game!.w;
  // Client batch W (the director's §1): the windows, drawn as the trip's strip under the route.
  const win = windowLine(w, l);
  const pay = r.block ? null : rowYourPay(w, r);
  // Julia's first words on a closing pickup name the card's own mark, and say the rate goes up only where it does.
  if (win?.closing) {
    const rising = ratePath(w, me(), l) === "rising";
    const mark = BOARD.stripCloses(win.closing, rising);
    queueMicrotask(() => (rising ? iuliiaOnce("win:closing", WINDOWS.iuliiaFirstClosing(mark)) : iuliiaOnce("win:closingHolds", WINDOWS.iuliiaClosingHolds(mark))));
  }
  // A red load that a bid above Book now would make pay: the bid's figure, small (board.ts suggestBid).
  const bidPays = !r.block && r.profitBook < 0 && r.suggest !== null && r.profitSuggest !== null && r.profitSuggest > 0;
  // Where the load leaves the truck: a destination few loads leave, and where the company's trucks sat a day or more; neither on a load it can't take.
  const cold = !r.block && isCold(r.heat);
  const sat = r.block ? null : satShown(w, w.companies[truck.companyId - 1]!, l.dest);
  // Page batch P90: the load's Headhaul or Backhaul mark, small in the row's foot (standingOrders.ts loadHaul).
  const haul = r.block ? null : haulOf(w, l);
  return (
    <button type="button" class={cls("loadcard ticket stamped", r.block && "blocked", pick === "best" && "best")} style={{ "--i": Math.min(i, 8) } as JSX.CSSProperties} onClick={(ev) => openLoad(l.id, ev.currentTarget as Element)} {...help("board.card")}>
      {pick ? <span class="lcpick">{pick === "best" && pickDayFd !== null ? BIDRAIL.bestPick(profitSigned(pickDayFd)) : PENDING.nextPick[pick]}</span> : null}
      <span class="lctop">
        {r.block ? <span class="lcfig lcunit">{BIDRAIL.cantTake}</span> : <ProfitFigure r={r} />}
        <span class="lcroute">
          <span class="l1">
            {cityName(w.net, l.originPlace)} <span class="accent">→</span> {cityName(w.net, l.destPlace)}
          </span>
          <SectionsLine l={l} />
          <span class="small muted">{BOARD.cardMiles(grouped(Math.round(l.miles)), Math.round(r.dh), rateShown(l, l.bookNow))}</span>
        </span>
      </span>
      <TripStrip w={w} r={r} />
      {/* A load this truck can't take: why, under its strip, unless the line over the list said it for every load. */}
      {r.block && !said ? <span class="small lcwhy">{r.block}</span> : null}
      {l.hot > 0 || bidPays || r.heat >= 1.1 || cold || sat || win?.sameDay || pay !== null || haul !== null ? (
        <span class="chips lcfoot">
          {l.hot > 0 ? <HotMark /> : null}
          {haul !== null ? <HaulMark w={w} l={l} compact /> : null}
          {bidPays ? <span class="chip muted">{BOARD.chipSuggest(money(r.profitSuggest!), r.suggest!.toFixed(2))}</span> : null}
          {/* Page batch P11, item 5: the market is small muted text, not a pill, so the one pill on a row is its profit. */}
          {r.heat >= 1.5 ? <span class="small muted marketnote">{BOARD.hotTo(name(l.dest))}</span> : r.heat >= 1.1 ? <span class="small muted marketnote">{BOARD.tightTo(name(l.dest))}</span> : null}
          {cold ? <span class="small muted leavescold">{LEAVES.cold(name(l.dest))}</span> : null}
          {sat ? <span class="small warn leavessat">{satWords(w, sat)}</span> : null}
          {win?.sameDay ? <span class="small muted">{WINDOWS.sameDay(win.sameDay)}</span> : null}
          {/* dispatcher.limits (the director's ruling 1 of 2026-12-08): your pay, small and grey, for a truck the owner
              drives; never added to the profit. */}
          {pay !== null ? <span class="small muted yourpay">{PENDING.yourPayChip(fdFull(pay))}</span> : null}
        </span>
      ) : null}
    </button>
  );
}

/** No load open to the truck pays at Book now: said plainly, then what to do about it. */
function NonePaysCard({ truck, rows, nothingPays, narrowed, widen }: { truck: Truck; rows: BoardRow[]; nothingPays: string | null; narrowed: boolean; widen: () => void }): JSX.Element {
  const bids = rows.filter((r) => !r.block && r.profitSuggest !== null && r.profitSuggest > 0).length;
  return (
    <Card class="nonepays">
      <h3 class="nonepaystitle">{BOARD.nonePaysTitle(truckNo(truck.id))}</h3>
      {nothingPays ? <p class="small warn nothingpays">{nothingPays}</p> : null}
      {bids ? <p class="small">{BOARD.nonePaysBid(bids)}</p> : null}
      <p class="small">{BOARD.nonePaysWait(nextRoundHour())}</p>
      {narrowed ? (
        <div class="row">
          <Btn sm onClick={widen} help="board.widen">
            {BOARD.widen}
          </Btn>
        </div>
      ) : null}
      {/* A narrowed search is widened first; with the whole board in view, the truck's ways out. */}
      {truck.status === "idle" && !narrowed ? (
        <>
          <p class="small muted">{BOARD.nonePaysMove}</p>
          <WaysOutRows t={truck} place="nonepays" />
        </>
      ) : null}
    </Card>
  );
}

/**
 * A load just booked from its sheet: its ticket, stamped BOOKED, then away toward the truck (the menu system §2.3), before
 * the Truck tab opens. Page memory only; how long it stays follows the Motion setting.
 */
let leaving: { r: BoardRow } | null = null;
const LEAVE_MS = { full: 1220, calm: 420, still: 0 } as const;
function ticketLeaves(r: BoardRow): Promise<void> {
  const ms = LEAVE_MS[motion()];
  if (!ms || typeof window === "undefined") return Promise.resolve();
  leaving = { r };
  bumpData();
  return new Promise((done) =>
    setTimeout(() => {
      leaving = null;
      done();
    }, ms),
  );
}
function BookedTicket({ r }: { r: BoardRow }): JSX.Element {
  const w = S.game!.w;
  const { l } = r;
  return (
    <div class="bookedfly" aria-live="polite">
      <div class="loadcard ticket stamped">
        <Stamp word={MENUS.stampBooked} id={`booked-ticket:${l.id}`} size={56} />
        <span class="lctop">
          <ProfitFigure r={r} />
          <span class="lcroute">
            <span class="l1">
              {cityName(w.net, l.originPlace)} <span class="accent">→</span> {cityName(w.net, l.destPlace)}
            </span>
            <SectionsLine l={l} />
            <span class="small muted">{BOARD.cardMiles(grouped(Math.round(l.miles)), Math.round(r.dh), rateShown(l, l.bookNow))}</span>
          </span>
        </span>
      </div>
    </div>
  );
}

/** A bid's profit at its rate, the pinned ticket's big figure. */
function BidFigure({ r, rate, truck }: { r: BoardRow; rate: number; truck: Truck }): JSX.Element {
  const p = profitOver(S.game!.w, truck, rate, r.be, r.l.miles, r.l);
  return (
    <span class={cls("lcfig", profitNotRed(p) ? "good" : "bad")}>
      <span class="lcbig num">{roundsToZero(p) ? "0" : `${p >= 0 ? "+" : "−"}${money(p)}`}</span>
      <span class="lcunit">{BOARD.profitLabel}</span>
    </span>
  );
}

/**
 * The bids out (S4): every bid of the player's trucks waiting for the round, under the round's ring. Each row is its
 * ticket, BID IN stamped in its corner, with its lane, rate, truck and the profit at its rate (profitOver, as the sheet's
 * bid gives it); a tap opens its sheet to change it, and Take back withdraws it.
 */
function BidsOut(): JSX.Element | null {
  const w = S.game!.w;
  const c = me();
  const bids = myTrucks()
    .map((t) => ({ t, b: w.manualBids.get(t.id) }))
    .filter((x): x is { t: Truck; b: NonNullable<typeof x.b> } => x.b !== undefined && w.loads.has(x.b.loadId));
  if (!bids.length) return null;
  return (
    <Card class="pinned-bid bidsout">
      <div class="row bidsouthead">
        <RoundRing p={roundProgress()} left={nextRoundWait()} hour={nextRoundHour()} size={38} />
        <span>
          <b>{BIDRAIL.outTitle(bids.length)}</b>
          <span class="small muted"> · {BIDRAIL.outClears(nextRoundHour(), nextRoundWait())}</span>
        </span>
      </div>
      {bids.map(({ t, b }) => {
        const l = w.loads.get(b.loadId)!;
        const r = boardRows(w, c, t, { dest: "any", maxDh: Infinity, query: "", id: l.id })[0];
        return (
          <div key={t.id} class="bidsoutrow">
            <button
              type="button"
              class="loadcard ticket stamped"
              onClick={(ev) => {
                const el = ev.currentTarget as Element;
                selectTruck(t.id);
                openLoad(l.id, el);
              }}
              {...help("board.bidOut")}
            >
              {/* The menu system §2.3 (batch M1): BID IN lands on the bid's own ticket, in its top corner, clear of the figures. */}
              <Stamp word={MENUS.stampBidIn} id={`bid:${t.id}:${l.id}`} size={40} />
              <span class="lctop">
                {r ? <BidFigure r={r} rate={b.rate} truck={t} /> : null}
                <span class="lcroute">
                  <span class="l1">
                    {cityName(w.net, l.originPlace)} <span class="accent">→</span> {cityName(w.net, l.destPlace)}
                  </span>
                  <SectionsLine l={l} />
                  <span class="small muted">{BIDRAIL.outRow(b.rate.toFixed(2), truckNo(t.id))}</span>
                </span>
              </span>
            </button>
            <Btn sm ghost onClick={() => void withdraw(t)} help="board.takeBack" act="cancel_bid">
              {BIDRAIL.takeBack}
            </Btn>
          </div>
        );
      })}
    </Card>
  );
}

async function withdraw(truck: Truck): Promise<void> {
  const r = await order({ type: "cancel_bid", truckId: truck.id }, ROUND.toastWithdrawn);
  if (r.ok) {
    toast(ROUND.toastWithdrawn);
    iuliiaSay("load:withdraw");
  }
  else if (r.reason) toast(r.reason, true);
}

/** The results that have turned over on this page: each one turns once, when it is first drawn. Page memory. */
const turned = new Set<string>();
/**
 * The round's result for a hand bid, until OK or the next bid (S5). It turns over as it arrives (the menu system §2.3:
 * WON in green, LOST in grey, stamped). Won: what the load leaves over what Book now would have then. Lost: what it went
 * for and by how much, and the truck's next best load one tap away. More results of the same round wait behind it.
 */
/** Page batch P85a, item 4: whether the result standing is the round's answer to a bid on this load. */
const resultFor = (loadId: number): boolean => !!S.result && (S.result.loadId === loadId || S.result.lost?.loadId === loadId);

function ResultCard({ onBidAgain }: { onBidAgain?: () => void }): JSX.Element | null {
  const res = S.result;
  if (!res) return null;
  const w = S.game!.w;
  const key = `result:${res.from}:${res.to}:${res.rate}:${res.won}`;
  const fresh = !turned.has(key);
  if (fresh) turned.add(key);
  const close = () => nextResult();
  const waiting = resultsWaiting();
  // Lost: the truck's next best load (the Next load cards' own pick, limitsui.ts nextThree), while the truck is still free to take it.
  const t = !res.won && res.truckId !== undefined ? w.trucks[res.truckId - 1] : undefined;
  const best = t && t.companyId === me().id && boardable(w, t) ? nextThree(w, me(), t).find((x) => x.pick === "best") : undefined;
  return (
    <Card class={cls("resultcard", res.won ? "won" : "lost", fresh && "fresh")}>
      {/* The menu system §3: a load lost at its pickup's close carries its picture. */}
      {!res.won && res.gone ? <Window name="shp-lost-gone" fallback="dock" /> : null}
      {/* The bid's ticket: its route and the rate bid, WON in green or LOST in grey stamped beside them (the menu system §2.3). */}
      <div class="resultticket">
        <span class="lcroute">
          <span class="l1">
            {cityOfName(res.from)} <span class="accent">→</span> {cityOfName(res.to)}
          </span>
          <span class="small muted">{res.won ? `${fdFull(res.total)} FD · ${res.rate.toFixed(2)}/mi` : `${res.rate.toFixed(2)}/mi`}</span>
        </span>
        <Stamp word={res.won ? MENUS.stampWon : MENUS.stampLost} ink={res.won ? "green" : "grey"} kind="result" id={key} size={56} inline />
      </div>
      {/* Lost to a carrier: who got it and at what, then the bid beside it. */}
      {!res.won && res.winning !== null ? (
        <>
          {res.winnerId ? (
            <button type="button" class="linkrow" onClick={() => openIntel({ card: res.winnerId })} {...help("board.lostTo")}>
              {INTEL.lostTo(w.companies[res.winnerId - 1]?.name ?? "", res.winning.toFixed(2))}
            </button>
          ) : (
            <p class="small">{BIDRAIL.went(res.winning.toFixed(2))}</p>
          )}
          <p class="small">{BIDRAIL.yours(res.rate, res.winning, res.be)}</p>
        </>
      ) : (
        <p class="small">{res.won ? ROUND.won(res.from, res.to, res.rate.toFixed(2), fdFull(res.total)) : res.gone ?? ROUND.nobody(res.rate.toFixed(2))}</p>
      )}
      {/* Won: over or under what Book now would have left then. */}
      {res.won && res.vsBook !== undefined ? <p class={cls("small", "resultvs", res.vsBook >= 0.5 ? "good" : res.vsBook <= -0.5 ? "warn" : false)}>{Math.abs(res.vsBook) < 0.5 ? BIDRAIL.wonAtBook : BIDRAIL.wonVsBook(fdFull(Math.abs(res.vsBook)), res.vsBook > 0)}</p> : null}
      {/* UX next-screens §1.4: a WON direct load says what it counts toward, once delivered on time. */}
      {res.won && res.loadId !== undefined && w.loads.get(res.loadId) && wonLine(w, me(), w.loads.get(res.loadId)!) ? <p class="small">{wonLine(w, me(), w.loads.get(res.loadId)!)}</p> : null}
      {/* Client batch 8c item 69: what beat it, when a higher bid won or the load went before the round. */}
      {!res.won && res.why ? <p class="small">{PENDING.lostWhy(res.why)}</p> : null}
      <div class="row resultgo">
        {res.won ? (
          <Btn primary onClick={close} help="board.resultOk">
            {ROUND.ok}
          </Btn>
        ) : best ? (
          <Btn
            primary
            help="board.nextBest"
            onClick={(ev: MouseEvent) => {
              const el = ev.currentTarget as Element;
              close();
              selectTruck(t!.id);
              openLoad(best.row.l.id, el);
            }}
          >
            {BIDRAIL.nextBest(`${w.net.places[best.row.l.originPlace]!.name} → ${w.net.places[best.row.l.destPlace]!.name}`, `${best.row.profitBook >= 0 ? "+" : "−"}${money(best.row.profitBook)}`)}
          </Btn>
        ) : (
          <Btn
            primary
            help="board.bidAgain"
            onClick={() => {
              close();
              onBidAgain?.();
            }}
          >
            {ROUND.bidAgain}
          </Btn>
        )}
        {waiting > 0 ? (
          <Btn sm onClick={close} help="board.nextResult">
            {`${BIDRAIL.skip} · ${BIDRAIL.more(waiting)}`}
          </Btn>
        ) : !res.won && best ? (
          <Btn sm ghost onClick={close} help="board.resultOk">
            {ROUND.ok}
          </Btn>
        ) : null}
      </div>
    </Card>
  );
}

/** The loads each truck's board has shown (the new-loads pill), and when the board was last drawn. */
const boardSeen = new Map<string, Set<number>>();
let boardDrawnAt = 0;

/** The sheet's line under the route: the destination's loads a truck last round when few leave or the company sat there, and the sat words. */
export function LeavesLine({ w, r, truck }: { w: World; r: BoardRow; truck: Truck }): JSX.Element | null {
  const sat = r.block ? null : satShown(w, w.companies[truck.companyId - 1]!, r.l.dest);
  if (r.block || (!isCold(r.heat) && !sat)) return null;
  return (
    <p class="small leavesline">
      <span class="muted">{LEAVES.sheet(hubWithState(w, r.l.dest), r.heat.toFixed(1))}</span>
      {sat ? <> <span class="warn">{LEAVES.sheetSat(satWords(w, sat))}</span></> : null}
    </p>
  );
}

/** The load's sheet (S3): route, money, shipper, the fold, and Book now and the bid pinned at the bottom. */
/** Page batch P90: the mark beside a Reload line, after a dot; nothing for a load that is neither. */
export function HaulBeside({ w, l }: { w: World; l: Parameters<typeof haulOf>[1] }): JSX.Element | null {
  return haulOf(w, l) === null ? null : (
    <>
      {" · "}
      <HaulMark w={w} l={l} />
    </>
  );
}

function LoadSheet({ r, truck }: { r: BoardRow; truck: Truck }): JSX.Element {
  useData();
  const g = S.game!;
  const w = g.w;
  const { l } = r;
  const [lo, hi] = bidRange(w, l, r.be, w.companies[truck.companyId - 1]);
  const mine = w.manualBids.get(truck.id);
  const bidHere = mine?.loadId === l.id;
  // Page batch P4, U3: opened from an idle or sat card's "Bid by hand on …" (S.bidFirstOnce, read once) with Book now red and
  // a bid at or under the ceiling that pays, the bid comes first, filled at the least rate that pays; from the board, as before.
  const [bidFirst] = useState(() => {
    const once = S.bidFirstOnce;
    S.bidFirstOnce = null;
    return once !== null && once.loadId === l.id && r.profitBook < 0 && once.rate <= hi + 1e-9 && !bidHere ? once.rate : null;
  });
  // The field holds the player's bid in, else the suggestion, else nothing (pass 2b): never a bid placed for them.
  const start = bidHere ? mine!.rate : (bidFirst ?? r.suggest);
  // The bid rail (bidrail.ts): from the lowest rate a bid may be to the ceiling. Its handle opens at the bid in, else the
  // suggestion, else Book now when it pays, else at what pays; while the first load is still to book, at Book now. Nothing
  // is placed until the player presses.
  const rail = railOf(w, w.companies[truck.companyId - 1]!, r, firstLoadLocked(w, me()) && !bidHere ? l.bookNow : start);
  const oddsNow = useMemo(() => oddsBook(w, l), [l.id, truck.id]);
  const [bid, setBid] = useState<number | null>(rail.start);
  const bidState = bid;
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  // Julia on the sheet's first opening in a sitting: a blocked load has its own line (iuliia-lines.md, Loads).
  useEffect(() => iuliiaFirst(r.block ? "load:blocked" : "load:open", r.block ? "screen:loadBlocked" : "screen:load"), []);
  // Page batch P15, item 6: the sheet opens at its top, whatever the list's scroll was (the box is the list's own).
  const top = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => sheetAtTop(top.current), [l.id]);
  const k = COMMODITIES[l.commodity]!;
  const poster = l.brokerId !== null ? w.companies[l.brokerId - 1] : l.shipperId !== null ? w.companies[l.shipperId - 1] : null;
  // The bid figure while it's being typed; null when it shows the bid.
  const [bidText, setBidText] = useState<string | null>(null);
  // Batch M1 (the player's pass): BID reads the figure as it's typed, not only once the field is left: a rate it would
  // take (in range, not over the ceiling) is the bid the button prices and places.
  // QA's players-a pass: only what the box holds, never the last figure behind text that isn't a rate (bidOfField).
  const liveBid = bidOfField(l, bidText, bid, hi);
  const bidProfit = liveBid === null ? 0 : profitOver(w, truck, liveBid, r.be, l.miles, l);
  // The player round of 2026-11-24: a BID the field shuts says why, under the field (the words the press would have said).
  const fieldWhy = bidFieldWhy(l, bidText, bid);
  // Page batch P30, item 5: a bid under the engine's floor (half of Book now for a person's company; the lane's floor on a
  // load a player's brokerage posted) is said under the field in the engine's own words, and BID is shut (board.ts).
  const floorWhy = liveBid !== null ? bidFloorWhy(w, me(), l, liveBid) : null;
  const laneFloor = laneFloorLine(w, me(), l);
  const ownRaise = ownRaiseLine(w, me(), l);
  const bidWhy = fieldWhy === "bad" ? PENDING.bidNotARate : fieldWhy === "ceiling" ? overCeilingWords(w, me(), l) : fieldWhy === "empty" ? PENDING.bidEmpty : floorWhy;
  // The bid's controls: shut with the load's wall, open through a locals-first hold's last round (filed for the opening).
  const bidShut = !!r.block && !r.files;
  // The engine's reach for a bid by hand is market to market (actions.ts place_bid, hubMiles), where Book now's is the
  // truck's own town to the pickup: said before the press, not refused after it (the gamer: 243 mi empty, "more than 300").
  // One rule for both is the engine's (the batch's report).
  // Page batch P3, H1: the hand reach for this truck (actions.ts handReachMi: with the limits on, as far as its dispatcher may).
  const handMi = handReachMi(w, me(), truck);
  const bidOut = !w.cfg.board.bidReachFromTown && hubMiles(w, truck.hub, l.origin) > handMi;
  // The bid's own pair (R14): the sheet's money rows are at book-now, so the button carries its cash itself.
  const bidHeld = liveBid === null ? 0 : chipPair(w, truck, bidProfit, liveBid * l.miles, r.draw).held;
  // Page batch P9, item 7: a Book now profit that rounds to 0 FD reads "0" with no sign and is drawn and worded as not red
  // (format.ts profitNotRed, profitSigned).
  const bookUp = profitNotRed(r.profitBook);
  const signed = (x: number) => (roundsToZero(x) ? "0" : `${x >= 0 ? "+" : "−"}${money(x)}`);
  // From an empty field the first step starts at the first rate above Book now in the range.
  // QA's 0.24.1 replay, item 12: a refusal said under the field goes once the field holds a bid it takes.
  const clearRefusal = () => setNote((x) => (x?.bad ? null : x));
  const step = (d: number) => {
    clearRefusal();
    // The step's figure replaces whatever the box held (text that wasn't a rate stays in the box until then).
    setBidText(null);
    setBid(Math.round(Math.min(hi, Math.max(rail.lo, bid === null ? Math.max(lo, l.bookNow + 0.05) : bid + d)) * 100) / 100);
  };
  // Under a bid above Book now: what it pays over Book now if it wins at the round, and what beats it. With no suggestion
  // and no such bid typed: Julia's word that booking is the better call here. No odds: the engine computes none.
  // Client batch 8a item 61: under break-even the loss is said; where loads like this clear under the player's break-even,
  // that in place of the gamble line. Client batch X (item 78): the gamble's figure is net of the lessor's share and the
  // settlement fee (profitOver), as the chip beside it is.
  const clears = clearsNear(w, l);
  // dispatcher.limits (the director's ruling 1 of 2026-12-08): your pay beside the profit, the week's minimum under the
  // break-even, and the cash at delivery as the pay card will give it, an estimate; each a full-width note at 375.
  const limits = w.cfg.dispatcher.limits.enabled;
  const sheetPay = rowYourPay(w, r);
  const rentLine = rentCreditLine(w, truck, l);
  // Page batch P5, S1: the cash at delivery as a row under Profit, its terms the note under it.
  const cash = sheetCashOf(w, me(), truck, r);
  // Page batch P5, B2: where bids clear under break-even, on a load whose Book now pays 0 or more the line is about bids and
  // ends on Book now's figure; with Book now red too, the bids part alone (sitsui.ts redLaneLine): what a red load does, in
  // profit and in cash, is the red line under Profit (bookRedLine; page batches P12 item 3 and P13 item 1).
  // Page batch P9, item 7: a Book now profit that rounds to 0 takes redLaneLine's own line for it, either side of zero.
  const laneLine = bookUp && !roundsToZero(r.profitBook) ? PENDING.laneUnderBreakEvenBook(rateShown(l, clears), r.be.toFixed(2), rateShown(l, l.bookNow), signed(r.profitBook)) : redLaneLine(w, r, rateShown(l, clears));
  const betLine = liveBid !== null && liveBid < r.be - 0.005 ? PENDING.bidUnderBreakEven(money(bidProfit)) : clears < r.be ? laneLine : liveBid !== null && liveBid > l.bookNow + 0.005 ? PENDING.bidGambleNet(fdFull(bidProfit - r.profitBook), nextRoundHour(), rateShown(l, l.bookNow)) : r.suggest === null ? (clearsNearSource(w, l).from !== "lane" ? MENUS.bidMarketGuide(rateShown(l, clears)) : PENDING.bidBookBetter) : null;
  // R20: a refusal in the writer's words where the engine's reason is a vetting block; otherwise the engine's own.
  const refusal = (reason: string): string => {
    // Client batch W: the two-deep limit, in the director's words.
    if (/already has its next load booked/.test(reason)) return WINDOWS.twoDeep(truckNo(truck.id));
    // board.refuseOverCeiling: the engine's "above the ceiling, {rate}/mi", in the writer's words (R20).
    if (/above the ceiling/i.test(reason)) return overCeilingWords(w, me(), l);
    if (!/don't pass the poster's vetting/.test(reason) || !/authority|loads delivered/.test(reason)) return reason;
    const k = w.cfg.fraud.vetting;
    const age = Math.floor(w.t / w.cfg.time.gameMinutesPerDay) - me().authority.since;
    return l.vet === 1 ? ANSWER.bookVettingStd(k.standard.minAuthorityDays, age, vetPoster(l), newCarrier(w.cfg, me())) : ANSWER.bookVetting(k.strict.minAuthorityDays, k.strict.minDelivered, age, me().delivered, vetPoster(l));
  };
  const sent = (at: number | null) => (at !== null ? setNote({ text: LOAD.sent(hhmm(at)), bad: false }) : undefined);
  const book = async () => {
    S.bookedLoads.add(l.id);
    S.handLoads.add(l.id);
    S.bookedBe.set(l.id, r.be);
    S.bookedSit.set(l.id, bookedSitOf(w, truck, r));
    const res = await order({ type: "book_load", truckId: truck.id, loadId: l.id }, ROUND.toastBooked);
    if (!res.ok) return setNote(res.reason ? { text: refusal(res.reason), bad: true } : null);
    iuliiaSay("load:book");
    markStamp(`booked:${truck.id}`); // the menu system §2.3: BOOKED lands on the truck card
    sent(res.at);
    toast(res.at === null ? ROUND.toastBooked : ROUND.booked(w.net.places[l.originPlace]!.name, w.net.places[l.destPlace]!.name, fdFull(r.total)));
    S.openLoad = null;
    // The booked ticket is stamped on the board and leaves for the truck, then the Truck tab opens.
    await ticketLeaves(r);
    S.sheet = "half";
    listAt = [];
    setTab("fleet");
    tabAtTop();
  };
  const placeBid = async () => {
    // A figure still being typed counts as typed (the press can come before the field's blur), held to the range.
    // Client batch 8b item 10: a field that holds something other than a rate says so, and nothing is placed. Client batch
    // 8a item 4 (QA): more than a cent over the shown ceiling is refused in words and nothing is placed; within a cent it's
    // held to the ceiling. Under break-even is allowed (item 61), with the loss said under the field. QA's players-a pass:
    // whatever is in the box decides it, never the last figure behind it (bidOfField).
    const why = bidFieldWhy(l, bidText, bidState);
    if (why === "bad") return setNote({ text: PENDING.bidNotARate, bad: true });
    if (why === "ceiling") return setNote({ text: overCeilingWords(w, me(), l), bad: true });
    const bid = bidOfField(l, bidText, bidState, hi);
    if (bid === null) return;
    const under = bidFloorWhy(w, me(), l, bid); // page batch P30, item 5
    if (under) return setNote({ text: under, bad: true });
    const answer = ANSWER.bid(bid.toFixed(2), w.net.places[l.originPlace]!.name, w.net.places[l.destPlace]!.name, nextRoundHour());
    const res = await order({ type: "place_bid", truckId: truck.id, loadId: l.id, rate: bid }, answer);
    if (!res.ok) return setNote(res.reason ? { text: refusal(res.reason), bad: true } : null);
    // Filed for a locals-first load's opening round: the director's line, with its hub and hour.
    if (r.files) iuliiaSayText(PENDING_RULES.bidFiled(w.net.hubs[l.origin]!.name, localOpensWords(w, l))); // page batch P30, item 9
    else iuliiaSay("load:bid");
    S.handBids.set(l.id, { rate: bid, be: r.be, truckId: truck.id, from: w.net.places[l.originPlace]!.name, to: w.net.places[l.destPlace]!.name, ...(r.files ? { filed: true } : {}), ...(windowsOn(w) && l.latestPickupT !== undefined ? { closes: l.latestPickupT } : {}) });
    S.handLoads.add(l.id);
    S.bookedBe.set(l.id, r.be);
    S.bookedSit.set(l.id, bookedSitOf(w, truck, r));
    S.result = null;
    dropResults();
    toast(answer);
    S.openLoad = null;
    S.sheet = "half";
    bumpData();
    // Page batch P15, item 6: a bid leaves the sheet for the board, which goes back to where the player was.
    listBack();
  };
  const op = w.net.places[l.originPlace]!;
  // The docks' own hours (board.ts dockWaits, which draws nothing): a shut pickup dock is when it loads, and a receiver
  // that opens after the appointment is when it's due (the receiver's hours move the due time; the diaries had
  // "Pick up · now" against a dock opening in 53 h, and "Deliver by Jan 14" against a receiver opening Jan 15).
  const docks = dockWaits(w, truck, l, r.dh);
  const at = (t: number) => `${weekdayDate(Math.floor(t / 1440))} ${hhmm(t)}`;
  const pickupWhen = docks.pickup ? PENDING.pickupWhenOpens(at(docks.pickup.openT)) : "now";
  const deliverBy = docks.delivery && docks.delivery.openT > l.appointmentT ? PENDING.deliverByOpens(at(docks.delivery.openT)) : `${shortDate(Math.floor(l.appointmentT / 1440))} ${hhmm(l.appointmentT)}`;
  // What this sheet's figures were computed from, for their explain sheets (explain.ts).
  const fx = { loadId: l.id, truckId: truck.id };
  const swing = seasonSwing(l.origin, l.equipment);
  // Client batch W (the director's §1): the windows, then what the booking agrees to in FD, at the rate Book now takes.
  // Client batch X (fail 1): the sheet dates every time.
  const win = windowLine(w, l, true);
  const agree = agreement(w, truck, l, l.bookNow, truckNo(truck.id));
  useEffect(() => {
    if (win) iuliiaOnce("win:sheet", WINDOWS.iuliiaFirstSheet);
  }, []);
  // Standing (UX next-screens §1.4): the perks in force on this load (the claim lines' standing cost is agreeShown's).
  const chips = perkChips(w, me(), l);
  const routeRows: ([string, string | JSX.Element] | [string, string | JSX.Element, "stack"])[] = win
    ? [
        [WINDOWS.ready, <span class="row"><Fig k="load.window" label={WINDOWS.ready} ctx={fx}>{`${win.ready} · ${op.name}, ${op.state}`}</Fig>{chips.dock ? <span class="chip">{STANDING_UX.dockChip}</span> : null}</span>],
        [WINDOWS.pickupBy, win.pickupBy],
        // The director's ruling 21: the window spans days the shipper's dock is shut; when it loads, said once.
        ...(dockShutLine(w, l) ? ([["", <span class="small">{dockShutLine(w, l)}</span>]] as [string, JSX.Element][]) : []),
        // The menu system §2.5: the dock clock beside the deadline, its hands set to it; amber when it's tight.
        // Page batch P13, item 8: the time, the town and the clock under the label on a phone, full width (no gap under it).
        [WINDOWS.deliverBy, <span class="row">{`${win.deliverBy} · ${place(l.destPlace)}`}<DockClock at={l.latestDeliveryT!} tight={!!agree?.tight} size={40} /></span>, "stack"],
        // Item 7 (the player round of 2026-11-24): a deadline while the receiver is shut, said under it.
        ...(deadlineShutLine(w, l) ? ([["", <span class="small">{deadlineShutLine(w, l)}</span>]] as [string, JSX.Element][]) : []),
      ]
    : [
        [LOAD.pickUp, `${op.name}, ${op.state} · ${pickupWhen}`],
        [LOAD.deliverBy, `${deliverBy} · ${place(l.destPlace)}`],
      ];
  // Book now's button: first in the pinned block, or second after the bid (bidFirst).
  // Page batch P12, item 1: it takes P9's second tap, the Next load card's row from the same builder (sitsui.ts nextBookTap)
  // with this sheet's own figures; the row's action is the one tap's (page batch P28, item 1: the row itself says what it does to days off). Shut (a block, no driver), it
  // opens no row. The bid stays one tap (a bid can be withdrawn).
  // The bid rail: one main button that says what happens at the handle's rate, the other choice beside it, smaller. At Book
  // now's mark, or where no bid can be placed or clear (shut, out of reach, a pickup that closes before the round), the main
  // one is Book now; anywhere else, the bid.
  // A pickup that closes before the round clears, or one the truck can't make setting out at the round (windowsui.ts bidMiss,
  // the round's own check): no rate to choose, so the block is Book now alone, with the reason.
  const miss = bidShut ? null : bidMiss(w, me(), truck, l);
  const shutsFirst = miss !== null;
  const railAt = shutsFirst ? l.bookNow : liveBid ?? bid ?? rail.start;
  const atBook = shutsFirst || (liveBid !== null && Math.abs(liveBid - l.bookNow) < 0.005);
  const bidGone = bidShut || bidOut || shutsFirst;
  const mainBook = atBook || bidGone || liveBid === null;
  const railProfit = atBook ? r.profitBook : profitOver(w, truck, railAt, r.be, l.miles, l);
  // How often the handle's rate would have won out of this market lately, or that there were too few loads to say: of one
  // moment, the sheet's opening (bidrail.ts oddsBook), so the line never drifts as the clock runs or reads higher for more.
  const odds = oddsNow.at(railAt);
  // A bid under a Book now that pays is never drawn as the best choice: the line says what booking gives over it.
  const underBook = liveBid !== null && !mainBook && liveBid < l.bookNow - 0.005 && r.profitBook >= 0;
  const oddsLine = underBook ? BIDRAIL.bookPaysMore(fdFull(r.profitBook - railProfit)) : odds ? BIDRAIL.odds(odds.won, odds.n, w.net.hubs[l.origin]!.name, odds.third) : BIDRAIL.oddsFew;
  // The trade in one line, under the two buttons it is about (Help's "Win a load" says it in the same words).
  const tradeLine = hi <= l.bookNow + 0.005 ? BIDRAIL.tradeTop(rateShown(l, l.bookNow), nextRoundHour()) : `${BIDRAIL.tradeBook(rateShown(l, l.bookNow))} ${BIDRAIL.tradeBid(nextRoundHour())}`;
  const bookButton = (
    // Keyed, so it moves rather than mounts again when the main button changes sides (its open row closing says why, in place).
    <TwoTap key="book" t={truck} x={nextBookTap(w, r, truck, "sheet")} go={() => void book()}>
      {(tap) => (
        <Btn primary={bookUp && mainBook} sm={!mainBook} class={mainBook ? "bidmain" : "bidother"} disabled={!!r.block || !crewed(truck)} onClick={tap} help="sheet.book" act="book_load" shut={r.block ? blockLine(r.block) : !crewed(truck) ? PENDING.bookNeedsDriver : null}>
          {mainBook ? BIDRAIL.book(signed(r.profitBook)) : BIDRAIL.bookSmall(rateShown(l, l.bookNow))}
        </Btn>
      )}
    </TwoTap>
  );
  // Page batch P12, item 3: Book now red says, once and under its row, where the load leaves you (sitsui.ts bookRedLine).
  // Page batch P13, item 1: with the truck, so it gives this sheet's own cash figure (sitsui.ts bookCashOf, sheetCashOf).
  const redLine = bookRedLine(w, r, truck);
  return (
    <div class="stack loadsheet" ref={top}>
      {/* The way back to the list, at the top left (ui/Back.tsx); Esc does the same. */}
      <BackRow to={LOAD.back} onBack={() => openLoad(null)} />
      {/* The lane alone: its miles stand on the card right under it, in a face whose figures read; its "?" beside it. */}
      <NoteHead id="load" title={`${place(l.originPlace)} → ${place(l.destPlace)}`} />
      <LeavesLine w={w} r={r} truck={truck} />
      <FirstCallLine c={me()} l={l} />
      {/* Page batch P85a, item 4: a round that clears while the sheet of a load bid on stands open, the load still on the
          board (nobody took it), says how the bid did here, with what to do next, not only on the list behind the sheet. */}
      {resultFor(l.id) ? <ResultCard /> : null}
      {/* The sheet's head: the profit at Book now big, what it pays, and the trip's strip; the route's detail in its fold. */}
      <div class={cls("loadcard ticket sheethero", r.block && "blocked")}>
        <span class="lctop">
          {/* The profit is the bid rail's big figure under the ticket (at Book now when it opens there); a block's reason is in the bid box. */}
          <span class="lcroute">
            <span class="l1">{`${fdFull(r.total)} FD`}</span>
            <span class="small muted">{BOARD.cardMiles(grouped(Math.round(l.miles)), Math.round(r.dh), rateShown(l, l.bookNow))}</span>
          </span>
        </span>
        <TripStrip w={w} r={r} />
        {l.hot > 0 ? (
          <span class="chips lcfoot">
            <HotMark />
          </span>
        ) : null}
      </div>
      <details class="fold sheetfold">
        <summary {...help("sheet.route")}>{LOAD.route}</summary>
        <Kv
          rows={[
            ...routeRows,
            [LOAD.miles, <Fig k="board.deadhead" label={LOAD.miles} ctx={fx}>{LOAD.milesValue(Math.round(l.miles).toLocaleString("en-US"), Math.round(r.dh))}</Fig>],
            [LOAD.driving, `${l.routeHours.toFixed(1)} h`],
            // Page batch P90: the load's Headhaul or Backhaul mark beside the reload (standingOrders.ts loadHaul).
            [LOAD.reloadAt(w.net.hubs[l.dest]!.name), <>{LOAD.reloadValue(reloadLabel(l.dest, l.equipment), Math.round(r.reloadMi))}<HaulBeside w={w} l={l} /></>],
            // Page batch P11, item 5: the market beside the reload, each with its own number (marketLine).
            marketLine(w, l),
          ]}
        />
      </details>
      {agree ? (
        <Card title={WINDOWS.agreeTitle}>
          <ul class="agree small">
            {agreeShown(w, me(), l, agree).map((x, i) => (
              <li key={i}>{x.key ? <Fig k={x.key} label={WINDOWS.agreeTitle} ctx={fx}>{x.text}</Fig> : x.text}</li>
            ))}
          </ul>
          {agree.tight ? <p class="small warn">{agree.tight}</p> : null}
        </Card>
      ) : null}
      <Card title={LOAD.money}>
        <Kv
          rows={[
            [LOAD.bookNow, <Fig k="board.bookNow" label={LOAD.bookNow} ctx={fx}>{`${fdFull(r.total)} FD · ${BOARD.rpms(rateShown(l, l.bookNow), allInRate(r.total, l.miles, r.dh))}`}</Fig>],
            [LOAD.breakEven, <Fig k="truck.breakEven" label={LOAD.breakEven} ctx={fx}>{`${r.be.toFixed(2)}/mi`}</Fig>],
            // dispatcher.limits.rentCredit: the lessor's share goes first to the week's unpaid minimum, full width.
            ...(rentLine ? ([["", <span class="small">{rentLine}</span>, true]] as [string, JSX.Element, boolean][]) : []),
            [LOAD.profitBook, <Fig k="board.profitChip" label={LOAD.profitBook} ctx={fx}><span class={bookUp ? "good" : "bad"}>{`${signed(r.profitBook)} FD`}</span></Fig>],
            ...(redLine ? ([["", <span class="small redbook">{redLine}</span>, true]] as [string, JSX.Element, boolean][]) : []),
            // dispatcher.limits: your pay as the driver beside the profit, never added to it, and the note full width.
            ...(sheetPay !== null
              ? [
                  [PENDING.yourPayRow, `${fdFull(sheetPay)} FD`] as [string, string],
                  ["", <span class="small muted">{PENDING.yourPayNote}</span>, true] as [string, JSX.Element, boolean],
                ]
              : []),
            // The producer's amendment to ruling 1, rule 2: the cash at delivery, an estimate, in the pay card's own terms, so
            // the pay card's cash line is never the first a player hears of it. Page batch P5, S1: a row under Profit (and your
            // pay), with its terms as the note under it.
            ...(cash
              ? ([
                  [PENDING.sheetCashRow, <span class={cash.cash < -0.5 ? "warn" : undefined}>{`≈ ${signedFd(cash.cash)} FD`}</span>] as [string, JSX.Element],
                  // Page batch P6, A5: a cash over zero beside a profit under it says what makes the difference. P7, item 2: a
                  // cash under zero only because of the hold and the week's minimum says so, in the same place.
                  ["", <span class="small cashline">{PENDING.sheetCashNote(cash.terms)}{cash.over ? ` ${cash.over}` : ""}{cash.under ? ` ${cash.under}` : ""}</span>, true] as [string, JSX.Element, boolean],
                ])
              : []),
            // R14: the pair, on the sheet, when the lease holds: cash now (amber when negative) and what's held. With the
            // limits on, no cash figure before delivery but the estimate at the end (ruling 1, rule 2, as amended).
            ...(r.heldBook >= 0.5 && !limits
              ? ([
                  // R14's one arithmetic: the chip's cash, the owner's draw in it and said so in the pay card's words (the
                  // diaries: the chip counted the draw and this row didn't).
                  [CHIP.cashRow, <span class={bookPair(r).cash < -0.5 ? "warn" : undefined}>{`${chipCash(bookPair(r).cash)} FD`}{r.draw >= 0.5 ? <span class="muted small">{` · ${DELIVERED.drawNote(fdFull(r.draw))}`}</span> : null}</span>],
                  [CHIP.heldRow, <Fig k="money.held" label={CHIP.heldRow} ctx={fx}>{`${fdFull(r.heldBook)} FD`}</Fig>],
                ] as [string, JSX.Element][])
              : []),
            // Client batch 8e item 76: the lane's own figure, or the market's said as the market's.
            // Page batch P13, item 8: with its timing clause the value is a sentence, so on a phone it goes under its label, full width.
            [clearsNearSource(w, l).from === "lane" ? LOAD.clearsNear : PENDING.clearsNearMarket, <Fig k="board.clearsNear" label={LOAD.clearsNear} ctx={fx}>{`${rateShown(l, clearsNear(w, l))}/mi${clearsTiming(w, l)?.clause ?? ""}`}</Fig>, (clearsTiming(w, l) ? "stack" : false) as "stack" | false],
            [LOAD.ceiling, <Fig k="board.ceiling" label={LOAD.ceiling} ctx={fx}>{`${bidCeiling(l).toFixed(2)}/mi`}</Fig>],
            ...(chips.net !== null ? ([["", <span class="chip">{STANDING_UX.netChip(chips.net)}</span>]] as [string, JSX.Element][]) : []),
          ]}
        />
      </Card>
      <details class="fold sheetfold">
        <summary {...help("sheet.shipper")}>{poster ? `${LOAD.shipper} · ${poster.name}` : LOAD.shipper}</summary>
        {poster ? (
          <button type="button" class="linkrow" onClick={() => openIntel({ card: poster.id })} {...help("sheet.poster")}>
            {poster.name} ›
          </button>
        ) : null}
        {newBrokerLine(w, poster) ? <p class="muted small">{newBrokerLine(w, poster)}</p> : null}
        <Kv
          rows={[
            [LOAD.onTime, poster && poster.delivered ? pct(poster.onTime / poster.delivered) : "—"],
            [LOAD.vetting, VETTING_NAMES[l.vet].toLowerCase()],
          ]}
        />
        <SheetStandingLine c={me()} l={l} />
      </details>
      <details class="fold">
        <summary {...help("sheet.more")}>{LOAD.more}</summary>
        <Kv
          rows={[
            [LOAD.commodity, k.name],
            [LOAD.cargoValue, `${fdFull(l.cargoValue)} FD`],
            [LOAD.tolls, r.tolls > 0 ? `${fdFull(r.tolls)} FD` : LOAD.none],
            [LOAD.twoLane, pct(w.net.lanes[l.laneId]?.highwayShare ?? 0)],
            [LOAD.season, Math.abs(swing) < 0.05 ? "normal" : swing > 0 ? `in season +${pct(swing)}` : `off season −${pct(-swing)}`],
            ["", LOAD.loadNo(l.id)],
          ]}
        />
      </details>
      {/* Batch M2 (QA: the gamble line appeared as a rate was typed and the pinned block grew 21 px upward, moving Book
          now, the field and BID under the finger; rule 4.4): the lines that change as the player types, or only inform,
          sit here in the sheet, above the pinned block, so the block holds the controls at one height. On the laptop it
          is shorter too, so the route above stays in view. */}
      {!r.files && !r.block ? <DockWarning w={w} t={truck} l={l} dh={r.dh} /> : null}
      {/* QA's players-bc pass (row 9): the player's own bid on this load, said on its sheet with its round, whatever Julia's guide is on. */}
      {bidHere ? <p class="small bidinhere">{PENDING.bidInHere(mine!.rate.toFixed(2), nextRoundHour())}</p> : null}
      {betLine && !bidShut && !shutsFirst ? <p class="small muted betline">{betLine}</p> : null}
      {bidOut && !bidShut && !shutsFirst ? <p class="small muted">{PENDING.bidReach(Math.floor(handMi))}</p> : null}
      {ownRaise ? <p class="small muted ownraise">{ownRaise}</p> : null}
      {laneFloor && !bidShut && !shutsFirst && !floorWhy ? <p class="small muted lanefloor">{laneFloor}</p> : null}
      {bidWhy && !bidShut && !shutsFirst && !bidOut && note?.text !== bidWhy ? <p class={cls("small", fieldWhy === "empty" ? "muted" : "bad", floorWhy && !fieldWhy ? "bidfloor" : false)}>{bidWhy}</p> : null}
      <div class="actions pinned">
        {/* leverage.localHoldHandBids: the hold's last round files a bid for the opening instead of the first-call wall. */}
        {r.files ? <p class="small">{PENDING_RULES.bidFilesFor(localOpensWords(w, l))}</p> : r.block ? <p class="bad small">{blockLine(r.block)}</p> : null}
        {/* A refusal or an answer, at the block's top: it grows upward from there, so nothing below it moves. */}
        {/* A refusal for a fee goes once the fee is paid (feeview.ts feeWordsGone), not only when the sheet opens again. */}
        {note && !(note.bad && feeWordsGone(w, me(), note.text)) ? <p class={cls("small", note.bad && "bad")}>{note.text}</p> : null}
        {/* Client batch 8a item 46: shut with its reason when the truck has no driver, never refused after the tap. */}
        {!crewed(truck) ? <p class="bad small">{PENDING.bookNeedsDriver}</p> : null}
        {/* The bid rail: the profit at the handle's rate, big; the rail with the break-even, what clears and Book now on it;
            − the rate +; what that rate has done on the lane lately; then the one main button and the other choice. */}
        <div class={cls("bidinst", (bidGone || !!r.block) && "gone")}>
          <div class="bidhead">
            <span class={cls("bidfig", r.block ? "muted" : profitNotRed(railProfit) ? "good" : "bad")}>
              <span class="bidbig num">{signed(railProfit)}</span>
              <span class="bidunit">{BIDRAIL.figAt(railAt.toFixed(2))}</span>
            </span>
            <RoundRing p={roundProgress()} left={nextRoundWait()} hour={nextRoundHour()} />
          </div>
          {!shutsFirst && hi - rail.lo >= 0.005 ? (
            <BidRail
              rail={rail}
              value={Math.min(hi, Math.max(rail.lo, railAt))}
              disabled={bidShut}
              onChange={(x) => {
                clearRefusal();
                setBidText(null);
                setBid(x);
              }}
            />
          ) : null}
        <div class="row stepper" hidden={shutsFirst}>
          <Btn sm disabled={bidShut || (bid !== null && bid <= rail.lo)} onClick={() => step(-0.05)} label="Bid 0.05 lower" help="sheet.down">
            −
          </Btn>
          {/* The figure is typed (the gamer: fifteen taps of ±); held to the range when it's left. */}
          <input
            type="text"
            inputMode="decimal"
            class="num bidval bidinput"
            aria-label={PENDING.bidFieldLabel}
            {...help("sheet.bidField")}
            disabled={bidShut}
            value={bidText ?? (bid === null ? "" : bid.toFixed(2))}
            // The player round of 2026-11-24 ("5.5.3030"): focused, the field selects its figure, so typing replaces it.
            onFocus={selectOnFocus.onFocus}
            onMouseUp={selectOnFocus.onMouseUp}
            onInput={(e) => setBidText((e.currentTarget as HTMLInputElement).value)}
            onBlur={(e) => {
              selectOnFocus.onBlur(e);
              if (bidText === null) return;
              const read = typedRate(bidText);
              // QA's players-a pass: text that isn't a rate stays in the box, said so under it, with BID shut; the last
              // figure never comes back without a word. An emptied box stays empty (BID shut, "nothing to bid" said).
              if (read.kind !== "rate") return;
              // Client batch 8a items 4 and 61: over the ceiling is said and the field keeps the bid it had; under
              // break-even is kept, its loss said under the field.
              // Page batch P30, item 5: under the engine's floor its words are said here too, as the ceiling's are (board.ts bidFloorWhy).
              const under = bidFloorWhy(w, me(), l, read.rate);
              if (overCeiling(l, read.rate)) setNote({ text: overCeilingWords(w, me(), l), bad: true });
              else if (under) setNote({ text: under, bad: true });
              else {
                clearRefusal();
                setBid(Math.round(Math.min(hi, clampToCeiling(l, read.rate)) * 100) / 100);
              }
              setBidText(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
            }}
          />
          <Btn sm disabled={bidShut || (bid !== null && bid >= hi)} onClick={() => step(0.05)} label="Bid 0.05 higher" help="sheet.up">
            +
          </Btn>
          {/* QA's M4.5: no "range 2.52–2.52" when the break-even is at or over the ceiling; say no bid pays. On the
              owner's own raised load the range can close at its lane's floor instead (ownRaise says so). */}
          {ownRaise && hi - lo < 0.005 && r.be < hi ? null : hi - lo < 0.005 ? <span class="muted small">{FIXES.noBidPays(r.be.toFixed(2), hi.toFixed(2))}</span> : <Fig k="board.bid" label={LOAD.bidButton("")} ctx={{ ...fx, fd: bid ?? undefined }}><span class="muted small">{LOAD.range(rail.lo.toFixed(2), hi.toFixed(2))}</span></Fig>}
        </div>
          {miss ? <p class="small warn bidodds">{bidMissLine(w, l, miss, truckNo(truck.id), !r.block && crewed(truck))}</p> : !bidGone ? <p class="small bidodds">{oddsLine}</p> : null}
        </div>
        <div class={cls("bidgo", mainBook ? "book" : "bid", shutsFirst && "alone")}>
          {mainBook ? bookButton : null}
          {/* Page batch P20, item 10 (the player's change 9): the bid asks first, in the confirm row (sitsui.ts handBidTap), at
              the rate the field holds; the row's action is the one tap's (page batch P28, item 1: the row itself says what it does to days off). */}
          {shutsFirst ? null : (
            <TwoTap key="bid" t={truck} x={handBidTap(w, l, truck, liveBid ?? 0, "sheet")} go={() => void placeBid()}>
              {(tap) => (
                <Btn
                  primary={!mainBook && !underBook && profitNotRed(bidProfit)}
                  danger={!mainBook && !profitNotRed(bidProfit)}
                  sm={mainBook}
                  class={mainBook ? "bidother" : "bidmain"}
                  disabled={bidGone || liveBid === null || floorWhy !== null}
                  help="sheet.bid"
                  act="place_bid"
                  shut={r.block && !r.files ? blockLine(r.block) : bidOut ? PENDING.bidReach(Math.floor(handMi)) : liveBid === null ? (bidWhy ?? PENDING.bidEmpty) : floorWhy}
                  // Batch M1: pressed while the field is being typed in, the field keeps its focus, so a phone's keyboard doesn't
                  // close and drop the pinned row under the finger before the tap ends (rule 4.4); the typed figure is the bid.
                  onPointerDown={(ev) => {
                    if ((document.activeElement as HTMLElement | null)?.classList.contains("bidinput")) ev.preventDefault();
                  }}
                  onClick={tap}
                >
                  {liveBid === null ? PENDING.bidChipEmpty : mainBook ? BIDRAIL.bidSmall(liveBid.toFixed(2)) : bidHere ? BIDRAIL.change(liveBid.toFixed(2), signed(bidProfit)) : bidHeld >= 0.5 ? BIDRAIL.bidCash(liveBid.toFixed(2), signed(bidProfit), chipCash(bidProfit - bidHeld + r.draw)) : BIDRAIL.bid(liveBid.toFixed(2), signed(bidProfit))}
                </Btn>
              )}
            </TwoTap>
          )}
          {mainBook ? null : bookButton}
          {bidHere ? (
            <Btn ghost sm class="bidother" onClick={() => void withdraw(truck)} help="sheet.withdraw" act="cancel_bid">
              {LOAD.withdraw}
            </Btn>
          ) : null}
        </div>
        {!bidGone && !r.block ? <p class="small muted bidtrade">{tradeLine}</p> : null}
      </div>
    </div>
  );
}

/** One poster's open loads, read-only, while no truck is free to take them (Intel's "Their loads on the board"). */
function PosterLoads({ poster }: { poster: number }): JSX.Element {
  const w = S.game!.w;
  const name = w.companies[poster - 1]?.name ?? "";
  const loads = [...w.loads.values()].filter((l) => l.status === "open" && posterOf(l) === poster).sort((a, b) => a.id - b.id);
  const place = (i: number) => w.net.places[i]!.name;
  return (
    <div class="stack">
      <PosterChip name={name} />
      {loads.map((l) => (
        <p key={l.id} class="small">
          {BOARD.line1(place(l.originPlace), place(l.destPlace), grouped(Math.round(l.miles)))} · {rateShown(l, loadFor(w, S.game!.carrier, l).bookNow)}/mi
        </p>
      ))}
    </div>
  );
}

/** The board's filter to one poster: "Posted by {name}" and a ✕ that shows every load again. */
function PosterChip({ name }: { name: string }): JSX.Element {
  return (
    <div class="row">
      <span class="chip">{BOARD.fromPoster(name)}</span>
      <Btn
        sm
        label={BOARD.showEvery}
        help="board.showEvery"
        onClick={() => {
          S.boardPoster = null;
          bumpData();
        }}
      >
        ✕
      </Btn>
    </div>
  );
}
