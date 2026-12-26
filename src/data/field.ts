// Danh mục sổ ghi hiện trường (an toàn – an ninh – PCCC): trường nhập, trạng thái, bảng kiểm tra, quy tắc đến hạn.
// Bảng kiểm tra VSCN tháng theo khu vực: khung dự thảo Quy định MT–VSCN nhà máy; các mục khác là nội dung kiểm tra nội bộ, sửa được khi ban hành chính thức.
import type { Kind, Rec } from "../lib/fieldStore.ts";
export interface FField { k: string; label: string; type: "text" | "textarea" | "number" | "date" | "datetime" | "select" | "multi" | "check" | "contractor"; options?: string[]; required?: boolean; wide?: boolean; hint?: string; when?: (d: any) => boolean }
export interface KindDef { kind: Kind; title: string; one: string; icon: string; fields: FField[]; status: Record<string, { l: string; c: "red" | "amber" | "green" | "blue" | "dim" }>; first: string; head: (d: any) => string; sub: (d: any) => string; photos?: boolean; note?: string }

export const ZONES = ["Cổng – bảo vệ", "Đường nội bộ, sân bãi", "Cầu cảng", "Mương rãnh, hố ga nước mưa", "Xưởng tạo hạt 1", "Xưởng tạo hạt 2", "Xưởng tạo hạt 3", "Xưởng trộn", "Kho nguyên liệu", "Kho thành phẩm", "Lò hơi, khu than – xỉ", "HTXLNT, nhà hóa chất", "Kho CTNH", "Cơ điện, khu xe nâng", "Trạm điện", "Phòng thí nghiệm", "Văn phòng", "Nhà ăn, nhà vệ sinh", "Khác"];
export const HAZARDS = ["Hàn cắt, sinh lửa", "Làm việc trên cao", "Không gian hạn chế", "Điện", "Hóa chất", "Nâng hạ", "Thiết bị quay, băng tải", "Áp lực, hơi nóng", "Đào đất", "Bụi, khí độc"];
export const MEASURES = ["Cô lập năng lượng, treo thẻ khóa", "Rào chắn, biển báo", "Dọn vật dễ cháy, che chắn tia lửa", "Có bình chữa cháy tại chỗ", "Có người giám sát / canh lửa", "Dây an toàn, giàn giáo đã kiểm tra", "Thông gió", "Đã đo khí trước khi vào", "Phổ biến an toàn đầu ca", "Kiểm tra lại sau khi kết thúc"];
const ST = { open: { l: "Mới", c: "red" as const }, closed: { l: "Đã đóng", c: "dim" as const } };
const z: FField = { k: "zone", label: "Khu vực", type: "select", options: ZONES, required: true };
const has = (h: string) => (d: any) => (d.hazards || []).includes(h);

export const KINDS: Record<Exclude<Kind, "form">, KindDef> = {
  incident: { kind: "incident", title: "Sự cố, cận nguy, vi phạm", one: "sự cố", icon: "🚨", first: "open", photos: true,
    status: { open: ST.open, investigating: { l: "Đang điều tra", c: "amber" }, closed: ST.closed },
    head: d => d.desc || "(chưa mô tả)", sub: d => [d.type, d.zone, dt(d.at)].filter(Boolean).join(" · "),
    note: "Có người chết hoặc từ 2 người bị thương nặng: báo ngay Ban Giám đốc để khai báo với cơ quan chức năng theo Điều 10 NĐ 39/2016/NĐ-CP. Cháy: gọi 114 trước, ghi sổ sau.",
    fields: [{ k: "type", label: "Loại", type: "select", options: ["Cận nguy", "Tai nạn lao động", "Cháy, nổ", "Tràn đổ hóa chất, dầu", "Sự cố nước thải", "Sự cố khí thải", "Vi phạm an toàn", "An ninh, mất tài sản", "Khác"], required: true },
      { k: "severity", label: "Mức độ", type: "select", options: ["Nhẹ", "Trung bình", "Nghiêm trọng", "Khẩn cấp"], required: true }, z, { k: "at", label: "Thời điểm xảy ra", type: "datetime", required: true },
      { k: "desc", label: "Diễn biến", type: "textarea", required: true, wide: true }, { k: "injured", label: "Số người bị thương", type: "number" }, { k: "now", label: "Đã xử lý tại chỗ", type: "textarea", wide: true },
      { k: "cause", label: "Nguyên nhân (khi điều tra)", type: "textarea", wide: true }, { k: "lesson", label: "Biện pháp ngăn lặp lại", type: "textarea", wide: true }] },
  action: { kind: "action", title: "Việc khắc phục", one: "việc khắc phục", icon: "🔧", first: "open", photos: true,
    status: { open: { l: "Đang làm", c: "amber" }, done: { l: "Chờ xác nhận", c: "blue" }, closed: { l: "Đã xác nhận", c: "green" } },
    head: d => d.what || "", sub: d => [d.owner, d.zone, d.due && "hạn " + vn(d.due)].filter(Boolean).join(" · "),
    fields: [{ k: "what", label: "Nội dung phải khắc phục", type: "textarea", required: true, wide: true }, z, { k: "owner", label: "Người / đơn vị chịu trách nhiệm", type: "text", required: true }, { k: "due", label: "Hạn hoàn thành", type: "date", required: true },
      { k: "source", label: "Phát sinh từ", type: "text" }, { k: "result", label: "Kết quả thực hiện", type: "textarea", wide: true }, { k: "done_date", label: "Ngày hoàn thành", type: "date" }] },
  inspection: { kind: "inspection", title: "Kiểm tra hiện trường", one: "lượt kiểm tra", icon: "✅", first: "done", photos: true, status: { done: { l: "Đã ghi", c: "green" } },
    head: d => d.template_name || "Kiểm tra", sub: d => [d.zone, dt(d.at), `${count(d, "ok")} đạt, ${count(d, "fail")} không đạt`].filter(Boolean).join(" · "), fields: [] },
  ptw: { kind: "ptw", title: "Giấy phép làm việc", one: "giấy phép", icon: "📋", first: "requested", photos: true,
    status: { requested: { l: "Chờ duyệt", c: "amber" }, approved: { l: "Được phép làm", c: "green" }, rejected: { l: "Không duyệt", c: "red" }, closed: ST.closed },
    head: d => d.task || "", sub: d => [d.company, d.zone, d.from && `${dt(d.from)} → ${dt(d.to)}`].filter(Boolean).join(" · "), note: "Giấy phép chỉ có hiệu lực sau khi cán bộ HSE hoặc quản lý khác người đề nghị duyệt trên ứng dụng.",
    fields: [{ k: "task", label: "Công việc", type: "textarea", required: true, wide: true }, z, { k: "company", label: "Đơn vị thực hiện", type: "text", required: true }, { k: "leader", label: "Người chỉ huy tại chỗ", type: "text", required: true }, { k: "people", label: "Số người", type: "number", required: true },
      { k: "from", label: "Từ", type: "datetime", required: true }, { k: "to", label: "Đến", type: "datetime", required: true }, { k: "hazards", label: "Mối nguy", type: "multi", options: HAZARDS, required: true, wide: true }, { k: "measures", label: "Biện pháp đã chuẩn bị", type: "multi", options: MEASURES, required: true, wide: true },
      { k: "fire_watch", label: "Người canh lửa", type: "text", required: true, when: has("Hàn cắt, sinh lửa") }, { k: "o2", label: "O₂ đo được (%)", type: "number", required: true, when: has("Không gian hạn chế"), hint: "Đối chiếu QCVN 34:2018/BLĐTBXH" }, { k: "gas", label: "Khí cháy, khí độc đo được", type: "text", required: true, when: has("Không gian hạn chế") }, { k: "standby", label: "Người trực bên ngoài", type: "text", required: true, when: has("Không gian hạn chế") }] },
  contractor: { kind: "contractor", title: "Hồ sơ nhà thầu", one: "người của nhà thầu", icon: "👷", first: "active", status: { active: { l: "Đang dùng", c: "green" }, blocked: { l: "Cấm vào", c: "red" } },
    head: d => d.name || "", sub: d => [d.company, d.phone, d.training_until ? "huấn luyện đến " + vn(d.training_until) : "chưa huấn luyện"].filter(Boolean).join(" · "), note: "Không ghi số CCCD vào ứng dụng.",
    fields: [{ k: "name", label: "Họ tên", type: "text", required: true }, { k: "company", label: "Công ty", type: "text", required: true }, { k: "phone", label: "Số điện thoại", type: "text" }, { k: "job", label: "Công việc", type: "text" },
      { k: "training_date", label: "Ngày huấn luyện, cam kết MT-HD07-05", type: "date" }, { k: "training_until", label: "Hiệu lực huấn luyện đến", type: "date" }, { k: "trainer", label: "Người huấn luyện", type: "text" }, { k: "certs", label: "Chứng chỉ (hàn, điện, nâng, trên cao…)", type: "text", wide: true }, { k: "note", label: "Ghi chú", type: "textarea", wide: true }] },
  gate: { kind: "gate", title: "Sổ ra vào cổng", one: "lượt vào", icon: "🚪", first: "inside", photos: true, status: { inside: { l: "Đang ở trong", c: "green" }, left: { l: "Đã ra", c: "dim" } },
    head: d => [d.name, d.plate].filter(Boolean).join(" · "), sub: d => [d.type, d.company, d.host && "gặp " + d.host, d.in_at && "vào " + dt(d.in_at), d.out_at && "ra " + dt(d.out_at)].filter(Boolean).join(" · "), note: "Không ghi số CCCD vào ứng dụng.",
    fields: [{ k: "type", label: "Đối tượng", type: "select", options: ["Khách", "Nhà thầu", "Xe giao nhận hàng", "Cơ quan nhà nước", "Nhân viên ngoài giờ"], required: true }, { k: "contractor_id", label: "Chọn từ hồ sơ nhà thầu", type: "contractor", required: true, when: d => d.type === "Nhà thầu" },
      { k: "name", label: "Họ tên", type: "text", required: true }, { k: "company", label: "Đơn vị", type: "text" }, { k: "plate", label: "Biển số xe", type: "text" }, { k: "count", label: "Số người", type: "number" }, { k: "host", label: "Người tiếp / nơi đến", type: "text", required: true }, { k: "card", label: "Số thẻ khách", type: "text" },
      { k: "in_at", label: "Giờ vào", type: "datetime", required: true }, { k: "brief", label: "Đã phổ biến nội quy, phát bảo hộ", type: "check", wide: true }, { k: "goods", label: "Hàng hóa, vật tư mang vào / ra", type: "textarea", wide: true }] },
  patrol: { kind: "patrol", title: "Tuần tra an ninh", one: "lượt tuần tra", icon: "🔦", first: "done", photos: true, status: { done: { l: "Đã ghi", c: "green" } }, head: d => `${d.zone || ""}: ${d.result || ""}`, sub: d => [d.at && dt(d.at), d.note].filter(Boolean).join(" · "),
    fields: [z, { k: "at", label: "Thời điểm", type: "datetime", required: true }, { k: "result", label: "Kết quả", type: "select", options: ["Bình thường", "Bất thường"], required: true }, { k: "points", label: "Đã kiểm tra", type: "multi", options: ["Hàng rào, cổng phụ", "Cửa kho đã khóa", "Niêm phong nguyên vẹn", "Đèn chiếu sáng", "Camera hoạt động", "Không có người lạ", "Không có mùi khét, khói"], wide: true }, { k: "note", label: "Chi tiết bất thường", type: "textarea", wide: true, required: true, when: d => d.result === "Bất thường" }] },
  fireasset: { kind: "fireasset", title: "Thiết bị PCCC", one: "thiết bị PCCC", icon: "🧯", first: "ok", status: { ok: { l: "Dùng được", c: "green" }, fault: { l: "Hỏng", c: "red" }, retired: { l: "Đã loại bỏ", c: "dim" } },
    head: d => `${d.tag || ""} · ${d.type || ""}`, sub: d => [d.zone, d.place, d.spec, d.last_check ? "kiểm tra " + vn(d.last_check) : "chưa kiểm tra"].filter(Boolean).join(" · "),
    fields: [{ k: "tag", label: "Số hiệu", type: "text", required: true }, { k: "type", label: "Loại", type: "select", options: ["Bình bột", "Bình CO₂", "Bình bọt, dung dịch", "Bình xe đẩy", "Họng nước trong nhà", "Trụ nước ngoài nhà", "Bơm chữa cháy", "Đầu báo, tủ báo cháy", "Chuông, nút ấn", "Đèn sự cố, đèn thoát nạn", "Cửa ngăn cháy, lối thoát nạn", "Phương tiện cứu nạn", "Khác"], required: true }, z, { k: "place", label: "Vị trí cụ thể", type: "text", required: true },
      { k: "spec", label: "Thông số (kg, DN…)", type: "text" }, { k: "check_days", label: "Chu kỳ kiểm tra (ngày)", type: "number", required: true, hint: "Theo quy định nội bộ của nhà máy" }, { k: "last_check", label: "Lần kiểm tra gần nhất", type: "date" }, { k: "service_due", label: "Hạn nạp sạc / bảo dưỡng", type: "date" }, { k: "cert_due", label: "Hạn kiểm định (nếu có)", type: "date" }, { k: "note", label: "Ghi chú", type: "textarea", wide: true }] },
  drill: { kind: "drill", title: "Diễn tập, huấn luyện", one: "đợt diễn tập, huấn luyện", icon: "🔥", first: "planned", photos: true, status: { planned: { l: "Kế hoạch", c: "blue" }, done: { l: "Đã thực hiện", c: "green" } }, head: d => d.title || "", sub: d => [d.type, d.date && vn(d.date), d.people && d.people + " người"].filter(Boolean).join(" · "),
    fields: [{ k: "title", label: "Tên đợt", type: "text", required: true, wide: true }, { k: "type", label: "Loại", type: "select", options: ["Thực tập phương án chữa cháy", "Thực tập phương án cứu nạn", "Ứng phó sự cố chất thải", "Ứng phó tràn dầu", "Ứng phó sự cố hóa chất", "Sơ cấp cứu", "Huấn luyện PCCC", "Huấn luyện ATVSLĐ"], required: true }, { k: "date", label: "Ngày", type: "date", required: true }, { k: "zone", label: "Khu vực", type: "select", options: ZONES }, { k: "people", label: "Số người tham gia", type: "number" }, { k: "minutes", label: "Thời gian sơ tán / khống chế (phút)", type: "number" }, { k: "result", label: "Đánh giá, tồn tại", type: "textarea", wide: true }, { k: "doc", label: "Số biên bản / báo cáo", type: "text" }] },
};

export interface Tpl { id: string; name: string; group: "An toàn" | "An ninh" | "PCCC" | "Môi trường"; zone?: string; items: string[] }
export const TEMPLATES: Tpl[] = [
  { id: "vs-duong", name: "Đường nội bộ, sân, cầu cảng", group: "Môi trường", zone: "Đường nội bộ, sân bãi", items: ["Không rơi vãi nguyên liệu, thành phẩm", "Xe chở hàng được che chắn", "Không có vết dầu trên mặt đường"] },
  { id: "vs-muong", name: "Mương rãnh, hố ga nước mưa", group: "Môi trường", zone: "Mương rãnh, hố ga nước mưa", items: ["Không tồn phân bón, bùn, rác", "Nắp hố ga đủ, không vỡ", "Nạo vét đúng lịch"] },
  { id: "vs-taohat", name: "Xưởng tạo hạt, khu xả liệu", group: "Môi trường", items: ["Sàn, sàn thao tác, mái không tích bụi", "Không rò rỉ urê nóng chảy, dầu", "Cửa thăm lọc bụi kín", "Khói ống thải bình thường"] },
  { id: "vs-kho", name: "Xưởng trộn, kho nguyên liệu, kho thành phẩm", group: "Môi trường", items: ["Không có bao rách, rơi vãi", "Pallet xếp đúng, không nghiêng đổ", "Lối thoát hiểm không bị chắn", "Lối tiếp cận thiết bị PCCC không bị chắn"] },
  { id: "vs-lohoi", name: "Lò hơi, khu than – xỉ, sinh khối", group: "Môi trường", zone: "Lò hơi, khu than – xỉ", items: ["Than, xỉ có bạt phủ, nền khô", "Xỉ không tràn ra ngoài khu chứa", "Bãi sinh khối có mái che"] },
  { id: "vs-htxlnt", name: "HTXLNT, nhà hóa chất", group: "Môi trường", zone: "HTXLNT, nhà hóa chất", items: ["Bồn hóa chất có nhãn", "Khay chống tràn nguyên vẹn, không đầy", "Bơm định lượng và bơm dự phòng chạy được", "Sổ vận hành ghi đủ các ca", "Không có mùi bất thường", "Bùn thu gom đúng quy định"] },
  { id: "vs-ctnh", name: "Kho chất thải nguy hại", group: "Môi trường", zone: "Kho CTNH", items: ["Thùng có nhãn, mã CTNH, nắp kín", "Sổ tiếp nhận cập nhật", "Có vật liệu thấm hút", "Có bình chữa cháy dùng được", "Không lưu quá thời hạn"] },
  { id: "vs-rac", name: "Điểm thùng rác phân loại", group: "Môi trường", items: ["Đủ 3 nhóm chất thải sinh hoạt", "Không lẫn chất thải nguy hại", "Thùng không tràn"] },
  { id: "vs-codien", name: "Cơ điện, khu xe nâng", group: "Môi trường", zone: "Cơ điện, khu xe nâng", items: ["Giẻ lau dính dầu bỏ vào thùng CTNH", "Ắc quy, dầu thải để đúng chỗ", "Có khay hứng dầu"] },
  { id: "vs-nhaan", name: "Nhà ăn, nhà vệ sinh", group: "Môi trường", zone: "Nhà ăn, nhà vệ sinh", items: ["Hố ga tách mỡ hoạt động", "Thùng thực phẩm thừa có nắp"] },
  { id: "at-xuong", name: "An toàn xưởng sản xuất", group: "An toàn", items: ["Người lao động đeo đủ bảo hộ theo biển báo", "Che chắn trục quay, băng tải đầy đủ", "Dây giật, nút dừng khẩn cấp dùng được", "Tủ điện đóng kín, không bị che chắn", "Lan can, sàn thao tác chắc chắn", "Vạch đi bộ, đường xe nâng rõ ràng", "Người lái xe nâng có chứng chỉ", "Tủ sơ cứu đủ vật tư"] },
  { id: "at-hoachat", name: "An toàn khu hóa chất", group: "An toàn", items: ["Hóa chất có nhãn GHS", "Có MSDS tại chỗ", "Vòi rửa mắt, tắm khẩn cấp dùng được", "Không để lẫn hóa chất kỵ nhau", "Không rò rỉ, tràn đổ", "Bảo hộ hóa chất sẵn sàng"] },
  { id: "at-nhathau", name: "Nhà thầu đang thi công", group: "An toàn", items: ["Có cam kết MT-HD07-05", "Có giấy phép làm việc còn hiệu lực", "Khu vực được che chắn, có biển báo", "Rác thi công được thu gom", "Hàn cắt có bình chữa cháy và người canh"] },
  { id: "pc-khuvuc", name: "PCCC khu vực", group: "PCCC", items: ["Lối thoát nạn thông thoáng, cửa không khóa", "Đèn sự cố, đèn chỉ dẫn sáng", "Bình chữa cháy đúng vị trí, không bị che", "Không để vật dễ cháy gần nguồn nhiệt, tủ điện", "Nội quy, tiêu lệnh PCCC còn rõ", "Đường xe chữa cháy không bị chắn", "Không có dấu hiệu hút thuốc sai nơi quy định"] },
  { id: "pc-bom", name: "Trạm bơm và hệ thống nước chữa cháy", group: "PCCC", items: ["Bơm điện chạy thử được", "Bơm dự phòng nổ máy được, đủ nhiên liệu", "Áp lực đường ống trong dải quy định", "Bể, nguồn nước chữa cháy đủ mức", "Van ở đúng vị trí", "Vòi, lăng phun đủ và không mục"] },
  { id: "an-cong", name: "An ninh cổng, hàng rào, kho", group: "An ninh", items: ["Camera hoạt động, ghi hình được", "Hàng rào, cổng phụ nguyên vẹn", "Đèn chiếu sáng ban đêm đủ", "Kho được khóa, niêm phong", "Sổ ra vào ghi đủ giờ ra", "Bộ đàm, điện thoại trực thông suốt"] },
];
/** Kiểm tra một thiết bị PCCC theo loại. */
export const assetItems = (type: string): string[] => /^Bình/.test(type) ? ["Đúng vị trí, dễ lấy", "Kim áp suất trong vùng xanh (bình bột) hoặc đủ cân (CO₂)", "Chốt, niêm chì còn nguyên", "Vỏ, vòi, loa phun không hỏng", "Tem kiểm tra còn rõ"]
  : /Họng|Trụ/.test(type) ? ["Không bị che chắn", "Van mở được, không rò", "Đủ vòi, lăng phun, đầu nối", "Tủ còn nguyên"] : /Bơm/.test(type) ? ["Chạy thử được", "Áp lực đạt", "Đủ nhiên liệu, nguồn điện", "Không rò rỉ"]
  : /báo cháy|Chuông/.test(type) ? ["Đèn nguồn sáng, không báo lỗi", "Thử báo được", "Không bị che, bụi bám"] : /Đèn/.test(type) ? ["Sáng khi bấm thử", "Không vỡ, đúng hướng chỉ dẫn"] : ["Đúng vị trí", "Còn dùng được", "Không bị che chắn"];

export const count = (d: any, v: string) => (d.items || []).filter((i: any) => i.v === v).length;
export const vn = (s?: string) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "");
export const dt = (s?: string) => (s ? `${s.slice(11, 16)} ${s.slice(8, 10)}/${s.slice(5, 7)}` : "");
const p2 = (n: number) => String(n).padStart(2, "0");
/** Giờ địa phương dạng nhập của trình duyệt. */
export const localDT = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export const visible = (f: FField, d: any) => !f.when || f.when(d);
export function problems(kind: Exclude<Kind, "form">, d: any, status?: string): string[] {
  const out = KINDS[kind].fields.filter(f => f.required && visible(f, d) && (d[f.k] == null || d[f.k] === "" || (Array.isArray(d[f.k]) && !d[f.k].length))).map(f => `Thiếu ${f.label.toLowerCase()}`);
  if (kind === "ptw" && d.from && d.to) { if (d.to <= d.from) out.push("Giờ kết thúc phải sau giờ bắt đầu"); else if (Date.parse(d.to) - Date.parse(d.from) > 24 * 3600e3) out.push("Một giấy phép tối đa 24 giờ, việc kéo dài thì lập giấy mới"); }
  if (kind === "incident" && status === "closed") for (const [k, l] of [["cause", "nguyên nhân"], ["lesson", "biện pháp ngăn lặp lại"]]) if (!d[k]) out.push(`Cần ghi ${l} trước khi đóng`);
  if (kind === "action" && status === "done" && !d.result) out.push("Cần ghi kết quả thực hiện");
  return out;
}
/** Nhà thầu có được vào cổng không. */
export function entryBlock(c: Rec | undefined, today: string): string | null {
  if (!c) return "Chưa có hồ sơ nhà thầu"; if (c.status === "blocked") return "Người này đang bị cấm vào nhà máy";
  if (!c.data.training_until) return "Chưa huấn luyện an toàn"; return c.data.training_until < today ? `Huấn luyện hết hiệu lực ${vn(c.data.training_until)}` : null;
}
export const nextCheck = (r: Rec): string | null => (r.data.last_check ? addDays(r.data.last_check, Number(r.data.check_days) || 30) : null);
/** Thiết bị PCCC: ngày kiểm tra và tình trạng lấy từ lượt kiểm tra mới nhất (người kiểm tra không cần quyền sửa danh mục). */
export function derive(recs: Rec[]): Rec[] {
  const last = new Map<string, Rec>(); for (const r of recs) { const a = r.kind === "inspection" && r.data.asset_id; if (a && (!last.has(a) || String(last.get(a)!.data.at) < String(r.data.at))) last.set(a, r); }
  if (!last.size) return recs;
  return recs.map(r => { const i = r.kind === "fireasset" ? last.get(r.id) : undefined; if (!i) return r; const day = String(i.data.at).slice(0, 10);
    return { ...r, status: r.status !== "retired" && i.created_at > r.updated_at ? (count(i.data, "fail") ? "fault" : "ok") : r.status, data: { ...r.data, last_check: day > (r.data.last_check || "") ? day : r.data.last_check } }; });
}
export interface Due { rec: Rec; level: "over" | "soon"; text: string }
/** Việc phải làm hôm nay, tính từ sổ ghi. */
export function todo(recs: Rec[], nowLocal: string) {
  const today = nowLocal.slice(0, 10), soon = addDays(today, 7); const of = (k: Kind) => recs.filter(r => r.kind === k); const D = (rec: Rec, level: Due["level"], text: string): Due => ({ rec, level, text });
  const actions = of("action").filter(r => r.status === "open" && r.data.due && r.data.due <= soon).map(r => D(r, r.data.due < today ? "over" : "soon", r.data.due < today ? `quá hạn từ ${vn(r.data.due)}` : ""));
  const fire: Due[] = [];
  for (const r of of("fireasset")) {
    if (r.status === "retired") continue; if (r.status === "fault") { fire.push(D(r, "over", "đang hỏng")); continue; }
    const c = nextCheck(r); if (!c || c < today) fire.push(D(r, "over", c ? `quá hạn kiểm tra từ ${vn(c)}` : "chưa kiểm tra lần nào")); else if (c <= soon) fire.push(D(r, "soon", `kiểm tra trước ${vn(c)}`));
    for (const [k, l] of [["service_due", "nạp sạc, bảo dưỡng"], ["cert_due", "kiểm định"]]) { const v = r.data[k]; if (v && v <= addDays(today, 30)) fire.push(D(r, v < today ? "over" : "soon", `${v < today ? "quá hạn" : "đến hạn"} ${l} ${vn(v)}`)); }
  }
  return {
    actions, fire, confirm: of("action").filter(r => r.status === "done"), incidents: of("incident").filter(r => r.status !== "closed"),
    ptwWait: of("ptw").filter(r => r.status === "requested"), ptwLive: of("ptw").filter(r => r.status === "approved" && r.data.to >= nowLocal), ptwOver: of("ptw").filter(r => r.status === "approved" && r.data.to < nowLocal),
    inside: of("gate").filter(r => r.status === "inside"), overnight: of("gate").filter(r => r.status === "inside" && String(r.data.in_at).slice(0, 10) < today),
    training: of("contractor").filter(r => r.status === "active" && (!r.data.training_until || r.data.training_until <= soon)), drills: of("drill").filter(r => r.status === "planned" && r.data.date <= addDays(today, 30)),
    logs: of("form").filter(r => r.data.date === today), checks: of("inspection").filter(r => String(r.data.at).slice(0, 10) === today),
  };
}
/** Chuyển sổ ghi về dạng Dashboard, GRI đang dùng. */
export function legacy(recs: Rec[], today: string) {
  const inside = new Set(recs.filter(r => r.kind === "gate" && r.status === "inside").map(r => r.data.contractor_id));
  const T: Record<string, string> = { "Cận nguy": "near_miss", "Tai nạn lao động": "injury", "Tràn đổ hóa chất, dầu": "spill", "Cháy, nổ": "fire", "Vi phạm an toàn": "violation", "An ninh, mất tài sản": "security" }, S: Record<string, string> = { "Nhẹ": "minor", "Trung bình": "moderate", "Nghiêm trọng": "major", "Khẩn cấp": "critical" };
  return {
    contractors: recs.filter(r => r.kind === "contractor").map(r => ({ id: r.code, name: r.data.name, company: r.data.company, status: inside.has(r.id) ? "inside" : entryBlock(r, today) ? "pending" : "outside" })),
    incidents: recs.filter(r => r.kind === "incident").map(r => ({ id: r.id, type: T[r.data.type] || "other", severity: S[r.data.severity] || "minor", area: r.data.zone, date: vn(r.data.at), status: r.status === "closed" ? "closed" : "open" })),
    checklists: recs.filter(r => r.kind === "inspection").map(r => ({ id: r.id, done: true, total: count(r.data, "ok") + count(r.data, "fail"), pass: count(r.data, "ok") })),
    ptw: recs.filter(r => r.kind === "ptw").map(r => ({ id: r.code, status: r.status === "approved" ? "active" : r.status })),
  };
}

/** Dữ liệu mẫu cho bản demo (tên người, công ty là hư cấu). */
export function demoSeed(now: Date) {
  const d = (n: number, h = 8) => { const x = new Date(now); x.setDate(x.getDate() + n); x.setHours(h, 0, 0, 0); return x; }; const day = (n: number) => localDT(d(n)).slice(0, 10), at = (n: number, h = 8) => localDT(d(n, h)), iso = (n: number, h = 8) => d(n, h).toISOString();
  const c1 = "00000000-0000-4000-8000-000000000001", c2 = "00000000-0000-4000-8000-000000000002";
  return [
    { id: c1, kind: "contractor", status: "active", at: iso(-30), data: { name: "Nguyễn Văn Thành", company: "Cơ điện Minh Quang", phone: "0900000001", job: "Bảo trì bơm", training_date: day(-30), training_until: day(335), trainer: "Cán bộ HSE" } },
    { id: c2, kind: "contractor", status: "active", at: iso(-3), data: { name: "Lê Quốc Hùng", company: "Điện lạnh Nam Bộ", job: "Bảo trì điều hòa" } },
    { kind: "gate", status: "inside", at: iso(0, 7), data: { type: "Nhà thầu", contractor_id: c1, name: "Nguyễn Văn Thành", company: "Cơ điện Minh Quang", host: "Cơ điện", in_at: at(0, 7), brief: true } },
    { kind: "gate", status: "left", at: iso(-1, 9), data: { type: "Khách", name: "Trần Minh", company: "Khách hàng", host: "Phòng KT-SX", in_at: at(-1, 9), out_at: at(-1, 11), brief: true } },
    { kind: "ptw", status: "requested", at: iso(0, 7), data: { task: "Hàn sửa giá đỡ ống tại lò hơi", zone: "Lò hơi, khu than – xỉ", company: "Cơ điện Minh Quang", leader: "Nguyễn Văn Thành", people: 3, from: at(0, 13), to: at(0, 17), hazards: ["Hàn cắt, sinh lửa"], measures: ["Có bình chữa cháy tại chỗ", "Dọn vật dễ cháy, che chắn tia lửa"], fire_watch: "Phạm Đức" } },
    { kind: "incident", status: "open", at: iso(-1), data: { type: "Cận nguy", severity: "Nhẹ", zone: "HTXLNT, nhà hóa chất", at: at(-1, 9), desc: "Nước đọng gần bồn NaOH, nhân viên suýt trượt ngã", now: "Lau khô, đặt biển cảnh báo" } },
    { kind: "action", status: "open", at: iso(-6), data: { what: "Thay van xả bể hiếu khí bị rò", zone: "HTXLNT, nhà hóa chất", owner: "Cơ điện", due: day(-1), source: "Kiểm tra HTXLNT" } },
    { kind: "action", status: "done", at: iso(-4), data: { what: "Dọn pallet chắn lối thoát hiểm kho thành phẩm", zone: "Kho thành phẩm", owner: "Tổ kho", due: day(2), result: "Đã dời pallet, kẻ vạch cấm để hàng", done_date: day(0) } },
    { kind: "fireasset", status: "ok", at: iso(-60), data: { tag: "BB-01", type: "Bình bột", zone: "Kho thành phẩm", place: "Cột 3, cửa chính", spec: "8 kg", check_days: 30, last_check: day(-40), service_due: day(20) } },
    { kind: "fireasset", status: "ok", at: iso(-60), data: { tag: "CO2-04", type: "Bình CO₂", zone: "Trạm điện", place: "Cửa tủ điện chính", spec: "5 kg", check_days: 30, last_check: day(-5) } },
    { kind: "inspection", status: "done", at: iso(0, 7), data: { template: "pc-khuvuc", template_name: "PCCC khu vực", group: "PCCC", zone: "Kho thành phẩm", at: at(0, 7), items: TEMPLATES.find(t => t.id === "pc-khuvuc")!.items.map((t, i) => ({ t, v: i === 1 ? "fail" : "ok", ...(i === 1 ? { note: "01 đèn thoát nạn không sáng" } : {}) })) } },
    { kind: "drill", status: "planned", at: iso(-10), data: { title: "Thực tập phương án chữa cháy kho thành phẩm", type: "Thực tập phương án chữa cháy", date: day(20), zone: "Kho thành phẩm" } },
  ] as any[];
}
