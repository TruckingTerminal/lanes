import { ask, fig, go, lesson, right, say, show, truckIs, worked, wrong } from "../../kit.js";

/** A multiplier as the card writes it: ×0.4, ×9. */
const times = (v: number): string => `×${Math.round(v * 100) / 100}`;

/**
 * 4.3: keeping a truck sound. Condition (cfg.wear), breakdowns (cfg.breakdowns), defects (cfg.safety.maintenance; actions.ts
 * fix_defects), rebuilds (cfg.wear.rebuild*, cfg.tractors.maxRebuilds; Fleet.tsx), and where the buttons stand on the card.
 */
export const WEAR_AND_REPAIR = lesson({
  id: "wear-and-repair",
  course: "road",
  title: "Wear and repair",
  aim: "Know what wear costs a truck, and when to fix its defects or rebuild it.",
  minutes: 5,
  wiki: "wear-and-repair",
  steps: [
    say(
      (x) => {
        const k = x.cfg.wear;
        return `Every mile takes a little out of a truck. The game keeps it as one figure, condition. A truck you own falls from 100% to 0% over ${fig.n(k.lifeMiles)} miles since it was built or rebuilt. A worn truck burns more fuel, costs more to keep up and breaks down far more often.`;
      },
      {
        mood: "wave",
        picture: worked(
          [
            { label: "New", value: () => times(1), tone: "good" },
            { label: "Half worn", value: (x) => times(1 + x.cfg.breakdowns.wornMultiplier * 0.25), tone: "plain" },
            { label: "Worn out", value: (x) => times(1 + x.cfg.breakdowns.wornMultiplier), tone: "bad" },
          ],
          undefined,
          "How often a truck breaks down, against a new one",
        ),
      },
    ),
    say((x) => `A truck you lease from the game is the lessor's to keep up: its condition holds at ${fig.pct(x.cfg.wear.npcLeaseCondition)}, and the lessor pays a breakdown's repair. The time lost is still yours.`),
    show("truck.termsFold", "The fold under a truck's card has its Condition, a bar and a figure, and its Odometer, with what's left of the tractor's rebuilds and life. Check it before you compare two trucks' break-evens: a worn one's is higher.", {
      open: go.truck(truckIs.any, "truck.termsFold"),
      notHere: "This would be a truck's details, with its condition and odometer. You have no truck yet: once your company has one, take this step again.",
      mood: "point",
    }),
    say((x) => {
      const b = x.cfg.breakdowns;
      return `A breakdown stops the truck for ${b.delayHours[0]} to ${b.delayHours[1]} hours. On a truck you own, the repair runs ${fig.fd(b.repairFd[0])} to ${fig.fd(b.repairFd[1])} FD, plus someone to come out and do it. If it was loaded, the load waits with it. Its deadline doesn't.`;
    }),
    say((x) => {
      const m = x.cfg.safety.maintenance;
      return `Small faults, like a light out or a worn brake, build up as defects. Each one adds ${fig.pct(m.breakdownPerDefect)} to the odds of a breakdown, and an inspector who finds them can order the truck off the road. Fixing them costs ${fig.fd(m.fixFdPerDefect)} FD a defect before sales tax, with the truck standing at a hub.`;
    }),
    show("truck.fixDefects", "Here's Fix, with the count and the price on the button. The bill comes from cash and the button asks twice. A few hundred FD at a hub beats an out-of-service order on the road.", {
      open: go.to("truck.fixDefects"),
      notHere: "Fix shows on a truck with defects that's standing idle or parked at a hub. None of yours has any now, which is the best news this lesson has. When one does, its card says so.",
    }),
    say((x) => {
      const k = x.cfg.wear;
      const n = x.cfg.assets.tractor.maxRebuilds;
      const many = x.cfg.assets.enabled ? `, and a tractor gets ${n === 1 ? "one" : n}` : "";
      return `A rebuild takes a truck you own back to 100%. It opens once the truck is down to ${fig.pct(k.rebuildMaxCondition)} or less and idle at a hub, and takes ${k.rebuildDays} days in the shop. Its price climbs with the odometer${many}. Too early buys few miles; too late, and it's been breaking down for months.`;
    }),
    show("truck.rebuild", "This is Rebuild, its price on the button. A card asks before anything is spent.", {
      open: go.to("truck.rebuild"),
      notHere: (x) => `Rebuild shows on a truck you own, idle at a hub, worn to ${fig.pct(x.cfg.wear.rebuildMaxCondition)} or less, with a rebuild left. None of yours is there now. A leased truck never needs one: its lessor keeps it up.`,
    }),
    show("truck.moreActions", "On a phone, a truck's other buttons fold behind this ⋯ to keep the card short: Fix and Rebuild live there, with Send to, park and the rest.", {
      open: go.to("truck.moreActions"),
      notHere: "On a phone, a truck's other buttons fold behind a ⋯ on its card. On a laptop they stand in a row on the card itself, so there's no ⋯ to find. On a phone it shows on a truck that's idle, parked or has defects.",
    }),
    ask("Your truck is at a hub with two defects, and nothing has gone wrong yet. What now?", [
      right("Fix them while it stands there.", "Right. It's cheap at a hub, and each defect quietly raises the odds of a breakdown, a crash and an inspector's order."),
      wrong("Leave them until something breaks.", "That's how a cheap fix becomes a tow, a repair bill and a late load. Defects don't wait politely."),
      wrong("Rebuild the truck instead.", "A rebuild restores condition, and it costs far more. Defects are their own small bill: fix them, and save the rebuild for real wear."),
    ]),
    say("Look after a truck in its first hundred thousand miles and it keeps paying in its last. Trucks are honest that way, and much less dramatic than drivers.", { mood: "laugh" }),
  ],
});
