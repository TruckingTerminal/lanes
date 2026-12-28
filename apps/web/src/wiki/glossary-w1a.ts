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
    { id: "receiver", word: "Receiver", def: "The business at the other end of a load. It unloads the goods and signs for them. It's also called the consignee.", article: "who-moves-freight", heading: "shippers-and-receivers" },
    { id: "owner-operator", word: "Owner-operator", def: "A driver who runs their own one-truck business, driving and dispatching it themselves. Every LANES company starts as one.", article: "who-moves-freight", heading: "owner-operators-and-leasing-on" },
    { id: "lease-on", word: "Lease on", def: "In real trucking, when an owner-operator hauls under a bigger carrier's authority and insurance for a share of each load's pay. LANES starts you on the lessor's truck instead.", article: "who-moves-freight", heading: "owner-operators-and-leasing-on" },
    // Z2 life-of-a-load
    { id: "tender", word: "Tender", def: "When a shipper offers a load, at a price they've already agreed on, to a carrier or broker it works with. The carrier or broker can take it or pass.", article: "life-of-a-load", heading: "the-steps-in-the-real-world" },
    { id: "rate-confirmation", word: "Rate confirmation", def: "The short form a broker and a carrier sign for one load. It lists the pickup, the delivery, the times and the pay.", article: "life-of-a-load", heading: "the-steps-in-the-real-world" },
    { id: "pickup-window", word: "Pickup window", def: "The stretch of time when the truck has to get to the shipper to load. In LANES, it runs from Ready to Pick up by.", article: "life-of-a-load", heading: "picked-up" },
    { id: "bill-of-lading", word: "Bill of lading", def: "The receipt for the goods, along with the terms they travel under. It's signed at the pickup. When it's signed again at delivery, it becomes the proof of delivery.", article: "life-of-a-load", heading: "the-steps-in-the-real-world" },
    { id: "proof-of-delivery", word: "Proof of delivery", def: "The receiver's signature saying the goods arrived. A carrier sends it in with the invoice to get paid.", article: "life-of-a-load", heading: "the-steps-in-the-real-world" },
    { id: "invoice", word: "Invoice", def: "A carrier's bill for a delivered load. In LANES, when you haul with a truck you own, the invoice waits under Money until the day it's due.", article: "how-carriers-get-paid", heading: "invoices-and-net-terms" },
    // Z3 how-freight-is-priced
    { id: "accessorial", word: "Accessorial", def: "An extra charge for work beyond the drive, like waiting at a dock, making an extra stop or unloading by hand.", article: "how-freight-is-priced", heading: "accessorials" },
    { id: "all-in-rate", word: "All-in rate", def: "What a load really pays when you add up the linehaul, the fuel surcharge and any extras.", article: "how-freight-is-priced", heading: "the-words-trucking-uses" },
    { id: "spot-market", word: "Spot market", def: "Loads priced one at a time at today's market rate. The LANES load board is a spot market.", article: "how-freight-is-priced", heading: "spot-and-contract" },
    { id: "contract-rate", word: "Contract rate", def: "A price agreed on ahead of time for steady freight on a lane and held for months. It's calmer than spot rates and changes more slowly.", article: "how-freight-is-priced", heading: "spot-and-contract" },
    // Z5 what-a-truck-costs
    { id: "cost-per-mile", word: "Cost per mile", def: "Everything it costs to drive a truck one mile: fuel, the driver, maintenance, repairs and a share of the insurance.", article: "what-a-truck-costs", heading: "two-kinds-of-cost" },
    // Z6 lanes-and-empty-miles
    { id: "lane", word: "Lane", def: "A one-way route between two markets. The two directions rarely pay the same.", article: "lanes-and-empty-miles", heading: "lanes" },
    { id: "empty-miles", word: "Empty miles", def: "Miles a truck drives without a load, whether it's going to a pickup, going home or leaving a quiet market. They cost money and don't earn any.", article: "lanes-and-empty-miles", heading: "deadhead-the-empty-miles" },
    // Z7 hours-of-service
    { id: "break", word: "Break", def: `Time off from driving in the middle of a shift.${cfg.hos.breakMinutes > 0 ? ` In LANES, it's ${num(cfg.hos.breakMinutes)} minutes after ${hours(cfg.hos.breakAfterHours)} of driving.` : ""}`, article: "hours-of-service", heading: "the-real-rules-in-short" },
    { id: "restart", word: "Restart", def: `A long rest that sets a driver's weekly hours back to zero.${cfg.hos.cycleHours > 0 ? ` In LANES, that takes ${hours(cfg.hos.restartHours)} in a row without driving.` : ""}`, article: "hours-of-service", heading: "the-real-rules-in-short" },
    { id: "eld", word: "ELD", def: "Short for electronic logging device. It's a box wired to the truck's engine that records a driver's hours, so nobody can fudge them.", article: "hours-of-service", heading: "electronic-logs" },
    { id: "team", word: "Team", def: `Two drivers who take turns driving one truck so it keeps rolling. In LANES, each one earns ${pct(cfg.labor.driver.teamPayShare)} of their own rate on every mile.`, article: "hours-of-service", heading: "teams" },
    { id: "sleeper-berth", word: "Sleeper berth", def: "The bed behind a highway tractor's seats, where a driver rests on the road.", article: "trucks-and-trailers" },
    // Z8 trucks-and-trailers
    { id: "securement", word: "Securement", def: "Tying a flatbed load down with chains, straps and tarps so it can't shift or blow off.", article: "trucks-and-trailers", heading: "flatbeds" },
  ];
}
