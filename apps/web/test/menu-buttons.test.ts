import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ComponentChildren, VNode } from "preact";
import { describe, expect, it } from "vitest";
import { LOGIN } from "../src/copy.js";
import { FRAME_PIECES } from "../src/kitcss.js";
import { continueParts, subParts, TitleMain } from "../src/ui/App.js";
import { markPath, MARKS, PixelMark } from "../src/ui/PixelMark.js";
import { menuRows, MotionChoice } from "../src/ui/TopBar.js";

/**
 * Page batch P33: the menu's buttons. One family of pixel plates drawn in page.html's CSS (no longer cut from the kit), the
 * title's menu (a large main plate, the waiting states, the second actions, the replace question), and the ≡ menu's rows
 * with the Motion choice as one joined control.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");
const page = src("page.html");

/** WCAG contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/** A plate's SVG, decoded from its custom property in page.html. */
function plateSvg(name: string): string {
  const m = new RegExp(`--plate-${name}: url\\("data:image/svg\\+xml,([^"]+)"\\);`).exec(page);
  if (!m) throw new Error(`no --plate-${name}`);
  return decodeURIComponent(m[1]!);
}

/** The colour a plate paints at one cell: the last one-cell-tall run drawn over it (the outline is drawn first). */
function cellColour(svg: string, x: number, y: number): string | null {
  let hit: string | null = null;
  for (const m of svg.matchAll(/<path d='M(\d+) (\d+)h(\d+)v(\d+)h-\d+z' fill='(#[0-9a-f]{6})'\/>/g)) {
    const [rx, ry, rw, rh] = [m[1], m[2], m[3], m[4]].map(Number) as [number, number, number, number];
    if (x >= rx && x < rx + rw && y >= ry && y < ry + rh) hit = m[5]!;
  }
  return hit;
}

/** The face under the label: the nine-slice's middle cell (the title's plates are wider, with a deeper top). */
function face(name: string): string {
  const svg = plateSvg(name);
  const title = name.startsWith("title");
  const colour = cellColour(svg, title ? 4 : 2, title ? 3 : 2);
  if (!colour) throw new Error(`no face on --plate-${name}`);
  return colour;
}

/** A custom property's value in page.html's :root. */
const token = (k: string): string => new RegExp(`${k}: (#[0-9a-f]{6});`).exec(page)![1]!;

/** A VNode's text, its children's strings in order, without rendering. */
function textOf(x: ComponentChildren): string {
  if (x === null || x === undefined || typeof x === "boolean") return "";
  if (typeof x === "string" || typeof x === "number") return String(x);
  if (Array.isArray(x)) return x.map(textOf).join("");
  const v = x as VNode<{ children?: ComponentChildren }>;
  return textOf(v.props?.children);
}
/** Every VNode in a tree, the root first. */
function nodes(x: ComponentChildren): VNode<Record<string, unknown>>[] {
  if (x === null || x === undefined || typeof x !== "object") return [];
  if (Array.isArray(x)) return x.flatMap(nodes);
  const v = x as VNode<Record<string, unknown>>;
  return [v, ...nodes(v.props?.children as ComponentChildren)];
}

describe("the plates come from page.html's CSS, not the kit", () => {
  it("kitcss cuts the frames only; every button plate is an SVG custom property there from the first paint", () => {
    expect(FRAME_PIECES.some((p) => p.startsWith("button-"))).toBe(false);
    expect(page).not.toContain("--button-primary");
    expect(page).not.toMatch(/html\[data-kit\][^{]*\.btn(?!\s*\{ background: transparent; border: 2px)[^{]*\{[^}]*border-image: var\(--button/);
    for (const k of ["primary", "secondary", "danger"]) for (const s of ["", "-hover", "-press"]) for (const sm of ["", "sm-"]) expect(plateSvg(`${sm}${k}${s}`)).toContain("shape-rendering='crispEdges'");
    for (const k of ["off", "offlit", "sm-off", "sm-offlit", "title", "title-hover", "title-press", "title-wait", "panel", "well"]) expect(plateSvg(k)).toContain("<svg");
    // One rule draws every plate, keyed on its kind and size; the box, its border and its padding are the base .btn's.
    expect(page).toContain(".btn:where(:not(.ghost, .tabs .btn)) {");
    expect(page).toContain("border-image: var(--pl) var(--pl-slice) fill / var(--pl-width) / 0 stretch;");
    expect(page).toContain(".btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 30px; padding: 4px 10px; border: 1px solid var(--border);");
    expect(page).toContain(".btn.sm { min-height: 24px; padding: 2px 7px; font-size: 10px; }");
    // Hover only where there is a hover; pressed and disabled swap the plate.
    expect(page).toMatch(/@media \(hover: hover\) \{\n {2}\.btn:where\(:not\(\.ghost, \.tabs \.btn, \[disabled\], \[aria-disabled="true"\]\)\):hover \{ border-image-source: var\(--pl-hover\); \}/);
    expect(page).toContain('.btn:where(:not(.ghost, .tabs .btn, [disabled], [aria-disabled="true"])):active { border-image-source: var(--pl-press); }');
    expect(page).not.toContain(".btn[disabled] { filter: saturate(0.3); opacity: 0.5; }");
    // A visible ring on keyboard focus, clear of the outline.
    expect(page).toContain(".btn:focus-visible { outline: 2px solid #f8b878; outline-offset: 2px; }");
  });

  it("every plate has stepped corners: the outline leaves its four corner cells clear", () => {
    for (const k of ["primary", "sm-secondary", "danger-press", "off"]) {
      const svg = plateSvg(k);
      const h = Number(/viewBox='0 0 5 (\d+)'/.exec(svg)![1]);
      expect(svg).toContain(`<path d='M1 0h3v1h1v${h - 2}h-1v1h-3v-1h-1v-${h - 2}h1z' fill='${token("--plate-ink")}'/>`);
    }
  });
});

describe("the labels' contrast, worked out from the plates' own colours", () => {
  const onLit = token("--plate-on-lit");
  const onDark = token("--plate-on-dark");
  it("dark on teal at least 7:1, cream on plum at least 7:1, cream on brick at least 4.5:1, in every state", () => {
    for (const p of ["primary", "primary-hover", "primary-press", "sm-primary", "sm-primary-hover", "sm-primary-press", "title", "title-hover", "title-press"]) expect(contrast(onLit, face(p)), p).toBeGreaterThanOrEqual(7);
    for (const p of ["secondary", "secondary-hover", "secondary-press", "sm-secondary", "sm-secondary-hover", "sm-secondary-press", "title-wait"]) expect(contrast(onDark, face(p)), p).toBeGreaterThanOrEqual(7);
    for (const p of ["danger", "danger-hover", "danger-press", "sm-danger", "sm-danger-hover", "sm-danger-press"]) expect(contrast(onDark, face(p)), p).toBeGreaterThanOrEqual(4.5);
    // The figures the CSS comment gives.
    expect(contrast(onLit, face("primary"))).toBeCloseTo(10.4, 1);
    expect(contrast(onDark, face("secondary"))).toBeCloseTo(7.9, 1);
    expect(contrast(onDark, face("danger"))).toBeCloseTo(5.9, 1);
  });

  it("disabled at least 3:1, and each kind's rule names its label's colour", () => {
    expect(contrast(token("--plate-off-ink"), face("off"))).toBeGreaterThanOrEqual(3);
    expect(contrast(token("--plate-offlit-ink"), face("offlit"))).toBeGreaterThanOrEqual(3);
    expect(face("sm-off")).toBe(face("off"));
    expect(page).toContain(".btn:where(.primary, .on):where(:not(.ghost, .tabs .btn)) { --pl: var(--plate-primary); --pl-hover: var(--plate-primary-hover); --pl-press: var(--plate-primary-press); color: var(--plate-on-lit);");
    expect(page).toContain(".btn.danger:where(:not(.ghost, .tabs .btn)) { --pl: var(--plate-danger); --pl-hover: var(--plate-danger-hover); --pl-press: var(--plate-danger-press); color: var(--plate-on-dark);");
    // A shut button that says why stays focusable (aria-disabled, ui/bits.tsx Btn) and takes the same plate.
    expect(page).toContain('.btn:is([disabled], [aria-disabled="true"]):where(:not(.ghost, .tabs .btn)) { --pl: var(--plate-off); color: var(--plate-off-ink);');
    expect(page).toContain('.btn:is([disabled], [aria-disabled="true"]):where(.primary, .on):where(:not(.ghost, .tabs .btn)) { --pl: var(--plate-offlit); color: var(--plate-offlit-ink); }');
    expect(page).toContain('.btn.sm:is([disabled], [aria-disabled="true"]):where(:not(.ghost, .tabs .btn)) { --pl: var(--plate-sm-off); }');
    expect(page).toContain('.btn:is([disabled], [aria-disabled="true"]) { opacity: 0.45; cursor: not-allowed; }');
  });

  it("the secondary plate stands clearly lighter than the panels it sits on", () => {
    for (const panel of ["#2c2036", "#241a2c", "#1a1220"]) expect(contrast(face("secondary"), panel)).toBeGreaterThan(1.6);
  });

  it("on the paper the plates keep their own enamel and words (the paper's colour rule for buttons is gone)", () => {
    expect(page).not.toMatch(/:is\(\.delivered, \.monthcard\) \.btn[^{]*\{ color: var\(--paper\); \}/);
    expect(page).toContain(":is(.delivered, .monthcard) .btn:focus-visible { outline-color: var(--ink); }");
  });
});

describe("the title's main plate", () => {
  it("Continue: the word large and the company and the day under it, the accessible name the whole sentence", () => {
    const full = LOGIN.continueTest("Mesa Lantern Freight", "Thu Jan 11");
    const p = continueParts(full);
    expect(p).toEqual({ head: "Continue", sub: "Mesa Lantern Freight · Thu Jan 11" });
    expect(subParts(p.sub)).toEqual({ lead: "Mesa Lantern Freight", tail: " · Thu Jan 11" });
    // A company name with its own " · " keeps it; the day is the line's last part.
    expect(subParts("A · B Haulage · Mon Feb 2")).toEqual({ lead: "A · B Haulage", tail: " · Mon Feb 2" });
    const v = TitleMain({ text: p.head, sub: p.sub, label: full, onClick: () => undefined, helpKey: "title.continue" }) as VNode<Record<string, unknown>>;
    expect(v.type).toBe("button");
    expect(v.props["aria-label"]).toBe(full);
    expect(v.props.class).toBe("btn primary titlemain");
    expect(v.props.disabled).toBeFalsy();
    const all = nodes(v);
    expect(textOf(all.find((n) => n.props.class === "tmhead")!)).toBe("Continue");
    expect(textOf(all.find((n) => n.props.class === "tmsub")!)).toBe("Mesa Lantern Freight · Thu Jan 11");
    expect(all.find((n) => n.type === PixelMark)?.props.name).toBe("go");
    // One line, cut with an ellipsis (the company first), never a second line.
    expect(page).toContain(".titlemain .tmsub { display: flex; min-width: 0; white-space: nowrap;");
    expect(page).toContain(".titlemain .tmlead { min-width: 0; overflow: hidden; text-overflow: ellipsis; }");
    expect(page).toMatch(/\.titleaction \.titlemain \{[^}]*min-height: 72px;[^}]*font: 600 26px\/1\.1 var\(--font-display/);
    expect(page).toMatch(/\.titleaction \.titlemain \{[^}]*width: min\(100%, 420px\);/);
  });

  it("each state is the same plate; the ones that wait are calm (the plum plate with three dots), never the disabled grey", () => {
    const app = src("ui", "App.tsx");
    expect(app).toContain('<TitleMain wait text={LOGIN.connecting} helpKey="title.connecting" />');
    expect(app).toContain('<TitleMain wait text={LOGIN.notOpen} helpKey="title.notOpen" />');
    expect(app).toContain('<TitleMain wait text={LOGIN.update} shut={LOGIN.updateHover(m.theirs, RULESET)} helpKey="title.update" />');
    expect(app).toContain('<TitleMain text={LOGIN.signIn} onClick={H.retry} helpKey="title.signIn" />');
    expect(app).toContain('<TitleMain text={LOGIN.enter} onClick={H.enterWorld} helpKey="title.enter" />');
    expect(app).toContain('<TitleMain text={LOGIN.openWorld} onClick={H.openWorld} helpKey="title.openWorld" />');
    expect(app).toContain('<TitleMain text={LOGIN.newTest} onClick={H.openTest} helpKey="title.newTest" />');
    expect(app).toContain('<p class="starting titlemain wait" role="status">');
    const w = TitleMain({ wait: true, text: LOGIN.connecting, helpKey: "title.connecting" }) as VNode<Record<string, unknown>>;
    expect(w.props.class).toBe("btn primary titlemain wait");
    expect(w.props.disabled).toBe(true);
    expect(nodes(w).find((n) => n.type === PixelMark)?.props.name).toBe("wait");
    expect(page).toContain(".titleaction .titlemain.wait { --pl: var(--plate-title-wait); color: var(--plate-on-dark);");
    // Unreachable: the words large and Retry under them, its name the whole sentence.
    expect(continueParts(LOGIN.unreachable)).toEqual({ head: "Can't reach the world", sub: "Retry" });
    expect(app).toContain('<TitleMain text={p.head} sub={p.sub} label={LOGIN.unreachable} onClick={H.retry} helpKey="title.retry" />');
  });

  it("the second actions sit under it in the plum plate; the replace question is a panel with Replace it in brick and Keep it in plum", () => {
    const app = src("ui", "App.tsx");
    expect(app).toContain('{current ? <Btn onClick={() => setConfirm(true)} help="title.newTestAsk" helpArg={current.name}>{LOGIN.newTest}</Btn> : null}');
    expect(app).toContain('{S.live ? <Btn onClick={H.backToLive} help="title.backToLive">Back to the live world</Btn> : null}');
    expect(app).toContain('<Btn onClick={H.showTestMenu} help="title.testWorld">{LOGIN.testWorld}</Btn>');
    expect(app).toContain('<div class="titlepanel titleask" role="group" aria-label={LOGIN.replaces(current.name)}>');
    expect(app).toContain('<Btn danger onClick={H.openTest} help="title.replace" helpArg={current.name}>{LOGIN.replace}</Btn>');
    expect(app).toContain('<Btn onClick={() => setConfirm(false)} help="title.keep" helpArg={current.name}>{LOGIN.keep}</Btn>');
    expect(page).toContain(".titlepanel { width: min(100%, 460px);");
    // The corner: full screen only, a 40 px plate with the drawn corners.
    expect(app).toContain('<Btn sm class="fsbtn" label={fsActive() ? "Exit full screen" : LOGIN.fullScreen} help={fsActive() ? "title.exitFullScreen" : "title.fullScreen"} onClick={toggleFullscreen}>');
    expect(page).toContain(".titlemenu .fsbtn { width: 40px; min-width: 40px; height: 40px; min-height: 40px; padding: 0; }");
  });
});

describe("the ≡ menu", () => {
  it("the same words in the same order, each row with its drawn icon; 44 px rows", () => {
    expect(menuRows({ fs: true, fsOn: false, backToLive: true }).map((r) => [r.label, r.icon])).toEqual([
      ["Title screen", "title"],
      ["Full screen", "full"],
      ["School", "school"],
      ["Wiki", "wiki"],
      ["Report a bug or an idea", "report"],
      ["Back to the live world", "back"],
    ]);
    expect(menuRows({ fs: true, fsOn: true, backToLive: false }).map((r) => r.label)).toEqual(["Title screen", "Exit full screen", "School", "Wiki", "Report a bug or an idea"]);
    expect(menuRows({ fs: false, fsOn: false, backToLive: false }).map((r) => r.label)).toEqual(["Title screen", "School", "Wiki", "Report a bug or an idea"]);
    // The Motion setting stands between full screen and the report form, as before.
    const bar = src("ui", "TopBar.tsx");
    expect(bar.indexOf('{rows.filter((r) => r.key === "title" || r.key === "fs").map(row)}')).toBeLessThan(bar.indexOf("<MotionSetting />"));
    expect(bar.indexOf("<MotionSetting />")).toBeLessThan(bar.indexOf('{rows.filter((r) => r.key !== "title" && r.key !== "fs").map(row)}'));
    expect(page).toContain(".menudd-list .menurow { display: flex; align-items: center; gap: 12px; min-height: 44px;");
    expect(page).toContain(".menurow:focus-visible { outline: 2px solid #f8b878; outline-offset: -4px; }");
    // The open menu stands over a phone's sheet and tab bar.
    expect(page).toContain(".topbar:has(.menudd[open], .speedlist, .needslist) { z-index: 16; }");
  });

  it("Motion is one joined control of three, the chosen one lit and pressed; a pick passes its choice", () => {
    const picked: string[] = [];
    const v = MotionChoice({ now: "calm", pick: (m) => picked.push(m) }) as VNode<Record<string, unknown>>;
    const buttons = nodes(v).filter((n) => n.type === "button");
    expect(buttons.map((b) => textOf(b))).toEqual(["Full", "Calm", "Still"]);
    expect(buttons.map((b) => b.props.class)).toEqual(["segbtn", "segbtn on", "segbtn"]);
    expect(buttons.map((b) => b.props["aria-pressed"])).toEqual([false, true, false]);
    (buttons[2]!.props.onClick as () => void)();
    expect(picked).toEqual(["still"]);
    expect(nodes(v).find((n) => n.props.class === "seg motionseg")).toBeTruthy();
    expect(page).toContain(".motionset .seg.motionseg { display: flex; gap: 0;");
    expect(page).toContain(".motionseg .segbtn.on { border-image: var(--plate-sm-primary) 4 fill / 4px / 0 stretch; color: var(--plate-on-lit);");
    expect(page).toContain("@media (max-width: 899px) { .motionseg .segbtn { min-height: 40px; } }");
  });

  it("the marks are whole cells, one path each", () => {
    for (const [name, rows] of Object.entries(MARKS)) {
      expect(new Set(rows.map((r) => r.length)).size, name).toBe(1);
      expect(rows.join("")).toMatch(/^[#.]+$/);
    }
    expect(markPath(["#.##"])).toBe("M0 0h1v1h-1zM2 0h2v1h-2z");
  });
});
