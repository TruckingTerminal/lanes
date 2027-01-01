/**
 * Help lines: Julia's word on every pressable control. First what pressing it does, then why a player would, in one or
 * two short sentences of about 140 characters at most; any trucking word explained in the same line or left out. She is
 * the same person as in her caption and the guide: poised, warm, dry by understatement, a small aside in about one line
 * in four, none where a press costs money, can't be undone, or something has gone wrong. She never scolds and never lists
 * rules.
 *
 * A control names its line with `data-help` (help() below), and helptip.ts shows it after a hover, at keyboard focus, or
 * at a long press. A line that needs a word from the screen (a company's name, a screen to go back to) takes it as `arg`;
 * a figure is never typed here, it comes in through `arg` from the engine or the config. A shut control shows why it is
 * shut instead (`shut`, the reason the page already gives). An entry may later carry `more`, a longer word from her that
 * opens the guide's topic; nothing reads it yet.
 *
 * The keys are grouped by the screen that draws the control: the way back, the title, the menu and the report form here,
 * the other screens in help/desk.ts, help/office.ts, help/world.ts and help/school.ts. A new control takes a new key; the guard tests
 * (apps/web/test/help-lines*.test.ts) fail for a control with no key, and for a key with no line.
 */
import { HELP_SERVER, HELP_SERVER_SIGN_IN } from "./copy-server.js";
import { HELP_DESK } from "./help/desk.js";
import { HELP_OFFICE } from "./help/office.js";
import { HELP_SCHOOL } from "./help/school.js";
import { HELP_SALE } from "./help/sale.js";
import { HELP_WORLD } from "./help/world.js";
import { HELP_FEES } from "./help/fees.js";
import { HELP_LOT } from "./help/lot.js";
import { HELP_PRO } from "./help/pro.js";

export type HelpLine = string | ((arg: string) => string);
export type HelpEntry = HelpLine | { line: HelpLine; more?: string };

export const HELP = {
  // --- The way back (ui/Back.tsx) ----------------------------------------------------------------------------------
  "back.back": (to: string) => (to ? `Takes you back to ${to}, right where you left it. Esc does the same, if you like the keyboard.` : "Takes you back to the last screen, right where you left it. Esc does the same."),
  "back.close": "Closes this and takes you back to what's underneath. You won't lose anything you set here. Esc does the same.",

  // --- The title screen (ui/App.tsx) -------------------------------------------------------------------------------
  "title.continue": "Takes you back to your company, right where you left it. The trucks missed you. Probably.",
  "title.enter": "Takes you into the live world, the one every player shares. Start your company there, or run the one you have.",
  "title.signIn": globalThis.__LANES_SERVER__ ? HELP_SERVER_SIGN_IN : "Sign in to claude.ai so this page can run a company in your name. Anyone can watch, but you need a name to drive.",
  "title.retry": "Tries the live world again. Most of the time, the connection only dropped for a moment.",
  "title.connecting": "We're connecting to the world now. This button wakes up by itself as soon as it answers.",
  "title.notOpen": "The live world hasn't opened yet. Its owner has to open it, and until then there's nothing to drive.",
  "title.update": "This page and the live world are on different rules right now. Reload in a little while.",
  "title.openWorld": "Opens the shared live world for every player. From then on it runs day and night, like a real market.",
  "title.newTest": "Starts a private practice world on this device. Nobody else can see it, so break whatever you like and learn.",
  "title.newTestAsk": (co: string) => `Starts a fresh practice world in place of ${co}. You can't get the old one back, so I'll check with you first.`,
  "title.replace": (co: string) => `Throws ${co} away and starts a fresh practice world. You can't undo this.`,
  "title.keep": (co: string) => `Keeps ${co} just the way it is and closes this question.`,
  "title.testWorld": "Opens your private practice world. The live world keeps running without you. It's very independent.",
  "title.backToLive": "Leaves the practice world and takes you back to the live one, where your real company is.",
  "title.fullScreen": "Fills the whole screen with the game. You get more map and fewer browser tabs staring at you.",
  "title.exitFullScreen": "Takes you back to a normal window. Esc does the same.",

  // --- The menu under the three bars (ui/TopBar.tsx Menu) ----------------------------------------------------------
  "menu.open": "Opens the menu: the title screen, full screen, motion, sound, the CB radio and a note to the team.",
  "menu.close": "Closes the menu and leaves everything the way you set it. Esc does the same.",
  "menu.title": "Takes you to the title screen. Your company will be waiting. Back or Continue brings you right back here.",
  "menu.report": "Opens a short form to tell the team about a bug or an idea. We read every one, even the grumpy ones.",
  "menu.live": "Leaves the practice world and takes you back to the live one, where your real company is.",
  "menu.motion.full": "Everything moves: the scenes, the trucks and all the little touches. It's the full show.",
  "menu.motion.calm": "You get quick fades and nothing that loops. It's easier on your eyes, and on a slow phone.",
  "menu.motion.still": "Nothing on the screen moves. When something changes, it changes right away. It's as calm as a Volga winter.",
  "menu.sound.off": "Turns every sound off. Good for the office, or the bedroom at two in the morning.",
  "menu.sound.low": "Plays quiet sounds for a booking, the road and your pay. It's enough to notice, but not enough to wake anyone.",
  "menu.sound.on": "Plays sounds for a booking, the road and your pay, and buzzes your phone too. It's the good kind of noise.",
  "menu.wiki": "Opens the LANES Wiki in its own window: every rule, every trucking word, and search. The game keeps going here.",
  "menu.wikiGuide": "Opens Help, the guide to every rule in the game. You can't get to the full wiki from this version.",
  "menu.radio.off": "Hides the truckers' chatter over the map. The road gets very quiet.",
  "menu.radio.on": "Shows truckers talking over the map about what just happened on the road. It's gossip, but it's useful.",

  // --- The report form (ui/Walkthrough.tsx ReportCard) -------------------------------------------------------------
  "report.bug": "Marks this as a bug: something went wrong, or it did something you didn't expect.",
  "report.idea": "Marks this as an idea: something you'd like to see in the game. A dispatcher's eye is exactly what we need.",
  "report.text": "Type it here. For a bug, tell us what you did, what you saw and what you expected. For an idea, tell us what and why.",
  "report.send": "Sends it to the team, along with the details listed under the box, so we can track it down.",
  "report.sendTest": "Copies it to your clipboard. A practice world doesn't send reports, so paste it wherever you talk to the team.",
  // --- The other screens, a file each (help/) -----------------------------------------------------------------------
  ...HELP_DESK,
  ...HELP_OFFICE,
  ...HELP_WORLD,
  ...HELP_SCHOOL,
  ...HELP_FEES,
  ...HELP_SALE,
  ...HELP_LOT,
  ...HELP_PRO,
  // The controls of the server's page alone (copy-server.ts): left out of a build that has none of them.
  ...((globalThis.__LANES_SERVER__ === false ? {} : HELP_SERVER) as typeof HELP_SERVER),
} satisfies Record<string, HelpEntry>;

export type HelpKey = keyof typeof HELP;

/** Whether a string names a line. */
export const isHelpKey = (k: string): k is HelpKey => Object.prototype.hasOwnProperty.call(HELP, k);

/** A key's line, its word put in; null for a key with no line. */
export function helpLine(key: string, arg = ""): string | null {
  if (!isHelpKey(key)) return null;
  const e = HELP[key] as HelpEntry;
  const l = typeof e === "object" ? e.line : e;
  return typeof l === "function" ? l(arg) : l;
}

/** The attributes that attach a line to a control: spread them on it, `<button {...help("menu.title")}>`. */
export type HelpAttrs = { "data-help": HelpKey; "data-help-arg"?: string; "data-help-shut"?: string };

/** `arg`: the word the line takes; `shut`: why the control is shut, shown in place of the line while it is. */
export function help(key: HelpKey, o: { arg?: string | null; shut?: string | null } = {}): HelpAttrs {
  const a: HelpAttrs = { "data-help": key };
  if (o.arg) a["data-help-arg"] = o.arg;
  if (o.shut) a["data-help-shut"] = o.shut;
  return a;
}

/** The most a line may say, in characters, its word put in. */
export const HELP_MAX = 140;
