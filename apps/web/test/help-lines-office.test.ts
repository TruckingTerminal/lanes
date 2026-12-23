import "./seed.js";
import { Fragment, h, type ComponentChild } from "preact";
import { afterAll, beforeAll, describe, expect } from "vitest";
import { askOf, companyAccount, payFloor, poolOf } from "@lanes/engine";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { S } from "../src/state.js";
import { BackRow } from "../src/ui/Back.js";
import { ScreenBack } from "../src/ui/Rack.js";
import { Book, BrokerageTab, BrokerMoney, Carriers } from "../src/ui/panels/Brokerage.js";
import { Business } from "../src/ui/panels/Business.js";
import { Company } from "../src/ui/panels/Company.js";
import { Dealer } from "../src/ui/panels/Dealer.js";
import { Economy } from "../src/ui/panels/Economy.js";
import { Finance } from "../src/ui/panels/Finance.js";
import { Logbook } from "../src/ui/panels/Logbook.js";
import { Staff } from "../src/ui/panels/Staff.js";
import { roleDoes } from "../src/ui/Person.js";
import { PEOPLE } from "../src/copy-people.js";
import { STAFF } from "../src/copy-staff.js";
import { backs, byKey, faults, guardScreens, type Screen } from "./helpguard.js";
import { all, draw, MiniEl, type MiniNode, paperCanvas, press, settle } from "./minidom.js";

/**
 * The help-line guard for the office screens (helpguard.ts): Company, Staff and a person's page, the Dealer, Finance and
 * its sheets, Business, the Logbook, the Economy, and the brokerage's start, desk, carriers, money and sheets. Each is
 * drawn from one practice world (a fleet start at Dallas, with a hire and a brokerage formed along the way), as the
 * player sees it: a screen under More with its Back to More above it (ui/Rack.tsx), a sheet with its Close. Where a
 * screen has more than one state behind its own buttons, the show presses its way through them and checks each.
 */

type G = Awaited<ReturnType<typeof TestGame.create>>;
let g: G;
const broker = GAME_CONFIG.brokerage as { enabled: boolean };
const was = { brokerage: broker.enabled, game: S.game };

beforeAll(async () => {
  broker.enabled = true;
  g = await TestGame.create(undefined, undefined, 11);
  const c = g.join("Mesa Lantern Freight", "fleet", "DAL")!;
  g.w.ledger.post(g.w.t, "faucet:test", companyAccount(c.id), 120_000, "test");
  S.game = g as never;
}, 180_000);
afterAll(() => {
  broker.enabled = was.brokerage;
  S.game = was.game;
  S.person = { id: null, back: null };
});

/** A screen under More, as the frame draws it: its Back to More, then the screen. */
const underMore = (screen: ComponentChild): ComponentChild => h(Fragment, null, h(BackRow, { to: "More", onBack: () => undefined }), screen);
/** Fails now, with the screen's state named, for a control with no line (the guard checks the last state itself). */
const clean = (root: MiniEl, state: string): void => expect(faults(root), state).toEqual([]);
const carrier = () => g.carrier!;
/** A drawn tree's words, in page order. */
const words = (n: MiniNode): string => (n instanceof MiniEl ? n.childNodes.map(words).join(" ") : String(n.data)).replace(/\s+/g, " ");
/** The fix round's three optional roles (labor.managers.roles), each with the words its card and page give it. */
const ROLES = ["salesRep", "securityManager", "ceo"] as const;

const SCREENS: Screen[] = [
  {
    name: "Company: the yard, the records, the trophies, the folds and the policy",
    show: (root) => {
      draw(root, underMore(h(Company, null)));
      expect(byKey(root, "company.bay")).toBeTruthy();
      expect(byKey(root, "company.policy.set")).toBeTruthy();
    },
    back: "back",
    note: ["company", "company.safety", "company.policy"],
  },
  {
    name: "Staff: the roster, an empty seat, the hall by role, dispatch and auto-staff",
    show: async (root) => {
      const c = carrier();
      // One hire, so the roster has a person with pay, seat and letting go.
      const d = poolOf(g.w, "dispatcher").sort((a, b) => a.id - b.id)[0]!;
      expect(g.act({ type: "offer_staff", staffId: d.id, pay: Math.max(askOf(g.w, c, d), payFloor(g.w, d, c)) }).ok).toBe(true);
      draw(root, underMore(h(Staff, null)));
      expect(byKey(root, "staff.seatHire")).toBeTruthy();
      expect(byKey(root, "staff.manage")).toBeTruthy();
      for (const role of ["dispatcher", "poach", "driver"]) {
        clean(root, `the hall: ${role}`);
        press(byKey(root, `staff.role.${role}`));
        await settle();
      }
      press(byKey(root, "staff.more"));
      await settle();
    },
    back: "back",
    note: "staff",
  },
  {
    name: "Staff: the Managers filter with auto-staff on, and a card of each role that is yours to choose",
    show: async (root) => {
      const c = carrier();
      expect(g.act({ type: "set_auto_staff", on: true }).ok).toBe(true);
      draw(root, underMore(h(Staff, null)));
      press(byKey(root, "staff.role.manager"));
      await settle();
      clean(root, "the hall: managers, auto-staff on");
      const text = words(root);
      expect(text).toContain(STAFF.autoStaffManagers);
      for (const k of ROLES) {
        expect(poolOf(g.w, k).length, k).toBeGreaterThan(0);
        expect(text, k).toContain(PEOPLE.role[k]!);
        expect(text, k).toContain(roleDoes(g.w, k));
      }
      // Page batch P85b, item 4: each candidate's card draws its role's line once (its standout, else under Terms).
      const cards = all(root).filter((e) => e.localName === "article" && (e.getAttribute("class") ?? "").split(" ").includes("cand"));
      expect(cards.length).toBeGreaterThan(0);
      for (const card of cards)
        for (const k of [...ROLES, "opsManager", "maintManager"] as const) {
          const said = roleDoes(g.w, k);
          expect(card.textContent.split(said).length - 1, `${k} on ${card.textContent.slice(0, 30)}`).toBeLessThanOrEqual(1);
        }
      expect(g.act({ type: "set_auto_staff", on: false }).ok).toBe(true);
      expect(c.autoStaff).toBe(false);
      draw(root, underMore(h(Staff, null)));
      await settle();
      expect(words(root)).not.toContain(STAFF.autoStaffManagers);
    },
    back: "back",
    note: "staff",
  },
  {
    name: "A hired sales rep's, security manager's and chief executive's own page: the role named, what they do; a second chief executive's Confirm says the first one's skill is all that counts",
    show: async (root) => {
      const c = carrier();
      const framed = (): ComponentChild => h(Fragment, null, h(ScreenBack, { tab: "staff" }), h(Staff, null));
      for (const k of ROLES) {
        const s = poolOf(g.w, k).sort((a, b) => a.id - b.id)[0]!;
        expect(g.act({ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(g.w, c, s), payFloor(g.w, s, c)) }).ok, k).toBe(true);
        expect(s.status).toBe("employed");
        S.person = { id: s.id, back: "staff" };
        draw(root, framed());
        await settle();
        clean(root, `the page of a hired ${k}`);
        const text = words(root);
        expect(text, k).toContain(PEOPLE.role[k]!);
        expect(text, k).toContain(roleDoes(g.w, k));
      }
      S.person = { id: null, back: null };
      draw(root, underMore(h(Staff, null)));
      press(byKey(root, "staff.role.manager"));
      await settle();
      const ceo = (g.w.staffByCompany.get(c.id) ?? []).find((s) => s.kind === "ceo" && s.status === "employed")!;
      const other = poolOf(g.w, "ceo")[0]!;
      const hire = all(root).find((e) => e.getAttribute("data-help") === "staff.hire" && e.getAttribute("data-help-arg") === other.name);
      expect(hire, "a pool chief executive's Hire").toBeTruthy();
      press(hire!);
      await settle();
      expect((S.confirm as { risk?: string | null } | null)?.risk ?? "").toContain(STAFF.secondCeo(ceo.name));
      S.confirm = null;
    },
    back: "back",
    note: "staff",
  },
  {
    name: "A person's page: a hire's, and the owner's (the frame's Back goes to Staff, or where the page was opened from)",
    show: async (root) => {
      const c = carrier();
      const team = g.w.staffByCompany.get(c.id)!;
      const owner = team.find((s) => s.owner)!;
      const framed = (): ComponentChild => h(Fragment, null, h(ScreenBack, { tab: "staff" }), h(Staff, null));
      S.person = { id: owner.id, back: "staff" };
      draw(root, framed());
      expect(backs(root).map((b) => b.getAttribute("data-help-arg"))).toEqual(["Staff"]);
      clean(root, "the owner's page");
      const hire = team.find((s) => !s.owner)!;
      S.person = { id: hire.id, back: "fleet" };
      draw(root, framed());
      await settle();
      expect(backs(root).map((b) => b.getAttribute("data-help-arg"))).toEqual(["Trucks"]);
      expect(byKey(root, "person.leave")).toBeTruthy();
    },
    back: "back",
    note: "person",
  },
  {
    name: "Dealer: each floor, the showroom's buy and pay, the folds, trailers and facilities",
    show: async (root) => {
      S.person = { id: null, back: null };
      paperCanvas();
      draw(root, underMore(h(Dealer, null)));
      const floors = all(root)
        .map((e) => e.getAttribute("data-help") ?? "")
        .filter((k) => k.startsWith("dealer.floor."));
      expect(floors.length).toBeGreaterThan(1);
      for (const f of floors) {
        press(byKey(root, f));
        await settle();
        clean(root, f);
      }
      // Page batch P85a, item 10: the line of what limits the fleet names its help line, in its fold and, at the limit, in
      // the open (ui/Caps.tsx CapsLine).
      expect(byKey(root, "caps.line"), "the limits line in its fold").toBeTruthy();
      const company = g.w.cfg.company as { maxTrucks: number };
      const max = company.maxTrucks;
      try {
        company.maxTrucks = (g.w.trucksByCompany.get(carrier().id) ?? []).length;
        draw(root, underMore(h(Dealer, null)));
        await settle();
        const caps = byKey(root, "caps.line");
        expect(caps, "the limits line at the limit").toBeTruthy();
        expect((caps.getAttribute("class") ?? "").split(" ")).toContain("warn");
        clean(root, "at the truck limit");
      } finally {
        company.maxTrucks = max;
      }
      draw(root, underMore(h(Dealer, null)));
      await settle();
      press(byKey(root, "dealer.floor.new"));
      await settle();
      const loan = byKey(root, "shop.payLoan");
      if (loan) {
        press(loan);
        await settle();
        expect(byKey(root, "shop.loanTerms")).toBeTruthy();
      }
    },
    back: "back",
    note: "market",
  },
  {
    name: "Finance: getting paid, credit, loans, staking",
    show: (root) => {
      draw(root, underMore(h(Finance, null)));
      expect(byKey(root, "finance.pay.quick")).toBeTruthy();
    },
    back: "back",
    note: "finance",
  },
  {
    name: "Finance: the factoring contract's sheet, with its Close",
    show: async (root) => {
      draw(root, h(Finance, null));
      press(byKey(root, "finance.pay.factor"));
      await settle();
      expect(byKey(root, "finance.sign")).toBeTruthy();
      expect(byKey(root, "finance.notNow")).toBeTruthy();
    },
    back: "close",
    note: "finance.factor",
  },
  {
    name: "Finance: a stake's sheet, with its Close",
    show: async (root) => {
      draw(root, h(Finance, null));
      const fold = byKey(root, "finance.stakeQuiet");
      expect(fold ?? byKey(root, "finance.stake")).toBeTruthy();
      const stake = byKey(root, "finance.stake");
      if (stake) {
        press(stake);
        await settle();
        expect(byKey(root, "finance.stakeGo")).toBeTruthy();
      } else {
        // Far from the cap with nothing staked, staking is one fold; the sheet is the factoring one's twin.
        press(byKey(root, "finance.pay.factor"));
        await settle();
      }
    },
    back: "close",
    // The stake's sheet or, far from the cap, the factoring one's twin: Finance.tsx SHEET_NOTE names each (help-screens.test.ts).
    note: null,
  },
  {
    name: "Business: the place, the next step, upgrades, the sites, for sale and the small print",
    show: (root) => {
      paperCanvas();
      draw(root, underMore(h(Business, null)));
      expect(byKey(root, "business.city")).toBeTruthy();
    },
    back: "back",
    note: "business",
  },
  {
    name: "Logbook",
    show: (root) => {
      draw(root, underMore(h(Logbook, null)));
    },
    back: "back",
    note: "logbook",
  },
  {
    name: "Economy, with the CB's lines",
    show: (root) => {
      draw(root, underMore(h(Economy, null)));
      expect(byKey(root, "economy.cb")).toBeTruthy();
    },
    back: "back",
    note: "economy",
  },
  {
    name: "Brokerage: the start, its terms and fine print",
    show: (root) => {
      if (g.w.ladder) g.w.ladder.brokerage = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
      draw(root, underMore(h(BrokerageTab, null)));
      expect(byKey(root, "broker.start")).toBeTruthy();
      expect(byKey(root, "broker.vet.strict")).toBeTruthy();
    },
    back: "back",
    note: "brokerage",
  },
  {
    name: "Brokerage: the carrier's view of it, with the way to its desk",
    show: (root) => {
      const capital = g.w.cfg.token.staking.roles.broker + g.w.cfg.permits.brokerLicenseRenewalFd + 5_000;
      expect(g.act({ type: "form_brokerage", name: "Mesa Lantern Logistics", capitalFd: capital }, "carrier").ok).toBe(true);
      draw(root, underMore(h(BrokerageTab, null)));
      expect(byKey(root, "broker.frontGo")).toBeTruthy();
    },
    back: "back",
    note: "brokerage.owned",
  },
  {
    name: "Brokerage: the desk",
    show: (root) => {
      g.inView = "brokerage";
      draw(root, h(Book, null));
      g.inView = "carrier";
    },
    back: null,
    note: "book",
  },
  {
    name: "Brokerage: the desk with an offer, a tender and a posted load, and the tender's sheet",
    show: async (root) => {
      const b = g.brokerage!;
      const c = carrier();
      const [held, tendered, posted] = [...g.w.loads.values()].filter((l) => l.status === "open" && l.shipperId === null).slice(0, 3);
      for (const l of [held!, tendered!, posted!]) l.brokerId = b.id;
      held!.hold = { brokerId: b.id, until: g.w.t + 600, declinable: true };
      tendered!.tenderedTo = c.id;
      tendered!.ownTenderRate = 2.48;
      g.inView = "brokerage";
      draw(root, h(Book, null));
      expect(byKey(root, "broker.post")).toBeTruthy();
      clean(root, "the desk");
      const tender = all(root).find((e) => e.getAttribute("data-help") === "broker.tender" && e.getAttribute("disabled") === null && e.getAttribute("aria-disabled") !== "true");
      if (tender) {
        press(tender);
        await settle();
        expect(byKey(root, "broker.tenderSend")).toBeTruthy();
        expect(backs(root).length).toBe(1);
      } else {
        // No truck of the carrier can take these loads: the desk leaves the tender out and says why once above the offers;
        // the sheet is checked on Money instead.
        expect(byKey(root, "broker.tender")).toBeFalsy();
        press(byKey(root, "broker.decline"));
        await settle();
        draw(root, h(BrokerMoney, null));
        press(byKey(root, "broker.moveLink"));
        await settle();
      }
    },
    back: "close",
    // The tender's sheet stands in the desk's place, or Money's Move money where no truck can take these loads.
    note: null,
  },
  {
    name: "Brokerage: carriers, who may haul and the standing terms",
    show: (root) => {
      g.inView = "brokerage";
      draw(root, h(Carriers, null));
      expect(byKey(root, "broker.save")).toBeTruthy();
    },
    back: null,
    note: "carriers",
  },
  {
    name: "Company, as the brokerage's own office",
    show: (root) => {
      g.inView = "brokerage";
      draw(root, underMore(h(Company, null)));
      expect(byKey(root, "company.creditGo")).toBeTruthy();
    },
    back: "back",
    note: "broker.company",
  },
  {
    name: "Brokerage: its Money, the bond and Move money",
    show: (root) => {
      g.inView = "brokerage";
      draw(root, h(BrokerMoney, null));
      expect(byKey(root, "broker.bondPost")).toBeTruthy();
    },
    back: null,
    note: "broker.money",
  },
  {
    name: "Brokerage: Move money's sheet, with its Close",
    show: async (root) => {
      g.inView = "brokerage";
      draw(root, h(BrokerMoney, null));
      press(byKey(root, "broker.moveLink"));
      await settle();
      expect(byKey(root, "broker.moveGo")).toBeTruthy();
      expect(byKey(root, "broker.swap")).toBeTruthy();
      g.inView = "carrier";
    },
    back: "close",
    note: "broker.money",
  },
];

describe("help lines: the office screens", () => guardScreens(SCREENS, []));
