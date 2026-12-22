import type { ComponentChildren, JSX } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { cls } from "../format.js";
import { help } from "../helplines.js";
import { NEW_HERE, SCREEN_NOTES, TAB_NOTE, type ScreenKey, type ScreenNote } from "../help/screens.js";
import { bumpData, S, setTab, useData } from "../state.js";
import { firstLoadLocked } from "../tutorial.js";
import { BackButton, topTag } from "./Back.js";
import { Julia } from "./Walkthrough.js";

/**
 * The small "?" beside a screen's title, and what it opens: Julia's word on the screen, in place, as a card under the
 * screen's head (help/screens.ts holds the words). It shows from the first minute. The card closes on its Close (top
 * left), on Esc (main.tsx, while it is the newest thing open) and on the "?" again; focus goes to the card as it opens
 * and back to the "?" as it closes. Under the words, once the first load is booked, "More in the guide" opens the
 * screen's page of the guide, as the "?" itself used to.
 *
 * A screen's note is keyed by the screen. A card drawn more than once on a screen (a month's report) adds where it is
 * (`at`), so only the one pressed opens.
 */

/** The open note's own name in S.note: the screen's key, and its place when it has one. */
const slot = (id: ScreenKey, at?: string | number | null): string => (at === undefined || at === null ? id : `${id}@${at}`);

/** The note open now, by its screen's key, or null. */
export const openNote = (): ScreenKey | null => (S.note ? (S.note.split("@")[0] as ScreenKey) : null);

export function closeNote(): void {
  if (S.note === null) return;
  S.note = null;
  bumpData();
}

/** Whether Esc should close the note first: it is open and nothing with a way back has opened over it since. */
export const noteOnTop = (): boolean => S.note !== null && topTag() === "note";

/** The note a Panel shows when its screen names none: its tab's. */
export const tabNote = (): ScreenKey => TAB_NOTE[S.tab];

export function HelpQ({ id, at }: { id?: ScreenKey; at?: string | number | null }): JSX.Element {
  // Its own redraw when the note opens or shuts, wherever it stands (a sheet that doesn't redraw with the data).
  useData();
  const key = id ?? tabNote();
  const me = slot(key, at);
  const open = S.note === me;
  const name = SCREEN_NOTES[key].name;
  return (
    <button
      type="button"
      class={cls("helpq", open && "on")}
      aria-label={open ? `Close Julia's word on ${name}` : `What is this screen? ${name}`}
      aria-expanded={open}
      data-screen={key}
      {...help(open ? "helpq.close" : "helpq")}
      onClick={() => {
        S.note = open ? null : me;
        bumpData();
      }}
    >
      ?
    </button>
  );
}

/** Julia's card for a screen, under its head, while its "?" has it open. */
export function HelpNote({ id, at }: { id?: ScreenKey; at?: string | number | null }): JSX.Element | null {
  useData();
  const key = id ?? tabNote();
  const me = slot(key, at);
  if (S.note !== me) return null;
  return <NoteCard key={me} id={key} me={me} />;
}

function NoteCard({ id, me }: { id: ScreenKey; me: string }): JSX.Element {
  const n: ScreenNote = SCREEN_NOTES[id];
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el) {
      el.focus({ preventScroll: true });
      el.scrollIntoView?.({ block: "nearest" });
    }
    // A screen that goes away takes its note with it: coming back finds it shut.
    return () => {
      if (S.note === me) S.note = null;
    };
  }, [me]);
  const g = S.game;
  const c = g?.player;
  // The guide stays shut until the first load is booked (tutorial.ts): no way into it before.
  const guide = n.guide && g && !(c && firstLoadLocked(g.w, c)) ? n.guide : null;
  return (
    <section ref={box} class="card screennote" id={`note-${me}`} tabIndex={-1} role="region" aria-label={`Julia on ${n.name}`}>
      <header class="card-head backhead">
        <BackButton kind="close" tag="note" onBack={() => S.note === me && closeNote()} />
        <h3>{n.name}</h3>
      </header>
      <div class="notebody">
        <Julia mood="idle" size={64} />
        <div class="notewords">
          <p>
            {n.what} {n.does}
          </p>
          <p>
            <b>{NEW_HERE}</b> {n.first}
          </p>
          {guide ? (
            <button
              type="button"
              class="notelink"
              {...help("note.guide")}
              onClick={() => {
                S.note = null;
                S.guidePage = guide;
                setTab("guide");
              }}
            >
              More in the guide
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** A head the screen draws itself: its title (if it has one in view), the "?" beside it, and the note under it. */
export function NoteHead({ id, at, title, level = 3, class: extra }: { id: ScreenKey; at?: string | number | null; title?: ComponentChildren; level?: 2 | 3; class?: string }): JSX.Element {
  const H = level === 2 ? "h2" : "h3";
  return (
    <>
      <div class={cls("ptitle notehead", !title && "bare", extra)}>
        {title ? <H>{title}</H> : null}
        <HelpQ id={id} at={at} />
      </div>
      <HelpNote id={id} at={at} />
    </>
  );
}
