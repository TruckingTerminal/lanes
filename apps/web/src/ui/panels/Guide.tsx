import type { ComponentChildren, JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { GAME_CONFIG } from "../../game.js";
import { guidePages } from "../../guide.js";
import { doorOf, helpSearch, helpTopics, type HelpTopic } from "../../helptopics.js";
import { bumpData, S, setTab, TEST_BUILD, useData } from "../../state.js";
import { Btn, Panel } from "../bits.js";
import { Window } from "../Window.js";
import { help } from "../../helplines.js";
import { wikiLinkProps } from "../../wikilink.js";

const DOCS_URL = TEST_BUILD ? "docs.html" : "https://truckingterminal.github.io/lanes-play/docs.html";

/** Help's front: S.guidePage "home"; a topic "topic:<id>"; anything else one of the guide's pages (guide.ts). */
export const HELP_HOME = "home";

/**
 * Help (the handbook): a search box and eight picture cards for what a player wants to do; a card opens its topic, one
 * phone screen of steps with this player's own figures and a button to each place (helptopics.ts), and the guide's whole
 * rule folded under it. Every page of the guide stays one tap away under the cards, and the docs page is built from the same.
 */
export function Guide(): JSX.Element {
  useData();
  const [query, setQuery] = useState("");
  // Help opens on its front: a "?" or a link sets the page just before it opens, and leaving puts the front back.
  useEffect(
    () => () => {
      S.guidePage = HELP_HOME;
    },
    [],
  );
  const pages = guidePages(GAME_CONFIG);
  const topics = helpTopics(GAME_CONFIG);
  const go = (id: string) => {
    setQuery("");
    S.guidePage = id;
    bumpData();
    document.querySelector(".panelbox")?.scrollTo(0, 0);
  };
  const onClick = (ev: MouseEvent) => {
    // Links between guide pages inside the page's own HTML.
    const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-page]");
    if (el?.dataset.page) {
      ev.preventDefault();
      go(el.dataset.page);
    }
  };
  const id = S.guidePage;
  const topic = id.startsWith("topic:") ? topics.find((t) => `topic:${t.id}` === id) : undefined;
  const page = !topic && id !== HELP_HOME ? pages.find((p) => p.id === id) : undefined;
  const q = query.trim();
  let body: ComponentChildren;
  if (q) body = <Hits query={q} go={go} />;
  else if (topic) body = <Topic t={topic} onClick={onClick} />;
  else if (page) {
    const i = pages.indexOf(page);
    const step = (p: (typeof pages)[number] | undefined, label: string) => (p ? <Btn sm ghost help={label === "Next" ? "guide.pageNext" : "guide.pagePrev"} helpArg={p.title} onClick={() => go(p.id)}>{label}: {p.title}</Btn> : null);
    body = (
      <section class="card guide helpage" onClick={onClick}>
        <span class="label">{page.section}</span>
        <h3>{page.title}</h3>
        <div dangerouslySetInnerHTML={{ __html: page.html }} />
        <WikiArticle id={page.id} title={page.title} />
        <div class="row">
          {step(pages[i - 1], "Back")}
          {step(pages[i + 1], "Next")}
        </div>
      </section>
    );
  } else body = <Front topics={topics} go={go} />;
  return (
    <Panel title="Help" screen="guide">
      <div class="helpbar">
        <input
          type="search"
          class="helpsearch"
          value={query}
          placeholder="Search: late, fuel, a lost bid"
          aria-label="Search help"
          {...help("guide.search")}
          enterKeyHint="search"
          onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
        />
        <WikiDoor />
      </div>
      {body}
    </Panel>
  );
}

/** The wiki, at the head of Help: its own window, the same one each press (wikilink.ts). None when the build can't reach it. */
function WikiDoor(): JSX.Element | null {
  const link = wikiLinkProps();
  if (!link) return null;
  return (
    <a class="btn sm helpwiki" {...link} {...help("guide.wiki")}>
      Wiki
    </a>
  );
}

/** Under a Guide page: its article in the wiki, which opens with the same words and goes on from there. */
function WikiArticle({ id, title }: { id: string; title: string }): JSX.Element | null {
  const link = wikiLinkProps(id);
  if (!link) return null;
  return (
    <p class="helparticle">
      <a {...link} {...help("guide.article", { arg: title })}>
        Read the full article
      </a>
    </p>
  );
}

/** The front: the eight as picture cards, then every page by subject, folded, and the docs page. */
function Front({ topics, go }: { topics: HelpTopic[]; go: (id: string) => void }): JSX.Element {
  const pages = guidePages(GAME_CONFIG);
  const sections = [...new Set(pages.map((p) => p.section))];
  return (
    <>
      <div class="helpcards">
        {topics.map((t, i) => (
          <button type="button" key={t.id} class="helpcard" style={{ "--i": String(i) }} {...help("guide.topic", { arg: t.title })} onClick={() => go(`topic:${t.id}`)}>
            <Window name={t.art.name} fallback={t.art.fallback} still class="helpart" />
            <span class="helpname">{t.title}</span>
          </button>
        ))}
      </div>
      <details class="helpall">
        <summary {...help("guide.every")}>Every page, by subject</summary>
        {sections.map((s) => (
          <div class="guidenav" key={s}>
            <span class="label">{s}</span>
            {pages
              .filter((p) => p.section === s)
              .map((p) => (
                <Btn sm key={p.id} help="guide.page" helpArg={p.title} onClick={() => go(p.id)}>
                  {p.title}
                </Btn>
              ))}
          </div>
        ))}
        {wikiLinkProps() ? null : (
          <p class="muted small">
            To see every page on one screen, open{" "}
            <a href={DOCS_URL} target="_blank" rel="noopener" {...help("guide.docs")}>
              the LANES docs
            </a>
            .
          </p>
        )}
      </details>
    </>
  );
}

/** A topic: its painting, its sentence, its steps with this player's figures and doors, and the whole rule folded. */
function Topic({ t, onClick }: { t: HelpTopic; onClick: (ev: MouseEvent) => void }): JSX.Element {
  const g = S.game;
  const c = g?.player ?? null;
  const pages = guidePages(GAME_CONFIG);
  const figOf = (f: HelpTopic["steps"][number]["fig"]): string | null => {
    if (!f || !g || !c) return null;
    try {
      return f(g.w, c);
    } catch {
      return null;
    }
  };
  return (
    <section class="card helptopic" key={t.id}>
      <Window name={t.art.name} fallback={t.art.fallback} still class="helphero" />
      <h3>{t.title}</h3>
      <p class="helpline">{t.line}</p>
      <ol class="helpsteps">
        {t.steps.map((s, i) => {
          const fig = figOf(s.fig);
          const door = s.go && g ? doorOf(g.w, c, s.go) : null;
          return (
            <li key={i} style={{ "--i": String(i) }}>
              <span class="helpno" aria-hidden="true">
                {i + 1}
              </span>
              <div class="helpsay">
                <p>{s.text}</p>
                {fig || door ? (
                  <div class="helpdo">
                    {fig ? <span class="helpfig">{fig}</span> : null}
                    {door ? (
                      door.open ? (
                        <Btn sm class="helpgo" help="guide.go" helpArg={door.label} onClick={() => setTab(s.go!)}>
                          {door.label}
                        </Btn>
                      ) : (
                        <span class="helpshut">{door.label}</span>
                      )
                    ) : null}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      <details class="helprule" onClick={onClick}>
        <summary {...help("guide.rule")}>The whole rule</summary>
        {t.pages
          .map((id) => pages.find((p) => p.id === id))
          .filter((p) => p !== undefined)
          .map((p) => (
            <section class="guide" key={p.id}>
              <h4>{p.title}</h4>
              <div dangerouslySetInnerHTML={{ __html: p.html }} />
            </section>
          ))}
      </details>
    </section>
  );
}

/** What search found: each place once, its title and the sentence, the matching words marked. */
function Hits({ query, go }: { query: string; go: (id: string) => void }): JSX.Element {
  const hits = helpSearch(GAME_CONFIG, query);
  if (hits.length === 0) return <p class="muted small helpnone">No results for “{query}”. Try a word from the game, like late, fuel, bid or driver.</p>;
  return (
    <ul class="helphits" aria-live="polite">
      {hits.map((h) => (
        <li key={`${h.kind}:${h.id}`}>
          <button type="button" class="helphit" {...help("guide.hit", { arg: h.title })} onClick={() => go(h.kind === "topic" ? `topic:${h.id}` : h.id)}>
            <b>{h.title}</b>
            <span>{marked(h.sentence, h.marks)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A sentence with the words search matched in <mark>. */
function marked(sentence: string, marks: string[]): ComponentChildren {
  if (marks.length === 0) return sentence;
  const esc = marks.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  const re = new RegExp(`\\b(${esc.join("|")})\\b`, "gi");
  const parts = sentence.split(re);
  return parts.map((p, i) => (i % 2 === 1 ? <mark key={i}>{p}</mark> : p));
}
