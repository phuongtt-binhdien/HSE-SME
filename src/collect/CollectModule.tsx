// @ts-nocheck
"use client";
// Nhập liệu nhiều cơ sở: nhập tay theo tháng, CSV, thiết bị IoT; kiểm kê KNK tự tính từ số liệu đã nhập.
import { useEffect, useMemo, useState } from "react";
import { METRICS, METRIC, aggregate, buildYearInput, qc, parseCsv, simulate, ingest, deviceStatus, demoHash, newToken, DEFAULT_PARAMS } from "../lib/collect.ts";
import { load, save, defaultStore } from "../lib/collectStore.ts";
import { computeYear, OPTS_2023, OPTS_2024 } from "../lib/ghg.ts";
import { RESULT_2023, RESULT_2024 } from "../data/ghg.ts";
import { BACKEND } from "../auth/config.ts";

const C: any = { card: "#0d1320", line: "#1d2d40", txt: "#e6edf7", sub: "#9fb0c6", dim: "#6b7f99", green: "#00e5a0", amber: "#ffb020", red: "#ff3860", cyan: "#06d6d0", violet: "#8b5cf6" };
const card: any = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 16, minWidth: 0 };
const h: any = { font: "700 14px 'Syne','Outfit',system-ui", color: C.txt, marginBottom: 10 };
const th: any = { textAlign: "right", color: C.dim, fontWeight: 500, padding: "4px 6px", whiteSpace: "nowrap", fontSize: 11 };
const td: any = { padding: "3px 6px", borderTop: `1px solid ${C.line}`, color: C.sub, textAlign: "right", fontSize: 12 };
const tdl: any = { ...td, textAlign: "left" };
const f = (v, d = 0) => (typeof v === "number" && isFinite(v) ? v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d }) : "—");
const chip = on => ({ cursor: "pointer", padding: "5px 12px", borderRadius: 999, fontSize: 12, border: `1px solid ${on ? C.green : C.line}`, color: on ? C.green : C.sub, background: on ? C.green + "18" : "transparent" });
const inp: any = { background: "#0a0f1a", border: `1px solid ${C.line}`, color: C.txt, borderRadius: 8, padding: "5px 8px", fontSize: 12, width: "100%", boxSizing: "border-box" };
const btn = (c = C.green) => ({ cursor: "pointer", background: c + "22", color: c, border: `1px solid ${c}66`, borderRadius: 8, padding: "6px 12px", fontSize: 12, fontWeight: 600 });
const SRC = { iot: ["IoT", C.green], manual: ["Nhập tay", C.cyan], csv: ["CSV", C.violet], import: ["Báo cáo", C.dim] };
const uid = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "id-" + Math.random().toString(36).slice(2) + Date.now());
const Note = ({ c = C.amber, children }: any) => <div style={{ borderLeft: `3px solid ${c}`, padding: "6px 10px", color: C.sub, fontSize: 12, background: c + "10", borderRadius: 6 }}>{children}</div>;
const TABS = [["ov", "Độ phủ số liệu"], ["man", "Nhập tay"], ["csv", "Nhập CSV"], ["iot", "Thiết bị IoT"], ["knk", "Kiểm kê KNK tự tính"]];
const MON = ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "T10", "T11", "T12"];

export function CollectModule() {
  const [st, setSt] = useState(() => defaultStore());
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState("ov");
  const [fid, setFid] = useState("");
  const [year, setYear] = useState(2023);
  useEffect(() => { const s = load(); setSt(s); setFid(s.facilities[0]?.id || ""); setReady(true); }, []);
  const commit = fn => setSt(prev => { const n = fn(prev); save(n); return n; });
  const fac = st.facilities.find(x => x.id === fid) || st.facilities[0];
  const rs = useMemo(() => st.readings.filter(r => r.facilityId === fac?.id), [st, fac?.id]);
  const devs = st.devices.filter(d => d.facilityId === fac?.id);
  const ivl = Object.fromEntries(devs.map(d => [d.id, d.intervalMin]));
  const issues = useMemo(() => (fac ? qc(rs, year) : []), [rs, year, fac]);
  if (!ready || !fac) return <div style={card}>Đang tải…</div>;
  const ym = m => `${year}-${String(m).padStart(2, "0")}`;
  const aggs = Object.fromEntries(METRICS.map(m => [m.key, aggregate(rs, m.key, year, ivl)]));

  const setManual = (metric, period, text) => commit(s => {
    const rest = s.readings.filter(r => !(r.facilityId === fac.id && r.metric === metric && r.period === period && r.source === "manual"));
    const v = Number(String(text).replace(",", "."));
    if (text === "" || !isFinite(v)) return { ...s, readings: rest };
    return { ...s, readings: [...rest, { id: uid(), facilityId: fac.id, metric, period, value: v, source: "manual" }] };
  });
  const manualVal = (metric, period) => rs.find(r => r.metric === metric && r.period === period && r.source === "manual")?.value;

  return <div style={{ display: "grid", gap: 14 }}>
    <div style={{ ...card, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
      <label style={{ fontSize: 12, color: C.sub }}>Cơ sở <select value={fac.id} onChange={e => setFid(e.target.value)} style={{ ...inp, width: 280, marginLeft: 6 }}>{st.facilities.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label style={{ fontSize: 12, color: C.sub }}>Năm <select value={year} onChange={e => setYear(Number(e.target.value))} style={{ ...inp, width: 90, marginLeft: 6 }}>{[2023, 2024, 2025, 2026, 2027].map(y => <option key={y}>{y}</option>)}</select></label>
      <button style={btn()} onClick={() => { const name = prompt("Tên cơ sở mới"); if (!name || name.trim().length < 2) return; const nf = { id: uid(), name: name.trim(), address: "", permit: "", params: {} }; commit(s => ({ ...s, facilities: [...s.facilities, nf] })); setFid(nf.id); }}>+ Thêm cơ sở</button>
      <button style={btn(C.amber)} onClick={() => { if (confirm("Xóa dữ liệu đã nhập trong trình duyệt và nạp lại dữ liệu mẫu?")) { const d = defaultStore(); save(d); setSt(d); setFid(d.facilities[0].id); } }}>Nạp lại dữ liệu mẫu</button>
      <span style={{ color: C.dim, fontSize: 11, marginLeft: "auto" }}>Bản demo: lưu trong trình duyệt này · bản dùng thật: Supabase (xem tab IoT)</span>
    </div>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{TABS.map(([id, l]) => <span key={id} style={chip(tab === id)} onClick={() => setTab(id)}>{l}</span>)}</div>

    {tab === "ov" && <div style={{ display: "grid", gap: 14 }}>
      <div style={card}><div style={h}>Độ phủ số liệu {year} — {fac.name}</div>
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 860 }}><thead><tr><th style={{ ...th, textAlign: "left" }}>Chỉ tiêu</th>{MON.map(m => <th key={m} style={th}>{m}</th>)}<th style={th}>Số năm</th><th style={th}>Tổng dùng</th></tr></thead><tbody>
          {METRICS.map(m => { const a = aggs[m.key]; return <tr key={m.key}><td style={tdl}>{m.label} ({m.unit})</td>
            {MON.map((_, i) => { const c = a.months[ym(i + 1)]; const col = c?.source ? SRC[c.source][1] : C.line; return <td key={i} title={c?.source ? `${SRC[c.source][0]}${c.coverage != null ? ` · phủ ${Math.round(c.coverage * 100)} %` : ""}${c.flags.length ? " · " + c.flags.join("; ") : ""}` : "chưa có"} style={{ ...td, color: c?.value != null ? C.txt : C.dim, background: c?.source ? col + "18" : "transparent", borderBottom: `2px solid ${c?.flags?.length ? C.amber : c?.source ? col : "transparent"}` }}>{c?.value != null ? f(c.value, c.value < 100 ? 1 : 0) : "·"}</td>; })}
            <td style={td}>{a.annual ? f(a.annual.value, 1) : "·"}</td><td style={{ ...td, color: a.total != null ? C.green : C.dim }}>{a.total != null ? f(a.total, 1) : "chưa có"}</td></tr>; })}</tbody></table></div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8, fontSize: 11, color: C.dim }}>{Object.entries(SRC).map(([k, [l, c]]) => <span key={k}><span style={{ color: c }}>■</span> {l}</span>)}<span><span style={{ color: C.amber }}>▬</span> có cảnh báo (rê chuột vào ô)</span></div></div>
      <div style={card}><div style={h}>Kiểm tra chất lượng số liệu {year} ({issues.length})</div>
        {issues.length === 0 ? <div style={{ color: C.green, fontSize: 12 }}>Không có bất thường.</div> : <div style={{ display: "grid", gap: 4 }}>{issues.slice(0, 40).map((i, k) => <div key={k} style={{ fontSize: 12, color: C.sub }}><span style={{ color: i.sev === "red" ? C.red : C.amber }}>●</span> {METRIC[i.metric]?.label} · {i.period}: {i.text}</div>)}</div>}</div>
    </div>}

    {tab === "man" && <div style={card}><div style={h}>Nhập tay theo tháng — {year}</div>
      <div style={{ color: C.dim, fontSize: 11, marginBottom: 8 }}>Nhập lượng tiêu thụ/phát sinh trong tháng (không phải số đọc đồng hồ). Để trống = xóa. “Số năm” là tổng theo hóa đơn/chứng từ cả năm, được ưu tiên khi có đủ cả hai. Ghi ngay khi rời ô.</div>
      <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 980 }}><thead><tr><th style={{ ...th, textAlign: "left" }}>Chỉ tiêu</th>{MON.map(m => <th key={m} style={th}>{m}</th>)}<th style={th}>Số năm</th></tr></thead><tbody>
        {METRICS.map(m => <tr key={m.key}><td style={tdl}>{m.label} ({m.unit})</td>{MON.map((_, i) => { const p = ym(i + 1), mv = manualVal(m.key, p); const c = aggs[m.key].months[p]; const ro = c?.source && c.source !== "manual" && mv == null; return <td key={i} style={{ ...td, padding: 2 }}><input key={`${m.key}${p}${mv}`} defaultValue={mv ?? ""} placeholder={ro ? f(c.value) : ""} title={ro ? `đang dùng số từ ${SRC[c.source][0]}` : ""} onBlur={e => { if (e.target.value !== String(mv ?? "")) setManual(m.key, p, e.target.value); }} style={{ ...inp, width: 74, textAlign: "right", padding: "4px 5px" }} /></td>; })}
          <td style={{ ...td, padding: 2 }}><input key={`${m.key}y${manualVal(m.key, String(year))}`} defaultValue={manualVal(m.key, String(year)) ?? ""} onBlur={e => { if (e.target.value !== String(manualVal(m.key, String(year)) ?? "")) setManual(m.key, String(year), e.target.value); }} style={{ ...inp, width: 90, textAlign: "right", padding: "4px 5px" }} /></td></tr>)}</tbody></table></div>
      {issues.length > 0 && <div style={{ marginTop: 10 }}><Note>{issues.length} cảnh báo cho năm {year} — xem tab “Độ phủ số liệu”.</Note></div>}</div>}

    {tab === "csv" && <CsvTab fac={fac} commit={commit} />}
    {tab === "iot" && <IotTab fac={fac} devs={devs} rs={rs} commit={commit} />}
    {tab === "knk" && <KnkTab fac={fac} rs={rs} ivl={ivl} year={year} commit={commit} />}
  </div>;
}

function CsvTab({ fac, commit }: any) {
  const [text, setText] = useState("# chỉ tiêu; kỳ (YYYY-MM hoặc YYYY); giá trị; đơn vị (tùy chọn)\nkwh;2026-01;820,5;MWh\ncoal;2026-01;310;tấn\ndoVeh;2026-01;9.400;lít\nproduction;2026-01;38.200;tấn\n");
  const { rows, errors } = useMemo(() => parseCsv(text), [text]);
  const doImport = () => { commit(s => { const keep = s.readings.filter(r => !(r.facilityId === fac.id && r.source === "csv" && rows.some(x => x.metric === r.metric && x.period === r.period))); return { ...s, readings: [...keep, ...rows.map(x => ({ id: uid(), facilityId: fac.id, metric: x.metric, period: x.period, value: x.value, source: "csv" }))] }; }); alert(`Đã nhập ${rows.length} dòng.`); };
  return <div style={{ display: "grid", gap: 14 }}><div style={card}><div style={h}>Nhập từ CSV / dán từ Excel</div>
    <div style={{ color: C.dim, fontSize: 11, marginBottom: 6 }}>Phân tách bằng “;”, tab hoặc “,”. Số kiểu Việt (1.234,5) hợp lệ. Đơn vị tự đổi (MWh → kWh, kg → tấn, lít → m³…). Dòng bắt đầu bằng # là ghi chú. Chỉ tiêu hợp lệ: {METRICS.map(m => m.key).join(", ")}.</div>
    <textarea value={text} onChange={e => setText(e.target.value)} rows={9} style={{ ...inp, fontFamily: "ui-monospace,monospace" }} />
    <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8 }}><button style={btn()} disabled={!rows.length} onClick={doImport}>Nhập {rows.length} dòng hợp lệ</button><span style={{ color: errors.length ? C.amber : C.green, fontSize: 12 }}>{errors.length ? `${errors.length} dòng lỗi (bỏ qua)` : "Không lỗi"}</span></div>
    {errors.map(e => <div key={e.line} style={{ fontSize: 12, color: C.amber }}>Dòng {e.line}: {e.text}</div>)}
    {rows.length > 0 && <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 8 }}><thead><tr><th style={{ ...th, textAlign: "left" }}>Chỉ tiêu</th><th style={th}>Kỳ</th><th style={th}>Giá trị</th><th style={th}>Đơn vị</th></tr></thead><tbody>{rows.slice(0, 30).map(r => <tr key={r.line}><td style={tdl}>{METRIC[r.metric].label}</td><td style={td}>{r.period}</td><td style={td}>{f(r.value, 2)}</td><td style={td}>{r.unit}</td></tr>)}</tbody></table>}</div></div>;
}

function IotTab({ fac, devs, rs, commit }: any) {
  const [nd, setNd] = useState({ metric: "kwh", name: "", mode: "counter", intervalMin: 60, protocol: "http" });
  const [shown, setShown] = useState(null);   // { id, token } hiện một lần
  const [sel, setSel] = useState("");
  const [hours, setHours] = useState(48);
  const [base, setBase] = useState(1200);
  const endpoint = `${BACKEND.url}/functions/v1/hse-ingest`;
  const add = () => { if (nd.name.trim().length < 2) return alert("Đặt tên thiết bị"); const token = newToken(); const d = { id: uid(), facilityId: fac.id, ...nd, name: nd.name.trim(), intervalMin: Number(nd.intervalMin), tokenHash: demoHash(token), createdAt: new Date().toISOString(), simulated: true }; commit(s => ({ ...s, devices: [...s.devices, d] })); setShown({ id: d.id, token }); setSel(d.id); };
  const dev = devs.find(d => d.id === sel) || devs[0];
  const sendSim = () => {
    if (!dev) return; const from = new Date(Date.now() - hours * 3600000); const data = simulate(dev, from, hours, Number(base), Math.floor(Math.random() * 1e6) + 1);
    commit(s => { const cur = s.devices.find(x => x.id === dev.id); const r = ingest({ device_id: dev.id, token: "demo", readings: data }, cur, () => true, new Date(Date.now() + 3600000));
      const rows = r.accepted.map(a => ({ id: uid(), facilityId: fac.id, metric: dev.metric, ts: a.ts, value: a.delta, source: "iot", deviceId: dev.id, note: "mô phỏng" }));
      const have = new Set(s.readings.filter(x => x.deviceId === dev.id).map(x => x.ts));
      return { ...s, readings: [...s.readings, ...rows.filter(x => !have.has(x.ts))], devices: s.devices.map(x => x.id === dev.id ? { ...x, lastSeen: r.lastSeen ?? x.lastSeen, lastCounter: r.lastCounter ?? x.lastCounter } : x) }; });
  };
  const curl = d => `curl -X POST '${endpoint}' \\\n  -H 'Content-Type: application/json' \\\n  -d '{"device_id":"${d.id}","token":"<TOKEN>","readings":[{"ts":"${new Date().toISOString()}","value":${d.mode === "counter" ? "12345.6" : "42.5"}}]}'`;
  const last = dev ? rs.filter(r => r.deviceId === dev.id).sort((a, b) => (a.ts < b.ts ? 1 : -1)).slice(0, 12) : [];
  return <div style={{ display: "grid", gap: 14 }}>
    <Note c={C.dim}>Đây là bản trình diễn luồng dữ liệu: thiết bị tạo ở đây là <b>mô phỏng</b> (số đọc sinh bằng thuật toán, chạy qua cùng bộ kiểm tra <code>ingest</code> sẽ dùng ở máy chủ). Nhận dữ liệu thật cần áp dụng migration <code>supabase/migrations/20261130000000_hse_collect.sql</code> và triển khai Edge Function <code>hse-ingest</code> — chưa thực hiện trên Supabase.</Note>
    <div style={card}><div style={h}>Thêm thiết bị / đồng hồ</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 8 }}>
        <label style={{ fontSize: 11, color: C.sub }}>Chỉ tiêu<select value={nd.metric} onChange={e => setNd({ ...nd, metric: e.target.value })} style={inp}>{METRICS.map(m => <option key={m.key} value={m.key}>{m.label} ({m.unit})</option>)}</select></label>
        <label style={{ fontSize: 11, color: C.sub }}>Tên thiết bị<input value={nd.name} onChange={e => setNd({ ...nd, name: e.target.value })} placeholder="Công tơ tổng MBA 1" style={inp} /></label>
        <label style={{ fontSize: 11, color: C.sub }}>Kiểu số đọc<select value={nd.mode} onChange={e => setNd({ ...nd, mode: e.target.value })} style={inp}><option value="counter">Số tích lũy của đồng hồ</option><option value="delta">Lượng trong chu kỳ</option><option value="rate">Tức thời (kW, m³/h…)</option></select></label>
        <label style={{ fontSize: 11, color: C.sub }}>Chu kỳ gửi (phút)<input type="number" min="1" value={nd.intervalMin} onChange={e => setNd({ ...nd, intervalMin: e.target.value })} style={inp} /></label>
        <label style={{ fontSize: 11, color: C.sub }}>Giao thức<select value={nd.protocol} onChange={e => setNd({ ...nd, protocol: e.target.value })} style={inp}><option value="http">HTTP POST (JSON)</option><option value="mqtt">MQTT → cầu nối HTTP</option><option value="modbus">Modbus qua cổng (gateway)</option></select></label>
      </div><div style={{ marginTop: 10 }}><button style={btn()} onClick={add}>Tạo thiết bị + token</button></div>
      {shown && <div style={{ marginTop: 10 }}><Note c={C.green}>Token (chỉ hiện một lần, hãy lưu ngay): <code style={{ color: C.txt }}>{shown.token}</code></Note></div>}</div>
    <div style={card}><div style={h}>Thiết bị của {fac.name}</div>
      {devs.length === 0 ? <div style={{ color: C.dim, fontSize: 12 }}>Chưa có thiết bị.</div> : <table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr><th style={{ ...th, textAlign: "left" }}>Thiết bị</th><th style={{ ...th, textAlign: "left" }}>Chỉ tiêu</th><th style={th}>Kiểu</th><th style={th}>Chu kỳ</th><th style={th}>Giao thức</th><th style={th}>Trạng thái</th><th style={th}>Lần cuối</th><th style={th}></th></tr></thead><tbody>
        {devs.map(d => { const s = deviceStatus(d); return <tr key={d.id}><td style={tdl}>{d.name}{d.simulated ? " (mô phỏng)" : ""}</td><td style={tdl}>{METRIC[d.metric].label}</td><td style={td}>{d.mode}</td><td style={td}>{d.intervalMin}′</td><td style={td}>{d.protocol}</td><td style={{ ...td, color: s === "trực tuyến" ? C.green : s === "mất kết nối" ? C.red : C.dim }}>{s}</td><td style={td}>{d.lastSeen ? new Date(d.lastSeen).toLocaleString("vi-VN") : "—"}</td><td style={td}><span style={{ cursor: "pointer", color: C.red }} onClick={() => confirm("Xóa thiết bị và số đọc của nó?") && commit(s => ({ ...s, devices: s.devices.filter(x => x.id !== d.id), readings: s.readings.filter(x => x.deviceId !== d.id) }))}>xóa</span></td></tr>; })}</tbody></table>}</div>
    {dev && <div style={card}><div style={h}>Gửi dữ liệu mô phỏng và API thật</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
        <label style={{ fontSize: 11, color: C.sub }}>Thiết bị<select value={dev.id} onChange={e => setSel(e.target.value)} style={{ ...inp, width: 220 }}>{devs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label style={{ fontSize: 11, color: C.sub }}>Số giờ<input type="number" min="1" max="720" value={hours} onChange={e => setHours(Number(e.target.value))} style={{ ...inp, width: 80 }} /></label>
        <label style={{ fontSize: 11, color: C.sub }}>Mức trung bình ({METRIC[dev.metric].unit}/giờ)<input type="number" min="0" value={base} onChange={e => setBase(Number(e.target.value))} style={{ ...inp, width: 150 }} /></label>
        <button style={btn()} onClick={sendSim}>Gửi {hours} giờ dữ liệu mô phỏng</button></div>
      {last.length > 0 && <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 10 }}><thead><tr><th style={{ ...th, textAlign: "left" }}>Thời điểm</th><th style={th}>Lượng ({METRIC[dev.metric].unit})</th></tr></thead><tbody>{last.map(r => <tr key={r.id}><td style={tdl}>{new Date(r.ts).toLocaleString("vi-VN")}</td><td style={td}>{f(r.value, 2)}</td></tr>)}</tbody></table>}
      <div style={{ ...h, marginTop: 12, fontSize: 12 }}>Gọi API (khi đã triển khai máy chủ)</div>
      <pre style={{ background: "#0a0f1a", border: `1px solid ${C.line}`, borderRadius: 8, padding: 10, fontSize: 11, color: C.sub, overflowX: "auto", margin: 0 }}>{curl(dev)}</pre>
      <div style={{ color: C.dim, fontSize: 11, marginTop: 6, lineHeight: 1.7 }}>Thiết bị gửi tối đa 1.000 số đọc mỗi lô; thời điểm không được ở tương lai quá 10 phút; trùng (thiết bị, thời điểm) bị bỏ qua; đồng hồ tích lũy về 0 bị loại một chênh lệch; mất kết nối sau 2,5 chu kỳ (tối thiểu 15 phút). Token lưu dạng băm SHA-256 ở máy chủ. Số đọc IoT không sửa được từ giao diện — chỉ nhập tay/CSV mới sửa.</div></div>}
  </div>;
}

function KnkTab({ fac, rs, ivl, year, commit }: any) {
  const p = { ...DEFAULT_PARAMS, ...(fac.params[String(year)] || {}) };
  const setP = (k, v) => commit(s => ({ ...s, facilities: s.facilities.map(x => x.id === fac.id ? { ...x, params: { ...x.params, [String(year)]: { ...p, [k]: v } } } : x) }));
  const { input, missing, partial } = buildYearInput(rs, p, year, ivl);
  const res = computeYear(input, p.preset === "2023" ? OPTS_2023 : OPTS_2024);
  const ref = fac.id === "demo-binhdien-longan" ? (year === 2023 ? RESULT_2023.total : year === 2024 ? RESULT_2024.total : null) : null;
  const F = [["efGrid", "Hệ số lưới (tCO₂/MWh)"], ["refrigerantKg", "R32 tổng gas (kg)"], ["mt3", "Bình CO₂ MT3 (bình)"], ["mt5", "Bình CO₂ MT5 (bình)"], ["people", "Số người (nước thải)"], ["wwDays", "Số ngày làm việc"], ["wwFlow", "Lưu lượng nước thải thiết kế (m³/ngày)"]];
  return <div style={{ display: "grid", gap: 14 }}>
    <div style={card}><div style={h}>Tham số cơ sở — {year} (không đo liên tục)</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 8 }}>
        {F.map(([k, l]) => <label key={k} style={{ fontSize: 11, color: C.sub }}>{l}<input type="number" step="any" value={p[k] || ""} onChange={e => setP(k, Number(e.target.value) || 0)} style={inp} /></label>)}
        <label style={{ fontSize: 11, color: C.sub }}>Cách tính nước thải<select value={p.wwMethod} onChange={e => setP("wwMethod", e.target.value)} style={inp}><option value="pop">Theo số người (như báo cáo 2024)</option><option value="flow">Theo lưu lượng thiết kế (như báo cáo 2023)</option></select></label>
        <label style={{ fontSize: 11, color: C.sub }}>Bộ hệ số<select value={p.preset} onChange={e => setP("preset", e.target.value)} style={inp}><option value="2024">Như báo cáo 2024 (than CH₄ 1 kg/TJ, GWP 27,0)</option><option value="2023">Như báo cáo 2023 (than CH₄ 10 kg/TJ, GWP 27,9)</option></select></label></div></div>
    <div style={card}><div style={h}>Kết quả kiểm kê {year} từ số liệu đã nhập</div>
      {(missing.length > 0 || partial.length > 0) && <div style={{ display: "grid", gap: 6, marginBottom: 10 }}>{missing.length > 0 && <Note c={C.red}>Thiếu số liệu: {missing.join(", ")} — kết quả chưa đầy đủ.</Note>}{partial.length > 0 && <Note>Chưa đủ 12 tháng: {partial.join("; ")}.</Note>}</div>}
      <table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr><th style={{ ...th, textAlign: "left" }}>Hạng mục</th><th style={th}>Phạm vi</th><th style={th}>tCO₂e</th></tr></thead><tbody>
        {res.rows.filter(x => x.co2e > 0).map(x => <tr key={x.key}><td style={tdl}>{x.label}</td><td style={td}>{x.scope}</td><td style={td}>{f(x.co2e, 2)}</td></tr>)}
        <tr><td style={{ ...tdl, color: C.txt }}>Phạm vi 1</td><td style={td}></td><td style={{ ...td, color: C.txt }}>{f(res.scope1, 2)}</td></tr><tr><td style={{ ...tdl, color: C.txt }}>Phạm vi 2</td><td style={td}></td><td style={{ ...td, color: C.txt }}>{f(res.scope2, 2)}</td></tr>
        <tr><td style={{ ...tdl, color: C.green }}>Tổng</td><td style={td}></td><td style={{ ...td, color: C.green, fontWeight: 700 }}>{f(res.total, 2)}</td></tr>
        <tr><td style={tdl}>Cường độ (kg CO₂e/tấn sản phẩm)</td><td style={td}></td><td style={td}>{res.intensity != null ? f(res.intensity, 1) : "—"}</td></tr></tbody></table>
      {ref != null && <div style={{ marginTop: 8 }}><Note c={Math.abs(res.total - ref) < 5 ? C.green : C.amber}>So với báo cáo kiểm kê chính thức {year}: {f(ref, 2)} tCO₂e — chênh {f(res.total - ref, 2)} ({f(((res.total - ref) / ref) * 100, 3)} %).</Note></div>}
      <div style={{ color: C.dim, fontSize: 11, marginTop: 8 }}>Kết quả này là bản tính tham khảo, dùng cùng công thức với báo cáo kiểm kê; không thay thế báo cáo kiểm kê nộp cơ quan (Điều 16 TT 38/2023/TT-BCT, thẩm định theo quy định).</div></div>
  </div>;
}
