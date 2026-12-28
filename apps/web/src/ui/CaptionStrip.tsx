import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { cls } from "../format.js";
import { attentionItems } from "../logic.js";
import { S } from "../state.js";
import { Caption, Julia } from "./Walkthrough.js";
import { WhatNowChip } from "./WhatNow.js";
import { help } from "../helplines.js";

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
  // Shut, whether the strip holds back anything: her line past its two lines, or a button of hers it folds away.
  const [cut, setCut] = useState(false);
  // One Julia at a time: while a card of hers stands in the screen under the strip (a step's moment, an offer, the
  // dispatcher's waiting line, her own tab), the strip says nothing and shows no face, only What now?; unless the strip's
  // line waits on an answer.
  const [yieldTo, setYield] = useState(false);
  const quiet = debtSaidByNeeds() || yieldTo;
  // A new line shuts the strip again; an empty caption draws no strip.
  useLayoutEffect(() => {
    const text = box.current?.querySelector(".caption")?.textContent ?? "";
    if (said.current !== null && text !== said.current && open) setOpen(false);
    said.current = text;
    const here = !quiet && box.current?.querySelector(".caption .small") !== null && box.current?.querySelector(".caption .small") !== undefined;
    if (here !== has) setHas(here);
    const line = box.current?.querySelector<HTMLElement>(".caption .small");
    const held = !!line && (line.scrollHeight > line.clientHeight + 1 || [...(box.current?.querySelectorAll<HTMLElement>(".caption .btn, .caption .stack > *") ?? [])].some((b) => b.offsetParent === null && !b.closest(".capquiet")));
    if (held !== cut) setCut(held);
    // A line that waits on her answer (a primary button) never stands back: it is the one Julia then.
    const hers = herCardBelow(box.current) && !box.current?.querySelector(".caption .btn.primary");
    if (hers !== yieldTo) setYield(hers);
  });
  // A line that arrives, opens or goes while the pointer is over the screen under the strip moves nothing under it (wave 8,
  // the grower: "a Julia hint shifted the list under my click"): the screen scrolls by what the strip grew or shrank, before
  // the frame is drawn. A tap on the strip itself, which the pointer is then over, moves the screen as it always did.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let h = el.offsetHeight;
    const ro = new ResizeObserver(() => {
      const now = el.offsetHeight;
      const grew = now - h;
      h = now;
      if (grew) holdUnderPointer(el, grew);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const toggle = (ev: MouseEvent) => {
    const t = ev.target as HTMLElement;
    // Her own buttons act; the face, the text and the chevron toggle.
    if (t.closest("button") && !t.closest(".capmore")) return;
    if (t.closest("a, input, select, summary")) return;
    setOpen(!open);
  };
  return (
    <div ref={box} class={cls("capstrip", open ? "open" : "shut", has && "said", quiet && "quiet", yieldTo && "yield")} onClick={toggle}>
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
      {/* Wave 8: shut, her line takes two lines; past them (or with a button folded away) the strip says "more". */}
      {has && (open || cut) ? (
        <button type="button" class={cls("capmore", !open && "capword")} aria-expanded={open} aria-label={open ? "Show less" : "Show everything Julia says"} {...help(open ? "cap.strip.less" : "cap.strip.more")}>
          {open ? <span aria-hidden="true">▴</span> : <span aria-hidden="true">more ▾</span>}
        </button>
      ) : null}
    </div>
  );
}

/** The screen under the strip, scrolled by `grew` px when the pointer is over it, so the row under the pointer stays put. */
export function holdUnderPointer(strip: HTMLElement, grew: number): void {
  const panel = strip.parentElement?.querySelector<HTMLElement>(":scope > .panelbox");
  if (panel && panel.matches(":hover")) panel.scrollTop += grew;
}

/** On the Trucks tab, her current line is the debt check's and Needs you holds the debt row. */
function debtSaidByNeeds(): boolean {
  if (S.tab !== "fleet" || S.milestone?.key !== "debt" || S.whatNow) return false;
  return attentionItems().some((a) => a.key.startsWith("debt:"));
}

/** Whether a card of Julia's (her portrait) stands in the screen under the strip, outside a closed fold. */
function herCardBelow(strip: HTMLElement | null): boolean {
  const panel = strip?.parentElement?.querySelector(":scope > .panelbox");
  if (!panel) return false;
  return [...panel.querySelectorAll("canvas.portrait")].some((el) => !el.closest("details:not([open])"));
}
