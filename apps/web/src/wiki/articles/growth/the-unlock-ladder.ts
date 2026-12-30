import type { EconomyConfig } from "@lanes/config";
import { mapTrucksSaid } from "../../../copy.js";
import { article, days, fd, h2, h3, inLanes, julia, link, list, num, p, table, term, timeline } from "../../kit.js";

/** The open cities' names, for the starting cities freight.openMap names (ids otherwise). */
const CITY: Record<string, string> = { DAL: "Dallas", HOU: "Houston", MEM: "Memphis", ATL: "Atlanta" };
const and = (xs: string[]): string => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** C12: The unlock ladder: what opens when, by the world's calendar and by what you've done. */
export default (cfg: EconomyConfig) => {
  const L = cfg.unlockLadder;
  const on = L.enabled || L.beta.enabled;
  const biz = L.layers.businesses;
  const brk = L.layers.brokerage;
  const realDays = (gameDays: number) => (gameDays * cfg.time.realHoursPerGameDayLive) / 24;
  const month = cfg.time.daysPerMonth;
  const tokenDay = cfg.token.betaYears * cfg.time.daysPerSeason;
  const metrics = biz.minActive > 0 || brk.minActive > 0 || biz.minPoolUsd > 0 || brk.minPoolUsd > 0;
  const brokerageOn = cfg.brokerage.enabled;
  const om = cfg.freight.openMap;

  const calendar = on
    ? [
        p(
          `Two of the game's bigger systems, called layers, open on set days that everyone can see, counted from the world's first day. They open on the same day for every company, no matter how long it's been playing. Once a layer opens, it stays open.`,
        ),
        timeline(
          [
            { at: 0, label: "Day 0: hauling, trucks, the market", tone: "accent" },
            { at: biz.afterDays, label: `Day ${num(biz.afterDays)}: businesses, yards, facilities`, tone: "good" },
            ...(brokerageOn ? [{ at: brk.afterDays, label: `Day ${num(brk.afterDays)}: your own brokerage`, tone: "good" as const }] : []),
          ],
          { from: 0, to: (brokerageOn ? brk.afterDays : biz.afterDays) + 14, unit: (x) => `Day ${num(x)}`, caption: "The ladder in the world's first months." },
        ),
        table(
          ["Layer", "Opens", "In the live world, about", "What it brings"],
          [
            [
              `Businesses`,
              `Day ${num(biz.afterDays)}`,
              `${num(realDays(biz.afterDays))} real days in`,
              `${link("yards-and-upgrades", "Yards and upgrades")}, ${link("businesses", "shops, fuel stations, truck stops and dealerships")}, ${link("facilities", "facilities")}`,
            ],
            ...(brokerageOn ? [[`Brokerage`, `Day ${num(brk.afterDays)}`, `${num(realDays(brk.afterDays))} real days in`, link("your-brokerage", "Your own brokerage")]] : []),
          ],
          `A game day lasts ${num(cfg.time.realHoursPerGameDayLive)} real hours in the live world.`,
        ),
        ...(metrics ? [p(`A layer can also wait until there are enough companies at work. The locked tile says what it's waiting for.`)] : []),
        p(
          `Until a layer opens, its tile on More tells you what it will be and the date it opens. If you try to do something that needs a closed layer, the game tells you the day it opens.`,
        ),
        p(`Another layer is set aside for ${link("the-back-lot", "the Back Lot")}, which belongs to a future season and isn't part of the game yet.`),
      ]
    : [p(`In this ruleset, nothing waits for the calendar. Businesses, facilities and brokerages are open from the world's first day.`)];

  return article({
    id: "the-unlock-ladder",
    section: "growth",
    title: "The unlock ladder",
    summary: "When each part of the game opens: the layers that open on set days for everyone, and the screens that open as your own company gets to them.",
    level: "game",
    body: [
      p(
        `LANES doesn't put everything in front of a new player at once. Some of it opens on the world's calendar, on the same day for everyone. The rest opens when your own company gets there. Together, they make up the ${term("unlock-ladder", "unlock ladder")}. Nothing on it is a prize you have to win. It's just the order in which a trucking company runs into things.`,
      ),
      h2("On the world's calendar"),
      ...calendar,
      julia(`Nobody needs a warehouse in week one. I've checked.`),
      h2("As your company gets there"),
      p(`Other screens open based on what you've done, not the date. Until you book or bid on your first load by hand, only the Truck and Loads tabs are open. The rest are one step away. If your truck doesn't have a driver, More and Staff open early so you can hire one.`),
      table(
        ["Screen", "Opens"],
        [
          ["Staff", "When you get your second truck, or as soon as a truck has no driver."],
          ["Rates", "When you make your first delivery."],
          ["Dealer and Finance", `When you can afford your first truck, or when the walkthrough reaches it${on ? `. If your company started by day ${num(biz.afterDays + cfg.guide.milestoneWindowDays)}, both are open from day ${num(biz.afterDays)} on either way` : ""}.`],
          ["Economy", `When the first monthly report comes out, on day ${num(month)}.`],
          ["Logbook", `When the token launches, ${num(tokenDay)} game days into the world.`],
          ["Standing", "When you make your first on-time delivery straight for a shipper."],
        ],
        "Once a screen opens for you, it stays open.",
      ),
      h3("Limits that open with money, not time"),
      p(
        `You can pay to raise a few limits. You can add to your stake or hire a manager on any day, and you can buy a bigger yard${on ? " once businesses open" : ""}. ${link("fleet-scale", "Fleet size and scale")} lists them. Your brokerage needs its bond of ${fd(cfg.token.staking.roles.broker)}, and it also has to wait for its day.`,
      ),
      ...(om.enabled
        ? [
            h3("Cities that open with the trucks"),
            p(
              `The map opens too, one city at a time, starting with ${and(om.start.map((id) => CITY[id] ?? id))}. A new city opens once the open cities have averaged more than ${mapTrucksSaid(cfg, "trucks")} each for ${days(om.windowDays)}, and then it stays open. Until a city opens, it doesn't post any freight, and you can't buy anything there. ${link("the-map-opens-city-by-city", "The map opens city by city")} explains how that works.`,
            ),
          ]
        : []),
      inLanes({ screen: "More", control: "a locked tile" }, [
        p(`A locked tile shows what the screen is, a line from Julia, and when it opens. For a layer on the calendar, that's a date. For the others, it's the step you need to take.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Save up for the day.</b> When businesses open, the first good sites and cities go to the companies that have the cash to buy.`,
        `<b>Don't wait for a layer to start hauling.</b> Every layer builds on a carrier that already runs well.`,
        `<b>Read the locked tiles.</b> They tell you what's coming and when, in just one line.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("first-week", "Your first week")}.`,
        `Alongside: ${link("businesses", "Businesses")}, ${link("your-brokerage", "Your brokerage")}, ${link("roadmap", "What's live, what's next")}.`,
      ]),
    ],
  });
};
