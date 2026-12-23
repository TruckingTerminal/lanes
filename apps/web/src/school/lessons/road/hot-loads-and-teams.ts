import { ask, fig, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/**
 * 4.5: hot loads, won legally. What makes a load hot (cfg.safety.hotLoads; freight.ts), what it pays and what late costs
 * (trips.ts), who may carry one (standingOrders.ts canMakeHot; board.ts), the board's controls, and teams (cfg.safety.hos,
 * cfg.labor.driver.teamPayShare; Staff.tsx Co-drive).
 */
export const HOT_LOADS_AND_TEAMS = lesson({
  id: "hot-loads-and-teams",
  course: "road",
  title: "Hot loads and teams",
  aim: "Know what a hot load pays and asks, and why it takes a team truck to carry one.",
  minutes: 5,
  wiki: "hot-loads-and-teams",
  steps: [
    say(
      (x) => {
        const h = x.cfg.safety.hotLoads;
        return `Some freight can't wait: a part a factory line needs, a delivery a store promised. That's a hot load. Only long hauls can be hot, ${fig.n(h.minMiles)} miles or more, and about ${fig.pct(h.share)} of those are. Cold freight is the likeliest. Its premium, ×${h.premium[0]} to ×${h.premium[1]}, lifts every price on it.`;
      },
      { mood: "wave" },
    ),
    say((x) => {
      const h = x.cfg.safety.hotLoads;
      return `The catch is the window. It assumes ${h.hoursPerDay} hours of driving a day, counted from when the load is ready, plus the docks' time and ${fig.n(h.slackMinutes / 60)} hours of slack. One driver gets ${x.cfg.hos.drivingHoursPerDay}. Arrive after the deadline and it keeps only ${fig.pct(h.lateKeepsPremium)} of its premium, and counts as late like any load.`;
    }),
    say((x) => `So on legal hours, a truck with one driver can't book a hot load: the board says "A hot load needs a team." A hot load also asks for a company of some standing: an authority, its licence to haul, at least ${x.cfg.fraud.vetting.standard.minAuthorityDays} days old, no open cargo claim and no unsatisfactory safety rating.`),
    show("board.filter", "Filter narrows the board by destination, rate, trip length, empty miles or a word. It has no switch for hot loads. On a truck with one driver, a hot load's row is shut with its reason, so you'll know one when you see it.", {
      open: go.to("board.filter"),
      notHere: "Filter sits at the head of the load board. No truck of yours can read the board right now: the company is still being set up, or every truck is busy. Take this step again when one is free.",
      mood: "point",
    }),
    show("board.sort", "One thing not to mix up: Hot markets in Sort means cities short of trucks, where rates run high. A hot load is one load in a hurry. Same word, different heat.", {
      open: go.to("board.sort"),
      notHere: "Sort sits at the head of the load board, beside Filter. The board isn't readable for any truck right now; it is once a truck of yours is free.",
    }),
    say(
      (x) => {
        const team = x.cfg.safety.hos.teamHours;
        const s = x.cfg.labor.driver.teamPayShare;
        return `A team is a truck with a second driver, the co-driver. One drives while the other sleeps, ${team} hours a day between them, and the weekly clock doubles. Each earns ${fig.pct(s)} of their rate on every mile, so a team costs about ${fig.pct(s * 2 - 1)} more a mile than one driver, and covers close to twice the ground.`;
      },
      {
        picture: worked(
          [
            { label: "One driver", value: "100%", tone: "plain" },
            { label: "First of a team", value: (x) => fig.pct(x.cfg.labor.driver.teamPayShare), tone: "plain" },
            { label: "Second of a team", value: (x) => fig.pct(x.cfg.labor.driver.teamPayShare), tone: "plain" },
          ],
          { label: "A team, a mile", value: (x) => fig.pct(x.cfg.labor.driver.teamPayShare * 2), tone: "accent" },
          "Wages a mile, against one driver's rate",
        ),
      },
    ),
    show("staff.coDrive", "Co-drive seats one of your drivers in a truck that already has one, at its hub, as its second. The truck runs as a team from then on. It hires no one; the driver must be on your staff already. The team drives at the average of the two drivers' skill.", {
      open: go.to("staff.coDrive"),
      notHere: "Co-drive shows on a driver's card on Staff, under Manage, when they could take the second seat in a truck at their hub. None of your drivers could now. It takes a spare driver and a truck with a driver at the same hub.",
    }),
    ask("Your team takes a hot load, then a breakdown makes it reach the receiver after the deadline. What does it pay?", [
      right("The base pay and half the premium, and it counts as late.", (x) => `Right: ${fig.pct(x.cfg.safety.hotLoads.lateKeepsPremium)} of the premium, plus a late mark. Take a hot load only with time in hand; the first breakdown eats the slack.`),
      wrong("The full premium: a breakdown isn't my fault.", "The receiver sees a late load, whatever the reason. The premium pays for speed, so a late one keeps only part of it."),
      wrong("Nothing at all.", "Not that harsh. It pays the base and part of the premium. The late mark on your record is what really stings."),
    ]),
    say("That's rush freight: a premium for speed, a team to make it, and no time to spare. If two drivers are still speaking after a week in one cab, they're a team worth keeping.", { mood: "laugh" }),
  ],
});
