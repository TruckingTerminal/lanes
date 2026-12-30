import "../src/boot.js";
import { setTimeout as nap } from "node:timers/promises";
import { Browser, Page } from "./pages.js";

/**
 * Pages that ask a server for its world from its first moment on, in a program of their own, so that they are of the same
 * build as the start command (start.test.ts): one for each cookie. The first answer to a page's start is slow: the world is
 * open by the time the page reads it, and opens its stream. Prints ASKING once every page has asked and found nobody there,
 * and goes on asking: the server is started then. At the end it prints, for each page, the state that answer named, how long
 * after the world opened the page was in it (ms), and what it says is wrong then.
 */
const { BASE, COOKIES } = process.env as { BASE: string; COOKIES: string };

const health = async (): Promise<string> => ((await (await fetch(`${BASE}/health`)).json()) as { state: string }).state;

/** The pages that have asked at least once. */
let asking = 0;
const cookies = COOKIES.split(" ");
const pages = cookies.map(async (cookie) => {
  const b = new Browser(BASE);
  b.cookie = cookie;
  let tried = false;
  let first: { state: string; openMs: number } | null = null;
  const slow: typeof fetch = async (url, init) => {
    const r = await b.fetch(url, init);
    if (first || !String(url).endsWith("/api/start") || r.status !== 200) return r;
    const { state } = (await r.clone().json()) as { state: string };
    while ((await health()) !== "open") await nap(5);
    first = { state, openMs: performance.now() };
    return r;
  };
  for (;;) {
    try {
      const page = await Page.open(b, { cuts: null, link: { fetch: slow } });
      const { state, openMs } = first!;
      return { state, ms: Math.round(performance.now() - openMs), trouble: page.world.trouble };
    } catch (err) {
      if ((err as Error).name !== "LinkError") throw err;
      if (!tried) {
        tried = true;
        if (++asking === cookies.length) console.log("ASKING");
      }
      await nap(3); // the port isn't there yet
    }
  }
});
console.log(`PAGES ${JSON.stringify(await Promise.all(pages))}`);
process.exit(0);
