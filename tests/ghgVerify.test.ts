import test from "node:test";
import assert from "node:assert/strict";
import { verify, summary, appConstants } from "../src/lib/ghgVerify.ts";
import { SIGNING, PRINTED_NOTES } from "../src/data/ghgPrinted.ts";

test("đối chiếu 2 báo cáo KNK: mọi phép tính khớp số in, trừ các chỗ bản thân báo cáo lệch", () => {
  const c = verify(), s = summary(c);
  const bad = s.bad.map(x => x.id);
  console.log(s.total, "kiểm tra;", bad.join(", ") || "không có lệch");
  // Lệch đã biết trong báo cáo N23: tổng than theo tháng 3.541 t so với Bảng 3.3 (3.538,6) và 3.539 in; DO hàng tháng cộng 2.760 / 89.290 so với 2.762 / 89.289
  const known = new Set(["n23-coal-m2", "n23-coal-m", "n23-doG", "n23-doV"]);
  for (const id of bad) assert.ok(known.has(id), `lệch không lường trước: ${id}`);
  assert.ok(s.ok >= s.total - 4);
});
test("hằng số RESULT_*/ACTIVITY_* trong app khớp số in", () => { for (const x of appConstants()) assert.equal(x.ok, true, x.label); });
test("metadata ký lại và ghi chú báo cáo", () => {
  assert.equal(SIGNING.N23.inventoryYear, 2023); assert.equal(SIGNING.N24.inventoryYear, 2024);
  assert.ok(PRINTED_NOTES.length >= 8);
});

import { computeYear, OPTS_2024 } from "../src/lib/ghg.ts";
import { ACTIVITY_2025_KTMT } from "../src/data/ghg.ts";
test("Số liệu KTMT 2025 chạy qua phương pháp KNK 2024 cho 18.978,29 tCO₂e như báo cáo KTMT", () => {
  const r = computeYear(ACTIVITY_2025_KTMT, OPTS_2024), by = Object.fromEntries(r.rows.map(x => [x.key, x.co2e]));
  const near = (a: number, b: number, t: number, m: string) => assert.ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
  near(by.coal, 12111.0, 1.5, "than"); near(by.doVeh, 314.3, 0.5, "DO"); near(by.gasoline, 9.23, 0.1, "xăng"); near(by.ref, 6.23, 0.01, "R32");
  near(by.ww, 2.56, 0.05, "nước thải"); near(by.elec, 6534.96, 0.1, "điện"); near(r.total, 18978.29, 3, "tổng");
});
