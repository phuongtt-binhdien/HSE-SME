# Ứng dụng iOS và Android (Capacitor)

HSE Platform là bản web tĩnh (`next build` → `out/`). Capacitor đóng gói đúng thư mục này thành ứng dụng gốc; không có mã riêng cho từng nền tảng ngoài vài tệp cấu hình.

## Đã có trong repo
- `capacitor.config.ts` — `vn.binhdien.hse`, tên “HSE Bình Điền”, thư mục web `out`.
- `android/` và `ios/` — dự án gốc đã sinh sẵn; liên kết sâu `vn.binhdien.hse://auth` đã khai trong `AndroidManifest.xml` và `Info.plist`.
- `src/lib/native.ts` — nút Back của Android, liên kết sâu (email xác nhận/đặt lại mật khẩu), thanh trạng thái, màn hình khởi động; bản iOS ẩn mục mua/nạp credit.
- `.github/workflows/mobile.yml` — dựng APK debug và bản iOS cho máy mô phỏng (chạy thủ công).

## Dựng trên máy
```bash
npm ci
npm run cap:android   # mở Android Studio (cần JDK 21, Android SDK 36)
npm run cap:ios       # mở Xcode (cần macOS, Xcode mới)
```
Mỗi lần đổi mã web: `npm run cap:sync`.

## Cần bạn chuẩn bị để phát hành
1. **Tài khoản**: Apple Developer (99 USD/năm), Google Play Console (25 USD một lần).
2. **Ký ứng dụng**: Android — keystore riêng (giữ kỹ, mất là không cập nhật được); iOS — chứng chỉ phân phối và profile trong Xcode.
3. **Supabase**: thêm `vn.binhdien.hse://auth` vào *Authentication → URL Configuration → Redirect URLs*; đặt *Site URL* là địa chỉ web.
4. **Hồ sơ cửa hàng**: chính sách quyền riêng tư, mô tả tiếng Việt, ảnh chụp màn hình, nhãn dữ liệu (email, họ tên, số điện thoại, ảnh nếu bật camera), chức năng xóa tài khoản (Apple bắt buộc).
5. **Credit/nạp tiền**: bản iOS đang ẩn mục này; Apple có quy định riêng về mua tính năng số (Guideline 3.1) — cần quyết định mô hình (thuê bao theo công ty, bán ngoài ứng dụng, hoặc mua trong ứng dụng).
6. **Kiểm thử thật**: Android/iOS thiết bị tầm trung (đặc biệt mô phỏng 3D), mạng yếu, chế độ máy bay (service worker không chạy trong vỏ gốc; ngoại tuyến dựa vào tệp đã đóng gói và kho cục bộ).

## Việc nên làm tiếp
Camera cho ảnh hiện trường sự cố, thông báo đẩy nhắc hạn (FCM/APNs), lưu phiên trong Keychain/Keystore, đồng bộ ngoại tuyến có hàng đợi.
