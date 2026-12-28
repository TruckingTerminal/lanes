import type { EconomyConfig } from "@lanes/config";
import { article, days, fd, gal, h2, h3, julia, link, list, p, term } from "../../kit.js";
import { ARRIVAL, DISPATCHER, DOOR, NEEDS, TRUCK } from "../../../copy.js";
import { CALL } from "../../../copy-call.js";
import { COCKPIT, DESK, PLAN } from "../../../copy-cockpit.js";
import { PENDING } from "../../../copy-pending.js";
import { PENDING_RULES } from "../../../copy-pending-rules.js";
import { CONTRACT_UX } from "../../../copy-standing.js";
import { STAFF } from "../../../copy-staff.js";
import { WINDOWS } from "../../../copy-windows.js";
import { controls, said, screenFirst, screenIntro, ui } from "../../w6b-shared.js";

/**
 * R4, the Truck tab card by card. True to ui/panels/Fleet.tsx (the truck card; copy.ts TRUCK, copy-cockpit.ts COCKPIT),
 * the needs strip and the ways out (SitsUI, help keys needs.* and ways.*), the dispatcher's desk and its limits
 * (Dispatcher, LimitsUI: desk.*, limits.*; config guard.dispatcherDefaultOn and freeEntry.firstBidByHand), the day plan
 * (plan.*), the call slip (call.*), contracts and tenders (contract.*, tender.*), and the yard (yard.*). The control
 * lines are the game's own (helplines.ts); the idle costs are config costs and labor.driver.perDiemFd (step.ts, labor.ts).
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.costs;
  const firstHand = cfg.freeEntry.firstBidByHand;
  // The dispatcher's empty-run order: its own words where the owner's limits carry it (limitsui.ts emptyRunShown), else the older tick's.
  const runOrder = cfg.dispatcher.limits.enabled && cfg.dispatcher.limits.repositionPays ? PENDING.runFormLead : DISPATCHER.moveIdle;
  return article({
    id: "screens-truck",
    section: "reference",
    title: "The Truck tab, card by card",
    summary: "Every card and button on the Truck tab: the truck's card, what it needs, the ways out of a town, the dispatcher's desk, the day plan, contracts and the yard.",
    level: "reference",
    body: [
      p(
        `The Truck tab is where your trucks live. If you have one truck, it shows that truck. With two or more, it becomes Trucks, a list where you press a truck to open its card. Everything you can do with a truck starts here. The tables describe each control in the game's own words, and the articles linked under each part explain the rules behind them.`,
      ),
      h2("Your trucks"),
      screenIntro("fleet"),
      p(
        "Each row is a truck. It shows the truck's number, where it is, what it's carrying and what it does next. Press a row to open the truck's card, and the map moves to that truck. The card is a stack of short sections, and most of them stay closed until you need them.",
      ),
      h3("The truck's card"),
      p(
        `The top of the card says where the truck is and what it's doing: hauling a load, running empty, waiting at a dock, resting, or idle in a town. Below that are its load (with the pay and the ${term("deliver-by")} time), its next few days and its buttons. The buttons you'll use most are in view, and the rest are under ⋯.`,
      ),
      controls([
        [`a truck's row, headed ${said("Truck", "ui/panels/Fleet.tsx")} and its number`, "truck.row", "1"],
        [ui(TRUCK.bidByHand), "truck.bidByHand"],
        [said("Hire a driver", "logic.tsx"), "truck.hireDriver"],
        [said("Park", "ui/panels/Fleet.tsx"), "truck.park"],
        [said("Back on the road", "ui/panels/Fleet.tsx"), "truck.unpark"],
        [`${said("⋯", "ui/panels/Fleet.tsx")}, on a phone: the actions that don't fit`, "truck.moreActions"],
        ["the list of towns to send it to empty", "truck.sendSelect"],
        [`${said("Send to", "copy.ts")} and the town (or ${said("Send empty to", "copy.ts")} the town, with the miles)`, "truck.sendTo", "the town"],
        [`${said("Fix", "copy.ts")}, with the defects and the price`, "truck.fixDefects"],
        [said("Sell", "ui/panels/Fleet.tsx"), "truck.sell"],
        [ui(PENDING.takeOffSale), "truck.offSale"],
        [said("Return lease", "ui/panels/Fleet.tsx"), "truck.returnLease"],
        [`${said("Release", "copy-windows.ts")}, with the price, under a load that can't make its window`, "truck.release"],
        [ui(WINDOWS.askKeepButton), "truck.keepLoad"],
        [`${said("Send", "copy-fixes.ts")}, with the driver, the town they ride from, the time and the fare`, "truck.sendRider"],
        [`${ui(PENDING.expediteVerb)}, with the day it would be ready and the fee`, "truck.expedite"],
      ]),
      p(
        `${link("a-trip")} follows a truck from booking to delivery, ${link("wear-and-repair")} covers defects and rebuilds, and ${link("the-used-market")} covers selling.`,
      ),
      h3("Home time"),
      p(
        "Drivers need days at home. The Home time section gives you the ways to get a truck there. You can send it now or after its current job, for days off or just to work from home. Each choice shows the miles and the cost before the truck goes.",
      ),
      controls([
        [ui(COCKPIT.home), "truck.homeFold"],
        [`${said("Run home now for", "copy-pending.ts")} the number of days off`, "truck.runHomeDays"],
        [ui(PENDING.sendHomeWork), "truck.runHomeWork"],
        [`${said("Head home after this", "copy-pending.ts")} load (or run) for the number of days off`, "truck.afterHomeDays"],
        [`${ui(PENDING_RULES.homeAfterWork(true))} (it says run instead of load when the truck is running empty)`, "truck.afterHomeWork"],
        [`${said("Run home now for", "copy-pending-rules.ts")} the number of days off, on a truck running empty`, "truck.turnHomeDays"],
        [ui(PENDING.callOffHome), "truck.callOffHome"],
      ]),
      p(`${link("home-time-rules")} and ${link("fatigue-and-home")} explain why it matters.`),
      h3("The card's other sections", "the-folds"),
      controls([
        [`the section headed ${ui(COCKPIT.owned)} or ${ui(COCKPIT.leased)}, with the truck's condition and miles`, "truck.termsFold"],
        [`${ui(COCKPIT.nextPlan)} (or the load it has its eye on)`, "truck.nextFold"],
        [ui(TRUCK.today), "truck.todayFold"],
        [ui(COCKPIT.yard), "truck.yardFold"],
      ]),
      h2("When a truck needs you"),
      p(
        `When a truck can't move on its own, a strip at the top of its card tells you why, with a button that takes you to the fix. You might need to hire a driver, pay a loan that's due or place your first bid, or the truck might be in a town with nothing worth hauling out of it. A truck that sits costs you money. With a driver, it burns about ${gal(k.idleFuelGalPerDay)} of diesel a day just idling. A driver who sits idle away from home for a day or more costs you ${fd(cfg.labor.driver.perDiemFd)} a day in ${term("per-diem")}. If you own the truck and it goes unused for ${days(k.idleFeeAfterDays)}, you pay another ${fd(k.idleFeePerDay)} a day. ${link("when-a-truck-sits")} has the full bill.`,
      ),
      controls([
        [ui(ARRIVAL.showBoard), "needs.showBoard"],
        [ui(DISPATCHER.letBid), "needs.letBid"],
        [said("Hire a dispatcher", "logic.tsx"), "needs.hireDispatcher"],
        [said("Seat a co-driver", "logic.tsx"), "needs.coDriver"],
        [said("Money", "logic.tsx"), "needs.money"],
        [ui(PENDING.cureNowButton), "needs.loan"],
        [ui(NEEDS.waysOut), "needs.waysOut"],
      ]),
      h3("Ways out"),
      p(
        "When a truck is stuck with little or nothing in reach that pays, Ways out lists what you can do about it. You might book a load there that does pay, place a bid that would, run empty to a better town, or run home. You might also change the dispatcher's rule that's keeping the truck parked.",
      ),
      controls([
        [`${said("Book now:", "copy-pending.ts")} the load and its profit`, "ways.book"],
        [`${said("Bid by hand on", "copy-pending.ts")} the load`, "ways.bid"],
        [`${said("Send to", "copy.ts")} and the town`, "ways.run"],
        [ui(PENDING.sendHomeWork), "ways.runHome"],
        ["the rule it offers to change, in the words of the change", "ways.order"],
        [ui(PENDING.stopRuns), "ways.stopRuns"],
        [ui(PENDING.waysOutBoard), "truck.waysBoard"],
      ]),
      h2("The dispatcher's desk"),
      screenIntro("desk"),
      p(
        `The desk has the rules your ${term("dispatcher")} follows: how far above ${term("break-even")} a load has to pay, how far a truck can run empty to a pickup, and how long drivers stay out. The rules you'll need less often are in a section below. Your dispatcher starts ${cfg.guard.dispatcherDefaultOn ? "on" : "off"}.${
          firstHand ? " If you only have one truck, it also waits until you've placed a bid or booked a load by hand, so the first choice is yours." : ""
        } The first time you switch it on, a short setup asks how far from home it can go and how picky it should be.`,
      ),
      controls([
        [ui(DISPATCHER.switchLabel), "desk.bidForMe"],
        [ui(DESK.style.rolling), "desk.styleRolling"],
        [ui(DESK.style.balanced), "desk.styleBalanced"],
        [ui(DESK.style.picky), "desk.stylePicky"],
        [`the slider beside ${ui(DESK.picky)}`, "desk.floorSlide"],
        [`the slider beside ${ui(DESK.empty)}`, "desk.emptySlide"],
        [ui(DESK.spot), "desk.spot"],
        [`the days box beside ${ui(DISPATCHER.homeAfter)}`, "desk.homeAfter"],
        [ui(PENDING.nightStopSwitchName), "desk.nightStop"],
        [ui(DISPATCHER.moreRules), "desk.moreRules"],
        [`the box after ${ui(DISPATCHER.bidAtClears)} (the wording depends on how it prices)`, "desk.bidPct"],
        [ui(PENDING.limitsRegionLabel), "desk.region"],
        [ui(PENDING.limitsCheapOut), "desk.cheapOut"],
        [`${ui(runOrder)} …`, "desk.runOrder"],
        [`${ui(PENDING.contractsFormLabel)} …`, "desk.tenders"],
        [ui(DESK.didTitle), "desk.didFold"],
        [ui(DISPATCHER.save), "desk.save"],
        [said("Defaults", "ui/panels/Dispatcher.tsx"), "desk.defaults"],
      ]),
      controls(
        [
          [ui(PENDING.limitsRegionAsk), "limits.region"],
          [ui(PENDING.limitsMarginAsk), "limits.margin"],
          [ui(PENDING.limitsGo), "limits.go"],
        ],
        "The setup the first time you switch it on",
      ),
      p(
        `${link("you-vs-your-dispatcher")} compares bidding by hand with letting your dispatcher bid. ${link("standing-orders")} explains each rule, ${link("the-owners-limits")} explains the limits, and ${link("the-dispatcher-at-work")} explains what it does each round.`,
      ),
      h3("The call slip"),
      p(
        "Each round, the dispatcher picks a load for each free truck and shows you its pick on a slip. The slip has the load, why the dispatcher chose it, and the other loads it looked at. You can take a different one, send the truck home, or leave the pick as it is.",
      ),
      controls([
        ["the dispatcher's half of the slip, its pick and why", "call.why"],
        [ui(CALL.bookIt), "call.book"],
        [ui(CALL.openBid), "call.bid"],
        [ui(CALL.sendHomeButton), "call.home"],
        [ui(CALL.leave), "call.leave"],
        [`${ui(PENDING.offerYes)}, on an order your dispatcher offers`, "offer.yes"],
        [ui(PENDING.offerNo), "offer.no"],
      ]),
      h2("The next three days"),
      screenIntro("plan"),
      p(
        "The plan shows each truck's next three days as a strip, with its loads, empty runs, waits at docks, rest and days off. An open stretch is time when the truck has no work booked. Press it to find a load that fits where and when the truck will be free.",
      ),
      controls([
        ["a truck's number, at the start of its strip", "plan.truck", "1"],
        ["a block on the strip", "plan.block"],
        [`a stretch marked ${ui(PLAN.open)} that a load could fill`, "plan.gapFill"],
        [`a stretch marked ${ui(PLAN.open)} that nothing can fill`, "plan.gap"],
        [`${said("Loads from", "copy-cockpit.ts")} and the place`, "plan.findLoads"],
      ]),
      h2("Contracts and tenders"),
      p(
        `A contract is a deal between you and a shipper: a set number of loads a week at a fixed rate, for a set length of time. When a contract load is ready, the shipper ${term("tender", "tenders")} it to you, which means they offer it to you. You pick a truck for it or let it go.${cfg.contracts.direct.enabled ? ` Contract offers come through a sales rep. You can hire one on Staff, under ${STAFF.managers}.` : ""} ${link("contracts-and-tenders")} has the rules, and ${link("contracts-or-spot")} helps you choose.`,
      ),
      controls([
        [ui(CONTRACT_UX.how), "contract.how"],
        [ui(CONTRACT_UX.sign), "contract.sign"],
        [`${ui(CONTRACT_UX.decline)}, on an offer`, "contract.decline"],
        [`${ui(CONTRACT_UX.staff)} ›`, "contract.staff"],
        ["the list of trucks on a tender", "tender.truck"],
        [said("Accept", "ui/panels/Contracts.tsx"), "tender.accept"],
        [said("Leave it for the board", "ui/panels/Contracts.tsx"), "tender.leave"],
      ]),
      h2("The yard"),
      p(
        `The yard has what isn't on the road, like spare trailers and parked trucks. It also shows how many trucks you're allowed to run. From here, you can swap trailers, rent one, sell or scrap what you don't need, or lease a truck to another carrier. ${link("trailers-and-the-yard")} and ${link("yards-and-upgrades")} explain the limits.`,
      ),
      controls([
        [`${said("Hook the", "ui/panels/Yard.tsx")} trailer, with its condition`, "yard.hook"],
        ["the list of trailers to rent", "yard.rentPick"],
        [said("Rent", "ui/panels/Yard.tsx"), "yard.rent"],
        [`${said("Refurbish", "ui/panels/Yard.tsx")}, with the price`, "yard.refurb"],
        [`${said("Sell", "ui/panels/Yard.tsx")}, with the price, on a spare trailer`, "yard.sellTrailer"],
        [`${said("Scrap", "ui/panels/Yard.tsx")}, with what you'd get for it, on a dropped trailer`, "yard.scrapTrailer"],
        [said("Buy a trailer", "ui/panels/Yard.tsx"), "yard.buyTrailer"],
        [`${said("Trade in", "ui/panels/Yard.tsx")}, with the offer`, "yard.tradeIn"],
        [`${said("Scrap", "ui/panels/Yard.tsx")}, with what you'd get for it and what it's worth, on a truck`, "yard.scrap"],
        [ui(PENDING.loanHeldLink), "yard.loan"],
        ["the weekly price box", "yard.leasePrice"],
        [said("Offer for lease /wk", "ui/panels/Yard.tsx"), "yard.offerLease"],
        [said("Return to its owner", "ui/panels/Yard.tsx"), "yard.returnOwner"],
        [said("More yard space", "ui/panels/Yard.tsx"), "yard.more"],
        [`the buttons under it: ${DOOR.yardButtons.map(ui).join(", ")}`, "yard.makeRoom"],
      ]),
      julia(`New here? My advice on the Truck tab is the same for everyone. ${screenFirst("fleet")}`),
    ],
  });
};
