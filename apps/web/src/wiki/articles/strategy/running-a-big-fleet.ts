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
  const poachers = humansOnly ? "other people's companies (and, in a test world, the stand-ins the game runs)" : "other companies, AI and people's alike,";

  return article({
    id: "running-a-big-fleet",
    section: "strategy",
    title: "Running a big fleet",
    summary: "What changes when a company grows past a handful of trucks: the people it must hire, what they cost each week, how to rotate drivers home, and how to keep a big record clean.",
    level: "strategy",
    body: [
      p(`Running one truck is a job. Running thirty is a company. Somewhere in between, you stop being the person who books every load and become the person who hires the people who do. That's the part of LANES this article is about.`),
      fromZero(
        [
          p(`Real fleets grow layers as they grow: a dispatch desk, a safety and compliance person, a shop manager, then sales. Size brings real advantages, such as better insurance terms for a fleet with a clean history and a bench of drivers to cover a sick day, and real costs, in salaries that are owed whether the trucks earned that week or not.`),
        ],
        "From owner-operator to fleet",
      ),

      h2("Who a fleet needs, by size"),
      table(
        ["Trucks running", "Dispatchers", ...(m.enabled ? ["Operations managers", "Maintenance managers"] : []), "Fleet overhead a week"],
        sizes.map((n) => [num(n), num(dispatchers(n)), ...(m.enabled ? [num(needed("ops", n)), num(needed("maint", n))] : []), fd(overhead(n))]),
        `You dispatch ${num(ownerSpan)} trucks yourself; a middling dispatcher runs ${num(dSpan)}. A company runs at most ${num(cfg.company.maxTrucks)} trucks${cfg.token.staking.enabled ? ", and its stake tier can cap it lower" : ""}.`,
      ),
      p(`The managers are a must: past their line a fleet without them pays for it${m.enabled && cfg.token.staking.enabled ? `, and past the operations manager's line the extra trucks park if none is hired within ${days(cfg.token.staking.graceDays)}` : ""} (${link("managers")}). Fleet overhead is the office, insurance paperwork and the rest of running many trucks, billed each week by the truck: each truck past a bracket costs that bracket's rate (${link("the-weekly-bill")}).`),

      h2("The dispatch team"),
      list([
        `<b>Coverage.</b> When your team's span is short of the trucks you run, some idle trucks sit out each round. The Staff page says what share.`,
        `<b>Cost.</b> A dispatcher's weekly pay is for a full span. They're billed for the share they actually run of the trucks past your own ${num(ownerSpan)}, never less than a quarter of it, and your best dispatcher takes trucks first.`,
        ...(lad.enabled
          ? [`<b>Headroom.</b> A team works at full strength up to ${pct(lad.fullUpTo)} of its span, then slides to ${pct(lad.atFull)} of its skill at a full span. Skill softens it.`]
          : []),
        `<b>Your own hand.</b> Hand bids are never limited by the team: the loads that matter most can always be yours (${link("out-dispatch-your-dispatcher")}).`,
      ]),
      ...(lad.enabled
        ? [
            example({
              title: `A middling dispatch team, half full against full`,
              lines: [
                { say: `Span half used: working at`, fig: pct(loadFactor(lad.fullUpTo, mid)) },
                { say: `Span three-quarters used`, fig: pct(loadFactor((1 + lad.fullUpTo) / 2, mid)) },
                { say: `Span full`, fig: pct(loadFactor(1, mid)) },
              ],
              note: `Of its skill. A team at its limit misprices more and plans less far ahead, on every truck at once.`,
            }),
          ]
        : []),

      h2("The weekly people bill"),
      example({
        title: `${num(fleet)} trucks, you driving one, everyone else paid mid-range`,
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
        result: { say: "A week, before fuel, the trucks and insurance", fig: fd(total), op: "=" },
        note: `At a wage index of 1. Drivers are paid by the mile, so their part moves with the work; the rest is owed every week.${drawStays ? ` Your own draw on your truck, ${fd(ownerDraw)} a week, stays with the company: it's priced into every break-even, but nobody is paid it.` : ""}`,
      }),
      stack(
        [
          { label: "Hired drivers", value: driverWeek, tone: "accent" },
          ...(drawStays ? [] : [{ label: "Your draw", value: ownerDraw, tone: "plain" as const }]),
          { label: "Dispatch", value: dispWeek, tone: "sun" },
          ...(m.enabled ? [{ label: "Managers", value: opsWeek + maintWeek, tone: "warn" as const }] : []),
          { label: "Fleet overhead", value: ohWeek, tone: "bad" },
        ],
        { unit: (x) => fd(x), caption: "Where a big fleet's weekly people money goes." },
      ),
      p(`The fixed part (dispatch, managers, overhead) is what makes a quiet week hurt. Keep enough cash to carry it through a slow month (${link("grow-without-going-broke")}).`),

      h2("Rotating drivers home"),
      p(`Drivers can stay out ${days(f.roadDays)} before fatigue starts to build, and ${days(f.resetDays)} off at home resets it. In a fleet you can't watch every driver's clock, so set a home-time order: each truck heads home after so many days out and rests its driver, on its own clock (${link("home-time-rules")}).`),
      list([
        `Trucks start out at different times, so a home-time order rotates the fleet by itself.`,
        `Every day a truck sits idle away from home costs ${fd(lab.driver.perDiemFd)} in ${term("per-diem", "per diem")}. A rotation that brings trucks home empty from far away pays for it in miles; one that books them homeward pays nothing.`,
        `A rested fleet crashes less and stays happier. A tired one does neither (${link("fatigue-and-home")}).`,
      ]),

      h2("Running clean at scale"),
      h3("The record gets steadier"),
      p(`More trucks mean more inspections, and clean inspections dilute the occasional bad one. Crashes are counted per truck, so one crash weighs less on thirty trucks than on three. But the policy is the company's: one setting runs every truck, and every truck's points go on one record (${link("safety-record")}).`),
      h3(sd.enabled ? "Size discounts, and the clean record" : "The clean record"),
      p(`A clean record here means rated satisfactory, no alert, and no crash in the record's two years, whoever's fault it was. ${sd.enabled ? `A fleet past ${num(sd.from)} trucks buys at a discount: fuel and new equipment come cheaper the more trucks it runs, and its insurance does too while the record is clean. ` : ""}A clean company whose ${term("authority", "authority")} is at least ${num(ins.cleanYears)} years old gets a further ${pct(1 - ins.cleanDiscount)} off its insurance.${m.roles ? ` A security manager can trim up to ${pct(m.security.premiumCut)} more.` : ""}`),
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
      p(`A big staff is a big target. Skilled drivers are the ones ${poachers} want, and an unhappy one on notice can be hired away at their ask. Look over Staff every week or two: who's paid under market as their skill grows, who's tired, who has an offer waiting (${link("hiring-and-keeping")}).`),
      p(`${link("auto-staff")} can fill seats while you watch the board, but it never gives a raise.`),
      julia(`The hardest truck to run is the one you don't look at. A fleet is thirty of those.`),

      inLanes({ screen: "More › Staff", control: "Dispatch fold" }, [
        p(`Your team's span against the trucks you run, its skill and how it prices, and the auto-staff switch. The hiring hall above it lists dispatchers${m.enabled ? " and managers" : ""}. The fleet's record and policy are on More › Company.`),
      ]),
      h2("Common mistakes"),
      list([
        `Growing past a manager's line and hiring the manager afterward.`,
        `Running a dispatch team at a full span: every truck is priced a little worse.`,
        `Letting the whole fleet's people drift under market because each one is "only a few cents".`,
        `Counting only the trucks' cost of a new truck, not the share of people and overhead it brings.`,
      ]),
      p(`Before this: ${link("grow-without-going-broke")}. Related: ${link("fleet-scale")}, ${link("managers")}, ${link("dispatchers")}.`),
    ],
  });
};
