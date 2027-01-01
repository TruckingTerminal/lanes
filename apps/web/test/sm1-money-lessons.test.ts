import "./seed.js";
import { afterEach, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { applyAction, companyAccount, dayOf, feeAuthority, feeComebackUsd, feeCreditCover, feeFdFor, feeNextDue, feeState, feeTruckRefusal, feeWeekBill, formCompany, type Action, type Company, type World } from "@lanes/engine";
import { usdCents } from "../src/copy-sale.js";
import { fdPay, feeView, noticeState } from "../src/feeview.js";
import { weekBills } from "../src/ledger.js";
import { GAME_CONFIG, newWorld, RULESET, TestGame } from "../src/game.js";
import { S } from "../src/state.js";
import type { Ctx, Lesson, Picture, Words } from "../src/school/kit.js";
import { lessonById, COURSES } from "../src/school/catalog.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The School's Money course (school/lessons/money): each figure a lesson says is held to a real company's in a world with the
 * company fees on, stepped to the day the lesson speaks of, and each lesson reads in a world without the fees and with no
 * world at all.
 */

const LIVE = GAME_CONFIG;
const K = LIVE.token.fees;
const get = (id: string): Lesson => lessonById(id)!;
const said = (v: Words, x: Ctx): string => (typeof v === "string" ? v : v(x));
const none = (cfg: EconomyConfig): Ctx => ({ cfg, w: null, c: null, live: false });
/** A step's words, its picture's too, as the card shows them. */
const pic = (p: Picture | undefined, x: Ctx): string => {
  if (p?.kind === "worked") return [...p.rows, ...(p.total ? [p.total] : [])].map((r) => `${said(r.label, x)}: ${said(r.value, x)}`).join(" | ");
  if (p?.kind === "timeline") return p.marks.map((m) => `${said(m.label, x)} @${typeof m.at === "number" ? m.at : m.at(x)}`).join(" | ");
  return "";
};
const step = (id: string, n: number, x: Ctx): string => {
  const s = get(id).steps[n - 1]!;
  if (s.kind === "check") return [said(s.ask, x), ...s.answers.flatMap((a) => [said(a.text, x), said(a.reply, x)])].join(" | ");
  return `${said(s.say, x)} ${s.kind === "say" ? pic(s.picture, x) : ""}`.trim();
};
const notHere = (id: string, n: number, x: Ctx): string => {
  const s = get(id).steps[n - 1]!;
  return s.kind === "show" ? said(s.notHere, x) : "";
};

function live(seed = 5_401): { g: TestGame; w: World; c: Company; x: Ctx; days: (n: number) => void; send: (a: Action) => void } {
  const w = newWorld(seed, LIVE, "test");
  const make = TestGame as unknown as new (log: unknown, w: World) => TestGame;
  const g = Reflect.construct(make, [{ v: 1, ruleset: RULESET, seed, name: "", start: "oo", hub: "", t: w.t, acts: [] }, w]) as TestGame;
  for (let h = 0; h < 6; h++) g.stepHour();
  const c = g.join("Mesa Lantern Freight", "oo", LIVE.freight.openMap.start[0]!)!;
  c.firstHandBidDay = 0;
  S.game = g as never;
  return {
    g,
    w,
    c,
    x: { cfg: LIVE, w, c, live: false },
    days: (n) => {
      const end = dayOf(w.t, w.cfg) + n;
      while (dayOf(w.t, w.cfg) < end) g.stepHour();
    },
    send: (a) => {
      const r = applyAction(w, c.id, a) as unknown as { ok?: boolean; reason?: string } | string | null;
      const why = typeof r === "string" ? r : r && r.ok === false ? r.reason : null;
      if (why) throw new Error(why);
    },
  };
}
const fund = (w: World, c: Company, fd: number): void => void w.ledger.post(w.t, "faucet:test", companyAccount(c.id), fd, "test");
const saved = S.game;
afterEach(() => {
  S.game = saved;
});
const FEE_LESSONS = ["the-weekly-fee", "paying-the-fee", "if-a-fee-goes-unpaid", "filing-your-authority"];

describe("the Money course", () => {
  it("stands between People and Growing, its five lessons in order", () => {
    const at = COURSES.findIndex((c) => c.id === "money");
    expect([COURSES[at - 1]!.id, COURSES[at + 1]!.id]).toEqual(["people", "growing"]);
    expect(COURSES[at]!.lessons.map((l) => l.id)).toEqual(["the-money-tab", ...FEE_LESSONS]);
  });

  it("each is a short lesson that ends on its one question, and only the Money tab's asks for a press", () => {
    for (const l of COURSES.find((c) => c.id === "money")!.lessons) {
      expect(l.steps.length, l.id).toBeGreaterThanOrEqual(6);
      expect(l.steps.length, l.id).toBeLessThanOrEqual(10);
      expect(l.steps.map((s) => s.kind).indexOf("check"), l.id).toBe(l.steps.length - 1);
      expect(l.steps.filter((s) => s.kind === "do").map((s) => (s.kind === "do" ? s.done.id : "")), l.id).toEqual(l.id === "the-money-tab" ? ["opened:tab:money"] : []);
    }
  });

  it("where the fees are off the first words say so and every step on a fee control says why it isn't there; on, neither is said", () => {
    const off = /This world doesn't have company fees/;
    for (const id of FEE_LESSONS) {
      expect(step(id, 1, none(GAME_RUN)), id).toMatch(off);
      expect(step(id, 1, none(GAME_RUN)), id).toMatch(/This lesson shows how they work in worlds that do/);
      expect(step(id, 1, none(LIVE)), id).not.toMatch(off);
      get(id).steps.forEach((s, i) => {
        if (s.kind !== "show") return;
        expect(notHere(id, i + 1, none(GAME_RUN)), `${id} ${i + 1}`).toMatch(/this world doesn't have company fees|This world has no haulers' pot/i);
        expect(notHere(id, i + 1, none(LIVE)), `${id} ${i + 1}`).toMatch(/You'll get this one when you have a company/);
      });
    }
    // The figures are the same rules' either way: the world without the fees reads them as they are where they're on.
    // (Who passes standard vetting is the live levers' in both: a world of the game's companies has the days alone.)
    const noFees = applyLevers(GAME_RUN, { "fraud.vetting.standard.orCleanLoads": LIVE.fraud.vetting.standard.orCleanLoads });
    for (const id of FEE_LESSONS) get(id).steps.forEach((_, i) => i > 0 && !(id === "filing-your-authority" && i === 5) && expect(step(id, i + 1, none(noFees)), `${id} ${i + 1}`).toBe(step(id, i + 1, none(LIVE))));
    // The week's costs name the fee's card only where there is one.
    expect(step("the-money-tab", 5, none(LIVE))).toContain("weekly company fee isn't in this list");
    expect(step("the-money-tab", 5, none(GAME_RUN))).not.toContain("company fee");
  });

  it("a locked Money says what opens it", () => {
    const { x, c } = live();
    c.firstHandBidDay = null;
    for (const [id, n] of [["the-weekly-fee", 5], ["paying-the-fee", 4], ["filing-your-authority", 3]] as const) expect(notHere(id, n, x)).toMatch(/^Money opens once you've booked or bid on your first load\./);
  });
});

describe("the weekly fee", () => {
  it("a week's price by its trucks, which trucks count and the first bill's day are a real company's", () => {
    const { w, c, x } = live();
    const n = K.includedTrucks;
    const at = (trucks: number): number => {
      w.fees!.co[c.id]!.peak = trucks;
      return feeWeekBill(w, c)!.peak.usd;
    };
    const t = step("the-weekly-fee", 2, x);
    const sum = (usd: number) => `${usdCents(usd)} (${fdPay(feeFdFor(w, usd))} FD)`;
    expect(t).toContain(`The first ${n} trucks: ${sum(at(n))}`);
    expect(t).toContain(`One more truck: + ${sum(at(n + 1) - at(n))}`);
    expect(t).toContain(`A week with ${n + 2} trucks: ${sum(at(n + 2))}`);
    expect(step("the-weekly-fee", 8, x)).toContain(`${usdCents(at(n + 1))} for that week instead of ${usdCents(at(n))}`);
    at(1);
    expect(feeNextDue(w, c)!.day - c.createdDay).toBe(K.weekDays);
    expect(step("the-weekly-fee", 4, x)).toContain(`First bill @${K.weekDays} | Second bill @${2 * K.weekDays}`);
    expect(step("the-weekly-fee", 4, x)).toContain("28 game days, which is 7 real days");
  });

  it("the notice stands from the day the lesson says, for a bill credit doesn't cover", () => {
    const { w, c, x, days } = live();
    const from = Number(/(\d+) game days before it's due/.exec(step("the-weekly-fee", 7, x))![1]);
    const due = feeNextDue(w, c)!.day;
    days(due - dayOf(w.t, w.cfg) - from - 1);
    expect(noticeState(w, c)).toBe("calm");
    days(1);
    expect(noticeState(w, c)).toBe("coming");
    w.fees!.co[c.id]!.credit = K.weekUsd;
    expect(noticeState(w, c)).toBe("calm");
  }, 60_000);
});

describe("paying the fee", () => {
  it("credit pays first, then the cash, all of it or nothing; the switch off, the bill goes unpaid", () => {
    // Each world is stepped to the night its first bill falls due.
    const night = (set: (w: World, c: Company) => void) => {
      const l = live();
      fund(l.w, l.c, 200_000);
      l.days(feeNextDue(l.w, l.c)!.day - dayOf(l.w.t, l.w.cfg) - 1);
      set(l.w, l.c);
      l.days(1);
      return l;
    };
    const paid = night(() => undefined);
    expect([feeState(paid.w, paid.c), paid.w.fees!.co[paid.c.id]!.weeksPaid]).toEqual(["paidUp", 1]);
    const credit = night((w, c) => void (w.fees!.co[c.id]!.credit = 2 * K.weekUsd));
    expect(credit.w.fees!.co[credit.c.id]!.credit).toBeCloseTo(K.weekUsd, 2);
    const off = night((w, c) => void (w.fees!.co[c.id]!.cashOff = true));
    expect(feeState(off.w, off.c)).toBe("stopped");
    expect(off.w.ledger.balance(companyAccount(off.c.id))).toBeGreaterThan(feeFdFor(off.w, K.weekUsd));
    // The switch's step reads the company's own switch.
    expect(step("paying-the-fee", 4, off.x)).toContain("Yours is off");
    expect(step("paying-the-fee", 4, paid.x)).toContain("Yours is on");
  }, 120_000);

  it("the weeks' prices, the discount, the most weeks and how far the credit reaches are the engine's", () => {
    const { w, c, x, send } = live();
    fund(w, c, 200_000);
    const p = K.prepay;
    const rows = step("paying-the-fee", 6, x);
    for (const n of [1, p.discountFromWeeks - 1, p.discountFromWeeks, p.maxWeeks]) {
      const l = live();
      fund(l.w, l.c, 200_000);
      const before = l.w.ledger.balance(companyAccount(l.c.id));
      l.send({ type: "pay_fee", in: "fd", prepayWeeks: n });
      const fd = before - l.w.ledger.balance(companyAccount(l.c.id));
      const usd = K.weekUsd * n * (n >= p.discountFromWeeks ? 1 - p.discountPct / 100 : 1);
      expect(rows).toContain(`${n} week${n === 1 ? "" : "s"}: ${usdCents(usd)}, ${fdPay(fd)} FD`);
      expect(l.w.fees!.co[l.c.id]!.credit).toBeCloseTo(K.weekUsd * n, 2);
    }
    send({ type: "pay_fee", in: "fd", prepayWeeks: p.maxWeeks });
    expect(() => send({ type: "pay_fee", in: "fd", prepayWeeks: 1 })).toThrow(`at most ${p.maxWeeks} weeks ahead`);
    // Growing by four trucks: the bills the same credit pays in full, and what the next one is short.
    const g = live();
    const a = g.w.fees!.co[g.c.id]!;
    a.credit = K.weekUsd * p.discountFromWeeks;
    a.peak = K.includedTrucks + 4;
    const grown = feeWeekBill(g.w, g.c)!.peak.usd;
    const bills = Math.floor(a.credit / grown);
    const words = step("paying-the-fee", 8, x);
    expect(words).toContain(`If you grow to ${K.includedTrucks + 4}, each bill is ${usdCents(grown)}, so it pays ${bills} in full`);
    expect(words).toContain(`your cash has to cover ${usdCents(grown - (a.credit - bills * grown))} of the next`);
    expect(feeCreditCover(g.w, g.c)).toBeTruthy();
  });
});

describe("if a fee goes unpaid", () => {
  it("the stop, the close and the way back come on the lesson's days, at the lesson's price", () => {
    const { g, w, c, x, days } = live();
    w.fees!.co[c.id]!.cashOff = true;
    const line = step("if-a-fee-goes-unpaid", 2, x);
    const [, close, back] = [...line.matchAll(/@(\d+)/g)].map((m) => Number(m[1]));
    const start = feeNextDue(w, c)!.day;
    days(start - dayOf(w.t, w.cfg));
    expect(feeState(w, c)).toBe("stopped");
    days(close! - 1);
    expect(feeState(w, c)).toBe("stopped");
    days(1);
    expect(feeState(w, c)).toBe("liquidated");
    days(back! - close! - 1);
    expect(feeView(w, c)!.comeback!.now).toBe(false);
    days(1);
    expect(dayOf(w.t, w.cfg) - start).toBe(back);
    expect(feeView(w, c)!.comeback!.now).toBe(true);
    const usd = feeComebackUsd(w, c)!;
    expect(step("if-a-fee-goes-unpaid", 8, x)).toContain(`about ${usdCents(usd)} (${fdPay(feeFdFor(w, usd))} FD)`);
    expect(g.w).toBe(w);
  }, 180_000);
});

describe("what the four articles and the engine say too", () => {
  it("a brokerage of the owner's closes with the carrier, and the lesson says so", () => {
    const { w, c, x, days } = live();
    const b = formCompany(w, { name: "Mesa Lantern Brokerage", role: "broker", homeHubId: LIVE.freight.openMap.start[0]!, strategy: "test", orders: [], freePath: false, human: true });
    b.partnerId = c.id;
    c.partnerId = b.id;
    w.fees!.co[c.id]!.cashOff = true;
    days(feeNextDue(w, c)!.day - dayOf(w.t, w.cfg) + (K.liquidateAfterWeeks - 1) * K.weekDays);
    expect([c.authority.status, b.authority.status]).toEqual(["revoked", "revoked"]);
    expect(step("if-a-fee-goes-unpaid", 6, x)).toContain("A brokerage of yours closes too");
  }, 120_000);

  it("once the token has launched, no lesson says a launch is still to come that ends what was paid", () => {
    const { w, x } = live();
    expect(step("paying-the-fee", 9, x)).toContain("the token's launch");
    expect(step("filing-your-authority", 5, x)).toContain("your filing ends that day. Filing again is up to you");
    w.token.launchDay = dayOf(w.t, w.cfg);
    expect(step("paying-the-fee", 9, x)).toMatch(/^Only bills use up your credit/);
    expect(step("filing-your-authority", 5, x)).toMatch(/^A filing lasts until the company closes/);
  });

  it("the Money tab's list is the weekly check's: the lesson keeps some cash back for what each run costs, and for the company fee where there is one", () => {
    const { w, c } = live();
    expect(weekBills(w, c).rows.map((r) => r.kind as string).filter((k) => /fuel|toll|wage|driver|fee/i.test(k))).toEqual([]);
    expect(step("the-money-tab", 6, none(LIVE))).toContain("go out with each run, and for the company fee.");
    expect(step("the-money-tab", 6, none(GAME_RUN))).toContain("go out with each run. Cash:");
  });
});

describe("filing your authority", () => {
  it("the fee on its days, and what waits for it", () => {
    const { w, c, x } = live();
    const t = step("filing-your-authority", 2, x);
    const t0 = w.t;
    for (const [label, months] of [["On the first day", 0], ["A real month later", 1], ["Three real months later", 3]] as const) {
      w.t = (c.createdDay + months * K.monthDays) * w.cfg.time.gameMinutesPerDay;
      const usd = feeAuthority(w, c)!.usd;
      expect(t).toContain(`${label}: ${usdCents(usd)}, ${fdPay(feeFdFor(w, usd))} FD`);
    }
    w.t = t0;
    expect(feeTruckRefusal(w, c)).toBeNull();
    const own = w.trucksByCompany.get(c.id)!;
    w.trucksByCompany.set(c.id, Array.from({ length: K.includedTrucks }, () => own[0]!));
    expect(feeTruckRefusal(w, c)).toContain(`${K.includedTrucks} trucks`);
    w.fees!.co[c.id]!.auth = true;
    expect(feeTruckRefusal(w, c)).toBeNull();
    expect(step("filing-your-authority", 4, x)).toContain(`before you order number ${K.includedTrucks + 1}`);
    expect(step("filing-your-authority", 6, x)).toContain("pays a fee of 90%");
    expect(LIVE.token.exchange.allowance.penaltyPct).toBe(0.9);
  });
});
