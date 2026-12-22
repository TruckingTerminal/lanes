import type { HelpEntry } from "../helplines.js";

/** Julia's help lines for the school (school/School.tsx, school/LessonCard.tsx, school/Door.tsx) and its doors. */
export const HELP_SCHOOL = {
  // --- The doors (ui/TopBar.tsx Menu, ui/More.tsx, school/Door.tsx) --------------------------------------------------
  "menu.school": "Opens the School: my lessons on every part of the game, from what a load is on up. Any lesson, any order.",
  "more.school": "Opens the School: my lessons, from what a load is on up. Nothing is locked, and Leave always brings you back.",
  "school.take": "Starts my lesson on this, right here. I point, you press, and Leave brings you back to this screen.",

  // --- The list (school/School.tsx) -----------------------------------------------------------------------------------
  "school.lesson": (t: string) => `Starts "${t}". I open the screens and point; you press. Leave whenever you like.`,
  "school.resume": (t: string) => `Picks "${t}" up at the step you left it. The game itself is as you left it too.`,
  "school.again": (t: string) => `Takes "${t}" again from the top. It stays ticked; the second time is quicker.`,

  // --- The lesson card (school/LessonCard.tsx) ------------------------------------------------------------------------
  "school.prev": "Back one step in this lesson. Only my card goes back; the game stays as it is.",
  "school.next": "On to the next step of the lesson.",
  "school.finish": "Finishes the lesson, ticks it off in the School and takes you back to where you started.",
  "school.answer": "Picks this answer. Right or not, I'll say why. Nobody keeps score; I barely keep the coffee warm.",
  "school.showMe": "Skips doing it: I point at the control and say what it does. Nothing in the game changes.",
  "school.doIt": "Back to doing it yourself. I'll wait, and tick it the moment it's done.",
  "school.wiki": "Opens this lesson's article in the wiki, in a window of its own: the same ground, in more depth.",
} satisfies Record<string, HelpEntry>;
