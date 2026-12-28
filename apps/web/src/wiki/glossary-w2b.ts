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
    { id: "commodity", word: "Commodity", def: "What a load is made of, from fresh produce to steel. It decides which trailer you need, what kind of dock you use, how much slack the deadline has and whether the load can spoil.", article: "places-and-commodities" },
    { id: "place", word: "Place", def: cfg.freight.districts?.enabled === true ? DISTRICT.glossaryPlace : "A town or metro area on the map where freight starts or ends. Each place belongs to one market, which is the hub whose board lists its loads.", article: "places-and-commodities" },
    { id: "ready", word: "Ready", def: "The earliest a load can be picked up from its shipper. If you get there sooner, the truck waits at the dock and you don't get paid for the wait.", article: "delivery-windows" },
    { id: "pick-up-by", word: "Pick up by", def: "When a load's pickup closes. If your truck isn't at the shipper by then, it's a no-show. If nobody has booked the load by then, it's lost.", article: "delivery-windows", seeAlso: "pickup-window" },
    { id: "deliver-by", word: "Deliver by", def: "A load's deadline. Get to the receiver by then and you're on time. Any later and you're late, which means a claim and a mark on your record.", article: "delivery-windows" },
    { id: "release", word: "Release", def: `Giving back a load you've booked before you pick it up. It costs you a claim of ${pct(w.cancelClaimShare.early)} of the load's pay, more in its last days, and a mark on your record.`, article: "delivery-windows", heading: "releasing-a-load" },
    { id: "booking-ahead", word: "Booking ahead", def: "Booking a truck's next load while it's still on a job. You can book one load ahead, never two.", article: "delivery-windows", heading: "booking-ahead" },
    { id: "lost-load", word: "Lost load", def: "A load nobody booked before its pickup closed. It's gone for good and never gets posted again.", article: "delivery-windows", heading: "lost-loads" },
    { id: "dock-clock", word: "Dock clock", def: "The little clock on a load that shows its deadline as a time of day. An amber light on its rim means you don't have much time to spare.", article: "delivery-windows", heading: "where-it-is-in-the-game" },
    { id: "slot", word: "Slot", def: "The hour a dock with appointments gives your truck to unload. If it's early, it waits for its slot. If it's late, it waits for the next one.", article: "docks-and-detention", heading: "appointment-docks", seeAlso: "appointment" },
    { id: "daylight-dock", word: "Daylight dock", def: "A dock for flatbeds. It's open during daylight hours on working days, because flatbeds are loaded outdoors with cranes and forklifts.", article: "docks-and-detention", heading: "daylight-docks" },
    { id: "pay-card", word: "Pay card", def: "The card that opens when you deliver a load. It shows what the load paid, what each cost was and how much made it to your account.", article: "getting-paid", heading: "the-pay-card", seeAlso: "lease-deposit" },
    { id: "cash-now", word: "Cash now", def: `Selling one open invoice today instead of waiting for it to be paid. Without a factoring contract, the fee is at least ${pct(k.cashNow.spotPct)} of the invoice. It goes up a little as the invoice gets older.`, article: "getting-paid", heading: "cash-now" },
    { id: "factoring-contract", word: "Factoring contract", def: `A ${fc.months}-month contract that pays every invoice on delivery, minus a share that depends on the size of your fleet. You can't get out of it early.`, article: "getting-paid", heading: "factoring", seeAlso: "factoring" },
    { id: "floor", word: "Floor", def: "The least your dispatcher will take for a load. It's your break-even plus the margin you set, and it comes down as a truck waits for a load.", article: "standing-orders", heading: "how-picky-the-floor" },
  ];
}
