import { cleanLoads, countWord, tenderReach } from "../brokerrules.js";
import type { EconomyConfig } from "@lanes/config";
import { type GuidePage, n, p, pct, see, table, ul } from "./util.js";

const S = "Safety and the law";

export function safetyPages(cfg: EconomyConfig): GuidePage[] {
  const sf = cfg.safety;
  const th = sf.score.thresholds;
  const rv = sf.review;
  const k = sf.crash;
  const v = cfg.fraud.vetting;
  return [
    {
      id: "record",
      section: S,
      title: "Your safety record",
      html:
        p(`Like a real carrier, your company gets a score in four areas. A violation counts triple for the first six months, double for the next six, and once for the year after that. Then it drops off. An inspection that finds nothing brings the score down.`) +
        table(
          ["Area", "Alert at"],
          [
            ["Hours of service", th.hos],
            ["Unsafe driving", th.unsafe],
            ["Vehicle maintenance", th.maintenance],
            ["Crashes (per truck)", th.crash],
          ],
        ) +
        p(`An alert gets your trucks pulled into more weigh stations, raises your insurance at renewal and keeps strict brokers away. Two alerts at the same time bring in an auditor.`),
    },
    {
      id: "inspections",
      section: S,
      title: "Weigh stations and inspections",
      html:
        ul([
          `Trucks pass weigh stations on the main interstate corridors, in about the same places as the real ones. A station is open ${pct(sf.enforcement.stationOpen)} of the time. Carriers with a clean record get waved through most of the time. Carriers with alerts, a poor rating or brand-new authority get pulled in a lot more.`,
          `Police pull trucks over on the road, and they do it more often when a truck is speeding.`,
          `An inspection checks the driver and logs, the truck, or both. If it turns up problems, you get fines, violations on your record, and sometimes an <b>out-of-service order</b> on the spot. That means the driver has to rest, or the truck has to be repaired at roadside prices, before it can move.`,
          `Defects build up on every truck, but slowly if you pay for full maintenance. Fix them from the Truck tab before an inspector finds them.`,
          // Page batch P30, item 8: safety.maintenance.deferredAnyDay.
          // Page batch P32, item E: and a switch to it marks the week too (safety.ts deferredSwitched).
          ...(cfg.safety.maintenance.deferredAnyDay === true ? [`If you switch to deferred maintenance during a week, or end any day of it on deferred, that week's skipped maintenance goes on the record of each truck with defects at the weekly check. That happens even if you're back on full by then.`] : []),
        ]) +
        p(`Every inspection, clean or not, shows up in your ticker.`),
    },
    {
      id: "reviews",
      section: S,
      title: "Compliance reviews and ratings",
      html:
        ul([
          `A new authority gets a <b>new-entrant audit</b> at ${rv.newEntrantDay} days. After that, you get a review when you have two alerts at once (at most every ${rv.alertCooldownDays} days), when you're at fault in a crash with injuries or deaths, or when a follow-up is scheduled.`,
          `An auditor goes through your records, fines you for what turns up (${n(rv.finesCap)} FD a review at most), and rates you <b>satisfactory</b>, <b>conditional</b> or <b>unsatisfactory</b>.`,
          `<b>Conditional:</b> your insurance goes to ×${cfg.insurance.rating.conditional} right away, strict brokers won't load you, and you get more inspections. A follow-up in ${rv.rereviewDays.conditional} days can clear it.`,
          `<b>Unsatisfactory:</b> your insurance goes to ×${cfg.insurance.rating.unsatisfactory} right away, most brokers won't load you, and you have ${rv.rereviewDays.unsatisfactory} days to clean up. If you're still unsatisfactory at the follow-up, your authority is revoked (${see("shutdowns", "Shutdowns")}).`,
          `Bad ratings cost you people, too. Drivers don't like working for a carrier with a poor rating.`,
        ]),
    },
    {
      id: "crashes",
      section: S,
      title: "Crashes",
      html:
        p(`A typical truck that runs legally crashes about once every ${n(1e6 / k.per1MMi)} miles. Fatigue, speed, defects, wear and a rookie driver all raise the odds. A veteran driver lowers them. About ${pct(k.fatalShare)} of crashes kill someone and ${pct(k.injuryShare)} injure someone. Fatigue or speed makes them deadlier.`) +
        p(`What a crash costs depends on why it happened:`) +
        table(
          ["Cause", "What follows"],
          [
            ["Not at fault", "The other side's insurer pays. You lose the load and days in the shop."],
            ["At fault, nothing wrong", `Your insurer pays up to ${n(k.insuranceLimitFd)} FD. You pay the ${n(k.deductibleFd)} FD deductible and anything over the limit. Your premiums jump at renewal, or right away if anyone is hurt or killed. The crash goes on your record.`],
            ["At fault, with violations", `The same, but juries multiply verdicts ${k.negligenceMult[0]}–${k.negligenceMult[1]}×. If the company can't pay a verdict, it's liquidated: shut down, with what it owns sold to pay what it owes.`],
            ["Fatal, caused by falsified hours or known defects", `A crime. Your authority is revoked, everything the company has is seized, the owner can't get new authority for ${sf.bars.criminal} days, and the people who ran the truck that way go to jail.`],
          ],
        ) +
        p(`A fatal crash usually totals the truck. The truck you lease at the start is never totaled. It goes to the shop instead. If you lease another truck from the lessor and it's totaled, you owe the lessor ${n(k.leasedTotalLossFd)} FD. In any crash with cargo aboard, you lose the load and its pay, and you pay the cargo deductible.`),
    },
    {
      id: "shutdowns",
      section: S,
      title: "Shutdowns",
      html:
        // Page batch P84: what a revocation takes (safety.ts revoke: Miles to 0, then startLiquidation → token.ts forfeitAirdrop,
        // which forfeits what hasn't unlocked: the slices still queued and the rest of the share).
        p(`If your authority is revoked, your fleet is sold off, your staff are let go, and the company's Miles are wiped. You lose the part of its airdrop that hasn't unlocked yet. Your account can't get new authority until its wait is over:`) +
        table(
          ["Cause", "How long you wait"],
          [
            ["Unsatisfactory at the follow-up review", `${sf.bars.unsatisfactory} days`],
            ["A second revocation", `${sf.bars.imminentHazard} days`],
            ["A crime", `${sf.bars.criminal} days, everything seized`],
            [`${sf.permanentAfterCrimes} crimes`, "Barred for good"],
          ],
        ) +
        p(`When the wait is over, your account gets new authority and you start over with a leased truck. Brokers can see the old revocation for a year.`),
    },
    {
      id: "vetting",
      section: S,
      title: "Vetting",
      html:
        p(`Brokers and shippers choose who can haul their freight. Every load shows what its poster requires:`) +
        table(
          ["Tier", "Requires"],
          [
            ["Open", "Anyone"],
            ["Standard", cleanLoads(cfg) ? `Authority at least ${v.standard.minAuthorityDays} days old, or ${countWord(cleanLoads(cfg))} loads delivered, with none released or missed. No open claims, not rated unsatisfactory` : `Authority at least ${v.standard.minAuthorityDays} days old, no open claims, not rated unsatisfactory`],
            ["Strict", `${cleanLoads(cfg) ? "No open claims, not rated unsatisfactory" : "All of the above"}, plus at least ${v.strict.minAuthorityDays} days and ${v.strict.minDelivered} loads delivered (or a year old), no conditional rating or alerts, no revocation in the past year; tracking on the load`],
          ],
        ) +
        p(`Hot loads are at least standard. A new carrier starts on open freight and works its way up.${cleanLoads(cfg) ? ` A late delivery still counts toward the ${countWord(cleanLoads(cfg))}. If you release a load you booked or miss its pickup, you'll have to wait out the ${v.standard.minAuthorityDays} days.` : ""} Open freight draws more bidders, so it usually goes for less.`) +
        // A world of people's companies opens with every authority new (a test world's stand-ins too): until the first
        // reach the standard days, a standard or strict load, a hot one included, has no carrier that may take it.
        (cfg.population.humansOnly?.enabled === true
          ? p(`In a world that has just opened, every carrier's authority is new. ${cleanLoads(cfg) ? `Until the first ones have delivered ${countWord(cleanLoads(cfg))} loads, nobody can take a standard load, including the hot ones, and nobody can take a strict one until they reach ${v.strict.minAuthorityDays} days.${tenderReach(cfg) ? " Shippers don't offer loads to a brokerage whose vetting no carrier nearby passes." : ""}` : `Until the first ones reach ${v.standard.minAuthorityDays} days, nobody can take a standard or strict load, including the hot ones, and a brokerage's vetted loads wait for somebody who can.`} A hot load also needs a team, because a solo driver can't make its deadline legally.`)
          : ""),
    },
  ];
}
