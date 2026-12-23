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
  aim: "Follow the market through the news, the month's report and the CB, and know what each is good for.",
  minutes: 4,
  wiki: "radio-and-news",
  steps: [
    say("Two things tell you what the rest of the world is up to. The news is a front page, once a day, about the world's figures. The CB radio is chatter over the map, a line at a time, about what has happened on the road. Neither is advice. Both are true, which is more than most gossip manages.", { mood: "wave" }),
    show(["more.news", "more.newsSoon"], "News, under More, opens the Economy screen at its front page. It's printed at midnight, from the last whole day: the headline is the biggest change among freight, rates, diesel and the carriers, with the three biggest stories under it.", {
      open: go.more(),
      notHere: "This would be News, among the doors under More. More opens once your first load is booked or bid on; the news itself starts once the world has had its first month.",
      mood: "point",
    }),
    show("econ.read", "Once a month comes the market report: rates, loads and costs for everyone together, this month beside the last and a year ago. Nobody's own figures, so nobody's secrets. It sits in the last fold on Intel.", {
      open: go.to("econ.read"),
      notHere: "This would be the month's market report, in Intel's last fold. The first one comes out when the world's first month closes, and Intel opens once your first load is booked or bid on.",
    }),
    say((x) =>
      x.cfg.population.humansOnly.enabled
        ? `Every CB line comes from something that really happened: a long load booked or delivered, a breakdown, a market turning hot or cold for your trailer, diesel's daily move, a rival passing you. Any company's driver at the city may say it; a person's signs as "A trucker". It never tells a load's pay, a bid or anyone's cash.`
        : "Every CB line comes from something that really happened: a long load booked or delivered, a breakdown, a market turning hot or cold for your trailer, diesel's daily move, a rival passing you. Tap a line to open what it's about. It never tells a load's pay, a bid or anyone's cash.",
    ),
    show("economy.cb", "On the Economy screen, On the CB keeps the last lines the radio said, newest first, for when you missed one. Tap a line to see what it was about.", {
      open: go.to("economy.cb"),
      notHere: "This would be the CB's last lines, on the Economy screen. Economy opens once the world has had its first month; take this step again then.",
    }),
    show(["menu.radio.on", "menu.radio.off"], "CB radio, in the menu, turns the chatter over the map on or off, on this device only. Everything it says shows somewhere else too, so turning it off loses you nothing but company.", {
      open: go.menu(),
      notHere: "This would be the CB radio switch, in the menu at the top. The menu is there once your company is set up.",
    }),
    ask("A CB line says a city has gone cold for your trailer. What do you do?", [
      right("Look at Rates before deciding anything.", "Right. A line is a prompt to look, not a verdict. Rates tells you how cold, and whether it matters for your trucks."),
      wrong("Move every truck out of there at once.", "That's a lot of empty miles on one line of chatter. Check the market first; cold markets warm up again."),
      wrong("Ignore it: the CB makes things up.", "It doesn't: every line comes from something that really happened. It's worth a look, then your own judgement."),
    ]),
    say("Read the front page once a day and keep half an ear on the CB. When rates and diesel move together, you'll see which way the month is heading before it gets there.", { mood: "laugh" }),
  ],
});
