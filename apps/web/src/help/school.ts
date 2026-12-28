import type { HelpEntry } from "../helplines.js";

/** Julia's help lines for the school (school/School.tsx, school/WatchSheet.tsx, school/LessonCard.tsx, school/Door.tsx) and its doors. */
export const HELP_SCHOOL = {
  // --- The doors (ui/TopBar.tsx Menu, ui/More.tsx, school/Door.tsx) --------------------------------------------------
  "menu.school": "Opens the School: my lessons on every part of the game, starting with what a load is. Take any lesson, in any order.",
  "more.school": "Opens the School: my lessons, starting with what a load is. Nothing is locked, and Leave always brings you back.",
  "school.take": "Starts my lesson on this, right here. I point and you press. Leave brings you back to this screen.",

  // --- The list (school/School.tsx) -----------------------------------------------------------------------------------
  "school.lesson": (t: string) => `Starts "${t}". I open the screens and point, and you press. Leave whenever you like.`,
  "school.resume": (t: string) => `Picks "${t}" up at the step where you left it. The game is where you left it, too.`,
  "school.again": (t: string) => `Starts "${t}" over from the top. It keeps its check mark, and it goes faster the second time.`,
  "school.watch": (t: string) => `Opens my video lesson "${t}". Press play when you're ready, and close it whenever you like.`,

  // --- The lesson card (school/LessonCard.tsx) ------------------------------------------------------------------------
  "school.prev": "Goes back one step in this lesson. Only my card goes back. The game stays the way it is.",
  "school.next": "Goes on to the next step of the lesson.",
  "school.finish": "Finishes the lesson, checks it off in the School and takes you back to where you started.",
  "school.answer": "Picks this answer. Right or wrong, I'll tell you why. Nobody keeps score. I can barely keep my coffee warm.",
  "school.showMe": "Skips doing it yourself. I'll point at the control and tell you what it does. Nothing in the game changes.",
  "school.doIt": "Takes you back to doing it yourself. I'll wait, and I'll check it off as soon as you're done.",
  "school.wiki": "Opens this lesson's article in the wiki, in its own window. It covers the same things in more depth.",
} satisfies Record<string, HelpEntry>;
