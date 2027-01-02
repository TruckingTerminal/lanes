import type { JSX } from "preact";
import { marketLine } from "../../hubcard.js";
import { ratioLeans } from "../../localfreight.js";
import { useEffect, useRef, useState } from "preact/hooks";
import { crewed, dispatchProfile, hubOpen, expectedReloadDeadheadMi, isLocal, operatingTrucks, localOnly, handReachMi, MANUAL_BID_MAX_DEADHEAD_MI, ownerDrawFd, emptyMiles, placeToll, VETTING_NAMES, windowsOn, type Load, type Truck } from "@lanes/engine";
import { COMMODITIES } from "@lanes/data";
import { allInRate, bidCeiling, bidFloorOf, bidFloorWhy, bidLossFd, bidFiles, bidRange, newBrokerLine, typedRate, blockReason, chipPair, clampToCeiling, clearsNear, leaseHold, loadFor, overCeiling, overCeilingWords, profitOver, rateShown, suggestBid } from "../../board.js";
import { ANSWER } from "../../copy.js";
import { DESK } from "../../copy-broker.js";
import { ownRaiseLine } from "../../brokerdesk.js";
import { BOARD, LOAD, ROUND } from "../../copy.js";
import { DockWarning, ProfitChip } from "../ProfitChip.js";
import { trueBreakEven } from "../../breakeven.js";
import { cls, fd, fdFull, hhmm, pct, profitNotRed, roundsToZero, shortDate, TRAILER_CODE, TRAILER_NAME } from "../../format.js";
import { nextRoundLabel, openLoadsAt, reloadClass, reloadLabel, SeasonNote, seasonSwing, statusText } from "../../logic.js";
import { act, bumpData, me, myTrucks, S, selectTruck, toast, truckNo, useData } from "../../state.js";
import { PENDING } from "../../copy-pending.js";
import { WINDOWS } from "../../copy-windows.js";
import { FIXES } from "../../copy-fixes.js";
import { type BidMiss, bidMissFor, bidMissLine, bookBar, reachChip, reachFor, windowLine } from "../../windowsui.js";
import { truckNumber } from "../../trucknos.js";
import { cityName, partShort, placeLabel, searchNames } from "../../placewords.js";
import { Btn, Card, Kv, Num, Panel } from "../bits.js";
import { help } from "../../helplines.js";
import { haulOf } from "../../haulwords.js";
import { HaulMark } from "../HaulMark.js";
import { Portrait } from "../Loop.js";
import { handBidTap, nextBookTap } from "../../sitsui.js";
import { TwoTap } from "../SitsUI.js";
import { BidsPro } from "../pro/BidsPro.js";

/**
 * The load board as a table, laid out like DAT One (the laptop's "Table" toggle on the board, ui/panels/Board.tsx):
 * a search bar, a dense sortable results table, and a row that opens into the load's Trip, Rate and Company detail.
 */

type SortKey = "rate" | "permi" | "age" | "trip" | "dh" | "pickup";

interface Row {
  l: Load;
  dh: number;
  be: number;
  /** Why no bid can win it at the next round (windowsui.ts bidMissFor); null when one can. */
  miss: BidMiss | null;
  suggest: number | null;
  /** Profit at the suggested bid; null with no suggestion. */
  profit: number | null;
  profitBook: number;
  reloadMi: number;
  tolls: number;
  highway: number;
  hours: number;
  total: number;
  ageH: number;
  block: string | null;
  /** A bid by hand is filed for the locals-first hold's opening round (board.ts bidFiles). */
  files: boolean;
}

export function LoadsTable(): JSX.Element {
  useData();
  const g = S.game!;
  const w = g.w;
  const trucks = myTrucks();
  const idle = trucks.filter((t) => t.status === "idle");
  const truck = trucks.find((t) => t.id === S.selTruck && t.status === "idle") ?? idle[0];
  const [sort, setSort] = useState<SortKey>("rate");
  const [desc, setDesc] = useState(true);
  const [dest, setDest] = useState("any");
  // Page batch P4, Q3: the filter starts at the truck's reach when that is past the default, until the player sets it.
  const [maxDhSet, setMaxDh] = useState<number | null>(null);
  // Page batch P3, H1: the filter's top, as far as the owner may take a load by hand for this truck (actions.ts handReachMi).
  const handMi = truck ? Math.floor(handReachMi(w, me(), truck)) : MANUAL_BID_MAX_DEADHEAD_MI;
  const maxDh = maxDhSet ?? Math.max(MANUAL_BID_MAX_DEADHEAD_MI, handMi);
  const [query, setQuery] = useState("");
  const sortBy = (k: SortKey) => {
    if (k === sort) setDesc(!desc);
    else {
      setSort(k);
      setDesc(k === "rate" || k === "permi");
    }
  };
  const th = (k: SortKey, label: string, col?: string) => (
    <th class={cls("sortable", sort === k && "sorted", col)} aria-sort={sort === k ? (desc ? "descending" : "ascending") : "none"}>
      {/* A button inside the header cell, so the sort is reached by keyboard too. */}
      <button type="button" class="thsort" onClick={() => sortBy(k)} {...help("table.sort", { arg: label })}>
        {label}
        {sort === k ? (desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );

  const search = (
    <Card>
      <div class="searchbar">
        <div class="field">
          <span class="label">Truck</span>
          <select value={truck?.id ?? ""} {...help("table.truck")} onChange={(ev) => selectTruck(Number((ev.currentTarget as HTMLSelectElement).value))}>
            {trucks.map((t, i) => (
              <option value={t.id} key={t.id} disabled={t.status !== "idle"}>
                Truck {truckNo(t.id)} · {TRAILER_NAME[t.trailer]}
                {t.status === "idle" ? "" : ` · ${statusText(t)}`}
              </option>
            ))}
          </select>
        </div>
        <div class="field">
          <span class="label">Origin</span>
          <input type="text" readOnly {...help("table.origin")} value={truck ? placeLabel(w.net, truck.place) : "—"} />
        </div>
        <div class="field">
          <span class="label">Empty miles, max</span>
          <input type="number" min="0" max={handMi} value={maxDh} {...help("table.maxEmpty")} onInput={(ev) => setMaxDh(Math.max(0, Math.min(handMi, Number((ev.currentTarget as HTMLInputElement).value) || 0)))} />
        </div>
        <div class="field">
          <span class="label">Destination</span>
          <select value={dest} {...help("table.dest")} onChange={(ev) => setDest((ev.currentTarget as HTMLSelectElement).value)}>
            <option value="any">Anywhere</option>
            {/* Page batch P85a, item 13: no load goes to a city the open map hasn't opened (openMap.ts openDestWeights,
                closedHubRefusal), so the filter leaves one out, unless it is the one picked. */}
            {w.net.hubs.filter((h, i) => hubOpen(w, i) || h.id === dest).map((h) => (
              <option value={h.id} key={h.id}>
                {h.name} ({h.id}) market
              </option>
            ))}
          </select>
        </div>
        <div class="field">
          <span class="label">Equipment</span>
          <input type="text" readOnly value={truck ? TRAILER_NAME[truck.trailer] : "—"} {...help("table.equip")} />
        </div>
        <div class="field">
          <span class="label">Commodity or place</span>
          <input type="text" placeholder="e.g. produce, Tulsa" value={query} {...help("table.query")} onInput={(ev) => setQuery((ev.currentTarget as HTMLInputElement).value)} />
        </div>
      </div>
    </Card>
  );

  if (!truck) {
    return (
      <Panel title="Load board" screen="loads">
        {search}
        <p class="muted">You don't have any idle trucks right now. Loads show up here when a truck is free at a hub.</p>
        {S.selHub !== null ? <HubLoadsTable hub={S.selHub} /> : null}
        <BidsPro />
      </Panel>
    );
  }

  // The board's arithmetic (breakeven.ts, board.ts), so this table and the cards never disagree (market truth).
  const prof = dispatchProfile(w, me(), operatingTrucks(w, me().id));
  const pending = w.manualBids.get(truck.id);
  const sent = g.kind === "live" ? g.pending().find((r) => r.a.type === "place_bid" && r.a.truckId === truck.id) : undefined;
  const q = query.trim().toLowerCase();
  const rows: Row[] = [];
  const missOf = bidMissFor(w, me(), truck);
  for (const x of w.loads.values()) {
    const l = loadFor(w, me(), x);
    if (l.status !== "open" || l.equipment !== truck.trailer || l.brokerId === me().id) continue;
    if (l.tenderedTo !== 0 && l.tenderedTo !== me().id) continue; // someone else's contract tender
    if (l.hold) continue; // page batch P6, C3: held for a brokerage's answer, not on the board yet
    const dh = emptyMiles(w, me(), truck.place, l.originPlace);
    if (dh > maxDh) continue;
    if (dest !== "any" && w.net.hubs[l.dest]!.id !== dest) continue;
    const op = w.net.places[l.originPlace]!;
    const dp = w.net.places[l.destPlace]!;
    const k = COMMODITIES[l.commodity]!;
    if (q && ![k.name, ...searchNames(w.net, l.originPlace), op.state, ...searchNames(w.net, l.destPlace), dp.state].some((s) => s.toLowerCase().includes(q))) continue;
    const reloadMi = expectedReloadDeadheadMi(w, l.dest, l.equipment, prof.foresightDays); // as the sheet's (board.ts): one figure
    const lane = w.net.lanes[l.laneId]!;
    const tolls = placeToll(w, truck.place, l.originPlace) + l.routeTollFd;
    const be = trueBreakEven(w, truck, l, dh, placeToll(w, truck.place, l.originPlace), prof.foresightDays, prof.reloadWeight);
    const miss = missOf(l);
    const suggest = miss ? null : suggestBid(w, l, be);
    // The board's one reason (R22), the same words as the cards; client batch W: canMake's, once windows are on.
    const reach = reachFor(w, truck, l);
    // Client batch X: a truck holding its next load takes none (fail 3); canMake's reason before H or C (fail 13).
    const block = (truck.nextLoadId !== undefined ? bookBar(w, truck, truckNumber(w, truck))?.line : null) ?? blockReason(w, me(), truck, l, reach ? reachChip(w, l, reach, truckNumber(w, truck)) : null);
    rows.push({ l, dh, be, miss, suggest, profit: suggest === null ? null : profitOver(w, truck, suggest, be, l.miles, l), profitBook: profitOver(w, truck, l.bookNow, be, l.miles, l), reloadMi, tolls, highway: lane.highwayShare, hours: l.routeHours, total: l.bookNow * l.miles, ageH: l.roundsUnfilled * 12, block, files: bidFiles(w, me(), truck, l) });
  }
  const key = (r: Row): number => (sort === "rate" ? r.total : sort === "permi" ? r.l.bookNow : sort === "age" ? r.ageH : sort === "trip" ? r.l.miles : sort === "dh" ? r.dh : (r.l.latestPickupT ?? r.l.appointmentT));
  rows.sort((a, b) => (desc ? key(b) - key(a) : key(a) - key(b)));
  const shown = rows.slice(0, 60);

  return (
    <Panel title="Load board" screen="loads" right={pending ? <Btn act="cancel_bid" sm help="table.withdraw" onClick={() => act({ type: "cancel_bid", truckId: truck.id }, "Bid withdrawn")}>Withdraw bid {pending.rate.toFixed(2)}/mi</Btn> : null}>
      {search}
      <div class="results-head">
        <b>{rows.length} results</b>
        <span class="muted">
          {TRAILER_NAME[truck.trailer]} loads within {maxDh} mi of {w.net.places[truck.place]!.name} · bids clear at {nextRoundLabel()}
        </span>
        {sent && sent.a.type === "place_bid" ? (
          <span class="warn">
            Your {sent.a.rate.toFixed(2)}/mi bid will be in at {hhmm(sent.at)}.
          </span>
        ) : null}
        {pending ? <span class="good">Bid in: {pending.rate.toFixed(2)}/mi</span> : null}
      </div>
      {shown.length ? (
        <table class="loads-table">
          <thead>
            <tr>
              {th("age", "Age", "c-age")}
              {th("rate", "Rate")}
              {th("trip", "Trip", "c-trip")}
              <th>Lane</th>
              {th("dh", "Empty")}
              {/* Client batch W: Ready, Pick up by and Deliver by once windows are on. */}
              {windowsOn(w) ? <th class="c-ready">{WINDOWS.colReady}</th> : null}
              {th("pickup", windowsOn(w) ? WINDOWS.colPickupBy : "Deliver by")}
              {windowsOn(w) ? <th>{WINDOWS.colDeliverBy}</th> : null}
              <th class="c-eq">Eq</th>
              <th class="c-load">Load</th>
              <th>Profit</th>
              <th class="c-co">Company</th>
              <th class="c-score">Score</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <LoadRow key={r.l.id} r={r} truck={truck} mine={pending?.loadId === r.l.id} pendingRate={pending?.rate} />
            ))}
          </tbody>
        </table>
      ) : (
        <p class="muted">
          No {TRAILER_NAME[truck.trailer].toLowerCase()} loads within {maxDh} miles match your search right now. Widen the search, send the truck to a busier hub, or wait for the next round.
        </p>
      )}
      {/* board.refuseOverCeiling (live): a bid over the ceiling is refused, so the line follows the switch (client batch 4). */}
      <p class="muted small">{w.cfg.board.refuseOverCeiling ? PENDING.tableHowRefused : "Book now, and the load is yours right away. Or place a bid and wait for the round. The poster takes the best bid under its ceiling, based on price, on-time record and empty miles. A bid above the ceiling wins only if nobody bid under it. You get one bid per truck per round, and yours replaces your dispatcher's."}</p>
      <BidsPro />
    </Panel>
  );
}

/** Page batch P85a, item 11: a hot load's mark, with its help line, wherever a load is shown (the table, a card, the sheet). */
export function HotMark(): JSX.Element {
  return (
    <span class="hotmark" {...help("board.hot")}>
      {LOAD.hot}
    </span>
  );
}

function poster(l: Load): { name: string; kind: string; rep: number | null; onTime: string } {
  const w = S.game!.w;
  const c = l.brokerId !== null ? w.companies[l.brokerId - 1] : l.shipperId !== null ? w.companies[l.shipperId - 1] : null;
  if (!c) return { name: "Shipper", kind: "Shipper", rep: null, onTime: "—" };
  return { name: c.name, kind: l.brokerId !== null ? (newBrokerLine(w, c) ?? "Broker") : "Player shipper", rep: c.reputation, onTime: c.delivered ? pct(c.onTime / c.delivered) : "—" };
}

/** Under a lane's end in the table: which part of the city it is in, for a section of a city; nothing for any other place. */
function SectionUnder({ p }: { p: number }): JSX.Element | null {
  const part = partShort(S.game!.w.net, p);
  return part ? <span class="lane muted">{part}</span> : null;
}

function LoadRow({ r, truck, mine, pendingRate }: { r: Row; truck: Truck; mine: boolean; pendingRate: number | undefined }): JSX.Element {
  const w = S.game!.w;
  const { l } = r;
  const op = w.net.places[l.originPlace]!;
  const dp = w.net.places[l.destPlace]!;
  const k = COMMODITIES[l.commodity]!;
  const p = poster(l);
  const open = S.openLoad === l.id;
  const toggle = () => {
    S.openLoad = open ? null : l.id;
    bumpData();
  };
  return (
    <>
      <tr class={cls("clickable", open && "open", mine && "you")} onClick={toggle}>
        <td class="num c-age">{r.ageH === 0 ? "new" : `${r.ageH}h`}</td>
        <td>
          <div class="rate-big">{fdFull(r.total)} FD</div>
          {/* Client batch 7: each rate holds together, so the cell wraps at most once, between them. */}
          <div class="num muted">
            {BOARD.rpms(rateShown(l, l.bookNow), allInRate(r.total, l.miles, r.dh))
              .split(" · ")
              .map((part, i) => (
                <span key={i} class="nobreak">
                  {i ? " · " : ""}
                  {part}
                </span>
              ))}
          </div>
        </td>
        <td class="num c-trip">{l.miles}</td>
        <td>
          {/* The row opens by its lane too, as a button, so a keyboard reaches it; a tap anywhere on the row still does. */}
          <button
            type="button"
            class="rowopen"
            aria-expanded={open}
            onClick={(ev) => {
              ev.stopPropagation();
              toggle();
            }}
            {...help("table.row")}
          >
            {/* The lane's line never wraps: a section of a city goes by its city there, its own name on a line under it. */}
            <span class="lane">
              ● {cityName(w.net, l.originPlace)}, {op.state}
            </span>
            <SectionUnder p={l.originPlace} />
            <span class="lane">
              ○ {cityName(w.net, l.destPlace)}, {dp.state}
            </span>
            <SectionUnder p={l.destPlace} />
          </button>
        </td>
        <td class="num">{r.dh}</td>
        {(() => {
          const win = windowLine(w, l);
          return win ? (
            <>
              <td class="num c-ready">{win.ready}</td>
              <td class="num">{win.pickupBy}</td>
              <td class="num">{win.deliverBy}</td>
            </>
          ) : (
            <td class="num">
              {shortDate(Math.floor(l.appointmentT / 1440))} {hhmm(l.appointmentT)}
            </td>
          );
        })()}
        <td class="num c-eq">{TRAILER_CODE[l.equipment]}</td>
        <td class="c-load">
          <div>{k.name}</div>
          <div class="muted small">
            {fd(l.cargoValue)} FD cargo
            {l.hot > 0 ? (
              <>
                {" · "}
                <HotMark />
              </>
            ) : null}
            {/* Page batch P91: the load's Headhaul or Backhaul mark, small, as the board's row foot draws it (none on a row it greys). */}
            {!r.block && haulOf(w, l) !== null ? (
              <>
                {" · "}
                <HaulMark w={w} l={l} compact />
              </>
            ) : null}
          </div>
          {localOnly(w, l) ? <div class={cls("small", isLocal(w, me(), l.origin) ? "good" : "warn")}>local shippers first this round</div> : null}
          {l.tenderedTo === me().id ? <div class="small good">your contract tender · {(w.contracts.find((x) => x.id === l.contractId)?.ratePerMile ?? 0).toFixed(2)}/mi · accept by {hhmm(l.tenderUntil)}</div> : null}
        </td>
        <td>{r.block ? <span class="chip muted">{r.block}</span> : <ProfitChip p={chipPair(w, truck, r.profitBook, r.total, ownerDrawFd(w, truck, r.l.miles + r.dh))} />}</td>
        <td class="c-co">
          <div class="row" style={{ flexWrap: "nowrap" }}>
            <Portrait who={l.brokerId !== null ? "broker" : "dockworker"} sm />
            <div>
              <div class="accent">{p.name}</div>
              <div class="muted small">
                {p.kind} · {VETTING_NAMES[l.vet].toLowerCase()} vetting
              </div>
            </div>
          </div>
        </td>
        <td class="c-score">
          <div class="num">{p.rep !== null ? pct(p.rep) : "—"}</div>
          <div class="muted small">{p.onTime} on time</div>
        </td>
      </tr>
      {open ? (
        <tr class="open">
          <td colSpan={windowsOn(w) ? 13 : 11}>
            <LoadDetail r={r} truck={truck} mine={mine} pendingRate={pendingRate} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

function LoadDetail({ r, truck, mine, pendingRate }: { r: Row; truck: Truck; mine: boolean; pendingRate: number | undefined }): JSX.Element {
  const w = S.game!.w;
  const { l } = r;
  const win = windowLine(w, l, true); // L6: the row's own window times, dated as the sheet's are
  const op = w.net.places[l.originPlace]!;
  const dp = w.net.places[l.destPlace]!;
  const o = w.net.hubs[l.origin]!;
  const d = w.net.hubs[l.dest]!;
  const k = COMMODITIES[l.commodity]!;
  const p = poster(l);
  // Client batch 8a item 46: a truck with no driver can't book (said under the button, never refused after the tap).
  const noDriver = !crewed(truck);
  const off = Boolean(r.block) || noDriver;
  // Why Book now and the bid are shut, in the words the row's note gives.
  const ownCant = r.block === DESK.ownBlocked ? ownRaiseLine(w, me(), l) : null;
  const blocked = r.block ? (ownCant ?? `You can't take it yet: ${r.block}.`) : null;
  const offWhy = blocked ? blocked : noDriver ? PENDING.bookNeedsDriver : null;
  // leverage.localHoldHandBids: Book now stays shut through the hold; a bid is filed for its opening round.
  // Nor is a bid that can't win at the round taken: why, under the buttons.
  const missLine = r.miss && (!off || r.files) ? bidMissLine(w, l, r.miss, truckNumber(w, truck), !off) : null;
  const bidOff = (off && !r.files) || missLine !== null;
  const bidWhy = missLine ?? offWhy;
  const bidId = `bid-${l.id}`;
  // Page batch P21: the typed figure, read as placeBid reads it, for the bid's confirm row (sitsui.ts handBidTap).
  const [typed, setTyped] = useState(mine && pendingRate !== undefined ? pendingRate.toFixed(2) : r.suggest !== null ? r.suggest.toFixed(2) : "");
  const read = typedRate(typed);
  const askRate = read.kind === "rate" && !overCeiling(l, clampToCeiling(l, read.rate)) ? clampToCeiling(l, read.rate) : null;
  const placeBid = () => {
    // Client batch 7: a typed bid within a cent above the shown ceiling is the shown ceiling (board.ts clampToCeiling).
    // Client batch 8b item 10: something other than a rate is said; an empty field places nothing (pass 2b).
    const read = typedRate((document.getElementById(bidId) as HTMLInputElement).value);
    if (read.kind === "bad") return toast(PENDING.bidNotARate, true);
    if (read.kind === "empty") return toast(PENDING.bidEmpty, true);
    const rate = clampToCeiling(l, read.rate);
    // Client batch 8a item 4: more than a cent over the shown ceiling is refused in words, and nothing is placed.
    if (overCeiling(l, rate)) return toast(overCeilingWords(w, me(), l), true);
    // Page batch P30, item 5: under the engine's floor, its own words, and nothing is placed.
    const under = bidFloorWhy(w, me(), l, rate);
    if (under) return toast(under, true);
    // Client batch 8a item 61: a bid under break-even goes in, with the loss said.
    // Page batch P7, item 8: the loss is the bid's profit at the rate (board.ts bidLossFd), as the sheet's bid button gives it.
    const loss = rate < r.be - 0.005 ? ` ${PENDING.bidUnderBreakEven(fdFull(bidLossFd(w, truck, rate, r.be, l)))}` : "";
    act({ type: "place_bid", truckId: truck.id, loadId: l.id, rate }, `You bid ${rate.toFixed(2)}/mi. It clears at ${nextRoundLabel()}.${loss}`);
    // A hand bid from the table is a hand bid too: the round's result card (main.tsx, the lostBid and won events and the
    // load leaving the board) reads this record (the trucker's laptop bid lost with no word).
    S.handBids.set(l.id, { rate, be: r.be, truckId: truck.id, from: op.name, to: dp.name, ...(r.files ? { filed: true } : {}), ...(windowsOn(w) && l.latestPickupT !== undefined ? { closes: l.latestPickupT } : {}) });
  };
  // Client batch 6 (QA, laptop at 1024×768): the actions sat at the foot of the third column, the bid field about 164 px
  // below the window. They lead now, one row under the heading, and the opened row brings them into view if it must.
  const acts = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = acts.current;
    if (el && typeof el.scrollIntoView === "function") requestAnimationFrame(() => el.scrollIntoView({ block: "nearest" }));
  }, [l.id]);
  return (
    <div class="stack">
      {off ? null : <DockWarning w={w} t={truck} l={l} dh={r.dh} />}
      <div class="results-head">
        <b>
          {op.name}, {op.state} <span class="accent">→</span> {dp.name}, {dp.state}
        </b>
        <span class="muted">{l.miles} mi</span>
        {ownCant ? <span class="bad">{ownCant}</span> : r.block ? <span class="bad">You can't take it yet: {r.block}.</span> : noDriver ? <span class="bad">{PENDING.bookNeedsDriver}</span> : null}
      </div>
      <div class="row loadacts" ref={acts}>
        {/* Page batch P12, item 1: Book now takes P9's second tap, the load sheet's row from the same builder (sitsui.ts
            nextBookTap) with this row's figures; the row's action is the one tap's. Shut, it opens no row. Bid was one tap
            (page batch P21: it asks first, below).
            Page batch P13, item 1: with the hold and the block, as the board's row has them, so a red row gives the sheet's cash. */}
        <TwoTap t={truck} x={nextBookTap(w, { l, dh: r.dh, profitBook: r.profitBook, draw: ownerDrawFd(w, truck, l.miles + r.dh), heldBook: leaseHold(w, truck, l.bookNow * l.miles), block: r.block }, truck, "table")} go={() => act({ type: "book_load", truckId: truck.id, loadId: l.id }, ROUND.toastBooked)}>
          {(tap) => (
            <Btn act="book_load" primary disabled={off} onClick={tap} help="sheet.book" shut={offWhy}>
              Book now · {rateShown(l, l.bookNow)}
            </Btn>
          )}
        </TwoTap>
        <input type="number" id={bidId} step="0.01" min={bidFloorOf(w, me(), l) > 0 ? bidFloorOf(w, me(), l).toFixed(2) : "0.5"} max={bidCeiling(l).toFixed(2)} defaultValue={typed} onInput={(ev) => setTyped((ev.currentTarget as HTMLInputElement).value)} aria-label="Your bid per mile" disabled={bidOff} {...help("sheet.bidField", { shut: bidOff ? bidWhy : null })} />
        {/* Page batch P21: the bid asks first, in the confirm row the card's and the sheet's bids give (sitsui.ts handBidTap),
            at the typed rate; the row's action is the one tap's (page batch P28, item 1: the row itself says what it does to days off). A figure that is not a rate, or is
            over the ceiling, goes straight to placeBid, which says why nothing is placed. */}
        <TwoTap t={truck} x={handBidTap(w, l, truck, askRate ?? 0, "table")} go={() => placeBid()}>
          {(tap) => (
            <Btn on={mine} disabled={bidOff} help="table.bid" act="place_bid" shut={bidOff ? bidWhy : null} onClick={(ev: MouseEvent) => (askRate === null ? placeBid() : tap(ev))}>
              {mine ? "Change bid" : "Bid"}
            </Btn>
          )}
        </TwoTap>
      </div>
      {missLine ? <p class="small warn">{missLine}</p> : null}
      <div class="detail">
        <div>
          <h4>Trip</h4>
          <div class="timeline">
            <div>
              <b>
                {op.name}, {op.state}
              </b>{" "}
              <span class="muted">({r.dh} mi empty first)</span>
            </div>
            {/* The red team's sprint pass (L6): under windows, the row's own times (ready, pick up by, "Deliver by"), as the board's
                sheet says them; the appointment isn't a deadline. Off, as before. */}
            <div class="muted small">{win ? `${WINDOWS.ready} ${win.ready} · ${WINDOWS.pickupBy.toLowerCase()} ${win.pickupBy}` : "pick up now"} · {o.id} market</div>
            <div>
              <b>
                {dp.name}, {dp.state}
              </b>
            </div>
            <div class="muted small">
              {win ? `${WINDOWS.deliverBy} ${win.deliverBy}` : `deliver by ${shortDate(Math.floor(l.appointmentT / 1440))} ${hhmm(l.appointmentT)}`} · {d.id} market
            </div>
          </div>
          <Kv
            rows={[
              ["Equipment", TRAILER_NAME[l.equipment]],
              ["Commodity", <>{k.name}{k.spoilHours !== null ? <span class="warn"> · {windowsOn(w) && w.cfg.windows.spoilAfterDeadline ? WINDOWS.spoilsAfterDeadline(k.spoilHours) : `spoils ${k.spoilHours} h after`}</span> : null}</>],
              ["Cargo value", <><Num>{fd(l.cargoValue)} FD</Num>{l.hot > 0 ? <>{" · "}<HotMark /></> : null}</>],
              ["Driving", <>{r.hours.toFixed(1)} h{r.highway >= 0.05 ? <span class="warn"> · {pct(r.highway)} two-lane</span> : " · interstate"}</>],
              ["Tolls", r.tolls > 0 ? <span class="warn">{fd(r.tolls)} FD</span> : "none"],
              // Client batch 8b item 5: the sheet's name for the place (it read "Reload at ABE" here, Allentown there).
              [LOAD.reloadAt(d.name), <><span class={reloadClass(l.dest, l.equipment)}>{reloadLabel(l.dest, l.equipment)}</span> · about {Math.round(r.reloadMi)} mi empty to the next load{haulOf(w, l) !== null ? <>{" · "}<HaulMark w={w} l={l} /></> : null}</>],
              // Page batch P11, item 5: the market beside the reload, each with its own number (marketLine).
              marketLine(w, l),
              ["Season", Math.abs(seasonSwing(l.origin, l.equipment)) < 0.05 ? "normal" : <SeasonNote hub={l.origin} eq={l.equipment} />],
            ]}
          />
        </div>
        <div>
          <h4>Rate</h4>
          <Kv
            rows={[
              ["Book now", <span class="rate-big">{fdFull(r.total)} FD</span>],
              ["Rate / mile", <Num>{rateShown(l, l.bookNow)}</Num>],
              ["Your break-even", <Num>{r.be.toFixed(2)}/mi</Num>],
              // Page batch P9, item 7: a profit that rounds to 0 reads "0" and is not drawn red.
              ["Profit at book-now", <Num class={profitNotRed(r.profitBook) ? "good" : "bad"}>{roundsToZero(r.profitBook) ? "0" : fd(r.profitBook)} FD</Num>],
              ["Raised", l.roundsUnfilled > 0 ? <span class="warn">{l.roundsUnfilled} round{l.roundsUnfilled > 1 ? "s" : ""} running</span> : "not yet"],
            ]}
          />
          <h4 style={{ marginTop: "10px" }}>Market rates</h4>
          <Kv
            rows={[
              ["Usually clears near", <Num>{rateShown(l, clearsNear(w, l))}/mi</Num>],
              ["Ceiling", <Num>{bidCeiling(l).toFixed(2)}/mi</Num>],
              // QA's 0.25.2 replay: as the sheet does (Board.tsx), no one-cent range when the break-even is at or over the ceiling.
              ["Bid range", ((lo: number, hi: number) => (hi - lo < 0.005 && r.be < hi && ownRaiseLine(w, me(), l) ? <Num>{hi.toFixed(2)}/mi</Num> : hi - lo < 0.005 ? <span class="muted small">{FIXES.noBidPays(r.be.toFixed(2), hi.toFixed(2))}</span> : <Num>{lo.toFixed(2)} – {hi.toFixed(2)}</Num>))(...bidRange(w, l, r.be, me()))],
              ["Profit at your bid", r.profit === null ? PENDING.bidBookBetter : <Num class={r.profit > 0 ? "good" : "bad"}>{fd(r.profit)} FD</Num>],
            ]}
          />
          <p class="muted small">{w.cfg.board.refuseOverCeiling ? PENDING.ceilingRefused : "A bid above the ceiling wins only if nobody bids under it."}</p>
        </div>
        <div>
          <h4>Company</h4>
          <Kv
            rows={[
              ["Poster", <span class="accent">{p.name}</span>],
              ["Type", p.kind],
              ["Reputation", p.rep !== null ? <Num>{pct(p.rep)}</Num> : "—"],
              ["On time", p.onTime],
              ["Requires", `${VETTING_NAMES[l.vet]} vetting`],
              ["Load", `#${l.id}${l.brokerId !== null ? " · brokered" : ""}${l.shipperId !== null ? " · player shipper" : ""}`],
              ...(localOnly(w, l) ? ([["Local first", <span class={isLocal(w, me(), l.origin) ? "good" : "warn"}>{isLocal(w, me(), l.origin) ? "you count as local" : "held for local carriers this round"}</span>]] as [string, JSX.Element][]) : []),
              ...(l.tenderedTo === me().id ? ([["Your tender", <span class="good">{(w.contracts.find((x) => x.id === l.contractId)?.ratePerMile ?? 0).toFixed(2)}/mi · accept by {hhmm(l.tenderUntil)}</span>]] as [string, JSX.Element][]) : []),
            ]}
          />
        </div>
      </div>
    </div>
  );
}

export function HubLoadsTable({ hub }: { hub: number }): JSX.Element {
  const w = S.game!.w;
  const h = w.net.hubs[hub]!;
  const all = openLoadsAt(hub);
  const loads = all.map((l) => loadFor(w, S.game!.carrier, l)).sort((a, b) => b.ceiling - a.ceiling).slice(0, 12);
  return (
    <Card title={`${h.name} (${h.id})`}>
      <p class="muted">
        Load-to-truck ratio {w.lastRatio[hub]!.toFixed(2)} · {all.length} open loads
      </p>
      {ratioLeans(w.cfg) ? <p class="muted small">{ratioLeans(w.cfg)}</p> : null}
      <table>
        <thead>
          <tr>
            <th>To</th>
            <th>Equip</th>
            <th>Miles</th>
            <th>Book now</th>
            <th>Max</th>
          </tr>
        </thead>
        <tbody>
          {loads.map((l) => (
            <tr key={l.id}>
              <td>{w.net.hubs[l.dest]!.id}</td>
              <td>{TRAILER_NAME[l.equipment]}</td>
              <td class="num c-trip">{l.miles}</td>
              <td class="num">{rateShown(l, l.bookNow)}</td>
              <td class="num">{bidCeiling(l).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
