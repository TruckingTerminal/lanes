import type { EconomyConfig } from "@lanes/config";
import { hubs } from "@lanes/data";
import { mapTrucksSaid } from "../copy.js";
import { localFreightRuns } from "../localfreight.js";
import { allowanceCharge } from "./money.js";
import { type GuidePage, p, pct, ul } from "./util.js";

const S = "The road ahead";

/** The vision in one place: what's live, what each locked tab will be, and how to tell us what you think. */
export function roadmapPages(cfg: EconomyConfig): GuidePage[] {
  const L = cfg.unlockLadder.layers;
  const weeks = (d: number) => `${Math.round((d * cfg.time.realHoursPerGameDayLive) / 24 / 7)} real week${Math.round((d * cfg.time.realHoursPerGameDayLive) / 24 / 7) === 1 ? "" : "s"}`;
  return [
    {
      id: "roadmap",
      section: S,
      title: "What's live, what's next",
      html:
        p(`LANES opens in layers. You get the whole hauling game from day one of the beta. The deeper layers open on published days, and each locked tab tells you what it will be.`) +
        ul([
          `<b>From day one:</b> the freight market, your trucks and trailers, the used lot and loans, docks, weather and terrain, parking, drivers, dispatchers and managers, your yard at home, inspections and insurance, Miles.`,
          `<b>Businesses and facilities</b> open on day ${L.businesses.afterDays} of the beta (${weeks(L.businesses.afterDays)}): shops, fuel stations, truck stops on the interstates, dealerships, warehouses that ship their own freight${cfg.assets.enabled ? ", and more yard space" : ""}.`,
          `<b>Re-brokering</b> opens on day ${L.brokerage.afterDays} (${weeks(L.brokerage.afterDays)}): a license, a bond, and the right to post loads for other carriers.`,
          `<b>The Back Lot</b> comes in a later beta. We'll say what it is when it's ready.`,
          `<b>When the token launches,</b> Miles become the airdrop, which is paid into the game and unlocked by the Logbook's milestones. FD can only leave the game through the bridge, with its timer and${cfg.token.exchange.allowance.enabled ? `, on FD sold beyond your company's allowance, a charge of ${pct(allowanceCharge(cfg))}` : " its tax"}.`,
          // Page batch P84, part 2 (c): freight.openMap opens the closed cities as the open ones fill (engine openMap.ts).
          ...(cfg.freight.openMap?.enabled === true
            ? [
                `<b>The map opens city by city:</b> the world starts with ${cfg.freight.openMap.start.length} cities. Once the open ones average more than ${mapTrucksSaid(cfg, "trucks")} for ${cfg.freight.openMap.windowDays} days, the nearest closed city opens.`,
                `<b>Later:</b> a central server that runs the world, accounts by email, and the Monthly Economic Report.`,
              ]
            : localFreightRuns(cfg)
              ? [
                  `<b>Every city is open:</b> all ${hubs.length} cities on the map post freight from the world's first day, and each city's freight grows with the trucks that work there.`,
                  `<b>Later:</b> a central server that runs the world, accounts by email, and the Monthly Economic Report.`,
                ]
              : [`<b>Later:</b> a central server that runs the world, accounts by email, the Monthly Economic Report, and new territory when the hubs get crowded.`]),
        ]) +
        p(`Nothing here is a promise of money. Miles show where you stand in the beta, and on launch day they help decide your share of the airdrop.`),
    },
    {
      id: "feedback",
      section: S,
      title: "Tell us what you think",
      html:
        p(`"Report a bug or an idea", under ≡ at the top of the screen, sends your note straight to us. It comes with the day, your company, the tab you were on and your last few orders, so you only need to say what happened and what you expected.`) +
        ul([
          `<b>A bug:</b> tell us what you did, what you saw and what you expected. If a truck is involved, give us its number.`,
          `<b>An idea:</b> tell us what you'd want from a locked layer, what feels wrong in the market, or what a dispatcher or a broker would do differently.`,
          `<b>Balance:</b> if rates, costs or waits feel off compared with the real thing, tell us, and give us numbers. We tune the economy on what players do, not on what the simulator guessed.`,
        ]),
    },
  ];
}
