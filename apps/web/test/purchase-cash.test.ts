import "./seed.js";
import { h } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  addTruck, applyAction, collateralOf, companyAccount, createWorld, dealershipPrice, formCompany, lotSpec, NEW_TRUCK, openListings, peekDiscount, scaleDiscount, sourceParts, stockParts, truckValue,
  type Action, type Business, type Collateral, type Company, type NewParts, type World,
} from "@lanes/engine";
import { breakdown } from "../src/explain.js";
import { partsBeforeOrder } from "../src/expediteui.js";
import { buyPlan, lotAsk, newPartsFor, rigLeft, rigSource, saleFor, saleOf, type BuyPlan, type Sale } from "../src/finance.js";
import { fleetCaps, shownTrucks, truckNeed } from "../src/figures.js";
import { TestGame } from "../src/game.js";
import { leftOf, nextGoal, ofGoal, toGoOf, truckGoal } from "../src/nexttruck.js";
import { S } from "../src/state.js";
import { ExplainSheet } from "../src/ui/Explain.js";
import { BuyItem, buyRoom, floorItems, type FloorItem, type PayMode } from "../src/ui/panels/Showroom.js";
import { all, draw, paperCanvas, press, settle, withMiniDom, type MiniEl } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * A purchase's figures on the page are the engine's (finance.ts buyPlan): for each way to buy a truck, for cash and on a
 * loan, the page says a company can buy exactly when the engine takes the order, and the cash it asks for is the least the
 * order goes through with, to the cent. The Dealer's buttons, their notes and the loan's sheet read the same figures.
 */
const BASE = applyLevers(GAME_RUN, { "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false });
const net = buildNetwork(hubs, BASE);
const VALUE = { "equipmentFinance.purchase.loanOnValue": true };
/** The new-equipment tax owed on every new truck, the first one too. */
const TAXED = { "costs.newEquipmentTax.firstNewFree": false, "costs.newEquipmentTax.scrapCredit.enabled": false };
type BuyAction = Extract<Action, { type: "buy_asset" }> | Extract<Action, { type: "buy_listing" }>;
const KINDS = ["the game's dealer", "the dealer, delivered early", "the used lot", "a person's dealership", "a listing"] as const;
type Kind = (typeof KINDS)[number];

const cents = (fd: number): number => Math.round(fd * 100) / 100;
const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
function setCash(w: World, c: Company, fd: number): void {
  const d = cents(fd - cash(w, c));
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
}
const person = (w: World, name: string, freePath = false): Company => formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath, human: true });

function dealership(w: World, markup: number, owner = person(w, "Dealer")): Business {
  setCash(w, owner, 3_000_000);
  expect(applyAction(w, owner.id, { type: "buy_business", kind: "dealership", hubId: "DAL" })).toEqual({ ok: true });
  const b = w.businesses.find((x) => x.kind === "dealership" && x.ownerId === owner.id)!;
  b.markup = markup;
  Object.assign(b.stock.tractor, { workhorse: 3, highwayPro: 3, flagship: 3 });
  Object.assign(b.stock.trailer, { van: 3, reefer: 3, flatbed: 3 });
  return b;
}
/** A worn truck listed at `times` its worth. */
function listed(w: World, times: number, odometer = 210_000): number {
  const seller = person(w, "Seller");
  const t = addTruck(w, seller, "owned", "workhorse", "van", false, { odometer, milesSinceRebuild: 60_000, builtDay: -300 });
  const askFd = truckValue(w, t) * times;
  expect(applyAction(w, seller.id, { type: "list_truck", truckId: t.id, askFd, floorFd: askFd * 0.5, stepFd: 1 })).toEqual({ ok: true });
  return openListings(w).at(-1)!.id;
}

/** The early delivery's fee on a new Workhorse and dry van from the game's dealer. */
const earlyFee = (w: World, c: Company, priceFd: number, replaceNpcLease: boolean): number =>
  partsBeforeOrder(w, c, { kind: "rig", tier: "workhorse", trailer: "van", priceFd, dueDay: Math.floor(w.t / w.cfg.time.gameMinutesPerDay) + rigSource(w, c, "rig", "workhorse", "van").days, replaceNpcLease })!.feeFd;

interface Order { kind: Kind; levers: Record<string, unknown>; depositFd: number | null; markup: number; times: number; odometer?: number; trucks?: number; lockRate?: number }
interface Set { w: World; c: Company; a: BuyAction; price: number; col: Collateral; buying: NewParts | undefined; sale: Sale | undefined; replacing: boolean }
/** One order on a fresh world, as the Dealer reads it: its price, what the lender reads, what it buys new and its sale. */
function setUp(o: Order): Set {
  const w = createWorld({ cfg: applyLevers(BASE, o.levers), net, feeds: neutralFeeds, seed: 7 });
  const replacing = o.depositFd !== null;
  const c = person(w, "Buyer", replacing);
  if (replacing) Object.assign(w.trucksByCompany.get(c.id)!.find((t) => t.lease === "npc")!, { depositFd: o.depositFd, depositDueFd: o.depositFd });
  if (o.trucks) c.yard = "large";
  for (let i = 0; i < (o.trucks ?? 0); i++) addTruck(w, c, "owned", "workhorse", "van");
  if (o.lockRate) c.locks = [{ id: 1, fd: 1_000, months: 12, startDay: 0, endDay: 400, rate: o.lockRate, budgetFd: 1_000_000, usedFd: 0, roll: false }];
  let a: BuyAction = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: replacing };
  let col: Collateral = NEW_TRUCK;
  let price: number;
  if (o.kind === "a listing") {
    const id = listed(w, o.times, o.odometer);
    a = { type: "buy_listing", listingId: id };
    price = w.listings[id - 1]!.askFd;
    col = collateralOf(w, w.trucks[w.listings[id - 1]!.truckId - 1]!);
  } else if (o.kind === "the used lot") {
    a = { ...a, used: true } as BuyAction;
    price = lotAsk(w, c, "van");
    col = collateralOf(w, lotSpec(w, "van"));
  } else if (o.kind === "a person's dealership") {
    const b = dealership(w, o.markup);
    a = { ...a, dealershipId: b.id } as BuyAction;
    price = dealershipPrice(w, b, c.id, "rig", "workhorse", "van");
  } else price = rigSource(w, c, "rig", "workhorse", "van").price;
  let sale = saleFor(w, a);
  if (o.kind === "the dealer, delivered early") {
    a = { ...a, expedite: true } as BuyAction;
    sale = { ...sale, earlyFd: earlyFee(w, c, price, replacing) };
  }
  return { w, c, a, price, col, buying: newPartsFor(w, c, a, price), sale, replacing };
}
const planOf = (s: Set): BuyPlan => buyPlan(s.w, s.c, s.price, s.replacing, s.col, s.buying, s.sale);
const FOR_CASH = /not enough FD|FD in cash/;

/** A cent short, at the line and a cent over: the page's answer beside the engine's, for cash or on a loan. */
function atTheLine(o: Order, finance: boolean): void {
  const need = (s: Set): number => {
    const p = planOf(s);
    return finance ? p.loanNowFd! : p.cashNowFd;
  };
  for (const off of [-0.01, 0, 0.01]) {
    const s = setUp(o);
    const line = need(s);
    expect(line).toBe(cents(line));
    expect(line).toBeGreaterThan(1_000);
    setCash(s.w, s.c, cents(line + off));
    const p = planOf(s);
    expect(need(s)).toBe(line); // the figure doesn't move with the company's cash
    const says = finance ? p.loan!.ok : p.cashOk;
    expect([off, says]).toEqual([off, off >= 0]);
    if (finance) expect(p.loan!.why).toBe(says ? null : "short");
    const r = applyAction(s.w, s.c.id, { ...s.a, ...(finance ? { finance } : {}) } as Action);
    expect([off, r.ok]).toEqual([off, says]);
    if (!r.ok) expect(r.reason).toMatch(FOR_CASH);
    else expect(cash(s.w, s.c)).toBeGreaterThanOrEqual(0);
    s.w.ledger.assertBalanced();
  }
}

const ROWS: [string, Order][] = [];
for (const kind of KINDS)
  for (const depositFd of [null, 5_000.126])
    for (const value of [false, true])
      for (const taxed of [false, true]) {
        const levers = { ...(value ? VALUE : {}), ...(taxed ? TAXED : {}) };
        const at = kind === "a listing" ? [0.9, 1, 1.02, 1.3] : kind === "a person's dealership" ? [0.97, 1.2] : [1];
        for (const x of at)
          ROWS.push([`${kind}${at.length > 1 ? ` at ${x} times its worth` : ""}, ${depositFd === null ? "one more truck" : "for the leased one"}, ${taxed ? "every new truck taxed" : "the first new truck tax-free"}, a loan on ${value ? "its worth" : "its price"}`, { kind, levers, depositFd, markup: x, times: x }]);
      }

describe("the page's cash for a truck is the least the engine takes, to the cent", () => {
  it.each(ROWS)("%s", (_name, o) => {
    atTheLine(o, false);
    atTheLine(o, true);
  });

  it("and in 240 orders at prices, ages and deposits drawn from a fixed seed", () => {
    let x = 20_261_230;
    const rnd = (): number => (x = (x * 48_271) % 2_147_483_647) / 2_147_483_647;
    for (let i = 0; i < 240; i++) {
      const kind = KINDS[Math.floor(rnd() * KINDS.length)]!;
      const o: Order = {
        kind,
        levers: { ...(rnd() < 0.5 ? VALUE : {}), ...(rnd() < 0.5 ? TAXED : {}), "costs.newEquipmentTax.financed": rnd() < 0.7 },
        depositFd: rnd() < 0.5 ? null : rnd() * 9_000,
        markup: 0.95 + rnd() * 0.4,
        times: 0.7 + rnd(),
        odometer: Math.floor(120_000 + rnd() * 200_000),
      };
      atTheLine(o, rnd() < 0.6);
    }
  }, 240_000);

  it.each(["the game's dealer", "the dealer, delivered early", "the used lot", "a listing"] as const)("%s, with a fleet's discount and a staking lock's off the game's prices", (kind) => {
    const o: Order = { kind, levers: { "scaleDiscounts.enabled": true, "company.maxTrucks": 50, "token.fees.enabled": false, "token.staking.enabled": true, "token.staking.lockDiscounts.enabled": true }, depositFd: null, markup: 1, times: 1, trucks: 12, lockRate: 0.05 };
    const s = setUp(o);
    expect(scaleDiscount(s.w, s.c)).toBeGreaterThan(0.01);
    expect(peekDiscount(s.w, s.c, 1_000)).toBe(50);
    atTheLine(o, false);
    atTheLine(o, true);
  });

  it("a company with every loan its credit allows: no loan to take, and the cash the truck takes", () => {
    const s = setUp({ kind: "the game's dealer", levers: {}, depositFd: null, markup: 1, times: 1 });
    setCash(s.w, s.c, 900_000);
    for (let i = 0; i < 20 && planOf(s).loan!.ok; i++) expect(applyAction(s.w, s.c.id, { ...s.a, finance: true } as Action)).toEqual({ ok: true });
    expect(planOf(s).loan!.why).toBe("full");
    expect(applyAction(s.w, s.c.id, { ...s.a, finance: true } as Action).ok).toBe(false);
    setCash(s.w, s.c, 60_000);
    const x = shownTrucks(s.w, s.c, "van", false).find((t) => t.route === "new")!;
    const p = buyPlan(s.w, s.c, x.price, false, x.col, sourceParts(s.w, s.c.id, rigSource(s.w, s.c, "rig", x.spec.tier, "van"), "rig", x.spec.tier, "van"));
    expect(p.loan!.why).toBe("full");
    expect(leftOf(truckGoal(s.w, s.c, x, false))).toBe(cents(p.cashNowFd - 60_000));
  });

  it("the owner of a dealership takes its own stock free of charge, whatever its cash, and has nothing to borrow for", () => {
    const w = createWorld({ cfg: BASE, net, feeds: neutralFeeds, seed: 7 });
    const c = person(w, "Dealer");
    const b = dealership(w, 1.1, c);
    setCash(w, c, 0);
    const p = buyPlan(w, c, 0, false, NEW_TRUCK, stockParts(w, b, c.id, "rig", "workhorse", "van"), saleOf(w, { dealershipId: b.id }, "rig", "workhorse", "van"));
    expect([p.cashOk, p.cashNowFd, p.loan]).toEqual([true, 0, null]);
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, dealershipId: b.id })).toEqual({ ok: true });
  });
});

const cls = (e: MiniEl): string => e.getAttribute("class") ?? "";
const shutOf = (e: MiniEl): boolean => e.getAttribute("aria-disabled") !== null || e.hasAttribute("disabled");
/** One truck on the Dealer's floor drawn, its order button and its early one. */
async function drawn<T>(it: FloorItem, mode: PayMode | null, read: (root: MiniEl) => T): Promise<T> {
  let out!: T;
  await withMiniDom(async (root) => {
    paperCanvas();
    draw(root, h(BuyItem, { it, mode, onMode: () => undefined }));
    await settle();
    out = read(root);
  });
  return out;
}

describe("the Dealer's screen", () => {
  const was = S.game;
  afterEach(() => void (S.game = was));

  /** A player on a lease, with a listing over its worth and a person's dealership in town. */
  async function town(levers: Record<string, unknown>, shop: number | null): Promise<{ w: World; c: Company }> {
    const g = await TestGame.create(undefined, undefined, 41, applyLevers(BASE, levers));
    const c = g.join("Buyer Freight", "oo", "DAL")! as Company;
    c.delivered = 1;
    Object.assign(g.w.trucksByCompany.get(c.id)!.find((t) => t.lease === "npc")!, { depositFd: 6_000.12, depositDueFd: 15_000 });
    for (const l of g.w.listings) if (l.status === "open") l.status = "withdrawn"; // the Dealer lists eight, the cheapest for their worth first
    listed(g.w, 1.3);
    if (shop !== null) dealership(g.w, shop);
    S.game = g as never;
    return { w: g.w, c };
  }
  const items = (w: World, c: Company): FloorItem[] => [floorItems(w, c).lot.find((x) => x.eq === "van")!, floorItems(w, c).listing.find((x) => x.listing!.l.id === openListings(w).at(-1)!.id)!, floorItems(w, c).new.find((x) => x.tier === "workhorse" && x.eq === "van")!];

  it.each([
    ["the game's dealer", {}, null],
    ["a person's dealership", {}, 0.9],
    ["the game's dealer, a loan on the truck's worth", VALUE, null],
    ["a person's dealership, a loan on the truck's worth", { ...VALUE, ...TAXED }, 0.9],
  ] as const)("its order buttons open exactly at the least cash (new trucks from %s)", async (_name, levers, shop) => {
    const { w, c } = await town(levers, shop);
    for (const at of [0, 1, 2]) {
      for (const mode of ["cash", "loan"] as const) {
        const one = (): FloorItem => items(w, c)[at]!;
        const plan = (): BuyPlan => {
          const x = one().shown!;
          return truckNeed(w, c, x, buyRoom(w, c).onLease).plan;
        };
        const line = mode === "cash" ? plan().cashNowFd : plan().loanNowFd!;
        for (const off of [-0.01, 0]) {
          setCash(w, c, cents(line + off));
          const r = await drawn(one(), mode, (root) => {
            const b = all(root).find((e) => e.localName === "button" && /\bprimary\b/.test(cls(e)))!;
            S.confirm = null as never;
            if (!shutOf(b)) press(b);
            const costFd = (S.confirm as never as { costFd: number } | null)?.costFd ?? null;
            S.confirm = null as never;
            return { shut: shutOf(b), costFd };
          });
          expect([at, mode, off, r.shut]).toEqual([at, mode, off, off < 0]);
          if (off === 0) expect(r.costFd).toBeCloseTo(line, 2);
        }
      }
      // Money's "Your next truck" counts the same: nothing left to save exactly when the company can buy it.
      const x = items(w, c)[at]!.shown!;
      const need = truckNeed(w, c, x, true);
      setCash(w, c, cents(Math.min(need.plan.loanNowFd!, need.plan.cashNowFd) - 0.01));
      expect(leftOf(truckGoal(w, c, items(w, c)[at]!.shown!, true))).toBe(0.01);
      setCash(w, c, cents(cash(w, c) + 0.01));
      expect(leftOf(truckGoal(w, c, items(w, c)[at]!.shown!, true))).toBe(0);
    }
  });

  it("the early order opens at the price, its taxes and the fee after the lease deposit, and says why until then", async () => {
    const { w, c } = await town(TAXED, null);
    const rig = rigSource(w, c, "rig", "workhorse", "van");
    const a = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: true } as const;
    const line = buyPlan(w, c, rig.price, true, NEW_TRUCK, newPartsFor(w, c, a, rig.price), { earlyFd: earlyFee(w, c, rig.price, true) }).cashNowFd;
    for (const off of [-0.01, 0]) {
      setCash(w, c, cents(line + off));
      const r = await drawn(items(w, c)[2]!, "loan", (root) => {
        const b = all(root).find((e) => e.localName === "button" && e.textContent.startsWith("Order early"))!;
        S.confirm = null as never;
        if (!shutOf(b)) press(b);
        const ask = S.confirm as never as { costFd: number; does: string } | null;
        S.confirm = null as never;
        return { shut: shutOf(b), said: root.textContent.includes("You need"), ask: ask && { costFd: ask.costFd, does: ask.does } };
      });
      expect([r.shut, r.said]).toEqual([off < 0, off < 0]);
      if (r.ask) {
        expect(r.ask.costFd).toBeCloseTo(line, 2);
        expect(r.ask.does).toMatch(/The cost includes [\d,]+ FD in sales tax and [\d,]+ FD in new equipment tax\./);
      } else expect(off).toBe(-0.01);
    }
    expect(applyAction(w, c.id, { ...a, expedite: true })).toEqual({ ok: true });
    expect(cash(w, c)).toBeLessThan(0.01);
  });

  it("the loan's sheet says what the loan is written on where that is less than the price, and only there", async () => {
    const LINE = /The lender counts only ([\d,]+) FD of this price, because that's about what the truck is worth\. You pay the other ([\d,]+) FD in cash, on top of the down payment\./;
    const n = (s: string): number => Number(s.replace(/,/g, ""));
    for (const levers of [{}, VALUE]) {
      const { w, c } = await town(levers, null);
      const seen: boolean[] = [];
      for (const it of items(w, c)) {
        const m = LINE.exec(await drawn(it, "loan", (root) => root.textContent));
        seen.push(m !== null);
        if (!m) continue;
        const { l, t } = it.listing!;
        expect(Math.abs(n(m[1]!) - truckValue(w, t) * 1.02)).toBeLessThan(1.01);
        expect(n(m[1]!) + n(m[2]!)).toBe(Math.round(l.askFd));
      }
      expect(seen).toEqual([false, levers === VALUE, false]);
      // The breakdown of the loan's cash adds up to the figure it explains, the rest of the price its own row.
      const x = items(w, c)[1]!.shown!;
      const b = breakdown(w, c, "loan.cashNow", { fd: x.price, replacing: true, truck: x.col, sale: x.sale });
      const text = JSON.stringify(b);
      expect(text.includes("The rest of the price, in cash")).toBe(levers === VALUE);
      const need = truckNeed(w, c, x, true);
      expect(need.parts.some(([k]) => k === "The rest of the price, in cash")).toBe(levers === VALUE);
      expect(need.parts[0]![0]).toMatch(levers === VALUE ? /^Down payment \(\d+% of the part the lender counts\)$/ : /^Down payment \(\d+%\)$/);
      expect(need.parts.reduce((s, [, v]) => s + v, 0)).toBeCloseTo(need.grossFd, 1);
    }
  });

  /** A company with `trucks` of its own and room for more, at the Dealer. */
  function fleet(w: World, c: Company, trucks: number): void {
    c.yard = "large";
    const own = w.trucksByCompany.get(c.id)!;
    for (const t of own) t.lease = "owned";
    while (own.length < trucks) addTruck(w, c, "owned", "workhorse", "van");
  }
  const ROOMY = { "token.fees.enabled": false, "token.staking.enabled": true, "token.staking.lockDiscounts.enabled": true };

  it("the factory's last trucks are kept for first trucks: shut for a later one, open for a first, in their own words", async () => {
    const { w, c } = await town(ROOMY, null);
    setCash(w, c, 900_000);
    const held = w.starterReserve.workhorse;
    expect(Math.min(held, w.starterReserve.van)).toBeGreaterThan(0);
    w.supply.tractor.workhorse = held; // only the trucks set aside are left
    const row = (): FloorItem => floorItems(w, c).new.find((x) => x.tier === "workhorse" && x.eq === "van")!;
    const a = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;
    const rig = (): ReturnType<typeof rigSource> => rigSource(w, c, "rig", "workhorse", "van");
    expect(rigLeft(w, c, rig(), "rig", "workhorse", "van")).toBe(true);
    expect(row().block).toBeNull();
    w.supply.tractor.workhorse = held + 5;
    fleet(w, c, 2);
    w.supply.tractor.workhorse = w.starterReserve.workhorse;
    expect(rigLeft(w, c, rig(), "rig", "workhorse", "van")).toBe(false);
    expect(row().block).toBe("The trucks left this month are set aside for first-time buyers.");
    expect(applyAction(w, c.id, a).ok).toBe(false);
    const said = await drawn(row(), "cash", (root) => all(root).filter((e) => e.localName === "button" && shutOf(e)).map((e) => e.getAttribute("data-help-shut")));
    expect(said.some((s) => s?.includes("none left"))).toBe(false);
    w.supply.tractor.workhorse = 0;
    expect(row().block).toBe("The factory has none left this month.");
    w.supply.tractor.workhorse = w.starterReserve.workhorse + 1;
    expect(row().block).toBeNull();
    expect(applyAction(w, c.id, a)).toEqual({ ok: true });
  });

  it("a fleet's new truck comes from the seller cheaper for it, its discounts counted, while that one has it", async () => {
    const { w, c } = await town({ ...ROOMY, "assets.factory.npcPremium": 1 }, 0.995);
    const from = (): number => rigSource(w, c, "rig", "workhorse", "van").dealershipId;
    expect(from()).toBeGreaterThan(0);
    fleet(w, c, 14);
    expect(scaleDiscount(w, c)).toBeGreaterThan(0.005);
    expect(from()).toBe(0);
    w.supply.tractor.workhorse = 0;
    expect(from()).toBeGreaterThan(0);
  });

  it("the price's explanation names a fleet's discount and a lock's, and adds nothing for a company with neither", async () => {
    const { w, c } = await town(ROOMY, null);
    const said = async (): Promise<string> => {
      let out = "";
      await withMiniDom(async (root) => {
        paperCanvas();
        S.explain = { key: "dealer.price", ctx: {}, label: "Price", value: "1" } as never;
        draw(root, h(ExplainSheet, {}));
        await settle();
        out = all((globalThis as never as { document: { body: MiniEl } }).document.body).map((e) => (e.localName === "p" ? e.textContent : "")).join("|");
      });
      S.explain = null;
      return out;
    };
    const how = "It's the make's list price, times the dealer's monthly index, which follows the order backlog and stock.";
    expect(await said()).toContain(`|${how}|`);
    fleet(w, c, 14);
    const pct = `${Number((scaleDiscount(w, c) * 100).toFixed(2))}%`;
    expect(await said()).toContain(`|${how} The game's dealer takes ${pct} off a new truck for your fleet of 14 trucks.|`);
    c.locks = [{ id: 1, fd: 1_000, months: 12, startDay: 0, endDay: 400, rate: 0.05, budgetFd: 1_000_000, usedFd: 0, roll: false }];
    expect(await said()).toContain("fleet of 14 trucks. Your staking lock takes up to 5% more off at the game's dealer and its used lot.|");
  });

  it("just short, what the company has reads under what the truck takes, on the note, the button and the goal", async () => {
    const { w, c } = await town({}, null);
    const n = (s: string): number => Number(s.replace(/,/g, ""));
    for (const at of [0, 1, 2])
      for (const mode of ["cash", "loan"] as const) {
        const one = (): FloorItem => items(w, c)[at]!;
        const plan = truckNeed(w, c, one().shown!, true).plan;
        setCash(w, c, cents((mode === "cash" ? plan.cashNowFd : plan.loanNowFd!) - 0.01));
        const text = await drawn(one(), mode, (root) => root.textContent);
        const m = mode === "cash" ? /You have ([\d,]+) FD\. You need ([\d,]+) FD/.exec(text)! : /A loan takes ([\d,]+) FD now.*?You have ([\d,]+) FD/.exec(text)!;
        const [have, need] = mode === "cash" ? [n(m[1]!), n(m[2]!)] : [n(m[2]!), n(m[1]!)];
        expect(need).toBeGreaterThan(have);
        expect(have).toBeLessThanOrEqual(cash(w, c));
        if (mode === "loan") expect(text.split(m[1]!).length).toBeGreaterThan(3); // the button, the note and the sheet say one figure
        const g = truckGoal(w, c, one().shown!, true);
        if (leftOf(g) <= 0) continue;
        const [has, of] = ofGoal(g, true).map(n);
        expect(toGoOf(g)).toBe(of! - has!);
        expect(toGoOf(g)).toBeGreaterThanOrEqual(1);
      }
  });

  it("with every loan its credit allows, a truck's sheet opens on the cash side", async () => {
    const { w, c } = await town(ROOMY, null);
    fleet(w, c, 1);
    setCash(w, c, 900_000);
    const a = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false, finance: true } as const;
    for (let i = 0; i < 4 && applyAction(w, c.id, a).ok; i++);
    setCash(w, c, 20_000);
    const it = items(w, c)[2]!;
    expect(truckNeed(w, c, it.shown!, false).plan.loan!.why).toBe("full");
    const side = await drawn(it, null, (root) => all(root).filter((e) => e.localName === "button" && /\bon\b/.test(cls(e))).map((e) => e.textContent));
    expect([...new Set(side)]).toEqual(["Cash"]); // the rig's switch, and the tractor alone's under it
  });

  it("Money's goal counts the trucks on order, and no trailer, toward the trucks a yard holds", async () => {
    const { w, c } = await town(ROOMY, null);
    fleet(w, c, 4);
    c.yard = "none"; // room for five
    setCash(w, c, 900_000);
    expect(nextGoal(w, c, null).goal!.kind).toBe("truck");
    expect(applyAction(w, c.id, { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false })).toEqual({ ok: true });
    expect(nextGoal(w, c, null).goal!.kind).toBe("yard");
    w.orders.at(-1)!.kind = "trailer";
    expect(nextGoal(w, c, null).goal!.kind).toBe("truck");
  });

  it("a truck on order in the lease's place shuts a second one, and a trailer on order takes no truck's place", async () => {
    const { w, c } = await town({}, null);
    setCash(w, c, 900_000);
    const before = fleetCaps(w, c).running;
    expect(buyRoom(w, c).capWhy).toBeNull();
    const a = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: true } as const;
    expect(applyAction(w, c.id, a)).toEqual({ ok: true });
    expect(applyAction(w, c.id, a).ok).toBe(false);
    expect(fleetCaps(w, c).running).toBe(before + 1);
    w.orders.push({ ...w.orders.at(-1)!, id: 9_999, kind: "trailer", replaceNpcLease: false });
    expect(fleetCaps(w, c).running).toBe(before + 1);
    expect(buyRoom(w, c).capWhy).toBe("The truck that replaces your lease is already on order.");
  });
});
