import type { EconomyConfig } from "@lanes/config";
import { article, bars, days, example, h2, h3, hours, julia, link, list, num, p, pct, table, term, timeline } from "../../kit.js";

/**
 * B3, the night of a strike: when and where a crew can reach a truck, its odds, what a hit takes, and how crews are
 * caught (pack W7). A future season: `robbery.lot` (backlot.ts lotOdds, dailyBackLot; robbery.ts crewStrike, lotStrike,
 * dailyRobbery; sites.ts planNight, parkForTheNight; trips.ts dockWaitTheft). Figures from the config. Each fitting's
 * effect is given on its own, never added to another's.
 */
export default (cfg: EconomyConfig) => {
  const r = cfg.robbery;
  const L = r.lot;
  const sec = cfg.labor.managers.security;
  const skillMult = (skill: number) => 1 - L.skillSpan * (1 - skill);
  const odds = (cut: number, skill = 1, mgr = 1) => Math.min(L.maxOdds, L.baseOdds * Math.max(0, 1 - cut) * skillMult(skill) * mgr);
  const k = L.cuts;
  const mid = (L.crews.skill[0] + L.crews.skill[1]) / 2;
  const midDisc = (L.crews.discretion[0] + L.crews.discretion[1]) / 2;
  const catchMiss = (skill: number) => L.catchOnMiss * (1 - 0.5 * skill);
  const catchHit = (skill: number) => L.catchOnHit * (1 - 0.5 * skill);
  const lessorRig = odds(L.lessorTracker ? k.tracker : 0, mid);
  const rows = [
    { label: "Bare truck", value: odds(0, mid), tone: "bad" as const },
    { label: L.lessorTracker ? "Tracker (every lessor's rig)" : "Tracker", value: odds(k.tracker, mid), tone: "plain" as const },
    { label: "Locks", value: odds(k.locks, mid), tone: "plain" as const },
    { label: "Camera", value: odds(k.camera, mid), tone: "plain" as const },
    { label: "Bare truck with a full-strength security manager", value: odds(0, mid, 1 - sec.theftCut), tone: "plain" as const },
    { label: "At a truck stop", value: 0, tone: "good" as const },
  ];
  return article({
    id: "the-night-of-a-strike",
    section: "back-lot",
    title: "The night of a strike",
    summary: "When and where a hired crew will be able to reach a truck, the odds on its one try, what it takes if it succeeds, and how crews get caught.",
    level: "game",
    future: true,
    body: [
      p(`A crew doesn't pick the night. The truck's day does. Once you hire a crew, it waits for the first time the truck is within reach and makes one try. It hits or it misses, and that's that. This page covers that night from both sides of the fence.`),
      p(`<b>Today:</b> the game's own cargo thieves already work at night, and ${link("cargo-theft-today")} covers them. Hired crews come with a future season and aren't in the game yet. Every figure here may change before they arrive.`),

      h2("When a truck is in reach"),
      p(`A crew has ${days(r.windowDays)} from the day it's hired. Here's when the truck is within its reach during that time:`),
      table(
        ["Where the truck is", "In reach?", "What's in the crew's way"],
        [
          ["Asleep at a truck stop on the road", "No", "The lot, the lights and the people around. A crew won't try."],
          ["Asleep at a rest area, in town, or on the shoulder", "Yes", "The fittings on the truck and its company's security manager."],
          ...(cfg.theft.dockWaits ? [["Waiting overnight at a closed dock with its load", "Yes", "The same things. It's out in the open by the gate."]] : []),
          ["Sitting at its home market at midnight", "Yes", "The fittings, the security manager, and the yard's security if the company has a yard."],
          ["Sitting at any other market at midnight", "Yes", "The fittings and the security manager. It's out in the open."],
        ],
      ),
      p(`"Sitting" means the truck is idle or parked, not rolling and not in the shop. The crew goes for it the first time any of these comes up. If the truck is never within reach during those ${days(r.windowDays)}, the crew gives up and the fee is gone.`),
      p(`You don't get to pick a truck stop for the night. When the driver is about to run out of driving hours, the game stops the truck at a rest area or truck stop it can still reach, as long as there's room. If it can't reach one, it sleeps in a nearby town if its company's night rule says so, or on the shoulder if it doesn't. ${link("defending-your-fleet")} explains what a company can control.`),
      timeline(
        [
          { at: 0, label: "Hired, fee paid" },
          { at: 2, label: "Truck sleeps at a truck stop: safe", tone: "good" },
          { at: 3, label: "Truck sleeps at a rest area: the strike", tone: "bad" },
          { at: r.windowDays, label: "If it was never within reach: the crew gives up", tone: "warn" },
        ],
        { from: 0, to: r.windowDays, unit: (d) => `Day ${d}`, caption: "One crew's week. Where the truck ends each day decides when the crew gets its chance." },
      ),
      julia(`Trucks asleep at truck stops are boring to rob. Crews know it, so they don't bother.`),
      h3("One truck's week, night by night"),
      p(`Say somebody puts a crew on a truck that's hauling produce out of the valley in a reefer (a refrigerated trailer). Here's how the truck's week decides when the crew gets its chance:`),
      table(
        ["Day", "Where the truck spends the night", "In reach?"],
        [
          ["1", "It loads and drives, and its hours run out near a truck stop", "No"],
          ["2", "It delivers, then its hours run out near a rest area on the way back", "Yes. The crew tries tonight"],
          ["3 onward", "It doesn't matter what it does. The crew has had its one try", "Done"],
        ],
      ),
      p(`If the same truck had been sitting at its home market over a weekend instead, the crew would have had its chance at the first midnight. Only the truck's fittings, its company's security manager and the yard's security (if there is any) would have been in the way.`),
      h3("Why one try"),
      p(`A crew gets one try per hire. That keeps the cost of a hire honest. You're paying for a chance, not a guarantee, and if the crew misses, it can't try again for free the next night. A second try means a second hire, with a second fee and a second helping of heat.`),

      h2("The odds"),
      p(`On the night it's within reach, a truck with no protection is an easy target. A top crew's odds against it are ${pct(L.baseOdds)}. Each defense lowers those odds by its own percentage.`),
      list([
        `<b>Fittings.</b> A ${term("tracker")} lowers the odds by ${pct(k.tracker)}, locks by ${pct(k.locks)}, and a camera by ${pct(k.camera)}.${L.lessorTracker ? " Every truck leased from the lessor carries the lessor's tracker, whether you add one or not." : ""}`,
        `<b>The yard.</b> When the truck is sitting at home and its company has a yard, the gate, cameras, lights and guard each lower the odds by their own percentage too. ${link("defending-your-fleet")} lists them.`,
        `<b>A security manager.</b> At full strength, one lowers the odds by up to ${pct(sec.theftCut)}.`,
        `<b>The crew's skill.</b> A crew at the bottom of the board's range has odds ${pct(L.skillSpan * (1 - L.crews.skill[0]))} lower than a crew at the top.`,
      ]),
      p(`Whoever hires the crew can't see any of this. The crew finds out that night.`),
      bars(
        rows.map((x) => ({ label: x.label, value: x.value, tone: x.tone, text: pct(x.value) })),
        { max: L.baseOdds, caption: `A mid-board crew (skill ${num(mid, 2)}) against one truck on the night it's within reach, with one defense at a time.` },
      ),
      example({
        title: "A mid-board crew goes after a leased truck at a rest area",
        lines: [
          { say: `A bare truck's odds`, fig: pct(L.baseOdds) },
          { say: L.lessorTracker ? `The lessor's tracker lowers them by ${pct(k.tracker)}` : `No fittings`, fig: pct(L.lessorTracker ? 1 - k.tracker : 1, 0), op: "×" },
          { say: `The crew's skill is ${num(mid, 2)}`, fig: pct(skillMult(mid)), op: "×" },
        ],
        result: { say: "The odds of a hit tonight", fig: pct(lessorRig), op: "=" },
        note: `If the same truck slept at a truck stop that night, the crew wouldn't even try.`,
      }),

      h2("What a hit takes"),
      p(`When a crew hits, it takes the truck's cargo, or the truck itself for the ${term("chop-shop")}, and sometimes both.`),
      list([
        `<b>The cargo,</b> if the truck is carrying a load. The load is gone. Insurance covers what it was worth, minus a deductible (${link("when-youre-hit")} explains who pays that).`,
        `<b>The rig itself,</b> in ${pct(r.rigShare)} of hits, whether the truck is loaded or empty. The truck goes to the chop shop and gets written off, along with its trailer if the victim owns the one that's hooked up. A rented trailer goes back to the rental company.`,
      ]),

      h2("Getting caught"),
      p(`Every time a crew tries, there's a chance it gets caught, whether it hits or misses. A miss makes more noise, so the odds are higher.`),
      table(
        ["", "A top crew (skill " + num(L.crews.skill[1], 2) + ")", "A bottom crew (skill " + num(L.crews.skill[0], 2) + ")"],
        [
          ["Caught after a miss", pct(catchMiss(L.crews.skill[1]), 1), pct(catchMiss(L.crews.skill[0]), 1)],
          ["Caught after a hit", pct(catchHit(L.crews.skill[1]), 1), pct(catchHit(L.crews.skill[0]), 1)],
        ],
      ),
      h3("And then it may talk"),
      p(`How often a caught crew keeps quiet depends on its ${term("discretion")}. A crew with a discretion of ${num(midDisc, 2)} talks ${pct(1 - midDisc)} of the time. When it talks, two things happen. The hirer's ${term("heat")} jumps by much more than any hire adds, and ${term("channel-19", "Channel 19")} hears who the crew was working for. When it doesn't talk, Channel 19 still hears that a crew was arrested going after that truck, but it doesn't get the hirer's name.`),
      julia(`A crew that talks costs you more than heat. Now everyone on the road knows your name, including the company you went after.`, "concerned"),

      h2("What each side hears"),
      table(
        ["", "The hirer", "The truck's owner", "Channel 19"],
        [
          ["A hit", "What the crew brought in", "Its truck was robbed, and whether the load, the rig or both are gone", "A crew hit that company's truck, and where. It doesn't name the hirer"],
          ["A miss", "The crew came up empty", "Nothing", "Nothing, unless the crew was caught"],
          ["Caught, kept quiet", "Nothing directly", "Nothing directly", "A crew was arrested going after that truck"],
          ["Caught, talked", "Nothing directly, but its heat goes up", "Nothing directly, but it can read about it on Channel 19", "The same news, plus who the crew worked for"],
          ["Gave up", "The crew gave up", "Nothing", "Nothing"],
          ["The hirer stops operating", "Its crews are off the job and the fees are gone", "The crew on its truck is off the job", "That crew is off the job. It names the hirer and the target"],
        ],
      ),
      p(`If a crew steals the load but leaves the rig, the truck spends ${hours(cfg.theft.reportHours)} on the police report and then rolls on empty.`),

      h2("What it means for your decisions"),
      list([
        `<b>If you're running a fleet,</b> where your trucks end the day matters more than anything else. On the road, a truck asleep at a truck stop is out of reach. A truck left sitting at a market is within reach at midnight, at home or away. ${link("defending-your-fleet")} explains what you can control.`,
        `<b>If you're hiring,</b> you don't choose the night, you can't see the defenses, and a miss makes more noise than a hit. The odds you hope for and the odds you get are two different things.`,
      ]),
      p(`Before this: ${link("hiring-a-crew")}. Next: ${link("the-fence-and-the-chop-shop")}.`),
    ],
  });
};
