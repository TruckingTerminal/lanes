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
    { say: `Four of the market's own loads, each ${mi(s.fullLoadMi)} or more`, n: 4 * w(s.fullLoadMi) },
    { say: `A contract load of ${mi(s.fullLoadMi + 100)}`, n: w(s.fullLoadMi + 100, true) },
    { say: `A short load, ${mi(s.fullLoadMi / 2)}`, n: w(s.fullLoadMi / 2) },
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
    summary: "Each market's shippers keep a scorecard on you, in ten tiers from Approved to Core: what counts, how your tier moves each week, and what each tier gets you (dock priority, faster pay, first call, contracts and a lane of your own).",
    level: "game",
    body: [
      p(`Shippers remember who shows up. In LANES, each market's shippers keep a scorecard on every carrier that hauls their own loads. That scorecard is your ${term("standing")} with that market. You earn it one load at a time, you earn it separately in each market, and it gets you some real advantages.`),
      fromZero(
        [
          p(`Real shippers grade their carriers. A carrier's scorecard tracks on-time pickups and deliveries, how often the carrier accepts the loads it's offered, and claims for damaged freight. Carriers at the top of a shipper's list get called first and get the steady lanes. The ones at the bottom get the leftovers, or nothing.`),
          p(`That relationship is with the shipper you haul for directly. If you haul a shipper's freight through a broker, the shipper might not even know your name.`),
        ],
        "Carrier scorecards",
      ),
      h2("What counts"),
      p(`Only a market's own freight counts. That means loads its shippers post themselves or send you on contract. A broker's load doesn't build any standing with the shipper, and neither does another player's freight.${humansOnly ? ` In a world with no computer-run brokers, more of the shippers' freight can reach the board as their own.` : ""} The scorecard belongs to the market where the load starts.`),
      list([
        `<b>A delivered load</b> counts by its miles. A load of ${mi(s.fullLoadMi)} or more counts as one full load, and a shorter one counts in proportion. A contract load counts ${num(s.contractWeight)} times.`,
        `<b>On time</b> is the share of the market's loads that you delivered on time.`,
        `<b>Marks against you</b> take loads off your count: ${num(h.claim)} for a cargo claim, ${num(h.noShow)} for a no-show, ${num(h.release)} for a load you released, and ${num(h.late)} for a late delivery.${h.declinedFirstCall > 0 ? ` Passing on a first call takes off ${num(h.declinedFirstCall)}.` : " Passing on a first call takes nothing off your count."}`,
      ]),
      p(`Only the last ${days(s.windowDays)} count. Anything older drops off your scorecard.`),
      h2("The ten tiers"),
      table(
        ["Tier", "Band", "Loads counted", "On time", "Opens"],
        tiers.map((t) => [num(t.tier), band(t.tier), num(t.floor), t.onTime > 0 ? pct(t.onTime) : "–", perkAt(t.tier)]),
        `Loads counted in the last ${days(s.windowDays)}, after marks are taken off. To reach a tier you need both its loads and its on-time share.`,
      ),
      h3("How the tiers move"),
      p(`Each scorecard is reviewed once a week, on Sunday. It can move one tier at most:`),
      list([
        `<b>Up</b> one tier if you meet the next tier's minimums and you've hauled for the market in the last ${num(s.decayWeeks)} weeks.`,
        `<b>Down</b> one tier if you've dropped below your tier's minimums.${s.noticeReviews > 0 ? ` First you're put on notice for ${num(s.noticeReviews)} ${s.noticeReviews === 1 ? "review" : "reviews"}. Get back over the minimums by then and you keep your tier.` : ""}`,
        `<b>Down</b> one tier for every ${num(s.decayWeeks)} weeks you go without hauling a load from the market. You'll get a warning ${num(s.decayWeeks - s.decayWarnWeeks)} ${s.decayWeeks - s.decayWarnWeeks === 1 ? "week" : "weeks"} before it happens.`,
      ]),
      p(`If a company goes into liquidation, it loses its standing in every market.`),
      h3("A fall, step by step"),
      p(`Say you're at tier ${num(k.firstCallTier)} with a market, with ${num(s.loadFloors[k.firstCallTier - 1]! + 0.5, 1)} loads counted, and one of your trucks doesn't show up for a load. The no-show takes off ${num(h.noShow)}. That leaves you with ${num(s.loadFloors[k.firstCallTier - 1]! + 0.5 - h.noShow, 1)}, which is below the ${num(s.loadFloors[k.firstCallTier - 1]!)} the tier needs.${s.noticeReviews > 0 ? ` At Sunday's review you're put on notice, and Julia tells you the date. If you deliver enough of the market's loads to get back over ${num(s.loadFloors[k.firstCallTier - 1]!)} by the next review, nothing changes. If you don't, you drop to tier ${num(k.firstCallTier - 1)} and lose first call until you climb back.` : ` At Sunday's review you drop to tier ${num(k.firstCallTier - 1)} and lose first call until you climb back.`}`),
      p(`Standing is between you and one market's shippers. Your reputation covers your whole company, and other parts of the game use it (${link("reputation", "Reputation")}).`),
      example({
        title: "A scorecard after a few busy months",
        lines: [
          ...loads.map((x) => ({ say: x.say, fig: num(x.n, 1) })),
          { say: `One of the six was late: ${num(h.late)} off`, fig: num(h.late), op: "−" as const },
        ],
        result: { say: `Loads counted, with ${pct(onTime)} on time`, fig: num(score, 1), op: "=" },
        note: `That's tier ${num(reached)}, ${band(reached)}, once the weekly reviews move you up to it.${next > reached ? ` Tier ${num(next)} needs ${num(s.loadFloors[next - 1]!)} loads counted${s.onTimeFloors[next - 1]! > 0 ? ` and ${pct(s.onTimeFloors[next - 1]!)} on time` : ""}.` : ""}`,
      }),
      h2("What the tiers open"),
      list([
        `<b>Tier ${num(k.dockTier)}, ${term("dock-priority", "dock priority")}.</b> At that market's docks, your trucks load and unload ahead of the line. That can take up to ${num(k.dockMinutes)} minutes off the wait (${link("docks-and-detention", "Docks and detention")}).`,
        `<b>Tier ${num(k.netTier)}, faster pay.</b> The market's shippers pay your invoices in ${days(k.netDays)} instead of ${days(net)} (${link("getting-paid", "Getting paid")}).`,
        `<b>Tier ${num(k.firstCallTier)}, first call.</b> The next section explains it.`,
        `<b>Tier ${num(k.contractTier)}, contract offers first.</b> The market's shippers offer their contracts to you before anyone else, even if you're not local. If more than one carrier qualifies, the higher tier goes first. You need a free contract slot (${link("contracts-and-tenders", "Contracts and tenders")}).`,
        `<b>Tier ${num(k.dedicatedTier)}, a ${term("dedicated-lane", "dedicated lane")}.</b> The shippers offer you your busiest lane out of the market: ${num(k.dedicated.loadsPerWeek)} loads a week at a fixed rate for ${days(k.dedicated.termDays)}. It takes a performance stake, just like a contract. If you turn it down, they'll offer it again after ${days(k.dedicated.reofferDays)}.`,
      ]),
      h2("First call"),
      p(`At tier ${num(k.firstCallTier)} and up, a market's shippers give you ${term("first-call", "first call")}, which means they call you before they post a load. When a market has a load of its own to post, it can come to you first and be held for you alone until the next board round. You can book it or bid on it as you would on the board, or pass. You won't get a first call for a hot load or one that's already tendered to someone else.`),
      list([
        `You only get a call if you have a truck that's free, crewed and rested, within ${mi(k.firstCallReachMi)} of the market, and able to make the pickup on time. Each truck gets one call a round at most.`,
        `Shippers only call about loads that will still have at least ${hours(k.firstCallLifeHours)} left before pickup closes, counted from the next board round.`,
        `If several carriers have first call in a market, the higher tier is called first. Within a tier, it goes to the carrier that has taken more of its first calls lately.`,
        `<b>Passing costs nothing.</b> The load goes to the board, and you can still bid on it there. But the shippers do track how often you take their calls, and that decides who gets called first next time.`,
      ]),
      julia(`The carriers who say yes get called first. So say yes to the loads that pay, and pass on the rest without feeling guilty. That's what the Pass button is for.`, "proud"),
      ...(openMap ? [p(`Shippers in a closed city aren't posting yet, so you can't build standing there, and no dedicated lane runs to or from one.`)] : []),
      inLanes({ screen: "More › Standing", control: "Standing with shippers" }, [
        p(`The Standing screen appears after your first on-time delivery of a shipper's own load. Each market has a card that shows your band, your tier out of 10, and whether you're rising, steady or slipping. It also compares your numbers with what the next tier needs, and lists the perks you have. A load's sheet says whether it counts toward your standing. A first call shows on the board with "First call · until" and the hour, plus a Pass button.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `Pick a market or two and keep hauling for them. You earn standing one market at a time, and it fades if you stop hauling there.`,
        `When the pay is close, pick a shipper's own load over a broker's. Only the shipper's load builds standing.`,
        ...(firstOnTime > 0 ? [`Guard your on-time share. From tier ${num(firstOnTime)} up, there's a minimum for it.`] : []),
        `Don't book a load you might release. ${h.release === h.noShow ? "A release costs you as much standing as a no-show." : `A release takes ${num(h.release)} off your count.`}`,
      ]),
      h2("Common mistakes"),
      list([
        `Spreading your loads over ten markets and not building standing in any of them.`,
        `Assuming broker loads count toward standing. They don't, and the load's sheet tells you so.`,
        `Not hauling from your home market for ${num(s.decayWeeks)} weeks because you're chasing rates somewhere else.`,
      ]),
      p(`Before this: ${link("contracts-and-tenders", "Contracts and tenders")} and ${link("delivery-windows", "Delivery windows")}. Next: ${link("reputation", "Reputation")} and ${link("contracts-or-spot", "Contracts or spot")}.`),
    ],
  });
};
