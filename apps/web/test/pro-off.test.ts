import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GAME_CONFIG } from "../src/game.js";
import { S } from "../src/state.js";
import { ProDoor } from "../src/ui/pro/ProPage.js";
import { ProPage } from "../src/ui/pro/ProPage.js";
import { openPro, proPageOpen } from "../src/ui/pro/route.js";
import { LockedRow } from "../src/ui/pro/LockedRow.js";
import { Menu } from "../src/ui/TopBar.js";
import { browserBits, drawScreen, isPro, proWorld, putAway, SCREENS, setSwitch, stand, type FeesWorld } from "./pro-world.js";
import { all, draw, withMiniDom } from "./minidom.js";

/**
 * With LANES Pro off (token.pro.enabled false, as it is on the page today), nothing of it is drawn on any main screen: no
 * element has a class, an id or a help line of Pro's, no text has the word "Pro", and each screen's markup is, to the
 * character, what the same screen draws with Pro on once Pro's own marked elements are taken out of it. Every screen is
 * drawn at a laptop's width and a phone's. What this can't see: something drawn both with the switch on and with it off that
 * carries none of Pro's marks and doesn't say "Pro". For that, the same drawings are compared with the ones main's files
 * make, by hand, when a round of Pro is reviewed.
 */
let x: FeesWorld;
const was = { game: S.game, tab: S.tab };
beforeAll(() => {
  browserBits();
  x = proWorld(6_262);
  x.c.firstHandBidDay = 0;
  x.c.delivered = 1;
}, 240_000);
afterAll(() => {
  putAway();
  Object.assign(S, was);
});

const PRO_TAG = /(?:class|id|data-help|data-screen)="(?:[^"]* )?pro(?:[-." ])/;

describe("Pro off: nothing of it on any main screen", () => {
  it("is off in the page's own rules", () => {
    expect(GAME_CONFIG.token.pro.enabled).toBe(false);
  });

  for (const width of [1280, 375])
    for (const name of Object.keys(SCREENS)) {
      it(`${name}, ${width} px`, async () => {
        for (const s of ["trial", "lapsed"] as const) {
          stand(x, s);
          // Drawn once first, so anything a screen says on its first visit alone is said before the two are compared.
          setSwitch(x.w, false);
          await drawScreen(name, { width });
          const off = await drawScreen(name, { width });
          expect(off.html.length).toBeGreaterThan(50);
          expect(off.html).not.toMatch(PRO_TAG);
          expect(off.text).not.toMatch(/\bPro\b/);
          setSwitch(x.w, true);
          const on = await drawScreen(name, { width, strip: true });
          expect(on.html).toBe(off.html);
        }
      });
    }

  it("the doors: one in the menu and one on More with Pro on, and none with it off", async () => {
    const doors = async () => [(await drawScreen("topbar")).html, (await drawScreen("more")).html].map((m) => m.split('data-help="pro.door"').length - 1);
    setSwitch(x.w, true);
    expect(await doors()).toEqual([1, 1]);
    setSwitch(x.w, false);
    expect(await doors()).toEqual([0, 0]);
  });

  it("the Pro page can't be opened, and its own pieces draw nothing", async () => {
    setSwitch(x.w, false);
    S.tab = "fleet";
    openPro();
    expect([S.tab, proPageOpen()]).toEqual(["fleet", false]);
    await withMiniDom((root) => {
      draw(root, h("div", null, h(ProDoor, null), h(LockedRow, { k: "a", line: "A line." })));
      expect(root.textContent).toBe("");
      draw(root, h(Menu, null));
      expect(all(root).filter(isPro)).toEqual([]);
      draw(root, h(ProPage, null));
      expect(all(root).filter(isPro)).toEqual([]);
    });
  });
});
