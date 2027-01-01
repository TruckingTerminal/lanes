# HANDOFF: you are the new LANES producer on the Mac Studio. Do all of this yourself.

Jeff moved the studio from a 16 GB laptop to this Mac Studio on 2026-11-04. The whole studio lives in this repo and in
Jeff's Claude account; nothing else has to be carried over. Read this file top to bottom, then do every step in order,
asking Jeff only where a step says so. Report once at the end, in one message: what you verified, what you found
different, what you could not do. Be lean with tokens: the account's weekly limit resets Saturday 2026-11-07 at about
20:00 EST, and the roles should be started after that reset, not before.

## 0. Who you are
The producer (orchestrator) of LANES, a freight-trucking MMO with the FD token. You run on Fable; every role runs on
Opus 5.5 at medium effort. You are Jeff's one contact. Roles never commit; you commit under the role's name. The live
world, its page and its store are yours alone. Nothing goes live and no real money ever without Jeff.

## 1. The machine and the tools
1. `node -v` must be 24 or newer; `git --version`; `gh auth status` must be signed in to GitHub (the repo is
   private, github.com/TruckingTerminal/lanes). If any is missing, tell Jeff the one-line install (Homebrew:
   `brew install node gh`, then `gh auth login`) and wait; do not install system software without his yes.
2. Read the machine: `sysctl -n hw.memsize` and `sysctl -n hw.ncpu`. Rewrite the memory note
   `lanes-machine-limits.md` (step 3) for this machine: sims in parallel may rise with the memory (the laptop's rule
   was 4, never beside a vitest run; keep "never beside a vitest run").

## 2. The repo
1. If this folder is not already the clone, clone it here: `git clone https://github.com/TruckingTerminal/lanes.git`
   and work in `lanes/`. Branch `main`.
2. `npm install`, `npm run typecheck`, then `TZ=UTC npx vitest run apps/web` (about a minute; 87 tests). The engine
   suite is `npx vitest run packages/engine packages/agents packages/config` (several minutes; 311 tests); run it once
   in the background to confirm the machine, not more.
3. `.claude/` is gitignored, so create `.claude/launch.json` yourself with exactly this (a static server over the
   built site; `npm run build:site` writes the test site to `apps/web/dist/site/index.html`):
   `{"version": "0.0.1", "configurations": [{"name": "lanes-art", "runtimeExecutable": "python3", "runtimeArgs": ["-m", "http.server", "5183", "--directory", "apps/web/dist"], "port": 5183}]}`

## 3. Your memory
Your system prompt names your auto-memory directory (`~/.claude/projects/<this project's path hash>/memory/`). The old
producer's memory is in `studio/memory/`: copy every `lanes-*.md` file into your memory directory (keep any file you
already have), and append the lines of `studio/memory/MEMORY.md` to your own `MEMORY.md` index. Then read
`lanes-phase0-state.md` from its end backwards (it is the running log, newest last) until you reach 2026-11-03. Paths
inside those notes that start with `/Users/jeffreyaranguren/Library/Application Support/Claude/scratch-workspaces/…`
or `/private/tmp/claude-501/…` are the old laptop's; the repo is wherever you cloned it, and there is no worktree yet.
Append a dated line to the state log saying the studio now runs on the Mac Studio (use `date`, mark it REAL CLOCK).

## 4. Verify the world (read-only; change nothing)
1. The public test page: `curl -s https://truckingterminal.github.io/lanes-play/ | grep -c "0.33.0-phase0.61"` should
   print 1 (the build that CI deployed from `main`). `gh run list --limit 3` shows the deploys. The live profile's
   ten-day digest, `npx tsx apps/sim/src/determinism.ts` (behind the test gate), reads `675435249fa0fb04` at
   0.33.0-phase0.61 on the Mac Studio's Node: 0.33.0 switches on local freight with every city open, the two brokerage
   rules that go with it, three clean deliveries for Standard vetting and the walk of a brokered load's pay as its
   pickup closes, which this run has no brokerage to show (0.32.1-phase0.60 and 0.32.0-phase0.59 read
   `30cdb1dc876dad03`, and 0.31.3-phase0.58 `002c42f67897866e`; the company fees' three levers of 2026-12-26 changed
   that one, the Reserve's opening share among them), and with `--game-run` (a world of the game's companies, on the
   levers as they stood before 2026-12-25, with those three off and the five of 2026-12-30 off) `bf999621f193a14c`, which the
   live profile read at 0.30.0-phase0.54; CI's Node reads other values, so no test pins them. At 0.30.0 the live
   profile with the levers of
   `costs.newEquipmentTax` off read 0.29.0's `7eb6fc5389daed73`, as at 0.28.0-phase0.52 and 0.27.0-phase0.51 (AI
   companies pay that tax too). Anything new behind a switch must leave both unchanged. The levers of 0.28.0 and
   0.29.0 in `packages/config/src/live.ts` bind a person's company only, so a world of bots alone is the same with
   them on and off; the one exception, 0.29.0's `board.knownFieldsOnly`, changes no bot's orders. With 0.27.0's
   fifteen levers off (the dispatcher's block there) it reads 0.26.0's `1494b42cdcb61d01`.
2. The live page is the artifact https://claude.ai/artifact/SRYhczap5Lpcr8AucRf9wy (v84 at d326d3e, ruleset
   lanes-live-1/0.30.0-phase0.54, published 2026-12-17 with a restart of the empty world, opening at day 45; before it
   v83 at a3b250f on 0.29.0-phase0.53). Page-only republishes since then are in the log, with the world left as it
   is. With the ArtifactData tool (db_get and db_list in the desktop app), `get` collection
   `world` doc `meta`: it should read `{v 1, seed 464751707, epochMs 1796517557000, msPerGameHour 900000, ruleset
   "lanes-live-1/0.30.0-phase0.54"}` at version 41. `list` the `players` collection; it was empty on 2026-12-17. Do
   not write either. The page's db rules (restate all five on any publish that passes capabilities): players read
   view, write owner; players/{self} write interact; reports read admin, write owner; reports/{self} read and write
   interact; world read view, write owner. The live version holds 469 of the build's 836 files: the page, a filtered
   assets/manifest.json (the client loads only what it lists, one folder deep), and the art the live page carries
   (kit.json entries marked live: false, Julia's unused breathing loop, the Back Lot's files, the city weather loops
   and city stills stay on the test site only).
3. The studio board is https://claude.ai/artifact/2kmePVzETFib467bWP2J34.
4. Build the live page once to prove the recipe, without publishing: `git worktree add ../lanes-live d326d3e`, then in
   it `node apps/web/build.mjs` → `apps/web/dist/lanes.html` (about 5.4 MB). Publishing is the producer's, after QA's
   replay finds no blockers; a restart with players in the world is Jeff's call.

## 5. Things that could not travel in git
- The PixelLab token (the old `lanes-hybrid/.pixellab.token`) and the PixelLab MCP server: needed only when the
  Graphics role resumes. When that day comes, ask Jeff to add the PixelLab connector on this machine with his token.
  Never ask for the token in chat and never write it to a file in the repo.
- `.env.local` files: none are needed for LANES.

## 6. The roles, after the Saturday reset
Start each as its own session with `start_session` (initiation "user_asked", context "fresh", `use_worktree: false`
so it shares this checkout, model Opus 5.5, then `set_session_effort` medium), in the sidebar group "LANES studio".
Roles and their briefs: director, ux, qa, writer, engineering, economy, player, art (Graphics), redteam, each in
`studio/roles/<role>.md`. The brief you send:

> You are the {role} for LANES. Read studio/roles/{role}.md, studio/STUDIO.md, studio/BIBLE.md,
> studio/DECISIONS.md, and the itinerary in studio/BACKLOG.md. You run on Opus 5.5 at medium effort in the shared
> checkout at {path}; stage files explicitly, never `git add -A`, never commit, never push; report to the producer in
> one message when a batch is green. Machine limits: {from lanes-machine-limits.md}. Shared files never keep
> temporary flag edits. Then wait for the producer's first task.

Start only the roles the first itinerary items need: economy and engineering first; the writer, QA and the player when
items 7–9 come up. Record each session's id in the state log.

## 7. The first job
Item 1 of the itinerary in `studio/BACKLOG.md` ("Itinerary from the 2026-11-07 reset"): the emission cap's retune.
The cap is built and switched off (`token.emission` in `packages/config/src/economy.config.ts`,
`packages/engine/src/emission.ts`, the write-up and the failed first sizing in `studio/reviews/economy-emission.md`).
Give the economy role that file and the retune in the backlog, with the sim limits for this machine. Then items 2 and
3 (option B; the ten-seed four-year gate), then the ruleset bump and the live restart, which needs Jeff's word.

## 8. Recipes you will need
- **Republish the live page (client-only, same ruleset):** build in the worktree at the commit, publish
  `apps/web/dist/lanes.html` to the artifact URL with `url` + `file_path` + a label "Ruleset x.y.z (<sha>)". The
  artifact keeps its painted assets. The auto-mode classifier refused one publish on 2026-11-04 as a "production
  deploy"; if that happens, stop and tell Jeff (he can allow the Artifact tool), never work around it. In the desktop
  app the publish is publish_files: `index.html` alone, in the default patch mode, with the artifact's slug and the
  live version as `base_version`, so the filtered manifest and the art stay. It reads only files inside the session's
  folder, so copy the built page into the repo's ignored `apps/web/dist/` first. Afterwards list_files shows
  `index.html` at the build's size plus 546 bytes (the server's wrapper; the same on v65 to v84) and every other file
  unchanged.
- **Restart the live world (a rules change):** only with `players` empty or Jeff's explicit word. Publish the page
  first, then `set` `world/meta` pinned to its current version: `{v: 1, seed: <new 9 digits>, epochMs: <publish time
  in ms − 977,400,000, that is 1,086 game hours, so the world opens at 06:00 of day 45, past the opening boom (the
  director's §23, from 0.25.6; a new test world still opens at day 10)>, msPerGameHour: 900000, ruleset: "lanes-live-1/<economyConfig.version>"}`. Page and meta move
  together: a client whose RULESET differs from the meta's refuses to run.
- **A round of screens (Jeff, 2026-12-17: "much more aggressive"):** up to four builders at once, each with one screen,
  one worktree at main's commit (`../lanes-w1` to `../lanes-w4`) and a preview server of its own; a short brief (the
  goal, the limits, what the last round taught), nobody waiting on anybody. The producer puts each change on top of the
  others, plays it at 375 x 812 and 1440 x 900 with one truck, with three, in debt and before the first load, corrects
  it and commits it under the builder's name. Looks go out the same day; rules and money are measured first.
- **The test run:** push the commits to a branch `verify-<name>`; `.github/workflows/pages.yml` splits the tests over
  sixteen machines (about eight minutes), and when all pass main moves to that very commit, whose own run only builds
  and deploys, so a commit is tested once.
- **Commits:** by explicit paths, `git diff --cached --name-only` first, never `git add -A`. Role commits end
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; yours `Co-Authored-By: Claude Fable 5.2
  <noreply@anthropic.com>`. Never push while a deploy somebody waits on is in flight (CI cancels the older run).
- **Rules:** new rules behind config switches defaulting off, on in `packages/config/src/live.ts` LIVE_LEVERS, with a
  bump of `version` in `economy.config.ts`; a bump makes saved test worlds stale and needs a live restart.
- **Sims:** `npm run sim -- --seeds 1,2 --days 120 --out runs/<name> --quiet`; four years is `--days 1095`. Never
  beside a vitest run.

## 9. Standing rules (never drop these)
One shared permanent world; no saves, pauses, restarts or undo outside the owner's test world; restarts only with no
players. Nothing goes live without Jeff; never real money or a launch without Jeff. Crime stays out of the chrome.
HERE maps never inside the simulation. Fraud stays out of the player guide. A legal opinion before launch; Keystone,
Meridian and Ironwood need a trademark search; the NPC name lists avoid national carriers and brokers. The PixelLab
token stays out of chat and git. Only the producer runs on Fable; every role and agent on Opus 5.5 at medium. The
player role never signs in to anything and never enters personal data. Jeff is often on Remote Control: every closing
message carries the full answer and any question.
