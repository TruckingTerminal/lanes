import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
import { WIKI_SERVER } from "../../../copy-server.js";
import { article, bars, clock, days, fromGuide, fromZero, h2, h3, hours, inLanes, julia, link, list, num, p, table, term } from "../../kit.js";

/** G2: the live world and test worlds, and how the clock runs in each. Grows the Guide's page "worlds". */
export default (cfg: EconomyConfig) => {
  const realDay = cfg.time.realHoursPerGameDayLive;
  const hoursPerDay = cfg.time.gameMinutesPerDay / 60;
  const realMinPerGameHour = (realDay * 60) / hoursPerDay;
  const rounds = cfg.time.boardRoundHours;
  const realHoursBetweenRounds = realDay / rounds.length;
  const realHoursPerWeek = 7 * realDay;
  const realDaysPerMonth = (cfg.time.daysPerMonth * realDay) / 24;
  const realDaysPerYear = (cfg.time.daysPerSeason * realDay) / 24;
  const g = fromGuide(cfg, "worlds");
  // population.humansOnly (game.ts openingPopulation): no company run by the game in the live world; a test world opens
  // with standIns one-truck carriers run by the rule bots, standing in for other players.
  const ho = cfg.population.humansOnly?.enabled === true ? cfg.population.humansOnly : null;
  return article({
    id: "worlds",
    section: "start",
    title: g.title,
    summary: "The difference between the shared live world, which never stops, and a private test world you can pause, speed up and break.",
    level: "game",
    body: [
      p(`LANES has two kinds of world. The ${term("live-world", "live world")} is the real game: one market shared by every player, running day and night. A ${term("test-world", "test world")} is a private practice copy on your own device, where you can pause, fast-forward and make mistakes nobody else sees. Same rules, very different stakes.`),
      fromZero(
        [
          p(`Freight never really stops. Trucks run overnight, warehouses load at dawn, and a load posted on a Sunday evening might still have to be somewhere by Tuesday. A dispatcher who logs off for the weekend comes back to a different market.`),
          p(`The live world works the same way. It keeps running whether you're watching or not.`),
        ],
        "A market that never closes",
      ),
      h2("The live world"),
      list([
        `<b>One world for everyone.</b> Every company on the map is in the same market as you and wants the same loads. ${ho ? "A player runs each one of them." : "That goes for players and AI companies."}`,
        `<b>The real clock.</b> A game day goes by every ${hours(realDay)} of real time. It never pauses for you or anyone else.`,
        `<b>Nothing resets.</b> There are no saves, and you can't undo anything. If you book it, it's booked. If you buy it, it's bought.`,
        globalThis.__LANES_SERVER__ ? WIKI_SERVER.worldsOrder : `<b>Orders reach everyone at once.</b> Whatever you do goes out to the world and takes effect a few moments later, at the same game minute on everyone's screen.`,
      ]),
      h3("How long things take"),
      table(
        ["In the game", "In real time"],
        [
          ["One game hour", `about ${num(realMinPerGameHour)} minutes`],
          [`Between two board rounds (${rounds.map((h) => clock(h)).join(" and ")})`, `about ${hours(realHoursBetweenRounds)}`],
          ["One game day", hours(realDay)],
          ["One game week", `about ${hours(realHoursPerWeek)}`],
          ["One game month", `about ${num(realDaysPerMonth, 1)} days`],
          ["One game year", `about ${days(realDaysPerYear)}`],
        ],
        "The live world's pace, worked out from the game's own clock.",
      ),
      bars(
        [
          { label: "Game hour", value: realMinPerGameHour / 60, text: `${num(realMinPerGameHour)} min` },
          { label: "Between rounds", value: realHoursBetweenRounds, text: hours(realHoursBetweenRounds) },
          { label: "Game day", value: realDay, tone: "accent", text: hours(realDay) },
        ],
        { caption: "Real hours each one takes in the live world." },
      ),
      p(`So a load that takes two game days to deliver takes about ${hours(2 * realDay)} of your life. If you check in a few times a day, you'll catch most of what happens. Your dispatcher handles the rest, following the rules you give it (${link("standing-orders", "Standing orders")}).`),
      julia(`The market never sleeps, so I recommend that one of us does. You first.`),
      h2("Test worlds"),
      globalThis.__LANES_SERVER__ ? p(WIKI_SERVER.worldsTest) : "",
      list([
        `<b>Private.</b> ${ho ? `The only companies in it are yours and ${standInsSaid(cfg, "one-truck carriers the game runs")}, which stand in for other players.` : "The only companies in it are yours and the AI companies."} No other player sees it, and nothing in it touches the live world.`,
        `<b>On this device.</b> It lives in your browser. If you start a new one, it replaces the old one. The game asks you once before it does that.`,
        `<b>Pause and speed.</b> You'll find the speeds in the top bar: Paused, Live pace, Day a minute, Day in 6 s and Day in 2 s. On a keyboard, press Space to pause and use the number keys to pick a speed.`,
        `<b>Two starts.</b> You can start as an owner-operator, like in the live world, or as a small fleet with two used trucks of your own and more money, so you can practice running several trucks.`,
        `<b>Play money.</b> FD earned in a test world stays there. It's for learning.`,
        `<b>Tied to its rules.</b> When the game's rules change, a test world made under the old rules won't run anymore. You'll have to start a new one.`,
      ]),
      h3("What a test world is good for"),
      list([
        `Trying a risky idea, like a long run into a slow market, and finding out in a few minutes how it turns out a month later.`,
        `Learning the screens without a clock pushing you.`,
        `Watching what your dispatcher does with rules you're not sure about.`,
      ]),
      p(`What it can't tell you is what other players will do. ${ho ? "The stand-ins in a test world follow simple rules" : "The AI companies in a test world act like the ones in the live world"}, but the live world has real people in it, and people surprise you.`),
      h2("One world, the same everywhere"),
      p(`Every time a world loads, the game rebuilds it step by step from the list of everything players have done in it, using the same rules. That's why your company looks the same on your phone and your laptop, and why the live world looks the same on every player's screen. If your page has older rules than the world, it won't run the world, because that could change what already happened. Reload the page to bring it up to date. ${link("one-fair-world", "One fair world")} explains how.`),
      p(globalThis.__LANES_SERVER__ ? WIKI_SERVER.worldsTabs : `If you have the game open in two tabs or on two devices, one runs the company and the others just watch. You can take over from a tab that's watching, and then the other one goes back to watching.`),
      globalThis.__LANES_SERVER__ ? p(WIKI_SERVER.worldsDevices) : "",
      inLanes({ screen: "Title screen", control: "Continue, Enter the world, or New test world" }, [
        list([
          `<b>Continue</b> shows your company's name and the date, and it takes you right back into your company.`,
          `<b>Enter the world</b> takes you into the shared live world, where you can start a company.`,
          `<b>New test world</b> is on the title screen of the public test site. It starts your private test world, and it asks you once before it replaces one you already have. On that site, Continue opens the test world you already have.`,
        ]),
      ]),
      h2("What this means for your decisions"),
      list([
        `In the live world, time costs you. When a truck waits a game day, that's ${hours(realDay)} of real time too, so plan for the hours you'll be away.`,
        `In a test world, time is free. Use the fast speeds to see where a plan leads before you try it for real.`,
        `You can't take anything back in the live world. When a screen asks you to confirm, read it.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Treating the live world like a test world.</b> You can't pause to save a load that won't make its delivery window.`,
        `<b>Expecting test-world results to carry over.</b> They don't. Only what you learned does.`,
        `<b>Leaving a test world on its fastest speed and walking away.</b> Months go by in minutes, and a company nobody's watching can run itself into trouble. It doesn't hurt anything, but it wastes your experiment.`,
      ]),
      julia(`I like test worlds. Nobody has ever lost their savings in one, and several people have found out what a reefer (a refrigerated trailer) costs without crying.`, "proud"),
      h2("Read next"),
      list([
        `Before: ${link("first-week", "Your first week")}.`,
        `Next: ${link("the-screen", "The screen and controls")}, then ${link("home-hub", "Choosing your home")}.`,
        `Deeper: ${link("game-time", "Game time")} explains the order things happen in during a game hour.`,
      ]),
      h2("How the Guide puts it"),
      g.html,
    ],
  });
};
