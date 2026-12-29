import type { EconomyConfig } from "@lanes/config";
import { article, days, example, fd, h2, h3, julia, link, list, num, p, pct, steps, table, term } from "../../kit.js";

/**
 * B2, hiring a crew: the crew board, who may hire, the fee (pack W7). A future season: `robbery.lot` (backlot.ts
 * refreshBoard, lotFeeFd; robbery.ts hireCrew, hireOnTheLot, dailyRobbery's cancelled crews). Figures from the config.
 * The fee is said to scale with what the truck and its freight are worth to the boards; heat is in words only.
 */
export default (cfg: EconomyConfig) => {
  const r = cfg.robbery;
  const L = r.lot;
  const c = L.crews;
  // The example rig: a new Workhorse with a new dry van, at the dealer's list; the example load at the theft rules' base value.
  const rig = cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van;
  const cargo = cfg.theft.attractBaseFd;
  const share = r.fenceByCommodity.electronics ?? r.fenceShare;
  const fenceBoard = share * cargo;
  const chopBoard = L.board.chopShareByTier.workhorse * rig;
  const rigPart = r.rigShare * chopBoard;
  const expected = fenceBoard + rigPart;
  const fee = Math.max(L.feeMinFd, L.feeShareOfBoard * expected);
  const [lo, hi] = c.priceMult;
  // Three sample crews, placed inside the board's ranges (a share of each range), for the side-by-side table.
  const at = (r: readonly [number, number], f: number) => r[0] + f * (r[1] - r[0]);
  const sample = [
    { name: "The Toledo twins", skill: at(c.skill, 0.9), disc: at(c.discretion, 0.1), price: at(c.priceMult, 0.1) },
    { name: "The Macon regulars", skill: at(c.skill, 0.5), disc: at(c.discretion, 0.6), price: at(c.priceMult, 0.35) },
    { name: "The Fresno brothers", skill: at(c.skill, 0.2), disc: at(c.discretion, 0.95), price: at(c.priceMult, 0.85) },
  ];
  const bareOdds = (skill: number) => Math.min(L.maxOdds, L.baseOdds * (1 - L.skillSpan * (1 - skill)));
  return article({
    id: "hiring-a-crew",
    section: "back-lot",
    title: "Hiring a crew",
    summary: "How the Back Lot's crew board will work: who can hire, what a crew's skill, discretion and price mean, how its fee is set, and where that fee goes.",
    level: "game",
    future: true,
    body: [
      p(`On the Back Lot, nobody robs a truck themselves. You hire a ${term("crew")} to do it from a list of crews for hire, and you pay before they lift a finger. This page is about that list and that payment: who can use the list, what you're choosing between, and what it costs.`),
      p(`<b>Today:</b> the game's own cargo thieves are already at work, but no player can hire a crew. The board below isn't in the game yet. It comes with a future season, and its figures may change before then.`),

      h2("Who can hire", "who-may-hire"),
      list([
        `<b>You need an operating company.</b> Your authority has to be active, and your company can't be in the middle of a liquidation, when it's shut down and what it owns is sold to pay what it owes. A suspended company can't hire. If you stop operating while you have crews out, you lose them. Each one is called off, and ${term("channel-19", "Channel 19")} names you and the target.`,
        `<b>You hire against one truck.</b> You choose a single truck that belongs to another company, whether a player runs it or the game does. It can't be one of yours.`,
        `<b>Only one crew can go after a truck at a time.</b> If a crew is already on a truck, nobody else can put one on it until that crew is done.`,
        `<b>Nobody gets a shield.</b> New companies don't get a grace period, and nobody gets a break after being robbed. What protects a company is what it does, and ${link("defending-your-fleet")} covers that.`,
        `<b>The season has to be open.</b> The Back Lot opens with a future season. We haven't set a date yet. When we do, we'll announce it in the game and here.`,
      ]),

      h2("The crew board"),
      p(`The ${term("crew-board")} lists ${c.count} crews at a time. Every ${days(c.refreshDays)} they leave and ${c.count} new ones take their place. Each has a name (the Reno cousins, the Gary outfit: this isn't a classy line of work) and three figures.`),
      table(
        ["Figure", "Range", "What it means for you"],
        [
          ["Skill", `${num(c.skill[0], 2)} to ${num(c.skill[1], 2)}`, `How likely the crew is to pull the job off. A crew at the bottom of the range has odds ${pct(L.skillSpan * (1 - c.skill[0]))} lower than a crew at the top. Skilled crews also get caught less often.`],
          [term("discretion", "Discretion"), `${num(c.discretion[0], 2)} to ${num(c.discretion[1], 2)}`, `Whether the crew keeps quiet if it gets caught. At ${num(c.discretion[0], 2)}, a caught crew names you ${pct(1 - c.discretion[0])} of the time; at ${num(c.discretion[1], 2)}, ${pct(1 - c.discretion[1])}.`],
          ["Price", `${num(lo, 2)}× to ${num(hi, 2)}×`, "What the fee is multiplied by for this crew. A cheap crew isn't always bad, and an expensive one isn't always good."],
        ],
      ),
      julia(`Discretion is the figure people read last and regret first.`, "concerned"),
      h3("Three crews, side by side"),
      p(`Here's what the board might look like one week, with each crew's fee for the electronics truck in the example further down. The crews are made up, but their figures are inside the board's ranges.`),
      table(
        ["Crew", "Skill", "Discretion", "Price", "Fee", "Odds, bare truck", "Talks if caught"],
        sample.map((x) => [x.name, num(x.skill, 2), num(x.disc, 2), `${num(x.price, 2)}×`, fd(fee * x.price), pct(bareOdds(x.skill)), pct(1 - x.disc)]),
      ),
      p(`The cheap crew is skilled, but it talks. The expensive one keeps quiet, but it isn't as good at the job. The one in the middle is in the middle on everything. No crew is the right answer every time, and none of them changes what the target has on its truck.`),
      h3("What the board doesn't tell you"),
      p(`You can see the crew. You can't see the target's defenses: the fittings on its truck, whether it has a security manager, or what's in its yard. A truck that looks like easy pickings may be anything but, and you pay the same fee either way.`),

      h2("The fee"),
      p(`A crew's fee depends on what the truck and its freight are worth to the buyers. The game takes what its ${term("fence")} would pay for the freight. To that it adds the ${term("chop-shop")}'s price for the rig (the truck and its trailer), multiplied by the odds that a robbery takes the rig (${pct(r.rigShare)}). Then it charges:`),
      steps([
        `${pct(L.feeShareOfBoard)} of that total,`,
        `but never less than ${fd(L.feeMinFd)},`,
        `multiplied by the crew's price.`,
      ]),
      p(`If the freight or the rig is valuable, the job costs more. Prices on the boards move with the week's demand and with how much stolen stuff has come in lately, and the fee moves with them. ${link("the-fence-and-the-chop-shop")} explains how.`),
      example({
        title: "The fee for one truck",
        lines: [
          { say: `The fence's ${pct(share)} of a load of electronics worth ${fd(cargo)}`, fig: fd(fenceBoard) },
          { say: `The chop shop's ${pct(L.board.chopShareByTier.workhorse)} of the rig, a new Workhorse and dry van worth ${fd(rig)}, times the ${pct(r.rigShare)} odds that it's taken`, fig: fd(rigPart), op: "+" },
          { say: `What the boards would pay in total`, fig: fd(expected), op: "=" },
          { say: `The fee is ${pct(L.feeShareOfBoard)} of that, for a crew with a price of 1×`, fig: fd(fee) },
        ],
        result: { say: `From the cheapest crew to the most expensive (${num(lo, 2)}× to ${num(hi, 2)}×)`, fig: `${fd(fee * lo)} to ${fd(fee * hi)}`, op: "=" },
        note: `This is a quiet week on the boards, when nothing is hot and no price has sagged. You pay the fee whether the crew hits, misses or gives up.`,
      }),
      h3("Paid up front, and gone"),
      p(`You pay the fee in FD the moment you hire, and it's burned, which means it's taken out of the game's money supply for good. That's the rule for everything you pay to the lot itself. Nothing on the lot is sold for dollars, and the studio doesn't take a share of it. If the crew misses, you don't get the fee back. You don't get it back if the truck never comes within reach and the crew gives up after ${days(r.windowDays)}, either.`),

      h2("Hiring, step by step"),
      steps([
        `Pick a crew from the board by its skill, discretion and price.`,
        `Name the target truck. The fee depends on both the crew and the truck.`,
        `Confirm. You pay the fee, it's burned, and your ${term("heat")} goes up.`,
        `You get a message that the crew is on the truck for ${days(r.windowDays)}.`,
        `Later you get one more message. It says the crew came through (and what it brought in), came up empty, or gave up.`,
      ]),
      p(`A hire never goes on Channel 19. It's the lot's business, and the target gets no warning. That cuts both ways, because you won't hear about a crew on your own trucks either. One thing about a hire can reach the channel later. If the hirer stops operating while the crew is out (because it was suspended, for example), Channel 19 reports that the crew was called off and names the hirer and the target. The target also gets a message that the crew on its truck is off the job.`),

      h2("The cost side, said plainly"),
      table(
        ["Cost or risk", "How big"],
        [
          ["The fee", `At least ${fd(L.feeMinFd)} for each hire, and it's burned no matter what happens.`],
          ["Heat", "Every hire adds some, and a crew that gets caught and talks adds much more. You can't see it. If you have enough of it, a compliance review becomes an investigation."],
          ["A conviction", `A fine of ${L.heat.fineMultOfFees} times the crew fees you paid in the last 90 days. Your authority is suspended for ${days(L.heat.suspendDays)}, so you can't bid or book, every contract you're running ends, and the crews you have out are called off. You also lose the Logbook's locked share.`],
          ["Your name on Channel 19", "If your crew gets caught and talks, the whole road hears who it worked for. If you stop operating while you have crews out, the road hears about that too."],
        ],
      ),
      p(`${link("heat-and-the-law")} walks you through all of it. Read it before your first hire, not after your fifth.`),

      h2("Common mistakes"),
      list([
        `<b>Choosing on price alone.</b> A cheap crew with low discretion can cost you far more than its fee.`,
        `<b>Assuming a target has no protection.</b> You can't see its fittings. Plan on worse odds than you're hoping for.`,
        `<b>Forgetting that the fee is spent.</b> A miss isn't free. Neither is a crew that waits out its ${days(r.windowDays)} and goes home.`,
        `<b>Forgetting about heat.</b> Every hire adds to it, it fades slowly, and no screen shows it. ${link("heat-and-the-law")} explains.`,
      ]),
      p(`Before this: ${link("the-back-lot")}. Next: ${link("the-night-of-a-strike")}.`),
    ],
  });
};
