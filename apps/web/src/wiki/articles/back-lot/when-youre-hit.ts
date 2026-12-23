import type { EconomyConfig } from "@lanes/config";
import { article, example, fd, h2, h3, hours, inLanes, julia, link, list, p, pct, steps, table, term } from "../../kit.js";

/**
 * B6, when you're hit: what a crew's hit takes from the victim, claims and deductibles, the lessor's tracker and
 * deductible (pack W7). A future season: `robbery.lot` (robbery.ts lotStrike; risk.ts stealCargo; assets.ts writeOffRig;
 * insurance.ts payPhysicalDamage; wear.ts, a leased tractor is worth nothing to its lessee). The cargo side is the same for
 * the game's own thieves today, but for the lessor's deductible (today's thieves charge it on every truck: risk.ts,
 * trips.ts call stealCargo without the waiver). Figures from the config.
 */
export default (cfg: EconomyConfig) => {
  const r = cfg.robbery;
  const L = r.lot;
  const cargoDed = cfg.safety.crash.cargoDeductibleFd;
  const pdDed = cfg.assets.physicalDamage.deductibleFd;
  const rig = cfg.dealerFd.tractor.workhorse + cfg.dealerFd.trailer.van;
  const cargo = cfg.theft.attractBaseFd;
  return article({
    id: "when-youre-hit",
    section: "back-lot",
    title: "When you're hit",
    summary: "What a hired crew's hit will take from the company it robs, what the victim pays and what insurance pays, and the protections the lessor's trucks carry.",
    level: "game",
    future: true,
    body: [
      p(`Sooner or later, if the Back Lot is open long enough, a crew will get one of your trucks. This page is about the morning after: what's gone, what you pay, what insurance pays, and what to do next. It's written so none of it comes as a surprise.`),
      p(`<b>Today:</b> the game's own cargo thieves can already steal a load overnight, and when they do, the load side of this page is what happens, with one difference: today you pay the cargo deductible on a lessor's truck too. Hired crews, a rig being taken and the lessor's protections come with the Back Lot in a future season; their figures may change before then.`),
      julia(`Nobody plans to be robbed. Knowing the bill ahead of time is the next best thing.`),

      h2("What a hit takes"),
      table(
        ["", "When", "What it costs you"],
        [
          ["The load", "Whenever the truck is carrying one", "You lose the load and its pay, and pay the cargo deductible."],
          ["The rig", `On ${pct(r.rigShare)} of hits, loaded or empty`, "The truck is written off. On a truck you own, your physical-damage cover pays its value less a deductible; on a lessor's, nothing comes to you."],
          ["Nothing", "An empty truck whose rig stays put", "Nothing, this time."],
        ],
      ),

      h2("When the load is stolen"),
      steps([
        `<b>The load is gone,</b> and you won't be paid for it.`,
        `<b>You pay the cargo deductible:</b> ${fd(cargoDed)}, or the load's value if that's less.${L.lessorDeductible ? " On one of the lessor's trucks, the lessor's policy pays it instead." : ""}`,
        `<b>Insurance covers the rest of the cargo's value.</b> You don't pay it.`,
        `<b>The truck loses ${hours(cfg.theft.reportHours)}</b> to the police report, then rolls on empty.`,
      ]),
      p(`That's what a theft by the game's own thieves costs today too, except that today's thieves leave you the deductible on a lessor's truck as well. ${link("cargo-theft-today")} has it from their side.`),
      h3("Claims and the market"),
      p(`Every stolen load is a claim the insurers pay.${cfg.theft.claimsMoveMarket ? " Thefts count toward the insurance market's losses, as crashes do, so a wave of them pushes everyone's premiums up over time, not only the victims'." : ""} Your own premium also follows where your trucks sleep: ${link("insurance")} explains both.`),

      h2("When the rig is taken"),
      p(`A rig taken goes to the chop shop. On a truck you own, it's a total loss, settled like one:`),
      list([
        `<b>Physical-damage cover pays</b> the truck's value that day, with any trailer of yours hooked to it, less the ${fd(pdDed)} deductible.`,
        `<b>A purchase loan on it</b> is settled at once, from that payout first.`,
        `<b>A rented trailer</b> on it goes back to the rental company.`,
        `<b>The driver stays with you,</b> without a truck, until you seat them in another.`,
        `<b>The load</b>, if it was carrying one, goes the way described above.`,
      ]),
      p(`On one of the lessor's trucks it's simpler, and no kinder: the rig was never yours, so it's worth nothing to you and no physical-damage payout comes to you. The truck is gone, and its driver waits, still on your staff, until you have another truck to seat them in.`),
      example({
        title: "The worst night: a loaded rig of your own taken",
        lines: [
          { say: `The load's pay`, fig: "lost" },
          { say: `The cargo deductible on a load worth ${fd(cargo)}`, fig: fd(Math.min(cargo, cargoDed)) },
          { say: `The rig, a new Workhorse and dry van, is worth`, fig: fd(rig) },
          { say: `Physical-damage cover pays it, less the deductible`, fig: fd(Math.max(0, rig - pdDed)) },
          { say: `So the rig's deductible is yours`, fig: fd(Math.min(rig, pdDed)) },
        ],
        result: { say: "Out of pocket in deductibles, besides the lost pay and the days without a truck", fig: fd(Math.min(cargo, cargoDed) + Math.min(rig, pdDed)), op: "=" },
        note: `The deductibles are the small part. The real cost is the pay you lose and the days the truck isn't earning: a truck taken is a truck to replace, at today's prices.`,
      }),

      h2("The lessor's protections"),
      p(`New companies get no grace period from crews, so the lessor's trucks come with protection of their own:`),
      list([
        ...(L.lessorTracker ? [`<b>The lessor's ${term("tracker")}.</b> Every truck the lessor leases out carries one, which takes ${pct(L.cuts.tracker)} off a crew's odds before you fit anything.`] : []),
        ...(L.lessorDeductible ? [`<b>The lessor's cargo deductible.</b> When a load is stolen from one of its trucks, the lessor's policy pays the deductible, not you.`] : []),
      ]),
      table(
        ["", "On a lessor's truck", "On a truck you own"],
        [
          ["A crew's odds before you fit anything", pct(Math.min(L.maxOdds, L.baseOdds * (1 - (L.lessorTracker ? L.cuts.tracker : 0)))), pct(Math.min(L.maxOdds, L.baseOdds))],
          ["Cargo deductible when a load is stolen", L.lessorDeductible ? "the lessor's policy pays it" : fd(cargoDed), fd(cargoDed)],
        ],
        "Before fittings, a security manager or a yard; against a top crew.",
      ),
      p(`Owning a truck means owning its risks. That's the moment to fit it: the lessor's tracker doesn't come with the truck you buy.`),
      p(`On a truck you own, the cargo deductible is yours to pay, and a tracker is yours to fit: ${link("defending-your-fleet")}.`),

      h2("What you'll hear"),
      list([
        `A message on the morning: which truck, what was taken, what you pay.`,
        `${term("channel-19", "Channel 19")} carries the news that a crew hit your truck, without the hirer's name.`,
        `If the crew is caught and talks, Channel 19 says who it was working for. If it keeps quiet, you may never know.`,
        `If a crew's hirer stops operating before its crew strikes, you're told the crew on your truck is off the job, and Channel 19 names the hirer.`,
      ]),
      p(`You get no warning before a hit: the hire itself is never announced.`),

      h2("What to do next"),
      steps([
        `Check the truck's plan. With the load gone, it needs a new one.`,
        `Look at where it was. A rest area, a town, the shoulder, a dock overnight, or standing at a market when the day turned are all in a crew's reach; a truck stop isn't. ${link("defending-your-fleet")} has what bears on where a truck ends its day.`,
        `Look at its ${term("fittings")}. If it had none, start there.`,
        `If you run several trucks, think about a security manager and, at home, yard security.`,
      ]),
      inLanes({ screen: "Staff", control: "the hall, by role" }, [
        p(`A security manager is someone you can hire today. One already cuts the odds of the game's own thieves, and will count against crews too.`),
      ]),

      h2("Common mistakes"),
      list([
        `<b>Thinking a new company is safe.</b> There's no newcomer shield on the Back Lot.`,
        `<b>Thinking an empty truck is safe.</b> The rig itself can go.`,
        `<b>Thinking the deductible is the whole cost.</b> The lost pay and the idle days usually cost more.`,
      ]),
      p(`Before this: ${link("heat-and-the-law")}. Next: ${link("defending-your-fleet")}.`),
    ],
  });
};
