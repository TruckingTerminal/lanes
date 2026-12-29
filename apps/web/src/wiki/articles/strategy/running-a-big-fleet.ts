import type { EconomyConfig } from "@lanes/config";
import { article, days, example, fd, fromZero, h2, h3, inLanes, julia, link, list, num, p, pct, stack, table, term } from "../../kit.js";

/**
 * S8: running a big fleet: the dispatch team, managers, home rotation, the weekly people bill and running clean at scale
 * (engine labor.ts, overhead.ts, safety.ts measures, insurance.ts quote, scale.ts; config labor, fleetOverhead, company,
 * scaleDiscounts, insurance, fatigue).
 */
export default (cfg: EconomyConfig) => {
  const lab = cfg.labor;
  const m = lab.managers;
  const lad = lab.ladder;
  const sd = cfg.scaleDiscounts;
  const ins = cfg.insurance;
  const f = cfg.fatigue;
  const lerp = (r: readonly [number, number], x: number) => r[0] + (r[1] - r[0]) * x;
  const mid = 0.5;
  const dSpan = Math.round(lerp(lab.dispatcher.span, mid));
  const ownerSpan = lab.owner.span;
  // How many of each a fleet of n running trucks needs (labor.ts dispatchProfile coverage, managersNeeded).
  const dispatchers = (n: number) => Math.max(0, Math.ceil((n - ownerSpan) / dSpan));
  const needed = (role: "ops" | "maint", n: number) => {
    const r = m[role];
    if (!m.enabled || n <= r.requiredAbove) return 0;
    return Math.ceil((lad.enabled ? n : n - r.requiredAbove) / r.span);
  };
  // overhead.ts fleetOverheadPerWeek.
  const overheadFor = (k: number) => cfg.fleetOverhead.brackets.reduce((fd_, b) => (k >= b.fromTruck ? b.weeklyFd : fd_), 0);
  const overhead = (n: number) => Array.from({ length: n }, (_, i) => overheadFor(i + 1)).reduce((a, b) => a + b, 0);
  // scale.ts scaleDiscountFor.
  const scaleCut = (n: number) => (!sd.enabled || n <= sd.from ? 0 : n <= 10 ? (sd.at10 * (n - sd.from)) / (10 - sd.from) : Math.min(sd.at50, sd.at10 + ((sd.at50 - sd.at10) * (n - 10)) / 40));
  // The staff ladder's slide (labor.ts loadFactor).
  const loadFactor = (load: number, skill: number) => (!lad.enabled || load <= lad.fullUpTo ? 1 : 1 - (1 - lad.atFull) * Math.min(1, (load - lad.fullUpTo) / (1 - lad.fullUpTo)) * (1 - lad.skillCushion * skill));

  const sizes = Array.from(new Set([ownerSpan, ownerSpan + 1, m.maint.requiredAbove + 1, m.ops.requiredAbove + 1, Math.min(cfg.company.maxTrucks, 20), cfg.company.maxTrucks])).filter((n) => n >= 1 && n <= cfg.company.maxTrucks).sort((a, b) => a - b);

  // The worked example: a fleet with the owner driving one truck and hires in the rest, every hire at middling skill,
  // at a wage index of 1, each truck running a typical week's miles.
  const fleet = Math.min(cfg.company.maxTrucks, Math.max(m.ops.requiredAbove + 1, 12));
  const miles = lab.hiring.milesPerWeek;
  const driverWeek = lerp(lab.driver.payPerMile, mid) * miles * (fleet - 1);
  const ownerDraw = lab.owner.driverPayPerMile * miles;
  const dispWeek = dispatchers(fleet) * lerp(lab.dispatcher.payPerWeek, mid);
  const opsWeek = needed("ops", fleet) * lerp(m.ops.payPerWeek, mid);
  const maintWeek = needed("maint", fleet) * lerp(m.maint.payPerWeek, mid);
  const ohWeek = overhead(fleet);
  // labor.owner.drawStays (on in the live levers): the owner's draw stays with the company, so it isn't a bill (economics.ts).
  const drawStays = lab.owner.drawStays === true;
  const total = driverWeek + (drawStays ? 0 : ownerDraw) + dispWeek + opsWeek + maintWeek + ohWeek;
  const humansOnly = cfg.population.humansOnly?.enabled === true;
  const poachers = humansOnly ? "other players' companies (and, in a test world, the stand-ins the game runs)" : "other companies, both the game's own and other players',";

  return article({
    id: "running-a-big-fleet",
    section: "strategy",
    title: "Running a big fleet",
    summary: "What changes when a company grows past a handful of trucks: who you have to hire, what they cost each week, how to rotate drivers home, and how to keep a big company's record clean.",
    level: "strategy",
    body: [
      p(`Running one truck is a job. Running thirty is a company. Somewhere in between, you stop being the person who books every load and become the person who hires the people who do. This article is about that part of LANES.`),
      fromZero(
        [
          p(`Real fleets add layers as they grow: first a dispatch desk, then a safety and compliance person, then a shop manager, then sales. Size brings real advantages, like better insurance terms if the fleet has a clean history, and enough drivers to cover when somebody's out sick. It also brings real costs, because salaries are owed whether the trucks earned that week or not.`),
        ],
        "From owner-operator to fleet",
      ),

      h2("Who a fleet needs, by size"),
      table(
        ["Trucks running", "Dispatchers", ...(m.enabled ? ["Operations managers", "Maintenance managers"] : []), "Fleet overhead per week"],
        sizes.map((n) => [num(n), num(dispatchers(n)), ...(m.enabled ? [num(needed("ops", n)), num(needed("maint", n))] : []), fd(overhead(n))]),
        `You dispatch ${num(ownerSpan)} trucks yourself. A dispatcher of average skill runs ${num(dSpan)}. A company can run at most ${num(cfg.company.maxTrucks)} trucks${cfg.token.staking.enabled ? ", and its stake tier can set a lower limit" : ""}.`,
      ),
      p(`You really do need the managers. Once a fleet is big enough to need one, going without costs you${m.enabled && cfg.token.staking.enabled ? `. If you grow past the point where you need an operations manager and don't hire one within ${days(cfg.token.staking.graceDays)}, the extra trucks park` : ""} (${link("managers")}). Fleet overhead is the office, the insurance paperwork and everything else that comes with running a lot of trucks. It's billed by the truck each week, and each truck past a bracket costs that bracket's rate (${link("the-weekly-bill")}).`),

      h2("The dispatch team"),
      list([
        `<b>Coverage.</b> A dispatcher's span is how many trucks they can run. If your team's span doesn't cover all the trucks you run, some idle trucks sit out each round. The Staff page tells you what share.`,
        `<b>Cost.</b> A dispatcher's weekly pay is for a full span. You pay for the share of it they actually use on the trucks past your own ${num(ownerSpan)}, and never less than a quarter. Your best dispatcher takes trucks first.`,
        ...(lad.enabled
          ? [`<b>Headroom.</b> A team works at full strength until it's using ${pct(lad.fullUpTo)} of its span. From there it slides, down to ${pct(lad.atFull)} of its skill at a full span. The more skilled the team, the smaller the drop.`]
          : []),
        `<b>Your own hand.</b> The team never limits the bids you make by hand, so the loads that matter most can always be yours (${link("out-dispatch-your-dispatcher")}).`,
      ]),
      ...(lad.enabled
        ? [
            example({
              title: `An average dispatch team, from half full to full`,
              lines: [
                { say: `Half its span in use: the team works at`, fig: pct(loadFactor(lad.fullUpTo, mid)) },
                { say: `Three-quarters of its span in use`, fig: pct(loadFactor((1 + lad.fullUpTo) / 2, mid)) },
                { say: `Its full span in use`, fig: pct(loadFactor(1, mid)) },
              ],
              note: `These are shares of the team's skill. A team at its limit makes more pricing mistakes and doesn't plan as far ahead, and that affects every truck at once.`,
            }),
          ]
        : []),

      h2("The weekly people bill"),
      example({
        title: `${num(fleet)} trucks: you drive one, and everyone else is paid mid-range`,
        lines: [
          { say: `${num(fleet - 1)} hired drivers at ${num(miles)} miles each`, fig: fd(driverWeek) },
          ...(drawStays ? [] : [{ say: `Your own draw on your truck`, fig: fd(ownerDraw), op: "+" as const }]),
          { say: `${num(dispatchers(fleet))} dispatcher${dispatchers(fleet) === 1 ? "" : "s"}`, fig: fd(dispWeek), op: "+" },
          ...(m.enabled
            ? [
                { say: `${num(needed("ops", fleet))} operations manager${needed("ops", fleet) === 1 ? "" : "s"}`, fig: fd(opsWeek), op: "+" as const },
                { say: `${num(needed("maint", fleet))} maintenance manager${needed("maint", fleet) === 1 ? "" : "s"}`, fig: fd(maintWeek), op: "+" as const },
              ]
            : []),
          { say: `Fleet overhead`, fig: fd(ohWeek), op: "+" },
        ],
        result: { say: "Total for the week, before fuel, the trucks and insurance", fig: fd(total), op: "=" },
        note: `This is at a wage index of 1. Drivers are paid by the mile, so their part goes up and down with the work. You owe the rest every week.${drawStays ? ` Your own draw on your truck, ${fd(ownerDraw)} a week, stays with the company. It's priced into every break-even, but nobody actually gets paid it.` : ""}`,
      }),
      stack(
        [
          { label: "Hired drivers", value: driverWeek, tone: "accent" },
          ...(drawStays ? [] : [{ label: "Your draw", value: ownerDraw, tone: "plain" as const }]),
          { label: "Dispatch", value: dispWeek, tone: "sun" },
          ...(m.enabled ? [{ label: "Managers", value: opsWeek + maintWeek, tone: "warn" as const }] : []),
          { label: "Fleet overhead", value: ohWeek, tone: "bad" },
        ],
        { unit: (x) => fd(x), caption: "Where a big fleet's weekly spending on people goes." },
      ),
      p(`The fixed part (dispatch, managers and overhead) is what makes a quiet week hurt. Keep enough cash to cover it through a slow month (${link("grow-without-going-broke")}).`),

      h2("Rotating drivers home"),
      p(`Drivers can stay out ${days(f.roadDays)} before fatigue starts to build, and ${days(f.resetDays)} off at home resets it. In a big fleet you can't keep track of every driver yourself, so set a home-time order. Each truck then heads home after a set number of days out and gives its driver a rest, on its own schedule (${link("home-time-rules")}).`),
      list([
        `Trucks start out at different times, so a home-time order rotates the fleet without any help from you.`,
        `Every day a truck sits idle away from home costs you ${fd(lab.driver.perDiemFd)} in ${term("per-diem", "per diem")}. If your rotation brings trucks home empty from far away, you pay for it in miles. If it books them loads headed home, it doesn't cost you anything.`,
        `Rested drivers crash less and stay happier. Tired ones crash more, and they're not happy about it (${link("fatigue-and-home")}).`,
      ]),

      h2("Running clean at scale"),
      h3("The record gets steadier"),
      p(`With more trucks you get more inspections, and the clean ones water down the occasional bad one. Crashes are counted per truck, so one crash hurts a thirty-truck company less than a three-truck company. But your policy covers the whole company. One setting runs every truck, and every truck's points go on one record (${link("safety-record")}).`),
      h3(sd.enabled ? "Size discounts, and the clean record" : "The clean record"),
      p(`A clean record here means you're rated satisfactory, you have no alert, and there's no crash in the two years your record covers, no matter whose fault it was. ${sd.enabled ? `A fleet with more than ${num(sd.from)} trucks gets a discount: the more trucks it runs, the less it pays for fuel and new equipment. Its insurance gets cheaper too, as long as its record is clean. ` : ""}A clean company whose ${term("authority", "authority")} is at least ${num(ins.cleanYears)} years old gets another ${pct(1 - ins.cleanDiscount)} off its insurance.${m.roles ? ` A security manager can trim up to ${pct(m.security.premiumCut)} more.` : ""}`),
      ...(sd.enabled
        ? [
            table(
              ["Trucks", "Fleet discount"],
              [Math.min(cfg.company.maxTrucks, 10), Math.min(cfg.company.maxTrucks, 20), cfg.company.maxTrucks]
                .filter((n, i, a) => a.indexOf(n) === i)
                .map((n) => [num(n), pct(scaleCut(n), 1)]),
            ),
          ]
        : []),

      h2("Keeping your people"),
      p(`A big staff is a big target. Skilled drivers are the ones ${poachers} want, and an unhappy driver who's given notice can be hired away for whatever they're asking. Look over Staff every week or two. Check who's paid below market now that their skill has grown, who's tired, and who has an offer waiting (${link("hiring-and-keeping")}).`),
      p(`${link("auto-staff")} can fill empty seats while you watch the board, but it never gives anyone a raise.`),
      julia(`The hardest truck to run is the one you're not looking at. A fleet is thirty of those.`),

      inLanes({ screen: "More › Staff", control: "Dispatch section" }, [
        p(`This shows your team's span next to the trucks you run, how skilled the team is and how well it prices, and the auto-staff switch. The hiring hall above it lists dispatchers${m.enabled ? " and managers" : ""}. The fleet's record and policy are on More › Company.`),
      ]),
      h2("Common mistakes"),
      list([
        `Growing to a size that needs a manager, and only hiring the manager afterward.`,
        `Running a dispatch team at its full span. Every truck gets priced a little worse.`,
        `Letting the whole fleet's pay slip below market because each driver is "only a few cents" off.`,
        `Counting only what a new truck itself costs, and not the share of people and overhead that comes with it.`,
      ]),
      p(`Before this: ${link("grow-without-going-broke")}. Related: ${link("fleet-scale")}, ${link("managers")}, ${link("dispatchers")}.`),
    ],
  });
};
