import { localFreightRuns } from "../../../localfreight.js";
import { ask, fig, go, lesson, right, say, show, timeline, wrong } from "../../kit.js";

/**
 * 2.5: where freight is going. The seasons (engine demand.ts seasonality, config rates.seasons) and the country's slow
 * wave (booms and busts). Figures from the config (x.cfg); no rate figure.
 */
export const SEASONS_AND_CYCLES = lesson({
  id: "seasons-and-cycles",
  course: "market",
  title: "Seasons and cycles",
  aim: "Tell a market's season from the country's cycle, and find both on screen before you decide where a truck should be.",
  minutes: 4,
  wiki: "seasons",
  steps: [
    say("Freight runs on a calendar. Every market has its own busy and slow months for each type of trailer, and they come back every year. They change what loads pay and how many loads there are. Most of what the market does is a surprise. The seasons tell you what's coming months ahead.", { mood: "wave" }),
    say("You can see some patterns across the map. The North and the Midwest are busiest in deep winter. Florida's reefer rates climb through spring and peak in early summer. Texas and the Southeast peak in summer. West Coast dry vans run high around December. Produce starts in the winter fields and moves north to the summer ones.", {
      picture: timeline(
        [
          { at: 1, label: "North" },
          { at: 6, label: "Florida reefers" },
          { at: 8, label: "Texas, Southeast" },
          { at: 12, label: "West Coast vans" },
        ],
        "Where the year runs hot, month by month",
      ),
    }),
    say(
      (x) => {
        const s = x.cfg.rates.seasons;
        return `A season changes two things. It can raise the rate, up to ×${s.rateClamp[1].toFixed(2)}, and the number of loads, up to ×${s.volumeClamp[1].toFixed(2)}. When there are more loads for each truck, rates climb even more. A slow season does the opposite. And in the last two weeks of the year, every market posts fewer loads because shippers close for the holidays.`;
      },
    ),
    say(
      (x) =>
        `Then there's the cycle. Freight demand across the country rises and falls in a slow wave, with no calendar to read. In a slump there are fewer loads per truck, and rates drop in every market at once. Nobody decides it.${localFreightRuns(x.cfg) ? " Each city's freight also follows the trucks working there." : x.cfg.freight.followTrucks?.enabled ? " Freight also slowly follows the trucks at work." : ""} Seasons come back every year. The cycle keeps you guessing.`,
    ),
    show("company.fold.market", "Go to More, then Company, and the Market section sums up the whole country in a few lines. You get freight demand, yesterday's average rate, diesel, the loads per truck at your home, and loads cleared against loads posted. Below that, \"Seasons now\" names the hottest and coldest markets for each trailer.", {
      open: go.to("company.fold.market"),
      notHere: "This would be the Market section on your company's page, under More. More opens once your company has bid on or booked its first load. Come back after that.",
      mood: "point",
    }),
    show("rates.mover", "On Rates, \"On the move\" lists markets that are heating up or cooling off. It compares loads per truck in the last round with the week before. If a city's arrow points up and your truck is close, it's worth a short empty run.", {
      open: go.to("rates.mover"),
      notHere: "This would be a market on the move, on the Rates screen. Rates opens when you make your first delivery. A market shows up here once its board has clearly changed over about a week. Come back to this step later.",
    }),
    say("There's one more place to look. Tap a city on the map, and its card shows \"The year\": twelve months for each trailer, in warm colors where rates run high, with this month marked. In the same city, a van and a reefer can peak months apart. I check it before I pick where a truck ends its week.", { mood: "laugh" }),
    ask("A city's board looks dead in May. What should you make of that?", [
      right("Check its year first. It may be the best city on the map in another season.", "Right. One week doesn't tell you much. Its year on the map shows you when it's busy, and that comes back every year."),
      wrong("The whole country must be in a slump.", "A slump hits every market at the same time. If one city is quiet in May, it's much more likely to be the season. The Market section tells you which it is."),
      wrong("Never send a truck there.", "Never is a long time. Seasons change, and plenty of towns that are quiet in May are busy in January."),
    ]),
  ],
});
