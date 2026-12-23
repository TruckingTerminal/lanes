import { ask, flow, go, lesson, right, say, show, wrong } from "../../kit.js";

/** 5.5: let staffing run itself. What auto-staff seats and hires, what it costs, and what it always leaves to you. */
export const AUTO_STAFF = lesson({
  id: "auto-staff",
  course: "people",
  title: "Auto-staff",
  aim: "Decide whether auto-staff should fill your seats, knowing what it hires, what that costs and what it leaves to you.",
  minutes: 5,
  wiki: "auto-staff",
  steps: [
    say(
      (x) =>
        `Auto-staff is a switch that keeps your seats filled. ${x.cfg.guard.autoStaffDefault ? "It's on when you start; turn it off to do it all by hand." : "It's off when you start, so staffing is yours until you turn it on."} With it on, once a day, it works through a short list for you.`,
      {
        mood: "wave",
        picture: flow(["Seat", "Hire", "Office"], ["seats still empty", "as the fleet grows"], "Auto-staff's day, in order"),
      },
    ),
    say((x) => {
      const bus = x.cfg.labor.busHome.enabled && x.cfg.labor.busToTruck.enabled ? " or sends one by bus to an empty truck," : "";
      return `It seats your drivers who have no truck,${bus} then hires a driver for any seat still empty on a truck on the road. It hires a dispatcher when the fleet outgrows the team, and lets one go when it shrinks.`;
    }),
    show("staff.autoStaff", "Here's the switch, in the Dispatch fold at the foot of Staff, beside your team's reach and skill. The fold's own line says whether it's on, so you can tell without opening it.", {
      open: go.to("staff.autoStaff"),
      notHere: "The switch sits in the Dispatch fold at the foot of Staff, under More. Staff opens with your second truck, or as soon as a truck of yours stands without a driver.",
      mood: "point",
    }),
    // labor.ts autoManagers (auto-staff's first pass): managers kept to the fleet's size, the optional roles too; one over
    // that is let go, the weakest first, a hand hire included. The sizes are the engine's own, so none is said.
    say((x) => {
      const m = x.cfg.labor.managers;
      if (!m.enabled) return "Managers don't exist in this world's rules, so auto-staff's list stops at seats and dispatchers. Nothing else changes hands while it's on.";
      const roles = m.roles ? ", the optional roles included" : "";
      return `Managers too. While it's on, auto-staff keeps them to what the fleet's size calls for${roles}: it hires as the fleet grows and the cash allows, and may let go a manager you hired by hand ahead of that, the weakest first. Switch it off and a hand hire stays. The hall says so above the managers.`;
    }),
    show(["staff.seeAll", "staff.role.driver"], "Auto-staff picks the best value: what someone asks, against roughly what their skill saves in fuel and repairs. Rather choose yourself? See every driver, on an empty seat's card, opens the whole hall.", {
      open: go.to("staff.seeAll"),
      notHere: "See every driver shows on an empty seat's card on Staff. No truck of yours has an empty seat now, so there's nothing to choose for.",
    }),
    say((x) => {
      const g = x.cfg.guard;
      const guard = g.hireCoverWeeks > 0 ? ` It hires only while your cash covers ${g.hireCoverWeeks} weeks of the new wages; when it holds a hire back, Staff says which one and why.` : "";
      return `What it costs: every hire it makes is pay you owe from then on, by the mile for a driver and by the week for the office, and auto-staff doesn't ask before it hires.${guard}`;
    }),
    say("What it never does: give a raise, match an offer or hire someone away. Those are yours. And it hires the cheapest dispatcher for the trucks, usually a less skilled one. Want a sharp one? Pick them yourself, and leave auto-staff the rest.", { mood: "point" }),
    ask("Auto-staff is on, and another company offers your best driver more. What does auto-staff do?", [
      right("Nothing. Matching is up to me.", "Right. It fills seats; it never raises or matches. Their card says Leaving, and Match is yours to press."),
      wrong("It matches the offer for me.", "It never touches pay. If you want them to stay, Match on their card is yours to press."),
      wrong("It hires their replacement straight away.", "Only once the seat is empty, after they've gone. Keeping them is cheaper, and that part's on you."),
    ]),
    say("Auto-staff is a fine office temp. It fills the chair. It won't notice the chair is wobbly.", { mood: "laugh" }),
  ],
});
