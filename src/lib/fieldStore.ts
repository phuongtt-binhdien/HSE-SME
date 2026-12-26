// Kho sổ ghi hiện trường: xem ngay từ máy, ghi vào hàng chờ, gửi lên máy chủ khi có mạng, nhận thay đổi của máy khác.
// Không phụ thuộc trình duyệt (kho và đường truyền truyền vào) để kiểm thử trực tiếp với migration.
export type Kind = "incident" | "action" | "inspection" | "ptw" | "contractor" | "gate" | "patrol" | "fireasset" | "drill" | "form";
export interface Rec {
  id: string; kind: Kind; code: string; status: string; data: Record<string, any>; version: number; rev: number;
  created_by?: string | null; created_name: string; created_at: string; updated_name: string; updated_at: string;
  decided_name?: string | null; decided_at?: string | null; deleted?: boolean;
  /** Chỉ có trên máy: chưa gửi / lỗi khi gửi. */
  pending?: boolean; error?: string;
}
export type Op = { n: number; t: "save"; id: string; kind: Kind; status: string; data: Record<string, any>; base: number; at: string; error?: string }
  | { n: number; t: "photo"; id: string; record: string; data: string; at: string; error?: string }
  | { n: number; t: "delete"; id: string; reason: string; at: string; error?: string };
export type Rpc = (fn: string, args?: any) => Promise<any>;
export interface Kv { recs(): Promise<Rec[]>; ops(): Promise<Op[]>; cursor(): Promise<number>; putRecs(r: Rec[], cursor?: number): Promise<void>; putOp(o: Op): Promise<void>; delOp(n: number): Promise<void>; clear(): Promise<void> }

export const memKv = (): Kv => {
  const R = new Map<string, Rec>(), O = new Map<number, Op>(); let c = 0; const cp = (x: any) => JSON.parse(JSON.stringify(x));
  return { recs: async () => cp([...R.values()]), ops: async () => cp([...O.values()]), cursor: async () => c, putRecs: async (r, cur) => { for (const x of r) R.set(x.id, cp(x)); if (cur != null) c = cur; },
    putOp: async o => { O.set(o.n, cp(o)); }, delOp: async n => { O.delete(n); }, clear: async () => { R.clear(); O.clear(); c = 0; } };
};

/** Lỗi nghiệp vụ do máy chủ trả về (gửi lại y nguyên cũng không được) — khác với mất mạng/hết phiên. */
export const BUSINESS = ["CONFLICT", "FORBIDDEN", "INVALID_RECORD", "INVALID_PHOTO", "NEEDS_APPROVAL", "SELF_APPROVAL", "LOCKED", "NOT_FOUND", "REASON_REQUIRED"];
export const businessCode = (e: any): string | null => { const m = String(e?.message || e || ""); return BUSINESS.find(k => m.includes(k)) || null; };
export const FIELD_ERR: Record<string, string> = {
  CONFLICT: "Người khác đã sửa bản ghi này trước. Xem bản mới rồi chọn giữ bản nào.", FORBIDDEN: "Vai trò của bạn không được thực hiện thao tác này.", INVALID_RECORD: "Dữ liệu không hợp lệ.",
  INVALID_PHOTO: "Ảnh không hợp lệ hoặc quá 10 ảnh.", NEEDS_APPROVAL: "Giấy phép phải qua duyệt.", SELF_APPROVAL: "Người đề nghị không được tự duyệt giấy phép của mình.",
  LOCKED: "Bản ghi đã duyệt hoặc đã đóng, không sửa được nội dung.", NOT_FOUND: "Bản ghi không còn trên máy chủ.", REASON_REQUIRED: "Cần nhập lý do.",
};
export const uuid = () => (globalThis.crypto as any).randomUUID?.() ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));

export interface Opts { kv: Kv; rpc: Rpc | null; /** Demo: ghi thẳng, không cần máy chủ. */ direct?: boolean; who: string; uid: string; now?: () => Date }
export class FieldStore {
  private server = new Map<string, Rec>(); ops: Op[] = []; private cur = 0; private subs = new Set<() => void>(); private busy: Promise<void> | null = null; private snap: Rec[] | null = null; private seq = 0;
  state: "idle" | "syncing" | "offline" | "error" = "idle"; lastSync: Date | null = null; message = ""; storageOk = true;
  private o: Opts; constructor(o: Opts) { this.o = o; }
  get direct() { return !!this.o.direct; }
  get online() { return !!this.o.rpc; }
  private now() { return (this.o.now?.() ?? new Date()).toISOString(); }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private emit() { this.snap = null; for (const f of this.subs) f(); }
  private async keep(p: Promise<any>) { try { await p; } catch { this.storageOk = false; } }
  async init() {
    try { this.server = new Map((await this.o.kv.recs()).map(r => [r.id, r])); this.ops = (await this.o.kv.ops()).sort((a, b) => a.n - b.n); this.cur = await this.o.kv.cursor(); } catch { this.storageOk = false; }
    this.emit();
  }
  private nextN() { this.seq = Math.max(this.seq + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000)); return this.seq; }

  /** Bản đang hiển thị = bản máy chủ + các thay đổi chờ gửi. Mảng giữ nguyên tham chiếu khi chưa có thay đổi. */
  all = (): Rec[] => {
    if (this.snap) return this.snap;
    const m = new Map(this.server);
    for (const p of this.ops) {
      if (p.t === "save") { const s = m.get(p.id); m.set(p.id, { ...(s ?? { id: p.id, kind: p.kind, code: "Chờ mã", version: 0, rev: 0, created_by: this.o.uid, created_name: this.o.who, created_at: p.at }), status: p.status, data: p.data, updated_name: this.o.who, updated_at: p.at, pending: true, error: p.error ?? s?.error } as Rec); }
      else if (p.t === "delete") { const s = m.get(p.id); if (s) m.set(p.id, p.error ? { ...s, error: p.error } : { ...s, deleted: true }); }
      else { const s = m.get(p.record); if (s) m.set(p.record, { ...s, pending: true, error: p.error ?? s.error }); }
    }
    return (this.snap = [...m.values()].filter(r => !r.deleted).sort((a, b) => b.created_at.localeCompare(a.created_at)));
  };
  get = (id: string) => this.all().find(r => r.id === id);
  get pendingCount() { return this.ops.length; }
  get errors() { return this.ops.filter(o => o.error); }

  async save(r: { id?: string; kind: Kind; status: string; data: Record<string, any> }, photos: string[] = []): Promise<string> {
    const id = r.id ?? uuid(), at = this.now(), data = JSON.parse(JSON.stringify(r.data));
    if (this.direct) { this.applyDirect(id, r.kind, r.status, data, at); for (const p of photos) this.demoPhotos.set(id, [...(this.demoPhotos.get(id) || []), p]); await this.keep(this.o.kv.putRecs([this.server.get(id)!])); this.emit(); return id; }
    const last = [...this.ops].reverse().find(o => o.t === "save" && o.id === id) as any;
    if (last && !last.error && !this.busy) { last.status = r.status; last.data = data; last.at = at; await this.keep(this.o.kv.putOp(last)); }   // gộp với bản chưa gửi
    else {
      const op: Op = { n: this.nextN(), t: "save", id, kind: r.kind, status: r.status, data, base: this.server.get(id)?.version ?? 0, at };
      if (last?.error) { op.base = last.base; await this.dropOp(last); }
      this.ops.push(op); await this.keep(this.o.kv.putOp(op));
    }
    for (const p of photos) { const op: Op = { n: this.nextN(), t: "photo", id: uuid(), record: id, data: p, at }; this.ops.push(op); await this.keep(this.o.kv.putOp(op)); }
    this.emit(); void this.sync(); return id;
  }
  private demoPhotos = new Map<string, string[]>();
  private applyDirect(id: string, kind: Kind, status: string, data: any, at: string) {
    const o = this.server.get(id), yr = at.slice(0, 4), px = PREFIX[kind] + "-" + yr, dec = o && o.status !== status && ["approved", "rejected", "closed"].includes(status) && !(kind === "ptw" && status === "closed");
    const n = Math.max(0, ...[...this.server.values()].filter(r => r.code.startsWith(px)).map(r => +r.code.slice(px.length + 1) || 0)) + 1;
    this.server.set(id, { ...(o ?? { id, kind, code: `${px}-${String(n).padStart(4, "0")}`, version: 0, rev: 0, created_by: this.o.uid, created_name: this.o.who, created_at: at }), status, data, version: (o?.version ?? 0) + 1, updated_name: this.o.who, updated_at: at, ...(dec ? { decided_name: this.o.who, decided_at: at } : {}) } as Rec);
  }
  /** Nạp dữ liệu mẫu (chỉ demo). */
  async seed(rows: { kind: Kind; status: string; data: any; at: string; who?: string; id?: string }[]) { for (const r of rows) { const id = r.id ?? uuid(); this.applyDirect(id, r.kind, r.status, r.data, r.at); if (r.who) this.server.get(id)!.created_name = r.who; } await this.keep(this.o.kv.putRecs([...this.server.values()])); this.emit(); }

  /** Duyệt/không duyệt giấy phép: phải có xác nhận của máy chủ ngay, không xếp hàng chờ. */
  async decide(r: Rec, status: "approved" | "rejected", note: string) {
    const data = note.trim() ? { ...r.data, decision_note: note.trim() } : r.data;
    if (this.direct) { this.applyDirect(r.id, r.kind, status, data, this.now()); await this.keep(this.o.kv.putRecs([this.server.get(r.id)!])); this.emit(); return; }
    if (r.pending) throw new Error("Giấy phép chưa gửi lên máy chủ, chưa duyệt được.");
    if (!this.o.rpc) throw new Error("Duyệt giấy phép cần kết nối máy chủ.");
    const row = await this.o.rpc("hse_rec_save", { p_id: r.id, p_kind: r.kind, p_status: status, p_data: data, p_base: r.version });
    this.server.set(row.id, row); await this.keep(this.o.kv.putRecs([row])); this.emit();
  }
  async remove(r: Rec, reason: string) {
    if (this.direct) { const x = { ...this.server.get(r.id)!, deleted: true }; this.server.set(r.id, x); await this.keep(this.o.kv.putRecs([x])); this.emit(); return; }
    if (!this.server.has(r.id)) { for (const o of this.ops.filter(o => o.id === r.id || (o.t === "photo" && o.record === r.id))) await this.dropOp(o); this.emit(); return; }
    const op: Op = { n: this.nextN(), t: "delete", id: r.id, reason, at: this.now() }; this.ops.push(op); await this.keep(this.o.kv.putOp(op)); this.emit(); void this.sync();
  }
  async photos(id: string): Promise<string[]> {
    const local = this.ops.filter(o => o.t === "photo" && o.record === id).map((o: any) => o.data);
    if (this.direct) return this.demoPhotos.get(id) || [];
    if (!this.o.rpc || !this.server.has(id)) return local;
    return [...(await this.o.rpc("hse_photo_list", { p_record: id })).map((p: any) => p.data), ...local];
  }
  history(id: string) { return this.o.rpc ? this.o.rpc("hse_rec_history", { p_id: id }) : Promise.resolve([]); }

  /** Xử lý bản lỗi: giữ bản của tôi (ghi trên phiên bản mới nhất) hoặc bỏ. */
  async resolve(id: string, how: "mine" | "discard") {
    for (const o of this.ops.filter(o => (o.t === "photo" ? o.record : o.id) === id)) {
      if (how === "discard") await this.dropOp(o);
      else { delete o.error; if (o.t === "save") o.base = this.server.get(id)?.version ?? 0; await this.keep(this.o.kv.putOp(o)); }
    }
    this.emit(); await this.sync();
  }
  private async dropOp(o: Op) { this.ops = this.ops.filter(x => x.n !== o.n); await this.keep(this.o.kv.delOp(o.n)); }

  sync(): Promise<void> {
    if (!this.o.rpc || this.direct) return Promise.resolve();
    if (this.busy) return this.busy.then(() => (this.ops.some(o => !o.error) && this.state === "idle" ? this.sync() : undefined));
    this.state = "syncing"; this.emit();
    const run = async () => {
      try { await this.push(); await this.pull(); this.state = "idle"; this.message = ""; this.lastSync = new Date(); }
      catch (e: any) { const m = String(e?.message || e); this.message = m; this.state = /NOT_MEMBER|NOT_AUTHENTICATED|JWT|hse_/i.test(m) ? "error" : "offline"; }
    };
    this.busy = run().finally(() => { this.busy = null; this.emit(); });
    return this.busy;
  }
  private async push() {
    const rpc = this.o.rpc!; const stuck = new Set(this.ops.filter(o => o.error).map(o => (o.t === "photo" ? o.record : o.id)));
    for (const op of [...this.ops]) {
      const rid = op.t === "photo" ? op.record : op.id;
      if (op.error || stuck.has(rid) || !this.ops.includes(op)) continue;
      try {
        if (op.t === "photo") await rpc("hse_photo_save", { p_id: op.id, p_record: op.record, p_data: op.data });
        else {
          const row: Rec = op.t === "save" ? await rpc("hse_rec_save", { p_id: op.id, p_kind: op.kind, p_status: op.status, p_data: op.data, p_base: op.base }) : await rpc("hse_rec_delete", { p_id: op.id, p_reason: op.reason });
          this.server.set(row.id, row); await this.keep(this.o.kv.putRecs([row]));
          for (const x of this.ops) if (x.t === "save" && x.id === op.id && x.n > op.n) { x.base = row.version; await this.keep(this.o.kv.putOp(x)); }
        }
        await this.dropOp(op); this.emit();
      } catch (e) {
        const code = businessCode(e); if (!code) throw e;
        op.error = code; stuck.add(rid); await this.keep(this.o.kv.putOp(op)); this.emit();
      }
    }
  }
  private async pull() {
    for (let i = 0; i < 200; i++) {
      const r = await this.o.rpc!("hse_rec_pull", { p_since: this.cur, p_limit: 500 });
      for (const x of r.rows as Rec[]) { const have = this.server.get(x.id); if (!have || have.version <= x.version) this.server.set(x.id, x); }
      this.cur = Number(r.cursor); await this.keep(this.o.kv.putRecs(r.rows, this.cur)); this.emit();
      if (!r.more) return;
    }
  }
  /** Vai trò thay đổi (thấy nhiều/ít hơn trước): tải lại từ đầu, giữ hàng chờ. */
  async restart() { this.server.clear(); this.cur = 0; const ops = this.ops; await this.keep((async () => { await this.o.kv.clear(); for (const o of ops) await this.o.kv.putOp(o); })()); this.emit(); }
  /** Đăng xuất trên máy dùng chung: xóa bản lưu nếu không còn gì chờ gửi. */
  async forget() { if (this.ops.length) return false; await this.keep(this.o.kv.clear()); this.server.clear(); this.cur = 0; this.emit(); return true; }
}
export const PREFIX: Record<Kind, string> = { incident: "SC", action: "KP", inspection: "KT", ptw: "GP", contractor: "NT", gate: "RV", patrol: "TT", fireasset: "PC", drill: "DT", form: "BM" };

/** Kho IndexedDB, mỗi tài khoản một cơ sở dữ liệu riêng. */
export function idbKv(name: string): Kv {
  let dbp: Promise<IDBDatabase> | null = null;
  const db = () => (dbp ??= new Promise((ok, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { r.result.createObjectStore("recs", { keyPath: "id" }); r.result.createObjectStore("ops", { keyPath: "n" }); r.result.createObjectStore("meta"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  const tx = async <T,>(stores: string[], mode: IDBTransactionMode, f: (t: IDBTransaction) => IDBRequest | void): Promise<T> => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(stores, mode); const q = f(t); t.oncomplete = () => ok((q as any)?.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error); }); };
  return {
    recs: () => tx(["recs"], "readonly", t => t.objectStore("recs").getAll()), ops: () => tx(["ops"], "readonly", t => t.objectStore("ops").getAll()),
    cursor: async () => (await tx<number>(["meta"], "readonly", t => t.objectStore("meta").get("cursor"))) || 0,
    putRecs: (r, c) => tx(["recs", "meta"], "readwrite", t => { for (const x of r) t.objectStore("recs").put(x); if (c != null) t.objectStore("meta").put(c, "cursor"); }),
    putOp: o => tx(["ops"], "readwrite", t => { t.objectStore("ops").put(o); }), delOp: n => tx(["ops"], "readwrite", t => { t.objectStore("ops").delete(n); }),
    clear: () => tx(["recs", "ops", "meta"], "readwrite", t => { for (const s of ["recs", "ops", "meta"]) t.objectStore(s).clear(); }),
  };
}
