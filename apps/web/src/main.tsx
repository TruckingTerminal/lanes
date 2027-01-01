import { MENUS } from "./copy-menus.js";
import { FIXES } from "./copy-fixes.js";
import { costChipWord, costLeft, deliveryDeduction, payLanding } from "./moneymotion.js";
import { onCost } from "./books.js";
import { truckBefore } from "./payday.js";
import { hearRecords } from "./hear.js";
import { initMotion } from "./motion.js";
import { installHelpTips } from "./helptip.js";
import { escBack, escTop, installBack } from "./ui/Back.js";
import { noteOnTop } from "./ui/HelpDoor.js";
import { installSchoolAddress } from "./school/run.js";
import { watchedNow } from "./school/watch.js";
import { hearEvent, setRadioPlayer } from "./radio.js";
import { render } from "preact";
import { companyAccount, condition, crewed, marketMood, onTimeBy, rentCreditOn, resting, staffById, type Company, type GameEvent, type World } from "@lanes/engine";
import { installTheme } from "./art.js";
import { truckSheet, whenAssetsReady } from "./assets.js";
import { fd, fdFull, hhmm, realUntil, shortDate } from "./format.js";
import { isLaunch, launchLine } from "./launchline.js";
import { laneEnds } from "./placewords.js";
import { DELIVERED, FEED, LOADING, MARKET, MONTH, ROUND } from "./copy.js";
import { iuliiaOnChange, iuliiaSay, iuliiaSayText } from "./iuliia.js";
import { milestoneAt, standingListed, standingWords } from "./standingui.js";
import { STANDING_UX } from "./copy-standing.js";
import { RULESET, TestGame, type StartKind } from "./game.js";
import { startFor, takeCopy, testCopyStore, writeCopy } from "./testcuts.js";
import { H } from "./handlers.js";
import { createMeta, LiveWorld, readMeta, type DbLike, type WorldMeta } from "./live.js";
import { checkAttention, checkIdleAlerts, needs, pauseForIdle, settleHandBids } from "./logic.js";
import { pauseForCall } from "./yourcall.js";
import { noteRound } from "./roundresult.js";
import { noteLot } from "./lotview.js";
import { eventCue, hushSound, initSound, play, paySize, soundScene, statusCue } from "./sound.js";
import { PAY_QUEUE_MAX, payFigures } from "./ui/panels/Rolling.js";
import { invoices } from "./ledger.js";
import { deliveredCash, nightStop, ticketWithPointer, paidLine, payLine, payTermsAt } from "./rolling.js";
import { sampleStarters } from "./hubcard.js";
import { drawMap, fitMap, flyTo, resetArt, setZoom, zoomIndex } from "./mapview.js";
import { toggleLens } from "./marketlens.js";
import { MemoryDb } from "./memdb.js";
import type { LiveSession } from "./shared/session.js";
import { bootServed, noticeReset, troubleChanged, wentBack } from "./server/boot.js";
import type { ServerWorld } from "./server/world.js";
import { PLAY } from "./copy-server.js";
import { answered, bumpData, bumpTick, feed, holdStill, isLate, isPhone, isUnsure, joinedNow, lookingFor, orderLost, loadOnboard, onWorldReset, resetWorldState, setOnboard, loadTheme, claimTestLock, markPersisted, persistTest, push, pushKeyed, readTest, refusalWords, S, setTab, SPEEDS, TEST_BUILD, toast, toastHeld, toggleFullscreen, truckNo, truckWords, type PaidCard, type Session, type TitleMenu } from "./state.js";
import { App } from "./ui/App.js";
import { askWhatNow } from "./ui/WhatNow.js";
import { keyOwnedByField } from "./ui/fields.js";
import { goTab, navKeyTab } from "./ui/Rack.js";
import { closeConfirm } from "./ui/Confirm.js";
import { closeHero, heroNow } from "./ui/HeroMoment.js";
import { poachResult } from "./ui/panels/Staff.js";
import { returnFor, saveVisit } from "./returncard.js";
import { checkVersion } from "./version.js";
import { boardEstimate, lostWhy, profitOver } from "./board.js";
import { pushResult } from "./bidresults.js";
import { boardSaidAt, bookedBy, dispatcherSaidAt, leaseMinimumLine, signedFd } from "./sitsui.js";
import { limitsShown, placeWithState } from "./limitsui.js";
import { nobodyKey } from "./windowsui.js";
import { firstTruckLine } from "./figures.js";
import { PENDING } from "./copy-pending.js";
import { panelsMoved } from "./panelclock.js";
import { owedEventLine } from "./owedui.js";
import { loanDefaultedLine } from "./ruleslines.js";
import { payOffRefusal } from "./loanholdui.js";
import { datedReason } from "./leaseui.js";
import { idbCuts, LOCAL_CUTS } from "./cuts.js";
import { assetBodies, Keeper, localBodies, SHARED_CUTS, worldHash, type AssetsLike } from "./keeper.js";
import { clockAfter, FRAME, panelsMayRedraw } from "./frame.js";
import { feeFromCashLine, feeInWindUpLine, watchFees } from "./ui/FeeNotice.js";
import { feeRefusal } from "./feeview.js";

/**
 * Boot, sessions and the game loop. The screen itself is the Preact app in ui/;
 * the map draws straight to its canvas every frame (mapview.ts).
 */

// --- Platform: the artifact's shared store and who is viewing ----------------------------------

async function connect(): Promise<typeof S.platform> {
  const c = (window as any).claude;
  if (!c?.use) {
    let uid = "";
    try {
      uid = sessionStorage.getItem("lanes.dev.uid") ?? "";
      if (!uid) sessionStorage.setItem("lanes.dev.uid", (uid = `dev-${Math.floor(Math.random() * 1e9).toString(36)}`));
    } catch {
      uid = `dev-${Math.floor(Math.random() * 1e9).toString(36)}`;
    }
    // Off the artifact every tab is the owner's, as before; `?role=player` makes one a player's, to try the shared
    // checkpoint (keeper.ts) with several tabs of one browser.
    return { db: new MemoryDb(Date.now, "lanes.devdb.v1"), uid, owner: !/[?&]role=player\b/.test(location.search), local: true };
  }
  try {
    const [db, user] = await Promise.all([c.use("db"), c.use("user")]);
    const uid: string | null = user ? await user.id() : null;
    const owner = user ? Boolean(await user.isOwner()) : false;
    // The shared checkpoint's bodies (keeper.ts): only the owner's page stores them, so only it asks for the capability,
    // and only with the switch on. Null when the artifact doesn't declare it or this view isn't given it.
    let assets: AssetsLike | null = null;
    if (SHARED_CUTS && owner) assets = ((await c.use("assets").catch(() => null)) as AssetsLike | null) ?? null;
    return { db: db as DbLike | null, uid, owner, local: false, assets };
  } catch {
    return { db: null, uid: null, owner: false, local: false };
  }
}

// --- Screens ------------------------------------------------------------------------------

function showTitle(menu: TitleMenu): void {
  S.screen = { kind: "title", menu };
  bumpData();
}
function showLoading(title: string, note: string): void {
  S.loadShare = 0;
  S.screen = { kind: "loading", title, note };
  bumpData();
}
function showGame(s: Session): void {
  if (S.game !== s) {
    resetArt();
    // A world's cards, results, badges and records are its own (QA item 8 for the return card; the diaries of
    // 2026-11-09 for the rest): a new world starts as a reload would.
    resetWorldState();
  }
  S.game = s;
  feed(s).lastT = s.w.t;
  const truck = s.player ? s.w.trucksByCompany.get(s.player.id)?.find((t) => t.status !== "retired") : undefined;
  S.selTruck = truck?.id ?? null;
  setTab("fleet");
  // A returning player opens on the Truck tab with the panel up and the map folded to its strip (the truck in it); before a
  // company, the sheet at half over the map for the hub choice.
  S.sheet = s.player ? "full" : "half";
  // Before a company, the first entry starts at Julia's welcome; a returning player opens on their truck, no flight.
  if (!s.player) S.entry = { stage: "welcome", beat: 0, hub: null, rings: null };
  else if (truck) flyTo(truck.hub, true, truck.id);
  // R21: a return after RETURN_HOURS away opens on the return card; this visit is then kept for the next one.
  if (s.player) {
    S.returnCard = returnFor(s.w, s.player, s.kind === "live");
    saveVisit(s.w, s.player);
  }
  S.screen = { kind: "game" };
  // What a world says as it opens (its waiting items, a replay's events) is silent; the return card's figure is not.
  hushSound(2500);
  bumpData();
  if (!looping) {
    looping = true;
    last = performance.now();
    schedule();
  }
}

// --- Events --------------------------------------------------------------------------------

/** A delivery's own deductions (load:N, fee:load:N), held until its event says whether its pay was invoiced (QA's M4.4). */
const deductions = new Map<number, number>();

// The CB radio's ears (radio.ts): every company's events, and the company that is the player's in the world on screen.
setRadioPlayer((w) => (S.game?.w === w && S.screen.kind === "game" ? (S.game.carrier ?? S.game.player ?? null) : null));

function onEvent(s: Session, e: GameEvent): void {
  const w = s.w;
  // What the page keeps of it first (hear.ts), for either company in view; a replay is heard for that alone.
  hearRecords(w, e);
  if (s === S.game) hearEvent(w, s.carrier ?? s.player ?? null, e);
  // The feed names cities, never airport codes (copy-audit.md), and a load by its own places, the ones its card showed
  // (QA, 2026-11-02: the load said Carrollton → El Dorado, the result Dallas → Wichita).
  const hubName = (i: number) => w.net.hubs[i]!.name;
  const ends = (loadId: number, o: number, d: number): [string, string] => {
    const l = w.loads.get(loadId);
    return l ? [w.net.places[l.originPlace]!.name, w.net.places[l.destPlace]!.name] : [hubName(o), hubName(d)];
  };
  if (e.kind === "launched") {
    push(s, launchLine(w, [s.carrier ?? s.player, s.brokerage]), "warn");
    if (s === S.game && isLaunch(w)) toast("Launch day: FD can now be bought and sold.");
  }
  // Client batch 8b item 37: a notice for the player's other company (the carrier's, with the brokerage in view, or the
  // reverse) is kept in that company's own lines; every other event acts for the company in view only.
  if (!s.player || !("companyId" in e)) return;
  const other = e.companyId !== s.player.id;
  // Page batch P32, item D: capital called back at a restart is told to both companies, each kept in its own lines.
  const ours = e.companyId === s.carrier?.id || e.companyId === s.brokerage?.id;
  if (other && !((e.kind === "notice" || e.kind === "capitalCalledBack" || e.kind === "feePaidFromCash" || e.kind === "feePaidInWindUp") && ours)) return;
  if (e.kind === "capitalCalledBack") {
    const line = owedEventLine(w, e.companyId, e);
    if (line) push(s, line.text, line.cls, e.companyId);
    if (s === S.game) bumpData();
    return;
  }
  // The weekly fee taken from the company's cash at midnight (token.fees.dueFromCash), kept in the carrier's own lines.
  if (e.kind === "feePaidFromCash") {
    push(s, feeFromCashLine(w, e), "", e.companyId);
    if (s === S.game) bumpData();
    return;
  }
  // A fee its owner paid while the carrier is wound up (fees.ts payFee), kept in the carrier's own lines.
  if (e.kind === "feePaidInWindUp") {
    push(s, feeInWindUpLine(w, e), "good", e.companyId);
    if (s === S.game) bumpData();
    return;
  }
  // A bid placed by hand from the board: the round's result card says how it did (S5) until OK or the next bid.
  if ((e.kind === "won" || e.kind === "lostBid") && s === S.game) {
    const mine = S.handBids.get(e.loadId);
    if (mine) {
      S.handBids.delete(e.loadId);
      const load = w.loads.get(e.loadId);
      const winning = e.kind === "won" ? e.rate : e.winningRate;
      iuliiaSay(e.kind === "won" ? "result:won" : e.winningRate === null ? nobodyKey(w, s.player ?? null, load) : "result:lost");
      const cue = rebuilding ? null : eventCue(e.kind, true);
      if (cue) play(cue);
      // The bid's result card: a second result before the first was seen waits behind it (bidresults.ts). Won: what the
      // load leaves at the rate won over what it would have at the Book now it had then (profitOver, the sheet's figures).
      pushResult({ at: w.round, truckId: e.truckId, vsBook: e.kind === "won" && load ? profitOver(w, w.trucks[e.truckId - 1], e.rate, mine.be, load.miles, load) - profitOver(w, w.trucks[e.truckId - 1], load.bookNow, mine.be, load.miles, load) : undefined, won: e.kind === "won", loadId: e.loadId, from: ends(e.loadId, e.origin, e.dest)[0], to: ends(e.loadId, e.origin, e.dest)[1], rate: e.kind === "won" ? e.rate : mine.rate, winning, be: mine.be, total: e.kind === "won" && load ? e.rate * load.miles : 0, seen: false, winnerId: e.kind === "lostBid" && load && load.carrierId ? load.carrierId : undefined, lost: e.kind === "lostBid" && winning !== null && load ? { loadId: e.loadId, truckId: e.truckId, profitAtWinningFd: profitOver(w, w.trucks[e.truckId - 1], winning, mine.be, load.miles, load), round: w.round } : undefined, why: e.kind === "lostBid" && load ? lostWhy(w, load, { truckId: e.truckId, rate: mine.rate }) : null });
    }
  }
  if (e.kind === "won") {
    // Page batch P17, item 9: Today's booked and won lines name the lane with states, as the board gave it.
    const l = w.loads.get(e.loadId);
    const [from, to] = l ? [placeWithState(w, l.originPlace), placeWithState(w, l.destPlace)] : ends(e.loadId, e.origin, e.dest);
    const booked = S.bookedLoads.delete(e.loadId);
    const load = w.loads.get(e.loadId);
    // A book-now (by hand, or by the dispatcher's book-now rule) clears at the load's book-now rate; a bid rarely lands on it.
    const atBookNow = load !== undefined && Math.abs(e.rate - load.bookNow) < 0.005;
    // Client batch X (fail 12): keyed by the load, so its line goes if the load is released (state.ts tickerInView).
    pushKeyed(s, `booked:${e.loadId}`, booked ? ROUND.booked(from, to, fdFull(load ? e.rate * load.miles : 0)) : atBookNow ? FEED.booked(from, to, e.miles, e.rate.toFixed(2)) : FEED.won(from, to, e.miles, e.rate.toFixed(2), e.manual), "good");
  }
  if (e.kind === "delivered") {
    // S7: the pay line, on the Truck tab until OK; Money gets a dot for the invoice.
    const truck = w.trucks[e.truckId - 1];
    const load = w.loads.get(e.loadId);
    const held = truck ? Math.max(0, (truck.depositFd ?? 0) - truckBefore(w, truck).depositFd) : 0;
    // The invoice this delivery raised, if any: the newest receivable, and the player's as payee (under factoring the
    // factor holds it). Labelling "the newest the player holds" put a new lane on an older invoice (diary 2, row 7).
    const fresh = w.receivables.find((r) => r.id === w.nextReceivableId - 1 && r.payeeId === s.player!.id);
    const paid = truck ? paidLine(w, s.player!, truck, fresh) : DELIVERED.paidToday;
    // "Yours" as the pay card reads it (rolling.ts payLine): the detention the poster paid is in it (the diaries: 2,825 here, 3,305 there).
    // dispatcher.limits (page batch P1, D3): what reached cash, the pay card's cash line's figure, with the hold apart.
    const cashNow = truck && load && limitsShown(w) ? deliveredCash(payLine(w, truck, load, e.grossFd, e.costFd, truckBefore(w, truck), e.rentOwedFd), payTermsAt(w, s.player!, truck, fresh, e.grossFd).fee) : null;
    push(s, cashNow ? PENDING.feedDeliveredCash(...ends(e.loadId, e.origin, e.dest), fdFull(e.grossFd), signedFd(cashNow.cash), cashNow.held >= 0.5 ? fdFull(cashNow.held) : null, paid) : FEED.delivered(...ends(e.loadId, e.origin, e.dest), fdFull(e.grossFd), fdFull(e.grossFd - e.costFd - held + (load?.detention?.fd ?? 0)), paid, held >= 0.5));
    // Not while a replay passes old deliveries (a late order makes the live world replay its history).
    if (s === S.game && !rebuilding && truck && load) {
      const line = payLine(w, truck, load, e.grossFd, e.costFd, truckBefore(w, truck), e.rentOwedFd);
      if (fresh) S.invoiceLanes.set(fresh.id, ends(e.loadId, e.origin, e.dest).join(" → "));
      const driver = truck.driverId ? w.staff[truck.driverId - 1] : undefined;
      // The board's estimate at booking, for a load booked or bid on by hand this sitting (state.ts bookedBe), at the rate it cleared.
      const be = S.bookedBe.get(load.id);
      S.bookedBe.delete(load.id);
      const estimate = be === undefined ? null : boardEstimate(w, truck, load, be);
      // dispatcher.limits (the director's ruling 1 of 2026-12-08): the card ends on Profit, then the cash line and what the
      // board said with its set-asides, for a load booked by hand this sitting or by the dispatcher (sitsui.ts).
      const limits = limitsShown(w)
        ? (() => {
            const by = bookedBy(w, s.player!, load.id);
            const sit = S.bookedSit.get(load.id);
            const said = be !== undefined && sit ? boardSaidAt(w, truck, load, be, sit, e.rentOwedFd) : by?.by === "dispatcher" ? dispatcherSaidAt(w, s.player!, truck, load, by.breakEven, by.dhMi ?? truckBefore(w, truck).emptyMi, e.rentOwedFd, by.profitFd, by.creditFd, by.t) : null;
            const terms = payTermsAt(w, s.player!, truck, fresh, e.grossFd);
            return { minimum: rentCreditOn(w, s.player!) && e.rentOwedFd !== undefined, said, fee: terms.fee, when: terms.when };
          })()
        : undefined;
      S.bookedSit.delete(load.id);
      const card: PaidCard = { from: ends(e.loadId, e.origin, e.dest)[0], to: ends(e.loadId, e.origin, e.dest)[1], ...laneEnds(w.net, load), lateH: e.onTime ? 0 : Math.max(0, Math.ceil(((w.cfg.docks.lateFromArrival && load.arrivedT !== undefined ? load.arrivedT : w.t) - onTimeBy(w, load)) / 60)), line, paid, hiredDriver: driver && !driver.owner ? driver.name : null, estimate, ...(limits ? { limits } : {}), truckId: truck.id, key: `${e.loadId}@${w.t}` };
      // A card that lands while another is open waits behind it (ui/panels/Rolling.tsx PayQueue), so none is lost.
      if (S.delivered) {
        S.paidQueue.push(card);
        if (S.paidQueue.length > PAY_QUEUE_MAX) S.paidQueue.shift();
      } else S.delivered = card;
      S.moneyDot = fresh ? "invoice" : "paid";
      // The menu system §2.4: the pay landing: the toast with what reached you, then the spark to the cash. QA's M4.4: on
      // terms that leave the pay waiting (the invoice the player holds), the toast says when it's due, and the costs that
      // left now are chipped; paid now (a lease, the factor), as before.
      const owed = fresh && fresh.holder === s.player!.id ? fresh : null;
      const ded = deductions.get(e.loadId) ?? 0;
      deductions.delete(e.loadId);
      // dispatcher.limits (page batch P1, D3): "cash +N", the pay card's cash line's figure, with the hold apart.
      const cashCard = limits ? deliveredCash(line, limits.fee) : null;
      // The pay card says it large where it opens in view (the Truck tab, the sheet up): no toast over it, and the spark
      // to the cash flies from its figure. Elsewhere, or behind another card, the toast as before.
      const inView = S.delivered === card && S.tab === "fleet" && !(isPhone() && S.sheet === "strip");
      // The pay cue runs with the card's figure (ui/panels/Rolling.tsx PayHero); out of view, with the toast. Once a card.
      if (!inView) {
        const profit = payFigures(card).profit;
        play(profit < -0.5 ? "loss" : "pay", { size: paySize(profit), key: `pay:${card.key}` });
      }
      if (!inView)
        toast(
          cashCard
            ? PENDING.paidToastCash(card.from, card.to, signedFd(cashCard.cash), cashCard.held >= 0.5 ? fdFull(cashCard.held) : null, owed ? shortDate(owed.dueDay) : null)
            : owed
              ? FIXES.paidToastDue(card.from, card.to, fdFull(line.yours), shortDate(owed.dueDay))
              : MENUS.paidToast(card.from, card.to, fdFull(line.yours)),
        );
      if (owed && ded > 0.5) costLeft(ded, FIXES.deliveryCosts);
      if (!owed) payLanding(() => (inView ? document.querySelector(".delivered .payfig") : null) ?? document.querySelector(".toast"));
      iuliiaSay(e.onTime ? "delivered:onTime" : "delivered:late");
    }
  }
  // Page batch P6, B3: a week closed with a truck's lease minimum unmet, the moment the engine charges it.
  if (e.kind === "leaseMinimum") push(s, leaseMinimumLine(w, e), "warn");
  if (e.kind === "lostBid") push(s, FEED.lost(...ends(e.loadId, e.origin, e.dest), e.rate.toFixed(2), e.winningRate !== null ? e.winningRate.toFixed(2) : null), "warn");
  // R9: one at or over guard.newsFd is a money event (books.ts), in the money style on Today; the ticker keeps its line.
  if (e.kind === "breakdown" && s === S.game && !rebuilding) {
    const cue = eventCue(e.kind, false);
    if (cue) play(cue);
  }
  if (e.kind === "breakdown") push(s, `Truck ${truckNo(e.truckId)} broke down. ${e.repairFd ? `The repair costs ${fd(e.repairFd)} FD.` : "The lessor pays for it."}`, e.repairFd >= s.w.cfg.guard.newsFd ? "bad money" : "bad");
  if (e.kind === "truckDelivered") {
    const t = w.trucks[e.truckId - 1];
    const needs = t && !crewed(t);
    push(s, `Your new truck is here. Truck ${truckNo(e.truckId)} is ready${needs ? ", but it needs a driver. Hire one on the Staff tab" : ""}.`, needs ? "warn" : "good");
    if (s === S.game && needs) toast(`Truck ${truckNo(e.truckId)} was delivered without a driver. Hire one on the Staff tab, or it won't earn anything.`, true);
  }
  if (e.kind === "liquidated") push(s, FEED.woundUp, "bad");
  // Page batch P30, item 1: a bill paid in part and the rest held back, its release or its loss, what a wind-up handed in
  // and the restart (owedui.ts owedEventLine).
  if (e.kind === "heldBack" || e.kind === "owedPaid" || e.kind === "owedLost" || e.kind === "owedForfeited" || e.kind === "windUpSettled" || e.kind === "restarted") {
    const line = owedEventLine(w, e.companyId, e);
    if (line) push(s, line.text, line.cls);
  }
  // Page batch P31, item A: a purchase loan defaults with a week to restore it (purchaseLoans.ts weeklyPurchaseLoans): the
  // sum, the day and what happens otherwise, in red (ruleslines.ts loanDefaultedLine).
  if (e.kind === "loanDefaulted") push(s, loanDefaultedLine(w, e, truckNo), "bad");
  // Standing (standing.ts): a tier change, a first call, one turned down or lapsed, a decay ahead, the first notice. A
  // milestone reached is the hero's (HeroMoment.tsx watchTiers), its line with it; the rest are Julia's.
  if (e.kind === "standing") {
    const byHand = e.what === "declined" && e.loadId !== undefined && S.declinedCalls.delete(e.loadId);
    const words = standingWords(w, e, byHand);
    if (words.feed) push(s, words.feed, words.tone);
    const heroes = e.what === "tier" && e.to !== undefined && e.from !== undefined && e.to > e.from && milestoneAt(w, e.to) !== null;
    // UX §1.3a: a folded market's decay waits in the fold (a step from tier 2 to 1 loses nothing), so Julia leaves it.
    const folded = e.what === "decayAhead" && s.player !== null && s.player !== undefined && !standingListed(w, s.player, e.hub);
    if (s === S.game && !rebuilding && words.iuliia && !heroes && !folded) iuliiaSayText(words.iuliia);
    // UX §1.5: said once in the toast lane, held so a delivery's toast in the same frame doesn't push it out (QA's 0.25.3 replay).
    if (s === S.game && !rebuilding && e.what === "firstCall") toastHeld(STANDING_UX.callToast(w.net.hubs[e.hub]!.name));
  }
  if (e.kind === "notice") {
    // Page batch P17, item 4: the shoulder ticket points to the night-stop tick (rolling.ts ticketWithPointer).
    const text = s === S.game ? truckWords(ticketWithPointer(w, other ? null : s.player, e.text)) : e.text;
    push(s, text, e.tone === "good" ? "good" : e.tone === "bad" ? "bad" : "", e.companyId);
    if (other) return;
    if (s === S.game && (e.topic === "crash" || e.topic === "authority")) toast(text, e.tone === "bad");
    if (s === S.game && e.topic === "staff") poachResult(w, s.player!, e.text);
  }
  if (s === S.game) bumpData();
}

// --- Boot ---------------------------------------------------------------------------------

async function boot(): Promise<void> {
  installTheme();
  loadTheme();
  initSound(); // the sounds (sound.ts): a context on the first tap or key, silent off the game screen and while hidden
  soundScene(() => ({ inGame: S.screen.kind === "game" && Boolean(S.game?.player), fast: S.game?.kind === "test" && S.speed >= SPEEDS.length - 2, returning: Boolean(S.returnCard), watching: Boolean(watchedNow()) }));
  initMotion(); // the Motion setting (the menu system §2.6): <html data-motion>, from the system until the player chooses
  // The menu system §2.4: a cost leaving the player's cash, as it happens, shows in the chip under the cash.
  // Batch M2 (QA: "−1,953 FD · 8 costs" beside the toast's "1,533 FD yours" read as a second loss): a delivery's own
  // deductions (fuel, tolls, upkeep, the lessor's share and the fee, all posted on the load's ref) stay out of the chip,
  // since the toast and the pay card already net them; the chip is for costs that leave on their own.
  onCost((w, c, fd, line, ref) => {
    if (!(S.game?.w === w && S.game.player?.id === c.id)) return;
    // A delivery's own deductions wait for its event: they chip only when its pay is invoiced (QA's M4.4), since then
    // the toast's "yours" isn't cash now.
    if (deliveryDeduction(ref)) {
      const id = Number(ref.replace(/^(fee:)?load:/, ""));
      if (deductions.size > 64) deductions.clear();
      deductions.set(id, (deductions.get(id) ?? 0) + fd);
      return;
    }
    costLeft(fd, costChipWord(line, ref));
  });
  loadOnboard();
  whenAssetsReady(() => bumpData());
  truckSheet();
  wireHandlers();
  wireKeys();
  installHelpTips();
  installBack();
  installSchoolAddress();
  render(<App />, document.getElementById("app")!);
  void checkVersion(); // a page from before the last deploy reloads once onto it (version.ts)
  if (TEST_BUILD) return bootTest();
  await connectLive();
}

/** Signs in to the store and reads the world; the title's Sign in and Retry run this again. */
async function connectLive(): Promise<void> {
  if (globalThis.__LANES_SERVER__) return bootServed({ title: showTitle, enter: enterServed, leave: leaveServed });
  showTitle({ kind: "connecting" });
  S.platform = await connect();
  if (!S.platform.db) return showTitle({ kind: "signin" });
  let meta: WorldMeta | null = null;
  try {
    meta = await readMeta(S.platform.db);
  } catch {
    return showTitle({ kind: "unreachable" });
  }
  if (!meta) return showTitle(S.platform.owner ? { kind: "openworld" } : { kind: "notopen" });
  await enterLive(meta);
}

/** The world a server keeps (server/boot.ts), up behind the title. The store's owner tools and test worlds aren't on that page. */
async function enterServed(lw: ServerWorld): Promise<void> {
  S.platform = { db: null, uid: lw.me, owner: false, local: false };
  S.live = lw;
  brokenShown = false;
  noticeReset();
  lw.onTrouble = (t) => troubleChanged(lw, t);
  lw.onLost = orderLost;
  lw.onSetBack = (up) => wentBack(lw, up);
  hearLive(lw);
  await lw.rebuild((share) => {
    S.loadShare = share;
  });
}
function leaveServed(): void {
  S.live?.close();
  S.live = null;
  noticeReset();
}

/** The shared checkpoint's round (keeper.ts), one per live world entered. */
let keeperTimer: ReturnType<typeof setInterval> | undefined;

async function enterLive(meta: WorldMeta): Promise<void> {
  if (meta.ruleset !== RULESET) return showTitle({ kind: "update", theirs: meta.ruleset });
  // The replay runs behind the title, the button reading "Connecting…" (S0), so the title is the login and nothing else.
  showTitle({ kind: "connecting" });
  // The checkpoint's step 2a: this browser's own local cuts, when the page switch is on (cuts.ts LOCAL_CUTS).
  // Step 3: the shared, trusted checkpoint, when its switch is on (keeper.ts SHARED_CUTS). Off, the page passes nothing
  // and runs as it did: no document of step 3 is read or written.
  const bodies = SHARED_CUTS ? (S.platform.local ? localBodies() : assetBodies(S.platform.assets ?? null)) : null;
  const lw = await LiveWorld.open(S.platform.db!, meta, S.platform.uid, { owner: S.platform.owner, ...(LOCAL_CUTS ? { cuts: idbCuts() } : {}), ...(bodies ? { shared: { bodies, keepText: S.platform.owner } } : {}) });
  S.live = lw;
  clearInterval(keeperTimer);
  keeperTimer = undefined;
  const keeper = bodies ? new Keeper(lw, S.platform.db!, bodies, { owner: S.platform.owner }) : null;
  if (keeper) {
    // A round every half minute: this page's day hashes, and on the owner's page the day's cut and the players' reports.
    keeperTimer = setInterval(() => void keeper.tick(), 30_000);
    // One of this player's orders reached the store after a kept cut had passed its minute (the red team's finding 5).
    lw.onLate = (r) => toast(FIXES.orderTooLate(r.a.type.replace(/_/g, " ")), true);
    // Any page's console, for QA's replays: where this page's replay started, its own day hashes, the kept cuts, and
    // now(), the hash of its world this instant. Nothing here that the store doesn't already show every viewer.
    (window as unknown as { lanesCuts?: unknown }).lanesCuts = () => ({ ...keeper.status(), started: { kind: lw.startedKind, minute: lw.startedFrom }, minute: lw.w.t, now: () => worldHash(lw.w) });
  }
  // The owner's page only (persistence §2, the marker): orders that arrived stamped in the past, read in the console as
  // lanesOwner.earlyStamps(). Never shown to players; each one also logs a console warning as it lands.
  // With the shared checkpoint on: lanesOwner.checkpoints() says where it stands, and ignore(uid, day) and bar(day, hash)
  // are the owner's two decisions on a report against a cut (keeper.ts).
  if (S.platform.owner) {
    (window as unknown as { lanesOwner?: unknown }).lanesOwner = {
      earlyStamps: () => lw.earlyStamps.slice(),
      ...(keeper ? { checkpoints: () => keeper.status(), ignore: (uid: string, day?: number) => keeper.ignore(uid, day), bar: (day: number, hash: string) => keeper.bar(day, hash) } : {}),
    };
  }
  hearLive(lw);
  await lw.rebuild((share) => {
    S.loadShare = share;
  });
  // Caught up: the title offers Continue (with a company) or Enter the world (without one, the hub is chosen inside).
  showTitle({ kind: "ready" });
}

/** What the page does with what a shared world tells it: its events, the answers to this page's orders, and who joined. */
function hearLive(lw: LiveSession): void {
  lw.onEvent((e) => onEvent(lw, e));
  lw.onReplayed = hearRecords;
  lw.onOwnResult = (r, res) => {
    if (globalThis.__LANES_SERVER__ && answered(r.s, res)) return;
    const ok = S.okText.get(r.s);
    S.okText.delete(r.s);
    // One that went through and was given on another page of the player's: the world shows it.
    if (globalThis.__LANES_SERVER__ && res.ok && ok === undefined) return bumpData();
    if (res.ok) toast(ok ?? "Done");
    // Sent by the page itself once a standing moment has played, so it reads as what the page was doing, not as an order.
    else if (r.a.type === "standing_seen") toast(feeRefusal(res.reason, r.a.type) ?? `Couldn't save that you've seen your new standing: ${datedReason(truckWords(res.reason))}`, true);
    // On a server's page the reason stands alone: it says what happened.
    else if (globalThis.__LANES_SERVER__) toast(refusalWords(r.a.type === "pay_off_loan" ? payOffRefusal(res.reason) : res.reason, r.a.type === "join" ? undefined : r.a.type), true);
    // Page batch P32, item A: pay_off_loan's refusals in a player's words (loanholdui.ts payOffRefusal).
    else toast(feeRefusal(res.reason, r.a.type === "join" ? undefined : r.a.type) ?? `Couldn't ${r.a.type.replace(/_/g, " ")}: ${datedReason(truckWords(r.a.type === "pay_off_loan" ? payOffRefusal(res.reason) : res.reason))}`, true);
    bumpData();
  };
  // The live rings (S1): read the starter hubs after each round of the replay's last two game days and from then on, so
  // the rings' four-round mean is ready at the first look instead of falling back.
  lw.onHour = (w) => {
    if (w.t % 720 === 360 && w.t >= lw.gameMinute() - 2 * 1440) sampleStarters(w);
  };
  lw.onJoin = (uid, c) => {
    if (globalThis.__LANES_SERVER__ && uid === S.platform.uid) joinedNow();
    push(lw, uid === S.platform.uid ? `${c.name} is on the road out of ${lw.w.net.hubs[c.homeHub]!.id}. Good luck.` : `${c.name} joined the world, hauling out of ${lw.w.net.hubs[c.homeHub]!.id}`, "good");
    if (uid === S.platform.uid) {
      S.selTruck = lw.w.trucksByCompany.get(c.id)?.[0]?.id ?? null;
      // The flight home runs once, when this page's own join lands, never when a replay passes an old one.
      if (joiningLive) {
        joiningLive = false;
        setTab("fleet");
        S.sheet = "half";
        flyTo(c.homeHub);
      }
      bumpData();
    }
  };
}

/** The test build always opens on the title (Jeff, 2026-11-01); a world saved in this browser gets a Continue button there. */
async function bootTest(): Promise<void> {
  S.platform = { db: null, uid: null, owner: true, local: true };
  const log = readTest();
  S.savedTest = log && log !== "stale" ? { name: log.name, day: Math.floor(log.t / 1440) } : null;
  // Said on the title itself, standing until a new world starts: a toast renders only inside the game (QA client 5).
  S.titleNote = log === "stale" ? "stale" : null;
  showTitle({ kind: "test" });
}

// --- The test world's copies of itself in this browser (testcuts.ts) ---------------------------------------------------

const testCopies = testCopyStore();
/** The world as the last copy this sitting took (or the restore started from) had it: its minute and its orders. */
let copiedAt: { t: number; n: number } | null = null;
let lastCopyMs = 0;
/** The world's minute and orders as the loop last saw them, and since when (real ms). */
let seen: { t: number; n: number; at: number } = { t: -1, n: -1, at: 0 };
let copyWrites: Promise<void> = Promise.resolve();
/** Pointers held anywhere on the page (the map's drag included): no copy while one is down. */
const pointersDown = new Set<number>();
/**
 * A copy while the clock runs: at most this often (real ms), or sooner when this many game minutes would be replayed. One
 * once the clock has been paused a moment, when at least a game day would be: what is less than that replays in an instant.
 */
const COPY_EVERY_MS = 4 * 60_000;
const COPY_SOONER_MS = 60_000;
const COPY_SOONER_MIN = 14 * 24 * 60;
const COPY_PAUSED_MS = 1500;
const COPY_PAUSED_MIN = 24 * 60;
/** A restore at least this long (real ms) from the first day, or over this many game minutes from a copy, takes a copy at once. */
const COPY_AFTER_RESTORE_MS = 3000;
const COPY_AFTER_REPLAY_MIN = 24 * 60;
/** The loading screen over a restore from a copy stays at least this long, so it never flashes. */
const LOADING_LEAST_MS = 450;

const copyChanged = (t: TestGame): boolean => !copiedAt || copiedAt.t !== t.w.t || copiedAt.n !== t.log.acts.length;
/** Nothing the copy's stall would catch: no pointer held, no field being typed in, no moment, film or postcard on screen. */
const quietMoment = (): boolean => pointersDown.size === 0 && !document.activeElement?.matches("input, textarea, select") && !heroNow() && !document.querySelector(".heroscrim, .pcscrim");
/**
 * This tab's test world, copied as it stands (the save first, so the saved log is never behind the copy): the encoding
 * now, the write in the background. Only the tab that saves the world copies it (persistence §4), and only a world moved
 * since the last copy.
 */
function copyTest(t: TestGame): void {
  if (S.test !== t || S.testWatching || t.broken || !t.player || !copyChanged(t)) return;
  persistTest(true);
  if (S.testWatching) return;
  const c = takeCopy(t);
  copiedAt = { t: t.w.t, n: t.log.acts.length };
  lastCopyMs = performance.now();
  if (c) copyWrites = copyWrites.then(() => writeCopy(testCopies, c)).catch((e) => console.error(e));
}
/**
 * From the loop: a copy once the clock has been paused and the world left alone a moment, and every few minutes while the
 * clock runs, at a quiet moment.
 */
function copyWhenDue(t: TestGame, now: number): void {
  const n = t.log.acts.length;
  if (seen.t !== t.w.t || seen.n !== n) seen = { t: t.w.t, n, at: now };
  if (S.testWatching || t.broken || t.halfDone || !t.player || !copyChanged(t)) return;
  const behind = copiedAt ? t.w.t - copiedAt.t : Infinity;
  const since = now - lastCopyMs;
  const due = S.speed === 0 ? now - seen.at >= COPY_PAUSED_MS && behind >= COPY_PAUSED_MIN : since >= COPY_EVERY_MS || (since >= COPY_SOONER_MS && behind >= COPY_SOONER_MIN);
  if (due && quietMoment()) copyTest(t);
}

/** Replays the saved test world (the title's Continue button): from this browser's newest copy of it that holds, else from the first day. */
async function continueTest(): Promise<void> {
  const log = readTest();
  if (!log || log === "stale") {
    S.savedTest = null;
    S.titleNote = log === "stale" ? "stale" : null;
    showTitle({ kind: "test" });
    return;
  }
  showLoading(LOADING.title, "");
  const shownAt = performance.now();
  // Persistence §4: one tab plays this browser's world; a second one opened on it only watches.
  const mine = await claimTestLock();
  let t: TestGame;
  let from: Awaited<ReturnType<typeof startFor>> = null;
  try {
    if (!log.acts.every((x) => Array.isArray(x) && Number.isFinite(x[0]) && x[1] && typeof x[1] === "object")) throw new Error("bad log");
    // The loading screen is drawn before a copy's reading holds the page (a frame, or a moment where frames wait).
    await new Promise<void>((r) => {
      requestAnimationFrame(() => setTimeout(r, 0));
      setTimeout(r, 100);
    });
    // A copy that can't be read, or whose restore throws, opens the world from the first day, as before, without a word.
    from = await startFor(testCopies, log);
    let got: TestGame | null = null;
    if (from) {
      S.loadShare = 0.6;
      got = await TestGame.restore(log, (share) => (S.loadShare = 0.6 + 0.4 * share), from, hearRecords).catch((e: unknown) => {
        console.error(e);
        return null;
      });
    }
    if (!got) from = null;
    t = got ?? (await TestGame.restore(log, (share) => (S.loadShare = share), null, hearRecords));
  } catch {
    S.savedTest = null;
    S.titleNote = "unreadable";
    showTitle({ kind: "test" });
    return;
  }
  S.loadShare = 1;
  const took = performance.now() - shownAt;
  S.test = t;
  t.onEvent((e) => onEvent(t, e));
  markPersisted(t, log);
  S.testWatching = !mine;
  S.speed = 0;
  // A long restore takes a copy now, behind the loading screen, so the next Continue is quick; a short one from a copy
  // counts as copied (what it replayed is replayed again, quickly), and one from the first day is copied at the first pause.
  copiedAt = null;
  lastCopyMs = performance.now();
  if (from ? t.w.t - from.t >= COPY_AFTER_REPLAY_MIN : took >= COPY_AFTER_RESTORE_MS) copyTest(t);
  else if (from) copiedAt = { t: t.w.t, n: t.log.acts.length };
  // From a copy the loading screen is there a moment, never a flash.
  if (from) await new Promise((r) => setTimeout(r, Math.max(0, LOADING_LEAST_MS - (performance.now() - shownAt))));
  showGame(t);
  toast("Welcome back. The clock is paused. Pick a speed or press 1–4 to start it.");
  // Persistence §6: orders the replay refused are kept in the save; the player hears how many.
  if (t.refusedOnRestore) toast(PENDING.testRefusedOnRestore(t.refusedOnRestore), true);
  if (!mine) toast(PENDING.testWatching, true);
}

/**
 * A new test world: the market runs its warm start (game.ts WARM_HOURS) behind the loading screen, then you're in it with no company,
 * the clock paused, choosing your home hub (Jeff, 2026-11-02).
 */
async function openTest(): Promise<void> {
  // "Starting the world…" over the title loop while the market runs its warm start (S0). A new world ends the title's note.
  S.titleNote = null;
  showTitle({ kind: "starting" });
  const mine = await claimTestLock();
  // The warm-up reads the starter hubs after each round (the mean keeps the last four), so the rings are ready on arrival.
  const t = await TestGame.create(
    (share) => {
      S.loadShare = share;
    },
    (w) => {
      if (w.t % 720 === 360) sampleStarters(w);
    },
  );
  S.test = t;
  t.onEvent((e) => onEvent(t, e));
  markPersisted(t);
  S.testWatching = !mine;
  S.speed = 0;
  acc = 0;
  copiedAt = null;
  lastCopyMs = performance.now();
  showGame(t);
  if (!mine) toast(PENDING.testWatching, true);
}

/** The hub chosen inside the world: in a test world the company joins now; live, the join is sent like any order. */
let joiningLive = false;
/** The longest a press holds the screen still (state.ts holdStill): long enough for a tap, short of a reading pause. */
const HOLD_CAP_MS = 1500;
/** The test world speeds up to Day a minute once, at the player's first bid by hand. */
let firstBidSped = true;
function choose(name: string, hub: string, start: StartKind, look: "m" | "f" = "m"): void {
  const g = S.game;
  if (!g || g.player) return;
  const at = g.w.net.hubs.findIndex((h) => h.id === hub);
  // A new company hears Julia's arrival line, even in a browser that heard it for an earlier one.
  setOnboard({ seen: S.onboard.seen.filter((x) => x !== "arrival") });
  if (g.kind === "test") {
    const c = g.join(name, start, hub, look);
    if (!c) return toast("You can't start a company at that hub.", true);
    S.selTruck = g.w.trucksByCompany.get(c.id)?.[0]?.id ?? null;
    // Live pace until the first bid by hand (QA, 2026-11-02: at Day a minute the first round cleared while a stranger
    // read a load). The world still moves at its real rhythm; the first bid sets Day a minute, so the round comes soon.
    // A small fleet's dispatcher runs from the start (no first bid by hand to wait for), so it starts at Day a minute.
    S.speed = start === "fleet" ? 2 : 1;
    firstBidSped = start === "fleet";
    S.firstLoadPace = !firstBidSped;
    // The arrival opens where the player lands (S1): the Truck tab, the sheet at half, Julia's arrival line.
    setTab("fleet");
    S.sheet = "half";
    persistTest(true);
    flyTo(at);
    bumpData();
    return;
  }
  // Live: the join is an order like any other; the flight home waits for the company to exist (lw.onJoin).
  joiningLive = true;
  H.join(name, hub, look);
}

function wireHandlers(): void {
  H.continueTest = () => void continueTest();
  H.showMenu = () => {
    if (!S.game) return;
    showTitle(S.game.kind === "test" && !S.live ? { kind: "test" } : { kind: "menu" });
  };
  H.openTest = () => void openTest();
  H.enterWorld = () => {
    if (S.live) showGame(S.live);
  };
  H.retry = () => void connectLive();
  H.choose = choose;
  H.backToLive = () => {
    S.test = null;
    if (S.live) {
      showGame(S.live);
    } else void connectLive();
  };
  H.backToTest = () => {
    if (S.test) showGame(S.test);
  };
  H.backToGame = () => {
    if (S.game) showGame(S.game);
  };
  H.showTestMenu = () => {
    if (S.platform.owner) showTitle({ kind: "test" });
  };
  H.openWorld = () => {
    void createMeta(S.platform.db!).then(
      (m) => enterLive(m),
      () => toast("Couldn't open the world: the database didn't accept the save.", true),
    );
  };
  H.takeover = () => {
    void S.live?.retakeLease().then((ok) => {
      if (globalThis.__LANES_SERVER__) return void toast(ok ? PLAY.hereDone : PLAY.hereFailed, !ok);
      toast(ok ? "This tab now runs your company." : "Your company is still open somewhere else.", !ok);
      bumpData();
    });
  };
  H.join = (name: string, hub: string, look: "m" | "f" = "m") => {
    const lw = S.live!;
    lw.submit({ type: "join", name, hub, look }).then(
      (r) => {
        if (globalThis.__LANES_SERVER__) return isUnsure(r) ? lookingFor(r) : toast(isLate(r) ? PLAY.saved : PLAY.registering(name));
        toast(`Registering ${name}. Your truck will be ready at ${hhmm(r.at)}, in ${realUntil(lw.msUntil(r.at))}.`);
      },
      (e: unknown) => toast(globalThis.__LANES_SERVER__ && (e as { whole?: boolean } | null)?.whole ? (e as Error).message : `Couldn't join: ${(e as { message?: string })?.message ?? "the database didn't accept it"}`, true),
    );
  };
}

function wireKeys(): void {
  addEventListener("resize", () => S.game && fitMap());
  // A press on the panel holds the screen still until it lifts and its click has run (state.ts holdStill); never the
  // map, whose drag is its own; a long press lets go after HOLD_CAP_MS.
  let holdTimer = 0;
  // Whether Tab moved focus since the last press of the pointer: a button reached by the keyboard keeps Space and Enter,
  // one left focused by a click or a tap leaves Space to the clock (the keydown handler below).
  let tabbed = false;
  const release = () => {
    clearTimeout(holdTimer);
    setTimeout(() => holdStill(false), 0);
  };
  document.addEventListener(
    "pointerdown",
    (ev) => {
      tabbed = false;
      if ((ev.target as Element | null)?.closest?.("#map")) return;
      holdStill(true);
      clearTimeout(holdTimer);
      holdTimer = window.setTimeout(() => holdStill(false), HOLD_CAP_MS);
    },
    true,
  );
  document.addEventListener("pointerup", release, true);
  document.addEventListener("pointercancel", release, true);
  addEventListener("pagehide", () => persistTest(true));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return;
    persistTest(true);
    // The test world's copy once the page is hidden and still alive (a timer never runs in a page being unloaded).
    const t = S.test;
    if (t && S.game === t) setTimeout(() => copyTest(t), 0);
  });
  // Pointers held anywhere, the map's drag included: a test world's copy waits for them (copyWhenDue).
  document.addEventListener("pointerdown", (ev) => void pointersDown.add(ev.pointerId), true);
  const lift = (ev: PointerEvent) => void pointersDown.delete(ev.pointerId);
  document.addEventListener("pointerup", lift, true);
  document.addEventListener("pointercancel", lift, true);
  addEventListener("blur", () => pointersDown.clear());
  document.addEventListener("fullscreenchange", () => S.game && fitMap());
  document.addEventListener("webkitfullscreenchange", () => S.game && fitMap());
  // F toggles full screen, + - 0 zoom the map, T L M O open the four tabs, Esc closes what stands on top; in the test world
  // only, space pauses and 1–4 set the speed.
  document.addEventListener("keydown", (ev) => {
    // Never while a field holds focus (a text or number box, a select). Space or Enter on a button is the button's own
    // before a company has joined, and in the game only when Tab moved focus there (fields.tsx).
    if (ev.key === "Tab") tabbed = true;
    if (keyOwnedByField(ev.target, ev.key, Boolean(S.game?.player) && !tabbed)) return;
    const g = S.game;
    // While a video lesson is open its keys are the player's own (Space plays it): none reaches the clock, the map or the tabs.
    if (watchedNow()) return;
    // A screen's note from Julia (ui/HelpDoor.tsx) closes first while it is the newest thing open: nothing with a way back
    // opened since, and no confirm, explain card or menu over it. Its Close hands focus back to its "?".
    if (ev.key === "Escape" && !ev.defaultPrevented && noteOnTop() && !S.confirm && !S.explain && !document.querySelector("details.menudd[open]") && escTop()) {
      ev.preventDefault();
      return;
    }
    // On the title, Esc is its way back alone (ui/Back.tsx): the question put away, or the game behind it.
    if (ev.key === "Escape" && S.screen.kind === "title") {
      if (!ev.defaultPrevented && escBack()) ev.preventDefault();
      return;
    }
    if (!g) return;
    if (ev.key === "f" || ev.key === "F") toggleFullscreen();
    if (ev.key === "+" || ev.key === "=") setZoom(zoomIndex() + 1);
    if (ev.key === "-" || ev.key === "_") setZoom(zoomIndex() - 1);
    if (ev.key === "0") setZoom(0);
    // K shows or hides the market lens on the map (marketlens.ts).
    if ((ev.key === "k" || ev.key === "K") && g.player && !ev.metaKey && !ev.ctrlKey && !ev.altKey) toggleLens();
    // "?" asks What now? from anywhere outside a text field (guidance-ux.md, laptop).
    if (ev.key === "?") askWhatNow();
    // A city's page closes on Esc, through its Close (CityPane.tsx) so focus goes back to what opened it, unless something
    // opened over it stands on top (its standing ladder, a confirm, the menu): that goes first (escapeTop).
    if (ev.key === "Escape" && S.cityView !== null && S.ladder === null && !S.confirm && !S.explain && !document.querySelector("details.menudd[open]")) {
      closeBy(".cityhero .cityx", () => {
        S.cityView = null;
        S.townView = null;
        bumpData();
      });
      return;
    }
    if (ev.key === "Escape" && !ev.defaultPrevented && escapeTop()) return;
    const navTab = ev.metaKey || ev.ctrlKey || ev.altKey ? null : navKeyTab(ev.key);
    if (navTab) {
      goTab(navTab);
      return;
    }
    if (g.kind !== "test") return;
    if (ev.key === " ") {
      S.speed = S.speed === 0 ? 2 : 0;
      ev.preventDefault();
      bumpData();
    }
    if (ev.key >= "1" && ev.key <= "4") {
      S.speed = Number(ev.key);
      bumpData();
    }
  });
}

/** What closes on its own Esc (a dialog, the Needs you and speed lists, the pay card): with one open, the way back waits. */
const OWN_ESC = '[role="dialog"], [aria-modal="true"], .needslist, .speedlist, .delivered';
/**
 * Escape closes the one thing standing on top, the nearest first: the menu under the three bars, the confirm card, the
 * dispatcher's limits sheet, the standing ladder, the hero moment, then the way back of the screen on top (ui/Back.tsx).
 * The explain card and the pay card close on their own Escape (Explain.tsx, Rolling.tsx), so with either open this leaves
 * the rest; a confirm card over a pay card closes first. True when it closed something.
 */
function escapeTop(): boolean {
  const menu = document.querySelector("details.menudd[open]");
  if (menu) {
    menu.removeAttribute("open");
    // Focus goes back to the button that opened it.
    menu.querySelector<HTMLElement>(":scope > summary")?.focus();
    return true;
  }
  if (S.explain) return false;
  // A Confirm card stands over everything but the menu and a figure's sheet, a pay card included (Rolling.tsx overPay
  // leaves this Esc to it).
  if (S.confirm) closeConfirm();
  else if (document.querySelector(".delivered")) return false;
  // The limits sheet and the ladder close through their own Close (LimitsUI.tsx, Standing.tsx), so focus goes back to the
  // control that opened them.
  else if (S.limitsSheet !== null) closeBy(".limitssheet .backbtn", () => (S.limitsSheet = null));
  else if (S.ladder !== null) closeBy(".shpladhead > .backbtn", () => (S.ladder = null));
  else if (heroNow()) closeHero();
  // Last, the way back of the screen or sheet on top (ui/Back.tsx), unless something that closes on its own Esc stands open.
  else if (!document.querySelector(OWN_ESC) && escBack()) return true;
  else return false;
  bumpData();
  return true;
}

/** Presses the overlay's own Close when it stands on the page, else shuts it outright. */
function closeBy(sel: string, shut: () => void): void {
  const close = document.querySelector<HTMLElement>(sel);
  if (close) close.click();
  else shut();
}

// --- The loop --------------------------------------------------------------------------------

let looping = false;
let last = 0;
let rafId = 0;
let timerId = 0;
let acc = 0;
let lastPanelAt = 0;
let rebuilding = false;
let brokenShown = false;
let lastSpeed = -1;
/** A moved world minute not yet redrawn (FRAME.panelBudget), the last redraw's cost, and a redraw queued apart (FRAME.panelsApart). */
let panelsDue = false;
let panelCost = 0;
let apartTimer = 0;

/** The panels' redraw, timed for FRAME.panelBudget: Preact renders in a microtask the bump queues, before this one runs. */
function timedRedraw(): void {
  const t0 = performance.now();
  try {
    bumpData();
  } catch (e) {
    console.error(e);
  }
  queueMicrotask(() => (panelCost = performance.now() - t0));
}
/** FRAME.panelsApart: the redraw in a task of its own, after the frame that drew the map (frame.ts). */
function redrawPanels(): void {
  if (!FRAME.panelsApart) return timedRedraw();
  if (apartTimer) return;
  apartTimer = window.setTimeout(() => {
    apartTimer = 0;
    timedRedraw();
  }, 0);
}

function schedule(): void {
  if (!document.hidden) rafId = requestAnimationFrame(loop);
  timerId = window.setTimeout(() => loop(performance.now()), document.hidden ? 500 : 250);
}

async function resync(): Promise<void> {
  const lw = S.live;
  if (!lw || rebuilding) return;
  rebuilding = true;
  // A replay for a newly kept cut of the shared checkpoint (live.ts quietRebuild) is no late order: nothing is said.
  if (!lw.quietRebuild) push(lw, "An order got here late, so the world is replaying to match what everyone else sees.", "warn");
  await lw.rebuild();
  rebuilding = false;
  bumpData();
}

/** Daily bookkeeping for the screen: the cash sparkline and the freight-cycle headlines. */
/** Each of the player's trucks' status as last seen, for the roll and arrive cues. */
const lastStatus = new Map<number, string>();
onWorldReset(() => {
  lastStatus.clear();
  firstBidSped = true;
  soundSeen = null;
});

/**
 * Client batch 8c item 70 (the director, director-qa-0241-2026-11-12.md §3), while the company owns no truck, read once a
 * game hour: Julia marks a quarter, half and three quarters of the way to a sound truck (the furthest reached this
 * sitting, so a dip and a climb back say nothing twice), and keeps the listing watch: a sound used truck listed for less
 * than the one the card priced. The first look only sets a baseline, as her other change lines do.
 */
let soundSeen: { co: number; hour: number; best: number; price: number | null } | null = null;
function soundWatch(w: World, c: Company): void {
  const hour = Math.floor(w.t / 60);
  if (soundSeen && soundSeen.co === c.id && soundSeen.hour === hour) return;
  if ((w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "owned")) return;
  const f = firstTruckLine(w, c);
  const bucket = f && f.progress !== null ? Math.floor(f.progress * 4) : -1;
  const price = f?.pick?.price ?? null;
  const was = soundSeen && soundSeen.co === c.id ? soundSeen : null;
  soundSeen = { co: c.id, hour, best: Math.max(was?.best ?? bucket, bucket), price };
  if (!was || !f) return;
  if (bucket > was.best && (bucket === 1 || bucket === 2 || bucket === 3)) iuliiaSayText(PENDING.soundQuarter(bucket));
  else if (f.pick?.route === "listing" && price !== null && was.price !== null && price < was.price - 0.5) iuliiaSayText(PENDING.soundListed(f.pick.desc, fdFull(price)));
}
function observe(s: Session): void {
  const f = feed(s);
  const w = s.w;
  if (s === S.game && s.player) {
    for (const t of w.trucksByCompany.get(s.player.id) ?? []) {
      const home = resting(w, t);
      if (home) S.homeNow.add(t.id);
      else if (S.homeNow.delete(t.id)) S.idleFrom.set(t.id, w.t);
    }
  }
  watchFees(s);
  if (w.t === f.lastT) return;
  if (s === S.game) settleHandBids(s);
  noteRound(s);
  noteLot(s); // token.fees: trucks taken back for unpaid fees reaching the used lot, a line in the feed
  // Julia on named changes (iuliia-lines.md): a truck rolling or waiting for its first load, wear past the rebuild line,
  // a shoulder night on a load of the player's own, the first thing waiting, cash below zero, the first invoice on an owned
  // truck, the safety rating moving, the policy renewing, a driver turning restless. The first look only sets a baseline.
  if (s === S.game && s.player) {
    const c = s.player;
    soundWatch(w, c);
    for (const t of w.trucksByCompany.get(c.id) ?? []) {
      // Who last drove each truck, while this page watched: What now? names a driver who has gone only when one did.
      const d = t.driverId ? staffById(w, t.driverId) : null;
      if (d && !d.owner) S.lastDriver.set(t.id, d.name);
      const cue = statusCue(lastStatus.get(t.id), t.status);
      lastStatus.set(t.id, t.status);
      if (cue && !rebuilding) play(cue);
      iuliiaOnChange(`truck:${t.id}`, t.status, t.status === "loaded" ? "truck:rolling" : t.status === "idle" && c.firstHandBidDay === null ? "truck:waiting" : null);
      const worn = t.lease === "owned" && condition(w.cfg, t) < w.cfg.wear.rebuildMaxCondition;
      iuliiaOnChange(`worn:${t.id}`, worn, worn ? "truck:worn" : null);
      const shoulder = t.status === "loaded" && t.loadId !== null && S.handLoads.has(t.loadId) && nightStop(w, t, c)?.kind === "shoulder";
      iuliiaOnChange(`shoulder:${t.id}`, shoulder, shoulder ? "truck:shoulder" : null);
    }
    const waitingNow = needs().length > 0;
    iuliiaOnChange("needs", waitingNow, waitingNow ? "needs:first" : null);
    const red = w.ledger.balance(companyAccount(c.id)) < 0;
    iuliiaOnChange("cash", red, red ? "money:red" : null);
    const invoiced = invoices(w, c).length > 0 && (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "owned");
    iuliiaOnChange("invoice", invoiced, invoiced ? "money:invoice" : null);
    iuliiaOnChange("rating", c.safety.rating, "company:rating");
    iuliiaOnChange("policy", c.insurance.signedDay, "company:renewed");
    // Restless: below the morale where the engine's quit odds start to rise (labor.morale: base + slope × (0.5 − morale)).
    const restless = (w.staffByCompany.get(c.id) ?? []).some((p) => !p.owner && p.status === "employed" && p.morale < 0.5);
    iuliiaOnChange("restless", restless, restless ? "staff:restless" : null);
  }
  const crossed = Math.floor(w.t / 1440) !== Math.floor(f.lastT / 1440);
  f.lastT = w.t;
  if (!crossed) return;
  const day = Math.floor(w.t / 1440) - 1;
  if (s.player) {
    f.history.push({ day, cash: w.ledger.balance(companyAccount(s.player.id)) });
    if (f.history.length > 120) f.history.shift();
  }
  // The market line on the day the mood crosses (freight.ts marketMood: the last week's cleared rate against the four before).
  const band = marketMood(w).state;
  if (band !== f.band && f.band !== "") push(s, MARKET.feed[band], band === "booming" ? "good" : band === "slumping" ? "bad" : "");
  f.band = band;
}

function loop(now: number): void {
  cancelAnimationFrame(rafId);
  clearTimeout(timerId);
  const dt = Math.min(250, now - last);
  last = now;
  const lw = S.live;
  if (lw && !rebuilding) {
    if (lw.needRebuild) void resync();
    else lw.advance(S.game === lw ? 8 : 4);
  }
  const t = S.test;
  if (t && S.game === t && !firstBidSped && t.player?.firstHandBidDay !== null && t.player) {
    firstBidSped = true;
    S.firstLoadPace = false;
    // Client batch 8e item 74 (QA: "the clock changes speed by itself"): the first load by hand runs at a day a minute,
    // by design (the truck's first run, watched), and now it says so.
    if (S.speed === 1) {
      S.speed = 2;
      toast(PENDING.speedFirstLoad);
    }
  }
  if (t && S.game === t) {
    const hoursPerSec = SPEEDS[S.speed]!.hoursPerSec;
    // FRAME.clockHolds (frame.ts): Paused holds at once and keeps its part-hour; no more than a real second's whole hours wait.
    acc = clockAfter(acc, dt, hoursPerSec);
    const budget = now + 10;
    while (acc >= 1 && performance.now() < budget && !t.broken) {
      // Persistence §6: the hour's step wrapped as the live page's is. The engine throwing stops this world's clock for
      // good (the hour is half done): no more steps, saves or orders, and the save keeps the hour before.
      try {
        t.stepHour();
      } catch (e) {
        console.error(e);
        t.broken = { at: t.w.t, reason: (e as { message?: string })?.message ?? String(e) };
        S.speed = 0;
        toast(PENDING.testBroken, true);
        break;
      }
      acc -= 1;
    }
    if (acc > 48) acc = 48;
    persistTest();
    copyWhenDue(t, now);
    if (S.speed !== lastSpeed) {
      lastSpeed = S.speed;
      bumpData();
    }
  }
  const g = S.game;
  if (g && S.screen.kind === "game") {
    try {
      observe(g);
      drawMap(now);
      bumpTick();
      // Client batch 8a item 66 (QA's reload hunt): `before` was read after the hour's stepping, so the panels never saw
      // the clock move and redrew only on the one-second timer; at fast speeds a truck's card, its ETA and the cash sat
      // hours behind the clock. They redraw whenever the world's minute differs from the one last drawn.
      // FRAME.panelBudget (frame.ts): at the fast test speeds a moved minute waits its turn; the one-second timer doesn't.
      if (panelsMoved(g.w.t)) panelsDue = true;
      if ((panelsDue && panelsMayRedraw(now, lastPanelAt, panelCost)) || now - lastPanelAt > 1000) {
        panelsDue = false;
        lastPanelAt = now;
        checkIdleAlerts();
        pauseForIdle() || pauseForCall();
        checkAttention();
        redrawPanels();
      }
    } catch (e) {
      console.error(e);
    }
    if (lw?.broken && !brokenShown) {
      brokenShown = true;
      // The server's page has a notice for it that stands (ui/App.tsx ServerNotice).
      if (globalThis.__LANES_SERVER__) bumpData();
      // A page that couldn't read the world's archive (live.ts replayArcs) says so in its own words: a reload may clear it.
      else toast(lw.broken.reload ? PENDING.liveHistoryUnread(lw.broken.reason) : `The live world stopped at ${hhmm(lw.broken.at)}: ${lw.broken.reason}. The game's owner has to repair its log.`, true);
    }
  }
  schedule();
}

const hot = (window as any).claude?.hot;
if (hot?.ready) hot.ready(() => void boot());
else void boot();

// R21: the visit is kept every minute and when the page hides, so the next return knows what this one saw.
if (typeof window !== "undefined") {
  const keep = () => S.game?.player && saveVisit(S.game.w, S.game.player);
  setInterval(keep, 60_000);
  window.addEventListener("pagehide", keep);
}
