import "./seed.js";
import { Fragment, h, type ComponentChild } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { addTruck, applyAction, companyAccount, dayOf, feeCloseNow, feeTruckLimit, feeTruckRefusal, listTruck, lotListings, type Company, type Listing, type Truck } from "@lanes/engine";
import { LOT } from "../src/copy-lot.js";
import { DEALER } from "../src/copy.js";
import { fdFull } from "../src/format.js";
import { GAME_CONFIG, joinCompany, TestGame } from "../src/game.js";
import { helpLine } from "../src/helplines.js";
import { feeLimit, feeLimitWhy, LOT_VIEW, lotRows, noteLot } from "../src/lotview.js";
import { feed, S } from "../src/state.js";
import { closeFees, feesPageOpen } from "../src/ui/FeeNotice.js";
import { BackRow } from "../src/ui/Back.js";
import { Dealer } from "../src/ui/panels/Dealer.js";
import { buyRoom, floorItems, LotBar } from "../src/ui/panels/Showroom.js";
import { backs, byKey, faults, guardScreens, type Screen } from "./helpguard.js";
import { all, draw, type MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";

/**
 * Fees, part C: the used lot's falling prices (each listing's kind, the ask now, the next drop and the floor, the two
 * orders), the truck limit until a company files its authority (every buy and lease control it shuts says why and opens
 * the way to filing), the feed's one line a day when trucks taken back for unpaid fees reach the lot, and nothing of it
 * with the fees off. One practice world with the fees on, a fleet start at Dallas with a third truck, and four sellers.
 */

const ON = applyLevers(GAME_CONFIG, { "token.fees.enabled": true, "token.exchange.allowance.enabled": true, "token.circular.teamToReserve": true });

type G = Awaited<ReturnType<typeof TestGame.create>>;
let g: G;
let me: Company;
const listed: Record<"owner" | "fireSale" | "feeClosure" | "repossession" | "last", Listing> = {} as never;
const was = { game: S.game, tab: S.tab };

/** A seller with two owned, idle trucks of its own at Dallas. */
const seller = (name: string): { c: Company; trucks: Truck[] } => {
  const c = joinCompany(g.w, name.toLowerCase().replace(/\W/g, ""), name, "DAL", "fleet")!;
  return { c, trucks: [...g.w.trucksByCompany.get(c.id)!] };
};
const list = (by: number, t: Truck, ask: number, floor: number, step: number): Listing => {
  const l = listTruck(g.w, by, t, ask, floor, step);
  if (typeof l === "string") throw new Error(l);
  return l;
};
/** A company closed for unpaid fees now, through the engine's own rule (feeCloseNow): revoked, its liquidation started. */
const closeForFees = (c: Company): void => {
  const why = feeCloseNow(g.w, c);
  if (why) throw new Error(why);
};
/** Runs `body` with the fees switched off in this world's own config, then on again. */
const feesOff = async (body: () => Promise<void>): Promise<void> => {
  (g.w.cfg.token.fees as { enabled: boolean }).enabled = false;
  try {
    await body();
  } finally {
    (g.w.cfg.token.fees as { enabled: boolean }).enabled = true;
  }
};
const underMore = (screen: ComponentChild): ComponentChild => h(Fragment, null, h(BackRow, { to: "More", onBack: () => undefined }), screen);
const textOf = (root: MiniEl): string => all(root).map((e) => e.textContent).join(" ");

beforeAll(async () => {
  g = await TestGame.create(undefined, undefined, 41, ON);
  me = g.join("Mesa Lantern Freight", "fleet", "DAL")!;
  g.w.ledger.post(g.w.t, "faucet:test", companyAccount(me.id), 400_000, "test");
  addTruck(g.w, me, "owned", "workhorse", "flatbed", false, { odometer: 90_000, milesSinceRebuild: 10_000, builtDay: -200 });
  me.delivered = 1; // past its first load, so every tab opens (tutorial.ts)
  S.game = g as never;
  const a = seller("Copper Ridge Haulage");
  const b = seller("Blue Heron Lines");
  const d = seller("Juniper Flat Freight");
  listed.owner = list(a.c.id, a.trucks[0]!, 60_000, 40_000, 5_000);
  listed.last = list(a.c.id, a.trucks[1]!, 41_000, 40_000, 5_000);
  listed.fireSale = list(b.c.id, b.trucks[0]!, 52_000, 20_000, 8_000);
  b.c.liquidatingSince = dayOf(g.w.t, g.w.cfg);
  listed.repossession = list(0, b.trucks[1]!, 45_000, 25_000, 4_000);
  listed.feeClosure = list(d.c.id, d.trucks[0]!, 38_000, 15_000, 6_000);
  closeForFees(d.c);
}, 180_000);
afterAll(() => {
  S.game = was.game;
  S.tab = was.tab;
  LOT_VIEW.sort = "price";
});

describe("the lot's falling prices", () => {
  it("each listing's kind, ask, next drop and floor, from the engine's lot", () => {
    const rows = lotRows(g.w, me, "price");
    const of = (l: Listing) => rows.find((r) => r.listingId === l.id)!;
    expect(of(listed.owner).kind).toBe("owner");
    expect(of(listed.fireSale).kind).toBe("fireSale");
    expect(of(listed.repossession).kind).toBe("repossession");
    expect(of(listed.feeClosure).kind).toBe("feeClosure");
    expect(of(listed.owner)).toMatchObject({ askFd: 60_000, floorFd: 40_000, nextAskFd: 55_000, startAskFd: 60_000 });
    // The engine marks a truck taken back for unpaid fees (LotListing.feeClosure); the page doesn't work it out.
    expect(lotListings(g.w).find((l) => l.listingId === listed.feeClosure.id)?.feeClosure).toBe(true);
    // One more step would go under its floor: it leaves the lot that day.
    expect(of(listed.last).nextAskFd).toBeNull();
    const today = dayOf(g.w.t, g.w.cfg);
    for (const r of rows) {
      expect((r.dropDay + 1) % 7).toBe(0);
      expect(r.days).toBe(r.dropDay - today);
    }
    // Its own trucks never show to a seller.
    expect(rows.some((r) => r.truck.companyId === me.id)).toBe(false);
  });

  it("sorts by the ask, or by the next drop: leaving first, then the cheapest after the drop", () => {
    const price = lotRows(g.w, me, "price").map((r) => r.askFd);
    expect(price).toEqual([...price].sort((a, b) => a - b));
    const drop = lotRows(g.w, me, "drop");
    expect(drop[0]!.listingId).toBe(listed.last.id);
    const after = drop.slice(1).map((r) => r.nextAskFd!);
    expect(after).toEqual([...after].sort((a, b) => a - b));
  });

  it("the Listed floor shows each listing's card, its kind in plain words, and the first taker winning", async () => {
    await withMiniDom(async (root) => {
      paperCanvas();
      draw(root, underMore(h(Dealer, null)));
      press(byKey(root, "dealer.floor.listing"));
      await settle();
      const text = textOf(root);
      expect(text).toContain(LOT.nerve);
      expect(text).toContain(LOT.firstTaker);
      expect(text).toContain(LOT.askNow);
      expect(byKey(root, "lot.sortPrice")).toBeTruthy();
      // Sorted by the next drop, the one leaving the lot leads, and its card says the day it goes.
      press(byKey(root, "lot.sortDrop"));
      await settle();
      expect(LOT_VIEW.sort).toBe("drop");
      expect(floorItems(g.w, me).listing[0]!.lot!.listingId).toBe(listed.last.id);
      press(byKey(root, "dealer.thumb"));
      await settle();
      expect(textOf(root)).toContain(LOT.leaves);
      expect(textOf(root)).toContain(LOT.kind.owner);
      press(byKey(root, "lot.sortPrice"));
      await settle();
      expect(faults(root)).toEqual([]);
    });
  });
});

describe("the truck limit until authority is filed", () => {
  it("three trucks and no authority: every buy and lease control is shut, says why and opens the way to filing", async () => {
    const lim = feeLimit(g.w, me)!;
    expect(lim).toEqual({ limit: g.w.cfg.token.fees.includedTrucks, running: 3 });
    const why = feeLimitWhy(g.w, me)!;
    expect(why).toBe(LOT.limitShut(3, 3));
    // The page shuts what the engine refuses: its own refusal stands behind the words.
    expect(feeTruckRefusal(g.w, me)).toContain("until you file your authority");
    const room = buyRoom(g.w, me);
    expect(room.capWhy).toBe(why);
    expect(room.leaseFeeWhy).toBe(why);
    const items = floorItems(g.w, me);
    // Every truck on the lot, the listings and the new floor; a floor with none left keeps its own words.
    for (const f of ["lot", "listing", "new"] as const) for (const it of items[f]) if (it.block !== DEALER.whySupply && it.block !== DEALER.whyLotEmpty) expect(it.block, it.id).toBe(why);
    await withMiniDom(async (root) => {
      paperCanvas();
      draw(root, underMore(h(Dealer, null)));
      for (const f of ["dealer.floor.lot", "dealer.floor.listing", "dealer.floor.new", "dealer.floor.lease"]) {
        const floor = byKey(root, f);
        if (!floor) continue;
        press(floor);
        await settle();
        const shut = all(root).filter((e) => e.getAttribute("data-help-shut") === why);
        expect(shut.length, f).toBeGreaterThan(0);
        for (const b of shut) expect(b.hasAttribute("disabled") || b.getAttribute("aria-disabled") === "true", f).toBe(true);
        const door = byKey(root, "lot.fileDoor");
        expect(door, f).toBeTruthy();
        expect(helpLine("lot.fileDoor", door.getAttribute("data-help-arg")!)).toContain("3-truck limit");
        expect(faults(root)).toEqual([]);
      }
      S.tab = "fleet";
      press(byKey(root, "lot.fileDoor"));
      expect(S.tab).toBe("money");
      expect(feesPageOpen(), "the door opens the Fees page, where filing is").toBe(true);
      closeFees();
    });
  });

  it("a truck bought to replace the lessor's adds none, so the limit doesn't shut it", () => {
    const t = g.w.trucksByCompany.get(me.id)![2]!;
    const was = t.lease;
    t.lease = "npc";
    try {
      expect(buyRoom(g.w, me).feeWhy).toBeNull();
      expect(buyRoom(g.w, me).leaseFeeWhy).not.toBeNull();
    } finally {
      t.lease = was;
    }
  });

  it("filed: the limit lifts and nothing of it is drawn", async () => {
    const r = applyAction(g.w, me.id, { type: "pay_fee", in: "fd", file: true });
    expect(r.ok, r.ok ? "" : r.reason).toBe(true);
    expect(feeTruckLimit(g.w, me)).toBe(Infinity);
    expect(feeLimit(g.w, me)).toBeNull();
    expect(buyRoom(g.w, me).feeWhy).toBeNull();
    await withMiniDom(async (root) => {
      paperCanvas();
      draw(root, underMore(h(Dealer, null)));
      expect(byKey(root, "lot.fileDoor")).toBeUndefined();
    });
    g.w.fees!.co[me.id]!.auth = false;
  });
});

describe("the feed when trucks taken back for unpaid fees reach the lot", () => {
  it("one line a listing, at most one a game day with its count, none for what was there at the first look", () => {
    const lines = () => feed(g).ticker.filter((x) => x.key?.startsWith("lotfee:"));
    noteLot(g);
    expect(lines()).toEqual([]);
    const e = seller("Saltgrass Carriers");
    closeForFees(e.c);
    const one = list(e.c.id, e.trucks[0]!, 30_000, 12_000, 3_000);
    g.w.t += 60;
    noteLot(g);
    expect(lines().length).toBe(1);
    expect(lines()[0]!.text).toBe(LOT.feedOne("Workhorse + Dry van", fdFull(one.askFd), fdFull(one.floorFd)));
    // The same hour again says nothing more.
    noteLot(g);
    expect(lines().length).toBe(1);
    list(e.c.id, e.trucks[1]!, 28_000, 12_000, 3_000);
    g.w.t += 60;
    noteLot(g);
    expect(lines().length).toBe(1);
    expect(lines()[0]!.text).toBe(LOT.feedMany(2, fdFull(28_000)));
    // A truck of another kind says nothing.
    const f = seller("Tamarack Road Co");
    list(f.c.id, f.trucks[0]!, 30_000, 12_000, 3_000);
    g.w.t += 60;
    noteLot(g);
    expect(lines().length).toBe(1);
  });
});

describe("with the fees off", () => {
  it("draws nothing: no lot cards, no sort, no limit, no feed line", async () => {
    await feesOff(async () => {
      expect(lotRows(g.w, me)).toEqual([]);
      expect(feeLimit(g.w, me)).toBeNull();
      expect(feeLimitWhy(g.w, me)).toBeNull();
      expect(buyRoom(g.w, me).feeWhy).toBeNull();
      expect(floorItems(g.w, me).listing.every((x) => x.lot === undefined)).toBe(true);
      await withMiniDom(async (root) => {
        paperCanvas();
        draw(root, h(LotBar, { onSort: () => undefined }));
        expect(root.childNodes.length).toBe(0);
        draw(root, underMore(h(Dealer, null)));
        press(byKey(root, "dealer.floor.listing"));
        await settle();
        expect(all(root).map((e) => e.getAttribute("class") ?? "").filter((x) => x.split(" ").some((k) => k.startsWith("lot")))).toEqual([]);
        expect(byKey(root, "lot.fileDoor")).toBeUndefined();
      });
      const before = feed(g).ticker.length;
      const e = seller("Windrow Transport");
      // With the fees off the engine closes no one for them: a wound-up seller's fire sale stands in.
      expect(feeCloseNow(g.w, e.c)).toBe("there are no fees");
      e.c.liquidatingSince = dayOf(g.w.t, g.w.cfg);
      list(e.c.id, e.trucks[0]!, 30_000, 12_000, 3_000);
      g.w.t += 60;
      noteLot(g);
      expect(feed(g).ticker.length).toBe(before);
    });
  });
});

/** The guard (helpguard.ts) on the Dealer with the fees on: the Listed floor's cards and sort, and the shut controls' way to filing. */
const SCREENS: Screen[] = [
  {
    name: "Dealer with the fees on: the lot's listings, the sort, and the truck limit's way to filing",
    show: async (root) => {
      paperCanvas();
      draw(root, underMore(h(Dealer, null)));
      press(byKey(root, "dealer.floor.listing"));
      await settle();
      expect(byKey(root, "lot.sortDrop")).toBeTruthy();
      expect(byKey(root, "lot.fileDoor")).toBeTruthy();
      expect(backs(root).length).toBe(1);
    },
    back: "back",
    note: "market",
  },
];
describe("help lines: the lot with the fees on", () => guardScreens(SCREENS, []));
