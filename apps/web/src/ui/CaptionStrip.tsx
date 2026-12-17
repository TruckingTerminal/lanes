import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { cls } from "../format.js";
import { attentionItems } from "../logic.js";
import { S } from "../state.js";
import { Caption, Julia } from "./Walkthrough.js";
import { WhatNowChip } from "./WhatNow.js";

/**
 * Julia's caption as one slim line at the top of every tab: her face small, the start of what she says, What now? and a
 * chevron. A tap on the line (or the chevron) opens her full text and its buttons; a new line comes in shut. A caption that
 * waits on an answer (a primary button, the What now? answer, the return card) stands open whatever the toggle says
 * (page.html, .capstrip.shut:not(:has(...))). The caption's own markup is unchanged inside.
 *
 * On the Trucks tab, Needs you is the one place that says the company is under the wind-up line, with its button: while it
 * does, her line about the debt check stands back to her face and What now? (the line still runs, so it is not said again
 * elsewhere as new).
 */
export function CaptionStrip(): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const said = useRef<string | null>(null);
  const [has, setHas] = useState(false);
  const quiet = debtSaidByNeeds();
  // A new line shuts the strip again; an empty caption draws no strip.
  useLayoutEffect(() => {
    const text = box.current?.querySelector(".caption")?.textContent ?? "";
    if (said.current !== null && text !== said.current && open) setOpen(false);
    said.current = text;
    const here = !quiet && box.current?.querySelector(".caption .small") !== null && box.current?.querySelector(".caption .small") !== undefined;
    if (here !== has) setHas(here);
  });
  const toggle = (ev: MouseEvent) => {
    const t = ev.target as HTMLElement;
    // Her own buttons act; the face, the text and the chevron toggle.
    if (t.closest("button") && !t.closest(".capmore")) return;
    if (t.closest("a, input, select, summary")) return;
    setOpen(!open);
  };
  return (
    <div ref={box} class={cls("capstrip", open ? "open" : "shut", has && "said", quiet && "quiet")} onClick={toggle}>
      {quiet ? (
        <>
          <div class="capquiet" hidden>
            <Caption />
          </div>
          <div class="caption">
            <Julia mood="idle" size={64} />
            <span class="grow" />
            <WhatNowChip />
          </div>
        </>
      ) : (
        <Caption />
      )}
      {has ? (
        <button type="button" class="capmore" aria-expanded={open} aria-label={open ? "Show less" : "Show all she says"}>
          <span aria-hidden="true">{open ? "▴" : "▾"}</span>
        </button>
      ) : null}
    </div>
  );
}

/** On the Trucks tab, her current line is the debt check's and Needs you holds the debt row. */
function debtSaidByNeeds(): boolean {
  if (S.tab !== "fleet" || S.milestone?.key !== "debt" || S.whatNow) return false;
  return attentionItems().some((a) => a.key.startsWith("debt:"));
}
