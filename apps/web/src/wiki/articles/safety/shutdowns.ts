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
    summary: "How a company loses its authority, what goes with it, how long the bar lasts, and how it starts again.",
    level: "game",
    body: [
      p(`Losing your authority is the end of the road for a company. By the ratings it never comes out of the blue: there are warnings, a rating, a follow-up date and weeks to put things right first. A company that runs legal won't meet it. This is what it is, for the record.`),
      fromZero(
        [
          p(`A carrier's operating authority is its licence to haul for hire. Regulators can revoke it, most often after a carrier rated unsatisfactory fails to fix its problems in time, or after something so dangerous it can't wait. Without authority, the trucks may not haul.`),
        ],
        "The licence to haul",
      ),
      h2("What takes it away"),
      table(
        ["Cause", "Bar before new authority"],
        [
          ["Still unsatisfactory at the follow-up audit", days(b.unsatisfactory)],
          ...(rv.probationDays !== null ? [["Unsatisfactory again, on probation after an unsatisfactory rating", days(b.unsatisfactory)]] : []),
          ["A second revocation, for either of those", days(b.imminentHazard)],
          [`A crime: a fatal at-fault crash with falsified hours, or ${num(sf.maintenance.knowinglyUnsafeDefects)} or more known defects, behind it`, `${days(b.criminal)}, and everything seized`],
          [`${num(sf.permanentAfterCrimes)} crimes`, "Barred for good"],
        ],
      ),
      p(`${link("reviews-and-ratings")} has the road to an unsatisfactory rating and back, and ${link("crashes")} what makes a crash a crime.${cfg.token.fees.enabled ? ` The weekly company fee, left unpaid ${num(cfg.token.fees.liquidateAfterWeeks)} weeks in a row, revokes an authority too, by rules of its own and with its own way back: ${link("when-a-fee-goes-unpaid")}.` : ""}`),

      h2("What goes with it"),
      list([
        `<b>The fleet</b> is wound down and sold, as when a company goes broke (${link("going-broke")}).`,
        `<b>Your people</b> are let go, back to the pool. After a crime, the driver and the dispatchers who ran trucks that way go to jail for ${days(b.jail)}.`,
        `<b>Your Miles</b> go to zero.`,
        `<b>The stake behind your licence</b> is forfeited: judgments owed to victims are paid from it first (${link("stakes-and-bonds")}).`,
        `<b>After a crime</b>, everything the company has is seized as well.`,
      ]),
      flow(
        [
          { label: "Revoked", tone: "bad" },
          { label: "Wound down", sub: "fleet sold, staff let go", via: "then" },
          { label: "The bar", sub: "no new authority", via: "then" },
          { label: "New authority", sub: "on a lease", tone: "good", via: "filed" },
        ],
        { caption: "From revocation to a fresh start." },
      ),

      h2("Starting again"),
      p(`When the bar is over and the old fleet is sold, the account gets new authority by itself and starts over on a lease. The new company starts clean in most ways and not in others:`),
      list([
        `Its safety record and policy start fresh: legal hours, legal speed, full maintenance.`,
        `Its standing with every market's shippers starts over.`,
        ...(three?.enabled ? [`Its ${link("reputation")} remembers: for ${days(three.refileLookbackDays)}, the safety part reads no better than the old company's did.`] : []),
        `Posters who vet strictly won't load an authority linked to a revocation in the past ${days(v.strict.revokedLookbackDays)}.`,
      ]),
      julia(`Nobody here wants to see your company go. Every step before this one is a chance to turn round, and most people take it.`, "concerned"),

      inLanes({ screen: "More › Company", control: "Safety and authority" }, [
        p(`<b>Authority</b> says Active, or Revoked with the date you can file again. Under an unsatisfactory rating, a notice gives the date your authority is revoked unless the follow-up audit clears you. The top bar flags a revoked authority.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>The road here is long and marked.</b> An unsatisfactory rating gives ${days(rv.rereviewDays.unsatisfactory)}; use them.`,
        `<b>A crime is different.</b> It has no warning and no follow-up: one fatal at-fault crash on falsified hours or in a truck run with ${num(sf.maintenance.knowinglyUnsafeDefects)} or more known defects. That choice is made long before the crash, in the policy (${link("how-you-run")}).`,
      ]),
      p(`Before this: ${link("crashes")}. After it: ${link("how-you-run")}.`),
    ],
  });
};
