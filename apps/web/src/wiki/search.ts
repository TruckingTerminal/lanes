/**
 * The wiki's search: an index made at build time (site.ts writes it as wiki/search-index.js) and a scorer that runs in the
 * reader's browser (client.ts), so search works with no server and offline. An entry is one part of an article: its
 * opening, or one heading and the text under it; a hit opens the article at that heading.
 */

export interface SearchIndex {
  /** Each article: id, title, summary, section title, future season. */
  articles: { id: string; title: string; summary: string; section: string; future: boolean }[];
  /** Each part: the article's place in `articles`, the heading's id ("" for the opening), the heading's words, its text. */
  parts: [number, string, string, string][];
}

export interface Hit {
  article: string;
  title: string;
  section: string;
  future: boolean;
  heading: string;
  headingText: string;
  /** The text around the first match, about 160 characters. */
  snippet: string;
  /** The query's words, for marking in the snippet. */
  words: string[];
  score: number;
}

/** Plain text from HTML: tags dropped, entities a reader sees put back, spaces folded. */
export function plain(html: string): string {
  return html
    .replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** The words of a query: lower case, at least one letter or figure each. */
export const words = (q: string): string[] =>
  q
    .toLowerCase()
    .split(/[^a-z0-9%.,'-]+/i)
    .map((w) => w.replace(/^[^a-z0-9]+|[^a-z0-9%]+$/gi, ""))
    .filter((w) => w.length > 0);

const at = (hay: string, w: string): number => {
  // A match at the start of a word counts; inside a word only for words of four letters or more.
  const re = new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");
  const m = re.exec(hay);
  if (m) return m.index + m[1]!.length;
  return w.length >= 4 ? hay.toLowerCase().indexOf(w) : -1;
};

/** Every part holding all the query's words, best first: a match in the title counts most, then the heading, then text. */
export function search(index: SearchIndex, q: string, limit = 40): Hit[] {
  const ws = words(q);
  if (ws.length === 0) return [];
  const hits: Hit[] = [];
  for (const [ai, hid, htext, text] of index.parts) {
    const a = index.articles[ai]!;
    let score = 0;
    let first = -1;
    let ok = true;
    for (const w of ws) {
      const inTitle = at(a.title, w) >= 0;
      const inHead = htext ? at(htext, w) >= 0 : false;
      const t = at(text, w);
      if (!inTitle && !inHead && t < 0 && at(a.summary, w) < 0) {
        ok = false;
        break;
      }
      score += (inTitle ? 6 : 0) + (inHead ? 4 : 0) + (t >= 0 ? 1 : 0);
      if (t >= 0 && (first < 0 || t < first)) first = t;
    }
    if (!ok) continue;
    // The opening of an article is its best place when the match is in its title.
    if (!hid) score += 0.5;
    const from = Math.max(0, first - 50);
    const snippet = first < 0 ? (hid ? text : a.summary).slice(0, 160) : `${from > 0 ? "…" : ""}${text.slice(from, from + 160)}${from + 160 < text.length ? "…" : ""}`;
    hits.push({ article: a.id, title: a.title, section: a.section, future: a.future, heading: hid, headingText: htext, snippet, words: ws, score });
  }
  hits.sort((x, y) => y.score - x.score);
  // One article's title match shouldn't fill the list: after its best part, its other parts count only their own text.
  const seen = new Map<string, number>();
  const out: Hit[] = [];
  for (const h of hits) {
    const n = seen.get(h.article) ?? 0;
    if (n >= 3) continue;
    seen.set(h.article, n + 1);
    out.push(h);
    if (out.length >= limit) break;
  }
  return out;
}
