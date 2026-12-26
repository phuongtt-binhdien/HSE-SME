import test from "node:test";
import assert from "node:assert/strict";
import { validateBackup } from "../src/lib/storageNs.ts";

test("kiểm tra tệp sao lưu: cấu trúc, khóa, JSON, kích thước", () => {
  const ok = { app: "hse-platform", v: 1, mode: "prod", exportedAt: "x", data: { "hse-ghg-inputs-v2": "{\"a\":1}", "hse_ktmt_done_v1": "{}" } };
  assert.equal(validateBackup(ok), null);
  assert.match(validateBackup(null)!, /Không phải/);
  assert.match(validateBackup({ ...ok, app: "khác" })!, /Không phải/);
  assert.match(validateBackup({ ...ok, v: 2 })!, /Không phải/);
  assert.match(validateBackup({ ...ok, data: null })!, /thiếu/);
  assert.match(validateBackup({ ...ok, data: { "evil-key": "{}" } })!, /Khóa không hợp lệ/);
  assert.match(validateBackup({ ...ok, data: { "hse-binhdien-auth": "{}" } })!, /Khóa không hợp lệ/);      // không nhập phiên đăng nhập
  assert.match(validateBackup({ ...ok, data: { "hse-x": 5 } })!, /không phải chuỗi/);
  assert.match(validateBackup({ ...ok, data: { "hse-x": "{hỏng" } })!, /JSON/);
  assert.match(validateBackup({ ...ok, data: { "hse-x": JSON.stringify("a".repeat(100)) } }, 50)!, /quá lớn/);
});
