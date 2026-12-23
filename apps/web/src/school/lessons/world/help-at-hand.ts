import { ask, did, doIt, go, lesson, right, say, show, wrong } from "../../kit.js";

/**
 * 9.6: every way to an answer. Help's search, its picture cards and the wiki's door (ui/panels/Guide.tsx), a figure's explain
 * sheet, What now? (ui/WhatNow.tsx) and Report in the menu (ui/TopBar.tsx). The do: words typed in Help's search (did.search).
 */
export const HELP_AT_HAND = lesson({
  id: "help-at-hand",
  course: "world",
  title: "Help at hand",
  aim: "Find any answer fast: Help's search, the wiki, a figure's explain sheet, What now? and a note to the team.",
  minutes: 4,
  wiki: "the-screen",
  steps: [
    say("Nobody remembers every rule, me included on a Monday. So the game keeps answers close: a line on every control when you rest on it, a sheet behind every figure with a dotted underline, Help and the wiki for the long version, and What now? for the one thing to do next.", { mood: "wave" }),
    show("guide.search", "Help, under More, opens on this search box and eight picture cards for what players most want to do. Each card is one screen of steps with your own figures and a button to each place. Every page of the in-game guide is a tap away.", {
      open: go.to("guide.search"),
      notHere: "This would be Help's search box, under More. Help opens once your first load is booked or bid on; until then, this school and What now? are your guides.",
      mood: "point",
    }),
    doIt("Try it: type a word from the game in Help's search box, like late, fuel or bid. You'll get the pages that talk about it.", {
      target: "guide.search",
      open: go.to("guide.search"),
      done: did.search(),
      doneSay: "There: every page that mentions it. When a word on screen puzzles you, that box is the quickest way in.",
      showMe: {
        say: "This is Help's search box. A word from the game, typed here, lists every page of the guide that talks about it, each a tap away.",
        target: "guide.search",
        notHere: "Help's search box sits at the top of Help, under More, which opens once your first load is booked or bid on.",
      },
    }),
    show(["guide.wiki", "guide.docs"], "The Wiki door, beside the search, opens the LANES Wiki in its own window: the long version of everything here, with the trucking behind it, a search and a glossary. Each lesson's card has a door to its article too.", {
      open: go.fold("guide", "guide.every"),
      notHere: "This would be the door to the wiki, beside Help's search. Help opens once your first load is booked or bid on.",
    }),
    say("A figure with a dotted underline can be tapped. Up comes its explain sheet: what the figure is, how it's worked out from your own numbers, what moves it, and the next step it suggests. No jokes on those; I know when to be plain."),
    show("now.chip", "What now? asks me for the one best thing to do right now, with one reason in your own figures and a button that goes there. On a laptop, the ? key asks too. An amber dot on it means something more pressing is waiting, like an idle truck that could be earning.", {
      open: go.to("now.chip"),
      notHere: "What now? sits in my strip at the top of the screen once your company is set up. Right now my strip has a card or a line in its place; it comes back when I'm quiet.",
    }),
    show("menu.report", "Report, in the menu, opens a short form to tell the team about a bug or an idea. It sends the day, your company and the screen you're on, so it can be found. Every one is read, even the grumpy ones.", {
      open: go.menu(),
      notHere: "This would be Report, in the menu at the top. The menu is there once your company is set up.",
    }),
    ask("A figure on the Money tab has a dotted underline and you've no idea what it means. Fastest way to find out?", [
      right("Tap it: its explain sheet says what it is and how it's worked out.", "Right. The sheet uses your own figures, so it answers for your company, not a general one."),
      wrong("Report it as a bug.", "Save Report for things that are really broken. A dotted underline means the answer is one tap away."),
      wrong("Search the wiki first.", "The wiki will know, but it's the long way round. Tap the figure; reach for the wiki when you want the whole story."),
    ]),
    say("That's every way to an answer. When in doubt, ask What now?. When still in doubt, ask Help. And when something is truly broken, tell the team. They like hearing from you. Mostly.", { mood: "laugh" }),
  ],
});
