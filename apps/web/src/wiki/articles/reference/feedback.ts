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
    summary: "How to tell the team about a bug or an idea from inside the game, what gets sent along with your report, and how to write one that gets fixed.",
    level: "reference",
    body: [
      p(
        "LANES is young, and the people who play it find things that the people who build it miss. There's one form for both bugs and ideas. A bug is when the game did something wrong, or something you didn't expect. An idea is something you want that the game doesn't do yet. The team reads both. The form doesn't promise an answer, and sending an idea doesn't mean it will end up in the game.",
      ),
      h2("Where the form is"),
      inLanes(
        { screen: "The menu", control: "≡ › Report a bug or an idea" },
        p("Open the menu at the top of the screen and pick <b>Report a bug or an idea</b>. The form opens on top of whatever you were doing, so the report knows which screen you were on."),
      ),
      steps([
        "Pick <b>A bug</b> or <b>An idea</b>.",
        "Type what happened, or what you'd like to see. A few words are enough to send it, but a few sentences are better.",
        "Press <b>Send</b>. The form closes and the game keeps going.",
      ]),
      controls([
        [said("A bug", "ui/Walkthrough.tsx"), "report.bug"],
        [said("An idea", "ui/Walkthrough.tsx"), "report.idea"],
        ["the text box under them", "report.text"],
        [`${said("Send", "ui/Walkthrough.tsx")}, in the live world`, "report.send"],
        [`${said("Send", "ui/Walkthrough.tsx")}, in a test world`, "report.sendTest"],
      ]),
      p(
        `There's a second way to send an idea on the More screen: a line that asks what you'd want there. It opens the same form. To see where it is, read ${link("screens-more")}.`,
      ),
      h2("What the report carries"),
      p("You type the words. The game adds only a few facts, so the team can find the moment you're talking about:"),
      list([
        "the kind (bug or idea) and your text;",
        "the game day and hour, and the real time you sent it;",
        "the tab you were on, your company's name, and the truck you had selected, if there was one;",
        "a shortened version of your browser's name;",
        "in the live world, the rules the world runs on (its ruleset) and your last few orders, with what kind each one was and the game minute it went in.",
      ]),
      p(
        "It doesn't send your email address, your wallet or your password. The line under the text box reminds you there's no email and no wallet in it. Reports are stored with your player id, so the team can see which ones came from the same person. Only your most recent reports are kept.",
      ),
      h2("In a test world"),
      p(
        `A test world is yours alone and doesn't talk to anyone, so it doesn't send reports. Instead, the button there copies the report to your clipboard as text. It has the same facts, except for the live world's ruleset and your last orders. Paste it wherever the team asked you to send test notes. To see how the worlds differ, read ${link("worlds")}.`,
      ),
      h2("How to write one that helps"),
      list([
        "<b>For a bug:</b> say what you did, what you saw, and what you expected instead. \"I pressed Book now on the Memphis load, the truck stayed idle and the load vanished\" is a lot more useful than \"booking is broken\".",
        "<b>Name the thing.</b> Give the truck's number, the city or the load's route. The report knows which tab you were on and which truck you had selected, but it doesn't know which of twelve loads you meant.",
        "<b>Send it soon.</b> The game day and your last orders go along with the report. If you send it a week later, they describe a different week.",
        "<b>Stick to one thing per report.</b> Two bugs in one report tend to get one fix.",
        "<b>If you think something is unfair or out of balance,</b> give the figures you saw: the rate, the miles, and what the load cost you. \"Reefer loads out of Phoenix lose money at Book now\" with three examples is something the team can check. \"Reefers are bad\" isn't.",
        "<b>For an idea,</b> say what you were trying to do when you wanted it. The problem is often more useful to the team than the solution.",
      ]),
      julia(
        "I read over the team's shoulder sometimes. The best reports sound like a good dispatcher on the phone: where, what, when, and what you expected. The worst ones are just a row of exclamation points. I enjoy those too, but differently.",
      ),
      h2("What happens next"),
      p(
        `Usually, nothing you can see. The team sorts the reports, checks the bugs against the world's records, and weighs the ideas against everything else in the plan. Fixes go out with the game's updates. A world keeps the rules it was opened on, and they're the same for everyone in it (${link("one-fair-world")}). You won't get a reply in the game, and there's no reward for a report. You can see a rough version of the plan in ${link("roadmap")}. Plans change, and your report could be what changes them.`,
      ),
    ],
  });
