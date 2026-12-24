import "./seed.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { h } from "preact";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Company, World } from "@lanes/engine";
import { notesState } from "../src/books.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { isHelpKey } from "../src/helplines.js";
import { S } from "../src/state.js";
import { COURSES, lessonById } from "../src/school/catalog.js";
import { course, did, FUTURE_KINDS, FUTURE_LINE, keyOf, lesson, MAX_STEPS, MAX_WORDS, right, say, show, wrong, ask, type Course, type Ctx, type Lesson, type Words } from "../src/school/kit.js";
import { LessonCard, targetOf } from "../src/school/LessonCard.js";
import { markOf, SCHOOL_KEY, writeMark } from "../src/school/progress.js";
import { lessonAddress, lessonInAddress, leaveLesson, nextOpen, running, schoolOpen, setShowMe, startLesson, openSchool, closeSchool, unfoldStep, type Running } from "../src/school/run.js";
import { School } from "../src/school/School.js";
import { SCHOOL } from "../src/school/words.js";
import { planned } from "../src/wiki/outline.js";
import { setWikiBase } from "../src/wikilink.js";
import { byKey, guardScreens, type Screen } from "./helpguard.js";
import { all, draw, type MiniEl } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The school (school/): the lessons' guards, the screens' help lines and ways back, progress kept two ways, and the
 * runner's Leave. Every lesson in the catalog is held by lessonFaults; a writer's new lesson joins by being listed in its
 * course's index.
 */

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const said = (w: Words, x: Ctx): string => (typeof w === "function" ? w(x) : w);

/** Everything a lesson is held to; an empty list is a lesson that passes. */
function lessonFaults(l: Lesson, c: Course, xs: readonly Ctx[]): string[] {
  const out: string[] = [];
  const at = (i: number, m: string) => out.push(`${l.id} step ${i + 1}: ${m}`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(l.id)) out.push(`${l.id}: an id is lowercase words joined by hyphens`);
  if (l.course !== c.id) out.push(`${l.id}: listed in ${c.id} but names ${l.course}`);
  if (!l.title.trim() || !l.aim.trim()) out.push(`${l.id}: a title and an aim`);
  if (!Number.isInteger(l.minutes) || l.minutes < 1) out.push(`${l.id}: minutes, a whole number over 0`);
  if (!l.wiki.trim()) out.push(`${l.id}: the wiki article it links`);
  else if (!planned(l.wiki)) out.push(`${l.id}: its wiki article "${l.wiki}" isn't in the wiki's outline`);
  if (!l.steps.length) out.push(`${l.id}: no steps`);
  if (l.steps.length > MAX_STEPS) out.push(`${l.id}: ${l.steps.length} steps, more than ${MAX_STEPS}`);
  const spoken = (i: number, w: Words, what: string) => {
    for (const x of xs) {
      const s = said(w, x);
      if (!s.trim()) at(i, `${what} says nothing`);
      if (words(s) > MAX_WORDS) at(i, `${what} runs ${words(s)} words: "${s}"`);
      if (/\b(simply|just)\b/i.test(s.replace(/Just show me/g, ""))) at(i, `${what} says "simply" or "just"`);
    }
  };
  const keys = (i: number, t: string | readonly string[]) => {
    // An entry that picks one control by its word ("more.soon@Business") is held to its key.
    for (const k of typeof t === "string" ? [t] : t) if (!isHelpKey(keyOf(k))) at(i, `the key ${k} isn't in the help registry`);
  };
  l.steps.forEach((st, i) => {
    if (c.future && !FUTURE_KINDS.includes(st.kind)) at(i, `a future season's lesson uses say and ask steps only, not ${st.kind}`);
    if (st.kind === "say") spoken(i, st.say, "its words");
    if (st.kind === "show") {
      spoken(i, st.say, "its words");
      spoken(i, st.notHere, "its not-here words");
      keys(i, st.target);
    }
    if (st.kind === "do") {
      spoken(i, st.say, "its words");
      spoken(i, st.doneSay, "its done words");
      spoken(i, st.showMe.say, "its Just show me words");
      spoken(i, st.showMe.notHere, "its Just show me not-here words");
      if (!st.done || typeof st.done.done !== "function" || typeof st.done.start !== "function") at(i, "a do step needs its check");
      keys(i, st.showMe.target);
      if (st.target) keys(i, st.target);
    }
    if (st.kind === "check") {
      spoken(i, st.ask, "its question");
      if (st.answers.length < 2 || st.answers.length > 3) at(i, `a question has 2 or 3 answers, not ${st.answers.length}`);
      if (!st.answers.some((a) => a.right)) at(i, "a question with no right answer");
      st.answers.forEach((a, j) => {
        spoken(i, a.text, `answer ${j + 1}`);
        spoken(i, a.reply, `answer ${j + 1}'s reply`);
      });
    }
  });
  return out;
}

let world: { g: TestGame; c: Company } | null = null;
async function testWorld(): Promise<{ g: TestGame; c: Company }> {
  if (!world) {
    const g = await TestGame.create(undefined, undefined, 7_141, GAME_RUN);
    world = { g, c: g.join("Mesa Lantern Freight", "oo", "LAX")! };
  }
  return world;
}
/** A test world on the live config (a world of people's companies), a company joined at a starter the map has opened. */
let liveWorld: { g: TestGame; c: Company } | null = null;
async function testWorldLive(): Promise<{ g: TestGame; c: Company }> {
  if (!liveWorld) {
    const g = await TestGame.create(undefined, undefined, 7_142, GAME_CONFIG);
    const home = GAME_CONFIG.freight.openMap.start[0]!;
    liveWorld = { g, c: g.join("Mesa Lantern Freight", "oo", home)! };
  }
  return liveWorld;
}
const NO_WORLD: Ctx = { cfg: GAME_CONFIG, w: null, c: null, live: false };

const mem = new Map<string, string>();
beforeAll(() => {
  const gl = globalThis as { localStorage?: unknown };
  if (!gl.localStorage) gl.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
});
const saved = { game: S.game, tab: S.tab, openLoad: S.openLoad, sheet: S.sheet };
afterEach(() => {
  if (running()) leaveLesson();
  closeSchool();
  Object.assign(S, saved);
});

describe("the school's lessons", () => {
  it("every lesson passes its guards, with a world and with none", async () => {
    const { g, c } = await testWorld();
    const live = await testWorldLive();
    expect(live.c, "a company joins at an open starter on the live config").toBeTruthy();
    // The rules of a world of the game's companies (gamerun.ts), with no world and with one of its worlds; and the live
    // config (a world of people's companies), with no world and with one of its test worlds.
    const xs: Ctx[] = [
      { ...NO_WORLD, cfg: GAME_RUN },
      { cfg: GAME_RUN, w: g.w, c, live: false },
      { cfg: GAME_RUN, w: g.w, c, live: true },
      NO_WORLD,
      { cfg: GAME_CONFIG, w: live.g.w, c: live.c, live: false },
      { cfg: GAME_CONFIG, w: live.g.w, c: live.c, live: true },
    ];
    const faults = COURSES.flatMap((co) => co.lessons.flatMap((l) => lessonFaults(l, co, xs)));
    expect(faults).toEqual([]);
  });

  it("ids are unique, courses too, and every lesson can be found by its id", () => {
    const ids = COURSES.flatMap((c) => c.lessons.map((l) => l.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(COURSES.map((c) => c.id)).size).toBe(COURSES.length);
    for (const id of ids) expect(lessonById(id)?.id).toBe(id);
    expect(lessonById("no-such-lesson")).toBeNull();
  });

  it("a lesson's file lives in its course's folder, under its own id", () => {
    const dir = join(__dirname, "..", "src", "school", "lessons");
    for (const c of COURSES) {
      const index = readFileSync(join(dir, c.id, "index.ts"), "utf8");
      for (const l of c.lessons) {
        const src = readFileSync(join(dir, c.id, `${l.id}.ts`), "utf8");
        expect(src, l.id).toContain(`id: "${l.id}"`);
        expect(index, l.id).toContain(`./${l.id}.js`);
      }
    }
  });

  it("the example lesson uses every kind of step, and the first lesson says, asks and shows", () => {
    expect(new Set(lessonById("first-bid")!.steps.map((s) => s.kind))).toEqual(new Set(["say", "show", "do", "check"]));
    expect(new Set(lessonById("what-a-load-is")!.steps.map((s) => s.kind))).toEqual(new Set(["say", "show", "check"]));
  });

  it("no figure typed by hand where the config has it: the lessons' sources carry none of these", () => {
    const dir = join(__dirname, "..", "src", "school", "lessons");
    const cfg = GAME_CONFIG;
    // Figures a lesson is likely to say, as text the source would hold if typed by hand.
    const figures = [`${cfg.time.boardRoundHours[0]}:00`, `${String(cfg.time.boardRoundHours[1])}:00`, `${Math.round(cfg.board.posterFeePct * 100)}%`, `${cfg.token.payment.termsDays} days`, `${Math.round(cfg.freight.npcBrokerOnlyShare * 100)}%`, `${Math.round(cfg.board.scoreWeights.price * 100)}%`];
    for (const c of COURSES)
      for (const l of c.lessons) {
        const src = readFileSync(join(dir, c.id, `${l.id}.ts`), "utf8");
        for (const f of figures) expect(src.includes(f), `${l.id} types ${f}`).toBe(false);
      }
  });

  it("the guards fail a lesson that breaks them", () => {
    const bad = lesson({
      id: "Bad Id",
      course: "elsewhere",
      title: "Bad",
      aim: "",
      minutes: 0,
      wiki: "",
      steps: [say("word ".repeat(61)), show("no.such.key" as never, "Here.", { notHere: "Not here." }), ask("Which?", [wrong("A", "No."), wrong("B", "No.")])],
    });
    const f = lessonFaults(bad, course({ id: "basics", title: "B", blurb: "b", lessons: [bad] }), [NO_WORLD]);
    expect(f.some((x) => x.includes("lowercase words"))).toBe(true);
    expect(f.some((x) => x.includes("listed in basics"))).toBe(true);
    expect(f.some((x) => x.includes("an aim"))).toBe(true);
    expect(f.some((x) => x.includes("minutes"))).toBe(true);
    expect(f.some((x) => x.includes("wiki"))).toBe(true);
    expect(f.some((x) => x.includes("61 words"))).toBe(true);
    expect(f.some((x) => x.includes("no.such.key"))).toBe(true);
    expect(f.some((x) => x.includes("no right answer"))).toBe(true);
  });

  it("a future season's lesson may say and ask, and fails with a show or a do step", () => {
    const fine = lesson({ id: "lot-gate", course: "lot", title: "The gate", aim: "Know what the gate is for.", minutes: 2, wiki: "the-back-lot", steps: [say("The gate keeps your yard shut at night."), ask("What does it do?", [right("Keeps the yard shut.", "Right."), wrong("Nothing.", "It does a little more than that.")])] });
    const lot = course({ id: "lot", title: "The lot", blurb: "Later.", future: true, lessons: [fine] });
    expect(lessonFaults(fine, lot, [NO_WORLD])).toEqual([]);
    const shown = lesson({ ...fine, id: "lot-show", steps: [show("board.card", "Here.", { notHere: "Not here." })] });
    expect(lessonFaults(shown, { ...lot, lessons: [shown] }, [NO_WORLD]).some((x) => x.includes("say and ask steps only, not show"))).toBe(true);
    const done = lesson({ ...fine, id: "lot-do", steps: [{ kind: "do", say: "Do it.", done: did.bid(), doneSay: "Done.", showMe: { say: "Here.", target: "sheet.bid", notHere: "Not here." } }] });
    expect(lessonFaults(done, { ...lot, lessons: [done] }, [NO_WORLD]).some((x) => x.includes("not do"))).toBe(true);
  });
});

/** A lesson as the card draws it, at a step. */
const runningAt = (l: Lesson, step: number, o: Partial<Running> = {}): Running => ({ lesson: l, step, origin: { tab: "fleet", openLoad: null, selTruck: null, sheet: "half", guidePage: "home", person: { id: null, back: null }, cityView: null, school: false }, showMe: new Set(), answers: new Map(), met: new Set(), starts: new Map(), opened: null, ...o });

const FUTURE: Course = course({
  id: "lot",
  title: "The lot",
  blurb: "A later season.",
  future: true,
  lessons: [lesson({ id: "lot-gate", course: "lot", title: "The gate", aim: "Know the gate.", minutes: 2, wiki: "the-back-lot", steps: [say("The gate.")] })],
});

const SCREENS: Screen[] = [
  { name: "The school: its courses and lessons, its Back", show: (root) => draw(root, h(School, null)), back: "back", note: null },
  {
    name: "The school with a future season's course: last, its badge and line",
    show: (root) => {
      draw(root, h(School, { courses: [...COURSES, FUTURE] }));
      const text = root.textContent;
      expect(text).toContain(FUTURE_LINE);
      expect(text.indexOf(SCHOOL.futureHead)).toBeGreaterThan(text.indexOf(COURSES[0]!.title));
    },
    back: "back",
    note: null,
  },
  ...COURSES.flatMap((c) =>
    c.lessons.flatMap((l) =>
      l.steps.flatMap((st, i): Screen[] => {
        const base: Screen = { name: `${l.title}, step ${i + 1} (${st.kind})`, show: (root) => draw(root, h(LessonCard, { r: runningAt(l, i), x: NO_WORLD })), back: "close", note: null };
        if (st.kind === "check") return [base, { name: `${l.title}, step ${i + 1}, answered`, show: (root) => draw(root, h(LessonCard, { r: runningAt(l, i, { answers: new Map([[i, 1]]) }), x: NO_WORLD })), back: "close", note: null }];
        if (st.kind === "do")
          return [
            { ...base, name: `${base.name}, in the shared world`, show: (root) => draw(root, h(LessonCard, { r: runningAt(l, i), x: { ...NO_WORLD, live: true } })) },
            { name: `${l.title}, step ${i + 1}, Just show me`, show: (root) => draw(root, h(LessonCard, { r: runningAt(l, i, { showMe: new Set([i]) }), x: NO_WORLD, missing: true })), back: "close", note: null },
          ];
        if (st.kind === "show") return [base, { ...base, name: `${base.name}, its control not on screen`, show: (root) => draw(root, h(LessonCard, { r: runningAt(l, i), x: NO_WORLD, missing: true })) }];
        return [base];
      }),
    ),
  ),
  {
    name: "A lesson's card where the wiki holds its article: the wiki button",
    show: (root) => {
      const l = COURSES[0]!.lessons[0]!;
      setWikiBase("wiki/", [l.wiki]);
      try {
        draw(root, h(LessonCard, { r: runningAt(l, 0), x: NO_WORLD }));
        expect(byKey(root, "school.wiki")).toBeDefined();
        setWikiBase("wiki/", []);
        draw(root, h(LessonCard, { r: runningAt(l, 0), x: NO_WORLD }));
        expect(byKey(root, "school.wiki")).toBeUndefined();
        setWikiBase("wiki/", [l.wiki]);
        draw(root, h(LessonCard, { r: runningAt(l, 0), x: NO_WORLD }));
      } finally {
        setWikiBase("");
      }
    },
    back: "close",
    note: null,
  },
];

describe("the school's screens: a line on every control, one way back", () => {
  guardScreens(SCREENS, []);
});

describe("the lesson card", () => {
  const bid = () => lessonById("first-bid")!;
  const doAt = () => bid().steps.findIndex((s) => s.kind === "do");

  it("a do step says it is real in the shared world, and that it is safe in a test world; both offer Just show me", async () => {
    const { withMiniDom } = await import("./minidom.js");
    for (const live of [true, false])
      await withMiniDom((root: MiniEl) => {
        draw(root, h(LessonCard, { r: runningAt(bid(), doAt()), x: { ...NO_WORLD, live } }));
        expect(root.textContent).toContain(live ? SCHOOL.live : SCHOOL.test);
        expect(byKey(root, "school.showMe")).toBeTruthy();
        expect(byKey(root, "school.next").getAttribute("data-help-shut")).toBe(SCHOOL.nextShut);
      });
  });

  it("a show step with its control off screen says why, never an empty spotlight's words", async () => {
    const { withMiniDom } = await import("./minidom.js");
    const l = lessonById("what-a-load-is")!;
    const i = l.steps.findIndex((s) => s.kind === "show");
    const st = l.steps[i]!;
    await withMiniDom((root: MiniEl) => {
      draw(root, h(LessonCard, { r: runningAt(l, i), x: NO_WORLD, missing: true }));
      expect(st.kind === "show" && root.textContent.includes(said(st.notHere, NO_WORLD))).toBe(true);
    });
  });

  it("a do step whose control can't be on screen says its not-here words at once, and Next goes on", async () => {
    const { withMiniDom } = await import("./minidom.js");
    const st = bid().steps[doAt()]!;
    const r = runningAt(bid(), doAt(), { absent: true });
    expect(nextOpen(r)).toBe(true);
    expect(nextOpen(runningAt(bid(), doAt()))).toBe(false);
    await withMiniDom((root: MiniEl) => {
      draw(root, h(LessonCard, { r, x: NO_WORLD }));
      expect(st.kind === "do" && root.textContent.includes(said(st.showMe.notHere, NO_WORLD))).toBe(true);
      expect(root.textContent).not.toContain(SCHOOL.waiting);
      expect(all(root).some((e) => e.getAttribute("data-help") === "school.showMe")).toBe(false);
      expect(byKey(root, "school.next").getAttribute("data-help-shut")).toBe(null);
    });
  });

  it("a step's target is the show step's, or the do step's, or its Just show me's", () => {
    const st = bid().steps[doAt()]!;
    expect(st.kind === "do" && targetOf(st, true)).toEqual(st.kind === "do" ? st.showMe.target : null);
    expect(targetOf(bid().steps[0]!, false)).toBeNull();
  });

  it("every step has Back, Next or Finish, and Leave; the first step's Back is shut, the last's Next is Finish", async () => {
    const { withMiniDom } = await import("./minidom.js");
    for (const c of COURSES)
      for (const l of c.lessons)
        for (let i = 0; i < l.steps.length; i++)
          await withMiniDom((root: MiniEl) => {
            draw(root, h(LessonCard, { r: runningAt(l, i, { showMe: new Set([i]) }), x: NO_WORLD }));
            expect(byKey(root, "school.prev")).toBeTruthy();
            expect(byKey(root, i === l.steps.length - 1 ? "school.finish" : "school.next")).toBeTruthy();
            expect(byKey(root, "back.close").textContent).toContain(SCHOOL.leave);
            expect(byKey(root, "school.prev").getAttribute("data-help-shut")).toBe(i === 0 ? SCHOOL.firstShut : null);
          });
  });
});

describe("the runner", () => {
  it("a lesson started from the school resumes where it was left, and Leave puts the page back as it was", async () => {
    const { g } = await testWorld();
    S.game = g as never;
    Object.assign(S, { tab: "money", openLoad: null, sheet: "half" });
    openSchool();
    expect(schoolOpen()).toBe(true);
    expect(startLesson("what-a-load-is")).toBe(true);
    expect(schoolOpen()).toBe(false);
    // Through to the board step: the lesson opens the board itself.
    const l = lessonById("what-a-load-is")!;
    const board = l.steps.findIndex((s) => s.kind === "show");
    running()!.step = board - 1;
    const { nextStep } = await import("../src/school/run.js");
    nextStep();
    expect(running()!.step).toBe(board);
    leaveLesson();
    expect(S.tab).toBe("money");
    expect(schoolOpen()).toBe(true);
    expect(markOf(g.w, "what-a-load-is")).toMatchObject({ step: board, done: false });
    // Started again, it opens at that step.
    startLesson("what-a-load-is");
    expect(running()!.step).toBe(board);
  });

  it("a do step's Next waits for its check, or for Just show me", async () => {
    const { g } = await testWorld();
    S.game = g as never;
    const l = lessonById("first-bid")!;
    startLesson("first-bid", false);
    running()!.step = l.steps.findIndex((s) => s.kind === "do");
    const { nextStep } = await import("../src/school/run.js");
    // Enter the step properly (its check reads the game at its start).
    running()!.step--;
    nextStep();
    const r = running()!;
    expect(l.steps[r.step]!.kind).toBe("do");
    expect(nextOpen(r)).toBe(false);
    S.handBids.set(987_654, { rate: 2.5, be: 2 });
    expect(nextOpen(r)).toBe(true);
    S.handBids.delete(987_654);
    // Met once, it stays met.
    expect(nextOpen(r)).toBe(true);
    r.met.clear();
    r.starts.set(r.step, []);
    S.handBids.clear();
    expect(nextOpen(r)).toBe(false);
    setShowMe(true);
    expect(nextOpen(r)).toBe(true);
  });

  it("a Leave between the layer's looks: no late look opens a fold again", async () => {
    const { g } = await testWorld();
    S.game = g as never;
    startLesson("first-bid", false);
    const r = running()!;
    const fold = () => {
      const details = { localName: "details", open: false };
      return { details, summary: { localName: "summary", parentNode: details, getAttribute: (k: string) => (k === "data-help" ? "truck.termsFold" : null) } };
    };
    const a = fold();
    expect(unfoldStep(r, r.step, ["truck.termsFold"], [a.summary])).toBe(1);
    expect(a.details.open).toBe(true);
    leaveLesson();
    // Leave shut it; a look that comes after finds the lesson gone and opens nothing.
    expect(a.details.open).toBe(false);
    const b = fold();
    expect(unfoldStep(r, r.step, ["truck.termsFold"], [a.summary, b.summary])).toBe(0);
    expect(a.details.open).toBe(false);
    expect(b.details.open).toBe(false);
  });

  it("a lesson finished is ticked and stays ticked when taken again", async () => {
    const { g } = await testWorld();
    S.game = g as never;
    const { finishLesson } = await import("../src/school/run.js");
    const { withMiniDom } = await import("./minidom.js");
    startLesson("first-bid", false);
    // Finish says so in a toast, which needs a window.
    await withMiniDom(() => finishLesson());
    expect(markOf(g.w, "first-bid")?.done).toBe(true);
    startLesson("first-bid", false);
    expect(running()!.step).toBe(0);
    leaveLesson();
    expect(markOf(g.w, "first-bid")?.done).toBe(true);
  });

  it("the address door: #lesson=<id> names a lesson", () => {
    expect(lessonAddress("first-bid")).toBe("#lesson=first-bid");
    expect(lessonInAddress("#lesson=first-bid")).toBe("first-bid");
    expect(lessonInAddress("#x=1&lesson=what-a-load-is")).toBe("what-a-load-is");
    expect(lessonInAddress("#nothing")).toBeNull();
  });
});

describe("progress, kept two ways", () => {
  it("as a note with the world, and in this browser for a page that replays from the first day", async () => {
    const { g } = await testWorld();
    writeMark(g.w, "what-a-load-is", 3, false, 1_000);
    expect(notesState(g.w).some(([k]) => k === "school")).toBe(true);
    expect(JSON.parse(mem.get(SCHOOL_KEY) ?? localStorage.getItem(SCHOOL_KEY)!)[String(g.w.seed)]["what-a-load-is"]).toMatchObject({ step: 3 });
    // A page that rebuilt the world from its first day has no note: this browser's record stands in.
    const replayed = { seed: g.w.seed } as World;
    expect(markOf(replayed, "what-a-load-is")).toMatchObject({ step: 3, done: false });
    // Done in either is done; the later step wins.
    writeMark(replayed, "what-a-load-is", 5, true, 2_000);
    expect(markOf(g.w, "what-a-load-is")).toMatchObject({ step: 5, done: true });
  });
});
