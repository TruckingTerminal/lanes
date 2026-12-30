import { DEVICE, PLAY, SERVER_WORDS } from "../copy-server.js";
import { shortDate } from "../format.js";
import { worldMark } from "../onboard.js";
import { bumpData, S, setOnboard, toast, toastGone, toastLong, type SignInRefusal, type TitleMenu } from "../state.js";
import { BUILD, checkVersion } from "../version.js";
import { httpLink, LinkError, type ServerLink } from "./link.js";
import { olderThanNotes, weekCountedFrom } from "./notes.js";
import { OtherVersion, ServerWorld, type Trouble } from "./world.js";

/**
 * The start of the page that a server serves: who this browser is signed in as, the join screen for an invite's link, and
 * then the shared world, behind the title until it is up. The words are copy-server.ts's; ui/App.tsx draws the screens.
 */

export interface BootPorts {
  link: ServerLink;
  /** The title says this now. */
  title: (menu: TitleMenu) => void;
  /** Takes the world in: sets the page's hooks on it and settles once it is up, or its session has ended. */
  enter: (lw: ServerWorld) => Promise<void>;
  /** Lets go of a world that isn't up. */
  leave: () => void;
  /** Opens the world on the link; ServerWorld.open unless given. */
  open?: (link: ServerLink) => Promise<ServerWorld>;
  /** Whether this browser can open the world: canOpen unless given. */
  able?: () => boolean;
  /** Goes to the newest version of the page, where there is one. */
  newer?: () => Promise<void>;
}

const JOIN = /^#join=(.*)$/;
/** The invite's code in the address, or null. */
function codeInAddress(): string | null {
  const m = JOIN.exec(location.hash);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]!).trim() || null;
  } catch {
    return m[1]!.trim() || null;
  }
}
/** Takes the invite out of the address, leaving no step back to it. */
function clearAddress(): void {
  if (JOIN.test(location.hash)) history.replaceState(history.state, "", location.pathname + location.search);
}

/** Whether this browser has what the page opens the world with: it checks and unpacks the world's copy, and gives up on a request that takes too long. */
export const canOpen = (g: { DecompressionStream?: unknown; EventSource?: unknown; crypto?: { subtle?: unknown }; AbortSignal?: { timeout?: unknown } } = globalThis as never): boolean =>
  typeof g.DecompressionStream === "function" && typeof g.EventSource === "function" && Boolean(g.crypto?.subtle) && typeof g.AbortSignal?.timeout === "function";

/** The refusals another press of the same button can't change. */
export const isFinal = (why: SignInRefusal): boolean => why !== "rate" && why !== "offline";

export class Boot {
  /** Which start is under way: what an earlier one still waits for is nothing. */
  private run = 0;
  private busy = false;

  constructor(private readonly p: BootPorts) {}

  /** From the beginning: the page's load, and the title's Retry and Try again. */
  async start(): Promise<void> {
    const run = ++this.run;
    this.busy = false;
    this.p.leave();
    // Said before anything is asked, so an invite isn't spent in a browser that can't play.
    if (!(this.p.able ?? canOpen)()) return this.p.title({ kind: "old" });
    this.p.title({ kind: "connecting" });
    let who: { player: string } | null;
    try {
      who = await this.p.link.me();
    } catch (e) {
      if (run === this.run) this.p.title(titleOf(e));
      return;
    }
    if (run !== this.run) return;
    if (who) return this.open(run);
    this.p.title(codeInAddress() ? { kind: "join", busy: false, why: null } : { kind: "signin" });
  }

  /** The join screen's button: spends the invite. */
  async join(): Promise<void> {
    const code = codeInAddress();
    if (this.busy) return;
    if (!code) return this.start();
    const { run } = this;
    this.busy = true;
    this.p.title({ kind: "join", busy: true, why: null });
    const got = await this.p.link.signIn(code);
    // A link just spent by another tab of this browser has signed this one in too.
    const mine = got.ok || (got.why === "used" && (await this.p.link.me().catch(() => null)) !== null);
    if (run !== this.run) return;
    this.busy = false;
    if (mine) return this.open(run);
    this.p.title({ kind: "join", busy: false, why: got.ok ? null : got.why });
  }

  /** The address changed on the open page: an invite's link was opened in this tab. */
  addressChanged(): void {
    if (codeInAddress() === null) return;
    if (S.live) clearAddress();
    else void this.start();
  }

  /** Signed in: the world, behind the title. */
  private async open(run: number): Promise<void> {
    clearAddress();
    this.p.title({ kind: "connecting" });
    let lw: ServerWorld;
    try {
      lw = await (this.p.open ?? ((link) => ServerWorld.open(link, { pageBuild: BUILD })))(this.p.link);
    } catch (e) {
      if (e instanceof OtherVersion) await (this.p.newer ?? checkVersion)();
      if (run === this.run) this.p.title(titleOf(e));
      return;
    }
    if (run !== this.run) return lw.close();
    await this.p.enter(lw);
    if (run !== this.run) return;
    const t = lw.trouble;
    // The session ended before its world was up.
    if (t === "signed-out" || t === "suspended" || t === "release" || t === "elsewhere") {
      this.p.leave();
      if (t === "release") await (this.p.newer ?? checkVersion)();
      if (run !== this.run) return;
      return this.p.title(t === "signed-out" ? { kind: "signin" } : t === "suspended" ? { kind: "suspended" } : t === "release" ? { kind: "update", theirs: "" } : { kind: "unreachable" });
    }
    this.p.title({ kind: "ready" });
  }
}

/** What the title says when the server can't be asked, or doesn't take this page. */
function titleOf(e: unknown): TitleMenu {
  if (e instanceof OtherVersion) return { kind: "update", theirs: "" };
  if (e instanceof LinkError && e.why === "suspended") return { kind: "suspended" };
  if (e instanceof LinkError && e.why === "signed-out") return { kind: "signin" };
  if (!(e instanceof LinkError)) console.error(e);
  return { kind: "unreachable" };
}

// --- The page's own boot, and what the screens ask of it ------------------------------------------------------------------

/** The boot of this page, once it has begun (main.tsx). */
export const SERVED = { boot: null as Boot | null };

/** Starts the page: `ports` are main.tsx's. */
export function bootServed(ports: Omit<BootPorts, "link">): Promise<void> {
  if (!SERVED.boot) {
    const boot = (SERVED.boot = new Boot({ link: httpLink(), ...ports }));
    addEventListener("hashchange", () => boot.addressChanged());
  }
  return SERVED.boot.start();
}

// --- While playing: the notice over the game ----------------------------------------------------------------------------

/** A lost connection is said once it has been gone this long (real ms): most come back sooner. */
export const OFFLINE_SAID_MS = 4000;
/** How long the notice of a new version stands before the page goes to it (real ms). */
export const RELOAD_MS = 6000;

export interface Notice {
  kind: Trouble | "broken";
  text: string;
  /** The one thing to press, if any. */
  button: "reload" | "here" | null;
}

const N = { said: null as Trouble | null, timer: 0 as ReturnType<typeof setTimeout> | 0, reloading: false };

/** ServerWorld.onTrouble: what is wrong changed, or is over. */
export function troubleChanged(lw: ServerWorld, t: Trouble | null, newer: () => Promise<void> = checkVersion): void {
  if (S.live !== lw) return;
  clearTimeout(N.timer);
  const was = N.said;
  const say = (x: Trouble | null): void => {
    N.said = x;
    bumpData();
  };
  if (t === "offline") {
    bumpData(); // what waits for the connection waits from now (startWaits)
    // A notice that stands gives way at once; else the drop has its moment to pass.
    if (was) say(t);
    else N.timer = setTimeout(() => say(t), OFFLINE_SAID_MS);
    return;
  }
  if (t === "release" && S.screen.kind === "game") {
    N.reloading = true;
    N.timer = setTimeout(() => {
      // Still here after it: this page is the newest there is, or has been reloaded for that version once. The player's own press is left.
      void newer().then(() => {
        N.reloading = false;
        bumpData();
      });
    }, RELOAD_MS);
  }
  say(t);
  if (t === null && was && S.screen.kind === "game") {
    if (was === "offline") toast(PLAY.connected);
    else if (was === "catching-up" || was === "stopped") toast(PLAY.open);
  }
}

/** ServerWorld.onSetBack: the page had said it was connected again, which is said another way once the earlier world is up. */
export function wentBack(lw: ServerWorld, up: boolean): void {
  if (S.live !== lw) return;
  if (S.toast?.text === PLAY.connected || S.toast?.text === PLAY.open) toastGone(S.toast);
  if (up && S.screen.kind === "game") toastLong(PLAY.setBack);
}

/**
 * Called on each redraw (ui/HeroMoment.tsx) with whether the screen is free: a page whose own records begin after the
 * company did (notes.ts) says so, once for a company on this device.
 */
export function watchNotes(free: boolean): void {
  const g = S.game;
  const c = g?.carrier ?? g?.player;
  if (!g || !c || !free || S.toast) return;
  const from = olderThanNotes(g.w, c);
  if (from === null) return;
  const key = worldMark(g.w, c, "notes");
  if (S.onboard.seen.includes(key)) return;
  toastLong(DEVICE.joined(shortDate(from), weekCountedFrom(g.w) !== null));
  queueMicrotask(() => setOnboard({ seen: [...S.onboard.seen, key] }));
}

/** Before a company: whether one can be started on this page, now or once what is wrong is over (ui/ChooseHub.tsx). */
export function mayStart(): boolean {
  const lw = S.live as ServerWorld | null;
  if (!lw || lw.broken) return false;
  const t = lw.trouble;
  return t !== "signed-out" && t !== "suspended" && t !== "release";
}
/** Why starting one has to wait, in the notice's words; null when it doesn't. */
export function startWaits(): string | null {
  const lw = S.live as ServerWorld | null;
  if (!lw || (lw.writer && (lw.trouble === null || lw.trouble === "browser"))) return null;
  return lw.troubleWords() ?? PLAY.startSoon;
}

/** A new world on the page starts with nothing said. */
export function noticeReset(): void {
  clearTimeout(N.timer);
  N.said = null;
  N.reloading = false;
}

/** What stands over the game now, or null. */
export function noticeNow(): Notice | null {
  const lw = S.live as ServerWorld | null;
  if (!lw) return null;
  if (lw.broken) return { kind: "broken", text: SERVER_WORDS.broken, button: "reload" };
  const t = N.said;
  if (!t || lw.trouble === null) return null;
  if (t === "release" && N.reloading) return { kind: t, text: PLAY.reloading, button: null };
  return { kind: t, text: lw.troubleWords() ?? "", button: t === "signed-out" || t === "release" ? "reload" : t === "elsewhere" ? "here" : null };
}
