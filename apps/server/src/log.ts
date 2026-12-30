import { appendFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

/**
 * The server's log. Every event is a line of JSON with its time and its name, printed and added to the day's file (UTC days,
 * the files kept LOG_DAYS). The log writes the fields it is given as they are, so a caller names an account by its number and
 * passes no secret and no request's own text. An error is written with its message, and a caller passes on none of
 * JSON.parse's.
 */
export interface Log {
  write(event: string, fields?: LogFields): void;
  /** An error, with where it happened. */
  error(where: string, err: unknown): void;
}
export type LogFields = Record<string, string | number | boolean | null | undefined>;

/** How many days' files are kept. */
export const LOG_DAYS = 30;
const FILE = /^(\d{4}-\d{2}-\d{2})\.log$/;
const MAX_TEXT = 2000;

export interface LogOptions {
  /** The folder the files go in, made when it isn't there; without it, nothing is written to disk. */
  dir?: string;
  /** Where each line goes besides: the screen by default, null for nowhere. */
  echo?: ((line: string) => void) | null;
  now?: () => number;
}

export function openLog(o: LogOptions = {}): Log {
  const now = o.now ?? Date.now;
  const echo = o.echo === undefined ? (line: string): void => console.log(line) : o.echo;
  const dir = o.dir;
  if (dir !== undefined) mkdirSync(dir, { recursive: true });
  let day = "";
  /** The first line of a day clears the files past their days. */
  const tidy = (ms: number): void => {
    const oldest = new Date(ms - (LOG_DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
    for (const f of readdirSync(dir!)) {
      const d = FILE.exec(f)?.[1];
      if (d !== undefined && d < oldest) rmSync(join(dir!, f), { force: true });
    }
  };
  const put = (event: string, fields: LogFields): void => {
    const ms = now();
    const at = new Date(ms).toISOString();
    const line = JSON.stringify({ at, event, ...fields });
    echo?.(line);
    if (dir === undefined) return;
    try {
      const today = at.slice(0, 10);
      appendFileSync(join(dir, `${today}.log`), `${line}\n`);
      if (today !== day) {
        day = today;
        tidy(ms);
      }
    } catch (e) {
      // A log that can't be written never stops the world; the screen says so.
      echo?.(JSON.stringify({ at, event: "log-unwritten", message: String((e as { message?: string }).message ?? e) }));
    }
  };
  return {
    write: (event, fields = {}) => put(event, fields),
    error: (where, err) => {
      const e = err as { message?: string; stack?: string } | null;
      put("error", { where, message: String(e?.message ?? err).slice(0, MAX_TEXT), stack: typeof e?.stack === "string" ? e.stack.slice(0, MAX_TEXT) : undefined });
    },
  };
}
