import type { ComponentChildren, JSX } from "preact";
import type { Action } from "@lanes/engine";
import { iconUrl } from "../art.js";
import { cls } from "../format.js";
import { play } from "../sound.js";
import { feeShutFor } from "./feeshut.js";
import { HelpNote, HelpQ } from "./HelpDoor.js";
import type { ScreenKey } from "../help/screens.js";
import { help as helpAttrs, type HelpKey } from "../helplines.js";

export { feeShutFor };

/** The small building blocks every panel is made of, styled after Trucking Terminal. */

/** A shut button's press (aria-disabled): nothing happens, as with a disabled one; no form is sent, no card under it is pressed. */
export function shutPress(ev: Event): void {
  ev.preventDefault();
  ev.stopPropagation();
}


export function Btn({
  primary,
  danger,
  ghost,
  sm,
  on,
  disabled,
  title,
  label,
  onClick,
  onPointerDown,
  icon,
  type,
  children,
  class: extra,
  help,
  helpArg,
  shut,
  say,
  act,
  actAs,
}: {
  primary?: boolean;
  danger?: boolean;
  ghost?: boolean;
  sm?: boolean;
  on?: boolean;
  disabled?: boolean;
  title?: string;
  /** The accessible name, when the visible text alone isn't it (a ✕). */
  label?: string;
  onClick?: (ev: MouseEvent) => void;
  onPointerDown?: (ev: PointerEvent) => void;
  icon?: string;
  type?: "button" | "submit";
  children?: ComponentChildren;
  class?: string;
  /** Its help line (helplines.ts); with one, the browser's own tooltip (`title`) is left off, the bubble says it. */
  help?: HelpKey;
  /** The word the help line takes. */
  helpArg?: string | null;
  /** Why it is shut, said in place of the help line while it is disabled. */
  shut?: string | null;
  /** While it is shut with a reason, a press says that reason in the help bubble (helptip.ts); one the fees shut (`act`) always does. */
  say?: boolean;
  /**
   * The kind of order its press gives (and `actAs`, the company it gives it for, where not the one in view): while the
   * fees refuse that order (a fee unpaid, the company closed for fees) it is shut beforehand with their words.
   */
  act?: Action["type"];
  actAs?: "carrier" | "brokerage";
}): JSX.Element {
  const feeWhy = act ? feeShutFor(act, actAs) : null;
  const isShut = !!disabled || feeWhy !== null;
  const why = feeWhy ?? shut;
  // A shut button with a reason stays in the keyboard's reach (aria-disabled, its press blocked here, the same look), so
  // its reason shows at focus and at a long press like any other help line; one with no reason is shut outright.
  const soft = isShut && !!why && (!!help || feeWhy !== null);
  const press = primary && onClick ? (ev: MouseEvent) => (play("press"), onClick(ev)) : onClick;
  return (
    <button
      type={type ?? "button"}
      class={cls("btn", primary && "primary", danger && "danger", ghost && "ghost", sm && "sm", on && "on", extra)}
      disabled={isShut && !soft}
      aria-disabled={soft ? "true" : undefined}
      data-help-say={soft && (say || feeWhy !== null) ? "" : undefined}
      title={help ? undefined : (feeWhy ?? title)}
      aria-label={label}
      {...(help ? helpAttrs(help, { arg: helpArg, shut: why }) : {})}
      aria-pressed={on}
      onClick={soft ? shutPress : press}
      onPointerDown={soft ? undefined : onPointerDown}
    >
      {icon ? <img class="px" src={iconUrl(icon, 2)} alt="" /> : null}
      {children}
    </button>
  );
}

/** `screen`: a card that is a screen of its own (the dispatcher's desk, a month's report) carries its "?" beside its title (HelpDoor.tsx); `screenAt` tells apart cards drawn more than once. */
export function Card({ title, right, alert, sel, onClick, children, class: extra, need, screen, screenAt, id }: { title?: ComponentChildren; right?: ComponentChildren; alert?: boolean; sel?: boolean; onClick?: () => void; children?: ComponentChildren; class?: string; need?: string; screen?: ScreenKey; screenAt?: string | number; id?: string }): JSX.Element {
  return (
    <section class={cls("card", alert && "alert", sel && "sel", onClick && "clickable", extra)} onClick={onClick} data-need={need} id={id}>
      {title || right ? (
        <header class="card-head">
          {title ? (
            screen ? (
              <div class="ptitle">
                <h3>{title}</h3>
                <HelpQ id={screen} at={screenAt} />
              </div>
            ) : (
              <h3>{title}</h3>
            )
          ) : (
            <span />
          )}
          {right ? <div class="row">{right}</div> : null}
        </header>
      ) : null}
      {screen ? <HelpNote id={screen} at={screenAt} /> : null}
      {children}
    </section>
  );
}

/** A label/value grid. */
/** Label and value pairs; a row marked wide (its third element true) is a note across both columns, with no label. */
// Page batch P13, item 8: a row marked "stack" (a value that is a sentence) keeps its label and value, and at phone width
// (page.html) puts the value on its own line under the label, full width; on a laptop it is a row like any other.
export function Kv({ rows }: { rows: ([ComponentChildren, ComponentChildren] | [ComponentChildren, ComponentChildren, boolean | "stack"])[] }): JSX.Element {
  return (
    <dl class="kv">
      {rows.map(([k, v, wide], i) =>
        wide === true ? (
          <dd key={`v${i}`} class="kvwide">
            {v}
          </dd>
        ) : (
          <>
            <dt key={`k${i}`} class={wide === "stack" ? "kvlead" : undefined}>
              {k}
            </dt>
            <dd key={`v${i}`} class={wide === "stack" ? "kvunder" : undefined}>
              {v}
            </dd>
          </>
        ),
      )}
    </dl>
  );
}

export function Pixel({ src, alt, class: extra }: { src: string; alt: string; class?: string }): JSX.Element {
  return <img class={cls("px", extra)} src={src} alt={alt} />;
}

export function Num({ children, class: extra, title }: { children?: ComponentChildren; class?: string; title?: string }): JSX.Element {
  return (
    <span class={cls("num", extra)} title={title}>
      {children}
    </span>
  );
}

export function Muted({ children, small }: { children?: ComponentChildren; small?: boolean }): JSX.Element {
  return <p class={cls("muted", small && "small")}>{children}</p>;
}

export function Label({ children, for: htmlFor }: { children?: ComponentChildren; for?: string }): JSX.Element {
  return (
    <label class="label" for={htmlFor}>
      {children}
    </label>
  );
}

export function Badge({ tone, children, title }: { tone?: "live" | "test" | "warn" | "alert" | "good" | "muted"; children?: ComponentChildren; title?: string }): JSX.Element {
  return (
    <span class={cls("badge", tone)} title={title}>
      {children}
    </span>
  );
}

/** A thin bar for conditions and shares. */
export function Bar({ share, tone }: { share: number; tone?: string }): JSX.Element {
  return (
    <span class="bar">
      <i style={{ width: `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`, background: tone }} />
    </span>
  );
}

/**
 * A screen's panel. `win`: its window (ui/Window.tsx, the menu system §1.3), above the title; beside the title, its "?"
 * (HelpDoor.tsx), and under the head the note it opens: the tab's, or `screen`'s for a page inside a tab.
 */
export function Panel({ title, right, win, screen, children }: { title: ComponentChildren; right?: ComponentChildren; win?: ComponentChildren; screen?: ScreenKey; children?: ComponentChildren }): JSX.Element {
  return (
    <div class="stack">
      {win ?? null}
      <header class="panel-head">
        <div class="ptitle">
          <h2>{title}</h2>
          <HelpQ id={screen} />
        </div>
        {right ? <div class="row">{right}</div> : null}
      </header>
      <HelpNote id={screen} />
      {children}
    </div>
  );
}

export function Sparkline({ values, color }: { values: number[]; color: string }): JSX.Element | null {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 200).toFixed(1)},${(44 - ((v - lo) / span) * 40).toFixed(1)}`).join(" ");
  return (
    <svg class="spark" viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true">
      <polyline fill="none" stroke={color} stroke-width="2" points={pts} />
    </svg>
  );
}
