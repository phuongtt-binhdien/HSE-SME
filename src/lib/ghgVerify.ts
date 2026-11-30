// Đối chiếu số liệu IN trong 2 báo cáo kiểm kê KNK (bản ký lại) với phép tính của app và với chính các phép cộng trong báo cáo.
import { PRINTED_2023, PRINTED_2024 } from "../data/ghgPrinted.ts";
import { ACTIVITY_2023, ACTIVITY_2024, RESULT_2023, RESULT_2024, MONTHLY_2023 } from "../data/ghg.ts";
import { computeYear, OPTS_2023, OPTS_2024, fuelEmission, FUELS, wastewaterEmission, wastewaterPopulation, electricityEmission } from "./ghg.ts";

export interface Check { id: string; rep: "N23" | "N24"; group: string; label: string; printed: number; computed: number; tol: number; unit: string; ok: boolean; diff: number }
const sum = (a: readonly number[]) => a.reduce((s, x) => s + x, 0);
const mk = (rep: Check["rep"], group: string, id: string, label: string, printed: number, computed: number, tol: number, unit = "tCO₂e"): Check => ({ id, rep, group, label, printed, computed, tol, unit, diff: computed - printed, ok: Math.abs(computed - printed) <= tol });

export function verify(): Check[] {
  const out: Check[] = [];
  // ── N23 ──
  const p = PRINTED_2023, r = computeYear(ACTIVITY_2023, OPTS_2023), by = Object.fromEntries(r.rows.map(x => [x.key, x.co2e]));
  const keys = ["coal", "doGen", "doVeh", "ref", "ext", "ww"];
  p.scope1Rows.forEach((row, i) => out.push(mk("N23", "Phạm vi 1 (Bảng 3.7)", `n23-${keys[i]}`, row.label, row.co2e, by[keys[i]], row.co2e > 100 ? 1.5 : 0.3)));
  out.push(mk("N23", "Tổng", "n23-s1-sum", "Phạm vi 1: cộng các dòng in", p.scope1, sum(p.scope1Rows.map(x => x.co2e)), 0.002));
  out.push(mk("N23", "Tổng", "n23-s1", "Phạm vi 1: app tính lại", p.scope1, r.scope1, 2));
  out.push(mk("N23", "Tổng", "n23-s2", "Phạm vi 2 (điện 8.310.100 kWh × 0,6766)", p.scope2, r.scope2, 0.5));
  out.push(mk("N23", "Tổng", "n23-tot-sum", "Tổng = Phạm vi 1 + Phạm vi 2 (in)", p.total, p.scope1 + p.scope2, 0.01));
  out.push(mk("N23", "Tổng", "n23-tot", "Tổng: app tính lại", p.total, r.total, 2.5));
  out.push(mk("N23", "Tỷ lệ", "n23-pct1", "Tỷ lệ Phạm vi 1 (%)", p.scope1Pct, (p.scope1 / p.total) * 100, 0.01, "%"));
  out.push(mk("N23", "Tỷ lệ", "n23-pct2", "Tỷ lệ Phạm vi 2 (%)", p.scope2Pct, (p.scope2 / p.total) * 100, 0.01, "%"));
  const a = p.appendix;
  out.push(mk("N23", "Phụ lục", "n23-coal-m", "Than: cộng 12 tháng (t) so với tổng in 3.539", a.coalMonthlySumPrinted, sum(a.coalMonthlyT), 0.5, "tấn"));
  out.push(mk("N23", "Phụ lục", "n23-coal-m2", "Than: cộng 12 tháng (t) so với Bảng 3.3 (3.538,6)", p.inputs.coalT, sum(a.coalMonthlyT), 0.5, "tấn"));
  out.push(mk("N23", "Phụ lục", "n23-coal-co2e", "CO₂e than cộng 12 tháng (Phụ lục 2.1)", p.scope1Rows[0].co2e, sum(MONTHLY_2023.coal), 0.002));
  out.push(mk("N23", "Phụ lục", "n23-doG", "DO máy phát: cộng 12 tháng (lít)", a.doGenSumPrinted, sum(a.doGenMonthlyL), 2.1, "lít"));
  out.push(mk("N23", "Phụ lục", "n23-doV", "DO xe nội bộ: cộng 12 tháng (lít)", a.doVehSumPrinted, sum(a.doVehMonthlyL), 2.1, "lít"));
  out.push(mk("N23", "Phụ lục", "n23-coal-ef", "CO₂ than = 3.538,6 t × 26,7 × 98.300/1.000", a.coalCo2Printed, fuelEmission(FUELS.coal, p.inputs.coalT).co2, 0.2));
  out.push(mk("N23", "Phụ lục", "n23-ext", "Bình CO₂: 53×3 + 98×5 kg × 5 %", a.extinguisherPrinted.total, ((53 * 3 + 98 * 5) * 0.05) / 1000, 0.001));
  const w = wastewaterEmission({ flow: 120, days: 345, bod: 27, people: 700 });
  out.push(mk("N23", "Phụ lục", "n23-ww-ch4", "Nước thải: CH₄ (t)", a.wastewater.ch4T, w.ch4, 0.003, "tấn"));
  out.push(mk("N23", "Phụ lục", "n23-ww-n2o", "Nước thải: N₂O (t)", a.wastewater.n2oT, w.n2o, 0.003, "tấn"));
  out.push(mk("N23", "Phụ lục", "n23-prod", "Sản lượng NPK: tạo hạt + trộn (t)", 454716, p.inputs.npkGranulated + p.inputs.npkBlended, 0.5, "tấn"));
  out.push(mk("N23", "Điện", "n23-elec-m", "Điện cộng 12 tháng (kWh)", p.inputs.kWh, sum(MONTHLY_2023.kwh), 0.5, "kWh"));
  out.push(mk("N23", "Điện", "n23-elec-co2", "Điện cộng 12 tháng (tCO₂e)", p.scope2, sum(MONTHLY_2023.elec), 0.05));

  // ── N24 ──
  const q = PRINTED_2024, r4 = computeYear(ACTIVITY_2024, OPTS_2024), b4 = Object.fromEntries(r4.rows.map(x => [x.key, x.co2e]));
  const k4 = ["coal", "doVeh", "gasoline", "ref", "ext", "ww"];
  q.scope1Rows.forEach((row, i) => out.push(mk("N24", "Phạm vi 1 (Bảng III.7)", `n24-${k4[i]}`, row.label, row.co2e, b4[k4[i]], row.co2e > 100 ? 0.5 : 0.05)));
  out.push(mk("N24", "Tổng", "n24-s1-sum", "Phạm vi 1: cộng các dòng in", q.scope1, sum(q.scope1Rows.map(x => x.co2e)), 0.005));
  out.push(mk("N24", "Tổng", "n24-s1", "Phạm vi 1: app tính lại", q.scope1, r4.scope1, 1));
  out.push(mk("N24", "Tổng", "n24-s2", "Phạm vi 2 (9.455,8 MWh × 0,6592)", q.scope2, r4.scope2, 0.1));
  out.push(mk("N24", "Tổng", "n24-tot-sum", "Tổng = Phạm vi 1 + Phạm vi 2 (in)", q.total, q.scope1 + q.scope2, 0.005));
  out.push(mk("N24", "Tổng", "n24-tot", "Tổng: app tính lại", q.total, r4.total, 1.5));
  out.push(mk("N24", "Tỷ lệ", "n24-pct1", "Tỷ lệ Phạm vi 1 (%)", q.scope1Pct, (q.scope1 / q.total) * 100, 0.001, "%"));
  out.push(mk("N24", "Tỷ lệ", "n24-pctcoal", "Tỷ lệ than (%)", q.shares.coal, (11017.74 / q.total) * 100, 0.001, "%"));
  out.push(mk("N24", "Phụ lục", "n24-coalTJ", "Than: 4.179,3 t × 26,7 = TJ", q.inputs.coalTJ, (q.inputs.coalT * q.inputs.ncvCoal) / 1000, 0.00001, "TJ"));
  out.push(mk("N24", "Phụ lục", "n24-leak", "R32: 61,51 kg × 15 % (kg rò rỉ)", q.inputs.r32LeakKg, q.inputs.r32TotalKg * 0.15, 0.001, "kg"));
  out.push(mk("N24", "Phụ lục", "n24-ref", "R32: rò rỉ × GWP 675", q.appendix.refrigerantCo2e, (q.inputs.r32LeakKg * 675) / 1000, 0.0005));
  out.push(mk("N24", "Phụ lục", "n24-ext", "Bình MT5: 90 × 5 kg × 2,5 %", q.appendix.extinguisherCo2e, (90 * 5 * 0.025) / 1000, 0.0005));
  const w4 = wastewaterPopulation({ people: 600, days: 345 });
  out.push(mk("N24", "Phụ lục", "n24-ww-ch4", "Nước thải: CH₄ (t)", q.appendix.wastewater.ch4T, w4.ch4, 0.0005, "tấn"));
  out.push(mk("N24", "Phụ lục", "n24-ww-n2o", "Nước thải: N₂O (t)", q.appendix.wastewater.n2oT, w4.n2o, 0.0005, "tấn"));
  out.push(mk("N24", "Phụ lục", "n24-ww-tow", "TOW: 600 × 13,33 × 345 /1.000 (kg BOD)", q.appendix.wastewater.tow, (600 * 13.33 * 345) / 1000, 1, "kg"));
  out.push(mk("N24", "Phụ lục", "n24-ww-towj", "TOW × Ui 0,59 × Tij 0,67", q.appendix.wastewater.towj, 2760 * 0.59 * 0.67, 0.01, "kg"));
  out.push(mk("N24", "Phụ lục", "n24-elec", "Điện 9.455,8 MWh × 0,6592", q.appendix.electricityCo2e, electricityEmission(9455800, 0.6592), 0.001));
  q.scores.forEach(([n, m, f, u]) => out.push(mk("N24", "Độ chính xác (Bảng III.13)", `n24-u-${n}`, `U ${n} = √(M×F)`, u, Math.sqrt(m * f), 0.006, "điểm")));
  return out;
}

export const summary = (c: Check[]) => ({ total: c.length, ok: c.filter(x => x.ok).length, bad: c.filter(x => !x.ok) });

/** Khai báo kiểm tra phép tính của dữ liệu app so với hằng số RESULT_* (nhập tay lần trước). */
export function appConstants() {
  return [
    { id: "res23-total", label: "RESULT_2023.total = 15.260,14", ok: Math.abs(RESULT_2023.total - PRINTED_2023.total) < 1e-9 },
    { id: "res23-s1", label: "RESULT_2023.scope1 = 9.637,528", ok: Math.abs(RESULT_2023.scope1 - PRINTED_2023.scope1) < 1e-9 },
    { id: "res23-s2", label: "RESULT_2023.scope2 = 5.622,614", ok: Math.abs(RESULT_2023.scope2 - PRINTED_2023.scope2) < 1e-9 },
    { id: "res24-total", label: "RESULT_2024.total = 17.655,89", ok: Math.abs(RESULT_2024.total - PRINTED_2024.total) < 1e-9 },
    { id: "res24-s1", label: "RESULT_2024.scope1 = 11.422,63", ok: Math.abs(RESULT_2024.scope1 - PRINTED_2024.scope1) < 1e-9 },
    { id: "res24-s2", label: "RESULT_2024.scope2 = 6.233,26", ok: Math.abs(RESULT_2024.scope2 - PRINTED_2024.scope2) < 1e-9 },
    { id: "res24-npk", label: "RESULT_2024.npk = 411.773", ok: RESULT_2024.npk === PRINTED_2024.inputs.npk },
    { id: "act23-people", label: "ACTIVITY_2023.people = 700 (N₂O nước thải)", ok: ACTIVITY_2023.people === PRINTED_2023.inputs.peopleWastewater },
    { id: "act24-kwh", label: "ACTIVITY_2024.kwh = 9.455.800", ok: ACTIVITY_2024.kwh === PRINTED_2024.inputs.kWh },
    { id: "act24-coal", label: "ACTIVITY_2024.coal = 4.179,3", ok: ACTIVITY_2024.coal === PRINTED_2024.inputs.coalT },
  ];
}
