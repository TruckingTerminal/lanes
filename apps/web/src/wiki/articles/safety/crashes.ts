import type { EconomyConfig } from "@lanes/config";
import { article, bars, days, fd, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, table } from "../../kit.js";

/** L4: crash odds and their causes, severity, fault and what follows (engine safety.ts crash, crashMultiplier, roadRisk; config safety.crash, roads). */
export default (cfg: EconomyConfig) => {
  const k = cfg.safety.crash;
  const mt = cfg.safety.maintenance;
  const bars_ = cfg.safety.bars;
  const r = cfg.roads;
  const lab = cfg.labor;
  const over = cfg.safety.hos.overHours;
  const assets = cfg.assets.enabled;
  const tl = cfg.assets.totalLoss;
  const pd = cfg.assets.physicalDamage;
  const milesPerCrash = 1e6 / k.per1MMi;
  // What the company pays on an at-fault crash's verdict: the deductible and anything over the policy's limit (safety.ts crash).
  const ours = (verdict: number) => k.deductibleFd + Math.max(0, verdict - k.insuranceLimitFd);
  const span = (sev: "pdo" | "injury" | "fatal", mult: readonly [number, number]) => {
    const [lo, hi] = k.settlementFd[sev];
    const a = ours(lo * mult[0]);
    const b = ours(hi * mult[1]);
    return a === b ? fd(a) : `${fd(a)} to ${fd(b)}`;
  };
  const clean: [number, number] = [1, 1];
  const behind = k.negligenceMult;
  const mountain = r.terrain.enabled;
  // safety.ts crash(): a truck not written off after a fatal crash is in the shop this long (an engine constant).
  const FATAL_DOWN_DAYS = 14;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const winterMonths = r.winter.months.map((x) => MONTHS[x]!);
  const winterWords = winterMonths.length > 1 ? `${winterMonths.slice(0, -1).join(", ")} and ${winterMonths.at(-1)}` : (winterMonths[0] ?? "");
  return article({
    id: "crashes",
    section: "safety",
    title: "Crashes",
    summary: "How likely a crash is and what raises the odds, how bad and whose fault, and what each kind costs.",
    level: "game",
    body: [
      p(`Crashes are rare. A legal truck with a decent driver goes years between them, and most are small. But they're the one event in LANES that can cost more than a truck, so it's worth knowing exactly what raises the odds and what follows. The short version: almost everything that makes a crash likely is something you choose, and the choices that keep you safe also leave an inspector and an auditor nothing to fine.`),
      fromZero(
        [
          p(`A loaded truck is heavy, and when it hits something the damage is serious. That's why carriers carry large liability insurance, commonly a million dollars of cover, and pay a deductible on each claim. Who pays depends on fault, and courts look hard at why a crash happened: a tired driver, a speeding truck or bad brakes turn an accident into negligence, and juries punish negligence with very large awards.`),
        ],
        "Fault, and why it matters",
      ),

      h2("How likely"),
      p(`A legal truck in good order, with a middling, rested driver on interstates, crashes about once every ${num(milesPerCrash / 1e6, 1)} million miles. Everything below multiplies those odds, and the multipliers stack:`),
      table(
        ["What", "Crash odds"],
        [
          ["The driver's skill, lowest to highest", `×${num(lab.driver.crash[0], 1)} to ×${num(lab.driver.crash[1], 1)}`],
          ["A tired driver, up to full fatigue", `up to ×${num(1 + cfg.fatigue.crashMult, 1)}`],
          ["Driving past the legal hours", `+${pct(k.fatiguePerOverHour)} for each hour over: ×${num(1 + k.fatiguePerOverHour * over, 1)} by the ${num(over)}th`],
          ["Speeding", `×${num(k.fastMult, 1)}`],
          ["Each defect on the truck", `+${pct(mt.crashPerDefect)}`],
          ["A worn truck", "higher, the more worn"],
          ["A two-lane highway, against an interstate", `×${num(r.crashHighwayMult, 1)}`],
          ...(mountain ? [["Mountain grades", `up to +${pct(r.terrain.crashPerMountainShare)} on a leg all on grades`]] : []),
          [`Winter (${winterWords}), north of ${num(r.winter.fromLat)}° latitude`, `rising to +${pct(r.winter.gain.interstate)} on interstates and +${pct(r.winter.gain.highway)} on two-lanes at ${num(r.winter.toLat)}°`],
          ...(lab.managers.enabled ? [["An operations manager", `down to ×${num(lab.managers.ops.crashMult, 2)}`]] : []),
        ],
      ),
      bars(
        [
          { label: "A typical legal truck", value: 1, tone: "good", text: "×1" },
          { label: "Green driver", value: lab.driver.crash[0], tone: "warn", text: `×${num(lab.driver.crash[0], 1)}` },
          { label: "Speeding", value: k.fastMult, tone: "warn", text: `×${num(k.fastMult, 1)}` },
          { label: `Hour ${num(over)} past the limit`, value: 1 + k.fatiguePerOverHour * over, tone: "bad", text: `×${num(1 + k.fatiguePerOverHour * over, 1)}` },
          { label: "Fully tired driver", value: 1 + cfg.fatigue.crashMult, tone: "bad", text: `×${num(1 + cfg.fatigue.crashMult, 1)}` },
          { label: "Veteran driver", value: lab.driver.crash[1], tone: "good", text: `×${num(lab.driver.crash[1], 1)}` },
        ],
        { caption: "One factor at a time. Together they multiply." },
      ),

      h2("How bad"),
      p(`About ${pct(k.injuryShare)} of crashes injure someone and ${pct(k.fatalShare)} kill someone; the rest are damage only. Fatigue or speed makes a crash deadlier: with either behind it, the share that kill is ${num(k.fatalWorseMult, 1)} times as high.`),

      h2("Whose fault"),
      p(`A crash is your driver's fault ${pct(k.atFault)} of the time. With something behind it, whether hours past the limit, speeding or any defect on the truck, it's ${pct(k.atFaultWithViolation)}.`),

      h2("What follows"),
      h3("Every crash"),
      list([
        `<b>The load.</b> Cargo aboard is lost: no pay for it, and you pay the cargo deductible of ${fd(k.cargoDeductibleFd)} (half that for a damage-only crash). A load not yet picked up goes back on the board for someone else.`,
        assets
          ? `<b>A truck you own</b> goes to the shop: ${fd(k.truckRepairFd.pdo[0])} to ${fd(k.truckRepairFd.pdo[1])} after a damage-only crash, ${fd(k.truckRepairFd.injury[0])} to ${fd(k.truckRepairFd.injury[1])} after one with injuries, and ${num(k.downDays.pdo[0])} to ${days(k.downDays.injury[1])} off the road. Or it's a total loss: ${pct(tl.pdo)} of damage-only crashes, ${pct(tl.injury)} with injuries, ${tl.fatal >= 1 ? "every" : pct(tl.fatal) + " of"} fatal one${tl.fatal >= 1 ? "" : "s"}. Physical-damage cover then pays its value less a ${fd(pd.deductibleFd)} deductible.`
          : `<b>Your truck</b> goes to the shop for a few days; a fatal crash totals it.`,
        `<b>The truck you start on, leased from the lessor,</b> is never written off. It goes to the lessor's shop: you pay ${fd(k.deductibleFd)} toward the repair, and it's off the road ${num(k.downDays.pdo[0])} to ${days(k.downDays.injury[1])}, or ${days(FATAL_DOWN_DAYS)} after a fatal crash.`,
        `<b>Another truck leased from the lessor</b> is repaired the same way, for the same ${fd(k.deductibleFd)}. If it's a total loss, ${assets ? "at the same odds as a truck you own" : "after a fatal crash"}, you pay the lessor ${fd(k.leasedTotalLossFd)} and the lease ends.`,
      ]),
      h3("At fault"),
      list([
        `The other side is paid a settlement. Your insurer pays up to ${fd(k.insuranceLimitFd)}; you pay the ${fd(k.deductibleFd)} deductible and anything over the limit.`,
        `With violations behind the crash, a jury multiplies the settlement by ${num(behind[0])} to ${num(behind[1])}.`,
        `Your premium goes up: +${pct(k.surcharge.pdo)} for a damage-only crash, +${pct(k.surcharge.injury)} with injuries, +${pct(k.surcharge.fatal)} for a death, each fading ${pct(k.surchargeDecayPerMonth)} a month. With injuries or a death the policy is re-written on the spot, and an ${link("reviews-and-ratings", "audit")} is booked.`,
        `The crash goes on your ${link("safety-record")}.`,
      ]),
      table(
        ["At fault", "Settlement", "You pay, nothing behind it", "You pay, violations behind it"],
        (["pdo", "injury", "fatal"] as const).map((sev) => [
          sev === "pdo" ? "Damage only" : sev === "injury" ? "Injuries" : "A death",
          `${fd(k.settlementFd[sev][0])} to ${fd(k.settlementFd[sev][1])}`,
          span(sev, clean),
          span(sev, behind),
        ]),
        "What the company pays is the deductible and whatever the settlement passes the policy's limit by.",
      ),
      p(`A bill the company can't pay becomes a judgment: its trucks are sold to pay it and it starts over on a lease (${link("going-broke")}).`),
      h3("A crime"),
      p(`A fatal at-fault crash with falsified hours behind it, or with ${num(mt.knowinglyUnsafeDefects)} or more known defects on the truck, isn't an accident in the eyes of the law. The authority is revoked, everything the company has is seized, the account is barred for ${days(bars_.criminal)}, and the driver and dispatchers who ran the truck that way go to jail for ${days(bars_.jail)}. ${link("shutdowns")} has the rest.`),
      h3("The people"),
      p(`Sometimes a fatal crash takes the driver too. If you were driving, you survive, hurt.`),
      julia(`I don't joke about this one. Rested drivers, sound trucks, the legal limit. Every one of them also keeps a bad day from turning into a crime.`, "concerned"),

      inLanes({ screen: "Notices and More › Company", control: "Insurance" }, [
        p(`A crash arrives as a notice that says what happened, whose fault it was, what was behind it and who pays. It goes on the record list on the Safety and authority fold. The Insurance fold shows your premium and what it's priced from, crash surcharges included in "your record ×".`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Legal keeps the odds and the bill down.</b> Over-hours and speed raise the odds, make crashes deadlier, almost guarantee fault, and turn a covered claim into one that isn't (${link("how-you-run")}).`,
        `<b>Fix defects.</b> Each one adds to the odds and puts a crash on your side of the fault line.`,
        `<b>Skilled, rested drivers pay for themselves</b> in crashes that don't happen.`,
        `<b>Routes matter.</b> Two-lanes and northern winters are riskier miles (${link("roads-tolls-weather")}).`,
      ]),
      h2("Common mistakes"),
      list([
        `Reading "insured" as "covered whatever happens". The policy stops at its limit.`,
        `Running a truck with defects because it's "only a few days".`,
      ]),
      p(`Before this: ${link("reviews-and-ratings")}. After it: ${link("shutdowns")}.`),
    ],
  });
};
