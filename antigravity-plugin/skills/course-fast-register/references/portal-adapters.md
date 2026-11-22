# Hướng Dẫn Tương Thích Cổng Đào Tạo (`portal-adapters.md`)

## 1. PTIT QLĐT (`https://qldt.ptit.edu.vn/#/dangkymonhoc` — Edusoft / Angular)
- **Bộ lọc môn học:** `ng-select`, `p-dropdown` để chọn lọc theo Khoa / Lớp / Chương trình đào tạo.
- **Bảng nguồn lựa chọn (`table[0]`):**
  - Cột `0`: Ô chọn `<input type="checkbox">` bọc trong `label.custom-control-label` (trên UI Angular cần bấm vào `label.custom-control-label` hoặc fallback `checkbox.click()`).
  - Cột `1`: Mã MH (`BAS1157`, `INT1339`, ...)
  - Cột `2`: Tên môn học
  - Cột `3`: Nhóm MH (`14`, `16`, ...)
  - Cột `4`: Tổ TH (`1`, `2`, hoặc chuỗi rỗng `""`)
  - Cột `5`: Số TC
  - Cột `6`: Lớp
  - Cột `7`: SL tối đa
  - Cột `8`: Số chỗ còn lại (`conlai`) — dùng để sắp xếp `registerOrder` ưu tiên nhóm ít slot nhất bấm trước.
  - Cột `9`: Thời khóa biểu chi tiết (chứa `<br>` phân tách từng đợt, khung `tiết A->B (dd/mm/yy–dd/mm/yy)`, ngày thực hành viết tắt `03/05, 10/05, 24/05/27` và `GV ...`).
- **Bảng đã đăng ký (`table[1]`):**
  - Cập nhật tức thì sau mỗi lần tích chọn thành công kèm dòng tiêu đề `Danh sách môn học đã đăng ký: X môn, Y tín chỉ`.
  - Trạng thái `Đã lưu vào CSDL` xác nhận máy chủ đã chốt giữ chỗ.

## 2. Xử lý các Modal & Sự cố phổ biến khi đăng ký
1. **Modal "Cập nhật Email trường cấp":** Nếu hệ thống bật hộp thoại nhắc điền email sau khi bấm checkbox, kiểm tra nội dung modal rồi báo Master nếu cần nhập liệu thủ công.
2. **Modal "Hết sĩ số" / "Lớp đã đầy":** Đóng modal, chuyển ngay sang phương án dự phòng PA2/PA3 trong `plans.json` hoặc báo Master.
3. **Modal "Trùng thời khóa biểu":** Kiểm tra lại xem bảng đã đăng ký trước đó có môn khác chưa nằm trong tập khóa `--lock` hay không.
4. **CAPTCHA / OTP / Hết phiên:** Dừng ngay (`aborted: "manual_intervention_required"`), yêu cầu Master tự xử lý trực tiếp trên trình duyệt trước khi bấm tiếp.

## 3. Thích nghi cho các cổng trường ĐH khác (IUH, UIT, HUTECH, Edusoft cổ điển)
- `extractPortalCourses()` tự động dò thẻ `<thead> th` theo tên cột tiếng Việt (`Mã MH`, `Tên môn`, `Nhóm`, `Tổ`, `Số TC`, `SL`, `Còn lại`, `Thời khóa biểu`) trước khi dùng chỉ số mặc định của PTIT.
- `parseVietnameseTkb()` trong `optimize-schedule.mjs` tự hỗ trợ song song:
  1. Chuỗi ngày lịch dạng PTIT (`dd/mm/yy–dd/mm/yy`, `dd/mm/yyyy`).
  2. Chuỗi tuần dạng Edusoft cổ điển (`tuần 123456789012---` -> `BigInt` bitmask).
  3. Chuỗi rút gọn (`T2 (1-3)`, `Thứ 5 tiết 7,8,9`).
