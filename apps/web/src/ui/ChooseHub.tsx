import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { hubs as HUBS } from "@lanes/data";
import { closedHubRefusal, hubOpen, type World } from "@lanes/engine";
import { CLOSED, defaultName, FIRST_ENTRY, HUB_CARD, NAMING, STARTERS } from "../copy.js";
import { PENDING } from "../copy-pending.js";
import { cls, fd } from "../format.js";
import { FLEET_START_EXTRA_FD, GAME_CONFIG, type StartKind } from "../game.js";
import { H } from "../handlers.js";
import { clearsNear, rateShown } from "../board.js";
import { allFine, allThin, hubFacts, moodLine, youngMarketLine, rankStarters, seasonReading } from "../hubcard.js";
import { iuliiaFirst, iuliiaFirstOver } from "../iuliia.js";
import { bumpData, clockMin, isPhone, S, TEST_BUILD, useData, type EntryStage } from "../state.js";
import { Btn, Card } from "./bits.js";
import { Julia, IuliiaLine, SaidLine } from "./Walkthrough.js";
import { flyTo } from "../mapview.js";
import { freeName, NAME_TAKEN, nameTaken } from "../names.js";
import { ASSETS, hasAsset } from "../mapart.js";
import { Portrait } from "./Loop.js";
import { NameField, nameOf } from "./fields.js";
import type { PortraitMood } from "../portrait.js";
import { BackRow } from "./Back.js";
import { ClosedCityLine } from "./CityPane.js";
import { HelpNote, HelpQ, NoteHead } from "./HelpDoor.js";
import { help } from "../helplines.js";
import { mayStart, startWaits } from "../server/boot.js";

/**
 * The first entry (specs/first-ten-minutes.md, S1, draft 4): the world before a home. No company exists yet, so
 * everything here reads the world alone (hubcard.ts); the sheet walks from Julia's welcome to the three ringed
 * starters, a hub's card and its board (read-only), then the company's name, and the company joins on Start.
 */

/** Whether this page is choosing a hub: a test world before its company, or a live writer with no company and no join sent. */
export function choosing(): boolean {
  const g = S.game;
  if (!g || g.player) return false;
  if (g.kind === "test") return true;
  // The server's page keeps the choice while the connection is gone, with what was typed; Start waits (startWaits).
  return (globalThis.__LANES_SERVER__ ? mayStart() : g.writer) && !!S.platform.uid && !g.pending().some((r) => r.a.type === "join");
}

/** A starter hub, open or not. */
const anyStarter = (id: string): boolean => HUBS.some((h) => h.id === id && h.isStarter);
/** A hub the map hasn't opened yet (freight.openMap; none with the map off). */
const isClosed = (id: string): boolean => !!S.game && closedHubRefusal(S.game.w, id) !== null;
/** A hub a company may start at now: a starter hub, and open (every starter with the map off). */
const isStarter = (id: string): boolean => anyStarter(id) && !isClosed(id);
/** The starters a company may start at today, by name (freight.openMap: the open ones). */
const openStarterNames = (w: World): string[] => w.net.starterIdx.filter((i) => isStarter(w.net.hubs[i]!.id)).map((i) => w.net.hubs[i]!.name);
/**
 * The three ringed hubs: the starters with the best freight right now (hubcard.ts rankStarters), ranked once when the
 * choice opens and kept for it, so the rings don't move under the player's thumb.
 */
export const ringedHubs = (): number[] => {
  S.entry.rings ??= rankStarters(S.game!.w).slice(0, 3);
  return S.entry.rings;
};

/** The server's page: what is filled in on the name's screen, for when a start that didn't get through brings it back. */
const EMPTY = { hub: -1, typed: "", look: null as "m" | "f" | null };
let filled = EMPTY;

function go(stage: EntryStage, hub: number | null = S.entry.hub): void {
  filled = EMPTY;
  S.entry = { ...S.entry, stage, hub };
  if (hub !== null) S.selHub = hub;
  S.sheet = stage === "card" || stage === "board" || stage === "all" ? "full" : "half";
  bumpData();
  // Each step opens at its top, its Back and her line first, not at the last step's scroll.
  if (typeof requestAnimationFrame !== "undefined") requestAnimationFrame(() => document.querySelectorAll<HTMLElement>(".panelbox, .sheetbody").forEach((b) => (b.scrollTop = 0)));
}
/** A hub tapped on the map before there is a company opens its card (mapview.ts calls this). */
export function openHubCard(hub: number): void {
  go("card", hub);
}

/**
 * A city picked from the three: the map flies there and the naming opens under it, the sheet at half so the city shows
 * (a tap on a ringed city on the map does the same, mapview.ts).
 */
export function pickHome(hub: number): void {
  flyTo(hub);
  go("name", hub);
}

export function ChooseHub(): JSX.Element {
  useData();
  const { stage, hub } = S.entry;
  // Her intro is one line over the three cities now; its beats stay behind her chevron there.
  if (stage === "welcome" || stage === "home") return <Home />;
  // Her line for these screens sits above them: the caption strip has nothing to say before a company exists.
  // Each screen past the three has its one way back at its top left (ui/Back.tsx), above her line: the hub's board back to
  // the hub's card, the rest back to the three.
  // Keyed by the step, so each Back is new with its step and hands focus back to what opened that step.
  const toThree = <BackRow key={stage} to={HUB_BACK.three} onBack={() => go("home")} />;
  if (stage === "all") return <>{toThree}<IuliiaLine /><AllHubs /></>;
  if (hub === null) return <Home />;
  if (stage === "card") return <>{toThree}<IuliiaLine /><HubCard hub={hub} /></>;
  if (stage === "board") return <><BackRow key="board" to={S.game!.w.net.hubs[hub]!.name} onBack={() => go("card", hub)} /><IuliiaLine /><ReadOnlyBoard hub={hub} /></>;
  return <><BackRow key="name" to={HUB_BACK.three} onBack={() => go("home", null)} /><Naming hub={hub} /></>;
}

/** Where the hub choice's Back goes, in its words. */
const HUB_BACK = { three: "Julia's three picks" };

/** Julia at 64 px with one line, the rest behind her chevron, and what to do about it. */
function Say({ line, more = [], mood = "wave", children }: { line: string; more?: readonly string[]; mood?: PortraitMood; children?: JSX.Element | (JSX.Element | null)[] | null }): JSX.Element {
  return (
    <div class="stack entrysay">
      <div class="iuliiasay slim">
        <Julia mood={mood} size={64} />
        <SaidLine line={line} more={more} />
      </div>
      {children}
    </div>
  );
}

/** The country's reading, once under a list of hubs (hubcard.ts moodLine), while it's booming or slumping: the hubs' own lines lead. */
function MoodLine(): JSX.Element | null {
  const line = moodLine(S.game!.w);
  // The director's ruling 22: a young market's sentence under the country line, by the world's age.
  const young = youngMarketLine(S.game!.w);
  return line || young ? (
    <>
      {line ? <p class="muted small">{line}</p> : null}
      {young ? <p class="muted small">{young}</p> : null}
    </>
  ) : null;
}

function HubRow({ hub }: { hub: number }): JSX.Element {
  const w = S.game!.w;
  const name = w.net.hubs[hub]!.name;
  // A city the map hasn't opened yet (freight.openMap): marked in the page's closed words, with no season line, since it
  // posts nothing; its help line says what its card shows.
  if (!hubOpen(w, hub)) {
    return (
      <button type="button" class="hubrow closed" {...help("hub.rowClosed", { arg: name })} onClick={() => go("card", hub)}>
        <b>{CLOSED.option(name)}</b>
      </button>
    );
  }
  // Page batch P92, item 3: the season line for the trailers the company in view runs (hubcard.ts cardTrailers).
  const f = hubFacts(w, hub, S.game!.player);
  return (
    <button type="button" class="hubrow" {...help("hub.row", { arg: f.name })} onClick={() => go("card", hub)}>
      <b>{f.name}</b>
      {f.character ? <span class="small">{f.character}</span> : null}
      {/* The hub's own line; the country's is said once, under the list (the diaries: it printed on all 60). */}
      <span class="muted small">{f.season}</span>
    </button>
  );
}

/** One of the three: the city's name large and one line on what it's like; a tap lands there and asks for a name. */
function HubPick({ hub, i }: { hub: number; i: number }): JSX.Element {
  const h = S.game!.w.net.hubs[hub]!;
  const line = STARTERS[h.id]?.short ?? hubFacts(S.game!.w, hub).character;
  // On a laptop's console each of the three carries its city's painting, by day or by night as the clock stands.
  const hour = (clockMin() / 60) % 24;
  const pic = isPhone() ? null : [`cityviews/${h.id}-${hour >= 6 && hour < 19 ? "day" : "night"}.png`, `cityviews/${h.id}.png`].find(hasAsset);
  return (
    <button type="button" class={cls("hubpick", pic && "withpic")} style={{ "--i": i } as JSX.CSSProperties} {...help("hub.pick", { arg: h.name })} onClick={() => pickHome(hub)}>
      {pic ? <img class="px hubpickpic" src={`${ASSETS}${pic}`} alt="" /> : null}
      <b>{h.name}</b>
      {line ? <span class="small">{line}</span> : null}
      <span class="hubgo" aria-hidden="true">›</span>
    </button>
  );
}

function Home(): JSX.Element {
  const w = S.game!.w;
  // Where none of the three reads more than thin (hubcard.ts allThin), she says so in place of "I checked"; where they are
  // mixed, some under good (allFine), she says they are the best there is, without "I checked".
  const thin = allThin(w, ringedHubs());
  const fine = !thin && allFine(w, ringedHubs());
  // Behind her chevron: the intro's beats, the rings' rule and the country's reading, as she used to say them.
  const more = [...FIRST_ENTRY.intro, thin ? FIRST_ENTRY.homeThin : FIRST_ENTRY.home, ...[moodLine(w), youngMarketLine(w)].filter((x): x is string => !!x)];
  return (
    <>
    <NoteHead id="hub.three" />
    <Say line={thin ? FIRST_ENTRY.pickThin : fine ? FIRST_ENTRY.pick : FIRST_ENTRY.pickMixed} more={more}>
      <div class="hubpicks">
        {ringedHubs().map((i, n) => (
          <HubPick key={i} hub={i} i={n} />
        ))}
      </div>
      <div class="row">
        <Btn ghost help="hub.all" onClick={() => go("all")}>
          {FIRST_ENTRY.allHubs}
        </Btn>
      </div>
    </Say>
    </>
  );
}

function AllHubs(): JSX.Element {
  const w = S.game!.w;
  useEffect(() => iuliiaFirst("hub:all"), []);
  // The starters first, in the rings' order, then every other open city busiest first, then the cities the map hasn't
  // opened yet (freight.openMap) by name.
  const rings = ringedHubs();
  const starters = [...rings, ...rankStarters(w).filter((i) => !rings.includes(i))];
  const others = w.net.hubs.map((_, i) => i).filter((i) => !starters.includes(i));
  const rest = others.filter((i) => hubOpen(w, i)).map((i) => ({ i, posted: hubFacts(w, i).posted })).sort((a, b) => b.posted - a.posted || a.i - b.i);
  const shut = others.filter((i) => !hubOpen(w, i)).sort((a, b) => w.net.hubs[a]!.name.localeCompare(w.net.hubs[b]!.name) || a - b);
  const order = [...starters.map((i) => ({ i })), ...rest, ...shut.map((i) => ({ i }))];
  return (
    <div class="stack">
      <div class="ptitle">
        <h3 class="label">{FIRST_ENTRY.allHubsHeader}</h3>
        <HelpQ id="hub.all" />
      </div>
      <HelpNote id="hub.all" />
      <div class="hubrows">
        {order.map(({ i }) => (
          <HubRow key={i} hub={i} />
        ))}
      </div>
      <MoodLine />
    </div>
  );
}

function HubCard({ hub }: { hub: number }): JSX.Element {
  const w = S.game!.w;
  const id = w.net.hubs[hub]!.id;
  const starter = isStarter(id);
  const closed = isClosed(id);
  // Julia on a card's first opening (iuliia-lines.md, first entry): a closed city first, then a thin month, else ringed,
  // starter or neither.
  useEffect(() => {
    const thin = seasonReading(w, hub) < w.cfg.ui.season.thinUnder;
    // Opened from All hubs, its line ("sorted by today's freight") gives way to the card's own.
    iuliiaFirstOver("hub:all", closed ? "hub:closed" : thin ? "hub:thin" : ringedHubs().includes(hub) ? "hub:ringed" : starter ? "hub:starter" : "hub:other", `hub:${hub}`);
  }, [hub]);
  // A city the map hasn't opened yet (freight.openMap): the engine's own words on what opens it lead, naming the open cities
  // nearest by road; no market figures, character line, board or young-market line, since it posts nothing. A closed
  // starter names the starters open today.
  if (closed) {
    return (
      <div class="stack hubcard-full hubcard-closed">
        <NoteHead id="hub.card" title={w.net.hubs[hub]!.name} level={2} />
        <ClosedCityLine hub={hub} />
        {anyStarter(id) ? <p class="muted small">{NAMING.startOpen(openStarterNames(w))}</p> : null}
      </div>
    );
  }
  // Page batch P92, item 3: the season line for the trailers the company in view runs (hubcard.ts cardTrailers).
  const f = hubFacts(w, hub, S.game!.player);
  const group = (title: string, lines: string[]) => (
    <Card title={title}>
      {lines.map((l) => (
        <p class="small" key={l}>
          {l}
        </p>
      ))}
    </Card>
  );
  return (
    <div class="stack hubcard-full">
      <NoteHead id="hub.card" title={f.name} level={2} />
      {f.character ? <p>{f.character}</p> : null}
      {f.seasons ? (
        f.seasons.map((l) => (
          <p class="muted" key={l}>
            {l}
          </p>
        ))
      ) : (
        <p class="muted">{f.season}</p>
      )}
      {/* The country's reading on its own line, after the hub's own (client batch 6). */}
      {f.country ? <p class="muted small">{f.country}</p> : null}
      {f.young ? <p class="muted small">{f.young}</p> : null}
      {group(HUB_CARD.freightNow, f.freight)}
      {/* No Intel link here (Jeff, 2026-11-04): before a company the sheet is the hub choice and nothing leaves it. */}
      {group(HUB_CARD.whosHere, f.whosHere)}
      {group(HUB_CARD.costs, f.costs)}
      {group(HUB_CARD.outbound, [f.outbound])}
      <div class="row pinned">
        <Btn help="hub.seeBoard" helpArg={f.name} onClick={() => go("board", hub)}>{HUB_CARD.seeBoard}</Btn>
        {starter ? (
          <Btn primary help="hub.startHere" helpArg={f.name} onClick={() => go("name", hub)}>
            {HUB_CARD.startHere}
          </Btn>
        ) : (
          <span class="muted small">{NAMING.notStarter(f.name)}</span>
        )}
      </div>
    </div>
  );
}

/** The hub's board as S2 will show it, read-only: no profit, no Book or Bid until there's a company to bid with. */
function ReadOnlyBoard({ hub }: { hub: number }): JSX.Element {
  const w = S.game!.w;
  useEffect(() => iuliiaFirst("hub:board", `hubBoard:${hub}`), [hub]);
  const name = (i: number) => w.net.hubs[i]!.name;
  const loads = [...w.loads.values()].filter((l) => l.status === "open" && l.equipment === "van" && l.origin === hub).sort((a, b) => b.bookNow - a.bookNow);
  return (
    <div class="stack">
      <NoteHead id="hub.board" title={name(hub)} />
      {loads.map((l) => (
        <div class="loadcard ro" key={l.id}>
          <div>
            {S.game!.w.net.places[l.originPlace]!.name} → {S.game!.w.net.places[l.destPlace]!.name} · {Math.round(l.miles).toLocaleString("en-US")} mi
          </div>
          <div class="small">
            {fd(l.bookNow * l.miles)} FD · {rateShown(l, l.bookNow)}/mi · 0 mi empty · usually clears near {rateShown(l, clearsNear(S.game!.w, l))}/mi
          </div>
        </div>
      ))}
      <p class="muted small">{HUB_CARD.boardFooter}</p>
      {isStarter(w.net.hubs[hub]!.id) ? (
        <div class="row pinned">
          <Btn primary help="hub.startHere" helpArg={name(hub)} onClick={() => go("name", hub)}>
            {HUB_CARD.startHere}
          </Btn>
        </div>
      ) : null}
    </div>
  );
}

/** Client batch 8b item 9: a typed name of only spaces is no name (refused, never replaced without a word). */
export const blankName = (typed: string | null): boolean => typed !== null && typed.trim() === "";

function Naming({ hub }: { hub: number }): JSX.Element {
  const h = S.game!.w.net.hubs[hub]!;
  // The player round of 2026-11-24: the box starts empty with the suggestion as its placeholder, so the first key starts the
  // name (typing added to the suggestion, and the browser's limit cut the result unseen).
  const was = filled.hub === hub ? filled : EMPTY;
  const [typed, setTyped] = useState(was.typed);
  const [blank, setBlank] = useState(false);
  /** The name that was another company's when Start was pressed. */
  const [taken, setTaken] = useState<string | null>(null);
  const [start, setStart] = useState<StartKind>("oo");
  // The owner's look: none picked until the player taps one; without a pick the owner keeps the man's portrait.
  const [look, setLook] = useState(was.look);
  if (globalThis.__LANES_SERVER__) filled = { hub, typed, look };
  const wait = globalThis.__LANES_SERVER__ ? startWaits() : null;
  // The writer's name for the hub, or "{city} Freight" for a starter the writer hasn't named yet.
  const first = defaultName(h.id) || `${h.name} Freight`;
  const suggestion = globalThis.__LANES_SERVER__ ? freeName(S.game!.w, first) : first;
  const field = nameOf(typed, suggestion);
  const submit = (ev: Event) => {
    ev.preventDefault();
    // Client batch 8b item 9: only spaces is refused as an empty name is, never replaced without a word.
    if (blankName(typed === "" ? null : typed)) return setBlank(true);
    // Past the limit the count under the box is red, and nothing is cut.
    if (field.over) return;
    if (globalThis.__LANES_SERVER__) {
      const is = nameTaken(S.game!.w, field.name);
      setTaken(is ? field.name : null);
      if (is) return;
    }
    H.choose(field.name, h.id, TEST_BUILD ? start : "oo", look ?? "m");
  };
  // One field with her name for the company in it already, the owner's face beside it, and Start under it: nothing has to
  // be typed. The two starts, each in one line, come after; owner-operator is chosen until the player picks the other.
  return (
    <form class="stack namingform" onSubmit={submit}>
      <NoteHead id="hub.name" />
      <div class="iuliiasay slim">
        <Julia mood="point" size={64} />
        <SaidLine line={NAMING.line(h.name)} more={[NAMING.lineMore, ...(STARTERS[h.id]?.character ? [STARTERS[h.id]!.character] : [])]} />
      </div>
      <div class="field namefield">
        <label class="label" for="cname">
          {NAMING.field}
        </label>
        <div class="namerow">
          <div class="namebox">
            <NameField
              id="cname"
              typed={typed}
              suggestion={suggestion}
              onTyped={(text) => {
                setTyped(text);
                setBlank(false);
              }}
            />
          </div>
          {/* The owner keeps face 1 of the look picked here (assets.ts driverFace). */}
          <div class="row lookpick" role="radiogroup" aria-label={NAMING.you}>
            {(["m", "f"] as const).map((l) => (
              <button type="button" key={l} role="radio" aria-checked={look === l} aria-label={l === "m" ? NAMING.lookM : NAMING.lookF} class={cls("lookbtn", look === l && "on")} {...help("hub.look")} onClick={() => setLook(l)}>
                <Portrait file={`driver-${l}1`} />
              </button>
            ))}
          </div>
        </div>
        {blank ? <p class="bad small">{PENDING.nameBlank}</p> : null}
        {globalThis.__LANES_SERVER__ && taken !== null && taken === field.name ? <p class="bad small" role="alert">{NAME_TAKEN}</p> : null}
      </div>
      {/* Start right under the name: one tap, whatever is below left as it is. */}
      <div class="row pinned">
        <Btn primary type="submit" help="hub.start" helpArg={h.name} disabled={wait !== null} shut={wait} say>
          {NAMING.start(h.name)}
        </Btn>
      </div>
      {TEST_BUILD ? (
        // QA item 8: the radios were announced by their value, "on"; each carries its name, and the pair its group's.
        <div class="field startpick" role="radiogroup" aria-label={NAMING.howYouStart}>
          <span class="label">{NAMING.howYouStart}</span>
          <div class="startchoices">
            <label class={cls("choice", start === "oo" && "on")}>
              <input type="radio" name="start" value="oo" aria-label={NAMING.ownerOperator} {...help("hub.startOo")} checked={start === "oo"} onChange={() => setStart("oo")} />
              <span>
                <b>{NAMING.ownerOperator}</b>
                <span class="small">{NAMING.ownerOperatorNote}</span>
              </span>
            </label>
            <label class={cls("choice", start === "fleet" && "on")}>
              <input type="radio" name="start" value="fleet" aria-label={NAMING.smallFleet} {...help("hub.startFleet")} checked={start === "fleet"} onChange={() => setStart("fleet")} />
              <span>
                <b>{NAMING.smallFleet}</b>
                <span class="small">{NAMING.smallFleetNote(fd(GAME_CONFIG.company.startingGrantFd + FLEET_START_EXTRA_FD))}</span>
              </span>
            </label>
          </div>
        </div>
      ) : null}
      <div class="row nameback">
        <Btn sm ghost help="hub.about" helpArg={h.name} onClick={() => go("card", hub)}>
          {NAMING.about(h.name)}
        </Btn>
      </div>
    </form>
  );
}
