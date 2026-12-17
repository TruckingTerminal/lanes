import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { motion } from "../motion.js";

/** Figures that have counted up this sitting, by id: one seen again (a tab reopened) simply stands at its value. */
const counted = new Set<string>();

/**
 * A figure that counts from 0 to its value the first time it is shown (`id`), easing out over `ms` under Full; under Calm
 * and Still, and on any later showing, it stands at its value at once. Its width is the final figure's from the start
 * (tabular digits), so nothing beside it moves; a screen reader reads the final figure only.
 */
export function CountUp({ value, id, format, ms = 600 }: { value: number; id: string; format: (x: number) => string; ms?: number }): JSX.Element {
  const runs = !counted.has(id) && motion() === "full" && typeof requestAnimationFrame !== "undefined";
  const [shown, setShown] = useState(runs ? 0 : value);
  useEffect(() => {
    if (!runs) {
      setShown(value);
      return;
    }
    counted.add(id);
    const t0 = performance.now();
    let raf = requestAnimationFrame(function step(now: number) {
      const p = Math.min(1, (now - t0) / ms);
      setShown(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [id, value]);
  const final = format(value);
  return (
    <span class="countup" role="img" aria-label={final} style={{ minWidth: `${final.length}ch` }}>
      <span aria-hidden="true">{format(shown)}</span>
    </span>
  );
}
