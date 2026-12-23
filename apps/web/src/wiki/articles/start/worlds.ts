import type { EconomyConfig } from "@lanes/config";
import { standInsSaid } from "../../../copy.js";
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
          p(`Freight never really stops. Trucks run overnight, warehouses load at dawn, and a load posted on a Sunday evening may still have to be somewhere by Tuesday. A dispatcher who logs off for the weekend comes back to a different market.`),
          p(`The live world copies that: it keeps running whether you're watching or not.`),
        ],
        "A market that never closes",
      ),
      h2("The live world"),
      list([
        `<b>One world for everyone.</b> Every company on the map, ${ho ? "each one run by a player" : "players and AI alike"}, is in the same market as you, after the same loads.`,
        `<b>The real clock.</b> A game day passes every ${hours(realDay)} of real time. It never pauses, not for you and not for anyone.`,
        `<b>Nothing resets.</b> There are no saves and no undo. What you book is booked; what you buy is bought.`,
        `<b>Orders reach everyone at once.</b> Your action goes out to the world and takes effect a few moments later, at the same game minute on every screen.`,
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
      p(`So a load that takes two game days to deliver takes about ${hours(2 * realDay)} of your life. Check in a few times a day and you'll catch most of what happens; your dispatcher handles the rest by the rules you give it (${link("standing-orders", "Standing orders")}).`),
      julia(`The market does not sleep, so I recommend that one of us does. You first.`),
      h2("Test worlds"),
      list([
        `<b>Private.</b> ${ho ? `Only you and ${standInsSaid(cfg, "one-truck carriers the game runs")}, standing in for other players, are in it.` : "Only you and the AI companies are in it."} No other player sees it, and nothing in it touches the live world.`,
        `<b>On this device.</b> It lives in your browser. Starting a new one replaces the old one; the game asks once before it does.`,
        `<b>Pause and speed.</b> The top bar has the speeds: Paused, Live pace, Day a minute, Day in 6 s and Day in 2 s. On a keyboard, Space pauses and the number keys pick a speed.`,
        `<b>Two starts.</b> The owner-operator start, as in the live world, or a small fleet of two used trucks of your own with more money, for practice at running several trucks.`,
        `<b>Play money.</b> FD earned in a test world stays there. It's for learning.`,
        `<b>Tied to its rules.</b> When the game moves to new rules, a test world made under older ones can't be replayed; start a fresh one.`,
      ]),
      h3("What a test world is good for"),
      list([
        `Trying a risky idea, like a long run into a quiet market, and seeing in a few minutes how it ends a month later.`,
        `Learning the screens without a clock pushing you.`,
        `Watching how your dispatcher behaves under rules you're unsure about.`,
      ]),
      p(`What it can't tell you is what other players will do. ${ho ? "The stand-ins in a test world follow simple rules" : "The AI companies in a test world behave like the ones in the live world"}, but the live world has people in it, and people surprise you.`),
      h2("One world, the same everywhere"),
      p(`Each world is rebuilt from its own list of orders every time it loads, step by step, by the same rules. That's why your company looks the same on your phone and your laptop, and why the live world comes out the same on every player's screen. A page running older rules than the world won't run it rather than rewrite the past; reloading brings it up to date. ${link("one-fair-world", "One fair world")} explains how.`),
      p(`With the game open in two tabs or on two devices, one runs the company and the others watch. A watching tab can take over, and the other steps back to watching.`),
      inLanes({ screen: "Title screen", control: "Continue, Enter the world, or New test world" }, [
        list([
          `<b>Continue</b>, with your company's name and the date, takes you back into your company, right where you left it.`,
          `<b>Enter the world</b> enters the shared live world, to start a company there.`,
          `<b>New test world</b> is on the public test site's title screen: it starts your private test world, and asks once before it replaces one you already have. Its Continue opens the one you have.`,
        ]),
      ]),
      h2("What this means for your decisions"),
      list([
        `In the live world, time is a cost. A truck that waits a game day waited ${hours(realDay)} of real time too; plan for the hours you'll be away.`,
        `In a test world, time is free. Use the fast speeds to see where a plan leads before you try it for real.`,
        `Nothing in the live world can be taken back. When a screen asks you to confirm, read it.`,
      ]),
      h2("Common mistakes"),
      list([
        `<b>Treating the live world like a test world.</b> There's no pause to save a load that won't make its window.`,
        `<b>Expecting test-world results to carry over.</b> They don't; only the lessons do.`,
        `<b>Leaving a test world on its fastest speed and walking away.</b> Months pass in minutes, and an unwatched company can run itself into trouble. Harmless there, but a wasted experiment.`,
      ]),
      julia(`I like test worlds. Nobody ever lost their savings in one, and several people have learned what a reefer costs without crying.`, "proud"),
      h2("Read next"),
      list([
        `Before: ${link("first-week", "Your first week")}.`,
        `Next: ${link("the-screen", "The screen and controls")}, then ${link("home-hub", "Choosing your home")}.`,
        `Deeper: ${link("game-time", "Game time")} has the order of things inside a game hour.`,
      ]),
      h2("How the Guide puts it"),
      g.html,
    ],
  });
};
