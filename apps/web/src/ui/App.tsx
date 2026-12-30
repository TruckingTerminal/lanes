import { applyKitFrames } from "../kitcss.js";
import { moving } from "../motion.js";
import type { ComponentChildren, JSX } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { drawLoadingRoad, drawTitleScene, TITLE_H, TITLE_W } from "../art.js";
import { drawTitleShots, TITLE_FRAME_H, TITLE_FRAME_W, titleFrame } from "../title.js";
import { RULESET } from "../game.js";
import { H } from "../handlers.js";
import { drawText } from "../font.js";
import { loadingStrip, LOOP_FPS } from "../mapart.js";
import { LOGO_TITLE, LOGO_TITLE_H, LOGO_W } from "../assets.js";
import { GameScreen } from "./Shell.js";
import { fsActive, fsEnabled, S, TEST_BUILD, toggleFullscreen, useData, type SignInRefusal, type TitleMenu } from "../state.js";
import { LOGIN } from "../copy.js";
import { JOIN, NOTICE, PLAY, SIGN_IN, TITLE } from "../copy-server.js";
import { isFinal, noticeNow, SERVED } from "../server/boot.js";
import { PENDING } from "../copy-pending.js";
import { weekdayDate } from "../format.js";
import { Btn } from "./bits.js";
import { PixelMark } from "./PixelMark.js";
import { BackButton } from "./Back.js";
import { HelpNote, HelpQ } from "./HelpDoor.js";
import { TitleLine } from "./TitleLine.js";
import { help, type HelpKey } from "../helplines.js";

/** The whole screen: title, loading, or the game. */
export function App(): JSX.Element {
  useData();
  // The painted frames (the menu system, step 3): cut from the kit atlas into CSS once it's in; a no-op after.
  applyKitFrames();
  const s = S.screen;
  if (s.kind === "title") return <TitleScreen />;
  if (s.kind === "loading") return <LoadingScreen />;
  if (globalThis.__LANES_SERVER__)
    return (
      <>
        <GameScreen />
        <ServerNotice />
      </>
    );
  return <GameScreen />;
}

// --- The server's page: what stands over the game, and the join screen --------------------------------------------------

/** Loads the page again: a new version's page comes with it, since the server lets nobody keep index.html. */
const reload = (): void => location.reload();

/** What is wrong between this page and the server (server/boot.ts noticeNow), under the top bar for as long as it is true. */
export function ServerNotice(): JSX.Element | null {
  useData();
  const n = noticeNow();
  const box = useRef<HTMLDivElement>(null);
  const text = n?.text ?? null;
  // The toasts stand under it: its height is the page's --srvnote-h while it does.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const el = box.current;
    if (!root?.style || !el || text === null) return;
    const set = (): void => root.style.setProperty("--srvnote-h", `${Math.round(el.getBoundingClientRect?.().height ?? 0) + 8}px`);
    set();
    window.addEventListener("resize", set);
    return () => {
      window.removeEventListener("resize", set);
      root.style.removeProperty("--srvnote-h");
    };
  }, [text]);
  if (!n) return null;
  return (
    <div class="srvnote" role="status" ref={box}>
      <style>{NOTICE_CSS}</style>
      <p>{n.text}</p>
      {n.button === "reload" ? (
        <Btn primary onClick={reload} help="server.reload">
          {PLAY.reload}
        </Btn>
      ) : n.button === "here" ? (
        <Btn primary onClick={H.takeover} help="server.here">
          {PLAY.here}
        </Btn>
      ) : null}
    </div>
  );
}
/** Where the toasts stand on every width (page.html): over the map, clear of the panel and of the map's own buttons. */
const NOTICE_CSS = `
.srvnote { position: fixed; z-index: 19; top: calc(53px + 14px + env(safe-area-inset-top)); left: 16px; right: calc(var(--deck-side) + 180px); max-width: 520px; margin: 0 auto; box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 10px 14px; background: var(--bg-panel); border: 1px solid var(--border); border-left: 4px solid var(--accent-warn); border-radius: var(--radius); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35); font-size: 14px; line-height: 1.4; }
.srvnote p { margin: 0; flex: 1 1 200px; }
:root:has(.feeband) .srvnote { top: calc(53px + 14px + var(--feeband-h, 0px) + env(safe-area-inset-top)); }
@media (min-width: 900px) {
  :root:has(.deck .boardtable) .srvnote { top: calc(53px + 58px + env(safe-area-inset-top)); right: calc(var(--deck-side) + 8px); }
  :root:has(.feeband):has(.deck .boardtable) .srvnote { top: calc(53px + 58px + var(--feeband-h, 0px) + env(safe-area-inset-top)); }
}
:root:has(.srvnote) .toasts { margin-top: var(--srvnote-h, 0px) !important; }
@media (max-width: 899px) {
  .srvnote { top: calc(48px + 4px + env(safe-area-inset-top)); left: 8px; right: 8px; padding: 8px 12px; font-size: 13px; }
  :root:has(.feeband) .srvnote { top: calc(48px + 4px + var(--feeband-h, 0px) + env(safe-area-inset-top)); }
}
`;

/** A panel over the painting with words, and what to press under it. */
function TitleWords({ text, children }: { text: string; children?: ComponentChildren }): JSX.Element {
  return (
    <>
      <p class="titlepanel" role="status">{text}</p>
      {children}
    </>
  );
}
const TryAgain = (): JSX.Element => <TitleMain text={TITLE.again} onClick={H.retry} helpKey="title.again" />;

/** The join screen: what this is, what a player accepts, and one button. An invite that doesn't work says why instead. */
function JoinPanel({ busy, why }: { busy: boolean; why: SignInRefusal | null }): JSX.Element {
  if (why && isFinal(why))
    return (
      <TitleWords text={SIGN_IN[why]}>
        <TryAgain />
      </TitleWords>
    );
  return (
    <>
      <div class="titlepanel" style="max-height: calc(100vh - 250px); overflow: auto; text-align: left; font-size: 13px; line-height: 1.45;">
        <p style="margin: 0 0 8px;">
          {JOIN.lead} {JOIN.back}
        </p>
        <p style="margin: 0 0 8px;">
          <b>{NOTICE.title}</b> {NOTICE.body.join(" ")}
        </p>
        <p style="margin: 0;">{JOIN.agree}</p>
      </div>
      {why ? <p class="titlepanel" role="alert" style="font-size: 13px;">{SIGN_IN[why]}</p> : null}
      {busy ? <TitleMain wait text={JOIN.busy} helpKey="title.connecting" /> : <TitleMain text={JOIN.button} onClick={() => void SERVED.boot?.join()} helpKey="title.join" />}
    </>
  );
}

/** The title's states on the server's page that read differently there, or are its alone; null for the rest. */
function servedAction(m: TitleMenu): JSX.Element | null {
  switch (m.kind) {
    case "join":
      return <JoinPanel busy={m.busy} why={m.why} />;
    case "suspended":
      return <TitleWords text={SIGN_IN.suspended} />;
    case "old":
      return <TitleWords text={TITLE.old} />;
    case "signin":
      return (
        <TitleWords text={TITLE.noInvite}>
          <TitleMain text={TITLE.again} onClick={H.retry} helpKey="title.signIn" />
        </TitleWords>
      );
    case "update":
      return (
        <TitleWords text={TITLE.updating}>
          <TryAgain />
        </TitleWords>
      );
    case "connecting": {
      const n = noticeNow();
      return n ? (
        <TitleWords text={n.text}>
          <TitleMain wait text={LOGIN.connecting} helpKey="title.connecting" />
        </TitleWords>
      ) : null;
    }
    default:
      return null;
  }
}

// --- Title -------------------------------------------------------------------------------

function TitleScene(): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const reduced = !moving();
    let raf = 0;
    let shown: HTMLImageElement | null | undefined;
    const frame = (t: number) => {
      // The login is the loop full screen (S0, draft 4): the canvas is the viewport in device pixels, and the shots fill
      // it (title.ts: the band at a whole-pixel scale, sky above, ground below); the logo sits over the sky.
      const dpr = window.devicePixelRatio || 1;
      const W = Math.max(320, Math.round((cv.clientWidth || window.innerWidth) * dpr));
      const H = Math.max(180, Math.round((cv.clientHeight || window.innerHeight) * dpr));
      const resized = cv.width !== W || cv.height !== H;
      if (resized) {
        cv.width = W;
        cv.height = H;
      }
      const img = titleFrame(reduced ? 0 : t);
      // The band's own pixel scale (title.ts viewport), which the logo is drawn at too.
      const scale = Math.max(1, Math.ceil(W / TITLE_FRAME_W));
      ctx.imageSmoothingEnabled = false;
      if (img) {
        if (resized || img !== shown || !reduced) {
          if (reduced || !drawTitleShots(ctx, W, H, t)) {
            // The poster until the shots can play: the painting at its whole-pixel scale, centred on the dark.
            ctx.fillStyle = "#090c17";
            ctx.fillRect(0, 0, W, H);
            const ps = Math.max(1, Math.floor(Math.min(W / TITLE_FRAME_W, H / TITLE_FRAME_H)));
            ctx.drawImage(img, Math.round((W - TITLE_FRAME_W * ps) / 2), Math.round((H - TITLE_FRAME_H * ps) / 2), TITLE_FRAME_W * ps, TITLE_FRAME_H * ps);
          }
          drawLogo(ctx, W, scale);
          shown = img;
        }
      } else {
        // Until the frames decode: the code-drawn scene, centred.
        ctx.fillStyle = "#090c17";
        ctx.fillRect(0, 0, W, H);
        const ss = Math.max(1, Math.floor(Math.min(W / TITLE_W, H / TITLE_H)));
        ctx.save();
        ctx.translate(Math.round((W - TITLE_W * ss) / 2), Math.round((H - TITLE_H * ss) / 2));
        drawTitleScene(ctx, ss, reduced ? 0 : t);
        ctx.restore();
        drawLogo(ctx, W, scale);
        shown = undefined;
      }
      if (!reduced || !img) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} width={1024} height={576} aria-label="A rig rolling down a desert highway at dusk past a neon diner, under the LANES sign" />;
}

/**
 * The login (specs/first-ten-minutes.md, S0, draft 4): the title loop and its shots, and one action under them.
 * Connecting and failing show on the button, never in a card; the company and the hub are chosen inside the world.
 */
function TitleScreen(): JSX.Element {
  // The test world's "This replaces …?" question: while it stands, the way back at the top left puts it away.
  const [asking, setAsking] = useState(false);
  return (
    <section class="title">
      <h1 class="sr">LANES</h1>
      <TitleScene />
      <TitleLine />
      <TitleBack asking={asking} keep={() => setAsking(false)} />
      <div class="titleaction">
        <TitleAction asking={asking} setAsking={setAsking} />
      </div>
      <TitleMenuButton />
      {/* Julia's word on the title (ui/HelpDoor.tsx): the "?" at the top right, her card under the top bar. */}
      <div class="titleq">
        <HelpQ id="title" />
      </div>
      <div class="titlenote">
        <HelpNote id="title" />
      </div>
    </section>
  );
}

/**
 * The title's top left (ui/Back.tsx): Close while the replace question stands (as Keep it); else, with a game behind the
 * title (opened from the menu under the three bars), Back into it. Nothing on the first title: there is nowhere to go back to.
 */
function TitleBack({ asking, keep }: { asking: boolean; keep: () => void }): JSX.Element | null {
  const g = S.game;
  if (asking) return <div class="titleback"><BackButton kind="close" onBack={keep} /></div>;
  if (!g) return null;
  return (
    <div class="titleback">
      <BackButton to={g.player?.name ?? (g.kind === "test" ? "the test world" : "the live world")} onBack={H.backToGame} />
    </div>
  );
}

/**
 * The title's main plate splits "Continue · company · date" (copy.ts LOGIN) into its word and the line under it: the word
 * large, the company and the day small on one line. The button's accessible name stays the whole sentence.
 */
export function continueParts(full: string): { head: string; sub: string } {
  const at = full.indexOf(" · ");
  return at < 0 ? { head: full, sub: "" } : { head: full.slice(0, at), sub: full.slice(at + 3) };
}

/** The line under Continue in two parts: a long company name gives way (its ellipsis) before the day, kept whole. */
export function subParts(sub: string): { lead: string; tail: string } {
  const last = sub.lastIndexOf(" · ");
  return last < 0 ? { lead: sub, tail: "" } : { lead: sub.slice(0, last), tail: sub.slice(last) };
}

/**
 * The title's main action (page batch P33): one large plate, ~72 px. With a line under it (Continue), the accessible name
 * is the whole sentence. `wait` is a state that waits on the world (Connecting…, Not open yet, Update in progress,
 * Starting the world…): the calm dusk plate with three dots, never the disabled grey.
 */
export function TitleMain({ text, sub, label, onClick, wait, shut, helpKey }: { text: string; sub?: string; label?: string; onClick?: () => void; wait?: boolean; shut?: string; helpKey: HelpKey }): JSX.Element {
  return (
    <button type="button" class={wait ? "btn primary titlemain wait" : "btn primary titlemain"} disabled={wait} aria-label={label} onClick={onClick} {...help(helpKey, { shut })}>
      <span class="tmtext">
        <span class="tmhead">{text}</span>
        {sub ? (
          <span class="tmsub">
            <span class="tmlead">{subParts(sub).lead}</span>
            <span class="tmtail">{subParts(sub).tail}</span>
          </span>
        ) : null}
      </span>
      {wait ? <PixelMark name="wait" px={3} class="wait" /> : <PixelMark name="go" px={3} />}
    </button>
  );
}

function TitleAction({ asking: confirm, setAsking: setConfirm }: { asking: boolean; setAsking: (v: boolean) => void }): JSX.Element {
  const m = (S.screen as Extract<typeof S.screen, { kind: "title" }>).menu;
  const lw = S.live;
  if (globalThis.__LANES_SERVER__) {
    const served = servedAction(m);
    if (served) return served;
  }
  switch (m.kind) {
    case "connecting":
      return <TitleMain wait text={LOGIN.connecting} helpKey="title.connecting" />;
    case "signin":
      return <TitleMain text={LOGIN.signIn} onClick={H.retry} helpKey="title.signIn" />;
    case "unreachable": {
      // "Can't reach the world · Retry" as Continue is drawn: the words large, Retry under them (one line ran past a phone).
      const p = continueParts(LOGIN.unreachable);
      return <TitleMain text={p.head} sub={p.sub} label={LOGIN.unreachable} onClick={H.retry} helpKey="title.retry" />;
    }
    case "notopen":
      return <TitleMain wait text={LOGIN.notOpen} helpKey="title.notOpen" />;
    case "update":
      return <TitleMain wait text={LOGIN.update} shut={LOGIN.updateHover(m.theirs, RULESET)} helpKey="title.update" />;
    case "openworld":
      return (
        <>
          <TitleMain text={LOGIN.openWorld} onClick={H.openWorld} helpKey="title.openWorld" />
          <TitleSecond>
            <TestButton />
          </TitleSecond>
        </>
      );
    case "starting":
      return (
        <p class="starting titlemain wait" role="status">
          <span class="tmtext">
            <span class="tmhead">{LOGIN.starting}</span>
          </span>
          <PixelMark name="wait" px={3} class="wait" />
        </p>
      );
    case "ready":
    case "menu": {
      if (m.kind === "menu" && S.game?.kind === "test") break;
      const full = lw?.player ? LOGIN.continueLive(lw.player.name, weekdayDate(Math.floor(lw.w.t / 1440))) : null;
      const parts = full ? continueParts(full) : null;
      return (
        <>
          {parts ? <TitleMain text={parts.head} sub={parts.sub} label={full!} onClick={H.enterWorld} helpKey="title.continue" /> : <TitleMain text={LOGIN.enter} onClick={H.enterWorld} helpKey="title.enter" />}
          <TitleSecond>
            <TestButton />
          </TitleSecond>
        </>
      );
    }
    default:
      break;
  }
  // The test build (and the owner's test world): Continue, and a new world that asks once before it replaces one.
  const current = S.test?.player ? { name: S.test.player.name, day: Math.floor(S.test.w.t / 1440), go: H.backToTest } : S.savedTest ? { name: S.savedTest.name, day: S.savedTest.day, go: H.continueTest } : null;
  if (confirm && current) {
    // The question on a panel of its own over the painting: Replace it in brick, Keep it in plum.
    return (
      <div class="titlepanel titleask" role="group" aria-label={LOGIN.replaces(current.name)}>
        <p>{LOGIN.replaces(current.name)}</p>
        <div class="titlesecond">
          <Btn danger onClick={H.openTest} help="title.replace" helpArg={current.name}>{LOGIN.replace}</Btn>
          <Btn onClick={() => setConfirm(false)} help="title.keep" helpArg={current.name}>{LOGIN.keep}</Btn>
        </div>
      </div>
    );
  }
  // Why the saved world was set aside, standing on the title until a new world starts (QA client 5).
  const note = S.titleNote === "stale" ? PENDING.titleStale : S.titleNote === "unreadable" ? PENDING.titleUnreadable : null;
  const full = current ? LOGIN.continueTest(current.name, weekdayDate(current.day)) : null;
  const parts = full ? continueParts(full) : null;
  return (
    <>
      {note ? <p class="titlenote titlepanel">{note}</p> : null}
      {current && parts ? <TitleMain text={parts.head} sub={parts.sub} label={full!} onClick={current.go} helpKey="title.continue" /> : <TitleMain text={LOGIN.newTest} onClick={H.openTest} helpKey="title.newTest" />}
      {current || S.live ? (
        <TitleSecond>
          {current ? <Btn onClick={() => setConfirm(true)} help="title.newTestAsk" helpArg={current.name}>{LOGIN.newTest}</Btn> : null}
          {S.live ? <Btn onClick={H.backToLive} help="title.backToLive">Back to the live world</Btn> : null}
        </TitleSecond>
      ) : null}
    </>
  );
}

/** The row under the main plate: the second actions, smaller, in the plum plate. */
function TitleSecond({ children }: { children?: ComponentChildren }): JSX.Element {
  return <div class="titlesecond">{children}</div>;
}

/** The owner's way to a private test world from the live page. */
function TestButton(): JSX.Element | null {
  return S.platform.owner && !TEST_BUILD ? <Btn onClick={H.showTestMenu} help="title.testWorld">{LOGIN.testWorld}</Btn> : null;
}

/** The title's corner: full screen, a 40 px plate with the drawn corners (inward while the page is full screen). */
function TitleMenuButton(): JSX.Element | null {
  const [, redraw] = useState(0);
  useEffect(() => {
    const on = () => redraw((n) => n + 1);
    document.addEventListener("fullscreenchange", on);
    document.addEventListener("webkitfullscreenchange", on);
    return () => {
      document.removeEventListener("fullscreenchange", on);
      document.removeEventListener("webkitfullscreenchange", on);
    };
  }, []);
  if (!fsEnabled()) return null;
  return (
    <div class="titlemenu">
      <Btn sm class="fsbtn" label={fsActive() ? "Exit full screen" : LOGIN.fullScreen} help={fsActive() ? "title.exitFullScreen" : "title.fullScreen"} onClick={toggleFullscreen}>
        <PixelMark name={fsActive() ? "unfull" : "full"} />
      </Btn>
    </div>
  );
}

// --- Loading -----------------------------------------------------------------------

function LoadingScreen(): JSX.Element {
  const s = S.screen as Extract<typeof S.screen, { kind: "loading" }>;
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    let raf = 0;
    const frame = (t: number) => {
      const strip = loadingStrip();
      if (strip) {
        if (cv.width !== 512) {
          cv.width = 512;
          cv.height = 144;
        }
        const i = Math.floor((t * LOOP_FPS) / 1000) % 16;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.drawImage(strip, i * 256, 0, 256, 72, 0, 0, 512, 144);
        drawText(ctx, `${Math.round(S.loadShare * 100)}%`, 12, 12, 2, "#fbf7ea", "#090c17");
      } else drawLoadingRoad(ctx, 3, S.loadShare, t);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <section class="loading">
      <h2>{s.title}</h2>
      <p class="muted">{s.note}</p>
      <canvas ref={ref} width={960} height={144} aria-label="Loading" />
    </section>
  );
}

let logoImg: HTMLImageElement | null = null;
/** The HD logo over the title at a quarter of the scene's scale (its own pixels at 4×), plain: one colour at every moment (Jeff, 2026-11-02). */
function drawLogo(ctx: CanvasRenderingContext2D, cw: number, scale: number): void {
  if (!logoImg) {
    logoImg = new Image();
    logoImg.src = LOGO_TITLE;
  }
  if (!logoImg.complete || !logoImg.naturalWidth) return;
  const s = scale / 4;
  const w = Math.round(LOGO_W * s);
  const h = Math.round(LOGO_TITLE_H * s);
  ctx.imageSmoothingEnabled = s !== 1;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(logoImg, Math.round((cw - w) / 2), 10 * scale, w, h);
  ctx.imageSmoothingEnabled = false;
}
