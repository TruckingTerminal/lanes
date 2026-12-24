import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { companyAccount, leaseDepositFd, type Company, type Truck } from "@lanes/engine";
import { CHIP, MONEY } from "../src/copy.js";
import { HELD_BESIDE } from "../src/copy-cockpit.js";
import { PAYDAY } from "../src/copy-payday.js";
import { heldHow, heldTowardTruck } from "../src/finance.js";
import { TestGame } from "../src/game.js";
import { fdFull, pct } from "../src/format.js";
import { HELP_MAX, helpLine } from "../src/helplines.js";
import { S } from "../src/state.js";
import { Fig } from "../src/ui/Explain.js";
import { Money } from "../src/ui/panels/Money.js";
import { TopBar } from "../src/ui/TopBar.js";
import { GAME_RUN } from "./gamerun.js";
import { all, draw, MiniEl, press, settle, withMiniDom } from "./minidom.js";

/**
 * Page batch P92, item 2: what is held toward a leased truck so far (solvency.ts leaseDepositFd), shown under the cash in the
 * top bar and on Money's cash card while any is held, a smaller figure in the pay card's words with its own help line (the
 * share of each settlement from the config, and the most the lease holds from the truck). The cash figure is the ledger's
 * alone either way, and a company with nothing held sees no new element.
 */

const ctx2d: unknown = new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 0 }) : k === "getImageData" || k === "createImageData" ? () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) : () => undefined), set: () => true });
const proto = MiniEl.prototype as unknown as Record<string, unknown>;
proto.getContext = () => ctx2d;
proto.toDataURL ??= () => "data:,";
const HTML_CLASSES = ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"];
const hadHtml = new Set(HTML_CLASSES.filter((k) => k in globalThis));
const was = { game: S.game, tab: S.tab };

let g: TestGame;
let c: Company;
let t: Truck;

beforeAll(async () => {
  g = await TestGame.create(undefined, undefined, 9_293, GAME_RUN);
  c = g.join("Held Back Freight", "oo", "DAL")!;
  t = g.w.trucksByCompany.get(c.id)![0]!;
  // A settlement is what puts money in the hold: past the first load, so Money is open (tutorial.ts tabLocked).
  c.firstHandBidDay = 0;
  c.delivered = 1;
  S.game = g as never;
  const gl = globalThis as { localStorage?: unknown };
  if (!gl.localStorage) {
    const m = new Map<string, string>();
    gl.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  for (const k of HTML_CLASSES) if (!(k in globalThis)) (globalThis as Record<string, unknown>)[k] = class {};
}, 180_000);
afterAll(() => {
  for (const k of HTML_CLASSES) if (!hadHtml.has(k)) delete (globalThis as Record<string, unknown>)[k];
  S.game = was.game;
  S.tab = was.tab;
});

const cls = (e: MiniEl): string[] => (e.getAttribute("class") ?? "").split(" ").filter(Boolean);
const byClass = (root: MiniEl, k: string): MiniEl[] => all(root).filter((e) => cls(e).includes(k));

/** The top bar drawn; `pressHeld`: the held figure pressed while the page is in place. */
async function topBar(pressHeld = false): Promise<{ wrap: MiniEl; held: MiniEl | undefined; cash: string; keys: string[] }> {
  return withMiniDom(async (root) => {
    draw(root, h(TopBar, null));
    await settle();
    const wrap = byClass(root, "cashwrap")[0]!;
    const cash = byClass(root, "cash")[0]!.textContent;
    const held = byClass(root, "cashheld")[0];
    if (pressHeld && held) press(held);
    return { wrap, held, cash, keys: all(root).map((e) => e.getAttribute("data-help") ?? "").filter(Boolean) };
  });
}
async function money(): Promise<{ line: MiniEl | undefined; big: string }> {
  return withMiniDom(async (root) => {
    draw(root, h(Money, null));
    await settle();
    return { line: byClass(root, "cashheldline")[0], big: byClass(root, "bigcash")[0]!.textContent };
  });
}

describe("with nothing held", () => {
  it("no figure under the cash in the top bar or on Money", async () => {
    t.depositFd = 0;
    expect(leaseDepositFd(g.w, c)).toBe(0);
    expect(heldTowardTruck(g.w, c)).toBeNull();
    const top = await topBar();
    expect(top.wrap.getAttribute("class")).toBe("cashwrap");
    expect(top.held).toBeUndefined();
    expect(top.keys).not.toContain("top.held");
    expect((await money()).line).toBeUndefined();
  });

  it("an amount that rounds to no whole FD shows nothing either", async () => {
    t.depositFd = 0.4;
    expect(heldTowardTruck(g.w, c)).toBeNull();
    expect((await topBar()).held).toBeUndefined();
    t.depositFd = 0;
  });
});

describe("with some held toward the leased truck", () => {
  it("the figure and the most the lease holds come from the engine, the share from the config", () => {
    t.depositFd = 1_234.4;
    const x = heldTowardTruck(g.w, c)!;
    expect(x.heldFd).toBe(leaseDepositFd(g.w, c));
    expect(t.depositDueFd).toBeGreaterThan(0);
    expect(x.dueFd).toBe(t.depositDueFd);
    expect(heldHow(g.w, x)).toBe(HELD_BESIDE.how(pct(g.w.cfg.freeEntry.leases.byValue.escrowShareOfPay), fdFull(t.depositDueFd)));
    expect(heldHow(g.w, { dueFd: null })).toBe(HELD_BESIDE.how(pct(g.w.cfg.freeEntry.leases.byValue.escrowShareOfPay), null));
  });

  it("the top bar: a smaller figure under the cash, the cash unchanged, its help line and a press to Money", async () => {
    t.depositFd = 1_234.4;
    const bal = g.w.ledger.balance(companyAccount(c.id));
    const top = await topBar();
    expect(top.wrap.getAttribute("class")).toBe("cashwrap withheld");
    expect(top.cash).toBe(`${fdFull(bal)} FD`);
    const b = top.held!;
    expect(b.localName).toBe("button");
    expect(b.textContent).toBe(`${CHIP.held("1,234")}${PAYDAY.held("1,234 FD")}`);
    expect(byClass(b, "phone-only")[0]!.textContent).toBe(CHIP.held("1,234"));
    expect(byClass(b, "laptop-only")[0]!.textContent).toBe(PAYDAY.held("1,234 FD"));
    expect(b.getAttribute("aria-label")).toBe(HELD_BESIDE.aria(CHIP.heldRow, "1,234"));
    expect(b.getAttribute("data-help")).toBe("top.held");
    const arg = heldHow(g.w, heldTowardTruck(g.w, c)!);
    expect(b.getAttribute("data-help-arg")).toBe(arg);
    const line = helpLine("top.held", arg)!;
    expect(line.length).toBeLessThanOrEqual(HELP_MAX);
    expect(line).toContain("held toward your truck");
    S.tab = "fleet";
    await topBar(true);
    expect(S.tab).toBe("money");
  });

  it("Money's cash card: the same figure under the cash, opening the lease deposit's own explanation", async () => {
    t.depositFd = 1_234.4;
    const bal = g.w.ledger.balance(companyAccount(c.id));
    const m = await money();
    expect(m.big).toBe(`${fdFull(bal)} FD`);
    const fig = all(m.line!).find((e) => e.localName === "button")!;
    expect(fig.textContent).toBe(PAYDAY.held("1,234 FD"));
    expect(fig.getAttribute("data-explain")).toBe("truck.leaseDeposit");
    expect(fig.getAttribute("data-help")).toBe("money.heldBeside");
    const arg = heldHow(g.w, heldTowardTruck(g.w, c)!);
    expect(fig.getAttribute("data-help-arg")).toBe(arg);
    expect(helpLine("money.heldBeside", arg)!.length).toBeLessThanOrEqual(HELP_MAX);
    t.depositFd = 0;
  });

  it("a figure with no help line of its own keeps the explain line", async () => {
    await withMiniDom(async (root) => {
      draw(root, h(Fig, { k: "money.cash", label: MONEY.cash, children: "1 FD" }));
      await settle();
      const b = all(root).find((e) => e.localName === "button")!;
      expect(b.getAttribute("data-help")).toBe("explain.fig");
      expect(b.getAttribute("data-help-arg")).toBe(MONEY.cash);
    });
  });
});
