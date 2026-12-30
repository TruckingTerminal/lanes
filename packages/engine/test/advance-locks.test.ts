import { describe, expect, it } from "vitest";
import { economyConfig, withLiveLevers } from "@lanes/config";
import { neutralFeeds } from "@lanes/data";
import {
  bill, callBond, companyAccount, dailyReceivables, decodeWorld, encodeWorld, HOLDER_NPC_FACTOR, NPC_ADVANCE, partnerOf, processLiquidations, settleRetired, stakeAccount,
  type Company, type Receivable, type World,
} from "../src/index.js";
import { launchToken } from "../src/token.js";
import { act, BASE, cash, cents, company, DAY, LAUNCH, locked, net, PAPER, setCash, world } from "./beta-locks-cast.js";

/**
 * token.payment.advanceKeepsLock: what an NPC advances on an invoice a company owes is spend-only when it lands, and as much of
 * it is freed as its payer pays in free FD (receivables.ts lockAdvance, freeAdvance). Each invoice is one a person's brokerage
 * owes a carrier, advanced on one of the engine's four ways, next to the same invoice paid to the carrier on its due day.
 * One of the game's own shippers is the payer where `b` is null.
 */
const KEY = { "token.payment.advanceKeepsLock": true };
const CASH_NOW = { "token.payment.cashNow.enabled": true };
const FACE = 10_000;
const TERMS = BASE.token.payment.termsDays;
const free = (w: World, c: Company): number => w.ledger.free(companyAccount(c.id));
/** A carrier, and a brokerage of another person's with no cash; the token launched on day LAUNCH unless `launched` is false. */
function pair(levers: Record<string, unknown>, launched = true): { w: World; c: Company; b: Company } {
  const w = world({ ...CASH_NOW, ...levers });
  const c = company(w, "Carrier");
  const owner = company(w, "Owner");
  setCash(w, owner, 600_000);
  act(w, owner, { type: "form_brokerage", name: "Owner Freight", capitalFd: 200_000 });
  if (launched) midnight(w);
  else w.t = (LAUNCH - 5) * DAY;
  const b = partnerOf(w, owner)!;
  setCash(w, b, 0);
  setCash(w, c, 1_000);
  return { w, c, b };
}
function midnight(w: World): void {
  w.t = LAUNCH * DAY;
  launchToken(w);
  w.ledger.assertBalanced();
}
/** The invoice raised today, on the terms the carrier has. */
function raise(w: World, b: Company | null, c: Company, leased = false): Receivable {
  bill(w, { ...(b ? { payer: b.id } : { payer: 0, faucet: "faucet:npc_shipper" as const }), payee: c, amountFd: FACE, ref: "test", ...(leased ? { leased } : {}) });
  return w.receivables.at(-1)!;
}
/** The brokerage owes the carrier FACE FD on net terms from today, and the carrier holds the invoice. */
function owes(w: World, b: Company | null, c: Company): Receivable {
  const r = raise(w, b, c);
  expect([r.holder, r.payer]).toEqual([c.id, b?.id ?? 0]);
  return r;
}
/** The brokerage's bond is `fd`, `lockedFd` of it spend-only (the launch burned the one it had). */
function setBond(w: World, b: Company, fd: number, lockedFd: number): void {
  const bond = stakeAccount(b.id);
  expect(b.stakedFd).toBeLessThan(fd);
  w.ledger.post(w.t, "faucet:starting_grant", bond, fd - b.stakedFd, "test");
  b.stakedFd = fd;
  w.ledger.lock(bond, lockedFd);
}
/** The invoice falls due. */
function due(w: World, r: Receivable): void {
  w.t = r.dueDay * DAY;
  dailyReceivables(w);
  w.ledger.assertBalanced();
  expect(w.receivables.includes(r)).toBe(false);
}

/** The ways an NPC advances an invoice a company owes: each leaves the factor holding it and returns the fee it took. */
const WAYS: [string, Record<string, unknown>, (w: World, b: Company | null, c: Company) => Receivable][] = [
  ["cash now", {}, (w, b, c) => {
    const r = owes(w, b, c);
    act(w, c, { type: "cash_invoice", receivableId: r.id });
    return r;
  }],
  ["the factoring contract, on delivery", {}, (w, b, c) => {
    c.factoring = { stakeFd: 0, until: LAUNCH + 200, rate: 0.05 } as NonNullable<Company["factoring"]>;
    return raise(w, b, c);
  }],
  ["a leased truck's lessor, on delivery", { "token.payment.lessorPaysOnDelivery": true }, (w, b, c) => raise(w, b, c, true)],
  ["the factor's old terms", { "token.payment.factoring.contract.enabled": false, "token.pools.enabled": false }, (w, b, c) => {
    c.factoring = { stakeFd: 0, until: LAUNCH + 200 } as NonNullable<Company["factoring"]>;
    return raise(w, b, c);
  }],
];

describe("the switch", () => {
  it("is off in the base config and in the live levers, and an advance is then free FD, before a launch and after it, as in a config without the key", () => {
    for (const cfg of [economyConfig, withLiveLevers()]) expect(cfg.token.payment.advanceKeepsLock).toBe(false);
    for (const absent of [false, true]) for (const launched of [false, true]) {
      const { w, c, b } = pair({}, launched);
      if (absent) delete (w.cfg.token.payment as { advanceKeepsLock?: boolean }).advanceKeepsLock;
      const r = WAYS[0]![2](w, b, c);
      expect([locked(w, c), r.advanceLocked]).toEqual([0, undefined]);
      setCash(w, b, FACE, FACE);
      const had = [cash(w, c), locked(w, c)];
      due(w, r);
      expect([cash(w, c), locked(w, c)]).toEqual(had);
    }
  });
});

describe.each(WAYS)("an invoice advanced by %s", (_way, levers, advance) => {
  it("lands spend-only, and once paid leaves payer and payee as the same invoice paid to the payee on its due day, less the fee", () => {
    for (const lockedFd of [0, 2_500.25, 6_000, FACE, 40_000]) {
      const [adv, direct] = [true, false].map((sold) => {
        const { w, c, b } = pair({ ...levers, ...KEY });
        const r = sold ? advance(w, b, c) : owes(w, b, c);
        const feeFd = sold ? cents(1_000 + FACE - cash(w, c)) : 0;
        if (sold) {
          expect([r.holder, r.advanceLocked]).toEqual([HOLDER_NPC_FACTOR, true]);
          expect(w.ledger.totals.get(NPC_ADVANCE)).toBeGreaterThan(0);
          expect(locked(w, c)).toBeCloseTo(FACE - feeFd, 2);
          expect(free(w, c)).toBeCloseTo(1_000, 2);
        }
        setCash(w, b, 40_000, lockedFd);
        due(w, r);
        return { feeFd, payer: [cash(w, b), locked(w, b)], fd: cash(w, c), lockedFd: locked(w, c) };
      }) as [{ feeFd: number; payer: number[]; fd: number; lockedFd: number }, { feeFd: number; payer: number[]; fd: number; lockedFd: number }];
      expect(adv.payer).toEqual(direct.payer);
      expect(direct.lockedFd).toBeCloseTo(Math.min(FACE, lockedFd), 2);
      expect(adv.fd).toBeCloseTo(direct.fd - adv.feeFd, 2);
      expect(adv.lockedFd).toBeCloseTo(Math.max(0, direct.lockedFd - adv.feeFd), 2); // a fee takes spend-only FD first
    }
  });

  it("paid from the brokerage's bond: the bond's free FD frees as much, its spend-only FD none", () => {
    for (const lockedFd of [0, 4_000, 60_000]) {
      const { w, c, b } = pair({ ...levers, ...KEY });
      const r = advance(w, b, c);
      const had = locked(w, c);
      setBond(w, b, 60_000, lockedFd);
      setCash(w, b, 0);
      if (w.cfg.token.payment.factoring.contract.enabled) due(w, r);
      else callBondOf(w, b);
      const freed = had - locked(w, c);
      expect(freed).toBeCloseTo(w.cfg.token.payment.factoring.contract.enabled ? Math.min(had, FACE - Math.min(FACE, lockedFd)) : 0, 1);
    }
  });

  it("paid in part from an overdraft: the overdraft counts as free FD, next to the free FD the brokerage had", () => {
    for (const [heldFd, lockedFd] of [[4_000, 1_500], [4_000, 4_000], [0, 0]] as const) {
      const { w, c, b } = pair({ ...levers, ...KEY });
      const r = advance(w, b, c);
      const had = locked(w, c);
      expect(b.stakedFd).toBe(0); // no bond to pay from
      setCash(w, b, heldFd, lockedFd);
      due(w, r);
      expect([cash(w, b), locked(w, b)]).toEqual([heldFd - FACE, 0]);
      expect(had - locked(w, c)).toBeCloseTo(Math.min(had, FACE - lockedFd), 2);
    }
  });

  it("has a mark on its invoice only where the advance landed spend-only: none with the key off, before the launch, or on one a shipper of the game's owes", () => {
    const rows = [["the rule binds", KEY, true, true], ["key off", {}, true, true], ["before the launch", KEY, false, true], ["the game's shipper", KEY, true, false]] as const;
    for (const [name, key, launched, company] of rows) {
      const { w, c, b } = pair({ ...levers, ...key }, launched);
      const r = advance(w, company ? b : null, c);
      expect([name, r.holder, "advanceLocked" in r, locked(w, c) > 0]).toEqual([name, HOLDER_NPC_FACTOR, name === "the rule binds", name === "the rule binds"]);
    }
  });
});
/** Without the factoring contract no bond stands behind an invoice: calling it pays none. */
function callBondOf(w: World, b: Company): void {
  callBond(w, b);
  expect(w.receivables.some((r) => r.payer === b.id)).toBe(true);
}

describe("an advance on an invoice a company owes", () => {
  it("paid in two parts, from the bond called early and from cash on its due day: each part frees what of it was free", () => {
    const { w, c, b } = pair(KEY);
    const r = WAYS[0]![2](w, b, c);
    const had = locked(w, c);
    const bondFd = 3_000;
    setBond(w, b, bondFd, 1_000);
    callBond(w, b);
    expect(r.amountFd).toBeCloseTo(FACE - bondFd, 2);
    expect(had - locked(w, c)).toBeCloseTo(2_000, 2);
    setCash(w, b, 20_000, 5_000);
    due(w, r);
    expect(had - locked(w, c)).toBeCloseTo(2_000 + (FACE - bondFd - 5_000), 2);
  });

  it("frees no more than the payee still holds spend-only", () => {
    const { w, c, b } = pair(KEY);
    const r = WAYS[0]![2](w, b, c);
    w.ledger.post(w.t, companyAccount(c.id), "sink:fuel", locked(w, c) - 1_500, "test");
    expect([locked(w, c), free(w, c)]).toEqual([expect.closeTo(1_500, 2), expect.closeTo(1_000, 2)]);
    setCash(w, b, 20_000);
    due(w, r);
    expect([locked(w, c), free(w, c)]).toEqual([0, expect.closeTo(2_500, 2)]);
  });

  it("a payee in the red owes the rest as spend-only FD, and what its payer pays in free FD ends that first", () => {
    for (const lockedFd of [0, 4_000]) {
      const [adv, direct] = [true, false].map((sold) => {
        const { w, c, b } = pair({ ...KEY, "token.payment.cashNow.spotPct": 0, "token.payment.cashNow.agingPerDay": 0 });
        setCash(w, c, -3_000);
        const r = sold ? WAYS[0]![2](w, b, c) : owes(w, b, c);
        if (sold) expect([cash(w, c), locked(w, c), w.ledger.lockDebt(companyAccount(c.id))]).toEqual([7_000, 7_000, 3_000]);
        setCash(w, b, 20_000, lockedFd);
        due(w, r);
        return [cash(w, c), locked(w, c), w.ledger.lockDebt(companyAccount(c.id))];
      });
      expect(adv).toEqual(direct);
      expect(adv).toEqual([7_000, lockedFd, 0]);
    }
  });

  it("a payee wound up and restarted before its payer pays: the payment leaves its FD as it is; without the wind-up it frees as much as was free", () => {
    for (const woundUp of [true, false]) {
      const { w, c, b } = pair(KEY);
      const other = company(w, "Other");
      setCash(w, other, 1_000);
      const [r, kept] = [WAYS[0]![2](w, b, c), WAYS[0]![2](w, b, other)];
      setCash(w, c, -3_000); // spent, and more
      if (woundUp) {
        c.liquidatingSince = LAUNCH - BASE.insolvency.restartAfterDays;
        processLiquidations(w);
        expect([c.liquidatingSince, cash(w, c), w.ledger.totals.get("faucet:bankruptcy_writeoff")! / 100]).toEqual([null, 0, 3_000]);
      }
      expect(["advanceLocked" in r, kept.advanceLocked]).toEqual([!woundUp, true]);
      setCash(w, c, 12_000, 11_000);
      setCash(w, b, 60_000, 3_000);
      const otherHad = locked(w, other);
      due(w, r);
      expect([cash(w, c), locked(w, c)]).toEqual([12_000, woundUp ? 11_000 : 11_000 - (FACE - 3_000)]);
      expect(locked(w, other)).toBeCloseTo(Math.max(0, otherHad - FACE), 2); // its own advance is freed by its own invoice
    }
  });

  it("a payee wound up owing spend-only FD, and one that leaves the market in the red: nothing of the advance is left on the invoice or on its account", () => {
    for (const leaves of [false, true]) {
      const { w, c, b } = pair(KEY);
      setCash(w, c, -14_000);
      const r = WAYS[0]![2](w, b, c);
      expect(w.ledger.lockDebt(companyAccount(c.id))).toBeGreaterThan(3_000);
      if (leaves) settleRetired(w, c);
      else {
        c.liquidatingSince = LAUNCH - BASE.insolvency.restartAfterDays;
        processLiquidations(w);
      }
      expect(["advanceLocked" in r, w.ledger.lockDebt(companyAccount(c.id)), cash(w, c), locked(w, c)]).toEqual([false, 0, 0, 0]);
      setCash(w, b, 60_000);
      due(w, r);
      expect([cash(w, c), locked(w, c)]).toEqual([0, 0]);
    }
  });

  it("made before the launch, it is paid as before: the payee's FD stays as it is", () => {
    const { w, c, b } = pair(KEY, false);
    const r = WAYS[0]![2](w, b, c);
    expect([r.advanceLocked, locked(w, c)]).toEqual([undefined, 0]);
    midnight(w);
    setCash(w, c, 5_000, 5_000);
    setCash(w, b, 20_000);
    due(w, r);
    expect([cash(w, c), locked(w, c)]).toEqual([5_000, 5_000]);
  });

  it("on an invoice from before a launch with betaLocks.paper on, cashed since: spend-only by that rule, and it stays so whatever pays it; without `paper`, by this one", () => {
    for (const paper of [true, false]) {
      const { w, c, b } = pair({ ...KEY, ...(paper ? PAPER : {}) }, false);
      const r = owes(w, b, c);
      midnight(w);
      w.t = (LAUNCH + 2) * DAY;
      setCash(w, c, 0);
      act(w, c, { type: "cash_invoice", receivableId: r.id });
      const had = locked(w, c);
      expect(had).toBe(cash(w, c));
      expect(r.advanceLocked).toBe(paper ? undefined : true);
      setCash(w, b, 20_000);
      due(w, r);
      expect(locked(w, c)).toBe(paper ? had : 0);
    }
  });

  it("one a shipper of the game's owes brings free FD, as before", () => {
    const { w, c } = pair(KEY);
    bill(w, { payer: 0, faucet: "faucet:npc_shipper", payee: c, amountFd: FACE, ref: "test" });
    const r = w.receivables.at(-1)!;
    act(w, c, { type: "cash_invoice", receivableId: r.id });
    expect([r.advanceLocked, locked(w, c)]).toEqual([undefined, 0]);
  });

  it("is in the saved world: restored between the advance and the payment, it is paid the same", () => {
    const { w, c, b } = pair(KEY);
    const r = WAYS[0]![2](w, b, c);
    setCash(w, b, 20_000, 3_000);
    const back = decodeWorld(encodeWorld(w), { cfg: w.cfg, net, feeds: neutralFeeds }).w;
    for (const x of [w, back]) due(x, x.receivables.find((y) => y.id === r.id)!);
    expect(encodeWorld(back) === encodeWorld(w)).toBe(true);
    expect(r.dueDay).toBe(LAUNCH + TERMS);
  });
});
