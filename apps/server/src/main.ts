import "./boot.js";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { WORLD_BUILD } from "../../web/src/shared/replica.js";
import { pickWorld } from "./admin/world.js";
import { PAGE_DIR, readSettings, settingLines, type Settings } from "./config.js";
import { openPages } from "./http/files.js";
import { serve } from "./http/serve.js";
import { openLog } from "./log.js";
import { backup, KEEP_BACKUPS } from "./store/backup.js";

/**
 * The server's start: `npm run server`. It reads its settings from the environment (config.ts), opens the world, and serves
 * the page and the world until it is told to stop.
 *
 *     npm run server -- --accept-gap    this start takes the time since the world last ran as time away, however long it is
 *
 * It starts itself once more, with BACKUP, to make each day's backup: that holds its thread, and the server's own is the
 * players'.
 */

const USAGE = "usage: npm run server [-- --accept-gap]";
const BACKUP = "--make-backup";
/** A backup that takes longer is given up on (ms). */
const BACKUP_MS = 30 * 60_000;

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** The backup's own program: one backup of the server's world and the accounts, then the older ones past keeping are dropped. */
function makeBackup(s: Settings): void {
  // A Ctrl-C in the terminal goes to every program in it. This one finishes: the server waits for it.
  process.on("SIGINT", () => undefined);
  const got = backup({ data: s.data, to: s.backups, worlds: [pickWorld(s.data, s.world)], keep: KEEP_BACKUPS });
  for (const cut of got.damaged) console.error(`a cut's file isn't whole, so an older one was taken: ${cut}`);
}

const backupApart = (world: string): Promise<void> =>
  new Promise((done, no) => {
    const child = spawn(process.execPath, [...process.execArgv, process.argv[1]!, BACKUP], { env: { ...process.env, LANES_WORLD: world }, stdio: ["ignore", "ignore", "pipe"], timeout: BACKUP_MS });
    let said = "";
    child.stderr.setEncoding("utf8").on("data", (text: string) => (said = (said + text).slice(-2_000)));
    child.on("error", no);
    child.on("close", (code, signal) => (code === 0 ? done() : no(new Error(`it ended with ${signal ?? code}: ${said.trim()}`))));
  });

async function start(s: Settings, acceptGap: boolean): Promise<void> {
  for (const line of settingLines(s)) console.log(line);
  const world = pickWorld(s.data, s.world);
  const log = openLog({ dir: join(s.data, "logs") });
  const serving = await serve({ settings: s, build: WORLD_BUILD, pages: openPages(PAGE_DIR), log, acceptGap, backup: () => backupApart(world) });
  console.log(`LANES is at ${serving.origin}`);

  const fail = (where: string, err: unknown): void => {
    log.error(where, err);
    process.exit(1);
  };
  process.on("uncaughtException", (err) => fail("the program", err));
  let told = false;
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      if (told) process.exit(1); // asked twice
      told = true;
      serving.stop().then(() => process.exit(0), (err: unknown) => fail("stopping", err));
    });
  }
}

const args = process.argv.slice(2);
try {
  if (args.length > 1 || (args[0] !== undefined && args[0] !== BACKUP && args[0] !== "--accept-gap")) {
    console.error(USAGE);
    process.exitCode = 2;
  } else if (args[0] === BACKUP) makeBackup(readSettings());
  else await start(readSettings(), args[0] === "--accept-gap");
} catch (err) {
  console.error(messageOf(err));
  process.exitCode = 1;
}
