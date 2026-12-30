import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { Company, World } from "@lanes/engine";
import { GOALS } from "../copy-goals.js";
import { cls } from "../format.js";
import { coOf, goalDoneWhat, nextDoor, peoplesWorld, reviewIn, reviewT, strictPassed, weekView, weeksAllThree, type GoalRow, type Pick } from "../neargoals.js";
import { me, S, SPEEDS, toastRich, useData } from "../state.js";
import { play } from "../sound.js";
import { Card } from "./bits.js";
import { help } from "../helplines.js";
import { DockClock } from "./DockClock.js";
import { Stamp } from "./Stamp.js";
import { DEVICE } from "../copy-server.js";
import { olderThanNotes, partlyCounted, sinceDate } from "../server/notes.js";
import { CountedSince } from "./CountedSince.js";

/**
 * This week's three on Money, above the next truck: the week's goals as rows, each a plain bar with its figure, a DONE
 * stamp once done, a tap for what counts; under them the next door. Everything read from the world (neargoals.ts).
 */
export function NearGoals(): JSX.Element | null {
  useData();
  const [open, setOpen] = useState<string | null>(null);
  const w = S.game!.w;
  const c = me();
  if (c.role !== "carrier") return null;
  const v = weekView(w, c);
  if (!v) return null;
  const door = nextDoor(w, c);
  // All three: this week's, or last week's on the turn's first day (its money goal is judged at the turn).
  const all = (v.rows.length === 3 && v.done === 3) || (v.last !== null && v.last.of === 3 && v.last.done === 3);
  return (
    <Card
      class="ngcard"
      title={
        <span class="nghead">
          {GOALS.title}
          {all ? <Stamp word={GOALS.stampAll} ink="green" kind="result" id={`ngall:${c.id}:${v.done === 3 ? v.week : v.week - 1}`} size={48} inline /> : null}
        </span>
      }
      right={
        <span class="ngreview small">
          <span>{reviewT(w, v.week) > w.t ? GOALS.review(reviewIn(w, v.week)) : GOALS.reviewNow}</span>
          <DockClock at={reviewT(w, v.week)} size={32} />
        </span>
      }
    >
      {v.last ? <p class="small nglast">{GOALS.lastWeek(v.last.done, v.last.of)}</p> : null}
      <ul class="nglist">
        {v.rows.map((r) => {
          const key = `${v.week}:${r.pick.slot}`;
          return <GoalRowView key={key} r={r} id={`ng:${c.id}:${key}`} open={open === key} toggle={() => setOpen(open === key ? null : key)} />;
        })}
      </ul>
      <CountedSince day={partlyCounted(w, c, (v.last ? v.week - 1 : v.week) * 7)} />
      {door ? (
        <div class="ngdoor small">
          <p>{door.line}</p>
          {door.held && door.held.n > 0 ? <p class="muted">{GOALS.doorCount(door.held.n, door.held.truck)}</p> : null}
        </div>
      ) : null}
    </Card>
  );
}

/** One goal: its words, its figure on the right in mono, a plain bar, and what counts once tapped. */
function GoalRowView({ r, id, open, toggle }: { r: GoalRow; id: string; open: boolean; toggle: () => void }): JSX.Element {
  const p = r.progress;
  const from = r.pick.kind === "towns" ? olderThanNotes(S.game!.w, me()) : null;
  const share = Math.max(0, Math.min(1, r.done ? 1 : p.share));
  return (
    <li class={cls("ngrow", r.done && "done")}>
      <button type="button" class="ngtap" aria-expanded={open} onClick={toggle} {...help("goals.row")}>
        <span class="nglabel">{from !== null ? DEVICE.towns(Math.max(1, r.pick.target - r.pick.base), sinceDate(from)) : r.label}</span>
        {r.done ? <Stamp word={GOALS.stampDone} ink="green" kind="result" id={id} size={36} inline /> : null}
        <span class="ngfig">{p.figure}</span>
        {p.flow ? (
          <span class="wktrack ngbar" aria-hidden="true">
            {p.flow.inFd >= 0.5 ? <i class="wkin" style={{ flexGrow: p.flow.inFd }} /> : null}
            {p.flow.outFd >= 0.5 ? <i class="wkout" style={{ flexGrow: p.flow.outFd }} /> : null}
          </span>
        ) : (
          <span class="wktrack ngbar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
            {share > 0 ? <i class="wkin" style={{ flexGrow: share }} /> : null}
            {share < 1 ? <i class="wkrest" style={{ flexGrow: 1 - share }} /> : null}
          </span>
        )}
      </button>
      {p.note ? <p class="small muted ngnote">{p.note}</p> : null}
      {open ? <p class="small muted ngcounts">{r.counts}</p> : null}
    </li>
  );
}

/** Company's records: weeks with all three, from one on. */
export function WeeksAllThree({ c }: { c: Company }): JSX.Element | null {
  const w = S.game!.w;
  const n = weeksAllThree(w, c);
  const from = olderThanNotes(w, c);
  return n >= 1 ? <p class="small ngweeks">{from !== null ? DEVICE.allThree(n, sinceDate(from)) : GOALS.recordsAll(n)}</p> : null;
}

// --- The moment ------------------------------------------------------------------------------------------------------

/** Goals said on this device, by company and goal (its week and slot): pruned to the last two weeks. */
const KEY = "lanes.neargoals.v1";
type Said = Record<string, Record<string, number>>;
function readSaid(): Said {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Said;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
function writeSaid(s: Said): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked: a goal may be said again after a reload */
  }
}
const scopeOf = (w: World, c: Company): string => `${w.seed}:${c.id}:${c.createdDay}`;

/** Real milliseconds between two goal moments. */
const GAP_MS = 9000;
let lastAt = -Infinity;

/**
 * Called on each redraw beside watchTrophies (ui/HeroMoment.tsx), with whether the screen is free: a goal turned done is
 * said once on this device, with the stamp's sound. At a day in six seconds or faster only the newest is said and the rest
 * are marked said. Strict vetting passing is said once too.
 */
export function watchGoals(free: boolean): void {
  const g = S.game;
  const c = g?.player;
  if (!g || !c || c.role !== "carrier" || !free || S.toast) return;
  const now = performance.now();
  if (now - lastAt < GAP_MS) return;
  const w = g.w;
  const co = coOf(w, c.id);
  const scope = scopeOf(w, c);
  const day = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const week = Math.floor(day / 7);
  const said = readSaid();
  const mine = (said[scope] ??= {});
  // The door opening, once per device.
  if (co && strictPassed(w, c) && mine.vetopen === undefined) {
    mine.vetopen = week;
    writeSaid(said);
    lastAt = now;
    toastRich({ text: peoplesWorld(w) ? GOALS.doorOpenPeople : GOALS.doorOpen });
    return;
  }
  if (!co) return;
  // The week in hand, and the week just closed on its turn's first day (its money goals and the tier are done at the turn).
  const due: { x: Pick; week: number; of: number; done: number }[] = [];
  const weeks = [...(co.closed && day === co.closed.week * 7 + 7 ? [co.closed] : []), ...(co.week !== null ? [{ week: co.week, picks: co.picks }] : [])];
  for (const k of weeks) for (const x of k.picks) if (x.doneT !== undefined && mine[`${k.week}:${x.slot}`] === undefined) due.push({ x, week: k.week, of: k.picks.length, done: k.picks.filter((p) => p.doneT !== undefined).length });
  if (!due.length) {
    for (const k of Object.keys(mine)) if (k !== "vetopen" && mine[k]! < week - 2) delete mine[k];
    return;
  }
  due.sort((a, b) => a.x.doneT! - b.x.doneT!);
  const fast = g.kind === "test" && (SPEEDS[S.speed]?.hoursPerSec ?? 0) >= 4;
  const say = fast ? due.at(-1)! : due[0]!;
  for (const d of fast ? due : [say]) mine[`${d.week}:${d.x.slot}`] = d.week;
  for (const k of Object.keys(mine)) if (k !== "vetopen" && mine[k]! < week - 2) delete mine[k];
  writeSaid(said);
  lastAt = now;
  // A goal done at the week's turn (money, the tier) is said with last week's words.
  const closed = say.x.doneT! >= reviewT(w, say.week);
  const what = goalDoneWhat(w, say.x);
  toastRich(closed ? { text: GOALS.momentLast(what), sub: GOALS.momentLastSub(say.done, say.of) } : { text: GOALS.moment(what), sub: GOALS.momentSub(say.done, say.of, reviewIn(w, say.week)) });
  play("stamp");
}
