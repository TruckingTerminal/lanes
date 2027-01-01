import "./seed.js";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, LEVERS_BEFORE_2026_12_30, type EconomyConfig } from "@lanes/config";
import { companyAccount, dayOf, encodeWorld, trucksInReach, type Company, type Load, type VettingTier, type World } from "@lanes/engine";
import { freeNear, ticketOf, trucksNear } from "../src/brokerdesk.js";
import { DESK } from "../src/copy-broker.js";
import { cutExtras } from "../src/cuts.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { helpLine } from "../src/helplines.js";
import { S } from "../src/state.js";
import { Book } from "../src/ui/panels/Brokerage.js";
import { all, draw, withMiniDom } from "./minidom.js";

/**
 * The desk's count of the trucks near a pickup (brokerdesk.ts trucksNear): what a ticket says of them, that it is the
 * count the shippers' rule goes by (engine tenderCover.ts trucksInReach), and that reading it changes no world.
 */
const ON = GAME_CONFIG;
const rate = (x: number): string => x.toFixed(2);
const OFF: EconomyConfig = applyLevers(GAME_CONFIG, LEVERS_BEFORE_2026_12_30);
const VETS: VettingTier[] = [0, 1, 2];

/** A test world with a player's carrier and its brokerage, open to any carrier, its order posting what is left. */
async function opened(seed: number, cfg: EconomyConfig): Promise<{ g: TestGame; w: World; b: Company }> {
  const g = await TestGame.create(undefined, undefined, seed, cfg);
  const w = g.w;
  const c = g.join("Near Count Freight", "fleet", "DAL")!;
  if (w.ladder) w.ladder.brokerage = dayOf(w.t, w.cfg);
  w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 200_000, "test");
  const capital = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 40_000;
  expect(g.act({ type: "form_brokerage", name: "Near Count Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
  const b = g.brokerage!;
  b.vetting = 0;
  b.orders = [{ kind: "broker", marginPct: 0.12, maxOpenLoads: 40 }] as Company["orders"];
  return { g, w, b };
}
const brokered = (w: World): Load[] => [...w.loads.values()].filter((l) => l.status === "open" && l.brokerId !== null);

describe("the count and the shippers' rule", () => {
  let g: TestGame;
  let w: World;
  let b: Company;
  const saved = S.game;
  beforeAll(async () => {
    ({ g, w, b } = await opened(30_12, ON));
  }, 300_000);
  afterAll(() => {
    S.game = saved;
  });

  it("free and due together are the trucks the engine's rule counts, at every vetting, hour after hour", () => {
    const seen = { free: 0, due: 0, empty: 0, loads: 0, waiting: 0 };
    for (let hour = 1; hour <= 24 * 10; hour++) {
      g.stepHour();
      if (hour % 7 !== 0) continue; // every hour of the day in turn
      for (const l of w.loads.values()) {
        if (l.status !== "open") continue;
        seen.loads++;
        for (const vet of VETS) {
          const n = trucksNear(w, l, vet);
          expect(n.free + n.due, `load ${l.id}, vetting ${vet}, hour ${hour}`).toBe(trucksInReach(w, vet, l));
          expect(n.hauling).toBeLessThanOrEqual(n.due);
          if (n.free) seen.free++;
          else if (n.due) seen.due++;
          else seen.empty++;
          if (n.due > n.hauling) seen.waiting++;
        }
      }
      // A load's own vetting is what the desk counts by: Standard at least on a hot one, as the shippers' rule has it.
      for (const l of brokered(w)) if (l.hot > 0) expect(l.vet).toBeGreaterThanOrEqual(1);
    }
    expect(Math.min(seen.free, seen.due, seen.empty, seen.waiting)).toBeGreaterThan(20);
    expect(seen.loads).toBeGreaterThan(500);
  }, 300_000);

  it("a ticket says each of the three, and only the last makes the desk say to decline", async () => {
    const open = [...w.loads.values()].filter((l) => l.status === "open" && l.shipperId === null && !l.contractId && l.latestPickupT !== undefined && l.latestPickupT > w.t + 3 * 1440);
    const find = (ok: (n: ReturnType<typeof trucksNear>) => boolean) => open.find((l) => ok(trucksNear(w, l, 0)))!;
    const states = [
      { l: find((n) => n.free > 0 && n.due > 0), vet: 0 as VettingTier, warn: false, says: (n: ReturnType<typeof trucksNear>) => DESK.nearDue(n.free, n.due, n.hauling) },
      { l: find((n) => n.free === 0 && n.due > 0), vet: 0 as VettingTier, warn: false, says: (n: ReturnType<typeof trucksNear>) => DESK.nearDue(0, n.due, n.hauling) },
      { l: find((n) => n.free > 0), vet: 2 as VettingTier, warn: true, says: () => "No truck near the pickup, and none due." }, // nobody passes Strict yet
    ];
    S.game = g as never;
    g.inView = "brokerage";
    const mine = [...w.loads.values()].filter((l) => l.brokerId === b.id);
    for (const l of mine) l.brokerId = null;
    try {
      for (const { l, vet, warn, says } of states) {
        const was = { ...l };
        // Offered at a margin that leaves a truck less than trucks ask.
        Object.assign(l, { brokerId: b.id, hot: 0, vet, hold: { brokerId: b.id, until: w.t + 600, declinable: true, marginPct: 0.12 } });
        while (ticketOf(w, l, 0.12).askPerMi <= ticketOf(w, l, 0.12).postPerMi + 0.05) l.shipperRate *= 0.8;
        const t = ticketOf(w, l, 0.12);
        await withMiniDom((root) => {
          draw(root, h(Book, null));
          const at = all(root).find((e) => e.getAttribute("data-load") === String(l.id))!;
          expect(at.textContent).toContain(says(trucksNear(w, l)));
          const warning = `no truck is near the pickup and none is due there, and trucks ask ${rate(t.askPerMi)}/mi while you'd pay ${rate(t.postPerMi)}.`;
          if (warn) expect(root.textContent).toContain(warning);
          else expect(root.textContent).not.toContain("If you post it, you could lose it.");
        });
        if (!("hold" in was)) delete l.hold;
        Object.assign(l, was);
      }
    } finally {
      for (const l of mine) l.brokerId = b.id;
      g.inView = "carrier";
      S.game = saved;
    }
  });
});

describe("the words", () => {
  it("are whole for one truck and for more, and never say soon", () => {
    expect(DESK.nearDue(2, 3, 3)).toBe("2 trucks free near the pickup, 3 more due there");
    expect(DESK.nearDue(1, 0, 0)).toBe("1 truck free near the pickup");
    expect(DESK.nearDue(0, 2, 2)).toBe("No truck free there yet. 2 are due after they deliver.");
    expect(DESK.nearDue(0, 1, 1)).toBe("No truck free there yet. 1 is due after it delivers.");
    expect(DESK.nearDue(0, 2, 1)).toBe("No truck free there yet. 2 are due there."); // one is on its way empty
    expect(DESK.nearDue(0, 0, 0)).toBe("No truck near the pickup, and none due.");
    expect(helpLine("broker.warnDecline", "due")).toBe("Turns this offer down, and it goes back to the shipper. No truck is near the pickup or due there, and the pay is under what trucks ask.");
    expect(helpLine("broker.warnDecline")).toBe("Turns this offer down, and it goes back to the shipper. No truck is free near the pickup right now, and the pay is under what trucks ask.");
  });

  it("with the shippers' rule off, the ticket and the warning count the free trucks alone, as they did", async () => {
    const { g, w, b } = await opened(7, OFF);
    for (let i = 0; i < 24 * 3; i++) g.stepHour();
    const saved = S.game;
    S.game = g as never;
    g.inView = "brokerage";
    try {
      const open = [...w.loads.values()].filter((l) => l.status === "open");
      for (const l of open) expect(trucksNear(w, l)).toEqual({ free: freeNear(w, l), due: 0, hauling: 0 });
      const l = open.find((x) => x.shipperId === null && !x.contractId && freeNear(w, x) === 0 && x.latestPickupT !== undefined && x.latestPickupT > w.t + 2 * 1440)!;
      for (const x of open) if (x.brokerId === b.id) x.brokerId = null;
      Object.assign(l, { brokerId: b.id, hot: 0, hold: { brokerId: b.id, until: w.t + 600, declinable: true, marginPct: 0.12 } });
      while (ticketOf(w, l, 0.12).askPerMi <= ticketOf(w, l, 0.12).postPerMi + 0.05) l.shipperRate *= 0.8;
      await withMiniDom((root) => {
        draw(root, h(Book, null));
        expect(all(root).find((e) => e.getAttribute("data-load") === String(l.id))!.textContent).toContain("No truck free near the pickup");
        expect(root.textContent).toContain("no truck is free near the pickup, and trucks ask");
      });
    } finally {
      S.game = saved;
    }
  }, 300_000);
});

describe("reading the count changes no world", () => {
  /**
   * The world played a week, its days as the page hashes them (the world with cutExtras). `read` is asked of every open
   * load, the brokered ones among them, at every vetting: before and after each hour, at each event inside it, and in the board's round once
   * the bids are in and before they clear (the round's draws for ties), where what the engine keeps for the minute would
   * be wrong by the time shippers tender. The brokerage's own orders go on meanwhile, the same in each copy.
   */
  const week = async (read: ((w: World, l: Load, vet: VettingTier) => unknown) | null): Promise<{ days: string[]; reads: number }> => {
    const { g, w, b } = await opened(30_12, ON);
    let reads = 0;
    const look = () => {
      if (!read) return;
      for (const l of w.loads.values()) {
        if (l.status !== "open") continue;
        read(w, l, l.vet);
        for (const vet of VETS) read(w, l, vet);
        if (l.brokerId !== null) reads++;
      }
    };
    const told = w.listener;
    w.listener = (e) => {
      look();
      told?.(e);
    };
    const board = w.rng.board;
    const days: string[] = [];
    for (let hour = 1; hour <= 24 * 7; hour++) {
      look();
      let drawnAt = -1;
      board.next = function (this: typeof board) {
        if (drawnAt !== w.t) (drawnAt = w.t), look();
        return Object.getPrototypeOf(this).next.call(this) as number;
      };
      g.stepHour();
      delete (board as { next?: unknown }).next; // the class's own again: a world is encoded without the test's hook
      look();
      if (hour % 5 === 0) {
        g.inView = "brokerage";
        g.act({ type: "set_vetting", tier: hour % 20 === 0 ? 1 : 0 });
        const held = brokered(w).find((l) => l.hold?.brokerId === b.id);
        if (held) g.act(hour % 3 ? { type: "post_tender", loadId: held.id, marginPct: 0.08 } : { type: "decline_tender", loadId: held.id });
        g.inView = "carrier";
        look();
      }
      if (hour % 24 === 0) days.push(encodeWorld(w, cutExtras(w)));
    }
    return { days, reads };
  };

  // Never weaken this one: in a shared world a page that changed what the engine reads would part from the others.
  it("two copies of one world played a week, one with the count read at every moment, are the same world every day", async () => {
    const alone = await week(null);
    const read = await week(trucksNear);
    // The week can tell: the same moments read by the engine's own count, which it keeps for the minute, part the worlds.
    const kept = await week((w, l, vet) => trucksInReach(w, vet, l));
    expect(kept.days.at(-1) === alone.days.at(-1)).toBe(false);
    expect(read.reads).toBeGreaterThan(1000);
    expect(read.days.length).toBe(7);
    expect(read.days.map((d, i) => d === alone.days[i])).toEqual(alone.days.map(() => true));
  }, 600_000);

  it("no file of the page asks the engine's own count, which it keeps for the minute", () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
    const src = join(import.meta.dirname, "..", "src");
    const code = (p: string) => readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    expect(files(src).filter((p) => /\b(?:trucksInReach|mayTender)\b/.test(code(p)))).toEqual([]);
  });
});
