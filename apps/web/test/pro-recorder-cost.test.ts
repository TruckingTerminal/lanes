import "./seed.js";
import { gzipSync } from "node:zlib";
import { addTruck, askOf, companyAccount, encodeWorld, payFloor, poolOf, type World } from "@lanes/engine";
import { describe, expect, it } from "vitest";
import { notesState } from "../src/books.js";
import { localExtras } from "../src/cuts.js";
import { PLAYER_DISPATCHER_ORDERS, POPULATION, TestGame } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { recorderClock, recorderSizes } from "../src/pro/recorder.js";

/**
 * The recorder's cost (pro/recorder.ts), measured, not checked: run with LANES_PRO_MEASURE=1 (and `small` or `full` in
 * LANES_PRO_WORLD). It prints each record's size, the copy's size with and without the recorder's note (raw and gzipped,
 * as testcuts.ts stores it), the time the encoding takes and the time the recorder adds to a game day.
 */
const on = process.env.LANES_PRO_MEASURE === "1";
const worldKind = process.env.LANES_PRO_WORLD ?? "small";
const days = (process.env.LANES_PRO_DAYS ?? "30,120,365").split(",").map(Number);

function copySizes(w: World): { raw: number; gz: number; rawWithout: number; gzWithout: number; encodeMs: number; encodeMsWithout: number } {
  let t0 = performance.now();
  const text = encodeWorld(w, localExtras(w));
  const encodeMs = performance.now() - t0;
  t0 = performance.now();
  const without = encodeWorld(w, { ...localExtras(w), notes: notesState(w).filter(([k]) => k !== "pro.recorder") });
  const encodeMsWithout = performance.now() - t0;
  return { raw: text.length, gz: gzipSync(text).length, rawWithout: without.length, gzWithout: gzipSync(without).length, encodeMs, encodeMsWithout };
}

describe.skipIf(!on)("the recorder's cost", () => {
  it(`a ${worldKind} world at ${days.join(", ")} game days`, async () => {
    const saved = { ...POPULATION };
    if (worldKind === "small") Object.assign(POPULATION, { freeOwnerOperators: 60, fleets: 0, brokers: 10 });
    let g: TestGame;
    try {
      g = await TestGame.create(undefined, undefined, 4242);
    } finally {
      Object.assign(POPULATION, saved);
    }
    const c = g.join("Cost Freight", "fleet", "DAL")!;
    // Cash enough that the company runs its five trucks all year: its own records are measured at work, not wound up.
    g.w.ledger.post(g.w.t, "faucet:starting_grant", companyAccount(c.id), 2_000_000, `grant:${c.id}:measure`);
    // With the company fees on, a carrier runs more than the included trucks only once its authority is filed.
    if (g.w.cfg.token.fees.enabled) expect(g.act({ type: "pay_fee", in: "fd", file: true })).toEqual({ ok: true });
    for (let i = 0; i < 3; i++) addTruck(g.w, c, "owned", "workhorse", i === 1 ? "reefer" : "van", false, { odometer: 150_000, milesSinceRebuild: 20_000, builtDay: -400 });
    for (const t of g.w.trucksByCompany.get(c.id)!) {
      if (t.driverId) continue;
      const s = poolOf(g.w, "driver")[0]!;
      g.act({ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(g.w, c, s), payFloor(g.w, s)) * 1.1, truckId: t.id });
    }
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    g.onEvent((e) => hearRecords(g.w, e));
    const companies = g.w.companies.filter((x) => x.role === "carrier").length;
    console.log(`world: ${g.w.companies.length} companies (${companies} carriers), ${g.w.trucks.filter((t) => t.status !== "retired").length} trucks; the player's ${g.w.trucksByCompany.get(c.id)!.length} trucks, ${g.w.trucksByCompany.get(c.id)!.filter((t) => t.driverId).length} crewed`);
    recorderClock.on = true;
    let day = 0;
    let lastMs = 0;
    let stepMs = 0;
    for (const target of days) {
      const start = performance.now();
      recorderClock.ms = 0;
      while (day < target) {
        for (let h = 0; h < 24; h++) g.stepHour();
        day++;
      }
      const span = target - (days[days.indexOf(target) - 1] ?? 0);
      stepMs = performance.now() - start;
      lastMs = recorderClock.ms;
      const sizes = recorderSizes(g.w);
      const copy = copySizes(g.w);
      console.log(`--- after ${target} game days (delivered ${c.delivered})`);
      for (const s of sizes) console.log(`  ${s.name}: ${s.rows} rows, ${(s.bytes / 1024).toFixed(1)} KB`);
      console.log(`  recorder note: ${((copy.raw - copy.rawWithout) / 1024).toFixed(1)} KB raw, ${((copy.gz - copy.gzWithout) / 1024).toFixed(1)} KB gzipped; the whole copy ${(copy.raw / 1048576).toFixed(2)} MB raw, ${(copy.gz / 1048576).toFixed(2)} MB gzipped (without the note ${(copy.gzWithout / 1048576).toFixed(2)} MB)`);
      console.log(`  encoding the copy: ${copy.encodeMs.toFixed(0)} ms with the note, ${copy.encodeMsWithout.toFixed(0)} ms without`);
      console.log(`  recorder: ${(lastMs / span).toFixed(2)} ms a game day over the last ${span} days; the whole game day ${(stepMs / span).toFixed(1)} ms (${((lastMs / stepMs) * 100).toFixed(1)}%)`);
    }
    recorderClock.on = false;
    expect(day).toBe(days[days.length - 1]);
  }, 3_600_000);
});
