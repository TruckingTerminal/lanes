import { ask, fig, go, lesson, right, say, show, timeline, wrong } from "../../kit.js";

/**
 * 2.5: where freight is going. The seasons (engine demand.ts seasonality, config rates.seasons) and the country's slow
 * wave (booms and busts). Figures from the config (x.cfg); no rate figure.
 */
export const SEASONS_AND_CYCLES = lesson({
  id: "seasons-and-cycles",
  course: "market",
  title: "Seasons and cycles",
  aim: "Tell a market's season from the country's cycle, and find both on screen before you plan where a truck should be.",
  minutes: 4,
  wiki: "seasons",
  steps: [
    say("Freight keeps a calendar. Every market has its own year for each trailer, the same year after year, and it moves both what loads pay and how many there are. Most of the market keeps its plans to itself. The seasons tell you theirs months ahead.", { mood: "wave" }),
    say("Some shapes run across the map. The North and the Midwest run highest in deep winter. Florida's reefer rates climb through spring to an early-summer peak. Texas and the Southeast peak in summer. The West Coast's vans run high around December. Produce works north from the winter fields to summer's.", {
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
        return `A season works twice. It lifts the rate, up to ×${s.rateClamp[1].toFixed(2)}, and the number of loads, up to ×${s.volumeClamp[1].toFixed(2)}. More loads for each truck push rates up again. A lull does the same downward. And in the last two weeks of the year every market posts fewer loads: shippers close for the holidays.`;
      },
    ),
    say(
      (x) =>
        `Then there's the cycle. The country's freight demand rises and falls on a slow wave of its own, every market at once, with no calendar to read. A slump means fewer loads, so fewer for each truck, so lower rates, without anyone deciding it.${x.cfg.freight.followTrucks?.enabled ? " Freight here also grows and shrinks with the trucks at work, slowly." : ""} Seasons come back; the cycle keeps you guessing.`,
    ),
    show("company.fold.market", "Under More, Company, the Market fold is the whole country in a few lines: freight demand and its word, yesterday's average rate, diesel, your home's loads per truck, loads cleared against posted. Under it, \"Seasons now\" names the hottest and coldest markets for each trailer.", {
      open: go.to("company.fold.market"),
      notHere: "This would be the Market fold on your company's page, under More. More opens once your company has bid on or booked its first load. Come back after that one.",
      mood: "point",
    }),
    show("rates.mover", "On Rates, \"On the move\" lists markets heating up or cooling down: last round's loads per truck against the week before. A city whose arrow points up is worth a short empty run if your truck is near.", {
      open: go.to("rates.mover"),
      notHere: "This would be a market on the move, on the Rates screen. Rates opens at your first delivery, and a market shows here once its board has moved clearly over about a week. Take this step again later.",
    }),
    say("One more place: tap a city on the map. Its card has \"The year\", twelve months for each trailer, warm where rates run high, this month ringed. A van and a reefer from the same city can peak months apart. I check it before I pick where a truck should end its week.", { mood: "laugh" }),
    ask("A city's board looks dead in May. What's the best conclusion?", [
      right("Check its year first: it may be the best on the map in another season.", "Right. One week tells you little. Its year on the map says when it runs hot, and that comes back every year."),
      wrong("The country must be in a slump.", "A slump hits every market at once. One quiet city in May is far more likely its season. The Market fold tells you which."),
      wrong("Never send a truck there.", "That's a lot of never. Seasons turn: plenty of quiet May towns are busy in January."),
    ]),
  ],
});
