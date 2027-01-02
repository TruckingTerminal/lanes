import type { JSX } from "preact";
import { EQUIPMENT, type Company } from "@lanes/engine";
import { PRO } from "../../copy-pro.js";
import { TRAILER_NAME } from "../../format.js";
import { loadsLostTo, recordReach, SPANS } from "../../pro/readers.js";
import { recorderOf } from "../../pro/recorder.js";
import { S } from "../../state.js";
import { Fig } from "../Explain.js";
import { ProFold } from "./ProFold.js";
import { Reach } from "./Reach.js";
import { LIST_PAGE } from "./Spans.js";
import { proCompany } from "./route.js";
import { Whose } from "./Whose.js";

/** "Loads you lost to them", at the foot of another carrier's page in Intel: the loads it won over the company's bids, by lane. Never its cash, and never a bid of its that lost. */
export function RivalPro({ c }: { c: Company }): JSX.Element {
  return (
    <ProFold
      k="rivals"
      title={PRO.rivalTitle}
      locked={PRO.lockedRivals}
      body={() => (
        <>
          <Whose />
          <Lost c={c} />
        </>
      )}
    />
  );
}

const perMile = (x: number): string => `${x.toFixed(2)}/mi`;

function Lost({ c }: { c: Company }): JSX.Element {
  const w = S.game!.w;
  const me = proCompany()!;
  const rec = recorderOf(w);
  const own = rec?.own.get(me.id);
  if (!rec || !own || !own.bids.some((d) => d.v.length)) return <p class="small muted">{PRO.bidsNone}</p>;
  const minutesPerDay = w.cfg.time.gameMinutesPerDay;
  const today = Math.floor(w.t / minutesPerDay);
  const longest = Math.max(...SPANS);
  const reach = recordReach(rec, today, longest, minutesPerDay, me.createdDay);
  const x = loadsLostTo(own, me.id, c.id);
  const city = (i: number): string => w.net.hubs[i]!.name;
  return (
    <>
      <p class="small">{x.loads ? PRO.lostAll(c.name, x.loads) : PRO.lostNone(c.name)}</p>
      {x.lanes.length ? (
        <>
          {x.lanes.length > LIST_PAGE ? <h4 class="label">{PRO.lostMost(LIST_PAGE)}</h4> : null}
          <table class="mini pro-figs pro-lanes">
            <tbody>
              {x.lanes.slice(0, LIST_PAGE).map((l) => {
                const eq = EQUIPMENT[l.eq];
                const lane = (l.o < 0 || l.d < 0 ? PRO.laneUnknown : PRO.lane(city(l.o), city(l.d))) + (eq ? ` · ${TRAILER_NAME[eq].toLowerCase()}` : "");
                return (
                  <tr key={lane}>
                    <td>{lane}</td>
                    <td data-label={PRO.colWon}>
                      <Fig k="pro.lostLoads" label={`${PRO.colWon} · ${lane}`} helpKey="pro.lostLoads">
                        <span class="num">{PRO.lostLoads(l.loads)}</span>
                      </Fig>
                    </td>
                    <td data-label={PRO.colTheirs}>
                      <Fig k="pro.lostRate" label={`${PRO.colTheirs} · ${lane}`} helpKey="pro.lostRate">
                        <span class="num">{perMile(l.theirs)}</span>
                      </Fig>
                    </td>
                    <td data-label={PRO.colYours}>
                      <Fig k="pro.lostBid" label={`${PRO.colYours} · ${lane}`} helpKey="pro.lostBid">
                        <span class="num">{perMile(l.yours)}</span>
                      </Fig>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      ) : null}
      {x.busy ? <p class="small muted">{PRO.lostBusyLoads(x.busy)}</p> : null}
      <p class="small muted">
        {PRO.lostKept} {PRO.lostWhere}
      </p>
      {/* On its first day a company has bids here and no day closed yet. */}
      {reach.days > 0 ? <Reach r={reach} span={longest} /> : null}
    </>
  );
}
