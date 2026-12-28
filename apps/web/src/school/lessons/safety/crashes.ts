import { ask, fig, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/** "×1.5". */
const times = (x: number): string => `×${x.toFixed(1)}`;

/** 8.3: know what a crash costs. The odds and what raises them, fault and cause, what follows, and the insurance fold. Calm. */
export const CRASHES = lesson({
  id: "crashes",
  course: "safety",
  title: "Crashes",
  aim: "Know what makes a crash likely, what makes it your fault, what one costs, and where to check your insurance.",
  minutes: 4,
  wiki: "crashes",
  steps: [
    say(
      (x) =>
        `Crashes are rare. A legal truck in good shape, with a rested driver of average skill on interstates, crashes about once every ${(1 / x.cfg.safety.crash.per1MMi).toFixed(1)} million miles. Almost everything that raises those odds is something you choose. That's the good news: you're in control of it.`,
      { mood: "idle" },
    ),
    say("Here's what changes the odds, one thing at a time. When more than one applies, they multiply.", {
      picture: worked(
        [
          { label: "Rookie to veteran", value: (x) => `${times(x.cfg.labor.driver.crash[0])} to ${times(x.cfg.labor.driver.crash[1])}`, tone: "plain" },
          { label: "A fully tired driver", value: (x) => `up to ${times(1 + x.cfg.fatigue.crashMult)}`, tone: "bad" },
          { label: "Speeding", value: (x) => times(x.cfg.safety.crash.fastMult), tone: "bad" },
          { label: "Each hour past legal", value: (x) => `+${fig.pct(x.cfg.safety.crash.fatiguePerOverHour)}`, tone: "bad" },
          { label: "Each defect on the truck", value: (x) => `+${fig.pct(x.cfg.safety.maintenance.crashPerDefect)}`, tone: "bad" },
        ],
        undefined,
        "Crash odds, compared to a typical legal truck",
      ),
    }),
    say((x) => {
      const k = x.cfg.safety.crash;
      return `What matters most for the bill is fault. A crash is your driver's fault ${fig.pct(k.atFault)} of the time. If hours past the limit, speeding or a defect was behind it, that goes to ${fig.pct(k.atFaultWithViolation)}. Driving past the limit and speeding also make a crash deadlier when it happens.`;
    }),
    say((x) => {
      const k = x.cfg.safety.crash;
      return `After a crash, you lose any cargo aboard and pay its deductible, and the truck spends days in the shop. If you're at fault, the other side is paid: your insurer covers up to ${fig.fd(k.insuranceLimitFd)} FD, you pay the ${fig.fd(k.deductibleFd)} FD deductible, and your premium rises for a while. If a violation was behind it, a jury awards much more.`;
    }),
    show("company.fold.insurance", "This is your insurance, in Company: what it costs per week, when it renews, and what sets the price, starting with your record. An at-fault crash adds a surcharge that fades month by month. The truck you lease at the start is covered by the lessor's policy, and this section says so.", {
      open: go.to("company.fold.insurance"),
      notHere: "This would be the Insurance section on Company, under More. Company opens once you've booked your first load or placed your first bid. Until then, the lessor's policy covers you.",
      mood: "point",
    }),
    ask("Which of these makes a crash both more likely and more likely to be your fault?", [
      right("Running a truck with a known defect.", "Right. A defect raises the odds, and if there's a crash, it's far more likely to be your fault. Fixing the defect costs less than a crash."),
      wrong("A long run on interstates.", "Interstates are the safer roads. The odds depend on the driver, how rested they are, the speed and the truck's condition."),
      wrong("A rookie driver who's rested and legal.", "A rookie does raise the odds. But fault depends on hours, speed and defects, and a rested rookie who drives legally has none of those problems."),
    ]),
    say("Rested drivers, sound trucks and the legal limit. Each one keeps the odds low, and keeps a bad day from turning into a ruinous one.", { mood: "idle" }),
  ],
});
