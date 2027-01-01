import type { JSX } from "preact";

/**
 * The small pixel marks drawn in code (page batch P33): the title's arrow and its waiting dots, the full-screen corners,
 * and the ≡ menu's row icons. Each is a grid of "#" (ink) and "." (clear), drawn as one SVG path in the text's colour, a
 * whole number of CSS pixels per cell, so it stays crisp at any pixel ratio.
 */
export const MARKS = {
  go: ["....#....", "....##...", "....###..", "########.", "#########", "########.", "....###..", "....##...", "....#...."],
  back: ["....#....", "...##....", "..###....", ".########", "#########", ".########", "..###....", "...##....", "....#...."],
  close: ["##.....##", "###...###", ".###.###.", "..#####..", "...###...", "..#####..", ".###.###.", "###...###", "##.....##"],
  full: ["###...###", "#.......#", "#.......#", ".........", ".........", ".........", "#.......#", "#.......#", "###...###"],
  unfull: ["..#...#..", "..#...#..", "###...###", ".........", ".........", ".........", "###...###", "..#...#..", "..#...#.."],
  title: ["....#....", "...###...", "..#####..", ".#######.", "#########", ".#.....#.", ".#.###.#.", ".#.#.#.#.", ".###.###."],
  motion: [".........", ".........", ".##......", "#..#.....", "#...#...#", ".....#..#", "......##.", ".........", "........."],
  sound: ["....#....", "...##....", "#####..#.", "#####.#.#", "#####.#.#", "#####.#.#", "#####..#.", "...##....", "....#...."],
  radio: ["........#", ".......#.", "......#..", "#########", "#.......#", "#.###.#.#", "#.......#", "#########", "........."],
  report: [".#######.", "#.......#", "#...#...#", "#...#...#", "#...#...#", "#.......#", "#...#...#", ".##.####.", ".#......."],
  wiki: ["##.....##", "#.##.##.#", "#...#...#", "#.#.#.#.#", "#...#...#", "#.#.#.#.#", "#...#...#", "###.#.###", "...###..."],
  // The school (the menu's School row): an open book.
  school: [".........", "##.....##", "#.##.##.#", "#...#...#", "#.#.#.#.#", "#...#...#", "#.#.#.#.#", "#...#...#", ".###.###."],
  // The Pro page (the menu's LANES Pro row): a small chart, three bars rising.
  pro: [".......##", ".......##", ".......##", "....##.##", "....##.##", "....##.##", ".##.##.##", ".##.##.##", ".##.##.##"],
  menu: ["#########", ".........", ".........", "#########", ".........", ".........", "#########"],
  wait: ["##..##..##", "##..##..##"],
} as const;
export type MarkName = keyof typeof MARKS;

/** The grid as one path: each row's runs of ink as rectangles one cell tall. */
export function markPath(rows: readonly string[]): string {
  let d = "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      if (row[x] !== "#") {
        x++;
        continue;
      }
      let w = 0;
      while (row[x + w] === "#") w++;
      d += `M${x} ${y}h${w}v1h-${w}z`;
      x += w;
    }
  });
  return d;
}

/** A mark at `px` CSS pixels a cell; hidden from screen readers (the control around it carries the name). */
export function PixelMark({ name, px = 2, class: extra }: { name: MarkName; px?: number; class?: string }): JSX.Element {
  const rows = MARKS[name];
  const w = rows[0]!.length;
  const h = rows.length;
  return (
    <svg class={extra ? `pxmark ${extra}` : "pxmark"} width={w * px} height={h * px} viewBox={`0 0 ${w} ${h}`} shape-rendering="crispEdges" aria-hidden="true" focusable="false">
      {name === "wait" ? (
        // The waiting dots one by one, so Full can light them in turn (page.html .pxmark.wait).
        [0, 4, 8].map((x) => <path key={x} d={`M${x} 0h2v2h-2z`} fill="currentColor" />)
      ) : (
        <path d={markPath(rows)} fill="currentColor" />
      )}
    </svg>
  );
}
