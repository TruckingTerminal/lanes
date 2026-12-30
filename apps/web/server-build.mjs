// The world build (apps/web/src/shared/replica.ts WORLD_BUILD): a content hash of every source module that decides what the
// shared world is when its list of entries is applied: the replay build's (replay-build.mjs) and the files of src/shared.
// The server, its page and its tools name their cuts by it, and none starts from a cut another build wrote.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { replayBuild } from "./replay-build.mjs";

const here = dirname(fileURLToPath(import.meta.url));

export function worldBuild() {
  const dir = join(here, "src", "shared");
  const h = createHash("sha256").update(replayBuild()).update("\0");
  for (const f of readdirSync(dir).sort()) if (f.endsWith(".ts")) h.update(f).update("\0").update(readFileSync(join(dir, f))).update("\0");
  return h.digest("hex").slice(0, 16);
}
