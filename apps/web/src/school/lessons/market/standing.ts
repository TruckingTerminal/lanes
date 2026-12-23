import { ask, fig, go, lesson, right, say, show, timeline, wrong } from "../../kit.js";

/**
 * 2.11: what a market thinks of you. Standing with a market's shippers (engine standing.ts, config standing): ten tiers, what
 * counts, the weekly review and the perks. Figures from the config (x.cfg); no rate figure.
 */

export const STANDING = lesson({
  id: "standing",
  course: "market",
  title: "Standing",
  aim: "Know how a market's shippers rate you, what lifts and lowers it, and what each step up opens.",
  minutes: 5,
  wiki: "standing",
  steps: [
    say("Shippers remember who shows up. Each market's shippers keep a scorecard on the carriers that haul their own loads: your standing with that market. It's earned one load at a time, market by market, and it opens doors a newcomer can't get through. Shippers are like cats: loyal, eventually.", { mood: "wave" }),
    say(
      (x) => {
        const s = x.cfg.standing;
        const h = s.hits;
        return `Only a market's own freight counts: loads its shippers post or send on contract, not a broker's. Over the last ${fig.n(s.windowDays)} days, each load delivered counts one, a short one less, a contract load ${fig.n(s.contractWeight)}. A cargo claim, no-show or release takes off ${fig.n(h.noShow)}; a late load ${fig.n(h.late)}.`;
      },
    ),
    show("more.tile.standing", "Standing has its own screen under More. It appears after your first on-time delivery of a shipper's own load.", {
      open: go.to("more.tile.standing"),
      notHere: "This is where Standing would be, under More. It appears after your first on-time delivery of a load a shipper posted itself. Take this step again after that one.",
      mood: "point",
    }),
    say("There are ten tiers in three bands: Approved, Preferred and Core. Each tier asks for a number of loads, and from the third up a share of them on time. Every Sunday's review moves you at most one tier: up when you're past the next floors, down after a notice when you've slipped under yours.", {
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
        `Standing slips if you stay away: a tier down for every ${fig.n(x.cfg.standing.decayWeeks)} weeks without a load from that market, with a warning first. So pick a few markets near home and keep hauling their freight. Five markets that know you beat fifty that have forgotten you.`,
    ),
    show("standing.ladder", "Each market's card opens its ladder: the ten tiers, where you stand, the next tier's floors against yours, and the perks you hold.", {
      open: go.to("standing.ladder"),
      notHere: "This would be a market's ladder, on the Standing screen. It shows once your standing with some market is on the move. Deliver a few loads for one market's shippers and come back.",
    }),
    show("standing.how", "And this fold says how standing works in a few plain lines, if you want them again later.", {
      open: go.to("standing.how"),
      notHere: "This would be how standing works, on the Standing screen. That screen appears after your first on-time delivery of a shipper's own load.",
    }),
    show("standing.callOpen", (x) => `From tier ${fig.n(x.cfg.standing.perks.firstCallTier)}, a market calls you first: a fresh load of its own, held for your free truck nearby until the next clearing. It shows above the board as First call. Open it to book or bid, or pass.`, {
      open: go.board(),
      notHere: (x) => `This would be a first call, above the board. They come from tier ${fig.n(x.cfg.standing.perks.firstCallTier)} with a market. Keep delivering on time for one market and it'll ring.`,
    }),
    ask("You're at tier 6 with a city's shippers, and your truck misses a pickup there. What happens?", [
      right("The no-show is taken off my score; under the floor, I'm put on notice, then slip a tier.", "Right. One bad week doesn't end it: get back over the floor before the next review and you keep the tier."),
      wrong("Nothing: standing only goes up.", "It goes both ways. A no-show takes off as much as a claim, and a tier can slip at the review."),
      wrong("I lose my standing with every market.", "Standing is market by market. Only that city's shippers mark you down. Liquidation is what wipes it everywhere."),
    ]),
  ],
});
