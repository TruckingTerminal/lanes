import { WIKI_WINDOW, wikiUrl } from "../wikilink.js";


/** One page of the guide. `section` groups pages in the navigation. */
export interface GuidePage {
  id: string;
  section: string;
  title: string;
  html: string;
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
/** A share as a percent to a tenth where it has one: pctx(0.005) "0.5%", pctx(0.08) "8%" (page batch P84: pct rounds 0.5% to 1%). */
export const pctx = (x: number) => `${Math.round(x * 1000) / 10}%`;
export const n = (x: number) => Math.round(x).toLocaleString("en-US");
export const p = (s: string) => `<p>${s}</p>`;
export const ul = (items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
export const h = (s: string) => `<h4>${s}</h4>`;
export const table = (head: string[], rows: (string | number)[][]) =>
  `<table><tr>${head.map((x) => `<th>${x}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</table>`;
/** A link to another page of the guide, with its help line (helplines.ts "guide.see"; the docs page drops both). */
export const see = (id: string, title: string) => `<a href="#${id}" data-act="guide" data-page="${id}" data-help="guide.see">${title}</a>`;
/** The Guide's first page's way to the story (wiki the-story-so-far), in the wiki's own window; nothing where this build has no wiki. */
export function storyLink(): string {
  const url = wikiUrl("the-story-so-far");
  return url ? ` <a href="${url}" target="${WIKI_WINDOW}" data-help="guide.story">The story so far</a> tells the rest.` : "";
}
