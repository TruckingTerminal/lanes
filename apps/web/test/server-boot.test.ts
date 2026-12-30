import { vi } from "vitest";
// The build's flag (build.mjs), before any module of the page reads it: this file is the server's page.
vi.hoisted(() => void (globalThis.__LANES_SERVER__ = true));
import "./seed.js";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { TERMS } from "../../server/src/http/app.js";
import { PLAYERS } from "../../server/test/kit.js";
import * as COPY from "../src/copy-server.js";
import { CANT_SEND, HELP_SERVER, HELP_SERVER_SIGN_IN, JOIN, NOTICE, PLAY, SERVER_WORDS, SIGN_IN, TITLE, WATCH, WIKI_SERVER } from "../src/copy-server.js";
import { GAME_CONFIG } from "../src/game.js";
import { H } from "../src/handlers.js";
import { HELP, HELP_MAX, helpLine } from "../src/helplines.js";
import type { LiveAction } from "../src/live.js";
import { Boot, isFinal, noticeNow, noticeReset, OFFLINE_SAID_MS, RELOAD_MS, SERVED, canOpen, troubleChanged, wentBack } from "../src/server/boot.js";
import { LinkError, type SignInAnswer } from "../src/server/link.js";
import { saying } from "../src/server/saying.js";
import { ServerWorld } from "../src/server/world.js";
import type { PlayerId } from "../src/shared/wire.js";
import { act, answered, order, orderLost, refusalWords, S, toast, toastGone, toastsShown, type SignInRefusal, type TitleMenu } from "../src/state.js";
import { App, ServerNotice } from "../src/ui/App.js";
import { WatchPanel } from "../src/ui/Rack.js";
import { PendingCard } from "../src/ui/panels/Fleet.js";
import gameTime from "../src/wiki/articles/reference/game-time.js";
import oneFairWorld from "../src/wiki/articles/reference/one-fair-world.js";
import worlds from "../src/wiki/articles/start/worlds.js";
import { FakeLink, FakeServer, played, type Played } from "./fakelink.js";
import { all, draw, press, settle, withMiniDom, type MiniEl } from "./minidom.js";

/**
 * The page a server serves (server/boot.ts): who is signed in, the join screen and each answer to an invite, the world
 * behind the title, and what stands over the game while the connection is gone or the session has ended. The links are in
 * memory (fakelink.ts). Then its words, and that no other build holds any of it.
 */
const ADA = PLAYERS[0]!;
const CODE = "Zq3-secret_code7";
const NIGHT: LiveAction = { type: "set_night_stop", choice: "town" };
/** The engine refuses it. */
const NOT: LiveAction = { type: "reserve_withdraw", fd: -1 } as LiveAction;

let base: Played;
beforeAll(async () => {
  base = await played(26);
}, 120_000);

const g = globalThis as Record<string, unknown>;
const had = { location: g.location, history: g.history, window: g.window };
/** The address bar, as far as the boot uses it. */
let address = { pathname: "/", search: "", hash: "", href: "" };
const at = (hash: string): void => void (address = Object.assign(address, { pathname: "/", search: "?v=1", hash }));

let open: ServerWorld[] = [];
beforeEach(() => {
  at("");
  g.location = address;
  g.history = {
    state: null,
    replaceState: (_s: unknown, _t: string, to: string) => {
      address.hash = to.includes("#") ? to.slice(to.indexOf("#")) : "";
    },
  };
  // A toast's own timer (state.ts), by whichever clock the test runs on.
  g.window = { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t) };
  S.screen = { kind: "title", menu: { kind: "connecting" } };
  S.live = null;
  S.game = null;
  S.okText.clear();
  noticeReset();
  toastGone();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const lw of open) lw.close();
  open = [];
  S.live = S.game = null;
  SERVED.boot = null;
  toastGone();
});
afterAll(() => {
  Object.assign(g, had);
  delete g.__LANES_SERVER__;
});

const beat = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** A link of a browser nobody may be signed in on yet: `in` once an invite was taken, and what the invite is answered. */
class DoorLink extends FakeLink {
  in = false;
  door: SignInAnswer = { ok: true };
  readonly codes: string[] = [];
  /** Where the address stood when the world was asked for. */
  hashAtStart: string | null = null;
  slow: Promise<void> | null = null;
  override async me(): Promise<{ player: PlayerId } | null> {
    const who = await super.me();
    return this.in ? who : null;
  }
  override async signIn(code?: string): Promise<SignInAnswer> {
    this.codes.push(code!);
    await this.slow;
    if (this.door.ok) this.in = true;
    return this.door;
  }
  override start(): ReturnType<FakeLink["start"]> {
    this.hashAtStart = address.hash;
    return super.start();
  }
}

interface Door {
  link: DoorLink;
  boot: Boot;
  titles: TitleMenu[];
  entered: ServerWorld[];
  newer: number;
}
/** The boot over such a link, with the page's part of it (main.tsx) as short as it can be. */
async function door(o: { able?: boolean; in?: boolean; pageBuild?: string; server?: FakeServer; during?: (lw: ServerWorld, link: DoorLink) => void } = {}): Promise<Door> {
  const server = o.server ?? (await FakeServer.of(base));
  const link = new DoorLink(server, ADA);
  link.in = o.in ?? false;
  const d: Door = { link, boot: null as unknown as Boot, titles: [], entered: [], newer: 0 };
  d.boot = SERVED.boot = new Boot({
    link,
    able: () => o.able ?? true,
    title: (menu) => {
      d.titles.push(menu);
      S.screen = { kind: "title", menu };
    },
    enter: async (lw) => {
      d.entered.push(lw);
      open.push(lw);
      S.live = lw;
      lw.onTrouble = (t) => troubleChanged(lw, t, () => Promise.resolve());
      lw.onSetBack = (up) => wentBack(lw, up);
      o.during?.(lw, link);
      await lw.rebuild();
    },
    leave: () => {
      S.live?.close();
      S.live = null;
    },
    open: (l) => ServerWorld.open(l, { cuts: null, mono: server.clock.now, retryMs: [2, 5], engine: "Chrome/140", pageBuild: o.pageBuild ?? server.pageBuild }),
    newer: () => {
      d.newer++;
      return Promise.resolve();
    },
  });
  return d;
}
const kinds = (d: Door): string[] => d.titles.map((m) => m.kind);
const now = (d: Door): TitleMenu => d.titles.at(-1)!;

/** What the whole screen says, and its buttons by their words. */
async function shown(): Promise<{ text: string; root: MiniEl; buttons: string[]; html: string }> {
  return withMiniDom((root) => {
    draw(root, h(App, {}));
    const els = all(root);
    return {
      root,
      text: root.textContent.replace(/\s+/g, " "),
      buttons: els.filter((e) => e.localName === "button" && !e.attrs.has("disabled")).map((e) => e.textContent),
      html: els.map((e) => [...e.attrs.values()].join(" ")).join(" "),
    };
  });
}

describe("who this browser is", () => {
  it("nobody, and no invite: says how to get in, and asks again when pressed", async () => {
    const d = await door();
    await d.boot.start();
    expect(kinds(d)).toEqual(["connecting", "signin"]);
    const s = await shown();
    expect(s.text).toContain(TITLE.noInvite);
    expect(s.buttons).toContain(TITLE.again);
    d.link.in = true;
    await d.boot.start();
    expect(now(d)).toEqual({ kind: "ready" });
  });

  it("signed in: the world is up behind the title, and the button enters it", async () => {
    const d = await door({ in: true });
    await d.boot.start();
    expect(kinds(d)).toEqual(["connecting", "connecting", "ready"]);
    expect([d.entered.length, d.entered[0]!.writer, d.link.codes]).toEqual([1, true, []]);
    expect((await shown()).text).toContain(d.entered[0]!.carrier!.name);
    // No private test world and no owner's tool stands on this title.
    expect((await shown()).text).not.toMatch(/test world/i);
  });

  it("signed in, by the link that signed it in: the invite isn't spent again, and leaves the address", async () => {
    at(`#join=${CODE}`);
    const d = await door({ in: true });
    await d.boot.start();
    expect([now(d).kind, d.link.codes, address.hash]).toEqual(["ready", [], ""]);
  });

  it("suspended, or a server that can't be reached: each says so, and Retry starts again", async () => {
    const d = await door({ in: true });
    d.link.fault = "suspended";
    await d.boot.start();
    expect(now(d)).toEqual({ kind: "suspended" });
    let s = await shown();
    expect(s.text).toContain(SIGN_IN.suspended);
    expect(s.buttons.join()).not.toMatch(/Enter|Continue|Join/);
    d.link.fault = "offline";
    await d.boot.start();
    expect(now(d)).toEqual({ kind: "unreachable" });
    s = await shown();
    expect(s.text).toContain("Can't reach the world");
    d.link.fault = null;
    await d.boot.start();
    expect(now(d)).toEqual({ kind: "ready" });
  });

  it("a page of an older version goes to the newest once, and else says the game is being updated", async () => {
    const d = await door({ in: true, pageBuild: "page-0" });
    await d.boot.start();
    expect([now(d).kind, d.newer, d.entered.length]).toEqual(["update", 1, 0]);
    const s = await shown();
    expect(s.text).toContain(TITLE.updating);
    expect(s.buttons).toContain(TITLE.again);
  });

  it("a session that ends before its world is up says why on the title, and lets go of the world", async () => {
    for (const [why, menu] of [["signed-out", "signin"], ["release", "update"], ["elsewhere", "unreachable"]] as const) {
      const d = await door({ in: true, during: (_lw, link) => {
        const heard = link.open.bind(link);
        link.open = (after, on, down) => {
          setTimeout(() => on({ m: "restart", why }), 0);
          return heard(after, () => undefined, down);
        };
      } });
      await d.boot.start();
      expect([why, now(d).kind, S.live]).toEqual([why, menu, null]);
      expect(d.newer).toBe(why === "release" ? 1 : 0);
    }
    const d = await door({ in: true, during: (_lw, link) => void (link.fault = "suspended") });
    await d.boot.start();
    // The first start was read before; the cut is refused.
    expect([now(d).kind, S.live]).toEqual(["suspended", null]);
  });

  it("a start still under way when another begins is nothing", async () => {
    const d = await door({ in: true });
    const first = d.boot.start();
    await Promise.all([first, d.boot.start()]);
    expect(kinds(d).filter((k) => k === "ready")).toHaveLength(1);
  });
});

describe("a browser too old for the world", () => {
  it("is asked nothing and spends no invite: the title says to update it", async () => {
    at(`#join=${CODE}`);
    const d = await door({ able: false });
    await d.boot.start();
    expect([kinds(d), d.link.codes, address.hash]).toEqual([["old"], [], `#join=${CODE}`]);
    const s = await shown();
    expect(s.text).toContain(TITLE.old);
    expect(s.buttons).not.toContain(JOIN.button);
  });

  it("is one without any of the things the page opens the world with", () => {
    const has = { DecompressionStream: class {}, EventSource: class {}, crypto: { subtle: {} }, AbortSignal: { timeout: () => undefined } };
    expect(canOpen(has)).toBe(true);
    for (const x of ["DecompressionStream", "EventSource", "crypto", "AbortSignal"]) expect([x, canOpen({ ...has, [x]: undefined })]).toEqual([x, false]);
    expect([canOpen({ ...has, crypto: {} }), canOpen({ ...has, AbortSignal: {} })]).toEqual([false, false]);
  });
});

describe("the join screen", () => {
  it("says what this is and what a player accepts, has one button, and never shows the code", async () => {
    at(`#join=${CODE}`);
    const d = await door();
    await d.boot.start();
    expect(now(d)).toEqual({ kind: "join", busy: false, why: null });
    const s = await shown();
    for (const x of [JOIN.lead, NOTICE.title, ...NOTICE.body, JOIN.agree]) expect(s.text).toContain(x);
    expect(s.buttons.filter((b) => /join/i.test(b))).toEqual([JOIN.button]);
    expect(`${s.text} ${s.html}`).not.toContain(CODE);
    expect(d.link.codes).toEqual([]); // nothing is spent before the press
  });

  it("the press spends the invite once, takes it out of the address, and opens the world", async () => {
    at(`#join=${encodeURIComponent(CODE)}`);
    const d = await door();
    await d.boot.start();
    let go = (): void => undefined;
    d.link.slow = new Promise((r) => (go = r));
    await withMiniDom(async (root) => {
      draw(root, h(App, {}));
      const button = all(root).find((e) => e.localName === "button" && e.textContent === JOIN.button)!;
      press(button);
      press(button);
      await settle();
    });
    expect(now(d)).toEqual({ kind: "join", busy: true, why: null });
    expect((await shown()).text).toContain(JOIN.busy);
    go();
    for (let i = 0; i < 500 && now(d).kind !== "ready"; i++) await beat(2);
    expect(now(d)).toEqual({ kind: "ready" });
    expect(d.link.codes).toEqual([CODE]);
    expect([d.link.hashAtStart, address.hash, address.search]).toEqual(["", "", "?v=1"]);
  });

  it("each answer has its own words: another press where one can help, and else the start again", async () => {
    const said = new Set<string>();
    for (const why of ["unknown", "used", "expired", "suspended", "rate", "offline"] as SignInRefusal[]) {
      at(`#join=${CODE}`);
      const d = await door();
      d.link.door = { ok: false, why };
      await d.boot.start();
      await d.boot.join();
      expect(now(d)).toEqual({ kind: "join", busy: false, why });
      const s = await shown();
      expect(s.text).toContain(SIGN_IN[why]);
      expect(`${s.text} ${s.html}`).not.toContain(CODE);
      expect([why, s.buttons.includes(JOIN.button), s.buttons.includes(TITLE.again)]).toEqual([why, !isFinal(why), isFinal(why)]);
      said.add(SIGN_IN[why]);
      expect([d.entered.length, S.live]).toEqual([0, null]);
    }
    expect(said.size).toBe(6);
  });

  it("after a wait the same invite still works", async () => {
    at(`#join=${CODE}`);
    const d = await door();
    d.link.door = { ok: false, why: "rate" };
    await d.boot.start();
    await d.boot.join();
    d.link.door = { ok: true };
    await d.boot.join();
    expect([now(d).kind, d.link.codes, address.hash]).toEqual(["ready", [CODE, CODE], ""]);
  });

  it("an invite another tab of this browser has just spent lets this one in too", async () => {
    at(`#join=${CODE}`);
    const d = await door();
    await d.boot.start();
    d.link.door = { ok: false, why: "used" };
    d.link.in = true;
    await d.boot.join();
    expect([now(d).kind, address.hash]).toEqual(["ready", ""]);
  });

  it("an invite's link opened on the open page: the join screen before a world, and only a clean address in one", async () => {
    const d = await door();
    await d.boot.start();
    at("#lesson=first");
    d.boot.addressChanged();
    expect(kinds(d)).toEqual(["connecting", "signin"]);
    at(`#join=${CODE}`);
    d.boot.addressChanged();
    await beat(5);
    expect(now(d).kind).toBe("join");
    await d.boot.join();
    at(`#join=${CODE}2`);
    const n = d.titles.length;
    d.boot.addressChanged();
    expect([address.hash, d.titles.length, d.link.codes]).toEqual(["", n, [CODE]]);
  });
});

/** A page in play: the world on the screen, with its hooks as main.tsx sets them. */
async function playing(): Promise<{ lw: ServerWorld; link: DoorLink; server: FakeServer; newer: () => number }> {
  const d = await door({ in: true });
  await d.boot.start();
  const lw = d.entered[0]!;
  let newer = 0;
  lw.onTrouble = (t) =>
    troubleChanged(lw, t, () => {
      newer++;
      return Promise.resolve();
    });
  lw.onOwnResult = (r, res) => {
    if (answered(r.s, res)) return;
    const ok = S.okText.get(r.s);
    S.okText.delete(r.s);
    if (res.ok) {
      if (ok !== undefined) toast(ok);
    } else toast(`Couldn't: ${res.reason}`, true);
  };
  S.game = lw;
  S.screen = { kind: "game" };
  return { lw, link: d.link, server: d.link.server, newer: () => newer };
}
/** The notice as drawn: its words and its button. */
const notice = (): Promise<{ text: string; button: MiniEl | null; first: MiniEl } | null> =>
  withMiniDom((root) => {
    draw(root, h(ServerNotice, {}));
    const p = all(root).find((e) => e.localName === "p");
    return p ? { text: p.textContent, button: all(root).find((e) => e.localName === "button") ?? null, first: root } : null;
  });

describe("while playing", () => {
  it("a short drop is never said; a longer one is, and so is its end", async () => {
    const { lw, link } = await playing();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    link.drop();
    expect([lw.trouble, noticeNow()]).toEqual(["offline", null]);
    link.restore();
    vi.advanceTimersByTime(OFFLINE_SAID_MS * 2);
    expect([lw.trouble, noticeNow(), S.toast]).toEqual([null, null, null]);
    link.drop();
    vi.advanceTimersByTime(OFFLINE_SAID_MS);
    expect(noticeNow()).toEqual({ kind: "offline", text: SERVER_WORDS.offline, button: null });
    link.restore();
    expect([noticeNow(), S.toast?.text]).toEqual([null, PLAY.connected]);
  });

  it("the world catching up or stopped stands until it is open again", async () => {
    const { server } = await playing();
    for (const state of ["catching-up", "stopped"] as const) {
      server.setState(state);
      expect(await notice()).toMatchObject({ text: SERVER_WORDS[state], button: null });
      server.setState("open");
      expect([await notice(), S.toast?.text]).toEqual([null, PLAY.open]);
      toastGone();
    }
  });

  it("the world set back to an earlier time: said once it is on the page, in place of being connected again", async () => {
    const { lw, link, server } = await playing();
    await server.hours(3);
    lw.advance(1e9);
    const was = lw.w.t;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    link.drop();
    vi.advanceTimersByTime(OFFLINE_SAID_MS);
    link.server = await FakeServer.of(base);
    link.restore();
    vi.useRealTimers();
    expect([noticeNow(), S.toast]).toEqual([null, null]);
    expect(lw.needRebuild).toBe(true);
    await lw.rebuild();
    expect(lw.w.t).toBeLessThan(was);
    expect(toastsShown().list.map((t) => t.text)).toEqual([PLAY.setBack]);
    // A world made again that is no earlier says nothing.
    toastGone();
    await lw.rebuild();
    expect(S.toast).toBeNull();
  });

  it("the world set back and played on past where it stood says the same, and one with nothing missing says nothing", async () => {
    for (const lost of [true, false]) {
      const { lw, link, server } = await playing();
      if (lost) expect(server.order(ADA, { cid: "cid-later-1", a: NIGHT })).toMatchObject({ ok: true });
      await server.hours(2);
      lw.advance(1e9);
      const was = lw.w.t;
      const made = vi.spyOn(console, "error").mockImplementation(() => {});
      link.drop();
      link.server = await FakeServer.of(base);
      await link.server.hours(4);
      link.restore();
      for (const end = Date.now() + 10_000; Date.now() < end && lw.w.t === was; await beat(1)) {
        lw.advance(1e9);
        if (lw.needRebuild) await lw.rebuild();
      }
      expect(lw.w.t).toBeGreaterThan(was);
      expect(lw.w.t).toBe(link.server.r.w.t);
      expect(S.toast?.text === PLAY.setBack).toBe(lost);
      expect(made.mock.calls.length > 0).toBe(lost);
      made.mockRestore();
      toastGone();
    }
  });

  it("signed out, suspended, or open in too many places: the words stand, orders are refused, and one button does what can be done", async () => {
    for (const [why, button] of [["signed-out", PLAY.reload], ["suspended", null], ["elsewhere", PLAY.here]] as const) {
      const { lw, link } = await playing();
      link.send({ m: "restart", why } as Parameters<DoorLink["send"]>[0]);
      const n = (await notice())!;
      expect([why, n.text, n.button?.textContent ?? null]).toEqual([why, SERVER_WORDS[why], button]);
      expect(await order(NIGHT as never, "Done")).toEqual({ ok: false, reason: `Couldn't send that order: ${CANT_SEND[why]}`, unsent: true });
      act(NIGHT as never, "Done");
      await beat();
      expect(S.toast).toMatchObject({ err: true, text: `Couldn't send that order: ${CANT_SEND[why]}` });
      lw.close();
    }
  });

  it("the page left behind starts again from its button", async () => {
    const { lw, link } = await playing();
    link.send({ m: "restart", why: "elsewhere" });
    const was = H.takeover;
    let went: Promise<boolean> | null = null;
    H.takeover = () => void (went = lw.retakeLease());
    press((await notice())!.button!);
    H.takeover = was;
    expect(await went).toBe(true);
    expect([lw.writer, noticeNow()]).toEqual([true, null]);
  });

  it("a new version: says the page will reload, goes to it, and leaves a button if it is still there", async () => {
    const { link, newer } = await playing();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    link.send({ m: "restart", why: "release" });
    expect(noticeNow()).toEqual({ kind: "release", text: PLAY.reloading, button: null });
    await vi.advanceTimersByTimeAsync(RELOAD_MS);
    expect(newer()).toBe(1);
    expect(noticeNow()).toEqual({ kind: "release", text: SERVER_WORDS.release, button: "reload" });
  });

  it("a world that can't go on says so in the page's own words, never the engine's", async () => {
    const { lw } = await playing();
    lw.broken = { at: 1, reason: "x is not a function", reload: true };
    const n = (await notice())!;
    expect([n.text, n.button!.textContent]).toEqual([SERVER_WORDS.broken, PLAY.reload]);
  });

  it("before a company, the panel says what is going on and never asks for a sign-in", async () => {
    const { lw, link } = await playing();
    const says = (): Promise<string> =>
      withMiniDom((root) => {
        draw(root, h(WatchPanel, {}));
        return root.textContent;
      });
    link.fault = "offline";
    expect(await says()).toContain(WATCH.waiting.text);
    const pending = vi.spyOn(lw, "pending").mockReturnValue([{ s: -1, at: 1, a: { type: "join", name: "Eighth", hub: "DAL", look: "m" } }]);
    expect(await says()).toContain(WATCH.registering.text);
    // One the server has and couldn't answer yet: in, whatever the notice says of the world meanwhile.
    pending.mockReturnValue([{ s: 9, at: 1, a: { type: "join", name: "Eighth", hub: "DAL", look: "m" }, late: true } as never]);
    link.server.setState("stopped");
    expect(await says()).toContain(WATCH.saved.text);
    link.server.setState("open");
    pending.mockReturnValue([{ s: -1, at: 1, a: { type: "join", name: "Eighth", hub: "DAL", look: "m" }, unsure: true } as never]);
    expect(await says()).toContain(WATCH.unsure.text);
    pending.mockRestore();
    link.send({ m: "restart", why: "signed-out" });
    expect(await says()).toContain(WATCH.over.text);
    expect(await says()).not.toMatch(/claude\.ai|another tab/);
  });
});

describe("an order", () => {
  /** The page's loop, until something holds. */
  const until = async (lw: ServerWorld, what: () => boolean): Promise<void> => {
    for (const end = Date.now() + 10_000; Date.now() < end && !what(); ) {
      lw.advance(1e9);
      await beat(1);
    }
    expect(what()).toBe(true);
  };

  it("is answered by the engine: its own words when it went through, the reason when it didn't", async () => {
    const { lw } = await playing();
    act(NIGHT as never, "Your drivers will stop in town.");
    await until(lw, () => S.toast !== null);
    expect(S.toast).toMatchObject({ err: false, text: "Your drivers will stop in town." });
    toastGone();
    act(NOT as never, "Never said");
    await until(lw, () => S.toast !== null);
    expect(S.toast!.err).toBe(true);
    expect(S.toast!.text).not.toMatch(/Never said|Sent/);
    expect(S.okText.size).toBe(0);
  });

  it("whose answer takes a while is said to be on its way, with no time for it", async () => {
    const { lw, link } = await playing();
    link.hold = true;
    act(NIGHT as never, "Your drivers will stop in town.");
    await until(lw, () => S.toast !== null);
    expect(S.toast!.text).toMatch(/^Sent: .+\. You'll hear back in a moment\.$/);
    expect(S.toast!.text).not.toMatch(/\d\d:\d\d|takes effect/);
    const card = await withMiniDom((root) => {
      draw(root, h(PendingCard, {}));
      return root.textContent;
    });
    expect(card).toContain(PLAY.onItsWay);
    expect(card).not.toMatch(/\d\d:\d\d/);
    link.letGo();
    await until(lw, () => S.toast?.text === "Your drivers will stop in town.");
  });

  it("asked for in place waits for the engine's answer, as in a test world", async () => {
    const { lw } = await playing();
    const loop = setInterval(() => lw.advance(1e9), 1);
    try {
      expect(await order(NIGHT as never, "Done")).toEqual({ ok: true, at: null });
      const no = await order(NOT as never, "Done");
      expect(no).toMatchObject({ ok: false, reason: expect.stringMatching(/^[A-Z]/) });
      expect(S.toast).toBeNull();
    } finally {
      clearInterval(loop);
    }
  });

  it("the server has and couldn't answer: said to be in, never as not sent, and its result is a toast when it comes", async () => {
    const { lw, link } = await playing();
    link.answers = "late";
    const sentBy = [() => act(NIGHT as never, "Your drivers will stop in town."), async () => expect(await order(NIGHT as never, "Your drivers will stop in town.")).toMatchObject({ ok: true, at: expect.any(Number) })];
    for (const send of sentBy) {
      link.hold = true;
      toastGone();
      void send();
      await until(lw, () => S.toast !== null);
      expect(S.toast).toMatchObject({ err: false, text: PLAY.saved });
      await beat(20);
      expect([lw.pending().length, S.toast!.text]).toEqual([1, PLAY.saved]);
      link.letGo();
      await until(lw, () => S.toast!.text !== PLAY.saved);
      expect(S.toast).toMatchObject({ err: false, text: "Your drivers will stop in town." });
    }
    // One the engine refuses gives the engine's reason, as any order's does.
    link.hold = true;
    act(NOT as never, "Never said");
    await until(lw, () => S.toast!.text === PLAY.saved);
    link.letGo();
    await until(lw, () => S.toast!.err);
    expect(S.toast!.text).not.toMatch(/Never said|Couldn't send/);
    expect(S.okText.size).toBe(0);
  });

  it("no answer came to is never said to be sent or not sent: its result is told when its entry comes, and that it didn't go through when none does", async () => {
    const { lw, link, server } = await playing();
    lw.onLost = orderLost;
    const card = (): Promise<string> => withMiniDom((root) => (draw(root, h(PendingCard, {})), root.textContent));
    const sentBy = [() => act(NIGHT as never, "Your drivers will stop in town."), async () => expect(await order(NIGHT as never, "Your drivers will stop in town.")).toEqual({ ok: false, reason: "", unsent: true })];
    link.answers = "lost";
    for (const send of sentBy) {
      link.hold = true;
      toastGone();
      void send();
      await until(lw, () => lw.pending().length === 1);
      await beat(20);
      expect(S.toast).toMatchObject({ err: false, text: PLAY.unsure });
      expect(await card()).toContain(PLAY.findingOut);
      expect(await card()).not.toContain(PLAY.onItsWay);
      link.letGo();
      await until(lw, () => S.toast?.text === "Your drivers will stop in town.");
      // The notice goes as the news comes: nothing says any more that there is no answer.
      expect(toastsShown().list.map((t) => t.text)).toEqual(["Your drivers will stop in town."]);
      expect(lw.pending()).toEqual([]);
    }
    // None of these reaches the server.
    link.order = () => Promise.reject(new LinkError("offline", "the test's: it never got there"));
    toastGone();
    act(NIGHT as never, "Never said");
    await until(lw, () => S.toast !== null);
    await beat(20);
    server.clock.add(20_000);
    server.tick();
    expect(S.toast).toMatchObject({ err: true, text: PLAY.gone(saying(lw.w, NIGHT as never)) });
    expect([S.okText.size, lw.pending(), toastsShown().list.length]).toEqual([0, [], 1]);
    toastGone();
    // One whose sender's session ends: nobody can say.
    act(NIGHT as never, "Never said");
    await until(lw, () => S.toast?.text === PLAY.unsure);
    link.send({ m: "restart", why: "signed-out" });
    expect(S.toast).toMatchObject({ err: true, text: PLAY.noAnswer });
    expect(toastsShown().list).toHaveLength(1);
  });

  it("no answer came to, sent by the page itself, isn't spoken of", async () => {
    const { lw, link, server } = await playing();
    lw.onLost = orderLost;
    link.order = () => Promise.reject(new LinkError("offline", "the test's: it never got there"));
    await order(NIGHT as never, "");
    await beat(20);
    server.clock.add(20_000);
    server.tick();
    expect([S.toast, lw.pending(), S.okText.size]).toEqual([null, [], 0]);
  });

  it("asked for in place with no answer in eight seconds is said to be sent, and answered by a toast later", async () => {
    const { lw, link } = await playing();
    link.hold = true;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const got = order(NIGHT as never, "Your drivers will stop in town.");
    await vi.advanceTimersByTimeAsync(8000);
    expect(await got).toMatchObject({ ok: true, at: expect.any(Number) });
    link.letGo();
    lw.advance(1e9);
    expect(S.toast?.text).toBe("Your drivers will stop in town.");
  });
});

describe("the words", () => {
  it("the notice goes by the name the server records", () => {
    expect(NOTICE.name).toBe(TERMS);
  });

  it("a help line is held to its length, and each key has one here", () => {
    for (const [k, line] of Object.entries(HELP_SERVER)) {
      expect(line.length, k).toBeLessThanOrEqual(HELP_MAX);
      expect(helpLine(k)).toBe(line);
    }
    expect(HELP_SERVER_SIGN_IN.length).toBeLessThanOrEqual(HELP_MAX);
    expect(HELP["title.signIn"]).toBe(HELP_SERVER_SIGN_IN);
  });

  it("a notice is whole sentences, and a toast short enough for two lines", () => {
    const whole = [JOIN.lead, JOIN.agree, ...NOTICE.body, ...Object.values(SIGN_IN), TITLE.noInvite, TITLE.updating, PLAY.reloading, PLAY.connected, PLAY.open, PLAY.hereDone, PLAY.hereFailed, WATCH.registering.text, WATCH.saved.text, WATCH.waiting.text, WATCH.over.text, PLAY.saved, PLAY.startSoon, PLAY.fees, PLAY.unsure, PLAY.noAnswer, PLAY.gone("refurbishing a trailer"), PLAY.setBack, JOIN.back, TITLE.old, WATCH.unsure.text];
    for (const x of whole) expect(x).toMatch(/^[A-Z].*\.$/);
    for (const x of [PLAY.connected, PLAY.open, PLAY.saved, PLAY.unsure, PLAY.hereDone, PLAY.hereFailed, PLAY.registering("Prairie Wind Freight Lines")]) expect(x.length).toBeLessThanOrEqual(96);
  });

  it("a refusal of two sentences ends with a period, and one of a single sentence has none", () => {
    expect(refusalWords("that load is gone. Someone else took it, or it closed")).toBe("That load is gone. Someone else took it, or it closed.");
    expect(refusalWords("the load picks up in St. Louis")).toBe("The load picks up in St. Louis");
  });

  it("the wiki says how fast an order takes effect here: right away, with no time a little way ahead", () => {
    const said = [worlds, oneFairWorld, gameTime].map((a) => JSON.stringify(a(GAME_CONFIG)));
    for (const x of said) expect(x).not.toMatch(/half a real minute|a few moments later|a little way ahead|a game minute ahead|others just watch/);
    expect(said[0]).toContain(WIKI_SERVER.worldsTabs);
    expect(said[0]).toContain(WIKI_SERVER.guide);
    expect(said[1]).toContain(WIKI_SERVER.orders);
    expect(said[2]).toContain("it takes effect as soon as it reaches the world");
  });
});

describe("the builds", () => {
  const web = dirname(dirname(fileURLToPath(import.meta.url)));
  /** The page's script as build.mjs makes it, with the server's flag on or off. */
  const bundle = async (served: boolean): Promise<string> => {
    const r = await build({
      entryPoints: [join(web, "src", "main.tsx")],
      jsx: "automatic",
      jsxImportSource: "preact",
      loader: { ".png": "empty" },
      bundle: true,
      format: "iife",
      minify: true,
      platform: "browser",
      target: "es2020",
      write: false,
      legalComments: "none",
      define: { __LANES_TEST__: String(!served), "globalThis.__LANES_SERVER__": String(served) },
    });
    return r.outputFiles[0]!.text;
  };
  const texts = (x: unknown): string[] => (typeof x === "string" ? [x] : typeof x === "object" && x !== null ? Object.values(x).flatMap(texts) : []);

  it("the static page holds no server code and none of its words; the server's page holds both", async () => {
    const [still, served] = [await bundle(false), await bundle(true)];
    const code = ["/api/order", "/api/stream", "/api/signin", "#join=", "EventSource", "srvnote", "lanes.srv.cuts"];
    for (const x of code) expect([x, still.includes(x), served.includes(x)]).toEqual([x, false, true]);
    // Whole sentences, as a build writes them: the words this page shares with the rest of the game are short.
    const plain = (s: string): string => s.replace(/\\(['"`])/g, "$1");
    const [a, b] = [plain(still), plain(served)];
    const lines = texts({ ...COPY }).filter((x) => x.length > 30);
    expect(lines.length).toBeGreaterThan(50);
    expect(lines.filter((x) => a.includes(x))).toEqual([]);
    expect(lines.filter((x) => !b.includes(x))).toEqual([]);
    // Where the two pages say a thing differently, each has its own.
    const own = [
      "Think of it as the rent on your spot at the loading dock. The dock doesn't haggle.",
      "You're watching the live world from the stands. You're not running a company in this tab.",
      "Look around the map and the markets. Sign in to play. If your company is open in another tab, Play here instead moves it here.",
      "Play here instead",
      "World stopped",
      "Couldn't send that order: ",
      "I'll remind you before then.",
    ];
    expect(own.filter((x) => !a.includes(x))).toEqual([]);
  }, 60_000);

  it("build.mjs sets the flag for the server's page alone, and no source file reads it another way", () => {
    const text = readFileSync(join(web, "build.mjs"), "utf8");
    expect(text).toContain('"globalThis.__LANES_SERVER__": served ? "true" : "false"');
    for (const f of readdirSync(join(web, "src"), { recursive: true, encoding: "utf8" })) {
      if (!/\.tsx?$/.test(f)) continue;
      const src = readFileSync(join(web, "src", f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "").replace("var __LANES_SERVER__: boolean", "");
      for (const m of src.matchAll(/(.{0,11})__LANES_SERVER__/g)) expect([f, m[1]]).toEqual([f, "globalThis."]);
    }
  });
});
