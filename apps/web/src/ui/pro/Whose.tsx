import type { JSX } from "preact";
import { PRO } from "../../copy-pro.js";
import { S } from "../../state.js";
import { proCompany } from "./route.js";

/** First in each of Intel's folds: whose figures they are, where the brokerage is the company in view and they are its carrier's. Nothing with the carrier in view. */
export function Whose(): JSX.Element | null {
  const c = proCompany();
  return c && S.game!.player !== c ? <p class="small">{PRO.figuresOf(c.name)}</p> : null;
}
