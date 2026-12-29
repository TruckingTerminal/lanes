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
    summary: "How likely a crash is, what raises the odds, how bad it can be, whose fault it is, and what each kind costs.",
    level: "game",
    body: [
      p(`Crashes are rare. A legal truck with a decent driver goes years between them, and most are small. But they're the one event in LANES that can cost more than a truck, so it's worth knowing exactly what raises the odds and what happens after one. The short version is that almost everything that makes a crash likely is something you choose. The choices that keep you safe also leave inspectors and auditors with nothing to fine.`),
      fromZero(
        [
          p(`A loaded truck is heavy, and when it hits something the damage is serious. That's why carriers buy a lot of liability insurance, usually a million dollars of coverage, and pay a deductible on each claim. Who pays depends on who's at fault, and courts look hard at why a crash happened. A tired driver, a speeding truck or bad brakes turn an accident into negligence, and juries punish negligence with very large awards.`),
        ],
        "Fault, and why it matters",
      ),

      h2("How likely"),
      p(`A legal truck in good shape, with an average, rested driver on interstates, crashes about once every ${num(milesPerCrash / 1e6, 1)} million miles. Everything in this table multiplies those odds, and the multipliers stack:`),
      table(
        ["What", "Crash odds"],
        [
          ["The driver's skill, lowest to highest", `×${num(lab.driver.crash[0], 1)} to ×${num(lab.driver.crash[1], 1)}`],
          ["A tired driver, up to full fatigue", `up to ×${num(1 + cfg.fatigue.crashMult, 1)}`],
          ["Driving past the legal hours", `+${pct(k.fatiguePerOverHour)} for each hour over: ×${num(1 + k.fatiguePerOverHour * over, 1)} by the ${num(over)}th`],
          ["Speeding", `×${num(k.fastMult, 1)}`],
          ["Each defect on the truck", `+${pct(mt.crashPerDefect)}`],
          ["A worn truck", "higher, the more worn"],
          ["A two-lane highway, compared with an interstate", `×${num(r.crashHighwayMult, 1)}`],
          ...(mountain ? [["Mountain grades", `up to +${pct(r.terrain.crashPerMountainShare)} on a leg that's all mountain grades`]] : []),
          [`Winter (${winterWords}), north of ${num(r.winter.fromLat)}° latitude`, `rising to +${pct(r.winter.gain.interstate)} on interstates and +${pct(r.winter.gain.highway)} on two-lane highways at ${num(r.winter.toLat)}°`],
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
      p(`About ${pct(k.injuryShare)} of crashes injure someone and ${pct(k.fatalShare)} kill someone. The rest only do damage. Fatigue and speed make a crash deadlier. If either one was behind it, the crash is ${num(k.fatalWorseMult, 1)} times as likely to kill someone.`),

      h2("Whose fault"),
      p(`A crash is your driver's fault ${pct(k.atFault)} of the time. If the driver was over the hours limit or speeding, or the truck had any defect, that goes up to ${pct(k.atFaultWithViolation)}.`),

      h2("What follows"),
      h3("Every crash"),
      list([
        `<b>The load.</b> Any cargo on the truck is lost. You don't get paid for it, and you pay the cargo deductible of ${fd(k.cargoDeductibleFd)} (half that for a damage-only crash). A load you haven't picked up yet goes back on the board for someone else.`,
        assets
          ? `<b>A truck you own</b> goes to the shop. The repair costs ${fd(k.truckRepairFd.pdo[0])} to ${fd(k.truckRepairFd.pdo[1])} after a damage-only crash and ${fd(k.truckRepairFd.injury[0])} to ${fd(k.truckRepairFd.injury[1])} after one with injuries, and the truck is off the road for ${num(k.downDays.pdo[0])} to ${days(k.downDays.injury[1])}. It can also be a total loss. That happens in ${pct(tl.pdo)} of damage-only crashes, ${pct(tl.injury)} of crashes with injuries and ${tl.fatal >= 1 ? "every fatal crash" : `${pct(tl.fatal)} of fatal crashes`}. Physical-damage coverage then pays you what the truck was worth, minus a ${fd(pd.deductibleFd)} deductible.`
          : `<b>Your truck</b> goes to the shop for a few days. A fatal crash totals it.`,
        `<b>The truck you start on, leased from the lessor,</b> is never a total loss. It goes to the lessor's shop. You pay ${fd(k.deductibleFd)} toward the repair, and the truck is off the road for ${num(k.downDays.pdo[0])} to ${days(k.downDays.injury[1])}, or ${days(FATAL_DOWN_DAYS)} after a fatal crash.`,
        `<b>Another truck leased from the lessor</b> is repaired the same way, for the same ${fd(k.deductibleFd)}. If it's a total loss (${assets ? "the odds are the same as for a truck you own" : "that happens after a fatal crash"}), you pay the lessor ${fd(k.leasedTotalLossFd)} and the lease ends.`,
      ]),
      h3("At fault"),
      list([
        `The other side gets a settlement. Your insurer pays up to ${fd(k.insuranceLimitFd)}. You pay the ${fd(k.deductibleFd)} deductible and anything over that limit.`,
        `If violations were behind the crash, a jury multiplies the settlement by ${num(behind[0])} to ${num(behind[1])}.`,
        `Your premium, the price of your insurance, goes up: +${pct(k.surcharge.pdo)} for a damage-only crash, +${pct(k.surcharge.injury)} for one with injuries and +${pct(k.surcharge.fatal)} for a death. Each increase fades by ${pct(k.surchargeDecayPerMonth)} a month. After a crash with injuries or a death, your insurer rewrites your policy right away, and an ${link("reviews-and-ratings", "audit")} is scheduled.`,
        `The crash goes on your ${link("safety-record", "safety record")}.`,
      ]),
      table(
        ["At fault", "Settlement", "You pay, no violations", "You pay, with violations"],
        (["pdo", "injury", "fatal"] as const).map((sev) => [
          sev === "pdo" ? "Damage only" : sev === "injury" ? "Injuries" : "A death",
          `${fd(k.settlementFd[sev][0])} to ${fd(k.settlementFd[sev][1])}`,
          span(sev, clean),
          span(sev, behind),
        ]),
        "Your company pays the deductible, plus any part of the settlement that's over the policy's limit.",
      ),
      p(`If your company can't pay the bill, it becomes a judgment, a debt a court has ordered you to pay. Your trucks are sold to pay it, and you start over with a leased truck (${link("going-broke")}).`),
      h3("A crime"),
      p(`A fatal at-fault crash isn't an accident in the eyes of the law if falsified hours were behind it, or if the truck had ${num(mt.knowinglyUnsafeDefects)} or more known defects. Your authority is revoked, everything your company has is seized, your account can't get new authority for ${days(bars_.criminal)}, and the driver and dispatchers who ran the truck that way go to jail for ${days(bars_.jail)}. ${link("shutdowns")} has the rest.`),
      h3("The people"),
      p(`Sometimes a fatal crash kills the driver too. If you were the one driving, you survive, but you're hurt.`),
      julia(`I don't joke about this one. Keep your drivers rested, your trucks in good shape and everyone inside the legal limits. Each one of those also keeps a bad day from turning into a crime.`, "concerned"),

      inLanes({ screen: "Notices and More › Company", control: "Insurance" }, [
        p(`After a crash, you get a notice that says what happened, whose fault it was, what was behind it and who pays. The crash goes on the record list in the Safety and authority section. The Insurance section shows your premium and what it's based on. Crash surcharges are part of "your record ×".`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Running legal keeps the odds and the bill down.</b> Extra hours and speeding raise the odds, make crashes deadlier, almost guarantee that you're at fault, and can turn a claim your insurance covers into one it doesn't (${link("how-you-run")}).`,
        `<b>Fix defects.</b> Each one raises the odds of a crash and makes it more likely to be your fault.`,
        `<b>Skilled, rested drivers pay for themselves</b> in crashes that don't happen.`,
        `<b>Routes matter.</b> Miles on two-lane highways and in northern winters are riskier (${link("roads-tolls-weather")}).`,
      ]),
      h2("Common mistakes"),
      list([
        `Thinking "insured" means "covered no matter what". The policy stops paying at its limit.`,
        `Running a truck with defects because it's "only a few days".`,
      ]),
      p(`Before this: ${link("reviews-and-ratings")}. After it: ${link("shutdowns")}.`),
    ],
  });
};
