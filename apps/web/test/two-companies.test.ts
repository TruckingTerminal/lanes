import "./seed.js";
import { describe, expect, it } from "vitest";
import { companyAccount } from "@lanes/engine";
import { deskMoney, deskToday } from "../src/brokerdesk.js";
import { kindInView, switchCompany } from "../src/companies.js";
import { BROKERAGE } from "../src/copy.js";
import { DESK } from "../src/copy-broker.js";
import { OFFICE } from "../src/copy-office.js";
import { fdFull } from "../src/format.js";
import { GAME_CONFIG, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { carrierNow } from "../src/logic.js";
import { OFFICE_TABS, tileLine } from "../src/office.js";
import { S, setTab } from "../src/state.js";
import { TAB_OWNER } from "../src/tabowner.js";
import { NAV, BROKER_NAV } from "../src/tabs.js";

/**
 * A player with a carrier and a brokerage (specs/brokerage-ux.md section 1): each screen reads the company it belongs to,
 * whichever was in view when it was opened, and More says each company's own figures.
 */
async function both(): Promise<TestGame> {
  const k = GAME_CONFIG.brokerage as { enabled: boolean };
  const was = k.enabled;
  k.enabled = true;
  try {
    const g = await TestGame.create(undefined, undefined, 41);
    const c = g.join("Two Hats Freight", "fleet", "DAL")!;
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    if (g.w.ladder) g.w.ladder.brokerage = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
    g.w.ledger.post(g.w.t, "faucet:test", companyAccount(c.id), 120_000, "test");
    const capital = g.w.cfg.token.staking.roles.broker + g.w.cfg.permits.brokerLicenseRenewalFd + 15_000;
    expect(g.act({ type: "form_brokerage", name: "Two Hats Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
    return g;
  } finally {
    k.enabled = was;
  }
}

describe("two companies: each screen reads its own", () => {
  it("a screen that is one company's brings it into view; the rest leave the view alone", async () => {
    const k = GAME_CONFIG.brokerage as { enabled: boolean };
    const was = k.enabled;
    const game = S.game;
    k.enabled = true;
    try {
      const g = await both();
      // Past the first load's lock, as any carrier old enough for a brokerage is.
      g.carrier!.delivered = 1;
      S.game = g;
      for (const tab of [...new Set([...OFFICE_TABS, ...NAV, ...BROKER_NAV])])
        for (const from of ["carrier", "brokerage"] as const) {
          g.inView = from;
          setTab(tab);
          expect(`${tab} from ${from}: ${kindInView(g)}`).toBe(`${tab} from ${from}: ${TAB_OWNER[tab] ?? from}`);
          expect(S.tab).toBe(tab);
        }
      // What was open belongs to the other company, but a load opened for the board stays open.
      g.inView = "brokerage";
      S.openLoad = 7;
      setTab("market");
      expect(S.openLoad).toBeNull();
      g.inView = "brokerage";
      S.openLoad = 7;
      setTab("loads");
      expect(S.openLoad).toBe(7);
      switchCompany("brokerage");
      expect([kindInView(g), S.tab, S.openLoad]).toEqual(["brokerage", "book", null]);
      // The carrier's line in the company switch, with the brokerage in view: the carrier's own, and the view as it was.
      const line = carrierNow();
      expect(kindInView(g)).toBe("brokerage");
      switchCompany("carrier");
      expect(carrierNow()).toBe(line);
      expect(line).not.toBe("No trucks on the road");
    } finally {
      S.game = game;
      S.openLoad = null;
      S.tab = "fleet";
      k.enabled = was;
    }
  }, 120_000);

  it("with the brokerage in view, More's Company and Finance say the brokerage's figures, and the carrier's screens the carrier's", async () => {
    const g = await both();
    const { w } = g;
    const b = g.brokerage!;
    for (let h = 0; h < 24 * 9; h++) g.stepHour();
    const x = { carrier: g.carrier!, brokerage: b, truck: undefined, eq: S.ratesEq };
    const week = deskToday(w, b, 7);
    expect(week.covered + week.lost).toBeGreaterThan(0);
    expect(tileLine(w, { ...x, view: "brokerage" }, "company")).toBe(OFFICE.margin(`${week.fd < -0.5 ? "−" : "+"}${fdFull(Math.abs(week.fd))}`));
    expect(tileLine(w, { ...x, view: "carrier" }, "company")).not.toBe(tileLine(w, { ...x, view: "brokerage" }, "company"));
    const money = tileLine(w, { ...x, view: "brokerage" }, "finance");
    const due = deskMoney(w, b).fromShippersFd;
    expect(due).toBeGreaterThan(1);
    expect(money === OFFICE.shippersOwe(fdFull(due)) || /^Cash runs short /.test(money ?? "")).toBe(true);
    for (const id of ["ranks", "staff", "market", "business"] as const) expect(tileLine(w, { ...x, view: "brokerage" }, id)).toBe(tileLine(w, { ...x, view: "carrier" }, id));
  }, 120_000);

  it("the words for the desk's loads and for what waits", () => {
    expect(DESK.deskNow(1, 2, 3)).toBe("1 to decide, 2 on the board, 3 moving");
    expect(DESK.deskNow(0, 0, 0)).toBe("No loads on the desk");
    expect([BROKERAGE.waits(1), BROKERAGE.waits(2)]).toEqual(["1 thing waiting", "2 things waiting"]);
  });
});
