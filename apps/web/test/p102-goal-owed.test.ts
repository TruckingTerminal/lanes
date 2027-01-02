import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { askOf, companyAccount, payFloor, poolOf, type Company, type World } from "@lanes/engine";
import { EARNED, lineOf, openMonth, owedBy, owedTo, SPENT } from "../src/books.js";
import { EXPLAIN } from "../src/copy.js";
import { PENDING_EXPLAIN } from "../src/copy-pending.js";
import { breakdown } from "../src/explain.js";
import { fdFull } from "../src/format.js";
import { GAME_CONFIG, PLAYER_DISPATCHER_ORDERS } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { biggestCost, leftOf, nextGoal, storeChoice, truckChoices } from "../src/nexttruck.js";
import { cashLine, owedEnds } from "../src/pro/readers.js";
import { R6, R6_F, recorderOf } from "../src/pro/recorder.js";
import { owedHere, owedPart, paceHere } from "../src/server/money.js";
import { YOUR_FIRST_TRUCK } from "../src/school/lessons/growing/your-first-truck.js";
import { markKey, S } from "../src/state.js";
import { gapNotes } from "../src/ui/Milestones.js";
import { MONEY_NOW, NextTruck } from "../src/ui/panels/Money.js";
import { feesWorld } from "./fees-a-world.js";
import { all, draw, MiniEl, paperCanvas, settle, withMiniDom } from "./minidom.js";
import { browserBits, putAway, type FeesWorld } from "./pro-world.js";

/**
 * Page batch P102, items B and C. B: Money's goal card for a company that pays out more than it takes in while more than that
 * is owed to it (server/money.ts owedHere): it says so, and names no cost. In every other state its words are the ones it had. C: the
 * sheet "How far you are from your next truck" names the truck it prices.
 */
const DAY = 1440;
const today = (w: World): number => Math.floor(w.t / DAY);
const was = { game: S.game, tab: S.tab };

/** A carrier under its dispatcher, with cash for its bills that the books file as set aside, so no pace counts it. */
function company(seed: number, start: "oo" | "fleet", giveFd = 0, before: (x: FeesWorld) => void = () => undefined): FeesWorld {
  const x = feesWorld(GAME_CONFIG, seed, 10, start);
  const { g, w, c } = x;
  g.onEvent((e) => hearRecords(w, e));
  c.firstHandBidDay = 0;
  if (giveFd) w.ledger.post(w.t, "co:pool:surety", companyAccount(c.id), giveFd, "test:cash");
  before(x);
  const second = w.trucksByCompany.get(c.id)!.find((t) => !t.driverId);
  const s = poolOf(w, "driver")[0]!;
  const acts = [...(second ? [{ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(w, c, s), payFloor(w, s)) * 1.1, truckId: second.id }] : []), { type: "pay_fee", in: "fd", file: true }, { type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }];
  for (const a of acts) expect(g.act(a as never)).toEqual({ ok: true });
  return x;
}
const words = (e: MiniEl): string => (e.childNodes.length ? e.childNodes.map((n) => (n instanceof MiniEl ? words(n) : n.data)).join("") : "").replace(/\s+/g, " ").trim();
/** The goal card's own lines: its pace sentence, and the small lines after it. */
const card = (x: FeesWorld): Promise<string[]> => {
  S.game = x.g as never;
  return withMiniDom(async (root) => {
    paperCanvas();
    draw(root, h(NextTruck, { compact: false }));
    await settle();
    return all(root).filter((e) => e.localName === "p" && /\bsmall\b/.test(e.getAttribute("class") ?? "")).map(words);
  });
};
const pacing = (lines: string[]): string => lines.find((l) => /closer|weeks? away|what it takes|You can buy it now|Your pace/.test(l)) ?? "";

interface Look {
  day: number;
  text: string;
  lines: string[];
  pace: { perWeekFd: number; weeks: number } | null;
  owed: { perWeekFd: number; owes: boolean } | null;
  big: string;
}
const look = async (x: FeesWorld): Promise<Look> => {
  const { w, c } = x;
  const lines = await card(x);
  const b = biggestCost(w, c);
  return { day: today(w), text: pacing(lines), lines, pace: paceHere(w, c).pace, owed: owedHere(w, c), big: b ? MONEY_NOW.goalBiggest(b.name, fdFull(b.perWeekFd)) : "" };
};
const play = async (x: FeesWorld, days: number, each: () => Promise<void>): Promise<void> => {
  for (let d = 0; d < days; d++) {
    for (let hour = 0; hour < 24; hour++) x.g.stepHour();
    await each();
  }
};
/** What the card read before this batch, for a pace at or under half an FD. */
const stuck = (l: Look): string => `${MONEY_NOW.goalStuck(fdFull(l.pace!.perWeekFd), l.pace!.weeks)} ${l.big}`.trim();

let two: FeesWorld;
let lease: FeesWorld;
const onTerms: Look[] = [];
const onDelivery: Look[] = [];
beforeAll(async () => {
  browserBits();
  two = company(7_502, "fleet", 20_000);
  await play(two, 70,async () => void onTerms.push(await look(two)));
  lease = company(7_632, "oo", 2_000);
  await play(lease, 50, async () => void onDelivery.push(await look(lease)));
}, 400_000);
afterAll(() => {
  S.game = was.game;
  putAway();
  S.tab = was.tab;
});

describe("the goal card of a company on terms", () => {
  it("a two-truck company reads that it cost more than it was paid while what it is owed went up, and no biggest cost, from its first week until its invoices pay; then how many weeks away it is", () => {
    // Its first week is full on day 7, in the afternoon it joined at; the looks are at midnight.
    const first = onTerms.filter((l) => l.day >= 8 && l.day <= 48);
    expect(first).toHaveLength(41);
    for (const l of first) {
      expect(l.pace!.perWeekFd).toBeLessThan(0);
      expect(l.owed!.perWeekFd).toBeGreaterThan(-l.pace!.perWeekFd);
      expect(l.text).toBe(`You're not getting closer yet. Your costs came to ${fdFull(-l.pace!.perWeekFd)} FD a week more than you were paid (last ${l.pace!.weeks === 1 ? "week" : `${l.pace!.weeks} weeks`}), but what you're owed went up ${fdFull(l.owed!.perWeekFd)} FD a week. Invoices take a few weeks to get paid, so the cash follows.`);
      expect(l.lines.join(" ")).not.toContain("Your biggest cost");
    }
    expect(onTerms.at(-1)!.text).toMatch(/^About (a week|\d+ weeks) away/);
  });

  it("in every other state the words are the ones it had", () => {
    let other = 0;
    for (const l of onTerms) {
      if (!l.pace) expect(l.text).toBe(MONEY_NOW.goalYoung);
      else if (l.pace.perWeekFd > 0.5) expect(l.text).toMatch(/^(About|You have what it takes|You're not getting closer\. Over)/);
      else if (l.pace.perWeekFd > -0.5 || owedPart(-l.pace.perWeekFd, l.owed!.perWeekFd) === null) (other++, expect(l.text).toBe(stuck(l)));
      else expect(l.text).toMatch(/^You're not getting closer yet\./);
      if (l.pace && l.pace.perWeekFd > 0.5) expect(l.lines.join(" ")).not.toContain("closer yet");
    }
    expect(other + onTerms.filter((l) => l.pace && l.pace.perWeekFd > 0.5).length).toBeGreaterThan(10);
  });

  it("a company that paid out a little more than it is owed reads both, with its biggest cost: played, on its eighth day", async () => {
    const x = company(7_501, "fleet");
    await play(x, 8, async () => undefined);
    const l = await look(x);
    expect(l.text).toBe("You're not getting closer yet. Your costs came to 9,459 FD a week more than you were paid (last week), and most of that is money you're owed, which went up 8,713 FD a week. Invoices take a few weeks to get paid. Your biggest cost: Maintenance and repairs, 5,072 FD a week.");
  }, 60_000);

  it.each([
    ["buys a truck for cash", { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, used: true, finance: false }, 20_000],
    ["moves money into the Reserve", { type: "reserve_deposit", fd: 25_000 }, 10_000],
  ] as const)("its first figure is the pace, not the change in cash: a company that %s on its twelfth day, played", async (_what, order, apart) => {
    // Its cash, and what the books took in less what they paid out, told off the ledger's own postings.
    let [start, kept] = [0, 0];
    const counted: readonly string[] = [...EARNED, ...SPENT, "principal"];
    let stop = (): void => undefined;
    const x = company(7_641, "fleet", 70_000, ({ w, c }) => {
      const acct = companyAccount(c.id);
      start = w.ledger.balance(acct);
      for (const [line, fd] of Object.entries(openMonth(w, c)!.flows)) if (counted.includes(line)) kept += fd;
      const led = w.ledger as unknown as { post: (...a: unknown[]) => unknown };
      const real = led.post;
      led.post = (...a: unknown[]) => {
        const [, from, to, sum, ref] = a as [number, string, string, number, string];
        const fd = Math.round(sum * 100) / 100; // the ledger keeps whole cents
        if ((from === acct || to === acct) && counted.includes(lineOf(w, c, to === acct ? from : to, String(ref), to === acct))) kept += to === acct ? fd : -fd;
        return real.apply(w.ledger, a);
      };
      stop = () => void (led.post = real);
    });
    const { g, w, c } = x;
    await play(x, 12, async () => undefined);
    expect(g.act(order as never)).toEqual({ ok: true });
    await play(x, 3, async () => undefined);
    stop();
    const l = await look(x);
    const weeks = (w.t / DAY - c.createdDay) / 7;
    expect(l.pace!.perWeekFd).toBeCloseTo(kept / weeks, 6);
    expect(l.text).toContain(` Your costs came to ${fdFull(-kept / weeks)} FD a week more than you were paid (last 2 weeks), but what you're owed went up `);
    const fell = (start - w.ledger.balance(companyAccount(c.id))) / weeks;
    expect(fell).toBeGreaterThan(-kept / weeks + apart);
  }, 60_000);

  it("a company on the lessor's truck is paid on delivery and never reads it", () => {
    expect(onDelivery.every((l) => !l.text.includes("closer yet"))).toBe(true);
    expect(onDelivery.every((l) => !l.owed || l.owed.perWeekFd === 0)).toBe(true);
    expect(onDelivery.filter((l) => l.pace).length).toBeGreaterThan(40);
  });
});

describe("what it is owed, over the pace's own weeks", () => {
  /** The world of two trucks as it stood on a day of its fourth week, played again. */
  let x: FeesWorld;
  beforeAll(async () => {
    x = company(7_502, "fleet", 20_000);
    await play(x, 30, async () => undefined);
  }, 200_000);

  it("is its invoices now less what the record held when those weeks began, a week", () => {
    const { w, c } = x;
    const own = recorderOf(w)!.own.get(c.id)!;
    const ends = owedEnds(own);
    for (const d of cashLine(own).days) expect(ends.get(d.day)).toEqual({ net: d.owedTo - d.owedBy, owes: d.owedBy });
    const from = w.t / DAY - 28;
    const d = Math.floor(from);
    expect(d).toBeGreaterThan(c.createdDay);
    const then = ends.get(d - 1)!.net + (from - d) * (ends.get(d)!.net - ends.get(d - 1)!.net);
    expect(owedHere(w, c)).toEqual({ perWeekFd: ((owedTo(w, c) - then) / 28) * 7, owes: false });
  });

  it("a company that owes others too reads what it is owed less what it owes", async () => {
    const { w, c } = x;
    const had = owedHere(w, c)!.perWeekFd;
    const bill = { id: 999_401, payer: c.id, payeeId: 0, amountFd: 2_800, dueDay: today(w) + 9, holder: 0 };
    w.receivables.push(bill as never);
    try {
      expect(owedBy(w, c)).toBe(2_800);
      const now = owedHere(w, c)!;
      expect(now.owes).toBe(true);
      expect(now.perWeekFd).toBeCloseTo(had - 700, 6);
      expect((await look(x)).text).toContain(`, but what you're owed, less what you owe, went up ${fdFull(now.perWeekFd)} FD a week. `);
    } finally {
      w.receivables.pop();
    }
    // The same where it owed something only when those weeks began.
    const cash = recorderOf(w)!.own.get(c.id)!.cash;
    const k = cash.findIndex((v, i) => i % R6_F === R6.day && v === Math.floor(w.t / DAY - 28)) + R6.owedBy;
    cash[k] = 50;
    expect(owedHere(w, c)!.owes).toBe(true);
    cash[k] = 0;
    expect(owedHere(w, c)!.owes).toBe(false);
  });

  it("says each of its states to the cent of its edge: all of the fall, at least half, less than half, and none", async () => {
    const { w, c } = x;
    const open = w.receivables.filter((r) => r.payeeId === c.id && r.holder === c.id);
    const pays = open.map((r) => r.amountFd);
    const first = await look(x);
    const down = Math.round(-first.pace!.perWeekFd * 100) / 100;
    expect(down).toBeGreaterThan(1_000);
    const sum = owedTo(w, c);
    /** The card with its invoices scaled so that what it is owed went up by `up` a week over the four weeks. */
    const owing = async (up: number): Promise<Look> => {
      const k = (sum + 4 * (up - first.owed!.perWeekFd)) / sum;
      open.forEach((r, i) => (r.amountFd = pays[i]! * k));
      const l = await look(x);
      expect(l.owed!.perWeekFd).toBeCloseTo(up, 5);
      expect(l.pace).toEqual(first.pace);
      return l;
    };
    const half = Math.ceil(down * 50) / 100;
    const [fell, wk] = [fdFull(down), "last 4 weeks"];
    const most = (up: number): string => `You're not getting closer yet. Your costs came to ${fell} FD a week more than you were paid (${wk}), and most of that is money you're owed, which went up ${fdFull(up)} FD a week. Invoices take a few weeks to get paid. ${first.big}`;
    const whole = (up: number): string => `You're not getting closer yet. Your costs came to ${fell} FD a week more than you were paid (${wk}), but what you're owed went up ${fdFull(up)} FD a week. Invoices take a few weeks to get paid, so the cash follows.`;
    try {
      expect(first.big).toMatch(/^Your biggest cost: /);
      expect((await owing(down)).text).toBe(whole(down));
      expect((await owing(down - 0.01)).text).toBe(most(down - 0.01));
      expect((await owing(half)).text).toBe(most(half));
      // With something it owes at either end, the same two with that said.
      w.receivables.push({ id: 999_402, payer: c.id, payeeId: 0, amountFd: 400, dueDay: today(w) + 9, holder: 0 } as never);
      const l = await look(x);
      w.receivables.pop();
      expect(l.text).toBe(stuck(l));
      const k = (sum + 4 * (half + 500 - first.owed!.perWeekFd)) / sum;
      open.forEach((r, i) => (r.amountFd = pays[i]! * k));
      w.receivables.push({ id: 999_403, payer: c.id, payeeId: 0, amountFd: 400, dueDay: today(w) + 9, holder: 0 } as never);
      const owes = await look(x);
      w.receivables.pop();
      expect(owes.text).toBe(most(half + 400).replace("money you're owed, which", "money you're owed, less what you owe, which"));
      for (const up of [half - 0.01, 10, 0, -500]) {
        const less = await owing(up);
        expect(less.text).toBe(stuck(less));
        expect(less.text).toContain("Your biggest cost: ");
      }
    } finally {
      open.forEach((r, i) => (r.amountFd = pays[i]!));
    }
    expect((await look(x)).text).toContain("closer yet");
  });

  it("speaks of what it is owed from half an FD a week, so the first figure never reads 0; nearer zero the card says what it said", async () => {
    const { w, c } = x;
    const flows = openMonth(w, c)!.flows;
    const [had, pace0] = [flows.otherIn, paceHere(w, c).pace!.perWeekFd];
    /** The card with the books' other income set so that the pace is `per`, to the last bit for -0.5. */
    const at = async (per: number): Promise<Look> => {
      const near = (had ?? 0) + 4 * (per - pace0);
      flows.otherIn = near;
      for (let k = 1; per === -0.5 && k < 400 && paceHere(w, c).pace!.perWeekFd !== per; k++) flows.otherIn = near + (k % 2 ? k : -k) * 1e-11;
      const l = await look(x);
      if (per === -0.5) expect(l.pace!.perWeekFd).toBe(-0.5);
      expect(l.pace!.perWeekFd).toBeCloseTo(per, 5);
      expect(l.owed!.perWeekFd).toBeGreaterThan(1_000);
      return l;
    };
    try {
      for (const per of [-0.51, -0.5]) expect((await at(per)).text).toContain("closer yet. Your costs came to 1 FD a week more than you were paid (");
      for (const per of [-0.49, -0.01, 0, 0.49]) {
        const l = await at(per);
        expect(l.text).toBe(stuck(l));
        expect(l.text).toContain("Your biggest cost: ");
      }
    } finally {
      if (had === undefined) delete flows.otherIn;
      else flows.otherIn = had;
    }
    expect(paceHere(w, c).pace!.perWeekFd).toBe(pace0);
  });

  it("its parts, as figures: exactly all, exactly half, and neither where nothing more is owed", () => {
    expect([[100, 100], [100, 99.99], [100, 50], [100, 49.99], [100, 0], [100, -5], [0, 0], [0, 3]].map(([d, u]) => owedPart(d!, u!))).toEqual(["all", "most", "most", null, null, null, null, "all"]);
  });

  it("with the days at the weeks' start off the record, or no record, the card says what it said", async () => {
    const { w, c } = x;
    const rec = recorderOf(w)!;
    const own = rec.own.get(c.id)!;
    const d = Math.floor(w.t / DAY - 28);
    for (const day of [d - 1, d]) {
      const i = own.cash.findIndex((v, k) => k % R6_F === R6.day && v === day);
      const row = own.cash.splice(i, R6_F);
      const l = await look(x);
      expect([day, l.owed, l.text]).toEqual([day, null, stuck(l)]);
      own.cash.splice(i, 0, ...row);
      expect((await look(x)).text).toContain("closer yet");
    }
    rec.own.delete(c.id);
    const l = await look(x);
    expect([l.owed, l.text]).toEqual([null, stuck(l)]);
    rec.own.set(c.id, own);
  });

  it("a company that can buy its truck now reads that, and the lines under the pace stay", async () => {
    const { w, c } = x;
    const l = await look(x);
    expect(l.text).toContain("closer yet");
    // The closer goal or the credit line, as it was with the old words.
    const own = recorderOf(w)!.own.get(c.id)!;
    recorderOf(w)!.own.delete(c.id);
    const old = await look(x);
    recorderOf(w)!.own.set(c.id, own);
    expect(l.lines.filter((t) => t !== l.text)).toEqual(old.lines.filter((t) => t !== old.text));
    expect(l.lines.join(" ")).toMatch(/A closer goal: |Better credit lowers/);
    const need = leftOf(nextGoal(w, c, null).goal!);
    expect(need).toBeGreaterThan(0);
    w.ledger.post(w.t, "co:pool:surety", companyAccount(c.id), need + 1, "test:cash");
    const ready = (await card(x)).join(" ");
    w.ledger.post(w.t, companyAccount(c.id), "co:pool:surety", need + 1, "test:cash");
    expect(ready).not.toContain("closer yet");
    expect(ready).toMatch(/You have what it takes|You can buy it now/);
  });
});

describe("the sheet: how far you are from your next truck", () => {
  const sheet = PENDING_EXPLAIN["guide.gapToTruck"]!;
  it("names the truck it prices in both sentences: the cheapest in good shape for the company's freight", () => {
    expect(sheet.how).toBe("It's the cash you need at signing for the cheapest truck in good shape for the freight you haul (down payment, loan stake and sales tax), less what's held toward your truck, less your cash. If you've picked another truck to aim for on Money, the goal there counts toward that one instead.");
    expect(sheet.moves).toBe("The loads you haul; what you spend; the cheapest truck in good shape for your freight, which changes.");
    // The one under it in copy.ts, which the sheet reads only without this.
    const under = EXPLAIN(GAME_CONFIG)["guide.gapToTruck"]!;
    for (const t of [under.how, under.moves]) expect(t).toMatch(/good shape for (the|your) freight/);
  });

  it("the line on why it changed and the School's step name the same truck, the step in 60 words or fewer", () => {
    S.gapSeen = null;
    gapNotes(two.w, two.c, "one");
    expect(gapNotes(two.w, two.c, "another")).toEqual(["The cheapest truck in good shape for your freight isn't the same one as when you last opened this figure. Listings come and go, and the used lot sells out and restocks."]);
    S.gapSeen = null;
    const step = YOUR_FIRST_TRUCK.steps.find((s) => "notHere" in s && typeof s.notHere === "string" && s.notHere.includes("Used floor")) as unknown as { notHere: string };
    expect(step.notHere).toBe("This would be the Dealer's Used floor. The Dealer opens as soon as you can afford your first truck, or when I bring it up. Come back to this step then. The cheapest truck in good shape for the freight you haul is a good one to look at first.");
    expect(step.notHere.split(/\s+/).length).toBeLessThanOrEqual(60);
  });

  it("is true of the figures on it: they are Money's own goal, and stay that when the player aims elsewhere", () => {
    const { w, c } = two;
    S.game = two.g as never;
    const note = (): string => breakdown(w, c, "guide.gapToTruck", {})!.notes![0]!;
    const { all: trucks, pick } = truckChoices(w, c);
    expect(nextGoal(w, c, null).goal!.key).toBe(pick!.key);
    expect(note()).toContain(`The truck: ${pick!.name}, `);
    expect(pick!.sound).toBe(true);
    // Not simply the cheapest on offer.
    const other = trucks.find((t) => t.key !== pick!.key)!;
    storeChoice(markKey("nexttruck"), other.key);
    try {
      expect(nextGoal(w, c, other.key).goal!.key).toBe(other.key);
      expect(note()).toContain(`The truck: ${pick!.name}, `);
    } finally {
      storeChoice(markKey("nexttruck"), null);
    }
  });
});
