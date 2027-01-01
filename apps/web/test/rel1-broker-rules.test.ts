import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, LEVERS_BEFORE_2026_12_30, type EconomyConfig } from "@lanes/config";
import { companyAccount, dayOf, fallOffFdNow, fallOffShareOf, mayTender, trucksInReach, vettingBlock, type Company, type Load, type Truck, type World } from "@lanes/engine";
import { blockReason, clearsNearSource, vetWall } from "../src/board.js";
import { deskResults, deskWalk, fallOffOf, vetShutsAll } from "../src/brokerdesk.js";
import { cleanLoads, countWord, fallOffHow, fallOffSaid, fallOffVaries, newCarrier, orLoads, ownReason, passedOnLoads, reachSaid, tenderReach } from "../src/brokerrules.js";
import { ANSWER, BROKERAGE, WALL } from "../src/copy.js";
import { DESK } from "../src/copy-broker.js";
import { FEES } from "../src/copy-fees.js";
import { GOALS } from "../src/copy-goals.js";
import { PENDING } from "../src/copy-pending.js";
import { WINDOWS } from "../src/copy-windows.js";
import { closeVetDays } from "../src/feeview.js";
import { fd, shortDate } from "../src/format.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { nextDoor } from "../src/neargoals.js";
import { COURSES } from "../src/school/catalog.js";
import { MAX_WORDS, type Ctx, type Words } from "../src/school/kit.js";
import { S } from "../src/state.js";
import { Book, BrokerageTab, Carriers } from "../src/ui/panels/Brokerage.js";
import { glossary } from "../src/wiki/glossary.js";
import { buildWiki } from "../src/wiki/site.js";
import { all, draw, withMiniDom } from "./minidom.js";

/**
 * The three rules around brokered freight that the live levers have on since 2026-12-30, in the page's words
 * (src/brokerrules.ts): a carrier passes standard vetting on three clean loads, a lost load costs its broker the pickup
 * city's share of the charge, and shippers offer a player's brokerage only what a truck near could take. Every figure a
 * line says is the engine's or the config's own; with the rules off each line is as it was.
 */
const ON = GAME_CONFIG;
const OFF: EconomyConfig = applyLevers(GAME_CONFIG, LEVERS_BEFORE_2026_12_30);
const strip = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/ ([.,;)])/g, "$1");
const wikis = new Map<EconomyConfig, ReturnType<typeof buildWiki>>();
const wiki = (cfg: EconomyConfig, id: string): string => {
  if (!wikis.has(cfg)) wikis.set(cfg, buildWiki(cfg));
  const page = wikis.get(cfg)!.pages.find((p) => p.article.id === id);
  if (!page) throw new Error(`no wiki article ${id}`);
  return strip(page.html);
};
const guide = (cfg: EconomyConfig, id: string): string => strip(guidePages(cfg).find((g) => g.id === id)!.html);

describe("the rules' figures in words", () => {
  it("are the config's own, and nothing with the rules off", () => {
    expect([cleanLoads(ON), fallOffVaries(ON), tenderReach(ON)]).toEqual([3, true, ON.brokerage.tenderReach]);
    expect([cleanLoads(OFF), fallOffVaries(OFF), tenderReach(OFF)]).toEqual([0, false, null]);
    expect(orLoads(ON, "you")).toBe(", or you've delivered three loads and haven't released or missed one");
    expect(fallOffSaid(ON)).toBe("up to 7%");
    expect(fallOffHow(ON)).toContain("it's about 3.5%, and it's never less than 1%.");
    expect(reachSaid(ON)).toContain(`within ${ON.brokerage.tenderReach!.miles} miles of the pickup`);
    expect([orLoads(OFF), fallOffSaid(OFF), fallOffHow(OFF), reachSaid(OFF)]).toEqual(["", "7%", "", ""]);
    const other = applyLevers(ON, { "fraud.vetting.standard.orCleanLoads": 5, "brokerRisk.fallOffShare": 0.1, "brokerage.tenderReach.miles": 90, "brokerage.fallOffByCity.floorShare": 0.02 });
    expect([orLoads(other), fallOffSaid(other)]).toEqual([", or it has delivered five loads and hasn't released or missed one", "up to 10%"]);
    expect(fallOffHow(other)).toMatch(/about 5%, and it's never less than 2%/);
    expect(reachSaid(other)).toContain("within 90 miles");
  });
});

describe("a world on the live levers", () => {
  let g: TestGame;
  let w: World;
  let c: Company;
  let b: Company;
  let truck: Truck;
  const saved = S.game;
  /** What the ledger took for each lost load of the brokerage's, by load. */
  const paid = new Map<number, number>();
  const seen = { moved: 0, held: 0 };

  beforeAll(async () => {
    g = await TestGame.create(undefined, undefined, 30_12, ON);
    w = g.w;
    c = g.join("Clean Loads Freight", "fleet", "DAL")!;
    truck = w.trucksByCompany.get(c.id)![0]!;
    if (w.ladder) w.ladder.brokerage = dayOf(w.t, w.cfg);
    w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 200_000, "test");
    const capital = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 40_000;
    expect(g.act({ type: "form_brokerage", name: "Clean Loads Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
    b = g.brokerage!;
    b.vetting = 0;
    b.orders = [{ kind: "broker", marginPct: 0.12, maxOpenLoads: 40 }] as Company["orders"];
    const post = w.ledger.post.bind(w.ledger);
    w.ledger.post = (t, from, to, amount, ref, mode) => {
      if (to === "sink:broker_falloff" && from === companyAccount(b.id)) paid.set(Number(ref.slice(5)), amount);
      return post(t, from, to, amount, ref, mode);
    };
    for (let i = 0; i < 24 * 12; i++) {
      const before = new Set(w.loads.keys());
      g.stepHour();
      for (const l of w.loads.values()) {
        if (l.brokerId !== b.id) continue;
        if (!before.has(l.id)) seen.held++;
        if (l.status === "open" && fallOffShareOf(w, l, false) < w.cfg.brokerRisk.fallOffShare - 0.001) seen.moved++;
      }
    }
    S.game = g as never;
  }, 600_000);
  afterAll(() => {
    S.game = saved;
  });

  it("the desk's charge for a load is the engine's, below the whole 7% where the city's freight goes unhauled, and a lost load's result is what the ledger took", () => {
    expect(seen.held).toBeGreaterThan(5);
    expect(seen.moved).toBeGreaterThan(0);
    for (const l of w.loads.values()) if (l.brokerId === b.id && l.status === "open") expect(fallOffOf(w, l)).toBe(fallOffFdNow(w, l));
    const lost = deskResults(w, b).filter((r) => r.kind === "lost");
    expect(lost.length).toBeGreaterThan(0);
    for (const r of lost) expect(-r.fd).toBeCloseTo(paid.get(r.loadId)!, 2); // the books keep cents
  });

  it("the brokerage's screens say what the rules do", async () => {
    g.inView = "brokerage";
    const reach = w.cfg.brokerage.tenderReach!.miles;
    const was = new Map(w.companies.map((x) => [x.id, [x.delivered, x.failed, x.authority.since] as const]));
    try {
      b.vetting = 1;
      await withMiniDom((root) => {
        draw(root, h(Carriers, null));
        const text = root.textContent!;
        expect(text).toContain("30 days of authority, or three loads delivered, with none released or missed");
        expect(text).toContain(DESK.vetOffers(reach));
      });
      // Nobody has three clean loads: Standard says so, and that no loads will come.
      for (const x of w.companies) Object.assign(x, { delivered: 2 }), (x.authority.since = dayOf(w.t, w.cfg));
      expect(vetShutsAll(w, 1)).toBe(true);
      await withMiniDom((root) => {
        draw(root, h(Carriers, null));
        expect(root.textContent).toContain(DESK.vetShutTier("Standard", true));
      });
      const other = w.companies.find((x) => x.role === "carrier" && x.id !== c.id && x.authority.status === "active" && x.liquidatingSince === null && x.retiredDay === undefined && vettingBlock(w, Object.assign({}, x, { delivered: 3, failed: 0 }), { vet: 1 } as Load) === null)!;
      Object.assign(other, { delivered: 3, failed: 0 });
      expect(vetShutsAll(w, 1)).toBe(false);
      other.failed = 1;
      expect(vetShutsAll(w, 1)).toBe(true);
    } finally {
      b.vetting = 0;
      for (const x of w.companies) {
        const [delivered, failed, since] = was.get(x.id)!;
        x.delivered = delivered;
        if (failed === undefined) delete x.failed;
        else x.failed = failed;
        x.authority.since = since;
      }
      g.inView = "carrier";
    }
    expect(DESK.vetShutTier("Standard", true)).toBe("No carrier here passes Standard vetting yet. Until one does, shippers won't offer you any loads. Open lets anyone haul.");
    expect(DESK.vetShutTier("Strict")).toBe("No carrier here passes Strict vetting yet. Loads vetted this way will wait. Open lets anyone haul.");
  });

  it("the line on who shippers offer to holds: with a truck in reach they may, with none they don't", () => {
    const l = [...w.loads.values()].find((x) => x.status === "open" && x.brokerId === null && trucksInReach(w, 0, x) > 0)!;
    expect(trucksInReach(w, 2, l)).toBe(0); // nobody has ninety days yet
    b.vetting = 2;
    expect(mayTender(w, b, l)).toBe(false);
    b.vetting = 0;
    for (const x of [...w.loads.values()]) if (x.brokerId === b.id && x.status === "open") w.loads.delete(x.id);
    expect(mayTender(w, b, l)).toBe([...w.loads.values()].every((x) => x.status !== "open" || x.brokerId === null || !w.companies[x.brokerId - 1]!.human));
  });

  it("a new carrier's wall, its next door and the engine's answer agree, load by load", () => {
    const k = w.cfg.fraud.vetting.standard;
    const l = { ...[...w.loads.values()].find((x) => x.status === "open" && x.brokerId === null)!, vet: 1, releasedBy: undefined } as unknown as Load;
    const keep = [c.delivered, c.failed, c.authority.since] as const;
    c.authority.since = dayOf(w.t, w.cfg) - 5;
    const date = shortDate(c.authority.since + k.minAuthorityDays);
    try {
      const at = (delivered: number, failed: number) => {
        c.delivered = delivered;
        c.failed = failed;
        const block = vettingBlock(w, c, l);
        expect(passedOnLoads(w.cfg, c)).toBe(block === null);
        expect(vetWall(w, c, l)).toBe(block === null ? null : "standard");
        return { block, chip: blockReason(w, c, truck, l), door: nextDoor(w, c)!.line, nc: newCarrier(w.cfg, c)! };
      };
      const none = at(0, 0);
      expect(none.chip).toBe("Its shipper wants three loads delivered, or 30 days in business. You've delivered none so far.");
      expect(none.door).toBe(`Hot loads, and players who vet their freight, open to you after three deliveries (you have 0). If you release or miss a load, you'll have to wait until ${date}, when you reach 30 days in business.`);
      expect(at(2, 0).chip).toBe("Its shipper wants three loads delivered, or 30 days in business. You've delivered 2.");
      const missed = at(3, 1);
      expect(missed.chip).toBe(`Its shipper wants 30 days in business, because you've released or missed a load. You'll have them on ${date}.`);
      expect(missed.door).toContain("Deliveries won't open them sooner");
      expect(ownReason(missed.block!)).toBe("authority under 30 days old, and a load on your record that you released or missed");
      const through = at(3, 0);
      expect(through.block).toBeNull();
      expect(through.door).toMatch(/strictly/);
    } finally {
      c.delivered = keep[0];
      if (keep[1] === undefined) delete c.failed;
      else c.failed = keep[1];
      c.authority.since = keep[2];
    }
    expect(closeVetDays(w)).toEqual({ newDays: 30, revokedDays: w.cfg.fraud.vetting.strict.revokedLookbackDays, loads: 3 });
    expect(FEES.stepBack(15, 3, 365, closeVetDays(w))).toContain("for its first 30 game days back, or until it has delivered three loads and hasn't released or missed one.");
  });

  it("an open load in the Book, posted too low for the shipper to raise its pay: the pay stays, and the charge is said as today's; the wiki says where each load's figure is", async () => {
    const l = [...w.loads.values()].find((x) => x.status === "open" && x.brokerId === null && x.shipperId === null && !x.contractId && x.latestPickupT !== undefined && x.latestPickupT > w.t)!;
    const was = { ...l };
    Object.assign(l, { brokerId: b.id, hot: 0, hold: undefined, bookNow: l.shipperRate * 0.3, ceiling: l.shipperRate * 0.3 });
    g.inView = "brokerage";
    try {
      await withMiniDom((root) => {
        draw(root, h(Book, null));
        const at = all(root).find((e) => e.getAttribute("data-load") === String(l.id))!;
        const ahead = deskWalk(w, l)!; // brokerage.tenderWalk: Book now is at the ceiling, and the ceiling is under the line for a raise
        expect([ahead.raises, ahead.climbs]).toEqual([false, false]);
        expect(at.textContent).toContain(DESK.staysWalk(l.ceiling.toFixed(2), false, false, false, fd(fallOffFdNow(w, l)), true));
        expect(at.textContent).toContain("Book now is as high as it goes, and the shipper won't raise its pay on this load.");
      });
      // Posted at more than trucks ask, it shows no figure; offered, it has it under Fees and terms.
      l.ceiling = clearsNearSource(w, l).rate + 1;
      const shown = async (): Promise<string> => {
        let text = "";
        await withMiniDom((root) => {
          draw(root, h(Book, null));
          text = all(root).find((e) => e.getAttribute("data-load") === String(l.id))!.textContent!;
        });
        return text;
      };
      expect(await shown()).not.toMatch(/costs you/);
      Object.assign(l, { hold: { brokerId: b.id, until: w.t + 600, declinable: true, marginPct: 0.12 } });
      const offered = await shown();
      expect(offered.slice(offered.indexOf(DESK.details))).toContain(DESK.fallOff(fd(fallOffFdNow(w, l)), true));
      expect(wiki(ON, "your-brokerage")).toContain(`In the Book, a load you're offered shows today's figure under ${DESK.details}. A load you've posted shows it when it pays less than trucks are asking.`);
      await withMiniDom((root) => {
        draw(root, h(BrokerageTab, null));
        expect(root.textContent).not.toContain("costs you 7%");
      });
    } finally {
      g.inView = "carrier";
      Object.assign(l, was);
    }
  });
});

describe("the words, each way", () => {
  it("the walls and the lines by the load, whole sentences either way", () => {
    const nc = { need: 3, have: 1, missed: false } as const;
    const bad = { need: 3, have: 4, missed: true } as const;
    expect(ANSWER.bookVettingStd(30, 4, "shipper", nc)).toBe("This load's shipper wants three loads delivered, or 30 days in business. You have 1 load and 4 days.");
    expect(ANSWER.bookVettingStd(30, 4, "broker", bad)).toBe("This load's broker wants 30 days in business, because you've released or missed a load. You have 4.");
    expect(ANSWER.bookVettingStd(30, 4)).toBe("This load's broker wants 30 days in business. You have 4.");
    expect(WALL.vettingStandard(30, "Feb 10", "broker", nc)).toBe("Its broker wants three loads delivered, or 30 days in business. You've delivered 1.");
    expect(PENDING.stuckVet(1, "Dallas", 1, "standard", 30, 25, 3, 0, "Feb 10", true, nc)).toBe("Truck 1 is idle at Dallas. 1 load near here vets its carrier. You need three loads delivered, and you have 1. Or you can wait: you reach 30 days in business on Feb 10.");
    expect(PENDING.stuckVet(1, "Dallas", 1, "standard", 30, 25, 3, 0, "Feb 10", true, bad)).toBe("Truck 1 is idle at Dallas. 1 load near here vets its carrier. You need 30 days in business, and you reach that on Feb 10. Delivering loads won't get you in sooner, because you've released or missed one.");
    expect(GOALS.doorStandard("Feb 1", 30, false, nc)).toMatch(/^Brokers that vet open to you after three deliveries \(you have 1\)/);
    expect(BROKERAGE.vettingLines(30, 90, 25)[1]).toBe("30 days of authority");
    expect(DESK.stays("71")).toBe("The pay won't go up. If no truck takes it in time, it costs you 71 FD.");
    expect(DESK.stays("71", true)).toBe("The pay won't go up. If no truck takes it in time, it costs you about 71 FD.");
    expect(WINDOWS.brokerageClosing("Dallas", "Tulsa", "14:00", "71", true)).toContain("you pay a fall-off charge of about 71 FD.");
    expect(WINDOWS.brokerageClosing("Dallas", "Tulsa", "14:00", "71")).toContain("you pay a 71 FD fall-off charge.");
  });

  it("the wiki, the Guide and the glossary say the rules with them on, and not with them off", () => {
    const three = `${countWord(cleanLoads(ON))} loads`;
    for (const id of ["vetting", "your-brokerage", "load-board", "brokers", "reviews-and-ratings", "when-a-fee-goes-unpaid", "authority-insurance-tax", "first-week", "hot-loads-and-teams"]) {
      expect(wiki(ON, id), id).toContain(`delivered ${three}`);
      expect(wiki(OFF, id), id).not.toContain(`delivered ${three}`);
    }
    for (const id of ["your-brokerage", "delivery-windows"]) {
      expect(wiki(ON, id), id).toContain("fall-off charge of up to 7%");
      expect(wiki(OFF, id), id).toContain("fall-off charge of 7%");
    }
    for (const id of ["who-moves-freight", "brokers"]) {
      expect(wiki(ON, id), id).toContain(reachSaid(ON).trim());
      expect(wiki(OFF, id), id).not.toContain("within 150 miles of the pickup");
    }
    expect(glossary(ON).find((x) => x.id === "vetting")!.def).toContain("30 days old unless you've delivered three loads and haven't released or missed one)");
    expect(guide(ON, "vetting")).toContain("three loads delivered, with none released or missed");
    expect(guide(OFF, "vetting")).not.toContain("three loads");
  });

  it("the wiki's worked example of a lost load is the engine's own sum", () => {
    // The city's week in the example, set in a world, and the engine's share for a load from there.
    const t = wiki(ON, "your-brokerage");
    const [, hauled, lost] = t.match(/carriers hauled (\d+) loads and left (\d+) behind/)!.map(Number);
    const k = ON.brokerage.fallOffByCity!;
    const share = (hauled! + k.leanLoads) / (hauled! + lost! + k.leanLoads);
    expect(t).toContain(`${hauled! + k.leanLoads} of ${hauled! + lost! + k.leanLoads}`);
    const [, full, pct, cost] = t.match(/The full charge ([\d,.]+) FD .*? (\d+)% = What the lost load costs you ([\d,.]+) FD/)!.map((x) => Number(x.replace(/,/g, "")));
    expect(pct).toBe(Math.round(share * 100));
    expect(cost).toBeCloseTo(full! * share, 0);
    expect(wiki(OFF, "your-brokerage")).not.toContain("What a lost load costs");
  });

  it("no School line under either setting runs past its length, and none says a rule that is off", () => {
    const say = (cfg: EconomyConfig, x: Words | undefined): string => (typeof x === "function" ? x({ cfg, w: null, c: null, live: false } as unknown as Ctx) : (x ?? ""));
    const lines = (cfg: EconomyConfig): string[] =>
      COURSES.flatMap((k) => k.lessons)
        .filter((l) => ["brokers-and-vetting", "your-brokerage", "hot-loads-and-teams", "if-a-fee-goes-unpaid"].some((id) => l.id.endsWith(id)))
        .flatMap((l) => l.steps.flatMap((s) => (s.kind === "check" ? s.answers.map((a) => say(cfg, a.reply)) : [say(cfg, s.say), "notHere" in s ? say(cfg, s.notHere) : ""])));
    const on = lines(ON);
    expect(on.length).toBeGreaterThan(30);
    for (const cfg of [ON, OFF]) for (const t of lines(cfg)) expect(t.split(/\s+/).length, t).toBeLessThanOrEqual(MAX_WORDS);
    expect(on.filter((t) => t.includes("three")).length).toBeGreaterThanOrEqual(5);
    expect(lines(OFF).filter((t) => /three (delivered )?loads/.test(t))).toEqual([]);
    expect(on.join(" ")).toContain("costs you up to 7%");
  });
});
