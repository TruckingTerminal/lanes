import { ask, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * 9.3: following the market's news. The news screen's front page (news.ts, ui/panels/Economy.tsx), the month's report on
 * Intel (ui/EconomyReport.tsx), and the CB radio over the map (radio.ts, ui/Radio.tsx; the menu's switch in ui/TopBar.tsx).
 * Who talks on the CB depends on population.humansOnly: there, any company's truck at the city, a person's signing as "A trucker".
 */
export const ECONOMY_AND_RADIO = lesson({
  id: "economy-and-radio",
  course: "world",
  title: "The news and the radio",
  aim: "Follow the market through the news, the month's report and the CB, and know what each one is good for.",
  minutes: 4,
  wiki: "radio-and-news",
  steps: [
    say("Two things tell you what the world is up to. The news is a daily front page with the world's numbers. The CB radio is chatter over the map, one line at a time, about what's happened on the road. Neither is advice. Both are true, which is more than you can say for most gossip.", { mood: "wave" }),
    show(["more.news", "more.newsSoon"], "News, under More, opens the front page of the Economy screen. It comes out at midnight and covers the last full day. The headline is the biggest change in freight, rates, diesel or the carriers, and the three biggest stories are under it.", {
      open: go.more(),
      notHere: "This would be News, one of the screens under More. More opens once you book or bid on your first load. The news itself starts after the world's first month.",
      mood: "point",
    }),
    show("econ.read", "Once a month you get the market report: rates, loads and costs for everyone together, with this month compared to last month and a year ago. It doesn't show any one company's numbers, so nobody's secrets get out. It's in the last section on Intel.", {
      open: go.to("econ.read"),
      notHere: "This would be the month's market report, in the last section on Intel. The first one comes out when the world's first month closes, and Intel opens once you book or bid on your first load.",
    }),
    say((x) =>
      x.cfg.population.humansOnly.enabled
        ? `Every CB line is about something real: a long load booked or delivered, a breakdown, a market turning hot or cold for your trailer, a change in diesel, a rival passing you. Any company's driver in that city may say it, and a person's signs as "A trucker". It never gives away a load's pay, a bid or anyone's cash.`
        : "Every CB line comes from something that really happened: a long load booked or delivered, a breakdown, a market turning hot or cold for your trailer, a change in diesel, a rival passing you. Tap a line to open what it's about. It never gives away a load's pay, a bid or anyone's cash.",
    ),
    show("economy.cb", "On the Economy screen, On the CB keeps the radio's latest lines, newest first, in case you missed one. Tap a line to see what it was about.", {
      open: go.to("economy.cb"),
      notHere: "This would be the CB's latest lines, on the Economy screen. Economy opens after the world's first month. Take this step again then.",
    }),
    show(["menu.radio.on", "menu.radio.off"], "CB radio, in the menu, turns the chatter over the map on or off, on this device only. Everything it says shows somewhere else too, so all you lose by turning it off is the company.", {
      open: go.menu(),
      notHere: "This would be the CB radio switch, in the menu at the top. You'll see the menu once your company is set up.",
    }),
    ask("A CB line says a city has gone cold for your trailer. What do you do?", [
      right("Look at Rates before I decide anything.", "Right. A CB line is a reason to look, not a verdict. Rates tells you how cold the city is, and whether it matters for your trucks."),
      wrong("Move every truck out of there right away.", "That's a lot of empty miles over one line of chatter. Check the market first. Cold markets warm up again."),
      wrong("Ignore it. The CB makes things up.", "It doesn't. Every line comes from something that really happened. Take a look, then use your own judgment."),
    ]),
    say("Read the front page once a day and keep half an ear on the CB. When rates and diesel move together, you'll see which way the month is heading before it gets there.", { mood: "laugh" }),
  ],
});
