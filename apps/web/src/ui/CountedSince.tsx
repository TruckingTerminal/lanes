import type { JSX } from "preact";
import { DEVICE } from "../copy-server.js";
import { sinceDate } from "../server/notes.js";

/** Under a count that this device's notes have only a part of: the day it starts (server/notes.ts). Nothing where `day` is null. */
export function CountedSince({ day }: { day: number | null }): JSX.Element | null {
  if (globalThis.__LANES_SERVER__ === false || day === null) return null;
  return <p class="small muted countedsince">{DEVICE.counted(sinceDate(day))}</p>;
}
