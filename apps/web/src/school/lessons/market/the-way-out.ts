import { RELOAD_FAIR_AT, RELOAD_GOOD_AT } from "@lanes/engine";
import { MILES, slowTown } from "../../../wiki/slowtown.js";
import { ask, did, doIt, fig, flow, go, lesson, right, say, show, worked, wrong, type Ctx } from "../../kit.js";

/**
 * 2.5 (docs batch W90): the way out of a slow town (W: M18, headhauls-and-backhauls). The Headhaul and Backhaul mark
 * (standingOrders.ts loadHaul: the two towns' Reload words), the Reload word (freight.ts reloadGrade: RELOAD_GOOD_AT,
 * RELOAD_FAIR_AT), why the load out pays less (freight.ts refRate), the three ways out weighed at
 * bookNow.desperation.opportunityFdPerDay (bestExitHub's measure), the Cheap way out box both ways (dispatcher.backhaul:
 * backhaulOn, backhaulFloorOf; off: dispatcherLimits.ts cheapOutBelow) and the cash floor both ways
 * (dispatcher.limits.cashFloor). Every figure is the wiki's worked example (wiki/slowtown.ts), read from the config.
 */

/** FD a mile to the cent. */
const rate = (v: number): string => v.toFixed(2);
/** Whole FD, the sign left off. */
const fd = (v: number): string => fig.fd(Math.abs(v));
/** Days, and loads per truck, to a tenth. */
const days = (v: number): string => v.toFixed(1);
const num1 = days;

const bhOn = (x: Ctx): boolean => x.cfg.dispatcher.backhaul?.enabled === true;
const cashOn = (x: Ctx): boolean => x.cfg.dispatcher.limits.enabled && x.cfg.dispatcher.limits.cashFloor?.enabled === true && x.cfg.labor.owner.drawStays;
const more = (x: Ctx): string => fig.pct(x.cfg.bookNow.desperation.betterBy - 1);

/** A board step's not-here words: before a company there's no truck at all, so say what brings one. */
const board = (busy: string) => (x: Ctx): string =>
  x.c ? busy : "There's no company yet, so no truck and no board. Pick a home and name your company: your truck waits there with a board of loads. Then take this step again.";
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " A one-truck company's card opens up after its first load by hand." : "");

export const THE_WAY_OUT = lesson({
  id: "the-way-out",
  course: "market",
  title: "The way out of a slow town",
  aim: "Read a load's Headhaul or Backhaul mark and its Reload word, say why the load out pays less, weigh waiting against a cheap load, and find the box that lets your dispatcher take one.",
  minutes: 5,
  wiki: "headhauls-and-backhauls",
  steps: [
    say("Two trucking words today. The headhaul is the loaded run into a town that takes in more freight than it ships. The backhaul is the run back out. Into a slow town like that, shippers pay well, because they know the way out is thin. Out of it, every waiting truck wants the same few loads, so they pay less.", {
      mood: "wave",
      picture: flow(["Busy town", "Slow town", "Busy town"], ["headhaul: pays well", "backhaul: pays less"], "A round trip into a slow town"),
    }),
    say(
      (x) => {
        const T = slowTown(x.cfg);
        return `Same ${fig.n(MILES)} miles, both ways. In my example the load into the slow town opens at ${rate(T.into.bookNow)} FD a mile, the load out at ${rate(T.out.bookNow)}. The load out starts where loads are few for many trucks, and ends where reloading is easy, so it carries little toward an empty run after. That's the discount.`;
      },
      {
        picture: worked(
          [
            { label: "Into the slow town", value: (x) => `${rate(slowTown(x.cfg).into.bookNow)} FD/mi`, tone: "good" },
            { label: "Out of it", value: (x) => `${rate(slowTown(x.cfg).out.bookNow)} FD/mi`, tone: "bad" },
          ],
          undefined,
          "Book now as each load opens",
        ),
      },
    ),
    show(
      "sheet.route",
      `On a load's sheet, "Reload at" says how easily a truck reloads where the load ends: good from ${RELOAD_GOOD_AT}, fair from ${RELOAD_FAIR_AT}, poor under that. Beside it sits a mark: Backhaul when that word is better than the pickup town's, Headhaul when it's worse, nothing when they match.`,
      {
        open: go.loadSheet("sheet.route"),
        notHere: board("Reload at stands at the foot of a load's Route, on its sheet. No truck of yours is free for a load right now, so no sheet is open. Once one comes free, or is nearly done, take this step again."),
        mood: "point",
      },
    ),
    say("So a Backhaul never ends at poor, and a Headhaul never at good. No mark doesn't mean no difference: two fair towns can still be far apart. The board shows the mark too, small, on a load's card. Read the mark, then the word, then the rate."),
    say(
      (x) => {
        const T = slowTown(x.cfg);
        const card = T.cardFd < 0 ? `, though the load card calls it ${fd(T.cardFd)} FD under break-even` : "";
        return `Stuck in a slow town, a truck has three ways out. Wait: about ${days(T.waitHere)} days for a load. Drive ${fig.n(MILES)} miles empty: ${fd(T.emptyRunFd)} FD from cash, no pay. Take the cheap backhaul: in my example it ${T.addsFd >= 0 ? "adds" : "takes"} ${fd(T.addsFd)} FD${card}.`;
      },
      {
        picture: worked(
          [
            { label: "Wait", value: (x) => `${days(slowTown(x.cfg).waitHere)} days`, tone: "bad" },
            { label: "Drive empty", value: (x) => `−${fd(slowTown(x.cfg).emptyRunFd)} FD`, tone: "bad" },
            { label: "Take the backhaul", value: (x) => `${slowTown(x.cfg).addsFd >= 0 ? "+" : "−"}${fd(slowTown(x.cfg).addsFd)} FD`, tone: "good" },
          ],
          undefined,
          (x) => `A slow town at ${num1(slowTown(x.cfg).slowOdds)} loads per truck, a busy one at ${num1(slowTown(x.cfg).busyOdds)}`,
        ),
      },
    ),
    say((x) => {
      const T = slowTown(x.cfg);
      const take = T.ways.take.totalFd;
      return `How to weigh them: count the cash, then the days the truck earns nothing, standing or driving empty. The game counts a truck's day at ${fig.n(x.cfg.bookNow.desperation.opportunityFdPerDay)} FD. Counted that way, waiting costs ${fd(T.ways.wait.totalFd)} FD, the empty run ${fd(T.ways.empty.totalFd)} FD, and the backhaul comes out ${take >= 0 ? "ahead" : "behind"} by ${fd(take)} FD.`;
    }),
    show(
      ["desk.cheapOut", "desk.cheapOutRule"],
      (x) =>
        bhOn(x)
          ? "Cheap way out to a busier market. Ticked, when no load in reach pays the least a truck will take, its floor, your dispatcher may take a cheap load into a town where it waits less. It asks the most that load will pay, and never loses more than an empty run there. Only for a truck with nothing booked."
          : `Cheap way out to a busier market. Ticked, a truck that has sat, or whose driver is long from home, may take a load up to ${fig.pct(x.cfg.dispatcher.limits.cheapOutShare)} under break-even, if it ends where loads per truck run at least ${more(x)} higher. A truck newly free, its driver not long from home, never goes under.`,
      { open: go.desk("desk.moreRules"), notHere: (x) => `Cheap way out sits under More rules on the dispatcher's card, which isn't drawn yet.${desk(x)}` },
    ),
    say((x) =>
      cashOn(x)
        ? `One more rule here: a truck you drive yourself, after ${fig.n(x.cfg.bookNow.desperation.idleHours)} hours with no load, is priced on the load's cash cost: fuel${x.cfg.costs.fuelTax.enabled ? " and its tax" : ""}, upkeep, repairs and tolls. Your own pay and the week's insurance are left out, so it takes any load that adds cash. Once it books, it's back on the card's break-even.`
        : "Your dispatcher prices every truck on the load card's break-even: fuel, the driver's pay, upkeep, insurance's share, repairs and tolls, over the miles to the pickup, the load and part of the empty run after. That's why a backhaul can look like a loss on the card and still put cash in the bank.",
    ),
    say(
      (x) => {
        const ahead = x.cfg.windows.enabled ? " You can line up the way out while the headhaul rolls." : "";
        return bhOn(x)
          ? `Here's where you beat any dispatcher. Its rule takes a cheap load only once the truck is free with nothing booked, and never goes back to a town already on its run.${ahead} You can read the next town's actual loads, and go back the day a town turns busy.`
          : `Here's where you beat any dispatcher. It goes under break-even only as far as its floor has eased${cashOn(x) ? " (for a truck you drive, after a day, down to the load's cash cost)" : ""}.${ahead} You can read the actual loads in the next town, and price both halves of a round trip before you take the first.`;
      },
      { mood: "point" },
    ),
    doIt("Your turn: open any load's sheet and find its Reload line. Does the load end somewhere busier than it starts, or slower? Looking books nothing.", {
      open: go.board(),
      target: ["board.card", "table.row"],
      done: did.openLoadSheet(),
      doneSay: "That's the habit: mark, word, rate, every time. It takes seconds and saves days.",
      showMe: {
        say: "A load's sheet ends its Route with Reload at: the word for where the load ends, and the Headhaul or Backhaul mark beside it where the load has one.",
        target: "sheet.route",
        notHere: board("Reload at stands on a load's sheet. No truck of yours is free for a load right now, so no sheet is open. Once one comes free, take this step again."),
      },
    }),
    ask("Your truck sits in a slow town. A backhaul toward a busy town pays under the card's break-even, but more than its own cash cost. Driving there empty pays nothing. Which usually wins?", [
      right("The backhaul: it adds a little cash and gets the truck out.", "Right. A loss on paper, but cash in the bank and days saved, and far better than an empty run. Truckers make that trade every week."),
      wrong("The empty run: no loss on paper.", "No load, no loss on paper, but every empty mile is paid from your cash. The backhaul pays for its own road and then some."),
      wrong("Wait for a load that pays break-even.", "It may come, days from now, and it's still a load out of a slow town. The days cost more than the discount."),
    ]),
    ask("Why does the load out of a slow town pay less than the load in?", [
      right("Few loads for many trucks there, and it ends where reloading is easy.", "Exactly. The price in paid for the way out; the price out is what a crowd of waiting trucks will take."),
      wrong("The shippers there are stingy.", "Shippers everywhere price the same way. It's the market: many trucks, few loads, and an easy reload at the other end."),
    ]),
  ],
});
