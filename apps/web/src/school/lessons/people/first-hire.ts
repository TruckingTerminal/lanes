import { crewed } from "@lanes/engine";
import { seatHeld } from "../../../busui.js";
import { ask, doIt, fig, flow, go, lesson, right, say, show, worked, wrong, type Check, type Ctx } from "../../kit.js";

/** A driver's pay a mile, as the Staff screen writes it (labor.ts fmtPay). */
const perMile = (x: number): string => `${x.toFixed(2)} FD/mi`;
/** The trucks without a driver when the do step began (its check's start), so its words still read right once the seat is filled. */
let emptyAtStart: number[] = [];
/** The player's trucks (none where there is no world). */
const trucksOf = (x: Ctx) => (x.w && x.c ? (x.w.trucksByCompany.get(x.c.id) ?? []) : []);
/** A truck of the player's with no driver in its seat now. */
const emptySeat = (x: Ctx): boolean => trucksOf(x).some((t) => !crewed(t) && t.status !== "listed" && t.status !== "retired");
/**
 * The seat filled: a truck that had no driver at the step's start has one now, or its seat is held for a hire riding the bus
 * to it (labor.busToTruck: a driver let go in another city lately rides in first, the seat held, taken on arrival). Reads only.
 */
const seatFilled = (): Check<number[]> => ({
  id: "seatFilled",
  start: (x) => (emptyAtStart = trucksOf(x).filter((t) => !crewed(t)).map((t) => t.id)),
  done: (x, was) => !!x.w && trucksOf(x).some((t) => was.includes(t.id) && (crewed(t) || seatHeld(x.w!, t))),
});

/** 5.1: seat a driver. The hire is a do step only where a truck already stands without a driver, and says what it costs first. */
export const FIRST_HIRE = lesson({
  id: "first-hire",
  course: "people",
  title: "Your first hire",
  aim: "Find a driver in the hiring hall, read what they ask, and put them in an empty seat.",
  minutes: 5,
  wiki: "hiring-and-keeping",
  steps: [
    say("A truck earns only with someone behind the wheel. Your first one has you. The day a second truck arrives, it needs a driver, and a truck with an empty seat earns nothing while its bills keep coming. So let's find you a person.", {
      mood: "wave",
      picture: flow(["Empty seat", "Hire", "Truck rolls"], ["you pick", "loads pay"], "A seat filled"),
    }),
    show(["staff.seatHire", "staff.hire"], "This is Staff, under More. An empty seat shows its best candidate on top; the hiring hall below lists everyone looking for work. Each card gives skill, what they ask and about a week of it. Hire shows the weekly cost and asks once before anything happens.", {
      open: go.more("staff"),
      notHere: "This would be the hiring hall on Staff, under More. Staff opens with your second truck, or as soon as a truck of yours stands without a driver. Until then, you're the whole crew.",
      mood: "point",
    }),
    show("staff.terms", "Terms opens a candidate's details: their record, the truck they'd drive and the pay you offer. Their ask is filled in already. They won't take a cent less, and a little more buys a happier start.", {
      open: go.to("staff.terms"),
      notHere: "Terms shows on a candidate while a truck of yours has an open seat. Every truck has its driver now, so there's nothing to set terms for. A second truck from the Dealer brings it.",
    }),
    show("staff.seatPick", "Already have a driver with no truck? Their Pay, seat, let go fold picks a truck for them, and Drive it seats them. No new hire, no new wage.", {
      open: go.to("staff.seatPick"),
      notHere: "This picks a truck for a driver of yours who has none. Nobody of yours is waiting for a seat now, which is how it should be.",
    }),
    say(
      (x) => {
        const lab = x.cfg.labor;
        const [lo, hi] = lab.pool.personal;
        const floor = lab.payFloorShareOfMarket > 0 ? ` And nobody ${lab.payFloorAllStaff === true ? "on your staff" : "driving for you"} may be paid under ${fig.pct(lab.payFloorShareOfMarket)} of their market pay: the pay floor. It bites later, when skill or the market rises past pay you set months ago.` : "";
        return `Market pay rises with skill. Each person asks it, from ${fig.pct(1 - lo)} under to ${fig.pct(hi - 1)} over by temperament, and nobody takes less than their ask.${floor}`;
      },
      {
        picture: worked(
          [
            { label: "Least skilled", value: (x) => perMile(x.cfg.labor.driver.payPerMile[0]), tone: "plain" },
            { label: "Most skilled", value: (x) => perMile(x.cfg.labor.driver.payPerMile[1]), tone: "plain" },
            { label: "The wage index", value: (x) => `×${x.cfg.labor.wageIndex.range[0].toFixed(2)} to ×${x.cfg.labor.wageIndex.range[1].toFixed(2)}`, tone: "accent" },
          ],
          undefined,
          "A driver's market pay",
        ),
      },
    ),
    say((x) => {
      const h = x.cfg.labor.hiring;
      const of = h.severanceFromPeak === true ? "the most you paid them" : "their pay";
      // labor.ts severance: a driver's week is hiring.milesPerWeek at their pay, not the ~FD/wk the cards show (a month's miles).
      return `What a hire costs: a driver is paid for every mile they drive, loaded or empty, and the office staff by the week. Let someone go within ${h.severanceWithinDays} days of hiring and you owe severance: ${h.severanceWeeks} weeks of ${of}, a driver's week counted at ${fig.n(h.milesPerWeek)} miles; after that, nothing. Let go shows the sum first.`;
    }),
    doIt(
      (x) =>
        !x.c
          ? "Once your company is running and a truck of yours stands without a driver, this is where you'd fill its seat. Nothing to hire for yet: pick Just show me."
          : emptySeat(x) || emptyAtStart.length > 0
            ? "A truck of yours stands without a driver. On its Empty seat card, read the candidate's pay a week, then press Hire. I'll show the weekly cost, and any bus fare to bring them in, before anything is spent."
            : "Every truck of yours has a driver, so there's no seat to fill today. I never ask you to hire for practice: pick Just show me, and come back the day a truck stands empty.",
      {
        open: go.more("staff"),
        target: ["staff.seatHire", "staff.hire"],
        done: seatFilled(),
        doneSay: "Seat filled. If they're riding the bus in, the seat is held and they take it on arrival. Their card now stands with your people, mood and all. Say hello. They like that.",
        showMe: {
          say: "This is where a seat gets filled: Hire on an Empty seat card, or on a card in the hall. It shows the weekly cost and asks once. A truck with a driver can take loads; one without only costs.",
          target: ["staff.seatHire", "staff.hire"],
          notHere: "Hire stands on Staff, under More, which opens with your second truck or a truck without a driver. Nothing to hire for yet, so nothing to show.",
        },
      },
    ),
    ask("A driver in the hall asks a little more than you hoped. What can you offer?", [
      right("Their ask, or more.", "Right. The offer starts at their ask, and anything over it buys a better mood on day one. Mood is what keeps people."),
      wrong("A bit less, and see if they bite.", "Nobody here haggles down. An offer under the ask is refused, and the box won't take it anyway."),
      wrong("The pay floor: it's the least I'm allowed.", "The floor is the least anyone may be paid. A new hire still wants their ask, which is always above it."),
    ]),
    say("That's a first hire. Pick for the truck: your best people on your dearest trucks and hardest lanes. The cheapest driver is rarely the cheapest choice.", { mood: "laugh" }),
  ],
});
