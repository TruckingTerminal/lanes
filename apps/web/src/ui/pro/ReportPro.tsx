import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { Company } from "@lanes/engine";
import { PRO } from "../../copy-pro.js";
import { cls, fdFull, weekdayDate } from "../../format.js";
import { help, type HelpKey } from "../../helplines.js";
import { moneyAhead } from "../../pro/ahead.js";
import { isAny, lotMatches, lotSearch } from "../../pro/lotwatch.js";
import { deliveredIn, type DeliveredLoad } from "../../pro/readers.js";
import { recorderOf } from "../../pro/recorder.js";
import { dueNext, letterDay, letterOf, letterRead, lettersNow, newestLetter, REPORT, type Letter } from "../../pro/report.js";
import { S, setTab, useData } from "../../state.js";
import { tabLabel } from "../../tabs.js";
import { BackRow } from "../Back.js";
import { Btn, Panel } from "../bits.js";
import { Fig } from "../Explain.js";
import { Julia } from "../Walkthrough.js";
import { Amount } from "./AheadPro.js";
import { letterTime } from "./ReportDoor.js";
import { reportMoves } from "./reportmoves.js";
import { backToReport, closeReport, leaveReport, proCompany, reportLeft, reportOpenedFrom, toSection } from "./route.js";
import { Pages } from "./Spans.js";
import { truckName } from "./truckname.js";
import { Whose } from "./Whose.js";

/**
 * "My regular report", an inner page of Money (Rack.tsx PANELS.money) where the company has Pro: Julia's newest letter, open,
 * and under it the older ones, each opened in its place. What a letter says is worked out here from the record
 * (pro/report.ts); nothing but which letter was last opened is kept. The newest one alone has the bills to come, up to three
 * steps (reportmoves.ts) and the trucks that match the Dealer's kept search; each of their buttons opens a screen, which has
 * the way back here (ReportBack), and sends no order.
 */
export function ReportPage(): JSX.Element {
  useData();
  useEffect(() => () => reportLeft(), []);
  const [page, setPage] = useState(0);
  const w = S.game!.w;
  const c = proCompany()!;
  const last = newestLetter(w, c);
  useEffect(() => letterRead(w, c, last), [c.id, last]);
  const at = reportOpenedFrom();
  const list = lettersNow(w, c);
  const older = list.slice(1);
  const here = Math.min(page, Math.max(0, Math.ceil(older.length / REPORT.page) - 1));
  const next = weekdayDate(letterDay(c, last + 1));
  return (
    <>
      <BackRow key="report" to={at.page ? PRO.name : tabLabel(at.tab, w, S.game!.player)} onBack={closeReport} />
      <div class="pro-report">
        <Panel title={PRO.reportTitle} screen="report">
          <Whose />
          {list.length ? (
            <section class="pro-letter">
              <h3 class="label">{PRO.reportDoor(weekdayDate(letterDay(c, list[0]!)))}</h3>
              <LetterText key={list[0]} c={c} n={list[0]!} newest />
            </section>
          ) : (
            <p>{last === 0 ? PRO.reportFirst(next, letterTime()) : PRO.reportLost(next, letterTime())}</p>
          )}
          {older.length ? (
            <>
              <h3 class="label">{PRO.reportOlder}</h3>
              <div class="pro-letters">
                {older.slice(here * REPORT.page, (here + 1) * REPORT.page).map((n) => (
                  <Older key={n} c={c} n={n} />
                ))}
              </div>
              <Pages page={here} n={older.length} go={setPage} size={REPORT.page} />
            </>
          ) : null}
          <p class="small muted">{PRO.reportKept(REPORT.every, letterTime(), REPORT.keep)}</p>
        </Panel>
      </div>
    </>
  );
}

/** The way back to the letter, over a screen one of its buttons opened (Rack.tsx). */
export function ReportBack(): JSX.Element {
  return <BackRow key="report-aside" to={PRO.reportTitle} onBack={backToReport} />;
}

const profitOf = (rows: readonly DeliveredLoad[]): number => rows.reduce((s, r) => s + r.profit, 0);

/** An older letter: its date and one line, and the letter itself once opened. */
function Older({ c, n }: { c: Company; n: number }): JSX.Element {
  const [open, setOpen] = useState(false);
  const day = letterDay(c, n);
  const done = deliveredIn(recorderOf(S.game!.w)!.own.get(c.id)!, day - REPORT.every, day);
  const profit = profitOf(done);
  return (
    <details class="fold pro-letterfold" open={open} onToggle={(ev) => setOpen((ev.currentTarget as HTMLDetailsElement).open)}>
      <summary {...help("pro.letter", { arg: weekdayDate(day) })}>
        <b>{weekdayDate(day)}</b> <span class="small muted">{PRO.reportRow(done.length, fdFull(Math.abs(profit)), profit < -0.5)}</span>
      </summary>
      {open ? <LetterText c={c} n={n} /> : null}
    </details>
  );
}

interface FigRow {
  /** Its sheet and its help line, which go by one name. */
  k: HelpKey;
  name: string;
  text: string;
  fd?: number;
}
const Figures = ({ rows }: { rows: readonly FigRow[] }): JSX.Element => (
  <table class="mini pro-figs">
    <tbody>
      {rows.map((r) => (
        <tr key={r.name}>
          <td>{r.name}</td>
          <td>
            <Fig k={r.k} label={r.name} helpKey={r.k}>
              <span class={cls("num", r.fd !== undefined && r.fd < -0.5 && "bad")}>{r.text}</span>
            </Fig>
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);
const signed = (fd: number): string => `${fd >= 0.5 ? "+" : ""}${fdFull(fd)} FD`;

function LetterText({ c, n, newest = false }: { c: Company; n: number; newest?: boolean }): JSX.Element | null {
  const w = S.game!.w;
  const x = letterOf(w, c, n);
  if (!x) return null;
  const due = newest ? <Due c={c} /> : null;
  return (
    <>
      <div class="caption pro-lettertop">
        {newest ? <Julia mood="idle" size={64} /> : null}
        <div class="stack">
          <p>{PRO.reportSpan(weekdayDate(x.from), weekdayDate(x.to - 1), x.first)}</p>
          {x.missing.length ? <p class="small">{PRO.reportMissing(x.missing.length, weekdayDate(x.missing[0]!))}</p> : null}
          {x.good && !newest ? <p class="small">{PRO.reportLight}</p> : null}
        </div>
      </div>
      <MoneyPart x={x} />
      <LoadsPart x={x} />
      <SatPart x={x} c={c} />
      <RoundsPart x={x} />
      {due}
      {newest ? <Next c={c} /> : <p class="small muted">{PRO.reportOldNote}</p>}
    </>
  );
}

function MoneyPart({ x }: { x: Letter }): JSX.Element {
  const rows: FigRow[] = [];
  if (x.cashStart !== null) rows.push({ k: "pro.reportCash", name: PRO.reportStart, text: `${fdFull(x.cashStart)} FD`, fd: x.cashStart });
  if (x.flows) {
    rows.push({ k: "pro.reportIn", name: PRO.reportIn, text: signed(x.flows.inFd) });
    rows.push({ k: "pro.reportOut", name: PRO.reportOut, text: signed(-x.flows.outFd) });
    // 2 FD and less is the other rows' rounding, and no money that moved.
    if (x.flows.elseFd !== null && Math.abs(x.flows.elseFd) > 2) rows.push({ k: "pro.reportElse", name: PRO.reportElse, text: signed(x.flows.elseFd) });
  }
  if (x.cashEnd !== null) rows.push({ k: "pro.reportCash", name: PRO.reportEnd, text: `${fdFull(x.cashEnd)} FD`, fd: x.cashEnd });
  if (x.owed) rows.push({ k: "pro.reportOwed", name: PRO.reportOwed(x.owed.owes), text: PRO.reportMove(fdFull(Math.abs(x.owed.upFd)), x.owed.upFd > 0) });
  return (
    <>
      <h4 class="label">{PRO.reportMoney}</h4>
      {rows.length ? <Figures rows={rows} /> : null}
      {x.first && x.flows ? <p class="small">{PRO.reportFirstMoney}</p> : null}
      {x.down ? (
        <p class="small">
          {PRO.reportDown(fdFull(x.down.fd), fdFull(x.owed!.upFd), x.owed!.owes)} {PRO.reportDownWhy[x.down.part]}
        </p>
      ) : null}
      {x.flows ? null : <p class="small">{x.far ? PRO.reportFar(REPORT.flows) : x.nightBefore ? PRO.reportNoNight : PRO.reportNoFlows}</p>}
    </>
  );
}

function LoadsPart({ x }: { x: Letter }): JSX.Element {
  const w = S.game!.w;
  const l = x.loads;
  const lane = (r: DeliveredLoad): string => (r.o < 0 || r.d < 0 ? PRO.laneUnknown : PRO.lane(w.net.hubs[r.o]!.name, w.net.hubs[r.d]!.name));
  const rows: { name: string; paid: number; profit: number; rate: number | null }[] = [];
  const one = (name: string, r: DeliveredLoad): void => void rows.push({ name, paid: r.gross + r.detention, profit: r.profit, rate: r.loadedMi > 0 ? r.gross / r.loadedMi : null });
  if (l.best && l.worst) {
    one(PRO.reportBest(lane(l.best)), l.best);
    one(PRO.reportWorst(lane(l.worst)), l.worst);
    rows.push({ name: PRO.reportAll(l.n), paid: l.paidFd, profit: l.paidFd - l.costFd, rate: null });
  } else if (l.best) one(PRO.reportOne(lane(l.best)), l.best);
  return (
    <>
      <h4 class="label">{PRO.reportLoads}</h4>
      {l.n ? (
        <>
          <p class="small">{PRO.reportHauled(l.n, fdFull(l.paidFd), fdFull(l.costFd), l.big && PRO.reportBig(PRO.reportPart[l.big.part], fdFull(l.big.fd)))}</p>
          <table class="mini pro-figs pro-lanes">
            <thead>
              <tr>
                <th>{PRO.laneCol}</th>
                <th>{PRO.colPaid}</th>
                <th>{PRO.colProfit}</th>
                <th>{PRO.colPerMile}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td data-label={PRO.colPaid}>
                    <Fig k="pro.reportPaid" label={PRO.colPaid} helpKey="pro.reportPaid">
                      <span class="num">{`${fdFull(r.paid)} FD`}</span>
                    </Fig>
                  </td>
                  <td data-label={PRO.colProfit}>
                    <Fig k="pro.reportProfit" label={PRO.colProfit} helpKey="pro.reportProfit">
                      <span class={cls("num", r.profit < -0.5 && "bad")}>{`${fdFull(r.profit)} FD`}</span>
                    </Fig>
                  </td>
                  {r.rate === null ? null : (
                    <td data-label={PRO.colPerMile}>
                      <Fig k="pro.reportRate" label={PRO.colPerMile} helpKey="pro.reportRate">
                        <span class="num">{PRO.costAll(r.rate.toFixed(2))}</span>
                      </Fig>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p class="small">{PRO.reportNoLoads}</p>
      )}
    </>
  );
}

function SatPart({ x, c }: { x: Letter; c: Company }): JSX.Element {
  const w = S.game!.w;
  const shown = x.sat.slice(0, REPORT.sat);
  return (
    <>
      <h4 class="label">{PRO.reportSat}</h4>
      {shown.length ? (
        <table class="mini pro-figs pro-sat">
          <tbody>
            {shown.map((t) => (
              <tr key={t.truck}>
                <td>{truckName(w, c, t.truck)}</td>
                <td>
                  <Fig k="pro.reportIdle" label={PRO.colIdle} helpKey="pro.reportIdle">
                    <span class="num">{PRO.days(String(Number(t.days.toFixed(1))))}</span>
                  </Fig>
                  {t.fuelFd === null ? null : (
                    <Fig k="pro.reportFuel" label={PRO.reportPart.fuel} helpKey="pro.reportFuel">
                      <span>{PRO.reportFuel(fdFull(t.fuelFd))}</span>
                    </Fig>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p class="small">{PRO.reportNoSat}</p>
      )}
      {x.sat.length > shown.length ? <p class="small">{PRO.reportSatMore(x.sat.length - shown.length)}</p> : null}
      {shown.some((t) => t.fuelFd === null) ? <p class="small muted">{PRO.reportNoFuel}</p> : null}
    </>
  );
}

function RoundsPart({ x }: { x: Letter }): JSX.Element {
  const w = S.game!.w;
  const top = x.lost.to.slice(0, REPORT.to);
  const more = x.lost.loads - top.reduce((s, t) => s + t.loads, 0);
  return (
    <>
      <h4 class="label">{PRO.reportRounds}</h4>
      {x.lost.loads ? (
        <p class="small">
          {PRO.reportLostAt(x.lost.rounds, x.lost.loads)} {PRO.reportLostTo(top.map((t) => [w.companies[t.winner - 1]?.name || PRO.otherCarrier, t.loads]), more)}
        </p>
      ) : (
        <p class="small">{x.lost.bids ? PRO.reportNoneLost : PRO.reportNoBids}</p>
      )}
    </>
  );
}

/** The bills and invoices with a date in the next days, from the walk Finance's own section draws. */
function Due({ c }: { c: Company }): JSX.Element {
  const w = S.game!.w;
  const a = moneyAhead(w, c);
  const head = <h4 class="label">{PRO.reportDue(REPORT.ahead)}</h4>;
  if (!a)
    return (
      <>
        {head}
        <p class="small">{PRO.aheadStopped}</p>
      </>
    );
  const d = dueNext(w, a);
  return (
    <>
      {head}
      {d.rows.length ? (
        <>
          <p class="small">{PRO.reportDueWhat}</p>
          <table class="mini pro-figs pro-due">
            <tbody>
              {d.rows.map((r) => {
                const name = r.n === 1 ? PRO.aheadOne[r.kind] : PRO.reportDueN(PRO.aheadKind[r.kind], r.n);
                return (
                  <tr key={`${r.day}-${r.kind}`}>
                    <td>
                      {weekdayDate(r.day)} <span class="small">{name}</span>
                    </td>
                    <td>
                      <Amount kind={r.kind} fd={r.fd} label={name} />
                    </td>
                  </tr>
                );
              })}
              <tr>
                <td>{PRO.reportDueSum}</td>
                <td>
                  <Fig k="pro.reportDue" label={PRO.reportDueSum} helpKey="pro.reportDue">
                    <b class="num">{signed(d.fd)}</b>
                  </Fig>
                </td>
              </tr>
            </tbody>
          </table>
        </>
      ) : d.short ? null : (
        <p class="small">{PRO.reportDueNone(REPORT.ahead)}</p>
      )}
      {d.under === null ? null : <p class="small warn">{PRO.aheadUnder(weekdayDate(d.under))}</p>}
      {a.launch !== null && d.short ? <p class="small">{PRO.reportLaunch(weekdayDate(a.launch))}</p> : null}
      {a.feeNoPrice ? <p class="small">{PRO.aheadFeeNoPrice}</p> : null}
      {a.defaulted ? <p class="small">{PRO.reportDefault}</p> : null}
    </>
  );
}

/** What to look at next: up to three steps, or that nothing needs the player; and the trucks that match the kept search. */
function Next({ c }: { c: Company }): JSX.Element {
  const w = S.game!.w;
  // The free screens the steps come from are the carrier's, and speak of the company in view.
  const mine = S.game!.player === c;
  const moves = mine ? reportMoves(w, c) : [];
  const s = mine ? lotSearch(w, c) : null;
  const found = s && !isAny(s) ? lotMatches(w, c, s).length : 0;
  return (
    <>
      <h4 class="label">{PRO.reportNext}</h4>
      {moves.length ? (
        <ol class="pro-moves">
          {moves.map((m) => (
            <li key={m.key}>
              <b>{m.action}</b>
              {m.reason ? <span class="small">{m.reason}</span> : null}
              <Btn sm class="tap40" help="pro.reportMove" onClick={() => leaveReport(m.go)}>
                {m.button}
              </Btn>
            </li>
          ))}
        </ol>
      ) : (
        <p class="small">{mine ? PRO.reportNoMoves : PRO.reportMovesCarrier(c.name)}</p>
      )}
      {found ? (
        <div class="pro-row">
          <span class="pro-rowline small">{PRO.reportLot(found)}</span>
          <Btn
            sm
            class="tap40"
            help="pro.reportMove"
            onClick={() =>
              leaveReport(() => {
                setTab("market");
                toSection("pro-fold-lot");
              })
            }
          >
            {PRO.reportLotSee}
          </Btn>
        </div>
      ) : null}
    </>
  );
}
