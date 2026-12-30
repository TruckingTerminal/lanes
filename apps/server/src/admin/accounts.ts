import { parseArgs } from "node:util";
import { AccountError, INVITE_DAYS, INVITE_DAYS_MAX, inviteLink } from "../accounts/accounts.js";
import type { AccountRow, Accounts } from "../accounts/types.js";

/** The owner's commands for invites and accounts. They work while the server runs. */

export const ACCOUNT_USAGE = `invite new --label "..." [--days ${INVITE_DAYS}]    makes an account, and prints the link that signs its player in, once
invite new --account 7 [--days ${INVITE_DAYS}]      prints another link for an account there is
invite cancel --account 7            ends the links of an account that weren't used yet
account list                         every account, with its number
account suspend 7 --why "..."        signs an account out and refuses its orders
account restore 7                    lets a suspended account in again; a new link signs it in
account signout 7                    signs an account out everywhere`;

export interface AccountCommandOptions {
  /** Opens the accounts. It is called once the command has been read, and what it opens is closed at the end. */
  open: () => Accounts;
  /** The address the server's page is at, for the links. */
  origin: string;
  out: (line: string) => void;
  err: (line: string) => void;
}

/** Whether these words are a command of this file. */
export const isAccountCommand = (args: readonly string[]): boolean => args[0] === "invite" || args[0] === "account";

/** A command that can't be read: the usage goes with it. */
class UsageError extends Error {}

const time = (ms: number): string => `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;

function accountNumber(text: string | undefined): number {
  if (text === undefined || !/^[1-9]\d{0,8}$/.test(text)) throw new UsageError("Give the account's number, as `account list` shows it.");
  return Number(text);
}

function table(accounts: readonly AccountRow[]): string[] {
  const head = ["account", "status", "sessions", "last used", "made", "terms", "label"];
  const body = accounts.map((a) => [
    String(a.account),
    a.status,
    String(a.sessions),
    a.seenMs === null ? "never" : time(a.seenMs),
    time(a.madeMs),
    a.terms ?? "none",
    a.why === null ? a.label : `${a.label} (suspended: ${a.why})`,
  ]);
  const wide = head.map((h, i) => Math.max(h.length, ...body.map((r) => r[i]!.length)));
  return [head, ...body].map((r) => r.map((x, i) => x.padEnd(wide[i]!)).join("  ").trimEnd());
}

/** Reads the words of one command and gives what it does. Nothing is opened until all of them make sense. */
function read(args: readonly string[], o: AccountCommandOptions): (accounts: Accounts) => void {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      allowPositionals: true,
      options: { label: { type: "string" }, account: { type: "string" }, days: { type: "string" }, why: { type: "string" } },
    });
  } catch (e) {
    throw new UsageError((e as Error).message);
  }
  const { values, positionals } = parsed;
  const [noun, verb, id, ...more] = positionals;
  /** Refuses the options the command doesn't have, and words past its own. */
  const only = (words: number, ...names: (keyof typeof values)[]): void => {
    const extra = (Object.keys(values) as (keyof typeof values)[]).find((k) => !names.includes(k));
    if (extra !== undefined) throw new UsageError(`\`${noun} ${verb}\` has no --${extra}.`);
    const over = [id, ...more].filter((x) => x !== undefined)[words];
    if (over !== undefined) throw new UsageError(`\`${noun} ${verb}\` doesn't take "${over}". Put quotes around words that belong together.`);
  };

  switch (`${noun} ${verb}`) {
    case "invite new": {
      only(0, "label", "account", "days");
      const { label, days } = values;
      if ((label === undefined) === (values.account === undefined)) throw new UsageError("Give --label for a new account, or --account for one there is.");
      if (days !== undefined && !/^\d{1,3}$/.test(days)) throw new UsageError(`--days is a whole number from 1 to ${INVITE_DAYS_MAX}.`);
      const account = values.account === undefined ? undefined : accountNumber(values.account);
      return (accounts) => {
        const i = accounts.invite({ label: label ?? "", days: days === undefined ? undefined : Number(days), account });
        o.out(inviteLink(o.origin, i.code));
        o.out(`It works once, until ${time(i.expiresMs)}. It isn't shown again.`);
      };
    }
    case "invite cancel": {
      only(0, "account");
      const n = accountNumber(values.account);
      return (accounts) => {
        const ended = accounts.cancelInvites(n);
        o.out(ended === 0 ? `Account ${n} has no unused invite.` : `${ended === 1 ? "The unused invite" : `All ${ended} unused invites`} of account ${n} no longer ${ended === 1 ? "works" : "work"}. Its sessions go on.`);
      };
    }
    case "account list":
      only(0);
      return (accounts) => {
        const all = accounts.list();
        for (const line of all.length === 0 ? ["There are no accounts yet."] : table(all)) o.out(line);
      };
    case "account suspend": {
      only(1, "why");
      const n = accountNumber(id);
      const why = values.why;
      if (why === undefined) throw new UsageError("Give the reason, with --why.");
      return (accounts) => {
        accounts.suspend(n, why);
        o.out(`Account ${n} is suspended and signed out.`);
      };
    }
    case "account restore": {
      only(1);
      const n = accountNumber(id);
      return (accounts) => {
        accounts.restore(n);
        o.out(`Account ${n} is active. \`invite new --account ${n}\` makes a link to sign in with.`);
      };
    }
    case "account signout": {
      only(1);
      const n = accountNumber(id);
      return (accounts) => {
        accounts.signOutAll(n);
        o.out(`Account ${n} is signed out everywhere.`);
      };
    }
    default:
      throw new UsageError(positionals.length === 0 ? "Give a command." : `There is no command \`${positionals.slice(0, 2).join(" ")}\`.`);
  }
}

/**
 * Runs one command and gives the program's exit code: 0 done, 1 it can't be done, 2 it couldn't be read. A fault that isn't
 * the command's (a disk, a damaged file) is thrown.
 */
export function runAccountCommand(args: readonly string[], o: AccountCommandOptions): number {
  try {
    const run = read(args, o);
    const accounts = o.open();
    try {
      run(accounts);
    } finally {
      accounts.close();
    }
    return 0;
  } catch (e) {
    if (e instanceof UsageError) {
      o.err(e.message);
      o.err(ACCOUNT_USAGE);
      return 2;
    }
    if (e instanceof AccountError) {
      o.err(e.message);
      return 1;
    }
    throw e;
  }
}
