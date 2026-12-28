import { ask, flow, go, lesson, right, say, show, wrong } from "../../kit.js";

/** 5.5: let staffing run itself. What auto-staff seats and hires, what it costs, and what it always leaves to you. */
export const AUTO_STAFF = lesson({
  id: "auto-staff",
  course: "people",
  title: "Auto-staff",
  aim: "Decide whether to let auto-staff fill your seats, once you know what it hires, what that costs and what it leaves to you.",
  minutes: 5,
  wiki: "auto-staff",
  steps: [
    say(
      (x) =>
        `Auto-staff is a switch that keeps your seats filled. ${x.cfg.guard.autoStaffDefault ? "It's on when you start. Turn it off if you'd rather do it all by hand." : "It's off when you start, so staffing is your job until you turn it on."} When it's on, it works through a short list for you once a day.`,
      {
        mood: "wave",
        picture: flow(["Seat", "Hire", "Office"], ["seats still empty", "as the fleet grows"], "Auto-staff's day, in order"),
      },
    ),
    say((x) => {
      const bus = x.cfg.labor.busHome.enabled && x.cfg.labor.busToTruck.enabled ? " or puts one on a bus to an empty truck," : "";
      return `It seats any of your drivers who don't have a truck,${bus} then hires a driver for any truck that still has an empty seat and isn't parked. It hires a dispatcher when your fleet outgrows the team, and lets one go when the fleet shrinks.`;
    }),
    show("staff.autoStaff", "Here's the switch, in the Dispatch section at the bottom of Staff, next to your team's reach and skill. The section's own line says whether it's on, so you can tell without opening it.", {
      open: go.to("staff.autoStaff"),
      notHere: "The switch is in the Dispatch section at the bottom of Staff, under More. Staff opens when you get your second truck, or as soon as one of your trucks has no driver.",
      mood: "point",
    }),
    // labor.ts autoManagers (auto-staff's first pass): managers kept to the fleet's size, the optional roles too; one over
    // that is let go, the weakest first, a hand hire included. The sizes are the engine's own, so none is said.
    say((x) => {
      const m = x.cfg.labor.managers;
      if (!m.enabled) return "This world's rules don't have managers, so auto-staff stops at seats and dispatchers. It doesn't change anything else while it's on.";
      const roles = m.roles ? ", including the optional roles" : "";
      return `It handles managers too, and keeps as many as your fleet's size calls for${roles}. It hires as the fleet grows and the cash allows. If you hire more by hand than the fleet needs, it may let some go, weakest first. Turn it off to keep them. The hall says so above the managers.`;
    }),
    show(["staff.seeAll", "staff.role.driver"], "Auto-staff picks the best value. It weighs what someone asks for against roughly what their skill saves you in fuel and repairs. Would you rather choose for yourself? See every driver, on an empty seat's card, opens the whole hall.", {
      open: go.to("staff.seeAll"),
      notHere: "See every driver shows on an empty seat's card on Staff. None of your trucks has an empty seat right now, so there's nobody to choose.",
    }),
    say((x) => {
      const g = x.cfg.guard;
      const guard = g.hireCoverWeeks > 0 ? ` It only hires while your cash covers ${g.hireCoverWeeks} weeks of the new wages. If it holds off on a hire, Staff tells you which one and why.` : "";
      return `Here's what it costs. Every hire is pay you owe from then on, by the mile for a driver and by the week for the office, and auto-staff doesn't ask you first.${guard}`;
    }),
    say("Here's what it never does: give a raise, match an offer or hire someone away from another company. Those are up to you. It also hires the cheapest dispatcher for the trucks you have, usually a less skilled one. Want a sharp one? Pick them yourself, and leave the rest to auto-staff.", { mood: "point" }),
    ask("Auto-staff is on, and another company offers your best driver more money. What does auto-staff do?", [
      right("Nothing. Matching is up to me.", "Right. It fills seats. It never gives raises or matches offers. The driver's card says Leaving, and it's up to you to press Match."),
      wrong("It matches the offer for me.", "It never touches pay. If you want them to stay, press Match on their card yourself."),
      wrong("It hires their replacement right away.", "Only once they're gone and the seat is empty. Keeping them is cheaper, and that part's on you."),
    ]),
    say("Auto-staff is a fine office temp. It fills the chair. It won't notice the chair is wobbly.", { mood: "laugh" }),
  ],
});
