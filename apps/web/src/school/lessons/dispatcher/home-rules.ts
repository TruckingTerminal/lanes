import { ask, fig, go, lesson, right, say, show, timeline, wrong, type Ctx } from "../../kit.js";

/**
 * 3.5: home time (W: D5, home-time-rules). The homeTime order ("Head for home after … days"), the lead days
 * (labor.dueHomePlan, labor.homeRun.leadNoFarther), loads toward home once due (fatigue.homeward.closerByMi, map.nearbyRadiusMi),
 * the run home with its notice (homeRun.noticeRounds), the dispatcher needed for it (labor.homeNeedsDispatcher), and the
 * truck's own buttons: Head home after this load (truck.afterHomeDays) and Call off (truck.callOffHome, homeRun.callOff).
 */
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " A one-truck company's card opens up after its first load by hand." : "");

export const HOME_RULES = lesson({
  id: "home-rules",
  course: "dispatcher",
  title: "Home time",
  aim: "Set when your drivers head home, and know how the dispatcher works a truck home with freight rather than empty.",
  minutes: 3,
  wiki: "home-time-rules",
  steps: [
    say("Drivers go home. One out too long tires, slows down, and in the end quits. A good dispatcher plans the last loads of a stretch so they end near home, because bringing a driver home empty from across the map is money burned on diesel.", { mood: "wave" }),
    show("desk.homeAfter", "Home time: how many days a driver may be out before they're due home. The line under it says what that means with your figures: the days out, then the days off at home. The count starts again whenever the truck ends a day near home.", {
      open: go.to("desk.homeAfter"),
      notHere: (x) => `Home time sits on your dispatcher's card, under your trucks on the Truck tab. It isn't drawn yet.${desk(x)}`,
    }),
    say(
      (x) => {
        const L = x.cfg.labor;
        const hw = x.cfg.fatigue.homeward;
        const lim = x.cfg.dispatcher.limits.enabled;
        const lead = L.dueHomePlan.enabled ? `From ${L.dueHomePlan.leadDays} days before due, it takes only loads that ${lim && L.homeRun?.leadNoFarther ? "leave the truck no farther from home" : "head toward home"}. ` : "";
        // board.ts maybeReposition: the run home goes once within fatigue.homeward.deadheadWithinMi of home, or after deadheadAfterRounds idle rounds.
        const notice = lim && (L.homeRun?.noticeRounds ?? 0) > 0 ? ", posted a round ahead," : "";
        return `${lead}Once due, it takes only loads that end within ${fig.n(x.cfg.map.nearbyRadiusMi)} miles of home, or ${fig.n(hw.closerByMi)} miles nearer. If none pays, it runs home empty${notice} once within ${fig.n(hw.deadheadWithinMi)} miles or after ${hw.deadheadAfterRounds} idle rounds. Home, the days off start.`;
      },
      {
        picture: timeline(
          [
            { at: 0, label: "Leaves home" },
            { at: (x) => (x.cfg.labor.dueHomePlan.enabled ? x.cfg.fatigue.roadDays - x.cfg.labor.dueHomePlan.leadDays : x.cfg.fatigue.roadDays / 2), label: (x) => (x.cfg.labor.dueHomePlan.enabled ? "Lead days" : "Working") },
            { at: (x) => x.cfg.fatigue.roadDays, label: "Due: toward home" },
            { at: (x) => x.cfg.fatigue.roadDays + 2, label: "Home" },
          ],
          (x) => `A rule of ${x.cfg.fatigue.roadDays} days out, in days`,
        ),
      },
    ),
    say((x) =>
      x.cfg.labor.homeNeedsDispatcher
        ? "One catch, and it matters: the run home is the dispatcher's job. With it switched off, nobody drives a truck home. Near home the days off still start, but anywhere else the truck waits for you to send it home."
        : "The home rule runs a truck home even with the dispatcher switched off, so a driver gets home either way.",
    ),
    show("truck.afterHomeDays", "Your own hand, on a truck at work: its Home time fold can send it home once this job is done, with days off there. I ask once before it's set, with what the run home would cost.", {
      open: go.to("truck.afterHomeDays"),
      notHere: "This sits in the Home time fold of a truck's card while the truck is on a job. None of yours is on one now. Once a truck has a load, take this step again.",
    }),
    show("truck.callOffHome", "Changed your mind? Call off cancels days off you ordered, any time before they start, and the driver stays on the road. A driver past their days out stays due, though, so the rule can order the days off again.", {
      open: go.to("truck.callOffHome"),
      notHere: (x) =>
        x.cfg.labor.homeRun?.callOff
          ? "Call off shows on a truck's card while days off are ordered and not yet started. None are now. Order a truck home, and this button turns up beside it."
          : "In this world days off, once ordered, can't be called off, so there's no button to show.",
    }),
    ask("A driver is due home in a few days, and the truck is far away. What's the cheapest way home?", [
      right("Loads that end nearer home, over those last days.", "Yes. That's the rule at work: the truck comes home with freight, and the run home costs you nothing extra."),
      wrong("Send them home empty, right now.", "That works, but every mile of it is empty: fuel and time with nothing paying. A few days of loads toward home is usually cheaper."),
      wrong("Switch the dispatcher off; the rule brings them home.", (x) =>
        x.cfg.labor.homeNeedsDispatcher
          ? "The other way round. With the dispatcher off, nobody drives the truck home; it waits for your Send home."
          : "It would, here, but the dispatcher also finds the loads toward home, and off, it finds none."),
    ]),
  ],
});
