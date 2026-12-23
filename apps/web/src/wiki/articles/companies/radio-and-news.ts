import type { EconomyConfig } from "@lanes/config";
import { standInsArrive } from "../../../copy.js";
import { article, h2, inLanes, julia, link, list, num, p, term } from "../../kit.js";

/**
 * K4: the CB radio over the map (apps/web radio.ts, ui/Radio.tsx: what it hears, who says it, voiceAt's game-run voices,
 * the setting) and the news screen's front page (news.ts frontPage, ui/panels/Economy.tsx). Page code: no config figures
 * of its own; the voices depend on population.humansOnly (no company run by the game in the shared world: any trading
 * company's truck at the city speaks, a person's signing as "A trucker").
 */
export default (cfg: EconomyConfig) => {
  const humansOnly = cfg.population.humansOnly.enabled;
  const standIns = cfg.population.humansOnly.standIns;
  return article({
    id: "radio-and-news",
    section: "companies",
    title: "The radio and the news",
    summary: "The CB chatter over the map and the news screen's front page: what each reports, where it comes from, and how to use them without reading too much into them.",
    level: "game",
    body: [
      p(`Two things in LANES tell you what the rest of the world is doing. The ${term("cb-radio", "CB radio")} is chatter over the map, a line at a time, about what just happened on the road. The news is a front page, once a day, about the world's figures. Neither is advice; both are true.`),
      p(`Real truckers have talked on citizens band radio for decades: road conditions, slowdowns, the odd joke. The game's CB keeps the spirit and leaves out the nicknames.`),

      h2("The CB radio", "the-cb"),
      p(`Small speech bubbles appear over the map, each standing over the city or the truck it's about. Every line comes from something that really happened:`),
      list([
        `another company's long load booked or delivered, or a shorter one touching your cities;`,
        `a breakdown on the road, a truck of yours included;`,
        `a market turning hot or going cold for your trailer, read every few game hours;`,
        `the weather the map shows, and diesel's daily move;`,
        `companies opening, closing or coming back, and new trucks;`,
        `who passed you in the week's race, and how your rivals are doing (${link("rivals-and-ranks")});`,
        `your own trucks rolling into a city and out of it.`,
      ]),
      p(`The CB never tells a load's pay, a bid, a company's cash or its loans: nothing the map and Intel don't already show. Tap a line to open what it's about: the city, the company, or the ranks. Lines pause while a sheet, a dialog or the menu is open, and never sit over your own trucks.`),
      humansOnly
        ? p(`The voices on the CB are drivers at the city a line is about, from any company trading there. A person's driver signs as "A trucker", never with the company's name; in the shared world of people's companies, every voice is one of those.${standIns > 0 || standInsArrive(cfg) ? ` In a test world the stand-ins' drivers talk too, under their companies' names: ${num(standIns)} at the opening.${standInsArrive(cfg)}` : ""}`)
        : p(`The voices are drivers of companies the game runs; news about a company a person runs is passed on by a driver who was there.`),

      h2("The news", "the-news"),
      p(`The news screen is a trade paper. Its front page is printed at midnight, when the day closes, from the world's own figures for the last whole day. Its headline is the biggest change from the day before, among four beats:`),
      list([
        `<b>Freight</b>: loads delivered, against the day before and the last month.`,
        `<b>Rates</b>: what loads cleared at a mile, against the day and the week before.`,
        `<b>Diesel</b>: the pump price a gallon.`,
        `<b>Carriers</b>: how many are trading, who closed and who opened this week, and who hauled most last month.`,
      ]),
      p(`On a quiet day the headline says so. Under it, the three biggest stories, each with a chart of its last month. Every sentence is one of the world's figures; another company appears only by name and what Intel shows.${humansOnly ? ` In a world of people's companies the carriers it counts are players' companies${standIns > 0 ? ` (and a test world's stand-ins)` : ""}.` : ""}`),
      p(`Below the front page, <b>The day's figures</b> fold open the money flowing in and out of the world, its supply and the market (${link("the-open-economy")}), and <b>On the CB</b> keeps the last lines the radio said.`),

      inLanes({ screen: "The map, the menu, and More › News", control: "CB radio (the menu, beside Sound), Radio, News" }, [
        p(`<b>CB radio</b> in the menu, beside Sound, turns the chatter on or off on this device. Under More, <b>Find</b> has <b>Radio</b> and <b>News</b>. The news screen opens once the world has had its first month.`),
      ]),
      julia(`The radio is gossip, but it's honest gossip. If a driver says a city's gone cold, check the Rates screen before you believe it or panic.`),
      h2("Using them"),
      list([
        `<b>Treat a hot or cold line as a prompt</b> to look at the market, not as a verdict (${link("read-a-market")}).`,
        `<b>Read the front page once a day.</b> Rates and diesel moving together tell you which way the month is heading.`,
        `<b>Turn the CB off</b> when you want quiet. Everything it says shows elsewhere too.`,
      ]),
    ],
  });
};
