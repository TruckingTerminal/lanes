import type { EconomyConfig } from "@lanes/config";
import { article, days, flow, fromZero, h2, inLanes, julia, link, list, num, p, table } from "../../kit.js";

/** L5: revocation, what it takes away, the bars and the fresh start (engine safety.ts revoke, criminal, canRefile; solvency.ts refile; config safety.bars). */
export default (cfg: EconomyConfig) => {
  const sf = cfg.safety;
  const b = sf.bars;
  const rv = sf.review;
  const v = cfg.fraud.vetting;
  const three = cfg.reputation.threeParts;
  return article({
    id: "shutdowns",
    section: "safety",
    title: "Shutdowns",
    summary: "How a company loses its authority, what else it loses, how long it has to wait, and how it starts again.",
    level: "game",
    body: [
      p(`Losing your authority is the end of the road for a company. When it happens because of your rating, it never comes out of the blue. First you get warnings, a rating, a follow-up date and weeks to fix things. If you run legal, it won't come to that. Here's how it works, so you know.`),
      fromZero(
        [
          p(`A carrier's operating authority is its license to haul for hire. Regulators can revoke it, most often after a carrier rated unsatisfactory fails to fix its problems in time, or after something so dangerous it can't wait. Without authority, the trucks can't haul.`),
        ],
        "The license to haul",
      ),
      h2("What takes it away"),
      table(
        ["Cause", "Wait before new authority"],
        [
          ["Still unsatisfactory at the follow-up audit", days(b.unsatisfactory)],
          ...(rv.probationDays !== null ? [["Unsatisfactory again, while on probation after an unsatisfactory rating", days(b.unsatisfactory)]] : []),
          ["A second revocation for either of those", days(b.imminentHazard)],
          [`A crime: a fatal at-fault crash with falsified hours behind it, or ${num(sf.maintenance.knowinglyUnsafeDefects)} or more known defects on the truck`, `${days(b.criminal)}, and everything seized`],
          [`${num(sf.permanentAfterCrimes)} crimes`, "Barred for good"],
        ],
      ),
      p(`${link("reviews-and-ratings")} explains how you get an unsatisfactory rating and how you come back from one. ${link("crashes")} explains what makes a crash a crime.${cfg.token.fees.enabled ? ` You also lose your authority if you leave the weekly company fee unpaid ${num(cfg.token.fees.liquidateAfterWeeks)} weeks in a row. That has different rules and a different way back, and ${link("when-a-fee-goes-unpaid")} covers both.` : ""}`),

      h2("What goes with it"),
      list([
        `<b>The fleet</b> is wound down and sold, the same as when a company goes broke (${link("going-broke")}).`,
        `<b>Your people</b> are let go and return to the hiring pool. After a crime, the driver and the dispatchers who ran trucks that way go to jail for ${days(b.jail)}.`,
        `<b>Your Miles</b> go to zero.`,
        `<b>The stake behind your license</b> is forfeited. Any judgments owed to victims are paid from it first (${link("stakes-and-bonds")}).`,
        `<b>After a crime</b>, everything the company has is seized as well.`,
      ]),
      flow(
        [
          { label: "Revoked", tone: "bad" },
          { label: "Wound down", sub: "fleet sold, staff let go", via: "then" },
          { label: "The wait", sub: "no new authority", via: "then" },
          { label: "New authority", sub: "on a lease", tone: "good", via: "filed" },
        ],
        { caption: "From revocation to a fresh start." },
      ),

      h2("Starting again"),
      p(`When the wait is over and the old fleet is sold, your account gets new authority automatically and starts over on a lease. The new company starts clean in most ways, but not all of them:`),
      list([
        `Its safety record and policy start fresh: legal hours, legal speed, full maintenance.`,
        `Its standing with every market's shippers starts over.`,
        ...(three?.enabled ? [`Its ${link("reputation", "reputation")} remembers. For ${days(three.refileLookbackDays)}, the safety part can't be any better than the old company's was.`] : []),
        `Posters (the companies that put loads on the board) who vet strictly won't give loads to a company linked to a revocation in the past ${days(v.strict.revokedLookbackDays)}.`,
      ]),
      julia(`Nobody here wants to see your company go. Every step before this one is a chance to turn things around, and most people take it.`, "concerned"),

      inLanes({ screen: "More › Company", control: "Safety and authority" }, [
        p(`<b>Authority</b> says Active, or Revoked with the earliest date you can get new authority. If you're rated unsatisfactory, a notice gives you the date you'll lose your authority unless the follow-up audit clears you. If your authority is revoked, the top bar shows it.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>You get plenty of warning.</b> An unsatisfactory rating gives you ${days(rv.rereviewDays.unsatisfactory)}. Use them.`,
        `<b>A crime is different.</b> There's no warning and no follow-up. All it takes is one fatal at-fault crash on falsified hours, or in a truck you ran with ${num(sf.maintenance.knowinglyUnsafeDefects)} or more known defects. You make that choice long before the crash, when you set your policy (${link("how-you-run")}).`,
      ]),
      p(`Before this: ${link("crashes")}. After it: ${link("how-you-run")}.`),
    ],
  });
};
