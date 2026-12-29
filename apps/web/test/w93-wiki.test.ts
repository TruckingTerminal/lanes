import "./seed.js";
import { describe, expect, it } from "vitest";
import type { EconomyConfig } from "@lanes/config";
import {
  addTruck,
  allowanceFd,
  allowancePerMile,
  allowanceRate,
  applyAction,
  companyAccount,
  dailyAllowance,
  dayOf,
  feeAuthority,
  feeClosed,
  feeComebackUsd,
  feeCreditCover,
  feeFdFor,
  feeNextDue,
  feePriceUsd,
  feesAtLaunch,
  feeState,
  feeTruckRefusal,
  feeWeekBill,
  FEES_HELD,
  formCompany,
  HAUL_POT,
  noteDelivery,
  sellFd,
  weeklyMinimumRentFd,
  type Company,
  type Load,
  type World,
} from "@lanes/engine";
import { FEES } from "../src/copy-fees.js";
import { SALE } from "../src/copy-sale.js";
import { GAME_CONFIG, newWorld, RULESET, TestGame } from "../src/game.js";
import { aheadPrice, allowancePerMileAt, authorityUsd, billDays, comebackUsd, comebackWait, creditReach, feeFd, feePriceSaid, noticeDays, potRate, saleRate, weekBillUsd } from "../src/wiki/feefacts.js";
import { glossary } from "../src/wiki/glossary.js";
import { OUTLINE } from "../src/wiki/outline.js";
import { buildWiki } from "../src/wiki/site.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Docs batch W93: the company fees' articles (X1 the weekly fee and the authority fee, X2 when a fee goes unpaid, X3 paying
 * ahead) and X7, the allowance on FD sold, on the live config and on GAME_RUN, where the fees are off. The figures come
 * from wiki/feefacts.ts, which asks the engine's getters of a bare company; here each is held to a real world's.
 */

const LIVE = GAME_CONFIG;
const K = LIVE.token.fees;
const A = LIVE.token.exchange.allowance;
const wikis = new Map<EconomyConfig, ReturnType<typeof buildWiki>>();
const wiki = (cfg: EconomyConfig) => wikis.get(cfg) ?? (wikis.set(cfg, buildWiki(cfg)), wikis.get(cfg)!);
const page = (cfg: EconomyConfig, id: string) => {
  const p = wiki(cfg).pages.find((x) => x.article.id === id);
  if (!p) throw new Error(`no article ${id}`);
  return p;
};
/** An article's own text, its tags dropped (a cell or a line ends in a space). */
const text = (cfg: EconomyConfig, id: string): string =>
  page(cfg, id)
    .article.body.replace(/<\/(td|th|li|p|h2|h3|b)>/g, "$& ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .replace(/ ([.,:;])/g, "$1");
const FEE = "the-weekly-fee-and-authority-fee";
const UNPAID = "when-a-fee-goes-unpaid";
const AHEAD = "prepaying";
const SELL = "selling-fd-and-the-allowance";
const IDS = [FEE, UNPAID, AHEAD, SELL];
const usd = (x: number) => `$${x.toFixed(2)}`;
const n0 = (x: number) => Math.round(x).toLocaleString("en-US");
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** A test world on the live rules and a person's company in it, founded today, its trucks as the game gives them. */
function live(seed = 5_353): { w: World; c: Company; step: () => void } {
  const w = newWorld(seed, LIVE, "test");
  const make = TestGame as unknown as new (log: unknown, w: World) => TestGame;
  const g = Reflect.construct(make, [{ v: 1, ruleset: RULESET, seed, name: "", start: "oo", hub: "", t: w.t, acts: [] }, w]) as TestGame;
  for (let h = 0; h < 6; h++) g.stepHour();
  const c = g.join("Mesa Lantern Freight", "oo", LIVE.freight.openMap.start[0]!)!;
  return { w, c, step: () => g.stepHour() };
}
const account = (w: World, c: Company) => w.fees!.co[c.id]!;
const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
/** Sets the company's cash. */
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:buyback", -d, "test");
}
const midnight = (w: World, step: () => void) => {
  const d = dayOf(w.t, w.cfg);
  while (dayOf(w.t, w.cfg) === d) step();
};

describe("W93: the four articles are written", () => {
  it("on both configs, in Money, not a stand-in, not a future season's, with nothing broken", () => {
    for (const cfg of [LIVE, GAME_RUN]) {
      expect(wiki(cfg).problems).toEqual([]);
      for (const id of IDS) {
        const p = page(cfg, id);
        expect(p.standIn, id).toBe(false);
        expect(p.article.section, id).toBe("money");
        expect(p.future, id).toBe(false);
      }
      expect(wiki(cfg).pending.filter((x) => IDS.some((id) => x.endsWith(`→ ${id}`)))).toEqual([]);
    }
  });

  it("in the outline under Money, each code once; Pro stays planned for later", () => {
    for (const id of IDS) expect(OUTLINE.find((o) => o.id === id)!.section, id).toBe("money");
    expect(new Set(OUTLINE.map((o) => o.code)).size).toBe(OUTLINE.length);
    expect(OUTLINE.find((o) => o.id === "lanes-pro")!.section).toBe("later");
    expect(K.enabled && A.enabled).toBe(true);
    expect(LIVE.token.pro.enabled).toBe(false);
  });

  it("the settings the prose takes as they are; one that moves needs its sentence read again", () => {
    expect([K.payIn, K.dueFromCash, K.launchEndsBetaPaid, K.repostContracts, K.prepay.enabled, K.liquidateAfterWeeks, K.comebackUsd, K.cashOutFeePct]).toEqual(["fd", true, true, true, true, 2, 0, 0]);
    expect([A.beforeLaunch, LIVE.token.exchange.launchTax.enabled, LIVE.token.enabled, LIVE.token.bridge.enabled]).toEqual([0, true, true, true]);
    expect([LIVE.insolvency.windUpSettlesFully, LIVE.cashReserve.enabled, LIVE.token.staking.enabled, LIVE.reputation.threeParts.enabled, LIVE.freeEntry.leases.byValue.enabled]).toEqual([true, true, true, true, true]);
  });

  it("with the fees off: each says so and stays short, with no fee's figure", () => {
    expect([GAME_RUN.token.fees.enabled, GAME_RUN.token.exchange.allowance.enabled]).toEqual([false, false]);
    for (const id of IDS) {
      const t = text(GAME_RUN, id);
      expect(t, id).toContain("switched off");
      expect(t.split(" ").length, id).toBeLessThan(100);
      expect(t, id).not.toMatch(/\$|\d/);
    }
    for (const id of ["weekly-fee", "authority-fee", "fee-credit", "selling-allowance", "haul-odometer", "haulers-pot"]) {
      expect(glossary(GAME_RUN).find((x) => x.id === id)!.def, id).toContain("switched off in this world");
      expect(glossary(LIVE).find((x) => x.id === id)!.def, id).not.toContain("switched off");
    }
  });

  it("promises nothing and names nobody: no real-money claim, no AI player, no unlabelled dollars", () => {
    for (const cfg of [LIVE, GAME_RUN])
      for (const id of IDS) expect(text(cfg, id), id).not.toMatch(/AI players?|real money|real dollars|earn you|profit from|lawyer|legal(?! hours)|invest/i);
    expect(text(LIVE, FEE)).toContain("both the FD and the dollars in your wallet are play money");
  });
});

describe("W93: the weekly fee and the authority fee", () => {
  it("the bill, its week, its trucks and its price are the config's", () => {
    const t = text(LIVE, FEE);
    const price = LIVE.token.catalogue.usdWindow.referencePriceUsd;
    expect(t).toContain(`The bill is ${usd(K.weekUsd)} (${n0(K.weekUsd / price)} FD) a week, and that covers up to ${K.includedTrucks} trucks. Each truck beyond that adds ${usd(K.extraTruckUsd)} (${n0(K.extraTruckUsd / price)} FD).`);
    expect(t).toContain(`A week is ${K.weekDays} days of game time. In the shared world, that's ${(K.weekDays * LIVE.time.realHoursPerGameDayLive) / 24} days of real time`);
    expect(t).toContain(`the game counts one FD at ${feePriceSaid(LIVE)} for a fee`);
    expect(t).toContain(`${K.burnShare * 100}% of it is burned`);
    expect(t).toContain(FEES.cashSwitch);
    expect(t).toContain(`you can only run ${LIVE.token.catalogue.trucksWithoutYard} trucks without a yard`);
    expect(t).toContain(`Filing costs ${usd(K.authorityUsd)} (${n0(K.authorityUsd / price)} FD) on your company's first day. It goes up ${K.interestPctMonth}% a real month (${K.monthDays} days of game time)`);
    expect(t).toContain(`${usd(K.authorityUsd * (1 + K.interestPctMonth / 100))}`);
    expect(t).toContain(`the end of the world's year ${LIVE.token.betaYears}`);
  });

  it("a real company: its first bill's day, the bill on its week's most trucks, the price, the filing's growth", () => {
    const { w, c } = live();
    expect(feeNextDue(w, c)!.day).toBe(c.createdDay + billDays(LIVE));
    expect(noticeDays(LIVE)).toBe((2 * K.weekDays) / 7);
    expect([feePriceUsd(w), feeFdFor(w, K.weekUsd)]).toEqual([LIVE.token.catalogue.usdWindow.referencePriceUsd, feeFd(LIVE, K.weekUsd)]);
    expect(feeWeekBill(w, c)!.peak.usd).toBe(weekBillUsd(LIVE, 1));
    // Six more in service, put in its fleet by hand (its truck limit stands in the way of the order).
    const fleet = w.trucksByCompany.get(c.id)!;
    const extra = Array.from({ length: 6 }, () => ({ ...fleet[0]! }));
    fleet.push(...extra);
    extra[0]!.status = "parked";
    expect(feeWeekBill(w, c)!.peak.usd).toBe(weekBillUsd(LIVE, 7));
    account(w, c).peak = 7;
    for (const t of extra) t.status = "retired";
    expect([feeWeekBill(w, c)!.peak.usd, feeWeekBill(w, c)!.today.usd]).toEqual([weekBillUsd(LIVE, 7), weekBillUsd(LIVE, 1)]);
    const t0 = w.t;
    for (const d of [0, K.monthDays, 3 * K.monthDays]) {
      w.t = (account(w, c).authFrom + d) * w.cfg.time.gameMinutesPerDay + 60;
      expect(feeAuthority(w, c)!.usd).toBe(authorityUsd(LIVE, d));
    }
    w.t = t0;
  });

  it("the shippers and the stand-ins pay nothing; a brokerage goes by its carrier", () => {
    const { w, c } = live();
    const standIn = w.companies.find((x) => !x.human && x.role === "carrier")!;
    expect([feeState(w, standIn), feeWeekBill(w, standIn)]).toEqual(["none", null]);
    const b = formCompany(w, { name: "Mesa Lantern Logistics", role: "broker", homeHubId: LIVE.freight.openMap.start[0]!, strategy: "test", orders: [], freePath: false, human: true });
    b.partnerId = c.id;
    c.partnerId = b.id;
    expect(w.fees!.co[b.id]).toBeUndefined();
    Object.assign(account(w, c), { dueUsd: K.weekUsd, unpaid: 1, bills: [[K.weekUsd, 0]] });
    expect([feeState(w, c), feeState(w, b)]).toEqual(["stopped", "stopped"]);
  });

  it("the cash pays all of a bill or none of it; the switch off leaves it unpaid", () => {
    for (const [short, off] of [[0, false], [1, false], [0, true]] as const) {
      const { w, c, step } = live();
      const r = account(w, c);
      while (dayOf(w.t + 60, w.cfg) === dayOf(w.t, w.cfg)) step();
      r.next = dayOf(w.t, w.cfg) + 1;
      if (off) expect(applyAction(w, c.id, { type: "set_fee_from_cash", on: false })).toEqual({ ok: true });
      // The day's own costs come out first: what they take is read on a first run with plenty in hand.
      const costs = (() => {
        const y = live();
        while (dayOf(y.w.t + 60, y.w.cfg) === dayOf(y.w.t, y.w.cfg)) y.step();
        const before = cash(y.w, y.c);
        y.step();
        return Math.round((before - cash(y.w, y.c)) * 100) / 100;
      })();
      setCash(w, c, feeFd(LIVE, K.weekUsd) + costs - short);
      step();
      const paid = short === 0 && !off;
      expect(feeState(w, c), `${short} ${off}`).toBe(paid ? "paidUp" : "stopped");
      expect(cash(w, c)).toBeCloseTo(paid ? 0 : feeFd(LIVE, K.weekUsd) - short, 1);
    }
  });

  it("filing lifts the truck limit; one paid in FD ends at the launch, and the fee counts afresh from there", () => {
    const { w, c } = live();
    for (let i = 1; i < K.includedTrucks; i++) addTruck(w, c, "owned", "workhorse", "van", false, { odometer: 0, milesSinceRebuild: 0, builtDay: 0 });
    expect(feeTruckRefusal(w, c)).not.toBeNull();
    expect(feeTruckRefusal(w, c, true)).toBeNull();
    setCash(w, c, 10_000);
    const [cash0, held0] = [cash(w, c), w.ledger.balance(FEES_HELD)];
    expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", file: true })).toEqual({ ok: true });
    const fd = feeFd(LIVE, authorityUsd(LIVE, 0));
    expect([cash0 - cash(w, c), w.ledger.balance(FEES_HELD) - held0]).toEqual([fd, fd * (1 - K.burnShare)]);
    expect(feeTruckRefusal(w, c)).toBeNull();
    expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", prepayWeeks: 1 })).toEqual({ ok: true });
    w.t += 40 * w.cfg.time.gameMinutesPerDay;
    feesAtLaunch(w);
    const r = account(w, c);
    expect([r.auth, r.credit, r.authFrom]).toEqual([false, 0, dayOf(w.t, w.cfg)]);
  });
});

describe("W93: paying ahead", () => {
  it("the table and the example are the config's and the engine's", () => {
    const t = text(LIVE, AHEAD);
    const pre = K.prepay;
    expect(t).toContain(`in whole weeks, up to ${pre.maxWeeks} of them`);
    expect(t).toContain(`If you pay for ${pre.discountFromWeeks} weeks or more at once, ${pre.discountPct}% comes off the total.`);
    const q = aheadPrice(LIVE, K.includedTrucks, pre.discountFromWeeks);
    expect(q.usd).toBeCloseTo(pre.discountFromWeeks * K.weekUsd * (1 - pre.discountPct / 100), 2);
    expect(t).toContain(`Paid today: ${n0(q.fd)} FD, for ${usd(q.faceUsd)} of credit`);
    const g = creditReach(LIVE, q.faceUsd, K.includedTrucks + 4);
    const bill = weekBillUsd(LIVE, K.includedTrucks + 4);
    expect(g.bills).toBe(Math.floor(q.faceUsd / bill));
    expect(g.shortUsd).toBeCloseTo(bill * (g.bills + 1) - q.faceUsd, 2);
    expect(t).toContain(`the credit pays ${g.bills} bills in full, and leaves ${usd(g.shortUsd)}`);
  });

  it("a real company pays exactly that, holds the face, and can't pass the most or pay ahead while a bill is due", () => {
    for (const n of [1, K.prepay.discountFromWeeks - 1, K.prepay.discountFromWeeks, K.prepay.maxWeeks]) {
      const { w, c } = live();
      setCash(w, c, 10_000);
      const before = cash(w, c);
      expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", prepayWeeks: n })).toEqual({ ok: true });
      const q = aheadPrice(LIVE, 1, n);
      expect(before - cash(w, c)).toBeCloseTo(q.fd, 2);
      expect(account(w, c).credit).toBe(q.faceUsd);
      const cover = feeCreditCover(w, c)!;
      expect((cover.day - feeNextDue(w, c)!.day) / K.weekDays).toBe(creditReach(LIVE, q.faceUsd, 1).bills);
      if (n === K.prepay.maxWeeks) expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", prepayWeeks: 1 }).ok).toBe(false);
      Object.assign(account(w, c), { dueUsd: K.weekUsd, unpaid: 1, bills: [[K.weekUsd, 0]], credit: 0 });
      expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", prepayWeeks: 1 })).toEqual({ ok: false, reason: "pay what's due before you pay ahead" });
    }
  });
});

describe("W93: when a fee goes unpaid", () => {
  it("the closing's figures and the way back's are the config's", () => {
    const t = text(LIVE, UNPAID);
    const ins = LIVE.insolvency;
    expect(t).toContain(`at ${pct(ins.fireSaleStartPctOfValue)} of what it's worth, and the price drops ${Math.round(ins.fireSaleStepPctOfValue * 100)} points a week, but never below ${pct(ins.fireSaleFloorPctOfValue)}`);
    expect(t).toContain(`about ${n0(weeklyMinimumRentFd(LIVE, { tier: "workhorse", trailer: "van", lease: "npc" }))} FD on a basic truck`);
    expect(t).toContain(`${pct(K.forfeitBurnShare)} is burned and ${pct(1 - K.forfeitBurnShare)} goes to the haulers' pot`);
    expect(t).toContain(`it's kept for the company's way back. It stays there for ${K.shutAuctionGraceDays} days`);
    const close = K.liquidateAfterWeeks * K.weekDays;
    const back = close + comebackWait(LIVE);
    const owed: [number, number][] = [[K.weekUsd, K.weekDays], [K.weekUsd, close]];
    const g = 1 + K.interestPctMonth / 100;
    expect(comebackUsd(LIVE, owed, back)).toBeCloseTo(owed.reduce((x, [u, d]) => x + u * g ** ((back - d) / K.monthDays), 0), 2);
    expect(t).toContain(`${comebackWait(LIVE)} days after the company closed, at the earliest`);
    expect(t).toContain(`The way back on day ${back}, the earliest it can open`);
    expect(t).toContain(usd(comebackUsd(LIVE, owed, back)));
    expect(t).toContain(`Its old safety record counts for ${LIVE.reputation.threeParts.refileLookbackDays} days more`);
    // The logbook pays an airdrop at once, spend-only: nothing of it is left to claim, and a closing burns what is unspent.
    expect([LIVE.token.airdrop.logbook.enabled, LIVE.token.airdrop.logbook.paidLocked]).toEqual([true, true]);
    expect(t).toContain("Any FD left from an airdrop that it could spend but not sell It's burned.");
    expect(t).not.toContain("The rest of an airdrop");
    expect(t).toContain(`Some won't load an authority that's less than ${LIVE.fraud.vetting.standard.minAuthorityDays} days old`);
    for (const s of [FEES.stoppedHead, FEES.from.reserve!, FEES.from.stake!, FEES.foldClose, FEES.unpaidHead]) expect(t).toContain(s);
  });

  it("a real company, run by the clock: stopped, closed at the next bill, back after the wait the article names, at its price", () => {
    const { w, c, step } = live();
    const r = account(w, c);
    r.next = dayOf(w.t, w.cfg) + 1;
    r.cashOff = true;
    midnight(w, step);
    expect([feeState(w, c), r.dueUsd, r.unpaid]).toEqual(["stopped", K.weekUsd, 1]);
    const first = dayOf(w.t, w.cfg);
    expect(r.next).toBe(first + K.weekDays);
    // The wait to the next bill, without its days: the bill due falls due K.weekDays back.
    r.bills = [[K.weekUsd, first + 1 - K.weekDays]];
    r.next = first + 1;
    w.allowance!.odo[c.id] = 1_234;
    midnight(w, step);
    expect([feeState(w, c), c.authority.status, r.closed]).toEqual(["liquidated", "revoked", true]);
    const closed = dayOf(w.t, w.cfg);
    expect((w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc" && t.status !== "retired")).toBe(true); // the leased truck stays
    c.usd.wallet = 100;
    while (!feeClosed(w, c)) {
      expect(applyAction(w, c.id, { type: "pay_fee", in: "fd" }).ok).toBe(false);
      midnight(w, step);
    }
    expect(dayOf(w.t, w.cfg) - closed).toBe(comebackWait(LIVE));
    expect(cash(w, c)).toBeLessThan(0.01);
    expect(w.ledger.balance(HAUL_POT)).toBeGreaterThan(0);
    const price = comebackUsd(LIVE, [[K.weekUsd, closed - K.weekDays], [K.weekUsd, closed]], dayOf(w.t, w.cfg));
    expect(feeComebackUsd(w, c)).toBe(price);
    expect(applyAction(w, c.id, { type: "pay_fee", in: "fd" })).toEqual({ ok: true });
    expect([feeState(w, c), account(w, c).auth, c.authority.status]).toEqual(["paidUp", false, "active"]);
    // The authority is new, its revocation (dated to the day that ended at the closing) and the haul odometer are kept.
    expect([c.authority.since, c.authority.lastRevokedDay, w.allowance!.odo[c.id]]).toEqual([dayOf(w.t, w.cfg), closed - 1, 1_234]);
    expect((w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").map((t) => t.lease)).toEqual(["npc"]);
  });

  it("stopped: the company's FD pays first, the wallet's dollars the rest, and it starts again at once", () => {
    const { w, c } = live();
    Object.assign(account(w, c), { dueUsd: K.weekUsd, unpaid: 1, bills: [[K.weekUsd, 0]] });
    setCash(w, c, 200);
    const wallet = c.usd.wallet;
    expect(applyAction(w, c.id, { type: "pay_fee", in: "fd" })).toEqual({ ok: true });
    expect([cash(w, c), feeState(w, c)]).toEqual([0, "paidUp"]);
    expect(wallet - c.usd.wallet).toBeCloseTo(K.weekUsd - 200 * feePriceUsd(w), 2);
  });
});

describe("W93: the allowance on FD sold", () => {
  it("its figures are the config's", () => {
    const t = text(LIVE, SELL);
    const ex = LIVE.token.exchange;
    expect(t).toContain(`from nothing to the full ${A.perMile} FD a mile at ${n0(A.rampMiles)} mi`);
    expect(t).toContain(`Beyond: ${pct(A.penaltyPct)}.`);
    expect(t).toContain(`It starts at ${pct(ex.sellFeePct)} and goes up with the size of the sale and with how often you sell, to ${pct(ex.sellFeeMax)} at most.`);
    // A company's sale waits in the bridge past the exchange's launch fee, so the article gives the wait and not that fee.
    const wait = LIVE.token.bridge.delayDays;
    expect(wait.start).toBeGreaterThanOrEqual(ex.launchFee.days);
    expect(t).not.toContain("has a launch fee");
    expect(t).toContain(`If you ask for one on launch day, it waits ${wait.start} days, and the wait shrinks to ${wait.end} days over the ${wait.overDays} days after`);
    expect(t).toContain(`set every ${A.payEveryDays} days`);
    expect(t).toContain(`it's set to ${K.cashOutFeePct}%`);
    const fee = 3_600 * saleRate(LIVE, 3_600, 3_000, ex.sellFeePct);
    expect(fee).toBeCloseTo(3_000 * ex.sellFeePct + 600 * A.penaltyPct, 6);
    expect(t).toContain(`That leaves ${n0(3_600 - fee)} FD to go on the market`);
    for (const s of [SALE.allowRow, SALE.heldRow, SALE.howFold, SALE.potRowRate]) expect(t).toContain(s);
  });

  it("a real company's: nothing before the launch but the odometer, set aside until it files, then the ramp's rate a mile", () => {
    const { w, c } = live();
    const truck = w.trucksByCompany.get(c.id)![0]!;
    const load = { id: 1, miles: 1_000 } as Load;
    noteDelivery(w, c, truck, load, false);
    expect([allowanceFd(w, c), w.allowance!.held?.[c.id], w.allowance!.odo[c.id]]).toEqual([0, undefined, 1_000]);
    noteDelivery(w, c, truck, load, true); // spoiled
    expect(w.allowance!.odo[c.id]).toBe(1_000);
    expect(sellFd(w, c, 1)).toBe("FD isn't on the market yet");
    w.token.launchDay = dayOf(w.t, w.cfg);
    w.allowance!.odo[c.id] = A.rampMiles / 4;
    expect(allowancePerMile(w, c)).toBe(allowancePerMileAt(LIVE, A.rampMiles / 4));
    noteDelivery(w, c, truck, load, false);
    expect([allowanceFd(w, c), w.allowance!.held![c.id]]).toEqual([0, 1_000 * allowancePerMileAt(LIVE, A.rampMiles / 4)]);
    expect(sellFd(w, c, 1)).toContain("file your authority first");
    account(w, c).auth = true;
    w.allowance!.cleared[c.id] = 3_000;
    expect(allowanceRate(w, c, 4_000, 0.07)).toBe(saleRate(LIVE, 4_000, 3_000, 0.07));
    w.allowance!.odo[c.id] = 2 * A.rampMiles;
    expect(allowancePerMile(w, c)).toBe(A.perMile);
  });

  it("the haulers' pot: the rate the article shows is the engine's, paid with a delivery, and not to a company with a fee unpaid", () => {
    const { w, c } = live();
    const truck = w.trucksByCompany.get(c.id)![0]!;
    const load = { id: 1, miles: 500 } as Load;
    w.ledger.post(w.t, "faucet:starting_grant", HAUL_POT, 60_000, "test");
    dailyAllowance(w, 0);
    const s = w.allowance!;
    s.period = { start: 0, miles: 0, rate: 0 };
    const nothing = cash(w, c);
    noteDelivery(w, c, truck, load, false);
    expect([cash(w, c), s.period.miles]).toEqual([nothing, 500]); // no rate yet
    s.period.miles = 400_000;
    dailyAllowance(w, A.payEveryDays - 2);
    expect(s.period.rate).toBe(0);
    dailyAllowance(w, A.payEveryDays - 1);
    expect(s.period.rate).toBe(potRate(LIVE, 60_000, 400_000));
    noteDelivery(w, c, truck, load, false);
    expect(cash(w, c) - nothing).toBeCloseTo(500 * s.period.rate, 2);
    const paid = cash(w, c);
    Object.assign(account(w, c), { dueUsd: K.weekUsd, unpaid: 1, bills: [[K.weekUsd, 0]] });
    noteDelivery(w, c, truck, load, false);
    expect([cash(w, c), s.period.miles]).toEqual([paid, 500]);
    const other = w.companies.find((x) => !x.human && x.role === "carrier")!;
    const theirs = cash(w, other);
    noteDelivery(w, other, w.trucksByCompany.get(other.id)![0]!, load, false);
    expect([cash(w, other), s.period.miles]).toEqual([theirs, 500]);
  });
});

describe("W93: the other articles that speak of the fees", () => {
  it("link to these four where the fees are on, and read as before where they are off", () => {
    const links: [string, string][] = [["fleet-scale", FEE], ["authority-insurance-tax", FEE], ["numbers", FEE], ["shutdowns", UNPAID], ["how-carriers-grow-and-fail", UNPAID]];
    for (const [from, to] of links) {
      expect(page(LIVE, from).html, from).toContain(`href="${to}.html`);
      expect(page(GAME_RUN, from).html, from).not.toContain(`href="${to}.html`);
    }
    expect(text(LIVE, "fleet-scale")).toContain(`${K.includedTrucks} trucks until you file it`);
  });
});
