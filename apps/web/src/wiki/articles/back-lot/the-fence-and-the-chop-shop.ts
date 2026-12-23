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
    summary: "Where stolen goods will go on the Back Lot: the game's own fence and chop shop, the public demand board that sets their prices, how it sags and runs hot, and the wash fee.",
    level: "game",
    future: true,
    body: [
      p(`A stolen trailer of electronics is no use sitting in a crew's garage. Somebody has to buy it. On the Back Lot that somebody is always the game: a ${term("fence")} for cargo and a ${term("chop-shop")} for rigs, both run by the game itself, both paying the prices on one public list.`),
      p(`<b>Today:</b> none of this is in the game. The game's own cargo thieves are live, but what they take simply vanishes; there's no fence to sell to. The fence, the chop shop and their board come with a future season, and their figures may change before then.`),
      flow(
        [
          { label: "A hit", sub: "load, maybe rig" },
          { label: "Fence, chop shop", sub: "board prices", via: "sold to" },
          { label: "Wash fee", sub: `${pct(r.washFee)} off`, tone: "warn", via: "less" },
          { label: "The hirer", sub: r.takeLocked ? "spend-only FD" : "FD", tone: "accent", via: "pays" },
        ],
        { caption: "Where a hit's goods go, and what reaches the hirer." },
      ),

      h2("The fence"),
      p(`The fence buys stolen cargo for a share of what it's worth. Goods that are easy to sell and hard to trace fetch the most; serial-numbered, bulky or specialised goods fetch the least, because they're hard to move without questions.`),
      table(
        ["The fence's share of the cargo's value", "What it buys at that share"],
        byShare.map(([s, ids]) => [pct(s), ids.join(", ")]),
        "Before the week's demand and the sag below.",
      ),

      h2("The chop shop"),
      p(`A rig taken on a hit goes to the chop shop, which takes it apart and sells the parts. It pays a share of the rig's value, more for a newer, better tractor:`),
      table(
        ["Tractor", "The chop shop's share of the rig's value"],
        [
          ["Workhorse", pct(B.chopShareByTier.workhorse)],
          ["Highway Pro", pct(B.chopShareByTier.highwayPro)],
          ["Flagship", pct(B.chopShareByTier.flagship)],
        ],
      ),
      p(`The rig's value is what it's worth on the market that day, with its trailer. A rig is taken on a hit at ${pct(r.rigShare)} odds, so most hits sell only a load.`),

      h2("The demand board"),
      p(`Both buyers pay by the ${term("demand-board")}, which anyone can read. It changes in two ways.`),
      h3("Hot this week"),
      p(`Every ${days(L.crews.refreshDays)}, when the crews on the board change, ${B.hotCount} kinds of cargo go hot: the fence pays ${num(B.hotMult, 1)} times its share for them. Sometimes one kind of tractor goes hot at the chop shop, at the same ${num(B.hotMult, 1)} times. Next refresh, a new list.`),
      h3("The sag"),
      p(`The more stolen goods of a kind come in, the less the board pays for the next. Every FD's worth of a commodity stolen lately takes a sliver off that commodity's price; the same for each kind of tractor at the chop shop, by the value of the rigs taken. The price can sag to ${pct(B.minMult)} of normal and no lower. About ${fd(halfFd)} worth of one kind of cargo stolen lately halves its price; ${fd(floorAt)} worth drives it to the floor.`),
      p(`"Lately" fades with time. The board's memory of what came in shrinks a little every day, so about ${pct(fadeOver)} of it is still remembered after ${days(B.recoverDays)}. Prices climb back as it fades.`),
      example({
        title: "A run on electronics",
        lines: [
          { say: `Electronics stolen lately, all crews together: ${runLoads} loads worth ${fd(cargo)} each`, fig: fd(runFd) },
          { say: `The board's price for electronics, against normal`, fig: pct(runMult) },
          { say: `The fence's offer for the next such load, on a quiet week`, fig: fd(quiet * runMult) },
          { say: `The same, ${days(B.recoverDays)} later with no more coming in`, fig: fd(quiet * laterMult) },
        ],
        note: `Every crew working the same kind of freight shares the same sag. The crowd chasing the hot item is part of why it cools.`,
      }),
      julia(`It's the oldest rule in any market: everybody chasing the same thing makes it worth less. Stolen goods are no exception, apparently.`),

      h2("The wash fee"),
      p(`What the board pays never reaches the hirer whole. The ${term("wash-fee")}, ${pct(r.washFee)}, comes off first, for turning stolen goods into money that doesn't ask questions. Nobody is paid it: it simply never reaches anyone.${r.takeLocked ? ` What's left arrives as <b>spend-only</b> FD: it can be spent on anything in the game, and it can't be cashed out.` : ""}`),
      example({
        title: "An electronics load, on a hot week",
        lines: [
          { say: `Cargo worth ${fd(cargo)}, at the fence's ${pct(share)}`, fig: fd(quiet) },
          { say: `Electronics are hot this week: ${num(B.hotMult, 1)}×`, fig: fd(hot), op: "=" },
          { say: `The wash fee, ${pct(r.washFee)}`, fig: fd(wash), op: "−" },
        ],
        result: { say: "What reaches the hirer", fig: fd(take), op: "=" },
        note: `Set against it: the crew's fee for this truck on a hot week, ${fd(hotFee)} at a crew's price of 1×, paid up front whether the crew hits or misses (${link("hiring-a-crew")}), and the heat every hire brings (${link("heat-and-the-law")}). If the rig, a new Workhorse and van, is taken too, the chop shop adds ${fd(chop)} before its own wash fee. On a quiet week the load alone brings ${fd(quiet * (1 - r.washFee))}.`,
      }),
      stack(
        [
          { label: "The wash fee", value: wash, tone: "warn" },
          { label: "What reaches the hirer", value: take, tone: "accent" },
        ],
        { unit: (x) => fd(x), caption: `Where the board's ${fd(hot)} goes.` },
      ),

      h2("What it means for your decisions"),
      list([
        `<b>For a hirer:</b> hot items cool, and a run on one kind sags its price for everyone chasing it. The fee follows the board too.`,
        `<b>For a fleet:</b> the board is public, so you can read it too. When your freight is hot this week, that's a week to check your trucks' fittings and not to leave loaded trucks standing at a market.`,
        `<b>For both:</b> the board's price has nothing to do with what a victim loses. The goods are gone whole and the victim loses the load's pay; the fence pays only a share of the goods' value. Robbery destroys far more than it moves.`,
      ]),
      h3("No player fences"),
      p(`In this design the fence and the chop shop are the game's own and the only buyers. Players can't run one.`),
      p(`Before this: ${link("the-night-of-a-strike")}. Next: ${link("heat-and-the-law")}.`),
    ],
  });
};
