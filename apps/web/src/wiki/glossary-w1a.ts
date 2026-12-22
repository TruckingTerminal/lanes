import type { EconomyConfig } from "@lanes/config";
import type { Term } from "./glossary.js";
import { hours, num, pct } from "./kit.js";

/**
 * Pack W1A's glossary terms: the trucking words articles Z1 to Z8 (articles/from-zero) introduce, in glossary.ts's shape.
 * Terms glossary.ts already defines (shipper, broker, carrier, load, lessor, deadhead and the rest) are left to it.
 */
export function glossaryW1a(cfg: EconomyConfig): Term[] {
  return [
    // Z1 who-moves-freight
    { id: "receiver", word: "Receiver", def: "The business at the far end of a load: it unloads the goods and signs for them. Also called the consignee.", article: "who-moves-freight", heading: "shippers-and-receivers" },
    { id: "owner-operator", word: "Owner-operator", def: "A driver who runs their own one-truck business, driving and dispatching it themselves. Every LANES company starts as one.", article: "who-moves-freight", heading: "owner-operators-and-leasing-on" },
    { id: "lease-on", word: "Lease on", def: "In real trucking, an owner-operator hauling under a bigger carrier's authority and insurance for a share of each load's pay. LANES starts you on the lessor's truck instead.", article: "who-moves-freight", heading: "owner-operators-and-leasing-on" },
    // Z2 life-of-a-load
    { id: "tender", word: "Tender", def: "A shipper's offer of a load to a carrier or broker it works with, at an agreed price, to accept or pass.", article: "life-of-a-load", heading: "the-steps-in-the-real-world" },
    { id: "rate-confirmation", word: "Rate confirmation", def: "The short sheet a broker and a carrier sign for one load: the pickup, the delivery, the times and the pay.", article: "life-of-a-load", heading: "the-steps-in-the-real-world" },
    { id: "pickup-window", word: "Pickup window", def: "The time in which the truck must reach the shipper to load. In LANES, from Ready to Pick up by.", article: "life-of-a-load", heading: "picked-up" },
    { id: "bill-of-lading", word: "Bill of lading", def: "The receipt for the goods, signed at the pickup, and the terms they travel on. Signed again at delivery, it becomes the proof of delivery.", article: "life-of-a-load", heading: "the-steps-in-the-real-world" },
    { id: "proof-of-delivery", word: "Proof of delivery", def: "The receiver's signature that the goods arrived. A carrier sends it with the invoice to be paid.", article: "life-of-a-load", heading: "the-steps-in-the-real-world" },
    { id: "invoice", word: "Invoice", def: "A carrier's bill for a delivered load. On a truck you own in LANES, it waits under Money until its due day.", article: "how-carriers-get-paid", heading: "invoices-and-net-terms" },
    // Z3 how-freight-is-priced
    { id: "accessorial", word: "Accessorial", def: "A charge for extra work on a load beyond the drive: waiting at a dock, an extra stop, unloading by hand.", article: "how-freight-is-priced", heading: "accessorials" },
    { id: "all-in-rate", word: "All-in rate", def: "What a load really pays: the linehaul, the fuel surcharge and any extras together.", article: "how-freight-is-priced", heading: "the-words-trucking-uses" },
    { id: "spot-market", word: "Spot market", def: "Loads priced one at a time at today's market rate. The LANES load board is a spot market.", article: "how-freight-is-priced", heading: "spot-and-contract" },
    { id: "contract-rate", word: "Contract rate", def: "A price agreed ahead of time for steady freight on a lane, held for months. Calmer and slower than spot rates.", article: "how-freight-is-priced", heading: "spot-and-contract" },
    // Z5 what-a-truck-costs
    { id: "cost-per-mile", word: "Cost per mile", def: "Everything a mile of driving costs a truck, added up: fuel, the driver, maintenance, repairs, insurance's share.", article: "what-a-truck-costs", heading: "two-kinds-of-cost" },
    // Z6 lanes-and-empty-miles
    { id: "lane", word: "Lane", def: "A route between two markets, one way. The two directions of a lane rarely pay the same.", article: "lanes-and-empty-miles", heading: "lanes" },
    { id: "empty-miles", word: "Empty miles", def: "Miles a truck drives with no load: to a pickup, home, or out of a quiet market. They cost money and earn none.", article: "lanes-and-empty-miles", heading: "deadhead-the-empty-miles" },
    // Z7 hours-of-service
    { id: "break", word: "Break", def: `A rest off the wheel during a driving shift.${cfg.hos.breakMinutes > 0 ? ` In LANES, ${num(cfg.hos.breakMinutes)} minutes after ${hours(cfg.hos.breakAfterHours)} of driving.` : ""}`, article: "hours-of-service", heading: "the-real-rules-in-short" },
    { id: "restart", word: "Restart", def: `A long rest that sets a driver's weekly hours back to zero.${cfg.hos.cycleHours > 0 ? ` In LANES, ${hours(cfg.hos.restartHours)} in a row without driving.` : ""}`, article: "hours-of-service", heading: "the-real-rules-in-short" },
    { id: "eld", word: "ELD", def: "Electronic logging device: a box wired to the truck's engine that records a driver's hours, so they can't be quietly bent.", article: "hours-of-service", heading: "electronic-logs" },
    { id: "team", word: "Team", def: `Two drivers in one truck, taking turns, so it keeps rolling. In LANES each earns ${pct(cfg.labor.driver.teamPayShare)} of their own rate on every mile.`, article: "hours-of-service", heading: "teams" },
    { id: "sleeper-berth", word: "Sleeper berth", def: "The bed behind a highway tractor's seats, where a driver rests on the road.", article: "trucks-and-trailers" },
    // Z8 trucks-and-trailers
    { id: "securement", word: "Securement", def: "Tying a flatbed load down with chains, straps and tarps so it can't shift or blow off.", article: "trucks-and-trailers", heading: "flatbeds" },
  ];
}
