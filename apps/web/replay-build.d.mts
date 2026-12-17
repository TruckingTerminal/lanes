/** The replay build: a content hash (16 hex) of every source module the live replay runs (replay-build.mjs). */
export function replayBuild(): string;
/** The notes build: a content hash (16 hex) of the page code a browser's own copy of a world holds the work of (replay-build.mjs). */
export function notesBuild(): Promise<string>;
/** The files that keep page notes or add an hour hook, and books.ts, sorted. */
export function notesFiles(): string[];
