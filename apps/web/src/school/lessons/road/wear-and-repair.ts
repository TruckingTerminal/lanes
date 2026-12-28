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
  aim: "Know what wear costs you, and when to fix a truck's defects or rebuild it.",
  minutes: 5,
  wiki: "wear-and-repair",
  steps: [
    say(
      (x) => {
        const k = x.cfg.wear;
        return `Every mile takes a little out of a truck. The game tracks that as one number, its condition. A truck you own goes from 100% to 0% over ${fig.n(k.lifeMiles)} miles from the day it was built or rebuilt. A worn truck burns more fuel, costs more to keep up and breaks down far more often.`;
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
          "How often a truck breaks down, compared to a new one",
        ),
      },
    ),
    say((x) => `If you lease a truck from the game, the lessor keeps it up. Its condition stays at ${fig.pct(x.cfg.wear.npcLeaseCondition)}, and the lessor pays for the repair when it breaks down. You still lose the time.`),
    show("truck.termsFold", "The section under a truck's card shows its Condition, as a bar and a number, and its Odometer, with what's left of the tractor's rebuilds and life. Check it before you compare two trucks' break-evens, because a worn truck's is higher.", {
      open: go.truck(truckIs.any, "truck.termsFold"),
      notHere: "This would be a truck's details, with its condition and odometer. You don't have a truck yet. Once your company has one, take this step again.",
      mood: "point",
    }),
    say((x) => {
      const b = x.cfg.breakdowns;
      return `A breakdown stops the truck for ${b.delayHours[0]} to ${b.delayHours[1]} hours. On a truck you own, the repair costs ${fig.fd(b.repairFd[0])} to ${fig.fd(b.repairFd[1])} FD, plus the cost of getting someone out there to do it. If the truck is loaded, the load waits with it. Its deadline doesn't.`;
    }),
    say((x) => {
      const m = x.cfg.safety.maintenance;
      return `Small faults, like a burned-out light or a worn brake, build up as defects. Each one adds ${fig.pct(m.breakdownPerDefect)} to the odds of a breakdown, and an inspector who finds them can order the truck off the road. Fixing them costs ${fig.fd(m.fixFdPerDefect)} FD per defect before sales tax, and the truck has to be at a hub.`;
    }),
    show("truck.fixDefects", "Here's Fix, with the number of defects and the price on the button. You pay from your cash, and the button asks twice. A few hundred FD at a hub beats getting ordered off the road.", {
      open: go.to("truck.fixDefects"),
      notHere: "Fix shows on a truck with defects when it's idle or parked at a hub. None of yours has any right now, which is the best news in this lesson. When one does, its card says so.",
    }),
    say((x) => {
      const k = x.cfg.wear;
      const n = x.cfg.assets.tractor.maxRebuilds;
      const many = x.cfg.assets.enabled ? `, and a tractor only gets ${n === 1 ? "one" : n}` : "";
      return `A rebuild brings a truck you own back to 100%. The truck has to be idle at a hub and down to ${fig.pct(k.rebuildMaxCondition)} or less, and it takes ${k.rebuildDays} days. The price climbs with the odometer${many}. Too early, and you gain few miles. Too late, and it's been breaking down for months.`;
    }),
    show("truck.rebuild", "This is Rebuild, with its price on the button. A card asks you to confirm before you spend anything.", {
      open: go.to("truck.rebuild"),
      notHere: (x) => `Rebuild shows on a truck you own when it's idle at a hub, worn down to ${fig.pct(x.cfg.wear.rebuildMaxCondition)} or less, and has a rebuild left. None of yours is there right now. A leased truck never needs one, because its lessor keeps it up.`,
    }),
    show("truck.moreActions", "On a phone, a truck's other buttons are tucked behind this ⋯ to keep the card short. That's where you'll find Fix and Rebuild, along with Send to, park and the rest.", {
      open: go.to("truck.moreActions"),
      notHere: "On a phone, a truck's other buttons are tucked behind a ⋯ on its card. On a laptop they're in a row on the card itself, so there's no ⋯ to find. On a phone, it shows on a truck that's idle, parked or has defects.",
    }),
    ask("Your truck is at a hub with two defects, and nothing has gone wrong yet. What now?", [
      right("Fix them while the truck is there.", "Right. It's cheap at a hub, and each defect quietly raises the odds of a breakdown, a crash and an inspector ordering the truck off the road."),
      wrong("Leave them until something breaks.", "That's how a cheap fix becomes a tow, a repair bill and a late load. Defects don't wait politely."),
      wrong("Rebuild the truck instead.", "A rebuild restores condition, and it costs far more. Defects are a separate, smaller bill. Fix them now, and save the rebuild for real wear."),
    ]),
    say("Take care of a truck in its first hundred thousand miles and it keeps paying you in its last. Trucks are honest that way, and much less dramatic than drivers.", { mood: "laugh" }),
  ],
});
