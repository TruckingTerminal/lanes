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
      ? "Managers are designed but switched off in this world, so a fleet of any size runs without them."
      : "What each kind of manager does for a fleet, when a fleet must have one, and what each costs a week.",
    level: "game",
    body: off
      ? [p(`Managers are switched off in the rules this world runs on: no fleet needs one and the hiring hall lists none. ${link("dispatchers")} covers the people who run your trucks.`)]
      : [
          p(`One truck needs a driver. Ten trucks need a driver each, a dispatcher or two, and somebody minding the office and the shop. In LANES that somebody is a manager: a person you hire from the same pool as everyone else, with a skill, an asking pay and a mood of their own.`),
          fromZero(
            [
              p(`A one-truck carrier is one person wearing every hat: driver, dispatcher, bookkeeper, mechanic's customer, salesperson. As the fleet grows the hats come off one by one. Real fleets of a modest size usually have someone in charge of operations and safety paperwork, someone who runs the maintenance schedule and deals with the shop, and later people who chase direct customers and guard the freight.`),
              p(`Nobody hires a manager for fun. They cost real money every week. They earn it by making many trucks a little better at once.`),
            ],
            "Hats, and taking them off",
          ),
          h2("The roles"),
          table(["Role", "When", "Covers", "Pay a week, skill lowest to highest"], rows, "Market pay before the wage index, which moves every wage in the game together."),
          p(`Two roles are a must once a fleet passes their size. ${m.roles ? "The other three are optional: expensive, and worth it only when the fleet is big enough to feel them." : ""} Every manager's edge grows with their skill: the figures below are what a manager of the very best skill gives, and a middling one gives about half.`),

          h2("Operations manager"),
          p(`The ${term("ops-manager", "operations manager")} keeps the office straight: the dispatch desk, the paperwork, the drivers' days.`),
          h3("Without one"),
          list([
            `Past ${num(m.ops.requiredAbove)} running trucks, a fleet without one prices worse: your dispatch team misreads a load's costs ${num(m.ops.noiseWithout, 1)} times as badly, and looks one load less far ahead.`,
            `The trucks past what your operations managers cover park. You get ${num(grace)} days' notice first; then, one by one, an idle truck you own is parked until you hire.`,
            lad.enabled
              ? `With none on staff the fleet may run ${num(opsCap(0))} trucks; with one, ${num(opsCap(1))}; with two, ${num(opsCap(2))}.`
              : `With none on staff the fleet may run ${num(opsCap(0))} trucks; each one hired adds ${num(m.ops.span)}.`,
          ]),
          h3("With one"),
          list([
            `Your dispatch team's pricing error shrinks, to ${pct(m.ops.noiseWith)} of what it was at the best skill.`,
            `Every driver drives as if a little more skilled: up to +${num(m.ops.skillBonus * 100)} points of skill, by the manager's own skill. The team's dispatching skill gets the same lift.`,
            `Crash odds fall by up to ${pct(1 - m.ops.crashMult)}, and your trucks are pulled in at weigh stations up to ${pct(1 - m.ops.pullInMult)} less often.`,
          ]),

          h2("Maintenance manager"),
          p(`The ${term("maintenance-manager", "maintenance manager")} runs the shop schedule.`),
          list([
            `Past ${num(m.maint.requiredAbove)} running trucks, a fleet without one breaks down ${num(m.maint.breakdownWithout, 1)} times as often.`,
            `With one, breakdowns fall by up to ${pct(1 - m.maint.breakdownWith)} and maintenance a mile by up to ${pct(1 - m.maint.maintenanceWith)}.`,
            lad.enabled
              ? `One covers ${num(m.maint.span)} trucks. In a bigger fleet, the trucks past the managers' spans break down as if nobody minded them.`
              : `One covers the fleet.`,
            `Nothing parks without one: the fleet just pays for it in tow trucks.`,
          ]),

          ...(m.roles
            ? [
                h2("The optional roles"),
                h3("Security manager"),
                p(`A ${term("security-manager", "security manager")} covers ${num(m.security.span)} trucks and cuts the odds of cargo and yard theft by up to ${pct(m.security.theftCut)}, and the insurance premium by up to ${pct(m.security.premiumCut)}. Cargo thieves are out there today; ${link("cargo-theft-today")} has where and when.`),
                h3("Sales rep"),
                p(`A ${term("sales-rep", "sales rep")} wins freight straight from shippers, with no broker between. Each one carries up to ${num(m.sales.contractsEach)} direct contracts, at up to ${pct(m.sales.ratePremium)} over the usual rate. ${link("contracts-and-tenders")} has how contracts work.`),
                h3("CEO"),
                p(`A ${term("ceo", "CEO")} makes every other manager better: their edge grows by up to ${pct(m.ceo.boost)}, by the CEO's skill, and the dispatch team's skill by up to ${num(m.ceo.dispatchBonus * 100)} points. A CEO is rare in the pool and the dearest hire in the game. One with nobody to lead is a very expensive chair.`),
              ]
            : []),

          h2("How much a manager gives"),
          p(`A role's edge is its best manager's skill, from 0 to 1.${lad.enabled ? ` A manager also works worse the fuller their span: full strength up to ${pct(lad.fullUpTo)} of it, sliding to ${pct(lad.atFull)} at a full span. Skill softens the slide: a perfect manager takes back ${pct(lad.skillCushion)} of it.` : ""}${m.roles ? " A CEO lifts the result." : ""} Managers learn on the job: each week closes 1/${num(m.ops.learnWeeks)} of the gap between their skill and their potential.`),
          example({
            title: `One operations manager of skill ${num(skill * 100)} over ${num(fleet)} trucks`,
            lines: [
              { say: `Span in use: ${num(fleet)} of ${num(m.ops.span)}`, fig: pct(load) },
              ...(lad.enabled ? [{ say: `Working at, for that span and skill`, fig: pct(factor), op: "×" as const }] : []),
              { say: `The manager's edge: skill × that`, fig: pct(effect), op: "=" },
              ...(m.roles ? [{ say: `With a CEO of skill ${num(ceoSkill * 100)} (+${pct(m.ceo.boost * ceoSkill)})`, fig: pct(withCeo) }] : []),
            ],
            result: { say: `Pricing error kept, and crash odds kept${m.roles ? ", with the CEO" : ""}`, fig: `${pct(noiseCut(withCeo))} · ${pct(crashCut(withCeo))}`, op: "=" },
            note: `Without any operations manager at that size, the error would be ×${num(m.ops.noiseWithout, 1)} instead. Hire a second manager and each one's span is half full again.`,
          }),
          bars(
            [
              { label: "None, past the line", value: m.ops.noiseWithout, tone: "bad", text: `×${num(m.ops.noiseWithout, 2)}` },
              { label: "Under the line", value: 1, tone: "plain", text: "×1.00" },
              { label: `The example's manager`, value: noiseCut(effect), tone: "accent", text: `×${num(noiseCut(effect), 2)}` },
              { label: "A perfect one, span half full", value: noiseCut(1), tone: "good", text: `×${num(noiseCut(1), 2)}` },
            ],
            { caption: "Your dispatch team's pricing error, against a team with no rule about it." },
          ),
          julia(`A good manager doesn't make noise. You notice them the week after they leave.`),

          h2("Hiring one"),
          p(`Managers come from the hiring hall like everyone else. They ask market pay for their skill times a personal premium, the ${link("hiring-and-keeping", "pay floor and the poaching rules")} apply to them, and their morale moves with pay and tenure. Their pay is a full week's, every week, whatever the fleet did. ${link("auto-staff")} hires the managers your fleet needs if you let it.`),
          inLanes({ screen: "More › Staff", control: "Hiring hall › Managers" }, [
            p(`The managers looking for work, each with their skill, ask and what they run. Hire at their ask or more. The <b>How hiring works</b> fold at the foot of Staff repeats the lines: when each role becomes a must, and how long before trucks park.`),
          ]),

          h2("What it means for your decisions"),
          list([
            `<b>Count to the line.</b> The truck that takes you past ${num(m.maint.requiredAbove)} brings a maintenance manager's wage with it, and the truck past ${num(m.ops.requiredAbove)} an operations manager's. Price that into the truck, not after it.`,
            `<b>Skill is the product.</b> A cheap manager of low skill gives little edge; the must-have rule is met, the money mostly isn't earned back.`,
            lad.enabled ? `<b>Spans fill up.</b> A manager past half their span is already slipping. A second one is sometimes cheaper than the slip.` : `<b>One is often enough.</b> A second manager of the same role adds span, not edge.`,
            m.roles ? `<b>Optional means optional.</b> A CEO over a small fleet lifts very little; a security manager matters where your trucks sleep in theft country.` : `<b>Your dispatchers come first.</b> Managers sharpen a team; they don't replace one.`,
          ]),
          h2("Common mistakes"),
          list([
            `Buying the truck that crosses a line with no manager lined up, then watching it park after ${num(grace)} days.`,
            `Hiring a manager early with auto-staff on: auto-staff lets go a must-have manager the fleet is well short of needing${m.roles ? ", and an optional one the fleet isn't yet big enough for" : ""}.`,
            `Forgetting managers can be hired away. They're people, with offers in their inbox like anyone else.`,
          ]),
          p(`Before this: ${link("dispatchers")} (you dispatch your first ${num(ownerSpan)} trucks yourself). After it: ${link("hiring-and-keeping")}.`),
        ],
  });
};
