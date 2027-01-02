import type { JSX } from "preact";
import type { Equipment } from "@lanes/config";
import { EQUIPMENT, hubOpen, planIndex } from "@lanes/engine";
import { CLEARS_MIN } from "../../board.js";
import { PRO } from "../../copy-pro.js";
import { TRAILER_NAME } from "../../format.js";
import { help } from "../../helplines.js";
import { freeHub, truckInView } from "../../marketlens.js";
import { cellOf, cityFigures, laneId, laneRates, marketWay, postedToday, recordReach, SPANS } from "../../pro/readers.js";
import { recorderOf } from "../../pro/recorder.js";
import { bumpData, carrierCo, S } from "../../state.js";
import { Fig } from "../Explain.js";
import { ProFold } from "./ProFold.js";
import { Reach } from "./Reach.js";

/** A lane Rates lists: its cities, and the loads posted on it with their Book now a mile summed. */
export interface LaneNow {
  o: number;
  d: number;
  n: number;
  sum: number;
}
interface Of {
  eq: Equipment;
  /** The lanes Rates lists, in its order. */
  lanes: readonly LaneNow[];
  /** Loads per truck as Rates writes it. */
  ratio: (x: number) => string;
}

/** "Markets over time", at the foot of Rates: the city and trailer in view over the spans on record, beside today, and the past rates of the lanes Rates lists where the record has any. */
export function MarketsPro(p: Of): JSX.Element {
  return <ProFold k="markets" title={PRO.marketsTitle} locked={PRO.lockedMarkets} body={() => <Markets {...p} />} />;
}

/** The city marked on the map; with none, the one the truck in view is free in, and with no truck the home market. */
function cityInView(): number {
  if (S.selHub !== null) return S.selHub;
  const t = truckInView();
  return t ? freeHub(S.game!.w, t) : carrierCo().homeHub;
}

const perMile = (x: number): string => `${x.toFixed(2)}/mi`;

function Markets({ eq, lanes, ratio }: Of): JSX.Element {
  const w = S.game!.w;
  const rec = recorderOf(w);
  const minutesPerDay = w.cfg.time.gameMinutesPerDay;
  const today = Math.floor(w.t / minutesPerDay);
  const e = EQUIPMENT.indexOf(eq);
  const hub = cityInView();
  const name = (i: number): string => w.net.hubs[i]!.name;
  const cities = w.net.hubs.map((_, i) => i).filter((i) => i === hub || hubOpen(w, i)).sort((a, b) => name(a).localeCompare(name(b), "en-US"));
  const longest = Math.max(...SPANS);
  const reach = rec ? recordReach(rec, today, longest, minutesPerDay) : { from: today, days: 0, missing: [] };
  // The spans the record fills, and the first it doesn't, which holds all there is.
  const spans = SPANS.filter((n, i) => reach.days > (i ? SPANS[i - 1]! : 0));
  const head = (n: number): string => (reach.days < n ? PRO.allDays(reach.days) : PRO.lastDays(n));
  const cell = cellOf(hub, e);
  const way = rec ? marketWay(rec, cell, today) : null;
  const now = rec ? postedToday(rec, cell, today) : null;
  // `head`: the row's name on the screen. Today's has the loads its rate rests on; its loads per truck don't come from them.
  const rows = [
    { k: PRO.today, head: now ? PRO.todayLoads(now.loads) : PRO.today, rate: now ? now.rate : null, ratio: w.lastRatioEq[planIndex(hub, e)] ?? 1, none: PRO.noneYet },
    ...spans.map((n) => {
      const f = cityFigures(rec!, cell, today, n);
      return { k: head(n), head: head(n), rate: f.postedRate, ratio: f.loadsPerTruck, none: f.days ? PRO.nonePosted : PRO.notRecorded };
    }),
  ];
  const past = rec ? laneRates(rec, today, spans) : new Map<string, (number | null)[]>();
  const pastOf = (l: LaneNow): (number | null)[] | undefined => past.get(laneId(l.o, l.d, e));
  return (
    <>
      <label class="small pro-city">
        <span>{PRO.city}</span>
        <select
          {...help("pro.city")}
          value={String(hub)}
          onChange={(ev) => {
            S.selHub = Number((ev.currentTarget as HTMLSelectElement).value);
            bumpData();
          }}
        >
          {cities.map((i) => (
            <option key={i} value={String(i)}>
              {name(i)}
            </option>
          ))}
        </select>
      </label>
      <h4 class="label">{PRO.cityHead(TRAILER_NAME[eq], name(hub))}</h4>
      <table class="mini pro-figs">
        <thead>
          <tr>
            <th />
            <th>{PRO.colRate}</th>
            <th>{PRO.colRatio}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.k}>
              <td>{r.head}</td>
              <td>
                {r.rate === null ? (
                  <span class="muted">{r.none}</span>
                ) : (
                  <Fig k="pro.rate" label={`${PRO.colRate} · ${r.head}`} helpKey="pro.rate">
                    <span class="num">{perMile(r.rate)}</span>
                  </Fig>
                )}
              </td>
              <td>
                {r.ratio === null ? (
                  <span class="muted">{PRO.notRecorded}</span>
                ) : (
                  <Fig k="pro.ratio" label={`${PRO.colRatio} · ${r.k}`} helpKey="pro.ratio">
                    <span class="num">{ratio(r.ratio)}</span>
                  </Fig>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Reach r={reach} span={longest} />
      {way ? (
        <p class="small">
          <Fig k="pro.way" label={name(hub)} helpKey="pro.way">
            <b>{way.dir > 0 ? PRO.way.up : way.dir < 0 ? PRO.way.down : PRO.way.flat}</b>
          </Fig>{" "}
          {(way.dir > 0 ? PRO.wayUp : way.dir < 0 ? PRO.wayDown : PRO.wayFlat)(ratio(way.last), ratio(way.before), way.beforeDays)} {PRO.notForecast}
        </p>
      ) : (
        <p class="small muted">{PRO.wayNone}</p>
      )}
      {/* Few lanes ever have a day with enough loads taken: with none on record here, the fold says nothing of lanes. */}
      {lanes.some(pastOf) ? (
        <>
          <h4 class="label">{PRO.lanesHead}</h4>
          <table class="mini pro-figs pro-lanes">
            <thead>
              <tr>
                <th>{PRO.laneCol}</th>
                <th>{PRO.colRate}</th>
                {spans.map((n) => (
                  <th key={n}>{head(n)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lanes.map((l) => {
                const r = pastOf(l);
                return (
                  <tr key={laneId(l.o, l.d, e)}>
                    <td>{PRO.lane(name(l.o), name(l.d))}</td>
                    <td data-label={PRO.colRate}>
                      <span class="num">{perMile(l.sum / l.n)}</span>
                    </td>
                    {r ? (
                      spans.map((n, i) => (
                        <td key={n} data-label={head(n)}>
                          {r[i] == null ? (
                            <span class="muted">{PRO.spanFew}</span>
                          ) : (
                            <Fig k="pro.laneRate" label={`${PRO.lane(name(l.o), name(l.d))} · ${head(n)}`} helpKey="pro.laneRate">
                              <span class="num">{perMile(r[i]!)}</span>
                            </Fig>
                          )}
                        </td>
                      ))
                    ) : (
                      <td class="muted small" colSpan={spans.length}>
                        {PRO.laneFew}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p class="small muted">{PRO.lanesNote(CLEARS_MIN)}</p>
        </>
      ) : null}
    </>
  );
}
