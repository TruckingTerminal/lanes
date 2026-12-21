import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PAYDAY } from "../src/copy-payday.js";
import { PEOPLE } from "../src/copy-people.js";
import { OFFICE } from "../src/copy-office.js";
import type { PayLine } from "../src/rolling.js";
import { S, type PaidCard } from "../src/state.js";
import { closePayCard, openPayCard, PAY_SUMMARY_FROM, payFigures, paySummary, summaryShown } from "../src/ui/panels/Rolling.js";
import { foldFor } from "../src/ui/Shell.js";
import { LAW_MOMENT_DAYS, lawFresh } from "../src/ui/Walkthrough.js";
import { STEP_TARGET } from "../src/ui/WhatNow.js";

/**
 * Wave 8, the Truck tab on a phone: the map folds to a strip as the panel scrolls; Julia's strip never cuts a line and says
 * her next step; a lesson leaves when its moment has passed; nothing sits on a figure; past three pay cards one summary;
 * doors to the radio, the news and the cities from More; "Open your page" for the player's own driver.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

const line = (load: number, cost: number): PayLine => ({ load, settlement: 0, fuel: cost, tolls: 0, driver: 0, upkeep: 0, lessor: 0, held: 0, draw: 0, detention: 0, detentionAt: { pickupH: 0, deliveryH: 0 }, yours: load - cost });
const card = (from: string, to: string, load: number, cost: number, key: string): PaidCard => ({ from, to, lateH: 0, line: line(load, cost), paid: "", hiredDriver: null, key });

describe("1: the map folds to a strip as the panel scrolls, and comes back with a pull at the top", () => {
  it("down the panel at half folds; a pull at the top of a full panel unfolds once it has rested there", () => {
    expect(foldFor("half", true, 0)).toBe("full");
    expect(foldFor("full", true, 0)).toBeNull();
    expect(foldFor("strip", true, 0)).toBeNull();
    // A scroll up that has only just reached the top keeps going: no unfold yet.
    expect(foldFor("full", false, 100)).toBeNull();
    expect(foldFor("full", false, null)).toBeNull();
    expect(foldFor("full", false, 400)).toBe("half");
    expect(foldFor("half", false, 1000)).toBeNull();
  });

  it("Truck keeps a strip of map at full height, the map drawing in it; its controls stand back there", () => {
    const shell = src("ui", "Shell.tsx");
    expect(shell).toContain("mapStripShown() ? Math.max(Math.round(room / 2), room - MAP_STRIP_PX) : room");
    expect(src("mapview.ts")).toContain('S.sheet === "full" && isPhone() && !mapStripShown()');
    const page = src("page.html");
    expect(page).toContain(".sheet.full.mapstrip { height: max(calc(var(--room) / 2), calc(var(--room) - 112px));");
    expect(page).toContain(".phone:has(.sheet.full.mapstrip) :is(.mapzoom, .mapfollow, .lenskey) { display: none; }");
    expect(src("state.ts")).toContain("export const MAP_STRIP_PX = 112;");
  });

  it("on a phone the dispatcher's card stands above the trucks, on the tab's first screen", () => {
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet.indexOf("{phone ? <DispatcherCard /> : null}")).toBeLessThan(fleet.indexOf("<TruckCard key={t.id}"));
    expect(fleet.indexOf("{phone ? null : <DispatcherCard />}")).toBeGreaterThan(fleet.indexOf("<TruckCard key={t.id}"));
  });
});

describe("2: Julia", () => {
  it("a weigh-station lesson plays on Truck only while the inspection is fresh", () => {
    expect(lawFresh([], 10)).toBe(false);
    expect(lawFresh([9], 10)).toBe(true);
    expect(lawFresh([3, 10 - LAW_MOMENT_DAYS], 10)).toBe(true);
    expect(lawFresh([3, 10 - LAW_MOMENT_DAYS - 1], 10)).toBe(false);
    expect(lawFresh([0], 10)).toBe(false);
  });

  it("the shut strip takes two lines and says more; her step keeps its button there; one card of hers at a time", () => {
    const page = src("page.html");
    expect(page).toContain("-webkit-line-clamp: 2; }");
    expect(page).toContain(".capstrip.shut .caption:has(.stepgo) .whatnowchip { display: none; }");
    expect(page).toContain(".capstrip:has(.caption .btn.primary) ~ .panelbox > .walk.moment { display: none; }");
    expect(page).toContain(" .caption .stack > .small { flex: none; }");
    expect(src("ui", "CaptionStrip.tsx")).toContain("more ▾");
    expect(src("ui", "Walkthrough.tsx")).toContain("if (!step && !queued) return her() ?? stepNext(null) ?? bare();");
  });

  it("a step's Go to on its own tab finds the card it means", () => {
    expect(STEP_TARGET.orders).toBe(".card.dispatcher");
    expect(STEP_TARGET.paid).toBe(".delivered");
    expect(src("ui", "WhatNow.tsx")).toContain("go: () => goStep(step.tab, step.id)");
  });
});

describe("3: nothing sits on a figure", () => {
  it("BOOKED lands in the crew's row, not over the picture's miles", () => {
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain('{booked ? <Stamp word={MENUS.stampBooked} id={booked} size={56} inline /> : null}');
    expect(fleet).not.toContain('<div class={cls("rigstage stamped"');
    expect(src("page.html")).not.toContain(".cockpit .stamp:not(.inline) { left: 24%; top: 38%; }");
  });

  it("the coin goes by the clock as well as at its animation's end, and pay landings don't queue up", () => {
    const mm = src("moneymotion.ts");
    expect(mm).toContain("setTimeout(end, SPARK_MS + 120);");
    expect(mm).toContain("if (payWaiting > 0) return;");
  });
});

describe("4: past three pay cards, one summary", () => {
  it("counts, totals and names the best as the cards count them", () => {
    const cards = [card("Toledo", "Morris", 1500, 1100, "a"), card("Aurora", "Pine Bluff", 3000, 1240, "b"), card("Memphis", "Columbus", 900, 700, "c"), card("Atlanta", "Pittsburgh", 800, 1000, "d")];
    const s = paySummary(cards);
    expect(s.n).toBe(4);
    expect(s.profit).toBe(cards.reduce((a, x) => a + payFigures(x).profit, 0));
    expect(s.best).toEqual({ i: 1, from: "Aurora", to: "Pine Bluff", profit: payFigures(cards[1]!).profit });
    expect(paySummary([])).toEqual({ n: 0, profit: 0, best: null });
    // Equal profits: the first of them.
    expect(paySummary([card("A", "B", 100, 50, "x"), card("C", "D", 100, 50, "y")]).best!.i).toBe(0);
  });

  it("stands from PAY_SUMMARY_FROM cards until the player asks to see each; each card can still be opened", () => {
    expect(PAY_SUMMARY_FROM).toBe(4);
    expect(summaryShown(3, false)).toBe(false);
    expect(summaryShown(4, false)).toBe(true);
    expect(summaryShown(9, true)).toBe(false);
    const cards = ["a", "b", "c", "d", "e"].map((k, i) => card(`F${i}`, `T${i}`, 1000 + i, 500, k));
    S.delivered = cards[0]!;
    S.paidQueue = cards.slice(1);
    S.payEach = false;
    try {
      openPayCard(2);
      expect(S.delivered!.key).toBe("c");
      expect(S.paidQueue.map((x) => x.key)).toEqual(["a", "b", "d", "e"]);
      expect(S.payEach).toBe(true);
      closePayCard(true);
      expect(S.delivered).toBeNull();
      expect(S.paidQueue).toEqual([]);
      // The next pile starts as a summary again.
      expect(S.payEach).toBe(false);
    } finally {
      S.delivered = null;
      S.paidQueue = [];
      S.payEach = false;
    }
  });

  it("its words", () => {
    expect(PAYDAY.sumLoads(7)).toBe("7 loads delivered");
    expect(PAYDAY.sumBest("Aurora → Pine Bluff", "+1,760")).toBe("Best: Aurora → Pine Bluff, +1,760");
    expect(PAYDAY.sumEach).toBe("See each");
    expect(PAYDAY.sumClear).toBe("Clear all");
    expect(PAYDAY.sumList(7)).toBe("Each load (7)");
  });
});

describe("5: the radio, the news and the cities, one tap from More", () => {
  it("three doors over the tiles; a city opens its page; nothing moved", () => {
    const more = src("ui", "More.tsx");
    expect(more).toContain("<FindDoors />");
    expect(more).toContain("<RadioLog open />");
    expect(more).toContain('setTab("economy");');
    expect(more).toContain("onClick={() => openCityPage(x.i)}");
    // The radio log still stands on Economy.
    expect(src("ui", "panels", "Economy.tsx")).toContain("<RadioLog />");
    expect([OFFICE.radio, OFFICE.news, OFFICE.cities]).toEqual(["Radio", "News", "Cities"]);
    expect(OFFICE.cityLoads(1)).toBe("1 load out");
    expect(OFFICE.cityLoads(3)).toBe("3 loads out");
  });
});

describe("6: the player's own driver", () => {
  it("Open your page, never Open You's page", () => {
    expect(PEOPLE.openYourPage).toBe("Open your page");
    expect(src("ui", "Person.tsx")).toContain("aria-label={d.owner ? PEOPLE.openYourPage : PEOPLE.openPage(d.name)}");
    expect(src("ui", "Person.tsx")).not.toContain("PEOPLE.openPage(d.owner ? PEOPLE.you");
    expect(src("ui", "panels", "Staff.tsx")).not.toContain("PEOPLE.openPage(PEOPLE.you)");
  });
});
