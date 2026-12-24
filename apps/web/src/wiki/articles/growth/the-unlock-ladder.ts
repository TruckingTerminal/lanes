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
          `Two of the game's bigger systems open on published days of the world, counted from its first day. Every company sees them open on the same day, however long it has played. Once a layer opens it stays open.`,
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
        ...(metrics ? [p(`A layer may also wait for enough companies at work; the locked tile says what it's waiting for.`)] : []),
        p(
          `Until a layer opens, its tile on More says what it will be and the date it opens. Anything that needs a closed layer gets the same answer from the game: the day it opens.`,
        ),
        p(`A further layer is set aside for ${link("the-back-lot", "the Back Lot")}, which belongs to a future season and isn't part of the game yet.`),
      ]
    : [p(`In this ruleset nothing waits for a calendar: businesses, facilities and brokerages are open from the world's first day.`)];

  return article({
    id: "the-unlock-ladder",
    section: "growth",
    title: "The unlock ladder",
    summary: "What in the game opens when: the layers that open on published days of the world, and the screens that open as your own company reaches them.",
    level: "game",
    body: [
      p(
        `LANES doesn't put everything in front of a new player at once. Some of it opens with the world's calendar, the same day for everyone. Some opens when your own company gets there. Together they make the ${term("unlock-ladder", "unlock ladder")}. Nothing on it is a reward to earn: it's the order a trucking company meets things in.`,
      ),
      h2("On the world's calendar"),
      ...calendar,
      julia(`Nobody needs a warehouse in week one. I've checked.`),
      h2("As your company gets there"),
      p(`Other screens open on what you've done, not the date. Until you book your first load by hand, only the Truck and Loads tabs are open; the rest wait one step.`),
      table(
        ["Screen", "Opens"],
        [
          ["Staff", "At your second truck, or as soon as a truck has no driver."],
          ["Rates", "At your first delivery."],
          ["Dealer and Finance", `When you can afford your first truck, or when the walkthrough reaches it${on ? `; for an early company, on day ${num(biz.afterDays)} at the latest` : ""}.`],
          ["Economy", `At the first monthly report, on day ${num(month)}.`],
          ["Logbook", `At the token's launch, ${num(tokenDay)} days into the world.`],
          ["Standing", "At your first on-time delivery straight for a shipper."],
        ],
        "Once a screen opens for you it stays open.",
      ),
      h3("Limits that open with money, not time"),
      p(
        `A few limits lift when you pay to lift them: more stake or a manager whatever the day, and a bigger yard${on ? " once businesses open" : ""}. ${link("fleet-scale", "Fleet size and scale")} lists them. Your brokerage needs its bond of ${fd(cfg.token.staking.roles.broker)} as well as its day.`,
      ),
      ...(om.enabled
        ? [
            h3("Cities that open with the trucks"),
            p(
              `The map opens too, one city at a time, starting with ${and(om.start.map((id) => CITY[id] ?? id))}. A new city opens once the trucks in the open ones have averaged more than ${mapTrucksSaid(cfg, "trucks")} each for ${days(om.windowDays)}, and it stays open. Until then it posts no freight and nothing can be bought there. ${link("the-map-opens-city-by-city", "The map opens city by city")} explains.`,
            ),
          ]
        : []),
      inLanes({ screen: "More", control: "a locked tile" }, [
        p(`A locked tile shows what the screen is, a line from Julia, and when it opens: a date for a calendar layer, or the step that opens it.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Save toward the day.</b> When businesses open, the first good sites and cities go to those with the cash to buy.`,
        `<b>Don't wait for a layer to start hauling.</b> Every layer is built on a carrier that runs well.`,
        `<b>Read the locked tiles.</b> They tell you what's coming and when, in a line.`,
      ]),
      h2("Read next"),
      list([
        `Before: ${link("first-week", "Your first week")}.`,
        `Alongside: ${link("businesses", "Businesses")}, ${link("your-brokerage", "Your brokerage")}, ${link("roadmap", "What's live, what's next")}.`,
      ]),
    ],
  });
};
