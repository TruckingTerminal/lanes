import { ask, bars, fig, lesson, right, say, wrong } from "../../kit.js";

/** 10.3: when and where a crew strikes; the odds; a miss and a catch. A future season: say and check only. */
export const THE_NIGHT = lesson({
  id: "the-night",
  course: "backlot",
  title: "The night of a strike",
  aim: "Say when a hired crew can reach a truck, what moves its odds, and how crews get caught.",
  minutes: 4,
  wiki: "the-night-of-a-strike",
  steps: [
    say((x) => `A future season's rules, not in the game yet. A crew waits up to ${x.cfg.robbery.windowDays} days for its truck to come within reach, then makes one try. The truck's day sets the night, not the crew.`, { mood: "wave" }),
    say("In reach: a night at a rest area, in town or on the shoulder; a night waiting at a closed dock; standing at a market when the day turns. Out of reach: a night at a truck stop. If the truck is never in reach, the crew gives up."),
    say("Nobody picks the stop. When a truck's hours run out, the game stops it at a rest area or truck stop with room that its hours reach; with none, it sleeps in a nearby town if its company's night rule says so, else on the shoulder."),
    say((x) => `A bare truck faces odds of up to ${fig.pct(x.cfg.robbery.lot.baseOdds)}. Each fitting takes its own share off, a security manager cuts the odds too, and a less skilled crew does worse.`, {
      picture: bars(
        [
          { label: "Bare", value: (x) => x.cfg.robbery.lot.baseOdds, tone: "bad" },
          { label: "Tracker", value: (x) => x.cfg.robbery.lot.baseOdds * (1 - x.cfg.robbery.lot.cuts.tracker), tone: "plain" },
          { label: "Locks", value: (x) => x.cfg.robbery.lot.baseOdds * (1 - x.cfg.robbery.lot.cuts.locks), tone: "plain" },
          { label: "Camera", value: (x) => x.cfg.robbery.lot.baseOdds * (1 - x.cfg.robbery.lot.cuts.camera), tone: "plain" },
        ],
        "A top crew's odds, the night it's in reach, one fitting at a time",
      ),
    }),
    say((x) => {
      const L = x.cfg.robbery.lot;
      // The most a crew is caught: the least skilled crew's odds (robbery.ts lotStrike), to a tenth of a per cent.
      const most = (odds: number) => `${(odds * (1 - 0.5 * L.crews.skill[0]) * 100).toFixed(1).replace(/\.0$/, "")}%`;
      return `A hit takes the truck's cargo, or the truck itself for the chop shop (${fig.pct(x.cfg.robbery.rigShare)} of hits), and sometimes both. Hit or miss, the crew may be caught: after a miss up to ${most(L.catchOnMiss)}, after a hit up to ${most(L.catchOnHit)}, less for a skilled crew.`;
    }),
    say("A caught crew keeps quiet as often as its discretion says. If it talks, its hirer's heat jumps, more than for any hire, and Channel 19 hears the hirer's name.", { mood: "point" }),
    ask(
      "Your truck has a crew on it, though you don't know it. Where would it be out of the crew's reach tonight?",
      [
        right("Asleep at a truck stop.", "Yes. A crew won't try a truck asleep at a truck stop."),
        wrong("Standing at a market overnight.", "That's in reach: when the day turns, the crew can go for it there."),
        wrong("In a town for the night.", "Better than the shoulder against today's thieves, but a crew can still reach it."),
      ],
    ),
  ],
});
