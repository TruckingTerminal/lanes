import "../boot.js";
import { WORLD_BUILD } from "../../../web/src/shared/replica.js";
import { openAccounts } from "../accounts/accounts.js";
import { originOf, readSettings, SettingsError, type Settings } from "../config.js";
import { accountsPath, makeDir, worldDir } from "../store/files.js";
import { sqliteStore, type SqliteStore } from "../store/sqlite.js";
import { ACCOUNT_USAGE, isAccountCommand, runAccountCommand } from "./accounts.js";
import { DATA_COMMANDS, DATA_USAGE, dataCommand } from "./data.js";
import { REPORTS_USAGE, reportLines, reportsWanted } from "./reports.js";
import { VERIFY_USAGE, verifyCommand } from "./verify.js";
import { pickWorld, WORLD_USAGE, worldCommand } from "./world.js";

/**
 * The owner's commands: `npm run server:admin -- <command>`. They read the same settings as the server. The commands on
 * accounts, `backup`, `verify` and `reports` work while it runs; `world new` makes another world beside its own.
 */

const USAGE = [WORLD_USAGE, ACCOUNT_USAGE, ...DATA_USAGE, VERIFY_USAGE, REPORTS_USAGE].join("\n");

const say = (line: string): void => console.log(line);

/** Opens the world the settings name, to read it; another program may have it open. */
async function reading(s: Settings, run: (store: SqliteStore) => void | Promise<void>): Promise<void> {
  const store = sqliteStore(worldDir(s.data, pickWorld(s.data, s.world)), { readOnly: true });
  try {
    await run(store);
  } finally {
    store.close();
  }
}

/** Runs one command, and gives the program's exit code: 0 done, 2 there is no such command. One that can't be done throws. */
async function admin(args: readonly string[]): Promise<number> {
  const [name] = args;
  if (name === undefined || name === "help" || name === "--help") {
    (name === undefined ? console.error : say)(USAGE);
    return name === undefined ? 2 : 0;
  }
  const s = readSettings();
  if (isAccountCommand(args)) {
    const open = (): ReturnType<typeof openAccounts> => {
      makeDir(s.data);
      return openAccounts(accountsPath(s.data));
    };
    return runAccountCommand(args, { open, origin: originOf(s), out: say, err: (line) => console.error(line) });
  }
  if (name === "world") worldCommand(args, { data: s.data, say });
  else if ((DATA_COMMANDS as readonly string[]).includes(name)) await dataCommand(args, { data: s.data, backups: s.backups, build: WORLD_BUILD, say });
  else if (name === "reports") {
    const last = reportsWanted(args.slice(1));
    await reading(s, (store) => reportLines(store.reports(last)).forEach(say));
  } else if (name === "verify" && args.length === 1) return verifyCommand({ data: s.data, world: s.world, build: WORLD_BUILD, say });
  else {
    console.error(`There is no such command.\n${USAGE}`);
    return 2;
  }
  return 0;
}

try {
  process.exitCode = await admin(process.argv.slice(2));
} catch (err) {
  console.error(err instanceof SettingsError || err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
}
