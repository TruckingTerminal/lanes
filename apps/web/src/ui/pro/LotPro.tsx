import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { EQUIPMENT } from "@lanes/engine";
import { PRO } from "../../copy-pro.js";
import { fdFull, TIER_NAME, TRAILER_NAME, weekdayDate } from "../../format.js";
import { help, type HelpKey } from "../../helplines.js";
import { lotName } from "../../lotview.js";
import { ANY, goneBrief, goneIn, isAny, keepSearch, lotMatches, lotSearch, type LotSearch } from "../../pro/lotwatch.js";
import { recordReach, SPANS, type LotGone } from "../../pro/readers.js";
import { recorderOf, TIERS } from "../../pro/recorder.js";
import { bumpData, me, S } from "../../state.js";
import { Btn } from "../bits.js";
import { Fig } from "../Explain.js";
import { ProFold } from "./ProFold.js";
import { Reach } from "./Reach.js";
import { LIST_PAGE, Pages, Spans } from "./Spans.js";
import { proCompany, toTop } from "./route.js";

/**
 * "The used lot's history", at the foot of the Dealer: one saved search over the trucks listed now, and the trucks a lender
 * or a closing company had on the lot that are gone, each at its last price. The search is kept in the browser alone, and
 * is checked against the trucks listed now, for the count on the fold's own row too; the record is read only while it's open.
 */
export function LotPro(): JSX.Element {
  return (
    <ProFold
      k="lot"
      title={PRO.lotTitle}
      locked={PRO.lockedLot}
      badge={() => {
        const w = S.game!.w;
        const s = lotSearch(w, proCompany()!);
        return isAny(s) ? null : PRO.lotBadge(lotMatches(w, me(), s).length);
      }}
      body={() => (
        <>
          <Search />
          <Gone />
        </>
      )}
    />
  );
}

const milesText = (mi: number): string => PRO.miles(Math.round(mi).toLocaleString("en-US"));
/** One decimal, and none on a whole number of days. */
const daysText = (d: number): string => PRO.days(String(Number(d.toFixed(1))));

/** The player's one search, and the trucks on the Listed floor it takes. */
function Search(): JSX.Element {
  const [page, setPage] = useState(0);
  const w = S.game!.w;
  const c = proCompany()!;
  const s = lotSearch(w, c);
  const set = (part: Partial<LotSearch>): void => {
    keepSearch(w, c, { ...s, ...part });
    setPage(0);
    // The fold's own row counts them too.
    bumpData();
  };
  const found = isAny(s) ? [] : lotMatches(w, me(), s);
  const at = Math.min(page, Math.max(0, Math.ceil(found.length / LIST_PAGE) - 1));
  const see = (listing: number): void => {
    S.dealerFocus = `used-${listing}`;
    bumpData();
    toTop();
  };
  const most = (label: string, value: number | null, step: number, put: (v: number | null) => void): JSX.Element => (
    <label class="small">
      <span>{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min="0"
        step={String(step)}
        placeholder={PRO.lotAny}
        value={value === null ? "" : String(value)}
        {...help("pro.lotPick", { arg: label === PRO.lotPrice ? "price" : "miles" })}
        onInput={(ev) => {
          const v = Number((ev.currentTarget as HTMLInputElement).value);
          put(Number.isFinite(v) && v > 0 ? v : null);
        }}
      />
    </label>
  );
  return (
    <>
      <h4 class="label">{PRO.lotFind}</h4>
      <p class="small">{PRO.lotFindWhat}</p>
      <p class="small">{PRO.lotFindKept}</p>
      <div class="pro-search">
        <label class="small">
          <span>{PRO.lotTier}</span>
          <select {...help("pro.lotPick", { arg: "truck" })} value={s.tier ?? ""} onChange={(ev) => set({ tier: TIERS.find((t) => t === (ev.currentTarget as HTMLSelectElement).value) ?? null })}>
            <option value="">{PRO.lotAny}</option>
            {TIERS.map((t) => (
              <option key={t} value={t}>
                {TIER_NAME[t]}
              </option>
            ))}
          </select>
        </label>
        <label class="small">
          <span>{PRO.lotTrailer}</span>
          <select {...help("pro.lotPick", { arg: "trailer" })} value={s.trailer ?? ""} onChange={(ev) => set({ trailer: EQUIPMENT.find((t) => t === (ev.currentTarget as HTMLSelectElement).value) ?? null })}>
            <option value="">{PRO.lotAny}</option>
            {EQUIPMENT.map((t) => (
              <option key={t} value={t}>
                {TRAILER_NAME[t]}
              </option>
            ))}
          </select>
        </label>
        {most(PRO.lotPrice, s.price, 1_000, (price) => set({ price }))}
        {most(PRO.lotMiles, s.miles, 10_000, (miles) => set({ miles }))}
      </div>
      {isAny(s) ? (
        <p class="small muted">{PRO.lotSet}</p>
      ) : (
        <>
          <p class="small">{found.length ? PRO.lotMatch(found.length) : PRO.lotNoMatch}</p>
          {found.length ? (
            <table class="mini pro-figs pro-lanes">
              <tbody>
                {found.slice(at * LIST_PAGE, (at + 1) * LIST_PAGE).map((x) => (
                  <tr key={x.listing}>
                    <td>
                      {lotName(x.truck)}
                      <span class="small muted"> · {milesText(x.truck.odometer)}</span>
                    </td>
                    <td data-label={PRO.colNow}>
                      <Price k="pro.lotNow" name={lotName(x.truck)} label={PRO.colNow} fd={x.ask} />
                    </td>
                    <td>
                      <Btn sm class="tap40" help="pro.lotSee" onClick={() => see(x.listing)}>
                        {PRO.lotSee}
                      </Btn>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          <Pages page={at} n={found.length} go={setPage} />
          <div class="row">
            <Btn sm class="tap40" help="pro.lotClear" onClick={() => set(ANY)}>
              {PRO.lotClear}
            </Btn>
          </div>
        </>
      )}
    </>
  );
}

function Price({ k, name, label, fd }: { k: HelpKey & `pro.${string}`; name: string; label: string; fd: number }): JSX.Element {
  return (
    <Fig k={k} label={`${label} · ${name}`} helpKey={k}>
      <span class="num">{PRO.fd(fdFull(fd))}</span>
    </Fig>
  );
}
function Listed({ name, days }: { name: string; days: number }): JSX.Element {
  return (
    <td data-label={PRO.colListed}>
      <Fig k="pro.lotDays" label={`${PRO.colListed} · ${name}`} helpKey="pro.lotDays">
        <span class="num">{daysText(days)}</span>
      </Fig>
    </td>
  );
}

const goneName = (r: LotGone): string => (r.tier && EQUIPMENT[r.trailer] ? lotName({ tier: r.tier, trailer: EQUIPMENT[r.trailer]! } as Parameters<typeof lotName>[0]) : PRO.lotUnknown);

/** The trucks gone from the lot over the span: in brief, then one by one, newest first. */
function Gone(): JSX.Element {
  const [span, setSpan] = useState<number>(SPANS[1]);
  const [page, setPage] = useState(0);
  const w = S.game!.w;
  const rec = recorderOf(w);
  const minutesPerDay = w.cfg.time.gameMinutesPerDay;
  const today = Math.floor(w.t / minutesPerDay);
  const longest = Math.max(...SPANS);
  const reach = rec ? recordReach(rec, today, longest, minutesPerDay) : null;
  const gone = rec ? goneIn(rec, today, span) : [];
  const at = Math.min(page, Math.max(0, Math.ceil(gone.length / LIST_PAGE) - 1));
  return (
    <>
      <h4 class="label">{PRO.lotGoneHead}</h4>
      <p class="small">{PRO.lotWhat}</p>
      {!reach || reach.days === 0 ? (
        <p class="small muted">{PRO.reachNone}</p>
      ) : (
        <>
          <Reach r={reach} span={longest} />
          <Spans span={span} pick={(n) => (setSpan(n), setPage(0))} name={PRO.lotTitle} />
          {gone.length ? (
            <>
              <table class="mini pro-figs pro-lanes">
                <tbody>
                  {goneBrief(gone).map((b) => {
                    const name = b.tier === null ? PRO.allTrucks : TIER_NAME[b.tier];
                    return (
                      <tr key={name}>
                        <td>{name}</td>
                        <td data-label={PRO.colGone}>
                          <Fig k="pro.lotGone" label={`${PRO.colGone} · ${name}`} helpKey="pro.lotGone">
                            <span class="num">{PRO.trucks(b.n)}</span>
                          </Fig>
                        </td>
                        <td data-label={PRO.colTypical}>
                          <Price k="pro.lotTypical" name={name} label={PRO.colTypical} fd={b.median} />
                        </td>
                        <Listed name={name} days={b.days} />
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <h4 class="label">{PRO.byTruck}</h4>
              <table class="mini pro-figs pro-lanes">
                <tbody>
                  {gone.slice(at * LIST_PAGE, (at + 1) * LIST_PAGE).map((r) => (
                    <tr key={r.listing}>
                      <td>
                        {goneName(r)}
                        <span class="small muted">
                          {" "}
                          · {milesText(r.odometer)} · {PRO.leftOn(weekdayDate(r.goneDay))}
                        </span>
                      </td>
                      <td data-label={PRO.colAsk}>
                        <Price k="pro.lotAsk" name={goneName(r)} label={PRO.colAsk} fd={r.lastAsk} />
                      </td>
                      <td data-label={PRO.colFirst}>
                        <Price k="pro.lotFirst" name={goneName(r)} label={PRO.colFirst} fd={r.firstAsk} />
                      </td>
                      <Listed name={goneName(r)} days={r.goneDay - r.listedDay} />
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pages page={at} n={gone.length} go={setPage} />
              <p class="small muted">{PRO.lotAsked}</p>
            </>
          ) : (
            <p class="small muted">{PRO.lotNone(Math.min(span, reach.days))}</p>
          )}
          <p class="small muted">{PRO.fullDays}</p>
        </>
      )}
    </>
  );
}
