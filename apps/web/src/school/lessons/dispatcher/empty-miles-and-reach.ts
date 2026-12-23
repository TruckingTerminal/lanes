import { ask, did, doIt, fig, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/**
 * 3.3: how far empty (W: D3, the-owners-limits). The bid order's maxDeadheadMi is the dispatcher's reach (read at most
 * dispatcher.limits.reach.capMi); with reach on, it widens once a truck has gone bookNow.desperation.idleHours with no load,
 * by reach.perDay of the figure a day to reach.capMult times it, never past capMi (dispatcherLimits.ts reachMult, reachMi).
 * The empty miles to a pickup are in each load's break-even (standingOrders.ts trueBreakEven).
 */
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " A one-truck company's card opens up after its first load by hand." : "");
/** A one-truck company whose dispatcher still waits for the first load by hand (standingOrders.ts ordersWaitForHand). */
const waiting = (x: Ctx): boolean =>
  !!x.w && !!x.c && x.cfg.freeEntry.firstBidByHand && x.c.firstHandBidDay === null && (x.w.trucksByCompany.get(x.c.id)?.length ?? 0) <= 1;
/** reach.capMi binds a person's figure only with the limits and the reach on (dispatcherLimits.ts orderEmptyMi, reachMi). */
const capOf = (x: Ctx): number | null => (x.cfg.dispatcher.limits.enabled && x.cfg.dispatcher.limits.reach.enabled ? (x.cfg.dispatcher.limits.reach.capMi ?? null) : null);
/** A new dispatcher's empty miles, and its reach after `hours` with no load (as the wiki's D3 works it). */
const own = (x: Ctx): number => Math.min(x.cfg.dispatcher.limits.defaultEmptyMi ?? x.cfg.board.reloadDeadheadMi, capOf(x) ?? Infinity);
const reachAt = (x: Ctx, hours: number): number => {
  const r = x.cfg.dispatcher.limits.reach;
  const over = hours - x.cfg.bookNow.desperation.idleHours;
  const mult = r.enabled && over > 0 ? Math.min(r.capMult, 1 + (r.perDay * over) / 24) : 1;
  const cap = r.capMi ?? null; // the widened limit stops at capMi whatever the limits (dispatcherLimits.ts reachMi)
  return cap === null ? own(x) * mult : Math.min(own(x) * mult, Math.max(own(x), cap));
};
/** reach.enabled widens a person's figure whatever the limits (dispatcherLimits.ts reachMult). */
const widens = (x: Ctx): boolean => x.cfg.dispatcher.limits.reach.enabled;

export const EMPTY_MILES_AND_REACH = lesson({
  id: "empty-miles-and-reach",
  course: "dispatcher",
  title: "Empty miles and reach",
  aim: "Choose how far your dispatcher may send a truck empty to a pickup, and know how that reach grows while a truck sits.",
  minutes: 3,
  wiki: "the-owners-limits",
  steps: [
    say("Every mile a truck drives empty to a pickup burns fuel and pays nothing. That cost is already inside each load's break-even, so a long reach never makes a poor load look good. It only lets the dispatcher see more loads. The question is how much more you want it to see.", { mood: "wave" }),
    show("desk.empty", (x) => `How far empty: the furthest your dispatcher may send a truck empty to reach a pickup.${capOf(x) !== null ? ` Whatever you type, it stops at ${fig.n(capOf(x)!)} miles.` : ""}${x.cfg.dispatcher.limits.enabled ? " Your own hand reaches at least as far, so booking by hand you see all it sees." : ""}`, {
      open: go.to("desk.empty"),
      notHere: (x) => `How far empty sits on your dispatcher's card, under your trucks on the Truck tab. It isn't drawn yet.${desk(x)}`,
    }),
    show("desk.emptySlide", "The slider moves it in steps of ten miles. Under it, the card counts the loads on the board within that distance of the truck right now. Slide it and watch the count: that's what the dispatcher would see.", {
      open: go.to("desk.emptySlide"),
      notHere: (x) => `The slider sits under How far empty on the dispatcher's card, which isn't drawn yet.${desk(x)}`,
    }),
    say(
      (x) => {
        const r = x.cfg.dispatcher.limits.reach;
        return widens(x)
          ? `A truck that sits gets a longer arm. After ${x.cfg.bookNow.desperation.idleHours} hours with no load, its reach grows by ${r.perDay === 1 ? "your figure again" : `${fig.pct(r.perDay)} of your figure`} each further day, up to ${fig.n(r.capMult)} times it${r.capMi ? `, never past ${fig.n(r.capMi)} miles` : ""}. The moment it books a load, the reach is back to yours.`
          : "In this world the reach stays at your figure however long a truck sits. A truck with nothing in reach waits for you, or for a rule that moves it.";
      },
      {
        picture: worked(
          [
            { label: "Just free", value: (x) => `${fig.n(reachAt(x, 0))} mi` },
            { label: (x) => `After ${fig.n(x.cfg.bookNow.desperation.idleHours / 24 + 1)} days`, value: (x) => `${fig.n(reachAt(x, x.cfg.bookNow.desperation.idleHours + 24))} mi` },
            { label: "At most", value: (x) => `${fig.n(reachAt(x, 24 * 60))} mi`, tone: "accent" },
          ],
          undefined,
          (x) => `A new dispatcher's ${fig.n(own(x))} mi`,
        ),
      },
    ),
    doIt(
      (x) =>
        `Set how far empty, then press Save. It changes the standing orders for every truck, spends nothing, and you can set it back the same way.${waiting(x) ? " Your card opens after your first load by hand; until then this step waits." : " Saved with the dispatcher off, it waits for the switch, and so does this step."}`,
      {
        open: go.desk(),
        target: ["desk.emptySlide", "desk.empty"],
        done: did.emptyMiles(),
        doneSay: "Saved. From its next look the dispatcher reads loads that far from each truck, farther for a truck that sits.",
        showMe: {
          say: "This is How far empty. Slide it or type a figure, then Save at the foot of the card. Shorter wastes less fuel; longer finds more loads.",
          target: ["desk.emptySlide", "desk.empty"],
          notHere: (x) => `How far empty sits on your dispatcher's card, under your trucks on the Truck tab. It isn't drawn yet.${desk(x)}`,
        },
      },
    ),
    ask("You double the empty miles. What happens to a load with a long empty run to its pickup?", [
      right("Its empty miles count in its break-even, so it still has to pay the floor.", "Exactly. A longer reach lets the dispatcher see the load. Whether it takes it is still the floor's call, empty miles and all."),
      wrong("It gets taken first: far loads pay best.", "Not by themselves. Every empty mile raises that load's break-even, so a far pickup has to pay more to clear the floor."),
      wrong("Nothing: the dispatcher ignores empty miles.", "It counts every one. They're inside the break-even each load card shows, and the dispatcher prices on that same figure."),
    ]),
  ],
});
