# Kế hoạch hoàn thiện HSE Platform và đưa lên iOS/Android

Lập 06/12/2026 sau khi rà mã nguồn nhánh `claude/blissful-cannon-0j8ya9` (commit `05bb558`). Chỉ là kế hoạch: chưa sửa mã nào theo kế hoạch này.

## 1. Kết quả kiểm tra (đã xác minh trong repo)

| # | Phát hiện | Bằng chứng | Mức |
|---|---|---|---|
| 1 | **Màn hình điện thoại bị vỡ bố cục.** Thanh bên cố định 220 px; ở 390 px nội dung chỉ còn ≈ 170 px, tiêu đề xuống dòng từng chữ, thẻ KPI bị cắt. Trang không tràn ngang nên các kiểm tra tự động không bắt được. | Chụp Playwright 390 × 844, thanh bên rộng 220 px | Chặn dùng trên điện thoại |
| 2 | **Số liệu và ngày cứng của tháng 5/2026 trên Dashboard**: “QCVN 40 T5/2026 · NH₄⁺ 4.8/5.0”, “Tuân thủ TB · T5/2026”, “INC tháng 5”, “COD T5/2026”, cảnh báo “Quan trắc định kỳ Q2/2026 · Hạn nộp 15/07/2026”. Hôm nay là 06/12/2026 nên đã quá hạn và sai. | `HSEApp.tsx` dòng 411, 419, 1120–1122, 1229–1233 | Cao (dễ bị dùng nhầm làm số thật) |
| 3 | **Hệ số điện không thống nhất**: Dashboard và GRI dùng 0,4457 tCO₂/MWh; tab Kiểm Kê KNK dùng 0,6766 (2023) và 0,6592 (2024) theo báo cáo. Hệ số N₂O từ NH₃ cố định 0,033 ở 3 chỗ. | `HSEApp.tsx` dòng 393–394, 1295–1297, 2761 | Cao (sai số Phạm vi 2 ≈ 32 %) |
| 4 | **Không có kiểm tra kiểu**: `ignoreBuildErrors: true`, `@ts-nocheck` ở khoảng 20 tệp, `tsc --noEmit` không chạy sạch. | `next.config.js`, đầu mỗi tệp | Trung bình |
| 5 | **Một tệp 2.982 dòng** (`HSEApp.tsx`) chứa Dashboard, nước thải, an toàn, nhà thầu, sự cố…; khó sửa và dễ gây lỗi dây chuyền. | `wc -l` | Trung bình |
| 6 | **Dung lượng tải đầu**: ba tệp JS 0,84 + 0,54 + 0,46 MB (three.js, recharts). Chỉ có một `dynamic()` cho cả ứng dụng, không tách theo tab. | `out/_next/static/chunks` | Trung bình (chậm trên 4G) |
| 7 | **Phông chữ tải từ Google Fonts**: không chạy được ngoại tuyến; bản ứng dụng đóng gói và mạng yếu tại nhà máy sẽ lỗi chữ. | `layout.tsx` | Trung bình |
| 8 | **Chưa là PWA**: không có manifest, service worker, biểu tượng nhiều cỡ, `viewport-fit=cover` (tai thỏ iOS). | `public/` không tồn tại | Chặn đóng gói app |
| 9 | **Dữ liệu chỉ ở localStorage** (khóa `KEY`, `FORM_STORE`, `GP_STORE`, `HL_STORE`, `LOCAL_KEY`, KNK, nhập liệu): đổi máy hoặc xóa bộ nhớ là mất; chưa có xuất/nhập sao lưu; dữ liệu `?demo=1` dùng chung kho với dữ liệu thật. | `grep localStorage` | Cao với dùng thật |
| 10 | **Supabase tự ngủ**: lệnh kiểm tra bảo mật hôm nay trả “project is currently hibernated”. Lần mở đầu sau khi ngủ chậm hoặc lỗi (một nguyên nhân của “Đang tải…”). Chưa chạy được báo cáo advisor bảo mật/hiệu năng. | Phản hồi `get_advisors` | Cao với dùng thật |
| 11 | **Chưa có CI và kiểm thử giao diện**: 160 test cho phần tính toán; không có workflow GitHub, không có e2e, không kiểm tra 390 px. | `.github` không tồn tại | Trung bình |
| 12 | **Trợ năng**: chỉ 3 thuộc tính `aria-`/`role` trong `HSEApp.tsx`; nút icon không có nhãn; chưa kiểm tra tương phản và vùng chạm ≥ 44 px. | `grep` | Trung bình |

Lưu ý về ghi chú bạn dán (về `hse_deploy_ready.tar_2.gz`, `hse_integrated_platform.jsx`, `useLocal`): các tệp đó không nằm trong repo này nên tôi không xác minh được. Repo này đã có 2.982 dòng và nhiều tab mới; các việc đáng làm từ ghi chú đó (ngưỡng theo GPMT, hệ số chưa kiểm chứng, tách demo khỏi dữ liệu thật, sao lưu) đã đưa vào các mục 2 và 3 ở trên.

## 2. Kế hoạch theo giai đoạn

### Giai đoạn 0 — Sửa ngay (khoảng 2–3 ngày công)
1. **Khung giao diện cho điện thoại**: thanh bên thành ngăn kéo (≤ 900 px), thanh tab dưới cùng 4–5 mục chính (Dashboard, Nhập liệu, Chất thải, An toàn, Thêm), tiêu đề trang một dòng, vùng chạm ≥ 44 px, `safe-area-inset-*`, `viewport-fit=cover`.
2. **Bỏ số cứng ở Dashboard**: lấy từ dữ liệu thật (Báo cáo BVMT, quan trắc) hoặc ghi rõ “Dữ liệu mẫu”; hạn nộp lấy từ danh mục văn bản theo ngày hiện tại.
3. **Một nguồn hệ số**: Dashboard, GRI, Năng lượng gọi `src/lib/ghg.ts`; hệ số lưới theo năm do người dùng nhập, có ghi nguồn công văn; hệ số NH₃→N₂O phải có nguồn hoặc chuyển thành ô nhập.
4. **Tách chế độ demo**: kho lưu có tiền tố `demo:` và `prod:`, nhãn “DEMO” cố định trên đầu trang, không cho xuất báo cáo nộp Sở từ chế độ demo.
5. **Sao lưu**: nút Xuất/Nhập toàn bộ dữ liệu (JSON), cảnh báo “dữ liệu chỉ lưu trên máy này”.
6. **Phông chữ tự lưu** trong ứng dụng; thêm `ErrorBoundary` cho từng tab.

### Giai đoạn 1 — Chất lượng (khoảng 1 tuần)
- Bật kiểm tra kiểu: sửa cấu hình `tsconfig` (cho phép import `.ts` cho test), gỡ `@ts-nocheck` dần, bắt đầu từ các mô-đun mới (KTMT, Nhập liệu, BVMT); cuối cùng đặt `ignoreBuildErrors: false`.
- Tách `HSEApp.tsx` thành từng mô-đun theo tab; tải theo yêu cầu (`dynamic`) cho 3D và biểu đồ nặng; đặt ngân sách dung lượng.
- CI GitHub Actions: `npm test`, `next build`, Playwright ở 390 px và 1280 px (chụp từng tab, đếm lỗi console, kiểm tra không có chữ vỡ dòng), báo cáo Lighthouse.
- Trợ năng: nhãn cho nút icon, tương phản, thứ tự Tab, cỡ chữ theo hệ thống.
- Bản rà bảo mật: chạy advisor Supabase sau khi dự án thức, rà RLS các bảng `hse_*`, giới hạn tần suất đăng nhập, không để khóa phía máy chủ trong mã.

### Giai đoạn 2 — Dữ liệu thật và nhiều nhà máy (khoảng 1–2 tuần)
- Áp dụng migration `20261130000000_hse_collect.sql` và triển khai `hse-ingest` **sau khi bạn phê duyệt**; kiểm thử với một đồng hồ hoặc cổng thật.
- Đồng bộ **ngoại tuyến trước** (IndexedDB + hàng đợi gửi lại); xử lý xung đột theo bản ghi và thời gian.
- Phân quyền theo vai trò: cán bộ môi trường, ATVSLĐ, quản lý, nhà thầu (chỉ xem hồ sơ của mình); nhật ký thao tác cho dữ liệu nộp cơ quan.
- Mẫu cấu hình theo nhà máy (nguồn thải, quy chuẩn, hệ số, hạn nộp) để nhân bản cho nhà máy khác không cần sửa mã.
- Giữ cuộc kiểm toán nội dung: mọi số liệu đưa vào báo cáo nộp cơ quan cần liên kết đến chứng từ gốc.

### Giai đoạn 3 — Ứng dụng iOS và Android

Ba hướng, chọn **Capacitor** (đóng gói chính ứng dụng web hiện có):

| Hướng | Ưu | Nhược | Khuyến nghị |
|---|---|---|---|
| A. PWA thuần | Nhanh nhất, không qua cửa hàng | Trên iOS phải “Thêm vào Màn hình chính”, đẩy thông báo hạn chế, không lên App Store | Làm trước như bước đệm |
| **B. Capacitor** (`output: export` đã có sẵn, `webDir: out`) | Dùng lại gần như toàn bộ mã; lên App Store và Google Play; truy cập camera, tệp, thông báo đẩy, lưu trữ bền | Cần bản dựng iOS trên macOS; WebView nên 3D nặng cần kiểm tra hiệu năng | **Chọn** |
| C. Viết lại React Native hoặc Flutter | Trải nghiệm bản địa nhất | Gấp nhiều lần chi phí; hai nhánh mã | Chỉ khi B không đạt hiệu năng |

Việc cần làm cho hướng B:
1. Hoàn thành giai đoạn 0 (khung điện thoại, phông chữ, sao lưu) — điều kiện bắt buộc.
2. Thêm Capacitor (`@capacitor/core`, `cli`, `ios`, `android`), cấu hình cổng, biểu tượng, màn hình khởi động, màu thanh trạng thái, `safe-area`.
3. Đăng nhập: chuyển hướng Supabase qua lược đồ riêng của ứng dụng (deep link), không dùng `location.origin`; lưu phiên bằng bộ nhớ bảo mật của hệ điều hành.
4. Tính năng bản địa đáng giá cho HSE: chụp ảnh sự cố/kiểm tra hiện trường (camera, tự nén), quét mã QR thiết bị/nhà thầu, thông báo đẩy hạn nộp báo cáo, chia sẻ/in PDF–CSV, sinh trắc học mở ứng dụng.
5. Ngoại tuyến: kho IndexedDB hoặc SQLite, hàng đợi đồng bộ, báo trạng thái kết nối.
6. Hiệu năng 3D trên điện thoại tầm trung: giảm chất lượng, tắt bóng đổ, hoặc ẩn mô phỏng 3D khỏi bản di động.
7. Dựng bản thử: Android dựng được ngay trên Linux/CI; **iOS cần macOS và Xcode** (máy Mac, GitHub Actions macOS, hoặc dịch vụ dựng đám mây), nên không dựng được trong môi trường này.
8. Phát hành: tài khoản Apple Developer và Google Play; TestFlight/Internal testing trước; chính sách quyền riêng tư; mô tả ứng dụng tiếng Việt.

Rủi ro cần xử lý trước khi nộp cửa hàng:
- **Credit và nạp tiền qua VietQR để mở tính năng**: Apple có quy định riêng về mua nội dung/tính năng số trong ứng dụng (Guideline 3.1); cần rà soát và có thể phải bỏ phần này khỏi bản iOS hoặc dùng mua trong ứng dụng/miễn trừ cho ứng dụng doanh nghiệp. Cần quyết định trước khi làm tiếp.
- **Dữ liệu cá nhân** (huấn luyện, nhà thầu, ảnh): nhãn quyền riêng tư ở cửa hàng, thời gian lưu, xóa tài khoản trong ứng dụng (Apple yêu cầu).
- **Ứng dụng chỉ là website đóng gói** có thể bị từ chối nếu thiếu giá trị bản địa: cần ít nhất camera, thông báo, ngoại tuyến.

### Giai đoạn 4 — IoT và mở rộng
Cổng Modbus/MQTT thật tại nhà máy đầu tiên, cảnh báo vượt ngưỡng GPMT theo thời gian thực, đồng hồ điện/nước/than tự động thay nhập tay, báo cáo kỳ tự dựng từ số liệu đã xác minh.

## 3. Cần bạn xác nhận hoặc cung cấp
1. Bắt đầu giai đoạn 0 ngay, hay chỉ muốn kế hoạch?
2. Có phát hành lên App Store/Google Play, hay chỉ dùng nội bộ (TestFlight, tệp APK)? Có tài khoản Apple Developer và Google Play chưa, và có máy Mac để dựng iOS không?
3. Phần Credit/nạp tiền: giữ, bỏ khỏi bản di động, hay chuyển sang gói thuê bao theo công ty?
4. Hệ số lưới điện 2025 do Bộ công bố, và ngưỡng từng thông số theo GPMT 2986 (Kq, Kf, giới hạn): bạn cung cấp văn bản hoặc xác nhận con số đang dùng (QCVN 40:2011 cột A × Kq 1,2 × Kf 1,1).
5. Lịch quan trắc và hạn nộp thật của năm 2026–2027 để thay dòng nhắc cứng.
6. Duyệt áp dụng migration và `hse-ingest` lên Supabase (xem README).
