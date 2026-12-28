import type { Ctx } from "../../kit.js";
import { ask, fig, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * Who else bids (population.humansOnly): with it off, players and the game's own companies; on, players' companies only,
 * or in a test world the stand-ins the game runs in their place (game.ts openingPopulation).
 */
const rivals = (x: Ctx): string => {
  const k = x.cfg.population.humansOnly;
  if (!k.enabled) return "Other players and the game's own companies";
  return x.w && !x.live && k.standIns > 0 ? "In a test world, stand-in companies the game runs in place of other players" : "Other players' companies";
};

/** 1.2: find your way around the one screen the whole game is played on. Its one figure comes from the config (x.cfg). */
export const THE_SCREEN = lesson({
  id: "the-screen",
  course: "basics",
  title: "Finding your way around",
  aim: "Know the top bar, the four tabs, the map and What now?, and where to look when you're not sure.",
  minutes: 4,
  wiki: "the-screen",
  steps: [
    say(
      (x) =>
        `LANES is one freight market, and everyone shares it. ${rivals(x)} bid on the same loads you do, on the same clock. In the live world, that clock never stops. One screen keeps you up to date, and it's made of the same few pieces everywhere.`,
      { mood: "wave" },
    ),
    show("top.company", "Your company's name is at the top left. Tap it to open your company's page, with your record, your trophies, your insurance and your safety rules. If your authority (your license to haul freight) is ever suspended, a red badge shows up in this bar, too. It opens the same page.", {
      open: go.to("top.company"),
      notHere: (x) =>
        x.c
          ? "On a laptop, your company's name is at the top left and opens its page. A phone doesn't have room for it, so you'll find Company under More, which opens after your first load. If you have a second company, a switch takes that spot and names the one on screen."
          : "Once you've picked a home and named your company, its name is at the top left on a laptop. It opens your company's page, with your record, your trophies, your insurance and your safety rules.",
      mood: "point",
    }),
    show("nav.fleet", "The Truck tab is home base. It shows every truck you run, where it is, what it's doing, its driver's hours and its next three days. Today's log of what has happened is here, too. When in doubt, start here.", {
      open: go.to("nav.fleet"),
      notHere: "This would be the Truck tab, which shows each of your trucks and its day. The tabs come with your company. Pick a home and name it, and they'll appear.",
    }),
    show("nav.loads", "Loads is the board. It shows the open freight your truck can reach. Until you've booked your first load or bid on one, only Truck and Loads open. Money and More wait. One thing at a time, and the load comes first.", {
      open: go.to("nav.loads"),
      notHere: "This would be the Loads tab, the board of freight waiting for a truck. It comes with your company, once you've picked a home and a name.",
    }),
    show("map.zoomIn", "The map shows every city and every truck, yours and everyone else's, on the real roads. Zoom with these buttons, the wheel or a pinch, and drag to move around. Tap a city to open its page and see its loads, its market and who's based there.", {
      open: go.to("map.zoomIn"),
      notHere: "This would be the map's zoom buttons, in its corner. Something that's open right now is covering them. Close it, and the map comes back with its buttons.",
    }),
    show("now.chip", "Not sure what's next? Ask me. What now? gives you one thing to do, one reason based on your company's own numbers, and a button that takes you there. On a laptop, you can also press the ? key. I'm not always right, but I always read your real numbers.", {
      open: go.to("now.chip"),
      notHere: (x) =>
        x.c
          ? "What now? is in my strip, where my lines show up over the panel. Right now, one of my lines or steps is in its place. Once that's done, What now? comes back."
          : "What now? comes with your company, in my strip over the panel. Until then, I'm right here while you pick a home.",
    }),
    say(
      (x) =>
        `Every button has a line from me that says what it does. Hover over it with a mouse, or hold a finger on it. Every screen has a Back. If a press can't be undone, or it spends more than ${fig.pct(x.cfg.guard.confirmShareOfCash)} of your cash, a card shows you what it costs and asks you once first.`,
    ),
    ask("Your truck is quiet, and you can't tell what it needs. What's the fastest way to get help?", [
      right("Ask What now?", "That's the one. It reads your company's own numbers and gives you a button that goes straight there."),
      wrong("Pause the game while I read up.", "You can pause a test world, but the live world never stops. Its clock runs for everyone. What now? is faster anyway."),
      wrong("Press buttons until something happens.", "Brave! Hover or hold first instead. Every button tells you what it does before anything happens."),
    ]),
  ],
});
