import { createHash } from "node:crypto";
import { entryLine, type CutRef, type DayMark, type Entry, type OrderReply, type WorldInfo } from "../../../web/src/shared/wire.js";
import { keepsCut, StoreError, type NewReport, type OrderMeta, type StoredReport, type WorldStore } from "./types.js";

/**
 * A world's store in memory, for tests. It does what the one on disk does, and a test can have it fail and stop:
 */
export interface MemoryStore extends WorldStore {
  /** While set, the disk fails: nothing is written, and the call throws StoreError "disk" with this as its message. */
  failing: string | null;
  /** The store as a program finds it that opens it after this one stopped at once: the answers not yet written are gone. */
  crashed(): MemoryStore;
}

interface Row {
  line: string;
  /** An order's own: whose it is, and whether it was a list of standing orders or a join. */
  meta: OrderMeta | null;
  kind: "list" | "join" | "order" | null;
}
interface Kept {
  info: string | null;
  rows: Row[];
  answers: Map<number, string>;
  days: string[];
  cuts: { ref: string; day: number; sha: string; gz: Uint8Array }[];
  reports: string[];
}

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const cidKey = (account: number, cid: string): string => `${account} ${cid}`;
const shaOf = (gz: Uint8Array): string => createHash("sha256").update(gz).digest("hex");

export function memoryStore(from?: Kept): MemoryStore {
  const at: Kept = from ?? { info: null, rows: [], answers: new Map(), days: [], cuts: [], reports: [] };
  const byCid = new Map<string, number>();
  at.rows.forEach((r, i) => r.meta && byCid.set(cidKey(r.meta.account, r.meta.cid), i + 1));
  /** The answers given since the last append. */
  const waiting = new Map<number, string>();
  let closed = false;

  const usable = (): void => {
    if (closed) throw new StoreError("disk", "the store is closed");
  };
  const writable = (): void => {
    usable();
    if (store.failing !== null) throw new StoreError("disk", store.failing);
    if (at.info === null) throw new StoreError("empty", "the store holds no world yet");
  };
  const flush = (): void => {
    for (const [n, r] of waiting) at.answers.set(n, r);
    waiting.clear();
  };

  const store: MemoryStore = {
    failing: null,
    crashed: () =>
      memoryStore({ info: at.info, rows: at.rows.map((r) => ({ ...r })), answers: new Map(at.answers), days: [...at.days], cuts: at.cuts.map((c) => ({ ...c, gz: c.gz.slice() })), reports: [...at.reports] }),

    create: (info: WorldInfo) => {
      usable();
      if (store.failing !== null) throw new StoreError("disk", store.failing);
      if (at.info !== null) throw new StoreError("exists", "the store holds a world already");
      at.info = JSON.stringify(info);
    },
    info: () => (at.info === null ? null : (JSON.parse(at.info) as WorldInfo)),
    head: () => at.rows.length,

    append: (e: Entry, meta?: OrderMeta) => {
      writable();
      if (e.n !== at.rows.length + 1) throw new StoreError("order", `entry ${e.n} doesn't follow entry ${at.rows.length}`);
      if (meta && e.k !== "order") throw new StoreError("order", `entry ${e.n} is no order, and has no sender`);
      if (meta && byCid.has(cidKey(meta.account, meta.cid))) throw new StoreError("cid", `account ${meta.account} sent that order before`);
      const kind = e.k !== "order" ? null : e.a.type === "set_standing_orders" ? "list" : e.a.type === "join" ? "join" : "order";
      at.rows.push({ line: entryLine(e), meta: meta ? { ...meta } : null, kind });
      if (meta) byCid.set(cidKey(meta.account, meta.cid), e.n);
      flush();
    },
    read: (after: number, limit: number) => at.rows.slice(Math.max(0, after), Math.max(0, after) + Math.max(0, limit)).map((r) => JSON.parse(r.line) as Entry),
    answer: (n: number, r: OrderReply) => {
      usable();
      if (!at.rows[n - 1]?.kind) throw new StoreError("order", `entry ${n} is no order`);
      if (at.answers.has(n) || waiting.has(n)) throw new StoreError("order", `entry ${n} has its answer`);
      waiting.set(n, JSON.stringify(r));
    },
    byCid: (account: number, cid: string) => {
      const n = byCid.get(cidKey(account, cid));
      if (n === undefined) return null;
      const r = waiting.get(n) ?? at.answers.get(n);
      return { n, r: r === undefined ? null : (JSON.parse(r) as OrderReply) };
    },
    countSince: (account: number, n: number) => {
      const out = { all: 0, lists: 0, joins: 0 };
      for (const r of at.rows.slice(Math.max(0, n))) {
        if (r.meta?.account !== account) continue;
        out.all++;
        if (r.kind === "list") out.lists++;
        if (r.kind === "join") out.joins++;
      }
      return out;
    },

    addDay: (d: DayMark) => {
      writable();
      const last = at.days.length ? (JSON.parse(at.days[at.days.length - 1]!) as DayMark) : null;
      if (last && d.day <= last.day) throw new StoreError("order", `day ${d.day} doesn't follow day ${last.day}`);
      at.days.push(JSON.stringify({ day: d.day, t: d.t, n: d.n, hash: d.hash, rh: d.rh } satisfies DayMark));
    },
    days: (last: number) => (last > 0 ? at.days.slice(-last).map((d) => JSON.parse(d) as DayMark) : []),

    addCut: (ref: CutRef, gz: Uint8Array) => {
      writable();
      if (gz.length !== ref.bytes || shaOf(gz) !== ref.sha) throw new StoreError("damaged", `the bytes of day ${ref.day}'s cut aren't the ones it names`);
      if (!at.cuts.some((c) => c.sha === ref.sha)) at.cuts.push({ ref: JSON.stringify(ref), day: ref.day, sha: ref.sha, gz: gz.slice() });
      const newest = Math.max(...at.cuts.map((c) => c.day));
      at.cuts = at.cuts.filter((c) => keepsCut(c.day, newest));
    },
    cuts: () => {
      const newest = at.cuts.map((c) => JSON.parse(c.ref) as CutRef).reverse();
      return newest.sort((a, b) => b.day - a.day); // of one day's, the last one added stays first
    },
    newestCut: (worldBuild?: string) => store.cuts().find((c) => worldBuild === undefined || c.worldBuild === worldBuild) ?? null,
    cutBody: (ref: CutRef) => {
      usable();
      const c = at.cuts.find((x) => x.sha === ref.sha);
      if (!c || c.gz.length !== ref.bytes || shaOf(c.gz) !== ref.sha) throw new StoreError("damaged", `day ${ref.day}'s cut isn't there whole`);
      return c.gz.slice();
    },

    addReport: (r: NewReport) => {
      writable();
      const row: StoredReport = { id: at.reports.length + 1, account: r.account, kind: r.kind, body: copy(r.body ?? null), wallMs: r.wallMs };
      at.reports.push(JSON.stringify(row));
    },
    reports: (last: number) => (last > 0 ? at.reports.slice(-last).reverse().map((r) => JSON.parse(r) as StoredReport) : []),

    close: () => {
      if (closed) return;
      if (store.failing === null) flush();
      closed = true;
    },
  };
  return store;
}
