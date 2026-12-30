import "./seed.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dockHoursAt, nextOpen, type Load, type StandingOrder } from "@lanes/engine";
import { bidFieldWhy, bidOfField, daysOffLeft } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { ASIDE_KEEP, ASIDE_KEY, cleanAside, formOf, keepAside, ordersFrom, readAside } from "../src/dispatcherform.js";
import { firstTruckLine } from "../src/figures.js";
import { fdFull, hhmm, shortDate, weekday, wholeDown, wholeUp } from "../src/format.js";
import { DISPATCHER_ORDERS, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { lastSettled, noteSettled } from "../src/payday.js";
import { payProfit, type PayLine } from "../src/rolling.js";
import { unlockedBy } from "../src/tutorial.js";
import { freshHold, heldView, nameOf, NameField } from "../src/ui/fields.js";
import { raiseForField } from "../src/ui/panels/Dispatcher.js";
import { costsStepDo } from "../src/walkthrough.js";
import { deadlineShutLine } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/** The player round of 2026-11-24, second page batch, part 2: board, forms and figures. */

const src = (...p: string[]) => readFileSync(join(__dirname, "..", "src", ...p), "utf8");
/** A browser's storage, in memory. */
const memStore = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), raw: m };
};
const bidding = (o: readonly StandingOrder[]) => o.filter((x) => DISPATCHER_ORDERS.has(x.kind));

describe("item 1: rules saved with the switch off survive a reload, per world and company, in this browser", () => {
  const typed = ordersFrom({ ...formOf(PLAYER_DISPATCHER_ORDERS), pct: 5, dh: 120, bn: true, bnPct: 30 }, true, PLAYER_DISPATCHER_ORDERS);

  it("kept rules read back as they were saved, after the page's memory is gone", () => {
    const store = memStore();
    keepAside("7:3:0", typed, store);
    const back = readAside("7:3:0", store)!;
    expect(back).toEqual(bidding(typed));
    expect(formOf(back).pct).toBe(5);
    expect(formOf(back).dh).toBe(120);
    expect(store.raw.has(ASIDE_KEY)).toBe(true);
  });

  it("with the world's dispatcher limits on, a reload keeps the empty miles past 150, the cheap way out and the empty run's miles", () => {
    const store = memStore();
    const wide = ordersFrom({ ...formOf(PLAYER_DISPATCHER_ORDERS), dh: 270, cheapOut: true, repo: true, repoMi: 700, bn: true, bnPct: 0 }, true, PLAYER_DISPATCHER_ORDERS, true, true);
    keepAside("7:3:0", wide, store);
    expect(readAside("7:3:0", store, true)).toEqual(bidding(wide));
    expect(formOf(readAside("7:3:0", store, true)!)).toMatchObject({ dh: 270, cheapOut: true, repoMi: 700 });
    expect(formOf(readAside("7:3:0", store)!).dh).toBe(150); // limits off: the form's own top
  });

  it("another world or company in the same browser, or another browser, has none", () => {
    const store = memStore();
    keepAside("7:3:0", typed, store);
    expect(readAside("7:4:0", store)).toBeUndefined();
    expect(readAside("8:3:0", store)).toBeUndefined();
    expect(readAside("7:3:0", memStore())).toBeUndefined();
    expect(readAside("7:3:0", null)).toBeUndefined();
  });

  it("a damaged record reads as none or as rules the form could have written; the oldest scopes go first", () => {
    const store = memStore();
    store.setItem(ASIDE_KEY, "{not json");
    expect(readAside("1:1:0", store)).toBeUndefined();
    expect(cleanAside([{ kind: "floor", breakEvenPlusPct: 0.1 }])).toBeUndefined(); // no bid rule
    const junk = cleanAside([{ kind: "bid", maxDeadheadMi: "far", price: { mode: "teleport", pct: "x" } }, { kind: "fraud" }])!;
    expect(junk).toEqual(bidding(ordersFrom(formOf(PLAYER_DISPATCHER_ORDERS), true, [])));
    for (let i = 0; i < ASIDE_KEEP + 3; i++) keepAside(`s${i}`, typed, store);
    expect(readAside("s0", store)).toBeUndefined();
    expect(readAside(`s${ASIDE_KEEP + 2}`, store)).toBeDefined();
  });

  it("the panel sets rules aside through the browser's record and reads them back from it", () => {
    const d = src("ui", "panels", "Dispatcher.tsx");
    expect(d).toContain("keepAside(scopeOf(c), list);");
    expect(d).toContain("const kept = readAside(scopeOf(c), undefined, limitsShown(S.game!.w));");
    expect(d).toContain("[...(asideOf(c) ?? firstOrders(w)),");
    expect(d).not.toContain("setAside.set(c.id, rules");
  });
});

describe("item 2: a held hire list changes nothing, words included, until the pointer and focus leave", () => {
  it("held, it draws what it drew when the hold began; released, it draws afresh", () => {
    const st = freshHold();
    let text = "Clean record";
    const draw = () => ({ text });
    const first = heldView(st, draw);
    st.held = [1, 2];
    text = "Clean record · 1 d out · fatigue 0%";
    expect(heldView(st, draw)).toBe(first);
    expect(heldView(st, draw).text).toBe("Clean record");
    st.held = null;
    expect(heldView(st, draw).text).toBe("Clean record · 1 d out · fatigue 0%");
  });

  it("both hire lists draw through the hold, and their buttons call the latest hire", () => {
    const staff = src("ui", "panels", "Staff.tsx");
    expect(staff).toContain("{driversHeld.view(() =>");
    expect(staff).toContain("{poachHeld.view(() =>");
    expect(staff).toContain('hireRef.current(s, offer(), "hire", ev)');
  });
});

describe("item 3: BID places what the box holds, never the figure behind it", () => {
  const l = { ceiling: 13.78 } as unknown as Load;

  it("text that isn't a rate shuts BID however the last figure got there", () => {
    expect(bidFieldWhy(l, "abc", 12.76)).toBe("bad");
    expect(bidFieldWhy(l, "8abc.5", 12.76)).toBe("bad");
    expect(bidFieldWhy(l, "", 12.76)).toBe("empty");
    expect(bidFieldWhy(l, "15", 12.76)).toBe("ceiling");
    expect(bidFieldWhy(l, null, 12.76)).toBeNull();
    expect(bidOfField(l, "abc", 12.76, 13.78)).toBeNull();
    expect(bidOfField(l, "", 12.76, 13.78)).toBeNull();
    expect(bidOfField(l, null, 12.76, 13.78)).toBe(12.76);
    expect(bidOfField(l, "11", 12.76, 13.78)).toBe(11);
    expect(bidOfField(l, "13.79", 12.76, 13.78)).toBe(13.78); // a cent over the shown ceiling is the ceiling
  });

  it("the sheet prices and places only the box's bid; leaving a box of bad text keeps it, said; a step replaces it", () => {
    const b = src("ui", "panels", "Board.tsx");
    expect(b).toContain("const liveBid = bidOfField(l, bidText, bid, hi);");
    expect(b).toContain("const bid = bidOfField(l, bidText, bidState, hi);");
    expect(b).toContain('if (why === "bad") return setNote({ text: PENDING.bidNotARate, bad: true });');
    expect(b).toContain('if (read.kind !== "rate") return;');
    expect(b).toMatch(/clearRefusal\(\);\n\s+\/\/ The step's figure replaces[^\n]*\n\s+setBidText\(null\);/);
  });
});

describe("items 5 and 6: the name box's count, and the switches' names", () => {
  it("the count is what the box holds; only spaces is said to be an empty name", () => {
    expect(nameOf("    ", "Harbor Gate Transport")).toEqual({ name: "Harbor Gate Transport", over: false, length: 4, blank: true });
    expect(nameOf("", "x").blank).toBe(false);
    const parts = (NameField({ id: "cname", typed: "    ", suggestion: "x", onTyped: () => {} }) as unknown as { props: { children: unknown[] } }).props.children.filter(Boolean) as { props: Record<string, unknown> }[];
    expect(parts[1]!.props.children).toBe("4/32");
    expect(parts[2]!.props.children).toBe(PENDING.nameSpacesOnly);
  });

  it("each switch is named by its own short name, its long text its description (third batch, item 1)", () => {
    const d = src("ui", "panels", "Dispatcher.tsx");
    expect(d).toContain("<Switch on={switchOn} name={DISPATCHER.switchLabel} onFlip={"); // page batch P20, item 10: off asks first
    expect(d).toContain('name={PENDING.nightStopSwitchName} describedBy="nightstop-switch-label"');
    expect(d).toContain('id="nightstop-switch-label"');
  });
});

describe("items 7, 8 and 9 from a test world", () => {
  it("item 7: a deadline while the receiver is shut says when it opens, and that waiting at the gate is on time", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    g.join("Gate Freight", "oo", "CMH");
    const w = g.w;
    const D = w.cfg.time.gameMinutesPerDay;
    const base = [...w.loads.values()].find((x) => dockHoursAt(w, x, "delivery") !== null);
    expect(base).toBeDefined();
    const h = dockHoursAt(w, base!, "delivery")!;
    let day = Math.floor(w.t / D) + 2;
    while (!h.days.includes((day + w.cfg.time.weekdayOfDay0) % 7)) day++;
    const shut = { ...base!, latestDeliveryT: day * D + h.open * 60 - 90 } as Load;
    const open = nextOpen(w, shut.latestDeliveryT!, h);
    const opens = `${weekday(Math.floor(open / D))} ${hhmm(open)}`;
    expect(deadlineShutLine(w, shut)).toBe(w.cfg.docks.lateFromArrival ? PENDING.deadlineShutOnTime(opens) : PENDING.deadlineShut(opens));
    expect(deadlineShutLine(w, { ...base!, latestDeliveryT: day * D + h.open * 60 + 60 } as Load)).toBeNull();
    expect(src("ui", "panels", "Board.tsx")).toContain("...(deadlineShutLine(w, l) ?");
  }, 120_000);

  it("item 8: the costs step has something to compare in the first month, and the month report after", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Costs Freight", "oo", "CMH")!;
    const w = g.w;
    let m = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
    while ((m + 1) % w.cfg.time.daysPerMonth !== 0) m++;
    const when = shortDate(m + 1);
    const lastMonth = c.lastMonth;
    c.lastMonth = undefined as unknown as typeof c.lastMonth;
    if (!lastSettled(w, c)) expect(costsStepDo(w, c)).toBe(PENDING.costsNoLoad(when));
    const line = { load: 2943, detention: 0, fuel: 497, lessor: 441, upkeep: 106, driver: 0, tolls: 39, settlement: 40, held: 883, yours: 937, draw: 0 } as PayLine;
    noteSettled(w, c, { from: "Gahanna", to: "Bridgeport", day: m, line });
    expect(costsStepDo(w, c)).toBe(PENDING.costsLastLoadAll("Gahanna", "Bridgeport", "2,943", "497", ["the lessor 441", "upkeep 106", "tolls 39", "the settlement fee 40"], "883", "+937", when));
    c.lastMonth = { revenueFd: 0, loads: 0, onTime: 0, spentFd: 0, closedDay: m } as typeof c.lastMonth;
    expect(costsStepDo(w, c)).toBe(PENDING.costsMonth);
    c.lastMonth = lastMonth;
    expect(src("walkthrough.ts")).toContain("doNow: (w, c) => costsStepDo(w, c),");
    // Noted as each delivery settles, in play and in a replay (hear.ts).
    expect(src("hear.ts")).toContain("noteSettled(w, c, {");
  }, 120_000);

  it("item 9: 'Yours.' only for a load booked or won; a bid in waits for its round, and a lost one says neither", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Bid Freight", "oo", "CMH")!;
    const w = g.w;
    const trucks = w.trucksByCompany.get(c.id)!;
    const t = trucks[0]!;
    const was = trucks.map((x) => ({ x, loadId: x.loadId, bid: w.manualBids.get(x.id) }));
    const delivered = c.delivered;
    c.delivered = 0;
    for (const x of trucks) {
      x.loadId = null;
      w.manualBids.delete(x.id);
    }
    expect(unlockedBy(w, c)).toBe("none");
    w.manualBids.set(t.id, { loadId: 1, rate: 2.5 } as never);
    expect(unlockedBy(w, c)).toBe("bid");
    t.loadId = 1;
    expect(unlockedBy(w, c)).toBe("load");
    for (const { x, loadId, bid } of was) {
      x.loadId = loadId;
      if (bid) w.manualBids.set(x.id, bid);
      else w.manualBids.delete(x.id);
    }
    c.delivered = delivered;
    expect(PENDING.unlockedBid("18:00")).not.toMatch(/^Yours/);
    expect(src("ui", "Walkthrough.tsx")).toContain("{ load: TUTORIAL.unlocked, bid: PENDING.unlockedBid(nextRoundHour()), none: PENDING.unlockedOpen }[unlockedBy(g.w, c)]");
  }, 120_000);
});

describe("item 10: figures that disagree are one figure or labelled apart", () => {
  it("(a) the pay card gives the profit as the board's chip counts it: Yours plus the hold, less the owner's draw", () => {
    expect(payProfit({ yours: 937, held: 883, draw: 0 })).toBe(1820);
    expect(payProfit({ yours: 937, held: 883, draw: 400 })).toBe(1420);
    expect(src("ui", "panels", "Rolling.tsx")).toContain("[[PENDING.payProfitLoad,");
  });

  it("(b, c) the first-truck figure is what's still to find; the bar's share is of the whole, the hold counted on both sides", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Truck Freight", "oo", "CMH")!;
    const w = g.w;
    const f = firstTruckLine(w, c);
    expect(PENDING.soundName("62,582")).toContain("62,582 FD to go");
    if (f && f.progressOf && f.progress !== null) {
      expect(f.progress).toBeCloseTo(Math.min(1, f.progressOf.haveFd / f.progressOf.ofFd), 9);
      expect(f.progressOf.ofFd - f.progressOf.haveFd).toBeCloseTo(f.gapFd, 6);
      expect(f.figure).toBe(PENDING.soundName(fdFull(wholeUp(f.progressOf!.ofFd) - wholeDown(f.progressOf!.haveFd))));
    }
    expect(src("ui", "FirstTruckCard.tsx")).toContain("PENDING.soundProgressOf(");
  }, 120_000);

  it("(d) Help's first week gives the starting money and the authority's fee, as the statement does", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const cfg = g.w.cfg;
    const page = guidePages(cfg).find((p) => p.id === "start")!;
    expect(page.html).toContain(`${fdFull(cfg.company.startingGrantFd)} FD of starting money`);
    expect(page.html).toContain(`${fdFull(cfg.company.startingGrantFd - cfg.permits.carrierAuthorityFd)} FD in hand`);
    expect(page.html).toContain("a worn one for about a quarter");
  }, 120_000);

  it("(e) the days-off warning counts the days left as the truck's card does", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const c = g.join("Home Freight", "oo", "CMH")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    const d = w.staff[t.driverId - 1]!;
    const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
    const was = { until: d.homeUntilDay, driven: d.drivenMinToday };
    d.homeUntilDay = today + 3;
    d.drivenMinToday = 0;
    expect(daysOffLeft(w, t)).toBe(3);
    d.drivenMinToday = 30;
    expect(daysOffLeft(w, t)).toBe(2);
    d.homeUntilDay = null;
    expect(daysOffLeft(w, t)).toBeNull();
    d.homeUntilDay = was.until;
    d.drivenMinToday = was.driven;
    // Page batch P28, item 1: the days-off line is the confirm row's (sitsui.ts cutDaysOffWords), with the days left as the
    // truck's card counts them.
    expect(PENDING.cutDaysOffLine("A → B", false, true, 4, 1, 0, 5, 21, null)).toContain("after 4 days at home, with 1 day off left");
    expect(src("sitsui.ts")).toContain("daysOffLeft(w, t), d.awayDays");
  }, 120_000);
});

describe("items 11 to 14: phone layout, Scrap apart, and the bond's take-back asks first", () => {
  it("item 11: at phone width each market is a card of labelled figures, nothing broken mid-word", () => {
    const page = src("page.html");
    expect(page).toContain("table.ratesmarkets thead { display: none; }");
    expect(page).toContain("table.ratesmarkets td { padding: 0; overflow-wrap: normal; word-break: keep-all; white-space: nowrap; }");
    expect(page).toContain('table.ratesmarkets td[data-label]::before { content: attr(data-label) " ";');
    expect(src("ui", "panels", "Rates.tsx")).toContain('<td class="num" data-label="Loads/truck">');
  });

  it("item 12: a dispatcher field focused on a phone raises the sheet to full; elsewhere nothing moves", () => {
    expect(raiseForField({ tagName: "INPUT" } as unknown as EventTarget, false)).toBe(false);
    expect(raiseForField({ tagName: "BUTTON" } as unknown as EventTarget, true)).toBe(false);
    expect(raiseForField(null, true)).toBe(false);
    expect(src("ui", "panels", "Dispatcher.tsx")).toContain("onFocusIn={(e) => void raiseForField(e.target)}");
    expect(src("page.html")).toContain(".dispatcherform select { max-width: 100%; min-width: 0; }");
  });

  it("item 13: Scrap is in its own row at the truck card's foot, and asks first", () => {
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain('<TruckAssetActions t={t} only="scrap" />');
    const yard = src("ui", "panels", "Yard.tsx");
    expect(yard).toContain('if (only === "scrap") return scrap;');
    // Page batch P32, item A: shut while a loan is on the truck, the lender's sentence beside it.
    expect(yard).toMatch(/const scrap =\n\s+standing && !leasedIn \? \(\n\s+<>\n\s+<Btn act="scrap_truck" danger disabled=\{held !== null\} onClick=\{\(ev\) => confirmAct\(\{ verb: "Scrap"[^\n]*destructive: true/);
    // The truck's actions without `only` draw no Scrap of their own.
    expect(yard).not.toMatch(/\{standing && !leasedIn \? \(\n\s+<Btn danger/);
  });

  it("item 14: Take bond back has its own box and a sheet: the amount, the bond before and after, the cap, the date", () => {
    const b = src("ui", "panels", "Brokerage.tsx");
    expect(b).toContain('id="bond-back-fd"');
    expect(b).toContain("setBack(Math.max(0, Math.min(field(\"bond-back-fd\"), free)))");
    expect(b).toContain("PENDING.bondBackAmount(fd(back), fd(bond), fd(bond - back))");
    expect(b).toContain("PENDING.bondBackCaps(fd(bond - back), fd(brokerApFd(w, c.id)))");
    expect(b).toContain("PENDING.bondBackLeaves(fd(back), leaves, k.exitDays)");
    // Nothing is sent from the take-back button itself: only the sheet's own button sends unstake_fd.
    expect(b.match(/type: "unstake_fd"/g)?.length).toBe(1);
    expect(b).toMatch(/<Btn act="unstake_fd" primary onClick=\{\(\) => void send\(\{ type: "unstake_fd", fd: back, instant: false \}/);
  });
});
