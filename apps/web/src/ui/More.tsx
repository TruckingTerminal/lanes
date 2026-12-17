import type { JSX } from "preact";
import { firstLoadLocked, tabLocked } from "../tutorial.js";
import { iconUrl } from "../art.js";
import { iconPiece, KitIcon } from "./KitIcon.js";
import { bumpData, openIntel, S, setTab, useData, visited } from "../state.js";
import { TABS, tabDef, tabOpen, teaserTabs, type Tab } from "../tabs.js";
import { standingShown } from "../standingui.js";
import { Btn, Panel } from "./bits.js";
import { BROKERAGE } from "../copy.js";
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
    return <Tile key={id} id={id} i={i} line={line} lit={!shut(id) && (waiting.has(id) || fresh)} fresh={fresh && !shut(id)} dim={shut(id) || !open} />;
  };
  const theirs = desk ? all.filter((id) => TAB_OWNER[id] === "carrier") : [];
  const mine = all.filter((id) => !theirs.includes(id));
  return (
    <Panel title="More">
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
              <button key={id} type="button" class="osoon" onClick={() => setTab(id)}>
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

/** One screen's tile: its painting with its icon, its name, and the line worth knowing before it opens. */
function Tile({ id, i, line, lit, fresh, dim }: { id: Tab; i: number; line: string | null; lit: boolean; fresh: boolean; dim: boolean }): JSX.Element {
  const win = TILE_WINDOW[id];
  return (
    <button type="button" class={cls("otile", lit && "lit", dim && "dim")} style={{ "--i": i } as JSX.CSSProperties} onClick={() => (id === "intel" ? openIntel({}) : setTab(id))} data-need={fresh ? `opened:${id}` : undefined}>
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
          <h3>{def.label}</h3>
          <p class="muted small">Opens {t.opens(g.w)}</p>
        </div>
      </header>
      <p class="small">{t.what}</p>
      {id === "market" && g.player ? <DealerPrice /> : null}
      <div class="caption">
        <Julia mood="idle" size={64} />
        <span class="small">{t.iuliia}</span>
      </div>
      <div class="row">
        {ask ? (
          <Btn sm primary onClick={() => { S.reportKind = "idea"; S.reporting = true; bumpData(); }}>
            Tell us what you'd want here
          </Btn>
        ) : id === "brokerage" ? (
          // The brokerage's working action before its day: what brokers earned (brokerage-rule.md section 7).
          <Btn sm ghost onClick={() => openIntel({ brokers: true, sort: "month" })}>
            {BROKERAGE.teaserButton}
          </Btn>
        ) : (
          <Btn sm ghost onClick={() => { S.guidePage = "roadmap"; setTab("guide"); }}>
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
        <button key={t.id} type="button" class={S.tab === t.id ? "teaserseg on" : "teaserseg"} aria-pressed={S.tab === t.id} title={`${t.label}: opens ${t.teaser!.opens(g.w)}`} onClick={() => setTab(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
