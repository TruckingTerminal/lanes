import type { JSX } from "preact";
import { layerOpen, managersOf } from "@lanes/engine";
import { CAPS } from "../copy.js";
import { help } from "../helplines.js";
import { fleetCaps } from "../figures.js";
import { layerDay } from "../tabs.js";
import { filing } from "../saleview.js";
import { me, S, useData } from "../state.js";

/**
 * What limits the fleet, in one line (the director's R19; the writer's caps.line): the cap that binds first, then what
 * would change it ("Yards open Jan 29.", "Past 7 trucks you need an operations manager.", "The company limit is 30.").
 * With the company fees on, a company that hasn't filed its authority runs no more than the fees' own limit: the line
 * gives that one first and what filing lifts it to, both from the answer the filing sheet reads (saleview.ts filing). Amber
 * when the fleet is at it. On the Truck tab, the Dealer, Company and Staking.
 */
export function CapsLine(): JSX.Element | null {
  useData();
  const g = S.game;
  if (!g?.player) return null;
  const w = g.w;
  const c = me();
  const k = fleetCaps(w, c);
  const others = [
    ...(k.binding.kind === "yard" && w.cfg.unlockLadder.enabled && !layerOpen(w, "businesses") ? [CAPS.yardsOpen(layerDay(w, "businesses"))] : []),
    // Every cap above the binding one, nearest first: the next a growing fleet meets (staking only while its tiers run).
    ...k.others
      .filter((o) => o.n > k.cap)
      .sort((a, b) => a.n - b.n)
      .map((o) => (o.kind === "stake" ? CAPS.stake(o.n) : o.kind === "managers" ? (managersOf(w, c.id, "opsManager").length ? CAPS.managers(o.n) : CAPS.managersNone(o.n)) : o.kind === "company" ? CAPS.company(o.n) : "")),
  ]
    .filter(Boolean)
    .join(" ");
  const unfiled = filing(w, c);
  const lifted = unfiled?.truckCap ?? k.cap;
  const cap = unfiled && !unfiled.carrierFiles ? Math.min(unfiled.truckLimit, lifted) : k.cap;
  const binding = CAPS.binding[k.binding.kind](k.binding.n);
  return <p class={k.running >= cap ? "small warn capsline" : "muted small capsline"} {...help("caps.line")}>{cap < lifted ? CAPS.unfiled(cap, lifted, binding, others) : CAPS.line(k.cap, binding, others)}</p>;
}
