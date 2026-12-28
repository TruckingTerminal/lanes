import { ask, go, lesson, right, say, show, timeline, worked, wrong } from "../../kit.js";
import type { Ctx } from "../../kit.js";

/**
 * 9.5: the unlock ladder. The first-load lock (tutorial.ts tabLocked), the screens that open as the company gets there and the
 * layers on the world's calendar (tabs.ts teasers; cfg.unlockLadder; engine ladder.ts), and More's dim tiles (ui/More.tsx).
 */
/** The ladder counts from the world's first day only in a staged beta: both switches on (engine ladder.ts ladderFrom). */
const ladderOn = (x: Ctx): boolean => x.cfg.unlockLadder.enabled && x.cfg.unlockLadder.beta.enabled;
const bizDay = (x: Ctx): number => x.cfg.unlockLadder.layers.businesses.afterDays;
const brkDay = (x: Ctx): number => x.cfg.unlockLadder.layers.brokerage.afterDays;

export const WHAT_OPENS_WHEN = lesson({
  id: "what-opens-when",
  course: "world",
  title: "What opens when",
  aim: "Know which screens open as your company grows and which open on the world's calendar, and what a dim tile tells you.",
  minutes: 4,
  wiki: "the-unlock-ladder",
  steps: [
    say("LANES doesn't put everything in front of you on day one. Some screens open when your own company gets there. Others open on the world's calendar, the same day for everyone. None of it is a prize to earn. It's the order a trucking company needs things in. Nobody needs a warehouse in week one.", { mood: "wave" }),
    show(["more.tileShut", "more.soon"], "A dim tile on More isn't open yet. Press it, and its card says what the screen will be, gives you a line from me, and says when it opens: a date, or the step that opens it. Until you book or bid on your first load, only Truck and Loads are open, so More starts out mostly dim.", {
      open: go.more(),
      notHere: "This would be a dim tile on More. Either every screen is already open to you, or More itself is waiting for you to book or bid on your first load. Do that, then take this step again.",
      mood: "point",
    }),
    say((x) => `Some screens open because of what you've done. Staff opens with your second truck, or once a truck has no driver. Rates opens with your first delivery. The Dealer and Finance open when your first truck is within reach. Economy opens with the first monthly report, on day ${x.cfg.time.daysPerMonth}. Standing opens with your first on-time delivery direct for a shipper.`, {
      picture: worked(
        [
          { label: "Staff", value: "A second truck", tone: "plain" },
          { label: "Rates", value: "First delivery", tone: "plain" },
          { label: "Dealer, Finance", value: "A truck in reach", tone: "plain" },
          { label: "Economy", value: (x) => `Day ${x.cfg.time.daysPerMonth}`, tone: "plain" },
        ],
        undefined,
        "Opens as your company gets there",
      ),
    }),
    say(
      (x) =>
        ladderOn(x)
          ? `Two bigger systems open on the world's calendar, counted from its first day. Businesses (yards, shops, truck stops, warehouses) open on day ${bizDay(x)}.${x.cfg.brokerage.enabled ? ` Owning a brokerage opens on day ${brkDay(x)}.` : ""} Every company sees them open the same day, no matter how long it's played, and once they're open, they stay open.`
          : "In this world, nothing waits for the calendar. Businesses, yards and brokerages are open from the first day. The rest opens as your own company gets there.",
      {
        picture: timeline(
          [
            { at: 0, label: "Day 0" },
            { at: (x) => bizDay(x), label: (x) => `Day ${bizDay(x)}: businesses` },
            { at: (x) => brkDay(x), label: (x) => `Day ${brkDay(x)}: brokerage` },
          ],
          "The world's calendar",
        ),
      },
    ),
    show("more.tile.business", "This is Business, now open: yards, shops, truck stops and warehouses you can own. The first good sites go to the companies with the cash that day, so it's worth saving up.", {
      open: go.more(),
      notHere: (x) => (ladderOn(x) ? `Business is a tile on More that stays dim until day ${bizDay(x)} of the world, the same day for everyone. More itself opens once you book or bid on your first load. Until then, it's a good thing to save up for.` : "Business would be a tile on More. You don't see it yet because More is waiting for you to book or bid on your first load."),
    }),
    show("more.tile.brokerage", "This is Brokerage, now open: a second company you own that posts freight for other carriers to haul. It needs an active carrier behind it, and its card says what else it takes.", {
      open: go.more(),
      notHere: (x) => (ladderOn(x) ? `Brokerage is a tile on More that stays dim until day ${brkDay(x)} of the world. Press it, and its card says what it will be and what it takes. More itself opens once you book or bid on your first load.` : "Brokerage would be a tile on More. You don't see it yet because More is waiting for you to book or bid on your first load."),
    }),
    ask((x) => `It's day ${Math.max(1, bizDay(x) - 10)} and the Business tile is dim. What opens it?`, [
      right((x) => `Day ${bizDay(x)}. It opens for everyone at once.`, "Right. Screens on the calendar open on their day, whatever your size or your bank balance. Keep hauling and save up for it."),
      wrong("Earning enough money.", "Money buys you a yard once the screen is open, but it doesn't open the screen. The date does, the same for everyone."),
      wrong("Delivering more loads.", "That's how Rates and Standing open. Business waits for its day on the world's calendar."),
    ]),
    say("That's the ladder. Read the dim tiles: each one tells you in a line what's coming and when. One tile, the Back Lot, comes in a later season.", { mood: "laugh" }),
  ],
});
