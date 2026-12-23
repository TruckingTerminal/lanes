import type { Action } from "@lanes/engine";

/**
 * Why the fees shut a press giving an order of a kind now, for the company in view or `as` (FeeNotice.tsx sets it: the
 * engine's feeOrderRefusal in the page's words); null while they don't. The default shuts nothing. A module of its own,
 * with no imports to wait on, so the hook is there whatever order the page's modules load in.
 */
let feeShutHook: (type: Action["type"], as?: "carrier" | "brokerage") => string | null = () => null;
export function setFeeShutHook(f: typeof feeShutHook): void {
  feeShutHook = f;
}
/** The fees' reason a press giving `type` is shut now, or null (the same answer a Btn with `act` reads). */
export function feeShutFor(type: Action["type"], as?: "carrier" | "brokerage"): string | null {
  return feeShutHook(type, as);
}
