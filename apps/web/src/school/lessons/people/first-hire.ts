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
  aim: "Find a driver in the hiring hall, see what pay they ask for, and put them in an empty seat.",
  minutes: 5,
  wiki: "hiring-and-keeping",
  steps: [
    say("A truck only earns with someone behind the wheel. Your first truck has you. The day a second truck arrives, it needs a driver, because a truck with an empty seat earns nothing while its bills keep coming. So let's find you a person.", {
      mood: "wave",
      picture: flow(["Empty seat", "Hire", "Truck rolls"], ["you pick", "loads pay"], "A seat filled"),
    }),
    show(["staff.seatHire", "staff.hire"], "This is Staff, under More. An empty seat shows its best candidate at the top, and the hiring hall below lists everyone who's looking for work. Each card shows their skill, the pay they ask for and about what that comes to in a week. Hire shows the weekly cost and asks once before anything happens.", {
      open: go.more("staff"),
      notHere: "This would be the hiring hall on Staff, under More. Staff opens when you get your second truck, or as soon as one of your trucks has no driver. Until then, you're the whole crew.",
      mood: "point",
    }),
    show("staff.terms", "Terms opens a candidate's details: their record, the truck they'd drive and the pay you're offering. What they ask for is already filled in. They won't take a cent less, but a little more gets them off to a happier start.", {
      open: go.to("staff.terms"),
      notHere: "Terms shows on a candidate when one of your trucks has an open seat. All your trucks have drivers right now, so there's nothing to set terms for. Get another truck from the Dealer and you'll see it.",
    }),
    show("staff.seatPick", "Do you already have a driver with no truck? Their Pay, seat, let go section lets you pick a truck for them, and Drive it puts them in the seat. That way there's no new hire and no new wage.", {
      open: go.to("staff.seatPick"),
      notHere: "This picks a truck for one of your drivers who doesn't have one. None of your drivers is waiting for a seat right now, which is how it should be.",
    }),
    say(
      (x) => {
        const lab = x.cfg.labor;
        const [lo, hi] = lab.pool.personal;
        const floor = lab.payFloorShareOfMarket > 0 ? ` There's a pay floor: you can't pay anyone ${lab.payFloorAllStaff === true ? "on your staff" : "driving for you"} under ${fig.pct(lab.payFloorShareOfMarket)} of their market pay. It matters later, when skill or the market climbs past pay you set months ago.` : "";
        return `Market pay goes up with skill. People ask for anywhere from ${fig.pct(1 - lo)} under it to ${fig.pct(hi - 1)} over, depending on temperament, and nobody takes less than their ask.${floor}`;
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
      return `You pay a driver for every mile they drive, loaded or empty, and office staff by the week. If you let someone go within ${h.severanceWithinDays} days of hiring them, you owe severance: ${h.severanceWeeks} weeks of ${of}, with a driver's week counted as ${fig.n(h.milesPerWeek)} miles. After that, you owe nothing. Let go shows the total first.`;
    }),
    doIt(
      (x) =>
        !x.c
          ? "Once your company is running and one of your trucks has no driver, this is where you'd fill the seat. There's no seat to fill yet, so pick Just show me."
          : emptySeat(x) || emptyAtStart.length > 0
            ? "One of your trucks has no driver. On its Empty seat card, read the candidate's weekly pay, then press Hire. I'll show you the weekly cost, and any bus fare to bring them in, before you spend anything."
            : "All your trucks have drivers, so there's no seat to fill today. I'd never ask you to hire someone for practice. Pick Just show me, and come back the day a truck needs a driver.",
      {
        open: go.more("staff"),
        target: ["staff.seatHire", "staff.hire"],
        done: seatFilled(),
        doneSay: "Seat filled. If they're coming in by bus, the seat is held and they take it when they arrive. Their card is with your people now, mood and all. Say hello. They like that.",
        showMe: {
          say: "This is where you fill a seat: press Hire on an Empty seat card, or on a card in the hall. It shows the weekly cost and asks once. A truck with a driver can take loads. A truck without one only costs you money.",
          target: ["staff.seatHire", "staff.hire"],
          notHere: "Hire is on Staff, under More, which opens when you get your second truck or when a truck has no driver. You don't have a seat to fill yet, so there's nothing to show.",
        },
      },
    ),
    ask("A driver in the hall asks for a little more than you hoped. What can you offer?", [
      right("What they ask for, or more.", "Right. The offer starts at what they ask for, and anything over that puts them in a better mood on day one. Mood is what keeps people."),
      wrong("A bit less, to see if they'll take it.", "Nobody here haggles down. They'll refuse any offer below what they ask for, and the box won't take it anyway."),
      wrong("The pay floor. It's the least I'm allowed to pay.", "The floor is the least you can pay anyone. A new hire still wants what they ask for, and that's always above the floor."),
    ]),
    say("That's your first hire. Match the driver to the truck: put your best people on your most expensive trucks and your hardest routes. The cheapest driver is rarely the cheapest choice.", { mood: "laugh" }),
  ],
});
