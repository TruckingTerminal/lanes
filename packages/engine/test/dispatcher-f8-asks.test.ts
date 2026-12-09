import { describe, expect, it } from "vitest";
import { withLiveLevers } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  bestRunFor,
  companyAccount,
  createWorld,
  dispatcherWouldBid,
  dispatchLogWithNoBids,
  formCompany,
  nearestPayingLoad,
  payingMoves,
  stepHour,
  whySits,
  type Company,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { seatDriver } from "../src/world.js";

/**
 * The dispatcher's batch F, engine side, part 8 (the producer's test): asking changes nothing. The page asks the bid loop's
 * answer (standingOrders.ts dispatcherWouldBid) and the selectors held to it (truckSits.ts) as often as it draws, so a
 * world that is asked every hour must end exactly where the same world never asked ends: the same trucks, loads, cash,
 * dispatcher's log and the same next draw on every random stream.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const DAY = LIVE.time.gameMinutesPerDay;

const FIRST_RULES = (): StandingOrder[] => [
  { kind: "homeTime", afterDays: 21, restDays: 5 },
  { kind: "bid", maxDeadheadMi: LIVE.dispatcher.limits.defaultEmptyMi ?? 150, price: { mode: "clearsNear", pct: 0 } },
  { kind: "floor", breakEvenPlusPct: 0.05 },
  { kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 150 },
];

function ownerOperator(w: World, hub: string): { c: Company; truck: Truck } {
  const c = formCompany(w, { name: `Player ${hub}`, role: "carrier", homeHubId: hub, strategy: `player:${hub}`, orders: [], freePath: true, human: true });
  c.orders = FIRST_RULES();
  c.firstHandBidDay = 0;
  const truck = w.trucksByCompany.get(c.id)![0]!;
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

function liveWorld(seed: number): { w: World; players: { c: Company; truck: Truck }[] } {
  const w = createWorld({ cfg: LIVE, net, feeds: neutralFeeds, seed });
  populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
  return { w, players: [ownerOperator(w, "DAL"), ownerOperator(w, "MIA")] };
}

/** Where a world stands: its clock, every truck and load, every company's cash, the players' logs, and each stream's next draw. */
function standing(w: World, players: { c: Company }[]): string {
  return JSON.stringify({
    t: w.t,
    round: w.round,
    trucks: w.trucks,
    loads: [...w.loads.values()],
    cash: w.companies.map((c) => w.ledger.balance(companyAccount(c.id))),
    logs: players.map(({ c }) => dispatchLogWithNoBids(w, c.id)),
    next: Object.values(w.rng).map((r) => r.next()),
  });
}

describe("part 8: asking the bid loop's answer changes nothing", () => {
  it(
    "two seeds, 12 days: a world asked every hour (the answer for each truck, and for an idle one whySits, payingMoves, bestRunFor and nearestPayingLoad) ends where the same world never asked ends",
    () => {
      for (const seed of [11, 23]) {
        const asked = liveWorld(seed);
        const quiet = liveWorld(seed);
        const end = asked.w.t + 12 * DAY;
        let answers = 0;
        while (asked.w.t < end) {
          stepHour(asked.w, ruleBotHook);
          stepHour(quiet.w, ruleBotHook);
          for (const { c, truck } of asked.players) {
            const ans = dispatcherWouldBid(asked.w, c, truck);
            expect(ans).not.toBeNull();
            answers += ans!.bids.length + ans!.wont.size;
            if (truck.status !== "idle") continue;
            whySits(asked.w, truck);
            const pays = payingMoves(asked.w, c, truck);
            pays.here();
            pays.best(LIVE.dispatcher.limits.emptyRun.maxMi);
            bestRunFor(asked.w, truck);
            nearestPayingLoad(asked.w, truck);
          }
        }
        expect(answers).toBeGreaterThan(100);
        const a = standing(asked.w, asked.players);
        const q = standing(quiet.w, quiet.players);
        expect(a.length).toBe(q.length);
        expect(a === q).toBe(true);
      }
    },
    600_000,
  );
});
