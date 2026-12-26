// @ts-nocheck
"use client";
// Màn hình theo dõi hiện trường: Việc hôm nay và các sổ ghi an toàn, an ninh, PCCC.
import { useEffect, useMemo, useState } from "react";
import { T, Btn, Pill, Modal, AlertBox, Mono, inputStyle } from "../app/ui.tsx";
import { useField, useRecs, useSyncState } from "./FieldContext.tsx";
import { FIELD_ERR } from "../lib/fieldStore.ts";
import { KINDS, TEMPLATES, ZONES, HAZARDS, assetItems, count, problems, visible, todo, entryBlock, nextCheck, localDT, addDays, vn, dt } from "../data/field.ts";
import { usePersisted } from "../lib/usePersisted.ts";
import { upcoming } from "../data/deadlines.ts";
import { printLabels, printPermit, csvOf, download, shrink } from "./print.ts";

const COL = { red: T.red, amber: T.amber, green: T.green, blue: T.blue, dim: T.sub };
const card: any = { background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, padding: 14, minWidth: 0 };
const fold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
const fail = e => alert(FIELD_ERR[Object.keys(FIELD_ERR).find(k => String(e?.message || e).includes(k))] || String(e?.message || e));
const st: any = { ...inputStyle(false), fontSize: 16, minHeight: 44 };

/** Thanh trạng thái đồng bộ: luôn nói rõ dữ liệu đang ở đâu. */
export function SyncBar() {
  const { serverReady, role, docs } = useField(); const s = useSyncState(); const [open, setOpen] = useState(false); const recs = useRecs();
  if (s.direct) return null;
  if (!serverReady) return <AlertBox level="err" msg="Máy chủ chưa có sổ ghi dùng chung. Dữ liệu đang chỉ lưu trên máy này và sẽ tự gửi khi máy chủ sẵn sàng. Quản trị: chạy các tệp trong supabase/migrations." />;
  if (!role) return null;
  const err = s.errors.length, n = s.pendingCount, c = err || s.state === "error" ? T.red : s.state === "offline" || n ? T.amber : T.green;
  const ids = [...new Set(s.errors.map(o => (o.t === "photo" ? o.record : o.id)))];
  return <div style={{ marginBottom: 12 }}>
    <div role="status" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12, color: T.sub }}>
      <span style={{ width: 9, height: 9, borderRadius: 9, background: c }} />
      <span style={{ flex: "1 1 180px" }}>{!s.storageOk ? "Trình duyệt không cho lưu trên máy: giữ ứng dụng mở đến khi gửi xong." : s.state === "syncing" ? "Đang đồng bộ…" : s.state === "offline" ? `Mất kết nối. ${n ? `${n} mục chờ gửi, đã lưu trên máy.` : "Đang xem bản lưu trên máy."}` : s.state === "error" ? "Máy chủ từ chối kết nối. Đăng nhập lại hoặc báo quản trị." : n ? `${n} mục chờ gửi` : s.lastSync ? `Đã đồng bộ lúc ${s.lastSync.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : "Chưa đồng bộ"}</span>
      {err > 0 && <Btn small color={T.red} onClick={() => setOpen(true)}>{ids.length} mục cần xử lý</Btn>}
      <Btn small outline color={T.sub} onClick={() => s.sync()}>Đồng bộ</Btn>
    </div>
    {docs?.conflicts.length > 0 && <AlertBox compact level="warn" msg="Có số liệu báo cáo do người khác vừa sửa. Ứng dụng dùng bản trên máy chủ; bản cũ của máy này nằm trong tệp Sao lưu dữ liệu (mục hse-conflict)." />}
    <Modal show={open && ids.length > 0} title="Mục máy chủ không nhận" onClose={() => setOpen(false)}>
      {ids.map(id => { const r = recs.find(x => x.id === id); const code = s.errors.find(o => (o.t === "photo" ? o.record : o.id) === id)?.error; const K = r && KINDS[r.kind]; return <div key={id} style={{ ...card, marginBottom: 10 }}>
        <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>{r ? `${r.code} · ${K ? K.head(r.data) : r.data.form}` : "Bản ghi đã xóa"}</div><div style={{ fontSize: 12, color: T.amber, margin: "6px 0 10px" }}>{FIELD_ERR[code] || code}</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Btn small outline color={T.sub} onClick={() => s.resolve(id, "discard")}>Bỏ bản của tôi</Btn><Btn small color={T.green} onClick={() => s.resolve(id, "mine")}>{code === "CONFLICT" ? "Ghi bản của tôi" : "Gửi lại"}</Btn></div></div>; })}
    </Modal>
  </div>;
}

function Input({ f, d, set, recs }: any) {
  const v = d[f.k], lab = <div style={{ fontSize: 12, fontWeight: 600, color: T.sub, marginBottom: 5 }}>{f.label}{f.required && <span style={{ color: T.red }}> *</span>}</div>; const span: any = f.wide || f.type === "textarea" ? { gridColumn: "1 / -1" } : {};
  if (f.type === "check") return <label style={{ ...span, display: "flex", gap: 10, alignItems: "center", fontSize: 14, color: T.text, minHeight: 44 }}><input type="checkbox" checked={!!v} onChange={e => set({ [f.k]: e.target.checked })} style={{ width: 22, height: 22, accentColor: T.green }} />{f.label}</label>;
  if (f.type === "multi") return <div style={span} role="group" aria-label={f.label}>{lab}<div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>{f.options.map(o => { const on = (v || []).includes(o); return <button type="button" key={o} aria-pressed={on} onClick={() => set({ [f.k]: on ? v.filter(x => x !== o) : [...(v || []), o] })} style={{ minHeight: 40, padding: "7px 12px", borderRadius: 10, fontFamily: "inherit", fontSize: 13, cursor: "pointer", background: on ? T.green + "22" : T.ghost, color: on ? T.green : T.text, border: `1px solid ${on ? T.green : T.border}` }}>{on ? "✓ " : ""}{o}</button>; })}</div></div>;
  const cs = f.type === "contractor" ? recs.filter(r => r.kind === "contractor") : null;
  return <label style={{ display: "block", minWidth: 0, ...span }}>{lab}
    {cs ? <select value={v || ""} onChange={e => { const c = cs.find(x => x.id === e.target.value); set({ contractor_id: e.target.value, ...(c ? { name: c.data.name, company: c.data.company } : {}) }); }} style={st}><option value="">Chọn</option>{cs.map(c => <option key={c.id} value={c.id}>{c.data.name}, {c.data.company}</option>)}</select>
      : f.type === "select" ? <select value={v || ""} onChange={e => set({ [f.k]: e.target.value })} style={st}><option value="">Chọn</option>{f.options.map(o => <option key={o}>{o}</option>)}</select>
      : f.type === "textarea" ? <textarea rows={3} value={v || ""} onChange={e => set({ [f.k]: e.target.value })} style={{ ...st, resize: "vertical" }} />
      : <input type={f.type === "datetime" ? "datetime-local" : f.type} step="any" inputMode={f.type === "number" ? "decimal" : undefined} value={v ?? ""} onChange={e => set({ [f.k]: e.target.value })} style={st} />}
    {f.hint && <div style={{ fontSize: 11, color: T.dim, marginTop: 3 }}>{f.hint}</div>}</label>;
}
function Photos({ rec, add, setAdd, edit }: any) {
  const { store } = useField(); const [old, setOld] = useState([]), [msg, setMsg] = useState("");
  useEffect(() => { let on = true; setOld([]); if (rec) store.photos(rec.id).then(p => on && setOld(p)).catch(() => on && setMsg("Không tải được ảnh, thử lại khi có mạng.")); return () => { on = false; }; }, [rec?.id, rec?.version]);
  const pick = async e => { setMsg(""); const fs = [...e.target.files]; e.target.value = ""; for (const f of fs) try { const s = await shrink(f); setAdd(a => (a.length + old.length < 10 ? [...a, s] : a)); } catch (x) { setMsg(x.message); } };
  return <div style={{ marginTop: 14 }}><div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
    {[...old.map(s => [s]), ...add.map((s, i) => [s, i])].map(([s, i], n) => <div key={n} style={{ position: "relative" }}><a href={s} download={`anh-${n + 1}.jpg`}><img src={s} alt={`Ảnh hiện trường ${n + 1}`} style={{ width: 84, height: 84, objectFit: "cover", borderRadius: 10, border: `1px solid ${T.border}` }} /></a>{i != null && <button type="button" aria-label="Bỏ ảnh" onClick={() => setAdd(a => a.filter((_, j) => j !== i))} style={{ position: "absolute", top: -8, right: -8, width: 28, height: 28, borderRadius: 28, border: "none", background: T.red, color: "#fff", cursor: "pointer" }}>×</button>}</div>)}
    {edit && <label style={{ minHeight: 44, display: "inline-flex", alignItems: "center", padding: "0 14px", borderRadius: 10, border: `1px dashed ${T.sub}`, color: T.text, fontSize: 13, cursor: "pointer" }}>📷 Thêm ảnh<input type="file" accept="image/*" multiple onChange={pick} style={{ position: "absolute", opacity: 0, width: 1, height: 1 }} /></label>}
  </div>{msg && <div style={{ fontSize: 12, color: T.amber, marginTop: 6 }}>{msg}</div>}</div>;
}

const start = kind => { const now = localDT(), d: any = {}; for (const f of KINDS[kind].fields) if (f.type === "datetime" && f.k !== "to") d[f.k] = now; if (kind === "fireasset") d.check_days = 30; if (kind === "ptw") d.to = now.slice(0, 11) + "17:00"; if (kind === "action") d.due = addDays(now.slice(0, 10), 7); return d; };

/** Xem, nhập, đổi trạng thái một bản ghi. */
function Editor({ kind, rec, preset, onClose, onCheckAsset }: any) {
  const { store, boss, uid, can } = useField(); const recs = useRecs(); const K = KINDS[kind];
  const [d, setD] = useState(() => (rec ? rec.data : { ...start(kind), ...preset })), [add, setAdd] = useState([]), [err, setErr] = useState([]), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [hist, setHist] = useState(null);
  const mine = !rec || rec.created_by === uid, done = rec && ["closed", "rejected"].includes(rec.status); const today = localDT().slice(0, 10);
  const edit = can(kind) && !done && (kind === "ptw" ? !rec || (rec.status === "requested" && mine) : mine || boss || kind === "gate"); const doer = !edit && rec && kind === "action" && can(kind) && !done;
  const set = p => { setErr([]); setD(x => ({ ...x, ...p })); };
  const block = kind === "gate" && !rec && d.type === "Nhà thầu" && d.contractor_id ? entryBlock(recs.find(r => r.id === d.contractor_id), today) : null;
  const go = async (status, extra = {}) => {
    const x = { ...d, ...extra }; const p = problems(kind, x, status); if (block) p.push(`Không cho vào: ${block}`); if (p.length) return setErr(p);
    for (const f of K.fields) if (!visible(f, x)) delete x[f.k];
    setBusy(true); try { await store.save({ id: rec?.id, kind, status, data: x }, add); onClose(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const decide = async s => { if (s === "rejected" && !note.trim()) return setErr(["Ghi lý do không duyệt"]); setBusy(true); try { await store.decide(rec, s, note); onClose(); } catch (e) { fail(e); store.sync(); } finally { setBusy(false); } };
  const del = async () => { const r = prompt("Lý do xóa (được lưu trong nhật ký):"); if (r?.trim()) { await store.remove(rec, r.trim()); onClose(); } };
  const S = rec && K.status[rec.status], warn = kind === "ptw" && rec?.status === "approved" && d.to < localDT();
  return <Modal show title={rec ? `${K.icon} ${rec.code}` : `${K.icon} Ghi ${K.one}`} onClose={onClose} width={680}>
    {rec && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12, fontSize: 12, color: T.sub }}><Pill label={S.l} color={COL[S.c]} />{rec.pending && <Pill label="Chưa gửi" color={T.amber} />}<span>{rec.created_name}, {new Date(rec.created_at).toLocaleString("vi-VN")}</span>{rec.decided_name && <span>· {rec.status === "rejected" ? "Không duyệt" : kind === "ptw" ? "Duyệt" : "Đóng"}: {rec.decided_name}, {new Date(rec.decided_at).toLocaleString("vi-VN")}</span>}</div>}
    {K.note && !done && <AlertBox compact level="info" msg={K.note} />}{warn && <AlertBox level="err" msg="Giấy phép đã hết giờ nhưng chưa đóng. Kiểm tra hiện trường rồi đóng." />}{block && <AlertBox level="err" msg={`Không cho vào: ${block}.`} />}
    {rec?.data.decision_note && <AlertBox compact level="info" msg={`Ghi chú khi duyệt: ${rec.data.decision_note}`} />}
    {edit ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))", gap: 12 }}>{K.fields.filter(f => visible(f, d)).map(f => <Input key={f.k} f={f} d={d} set={set} recs={recs} />)}</div>
      : <><dl style={{ margin: 0 }}>{K.fields.filter(f => d[f.k] != null && d[f.k] !== "" && f.type !== "contractor" && !(doer && ["result", "done_date"].includes(f.k))).map(f => <div key={f.k} style={{ display: "grid", gridTemplateColumns: "minmax(110px, 34%) 1fr", gap: 10, padding: "8px 0", borderBottom: `1px solid ${T.border}`, fontSize: 13 }}><dt style={{ color: T.sub }}>{f.label}</dt><dd style={{ margin: 0, color: T.text, whiteSpace: "pre-wrap" }}>{Array.isArray(d[f.k]) ? d[f.k].join("; ") : d[f.k] === true ? "Có" : f.type === "date" ? vn(d[f.k]) : f.type === "datetime" ? `${dt(d[f.k])}` : String(d[f.k])}</dd></div>)}</dl>
        {doer && <div style={{ display: "grid", gap: 12, marginTop: 12 }}>{K.fields.filter(f => ["result", "done_date"].includes(f.k)).map(f => <Input key={f.k} f={f} d={d} set={set} recs={recs} />)}</div>}</>}
    {K.photos && <Photos rec={rec} add={add} setAdd={setAdd} edit={can(kind) && !done} />}
    {kind === "ptw" && rec?.status === "requested" && boss && (mine && !store.direct ? <AlertBox compact level="warn" msg="Bạn là người đề nghị nên cần người khác duyệt." /> : <label style={{ display: "block", marginTop: 14, fontSize: 12, color: T.sub }}>Ghi chú duyệt / lý do không duyệt<input value={note} onChange={e => setNote(e.target.value)} style={{ ...st, marginTop: 5 }} /></label>)}
    {kind === "ptw" && rec?.status === "approved" && can(kind) && (mine || boss) && <label style={{ display: "block", marginTop: 14, fontSize: 12, color: T.sub }}>Tình trạng khi kết thúc<input value={d.close_note || ""} onChange={e => set({ close_note: e.target.value })} placeholder="Đã dọn hiện trường, kiểm tra không còn nguồn nhiệt" style={{ ...st, marginTop: 5 }} /></label>}
    {err.length > 0 && <div role="alert" style={{ marginTop: 12, color: T.red, fontSize: 13, lineHeight: 1.6 }}>{err.map(e => <div key={e}>{e}</div>)}</div>}
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 16 }}>
      {!rec && <Btn loading={busy} disabled={!!block} onClick={() => go(K.first)}>{kind === "ptw" ? "Gửi đề nghị" : kind === "gate" ? "Cho vào" : "Lưu"}</Btn>}
      {rec && edit && <Btn loading={busy} onClick={() => go(rec.status)}>Lưu thay đổi</Btn>}
      {rec && kind === "incident" && boss && rec.status === "open" && <Btn color={T.amber} loading={busy} onClick={() => go("investigating")}>Bắt đầu điều tra</Btn>}
      {rec && kind === "incident" && boss && !done && <Btn outline color={T.sub} loading={busy} onClick={() => go("closed")}>Đóng sự cố</Btn>}
      {rec && kind === "action" && can(kind) && rec.status === "open" && <Btn color={T.blue} loading={busy} onClick={() => go("done", { done_date: d.done_date || today })}>Báo đã xong</Btn>}
      {rec && kind === "action" && boss && rec.status === "done" && <><Btn loading={busy} onClick={() => go("closed")}>Xác nhận đạt</Btn><Btn outline color={T.red} loading={busy} onClick={() => go("open")}>Chưa đạt, làm lại</Btn></>}
      {kind === "ptw" && rec?.status === "requested" && boss && (!mine || store.direct) && <><Btn loading={busy} onClick={() => decide("approved")}>Duyệt</Btn><Btn outline color={T.red} loading={busy} onClick={() => decide("rejected")}>Không duyệt</Btn></>}
      {kind === "ptw" && rec && !done && can(kind) && (mine || boss) && <Btn outline color={T.sub} loading={busy} onClick={() => go("closed")}>{rec.status === "approved" ? "Đóng giấy phép" : "Rút đề nghị"}</Btn>}
      {kind === "ptw" && rec && <Btn outline color={T.sub} onClick={() => printPermit(rec)}>In</Btn>}
      {rec && kind === "gate" && rec.status === "inside" && can(kind) && <Btn color={T.amber} loading={busy} onClick={() => go("left", { out_at: localDT() })}>Ghi giờ ra</Btn>}
      {rec && kind === "drill" && rec.status === "planned" && edit && <Btn color={T.blue} loading={busy} onClick={() => go("done")}>Đã thực hiện</Btn>}
      {rec && kind === "contractor" && boss && <Btn outline color={rec.status === "blocked" ? T.green : T.red} onClick={() => go(rec.status === "blocked" ? "active" : "blocked")}>{rec.status === "blocked" ? "Cho vào lại" : "Cấm vào nhà máy"}</Btn>}
      {rec && kind === "fireasset" && can("inspection") && <Btn color={T.blue} onClick={() => onCheckAsset(rec)}>Kiểm tra thiết bị</Btn>}
      {rec && kind === "fireasset" && boss && <><Btn outline color={T.sub} onClick={() => go(rec.status === "ok" ? "fault" : "ok")}>{rec.status === "ok" ? "Báo hỏng" : "Dùng được trở lại"}</Btn><Btn outline color={T.sub} onClick={() => printLabels([rec])}>In tem QR</Btn></>}
      {rec && boss && !store.direct && <Btn outline color={T.sub} onClick={async () => { try { setHist(await store.history(rec.id)); } catch (e) { fail(e); } }}>Nhật ký</Btn>}
      {rec && boss && <Btn outline color={T.red} onClick={del}>Xóa</Btn>}
    </div>
    {hist && <div style={{ marginTop: 14, fontSize: 12, color: T.sub, lineHeight: 1.8 }}>{hist.map(h => <div key={h.version + h.action}>{new Date(h.at).toLocaleString("vi-VN")} · {h.by} · {h.action === "create" ? "lập" : h.action.startsWith("delete") ? "xóa: " + h.action.slice(8) : "sửa"} · {K.status[h.status]?.l}</div>)}</div>}
  </Modal>;
}

/** Bảng kiểm tra: từng mục Đạt / Không đạt / Không áp dụng; mục không đạt tự lập việc khắc phục. */
function Inspect({ asset, rec, onClose }: any) {
  const { store, boss } = useField();
  const [tpl, setTpl] = useState(null), [items, setItems] = useState(() => (rec ? rec.data.items : asset ? assetItems(asset.data.type).map(t => ({ t })) : [])), [zone, setZone] = useState(asset?.data.zone || ""), [owner, setOwner] = useState(""), [due, setDue] = useState(addDays(localDT().slice(0, 10), 7)), [add, setAdd] = useState([]), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const upd = (i, p) => { setErr(""); setItems(x => x.map((y, j) => (j === i ? { ...y, ...p } : y))); }; const bad = items.filter(i => i.v === "fail");
  const save = async () => {
    if (!zone) return setErr("Chọn khu vực."); if (items.some(i => !i.v)) return setErr(`Còn ${items.filter(i => !i.v).length} mục chưa đánh giá.`); if (bad.some(i => !i.note?.trim())) return setErr("Ghi rõ hiện trạng cho từng mục không đạt."); if (bad.length && !owner.trim()) return setErr("Nhập đơn vị chịu trách nhiệm khắc phục.");
    setBusy(true); const at = localDT(), name = asset ? `${asset.data.type} ${asset.data.tag}` : tpl.name;
    try {
      const id = await store.save({ kind: "inspection", status: "done", data: { template: asset ? "asset" : tpl.id, template_name: name, group: asset ? "PCCC" : tpl.group, zone, at, items, ...(asset ? { asset_id: asset.id } : {}) } }, add);
      for (const i of bad) await store.save({ kind: "action", status: "open", data: { what: `${i.note.trim()} (mục: ${i.t})`, zone, owner: owner.trim(), due, source: `Kiểm tra ${name}`, inspection_id: id } });
      onClose();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  if (rec) return <Modal show title={`✅ ${rec.code}`} onClose={onClose} width={640}><div style={{ color: T.text, fontWeight: 600 }}>{rec.data.template_name}</div><div style={{ fontSize: 12, color: T.sub, margin: "4px 0 12px" }}>{rec.data.zone} · {dt(rec.data.at)} · {rec.created_name}</div>
    {items.map((i, n) => <div key={n} style={{ padding: "8px 0", borderBottom: `1px solid ${T.border}`, fontSize: 13, color: T.text, display: "flex", gap: 10 }}><span style={{ flex: 1 }}>{i.t}{i.note && <div style={{ color: T.amber, fontSize: 12 }}>{i.note}</div>}</span><b style={{ color: i.v === "ok" ? T.green : i.v === "fail" ? T.red : T.sub }}>{i.v === "ok" ? "Đạt" : i.v === "fail" ? "Không đạt" : "Không áp dụng"}</b></div>)}<Photos rec={rec} add={[]} setAdd={() => {}} />
    {boss && <div style={{ marginTop: 14 }}><Btn small outline color={T.red} onClick={async () => { const r = prompt("Lý do xóa (được lưu trong nhật ký):"); if (r?.trim()) { await store.remove(rec, r.trim()); onClose(); } }}>Xóa</Btn></div>}</Modal>;
  return <Modal show title={asset ? `🧯 ${asset.data.tag}` : tpl ? tpl.name : "Chọn bảng kiểm tra"} onClose={onClose} width={640}>
    {!asset && !tpl ? ["An toàn", "PCCC", "Môi trường", "An ninh"].map(g => <div key={g} style={{ marginBottom: 14 }}><div style={{ fontSize: 13, fontWeight: 700, color: T.sub, marginBottom: 6 }}>{g}</div>{TEMPLATES.filter(t => t.group === g).map(t => <button key={t.id} onClick={() => { setTpl(t); setZone(t.zone || ""); setItems(t.items.map(x => ({ t: x }))); }} style={{ display: "block", width: "100%", textAlign: "left", minHeight: 46, padding: "10px 14px", marginBottom: 6, borderRadius: 10, background: T.ghost, border: `1px solid ${T.border}`, color: T.text, fontSize: 14, fontFamily: "inherit", cursor: "pointer" }}>{t.name}</button>)}</div>)
      : <>{asset ? <div style={{ fontSize: 13, color: T.sub, marginBottom: 10 }}>{asset.data.type} · {asset.data.zone}, {asset.data.place}</div> : <Input f={{ k: "zone", label: "Khu vực", type: "select", options: ZONES, required: true }} d={{ zone }} set={p => setZone(p.zone)} />}
        {items.map((i, n) => <div key={n} role="group" aria-label={i.t} style={{ padding: "12px 0", borderBottom: `1px solid ${T.border}` }}><div style={{ fontSize: 14, color: T.text, marginBottom: 8 }}>{n + 1}. {i.t}</div>
          <div style={{ display: "flex", gap: 6 }}>{[["ok", "Đạt", T.green], ["fail", "Không đạt", T.red], ["na", "Không áp dụng", T.sub]].map(([v, l, c]) => <button key={v} aria-pressed={i.v === v} onClick={() => upd(n, { v })} style={{ flex: 1, minHeight: 48, padding: "4px 6px", borderRadius: 10, fontSize: 13, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: i.v === v ? c + "26" : T.ghost, color: i.v === v ? c : T.sub, border: `1px solid ${i.v === v ? c : T.border}` }}>{l}</button>)}</div>
          {i.v === "fail" && <input aria-label={`Hiện trạng: ${i.t}`} placeholder="Hiện trạng" value={i.note || ""} onChange={e => upd(n, { note: e.target.value })} style={{ ...st, marginTop: 8 }} />}</div>)}
        {bad.length > 0 && <div style={{ ...card, marginTop: 14 }}><div style={{ fontSize: 13, color: T.text, marginBottom: 10 }}>{bad.length} việc khắc phục sẽ được lập</div><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))", gap: 10 }}><Input f={{ k: "o", label: "Đơn vị chịu trách nhiệm", type: "text", required: true }} d={{ o: owner }} set={p => setOwner(p.o)} /><Input f={{ k: "u", label: "Hạn khắc phục", type: "date", required: true }} d={{ u: due }} set={p => setDue(p.u)} /></div></div>}
        <Photos add={add} setAdd={setAdd} edit />{err && <div role="alert" style={{ color: T.red, fontSize: 13, marginTop: 10 }}>{err}</div>}
        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}><Btn loading={busy} onClick={save}>Lưu kết quả</Btn>{items.some(i => !i.v) && <Btn outline color={T.sub} onClick={() => setItems(x => x.map(y => (y.v ? y : { ...y, v: "ok" })))}>Các mục còn lại đều đạt</Btn>}</div></>}
  </Modal>;
}

const IMPORT = { fireasset: ["tag", "type", "zone", "place", "spec", "check_days", "last_check", "service_due", "cert_due"], contractor: ["name", "company", "phone", "job", "training_date", "training_until", "trainer", "certs"] };
function Importer({ kind, onClose }: any) {
  const { store } = useField(); const recs = useRecs(); const [txt, setTxt] = useState(""), [busy, setBusy] = useState(false); const fs = IMPORT[kind].map(k => KINDS[kind].fields.find(f => f.k === k));
  const conv = (f, v) => { v = (v || "").trim(); if (f.type === "date") { const m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : /^\d{4}-\d\d-\d\d$/.test(v) ? v : v ? null : ""; } if (f.type === "select") return f.options.find(o => fold(o) === fold(v)) ?? (v ? null : ""); if (f.type === "number") return v && !isFinite(+v) ? null : v; return v; };
  const rows = useMemo(() => { const seen = new Set(recs.filter(r => r.kind === kind).map(r => fold(r.data.tag || r.data.name + r.data.company))); return txt.split(/\r?\n/).filter(l => l.trim()).map(l => { const c = l.split("\t"), d: any = {}, e = []; fs.forEach((f, i) => { const v = conv(f, c[i]); if (v === null) e.push(`${f.label}: “${c[i].trim()}” không đúng`); else if (v) d[f.k] = v; }); if (kind === "fireasset") d.check_days ||= 30; e.push(...problems(kind, d)); const key = fold(d.tag || d.name + d.company); if (seen.has(key)) e.push("Trùng với bản đã có"); seen.add(key); return { d, e }; }); }, [txt, recs]);
  const good = rows.filter(r => !r.e.length);
  return <Modal show title={`Nhập ${KINDS[kind].title.toLowerCase()} từ Excel`} onClose={onClose} width={720}><div style={{ fontSize: 13, color: T.sub, lineHeight: 1.6, marginBottom: 10 }}>Chép các dòng trong Excel (không gồm dòng tiêu đề) rồi dán vào đây, cột theo thứ tự: <b style={{ color: T.text }}>{fs.map(f => f.label).join(" | ")}</b></div>
    {kind === "fireasset" && <div style={{ fontSize: 12, color: T.sub, marginBottom: 10 }}>Loại: {fs[1].options.join(", ")}. Khu vực: {ZONES.join(", ")}.</div>}
    <textarea aria-label="Dữ liệu dán từ Excel" rows={7} value={txt} onChange={e => setTxt(e.target.value)} style={{ ...st, fontSize: 13 }} />
    {rows.some(r => r.e.length) && <div style={{ color: T.amber, fontSize: 12, margin: "8px 0", maxHeight: 160, overflowY: "auto" }}>{rows.map((r, i) => r.e.length ? <div key={i}>Dòng {i + 1}: {r.e.join("; ")}</div> : null)}</div>}
    <div style={{ marginTop: 12 }}><Btn loading={busy} disabled={!good.length} onClick={async () => { setBusy(true); for (const r of good) await store.save({ kind, status: KINDS[kind].first, data: r.d }); onClose(); }}>Nhập {good.length} dòng hợp lệ</Btn></div></Modal>;
}

function Row({ r, onOpen, extra, tone }: any) {
  const K = KINDS[r.kind], S = K.status[r.status];
  return <button onClick={onOpen} style={{ display: "flex", width: "100%", gap: 12, alignItems: "center", textAlign: "left", padding: "12px 4px", minHeight: 56, background: "none", border: "none", borderBottom: `1px solid ${T.border}`, cursor: "pointer", fontFamily: "inherit" }}>
    <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontSize: 14, color: T.text, fontWeight: 600, overflowWrap: "anywhere" }}>{K.head(r.data)}</span><span style={{ display: "block", fontSize: 12, color: T.sub, marginTop: 3 }}><Mono c={T.sub}>{r.code}</Mono> · {K.sub(r.data)}</span>{extra && <span style={{ display: "block", fontSize: 12, color: tone || T.amber, marginTop: 3 }}>{extra}</span>}</span>
    <span style={{ flexShrink: 0, display: "grid", gap: 4, justifyItems: "end" }}><Pill label={S?.l || r.status} color={COL[S?.c] || T.sub} />{r.error ? <Pill label="Lỗi gửi" color={T.red} /> : r.pending ? <Pill label="Chưa gửi" color={T.amber} /> : null}</span></button>;
}

function Register({ kind, open }: any) {
  const { can, store, boss } = useField(); const recs = useRecs(), K = KINDS[kind]; const [f, setF] = useState("all"), [q, setQ] = useState(""), [lim, setLim] = useState(50), [imp, setImp] = useState(false); const now = localDT(), today = now.slice(0, 10);
  const mine = recs.filter(r => r.kind === kind), rows = mine.filter(r => (f === "all" || r.status === f) && (!q || fold(r.code + JSON.stringify(Object.values(r.data)) + r.created_name).includes(fold(q))));
  const extra = r => kind === "fireasset" && r.status === "ok" ? ((nextCheck(r) || "") < today ? [nextCheck(r) ? `Quá hạn kiểm tra từ ${vn(nextCheck(r))}` : "Chưa kiểm tra lần nào", T.red] : [`Kiểm tra tiếp trước ${vn(nextCheck(r))}`, T.sub]) : kind === "action" && r.status === "open" && r.data.due < today ? ["Quá hạn", T.red] : kind === "contractor" && entryBlock(r, today) ? [entryBlock(r, today), T.amber] : kind === "ptw" && r.status === "approved" && r.data.to < now ? ["Hết giờ, chưa đóng", T.red] : [];
  return <div style={card}>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
      {can(kind) && <Btn onClick={() => open({ kind })}>+ {kind === "inspection" ? "Kiểm tra" : kind === "ptw" ? "Đề nghị giấy phép" : kind === "gate" ? "Ghi lượt vào" : `Ghi ${K.one}`}</Btn>}
      <input aria-label="Tìm" placeholder="Tìm" value={q} onChange={e => setQ(e.target.value)} style={{ ...st, flex: "1 1 140px", width: "auto" }} />
      {Object.keys(K.status).length > 1 && <select aria-label="Lọc trạng thái" value={f} onChange={e => setF(e.target.value)} style={{ ...st, width: "auto" }}><option value="all">Tất cả ({mine.length})</option>{Object.entries(K.status).map(([k, s]: any) => <option key={k} value={k}>{s.l} ({mine.filter(r => r.status === k).length})</option>)}</select>}
      {IMPORT[kind] && boss && <Btn small outline color={T.sub} onClick={() => setImp(true)}>Dán từ Excel</Btn>}
      {kind === "fireasset" && rows.length > 0 && <Btn small outline color={T.sub} onClick={() => printLabels(rows.filter(r => r.status !== "retired"))}>In tem QR ({rows.filter(r => r.status !== "retired").length})</Btn>}
      {rows.length > 0 && <Btn small outline color={T.sub} onClick={() => download(`${kind}-${today}${store.direct ? "-DEMO" : ""}.csv`, csvOf(kind, rows))}>Xuất CSV</Btn>}
    </div>
    {rows.length === 0 ? <div style={{ padding: "26px 4px", fontSize: 13, color: T.sub }}>{mine.length ? "Không có mục nào khớp bộ lọc." : `Sổ chưa có ${K.one} nào.`}</div> : rows.slice(0, lim).map(r => { const [e, c] = extra(r); return <Row key={r.id} r={r} extra={e} tone={c} onOpen={() => open({ kind, rec: r })} />; })}
    {rows.length > lim && <div style={{ marginTop: 10 }}><Btn small outline color={T.sub} onClick={() => setLim(l => l + 100)}>Xem thêm ({rows.length - lim})</Btn></div>}
    {imp && <Importer kind={kind} onClose={() => setImp(false)} />}
  </div>;
}

function Today({ open, setActive }: any) {
  const recs = useRecs(), { can, boss, role } = useField(); const now = localDT(), t = useMemo(() => todo(recs, now), [recs, now.slice(0, 16)]); const [custom] = usePersisted("hse-deadlines-v1", () => []); const ups = role === "guard" ? [] : upcoming(new Date(), custom, 6).filter(u => u.daysLeft <= 45);
  const groups = [
    ["Giấy phép hết giờ, chưa đóng", t.ptwOver.map(r => ({ rec: r, text: `hết giờ ${dt(r.data.to)}`, level: "over" }))], ["Giấy phép chờ duyệt", t.ptwWait.map(r => ({ rec: r }))], ["Sự cố chưa đóng", t.incidents.map(r => ({ rec: r }))],
    ["Việc khắc phục quá hạn, sắp đến hạn", t.actions], ["Việc khắc phục chờ xác nhận", boss ? t.confirm.map(r => ({ rec: r })) : []], ["Thiết bị PCCC cần làm", role === "guard" ? [] : t.fire], ["Vào từ hôm trước, chưa ghi giờ ra", t.overnight.map(r => ({ rec: r, text: `vào ${dt(r.data.in_at)}`, level: "over" }))],
    ["Nhà thầu chưa huấn luyện, sắp hết hạn", t.training.map(r => ({ rec: r, text: r.data.training_until ? `đến ${vn(r.data.training_until)}` : "chưa huấn luyện" }))], ["Diễn tập trong 30 ngày tới", t.drills.map(r => ({ rec: r }))]].filter(g => g[1].length);
  const quick = [["incident", "Báo sự cố", T.red], ["inspection", "Kiểm tra", T.green], ["gate", "Khách, xe vào cổng", T.blue], ["ptw", "Đề nghị giấy phép", T.amber], ["patrol", "Ghi tuần tra", T.blue]].filter(([k]) => can(k));
  const n = [["Người, xe đang ở trong", t.inside.length, "gate"], ["Giấy phép đang hiệu lực", t.ptwLive.length, "ptw"], ["Lượt kiểm tra hôm nay", t.checks.length, "safety"], ["Nhật ký ca hôm nay", t.logs.length, "isoforms"]].filter(x => role !== "guard" || ["gate", "ptw"].includes(x[2]));
  return <div style={{ display: "grid", gap: 14 }}>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 8 }}>{quick.map(([k, l, c]) => <button key={k} onClick={() => open({ kind: k })} style={{ minHeight: 64, borderRadius: 14, border: `1px solid ${c}66`, background: `${c}1c`, color: T.text, fontSize: 15, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", padding: 10 }}>{KINDS[k].icon} {l}</button>)}</div>
    <div style={{ ...card, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10 }}>{n.map(([l, v, to]) => <button key={l} onClick={() => setActive(to)} style={{ background: "none", border: "none", textAlign: "left", cursor: "pointer", fontFamily: "inherit", padding: 6 }}><span style={{ display: "block", fontSize: 26, fontWeight: 700, color: T.text }}>{v}</span><span style={{ fontSize: 12, color: T.sub }}>{l}</span></button>)}</div>
    {groups.length === 0 && ups.length === 0 && <div style={{ ...card, fontSize: 14, color: T.sub }}>Không có việc quá hạn hay chờ xử lý trong sổ.</div>}
    {groups.map(([l, xs]) => <section key={l} style={card}><h3 style={{ margin: "0 0 4px", fontSize: 14, color: T.text }}>{l} <span style={{ color: T.sub, fontWeight: 500 }}>{xs.length}</span></h3>{xs.slice(0, 8).map((x, i) => <Row key={x.rec.id + i} r={x.rec} extra={x.text} tone={x.level === "over" ? T.red : T.amber} onOpen={() => open({ kind: x.rec.kind, rec: x.rec })} />)}{xs.length > 8 && <div style={{ fontSize: 12, color: T.sub, paddingTop: 8 }}>và {xs.length - 8} mục khác trong sổ</div>}</section>)}
    {ups.length > 0 && <section style={card}><h3 style={{ margin: "0 0 6px", fontSize: 14, color: T.text }}>Hạn pháp lý, báo cáo</h3>{ups.map(u => <div key={u.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 4px", borderBottom: `1px solid ${T.border}`, fontSize: 13, color: T.text }}><span>{u.label}</span><b style={{ color: u.daysLeft < 0 ? T.red : u.daysLeft <= 14 ? T.amber : T.sub, flexShrink: 0 }}>{u.daysLeft < 0 ? `quá ${-u.daysLeft} ngày` : `còn ${u.daysLeft} ngày`}</b></div>)}</section>}
  </div>;
}

const VIEWS = { incidents: ["incident", "action"], safety: ["inspection", "action"], ptw: ["ptw"], contractors: ["contractor"], gate: ["gate", "patrol"], pccc: ["fireasset", "drill"] };
export function FieldModule({ view, setActive }: any) {
  const { role, serverReady, store } = useField(); const recs = useRecs(); const kinds = VIEWS[view] || [], [k, setK] = useState(kinds[0]), [ed, setEd] = useState(null); const cur = kinds.includes(k) ? k : kinds[0];
  useEffect(() => { setK(kinds[0]); }, [view]);
  // Mở từ tem QR trên thiết bị PCCC: ?pc=<mã bản ghi>
  useEffect(() => { if (view !== "pccc") return; const id = new URLSearchParams(location.search).get("pc"); if (!id) return; const r = recs.find(x => x.id === id && x.kind === "fireasset"); if (r) { setEd({ kind: "inspection", asset: r }); const u = new URL(location.href); u.searchParams.delete("pc"); history.replaceState(null, "", u); } }, [view, recs]);
  if (serverReady && !role) return null;
  return <div className="anim-fade">
    <SyncBar />
    {view === "today" ? <Today open={setEd} setActive={setActive} /> : <>
      {kinds.length > 1 && <div role="tablist" style={{ display: "flex", gap: 6, marginBottom: 12, overflowX: "auto" }}>{kinds.map(x => <button key={x} role="tab" aria-selected={cur === x} onClick={() => setK(x)} style={{ minHeight: 44, padding: "0 16px", borderRadius: 10, whiteSpace: "nowrap", fontSize: 13, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: cur === x ? T.green + "20" : T.card, color: cur === x ? T.green : T.sub, border: `1px solid ${cur === x ? T.green + "66" : T.border}` }}>{KINDS[x].title}</button>)}</div>}
      <Register key={cur} kind={cur} open={setEd} /></>}
    {ed && (ed.kind === "inspection" ? <Inspect key={ed.asset?.id || ed.rec?.id || "new"} asset={ed.asset} rec={ed.rec} onClose={() => setEd(null)} /> : <Editor key={ed.rec?.id || ed.kind} kind={ed.kind} rec={ed.rec} preset={ed.preset} onClose={() => setEd(null)} onCheckAsset={asset => setEd({ kind: "inspection", asset })} />)}
  </div>;
}
