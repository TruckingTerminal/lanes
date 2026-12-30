import type { StoredReport } from "../store/types.js";

/** The `reports` command: what the players wrote, and the pages whose world differed from the server's. */

const SHOWN = 50;
export const REPORTS_USAGE = `reports [--last ${SHOWN}]                  the players' reports, and the pages whose world differed from the server's, the newest first`;

/** How many reports the command's words ask for. Throws what to tell the owner. */
export function reportsWanted(args: readonly string[]): number {
  if (args.length === 0) return SHOWN;
  const last = args[1] ?? "";
  if (args[0] !== "--last" || args.length !== 2 || !/^[1-9]\d{0,5}$/.test(last)) throw new Error(`usage: ${REPORTS_USAGE}`);
  return Number(last);
}

/** A text of a page's as JSON has it, with every character that isn't one to print spelled out. */
const plain = (x: unknown): string => JSON.stringify(x ?? null).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (c) => [...Array(c.length).keys()].map((i) => `\\u${c.charCodeAt(i).toString(16).padStart(4, "0")}`).join(""));

/** Two lines for each: its number, the time, the account and the kind; and what the page sent. */
export function reportLines(all: readonly StoredReport[]): string[] {
  if (all.length === 0) return ["There are no reports."];
  return all.flatMap((r) => [
    `${r.id}  ${new Date(r.wallMs).toISOString().slice(0, 16).replace("T", " ")} UTC  account ${r.account}  ${r.kind === "player" ? "report" : "another world than the server's"}`,
    `    ${plain(r.body)}`,
  ]);
}
