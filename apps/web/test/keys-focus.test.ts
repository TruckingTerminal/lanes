import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h, type VNode } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { TestGame } from "../src/game.js";
import { helpTextOf } from "../src/helptip.js";
import { S } from "../src/state.js";
import { Btn, shutPress } from "../src/ui/bits.js";
import { focusMoreTile } from "../src/ui/More.js";
import { DeliveredCard } from "../src/ui/panels/Rolling.js";
import { backs, byKey } from "./helpguard.js";
import { all, draw, type MiniEl, press, settle, withMiniDom } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P85b, part A: the keyboard and the focus. A shut button with a reason stays in the keyboard's reach and its
 * press does nothing; Back from a screen under More puts focus on its tile (More's heading where the tile is gone); the
 * pay summary has the pay card's Close, and Esc closes it through that Close.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

type Props = Record<string, unknown>;

describe("a shut button with a reason", () => {
  it("is focusable (aria-disabled, not disabled), says its reason, and its press does nothing", () => {
    let pressed = 0;
    const v = Btn({ disabled: true, help: "staff.hire", helpArg: "Lan Okafor", shut: "Every truck here has its driver.", onClick: () => void pressed++, onPointerDown: () => void pressed++, children: "Hire" }) as VNode<Props>;
    expect(v.type).toBe("button");
    expect(v.props.disabled).toBe(false);
    expect(v.props["aria-disabled"]).toBe("true");
    expect(v.props["data-help-shut"]).toBe("Every truck here has its driver.");
    expect(v.props.onClick).toBe(shutPress);
    expect(v.props.onPointerDown).toBeUndefined();
    let prevented = 0;
    let stopped = 0;
    (v.props.onClick as (ev: unknown) => void)({ preventDefault: () => void prevented++, stopPropagation: () => void stopped++ });
    expect([pressed, prevented, stopped]).toEqual([0, 1, 1]);
    // The bubble reads the reason off the shut control, at focus and at a long press alike (helptip.ts).
    const attrs: Record<string, string> = { "data-help": "staff.hire", "data-help-arg": "Lan Okafor", "data-help-shut": "Every truck here has its driver.", "aria-disabled": "true" };
    expect(helpTextOf({ getAttribute: (k: string) => attrs[k] ?? null, disabled: false } as unknown as Element)).toBe("Every truck here has its driver.");
  });

  it("one with no reason is shut outright; an open one presses as before", () => {
    const bare = Btn({ disabled: true, help: "staff.hire", helpArg: "x", children: "Hire" }) as VNode<Props>;
    expect(bare.props.disabled).toBe(true);
    expect(bare.props["aria-disabled"]).toBeUndefined();
    let pressed = 0;
    const open = Btn({ help: "staff.hire", helpArg: "x", shut: "Why", onClick: () => void pressed++, children: "Hire" }) as VNode<Props>;
    expect(open.props.disabled).toBeFalsy();
    expect(open.props["aria-disabled"]).toBeUndefined();
    (open.props.onClick as (ev: unknown) => void)({});
    expect(pressed).toBe(1);
  });

  it("looks as a disabled one does: the same plates, no hover or press plate", () => {
    const page = src("page.html");
    expect(page).toContain('.btn:is([disabled], [aria-disabled="true"]):where(:not(.ghost, .tabs .btn)) { --pl: var(--plate-off);');
    expect(page).toContain('.btn.sm:is([disabled], [aria-disabled="true"]):where(.primary, .on):where(:not(.ghost, .tabs .btn)) { --pl: var(--plate-sm-offlit); }');
    expect(page).toContain('.btn:where(:not(.ghost, .tabs .btn, [disabled], [aria-disabled="true"])):active');
    expect(page).not.toMatch(/\.btn\[disabled\]/);
  });
});

describe("Back to More", () => {
  type Fake = { tag: string; rects: number; focused: number; scrolled: number; tabIndex: number; isConnected: boolean; closest: (s: string) => unknown; querySelector: (s: string) => unknown; getClientRects: () => unknown[]; focus: () => void; scrollIntoView: () => void };
  const doc = (tiles: Record<string, Fake>, head: Fake): { d: { activeElement: unknown; body: unknown; querySelectorAll: (s: string) => Fake[]; querySelector: (s: string) => unknown }; asked: string[] } => {
    const asked: string[] = [];
    const body = { tag: "body" };
    const d = {
      activeElement: body as unknown,
      body,
      querySelectorAll: (s: string) => {
        asked.push(s);
        const m = /data-tab="([a-z]+)"/.exec(s);
        return m && tiles[m[1]!] ? [tiles[m[1]!]!] : [];
      },
      querySelector: (s: string) => (s === "nav.office" ? { closest: () => ({ querySelector: (q: string) => (q === ":scope > .panel-head h2" ? head : null) }) } : null),
    };
    return { d, asked };
  };
  const el = (tag: string, d: { activeElement: unknown }): Fake => {
    const e: Fake = {
      tag,
      rects: 1,
      focused: 0,
      scrolled: 0,
      tabIndex: 0,
      isConnected: true,
      closest: () => null,
      querySelector: () => null,
      getClientRects: () => (e.rects ? [{}] : []),
      focus: () => {
        e.focused++;
        d.activeElement = e;
      },
      scrollIntoView: () => void e.scrolled++,
    };
    return e;
  };
  const g = globalThis as Record<string, unknown>;
  const had = "document" in g;
  const saved = g.document;
  afterEach(() => {
    if (had) g.document = saved;
    else delete g.document;
  });

  it("puts focus on the tile the player came from, else on More's heading; never pulls focus from where the player put it", () => {
    const holder = { activeElement: null as unknown };
    const staff = el("staff", holder);
    const head = el("h2", holder);
    const { d } = doc({ staff }, head);
    g.document = d;
    // The tile focus lands on is the screen's own.
    holder.activeElement = d.activeElement;
    Object.defineProperty(d, "activeElement", { get: () => holder.activeElement, set: (v) => void (holder.activeElement = v), configurable: true });
    holder.activeElement = d.body;
    focusMoreTile("staff");
    expect(holder.activeElement).toBe(staff);
    expect(staff.scrolled).toBe(1);
    // Its tile gone (or drawn nowhere): More's heading, made focusable for it.
    holder.activeElement = d.body;
    staff.rects = 0;
    focusMoreTile("staff");
    expect(holder.activeElement).toBe(head);
    expect(head.tabIndex).toBe(-1);
    // Focus already somewhere on the page: it stays.
    const other = el("other", holder);
    holder.activeElement = other;
    staff.rects = 1;
    focusMoreTile("staff");
    expect(holder.activeElement).toBe(other);
    expect(staff.focused).toBe(1);
  });

  it("each screen's Back to More asks for it once More is drawn, and every tile names its screen", () => {
    const rack = src("ui", "Rack.tsx");
    expect(rack).toMatch(/to="More"\n\s+onBack=\{\(\) => \{\n\s+setTab\("more"\);\n\s+setTimeout\(\(\) => focusMoreTile\(tab\), 30\);/);
    const more = src("ui", "More.tsx");
    expect(more).toContain('class="osoon" data-tab={id}');
    expect(more).toContain("data-tab={id} data-need=");
  });
});

describe("the pay summary's Close and Esc", () => {
  const g = globalThis as Record<string, unknown>;
  const keep = { add: g.addEventListener, remove: g.removeEventListener };
  afterEach(() => {
    g.addEventListener = keep.add;
    g.removeEventListener = keep.remove;
    Object.assign(S, { game: null, delivered: null, payEach: false });
    S.paidQueue = [];
  });

  it("the summary has one Close at its head; it and Esc close the summary and every card it stands for", async () => {
    const game = await TestGame.create(undefined, undefined, 5_353, GAME_RUN);
    const c = game.join("Mesa Lantern Freight", "oo", "LAX")!;
    const t = game.w.trucksByCompany.get(c.id)![0]!;
    const mem = new Map<string, string>();
    const gl = globalThis as { localStorage?: unknown };
    gl.localStorage ??= { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    S.game = game as never;
    const line = { load: 2_000, settlement: 0, fuel: 400, tolls: 20, driver: 0, upkeep: 60, lessor: 0, held: 0, draw: 0, detention: 0, detentionAt: { pickupH: 0, deliveryH: 0 }, yours: 1_520 };
    const card = (key: string) => ({ from: "Fresno", to: "Reno", lateH: 0, line, paid: "Paid on delivery.", hiredDriver: null, truckId: t.id, key });
    const pile = () => {
      S.delivered = card("a");
      S.paidQueue = [card("b"), card("c"), card("d")];
      S.payEach = false;
    };
    const keys: ((ev: unknown) => void)[] = [];
    g.addEventListener = (type: string, f: (ev: unknown) => void) => void (type === "keydown" && keys.push(f));
    g.removeEventListener = (type: string, f: (ev: unknown) => void) => void (type === "keydown" && keys.splice(keys.indexOf(f), 1));
    await withMiniDom(async (root: MiniEl) => {
      for (const k of ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"]) (g as Record<string, unknown>)[k] ??= class {};
      // Its Close: one, at the head's left, as the pay card's.
      pile();
      // A second draw runs the first one's effects (minidom.ts): the Close is on the page's stack of ways back.
      draw(root, h(DeliveredCard, null));
      await settle();
      draw(root, h(DeliveredCard, null));
      await settle();
      expect(byKey(root, "pay.each")).toBeTruthy();
      const closes = backs(root);
      expect(closes.length).toBe(1);
      expect(closes[0]!.getAttribute("data-help")).toBe("back.close");
      expect(closes[0]!.parentNode?.getAttribute("class")).toBe("payhead");
      press(closes[0]!);
      expect(S.delivered).toBeNull();
      expect(S.paidQueue).toEqual([]);
      // Esc: through that Close (so focus goes back to what opened it, ui/Back.tsx), here pressed by the page's query.
      pile();
      draw(root, h(DeliveredCard, null));
      await settle();
      draw(root, h(DeliveredCard, null));
      await settle();
      expect(keys.length).toBeGreaterThan(0);
      const doc = document as unknown as { querySelector: (s: string) => unknown };
      let asked = "";
      doc.querySelector = (s: string) => {
        if (s.includes(".backbtn")) {
          asked = s;
          const b = all(root).find((e) => (e.getAttribute("class") ?? "").includes("backbtn"));
          return b ? { click: () => press(b) } : null;
        }
        return null;
      };
      for (const f of [...keys]) f({ key: "Tab", target: null, defaultPrevented: false });
      expect(S.delivered).not.toBeNull();
      for (const f of [...keys]) f({ key: "Escape", target: null, defaultPrevented: false });
      expect(asked).toBe(".paysum .payhead > .backbtn");
      expect(S.delivered).toBeNull();
      expect(S.paidQueue).toEqual([]);
    });
  }, 120_000);
});
