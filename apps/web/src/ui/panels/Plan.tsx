import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { Truck, World } from "@lanes/engine";
import { PLAN } from "../../copy-cockpit.js";
import { cls } from "../../format.js";
import { cityName } from "../../placewords.js";
import { blockLine, gapLine, planMidnights, planX, truckPlan, type PlanRow } from "../../dayplan.js";
import { goLoads } from "../../logic.js";
import { focusTruck } from "../../mapview.js";
import { moving } from "../../motion.js";
import { ownerOf, S, selectTruck, truckNo, useData } from "../../state.js";
import { whenAt } from "../../windowsui.js";
import { Btn } from "../bits.js";
import { HelpNote, HelpQ } from "../HelpDoor.js";
import { help, type HelpKey } from "../../helplines.js";

/**
 * The plan (dayplan.ts): one row per truck across the next three days, now at the left. A block for the load under way and
 * the one booked after it, each with the town it ends in; the nights off and the days at home shaded over them; after the
 * last block the gap, marked Open while a load can fill it. A tap on a block says what it is under the plan; a tap on an
 * open gap opens the board for that truck, which shows the loads from where and when it comes free. `strip`: one truck's
 * row inside its own card, without the truck's number.
 */
export function DayPlan({ trucks, strip }: { trucks: Truck[]; strip?: boolean }): JSX.Element | null {
  useData();
  const w = S.game!.w;
  const [pick, setPick] = useState<string | null>(null);
  if (!trucks.length) return null;
  const rows = trucks.map((t) => truckPlan(w, ownerOf(t), t));
  const days = planMidnights(w);
  const stop = (ev: MouseEvent) => ev.stopPropagation();
  // The line under the plan: the block tapped, else the first gap a load can fill (what to do next).
  const chosen = pickLine(w, rows, pick) ?? firstGap(w, rows);
  return (
    <section class={cls("dplan", strip ? "dplanstrip" : "card")} onClick={stop} aria-label={PLAN.title}>
      {strip ? null : (
        <>
          <div class="ptitle">
            <h3 class="dplantitle">{PLAN.title}</h3>
            <HelpQ id="plan" />
          </div>
          <HelpNote id="plan" />
        </>
      )}
      <div class="dplanrow dplandays" aria-hidden="true">
        {strip ? null : <span class="dplanno" />}
        <span class="dplantrack">
          <span class="dplanday now">{PLAN.now}</span>
          {days.map((m) => {
            const x = planX(w, m);
            // A midnight close after now keeps its line and leaves the word out; one at the plan's end has its word before it.
            return x < 0.11 ? null : (
              <span key={m} class={cls("dplanday", x > 0.9 && "end")} style={{ left: pctOf(x) }}>
                {whenAt(w, m).split(" ")[0]}
              </span>
            );
          })}
        </span>
      </div>
      {rows.map((row, i) => (
        <PlanLine key={row.truckId} w={w} row={row} i={i} strip={!!strip} days={days} pick={pick} setPick={setPick} />
      ))}
      {chosen ? (
        <div class="dplandetail">
          <p class="small">
            {chosen.text}
            {chosen.key ? <span class="muted dplankey">{PLAN.key}</span> : null}
          </p>
          {chosen.button ? (
            <Btn sm primary={chosen.primary} onClick={chosen.button.run} help={chosen.button.help}>
              {chosen.button.label}
            </Btn>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

const pctOf = (x: number): string => `${(x * 100).toFixed(2)}%`;

function PlanLine({ w, row, i, strip, days, pick, setPick }: { w: World; row: PlanRow; i: number; strip: boolean; days: number[]; pick: string | null; setPick: (k: string | null) => void }): JSX.Element {
  const no = truckNo(row.truckId);
  const place = (p: number) => w.net.places[p]!.name;
  const short = (p: number) => cityName(w.net, p); // on the track, one line: a section of a city by its city alone
  const gapX = planX(w, row.free.t);
  const gapKey = `gap:${row.truckId}`;
  const showGap = row.off === null && gapX < 0.97;
  return (
    <div class={cls("dplanrow", row.off && "off")} style={{ "--i": Math.min(i, 9) } as JSX.CSSProperties}>
      {strip ? null : (
        <button type="button" class="dplanno" onClick={() => openTruck(row.truckId)} aria-label={PLAN.truck(no)} {...help("plan.truck", { arg: String(no) })}>
          {no}
        </button>
      )}
      <span class="dplantrack">
        {days.map((m) => (
          <span key={m} class="dplanmid" style={{ left: pctOf(planX(w, m)) }} />
        ))}
        {row.home ? <span class="dplanhome" style={span(w, row.home[0], row.home[1])} title={PLAN.home} /> : null}
        {row.off ? <span class="dplanoffword">{row.off === "parked" ? PLAN.parked : row.off === "listed" ? PLAN.listed : PLAN.noDriver}</span> : null}
        {row.blocks.map((b, j) => {
          const key = `${row.truckId}:${j}`;
          if (planX(w, b.a) >= 1) return null;
          return (
            <button key={key} type="button" class={cls("dplanblk", `k-${b.kind}`, pick === key && "on")} style={{ ...span(w, b.a, b.b), "--j": j } as JSX.CSSProperties} onClick={() => setPick(pick === key ? null : key)} aria-label={blockLine(w, b)} aria-pressed={pick === key} {...help("plan.block")}>
              {b.pickupT !== undefined ? <span class="dplanempty" style={{ width: pctOf(Math.min(1, (b.pickupT - b.a) / Math.max(1, b.b - b.a))) }} /> : null}
              {(b.waits ?? []).map(([x, y], k) => (
                <span key={k} class="dplanwait" style={{ left: pctOf((x - b.a) / Math.max(1, b.b - b.a)), width: pctOf((y - x) / Math.max(1, b.b - b.a)) }} />
              ))}
            </button>
          );
        })}
        {row.rests.map(([a, b], j) => (planX(w, a) < 1 && b > w.t ? <span key={`r${j}`} class="dplanrest" style={span(w, a, b)} /> : null))}
        {row.blocks.map((b, j) =>
          // The name at a block's end stands over the nights off and the waits, on the block's own colour.
          planX(w, b.a) < 1 && fitsName(short(b.place), planX(w, b.b) - planX(w, b.a)) ? (
            <span key={`n${j}`} class={`dplanend k-${b.kind}`} style={{ right: pctOf(1 - planX(w, b.b)) }} aria-hidden="true">
              {short(b.place)}
            </span>
          ) : null,
        )}
        {showGap ? (
          <button
            type="button"
            class={cls("dplangap", row.fillable && "fill", pick === gapKey && "on")}
            style={{ left: pctOf(gapX) }}
            onClick={() => (row.fillable ? loadsFor(row.truckId) : setPick(pick === gapKey ? null : gapKey))}
            aria-label={row.fillable ? PLAN.findLoads(place(row.free.place)) : gapLine(w, row)}
            {...help(row.fillable ? "plan.gapFill" : "plan.gap")}
          >
            <span>{1 - gapX >= 0.3 ? `${PLAN.open} · ${short(row.free.place)}` : PLAN.open}</span>
          </button>
        ) : null}
      </span>
    </div>
  );
}

/** A span's left and width on the track, clipped to the plan. */
function span(w: World, a: number, b: number): JSX.CSSProperties {
  const x = planX(w, a);
  return { left: pctOf(x), width: pctOf(Math.max(0, planX(w, b) - x)) };
}

/** A city's name goes in a block only where it fits whole on the narrowest phone's track (about 250 px). */
const fitsName = (name: string, wide: number): boolean => name.length * 6.5 + 10 <= wide * 250;

type Chosen = { text: string; key?: boolean; button?: { label: string; run: () => void; help: HelpKey }; primary?: boolean };

/** The tapped block's or gap's line, with what it opens. */
function pickLine(w: World, rows: PlanRow[], pick: string | null): Chosen | null {
  if (!pick) return null;
  const many = rows.length > 1;
  if (pick.startsWith("gap:")) {
    const row = rows.find((r) => `gap:${r.truckId}` === pick);
    if (!row) return null;
    return { text: `${many ? `${PLAN.truck(truckNo(row.truckId))} · ` : ""}${gapLine(w, row)}`, ...(many ? { button: { label: PLAN.openTruck, run: () => openTruck(row.truckId), help: "plan.openTruck" } } : {}) };
  }
  const [id, j] = pick.split(":").map(Number);
  const row = rows.find((r) => r.truckId === id);
  const b = row?.blocks[j!];
  if (!row || !b) return null;
  return { text: `${many ? `${PLAN.truck(truckNo(row.truckId))} · ` : ""}${blockLine(w, b)}`, key: true, ...(many ? { button: { label: PLAN.openTruck, run: () => openTruck(row.truckId), help: "plan.openTruck" } } : {}) };
}

/** The first gap a load can fill, soonest first: the plan's next thing to do. */
function firstGap(w: World, rows: PlanRow[]): Chosen | null {
  const row = rows.filter((r) => r.off === null && r.fillable && planX(w, r.free.t) < 0.97).sort((a, b) => a.free.t - b.free.t)[0];
  if (!row) return null;
  const at = w.net.places[row.free.place]!.name;
  const who = rows.length > 1 ? `${PLAN.truck(truckNo(row.truckId))} · ` : "";
  return { text: `${who}${gapLine(w, row)}`, button: { label: PLAN.findLoads(at), run: () => loadsFor(row.truckId), help: "plan.findLoads" }, primary: true };
}

/** The board for a truck, from where and when it comes free (logic.tsx goLoads), opened at its top; the map goes to the truck. */
function loadsFor(id: number): void {
  const t = S.game!.w.trucks[id - 1];
  goLoads(id);
  if (t) focusTruck(t);
  if (typeof requestAnimationFrame === "undefined") return;
  requestAnimationFrame(() => {
    const box = document.querySelector<HTMLElement>(".sheetbody");
    if (box) box.scrollTop = 0;
  });
}

/** A truck's row on the tab: selected, opened, and brought into view; the map follows it. */
export function openTruck(id: number): void {
  const t = S.game!.w.trucks[id - 1];
  selectTruck(id);
  if (t) focusTruck(t);
  if (typeof requestAnimationFrame === "undefined") return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(`[data-need="truck:${id}"]`);
      if (!card) return;
      for (const d of card.querySelectorAll<HTMLDetailsElement>("details.cockrowfold")) d.open = true;
      card.scrollIntoView({ block: "start", behavior: moving() ? "smooth" : "auto" });
    }),
  );
}
