import type { JSX } from "preact";
import type { Equipment } from "@lanes/config";
import { EQUIPMENT, hubTheftRisk, planIndex, windowsOn, type Truck, type World } from "@lanes/engine";
import { PENDING } from "../../copy-pending.js";
import { ratioLeans } from "../../localfreight.js";
import { cls, TRAILER_NAME } from "../../format.js";
import { act, bumpData, carrierCo, clockMin, isPhone, myTrucks, ownerOf, S, truckNo, useData } from "../../state.js";
import { Btn, Card, Panel } from "../bits.js";
import { MOVE, SECURITY, TRUCK } from "../../copy.js";
import { flyTo } from "../../mapview.js";
import { ASSETS, hasAsset } from "../../mapart.js";
import { emptyRun } from "../../rolling.js";
import { paysFrom } from "../../exits.js";
import { hubWithState } from "../../limitsui.js";
import { runTap } from "../../sitsui.js";
import { confirmSpend } from "../Confirm.js";
import { TwoTap } from "../SitsUI.js";
import { BandMark, PickNo } from "../LensKey.js";
import { BAND_WORD, bestMarkets, freeHub, hotShown, marketEq, movers, REACH_MI, sendWhy, trendReady, truckInView, viewMarkets, type Market, type Pick } from "../../marketlens.js";
import { help } from "../../helplines.js";
import { MarketsPro } from "../pro/MarketsPro.js";

/**
 * The top of the load-to-truck ratio (engine freight.ts: rates.ratioClamp's, or windows.ratioClampTop's while windows are
 * on). The ratio is clamped there, and the reload index is its smoothed average, so a figure at the top is "at least" it.
 */
export function ratioTop(w: World): number {
  const hi = w.cfg.rates.ratioClamp[1];
  return windowsOn(w) ? (w.cfg.windows?.ratioClampTop ?? hi) : hi;
}
/** A ratio or reload figure as Rates shows it: to two places, or "6+" at the clamp's top (QA's players-bc pass: every market read 6.00). */
export function ratioShown(x: number, top: number): string {
  return x >= top - 0.005 ? PENDING.ratesCapped(String(top)) : x.toFixed(2);
}

export const RATES = {
  title: "Rates",
  forTruck: (no: number, trailer: string, at: string) => `Truck ${no} · ${trailer} · at ${at}`,
  freeAt: (no: number, trailer: string, at: string) => `Truck ${no} · ${trailer} · free at ${at}`,
  running: (no: number, trailer: string, to: string) => `Truck ${no} · ${trailer} · running empty to ${to}`,
  fromHome: (trailer: string, at: string) => `${trailer} markets from ${at}`,
  best: "Where the money is",
  perDay: (fd: string) => `about ${fd} FD per day`,
  figs: (rate: string, ratio: string, n: number) => `${rate} FD/mi · ${ratio} loads per truck · ${n} posted`,
  hotIs: (q: number) => `Hot: the best ${q} cities for a day's pay right now.`,
  hotIsOne: "Hot: the best city for a day's pay right now.",
  here: "No empty run: it's here",
  freeHere: "No empty run: it'll be free here",
  onWay: "It's on its way there",
  away: (mi: string) => `${mi} mi`,
  map: "Map",
  why: { busy: "Send it once it's free", noDriver: "It needs a driver first", resting: "Its driver is resting" } as Record<"busy" | "noDriver" | "resting", string>,
  none: (trailer: string, at: string) => `No ${trailer} loads are posted within ${REACH_MI} mi of ${at}.`,
  moving: "On the move",
  up: "Heating up",
  down: "Cooling",
  moveHelp: "This is loads per truck last round vs. the week before.",
  noMoves: "No market moved much this week.",
  early: "You'll see markets move once the world is a week old.",
  every: (n: number) => `Every market (${n})`,
};

/** Shows a market on the map: the pin on it, the view flown there, the truck no longer followed; a phone's sheet at half. */
export function showMarket(hub: number): void {
  S.selHub = hub;
  S.following = false;
  flyTo(hub);
  if (isPhone() && S.sheet === "full") S.sheet = "half";
  bumpData();
}

/** Send to …, as the Truck card's: the run priced, R6's card over guard.confirmShareOfCash of cash, then reposition_truck. */
export function sendPress(t: Truck, hub: number, ev?: MouseEvent): void {
  const w = S.game!.w;
  const r = emptyRun(w, t, t.hub, hub);
  const name = hubWithState(w, hub);
  confirmSpend({ verb: MOVE.sendTo(name), item: `truck ${truckNo(t.id)}`, costFd: r.runFd, does: MOVE.confirmEmpty(name), risk: MOVE.confirmRisk, run: () => act({ type: "reposition_truck", truckId: t.id, hubId: w.net.hubs[hub]!.id }, TRUCK.sentEmpty, "truck:sendEmpty") }, ev);
}

/** A market's heat as a word with its mark and, while it moves, an arrow. */
function Heat({ m }: { m: Market }): JSX.Element {
  return (
    <span class={cls("mktheat", m.band)}>
      <BandMark band={m.band} />
      {BAND_WORD[m.band]}
      {m.trend !== 0 ? (
        <i class={cls("mktarrow", m.trend > 0 ? "up" : "down")} aria-label={m.trend > 0 ? RATES.up : RATES.down}>
          {m.trend > 0 ? "▲" : "▼"}
        </i>
      ) : null}
    </span>
  );
}

/** The city's painting for the hour, where one was painted. */
function cityPic(w: World, hub: number): string | null {
  const id = w.net.hubs[hub]!.id;
  const hour = (clockMin() / 60) % 24;
  return [`cityviews/${id}-${hour >= 6 && hour < 19 ? "day" : "night"}.png`, `cityviews/${id}.png`].find(hasAsset) ?? null;
}

/** One of the three: the city, how hot, what its loads pay, the run there and its two buttons. The first carries its picture. */
function PickCard({ p, t, top, first, n }: { p: Pick; t: Truck | undefined; top: number; first: boolean; n: number }): JSX.Element {
  const w = S.game!.w;
  const m = p.m;
  const name = w.net.hubs[m.i]!.name;
  const pic = first ? cityPic(w, m.i) : null;
  const why = t ? sendWhy(w, t) : null;
  // A truck already running empty there isn't sent again (the engine refuses it: actions.ts reposition_truck).
  const going = t !== undefined && t.status === "repositioning" && t.targetHub === m.i;
  return (
    <li class={cls("mktpick", m.band, first && "first")} style={{ "--i": n } as JSX.CSSProperties}>
      <div class={cls("mktpickhead", pic && "onpic")}>
        {pic ? <img class="mktpic px" src={ASSETS + pic} alt="" /> : null}
        <b class="mktcity">
          <PickNo n={n + 1} />
          {name}
        </b>
        <Heat m={m} />
      </div>
      <p class="mktbig">{RATES.perDay(Math.round(p.perDay).toLocaleString("en-US"))}</p>
      <p class="small muted mktpay">{RATES.figs(m.rate!.toFixed(2), ratioShown(m.ratio, top), m.n)}</p>
      <p class="small muted mktrun">{going ? RATES.onWay : p.here ? (t && t.hub !== m.i ? RATES.freeHere : RATES.here) : p.run ? PENDING.movePrice(p.run.mi, p.run.fd, p.run.time, p.run.cash) : RATES.away(Math.round(p.mi).toLocaleString("en-US"))}</p>
      <div class="row mktbtns">
        <Btn sm class="tap40" help="rates.map" helpArg={name} onClick={() => showMarket(m.i)}>
          {RATES.map}
        </Btn>
        {going ? null : t && why === null && !p.here && p.run ? (
          <TwoTap t={t} x={{ ...runTap(w, { hub: m.i, mi: p.run.mi, fd: p.run.fd, cash: p.run.cash, pays: paysFrom(w, ownerOf(t), t, m.i) }), key: `market:${m.i}` }} go={(ev) => sendPress(t, m.i, ev)}>
            {(tap) => (
              <Btn sm primary={first} class="tap40" help="city.sendTo" act="reposition_truck" helpArg={name} onClick={tap}>
                {MOVE.sendTo(name)}
              </Btn>
            )}
          </TwoTap>
        ) : t && why !== null && !p.here ? (
          <span class="small muted">{RATES.why[why]}</span>
        ) : null}
      </div>
    </li>
  );
}

/** The three best markets for the truck in view, from where it is free; a picker when the company has more than one truck. */
function BestCard({ eq, top }: { eq: Equipment; top: number }): JSX.Element {
  const w = S.game!.w;
  const c = carrierCo();
  const trucks = myTrucks();
  const t = truckInView();
  const own = t?.trailer ?? eq;
  const from = t ? freeHub(w, t) : c.homeHub;
  // Where the truck stands, by its town (the Truck card's words); where it will be free, by the market.
  const at = t && from === t.hub ? w.net.places[t.place]!.name : w.net.hubs[from]!.name;
  const trailer = TRAILER_NAME[own].toLowerCase();
  const picks = bestMarkets(w, c, t, own);
  // How many cities the lens draws hot (marketlens.ts hotShown): a quarter of the map, or of the open cities.
  const hot = hotShown(w, own);
  const head = !t
    ? RATES.fromHome(TRAILER_NAME[own], at)
    : t.status === "repositioning"
      ? RATES.running(truckNo(t.id), trailer, w.net.hubs[t.targetHub]!.name)
      : (from === t.hub ? RATES.forTruck : RATES.freeAt)(truckNo(t.id), trailer, at);
  return (
    <Card class="mktbest">
      {trucks.length > 1 ? (
        <div class="seg rankseg mktseg" role="group" aria-label="Truck">
          {trucks.map((x) => (
            <button
              type="button"
              key={x.id}
              class={cls("segbtn", x === t && "on")}
              aria-pressed={x === t}
              {...help("rates.truck", { arg: `Truck ${truckNo(x.id)}` })}
              onClick={() => {
                S.selTruck = x.id;
                bumpData();
              }}
            >
              {`Truck ${truckNo(x.id)}`}
            </button>
          ))}
        </div>
      ) : null}
      <h3 class="mkthead">{RATES.best}</h3>
      <p class="small muted mktfor">{head}</p>
      <p class="small mkthotis">
        <BandMark band="hot" />
        {hot === 1 ? RATES.hotIsOne : RATES.hotIs(hot)}
      </p>
      {picks.length ? (
        <ol class="mktpicks">
          {picks.map((p, n) => (
            <PickCard key={p.m.i} p={p} t={t} top={top} first={n === 0} n={n} />
          ))}
        </ol>
      ) : (
        <p class="small muted">{RATES.none(trailer, at)}</p>
      )}
    </Card>
  );
}

/** A mover's row: the market, its figure the week before and now; a tap shows it on the map. */
function MoverRow({ m, top }: { m: Market; top: number }): JSX.Element {
  const w = S.game!.w;
  return (
    <li>
      <button type="button" class={cls("mktmover", m.trend > 0 ? "up" : "down")} {...help("rates.mover", { arg: w.net.hubs[m.i]!.name })} onClick={() => showMarket(m.i)}>
        <i class="mktarrow" aria-hidden="true">
          {m.trend > 0 ? "▲" : "▼"}
        </i>
        <span class="mktmovername">{w.net.hubs[m.i]!.name}</span>
        <span class="mktmovefig">
          {ratioShown(m.reload, top)} → <b>{ratioShown(m.ratio, top)}</b>
        </span>
      </button>
    </li>
  );
}

/** Which markets heat up and which cool for the trailer picked, against the week before; the trailer picker over them. */
function MoversCard({ eq, top }: { eq: Equipment; top: number }): JSX.Element {
  const w = S.game!.w;
  const mv = movers(w, eq);
  return (
    <Card class="mktmoves">
      <div class="seg rankseg mktseg" role="group" aria-label="Trailer">
        {EQUIPMENT.map((x) => (
          <button
            type="button"
            key={x}
            class={cls("segbtn", x === eq && "on")}
            aria-pressed={x === eq}
            {...help("rates.trailer", { arg: TRAILER_NAME[x].toLowerCase() })}
            onClick={() => {
              S.ratesEq = x;
              bumpData();
            }}
          >
            {TRAILER_NAME[x]}
          </button>
        ))}
      </div>
      <h3 class="mkthead">{RATES.moving}</h3>
      {!trendReady(w) ? (
        <p class="small muted">{RATES.early}</p>
      ) : !mv.up.length && !mv.down.length ? (
        <p class="small muted">{RATES.noMoves}</p>
      ) : (
        <>
          <div class="mktmovecols">
            <div>
              <h4 class="mktmovehead up">{RATES.up}</h4>
              <ul class="mktmovers">
                {mv.up.map((m) => (
                  <MoverRow key={m.i} m={m} top={top} />
                ))}
              </ul>
            </div>
            <div>
              <h4 class="mktmovehead down">{RATES.down}</h4>
              <ul class="mktmovers">
                {mv.down.map((m) => (
                  <MoverRow key={m.i} m={m} top={top} />
                ))}
              </ul>
            </div>
          </div>
          <p class="small muted">{RATES.moveHelp}</p>
        </>
      )}
    </Card>
  );
}

/**
 * The market view: the three markets best for the truck in view from where it is free, with the run there and the send;
 * the markets heating up and cooling; and, in a fold, the DAT-style table of every market (load-to-truck ratios, posted
 * rates, out/in, reload, security) and the best-paying lanes on the board. While it is open the map shows the market lens.
 */
export function Rates(): JSX.Element {
  useData();
  const w = S.game!.w;
  const eq: Equipment = marketEq();
  const e = EQUIPMENT.indexOf(eq);
  const out = new Map<number, { n: number; sum: number }>();
  const lanes = new Map<string, { o: number; d: number; n: number; sum: number; miles: number }>();
  for (const l of w.loads.values()) {
    if (l.status !== "open" || l.equipment !== eq) continue;
    const o = out.get(l.origin) ?? { n: 0, sum: 0 };
    o.n++;
    o.sum += l.bookNow;
    out.set(l.origin, o);
    const key = `${l.origin}-${l.dest}`;
    const x = lanes.get(key) ?? { o: l.origin, d: l.dest, n: 0, sum: 0, miles: l.miles };
    x.n++;
    x.sum += l.bookNow;
    lanes.set(key, x);
  }
  const bands = viewMarkets(w, eq);
  const rows = w.net.hubs
    .map((h, i) => ({ h, i, ratio: w.lastRatioEq[planIndex(i, e)] ?? 1, reload: w.reloadIndex[planIndex(i, e)] ?? 1, imb: h.imbalance[eq], theft: hubTheftRisk(w, i), out: out.get(i) }))
    .sort((a, b) => b.ratio - a.ratio || a.i - b.i);
  const top = ratioTop(w);
  const capped = rows.some((r) => r.ratio >= top - 0.005 || r.reload >= top - 0.005);
  const best = [...lanes.values()].sort((a, b) => b.sum / b.n - a.sum / a.n).slice(0, 12);
  const hubName = (i: number) => w.net.hubs[i]!.name;
  return (
    <Panel title={RATES.title} screen="rates">
      <BestCard eq={eq} top={top} />
      <MoversCard eq={eq} top={top} />
      <details class="fold cockfold ratesfold">
        <summary class="tap40" {...help("rates.every")}>{RATES.every(rows.length)}</summary>
        <p class="muted small">
          This is the number of loads per truck at each market last round, for {TRAILER_NAME[eq].toLowerCase()}s. {ratioLeans(w.cfg) ? `${ratioLeans(w.cfg)} ` : ""}Hot, Fair and Slow are based on what a day's work out of a market pays right now. If a market only has a load or two posted, its pay counts for less, because those loads may be gone before you get there. Out/in shows how much more freight a market ships than it receives. Reload shows how easy it is for a truck to find its next load there. Security shows how often cargo goes missing on a market's roads.
        </p>
        {capped ? <p class="muted small">{PENDING.ratesCappedNote(String(top))}</p> : null}
        <Card title="Markets">
          {/* Item 11 (the player round of 2026-11-24): at phone width each market is a card of labelled figures (page.html
              .ratesmarkets), with no word or figure broken; the labels are the column heads. */}
          <table class="mini ratesmarkets">
            <thead>
              <tr>
                <th>Market</th>
                <th>Loads/truck</th>
                <th />
                <th>Out/in</th>
                <th>Reload</th>
                <th>Posted</th>
                <th>{SECURITY.label}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const band = bands[r.i]!.band;
                return (
                  <tr
                    key={r.i}
                    class={r.i === S.selHub ? "sel" : ""}
                    onClick={() => {
                      S.selHub = r.i;
                      bumpData();
                    }}
                  >
                    <td>
                      {/* The row's press as a button, so a keyboard and a screen reader reach it; its click is the row's. */}
                      <button type="button" class="linkish ratesrowpick" aria-pressed={r.i === S.selHub} {...help("rates.row", { arg: r.h.name })}>
                        {r.h.name}
                      </button>
                    </td>
                    <td class="num" data-label="Loads/truck">{ratioShown(r.ratio, top)}</td>
                    <td class={cls("mktheat", band)}>
                      <BandMark band={band} />
                      {BAND_WORD[band]}
                    </td>
                    <td class="num" data-label="Out/in">{r.imb.toFixed(2)}</td>
                    <td class="num" data-label="Reload">{ratioShown(r.reload, top)}</td>
                    <td class="num" data-label="Posted">{r.out ? `${(r.out.sum / r.out.n).toFixed(2)}/mi · ${r.out.n}` : "–"}</td>
                    <td data-label={SECURITY.label}>{SECURITY.name[SECURITY.band(r.theft)]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
        <Card title="Best-paying lanes on the board">
          {best.length ? (
            <table class="mini">
              <thead>
                <tr>
                  <th>Lane</th>
                  <th>Loads</th>
                  <th>Book now</th>
                  <th>Miles</th>
                </tr>
              </thead>
              <tbody>
                {best.map((l) => (
                  <tr key={`${l.o}-${l.d}`}>
                    <td>
                      {hubName(l.o)} → {hubName(l.d)}
                    </td>
                    <td class="num">{l.n}</td>
                    <td class="num">{(l.sum / l.n).toFixed(2)}/mi</td>
                    <td class="num">{Math.round(l.miles)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p class="muted">No {TRAILER_NAME[eq].toLowerCase()} loads are open right now.</p>
          )}
        </Card>
      </details>
      <MarketsPro eq={eq} lanes={best} ratio={(x) => ratioShown(x, top)} />
    </Panel>
  );
}
