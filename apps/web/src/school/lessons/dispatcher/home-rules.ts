import { ask, fig, go, lesson, right, say, show, timeline, wrong, type Ctx } from "../../kit.js";

/**
 * 3.5: home time (W: D5, home-time-rules). The homeTime order ("Head for home after … days"), the lead days
 * (labor.dueHomePlan, labor.homeRun.leadNoFarther), loads toward home once due (fatigue.homeward.closerByMi, map.nearbyRadiusMi),
 * the run home with its notice (homeRun.noticeRounds), the dispatcher needed for it (labor.homeNeedsDispatcher), and the
 * truck's own buttons: Head home after this load (truck.afterHomeDays) and Call off (truck.callOffHome, homeRun.callOff).
 */
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " If you only have one truck, the card opens once you've booked or bid on a load by hand." : "");

export const HOME_RULES = lesson({
  id: "home-rules",
  course: "dispatcher",
  title: "Home time",
  aim: "Set when your drivers head home, and know how the dispatcher gets a truck home with freight instead of empty.",
  minutes: 3,
  wiki: "home-time-rules",
  steps: [
    say("Drivers need to go home. Someone who's out too long gets tired, slows down and finally quits. A good dispatcher plans the last loads of a trip so they end near home, because bringing a driver home empty from across the map is burning money on diesel.", { mood: "wave" }),
    show("desk.homeAfter", "Home time is how many days a driver can be out before they're due home. The line under it shows what that means with your numbers: the days out, then the days off at home. The count starts over whenever the truck ends a day near home.", {
      open: go.to("desk.homeAfter"),
      notHere: (x) => `Home time is on your dispatcher's card, under your trucks on the Truck tab. It isn't showing yet.${desk(x)}`,
    }),
    say(
      (x) => {
        const L = x.cfg.labor;
        const hw = x.cfg.fatigue.homeward;
        const lim = x.cfg.dispatcher.limits.enabled;
        const lead = L.dueHomePlan.enabled ? `Starting ${L.dueHomePlan.leadDays} days before a driver is due, the dispatcher takes only loads that ${lim && L.homeRun?.leadNoFarther ? "end no farther from home" : "head toward home"}. ` : "";
        // board.ts maybeReposition: the run home goes once within fatigue.homeward.deadheadWithinMi of home, or after deadheadAfterRounds idle rounds.
        const notice = lim && (L.homeRun?.noticeRounds ?? 0) > 0 ? " (with a round's notice)" : "";
        return `${lead}Once the driver's due, the truck takes only loads that end within ${fig.n(x.cfg.map.nearbyRadiusMi)} miles of home, or ${fig.n(hw.closerByMi)} miles closer. If none pays, it runs home empty${notice} once it's within ${fig.n(hw.deadheadWithinMi)} miles or after ${hw.deadheadAfterRounds} idle rounds.`;
      },
      {
        picture: timeline(
          [
            { at: 0, label: "Leaves home" },
            { at: (x) => (x.cfg.labor.dueHomePlan.enabled ? x.cfg.fatigue.roadDays - x.cfg.labor.dueHomePlan.leadDays : x.cfg.fatigue.roadDays / 2), label: (x) => (x.cfg.labor.dueHomePlan.enabled ? "Lead days" : "Working") },
            { at: (x) => x.cfg.fatigue.roadDays, label: "Due: toward home" },
            { at: (x) => x.cfg.fatigue.roadDays + 2, label: "Home" },
          ],
          (x) => `${x.cfg.fatigue.roadDays} days out, then days off at home`,
        ),
      },
    ),
    say((x) =>
      x.cfg.labor.homeNeedsDispatcher
        ? "There's one catch, and it matters. Running a truck home is the dispatcher's job. When the dispatcher is off, nobody drives a truck home. If the truck is near home, the days off still start. Anywhere else, it waits for you to send it home."
        : "The home rule sends a truck home even when the dispatcher is off, so your driver gets home either way.",
    ),
    show("truck.afterHomeDays", "You can also do this yourself. When a truck is working, its Home time section can send it home after this job, with days off when it gets there. I'll show you what the run home would cost and ask you once before it's set.", {
      open: go.to("truck.afterHomeDays"),
      notHere: "This is in the Home time section of a truck's card while the truck is on a job. None of your trucks is on one right now. Once a truck has a load, take this step again.",
    }),
    show("truck.callOffHome", "Changed your mind? Call off cancels days off you ordered, any time before they start, and the driver stays on the road. A driver who's been out too many days is still due home, though, so the rule can order the days off again.", {
      open: go.to("truck.callOffHome"),
      notHere: (x) =>
        x.cfg.labor.homeRun?.callOff
          ? "Call off shows up on a truck's card when you've ordered days off and they haven't started yet. There aren't any right now. Order a truck home, and this button shows up next to it."
          : "In this world, you can't call off days off once you've ordered them, so there's no button to show.",
    }),
    ask("A driver is due home in a few days, and the truck is far away. What's the cheapest way home?", [
      right("Loads that end closer to home, over those last days.", "Yes. That's the rule at work. The truck comes home with freight, so the run home doesn't cost you anything extra."),
      wrong("Send them home empty, right now.", "That works, but every mile of it is empty. You pay for fuel and time, and nothing pays you. A few days of loads toward home is usually cheaper."),
      wrong("Switch the dispatcher off. The rule brings them home.", (x) =>
        x.cfg.labor.homeNeedsDispatcher
          ? "It's the other way around. When the dispatcher is off, nobody drives the truck home. It waits for you to press Send home."
          : "In this world, it would. But the dispatcher also finds the loads toward home, and when it's off, it doesn't find any."),
    ]),
  ],
});
