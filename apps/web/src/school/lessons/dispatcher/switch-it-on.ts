import { ask, did, doIt, fig, flow, go, lesson, right, say, show, wrong, type Ctx } from "../../kit.js";

/**
 * 3.1: switching the dispatcher on (W: D1, you-vs-your-dispatcher). The dispatcher is a hired hand with standing orders: the
 * switch-on sheet (ui/LimitsUI.tsx) asks the home region and the floor, and Let it bid saves them. A one-truck company's
 * dispatcher waits for the first load by hand (freeEntry.firstBidByHand, standingOrders.ts ordersWaitForHand).
 */
/** A one-truck company whose dispatcher still waits for the first load by hand (standingOrders.ts ordersWaitForHand). */
const waiting = (x: Ctx): boolean =>
  !!x.w && !!x.c && x.cfg.freeEntry.firstBidByHand && x.c.firstHandBidDay === null && (x.w.trucksByCompany.get(x.c.id)?.length ?? 0) <= 1;
const rounds = (x: Ctx): string => x.cfg.time.boardRoundHours.map((h) => fig.hour(h)).join(" and ");

export const SWITCH_IT_ON = lesson({
  id: "switch-it-on",
  course: "dispatcher",
  title: "Switch it on",
  aim: "Switch your dispatcher on with a region and a floor you chose, and know what it will and won't do.",
  minutes: 4,
  wiki: "you-vs-your-dispatcher",
  steps: [
    say(
      (x) =>
        `Meet your dispatcher: a hired hand with standing orders. At ${rounds(x)} the board holds its rounds, and the dispatcher bids for your idle trucks at every one, while you sleep or work or forget. It does what its rules say. It reads the board, not your mind.`,
      { mood: "wave", picture: flow(["Your rules", "Its look", "Bid or book"], ["it reads", "then"], "How your dispatcher works") },
    ),
    say((x) =>
      x.cfg.freeEntry.firstBidByHand
        ? "It starts switched off. A one-truck company's first load is always yours to choose by hand; after that the switch is yours to flip. At first the desk is you, working by rules while you're away. Hire a dispatcher later and the same rules carry on."
        : "It starts switched off, and the switch is yours to flip. At first the desk is you, working by rules while you're away. Hire a dispatcher later and the same rules carry on.",
    ),
    show("needs.letBid", "When a truck sits through a round with the dispatcher off, its card says nobody is bidding for it, and offers this: Let the dispatcher bid. It opens a short sheet before anything changes.", {
      open: go.to("needs.letBid"),
      notHere:
        "This button turns up on an idle truck's card once it has sat through a round with the dispatcher off. None of yours is sitting like that now. The dispatcher card's switch, Bid for me while I'm away, opens the same sheet.",
    }),
    show("desk.bidForMe", "This is the switch, on your dispatcher's card under your trucks. The first time you flip it on, a short sheet asks two things: the home region, how far from home it may send your trucks, and the floor, the least a load must pay.", {
      open: go.fold("fleet", "desk.fold"),
      notHere: "The switch, Bid for me while I'm away, sits on your dispatcher's card on the Truck tab. It's there once your company has its first truck.",
    }),
    say("Break-even is the pay that covers this truck's costs and no more, empty miles to the pickup included; your floor is break-even plus the margin you pick. And a load that brings a truck nearer home always passes the region, so a truck far out works its way back. I like a floor I can say out loud and defend."),
    doIt(
      (x) =>
        `Flip the switch, pick a region and a floor, then press Let it bid. It sets your standing orders, spends nothing, and the same switch turns it off again.${waiting(x) ? " Yours starts after your first load by hand." : ""}`,
      {
        open: go.fold("fleet", "desk.fold"),
        target: ["limits.go", "desk.bidForMe"],
        done: did.dispatcherOn(),
        doneSay: "It's on. From the next round it bids for your idle trucks by those rules, and its card shows what it plans for each one.",
        showMe: {
          say: "The switch, Bid for me while I'm away, opens the sheet Let the dispatcher bid. Its Let it bid saves your region and floor and switches the dispatcher on. Nothing is spent, and the same switch turns it off again whenever you like.",
          target: ["limits.go", "desk.bidForMe"],
          notHere: "The switch sits on your dispatcher's card on the Truck tab, once your company has its first truck.",
        },
      },
    ),
    ask("Your dispatcher is on, and you spot a load you like for one of your trucks. What now?", [
      right("Bid or book it by hand.", "Yes. While your bid waits for its round, the dispatcher leaves that truck alone, and a load you book by hand is never touched. You two never bid against each other."),
      wrong("Switch the dispatcher off first, or it'll bid against me.", "No need. It steps back from a truck while your bid stands. Switch it off and nobody bids while you're away."),
      wrong("Leave it. The dispatcher knows best.", "It knows only its rules. A careful hand beats it, and the rest of this course is how."),
    ]),
    say("That's the switch. How good a hand it is depends on the rules on its card. The next lessons go down that card, one rule at a time, and end with you out-bidding it.", { mood: "laugh" }),
  ],
});
