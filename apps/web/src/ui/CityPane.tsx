import type { JSX } from "preact";
import { CityStandingLine } from "./Standing.js";
import { useEffect, useRef } from "preact/hooks";
import type { Equipment } from "@lanes/config";
import type { Sector } from "@lanes/data";
import { closedHubRefusal, EQUIPMENT, handReachMi, hubOpen, planIndex, seasonality, type Truck } from "@lanes/engine";
import { ASSETS, hasAsset, LOOP_FPS, townKindAt, type TownKind } from "../mapart.js";
import { bumpData, carrierCo, clockMin, isPhone, myTrucks, openIntel, ownerOf, S, setTab, truckNo, useData } from "../state.js";
import { cls, fdFull, hhmm, pct, shortDate, signedPct, TRAILER_NAME } from "../format.js";
import { partOfCity, peopleOf, placeName } from "../placewords.js";
import { isHuman } from "../game.js";
import { openLoadsAt, reloadLabel } from "../logic.js";
import { weatherAt, weatherLabel } from "../weather.js";
import { boardRows, pickupFromPlace, type BoardRow } from "../board.js";
import { aheadable, boardable } from "../windowsui.js";
import { BAND_WORD, freeHub, marketEq, sendWhy, truckInView, viewMarkets } from "../marketlens.js";
import { emptyRun } from "../rolling.js";
import { paysFrom } from "../exits.js";
import { runTap } from "../sitsui.js";
import { cityRec, companyLog } from "../records.js";
import { intelRows } from "../intel.js";
import { PENDING } from "../copy-pending.js";
import { CLOSED, MOVE } from "../copy.js";
import { Bar, Btn, Card } from "./bits.js";
import { seasonNow, Sky } from "./Loop.js";
import { BAND_LABEL, bandOf, CityPicture } from "./CityPicture.js";
import { HubLoadsTable } from "./panels/Loads.js";
import { LoadCard } from "./panels/Board.js";
import { sendPress } from "./panels/Rates.js";
import { TwoTap } from "./SitsUI.js";
import { BandMark, ClosedMark } from "./LensKey.js";
import { BackButton } from "./Back.js";
import { HelpNote, HelpQ } from "./HelpDoor.js";
import { help } from "../helplines.js";
import { Stamp } from "./Stamp.js";
import { citySatWords, satShown } from "../leaves.js";
import { DEVICE } from "../copy-server.js";
import { olderThanNotes, sinceDate } from "../server/notes.js";
import { CountedSince } from "./CountedSince.js";

/**
 * The pane that opens when a city or town is tapped on the map. The hub's painting fills its head (688 × 384,
 * tools/paint-cityviews.py, lit for the hour with the live weather over it) with the city's name, the local hour and
 * weather, and the market's band for the trailer in view (marketlens.ts) with what a day's work out of it pays. Under it:
 * the best three loads out of it for the truck the board books for, as the board's own tickets (a tap opens its sheet), and
 * for a truck elsewhere the run there with its price (Rates' Send to); the company's stamp for the city (records.ts) and how
 * many of the cities are stamped; who is here; the year as one picture. The market's figures, every load posted and the
 * months in figures are folds at the foot. A town opens on the market it trades on, its own sprite at the head. On a phone
 * the pane is a sheet: a pull down on its head closes it.
 */

const SECTOR_NAME: Record<Sector, string> = { retail: "Retail goods", food: "Food and produce", industrial: "Industrial", energy: "Energy", auto: "Automotive", import: "Imports (port)" };
const SECTOR_SHORT: Record<Sector, string> = { retail: "retail", food: "food", industrial: "industrial", energy: "energy", auto: "auto parts", import: "imports" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TRAILER_SHORT: Record<Equipment, string> = { van: "Van", reefer: "Reefer", flatbed: "Flatbed" };

export const CITY = {
  close: "Close",
  pays: (fd: string, trailer: string) => `about ${fd} FD per day · ${trailer}`,
  noLoads: (trailer: string) => `no ${trailer} loads posted`,
  paysNone: (trailer: string) => `no ${trailer} load makes money today`,
  held: (n: number) => `${n} more here it can't take right now.`,
  outOf: "Loads out of here",
  forTruck: (no: number, trailer: string) => `Truck ${no} · ${trailer}`,
  noneInReach: (trailer: string, mi: number, from: string, later: boolean) => `There's no ${trailer} load here within ${mi} mi of ${from}${later ? ", where it's free next" : ""}.`,
  noTruck: "None of your trucks can book a load now.",
  board: "Board",
  isHere: (no: number) => `Truck ${no} is here.`,
  onWay: (no: number) => `Truck ${no} is on its way here.`,
  freeHere: (no: number) => `Truck ${no} frees up here next.`,
  at: (no: number, where: string) => `Truck ${no} at ${where}`,
  bound: (no: number, where: string) => `Truck ${no} running empty to ${where}`,
  busy: (no: number) => `Truck ${no} is on a job. Send it here once it's free.`,
  why: { noDriver: "it needs a driver first", resting: "its driver is resting" } as Record<"noDriver" | "resting", string>,
  stampHead: "Your stamp",
  stamped: (n: number, of: number) => `${n} of ${of} cities stamped`,
  first: (d: string) => `First load ${d}`,
  outIn: (o: number, i: number) => `${o} out · ${i} in`,
  best: (fd: string, from: string, to: string) => `Best ${fd} FD, ${from} → ${to}`,
  never: "No loads in or out yet.",
  notYet: "Not yet",
  here: "Who's here",
  yours: "Yours",
  truck: (no: number, here: boolean) => (here ? `Truck ${no}` : `Truck ${no} · coming`),
  home: "Home",
  homeNone: "No company calls it home.",
  more: (n: number) => `+${n} more`,
  trucksLine: (here: number, inb: number, out: number) => `${here} ${here === 1 ? "truck" : "trucks"} here · ${inb} coming · ${out} leaving`,
  you: "you",
  year: "The year",
  high: "high",
  low: "low",
  yearA11y: (eq: string, hi: string, lo: string) => `${eq}: rates are highest in ${hi} and lowest in ${lo}`,
  ships: (list: string) => `Ships ${list}`,
  now: "Now",
  figures: "The market in figures",
  every: (n: number) => `Every load here (${n})`,
  trades: (hub: string) => `Its loads are on the ${hub} board.`,
  open: (hub: string) => `Open ${hub}`,
  pop: (n: string) => `Population ${n}`,
};

export function closeCity(): void {
  S.cityView = null;
  S.townView = null;
  bumpData();
}

/** How far a pull on the sheet's head closes it, in CSS pixels. */
const PULL_CLOSE = 90;

export function CityPane(): JSX.Element | null {
  useData();
  const g = S.game;
  const i = S.cityView;
  const box = useRef<HTMLDivElement>(null);
  const pull = useRef<{ y: number; id: number; dy: number } | null>(null);
  if (!g || i === null) return null;
  const w = g.w;
  const hub = w.net.hubs[i]!;
  const town = S.townView !== null ? w.net.places[S.townView] : null;
  // A town's page: its name (a section of a city with the city first), its people (a city's with its sections'; none for a
  // place nobody lives in) and, for a section, the city it is part of (placewords.ts).
  const at = S.townView ?? 0;
  const people = town ? peopleOf(w.net, at) : 0;
  const part = town ? partOfCity(w.net, at) : null;
  const season = seasonNow();
  const minute = clockMin();
  const day = Math.floor(minute / 1440);
  const wx = weatherAt(hub.lon, hub.lat, day, (minute / 60) % 24, w.seed);
  const painted = hasAsset(`cityviews/${hub.id}.png`);
  const eq = marketEq();
  const m = viewMarkets(w, eq).find((x) => x.i === i);
  const trailer = TRAILER_NAME[eq].toLowerCase();
  // The market's band for the trailer in view and what a day's work out of it pays (the lens's own figure).
  // A city the map hasn't opened yet (freight.openMap) is no market: its own mark and the closed word, never a band.
  const band = !hubOpen(w, i) ? (
    <span class="citymkt closed">
      <b class="citybandword">
        <ClosedMark />
        {CLOSED.shut}
      </b>
    </span>
  ) : m ? (
    <span class={cls("citymkt", m.band)}>
      <b class="citybandword">
        <BandMark band={m.band} />
        {BAND_WORD[m.band]}
      </b>
      <span>{m.day === null ? CITY.noLoads(trailer) : Math.round(m.day) > 0 ? CITY.pays(fdFull(m.day), trailer) : CITY.paysNone(trailer)}</span>
    </span>
  ) : null;
  // The phone's sheet: a pull down on the head moves the sheet with the finger; past PULL_CLOSE it closes, short of it it settles back.
  const down = (ev: PointerEvent) => {
    if (!isPhone() || (ev.target as Element).closest("button")) return;
    pull.current = { y: ev.clientY, id: ev.pointerId, dy: 0 };
    (ev.currentTarget as Element).setPointerCapture?.(ev.pointerId);
  };
  const move = (ev: PointerEvent) => {
    const p = pull.current;
    if (!p || p.id !== ev.pointerId || !box.current) return;
    p.dy = Math.max(0, ev.clientY - p.y);
    box.current.style.transform = `translateY(${p.dy}px)`;
    box.current.style.transition = "none";
  };
  const up = (ev: PointerEvent) => {
    const p = pull.current;
    if (!p || p.id !== ev.pointerId || !box.current) return;
    pull.current = null;
    box.current.style.transition = "";
    box.current.style.transform = "";
    if (p.dy > PULL_CLOSE) closeCity();
  };
  const headMoves = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up };
  return (
    // A fresh press on the backdrop closes the pane (the press that opened it ends as a click on the
    // backdrop, since the pane renders between its pointerup and its click, so clicks don't count).
    <div class="cityview" onPointerDown={closeCity}>
      <div ref={box} key={`${i}:${S.townView ?? ""}`} class={cls("citybox", `season-${season}`, town ? "town" : "")} role="dialog" aria-label={town ? placeName(w.net, at) : hub.name} onPointerDown={(ev) => ev.stopPropagation()}>
        {town ? (
          <div class="cityhero townhero" {...headMoves}>
            <span class="cityhandle" aria-hidden="true" />
            <TownLoop kind={townKindAt(town.lon, town.lat, false)} scale={2} />
            <BackButton kind="close" class="cityx tap40" onBack={closeCity} />
            <div class="cityname">
              <div class="ptitle">
                <h2>
                  {placeName(w.net, at)}, {town.state}
                </h2>
                <HelpQ id="city" />
              </div>
              <span class="citymeta">
                {people > 0 ? `${CITY.pop(people.toLocaleString("en-US"))} · ` : ""}{part ? `${part} · ` : ""}{weatherLabel(wx)}
              </span>
              {band}
            </div>
          </div>
        ) : (
          <div class="cityhero citypic" {...headMoves}>
            {painted ? <CityPicture hub={i} /> : <div class="citypending">{hub.name}</div>}
            <Sky hub={i} w={688} h={384} />
            <span class="cityhandle" aria-hidden="true" />
            <span class="citytime">
              {hhmm(minute)} · {BAND_LABEL[bandOf((minute / 60) % 24)]} · {weatherLabel(wx)}
            </span>
            <BackButton kind="close" class="cityx tap40" onBack={closeCity} />
            <div class="cityname">
              <div class="ptitle">
                <h2>{hub.name}</h2>
                <HelpQ id="city" />
              </div>
              {band}
            </div>
          </div>
        )}
        <div class="citybody">
          <HelpNote id="city" />
          {town ? (
            <div class="citytrades">
              <span class="small">{CITY.trades(hub.name)}</span>
              <Btn
                sm
                class="tap40"
                help="city.openHub"
                helpArg={hub.name}
                onClick={() => {
                  S.townView = null;
                  bumpData();
                }}
              >
                {CITY.open(hub.name)}
              </Btn>
            </div>
          ) : null}
          {/* A city the map hasn't opened yet (freight.openMap) is no market: the engine's words on what opens it, and nothing more. */}
          {!hubOpen(w, i) ? (
            <ClosedCityLine hub={i} />
          ) : (
            <>
          <CitySat hub={i} />
          <div class="citycols">
            {/* The year stands last on a phone, and under the loads on a laptop, where that column is often the short one. */}
            <div class="citycol">
              <LoadsHere hub={i} />
              {isPhone() ? null : <YearPicture hub={i} />}
            </div>
            <div class="citycol">
              <CityStampCard hub={i} />
              <CityStandingLine hub={i} />
              <WhoIsHere hub={i} />
              {isPhone() ? <YearPicture hub={i} /> : null}
            </div>
          </div>
          <div class="cityfolds">
            <details class="fold cockfold">
              <summary {...help("city.figures")}>{CITY.figures}</summary>
              <MarketFigures hub={i} />
              <SeasonFigures hub={i} />
            </details>
            <details class="fold cockfold">
              <summary {...help("city.every", { arg: hub.name })}>{CITY.every(openLoadsAt(i).length)}</summary>
              <HubLoadsTable hub={i} />
            </details>
          </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * A city the map hasn't opened yet (freight.openMap), in the engine's own words (closedHubRefusal): why it is closed, what
 * opens it and the open cities nearest by road. The city pane and the join screen's card both lead with it.
 */
export function ClosedCityLine({ hub }: { hub: number }): JSX.Element {
  const w = S.game!.w;
  return <p class="hubclosedline">{closedHubRefusal(w, w.net.hubs[hub]!.id)}</p>;
}

/** The truck the board books for, by the board's own rule (Board.tsx Loads): the one picked if it can book, else the first idle one that can, else one booking ahead. */
function boardTruck(): Truck | undefined {
  const w = S.game!.w;
  const trucks = myTrucks();
  const idle = trucks.filter((t) => t.status === "idle");
  return trucks.find((t) => t.id === S.selTruck && boardable(w, t)) ?? idle.find((t) => boardable(w, t)) ?? trucks.find((t) => aheadable(w, t)) ?? idle[0];
}

/**
 * What the player can do here: the best three loads out of the city for the board's truck, as the board lists and prices
 * them (board.ts boardRows, within the truck's hand reach), the ones it can take first and then by profit at Book now; a tap
 * opens the load's sheet on the board. Then the truck in view's run here, with its price and Send to, when it is elsewhere.
 */
export function LoadsHere({ hub }: { hub: number }): JSX.Element {
  const w = S.game!.w;
  const c = carrierCo();
  const truck = boardTruck();
  const reach = truck ? Math.ceil(handReachMi(w, c, truck)) : 0;
  const rows: BoardRow[] = truck ? boardRows(w, c, truck, { dest: "", maxDh: reach, query: "" }).filter((r) => r.l.origin === hub) : [];
  rows.sort((a, b) => Number(!!a.block) - Number(!!b.block) || b.profitBook - a.profitBook || a.l.id - b.l.id);
  // The ones it can take that pay, up to three; with none that pays, the one that loses least; with none it can take, the
  // first it can't, its chip saying why.
  const open = rows.filter((r) => !r.block);
  const paying = open.filter((r) => Math.round(r.profitBook) > 0).slice(0, 3);
  const best = paying.length ? paying : (open.length ? open : rows).slice(0, 1);
  const held = open.length ? 0 : rows.length - best.length;
  const name = (h: number) => w.net.hubs[h]!.name;
  return (
    <section class="cityact" aria-label={CITY.outOf}>
      <div class="citysechead">
        <div class="grow">
          <h3>{CITY.outOf}</h3>
          {truck ? <p class="small muted">{CITY.forTruck(truckNo(truck.id), TRAILER_NAME[truck.trailer].toLowerCase())}</p> : null}
        </div>
        <Btn
          sm
          class="tap40"
          help="city.board"
          onClick={() => {
            setTab("loads");
            closeCity();
          }}
        >
          {CITY.board}
        </Btn>
      </div>
      {!truck ? (
        <p class="small muted">{CITY.noTruck}</p>
      ) : best.length ? (
        <div class="loadcards citytickets">
          {best.map((r, n) => (
            // The ticket's own tap opens its sheet (Board.tsx openLoad); the board's tab and truck are set first, the pane closes after.
            <div
              key={r.l.id}
              class="cityticket"
              style={{ "--i": n + 1 } as JSX.CSSProperties}
              onClickCapture={() => {
                S.selTruck = truck.id;
                setTab("loads");
              }}
              onClick={closeCity}
            >
              <LoadCard r={r} truck={truck} name={name} i={n} />
            </div>
          ))}
        </div>
      ) : null}
      {held > 0 ? <p class="small muted cityheld">{CITY.held(held)}</p> : null}
      {truck && !best.length ? (
        <p class="small muted">{CITY.noneInReach(TRAILER_NAME[truck.trailer].toLowerCase(), reach, w.net.places[pickupFromPlace(w, truck)]?.name ?? "", pickupFromPlace(w, truck) !== truck.place)}</p>
      ) : null}
      <RunHere hub={hub} />
    </section>
  );
}

/**
 * The truck in view and this city: here, on its way, or elsewhere with the run here priced and Send to (Rates' own press).
 * A city the map hasn't opened yet (freight.openMap) offers no run: it says so, with what opens a city.
 */
export function RunHere({ hub }: { hub: number }): JSX.Element | null {
  const w = S.game!.w;
  const t = truckInView();
  if (!t) return null;
  const no = truckNo(t.id);
  if (t.status === "repositioning" && t.targetHub === hub) return <p class="small cityrun">{CITY.onWay(no)}</p>;
  if (t.hub === hub && t.status === "idle") return <p class="small cityrun">{CITY.isHere(no)}</p>;
  if (freeHub(w, t) === hub) return <p class="small cityrun">{CITY.freeHere(no)}</p>;
  const why = sendWhy(w, t, hub);
  if (why === "closed") return <p class="small muted cityrun cityclosed">{CLOSED.noRun(w.net.hubs[hub]!.name)} {CLOSED.opens}</p>;
  const at = w.net.places[t.place]?.name ?? w.net.hubs[t.hub]!.name;
  // A truck running empty is turned from where it is on the leg (the engine prices that run); it is named by where it is bound.
  const who = t.status === "repositioning" ? CITY.bound(no, w.net.hubs[t.targetHub]!.name) : CITY.at(no, at);
  if (why === "busy") return <p class="small muted cityrun">{CITY.busy(no)}</p>;
  if (why !== null) {
    return (
      <p class="small muted cityrun">
        {who}: {CITY.why[why]}.
      </p>
    );
  }
  const run = emptyRun(w, t, t.hub, hub);
  const name = w.net.hubs[hub]!.name;
  return (
    <div class="cityrun cityrunsend">
      <p class="small">
        <b>{who}</b>
        <span class="muted"> · {PENDING.movePrice(run.mi, run.fd, run.time, run.cash)}</span>
      </p>
      <TwoTap t={t} x={{ ...runTap(w, { hub, mi: run.mi, fd: run.fd, cash: run.cash, pays: paysFrom(w, ownerOf(t), t, hub) }), key: `city:${hub}` }} go={(ev) => sendPress(t, hub, ev)}>
        {(tap) => (
          <Btn sm primary class="tap40" help="city.sendTo" helpArg={name} onClick={tap}>
            {MOVE.sendTo(name)}
          </Btn>
        )}
      </TwoTap>
    </div>
  );
}

/**
 * The company's stamp for the city (records.ts cityRec): the ink ring with the city's name, the day of the first load in or
 * out, the loads each way and the best; an empty dashed ring for a city never worked. Beside it how many cities are stamped.
 */
export function CityStampCard({ hub }: { hub: number }): JSX.Element {
  const w = S.game!.w;
  const c = carrierCo();
  const rec = cityRec(w, c, hub);
  const all = w.net.hubs.length;
  const n = companyLog(w, c)?.cities.size ?? 0;
  const from = olderThanNotes(w, c);
  const none = from !== null ? DEVICE.cityRing : CITY.notYet;
  const name = w.net.hubs[hub]!.name;
  const where = (p: number) => w.net.places[p]?.name ?? "";
  return (
    <section class={cls("citystamp", rec ? "on" : "off")} aria-label={CITY.stampHead} style={{ "--i": 1, "--sw": `${name.length <= 7 ? 14 : name.length <= 10 ? 11 : 9}px` } as JSX.CSSProperties}>
      <div class="citystampmark">
        {rec ? (
          <Stamp word={name.toUpperCase()} id={`city:${hub}`} size={88} />
        ) : (
          <span class="cityring" role="img" aria-label={none}>
            {none}
          </span>
        )}
      </div>
      <div class="citystamptext">
        {rec ? (
          <>
            <b>{from !== null ? DEVICE.cityFirst(shortDate(rec.first)) : CITY.first(shortDate(rec.first))}</b>
            <span class="small">{CITY.outIn(rec.out, rec.in)}</span>
            {rec.best ? <span class="small muted">{CITY.best(fdFull(rec.best.payFd), where(rec.best.from), where(rec.best.to))}</span> : null}
          </>
        ) : (
          <span class="small muted">{from !== null ? DEVICE.cityNone(sinceDate(from)) : CITY.never}</span>
        )}
        <span class="citystampcount small">
          <span class="citystampbar" aria-hidden="true">
            <i style={{ width: `${Math.round((n / Math.max(1, all)) * 100)}%` }} />
          </span>
          {CITY.stamped(n, all)}
        </span>
        <CountedSince day={from} />
      </div>
    </section>
  );
}

/** Who is here: the player's trucks here or on their way, the companies at home here (what Intel shows: names and truck counts), and the trucks in and out as one line. */
export function WhoIsHere({ hub: i }: { hub: number }): JSX.Element {
  const w = S.game!.w;
  const mine = carrierCo().id;
  const count = { here: 0, in: 0, out: 0 };
  for (const t of w.trucks) {
    if (t.status === "retired") continue;
    const k = t.status === "idle" ? (t.hub === i ? "here" : null) : t.targetHub === i && t.hub !== i ? "in" : t.hub === i ? "out" : null;
    if (k) count[k]++;
  }
  const own = myTrucks().filter((t) => (t.status === "idle" && t.hub === i) || (t.status !== "idle" && t.targetHub === i));
  const homes = intelRows(w)
    .filter((r) => r.c.homeHub === i && !r.broker && (r.trucks > 0 || r.c.id === mine))
    .sort((a, b) => Number(b.c.id === mine) - Number(a.c.id === mine) || b.trucks - a.trucks || a.c.id - b.c.id);
  const shown = homes.slice(0, 3);
  return (
    <section class="cityhere" aria-label={CITY.here} style={{ "--i": 2 } as JSX.CSSProperties}>
      <h3>{CITY.here}</h3>
      {own.length ? (
        <div class="cityrow">
          <span class="label">{CITY.yours}</span>
          <span class="citychips">
            {own.map((t) => (
              <button
                type="button"
                key={t.id}
                class="citychip me"
                {...help("city.yourTruck", { arg: String(truckNo(t.id)) })}
                onClick={() => {
                  S.selTruck = t.id;
                  setTab("fleet");
                  closeCity();
                }}
              >
                {CITY.truck(truckNo(t.id), t.hub === i && t.status === "idle")}
              </button>
            ))}
          </span>
        </div>
      ) : null}
      <div class="cityrow">
        <span class="label">{CITY.home}</span>
        {shown.length ? (
          <span class="citychips">
            {shown.map((r) => (
              <button type="button" key={r.c.id} class={cls("citychip", r.c.id === mine && "me")} {...help(r.c.id === mine ? "city.yourCompany" : "city.company", { arg: r.c.name })} onClick={() => openIntel({ card: r.c.id })}>
                <span class="citychipname">{r.c.name}</span>
                <span class="muted num"> {r.c.id === mine ? CITY.you : r.trucks}</span>
              </button>
            ))}
            {homes.length > shown.length ? <span class="small muted">{CITY.more(homes.length - shown.length)}</span> : null}
          </span>
        ) : (
          <span class="small muted">{CITY.homeNone}</span>
        )}
      </div>
      <p class="small muted citytrucks">{CITY.trucksLine(count.here, count.in, count.out)}</p>
    </section>
  );
}

/** Each trailer's rate swing for each month of the year (engine seasonality), from the year's first day. */
function yearSwings(hub: number): { eq: Equipment; swings: number[] }[] {
  const w = S.game!.w;
  const D = w.cfg.time.daysPerSeason;
  const day = Math.floor(clockMin() / 1440);
  const year0 = day - (day % D);
  return EQUIPMENT.map((eq) => ({ eq, swings: MONTHS.map((_, m) => seasonality(w, hub, eq, Math.round(year0 + (m + 0.5) * (D / 12))).rate - 1) }));
}
function monthNowOf(): number {
  const D = S.game!.w.cfg.time.daysPerSeason;
  return Math.min(11, Math.floor((Math.floor(clockMin() / 1440) % D) / (D / 12)));
}

/** The year as one picture: a row of twelve months for each trailer, warm where its rates run high and cool where low, this month ringed; what the city ships under it. */
export function YearPicture({ hub }: { hub: number }): JSX.Element {
  const w = S.game!.w;
  const rows = yearSwings(hub);
  const now = monthNowOf();
  const peak = Math.max(0.01, ...rows.flatMap((r) => r.swings.map(Math.abs)));
  const sectors = (Object.entries(w.net.hubs[hub]!.sectorWeights) as [Sector, number][]).filter(([, v]) => v > 0.005).sort((a, b) => b[1] - a[1]);
  return (
    <section class="cityyear" aria-label={CITY.year} style={{ "--i": 3 } as JSX.CSSProperties}>
      <h3>{CITY.year}</h3>
      <div class="yeargrid">
        <span />
        {/* The quarters' first months named, and this month as Now. */}
        {MONTHS.map((mo, m) => (
          <span key={mo} class={cls("yearmo", m === now && "now")}>
            {m === now ? CITY.now : m % 3 === 0 && Math.abs(m - now) > 1 ? mo : ""}
          </span>
        ))}
        {rows.flatMap(({ eq, swings }, r) => {
          const hi = swings.indexOf(Math.max(...swings));
          const lo = swings.indexOf(Math.min(...swings));
          return [
            <span key={eq} class="yeareq" role="img" aria-label={CITY.yearA11y(TRAILER_NAME[eq], MONTHS[hi]!, MONTHS[lo]!)} title={`${TRAILER_NAME[eq]}: high ${MONTHS[hi]} ${signedPct(swings[hi]!)}, low ${MONTHS[lo]} ${signedPct(swings[lo]!)}`}>
              {TRAILER_SHORT[eq]}
            </span>,
            ...swings.map((s, m) => (
              <i
                key={`${eq}${m}`}
                class={cls("yearcell", s >= 0 ? "hi" : "lo", m === now && "now")}
                style={{ "--a": Math.min(1, Math.abs(s) / peak).toFixed(2), "--d": r * 12 + m } as JSX.CSSProperties}
                title={`${TRAILER_NAME[eq]}, ${MONTHS[m]}: ${Math.abs(s) < 0.01 ? "normal" : signedPct(s)}`}
              />
            )),
          ];
        })}
      </div>
      <p class="small muted yearkey">
        <i class="yearcell hi" style={{ "--a": "1" } as JSX.CSSProperties} />
        {CITY.high}
        <i class="yearcell lo" style={{ "--a": "1" } as JSX.CSSProperties} />
        {CITY.low}
      </p>
      <p class="small cityships">{CITY.ships(sectors.slice(0, 3).map(([s, v]) => `${SECTOR_SHORT[s]} ${pct(v)}`).join(" · "))}</p>
    </section>
  );
}

/** The market's figures: what it ships, how its freight balances, the trucks in and out, the board right now. */
function MarketFigures({ hub: i }: { hub: number }): JSX.Element {
  const w = S.game!.w;
  const hub = w.net.hubs[i]!;
  const day = Math.floor(clockMin() / 1440);
  const sectors = (Object.entries(hub.sectorWeights) as [Sector, number][]).sort((a, b) => b[1] - a[1]);
  const open = openLoadsAt(i);
  const humans = new Set(w.companies.filter(isHuman).map((c) => c.id));
  const mine = S.game!.player?.id ?? -1;
  const count = { here: 0, in: 0, out: 0, hereMine: 0, inMine: 0, outMine: 0, hereAi: 0, inAi: 0, outAi: 0 };
  for (const t of w.trucks) {
    if (t.status === "retired") continue;
    const k = t.status === "idle" ? (t.hub === i ? "here" : null) : t.targetHub === i && t.hub !== i ? "in" : t.hub === i ? "out" : null;
    if (!k) continue;
    count[k]++;
    if (t.companyId === mine) count[`${k}Mine`]++;
    else if (!humans.has(t.companyId)) count[`${k}Ai`]++;
  }
  const share = (w.net.hubs.reduce((s, h) => s + h.weight, 0) && hub.weight / w.net.hubs.reduce((s, h) => s + h.weight, 0)) || 0;
  return (
    <div class="citygrid">
      <Card title="What it ships">
        <div class="muted small">{pct(share)} of the country's freight starts here{hub.isStarter ? " · a starter hub" : ""}.</div>
        {sectors.map(([s, v]) => (
          <div class="sectorrow">
            <span>{SECTOR_NAME[s]}</span>
            <Bar share={v} />
            <span class="num">{pct(v)}</span>
          </div>
        ))}
      </Card>
      <Card title="Freight out vs. in">
        <div class="muted small">How much freight ships out for every load that comes in, by trailer. Above 1, the market produces more than it consumes, so it's easy to reload a truck here.</div>
        {EQUIPMENT.map((eq) => {
          const r = hub.imbalance[eq];
          return (
            <div class="sectorrow">
              <span>{TRAILER_NAME[eq]}</span>
              <Bar share={r / 2} tone={r >= 1.1 ? "var(--accent-success)" : r <= 0.9 ? "var(--accent-danger)" : undefined} />
              <span class="num">
                {r.toFixed(2)} : 1 <span class="muted">{r >= 1.1 ? "produces" : r <= 0.9 ? "consumes" : "balanced"}</span>
              </span>
            </div>
          );
        })}
      </Card>
      <Card title="Trucks">
        <table class="mini">
          <thead>
            <tr>
              <th />
              <th>All</th>
              <th>Mine</th>
              <th>Game-run</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Sitting here</td>
              <td>{count.here}</td>
              <td>{count.hereMine}</td>
              <td>{count.hereAi}</td>
            </tr>
            <tr>
              <td>Inbound</td>
              <td>{count.in}</td>
              <td>{count.inMine}</td>
              <td>{count.inAi}</td>
            </tr>
            <tr>
              <td>Outbound</td>
              <td>{count.out}</td>
              <td>{count.outMine}</td>
              <td>{count.outAi}</td>
            </tr>
          </tbody>
        </table>
        <div class="muted small">
          {count.in > count.out ? "More trucks are heading in than out, so expect a crowded board." : count.out > count.in ? "More trucks are leaving than coming, so expect a quieter board." : "Arrivals match departures."}
        </div>
      </Card>
      <Card title="The board right now">
        <table class="mini">
          <thead>
            <tr>
              <th>Trailer</th>
              <th>Open</th>
              <th>Loads per truck</th>
              <th>Reload</th>
              <th>Season</th>
            </tr>
          </thead>
          <tbody>
            {EQUIPMENT.map((eq, e) => {
              const ratio = w.lastRatioEq[planIndex(i, e)] ?? 1;
              const swing = seasonality(w, i, eq, day).rate - 1;
              const label = reloadLabel(i, eq);
              return (
                <tr>
                  <td>{TRAILER_NAME[eq]}</td>
                  <td>{open.filter((l) => l.equipment === eq).length}</td>
                  <td>{ratio.toFixed(2)}</td>
                  <td class={label === "good" ? "good" : label === "poor" ? "bad" : ""}>{label}</td>
                  <td class={swing > 0.03 ? "good" : swing < -0.03 ? "bad" : ""}>{Math.abs(swing) < 0.01 ? "normal" : signedPct(swing)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

/** The year in figures: each trailer's rate swing month by month, its strongest stretch and its lull. */
function SeasonFigures({ hub }: { hub: number }): JSX.Element {
  const now = monthNowOf();
  return (
    <div class="seasons">
      <div class="muted small">How posted rates compare with the market's yearly average, month by month. Volume moves the same way, so a strong month also has more loads on the board.</div>
      {yearSwings(hub).map(({ eq, swings }) => {
        const hi = swings.indexOf(Math.max(...swings));
        const lo = swings.indexOf(Math.min(...swings));
        const peak = Math.max(0.01, ...swings.map(Math.abs));
        return (
          <div class="seasonrow">
            <div class="seasonname">
              <b>{TRAILER_NAME[eq]}</b>
              <div class="muted small">
                Strongest {MONTHS[hi]} ({signedPct(swings[hi]!)}), lull {MONTHS[lo]} ({signedPct(swings[lo]!)})
              </div>
            </div>
            <div class="seasonbars">
              {swings.map((s, m) => (
                <div class={cls("sbar", m === now ? "now" : "")} title={`${MONTHS[m]}: ${signedPct(s)}`}>
                  <div class="sbarbox">
                    <i class={s >= 0 ? "up" : "down"} style={{ height: `${Math.round((Math.abs(s) / peak) * 48)}%` }} />
                  </div>
                  <span>{MONTHS[m]![0]}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** A town's sprite with its loop, the way the map draws it. */
function TownLoop({ kind, scale }: { kind: TownKind; scale: number }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  const sheet = hasAsset(`towns/${kind}.loop.png`);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const img = new Image();
    img.src = `${ASSETS}towns/${kind}${sheet ? ".loop" : ""}.png`;
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!img.complete || !img.naturalWidth) return;
      const fw = sheet ? img.width / 4 : img.width;
      const fh = sheet ? img.height / 4 : img.height;
      const f = sheet ? Math.floor((now / 1000) * LOOP_FPS) % 16 : 0;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, (f % 4) * fw, Math.floor(f / 4) * fh, fw, fh, 0, 0, cv.width, cv.height);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [kind, sheet]);
  return <canvas ref={ref} class="townpic" width={128 * scale} height={128 * scale} aria-hidden="true" />;
}

export type { Equipment };

/** Where a load leaves you: how long the company's trucks sat here, a day or more each, in the last 60 days (sitlog.ts sitsAt). */
export function CitySat({ hub }: { hub: number }): JSX.Element | null {
  const g = S.game;
  const co = g ? carrierCo() : null;
  const r = g && co ? satShown(g.w, co, hub) : null;
  return r ? <p class="small warn citysat">{citySatWords(g!.w, r)}</p> : null;
}
