import { ask, did, doIt, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * 9.6: every way to an answer. Help's search, its picture cards and the wiki's door (ui/panels/Guide.tsx), a figure's explain
 * sheet, What now? (ui/WhatNow.tsx) and Report in the menu (ui/TopBar.tsx). The do: words typed in Help's search (did.search).
 */
export const HELP_AT_HAND = lesson({
  id: "help-at-hand",
  course: "world",
  title: "Help at hand",
  aim: "Find any answer fast: Help's search, the wiki, a number's explain sheet, What now? and a note to the team.",
  minutes: 4,
  wiki: "the-screen",
  steps: [
    say("Nobody remembers every rule, and on Mondays that includes me. So the game keeps answers close. Rest on any control and you get a line about it. Tap a number with a dotted underline and you get an explanation. Help and the wiki have the long version, and What now? tells you the one thing to do next.", { mood: "wave" }),
    show("guide.search", "Help, under More, opens on this search box and eight picture cards for the things players most want to do. Each card is one screen of steps, with your own numbers and a button to each place. Every page of the in-game guide is a tap away.", {
      open: go.to("guide.search"),
      notHere: "This would be Help's search box, under More. Help opens once you book or bid on your first load. Until then, this school and What now? are your guides.",
      mood: "point",
    }),
    doIt("Try it: type a word from the game in Help's search box, like late, fuel or bid. You'll get the pages that talk about it.", {
      target: "guide.search",
      open: go.to("guide.search"),
      done: did.search(),
      doneSay: "There you go: every page that mentions it. When a word on screen puzzles you, that box is the quickest way to look it up.",
      showMe: {
        say: "This is Help's search box. Type a word from the game here, and it lists every page of the guide that talks about it. Tap a page to open it.",
        target: "guide.search",
        notHere: "Help's search box is at the top of Help, under More, which opens once you book or bid on your first load.",
      },
    }),
    show(["guide.wiki", "guide.docs"], "The Wiki door, next to the search box, opens the LANES Wiki in its own window. It has the long version of everything here, the real trucking behind it, a search and a glossary. Each lesson's card has a door to its article too.", {
      open: go.fold("guide", "guide.every"),
      notHere: "This would be the door to the wiki, next to Help's search box. Help opens once you book or bid on your first load.",
    }),
    say("You can tap any number with a dotted underline to open its explain sheet. It says what the number is, how it's worked out from your own numbers, what moves it, and what to do next. No jokes on those. I know when to be plain."),
    show("now.chip", "What now? asks me for the one best thing to do right now. You get one reason, in your own numbers, and a button that takes you there. On a laptop, the ? key asks too. An amber dot on it means something more urgent is waiting, like an idle truck that could be earning.", {
      open: go.to("now.chip"),
      notHere: "What now? is in my strip at the top of the screen once your company is set up. Right now my strip has a card or a line in its place. It comes back when I'm quiet.",
    }),
    show("menu.report", "Report, in the menu, opens a short form for telling the team about a bug or an idea. It sends the day, your company and the screen you're on, so the team can find the problem. They read every one, even the grumpy ones.", {
      open: go.menu(),
      notHere: "This would be Report, in the menu at the top. You'll see the menu once your company is set up.",
    }),
    ask("A number on the Money tab has a dotted underline, and you have no idea what it means. What's the fastest way to find out?", [
      right("Tap it. Its explain sheet says what it is and how it's worked out.", "Right. The sheet uses your own numbers, so the answer is about your company, not companies in general."),
      wrong("Report it as a bug.", "Save Report for things that are really broken. A dotted underline means the answer is one tap away."),
      wrong("Search the wiki first.", "The wiki will know, but that's the long way around. Tap the number, and save the wiki for when you want the whole story."),
    ]),
    say("That's every way to get an answer. When in doubt, ask What now? If you're still in doubt, ask Help. And when something is really broken, tell the team. They like hearing from you. Mostly.", { mood: "laugh" }),
  ],
});
