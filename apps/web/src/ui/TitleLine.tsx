import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { LOGO_TITLE_H } from "../assets.js";
import { LOGIN } from "../copy.js";
import { TITLE_FRAME_W } from "../title.js";

/**
 * Where the title's logo ends, in CSS pixels from the top of a screen `w` wide at `dpr` device pixels each: the logo is
 * drawn on the title's canvas (App.tsx drawLogo) at the painting's whole-pixel scale, 10 of its pixels down.
 */
export function logoFoot(w: number, dpr: number): number {
  const scale = Math.max(1, Math.ceil(Math.max(320, Math.round(w * dpr)) / TITLE_FRAME_W));
  return (10 * scale + Math.round((LOGO_TITLE_H * scale) / 4)) / dpr;
}

const foot = (): number => logoFoot(window.innerWidth, window.devicePixelRatio || 1);

/** The story in one line, under the logo and over the painting (round story1; the owner's words, copy.ts LOGIN.line). */
export function TitleLine(): JSX.Element {
  const [top, setTop] = useState(foot);
  useEffect(() => {
    const on = () => setTop(foot());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return (
    <p class="titleline" style={{ top: `${top}px` }}>
      {LOGIN.line}
    </p>
  );
}
