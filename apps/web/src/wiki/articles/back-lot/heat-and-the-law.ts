import type { EconomyConfig } from "@lanes/config";
import { article, days, example, fd, flow, h2, h3, julia, link, list, p, steps, table, term } from "../../kit.js";

/**
 * B5, heat and the law: heat, pull-ins, reviews, investigations and convictions (pack W7). A future season:
 * `robbery.lot.heat` (backlot.ts addHeat, heatPullInAdd, heatReviewOdds, investigate, dailyBackLot; safety.ts pullInOdds,
 * weeklySafety; contracts.ts, a suspended carrier's contracts end; robbery.ts dailyRobbery, its crews called off;
 * token.ts convictionForfeit). Heat is explained in words: no per-hire, threshold or decay figure, and no pacing. A
 * conviction's costs are figures from the config.
 */
export default (cfg: EconomyConfig) => {
  const L = cfg.robbery.lot;
  const H = L.heat;
  // The fine's example: three hires of hiring-a-crew's electronics load on a new Workhorse and van, at a crew's price of 1.
  const rig = cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van;
  const expected = (cfg.robbery.fenceByCommodity.electronics ?? cfg.robbery.fenceShare) * cfg.theft.attractBaseFd + cfg.robbery.rigShare * L.board.chopShareByTier.workhorse * rig;
  const fee = Math.max(L.feeMinFd, L.feeShareOfBoard * expected);
  const hires = 3;
  const fees = fee * hires;
  const fine = H.fineMultOfFees * fees;
  return article({
    id: "heat-and-the-law",
    section: "back-lot",
    title: "Heat and the law",
    summary: "How the Back Lot's heat will work: what raises it, how it fades, how it brings weigh-station pull-ins and audits, and what an investigation and a conviction cost.",
    level: "game",
    future: true,
    body: [
      p(`On the Back Lot there are no police chases. There's something slower and, for a hirer, much worse: ${term("heat")}. It's the law's quiet interest in your company. It rises when you hire crews, jumps when a caught crew talks, and fades with time. While it's up, the scales pull your trucks in more often, auditors come calling, and an audit can turn into an ${term("investigation")}.`),
      p(`<b>Today:</b> nobody has heat; hiring crews isn't in the game. The weigh stations, inspections and compliance reviews it feeds are all live (${link("inspections")}, ${link("reviews-and-ratings")}). Heat arrives with the Back Lot in a future season, and how it works may change before then.`),

      h2("Your heat"),
      p(`The game keeps a heat for every company. No screen shows it: not to rivals, and not to you. You only ever see what it brings.`),
      table(
        ["What happens", "Heat"],
        [
          ["You hire a crew", "Rises"],
          ["A caught crew of yours talks", "Rises far more than for a hire: the biggest jump there is"],
          ["Time passes", "Fades, slowly"],
          ["An investigation finds nothing", "Cools a little"],
          ["A conviction", "Cut, not cleared"],
        ],
      ),
      p(`Notice the shape. Heat goes up by the step and comes down by the drip. A hire that misses adds as much as one that hits: the law is interested in the hiring, not in how it went.`),
      julia(`Heat is patient. It will still be there after you've forgotten why.`, "concerned"),

      h2("What heat does"),
      h3("More pull-ins at the scales"),
      p(`Weigh stations pull every carrier's trucks in now and then. Heat adds to those odds: the hotter the company, the more often its trucks are pulled in. A pull-in is an inspection: time lost, and anything wrong on the truck or in the logs found. An operations manager trims a carrier's pull-in odds.`),
      h3("Audits out of nowhere"),
      p(`Every week, heat adds its own chance of a compliance review, higher the hotter the company. It's a full review, the same one alerts bring (${link("reviews-and-ratings")}): your logs, your maintenance, your record. Whatever it finds there, it fines.`),

      h2("Investigations"),
      p(`When a review comes to a company whose heat is high enough, it becomes an investigation too. The auditor goes looking for the Back Lot's books, and the hotter the company, the likelier the books turn up.`),
      flow(
        [
          { label: "Heat", sub: "high enough" },
          { label: "A review", sub: "weekly odds", via: "brings" },
          { label: "Investigation", tone: "warn", via: "becomes" },
          { label: "Conviction", sub: "or nothing sticks", tone: "bad", via: "finds the books" },
        ],
        { caption: "The road from heat to a conviction." },
      ),
      p(`If nothing is found, the record says the company was investigated on suspicion and nothing stuck, and its heat cools a little.`),

      h2("A conviction"),
      p(`If the books turn up, all of this happens at once:`),
      steps([
        `<b>A fine</b> of ${H.fineMultOfFees} times the crew fees the company paid in the last 90 days.`,
        `<b>The authority suspended</b> for ${days(H.suspendDays)}. A suspended company can't bid, book or take contract offers, and every contract it's running ends. It can't hire crews, and any crews it has out are called off, with its name and each target's on ${term("channel-19", "Channel 19")}.`,
        `<b>The Logbook's locked share forfeited:</b> whatever of the company's Logbook allocation hasn't unlocked yet is lost, honest milestones and criminal alike, and the book is closed (${link("the-logbooks-other-road")}).`,
        `<b>On the record:</b> the conviction is written into the company's record, with the fine and the suspension.`,
        `<b>Heat cut,</b> not cleared.`,
      ]),
      example({
        title: "What a conviction's fine comes to",
        lines: [
          { say: `${hires} hires in the last 90 days, at ${fd(fee)} each (the electronics truck of ${link("hiring-a-crew")})`, fig: fd(fees) },
          { say: `The fine: ${H.fineMultOfFees} times the fees`, fig: `${H.fineMultOfFees}×`, op: "×" },
        ],
        result: { say: "The fine", fig: fd(fine), op: "=" },
        note: `On top of the fine: ${days(H.suspendDays)} without bidding or booking, every running contract gone, and the Logbook's locked share lost. The fine counts fees, not takes: it's the same whether the crews hit or missed.`,
      }),

      h2("What it means for your decisions"),
      list([
        `<b>For a hirer, heat is the real price.</b> The fee is paid once. Heat stays, you can't see it, and it makes every week a little riskier until it fades.`,
        `<b>Discretion matters more than it looks.</b> A crew that talks adds more heat than anything else, and names you on Channel 19.`,
        `<b>A heat audit is a full audit.</b> Anything else wrong in your logs or your maintenance is found and fined too.`,
        `<b>For everyone else:</b> heat is the hirer's problem, not yours. An honest company never has any.`,
      ]),
      julia(`The most expensive crew is the one you hired last month and forgot about.`),
      p(`Before this: ${link("the-fence-and-the-chop-shop")}. Next: ${link("when-youre-hit")}. See also ${link("shutdowns")} for what a suspension and a revocation are.`),
    ],
  });
};
