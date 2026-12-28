import type { Company, World } from "@lanes/engine";
import { pct } from "./format.js";

/**
 * The feed's line as the token launches (main.tsx, the "launched" event), by how the config pays an airdrop (token.ts
 * launchToken): with the logbook on, the whole share at once, `atLaunch` of it free and the rest spend-only (paidLocked), or
 * only as its milestones are reached; with it off, weekly slices. The same event marks a later season's airdrop (token.ts
 * seasonAirdrop, counted in seasonsPaid), when FD has long been live. `cos`: the player's companies, one share between them.
 */
export function launchLine(w: World, cos: readonly (Company | null | undefined)[]): string {
  if (!isLaunch(w)) return "Another season's airdrop has been split among the companies that earned part of it. If yours did, you'll see it on Money.";
  const live = "FD is live on the exchange.";
  const mine = cos.filter((c): c is Company => !!c);
  if (!mine.length) return live;
  if (!mine.some((c) => (c.airdrop?.totalFd ?? 0) > 0)) return `${live} No share of the airdrop went to your company.`;
  const a = w.cfg.token.airdrop;
  const lb = a.logbook;
  if (!lb.enabled) return `${live} ${pct(a.atLaunch)} of your airdrop has been paid. The rest comes in weekly slices, one for each week you handle at least ${a.loadsPerWeek} loads.`;
  if (!lb.paidLocked) return `${live} ${pct(lb.atLaunch)} of your airdrop has been paid. You get the rest as you reach the Logbook's milestones.`;
  return `${live} All of your airdrop is in your cash: ${pct(lb.atLaunch)} of it can be sold. You can only spend the rest in the game until the Logbook's milestones unlock it.`;
}

/** Whether a "launched" event is the launch itself, not a later season's airdrop. */
export const isLaunch = (w: World): boolean => w.token.airdrop.seasonsPaid === 0;
