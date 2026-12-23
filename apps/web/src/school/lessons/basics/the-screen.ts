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
        `LANES is one freight market, and everyone shares it. ${rivals(x)} bid for the same loads you do, on the same clock. In the live world that clock never stops. One screen keeps you up with it, and it's the same few pieces everywhere.`,
      { mood: "wave" },
    ),
    show("top.company", "Top left, your company's name. Tap it for your company's page: your record, your trophies, your insurance and your safety rules. Should your authority, the licence to haul freight, ever be suspended, a red badge appears in this bar too, and it opens the same page.", {
      open: go.to("top.company"),
      notHere: (x) =>
        x.c
          ? "On a laptop your company's name sits top left and opens its page. A phone's top bar has no room for it, so Company waits under More, which opens after your first load. With a second company, the switch in its place names the one on screen."
          : "Once you've picked a home and named your company, its name sits top left on a laptop and opens its page: your record, your trophies, your insurance and your safety rules.",
      mood: "point",
    }),
    show("nav.fleet", "The Truck tab is home base: every truck you run, where it is, what it's doing, its driver's hours and its next three days. Today's log of what has happened lives here too. When in doubt, start here.", {
      open: go.to("nav.fleet"),
      notHere: "This would be the Truck tab, where every truck of yours stands with its day. The tabs come with your company: pick a home and name it, and they appear.",
    }),
    show("nav.loads", "Loads is the board: open freight your truck can reach. Until your first load is booked or bid on, only Truck and Loads open, and Money and More wait. One thing at a time; the load comes first.", {
      open: go.to("nav.loads"),
      notHere: "This would be the Loads tab, the board of freight waiting for a truck. It arrives with your company, once a home is picked and named.",
    }),
    show("map.zoomIn", "The map holds every city and every truck, yours and everyone else's, on the real roads. Zoom here, or with the wheel or a pinch, and drag to move. Tap a city for its page: its loads, its market and who's based there.", {
      open: go.to("map.zoomIn"),
      notHere: "This would be the map's zoom, at its corner. It's hidden behind something open right now; close it and the map comes back with its buttons.",
    }),
    show("now.chip", "Not sure what's next? Ask me. What now? gives one thing to do, one reason in your company's own figures, and a button that goes there. On a laptop, the ? key asks too. I'm not always right, but I always read your real numbers.", {
      open: go.to("now.chip"),
      notHere: (x) =>
        x.c
          ? "What now? sits in my strip, where my lines appear over the panel. Right now a line or a step of mine stands in its place; once that's done, the chip comes back."
          : "What now? arrives with your company, in my strip over the panel. Until then, I'm right here on the home choice.",
    }),
    say(
      (x) =>
        `Every button carries a line from me saying what it does: hover with a mouse, or hold a finger on it. Every screen has a Back. Before a press that can't be undone, or one spending over ${fig.pct(x.cfg.guard.confirmShareOfCash)} of your cash, a card shows what it costs and asks once.`,
    ),
    ask("Your truck is quiet and you can't tell what it needs. What's the quickest help?", [
      right("Ask What now?", "That's the one. It reads your company's own figures and offers a button that goes straight there."),
      wrong("Pause the game while I read up.", "A test world pauses, but the live world never does: its clock runs for everyone. What now? is quicker anyway."),
      wrong("Press buttons until something happens.", "Brave! Hover or hold first instead: every button says what it does before anything happens."),
    ]),
  ],
});
