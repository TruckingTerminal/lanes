import { activeContracts, BOOSTABLE, condition, contractOn, logbookCatalogue, tokenLive, crewed, marketPay, offeredContracts, rebuildable, resting, seatBlock, type Company, type Staff, type Truck, type World } from "@lanes/engine";
import { boardRows } from "../board.js";
import { sendTargets, seatHeld } from "../busui.js";
import { planX, truckPlan } from "../dayplan.js";
import { econReport } from "../econreport.js";
import { exitsFor } from "../exits.js";
import { feeView, payWays, type FeeView } from "../feeview.js";
import { cashDipAhead } from "../figures.js";
import { borrowable, loanRows, ownsATruck } from "../finance.js";
import { backhaulShown } from "../haulwords.js";
import type { HelpKey } from "../helplines.js";
import { invoices } from "../ledger.js";
import { bookedNextLine, limitsShown, nextThree, slotOpen } from "../limitsui.js";
import { payOffOf } from "../loanholdui.js";
import { atHub, attentionItems, idleWhy, needs, satTruck, satTrucks, stuckTrucks } from "../logic.js";
import { lensOn, marketEq, movers, trendReady } from "../marketlens.js";
import { costChip } from "../moneymotion.js";
import { weekView } from "../neargoals.js";
import { moodTerms, payForTarget } from "../people.js";
import { reserveCard } from "../reserveui.js";
import { defaultedLoans, loanCure } from "../ruleslines.js";
import { filing, pot } from "../saleview.js";
import { leasePaidLines, returnLeaseOpens, sitWays, type SitWay } from "../sitsui.js";
import { firstCallsFor, moveGroups, standingShown } from "../standingui.js";
import { slotsLeft } from "../contractsui.js";
import { isPhone, myTrucks, ownerOf, S, todaysTicker } from "../state.js";
import { tabOpen, type Tab } from "../tabs.js";
import { tabLocked } from "../tutorial.js";
import { choosing } from "../ui/ChooseHub.js";
import { cashNowOn } from "../ui/panels/CashNow.js";
import { myTenders } from "../ui/panels/Contracts.js";
import { callOffTap } from "../ui/panels/Fleet.js";
import { wikiLinkProps } from "../wikilink.js";
import { aheadable, boardable, currentRelease, hubLosses, nowNext } from "../windowsui.js";
import { callView } from "../yourcall.js";
import { go, keyOf, loadIs, loanItem, rivalToMake, type Ctx, type Opener, type PersonPick, type TruckPick } from "./kit.js";
import { floorItems } from "../ui/panels/Showroom.js";

/**
 * The kit's table of places (the writers' table in school-kit-api.md): for each help key a lesson's show step may name,
 * the opener that brings its control on screen and, where the control stands only in some worlds, the condition it
 * stands on, read from the same figures the screen reads. `go.to(key)` opens the place when the condition holds and
 * returns false otherwise, so the step says its `notHere`. A key with no opener says why (`why`) and names keys a step can
 * show in its place (`alt`). The guard test (test/school-kit.test.ts) walks every row in seeded test worlds, at a phone's
 * width and a laptop's.
 */
export interface PlaceRow {
  key: HelpKey;
  /** The opener; null where no opener can bring the control up (see `why`). */
  open: Opener | null;
  /** Where the control stands only in some worlds: whether it does in this one, read before the opener runs. */
  shows?: (x: Ctx) => boolean;
  /** The condition in words, for the writers' table. */
  when?: string;
  /** Keys to show with it or in its place: a Target `[key, ...alt]` rings the first one on screen. */
  alt?: HelpKey[];
  /**
   * Only where the control's own condition is kept inside its screen, out of the kit's reach: a key that is on the page
   * whenever the opener says yes (the place itself), so the guard knows the place opened. The step says its `notHere`
   * after its look when the control isn't drawn.
   */
  anchor?: HelpKey;
  /** Why there is no opener, or what a writer should know. */
  why?: string;
}

// --- Reading the world --------------------------------------------------------------------------------------------------

type X = Ctx & { w: World; c: Company };
const co = (x: Ctx): X | null => (x.w && x.c ? (x as X) : null);
/** Whether "On the move" lists a market for the trailer Rates is read for (ui/panels/Rates.tsx MoversCard). */
function somethingMoves(w: World): boolean {
  if (!trendReady(w)) return false;
  const mv = movers(w, marketEq());
  return mv.up.length + mv.down.length > 0;
}
/** The truck the board reads for, as the board picks it (ui/panels/Board.tsx Loads). */
function boardTruck(w: World): Truck | undefined {
  const trucks = myTrucks();
  const idle = trucks.filter((t) => t.status === "idle");
  return trucks.find((t) => t.id === S.selTruck && boardable(w, t)) ?? idle.find((t) => boardable(w, t)) ?? trucks.find((t) => aheadable(w, t)) ?? idle[0];
}
/** Whether a tab is open to the company now (the kit's own test, kit.ts tabFree). */
const free = (x: Ctx, tab: Tab): boolean => !!x.w && !!x.c && !tabLocked(x.w, x.c, tab) && tabOpen(tab, x.w, x.c);
/** Some truck of the player's the pick holds for. */
const someTruck = (x: Ctx, pick: TruckPick): boolean => {
  const xc = co(x);
  return !!xc && myTrucks().some((t) => pick(xc, t));
};
/** The company's hires (Staff's roster gives each a card of their own; the owner's is the "You" card). */
const team = (x: X): Staff[] => (x.w.staffByCompany.get(x.c.id) ?? []).filter((s) => !s.owner);
const someHire = (x: Ctx, pick: PersonPick): boolean => {
  const xc = co(x);
  return !!xc && team(xc).some((s) => pick(xc, s));
};
const owned = (t: Truck): boolean => t.lease === "owned";
/** The company's fees as its screens read them (feeview.ts), and whether the pick holds: never with the fees off. */
const fees = (x: Ctx, p: (v: FeeView, xc: X) => boolean): boolean => {
  const xc = co(x);
  const v = xc && feeView(xc.w, xc.c);
  return !!xc && !!v && p(v, xc);
};
/** Weeks can be paid ahead now (ui/panels/Fees.tsx Ahead). */
const aheadOpen = (x: Ctx): boolean => fees(x, (v, xc) => xc.w.cfg.token.fees.prepay.enabled && v.state !== "stopped" && v.state !== "closed" && !v.barred && v.room >= 1);
/** A JSX fix's help key (logic.tsx's fixes are buttons with a `help`). */
const helpOf = (el: unknown): string | undefined => (el as { props?: { help?: string } } | null)?.props?.help;

/** Truck picks for the truck card's own controls (ui/panels/Fleet.tsx TruckCard; ui/panels/Yard.tsx TruckAssetActions). */
const pick = {
  sendTo: ((x, t) => (t.status === "idle" && !resting(x.w, t)) || (t.status === "repositioning" && x.w.cfg.labor.turnWhileEmpty)) as TruckPick,
  rebuild: ((x, t) => owned(t) && t.status === "idle" && condition(x.w.cfg, t) <= x.w.cfg.wear.rebuildMaxCondition && rebuildable(x.w.cfg, t)) as TruckPick,
  sell: ((_x, t) => owned(t) && (t.status === "idle" || t.status === "parked") && myTrucks().length > 1) as TruckPick,
  returnLease: ((x, t) => t.lease === "lessor" && t.status === "idle" && returnLeaseOpens(x.w, t) === null) as TruckPick,
  offSale: ((x, t) => owned(t) && x.w.listings.some((l) => l.status === "open" && l.truckId === t.id && l.sellerId === t.companyId)) as TruckPick,
  fixDefects: ((_x, t) => t.defects > 0 && (t.status === "idle" || t.status === "parked")) as TruckPick,
  release: ((x, t) => currentRelease(x.w, t) !== null || (t.nextLoadId !== undefined && x.w.loads.has(t.nextLoadId) && nowNext(x.w, ownerOf(t), t).next !== null)) as TruckPick,
  keepLoad: ((x, t) => !!currentRelease(x.w, t)?.ask || (t.nextLoadId !== undefined && !!x.w.loads.get(t.nextLoadId)?.releaseAsk && nowNext(x.w, ownerOf(t), t).next !== null)) as TruckPick,
  callOffHome: ((x, t) => callOffTap(x.w, t) !== null) as TruckPick,
  /** The phone's ⋯ row is drawn for these (Fleet.tsx: an empty row has no ⋯). */
  moreRow: ((x, t) => t.status === "idle" || t.status === "parked" || t.defects > 0 || (t.status === "repositioning" && x.w.cfg.labor.turnWhileEmpty)) as TruckPick,
  /** The yard's controls on an owned truck (assets on). */
  assets: ((x, t) => x.w.cfg.assets.enabled && owned(t) && !(t.lessorId !== 0 && t.lessorId !== t.companyId)) as TruckPick,
};
/** On a phone the truck's extra actions are under ⋯, drawn only for some trucks: a pick that also asks for that. */
const reachable = (p: TruckPick): TruckPick => (x, t) => p(x, t) && (!isPhone() || pick.moreRow(x, t));
/** A truck's own control: its card opened on the first truck it stands on, the phone's ⋯ row opened for it. */
const onTruck = (key: HelpKey, p: TruckPick, when: string, more = true): PlaceRow => {
  const q = more ? reachable(p) : p;
  return { key, open: go.truck(q, ...(more ? (["truck.moreActions"] as HelpKey[]) : [])), shows: (x) => someTruck(x, q), when };
};

/** What the Truck tab's Today card folds (Fleet.tsx TodayCard): the day's lines not already a Needs you row. */
function todayTold(x: X): number {
  const taken = new Set(attentionItems().map((a) => a.text));
  const lines = todaysTicker().filter((l) => !l.cls.split(" ").includes("money") && !taken.has(l.text));
  return Math.min(lines.length, 8) + leasePaidLines(x.w, x.c).length;
}
/** The plan's rows (ui/panels/Plan.tsx): a job block in view, the open time's button and which it is. */
const planRows = (x: X) => myTrucks().map((t) => truckPlan(x.w, ownerOf(t), t));
const gapOf = (x: X, fill: boolean): boolean => planRows(x).some((r) => r.off === null && planX(x.w, r.free.t) < 0.97 && r.fillable === fill);

/** Staff's roster (ui/panels/Staff.tsx Roster): the seats a hire could take, as the roster reads them. */
const openSeat = (x: X, t: Truck): boolean => !crewed(t) && atHub(t) && !seatHeld(x.w, t);
const teamSeat = (t: Truck): boolean => crewed(t) && t.coDriverId === 0 && atHub(t);
const hire = {
  seat: ((x, s) => s.kind === "driver" && myTrucks().some((t) => openSeat(x, t) && seatBlock(x.w, x.c, s, t, false) === null)) as PersonPick,
  team: ((x, s) => s.kind === "driver" && myTrucks().some((t) => teamSeat(t) && t.driverId !== s.id && seatBlock(x.w, x.c, s, t, true) === null)) as PersonPick,
  send: ((x, s) => s.kind === "driver" && sendTargets(x.w, x.c, s, myTrucks()).length > 0) as PersonPick,
  /** An offer from another company stands (ui/Person.tsx: Match). */
  match: ((_x, s) => !!s.offer && s.offer.companyId > 0) as PersonPick,
  /** Paid under what would keep them (ui/Person.tsx: the raise, with no offer and no notice standing). */
  raise: ((x, s) => {
    if (s.owner || (s.offer && s.offer.companyId > 0) || s.unhappyNotice) return false;
    const { target, payRatio } = moodTerms(x.w, x.c, s);
    const cent = (v: number) => (s.kind === "driver" ? Math.ceil(v * 100 - 1e-6) / 100 : Math.ceil(v));
    const pay = cent(Math.max(marketPay(x.w, s.kind, s.skill), payForTarget(x.w, x.c, s, 0.5)));
    return pay > s.pay + (s.kind === "driver" ? 0.005 : 0.5) && pay <= (s.kind === "driver" ? 20 : 50_000) && (target < 0.5 || payRatio < 0.985);
  }) as PersonPick,
};

/** Finance's cards (ui/panels/Finance.tsx): a company that owns no truck sees the leased-truck page. */
const stateA = (x: X): boolean => !ownsATruck(x.w, x.c) && x.c.role !== "broker";
const factorInForce = (x: X): boolean => !!x.c.factoring && contractOn(x.w);

// --- The table ----------------------------------------------------------------------------------------------------------

const PRIVATE = (what: string): string => `Opens on a press the screen keeps to itself (${what}); no opener can open it without that press.`;
const has = (x: Ctx, f: (x: X) => boolean): boolean => {
  const xc = co(x);
  return !!xc && f(xc);
};

function build(): PlaceRow[] {
  const loadsWithCards = (x: Ctx): boolean =>
    has(x, (xc) => {
      const t = boardTruck(xc.w);
      return !!t && boardRows(xc.w, xc.c, t, { dest: "any", maxDh: 300, query: "" }).length > 0;
    });
  const boardHead = (x: Ctx): boolean => !!x.w && !!boardTruck(x.w);
  const money = (fold: HelpKey): PlaceRow => ({ key: fold, open: go.fold("money", fold) });
  const company = (fold: HelpKey): PlaceRow => ({ key: fold, open: go.fold("company", fold) });
  const desk = (key: HelpKey, ...folds: HelpKey[]): PlaceRow => ({ key, open: go.desk(...folds), when: "the dispatcher's desk drawn (not while it waits for the first bid by hand)" });
  // The desk's Cheap way out box (ui/LimitsUI.tsx cheapOutHelp): under one key or the other, by whether the backhaul rule is on.
  const cheapOut = (key: HelpKey, rule: boolean, other: HelpKey): PlaceRow => ({
    key,
    open: go.desk("desk.moreRules"),
    shows: (x) => !!x.w && limitsShown(x.w) && backhaulShown(x.w) === rule,
    when: `the dispatcher's desk drawn (not while it waits for the first bid by hand), in a world with the backhaul rule ${rule ? "on" : "off"}`,
    alt: [other],
  });
  const tile = (tab: Tab, extra?: (x: X) => boolean): PlaceRow => ({ key: `more.tile.${tab}` as HelpKey, open: go.more(), shows: (x) => free(x, tab) && (!extra || has(x, extra)), when: `the ${tab} screen open to the company (before: more.soon)`, alt: ["more.soon"] });
  const exits = (x: X, home: boolean): boolean => myTrucks().some((t) => t.status === "idle" && boardable(x.w, t) && exitsFor(x.w, x.c, t).slice(0, 4).some((e) => !!e.home === home));
  const reserve = (x: Ctx): boolean => has(x, (xc) => reserveCard(xc.w, xc.c) !== null);
  // Your call (ui/YourCall.tsx): its buttons stand while the call is unanswered (live), each on what the call offers.
  const liveCall = (x: Ctx) => {
    const xc = co(x);
    if (!xc || !S.game?.player || xc.c.role !== "carrier") return null;
    const v = callView(xc.w, xc.c, { shown: true });
    return v?.kind === "live" ? v.live : null;
  };
  const call = (x: Ctx, on: (l: NonNullable<ReturnType<typeof liveCall>>) => boolean): boolean => {
    const l = liveCall(x);
    return !!l && on(l);
  };
  const CALLS: HelpKey[] = ["call.why", "call.book", "call.bid", "call.home", "call.leave"];
  const callRow = (key: HelpKey, on: (l: NonNullable<ReturnType<typeof liveCall>>) => boolean, when: string): PlaceRow => ({ key, open: go.tab("fleet"), shows: (x) => call(x, on), anchor: "nav.fleet", when, alt: CALLS.filter((k) => k !== key) });
  // A sat truck's ways out (ui/SitsUI.tsx SitWays on its sat card, the Truck tab): each way's button by its kind.
  const sitWay = (x: Ctx, kind: SitWay["kind"]): boolean => has(x, (xc) => !!S.game?.player && limitsShown(xc.w) && satTrucks().some((t) => sitWays(xc.w, ownerOf(t), t).some((y) => y.kind === kind)));
  const WAYS: HelpKey[] = ["ways.book", "ways.bid", "ways.order", "ways.run", "ways.runHome"];
  const wayRow = (key: HelpKey, kind: SitWay["kind"], when: string): PlaceRow => ({ key, open: go.tab("fleet"), shows: (x) => sitWay(x, kind), when, alt: WAYS.filter((k) => k !== key) });
  return [
    // --- The board and a load's sheet --------------------------------------------------------------------------------------
    { key: "board.card", open: go.board(), shows: loadsWithCards, when: "a truck that can book and loads on its board" },
    { key: "board.sort", open: go.board(), shows: boardHead, when: "a truck the board reads for" },
    { key: "board.filter", open: go.board(), shows: boardHead, when: "a truck the board reads for" },
    { key: "board.dest", open: null, alt: ["board.filter"], why: PRIVATE("the board's Filter button") },
    { key: "board.maxEmpty", open: null, alt: ["board.filter"], why: PRIVATE("the board's Filter button") },
    { key: "board.bidOut", open: go.bidsOut(), when: "a bid by hand out, waiting for its round" },
    { key: "board.takeBack", open: go.bidsOut(), when: "a bid by hand out, waiting for its round", alt: ["sheet.withdraw"] },
    { key: "sheet.withdraw", open: null, alt: ["board.takeBack"], why: "On the sheet of the load your bid is on: no opener picks that load (go.bidsOut shows the bids out, each with board.takeBack)." },
    { key: "board.resultOk", open: go.result(), shows: () => !!S.result?.won, when: "a bid won, its result on the board (a lost one: board.lostTo)", alt: ["board.lostTo"] },
    { key: "board.lostTo", open: go.result(), shows: () => !!S.result && !S.result.won && !!S.result.winnerId, when: "a bid lost to a company the result names", alt: ["board.resultOk"] },
    { key: "sheet.book", open: go.loadSheet(), when: "a load a free truck can take" },
    { key: "sheet.up", open: go.sheetWhere(loadIs.biddable), when: "a load a free truck can take, open to bids before its pickup closes (no other load in its place)" },
    { key: "sheet.route", open: go.loadSheet(), when: "a load a free truck can take" },
    { key: "sheet.shipper", open: go.loadSheet(), when: "a load a free truck can take" },
    { key: "sheet.more", open: go.loadSheet("sheet.more"), when: "a load a free truck can take (its More about this load fold, which go.to opens: the cargo and its value)" },
    {
      key: "standing.callOpen",
      open: go.board(),
      shows: (x) => has(x, (xc) => standingShown(xc.w, xc.c) && firstCallsFor(xc.w, xc.c).length > 0),
      when: "a first call from a market where your standing reached its tier, pinned above the board",
      alt: ["standing.callPass"],
    },
    { key: "sheet.bid", open: go.sheetWhere(loadIs.biddable), when: "a load a free truck can take, open to bids before its pickup closes" },
    { key: "rail.slider", open: go.sheetWhere(loadIs.biddable), when: "a load a free truck can take, open to bids, with a range to bid in" },
    { key: "rail.mark", open: go.sheetWhere(loadIs.biddable), when: "a load a free truck can take, open to bids, with a range to bid in" },
    { key: "sheet.poster", open: go.sheetWhere(loadIs.posted, "sheet.shipper"), alt: ["sheet.shipper"], when: "a load a free truck can take, posted by a company (inside the Shipper fold, which go.to opens)" },
    { key: "ways.run", open: go.waysOut(), shows: (x) => has(x, (xc) => exits(xc, false)), alt: ["ways.runHome"], when: "an idle truck with a run out of town" },
    { key: "ways.runHome", open: go.waysOut(), shows: (x) => has(x, (xc) => exits(xc, true)), alt: ["ways.run"], when: "an idle truck away from home with a run home" },
    wayRow("ways.book", "book", "a truck that has sat idle a while whose card on the Truck tab offers a load to book now"),
    wayRow("ways.bid", "bid", "a truck that has sat idle a while whose card on the Truck tab offers a bid by hand"),
    wayRow("ways.order", "order", "a truck that has sat idle a while whose card on the Truck tab offers a change to the dispatcher's orders"),

    // --- The truck and the plan ----------------------------------------------------------------------------------------------
    { key: "truck.row", open: go.truck(), shows: () => myTrucks().length > 1, when: "two trucks or more (one truck: its card is open, no row)", alt: ["truck.termsFold"] },
    { key: "truck.todayFold", open: go.truck(), shows: (x) => has(x, (xc) => todayTold(xc) > 0), when: "lines in today's log not already under Needs you" },
    { key: "truck.moreActions", open: go.truck(pick.moreRow), shows: (x) => isPhone() && someTruck(x, pick.moreRow), when: "a phone, a truck idle, parked or with defects (a laptop shows the row itself)" },
    onTruck("truck.sendTo", pick.sendTo, "an idle truck not on its days off"),
    onTruck("truck.rebuild", pick.rebuild, "an owned idle truck worn to the rebuild's line"),
    onTruck("truck.sell", pick.sell, "an owned idle or parked truck, and another truck"),
    onTruck("truck.returnLease", pick.returnLease, "a leased truck idle past its lease's least term"),
    onTruck("truck.offSale", pick.offSale, "a truck listed for sale (on a phone, one with its ⋯ row)"),
    onTruck("truck.fixDefects", pick.fixDefects, "a truck with defects, idle or parked"),
    onTruck("truck.release", pick.release, "a truck with a load booked ahead, or on its way to a pickup", false),
    onTruck("truck.keepLoad", pick.keepLoad, "a breakdown's ask on a load booked", false),
    onTruck("truck.callOffHome", pick.callOffHome, "days off ordered that can still be called off", false),
    { key: "truck.afterHomeDays", open: go.truck((x, t) => t.status !== "idle" && x.w.cfg.labor.sendHomeWhileMoving, "truck.homeFold"), when: "a truck at work (inside its Home time fold, which go.to opens)" },
    { key: "plan.truck", open: go.tab("fleet"), shows: () => myTrucks().length > 1, when: "two trucks or more (one truck: the plan is a strip in its card)" },
    { key: "plan.block", open: go.tab("fleet"), shows: (x) => has(x, (xc) => planRows(xc).some((r) => r.blocks.some((b) => planX(xc.w, b.a) < 1))), when: "a truck with a job in its next three days" },
    { key: "plan.gap", open: go.tab("fleet"), shows: (x) => has(x, (xc) => gapOf(xc, false)), alt: ["plan.gapFill"], when: "a truck with open time no load can fill now" },
    { key: "plan.gapFill", open: go.tab("fleet"), shows: (x) => has(x, (xc) => gapOf(xc, true)), alt: ["plan.gap"], when: "a truck with open time a load can fill" },

    // --- Pay ---------------------------------------------------------------------------------------------------------------
    { key: "pay.row", open: go.pay("pay.list"), shows: () => S.paidQueue.length + 1 >= 4 && !S.payEach, when: "four pay cards or more waiting (their summary); one card shows pay.adds and pay.ok", alt: ["pay.adds"] },
    { key: "pay.each", open: go.pay(), shows: () => S.paidQueue.length + 1 >= 4 && !S.payEach, when: "four pay cards or more waiting (their summary)", alt: ["pay.ok"] },
    {
      key: "pay.nextLoad",
      open: go.pay(),
      shows: (x) =>
        has(x, (xc) => {
          const d = S.delivered;
          if (!d || d.truckId === undefined || S.paidQueue.length + 1 >= 4 || !limitsShown(xc.w)) return false;
          const t = xc.w.trucks[d.truckId - 1];
          if (!t || t.status === "retired") return false;
          return !bookedNextLine(xc.w, t) && slotOpen(xc.w, t) && nextThree(xc.w, ownerOf(t), t).length > 0;
        }),
      when: "a pay card whose truck has a next load in view and none booked",
      alt: ["pay.ok"],
    },

    // --- The dispatcher -----------------------------------------------------------------------------------------------------
    {
      key: "needs.letBid",
      open: go.tab("fleet"),
      shows: () => !!S.game?.player && stuckTrucks().some((t) => !satTruck(t) && idleWhy(t).fixes.some((f) => helpOf(f) === "needs.letBid")),
      when: "a truck idle a round with the dispatcher off (after the first bid by hand)",
    },
    { key: "limits.go", open: go.limits(), when: "the dispatcher off" },
    { key: "limits.margin", open: go.limits(), when: "the dispatcher off" },
    desk("desk.floor"),
    desk("desk.floorSlide"),
    desk("desk.bidPct", "desk.moreRules"),
    desk("desk.save"),
    desk("desk.empty"),
    desk("desk.emptySlide"),
    desk("desk.spot"),
    desk("desk.spotPct"),
    desk("desk.homeAfter"),
    desk("desk.moreRules"),
    desk("desk.region", "desk.moreRules"),
    cheapOut("desk.cheapOut", false, "desk.cheapOutRule"),
    cheapOut("desk.cheapOutRule", true, "desk.cheapOut"),
    desk("desk.runOrder", "desk.moreRules"),
    desk("desk.tenders", "desk.moreRules"),
    desk("desk.nightStop"),
    desk("desk.didFold"),
    desk("desk.how"),
    callRow("call.why", (l) => l.d.why !== null, "a call the dispatcher puts to you, unanswered, its road a load it picked (the reason to read)"),
    callRow("call.book", (l) => l.call.y.kind !== "home" && l.call.y.kind !== "bid" && !!l.row, "a call the dispatcher puts to you, unanswered, your road a load to book"),
    callRow("call.bid", (l) => l.call.y.kind === "bid", "a call the dispatcher puts to you, unanswered, your road a bid by hand"),
    callRow("call.home", (l) => l.call.y.kind === "home", "a call the dispatcher puts to you, unanswered, your road home for days off"),
    callRow("call.leave", () => true, "a call the dispatcher puts to you, unanswered"),
    { key: "said.more", open: null, alt: ["now.chip"], why: "Julia's line under the map, when it has more to say: it comes and goes with her lines, so no opener can bring it up." },
    { key: "tender.accept", open: go.tab("fleet"), shows: (x) => !!x.c && myTenders(x.c).length > 0, when: "a load tendered to you" },

    // --- Money and Finance ------------------------------------------------------------------------------------------------
    money("money.cashFold"),
    money("money.owedFold"),
    money("money.weekFold"),
    money("money.tokenFold"),
    { key: "money.reserveFold", open: go.fold("money", "money.reserveFold"), shows: reserve, when: "the Reserve open to the company" },
    { key: "reserve.deposit", open: go.fold("money", "money.reserveFold"), shows: reserve, when: "the Reserve open to the company (inside its fold)" },
    { key: "reserve.withdraw", open: go.fold("money", "money.reserveFold"), shows: reserve, when: "the Reserve open to the company (inside its fold)" },
    { key: "money.ahead", open: go.tab("money"), shows: (x) => has(x, (xc) => cashDipAhead(xc.w, xc.c) !== null), when: "cash heading under zero before the invoices land" },
    { key: "goals.row", open: go.tab("money"), shows: (x) => has(x, (xc) => xc.c.role === "carrier" && (weekView(xc.w, xc.c)?.rows.length ?? 0) > 0), when: "a carrier past its first three loads (the week's goals)" },
    { key: "fees.card", open: go.fees("front"), shows: (x) => fees(x, () => true), when: "the company fees on (the Fees card on Money's front)" },
    { key: "fees.cashOff", open: go.fees("cash"), shows: (x) => fees(x, (v) => v.state !== "closed" && !!v.draw?.on), when: "the company fees on, bills taken from the company's cash (the Fees page's switch, on)", alt: ["fees.cashOn"] },
    { key: "fees.cashOn", open: go.fees("cash"), shows: (x) => fees(x, (v) => v.state !== "closed" && v.draw !== null && !v.draw.on), when: "the company fees on, bills waiting for a press (the Fees page's switch, off)", alt: ["fees.cashOff"] },
    { key: "fees.weeks", open: go.fees("ahead"), shows: aheadOpen, when: "the company fees on, no bill unpaid and room for a week ahead (the Fees page)" },
    { key: "fees.ahead", open: go.fees("ahead"), shows: aheadOpen, when: "the company fees on, no bill unpaid and room for a week ahead (the Fees page)" },
    { key: "fees.payNow", open: go.fees("bill"), shows: (x) => fees(x, (v, xc) => v.state === "stopped" && v.funds === null && payWays(xc.w).includes("fd")), when: "a weekly fee unpaid (the band at the top, and the Fees page)" },
    { key: "fees.comeBack", open: go.fees("back"), shows: (x) => fees(x, (v) => v.state === "closed" && !!v.comeback?.now), when: "a company closed for unpaid fees, its way back open (the band at the top, and the Fees page)" },
    {
      key: "sale.file",
      open: go.fees("file"),
      shows: (x) => fees(x, (v, xc) => v.state !== "closed" && v.authority !== null && filing(xc.w, xc.c)?.carrierFiles === false && payWays(xc.w).includes("fd")),
      when: "the company fees on, the authority not filed (the Fees page)",
    },
    { key: "sale.potFold", open: go.fees("front", "sale.potFold"), shows: (x) => has(x, (xc) => pot(xc.w, xc.c) !== null), when: "the allowance on FD sold on (the haulers' pot, on Money's cash card)" },
    { key: "needs.money", open: go.tab("fleet"), shows: () => attentionItems().some((a) => helpOf(a.fix) === "needs.money"), when: "cash short of the next weekly bills (a Needs you row)" },
    { key: "top.costChip", open: go.map(), shows: () => costChip() !== null, when: "a cost just left (the chip stands 1.6 s)" },
    { key: "top.needs", open: go.map(), shows: () => !!S.game?.player && needs().length > 1, alt: ["top.needsOne"], when: "two things or more waiting on you (one: top.needsOne)" },
    { key: "finance.pay.net", open: go.more("finance"), shows: (x) => has(x, (xc) => xc.w.cfg.token.payment.enabled && !factorInForce(xc)), when: "no factoring contract in force" },
    { key: "finance.pay.quick", open: go.more("finance"), shows: (x) => has(x, (xc) => xc.w.cfg.token.payment.enabled && !factorInForce(xc) && xc.c.role !== "broker"), when: "a carrier with no factoring contract in force" },
    { key: "finance.pay.factor", open: go.more("finance"), shows: (x) => has(x, (xc) => xc.w.cfg.token.payment.enabled && contractOn(xc.w) && !xc.c.factoring), alt: ["finance.pay.inForce"], when: "factoring offered and not in force (in force: finance.pay.inForce)" },
    { key: "cashnow.open", open: go.fold("money", "money.owedFold"), shows: (x) => has(x, (xc) => cashNowOn(xc.w) && invoices(xc.w, xc.c).length > 0), anchor: "money.owedFold", when: "an invoice waiting that can be cashed now" },
    { key: "finance.creditMoves", open: go.more("finance") },
    { key: "finance.borrow", open: go.more("finance"), shows: (x) => has(x, (xc) => !(stateA(xc) && !loanRows(xc.w, xc.c).length && !defaultedLoans(xc.w, xc.c).length) && borrowable(xc.w, myTrucks()).length > 0), when: "an owned truck with room to borrow on" },
    { key: "finance.payOff", open: go.fold("finance", "finance.payOffFold"), shows: (x) => has(x, (xc) => loanRows(xc.w, xc.c).some((l) => l.kind === "purchase" && payOffOf(xc.w, l.id) !== null)), when: "a truck loan that can be paid off early" },
    { key: "finance.cure", open: go.more("finance"), shows: (x) => has(x, (xc) => defaultedLoans(xc.w, xc.c).some((l) => l.kind === "purchase" && loanCure(xc.w, l.id) !== null)), when: "a truck loan in default that can still be cured" },
    { key: "finance.stake", open: go.more("finance"), alt: ["finance.stakeQuiet"], anchor: "finance.creditMoves", when: "near the truck cap or a stake running (else the card is one fold: finance.stakeQuiet)" },
    { key: "finance.stakeFd", open: go.more("finance"), alt: ["finance.stakeQuiet"], anchor: "finance.creditMoves", when: "near the truck cap or a stake running (else: finance.stakeQuiet)" },
    { key: "finance.unstake", open: go.more("finance"), alt: ["finance.stakeQuiet"], anchor: "finance.creditMoves", when: "near the truck cap or a stake running (else: finance.stakeQuiet)" },

    // --- Company ------------------------------------------------------------------------------------------------------------
    company("company.fold.reputation"),
    company("company.fold.safety"),
    company("company.fold.insurance"),
    company("company.fold.home"),
    company("company.fold.worth"),
    company("company.fold.market"),
    { key: "company.policy.hours", open: go.fold("company", "company.fold.safety"), when: "inside the Safety fold, which go.to opens" },
    { key: "company.policy.speed", open: go.fold("company", "company.fold.safety"), when: "inside the Safety fold, which go.to opens" },
    { key: "company.policy.maint", open: go.fold("company", "company.fold.safety"), when: "inside the Safety fold, which go.to opens" },
    { key: "company.trophy", open: go.tab("company"), when: "a carrier (its trophy wall)" },
    {
      // The top bar's mark (ui/TopBar.tsx): drawn for the player's company once its authority isn't active, revoked under this
      // key, suspended under top.authSuspended.
      key: "top.authRevoked",
      open: go.map(),
      shows: () => !!S.game?.player && !choosing() && S.game.player.authority.status !== "active",
      anchor: "top.authSuspended",
      when: "the authority revoked or suspended, as the top bar draws its mark (suspended: the mark is top.authSuspended)",
      alt: ["top.authSuspended"],
    },
    { key: "top.company", open: go.map(), shows: () => !isPhone() && !!S.game?.player && !S.game.brokerage, when: "a laptop, one company (a phone has no name in its bar; two: the switch names it)" },

    // --- Contracts and Standing ------------------------------------------------------------------------------------------------
    { key: "contract.how", open: go.fold("company", "company.fold.contracts", "contract.how") },
    {
      key: "contract.staff",
      open: go.fold("company", "company.fold.contracts"),
      shows: (x) =>
        has(x, (xc) => {
          const day = Math.floor(xc.w.t / 1440);
          return xc.w.cfg.contracts.direct.enabled && slotsLeft(xc.w, xc.c).slots === 0 && !offeredContracts(xc.w, xc.c.id).length && !activeContracts(xc.w, xc.c.id).length && !(xc.c.localBanUntilDay > day);
        }),
      when: "no sales rep to carry an offer, and no contract offered or held (inside the Contracts fold, which go.to opens)",
      alt: ["contract.how"],
    },
    { key: "contract.sign", open: go.fold("company", "company.fold.contracts"), shows: (x) => has(x, (xc) => offeredContracts(xc.w, xc.c.id).length > 0), when: "a contract offered" },
    { key: "standing.how", open: go.more("standing") },
    { key: "standing.ladder", open: go.more("standing"), shows: (x) => has(x, (xc) => moveGroups(xc.w, xc.c).cards.length > 0), when: "a market where your standing moves" },

    // --- Staff and people ----------------------------------------------------------------------------------------------------
    { key: "staff.hire", open: go.more("staff"), when: "a driver for hire in the hall (shut, with why, while every seat is taken)" },
    { key: "staff.terms", open: go.more("staff"), shows: (x) => has(x, (xc) => myTrucks().some((t) => openSeat(xc, t))), when: "a truck with an open seat (the terms of a driver for hire)" },
    { key: "staff.role.dispatcher", open: go.more("staff") },
    { key: "staff.role.manager", open: go.more("staff"), when: "managers in the game" },
    {
      key: "staff.poach",
      open: go.hall("poach"),
      anchor: "staff.role.poach",
      when: "someone skilled at another company to hire away (Hire away's list, which go.to shows; its Offer is shut while every seat is taken)",
      alt: ["staff.role.poach"],
    },
    { key: "staff.setPay", open: go.fold("staff", "staff.manage"), shows: (x) => has(x, (xc) => team(xc).length > 0), when: "a hire (inside their Manage fold, which go.to opens)" },
    { key: "staff.seatPick", open: go.fold("staff", "staff.manage"), shows: (x) => someHire(x, hire.seat), when: "a driver who could take an open seat" },
    { key: "staff.coDrive", open: go.fold("staff", "staff.manage"), shows: (x) => someHire(x, hire.team), when: "a driver who could co-drive a truck at its hub" },
    { key: "staff.send", open: go.fold("staff", "staff.manage"), shows: (x) => someHire(x, hire.send), when: "a driver who can ride the bus to a truck" },
    { key: "staff.seeAll", open: go.more("staff"), shows: (x) => has(x, (xc) => myTrucks().some((t) => openSeat(xc, t))), when: "a truck with an open seat" },
    { key: "staff.fold.dispatch", open: go.more("staff") },
    { key: "staff.autoStaff", open: go.fold("staff", "staff.fold.dispatch") },
    { key: "person.open", open: go.more("staff"), shows: (x) => has(x, (xc) => team(xc).length > 0), when: "a hire (the owner's card is You)" },
    { key: "person.match", open: go.person(hire.match), shows: (x) => someHire(x, hire.match), when: "a hire with an offer from another company" },
    { key: "person.raise", open: go.person(hire.raise), shows: (x) => someHire(x, hire.raise), when: "a hire paid under what would keep them" },

    // --- The Dealer and the yard --------------------------------------------------------------------------------------------
    { key: "dealer.floor.lot", open: go.dealer() },
    { key: "dealer.floor.listing", open: go.dealer() },
    { key: "dealer.floor.new", open: go.dealer() },
    { key: "dealer.floor.lease", open: go.dealer() },
    { key: "dealer.lease", open: go.dealer("lease"), anchor: "dealer.floor.lease", when: "a truck to lease on the lease floor" },
    { key: "dealer.tier", open: go.dealer("new"), anchor: "dealer.floor.new", when: "a new truck in view" },
    { key: "dealer.fold.facilities", open: go.dealer() },
    { key: "dealer.facility", open: go.dealer(undefined, "dealer.fold.facilities"), anchor: "dealer.fold.facilities", when: "a facility for sale" },
    { key: "dealer.aim", open: go.dealer("new"), anchor: "dealer.floor.new", when: "a truck in view you could set as your next goal" },
    { key: "shop.buyLoan", open: go.dealerLoan(), shows: (x) => has(x, (xc) => loanItem(xc.w, xc.c) !== null), when: "a truck on the floor a purchase loan is offered for (go.to shows it with Loan picked)", alt: ["shop.buyCash"] },
    { key: "shop.loanTerms", open: go.dealerLoan(), shows: (x) => has(x, (xc) => loanItem(xc.w, xc.c) !== null), when: "a truck on the floor a purchase loan is offered for (its terms' fold, under the loan's button)", alt: ["shop.payLoan", "shop.buyCash"] },
    {
      key: "shop.order",
      open: go.dealer("new"),
      anchor: "dealer.floor.new",
      when: "a new truck to order, drawn only with assets off; with assets on (as the game's rules have it now) go.to lands on the new truck's buy button, shop.buyCash or shop.buyLoan, so put them after it in the Target",
      alt: ["shop.buyCash", "shop.buyLoan"],
    },
    {
      key: "shop.leaseTake",
      open: go.leaseOffer(),
      shows: (x) => has(x, (xc) => floorItems(xc.w, xc.c).lease.some((i) => i.kind === "offer")),
      when: "another carrier's truck offered for lease (go.to shows the first on the lease floor)",
    },
    { key: "shop.expedite", open: go.dealer("new", "shop.moreWays"), anchor: "dealer.floor.new", when: "a new truck whose wait can be cut (inside More ways, which go.to opens)" },
    { key: "yard.hook", open: go.truck((x, t) => pick.assets(x, t) && t.status === "idle" && t.hub === x.c.homeHub, "truck.moreActions"), anchor: "nav.fleet", when: "an owned truck idle at the home yard, with a spare trailer there" },
    { key: "yard.rent", open: go.truck((x, t) => reachable(pick.assets)(x, t) && t.status === "idle", "truck.moreActions"), anchor: "nav.fleet", when: "an owned idle truck" },
    { key: "yard.offerLease", open: go.truck((x, t) => reachable(pick.assets)(x, t) && (t.status === "idle" || t.status === "parked") && myTrucks().length > 1, "truck.moreActions"), anchor: "nav.fleet", when: "an owned idle or parked truck, and another truck" },
    { key: "yard.refurb", open: go.fold("fleet", "truck.yardFold"), anchor: "truck.yardFold", when: "a worn trailer dropped at the yard (inside the Yard fold, which go.to opens)" },
    { key: "yard.buyTrailer", open: go.fold("fleet", "truck.yardFold") },

    // --- Businesses and the brokerage -------------------------------------------------------------------------------------
    { key: "business.yardAsk", open: go.more("business"), anchor: "business.smallPrint", when: "a yard of your own to sell" },
    { key: "business.addSpaces", open: go.more("business"), anchor: "business.smallPrint", when: "a truck stop of your own" },
    { key: "business.upTruck", open: go.more("business"), anchor: "business.smallPrint", when: "owned trucks to upgrade" },
    { key: "business.sites", open: go.more("business"), anchor: "business.smallPrint", when: "sites for sale in a city" },
    { key: "business.build", open: go.more("business"), anchor: "business.smallPrint", when: "a site picked" },
    { key: "business.markupSet", open: go.more("business"), anchor: "business.smallPrint", when: "a business with a shop" },
    { key: "business.parkingSet", open: go.more("business"), anchor: "business.smallPrint", when: "a business with parking" },
    { key: "broker.start", open: go.brokerage("start"), when: "the brokerage open to you and none yet" },
    { key: "broker.bondPost", open: go.brokerage("money"), when: "a brokerage of your own" },
    { key: "broker.post", open: go.brokerage("desk"), anchor: "nav.book", when: "a brokerage with a load offered to post" },
    { key: "broker.tender", open: go.brokerage("desk"), anchor: "nav.book", when: "a brokerage with a load to tender" },
    { key: "broker.vetting", open: go.brokerage("carriers"), when: "a brokerage of your own" },

    // --- Rates, the map, the wider world --------------------------------------------------------------------------------------
    { key: "rates.trailer", open: go.rates() },
    { key: "rates.row", open: { ...go.rates(), id: "rates:every", unfold: ["rates.every"] }, when: "inside Every market, which go.to opens" },
    { key: "rates.mover", open: go.rates(), shows: (x) => !!x.w && somethingMoves(x.w), when: "a market on the move for the trailer Rates is read for" },
    { key: "map.lensOn", open: go.map(), shows: () => !!S.game?.player && !lensOn(), when: "the lens off (on Rates it is on: map.lensOff)", alt: ["map.lensOff"] },
    { key: "map.zoomIn", open: go.map() },
    { key: "nav.fleet", open: go.map(), shows: (x) => !!x.c },
    { key: "nav.loads", open: go.map(), shows: (x) => !!x.c },
    { key: "now.chip", open: go.map(), shows: (x) => !!x.c, when: "Julia's strip quiet (no step card or line in its place)" },
    { key: "menu.report", open: go.menu() },
    { key: "menu.radio.on", open: go.menu(), alt: ["menu.radio.off"], when: "the radio off (on: menu.radio.off)" },
    { key: "intel.open", open: go.more("intel") },
    { key: "intel.lost", open: go.more("intel"), shows: (x) => !!x.w && hubLosses(x.w).length > 0, when: "loads lost to no taker lately" },
    { key: "intel.makeRival", open: go.intel("other"), shows: (x) => rivalToMake(x) !== null, when: "a carrier you could race that isn't one of your rivals yet" },
    { key: "intel.findRival", open: null, alt: ["intel.swap", "intel.swapClosed"], why: PRIVATE("a rival's Swap button") },
    { key: "econ.read", open: go.intel(undefined, "intel.econ"), shows: (x) => !!x.w && econReport(x.w, null) !== null, when: "a month's report out (inside Economy, which go.to opens)" },
    { key: "economy.cb", open: go.more("economy"), when: "the news open (day 30 on)" },
    { key: "ranks.race", open: go.more("ranks") },
    {
      key: "logbook.boost",
      open: go.more("logbook"),
      shows: (x) =>
        has(x, (xc) => {
          const lb = xc.c.airdrop?.logbook;
          if (!tokenLive(xc.w) || !lb || lb.closed || !xc.w.cfg.token.airdrop.logbook.boost.enabled) return false;
          return logbookCatalogue(xc.w, xc.c.role).some((m) => BOOSTABLE.has(m.id) && !lb.done.includes(m.id) && !(lb.boosts?.includes(m.id) ?? false));
        }),
      when: "the token live, with a milestone that can be bought forward",
    },
    { key: "more.news", open: go.more(), shows: (x) => free(x, "economy"), when: "the news open, day 30 on (before: more.newsSoon)", alt: ["more.newsSoon"] },
    tile("rates"),
    tile("standing", (xc) => standingShown(xc.w, xc.c)),
    tile("logbook"),
    tile("business"),
    tile("brokerage"),
    {
      key: "more.tileShut",
      open: go.more(),
      shows: (x) => has(x, (xc) => (["staff", "market", "finance", "rates", "standing", "company", "intel", "ranks", "economy", "logbook", "business", "brokerage"] as Tab[]).some((t) => tabLocked(xc.w, xc.c, t))),
      when: "More open while a screen is still locked (a truck with no driver before the first load)",
      alt: ["more.soon"],
    },
    { key: "guide.search", open: go.more("guide") },
    { key: "guide.wiki", open: go.more("guide"), shows: () => wikiLinkProps() !== null, when: "a wiki to link (with none, guide.docs stands in its place)", alt: ["guide.docs"] },
    { key: "guide.docs", open: go.fold("guide", "guide.every"), shows: () => wikiLinkProps() === null, when: "no wiki to link (the wiki's door, guide.wiki, stands in its place)", alt: ["guide.wiki"] },

    // --- The first minutes -------------------------------------------------------------------------------------------------
    { key: "hub.pick", open: go.hub("home") },
    { key: "hub.startHere", open: go.hub("card") },
    { key: "field.name", open: go.hub("name") },
    { key: "hub.start", open: go.hub("name") },
  ];
}

let table: PlaceRow[] | null = null;
let byKey: Map<string, PlaceRow> | null = null;
/** The table, built once (lazily: kit.ts and this file import each other). */
export function places(): readonly PlaceRow[] {
  return (table ??= build());
}
/** A key's row, or undefined where the table has none. */
export function placeOf(key: string): PlaceRow | undefined {
  byKey ??= new Map(places().map((r) => [r.key, r]));
  // A target's entry that picks one control by its word ("more.soon@Business") has its key's row.
  return byKey.get(keyOf(key));
}
