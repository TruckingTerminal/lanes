import { ask, fig, go, lesson, right, say, show, timeline, wrong } from "../../kit.js";

/**
 * 2.11: what a market thinks of you. Standing with a market's shippers (engine standing.ts, config standing): ten tiers, what
 * counts, the weekly review and the perks. Figures from the config (x.cfg); no rate figure.
 */

export const STANDING = lesson({
  id: "standing",
  course: "market",
  title: "Standing",
  aim: "Know how a market's shippers rate you, what raises and lowers that rating, and what you get at each step up.",
  minutes: 5,
  wiki: "standing",
  steps: [
    say("Shippers remember who shows up. In each market, they keep score on the carriers that haul their own loads. That score is your standing with that market. You earn it one load at a time, one market at a time, and it gets you things a newcomer can't have. Shippers are like cats: loyal, eventually.", { mood: "wave" }),
    say(
      (x) => {
        const s = x.cfg.standing;
        const h = s.hits;
        return `Only a market's own freight counts. Those are loads its shippers post themselves or send you on contract, not a broker's. Over the last ${fig.n(s.windowDays)} days, each delivered load adds one, a short trip adds less, and a contract load adds ${fig.n(s.contractWeight)}. A cargo claim, a no-show or a release takes off ${fig.n(h.noShow)}, and a late load ${fig.n(h.late)}.`;
      },
    ),
    show("more.tile.standing", "Standing has its own screen, under More. It shows up after the first time you deliver a shipper's own load on time.", {
      open: go.to("more.tile.standing"),
      notHere: "This is where Standing would be, under More. It shows up after the first time you deliver a load on time that a shipper posted itself. Come back to this step after that.",
      mood: "point",
    }),
    say("There are ten tiers in three bands: Approved, Preferred and Core. Each tier needs a number of loads, and from the third tier up, a share of them has to be on time. You're reviewed every Sunday, and you move one tier at most. If you've earned it, you go up. If you've slipped, you get a notice first.", {
      picture: timeline(
        [
          { at: (x) => x.cfg.standing.perks.dockTier, label: "Dock priority" },
          { at: (x) => x.cfg.standing.perks.netTier, label: "Paid sooner" },
          { at: (x) => x.cfg.standing.perks.firstCallTier, label: "First call" },
          { at: (x) => x.cfg.standing.perks.contractTier, label: "Contracts first" },
          { at: (x) => x.cfg.standing.perks.dedicatedTier, label: "Dedicated lane" },
        ],
        "What each tier opens",
      ),
    }),
    say(
      (x) =>
        `Your standing slips if you stay away. You drop a tier for every ${fig.n(x.cfg.standing.decayWeeks)} weeks without a load from that market, but you get a warning first. So pick a few markets near home and keep hauling their freight. Five markets that know you are better than fifty that forgot you.`,
    ),
    show("standing.ladder", "Open a market's card to see its ladder. It shows all ten tiers, where you are now, what the next tier asks for and how close you are, and the perks you have.", {
      open: go.to("standing.ladder"),
      notHere: "This would be a market's ladder, on the Standing screen. It shows up once you have some standing with a market. Deliver a few loads for one market's shippers and come back.",
    }),
    show("standing.how", "And if you ever want a refresher, this section explains how standing works in a few plain lines.", {
      open: go.to("standing.how"),
      notHere: "This would be how standing works, on the Standing screen. That screen shows up after the first time you deliver a shipper's own load on time.",
    }),
    show("standing.callOpen", (x) => `From tier ${fig.n(x.cfg.standing.perks.firstCallTier)}, a market calls you first. When it has a new load of its own and you have a free truck nearby, it holds the load for you until the next round clears. You'll see it above the board as First call. Open it to book or bid, or pass on it.`, {
      open: go.board(),
      notHere: (x) => `This would be a first call, above the board. You start getting them at tier ${fig.n(x.cfg.standing.perks.firstCallTier)} with a market. Keep delivering on time for one market, and the phone will ring.`,
    }),
    ask("You're at tier 6 with a city's shippers, and your truck misses a pickup there. What happens?", [
      right("The no-show comes off my score. If that puts me under what my tier needs, I'm put on notice, then drop a tier.", "Right. One bad week won't sink you. If you get your score back up before the next review, you keep the tier."),
      wrong("Nothing. Standing only goes up.", "It goes both ways. A no-show takes off as much as a cargo claim, and you can drop a tier at the review."),
      wrong("I lose my standing with every market.", "Each market keeps its own score, so only that city's shippers mark you down. The one thing that wipes it out everywhere is liquidation, when your company is shut down and sold off."),
    ]),
  ],
});
