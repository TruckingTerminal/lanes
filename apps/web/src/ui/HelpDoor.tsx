import type { JSX } from "preact";
import { SCREEN_HELP } from "../helptopics.js";
import { S, setTab } from "../state.js";
import { firstLoadLocked } from "../tutorial.js";
import { help } from "../helplines.js";

/**
 * The small "?" beside a screen's title (ui/bits.tsx Panel): it opens the screen's topic in Help, or its page of the
 * guide, from one map (helptopics.ts SCREEN_HELP), so no screen's own file changes. None before the first load is
 * booked (the first load's lock keeps Help shut till then), on Help itself, or on a screen the map doesn't name.
 */
export function HelpQ(): JSX.Element | null {
  const g = S.game;
  const c = g?.player;
  const to = SCREEN_HELP[S.tab];
  if (!g || !c || !to || firstLoadLocked(g.w, c)) return null;
  return (
    <button
      type="button"
      class="helpq"
      aria-label="Help with this screen"
      {...help("helpq")}
      onClick={() => {
        S.guidePage = to;
        setTab("guide");
      }}
    >
      ?
    </button>
  );
}
