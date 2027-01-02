import { HeroMoment } from "./HeroMoment.js";
import { LadderSheet, StandingScreen } from "./Standing.js";
import { ScreenWindow } from "./Window.js";
import type { JSX } from "preact";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import { iuliiaFirst } from "../iuliia.js";
import { ExplainSheet } from "./Explain.js";
import { hhmm, realUntil } from "../format.js";
import { H } from "../handlers.js";
import { bumpData, isLate, isPhone, isUnsure, S, setTab, useData } from "../state.js";
import { navOf, tabLabel, tabOpen, teaserTabs, type Tab } from "../tabs.js";
import { kindInView, navFor, switchWhenFormed } from "../companies.js";
import { Book, BrokerageTab, BrokerMoney, Carriers } from "./panels/Brokerage.js";
import { Btn, Card } from "./bits.js";
import { BackRow } from "./Back.js";
import { NoteHead } from "./HelpDoor.js";
import { personBack, personBackTo } from "./Person.js";
import type { HelpKey } from "../helplines.js";
import { ChooseHub, choosing } from "./ChooseHub.js";
import { focusMoreTile, isNew, More, TabIcon, TeaserCard } from "./More.js";
import { IuliiaPanel, ReportCard, StepMoment, tabTop } from "./Walkthrough.js";
import { CaptionStrip } from "./CaptionStrip.js";
import { Business } from "./panels/Business.js";
import { Company } from "./panels/Company.js";
import { Dealer } from "./panels/Dealer.js";
import { Economy } from "./panels/Economy.js";
import { Finance } from "./panels/Finance.js";
import { Fleet } from "./panels/Fleet.js";
import { callDot } from "../yourcall.js";
import { CALL } from "../copy-call.js";
import { Guide, HELP_HOME } from "./panels/Guide.js";
import { Intel, intelBack } from "./panels/Intel.js";
import { Ranks } from "./panels/Ranks.js";
import { Loads } from "./panels/Board.js";
import { Logbook } from "./panels/Logbook.js";
import { Money } from "./panels/Money.js";
import { Rates } from "./panels/Rates.js";
import { Staff } from "./panels/Staff.js";
import { ConfirmSheet } from "./Confirm.js";
import { LimitsSheet } from "./LimitsUI.js";
import { tabLocked } from "../tutorial.js";
import { TUTORIAL } from "../copy.js";
import { FirstLoad } from "./Walkthrough.js";
import { School } from "../school/School.js";
import { schoolOpen } from "../school/run.js";
import { FeeShutLine, feesPageOpen, feesShown } from "./FeeNotice.js";
import { FeesPage } from "./panels/Fees.js";
import { ProPage } from "./pro/ProPage.js";
import { ReportBack, ReportPage } from "./pro/ReportPro.js";
import { proPageOpen, reportAside, reportOpen } from "./pro/route.js";
import { WATCH } from "../copy-server.js";
import { mayStart, noticeNow } from "../server/boot.js";
import type { LiveSession } from "../shared/session.js";

/** Each tab's panel (tabs.ts holds the order, labels, icons and teasers). A Record, so a tab can't be added without one. */
const PANELS: Record<Tab, () => JSX.Element> = {
  fleet: () => <Fleet />,
  loads: () => <Loads />,
  // The brokerage in view has its own Money (brokerage-ux.md section 2). The Fees page, the Pro page and Pro's letter are inner pages of it.
  money: () => (feesPageOpen() && feesShown() ? <FeesPage /> : proPageOpen() ? <ProPage /> : reportOpen() ? <ReportPage /> : kindInView(S.game!) === "brokerage" ? <BrokerMoney /> : <Money />),
  more: () => <More />,
  iuliia: () => <IuliiaPanel />,
  guide: () => <Guide />,
  company: () => <Company />,
  ranks: () => <Ranks />,
  intel: () => <Intel />,
  standing: () => <StandingScreen />,
  staff: () => <Staff />,
  market: () => <Dealer />,
  rates: () => <Rates />,
  logbook: () => <Logbook />,
  finance: () => <Finance />,
  economy: () => <Economy />,
  business: () => <Business />,
  // Opens with its layer's switch; the panel comes with the layer.
  backlot: () => <TeaserCard id="backlot" />,
  brokerage: () => <BrokerageTab />,
  book: () => <Book />,
  carriers: () => <Carriers />,
};

/** The screens whose presses start work or spend money: while the fees stop the company, each says so at its head (FeeShutLine). */
const FEE_SHUT_TABS: readonly Tab[] = ["fleet", "loads", "company", "staff", "market", "rates", "logbook", "finance", "business", "brokerage", "book", "carriers", "standing"];

/** Tabs a page with no company can still read. */
const WATCHABLE: readonly Tab[] = ["more", "iuliia", "guide", "company", "intel", "rates", "economy"];

/**
 * The nav: Truck · Loads · Money · More, or the brokerage's Book · Carriers · Money · More when it's in view (a
 * segmented control on the laptop, the bottom bar on a phone; the
 * stylesheet places it). More lights for every tab under it; a dot when an opened teaser is new.
 */
export function Nav(): JSX.Element | null {
  useData();
  const g = S.game!;
  // No nav before a company (S1): the world is to look at, and the sheet is the hub choice.
  if (choosing()) return null;
  const on = navOf(S.tab);
  // The first load's lock (tutorial.ts): Money and More dim until it; a tap on one says why (setTab).
  const locked = (id: Tab) => !!g.player && tabLocked(g.w, g.player, id);
  const moreNew = !!g.player && teaserTabs().some((t) => tabOpen(t.id, g.w, g.player) && isNew(t.id));
  // On a phone a nav tap raises the sheet: half for most, full for Loads (specs/first-ten-minutes.md).
  // Page batch P16, item 3: a tab the player opens here opens at its top, or with Julia's step for it under the bar
  // (Walkthrough.tsx tabTop). Navigation with a target of its own (a need's card, Julia's "See your dispatcher", the
  // board's Back) calls setTab itself and keeps its target.
  const phone = isPhone();
  return (
    <nav class="tabs" aria-label="Tabs">
      {navFor(g).map((id, i) => (
        <Btn key={id} on={id === on} class={locked(id) ? "locked" : undefined} label={locked(id) ? `${tabLabel(id, g.w, g.player)}: ${TUTORIAL.lockedTitle}` : undefined} help={locked(id) ? "nav.locked" : NAV_HELP[id] ?? "nav.more"} helpArg={tabLabel(id, g.w, g.player)} onClick={() => goTab(id)}>
          <TabIcon id={id} size={phone ? 24 : 48} lit={id === on} />
          <span>{tabLabel(id, g.w, g.player)}</span>
          {phone ? null : <kbd class="tabkey" aria-hidden="true">{NAV_KEYS[i]}</kbd>}
          {id === "more" && moreNew ? <span class="navdot" aria-label="something new" /> : null}
          {id === "loads" && S.result && !S.result.seen ? <span class="navdot" aria-label="a bid result" /> : null}
          {id === "fleet" && on !== "fleet" && callDot() ? <span class="navdot" aria-label={CALL.dot} /> : null}
          {id === "money" && S.moneyDot ? <span class="navdot" aria-label={S.moneyDot === "invoice" ? "a new invoice" : "pay landed"} /> : null}
        </Btn>
      ))}
    </nav>
  );
}

/** Each nav tab's help line. */
const NAV_HELP: Partial<Record<Tab, HelpKey>> = { fleet: "nav.fleet", loads: "nav.loads", money: "nav.money", more: "nav.more", book: "nav.book", carriers: "nav.carriers" };

/** The keys that open the nav's four tabs on a laptop, in its order (main.tsx): Truck, Loads, Money, More. */
export const NAV_KEYS = ["T", "L", "M", "O"] as const;

/** A nav tab opened by a tap or its key. */
export function goTab(id: Tab): void {
  // The producer's amendment (page batch P16): a tab tap raises the sheet and never lowers it; a sheet dragged to full
  // height dropped to half at each tab tap, and the tab opened on a third of the screen.
  // Wave 8: on a phone the panel gets the room: Truck opens with the map folded to its strip, the truck in view there.
  if (isPhone()) S.sheet = id === "loads" || id === "fleet" || S.sheet === "full" ? "full" : "half";
  setTab(id);
  tabTop();
}

/** The nav tab a key opens (T, L, M or O by NAV_KEYS), or null: none before a company, or for any other key. */
export function navKeyTab(key: string): Tab | null {
  const g = S.game;
  if (!g?.player || choosing()) return null;
  const i = NAV_KEYS.indexOf(key.toUpperCase() as (typeof NAV_KEYS)[number]);
  return i < 0 ? null : navFor(g)[i] ?? null;
}

/** The laptop's console: the nav over the panel, framed, standing over the map's right side. */
export function SideRack(): JSX.Element {
  return (
    <aside class="side console" aria-label="Console">
      <div class="rackbar">
        <Nav />
      </div>
      <RackBody />
    </aside>
  );
}

/**
 * Client batch 6 (QA, laptop at 1024×768): the panel box's height was the window less a fixed 200 px, but what sits above
 * it (the bar, the nav, the teaser row, Julia's caption) runs taller, so its bottom, and the load sheet's pinned Book now
 * and Bid with it, sat about 164 px below the window until the page scrolled. Its top on the page, measured, sets
 * `--boxtop`, and page.html caps the box at the window less that: its bottom, and whatever is pinned to it, in view.
 * Not on a phone, whose box has no cap (page.html): the measure forced a layout in every redraw, about a sixth of the
 * phone board's first draw at the producer's 6× slowdown (2026-11-15).
 */
function panelTop(el: HTMLDivElement | null): void {
  if (!el || isPhone()) return;
  const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY));
  const v = `${top}px`;
  if (el.style.getPropertyValue("--boxtop") !== v) el.style.setProperty("--boxtop", v);
}

/** What the nav opens: Julia's caption, and the tab's panel or its teaser card. On a phone the sheet holds this. */
export function RackBody(): JSX.Element {
  useData();
  switchWhenFormed();
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => panelTop(box.current));
  useEffect(() => {
    const f = () => panelTop(box.current);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const g = S.game!;
  // Before a company the sheet is the hub choice whatever the tab (Jeff, 2026-11-04: a tap elsewhere lost it); locked, a tab outside the lock reads as Truck.
  const picking = choosing();
  const tab: Tab = g.player && tabLocked(g.w, g.player, S.tab) ? "fleet" : S.tab;
  const watching = !g.player && !WATCHABLE.includes(tab);
  const under = !picking && navOf(tab) === "more" && tab !== "more";
  // A screen one of the buttons in Pro's letter opened: its way back is to the letter, in place of More.
  const aside = !picking && reportAside();
  const open = tabOpen(tab, g.w, g.player);
  // Julia on a screen's first visit in a sitting (iuliia-lines.md): its own line, or the closed-teaser line.
  useEffect(() => {
    if (watching || !g.player) return;
    if (open) iuliiaFirst(`${tab}:first`, `tab:${tab}`);
    else iuliiaFirst("teaser:closed", `teaser:${tab}`);
  }, [tab, open, watching]);
  return (
    <>
      <CaptionStrip />
      <ExplainSheet />
      <ConfirmSheet />
      <LimitsSheet />
      <HeroMoment />
      <LadderSheet />
      <div class="panelbox" ref={box}>
        {/* The school (school/School.tsx), opened from the menu or More, stands in the panel's place until its Back. */}
        {schoolOpen() ? <School /> : <>
        {/* The menu system §1.3: the screen's window, above everything in its panel. */}
        <ScreenWindow tab={tab} picking={picking} />
        {/* A screen under More: its way back at the top left, under its painting (ui/Back.tsx). */}
        {aside ? <ReportBack /> : under ? <ScreenBack tab={tab} /> : null}
        <ReportCard key={S.reportKind} />
        {/* Batch M1 (the player's pass): while What now?'s answer is open it stands in for her step card, one Julia card
            at a time, never one over the other. */}
        {open && !watching ? <>{S.whatNow ? null : <StepMoment />}<FirstLoad /></> : null}
        {open && !watching && !picking && FEE_SHUT_TABS.includes(tab) ? <FeeShutLine broker={tab === "brokerage" || tab === "book" || tab === "carriers"} /> : null}
        {picking ? <ChooseHub /> : watching ? <WatchPanel /> : open ? PANELS[tab]() : <TeaserCard id={tab} />}
        </>}
      </div>
    </>
  );
}

/**
 * The way back of a screen under More, at its top left: to More, or, from a page inside the screen (a Help topic or page,
 * a company's page on Intel, a person's page on Staff), to the screen's own front or wherever that page was opened from.
 * One Back, never two.
 */
export function ScreenBack({ tab }: { tab: Tab }): JSX.Element {
  const g = S.game!;
  if (tab === "guide" && S.guidePage !== HELP_HOME) {
    return (
      <BackRow
        key="guide"
        to={GUIDE_FRONT}
        onBack={() => {
          S.guidePage = HELP_HOME;
          bumpData();
          document.querySelector(".panelbox")?.scrollTo(0, 0);
        }}
      />
    );
  }
  if (tab === "staff" && S.person.id !== null) return <BackRow key={`person:${S.person.id}`} to={personBackTo()} onBack={personBack} />;
  if (tab === "intel" && S.intel.card !== null) return <BackRow key={`intel:${S.intel.card}`} to={S.intel.back ? tabLabel(S.intel.back, g.w, g.player) : tabLabel("intel", g.w, g.player)} onBack={intelBack} />;
  // Back to More puts focus on the screen's tile (More.tsx focusMoreTile), once More is drawn, before Back's own return.
  return (
    <BackRow
      key={`more:${tab}`}
      to="More"
      onBack={() => {
        setTab("more");
        setTimeout(() => focusMoreTile(tab), 30);
      }}
    />
  );
}
/** Help's front, as its Back names it. */
const GUIDE_FRONT = "All help";

/** On the server's page, where nobody only watches: the join on its way, or what keeps the player from joining now. */
function ServedWatchPanel({ lw }: { lw: LiveSession }): JSX.Element {
  const join = lw.pending().find((r) => r.a.type === "join");
  const joining = join !== undefined;
  const n = noticeNow(); // it stands over the game with the rest (ui/App.tsx ServerNotice)
  const say = join && isUnsure(join) && mayStart() ? WATCH.unsure : join && isLate(join) && mayStart() ? WATCH.saved : n && n.kind !== "offline" ? WATCH.over : joining ? WATCH.registering : WATCH.waiting;
  return (
    <div class="stack">
      <h2>The live world</h2>
      <Card title={say.title}>
        <p>{say.text}</p>
      </Card>
      <p class="muted">Tap a city on the map to see its open loads on the Loads tab.</p>
    </div>
  );
}

/** For a page with no company on screen: joining, watching from another tab, or a viewer who can't play. */
export function WatchPanel(): JSX.Element {
  const lw = S.live!;
  if (globalThis.__LANES_SERVER__) return <ServedWatchPanel lw={lw} />;
  const joining = lw.pending().find((r) => r.a.type === "join");
  return (
    <div class="stack">
      <NoteHead id="watch" title="The live world" level={2} />
      {joining ? (
        <Card title="Registering your company">
          <p>
            Your leased truck will be ready at {hhmm(joining.at)}, in {realUntil(lw.msUntil(joining.at))}.
          </p>
        </Card>
      ) : lw.lease === "busy" ? (
        <Card title="Open in another tab">
          <p>Your company is running in another tab or on another device. This one only watches.</p>
          <div class="row">
            <Btn primary help="watch.takeover" onClick={H.takeover}>
              Play here instead
            </Btn>
          </div>
        </Card>
      ) : lw.lease === "denied" ? (
        <Card title="Watching">
          <p>You can watch the live world. To run a company in it, ask the owner to share this page with you as a Contributor.</p>
        </Card>
      ) : (
        <Card title="Watching">
          <p>Sign in to claude.ai to run a company.</p>
        </Card>
      )}
      <p class="muted">Tap a city on the map to see its open loads on the Loads tab.</p>
    </div>
  );
}
