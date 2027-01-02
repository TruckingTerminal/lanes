import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { firstLoadLocked, tabLocked } from "../tutorial.js";
import { iconUrl } from "../art.js";
import { iconPiece, KitIcon } from "./KitIcon.js";
import { bumpData, isPhone, openIntel, S, setSheet, setTab, useData, visited } from "../state.js";
import { TABS, tabDef, tabOpen, teaserTabs, type Tab } from "../tabs.js";
import { standingShown } from "../standingui.js";
import { Btn, Panel } from "./bits.js";
import { HelpNote, HelpQ } from "./HelpDoor.js";
import { BROKERAGE, CLOSED } from "../copy.js";
import { hubOpen } from "@lanes/engine";
import { PENDING } from "../copy-pending.js";
import { firstTruckLine } from "../figures.js";
import { FirstTruckVerdictBlock } from "./FirstTruckCard.js";
import { cls, fdFull } from "../format.js";
import { MENUS } from "../copy-menus.js";
import { Julia } from "./Walkthrough.js";
import { Window } from "./Window.js";
import { needs } from "../logic.js";
import { truckInView } from "../marketlens.js";
import { OFFICE_SMALL, OFFICE_TABS, officeLines, TILE_WINDOW } from "../office.js";
import { OFFICE } from "../copy-office.js";
import { kindInView } from "../companies.js";
import { TAB_OWNER } from "../tabowner.js";
import { frontPage } from "../news.js";
import { hubWithState } from "../limitsui.js";
import { openLoadsAt } from "../logic.js";
import { RadioLog } from "./panels/Economy.js";
import { openReport, tabTop } from "./Walkthrough.js";
import { help, type HelpKey } from "../helplines.js";
import { openSchool } from "../school/run.js";
import { SCHOOL } from "../school/words.js";
import { ProDoor } from "./pro/ProPage.js";
import { ReportDoor } from "./pro/ReportDoor.js";

/**
 * A tab's icon: the painted one from the menu atlases (ui/kit.png for the four phone tabs, ui/icons.png for the rest;
 * UX's picks, which retired assets/icons), else the code-drawn one until the atlas is in. `lit`: the active phone tab,
 * which plays its lit loop once and rests lit (the menu system §1.5).
 */
export function TabIcon({ id, size, lit = false }: { id: Tab; size: 24 | 48; lit?: boolean }): JSX.Element {
  return iconPiece(id, lit) ? <KitIcon name={id} size={size} lit={lit} class="tabpic" /> : <img class="px tabpic" width={size} height={size} src={iconUrl(tabDef(id).icon, size === 48 ? 4 : 2)} alt="" />;
}

/** An opened teaser this browser hasn't visited yet: "New" under More. */
export const isNew = (id: Tab): boolean => !visited(id);

/**
 * More as the office: each screen a tile with its painting, its name and one live line from its own figures (office.ts),
 * two across on a phone. What waits on the player is lit by the need dots' rules (a need on that screen, or a screen just
 * opened); the rest is calm. The order is office.ts's and never changes by itself; a screen not yet open is a dim tile
 * that says when it opens, and the Logbook and the Back Lot stay small under Coming soon. Arrow keys move between tiles.
 */
export function More(): JSX.Element {
  useData();
  const g = S.game!;
  const c = g.carrier ?? g.player;
  const view = kindInView(g);
  // With the brokerage in view, the carrier's screens stand under its name and open with the carrier in view (tabowner.ts);
  // its own entry goes, since its desk is in the bar. Each tile is read for the company whose screen it is.
  const desk = view === "brokerage";
  const of = (id: Tab) => (desk && TAB_OWNER[id] === "carrier" ? g.carrier : g.player);
  const hidden = new Set(TABS.filter((t) => t.teaser?.hidden?.()).map((t) => t.id));
  // Standing (UX §1.0): no tile, and no teaser, before the first on-time direct delivery.
  const tiles = OFFICE_TABS.filter((id) => !hidden.has(id) && (id !== "standing" || standingShown(g.w, of(id))) && !(desk && id === "brokerage"));
  const small = OFFICE_SMALL.filter((id) => !hidden.has(id) && !tabOpen(id, g.w, g.player));
  // The small teasers once open take their place at the end of the tiles.
  const all = [...tiles, ...OFFICE_SMALL.filter((id) => !hidden.has(id) && tabOpen(id, g.w, g.player))];
  // The first load's lock (tutorial.ts): a tile it shuts is dim and says when it opens; a tap still says why (setTab).
  const shut = (id: Tab) => !!g.player && tabLocked(g.w, of(id) ?? g.player, id);
  const live = all.filter((id) => tabOpen(id, g.w, of(id)) && !shut(id));
  const lines = c ? officeLines(g.w, { carrier: c, brokerage: g.brokerage, truck: truckInView(), eq: S.ratesEq, view }, live) : new Map<Tab, string | null>();
  // What waits on the player, by screen: the first of Needs you there (ranked) lights its tile and is said in place of the
  // figure, except the very first, which Julia's strip above already says.
  const ranked = needs();
  // With two companies, a need on a screen each has of its own (Finance) lights it only for the company in view.
  const here = ranked.filter((n) => !n.company || (TAB_OWNER[n.tab] ?? view) === n.company);
  const waiting = new Set(here.map((n) => n.tab));
  const said = new Map<Tab, string>();
  for (const n of here) if (n !== ranked[0] && !said.has(n.tab) && n.tab !== ranked[0]!.tab) said.set(n.tab, n.text);
  const tile = (id: Tab, i: number) => {
    const open = tabOpen(id, g.w, of(id));
    const t = tabDef(id).teaser;
    const fresh = open && !!t && isNew(id);
    const line = shut(id) ? MENUS.afterFirstLoad : !open && t ? OFFICE.opens(t.opens(g.w)) : (said.get(id) ?? lines.get(id) ?? null);
    return <Tile key={id} id={id} i={i} line={line} lit={!shut(id) && (waiting.has(id) || fresh)} fresh={fresh && !shut(id)} dim={shut(id) || !open} why={shut(id) ? "shut" : open ? null : "soon"} />;
  };
  const theirs = desk ? all.filter((id) => TAB_OWNER[id] === "carrier") : [];
  const mine = all.filter((id) => !theirs.includes(id));
  return (
    <Panel title="More" screen="more">
      <FindDoors />
      <ProDoor />
      <ReportDoor />
      <nav class="office" aria-label="More" onKeyDown={tileKeys}>
        {mine.map(tile)}
      </nav>
      {theirs.length ? (
        <>
          <h3 class="label">{OFFICE.atCarrier(g.carrier!.name)}</h3>
          <nav class="office" aria-label={OFFICE.atCarrier(g.carrier!.name)} onKeyDown={tileKeys}>
            {theirs.map((id, i) => tile(id, mine.length + i))}
          </nav>
        </>
      ) : null}
      {small.length ? (
        <>
          <h3 class="label">{OFFICE.comingSoon}</h3>
          <div class="officesoon">
            {small.map((id) => (
              <button key={id} type="button" class="osoon" data-tab={id} {...help("more.soon", { arg: tabDef(id).label })} onClick={(ev) => openFromTile(id, ev)}>
                <TabIcon id={id} size={24} />
                <span class="stack">
                  <span>{tabDef(id).label}</span>
                  <span class="small muted">{OFFICE.opens(tabDef(id).teaser!.opens(g.w))}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      ) : null}
    </Panel>
  );
}

/**
 * What a stranger looks for, one tap from More: the CB radio's last lines, the news (Economy's front page, or its teaser with
 * the day it opens) and every city, each opening its page over the map. Doors only: the radio, the news and the cities stay
 * where they are (the map's bubbles, Economy, a tap on the map).
 */
function FindDoors(): JSX.Element {
  const g = S.game!;
  const [open, setOpen] = useState<"radio" | "cities" | null>(null);
  const flip = (k: "radio" | "cities") => setOpen(open === k ? null : k);
  const econ = tabOpen("economy", g.w, g.carrier ?? g.player);
  const fp = econ ? frontPage(g.w) : null;
  const news = econ ? (fp?.headline ?? OFFICE.newsNone) : OFFICE.opens(tabDef("economy").teaser!.opens(g.w));
  return (
    <section class="finddoors" aria-label={OFFICE.find}>
      <div class="findrow" role="group" aria-label={OFFICE.find}>
        <button type="button" class={cls("finddoor", open === "radio" && "on")} aria-expanded={open === "radio"} {...help(open === "radio" ? "more.radioShut" : "more.radio")} onClick={() => flip("radio")}>
          {OFFICE.radio}
        </button>
        <button
          type="button"
          class="finddoor"
          {...help(econ ? "more.news" : "more.newsSoon")}
          onClick={() => {
            setTab("economy");
            tabTop();
          }}
        >
          {OFFICE.news}
        </button>
        <button type="button" class={cls("finddoor", open === "cities" && "on")} aria-expanded={open === "cities"} {...help(open === "cities" ? "more.citiesShut" : "more.cities")} onClick={() => flip("cities")}>
          {OFFICE.cities}
        </button>
        <button type="button" class="finddoor" {...help("more.school")} onClick={openSchool}>
          {SCHOOL.name}
        </button>
      </div>
      {open === "radio" ? <RadioLog open /> : open === "cities" ? <CityList /> : <p class="small muted findnews">{OFFICE.news}: {news}</p>}
    </section>
  );
}

/** Opens a city's page over the map; on a phone the sheet drops to its strip so the page stands in view (as a tap on the map does). */
export function openCityPage(hub: number): void {
  S.cityView = hub;
  S.townView = null;
  if (isPhone()) setSheet("strip");
  bumpData();
}

/**
 * Every city, home first, then by name, with its loads out now; a filter for a name. A tap opens its page. The cities the
 * map hasn't opened yet (freight.openMap) follow the open ones, marked, with no loads count, since they post nothing.
 */
export function CityList(): JSX.Element {
  const g = S.game!;
  const w = g.w;
  const home = (g.carrier ?? g.player)?.homeHub ?? null;
  const [q, setQ] = useState("");
  const all = w.net.hubs.map((_, i) => ({ i, name: hubWithState(w, i) }));
  const want = q.trim().toLowerCase();
  const rows = all
    .filter((x) => !want || x.name.toLowerCase().includes(want))
    .sort((a, b) => (a.i === home ? -1 : b.i === home ? 1 : Number(!hubOpen(w, a.i)) - Number(!hubOpen(w, b.i)) || a.name.localeCompare(b.name)));
  return (
    <div class="citylist">
      <input type="search" class="cityfind" placeholder={OFFICE.cityFilter} aria-label={OFFICE.cityFilter} {...help("more.cityFind")} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      {rows.length ? (
        <ul class="cblist">
          {rows.map((x) => (
            <li key={x.i}>
              <button type="button" class="linkrow cityrow" {...help("more.cityRow", { arg: x.name })} onClick={() => openCityPage(x.i)}>
                <span>
                  {/* Page batch P85a, item 13: a city the open map hasn't opened yet (freight.openMap), in the business picker's words. */}
                  {hubOpen(w, x.i) ? x.name : CLOSED.option(x.name)}
                  {x.i === home ? <span class="muted"> · {OFFICE.cityHome}</span> : null}
                </span>
                {hubOpen(w, x.i) ? <span class="cblistsign">{OFFICE.cityLoads(openLoadsAt(x.i).length)}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p class="muted small">{OFFICE.cityNone}</p>
      )}
    </div>
  );
}

/** One screen's tile: its painting with its icon, its name, and the line worth knowing before it opens. */
function Tile({ id, i, line, lit, fresh, dim, why = null }: { id: Tab; i: number; line: string | null; lit: boolean; fresh: boolean; dim: boolean; why?: "shut" | "soon" | null }): JSX.Element {
  const win = TILE_WINDOW[id];
  // Its help line: the screen's own; a tile the first load shuts, or one not open yet, says so instead.
  const key: HelpKey = why === "shut" ? "more.tileShut" : why === "soon" ? "more.soon" : (TILE_HELP[id] ?? "more.soon");
  return (
    <button type="button" class={cls("otile", lit && "lit", dim && "dim")} style={{ "--i": i } as JSX.CSSProperties} {...help(key, { arg: tabDef(id).label })} onClick={(ev) => openFromTile(id, ev)} data-tab={id} data-need={fresh ? `opened:${id}` : undefined}>
      <span class="otpic" aria-hidden="true">
        {win ? <Window name={win.name} fallback={win.fallback} still class="otwin" /> : null}
      </span>
      <span class="otname">
        <TabIcon id={id} size={24} />
        <span>{tabDef(id).label}</span>
        {fresh ? <span class="newdot">New</span> : lit ? <i class="otdot" aria-label="waiting for you" /> : null}
      </span>
      {line ? <span class="otline small">{line}</span> : null}
    </button>
  );
}

/**
 * A tile's press: opens its screen. Pressed from the keyboard (Enter or Space: a click with no pointer, detail 0), focus
 * goes to the opened screen's Back, or its heading where there is none, once it is drawn; a mouse or touch press leaves
 * focus and the scroll as they are.
 */
function openFromTile(id: Tab, ev: MouseEvent): void {
  if (id === "intel") openIntel({});
  else setTab(id);
  if (ev.detail === 0) setTimeout(focusOpenedScreen, 30);
}

/** Focus on the screen now in the panel: its Back, else its heading; only when focus has nowhere else to be. */
export function focusOpenedScreen(): void {
  if (typeof document === "undefined") return;
  const now = document.activeElement as HTMLElement | null;
  if (now && now !== document.body && now.isConnected) return;
  const shown = (e: HTMLElement) => e.getClientRects().length > 0;
  const back = [...document.querySelectorAll<HTMLElement>(".panelbox .backrow .backbtn")].find(shown);
  const head = [...document.querySelectorAll<HTMLElement>(".panelbox .panel-head h2, .panelbox h2")].find(shown);
  const to = back ?? head;
  if (!to) return;
  if (to === head) to.tabIndex = -1;
  to.focus({ preventScroll: true });
}

/**
 * Back to More from a screen under it (Rack.tsx ScreenBack): focus on the tile the player came from, or More's heading where
 * that tile is gone; only when focus has nowhere else to be (the screen that closed took it), as Back.tsx returnFocus.
 */
export function focusMoreTile(tab: Tab): void {
  if (typeof document === "undefined") return;
  const now = document.activeElement as HTMLElement | null;
  if (now && now !== document.body && now.isConnected && !now.closest(".backbtn")) return;
  const tile = [...document.querySelectorAll<HTMLElement>(`.office [data-tab="${tab}"], .officesoon [data-tab="${tab}"]`)].find((e) => e.getClientRects().length > 0);
  const head = document.querySelector<HTMLElement>("nav.office")?.closest(".stack")?.querySelector<HTMLElement>(":scope > .panel-head h2") ?? null;
  const to = tile ?? head;
  if (!to) return;
  if (to === head) to.tabIndex = -1;
  to.focus({ preventScroll: true });
  to.scrollIntoView?.({ block: "nearest" });
}

/** Each office tile's help line (helplines.ts, help/world.ts). */
const TILE_HELP: Partial<Record<Tab, HelpKey>> = {
  company: "more.tile.company",
  ranks: "more.tile.ranks",
  intel: "more.tile.intel",
  standing: "more.tile.standing",
  staff: "more.tile.staff",
  market: "more.tile.market",
  finance: "more.tile.finance",
  business: "more.tile.business",
  rates: "more.tile.rates",
  economy: "more.tile.economy",
  brokerage: "more.tile.brokerage",
  iuliia: "more.tile.iuliia",
  guide: "more.tile.guide",
  logbook: "more.tile.logbook",
  backlot: "more.tile.backlot",
};

/** Arrow keys move between the tiles: left and right one, up and down a row (as many as stand in the first row). */
function tileKeys(ev: KeyboardEvent): void {
  const keys: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 };
  if (!(ev.key in keys)) return;
  const list = [...(ev.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(".otile")];
  const at = list.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  const cols = Math.max(1, list.filter((el) => el.offsetTop === list[0]!.offsetTop).length);
  const step = Math.abs(keys[ev.key]!) === 2 ? Math.sign(keys[ev.key]!) * cols : keys[ev.key]!;
  const to = list[Math.max(0, Math.min(list.length - 1, at + step))];
  if (!to) return;
  ev.preventDefault();
  to.focus();
}

/**
 * A teaser's card (specs/first-ten-minutes.md, "The teasers"): what it is, when it opens, one line from Julia and one
 * thing that works. Never a dead tap: the Back Lot asks what you'd want there, the others open the road ahead.
 */
export function TeaserCard({ id }: { id: Tab }): JSX.Element {
  const g = S.game!;
  const def = tabDef(id);
  const t = def.teaser!;
  const ask = id === "backlot";
  return (
    <section class="card teaser">
      <header class="teaserhead">
        <TabIcon id={id} size={48} />
        <div>
          <div class="ptitle">
            <h3>{def.label}</h3>
            <HelpQ id="teaser" />
          </div>
          <p class="muted small">Opens {t.opens(g.w)}</p>
        </div>
      </header>
      <HelpNote id="teaser" />
      <p class="small">{t.what}</p>
      {id === "market" && g.player ? <DealerPrice /> : null}
      <div class="caption">
        <Julia mood="idle" size={64} />
        <span class="small">{t.iuliia}</span>
      </div>
      <div class="row">
        {ask ? (
          <Btn sm primary help="more.askIdea" onClick={() => openReport("idea")}>
            Tell us what you'd want here
          </Btn>
        ) : id === "brokerage" ? (
          // The brokerage's working action before its day: what brokers earned (brokerage-rule.md section 7).
          <Btn sm ghost help="more.brokers" onClick={() => openIntel({ brokers: true, sort: "month" })}>
            {BROKERAGE.teaserButton}
          </Btn>
        ) : (
          <Btn sm ghost help="julia.road" onClick={() => { S.guidePage = "roadmap"; setTab("guide"); }}>
            The road ahead
          </Btn>
        )}
      </div>
    </section>
  );
}

/** The Dealer's teaser carries the goal's price (the director, 2026-11-09): what the first truck takes now, and how far. */
function DealerPrice(): JSX.Element {
  const g = S.game!;
  const f = firstTruckLine(g.w, g.player!);
  if (!f) return <p class="small">{PENDING.dealerPriceNone}</p>;
  // Client batch 8a item 57: the Dealer's teaser carries the same verdict as the Dealer's card.
  return <FirstTruckVerdictBlock f={f} />;
}

/** The laptop's teaser row under the nav: the teasers not yet open, dimmed; a click shows the card in the panel. */
export function TeaserRow(): JSX.Element | null {
  useData();
  const g = S.game!;
  if (!g.player || firstLoadLocked(g.w, g.player)) return null;
  const coming = teaserTabs().filter((t) => !tabOpen(t.id, g.w, g.player));
  if (!coming.length) return null;
  return (
    <div class="teaserbar" role="group" aria-label="Coming soon">
      {coming.map((t) => (
        <button key={t.id} type="button" class={S.tab === t.id ? "teaserseg on" : "teaserseg"} aria-pressed={S.tab === t.id} {...help("more.soon", { arg: t.label })} onClick={() => setTab(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
