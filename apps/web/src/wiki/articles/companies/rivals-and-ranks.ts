import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
import { article, fromZero, h2, h3, inLanes, julia, link, list, num, p, steps, table, term } from "../../kit.js";

/** K1: Rivals and ranks: the week's race against three rivals on Intel, and your place in the three races on Ranks. */
export default (cfg: EconomyConfig) => {
  const humansOnly = cfg.population.humansOnly.enabled;
  const seasons = cfg.seasonClose.enabled;

  const field = humansOnly
    ? `Who you race depends on the world. In the shared world every carrier in the races is another player's: the game runs no companies there. In a test world the field is you and the ${standInsSaid(cfg, "stand-in carriers the game's rules run")}.`
    : `The field is every carrier still trading: other players' and the ones the game runs, side by side in the same tables.`;
  const milesWord = seasons ? "Miles this season" : "Miles";
  const milesNote = seasons
    ? `When a season closes, every company's Miles start again at zero, and the Miles race with them.`
    : `Seasons don't close in this ruleset, so the Miles race counts every Mile since the world began.`;

  // The worked week: illustrative figures, not the config's.
  const you = { loads: 5, miles: 2350, onTime: 4 };
  const them = { loads: 4, miles: 2600, onTime: 4 };
  const mark = (a: number, b: number) => (a > b ? "You" : b > a ? "Rival" : "Level");

  return article({
    id: "rivals-and-ranks",
    section: "companies",
    title: "Rivals and ranks",
    summary: "How the week's race against your three rivals is scored, how your rivals are chosen and changed, and where you stand in the three races on Ranks.",
    level: "game",
    body: [
      p(
        `LANES is one world of companies, and every one of them can see how the others are doing, up to a point. Two screens turn that into a race: your ${term("rival", "rivals")} on Intel, a week at a time, and your place on Ranks, against everyone. Neither changes a rule or a rate. They're there so you know where you stand.`,
      ),
      fromZero(
        [
          p(
            `Carriers watch each other. Who's adding trucks, who's running the lanes you run, who's always on time with the shipper you want. Most of it comes from what's visible: trucks on the road, loads on the board, word at the truck stop. Nobody sees the other company's bank account.`,
          ),
        ],
        "Keeping an eye on the competition",
      ),
      p(field),
      h2("Your rivals: the week's race"),
      p(`Intel opens with three rivals and the week so far: Monday to Sunday, three figures each.${humansOnly ? ` In a young shared world with fewer other carriers than that, it starts with the ones there are; Make it a rival on a newcomer's page fills an empty place.` : ""}`),
      table(
        ["Figure", "What counts"],
        [
          ["Loads", "Loads delivered this week."],
          [link("miles", "Miles"), "Miles earned this week."],
          ["On time", "Loads delivered on time this week."],
        ],
      ),
      p(`Each figure is won by whoever has more. The week is won by whoever wins more of the three. A figure tied counts for nobody.`),
      table(
        ["", "You", "Rival", "Leads"],
        [
          ["Loads", num(you.loads), num(them.loads), mark(you.loads, them.loads)],
          ["Miles", num(you.miles), num(them.miles), mark(you.miles, them.miles)],
          ["On time", num(you.onTime), num(them.onTime), mark(you.onTime, them.onTime)],
        ],
        "One figure each and one tied: the week stands level. One more load delivered on time wins it.",
      ),
      p(
        `Under the figures a line says what it takes: how many more loads by Sunday win it, that they can't catch you, or that it's out of reach and next week starts at zero. Past weeks show as a row of W, L and – beside each rival, and one line tells you something true about it: a truck bought, a lane it keeps running, a streak against you.`,
      ),
      h3("How rivals are chosen"),
      steps([
        `<b>One from your city.</b> The first is a carrier based where you are, or in the nearest city with one.`,
        `<b>Then the nearest in size.</b> The others are the carriers closest to you in trucks, then in Miles.`,
        ...(humansOnly ? [] : [`<b>People first.</b> Between a player's company and one the game runs of about the same size, the player's comes first.`]),
      ]),
      p(
        `You can change them. Swap on a rival offers others close to your size, or Find any carrier searches by name. On any company's page, Make it a rival adds it, asking which of your three it replaces. Your choice is kept in this browser; a company that closes its doors says so, and you swap it out.`,
      ),
      p(`A rival passing you, or shrinking its fleet, may come up on the CB now and then. ${link("radio-and-news", "Radio and news")} has more.`),
      julia(`Pick a rival you can beat some weeks. Losing every Sunday to a fleet of thirty teaches nothing but humility.`),
      h2("Ranks: three races"),
      p(`Ranks places your carrier among every carrier trading, in one of three races:`),
      table(
        ["Race", "Ranked by"],
        [
          ["Miles", `${milesWord}, earned on every load delivered.`],
          ["Fleet", "Trucks each company has, parked ones too."],
          ["Last month", "What each company kept in its last closed month: what came in less what it spent."],
        ],
        `Highest first; a tie shares a place. ${milesNote}`,
      ),
      list([
        `<b>Your place</b>, of how many carriers, and how far it moved since yesterday's close.`,
        `<b>The stretch around you:</b> a few companies just ahead and just behind, with their figures.`,
        `<b>The gap.</b> One line says who is next ahead and what it takes to pass it, in good loads for Miles and Last month, in trucks for Fleet.`,
        `<b>A rival for the race:</b> the nearest company ahead, one from your part of the country if there's one close. Pass it and you get the next; if it pulls far ahead, a new one is picked.`,
        `<b>The top ten</b>, and Every company, which opens Intel's full list.`,
      ]),
      p(`Until your first month closes you stand at zero in the Last month race. A brokerage isn't in the carriers' races.`),
      inLanes({ screen: "More › Intel; More › Ranks", control: "Your rivals, Swap, Find any carrier; the race tabs" }, [
        p(`Intel shows your rivals first, then the list of every company. Ranks opens on the Miles race; the tabs above switch races.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Read the week, not the season.</b> A weekly race against a company your size is one you can win by running well this week.`,
        `<b>Watch what a rival runs.</b> The line about its lanes tells you where a company like yours is finding freight.`,
        `<b>Last month is the honest race.</b> Miles and trucks can be bought with losses; what a company kept can't.`,
        `<b>Don't chase a place with a bad load.</b> Every load you take to win the week has to pay on its own.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Reading Fleet as success.</b> A company can run thirty trucks at a loss.`,
        `<b>Racing a rival out of your league.</b> Swap it. The race is meant to be close.`,
      ]),
      h2("Read next"),
      list([
        `Next: ${link("intel", "Intel")}, ${link("your-company-page", "Your company's page")}.`,
        `Alongside: ${link("miles", "Miles")}, ${link("radio-and-news", "Radio and news")}${humansOnly ? `, ${link("a-world-of-players", "A world of players")}` : `, ${link("who-else-is-out-there", "Who else is out there")}`}.`,
      ]),
    ],
  });
};
