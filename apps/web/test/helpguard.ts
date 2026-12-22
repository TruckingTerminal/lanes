import { expect, it } from "vitest";
import { HELP_MAX, helpLine, isHelpKey } from "../src/helplines.js";
import { SCREEN_NOTES, type ScreenKey } from "../src/help/screens.js";
import { S } from "../src/state.js";
import { all, MiniEl, press, settle, withMiniDom } from "./minidom.js";

/**
 * The shared parts of the help-line guard (help-lines*.test.ts): what counts as a pressable control, what a rendered
 * screen fails on, and the tests a list of screens makes.
 */
export const PRESSABLE = (el: MiniEl): boolean => {
  const n = el.localName;
  if (n === "button" || n === "input" || n === "select" || n === "summary" || n === "textarea") return true;
  if (n === "a" && el.hasAttribute("href")) return true;
  return el.getAttribute("role") === "button";
};

/** What a rendered screen fails on: a control with no key, a key with no line, a line too long. */
export function faults(root: MiniEl): string[] {
  const out: string[] = [];
  for (const el of all(root)) {
    const key = el.getAttribute("data-help");
    const name = `<${el.localName}> "${el.textContent.trim().slice(0, 40) || el.getAttribute("aria-label") || ""}"`;
    if (PRESSABLE(el) && !key) out.push(`${name} has no help line`);
    if (key === null) continue;
    if (!isHelpKey(key)) {
      out.push(`${name} names "${key}", which has no line`);
      continue;
    }
    const line = helpLine(key, el.getAttribute("data-help-arg") ?? "")!;
    if (line.length > HELP_MAX) out.push(`${name}: "${key}" runs ${line.length} characters`);
  }
  return out;
}
export const backs = (root: MiniEl): MiniEl[] => all(root).filter((e) => (e.getAttribute("class") ?? "").split(" ").includes("backbtn"));
export const byKey = (root: MiniEl, key: string): MiniEl => all(root).find((e) => e.getAttribute("data-help") === key)!;

/** A finished screen: its name as the player sees it, how to put it on screen, and whether it has a way back. */
export interface Screen {
  name: string;
  /** Renders it into the root; may press its way into a state. */
  show: (root: MiniEl) => Promise<void> | void;
  back: "back" | "close" | null;
  /**
   * Julia's word on it (help/screens.ts), opened by the "?" beside its title (ui/HelpDoor.tsx). A screen with a way back
   * names its note, or null where it has none on purpose (a question, a moment, a form to the team, the school and its
   * lesson card, which are Julia speaking already).
   */
  note?: ScreenKey | ScreenKey[] | null;
}

const cls = (e: MiniEl): string[] => (e.getAttribute("class") ?? "").split(" ");
/** The "?" drawn for a screen's note. */
export const helpQ = (root: MiniEl, note: ScreenKey): MiniEl | undefined => all(root).find((e) => cls(e).includes("helpq") && e.getAttribute("data-screen") === note);
/** Julia's note cards open on screen. */
export const noteCards = (root: MiniEl): MiniEl[] => all(root).filter((e) => cls(e).includes("screennote"));

/**
 * The note's round trip on a drawn screen: its "?" stands there, opens the card with her words, her Close and no control
 * without a line, and shuts it again on a second press.
 */
export async function checkNote(root: MiniEl, note: ScreenKey): Promise<void> {
  // The press redraws the screen, and the redraw runs the effects its first draw left waiting: a canvas among them gets a
  // context that takes every call (a gradient's stops, a transform) and draws nothing.
  const proto = MiniEl.prototype as unknown as { getContext: () => unknown };
  const was = proto.getContext;
  proto.getContext = () => ANY;
  try {
    await noteRoundTrip(root, note);
  } finally {
    proto.getContext = was;
  }
}

/** Whatever is asked of it, it answers with itself, a number where one is read, and pixels where they are. */
const ANY: unknown = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "width" || k === "height" ? 1 : k === "data" ? new Uint8ClampedArray(4) : k === "then" ? undefined : ANY),
  apply: () => ANY,
  set: () => true,
});

async function noteRoundTrip(root: MiniEl, note: ScreenKey): Promise<void> {
  const q = helpQ(root, note);
  expect(q, `the "?" for ${note}`).toBeTruthy();
  expect(noteCards(root).length, `no note open before ${note}'s "?" is pressed`).toBe(0);
  const backsBefore = backs(root).length;
  press(q!);
  await settle();
  const cards = noteCards(root);
  expect(cards.length, `${note}'s card opens`).toBe(1);
  expect(cards[0]!.textContent).toContain(SCREEN_NOTES[note].first);
  expect(cards[0]!.textContent).toContain(SCREEN_NOTES[note].what);
  expect(backs(root).length, "the card's Close").toBe(backsBefore + 1);
  expect(faults(root)).toEqual([]);
  press(helpQ(root, note)!);
  await settle();
  expect(noteCards(root).length, `${note}'s "?" pressed again shuts it`).toBe(0);
  expect(S.note).toBeNull();
}

/** One test for each finished screen, and a todo for each screen not finished yet. */
export function guardScreens(screens: Screen[], todo: string[]): void {
  for (const s of screens) {
    it(s.name, async () => {
      await withMiniDom(async (root) => {
        S.note = null;
        await s.show(root);
        await settle();
        expect(all(root).some(PRESSABLE), "it drew its controls").toBe(true);
        expect(faults(root)).toEqual([]);
        const b = backs(root);
        if (s.back === null) expect(b).toEqual([]);
        else {
          expect(b.length, "one way back").toBe(1);
          expect(b[0]!.getAttribute("data-help")).toBe(s.back === "back" ? "back.back" : "back.close");
          // A screen gone into is a screen of its own: it names Julia's note, or says it has none.
          expect(s.note, "a screen with a way back names its note (or null)").not.toBeUndefined();
        }
        // Every "?" drawn names a note there is.
        for (const q of all(root).filter((e) => cls(e).includes("helpq"))) expect(q.getAttribute("data-screen") ?? "", "a ? names its note").toSatisfy((k: string) => k in SCREEN_NOTES);
        for (const n of Array.isArray(s.note) ? s.note : s.note ? [s.note] : []) await checkNote(root, n);
      });
    });
  }
  for (const name of todo) it.todo(name);
}
