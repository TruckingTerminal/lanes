import type { EconomyConfig } from "@lanes/config";
import { article, example, fd, flow, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, stack, table, term } from "../../kit.js";
import { circles, genesis, PRICE_FACTS, share } from "../../tokenfacts.js";

/**
 * F1, where FD comes from and goes (engine ledger.ts: the cap made at genesis, the reserve, CIRCULAR_BURNS; emission.ts:
 * the freight budget and its levers; freight.ts reserveFactor). The game's reserve here is the ledger's RESERVE_ACCOUNT, not
 * a company's own Reserve (cashReserve.ts), and the article says so. What burns is burned-fd-and-buybacks'.
 */
export default (cfg: EconomyConfig) => {
  const k = cfg.token.circular;
  const e = cfg.token.emission;
  const head = { id: "where-fd-goes", section: "money" as const, title: "Where FD comes from and goes", level: "game" as const };
  const settle = cfg.token.settlementFee?.enabled ? cfg.token.settlementFee.share : 0;
  if (!circles(cfg))
    return article({
      ...head,
      summary: "Every FD in this world is made when the game pays it out, and it's gone when a company pays the game.",
      body: [
        p(`${term("fd")}, short for Freight Dollars, is the game's money, and it's a ${term("crypto-token")}. Every load pays in it.`),
        p(`In this world, the game makes new FD when one of its shippers pays for freight. When you pay the game for something, like fuel, wages or insurance, that FD is gone for good.`),
        h2("What limits it"),
        p(e.enabled ? `The game's shippers have a budget for each month. When they're spending it too fast, they post fewer loads, and then they pay a little less.` : `This world doesn't set a limit on how much FD there can be.`),
        h2("What it can't tell you"),
        PRICE_FACTS,
        h2("Read next"),
        list([`After this: ${link("getting-paid")} and ${link("the-token")}.`]),
      ],
    });
  const start = genesis(cfg);
  const [lo, hi] = k.reserveFactor.clamp;
  // The load of the example, with made-up pay and fuel.
  const pay = 1_600;
  const fuel = 280;
  const lease = pay * cfg.costs.npcLeaseShareOfGross;
  const burned = pay * settle;
  const back = lease + fuel;
  const yours = pay - back - burned;
  return article({
    ...head,
    summary: "Where the FD in your pay comes from, why there's only so much of it, and where it goes when you spend it.",
    body: [
      p(`${term("fd")}, short for Freight Dollars, is the money every load pays, and it's the game's ${term("crypto-token")}. There's a fixed amount of it, all of it was made on the world's first day, and the game never makes more.`),
      p(`So the FD in your pay isn't new. It comes out of a pile the game keeps, called the ${term("game-reserve", "game's reserve")}, and most of what you spend goes back into that pile to pay for the next load.`),
      fromZero(
        [p(`Think of a board game with one box of play money. The bank pays you out of the box, and what you pay the bank goes back in. If the box runs low, the bank has to be careful, because nobody can print more bills. Now add one more rule: a few of the bills you pay get torn up. That's how FD works.`)],
        "One box of money",
      ),

      h2("All the FD there is"),
      p(`This world started with ${fd(k.capFd)}. That number is the limit. The game never makes FD past it, and the amount that's left goes down as FD gets ${term("burn", "burned")}. Here's how it was divided on the first day:`),
      stack(
        start.map((x) => ({ label: x.label, value: x.fd })),
        { unit: (x) => (x >= 1_000_000 ? `${num(x / 1_000_000)}M` : num(x)), caption: `How the ${fd(k.capFd)} was divided on the first day, in millions of FD.` },
      ),
      list([
        `<b>The game's reserve</b> pays for the freight the game's shippers send, and for the other things the game pays out, like a new company's starting money.`,
        `<b>The treasury</b> is set aside for the game's own use. ${cfg.token.launch.auction.enabled ? "The FD in the opening auction comes from it, and it tops up the exchange if the exchange's share isn't enough." : "It tops up the exchange if the exchange's share isn't enough."}`,
        ...(start.some((x) => x.label === "The team") ? [`<b>The team</b> is the developers' share. It's released a little at a time after the launch.`] : []),
        `<b>The exchange</b> is FD set aside for the market that opens at the token's launch (${link("buying-and-selling-fd")}).`,
        `<b>The airdrops</b> are what's set aside to pay companies at the launch${cfg.token.airdrop.laterSeasons.length > 0 ? " and at the end of some years after it" : ""} (${cfg.token.enabled ? link("the-token", undefined, "the-airdrop") : link("the-token")}).`,
      ]),
      cfg.cashReserve.enabled
        ? p(`Don't mix up two things with nearly the same name. <b>The game's reserve</b> belongs to the game and pays for freight. <b>The Reserve</b> on your Money tab belongs to you. It's where your company can set cash aside (${link("holding-cost-and-reserve")}).`)
        : "",

      h2("How it moves"),
      flow(
        [
          { label: "The game's reserve", sub: "holds the FD" },
          { label: "Shippers", sub: "pay for each load", via: "pays out" },
          { label: "Your company", sub: "pays its bills", via: "pay" },
          { label: "Back to the game's reserve", sub: "to pay for more freight", via: "bills", tone: "good" },
        ],
        { caption: "FD goes around in a circle. The part that's burned leaves it." },
      ),
      table(
        ["When you pay for", "The FD goes"],
        [
          [`Fuel, wages, repairs, insurance, tolls, taxes on what you buy, the lessor's cut, a new truck from the Dealer`, `Back to the game's reserve`],
          [`Something another company sells you, or a load you hire another company to haul`, `To that company`],
          ...(cfg.holdingCost.weeklyRate > 0 ? [[`The holding cost on idle cash`, `Back to the game's reserve`]] : []),
          ...(settle > 0 ? [[`The settlement fee, ${share(settle)} of each load's pay`, `It's burned`]] : []),
          ...(cfg.token.fees.enabled ? [[`The weekly fee and the authority fee, paid in FD`, `${share(cfg.token.fees.burnShare)} is burned. The studio holds the rest and never sells it.`]] : []),
        ],
        "Where your FD goes. Between companies, a small part of a sale can be burned too.",
      ),
      p(`${link("burned-fd-and-buybacks")} lists the payments that burn FD.`),
      example({
        title: "One load's FD, with made-up pay and fuel",
        lines: [
          { say: `A shipper pays you`, fig: fd(pay) },
          { say: `The lessor's ${share(cfg.costs.npcLeaseShareOfGross)}, back to the game's reserve`, fig: fd(lease), op: "−" },
          { say: `Fuel, back to the game's reserve`, fig: fd(fuel), op: "−" },
          ...(settle > 0 ? [{ say: `The settlement fee, burned`, fig: fd(burned), op: "−" as const }] : []),
        ],
        result: { say: `Stays with you`, fig: fd(yours), op: "=" },
        note: `The game's reserve paid out ${fd(pay)} and got ${fd(back)} of it back. This example leaves out your truck's other costs.`,
      }),

      h2("Why it's scarce"),
      p(`The limit is the first reason. The second is that the game's shippers can't spend the reserve as fast as they like.`),
      ...(e.enabled
        ? [
            h3("The monthly freight budget"),
            list([
              `<b>The first month's budget</b> is ${fd(e.firstMonthFd)}.`,
              e.refill > 0
                ? `<b>After that</b>, each month's budget depends on how much companies have paid the game over the last ${num(e.refillWindowDays)} days${e.refillNet ? ", minus what the game paid out for things other than freight" : ""}.${e.subsidy.firstMonthFd > 0 ? (e.subsidy.flat ? ` The game adds ${fd(e.subsidy.firstMonthFd)} to it every month, out of its reserve.` : ` The game adds ${fd(e.subsidy.firstMonthFd)} at first, and a little less each month after that. It never adds more than ${fd(e.subsidy.totalFd)} in all.`) : ""}`
                : `<b>After that</b>, each month's budget is a little smaller than the last one.`,
              `<b>If shippers are spending it too fast</b>, they post fewer loads first, down to ${pct(e.volRange[0])} of the usual number. If that isn't enough, they also pay less, down to ${pct(e.multRange[0])} of the usual base rate.`,
            ]),
          ]
        : []),
      h3("Rates follow the game's reserve"),
      p(`When the game's reserve is low compared with where it started, loads on the board pay less. This can bring the base rate down to ${pct(lo)} of what it would be without it${hi < 1 ? `, and even a full reserve keeps it at ${pct(hi)}` : hi > 1 ? `, or up to ${pct(hi)} when the reserve is full` : ""}. The fuel surcharge${cfg.roads.tollsInRates ? " and tolls don't" : " doesn't"} change with it. Contract rates don't follow the reserve either.`),
      julia(`I like a business where you can see the whole cash drawer. Mostly it reminds me to turn off the lights.`),

      h2("Where it is in the game"),
      inLanes({ screen: "More › Economy", control: "Supply" }, [
        p(`<b>All FD there is</b> shows the limit minus what's been burned. <b>The reserve</b> is the game's reserve, and <b>Gone for good since genesis</b> is everything burned since the world's first day. <b>Money in and out</b> shows what the game paid out lately and what it took back.`),
      ]),

      h2("What it means for your decisions"),
      list([
        `<b>Watch the reserve and rates together.</b> If the game's reserve runs low, loads on the board pay less for everyone, not just for you.`,
        `<b>Nobody can make more FD.</b> A company gets it by hauling freight, by doing business with other companies, or from what the game pays out.`,
        `<b>A limited supply doesn't tell you a price.</b> It says how much FD there can be, and that's all it says.`,
      ]),
      h3("What the price can do"),
      PRICE_FACTS,
      h2("Read next"),
      list([`After this: ${link("getting-paid")} and ${link("burned-fd-and-buybacks")}.`, `Related: ${link("the-token")}, for what happens to FD at the launch.`]),
    ].filter((x) => x !== ""),
  });
};
