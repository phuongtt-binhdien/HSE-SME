// Quy tắc nghiệp vụ hiện trường: điều kiện vào cổng, giấy phép, đến hạn PCCC, bảng kiểm tra.
import test from "node:test";
import assert from "node:assert/strict";
import { KINDS, TEMPLATES, ZONES, problems, entryBlock, todo, derive, nextCheck, demoSeed, legacy, localDT } from "../src/data/field.ts";
import { FieldStore, memKv, PREFIX } from "../src/lib/fieldStore.ts";
import { csvOf } from "../src/field/print.ts";
import { readFileSync } from "node:fs";
const R = (kind: any, status: string, data: any, x: any = {}) => ({ id: x.id ?? Math.random().toString(36), kind, code: "X", status, data, version: 1, rev: 1, created_name: "", created_at: "2026-12-01T00:00:00Z", updated_name: "", updated_at: "2026-12-01T00:00:00Z", ...x });
const NOW = "2026-12-26T10:00";

test("cổng: nhà thầu chưa huấn luyện, hết hạn hoặc bị cấm thì không cho vào", () => {
  assert.match(entryBlock(undefined, "2026-12-26")!, /Chưa có hồ sơ/); assert.match(entryBlock(R("contractor", "active", {}), "2026-12-26")!, /Chưa huấn luyện/);
  assert.match(entryBlock(R("contractor", "active", { training_until: "2026-12-25" }), "2026-12-26")!, /hết hiệu lực 25\/12\/2026/); assert.equal(entryBlock(R("contractor", "active", { training_until: "2026-12-26" }), "2026-12-26"), null);
  assert.match(entryBlock(R("contractor", "blocked", { training_until: "2027-12-26" }), "2026-12-26")!, /bị cấm/);
});
test("giấy phép: hàn cắt cần người canh lửa; không gian hạn chế cần đo khí và người trực; tối đa 24 giờ", () => {
  const b = { task: "a", zone: ZONES[0], company: "b", leader: "c", people: 2, from: "2026-12-26T08:00", to: "2026-12-26T17:00", hazards: ["Điện"], measures: ["Thông gió"] };
  assert.deepEqual(problems("ptw", b), []); assert.match(problems("ptw", { ...b, hazards: ["Hàn cắt, sinh lửa"] }).join(), /canh lửa/); assert.equal(problems("ptw", { ...b, hazards: ["Không gian hạn chế"] }).length, 3);
  assert.match(problems("ptw", { ...b, to: "2026-12-26T07:00" }).join(), /sau giờ bắt đầu/); assert.match(problems("ptw", { ...b, to: "2026-12-28T07:00" }).join(), /24 giờ/);
});
test("đóng sự cố cần nguyên nhân và biện pháp; báo xong việc khắc phục cần kết quả", () => {
  const i = { type: "Cận nguy", severity: "Nhẹ", zone: ZONES[0], at: NOW, desc: "x" }; assert.deepEqual(problems("incident", i, "open"), []); assert.equal(problems("incident", i, "closed").length, 2);
  assert.match(problems("action", { what: "a", zone: ZONES[0], owner: "b", due: "2026-12-30" }, "done").join(), /kết quả/);
});
test("PCCC: đến hạn tính từ lượt kiểm tra gần nhất; kiểm tra không đạt thì chuyển hỏng", () => {
  const a = R("fireasset", "ok", { tag: "B1", type: "Bình bột", check_days: 30, last_check: "2026-11-01" }, { id: "a" }); assert.equal(nextCheck(a as any), "2026-12-01"); assert.equal(todo([a as any], NOW).fire[0].level, "over");
  const ok = R("inspection", "done", { asset_id: "a", at: "2026-12-20T08:00", items: [{ t: "x", v: "ok" }] }, { created_at: "2026-12-20T01:00:00Z" }); assert.equal(todo(derive([a, ok] as any), NOW).fire.length, 0);
  const bad = R("inspection", "done", { asset_id: "a", at: "2026-12-21T08:00", items: [{ t: "x", v: "fail" }] }, { created_at: "2026-12-21T01:00:00Z" }); assert.equal(derive([a, ok, bad] as any)[0].status, "fault");
  assert.equal(derive([{ ...a, updated_at: "2026-12-22T00:00:00Z" }, bad] as any)[0].status, "ok", "sửa xong sau lượt kiểm tra thì theo danh mục");
});
test("việc hôm nay: giấy phép hết giờ chưa đóng, khách vào từ hôm trước, việc quá hạn", () => {
  const t = todo([R("ptw", "approved", { to: "2026-12-26T09:00" }), R("ptw", "approved", { to: "2026-12-26T12:00" }), R("gate", "inside", { in_at: "2026-12-25T09:00" }), R("action", "open", { due: "2026-12-20" }), R("action", "open", { due: "2027-02-20" })] as any, NOW);
  assert.deepEqual([t.ptwOver.length, t.ptwLive.length, t.overnight.length, t.actions.length], [1, 1, 1, 1]);
});
test("danh mục hợp lệ: khu vực của bảng kiểm tra có trong danh sách; tiền tố và trạng thái khớp migration", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261226000000_hse_field_ops.sql", import.meta.url), "utf8");
  for (const t of TEMPLATES) { assert.ok(!t.zone || ZONES.includes(t.zone), t.id); assert.ok(t.items.length >= 2); } assert.equal(new Set(TEMPLATES.map(t => t.id)).size, TEMPLATES.length);
  for (const [k, p] of Object.entries(PREFIX)) assert.ok(sql.includes(`when '${k}' then '${p}'`), k);
  for (const [k, d] of Object.entries(KINDS)) { const m = sql.match(new RegExp(`when '${k}' then p_status in \\(([^)]*)\\)`))!; assert.deepEqual(Object.keys(d.status).sort(), m[1].split(",").map(s => s.trim().replace(/'/g, "")).sort(), k); }
});
test("CSV không chạy công thức Excel", () => { assert.ok(csvOf("contractor", [R("contractor", "active", { name: "=HYPERLINK(1)", company: "a\"b" }) as any]).includes(`"'=HYPERLINK(1)";"a""b"`)); });
test("demo: dữ liệu mẫu hợp lệ, mã không trùng, Dashboard đọc được", async () => {
  const s = new FieldStore({ kv: memKv(), rpc: null, direct: true, who: "Demo", uid: "demo" }); await s.init(); const rows = demoSeed(new Date()); await s.seed(rows);
  for (const r of rows) if (r.kind !== "inspection") assert.deepEqual(problems(r.kind, r.data), [], r.kind); assert.equal(new Set(s.all().map(r => r.code)).size, rows.length);
  const l = legacy(s.all(), localDT().slice(0, 10)); assert.equal(l.contractors.filter(c => c.status === "inside").length, 1); assert.equal(l.contractors.filter(c => c.status === "pending").length, 1);
});
