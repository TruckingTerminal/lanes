# The LANES server

This program runs one shared LANES world and serves the game's page to its players. The world's clock never stops: one game hour is 15 real minutes, and a game day is 6 real hours.

It needs Node 22.15 or later: no database to install, no other service. From this repository, run `npm ci` once first; a bundle made with `npm run server:bundle` needs nothing more. On Node 22, and on any later version that still marks its built-in SQLite as experimental, each start and each command prints one line that says so; that is expected. Everything it keeps is in one folder, the data folder.

Run the commands below from the root of the repo. In a bundle (see below), write `node server.mjs` in place of `npm run server` and of `npm run server:admin --`.

## Make a world

    npm run server:admin -- world new --name first --day 45 --hour 6

The world opens at once, at that hour of that game day, and its clock is running. Start the server soon after. No command changes or deletes a world.

## Start it

    npm run server

It builds the page if that is out of date, opens the world, plays the hours the world missed, and prints its address. By default only this machine can reach it.

## Invite a player

    npm run server:admin -- invite new --label "A name you know them by"

It prints a link that signs one player in, once. The link isn't shown again, so send it right away. The other commands for accounts are in the list that `npm run server:admin -- help` prints. They all work while the server runs.

## Stop it

Press Ctrl-C, or send the program a `SIGTERM`. It finishes what it is doing, writes everything down and exits. The world's clock goes on without it. After the next start:

- the world plays up to 24 game hours of the time it was away, which is 6 real hours;
- after a longer time away it first skips whole game days until 24 hours or fewer are left. No game time passes in a day that is skipped, so nothing falls due in it.

## Back up

The server makes a backup by itself after each game day, and keeps the newest 14 and the first of each week for eight weeks. You can make one at any time, while the server runs or not:

    npm run server:admin -- backup

`--to <folder>` puts it somewhere else. Backups are on the same disk as the world unless you say otherwise, so copy them to another machine too. They hold the players' accounts: keep them as private as the data folder.

## Restore

    npm run server:admin -- restore --from <backup> --into <new folder>

This checks the backup and makes a new data folder from it. The old one isn't touched. Stop the server, set `LANES_DATA` to the new folder, and start it again. What happened after the backup was made isn't in it. Never run two copies of one world side by side.

## Check a world, and a new release

    npm run server:admin -- verify

This checks the world against what was kept of it, while the server runs or not.

Run from a new release, it also answers whether the new release makes the same world. It replays the last four game days or more and compares each of them.

- **PASSES:** make a backup, stop the old release, and start the new one.
- **does NOT pass:** the new release would change what already happened in this world. Don't start it here. The world and the release that runs it are as they were. The command exits with 1.

Keep the old release until the new one has run for a while. If you wait more than a game day between the check and the start, check again. A server from a release that wasn't checked replays the whole world from its first hour, which can take long, and stops if a day comes out another way.

## Make a bundle

    npm run server:bundle -- <new folder>

This writes the server as one file, `server.mjs`, with the page's files beside it in `page/`. Copy the folder to a machine that has Node, and there:

    node server.mjs                 starts the server
    node server.mjs help            lists the other commands

Give each release a folder of its own.

## Settings

Settings are environment variables. The server prints them when it starts.

| Setting | What it is | Default |
|---|---|---|
| `LANES_DATA` | the data folder | `lanes-server-data`, beside the repo's or the bundle's folder |
| `LANES_BACKUP` | where backups go | `backups` in the data folder |
| `LANES_WORLD` | the world to open | the only one there is |
| `LANES_HOST` | the address it listens on | `127.0.0.1`, this machine only |
| `LANES_PORT` | the port it listens on | `5190` |
| `LANES_ORIGIN` | the address your players use, `https://` and a name | none: this machine only |
| `LANES_VIDEOS` | the `https://` address of the folder with the School's video lessons | none: the School has no videos |

To let other machines in, put a server that handles `https` in front of this one and set `LANES_ORIGIN`. Have it add the address each request came from to the end of the `X-Forwarded-For` header. Set it for the invite command too, so the links have the right address. The data folder has to be outside any git working tree.

The video lessons stay on another web host: this server never sends the films itself, only the browser on to them. That folder holds `manifest.json` and the files it names, and its host has to let pages of other addresses read the manifest (the header `access-control-allow-origin`). Without the setting, or when the folder can't be reached, the School works the same with no Watch buttons.

## Is it well?

`GET /health` answers 200 when the world is open or catching up, and 503 when it isn't well. Its `state` is one of these:

| `state` | What it means |
|---|---|
| `open` | The world is running. With a 503, it is more than two minutes behind its clock. |
| `catching-up` | The world is playing the hours it missed. It takes no orders until it is done. |
| `stuck` | It was catching up, and has got no further for more than two minutes. |
| `stopped` | The world has stopped, and takes no orders. |

Asked for as `localhost` or `127.0.0.1`, on a server with no `LANES_ORIGIN`, the answer also has `why`, how far behind the world is, and how much room the disk has. The logs are in `logs/` in the data folder, one file a day.

## When the world has stopped

A world that has stopped keeps everything up to that moment. Read `why`, in `/health` or in the log's last `state` line, before you start it again.

- **"… ahead of where the world last stood"**: the clock is more than three real days ahead of the world. If this machine's clock is wrong, set it right and start again. If the server really was away that long, start it once with `npm run server -- --accept-gap`.
- **"the disk failed"**: look at the disk and make room. Then start the server again.
- **"day … doesn't come out as it did"**: this release makes another world than the one that was kept. Go back to the release that ran it.
- **Anything else**, or `stuck`: stop the server and run `verify`. If it finds the world as it was kept, start the server again. If it doesn't, or the world stops again at the same place, keep the data folder as it is and restore the newest backup into a new one.
