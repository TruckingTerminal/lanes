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
    summary: "How the Back Lot's crew board will work: who may hire, what a crew's skill, discretion and price mean, and how its fee is set and spent.",
    level: "game",
    future: true,
    body: [
      p(`On the Back Lot, nobody robs a truck themselves. You hire a ${term("crew")} to do it, off a list of crews for hire, and you pay before they lift a finger. This page is about that list and that payment: who may use it, what you're choosing between, and what it costs.`),
      p(`<b>Today:</b> the game's own cargo thieves are live, but no player can hire a crew; the board below doesn't exist in the game yet. It comes with a future season, and its figures may change before then.`),

      h2("Who may hire"),
      list([
        `<b>An operating company.</b> Its authority must be active, and it can't be in the middle of being wound up. A suspended company can't hire. A hirer that stops operating while crews are out loses them: each is called off, and ${term("channel-19", "Channel 19")} names the hirer and the target.`,
        `<b>Against one truck.</b> You choose a single truck of another company: a player's or one of the game's own. Never one of yours.`,
        `<b>One crew a truck.</b> If a crew is already on a truck, nobody else can put one on it until that crew is done.`,
        `<b>No shield for anyone.</b> There's no grace period for new companies and no rest after a hit. A company is protected by what it does, which ${link("defending-your-fleet")} covers.`,
        `<b>Once the season is open.</b> The Back Lot opens with a future season. No date is set yet; it will be announced in the game and here.`,
      ]),

      h2("The crew board"),
      p(`The ${term("crew-board")} lists ${c.count} crews at a time. Every ${days(c.refreshDays)} they're gone and ${c.count} new ones take their place. Each has a name (the Reno cousins, the Gary outfit: this is not a classy line of work) and three figures.`),
      table(
        ["Figure", "Range", "What it means for you"],
        [
          ["Skill", `${num(c.skill[0], 2)} to ${num(c.skill[1], 2)}`, `How likely it is to pull the job off. A crew at the bottom of the range has odds ${pct(L.skillSpan * (1 - c.skill[0]))} lower than one at the top. Skilled crews are also caught less often.`],
          [term("discretion", "Discretion"), `${num(c.discretion[0], 2)} to ${num(c.discretion[1], 2)}`, `Whether it keeps quiet if caught. At ${num(c.discretion[0], 2)}, a caught crew names you ${pct(1 - c.discretion[0])} of the time; at ${num(c.discretion[1], 2)}, ${pct(1 - c.discretion[1])}.`],
          ["Price", `${num(lo, 2)}× to ${num(hi, 2)}×`, "Its multiplier on the fee. A cheap crew isn't always a bad one, and a dear one isn't always good."],
        ],
      ),
      julia(`Discretion is the figure people read last and regret first.`, "concerned"),
      h3("Three crews, side by side"),
      p(`Here's how a week's board might read, with the fee for the electronics truck in the example further down. The crews are made up; their figures sit inside the board's ranges.`),
      table(
        ["Crew", "Skill", "Discretion", "Price", "Fee", "Odds, bare truck", "Talks if caught"],
        sample.map((x) => [x.name, num(x.skill, 2), num(x.disc, 2), `${num(x.price, 2)}×`, fd(fee * x.price), pct(bareOdds(x.skill)), pct(1 - x.disc)]),
      ),
      p(`The cheap crew is skilled and talks. The dear one is careful and less able. The middle one is the middle. None of them is the right answer every time, and none of them changes what the target has fitted.`),
      h3("What the board doesn't tell you"),
      p(`You can see the crew. You can't see the target's defences: the fittings on its truck, whether it has a security manager, what its yard has. A truck that looks like an easy mark may be anything but, and the fee is the same either way.`),

      h2("The fee"),
      p(`A crew's fee scales with what the truck and its freight are worth to the buyers. The game takes what its ${term("fence")} would pay for the freight and the ${term("chop-shop")}'s price for the rig, counted at the odds a hit takes the rig (${pct(r.rigShare)}), and charges:`),
      steps([
        `${pct(L.feeShareOfBoard)} of that,`,
        `but never less than ${fd(L.feeMinFd)},`,
        `times the crew's price.`,
      ]),
      p(`Valuable freight and a valuable rig make a dear job. Prices on the boards move with the week's demand and how much stolen stuff has come in lately, and the fee moves with them: ${link("the-fence-and-the-chop-shop")} has how.`),
      example({
        title: "The fee for one truck",
        lines: [
          { say: `A load of electronics worth ${fd(cargo)}: the fence's ${pct(share)}`, fig: fd(fenceBoard) },
          { say: `The rig, a new Workhorse and dry van at ${fd(rig)}: the chop shop's ${pct(L.board.chopShareByTier.workhorse)}, at the ${pct(r.rigShare)} odds it's taken`, fig: fd(rigPart), op: "+" },
          { say: `What the boards would pay, all told`, fig: fd(expected), op: "=" },
          { say: `The fee: ${pct(L.feeShareOfBoard)} of it, at a crew's price of 1×`, fig: fd(fee) },
        ],
        result: { say: `At the cheapest and dearest crews (${num(lo, 2)}× to ${num(hi, 2)}×)`, fig: `${fd(fee * lo)} to ${fd(fee * hi)}`, op: "=" },
        note: `A quiet week on the boards, nothing hot, nothing sagging. The fee is paid whether the crew hits, misses or gives up.`,
      }),
      h3("Paid up front, and gone"),
      p(`The fee is paid in FD the moment you hire, and it's burned: taken out of the game's money supply for good. That's the rule for everything paid to the lot itself. Nothing on the lot is sold for dollars, and the studio takes no share of it. If the crew misses, or the truck never comes within reach and the crew gives up after ${days(r.windowDays)}, the fee doesn't come back.`),

      h2("Hiring, step by step"),
      steps([
        `Pick a crew off the board by its skill, discretion and price.`,
        `Name the target truck. The fee depends on that crew and that truck.`,
        `Confirm. The fee is paid and burned, and your ${term("heat")} rises.`,
        `A message says the crew is on the truck for ${days(r.windowDays)}.`,
        `Later, one more message: the crew came through (and what it fetched), came up empty, or gave up.`,
      ]),
      p(`The hire itself never goes on Channel 19. It's the lot's business, and the target gets no warning; that cuts both ways, since you won't hear of a crew on your own trucks either. One thing about a hire can reach the channel later: if the hirer stops operating while the crew is out, a suspension say, the crew is called off on Channel 19 with the hirer's and the target's names, and the target is told the crew on its truck is off the job.`),

      h2("The cost side, said plainly"),
      table(
        ["Cost or risk", "How big"],
        [
          ["The fee", `At least ${fd(L.feeMinFd)} a hire, burned whatever happens.`],
          ["Heat", "Every hire adds some; a caught crew that talks adds far more. You can't see it. Enough of it turns a compliance review into an investigation."],
          ["A conviction", `A fine of ${L.heat.fineMultOfFees} times the crew fees you paid in the last 90 days. Your authority suspended ${days(L.heat.suspendDays)}: no bidding or booking, every running contract ended, and the crews you have out called off. The Logbook's locked share forfeited.`],
          ["Your name on Channel 19", "If a caught crew talks, the whole road hears who it worked for. If you stop operating with crews out, the road hears that too."],
        ],
      ),
      p(`${link("heat-and-the-law")} walks through all of it. Read it before your first hire, not after your fifth.`),

      h2("Common mistakes"),
      list([
        `<b>Choosing on price alone.</b> A cheap crew with low discretion can cost you far more than its fee.`,
        `<b>Assuming a target is bare.</b> You can't see its fittings. Plan for the odds being worse than you hope.`,
        `<b>Forgetting the fee is spent.</b> A miss isn't free. Neither is a crew that waits out its ${days(r.windowDays)} and goes home.`,
        `<b>Forgetting heat.</b> Every hire adds to it, it fades slowly, and no screen shows it. ${link("heat-and-the-law")} explains.`,
      ]),
      p(`Before this: ${link("the-back-lot")}. Next: ${link("the-night-of-a-strike")}.`),
    ],
  });
};
