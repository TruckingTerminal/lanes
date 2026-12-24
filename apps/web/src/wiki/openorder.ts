import type { EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, type Network } from "@lanes/data";

/**
 * The order the map opens its closed cities in (freight.openMap), for the wiki's G7. The engine's rule (openMap.ts
 * dailyOpenMap) opens, each time, the closed hub with the fewest road miles to any open hub; ties go to the larger hub
 * weight, then the earlier hub. It reads only the network's road miles, the hubs' weights and the config's `start` hubs,
 * never anything a world does, so every world opens its cities in this one order; only the days differ. The road miles
 * are the network's own (data lanes.ts buildNetwork, as the page's newWorld builds it). apps/web/test/w92-wiki.test.ts
 * holds this order to the engine's own daily step.
 */

/** One opening: the hub, the open hub nearest it by road when it opens, and the road miles between them. */
export interface Opening {
  id: string;
  name: string;
  starter: boolean;
  /** The open city nearest it by road at its opening (ties: the earlier hub). */
  from: string;
  miles: number;
}

const nets = new Map<string, Network>();
/** The network's road miles depend on the routing rules and the circuity alone; built once for each. */
function mapNet(cfg: EconomyConfig): Network {
  const key = JSON.stringify([cfg.roads.routing, cfg.map.circuity]);
  let net = nets.get(key);
  if (!net) nets.set(key, (net = buildNetwork(hubs, cfg)));
  return net;
}

/** Every closed hub, in the order the map opens them, from the config's `start` hubs. */
export function openingOrder(cfg: EconomyConfig): Opening[] {
  const net = mapNet(cfg);
  const H = net.hubs.length;
  const open = net.hubs.map((h) => cfg.freight.openMap.start.includes(h.id));
  const out: Opening[] = [];
  for (;;) {
    let best = -1;
    let bestMi = Infinity;
    let from = -1;
    for (let i = 0; i < H; i++) {
      if (open[i]) continue;
      let m = Infinity;
      let near = -1;
      for (let j = 0; j < H; j++) {
        if (open[j] && net.miles[i * H + j]! < m) {
          m = net.miles[i * H + j]!;
          near = j;
        }
      }
      if (m < bestMi || (m === bestMi && best >= 0 && net.hubs[i]!.weight > net.hubs[best]!.weight)) {
        best = i;
        bestMi = m;
        from = near;
      }
    }
    if (best < 0 || from < 0) break;
    open[best] = true;
    const h = net.hubs[best]!;
    out.push({ id: h.id, name: h.name, starter: h.isStarter, from: net.hubs[from]!.name, miles: bestMi });
  }
  return out;
}
