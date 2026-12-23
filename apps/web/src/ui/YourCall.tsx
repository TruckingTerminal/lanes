import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { kindInView } from "../companies.js";
import { CALL } from "../copy-call.js";
import { MENUS } from "../copy-menus.js";
import { cls, fdFull, profitSigned } from "../format.js";
import { bookFacts, confirmWords, homeTap, rowYourPay, waySig, type SitWay, type TapAsk } from "../sitsui.js";
import { play } from "../sound.js";
import { carrierCo, S, useData } from "../state.js";
import { whenAt } from "../windowsui.js";
import { answerCall, callId, callView, LAND_MS, type LiveCall, type Mark, type Side } from "../yourcall.js";
import { Btn } from "./bits.js";
import { help } from "../helplines.js";
import { CountUp } from "./CountUp.js";
import { DockClock } from "./DockClock.js";
import { bidByHand, homePress, TwoTap, wayGo } from "./SitsUI.js";
import { Stamp } from "./Stamp.js";

/** The stamps whose sound this slip plays itself (Stamp plays BOOKED's). */
const sounded = new Set<string>();

/**
 * Your call (yourcall.ts): the slip on the Truck tab under the delivered card, the dispatcher's road beside one other and
 * its button, with "Leave it to the dispatcher" under both. It never overlays and makes no sound when it comes; an answer
 * stamps the chosen half and the slip folds to one line, which goes at the round.
 */
export function YourCall(): JSX.Element | null {
  useData();
  const [why, setWhy] = useState(false);
  const [, setTick] = useState(0);
  const g = S.game;
  const open = !!g?.player && kindInView(g) === "carrier";
  const v = open ? callView(g!.w, carrierCo(), { shown: true }) : null;
  const landing = v?.kind === "landed";
  // The landing stands LAND_MS, then the slip folds, with the clock running or not.
  useEffect(() => {
    if (!landing) return;
    const id = setTimeout(() => setTick((n) => n + 1), LAND_MS + 20);
    return () => clearTimeout(id);
  }, [landing]);
  const sid = v && v.kind !== "fold" ? callId(v.live.call, g!.w.round) : null;
  useEffect(() => setWhy(false), [sid]);
  if (!v || !g) return null;
  const w = g.w;
  const c = carrierCo();
  if (v.kind === "fold")
    return (
      <section class="card yourcall folded" aria-live="polite">
        <p class="small">{v.line}</p>
      </section>
    );
  const live = v.live;
  const call = live.call;
  const t = w.trucks[call.truckId - 1]!;
  const mark = v.kind === "landed" ? v.mark : null;
  const chosen: "d" | "y" | null = mark === null ? null : mark === "tick" ? "d" : "y";
  const key = `call:${sid}`;
  const figOf = (s: Side, id: string) => <CountUp value={s.fig} id={`${key}:${id}`} format={(x) => (s.fig < 0 && s.unit !== CALL.ifWins ? `−${fdFull(Math.abs(x))}` : profitSigned(x))} />;
  const dWhy = live.d.why;
  const dBody = (
    <>
      <span class="yctop">
        <span class="yclabel">{CALL.dispatcher}</span>
        <span class={cls("ycfig num", live.d.fig < 0 && "bad")}>
          {figOf(live.d, "d")}
          {live.d.unit ? <span class="ycunit">{live.d.unit}</span> : null}
        </span>
      </span>
      {live.d.lines.map((l) => (
        <span class="ycline small">{l}</span>
      ))}
      {live.d.warn ? <span class="ycline small warn">{live.d.warn}</span> : null}
      {why && dWhy ? <span class="ycline ycwhy small muted">{dWhy}</span> : null}
      {mark === "tick" ? <span class="yctick" aria-label={CALL.foldLeft} role="img" /> : null}
    </>
  );
  return (
    <section class={cls("card yourcall", v.kind === "landed" && "landed")} data-need={call.kind === "home" && live.tired ? `tired:${t.id}` : undefined} data-call={call.kind} aria-label={CALL.title}>
      <header class="ychead">
        <span class="ycname">{CALL.title}</span>
        <span class="ycdue small">{CALL.before(whenAt(w, live.due))}</span>
        <DockClock at={live.due} tight={live.due - w.t < 60} size={28} />
      </header>
      <p class="small ycctx">{live.context}</p>
      <div class="ychalves">
        {dWhy && !mark ? (
          <button type="button" class={cls("ychalf ycd", chosen === "y" && "dim")} aria-expanded={why} {...help("call.why")} onClick={() => setWhy(!why)}>
            {dBody}
          </button>
        ) : (
          <div class={cls("ychalf ycd", chosen === "y" && "dim")}>{dBody}</div>
        )}
        <span class="ycor" aria-hidden="true">
          {CALL.or}
        </span>
        <div class={cls("ychalf ycy", chosen === "d" && "dim")}>
          <span class="yctop">
            <span class="yclabel">{CALL.you}</span>
            <span class={cls("ycfig num", live.y.fig < 0 && "bad")}>
              {figOf(live.y, "y")}
              {live.y.unit ? <span class="ycunit">{live.y.unit}</span> : null}
            </span>
          </span>
          {live.y.lines.map((l) => (
            <span class="ycline small">{l}</span>
          ))}
          {live.y.warn ? <span class="ycline small warn">{live.y.warn}</span> : null}
          {mark && mark !== "tick" ? <CallStamp mark={mark} id={`${key}:${mark}`} /> : mark ? null : <YourButton live={live} />}
        </div>
      </div>
      {mark ? null : (
        <Btn ghost class="ycleave" onClick={() => answerCall(w, c, "leave")} help="call.leave">
          {CALL.leave}
        </Btn>
      )}
    </section>
  );
}

/** The answer's stamp on the chosen half: BOOKED and HOME in green, BID IN in grey. */
function CallStamp({ mark, id }: { mark: Exclude<Mark, "tick">; id: string }): JSX.Element {
  const word = mark === "booked" ? MENUS.stampBooked : mark === "bidIn" ? MENUS.stampBidIn : CALL.stampHome;
  useEffect(() => {
    // Stamp plays BOOKED's own thud; the others take the same sound here, once.
    if (word === MENUS.stampBooked || sounded.has(id)) return;
    sounded.add(id);
    play("stamp");
  }, [id]);
  return (
    <span class="ycstamp">
      <Stamp word={word} id={id} ink={mark === "bidIn" ? "grey" : "green"} size={56} inline />
    </span>
  );
}

/** Your road's one button: Book it and Send home take the second tap (TwoTap); Open the bid opens the load's sheet. */
function YourButton({ live }: { live: LiveCall }): JSX.Element | null {
  const g = S.game!;
  const w = g.w;
  const c = carrierCo();
  const call = live.call;
  const t = w.trucks[call.truckId - 1]!;
  if (call.y.kind === "home") {
    const x = homeTap(w, c, t, "days", live.days);
    return (
      <TwoTap t={t} x={{ ...x, key: `call:${x.key}` }} go={(ev) => sendHome(ev)}>
        {(tap) => (
          <Btn primary class="ycgo" onClick={tap} help="call.home" act="send_home">
            {CALL.sendHomeButton}
          </Btn>
        )}
      </TwoTap>
    );
  }
  if (call.y.kind === "bid") {
    const loadId = call.y.loadId!;
    return (
      <Btn
        primary
        class="ycgo"
        help="call.bid"
        onClick={() => {
          answerCall(w, c, "bid");
          bidByHand(t, loadId, live.bidRate);
        }}
      >
        {CALL.openBid}
      </Btn>
    );
  }
  const row = live.row;
  if (!row) return null;
  const way: SitWay = { kind: "book", row, profitFd: live.y.fig, payFd: rowYourPay(w, row), facts: bookFacts(w, c, t, row) };
  const words = confirmWords(w, way, t);
  if (!words) return null;
  const x: TapAsk = { key: `call:book:${row.l.id}`, sig: waySig(w, way), ask: words.ask, go: words.go, load: { id: row.l.id, lane: live.lane ?? "" } };
  const book = (ev: MouseEvent) => {
    wayGo(t, way, ev);
    // A test world books at once: the answer stands only when the truck holds the load. The live world's order lands later.
    const held = t.nextLoadId === row.l.id || t.loadId === row.l.id;
    if (g.kind !== "test" || held) answerCall(w, c, "book", CALL.foldBooked(live.lane ?? "", profitSigned(live.y.fig)));
  };
  return (
    <TwoTap t={t} x={x} go={book}>
      {(tap) => (
        <Btn primary class="ycgo" onClick={tap} help="call.book" act="book_load">
          {CALL.bookIt}
        </Btn>
      )}
    </TwoTap>
  );

  /** Home for days off, the truck card's own press: where the spend asks first (confirmSpend), the answer waits for it. */
  function sendHome(ev: MouseEvent): void {
    const before = S.confirm;
    homePress(t, "days", ev);
    const asked = S.confirm;
    if (asked && asked !== before)
      S.confirm = {
        ...asked,
        run: () => {
          asked.run();
          answerCall(w, c, "home");
        },
      };
    else answerCall(w, c, "home");
  }
}
