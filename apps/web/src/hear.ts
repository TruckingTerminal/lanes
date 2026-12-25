import { rentCreditOn, type GameEvent, type World } from "@lanes/engine";
import { noteDelivered } from "./books.js";
import { limitsShown } from "./limitsui.js";
import { noteLoadProfit, noteSettled, truckBefore } from "./payday.js";
import { laneEnds } from "./placewords.js";
import { notePersonBreakdown, notePersonLoad, notePersonNotice } from "./people.js";
import { lessorRowsOf, payLine, payProfit, payTermsAt, wholeLine } from "./rolling.js";
import { bookedBy } from "./sitsui.js";
import { hearRecorder } from "./pro/recorder.js";

/**
 * What the page keeps from the world's events rather than reads from the world: each driver's loads, breakdowns and offers
 * (people.ts), the month's split by who booked with its cards' rows (books.ts noteDelivered), each load's Profit and the
 * last settlement (payday.ts). Heard as the events happen and in every replay, a test world's restore (game.ts restore) and
 * the live page's catching up (live.ts onReplayed) alike, for every person's carrier and from the engine's own record of who
 * booked: a page opened again, or whose company worked while nobody watched, holds what one that never closed holds. It
 * shows and says nothing; that is main.tsx's, in play only.
 */
export function hearRecords(w: World, e: GameEvent): void {
  // The recorder's history (pro/recorder.ts), in a test world only: the market's spot clears, and a person's own bids, loads
  // and paper. A throw there must not cost this event the page's other records.
  try {
    hearRecorder(w, e);
  } catch (err) {
    console.error(err);
  }
  if (!("companyId" in e)) return;
  const c = w.companies[e.companyId - 1];
  if (!c || !c.human || c.role !== "carrier") return;
  if (e.kind === "breakdown") notePersonBreakdown(w, e.truckId);
  if (e.kind === "notice" && e.topic === "staff") notePersonNotice(w, c, e.text);
  if (e.kind !== "delivered") return;
  const truck = w.trucks[e.truckId - 1];
  const load = w.loads.get(e.loadId);
  if (!truck || !load) return;
  const from = w.net.places[load.originPlace]!.name;
  const to = w.net.places[load.destPlace]!.name;
  const day = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const before = truckBefore(w, truck);
  // The invoice this delivery raised, if any: the newest receivable, and the company's as payee.
  const fresh = w.receivables.find((r) => r.id === w.nextReceivableId - 1 && r.payeeId === c.id);
  // The guide's costs step in the first month reads the last settlement (item 8).
  noteSettled(w, c, { from, to, day, line: payLine(w, truck, load, e.grossFd, e.costFd, before), fee: payTermsAt(w, c, truck, fresh, e.grossFd).fee });
  const by = bookedBy(w, c, load.id)?.by ?? "dispatcher";
  let profitFd = e.grossFd - e.costFd;
  if (limitsShown(w)) {
    // dispatcher.limits (ruling 1, rule 5): the pay card's Profit into the month's split by who booked it. Page batch P14,
    // item 1: with the card's own minimum part and its pay row, for the month card's line from the cards.
    const card = wholeLine(payLine(w, truck, load, e.grossFd, e.costFd, before, e.rentOwedFd));
    // Page batch P17, item 7: and its lessor row as the card shows it (ui/panels/Rolling.tsx ProfitCard, lessorRowsOf).
    const lr = card.lessor >= 0.5 ? lessorRowsOf(card, rentCreditOn(w, c) && e.rentOwedFd !== undefined) : null;
    const lessor = lr === null ? 0 : lr.minimum === null ? lr.share : lr.counted >= 0.5 ? lr.counted : 0;
    profitFd = payProfit(card);
    noteDelivered(w, c.id, by === "you" ? "owner" : "dispatcher", profitFd, { rentFd: card.rent ?? 0, drawFd: card.draw, rows: { fuel: card.fuel, upkeep: card.upkeep, tolls: card.tolls, driver: card.driver, lessor } });
  }
  noteLoadProfit(w, c.id, { day, from, to, grossFd: e.grossFd, profitFd, ...laneEnds(w.net, load) });
  notePersonLoad(w, c, truck.id, { from, to, mi: load.miles, profitFd, onTime: e.onTime, by });
}
