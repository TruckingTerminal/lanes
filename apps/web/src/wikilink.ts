/**
 * The way from the game to the wiki (apps/web/src/wiki, its own static site): it opens in a window of its own, named, so
 * a second press, or "Read the full article" from another Guide page, takes the same window to the new page rather than
 * opening another. No "noopener": with it a browser treats a named window as a new one every time.
 *
 * Where the wiki is: the build says (build.mjs `__LANES_WIKI__`): "wiki/" beside the page on the test site; for any
 * other build only the address its builder gives in LANES_WIKI_URL; none, and the game's Wiki entry opens the in-game
 * Guide instead and its "Read the full article" links don't show. The build also says which pages its wiki holds
 * (`__LANES_WIKI_PAGES__`): a door to a page that isn't there doesn't show, so no press leads to a missing page.
 */
declare const __LANES_WIKI__: string | undefined;
declare const __LANES_WIKI_PAGES__: string[] | undefined;

export const WIKI_WINDOW = "lanes-wiki";

let base: string = typeof __LANES_WIKI__ !== "undefined" ? __LANES_WIKI__ : "";
/** The pages the wiki holds, by name; null when the build gave no list (then any page of a known wiki is taken as there). */
let pages: Set<string> | null = typeof __LANES_WIKI_PAGES__ !== "undefined" && base ? new Set(__LANES_WIKI_PAGES__) : null;

/** The wiki's folder ("" when this build doesn't know it). */
export const wikiBase = (): string => base;
/** For tests: as if the build knew the wiki's folder (or didn't, with ""), and the pages it holds (any, with no list). */
export function setWikiBase(b: string, list?: string[]): void {
  base = b;
  pages = list ? new Set(list) : null;
}

/** Whether the wiki has this page (an article's id). */
export const wikiHas = (article: string): boolean => base !== "" && (pages === null || pages.has(article));

/**
 * A wiki page's address: its home, or an article and a heading in it. Null when this build doesn't know the wiki, or the
 * wiki doesn't hold that article.
 */
export function wikiUrl(article?: string, heading?: string): string | null {
  if (!base) return null;
  if (article !== undefined && !wikiHas(article)) return null;
  return `${base}${article ?? "index"}.html${heading ? `#${heading}` : ""}`;
}

/** Opens the wiki (at an article, if given) in its own window, the same one each time, and brings it forward. */
export function openWiki(article?: string, heading?: string): boolean {
  const url = wikiUrl(article, heading);
  if (!url) return false;
  const w = window.open(url, WIKI_WINDOW);
  w?.focus();
  return w !== null;
}

/** The props of a link to the wiki: a real link to the named window, opened by openWiki on a plain press. */
export function wikiLinkProps(article?: string): { href: string; target: string; onClick: (ev: MouseEvent) => void } | null {
  const href = wikiUrl(article);
  if (!href) return null;
  return {
    href,
    target: WIKI_WINDOW,
    onClick: (ev: MouseEvent) => {
      if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      if (openWiki(article)) ev.preventDefault();
    },
  };
}
