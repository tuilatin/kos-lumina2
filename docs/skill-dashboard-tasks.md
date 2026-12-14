# Backlog triển khai Skill Dashboard

Nguồn yêu cầu: [`docs/srs-skill-dashboard.md`](../docs/srs-skill-dashboard.md)

Mỗi task dưới đây nên tương ứng với một MR riêng. Các thay đổi liên quan đến Prisma schema, migration, seed/reset và permission phải được mentor review.

## 1. Phân tích và thiết kế

### SD-01 — Chốt phạm vi MVP

- Xác định export và so sánh xu hướng giữa các quý có nằm trong phiên bản đầu không.
- Chốt cơ chế phân quyền riêng của PMO.
- Chốt có quản lý nhiều phiên bản framework hay chỉ một framework active.

### SD-02 — Thiết kế UX/UI

- Dashboard, bảng tổng hợp và radar chart.
- Chi tiết capability group và ma trận nhân sự–skill.
- Chi tiết skill, form đánh giá và quản lý framework.
- Các trạng thái loading, empty, error, permission denied, saving và validation error.

### SD-03 — Thiết kế API contract

- Request/response schema cho dashboard, group, skill, assessment và period lock.
- Chuẩn hóa mã lỗi HTTP và validation error.

### SD-04 — Thiết kế dữ liệu và kế hoạch migration

- Thiết kế CapabilityFramework, CapabilityGroup, Skill và SkillAssessment.
- Bổ sung thiết kế period lock và audit history còn thiếu trong model đề xuất.
- Xác định unique constraint và các index.
- Trình mentor review trước khi triển khai.

## 2. Database và backend nền tảng

### SD-05 — Tạo Prisma schema và migration

- Tạo entity, relation và enum trạng thái/quý.
- Thêm constraint level từ 0 đến 5.
- Thêm unique constraint `(employeeId, skillId, year, quarter)`.
- Thêm các index theo SRS.
- Trình mentor review trước khi merge.

### SD-06 — Bổ sung dữ liệu demo

- Tạo framework, group, skill và assessment tổng hợp.
- Có dữ liệu ở nhiều quý, dữ liệu thiếu và group chưa có assessment.
- Không sử dụng dữ liệu nhân sự, danh sách người nhận hoặc credential thật.
- Trình mentor review vì task ảnh hưởng seed/reset.

### SD-07 — Thiết lập RBAC `skill-dashboard`

- Chỉ Admin và PMO được truy cập.
- Backend trả `401` khi chưa đăng nhập và `403` khi sai vai trò.
- Không làm yếu policy demo hiện tại.
- Trình mentor review trước khi merge.

### SD-08 — Xây dựng service tính toán năng lực

- Tính Actual của skill.
- Tính Actual và Target fallback của group.
- Tính Gap và số nhân sự.
- Bỏ qua giá trị thiếu hoặc không hợp lệ.
- Không làm tròn tại tầng dữ liệu.

## 3. API quản lý framework

### SD-09 — API quản lý Capability Framework

- Tạo, đọc và cập nhật framework.
- Hỗ trợ active/inactive.
- Chỉ framework active được dùng cho đánh giá mới.
- Bổ sung endpoint còn thiếu vào API contract.

### SD-10 — API quản lý Capability Group

- Cung cấp danh sách, tạo và cập nhật group.
- Quản lý target level, display order và active/inactive.
- Trả danh sách skill thuộc group.

### SD-11 — API quản lý Skill

- Tạo và cập nhật skill.
- Đảm bảo code duy nhất trong framework.
- Kiểm tra skill thuộc đúng group.
- Không xóa cứng skill đã có assessment; chỉ chuyển inactive.

### SD-12 — Audit lịch sử framework/group/skill

- Lưu người thay đổi, thời điểm và nội dung thay đổi.
- Cung cấp lịch sử thay đổi capability group.

## 4. API assessment và quản lý quý

### SD-13 — API danh sách assessment theo kỳ

- Lọc bắt buộc bằng `year` và `quarter`.
- Không trộn dữ liệu giữa các quý.

### SD-14 — API tạo assessment

- Validate năm, quý, employee, group, skill, level và độ dài note.
- Chặn skill hoặc group inactive.
- Chặn assessment trùng.
- Lưu trong transaction để tránh dữ liệu một phần.

### SD-15 — API cập nhật assessment

- Chỉ cho sửa các trường theo quy tắc đã thống nhất.
- Ghi nhận `assessedBy`, `assessedAt` và audit history.
- Chặn cập nhật quý đã khóa.

### SD-16 — API khóa/mở khóa kỳ đánh giá

- Lưu trạng thái theo `year + quarter`.
- Quý khóa vẫn đọc được nhưng không thể tạo hoặc sửa assessment.
- Kiểm tra quyền mở khóa ở backend.

## 5. API dashboard và chi tiết

### SD-17 — API dashboard tổng quan

- Trả capability groups, Target, Actual, Gap và số nhân sự.
- Trả dữ liệu radar và thời điểm cập nhật gần nhất.
- Hỗ trợ empty state.
- Mặc định quý hiện tại hoặc quý gần nhất có dữ liệu.

### SD-18 — API chi tiết capability group

- Trả metadata và các chỉ số tổng quan.
- Trả phân bố level và danh sách skill active.
- Trả ma trận employee–skill và Average từng nhân sự.

### SD-19 — API chi tiết skill

- Trả Target, Actual, số người được đánh giá và phân bố level.
- Trả danh sách nhân sự, level và ghi chú.
- Trả lịch sử assessment theo quý, kể cả skill đã inactive.

## 6. Frontend

### SD-20 — Thêm menu và route Skill Dashboard

- Thêm route `/skill-dashboard`.
- Chỉ hiển thị menu cho Admin và PMO.
- Bổ sung route guard và permission-denied state.

### SD-21 — Bộ lọc năm/quý và quản lý trạng thái trang

- Đồng bộ bộ lọc với bảng, radar và màn hình chi tiết.
- Không giữ hoặc trộn dữ liệu cũ khi đổi kỳ.
- Hỗ trợ loading, empty và API error states.

### SD-22 — Bảng tổng hợp capability group

- Hiển thị đúng sáu cột theo SRS và không có cột Trạng thái.
- Hiển thị `-` khi thiếu dữ liệu.
- Làm tròn Actual và Gap tối đa một chữ số thập phân.
- Làm nổi bật Gap âm và hỗ trợ responsive/scroll.

### SD-23 — Radar chart Target/Actual

- Sử dụng thang điểm từ 0 đến 5.
- Hiển thị tooltip Target, Actual và Gap.
- Click group để mở đúng màn hình chi tiết.
- Hiển thị empty state khi kỳ chưa có assessment.

### SD-24 — Màn hình chi tiết capability group

- Hiển thị thông tin tổng quan và phân bố level.
- Giữ nguyên năm, quý và group đã chọn.

### SD-25 — Ma trận nhân sự–skill

- Tạo cột skill động.
- Hỗ trợ sticky columns và horizontal scroll.
- Dùng màu level nhất quán.
- Average chỉ tính trên các ô có dữ liệu.
- Liên kết đến thông tin nhân sự hiện có.

### SD-26 — Màn hình chi tiết skill

- Hiển thị metadata, Target/Actual và phân bố level.
- Hiển thị danh sách nhân sự, ghi chú và lịch sử theo quý.

### SD-27 — UI quản lý framework/group/skill

- Hỗ trợ tạo/sửa, target, display order và active/inactive.
- Hiển thị validation và lịch sử thay đổi.

### SD-28 — Form tạo/chỉnh sửa assessment

- Bắt buộc chọn năm/quý trước.
- Dropdown group và skill phụ thuộc nhau.
- Hỗ trợ saving, saved, confirmation và validation error.
- Giữ dữ liệu form khi lưu thất bại.

### SD-29 — UI khóa/mở khóa quý

- Hiển thị trạng thái khóa.
- Vô hiệu hóa thao tác tạo/sửa khi quý bị khóa.
- Yêu cầu xác nhận trước khi khóa hoặc mở khóa.

## 7. Kiểm thử và nghiệm thu

### SD-30 — Unit test quy tắc tính toán

- Missing level không trở thành `0`.
- Skill không có dữ liệu không tham gia mẫu số.
- Kiểm tra Target fallback, Gap, Average và rounding.
- Kiểm tra cô lập dữ liệu giữa các quý.

### SD-31 — Backend integration/API tests

- Kiểm tra RBAC `401/403`.
- Kiểm tra validation `400`, not found `404` và duplicate/locked `409`.
- Kiểm tra active/inactive rules và transaction rollback.

### SD-32 — Frontend component tests

- Kiểm tra filters, table, radar, matrix và assessment form.
- Kiểm tra loading, empty, error, permission và saving states.

### SD-33 — End-to-end acceptance tests

- Admin và PMO xem được dashboard.
- Vai trò khác bị từ chối.
- Tạo/sửa assessment cập nhật dashboard.
- Khóa quý ngăn ghi nhưng vẫn cho đọc.
- Điều hướng từ bảng/radar tới group và skill.

### SD-34 — Chạy bộ kiểm tra bắt buộc

- Chạy API build và tests.
- Chạy Web lint, typecheck, tests và build.
- Chạy `node scripts/check-shareable.mjs`.
- Chạy Docker smoke check vì đây là thay đổi runtime.
- Lưu command output làm bằng chứng nghiệm thu.

## 8. Task tùy chọn sau MVP

### SD-35 — Biểu đồ xu hướng giữa các quý

Hiển thị Actual, Target, Gap và số nhân sự được đánh giá theo từng quý.

### SD-36 — Export dữ liệu dashboard

Export đúng dữ liệu của năm và quý đang hiển thị.

### SD-37 — Quản lý nhiều phiên bản capability framework

Quản lý version và quy tắc chọn framework active cho assessment mới.

## 9. Các điểm cần chốt trước khi triển khai database

- Cách lưu Target theo từng quý để dữ liệu lịch sử không thay đổi khi cấu hình Target hiện tại được sửa.
- Data model và trạng thái của kỳ đánh giá bị khóa.
- Cấu trúc audit history cho assessment và framework.
- Quyền chi tiết của PMO, đặc biệt là khóa/mở khóa kỳ.
- Giới hạn ký tự của ghi chú assessment.
- Phạm vi quản lý version của capability framework.
- Export và biểu đồ xu hướng có thuộc MVP hay không.
