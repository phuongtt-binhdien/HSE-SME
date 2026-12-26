// Sổ ghi hiện trường: chạy migration thật trên PGlite, nhiều "máy" cùng đồng bộ qua các hàm hse_*.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { FieldStore, memKv, type Kv, type Rpc } from "../src/lib/fieldStore.ts";
import { DocSync, type Ls } from "../src/lib/docSync.ts";

const sql = (f: string) => readFileSync(new URL("../supabase/migrations/" + f, import.meta.url), "utf8");
const id = (n: number) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;
const U = { adm: id(1), hse: id(2), staff: id(3), staff2: id(4), guard: id(5), out: id(6), viewer: id(7) };
async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to authenticated;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    ${Object.entries(U).map(([k, v]) => `insert into auth.users values ('${v}', '${k}@x.vn');`).join("")}`);
  await db.exec(sql("20261121000000_hse_accounts_credits.sql")); await db.exec(sql("20261226000000_hse_field_ops.sql"));
  await db.exec(`insert into public.hse_admins values ('${U.adm}')`);
  // tuần tự hóa: PGlite một kết nối, phải đặt danh tính trước từng lệnh; chạy bằng vai trò authenticated như PostgREST
  let chain: Promise<any> = Promise.resolve();
  const net = { down: false, loseReply: false };
  const rpcAs = (uid: string): Rpc => (fn, args = {}) => { const p = chain.then(async () => {
    if (net.down) throw new Error("Failed to fetch");
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid}', false); set role authenticated;`);
    const ks = Object.keys(args); const r = await db.query(`select * from public.${fn}(${ks.map((k, i) => `${k} => $${i + 1}`).join(", ")})`, ks.map(k => (typeof args[k] === "object" && args[k] !== null ? JSON.stringify(args[k]) : args[k])));
    await db.exec("reset role"); if (net.loseReply) { net.loseReply = false; throw new Error("Failed to fetch"); }
    const rows = r.rows as any[]; return rows.length === 1 && Object.keys(rows[0]).length === 1 && fn in rows[0] ? rows[0][fn] : rows;
  }); chain = p.catch(() => db.exec("reset role").catch(() => {})); return p; };
  for (const [k, u] of Object.entries(U)) await rpcAs(u)("hse_ensure_profile", { p_name: "Tên " + k });
  for (const [u, r] of [[U.hse, "hse"], [U.staff, "staff"], [U.staff2, "staff"], [U.guard, "guard"], [U.viewer, "viewer"]]) await rpcAs(U.adm)("hse_admin_set_member", { p_user: u, p_role: r, p_dept: "" });
  const store = async (uid: string, kv: Kv = memKv()) => { const s = new FieldStore({ kv, rpc: rpcAs(uid), who: "Máy", uid }); await s.init(); await s.sync(); return s; };
  return { db, rpcAs, store, net };
}
const settle = async (...s: FieldStore[]) => { for (const x of s) await x.sync(); };

test("bảng không đọc/ghi trực tiếp được; người chưa cấp vai trò không lấy được dữ liệu", async () => {
  const { db, rpcAs } = await setup();
  await db.exec("set role authenticated");
  for (const t of ["hse_records", "hse_members", "hse_photos", "hse_docs", "hse_record_log"]) await assert.rejects(db.query(`select * from public.${t}`), /permission denied/);
  await assert.rejects(db.query("select public.hse_uname()"), /permission denied/);
  await db.exec("reset role; set role anon"); await assert.rejects(db.query("select public.hse_rec_pull(0)"), /permission denied/); await db.exec("reset role");
  await assert.rejects(rpcAs(U.out)("hse_rec_pull", { p_since: 0 }), /NOT_MEMBER/); await assert.rejects(rpcAs(U.out)("hse_doc_pull"), /NOT_MEMBER/);
  await assert.rejects(rpcAs(U.hse)("hse_admin_set_member", { p_user: U.hse, p_role: "manager" }), /FORBIDDEN/);
  assert.equal((await rpcAs(U.out)("hse_me")).role, null); assert.equal((await rpcAs(U.adm)("hse_me")).role, "manager");
});
test("ghi trên máy này, máy khác thấy; mã số do máy chủ cấp, không trùng", async () => {
  const { store } = await setup(); const a = await store(U.staff), b = await store(U.staff2), h = await store(U.hse);
  await Promise.all([a.save({ kind: "incident", status: "open", data: { desc: "A" } }), b.save({ kind: "incident", status: "open", data: { desc: "B" } })]); await settle(a, b, h);
  const codes = h.all().map(r => r.code).sort(); assert.equal(codes.length, 2); assert.equal(new Set(codes).size, 2); assert.match(codes[0], /^SC-\d{4}-0001$/); assert.equal(a.pendingCount, 0);
});
test("mất mạng: ghi vào hàng chờ, còn sau khi mở lại ứng dụng, có mạng thì gửi", async () => {
  const { store, net } = await setup(); const kv = memKv(); const a = await store(U.staff, kv), h = await store(U.hse);
  net.down = true; const rid = await a.save({ kind: "incident", status: "open", data: { desc: "offline" } }, ["data:image/jpeg;base64,AAAA"]); await a.sync();
  assert.equal(a.state, "offline"); assert.equal(a.pendingCount, 2); assert.equal(a.get(rid)!.pending, true);
  net.down = false; const a2 = await store(U.staff, kv); assert.equal(a2.pendingCount, 0); assert.match(a2.get(rid)!.code, /^SC-/);
  await h.sync(); assert.equal(h.get(rid)!.data.desc, "offline"); assert.deepEqual(await h.photos(rid), ["data:image/jpeg;base64,AAAA"]);
});
test("mất phản hồi sau khi máy chủ đã ghi: gửi lại không tạo trùng", async () => {
  const { store, net, db } = await setup(); const a = await store(U.staff); net.loseReply = true;
  await a.save({ kind: "incident", status: "open", data: { desc: "x" } }); await a.sync(); await a.sync();
  assert.equal(a.pendingCount, 0); assert.equal(((await db.query("select count(*)::int n from public.hse_records")).rows[0] as any).n, 1);
});
test("hai người sửa cùng bản ghi: bản sau báo xung đột, không ghi đè; người dùng chọn", async () => {
  const { store } = await setup(); const h = await store(U.hse), m = await store(U.adm);
  const rid = await h.save({ kind: "fireasset", status: "ok", data: { tag: "B01", zone: "Kho" } }); await settle(h, m);
  await h.save({ id: rid, kind: "fireasset", status: "ok", data: { tag: "B01", zone: "Xưởng" } }); await h.sync();
  await m.save({ id: rid, kind: "fireasset", status: "fault", data: { tag: "B01", zone: "Kho" } }); await m.sync();
  assert.equal(m.errors[0].error, "CONFLICT"); await h.sync(); assert.equal(h.get(rid)!.data.zone, "Xưởng");
  await m.resolve(rid, "mine"); assert.equal(m.errors.length, 0); await h.sync(); assert.equal(h.get(rid)!.status, "fault");
});
test("giấy phép làm việc: không tạo sẵn 'đã duyệt', không tự duyệt, công nhân không duyệt được, nội dung khóa sau duyệt", async () => {
  const { store, rpcAs } = await setup(); const a = await store(U.staff), h = await store(U.hse), m = await store(U.adm);
  await assert.rejects(rpcAs(U.hse)("hse_rec_save", { p_id: id(50), p_kind: "ptw", p_status: "approved", p_data: {}, p_base: 0 }), /NEEDS_APPROVAL/);
  const p = await a.save({ kind: "ptw", status: "requested", data: { task: "Hàn" } }); await settle(a, h, m);
  await assert.rejects(a.decide(a.get(p)!, "approved", ""), /FORBIDDEN/);
  await assert.rejects(rpcAs(U.hse)("hse_rec_save", { p_id: p, p_kind: "ptw", p_status: "approved", p_data: { task: "Việc khác" }, p_base: 1 }), /LOCKED/);
  await assert.rejects(rpcAs(U.hse)("hse_rec_save", { p_id: p, p_kind: "ptw", p_status: "requested", p_data: { task: "Việc khác" }, p_base: 1 }), /FORBIDDEN/);
  await h.decide(h.get(p)!, "approved", "Có người canh lửa"); assert.equal(h.get(p)!.decided_name, "Tên hse"); await a.sync();
  await a.save({ id: p, kind: "ptw", status: "approved", data: { task: "Sửa" } }); await a.sync(); assert.equal(a.errors[0].error, "LOCKED"); await a.resolve(p, "discard");
  const r = a.get(p)!; await a.save({ id: p, kind: "ptw", status: "closed", data: { ...r.data, close_note: "Xong" } }); await a.sync(); assert.equal(a.errors.length, 0); assert.equal(a.get(p)!.status, "closed"); assert.equal(a.get(p)!.decided_name, "Tên hse");
  const own = await h.save({ kind: "ptw", status: "requested", data: { task: "Tự xin" } }); await h.sync(); await assert.rejects(h.decide(h.get(own)!, "approved", ""), /SELF_APPROVAL/);
  await m.sync(); await m.decide(m.get(own)!, "approved", ""); assert.equal(m.get(own)!.status, "approved");
});
test("vai trò: bảo vệ chỉ thấy sổ cổng và việc của mình; người xem không ghi; công nhân không đóng việc khắc phục", async () => {
  const { store } = await setup(); const a = await store(U.staff), g = await store(U.guard), v = await store(U.viewer), h = await store(U.hse), a2 = await store(U.staff2);
  const inc = await a.save({ kind: "incident", status: "open", data: { desc: "kín" } }); await a.sync();
  const gate = await g.save({ kind: "gate", status: "inside", data: { name: "Khách" } }); await settle(g, v, h);
  assert.equal(g.get(inc), undefined); assert.ok(v.get(inc)); assert.ok(g.get(gate));
  await v.save({ kind: "incident", status: "open", data: {} }); await v.sync(); assert.equal(v.errors[0].error, "FORBIDDEN");
  const act = await h.save({ kind: "action", status: "open", data: { what: "Vá rò", due: "2027-01-05" } }); await settle(h, a2);
  await a2.save({ id: act, kind: "action", status: "done", data: { what: "Vá rò", due: "2027-01-05", result: "Đã vá" } }); await a2.sync(); assert.equal(a2.errors.length, 0);
  await a2.save({ id: act, kind: "action", status: "done", data: { what: "Vá rò", due: "2028-01-05", result: "Đã vá" } }); await a2.sync(); assert.equal(a2.errors[0].error, "FORBIDDEN"); await a2.resolve(act, "discard");
  await a2.save({ id: act, kind: "action", status: "closed", data: a2.get(act)!.data }); await a2.sync(); assert.equal(a2.errors[0].error, "FORBIDDEN");
  await h.sync(); await h.save({ id: act, kind: "action", status: "closed", data: h.get(act)!.data }); await h.sync(); assert.equal(h.get(act)!.decided_name, "Tên hse");
});
test("xóa cần lý do và quyền; máy khác mất bản ghi; nhật ký giữ đủ", async () => {
  const { store, rpcAs } = await setup(); const a = await store(U.staff), h = await store(U.hse); const rid = await a.save({ kind: "incident", status: "open", data: { desc: "nhầm" } }); await settle(a, h);
  await assert.rejects(rpcAs(U.staff)("hse_rec_delete", { p_id: rid, p_reason: "x" }), /FORBIDDEN/); await assert.rejects(rpcAs(U.hse)("hse_rec_delete", { p_id: rid, p_reason: " " }), /REASON_REQUIRED/);
  await h.remove(h.get(rid)!, "Nhập nhầm"); await settle(h, a); assert.equal(a.get(rid), undefined); const log = await h.history(rid); assert.equal(log.length, 2); assert.match(log[0].action, /Nhập nhầm/);
});
test("ảnh: chỉ nhận JPEG, tối đa 400 KB; người không đọc được bản ghi thì không xem được ảnh", async () => {
  const { store, rpcAs } = await setup(); const a = await store(U.staff); const rid = await a.save({ kind: "incident", status: "open", data: {} }); await a.sync();
  for (const bad of ["data:text/html;base64,AAAA", "javascript:1", "data:image/jpeg;base64," + "A".repeat(400001)]) await assert.rejects(rpcAs(U.staff)("hse_photo_save", { p_id: id(60), p_record: rid, p_data: bad }), /INVALID_PHOTO/);
  await assert.rejects(rpcAs(U.guard)("hse_photo_list", { p_record: rid }), /FORBIDDEN/); await assert.rejects(rpcAs(U.out)("hse_photo_list", { p_record: rid }), /FORBIDDEN/);
});
test("tải theo trang: 1.200 bản ghi về đủ, lần sau chỉ lấy phần mới", async () => {
  const { store, db } = await setup();
  await db.exec(`insert into public.hse_records (id, kind, code, status, data, rev) select gen_random_uuid(), 'gate', 'RV-X-' || g, 'left', '{}', nextval('public.hse_rev_seq') from generate_series(1, 1200) g`);
  const h = await store(U.hse); assert.equal(h.all().length, 1200); await h.save({ kind: "gate", status: "inside", data: {} }); await h.sync(); assert.equal(h.all().length, 1201);
});
test("số liệu dùng chung: máy đầu đẩy lên, máy sau nhận; xung đột giữ bản máy chủ và cất bản của máy", async () => {
  const { rpcAs } = await setup(); const ls = (): Ls & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, get: k => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
  const l1 = ls(), l2 = ls(), l3 = ls(), K = "hse-chem-v1"; const d1 = new DocSync(l1, rpcAs(U.hse), true), d2 = new DocSync(l2, rpcAs(U.adm), true), d3 = new DocSync(l3, rpcAs(U.staff), false);
  l1.set(K, `[{"q":1}]`); await d1.sync(); assert.equal(d1.error, ""); await d2.sync(); assert.equal(l2.get(K), `[{"q":1}]`); await d3.sync(); assert.equal(l3.get(K), `[{"q":1}]`);
  l1.set(K, `[{"q":2}]`); d1.touched(K); await d1.sync(); l2.set(K, `[{"q":9}]`); d2.touched(K); await d2.sync();
  assert.equal(l2.get(K), `[{"q":2}]`); assert.equal(l2.get("hse-conflict-" + K), `[{"q":9}]`); assert.deepEqual(d2.conflicts, [K]);
  await assert.rejects(rpcAs(U.staff)("hse_doc_save", { p_key: K, p_value: [], p_base: 2 }), /FORBIDDEN/); assert.equal(d3.touched(K), false);
});
test("migration chạy lại lần hai không lỗi, không mất dữ liệu", async () => {
  const { store, db } = await setup(); const a = await store(U.staff); await a.save({ kind: "incident", status: "open", data: { desc: "giữ" } }); await a.sync();
  await db.exec(sql("20261226000000_hse_field_ops.sql")); const h = await store(U.hse); assert.equal(h.all()[0].data.desc, "giữ");
});
