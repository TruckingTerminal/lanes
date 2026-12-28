import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EconomyConfig } from "@lanes/config";
import { companyAccount, dispatchProfile, limitsOn, PERMANENT_BAR } from "@lanes/engine";
import { PENDING } from "../src/copy-pending.js";
import { RESERVE } from "../src/copy-reserve.js";
import { SALE } from "../src/copy-sale.js";
import { feesWayBack } from "../src/feeview.js";
import { dateLabel } from "../src/format.js";
import { CLOSEST, NO_LOAD } from "../src/school/lessons/dispatcher/reading-your-dispatcher.js";
import { S } from "../src/state.js";
import { ReportCard } from "../src/ui/Walkthrough.js";
import { Company as CompanyScreen } from "../src/ui/panels/Company.js";
import { Staff, teamReads } from "../src/ui/panels/Staff.js";
import { at, feesConfig, feesWorld, type FeesWorld } from "./fees-a-world.js";
import { all, draw, type MiniEl, press, settle, withMiniDom } from "./minidom.js";

/**
 * Lines held to what the game does: a company closed for unpaid fees reads as one that can come back, and one barred for
 * good as barred; the Skill row's figures are the dispatch team's own; the report form says what goes with a report and
 * keeps a report it couldn't copy; the School quotes the dispatcher's log in the log's words.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");
const byKey = (root: MiniEl, key: string): MiniEl => all(root).find((e) => e.getAttribute("data-help") === key)!;

let x: FeesWorld;
const saved = { game: S.game, tab: S.tab, reporting: S.reporting, toast: S.toast };
beforeAll(() => {
  const cfg = feesConfig(true);
  x = feesWorld({ ...cfg, brokerage: { ...cfg.brokerage, enabled: true } } as EconomyConfig, 8_901, 24);
}, 300_000);
afterAll(() => void Object.assign(S, saved));

const text = async (part: unknown): Promise<string> => {
  let t = "";
  await withMiniDom(async (root) => {
    draw(root, h("div", null, h(part as never, null)));
    await settle();
    t = root.textContent;
  });
  return t;
};
const BARRED = "Authority revoked and barred for good.";
const acct = () => x.w.fees!.co[x.c.id]! as { bar: number | null; bro?: number; broBar?: number | null };

describe("Company, with the authority revoked", () => {
  it("closed for unpaid fees: says it can come back and where, at the close and once the way back is open", async () => {
    for (const s of ["winding", "closed"] as const) {
      at(x, s);
      // The bar a fee closure sets has no end until the company comes back (fees.ts barForFees).
      x.c.authority.barredUntil = PERMANENT_BAR;
      expect(feesWayBack(x.w, x.c)).toBe("own");
      const t = await text(CompanyScreen);
      expect(t).toContain("Your company closed because its fees weren't paid. You can pay to bring it back. The Fees page shows");
      expect(t).toContain("Revoked · closed for unpaid fees");
      expect(t).not.toContain("barred for good");
    }
  });

  it("barred for good before the close, or with no fee closure at all: barred for good, as before", async () => {
    at(x, "closed");
    x.c.authority.barredUntil = PERMANENT_BAR;
    acct().bar = PERMANENT_BAR;
    expect(feesWayBack(x.w, x.c)).toBeNull();
    expect(await text(CompanyScreen)).toContain(BARRED);
    at(x, "calm");
    x.c.authority.status = "revoked";
    expect(feesWayBack(x.w, x.c)).toBeNull();
    const t = await text(CompanyScreen);
    expect(t).toContain(BARRED);
    expect(t).toContain("Revoked · barred for good");
    x.c.authority.barredUntil = Math.floor(x.w.t / 1440) + 30;
    expect(await text(CompanyScreen)).toContain(`Authority revoked. You'll get new authority automatically, on ${dateLabel(x.c.authority.barredUntil)} at the earliest.`);
    expect(await text(CompanyScreen)).toContain(`Revoked · new authority from ${dateLabel(x.c.authority.barredUntil)}`);
    at(x, "calm");
    x.c.authority.barredUntil = null;
    expect(await text(CompanyScreen)).not.toContain("Revoked");
  });

  it("the brokerage closed along with its carrier: back with the carrier, unless its own bar has no end", async () => {
    const { w, c, g } = x;
    at(x, "calm");
    if (w.ladder) w.ladder.brokerage = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
    w.ledger.post(w.t, "faucet:test", companyAccount(c.id), 120_000, "test:cash");
    const capitalFd = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 5_000;
    expect(g.act({ type: "form_brokerage", name: "Mesa Lantern Logistics", capitalFd }, "carrier")).toEqual({ ok: true });
    const bro = g.brokerage!;
    const was = { ...bro.authority };
    at(x, "closed");
    // As the close leaves it (fees.ts): the account keeps the brokerage and the bar it had, and its authority is revoked.
    Object.assign(bro.authority, { status: "revoked", barredUntil: PERMANENT_BAR });
    g.inView = "brokerage";
    try {
      Object.assign(acct(), { bro: bro.id, broBar: null });
      expect(feesWayBack(w, bro)).toBe("carrier");
      const t = await text(CompanyScreen);
      expect(t).toContain("Your brokerage closed because your carrier's fees weren't paid. It can't come back until the carrier does.");
      expect(t).not.toContain(BARRED);
      acct().broBar = PERMANENT_BAR;
      expect(feesWayBack(w, bro)).toBeNull();
      expect(await text(CompanyScreen)).toContain(BARRED);
    } finally {
      g.inView = "carrier";
      Object.assign(bro.authority, was);
      delete acct().bro;
      delete acct().broBar;
      at(x, "calm");
    }
  });
});

describe("Staff, the dispatch team's Skill row", () => {
  it("gives the team's own figures, and an error on costs only where the dispatcher's prices carry one", async () => {
    at(x, "calm");
    const p = dispatchProfile(x.w, x.c, x.w.trucksByCompany.get(x.c.id)!.length);
    expect(limitsOn(x.w, x.c)).toBe(true);
    const row = teamReads(p, true);
    expect(row).toBe(`counts the empty run after a load at ${Math.round(p.reloadWeight * 100)}% · ${p.foresightDays === 0 ? "doesn't read the season ahead" : `reads the season ${p.foresightDays} ${p.foresightDays === 1 ? "day" : "days"} ahead`}`);
    expect(await text(Staff)).toContain(row);
    expect(teamReads(p, false)).toContain(`costs off by ~${Math.round(p.noise * 100)}%`);
    expect(teamReads({ noise: 0, reloadWeight: 1, foresightDays: 1 }, true)).toContain("reads the season 1 day ahead");
    // A skilled team counts more than the whole run, and one with no foresight doesn't look ahead at all.
    expect(teamReads({ noise: 0, reloadWeight: 1.2, foresightDays: 42 }, true)).toBe("counts the empty run after a load at 120% · reads the season 42 days ahead");
    expect(teamReads({ noise: 0.08, reloadWeight: 1.2, foresightDays: 42 }, false)).toBe("costs off by ~8% · counts the empty run after a load at 120% · looks 42 days ahead");
    for (const exact of [true, false]) {
      const none = teamReads({ noise: 0.08, reloadWeight: 0.7, foresightDays: 0 }, exact);
      expect(none).toContain("counts the empty run after a load at 70% · doesn't read the season ahead");
      expect(none).not.toContain("0 days");
    }
  });
});

describe("the report form", () => {
  const nav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const clipboard = (writeText: (s: string) => Promise<void>): void => void Object.defineProperty(globalThis, "navigator", { configurable: true, value: { userAgent: "Test browser", clipboard: { writeText } } });
  afterAll(() => {
    if (nav) Object.defineProperty(globalThis, "navigator", nav);
    else delete (globalThis as { navigator?: unknown }).navigator;
  });
  const type = async (root: MiniEl, s: string): Promise<void> => {
    const box = byKey(root, "report.text") as MiniEl & { value: string };
    box.value = s;
    press(box, "input");
    await settle();
  };
  const box = (root: MiniEl) => byKey(root, "report.text") as (MiniEl & { value: string }) | undefined;

  it("a report that can't be copied stays in the box, the form open, and the player is told; one that is copied closes it", async () => {
    Object.assign(S, { game: x.g, reporting: true });
    const words = "The truck stayed idle after I booked.";
    await withMiniDom(async (root) => {
      clipboard(() => Promise.reject(new Error("denied")));
      draw(root, h(ReportCard, null));
      await type(root, words);
      press(byKey(root, "report.sendTest"));
      await settle();
      await settle();
      expect(S.reporting).toBe(true);
      expect(S.toast).toMatchObject({ err: true, text: "Couldn't copy your report, so it's still here. Select the text and copy it yourself." });
      draw(root, h(ReportCard, null));
      expect(box(root)!.value).toBe(words);

      let copied = "";
      clipboard((s) => ((copied = s), Promise.resolve()));
      press(byKey(root, "report.sendTest"));
      await settle();
      await settle();
      expect(JSON.parse(copied)).toMatchObject({ text: words, company: x.c.name });
      expect(S.reporting).toBe(false);
    });
  });

  it("says what goes with a report: every fact the page and the store add to it", async () => {
    // The facts themselves, from the code that builds a report; one added there needs its words in the note.
    expect(src("ui", "Walkthrough.tsx")).toContain("const r = { kind, text: body.slice(0, 2000), atMs: Date.now(), day: dayOf(g.w.t, g.w.cfg), t: g.w.t, tab: S.tab, company: g.player?.name ?? null, truckId: S.selTruck, ua: navigator.userAgent.slice(0, 120) };");
    expect(src("live.ts")).toContain("items.push({ ...r, ruleset: this.meta.ruleset, acts });");
    expect(src("live.ts")).toContain("this.db.doc(`reports/${this.uid}`)");
    const both = ["your company", "the day and time", "the tab you're on", "the truck you've selected", "what browser and device you use", "your email or wallet"];
    Object.assign(S, { game: { kind: "live", player: x.c, w: x.w }, reporting: true });
    const live = await text(ReportCard);
    for (const s of [...both, "your player ID", "your last few orders", "the game's rules version"]) expect(live).toContain(s);
    Object.assign(S, { game: x.g, reporting: true });
    const test = await text(ReportCard);
    for (const s of [...both, "Test worlds don't send reports", "to your clipboard"]) expect(test).toContain(s);
    S.reporting = false;
  });
});

describe("words that quote or name another line", () => {
  it("the debt limit is something to be past or back within, never below or above", () => {
    for (const f of ["copy.ts", "copy-reserve.ts", "copy-fees.ts"]) expect(src(f), f).not.toMatch(/\b(?:below|above|under|over) the debt limit/);
    const past = RESERVE.debtTogether("1,000", "2,000", 1, 4, "Mon", "Fri");
    expect(past).toContain("1,000 FD past the −2,000 FD debt limit");
    expect(past).toContain("get back within the limit");
    expect(RESERVE.debtTogether(null, "2,000", 1, 4, "Mon", "Fri")).toContain("are back within the −2,000 FD debt limit");
  });

  it("a brokerage hears that a filing paid in FD ends at the launch only where it does", () => {
    const again = "If your carrier pays for it in FD before the launch, it has to file again afterward.";
    expect(SALE.carrierFiles(false, true)).toContain(again);
    expect(SALE.carrierFiles(false, false)).not.toContain("file again");
    expect(SALE.carrierFiles(true, false)).not.toContain("file again");
  });

  it("Reading your dispatcher quotes the log's reasons as the log gives them", () => {
    for (const mi of ["150", "0", null]) expect(PENDING.didNoBidNothing(mi).startsWith(NO_LOAD), String(mi)).toBe(true);
    for (const waited of [false, true]) expect(PENDING.didNoBidFloorAt("Dallas, TX → Waco, TX", "2.10", "2.40", waited).startsWith(CLOSEST)).toBe(true);
  });

  it("a standing moment the page couldn't mark as seen has words of its own", () => {
    expect(src("main.tsx")).toContain('r.a.type === "standing_seen") toast(feeRefusal(res.reason, r.a.type) ?? `Couldn\'t save that you\'ve seen your new standing: ');
  });
});
