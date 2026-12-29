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
    summary: "How the Back Lot's heat will work: what raises it, how it fades, how it gets your trucks pulled into weigh stations and your company audited, and what an investigation and a conviction cost.",
    level: "game",
    future: true,
    body: [
      p(`There are no police chases on the Back Lot. There's something slower and, if you're the one hiring, much worse: ${term("heat")}. Heat is how interested the law is in your company. It goes up when you hire a crew, jumps when a crew gets caught and talks, and fades with time. While it's high, weigh stations pull your trucks in more often and auditors show up more often, and an audit can turn into an ${term("investigation")}.`),
      p(`<b>Today:</b> nobody has any heat, because you can't hire a crew in the game yet. The weigh stations, inspections and compliance reviews that heat feeds into are already here (${link("inspections")}, ${link("reviews-and-ratings")}). Heat arrives with the Back Lot in a future season, and how it works may change before then.`),

      h2("Your heat"),
      p(`The game tracks heat for every company. No screen shows it, not to your rivals and not to you. All you ever see is what it causes.`),
      table(
        ["What happens", "Heat"],
        [
          ["You hire a crew", "Rises"],
          ["Your crew gets caught and talks", "Rises much more than it does for a hire. This is the biggest jump there is"],
          ["Time passes", "Fades slowly"],
          ["An investigation finds nothing", "Drops a little"],
          ["You're convicted", "Drops, but not to zero"],
        ],
      ),
      p(`Notice the pattern. Heat climbs in big steps and drains away in drips. A hire that misses adds as much heat as one that hits, because the law cares that you hired a crew, not how the job went.`),
      julia(`Heat is patient. It will still be there after you've forgotten why.`, "concerned"),

      h2("What heat does"),
      h3("More pull-ins at the scales"),
      p(`Weigh stations pull every carrier's trucks in now and then. Heat raises those odds, so the more heat you have, the more often your trucks get pulled in. A pull-in is an inspection. It costs you time, and it turns up anything that's wrong with the truck or the logs. An operations manager lowers the odds that your trucks get pulled in.`),
      h3("Audits out of nowhere"),
      p(`Every week, heat adds its own chance of a compliance review. The more heat you have, the higher that chance. It's the same full review that safety alerts bring (${link("reviews-and-ratings")}), and it covers your logs, your maintenance and your record. You get fined for whatever it finds.`),

      h2("Investigations"),
      p(`When your heat is high enough and a review comes, the review also becomes an investigation. The auditor goes looking for the Back Lot's books. The more heat you have, the better the odds that the auditor finds them.`),
      flow(
        [
          { label: "Heat", sub: "high enough" },
          { label: "A review", sub: "weekly odds", via: "brings" },
          { label: "Investigation", tone: "warn", via: "becomes" },
          { label: "Conviction", sub: "or nothing sticks", tone: "bad", via: "finds the books" },
        ],
        { caption: "The road from heat to a conviction." },
      ),
      p(`If the auditor finds nothing, your record says the company was investigated for hiring crews, but nothing was proven, and your heat drops a little.`),

      h2("A conviction"),
      p(`If the auditor finds the books, all of this happens at once:`),
      steps([
        `<b>You're fined</b> ${H.fineMultOfFees} times the crew fees you paid in the last 90 days.`,
        `<b>Your authority is suspended</b> for ${days(H.suspendDays)}. A suspended company can't bid, book loads or take contract offers, and every contract it's running ends. It can't hire crews, and any crews it already has out are called off. When that happens, ${term("channel-19", "Channel 19")} reports its name and the name of each target.`,
        `<b>You lose the Logbook's locked share.</b> Whatever part of your Logbook allocation hasn't unlocked yet is gone, from the honest milestones and the criminal ones alike, and the book is closed (${link("the-logbooks-other-road")}).`,
        `<b>It goes on your record,</b> along with the fine and the suspension.`,
        `<b>Your heat drops,</b> but not to zero.`,
      ]),
      example({
        title: "What a conviction's fine comes to",
        lines: [
          { say: `${hires} hires in the last 90 days at ${fd(fee)} each (the electronics truck from ${link("hiring-a-crew")})`, fig: fd(fees) },
          { say: `The fine is ${H.fineMultOfFees} times those fees`, fig: `${H.fineMultOfFees}×`, op: "×" },
        ],
        result: { say: "The fine", fig: fd(fine), op: "=" },
        note: `On top of the fine, you go ${days(H.suspendDays)} without bidding or booking, you lose every contract you're running, and you lose the Logbook's locked share. The fine is based on the fees you paid, not on what the crews brought in, so it's the same whether they hit or missed.`,
      }),

      h2("What it means for your decisions"),
      list([
        `<b>If you hire crews, heat is the real price.</b> You pay the fee once. Heat sticks around, you can't see it, and it makes every week a little riskier until it fades.`,
        `<b>Discretion matters more than you'd think.</b> A crew that talks adds more heat than anything else, and it gets your name on Channel 19.`,
        `<b>An audit that heat brings is a full audit.</b> If anything else is wrong in your logs or your maintenance, it gets found and fined too.`,
        `<b>If you never hire a crew,</b> you don't have to worry about heat. An honest company never has any.`,
      ]),
      julia(`The most expensive crew is the one you hired last month and forgot about.`),
      p(`Before this: ${link("the-fence-and-the-chop-shop")}. Next: ${link("when-youre-hit")}. See also ${link("shutdowns")}, which explains what a suspension and a revocation are.`),
    ],
  });
};
