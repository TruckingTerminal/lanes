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
  aim: "Find out why a truck isn't moving, and get it rolling again the cheapest of three ways.",
  minutes: 4,
  wiki: "when-a-truck-sits",
  steps: [
    say("Sooner or later, a truck delivers somewhere, and nothing there pays enough to take. So it sits. That's normal in trucking. What matters is knowing why, and deciding early what to do. You can wait, take a cheap load out, or drive empty to a better town. Each one costs you something.", {
      mood: "wave",
      picture: worked(
        [
          { label: "Idle fuel, per day", value: (x) => `${fig.fd(x.cfg.costs.idleFuelGalPerDay * x.cfg.fuel.baseFd)} FD`, tone: "bad" },
          { label: "Per diem, each day away", value: (x) => `${fig.fd(x.cfg.labor.driver.perDiemFd)} FD`, tone: "bad" },
          { label: "The week's bills", value: "as if it ran", tone: "bad" },
        ],
        undefined,
        "What a sitting truck still costs",
      ),
    }),
    say("Read the reason first. It's on an idle truck's card. There may be nothing in reach within its empty miles. The best load may end outside your home region, lose money even at the most its poster pays, or pay less than your floor. Or your bids may be losing. Each reason needs a different fix.", { mood: "point" }),
    show(["ways.book", "ways.bid", "ways.order", "ways.run", "ways.runHome"], "Once a truck has sat for a day, its card offers up to three ways out, and says what each does and costs. You can book or bid on the load it names, whatever your dispatcher's rules say. You can change the rule that's holding it. Or you can run empty. I'll show you the numbers before anything happens.", {
      open: go.tab("fleet"),
      notHere: "The ways out show up on a truck's card once it has gone a day without a load. None of yours has. When one does, the Truck tab says so, and this step will point to them.",
    }),
    show(["ways.run", "ways.runHome"], "Another way out is a run. You drive empty to a town where loads pay this truck, or you go home. Each line shows the empty miles, what the run costs, and how many loads would pay from there. Nothing rolls until you confirm it.", {
      open: go.waysOut(),
      notHere: "The runs out of town show up for an idle truck, at the top of its board. None of your trucks is idle with a run to offer right now. Once one is free, take this step again.",
    }),
    show("truck.sendTo", "An idle truck's card also has Send to. It sends the truck empty to a town you pick, and it shows you the miles, the cost and the loads there. Fuel costs money, so you see the price first. Use it when the town at the other end is worth the drive.", {
      open: go.to("truck.sendTo"),
      notHere: "Send to is on an idle truck's card, with its other buttons. None of your trucks is idle and free to go right now. When one is, this step will find it.",
    }),
    say((x) => `Meanwhile, the rules ease up on their own. The longer a truck sits, the farther its dispatcher looks and the less it asks for, down to break-even${cashOn(x) ? ", or a load's cash cost for a truck you drive" : ""}. A truck that has sat for three days needs a much better load to catch up, so decide on day one.`, { mood: "idle" }),
    ask("A truck has sat for a day, and its card says the best load pays less than your floor. What's the right fix?", [
      right("Book that load by hand, or lower the floor a step.", "Yes. The load is there, and only your floor is in the way. Your dispatcher's rules don't stop you from booking it yourself, and a lower floor lets the dispatcher take it."),
      wrong("Raise the empty miles.", "That's the fix when nothing is in reach. These loads are in reach. They pay less than your floor."),
      wrong("Run it empty across the map.", "You could, but empty miles don't pay anything. A load that's right here would get it moving for less."),
    ]),
  ],
});
