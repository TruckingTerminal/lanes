import { vi } from "vitest";
// The build's flag (build.mjs), before any module of the page reads it: this file is the server's page.
vi.hoisted(() => void (globalThis.__LANES_SERVER__ = true));
import "./seed.js";
import { h, type ComponentType } from "preact";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PLAYERS } from "../../server/test/kit.js";
import { FEES } from "../src/copy-fees.js";
import { NAMING } from "../src/copy.js";
import { HELP_SERVER, JOIN, NOTE_SERVER, PLAY, SERVER_WORDS, TITLE, WIKI_SERVER } from "../src/copy-server.js";
import { GAME_CONFIG } from "../src/game.js";
import { H } from "../src/handlers.js";
import { NOTE_MAX, noteText, SCREEN_NOTES } from "../src/help/screens.js";
import { HELP_MAX } from "../src/helplines.js";
import { noticeReset, troubleChanged } from "../src/server/boot.js";
import { ServerWorld, type SentRecord } from "../src/server/world.js";
import { feed, S, toastGone } from "../src/state.js";
import { ChooseHub, choosing, pickHome } from "../src/ui/ChooseHub.js";
import { FeeCard } from "../src/ui/FeeCard.js";
import { closeFeeSheet, FeeNotice, FeeSheet, openFeeSheet, watchFees } from "../src/ui/FeeNotice.js";
import { FeesPage } from "../src/ui/panels/Fees.js";
import { TopBar } from "../src/ui/TopBar.js";
import weeklyFee from "../src/wiki/articles/money/the-weekly-fee-and-authority-fee.js";
import screensShell from "../src/wiki/articles/reference/screens-shell.js";
import worlds from "../src/wiki/articles/start/worlds.js";
import { FakeLink, FakeServer, played, type Played } from "./fakelink.js";
import { at, feesConfig, feesWorld, type FeesWorld } from "./fees-a-world.js";
import { all, draw, press, settle, withMiniDom, type MiniEl } from "./minidom.js";

/**
 * The screens the server's page shares with the page that keeps its own worlds, where the two say or do something else: play
 * money beside a fee, the company's name while the connection is gone, a page that can't go on, and what the wiki says of
 * more than one page. Each is read with the build's flag on, and again with it off.
 */
const NEW = "pl-new-0007";

/** What the other page does or says. */
function other<T>(f: () => T): T {
  globalThis.__LANES_SERVER__ = false;
  const back = (): void => void (globalThis.__LANES_SERVER__ = true);
  try {
    const r = f();
    if (r instanceof Promise) return r.finally(back) as T;
    back();
    return r;
  } catch (e) {
    back();
    throw e;
  }
}
const g = globalThis as Record<string, unknown>;
const hadWindow = g.window;
afterAll(() => {
  g.window = hadWindow;
  delete g.__LANES_SERVER__;
});
/** A screen as drawn: its words, and its elements. */
const shown = (part: unknown): Promise<{ text: string; els: MiniEl[] }> =>
  withMiniDom(async (root) => {
    draw(root, h("div", null, h(part as ComponentType, null)));
    await settle();
    return { text: root.textContent.replace(/\s+/g, " "), els: all(root) };
  });

describe("the title and the join screen", () => {
  it("say what the game is, and whom to ask for a link", () => {
    expect(JOIN.lead).toBe("You're invited to LANES, a crypto game about running your own trucking company. Everyone plays in one shared world, and it keeps running day and night, even while you're away.");
    expect(TITLE.noInvite).toMatch(/ask the person who invited you for a new link\.$/);
  });
});

describe("a fee is paid with play money", () => {
  let x: FeesWorld;
  beforeAll(() => {
    x = feesWorld(feesConfig(true), 5_353, 24);
  }, 120_000);
  beforeEach(() => {
    S.game = x.g as never;
  });
  afterEach(() => {
    at(x, "calm");
    S.game = null;
  });

  it("the Fees page says so in one sentence before the bill, and the other page says what it always did", async () => {
    const here = await shown(FeesPage);
    expect(here.text.split(PLAY.fees)).toHaveLength(2);
    expect(here.text.indexOf(PLAY.fees)).toBeLessThan(here.text.indexOf(FEES.billHead));
    expect(here.text).not.toContain(FEES.aside);
    // In the aside's place and as short, so the amount and the day stand where they stood.
    expect(PLAY.fees.length).toBeLessThanOrEqual(FEES.aside.length);
    const there = await other(() => shown(FeesPage));
    expect(there.text).toContain(FEES.aside);
    expect(there.text).not.toContain(PLAY.fees);
  });

  it("the notice of a fee says so after the amount and the day, with a bill to come and with one unpaid", async () => {
    for (const s of ["coming", "dueSoon", "stopped"] as const) {
      at(x, s);
      const here = (await shown(FeeNotice)).els.filter((e) => /^fee(head|line)$/.test(e.attrs.get("class") ?? "")).map((e) => e.textContent);
      const there = await other(async () => (await shown(FeeNotice)).els.filter((e) => /^fee(head|line)$/.test(e.attrs.get("class") ?? "")).map((e) => e.textContent));
      expect(there.length).toBeGreaterThan(1);
      expect(here).toEqual([...there, PLAY.fees]);
    }
  });

  it("the card on Money and the sheet of a stopped company say so where they ask for the amount", async () => {
    for (const s of ["calm", "coming", "dueSoon", "stopped", "closed"] as const) {
      at(x, s);
      const [here, there] = [await shown(FeeCard), await other(() => shown(FeeCard))];
      expect(there.text).not.toContain(PLAY.fees);
      // A closed company's card asks for nothing.
      expect([s, here.text.includes(PLAY.fees)]).toEqual([s, s !== "closed"]);
      expect(here.text.replace(PLAY.fees, "")).toBe(there.text);
    }
    at(x, "stopped");
    openFeeSheet("stopped");
    const sheet = async (): Promise<string[]> => {
      const { els } = await shown(FeeSheet);
      const card = els.find((e) => (e.attrs.get("class") ?? "").includes("feesheet"))!;
      return all(card).filter((e) => e.localName === "p" || e.localName === "button").map((e) => e.textContent);
    };
    const [here, there] = [await sheet(), await other(sheet)];
    closeFeeSheet();
    expect(here.filter((l) => l !== PLAY.fees)).toEqual(there);
    // After the price, before the button that pays it.
    const k = here.indexOf(PLAY.fees);
    expect(k).toBeGreaterThan(0);
    expect(here.slice(0, k).join(" ")).toMatch(/\$5/);
    expect(here.slice(0, k).join(" ")).not.toContain(FEES.payNow);
  });

  it("the article on the fees says it of this world, and the other page's of a test world", () => {
    const read = (): string => JSON.stringify(weeklyFee(GAME_CONFIG).body);
    expect(read()).toContain(WIKI_SERVER.feeMoney);
    expect(read()).not.toMatch(/In a test world, both the FD/);
    expect(other(read)).toBe(read().replace(WIKI_SERVER.feeMoney, "In a test world, both the FD and the dollars in your wallet are play money."));
  });

  it("a new company's first line about its fee says so right after the amount and the day", () => {
    // Said at a world's first look, once: each page looks at a world of its own.
    const first = (y: FeesWorld): string => {
      watchFees(y.g as never);
      return feed(y.g).ticker.find((l) => l.key === "fees:state")!.text;
    };
    const [mine, its] = [feesWorld(feesConfig(true), 5_353, 24), feesWorld(feesConfig(true), 5_353, 24)];
    S.game = mine.g as never;
    const here = first(mine);
    expect(here).toMatch(/^Your first weekly fee, \$[\d.]+, is due [^.]+\. /);
    expect(here.slice(here.indexOf(". ") + 2).startsWith(PLAY.fees)).toBe(true);
    S.game = its.g as never;
    expect(other(() => first(its))).toBe(here.replace(`${PLAY.fees} `, ""));
  }, 60_000);
});

describe("the company's name while the connection is gone", () => {
  let base: Played;
  let lw: ServerWorld;
  let link: FakeLink;
  let server: FakeServer;
  beforeAll(async () => {
    base = await played(26);
  }, 120_000);
  beforeEach(async () => {
    g.window = { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t) };
    server = await FakeServer.of(base);
    link = new FakeLink(server, NEW);
    lw = await ServerWorld.open(link, { cuts: null, mono: server.clock.now, retryMs: [2, 5], engine: "Chrome/140" });
    noticeReset();
    S.live = S.game = lw;
    lw.onTrouble = (t) => troubleChanged(lw, t);
    await lw.rebuild();
    S.platform = { db: null, uid: NEW, owner: false, local: false };
    S.screen = { kind: "game" };
    pickHome(lw.w.net.starterIdx[0]!);
  });
  afterEach(() => {
    lw.close();
    noticeReset();
    S.live = S.game = null;
    S.entry = { ...S.entry, stage: "home", hub: null, rings: null };
    toastGone();
    vi.restoreAllMocks();
  });
  const field = (els: MiniEl[]): MiniEl => els.find((e) => e.localName === "input")!;
  const start = (els: MiniEl[]): MiniEl => els.find((e) => e.getAttribute("data-help") === "hub.start")!;
  const typed = (el: MiniEl): string => String((el as unknown as { value?: string }).value ?? el.getAttribute("value") ?? "");
  const type = async (root: MiniEl, text: string): Promise<void> => {
    const el = field(all(root));
    (el as unknown as { value: string }).value = text;
    press(el, "input");
    await settle();
  };

  it("the screen stays, the name stays, Start waits with the notice's words, and works again when it is back", async () => {
    const city = lw.w.net.hubs[S.entry.hub!]!;
    const chose = vi.spyOn(H, "choose").mockImplementation(() => undefined);
    await withMiniDom(async (root) => {
      const again = async (): Promise<MiniEl[]> => {
        draw(root, h(ChooseHub, {}));
        await settle();
        return all(root);
      };
      await again();
      await type(root, "Prairie Wind");
      expect(start(all(root)).getAttribute("aria-disabled")).toBeNull();
      for (const [go, back, words] of [
        [() => link.drop(), () => link.restore(), SERVER_WORDS.offline],
        [() => link.server.setState("catching-up"), () => link.server.setState("open"), SERVER_WORDS["catching-up"]],
        [() => link.server.setState("stopped"), () => link.server.setState("open"), SERVER_WORDS.stopped],
      ] as const) {
        go();
        expect(choosing()).toBe(true);
        let els = await again();
        expect([typed(field(els)), start(els).getAttribute("aria-disabled"), start(els).getAttribute("data-help-shut")]).toEqual(["Prairie Wind", "true", words]);
        press(start(els));
        expect(chose).not.toHaveBeenCalled();
        back();
        els = await again();
        expect([choosing(), typed(field(els)), start(els).getAttribute("aria-disabled")]).toEqual([true, "Prairie Wind", null]);
      }
      press(all(root).find((e) => e.localName === "form")!, "submit");
      expect(chose).toHaveBeenCalledWith("Prairie Wind", city.id, "oo", "m");
    });
  });

  it("while the world is made again too; and it is over when the session is", async () => {
    link.send({ m: "restart", why: "away" });
    expect([lw.writer, lw.trouble, choosing()]).toEqual([false, null, true]);
    expect(start((await shown(ChooseHub)).els).getAttribute("data-help-shut")).toBe(PLAY.startSoon);
    await lw.rebuild();
    expect(start((await shown(ChooseHub)).els).getAttribute("aria-disabled")).toBeNull();
    link.send({ m: "restart", why: "elsewhere" });
    expect(choosing()).toBe(true); // it can be taken up again from the notice
    await lw.retakeLease();
    link.send({ m: "restart", why: "signed-out" });
    expect(choosing()).toBe(false);
  });

  it("a start that didn't get through brings the screen back with the name; another city, or Back, starts an empty one", async () => {
    await withMiniDom(async (root) => {
      draw(root, h(ChooseHub, {}));
      await settle();
      await type(root, "Prairie Wind");
    });
    const sending = lw.submit({ type: "join", name: "Prairie Wind", hub: lw.w.net.hubs[S.entry.hub!]!.id, look: "m" } as never);
    link.fault = "offline";
    expect(choosing()).toBe(false); // the panel says the company is being registered
    expect((await sending as SentRecord).unsure).toBe(true);
    expect(choosing()).toBe(false); // as long as nobody knows
    link.fault = null;
    for (let i = 0; i < 2; i++) {
      await new Promise((r) => setTimeout(r, 5));
      server.clock.add(20_000);
      server.tick();
    }
    expect(choosing()).toBe(true);
    expect(typed(field((await shown(ChooseHub)).els))).toBe("Prairie Wind");
    pickHome(S.entry.hub!);
    expect(typed(field((await shown(ChooseHub)).els))).toBe("");
  });

  it("the other page's screen goes as soon as it can't send, and keeps no name", async () => {
    await other(async () => {
      expect(choosing()).toBe(true);
      await withMiniDom(async (root) => {
        draw(root, h(ChooseHub, {}));
        await settle();
        await type(root, "Prairie Wind");
        expect(root.textContent).toContain(NAMING.start(lw.w.net.hubs[S.entry.hub!]!.name));
      });
      expect(typed(field((await shown(ChooseHub)).els))).toBe("");
      link.drop();
      expect(choosing()).toBe(false);
    });
  });
});

describe("a page that can't go on", () => {
  it("has a plain sentence under World stopped, and the other page keeps the reason there", async () => {
    const server = await FakeServer.of(await played(8));
    const lw = await ServerWorld.open(new FakeLink(server, PLAYERS[0]!), { cuts: null, mono: server.clock.now });
    await lw.rebuild();
    S.live = S.game = lw;
    lw.broken = { at: 1, reason: "x is not a function", reload: true };
    const title = async (): Promise<string | undefined> => (await shown(TopBar)).els.find((e) => e.childNodes.length === 1 && e.textContent === "World stopped")?.attrs.get("title");
    expect(await title()).toBe(SERVER_WORDS.broken);
    expect(await other(title)).toBe("x is not a function");
    lw.close();
    S.live = S.game = null;
  }, 60_000);
});

describe("the wiki and the help", () => {
  const esc = (s: string): string => s.replace(/&/g, "&amp;");
  it("say that every open page runs the company, and what happens with too many; the other page keeps one tab at a time", () => {
    const here = screensShell(GAME_CONFIG).body;
    for (const x of [NOTE_SERVER.what, NOTE_SERVER.does, WIKI_SERVER.watching, `<b>${PLAY.here}</b>`, HELP_SERVER["server.here"]]) expect(here).toContain(esc(x));
    expect(here).not.toMatch(/one tab at a time|Play here instead|moves it here|your company moves here/);
    expect([SCREEN_NOTES.watch.what, SCREEN_NOTES.watch.does]).toEqual([NOTE_SERVER.what, NOTE_SERVER.does]);
    expect(noteText(SCREEN_NOTES.watch).length).toBeLessThanOrEqual(NOTE_MAX);
    const there = other(() => screensShell(GAME_CONFIG).body);
    expect(there).toContain("You can only run your company in one tab at a time. If it's open in another tab or on another device, this tab just watches. Press one button and your company moves here.");
    expect(there).toContain("<b>Play here instead</b>");
    expect(there).not.toContain(WIKI_SERVER.watching);
  });

  it("say that each device needs its own invite, and that test worlds aren't here; the other page says neither", () => {
    const here = worlds(GAME_CONFIG).body;
    for (const x of [WIKI_SERVER.worldsDevices, WIKI_SERVER.worldsTest]) expect(here.split(`<p>${x}</p>`)).toHaveLength(2);
    expect(here.indexOf(WIKI_SERVER.worldsTest)).toBeGreaterThan(here.indexOf("Test worlds</h2>"));
    // Nothing else in the article moved: with what this page adds and rewords put back, it is the other page's.
    const there = other(() => worlds(GAME_CONFIG).body);
    expect(there).not.toMatch(/invite|aren't part of this page/);
    const heads = (s: string): string[] => s.match(/<h[23][^>]*>.*?<\/h[23]>/g) ?? [];
    expect(heads(here)).toEqual(heads(there));
  });

  it("the words over Start fit a help line", () => {
    for (const x of [PLAY.startSoon, SERVER_WORDS.offline, SERVER_WORDS["catching-up"], SERVER_WORDS.stopped, SERVER_WORDS.elsewhere]) expect(x.length).toBeLessThanOrEqual(HELP_MAX);
  });
});
