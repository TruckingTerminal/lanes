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
  x.c ? busy : "You don't have a company yet, so there's no truck and no board. Pick a home and name your company, and your truck will be waiting there with a board full of loads. Then come back to this step.";
const desk = (x: Ctx): string => (x.cfg.freeEntry.firstBidByHand ? " If you only have one truck, the card opens once you've booked or bid on a load by hand." : "");

export const THE_WAY_OUT = lesson({
  id: "the-way-out",
  course: "market",
  title: "The way out of a slow town",
  aim: "Read a load's Headhaul or Backhaul mark and its Reload word, say why the load out pays less, decide between waiting and taking a cheap load, and find the box that lets your dispatcher take one.",
  minutes: 5,
  wiki: "headhauls-and-backhauls",
  steps: [
    say("You need two trucking words here. The headhaul is the loaded run into a town that takes in more freight than it ships. The backhaul is the run back out. Shippers pay well for loads into a slow town, because they know it's hard to get out. Loads out pay less, because every waiting truck wants the same few.", {
      mood: "wave",
      picture: flow(["Busy town", "Slow town", "Busy town"], ["headhaul: pays well", "backhaul: pays less"], "A round trip into a slow town"),
    }),
    say(
      (x) => {
        const T = slowTown(x.cfg);
        return `It's the same ${fig.n(MILES)} miles both ways. In my example, the load into the slow town opens at ${rate(T.into.bookNow)} FD a mile, and the load out opens at ${rate(T.out.bookNow)}. A lot of trucks want the few loads going out. And they end where the next load is easy to find, so they pay little toward an empty run afterward.`;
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
      `On a load's sheet, "Reload at" tells you how easily a truck finds another load where this one ends: good from ${RELOAD_GOOD_AT}, fair from ${RELOAD_FAIR_AT}, and poor below that. Next to it there may be a mark. Backhaul means that word is better than the pickup town's, and Headhaul means it's worse. If the two match, there's no mark.`,
      {
        open: go.loadSheet("sheet.route"),
        notHere: board("Reload at is at the bottom of a load's Route, on its sheet. None of your trucks is free for a load right now, so there's no sheet open. When one is free, or almost done with its job, come back to this step."),
        mood: "point",
      },
    ),
    say("So a Backhaul never ends in a poor town, and a Headhaul never ends in a good one. No mark doesn't mean there's no difference, because two fair towns can still be far apart. You'll also see the mark, in small print, on a load's card. Read the mark first, then the word, then the rate."),
    say(
      (x) => {
        const T = slowTown(x.cfg);
        const card = T.cardFd < 0 ? `, even though the load card says it's ${fd(T.cardFd)} FD under break-even` : "";
        return `If your truck is stuck in a slow town, you have three choices. Wait about ${days(T.waitHere)} days for a load. Drive ${fig.n(MILES)} miles empty, which costs ${fd(T.emptyRunFd)} FD in cash and pays nothing. Or take the cheap backhaul. In my example, that ${T.addsFd >= 0 ? "adds" : "costs you"} ${fd(T.addsFd)} FD${card}.`;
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
      return `Here's how to compare them. Count the cash, then the days the truck earns nothing, whether it's parked or driving empty. The game counts a truck's day as ${fig.n(x.cfg.bookNow.desperation.opportunityFdPerDay)} FD. Add it all up, and waiting costs ${fd(T.ways.wait.totalFd)} FD, the empty run costs ${fd(T.ways.empty.totalFd)} FD, and the backhaul comes out ${take >= 0 ? "ahead" : "behind"} by ${fd(take)} FD.`;
    }),
    show(
      ["desk.cheapOut", "desk.cheapOutRule"],
      (x) =>
        bhOn(x)
          ? "This is Cheap way out to a busier market. It's for a truck with nothing booked, when no load in reach pays enough for it. If it's checked, your dispatcher can take a cheap load to a town with a shorter wait. It asks the most that load will pay, and never loses more than an empty run there."
          : `This is Cheap way out to a busier market. It's for a truck that has sat, or whose driver has been away from home a long time. Check the box, and it can take a load up to ${fig.pct(x.cfg.dispatcher.limits.cheapOutShare)} under break-even, if there are at least ${more(x)} more loads per truck where it ends. Other trucks never go under.`,
      { open: go.desk("desk.moreRules"), notHere: (x) => `Cheap way out is under More rules on the dispatcher's card, and that card isn't on the screen yet.${desk(x)}` },
    ),
    say((x) =>
      cashOn(x)
        ? `There's one more rule. If a truck you drive yourself has had no load for ${fig.n(x.cfg.bookNow.desperation.idleHours)} hours, your dispatcher only looks at a load's cash cost: fuel${x.cfg.costs.fuelTax.enabled ? " and its tax" : ""}, upkeep, repairs and tolls. Your own pay and the week's insurance are left out, so it takes any load that adds cash. After it books, the card's break-even returns.`
        : "Your dispatcher prices every truck on the load card's break-even. That covers fuel, the driver's pay, upkeep, a share of insurance, repairs and tolls, for the miles to the pickup, the load, and part of the empty run after it. That's why a backhaul can look like a loss on the card and still put cash in the bank.",
    ),
    say(
      (x) => {
        const ahead = x.cfg.windows.enabled ? " You can line up the way out during the headhaul." : "";
        return bhOn(x)
          ? `Here's where you beat any dispatcher. Its rule only takes a cheap load once the truck has nothing booked, and it never goes back to a town already on its run.${ahead} You can see the actual loads in the next town, and go back when a town gets busy.`
          : `Here's where you beat any dispatcher. It only goes under break-even as far as its floor has come down${cashOn(x) ? " (for a truck you drive, to cash cost after a day)" : ""}.${ahead} You can see the actual loads in the next town, and price the round trip before you start it.`;
      },
      { mood: "point" },
    ),
    doIt("Your turn. Open any load's sheet and find its Reload line. Does the load end somewhere busier than where it starts, or somewhere slower? You're only looking, so nothing gets booked.", {
      open: go.board(),
      target: ["board.card", "table.row"],
      done: did.openLoadSheet(),
      doneSay: "That's the habit: mark, word, rate, every time. It takes a few seconds and saves you days.",
      showMe: {
        say: "On a load's sheet, the last thing in its Route is Reload at. It gives you the word for the town where the load ends, with the Headhaul or Backhaul mark next to it if the load has one.",
        target: "sheet.route",
        notHere: board("Reload at is on a load's sheet. None of your trucks is free for a load right now, so there's no sheet open. When one is free, come back to this step."),
      },
    }),
    ask("Your truck is sitting in a slow town. A backhaul to a busy town pays less than the card's break-even, but more than its own cash cost. Driving there empty pays nothing. Which one usually wins?", [
      right("The backhaul. It adds a little cash and gets the truck out.", "Right. It's a loss on paper, but it puts cash in the bank, saves you days, and beats an empty run by a mile. Truckers make that trade every week."),
      wrong("The empty run. There's no loss on paper.", "With no load, there's no loss on paper. But you pay for every empty mile out of your own cash. The backhaul pays for its own trip and then some."),
      wrong("Wait for a load that pays break-even.", "One may come along in a few days, but it'll still be a load out of a slow town. Those days cost you more than the cheap load does."),
    ]),
    ask("Why does a load out of a slow town pay less than a load in?", [
      right("Too many trucks want the few loads there, and those loads end where it's easy to reload.", "Exactly. The load in pays extra because it's hard to get back out. The load out pays whatever a crowd of waiting trucks will take."),
      wrong("The shippers there are stingy.", "Shippers set prices the same way everywhere. It's the market: a lot of trucks, a few loads, and an easy reload at the other end."),
    ]),
  ],
});
