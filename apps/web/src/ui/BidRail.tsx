import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { railMarks, railPct, railRate, type Rail, type RailMark } from "../bidrail.js";
import { BIDRAIL } from "../copy-bid.js";
import { cls } from "../format.js";
import { play } from "../sound.js";
import { help } from "../helplines.js";

/**
 * The bid rail: a line from the lowest rate a bid may be to the ceiling, red under the break-even, with the break-even,
 * where loads like it clear and Book now marked under it. The handle is dragged, the rail tapped, or the keys pressed
 * (arrows 0.05, Page keys 0.25, Home and End); a drag that comes near a mark settles on it.
 */
export function BidRail({ rail, value, onChange, disabled = false }: { rail: Rail; value: number; onChange: (rate: number) => void; disabled?: boolean }): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const marks = railMarks(rail);
  const at = (clientX: number): number => {
    const r = box.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return value;
    const x = railRate(rail, (clientX - r.left) / r.width);
    // Within 8 px of a mark, the mark's own rate.
    const near = marks.find((m) => Math.abs(((m.pct - railPct(rail, x)) / 100) * r.width) <= 8);
    return near ? Math.round(near.rate * 100) / 100 : x;
  };
  const set = (x: number) => {
    const v = Math.round(Math.min(rail.hi, Math.max(rail.lo, x)) * 100) / 100;
    if (Math.abs(v - value) < 0.005) return;
    // Settling on Book now's mark: one soft press.
    if (Math.abs(v - Math.round(rail.book * 100) / 100) < 0.005) play("press");
    onChange(v);
  };
  const p = railPct(rail, value);
  const red = railPct(rail, rail.be);
  const under = value < rail.be - 0.005;
  return (
    <div class={cls("bidrail", dragging && "dragging", disabled && "off")}>
      <div
        ref={box}
        class="railbox"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={BIDRAIL.railLabel}
        aria-valuemin={rail.lo}
        aria-valuemax={rail.hi}
        aria-valuenow={value}
        aria-valuetext={`${value.toFixed(2)}/mi`}
        aria-disabled={disabled}
        {...help("rail.slider")}
        onPointerDown={(ev) => {
          if (disabled || ev.button > 0) return;
          (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
          setDragging(true);
          set(at(ev.clientX));
        }}
        onPointerMove={(ev) => {
          if (dragging) set(at(ev.clientX));
        }}
        onPointerUp={(ev) => {
          (ev.currentTarget as HTMLElement).releasePointerCapture?.(ev.pointerId);
          setDragging(false);
        }}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={(ev) => {
          if (disabled) return;
          const step = { ArrowLeft: -0.05, ArrowDown: -0.05, ArrowRight: 0.05, ArrowUp: 0.05, PageDown: -0.25, PageUp: 0.25 }[ev.key];
          if (step !== undefined) set(value + step);
          else if (ev.key === "Home") set(rail.lo);
          else if (ev.key === "End") set(rail.hi);
          else return;
          ev.preventDefault();
        }}
      >
        <span class="railtrack">
          {red > 0 ? <span class="railred" style={{ width: `${red}%` }} /> : null}
          <span class={cls("railfill", under && "under")} style={{ transform: `scaleX(${p / 100})` }} />
          {marks.map((m) => (
            <span key={m.key} class={`railtick tick-${m.key}`} style={{ left: `${m.pct}%` }} />
          ))}
        </span>
        {/* The handle rides a row as wide as the rail, moved by transform, so its move can be eased without moving layout. */}
        <span class="railknobrow" style={{ transform: `translateX(${p}%)` }}>
          <span class={cls("railknob", under && "under")} />
        </span>
      </div>
      <div class={cls("railmarks", marks.some((m) => m.label && m.tier === 1) && "two")}>
        {marks
          .filter((m) => m.label)
          .map((m) => (
            <MarkLabel key={m.key} m={m} disabled={disabled} onPick={() => !disabled && set(m.rate)} />
          ))}
      </div>
    </div>
  );
}

/** A mark's label under the rail; a press sets the bid to the mark's rate, by keyboard as well as by touch. */
function MarkLabel({ m, disabled, onPick }: { m: RailMark; disabled: boolean; onPick: () => void }): JSX.Element {
  // Held inside the rail at its ends: a mark near the left edge is labelled from it, one near the right edge up to it.
  const style: JSX.CSSProperties = m.pct < 15 ? { left: "0" } : m.pct > 85 ? { right: "0" } : { left: `${m.pct}%`, transform: "translateX(-50%)" };
  return (
    <button type="button" class={`railmark mark-${m.key} tier${m.tier}`} style={style} disabled={disabled} onClick={onPick} {...help("rail.mark", { arg: BIDRAIL.mark[m.key] })}>
      {BIDRAIL.mark[m.key]} <b class="num">{m.rate.toFixed(2)}</b>
    </button>
  );
}

/**
 * The round as a clock: a ring that fills as the round comes, the hours left in it, and its hour under it. `p` is how far
 * through the round the clock is (logic.ts roundProgress).
 */
export function RoundRing({ p, left, hour, size = 44 }: { p: number; left: string; hour: string; size?: number }): JSX.Element {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <span class="roundring" style={{ width: `${size}px` }} role="img" aria-label={BIDRAIL.ringLabel(hour, left)}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} class="ringbg" />
        <circle cx={size / 2} cy={size / 2} r={r} class="ringfg" style={{ strokeDasharray: `${c}`, strokeDashoffset: `${c * (1 - Math.max(0, Math.min(1, p)))}` }} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        <text x="50%" y="50%" class="ringleft" dominant-baseline="central" text-anchor="middle">
          {left}
        </text>
      </svg>
      <span class="ringhour num">{hour}</span>
    </span>
  );
}
