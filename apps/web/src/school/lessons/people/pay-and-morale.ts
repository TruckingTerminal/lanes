import { ask, fig, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/** A share as points of mood: 0.1 → "10 points". */
const pts = (x: number): string => `${Math.round(x * 100)} points`;
/** A small share to a tenth of a point: 0.003 → "0.3" and a percent sign. */
const pct1 = (x: number): string => `${(x * 100).toFixed(1)}%`;

/** 5.2: keep good people. Pay is the big lever; raise, match, and hiring away goes both ways. */
export const PAY_AND_MORALE = lesson({
  id: "pay-and-morale",
  course: "people",
  title: "Pay and morale",
  aim: "See why someone's mood changes, and keep a good person with a raise or a match before they walk.",
  minutes: 5,
  wiki: "hiring-and-keeping",
  steps: [
    say(
      (x) =>
        `Everyone you hire has a mood, and each week it drifts toward what the job deserves. Their pay compared with the market matters most: every ${fig.pct(0.05)} over or under moves it about ${pts(x.cfg.labor.morale.payWeight * 0.05)}. A few other things nudge it too.`,
      {
        mood: "wave",
        picture: worked(
          [
            { label: `Paid ${fig.pct(0.05)} under market`, value: (x) => `−${pts(x.cfg.labor.morale.payWeight * 0.05)}`, tone: "bad" },
            { label: "Each year with you", value: (x) => `+${pts(x.cfg.labor.morale.tenurePerYear)}`, tone: "good" },
            { label: "A poor safety rating", value: (x) => `−${pts(x.cfg.labor.morale.badRatingPenalty)}`, tone: "bad" },
            { label: "Running past legal", value: (x) => `up to −${pts(x.cfg.labor.morale.pushedPenalty)}`, tone: "bad" },
          ],
          undefined,
          "What moves a mood",
        ),
      },
    ),
    show("staff.setPay", "Each of your people has a Pay, seat, let go section on Staff. Type an amount and press Set pay. A raise lifts their mood right away. A cut hurts it right away, and putting the pay back afterward won't lift it again. Only time will.", {
      open: go.to("staff.setPay"),
      notHere: "This would be the pay box for someone you've hired, in their Pay, seat, let go section on Staff. Right now you're the whole crew, and nobody sets your pay but you. You'll see the box once you make your first hire.",
      mood: "point",
    }),
    say(
      (x) => {
        const m = x.cfg.labor.morale;
        const notice = x.cfg.labor.unhappyNoticeDays > 0 ? ` If a mood drops below ${fig.pct(m.unhappyBelow)}, that person gives notice and leaves ${x.cfg.labor.unhappyNoticeDays} days later, unless you raise their pay to what they ask for.` : "";
        return `Settled people rarely quit. At half mood or better, the odds are ${pct1(m.quitBase)} a week. Below half, they climb fast.${notice}`;
      },
      {
        picture: worked(
          [0.5, 0.3, 0.1].map((m) => ({
            label: `Mood ${fig.pct(m)}`,
            value: (x: Ctx) => `${pct1(x.cfg.labor.morale.quitBase + x.cfg.labor.morale.quitSlope * Math.max(0, 0.5 - m))} per week`,
            tone: m >= 0.5 ? ("good" as const) : ("bad" as const),
          })),
          undefined,
          "Odds of quitting",
        ),
      },
    ),
    show("person.raise", "Tap a person's card to open their page. Mood lists what lifts it and what drags it down. What would help offers a raise that would settle them, and shows what it adds to your week. I ask once before you pay it.", {
      open: go.to("person.raise"),
      notHere: "A raise shows on a person's page when their pay is too low to keep them settled. Nobody needs one right now: they're all content, or you haven't hired yet. Either way, there's nothing to fix.",
    }),
    show("person.match", (x) => `When another company offers one of your people more money, their card says Leaving, and Match appears. Match pays what the other company offered, and they stay. You have ${x.cfg.labor.morale.noticeDays} days to decide.`, {
      open: go.to("person.match"),
      notHere: (x) => `Match shows when another company has offered one of your people more money. That hasn't happened today. If it does, their card says Leaving, and you'll have ${x.cfg.labor.morale.noticeDays} days to answer.`,
    }),
    say((x) => {
      const h = x.cfg.labor.hiring;
      return `One thing about a match: it's a promise. If you cut that pay again within ${h.matchedPayHoldDays} days, they leave. People remember.`;
    }),
    show("staff.role.poach", (x) => `Hire away lists skilled people at other companies, how they feel there and what it takes to get them. The unhappiest move for ${fig.pct(x.cfg.labor.morale.loyalty[0])} more, and the happiest want ${fig.pct(x.cfg.labor.morale.loyalty[1])}. When they move, you also pay a sign-on bonus: ${x.cfg.labor.hiring.signOnWeeks} weeks of their new pay, with a driver's week counted as ${fig.n(x.cfg.labor.hiring.milesPerWeek)} miles. The card shows the total.`, {
      open: go.more("staff"),
      notHere: "Hire away is a button in the hiring hall on Staff, under More. Staff opens when you get your second truck, or as soon as one of your trucks has no driver.",
    }),
    ask("One of your good drivers is paid a little under market, and their mood says restless. What's the cheapest fix?", [
      right("Raise them to market pay now.", "Yes. A raise to market now usually costs less than matching an offer later, and a happier driver costs anyone else more to steal."),
      wrong("Wait. If someone makes an offer, I'll match it.", "You can, but a match pays whatever the other company offered. That's never less than the driver asks for, and it's often a lot more. Giving the raise first is usually cheaper."),
      wrong("Cut their pay a little so they'll appreciate it.", "That hurts right away, and putting the pay back later won't lift their mood again. Morale follows pay."),
    ]),
    say("The best way I know to keep people is a boring one: pay them what they're worth before somebody else does.", { mood: "laugh" }),
  ],
});
