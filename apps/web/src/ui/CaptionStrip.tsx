import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { cls } from "../format.js";
import { Caption } from "./Walkthrough.js";

/**
 * Julia's caption as one slim line at the top of every tab: her face small, the start of what she says, What now? and a
 * chevron. A tap on the line (or the chevron) opens her full text and its buttons; a new line comes in shut. A caption that
 * waits on an answer (a primary button, the What now? answer, the return card) stands open whatever the toggle says
 * (page.html, .capstrip.shut:not(:has(...))). The caption's own markup is unchanged inside.
 */
export function CaptionStrip(): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const said = useRef<string | null>(null);
  const [has, setHas] = useState(false);
  // A new line shuts the strip again; an empty caption draws no strip.
  useLayoutEffect(() => {
    const text = box.current?.querySelector(".caption")?.textContent ?? "";
    if (said.current !== null && text !== said.current && open) setOpen(false);
    said.current = text;
    const here = box.current?.querySelector(".caption .small") !== null && box.current?.querySelector(".caption .small") !== undefined;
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
    <div ref={box} class={cls("capstrip", open ? "open" : "shut", has && "said")} onClick={toggle}>
      <Caption />
      {has ? (
        <button type="button" class="capmore" aria-expanded={open} aria-label={open ? "Show less" : "Show all she says"}>
          <span aria-hidden="true">{open ? "▴" : "▾"}</span>
        </button>
      ) : null}
    </div>
  );
}
