// Hạn pháp lý có căn cứ trong hồ sơ nhà máy. Không đưa vào mục chưa có ngày chắc chắn (kiểm toán năng lượng kỳ tới 2027, quan trắc định kỳ theo GPMT…):
// những mục đó nhập ở “Hạn tùy chỉnh” trên Dashboard.
export interface Deadline { id: string; label: string; date?: string; month?: number; day?: number; yearly?: boolean; source: string }
export const FIXED_DEADLINES: Deadline[] = [
  { id: "iso14001", label: "Chứng nhận ISO 14001:2015 hết hạn — hoàn tất tái đánh giá", date: "2026-12-24", source: "GCN QA-D/VN/14001/0012 (QATECHNIC)" },
  { id: "bcbvmt", label: "Nộp Báo cáo công tác BVMT năm trước", month: 1, day: 15, yearly: true, source: "Báo cáo công tác BVMT 2025 (hạn 15/01)" },
  { id: "knk", label: "Nộp báo cáo kiểm kê khí nhà kính kỳ tới", date: "2027-03-31", source: "NĐ 119/2025; QĐ 42/2026 (theo hồ sơ KTMT)" },
  { id: "gpmt", label: "Giấy phép môi trường 2986/GPMT-STNMT hết hiệu lực", date: "2033-04-27", source: "GPMT 2986 (10 năm từ 28/04/2023)" },
];
export interface Upcoming { id: string; label: string; date: string; daysLeft: number; source: string; custom?: boolean }
const iso = (d: Date) => d.toISOString().slice(0, 10);
const days = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
/** Hạn sắp tới (kể cả quá hạn trong 30 ngày gần đây), sắp theo ngày; hạn hằng năm được mở ra cho năm hiện tại và năm sau. */
export function upcoming(today: Date, custom: { id: string; label: string; date: string }[] = [], limit = 5, overdueDays = 30): Upcoming[] {
  const t = iso(today), y = today.getUTCFullYear(), out: Upcoming[] = [];
  const push = (id: string, label: string, date: string, source: string, c?: boolean) => { const d = days(t, date); if (d >= -overdueDays) out.push({ id, label, date, daysLeft: d, source, custom: c }); };
  for (const d of FIXED_DEADLINES) {
    if (d.yearly && d.month && d.day) for (const yy of [y, y + 1]) push(`${d.id}-${yy}`, d.label, `${yy}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`, d.source);
    else if (d.date) push(d.id, d.label, d.date, d.source);
  }
  for (const c of custom) if (/^\d{4}-\d{2}-\d{2}$/.test(c.date)) push(c.id, c.label, c.date, "Nhập tay", true);
  return out.sort((a, b) => a.daysLeft - b.daysLeft).slice(0, limit);
}
