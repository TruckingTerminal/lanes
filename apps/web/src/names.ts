import type { World } from "@lanes/engine";

/**
 * A new company's name in a world a server keeps: no two companies there have the same one. The page checks it as the player
 * presses Start, and the server again, before the join goes into the world's list.
 */

/** What a player whose name is another company's is told, whole: nothing is put before it. */
export const NAME_TAKEN = "That name is taken. Pick another one.";
/** The longest name a company has (game.ts joinCompany). */
const NAME_MAX = 32;

/** A name as it is compared: without spaces around it, one space for several, and small and capital letters alike. */
const keyOf = (name: string): string => name.trim().slice(0, NAME_MAX).replace(/\s+/g, " ").trim().toLowerCase();

/** Whether a company in the world has this name. */
export function nameTaken(w: World, name: string): boolean {
  const key = keyOf(name);
  return w.companies.some((c) => keyOf(c.name) === key);
}

const ENDINGS = ["Hauling", "Lines", "Carriers", "Transport", "Trucking"] as const;
const ENDING = new RegExp(`( (Freight|${ENDINGS.join("|")}))+$`);

/** The name to suggest: `first`, or when a company has it, the same start with another ending, and after those a number. */
export function freeName(w: World, first: string): string {
  if (!nameTaken(w, first)) return first;
  const start = first.replace(ENDING, "");
  for (const x of ENDINGS) if (!nameTaken(w, `${start} ${x}`)) return `${start} ${x}`;
  for (let n = 2; ; n++) if (!nameTaken(w, `${first} ${n}`)) return `${first} ${n}`;
}
