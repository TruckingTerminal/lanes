import type { JSX } from "preact";
import { useEffect } from "preact/hooks";
import { cls } from "../format.js";
import { help } from "../helplines.js";
import { S, useData } from "../state.js";
import { tabLabel } from "../tabs.js";
import { BackRow } from "../ui/Back.js";
import { Julia } from "../ui/Walkthrough.js";
import { COURSES } from "./catalog.js";
import { FUTURE_LINE, type Course, type Lesson } from "./kit.js";
import { markOf } from "./progress.js";
import { closeSchool, schoolFocusBack, startLesson } from "./run.js";
import { askVideos } from "./watch.js";
import { WatchButtons } from "./WatchSheet.js";
import { SCHOOL } from "./words.js";

/**
 * The school: every course and its lessons, in the panel's place, with one Back at the top left (to the screen it was
 * opened over; Esc does the same). Each lesson says what it's for, about how long it takes, and where the player stands
 * with it: done, left at a step, or next up. Nothing is locked. A future season's course stands last, under its own
 * heading, with its badge and line. A course with a video beside the page has its Watch button under its words.
 */
export function School({ courses = COURSES }: { courses?: readonly Course[] }): JSX.Element {
  useData();
  useEffect(() => void askVideos(), []);
  const g = S.game;
  const w = g?.w ?? null;
  const all = courses.flatMap((c) => c.lessons);
  const done = all.filter((l) => markOf(w, l.id)?.done).length;
  // Next up: the first lesson not done, in the order the courses list them (a future season's last of all).
  const now = [...courses.filter((c) => !c.future), ...courses.filter((c) => c.future)];
  const nextId = now.flatMap((c) => c.lessons).find((l) => !markOf(w, l.id)?.done)?.id ?? null;
  const to = g ? tabLabel(S.tab, g.w, g.player) : SCHOOL.name;
  const today = courses.filter((c) => !c.future);
  const later = courses.filter((c) => c.future);
  return (
    <section class="school" aria-label={SCHOOL.name}>
      {/* Back's own return finds what opened the school when it still stands; after a lesson it is gone, so the school's door. */}
      <BackRow
        to={to}
        onBack={() => {
          closeSchool();
          setTimeout(schoolFocusBack, 90);
        }}
      />
      <header class="schoolhead">
        <Julia mood="wave" size={64} />
        <div class="stack">
          <h2>{SCHOOL.name}</h2>
          <p class="small">{SCHOOL.intro}</p>
          <span class="label">{SCHOOL.count(done, all.length)}</span>
        </div>
      </header>
      {today.map((c) => (
        <CourseBlock key={c.id} c={c} nextId={nextId} />
      ))}
      {later.length ? (
        <div class="schoolfuture">
          <h3 class="label">{SCHOOL.futureHead}</h3>
          {later.map((c) => (
            <CourseBlock key={c.id} c={c} nextId={nextId} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function CourseBlock({ c, nextId }: { c: Course; nextId: string | null }): JSX.Element {
  return (
    <section class={cls("course", c.future && "future")} aria-label={c.title}>
      <header class="coursehead">
        <h3>
          {c.title}
          {c.future ? <span class="futurebadge">{SCHOOL.futureBadge}</span> : null}
        </h3>
        <p class="small muted">{c.blurb}</p>
        {c.future ? <p class="small warn futureline">{FUTURE_LINE}</p> : null}
        <WatchButtons course={c.id} />
      </header>
      <ol class="lessons">
        {c.lessons.map((l) => (
          <LessonRow key={l.id} l={l} next={l.id === nextId} />
        ))}
      </ol>
    </section>
  );
}

function LessonRow({ l, next }: { l: Lesson; next: boolean }): JSX.Element {
  const m = markOf(S.game?.w ?? null, l.id);
  const left = m && !m.done && m.step > 0;
  const state = m?.done ? SCHOOL.done : left ? SCHOOL.at(m.step + 1, l.steps.length) : next ? SCHOOL.next : null;
  const key = m?.done ? "school.again" : left ? "school.resume" : "school.lesson";
  return (
    <li>
      <button type="button" class={cls("lessonrow", m?.done && "done", next && "next")} {...help(key, { arg: l.title })} onClick={() => startLesson(l.id, true)}>
        <span class="stack">
          <span class="lessontitle">
            {m?.done ? (
              <span class="lessontick" role="img" aria-label="done">
                ✓
              </span>
            ) : null}
            {l.title}
          </span>
          <span class="small muted">{l.aim}</span>
        </span>
        <span class="lessonmeta">
          <span class="small">{SCHOOL.minutes(l.minutes)}</span>
          {state ? <span class={cls("label", next && !m?.done && "accent")}>{state}</span> : null}
          <span class="lessongo">{m?.done ? SCHOOL.again : left ? SCHOOL.resume : SCHOOL.start}</span>
        </span>
      </button>
    </li>
  );
}
