import type { EconomyConfig } from "@lanes/config";
import { WIKI_SERVER } from "../../../copy-server.js";
import { article, clock, days, h2, h3, hours, inLanes, julia, link, list, num, p, steps, table, term, timeline } from "../../kit.js";

/** R9: the game's clock: hours, rounds, days, weeks, months and the year, and the order an hour's work is done in. */
export default (cfg: EconomyConfig) => {
  const t = cfg.time;
  const rounds = [...t.boardRoundHours];
  const hoursPerDay = t.gameMinutesPerDay / 60;
  const realMinPerGameHour = (t.realHoursPerGameDayLive * 60) / hoursPerDay;
  const realHoursPerRoundGap = ((rounds.length > 1 ? rounds[1]! - rounds[0]! : hoursPerDay) * t.realHoursPerGameDayLive) / hoursPerDay;
  const realDaysPerYear = (t.daysPerSeason * t.realHoursPerGameDayLive) / 24;
  const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const firstDay = WEEK[t.weekdayOfDay0]!;
  const weekCloses = WEEK[(t.weekdayOfDay0 + 6) % 7]!;
  const months = Math.floor(t.daysPerSeason / t.daysPerMonth);
  const lastMonthDays = t.daysPerSeason - (months - 1) * t.daysPerMonth;
  const look = cfg.bookNow.autoEveryHours;

  return article({
    id: "game-time",
    section: "reference",
    title: "Game time",
    summary: "The game's clock: how long an hour, a round, a day, a week, a month and a year last, in game time and real time, and the order things happen in each hour.",
    level: "reference",
    body: [
      p(`LANES runs on a game clock, and in the live world it never stops. Everything that happens, from a truck moving to a bid being settled to a bill arriving, happens at a certain game hour, and it's the same hour on every screen. This page shows you how the clock works.`),
      h2("The units"),
      table(
        ["Unit", "Game time", "In the live world"],
        [
          ["An hour", "60 game minutes", `${num(realMinPerGameHour)} real minutes`],
          [term("board-round", "A board round"), `at ${rounds.map(clock).join(" and ")}`, `every ${hours(realHoursPerRoundGap)} of real time`],
          ["A day", hours(hoursPerDay), hours(t.realHoursPerGameDayLive)],
          ["A week", days(7), `${num((7 * t.realHoursPerGameDayLive) / 24, 2)} real days`],
          ["A month", days(t.daysPerMonth), `${num((t.daysPerMonth * t.realHoursPerGameDayLive) / 24, 1)} real days`],
          ["A year", days(t.daysPerSeason), `about ${num(realDaysPerYear)} real days`],
        ],
      ),
      p(`The calendar starts on a ${firstDay}, and dock hours depend on the day of the week (${link("docks")}). The year has ${num(months)} months of ${days(t.daysPerMonth)}, except that December has ${days(lastMonthDays)} so the year adds up to ${days(t.daysPerSeason)}.`),
      julia(`A game day is ${hours(t.realHoursPerGameDayLive)} of yours. That's long enough for a load to cross a state while you have lunch. It's also short enough that a whole game week goes by before you've finished your real one.`),
      h2("A day"),
      timeline(
        [
          ...rounds.map((h) => ({ at: h, label: `Round ${clock(h)}`, tone: "accent" as const })),
          { at: hoursPerDay, label: "Day closes", tone: "sun" },
        ],
        { from: 0, to: hoursPerDay, unit: clock, caption: `A game day has two board rounds, a check for Book now loads every ${hours(look)}, and a close at midnight.` },
      ),
      list([
        `<b>Board rounds</b> run at ${rounds.map(clock).join(" and ")}. The bids placed since the last round are settled, the winners find out, and new freight is posted (${link("bidding")}).`,
        `<b>Book now</b> is open all day. Dispatchers that book between rounds check for loads every ${hours(look)} (${link("book-now")}).`,
        `<b>Midnight</b> closes the day. On some days, it also closes the week, the month or the year.`,
      ]),
      h2("The order of an hour"),
      p(`Every game hour, the world does things in the same order. That matters when two things seem to happen at the same time:`),
      steps([
        `<b>Trucks move.</b> Each truck drives, loads, unloads or rests for the hour. This is when inspections, breakdowns and crashes happen on the road.`,
        `<b>Staff moves are settled</b> if an offer was waiting for a truck's next stop.`,
        `<b>The clock moves</b> to the next hour.`,
        `<b>A board round</b>, if a round runs at this hour.`,
        `<b>A check for Book now loads</b>, if it's time for one. They come every ${hours(look)}.`,
        `<b>The day's close</b>, if this hour is midnight.`,
      ]),
      h3("What closes at midnight"),
      table(
        ["When", "What happens"],
        [
          ["Every day", "Trucks you ordered arrive, liquidations (companies being shut down and sold off) move forward, and safety suspensions run out. Insurance policies that are due get renewed. Drivers' days away, days off, fatigue and per diem (what you pay a driver who's idle away from home) are counted. Invoices that are due get paid. Idle fees and the fuel idle trucks burn are charged."],
          [`Every week (at the end of each ${weekCloses})`, "You're charged for overhead, lease minimums, loan payments, staff pay, insurance and yard rent. Your safety record is scored, and any audit that's due takes place. Standing and contracts are reviewed. Then comes the holding cost, and last of all the insolvency check."],
          [`Every ${days(t.daysPerMonth)}`, "The published stabilizers move, and so do the insurance market and dealer prices. The fuel tax is billed, and the month's report is written."],
          [`Every ${days(t.daysPerSeason)}`, "The year closes, and every operating authority and broker license renews."],
        ],
      ),
      p(`The order within the week is worth knowing. The bills come first and the insolvency check comes last, so your company has already been charged for the week's costs by the time it's judged on them (${link("going-broke")}). The month's close happens every ${days(t.daysPerMonth)}, counted from the world's first day, so it doesn't always land on the last day of a calendar month.`),
      h2("Live and test"),
      list([
        `<b>The live world</b> runs on the real clock, with a game day every ${hours(t.realHoursPerGameDayLive)}. ${globalThis.__LANES_SERVER__ ? "It keeps running while you're away." : "It never pauses and nothing resets."} ${globalThis.__LANES_SERVER__ ? WIKI_SERVER.gameTime(link("one-fair-world")) : `When you give an order, it takes effect about half a real minute later, at the same game minute on every screen (${link("one-fair-world")}).`}`,
        `<b>A test world</b> is your own copy. You can pause it, run it at the live world's pace, or speed it up until a game day takes a few real seconds. The speed only changes how fast the hours go by, never what happens in them.`,
      ]),
      julia(`People ask me what time it is in LANES. It's always the same time for everyone, which is more than I can say for the wall clocks in my old dispatch office.`, "proud"),
      inLanes({ screen: "Top bar", control: "the clock" }, [
        p(`The top bar shows the game's date and time. In a test world, it has the speed controls too. The times on a truck's card and a load's sheet use the same clock.`),
        p(`<b>Read next:</b> ${link("worlds")}, ${link("one-fair-world")}, ${link("the-screen")}.`),
      ]),
    ],
  });
};
