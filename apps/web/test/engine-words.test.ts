import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { canFormBrokerage, capitalHeld, companyAccount, stakeAccount, type Company, type Contract, type Load, type Receivable } from "@lanes/engine";
import { ANSWER, BROKERAGE, CASHNOW } from "../src/copy.js";
import { brokerHold } from "../src/feeview.js";
import { TestGame } from "../src/game.js";
import { S } from "../src/state.js";
import { Book, PassToBrokerage, startRefusal } from "../src/ui/panels/Brokerage.js";
import { InvoiceRows } from "../src/ui/panels/CashNow.js";
import { Finance } from "../src/ui/panels/Finance.js";
import { BROKERAGE_BOTH, GAME_RUN } from "./gamerun.js";
import { byKey } from "./helpguard.js";
import { draw, press, settle, withMiniDom } from "./minidom.js";

/** The page's own words for the engine's refusals of a brokerage, an invoice and a stake: each reason here is one the engine gave. */
let g: TestGame;
let c: Company;
let b: Company;
let load: Load;
const wasOn = BROKERAGE_BOTH.enabled;
const savedGame = S.game;
const started: Record<string, string> = {};
const today = (): number => Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
/** Runs `body` with `o`'s fields set to `x`'s, then puts them back. */
async function having<T extends object, R>(o: T, x: Partial<T>, body: () => Promise<R> | R): Promise<R> {
  const keep = { ...o };
  Object.assign(o, x);
  try {
    return await body();
  } finally {
    for (const k of Object.keys(o)) if (!(k in keep)) delete (o as Record<string, unknown>)[k];
    Object.assign(o, keep);
  }
}

beforeAll(async () => {
  BROKERAGE_BOTH.enabled = true;
  g = await TestGame.create(undefined, undefined, 9_312, GAME_RUN);
  c = g.join("Engine Words Freight", "fleet", "DAL")!;
  const w = g.w;
  if (w.ladder) w.ladder.brokerage = today();
  const said = () => startRefusal(w, canFormBrokerage(w, c)!);
  await having(c, { liquidatingSince: today() }, () => void (started.winding = said()));
  await having(c.authority, { status: "revoked" }, () => void (started.inactive = said()));
  const need = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd;
  const form = (capitalFd: number) => g.act({ type: "form_brokerage", name: "Engine Words Logistics", capitalFd }, "carrier");
  for (const [k, fd] of [["low", need - 1], ["short", 9e7]] as const) {
    const r = form(fd);
    started[k] = startRefusal(w, (r as { reason: string }).reason);
  }
  w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 200_000, "test");
  expect(form(need + 15_000)).toEqual({ ok: true });
  b = g.brokerage!;
  started.one = said();
  load = [...w.loads.values()].find((l) => l.status === "open" && l.shipperId === null && !l.contractId)!;
  S.game = g as never;
}, 240_000);
afterAll(() => {
  BROKERAGE_BOTH.enabled = wasOn;
  S.game = savedGame;
});

describe("the engine's reasons in the page's words", () => {
  it("starting a brokerage", () => {
    expect(started).toEqual({ winding: BROKERAGE.refuseWinding, inactive: BROKERAGE.refuseActive, low: BROKERAGE.nextDisabled, short: BROKERAGE.nextDisabled, one: BROKERAGE.refuseHasOne });
  });

  it("what holds a brokerage's cash", async () => {
    const hold = () => brokerHold(capitalHeld(g.w, b));
    expect(hold()).toBeNull();
    await having(b, { liquidatingSince: today() }, () => expect(hold()).toBe("windUp"));
    await having(b, { tierGraceDay: today() + 7 }, () => expect(hold()).toBe("stake"));
    await having(b, { stakedFd: 0, openBrokerLoads: 1 }, () => expect(hold()).toBe("bond"));
    await having(b, { weeksInDebt: 1 }, () => expect(hold()).toBe("debt"));
  });

  it("an invoice that can't be cashed early", async () => {
    const w = g.w;
    const other = w.companies.find((x) => x.role === "carrier" && x.id !== c.id)!;
    const row = (x: Partial<Receivable>): Receivable => ({ id: 990_001, payer: 0, payeeId: c.id, amountFd: 1_000, dueDay: today() + 9, holder: c.id, ...x }) as Receivable;
    const was = w.receivables;
    const text = (r: Receivable) =>
      withMiniDom((root) => {
        w.receivables = [r];
        draw(root, h(InvoiceRows, { c }));
        return root.textContent;
      });
    try {
      expect(await text(row({ payer: b.id }))).toContain(CASHNOW.refuseOwn);
      expect(await text(row({ payer: other.id }))).toContain(CASHNOW.refusePlayer);
      expect(await text(row({ dueDay: today() }))).toContain(CASHNOW.refuseDueToday);
      await having(c, { liquidatingSince: today() }, async () => expect(await text(row({}))).toContain(CASHNOW.refuseLiquidation));
    } finally {
      w.receivables = was;
    }
  });

  it("a tender to the owner's carrier", async () => {
    const w = g.w;
    g.inView = "brokerage";
    const truck = (w.trucksByCompany.get(c.id) ?? []).find((t) => t.status === "idle" && t.driverId !== 0)!;
    const sent = (o: object, x: object) =>
      having(truck, { place: load.originPlace, trailer: load.equipment } as Partial<typeof truck>, () =>
        having(load, { brokerId: b.id, hold: { brokerId: b.id, until: w.t + 600, declinable: true, marginPct: 0.2 } } as Partial<Load>, () =>
          withMiniDom(async (root) => {
            draw(root, h(Book, null));
            press(byKey(root, "broker.tender"));
            await settle();
            // Put back as soon as the engine has answered: the desk drawn again would close the sheet.
            const keep = { ...o };
            Object.assign(o, x);
            press(byKey(root, "broker.tenderSend"));
            Object.assign(o, keep);
            await settle();
            await settle();
            return root.textContent;
          }),
        ),
      );
    expect(await sent(c, { liquidatingSince: today() })).toContain(BROKERAGE.refuseCarrierCant(c.name, "its authority isn't active"));
    expect(await sent(load, { status: "assigned" })).toContain(BROKERAGE.refuseNotDirect);
    expect(await sent(load, { passedBy: c.id })).toContain(BROKERAGE.refusePassedBack(c.name));
  });

  it("a contract's tender passed to the brokerage", async () => {
    const w = g.w;
    g.inView = "carrier";
    const contract = { id: 990_001, carrierId: c.id, status: "active", ratePerMile: 0.01 } as Contract;
    const sent = (o: object, x: object) =>
      having(load, { contractId: contract.id, tenderedTo: c.id, tenderUntil: w.t + 600, brokerId: null } as Partial<Load>, () =>
        withMiniDom(async (root) => {
          draw(root, h(PassToBrokerage, { load }));
          press(byKey(root, "broker.pass"));
          await settle();
          return having(o, x, async () => {
            press(byKey(root, "broker.passGo"));
            await settle();
            await settle();
            return root.textContent;
          });
        }),
      );
    w.contracts.push(contract);
    try {
      expect(await sent(load, { tenderedTo: 0 })).toContain(BROKERAGE.refusePassBoard);
      expect(await sent(load, { tenderUntil: w.t })).toContain(BROKERAGE.refusePassWindow);
      expect(await sent(contract, { ratePerMile: 1e6 })).toContain(BROKERAGE.refusePassBond(b.name));
      expect(await sent(contract, { status: "ended" })).toContain(BROKERAGE.refusePassClosed(b.name, "the contract is gone"));
    } finally {
      w.contracts.splice(w.contracts.indexOf(contract), 1);
    }
  });

  it("more unstaked than is staked", async () => {
    const w = g.w;
    g.inView = "carrier";
    const was = w.cfg;
    w.cfg = applyLevers(was, { "token.staking.enabled": true, "token.staking.lockDiscounts.enabled": false });
    w.ledger.post(w.t, companyAccount(c.id), stakeAccount(c.id), 500, "test");
    try {
      await having(c, { stakedFd: 500 }, () =>
        withMiniDom(async (root) => {
          draw(root, h(Finance, null));
          const g0 = document as unknown as { getElementById: (id: string) => unknown };
          const find = g0.getElementById;
          g0.getElementById = (id) => (id === "stake-fd" ? { value: "1000" } : find?.call(document, id));
          press(byKey(root, "finance.unstake"));
          await settle();
          await settle();
          expect(root.textContent).toContain(ANSWER.unstakeNone);
        }),
      );
    } finally {
      w.ledger.post(w.t, stakeAccount(c.id), companyAccount(c.id), 500, "test");
      w.cfg = was;
    }
  });
});
