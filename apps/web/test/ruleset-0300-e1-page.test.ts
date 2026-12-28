import "./seed.js";
import { describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { companyAccount, type Company, type World } from "@lanes/engine";
import { DEBT } from "../src/copy.js";
import { RESERVE } from "../src/copy-reserve.js";
import { PENDING } from "../src/copy-pending.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { attentionItems, needs } from "../src/logic.js";
import { S } from "../src/state.js";

/**
 * Engine 0300-e1's page text: the guide's sentence on the trucks' turns at a look (dispatcher.limits.fairTurn), and a
 * brokerage in debt told what a brokerage can do, not to sell or park a truck.
 */
const FAIR = "When several trucks want the same load in the same minute, the one that has waited longest for a load picks first.";

describe("the guide: who picks first (dispatcher.limits.fairTurn)", () => {
  const html = (cfg: typeof GAME_CONFIG) => guidePages(cfg).map((p) => p.html).join("\n");

  it("with the switch on, the guide's When it works says it once; off, or with the limits off, not at all", () => {
    expect(GAME_CONFIG.dispatcher.limits.fairTurn).toEqual({ enabled: true });
    const on = html(GAME_CONFIG);
    expect(on.split(FAIR).length - 1).toBe(1);
    expect(on).toContain(`before the bids and again once its new loads post. ${FAIR}`);
    for (const off of [applyLevers(GAME_CONFIG, { "dispatcher.limits.fairTurn.enabled": false }), applyLevers(GAME_CONFIG, { "dispatcher.limits.enabled": false })]) expect(html(off)).not.toContain(FAIR);
    expect(PENDING.fairTurnWords).toBe(FAIR);
    expect(FAIR).not.toContain("\u2014");
  });
});

/** Flips `brokerage.enabled` for one test (the config is read-only to the game; tests may vary it). */
async function withBrokerage<T>(fn: () => Promise<T>): Promise<T> {
  const k = GAME_CONFIG.brokerage as { enabled: boolean };
  const was = k.enabled;
  k.enabled = true;
  try {
    return await fn();
  } finally {
    k.enabled = was;
  }
}

const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
}

describe("a brokerage in debt is told what a brokerage can do", () => {
  it("the copy: the carrier's words as before; the brokerage's name no truck", () => {
    expect(DEBT.line("1,000", "5,000", 1, 4, "Mon")).toBe("You're 1,000 FD in the red, past the 5,000 FD debt limit. That's 1 of 4 weekly checks in debt. The next is Mon. Get loads moving, sell or park a truck, or put money in.");
    expect(DEBT.line("1,000", "5,000", 1, 4, "Mon", PENDING.debtMovesBroker)).toBe(`You're 1,000 FD in the red, past the 5,000 FD debt limit. That's 1 of 4 weekly checks in debt. The next is Mon. ${PENDING.debtMovesBroker}`);
    expect(RESERVE.debtMoves).toContain("sell or park a truck");
    for (const s of [PENDING.debtMovesBroker, PENDING.debtMovesBrokerReserve]) {
      expect(s).not.toMatch(/truck|park|sell/i);
      expect(s).toContain("move money over from your carrier");
    }
    expect(PENDING.debtMovesBrokerReserve).toContain("doesn't change the total");
  });

  it("the debt line and the Needs you rows: the brokerage's moves and a Money button; the carrier's as before", () =>
    withBrokerage(async () => {
      const g = await TestGame.create();
      const c = g.join("Red River Lines", "fleet", "DAL")!;
      if (g.w.ladder) g.w.ladder.brokerage = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
      g.w.ledger.post(g.w.t, "faucet:test", companyAccount(c.id), 120_000, "test");
      const capital = g.w.cfg.token.staking.roles.broker + g.w.cfg.permits.brokerLicenseRenewalFd + 5_000;
      expect(g.act({ type: "form_brokerage", name: "Red River Logistics", capitalFd: capital }, "carrier").ok).toBe(true);
      const b = g.brokerage!;
      S.game = g as never;
      try {
        // The brokerage in view, deep in the red.
        g.inView = "brokerage";
        setCash(g.w, b, -(g.w.cfg.insolvency.debtLimitFd + 20_000));
        const debt = attentionItems().find((a) => a.key.startsWith("debt:"))!;
        expect(debt.text.endsWith(PENDING.debtMovesBroker) || debt.text.endsWith(PENDING.debtMovesBrokerReserve)).toBe(true);
        expect(debt.text).not.toMatch(/truck|park/i);
        const rows = needs().filter((n) => n.key.includes("debt:"));
        const mine = rows.find((n) => n.company === undefined || n.company === "brokerage")!;
        expect(mine.text.endsWith(PENDING.debtMovesBroker) || mine.text.endsWith(PENDING.debtMovesBrokerReserve)).toBe(true);
        expect(mine.text).not.toMatch(/truck|park/i);
        expect(mine.button).toBe(PENDING.debtBrokerButton);
        expect(mine.run).toBeUndefined();
        expect(mine.tab).toBe("money");
        // Being wound up, with the fees switched off: no warning that it will be (with them on, as they ship, p89-fees-page.test.ts holds it).
        const fees = g.w.cfg.token.fees as { enabled: boolean };
        const feesWere = fees.enabled;
        expect(feesWere).toBe(true);
        fees.enabled = false;
        try {
          b.liquidatingSince = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
          expect(attentionItems().filter((a) => a.key.startsWith("debt:"))).toEqual([]);
          expect(needs().filter((n) => n.key.includes("debt:"))).toEqual([]);
          b.liquidatingSince = null;
          expect(needs().filter((n) => n.key.includes("debt:")).length).toBeGreaterThan(0);
        } finally {
          fees.enabled = feesWere;
        }
        // Low, not in the red: the low-cash row opens Money too.
        setCash(g.w, b, 1);
        const low = needs().find((n) => n.key === "cash" || n.key.endsWith(":cash"));
        if (low && (low.company === undefined || low.company === "brokerage")) {
          expect(low.button).toBe(PENDING.debtBrokerButton);
          expect(low.run).toBeUndefined();
        }
        // The carrier in view, in the red: the words and What now? as before.
        g.inView = "carrier";
        setCash(g.w, b, 50_000);
        setCash(g.w, c, -(g.w.cfg.insolvency.debtLimitFd + 20_000));
        const own = attentionItems().find((a) => a.key.startsWith("debt:"))!;
        expect(own.text.endsWith("sell or park a truck, or put money in.") || own.text.endsWith(RESERVE.debtMoves)).toBe(true);
        const row = needs().find((n) => n.key.startsWith("debt:") && (n.company === undefined || n.company === "carrier"))!;
        expect(row.button).toBe("What now?");
        expect(row.run).toBeDefined();
      } finally {
        g.inView = "carrier";
        S.game = null;
      }
    }), 60_000);
});
