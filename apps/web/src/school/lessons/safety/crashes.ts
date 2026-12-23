import { ask, fig, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/** "×1.5". */
const times = (x: number): string => `×${x.toFixed(1)}`;

/** 8.3: know what a crash costs. The odds and what raises them, fault and cause, what follows, and the insurance fold. Calm. */
export const CRASHES = lesson({
  id: "crashes",
  course: "safety",
  title: "Crashes",
  aim: "Know what makes a crash likely and your fault, what one costs, and where your insurance stands.",
  minutes: 4,
  wiki: "crashes",
  steps: [
    say(
      (x) =>
        `Crashes are rare. A legal truck in good order, with a middling, rested driver on interstates, crashes about once every ${(1 / x.cfg.safety.crash.per1MMi).toFixed(1)} million miles. Almost everything that raises those odds is something you choose. That's the useful part: you have the levers.`,
      { mood: "idle" },
    ),
    say("What moves the odds, one thing at a time. Together they multiply.", {
      picture: worked(
        [
          { label: "Rookie to veteran", value: (x) => `${times(x.cfg.labor.driver.crash[0])} to ${times(x.cfg.labor.driver.crash[1])}`, tone: "plain" },
          { label: "A fully tired driver", value: (x) => `up to ${times(1 + x.cfg.fatigue.crashMult)}`, tone: "bad" },
          { label: "Speeding", value: (x) => times(x.cfg.safety.crash.fastMult), tone: "bad" },
          { label: "Each hour past legal", value: (x) => `+${fig.pct(x.cfg.safety.crash.fatiguePerOverHour)}`, tone: "bad" },
          { label: "Each defect on the truck", value: (x) => `+${fig.pct(x.cfg.safety.maintenance.crashPerDefect)}`, tone: "bad" },
        ],
        undefined,
        "Crash odds against a typical legal truck",
      ),
    }),
    say((x) => {
      const k = x.cfg.safety.crash;
      return `Fault matters most for the bill. A crash is your driver's fault ${fig.pct(k.atFault)} of the time. With hours past the limit, speeding or a defect behind it, ${fig.pct(k.atFaultWithViolation)}. Hours past the limit and speed also make a crash deadlier when it happens.`;
    }),
    say((x) => {
      const k = x.cfg.safety.crash;
      return `What follows: the cargo aboard is lost and its deductible is yours, and the truck goes to the shop for some days. At fault, the other side is paid: your insurer covers up to ${fig.fd(k.insuranceLimitFd)} FD, you pay the ${fig.fd(k.deductibleFd)} FD deductible, and your premium rises for a while. With violations behind it, a jury awards much more.`;
    }),
    show("company.fold.insurance", "Your insurance, in Company: what a week costs, when it renews, and what sets the price, your record first. An at-fault crash adds a surcharge that fades month by month. On the truck you lease at the start, the lessor's policy covers you, and it says so here.", {
      open: go.to("company.fold.insurance"),
      notHere: "This would be the Insurance fold on Company, under More. Company opens once you've booked your first load or placed your first bid. Until then, the lessor's policy has you covered.",
      mood: "point",
    }),
    ask("Which of these makes a crash both more likely and more likely to be your fault?", [
      right("A truck run with a known defect.", "Right. A defect raises the odds and, behind a crash, makes it far more likely to be your fault. Fixing it costs less than either."),
      wrong("A long run on interstates.", "Interstates are the safer roads. The odds turn on the driver, their rest, the speed and the truck's condition."),
      wrong("A rookie driver who's rested and legal.", "A rookie raises the odds, yes. But fault turns on hours, speed and defects, and a legal, rested rookie has none of those."),
    ]),
    say("Rested drivers, sound trucks, the legal limit. Each one keeps the odds low, and keeps a bad day from becoming a ruinous one.", { mood: "idle" }),
  ],
});
