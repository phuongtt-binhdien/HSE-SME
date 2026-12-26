// In tem QR, giấy phép; xuất CSV. Chuỗi do người dùng nhập luôn được thoát ký tự trước khi đưa vào trang in.
import type { Rec } from "../lib/fieldStore.ts";
import { KINDS, vn } from "../data/field.ts";
const esc = (s: any) => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const appUrl = () => ((typeof process !== "undefined" && process.env?.NEXT_PUBLIC_APP_URL) || location.origin + location.pathname).replace(/\/$/, "");
function openPrint(title: string, body: string) {
  const f = document.createElement("iframe"); f.style.cssText = "position:fixed;width:0;height:0;border:0"; document.body.appendChild(f); const d = f.contentDocument!;
  d.write(`<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:13px/1.45 Arial,sans-serif;color:#000;margin:12mm}h1{font-size:18px;text-align:center}table{width:100%;border-collapse:collapse}td,th{border:1px solid #444;padding:5px 7px;text-align:left;vertical-align:top}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}.l{border:1px solid #000;padding:3mm;text-align:center;break-inside:avoid}.l img{width:34mm}.l b{font-size:16px;display:block}.s{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;margin-top:10mm;min-height:30mm}</style>${body}`); d.close();
  setTimeout(() => { f.contentWindow!.focus(); f.contentWindow!.print(); setTimeout(() => f.remove(), 60000); }, 400);
}
export async function printLabels(assets: Rec[]) {
  const QR = (await import("qrcode")).default; const u = appUrl();
  const cells = await Promise.all(assets.map(async r => `<div class="l"><img src="${await QR.toDataURL(`${u}/?pc=${r.id}`, { margin: 1, width: 260 })}"><b>${esc(r.data.tag)}</b>${esc(r.data.type)}<br>${esc(r.data.zone)}, ${esc(r.data.place)}</div>`));
  openPrint("Tem thiết bị PCCC", `<div class="g">${cells.join("")}</div>`);
}
const show = (v: any) => (Array.isArray(v) ? v.join("; ") : v === true ? "Có" : v === false ? "Không" : /^\d{4}-\d\d-\d\dT/.test(v) ? `${v.slice(11, 16)} ${vn(v)}` : /^\d{4}-\d\d-\d\d$/.test(v) ? vn(v) : v);
export function printPermit(r: Rec) {
  const k = KINDS.ptw; openPrint(r.code, `<h1>GIẤY PHÉP LÀM VIỆC ${esc(r.code)}</h1><p style="text-align:center"><b>${esc(k.status[r.status].l.toUpperCase())}</b></p><table>${k.fields.filter(f => r.data[f.k] != null && r.data[f.k] !== "").map(f => `<tr><th style="width:35%">${esc(f.label)}</th><td>${esc(show(r.data[f.k]))}</td></tr>`).join("")}<tr><th>Người đề nghị</th><td>${esc(r.created_name)}</td></tr><tr><th>Người duyệt trên ứng dụng</th><td>${esc(r.decided_name || "")} ${r.decided_at ? esc(new Date(r.decided_at).toLocaleString("vi-VN")) : ""}</td></tr></table><div class="s"><b>Người đề nghị</b><b>Chỉ huy tại chỗ</b><b>Người duyệt</b></div>`);
}
export function csvOf(kind: Exclude<Rec["kind"], "form">, rows: Rec[]): string {
  const k = KINDS[kind]; const q = (v: any) => { let s = String(show(v) ?? ""); if (/^[=+\-@\t]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const fs = k.fields.filter(f => f.type !== "contractor"); const extra = kind === "inspection" ? ["Bảng kiểm tra", "Khu vực", "Thời điểm", "Không đạt"] : kind === "gate" ? ["Giờ ra"] : [];
  const ex = (r: Rec) => kind === "inspection" ? [r.data.template_name, r.data.zone, r.data.at, (r.data.items || []).filter((i: any) => i.v === "fail").map((i: any) => i.t + (i.note ? ` (${i.note})` : "")).join("; ")] : kind === "gate" ? [r.data.out_at] : [];
  return [["Mã", "Trạng thái", ...fs.map(f => f.label), ...extra, "Người lập", "Lập lúc", "Người duyệt / đóng"].map(q).join(";"), ...rows.map(r => [r.code, k.status[r.status]?.l, ...fs.map(f => r.data[f.k]), ...ex(r), r.created_name, new Date(r.created_at).toLocaleString("vi-VN"), r.decided_name].map(q).join(";"))].join("\r\n");
}
export function download(name: string, text: string) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }
/** Nén ảnh trên máy trước khi lưu: cạnh dài ≤ 1.280 px, ≤ 380.000 ký tự base64. */
export async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("Không đọc được ảnh này.")); i.src = url; });
    for (const [px, q] of [[1280, 0.7], [1280, 0.5], [960, 0.5], [640, 0.5]]) { const k = Math.min(1, px / Math.max(im.width, im.height)); const c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height); const s = c.toDataURL("image/jpeg", q); if (s.length <= 380000) return s; }
    throw new Error("Ảnh quá lớn.");
  } finally { URL.revokeObjectURL(url); }
}
