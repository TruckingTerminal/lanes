import { ask, did, doIt, fig, go, lesson, right, say, show, timeline, wrong, type Ctx } from "../../kit.js";

/**
 * 3.2: the floor and the bid price (W: D2, standing-orders). The floor is break-even plus the owner's margin (standingOrders.ts
 * floorRate); it eases as a truck sits (bookNow.desperation); the bid price is "what loads usually clear near, plus …"
 * (priceLoad, clearsNear), never under the floor, never over the ceiling. Save writes the orders (ui/panels/Dispatcher.tsx
 * save): with the switch off they are set aside for the switch, so did.floor() sees a change only while it bids.
 */
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " If you only have one truck, the card opens once you've booked or bid on a load by hand." : "");
/** A one-truck company whose dispatcher still waits for the first load by hand (standingOrders.ts ordersWaitForHand). */
const waiting = (x: Ctx): boolean =>
  !!x.w && !!x.c && x.cfg.freeEntry.firstBidByHand && x.c.firstHandBidDay === null && (x.w.trucksByCompany.get(x.c.id)?.length ?? 0) <= 1;

export const FLOOR_AND_BID = lesson({
  id: "floor-and-bid",
  course: "dispatcher",
  title: "The floor and the bid",
  aim: "Set the least a load has to pay for your dispatcher to take it, and know how that floor eases and where it bids at a round.",
  minutes: 4,
  wiki: "standing-orders",
  steps: [
    // dispatcher.backhaul: with the cheap way out ticked, the backhaul rule may take a load under the truck's floor
    // (standingOrders.ts backhaulOn, backhaulFloorOf); without the rule the cheap way out only eases the floor itself.
    say((x) => `The floor is the least a load has to pay, and it's the most important number on your dispatcher's card. Set it too high, and your trucks sit while the bills come in. Set it too low, and they run hard for very little. ${x.cfg.dispatcher.backhaul?.enabled === true ? "Your dispatcher won't take a load under it unless you allow the cheap way out." : "Your dispatcher never takes a load under it, no matter what."}`, { mood: "wave" }),
    show("desk.floor", "How picky sets your floor, as a margin over break-even. Break-even is what it costs this truck to haul a load, including the empty miles to its pickup. At +10, a load has to pay a tenth more than it costs.", {
      open: go.to("desk.floor"),
      notHere: (x) => `The floor is on your dispatcher's card, under your trucks on the Truck tab. It isn't showing yet.${desk(x)} Until then, all you'll see on the card is its switch.`,
    }),
    show("desk.floorSlide", "The slider sets the same number. Under it, the card counts the loads in reach that pay your floor right now, at their Book now price. If it says none, your floor is above today's market.", {
      open: go.to("desk.floorSlide"),
      notHere: (x) => `The floor's slider is under the number on the dispatcher's card, which isn't showing yet.${desk(x)}`,
    }),
    say(
      (x) => {
        const k = x.cfg.bookNow.desperation;
        return `A fixed floor strands trucks in quiet towns, so yours eases. After ${k.idleHours} hours with no load, the margin's gone. It also eases once a driver has been out over ${k.awayAfterDays} days. At home, it eases ${k.atHomeMult === 0.5 ? "half" : fig.pct(k.atHomeMult)} as far. ${x.cfg.dispatcher.limits.enabled ? (x.cfg.dispatcher.limits.cashFloor?.enabled === true && x.cfg.labor.owner.drawStays ? "It stops at break-even, or a load's cash cost for a truck you drive, unless you allow the cheap way out." : "It stops at break-even, unless you allow the cheap way out.") : "A truck headed for a busier market can go a little under break-even."}`;
      },
      {
        picture: timeline(
          [
            { at: 0, label: "Free: your margin" },
            { at: (x) => x.cfg.bookNow.desperation.idleHours / 2, label: "Half of it" },
            { at: (x) => x.cfg.bookNow.desperation.idleHours, label: "Break-even" },
          ],
          "A truck away from home, with no load",
        ),
      },
    ),
    show("desk.bidPct", (x) => `The bid price is under More rules. At a round, the dispatcher bids near what loads like this usually clear at, plus this number.${x.cfg.dispatcher.limits.enabled && x.cfg.dispatcher.limits.bookNowFirst?.enabled ? " It never goes under your floor or a load's Book now," : " It never goes under your floor,"} and never over the poster's ceiling, the most it will pay. Set it higher, and you earn more per load but win fewer.`, {
      open: go.to("desk.bidPct"),
      notHere: (x) => `The bid price is under More rules on the dispatcher's card, which isn't showing yet.${desk(x)}`,
    }),
    show("desk.save", "Nothing you change counts until you press Save. The dispatcher follows the saved rules from its next check of the board. If you have a change you haven't saved, the card says so, right above this button.", {
      open: go.to("desk.save"),
      notHere: (x) => `Save is at the bottom of the dispatcher's card, which isn't showing yet.${desk(x)}`,
    }),
    doIt(
      (x) =>
        `Set a floor you'd defend out loud, then press Save. It changes the standing orders (the rules your dispatcher follows) for every truck. It doesn't cost anything, and you can change it back the same way.${waiting(x) ? " Your card opens once you've booked or bid on a load by hand, and this step waits until then." : " If the dispatcher is off, your change waits until you switch it on, and so does this step."}`,
      {
        open: go.desk(),
        target: "desk.save",
        done: did.floor(),
        doneSay: "Saved. From its next check, the dispatcher asks for that much over break-even, and less as a truck sits. Watch what it does for a day before you change it again.",
        showMe: {
          say: "This is Save. It saves the floor and the other rules above it for every truck, starting with the dispatcher's next check. Defaults, next to it, puts back the rules a new company starts with. It asks you once first.",
          target: "desk.save",
          notHere: (x) => `Save is at the bottom of the dispatcher's card, under your trucks on the Truck tab. It isn't showing yet.${desk(x)}`,
        },
      },
    ),
    ask("Your trucks keep sitting, and the card says none of the loads in reach pay your floor. What do you try first?", [
      right("Lower the floor a step.", "Yes. The market is under your floor today. One step down lets the dispatcher work, and you can raise it again when rates climb."),
      wrong("Raise the bid price under More rules.", (x) => `That asks for more at a round, so you win less often. The dispatcher still ${x.cfg.dispatcher.backhaul?.enabled === true ? "goes under the floor only by the cheap way out" : "never bids under the floor"}. The floor is what's holding your trucks back.`),
      wrong("Switch the dispatcher off and wait.", "Then nobody bids while you're away, and the trucks keep sitting. The floor does ease by itself, but only after hours of nothing."),
    ]),
  ],
});
