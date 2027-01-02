import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { World } from "@lanes/engine";
import { PRO } from "../../copy-pro.js";
import { fdFull, pct } from "../../format.js";
import { payerFigures, recordReach, SPANS, type PayerFigures } from "../../pro/readers.js";
import { recorderOf } from "../../pro/recorder.js";
import { S } from "../../state.js";
import { Fig } from "../Explain.js";
import { ProFold } from "./ProFold.js";
import { Reach } from "./Reach.js";
import { LIST_PAGE, Pages, Spans } from "./Spans.js";
import { proCompany } from "./route.js";
import { Whose } from "./Whose.js";

/** "Who pays you, and how", at the foot of Intel: each payer's pay a mile, how long it takes, how often it is late and what it never paid. Never a payer's cash or its bond. */
export function PayersPro(): JSX.Element {
  return (
    <ProFold
      k="payers"
      title={PRO.payersTitle}
      locked={PRO.lockedPayers}
      body={() => (
        <>
          <Whose />
          <Payers />
        </>
      )}
    />
  );
}

/** A payer as the company's own screens name it: a company, the game's shippers as one (0), and quick pay, which names none (−1). */
const nameOf = (w: World, id: number): string => (id === 0 ? PRO.shippers : id < 0 ? PRO.quickPaid : w.companies[id - 1]?.name || PRO.otherCompany);

/** One decimal, and none on a whole number of days. */
const daysText = (d: number): string => String(Number(d.toFixed(1)));

function Payers(): JSX.Element {
  const [span, setSpan] = useState<number>(SPANS[0]);
  const [page, setPage] = useState(0);
  const w = S.game!.w;
  const c = proCompany()!;
  const rec = recorderOf(w);
  const own = rec?.own.get(c.id);
  if (!rec || !own || (!own.loads.length && !own.loadMonths.length)) return <p class="small muted">{PRO.payersNone}</p>;
  const minutesPerDay = w.cfg.time.gameMinutesPerDay;
  const today = Math.floor(w.t / minutesPerDay);
  const longest = Math.max(...SPANS);
  const reach = recordReach(rec, today, longest, minutesPerDay, c.createdDay);
  // A first load delivered today: no day of the record has closed yet.
  if (reach.days === 0) return <p class="small muted">{PRO.reachNone}</p>;
  const of = [...payerFigures(own, today, span)];
  const sum = (k: "open" | "spot" | "sold"): number => of.reduce((s, [, f]) => s + f[k], 0);
  const [open, spot, sold] = [sum("open"), sum("spot"), sum("sold")];
  const settled = (f: PayerFigures): number => f.paid + f.lost;
  const rows = of.filter(([, f]) => f.loads || settled(f)).sort(([a, f], [b, g]) => g.loads - f.loads || settled(g) - settled(f) || a - b);
  const at = Math.min(page, Math.max(0, Math.ceil(rows.length / LIST_PAGE) - 1));
  return (
    <>
      <Reach r={reach} span={longest} />
      <Spans span={span} pick={(n) => (setSpan(n), setPage(0))} name={PRO.payersTitle} />
      {rows.length ? (
        <>
          <table class="mini pro-figs pro-lanes">
            <tbody>
              {rows.slice(at * LIST_PAGE, (at + 1) * LIST_PAGE).map(([id, f]) => (
                <PayerRow key={id} name={nameOf(w, id)} f={f} />
              ))}
            </tbody>
          </table>
          <Pages page={at} n={rows.length} go={setPage} />
        </>
      ) : (
        <p class="small muted">{PRO.payersEmpty(Math.min(span, reach.days))}</p>
      )}
      {open ? <p class="small muted">{PRO.openLeft(open)}</p> : null}
      {spot ? <p class="small muted">{PRO.spotLeft(spot)}</p> : null}
      {rows.some(([id]) => id < 0) ? <p class="small muted">{PRO.quickWho}</p> : null}
      {sold ? <p class="small muted">{PRO.soldLeft(sold)}</p> : null}
      <p class="small muted">{PRO.fullDays}</p>
    </>
  );
}

function PayerRow({ name, f }: { name: string; f: PayerFigures }): JSX.Element {
  const n = f.paid + f.lost;
  return (
    <tr>
      <td>{name}</td>
      <td data-label={PRO.colPays}>
        {f.payPerMile === null ? (
          <span class="muted">{PRO.noneDelivered}</span>
        ) : (
          <Fig k="pro.payRate" label={`${PRO.colPays} · ${name}`} helpKey="pro.payRate">
            <span class="num">{PRO.paysRate(f.payPerMile.toFixed(2), f.loads)}</span>
          </Fig>
        )}
      </td>
      {n === 0 ? (
        <td class="muted">{f.spot && f.spot === f.loads ? PRO.paidOnDelivery : PRO.noneSettled}</td>
      ) : (
        <>
          {f.daysToPay === null ? null : (
            <td data-label={PRO.colTakes}>
              <Fig k="pro.payDays" label={`${PRO.colTakes} · ${name}`} helpKey="pro.payDays">
                <span class="num">{PRO.takesDays(daysText(f.daysToPay), f.paid)}</span>
              </Fig>
            </td>
          )}
          <td data-label={PRO.colLate}>
            <Fig k="pro.payLate" label={`${PRO.colLate} · ${name}`} helpKey="pro.payLate">
              <span class="num">{PRO.lateOf(f.late + f.lost, n, pct(f.lateShare!))}</span>
            </Fig>
          </td>
          {f.lostFd ? (
            <td data-label={PRO.colLost}>
              <Fig k="pro.payLost" label={`${PRO.colLost} · ${name}`} helpKey="pro.payLost">
                <span class="num bad">{PRO.lostFd(fdFull(f.lostFd))}</span>
              </Fig>
            </td>
          ) : null}
        </>
      )}
    </tr>
  );
}
