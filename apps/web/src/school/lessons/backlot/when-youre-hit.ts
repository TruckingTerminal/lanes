import { ask, fig, lesson, right, say, worked, wrong } from "../../kit.js";

/** 10.6: what a hit costs the victim: what's taken, claims and deductibles, the lessor's tracker. A future season: say and check only. */
export const WHEN_YOURE_HIT = lesson({
  id: "when-youre-hit",
  course: "backlot",
  title: "When you're hit",
  aim: "Know what a crew's hit takes, what you pay and what insurance pays, and what protects the lessor's trucks.",
  minutes: 3,
  wiki: "when-youre-hit",
  steps: [
    say("Hired crews come in a future season, so they aren't in the game yet. But the game's own thieves can already steal a load, and that part works much the same way. One difference: the lessor (the company you lease from) won't pay your deductible until the season arrives. Here's the morning after.", { mood: "wave" }),
    say((x) => `When a load is stolen, you lose its pay, and you owe the cargo deductible. That's ${fig.fd(x.cfg.safety.crash.cargoDeductibleFd)} FD, or the load's value if that's less. Insurance pays for the rest of the cargo. The truck loses ${x.cfg.theft.reportHours} hours to the police report, then rolls on empty.`),
    say((x) => `On ${fig.pct(x.cfg.robbery.rigShare)} of hits, the rig goes too. If you own the truck, your physical-damage coverage pays its value minus the deductible, and any loan on it gets paid off first. If it's the lessor's truck, you don't get anything for it. Either way, the driver stays on your staff.`, {
      picture: worked(
        [
          { label: "Cargo deductible", value: (x) => `${fig.fd(x.cfg.safety.crash.cargoDeductibleFd)} FD`, tone: "bad" },
          { label: "Rig deductible", value: (x) => `${fig.fd(x.cfg.assets.physicalDamage.deductibleFd)} FD`, tone: "bad" },
        ],
        { label: "Plus", value: () => "the lost pay and days", tone: "accent" },
        "The worst night's bill",
      ),
    }),
    say((x) => `New companies don't get a grace period, so the lessor's trucks come with their own protection.${x.cfg.robbery.lot.lessorTracker ? ` Each one carries a tracker, which takes ${fig.pct(x.cfg.robbery.lot.cuts.tracker)} off a crew's odds.` : ""}${x.cfg.robbery.lot.lessorDeductible ? " And the lessor's policy pays the cargo deductible." : ""} On a truck you own, you pay the deductible, and a tracker is up to you.`, { mood: "point" }),
    ask(
      "A crew steals the load off one of the lessor's trucks. Who pays the cargo deductible?",
      [
        right("The lessor's policy.", "Right. On the lessor's trucks, its policy covers the deductible. You still lose the load's pay."),
        wrong("I do, as always.", "Not on the lessor's trucks. Its policy pays. On a truck you own, you would."),
        wrong("The crew's hirer.", "No. The hirer pays its own fee and takes its own risks. Your loss is settled between you and the insurance."),
      ],
    ),
  ],
});
