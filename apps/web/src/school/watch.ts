import { bumpData, onWorldReset } from "../state.js";
import { schoolOpen } from "./run.js";

/**
 * The School's video lessons: which there are, the courses each stands on, which of them lie beside this page, and the one
 * being watched. The files aren't part of the page: a site that has them keeps them in videos/ beside it, with a manifest
 * naming each. The page reads the manifest once, when the School is first opened; with none, no course has a Watch button.
 */

export interface VideoLesson {
  /** The lesson's number, as the manifest and the files count them. */
  n: number;
  title: string;
  /** The courses whose cards carry its Watch button, by id (school/catalog.ts). */
  courses: readonly string[];
}

/**
 * The fifteen, in their own order, each named as its title card names it, in the page's own style. A video stands on the course its lessons come from first, and on a second course
 * where it teaches three or more of that course's lessons.
 */
export const VIDEO_LESSONS: readonly VideoLesson[] = [
  { n: 1, title: "Start from zero", courses: ["basics"] },
  { n: 2, title: "Read a load", courses: ["basics", "market"] },
  { n: 3, title: "Bid or book", courses: ["basics", "market"] },
  { n: 4, title: "Keep it rolling", courses: ["basics"] },
  { n: 5, title: "The road", courses: ["road"] },
  { n: 6, title: "Money", courses: ["money"] },
  { n: 7, title: "Your first hire", courses: ["people"] },
  { n: 8, title: "Your dispatcher", courses: ["dispatcher"] },
  { n: 9, title: "Grow the fleet", courses: ["growing"] },
  { n: 10, title: "Safe and legal", courses: ["safety"] },
  { n: 11, title: "The market moves", courses: ["market"] },
  { n: 12, title: "Know your rivals", courses: ["world"] },
  { n: 13, title: "Your brokerage", courses: ["growing"] },
  { n: 14, title: "After dark: the Back Lot", courses: ["backlot"] },
  { n: 15, title: "FD, the token", courses: ["token"] },
];

/** The folder the videos and their manifest lie in, beside the page. */
export const VIDEOS = "videos/";

/** A video lesson whose files lie beside the page. */
export interface Video extends VideoLesson {
  src: string;
  poster: string;
  seconds: number;
}

/** A plain file name: no folder, no address. */
const plainFile = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v);

/** The videos a manifest names, each with its lesson; a row that isn't whole, or is of no lesson here, is left out. */
export function readManifest(m: unknown): Video[] {
  const x = m as { version?: unknown; lessons?: unknown } | null;
  if (!x || x.version !== 1 || !Array.isArray(x.lessons)) return [];
  const rows = x.lessons as ({ n?: unknown; file?: unknown; poster?: unknown; seconds?: unknown } | null)[];
  return VIDEO_LESSONS.flatMap((l) => {
    const r = rows.find((y) => y?.n === l.n);
    if (!r || !plainFile(r.file) || !plainFile(r.poster) || typeof r.seconds !== "number" || !(r.seconds > 0)) return [];
    return [{ ...l, src: VIDEOS + r.file, poster: VIDEOS + r.poster, seconds: r.seconds }];
  });
}

const W = { asked: false, videos: [] as Video[], now: null as number | null };

onWorldReset(() => {
  W.now = null;
});

/** Reads the manifest beside the page, once a page. Where it can't be read there are no videos, and nothing is said. */
export async function askVideos(): Promise<void> {
  if (W.asked) return;
  W.asked = true;
  // A page opened as a file may read nothing beside it, and the browser would say so twice.
  if (typeof location !== "undefined" && location.protocol === "file:") return;
  try {
    const r = await fetch(`${VIDEOS}manifest.json`);
    if (!r.ok) return;
    W.videos = readManifest(await r.json());
    bumpData();
  } catch {
    // No folder beside this page (a local build, a copy of it), or no connection: the School has its lessons alone.
  }
}

/** A course's videos that lie beside the page, in their order. */
export const videosOf = (course: string): Video[] => W.videos.filter((v) => v.courses.includes(course));

/** The video being watched: only while the School's list is open. */
export const watchedNow = (): Video | null => (W.now === null || !schoolOpen() ? null : (W.videos.find((v) => v.n === W.now) ?? null));

export function openWatch(n: number): void {
  W.now = n;
  bumpData();
}
export function closeWatch(): void {
  W.now = null;
  bumpData();
}
/** That video's sheet is gone from the page, whatever took it: it is watched no more. */
export function watchEnded(n: number): void {
  if (W.now === n) closeWatch();
}

/** For tests: as a page that hasn't asked yet. */
export function resetVideosForTests(): void {
  Object.assign(W, { asked: false, videos: [], now: null });
}
