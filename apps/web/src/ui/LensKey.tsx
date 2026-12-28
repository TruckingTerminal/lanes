import type { JSX } from "preact";
import { TRAILER_NAME } from "../format.js";
import { hubOpen, openMapOn } from "@lanes/engine";
import { CLOSED } from "../copy.js";
import { BAND_COLOR, BAND_WORD, CLOSED_COLOR, hotShown, marketEq, PICK_GOLD, viewPicks, type Band } from "../marketlens.js";
import { S } from "../state.js";

const INK = "#090c17";

/** A band's mark as the lens draws it on the map (marketlens.ts mark): hot a ringed disc, fair a ring, slow a short bar. */
export function BandMark({ band }: { band: Band }): JSX.Element {
  const c = BAND_COLOR[band];
  return (
    <svg class="bandmark" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      {band === "slow" ? (
        <>
          <rect x="2" y="6" width="12" height="5" fill={INK} />
          <rect x="3" y="7" width="10" height="3" fill={c} />
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r={band === "hot" ? 6.2 : 5} fill="none" stroke={INK} stroke-width="3" />
          <circle cx="8" cy="8" r={band === "hot" ? 6.2 : 5} fill="none" stroke={c} stroke-width="1.5" />
          {band === "hot" ? <circle cx="8" cy="8" r="3.2" fill={c} stroke={INK} stroke-width="1" /> : null}
        </>
      )}
    </svg>
  );
}

/** A city the map hasn't opened yet, as the lens draws it (marketlens.ts closedMark): a grey dot. */
export function ClosedMark(): JSX.Element {
  return (
    <svg class="bandmark closedmark" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <circle cx="8" cy="8" r="3.5" fill={CLOSED_COLOR} stroke={INK} stroke-width="1.5" />
    </svg>
  );
}

/** A pick's number as the lens draws it (marketlens.ts badge): ink on gold. */
export function PickNo({ n }: { n: number }): JSX.Element {
  return (
    <b class="pickno" style={{ background: PICK_GOLD }}>
      {n}
    </b>
  );
}

export const LENS_KEY = {
  pays: ": a day's pay",
  hot: (q: number) => `Hot: best ${q}`,
  picks: "Picks",
};

/**
 * The lens's key under the zoom buttons: the trailer it reads and what it measures, the three bands with their marks (hot the
 * best quarter), the cities the map hasn't opened yet while any are closed (freight.openMap), the picks' numbers when they
 * show, and what the arrows say.
 */
export function LensKey(): JSX.Element {
  const eq = marketEq();
  const w = S.game!.w;
  const picks = viewPicks(w, eq).length > 0;
  return (
    <div class="lenskey" role="note" aria-label={`Markets view for ${TRAILER_NAME[eq].toLowerCase()}s`}>
      <span class="lenskeyeq">
        {TRAILER_NAME[eq]}
        <span class="lenskeymore">{LENS_KEY.pays}</span>
      </span>
      {(["hot", "fair", "slow"] as Band[]).map((b) => (
        <span class="lenskeyband" key={b}>
          <BandMark band={b} />
          {b === "hot" ? LENS_KEY.hot(hotShown(w, eq)) : BAND_WORD[b]}
        </span>
      ))}
      {openMapOn(w) && w.net.hubs.some((_, i) => !hubOpen(w, i)) ? (
        <span class="lenskeyband">
          <ClosedMark />
          {CLOSED.shut}
        </span>
      ) : null}
      {picks ? (
        <span class="lenskeyband">
          <PickNo n={1} />
          {LENS_KEY.picks}
        </span>
      ) : null}
      <span class="lenskeyband lenskeymove lenskeymore">
        <i class="up" aria-hidden="true">▲</i>
        <i class="down" aria-hidden="true">▼</i>
        moving
      </span>
    </div>
  );
}
