import test from "node:test";
import assert from "node:assert/strict";
import { normalize, ingest, deviceStatus, aggregate, buildYearInput, qc, parseCsv, simulate, demoHash, METRICS, type Device, type Reading } from "../src/lib/collect.ts";
import { seedReadings, DEMO_FACILITY } from "../src/data/collectSeed.ts";
import { defaultStore } from "../src/lib/collectStore.ts";
import { computeYear, OPTS_2023, OPTS_2024 } from "../src/lib/ghg.ts";
import { RESULT_2023, RESULT_2024 } from "../src/data/ghg.ts";

const dev = (o: Partial<Device> = {}): Device => ({ id: "d1", facilityId: "f", metric: "kwh", name: "Công tơ tổng", mode: "counter", intervalMin: 60, protocol: "http", tokenHash: demoHash("tok"), createdAt: "2026-01-01T00:00:00Z", ...o });
const ok = (d: Device, t: string) => demoHash(t) === d.tokenHash;
const near = (a: number, b: number, t: number, m: string) => assert.ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);

test("chuẩn hóa: counter (chênh lệch), delta, rate (kW × giờ); đồng hồ về 0 bị bỏ", () => {
  assert.equal(normalize({ mode: "counter", metric: "kwh", intervalMin: 60, lastCounter: 100 }, 130).delta, 30);
  assert.equal(normalize({ mode: "counter", metric: "kwh", intervalMin: 60, lastCounter: 100 }, 50).delta, null);
  assert.equal(normalize({ mode: "counter", metric: "kwh", intervalMin: 60 }, 50).delta, null);
  assert.equal(normalize({ mode: "delta", metric: "kwh", intervalMin: 60 }, 12).delta, 12);
  assert.equal(normalize({ mode: "delta", metric: "kwh", intervalMin: 60 }, -1).delta, null);
  assert.equal(normalize({ mode: "rate", metric: "kwh", intervalMin: 15 }, 400).delta, 100);       // 400 kW × 0,25 h
  assert.equal(normalize({ mode: "rate", metric: "coal", intervalMin: 60 }, 500).delta, 0.5);       // 500 kg/h → 0,5 tấn
});

test("ingest: kiểm token, thiết bị, ts tương lai, trùng ts, thứ tự, đồng hồ tích lũy", () => {
  const now = new Date("2026-06-01T12:00:00Z");
  const d = dev({ lastCounter: 1000 });
  assert.equal(ingest({ device_id: "d1", token: "sai", readings: [{ ts: "2026-06-01T10:00:00Z", value: 1010 }] }, d, ok, now).rejected[0].reason, "token sai");
  assert.equal(ingest({ device_id: "x", token: "tok", readings: [{ ts: "2026-06-01T10:00:00Z", value: 1 }] }, undefined, ok, now).rejected[0].reason, "thiết bị không tồn tại");
  const r = ingest({ device_id: "d1", token: "tok", readings: [
    { ts: "2026-06-01T11:00:00Z", value: 1050 }, { ts: "2026-06-01T10:00:00Z", value: 1030 },   // không theo thứ tự → được sắp lại
    { ts: "2026-06-01T10:00:00Z", value: 1031 },                                              // trùng ts
    { ts: "2026-06-01T13:00:00Z", value: 1100 },                                              // tương lai (> 10 phút)
    { ts: "không-phải-ngày", value: 5 }] }, d, ok, now);
  assert.deepEqual(r.accepted.map(x => x.delta), [30, 20]);
  assert.equal(r.lastCounter, 1050);
  assert.deepEqual(r.rejected.map(x => x.reason).sort(), ["trùng ts trong lô", "ts không hợp lệ", "ts ở tương lai"].sort());
  assert.equal(ingest({ device_id: "d1", token: "tok", readings: [] }, d, ok, now).rejected[0].reason, "không có số đọc");
});

test("trạng thái thiết bị theo chu kỳ", () => {
  const now = new Date("2026-06-01T12:00:00Z");
  assert.equal(deviceStatus({ intervalMin: 60 }, now), "chưa có dữ liệu");
  assert.equal(deviceStatus({ intervalMin: 60, lastSeen: "2026-06-01T10:00:00Z" }, now), "trực tuyến");     // 2 giờ ≤ 2,5 chu kỳ
  assert.equal(deviceStatus({ intervalMin: 60, lastSeen: "2026-06-01T08:00:00Z" }, now), "mất kết nối");
  assert.equal(deviceStatus({ intervalMin: 1, lastSeen: "2026-06-01T11:40:00Z" }, now), "mất kết nối");      // tối thiểu 15 phút
});

test("gộp tháng: nhập tay, IoT đủ độ phủ thắng, IoT thiếu thì dùng nhập tay + cảnh báo", () => {
  const R = (r: Partial<Reading>): Reading => ({ id: Math.random().toString(), facilityId: "f", metric: "kwh", value: 0, source: "manual", ...r } as Reading);
  const rs: Reading[] = [R({ period: "2026-02", value: 1000 }), R({ period: "2026-03", value: 1100 })];
  // Tháng 2/2026 (28 ngày × 24 = 672 giờ): IoT 672 số đọc 1 giờ, mỗi số 1,5 kWh = 1008 → thắng nhập tay (1000), lệch 0,8 %
  for (let i = 0; i < 672; i++) rs.push(R({ source: "iot", deviceId: "d1", ts: new Date(Date.UTC(2026, 1, 1, i)).toISOString(), value: 1.5 }));
  // Tháng 3: IoT chỉ 100 giờ → phủ 13 % → dùng nhập tay
  for (let i = 0; i < 100; i++) rs.push(R({ source: "iot", deviceId: "d1", ts: new Date(Date.UTC(2026, 2, 1, i)).toISOString(), value: 2 }));
  const a = aggregate(rs, "kwh", 2026, { d1: 60 });
  assert.equal(a.months["2026-02"].source, "iot"); near(a.months["2026-02"].value!, 1008, 1e-9, "IoT tháng 2"); assert.ok((a.months["2026-02"].coverage ?? 0) > 0.99);
  assert.equal(a.months["2026-03"].source, "manual"); assert.equal(a.months["2026-03"].value, 1100);
  assert.ok(a.months["2026-03"].flags.some(f => /IoT chỉ phủ 13 %/.test(f)));
  assert.equal(a.filled, 2); assert.equal(a.total, 2108); assert.ok(a.flags.some(f => /thiếu 10 tháng/.test(f)));
  // nhập tay: giá trị mới nhất của tháng thay thế, không cộng dồn
  const b = aggregate([R({ period: "2026-05", value: 5 }), R({ period: "2026-05", value: 7 })], "kwh", 2026);
  assert.equal(b.months["2026-05"].value, 7);
});

test("số năm được ưu tiên; cảnh báo khi cộng tháng lệch > 2 %", () => {
  const R = (period: string, value: number): Reading => ({ id: period, facilityId: "f", metric: "coal", period, value, source: "import" });
  const a = aggregate([...Array.from({ length: 12 }, (_, i) => R(`2023-${String(i + 1).padStart(2, "0")}`, 100)), R("2023", 1300)], "coal", 2023);
  assert.equal(a.total, 1300); assert.ok(a.flags.some(f => /lệch số năm/.test(f)));
});

test("dữ liệu mẫu → kiểm kê tự tính trùng báo cáo KNK 2023 và 2024", () => {
  const rs = seedReadings();
  const y23 = buildYearInput(rs, DEMO_FACILITY.params["2023"], 2023), r23 = computeYear(y23.input, OPTS_2023);
  near(r23.total, RESULT_2023.total, 3, "tổng 2023"); near(r23.scope2, RESULT_2023.scope2, 0.5, "phạm vi 2 2023"); assert.equal(y23.missing.length, 0);
  const y24 = buildYearInput(rs, DEMO_FACILITY.params["2024"], 2024), r24 = computeYear(y24.input, OPTS_2024);
  near(r24.total, RESULT_2024.total, 1.5, "tổng 2024"); assert.equal(y24.missing.length, 0);
  const y25 = buildYearInput(rs, DEMO_FACILITY.params["2025"], 2025);
  assert.deepEqual(y25.missing.sort(), ["Than lò hơi, lò sấy", "Điện mua lưới", "Sản lượng thành phẩm"].sort());
  assert.equal(defaultStore().readings.length, rs.length);
});

test("QC: bất thường theo tháng và tháng thiếu", () => {
  const R = (m: number, v: number): Reading => ({ id: String(m), facilityId: "f", metric: "kwh", period: `2026-${String(m).padStart(2, "0")}`, value: v, source: "manual" });
  const issues = qc([R(1, 100), R(2, 110), R(3, 105), R(4, 100), R(5, 900), R(6, 0)], 2026, new Date("2026-12-31"));
  assert.ok(issues.some(i => i.period === "2026-05" && /gấp 8\.6 lần/.test(i.text)));
  assert.ok(issues.some(i => i.period === "2026-06" && /bằng 0/.test(i.text)));
  const fut = qc([R(1, 1), R(2, 1), R(3, 1)], 2026, new Date("2026-02-15"));
  assert.ok(fut.some(i => i.period === "2026-03" && /tương lai/.test(i.text)));
});

test("CSV: đổi đơn vị, số kiểu Việt, báo lỗi từng dòng", () => {
  const { rows, errors } = parseCsv("chỉ tiêu;kỳ;giá trị;đơn vị\nkwh;2026-01;1,5;MWh\ncoal;2026-02;1500;kg\nkwh;2026/03;5\nfoo;2026-01;1\nkwh;2026-04;abc\nwater;2026-05;120.000;lít\n# ghi chú\nkwh;2026-06;10;hp");
  assert.deepEqual(rows.map(r => [r.metric, r.period, r.value]), [["kwh", "2026-01", 1500], ["coal", "2026-02", 1.5], ["water", "2026-05", 120]]);
  assert.equal(errors.length, 4);
  assert.ok(errors.some(e => /YYYY-MM/.test(e.text)) && errors.some(e => /không có trong danh mục/.test(e.text)) && errors.some(e => /không phải số/.test(e.text)) && errors.some(e => /đơn vị/.test(e.text)));
});

test("mô phỏng thiết bị → ingest → tổng tháng hợp lý", () => {
  const d = dev({ mode: "counter" });
  const sim = simulate(d, new Date("2026-03-01T00:00:00Z"), 24 * 31, 12000, 7);
  assert.equal(sim.length, 24 * 31);
  const r = ingest({ device_id: "d1", token: "tok", readings: sim }, d, ok, new Date("2026-06-01"));
  assert.equal(r.accepted.length, sim.length - 1);                     // số đọc đầu tiên chỉ đặt mốc
  const total = r.accepted.reduce((s, x) => s + x.delta, 0);
  assert.ok(total > 12000 * 24 * 31 * 0.8 && total < 12000 * 24 * 31 * 1.2, String(total));
  assert.ok(METRICS.every(m => m.key && m.unit));
});
