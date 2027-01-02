import type { ComponentChildren, JSX } from "preact";
import { useState } from "preact/hooks";
import { help } from "../../helplines.js";
import { proNow } from "../../pro/gate.js";
import { S, useData } from "../../state.js";
import { LockedRow } from "./LockedRow.js";
import { ProPlate } from "./ProPlate.js";
import { proCompany, proHere } from "./route.js";

/**
 * A part of Pro on its subject's own screen: a fold with the Pro plate by its title for a company that has Pro, the locked
 * row in its place for one that hasn't, and nothing where Pro doesn't show. `body` is called only while the fold is open, so
 * a shut one reads no record. `k`: the fold's own name, one of a kind on the page; `locked`: the row's line. `badge`: a few
 * words after the title, shut or open, for a company that has Pro; null for none.
 */
export function ProFold({ k, title, locked, body, badge }: { k: string; title: string; locked: string; body: () => ComponentChildren; badge?: () => string | null }): JSX.Element | null {
  useData();
  const [open, setOpen] = useState(false);
  if (!proHere()) return null;
  if (!proNow(S.game!.w, proCompany())) return <LockedRow k={k} line={locked} />;
  const now = badge?.() ?? null;
  return (
    <details class="fold pro-fold" id={`pro-fold-${k}`} open={open} onToggle={(ev) => setOpen((ev.currentTarget as HTMLDetailsElement).open)}>
      <summary class="tap40" {...help("pro.fold", { arg: title })}>
        {title} <ProPlate />
        {now === null ? null : <span class="badge pro-badge">{now}</span>}
      </summary>
      {open ? body() : null}
    </details>
  );
}
