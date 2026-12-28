import type { JSX } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { cls } from "../format.js";
import { useData } from "../state.js";
import { BackButton } from "../ui/Back.js";
import { Btn } from "../ui/bits.js";
import { Julia } from "../ui/Walkthrough.js";
import { closeWatch, openWatch, videosOf, watchedNow, watchEnded, type Video } from "./watch.js";
import { SCHOOL } from "./words.js";

/** A course's Watch buttons, one for each of its videos beside the page; with more than one, each names its lesson. */
export function WatchButtons({ course }: { course: string }): JSX.Element | null {
  const videos = videosOf(course);
  if (!videos.length) return null;
  return (
    <div class="watchrow">
      {videos.map((v) => (
        <Btn key={v.n} sm class="watchbtn" help="school.watch" helpArg={v.title} label={SCHOOL.watchOf(v.title)} onClick={() => openWatch(v.n)}>
          {videos.length > 1 ? SCHOOL.watchOf(v.title) : SCHOOL.watch}
        </Btn>
      ))}
    </div>
  );
}

/** The video being watched, over either layout (ui/Shell.tsx); nothing while none is. */
export function WatchSheet(): JSX.Element | null {
  useData();
  const v = watchedNow();
  return v ? <Player key={v.n} v={v} /> : null;
}

/**
 * One video in the page's sheet, its Close at the top left. It plays only when the player presses play; the sheet's end
 * stops it and its download. The game's speed is never touched.
 */
function Player({ v }: { v: Video }): JSX.Element {
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  useLayoutEffect(() => {
    const el = video.current;
    return () => {
      if (!el) return;
      el.pause();
      el.removeAttribute("src");
      el.load();
    };
  }, [failed]);
  // However the sheet goes (its Close, the School's end), nothing is being watched after it.
  useLayoutEffect(() => () => watchEnded(v.n), []);
  useEffect(() => {
    const back = () => box.current?.querySelector<HTMLElement>(".backbtn");
    back()?.focus({ preventScroll: true });
    // Esc presses the Close, so focus goes back to the Watch button; from full screen the browser takes it to leave that.
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || ev.defaultPrevented || (video.current && document.fullscreenElement === video.current)) return;
      ev.preventDefault();
      ev.stopPropagation();
      back()?.click();
    };
    // Tab past the sheet's last control comes round to its first, not to the screen under it.
    const stay = (ev: FocusEvent) => {
      if (box.current && ev.target instanceof Node && !box.current.contains(ev.target)) back()?.focus({ preventScroll: true });
    };
    addEventListener("keydown", key, true);
    document.addEventListener("focusin", stay);
    return () => {
      removeEventListener("keydown", key, true);
      document.removeEventListener("focusin", stay);
    };
  }, []);
  return (
    <div class="heroscrim watchscrim" role="dialog" aria-modal="true" aria-label={SCHOOL.watchOf(v.title)} onClick={closeWatch}>
      <div class={cls("herocard watchsheet", failed && "failed")} ref={box} onClick={(ev) => ev.stopPropagation()}>
        <div class="row backhead">
          <BackButton kind="close" onBack={closeWatch} />
          <div class="stack grow">
            <strong class="watchtitle">{v.title}</strong>
            <span class="small muted">{SCHOOL.minutes(Math.max(1, Math.round(v.seconds / 60)))}</span>
          </div>
        </div>
        {failed ? (
          <div class="row watchfailed" role="status">
            <Julia mood="concerned" size={64} />
            <p class="grow">{SCHOOL.watchFailed}</p>
          </div>
        ) : (
          <video ref={video} class="watchvideo" controls playsinline preload="none" src={v.src} poster={v.poster} aria-label={v.title} onError={() => setFailed(true)} />
        )}
        {failed ? null : <p class="small muted">{SCHOOL.watchNote}</p>}
      </div>
    </div>
  );
}
