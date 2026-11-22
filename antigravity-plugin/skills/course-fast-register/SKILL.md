---
name: course-fast-register
description: >-
  Quét toàn bộ nhóm/tổ học phần trên cổng đào tạo đại học (PTIT QLĐT, Edusoft Angular hoặc bảng tín chỉ có cột Th),
  giải bài toán xếp thời khóa biểu không trùng tiết tối ưu (dồn ngày, dàn đều, lọc ca tối/sáng sớm, ưu tiên giảng viên/chỗ trống),
  và thực hiện chọn đăng ký hàng loạt nhanh trên tab Chrome đang đăng nhập của người dùng.
  Kích hoạt khi người dùng yêu cầu: đăng ký môn học, đăng ký học phần, chọn nhanh tín chỉ, xếp lịch học tối ưu, lọc nhóm lớp trên web trường, hoặc qldt.
---

# Đăng Ký Học Phần Nhanh & Xếp Lịch Tối Ưu (`course-fast-register`)

Skill này biến Fairy thành công cụ đăng ký tín chỉ tốc độ cao theo đúng **5 pha chuẩn**, đảm bảo **không trùng tiết đến từng ngày dương lịch / tuần học** và ưu tiên giữ chỗ cho nhóm ít slot nhất trước.

## Nguyên tắc an toàn bắt buộc
- Chỉ thao tác trên tab trình duyệt mà Master **đã tự đăng nhập** vào cổng đào tạo của trường.
- **Tuyệt đối không** vượt CAPTCHA, OTP, reCAPTCHA, Cloudflare Turnstile hoặc tường đăng nhập; khi phát hiện, dừng ngay lập tức và báo Master tự xác thực trên trình duyệt.
- Không spam request hoặc gọi API nội bộ trái quy chuẩn giao diện; mọi thao tác bấm đều chạy qua giao diện DOM chuẩn từng môn kèm xác nhận bảng đã đăng ký.

---

## Quy trình thực thi 5 pha

### Pha 1 — Kết nối & Quét toàn bộ lựa chọn trên web trường
1. Dùng Chrome DevTools MCP (`list_pages` -> `select_page`) để chọn đúng tab cổng đào tạo đang mở (ví dụ `https://qldt.ptit.edu.vn/#/dangkymonhoc`).
2. Chạy hàm `extractPortalCourses` từ [portal-snippets.js](./scripts/portal-snippets.js) thông qua `evaluate_script` để đọc:
   - Toàn bộ danh sách nhóm/tổ môn học (`ma`, `ten`, `nhom`, `to`, `tc`, `lop`, `sl`, `conlai`, `tkbText`, `disabled`, `checked`).
   - Danh sách các môn đã đăng ký ở bảng dưới (`registered`) và trạng thái bộ lọc (`comboboxes`).
3. Lưu kết quả `rows` vào tệp JSON tạm trong thư mục scratch của hội thoại (ví dụ `courses_raw.json`).
4. Nếu `lockedReason` khác rỗng (chưa đăng nhập hoặc toàn bộ checkbox bị khóa khi chưa mở cổng) nhưng người dùng vẫn muốn lập lịch nháp trước, ghi nhận rõ ràng và bật cờ `--include-disabled --min-slots 0` ở Pha 3.

### Pha 2 — Xác nhận ràng buộc tối ưu của Master
Xác định rõ từ câu lệnh của Master (nếu thiếu thông số quan trọng thì hỏi **1 câu ngắn** trước khi đăng ký):
- **Mục tiêu xếp lịch (`--objective`):** `compact-days` (dồn ít ngày nhất), `balanced` (dàn đều tránh mệt), `morning-only` (ưu tiên sáng), hoặc `afternoon-only` (ưu tiên chiều).
- **Giới hạn số ngày học (`--max-days`):** Mặc định `6` (thường dùng `3` hoặc `4`).
- **Bộ lọc khung giờ & ngày:** `--no-evening` (loại tiết `>= 13`), `--no-early` (loại tiết `1–2`), `--prefer-days <2,3,4>`, `--avoid-days <6,7,8>`.
- **Ràng buộc môn & giảng viên:** `--include`, `--exclude`, `--lock <MA:NHOM[:TO],...>`, `--prefer-teachers`, `--avoid-teachers`, `--min-slots`.

### Pha 3 — Giải tối ưu & Xếp thứ tự chốt slot
Chạy bộ giải 0-dependency tại [optimize-schedule.mjs](./scripts/optimize-schedule.mjs):

```bash
node "<skill_dir>/scripts/optimize-schedule.mjs" \
  --input "<scratch>/courses_raw.json" \
  --objective compact-days \
  --max-days 4 \
  --no-evening \
  --min-slots 1 \
  --top 3 \
  --json-out "<scratch>/plans.json"
```

Bộ giải tự động:
- Phân tích lịch TKB tiếng Việt cả dạng **ngày lịch thực tế** (`22/02/27–12/04/27`, ngày viết tắt `03/05, 10/05/27`) lẫn dạng **chuỗi tuần Edusoft** (`tuần 12345---`) — bảo toàn các cặp môn học lệch đợt cùng thứ cùng tiết.
- Kiểm tra xung đột lịch theo bitmask tiết × ngày/tuần học, chấm điểm đa tiêu chí và xuất **Top 3 phương án** cùng trường **`registerOrder`** (sắp xếp các nhóm có `conlai` ít nhất lên đầu để bấm trước).

### Pha 4 — Chốt phương án & Chọn đăng ký hàng loạt nhanh
1. Nếu Master chỉ yêu cầu tìm/lọc lịch trước, trình bày gọn Top 3 phương án (số ngày, lịch từng môn, số chỗ còn lại) và hỏi Master xác nhận phương án để bấm đăng ký.
2. Nếu Master đã xác nhận phương án (hoặc ra lệnh trực tiếp tìm tối ưu rồi đăng ký ngay lập tức):
   - Lấy mảng `registerOrder` của phương án đã chọn (sắp từ `conlai` nhỏ nhất đến lớn nhất).
   - Chạy hàm `fastRegisterBatch(targets, options)` từ [portal-snippets.js](./scripts/portal-snippets.js) qua `evaluate_script` (mỗi lần có thể chạy luôn 1 danh sách theo thứ tự ưu tiên).
   - Hàm tự động:
     - Kiểm tra CAPTCHA / OTP / phiên hết hạn trước mỗi lần bấm — gặp là **dừng ngay và trả `aborted: "manual_intervention_required"`**.
     - Cuộn tới đúng dòng `(ma, nhom, to)`, bấm `label.custom-control-label` (fallback `checkbox.click()`), chờ xác nhận môn xuất hiện trong bảng đã đăng ký hoặc bắt modal cảnh báo (ví dụ: hết slot, trùng tiết, yêu cầu cập nhật email trường cấp).
   - Nếu một nhóm bất kỳ vừa hết chỗ ngay lúc bấm, **lập tức dừng chuỗi hoặc chuyển sang phương án dự phòng PA2/PA3** theo cấu trúc sẵn trong `plans.json` và báo rõ cho Master.

### Pha 5 — Đối chiếu & Kiểm tra xác nhận máy chủ
1. Sau khi `fastRegisterBatch` hoàn tất, chạy hàm `verifyRegisteredSchedule()` từ [portal-snippets.js](./scripts/portal-snippets.js) để đối chiếu bảng `Danh sách môn học đã đăng ký` với các checkbox đang được chọn.
2. Xác nhận đủ số môn, tổng số tín chỉ và báo cáo rõ trạng thái lưu máy chủ (kèm đề xuất xuất thời khóa biểu nếu Master cần).

---

## Tài liệu tham chiếu bổ sung
- Mô tả cấu trúc DOM các cổng trường & xử lý lỗi modal: [portal-adapters.md](./references/portal-adapters.md).
- Mã nguồn bộ giải tối ưu TKB: [optimize-schedule.mjs](./scripts/optimize-schedule.mjs).
- Mã nguồn snippet tương tác Chrome DevTools: [portal-snippets.js](./scripts/portal-snippets.js).
