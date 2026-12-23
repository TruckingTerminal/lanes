import type { Ctx } from "../../kit.js";
import { ask, fig, go, lesson, right, say, show, worked, wrong } from "../../kit.js";

/** The home city's name, or null before a company has one. */
const homeName = (x: Ctx): string | null => (x.w && x.c ? (x.w.net.hubs[x.c.homeHub]?.name ?? null) : null);
/** What a step says where the home choice is behind the player: their company already has its home. */
const chosen = (x: Ctx, what: string): string => {
  const home = homeName(x);
  return home
    ? `${what} You chose already: home is ${home}, and it stays home for good.${x.live ? "" : " Start a new test world to see this screen again."}`
    : `${what} It's on the first screen of a new company, before the company has a name.`;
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
  aim: "Know what a home city gives you and costs you, and read a city's card before you pick one.",
  minutes: 4,
  wiki: "home-hub",
  steps: [
    say(
      (x) =>
        `Your home city is where your company lives, for good: there's no moving day. Your first truck starts there. Shippers within ${fig.n(x.cfg.map.nearbyRadiusMi)} miles of it favour your bids, and some loads near it are held for local carriers first. Out on the road, everyone's a visitor.`,
      { mood: "wave" },
    ),
    say("That favour is a few points on the score a poster gives each bid, out of 100. How many depends on crowding: the fewer carriers based in a city for its freight, the bigger a local's edge.", {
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
        `Home costs something too. Each truck past your first pays weekly yard rent there: a base of ${fig.fd(x.cfg.homeBase.yardPerTruckWeek)} FD, scaled by the city's size and how crowded it is. Each city's card gives its figure. Your first truck parks free. Insurance on trucks you own is priced by where they're kept, so it follows home as well.`,
    ),
    show("hub.pick", "These are my three picks among the starter cities open today. Each says in a line what it's like. Tap one and the map flies there, on to naming. All hubs, below them, lists every city with its card. Nothing is final until the very last tap, so look around.", {
      open: go.to("hub.pick"),
      notHere: (x) => chosen(x, "This is where my three starter cities stand, on the screen where a home is picked."),
      mood: "point",
    }),
    show("hub.startHere", "A city's card. Who's here says how crowded it is: few carriers means a bigger edge and cheaper yards. What it costs to live here gives the rent and the insurance. See the board shows its loads today. Start here moves on to naming.", {
      open: go.to("hub.startHere"),
      notHere: (x) => chosen(x, "This is a city's card, with Start here at its foot, where a home is picked."),
    }),
    show("field.name", "Last, the name. My suggestion waits in grey: type your own, or leave the box empty and mine it is. Start at your city, under it, opens the company. That tap is the only final one, and then we find your first load.", {
      open: go.to("field.name"),
      notHere: (x) => chosen(x, "This is the box where a new company gets its name."),
    }),
    ask("Two starter cities: one huge and crowded, one quieter with few carriers. You'll run one truck. Which is home?", [
      right("Read both cards first. The quieter one may well be better.", "That's how I'd do it. A quiet city gives a bigger local edge and cheaper yards; check that its freight leaves, too."),
      wrong("The biggest city, always.", "More loads, yes, and more rivals, a smaller edge and dearer yards. Worth reading the cards before you decide."),
      wrong("It hardly matters; I can move later.", "Home is for good, I'm afraid. There's no moving day, so two minutes with the cards now is time well spent."),
    ]),
  ],
});
