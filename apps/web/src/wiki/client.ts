import { search, type Hit, type SearchIndex } from "./search.js";

/**
 * The wiki's one script (bundled to wiki/wiki.js by wiki-build.mjs): the window's name, the sections button on a phone,
 * the glossary terms' boxes on a tap, and search over the index made at build time (search-index.js, loaded on the
 * first use of the box). The pages read whole without it.
 */
declare global {
  interface Window {
    __WIKI_INDEX__?: SearchIndex;
  }
}

/** The name the game opens the wiki under (wikilink.ts WIKI_WINDOW), so the game reuses this window, never a second. */
window.name = "lanes-wiki";

const doc = document;

// The sections, behind a button on a phone.
const navBtn = doc.querySelector<HTMLButtonElement>(".navbtn");
const side = doc.getElementById("side");
navBtn?.addEventListener("click", () => {
  const open = !side?.classList.contains("open");
  side?.classList.toggle("open", open);
  navBtn.setAttribute("aria-expanded", String(open));
});
side?.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest("a") && side.classList.contains("open")) side.classList.remove("open");
});

// A term's box: open on a tap, shut on a second tap, a tap elsewhere or Esc; it stays on the screen.
const shutTerms = (but?: Element | null) =>
  doc.querySelectorAll(".tw.open").forEach((w) => {
    if (w === but) return;
    w.classList.remove("open");
    w.querySelector(".term")?.setAttribute("aria-expanded", "false");
  });
/** Keeps a shown box on the screen: it opens leftward where it would cross the right edge. */
function place(w: Element): void {
  const box = w.querySelector<HTMLElement>(".def");
  if (!box) return;
  w.classList.remove("left");
  if (box.getBoundingClientRect().right > doc.documentElement.clientWidth - 8) w.classList.add("left");
}
doc.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>(".term");
  const w = t?.closest(".tw");
  if (!t || !w) {
    if (!(e.target as HTMLElement).closest(".def")) shutTerms();
    return;
  }
  shutTerms(w);
  const open = !w.classList.contains("open");
  w.classList.toggle("open", open);
  t.setAttribute("aria-expanded", String(open));
  if (open) place(w);
});
// Shown by the pointer or the keyboard, a box is placed the same way.
for (const ev of ["mouseover", "focusin"] as const)
  doc.addEventListener(ev, (e) => {
    const w = (e.target as HTMLElement | null)?.closest?.(".tw");
    if (w) place(w);
  });
doc.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  shutTerms();
  hideDrop();
  if (side?.classList.contains("open")) {
    side.classList.remove("open");
    navBtn?.setAttribute("aria-expanded", "false");
    navBtn?.focus();
  }
});

// Search.
let loading: Promise<SearchIndex> | null = null;
function index(): Promise<SearchIndex> {
  if (window.__WIKI_INDEX__) return Promise.resolve(window.__WIKI_INDEX__);
  loading ??= new Promise((resolve, reject) => {
    const s = doc.createElement("script");
    s.src = "search-index.js";
    s.onload = () => (window.__WIKI_INDEX__ ? resolve(window.__WIKI_INDEX__) : reject(new Error("no index")));
    s.onerror = () => reject(new Error("no index"));
    doc.head.appendChild(s);
  });
  return loading;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function marked(text: string, words: string[]): string {
  const e = esc(text);
  const ws = words.map((w) => esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  return ws.length ? e.replace(new RegExp(`(${ws.join("|")})`, "gi"), "<mark>$1</mark>") : e;
}
const badge = (h: Hit) => (h.future ? ' <span class="badge">Future season</span>' : "");
const hitHtml = (h: Hit) =>
  `<a class="hit" href="${h.article}.html${h.heading ? `#${h.heading}` : ""}"><b>${marked(h.title, h.words)}${badge(h)}</b><span class="where">${esc(h.section)}${h.headingText ? ` › ${marked(h.headingText, h.words)}` : ""}</span><span class="snip">${marked(h.snippet, h.words)}</span></a>`;

const input = doc.getElementById("q") as HTMLInputElement | null;
const drop = doc.getElementById("drop");
function hideDrop() {
  if (drop) drop.hidden = true;
}
async function live() {
  if (!input || !drop) return;
  const q = input.value.trim();
  if (!q) return hideDrop();
  const hits = search(await index(), q, 8);
  if (input.value.trim() !== q) return;
  drop.innerHTML = hits.length
    ? hits.map(hitHtml).join("") + `<a class="hit" href="search.html?q=${encodeURIComponent(q)}"><span class="where">All results for “${esc(q)}”</span></a>`
    : `<p class="hit"><span class="where">No results for “${esc(q)}”. Try a shorter word, or a trucking word like deadhead, rate or fuel.</span></p>`;
  drop.hidden = false;
}
input?.addEventListener("focus", () => void index().catch(() => undefined));
input?.addEventListener("input", () => void live().catch(() => undefined));
input?.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") {
    const first = drop?.querySelector<HTMLElement>("a.hit");
    if (first) {
      e.preventDefault();
      first.focus();
    }
  }
});
drop?.addEventListener("keydown", (e) => {
  const links = [...drop.querySelectorAll<HTMLElement>("a.hit")];
  const i = links.indexOf(doc.activeElement as HTMLElement);
  if (e.key === "ArrowDown" && i >= 0) {
    e.preventDefault();
    links[Math.min(links.length - 1, i + 1)]?.focus();
  } else if (e.key === "ArrowUp" && i >= 0) {
    e.preventDefault();
    (i === 0 ? input : links[i - 1])?.focus();
  }
});
doc.addEventListener("click", (e) => {
  if (!(e.target as HTMLElement).closest(".search")) hideDrop();
});

// The search page: every result for ?q=.
const results = doc.getElementById("results");
if (results) {
  const q = new URLSearchParams(location.search).get("q")?.trim() ?? "";
  if (input) input.value = q;
  const said = doc.getElementById("said");
  if (q)
    void index()
      .then((ix) => {
        const hits = search(ix, q, 60);
        if (said) said.textContent = hits.length ? `${hits.length} result${hits.length === 1 ? "" : "s"} for “${q}”.` : `No results for “${q}”. Try a shorter word, or a trucking word like deadhead, rate or fuel.`;
        results.innerHTML = hits.map((h) => `<li>${hitHtml(h)}</li>`).join("");
      })
      .catch(() => {
        if (said) said.textContent = "Search didn't load. You can find every article in the list on the side.";
      });
}

export {};
