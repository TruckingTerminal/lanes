import type { JSX } from "preact";
import { createPortal } from "preact/compat";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { clipType, FilmPainter, recordClip, type Film } from "../replay.js";
import { motion } from "../motion.js";
import { isPhone, setTab } from "../state.js";
import { canSave, pageAddress, PC, SaveFile, waysFor, type Ways } from "./Postcard.js";
import { BackButton } from "./Back.js";
import { help } from "../helplines.js";

/**
 * The replay over the screen (replay.ts paints it): the film plays once, a tap skips to its end, and the end stays as a
 * picture with what can be done with it: watch it again, keep the picture as a postcard, and, where the browser can
 * record a canvas, a clip to save or send. On Calm it plays slower; on Still it opens on the end. No sound.
 */
export const RP = {
  watch: "Watch it",
  see: "See it",
  quiet: "Nothing rolled",
  loads: (n: number, late: number) => `${n === 1 ? "1 load" : `${n.toLocaleString("en-US")} loads`}${late ? ` · ${late} late` : ""}`,
  watchLabel: "Watch the film of it",
  again: "Watch again",
  skip: "Tap to skip",
  picture: "Postcard",
  clip: "Clip",
  making: (p: number) => `Making the clip… ${Math.round(p * 100)}%`,
  clipFailed: "The clip didn't record. The postcard still works.",
  findLoad: "Find a load",
  back: "Back",
  title: "Replay",
};

type Stage = { kind: "play" } | { kind: "end" } | { kind: "pic"; url: string; file: File | Blob; ways: Ways } | { kind: "rec"; share: number } | { kind: "clip"; url: string; file: File | Blob; ways: Ways } | { kind: "failed" };

const still = (): boolean => motion() === "still";

function ReplaySheet({ film, name, onClose }: { film: Film; name: string; onClose: () => void }): JSX.Element {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const closeRef = useRef<HTMLElement>(null);
  const painter = useRef<FilmPainter | null>(null);
  const address = useMemo(() => pageAddress(), []);
  const quiet = !!film.quiet;
  const [stage, setStage] = useState<Stage>({ kind: quiet || still() ? "end" : "play" });
  const [run, setRun] = useState(0);
  const recStop = useRef({ stop: false });
  const canClip = !quiet && clipType() !== null && (canSave() || (isPhone() && typeof navigator.share === "function"));

  // The film: drawn each frame while it plays, then left on its end.
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv || !cv.getContext("2d")) return;
    const p = (painter.current ??= new FilmPainter(cv, film, address, motion() === "calm"));
    if (stage.kind !== "play") {
      p.still();
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = () => {
      const ms = performance.now() - start;
      p.frame(ms);
      if (ms >= p.time.total) return setStage({ kind: "end" });
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [stage.kind === "play", run]);

  useEffect(() => {
    closeRef.current?.querySelector<HTMLElement>(".backbtn")?.focus();
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.stopPropagation();
      onClose();
    };
    addEventListener("keydown", key, true);
    return () => {
      removeEventListener("keydown", key, true);
      recStop.current.stop = true;
    };
  }, []);
  // A picture or a clip made is let go with the sheet, or when another takes its place.
  useEffect(() => {
    const url = stage.kind === "pic" || stage.kind === "clip" ? stage.url : null;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [stage]);

  const picture = () => {
    const cv = document.createElement("canvas");
    new FilmPainter(cv, film, address, false, 3).still();
    cv.toBlob((b) => {
      cv.width = cv.height = 0;
      if (!b) return setStage({ kind: "failed" });
      const file = typeof File === "function" ? new File([b], `${name}.png`, { type: "image/png" }) : b;
      setStage({ kind: "pic", url: URL.createObjectURL(file), file, ways: waysFor(file) });
    }, "image/png");
  };
  const clip = async () => {
    recStop.current = { stop: false };
    setStage({ kind: "rec", share: 0 });
    const blob = await recordClip(film, address, (share) => setStage((s) => (s.kind === "rec" ? { kind: "rec", share } : s)), recStop.current).catch(() => null);
    if (recStop.current.stop) return;
    if (!blob || !blob.size) return setStage({ kind: "failed" });
    const ext = blob.type.includes("mp4") ? "mp4" : "webm";
    const file = typeof File === "function" ? new File([blob], `${name}.${ext}`, { type: blob.type }) : blob;
    const ways = waysFor(file);
    setStage({ kind: "clip", url: URL.createObjectURL(file), file, ways: { ...ways, copy: false } });
  };
  const share = async (file: File | Blob) => {
    if (!(file instanceof File)) return;
    try {
      await navigator.share({ files: [file], title: "LANES" });
    } catch {
      /* closing the share sheet is no failure */
    }
  };
  const copy = async (file: File | Blob) => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": file })]);
    } catch {
      /* the button simply did nothing */
    }
  };
  const keep = (s: { url: string; file: File | Blob; ways: Ways }, kind: "pic" | "clip") => {
    const none = !s.ways.share && !s.ways.save && !s.ways.copy;
    return (
      <>
        {s.ways.share ? (
          <button type="button" class="btn primary" {...help("pc.share")} onClick={() => share(s.file)}>
            {PC.share}
          </button>
        ) : null}
        {s.ways.save ? <SaveFile url={s.url} file={s.file} name={s.file instanceof File ? s.file.name : name} label={kind === "pic" ? PC.save : "Save clip"} /> : null}
        {s.ways.copy ? (
          <button type="button" class="btn" {...help("pc.copy")} onClick={() => copy(s.file)}>
            {PC.copy}
          </button>
        ) : null}
        {none && kind === "pic" ? <p class="small pchold">{isPhone() ? PC.holdPhone : PC.holdMouse}</p> : null}
        <button type="button" class="btn ghost" {...help("rp.back")} onClick={() => setStage({ kind: "end" })}>
          {RP.back}
        </button>
      </>
    );
  };
  const skip = () => {
    if (stage.kind === "play") setStage({ kind: "end" });
  };
  const showCanvas = stage.kind === "play" || stage.kind === "end" || stage.kind === "rec" || stage.kind === "failed";
  return createPortal(
    <div class="pcscrim rpscrim" role="dialog" aria-modal="true" aria-label={film.spec.title} onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <figure class="pcsheet rpsheet" ref={closeRef}>
        {/* Its way back at the top left (ui/Back.tsx); its own Esc closes it too. */}
        <BackButton kind="close" class="pcback" onBack={onClose} />
        <canvas ref={cvRef} class={showCanvas ? "rpfilm" : "rpfilm rphide"} role="img" aria-label={film.spec.title} onClick={skip} />
        {stage.kind === "pic" ? <img class="rpfilm" src={stage.url} alt={film.spec.title} /> : null}
        {stage.kind === "clip" ? <video class="rpfilm" src={stage.url} controls playsInline loop muted /> : null}
        <figcaption class="pcfoot rpfoot">
          {stage.kind === "play" ? (
            <button type="button" class="linkish rpskip" {...help("rp.skip")} onClick={skip}>
              {RP.skip}
            </button>
          ) : null}
          {stage.kind === "end" || stage.kind === "failed" ? (
            <>
              {stage.kind === "failed" ? <p class="small pchold">{RP.clipFailed}</p> : null}
              {quiet ? (
                <button type="button" class="btn primary" {...help("rp.findLoad")} onClick={() => (onClose(), setTab("loads"))}>
                  {RP.findLoad}
                </button>
              ) : null}
              {!quiet && !still() ? (
                <button type="button" class="btn ghost" {...help("rp.again")} onClick={() => (setStage({ kind: "play" }), setRun((r) => r + 1))}>
                  {RP.again}
                </button>
              ) : null}
              <button type="button" class={quiet ? "btn" : "btn primary"} {...help("rp.picture")} onClick={picture}>
                {RP.picture}
              </button>
              {canClip ? (
                <button type="button" class="btn" {...help("rp.clip")} onClick={clip}>
                  {RP.clip}
                </button>
              ) : null}
            </>
          ) : null}
          {stage.kind === "rec" ? (
            <p class="small pchold" aria-live="polite">
              {RP.making(stage.share)}
            </p>
          ) : null}
          {stage.kind === "pic" ? keep(stage, "pic") : null}
          {stage.kind === "clip" ? keep(stage, "clip") : null}
        </figcaption>
      </figure>
    </div>,
    document.body,
  );
}

/** Films that have played by themselves on this page, so one plays once. */
const PLAYED = new Set<string>();

/**
 * The button that opens a film, and the film once pressed. `make` reads the film when pressed (null: nothing to show, and
 * no button); `autoplay` names a film that opens by itself once, unless the Motion setting is Still or nothing moved in it.
 */
export function ReplayButton({ make, name, label = RP.watch, class: extra, autoplay }: { make: () => Film | null; name: string; label?: string; class?: string; autoplay?: string }): JSX.Element | null {
  const [film, setFilm] = useState<Film | null>(null);
  useEffect(() => {
    if (!autoplay || PLAYED.has(autoplay) || still()) return;
    PLAYED.add(autoplay);
    const f = make();
    if (f && !f.quiet) setFilm(f);
  }, [autoplay]);
  return (
    <>
      <button
        type="button"
        class={`btn sm ghost rpbtn ${extra ?? ""}`}
        aria-label={RP.watchLabel}
        {...help("rp.watch")}
        onClick={(ev) => {
          ev.stopPropagation();
          setFilm(make());
        }}
      >
        <span class="rpplay" aria-hidden="true" />
        <span>{label}</span>
      </button>
      {film ? <ReplaySheet film={film} name={name} onClose={() => setFilm(null)} /> : null}
    </>
  );
}

/**
 * A film as a card: its last picture's map, small, with every road on it, the figure it ends on and the button. For
 * the Company screen's week.
 */
export function ReplayTile({ make, name, head, figure, bad }: { make: () => Film | null; name: string; head: string; figure: string; bad?: boolean }): JSX.Element | null {
  const ref = useRef<HTMLCanvasElement>(null);
  const [film, setFilm] = useState<Film | null>(null);
  const preview = useMemo(make, []);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !preview || !cv.getContext("2d")) return;
    // The last picture at its smallest, and only the map out of it.
    const off = document.createElement("canvas");
    const p = new FilmPainter(off, preview, "", false, 1);
    p.still();
    const ctx = cv.getContext("2d")!;
    cv.width = 180;
    cv.height = 158;
    ctx.drawImage(off, 0, 140, 360, 316, 0, 0, 180, 158);
    off.width = off.height = 0;
  }, [preview]);
  if (!preview) return null;
  return (
    <div class="card rptile">
      <button type="button" class="rpthumb" aria-label={RP.watchLabel} {...help("rp.watch")} onClick={() => setFilm(make())}>
        <canvas ref={ref} width={180} height={158} />
        <span class="rpplay big" aria-hidden="true" />
      </button>
      <div class="rptext">
        <span class="label">{head}</span>
        <b class={bad ? "num bad" : "num good"}>{figure}</b>
        <span class="small muted">{preview.quiet ? RP.quiet : RP.loads(preview.loads, preview.late)}</span>
        <button type="button" class="btn sm rpbtn" {...help("rp.watch")} onClick={() => setFilm(make())}>
          <span class="rpplay" aria-hidden="true" />
          <span>{preview.quiet ? RP.see : RP.watch}</span>
        </button>
      </div>
      {film ? <ReplaySheet film={film} name={name} onClose={() => setFilm(null)} /> : null}
    </div>
  );
}
