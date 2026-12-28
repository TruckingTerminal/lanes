import { ask, bars, fig, lesson, right, say, wrong } from "../../kit.js";

/** 10.7: making trucks hard marks: fittings, a manager, the yard, where trucks sleep. A future season: say and check only. */
export const DEFENCE = lesson({
  id: "defence",
  course: "backlot",
  title: "Defending your fleet",
  aim: "Name the defenses against a crew, what each one costs, how much it cuts the odds, and where it works.",
  minutes: 4,
  wiki: "defending-your-fleet",
  steps: [
    say("Fittings (anti-theft gear for a truck) and yard security arrive with the Back Lot, which is a future season. Two things already help against today's thieves: a security manager, and the night rule that sends your truck to a town instead of the shoulder.", { mood: "wave" }),
    say("A crew can't reach a truck asleep at a truck stop. You don't pick the stop. When a driver's day ends, the game parks the truck at a site it can reach, or else in a town or on the shoulder. A crew can reach a truck sitting at a market when the day turns over, so keep trucks working."),
    say((x) => {
      const s = x.cfg.security.items;
      const k = x.cfg.robbery.lot.cuts;
      return `There are three fittings, and each truck can have one of each. You buy them once. A tracker costs ${fig.fd(s.tracker.fd)} FD and takes ${fig.pct(k.tracker)} off a crew's odds. Locks cost ${fig.fd(s.locks.fd)} FD and take off ${fig.pct(k.locks)}. A camera costs ${fig.fd(s.camera.fd)} FD and takes off ${fig.pct(k.camera)}. These odds may change before the season ships.`;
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
    say((x) => `Each security manager covers up to ${x.cfg.labor.managers.security.span} trucks and cuts a crew's odds by up to ${fig.pct(x.cfg.labor.managers.security.theftCut)}. The cost makes sense for a fleet, not for a single truck.`),
    say("Yard security means a gate, cameras, lighting and a guard. You need a yard of your own for it, and it only protects trucks parked at home. On the road, you rely on fittings and your security manager. A hirer can't see any of this. Whoever tries you finds out the hard way.", { mood: "point" }),
    ask(
      "Your yard has a gate, cameras and lighting. Which of your trucks do they protect?",
      [
        right("Any truck that's parked at home when the day turns over.", "Right. Yard security only works at home. On the road, you rely on the truck's fittings and your security manager."),
        wrong("Any of my trucks, anywhere.", "Only the ones at home. On the road, you rely on fittings and the manager."),
        wrong("Only the trucks with no fittings.", "No, it protects every truck parked at home, with or without fittings."),
      ],
    ),
  ],
});
