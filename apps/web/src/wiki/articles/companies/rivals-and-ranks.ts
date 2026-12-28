import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
import { article, fromZero, h2, h3, inLanes, julia, link, list, num, p, steps, table, term } from "../../kit.js";

/** K1: Rivals and ranks: the week's race against three rivals on Intel, and your place in the three races on Ranks. */
export default (cfg: EconomyConfig) => {
  const humansOnly = cfg.population.humansOnly.enabled;
  const seasons = cfg.seasonClose.enabled;

  const field = humansOnly
    ? `Who you race depends on the world. In the shared world, every carrier in the races belongs to another player, because the game doesn't run any companies there. In a test world, the game's rules run your competition: ${standInsSaid(cfg, "stand-in carriers")}.`
    : `You race every carrier that's still in business. Other players' carriers and the ones the game runs are side by side in the same tables.`;
  const milesWord = seasons ? "Miles this season" : "Miles";
  const milesNote = seasons
    ? `When a season closes, every company's Miles go back to zero, so the Miles race starts over too.`
    : `Seasons don't close under the current rules, so the Miles race counts every Mile since the world began.`;

  // The worked week: illustrative figures, not the config's.
  const you = { loads: 5, miles: 2350, onTime: 4 };
  const them = { loads: 4, miles: 2600, onTime: 4 };
  const mark = (a: number, b: number) => (a > b ? "You" : b > a ? "Rival" : "Tied");

  return article({
    id: "rivals-and-ranks",
    section: "companies",
    title: "Rivals and ranks",
    summary: "How the weekly race against your three rivals is scored, how your rivals are chosen and how to change them, and where you rank in the three races on Ranks.",
    level: "game",
    body: [
      p(
        `LANES is one world full of companies, and up to a point, every one of them can see how the others are doing. Two screens turn that into a race. Intel has your ${term("rival", "rivals")}, one week at a time. Ranks has your place against everyone. Neither one changes a rule or a rate. They're just there to show you how you're doing.`,
      ),
      fromZero(
        [
          p(
            `Carriers watch each other. They want to know who's adding trucks, who's running the same lanes they are, and who's always on time with the shipper they want. Most of that comes from what anyone can see: trucks on the road, loads on the board, talk at the truck stop. Nobody sees the other company's bank account.`,
          ),
        ],
        "Keeping an eye on the competition",
      ),
      p(field),
      h2("Your rivals: the week's race"),
      p(`Intel opens with your three rivals and how the week is going so far. The week runs Monday to Sunday, and each company has three figures.${humansOnly ? ` If the shared world is so new that there aren't three other carriers yet, you start with the ones there are. When a new company shows up, press Make it a rival on its page to fill an empty spot.` : ""}`),
      table(
        ["Figure", "What counts"],
        [
          ["Loads", "Loads delivered this week."],
          [link("miles", "Miles"), "Miles earned this week."],
          ["On time", "Loads delivered on time this week."],
        ],
      ),
      p(`Whoever has more of a figure wins that figure, and whoever wins more of the three wins the week. If a figure is tied, nobody gets it.`),
      table(
        ["", "You", "Rival", "Leads"],
        [
          ["Loads", num(you.loads), num(them.loads), mark(you.loads, them.loads)],
          ["Miles", num(you.miles), num(them.miles), mark(you.miles, them.miles)],
          ["On time", num(you.onTime), num(them.onTime), mark(you.onTime, them.onTime)],
        ],
        "You each lead one figure and the third is tied, so the week is even. One more load delivered on time wins it.",
      ),
      p(
        `Under the figures, one line tells you what it'll take. It might say how many more loads by Sunday will win the week, that your rival can't catch you, or that the week is out of reach and next week starts at zero. Past weeks show as a row of W, L and – next to each rival. Another line tells you something true about the rival: a truck it bought, a lane it keeps running, or a streak it has against you.`,
      ),
      h3("How rivals are chosen"),
      steps([
        `<b>One comes from your city.</b> The first rival is a carrier based where you are, or in the nearest city that has one.`,
        `<b>The others are close to your size.</b> They're the carriers closest to you in number of trucks, and after that in Miles.`,
        ...(humansOnly ? [] : [`<b>Players come first.</b> If a player's company and one the game runs are about the same size, you get the player's.`]),
      ]),
      p(
        `You can change your rivals. Press Swap on a rival to see others close to your size, or press Find any carrier to search by name. You can also press Make it a rival on any carrier's page, and it asks which of your three to replace. Your choices are saved in this browser. If a rival goes out of business, its spot says so and you can swap it out.`,
      ),
      p(`Now and then, you may hear on the CB that a rival passed you or shrank its fleet. ${link("radio-and-news", "Radio and news")} has more.`),
      julia(`Pick a rival you can beat some weeks. Losing every Sunday to a fleet of thirty doesn't teach you anything but humility.`),
      h2("Ranks: three races"),
      p(`Ranks shows where your carrier places among every carrier in business, in one of three races:`),
      table(
        ["Race", "Ranked by"],
        [
          ["Miles", `${milesWord}, which you earn on every load you deliver.`],
          ["Fleet", "How many trucks each company has, including parked ones."],
          ["Last month", "What each company kept in the last month that closed: what it brought in minus what it spent."],
        ],
        `The highest is first, and companies that tie share a place. ${milesNote}`,
      ),
      list([
        `<b>Your place.</b> Where you rank, out of how many carriers, and how far you've moved since the end of yesterday.`,
        `<b>The companies around you.</b> The few just ahead of you and just behind, with their figures.`,
        `<b>The gap.</b> One line tells you who's next ahead and what it takes to pass them. For Miles and Last month, that's a number of good loads. For Fleet, it's a number of trucks.`,
        `<b>A rival for the race.</b> This is the nearest company ahead of you, from your part of the country if there's one close by. Pass it and you get the next one. If it pulls too far ahead, you get a new one.`,
        `<b>The top ten.</b> Under it, Every company opens Intel's full list.`,
      ]),
      p(`Until your first month closes, you're at zero in the Last month race. Brokerages aren't in the carriers' races.`),
      inLanes({ screen: "More › Intel; More › Ranks", control: "Your rivals, Swap, Find any carrier; the race tabs" }, [
        p(`Intel shows your rivals first, then the list of every company. Ranks opens on the Miles race, and the tabs at the top switch between races.`),
      ]),
      h2("What it means for your decisions"),
      list([
        `<b>Pay attention to the week, not the season.</b> You can win a weekly race against a company your size just by running well this week.`,
        `<b>Watch what a rival runs.</b> The line about its lanes tells you where a company like yours is finding freight.`,
        `<b>Last month is the honest race.</b> A company can lose money to get more Miles and trucks. It can't fake what it kept.`,
        `<b>Don't take a bad load just to move up.</b> Every load you take to win the week still has to pay for itself.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Thinking a big fleet means success.</b> A company can run thirty trucks and lose money on all of them.`,
        `<b>Racing a rival who's out of your league.</b> Swap it. The race is supposed to be close.`,
      ]),
      h2("Read next"),
      list([
        `Next: ${link("intel", "Intel")}, ${link("your-company-page", "Your company's page")}.`,
        `Alongside: ${link("miles", "Miles")}, ${link("radio-and-news", "Radio and news")}${humansOnly ? `, ${link("a-world-of-players", "A world of players")}` : `, ${link("who-else-is-out-there", "Who else is out there")}`}.`,
      ]),
    ],
  });
};
