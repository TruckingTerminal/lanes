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
  aim: "Read why someone's mood moves, and keep a good person with a raise or a match before they walk.",
  minutes: 5,
  wiki: "hiring-and-keeping",
  steps: [
    say(
      (x) =>
        `Everyone you hire has a mood, and each week it drifts toward what the job deserves. Pay against market is the big lever: every ${fig.pct(0.05)} over or under moves it about ${pts(x.cfg.labor.morale.payWeight * 0.05)}. A few other things nudge it too.`,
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
    show("staff.setPay", "Each of your people has a Pay, seat, let go fold on Staff. Type a figure and press Set pay. A raise lifts the mood at once. A cut stings at once, and putting the pay back afterwards lifts nothing: only the weeks mend it.", {
      open: go.to("staff.setPay"),
      notHere: "This would be the pay box on someone you've hired, in their Pay, seat, let go fold on Staff. You're the whole crew so far, and nobody sets your pay but you. It appears with your first hire.",
      mood: "point",
    }),
    say(
      (x) => {
        const m = x.cfg.labor.morale;
        const notice = x.cfg.labor.unhappyNoticeDays > 0 ? ` Under ${fig.pct(m.unhappyBelow)} someone gives notice and leaves ${x.cfg.labor.unhappyNoticeDays} days later, unless you raise them to their ask.` : "";
        return `Settled people rarely quit: at half mood or better the odds are ${pct1(m.quitBase)} a week. Below half they climb fast.${notice}`;
      },
      {
        picture: worked(
          [0.5, 0.3, 0.1].map((m) => ({
            label: `Mood ${fig.pct(m)}`,
            value: (x: Ctx) => `${pct1(x.cfg.labor.morale.quitBase + x.cfg.labor.morale.quitSlope * Math.max(0, 0.5 - m))} a week`,
            tone: m >= 0.5 ? ("good" as const) : ("bad" as const),
          })),
          undefined,
          "Odds of quitting",
        ),
      },
    ),
    show("person.raise", "Tap a person's card and their own page opens. Mood lists what lifts it and what drags it, and What would help offers a raise to settle them, with what it adds to the week. I ask once before it's paid.", {
      open: go.to("person.raise"),
      notHere: "A raise shows on a person's own page when they're paid under what would keep them settled. Nobody of yours is right now: they're content, or you haven't hired yet. Either way, nothing to fix.",
    }),
    show("person.match", (x) => `When another company offers one of your people more, their card says Leaving and Match appears. Match pays what was offered, and they stay. You have ${x.cfg.labor.morale.noticeDays} days to decide.`, {
      open: go.to("person.match"),
      notHere: (x) => `Match shows when another company has offered one of your people more. Nobody has today. If it happens, the card says Leaving, and you'll have ${x.cfg.labor.morale.noticeDays} days to answer.`,
    }),
    say((x) => {
      const h = x.cfg.labor.hiring;
      return `One thing about a match: it's a promise. Cut that pay again within ${h.matchedPayHoldDays} days and they leave. People remember.`;
    }),
    show("staff.role.poach", (x) => `Hire away lists skilled people at other companies, how they feel there and the offer it takes. The unhappiest move for ${fig.pct(x.cfg.labor.morale.loyalty[0])} more; the happiest want ${fig.pct(x.cfg.labor.morale.loyalty[1])}. When they move you pay a sign-on bonus of ${x.cfg.labor.hiring.signOnWeeks} weeks' new pay, a driver's week counted at ${fig.n(x.cfg.labor.hiring.milesPerWeek)} miles; the card shows the sum.`, {
      open: go.more("staff"),
      notHere: "Hire away is a button in the hiring hall on Staff, under More. Staff opens with your second truck, or as soon as a truck of yours stands without a driver.",
    }),
    ask("A good driver of yours is paid a little under market, and their mood says restless. What's the cheapest fix?", [
      right("A raise to market, now.", "Yes. A raise to market now usually costs less than matching an offer later, and a happier driver is dearer for anyone to steal."),
      wrong("Wait. If someone makes an offer, I'll match it.", "You can, but a match pays whatever they offered: never under the driver's ask, and often well over. Raising first is usually cheaper."),
      wrong("Cut their pay a little so they'll value it.", "That stings at once, and putting the pay back later lifts nothing. Morale follows pay."),
    ]),
    say("The best way I know to keep people is a dull one: pay them what they're worth before somebody else does.", { mood: "laugh" }),
  ],
});
