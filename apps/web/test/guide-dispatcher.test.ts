import "./seed.js";
import { describe, expect, it } from "vitest";
import type { EconomyConfig } from "@lanes/config";
import { PENDING } from "../src/copy-pending.js";
import { DISPATCHER } from "../src/copy.js";
import { GAME_CONFIG } from "../src/game.js";
import { operationsPages } from "../src/guide/operations.js";
import { off027 } from "./off027.js";

/**
 * The guide's Standing orders table with the dispatcher's limits (ruleset 0.27.0): the empty miles to the form's own top
 * and how far the reach widens them, the empty-run tick as the form draws it with its hint, and the home region; with the
 * limits off, the rows as before.
 */
const orders = (cfg: EconomyConfig): string => operationsPages(cfg).find((p) => p.id === "orders")!.html;
const row = (label: string, text: string): string => `<tr><td>${label}</td><td>${text}</td></tr>`;
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (cfg: EconomyConfig, x: Partial<Limits>): EconomyConfig => ({ ...cfg, dispatcher: { ...cfg.dispatcher, limits: { ...cfg.dispatcher.limits, ...x } } });

const OLD_EMPTY = row("Max empty miles", "How far a truck will run empty to a pickup (up to 150)");
const OLD_MOVE = row("Move idle trucks", "After a set number of idle rounds, sends the truck empty to the nearby hub with the most freight nobody has taken for its trailer");
// Page batch P10, item 5: with the limits on, each row is named by the form's own label for its field.
const EMPTY = `${PENDING.emptyUpToPickup} … mi`;
// Page batch P11, item 9: with the limits on, every row of the table ends with a period.
const MOVE = row(`${DISPATCHER.moveIdle} … ${DISPATCHER.idleRounds}`, "After a set number of idle rounds, sends the truck empty to the nearby hub with the most freight nobody has taken for its trailer.");

describe("the guide's Standing orders at the live config", () => {
  it("the empty miles to the form's cap and the reach, the empty-run tick and its hint, the home region", () => {
    const lim = GAME_CONFIG.dispatcher.limits;
    expect(lim.enabled).toBe(true);
    const html = orders(GAME_CONFIG);
    // The top of the form's field with the limits on is the reach's cap in miles (dispatcherform.ts dhCapLimits): 800 live.
    const cap = lim.reach.capMi!.toLocaleString("en-US");
    expect(cap).toBe("800");
    expect(html).toContain(row(EMPTY, `How far a truck will run empty to a pickup (up to ${cap}). Once a truck has had no load for a day, your dispatcher adds your figure again each day, a little every hour, up to 5 times your figure and never past ${cap} mi. ${PENDING.guideEmptyMiZero}`));
    expect(html).not.toContain("(up to 150)");
    // The run: off unless ticked, the form's own hint at the live cash share and run test, and a driver due home still goes.
    expect(html).toContain(
      row(
        "Run an idle truck empty to a better market after … bidding rounds with no load, up to … mi",
        "This is off unless you turn it on. It only goes where a load pays this truck, never for more than a fifth of your cash, and it tells you first. A truck with no load in reach stays where it is until you move it or its driver heads home.",
      ),
    );
    expect(html).not.toContain(OLD_MOVE);
    expect(html).not.toContain(MOVE);
    expect(html).toContain(row(PENDING.limitsRegionLabel, "Your dispatcher takes only loads that deliver within this many road miles of your home hub. A load that brings the truck closer to home is always fine. Anywhere means it takes loads to any destination."));
    // Plain for a phone: no em dashes.
    expect(html).not.toContain("—");
  });

  // Page batch P12, item 4: with the limits on, the row ends with what 0 does.
  it("each part reads its own switch: the reach off, the run rule off, the estimated miles", () => {
    const noReach = orders(withLimits(GAME_CONFIG, { reach: { ...GAME_CONFIG.dispatcher.limits.reach, enabled: false } }));
    expect(noReach).toContain(row(EMPTY, `How far a truck will run empty to a pickup (up to 800). ${PENDING.guideEmptyMiZero}`));
    const noRun = orders(withLimits(GAME_CONFIG, { repositionPays: false }));
    expect(noRun).toContain(MOVE);
    expect(noRun).toContain(`<td>${PENDING.limitsRegionLabel}</td>`);
    const base = orders(withLimits(GAME_CONFIG, { reach: { enabled: true, perDay: 1, capMult: 2, capMi: null }, emptyRun: { paysShare: 1, cashShare: 0.1, maxMi: 400 } }));
    expect(base).toContain(row(EMPTY, `How far a truck will run empty to a pickup (up to 1,000). Once a truck has had no load for a day, your dispatcher adds your figure again each day, a little every hour, up to twice your figure. ${PENDING.guideEmptyMiZero}`));
    expect(base).toContain("This is off unless you turn it on. It only goes where a load pays this truck even after the run, never for more than a tenth of your cash, and it tells you first.");
    const estimate = orders({ ...GAME_CONFIG, board: { ...GAME_CONFIG.board, roadMilesHuman: false } });
    expect(estimate).toContain("deliver within this many miles of your home hub.");
  });
});

describe("the guide's Standing orders with the limits off", () => {
  it("reads as before", () => {
    const html = orders(off027());
    expect(html).toContain(OLD_EMPTY);
    expect(html).toContain(OLD_MOVE);
    expect(html).not.toContain(PENDING.guideRunOff);
    expect(html).not.toContain(`<td>${PENDING.limitsRegionLabel}</td>`);
    expect(html).not.toContain("looks farther each day");
    // Page batch P9, item 5: nor the reach's new words.
    expect(html).not.toContain("your figure again each day");
  });
});
