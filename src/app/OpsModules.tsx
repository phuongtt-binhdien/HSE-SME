// @ts-nocheck
"use client";
// Dashboard, Nước thải, Năng lượng, Chất thải, GRI, Hóa chất, Sao lưu — dùng số liệu từ báo cáo (không số cứng); số vận hành nhập tay lưu bền.
import { useMemo, useState } from "react";
import { AreaChart, Area, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Legend } from "recharts";
import { T, KPICard, Btn, AlertBox, SectionHeader, ChartTip, Table, TD, StatusChip, SevPill, TypePill, Pill, ProgressBar, Mono } from "./ui.tsx";
import { usePersisted } from "../lib/usePersisted.ts";
import { demoMode, backupKeys, exportBackup, validateBackup, importBackup } from "../lib/storageNs.ts";
import { upcoming } from "../data/deadlines.ts";
import { REPORT_2025 } from "../data/ktmt.ts";
import { PRODUCT_TOTAL, UTILITIES, CTRSH, CTRCNTT, CTNH, CTNH_TOTAL, WASTEWATER, SAMPLING } from "../data/bvmtReports.ts";
import { wastewaterMax, compliance } from "../lib/bvmt.ts";
import { RESULT_2023, RESULT_2024, ACTIVITY_2023, ACTIVITY_2024, ACTIVITY_2025_KTMT, MONTHLY_2023 } from "../data/ghg.ts";
import { computeYear, OPTS_2023, OPTS_2024, efGridFor } from "../lib/ghg.ts";
import { CONTROLLED_CHEMICALS } from "../data/facility.ts";

const f = (v, d = 0) => (typeof v === "number" && isFinite(v) ? v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d }) : "—");
const card: any = { background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, padding: "16px 16px 12px", minWidth: 0 };
const inp: any = { background: T.ghost, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 10px", color: T.text, fontSize: 12, outline: "none", fontFamily: "inherit", minWidth: 0 };
const Empty = ({ children }: any) => <div style={{ color: T.dim, fontSize: 12, padding: "10px 0" }}>{children}</div>;
const dl = (name, text, mime = "text/csv;charset=utf-8") => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const DEMO_NOTE = "DỮ LIỆU DEMO — không dùng nộp cơ quan";

// ───────────────────────── Dashboard ─────────────────────────
export function DashboardModule({ contractors, incidents, checklists, ptw, setActive }: any) {
  const [custom, setCustom] = usePersisted("hse-deadlines-v1", () => []);
  const [nd, setNd] = useState({ label: "", date: "" });
  const inside = contractors.filter(c => c.status === "inside").length, pending = contractors.filter(c => c.status === "pending").length;
  const openInc = incidents.filter(i => i.status === "open").length, pendingCL = checklists.filter(c => !c.done).length, activePTW = ptw.filter(p => p.status === "active").length;
  const done = checklists.filter(c => c.done), tot = done.reduce((a, b) => a + b.total, 0);
  const safetyPct = tot ? (done.reduce((a, b) => a + b.pass, 0) / tot) * 100 : null;
  const ups = upcoming(new Date(), custom, 5);
  const ww = wastewaterMax("2025"), wwWorst = ww.reduce((a, b) => (b.pct > a.pct ? b : a), ww[0]);
  const gas = compliance("2025");
  const bars = [...ww.filter(x => x.value > 0 || x.pct > 0).slice(0, 6).map(x => ({ name: `NT ${x.key}`, pct: Math.round(x.pct * 10) / 10 })), { name: `KT ${gas.max.key} (${gas.max.id})`, pct: Math.round(gas.max.p * 10) / 10 }];
  const kwh = REPORT_2025.kWh.map((k, i) => ({ m: `T${i + 1}`, kwh: k, npk: REPORT_2025.production[i] }));
  const d25 = REPORT_2025.kWhStated, growth = (RESULT_2024.total / RESULT_2023.total - 1) * 100;
  const addDeadline = () => { if (nd.label.trim().length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(nd.date)) return alert("Nhập nội dung và ngày hạn."); setCustom(c => [...c, { id: "c" + Date.now(), label: nd.label.trim(), date: nd.date }]); setNd({ label: "", date: "" }); };
  return (
    <div className="anim-fade">
      {pending > 0 && <AlertBox level="warn" msg={`${pending} nhà thầu chờ Induction HSE — chưa được phép vào khu vực sản xuất`} />}
      {openInc > 0 && <AlertBox level="err" msg={`${openInc} sự cố đang mở cần điều tra và đóng trong 48h`} />}
      {pendingCL > 0 && <AlertBox level="warn" msg={`${pendingCL} checklist chưa hoàn thành`} />}
      {ups.filter(u => u.daysLeft < 0).map(u => <AlertBox key={u.id} level="err" msg={`Quá hạn ${-u.daysLeft} ngày: ${u.label} (${u.date.split("-").reverse().join("/")})`} compact />)}
      {ups.filter(u => u.daysLeft >= 0 && u.daysLeft <= 60).map(u => <AlertBox key={u.id} level={u.daysLeft <= 14 ? "warn" : "info"} msg={`Còn ${u.daysLeft} ngày: ${u.label} (${u.date.split("-").reverse().join("/")})`} compact />)}

      <div style={{ marginBottom: 8 }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: T.dim, textTransform: "uppercase", letterSpacing: ".7px", marginBottom: 10 }}>🌍 Môi trường (số liệu báo cáo đã nhập)</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <KPICard icon="🌫" label="CO₂e Scope 1+2 · KNK 2024" value={f(RESULT_2024.total, 0)} unit="tấn" color={T.violet} sub={`ECC 22/02/2025 · ${growth > 0 ? "+" : ""}${f(growth, 1)} % so với 2023`} onClick={() => setActive("ghg")} />
          <KPICard icon="⚡" label="Điện 2025" value={f(d25 / 1000, 0)} unit="MWh" color={T.amber} sub={`${f(d25 / PRODUCT_TOTAL.y2025, 2)} kWh/tấn · BC BVMT 2025`} onClick={() => setActive("energy")} />
          <KPICard icon="🌊" label="Nước thải 2025 (cao nhất / giới hạn)" value={`${f(wwWorst.pct, 0)}%`} color={wwWorst.pct >= 80 ? T.amber : T.green} sub={`${wwWorst.key} ${f(wwWorst.value, 0)}/${f(wwWorst.limit, 0)} mg/L · 6 thông số`} onClick={() => setActive("wastewater")} />
          <KPICard icon="☣" label="CTNH 2025" value={f(CTNH_TOTAL.y2025 / 1000, 2)} unit="tấn" color={T.red} sub="Cao Gia Quý · BC BVMT 2025" onClick={() => setActive("waste")} />
        </div>
      </div>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: T.dim, textTransform: "uppercase", letterSpacing: ".7px", marginBottom: 10 }}>🛡 An toàn & kiểm soát (số nhập trong ứng dụng)</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <KPICard icon="👷" label="Nhà thầu trong NM" value={inside} color={T.green} sub={`${pending} chờ induction`} onClick={() => setActive("contractors")} />
          <KPICard icon="📋" label="PTW đang hoạt động" value={activePTW} color={T.blue} sub="Permit to Work" onClick={() => setActive("contractors")} />
          <KPICard icon="✅" label="Tuân thủ checklist" value={safetyPct == null ? "—" : `${f(safetyPct, 1)}%`} color={safetyPct == null ? T.sub : safetyPct >= 90 ? T.green : T.amber} sub={safetyPct == null ? "Chưa có checklist hoàn thành" : `${done.length} checklist đã xong`} onClick={() => setActive("safety")} />
          <KPICard icon="🚨" label="Sự cố đang mở" value={openInc} color={openInc > 0 ? T.red : T.green} sub={`${incidents.length} sự cố đã ghi`} onClick={() => setActive("incidents")} />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 14, marginBottom: 14 }}>
        <div style={card}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>📈 Điện (kWh) và sản lượng (tấn) theo tháng 2025</div>
          <div style={{ fontSize: 10, color: T.dim, marginBottom: 8 }}>Nguồn: Báo cáo KTMT 2025 (tổng khớp Báo cáo BVMT 2025: {f(d25)} kWh; {f(PRODUCT_TOTAL.y2025)} t)</div>
          <ResponsiveContainer width="100%" height={170}>
            <AreaChart data={kwh}>
              <CartesianGrid strokeDasharray="3 3" stroke={T.border} /><XAxis dataKey="m" tick={{ fontSize: 9, fill: T.dim }} />
              <YAxis yAxisId="l" tick={{ fontSize: 9, fill: T.dim }} /><YAxis yAxisId="r" orientation="right" tick={{ fontSize: 9, fill: T.dim }} />
              <Tooltip content={<ChartTip />} />
              <Area yAxisId="l" type="monotone" dataKey="kwh" stroke={T.amber} fill={T.amber + "33"} strokeWidth={2} name="kWh" />
              <Area yAxisId="r" type="monotone" dataKey="npk" stroke={T.green} fill={T.green + "22"} strokeWidth={2} name="Sản lượng (t)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div style={card}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>🎯 Quan trắc 2025: mức cao nhất so với giới hạn (%)</div>
          <div style={{ fontSize: 10, color: T.dim, marginBottom: 8 }}>NT = nước thải (QCVN 40 cột A × Kq × Kf), KT = khí thải</div>
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={bars} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={T.border} /><XAxis type="number" domain={[0, 100]} tick={{ fontSize: 9, fill: T.dim }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: T.sub }} width={86} />
              <Tooltip content={<ChartTip />} /><ReferenceLine x={100} stroke={T.red} strokeDasharray="4 3" />
              <Bar dataKey="pct" fill={T.green} radius={[0, 4, 4, 0]} name="% giới hạn" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ ...card, marginBottom: 14 }}>
        <SectionHeader title="⏰ Hạn sắp tới" />
        {ups.length === 0 ? <Empty>Không có hạn trong cửa sổ hiển thị.</Empty> : ups.map(u => (
          <div key={u.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "7px 0", borderBottom: `1px solid ${T.border}22`, alignItems: "center" }}>
            <div style={{ minWidth: 0 }}><div style={{ fontSize: 12, color: T.text }}>{u.label}</div><div style={{ fontSize: 10, color: T.dim }}>{u.source}</div></div>
            <div style={{ textAlign: "right", flexShrink: 0 }}><div style={{ fontSize: 12, fontWeight: 700, color: u.daysLeft < 0 ? T.red : u.daysLeft <= 14 ? T.amber : T.green }}>{u.daysLeft < 0 ? `quá ${-u.daysLeft} ngày` : `còn ${u.daysLeft} ngày`}</div><div style={{ fontSize: 10, color: T.dim }}>{u.date.split("-").reverse().join("/")}</div>
              {u.custom && <span onClick={() => setCustom(c => c.filter(x => x.id !== u.id.replace(/^c/, "c")))} style={{ fontSize: 10, color: T.red, cursor: "pointer" }}>xóa</span>}</div>
          </div>))}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          <input aria-label="Nội dung hạn" value={nd.label} onChange={e => setNd({ ...nd, label: e.target.value })} placeholder="Hạn tùy chỉnh (vd. Quan trắc định kỳ Q1/2027)" style={{ ...inp, flex: "1 1 220px" }} />
          <input aria-label="Ngày hạn" type="date" value={nd.date} onChange={e => setNd({ ...nd, date: e.target.value })} style={{ ...inp, flex: "0 0 150px" }} />
          <Btn onClick={addDeadline} small>+ Thêm hạn</Btn>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <div style={card}>
          <SectionHeader title="👷 Nhà thầu" action={<span onClick={() => setActive("contractors")} style={{ fontSize: 11, color: T.green, cursor: "pointer", fontWeight: 700 }}>Xem tất cả →</span>} />
          {contractors.length === 0 ? <Empty>Chưa có nhà thầu. Đăng ký ở mục Quản Lý Nhà Thầu.</Empty> : contractors.slice(0, 4).map(c => (
            <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: `1px solid ${T.border}22` }}>
              <div><div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>{c.name}</div><div style={{ fontSize: 10, color: T.sub, marginTop: 1 }}>{c.company}</div></div><StatusChip status={c.status} />
            </div>))}
        </div>
        <div style={card}>
          <SectionHeader title="🚨 Sự cố gần đây" action={<span onClick={() => setActive("incidents")} style={{ fontSize: 11, color: T.red, cursor: "pointer", fontWeight: 700 }}>Xem tất cả →</span>} />
          {incidents.length === 0 ? <Empty>Chưa ghi nhận sự cố.</Empty> : incidents.slice(0, 3).map(inc => (
            <div key={inc.id} style={{ padding: "7px 0", borderBottom: `1px solid ${T.border}22` }}>
              <div style={{ display: "flex", gap: 6, marginBottom: 3 }}><TypePill type={inc.type} /><SevPill sev={inc.severity} /></div>
              <div style={{ fontSize: 11, color: T.sub }}>{inc.area} · {inc.date}</div>
            </div>))}
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── Nước thải ─────────────────────────
export function WastewaterModule() {
  const [yr, setYr] = useState("2025");
  const d = WASTEWATER[yr], ks = Object.keys(WASTEWATER.limits), s = SAMPLING[yr].ww, mx = wastewaterMax(yr), worst = mx.reduce((a, b) => (b.pct > a.pct ? b : a), mx[0]);
  const num = v => (typeof v === "number" ? v : typeof v === "string" && v.startsWith("<") ? Number(v.slice(1).replace(",", ".")) : 0);
  const chart = s.map((dt, i) => ({ m: `Đợt ${i + 1}`, COD: num(d.COD[i]), TSS: num(d.TSS[i]) }));
  return (
    <div className="anim-fade">
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>{["2024", "2025"].map(y => <span key={y} onClick={() => setYr(y)} style={{ cursor: "pointer", padding: "6px 14px", borderRadius: 999, fontSize: 12, border: `1px solid ${yr === y ? T.green : T.border}`, color: yr === y ? T.green : T.sub }}>Năm {y}</span>)}</div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
        <KPICard icon="🌊" label="Công suất HTXLNT (GPMT 2986)" value="120" unit="m³/ngày đêm" color={T.cyan} sub="Anoxic–MBBR–Aerotank · xả sông Vàm Cỏ Đông" />
        <KPICard icon="⚗" label={`${worst.key} cao nhất ${yr}`} value={f(worst.value, 0)} unit="mg/L" color={worst.pct >= 80 ? T.amber : T.green} sub={`Giới hạn ${f(worst.limit, worst.limit < 1 ? 3 : 0)} mg/L (${f(worst.pct, 0)} %)`} />
        <KPICard icon="📅" label="Đợt quan trắc" value={`${s.length}/4`} color={T.blue} sub={`Lấy mẫu: ${s.join(" · ")}`} />
        <KPICard icon="🔬" label="Thông số đã đo" value={ks.length} color={T.amber} sub="COD, TSS, Pb, Cd, Hg, As" />
      </div>
      <AlertBox level="warn" msg="Báo cáo BVMT chỉ có 6 thông số đầu ra. QCVN 40:2011 cột A còn giới hạn BOD₅, amoni, tổng N, tổng P, clo dư, coliform… — chưa có số liệu quan trắc đầu ra cho các thông số này (xem tab Kiểm Toán Môi Trường, mục “Phụ lục 1”)." compact />
      <div style={{ ...card, marginBottom: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 12 }}>COD và TSS sau xử lý theo đợt (mg/L)</div>
        <ResponsiveContainer width="100%" height={190}>
          <LineChart data={chart}><CartesianGrid strokeDasharray="3 3" stroke={T.border} /><XAxis dataKey="m" tick={{ fontSize: 9, fill: T.dim }} /><YAxis tick={{ fontSize: 9, fill: T.dim }} />
            <Tooltip content={<ChartTip />} /><Legend wrapperStyle={{ fontSize: 10 }} />
            <ReferenceLine y={WASTEWATER.limits.COD} stroke={T.red} strokeDasharray="4 3" label={{ value: "COD 99", fontSize: 9, fill: T.red }} />
            <Line type="monotone" dataKey="COD" stroke={T.amber} strokeWidth={2} dot /><Line type="monotone" dataKey="TSS" stroke={T.cyan} strokeWidth={2} dot />
          </LineChart>
        </ResponsiveContainer>
        <div style={{ fontSize: 10, color: T.dim }}>“KPH”/“&lt;x” vẽ ở 0 / x. Giới hạn = QCVN 40:2011/BTNMT cột A × Kq 1,2 × Kf 1,1 (theo báo cáo).</div>
      </div>
      <Table heads={["Thông số", "Giới hạn", ...s.map((_, i) => `Đợt ${i + 1}`)]} rows={ks.map(k => (
        <tr key={k}><TD><b style={{ color: T.text }}>{k}</b></TD><TD>{WASTEWATER.limits[k]}</TD>{d[k].map((v, i) => <TD key={i}>{v ?? "—"}</TD>)}</tr>))} />
    </div>
  );
}

// ───────────────────────── Năng lượng ─────────────────────────
export function EnergyModule() {
  const [yr, setYr] = useState(2025);
  const ef = efGridFor(yr);
  const rows = yr === 2025 ? REPORT_2025.kWh.map((k, i) => ({ m: `T${i + 1}`, kwh: k, npk: REPORT_2025.production[i] }))
    : MONTHLY_2023.kwh.map((k, i) => ({ m: `T${i + 1}`, kwh: k, npk: MONTHLY_2023.npkGranulated[i] + MONTHLY_2023.npkBlended[i] }));
  const total = rows.reduce((a, b) => a + b.kwh, 0), prod = rows.reduce((a, b) => a + b.npk, 0);
  return (
    <div className="anim-fade">
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>{[2023, 2025].map(y => <span key={y} onClick={() => setYr(y)} style={{ cursor: "pointer", padding: "6px 14px", borderRadius: 999, fontSize: 12, border: `1px solid ${yr === y ? T.green : T.border}`, color: yr === y ? T.green : T.sub }}>Năm {y}</span>)}</div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
        <KPICard icon="⚡" label={`Điện ${yr}`} value={f(total / 1000, 0)} unit="MWh" color={T.amber} sub={yr === 2025 ? "Báo cáo KTMT 2025 · khớp BC BVMT" : "Báo cáo KNK 2023, Phụ lục 2.7"} />
        <KPICard icon="📦" label="Sản lượng" value={f(prod, 0)} unit="tấn" color={T.green} sub={yr === 2025 ? "BC BVMT 2025: 450.985 t" : "KNK 2023: tạo hạt + trộn"} />
        <KPICard icon="📊" label="Suất tiêu hao điện" value={f(total / prod, 2)} unit="kWh/tấn" color={T.blue} sub="Tính từ tổng cả năm" />
        <KPICard icon="🌫" label={`Scope 2 (EF ${f(ef.value, 4)})`} value={f((total / 1000) * ef.value, 0)} unit="tCO₂e" color={T.violet} sub={ef.confirmed ? ef.source : `Tạm dùng hệ số ${ef.year} — chờ công văn ${yr}`} />
      </div>
      {!ef.confirmed && <AlertBox level="warn" msg={`Chưa có hệ số lưới điện năm ${yr} do Bộ công bố trong app; đang dùng hệ số năm ${ef.year}. Thay khi có công văn (tab Kiểm Kê KNK cho phép nhập hệ số theo năm).`} compact />}
      <div style={card}>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 12 }}>Điện (kWh) và sản lượng (tấn) theo tháng — {yr}</div>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={rows}><CartesianGrid strokeDasharray="3 3" stroke={T.border} /><XAxis dataKey="m" tick={{ fontSize: 9, fill: T.dim }} />
            <YAxis yAxisId="l" tick={{ fontSize: 9, fill: T.dim }} /><YAxis yAxisId="r" orientation="right" tick={{ fontSize: 9, fill: T.dim }} /><Tooltip content={<ChartTip />} />
            <Bar yAxisId="l" dataKey="kwh" fill={T.amber} opacity={.85} radius={[4, 4, 0, 0]} name="kWh" /><Bar yAxisId="r" dataKey="npk" fill={T.green} opacity={.7} radius={[4, 4, 0, 0]} name="Tấn" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ───────────────────────── Chất thải ─────────────────────────
const yearsW = ["y2023", "y2024", "y2025"];
export function WasteModule() {
  const [yr, setYr] = useState("y2025");
  const rows = yearsW.map(y => ({ m: y.slice(1), CTNH: CTNH_TOTAL[y] / 1000, CTRSH: CTRSH[y], "CTRCNTT chuyển giao": (CTRCNTT[0][y] + CTRCNTT[3][y]) / 1000 }));
  const reuse = y => CTRCNTT.filter((_, i) => i !== 0 && i !== 3).reduce((a, b) => a + b[y], 0) / 1000;
  return (
    <div className="anim-fade">
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>{yearsW.map(y => <span key={y} onClick={() => setYr(y)} style={{ cursor: "pointer", padding: "6px 14px", borderRadius: 999, fontSize: 12, border: `1px solid ${yr === y ? T.green : T.border}`, color: yr === y ? T.green : T.sub }}>Năm {y.slice(1)}</span>)}</div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
        <KPICard icon="☣" label={`CTNH ${yr.slice(1)}`} value={f(CTNH_TOTAL[yr] / 1000, 3)} unit="tấn" color={T.red} sub="Cao Gia Quý · TT 02/2022" />
        <KPICard icon="♻" label="Sinh hoạt" value={f(CTRSH[yr], 2)} unit="tấn" color={T.sub} sub={`Thu gom: ${CTRSH.receiver[yr.slice(1)] || "—"}`} />
        <KPICard icon="🗑" label="CTRCNTT chuyển giao" value={f((CTRCNTT[0][yr] + CTRCNTT[3][yr]) / 1000, 1)} unit="tấn" color={T.amber} sub="Chân Lý + xỉ than (Hoàng Phúc Tín)" />
        <KPICard icon="🔁" label="Tái sử dụng tại chỗ" value={f(reuse(yr), 0)} unit="tấn" color={T.green} sub="Nguyên liệu, bao bì, thành phẩm dùng lại" />
      </div>
      <div style={{ ...card, marginBottom: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Chất thải theo năm (tấn) — Báo cáo công tác BVMT</div>
        <div style={{ fontSize: 10, color: T.dim, marginBottom: 8 }}>Dầu nhớt thải ghi cả ở CTNH (chuyển giao) và “làm nhiên liệu tại cơ sở” — cần thống nhất (xem tab Báo Cáo BVMT).</div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={rows}><CartesianGrid strokeDasharray="3 3" stroke={T.border} /><XAxis dataKey="m" tick={{ fontSize: 9, fill: T.dim }} /><YAxis tick={{ fontSize: 9, fill: T.dim }} /><Tooltip content={<ChartTip />} /><Legend wrapperStyle={{ fontSize: 10 }} />
            <Bar dataKey="CTNH" fill={T.red} radius={[4, 4, 0, 0]} /><Bar dataKey="CTRSH" fill={T.sub} radius={[4, 4, 0, 0]} /><Bar dataKey="CTRCNTT chuyển giao" fill={T.amber} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Table heads={["CTNH", "Mã", "Khối lượng (kg)"]} rows={CTNH.map(c => <tr key={c.code}><TD>{c.name}</TD><TD><Mono c={T.sub}>{c.code}</Mono></TD><TD>{f(c[yr])}</TD></tr>)} />
    </div>
  );
}

// ───────────────────────── GRI ─────────────────────────
export function GRIModule({ incidents = [], checklists = [] }: any) {
  const [year, setYear] = useState(2024);
  const demo = demoMode();
  const act = year === 2023 ? ACTIVITY_2023 : year === 2024 ? ACTIVITY_2024 : ACTIVITY_2025_KTMT;
  const res = useMemo(() => computeYear(act, year === 2023 ? OPTS_2023 : OPTS_2024), [year]);
  const y = "y" + year, w = key => ({ kwh: UTILITIES.kWh[y], coal: UTILITIES.coalT[y], water: UTILITIES.waterM3[y] }[key]);
  const ef = efGridFor(year);
  const rows = [
    ["GRI 302-1", "Năng lượng tiêu thụ", T.amber, [["Điện mua lưới", `${f(act.kwh / 1000, 1)} MWh`, `EF ${act.efGrid}`], ["Than", `${f(act.coal, 1)} tấn`, "Lò hơi, lò sấy"], ["Dầu DO + xăng", `${f(act.doVeh + act.doGen + act.gasoline)} lít`, "Xe nâng, xe nội bộ"]]],
    ["GRI 303-5", "Nước", T.cyan, [["Nước cấp", `${f(w("water"))} m³`, "BC BVMT"], ["Nước thải xả", `${f(UTILITIES.wastewaterM3[y])} m³`, "Con số ghi cả 3 năm giống nhau"]]],
    ["GRI 305-1/2/4", "Phát thải KNK", T.violet, [...res.rows.filter(r => r.co2e > 0).map(r => [r.label, `${f(r.co2e, 2)} tCO₂e`, `Phạm vi ${r.scope}`]), ["Tổng", `${f(res.total, 2)} tCO₂e`, year === 2025 ? "Nháp theo KTMT 2025" : "Khớp báo cáo kiểm kê"], ["Cường độ", `${res.intensity != null ? f(res.intensity, 1) : "—"} kgCO₂e/tấn`, "GRI 305-4"]]],
    ["GRI 306", "Chất thải", T.red, [["CTNH", `${f(CTNH_TOTAL[y] / 1000, 3)} tấn`, "BC BVMT"], ["CTRSH", `${f(CTRSH[y], 2)} tấn`, ""], ["CTRCNTT chuyển giao", `${f((CTRCNTT[0][y] + CTRCNTT[3][y]) / 1000, 1)} tấn`, ""]]],
    ["GRI 403-9", "An toàn lao động", T.green, [["Sự cố đã ghi", `${incidents.length}`, "Nhập trong ứng dụng"], ["Checklist đã xong", `${checklists.filter(c => c.done).length}`, ""]]],
  ];
  const csv = () => dl(`gri-${year}${demo ? "-DEMO" : ""}.csv`, [demo ? `# ${DEMO_NOTE}` : "", "Mã GRI;Chỉ tiêu;Giá trị;Ghi chú", ...rows.flatMap(([c, t, , rr]) => rr.map(([a, b, n]) => [c, `${t} — ${a}`, b, n].join(";")))].filter(Boolean).join("\n"));
  return (
    <div className="anim-fade">
      <AlertBox level="info" msg="Số liệu lấy từ Báo cáo công tác BVMT và báo cáo kiểm kê KNK đã nhập; phát thải tính bằng đúng phương pháp báo cáo. Năm 2025 là bản nháp theo KTMT 2025 (chưa có báo cáo kiểm kê chính thức)." compact />
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", margin: "12px 0 16px" }}>
        {[2023, 2024, 2025].map(yy => <span key={yy} onClick={() => setYear(yy)} style={{ cursor: "pointer", padding: "6px 14px", borderRadius: 999, fontSize: 12, border: `1px solid ${year === yy ? T.green : T.border}`, color: year === yy ? T.green : T.sub }}>Năm {yy}</span>)}
        <Btn onClick={csv} color={T.green} small>⬇ Xuất CSV</Btn>
        {demo && <Pill label="DEMO — không dùng nộp cơ quan" color={T.amber} size={9} />}
      </div>
      {year === 2025 && !ef.confirmed && <AlertBox level="warn" msg="Hệ số lưới điện 2025 chưa được xác nhận (đang dùng 0,6592 của năm 2024)." compact />}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
        <KPICard icon="🌫" label="Tổng CO₂e Scope 1+2" value={f(res.total, 0)} unit="tCO₂e" color={T.violet} />
        <KPICard icon="⚡" label="Điện" value={f(act.kwh / 1000, 0)} unit="MWh" color={T.amber} />
        <KPICard icon="☣" label="CTNH" value={f(CTNH_TOTAL[y] / 1000, 3)} unit="tấn" color={T.red} />
      </div>
      {rows.map(([code, title, color, rr]) => (
        <div key={code} style={{ background: T.card, border: `1px solid ${color}33`, borderLeft: `4px solid ${color}`, borderRadius: 12, padding: "14px 16px", marginBottom: 10 }}>
          <div style={{ marginBottom: 8 }}><Mono c={T.dim} s={9}>{code}</Mono><div style={{ fontSize: 13, fontWeight: 700, color: T.text, marginTop: 3 }}>{title}</div></div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}><tbody>{rr.map(([l, v, n]) => (
            <tr key={l}><td style={{ padding: "4px 0", fontSize: 11, color: T.sub }}>{l}</td><td style={{ padding: "4px 10px", fontSize: 14, fontWeight: 800, color, textAlign: "right", whiteSpace: "nowrap" }}>{v}</td><td style={{ padding: "4px 0", fontSize: 10, color: T.dim }}>{n}</td></tr>))}</tbody></table>
        </div>))}
    </div>
  );
}

// ───────────────────────── Hóa chất ─────────────────────────
const DEMO_STOCK = { "Amoniac (NH₃)": [3400, 1000, "kg", "Bồn NH3-1"], "Natri hydroxit (NaOH)": [180, 250, "kg", "Kho B1"] };
export function ChemModule() {
  const demo = demoMode();
  const [rows, setRows] = usePersisted("hse-chem-v1", () => CONTROLLED_CHEMICALS.map(c => { const d = demo ? DEMO_STOCK[c.name] : null; return { name: c.name, hazard: c.hazard, note: c.note, stock: d ? d[0] : "", min: d ? d[1] : "", unit: d ? d[2] : "kg", loc: d ? d[3] : "" }; }));
  const set = (i, k, v) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const low = rows.filter(r => r.stock !== "" && r.min !== "" && Number(r.stock) <= Number(r.min));
  const filled = rows.filter(r => r.stock !== "").length;
  return (
    <div className="anim-fade">
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
        <KPICard icon="🧪" label="Hóa chất kiểm soát" value={rows.length} color={T.green} sub="Danh mục theo hồ sơ nhà máy" />
        <KPICard icon="📋" label="Đã nhập tồn kho" value={`${filled}/${rows.length}`} color={filled === rows.length ? T.green : T.amber} sub="Nhập số thực tế để bật cảnh báo" />
        <KPICard icon="⚠" label="Dưới mức tối thiểu" value={low.length} color={low.length ? T.red : T.green} sub={low.map(c => c.name).join(", ") || "Chưa có cảnh báo"} />
      </div>
      {demo && <AlertBox level="info" msg="Chế độ DEMO: tồn kho mẫu cho hai hóa chất. Dữ liệu thật bắt đầu trống." compact />}
      {low.length > 0 && <AlertBox level="err" msg={`Cần nhập: ${low.map(c => `${c.name} (còn ${c.stock} ${c.unit}, tối thiểu ${c.min})`).join(" · ")}`} />}
      <Table heads={["Hóa chất", "Nguy hại", "Tồn kho", "Tối thiểu", "Đơn vị", "Vị trí"]} rows={rows.map((r, i) => {
        const bad = r.stock !== "" && r.min !== "" && Number(r.stock) <= Number(r.min);
        return <tr key={r.name} style={{ background: bad ? T.red + "10" : "transparent" }}>
          <TD><div style={{ fontWeight: 700, color: T.text }}>{r.name}</div>{r.note && <div style={{ fontSize: 10, color: T.dim }}>{r.note}</div>}</TD>
          <TD style={{ fontSize: 11 }}>{r.hazard}</TD>
          <TD><input aria-label={`Tồn kho ${r.name}`} type="number" min="0" value={r.stock} onChange={e => set(i, "stock", e.target.value === "" ? "" : Number(e.target.value))} style={{ ...inp, width: 90 }} /></TD>
          <TD><input aria-label={`Mức tối thiểu ${r.name}`} type="number" min="0" value={r.min} onChange={e => set(i, "min", e.target.value === "" ? "" : Number(e.target.value))} style={{ ...inp, width: 90 }} /></TD>
          <TD><input aria-label={`Đơn vị ${r.name}`} value={r.unit} onChange={e => set(i, "unit", e.target.value)} style={{ ...inp, width: 60 }} /></TD>
          <TD><input aria-label={`Vị trí ${r.name}`} value={r.loc} onChange={e => set(i, "loc", e.target.value)} style={{ ...inp, width: 120 }} /></TD>
        </tr>;
      })} />
    </div>
  );
}

// ───────────────────────── Sao lưu ─────────────────────────
export function BackupModule() {
  const demo = demoMode();
  const [msg, setMsg] = useState(null), [tick, setTick] = useState(0);
  const keys = useMemo(() => backupKeys(), [tick]);
  const size = keys.reduce((a, k) => a + (localStorage.getItem(k) || "").length, 0);
  const doExport = () => { const b = exportBackup(); dl(`hse-sao-luu-${demo ? "demo-" : ""}${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(b, null, 2), "application/json"); setMsg({ ok: true, t: `Đã xuất ${Object.keys(b.data).length} mục.` }); };
  const doImport = async e => {
    const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
    try {
      if (file.size > 6_000_000) throw new Error("Tệp quá lớn.");
      const b = JSON.parse(await file.text()); const err = validateBackup(b); if (err) throw new Error(err);
      if (b.mode !== (demo ? "demo" : "prod") && !confirm(`Tệp sao lưu của chế độ “${b.mode === "demo" ? "DEMO" : "dữ liệu thật"}” nhưng bạn đang ở chế độ “${demo ? "DEMO" : "dữ liệu thật"}”. Vẫn nhập?`)) return;
      if (!confirm(`Nhập ${Object.keys(b.data).length} mục (xuất lúc ${b.exportedAt}) sẽ GHI ĐÈ dữ liệu cùng khóa trên thiết bị này. Tiếp tục?`)) return;
      const n = importBackup(b); setMsg({ ok: true, t: `Đã nhập ${n} mục. Tải lại trang để áp dụng.` }); setTick(t => t + 1);
    } catch (err) { setMsg({ ok: false, t: err.message || "Không đọc được tệp." }); }
  };
  return (
    <div className="anim-fade" style={{ display: "grid", gap: 14 }}>
      <AlertBox level="warn" msg="Dữ liệu nhập trong ứng dụng chỉ lưu trên trình duyệt/thiết bị này. Đổi máy, xóa bộ nhớ hoặc gỡ ứng dụng là mất. Hãy sao lưu định kỳ; khi dùng nhiều thiết bị, dùng đồng bộ máy chủ (tab Nhập Liệu · IoT)." />
      <div style={card}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Sao lưu dữ liệu — chế độ {demo ? "DEMO" : "dữ liệu thật"}</div>
        <div style={{ fontSize: 12, color: T.sub, marginBottom: 10 }}>{keys.length} mục · khoảng {f(size / 1024, 1)} KB. Không gồm phiên đăng nhập.</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <Btn onClick={doExport} color={T.green}>⬇ Xuất tệp sao lưu (.json)</Btn>
          <label style={{ cursor: "pointer", background: T.amber + "22", color: T.amber, border: `1px solid ${T.amber}66`, borderRadius: 10, padding: "10px 14px", fontSize: 13, fontWeight: 700, minHeight: 44, display: "inline-flex", alignItems: "center" }}>⬆ Nhập tệp sao lưu<input type="file" accept="application/json,.json" onChange={doImport} style={{ display: "none" }} /></label>
        </div>
        {msg && <div style={{ marginTop: 10, fontSize: 12, color: msg.ok ? T.green : T.red }}>{msg.t}</div>}
      </div>
      <div style={card}><div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Các mục sẽ được sao lưu</div>{keys.length === 0 ? <Empty>Chưa có dữ liệu nào được lưu.</Empty> : keys.map(k => <div key={k} style={{ fontSize: 11, color: T.sub, padding: "2px 0" }}><Mono c={T.sub}>{k}</Mono> · {f((localStorage.getItem(k) || "").length / 1024, 1)} KB</div>)}</div>
    </div>
  );
}
