import type { EconomyConfig } from "@lanes/config";
import { article, days, example, fromZero, h2, h3, hours, inLanes, julia, link, list, mi, num, p, pct, table, term } from "../../kit.js";

/** M15: Standing: the ten tiers with a market's shippers, what counts, the perks, and first call. Engine: standing.ts. */
export default (cfg: EconomyConfig) => {
  const s = cfg.standing;
  const k = s.perks;
  const h = s.hits;
  const humansOnly = cfg.population.humansOnly?.enabled === true;
  const openMap = cfg.freight.openMap?.enabled === true;
  const net = cfg.token.payment.termsDays;
  const band = (tier: number) => (tier >= 9 ? "Core" : tier >= 5 ? "Preferred" : "Approved");
  const perkAt = (tier: number) =>
    tier === k.dockTier
      ? "Dock priority"
      : tier === k.netTier
        ? `Paid in ${days(k.netDays)}`
        : tier === k.firstCallTier
          ? "First call"
          : tier === k.contractTier
            ? "Contract offers first"
            : tier === k.dedicatedTier
              ? "A dedicated lane"
              : "";
  const tiers = s.loadFloors.map((floor, i) => ({ tier: i + 1, floor, onTime: s.onTimeFloors[i] ?? 0 }));
  // The worked example: six loads for one market's shippers in the window (illustrations).
  const w = (mi: number, contract = false) => (contract ? s.contractWeight : 1) * Math.min(1, mi / s.fullLoadMi);
  const loads = [
    { say: `Four of its own loads, each ${mi(s.fullLoadMi)} or more`, n: 4 * w(s.fullLoadMi) },
    { say: `A contract load of ${mi(s.fullLoadMi + 100)}`, n: w(s.fullLoadMi + 100, true) },
    { say: `A short one, ${mi(s.fullLoadMi / 2)}`, n: w(s.fullLoadMi / 2) },
  ];
  const gross = loads.reduce((a, x) => a + x.n, 0);
  const score = gross - h.late;
  const onTime = 5 / 6;
  const tierOf = (sc: number, ot: number) => {
    let t = 1;
    for (let i = 1; i < s.loadFloors.length; i++) {
      if (sc < s.loadFloors[i]! || (s.onTimeFloors[i]! > 0 && ot < s.onTimeFloors[i]!)) break;
      t = i + 1;
    }
    return t;
  };
  const reached = tierOf(score, onTime);
  const next = Math.min(s.loadFloors.length, reached + 1);
  const firstOnTime = s.onTimeFloors.findIndex((x) => x > 0) + 1;

  return article({
    id: "standing",
    section: "market",
    title: "Standing",
    summary: "Each market's shippers keep a scorecard on you, in ten tiers from Approved to Core: what counts, how the tiers move each week, and what they open (dock priority, faster pay, first call, contracts and a lane of your own).",
    level: "game",
    body: [
      p(`Shippers remember who shows up. In LANES, each market's shippers keep a scorecard on every carrier that hauls their own loads: your ${term("standing")} with that market. It's earned one load at a time, it's kept market by market, and it opens real advantages.`),
      fromZero(
        [
          p(`Real shippers grade their carriers. A carrier scorecard counts on-time pickups and deliveries, how often the carrier accepts the loads it's offered, and claims for damage. Carriers at the top of a shipper's list get called first and get the steady lanes; those at the bottom get the leftovers, or nothing.`),
          p(`That relationship is with the shipper, not with a broker's customer you never meet. Haul a shipper's freight through a broker and the shipper may not even know your name.`),
        ],
        "Carrier scorecards",
      ),
      h2("What counts"),
      p(`Only a market's own freight counts: loads its shippers post themselves or send on contract. A broker's load builds nothing with the shipper, and nor does a player's freight.${humansOnly ? ` In a world with no computer-run brokers, more of the shippers' freight can reach the board as their own.` : ""} The scorecard belongs to the market where the load starts.`),
      list([
        `<b>A delivered load</b> counts by its miles: a full load at ${mi(s.fullLoadMi)} or more, a shorter one in proportion. A contract load counts ${num(s.contractWeight)} times.`,
        `<b>On time</b>: the share of the market's loads you delivered on time.`,
        `<b>Marks against you</b> take loads off the count: a cargo claim ${num(h.claim)}, a no-show ${num(h.noShow)}, a load you released ${num(h.release)}, a late delivery ${num(h.late)}.${h.declinedFirstCall > 0 ? ` A first call passed, ${num(h.declinedFirstCall)}.` : " Passing on a first call costs nothing."}`,
      ]),
      p(`Everything counts over the last ${days(s.windowDays)}. Older loads fall out of the window.`),
      h2("The ten tiers"),
      table(
        ["Tier", "Band", "Loads counted", "On time", "Opens"],
        tiers.map((t) => [num(t.tier), band(t.tier), num(t.floor), t.onTime > 0 ? pct(t.onTime) : "–", perkAt(t.tier)]),
        `Loads counted in the last ${days(s.windowDays)}, net of marks; a tier needs both its floors.`,
      ),
      h3("How the tiers move"),
      p(`Once a week, at Sunday's review, each scorecard moves at most one tier:`),
      list([
        `<b>Up</b> one tier when you're over the next tier's floors and you've hauled for the market in the last ${num(s.decayWeeks)} weeks.`,
        `<b>Down</b> one tier when you've dropped under your tier's floors.${s.noticeReviews > 0 ? ` First you're put on notice for ${num(s.noticeReviews)} ${s.noticeReviews === 1 ? "review" : "reviews"}: get back over the floor by then and you keep it.` : ""}`,
        `<b>Down</b> one tier, too, for every ${num(s.decayWeeks)} weeks without a load from the market. A warning comes ${num(s.decayWeeks - s.decayWarnWeeks)} ${s.decayWeeks - s.decayWarnWeeks === 1 ? "week" : "weeks"} before.`,
      ]),
      p(`A company that goes into liquidation loses its standing everywhere.`),
      h3("A fall, step by step"),
      p(`Say you hold tier ${num(k.firstCallTier)} with a market, ${num(s.loadFloors[k.firstCallTier - 1]! + 0.5, 1)} loads counted, and a truck doesn't show for one of its loads. The no-show takes ${num(h.noShow)} off: ${num(s.loadFloors[k.firstCallTier - 1]! + 0.5 - h.noShow, 1)}, under the tier's floor of ${num(s.loadFloors[k.firstCallTier - 1]!)}.${s.noticeReviews > 0 ? ` At Sunday's review you're put on notice; Julia tells you the date. Deliver enough of the market's loads by the next review to get back over ${num(s.loadFloors[k.firstCallTier - 1]!)} and nothing changes. Miss it and you drop to tier ${num(k.firstCallTier - 1)}, and first call goes with it until you climb back.` : ` At Sunday's review you drop to tier ${num(k.firstCallTier - 1)}, and first call goes with it until you climb back.`}`),
      p(`Standing is with one market's shippers. Your reputation is the whole company's, and other things read it (${link("reputation", "Reputation")}).`),
      example({
        title: "A scorecard after a few busy months",
        lines: [
          ...loads.map((x) => ({ say: x.say, fig: num(x.n, 1) })),
          { say: `One of the six was late: ${num(h.late)} off`, fig: num(h.late), op: "−" as const },
        ],
        result: { say: `Loads counted, with ${pct(onTime)} on time`, fig: num(score, 1), op: "=" },
        note: `That's tier ${num(reached)}, ${band(reached)}, once the weekly reviews climb there.${next > reached ? ` Tier ${num(next)} needs ${num(s.loadFloors[next - 1]!)} counted${s.onTimeFloors[next - 1]! > 0 ? ` and ${pct(s.onTimeFloors[next - 1]!)} on time` : ""}.` : ""}`,
      }),
      h2("What the tiers open"),
      list([
        `<b>Tier ${num(k.dockTier)}, ${term("dock-priority", "dock priority")}.</b> At that market's docks your trucks load and unload ahead of the queue: up to ${num(k.dockMinutes)} minutes off the wait (${link("docks-and-detention", "Docks and detention")}).`,
        `<b>Tier ${num(k.netTier)}, faster pay.</b> The market's shippers pay your invoices in ${days(k.netDays)} instead of ${days(net)} (${link("getting-paid", "Getting paid")}).`,
        `<b>Tier ${num(k.firstCallTier)}, first call.</b> Below.`,
        `<b>Tier ${num(k.contractTier)}, contract offers first.</b> The market's shippers offer you contracts before anyone else, even if you're not local, the higher tier first, as long as you have a free contract slot (${link("contracts-and-tenders", "Contracts and tenders")}).`,
        `<b>Tier ${num(k.dedicatedTier)}, a ${term("dedicated-lane", "dedicated lane")}.</b> Your busiest lane out of the market, ${num(k.dedicated.loadsPerWeek)} loads a week at a fixed rate for ${days(k.dedicated.termDays)}, with a performance stake like a contract's. Turn it down and it's offered again after ${days(k.dedicated.reofferDays)}.`,
      ]),
      h2("First call"),
      p(`At tier ${num(k.firstCallTier)} and up, a market's shippers give you ${term("first-call", "first call")}: they call you before they post. When one of its own loads goes up, not hot and not tendered elsewhere, it may come to you first: held for you alone until the next clearing. Book it or bid on it as you would on the board, or pass.`),
      list([
        `It comes only for a truck of yours that's free, crewed and rested, within ${mi(k.firstCallReachMi)} of the market and able to make the pickup in time; one call a truck a round.`,
        `Only loads with a day or more left after the clearing are called: at least ${hours(k.firstCallLifeHours)} of life.`,
        `When several carriers hold first call in a market, the higher tier is called first; within a tier, the carrier who has taken more of its first calls lately.`,
        `<b>Passing costs nothing.</b> The load goes to the board, where you can still bid on it. But it does count against how often you take your calls, and that decides who's called first next time.`,
      ]),
      julia(`They call first the carriers who say yes. Say yes to the ones that pay, and pass on the rest without guilt. That's what passing is for.`, "proud"),
      ...(openMap ? [p(`A closed city has no shippers posting yet, so no scorecard grows there, and no dedicated lane runs from or to one.`)] : []),
      inLanes({ screen: "More › Standing", control: "Standing with shippers" }, [
        p(`The Standing screen appears after your first on-time delivery of a shipper's own load. Each market has a card: its band and tier of 10, whether you're rising, steady or slipping, the next tier's floors against yours, and the perks you hold. A load's sheet says whether it counts toward your standing, and a first call shows on the board with "First call · until" and the hour, with a Pass button.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `Pick a market or two and keep hauling for them. Standing is earned market by market, and it fades without loads.`,
        `Prefer the shippers' own loads over a broker's when the pay is close. Only theirs build standing.`,
        ...(firstOnTime > 0 ? [`Guard your on-time share. From tier ${num(firstOnTime)} up, it has a floor of its own.`] : []),
        `Don't book what you might release. ${h.release === h.noShow ? "A release costs as much standing as a no-show." : `A release takes ${num(h.release)} off the count.`}`,
      ]),
      h2("Common mistakes"),
      list([
        `Spreading loads over ten markets and building standing in none.`,
        `Counting broker loads toward standing. The sheet tells you; read it.`,
        `Letting a home market go quiet for ${num(s.decayWeeks)} weeks while chasing rates elsewhere.`,
      ]),
      p(`Before this: ${link("contracts-and-tenders", "Contracts and tenders")} and ${link("delivery-windows", "Delivery windows")}. Next: ${link("reputation", "Reputation")} and ${link("contracts-or-spot", "Contracts or spot")}.`),
    ],
  });
};
