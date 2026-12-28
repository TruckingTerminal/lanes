import type { EconomyConfig } from "@lanes/config";
import { article, bars, example, fd, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, table, term } from "../../kit.js";

/** P4: the five managers: when a fleet must have one, what each does, what each costs (engine labor.ts, config labor.managers). */
export default (cfg: EconomyConfig) => {
  const m = cfg.labor.managers;
  const lad = cfg.labor.ladder;
  const lerp = (r: readonly [number, number], x: number) => r[0] + (r[1] - r[0]) * x;
  const grace = cfg.token.staking.graceDays;
  const ownerSpan = cfg.labor.owner.span;

  // How many operating trucks the operations managers on staff cover (labor.ts opsCap).
  const opsCap = (n: number) => (lad.enabled ? Math.max(m.ops.requiredAbove, m.ops.span * n) : m.ops.requiredAbove + m.ops.span * n);
  // How hard someone works with this share of their span in use (labor.ts loadFactor).
  const loadFactor = (load: number, skill: number) => (!lad.enabled || load <= lad.fullUpTo ? 1 : 1 - (1 - lad.atFull) * Math.min(1, (load - lad.fullUpTo) / (1 - lad.fullUpTo)) * (1 - lad.skillCushion * skill));

  // The worked example: one operations manager over a fleet near a full span, with and without a CEO (labor.ts managerEffect).
  const skill = 0.6;
  const ceoSkill = 0.5;
  const fleet = Math.max(m.ops.requiredAbove + 1, Math.round(m.ops.span * 0.9));
  const load = fleet / m.ops.span;
  const factor = loadFactor(load, skill);
  const effect = Math.min(1, skill * factor);
  const withCeo = m.roles ? Math.min(1, effect * (1 + m.ceo.boost * ceoSkill)) : effect;
  const noiseCut = (e: number) => 1 - (1 - m.ops.noiseWith) * e;
  const crashCut = (e: number) => 1 - (1 - m.ops.crashMult) * e;

  const payRow = (r: readonly [number, number]) => `${fd(r[0])} to ${fd(r[1])}`;
  const rows: (string | number)[][] = [
    [term("ops-manager", "Operations manager"), `Past ${num(m.ops.requiredAbove)} trucks`, lad.enabled ? `One for every ${num(m.ops.span)} trucks in the fleet` : `${num(m.ops.span)} trucks past the first ${num(m.ops.requiredAbove)}`, payRow(m.ops.payPerWeek)],
    [term("maintenance-manager", "Maintenance manager"), `Past ${num(m.maint.requiredAbove)} trucks`, lad.enabled ? `One for every ${num(m.maint.span)} trucks in the fleet` : `${num(m.maint.span)} trucks past the first ${num(m.maint.requiredAbove)}`, payRow(m.maint.payPerWeek)],
    ...(m.roles
      ? [
          [term("security-manager", "Security manager"), "Optional", `${num(m.security.span)} trucks`, payRow(m.security.payPerWeek)],
          [term("sales-rep", "Sales rep"), "Optional", `${num(m.sales.contractsEach)} direct contracts`, payRow(m.sales.payPerWeek)],
          [term("ceo", "CEO"), "Optional", "The whole company", payRow(m.ceo.payPerWeek)],
        ]
      : []),
  ];

  const off = !m.enabled;
  return article({
    id: "managers",
    section: "staff",
    title: "Managers",
    summary: off
      ? "Managers are part of the game's design, but they're switched off in this world, so a fleet of any size can run without them."
      : "What each kind of manager does for a fleet, when you have to have one, and what each one costs a week.",
    level: "game",
    body: off
      ? [p(`Managers are switched off in this world. No fleet needs one, and you won't find any in the hiring hall. ${link("dispatchers")} covers the people who run your trucks.`)]
      : [
          p(`One truck needs a driver. Ten trucks need a driver each, a dispatcher or two, and somebody minding the office and the shop. In LANES, that somebody is a manager. You hire managers from the same pool as everyone else, and each one has a skill, a mood and the pay they're asking for.`),
          fromZero(
            [
              p(`A one-truck carrier is one person wearing every hat: driver, dispatcher, bookkeeper, mechanic's customer, salesperson. As the fleet grows, the hats come off one by one. A real fleet of modest size usually has someone in charge of operations and safety paperwork, and someone who runs the maintenance schedule and deals with the shop. Later it adds people who go after direct customers and people who guard the freight.`),
              p(`Nobody hires a manager for fun. They cost real money every week. They earn it by making a lot of trucks a little better at the same time.`),
            ],
            "Hats, and taking them off",
          ),
          h2("The roles"),
          table(["Role", "When", "Covers", "Pay per week, skill lowest to highest"], rows, "This is market pay before the wage index, which moves every wage in the game up or down together."),
          p(`You have to have the first two once your fleet passes the size in the table. ${m.roles ? "The other three are optional. They're expensive, and they're only worth it when your fleet is big enough to feel the difference." : ""} The more skilled a manager is, the more they help. The figures below are for a manager with the very best skill, and an average one gives you about half as much.`),

          h2("Operations manager"),
          p(`The ${term("ops-manager", "operations manager")} keeps the office running smoothly. That covers the dispatch desk, the paperwork and the drivers' schedules.`),
          h3("Without one"),
          list([
            `Past ${num(m.ops.requiredAbove)} running trucks, a fleet without one prices loads worse. Your dispatch team's mistakes about a load's costs get ${num(m.ops.noiseWithout, 1)} times as big, and the team looks one fewer load ahead.`,
            `Trucks beyond what your operations managers can cover get parked. You get ${num(grace)} days' notice first. After that, idle trucks you own are parked one by one until you hire.`,
            lad.enabled
              ? `With no operations manager you can run ${num(opsCap(0))} trucks. With one you can run ${num(opsCap(1))}, and with two you can run ${num(opsCap(2))}.`
              : `With no operations manager you can run ${num(opsCap(0))} trucks, and each one you hire adds ${num(m.ops.span)} more.`,
          ]),
          h3("With one"),
          list([
            `Your dispatch team makes smaller pricing mistakes. With the most skilled manager, they shrink to ${pct(m.ops.noiseWith)} of what they were.`,
            `Every driver drives like someone a little more skilled. They get up to +${num(m.ops.skillBonus * 100)} points of skill, depending on how skilled the manager is. The team's dispatching skill gets the same boost.`,
            `The odds of a crash drop by up to ${pct(1 - m.ops.crashMult)}, and your trucks get pulled in at weigh stations up to ${pct(1 - m.ops.pullInMult)} less often.`,
          ]),

          h2("Maintenance manager"),
          p(`The ${term("maintenance-manager", "maintenance manager")} runs the shop schedule.`),
          list([
            `Past ${num(m.maint.requiredAbove)} running trucks, a fleet without one breaks down ${num(m.maint.breakdownWithout, 1)} times as often.`,
            `With one, you get up to ${pct(1 - m.maint.breakdownWith)} fewer breakdowns, and maintenance costs up to ${pct(1 - m.maint.maintenanceWith)} less per mile.`,
            lad.enabled
              ? `One covers ${num(m.maint.span)} trucks. In a bigger fleet, any trucks your managers can't cover break down as if you had no manager at all.`
              : `One covers the fleet.`,
            `Your trucks don't get parked if you go without one. You just pay for it in tow trucks.`,
          ]),

          ...(m.roles
            ? [
                h2("The optional roles"),
                h3("Security manager"),
                p(`A ${term("security-manager", "security manager")} covers ${num(m.security.span)} trucks. They cut the odds of cargo and yard theft by up to ${pct(m.security.theftCut)} and your insurance premium by up to ${pct(m.security.premiumCut)}. Cargo thieves are already out there, and ${link("cargo-theft-today")} tells you where and when they strike.`),
                h3("Sales rep"),
                p(`A ${term("sales-rep", "sales rep")} wins freight straight from shippers, with no broker in the middle. Each one can handle up to ${num(m.sales.contractsEach)} direct contracts, at up to ${pct(m.sales.ratePremium)} over the usual rate. ${link("contracts-and-tenders")} explains how contracts work.`),
                h3("CEO"),
                p(`A ${term("ceo", "CEO")} makes every other manager better. Depending on the CEO's skill, the other managers help up to ${pct(m.ceo.boost)} more, and the dispatch team gains up to ${num(m.ceo.dispatchBonus * 100)} points of skill. You won't see many CEOs in the pool, and they're the most expensive hire in the game. A CEO with nobody to lead is a very expensive chair.`),
              ]
            : []),

          h2("How much a manager gives"),
          p(`How much you get from a role depends on the skill of the best manager you have in it, from 0 to 1.${lad.enabled ? ` A manager's span is how many trucks they can cover, and they get less effective as it fills up. They work at full strength up to ${pct(lad.fullUpTo)} of their span, then slide down to ${pct(lad.atFull)} when it's full. Skill softens that. A perfect manager wins back ${pct(lad.skillCushion)} of the loss.` : ""}${m.roles ? " A CEO raises the result." : ""} Managers also learn on the job. Each week they close 1/${num(m.ops.learnWeeks)} of the gap between their skill and their potential.`),
          example({
            title: `One operations manager of skill ${num(skill * 100)} over ${num(fleet)} trucks`,
            lines: [
              { say: `Span in use: ${num(fleet)} of ${num(m.ops.span)}`, fig: pct(load) },
              ...(lad.enabled ? [{ say: `How well they work at that span and skill`, fig: pct(factor), op: "×" as const }] : []),
              { say: `How much the manager helps (skill × that)`, fig: pct(effect), op: "=" },
              ...(m.roles ? [{ say: `With a CEO of skill ${num(ceoSkill * 100)} (+${pct(m.ceo.boost * ceoSkill)})`, fig: pct(withCeo) }] : []),
            ],
            result: { say: `Pricing error left, and crash odds left${m.roles ? ", with the CEO" : ""}`, fig: `${pct(noiseCut(withCeo))} · ${pct(crashCut(withCeo))}`, op: "=" },
            note: `With no operations manager at that size, the error would be ×${num(m.ops.noiseWithout, 1)} instead. If you hire a second manager, they split the trucks and each one's span is only about half full.`,
          }),
          bars(
            [
              { label: "None, and you need one", value: m.ops.noiseWithout, tone: "bad", text: `×${num(m.ops.noiseWithout, 2)}` },
              { label: "Not needed yet", value: 1, tone: "plain", text: "×1.00" },
              { label: `The example's manager`, value: noiseCut(effect), tone: "accent", text: `×${num(noiseCut(effect), 2)}` },
              { label: "A perfect one, span half full", value: noiseCut(1), tone: "good", text: `×${num(noiseCut(1), 2)}` },
            ],
            { caption: "Your dispatch team's pricing error, compared with a fleet too small to need a manager." },
          ),
          julia(`A good manager doesn't make noise. You notice them the week after they leave.`),

          h2("Hiring one"),
          p(`Managers come from the hiring hall like everyone else. Each one asks for market pay for their skill, times a personal premium. The ${link("hiring-and-keeping", "pay floor and the poaching rules")} apply to them, and their morale depends on their pay and how long they've been with you. You pay them for a full week every week, no matter what the fleet did. If you turn on ${link("auto-staff")}, it hires the managers your fleet needs.`),
          inLanes({ screen: "More › Staff", control: "Hiring hall › Managers" }, [
            p(`This is where you'll find the managers who are looking for work, with each one's skill, their ask and what they run. You can hire them at their ask or more. The <b>How hiring works</b> section at the bottom of Staff tells you when you have to have each role and how long you have before trucks get parked.`),
          ]),

          h2("What it means for your decisions"),
          list([
            `<b>Know where the limits are.</b> The truck that takes you past ${num(m.maint.requiredAbove)} brings a maintenance manager's wage with it, and the truck past ${num(m.ops.requiredAbove)} an operations manager's. Count that as part of the truck's price before you buy it.`,
            `<b>Skill is what you're paying for.</b> A cheap manager with low skill doesn't help much. You've met the requirement, but you probably won't earn their pay back.`,
            lad.enabled ? `<b>Spans fill up.</b> A manager who's past half their span is already slipping. Sometimes a second one costs less than the slipping does.` : `<b>One is often enough.</b> A second manager in the same role covers more trucks, but they don't make the first one any better.`,
            m.roles ? `<b>Optional means optional.</b> A CEO does very little for a small fleet. A security manager matters if your trucks sleep where thieves are active.` : `<b>Your dispatchers come first.</b> Managers make a team sharper. They don't replace one.`,
          ]),
          h2("Common mistakes"),
          list([
            `Buying the truck that takes you past the limit without a manager lined up, then watching a truck get parked after ${num(grace)} days.`,
            `Hiring a manager early while auto-staff is on. Auto-staff lets go of a required manager if your fleet is still well short of needing one${m.roles ? ", and of an optional one if your fleet isn't big enough for them yet" : ""}.`,
            `Forgetting that managers can be hired away. They get offers from other companies like anyone else.`,
          ]),
          p(`Read ${link("dispatchers")} before this one (you dispatch your first ${num(ownerSpan)} trucks yourself), and ${link("hiring-and-keeping")} after it.`),
        ],
  });
};
