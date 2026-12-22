import { expect, it } from "vitest";
import { HELP_MAX, helpLine, isHelpKey } from "../src/helplines.js";
import { all, type MiniEl, settle, withMiniDom } from "./minidom.js";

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
}

/** One test for each finished screen, and a todo for each screen not finished yet. */
export function guardScreens(screens: Screen[], todo: string[]): void {
  for (const s of screens) {
    it(s.name, async () => {
      await withMiniDom(async (root) => {
        await s.show(root);
        await settle();
        expect(all(root).some(PRESSABLE), "it drew its controls").toBe(true);
        expect(faults(root)).toEqual([]);
        const b = backs(root);
        if (s.back === null) expect(b).toEqual([]);
        else {
          expect(b.length, "one way back").toBe(1);
          expect(b[0]!.getAttribute("data-help")).toBe(s.back === "back" ? "back.back" : "back.close");
        }
      });
    });
  }
  for (const name of todo) it.todo(name);
}
