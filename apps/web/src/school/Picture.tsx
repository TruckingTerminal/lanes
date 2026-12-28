import type { JSX } from "preact";
import type { Ctx, Picture as Pic, Tone, Words } from "./kit.js";

/**
 * A lesson's picture (kit.ts flow, timeline, bar, worked), drawn as inline SVG or a small table in the game's palette:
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
      {pic.kind === "flow" ? <Flow pic={pic} x={x} label={caption} /> : pic.kind === "timeline" ? <Timeline pic={pic} x={x} label={caption} /> : pic.kind === "bar" ? <Bar pic={pic} x={x} label={caption} /> : <Worked pic={pic} x={x} />}
      {caption ? <figcaption class="label">{caption}</figcaption> : null}
    </figure>
  );
}

function Flow({ pic, x, label }: { pic: Extract<Pic, { kind: "flow" }>; x: Ctx; label: string | null }): JSX.Element {
  const n = Math.max(1, pic.boxes.length);
  // Four boxes give up some of the arrows' room, so a word of nine letters stands clear of its box.
  const gap = n > 3 ? 26 : 60;
  const bw = (W - gap * (n - 1)) / n;
  const boxes = pic.boxes.map((b) => wordsOf(b, x));
  const arrows = pic.arrows.map((a) => wordsOf(a, x));
  const said = boxes.map((b, i) => (i < arrows.length && arrows[i] ? `${b}, ${arrows[i]},` : b)).join(" ");
  return (
    <svg viewBox={`0 0 ${W} 64`} role="img" aria-label={label ? `${label}: ${said}` : said}>
      {boxes.map((b, i) => {
        const x0 = i * (bw + gap);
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
        const x0 = (i + 1) * bw + i * gap + 4;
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
