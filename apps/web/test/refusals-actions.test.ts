import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { addTruck, applyAction, createWorld, formCompany, startLiquidation, stepHour, truckCap, type Action, type Company, type World } from "@lanes/engine";
import { FEES } from "../src/copy-fees.js";
import { PENDING } from "../src/copy-pending.js";
import { feeRefusal, setFeeRefusedHook } from "../src/feeview.js";
import { GAME_CONFIG } from "../src/game.js";
import { payOffRefusal } from "../src/loanholdui.js";
import { isFeeLimit } from "../src/lotview.js";
import { capRefusal } from "../src/ruleslines.js";
import { refusalWords } from "../src/state.js";

/** The page's readings of the refusals actions.ts makes, each fed the engine's own reason. */
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");
const CFG: EconomyConfig = {
  ...GAME_CONFIG,
  unlockLadder: { ...GAME_CONFIG.unlockLadder, enabled: false, beta: { ...GAME_CONFIG.unlockLadder.beta, enabled: false } },
  token: { ...GAME_CONFIG.token, fees: { ...GAME_CONFIG.token.fees, enabled: false } },
};
const net = buildNetwork(hubs, CFG);
const start = (): { w: World; c: Company } => {
  const w = createWorld({ cfg: CFG, net, feeds: neutralFeeds, seed: 7 });
  const c = formCompany(w, { name: "Refusal Freight", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
  c.human = true;
  return { w, c };
};
const reasonOf = (w: World, c: Company, a: Action): string => {
  const r = applyAction(w, c.id, a);
  expect(r.ok).toBe(false);
  return (r as { reason: string }).reason;
};

describe("the page reads the engine's refusals", () => {
  it("a truck past the limit names the cap that binds", () => {
    const { w, c } = start();
    for (let n = truckCap(w, c); n > 0; n--) addTruck(w, c, "owned", "workhorse", "van");
    const why = reasonOf(w, c, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, tractorOnly: true });
    expect(isFeeLimit(w, c, why)).toBe(true);
    expect(capRefusal(w, c, why)).toMatch(/^No room for another truck: /);
    expect(capRefusal(w, c, refusalWords(why))).toBe(capRefusal(w, c, why));
  });

  it("a loan paid off while the company is being liquidated", () => {
    const { w, c } = start();
    startLiquidation(w, c);
    expect(payOffRefusal(reasonOf(w, c, { type: "pay_off_loan", loanId: 1 }))).toBe(PENDING.payOffWinding);
  });

  it("an order while the company is being liquidated, once it is closed for fees", () => {
    const { w, c } = start();
    startLiquidation(w, c);
    const why = reasonOf(w, c, { type: "borrow", truckId: 1, amountFd: 100 });
    expect(feeRefusal(why)).toBeNull();
    setFeeRefusedHook(() => {}, () => true, () => null, () => null);
    expect(feeRefusal(why)).toBe(FEES.refusedClosed);
  });

  it("a load whose poster's vetting the carrier doesn't pass, as the load's sheet reads it", () => {
    const { w, c } = start();
    const truck = addTruck(w, c, "owned", "workhorse", "van");
    for (let h = 0; h < 6; h++) stepHour(w);
    const load = [...w.loads.values()].find((l) => l.status === "open" && l.equipment === "van")!;
    Object.assign(load, { vet: 1, hot: 0, brokerId: null, tenderedTo: 0 });
    const reader = /if \(!\/(.+?)\/\.test\(reason\)/.exec(src("ui", "panels", "Board.tsx"))!;
    for (const a of [{ type: "book_load", truckId: truck.id, loadId: load.id }, { type: "place_bid", truckId: truck.id, loadId: load.id, rate: load.bookNow }] as Action[]) {
      const shown = refusalWords(reasonOf(w, c, a), a.type);
      expect(shown).toMatch(new RegExp(reader[1]!));
      expect(shown).toMatch(/authority/);
    }
  });
});
