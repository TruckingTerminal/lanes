import { ask, bars, fig, lesson, right, say, wrong } from "../../kit.js";

/** 10.7: making trucks hard marks: fittings, a manager, the yard, where trucks sleep. A future season: say and check only. */
export const DEFENCE = lesson({
  id: "defence",
  course: "backlot",
  title: "Defending your fleet",
  aim: "Name the defences against a crew, what each costs and cuts, and where each counts.",
  minutes: 4,
  wiki: "defending-your-fleet",
  steps: [
    say("Fittings and yard security come with the Back Lot, a future season. A security manager already works against today's thieves, and so does the night rule that sends a truck to a town rather than the shoulder.", { mood: "wave" }),
    say("A truck asleep at a truck stop is out of a crew's reach. Nobody picks the stop: the game ends a truck's day at a site its hours reach, else in a town or on the shoulder. A truck standing at a market when the day turns is in reach, so keep trucks working."),
    say((x) => {
      const s = x.cfg.security.items;
      const k = x.cfg.robbery.lot.cuts;
      return `Three fittings, one of each a truck, bought once: a tracker (${fig.fd(s.tracker.fd)} FD, takes off ${fig.pct(k.tracker)}), locks (${fig.fd(s.locks.fd)} FD, ${fig.pct(k.locks)}), a camera (${fig.fd(s.camera.fd)} FD, ${fig.pct(k.camera)}). The odds are tuned before the season ships.`;
    }, {
      picture: bars(
        [
          { label: "Tracker", value: (x) => x.cfg.robbery.lot.cuts.tracker, tone: "accent" },
          { label: "Locks", value: (x) => x.cfg.robbery.lot.cuts.locks, tone: "good" },
          { label: "Camera", value: (x) => x.cfg.robbery.lot.cuts.camera, tone: "plain" },
        ],
        "What each fitting takes off a crew's odds",
      ),
    }),
    say((x) => `A security manager cuts a crew's odds by up to ${fig.pct(x.cfg.labor.managers.security.theftCut)}, across up to ${x.cfg.labor.managers.security.span} trucks each. Priced for a fleet, not one truck.`),
    say("Yard security (a gate, cameras, lighting, a guard) needs a yard of your own and counts only for trucks standing at home. On the road, it's fittings and the manager. And a hirer sees none of it: your defences make the night go badly for whoever tries.", { mood: "point" }),
    ask(
      "Your yard has a gate, cameras and lighting. Which of your trucks do they protect?",
      [
        right("One standing at home when the day turns.", "Right. Yard security counts only at home. On the road it's the truck's fittings and your security manager."),
        wrong("Any truck of mine, anywhere.", "Only at home. On the road it's fittings and the manager."),
        wrong("Only the trucks with no fittings.", "No: every truck standing at home, fitted or not."),
      ],
    ),
  ],
});
