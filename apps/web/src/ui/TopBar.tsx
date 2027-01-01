import { costChip, costChipText, onCostChip } from "../moneymotion.js";
import { KitIcon } from "./KitIcon.js";
import { MENUS } from "../copy-menus.js";
import { motion, MOTIONS, setMotion, type Motion } from "../motion.js";
import { setSoundLevel, soundLevel, SOUND_LEVELS, type SoundLevel } from "../sound.js";
import { RADIO_WORDS, radioOn, setRadioOn } from "../radio.js";
import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { companyAccount, type Company } from "@lanes/engine";
import { cls, fdFull, hhmm, shortDate, weekday } from "../format.js";
import { BROKERAGE, CHIP, FIRST_ENTRY, NEEDS } from "../copy.js";
import { HELD_BESIDE } from "../copy-cockpit.js";
import { PAYDAY } from "../copy-payday.js";
import { heldHow, heldTowardTruck } from "../finance.js";
import { PENDING } from "../copy-pending.js";
import { hasTwo, kindInView, switchCompany, type CompanyKind } from "../companies.js";
import { H } from "../handlers.js";
import { carrierNow, needs as waiting, nextRoundHour, openNeed } from "../logic.js";
import { bumpData, clockMin, fsActive, fsEnabled, S, setTab, SPEEDS, toggleFullscreen, truckWords, useData, useTick } from "../state.js";
import { Badge, Btn } from "./bits.js";
import { FIXES } from "../copy-fixes.js";
import { TwoTap } from "./SitsUI.js";
import { choosing } from "./ChooseHub.js";
import { PixelMark, type MarkName } from "./PixelMark.js";
import { Window } from "./Window.js";
import { bookStates } from "./panels/Brokerage.js";
import { DESK } from "../copy-broker.js";
import { SERVER_WORDS } from "../copy-server.js";
import { TILE_WINDOW } from "../office.js";
import { openReport } from "./Walkthrough.js";
import { help, type HelpKey } from "../helplines.js";
import { BackButton } from "./Back.js";
import { openWiki, wikiBase } from "../wikilink.js";
import { openSchool } from "../school/run.js";
import { FeeNotice } from "./FeeNotice.js";
import { PRO } from "../copy-pro.js";
import { openPro, proHere } from "./pro/route.js";

/**
 * The top strip (specs/first-ten-minutes.md, Layout): the clock, cash, a dot counting what needs you, and "≡". The test
 * build adds its speeds: one joined control on a laptop, a picker on a phone. One row, 44 px, on both.
 */
/** The authority record's last line, its trucks by the player's numbers (truckWords). */
const authorityLast = (c: Company): string | null => {
  const text = c.authority.record.at(-1)?.text;
  return text ? truckWords(text) : null;
};

export function TopBar(): JSX.Element {
  useData();
  const g = S.game!;
  const w = g.w;
  const c = g.player;
  const bal = c ? w.ledger.balance(companyAccount(c.id)) : 0;
  // Page batch P92, item 2: what is held toward the company's leased truck, under the cash while any is held (finance.ts
  // heldTowardTruck); the cash figure itself is unchanged.
  const held = c ? heldTowardTruck(w, c) : null;
  const needs = waiting();
  // Before a company (S1): the date, the clock and the next round, and nothing that belongs to a company yet.
  if (choosing()) {
    return (
      <header class="topbar">
        <Clock long />
        <span class="muted">{FIRST_ENTRY.nextRound(nextRoundHour())}</span>
        <span class="grow" />
        <Menu />
      </header>
    );
  }
  return (
    <>
    <header class={cls("topbar", hasTwo(g) && `co-${kindInView(g)}`)}>
      <CompanySwitch />
      {/* On a laptop, the company's mark and name lead the bar (a tap opens Company); with two, the switch names it. */}
      {c && !hasTwo(g) ? (
        <button type="button" class="coname-bar laptop-only" {...help("top.company", { arg: c.name })} onClick={() => setTab("company")}>
          <KitIcon name="company" size={32} />
          <span class="coname">{c.name}</span>
        </button>
      ) : null}
      <Clock />
      {c ? (
        <span class={held ? "cashwrap withheld" : "cashwrap"}>
          {/* The figure has a fixed box (rule 4.1) and swaps in place; the glow happens behind it, the chip under it. */}
          <span class={cls("cash num", bal < 0 && "bad")} style={{ minWidth: "9ch" }}>{fdFull(bal)}<span class={cls(Math.abs(bal) >= 1e6 && "laptop-only")}> FD</span></span>
          {held ? (
            // The profit chip's short words on a phone, the pay card's on a laptop; a tap opens Money.
            <button type="button" class="cashheld num" aria-label={HELD_BESIDE.aria(CHIP.heldRow, fdFull(held.heldFd))} {...help("top.held", { arg: heldHow(w, held) })} onClick={() => setTab("money")}>
              <span class="phone-only">{CHIP.held(fdFull(held.heldFd))}</span>
              <span class="laptop-only">{PAYDAY.held(`${fdFull(held.heldFd)} FD`)}</span>
            </button>
          ) : null}
          <CostChip />
        </span>
      ) : choosing() ? null : <Badge>Watching</Badge>}
      {needs.length ? <NeedsButton /> : null}
      {/* The player's long runs, item 9 (a bare "AUTHORITY REVOKED"): the pill says why (the authority's own record, its
          last line) and opens Company, where the record is. */}
      {c && c.authority.status !== "active" ? (
        <button type="button" class="badge alert authpill" aria-label={FIXES.authorityWhy(authorityLast(c))} {...help(c.authority.status === "revoked" ? "top.authRevoked" : "top.authSuspended")} onClick={() => setTab("company")}>
          {/* On a phone the pill says one word, so the speed and ≡ stay on a 375 px screen (its aria-label says why). */}
          {c.authority.status === "revoked" ? <><span class="laptop-only">Authority revoked</span><span class="phone-only">Revoked</span></> : "Suspended"}
        </button>
      ) : null}
      {g.kind === "live" && g.broken ? <Badge tone="alert" title={globalThis.__LANES_SERVER__ ? SERVER_WORDS.broken : g.broken.reason}>World stopped</Badge> : null}
      <span class="grow" />
      {g.kind === "test" ? <Speeds /> : null}
      <Menu />
    </header>
    {/* QA's 0.24.1 replay, item 4: the watching tab says so for as long as it watches, not in a toast alone. */}
    {g.kind === "test" && S.testWatching ? <div class="watchbar" role="status">{PENDING.testWatching}</div> : null}
    <FeeNotice />
    </>
  );
}

/** Each company's picture in the switch: the carrier's yard, the brokerage's desk (the tiles' own, office.ts). */
const COMPANY_WINDOW: Record<CompanyKind, { name: string; fallback?: string }> = { carrier: TILE_WINDOW.business!, brokerage: TILE_WINDOW.brokerage! };
/** What a company is doing now, whichever is in view: the carrier's state line, or the loads on the brokerage's desk. */
function companyLine(k: CompanyKind): string {
  if (k === "carrier") return carrierNow();
  const now = bookStates(S.game!.w, S.game!.brokerage!);
  return DESK.deskNow(now.held.length, now.onBoard.length + now.tendered.length, now.moving.length);
}

/**
 * The company switch (brokerage-ux.md section 1): a chip at the left of the strip, only once the player has two
 * companies. Its ring is the company's colour; on a laptop it names the company. A tap opens both, one row each; the
 * other one's row switches at once.
 */
function CompanySwitch(): JSX.Element | null {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
    // Page batch P11, item 1: Escape inside a row's confirm (which cancels it, and marks the key handled) leaves the list open.
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const g = S.game!;
  if (!hasTwo(g)) return null;
  const c = g.player!;
  const kind = kindInView(g);
  const rows: [CompanyKind, Company][] = [
    ["carrier", g.carrier!],
    ["brokerage", g.brokerage!],
  ];
  return (
    <span class="needswrap" ref={wrap}>
      <button type="button" class={cls("coswitch", `co-${kind}`)} aria-label={BROKERAGE.chipLabel(c.name)} aria-expanded={open} {...help(open ? "top.listClose" : "top.switch")} onClick={() => setOpen(!open)}>
        <KitIcon name="switch-32" size={32} />
        <span class="coname">{BROKERAGE.chipLaptop(c.name)}</span>
      </button>
      {open ? (
        <div class="needslist colist">
          <ListHead title={BROKERAGE.sheetTitle} close={() => setOpen(false)} />
          <div class="listrows" role="menu" aria-label={BROKERAGE.sheetTitle}>
          {rows.map(([k, co], i) => {
            const bal = g.w.ledger.balance(companyAccount(co.id));
            const waits = waiting().filter((n) => n.company === k).length;
            return (
              <button
                type="button"
                role="menuitem"
                key={k}
                class={cls("corow", `co-${k}`, k === kind && "on")}
                style={{ "--i": i } as JSX.CSSProperties}
                aria-current={k === kind ? "true" : undefined}
                {...help(k === kind ? "top.switchHere" : "top.switchTo", { arg: co.name })}
                onClick={() => {
                  setOpen(false);
                  switchCompany(k);
                }}
              >
                <span class="copic" aria-hidden="true">
                  <Window name={COMPANY_WINDOW[k].name} fallback={COMPANY_WINDOW[k].fallback} still />
                </span>
                <span class="cowords">
                  <b>{co.name}</b>
                  <span class="small muted">{companyLine(k)}</span>
                </span>
                <span class="cofigs">
                  <b class={cls("num", bal < 0 && "bad")}>{fdFull(bal)}</b>
                  {/* A company with something waiting says how many; the one in view is marked. */}
                  {k === kind ? <span class="label cohere">{BROKERAGE.inView}</span> : waits ? <span class="cowaits num" aria-label={BROKERAGE.waits(waits)}>{waits}</span> : <span class="label">{k === "carrier" ? BROKERAGE.kindCarrier : BROKERAGE.kindBrokerage}</span>}
                </span>
              </button>
            );
          })}
          </div>
        </div>
      ) : null}
    </span>
  );
}

/**
 * The head of a list that opens from the bar (the two companies, Needs you, the phone's speeds): its name and a Close at
 * its left, the visible way to shut it beside a tap outside and Esc. The list closes on its own Esc (main.tsx OWN_ESC).
 */
function ListHead({ title, close }: { title: string; close: () => void }): JSX.Element {
  return (
    <div class="listhead">
      <BackButton kind="close" onBack={close} />
      <span class="label">{title}</span>
    </div>
  );
}

/** The red count: one thing waiting opens it; more open a short list, each row opening its own (Jeff, 2026-11-02). */
function NeedsButton(): JSX.Element {
  const list = waiting();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  // A tap anywhere else, or Escape, closes the list.
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
    // Page batch P11, item 1: Escape inside a row's confirm (which cancels it, and marks the key handled) leaves the list open.
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  // Page batch P16, item 7: one thing waiting opens it, its own card top under the bar; with no card of its own on the
  // screen (logic.tsx needCardOf), the list opens with its one row, as it does for several.
  const tap = () => (list.length === 1 && !open ? openNeed(list[0]!, () => setOpen(true)) : setOpen(!open));
  return (
    <span class="needswrap" ref={wrap}>
      <button type="button" class="alertdot" aria-label={NEEDS.badge(list.length)} aria-expanded={list.length > 1 || open ? open : undefined} {...help(open ? "top.listClose" : list.length === 1 ? "top.needsOne" : "top.needs")} onClick={tap}>
        {list.length}
      </button>
      {open && list.length > 0 ? (
        <div class="needslist" role="group" aria-label={NEEDS.title}>
          <ListHead title={NEEDS.title} close={() => setOpen(false)} />
          {list.map((n) => (
            <div class="needrow" key={n.key} data-key={n.key}>
              <KitIcon name={n.company === "brokerage" ? "book" : n.icon} size={16} />
              <button
                type="button"
                class="needline"
                {...help("top.needLine")}
                onClick={() => {
                  setOpen(false);
                  openNeed(n);
                }}
              >
                {n.company ? <span class="muted small">{n.company === "carrier" ? BROKERAGE.kindCarrier : BROKERAGE.kindBrokerage} · </span> : null}
                {n.text}
              </button>
              {/* R9: every row carries its action; it acts where it can, else it opens the card with the fix. Page batch P11,
                  item 1: a row whose action commits a truck or spends cash (`tap`) takes P9's second tap; the list stays
                  open on the first, and the row's action does what the one tap did. */}
              {n.tap && n.run ? (
                <TwoTap
                  t={n.tap.t}
                  x={n.tap.x}
                  go={(ev) => {
                    setOpen(false);
                    if (n.company && S.game && kindInView(S.game) !== n.company) switchCompany(n.company);
                    n.run!(ev);
                  }}
                >
                  {(tap) => (
                    <Btn sm primary class="needact" help="top.needActAsk" helpArg={n.button} onClick={tap}>
                      {n.button}
                    </Btn>
                  )}
                </TwoTap>
              ) : (
                <Btn
                  sm
                  primary
                  class="needact"
                  help="top.needAct"
                  helpArg={n.button}
                  onClick={(ev: MouseEvent) => {
                    setOpen(false);
                    if (n.company && S.game && kindInView(S.game) !== n.company) switchCompany(n.company);
                    if (n.run) n.run(ev);
                    else openNeed(n);
                  }}
                >
                  {n.button}
                </Btn>
              )}
              {n.second ? (
                <Btn
                  sm
                  class="needact"
                  help="top.needSecond"
                  helpArg={n.second.button}
                  onClick={(ev: MouseEvent) => {
                    setOpen(false);
                    if (n.company && S.game && kindInView(S.game) !== n.company) switchCompany(n.company);
                    n.second!.run(ev);
                  }}
                >
                  {n.second.button}
                </Btn>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </span>
  );
}

function Clock({ long = false }: { long?: boolean }): JSX.Element {
  useTick();
  const minute = clockMin();
  const day = Math.floor(minute / 1440);
  return (
    <span class="clock">
      {long ? (
        `${weekday(day)} ${shortDate(day)} · ${hhmm(minute)}`
      ) : (
        <>
          <span class="clockday">{weekday(day)} </span><span class="laptop-only clockdate">{shortDate(day)} · </span>
          {hhmm(minute)}
        </>
      )}
    </span>
  );
}

/** The speeds' short names, for a bar narrower than 1440 px (page.html). */
const SPEED_SHORT = ["Pause", "Live", "Day/min", "Day/6 s", "Day/2 s"];

/**
 * Pause lands on the press, not on the release that makes a click (wave 8: at a day in six seconds the clock ran on for as
 * long as a press was held). The click after it sets the same speed again.
 */
const pauseOnPress = (ev: PointerEvent): void => {
  if (ev.button === 0) setSpeed(0);
};

function Speeds(): JSX.Element {
  return (
    <>
      {/* One joined control, the speed in play lit; each with its key (space pauses, 1 to 4 set the speed: main.tsx). */}
      <div class="speeds speedseg laptop-only" role="group" aria-label="Test world speed">
        {SPEEDS.map((sp, i) => (
          <button type="button" key={sp.icon} class={cls("segbtn", S.speed === i && "on")} aria-pressed={S.speed === i} {...help(SPEED_HELP[i]!, { arg: sp.label })} onPointerDown={i === 0 ? pauseOnPress : undefined} onClick={() => setSpeed(i)}>
            <span class="spname">{sp.label}</span>
            <span class="spshort" aria-hidden="true">{SPEED_SHORT[i]}</span>
            <kbd class="segkey" aria-hidden="true">{i === 0 ? "␣" : i}</kbd>
          </button>
        ))}
      </div>
      <SpeedPicker />
    </>
  );
}

/**
 * The phone's speed (wave 8, the first-timer: "taps on the speed button often do nothing or skip a step … I lost ten game
 * days"): a tap opens every speed by name, Pause first and largest, the one in play marked; a tap on one sets it and
 * closes the list. A missed or doubled tap can only open or close it, never pass the speed wanted.
 */
export function SpeedPicker(): JSX.Element {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const now = SPEEDS[S.speed]!;
  return (
    <span class="speedwrap" ref={wrap}>
      <button type="button" class="btn sm tap40 speedpick phone-only" aria-haspopup="menu" aria-expanded={open} {...help(open ? "top.listClose" : "top.speedPick", { arg: now.label })} onClick={() => setOpen(!open)}>
        {now.label}
      </button>
      {open ? (
        <div class="speedlist">
          <ListHead title={SPEED_WORDS.list} close={() => setOpen(false)} />
          <div class="listrows" role="menu" aria-label={SPEED_WORDS.list}>
          {SPEEDS.map((sp, i) => (
            <button
              type="button"
              role="menuitemradio"
              key={sp.icon}
              aria-checked={S.speed === i}
              class={cls("speedrow", i === 0 && "pause", S.speed === i && "on")}
              {...help(SPEED_HELP[i]!, { arg: sp.label })}
              onPointerDown={i === 0 ? pauseOnPress : undefined}
              onClick={() => {
                setSpeed(i);
                setOpen(false);
              }}
            >
              <span>{i === 0 ? SPEED_WORDS.pause : sp.label}</span>
              {S.speed === i ? <span class="label">{SPEED_WORDS.now}</span> : null}
            </button>
          ))}
          </div>
        </div>
      ) : null}
    </span>
  );
}
/** The picker's words. */
const SPEED_WORDS = { list: "Test world speed", pause: "Pause", now: "Now" };
/** Each speed's help line, in SPEEDS' order. */
const SPEED_HELP: HelpKey[] = ["top.speed.pause", "top.speed.live", "top.speed.minute", "top.speed.six", "top.speed.two"];

/** The ≡ menu's rows in order (the Motion setting sits after full screen): each its words, its drawn icon and its action. `pro`: the door to the Pro page, where Pro shows. */
export function menuRows(o: { fs: boolean; fsOn: boolean; backToLive: boolean; pro?: boolean }): { key: string; label: string; icon: MarkName; help: HelpKey; run: () => void }[] {
  const rows: { key: string; label: string; icon: MarkName; help: HelpKey; run: () => void }[] = [{ key: "title", label: "Title screen", icon: "title", help: "menu.title", run: H.showMenu }];
  if (o.fs) rows.push({ key: "fs", label: o.fsOn ? "Exit full screen" : "Full screen", icon: o.fsOn ? "unfull" : "full", help: o.fsOn ? "title.exitFullScreen" : "title.fullScreen", run: toggleFullscreen });
  rows.push({ key: "school", label: "School", icon: "school", help: "menu.school", run: openSchool });
  // The wiki in its own window (wikilink.ts); a build that doesn't know where it is opens Help instead.
  rows.push(
    wikiBase()
      ? { key: "wiki", label: "Wiki", icon: "wiki", help: "menu.wiki", run: () => void openWiki() }
      : { key: "wiki", label: "Wiki", icon: "wiki", help: "menu.wikiGuide", run: () => setTab("guide") },
  );
  if (o.pro) rows.push({ key: "pro", label: PRO.name, icon: "pro", help: "pro.door", run: () => openPro() });
  rows.push({
    key: "report",
    label: "Report a bug or an idea",
    icon: "report",
    help: "menu.report",
    run: () => openReport("bug"),
  });
  if (o.backToLive) rows.push({ key: "live", label: "Back to the live world", icon: "back", help: "menu.live", run: H.backToLive });
  return rows;
}

/**
 * "≡": the title screen, full screen and the report form (and, for the owner in a test world, the way back to the live
 * one). Page batch P33: rows of 44 px, each with its drawn icon, lit on hover and on keyboard focus. Its way back is its
 * own button, which shows a cross while the menu is open; a press outside it closes it too, and Esc (main.tsx escapeTop),
 * which hands focus back to the button.
 */
export function Menu(): JSX.Element {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => wrap.current && !wrap.current.contains(e.target as Node) && wrap.current.removeAttribute("open");
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const close = (ev: MouseEvent) => (ev.currentTarget as HTMLElement).closest("details")?.removeAttribute("open");
  const rows = menuRows({ fs: fsEnabled(), fsOn: fsActive(), backToLive: S.game?.kind === "test" && Boolean(S.live), pro: proHere() });
  const row = (r: (typeof rows)[number]) => (
    <button
      type="button"
      class="menurow"
      key={r.key}
      {...help(r.help)}
      onClick={(ev) => {
        close(ev);
        r.run();
      }}
    >
      <PixelMark name={r.icon} />
      <span>{r.label}</span>
    </button>
  );
  return (
    <details class="menudd" ref={wrap} onToggle={(ev) => setOpen((ev.currentTarget as HTMLDetailsElement).open)}>
      <summary class="btn sm tap40" aria-label={open ? "Close the menu" : "Menu"} aria-expanded={open} {...help(open ? "menu.close" : "menu.open")}>
        <PixelMark name={open ? "close" : "menu"} />
      </summary>
      <div class="menudd-list">
        {rows.filter((r) => r.key === "title" || r.key === "fs").map(row)}
        <MotionSetting />
        <SoundSetting />
        <RadioSetting />
        {rows.filter((r) => r.key !== "title" && r.key !== "fs").map(row)}
      </div>
    </details>
  );
}

/**
 * The chip under the cash when costs leave (the menu system §2.4): "−41 FD · settlement fee", or merged "−212 FD · 3
 * costs"; still for 1.6 s, then it fades. A tap opens Money.
 */
function CostChip(): JSX.Element | null {
  const [, redraw] = useState(0);
  useEffect(() => onCostChip(() => redraw((n) => n + 1)), []);
  const chip = costChip();
  if (!chip) return null;
  // Page batch P13, item 4: two costs are named with their figures (moneymotion.ts costChipText).
  return (
    <button type="button" class="costchip" key={chip.at} {...help("top.costChip")} onClick={() => setTab("money")}>
      {costChipText(chip)}
    </button>
  );
}

/**
 * The Motion setting (the menu system §2.6): Full · Calm · Still, defaulting from the system, kept on this device. It
 * stays in the menu when a choice is made, so the player sees the page change under it.
 */
function MotionSetting(): JSX.Element {
  useData();
  return (
    <MotionChoice
      now={motion()}
      pick={(m) => {
        setMotion(m);
        bumpData();
      }}
    />
  );
}

/** The Motion row (page batch P33): its label, one joined control of three with the chosen one lit, a line of help. */
export function MotionChoice({ now, pick }: { now: Motion; pick: (m: Motion) => void }): JSX.Element {
  return (
    <div class="motionset" role="group" aria-label={MENUS.motionLabel}>
      <span class="label motionlabel">
        <PixelMark name="motion" />
        {MENUS.motionLabel}
      </span>
      <div class="seg motionseg">
        {MOTIONS.map((m) => (
          <button type="button" key={m} class={cls("segbtn", now === m && "on")} aria-pressed={now === m} {...help(`menu.motion.${m}`)} onClick={() => pick(m)}>
            {MENUS.motionChoice[m]}
          </button>
        ))}
      </div>
      <span class="muted small">{MENUS.motionHelp}</span>
    </div>
  );
}

/** The Sound setting: Off · Low · On, kept on this device; choosing Low or On plays the pay sound at that level. */
function SoundSetting(): JSX.Element {
  useData();
  return (
    <SoundChoice
      now={soundLevel()}
      pick={(l) => {
        setSoundLevel(l);
        bumpData();
      }}
    />
  );
}

/** The Sound row, built as the Motion row is: its label, one joined control of three, a line of help. */
export function SoundChoice({ now, pick }: { now: SoundLevel; pick: (l: SoundLevel) => void }): JSX.Element {
  return (
    <div class="motionset soundset" role="group" aria-label={MENUS.soundLabel}>
      <span class="label motionlabel">
        <PixelMark name="sound" />
        {MENUS.soundLabel}
      </span>
      <div class="seg motionseg">
        {SOUND_LEVELS.map((l) => (
          <button type="button" key={l} class={cls("segbtn", now === l && "on")} aria-pressed={now === l} {...help(`menu.sound.${l}`)} onClick={() => pick(l)}>
            {MENUS.soundChoice[l]}
          </button>
        ))}
      </div>
      <span class="muted small">{MENUS.soundHelp}</span>
    </div>
  );
}

/** The CB radio over the map (ui/Radio.tsx): Off · On, kept on this device, as the Sound row is built. */
function RadioSetting(): JSX.Element {
  useData();
  const on = radioOn();
  return (
    <div class="motionset soundset radioset" role="group" aria-label={RADIO_WORDS.label}>
      <span class="label motionlabel">
        <PixelMark name="radio" />
        {RADIO_WORDS.label}
      </span>
      <div class="seg motionseg">
        {([false, true] as const).map((v) => (
          <button
            type="button"
            key={String(v)}
            class={cls("segbtn", on === v && "on")}
            aria-pressed={on === v}
            {...help(v ? "menu.radio.on" : "menu.radio.off")}
            onClick={() => {
              setRadioOn(v);
              bumpData();
            }}
          >
            {RADIO_WORDS.choice[v ? "on" : "off"]}
          </button>
        ))}
      </div>
      <span class="muted small">{RADIO_WORDS.help}</span>
    </div>
  );
}

export function setSpeed(i: number): void {
  if (S.game?.kind === "test") S.speed = i;
  bumpData();
}
