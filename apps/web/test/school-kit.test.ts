import "./seed.js";
import { writeFileSync } from "node:fs";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { addTruck, applyAction, companyAccount, feeState, formCompany, newStaff, seatDriver, type Company, type Truck, type World } from "@lanes/engine";
import { HAUL } from "../src/copy-haul.js";
import { GAME_CONFIG, joinCompany, newWorld, RULESET, TestGame } from "../src/game.js";
import { backhaulShown } from "../src/haulwords.js";
import { isHelpKey } from "../src/helplines.js";
import { intelRows } from "../src/intel.js";
import { worldMark } from "../src/onboard.js";
import { canRival, resetKeptForTests, rivalsOf, swapRival } from "../src/rivals.js";
import { S } from "../src/state.js";
import { COURSES, lessonById } from "../src/school/catalog.js";
import { clock, did, fig, go, keyAt, keyOf, loadIs, moreTile, place, refold, unfoldIn, type Check, type Ctx, type Opener, type Target } from "../src/school/kit.js";
import { barPercents, Picture } from "../src/school/Picture.js";
import { placeOf, places } from "../src/school/places.js";
import { leaveLesson, running, startLesson } from "../src/school/run.js";
import { MapView } from "../src/ui/MapRegion.js";
import { cheapOutHelp } from "../src/ui/LimitsUI.js";
import { Nav, RackBody } from "../src/ui/Rack.js";
import { feesPageOpen } from "../src/ui/FeeNotice.js";
import { TopBar } from "../src/ui/TopBar.js";
import { all, draw, MiniEl, settle, withMiniDom } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The writers' kit's table of places (school/places.ts): every row's opener, run in seeded test worlds at a phone's width
 * and a laptop's, brings its key's control onto the page (in no fold left shut), or says it can't (returns false). And no
 * lesson's show step names a key the table doesn't know without an opener of its own.
 */

// The icons paint on a canvas: here a canvas takes the paint and keeps none of it (as help-lines-world.test.ts).
const ctx2d: unknown = new Proxy(
  {},
  {
    get: (_t, k) =>
      k === "measureText" ? () => ({ width: 0 }) : k === "getImageData" || k === "createImageData" ? () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) : typeof k === "string" && /^create.*(Gradient|Pattern)$/.test(k) ? () => ({ addColorStop: () => undefined }) : () => undefined,
    set: () => true,
  },
);
const proto = MiniEl.prototype as unknown as Record<string, unknown>;
proto.getContext = () => ctx2d;
proto.toDataURL ??= () => "data:,";
const glob = globalThis as Record<string, unknown>;
for (const k of ["HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement"]) glob[k] ??= class {};
// A pay card listens on the page itself for its keys (ui/panels/Rolling.tsx): here nothing is heard.
glob.addEventListener ??= () => undefined;
glob.removeEventListener ??= () => undefined;

const mem = new Map<string, string>();
beforeAll(() => {
  const gl = globalThis as { localStorage?: unknown };
  if (!gl.localStorage) gl.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
});

// The page state an opener may move, put back after each row (the runner does the same at Leave: run.ts restore).
const KEEP = ["game", "tab", "sheet", "openLoad", "selTruck", "person", "intel", "guidePage", "limitsSheet", "waysOut", "ladder", "entry", "selHub", "dealerFocus", "ratesEq", "delivered", "paidQueue", "payEach", "result", "cityView", "buyMode", "hallRole"] as const;
const bag = S as unknown as Record<string, unknown>;
const snap = (): Record<string, unknown> => Object.fromEntries(KEEP.map((k) => [k, k === "game" ? bag[k] : structuredClone(bag[k])]));
const first = snap();
afterEach(() => {
  if (running()) leaveLesson();
  refold();
  Object.assign(S, first);
});
afterAll(() => Object.assign(S, first));

// --- The worlds -----------------------------------------------------------------------------------------------------------

interface World0 {
  name: string;
  g: TestGame;
  /** Sets the world's page state up (the company in view, a pay card...), before each row. */
  ready: () => void;
  /** Puts back what `ready` changed in the world itself, after each row. */
  leave?: () => void;
}
const LAX = "LAX";
const cash = (g: TestGame, c: Company, fd: number) => g.w.ledger.post(g.w.t, "faucet:test", companyAccount(c.id), fd, "test");

let worlds: World0[] = [];
const late = { t: 0, launch: null as number | null, ladder: {} as Record<string, number | null> };
const trouble = { truck: null as Truck | null, defects: 0, driver: 0, status: "active" as Company["authority"]["status"] };
/** Who the walk's worlds are seen through: a new company, a fleet, a company of one truck, and a brokerage. */
interface Cast {
  mine: Company;
  big: Company;
  small: Company;
  broker: Company;
}
beforeAll(async () => {
  // One test world, warmed as the page warms it (about ten days): a new company at Los Angeles joins it; the game's own
  // companies have trucks, people and a history by then. A company of the game's is seen as the player's for the screens
  // that need a fleet (the page reads it as any other). Before the join, the same world stands for the hub choice.
  const g = await TestGame.create(undefined, undefined, 7_141, GAME_RUN);
  const ownedBy = (c: Company) => g.w.trucksByCompany.get(c.id)?.length ?? 0;
  const carriers = [...g.w.companies].filter((c) => c.role === "carrier");
  const big = carriers.filter((c) => ownedBy(c) >= 3).sort((a, b) => ownedBy(b) - ownedBy(a))[0]!;
  const small = carriers.find((c) => c !== big && ownedBy(c) === 1)!;
  const broker = [...g.w.companies].find((c) => c.role === "broker")!;
  const mine = g.join("Mesa Lantern Freight", "oo", LAX)!;
  worlds = playWorlds(g, { mine, big, small, broker });
  cash(g, mine, 400_000);
  cash(g, big, 2_000_000);
  worlds.push(...(await liveWorlds()));
  worlds.push(...feeWorlds());
}, 300_000);

/** The states of play the table is walked in, in one world: `tag` goes before each one's name. */
function playWorlds(g: TestGame, { mine, big, small, broker }: Cast, tag = ""): World0[] {
  const view = (c: Company | null) => () => {
    g.player = c;
    g.inView = "carrier";
    S.game = g as never;
  };
  const line = { load: 2_000, settlement: 0, fuel: 400, tolls: 20, driver: 0, upkeep: 60, lessor: 0, held: 0, draw: 0, detention: 0, detentionAt: { pickupH: 0, deliveryH: 0 }, yours: 1_520 };
  const card = (c: Company, k: string) => ({ from: "Fresno", to: "Reno", lateH: 0, line, paid: "Paid on delivery.", hiredDriver: null, truckId: g.w.trucksByCompany.get(c.id)![0]!.id, key: k });
  const out: World0[] = [
    { name: "before a company", g, ready: () => (view(null)(), (S.entry = { ...S.entry, stage: "home", hub: null, rings: null })) },
    { name: "a new company, first load locked", g, ready: () => (view(mine)(), (mine.firstHandBidDay = null)) },
    { name: "a new company, unlocked", g, ready: () => (view(mine)(), (mine.firstHandBidDay = 0)) },
    { name: "a fleet", g, ready: view(big) },
    {
      name: "a fleet, pay cards and a lost bid waiting",
      g,
      ready: () => {
        view(big)();
        S.delivered = card(big, "a") as never;
        S.paidQueue = [card(big, "b"), card(big, "c"), card(big, "d")] as never;
        S.result = { won: false, from: "Fresno", to: "Reno", rate: 2.4, winning: 2.3, be: 1.9, total: 1, seen: false, winnerId: small.id };
      },
    },
    { name: "one truck, one pay card waiting", g, ready: () => (view(small)(), (S.delivered = card(small, "one") as never)) },
    { name: "a company of one truck", g, ready: view(small) },
    {
      // A month on, the token live and the ladder's layers open (the news, the logbook, businesses, the brokerage): the
      // world's clock and ladder moved for the row and put back after it.
      name: "a fleet a month on, every layer open",
      g,
      ready: () => {
        view(big)();
        late.t = g.w.t;
        late.launch = g.w.token.launchDay;
        late.ladder = { ...g.w.ladder };
        g.w.t += 21 * g.w.cfg.time.gameMinutesPerDay;
        g.w.token.launchDay = 0;
        for (const k of Object.keys(g.w.ladder) as (keyof typeof g.w.ladder)[]) g.w.ladder[k] ??= 0;
      },
      leave: () => {
        g.w.t = late.t;
        g.w.token.launchDay = late.launch;
        Object.assign(g.w.ladder, late.ladder);
      },
    },
    {
      // Its rivals are the first carriers on Intel's list, so the first it could race is one already.
      name: "a company whose rivals head Intel's list",
      g,
      ready: () => {
        view(small)();
        const scope = worldMark(g.w, small, "rivals");
        const [a, b, c] = intelRows(g.w).filter((r) => canRival(small, r.c)).map((r) => r.c.id) as [number, number, number];
        swapRival(scope, [a, b, c], 0, a);
      },
      leave: () => {
        localStorage.removeItem("lanes.rivals.v1");
        resetKeptForTests();
      },
    },
    {
      // Trouble: the authority revoked, a bid won (put back after the row).
      name: "a fleet in trouble",
      g,
      ready: () => {
        view(big)();
        trouble.status = big.authority.status;
        big.authority.status = "revoked";
        S.result = { won: true, from: "Fresno", to: "Reno", rate: 2.4, winning: 2.4, be: 1.9, total: 1_400, seen: false };
      },
      leave: () => {
        big.authority.status = trouble.status;
      },
    },
    {
      // A new company whose truck has lost its driver before the first load (More opens, its other screens still locked) and
      // has defects to fix.
      name: "a new company, its seat empty",
      g,
      ready: () => {
        view(mine)();
        mine.firstHandBidDay = null;
        const t = g.w.trucksByCompany.get(mine.id)![0]!;
        trouble.truck = t;
        trouble.driver = t.driverId;
        trouble.defects = t.defects;
        t.driverId = 0;
        t.defects = 2;
      },
      leave: () => {
        trouble.truck!.driverId = trouble.driver;
        trouble.truck!.defects = trouble.defects;
      },
    },
    {
      name: "a fleet with a brokerage of its own",
      g,
      ready: () => {
        view(big)();
        g.brokerage = broker;
      },
      leave: () => {
        g.brokerage = undefined as never;
        g.inView = "carrier";
      },
    },
  ];
  return out.map((x) => ({ ...x, name: tag + x.name }));
}

/** The same states on the page's own config (packages/config/src/live.ts), in a world of people's companies: every row is walked there too. */
const LIVE = "live config: ";
async function liveWorlds(): Promise<World0[]> {
  const g = await TestGame.create(undefined, undefined, 7_145, GAME_CONFIG);
  const w = g.w;
  const home = GAME_CONFIG.freight.openMap.start[0]!;
  const [small] = [...w.companies].filter((c) => c.role === "carrier");
  // A person's fleet, its authority filed: trucks of its own beside the one it started with, two of them with a hired driver.
  const big = joinCompany(w, "test", "Copper Basin Lines", home, "oo")!;
  cash(g, big, 2_000_000);
  expect(applyAction(w, big.id, { type: "pay_fee", in: "fd", file: true })).toEqual({ ok: true });
  big.firstHandBidDay = 0;
  big.delivered = 20;
  for (let i = 0; i < 3; i++) {
    const t = addTruck(w, big, "owned", "workhorse", "van", false, { odometer: 150_000, milesSinceRebuild: 20_000, builtDay: -400 });
    if (i === 2) break;
    const s = newStaff(w, "driver", 0.6, 0.6);
    s.status = "employed";
    s.companyId = big.id;
    s.pay = 0.6;
    w.staffByCompany.get(big.id)!.push(s);
    seatDriver(w, s, t);
  }
  const mine = g.join("Mesa Lantern Freight", "oo", home)!;
  cash(g, mine, 400_000);
  const broker = formCompany(w, { name: "Salt Flat Logistics", role: "broker", homeHubId: home, strategy: "player:test", human: true, orders: [], freePath: false });
  return playWorlds(g, { mine, big, small: small!, broker }, LIVE);
}

/**
 * A world with the company fees on (the page's own config), a person's company in it since this morning. Its fee account is
 * set to a state the fees' screens draw for the row and put back after it: calm, its switch off, a bill unpaid, closed for
 * unpaid fees with its way back open. Every row is walked in these too.
 */
type Account = NonNullable<World["fees"]>["co"][number];
const FEES_ON = "a company with the fees on";
/** The rows of the fees' own controls. */
const FEE_ROWS = ["fees.card", "fees.cashOff", "fees.cashOn", "fees.weeks", "fees.ahead", "fees.payNow", "fees.comeBack", "sale.file", "sale.potFold"] as const;
function feeWorlds(): World0[] {
  const w = newWorld(7_143, GAME_CONFIG, "test");
  const make = TestGame as unknown as new (log: unknown, w: World) => TestGame;
  const g = Reflect.construct(make, [{ v: 1, ruleset: RULESET, seed: 7_143, name: "", start: "oo", hub: "", t: w.t, acts: [] }, w]) as TestGame;
  for (let h = 0; h < 6; h++) g.stepHour();
  const c = g.join("Mesa Lantern Freight", "oo", GAME_CONFIG.freight.openMap.start[0]!)!;
  cash(g, c, 50_000);
  const day = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const bill = w.cfg.token.fees.weekUsd;
  let was: { account: Account; status: Company["authority"]["status"]; bid: Company["firstHandBidDay"] } | null = null;
  const at = (name: string, set: (a: Account) => void, status: Company["authority"]["status"] = c.authority.status, bid: number | null = 0): World0 => ({
    name,
    g,
    ready: () => {
      g.player = c;
      g.inView = "carrier";
      S.game = g as never;
      const a = w.fees!.co[c.id]!;
      was = { account: structuredClone(a), status: c.authority.status, bid: c.firstHandBidDay };
      set(a);
      c.authority.status = status;
      c.firstHandBidDay = bid;
    },
    leave: () => {
      w.fees!.co[c.id] = was!.account;
      c.authority.status = was!.status;
      c.firstHandBidDay = was!.bid;
    },
  });
  return [
    at(FEES_ON, () => undefined),
    at("the fees on, first load locked", () => undefined, undefined, null),
    at("the fees on, bills waiting for a press, authority filed", (a) => ((a.cashOff = true), (a.auth = true))),
    at("the fees on, a bill unpaid", (a) => ((a.dueUsd = bill), (a.unpaid = 1), (a.bills = [[bill, day]]))),
    at("closed for unpaid fees, its way back open", (a) => ((a.closed = true), (a.shut = true), (a.owed = [[bill, day - 60], [bill, day - 32]])), "revoked"),
  ];
}

const ctx = (): Ctx => ({ cfg: S.game?.w.cfg ?? GAME_RUN, w: S.game?.w ?? null, c: S.game?.player ?? null, live: false });

/** The page as the game draws it: the bar, the nav, the map, the panel (with its sheets). */
function page(root: MiniEl): void {
  (document as unknown as { body: MiniEl }).body = root;
  draw(root, h("div", null, h(TopBar, null), h(MapView, null), h(RackBody, null), h(Nav, null)));
}
/** Whether an element shows: no closed fold above it (a fold's own summary shows while it is shut). */
function shown(el: MiniEl): boolean {
  for (let p = el.parentNode, child: MiniEl = el; p; child = p, p = p.parentNode) if (p.localName === "details" && !p.open && !(child.localName === "summary")) return false;
  return true;
}
const onPage = (root: MiniEl, key: string): boolean => all(root).some((e) => e.getAttribute("data-help") === key && shown(e));

/** The small window has no timers of its own: the page's clocks get the test's (they never fire before the row is done). */
function timers(): void {
  const win = window as unknown as Record<string, unknown>;
  win.setInterval = setInterval;
  win.clearInterval = clearInterval;
}
/** Runs an opener in the world in view and draws the page; null when it said no, else whether the key shows. */
async function tryOpen(root: MiniEl, o: Opener, key: string): Promise<boolean | null> {
  if (!o.open(ctx())) return null;
  page(root);
  await settle();
  // The lesson layer opens the opener's folds as they are drawn (school/LessonCard.tsx): outer first, a redraw between.
  for (let i = 0; i < 3; i++) {
    if (!unfoldIn(o.unfold, all(root))) break;
    page(root);
    await settle();
  }
  return onPage(root, key);
}

const WIDTHS = [375, 1280] as const;
/** The rows whose control some world showed, at either width (the walks below fill it). */
const openSomewhere = new Set<string>();
/** The rows whose place (the control, or its anchor) some world opened. */
const openedSomewhere = new Set<string>();
const REPORT = process.env.LANES_KIT_REPORT;

describe("the kit's table of places", () => {
  it("knows every key once, each a key of the help registry, its alternatives too", () => {
    const keys = places().map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const r of places()) {
      expect(isHelpKey(r.key), r.key).toBe(true);
      for (const a of r.alt ?? []) expect(isHelpKey(a), `${r.key} alt ${a}`).toBe(true);
      // A row with no opener says why.
      if (!r.open) expect(!!r.why, r.key).toBe(true);
    }
    // The writers' table (school-kit-api.md), written from the rows when asked.
    if (REPORT)
      writeFileSync(
        `${REPORT}-table.md`,
        places()
          .map((r) => `| \`${r.key}\` | ${r.open ? `\`${r.open.id}\`${r.open.unfold?.length ? ` (opens ${r.open.unfold.map((k) => `\`${k}\``).join(", ")})` : ""}` : "none"} | ${r.when ?? (r.why ? r.why : "always")}${r.anchor ? ` (the guard checks its place, \`${r.anchor}\`)` : ""}${RARE.has(r.key) ? " (no guard world has it)" : ""} | ${(r.alt ?? []).map((k) => `\`${k}\``).join(", ")} |`)
          .join("\n"),
      );
  });

  for (const width of WIDTHS)
    it(`every opener, at ${width} px, brings its key's control onto the page or says it can't`, async () => {
      const faults: string[] = [];
      const seen = new Map<string, string[]>();
      await withMiniDom(
        async (root) => {
          timers();
          for (const wd of worlds)
            for (const r of places()) {
              Object.assign(S, first);
              refold();
              wd.ready();
              let got: boolean | null;
              let anchored = false;
              try {
                got = await tryOpen(root, go.to(r.key), r.key);
                // A row whose control stands on a condition its screen keeps (its anchor): the place opened is enough.
                anchored = got === false && !!r.anchor && onPage(root, r.anchor);
              } finally {
                wd.leave?.();
              }
              if (got) openSomewhere.add(r.key);
              if (got || anchored) openedSomewhere.add(r.key);
              seen.set(r.key, [...(seen.get(r.key) ?? []), `${wd.name}: ${got === null ? "-" : got ? "shown" : anchored ? "place" : "MISSING"}`]);
              if (got === false && !anchored) faults.push(`${r.key} in "${wd.name}": its opener said yes, and the control isn't on the page`);
            }
        },
        { width },
      );
      if (REPORT) writeFileSync(`${REPORT}-${width}.txt`, [...seen].map(([k, v]) => `${k}\t${v.join(" | ")}`).join("\n"));
      expect(faults).toEqual([]);
    }, 300_000);

  it("every row's opener brings its control up in one world or another (none is shut everywhere by mistake)", () => {
    const never = places()
      .filter((r) => r.open && !openSomewhere.has(r.key) && !(r.anchor && openedSomewhere.has(r.key)) && !RARE.has(r.key))
      .map((r) => r.key);
    expect(never).toEqual([]);
    // A row the guard's worlds don't show is listed as rare with its reason, and its place still opens somewhere where it has one.
    for (const k of RARE.keys()) expect(placeOf(k), k).toBeTruthy();
  });
});

/**
 * Rows whose control the guard's worlds don't reach: each needs a state only play makes (a bid out, a loan, a truck sat for
 * days, an offer from a rival...), and making it here would mean orders in the world. Their openers return false in every
 * world above, as their condition says (the walks check that), and the writers' table gives the condition in words.
 */
const RARE = new Map<string, string>([
  ["board.bidOut", "a bid by hand out"],
  ["board.takeBack", "a bid by hand out"],
  ["ways.runHome", "an idle truck away from home whose ways out include home"],
  ["ways.book", "a truck sat idle for days, its card offering a load to book"],
  ["ways.bid", "a truck sat idle for days, its card offering a bid by hand"],
  ["ways.order", "a truck sat idle for days, its card offering a change to the orders"],
  ["truck.rebuild", "an owned idle truck worn to the rebuild's line"],
  ["truck.sell", "an owned idle or parked truck beside another"],
  ["truck.returnLease", "a leased truck idle past its least term"],
  ["truck.keepLoad", "a breakdown's ask on a booked load"],
  ["truck.callOffHome", "days off ordered and not yet begun"],
  ["pay.nextLoad", "a delivery whose truck has a next load in view"],
  ["needs.letBid", "a truck idle a round after the first bid by hand, the dispatcher off"],
  ["call.why", "a call the dispatcher puts to the player"],
  ["call.book", "a call the dispatcher puts to the player"],
  ["call.bid", "a call the dispatcher puts to the player, a bid by hand its road"],
  ["call.home", "a call the dispatcher puts to the player, home its road"],
  ["call.leave", "a call the dispatcher puts to the player"],
  ["tender.accept", "a load tendered to the company"],
  ["money.ahead", "cash heading under zero before invoices land"],
  ["goals.row", "a carrier past its first three loads"],
  ["needs.money", "cash short of the weekly bills"],
  ["top.costChip", "a cost leaving in the last 1.6 s"],
  ["cashnow.open", "an invoice waiting to be cashed"],
  ["finance.borrow", "an owned truck with room to borrow on"],
  ["finance.payOff", "a truck loan"],
  ["finance.cure", "a truck loan in default"],
  ["contract.sign", "a contract offered"],
  ["staff.seatPick", "a hired driver with no seat and an open one"],
  ["staff.coDrive", "a hired driver free to co-drive"],
  ["staff.send", "a hired driver who can ride the bus to a truck"],
  ["person.match", "an offer from another company to a hire"],
  ["yard.hook", "an owned truck idle at the home yard with a spare trailer"],
  ["yard.rent", "an owned idle truck"],
  ["yard.offerLease", "an owned idle truck beside another"],
  ["econ.read", "a month's economy report out"],
  ["logbook.boost", "the token live with a logbook of the company's own"],
  ["standing.callOpen", "a first call from a market where the company's standing reached its tier"],
  ["shop.leaseTake", "another carrier's truck offered for lease"],
  ["guide.wiki", "a build that links the wiki (a test page has no wiki address)"],
]);

describe("the lessons and the table", () => {
  for (const width of WIDTHS)
    it(`the steps on the Cheap way out ring its box and say what it does there, with the backhaul rule on and off, at ${width} px`, async () => {
      await withMiniDom(
        async (root) => {
          timers();
          for (const [name, rule] of [["a new company, unlocked", false], [`${LIVE}a new company, unlocked`, true]] as const)
            for (const id of ["more-rules", "the-way-out"]) {
              Object.assign(S, first);
              refold();
              worlds.find((x) => x.name === name)!.ready();
              const x = ctx();
              expect(backhaulShown(x.w!)).toBe(rule);
              const st = lessonById(id)!.steps.find((y) => y.kind === "show" && [y.target].flat().includes("desk.cheapOut"))!;
              if (st.kind !== "show") throw new Error(id);
              const box = cheapOutHelp(x.w!);
              expect(await tryOpen(root, st.open!, box), `${id} in "${name}"`).toBe(true);
              expect([st.target].flat().filter((k) => onPage(root, k as string))).toEqual([box]);
              const say = typeof st.say === "function" ? st.say(x) : st.say;
              // With the rule on: what the box's own lines say (help/desk.ts, copy-haul.ts), and no figure of the other rule's.
              if (rule) {
                expect(root.textContent).toContain(HAUL.cheapOutRule);
                expect(HAUL.cheapOutRule).toContain("asks for the most that load will pay, and it never takes one that costs more than driving there empty");
                expect(say).toMatch(/nothing booked/);
                expect(say).toContain("the most that load will pay");
                expect(say).toMatch(/never (more than driving there empty|loses more than an empty run there)/);
                expect(say).not.toContain("under break-even");
              } else expect(say).toContain(`${fig.pct(x.cfg.dispatcher.limits.cheapOutShare)} under`);
            }
        },
        { width },
      );
    });

  it("Make it a rival: the opener takes a carrier that isn't a rival yet, and says no once each one is", async () => {
    for (const tag of ["", LIVE]) {
      const wd = worlds.find((x) => x.name === `${tag}a company whose rivals head Intel's list`)!;
      const row = placeOf("intel.makeRival")!;
      try {
        await withMiniDom(async (root) => {
          timers();
          Object.assign(S, first);
          wd.ready();
          const x = ctx();
          const me = x.c!;
          const w = x.w!;
          const scope = worldMark(w, me, "rivals");
          const could = intelRows(w).filter((r) => canRival(me, r.c)).map((r) => r.c.id);
          // The first on the list is a rival already: its page has the word, not the button.
          expect(rivalsOf(w, me, scope)).toContain(could[0]);
          S.tab = "intel";
          S.intel = { ...S.intel, card: could[0]!, back: "intel" };
          page(root);
          await settle();
          expect(onPage(root, "intel.makeRival")).toBe(false);
          expect(row.shows!(x)).toBe(true);
          expect(await tryOpen(root, go.to("intel.makeRival"), "intel.makeRival")).toBe(true);
          expect(S.intel.card).toBe(could.find((id) => !rivalsOf(w, me, scope).includes(id)));
          // Every carrier it could race kept: nothing to open, and the row says so.
          swapRival(scope, could, 0, could[0]!);
          expect(row.shows!(x)).toBe(false);
          expect(go.to("intel.makeRival").open(x)).toBe(false);
        });
      } finally {
        wd.leave?.();
      }
    }
  });

  it("a show step with no opener of its own names a key the table knows", () => {
    const faults: string[] = [];
    const keysOf = (t: Target): string[] => (typeof t === "string" ? [t] : [...t]);
    for (const c of COURSES)
      for (const l of c.lessons)
        l.steps.forEach((st, i) => {
          const check = (t: Target, open: Opener | undefined) => {
            if (open) return;
            if (!keysOf(t).some((k) => placeOf(k))) faults.push(`${l.id} step ${i + 1}: ${keysOf(t).join(", ")} has no opener and no row in the table`);
          };
          if (st.kind === "show") check(st.target, st.open);
          if (st.kind === "do") check(st.showMe.target, st.open);
        });
    expect(faults).toEqual([]);
  });

  it("a lesson that opens places puts them all back at Leave", async () => {
    const wd = worlds.find((x) => x.name === "a fleet")!;
    wd.ready();
    S.tab = "money";
    const before = snap();
    await withMiniDom(async (root) => {
      timers();
      startLesson("first-bid");
      for (const o of [go.desk("desk.moreRules"), go.intel("other"), go.ladder(), go.person(), go.limits(), go.waysOut(), go.rates(), go.menu()]) {
        o.open(ctx());
        page(root);
        await settle();
        unfoldIn(o.unfold, all(root));
      }
      expect(all(root).some((e) => e.localName === "details" && e.open)).toBe(true);
      leaveLesson();
      page(root);
      await settle();
      for (const k of ["tab", "openLoad", "selTruck", "person", "intel", "limitsSheet", "waysOut", "ladder", "ratesEq"] as const) expect(bag[k], k).toEqual(before[k]);
    });
  });
});

describe("the Fees page's places (go.fees)", () => {
  const KEYS = FEE_ROWS;
  const wants: Record<string, readonly string[]> = {
    [FEES_ON]: ["fees.card", "fees.cashOff", "fees.weeks", "fees.ahead", "sale.file", "sale.potFold"],
    "the fees on, first load locked": [],
    "the fees on, bills waiting for a press, authority filed": ["fees.card", "fees.cashOn", "fees.weeks", "fees.ahead", "sale.potFold"],
    "the fees on, a bill unpaid": ["fees.card", "fees.cashOff", "fees.payNow", "sale.file", "sale.potFold"],
    "closed for unpaid fees, its way back open": ["fees.card", "fees.comeBack", "sale.potFold"],
    "a fleet": [],
  };
  for (const width of WIDTHS)
    it(`each of its keys shows in the states it belongs to and in no other, at ${width} px`, async () => {
      await withMiniDom(
        async (root) => {
          timers();
          for (const [name, want] of Object.entries(wants)) {
            const wd = worlds.find((x) => x.name === name)!;
            const got: string[] = [];
            for (const k of KEYS) {
              Object.assign(S, first);
              refold();
              wd.ready();
              try {
                if (await tryOpen(root, go.to(k), k)) got.push(k);
              } finally {
                wd.leave?.();
              }
            }
            expect(got, name).toEqual([...want].sort((a, b) => KEYS.indexOf(a as never) - KEYS.indexOf(b as never)));
          }
        },
        { width },
      );
    });

  it("a lesson that opened the Fees page shuts it at Leave, Money in view or not, and Money's front shuts it too", async () => {
    const wd = worlds.find((x) => x.name === FEES_ON)!;
    for (const tab of ["money", "fleet"] as const) {
      Object.assign(S, first);
      wd.ready();
      S.tab = tab;
      await withMiniDom(async (root) => {
        timers();
        startLesson("first-bid");
        expect(go.fees("cash").open(ctx())).toBe(true);
        expect(feesPageOpen()).toBe(true);
        expect(go.fees("front").open(ctx())).toBe(true);
        expect([S.tab, feesPageOpen()]).toEqual(["money", false]);
        go.fees("ahead").open(ctx());
        page(root);
        await settle();
        expect(onPage(root, "fees.weeks")).toBe(true);
        leaveLesson();
        expect([S.tab, feesPageOpen()]).toEqual([tab, false]);
        S.tab = "money";
        expect(feesPageOpen()).toBe(false);
      });
      wd.leave?.();
    }
  });

  it("opening its places pays nothing and switches nothing", () => {
    const wd = worlds.find((x) => x.name === FEES_ON)!;
    wd.ready();
    const { w, c } = ctx() as { w: World; c: Company };
    const read = () => JSON.stringify([w.fees!.co[c.id], w.ledger.balance(companyAccount(c.id)), c.usd, feeState(w, c), w.orders.length]);
    const before = read();
    for (const k of KEYS) go.to(k).open(ctx());
    expect(read()).toBe(before);
    wd.leave?.();
  });

  it("with no company, or no fees, each says no", () => {
    const none = { ...ctx(), w: null, c: null };
    for (const k of KEYS) expect(go.to(k).open(none), k).toBe(false);
  });
});

describe("the kit's figures, words and clock", () => {
  it("fig.pct1 prints a share to one decimal where it has one; fig.pct stays whole", () => {
    expect(fig.pct1(0.015)).toBe("1.5%");
    expect(fig.pct1(0.005)).toBe("0.5%");
    expect(fig.pct1(0.03)).toBe("3%");
    expect(fig.pct1(0.1234)).toBe("12.3%");
    expect(fig.pct(0.015)).toBe("2%");
  });

  it("a key with its word picks one control, its key a key of the table; More's tile reads open, soon or shut", () => {
    expect(keyAt("more.soon", "Business")).toBe("more.soon@Business");
    expect(keyOf("more.soon@Business")).toBe("more.soon");
    expect(placeOf("more.soon@Business")).toBe(placeOf("more.soon"));
    const t = moreTile("business");
    expect(t).toContain("more.tile.business");
    expect(t).toContain("more.soon@Business");
    for (const k of t) expect(isHelpKey(keyOf(k)), k).toBe(true);
  });

  it("the clock reads the speed and changes nothing", () => {
    const wd = worlds.find((x) => x.name === "a new company, first load locked")!;
    wd.ready();
    const speed = S.speed;
    try {
      S.speed = 1;
      S.firstLoadPace = true;
      const a = clock(ctx());
      expect(a).toMatchObject({ world: "test", running: true, pace: "Live pace", firstLoadSpeedsUp: true, firstLoadPace: "Day a minute" });
      expect(a.secondsPerDay).toBeGreaterThan(20_000);
      S.speed = 2;
      expect(clock(ctx())).toMatchObject({ running: true, pace: "Day a minute", secondsPerDay: 60, firstLoadSpeedsUp: false });
      S.speed = 0;
      expect(clock(ctx())).toMatchObject({ running: false, pace: "Paused", secondsPerDay: null });
      expect(S.speed).toBe(0);
      expect(clock({ ...ctx(), live: true })).toMatchObject({ world: "live", running: true });
      expect(clock({ ...ctx(), w: null, c: null })).toMatchObject({ world: "none", running: false });
    } finally {
      S.speed = speed;
      S.firstLoadPace = false;
    }
  });
});

describe("the kit's round 4 (page batch P85b)", () => {
  it("the bar picture's parts add to 100 (largest remainder), and say so on the card", async () => {
    expect(barPercents([1, 1, 1])).toEqual([34, 33, 33]);
    // Each part on its own rounds to 101 here (34 + 34 + 33): by largest remainder they add to 100.
    expect([0.335, 0.335, 0.33].map((v) => Math.round(v * 100)).reduce((a, b) => a + b)).toBe(101);
    expect(barPercents([0.335, 0.335, 0.33])).toEqual([34, 33, 33]);
    expect(barPercents([2, 1])).toEqual([67, 33]);
    expect(barPercents([5, 0, 0])).toEqual([100, 0, 0]);
    expect(barPercents([0, 0])).toEqual([0, 0]);
    for (const v of [[1, 2, 3, 4, 5, 6, 7], [0.1, 0.2, 0.7], [17, 17, 17, 17, 17, 15], [1e-9, 1, 1]]) expect(barPercents(v).reduce((a, b) => a + b), v.join()).toBe(100);
    await withMiniDom((root) => {
      draw(root, h(Picture, { pic: { kind: "bar", parts: [{ label: "A", value: 0.335 }, { label: "B", value: 0.335 }, { label: "C", value: 0.33 }] }, x: ctx() }));
      const shown = all(root)
        .filter((e) => e.localName === "span" && e.getAttribute("class") === "num")
        .map((e) => Number(e.textContent.replace("%", "")));
      expect(shown).toEqual([34, 33, 33]);
    });
  });

  it("sheet.up opens only a load that can be bid on, with no other load in its place", () => {
    const row = placeOf("sheet.up")!;
    expect(row.open!.id).toBe(go.sheetWhere(loadIs.biddable).id);
    expect(row.open!.id).not.toBe(go.loadSheet().id);
    expect(row.alt).toBeUndefined();
  });

  it("the authority's mark: the row stands where the top bar draws it, revoked or suspended, and not while it is active", async () => {
    const wd = worlds.find((x) => x.name === "a fleet")!;
    await withMiniDom(
      async (root) => {
        timers();
        for (const status of ["active", "suspended", "revoked"] as const) {
          Object.assign(S, first);
          wd.ready();
          const c = S.game!.player!;
          const was = c.authority.status;
          c.authority.status = status;
          try {
            const got = await tryOpen(root, go.to("top.authRevoked"), status === "suspended" ? "top.authSuspended" : "top.authRevoked");
            if (status === "active") expect(got, status).toBeNull();
            else expect(got, status).toBe(true);
          } finally {
            c.authority.status = was;
          }
        }
      },
      { width: 1280 },
    );
    expect(placeOf("top.authRevoked")!.alt).toEqual(["top.authSuspended"]);
  });

  it("Your call's and a sat truck's ways: each key has its row, its condition and the others as its alternatives", () => {
    for (const [keys, open] of [
      [["call.why", "call.book", "call.bid", "call.home", "call.leave"], "tab:fleet"],
      [["ways.book", "ways.bid", "ways.order"], "tab:fleet"],
    ] as const)
      for (const k of keys) {
        const r = placeOf(k)!;
        expect(r, k).toBeTruthy();
        expect(r.open?.id, k).toBe(open);
        expect(r.shows, k).toBeTypeOf("function");
        expect(r.when, k).toBeTruthy();
        for (const o of keys) if (o !== k) expect(r.alt, k).toContain(o);
      }
    // With no company, or no call and no sat truck, each says no.
    const none = { ...ctx(), w: null, c: null };
    for (const k of ["call.why", "call.bid", "call.home", "call.leave", "ways.book", "ways.bid", "ways.order"]) expect(placeOf(k)!.shows!(none), k).toBe(false);
  });
});

describe("the kit's checks", () => {
  it("did.opened counts a place opened since the step began, or left and opened again", () => {
    const wd = worlds.find((x) => x.name === "a fleet")!;
    wd.ready();
    S.tab = "money";
    const x = ctx();
    const ck = did.opened(place.tab("money"));
    const s = ck.start(x);
    expect(ck.done(x, s)).toBe(false);
    S.tab = "fleet";
    expect(ck.done(x, s)).toBe(false);
    S.tab = "money";
    expect(ck.done(x, s)).toBe(true);
  });

  it("did.any is done when either check is; did.all when both are", () => {
    const x = ctx();
    const yes = did.reach("yes", () => true);
    const no = did.reach("no", () => false);
    expect(did.any(no, yes).done(x, did.any(no, yes).start(x))).toBe(true);
    expect(did.all(no, yes).done(x, did.all(no, yes).start(x))).toBe(false);
  });

  it("the checks read and never change: a world's digest is the same after each is started and asked", () => {
    const wd = worlds.find((x) => x.name === "a fleet")!;
    wd.ready();
    const x = ctx();
    const before = JSON.stringify([x.c!.orders, [...x.w!.manualBids], S.tab, S.openLoad]);
    for (const ck of [did.truckHolds(), did.bidOrLoad(), did.payCard(), did.lensOn(), did.dispatcherOn(), did.floor(), did.emptyMiles(), did.seated(), did.reserve(), did.rival(), did.search(), did.orders("bid")] as Check<unknown>[]) {
      const s = ck.start(x);
      ck.done(x, s);
    }
    expect(JSON.stringify([x.c!.orders, [...x.w!.manualBids], S.tab, S.openLoad])).toBe(before);
  });

  it("did.floor and did.emptyMiles see the dispatcher's saved figures change", () => {
    const wd = worlds.find((x) => x.name === "a fleet")!;
    wd.ready();
    const x = ctx();
    const c = x.c!;
    const orders = structuredClone(c.orders);
    try {
      const fl = did.floor();
      const em = did.emptyMiles();
      const a = fl.start(x);
      const b = em.start(x);
      c.orders = c.orders.filter((o) => o.kind !== "floor");
      c.orders.push({ kind: "floor", breakEvenPlusPct: 0.123 });
      for (const o of c.orders) if (o.kind === "bid") o.maxDeadheadMi += 17;
      expect(fl.done(x, a)).toBe(true);
      expect(em.done(x, b) || !c.orders.some((o) => o.kind === "bid")).toBe(true);
    } finally {
      c.orders = orders;
    }
  });
});

/** The keys a do step's check is for, by the outline's lesson: each has a check in the kit (the writers' table lists them). */
export const DO_CHECKS: Record<string, () => unknown> = {
  "book-now": () => did.truckHolds(),
  payday: () => did.payCard(),
  "the-reload": () => did.bidOrLoad(),
  "rates-and-the-lens": () => did.lensOn(),
  "switch-it-on": () => did.dispatcherOn(),
  "floor-and-bid": () => did.floor(),
  "empty-miles-and-reach": () => did.emptyMiles(),
  "beat-it": () => did.bid(),
  "the-next-three-days": () => did.opened(place.plan()),
  "first-hire": () => did.seated(),
  "the-money-tab": () => did.opened(place.tab("money")),
  "the-reserve": () => did.reserve(),
  "rivals-and-ranks": () => did.rival(),
  "help-at-hand": () => did.search(),
};
