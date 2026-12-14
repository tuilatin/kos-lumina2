# SRS - Skill Dashboard trong Resource Planning

## 1. Tổng quan

### 1.1. Bối cảnh

Skill Dashboard là chức năng thuộc phân hệ **Resource Planning**, dùng để quản lý và theo dõi năng lực chuyên môn của nhân sự theo từng quý.

Hiện tại dữ liệu năng lực thường được theo dõi rời rạc theo từng bảng tính, khó tổng hợp, khó so sánh giữa các quý và khó xác định nhóm năng lực đang thiếu hụt. Chức năng này chuẩn hóa dữ liệu thành một framework năng lực thống nhất và cung cấp góc nhìn tổng quan lẫn chi tiết.

### 1.2. Mục đích của tài liệu

Tài liệu mô tả yêu cầu nghiệp vụ, giao diện, dữ liệu, phân quyền, quy tắc tính toán và tiêu chí nghiệm thu cho Skill Dashboard.

Tài liệu là cơ sở để:

- Thiết kế giao diện.
- Thiết kế API và cơ sở dữ liệu.
- Phân chia công việc frontend/backend.
- Viết test case.
- Review nghiệp vụ với PMO và Admin.

### 1.3. Mô tả chức năng

Chức năng cho phép:

- Quản lý framework năng lực.
- Quản lý capability group và skill.
- Thiết lập level kỳ vọng.
- Nhập và cập nhật đánh giá skill thủ công.
- Xem tổng quan năng lực theo năm và quý.
- So sánh Target Level với Actual Level.
- Xem Gap của từng capability group.
- Click vào từng capability group để xem chi tiết nhân sự và skill.
- Theo dõi lịch sử đánh giá theo quý.

## 2. Mục tiêu nghiệp vụ

### 2.1. Mục tiêu chính

- Giúp Admin và PMO nắm được năng lực hiện tại của đội ngũ.
- Phát hiện các capability group đang thấp hơn mục tiêu.
- Xác định skill và nhân sự cần được đào tạo hoặc phát triển.
- Hỗ trợ tìm kiếm nhân sự phù hợp khi lập kế hoạch nguồn lực.
- Theo dõi xu hướng năng lực qua các quý.
- Tạo một nguồn dữ liệu thống nhất cho việc lập kế hoạch nhân sự.

### 2.2. Kết quả mong đợi

Sau khi triển khai, Admin và PMO có thể:

- Xem dashboard theo đúng năm và quý cần đánh giá.
- Biết được capability group nào có Gap âm.
- Xem nhân sự nào đang có level thấp hoặc cao ở từng skill.
- Xem mức độ bao phủ dữ liệu đánh giá.
- Cập nhật dữ liệu đánh giá mà không làm thay đổi dữ liệu của các quý trước.
- Truy vết người và thời điểm thay đổi dữ liệu.

## 3. Phạm vi chức năng

### 3.1. Chức năng trong phạm vi

- Dashboard tổng quan năng lực.
- Bảng tổng hợp theo capability group.
- Biểu đồ radar so sánh Target và Actual.
- Màn hình chi tiết capability group.
- Ma trận nhân sự và skill.
- Chi tiết từng skill.
- Quản lý capability framework.
- Nhập và cập nhật đánh giá thủ công.
- Lọc dữ liệu theo năm và quý.
- Quản lý dữ liệu đánh giá theo quý.
- Phân quyền chỉ cho Admin và PMO.

### 3.2. Dữ liệu không thuộc phạm vi của Skill Dashboard

Skill Dashboard chỉ quản lý dữ liệu liên quan đến năng lực và đánh giá skill. Các dữ liệu sau tiếp tục được quản lý bởi các phân hệ hiện có:

- Phân bổ nhân sự vào dự án.
- Workload và availability.
- Logwork.
- Thông tin lương hoặc chi phí.
- Đánh giá hiệu suất tổng thể.
- Thông tin tuyển dụng.

## 4. Điều hướng và cấu trúc chức năng

### 4.1. Vị trí trên menu

Bổ sung menu trong nhóm **Resource Planning**:

    Resource Planning
    ├── Allocations
    ├── Allocation Claims
    ├── Availability
    ├── Skill Dashboard
    └── My Allocations

Route đề xuất:

    /skill-dashboard

Resource RBAC:

    skill-dashboard

### 4.2. Cấu trúc màn hình

Skill Dashboard gồm ba khu vực chính:

1. Thanh tiêu đề và bộ lọc năm/quý.
2. Khu vực tổng quan gồm bảng capability group và biểu đồ radar.
3. Khu vực chi tiết mở ra khi người dùng chọn capability group hoặc skill.

### 4.3. Trạng thái màn hình

Màn hình phải có các trạng thái:

- Loading khi đang lấy dữ liệu.
- Empty state khi quý được chọn chưa có dữ liệu.
- Error state khi API lỗi.
- Permission denied khi người dùng không có quyền.
- Saving khi đang lưu đánh giá.
- Saved khi lưu thành công.
- Validation error khi dữ liệu nhập không hợp lệ.

## 5. Màn hình tổng quan

### 5.1. Bộ lọc

Người dùng chỉ có thể lọc theo:

- Năm đánh giá.
- Quý đánh giá: Q1, Q2, Q3, Q4.

Mặc định:

- Năm: năm hiện tại.
- Quý: quý hiện tại hoặc quý gần nhất có dữ liệu.

Khi thay đổi năm hoặc quý:

- Bảng tổng hợp phải tải lại dữ liệu.
- Biểu đồ radar phải cập nhật theo cùng bộ lọc.
- Nếu đang xem chi tiết, chi tiết cũng phải cập nhật hoặc trở về trạng thái tổng quan.
- Không được trộn dữ liệu giữa các quý.

### 5.2. Bảng tổng hợp năng lực

Bảng gồm các cột:

| Cột | Mô tả |
|---|---|
| STT | Số thứ tự |
| Nhóm năng lực | Tên capability group |
| Level kỳ vọng | Target level của group |
| Level thực tế | Actual level được tính từ các skill trong group |
| Gap | Chênh lệch giữa Actual và Target |
| Số nhân sự | Số nhân sự có ít nhất một đánh giá trong group |

Yêu cầu giao diện:

- Cho phép click vào dòng capability group.
- Hiển thị số thập phân tối đa một chữ số cho Actual và Gap.
- Hiển thị dấu - khi chưa có dữ liệu.
- Gap âm phải dễ nhận biết bằng màu hoặc kiểu hiển thị phù hợp.
- Bảng phải hỗ trợ cuộn ngang nếu có nhiều capability group hoặc màn hình nhỏ.
- Header bảng phải giữ nguyên khi cuộn dọc nếu giao diện hỗ trợ.

### 5.3. Quy tắc tính toán

Tất cả số liệu chỉ lấy từ các bản đánh giá thuộc đúng năm và quý đang được chọn.

1. **Actual level của một skill** là trung bình cộng level của tất cả nhân sự có đánh giá skill đó trong kỳ.
2. **Actual level của capability group** là trung bình cộng Actual level của các skill đang active thuộc group. Mỗi skill có trọng số như nhau.
3. **Target level của capability group** lấy từ target level được cấu hình trực tiếp cho group. Nếu group không có target riêng, sử dụng trung bình target level của các skill active thuộc group.
4. **Gap** được tính theo công thức:

       Gap = Actual Level - Target Level

   Ví dụ:

       Target = 3
       Actual = 1.5
       Gap = -1.5

5. Chỉ các bản ghi có level hợp lệ từ 0 đến 5 mới được tính.
6. Bản ghi thiếu level không được quy đổi thành 0 và không được đưa vào mẫu số.
7. Nếu một skill không có dữ liệu trong kỳ, skill đó không được đưa vào phép tính Actual của capability group.
8. Nếu capability group không có skill nào có dữ liệu, Actual và Gap hiển thị dấu -.
9. Actual và Gap được làm tròn đến một chữ số thập phân khi hiển thị.
10. Việc làm tròn chỉ áp dụng ở lớp hiển thị; dữ liệu gốc phải được lưu với độ chính xác phù hợp.

Trong bảng chi tiết nhân sự, Average của một nhân sự là trung bình các skill có dữ liệu của nhân sự đó trong capability group đang xem. Nếu nhân sự không có đánh giá skill nào, Average hiển thị dấu -.

### 5.4. Biểu đồ năng lực

Hiển thị biểu đồ radar tương tự hình mẫu:

- Mỗi trục là một capability group.
- Series 1: Target Level.
- Series 2: Actual Level.
- Thang điểm từ 0 đến 5.
- Cùng sử dụng bộ lọc năm/quý của dashboard.
- Hiển thị tooltip gồm tên group, Target, Actual và Gap.
- Click vào một group trên biểu đồ để mở chi tiết group.
- Có thể export dữ liệu đang hiển thị nếu chức năng export được bật trong phiên bản triển khai.

Biểu đồ phải có trạng thái rỗng khi quý được chọn chưa có dữ liệu đánh giá.

## 6. Màn hình chi tiết capability group

### 6.1. Cách mở màn hình chi tiết

Người dùng có thể mở chi tiết bằng cách:

- Click vào một dòng trong bảng tổng hợp.
- Click vào capability group trên biểu đồ radar.

Màn hình chi tiết phải giữ lại:

- Năm đánh giá.
- Quý đánh giá.
- Capability group được chọn.

### 6.2. Thông tin tổng quan

Hiển thị:

- Tên nhóm năng lực.
- Mã nhóm năng lực.
- Mô tả.
- Năm/quý đánh giá.
- Target level.
- Actual level.
- Gap.
- Số nhân sự có dữ liệu.
- Số skill đang active trong group.
- Ngày cập nhật dữ liệu gần nhất.

### 6.3. Phân bố level

Có thể hiển thị biểu đồ hoặc thông tin tóm tắt về số lượng đánh giá theo level:

| Level | Ý nghĩa |
|---:|---|
| 0 | Unaware - chưa có nhận biết về chủ đề |
| 1 | Beginner - có kiến thức lý thuyết nhưng chưa có thực hành |
| 2 | Capable - có kiến thức và kinh nghiệm thực tế, cần hỗ trợ ở tác vụ phức tạp |
| 3 | Proficient - có thể xử lý tác vụ phức tạp và hỗ trợ người khác |
| 4 | Master - có nhiều kinh nghiệm và là người tham chiếu trong team |
| 5 | Cross-team Ref - là người tham chiếu ở cấp team hoặc dự án |

### 6.4. Bảng nhân sự và skill

Hiển thị dạng ma trận:

| STT | Nhân sự | Chức danh | Skill 1 | Skill 2 | Skill 3 | Skill 4 | Average |
|---|---|---|---:|---:|---:|---:|---:|
| 1 | Nguyễn Văn A | Software Engineer | 3 | 2 | 3 | 2 | 2.5 |
| 2 | Trần Văn B | Data Engineer | 2 | 2 | 1 | 3 | 2.0 |

Yêu cầu:

- Cột STT, Nhân sự và Chức danh được cố định khi cuộn ngang nếu có thể.
- Cột skill được tạo động theo các skill active thuộc capability group.
- Ô không có dữ liệu hiển thị dấu -.
- Level phải hiển thị từ 0 đến 5.
- Màu ô phải nhất quán với bảng chú thích level.
- Average chỉ tính trên các skill có dữ liệu của cùng nhân sự.
- Có thể click vào tên nhân sự để xem thông tin nhân sự hiện có trong hệ thống.
- Có thể click vào tên skill để xem chi tiết skill.

Không bổ sung bộ lọc riêng trong màn hình chi tiết; dữ liệu luôn tuân theo năm và quý đã chọn ở dashboard.

### 6.5. Chi tiết skill

Khi click vào một skill, hiển thị:

- Tên skill.
- Mã skill.
- Mô tả skill.
- Capability group.
- Target level.
- Actual level trung bình trong kỳ.
- Số nhân sự có đánh giá.
- Phân bố nhân sự theo level.
- Danh sách nhân sự và level tương ứng.
- Ghi chú đánh giá.
- Lịch sử đánh giá theo quý.

## 7. Quản lý capability framework

### 7.1. Capability framework

Capability framework là tập hợp các capability group và skill được sử dụng thống nhất trong toàn hệ thống.

Framework gồm:

- Mã framework.
- Tên framework.
- Mô tả.
- Phiên bản, nếu cần quản lý nhiều phiên bản.
- Trạng thái active/inactive.
- Ngày tạo.
- Ngày cập nhật.

Chỉ framework active mới được sử dụng cho đánh giá mới.

### 7.2. Capability group

Admin/PMO có thể:

- Tạo capability group.
- Sửa tên và mô tả.
- Thiết lập target level.
- Thiết lập thứ tự hiển thị.
- Bật/tắt capability group.
- Xem danh sách skill thuộc group.
- Xem lịch sử thay đổi.

Thông tin tối thiểu:

- Mã group.
- Tên group.
- Mô tả.
- Target level từ 0 đến 5.
- Trạng thái active/inactive.
- Thứ tự hiển thị.

Ví dụ:

- Data Engineering.
- Agentic AI & FDE.
- Software Engineering.
- Solution Architecture.
- MVP Delivery.

### 7.3. Skill

Mỗi skill thuộc một capability group và gồm:

- Mã skill.
- Tên skill.
- Mô tả.
- Capability group.
- Target level riêng, nếu có.
- Trạng thái active/inactive.
- Thứ tự hiển thị.
- Ngày tạo và ngày cập nhật.

Quy tắc:

- Mã skill là duy nhất trong framework.
- Không được xóa cứng skill đã có dữ liệu đánh giá.
- Skill đã được sử dụng chỉ được chuyển sang inactive.
- Skill inactive không xuất hiện trong form đánh giá mới.
- Dữ liệu lịch sử của skill inactive vẫn phải được hiển thị trong các quý trước.

## 8. Nhập và cập nhật đánh giá thủ công

### 8.1. Form đánh giá

Form gồm:

- Năm.
- Quý.
- Nhân sự.
- Capability group.
- Skill.
- Level từ 0 đến 5.
- Ghi chú.
- Người đánh giá.
- Ngày đánh giá.

Năm và quý phải được chọn trước khi chọn nhân sự, group và skill.

### 8.2. Luồng tạo đánh giá

1. Admin hoặc PMO mở chức năng nhập đánh giá.
2. Chọn năm và quý.
3. Chọn nhân sự.
4. Chọn capability group.
5. Chọn skill.
6. Nhập level.
7. Nhập ghi chú nếu cần.
8. Chọn Lưu.
9. Hệ thống kiểm tra dữ liệu.
10. Hệ thống lưu bản đánh giá.
11. Dashboard được cập nhật sau khi lưu thành công.

### 8.3. Luồng chỉnh sửa đánh giá

- Người có quyền mở bản ghi đang tồn tại.
- Hệ thống hiển thị dữ liệu hiện tại.
- Người dùng thay đổi level hoặc ghi chú.
- Hệ thống yêu cầu xác nhận lưu.
- Các chỉ số dashboard được tính lại theo quý tương ứng.

### 8.4. Validation

- Level chỉ nhận giá trị nguyên từ 0 đến 5.
- Năm phải là năm hợp lệ.
- Quý chỉ nhận Q1, Q2, Q3 hoặc Q4.
- Nhân sự phải tồn tại.
- Capability group phải tồn tại và đang active khi tạo mới.
- Skill phải thuộc capability group đã chọn.
- Skill phải đang active khi tạo mới.
- Không cho phép trùng bản ghi nhân sự-skill-năm-quý.
- Ghi chú không được vượt quá giới hạn ký tự cấu hình.
- Không được sửa dữ liệu quý đã khóa nếu không có quyền mở khóa.

### 8.5. Xử lý lỗi

Thông báo lỗi phải nêu rõ:

- Trường nào không hợp lệ.
- Nguyên nhân không lưu được.
- Bản ghi nào đang bị trùng.
- Người dùng có cần tải lại dữ liệu hay không.

Khi lưu thất bại:

- Không cập nhật một phần dữ liệu.
- Giữ lại nội dung người dùng đã nhập nếu có thể.

## 9. Quản lý dữ liệu theo quý

### 9.1. Nguyên tắc lưu trữ

Mỗi bản đánh giá phải gắn với cặp:

    Year + Quarter

Ví dụ:

    2026 - Q1
    2026 - Q2
    2026 - Q3
    2026 - Q4

Dữ liệu của mỗi quý là một snapshot nghiệp vụ độc lập:

- Không ghi đè dữ liệu của quý trước.
- Không tự động chuyển level từ quý trước sang quý mới.
- Chỉ dùng dữ liệu của quý đang chọn để tính dashboard.
- Cho phép xem lại lịch sử các quý đã có dữ liệu.

### 9.2. So sánh giữa các quý

Khi người dùng chọn một quý, hệ thống có thể hiển thị xu hướng của capability group qua các quý đã có dữ liệu:

- Actual level theo quý.
- Target level theo quý.
- Gap theo quý.
- Số lượng nhân sự được đánh giá theo quý.

Việc so sánh không thay đổi dữ liệu gốc của các quý.

### 9.3. Khóa dữ liệu quý

Admin hoặc PMO có thể khóa dữ liệu của một quý sau khi hoàn tất đánh giá.

Khi quý đã khóa:

- Không cho tạo hoặc sửa đánh giá.
- Vẫn cho phép xem dashboard và lịch sử.
- Chỉ Admin có quyền mở khóa.
- PMO có thể gửi yêu cầu mở khóa đến notification inbox của Admin.

## 10. Phân quyền

Chỉ hai vai trò được truy cập Skill Dashboard:

| Vai trò | Quyền |
|---|---|
| Admin | Toàn quyền xem dashboard, quản lý framework, nhập/sửa đánh giá và khóa/mở khóa dữ liệu |
| PMO | Xem dashboard, quản lý framework, nhập/sửa đánh giá, khóa dữ liệu và gửi yêu cầu mở khóa đến Admin |
| Các vai trò khác | Không có quyền truy cập Skill Dashboard |

### 10.1. Kiểm tra quyền

Quyền phải được kiểm tra ở cả frontend và backend:

- Frontend ẩn menu và route khi người dùng không có quyền.
- Backend từ chối request không có session hợp lệ.
- Backend từ chối request của vai trò không phải Admin hoặc PMO.
- Không được chỉ dựa vào việc ẩn nút trên giao diện để bảo vệ dữ liệu.

## 11. Mô hình dữ liệu đề xuất

### 11.1. Entity chính

    CapabilityFramework
    CapabilityGroup
    Skill
    SkillAssessment

### 11.2. Quan hệ

    CapabilityFramework
      └── CapabilityGroup
            └── Skill
                  └── SkillAssessment
                        └── Employee

### 11.3. CapabilityFramework

Các trường tối thiểu:

    id
    code
    name
    description
    status
    version
    createdAt
    updatedAt

### 11.4. CapabilityGroup

Các trường tối thiểu:

    id
    frameworkId
    code
    name
    description
    targetLevel
    status
    displayOrder
    createdAt
    updatedAt

### 11.5. Skill

Các trường tối thiểu:

    id
    groupId
    code
    name
    description
    targetLevel
    status
    displayOrder
    createdAt
    updatedAt

### 11.6. SkillAssessment

Các trường tối thiểu:

    id
    employeeId
    skillId
    year
    quarter
    level
    note
    assessedBy
    assessedAt
    createdAt
    updatedAt

Unique constraint đề xuất:

    (employeeId, skillId, year, quarter)

Ràng buộc dữ liệu:

- level nằm trong khoảng 0 đến 5.
- quarter thuộc Q1, Q2, Q3, Q4.
- employeeId phải tham chiếu đến Employee hợp lệ.
- skillId phải tham chiếu đến Skill hợp lệ.

### 11.7. Chỉ mục dữ liệu

Nên có index cho:

- year, quarter.
- skillId, year, quarter.
- employeeId, year, quarter.
- groupId và status.
- frameworkId và status.

## 12. API đề xuất

### 12.1. Dashboard

    GET /api/skill-dashboard?year=2026&quarter=Q1

Trả về:

- Bộ lọc hiện tại.
- Danh sách capability group.
- Target, Actual, Gap.
- Số nhân sự.
- Dữ liệu radar.
- Thời điểm cập nhật gần nhất.

### 12.2. Capability group

    GET   /api/skill-dashboard/groups
    GET   /api/skill-dashboard/groups/:groupId?year=2026&quarter=Q1
    POST  /api/skill-dashboard/groups
    PATCH /api/skill-dashboard/groups/:groupId

### 12.3. Skill

    GET   /api/skill-dashboard/skills/:skillId?year=2026&quarter=Q1
    POST  /api/skill-dashboard/skills
    PATCH /api/skill-dashboard/skills/:skillId

### 12.4. Đánh giá skill

    POST  /api/skill-dashboard/assessments
    PATCH /api/skill-dashboard/assessments/:assessmentId
    GET   /api/skill-dashboard/assessments?year=2026&quarter=Q1

### 12.5. Khóa dữ liệu quý

    POST /api/skill-dashboard/periods/:year/:quarter/lock
    POST /api/skill-dashboard/periods/:year/:quarter/unlock

### 12.6. Query parameters

Dashboard chỉ sử dụng các query parameters:

    year
    quarter

Các endpoint chi tiết có thể sử dụng thêm ID tài nguyên trong path, nhưng không được bổ sung bộ lọc tổ chức riêng ngoài phạm vi đã thống nhất.

### 12.7. HTTP status đề xuất

- 200: Đọc hoặc cập nhật thành công.
- 201: Tạo mới thành công.
- 400: Dữ liệu request không hợp lệ.
- 401: Chưa đăng nhập.
- 403: Không thuộc vai trò Admin hoặc PMO.
- 404: Không tìm thấy tài nguyên.
- 409: Trùng bản ghi hoặc quý đã khóa.
- 500: Lỗi hệ thống.

## 13. Tiêu chí nghiệm thu

### 13.1. Dashboard

- Admin và PMO có thể mở Skill Dashboard.
- Vai trò khác không thấy menu và không truy cập được route.
- Người dùng có thể chọn năm đánh giá.
- Người dùng có thể chọn Q1, Q2, Q3 hoặc Q4.
- Bảng tổng hợp chỉ hiển thị dữ liệu của năm/quý đã chọn.
- Bảng có đúng các cột STT, Nhóm năng lực, Target, Actual, Gap và Số nhân sự.
- Không hiển thị cột Trạng thái.
- Biểu đồ radar hiển thị đúng Target và Actual.
- Click vào dòng hoặc trục capability group mở đúng màn hình chi tiết.
- Khi không có dữ liệu, hệ thống hiển thị empty state rõ ràng.

### 13.2. Tính toán

- Actual của skill là trung bình các đánh giá hợp lệ trong kỳ.
- Actual của group là trung bình Actual của các skill active có dữ liệu.
- Target ưu tiên target của group; nếu không có thì tính từ target của skill.
- Gap bằng Actual trừ Target.
- Level ngoài khoảng 0-5 bị từ chối.
- Dữ liệu thiếu không bị tính thành 0.
- Actual và Gap hiển thị tối đa một chữ số thập phân.
- Dữ liệu quý trước không ảnh hưởng đến quý đang xem.

### 13.3. Chi tiết

- Màn hình chi tiết hiển thị đúng capability group được chọn.
- Hiển thị được Target, Actual, Gap và số nhân sự.
- Hiển thị ma trận nhân sự và skill.
- Skill inactive không xuất hiện trong form đánh giá mới.
- Ô không có đánh giá hiển thị dấu -.
- Average của nhân sự chỉ tính trên skill có dữ liệu.
- Click vào skill hiển thị được thông tin và lịch sử đánh giá.

### 13.4. Nhập đánh giá

- Admin và PMO có thể tạo đánh giá thủ công.
- Admin và PMO có thể chỉnh sửa đánh giá khi quý chưa khóa.
- Không tạo được bản ghi trùng nhân sự-skill-năm-quý.
- Không lưu được skill không thuộc capability group.
- Không lưu được đánh giá cho skill inactive.
- Khi lưu thành công, dashboard được cập nhật.
- Khi lưu thất bại, dữ liệu không bị ghi một phần.

### 13.5. Phân quyền

- Backend từ chối người dùng chưa đăng nhập.
- Backend từ chối vai trò ngoài Admin và PMO.
- Người dùng không thể sửa dữ liệu quý đã khóa nếu không có quyền mở khóa.

## 14. Lưu ý triển khai trong repository hiện tại

Trong profile local hiện tại:

- Employee đang được xem là dữ liệu read-mostly.
- Model Employee chưa có skill matrix.
- Dữ liệu skill nên được lưu trong các bảng thuộc sở hữu của Lumina.
- Không được tự ý bật lại endpoint tích hợp bên ngoài hoặc thêm credential thật.
- Các thay đổi liên quan đến Prisma schema, migration, seed/reset, integration boundary và permission cần được mentor review.
- Khi triển khai thay đổi runtime, cần chạy các kiểm tra bắt buộc của repository theo README.
- Không được sử dụng dữ liệu nhân sự thật, credential thật hoặc danh sách người nhận thật trong dữ liệu demo.

