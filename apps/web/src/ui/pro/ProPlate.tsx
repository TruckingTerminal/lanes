import type { JSX } from "preact";
import { PRO } from "../../copy-pro.js";
import type { ProHow } from "../../pro/gate.js";

/** The small Pro plate: "Pro", or how the company came by it where that matters ("Pro, trial"). Words, never color alone. */
export function ProPlate({ how = "paid" }: { how?: ProHow }): JSX.Element {
  return <span class={`badge pro-plate pro-${how}`}>{PRO.plate[how]}</span>;
}
