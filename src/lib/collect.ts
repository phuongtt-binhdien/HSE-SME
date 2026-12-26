// Thu thập số liệu môi trường cho nhiều cơ sở: nhập tay theo tháng/năm, nhập CSV, thiết bị IoT (HTTP/MQTT/Modbus qua cổng).
// Mọi hàm ở đây là thuần (không DOM, không mạng) để dùng chung cho giao diện, kiểm thử và Edge Function.
import type { YearInput } from "./ghg.ts";
import { EMPTY_YEAR } from "./ghg.ts";

export type Source = "iot" | "manual" | "csv" | "import";
export type Mode = "counter" | "delta" | "rate";   // counter: số đọc tích lũy của đồng hồ; delta: lượng trong chu kỳ; rate: công suất/lưu lượng tức thời
export interface MetricDef { key: string; label: string; unit: string; agg: "sum"; feeds: keyof YearInput | null; spike: number; units?: Record<string, number>; rateUnit?: string; rateToPerHour?: number }
/** Danh mục chỉ tiêu; feeds = trường của YearInput (kiểm kê KNK) mà tổng năm được nạp vào. */
export const METRICS: MetricDef[] = [
  { key: "kwh", label: "Điện mua lưới", unit: "kWh", agg: "sum", feeds: "kwh", spike: 2.5, units: { kwh: 1, mwh: 1000, gwh: 1e6 }, rateUnit: "kW", rateToPerHour: 1 },
  { key: "coal", label: "Than lò hơi, lò sấy", unit: "tấn", agg: "sum", feeds: "coal", spike: 3, units: { "tấn": 1, t: 1, ton: 1, kg: 0.001 }, rateUnit: "kg/h", rateToPerHour: 0.001 },
  { key: "biomass", label: "Sinh khối", unit: "tấn", agg: "sum", feeds: "biomass", spike: 3, units: { "tấn": 1, t: 1, kg: 0.001 }, rateUnit: "kg/h", rateToPerHour: 0.001 },
  { key: "doVeh", label: "Dầu DO xe nâng, xe tải", unit: "lít", agg: "sum", feeds: "doVeh", spike: 3, units: { "lít": 1, l: 1, m3: 1000, "m³": 1000 }, rateUnit: "L/h", rateToPerHour: 1 },
  { key: "doGen", label: "Dầu DO máy phát", unit: "lít", agg: "sum", feeds: "doGen", spike: 4, units: { "lít": 1, l: 1 }, rateUnit: "L/h", rateToPerHour: 1 },
  { key: "gasoline", label: "Xăng", unit: "lít", agg: "sum", feeds: "gasoline", spike: 3, units: { "lít": 1, l: 1 } },
  { key: "water", label: "Nước cấp", unit: "m³", agg: "sum", feeds: null, spike: 3, units: { "m³": 1, m3: 1, "lít": 0.001, l: 0.001 }, rateUnit: "m³/h", rateToPerHour: 1 },
  { key: "wastewater", label: "Nước thải xả ra", unit: "m³", agg: "sum", feeds: null, spike: 3, units: { "m³": 1, m3: 1, "lít": 0.001 }, rateUnit: "m³/h", rateToPerHour: 1 },
  { key: "production", label: "Sản lượng thành phẩm", unit: "tấn", agg: "sum", feeds: "npkTotal", spike: 3, units: { "tấn": 1, t: 1, kg: 0.001 } },
];
export const METRIC = Object.fromEntries(METRICS.map(m => [m.key, m])) as Record<string, MetricDef>;

export interface Reading { id: string; facilityId: string; metric: string; period?: string; ts?: string; value: number; source: Source; deviceId?: string; note?: string }
export interface Device { id: string; facilityId: string; metric: string; name: string; mode: Mode; intervalMin: number; protocol: "http" | "mqtt" | "modbus"; tokenHash: string; createdAt: string; lastSeen?: string; lastCounter?: number; simulated?: boolean }
export interface Facility { id: string; name: string; address: string; permit: string; params: Record<string, Params> }
/** Tham số không đo liên tục nhưng cần cho kiểm kê (nhập một lần/năm). */
export interface Params { efGrid: number; refrigerantKg: number; mt3: number; mt5: number; people: number; wwDays: number; wwBod: number; wwMethod: "pop" | "flow"; wwFlow: number; preset: "2023" | "2024" }
export const DEFAULT_PARAMS: Params = { efGrid: 0.6592, refrigerantKg: 0, mt3: 0, mt5: 0, people: 0, wwDays: 345, wwBod: 27, wwMethod: "pop", wwFlow: 0, preset: "2024" };

export const monthKey = (ts: string) => ts.slice(0, 7);
export const daysIn = (ym: string) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export const periodOf = (r: Reading) => r.period ?? (r.ts ? monthKey(r.ts) : "");

// ── Chuẩn hóa một số đọc thiết bị thành lượng tiêu thụ (delta) ──
export interface Norm { delta: number | null; counter?: number; flags: string[] }
export function normalize(dev: Pick<Device, "mode" | "metric" | "intervalMin" | "lastCounter">, value: number, prevTs?: string, ts?: string): Norm {
  const flags: string[] = [];
  if (!Number.isFinite(value)) return { delta: null, flags: ["không phải số"] };
  if (dev.mode === "delta") { if (value < 0) flags.push("âm"); return { delta: value < 0 ? null : value, flags }; }
  if (dev.mode === "rate") {
    const m = METRIC[dev.metric]; const h = dev.intervalMin / 60;
    if (value < 0) flags.push("âm");
    return { delta: value < 0 ? null : value * (m?.rateToPerHour ?? 1) * h, flags };
  }
  // counter
  const prev = dev.lastCounter;
  if (prev == null) return { delta: null, counter: value, flags: ["số đọc đầu tiên — chưa có chênh lệch"] };
  if (value < prev) return { delta: null, counter: value, flags: ["đồng hồ về 0 hoặc đổi đồng hồ — bỏ qua chênh lệch"] };
  const d = value - prev;
  void prevTs; void ts;
  return { delta: d, counter: value, flags };
}

// ── Nhận dữ liệu từ thiết bị (dùng lại trong Edge Function) ──
export interface IngestPayload { device_id: string; token: string; readings: { ts: string; value: number }[] }
export interface IngestResult { accepted: { ts: string; delta: number; counter?: number; flags: string[] }[]; rejected: { index: number; reason: string }[]; lastCounter?: number; lastSeen?: string }
export function ingest(payload: IngestPayload, dev: Device | undefined, verifyToken: (dev: Device, token: string) => boolean, now = new Date(), maxFutureMin = 10, maxBatch = 1000): IngestResult {
  const res: IngestResult = { accepted: [], rejected: [] };
  if (!dev) return { ...res, rejected: [{ index: -1, reason: "thiết bị không tồn tại" }] };
  if (!verifyToken(dev, payload.token)) return { ...res, rejected: [{ index: -1, reason: "token sai" }] };
  if (!Array.isArray(payload.readings) || payload.readings.length === 0) return { ...res, rejected: [{ index: -1, reason: "không có số đọc" }] };
  if (payload.readings.length > maxBatch) return { ...res, rejected: [{ index: -1, reason: `quá ${maxBatch} số đọc/lần` }] };
  const sorted = payload.readings.map((r, i) => ({ ...r, i })).sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
  let state: Pick<Device, "mode" | "metric" | "intervalMin" | "lastCounter"> = { mode: dev.mode, metric: dev.metric, intervalMin: dev.intervalMin, lastCounter: dev.lastCounter };
  const seen = new Set<string>();
  for (const r of sorted) {
    const t = Date.parse(r.ts);
    if (!Number.isFinite(t)) { res.rejected.push({ index: r.i, reason: "ts không hợp lệ" }); continue; }
    if (t > now.getTime() + maxFutureMin * 60000) { res.rejected.push({ index: r.i, reason: "ts ở tương lai" }); continue; }
    if (seen.has(r.ts)) { res.rejected.push({ index: r.i, reason: "trùng ts trong lô" }); continue; }
    seen.add(r.ts);
    const n = normalize(state, Number(r.value));
    if (n.counter != null) state = { ...state, lastCounter: n.counter };
    if (n.delta == null) { res.rejected.push({ index: r.i, reason: n.flags.join("; ") || "không tính được" }); continue; }
    res.accepted.push({ ts: new Date(t).toISOString(), delta: n.delta, counter: n.counter, flags: n.flags });
  }
  res.lastCounter = state.lastCounter; res.lastSeen = res.accepted.length ? res.accepted[res.accepted.length - 1].ts : undefined;
  return res;
}
/** Thiết bị mất kết nối nếu quá 2,5 chu kỳ (tối thiểu 15 phút) chưa có số đọc. */
export function deviceStatus(d: Pick<Device, "lastSeen" | "intervalMin">, now = new Date()): "chưa có dữ liệu" | "trực tuyến" | "mất kết nối" {
  if (!d.lastSeen) return "chưa có dữ liệu";
  const limit = Math.max(15, d.intervalMin * 2.5) * 60000;
  return now.getTime() - Date.parse(d.lastSeen) <= limit ? "trực tuyến" : "mất kết nối";
}

// ── Gộp theo tháng và chọn nguồn tốt nhất ──
const PRIORITY: Source[] = ["iot", "manual", "csv", "import"];
export interface MonthCell { value: number | null; source: Source | null; n: number; coverage: number | null; flags: string[]; alt?: { source: Source; value: number }[] }
export interface YearAgg { metric: string; months: Record<string, MonthCell>; annual: { value: number; source: Source } | null; total: number | null; filled: number; flags: string[] }
export function aggregate(readings: Reading[], metric: string, year: number, intervalMinByDevice: Record<string, number> = {}): YearAgg {
  const rs = readings.filter(r => r.metric === metric);
  const months: Record<string, MonthCell> = {};
  for (let m = 1; m <= 12; m++) {
    const ym = `${year}-${String(m).padStart(2, "0")}`;
    const bySrc: Partial<Record<Source, { v: number; n: number; devHours: number }>> = {};
    for (const r of rs) {
      if (periodOf(r) !== ym) continue;
      const b = (bySrc[r.source] ??= { v: 0, n: 0, devHours: 0 });
      if (r.source === "iot") { b.v += r.value; b.n++; b.devHours += (intervalMinByDevice[r.deviceId ?? ""] ?? 60) / 60; }
      else { b.v = r.value; b.n++; }              // nhập tay/CSV: giá trị mới nhất của tháng thay thế (không cộng dồn)
    }
    const avail = PRIORITY.filter(s => bySrc[s]);
    const flags: string[] = [];
    if (!avail.length) { months[ym] = { value: null, source: null, n: 0, coverage: null, flags }; continue; }
    let pick = avail[0];
    const cov = bySrc.iot ? Math.min(1, bySrc.iot.devHours / (daysIn(ym) * 24)) : null;
    if (pick === "iot" && cov != null && cov < 0.9 && avail.length > 1) { pick = avail[1]; flags.push(`IoT chỉ phủ ${Math.round(cov * 100)} % tháng — dùng ${pick}`); }
    else if (pick === "iot" && cov != null && cov < 0.9) flags.push(`IoT chỉ phủ ${Math.round(cov * 100)} % tháng — số liệu thiếu`);
    const alt = avail.filter(s => s !== pick).map(s => ({ source: s, value: bySrc[s]!.v }));
    for (const a of alt) { const base = bySrc[pick]!.v; if (base > 0 && Math.abs(a.value / base - 1) > 0.1) flags.push(`${pick} và ${a.source} lệch ${Math.round((a.value / base - 1) * 100)} %`); }
    months[ym] = { value: bySrc[pick]!.v, source: pick, n: bySrc[pick]!.n, coverage: pick === "iot" ? cov : null, flags, alt };
  }
  const ann = rs.filter(r => r.period === String(year)).sort((a, b) => PRIORITY.indexOf(a.source) - PRIORITY.indexOf(b.source))[0];
  const vals = Object.values(months).filter(c => c.value != null);
  const monthSum = vals.reduce((s, c) => s + (c.value as number), 0);
  const gf: string[] = [];
  let total: number | null = null;
  if (ann) {
    total = ann.value;                                   // số năm (hóa đơn/ chứng từ) được ưu tiên làm số chính thức
    if (vals.length && vals.length < 12) gf.push(`có ${vals.length}/12 tháng và số năm — dùng số năm`);
    if (vals.length === 12 && ann.value > 0 && Math.abs(monthSum / ann.value - 1) > 0.02) gf.push(`cộng 12 tháng lệch số năm ${Math.round((monthSum / ann.value - 1) * 1000) / 10} %`);
  } else if (vals.length === 12) total = monthSum;
  else if (vals.length) { total = monthSum; gf.push(`thiếu ${12 - vals.length} tháng — tổng chưa đầy đủ`); }
  return { metric, months, annual: ann ? { value: ann.value, source: ann.source } : null, total, filled: vals.length, flags: gf };
}

/** Tạo đầu vào kiểm kê KNK từ số liệu đã nhập; trả thêm danh sách thiếu để cảnh báo. */
export function buildYearInput(readings: Reading[], params: Params, year: number, deviceInterval: Record<string, number> = {}) {
  const inp: YearInput = { ...EMPTY_YEAR, efGrid: params.efGrid, refrigerantKg: params.refrigerantKg, mt3: params.mt3, mt5: params.mt5, people: params.people, wwDays: params.wwDays, wwBod: params.wwBod, wwMethod: params.wwMethod, wwFlow: params.wwFlow };
  const missing: string[] = [], partial: string[] = [];
  for (const m of METRICS) {
    if (!m.feeds) continue;
    const a = aggregate(readings, m.key, year, deviceInterval);
    if (a.total == null) { if (["kwh", "coal", "production"].includes(m.key)) missing.push(m.label); continue; }
    (inp as any)[m.feeds] = a.total;
    if (a.filled > 0 && a.filled < 12 && !a.annual) partial.push(`${m.label}: ${a.filled}/12 tháng`);
  }
  return { input: inp, missing, partial };
}

// ── Kiểm tra chất lượng ──
export interface Issue { sev: "red" | "amber"; metric: string; period: string; text: string }
export function qc(readings: Reading[], year: number, now = new Date()): Issue[] {
  const out: Issue[] = [];
  for (const m of METRICS) {
    const a = aggregate(readings, m.key, year);
    const vals = Object.entries(a.months).filter(([, c]) => c.value != null).map(([ym, c]) => [ym, c.value as number] as const);
    if (vals.length < 3) continue;
    const sorted = vals.map(v => v[1]).sort((x, y) => x - y), med = sorted[Math.floor(sorted.length / 2)];
    for (const [ym, v] of vals) {
      if (v < 0) out.push({ sev: "red", metric: m.key, period: ym, text: "giá trị âm" });
      else if (med > 0 && v > med * m.spike) out.push({ sev: "amber", metric: m.key, period: ym, text: `gấp ${(v / med).toFixed(1)} lần trung vị — kiểm tra` });
      else if (med > 0 && v === 0) out.push({ sev: "amber", metric: m.key, period: ym, text: "bằng 0 trong khi các tháng khác có số" });
    }
    for (const [ym, c] of Object.entries(a.months)) { for (const fl of c.flags) out.push({ sev: "amber", metric: m.key, period: ym, text: fl }); if (ym > now.toISOString().slice(0, 7) && c.value != null) out.push({ sev: "red", metric: m.key, period: ym, text: "dữ liệu ở tương lai" }); }
    for (const fl of a.flags) out.push({ sev: "amber", metric: m.key, period: String(year), text: fl });
  }
  return out;
}

/** Số kiểu Việt: 1.234.567,89 (dấu chấm ngăn nghìn) hoặc 1234.56 / 1234,56. */
export function parseVnNumber(t: string): number { const x = t.trim(); if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(x)) return Number(x.replace(/\./g, "").replace(",", ".")); return Number(x.replace(",", ".")); }
// ── CSV ──
export interface CsvRow { line: number; metric: string; period: string; value: number; unit: string; raw: string }
export function parseCsv(text: string, validPeriod = /^\d{4}(-\d{2})?$/): { rows: CsvRow[]; errors: { line: number; text: string }[] } {
  const rows: CsvRow[] = [], errors: { line: number; text: string }[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1, s = raw.trim();
    if (!s || s.startsWith("#")) return;
    const delim = s.includes(";") ? ";" : s.includes("\t") ? "\t" : ",";
    const c = s.split(delim).map(x => x.trim());
    if (i === 0 && /metric|chỉ tiêu|chi tieu/i.test(c[0])) return;
    if (c.length < 3) { errors.push({ line, text: "cần 3 cột: chỉ tiêu; kỳ; giá trị [; đơn vị]" }); return; }
    const m = METRICS.find(x => x.key === c[0] || x.label.toLowerCase() === c[0].toLowerCase());
    if (!m) { errors.push({ line, text: `chỉ tiêu “${c[0]}” không có trong danh mục (${METRICS.map(x => x.key).join(", ")})` }); return; }
    const period = c[1];
    if (!validPeriod.test(period)) { errors.push({ line, text: `kỳ “${period}” phải dạng YYYY-MM hoặc YYYY` }); return; }
    const value = parseVnNumber(c[2]);
    if (!Number.isFinite(value)) { errors.push({ line, text: `giá trị “${c[2]}” không phải số` }); return; }
    const unit = (c[3] ?? m.unit).toLowerCase();
    const factor = m.units ? m.units[unit] ?? m.units[c[3] ?? ""] : unit === m.unit.toLowerCase() ? 1 : undefined;
    if (factor === undefined) { errors.push({ line, text: `đơn vị “${c[3]}” không hợp lệ cho ${m.label} (${m.unit})` }); return; }
    rows.push({ line, metric: m.key, period, value: value * factor, unit: m.unit, raw: s });
  });
  return { rows, errors };
}

// ── Mô phỏng thiết bị (chỉ để minh họa luồng dữ liệu) ──
export function simulate(dev: Pick<Device, "mode" | "metric" | "intervalMin">, from: Date, hours: number, baseHourly: number, seed = 1): { ts: string; value: number }[] {
  let x = seed; const rnd = () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; };
  const out: { ts: string; value: number }[] = []; let counter = 1000;
  const n = Math.floor((hours * 60) / dev.intervalMin);
  for (let i = 0; i < n; i++) {
    const t = new Date(from.getTime() + i * dev.intervalMin * 60000);
    const hh = t.getUTCHours(), shape = 1 + 0.25 * Math.sin(((hh - 6) / 24) * 2 * Math.PI);
    const perHour = Math.max(0, baseHourly * shape * (0.9 + 0.2 * rnd()));
    if (dev.mode === "rate") out.push({ ts: t.toISOString(), value: Math.round(perHour * 100) / 100 });
    else if (dev.mode === "delta") out.push({ ts: t.toISOString(), value: Math.round(perHour * (dev.intervalMin / 60) * 1000) / 1000 });
    else { counter += perHour * (dev.intervalMin / 60); out.push({ ts: t.toISOString(), value: Math.round(counter * 1000) / 1000 }); }
  }
  return out;
}

/** Băm token (FNV-1a 64 bit rút gọn) chỉ dùng cho bản demo trong trình duyệt. Máy chủ phải dùng SHA-256. */
export function demoHash(token: string): string { let h = 0xcbf29ce484222325n; for (const ch of token) { h ^= BigInt(ch.charCodeAt(0)); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; } return h.toString(16).padStart(16, "0"); }
export const newToken = () => "hse_" + Array.from({ length: 32 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 31)]).join("");
