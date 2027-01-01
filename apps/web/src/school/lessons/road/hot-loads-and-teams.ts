import { cleanLoads, countWord } from "../../../brokerrules.js";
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
  aim: "Know what a hot load pays, what it demands, and why it takes a team truck to carry one.",
  minutes: 5,
  wiki: "hot-loads-and-teams",
  steps: [
    say(
      (x) => {
        const h = x.cfg.safety.hotLoads;
        return `Some freight can't wait, like a part a factory line needs or a delivery a store promised. That's a hot load. Only long hauls of ${fig.n(h.minMiles)} miles or more can be hot, and about ${fig.pct(h.share)} of those are. Refrigerated freight is the most likely. A hot load's premium, ×${h.premium[0]} to ×${h.premium[1]}, raises every price on it.`;
      },
      { mood: "wave" },
    ),
    say((x) => {
      const h = x.cfg.safety.hotLoads;
      return `The catch is the deadline. It assumes ${h.hoursPerDay} hours of driving a day from the time the load is ready, plus time at the docks and ${fig.n(h.slackMinutes / 60)} hours to spare. One driver gets ${x.cfg.hos.drivingHoursPerDay}. If you miss the deadline, you keep only ${fig.pct(h.lateKeepsPremium)} of the premium, and the load counts as late like any other.`;
    }),
    say((x) => `So a truck with one driver on legal hours can't book a hot load. The board says "A hot load needs a team." ${cleanLoads(x.cfg) ? `Your authority, your license to haul, also has to be ${x.cfg.fraud.vetting.standard.minAuthorityDays} days old, unless you've delivered ${countWord(cleanLoads(x.cfg))} loads and haven't released or missed one. And you can't have an open cargo claim or an unsatisfactory safety rating.` : `Your company also needs an authority, its license to haul, that's at least ${x.cfg.fraud.vetting.standard.minAuthorityDays} days old, with no open cargo claim and no unsatisfactory safety rating.`}`),
    show("board.filter", "Filter narrows the board by destination, rate, trip length, empty miles or a word. It doesn't have a switch for hot loads. If your truck has one driver, a hot load's row is locked and says why, so you'll know one when you see it.", {
      open: go.to("board.filter"),
      notHere: "Filter is at the top of the load board. None of your trucks can read the board right now: your company is still being set up, or every truck is busy. Take this step again when one is free.",
      mood: "point",
    }),
    show("board.sort", "Here's one thing not to mix up. In Sort, Hot markets means cities that are short on trucks, where rates run high. A hot load is one load in a hurry. Same word, different heat.", {
      open: go.to("board.sort"),
      notHere: "Sort is at the top of the load board, next to Filter. You can't read the board for any truck right now. You can once one of your trucks is free.",
    }),
    say(
      (x) => {
        const team = x.cfg.safety.hos.teamHours;
        const s = x.cfg.labor.driver.teamPayShare;
        return `A team is a truck with a second driver, called the co-driver. One drives while the other sleeps, so they cover ${team} hours a day between them, and their weekly limit doubles. Each earns ${fig.pct(s)} of their rate on every mile. So a team costs about ${fig.pct(s * 2 - 1)} more a mile than one driver, and covers almost twice the ground.`;
      },
      {
        picture: worked(
          [
            { label: "One driver", value: "100%", tone: "plain" },
            { label: "First of a team", value: (x) => fig.pct(x.cfg.labor.driver.teamPayShare), tone: "plain" },
            { label: "Second of a team", value: (x) => fig.pct(x.cfg.labor.driver.teamPayShare), tone: "plain" },
          ],
          { label: "A team, per mile", value: (x) => fig.pct(x.cfg.labor.driver.teamPayShare * 2), tone: "accent" },
          "Wages per mile, compared to one driver's rate",
        ),
      },
    ),
    show("staff.coDrive", "Co-drive puts one of your drivers in the second seat of a truck at the same hub that already has a driver. From then on, the truck runs as a team. It doesn't hire anyone, so the driver has to be on your staff already. The team drives at the average of the two drivers' skill.", {
      open: go.to("staff.coDrive"),
      notHere: "Co-drive shows on a driver's card on Staff, under Manage, when they could take the second seat in a truck at their hub. None of your drivers can right now. You need a spare driver, and a truck with a driver at the same hub.",
    }),
    ask("Your team takes a hot load, then a breakdown makes them miss the deadline. What does the load pay?", [
      right("The base pay and half the premium, and it counts as late.", (x) => `Right: ${fig.pct(x.cfg.safety.hotLoads.lateKeepsPremium)} of the premium, plus a late mark. Only take a hot load when you have time to spare, because the first breakdown eats those spare hours.`),
      wrong("The full premium. A breakdown isn't my fault.", "The receiver sees a late load, whatever the reason. The premium pays for speed, so a late load only keeps part of it."),
      wrong("Nothing at all.", "It's not that harsh. You get the base pay and part of the premium. What really hurts is the late mark on your record."),
    ]),
    say("That's rush freight: a premium for speed, a team to make it, and no time to spare. If two drivers are still speaking after a week in one cab, they're a team worth keeping.", { mood: "laugh" }),
  ],
});
