import type { JSX } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { crewed, hubMiles, standingCard, tierAt, type Company, type Load } from "@lanes/engine";
import { CONTRACT_UX, STANDING, STANDING_UX } from "../copy-standing.js";
import { cls, fdFull, hhmm, weekdayDate } from "../format.js";
import { kitData } from "../menuart.js";
import { bandAt, cardUx, countingLoads, firstCallFor, firstCallsFor, ladderFoot, ladderRows, milestoneAt, moveGroups, nearestLine, nextReviewT, perkHad, perkPlain, sheetLine, standingShown, wallUx, type Mover, type WallCell } from "../standingui.js";
import { whenAt } from "../windowsui.js";
import { bumpData, me, order, S, setTab, toast, useData } from "../state.js";
import { openLoadOf } from "./WhatNow.js";
import { Btn, Muted, Panel } from "./bits.js";
import { ProgressBar } from "./panels/Rolling.js";
import { ContractsCard } from "./panels/Contracts.js";
import { cellStyle } from "./KitIcon.js";
import { Window } from "./Window.js";
import { checkMissedMoments } from "./HeroMoment.js";
import { BackButton } from "./Back.js";
import { HelpNote, HelpQ } from "./HelpDoor.js";
import { help } from "../helplines.js";

/**
 * Standing with a market's shippers on the page (standing.ts), to UX's spec (ux-next-screens-2026-11-15.md part 1):
 * the Standing screen under More (§1.3), the card (§1.1), the ladder sheet (§1.2), the load sheet's line (§1.4) and the
 * first-call cards (§1.5). Nothing shows before the first on-time direct delivery (§1.0).
 */

/**
 * The tier's badge (§1.7): the kit's `tier-N` piece (the art role's ten, no digit painted on them); before it lands, the
 * band's master at the size with a code row of dots counting the tier within its band; with no kit at all, a pill.
 */
export function TierBadge({ tier, band, size = 48 }: { tier: number; band: "approved" | "preferred" | "core"; size?: number }): JSX.Element {
  const k = kitData();
  const own = k?.badges?.pieces?.[`tier-${tier}`];
  const label = `${STANDING.band[band]}, tier ${tier}`;
  if (k && own) {
    return (
      <span class="tierbadge" data-band={band} role="img" aria-label={label}>
        <span class="kicon" style={cellStyle(k.badges, own, size)} aria-hidden="true" />
      </span>
    );
  }
  const master = k?.badges?.pieces?.[band];
  if (k && master) {
    const within = band === "core" ? tier - 8 : band === "preferred" ? tier - 4 : tier;
    const slots = band === "core" ? 2 : 4;
    return (
      <span class="tierbadge stack" data-band={band} role="img" aria-label={label}>
        <span class="kicon" style={cellStyle(k.badges, master, size)} aria-hidden="true" />
        <span class="tierdots" aria-hidden="true">
          {Array.from({ length: slots }, (_, i) => (
            <i key={i} class={i < within ? "lit" : ""} />
          ))}
        </span>
      </span>
    );
  }
  return (
    <span class="tierbadge pill" data-band={band} role="img" aria-label={label}>
      {tier}
    </span>
  );
}

/**
 * A market's shield: the tier's painted badge, its number on its own dark ground at the foot, a small mark when it is rising
 * or slipping; pale, with no number, for a market never worked.
 */
export function Shield({ tier, band, size, trend, none }: { tier: number; band: "approved" | "preferred" | "core"; size: number; trend?: "rising" | "steady" | "slipping"; none?: boolean }): JSX.Element {
  return (
    <span class={cls("shpshield", none && "none")} style={{ "--s": `${size}px` } as JSX.CSSProperties}>
      <TierBadge tier={none ? 1 : tier} band={band} size={size} />
      {none ? null : <span class="shptier num">{tier}</span>}
      {!none && trend === "rising" ? (
        <span class="shptrend up" aria-hidden="true">
          ▲
        </span>
      ) : !none && trend === "slipping" ? (
        <span class="shptrend down" aria-hidden="true">
          ▼
        </span>
      ) : null}
    </span>
  );
}

/** Opens a market's ladder sheet (§1.2). */
export function openLadder(hub: number): void {
  S.ladder = hub;
  bumpData();
}

/** Opens a market's city page, where its loads out wait for the truck in view. */
function openCityOf(hub: number): void {
  S.ladder = null;
  S.cityView = hub;
  S.townView = null;
  bumpData();
}

/** The button to a market's loads out: how many that would count are posted now, or the city alone with none. */
function LoadsOutButton({ hub, posted, primary }: { hub: number; posted: number; primary?: boolean }): JSX.Element {
  const m = S.game!.w.net.hubs[hub]!.name;
  return (
    <span class="row shploads">
      <Btn sm primary={primary} class="tap40" help="standing.loadsOut" helpArg={m} onClick={() => openCityOf(hub)}>
        {posted > 0 ? STANDING_UX.mover.loads(posted, m) : STANDING_UX.ladderLoads(m)} ›
      </Btn>
      {posted > 0 ? null : <span class="small muted">{STANDING_UX.mover.loadsNone}</span>}
    </span>
  );
}

/** Who is about to move: one market, what it takes and by when, what it opens or keeps, its count against the floor. */
function MoverCard({ x, i }: { x: Mover; i: number }): JSX.Element {
  const have = Math.round(x.bar[0] * 10) / 10;
  return (
    <div class={cls("standingcard shpmover", x.kind !== "up" && "risk")} data-hub={x.hub} style={{ "--i": i } as JSX.CSSProperties}>
      <button type="button" class="shpmovertop" {...help("standing.ladder", { arg: x.market })} onClick={() => openLadder(x.hub)}>
        <Shield tier={x.tier} band={x.band} size={52} />
        <span class="stack grow">
          <span class="shpmarket">{x.market}</span>
          <strong class="shphead">{x.head}</strong>
          <span class="small shpsub">{x.sub}</span>
        </span>
      </button>
      <div class="shpbar">
        <ProgressBar share={x.bar[1] > 0 ? x.bar[0] / x.bar[1] : 1} tone={x.kind === "up" ? undefined : "var(--accent-warn)"} label={x.kind === "decay" ? STANDING_UX.mover.decayBar(have, x.bar[1]) : STANDING_UX.ladderHave(String(have), x.bar[1], x.kind === "up" ? x.tier + 1 : x.tier)} />
        <span class="small muted num">
          {x.kind === "decay" ? STANDING_UX.mover.decayBar(have, x.bar[1]) : `${have}/${x.bar[1]}`}
        </span>
      </div>
      <LoadsOutButton hub={x.hub} posted={x.posted} primary={i === 0} />
    </div>
  );
}

/** The steps the next review takes as things stand: one line, each market's shield, a tap opens its ladder. */
function ReviewLine({ soon }: { soon: Mover[] }): JSX.Element {
  const w = S.game!.w;
  return (
    <div class="shpreview">
      <span class="small">{STANDING_UX.atReview(weekdayDate(Math.floor(nextReviewT(w) / w.cfg.time.gameMinutesPerDay)))}</span>
      <span class="row shpreviewlist">
        {soon.map((x) => (
          <button type="button" key={x.hub} class="shpsoon" aria-label={`${x.market}: ${x.sub}`} {...help("standing.soon", { arg: x.market })} onClick={() => openLadder(x.hub)}>
            <Shield tier={x.tier + 1} band={bandAt(x.tier + 1)} size={26} />
            <span class="small">{x.market}</span>
          </button>
        ))}
      </span>
    </div>
  );
}

/** The wall's key, in one line: the three shields and their tiers, the rising mark, the pale shield. */
function WallKey(): JSX.Element {
  const k = STANDING_UX.wallKey;
  return (
    <p class="shpkey small muted">
      <Shield tier={2} band="approved" size={18} /> {k.approved} <Shield tier={6} band="preferred" size={18} /> {k.preferred} <Shield tier={10} band="core" size={18} /> {k.core} <span class="shptrend up inline">▲</span> {k.rising} <Shield tier={1} band="approved" size={18} none /> {k.none}
    </p>
  );
}

/** The wall: every market as a shield, who is about to move first; a tap opens its ladder. */
function ShieldWall({ cells }: { cells: WallCell[] }): JSX.Element {
  return (
    <div class="shpwall">
      {cells.map((x, i) => (
        <button type="button" key={x.hub} class="shpcell" data-state={x.state} data-hub={x.hub} aria-label={x.label} {...help(x.tier === null ? "standing.cellNone" : "standing.cell", { arg: x.market })} onClick={() => openLadder(x.hub)} style={{ "--i": Math.min(i, 30) } as JSX.CSSProperties}>
          <Shield tier={x.tier ?? 1} band={x.band} size={34} trend={x.trend} none={x.tier === null} />
          <span class="shpcode">{x.code}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * More → Standing, the shippers screen: who is about to move (a step about to be lost first), every market as a shield on
 * the wall, then contracts, what is offered and what is held. The rules' foot in a fold.
 */
export function StandingScreen(): JSX.Element {
  useData();
  const g = S.game!;
  const c = me();
  const w = g.w;
  // §1.6: a moment missed while away plays once, here, at the first free moment while the screen is open.
  useEffect(() => checkMissedMoments());
  // Steps the next review takes as things stand are one line; the cards are for what a load or two would change.
  const { soon, cards: movers } = moveGroups(w, c);
  const wall = wallUx(w, c);
  return (
    <Panel title={STANDING_UX.tab} screen="standing" right={<span class="small muted num">{STANDING_UX.worked(wall.worked, w.net.hubs.length)}</span>} win={<Window name="shp-office" fallback="office" />}>
      <div class="shpscreen">
        <section class="shpmoves" aria-label={STANDING_UX.movesHead}>
          <h3 class="label">{STANDING_UX.movesHead}</h3>
          {soon.length ? <ReviewLine soon={soon} /> : null}
          {movers.length ? movers.map((x, i) => <MoverCard key={x.hub} x={x} i={i} />) : <p class="small shpnone">{nearestLine(w, c)}</p>}
        </section>
        <section class="shpwallsec" aria-label={STANDING_UX.wallHead}>
          <h3 class="label">{STANDING_UX.wallHead}</h3>
          <ShieldWall cells={wall.cells} />
          <WallKey />
        </section>
        <section class="shpcontracts" aria-label={CONTRACT_UX.head}>
          <h3 class="label">{CONTRACT_UX.head}</h3>
          <ContractsCard c={c} />
        </section>
        <details class="fold cockfold shphow">
          <summary {...help("standing.how")}>{STANDING_UX.howFold}</summary>
          <p class="small muted">{ladderFoot(w)}</p>
        </details>
      </div>
    </Panel>
  );
}

/** §1.3, Company: the shields of the markets worked, the most pressing first, with All markets. */
export function CompanyStandingCard({ c }: { c: Company }): JSX.Element | null {
  useData();
  const w = S.game!.w;
  // §1.6: or here, on the Company card.
  useEffect(() => checkMissedMoments());
  if (!standingShown(w, c)) return null;
  const cells = wallUx(w, c).cells.filter((x) => x.tier !== null).slice(0, 8);
  if (!cells.length) return null;
  return (
    <>
      <ShieldWall cells={cells} />
      <button type="button" class="linkish small standinglink" {...help("standing.all")} onClick={() => setTab("standing")}>
        {STANDING_UX.allMarkets} ›
      </button>
    </>
  );
}

/**
 * §1.2: the ladder sheet: the market's shield and where the player stands, then the ten steps, 10 at the top, each with its
 * floors, what it opens in plain words and what the player has had from it; the loads out of the market under them.
 */
export function LadderSheet(): JSX.Element | null {
  useData();
  const g = S.game;
  const hub = S.ladder;
  const you = useRef<HTMLDivElement>(null);
  useEffect(() => you.current?.scrollIntoView({ block: "center" }), [hub]);
  if (!g?.player || hub === null) return null;
  const c = me();
  const w = g.w;
  const rows = ladderRows(w, c, hub);
  const tier = tierAt(w, c, hub);
  const card = standingCard(w, c, hub);
  const m = w.net.hubs[hub]!.name;
  const worked = !!c.standing?.[hub];
  const close = () => {
    S.ladder = null;
    bumpData();
  };
  const have = card ? Math.round(Math.max(0, card.score) * 10) / 10 : 0;
  return (
    <div class="heroscrim ladderscrim" role="dialog" aria-label={STANDING.title(m)} onClick={close}>
      <div class="herocard laddersheet" onClick={(ev) => ev.stopPropagation()}>
        <div class="row shpladhead">
          <BackButton kind="close" onBack={close} />
          <Shield tier={tier} band={bandAt(tier)} size={64} trend={card?.trend} none={!worked} />
          <div class="stack grow">
            <strong class="shpladname">{STANDING.title(m)}</strong>
            <span class="small">{worked && card ? `${STANDING.band[card.band]} · ${STANDING_UX.line2(card.tier, STANDING.trend[card.trend])}` : STANDING_UX.wallNone(m)}</span>
            {card?.next ? <span class="small muted">{STANDING_UX.ladderHave(String(have), card.next.loads, card.next.tier)}</span> : null}
          </div>
          <HelpQ id="standing.ladder" />
        </div>
        <HelpNote id="standing.ladder" />
        <div class="shpladrows">
          {rows.map((r) => {
            const perk = milestoneAt(w, r.tier);
            const had = perk && (r.state === "you" || r.state === "reached") ? perkHad(w, c, hub, perk) : null;
            return (
              <div key={r.tier}>
                {r.heading ? <p class="label">{r.heading}</p> : null}
                <div ref={r.state === "you" ? you : undefined} class={`ladderrow ${r.state}`} data-band={r.band}>
                  <Shield tier={r.tier} band={r.band} size={30} />
                  <span class="stack grow">
                    <span class="small num">{r.floors}</span>
                    {perk ? <span class="small shpperk">{perkPlain(w, perk, hub)}</span> : null}
                    {had ? <span class="small good">{had}</span> : null}
                  </span>
                  {r.state === "next" ? <span class="small muted">{STANDING_UX.ladderNext}</span> : null}
                  {r.state === "you" ? <span class="shpyou">{STANDING_UX.ladderYou}</span> : null}
                </div>
              </div>
            );
          })}
        </div>
        <LoadsOutButton hub={hub} posted={countingLoads(w, c, hub)} primary />
        <details class="fold cockfold shphow">
          <summary {...help("standing.how")}>{STANDING_UX.howFold}</summary>
          <p class="small muted">{ladderFoot(w)}</p>
        </details>
      </div>
    </div>
  );
}

/** §1.4 line 1: under the poster, what the load builds (the badge at 24), or that a broker's builds none. */
export function SheetStandingLine({ c, l }: { c: Company; l: Load }): JSX.Element | null {
  const line = sheetLine(S.game!.w, c, l);
  if (!line) return null;
  return (
    <p class="small row standingline">
      {line.tier !== null ? <TierBadge tier={line.tier} band={line.band} size={24} /> : null}
      <span>{line.text}</span>
    </p>
  );
}

/** §1.5's Pass. The director's sprint §14: it costs nothing and the load stays bookable on the board, so it needs no Confirm. */
export function passFirstCall(c: Company, l: Load, _ev?: MouseEvent): void {
  const m = S.game!.w.net.hubs[l.origin]!.name;
  void c;
  S.declinedCalls.add(l.id);
  void order({ type: "decline_tender", loadId: l.id }, STANDING.firstCallDeclined(m)).then((r) => {
    if (!r.ok) S.declinedCalls.delete(l.id);
    else toast(STANDING.firstCallDeclined(m));
    bumpData();
  });
}

/** Opens a first call on the board's sheet, for the player's idle truck of its trailer nearest the market. */
function openCall(c: Company, l: Load): void {
  const w = S.game!.w;
  const fleet = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.trailer === l.equipment && crewed(t));
  const idle = fleet.filter((t) => t.status === "idle").sort((a, b) => hubMiles(w, a.hub, l.origin) - hubMiles(w, b.hub, l.origin) || a.id - b.id)[0];
  const t = idle ?? fleet[0];
  if (t) openLoadOf(t.id, l.id);
}

/** §1.5: the first-call cards pinned above the board, soonest deadline first, each with Open and Pass. */
export function FirstCallCards({ c }: { c: Company }): JSX.Element | null {
  const w = S.game!.w;
  if (!standingShown(w, c)) return null;
  const calls = firstCallsFor(w, c);
  if (!calls.length) return null;
  return (
    <>
      {calls.map((l) => {
        const m = w.net.hubs[l.origin]!.name;
        const until = hhmm(l.tenderUntil);
        const tier = tierAt(w, c, l.origin);
        return (
          <div class="loadcard firstcallcard stack" key={l.id} data-firstcall={l.id}>
            <div class="row">
              <TierBadge tier={tier} band={tier >= 9 ? "core" : tier >= 5 ? "preferred" : "approved"} size={32} />
              <strong class="small grow">{STANDING_UX.callHead(m, until)}</strong>
            </div>
            <span class="small">{STANDING_UX.callLane(w.net.places[l.originPlace]!.name, w.net.places[l.destPlace]!.name, Math.round(l.miles).toLocaleString("en-US"), fdFull(l.bookNow * l.miles), l.latestPickupT !== undefined ? whenAt(w, l.latestPickupT, true) : null)}</span>
            <div class="row">
              <Btn primary sm help="standing.callOpen" helpArg={m} onClick={() => openCall(c, l)}>
                {STANDING_UX.callOpen}
              </Btn>
              <Btn sm help="standing.callPass" act="decline_tender" helpArg={m} onClick={(ev) => passFirstCall(c, l, ev)}>
                {STANDING_UX.callPass}
              </Btn>
            </div>
            <span class="muted small">{STANDING_UX.callFoot(until, m)}</span>
          </div>
        );
      })}
    </>
  );
}

/** The load sheet's first-call line (§1.5: the sheet carries the call's terms; Book or bid is the answer, Pass is here). */
export function FirstCallLine({ c, l }: { c: Company; l: Load }): JSX.Element | null {
  const call = firstCallFor(S.game!.w, c, l);
  if (!call) return null;
  return (
    <div class="firstcall row">
      <p class="small grow">{STANDING.firstCallLine(call.market, call.until)}</p>
      <Btn sm ghost help="standing.callPass" act="decline_tender" helpArg={call.market} onClick={(ev) => passFirstCall(c, l, ev)}>
        {STANDING_UX.callPass}
      </Btn>
    </div>
  );
}

/** §1.3, the city pane's Market tab: one line for a market where the player has a scorecard; a tap opens its ladder. */
export function CityStandingLine({ hub }: { hub: number }): JSX.Element | null {
  const g = S.game;
  const c = g?.player;
  if (!g || !c || !standingShown(g.w, c) || !c.standing?.[hub]) return null;
  const x = cardUx(g.w, c, hub);
  if (!x) return null;
  return (
    <button type="button" class="linkish small row standingline" {...help("standing.ladder", { arg: g.w.net.hubs[hub]!.name })} onClick={() => openLadder(hub)}>
      <TierBadge tier={x.tier} band={x.band} size={24} />
      <span>{STANDING_UX.cityLine(x.bandWord, x.tier)}</span>
    </button>
  );
}

/** For Money's offers (§1.3): the badge beside a tier-9 or dedicated-lane offer. */
export function OfferBadge({ hub }: { hub: number }): JSX.Element | null {
  const g = S.game;
  const c = g?.player;
  if (!g || !c || !standingShown(g.w, c)) return null;
  const tier = tierAt(g.w, c, hub);
  return <TierBadge tier={tier} band={tier >= 9 ? "core" : tier >= 5 ? "preferred" : "approved"} size={32} />;
}

/** Unused by any screen until UX's empty state needs it: a market's card with nothing to show yet. */
export const standingNone = (): JSX.Element => <Muted small>{STANDING.companyNone}</Muted>;
