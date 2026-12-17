import type { Company, World } from "@lanes/engine";
import { firstTruckLine } from "./figures.js";
import type { Need } from "./logic.js";
import type { Tab } from "./tabs.js";
import type { WalkStep } from "./walkthrough.js";
import { yardStep } from "./yardstep.js";

/**
 * What Julia's strip at the top of every screen says: what needs the player first, else a lesson this company can act on
 * today, else nothing, and the strip folds to her small face. A lesson that waits on what the company can't do yet ("Past
 * five trucks you need a yard" to a two-truck company, the first truck months off) stays on her tab and on its own screen,
 * not in the strip over every screen for months.
 */

/** Whether a walkthrough step is a lesson this company can act on today. */
export function lessonNow(step: Pick<WalkStep, "id">, w: World, c: Company): boolean {
  if (step.id === "own") {
    // The first-truck card's one verdict (figures.ts firstTruckLine): ordered, or in reach today.
    const f = firstTruckLine(w, c);
    return !f || f.ordered || f.met;
  }
  if (step.id === "yard") {
    // At the trucks a company may run without a yard, or with the yard's price in hand (yardstep.ts, Business's own card).
    const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").length;
    if (trucks >= w.cfg.token.catalogue.trucksWithoutYard) return true;
    const s = yardStep(w, c);
    return !!s && s.shortFd <= 0;
  }
  return true;
}

/**
 * The need the strip is about, if any: the first of Needs you (logic.ts needs, ranked). `here`: its own card is on this
 * screen, so the strip says nothing of it (one Julia at a time) and folds.
 */
export function stripNeed(list: readonly Need[], tab: Tab): { need: Need; here: boolean } | null {
  const n = list[0];
  return n ? { need: n, here: n.tab === tab } : null;
}
