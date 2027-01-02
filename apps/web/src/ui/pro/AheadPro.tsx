import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { Company, World } from "@lanes/engine";
import { PRO } from "../../copy-pro.js";
import { feeCarrier } from "../../feeview.js";
import { PRO_EXPLAIN, type Breakdown, type Row } from "../../explain.js";
import { cls, fdFull, shortDate, weekdayDate } from "../../format.js";
import { storedChoice } from "../../nexttruck.js";
import { aheadSums, fourWeeks, guessAhead, moneyAhead, nextTruckAhead, type Ahead, type AheadItem, type AheadKind, type Guess } from "../../pro/ahead.js";
import { markKey, me, S } from "../../state.js";
import { Fig } from "../Explain.js";
import { ProFold } from "./ProFold.js";
import { LIST_PAGE, Pages } from "./Spans.js";
import { proCompany } from "./route.js";
import { truckName } from "./truckname.js";

/**
 * "Your money, further ahead", on Finance under its free 30 days: what is already on the books of the company in view for the
 * next 90 days, each part on its day, with the low point marked; once four full weeks are on record, a guess at the next
 * four beside it, and the next truck's payback and its cost a week. `above`: the free picture is drawn over it.
 */
export function AheadPro({ above }: { above: boolean }): JSX.Element {
  return (
    <ProFold
      k="ahead"
      title={PRO.aheadTitle}
      locked={PRO.lockedAhead}
      body={() => (
        <div class="pro-ahead">
          <Money above={above} />
        </div>
      )}
    />
  );
}

/** A guess reads to the nearest thousand, and to the nearest hundred under 10,000. */
const about = (fd: number): string => {
  const step = Math.abs(fd) < 10_000 ? 100 : 1_000;
  return fdFull(Math.round(fd / step) * step);
};
const signed = (fd: number): string => PRO.aheadFd(fdFull(fd), Math.round(fd) > 0);

/** What the guess adds up, for its sheet: the four weeks with the two that count, a typical one, and from cash now to the line's end. */
function guessParts(a: Ahead, g: Guess): Breakdown {
  const r = PRO.aheadGuessRows;
  const n = g.nights.length;
  const rows: Row[] = [
    ...g.weeks.map((x) => ({ label: r.week(shortDate(x.from), shortDate(x.to - 1), x.use), value: signed(x.fd) })),
    { label: r.typical, value: signed(g.weekFd) },
    { label: PRO.aheadNow, value: PRO.fd(fdFull(a.now)) },
    { label: r.over(n), value: signed(g.end - a.now - g.apartFd + g.holdingFd) },
  ];
  if (g.holdingFd >= 0.5) rows.push({ label: r.holding, value: signed(-g.holdingFd) });
  if (Math.abs(g.apartFd) >= 0.5) rows.push({ label: r.apart, value: signed(g.apartFd) });
  return { rows, total: { label: PRO.aheadGuessEnd(n), value: PRO.aheadAbout(about(g.end)) } };
}

const when = (night: number | null): string => (night === null ? PRO.aheadLowNow : PRO.aheadNight(weekdayDate(night)));

function Money({ above }: { above: boolean }): JSX.Element {
  const [page, setPage] = useState(0);
  const w = S.game!.w;
  const c = me();
  const whose = c === proCompany() ? null : <p class="small">{PRO.figuresOf(c.name)}</p>;
  const a = moneyAhead(w, c);
  if (!a || !a.nights.length)
    return (
      <>
        {whose}
        <p class="small muted">{a ? PRO.aheadTomorrow : PRO.aheadStopped}</p>
      </>
    );
  const broker = c.role === "broker";
  const n = a.nights.length;
  const payer = feeCarrier(w, c);
  const at = Math.min(page, Math.max(0, Math.ceil(a.items.length / LIST_PAGE) - 1));
  const weeks = fourWeeks(w, c);
  const g = guessAhead(w, c, a);
  const figures: { k: "pro.aheadNow" | "pro.aheadLow" | "pro.aheadEnd" | "pro.aheadGuess"; name: string; text: string; fd: number; parts?: Breakdown }[] = [
    { k: "pro.aheadNow", name: PRO.aheadNow, text: `${fdFull(a.now)} FD`, fd: a.now },
    { k: "pro.aheadLow", name: PRO.aheadLow, text: PRO.fdOn(fdFull(a.low.fd), when(a.low.night)), fd: a.low.fd },
    { k: "pro.aheadEnd", name: PRO.aheadEnd(n), text: `${fdFull(a.end)} FD`, fd: a.end },
  ];
  // A guess is never marked as trouble (`fd`).
  if (g) figures.push({ k: "pro.aheadGuess", name: PRO.aheadGuessEnd(g.nights.length), text: PRO.aheadAbout(about(g.end)), fd: 0, parts: guessParts(a, g) });
  return (
    <>
      {whose}
      <p class="small">{PRO.aheadWhat(n)}</p>
      <p class="small">{broker ? PRO.aheadNotBroker : PRO.aheadNot}</p>
      {g ? <p class="small">{PRO.aheadGuess(g.nights.length)}</p> : null}
      {g && g.weekFd < -0.5 ? <p class="small">{PRO.aheadFalls}</p> : null}
      {weeks === null ? (
        <p class="small">{PRO.aheadGuessCarrier(proCompany()!.name)}</p>
      ) : weeks.gap !== null ? (
        <p class="small">{PRO.aheadGuessGap(weekdayDate(weeks.gap))}</p>
      ) : weeks.ready ? null : (
        <p class="small">{PRO.aheadGuessFrom(weekdayDate(weeks.day))}</p>
      )}
      {a.launch === null ? null : <p class="small">{PRO.aheadLaunch(weekdayDate(a.launch))}</p>}
      <Chart a={a} g={g} />
      <table class="mini pro-figs">
        <tbody>
          {figures.map((f) => (
            <tr key={f.k}>
              <td>{f.name}</td>
              <td>
                <Fig k={f.k} label={f.name} helpKey={f.k} ctx={f.parts ? { parts: f.parts } : {}}>
                  <span class={cls(f.fd < -0.5 && "bad")}>{f.text}</span>
                </Fig>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {a.low.fd < -0.5 && a.low.night !== null ? <p class="small warn">{PRO.aheadUnder(weekdayDate(a.nights.find((x) => x.fd < -0.5)!.night))}</p> : null}
      {a.items.length ? (
        <>
          <h4 class="label">{PRO.aheadSumsHead}</h4>
          <table class="mini pro-figs">
            <tbody>
              {aheadSums(a).map((r) => (
                <tr key={r.kind}>
                  <td>{PRO.aheadKind[r.kind]}</td>
                  <td>
                    <Amount kind={r.kind} fd={r.fd} label={PRO.aheadKind[r.kind]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p class="small muted">{PRO.aheadNone}</p>
      )}
      {weeks ? <NextTruck c={c} weeks={weeks} /> : null}
      {a.items.length ? (
        <>
          <h4 class="label">{PRO.aheadListHead}</h4>
          <table class="mini pro-figs pro-lanes">
            <tbody>
              {a.items.slice(at * LIST_PAGE, (at + 1) * LIST_PAGE).map((i, k) => (
                <tr key={`${at}-${k}`}>
                  <td>{weekdayDate(i.day)}</td>
                  <td data-label={nameOf(w, c, i)}>
                    <Amount kind={i.kind} fd={i.fd} label={`${nameOf(w, c, i)} · ${weekdayDate(i.day)}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pages page={at} n={a.items.length} go={setPage} />
        </>
      ) : null}
      {a.items.some((i) => i.kind === "invoice") ? (
        <>
          <p class="small muted">{PRO.aheadStarts}</p>
          <p class="small muted">{PRO.aheadPaid}</p>
        </>
      ) : null}
      {payer !== c ? <p class="small muted">{PRO.aheadFeeBy(payer.name)}</p> : null}
      {a.feeNoPrice ? <p class="small muted">{PRO.aheadFeeNoPrice}</p> : null}
      {c.unstaking.some((e) => e.fd > 0.005) ? <p class="small muted">{PRO.aheadStake}</p> : null}
      {a.defaulted ?<p class="small">{PRO.aheadDefaulted}</p> : null}
      {above && !broker ? <p class="small muted">{PRO.aheadVersus}</p> : null}
    </>
  );
}

/** The next truck Money is aiming for: how long it would take to pay for itself, and a week of it bought and leased. */
function NextTruck({ c, weeks }: { c: Company; weeks: { ready: boolean; day: number } }): JSX.Element {
  const head = <h4 class="label">{PRO.nextHead}</h4>;
  const say = (line: string): JSX.Element => (
    <>
      {head}
      <p class="small">{line}</p>
    </>
  );
  if (!weeks.ready) return say(PRO.nextFrom(weekdayDate(weeks.day)));
  const t = nextTruckAhead(S.game!.w, c, storedChoice(markKey("nexttruck")));
  if (typeof t === "string") return say(PRO.nextNone[t]);
  const r = PRO.weekRows;
  const miles = Math.round(t.miles).toLocaleString("en-US");
  const fd = (x: number): string => PRO.fd(fdFull(x));
  const week = (rows: [string, number][], total: number): Breakdown => ({ rows: rows.filter(([, x]) => x > 0).map(([label, x]) => ({ label, value: fd(x) })), total: { label: r.all, value: PRO.aheadAbout(fdFull(total)) } });
  const rows: { k: "pro.aheadPayback" | "pro.aheadBuy" | "pro.aheadLease"; name: string; parts: Breakdown }[] = [];
  if (t.weeks !== null)
    rows.push({
      k: "pro.aheadPayback",
      name: PRO.payback,
      parts: {
        ...(t.hire ? { how: `${PRO_EXPLAIN["pro.aheadPayback"]!.how} ${PRO.paybackHire}` } : {}),
        rows: [
          { label: PRO.paybackRows.price, value: fd(t.costFd) },
          { label: PRO.paybackRows.profit, value: fd(t.profitFd - t.lessorFd) },
          ...(t.lessorFd >= 0.5 ? [{ label: PRO.paybackRows.lessor, value: fd(t.lessorFd) }] : []),
        ],
        total: { label: PRO.payback, value: PRO.paybackWeeks(t.weeks) },
      },
    });
  rows.push({ k: "pro.aheadBuy", name: PRO.weekBuy, parts: week([[r.loan(t.buy.loanWeeks ?? 0), t.buy.pay], [r.liability, t.buy.liability], [r.cover, t.buy.cover], [r.upkeep(miles), t.buy.upkeep]], t.buy.fd) });
  const lease = t.lease === "own" ? null : t.lease;
  if (lease) rows.push({ k: "pro.aheadLease", name: PRO.weekLease, parts: week([[lease.least ? r.least : r.share, lease.pay], [r.liability, lease.liability], [r.upkeepOnly(miles), lease.upkeep]], lease.fd) });
  return (
    <>
      {head}
      <p class="small">
        {PRO.nextWhich(t.goal.name)} {PRO.nextWhy}
      </p>
      <table class="mini pro-figs">
        <tbody>
          {rows.map((x) => (
            <tr key={x.k}>
              <td>{x.name}</td>
              <td>
                <Fig k={x.k} label={x.name} helpKey={x.k} ctx={{ parts: x.parts }}>
                  {x.parts.total.value}
                </Fig>
              </td>
            </tr>
          ))}
          {t.lease === "own" ? (
            <tr>
              <td>{PRO.weekLease}</td>
              <td class="muted">{PRO.leaseOwn}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <p class="small muted">{t.weeks === null ? PRO.nextNoProfit : PRO.paybackIf}</p>
      <p class="small muted">{t.buy.loanWeeks === null ? PRO.buyCashWhat : PRO.buyWhat}</p>
      {lease ? (
        <>
          <p class="small muted">{PRO.leaseWhat}</p>
          {t.tier === "workhorse" ? null : <p class="small muted">{PRO.leaseTier}</p>}
          <p class="small muted">{PRO.bothWays}</p>
        </>
      ) : null}
    </>
  );
}

/** An item in the list: an invoice by its lane where the page knows it, a loan or a rent by its truck. */
function nameOf(w: World, c: Company, i: AheadItem): string {
  const of = i.kind === "invoice" ? S.invoiceLanes.get(i.id!) : (i.kind === "loan" || i.kind === "rent") && i.id ? truckName(w, c, i.id) : undefined;
  return of ? `${PRO.aheadOne[i.kind]} · ${of}` : PRO.aheadOne[i.kind];
}

export function Amount({ kind, fd, label }: { kind: AheadKind; fd: number; label: string }): JSX.Element {
  return (
    <Fig k={`pro.ahead.${kind}`} label={label} helpKey={fd > 0 ? "pro.aheadIn" : "pro.aheadOut"}>
      <span class={cls("num", fd > 0 && "good")}>{PRO.aheadFd(fdFull(fd), fd > 0, kind === "holding")}</span>
    </Fig>
  );
}

const W = 340;
const H = 120;
const PAD = 7;
/**
 * Cash at the end of each day as a line of steps, with zero and the low point marked, and the guess (`g`) as a dashed line
 * from day to day; the figures are in the rows under it.
 */
function Chart({ a, g }: { a: Ahead; g: Guess | null }): JSX.Element {
  const ends = [a.now, ...a.nights.map((x) => x.fd)];
  const n = ends.length - 1;
  const guess = g ? [a.now, ...g.nights.map((x) => x.fd)] : [];
  const hi = Math.max(1, ...ends, ...guess) * 1.08;
  const lo = Math.min(0, ...ends, ...guess) * 1.08;
  const x = (i: number): number => PAD + (i / n) * (W - 2 * PAD);
  const y = (v: number): number => PAD + ((hi - v) / (hi - lo)) * (H - 2 * PAD);
  const f = (v: number): string => v.toFixed(1);
  const line = ends.map((v, i) => (i ? `H${f(x(i))} V${f(y(v))}` : `M${f(x(0))},${f(y(v))}`)).join(" ");
  const lowAt = a.low.night === null ? 0 : a.nights.findIndex((v) => v.night === a.low.night) + 1;
  const t0 = a.nights[0]!.night;
  return (
    <>
      <svg class="aheadchart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={[PRO.aheadChart(n, fdFull(a.low.fd), when(a.low.night)), ...(g ? [PRO.aheadChartGuess(g.nights.length, about(g.end))] : [])].join(" ")}>
        <defs>
          <clipPath id="pro-ahead-under">
            <rect x="0" y={f(y(0))} width={W} height={f(Math.max(0, H - y(0)))} />
          </clipPath>
        </defs>
        <line class="aheadzero" x1="0" x2={W} y1={f(y(0))} y2={f(y(0))} />
        <text class="aheadzerolabel" x={W - 4} y={f(y(0) - 3)} text-anchor="end">
          0
        </text>
        <path class="aheadline" d={line} pathLength={1} />
        <path class="aheadline under" d={line} clip-path="url(#pro-ahead-under)" />
        {g ? <path class="pro-guess" d={guess.map((v, i) => `${i ? "L" : "M"}${f(x(i))},${f(y(v))}`).join(" ")} /> : null}
        <circle class={cls("aheadlow", a.low.fd < 0 && "under")} cx={f(x(lowAt))} cy={f(y(a.low.fd))} r="5" />
      </svg>
      <p class="aheadaxis muted small">
        <span>{PRO.aheadToday}</span>
        <span>{shortDate(t0 + Math.round(n / 2))}</span>
        <span>{shortDate(t0 + n - 1)}</span>
      </p>
      {g ? (
        <p class="pro-key small">
          {([["pro-known", PRO.aheadKeyBooks], ["pro-guess", PRO.aheadKeyGuess(g.nights.length)]] as const).map(([line, name]) => (
            <span key={line}>
              <svg width="26" height="4" aria-hidden="true">
                <line class={line} x1="0" x2="26" y1="2" y2="2" />
              </svg>
              {name}
            </span>
          ))}
        </p>
      ) : null}
    </>
  );
}
