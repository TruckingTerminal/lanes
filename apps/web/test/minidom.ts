import { options, render, type ComponentChild } from "preact";

/**
 * The least of a DOM that Preact's render needs, for tests with no browser: elements with attributes, children and
 * listeners, text nodes, and a document that makes them. A screen is rendered whole, function components and hooks
 * included; effects after paint never run (nothing in a test paints), layout effects do. Tests read the tree back with
 * all() and press a control with press().
 */
export class MiniText {
  readonly nodeType = 3;
  parentNode: MiniEl | null = null;
  constructor(public data: string) {}
  get nextSibling(): MiniNode | null {
    return sibling(this, 1);
  }
  get textContent(): string {
    return this.data;
  }
}

type Listener = (this: MiniEl, ev: MiniEvent) => void;
export type MiniEvent = { type: string; target: MiniEl; currentTarget: MiniEl; defaultPrevented: boolean; preventDefault(): void; stopPropagation(): void; button: number; pointerId: number };
export type MiniNode = MiniEl | MiniText;

function sibling(n: MiniNode, d: number): MiniNode | null {
  const p = n.parentNode;
  if (!p) return null;
  return p.childNodes[p.childNodes.indexOf(n) + d] ?? null;
}

export class MiniEl {
  readonly nodeType = 1;
  parentNode: MiniEl | null = null;
  childNodes: MiniNode[] = [];
  readonly attrs = new Map<string, string>();
  readonly listeners = new Map<string, Listener[]>();
  readonly style: Record<string, unknown> & { setProperty(k: string, v: string): void; removeProperty(k: string): void; getPropertyValue(k: string): string };
  open = false;
  /** data-* as a plain bag (a hook marks the page's root with one); not mirrored into the attributes. */
  readonly dataset: Record<string, string> = {};
  constructor(
    public localName: string,
    public namespaceURI: string | null = null,
  ) {
    const st = { cssText: "" } as unknown as MiniEl["style"];
    st.setProperty = (k: string, v: string) => void (st[k] = v);
    st.removeProperty = (k: string) => void delete st[k];
    st.getPropertyValue = (k: string) => String(st[k] ?? "");
    this.style = st;
  }
  get nodeName(): string {
    return this.localName.toUpperCase();
  }
  get tagName(): string {
    return this.nodeName;
  }
  /** The element children, as a list keeps them (the board's late cards read them after a draw). */
  get children(): MiniEl[] {
    return this.childNodes.filter((c): c is MiniEl => c instanceof MiniEl);
  }
  get firstChild(): MiniNode | null {
    return this.childNodes[0] ?? null;
  }
  get nextSibling(): MiniNode | null {
    return sibling(this, 1);
  }
  get textContent(): string {
    return this.childNodes.map((c) => c.textContent).join("");
  }
  insertBefore(n: MiniNode, ref: MiniNode | null): MiniNode {
    if (n.parentNode) n.parentNode.removeChild(n);
    const at = ref ? this.childNodes.indexOf(ref) : -1;
    if (at < 0) this.childNodes.push(n);
    else this.childNodes.splice(at, 0, n);
    n.parentNode = this;
    return n;
  }
  appendChild(n: MiniNode): MiniNode {
    return this.insertBefore(n, null);
  }
  removeChild(n: MiniNode): MiniNode {
    const i = this.childNodes.indexOf(n);
    if (i >= 0) this.childNodes.splice(i, 1);
    n.parentNode = null;
    return n;
  }
  remove(): void {
    this.parentNode?.removeChild(this);
  }
  setAttribute(k: string, v: unknown): void {
    this.attrs.set(k, String(v));
  }
  getAttribute(k: string): string | null {
    return this.attrs.get(k) ?? null;
  }
  hasAttribute(k: string): boolean {
    return this.attrs.has(k);
  }
  removeAttribute(k: string): void {
    this.attrs.delete(k);
  }
  addEventListener(type: string, f: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), f]);
  }
  removeEventListener(type: string, f: Listener): void {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((x) => x !== f),
    );
  }
  getBoundingClientRect(): { left: number; top: number; right: number; bottom: number; width: number; height: number } {
    return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  }
  getClientRects(): unknown[] {
    return [];
  }
  getContext(): unknown {
    return canvasOn && this.localName === "canvas" ? paper() : null;
  }
  toDataURL(): string {
    return "data:,";
  }
  contains(n: MiniNode | null): boolean {
    for (let x: MiniNode | null = n; x; x = x.parentNode) if (x === this) return true;
    return false;
  }
  closest(): null {
    return null;
  }
  querySelector(): null {
    return null;
  }
  querySelectorAll(): MiniEl[] {
    return [];
  }
  scrollTo(): void {}
  scrollIntoView(): void {}
  focus(): void {}
}

// The event handler properties an element has, so Preact names its listeners as it does in a browser ("click", not "Click").
for (const t of ["click", "input", "change", "keydown", "keyup", "toggle", "focus", "blur", "pointerdown", "pointerup", "pointermove", "pointercancel", "scroll", "wheel", "touchstart", "touchmove", "submit", "mousedown", "mouseup"]) {
  (MiniEl.prototype as unknown as Record<string, null>)[`on${t}`] = null;
}

/** Every element under a root, the root first. */
export function all(root: MiniEl): MiniEl[] {
  const out: MiniEl[] = [root];
  for (const c of root.childNodes) if (c instanceof MiniEl) out.push(...all(c));
  return out;
}

/** Runs an element's listeners for one event, as a press of it would (the bubbling is left out). */
export function press(el: MiniEl, type = "click"): void {
  const ev: MiniEvent = {
    type,
    target: el,
    currentTarget: el,
    defaultPrevented: false,
    button: 0,
    pointerId: 1,
    preventDefault() {
      ev.defaultPrevented = true;
    },
    stopPropagation() {},
  };
  for (const f of el.listeners.get(type) ?? []) f.call(el, ev);
}

/** A moment for Preact's queued redraws. */
export const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

const g = globalThis as Record<string, unknown>;

/**
 * Whether a canvas gives a drawing context, one that takes every call and draws nothing: withMiniDom's `canvas`, or
 * paperCanvas() from inside a body; withMiniDom puts it back to none when it ends.
 */
let canvasOn = false;
export const paperCanvas = (on = true): void => void (canvasOn = on);
function paper(): unknown {
  const ctx: Record<string | symbol, unknown> = {};
  return new Proxy(ctx, {
    get: (t, k) => (k in t ? t[k] : () => ({ width: 0, data: new Uint8ClampedArray(4) })),
    set: (t, k, v) => ((t[k] = v), true),
  });
}

/**
 * Puts the document and the window in place, runs `body` with a root to render into, and takes them away after. The
 * window's width, full screen's support and a canvas's drawing context can be set.
 */
export async function withMiniDom<T>(body: (root: MiniEl) => Promise<T> | T, o: { width?: number; fullscreen?: boolean; canvas?: boolean } = {}): Promise<T> {
  const KEYS = ["document", "window", "Image", "requestAnimationFrame", "cancelAnimationFrame", "ResizeObserver", "IntersectionObserver"] as const;
  const saved = Object.fromEntries(KEYS.map((k) => [k, g[k]]));
  const had = Object.fromEntries(KEYS.map((k) => [k, k in g]));
  const raf = options.requestAnimationFrame;
  const root = new MiniEl("div");
  const doc = {
    documentElement: new MiniEl("html"),
    body: new MiniEl("body"),
    activeElement: null,
    fullscreenEnabled: o.fullscreen ?? true,
    fullscreenElement: null,
    createElement: (n: string) => new MiniEl(n),
    createElementNS: (ns: string, n: string) => new MiniEl(n, ns),
    createTextNode: (t: string) => new MiniText(t),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    getElementById: () => null,
  };
  const media = { matches: (o.width ?? 1280) < 900, addEventListener: () => undefined, removeEventListener: () => undefined };
  g.document = doc;
  g.window = { innerWidth: o.width ?? 1280, innerHeight: 800, devicePixelRatio: 1, matchMedia: () => media, addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, scrollY: 0 };
  g.Image = class {
    complete = false;
    naturalWidth = 0;
    src = "";
    addEventListener(): void {}
    removeEventListener(): void {}
  };
  // An effect a redraw flushes may ask for frames or watch sizes: none come.
  g.requestAnimationFrame = () => 0;
  g.cancelAnimationFrame = () => undefined;
  g.ResizeObserver = g.IntersectionObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  // Effects after paint wait for a paint that never comes (a redraw flushes them).
  options.requestAnimationFrame = () => undefined;
  canvasOn = o.canvas ?? false;
  try {
    return await body(root);
  } finally {
    render(null, root as unknown as Element);
    for (const k of KEYS) {
      if (had[k]) g[k] = saved[k];
      else delete g[k];
    }
    options.requestAnimationFrame = raf;
    canvasOn = false;
  }
}

/** Renders a tree into the root. */
export function draw(root: MiniEl, tree: ComponentChild): void {
  render(tree, root as unknown as Element);
}
