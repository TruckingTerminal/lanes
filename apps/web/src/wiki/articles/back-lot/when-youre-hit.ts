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
    summary: "What a hired crew will take when it robs your company, what you pay and what insurance pays, and how the lessor's trucks are protected.",
    level: "game",
    future: true,
    body: [
      p(`If the Back Lot is open long enough, sooner or later a crew will get one of your trucks. This page is about the morning after: what's gone, what you pay, what insurance pays, and what to do next. Read it now and none of it will come as a surprise.`),
      p(`<b>Today:</b> the game's own cargo thieves can already steal a load overnight. When they do, the parts of this page about the load are what happens, with one difference: today you pay the cargo deductible on a lessor's truck too. Hired crews, stolen rigs and the lessor's protections come with the Back Lot in a future season, and their figures may change before then.`),
      julia(`Nobody plans on getting robbed. Knowing the bill ahead of time is the next best thing.`),

      h2("What a hit takes"),
      table(
        ["", "When", "What it costs you"],
        [
          ["The load", "Whenever the truck is carrying one", "You lose the load and its pay, and you pay the cargo deductible."],
          ["The rig", `On ${pct(r.rigShare)} of hits, loaded or empty`, "The truck is written off. If you own it, your physical damage coverage pays what it's worth minus a deductible. If it's the lessor's, you don't get anything."],
          ["Nothing", "When the truck is empty and the crew leaves it there", "Nothing, this time."],
        ],
      ),

      h2("When the load is stolen"),
      steps([
        `<b>The load is gone,</b> and you don't get paid for it.`,
        `<b>You pay the cargo deductible:</b> ${fd(cargoDed)}, or what the load is worth if that's less.${L.lessorDeductible ? " If it was one of the lessor's trucks, the lessor's policy pays it instead." : ""}`,
        `<b>Insurance covers the rest of the cargo's value.</b> You don't pay it.`,
        `<b>The truck loses ${hours(cfg.theft.reportHours)}</b> to the police report, then it rolls on empty.`,
      ]),
      p(`A theft by the game's own thieves costs you the same today, except that you pay the deductible on a lessor's truck too. ${link("cargo-theft-today")} covers those thieves.`),
      h3("Claims and the market"),
      p(`Every stolen load is a claim that the insurance companies pay.${cfg.theft.claimsMoveMarket ? " Thefts add to the insurance market's losses, just like crashes do. So a wave of thefts pushes up everyone's premiums over time, not just the victims'." : ""} Your own premium also depends on where your trucks sleep. ${link("insurance")} explains both.`),

      h2("When the rig is taken"),
      p(`A stolen rig goes to the chop shop. If you own the truck, it's a total loss, and it gets settled like one:`),
      list([
        `<b>Your physical damage coverage pays</b> what the truck was worth that day, plus any trailer of yours that was hooked to it, minus the ${fd(pdDed)} deductible.`,
        `<b>If you have a loan on the truck,</b> it's settled right away. The payout goes toward it first. If that isn't enough, the rest comes out of whatever cash you have.`,
        `<b>If the truck was pulling a rented trailer,</b> the trailer goes back to the rental company.`,
        `<b>Your driver stays with you,</b> but doesn't have a truck until you put them in another one.`,
        `<b>If the truck was carrying a load,</b> everything in the section above applies to the load.`,
      ]),
      p(`If it's one of the lessor's trucks, it's simpler but no kinder. The rig was never yours, so you don't get a payout for it. The truck is gone. Its driver is still on your staff and waits until you have another truck to put them in.`),
      example({
        title: "The worst night: a crew takes a loaded rig that you own",
        lines: [
          { say: `The load's pay`, fig: "lost" },
          { say: `The cargo deductible on a load worth ${fd(cargo)}`, fig: fd(Math.min(cargo, cargoDed)) },
          { say: `What the rig, a new Workhorse and dry van, is worth`, fig: fd(rig) },
          { say: `What physical damage coverage pays you, after the deductible`, fig: fd(Math.max(0, rig - pdDed)) },
          { say: `What you pay for the rig, which is the deductible`, fig: fd(Math.min(rig, pdDed)) },
        ],
        result: { say: "What you pay in deductibles, on top of the lost pay and the days without a truck", fig: fd(Math.min(cargo, cargoDed) + Math.min(rig, pdDed)), op: "=" },
        note: `The deductibles are the small part. The real cost is the pay you lose and the days that truck isn't earning. You also have to replace it, at today's prices.`,
      }),

      h2("The lessor's protections"),
      p(`New companies don't get a grace period from crews, so the lessor's trucks come with some protection built in:`),
      list([
        ...(L.lessorTracker ? [`<b>The lessor's ${term("tracker")}.</b> Every truck you lease from the lessor carries one. It lowers a crew's odds by ${pct(L.cuts.tracker)} before you add anything.`] : []),
        ...(L.lessorDeductible ? [`<b>The lessor's cargo deductible.</b> When someone steals a load from one of the lessor's trucks, the lessor's policy pays the deductible, so you don't have to.`] : []),
      ]),
      table(
        ["", "On a lessor's truck", "On a truck you own"],
        [
          ["A crew's odds before you add anything", pct(Math.min(L.maxOdds, L.baseOdds * (1 - (L.lessorTracker ? L.cuts.tracker : 0)))), pct(Math.min(L.maxOdds, L.baseOdds))],
          ["Cargo deductible when a load is stolen", L.lessorDeductible ? "the lessor's policy pays it" : fd(cargoDed), fd(cargoDed)],
        ],
        "These are a top crew's odds, before any fittings, security manager or yard security.",
      ),
      p(`Owning a truck means owning its risks. The truck you buy doesn't come with the lessor's tracker, so add your own right away.`),
      p(`On a truck you own, you pay the cargo deductible yourself and you buy the tracker yourself. ${link("defending-your-fleet")} covers the fittings.`),

      h2("What you'll hear"),
      list([
        `That morning you get a message that says which truck it was, what was taken and what you pay.`,
        `${term("channel-19", "Channel 19")} reports that a crew hit your truck. It doesn't name the hirer.`,
        `If the crew gets caught and talks, Channel 19 says who it was working for. If it keeps quiet, you may never find out.`,
        `If the hirer stops operating before its crew strikes, you get a message that the crew on your truck is off the job, and Channel 19 names the hirer.`,
      ]),
      p(`You don't get a warning before a robbery, because nobody announces that a crew was hired.`),

      h2("What to do next"),
      steps([
        `Check the truck's plan. The load is gone, so the truck needs a new one.`,
        `Look at where it was. A crew can reach a truck at a rest area, in a town, on the shoulder, at a dock overnight, or sitting at a market at midnight. It can't reach one at a truck stop. ${link("defending-your-fleet")} explains what decides where a truck ends its day.`,
        `Look at its ${term("fittings")}. If it didn't have any, start there.`,
        `If you run several trucks, think about hiring a security manager and adding yard security at home.`,
      ]),
      inLanes({ screen: "Staff", control: "the hall, by role" }, [
        p(`You can hire a security manager today. They already lower the odds for the game's own thieves, and they'll lower a crew's odds too.`),
      ]),

      h2("Common mistakes"),
      list([
        `<b>Thinking a new company is safe.</b> The Back Lot doesn't shield newcomers.`,
        `<b>Thinking an empty truck is safe.</b> A crew can take the truck itself.`,
        `<b>Thinking the deductible is the whole cost.</b> The pay you lose and the days the truck sits usually cost more.`,
      ]),
      p(`Before this: ${link("heat-and-the-law")}. Next: ${link("defending-your-fleet")}.`),
    ],
  });
};
