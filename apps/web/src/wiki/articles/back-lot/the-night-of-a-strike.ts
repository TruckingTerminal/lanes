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
    { label: "Bare truck, a full-strength security manager", value: odds(0, mid, 1 - sec.theftCut), tone: "plain" as const },
    { label: "At a truck stop", value: 0, tone: "good" as const },
  ];
  return article({
    id: "the-night-of-a-strike",
    section: "back-lot",
    title: "The night of a strike",
    summary: "When and where a hired crew will be able to reach a truck, the odds of its one try, what a hit takes, and how crews get caught.",
    level: "game",
    future: true,
    body: [
      p(`A crew doesn't pick the night. The truck's day does. Once a crew is hired it waits for the first time its truck is within reach, makes one try, and that's that: a hit, or a miss. This page is about that night, from both sides of the fence.`),
      p(`<b>Today:</b> the game's own cargo thieves already work the night, and ${link("cargo-theft-today")} covers them. Hired crews are a future season's, not in the game yet, and every figure here may change before they arrive.`),

      h2("When a truck is in reach"),
      p(`A crew has ${days(r.windowDays)} from the hire. In that time a truck is in reach on any of these:`),
      table(
        ["Where the truck is", "In reach?", "What stands in the crew's way"],
        [
          ["Asleep at a truck stop on the road", "No", "The stop's lot, its lights and its people. A crew won't try."],
          ["Asleep at a rest area, in town, or on the shoulder", "Yes", "The truck's own fittings and its company's security manager."],
          ...(cfg.theft.dockWaits ? [["Waiting out a night at a closed dock with its load", "Yes", "The same: it's out in the open by the gate."]] : []),
          ["Standing at its home market when the day turns", "Yes", "Fittings, the security manager, and the yard's security if the company has a yard."],
          ["Standing at any other market when the day turns", "Yes", "Fittings and the security manager. It's in the open."],
        ],
      ),
      p(`"Standing" means idle or parked: not rolling, not in the shop. The first time any of these comes up, the crew goes for it. If the truck is never in reach in ${days(r.windowDays)}, the crew gives up and its fee is spent.`),
      p(`Nobody picks a truck stop for the night. When a truck's driving hours run out, the game stops it at a rest area or a truck stop with room that its hours reach; with none in reach, it sleeps in a nearby town if its company's night rule says so, or else on the shoulder. ${link("defending-your-fleet")} has what a company controls around that.`),
      timeline(
        [
          { at: 0, label: "Hired, fee paid" },
          { at: 2, label: "Truck sleeps at a truck stop: safe", tone: "good" },
          { at: 3, label: "Truck sleeps at a rest area: the strike", tone: "bad" },
          { at: r.windowDays, label: "If it never came in reach: the crew gives up", tone: "warn" },
        ],
        { from: 0, to: r.windowDays, unit: (d) => `Day ${d}`, caption: "One crew's week. Where the truck's days end sets the night." },
      ),
      julia(`Trucks asleep at truck stops are boring to rob. Crews know it, and don't bother.`),
      h3("One truck's week, night by night"),
      p(`Say a crew goes on a reefer running produce out of the valley. Here's how its week decides the crew's chance:`),
      table(
        ["Day", "Where the truck spends the night, or stands", "In reach?"],
        [
          ["1", "Loads, drives, and its hours run out near a truck stop", "No"],
          ["2", "Delivers, then its hours run out near a rest area on the way back", "Yes: the crew tries tonight"],
          ["3 onward", "Whatever it does, the crew has had its one try", "Done"],
        ],
      ),
      p(`If the same truck had stood at its home market over a weekend instead, the first turn of the day would have been the crew's chance, with only its fittings, its company's security manager and the yard's security, if any, in the way.`),
      h3("Why one try"),
      p(`A crew gets one attempt per hire. It keeps the cost of a hire honest: you pay for a chance, not for a guarantee, and a miss can't be retried for free the next night. A second try is a second hire, with a second fee and a second helping of heat.`),

      h2("The odds"),
      p(`The night it's in reach, a bare truck is an easy mark: a skilled crew's odds against it are ${pct(L.baseOdds)}. Each defence takes its own share off.`),
      list([
        `<b>Fittings.</b> A ${term("tracker")} takes off ${pct(k.tracker)}, locks ${pct(k.locks)}, a camera ${pct(k.camera)}.${L.lessorTracker ? " Every truck the lessor leases out carries the lessor's tracker, fitted or not." : ""}`,
        `<b>The yard,</b> when the truck is standing at home and its company has a yard: the gate, cameras, lights and guard each take off their own share. ${link("defending-your-fleet")} lists them.`,
        `<b>A security manager</b> cuts the odds by up to ${pct(sec.theftCut)} at full strength.`,
        `<b>The crew's skill.</b> A crew at the bottom of the board's range has odds ${pct(L.skillSpan * (1 - L.crews.skill[0]))} lower than one at the top.`,
      ]),
      p(`None of this is visible to the hirer: the crew finds out on the night.`),
      bars(
        rows.map((x) => ({ label: x.label, value: x.value, tone: x.tone, text: pct(x.value) })),
        { max: L.baseOdds, caption: `A mid-board crew (skill ${num(mid, 2)}) against one truck, the night it's in reach, one defence at a time.` },
      ),
      example({
        title: "A mid-board crew and a lessor's rig at a rest area",
        lines: [
          { say: `A bare truck's odds`, fig: pct(L.baseOdds) },
          { say: L.lessorTracker ? `The lessor's tracker takes off ${pct(k.tracker)}` : `No fittings`, fig: pct(L.lessorTracker ? 1 - k.tracker : 1, 0), op: "×" },
          { say: `The crew's skill, ${num(mid, 2)}`, fig: pct(skillMult(mid)), op: "×" },
        ],
        result: { say: "The odds of a hit tonight", fig: pct(lessorRig), op: "=" },
        note: `The same truck asleep at a truck stop that night: no try at all.`,
      }),

      h2("What a hit takes"),
      p(`A hit takes the truck's cargo, or the truck itself for the ${term("chop-shop")}, and sometimes both.`),
      list([
        `<b>The cargo,</b> if the truck is carrying a load. It's gone; its owner's insurance and the victim's deductible sort out the rest (${link("when-youre-hit")}).`,
        `<b>The rig itself,</b> on ${pct(r.rigShare)} of hits, loaded or empty. It goes to the chop shop, with a trailer of the victim's own if one is hooked to it, and is written off. A rented trailer goes back to the rental company.`,
      ]),

      h2("Getting caught"),
      p(`Every try carries a chance the crew is caught, hit or miss. A miss is noisier.`),
      table(
        ["", "A top crew (skill " + num(L.crews.skill[1], 2) + ")", "A bottom crew (skill " + num(L.crews.skill[0], 2) + ")"],
        [
          ["Caught after a miss", pct(catchMiss(L.crews.skill[1]), 1), pct(catchMiss(L.crews.skill[0]), 1)],
          ["Caught after a hit", pct(catchHit(L.crews.skill[1]), 1), pct(catchHit(L.crews.skill[0]), 1)],
        ],
      ),
      h3("And then it may talk"),
      p(`A caught crew keeps quiet as often as its ${term("discretion")} says. A crew at ${num(midDisc, 2)} talks ${pct(1 - midDisc)} of the time. When it talks, two things happen: the hirer's ${term("heat")} jumps, by far more than any hire adds, and ${term("channel-19", "Channel 19")} hears who the crew was working for. When it doesn't, Channel 19 still hears that a crew was pinched going for that truck, with no name.`),
      julia(`A crew that talks doesn't only cost you heat. Everyone on the road now knows your name, including the company you went after.`, "concerned"),

      h2("What each side hears"),
      table(
        ["", "The hirer", "The truck's owner", "Channel 19"],
        [
          ["A hit", "What the crew fetched", "Its truck was hit: the load stolen, the rig too if taken", "A crew hit that company's truck, near where; no hirer's name"],
          ["A miss", "The crew came up empty", "Nothing", "Nothing, unless the crew was caught"],
          ["Caught, kept quiet", "Nothing directly", "Nothing directly", "A crew was pinched going for that truck"],
          ["Caught, talked", "Nothing directly; its heat rises", "Can read it on Channel 19", "The same, and who the crew worked for"],
          ["Gave up", "The crew gave up", "Nothing", "Nothing"],
          ["The hirer stops operating", "Its crews are off the job; the fees are spent", "The crew on its truck is off the job", "That crew is off the job, with the hirer's and the target's names"],
        ],
      ),
      p(`When a load is stolen and the rig stays, the truck loses ${hours(cfg.theft.reportHours)} to the police report and rolls on empty.`),

      h2("What it means for your decisions"),
      list([
        `<b>As a fleet:</b> where your trucks' days end matters more than anything else. A truck asleep at a truck stop is out of reach on the road; a truck left standing at a market is in reach when the day turns, at home or away. ${link("defending-your-fleet")} has what you control.`,
        `<b>As a hirer:</b> you don't choose the night, you can't see the defences, and a miss is louder than a hit. The odds you hope for and the odds you get are different things.`,
      ]),
      p(`Before this: ${link("hiring-a-crew")}. Next: ${link("the-fence-and-the-chop-shop")}.`),
    ],
  });
};
