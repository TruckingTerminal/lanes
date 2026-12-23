import { ask, fig, flow, go, lesson, right, say, show, wrong } from "../../kit.js";

/** A share as a percent with one decimal where it has one (fig.pct rounds 1.5% to 2%). */
const pct1 = (v: number): string => `${+(v * 100).toFixed(1)}%`;

/**
 * 7.4: leases in and out: the lessor's extra trucks, another carrier's tractor by the week, offering your own, and handing
 * the lessor's back. No do step: each lease binds for a term. Figures from x.cfg.
 */
export const LEASES = lesson({
  id: "leases",
  course: "growing",
  title: "Leases, in and out",
  aim: "Lease a truck in or offer one out knowing the rent, the term and who can end it.",
  minutes: 4,
  wiki: "player-leases",
  steps: [
    say("Two kinds of lease run here. The lessor's: the game's own leasing company, which put you in your first truck and leases more once you own one. And player leases: one carrier renting a spare tractor to another by the week, for a set term. Same word, two deals.", {
      mood: "wave",
      picture: flow(["Owner", "Lessee"], ["rents a tractor to"], "The owner keeps the title"),
    }),
    show("dealer.floor.lease", "The Lease floor holds both: the lessor's trucks, with a deposit and a weekly rent, and tractors other carriers offer by the week, each with its rent and its term.", {
      open: go.to("dealer.floor.lease"),
      notHere: "This would be the Dealer's Lease floor. The Dealer opens the moment you can afford your first truck, or when I bring it up. Take this step again then.",
      mood: "point",
    }),
    show(
      "dealer.lease",
      (x) => {
        const l = x.cfg.freeEntry.leases;
        return l.byValue.enabled
          ? `Lease takes a deposit of ${fig.pct(l.byValue.depositShare)} of the truck's value now, paid back when it goes back. The lessor then takes ${fig.pct(x.cfg.costs.npcLeaseShareOfGross)} of each load, and at least ${pct1(l.byValue.weeklyShareOfValue)} of the value a week, for ${l.minTermDays} days at least. It needs a truck you own, and a driver for its seat.`
          : `Lease takes the lessor's truck for at least ${l.minTermDays} days, at a weekly rent of at least ${fig.fd(l.minWeeklyFd)} FD. It needs a truck you own, and a driver for its seat.`;
      },
      {
        open: go.to("dealer.lease"),
        notHere: (x) => `Lease stands under one of the lessor's trucks on the Dealer's Lease floor. It opens once you own a truck, up to ${x.cfg.freeEntry.leases.maxPerCompany} at a time, while the lessor has trucks free. In a boom it may have none.`,
      },
    ),
    say((x) => {
      const p = x.cfg.assets.playerLeases;
      const hold = p.cashBacked ? `Taking another carrier's tractor needs ${p.takeWeeks} weeks' rent in hand, and binds you for its whole term. ` : "Taking another carrier's tractor binds you for its whole term. ";
      return `${hold}It joins your fleet where it stands, and needs a trailer of yours or a rental. Its rent is due every week, hauling or not, and handing it back early costs every week left.`;
    }),
    show(
      "yard.offerLease",
      (x) => {
        const p = x.cfg.assets.playerLeases;
        const cap = p.cashBacked ? ` The rent can be at most ${fig.pct(p.maxWeeklyShareOfValue)} of the tractor's value a week.` : "";
        return `On a truck you own, standing at a hub, you can offer it for lease.${cap} Its driver steps down and its trailer stays in your yard. Only the carrier who takes it can end it, even past its term, so offer a truck you can spare.`;
      },
      {
        open: go.to("yard.offerLease"),
        notHere: (x) =>
          `Offer for lease stands on the card of a truck you own, idle or parked at a hub, while you run more than one.${x.cfg.equipmentFinance.lenderHoldsTruck ? " A truck with a loan on it can't go out until the loan is paid." : ""} Come back when you have a spare.`,
      },
    ),
    show(
      "truck.returnLease",
      (x) =>
        `Return lease hands one of the lessor's trucks back. It opens once the lease's ${x.cfg.freeEntry.leases.minTermDays} days are up and the truck stands idle. The deposit comes back; the driver stays on with no truck, and a trailer of yours hooked to it goes too. It can't be undone, so I show the terms first.`,
      {
        open: go.to("truck.returnLease"),
        notHere: (x) => `Return lease stands on the card of a truck leased from the lessor, once it's idle and past the lease's ${x.cfg.freeEntry.leases.minTermDays} days. None of yours is there today.`,
      },
    ),
    ask("You took another carrier's tractor, and a slow week comes with weeks still left on the term. What does handing it back now cost?", [
      right("Every week left on the term, at its rent.", "That's it. The term is the real price of a lease, so add up all of it before you take one."),
      wrong("Nothing, as long as it's idle.", "Idle lets you hand it back, but inside the term the weeks left are still owed."),
      wrong("One week's rent, as a fee.", "Kinder than the truth. Inside the term, every week that's left is owed, a part week counted whole."),
    ]),
  ],
});
