// Số liệu IN trong 2 báo cáo kiểm kê KNK bản "ký lại" (người dùng gửi 30/11/2026), nhập nguyên văn để đối chiếu với phép tính của app.
//  [N23] bao-cao-kiem-ke-khi-nha-kinh-2024-ky-lai.pdf — bìa ghi "Long An – 2024", dữ liệu kiểm kê NĂM 2023; ECC Bách Khoa ngày 29/07/2024; ký số Võ Văn Phu 25/11/2026 11:27
//  [N24] bao-cao-kiem-ke-khi-nha-kinh-nam-2025-ky-lai.pdf — bìa ghi "Long An – 2025", dữ liệu kiểm kê NĂM 2024; ECC Bách Khoa ngày 22/02/2025; ký số Võ Văn Phu 18/11/2026
export const SIGNING = {
  N23: { file: "bao-cao-kiem-ke-khi-nha-kinh-2024-ky-lai.pdf", coverYear: 2024, inventoryYear: 2023, consultantDate: "29/07/2024", resigned: "25/11/2026 11:27", pages: 55 },
  N24: { file: "bao-cao-kiem-ke-khi-nha-kinh-nam-2025-ky-lai.pdf", coverYear: 2025, inventoryYear: 2024, consultantDate: "22/02/2025", resigned: "18/11/2026", pages: 71 },
} as const;

export interface PrintedRow { label: string; co2?: number; ch4?: number; n2o?: number; hfc?: number; co2e: number }
export const PRINTED_2023 = {
  // Bảng 3.3–3.6, 2.1
  inputs: { coalT: 3538.6, doGenL: 2761.5, doVehL: 89288.5, r32RefillKg: 8.42, r32TotalKg: 56.1, r32LeakKg: 8.415, mt3: 53, mt5: 98, kWh: 8310100, efGrid: 0.6766, npkGranulated: 127198, npkBlended: 327518, workers: 600, peopleWastewater: 700, wwFlowM3PerDay: 120, wwDays: 345 },
  // Bảng 3.7–3.9
  scope1Rows: [
    { label: "Than cho lò hơi", co2: 9287.314, ch4: 0.945, n2o: 0.142, co2e: 9352.363 },
    { label: "DO cho máy phát", co2: 7.479, ch4: 0.0003, n2o: 0.0001, co2e: 7.504 },
    { label: "DO cho di chuyển", co2: 241.825, ch4: 0.013, n2o: 0.013, co2e: 245.655 },
    { label: "Môi chất lạnh", hfc: 0.008, co2e: 5.68 },
    { label: "Bình cứu hỏa", co2: 0.014, co2e: 0.032 },
    { label: "Xử lý nước thải", ch4: 0.252, n2o: 0.071, co2e: 26.294 },
  ] as PrintedRow[],
  scope1: 9637.528, scope2: 5622.614, total: 15260.14, scope1Pct: 63.15, scope2Pct: 36.85,
  accuracy: { total: 1.63, scope1: 2.38, scope2: 1.73, perSource: 2.45 },
  // Phụ lục 2.1–2.7 (cộng các tháng)
  appendix: { coalMonthlyT: [99, 334, 352, 279, 294, 418, 314, 333, 277, 274, 293, 274], coalMonthlySumPrinted: 3539, coalCo2Printed: 9287.314,
    doGenMonthlyL: [93, 260, 185, 185, 265, 279, 255, 279, 217, 155, 269, 318], doGenSumPrinted: 2762,
    doVehMonthlyL: [2997, 8420, 5995, 5995, 8565, 9021, 8255, 9021, 7023, 5025, 8691, 10282], doVehSumPrinted: 89289,
    extinguisherPrinted: { mt3: { leakKg: 24.5, co2eT: 0.025 }, mt5: { leakKg: 7.95, co2eT: 0.008 }, total: 0.032 },
    wastewater: { tow: 1118, towj: 1397, ch4T: 0.25, ch4Co2e: 7.02, nKg: 4493.5, n2oKg: 70.61, n2oT: 0.071, n2oCo2e: 19.28, total: 26.294 } },
} as const;

export const PRINTED_2024 = {
  // Bảng II.1, III.1–III.6
  inputs: { coalT: 4179.3, coalTJ: 111.58731, doVehL: 96210, gasolineL: 59078, r32TotalKg: 61.51, r32LeakKg: 9.2268, mfzt8: 78, mt5: 90, kWh: 9455800, efGrid: 0.6592, npk: 411773, workers: 600, ncvCoal: 26.7 },
  // Bảng III.7–III.9
  scope1Rows: [
    { label: "Than lò hơi, lò sấy", co2: 10969.0326, ch4: 0.111587, n2o: 0.167381, co2e: 11017.74 },
    { label: "DO xe nâng, xe tải", co2: 254.4398, ch4: 0.013392, n2o: 0.013392, co2e: 258.46 },
    { label: "Xăng xe con", co2: 134.213, ch4: 0.063911, n2o: 0.006197, co2e: 137.63 },
    { label: "Môi chất lạnh R32", co2e: 6.23 },
    { label: "Bình cứu hỏa CO₂", co2e: 0.01 },
    { label: "Nước thải sinh hoạt", co2e: 2.56 },
  ] as PrintedRow[],
  scope1: 11422.63, scope2: 6233.26, total: 17655.89, scope1Pct: 64.6958, scope2Pct: 35.3042,
  shares: { coal: 62.4026, doVeh: 1.4639, gasoline: 0.7795, ref: 0.0353, ext: 0.0001, ww: 0.0145 },
  accuracy: { total: 1.65, scope1: 2.36, scope2: 1.73 },
  // Phụ lục II.4–II.7
  appendix: { refrigerantCo2e: 6.2281, extinguisherCo2e: 0.0113, wastewater: { tow: 2760, towj: 1091.03, ch4T: 0.0196, ch4Co2e: 0.5479, nKg: 4370.09, nRemKg: 2927.96, n2oT: 0.0074, n2oCo2e: 2.0098 }, electricityCo2e: 6233.2634 },
  // Bảng III.13: điểm cấp chính xác theo nguồn — [điểm M, điểm F, U in trong báo cáo]
  scores: [["Than", 2, 3, 2.45], ["DO", 3, 3, 3.0], ["Xăng", 3, 3, 3.0], ["Môi chất lạnh", 3, 3, 3.0], ["Bình cứu hỏa", 3, 4, 3.46], ["Nước thải", 3, 4, 3.46], ["Điện", 1, 3, 1.73]] as [string, number, number, number][],
} as const;

/** Điểm cần lưu ý ngay trong báo cáo (không phải lỗi nhập của app). */
export const PRINTED_NOTES = [
  { rep: "N23", sev: "amber", text: "Phụ lục 2.1: tổng than theo tháng = 3.541 t, Bảng 3.3 ghi 3.538,6 t; CO₂ cộng các tháng (9.287,314) khớp tổng 3.538,6 t chứ không khớp 3.541 t — cột tháng đã được phân bổ lại. Cột “Chuyển đổi (TJ)” theo tháng không bằng tấn × 26,7/1.000." },
  { rep: "N23", sev: "amber", text: "Phụ lục 2.5 (bình cứu hỏa): MT3 ghi 24,50 kg rò rỉ và 0,025 t, MT5 ghi 7,95 kg và 0,008 t — hai dòng bị đảo (53 bình × 3 kg × 5 % = 7,95; 98 bình × 5 kg × 5 % = 24,5); tổng 0,032 t vẫn đúng." },
  { rep: "N23", sev: "amber", text: "Số công nhân: 600 người (thông tin chung) nhưng N₂O nước thải tính theo 700 người; CH₄ tính theo lưu lượng thiết kế 120 m³/ngày × 345 ngày." },
  { rep: "N23", sev: "amber", text: "Sản lượng NPK 2023 trong báo cáo: 127.198 + 327.518 = 454.716 t; Báo cáo BVMT 2023 ghi 333.675 t, KTMT 2023 (10 tháng) 261.967 t, Phụ lục 1 KTMT 360.000 t — bốn con số cho cùng một năm." },
  { rep: "N24", sev: "amber", text: "Bảng III.13: than ghi “đo qua bộ đếm thời điểm” với điểm M = 2, trong khi Bảng III.10 quy định bộ đếm = 3 (tự thống kê = 2). Nếu M = 3 thì U than = 3,00 và điểm tổng tăng nhẹ." },
  { rep: "N24", sev: "amber", text: "Bảng III.13 đánh số mục điện là “5” (đúng là 7). Bảng III.4 liệt kê 20 máy điều hòa (R32), trong khi KTMT 2025 ghi 98 bộ; tổng gas 61,51 kg và lượng rò rỉ 9,2268 kg (15 %)." },
  { rep: "N24", sev: "amber", text: "Bảng III.5: 78 bình bột MFZT8 (không tính phát thải) và 90 bình khí MT5; KTMT 2025 ghi “78 bình CO₂ × 5 kg” — nhầm loại bình." },
  { rep: "N24", sev: "amber", text: "Hệ số: than CH₄ 1 kg/TJ (công nghiệp năng lượng) ở N24 so với 10 kg/TJ (sản xuất, xây dựng) ở N23; GWP CH₄ 27,0 (đốt nhiên liệu) và 27,9 (nước thải); rò rỉ bình CO₂ 2,5 % (N24) so với 5 % (N23); tỷ trọng DO 0,83 (N24)." },
] as const;
