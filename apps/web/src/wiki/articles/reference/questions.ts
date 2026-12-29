import type { EconomyConfig } from "@lanes/config";
import { article, days, fd, gal, h2, h3, julia, link, num, p, pct, table, term } from "../../kit.js";
import { worldSwitches } from "../../w6b-shared.js";

/**
 * R3, common puzzles answered, each checked against the engine rather than the Guide: the dispatcher's start (config
 * guard.dispatcherDefaultOn; engine standingOrders.ts ordersWaitForHand with freeEntry.firstBidByHand), the bid score
 * (standingOrders.ts scoreBid with board.scoreWeights and home.ts homeEdge), the idle costs (step.ts; labor.ts per diem),
 * payment (token.payment: lessorPaysOnDelivery, termsDays), the lessor's share (costs.npcLeaseShareOfGross) and the
 * settlement fee (settlement.ts), the holding cost (solvency.ts workingCapital, chargeHoldingCost), the weekly solvency
 * check (solvency.ts checkSolvency), the truck cap (staking.ts truckCap; items.ts yardTrucks), and fuel (economics.ts).
 */
export default (cfg: EconomyConfig) => {
  const sw = worldSwitches(cfg);
  const w = cfg.board.scoreWeights;
  const pay = cfg.token.payment;
  const k = cfg.token.staking;
  const cat = cfg.token.catalogue;
  const lease = cfg.freeEntry.leases;
  const settle = cfg.token.settlementFee?.enabled ? cfg.token.settlementFee.share : 0;
  const capRows = k.enabled
    ? k.truckTiers.map(([trucks, stake]) => [num(trucks), stake > 0 ? fd(stake) : "None"])
    : [];

  const qa = (q: string, ...a: string[]) => [h3(q), ...a];

  return article({
    id: "questions",
    section: "reference",
    title: "Common questions",
    summary: "Short answers to the questions new players ask most, each with a link to the article that explains it in full.",
    level: "reference",
    body: [
      p("These are the questions players ask most, answered from the rules the world runs on today. Each answer is short, and the link after it takes you to the full story."),

      h2("Bidding and the dispatcher"),
      ...qa(
        "My dispatcher isn't bidding. Is it broken?",
        p(
          `Probably not. A new company's dispatcher starts ${cfg.guard.dispatcherDefaultOn ? "on" : "switched off"}, and the switch is on the dispatcher card in the Truck tab.${
            cfg.freeEntry.firstBidByHand
              ? " If you have one truck and it's at home, the dispatcher also waits until you've placed one bid or booked one load by hand. After that first choice, it works on its own."
              : ""
          } If it's on and still not bidding, its rules may be turning down every load in reach. Maybe the profit margin is set too high, or the empty run you allow is too short. The truck's card tells you when that happens and offers a way out. See ${link("you-vs-your-dispatcher")} and ${link("standing-orders")}.`,
        ),
      ),
      ...qa(
        "I bid lower than the winner. Why did I lose?",
        p(
          `Price isn't everything. The poster, the company that put the load on the board, scores every bid at or under its ${term("ceiling")}, and the best score wins. The score has three parts, plus a small edge for a carrier based near the pickup:`,
        ),
        table(
          ["Part", "Weight", "What earns it"],
          [
            ["Price", num(w.price, 2), "How far under the ceiling the bid is"],
            ["Reputation", num(w.reputation, 2), "Your reputation with shippers"],
            ["Distance", num(w.deadhead, 2), "How few empty miles your truck has to the pickup"],
          ],
        ),
        p(
          `${cfg.board.refuseOverCeiling ? "A bid over the ceiling is refused." : "A bid over the ceiling ranks below every bid within it."} So a nearer truck with a better record can win at a higher rate. The result card names the winner, and the winner's page shows their record. See ${link("bidding")} and ${link("reputation")}.`,
        ),
      ),

      h2("Time"),
      ...qa(
        "Can I pause the game?",
        p(
          `Not in the live world. Everyone shares that one, and a game day there takes ${num(cfg.time.realHoursPerGameDayLive)} real hours whether you're watching or not. While you're away, your trucks keep driving the loads they have, and your dispatcher keeps finding them more if you've switched it on. A test world is yours alone, so you can pause it or speed it up. See ${link("game-time")} and ${link("worlds")}.`,
        ),
      ),
      ...qa(
        "Why are some tabs and tiles locked?",
        p(
          `Until you book or bid on your first load, the game keeps you on Truck and Loads so you can focus on the board. After that, some tiles open as your company grows. Staff opens at your second truck, for example, and the Dealer opens when a truck of your own is within reach. Others open on a set day of the beta. A locked tile tells you what opens it. See ${link("screens-more")} and ${link("the-unlock-ladder")}.`,
        ),
      ),

      h2("Money"),
      ...qa(
        "My truck is just sitting. Does that cost anything?",
        p(
          `Yes. A truck with a driver burns about ${gal(cfg.costs.idleFuelGalPerDay)} of diesel a day just idling. A driver who sits idle away from home for a day or more also costs you ${fd(cfg.labor.driver.perDiemFd)} a day in ${term("per-diem")}. And if a truck you own goes unused for ${days(cfg.costs.idleFeeAfterDays)} or more, you pay an idle fee of ${fd(cfg.costs.idleFeePerDay)} a day, whether it's parked or not. See ${link("when-a-truck-sits")}.`,
        ),
      ),
      ...qa(
        "I delivered a load. Why didn't my cash go up by the whole pay?",
        p(
          `On a leased truck, the lessor (the company that owns the truck) keeps ${pct(cfg.costs.npcLeaseShareOfGross)} of the load's pay.${pay.enabled && pay.lessorPaysOnDelivery ? " On the truck you start with, it pays you the rest the day you deliver." : ""}${
            settle > 0 ? ` Every payment for a load also has a settlement fee of ${pct(settle)}, and the company that hauled the load pays it.` : ""
          }${lease.enabled ? ` A leased truck also has a minimum rent each week. If the lessor's share of that week's loads comes to less than the minimum, the difference comes out of your cash at the end of the week.` : ""}${
            lease.enabled && lease.byValue.enabled
              ? ` On the lease you start with, ${pct(lease.byValue.escrowShareOfPay)} of each load's pay is also held back until your lease deposit is paid in full. That money is still yours. You get it back when you return the truck${lease.byValue.depositToPurchase ? ", and it counts toward the first truck you buy" : ""}.`
              : ""
          }`,
        ),
        p(
          pay.enabled
            ? `On any other truck, including one you own, the shipper pays on ${term("net-terms")}. That means the money arrives ${days(pay.termsDays)} after delivery, unless you pay a fee to get it sooner. See ${link("getting-paid")} and ${link("how-carriers-get-paid")}.`
            : `See ${link("getting-paid")}.`,
        ),
      ),
      ...qa(
        "Why is there a weekly charge on my cash?",
        p(
          `That's the holding cost. Each week, you pay ${pct(cfg.holdingCost.weeklyRate)} of any cash you have above your working capital. Your working capital is ${fd(cfg.holdingCost.minProtectedFd)} or what you paid the game to run your company over the last ${num(cfg.seasonClose.workingCapitalWeeks)} weeks, whichever is larger. A company that spends what it earns barely pays anything.${
            cfg.cashReserve.enabled ? " The Reserve, a separate place to keep savings, protects some of your money from it." : ""
          } See ${link("holding-cost-and-reserve")}.`,
        ),
      ),
      ...qa(
        "What happens if I run out of money?",
        p(
          `You can go into the red for a while. Once a week, the game checks your cash${cfg.insolvency.countReserve ? " and your Reserve" : ""}. If you're below minus ${fd(cfg.insolvency.debtLimitFd)}, that counts as a week in debt. After ${num(cfg.insolvency.weeksInDebt)} weeks like that in a row, your company is liquidated. That means it's shut down and its trucks are sold, and the money pays off as much of its debt as it can. You can start again once that's finished, at least ${days(cfg.insolvency.restartAfterDays)} after it began. Julia warns you before a check that would count against you. See ${link("going-broke")}.`,
        ),
      ),
      h3("Why did diesel get more expensive?", "why-did-diesel-get-dearer"),
      p(
        `Diesel in the game doesn't follow real pump prices. It starts at a base price and only moves with the economy's ${term("rack-spread", "rack spread")}, a published dial that can take it at most ${pct(cfg.stabilizers.rackSpreadBand)} above or below that base. When diesel goes up, shippers pay a fuel surcharge. For a truck that gets the reference miles per gallon, the surcharge covers ${pct(cfg.fuel.surchargePassThrough)} of the increase. See ${link("fuel")}.`,
      ),

      h2("Growing"),
      h3("How many trucks can I run?", "how-many-trucks-may-i-run"),
      p(
        k.enabled
          ? `As many as your stake allows, up to the game's limit of ${num(cfg.company.maxTrucks)}.${cat.enabled ? ` Your yard has to have room for them too. Without a yard of your own, the most you can have is ${num(cat.trucksWithoutYard)}.` : ""} Your stake is FD you set aside. Here's how much you need:`
          : `Up to ${num(cfg.company.maxTrucks)}.`,
      ),
      ...(k.enabled ? [table(["Trucks", "FD staked"], capRows)] : []),
      // token.fees: until a person's carrier files its authority (engine fees.ts feeTruckLimit).
      ...(cfg.token.fees.enabled ? [p(`Until you file your authority, the most you can have is ${num(cfg.token.fees.includedTrucks)} (${link("the-weekly-fee-and-authority-fee", "the authority fee", "the-authority-fee")}).`)] : []),
      p(`See ${link("stakes-and-bonds")}, ${link("yards-and-upgrades")} and ${link("fleet-scale")}.`),

      h2("Other companies"),
      ...qa(
        "Who am I bidding against?",
        p(
          sw.humansOnly
            ? `Other people. The shared world has no companies run by the game. See ${link("who-else-is-out-there")}.`
            : `Other people, and companies run by the game that play by the same rules. A company's page tells you which kind it is. See ${link("who-else-is-out-there")}.`,
        ),
      ),
      ...qa(
        "Can other players see how much money I have?",
        p(`No. They can see your size, your record, a credit band and your rank. Only you can see your cash and net worth. See ${link("your-company-page")}.`),
      ),
      ...qa(
        "Do trophies or records pay anything?",
        p(`No. They're for pride, and for postcards. The race counts Miles. See ${link("miles")}.`),
      ),
      julia(`Can't find your question? Try the wiki's search, or ask me What now? in the game. And if the game did something it shouldn't, ${link("feedback", "tell the team")}.`),
    ],
  });
};
