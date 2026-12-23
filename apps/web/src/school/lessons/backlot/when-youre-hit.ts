import { ask, fig, lesson, right, say, worked, wrong } from "../../kit.js";

/** 10.6: what a hit costs the victim: what's taken, claims and deductibles, the lessor's tracker. A future season: say and check only. */
export const WHEN_YOURE_HIT = lesson({
  id: "when-youre-hit",
  course: "backlot",
  title: "When you're hit",
  aim: "Say what a crew's hit takes, what the victim pays and insurance pays, and what the lessor's trucks carry.",
  minutes: 3,
  wiki: "when-youre-hit",
  steps: [
    say("Crews are a future season's, not in the game yet. But the game's own thieves can already steal a load, and the load side of a hit works much the same way. One difference: the lessor paying your deductible comes with the season. Here's the morning after.", { mood: "wave" }),
    say((x) => `A stolen load: you lose it and its pay, and pay the cargo deductible, ${fig.fd(x.cfg.safety.crash.cargoDeductibleFd)} FD or the load's value if less. Insurance pays the rest of the cargo. The truck loses ${x.cfg.theft.reportHours} hours to the police report, then rolls on empty.`),
    say((x) => `On ${fig.pct(x.cfg.robbery.rigShare)} of hits the rig itself goes too. On a truck you own, physical-damage cover pays its value less the deductible, and a loan on it is settled first. On a lessor's, nothing comes to you. Either way the driver stays on your staff.`, {
      picture: worked(
        [
          { label: "Cargo deductible", value: (x) => `${fig.fd(x.cfg.safety.crash.cargoDeductibleFd)} FD`, tone: "bad" },
          { label: "Rig deductible", value: (x) => `${fig.fd(x.cfg.assets.physicalDamage.deductibleFd)} FD`, tone: "bad" },
        ],
        { label: "Plus", value: () => "the lost pay and days", tone: "accent" },
        "The worst night's bill",
      ),
    }),
    say((x) => `New companies get no grace period, so the lessor's trucks protect themselves.${x.cfg.robbery.lot.lessorTracker ? ` Each carries the lessor's tracker, taking ${fig.pct(x.cfg.robbery.lot.cuts.tracker)} off a crew's odds.` : ""}${x.cfg.robbery.lot.lessorDeductible ? " And the lessor's policy pays the cargo deductible." : ""} On a truck you own, the deductible is yours, and the tracker is yours to fit.`, { mood: "point" }),
    ask(
      "A crew takes the load off one of the lessor's trucks. Who pays the cargo deductible?",
      [
        right("The lessor's policy.", "Right. On the lessor's trucks, its policy carries the deductible. You still lose the load's pay."),
        wrong("I do, as always.", "Not on the lessor's trucks: its policy pays it. On a truck you own, you would."),
        wrong("The crew's hirer.", "No. The hirer pays its own fee and runs its own risks; your loss is settled by insurance and you."),
      ],
    ),
  ],
});
