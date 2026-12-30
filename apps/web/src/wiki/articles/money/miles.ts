import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, fromZero, h2, h3, inLanes, julia, link, list, mi, num, p, pct, table, term } from "../../kit.js";
import { airdropShare, loadMiles, levelFactor, share, TEST_WORLD } from "../../tokenfacts.js";

/**
 * F11, Miles (engine trips.ts deliver, reputationFactor and awardMiles; safety.ts revokes; token.ts launchToken and
 * lifetimeMiles for the airdrop). A load's Miles and a share of the airdrop: wiki/tokenfacts.ts.
 */
export default (cfg: EconomyConfig) => {
  const m = cfg.miles;
  const a = cfg.token.airdrop;
  const on = cfg.token.enabled;
  const book = a.logbook;
  const early = !(cfg.windows.enabled && cfg.windows.oneDeadline);
  // The load of the example, and the same load gone badly.
  const trip = { miles: 500, margin: 0.2, delivered: 125 };
  const good = loadMiles(cfg, trip);
  const late = loadMiles(cfg, { ...trip, margin: 0.05, late: true });
  const x2 = (x: number) => `×${num(x, 2)}`;
  // The airdrop's example: made-up figures.
  const co = { miles: 20_000, allMiles: 10_000_000, profit: 50_000, allProfit: 40_000_000 };
  const s = airdropShare(cfg, co);
  const sellNow = book.enabled ? book.atLaunch : a.atLaunch;
  const grown = cfg.reputation.maxLevel * cfg.reputation.maxLevel * cfg.reputation.loadsPerLevelSq;
  const levels = [0, trip.delivered, 4 * trip.delivered, grown];
  return article({
    id: "miles",
    section: "money",
    title: "Miles",
    level: "game",
    summary: on ? "How your loads earn Miles, what limits them, and how they become your share of the airdrop when the token launches." : "How your loads earn Miles, what limits them, and where they count.",
    body: [
      p(`Miles are points you earn for hauling well. They aren't money, and you can't spend, sell or trade them.${on ? ` When the game's ${term("crypto-token")}, ${term("fd")}, launches, your Miles help decide your share of the ${term("airdrop")}. That's FD the game pays to companies for what they did before the launch.` : ""}`),
      p(`Miles with a capital M aren't the same as miles on the road. A mile on the road is a distance. Miles are your score for how you hauled it.`),
      fromZero([p(`Think of a punch card at a car wash. Every wash gets you a punch, and you can't spend a punch on anything else. Miles work like that, except that a sloppy wash gets you only half a punch.`)], "The punch card"),

      h2("How a load earns Miles", "how-a-load-earns-them"),
      p(`Start with the load's loaded miles, the ones you drive with the freight on board. Then multiply by three things:`),
      table(
        ["What counts", "Multiplies by"],
        [
          [`<b>On time.</b> ${early ? `Whether you deliver at least ${num(cfg.freight.earlyThresholdMinutes / 60)} hours early, on time or late` : "Whether you deliver by the deadline"}`, early ? `${x2(m.onTime.early)}, ${x2(m.onTime.onTime)} or ${x2(m.onTime.late)}` : `${x2(m.onTime.onTime)} by the deadline, ${x2(m.onTime.late)} late`],
          [`<b>Margin.</b> The share of the load's pay that's left after the trip's costs, divided by ${pct(m.marginTarget)}`, `${x2(m.marginClamp[0])} at least, ${x2(m.marginClamp[1])} at most`],
          [`<b>Your level.</b> It goes up as you deliver more loads (${link("reputation")})`, `${x2(m.reputationRange[0])} for a new company, up to ${x2(m.reputationRange[1])}`],
        ],
      ),
      example({
        title: `A ${mi(trip.miles)} load with ${pct(trip.margin)} left after costs`,
        lines: [
          { say: `Loaded miles`, fig: num(trip.miles) },
          { say: `Delivered on time`, fig: num(good.onTime, 2), op: "×" },
          { say: `Margin: ${pct(trip.margin)} ÷ ${pct(m.marginTarget)}`, fig: num(good.margin, 2), op: "×" },
          { say: `Level, with ${num(trip.delivered)} loads delivered`, fig: num(good.level, 3), op: "×" },
        ],
        result: { say: `Miles`, fig: num(good.miles), op: "=" },
        note: `If the same load came in late with only 5% left after costs, it would earn ${num(late.miles)} Miles.`,
      }),
      bars(
        levels.map((n) => ({ label: `${num(n)} loads`, value: levelFactor(cfg, n) })),
        { unit: x2, max: m.reputationRange[1], caption: "What your level multiplies by, for the loads you've delivered." },
      ),

      h2("What doesn't count", "what-limits-them"),
      list([
        `<b>A load far from its usual rate.</b> If a load's pay is more than ${pct(m.rateOutlierPct)} above or below the going rate for it, you don't get Miles for it. A hot load's extra pay is part of its going rate, so it still counts.`,
        `<b>The same lane over and over.</b> Only your first ${num(m.maxLoadsPerLanePairPerDay)} loads a day on one lane earn Miles.`,
        `<b>Anything past the day's limit.</b> A company can earn up to ${num(m.dailyCapPerCompany)} Miles a day.`,
        `<b>The size of your fleet.</b> More trucks haul more loads, but no truck earns extra because you have a lot of them.`,
      ]),
      p(`If the government revokes your ${term("authority")}, your Miles go back to zero (${link("shutdowns")}).`),
      h3("Miles without a truck", "miles-without-a-truck"),
      p(`${cfg.brokerage.enabled ? `If you own a brokerage, it earns ${num(m.brokerPerMile, 2)} Miles for each mile on loads that other carriers haul for it (${link("your-brokerage")}). ` : ""}A warehouse or factory that ships its own freight earns ${num(cfg.facilities.shipperMilesPerMile, 2)} Miles for each mile another carrier hauls (${link("facilities")}). The daily limits are the same.`),
      julia(`I once saw a truck cross four states with a load that paid less than its fuel. The Miles were disappointing. So was the fuel bill.`),

      ...(on
        ? [
            h2("What they become at the launch", "what-they-become"),
            p(`At the token's launch, at the end of the world's year ${num(cfg.token.betaYears)}, the game divides up to ${fd(a.fd)} among the companies that hauled before it. ${pct(a.weights.miles)} is split by Miles, and ${pct(a.weights.profit)} by operating profit, which is what a company's freight and facilities brought in minus what they cost to run. No company gets more than ${share(a.capShare)} of the total, or ${fd(s.cap)}.`),
            example({
              title: "One company's share, with made-up figures",
              lines: [
                { say: `By Miles: ${num(co.miles)} of everyone's ${num(co.allMiles)}`, fig: fd(s.byMiles) },
                { say: `By operating profit: ${fd(co.profit)} of everyone's ${fd(co.allProfit)}`, fig: fd(s.byProfit), op: "+" },
              ],
              result: { say: `Its airdrop`, fig: fd(s.fd), op: "=" },
              note: `It could sell ${fd(s.fd * sellNow)} of that right away${book.enabled && book.paidLocked ? ` and spend the other ${fd(s.fd * (1 - sellNow))} in the game. The rest unlocks for selling as it reaches milestones` : ". The rest comes later"} (${link("the-token", undefined, "the-airdrop")}). Your share depends on what everyone else hauls too, so nobody can tell you today what yours will be.`,
            }),
            p(`Until then, Miles show where you stand. They aren't a promise of money.`),
            ...(a.laterSeasons.length > 0 ? [p(`Keep earning them after the launch, too. The game has ${num(a.laterSeasons.length)} smaller airdrops planned, one at the end of each year after it, and each one counts only the Miles and the operating profit from that year.`)] : []),
            TEST_WORLD,
          ]
        : []),

      h2("Where it is in the game"),
      ...(on ? [inLanes({ screen: "Money tab", control: "FD exchange" }, [p(`Before the launch, this card shows your Miles so far, your share of everyone's, and a rough figure for your airdrop. The rough figure looks only at Miles and leaves operating profit out, so don't count on it.`)])] : []),
      inLanes({ screen: "More › Ranks" }, [p(`The race here counts Miles (${link("rivals-and-ranks")}).`)]),

      h2("What it means for your decisions"),
      list([
        `<b>Be on time.</b> A late load earns ${pct(1 - m.onTime.late / m.onTime.onTime)} fewer Miles, on top of what it does to your record.`,
        `<b>Loaded beats long.</b> Empty miles don't earn anything, and their fuel cuts into your margin.`,
        `<b>A good margin helps up to a point.</b> Past ${pct(m.marginTarget * m.marginClamp[1])}, more margin doesn't add more Miles.`,
        `<b>Guard your authority.</b> If the government takes it away, all your Miles go with it.`,
      ]),
      h2("Read next"),
      list([`Before this: ${link("where-fd-goes")}.`, `After this: ${link("the-token")}.`, `Related: ${link("lanes-and-empty-miles")}, for keeping your trucks loaded.`]),
    ],
  });
};
