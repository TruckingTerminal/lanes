import type { JSX } from "preact";
import { PRO } from "../../copy-pro.js";
import { cls } from "../../format.js";
import { help } from "../../helplines.js";
import { SPANS } from "../../pro/readers.js";
import { Btn } from "../bits.js";

/** The rows a list of Staff's or Intel's fold shows at once. */
export const LIST_PAGE = 20;

/** The last 7, 30 and 90 full game days, one picked. `name`: what the buttons pick for, said to a screen reader. */
export function Spans({ span, pick, name }: { span: number; pick: (n: number) => void; name: string }): JSX.Element {
  return (
    <div class="seg rankseg" role="group" aria-label={name}>
      {SPANS.map((n) => (
        <button type="button" key={n} class={cls("segbtn", n === span && "on")} aria-pressed={n === span} {...help("pro.days", { arg: String(n) })} onClick={() => pick(n)}>
          {PRO.spanDays(n)}
        </button>
      ))}
    </div>
  );
}

/** The way through a list longer than a page; nothing under a short one. */
export function Pages({ page, n, go, size = LIST_PAGE }: { page: number; n: number; go: (page: number) => void; size?: number }): JSX.Element | null {
  const more = n > (page + 1) * size;
  if (page === 0 && !more) return null;
  return (
    <div class="row">
      {page > 0 ? (
        <Btn sm class="tap40" help="pro.before" onClick={() => go(page - 1)}>
          {PRO.lastRows}
        </Btn>
      ) : null}
      {more ? (
        <Btn sm class="tap40" help="pro.next" onClick={() => go(page + 1)}>
          {PRO.nextRows}
        </Btn>
      ) : null}
    </div>
  );
}
