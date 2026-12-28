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
        `Meet your dispatcher, a hired hand with standing orders. The board holds its rounds at ${rounds(x)}. The dispatcher bids for your idle trucks at every one, even when you're asleep, at work, or you forgot. It does what its rules say. It can read the board, but it can't read your mind.`,
      { mood: "wave", picture: flow(["Your rules", "Its check", "Bid or book"], ["it reads", "then"], "How your dispatcher works") },
    ),
    say((x) =>
      x.cfg.freeEntry.firstBidByHand
        ? "It starts switched off. If you only have one truck, you always pick your first load by hand. After that, you can flip the switch whenever you like. At first, there's nobody at the desk but you, and your rules do the work while you're away. If you hire a dispatcher later, the same rules carry on."
        : "It starts switched off, and you can flip the switch whenever you like. At first, there's nobody at the desk but you, and your rules do the work while you're away. If you hire a dispatcher later, the same rules carry on.",
    ),
    show("needs.letBid", "When a truck sits through a round with the dispatcher off, its card tells you nobody is bidding for it. It also offers this button, Let the dispatcher bid. It opens a short sheet before anything changes.", {
      open: go.to("needs.letBid"),
      notHere:
        "This button shows up on an idle truck's card after it has sat through a round with the dispatcher off. None of your trucks is in that spot right now. The switch on the dispatcher's card, Bid for me while I'm away, opens the same sheet.",
    }),
    show("desk.bidForMe", "This is the switch, on your dispatcher's card under your trucks. The first time you turn it on, a short sheet asks you for two things. The home region is how far from home it can send your trucks. The floor is the least a load has to pay.", {
      open: go.fold("fleet", "desk.fold"),
      notHere: "The switch, Bid for me while I'm away, is on your dispatcher's card on the Truck tab. It's there once your company has its first truck.",
    }),
    say("Break-even is the pay that covers this truck's costs, including the empty miles to the pickup, and nothing more. Your floor is break-even plus the margin you pick. The region always allows a load that brings a truck closer to home, so a faraway truck works its way back. I like a floor I can defend out loud."),
    doIt(
      (x) =>
        `Flip the switch, pick a region and a floor, then press Let it bid. That sets your standing orders. It doesn't cost anything, and the same switch turns it off again.${waiting(x) ? " Yours starts bidding once you've booked or bid on a load by hand." : ""}`,
      {
        open: go.fold("fleet", "desk.fold"),
        target: ["limits.go", "desk.bidForMe"],
        done: did.dispatcherOn(),
        doneSay: "It's on. Starting with the next round, it bids for your idle trucks by those rules, and its card shows what it plans for each one.",
        showMe: {
          say: "The switch, Bid for me while I'm away, opens a sheet called Let the dispatcher bid. On that sheet, Let it bid saves your region and floor and turns the dispatcher on. It doesn't cost anything, and the same switch turns it off again whenever you like.",
          target: ["limits.go", "desk.bidForMe"],
          notHere: "The switch is on your dispatcher's card on the Truck tab, once your company has its first truck.",
        },
      },
    ),
    ask("Your dispatcher is on, and you see a load you like for one of your trucks. What now?", [
      right("Bid on it or book it by hand.", "Yes. While your bid waits for its round, the dispatcher leaves that truck alone, and it never touches a load you book by hand. You two never bid against each other."),
      wrong("Switch the dispatcher off first, or it'll bid against me.", "You don't need to. It leaves a truck alone while your bid is in. If you switch it off, nobody bids while you're away."),
      wrong("Leave it. The dispatcher knows best.", "It only knows its rules. A careful player can beat it by hand, and the rest of this course shows you how."),
    ]),
    say("That's the switch. How well your dispatcher does depends on the rules on its card. The next lessons go down that card one rule at a time, and they end with you outbidding it.", { mood: "laugh" }),
  ],
});
