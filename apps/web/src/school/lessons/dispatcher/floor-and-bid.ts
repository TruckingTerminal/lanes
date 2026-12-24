import { ask, did, doIt, fig, go, lesson, right, say, show, timeline, wrong, type Ctx } from "../../kit.js";

/**
 * 3.2: the floor and the bid price (W: D2, standing-orders). The floor is break-even plus the owner's margin (standingOrders.ts
 * floorRate); it eases as a truck sits (bookNow.desperation); the bid price is "what loads usually clear near, plus …"
 * (priceLoad, clearsNear), never under the floor, never over the ceiling. Save writes the orders (ui/panels/Dispatcher.tsx
 * save): with the switch off they are set aside for the switch, so did.floor() sees a change only while it bids.
 */
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " A one-truck company's card opens up after its first load by hand." : "");
/** A one-truck company whose dispatcher still waits for the first load by hand (standingOrders.ts ordersWaitForHand). */
const waiting = (x: Ctx): boolean =>
  !!x.w && !!x.c && x.cfg.freeEntry.firstBidByHand && x.c.firstHandBidDay === null && (x.w.trucksByCompany.get(x.c.id)?.length ?? 0) <= 1;

export const FLOOR_AND_BID = lesson({
  id: "floor-and-bid",
  course: "dispatcher",
  title: "The floor and the bid",
  aim: "Set the least a load must pay your dispatcher, know how it eases, and where it bids at a round.",
  minutes: 4,
  wiki: "standing-orders",
  steps: [
    // dispatcher.backhaul: with the cheap way out ticked, the backhaul rule may take a load under the truck's floor
    // (standingOrders.ts backhaulOn, backhaulFloorOf); without the rule the cheap way out only eases the floor itself.
    say((x) => `The floor is the most important number on your dispatcher's card. Too high and your trucks sit while the bills come in; too low and they run hard for very little. ${x.cfg.dispatcher.backhaul?.enabled === true ? "Your dispatcher takes no load under it, unless you allow the cheap way out." : "Your dispatcher never takes a load under it, whatever happens."}`, { mood: "wave" }),
    show("desk.floor", "How picky: this figure is your floor, as a margin over break-even. Break-even is this truck's cost to haul a load, the empty miles to its pickup counted. At +10, a load must pay a tenth more than it costs.", {
      open: go.to("desk.floor"),
      notHere: (x) => `The floor lives on your dispatcher's card, under your trucks on the Truck tab. It isn't drawn yet.${desk(x)} Until then the card shows only its switch.`,
    }),
    show("desk.floorSlide", "The slider sets the same figure. Under it the card counts the loads in reach that pay your floor right now, at their Book now price. If it says none, your floor is above today's market.", {
      open: go.to("desk.floorSlide"),
      notHere: (x) => `The floor's slider sits under the figure on the dispatcher's card, which isn't drawn yet.${desk(x)}`,
    }),
    say(
      (x) => {
        const k = x.cfg.bookNow.desperation;
        return `A fixed floor strands trucks in quiet towns, so it eases. With no load, the margin is gone after ${k.idleHours} hours; a driver over ${k.awayAfterDays} days from home eases it too; at home it eases ${k.atHomeMult === 0.5 ? "half" : fig.pct(k.atHomeMult)} as far. ${x.cfg.dispatcher.limits.enabled ? (x.cfg.dispatcher.limits.cashFloor?.enabled === true && x.cfg.labor.owner.drawStays ? "It stops at break-even, or a load's cash cost for a truck you drive, unless you allow the cheap way out." : "It stops at break-even, unless you allow the cheap way out.") : "A truck headed for a busier market may go a little under break-even."}`;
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
    show("desk.bidPct", (x) => `Under More rules: the bid price. At a round it bids near what loads like this usually clear at, plus this figure.${x.cfg.dispatcher.limits.enabled && x.cfg.dispatcher.limits.bookNowFirst?.enabled ? " Never under your floor or a load's Book now," : " Never under your floor,"} never over the poster's ceiling. Higher earns more a load and wins fewer.`, {
      open: go.to("desk.bidPct"),
      notHere: (x) => `The bid price sits under More rules on the dispatcher's card, which isn't drawn yet.${desk(x)}`,
    }),
    show("desk.save", "Nothing you change counts until Save. The dispatcher works by the saved rules from its next look at the board. A change not saved yet says so, right above this button.", {
      open: go.to("desk.save"),
      notHere: (x) => `Save sits at the foot of the dispatcher's card, which isn't drawn yet.${desk(x)}`,
    }),
    doIt(
      (x) =>
        `Set a floor you'd defend out loud, then press Save. It changes the standing orders for every truck, spends nothing, and you can set it back the same way.${waiting(x) ? " Your card opens after your first load by hand; until then this step waits." : " Saved with the dispatcher off, it waits for the switch, and so does this step."}`,
      {
        open: go.desk(),
        target: "desk.save",
        done: did.floor(),
        doneSay: "Saved. From its next look the dispatcher asks that much over break-even, easing as a truck sits. Watch what it does for a day before you change it again.",
        showMe: {
          say: "This is Save. It keeps the floor and the other rules above it, for every truck, from the dispatcher's next look. Defaults beside it puts back a new company's rules, after asking once.",
          target: "desk.save",
          notHere: (x) => `Save sits at the foot of the dispatcher's card, under your trucks on the Truck tab. It isn't drawn yet.${desk(x)}`,
        },
      },
    ),
    ask("Your trucks keep sitting, and the card under the floor says no loads in reach pay it. What do you try first?", [
      right("Lower the floor a step.", "Yes. The market is under your floor today. A step down lets the dispatcher work, and you can raise it again when rates climb."),
      wrong("Raise the bid price under More rules.", (x) => `That asks more at a round, so it wins less often, and it still ${x.cfg.dispatcher.backhaul?.enabled === true ? "bids under the floor only by the cheap way out" : "never bids under the floor"}. The floor is what's holding the trucks.`),
      wrong("Switch the dispatcher off and wait.", "Then nobody bids while you're away, and the trucks sit on. The floor eases by itself, but only after hours of nothing."),
    ]),
  ],
});
