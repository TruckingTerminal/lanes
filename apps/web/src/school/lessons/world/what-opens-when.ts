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
  aim: "Know which screens open as your company grows and which open on the world's calendar, and read a dim tile.",
  minutes: 4,
  wiki: "the-unlock-ladder",
  steps: [
    say("LANES doesn't put everything in front of you on day one. Some screens open when your own company gets there; some open on the world's calendar, the same day for everyone. None of it is a prize to earn. It's the order a trucking company meets things in. Nobody needs a warehouse in week one.", { mood: "wave" }),
    show(["more.tileShut", "more.soon"], "A dim tile on More isn't open yet. Press it and its card says what the screen will be, a line from me, and when it opens: a date, or the step that opens it. Until your first load is booked or bid on, only Truck and Loads are open, so More starts mostly dim.", {
      open: go.more(),
      notHere: "This would be a dim tile on More. Either every screen is open to you already, or More itself waits for your first load, booked or bid on. Book one and take this step again.",
      mood: "point",
    }),
    say((x) => `Some screens open on what you've done. Staff at your second truck, or as soon as a truck has no driver. Rates at your first delivery. The Dealer and Finance when your first truck is within reach. Economy at the first monthly report, on day ${x.cfg.time.daysPerMonth}. Standing at your first on-time delivery straight for a shipper.`, {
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
          ? `Two bigger systems open on the world's calendar, counted from its first day. Businesses (yards, shops, truck stops, warehouses) on day ${bizDay(x)}.${x.cfg.brokerage.enabled ? ` A brokerage of your own on day ${brkDay(x)}.` : ""} Every company sees them open the same day, however long it has played, and once open they stay open.`
          : "In this world nothing waits for a calendar: businesses, yards and brokerages are open from the first day. Only your own company's steps open the rest.",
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
    show("more.tile.business", "Business, open: yards, shops, truck stops and warehouses you can own. The first good sites go to those with the cash on the day, so it's worth saving toward it.", {
      open: go.more(),
      notHere: (x) => (ladderOn(x) ? `Business is a tile on More, dim until day ${bizDay(x)} of the world, the same day for everyone. More itself opens once your first load is booked or bid on. Until then, it's a fine thing to save toward.` : "Business would be a tile on More. It isn't drawn for you yet: More waits for your first load, booked or bid on."),
    }),
    show("more.tile.brokerage", "Brokerage, open: a second company of yours that posts freight for other carriers to haul. It needs an active carrier behind it, and its card says what else.", {
      open: go.more(),
      notHere: (x) => (ladderOn(x) ? `Brokerage is a tile on More, dim until day ${brkDay(x)} of the world. Press it and its card says what it will be and what it asks of you. More itself opens once your first load is booked or bid on.` : "Brokerage would be a tile on More. It isn't drawn for you yet: More waits for your first load, booked or bid on."),
    }),
    ask((x) => `It's day ${Math.max(1, bizDay(x) - 10)} and the Business tile is dim. What opens it?`, [
      right((x) => `Day ${bizDay(x)} arriving, for everyone at once.`, "Right. Calendar layers open on their day, whatever your size or your bank balance. Keep hauling and save toward it."),
      wrong("Earning enough money.", "Money buys a yard once it's open, but it doesn't open the screen. The date does, the same for everyone."),
      wrong("Delivering more loads.", "That's how Rates and Standing open. Business waits for its day on the world's calendar."),
    ]),
    say("That's the ladder. Read the dim tiles: each tells you what's coming and when, in a line. One tile, the Back Lot, comes in a later season.", { mood: "laugh" }),
  ],
});
