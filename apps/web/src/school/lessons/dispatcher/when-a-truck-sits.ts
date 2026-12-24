import { ask, fig, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/**
 * 3.8: a truck that sits (W: O8, when-a-truck-sits). What sitting costs (costs.idleFuelGalPerDay × fuel.baseFd at each day's
 * end, labor.driver.perDiemFd after a full day away, the week's bills), why it sits (truckSits.ts whySits), the ways out on the
 * sat truck's card (ui/SitsUI.tsx: ways.book, ways.run, ways.runHome) and the ways-out card (ui/WaysOut.tsx), and the truck's
 * own Send to (truck.sendTo). The reach widens and the floor eases as it sits (lessons 3.2, 3.3).
 */
/** dispatcher.limits.cashFloor: a truck its owner drives, its pay kept by the company, moves to a floor on the load's cash cost once it has sat (standingOrders.ts dispatcherFloorBasis), not the card's break-even. */
const cashOn = (x: Ctx): boolean => x.cfg.dispatcher.limits.enabled && x.cfg.dispatcher.limits.cashFloor?.enabled === true && x.cfg.labor.owner.drawStays;

export const WHEN_A_TRUCK_SITS = lesson({
  id: "when-a-truck-sits",
  course: "dispatcher",
  title: "When a truck sits",
  aim: "Read why a truck isn't moving, and get it rolling again by the cheapest of three ways.",
  minutes: 4,
  wiki: "when-a-truck-sits",
  steps: [
    say("Sooner or later a truck delivers somewhere and nothing that pays wants it. It sits. That's normal in trucking. What matters is knowing why, and choosing early between waiting, a cheap load out, and driving empty to a better town. Each costs something.", {
      mood: "wave",
      picture: worked(
        [
          { label: "Idle fuel, a day", value: (x) => `${fig.fd(x.cfg.costs.idleFuelGalPerDay * x.cfg.fuel.baseFd)} FD`, tone: "bad" },
          { label: "Per diem, a day away", value: (x) => `${fig.fd(x.cfg.labor.driver.perDiemFd)} FD`, tone: "bad" },
          { label: "The week's bills", value: "as if it ran", tone: "bad" },
        ],
        undefined,
        "What a sitting truck still costs",
      ),
    }),
    say("Read the reason first: an idle truck's card names it. Nothing in reach within its empty miles. The best load ends outside your home region. It loses money even at the most its poster pays. It pays, but under your floor. Or your bids are losing. Each needs a different fix.", { mood: "point" }),
    show(["ways.book", "ways.bid", "ways.order", "ways.run", "ways.runHome"], "Once a truck has sat a day, its card offers up to three ways out, each saying what it does and costs: your own move on the load it names, booked or bid by your hand, which passes none of your dispatcher's rules; the one rule holding it; and a run. I show the figures once more before any goes.", {
      open: go.tab("fleet"),
      notHere: "The ways out show on a truck's card once it has gone a day with no load. None of yours has. When one does, the Truck tab says so, and this step will point at them.",
    }),
    show(["ways.run", "ways.runHome"], "Or a run: drive empty to a town where loads pay this truck, or home. Each line gives the empty miles, what it costs and how many loads would pay from there. You confirm before it rolls.", {
      open: go.waysOut(),
      notHere: "The runs out of town show for an idle truck, at the head of its board. No truck of yours is idle with a run to offer now. Once one is free, take this step again.",
    }),
    show("truck.sendTo", "And an idle truck's card has Send to: an empty run to the town you pick, its miles, cost and loads beside it. Fuel costs money, so you see the price first. Pick it when the town at the other end is worth the miles.", {
      open: go.to("truck.sendTo"),
      notHere: "Send to sits on an idle truck's card, among its other buttons. No truck of yours is idle and free to go now. When one is, this step finds it.",
    }),
    say((x) => `Meanwhile the rules bend on their own: the longer a truck sits, the farther its dispatcher looks and the less it asks, down to break-even${cashOn(x) ? ", or a load's cash cost for a truck you drive" : ""}. A truck that has sat three days needs a far better load to catch up, so decide on day one.`, { mood: "idle" }),
    ask("A truck has sat a day, and its card says the best load pays under your floor. Which fix fits?", [
      right("Book that load by hand, or lower the floor a step.", "Yes. The load is there; only your floor stands in the way. Your own booking passes no rule, and a lower floor lets the dispatcher take it."),
      wrong("Raise the empty miles.", "That's the fix for nothing in reach. Here the loads are in reach; they pay under your floor."),
      wrong("Run it empty across the map.", "Possible, but every empty mile pays nothing, and a load that's right here would get it moving for less."),
    ]),
  ],
});
