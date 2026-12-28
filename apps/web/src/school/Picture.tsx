import { Fragment, type JSX } from "preact";
import { pct } from "../format.js";
import type { Ctx, Picture as Pic, Tone, Words } from "./kit.js";

/**
 * A lesson's picture (kit.ts flow, timeline, bar, bars, worked), drawn as inline SVG or a small table in the game's palette:
 * the shapes take their colours from the theme's variables through page.html's `.schoolpic` rules, so a theme change
 * repaints them. Its words are the lesson's, worked out from the context.
 */
export const wordsOf = (w: Words, x: Ctx): string => (typeof w === "function" ? w(x) : w);
const numOf = (v: number | ((x: Ctx) => number), x: Ctx): number => (typeof v === "function" ? v(x) : v);

/** The SVG's drawing width; it scales to the card. */
const W = 360;

export function Picture({ pic, x }: { pic: Pic; x: Ctx }): JSX.Element {
  const caption = pic.caption ? wordsOf(pic.caption, x) : null;
  return (
    <figure class={`schoolpic pic-${pic.kind}`}>
      {pic.kind === "flow" ? <Flow pic={pic} x={x} label={caption} /> : pic.kind === "timeline" ? <Timeline pic={pic} x={x} label={caption} /> : pic.kind === "bar" ? <Bar pic={pic} x={x} label={caption} /> : pic.kind === "bars" ? <Bars pic={pic} x={x} label={caption} /> : <Worked pic={pic} x={x} />}
      {caption ? <figcaption class="label">{caption}</figcaption> : null}
    </figure>
  );
}

/**
 * The most room a box's word takes in the picture's units (page.html .boxword, 12 px semibold): each letter by its kind,
 * a little over what the page's fonts draw it at.
 */
const letterW = (ch: string): number => (/[mwMW]/.test(ch) ? 12.2 : /[A-Z]/.test(ch) ? 9.3 : /[ ijl.,'’]/.test(ch) ? 3.8 : /[frt]/.test(ch) ? 5 : 7.9);
const wordW = (s: string): number => [...s].reduce((n, ch) => n + letterW(ch), 0);
/** The room a box keeps clear on each side of its word. */
const CLEAR = 6;

/** The boxes' widths and the one gap between each pair: all alike, but a box whose word needs more takes it from the gaps. */
function flowBoxes(words: readonly string[]): { widths: number[]; gap: number } {
  const n = Math.max(1, words.length);
  // Four boxes give up some of the arrows' room to start with.
  const even = (W - (n > 3 ? 26 : 60) * (n - 1)) / n;
  const widths = words.map((s) => Math.max(even, wordW(s) + 2 * CLEAR));
  return { widths, gap: n > 1 ? (W - widths.reduce((a, b) => a + b, 0)) / (n - 1) : 0 };
}

function Flow({ pic, x, label }: { pic: Extract<Pic, { kind: "flow" }>; x: Ctx; label: string | null }): JSX.Element {
  const n = pic.boxes.length;
  const boxes = pic.boxes.map((b) => wordsOf(b, x));
  const arrows = pic.arrows.map((a) => wordsOf(a, x));
  const { widths, gap } = flowBoxes(boxes);
  const left = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0) + i * gap);
  const said = boxes.map((b, i) => (i < arrows.length && arrows[i] ? `${b}, ${arrows[i]},` : b)).join(" ");
  return (
    <svg viewBox={`0 0 ${W} 64`} role="img" aria-label={label ? `${label}: ${said}` : said}>
      {boxes.map((b, i) => {
        const x0 = left[i]!;
        const bw = widths[i]!;
        return (
          <g key={`b${i}`}>
            <rect class={i === 0 || i === n - 1 ? "box" : "box mid"} x={x0 + 1} y={18} width={bw - 2} height={30} rx={3} />
            <text class="boxword" x={x0 + bw / 2} y={37} text-anchor="middle">
              {b}
            </text>
          </g>
        );
      })}
      {arrows.slice(0, n - 1).map((a, i) => {
        const x0 = left[i]! + widths[i]! + 4;
        const x1 = x0 + gap - 8;
        return (
          <g key={`a${i}`}>
            <line class="arrow" x1={x0} y1={33} x2={x1 - 6} y2={33} />
            <path class="arrowhead" d={`M${x1} 33 L${x1 - 7} 28 L${x1 - 7} 38 Z`} />
            {a ? (
              <text class="arrowword" x={(x0 + x1) / 2} y={12} text-anchor="middle">
                {a}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

function Timeline({ pic, x, label }: { pic: Extract<Pic, { kind: "timeline" }>; x: Ctx; label: string | null }): JSX.Element {
  const marks = pic.marks.map((m) => ({ at: numOf(m.at, x), label: wordsOf(m.label, x) }));
  const lo = Math.min(...marks.map((m) => m.at));
  const hi = Math.max(...marks.map((m) => m.at));
  const span = hi - lo || 1;
  const L = 24;
  const Rt = W - 24;
  const at = (v: number) => L + ((v - lo) / span) * (Rt - L);
  const said = marks.map((m) => m.label).join(", then ");
  return (
    <svg viewBox={`0 0 ${W} 72`} role="img" aria-label={label ? `${label}: ${said}` : said}>
      <line class="axis" x1={L} y1={36} x2={Rt} y2={36} />
      {marks.map((m, i) => {
        const cx = at(m.at);
        const up = i % 2 === 0;
        const anchor = cx < 60 ? "start" : cx > W - 60 ? "end" : "middle";
        return (
          <g key={i}>
            <circle class="tick" cx={cx} cy={36} r={4} />
            <text class="tickword" x={cx} y={up ? 22 : 58} text-anchor={anchor}>
              {m.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const TONE: Record<Tone, string> = { plain: "plain", good: "good", bad: "bad", accent: "accent" };

/**
 * A bar's parts in whole percents that add to 100 (largest remainder): each part takes its share rounded down, then the
 * points left over go one each to the parts with the largest remainders, the first of equals first. All parts zero: all 0.
 */
export function barPercents(values: readonly number[]): number[] {
  const v = values.map((x) => (Number.isFinite(x) ? Math.max(0, x) : 0));
  const total = v.reduce((s, x) => s + x, 0);
  if (total <= 0) return v.map(() => 0);
  const exact = v.map((x) => (x / total) * 100);
  const out = exact.map((e) => Math.floor(e + 1e-9));
  let left = 100 - out.reduce((s, x) => s + x, 0);
  const order = exact.map((e, i) => ({ i, r: e - out[i]! })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    out[i] = out[i]! + 1;
    left -= 1;
  }
  return out;
}

function Bar({ pic, x, label }: { pic: Extract<Pic, { kind: "bar" }>; x: Ctx; label: string | null }): JSX.Element {
  const parts = pic.parts.map((p) => ({ label: wordsOf(p.label, x), value: Math.max(0, numOf(p.value, x)), tone: TONE[p.tone ?? "plain"], extra: p.extra === true }));
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  // The whole is the parts that make it up; an extra (kit.ts BarPic) is drawn past it and said as what it adds.
  const whole = parts.filter((p) => !p.extra);
  const sum = whole.reduce((s, p) => s + p.value, 0) || 1;
  const shares = barPercents(whole.map((p) => p.value));
  const share = parts.map((p) => (p.extra ? `+${Math.round((p.value / sum) * 100)}%` : `${shares[whole.indexOf(p)]}%`));
  let left = 0;
  const said = parts.map((p, i) => `${p.label} ${share[i]}`).join(", ");
  return (
    <>
      <svg viewBox={`0 0 ${W} 22`} role="img" aria-label={label ? `${label}: ${said}` : said}>
        {parts.map((p, i) => {
          const w = (p.value / total) * W;
          const r = <rect key={i} class={`part ${p.tone}`} x={left + (i ? 1 : 0)} y={2} width={Math.max(0, w - (i ? 1 : 0))} height={18} />;
          left += w;
          return r;
        })}
      </svg>
      <ul class="barkey">
        {parts.map((p, i) => (
          <li key={i}>
            <i class={`swatch ${p.tone}`} aria-hidden="true" />
            {p.label} <span class="num">{share[i]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Each figure on its own bar, its track the whole (1), with its own percent beside it. */
function Bars({ pic, x, label }: { pic: Extract<Pic, { kind: "bars" }>; x: Ctx; label: string | null }): JSX.Element {
  const rows = pic.rows.map((r) => {
    const value = Math.min(1, Math.max(0, numOf(r.value, x)));
    return { label: wordsOf(r.label, x), value, said: pct(value), tone: TONE[r.tone ?? "plain"] };
  });
  const said = rows.map((r) => `${r.label} ${r.said}`).join(", ");
  return (
    <div class="barrows" role="img" aria-label={label ? `${label}: ${said}` : said}>
      {rows.map((r, i) => (
        <Fragment key={i}>
          <span>{r.label}</span>
          <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
            <rect class="track" x={0} y={0} width={100} height={10} />
            <rect class={`part ${r.tone}`} x={0} y={0} width={r.value * 100} height={10} />
          </svg>
          <span class="num">{r.said}</span>
        </Fragment>
      ))}
    </div>
  );
}

function Worked({ pic, x }: { pic: Extract<Pic, { kind: "worked" }>; x: Ctx }): JSX.Element {
  const row = (r: { label: Words; value: Words; tone?: Tone }, i: number | string, total = false) => (
    <tr key={i} class={total ? "total" : undefined}>
      <th scope="row">{wordsOf(r.label, x)}</th>
      <td class={`num ${TONE[r.tone ?? "plain"]}`}>{wordsOf(r.value, x)}</td>
    </tr>
  );
  return (
    <table class="worked">
      <tbody>
        {pic.rows.map((r, i) => row(r, i))}
        {pic.total ? row(pic.total, "t", true) : null}
      </tbody>
    </table>
  );
}
