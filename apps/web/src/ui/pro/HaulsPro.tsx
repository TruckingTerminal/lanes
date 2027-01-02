import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { dispatchersOf, type Company, type World } from "@lanes/engine";
import { PRO } from "../../copy-pro.js";
import { cls, fdFull, pct } from "../../format.js";
import { help } from "../../helplines.js";
import { personLog } from "../../people.js";
import { haulFigures, recordReach, SPANS, type HaulFigures, type Ours } from "../../pro/readers.js";
import { R4, recorderOf, type Own } from "../../pro/recorder.js";
import { S } from "../../state.js";
import { Fig } from "../Explain.js";
import { ProFold } from "./ProFold.js";
import { Reach } from "./Reach.js";
import { LIST_PAGE, Pages, Spans } from "./Spans.js";
import { proCompany } from "./route.js";
import { inFleet, truckAway, truckName } from "./truckname.js";

/** "Trucks and people", at the foot of Staff: what each truck and each driver made and cost over the span, and who booked the loads. */
export function HaulsPro(): JSX.Element {
  return <ProFold k="people" title={PRO.peopleTitle} locked={PRO.lockedPeople} body={() => <Hauls />} />;
}

/** What the figures are shown by: the button's words, and the reader's key. */
const VIEWS = [
  { key: "truck", label: PRO.byTruck },
  { key: "driver", label: PRO.byDriver },
  { key: "by", label: PRO.byBooked },
] as const;
type View = (typeof VIEWS)[number]["key"];

interface Row {
  k: string;
  name: string;
  /** After the name: what is no longer the company's, or is out on lease. */
  note?: string | undefined;
  f: HaulFigures;
  /** Its days on record are of many trucks together. */
  trucks?: boolean;
}

function truckRow(w: World, c: Company, id: number, f: HaulFigures): Row {
  return { k: `t${id}`, name: truckName(w, c, id), note: truckAway(w, c, id), f };
}
function driverRow(w: World, c: Company, id: number, f: HaulFigures): Row {
  const s = w.staff[id - 1];
  if (id === 0) return { k: "d0", name: PRO.nobodyIn, f };
  if (!s) return { k: `d${id}`, name: PRO.someone, f };
  const here = s.companyId === c.id;
  return { k: `d${id}`, name: s.owner && here ? PRO.you : s.name, ...(here ? {} : { note: PRO.personGone }), f };
}

/** The most profit first; then the most loads, and the record's own order. */
const byProfit = (a: Row, b: Row): number => b.f.profit - a.f.profit || b.f.loads - a.f.loads;

/**
 * Whether a load of the full days since `from` had two people in the truck. A load's row names the main driver alone, so it
 * is told from the free pages of the people on the team now (people.ts): a person's page counts every load they rode on, and
 * half the profit of one they shared, so a day it has differently from the rows held such a load. It keeps 70 days, and a
 * load whose two people have both left can't be told.
 */
function twoSeated(w: World, c: Company, own: Own, from: number, today: number): boolean {
  const onDay = new Map<number, number>();
  const main = new Map<string, { loads: number; profit: number }>();
  for (const r of own.loads) {
    const day = r[R4.day]!;
    if (day < from || day >= today) continue;
    onDay.set(day, (onDay.get(day) ?? 0) + 1);
    const k = `${r[R4.driver]}:${day}`;
    const x = main.get(k) ?? { loads: 0, profit: 0 };
    main.set(k, { loads: x.loads + 1, profit: x.profit + r[R4.profit]! });
  }
  return (w.staffByCompany.get(c.id) ?? []).some((s) => {
    return [...(personLog(w, s)?.days ?? [])].some(([day, p]) => {
      // Fewer loads in the rows above than on the page: a day outside the span, or one the record missed some of.
      if (p.loads > (onDay.get(day) ?? 0)) return false;
      const x = main.get(`${s.id}:${day}`) ?? { loads: 0, profit: 0 };
      // The rows hold whole FD, so they may miss the page by half of one a load.
      return p.loads > x.loads || (p.loads === x.loads && Math.abs(p.profitFd - x.profit) > p.loads);
    });
  });
}

function Hauls(): JSX.Element {
  const [span, setSpan] = useState<number>(SPANS[0]);
  const [view, setView] = useState<View>("truck");
  const [page, setPage] = useState(0);
  const w = S.game!.w;
  const c = proCompany()!;
  const rec = recorderOf(w);
  const own = rec?.own.get(c.id);
  const minutesPerDay = w.cfg.time.gameMinutesPerDay;
  const today = Math.floor(w.t / minutesPerDay);
  const longest = Math.max(...SPANS);
  const reach = rec ? recordReach(rec, today, longest, minutesPerDay, c.createdDay) : null;
  if (!own || !reach || reach.days === 0) return <p class="small muted">{PRO.reachNone}</p>;
  const ours: Ours = { truck: (id) => inFleet(w, c, id), person: (id) => w.staff[id - 1]?.companyId === c.id };
  const all = haulFigures(own, today, span, "fleet").get(0);
  const of = [...haulFigures(own, today, span, view, ours)];
  const rows = (view === "truck" ? of.map(([id, f]) => truckRow(w, c, id, f)) : view === "driver" ? of.map(([id, f]) => driverRow(w, c, id, f)) : of.map(([by, f]) => ({ k: `b${by}`, name: by === 0 ? PRO.bookedHand : PRO.bookedDispatcher, f }))).sort(byProfit);
  const at = Math.min(page, Math.max(0, Math.ceil(rows.length / LIST_PAGE) - 1));
  const shown = rows.slice(at * LIST_PAGE, (at + 1) * LIST_PAGE);
  return (
    <>
      <Reach r={reach} span={longest} />
      <Spans span={span} pick={(n) => (setSpan(n), setPage(0))} name={PRO.peopleTitle} />
      <div class="seg rankseg pro-by" role="group" aria-label={PRO.byWhat}>
        {VIEWS.map((v) => (
          <button type="button" key={v.key} class={cls("segbtn", v.key === view && "on")} aria-pressed={v.key === view} {...help("pro.by", { arg: v.label.toLowerCase() })} onClick={() => (setView(v.key), setPage(0))}>
            {v.label}
          </button>
        ))}
      </div>
      {all && rows.length ? (
        <>
          <table class="mini pro-figs pro-lanes">
            <tbody>
              {at === 0 ? <HaulRow r={{ k: "all", name: view === "by" ? PRO.allLoads : PRO.allTrucks, f: all, trucks: true }} days={view !== "by"} /> : null}
              {shown.map((r) => (
                <HaulRow key={r.k} r={r} days={view !== "by"} />
              ))}
            </tbody>
          </table>
          <Pages page={at} n={rows.length} go={setPage} />
          {view === "by" ? <Booked w={w} c={c} /> : null}
          {view === "driver" && twoSeated(w, c, own, today - span, today) ? <p class="small muted">{PRO.twoSeated}</p> : null}
        </>
      ) : (
        <p class="small muted">{(view === "by" ? PRO.bookedNone : PRO.haulNone)(Math.min(span, reach.days))}</p>
      )}
      <p class="small muted">{PRO.fullDays}</p>
    </>
  );
}

/** One truck's, driver's or booker's figures. `days`: with the time it stood idle, which a booker has none of. */
function HaulRow({ r, days }: { r: Row; days: boolean }): JSX.Element {
  const { f, name } = r;
  const m = f.perMile;
  const parts = m ? (["driver", "fuel", "tolls", "upkeep", "lessor", "settlement"] as const).filter((k) => m[k] >= 0.005).map((k) => `${PRO.costPart[k]} ${m[k].toFixed(2)}`) : [];
  return (
    <tr>
      <td>
        {name}
        {r.note ? <span class="small muted"> · {r.note}</span> : null}
      </td>
      <td data-label={PRO.colProfit}>
        {f.loads ? (
          <Fig k="pro.haulProfit" label={`${PRO.colProfit} · ${name}`} helpKey="pro.haulProfit">
            <span class={cls("num", f.profit < 0 && "bad")}>{PRO.haulFrom(fdFull(f.profit), f.loads)}</span>
          </Fig>
        ) : (
          <span class="muted">{PRO.noLoads}</span>
        )}
      </td>
      {f.emptyShare === null ? null : (
        <td data-label={PRO.colEmpty}>
          <Fig k="pro.haulEmpty" label={`${PRO.colEmpty} · ${name}`} helpKey="pro.haulEmpty">
            <span class="num">{pct(f.emptyShare)}</span>
          </Fig>
        </td>
      )}
      {days && f.truckDays ? (
        <td data-label={PRO.colIdle}>
          <Fig k="pro.haulIdle" label={`${PRO.colIdle} · ${name}`} helpKey="pro.haulIdle">
            <span class="num">{(r.trucks ? PRO.idleOfTrucks : PRO.idleOf)(f.idleDays.toFixed(1), f.truckDays)}</span>
          </Fig>
        </td>
      ) : null}
      {m ? (
        <td class="pro-costs" data-label={PRO.colCost}>
          <Fig k="pro.haulCost" label={`${PRO.colCost} · ${name}`} helpKey="pro.haulCost">
            <span class="num">{PRO.costAll(m.all.toFixed(2))}</span>
          </Fig>
          {parts.length ? <span class="small muted"> {parts.join(", ")}</span> : null}
        </td>
      ) : null}
    </tr>
  );
}

/** What each booker's row covers; and with a dispatcher on the payroll, why none has a row: the engine credits a load booked on standing orders to the whole team (labor.ts creditDispatch). */
function Booked({ w, c }: { w: World; c: Company }): JSX.Element {
  return (
    <>
      <p class="small muted">{PRO.bookedWhat}</p>
      {dispatchersOf(w, c.id).length ? <p class="small muted">{PRO.bookedTeam}</p> : null}
    </>
  );
}
