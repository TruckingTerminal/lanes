import * as nodeModule from "node:module";
import { worldBuild } from "../../web/server-build.mjs";

/**
 * What the program needs before the rest of it loads; each of its programs imports this file first. A build that made one file
 * of it has done all of this already. Run from its source, the world build (web/src/shared/replica.ts WORLD_BUILD) is worked
 * out here, and a picture, which the page's records reach and a bundler turns into an address, loads as an empty one.
 */

declare const __LANES_WORLD__: string | undefined;

type LoadHook = (url: string, context: unknown, next: (url: string, context: unknown) => unknown) => unknown;
const { registerHooks } = nodeModule as unknown as { registerHooks(h: { load: LoadHook }): void };

if (typeof __LANES_WORLD__ === "undefined") {
  registerHooks({ load: (url, context, next) => (url.endsWith(".png") ? { format: "module", source: "export default '';", shortCircuit: true } : next(url, context)) });
  (globalThis as { __LANES_WORLD__?: string }).__LANES_WORLD__ = worldBuild();
}
