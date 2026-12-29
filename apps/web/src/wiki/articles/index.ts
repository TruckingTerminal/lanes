import type { ArticleSource } from "../kit.js";

/**
 * The written articles. Each writer's pack (pack-<pack>.ts, exporting its array of article functions as default or under
 * any name) comes in with one line at the end of this file:
 *
 *   import * as w1 from "./pack-w1.js"; PACKS.push(w1);
 *
 * An article outside a pack goes in ARTICLES. Order doesn't matter: the site reads in the outline's order (outline.ts),
 * then the rest in the order given. The guard tests fail for an article file or a pack that isn't taken in.
 */
export const PACKS: Record<string, unknown>[] = [];
export const ARTICLES: ArticleSource[] = [];

/** A pack's article functions, whatever it named its export. */
export function packArticles(mod: Record<string, unknown>): ArticleSource[] {
  const out: ArticleSource[] = [];
  for (const v of Object.values(mod)) {
    if (Array.isArray(v) && v.length > 0 && v.every((f) => typeof f === "function")) out.push(...(v as ArticleSource[]));
    else if (typeof v === "function" && mod.default === v && !Object.values(mod).some((x) => Array.isArray(x))) out.push(v as ArticleSource);
  }
  return out;
}

/** Every written article: ARTICLES, then each pack's. */
export const writtenSources = (): ArticleSource[] => [...ARTICLES, ...PACKS.flatMap(packArticles)];

// --- The packs, one line each -----------------------------------------------------------------------------------------
import * as w1a from "./pack-w1a.js"; PACKS.push(w1a);
import * as w1b from "./pack-w1b.js"; PACKS.push(w1b);
import * as w2a from "./pack-w2a.js"; PACKS.push(w2a);
import * as w2b from "./pack-w2b.js"; PACKS.push(w2b);
import * as w7 from "./pack-w7.js"; PACKS.push(w7);
import * as w3a from "./pack-w3a.js"; PACKS.push(w3a);
import * as w3b from "./pack-w3b.js"; PACKS.push(w3b);
import * as w4a from "./pack-w4a.js"; PACKS.push(w4a);
import * as w4b from "./pack-w4b.js"; PACKS.push(w4b);
import * as w6a from "./pack-w6a.js"; PACKS.push(w6a);
import * as w6b from "./pack-w6b.js"; PACKS.push(w6b);
import * as w90 from "./pack-w90.js"; PACKS.push(w90);
import * as w92 from "./pack-w92.js"; PACKS.push(w92);
import * as w93 from "./pack-w93.js"; PACKS.push(w93);
import * as tok1 from "./pack-tok1.js"; PACKS.push(tok1);
import * as story1 from "./pack-story1.js"; PACKS.push(story1);
