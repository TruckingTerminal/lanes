import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { EQUIPMENT, type World } from "@lanes/engine";
import { PRO } from "../../copy-pro.js";
import { cls, hhmm, pct, TRAILER_NAME, weekdayDate } from "../../format.js";
import { help } from "../../helplines.js";
import { bidRounds, PRICE_BANDS, recordReach, SPANS, winRates, type BidLine, type WinCount } from "../../pro/readers.js";
import { recorderOf } from "../../pro/recorder.js";
import { S } from "../../state.js";
import { truckNumber } from "../../trucknos.js";
import { Btn } from "../bits.js";
import { Fig } from "../Explain.js";
import { ProFold } from "./ProFold.js";
import { Reach } from "./Reach.js";
import { proCompany } from "./route.js";

/** The bids on one page of the list, and the lanes the win rates name. */
export const BIDS_PAGE = 30;
export const WIN_LANES = 10;

/** "Your bids", at the foot of the board and of its table: the rounds that are over, and how often the bids won. */
export function BidsPro(): JSX.Element {
  return <ProFold k="bids" title={PRO.bidsTitle} locked={PRO.lockedBids} body={() => <Bids />} />;
}

const laneName = (w: World, o: number, d: number): string => (o < 0 || d < 0 ? PRO.laneUnknown : PRO.lane(w.net.hubs[o]!.name, w.net.hubs[d]!.name));

/** What came of a bid, in words. */
export function bidEndLine(x: BidLine, nameOf: (id: number, head: boolean) => string): string {
  const e = x.end;
  if (e.kind === "won") return PRO.bidWon;
  if (e.kind === "nobody") return x.wonOther ? PRO.nobodyBusy : PRO.nobody;
  const at = e.rate.toFixed(2);
  if (e.kind === "mine") return PRO.lostMine(at);
  if (x.wonOther) return PRO.lostBusy(nameOf(e.winner, true), at);
  const who = nameOf(e.winner, false);
  return e.why === "rate" ? PRO.lostRate(who, at) : e.why === "same" ? PRO.lostSame(who) : e.why === "record" ? PRO.lostRecord(who, at) : e.why === "nearer" ? PRO.lostNearer(who, at) : e.why === "home" ? PRO.lostHome(who, at) : PRO.lostNoWhy(who, at);
}

function Bids(): JSX.Element {
  const [page, setPage] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const was = useRef(page);
  // The next page is read from its top.
  useEffect(() => {
    if (was.current !== page) list.current?.scrollIntoView?.({ block: "start" });
    was.current = page;
  }, [page]);
  const w = S.game!.w;
  const c = proCompany()!;
  const rec = recorderOf(w);
  const own = rec?.own.get(c.id);
  if (!rec || !own || !own.bids.some((d) => d.v.length)) return <p class="small muted">{PRO.bidsNone}</p>;
  const minutesPerDay = w.cfg.time.gameMinutesPerDay;
  const today = Math.floor(w.t / minutesPerDay);
  const longest = Math.max(...SPANS);
  const { rounds, more } = bidRounds(own, c.id, page * BIDS_PAGE, BIDS_PAGE);
  const reach = recordReach(rec, today, longest, minutesPerDay, c.createdDay);
  const nameOf = (id: number, head: boolean): string => w.companies[id - 1]?.name || (head ? PRO.otherCarrierHead : PRO.otherCarrier);
  const noOf = (id: number): number => {
    const t = w.trucks[id - 1];
    return t ? truckNumber(w, t) : id;
  };
  return (
    <>
      <p class="small muted">{PRO.bidsKept}</p>
      {/* On its first day a company has bids here and no day closed yet. */}
      {reach.days > 0 ? <Reach r={reach} span={longest} /> : null}
      <ul class="pro-rounds" ref={list}>
        {rounds.map((r) => {
          const when = `${weekdayDate(r.day)}, ${hhmm(r.min)}`;
          return (
            <li key={`${r.day}-${r.round}`}>
              <div class="pro-roundhead">
                <b class="small">{when}</b>
                <Fig k="pro.round" label={when} helpKey="pro.round">
                  <span class="small">{PRO.roundWon(r.won, r.bids)}</span>
                </Fig>
              </div>
              <ul class="pro-roundbids">
                {r.lines.map((x, i) => (
                  <li key={i}>
                    <p class="small">
                      <b>{laneName(w, x.o, x.d)}</b> <span class="muted">{PRO.bidTruck(noOf(x.truck))}</span>
                    </p>
                    <p class="small">
                      {PRO.bidAt(x.by, x.rate.toFixed(2), x.bookNow === null ? null : x.bookNow.toFixed(2))} {bidEndLine(x, nameOf)}
                    </p>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
      {page > 0 || more ? (
        <div class="row">
          {page > 0 ? (
            <Btn sm class="tap40" help="pro.newer" onClick={() => setPage(page - 1)}>
              {PRO.newer}
            </Btn>
          ) : null}
          {more ? (
            <Btn sm class="tap40" help="pro.older" onClick={() => setPage(page + 1)}>
              {PRO.older}
            </Btn>
          ) : null}
        </div>
      ) : null}
      <Wins today={today} days={reach.days} />
    </>
  );
}

/** How often the bids won over the span picked: over all its days, by lane, and by the bid's share of Book now. `days`: how many the company's record holds. */
function Wins({ today, days }: { today: number; days: number }): JSX.Element {
  const [span, setSpan] = useState<number>(SPANS[0]);
  const w = S.game!.w;
  const me = proCompany()!.id;
  const x = winRates(recorderOf(w)!.own.get(me)!, me, today, span);
  const lanes = [...x.byLane].sort((a, b) => b[1].bids - a[1].bids || b[1].won - a[1].won || (a[0] < b[0] ? -1 : 1)).map(([k, n]) => {
    const [, o, d, e] = /^(-?\d+)-(-?\d+)-(-?\d+)$/.exec(k)!.map(Number) as [number, number, number, number];
    const eq = EQUIPMENT[e];
    return { k: laneName(w, o, d) + (eq ? ` · ${TRAILER_NAME[eq].toLowerCase()}` : ""), n };
  });
  const bands = x.byPrice.map((n, i) => {
    const hi = PRICE_BANDS[i + 1];
    return { k: PRO.band(Math.round(PRICE_BANDS[i]! * 100), hi === undefined ? null : Math.round(hi * 100)), n };
  });
  if (x.noBookNow.bids) bands.push({ k: PRO.bandNone, n: x.noBookNow });
  return (
    <>
      <h4 class="label">{PRO.winHead}</h4>
      <div class="seg rankseg" role="group" aria-label={PRO.winHead}>
        {SPANS.map((n) => (
          <button type="button" key={n} class={cls("segbtn", n === span && "on")} aria-pressed={n === span} {...help("pro.span", { arg: String(n) })} onClick={() => setSpan(n)}>
            {PRO.spanDays(n)}
          </button>
        ))}
      </div>
      {x.all.bids ? (
        <>
          <WinTable rows={[{ k: days < span ? PRO.allDays(days) : PRO.lastDays(span), n: x.all }]} />
          <h4 class="label">{lanes.length > WIN_LANES ? PRO.byLaneMost(WIN_LANES) : PRO.byLane}</h4>
          <WinTable rows={lanes.slice(0, WIN_LANES)} />
          <h4 class="label">{PRO.byPrice}</h4>
          <WinTable rows={bands.filter((b) => b.n.bids)} />
        </>
      ) : (
        <p class="small muted">{PRO.winNone(span)}</p>
      )}
      <p class="small muted">{PRO.winToday}</p>
    </>
  );
}

function WinTable({ rows }: { rows: readonly { k: string; n: WinCount }[] }): JSX.Element {
  return (
    <table class="mini pro-figs pro-wins">
      <tbody>
        {rows.map(({ k, n }) => (
          <tr key={k}>
            <td>{k}</td>
            <td>
              <Fig k="pro.win" label={k} helpKey="pro.win">
                <span class="num">{PRO.winShare(n.won, n.bids, pct(n.share!))}</span>
              </Fig>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
