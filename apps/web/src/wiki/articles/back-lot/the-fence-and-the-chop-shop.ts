import type { EconomyConfig } from "@lanes/config";
import { article, COMMODITY_NAME, days, example, fd, flow, h2, h3, julia, link, list, num, p, pct, stack, table, term } from "../../kit.js";

/**
 * B4, the fence and the chop shop: the Back Lot's buyers, the demand board, its sag and hot items, the wash fee
 * (pack W7). A future season: `robbery.lot.board` (backlot.ts fenceBoardPrice, chopBoardPrice, refreshBoard,
 * dailyBackLot; robbery.ts payBoard). Figures from the config. The hot-week example sets the crew's fee for the same
 * truck beside the take.
 */
export default (cfg: EconomyConfig) => {
  const r = cfg.robbery;
  const L = r.lot;
  const B = L.board;
  // The fence's shares, grouped: share → the commodities at it, in plain words.
  // Page batch P84 (re-cut): the screens' own names (kit COMMODITY_NAME), first letter lowered mid-sentence.
  const words = (id: string) => ((x) => (x.startsWith("Christmas") ? x : x.charAt(0).toLowerCase() + x.slice(1)))(COMMODITY_NAME[id] ?? id.replace(/([A-Z])/g, " $1").toLowerCase());
  const groups = new Map<number, string[]>();
  for (const [id, s] of Object.entries(r.fenceByCommodity)) groups.set(s, [...(groups.get(s) ?? []), words(id)]);
  const byShare = [...groups.entries()].sort((a, b) => b[0] - a[0]);
  // The example: the electronics load of hiring-a-crew, on a quiet week and on a hot one.
  const rig = cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van;
  const cargo = cfg.theft.attractBaseFd;
  const share = r.fenceByCommodity.electronics ?? r.fenceShare;
  const quiet = share * cargo;
  const hot = quiet * B.hotMult;
  const wash = hot * r.washFee;
  const take = hot - wash;
  const chop = B.chopShareByTier.workhorse * rig;
  // The same truck's fee on that hot week, at a crew's price of 1 (backlot.ts lotFeeFd: the fence's price, hot, plus the rig's part).
  const hotFee = Math.max(L.feeMinFd, L.feeShareOfBoard * (hot + r.rigShare * chop));
  // The sag: what the board pays after a run of stolen supply, and how fast it recovers.
  const floorAt = (1 - B.minMult) / B.sagPerFd;
  const halfFd = 0.5 / B.sagPerFd;
  const fadeOver = Math.pow(1 - 1 / B.recoverDays, B.recoverDays);
  const runLoads = 10;
  const runFd = runLoads * cargo;
  const sagAt = (fdIn: number) => Math.max(B.minMult, 1 - fdIn * B.sagPerFd);
  const runMult = sagAt(runFd);
  const laterMult = sagAt(runFd * fadeOver);
  return article({
    id: "the-fence-and-the-chop-shop",
    section: "back-lot",
    title: "The fence and the chop shop",
    summary: "Where stolen goods will go on the Back Lot: the game's own fence and chop shop, the public demand board that sets their prices, why those prices sag or run hot, and the wash fee.",
    level: "game",
    future: true,
    body: [
      p(`A stolen trailer of electronics doesn't do anyone any good sitting in a crew's garage. Somebody has to buy it. On the Back Lot, that somebody is always the game. A ${term("fence")} buys the cargo and a ${term("chop-shop")} buys the rigs (a rig is a truck and its trailer). The game runs both of them, and both pay the prices on one public list.`),
      p(`<b>Today:</b> none of this is in the game. The game's own cargo thieves are already at work, but whatever they take simply vanishes, because there's no fence to sell it to. The fence, the chop shop and their board come with a future season, and their figures may change before then.`),
      flow(
        [
          { label: "A hit", sub: "load, maybe rig" },
          { label: "Fence, chop shop", sub: "board prices", via: "sold to" },
          { label: "Wash fee", sub: `${pct(r.washFee)} off`, tone: "warn", via: "less" },
          { label: "The hirer", sub: r.takeLocked ? "spend-only FD" : "FD", tone: "accent", via: "pays" },
        ],
        { caption: "Where stolen goods go, and what reaches the hirer." },
      ),

      h2("The fence"),
      p(`The fence buys stolen cargo for a share of what it's worth. It pays the most for goods that are easy to sell and hard to trace. It pays the least for goods that are bulky, specialized or marked with serial numbers, because they're hard to move without somebody asking questions.`),
      table(
        ["The fence's share of the cargo's value", "What it buys at that share"],
        byShare.map(([s, ids]) => [pct(s), ids.join(", ")]),
        "These are the shares before the week's demand and the sag, both covered below.",
      ),

      h2("The chop shop"),
      p(`When a crew takes a rig, it goes to the chop shop, which takes it apart and sells the parts. The chop shop pays a share of the rig's value, and it pays a bigger share for a better tractor:`),
      table(
        ["Tractor", "The chop shop's share of the rig's value"],
        [
          ["Workhorse", pct(B.chopShareByTier.workhorse)],
          ["Highway Pro", pct(B.chopShareByTier.highwayPro)],
          ["Flagship", pct(B.chopShareByTier.flagship)],
        ],
      ),
      p(`The rig's value is what the truck and its trailer are worth on the market that day. A crew that pulls off a robbery has ${pct(r.rigShare)} odds of taking the rig, so most of the time there's only a load to sell.`),

      h2("The demand board"),
      p(`Both buyers pay the prices on the ${term("demand-board")}, which anyone can read. Those prices change in two ways.`),
      h3("Hot this week"),
      p(`Every ${days(L.crews.refreshDays)}, when the crews on the board change, ${B.hotCount} kinds of cargo go hot, and the fence pays ${num(B.hotMult, 1)} times its usual share for them. Sometimes one kind of tractor goes hot at the chop shop too, also at ${num(B.hotMult, 1)} times. The next time the crews change, a new list goes up.`),
      h3("The sag"),
      p(`The more stolen goods of one kind come in, the less the board pays for the next batch. Every FD's worth of a commodity that's been stolen lately takes a sliver off its price. The chop shop works the same way for each kind of tractor, based on the value of the rigs taken. A price can sag to ${pct(B.minMult)} of normal but no lower. When about ${fd(halfFd)} worth of one kind of cargo has been stolen lately, its price is cut in half. At ${fd(floorAt)} worth, the price is as low as it goes.`),
      p(`"Lately" fades with time. The board forgets a little of what came in every day, so after ${days(B.recoverDays)} it still remembers about ${pct(fadeOver)} of it. Prices climb back as it forgets.`),
      example({
        title: "A run on electronics",
        lines: [
          { say: `Electronics stolen lately by every crew combined: ${runLoads} loads worth ${fd(cargo)} each`, fig: fd(runFd) },
          { say: `The board's price for electronics, compared to normal`, fig: pct(runMult) },
          { say: `What the fence pays for the next load like that, in a quiet week`, fig: fd(quiet * runMult) },
          { say: `What it pays ${days(B.recoverDays)} later, if no more come in`, fig: fd(quiet * laterMult) },
        ],
        note: `Every crew that goes after the same kind of freight pushes its price down for all of them. That's part of why a hot item cools off: everybody chases it.`,
      }),
      julia(`It's the oldest rule in any market. When everybody chases the same thing, it's worth less. Apparently stolen goods are no exception.`),

      h2("The wash fee"),
      p(`The hirer never gets everything the board pays. The ${term("wash-fee")} comes off first. It's ${pct(r.washFee)}, and it's the cost of turning stolen goods into money that doesn't raise questions. Nobody collects it. The FD simply never reaches anyone.${r.takeLocked ? ` What's left arrives as <b>spend-only</b> FD, which means you can spend it on anything in the game but you can't cash it out.` : ""}`),
      example({
        title: "An electronics load in a hot week",
        lines: [
          { say: `The fence's ${pct(share)} of cargo worth ${fd(cargo)}`, fig: fd(quiet) },
          { say: `Electronics are hot this week, so it pays ${num(B.hotMult, 1)}×`, fig: fd(hot), op: "=" },
          { say: `The wash fee, ${pct(r.washFee)}`, fig: fd(wash), op: "−" },
        ],
        result: { say: "What reaches the hirer", fig: fd(take), op: "=" },
        note: `Now look at what it costs to get that. The crew's fee for this truck in a hot week is ${fd(hotFee)} for a crew with a price of 1×, and you pay it up front whether the crew hits or misses (${link("hiring-a-crew")}). Every hire also brings heat (${link("heat-and-the-law")}). If the crew takes the rig too, a new Workhorse and van, the chop shop adds ${fd(chop)} before its own wash fee. In a quiet week, the load alone brings in ${fd(quiet * (1 - r.washFee))}.`,
      }),
      stack(
        [
          { label: "The wash fee", value: wash, tone: "warn" },
          { label: "What reaches the hirer", value: take, tone: "accent" },
        ],
        { unit: (x) => fd(x), caption: `Where the ${fd(hot)} the board pays goes.` },
      ),

      h2("What it means for your decisions"),
      list([
        `<b>If you hire crews,</b> remember that hot items cool off, and when everyone goes after one kind of cargo, its price sags for all of you. The fee follows the board too.`,
        `<b>If you run a fleet,</b> remember that the board is public, so you can read it too. When your freight is hot this week, check the fittings on your trucks, and don't leave loaded trucks sitting at a market.`,
        `<b>On either side,</b> remember that the board's price has nothing to do with what the victim loses. The victim loses the load and all the pay for it, while the fence pays only a share of what the goods are worth. Robbery destroys far more than it moves.`,
      ]),
      h3("No player fences"),
      p(`In this design, the game runs the fence and the chop shop, and they're the only buyers. Players can't run one.`),
      p(`Before this: ${link("the-night-of-a-strike")}. Next: ${link("heat-and-the-law")}.`),
    ],
  });
};
