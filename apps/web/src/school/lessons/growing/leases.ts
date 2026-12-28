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
  aim: "Lease a truck from someone, or lease out one of yours, knowing the rent, the term and who can end the deal.",
  minutes: 4,
  wiki: "player-leases",
  steps: [
    say("There are two kinds of lease here. The first comes from the lessor, the game's own leasing company. It put you in your first truck and leases you more once you own one. The second is a player lease, where one carrier rents a spare tractor to another by the week for a set term. Same word, two deals.", {
      mood: "wave",
      picture: flow(["Owner", "Lessee"], ["rents a tractor to"], "The owner keeps the title"),
    }),
    show("dealer.floor.lease", "The Lease floor has both kinds. The lessor's trucks come with a deposit and a weekly rent. Tractors from other carriers rent by the week, and each one shows its rent and its term.", {
      open: go.to("dealer.floor.lease"),
      notHere: "This would be the Dealer's Lease floor. The Dealer opens as soon as you can afford your first truck, or when I bring it up. Come back to this step then.",
      mood: "point",
    }),
    show(
      "dealer.lease",
      (x) => {
        const l = x.cfg.freeEntry.leases;
        return l.byValue.enabled
          ? `This leases the truck. You put down ${fig.pct(l.byValue.depositShare)} of its value today as a deposit, and get it back when you return the truck. The lessor takes ${fig.pct(x.cfg.costs.npcLeaseShareOfGross)} of each load's pay, and at least ${pct1(l.byValue.weeklyShareOfValue)} of the truck's value a week, for at least ${l.minTermDays} days. You need a truck you own and a driver for this one.`
          : `This leases the truck from the lessor for at least ${l.minTermDays} days, at a weekly rent of at least ${fig.fd(l.minWeeklyFd)} FD. You need a truck you own and a driver for this one.`;
      },
      {
        open: go.to("dealer.lease"),
        notHere: (x) => `The Lease button is under each of the lessor's trucks on the Dealer's Lease floor. It opens once you own a truck. You can lease up to ${x.cfg.freeEntry.leases.maxPerCompany} at a time, as long as the lessor has trucks left. In a boom it may not have any.`,
      },
    ),
    say((x) => {
      const p = x.cfg.assets.playerLeases;
      const hold = p.cashBacked ? `To take another carrier's tractor, you need ${p.takeWeeks} weeks' rent on hand. You're in for the whole term. ` : "When you take another carrier's tractor, you're in for the whole term. ";
      return `${hold}It joins your fleet where it's parked, and it needs a trailer, yours or a rental. The rent is due every week, even if the truck sits. If you hand it back early, you still owe the weeks that are left.`;
    }),
    show(
      "yard.offerLease",
      (x) => {
        const p = x.cfg.assets.playerLeases;
        const cap = p.cashBacked ? `, for up to ${fig.pct(p.maxWeeklyShareOfValue)} of the tractor's value a week` : "";
        return `If a truck you own is at a hub, you can offer it for lease here${cap}. Its driver gets out, and its trailer stays in your yard. Only the carrier who takes it can end the lease, even after the term ends. So offer a truck you can spare.`;
      },
      {
        open: go.to("yard.offerLease"),
        notHere: (x) =>
          `Offer for lease is on the card of a truck you own, when it's idle or parked at a hub and you run more than one truck.${x.cfg.equipmentFinance.lenderHoldsTruck ? " If the truck has a loan on it, you have to pay off the loan first." : ""} Come back when you have a spare.`,
      },
    ),
    show(
      "truck.returnLease",
      (x) =>
        `Return lease sends a truck back to the lessor. It opens once the lease's ${x.cfg.freeEntry.leases.minTermDays} days are up and the truck is idle. You get your deposit back, and the driver stays on without a truck. If your own trailer is hooked to it, you lose that too. You can't undo this, so I'll show you the terms first.`,
      {
        open: go.to("truck.returnLease"),
        notHere: (x) => `Return lease is on the card of a truck you lease from the lessor, once it's idle and past the lease's ${x.cfg.freeEntry.leases.minTermDays} days. None of your trucks has it today.`,
      },
    ),
    ask("You took another carrier's tractor. Now business is slow, and there are still weeks left on the term. What does it cost to hand it back now?", [
      right("The rent for every week left on the term.", "That's it. The real price of a lease is the whole term, so add it all up before you take one."),
      wrong("Nothing, as long as it's idle.", "It has to be idle before you can hand it back. But if the term isn't over, you still owe the weeks that are left."),
      wrong("One week's rent, as a fee.", "I wish they were that nice. Before the term is over, you owe every week that's left, and a partial week counts as a whole one."),
    ]),
  ],
});
