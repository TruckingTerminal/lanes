import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  askingPay,
  askOf,
  companyAccount,
  createWorld,
  dailyLabor,
  fmtPay,
  formCompany,
  holdsFd,
  marketPay,
  payFloor,
  reserveAccount,
  severance,
  signOnBonus,
  stepHour,
  type Company,
  type GameEvent,
  type Staff,
  type Truck,
  type World,
} from "../src/index.js";
import { newStaff, seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 6: staff pay, for a person's company. labor.payFloorAllStaff (labor.ts payFloor,
 * dailyLabor, askOf; actions.ts set_staff_pay): the pay floor, the unhappy and floor notices and the underpay premium read
 * every kind of staff. labor.hiring.bonusHeld (labor.ts offerStaff, settleOffer): a poach offer needs its sign-on bonus held
 * (cash and the Reserve) with those of the poacher's other open offers, and lapses at the move when the poacher holds less
 * than the bonus. labor.hiring.severanceFromPeak (labor.ts severance): severance is of the most the person was paid since
 * being hired. A bot's offers, pay changes, notices and severance are unchanged.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);

// The live levers (all three switches on), no breakdowns, the unlock ladder off.
const ON: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
};
const FLOOR_OFF = applyLevers(ON, { "labor.payFloorAllStaff": false });
const BONUS_OFF = applyLevers(ON, { "labor.hiring.bonusHeld": false });
const PEAK_OFF = applyLevers(ON, { "labor.hiring.severanceFromPeak": false });

const KINDS: Staff["kind"][] = ["driver", "dispatcher", "opsManager", "maintManager", "salesRep", "securityManager", "ceo"];
const MANAGERS = KINDS.filter((k) => k !== "driver");
const DAY = ON.time.gameMinutesPerDay;

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });

/** A carrier at Dallas, a person's unless `human` is false, with the owner on a truck and an empty one for a driver. */
function company(w: World, name: string, human = true): { c: Company; seat: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  c.autoStaff = false;
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, addTruck(w, c, "owned", "workhorse", "van"));
  return { c, seat: addTruck(w, c, "owned", "workhorse", "van") };
}

/** Someone in the pool of this kind and skill, asking `personal` × market pay. */
function person(w: World, kind: Staff["kind"], skill = 0.5, personal = 1): Staff {
  const s = newStaff(w, kind, skill, skill);
  s.personal = personal;
  return s;
}

const offer = (w: World, c: Company, s: Staff, pay: number, truckId = 0) => applyAction(w, c.id, { type: "offer_staff", staffId: s.id, pay, truckId });
const setPay = (w: World, c: Company, s: Staff, pay: number) => applyAction(w, c.id, { type: "set_staff_pay", staffId: s.id, pay });

/** Someone of this kind hired at their ask; a driver takes the company's empty truck. */
function hired(w: World, co: { c: Company; seat: Truck }, kind: Staff["kind"], skill = 0.5): Staff {
  const s = person(w, kind, skill);
  expect(offer(w, co.c, s, askingPay(w, s), kind === "driver" ? co.seat.id : 0)).toEqual({ ok: true });
  expect(s.companyId).toBe(co.c.id);
  return s;
}

/** One unit under: a cent a mile for a driver, one FD a week for anyone else. */
const under = (s: Staff) => (s.kind === "driver" ? 0.01 : 1);

function days(w: World, n: number): void {
  for (let i = 0; i < n; i++) {
    w.t += DAY;
    dailyLabor(w);
  }
}

function notices(w: World): GameEvent[] {
  const out: GameEvent[] = [];
  w.listener = (e) => out.push(e);
  return out;
}
const textsTo = (evs: GameEvent[], c: Company) => evs.filter((e) => e.kind === "notice" && e.companyId === c.id).map((e) => (e as { text: string }).text);

/** Every posting from now on whose ref is `ref`, summed. */
function postedTo(w: World, ref: string): () => number {
  let fd = 0;
  const post = w.ledger.post.bind(w.ledger);
  w.ledger.post = (t, from, to, x, r, mode) => {
    if (r === ref) fd += x;
    return post(t, from, to, x, r, mode);
  };
  return () => Math.round(fd * 100) / 100;
}

/** The words' sums: one asked for, rounded up to the whole FD; one held, rounded down. */
const asked = (fd: number) => Math.ceil(fd - 0.005).toLocaleString("en-US");
const held = (fd: number) => Math.floor(Math.max(0, fd) + 0.005).toLocaleString("en-US");

const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
}

describe("the switches", () => {
  it("are off in the base config and on in the live levers", () => {
    expect(economyConfig.labor.payFloorAllStaff).toBe(false);
    expect(economyConfig.labor.hiring.bonusHeld).toBe(false);
    expect(economyConfig.labor.hiring.severanceFromPeak).toBe(false);
    expect(LIVE.labor.payFloorAllStaff).toBe(true);
    expect(LIVE.labor.hiring.bonusHeld).toBe(true);
    expect(LIVE.labor.hiring.severanceFromPeak).toBe(true);
  });

  it("read the ruling's numbers, unchanged", () => {
    expect(LIVE.labor.payFloorShareOfMarket).toBe(0.85);
    expect(LIVE.labor.unhappyNoticeDays).toBe(7);
    expect(LIVE.labor.underpayMemory).toEqual({ days: 56, askPremium: 0.1 });
    expect(LIVE.labor.hiring.signOnWeeks).toBe(2);
    expect(LIVE.labor.hiring.severanceWeeks).toBe(2);
    expect(LIVE.labor.hiring.severanceWithinDays).toBe(28);
  });
});

describe("labor.payFloorAllStaff: a pay floor for every kind of staff", () => {
  it("is 85% of market pay, the ruling's table at skill 0 and 1 before the wage index", () => {
    const w = world(ON);
    const { c } = company(w, "Person");
    const table: Record<Staff["kind"], [number, number]> = {
      dispatcher: [425, 1_615], opsManager: [850, 2_125], maintManager: [680, 1_700], salesRep: [1_020, 2_550], securityManager: [1_275, 3_400], ceo: [3_400, 8_500], driver: [0.53, 0.78],
    };
    expect(w.labor.wageIndex).toBe(1);
    for (const kind of KINDS) {
      const [lo, hi] = table[kind];
      const places = kind === "driver" ? 2 : 6; // the table's per-mile figures are to the cent
      expect(payFloor(w, person(w, kind, 0), c)).toBeCloseTo(lo, places);
      expect(payFloor(w, person(w, kind, 1), c)).toBeCloseTo(hi, places);
    }
  });

  for (const kind of KINDS) {
    it(`${kind}: an offer one under the floor is refused in the present words; one at the floor is taken`, () => {
      const w = world(ON);
      const co = company(w, "Person");
      const s = person(w, kind, 0.5, 0.85); // asks the floor itself
      const floor = payFloor(w, s, co.c);
      expect(floor).toBeCloseTo(0.85 * marketPay(w, kind, 0.5), 9);
      const truckId = kind === "driver" ? co.seat.id : 0;
      expect(offer(w, co.c, s, floor - under(s), truckId)).toEqual({ ok: false, reason: `that's below the pay floor of ${fmtPay(s, floor)}` });
      expect(s.status).toBe("pool");
      expect(offer(w, co.c, s, floor, truckId)).toEqual({ ok: true });
      expect(s.companyId).toBe(co.c.id);
      expect(s.pay).toBe(floor);
    });

    it(`${kind}: a pay change one under the floor is refused in the present words; one at the floor is taken`, () => {
      const w = world(ON);
      const co = company(w, "Person");
      const s = hired(w, co, kind);
      const floor = payFloor(w, s, co.c);
      const pay = s.pay;
      expect(setPay(w, co.c, s, floor - under(s))).toEqual({ ok: false, reason: `that's below the pay floor of ${fmtPay(s, floor)}, 85% of their market rate` });
      expect(s.pay).toBe(pay);
      expect(setPay(w, co.c, s, floor)).toEqual({ ok: true });
      expect(s.pay).toBe(floor);
    });
  }

  it("a driver's floor reads as before: per mile, at every company", () => {
    const w = world(ON);
    const bot = company(w, "Bot", false);
    const s = hired(w, bot, "driver");
    const floor = payFloor(w, s);
    expect(setPay(w, bot.c, s, floor - 0.01)).toEqual({ ok: false, reason: `that's below the pay floor of ${floor.toFixed(2)} FD/mi, 85% of their market rate` });
  });

  it("a bot's offers and pay changes for any other kind take no floor, unchanged", () => {
    const w = world(ON);
    const bot = company(w, "Bot", false);
    for (const kind of MANAGERS) {
      const s = hired(w, bot, kind);
      expect(payFloor(w, s)).toBe(0);
      expect(setPay(w, bot.c, s, 0.85 * marketPay(w, kind, s.skill) - 100)).toEqual({ ok: true });
      const t = person(w, kind, 0.5, 0.5);
      expect(offer(w, bot.c, t, askingPay(w, t))).toEqual({ ok: true });
    }
  });

  it("off: a person's company pays and offers any other kind under the floor, as before", () => {
    const w = world(FLOOR_OFF);
    const co = company(w, "Person");
    for (const kind of MANAGERS) {
      const s = hired(w, co, kind);
      expect(payFloor(w, s, co.c)).toBe(0);
      expect(setPay(w, co.c, s, 0.85 * marketPay(w, kind, s.skill) - 100)).toEqual({ ok: true });
      const t = person(w, kind, 0.5, 0.5);
      expect(offer(w, co.c, t, askingPay(w, t))).toEqual({ ok: true });
    }
  });
});

describe("labor.payFloorAllStaff: a pay cut, for every kind", () => {
  /** Hired at their ask with morale worn to 0.4, then cut to the floor. */
  function cut(cfg: EconomyConfig, kind: Staff["kind"], human = true) {
    const w = world(cfg);
    const co = company(w, human ? "Person" : "Bot", human);
    const s = hired(w, co, kind);
    s.morale = 0.4;
    const floor = 0.85 * marketPay(w, kind, s.skill);
    expect(setPay(w, co.c, s, floor)).toEqual({ ok: true });
    return { w, c: co.c, s };
  }

  for (const kind of KINDS) {
    it(`${kind}: the cut lowers morale at once; under the unhappy line they give 7 days' notice naming the pay that keeps them`, () => {
      const { w, c, s } = cut(ON, kind);
      expect(s.morale).toBeCloseTo(0.4 - 0.15 * w.cfg.labor.morale.payWeight * 0.5, 9);
      expect(s.morale).toBeLessThan(w.cfg.labor.morale.unhappyBelow);
      const evs = notices(w);
      days(w, 1);
      expect(s.unhappyNotice).toBe(true);
      expect(s.offer?.companyId).toBe(0);
      const said = textsTo(evs, c);
      expect(said).toHaveLength(1);
      expect(said[0]).toContain(s.name);
      expect(said[0]).toContain(`has given notice: they're unhappy with their pay or how they're treated. They leave in 7 days unless you raise their pay to ${fmtPay(s, askingPay(w, s))}.`);
    });

    it(`${kind}: a raise in time keeps them`, () => {
      const { w, c, s } = cut(ON, kind);
      days(w, 6);
      expect(s.unhappyNotice).toBe(true);
      const evs = notices(w);
      expect(setPay(w, c, s, askingPay(w, s))).toEqual({ ok: true });
      expect(s.unhappyNotice).toBe(false);
      expect(s.offer).toBeNull();
      expect(textsTo(evs, c).some((t) => t.endsWith("is staying: you raised their pay in time."))).toBe(true);
      days(w, 10);
      expect(s.companyId).toBe(c.id);
      expect(c.underpaidUntilDay).toBeUndefined();
    });

    it(`${kind}: not raised, they leave unhappy on the notice's last day, and the company is remembered for 56 days`, () => {
      const { w, c, s } = cut(ON, kind);
      days(w, 1);
      const noticeDay = Math.floor(w.t / DAY);
      days(w, 6);
      expect(s.companyId).toBe(c.id); // day 6 of 7
      days(w, 1);
      expect(s.status).toBe("pool");
      expect(c.underpaidUntilDay).toBe(noticeDay + 7 + 56);
      const next = person(w, kind);
      expect(askOf(w, c, next)).toBeCloseTo(askingPay(w, next) * 1.1, 9);
      days(w, 56);
      expect(askOf(w, c, next)).toBeCloseTo(askingPay(w, next) * 1.1, 9);
      days(w, 1);
      expect(askOf(w, c, next)).toBe(askingPay(w, next));
    });

    it(`${kind}: pay the market has left under the floor brings the floor's notice; a raise to the floor keeps them`, () => {
      const w = world(ON);
      const co = company(w, "Person");
      const s = hired(w, co, kind);
      expect(setPay(w, co.c, s, payFloor(w, s, co.c))).toEqual({ ok: true });
      s.morale = 0.6;
      w.labor.wageIndex = 1.1;
      const evs = notices(w);
      days(w, 1);
      expect(s.unhappyNotice).toBe(true);
      expect(s.underFloor).toBe(true);
      const floor = payFloor(w, s, co.c);
      expect(textsTo(evs, co.c).some((t) => t.includes(s.name) && t.includes(`has given notice: the market has moved, and their pay is now below the pay floor. They leave in 7 days unless you raise their pay to ${fmtPay(s, floor)}.`))).toBe(true);
      expect(setPay(w, co.c, s, floor)).toEqual({ ok: true });
      expect(s.unhappyNotice).toBe(false);
      days(w, 10);
      expect(s.companyId).toBe(co.c.id);
    });
  }

  it("a bot's staff of any other kind give no notice and its premium is a driver's only, unchanged", () => {
    for (const kind of MANAGERS) {
      const { w, c, s } = cut(ON, kind, false);
      w.labor.wageIndex = 1.1;
      days(w, 10);
      expect(s.unhappyNotice ?? false).toBe(false);
      expect(s.companyId).toBe(c.id);
      c.underpaidUntilDay = Math.floor(w.t / DAY) + 56;
      const next = person(w, kind);
      expect(askOf(w, c, next)).toBe(askingPay(w, next));
      const driver = person(w, "driver");
      expect(askOf(w, c, driver)).toBeCloseTo(askingPay(w, driver) * 1.1, 9);
    }
  });

  it("a bot's driver gives notice as before", () => {
    const { w, s } = cut(ON, "driver", false);
    days(w, 1);
    expect(s.unhappyNotice).toBe(true);
  });

  it("off: a person's staff of any other kind give no notice and ask no premium, as before", () => {
    for (const kind of MANAGERS) {
      const w = world(FLOOR_OFF);
      const co = company(w, "Person");
      const s = hired(w, co, kind);
      s.morale = 0.4;
      expect(setPay(w, co.c, s, 0.5 * s.pay)).toEqual({ ok: true });
      expect(s.morale).toBeLessThan(w.cfg.labor.morale.unhappyBelow);
      days(w, 10);
      expect(s.unhappyNotice ?? false).toBe(false);
      expect(s.companyId).toBe(co.c.id);
      co.c.underpaidUntilDay = Math.floor(w.t / DAY) + 56;
      const next = person(w, kind);
      expect(askOf(w, co.c, next)).toBe(askingPay(w, next));
    }
  });
});

describe("labor.hiring.bonusHeld: a poach offer needs its sign-on bonus held", () => {
  /** An employer with two dispatchers, and a poacher; poach pay is 1.2 × their pay, past their loyalty. */
  function setup(cfg: EconomyConfig, poacherHuman = true) {
    const w = world(cfg);
    const e = company(w, "Employer");
    const p = company(w, poacherHuman ? "Poacher" : "Bot", poacherHuman);
    const a = hired(w, e, "dispatcher");
    const b = hired(w, e, "salesRep");
    return { w, e: e.c, p: p.c, a, b, payA: a.pay * 1.2, payB: b.pay * 1.2 };
  }

  it("the bonus is two weeks of the new pay", () => {
    const { w, a, payA } = setup(ON);
    expect(signOnBonus(w, a, payA)).toBeCloseTo(2 * payA, 9);
    const d = person(w, "driver");
    expect(signOnBonus(w, d, 0.7)).toBeCloseTo(0.7 * 1_000 * 2, 9);
  });

  it("a second offer whose bonus with the first is more than the company holds is refused in the ruling's words", () => {
    const { w, p, a, b, payA, payB } = setup(ON);
    const bA = signOnBonus(w, a, payA);
    const bB = signOnBonus(w, b, payB);
    setCash(w, p, Math.floor(bA + bB) - 1);
    expect(offer(w, p, a, payA)).toEqual({ ok: true });
    expect(a.offer?.companyId).toBe(p.id);
    expect(offer(w, p, b, payB)).toEqual({
      ok: false,
      reason: `A sign-on bonus of ${asked(bB)} FD is due when ${b.name} moves, and your other open offers need ${asked(bA)} FD more. You have ${held(holdsFd(w, p.id))} FD.`,
    });
    expect(b.offer).toBeNull();
    // Raising the open offer to the same person counts its own bonus once.
    expect(offer(w, p, a, payA + 1)).toEqual({ ok: true });
  });

  it("the Reserve counts as held", () => {
    const { w, p, a, b, payA, payB } = setup(ON);
    const need = signOnBonus(w, a, payA) + signOnBonus(w, b, payB);
    setCash(w, p, 0);
    w.ledger.post(w.t, "faucet:starting_grant", reserveAccount(p.id), Math.ceil(need) - 1, "test");
    expect(offer(w, p, a, payA)).toEqual({ ok: true });
    expect(offer(w, p, b, payB).ok).toBe(false);
    w.ledger.post(w.t, "faucet:starting_grant", reserveAccount(p.id), 1, "test");
    expect(offer(w, p, b, payB)).toEqual({ ok: true });
    expect(b.offer?.companyId).toBe(p.id);
  });

  it("a company has as many offers open as it holds the bonuses for; a matched offer costs nothing and frees its share", () => {
    const { w, e, p, a, b, payA, payB } = setup(ON);
    const c = hired(w, { c: e, seat: addTruck(w, e, "owned", "workhorse", "van") }, "dispatcher");
    const payC = c.pay * 1.2;
    expect(signOnBonus(w, c, payC)).toBeCloseTo(signOnBonus(w, a, payA), 6); // the same kind and skill
    setCash(w, p, Math.ceil(signOnBonus(w, a, payA) + signOnBonus(w, b, payB)));
    expect(offer(w, p, a, payA)).toEqual({ ok: true });
    expect(offer(w, p, b, payB)).toEqual({ ok: true });
    expect(offer(w, p, c, payC).ok).toBe(false);
    const before = cash(w, p);
    expect(setPay(w, e, a, payA)).toEqual({ ok: true }); // matched
    expect(a.offer).toBeNull();
    expect(cash(w, p)).toBe(before);
    expect(offer(w, p, c, payC)).toEqual({ ok: true });
  });

  it("a bot poacher's offers check each bonus against cash alone, unchanged", () => {
    const { w, p, a, b, payA, payB } = setup(ON, false);
    setCash(w, p, Math.ceil(Math.max(signOnBonus(w, a, payA), signOnBonus(w, b, payB))));
    expect(offer(w, p, a, payA)).toEqual({ ok: true });
    expect(offer(w, p, b, payB)).toEqual({ ok: true });
  });

  it("off: a person's offers check each bonus against cash alone, in its own words", () => {
    const { w, e, p, a, b, payA, payB } = setup(BONUS_OFF);
    setCash(w, p, Math.ceil(Math.max(signOnBonus(w, a, payA), signOnBonus(w, b, payB))));
    expect(offer(w, p, a, payA)).toEqual({ ok: true });
    expect(offer(w, p, b, payB)).toEqual({ ok: true });
    const d = hired(w, { c: e, seat: addTruck(w, e, "owned", "workhorse", "van") }, "dispatcher");
    setCash(w, p, 0);
    w.ledger.post(w.t, "faucet:starting_grant", reserveAccount(p.id), 1_000_000, "test");
    expect(offer(w, p, d, d.pay * 1.2)).toEqual({ ok: false, reason: `you need ${Math.round(signOnBonus(w, d, d.pay * 1.2)).toLocaleString("en-US")} FD up front for the sign-on bonus` });
  });

  describe("at the move", () => {
    it("a poacher holding less than the bonus loses the offer: the person stays on their pay, no FD moves, both are told", () => {
      const { w, e, p, a, payA } = setup(ON);
      const bonus = signOnBonus(w, a, payA);
      expect(offer(w, p, a, payA)).toEqual({ ok: true });
      setCash(w, p, Math.ceil(bonus) - 1);
      const pay = a.pay;
      const signon = postedTo(w, `signon:${a.id}`);
      const cashP = cash(w, p);
      const cashE = cash(w, e);
      const evs = notices(w);
      days(w, w.cfg.labor.morale.noticeDays);
      expect(a.companyId).toBe(e.id);
      expect(a.status).toBe("employed");
      expect(a.pay).toBe(pay);
      expect(a.offer).toBeNull();
      expect(signon()).toBe(0);
      expect(cash(w, p)).toBe(cashP);
      expect(cash(w, e)).toBe(cashE);
      expect(e.underpaidUntilDay).toBeUndefined();
      expect(textsTo(evs, p)).toEqual([`Your offer to ${a.name} lapsed: you didn't have the ${asked(bonus)} FD sign-on bonus when they were due to move.`]);
      expect(textsTo(evs, e)).toEqual([`${a.name} is staying: the other company couldn't pay the sign-on bonus.`]);
    });

    it("a poacher holding the bonus, the Reserve counted, takes them and pays it into the world", () => {
      const { w, p, a, payA } = setup(ON);
      const bonus = signOnBonus(w, a, payA);
      expect(offer(w, p, a, payA)).toEqual({ ok: true });
      setCash(w, p, 0);
      w.ledger.post(w.t, "faucet:starting_grant", reserveAccount(p.id), Math.ceil(bonus), "test");
      const signon = postedTo(w, `signon:${a.id}`);
      days(w, w.cfg.labor.morale.noticeDays);
      expect(a.companyId).toBe(p.id);
      expect(a.pay).toBe(payA);
      expect(signon()).toBeCloseTo(bonus, 2);
    });

    it("a bot poacher's move is unchanged: the bonus is posted whatever it holds", () => {
      const { w, p, a, payA } = setup(ON, false);
      expect(offer(w, p, a, payA)).toEqual({ ok: true });
      setCash(w, p, 0);
      const signon = postedTo(w, `signon:${a.id}`);
      days(w, w.cfg.labor.morale.noticeDays);
      expect(a.companyId).toBe(p.id);
      expect(signon()).toBeCloseTo(signOnBonus(w, a, payA), 2);
    });

    it("off: a person's move is as before: the bonus is posted whatever it holds", () => {
      const { w, p, a, payA } = setup(BONUS_OFF);
      expect(offer(w, p, a, payA)).toEqual({ ok: true });
      setCash(w, p, 0);
      const signon = postedTo(w, `signon:${a.id}`);
      days(w, w.cfg.labor.morale.noticeDays);
      expect(a.companyId).toBe(p.id);
      expect(signon()).toBeCloseTo(signOnBonus(w, a, payA), 2);
    });
  });
});

describe("labor.hiring.bonusHeld: the refusal's words", () => {
  it("with no other open offers: the bonus and what the company holds", () => {
    const w = world(ON);
    const e = company(w, "Employer");
    const p = company(w, "Poacher");
    const a = hired(w, e, "dispatcher");
    const pay = a.pay * 1.2;
    const bonus = signOnBonus(w, a, pay);
    setCash(w, p.c, Math.ceil(bonus) - 1);
    expect(offer(w, p.c, a, pay)).toEqual({ ok: false, reason: `A sign-on bonus of ${asked(bonus)} FD is due when ${a.name} moves. You have ${held(holdsFd(w, p.c.id))} FD.` });
  });

  it("with other open offers needing more: the ruling's full sentence", () => {
    const w = world(ON);
    const e = company(w, "Employer");
    const p = company(w, "Poacher");
    const a = hired(w, e, "dispatcher");
    const b = hired(w, e, "dispatcher");
    const payA = a.pay * 1.2;
    const payB = b.pay * 1.2;
    setCash(w, p.c, Math.ceil(signOnBonus(w, a, payA)));
    expect(offer(w, p.c, a, payA)).toEqual({ ok: true });
    expect(offer(w, p.c, b, payB)).toEqual({
      ok: false,
      reason: `A sign-on bonus of ${asked(signOnBonus(w, b, payB))} FD is due when ${b.name} moves, and your other open offers need ${asked(signOnBonus(w, a, payA))} FD more. You have ${held(holdsFd(w, p.c.id))} FD.`,
    });
  });
});

describe("labor.hiring.bonusHeld: an offer that took the place of an unhappy notice", () => {
  /** A person's dispatcher cut under the unhappy line, on notice from today; a person's poacher with cash. */
  function onNotice(cfg: EconomyConfig = ON) {
    const w = world(cfg);
    const e = company(w, "Employer");
    const p = company(w, "Poacher");
    const q = company(w, "Second");
    const s = hired(w, e, "dispatcher");
    s.morale = 0.4;
    expect(setPay(w, e.c, s, 0.85 * marketPay(w, "dispatcher", s.skill))).toEqual({ ok: true });
    days(w, 1);
    expect(s.unhappyNotice).toBe(true);
    const today = () => Math.floor(w.t / DAY);
    const noticeGiven = today();
    const noticeDay = s.offer!.day;
    expect(noticeDay).toBe(noticeGiven + 7 - w.cfg.labor.morale.noticeDays);
    return { w, e: e.c, p: p.c, q: q.c, s, today, noticeGiven, noticeDay };
  }

  /** The poacher offers their ask, then holds one FD less than the bonus. */
  function poachThenDrain(w: World, p: Company, s: Staff, pay = askingPay(w, s)): number {
    expect(offer(w, p, s, pay)).toEqual({ ok: true });
    const bonus = signOnBonus(w, s, pay);
    setCash(w, p, Math.ceil(bonus) - 1);
    return bonus;
  }

  it("keeps the notice's day on the offer", () => {
    const { w, p, s, noticeDay } = onNotice();
    expect(offer(w, p, s, askingPay(w, s))).toEqual({ ok: true });
    expect(s.offer).toEqual({ companyId: p.id, pay: askingPay(w, s), truckId: 0, day: Math.floor(w.t / DAY), noticeDay });
  });

  it("a better offer that replaces the first carries the notice's day", () => {
    const { w, p, q, s, noticeDay } = onNotice();
    expect(offer(w, p, s, askingPay(w, s))).toEqual({ ok: true });
    expect(offer(w, q, s, askingPay(w, s) + 10)).toEqual({ ok: true });
    expect(s.offer?.companyId).toBe(q.id);
    expect(s.offer?.noticeDay).toBe(noticeDay);
  });

  it("lapsing, the notice stands with its first day, and they leave on that day unless raised", () => {
    const { w, e, p, s, today, noticeGiven, noticeDay } = onNotice();
    const pay = s.pay;
    const evs = notices(w);
    poachThenDrain(w, p, s);
    days(w, w.cfg.labor.morale.noticeDays);
    expect(textsTo(evs, e)).toContain(`${s.name} is staying: the other company couldn't pay the sign-on bonus.`);
    expect(s.offer).toEqual({ companyId: 0, pay: 0, truckId: 0, day: noticeDay });
    expect(s.unhappyNotice).toBe(true);
    expect(s.companyId).toBe(e.id);
    expect(s.pay).toBe(pay);
    days(w, noticeGiven + 6 - today());
    expect(s.companyId).toBe(e.id); // day 6 of 7
    days(w, 1);
    expect(s.status).toBe("pool");
    expect(today()).toBe(noticeGiven + 7);
    expect(e.underpaidUntilDay).toBe(noticeGiven + 7 + 56);
  });

  it("lapsing, a raise to the pay that keeps them in time keeps them", () => {
    const { w, e, p, s, today, noticeGiven } = onNotice();
    poachThenDrain(w, p, s);
    days(w, w.cfg.labor.morale.noticeDays);
    expect(s.unhappyNotice).toBe(true);
    days(w, noticeGiven + 6 - today());
    expect(setPay(w, e, s, askingPay(w, s))).toEqual({ ok: true });
    expect(s.unhappyNotice).toBe(false);
    expect(s.offer).toBeNull();
    days(w, 10);
    expect(s.companyId).toBe(e.id);
    expect(e.underpaidUntilDay).toBeUndefined();
  });

  it("lapsing after the notice's day has passed, they leave at the next settle and the company is remembered", () => {
    const { w, e, p, s, today, noticeGiven, noticeDay } = onNotice();
    days(w, 6); // the notice's last day but one
    poachThenDrain(w, p, s);
    days(w, w.cfg.labor.morale.noticeDays);
    expect(today()).toBeGreaterThan(noticeGiven + 7);
    expect(s.offer).toEqual({ companyId: 0, pay: 0, truckId: 0, day: noticeDay });
    expect(s.companyId).toBe(e.id);
    expect(e.underpaidUntilDay).toBeUndefined();
    days(w, 1);
    expect(s.status).toBe("pool");
    expect(e.underpaidUntilDay).toBe(today() + 56);
  });

  it("an offer that replaced no notice lapses with no notice left", () => {
    const { w } = onNotice();
    const e = company(w, "Calm");
    const p = company(w, "Short");
    const s = hired(w, e, "dispatcher");
    poachThenDrain(w, p.c, s, s.pay * 1.2);
    expect(s.offer?.noticeDay).toBeUndefined();
    days(w, w.cfg.labor.morale.noticeDays);
    expect(s.offer).toBeNull();
    expect(s.unhappyNotice ?? false).toBe(false);
    expect(s.companyId).toBe(e.c.id);
  });

  it("off: the offer keeps no notice day, as before", () => {
    const { w, p, s } = onNotice(BONUS_OFF);
    expect(offer(w, p, s, askingPay(w, s))).toEqual({ ok: true });
    expect("noticeDay" in s.offer!).toBe(false);
  });
});

describe("labor.hiring.severanceFromPeak: severance reads the most they were paid since being hired", () => {
  function cutThenLetGo(cfg: EconomyConfig, kind: Staff["kind"], after: number, human = true) {
    const w = world(cfg);
    const co = company(w, human ? "Person" : "Bot", human);
    const s = hired(w, co, kind);
    const peak = s.pay;
    const low = kind === "driver" ? payFloor(w, s) : 0.86 * marketPay(w, kind, s.skill);
    expect(setPay(w, co.c, s, low)).toEqual({ ok: true });
    s.morale = 0.9; // no notice in the way
    days(w, after);
    const sev = severance(w, s);
    const posted = postedTo(w, `severance:${s.id}`);
    expect(applyAction(w, co.c.id, { type: "release_staff", staffId: s.id })).toEqual({ ok: true });
    return { sev, posted: posted(), peak, low, week: kind === "driver" ? 1_000 : 1 };
  }

  for (const kind of ["driver", "dispatcher", "ceo"] as const) {
    it(`${kind}: within 28 days of hiring, after a cut, two weeks of the peak`, () => {
      const r = cutThenLetGo(ON, kind, 27);
      expect(r.sev).toBeCloseTo(2 * r.peak * r.week, 6);
      expect(r.posted).toBeCloseTo(r.sev, 2);
    });

    it(`${kind}: after 28 days, none, as before`, () => {
      const r = cutThenLetGo(ON, kind, 28);
      expect(r.sev).toBe(0);
      expect(r.posted).toBe(0);
    });

    it(`${kind}: a bot's is two weeks of the pay, unchanged`, () => {
      const r = cutThenLetGo(ON, kind, 3, false);
      expect(r.sev).toBeCloseTo(2 * r.low * r.week, 6);
    });

    it(`${kind}: off, two weeks of the pay, as before`, () => {
      const r = cutThenLetGo(PEAK_OFF, kind, 3);
      expect(r.sev).toBeCloseTo(2 * r.low * r.week, 6);
      expect(r.posted).toBeCloseTo(r.sev, 2);
    });
  }
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_214 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.orders, c.reputation, c.underpaidUntilDay]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, clears: w.clears, log: w.brokerageLog, accounts: [...w.ledger.accounts()] }));
  }

  it("a bots-only world on the live levers steps ten days the same with all three switches on and off", () => {
    const off = applyLevers(LIVE, { "labor.payFloorAllStaff": false, "labor.hiring.bonusHeld": false, "labor.hiring.severanceFromPeak": false });
    expect(botsWorld(LIVE)).toBe(botsWorld(off));
  }, 300_000);
});
