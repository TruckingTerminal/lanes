import type { JSX } from "preact";
import { createPortal } from "preact/compat";
import { useEffect, useRef, useState } from "preact/hooks";
import { haulSpec, postcardFile, type PostcardSpec } from "../postcard.js";
import { isPhone, ownerOf, S, type PaidCard } from "../state.js";
import { KitIcon } from "./KitIcon.js";

/**
 * A picture to send (postcard.ts draws it): a small button where something worth showing happened, and the picture
 * standing large over the screen with the ways to keep it this browser offers: Send through the phone's share sheet,
 * Save as a file and Copy picture. Where the page's frame refuses all of them, the picture stands alone with one line on
 * how to keep it. Nothing leaves the device unless the player sends it.
 */
export const PC = {
  open: "Postcard",
  openLabel: "Make a postcard of this to send",
  title: "Postcard",
  making: "Painting it…",
  failed: "The picture didn't draw. Close it and try again.",
  share: "Send",
  save: "Save picture",
  copy: "Copy picture",
  copied: "Copied",
  close: "Close",
  holdPhone: "Press and hold the picture to save or send it.",
  holdMouse: "Right-click the picture to save or copy it.",
};

/** Whether the page's frame lets a feature through (the permissions policy), where the browser can say. */
function allows(feature: string): boolean {
  const d = document as Document & { featurePolicy?: { allowsFeature(f: string): boolean }; permissionsPolicy?: { allowsFeature(f: string): boolean } };
  const p = d.permissionsPolicy ?? d.featurePolicy;
  try {
    return p ? p.allowsFeature(feature) : true;
  } catch {
    return true;
  }
}
/** Whether the page runs inside another page's frame, where a download may be refused without a word. */
export function framed(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/** The page's address as somebody types it, its folder with it; none inside another page's frame, whose own address opens nothing. */
export function pageAddress(at: { host: string; pathname: string } = location, inFrame = framed()): string {
  return inFrame ? "" : `${at.host}${at.pathname.replace(/index\.html$/, "").replace(/\/+$/, "")}`;
}

export interface Ways {
  share: boolean;
  save: boolean;
  copy: boolean;
}
/** The ways this browser offers to keep a file: the share sheet on a phone, else a download and the clipboard. */
export function waysFor(file: File | Blob): Ways {
  const phone = isPhone() || (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches);
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  let share = false;
  if (phone && file instanceof File && typeof nav.share === "function" && typeof nav.canShare === "function" && allows("web-share")) {
    try {
      share = nav.canShare({ files: [file] });
    } catch {
      share = false;
    }
  }
  const save = !share && !framed() && "download" in HTMLAnchorElement.prototype;
  const copy = !share && typeof navigator.clipboard?.write === "function" && typeof ClipboardItem === "function" && allows("clipboard-write");
  return { share, save, copy };
}

/** The picture over the screen, drawn when it opens and let go when it closes. */
function PostcardSheet({ make, name, onClose }: { make: () => PostcardSpec | null; name: string; onClose: () => void }): JSX.Element {
  const [pic, setPic] = useState<{ url: string; file: File | Blob; ms: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [ways, setWays] = useState<Ways>({ share: false, save: false, copy: false });
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let live = true;
    let url = "";
    const g = S.game;
    const spec = make();
    const t0 = performance.now();
    if (!g || !spec) {
      setFailed(true);
      return;
    }
    postcardFile(g.w, spec, pageAddress(), name)
      .then((file) => {
        if (!live) return;
        if (!file) return setFailed(true);
        url = URL.createObjectURL(file);
        setWays(waysFor(file));
        setPic({ url, file, ms: Math.round(performance.now() - t0) });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);
  useEffect(() => {
    closeRef.current?.focus();
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.stopPropagation();
      onClose();
    };
    addEventListener("keydown", key, true);
    return () => removeEventListener("keydown", key, true);
  }, []);
  const share = async () => {
    if (!pic || !(pic.file instanceof File)) return;
    try {
      await navigator.share({ files: [pic.file], title: "LANES" });
    } catch (e) {
      // Closing the share sheet is no failure; a refusal takes the button away.
      if ((e as Error)?.name !== "AbortError") setWays((x) => ({ ...x, share: false, save: !framed() && "download" in HTMLAnchorElement.prototype }));
    }
  };
  const copy = async () => {
    if (!pic) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pic.file })]);
      setCopied(true);
    } catch {
      setWays((x) => ({ ...x, copy: false }));
    }
  };
  const none = !ways.share && !ways.save && !ways.copy;
  return createPortal(
    <div class="pcscrim" role="dialog" aria-modal="true" aria-label={PC.title} onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <figure class="pcsheet">
        <button ref={closeRef} type="button" class="pcclose" aria-label={PC.close} onClick={onClose}>
          ✕
        </button>
        {pic ? (
          <img class="pcpic" src={pic.url} alt={PC.title} data-ms={pic.ms} width={1080} height={1350} onError={() => (setPic(null), setFailed(true))} />
        ) : (
          <div class="pcpic pcwait" aria-live="polite">
            <span>{failed ? PC.failed : PC.making}</span>
          </div>
        )}
        {pic ? (
          <figcaption class="pcfoot">
            {ways.share ? (
              <button type="button" class="btn primary" onClick={share}>
                {PC.share}
              </button>
            ) : null}
            {ways.save ? (
              <a class="btn primary" href={pic.url} download={name}>
                {PC.save}
              </a>
            ) : null}
            {ways.copy ? (
              <button type="button" class={ways.save ? "btn" : "btn primary"} onClick={copy}>
                {copied ? PC.copied : PC.copy}
              </button>
            ) : null}
            {none ? <p class="small pchold">{isPhone() ? PC.holdPhone : PC.holdMouse}</p> : null}
          </figcaption>
        ) : null}
      </figure>
    </div>,
    document.body,
  );
}

/**
 * The small Postcard button and, once pressed, the picture. `make` gives the card's figures when it is pressed (null
 * when there is nothing to draw); `name` is the file's name.
 */
export function PostcardButton({ make, name, class: extra }: { make: () => PostcardSpec | null; name: string; class?: string }): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        class={`btn sm ghost pcbtn ${extra ?? ""}`}
        aria-label={PC.openLabel}
        title={PC.openLabel}
        onClick={(ev) => {
          ev.stopPropagation();
          setOpen(true);
        }}
      >
        <KitIcon name="spot-seasons" size={24} />
        <span>{PC.open}</span>
      </button>
      {open ? <PostcardSheet make={make} name={name} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** The pay card's Postcard button: the delivery's lane, its hour, its truck and the card's own Profit. */
export function PayPostcard({ d, profit }: { d: PaidCard; profit: number }): JSX.Element {
  const make = (): PostcardSpec | null => {
    const g = S.game;
    const t = d.truckId !== undefined ? g?.w.trucks[d.truckId - 1] : undefined;
    const c = g ? (t ? ownerOf(t) : g.player) : null;
    return g && c ? haulSpec(g.w, c, d, profit) : null;
  };
  return <PostcardButton make={make} name={`lanes-${d.to.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`} />;
}
