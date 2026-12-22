import type { EconomyConfig } from "@lanes/config";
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
    summary: "The game's clock: how long an hour, a round, a day, a week, a month and a year last, in game time and real time, and the order in which an hour's work is done.",
    level: "reference",
    body: [
      p(`LANES runs on a game clock that never stops in the live world. Everything that happens, a truck moving, a bid clearing, a bill landing, happens at a game hour, and the same hour on every screen. This page is the clock's timetable.`),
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
      p(`The calendar's first day is a ${firstDay}, and dock hours follow its weekdays (${link("docks")}). The year has ${num(months)} months of ${days(t.daysPerMonth)}, with December running long to ${days(lastMonthDays)} so the year comes out at ${days(t.daysPerSeason)}.`),
      julia(`A game day is ${hours(t.realHoursPerGameDayLive)} of yours. That's long enough for a load to cross a state while you have lunch, and short enough that a week of game time passes before you've finished your real one.`),
      h2("A day"),
      timeline(
        [
          ...rounds.map((h) => ({ at: h, label: `Round ${clock(h)}`, tone: "accent" as const })),
          { at: hoursPerDay, label: "Day closes", tone: "sun" },
        ],
        { from: 0, to: hoursPerDay, unit: clock, caption: `A game day: two board rounds, a look for Book now every ${hours(look)}, and the day's close at midnight.` },
      ),
      list([
        `<b>Board rounds</b> run at ${rounds.map(clock).join(" and ")}. Bids placed since the last round clear, winners are told, and new freight is posted (${link("bidding")}).`,
        `<b>Book now</b> is open all day. Dispatchers that book between rounds look every ${hours(look)} (${link("book-now")}).`,
        `<b>Midnight</b> closes the day, and on some days the week, the month or the year with it.`,
      ]),
      h2("The order of an hour"),
      p(`Every game hour, the world does its work in the same order. It matters when two things happen "at once":`),
      steps([
        `<b>Trucks move.</b> Each truck drives, loads, unloads or rests for the hour. Inspections, breakdowns and crashes on the road happen here.`,
        `<b>Staff moves settle</b> where an offer was waiting for a truck's next stop.`,
        `<b>The clock ticks</b> to the next hour.`,
        `<b>A board round</b>, if this is a round's hour.`,
        `<b>A look for Book now</b>, if this hour is on its ${hours(look)} grid.`,
        `<b>The day's close</b>, if this hour is midnight.`,
      ]),
      h3("What closes at midnight"),
      table(
        ["When", "What happens"],
        [
          ["Every day", "Ordered trucks arrive, wind-ups move on, safety suspensions run out, insurance policies due renew, drivers' days out, days off, fatigue and per diem are counted, invoices due are paid, idle fees and the idle truck's fuel are charged."],
          [`Every week (the close of each ${weekCloses})`, "Overhead, lease minimums, loan payments, staff pay, insurance, yard rent; the safety record is scored and any audit due happens; standing and contracts are reviewed; the holding cost, then the insolvency check."],
          [`Every ${days(t.daysPerMonth)}`, "The published stabilizers move, the insurance market and dealer prices step, the fuel tax is billed, and the month's report is written."],
          [`Every ${days(t.daysPerSeason)}`, "The year closes: every operating authority and broker licence renews."],
        ],
      ),
      p(`The week's order is worth knowing: bills land first and the insolvency check comes last, so a company sees the week's costs before it is judged on them (${link("going-broke")}). The month's close counts its own ${days(t.daysPerMonth)} from the world's first day, so it doesn't always fall on the calendar's month end.`),
      h2("Live and test"),
      list([
        `<b>The live world</b> runs on the real clock: a game day every ${hours(t.realHoursPerGameDayLive)}. It never pauses, nothing resets, and an order you give takes effect about half a real minute later, at the same game minute on every screen (${link("one-fair-world")}).`,
        `<b>A test world</b> is your own copy. You can pause it, run it at the live world's pace, or speed it up to a game day every few real seconds. Speed changes only how fast the hours pass, never what happens in them.`,
      ]),
      julia(`People ask me what time it is in LANES. It's always the same time for everyone, which is more than I can say for my old dispatch office's wall clocks.`, "proud"),
      inLanes({ screen: "Top bar", control: "the clock" }, [
        p(`The top bar shows the game's date and time, and in a test world the speed controls. A truck's card and the load sheet give their times on the same clock.`),
        p(`<b>Read next:</b> ${link("worlds")}, ${link("one-fair-world")}, ${link("the-screen")}.`),
      ]),
    ],
  });
};
