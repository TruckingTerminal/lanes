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
    summary: "What the CB chatter over the map and the news screen's front page report, where it all comes from, and how to use it without reading too much into it.",
    level: "game",
    body: [
      p(`Two things in LANES tell you what the rest of the world is doing. The ${term("cb-radio", "CB radio")} is chatter over the map, one line at a time, about what just happened on the road. The news is a front page that comes out once a day and covers the world's figures. Neither one gives you advice, but both tell you the truth.`),
      p(`Real truckers have talked on citizens band radio for decades about road conditions, slowdowns and the occasional joke. The game's CB keeps the spirit and leaves out the nicknames.`),

      h2("The CB radio", "the-cb"),
      p(`Small speech bubbles pop up on the map, right over the city or truck they're about. Every line comes from something that really happened:`),
      list([
        `another company booked or delivered a long load, or a shorter one that touches your cities;`,
        `a truck broke down on the road, and yours count too;`,
        `a market got hot or went cold for your kind of trailer, which the radio checks every few game hours;`,
        `the weather on the map, or how far diesel moved that day;`,
        `a company opened, closed or came back, or bought new trucks;`,
        `who passed you in the week's race, and how your rivals are doing (${link("rivals-and-ranks")});`,
        `one of your own trucks rolled into a city or out of it.`,
      ]),
      p(`The CB never tells you what a load pays, what somebody bid, or how much cash or debt a company has. You won't hear anything that the map and Intel don't already show. Tap a line to open what it's about: the city, the company or the ranks. The lines pause while a sheet, a dialog or the menu is open, and they never cover your own trucks.`),
      humansOnly
        ? p(`The voices on the CB are drivers in the city the line is about, from any company that's in business there. When the driver works for a player's company, the line is signed "A trucker" and never gives the company's name. In the shared world, every company is a player's, so every line is signed that way.${standIns > 0 || standInsArrive(cfg) ? ` In a test world, the stand-ins' drivers talk too, and they do give their companies' names. There are ${num(standIns)} stand-ins when the world opens.${standInsArrive(cfg)}` : ""}`)
        : p(`The voices are drivers who work for companies the game runs. If the news is about a player's company, a driver who was there passes it on.`),

      h2("The news", "the-news"),
      p(`The news screen is a trade paper. Its front page is printed at midnight, when the day closes, from the world's own figures for the last full day. The headline is whatever changed most from the day before in one of four areas:`),
      list([
        `<b>Freight</b>: how many loads were delivered, compared to the day before and the last month.`,
        `<b>Rates</b>: what loads went for per mile, compared to the day before and the week before.`,
        `<b>Diesel</b>: the price per gallon at the pump.`,
        `<b>Carriers</b>: how many are in business, who closed and who opened this week, and who hauled the most last month.`,
      ]),
      p(`On a quiet day, the headline says so. Under it you'll find the three biggest stories, each with a chart of the last month. Every sentence comes from one of the world's figures. If another company comes up, you see only its name and what Intel already shows.${humansOnly ? ` In a world of players' companies, the carriers it counts are the players' own${standIns > 0 ? ` (and a test world's stand-ins)` : ""}.` : ""}`),
      p(`Below the front page, open <b>The day's figures</b> to see the money flowing in and out of the world, its supply and the market (${link("the-open-economy")}). <b>On the CB</b> keeps the last few lines from the radio.`),

      inLanes({ screen: "The map, the menu, and More › News", control: "CB radio (the menu, beside Sound), Radio, News" }, [
        p(`<b>CB radio</b> in the menu, next to Sound, turns the chatter on or off on this device. Under More, <b>Find</b> has <b>Radio</b> and <b>News</b>. The news screen opens after the world's first month.`),
      ]),
      julia(`The radio is gossip, but it's honest gossip. If a driver says a city's gone cold, look at the Rates screen before you panic.`),
      h2("Using them"),
      list([
        `<b>When a line says a market is hot or cold, go look at the market.</b> Don't take the line as the final word (${link("read-a-market")}).`,
        `<b>Read the front page once a day.</b> When rates and diesel move together, that tells you which way the month is heading.`,
        `<b>Turn the CB off</b> when you want some quiet. Everything it says shows up somewhere else too.`,
      ]),
    ],
  });
};
