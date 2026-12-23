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
    summary: "Short answers to the puzzles new players hit most, each with a link to the article that explains it in full.",
    level: "reference",
    body: [
      p("The questions players ask most, answered from the rules the world runs today. Each answer is short; the link after it goes to the whole story."),

      h2("Bidding and the dispatcher"),
      ...qa(
        "My dispatcher isn't bidding. Is it broken?",
        p(
          `Probably not. A new company's dispatcher starts ${cfg.guard.dispatcherDefaultOn ? "on" : "switched off"}: the Truck tab's dispatcher card has the switch.${
            cfg.freeEntry.firstBidByHand
              ? " And on a one-truck company it also waits, with the truck at home, until you've placed one bid or booked one load by hand. After that first choice it works on its own."
              : ""
          } If it's on and still not bidding, its rules may rule out every load in reach: too picky a margin, too short an empty run. The truck's card says so and offers a way out. See ${link("you-vs-your-dispatcher")} and ${link("standing-orders")}.`,
        ),
      ),
      ...qa(
        "I bid lower than the winner. Why did I lose?",
        p(
          `Price isn't everything. The poster scores every bid at or under its ${term("ceiling")}, and the best score wins. The score adds up three parts, plus a small edge for a carrier based near the pickup:`,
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
          `${cfg.board.refuseOverCeiling ? "A bid over the ceiling is refused." : "A bid over the ceiling ranks below every bid within it."} So a nearer truck with a better record can win at a higher rate. The result card names the winner; their page shows their record. See ${link("bidding")} and ${link("reputation")}.`,
        ),
      ),

      h2("Time"),
      ...qa(
        "Can I pause the game?",
        p(
          `Not the live world. It's one world shared by everyone, and a game day there takes ${num(cfg.time.realHoursPerGameDayLive)} real hours whether you're watching or not. Your trucks keep driving the loads they have while you're away, and your dispatcher, once it's on, keeps finding them more. A test world is yours alone, and that one pauses and runs faster. See ${link("game-time")} and ${link("worlds")}.`,
        ),
      ),
      ...qa(
        "Why are some tabs and tiles locked?",
        p(
          `Until your first load is booked, the game keeps you on Truck and Loads, so the board gets your attention. After that, some tiles open as your company grows (Staff at a second truck, the Dealer when your own truck is within reach), and some on days of the beta. A locked tile says what opens it. See ${link("screens-more")} and ${link("the-unlock-ladder")}.`,
        ),
      ),

      h2("Money"),
      ...qa(
        "My truck is just sitting. Does that cost anything?",
        p(
          `Yes. A crewed truck idling burns about ${gal(cfg.costs.idleFuelGalPerDay)} of diesel a day, and a driver idle away from home for a day or more costs ${fd(cfg.labor.driver.perDiemFd)} a day in ${term("per-diem")}. An owned truck unused for ${days(cfg.costs.idleFeeAfterDays)} or more also pays an idle fee of ${fd(cfg.costs.idleFeePerDay)} a day, parked or not. See ${link("when-a-truck-sits")}.`,
        ),
      ),
      ...qa(
        "I delivered a load. Why didn't my cash go up by the whole pay?",
        p(
          `On a leased truck, the lessor keeps its share of the load's pay: ${pct(cfg.costs.npcLeaseShareOfGross)}.${pay.enabled && pay.lessorPaysOnDelivery ? " On the truck you start with, it also pays you the rest the day you deliver." : ""}${
            settle > 0 ? ` Every payment for a load also carries a settlement fee of ${pct(settle)}, which the seller pays.` : ""
          }${lease.enabled ? ` A leased truck also has a weekly minimum rent: if the lessor's share of the week's loads comes to less, the difference is taken from cash at the week's end.` : ""}${
            lease.enabled && lease.byValue.enabled
              ? ` And on the lease you start with, ${pct(lease.byValue.escrowShareOfPay)} of each settlement is held back as your lease deposit until the deposit is whole. That money is still yours: it comes back when the truck goes back${lease.byValue.depositToPurchase ? ", and counts toward your first truck of your own" : ""}.`
              : ""
          }`,
        ),
        p(
          pay.enabled
            ? `On any other truck, your own included, the shipper pays on ${term("net-terms")}: the money arrives ${days(pay.termsDays)} after delivery, unless you take it sooner for a fee. See ${link("getting-paid")} and ${link("how-carriers-get-paid")}.`
            : `See ${link("getting-paid")}.`,
        ),
      ),
      ...qa(
        "Why is there a weekly charge on my cash?",
        p(
          `That's the holding cost. Each week, cash above your working capital pays ${pct(cfg.holdingCost.weeklyRate)}. Working capital is the larger of ${fd(cfg.holdingCost.minProtectedFd)} and what you spent over the last four weeks, so a company that spends what it earns barely pays it.${
            cfg.cashReserve.enabled ? " The Reserve, a shelf beside your cash, shelters some savings from it." : ""
          } See ${link("holding-cost-and-reserve")}.`,
        ),
      ),
      ...qa(
        "What happens if I run out of money?",
        p(
          `You can go into the red for a while. At each weekly check the game looks at your cash${cfg.insolvency.countReserve ? " and your Reserve" : ""}; below minus ${fd(cfg.insolvency.debtLimitFd)} counts as a week in debt. After ${num(cfg.insolvency.weeksInDebt)} such weeks in a row the company is wound up: its trucks are sold off and its debts settled as far as they go. You can start again once the winding-up is done, at least ${days(cfg.insolvency.restartAfterDays)} after it began. Julia warns you before the check that would count. See ${link("going-broke")}.`,
        ),
      ),
      ...qa(
        "Why did diesel get dearer?",
        p(
          `The game's diesel doesn't follow real pump prices. It starts at its base price and moves only with the economy's ${term("rack-spread", "rack spread")}, the published dial that sets diesel around its base: at most ${pct(cfg.stabilizers.rackSpreadBand)} either side. When diesel rises, shippers pay a fuel surcharge that covers ${pct(cfg.fuel.surchargePassThrough)} of the rise for a truck at the reference mileage. See ${link("fuel")}.`,
        ),
      ),

      h2("Growing"),
      ...qa(
        "How many trucks may I run?",
        p(
          k.enabled
            ? `As many as your stake allows, up to the game's cap of ${num(cfg.company.maxTrucks)}${cat.enabled ? `, and as many as your yard holds: ${num(cat.trucksWithoutYard)} without a yard of your own` : ""}. The stake is FD you set aside:`
            : `Up to ${num(cfg.company.maxTrucks)}.`,
        ),
        ...(k.enabled ? [table(["Trucks", "FD staked"], capRows)] : []),
        p(`See ${link("stakes-and-bonds")}, ${link("yards-and-upgrades")} and ${link("fleet-scale")}.`),
      ),

      h2("Other companies"),
      ...qa(
        "Who am I bidding against?",
        p(
          sw.humansOnly
            ? `Other people. The shared world has no companies run by the game. See ${link("who-else-is-out-there")}.`
            : `Other people, and companies run by the game that play by the same rules. A company's page says which. See ${link("who-else-is-out-there")}.`,
        ),
      ),
      ...qa(
        "Can other players see how much money I have?",
        p(`No. They see your size, your record, a credit band and your rank. Your cash and net worth are yours alone. See ${link("your-company-page")}.`),
      ),
      ...qa(
        "Do trophies or records pay anything?",
        p(`No. They're for pride, and for postcards. Miles are what the race counts; see ${link("miles")}.`),
      ),
      julia(`Can't find your question? Try the wiki's search, or ask me What now? in the game. And if the game did something it shouldn't, ${link("feedback", "tell the team")}.`),
    ],
  });
};
