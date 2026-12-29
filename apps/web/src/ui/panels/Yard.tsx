import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { Equipment } from "@lanes/config";
import {
  dealershipsOpen,
  layerOpen,
  hookedTrailer,
  ownedTrailers,
  rebuildable,
  tractorLifeUsed,
  tractorScrapFd,
  tradeInOffer,
  trailerCap,
  trailerCondition,
  trailerRefurbishable,
  trailerScrapFd,
  trailersOf,
  trailerValue,
  truckValue,
  yardTrailers,
  yardTrucks,
  type Truck,
} from "@lanes/engine";
import { dateLabel, fd, pct, TRAILER_NAME, fdFull } from "../../format.js";
import { act, me, myTrucks, order, ownerOf, S, setTab, toast, truckNo, useData } from "../../state.js";
import { leaseBackCost, leaseBackShortLine, leaseRentCap, offerMinWeeks } from "../../leaseui.js";
import { Btn, Card, Kv, Num } from "../bits.js";
import { help } from "../../helplines.js";
import { confirmAct } from "../Confirm.js";
import { scrap as scrapLines, scrapCreditLine, tradeIn as tradeInLines } from "../../confirmspecs.js";
import { FIXES } from "../../copy-fixes.js";
import { CONFIRM } from "../../copy.js";
import { DOOR } from "../../copy.js";
import { layerDay } from "../../tabs.js";
import { PENDING } from "../../copy-pending.js";
import { ownerReturnTap, refurbTap, rentTap } from "../../sitsui.js";
import { TwoTap } from "../SitsUI.js";
import { loanAnchor, loanHeld, tradeInHeld } from "../../loanholdui.js";
import { openFinanceAt } from "./Finance.js";
import { PlaceStage } from "../PlaceStage.js";

const TYPES: Equipment[] = ["van", "reefer", "flatbed"];
const name = (e: Equipment) => TRAILER_NAME[e].toLowerCase();
const num = (id: string): number => Number((document.getElementById(id) as HTMLInputElement | null)?.value);

/** Assets: what a truck pulls, the tractor's life left, and a lease it runs under. */
export function TrailerLines({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const a = w.cfg.assets;
  if (!a.enabled) return null;
  const tr = hookedTrailer(w, t);
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const lessor = t.lessorId && t.lessorId !== t.companyId ? w.companies[t.lessorId - 1] : null;
  const trailer = !tr
    ? "none"
    : tr.lease === "owned"
      ? `your ${name(tr.type)} · ${pct(trailerCondition(w, tr))} condition · ${Math.round(tr.odometer / 1000)}k of ${Math.round(a.trailer.lifeMi[tr.type] / 1000)}k miles`
      : tr.lease === "rental"
        ? `a rented ${name(tr.type)} · ${fd(a.rental.weeklyFd[tr.type])} FD per week`
        : `the lessor's ${name(tr.type)}`;
  return (
    <>
      <p class="small">Trailer: {trailer}</p>
      {t.lease === "owned" ? (
        <p class="small">
          Tractor: {Math.max(0, a.tractor.maxRebuilds - t.rebuilds)} of {a.tractor.maxRebuilds} rebuilds left · {pct(1 - tractorLifeUsed(w.cfg, t))} of its life left
          {!rebuildable(w.cfg, t) ? <span class="warn"> · can't be rebuilt anymore. It runs until it's worn out, and then it goes for scrap</span> : null}
        </p>
      ) : null}
      {lessor ? (
        <p class="small">
          Leased from {lessor.name} at {fd(t.leaseWeekFd)} FD a week{today < t.leaseMinUntilDay ? `, until at least ${dateLabel(t.leaseMinUntilDay)}` : ""}
        </p>
      ) : null}
    </>
  );
}

/** Assets: a truck's trailer swaps and rentals, and what its owner can do with the tractor. */
/**
 * A truck's asset actions. Item 13 (the player round of 2026-11-24: "SCRAP sits beside SELL on every truck card, a misclick
 * trap"): Scrap is drawn apart, `only="scrap"` in its own row at the card's foot, and every other action without it. It
 * asks first (destructive), as it did.
 */
export function TruckAssetActions({ t, only }: { t: Truck; only?: "scrap" }): JSX.Element | null {
  const w = S.game!.w;
  // Client batch 8a item 29: the truck's own company, whichever company is in view.
  const c = ownerOf(t);
  // Page batch P11, item 1: the trailer picked to rent, held by the page so the confirm row names it.
  const [rentType, setRentType] = useState<Equipment>(TYPES[0]!);
  const [leaseNote, setLeaseNote] = useState<string | null>(null);
  if (!w.cfg.assets.enabled || t.lease !== "owned") return null;
  const leasedIn = t.lessorId !== 0 && t.lessorId !== c.id;
  const standing = t.status === "idle" || t.status === "parked";
  const atYard = t.status === "idle" && t.hub === c.homeHub;
  const cur = hookedTrailer(w, t);
  const spares = atYard ? yardTrailers(w, c) : [];
  const canRent = t.status === "idle" && (cur?.lease !== "owned" || (atYard && c.yard !== "none"));
  const trade = standing && !leasedIn ? dealershipsOpen(w).map((b) => ({ b, offer: tradeInOffer(w, b, t) })).filter((x) => x.offer > 0).sort((a, b) => b.offer - a.offer)[0] : undefined;
  // Page batch P30, item 4: for a person's company, never over the most the rent may be (leaseui.ts leaseRentCap).
  const cap = leaseRentCap(w, c, t);
  const leaseFd = Math.round(Math.max(w.cfg.assets.playerLeases.weeklyFdRange[0], Math.min(0.02 * truckValue(w, t), cap ? cap.capFd : Infinity)));
  const back = leasedIn ? leaseBackCost(w, c, t) : null;
  // Page batch P32, item A: a truck with a loan on it is the lender's (finance.ts loanHoldBlock): Scrap and Offer for lease
  // are shut, and the engine's sentence stands once, beside Scrap at the card's foot, with a link to the loan on Finance.
  const held = standing && !leasedIn ? loanHeld(w, t) : null;
  // And a trade-in that doesn't cover what the loans owe (dealerships.ts tradeInLoanBlock) is shut with its sentence.
  const tradeHeld = trade ? tradeInHeld(w, t, trade.offer) : null;
  const scrap =
    standing && !leasedIn ? (
      <>
        <Btn act="scrap_truck" danger disabled={held !== null} onClick={(ev) => confirmAct({ verb: "Scrap", item: `truck ${truckNo(t.id)}`, costFd: null, costLine: "", ...scrapLines(w, t, truckNo(t.id)), go: `Scrap · ${fdFull(tractorScrapFd(w, t))} FD`, destructive: true, run: () => act({ type: "scrap_truck", truckId: t.id }, "Tractor scrapped. Its trailer is waiting in the yard.") }, ev)} help="yard.scrap" shut={held}>
          Scrap · {fd(tractorScrapFd(w, t))} FD (worth {fd(truckValue(w, t))})
        </Btn>
        {held ? (
          <>
            <span class="small muted loanheld">{held}</span>
            <Btn sm ghost onClick={() => openFinanceAt(loanAnchor(w, t.id))} help="yard.loan">
              {PENDING.loanHeldLink}
            </Btn>
          </>
        ) : null}
      </>
    ) : null;
  if (only === "scrap") return scrap;
  return (
    <>
      {spares.map((sp) => (
        <Btn act="swap_trailer" key={sp.id} help="yard.hook" onClick={() => act({ type: "swap_trailer", truckId: t.id, trailerId: sp.id }, `It pulls the ${name(sp.type)} now`)}>
          Hook the {name(sp.type)} · {pct(trailerCondition(w, sp))}
        </Btn>
      ))}
      {canRent ? (
        <>
          <select id={`rent-${t.id}`} aria-label="Trailer to rent" {...help("yard.rentPick")} value={rentType} onChange={(ev) => setRentType((ev.currentTarget as HTMLSelectElement).value as Equipment)}>
            {TYPES.map((e) => (
              <option key={e} value={e}>
                {TRAILER_NAME[e]} · {fd(w.cfg.assets.rental.weeklyFd[e])}/wk
              </option>
            ))}
          </select>
          {/* Page batch P11, item 1: a rental bills its week from cash for a minimum term, so Rent takes P9's second tap, the
              row with the trailer picked, its week and the term (sitsui.ts rentTap). */}
          <TwoTap t={t} x={rentTap(w, rentType, name(rentType))} go={() => act({ type: "rent_trailer", truckId: t.id, trailer: rentType }, `Rented a ${name(rentType)}, ${w.cfg.assets.rental.minWeeks} weeks minimum`)}>
            {(tap) => <Btn act="rent_trailer" onClick={tap} help="yard.rent">Rent</Btn>}
          </TwoTap>
        </>
      ) : null}
      {trade ? (
        // UX next-screens §3.1 (the producer, 2026-11-15): a trade-in can't be undone, so it asks first, as Scrap does.
        <>
        <Btn act="trade_in" disabled={tradeHeld !== null} onClick={(ev) => {
          const dealer = w.companies[trade.b.ownerId - 1]?.name ?? "the dealership";
          const town = w.net.hubs[trade.b.hub]?.name ?? "";
          confirmAct({ verb: FIXES.tradeInVerb, item: `truck ${truckNo(t.id)}`, costFd: null, costLine: "", ...tradeInLines(w, t, truckNo(t.id), dealer, town, trade.offer), go: FIXES.tradeInGo(fdFull(trade.offer)), destructive: true, run: () => act({ type: "trade_in", truckId: t.id, dealershipId: trade.b.id }, FIXES.tradeInDone(truckNo(t.id), fdFull(trade.offer), dealer)) }, ev);
        }} help="yard.tradeIn" shut={tradeHeld}>Trade in · {fd(trade.offer)} FD</Btn>
        {tradeHeld ? <span class="small muted tradeheld">{tradeHeld}</span> : null}
        </>
      ) : null}
      {standing && !leasedIn && myTrucks().length > 1 ? (
        <>
          {/* Page batch P30, item 4: the most the weekly rent may be, at the field (leaseui.ts leaseRentCap), and the engine's
              refusal under it as it comes. */}
          <input type="number" id={`lease-${t.id}`} step="10" min={String(w.cfg.assets.playerLeases.weeklyFdRange[0])} {...(cap ? { max: String(cap.capFd) } : {})} defaultValue={String(leaseFd)} {...help("yard.leasePrice", { shut: held })} aria-label="Weekly lease price" disabled={held !== null} />
          <Btn act="offer_lease"
            help="yard.offerLease"
            shut={held}
            disabled={held !== null}
            onClick={() => {
              // Page batch P85a, item 5: the term the order asks, said from the order itself (leaseui.ts offerMinWeeks).
              const a = { type: "offer_lease" as const, truckId: t.id, weeklyFd: num(`lease-${t.id}`), minWeeks: offerMinWeeks(w) };
              void order(a, PENDING.leaseOffered(a.minWeeks)).then((r) => {
                setLeaseNote(r.ok ? null : r.reason);
                if (r.ok) toast(PENDING.leaseOffered(a.minWeeks));
              });
            }}
          >
            Offer for lease /wk
          </Btn>
          {cap && held === null ? <p class="small muted leasecap">{cap.line}</p> : null}
          {leaseNote ? <p class="small bad">{leaseNote}</p> : null}
        </>
      ) : null}
      {/* Page batch P11, item 1: it can't be undone, and inside the term the weeks left come from cash: P9's second tap
          (sitsui.ts ownerReturnTap). Page batch P30, item 4: holding less than the rest of the term, the button gives way
          to the line that says what it costs, what the company holds and the day it goes back free (leaseui.ts). */}
      {leasedIn && t.status === "idle" ? (
        back?.short ? (
          <p class="small warn leaseback">{leaseBackShortLine(truckNo(t.id), back)}</p>
        ) : (
          <TwoTap t={t} x={ownerReturnTap(w, t)} go={() => act({ type: "return_lease", truckId: t.id }, "Back to its owner")}>
            {(tap) => <Btn act="return_lease" onClick={tap} help="yard.returnOwner">Return to its owner</Btn>}
          </TwoTap>
        )
      ) : null}
    </>
  );
}

/** Assets: the yard, its room for tractors and trailers, and the spares waiting in it. */
export function YardCard(): JSX.Element | null {
  useData();
  const [door, setDoor] = useState(false);
  const w = S.game!.w;
  const c = me();
  const a = w.cfg.assets;
  if (!a.enabled) return null;
  // R7: More yard space says what opens it, and offers what can be done now (park, sell, lease out on the Truck tab).
  const yardsOpen = !w.cfg.unlockLadder.enabled || layerOpen(w, "businesses");
  const spares = trailersOf(w, c.id).filter((tr) => tr.lease === "owned" && tr.status !== "hooked");
  // Page batch P31, item C4: a tractor leased in from another company is leased, not owned.
  const leasedIn = (t: Truck): boolean => t.lessorId !== 0 && t.lessorId !== c.id;
  const tractors = myTrucks().filter((t) => t.lease === "owned" && t.status !== "retired" && !leasedIn(t)).length;
  const leased = myTrucks().filter((t) => (t.lease !== "owned" || leasedIn(t)) && t.status !== "retired").length;
  return (
    <Card title="The yard">
      {/* The company's place as a picture (ui/PlaceStage.tsx): the trucks at home in their places, the spare trailers in their row. */}
      <PlaceStage c={c} compact />
      <Kv
        rows={[
          ["Holds", <Num>{yardTrucks(w, c)} tractors · {trailerCap(w, c)} trailers</Num>],
          // What it runs, leased trucks included (copy-player5.md R25: "Now 0 tractors" read wrong with a leased truck running).
          ["Running", <Num>{leased} leased, {tractors} owned · {PENDING.trailersOwn(ownedTrailers(w, c).length)}</Num>],
        ]}
      />
      <p class="muted small">
        Your spare trailers wait at {w.net.hubs[c.homeHub]!.name}. A truck that's idle there can hook up to one, unless it's the lessor's. {c.yard === "none" ? "Without a yard, you don't have room for a spare." : ""}
      </p>
      {spares.length === 0 ? <p class="muted">No spare trailers.</p> : null}
      {spares.map((tr) => {
        const cond = trailerCondition(w, tr);
        const value = trailerValue(w, tr);
        const refurb = tr.status === "dropped" && tr.refurbUntilT === null && trailerRefurbishable(w, tr) && cond <= a.trailer.refurbMaxCondition;
        return (
          <div class="row" key={tr.id}>
            <span>
              {TRAILER_NAME[tr.type]} · {pct(cond)} · {Math.round(tr.odometer / 1000)}k of {Math.round(a.trailer.lifeMi[tr.type] / 1000)}k mi
              {tr.status === "listed" ? <span class="muted"> · for sale</span> : tr.refurbUntilT !== null ? <span class="muted"> · in the shop</span> : null}
            </span>
            {/* Page batch P11, item 1: the bill comes from cash: P9's second tap (sitsui.ts refurbTap); a trailer has no truck, so
                the row is keyed to its stand-in, { id: -tr.id }. */}
            {refurb ? (
              <TwoTap t={{ id: -tr.id }} x={refurbTap(w, tr)} go={() => act({ type: "refurbish_trailer", trailerId: tr.id }, "In the shop for a day")}>
                {(tap) => (
                  <Btn act="refurbish_trailer" sm onClick={tap} help="yard.refurb">
                    Refurbish · {fd(a.trailer.refurbFd[tr.type])}
                  </Btn>
                )}
              </TwoTap>
            ) : null}
            {tr.status === "dropped" && tr.refurbUntilT === null ? (
              <Btn act="list_trailer" sm help="yard.sellTrailer" onClick={() => act({ type: "list_trailer", trailerId: tr.id, askFd: value, floorFd: value * 0.6, stepFd: value * 0.05 }, `Listed at ${fd(value)} FD`)}>
                Sell · {fd(value)}
              </Btn>
            ) : null}
            {/* Client batch 8a item 6: a listed trailer can come off sale (engine withdraw_listing). */}
            {(() => {
              const sale = tr.status === "listed" ? w.listings.find((x) => x.status === "open" && x.trailerId === tr.id) : undefined;
              return sale ? (
                <Btn act="withdraw_listing" sm help="yard.offSale" onClick={() => act({ type: "withdraw_listing", listingId: sale.id }, PENDING.offSaleTrailer)}>
                  {PENDING.takeOffSale} · {PENDING.forSaleAt(fd(sale.askFd))}
                </Btn>
              ) : null;
            })()}
            {tr.status === "dropped" ? (
              <Btn act="scrap_trailer" sm danger help="yard.scrapTrailer" onClick={(ev) => confirmAct({ verb: "Scrap", item: `this ${name(tr.type)}`, costFd: null, costLine: "", does: [CONFIRM.scrapTrailer(name(tr.type), fd(trailerScrapFd(w, tr))), scrapCreditLine(w, tr, "trailer")].filter(Boolean).join(" "), risk: CONFIRM.scrapRisk(fd(trailerValue(w, tr))), go: `Scrap · ${fdFull(trailerScrapFd(w, tr))} FD`, destructive: true, run: () => act({ type: "scrap_trailer", trailerId: tr.id }, "Trailer scrapped") }, ev)}>
                Scrap · {fd(trailerScrapFd(w, tr))}
              </Btn>
            ) : null}
          </div>
        );
      })}
      <div class="row">
        {/* Lands on the Dealer's trailers, not its used trucks at the top (QA's R6 replay). */}
        <Btn help="yard.buyTrailer" onClick={() => (setTab("market"), setTimeout(() => document.getElementById("dealer-trailers")?.scrollIntoView({ block: "start" }), 50))}>Buy a trailer</Btn>
        {/* Yards open: the Business screen, whose next step says what the yard brings and how far the cash is from it. */}
        <Btn ghost help="yard.more" onClick={() => (yardsOpen ? setTab("business") : setDoor(!door))}>
          More yard space
        </Btn>
      </div>
      {door && !yardsOpen ? (
        <div class="stack">
          <p class="small">{DOOR.yard(layerDay(w, "businesses"))}</p>
          <div class="row">
            {DOOR.yardButtons.map((b) => (
              <Btn sm key={b} help="yard.makeRoom" onClick={() => setTab("fleet")}>
                {b}
              </Btn>
            ))}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
