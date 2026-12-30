import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { Company, World } from "@lanes/engine";
import { DRIVER_FACES, truckFrameUrl } from "../../assets.js";
import { ASSETS } from "../../mapart.js";
import { cls, grouped, shortDate } from "../../format.js";
import { isHuman } from "../../game.js";
import { motion } from "../../motion.js";
import { figShort, firstTrailer, figText, gapLine, nearHome, newSeason, nextUp, RACES, readMemory, rivalGapLine, rivalLately, rivalNow, sinceYesterday, spotOf, stretch, table, writeMemory, type Race, type Spot } from "../../ranks.js";
import { markKey, me, openIntel, S, setTab, useData } from "../../state.js";
import { Btn, Card, Panel } from "../bits.js";
import { ProgressBar } from "./Rolling.js";
import { Stamp } from "../Stamp.js";
import { help } from "../../helplines.js";

export const RANKS = {
  title: "Ranks",
  of: (n: number) => `of ${grouped(n)} carriers`,
  race: { miles: "Miles", trucks: "Fleet", month: "Last month" } as Record<Race, string>,
  help: {
    miles: "Miles earned this season from loads, up to a daily limit.",
    trucks: "All the trucks each company has, parked or not.",
    month: "What each one kept in its last closed month.",
  } as Record<Race, string>,
  // The test players of 2026-12-21: a place moves through the day as others haul, so the move names yesterday's place it is
  // counted from (the close), and a climb is always up.
  up: (n: number, from: number | null = null) => (from !== null ? `${grouped(n)} up from #${grouped(from)} yesterday` : `${grouped(n)} up since yesterday`),
  down: (n: number, from: number | null = null) => (from !== null ? `${grouped(n)} down from #${grouped(from)} yesterday` : `${grouped(n)} down since yesterday`),
  level: "Same place as yesterday",
  season: (day: string) => `A new season began ${day}, so every company's Miles started over at 0.`,
  noMonth: "You haven't closed a month yet, so you show 0 FD until your first one closes.",
  out: "Your company isn't in the carriers' races right now.",
  rival: "Your rival",
  near: "near you",
  you: "You",
  passed: (name: string) => `You passed ${name}.`,
  nextRival: (name: string) => `Your new rival is ${name}.`,
  noNext: "Nobody is left ahead of you.",
  onward: "On to the next",
  away: (name: string) => `${name} pulled away.`,
  top: "Top ten",
  every: "Every company",
  moneyLine: (rank: number, n: number) => `#${grouped(rank)} of ${grouped(n)} carriers`,
};

/** The race in view, kept for the sitting. */
let raceNow: Race = "miles";

/** A place's change since yesterday: an arrow and the count, or the same place; nothing where it can't be known. */
export function PlaceMove({ n, short, rank }: { n: number | null; short?: boolean; rank?: number }): JSX.Element | null {
  if (n === null) return null;
  if (n === 0) return short ? null : <span class="rankmove level">{RANKS.level}</span>;
  const up = n > 0;
  return (
    <span class={cls("rankmove", up ? "up" : "down")}>
      <i class="rankarrow" aria-hidden="true">{up ? "▲" : "▼"}</i>
      {short ? grouped(Math.abs(n)) : up ? RANKS.up(n, rank === undefined ? null : rank + n) : RANKS.down(-n, rank === undefined ? null : rank + n)}
    </span>
  );
}

/** The place, rolled from yesterday's to today's the first time it shows this sitting (Full only). */
const rolled = new Set<string>();
function RollPlace({ rank, from, id }: { rank: number; from: number | null; id: string }): JSX.Element {
  const runs = from !== null && from !== rank && !rolled.has(id) && motion() === "full" && typeof requestAnimationFrame !== "undefined";
  const [shown, setShown] = useState(runs ? from! : rank);
  useEffect(() => {
    if (!runs) {
      setShown(rank);
      return;
    }
    rolled.add(id);
    const t0 = performance.now();
    const a = from!;
    let raf = requestAnimationFrame(function step(now: number) {
      const p = Math.min(1, (now - t0) / 700);
      setShown(Math.round(a + (rank - a) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [id, rank]);
  const final = `#${grouped(rank)}`;
  return (
    <span class="rankbig" role="img" aria-label={final} style={{ minWidth: `${final.length}ch` }}>
      <span aria-hidden="true">#{grouped(shown)}</span>
    </span>
  );
}

const hubName = (w: World, c: Company): string => w.net.hubs[c.homeHub]?.name ?? "";
const ownerOf = (c: Company, mine: Company): "mine" | "other" | "ai" => (c === mine ? "mine" : isHuman(c) ? "other" : "ai");

/** A company's small truck as the map draws it: the player's teal, other players' lime, the AI's grey. */
function SmallTruck({ w, c, mine }: { w: World; c: Company; mine: Company }): JSX.Element {
  const src = truckFrameUrl(2, ownerOf(c, mine), firstTrailer(w, c), "north-east");
  return <span class="ranktruck">{src ? <img src={src} alt="" /> : <i />}</span>;
}

/** A face for a company: one of the painted drivers, in its first driver's look, chosen by the company's id. */
export function faceOf(w: World, c: Company): string {
  const d = (w.staffByCompany.get(c.id) ?? []).find((s) => s.kind === "driver" && s.status === "employed");
  return `driver-${d?.look ?? (c.id % 2 ? "m" : "f")}${1 + (c.id % DRIVER_FACES)}`;
}

/** One row on the road: the truck, the place, the name and home city, the figure; a tap opens the company on Intel. */
function RoadRow({ s, race, mine, i }: { s: Spot; race: Race; mine: Company; i: number }): JSX.Element {
  const w = S.game!.w;
  const c = s.row.c;
  const you = c === mine;
  return (
    <li class={cls("rankrow", you && "you")} style={{ "--i": i } as JSX.CSSProperties}>
      <button type="button" {...help(you ? "ranks.you" : "intel.open", { arg: c.name })} onClick={() => openIntel({ card: c.id })}>
        <SmallTruck w={w} c={c} mine={mine} />
        <span class="rankno">#{grouped(s.rank)}</span>
        <span class="rankname">
          <b>{you ? RANKS.you : c.name}</b>
          <small>{you ? c.name : hubName(w, c)}</small>
        </span>
        <span class="rankfig" aria-label={figText(race, s.fig)}>{figShort(race, s.fig)}</span>
      </button>
    </li>
  );
}

/**
 * Ranks: the player's place among the carriers in one of Intel's three races, large, with its change since yesterday;
 * the stretch of road around it with the gap to the next one up said as loads; a rival kept on this device; the top ten in
 * a fold and Intel's full table one tap away.
 */
export function Ranks(): JSX.Element {
  useData();
  const [, redraw] = useState(0);
  const g = S.game!;
  const w = g.w;
  const c = me();
  const race = raceNow;
  const t = table(w, race);
  const mine = spotOf(w, c, race);
  const pick = (r: Race) => {
    raceNow = r;
    redraw((x) => x + 1);
  };
  const seg = (
    <div class="seg rankseg" role="group" aria-label="Race">
      {RACES.map((r) => (
        <button type="button" key={r} class={cls("segbtn", r === race && "on")} aria-pressed={r === race} {...help("ranks.race", { arg: RANKS.race[r] })} onClick={() => pick(r)}>
          {RANKS.race[r]}
        </button>
      ))}
    </div>
  );
  if (!mine) {
    return (
      <Panel title={RANKS.title} screen="ranks">
        <Card class="rankhero">
          {seg}
          <p class="small muted">{RANKS.out}</p>
        </Card>
      </Panel>
    );
  }
  const move = sinceYesterday(w, c, race);
  const season = race === "miles" ? newSeason(w) : null;
  const noMonth = race === "month" && !c.lastMonth;
  const road = stretch(w, c, race);
  const gap = gapLine(w, c, race);
  const day = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);

  // The rival: the one kept on this device for the race while it still stands, else picked afresh from the table.
  const scope = markKey("ranks");
  const mem = readMemory(scope);
  const r = rivalNow(w, c, race, mem.kept[race] ?? null);
  const keptBefore = JSON.stringify(mem.kept[race] ?? null);
  let write = keptBefore !== JSON.stringify(r.kept);
  if (r.kept) mem.kept[race] = r.kept;
  else delete mem.kept[race];
  if (r.passed) {
    mem.passed = { race, id: r.passed.row.c.id, name: r.passed.row.c.name, next: r.spot?.row.c.id ?? null, day };
    write = true;
  }
  if (r.away) {
    mem.away = { race, name: r.away.row.c.name, day };
    write = true;
  }
  if (mem.away && mem.away.day !== day) {
    delete mem.away;
    write = true;
  }
  if (mem.passed && day - mem.passed.day > 7) {
    delete mem.passed;
    write = true;
  }
  if (write) writeMemory(scope, mem);
  const passed = mem.passed && mem.passed.race === race ? mem.passed : null;
  const rival = r.spot;
  const lately = rival ? rivalLately(w, c, rival.row.c) : null;
  const most = Math.max(1, mine.fig, rival?.fig ?? 0);

  return (
    <Panel title={RANKS.title} screen="ranks">
      <Card class="rankhero">
        <p class="rankplace">
          <RollPlace rank={mine.rank} from={move === null ? null : mine.rank + move} id={`${race}:${c.id}:${day}`} />
          <span class="rankof">{RANKS.of(t.spots.length)}</span>
        </p>
        <p class="rankmoveline">
          <PlaceMove n={move} rank={mine.rank} />
        </p>
        {seg}
        <p class="small muted rankhelp">{noMonth ? RANKS.noMonth : season ? RANKS.season(shortDate(season.day)) : RANKS.help[race]}</p>
      </Card>
      {passed ? (
        <Card class="rankpass">
          <Stamp word="PASSED" ink="green" kind="result" id={`passed:${passed.id}:${passed.day}`} size={56} inline />
          <p class="rankpasshead">{RANKS.passed(passed.name)}</p>
          <p class="small">{passed.next !== null && rival ? RANKS.nextRival(rival.row.c.name) : RANKS.noNext}</p>
          <Btn
            sm
            primary
            help="ranks.onward"
            onClick={() => {
              const m = readMemory(scope);
              delete m.passed;
              writeMemory(scope, m);
              redraw((x) => x + 1);
            }}
          >
            {RANKS.onward}
          </Btn>
        </Card>
      ) : null}
      <Card class="rankroad">
        <ol class="ranklist">
          {road.map((s, i) => (
            <RoadRow key={s.row.c.id} s={s} race={race} mine={c} i={i} />
          ))}
        </ol>
        {gap ? <p class="rankgap">{gap}</p> : null}
      </Card>
      {rival ? (
        <Card class="rankrival">
          <button type="button" class="rivalhead" {...help("intel.open", { arg: rival.row.c.name })} onClick={() => openIntel({ card: rival.row.c.id })}>
            <img class="rivalface" src={`${ASSETS}people/${faceOf(w, rival.row.c)}.png`} alt="" />
            <span class="rivalwho">
              <span class="label">{RANKS.rival}</span>
              <b>{rival.row.c.name}</b>
              <small>
                #{grouped(rival.rank)} · {hubName(w, rival.row.c)}
                {nearHome(w, c, rival.row.c) ? ` · ${RANKS.near}` : ""}
              </small>
            </span>
          </button>
          {mem.away && mem.away.race === race ? <p class="small muted">{RANKS.away(mem.away.name)}</p> : null}
          <div class="rivalbars">
            <span class="rivalbarl">{RANKS.you}</span>
            <ProgressBar share={Math.max(0, mine.fig) / most} label={figText(race, mine.fig)} />
            <span class="rivalbarv">{figText(race, mine.fig)}</span>
            <span class="rivalbarl">{rival.row.c.name}</span>
            <ProgressBar share={Math.max(0, rival.fig) / most} tone="var(--accent-warn)" label={figText(race, rival.fig)} />
            <span class="rivalbarv">{figText(race, rival.fig)}</span>
          </div>
          {/* The road's own line says the gap when the rival is the next one up. */}
          {rival.row.c !== nextUp(w, c, race)?.row.c ? <p class="small rivalgap">{rivalGapLine(w, c, race, rival)}</p> : null}
          {lately ? <p class="small muted">{lately}</p> : null}
        </Card>
      ) : null}
      <details class="cockfold ranktop">
        <summary {...help("ranks.top")}>{RANKS.top}</summary>
        <ol class="ranklist">
          {t.spots.slice(0, 10).map((s, i) => (
            <RoadRow key={s.row.c.id} s={s} race={race} mine={c} i={i} />
          ))}
        </ol>
      </details>
      <Btn ghost help="ranks.every" onClick={() => openIntel({ sort: race })}>
        {RANKS.every}
      </Btn>
    </Panel>
  );
}

/** Money's one line under the week: the place in Miles and its change since yesterday; a tap opens Ranks. */
export function RankLine(): JSX.Element | null {
  const w = S.game!.w;
  const c = S.game!.player;
  if (!c) return null;
  const s = spotOf(w, c, "miles");
  if (!s) return null;
  const t = table(w, "miles");
  return (
    <button type="button" class="rankline small" {...help("ranks.line")} onClick={() => setTab("ranks")}>
      <span>{RANKS.moneyLine(s.rank, t.spots.length)}</span>
      <PlaceMove n={sinceYesterday(w, c, "miles")} short />
      <span class="chev" aria-hidden="true">›</span>
    </button>
  );
}

/** Ranks' row under More carries the place in Miles and its change, from the first delivered load on. */
export function MorePlace(): JSX.Element | null {
  const w = S.game!.w;
  const c = S.game!.player;
  if (!c || c.delivered <= 0) return null;
  const s = spotOf(w, c, "miles");
  if (!s) return null;
  return (
    <span class="moreplace small">
      #{grouped(s.rank)}
      <PlaceMove n={sinceYesterday(w, c, "miles")} short />
    </span>
  );
}
