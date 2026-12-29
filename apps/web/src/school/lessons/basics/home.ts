import { opensCityByCity } from "../../../localfreight.js";
import type { Ctx } from "../../kit.js";
import { ask, fig, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/** The home city's name, or null before a company has one. */
const homeName = (x: Ctx): string | null => (x.w && x.c ? (x.w.net.hubs[x.c.homeHub]?.name ?? null) : null);
/** What a step says where the home choice is behind the player: their company already has its home. */
const chosen = (x: Ctx, what: string): string => {
  const home = homeName(x);
  return home
    ? `${what} You already have a home. It's ${home}, and it stays your home for good.${x.live ? "" : " Start a new test world to see this screen again."}`
    : `${what} It's on the first screen you see when you start a new company.`;
};

/** An edge on the bid's score out of 100, as points. */
const pts = (edge: number): string => {
  const n = Math.round(edge * 100);
  return `+${fig.n(n)} ${n === 1 ? "point" : "points"}`;
};

/** 1.3: why the home city matters, on the screen where it's chosen, before a company exists. Figures from the config. */
export const HOME = lesson({
  id: "home",
  course: "basics",
  title: "Choosing your home",
  aim: "Know what a home city gives you and what it costs you, and how to read a city's card before you pick one.",
  minutes: 4,
  wiki: "home-hub",
  steps: [
    say(
      (x) =>
        `Your home city is where your company lives, and it's for good. You can't move later. Your first truck starts there. Shippers within ${fig.n(x.cfg.map.nearbyRadiusMi)} miles of it give your bids a little extra credit, and some loads near it are held for local carriers first. Everywhere else, you're from out of town.`,
      { mood: "wave" },
    ),
    say("A poster scores each bid out of 100, and being local adds a few points. How many depends on how crowded the city is, meaning how many carriers are based there for the freight it has. The fewer there are, the bigger your edge as a local.", {
      picture: worked(
        [
          { label: "Crowded city", value: (x) => pts(x.cfg.homeBase.preference * x.cfg.homeBase.preferenceClamp[0]), tone: "plain" },
          { label: "A fair share", value: (x) => pts(x.cfg.homeBase.preference), tone: "accent" },
          { label: "Few carriers", value: (x) => pts(x.cfg.homeBase.preference * x.cfg.homeBase.preferenceClamp[1]), tone: "good" },
        ],
        undefined,
        "A local's edge on a load near home",
      ),
    }),
    say(
      (x) =>
        `Home costs something, too. Every truck after your first pays weekly yard rent there. The base is ${fig.fd(x.cfg.homeBase.yardPerTruckWeek)} FD, and the city's size and how crowded it is move it up or down. Each city's card shows the figure. Your first truck parks for free. What you pay to insure trucks you own also depends on where home is.`,
    ),
    show("hub.pick", (x) => `These are my three picks among the starter cities${opensCityByCity(x.cfg) ? " open today" : ""}. Each one has a line that says what it's like. Tap one, and the map flies there. Then you pick a name. All hubs, below them, lists every city with its card. Nothing is final until the very last tap, so look around.`, {
      open: go.to("hub.pick"),
      notHere: (x) => chosen(x, "This is where you'd see my three starter cities and pick a home."),
      mood: "point",
    }),
    show("hub.startHere", "This is a city's card. Who's here tells you how crowded it is. Fewer carriers means a bigger edge and cheaper yards. What it costs to live here shows the rent and the insurance. See the board shows today's loads. Press Start here to go on and name your company.", {
      open: go.to("hub.startHere"),
      notHere: (x) => chosen(x, "This would be a city's card, with Start here at the bottom, for picking a home."),
    }),
    show("field.name", "Last, you pick a name. My suggestion is waiting in gray. Type your own, or leave the box empty to use mine. The button under it says Start at and your city's name, and it opens the company. That's the only tap here you can't take back. After that, we find your first load.", {
      open: go.to("field.name"),
      notHere: (x) => chosen(x, "This is the box where a new company gets its name."),
    }),
    ask("You have two starter cities to choose from. One is huge and crowded. The other is quieter, with few carriers. You'll run one truck. Which one should be home?", [
      right("I'd read both cards first. The quieter one may well be better.", "That's how I'd do it. A quiet city gives you a bigger local edge and cheaper yards. Make sure it has freight going out, too."),
      wrong("The biggest city, always.", "You'd get more loads, sure. You'd also get more rivals, a smaller edge and pricier yards. Read the cards before you decide."),
      wrong("It doesn't matter much. I can move later.", "Home is for good, I'm afraid. You can't move later, so two minutes with the cards now is time well spent."),
    ]),
  ],
});
