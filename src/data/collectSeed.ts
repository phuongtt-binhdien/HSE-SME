// Dữ liệu mẫu cho bản demo: Nhà máy Bình Điền – Long An, nạp từ 2 báo cáo kiểm kê KNK (2023: theo tháng; 2024: chỉ số năm).
import type { Facility, Reading, Params } from "../lib/collect.ts";
import { MONTHLY_2023, ACTIVITY_2023, ACTIVITY_2024 } from "./ghg.ts";
import { PRINTED_2023 } from "./ghgPrinted.ts";

export const DEMO_FACILITY_ID = "demo-binhdien-longan";
const P23: Params = { efGrid: 0.6766, refrigerantKg: 56.1, mt3: 53, mt5: 98, people: 700, wwDays: 345, wwBod: 27, wwMethod: "flow", wwFlow: 120, preset: "2023" };
const P24: Params = { efGrid: 0.6592, refrigerantKg: 61.51, mt3: 0, mt5: 90, people: 600, wwDays: 345, wwBod: 27, wwMethod: "pop", wwFlow: 0, preset: "2024" };
export const DEMO_FACILITY: Facility = { id: DEMO_FACILITY_ID, name: "NM Phân bón Bình Điền – Long An", address: "CCN Long Định – Long Cang", permit: "2986/GPMT-STNMT", params: { "2023": P23, "2024": P24, "2025": { ...P24, refrigerantKg: 0, mt5: 0 } } };

let n = 0; const id = () => `seed-${++n}`;
const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;
export function seedReadings(): Reading[] {
  const out: Reading[] = []; const f = DEMO_FACILITY_ID;
  const monthly = (metric: string, arr: readonly number[], note: string) => arr.forEach((v, i) => out.push({ id: id(), facilityId: f, metric, period: ym(2023, i + 1), value: v, source: "import", note }));
  const annual = (metric: string, y: number, v: number, note: string) => out.push({ id: id(), facilityId: f, metric, period: String(y), value: v, source: "import", note });
  const a = PRINTED_2023.appendix;
  monthly("kwh", MONTHLY_2023.kwh, "KNK 2023, Phụ lục 2.7");
  monthly("coal", a.coalMonthlyT, "KNK 2023, Phụ lục 2.1 (tấn/tháng)");
  monthly("doGen", a.doGenMonthlyL, "KNK 2023, Phụ lục 2.2");
  monthly("doVeh", a.doVehMonthlyL, "KNK 2023, Phụ lục 2.3");
  monthly("production", MONTHLY_2023.npkGranulated.map((v, i) => v + MONTHLY_2023.npkBlended[i]), "KNK 2023, Bảng 2.1 (tạo hạt + trộn)");
  annual("kwh", 2023, ACTIVITY_2023.kwh, "KNK 2023, Bảng 3.6"); annual("coal", 2023, ACTIVITY_2023.coal, "KNK 2023, Bảng 3.3");
  annual("doGen", 2023, ACTIVITY_2023.doGen, "KNK 2023, Bảng 3.3"); annual("doVeh", 2023, ACTIVITY_2023.doVeh, "KNK 2023, Bảng 3.3");
  annual("production", 2023, ACTIVITY_2023.npkGranulated + ACTIVITY_2023.npkBlended, "KNK 2023, Bảng 2.1");
  annual("kwh", 2024, ACTIVITY_2024.kwh, "KNK 2024, Bảng III.6"); annual("coal", 2024, ACTIVITY_2024.coal, "KNK 2024, Bảng III.1");
  annual("doVeh", 2024, ACTIVITY_2024.doVeh, "KNK 2024, Bảng III.2"); annual("gasoline", 2024, ACTIVITY_2024.gasoline, "KNK 2024, Bảng III.2");
  annual("production", 2024, ACTIVITY_2024.npkTotal, "KNK 2024, Bảng II.1");
  return out;
}
