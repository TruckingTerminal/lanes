import type { EconomyConfig } from "@lanes/config";
import { article, h2, inLanes, julia, link, list, p, steps } from "../../kit.js";
import { controls, said } from "../../w6b-shared.js";

/**
 * R13, reporting bugs and ideas. True to ui/Walkthrough.tsx ReportCard (the form: a bug or an idea, at least three
 * characters, cut at 2,000) and live.ts report (what a live world's report carries, and the last 50 kept per player);
 * a test world sends nothing and copies the report to the clipboard. The menu row is TopBar.tsx menuRows.
 */
export default (_cfg: EconomyConfig) =>
  article({
    id: "feedback",
    section: "reference",
    title: "Reporting bugs and ideas",
    summary: "How to tell the team about a bug or an idea from inside the game, what the report carries with it, and how to write one that gets fixed.",
    level: "reference",
    body: [
      p(
        "LANES is young, and the people who play it find things the people who build it miss. There is one form for both: a bug, when the game did something wrong or something you didn't expect, and an idea, when you want something it doesn't do yet. The team reads them. The form doesn't promise an answer, and an idea isn't a promise that it will ship.",
      ),
      h2("Where the form is"),
      inLanes(
        { screen: "The menu", control: "≡ › Report a bug or an idea" },
        p("Open the menu at the top of the screen and pick <b>Report a bug or an idea</b>. The form opens over whatever you were doing, so the screen behind it is the one the report describes."),
      ),
      steps([
        "Pick <b>A bug</b> or <b>An idea</b>.",
        "Type what happened, or what you'd want. A few words is enough to send; a few sentences is better.",
        "Press <b>Send</b>. The form closes and the game carries on.",
      ]),
      controls([
        [said("A bug", "ui/Walkthrough.tsx"), "report.bug"],
        [said("An idea", "ui/Walkthrough.tsx"), "report.idea"],
        ["the text box under them", "report.text"],
        [`${said("Send", "ui/Walkthrough.tsx")}, in the live world`, "report.send"],
        [`${said("Send", "ui/Walkthrough.tsx")}, in a test world`, "report.sendTest"],
      ]),
      p(
        `The More screen has a second way in for ideas: a line that asks what you'd want there. It opens the same note. See ${link("screens-more")} for where it sits.`,
      ),
      h2("What the report carries"),
      p("You type the words. The game adds a few facts so the team can find the moment you mean, and nothing else:"),
      list([
        "the kind (bug or idea) and your text;",
        "the game day and hour, and the real time you sent it;",
        "the tab you were on, your company's name and the truck you had selected, if any;",
        "your browser's name, cut short;",
        "in the live world, the rules the world runs (its ruleset) and your last few orders: what kind each was and the game minute it went in.",
      ]),
      p(
        "No email address, no wallet, no password. The line under the text box says no email and no wallet. Reports are stored with your player id, so the team can see which reports came from the same person, and only your most recent ones are kept.",
      ),
      h2("In a test world"),
      p(
        `A test world is yours alone and talks to nobody, so it sends no reports. The button there copies the report to your clipboard instead, as text, with the same facts attached except the live world's ruleset and your last orders. Paste it wherever the team asked you to send test notes. See ${link("worlds")} for the difference between the worlds.`,
      ),
      h2("How to write one that helps"),
      list([
        "<b>For a bug:</b> what you did, what you saw, and what you expected instead. \"Pressed Book now on the Memphis load, the truck stayed idle and the load vanished\" beats \"booking is broken\".",
        "<b>Name the thing.</b> The truck's number, the city, the load's route. The report knows your tab and selected truck; it doesn't know which of twelve loads you meant.",
        "<b>Send it soon.</b> The game day and your last orders travel with the report. Sent a week later, they describe a different week.",
        "<b>One thing a report.</b> Two bugs in one report tend to get one fix.",
        "<b>For a balance complaint,</b> give the figures you saw: the rate, the miles, what the load cost you. \"Reefer loads out of Phoenix lose money at Book now\" with three examples is something the team can check. \"Reefers are bad\" isn't.",
        "<b>For an idea,</b> say what you were trying to do when you wanted it. The problem is often more useful than the proposed fix.",
      ]),
      julia(
        "I read over the team's shoulder sometimes. The best reports read like a dispatcher's call: where, what, when, and what you expected. The worst ones are just a row of exclamation marks. Those I enjoy too, but differently.",
      ),
      h2("What happens next"),
      p(
        `Nothing visible, usually. The team sorts reports, checks the bugs against the world's records and weighs ideas against the rest of the plan. Fixes go out with the game's updates, and when the rules change the world moves to them for everyone at once. There is no reply in the game, and no reward for a report. What is planned, loosely, is in ${link("roadmap")}; plans change, and a report can change them.`,
      ),
    ],
  });
