import type { EconomyConfig } from "@lanes/config";
import { glossary } from "./glossary.js";
import { article, link, p } from "./kit.js";

/**
 * The glossary page (wiki/glossary.html, the outline's R2): every term, the first entries and every pack's, A to Z, each
 * with the article that explains it. It stands in until an article "glossary" is written (articles/standins.ts).
 */
export const glossaryArticle = (cfg: EconomyConfig) => {
  const terms = [...glossary(cfg)].sort((a, b) => a.word.localeCompare(b.word, "en"));
  return article({
    id: "glossary",
    section: "reference",
    title: "Glossary",
    summary: "Every trucking and LANES word the wiki uses, in plain words, A to Z.",
    level: "reference",
    body: [
      p(`Trucking has a word for everything, and most of them sound like something else. Here they are in plain words; each one leads to the article that explains it.`),
      `<dl class="glossary">${terms.map((t) => `<div class="gterm" id="t-${t.id}"><dt>${t.word}</dt><dd>${t.def} ${link(t.article, "Read more", t.heading)}</dd></div>`).join("")}</dl>`,
    ],
  });
};
