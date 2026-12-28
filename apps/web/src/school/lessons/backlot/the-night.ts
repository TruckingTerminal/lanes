import { ask, bars, fig, lesson, right, say, wrong } from "../../kit.js";

/** 10.3: when and where a crew strikes; the odds; a miss and a catch. A future season: say and check only. */
export const THE_NIGHT = lesson({
  id: "the-night",
  course: "backlot",
  title: "The night of a strike",
  aim: "Know when a hired crew can reach a truck, what changes its odds, and how crews get caught.",
  minutes: 4,
  wiki: "the-night-of-a-strike",
  steps: [
    say((x) => `These are a future season's rules, so none of this is in the game yet. A crew waits up to ${x.cfg.robbery.windowDays} days for its truck to come within reach, and then it gets one try. The truck's schedule decides which night that is, not the crew.`, { mood: "wave" }),
    say("A crew can reach a truck that spends the night at a rest area, in a town, on the shoulder or waiting at a closed dock. It can also reach one sitting at a market when the day turns over. It can't reach one at a truck stop. If the truck never comes within reach, the crew gives up."),
    say("You don't pick where a truck stops. When its hours run out, the game parks it at a rest area or truck stop that's close enough and has room. If there isn't one, it sleeps in a nearby town if your night rule says so. Otherwise, it sleeps on the shoulder."),
    say((x) => `With no fittings, a truck's chance of being hit is as high as ${fig.pct(x.cfg.robbery.lot.baseOdds)}. Each fitting takes its own share off that. A security manager cuts the odds too, and a less skilled crew does worse.`, {
      picture: bars(
        [
          { label: "Bare", value: (x) => x.cfg.robbery.lot.baseOdds, tone: "bad" },
          { label: "Tracker", value: (x) => x.cfg.robbery.lot.baseOdds * (1 - x.cfg.robbery.lot.cuts.tracker), tone: "plain" },
          { label: "Locks", value: (x) => x.cfg.robbery.lot.baseOdds * (1 - x.cfg.robbery.lot.cuts.locks), tone: "plain" },
          { label: "Camera", value: (x) => x.cfg.robbery.lot.baseOdds * (1 - x.cfg.robbery.lot.cuts.camera), tone: "plain" },
        ],
        "A top crew's odds on a truck in reach, with one fitting at a time",
      ),
    }),
    say((x) => {
      const L = x.cfg.robbery.lot;
      // The most a crew is caught: the least skilled crew's odds (robbery.ts lotStrike), to a tenth of a per cent.
      const most = (odds: number) => `${(odds * (1 - 0.5 * L.crews.skill[0]) * 100).toFixed(1).replace(/\.0$/, "")}%`;
      return `A hit takes the truck's cargo, or the truck itself for the chop shop (${fig.pct(x.cfg.robbery.rigShare)} of hits), and sometimes both. The crew can get caught either way. The odds of that are up to ${most(L.catchOnMiss)} after a miss and up to ${most(L.catchOnHit)} after a hit, and they're lower for a skilled crew.`;
    }),
    say("Discretion tells you how often a caught crew keeps quiet. If it talks, its hirer's heat goes up more than it does for hiring a crew, and Channel 19 hears the hirer's name.", { mood: "point" }),
    ask(
      "There's a crew after your truck, though you don't know it. Where would the truck be out of its reach tonight?",
      [
        right("Asleep at a truck stop.", "Yes. A crew won't try a truck that's asleep at a truck stop."),
        wrong("Sitting at a market overnight.", "That's within reach. When the day turns over, the crew can go for it there."),
        wrong("In a town for the night.", "A town is safer than the shoulder against today's thieves, but a crew can still reach it."),
      ],
    ),
  ],
});
