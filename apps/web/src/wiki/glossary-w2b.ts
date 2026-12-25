import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { pct } from "./kit.js";
import { DISTRICT } from "../copy-district.js";

/**
 * Pack W2B's glossary terms (articles M5, M6, M7, O1, O2, D1, D2, F2), in glossary.ts's shape: the words these articles
 * introduce that no other pack plainly owns. Trucking words the from-zero pack defines (appointment, detention, invoice,
 * restart and the like) are explained in place in these articles rather than defined twice. Figures from the config.
 */
export function glossaryW2b(cfg: EconomyConfig): Term[] {
  const w = cfg.windows;
  const k = cfg.token.payment;
  const fc = k.factoring.contract;
  return [
    { id: "commodity", word: "Commodity", def: "What a load is made of, from fresh produce to steel. It sets the trailer, the kind of dock, the deadline's slack and whether the load spoils.", article: "places-and-commodities" },
    { id: "place", word: "Place", def: cfg.freight.districts?.enabled === true ? DISTRICT.glossaryPlace : "A town or metro on the map where freight starts or ends. Each place belongs to one market, the hub whose board its loads trade on.", article: "places-and-commodities" },
    { id: "ready", word: "Ready", def: "When a load can first be loaded at its shipper. Arrive earlier and the truck waits at the dock, unpaid.", article: "delivery-windows" },
    { id: "pick-up-by", word: "Pick up by", def: "When a load's pickup closes. A truck not at the shipper by then is a no-show; a load nobody booked by then is lost.", article: "delivery-windows", seeAlso: "pickup-window" },
    { id: "deliver-by", word: "Deliver by", def: "A load's one deadline: at the receiver by then is on time, after it is late, with a claim and a mark on the record.", article: "delivery-windows" },
    { id: "release", word: "Release", def: `Giving a booked load back before it is picked up: a claim of ${pct(w.cancelClaimShare.early)} of its pay, more in its last days, and a mark on the record.`, article: "delivery-windows", heading: "releasing-a-load" },
    { id: "booking-ahead", word: "Booking ahead", def: "Booking a truck's next load while it is still on a job. One ahead, never two.", article: "delivery-windows", heading: "booking-ahead" },
    { id: "lost-load", word: "Lost load", def: "A load nobody booked before its pickup closed. It is gone for good and never posted again.", article: "delivery-windows", heading: "lost-loads" },
    { id: "dock-clock", word: "Dock clock", def: "The little clock on a load that shows its deadline as a time of day. An amber lamp on its rim means there is little time to spare.", article: "delivery-windows", heading: "where-it-is-in-the-game" },
    { id: "slot", word: "Slot", def: "The hour an appointment dock gives a truck to unload. Too early and it waits for the slot; too late and it waits for the next one.", article: "docks-and-detention", heading: "appointment-docks", seeAlso: "appointment" },
    { id: "daylight-dock", word: "Daylight dock", def: "A flatbed dock: open in daylight hours on working days, because cranes and forklifts load open decks in the open air.", article: "docks-and-detention", heading: "daylight-docks" },
    { id: "pay-card", word: "Pay card", def: "The card that opens when a load is delivered: what it paid, each cost, and what reached your account.", article: "getting-paid", heading: "the-pay-card", seeAlso: "lease-deposit" },
    { id: "cash-now", word: "Cash now", def: `Selling one open invoice today instead of waiting for it: a fee from ${pct(k.cashNow.spotPct)} of it, a little more for each day since the delivery.`, article: "getting-paid", heading: "cash-now" },
    { id: "factoring-contract", word: "Factoring contract", def: `A ${fc.months}-month contract under which every invoice is paid on delivery, less a share set by your fleet's size. No early exit.`, article: "getting-paid", heading: "factoring", seeAlso: "factoring" },
    { id: "floor", word: "Floor", def: "The least your dispatcher will take for a load: your break-even plus the margin you set. It eases as a truck waits for a load.", article: "standing-orders", heading: "how-picky-the-floor" },
  ];
}
