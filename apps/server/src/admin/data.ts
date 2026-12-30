import { join } from "node:path";
import { WORLD_BUILD } from "../../../web/src/shared/replica.js";
import { backup, restore } from "../store/backup.js";
import { BACKUPS_DIR } from "../store/files.js";

/** The commands on the server's data: `backup`, while the server runs or not, and `restore`. */

export const DATA_COMMANDS = ["backup", "restore"] as const;
export const DATA_USAGE = [
  "backup [--to <folder>] [--keep <n>]            copy the worlds and the accounts into a new folder there; with --keep, then drop the older ones but the newest n and the first of each week for eight weeks",
  "restore --from <backup> --into <empty folder>  make a data folder from a backup, and check it",
];

export interface DataOptions {
  /** The data folder. */
  data: string;
  /** Where backups go unless --to says otherwise; `backups` in the data folder by default. */
  backups?: string;
  /** The world build this program runs. */
  build?: string;
  /** Where each line goes; the screen by default. */
  say?: (line: string) => void;
  now?: () => number;
}

/** Runs one of them: `args` are its name and what came after. Throws, with what to tell the owner, when it can't. */
export async function dataCommand(args: readonly string[], o: DataOptions): Promise<void> {
  const say = o.say ?? ((line: string): void => console.log(line));
  const [name, ...rest] = args;
  if (name === "backup") {
    const f = flags(rest, ["to", "keep"]);
    const keep = f.keep === undefined ? undefined : Number(f.keep);
    if (keep !== undefined && !(Number.isInteger(keep) && keep >= 1)) throw new Error("--keep takes a whole number from 1");
    const got = backup({ data: o.data, to: f.to ?? o.backups ?? join(o.data, BACKUPS_DIR), keep, now: o.now });
    for (const d of got.damaged) say(`WARNING: this cut's file isn't whole, so an older one was taken: ${d}`);
    for (const w of got.empty) say(`The world ${w} isn't in it: nothing has been written to it yet.`);
    for (const w of got.list.worlds) say(`World ${w.world}: ${w.head} entries, ${w.day === null ? "no day ended yet" : `up to day ${w.day}`}, ${w.cut === null ? "no cut" : `cut ${w.cut}`}`);
    say(got.list.accounts ? "The accounts are in it." : "There was no accounts file, so there is none in it.");
    if (got.dropped.length) say(`Dropped ${got.dropped.length} older: ${got.dropped.join(", ")}`);
    say(`Backed up to ${got.dir}`);
    return;
  }
  if (name === "restore") {
    const f = flags(rest, ["from", "into"]);
    if (f.from === undefined || f.into === undefined) throw new Error(`usage: ${DATA_USAGE[1]}`);
    const build = o.build ?? WORLD_BUILD;
    const got = await restore({ from: f.from, into: f.into, build });
    for (const w of got.worlds) {
      const from = w.cutDay === null ? "its first entry" : `day ${w.cutDay}'s cut`;
      say(`World ${w.world}: ${w.head} entries. The entries of ${w.listDays} days match; replayed from ${from}, the world of ${w.worldDays} matches.`);
      if (w.cutBuild !== null && w.cutBuild !== build) say(`World ${w.world}: its cut was written by build ${w.cutBuild}, and this is build ${build}.`);
    }
    if (!got.list.accounts) say("The backup had no accounts in it.");
    say(`Restored into ${got.dir}`);
    return;
  }
  throw new Error(`usage:\n${DATA_USAGE.join("\n")}`);
}

/** `--name value` pairs, each at most once, and nothing else. */
function flags(args: readonly string[], known: readonly string[]): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i]!.startsWith("--") ? args[i]!.slice(2) : "";
    const value = args[i + 1];
    if (!known.includes(key)) throw new Error(`"${args[i]}" isn't one of its options: ${known.map((k) => `--${k}`).join(", ")}`);
    if (value === undefined || value.startsWith("--")) throw new Error(`--${key} needs a value after it`);
    if (out[key] !== undefined) throw new Error(`--${key} is there twice`);
    out[key] = value;
  }
  return out;
}
