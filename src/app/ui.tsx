// @ts-nocheck
"use client";
// Giao diện dùng chung: màu, CSS toàn cục, thành phần cơ bản (tách từ HSEApp.tsx).
import { useState, useEffect, useRef, useCallback, useMemo } from "react";

// ═══════════════════════════════════════════════════════════════
// DESIGN SYSTEM — Industrial Precision
// ═══════════════════════════════════════════════════════════════
export const T = {
  bg:      "#05080f",
  surface: "#090d17",
  card:    "#0d1320",
  card2:   "#111827",
  border:  "#162030",
  border2: "#1d2d40",
  // Accents
  green:  "#00e5a0",
  red:    "#ff3860",
  amber:  "#ffb020",
  blue:   "#3b9eff",
  violet: "#8b5cf6",
  cyan:   "#06d6d0",
  orange: "#ff7043",
  // Text
  text:   "#dde8f5",
  sub:    "#93afc9",
  dim:    "#6f8ba6",
  ghost:  "#1a2535",
};

export const G = {
  green:  `linear-gradient(135deg, #00e5a0, #00b37d)`,
  red:    `linear-gradient(135deg, #ff3860, #c0143c)`,
  amber:  `linear-gradient(135deg, #ffb020, #e08800)`,
  blue:   `linear-gradient(135deg, #3b9eff, #1a70d4)`,
  violet: `linear-gradient(135deg, #8b5cf6, #6d28d9)`,
  cyan:   `linear-gradient(135deg, #06d6d0, #0598aa)`,
  orange: `linear-gradient(135deg, #ff7043, #d84315)`,
};

// ═══════════════════════════════════════════════════════════════
// GLOBAL CSS
// ═══════════════════════════════════════════════════════════════
export const CSS = `
*{box-sizing:border-box;margin:0;padding:0;}
body{background:${T.bg};color:${T.text};font-family:'Outfit',sans-serif;}
::-webkit-scrollbar{width:4px;height:4px;}
::-webkit-scrollbar-track{background:${T.bg};}
::-webkit-scrollbar-thumb{background:${T.border2};border-radius:2px;}
input,select,textarea{font-family:'Outfit',sans-serif!important;}
input::placeholder,textarea::placeholder{color:${T.dim}!important;}
@keyframes fadeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@keyframes pop{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:scale(1)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulseGlow{0%,100%{opacity:.5}50%{opacity:1}}
@keyframes shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}
@keyframes slideIn{from{opacity:0;transform:translateX(-12px)}to{opacity:1;transform:translateX(0)}}
@keyframes ripple{to{transform:scale(2.5);opacity:0}}
@keyframes scanBar{0%{top:10%}50%{top:80%}100%{top:10%}}
@keyframes countUp{from{opacity:0;transform:scale(.88)}to{opacity:1;transform:scale(1)}}
.anim-fade{animation:fadeIn .28s ease-out}
.anim-pop{animation:pop .22s ease-out}
.anim-slide{animation:slideIn .22s ease-out}
.skeleton{background:linear-gradient(90deg,${T.border} 25%,${T.ghost} 50%,${T.border} 75%);background-size:200% 100%;animation:shimmer 1.5s infinite;border-radius:6px;}
button:active{transform:scale(.97)!important;}
@media (max-width:820px){
  input,select,textarea{font-size:16px!important;}
  [style*="grid-template-columns:"]:not([style*="auto-fit"]):not([style*="auto-fill"]){grid-template-columns:minmax(0,1fr)!important;}
  main table{display:block;overflow-x:auto;max-width:100%;-webkit-overflow-scrolling:touch;}
  main img,main svg,main canvas{max-width:100%;}
  main pre{white-space:pre-wrap;word-break:break-word;}
}
@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition-duration:.01ms!important;}}
`;

// ═══════════════════════════════════════════════════════════════
// PRIMITIVE COMPONENTS
// ═══════════════════════════════════════════════════════════════
export const Mono = ({ c, s=11, w=600, children }: any) => (
  <span style={{ fontFamily:"'DM Mono',monospace", fontSize:s, color:c||T.sub, fontWeight:w }}>{children}</span>
);

export const Syne = ({ s=14, w=700, c, children, style={} }: any) => (
  <span style={{ fontFamily:"'Syne',sans-serif", fontSize:s, fontWeight:w, color:c||T.text, ...style }}>{children}</span>
);

export function Pill({ label, color, bg, size=10 }: any) {
  return <span style={{ fontSize:size, fontWeight:700, color, background:bg||color+"20", padding:`${size>10?"3px 9px":"2px 7px"}`, borderRadius:20, whiteSpace:"nowrap", letterSpacing:".3px" }}>{label}</span>;
}

export function Dot({ color, pulse=false, size=7 }: any) {
  return <span style={{ display:"inline-block", width:size, height:size, borderRadius:"50%", background:color, boxShadow:pulse?`0 0 8px ${color}66`:"none", animation:pulse?"pulseGlow 2s ease-in-out infinite":"none", flexShrink:0 }} />;
}

export function Divider({ margin="12px 0" }: any) {
  return <div style={{ height:1, background:T.border, margin }} />;
}

export function Spinner({ size=16, color=T.green }: any) {
  return <span style={{ display:"inline-block", width:size, height:size, border:`2px solid ${T.border}`, borderTop:`2px solid ${color}`, borderRadius:"50%", animation:"spin .7s linear infinite", flexShrink:0 }} />;
}

export function KPICard({ icon, label, value, unit, color, sub, loading, trend, onClick }: any) {
  return (
    <div onClick={onClick} {...(onClick ? { role:"button", tabIndex:0, onKeyDown:(e)=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); onClick(e); } } } : {})} className="anim-pop" style={{
      background:T.card, border:`1px solid ${T.border}`,
      borderTop:`2px solid ${color}`, borderRadius:14,
      padding:"16px 16px 14px", flex:1, minWidth:130,
      cursor:onClick?"pointer":"default", transition:"border-color .15s",
    }}
    onMouseEnter={e=>onClick&&(e.currentTarget.style.borderColor=color+"88")}
    onMouseLeave={e=>onClick&&(e.currentTarget.style.borderColor=T.border)}>
      {icon && <div style={{ fontSize:20, marginBottom:8 }}>{icon}</div>}
      {loading
        ? <div className="skeleton" style={{ height:28, width:"60%", marginBottom:6 }} />
        : <div style={{ fontSize:26, fontWeight:800, color:T.text, lineHeight:1, animation:"countUp .4s ease-out" }}>
            {value ?? "—"}
            {unit && <span style={{ fontSize:12, color:T.sub, fontWeight:500 }}> {unit}</span>}
          </div>}
      <div style={{ fontSize:10, color:T.sub, marginTop:5, textTransform:"uppercase", letterSpacing:".6px", fontWeight:600 }}>{label}</div>
      {sub && <div style={{ fontSize:10, color, marginTop:4, fontWeight:600 }}>{sub}</div>}
      {trend && <div style={{ fontSize:10, color:trend>0?T.green:T.red, marginTop:3 }}>{trend>0?"▲":"▼"} {Math.abs(trend)}% vs T4</div>}
    </div>
  );
}

export function StatusChip({ status }: any) {
  const m = {
    inside:   { label:"● Trong NM",   color:T.green },
    outside:  { label:"○ Đã ra ngoài",color:T.dim },
    pending:  { label:"◈ Chưa được vào",color:T.amber },
    active:   { label:"● Còn hiệu lực",color:T.green },
    closed:   { label:"○ Đã đóng",    color:T.dim },
    open:     { label:"● Đang mở",    color:T.red },
    done:     { label:"✓ Hoàn thành", color:T.green },
  };
  const s = m[status]||m.outside;
  return <Pill label={s.label} color={s.color} />;
}

export function SevPill({ sev }: any) {
  const m = { minor:{c:T.amber,l:"Nhẹ"}, moderate:{c:T.orange,l:"Trung bình"}, major:{c:T.red,l:"Nghiêm trọng"}, critical:{c:"#ff0033",l:"Khẩn cấp"} };
  const s = m[sev]||m.minor;
  return <Pill label={s.l} color={s.c} />;
}

export function TypePill({ type }: any) {
  const m = { near_miss:{c:T.amber,l:"Cận nguy"}, violation:{c:T.orange,l:"Vi phạm"}, injury:{c:T.red,l:"Chấn thương"}, spill:{c:T.violet,l:"Tràn đổ"}, fire:{c:T.red,l:"Cháy, nổ"}, security:{c:T.blue,l:"An ninh"}, other:{c:T.sub,l:"Khác"} };
  const s = m[type]||m.near_miss;
  return <Pill label={s.l} color={s.c} />;
}

export function ProgressBar({ val, max, color=T.green, h=5 }: any) {
  const pct = Math.min((val/max)*100, 100);
  return (
    <div style={{ width:"100%", height:h, background:T.border, borderRadius:h/2, overflow:"hidden" }}>
      <div style={{ width:`${pct}%`, height:"100%", background:color, borderRadius:h/2, transition:"width .5s ease" }} />
    </div>
  );
}

// Input / Form
export function Field({ label, hint, error, children }: any) {
  return (
    <div style={{ marginBottom:14 }}>
      {label && <div style={{ fontSize:10, fontWeight:700, color:T.sub, marginBottom:6, textTransform:"uppercase", letterSpacing:".6px" }}>{label}</div>}
      {children}
      {hint && <div style={{ fontSize:10, color:T.dim, marginTop:4 }}>{hint}</div>}
      {error && <div style={{ fontSize:10, color:T.red, marginTop:4 }}>⚠ {error}</div>}
    </div>
  );
}

export const inputStyle = (focus) => ({
  width:"100%", background:T.ghost, border:`1.5px solid ${focus?T.green:T.border}`,
  borderRadius:10, padding:"10px 13px", color:T.text, fontSize:13,
  outline:"none", fontFamily:"'Outfit',sans-serif", transition:"border-color .15s",
});

export function Input({ label, hint, multiline, ...props }: any) {
  const [f, setF] = useState(false);
  const s = inputStyle(f);
  return (
    <Field label={label} hint={hint}>
      {multiline
        ? <textarea rows={3} {...props} style={{...s, resize:"none"}} onFocus={()=>setF(true)} onBlur={()=>setF(false)} />
        : <input {...props} style={s} onFocus={()=>setF(true)} onBlur={()=>setF(false)} />}
    </Field>
  );
}

export function Select({ label, options, ...props }: any) {
  return (
    <Field label={label}>
      <select {...props} style={{ ...inputStyle(false), cursor:"pointer" }}>
        {options.map(o=><option key={o.v??o} value={o.v??o}>{o.l??o}</option>)}
      </select>
    </Field>
  );
}

export function Btn({ children, onClick, color=T.green, loading, small, outline, full, disabled, variant="solid" }: any) {
  const s = {
    background: outline||variant==="ghost" ? "transparent" : (loading||disabled ? T.ghost : color),
    color: outline||variant==="ghost" ? color : loading||disabled ? T.sub : color===T.red ? "#fff" : "#04120d",
    border: outline||variant==="ghost" ? `1.5px solid ${color}44` : "none",
    borderRadius: small ? 9 : 12,
    padding: small ? "7px 14px" : "11px 20px",
    fontSize: small ? 11 : 13,
    fontWeight: 700, fontFamily:"'Outfit',sans-serif",
    cursor: loading||disabled ? "not-allowed" : "pointer",
    display:"inline-flex", alignItems:"center", justifyContent:"center", gap:7,
    width: full ? "100%" : "auto",
    transition:"all .15s",
    opacity: disabled ? .5 : 1,
    letterSpacing:".2px",
  };
  return <button onClick={onClick} disabled={loading||disabled} style={s}>{loading ? <Spinner size={12} color={outline?color:"#fff"} /> : children}</button>;
}

export function Table({ heads, rows, emptyMsg="Không có dữ liệu" }: any) {
  return (
    <div style={{ overflowX:"auto" }}>
      <table style={{ width:"100%", borderCollapse:"collapse" }}>
        <thead>
          <tr>
            {heads.map(h=>(
              <th key={h} style={{ textAlign:"left", padding:"8px 12px", color:T.dim, borderBottom:`1px solid ${T.border}`, fontSize:10, textTransform:"uppercase", letterSpacing:".6px", fontWeight:700, whiteSpace:"nowrap" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length===0
            ? <tr><td colSpan={heads.length} style={{ padding:"30px 12px", textAlign:"center", color:T.dim, fontSize:12 }}>{emptyMsg}</td></tr>
            : rows}
        </tbody>
      </table>
    </div>
  );
}

export const TD = ({ children, style={} }: any) => (
  <td style={{ padding:"11px 12px", borderBottom:`1px solid ${T.border}22`, verticalAlign:"middle", fontSize:12, ...style }}>{children}</td>
);

export function Modal({ show, title, onClose, children, width=520 }: any) {
  useEffect(() => { if (!show) return; const k = (e) => { if (e.key === "Escape") onClose?.(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [show, onClose]);
  if (!show) return null;
  return (
    <div style={{ position:"fixed", inset:0, background:"#000000bb", zIndex:200, display:"flex", alignItems:"center", justifyContent:"center", padding:20 }} onClick={e=>e.target===e.currentTarget&&onClose?.()}>
      <div role="dialog" aria-modal="true" aria-label={typeof title==="string"?title:"Hộp thoại"} className="anim-pop" style={{ background:T.card, borderRadius:20, border:`1px solid ${T.border2}`, width:"100%", maxWidth:width, maxHeight:"90vh", display:"flex", flexDirection:"column", boxShadow:"0 40px 80px #00000088" }}>
        <div style={{ padding:"18px 22px 14px", borderBottom:`1px solid ${T.border}`, display:"flex", justifyContent:"space-between", alignItems:"center", flexShrink:0 }}>
          <Syne s={15}>{title}</Syne>
          <button aria-label="Đóng" onClick={onClose} style={{ background:"none", border:"none", color:T.sub, fontSize:20, cursor:"pointer", lineHeight:1, minWidth:44, minHeight:44 }}>×</button>
        </div>
        <div style={{ overflowY:"auto", padding:"18px 22px 22px", flex:1 }}>{children}</div>
      </div>
    </div>
  );
}

export function AlertBox({ msg, level="info", compact=false }: any) {
  const colors = { info:T.blue, warn:T.amber, err:T.red, ok:T.green };
  const icons  = { info:"ℹ", warn:"⚠", err:"🚨", ok:"✓" };
  const c = colors[level]||T.blue;
  return (
    <div style={{ display:"flex", gap:9, padding:compact?"8px 11px":"11px 14px", background:`${c}10`, border:`1px solid ${c}33`, borderRadius:10, marginBottom:compact?8:12, fontSize:compact?11:12, alignItems:"flex-start" }}>
      <span style={{ color:c, flexShrink:0, fontSize:14 }}>{icons[level]}</span>
      <span style={{ color:T.text, lineHeight:1.5 }}>{msg}</span>
    </div>
  );
}

export function SectionHeader({ title, sub, action }: any) {
  return (
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
      <div>
        <Syne s={14} style={{ display:"block" }}>{title}</Syne>
        {sub && <div style={{ fontSize:11, color:T.sub, marginTop:3 }}>{sub}</div>}
      </div>
      {action}
    </div>
  );
}

export const ChartTip = ({ active, payload, label }: any) => {
  if (!active||!payload?.length) return null;
  return (
    <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:10, padding:"9px 13px", fontSize:11 }}>
      <div style={{ color:T.sub, marginBottom:5 }}>{label}</div>
      {payload.map(p=>(
        <div key={p.dataKey} style={{ color:p.color, fontWeight:600 }}>{p.name||p.dataKey}: <span style={{ color:T.text }}>{typeof p.value==="number"?p.value.toLocaleString():p.value}</span></div>
      ))}
    </div>
  );
};


import React from "react";
/** Bắt lỗi từng tab: một mô-đun hỏng không làm trắng cả ứng dụng. */
export class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { try { console.error("Lỗi mô-đun", err, info?.componentStack); } catch (e) {} }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div role="alert" style={{ background: T.card, border: `1px solid ${T.red}55`, borderRadius: 14, padding: 20, maxWidth: 560, margin: "40px auto" }}>
        <div style={{ fontWeight: 800, color: T.red, marginBottom: 8 }}>Mô-đun này gặp lỗi</div>
        <div style={{ fontSize: 12, color: T.sub, marginBottom: 14, lineHeight: 1.6 }}>Các mục khác vẫn dùng được. Dữ liệu đã nhập không bị mất. Chi tiết: {String(this.state.err?.message || this.state.err).slice(0, 200)}</div>
        <button onClick={() => this.setState({ err: null })} style={{ minHeight: 44, padding: "0 16px", background: T.green + "22", color: T.green, border: `1px solid ${T.green}66`, borderRadius: 10, cursor: "pointer", fontWeight: 700 }}>Thử lại</button>
      </div>
    );
  }
}
