import { randomInt } from "node:crypto";
import { parseArgs } from "node:util";
import { RULESET } from "../../../web/src/game.js";
import { MS_PER_GAME_HOUR } from "../../../web/src/live.js";
import type { Entry, WorldInfo } from "../../../web/src/shared/wire.js";
import { worldDir, worldsIn } from "../store/files.js";
import { sqliteStore } from "../store/sqlite.js";
import { StoreError } from "../store/types.js";

/** Making a world, and finding the one a program is to open. */

export const WORLD_USAGE = `world new --name <name> --day <day> --hour <hour>
                                     makes a world that opens now, at that hour (0 to 23) of that game day`;

/** A world's one row as `world new` writes it. The minute it opens at is kept with the world, so a backup has it too. */
export interface StoredInfo extends WorldInfo {
  opensAt: number;
}

const DAY_MAX = 9_999;
/** The hour steps written at once. */
const BATCH = 1_000;

/** The game minute a stored world opens at. Throws when its row doesn't say. */
export function opensAtOf(info: WorldInfo): number {
  const { opensAt } = info as Partial<StoredInfo>;
  if (typeof opensAt !== "number" || !Number.isInteger(opensAt) || opensAt < 0) throw new Error(`The world ${info.world} doesn't say when it opened, so it can't be started. \`world new\` makes one that does.`);
  return opensAt;
}

/**
 * Makes a world in the data folder, with the hours before its opening in its list: the clock stands at the opening now. Throws
 * when there is one by that name, or another program has it open.
 */
export function newWorld(o: { data: string; name: string; day: number; hour: number; now?: () => number }): StoredInfo {
  const hours = o.day * 24 + o.hour;
  const store = sqliteStore(worldDir(o.data, o.name));
  try {
    const info: StoredInfo = {
      v: 1,
      world: o.name,
      seed: randomInt(1, 1_000_000_000),
      epochMs: (o.now ?? Date.now)() - hours * MS_PER_GAME_HOUR,
      msPerGameHour: MS_PER_GAME_HOUR,
      ruleset: RULESET,
      opensAt: hours * 60,
    };
    store.create(info);
    for (let n = 0; n < hours; ) {
      const some: Entry[] = [];
      while (n < hours && some.length < BATCH) some.push({ n: ++n, k: "hour", t: n * 60 });
      store.appendAll(some);
    }
    return info;
  } catch (err) {
    if (err instanceof StoreError && err.fault === "exists") throw new Error(`There is a world ${o.name} already, and no command changes or removes it. Give the new one another name.`);
    throw err;
  } finally {
    store.close();
  }
}

/** The world to open: the one named, or the only one there is. */
export function pickWorld(data: string, name: string | null): string {
  const all = worldsIn(data);
  if (all.length === 0) throw new Error(`There is no world in ${data} yet. Make one: npm run server:admin -- world new --name <name> --day <day> --hour <hour>`);
  if (name !== null) {
    if (!all.includes(name)) throw new Error(`There is no world by that name in ${data}. It has: ${all.join(", ")}.`);
    return name;
  }
  if (all.length > 1) throw new Error(`There are ${all.length} worlds in ${data}: ${all.join(", ")}. Set LANES_WORLD to the one to open.`);
  return all[0]!;
}

/** Runs `world new`. Throws what to tell the owner. */
export function worldCommand(args: readonly string[], o: { data: string; say: (line: string) => void; now?: () => number }): void {
  const usage = (why: string): Error => new Error(`${why}\n${WORLD_USAGE}`);
  let parsed;
  try {
    parsed = parseArgs({ args: [...args], allowPositionals: true, options: { name: { type: "string" }, day: { type: "string" }, hour: { type: "string" } } });
  } catch (err) {
    throw usage((err as Error).message);
  }
  const { values, positionals } = parsed;
  if (positionals.join(" ") !== "world new") throw usage(`There is no command \`${positionals.join(" ")}\`.`);
  const { name, day, hour } = values;
  if (name === undefined || day === undefined || hour === undefined) throw usage("Give --name, --day and --hour. A world has no opening of its own accord.");
  if (!/^\d{1,4}$/.test(day)) throw usage(`--day is a whole number from 0 to ${DAY_MAX}.`);
  if (!/^\d{1,2}$/.test(hour) || Number(hour) > 23) throw usage("--hour is a whole number from 0 to 23.");
  newWorld({ data: o.data, name, day: Number(day), hour: Number(hour), now: o.now });
  o.say(`The world ${name} is made. It is ${hour.padStart(2, "0")}:00 of its day ${Number(day)} now, and its clock runs from here on, so start the server soon: npm run server`);
  const all = worldsIn(o.data);
  if (all.length > 1) o.say(`There are ${all.length} worlds now: ${all.join(", ")}. LANES_WORLD names the one the server opens.`);
}
