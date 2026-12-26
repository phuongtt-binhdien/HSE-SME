# Đưa ứng dụng vào theo dõi tại nhà máy

## 1. Cài máy chủ (quản trị, một lần)

1. Mở Supabase, dự án `ehsviet`, mục SQL Editor.
2. Chạy lần lượt nội dung hai tệp trong `supabase/migrations/`:
   - `20261121000000_hse_accounts_credits.sql` (nếu báo `already exists` nghĩa là đã chạy trước đó, bỏ qua);
   - `20261226000000_hse_field_ops.sql` (chạy lại được, không mất dữ liệu).
3. Authentication → URL Configuration: đặt Site URL là địa chỉ web chính thức; thêm `vn.binhdien.hse://auth` nếu dùng bản cài trên điện thoại.
4. Mở ứng dụng, đăng ký tài khoản quản trị, rồi chạy (thay email):
   `insert into public.hse_admins(user_id) select id from auth.users where email = 'EMAIL_QUAN_TRI' on conflict do nothing;`
5. Kiểm tra gói Supabase đang dùng có sao lưu tự động hay không trước khi bỏ sổ giấy.

## 2. Cấp vai trò

Nhân viên đăng ký bằng email. Quản trị vào **Quản Trị → Thành viên** cấp vai trò:

| Vai trò | Được ghi | Ghi chú |
|---|---|---|
| Bảo vệ | Cổng, tuần tra, sự cố | Chỉ xem thêm hồ sơ nhà thầu, giấy phép |
| Vận hành, tổ trưởng | Sự cố, kiểm tra, việc khắc phục, đề nghị giấy phép, nhật ký ca | Không đóng sự cố, không xác nhận việc khắc phục |
| Cán bộ HSE | Tất cả | Duyệt giấy phép, đóng sự cố, xem nhật ký thay đổi |
| Quản lý | Tất cả | Như cán bộ HSE |
| Chỉ xem | Không | Ban Giám đốc, đoàn kiểm tra nội bộ |

Cần ít nhất hai người có quyền duyệt giấy phép: máy chủ không cho tự duyệt giấy do mình đề nghị.

## 3. Nhập danh mục ban đầu

- **PCCC → Dán từ Excel**: danh mục bình, họng nước, đầu báo… Sau đó **In tem QR** và dán lên thiết bị; quét bằng camera điện thoại là mở đúng bảng kiểm tra.
- **Hồ Sơ Nhà Thầu → Dán từ Excel**: người, ngày huấn luyện, hiệu lực. Chưa có hiệu lực huấn luyện thì bảo vệ không cho vào được.
- **Dashboard → Hạn sắp tới**: thêm lịch quan trắc, kiểm định, huấn luyện chưa có sẵn.

## 4. Chạy thử hai tuần song song sổ giấy

Chọn một xưởng, cổng bảo vệ và HTXLNT. Mỗi ngày đối chiếu số lượt ghi trên ứng dụng với sổ giấy. Chuyển hẳn khi hai tuần liền không lệch và Ban Giám đốc đồng ý dùng bản ghi điện tử.

## 5. Điều cần biết

- Mất mạng vẫn ghi được; mục "chờ gửi" nằm trên máy đến khi có mạng. Riêng duyệt giấy phép phải có mạng.
- Hai người sửa cùng bản ghi: người sau được báo để chọn, không ghi đè ngầm.
- Xóa bản ghi phải có lý do; nhật ký giữ lại nội dung cũ.
- Không nhập số CCCD.
- Bảng kiểm tra vệ sinh theo khung 12 khu vực của dự thảo quy định MT–VSCN; các bảng an toàn, PCCC, an ninh là nội dung đề xuất, cần cán bộ phụ trách duyệt trước khi áp dụng.
- Chu kỳ kiểm tra thiết bị PCCC mặc định 30 ngày là giá trị gợi ý, sửa theo quy định nội bộ.
