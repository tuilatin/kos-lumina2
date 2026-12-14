# Hợp đồng API Skill Dashboard

Tài liệu đặc tả hợp đồng JSON chính thức cho Skill Dashboard, làm ranh giới
trao đổi dữ liệu giữa frontend và backend (đã triển khai đầy đủ tại
`api/src/routes/skillDashboard*.ts`, cập nhật đồng bộ trong tuần 6).
Tất cả endpoint dùng tiền tố `/api/skill-dashboard` và yêu cầu người dùng đã
đăng nhập với vai trò `Admin` hoặc `PMO`. ID là chuỗi định danh; ngày giờ dùng
định dạng ISO 8601.

## Quy ước chung

- Đọc và cập nhật thành công trả trực tiếp JSON của tài nguyên với mã `200`;
  tạo mới trả tài nguyên vừa tạo với mã `201`.
- API không bọc phản hồi thành công trong đối tượng `data`.
- Kỳ đánh giá luôn gồm `year` kiểu số và `quarter` thuộc `Q1`, `Q2`, `Q3` hoặc
  `Q4`. Các query kỳ đánh giá là bắt buộc ở những endpoint có khai báo.
- Level đánh giá và target là số nguyên từ `0` đến `5`. Giá trị tính toán chưa
  có dữ liệu phải là `null`, không phải `0`.
- Các chỉ số tính toán (`actualLevel`, `targetLevel` tổng hợp, `gap`,
  `averageLevel`) giữ nguyên độ chính xác số thực ở tầng dữ liệu/service; việc
  làm tròn tối đa 1 chữ số thập phân được thực hiện ở tầng hiển thị giao diện.
- Có thể gửi `null` cho mô tả và ghi chú tùy chọn để xóa giá trị. Ghi chú tối đa
  2.000 ký tự theo hợp đồng này.
- `status` nhận `ACTIVE` hoặc `INACTIVE`. Group/skill không hoạt động vẫn được
  đọc trong dữ liệu lịch sử nhưng không được dùng cho đánh giá mới.
- `assessedBy` và `assessedAt` do máy chủ quản lý. Cập nhật assessment chỉ thay
  đổi `level` và/hoặc `note`.
- Khi tạo assessment, cần gửi cả `groupId` và `skillId` để máy chủ xác nhận skill
  thuộc group đang chọn và group đó còn hoạt động.

### Xác thực và Ma trận phân quyền (Authentication & RBAC)

- **Cơ chế xác thực**: Tất cả request tới `/api/skill-dashboard/*` sử dụng phiên
  đăng nhập qua HTTP-only Cookie của hệ thống Lumina (`credentials: 'include'`),
  được kiểm tra bởi middleware `requireAuth`.
- **Resource RBAC**: `skill-dashboard` (gồm hai quyền `read` và `write`).

| Vai trò (Role) | Quyền đọc (`GET`) | Quyền ghi (`POST`, `PATCH`, `DELETE`, `lock/unlock`) | Mã phản hồi khi không đủ quyền |
|---|---:|---:|---|
| `Admin` | Cho phép (`200`) | Cho phép (`200` / `201`), ngoại trừ `/unlock-request` | `403 FORBIDDEN` khi gọi `/unlock-request` |
| `PMO` | Cho phép (`200`) | Cho phép (`200` / `201`), ngoại trừ `/unlock` (có thể gửi `/unlock-request` -> `202`) | `403 FORBIDDEN` khi gọi `/unlock` |
| `Project Manager`, `Employee`, `Squad Lead`, `Chapter Lead`, `Account Manager` | Từ chối | Từ chối | `403 FORBIDDEN` |
| Chưa đăng nhập / Cookie hết hạn | Từ chối | Từ chối | `401 UNAUTHORIZED` |

### Bảng ràng buộc trường dữ liệu (Field Validation Rules)

| Trường | Kiểu dữ liệu | Ràng buộc hợp lệ | Quy tắc chuẩn hóa |
|---|---|---|---|
| `id` (path/body) | `string` | Độ dài `1..50` ký tự | Không được rỗng. |
| `year` | `number` (`integer`) | `2000 <= year <= 2100` | Trong query URL và body đều được ép kiểu số nguyên (`z.coerce.number().int()`). |
| `quarter` | `string` (`enum`) | `'Q1' \| 'Q2' \| 'Q3' \| 'Q4'` | Phân biệt chữ hoa/thường. |
| `code` | `string` | Độ dài sau khi trim: `1..50` ký tự | Tự động `trim()` và chuẩn hóa in hoa (`toUpperCase()`); duy nhất trong phạm vi quy định. |
| `name` | `string` | Độ dài sau khi trim: `1..150` ký tự | Tự động `trim()` khoảng trắng hai đầu. |
| `description` | `string \| null` | Tối đa `2.000` ký tự hoặc `null` | Gửi `null` để xóa mô tả. |
| `version` | `string \| null` | Độ dài sau khi trim: `1..30` ký tự hoặc `null` | Áp dụng cho `CapabilityFramework`. |
| `targetLevel` | `number \| null` (`integer`) | Số nguyên từ `0` đến `5` hoặc `null` | Không chấp nhận số thập phân hoặc số âm. |
| `level` | `number` (`integer`) | Số nguyên từ `0` đến `5` | Bắt buộc khi tạo mới `SkillAssessment`. |
| `displayOrder` | `number` (`integer`) | Số nguyên không âm (`>= 0`) | Mặc định là `0` nếu không gửi khi tạo mới. |
| `status` | `string` (`enum`) | `'ACTIVE' \| 'INACTIVE'` | Mặc định là `'ACTIVE'` nếu không gửi khi tạo mới. |
| `note` | `string \| null` | Tối đa `2.000` ký tự hoặc `null` | Gửi `null` để xóa ghi chú đánh giá. |
| `employeeIds` | `string[]` | Từ `1` đến `200` phần tử (`id` hợp lệ) | Dùng cho `POST /groups/:groupId/members`; tự động khử trùng lặp. |

## Cấu trúc phản hồi lỗi

Lỗi sử dụng cấu trúc hiện có của middleware xử lý lỗi:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu request body không hợp lệ",
    "details": [
      { "path": "level", "message": "Giá trị phải nhỏ hơn hoặc bằng 5", "code": "too_big" }
    ]
  }
}
```

`details` có mặt khi lỗi có thông tin chi tiết. `path` của lỗi validation là
đường dẫn trường, các cấp được phân tách bằng dấu chấm; `code` là mã lỗi từ Zod.

| HTTP | Mã lỗi | Ý nghĩa |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body, query hoặc tham số đường dẫn không hợp lệ. `details` chứa lỗi theo trường nếu có. |
| 401 | `UNAUTHORIZED` | Thiếu thông tin xác thực hoặc thông tin xác thực không hợp lệ. |
| 403 | `FORBIDDEN` | Người dùng đã xác thực nhưng không được phép truy cập Skill Dashboard hoặc thực hiện thao tác. |
| 404 | `NOT_FOUND` | Không tìm thấy framework, group, skill, assessment hoặc period được yêu cầu. |
| 409 | `CONFLICT` | Assessment bị trùng, mã tài nguyên bị trùng hoặc có yêu cầu ghi vào kỳ đã khóa. |
| 500 | `INTERNAL_ERROR` | Lỗi máy chủ không mong đợi; client không nên phụ thuộc vào chi tiết nội bộ. |
| 503 | `SERVICE_UNAVAILABLE` | Dịch vụ tạm thời không khả dụng. |

Lỗi validation trả `400`; lỗi xác thực/phân quyền trả `401` hoặc `403`; xung đột
tài nguyên trả `409`. Không biểu diễn lỗi validation hay phân quyền dưới dạng
phản hồi thành công.

## Kỳ đánh giá và Dashboard

### `GET /api/skill-dashboard?year=2026&quarter=Q1`

Trả về kỳ được chọn, trạng thái khóa của kỳ (`periodLock`), danh sách group tổng
hợp, dữ liệu biểu đồ radar và thời điểm cập nhật assessment gần nhất.

- **Query parameters**: `year` và `quarter` là **tùy chọn theo cặp**. Nếu truyền
  cả hai thì lọc theo đúng kỳ đó; nếu bỏ trống cả hai thì máy chủ tự động chọn kỳ
  gần nhất có dữ liệu đánh giá (hoặc quý hiện tại theo UTC nếu chưa có dữ liệu).
  Chỉ truyền một trong hai tham số sẽ trả `400 VALIDATION_ERROR`.

```json
{
  "period": { "year": 2026, "quarter": "Q1" },
  "periodLock": {
    "year": 2026,
    "quarter": "Q1",
    "isLocked": false,
    "lockedAt": null,
    "lockedBy": null
  },
  "groups": [
    {
      "id": "group-data",
      "frameworkId": "framework-v1",
      "code": "DATA",
      "name": "Data Engineering",
      "description": null,
      "targetLevel": 3,
      "status": "ACTIVE",
      "displayOrder": 1,
      "createdAt": "2026-01-01T00:00:00.000Z",
      "updatedAt": "2026-01-01T00:00:00.000Z",
      "period": { "year": 2026, "quarter": "Q1" },
      "actualLevel": 2.5,
      "gap": -0.5,
      "employeeCount": 8,
      "lastAssessmentAt": "2026-03-20T08:30:00.000Z"
    }
  ],
  "radar": [
    {
      "groupId": "group-data",
      "groupName": "Data Engineering",
      "targetLevel": 3,
      "actualLevel": 2.5,
      "gap": -0.5
    }
  ],
  "updatedAt": "2026-03-20T08:30:00.000Z"
}
```

Nếu group chưa có dữ liệu assessment thì `actualLevel` và `gap` là `null`.
`targetLevel` cũng có thể là `null` nếu group và các skill đang hoạt động đều
chưa cấu hình target.

## Capability Framework

### `GET /api/skill-dashboard/frameworks`

Trả về `CapabilityFramework[]`.

### `GET /api/skill-dashboard/frameworks/:frameworkId`

Trả về một `CapabilityFramework`.

### `POST /api/skill-dashboard/frameworks`

Tạo framework mới (`201`). Body:

```json
{
  "code": "ENGINEERING",
  "name": "Engineering Capability Framework",
  "description": "Mô tả tùy chọn",
  "version": "1.0",
  "status": "ACTIVE"
}
```

`description`, `version` và `status` là tùy chọn; nếu bỏ qua `status`, giá trị
mặc định là `ACTIVE`.

### `PATCH /api/skill-dashboard/frameworks/:frameworkId`

Cập nhật các trường framework được gửi (`200`). Body phải có ít nhất một trường
có thể chỉnh sửa. Áp dụng cùng trường và ràng buộc như khi tạo mới.

## Capability Group

### `GET /api/skill-dashboard/groups`

Trả về danh sách `CapabilityGroup[]` (kèm mảng `skills: Skill[]` lồng bên trong,
mỗi skill gồm cả `frameworkId`), sắp xếp theo `displayOrder`, sau đó theo `name`.
Không có bộ lọc tổ chức bổ sung.

```json
[
  {
    "id": "group-data",
    "frameworkId": "framework-v1",
    "code": "DATA",
    "name": "Data Engineering",
    "description": "Core data pipeline and warehouse capabilities",
    "targetLevel": 3,
    "status": "ACTIVE",
    "displayOrder": 1,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "skills": [
      {
        "id": "skill-sql",
        "frameworkId": "framework-v1",
        "groupId": "group-data",
        "code": "SQL",
        "name": "SQL & Query Optimization",
        "description": null,
        "targetLevel": 3,
        "status": "ACTIVE",
        "displayOrder": 1,
        "createdAt": "2026-01-01T00:00:00.000Z",
        "updatedAt": "2026-01-01T00:00:00.000Z"
      }
    ]
  }
]
```

### `GET /api/skill-dashboard/groups/:groupId?year=2026&quarter=Q1`

Trả về `CapabilityGroupDetailResponse`, gồm kỳ đã chọn, số liệu tổng quan của
group (bao gồm `lastUpdatedAt`, `lastUpdatedBy`, `lastUpdatedByRole`,
`activeSkillCount`, `inactiveSkillCount`), phân bố số lượng đánh giá theo level
(`0..5`), danh sách các skill đang hoạt động và ma trận nhân sự–skill.

- Danh sách `employees` hợp nhất toàn bộ nhân sự đang hoạt động đã được gán vào
  nhóm (`employee_capability_groups`) **cộng với** các nhân sự đã có bản ghi
  assessment trong kỳ.
- Ô ma trận chưa có assessment có `level: null` và `assessmentId: null`; ô đã có
  assessment trả kèm `assessmentId` để phục vụ chỉnh sửa / chấm điểm nhanh.
- `averageLevel` của nhân sự chỉ tính trên các ô đã có dữ liệu (`level !== null`)
  và là `null` nếu kỳ đó nhân sự chưa được đánh giá skill nào trong group.
- `group.employeeCount` chỉ đếm số nhân sự phân biệt **đã có ít nhất 1 đánh giá**
  trong kỳ (không đếm nhân sự mới gán vào nhóm nhưng chưa có đánh giá).

```json
{
  "period": { "year": 2026, "quarter": "Q1" },
  "group": {
    "id": "group-data",
    "frameworkId": "framework-v1",
    "code": "DATA",
    "name": "Data Engineering",
    "description": "Core data pipeline and warehouse capabilities",
    "targetLevel": 3,
    "status": "ACTIVE",
    "displayOrder": 1,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "period": { "year": 2026, "quarter": "Q1" },
    "actualLevel": 2.5,
    "gap": -0.5,
    "employeeCount": 2,
    "lastAssessmentAt": "2026-03-20T08:30:00.000Z",
    "lastUpdatedAt": "2026-03-20T08:30:00.000Z",
    "lastUpdatedBy": "Demo PMO",
    "lastUpdatedByRole": "PMO",
    "activeSkillCount": 2,
    "inactiveSkillCount": 0
  },
  "levelDistribution": [
    { "level": 0, "count": 0 },
    { "level": 1, "count": 0 },
    { "level": 2, "count": 2 },
    { "level": 3, "count": 1 },
    { "level": 4, "count": 0 },
    { "level": 5, "count": 0 }
  ],
  "skills": [
    {
      "id": "skill-sql",
      "groupId": "group-data",
      "code": "SQL",
      "name": "SQL & Query Optimization",
      "description": null,
      "targetLevel": 3,
      "status": "ACTIVE",
      "displayOrder": 1,
      "createdAt": "2026-01-01T00:00:00.000Z",
      "updatedAt": "2026-01-01T00:00:00.000Z"
    },
    {
      "id": "skill-etl",
      "groupId": "group-data",
      "code": "ETL",
      "name": "ETL Pipelines",
      "description": null,
      "targetLevel": 3,
      "status": "ACTIVE",
      "displayOrder": 2,
      "createdAt": "2026-01-01T00:00:00.000Z",
      "updatedAt": "2026-01-01T00:00:00.000Z"
    }
  ],
  "employees": [
    {
      "employee": {
        "id": "EMP-001",
        "fullName": "Alex Nguyen",
        "jobTitle": "Senior Data Engineer"
      },
      "skills": [
        { "skillId": "skill-sql", "level": 3, "assessmentId": "assess-1" },
        { "skillId": "skill-etl", "level": 2, "assessmentId": "assess-2" }
      ],
      "averageLevel": 2.5
    },
    {
      "employee": {
        "id": "EMP-002",
        "fullName": "Minh Tran",
        "jobTitle": "Data Engineer"
      },
      "skills": [
        { "skillId": "skill-sql", "level": 2, "assessmentId": "assess-3" },
        { "skillId": "skill-etl", "level": null, "assessmentId": null }
      ],
      "averageLevel": 2
    },
    {
      "employee": {
        "id": "EMP-003",
        "fullName": "Demo PM",
        "jobTitle": "Project Manager"
      },
      "skills": [
        { "skillId": "skill-sql", "level": null, "assessmentId": null },
        { "skillId": "skill-etl", "level": null, "assessmentId": null }
      ],
      "averageLevel": null
    }
  ]
}
```

### `POST /api/skill-dashboard/groups`

Tạo group mới (`201`). Body:

```json
{
  "frameworkId": "framework-v1",
  "code": "DATA",
  "name": "Data Engineering",
  "description": null,
  "targetLevel": 3,
  "status": "ACTIVE",
  "displayOrder": 1
}
```

`targetLevel` có thể là `null`; nếu bỏ qua `status`, giá trị mặc định là
`ACTIVE`; nếu bỏ qua `displayOrder`, giá trị mặc định là `0`.

### `PATCH /api/skill-dashboard/groups/:groupId`

Cập nhật một hoặc nhiều trường `code`, `name`, `description`, `targetLevel`,
`status` và `displayOrder` (`200`). Body không được để trống. Không thể chỉnh
`frameworkId` qua endpoint này.

## Thành viên Nhóm năng lực (Group Memberships — Tuần 6)

### `GET /api/skill-dashboard/employees/group-memberships`

Trả về danh sách ánh xạ các Capability Group mà từng nhân sự đã được gán (`200`),
sắp xếp theo `employeeId`, sau đó `groupId`. Dùng cho bộ lọc tự động theo nhân sự
trong form đánh giá và hiển thị thành viên nhóm.

```json
[
  {
    "employeeId": "DEMO-ENG-01",
    "groupIds": ["DEMO-GRP-AI", "DEMO-GRP-ARCH", "DEMO-GRP-DATA", "DEMO-GRP-SWE"]
  },
  {
    "employeeId": "DEMO-PM",
    "groupIds": ["DEMO-GRP-DATA"]
  }
]
```

### `POST /api/skill-dashboard/groups/:groupId/members`

Gán một hoặc nhiều nhân sự vào Capability Group (`201`). Các bản ghi đã tồn tại
được bỏ qua an toàn (`skipDuplicates`). Trả `404 NOT_FOUND` nếu `groupId` hoặc
bất kỳ `employeeId` nào không tồn tại.

Body:

```json
{
  "employeeIds": ["DEMO-ENG-01", "DEMO-PM"]
}
```

Phản hồi (`201`) trả về `groupId` và danh sách thành viên hiện tại của nhóm (sắp
xếp theo `fullName` tăng dần):

```json
{
  "groupId": "DEMO-GRP-DATA",
  "members": [
    { "id": "DEMO-ENG-01", "fullName": "Alex Nguyen", "jobTitle": "Senior Data Engineer" },
    { "id": "DEMO-PM", "fullName": "Demo PM", "jobTitle": "Project Manager" }
  ]
}
```

### `DELETE /api/skill-dashboard/groups/:groupId/members/:employeeId`

Gỡ liên kết phân nhóm của một nhân sự khỏi Capability Group (`200`). Thao tác này
chỉ xóa bản ghi trong `employee_capability_groups` và **không** xóa dữ liệu lịch
sử `SkillAssessment`. Trả `404 NOT_FOUND` nếu group không tồn tại hoặc nhân sự
chưa thuộc nhóm đó.

```json
{
  "removed": true,
  "groupId": "DEMO-GRP-DATA",
  "employeeId": "DEMO-PM"
}
```

## Skill

### `GET /api/skill-dashboard/skills/:skillId?year=2026&quarter=Q1`

Trả về `SkillDetailResponse`, gồm metadata của skill, thông tin group cha, số
liệu tổng hợp theo kỳ, phân bố level (`0..5`), danh sách nhân sự được đánh giá
trong kỳ kèm ghi chú, và lịch sử tổng hợp qua các quý (`quarterlyHistory`).
Assessment lịch sử vẫn đọc được bình thường ngay cả khi skill đã chuyển sang
trạng thái `INACTIVE`.

```json
{
  "period": { "year": 2026, "quarter": "Q1" },
  "skill": {
    "id": "skill-sql",
    "groupId": "group-data",
    "code": "SQL",
    "name": "SQL & Query Optimization",
    "description": "Relational modeling and query performance tuning",
    "targetLevel": 3,
    "status": "ACTIVE",
    "displayOrder": 1,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z"
  },
  "group": {
    "id": "group-data",
    "code": "DATA",
    "name": "Data Engineering"
  },
  "metrics": {
    "targetLevel": 3,
    "actualLevel": 2.5,
    "gap": -0.5,
    "employeeCount": 2,
    "lastAssessmentAt": "2026-03-20T08:30:00.000Z"
  },
  "levelDistribution": [
    { "level": 0, "count": 0 },
    { "level": 1, "count": 0 },
    { "level": 2, "count": 1 },
    { "level": 3, "count": 1 },
    { "level": 4, "count": 0 },
    { "level": 5, "count": 0 }
  ],
  "assessments": [
    {
      "id": "assess-1",
      "employeeId": "EMP-001",
      "skillId": "skill-sql",
      "year": 2026,
      "quarter": "Q1",
      "level": 3,
      "note": "Led database indexing optimization for core analytics.",
      "assessedBy": "DEMO-ADMIN",
      "assessedAt": "2026-03-20T08:30:00.000Z",
      "createdAt": "2026-03-20T08:30:00.000Z",
      "updatedAt": "2026-03-20T08:30:00.000Z",
      "employee": {
        "id": "EMP-001",
        "fullName": "Alex Nguyen",
        "jobTitle": "Senior Data Engineer"
      }
    }
  ],
  "quarterlyHistory": [
    {
      "period": { "year": 2026, "quarter": "Q1" },
      "targetLevel": 3,
      "actualLevel": 2.5,
      "gap": -0.5,
      "employeeCount": 2,
      "isLocked": false
    },
    {
      "period": { "year": 2025, "quarter": "Q4" },
      "targetLevel": 3,
      "actualLevel": 2.2,
      "gap": -0.8,
      "employeeCount": 2,
      "isLocked": true
    }
  ]
}
```

`quarterlyHistory` được sắp xếp theo thời gian **mới nhất lên đầu** (`year` giảm
dần, `quarter` giảm dần) và mỗi phần tử có thêm trường `isLocked` phản ánh trạng
thái khóa của kỳ đó.

### `POST /api/skill-dashboard/skills`

Tạo skill mới (`201`). Body:

```json
{
  "groupId": "group-data",
  "code": "SQL",
  "name": "SQL",
  "description": null,
  "targetLevel": 3,
  "status": "ACTIVE",
  "displayOrder": 1
}
```

`targetLevel` có thể là `null`; nếu bỏ qua `status`, giá trị mặc định là
`ACTIVE`; nếu bỏ qua `displayOrder`, giá trị mặc định là `0`. Mã skill là duy
nhất trong framework. Phản hồi JSON của `POST /skills` và `PATCH /skills/:skillId`
trả đầy đủ đối tượng `Skill` kèm `frameworkId`.

### `PATCH /api/skill-dashboard/skills/:skillId`

Cập nhật một hoặc nhiều trường `code`, `name`, `description`, `targetLevel`,
`status` và `displayOrder` (`200`). Body không được để trống. Không thể chỉnh
`groupId` qua endpoint này. Skill đã có lịch sử assessment phải được chuyển sang
không hoạt động thay vì xóa cứng.

## Assessment

### `GET /api/skill-dashboard/assessments?year=2026&quarter=Q1&employeeId=employee-1`

Trả về `SkillAssessment[]` chỉ thuộc năm và quý được chọn. Phản hồi không gộp dữ
liệu giữa các kỳ. `employeeId` là bộ lọc tùy chọn để chỉ trả về assessments của
một nhân viên trong kỳ đó.

### `POST /api/skill-dashboard/assessments`

Tạo assessment mới (`201`). Body:

```json
{
  "employeeId": "employee-1",
  "groupId": "group-data",
  "skillId": "skill-sql",
  "year": 2026,
  "quarter": "Q1",
  "level": 3,
  "note": null
}
```

Máy chủ xác thực nhân sự, group và skill còn hoạt động, quan hệ group-skill,
trạng thái khóa kỳ và ràng buộc duy nhất
`(employeeId, skillId, year, quarter)`. `assessedBy` lấy từ người dùng đã đăng
nhập; `assessedAt` do máy chủ gán.

### `PATCH /api/skill-dashboard/assessments/:assessmentId`

Cập nhật assessment hiện có (`200`). Body có một hoặc cả hai trường:

```json
{ "level": 4, "note": "Demonstrated strong ownership in the current project." }
```

Body rỗng không hợp lệ. Không thể thay đổi năm và quý của assessment. Nếu kỳ đã
khóa, cập nhật trả `409 CONFLICT`.

## Khóa kỳ đánh giá

### `GET /api/skill-dashboard/periods/:year/:quarter`

Kiểm tra và trả về trạng thái khóa hiện tại của kỳ `(year, quarter)`. Nếu kỳ
chưa từng bị khóa, trả về `isLocked: false`, `lockedAt: null`, `lockedBy: null`.

### `POST /api/skill-dashboard/periods/:year/:quarter/lock`

Khóa kỳ và trả về `PeriodLock`:

```json
{
  "year": 2026,
  "quarter": "Q1",
  "isLocked": true,
  "lockedAt": "2026-04-01T00:00:00.000Z",
  "lockedBy": "employee-admin"
}
```

### `POST /api/skill-dashboard/periods/:year/:quarter/unlock`

Mở khóa kỳ và trả về cùng cấu trúc với `isLocked: false`, `lockedAt: null` và
`lockedBy: null`. Chỉ `Admin` được phép gọi endpoint này; `PMO` nhận `403 FORBIDDEN`.

### `POST /api/skill-dashboard/periods/:year/:quarter/unlock-request`

Chỉ cho phép `PMO` gửi yêu cầu mở khóa khi kỳ đang bị khóa (`Admin` gọi endpoint
này nhận `403 FORBIDDEN`). API tạo notification trong inbox của các `Admin` đang
hoạt động và trả `202 ACCEPTED` với body:

```json
{ "requested": true }
```

Nếu kỳ không còn khóa hoặc không có `Admin` đang hoạt động để nhận yêu cầu, API
trả `409 CONFLICT`.

Kỳ đã khóa vẫn đọc được. Tạo hoặc cập nhật assessment trong kỳ đó trả về
`409 CONFLICT`.

## Lịch sử thay đổi (Audit History)

### `GET /api/skill-dashboard/audit-logs`

Trả về danh sách lịch sử thay đổi (`SkillAuditLogEntry[]`), sắp xếp theo thời
gian `changedAt` giảm dần (mới nhất lên đầu) để phục vụ tra cứu lịch sử cấu hình
(`SD-12`, `SD-27`) và lịch sử đánh giá (`SD-15`).

- **Query parameters (tùy chọn)**:
  - `entityType`: `'FRAMEWORK' | 'GROUP' | 'SKILL' | 'ASSESSMENT' | 'PERIOD_LOCK'`
  - `entityId`: lọc theo ID của đối tượng cụ thể.
  - `year`, `quarter`: lọc các thay đổi gắn với một kỳ đánh giá cụ thể.
  - `limit`: số bản ghi tối đa trả về (mặc định `50`, tối đa `200`).

```json
[
  {
    "id": "audit-1",
    "entityType": "GROUP",
    "entityId": "group-data",
    "action": "UPDATE",
    "year": null,
    "quarter": null,
    "beforeData": { "targetLevel": 2, "status": "ACTIVE" },
    "afterData": { "targetLevel": 3, "status": "ACTIVE" },
    "changedBy": "DEMO-ADMIN",
    "changedAt": "2026-03-15T10:00:00.000Z"
  }
]
```

## Nguồn kiểu dữ liệu và validation

- Schema xác thực request backend: `api/src/schemas/skillDashboard.ts`. Giá trị
  `year` trong query được chuyển đổi từ chuỗi URL; giá trị body không tự chuyển
  đổi kiểu.
- Lỗi validation của request tuân theo `api/src/middleware/validate.ts`.
- Kiểu request/response frontend: `web/src/types/skillDashboard.ts`.
- Phần dưới đây đặc tả chi tiết thiết kế mô hình dữ liệu cơ sở dữ liệu và kế
  hoạch migration (SD-04) làm cơ sở triển khai Prisma schema và migration trong
  SD-05.

---

## Thiết kế dữ liệu và kế hoạch migration (SD-04)

### 1. Tổng quan mô hình dữ liệu và sơ đồ quan hệ (ERD)

Toàn bộ các bảng của Skill Dashboard được đặt trong PostgreSQL schema `lumina`
(`@@schema("lumina")`) để đồng bộ với các thực thể cốt lõi của ứng dụng Lumina
PMO và liên kết khóa ngoại trực tiếp tới bảng `Employee` (`id: VARCHAR(20)`).

Mô hình dữ liệu gồm **7 bảng** và **2 kiểu liệt kê (Enum)**:

- **4 thực thể cốt lõi theo SRS Mục 11**:
  1. `CapabilityFramework` (`lumina.capability_frameworks`)
  2. `CapabilityGroup` (`lumina.capability_groups`)
  3. `Skill` (`lumina.skills`)
  4. `SkillAssessment` (`lumina.skill_assessments`)
- **3 thực thể bổ sung (SD-04 & Tuần 6 Mục 2.2)**:
  5. `SkillPeriodLock` (`lumina.skill_period_locks`) — Quản lý trạng thái khóa
     hoặc mở khóa kỳ đánh giá theo cặp `(year, quarter)`.
  6. `SkillAuditLog` (`lumina.skill_audit_logs`) — Lưu vết lịch sử thay đổi
     (audit history) cho cả `CapabilityFramework`, `CapabilityGroup`, `Skill`,
     `SkillAssessment` và `SkillPeriodLock`.
  7. `EmployeeCapabilityGroup` (`lumina.employee_capability_groups`) — Bảng nối
     nhiều–nhiều phân công nhân sự vào các Capability Group để hiển thị đủ thành
     viên trong ma trận (kể cả chưa được đánh giá) và lọc tự động ở form đánh giá.

```mermaid
erDiagram
    CapabilityFramework ||--o{ CapabilityGroup : "contains"
    CapabilityFramework ||--o{ Skill : "scopes unique code"
    CapabilityGroup ||--o{ Skill : "contains"
    CapabilityGroup ||--o{ EmployeeCapabilityGroup : "has members"
    Employee ||--o{ EmployeeCapabilityGroup : "belongs to (employeeId)"
    Employee ||--o{ EmployeeCapabilityGroup : "assigns (assignedBy)"
    Skill ||--o{ SkillAssessment : "assessed in"
    Employee ||--o{ SkillAssessment : "is assessed (employeeId)"
    Employee ||--o{ SkillAssessment : "assesses (assessedBy)"
    Employee ||--o{ SkillPeriodLock : "locks period (lockedBy)"
    Employee ||--o{ SkillAuditLog : "performs change (changedBy)"

    CapabilityFramework {
        varchar(36) id PK
        varchar(50) code UK
        varchar(150) name
        text description
        varchar(30) version
        SkillDashboardStatus status
        timestamptz created_at
        timestamptz updated_at
    }

    CapabilityGroup {
        varchar(36) id PK
        varchar(36) framework_id FK
        varchar(50) code
        varchar(150) name
        text description
        int target_level "NULL or 0..5"
        SkillDashboardStatus status
        int display_order
        timestamptz created_at
        timestamptz updated_at
    }

    Skill {
        varchar(36) id PK
        varchar(36) framework_id FK
        varchar(36) group_id FK
        varchar(50) code
        varchar(150) name
        text description
        int target_level "NULL or 0..5"
        SkillDashboardStatus status
        int display_order
        timestamptz created_at
        timestamptz updated_at
    }

    SkillAssessment {
        varchar(36) id PK
        varchar(20) employee_id FK
        varchar(36) skill_id FK
        int year
        SkillQuarter quarter
        int level "0..5"
        int target_level_snapshot "NULL or 0..5"
        varchar(2000) note
        varchar(20) assessed_by FK
        timestamptz assessed_at
        timestamptz created_at
        timestamptz updated_at
    }

    SkillPeriodLock {
        varchar(36) id PK
        int year
        SkillQuarter quarter
        boolean is_locked
        timestamptz locked_at
        varchar(20) locked_by FK
        timestamptz created_at
        timestamptz updated_at
    }

    SkillAuditLog {
        varchar(36) id PK
        varchar(40) entity_type
        varchar(36) entity_id
        varchar(30) action
        int year "Nullable period context"
        SkillQuarter quarter "Nullable period context"
        jsonb before_data
        jsonb after_data
        varchar(20) changed_by FK
        timestamptz changed_at
    }

    EmployeeCapabilityGroup {
        varchar(36) id PK
        varchar(20) employee_id FK
        varchar(36) group_id FK
        varchar(20) assigned_by FK
        timestamptz assigned_at
    }
```

---

### 2. Định nghĩa Enum và cấu trúc chi tiết các bảng

#### 2.1. Các kiểu Enum trong schema `lumina`

| Tên Enum | Giá trị cho phép | Mục đích sử dụng |
|---|---|---|
| `SkillDashboardStatus` | `ACTIVE`, `INACTIVE` | Trạng thái hoạt động của Framework, Capability Group và Skill. |
| `SkillQuarter` | `Q1`, `Q2`, `Q3`, `Q4` | Quý đánh giá năng lực trong năm. |

#### 2.2. Bảng `lumina.capability_frameworks` (`CapabilityFramework`)

Lưu thông tin khung năng lực thống nhất của hệ thống. Chỉ framework có trạng
thái `ACTIVE` mới được phép dùng để tạo đánh giá mới.

| Cột DB (`snake_case`) | Trường Prisma (`camelCase`) | Kiểu dữ liệu | Nullable | Mặc định | Mô tả & Ràng buộc |
|---|---|---|---:|---|---|
| `id` | `id` | `VARCHAR(36)` | Không | `uuid()` | Khóa chính (PK). |
| `code` | `code` | `VARCHAR(50)` | Không | — | Mã định danh duy nhất của framework (UK, viết hoa, đã trim). |
| `name` | `name` | `VARCHAR(150)` | Không | — | Tên hiển thị của framework. |
| `description` | `description` | `TEXT` | Có | `NULL` | Mô tả chi tiết về khung năng lực. |
| `version` | `version` | `VARCHAR(30)` | Có | `NULL` | Phiên bản framework (ví dụ: `"1.0"`). |
| `status` | `status` | `SkillDashboardStatus` | Không | `'ACTIVE'` | `ACTIVE` hoặc `INACTIVE`. |
| `created_at` | `createdAt` | `TIMESTAMPTZ` | Không | `now()` | Thời điểm tạo bản ghi. |
| `updated_at` | `updatedAt` | `TIMESTAMPTZ` | Không | `@updatedAt` | Thời điểm cập nhật gần nhất. |

#### 2.3. Bảng `lumina.capability_groups` (`CapabilityGroup`)

Lưu các nhóm năng lực thuộc một `CapabilityFramework` (ví dụ: `Data Engineering`,
`Software Engineering`, `Solution Architecture`).

| Cột DB (`snake_case`) | Trường Prisma (`camelCase`) | Kiểu dữ liệu | Nullable | Mặc định | Mô tả & Ràng buộc |
|---|---|---|---:|---|---|
| `id` | `id` | `VARCHAR(36)` | Không | `uuid()` | Khóa chính (PK). |
| `framework_id` | `frameworkId` | `VARCHAR(36)` | Không | — | FK tham chiếu `capability_frameworks(id)` (`ON DELETE RESTRICT`). |
| `code` | `code` | `VARCHAR(50)` | Không | — | Mã nhóm năng lực, duy nhất trong phạm vi `framework_id`. |
| `name` | `name` | `VARCHAR(150)` | Không | — | Tên nhóm năng lực. |
| `description` | `description` | `TEXT` | Có | `NULL` | Mô tả nhóm năng lực. |
| `target_level` | `targetLevel` | `INTEGER` | Có | `NULL` | Điểm kỳ vọng của nhóm (`0..5`). Nếu `NULL`, dùng trung bình `targetLevel` của các skill `ACTIVE` trong nhóm. |
| `status` | `status` | `SkillDashboardStatus` | Không | `'ACTIVE'` | `ACTIVE` hoặc `INACTIVE` (không xóa cứng nếu đã có skill/assessment). |
| `display_order` | `displayOrder` | `INTEGER` | Không | `0` | Thứ tự hiển thị trên bảng tổng hợp và biểu đồ Radar (`>= 0`). |
| `created_at` | `createdAt` | `TIMESTAMPTZ` | Không | `now()` | Thời điểm tạo bản ghi. |
| `updated_at` | `updatedAt` | `TIMESTAMPTZ` | Không | `@updatedAt` | Thời điểm cập nhật gần nhất. |

#### 2.4. Bảng `lumina.skills` (`Skill`)

Lưu danh mục kỹ năng cụ thể thuộc một `CapabilityGroup`. Để đảm bảo quy tắc SRS
Mục 7.3 (*"Mã skill là duy nhất trong framework"*) ngay ở tầng cơ sở dữ liệu,
bảng lưu đồng thời `framework_id` (đồng bộ với `group.frameworkId`) và đặt ràng
buộc duy nhất trên `(framework_id, code)`.

| Cột DB (`snake_case`) | Trường Prisma (`camelCase`) | Kiểu dữ liệu | Nullable | Mặc định | Mô tả & Ràng buộc |
|---|---|---|---:|---|---|
| `id` | `id` | `VARCHAR(36)` | Không | `uuid()` | Khóa chính (PK). |
| `framework_id` | `frameworkId` | `VARCHAR(36)` | Không | — | FK tham chiếu `capability_frameworks(id)` (`ON DELETE RESTRICT`). |
| `group_id` | `groupId` | `VARCHAR(36)` | Không | — | FK tham chiếu `capability_groups(id)` (`ON DELETE RESTRICT`). |
| `code` | `code` | `VARCHAR(50)` | Không | — | Mã skill, duy nhất trong toàn bộ framework `(framework_id, code)`. |
| `name` | `name` | `VARCHAR(150)` | Không | — | Tên hiển thị của skill. |
| `description` | `description` | `TEXT` | Có | `NULL` | Mô tả tiêu chí đánh giá của skill. |
| `target_level` | `targetLevel` | `INTEGER` | Có | `NULL` | Điểm kỳ vọng riêng của skill (`0..5` hoặc `NULL`). |
| `status` | `status` | `SkillDashboardStatus` | Không | `'ACTIVE'` | Skill đã có assessment chỉ được chuyển sang `INACTIVE`, cấm xóa cứng. |
| `display_order` | `displayOrder` | `INTEGER` | Không | `0` | Thứ tự hiển thị cột skill trên ma trận nhân sự–skill (`>= 0`). |
| `created_at` | `createdAt` | `TIMESTAMPTZ` | Không | `now()` | Thời điểm tạo bản ghi. |
| `updated_at` | `updatedAt` | `TIMESTAMPTZ` | Không | `@updatedAt` | Thời điểm cập nhật gần nhất. |

#### 2.5. Bảng `lumina.skill_assessments` (`SkillAssessment`)

Lưu kết quả đánh giá năng lực của từng nhân sự đối với từng skill trong một kỳ
cụ thể `(year, quarter)`. Mỗi quý là một snapshot nghiệp vụ độc lập.

| Cột DB (`snake_case`) | Trường Prisma (`camelCase`) | Kiểu dữ liệu | Nullable | Mặc định | Mô tả & Ràng buộc |
|---|---|---|---:|---|---|
| `id` | `id` | `VARCHAR(36)` | Không | `uuid()` | Khóa chính (PK). |
| `employee_id` | `employeeId` | `VARCHAR(20)` | Không | — | FK tham chiếu `lumina."Employee"(id)` (`ON DELETE RESTRICT`). |
| `skill_id` | `skillId` | `VARCHAR(36)` | Không | — | FK tham chiếu `skills(id)` (`ON DELETE RESTRICT`). |
| `year` | `year` | `INTEGER` | Không | — | Năm đánh giá (`2000..2100`). |
| `quarter` | `quarter` | `SkillQuarter` | Không | — | Quý đánh giá (`Q1`, `Q2`, `Q3`, `Q4`). |
| `level` | `level` | `INTEGER` | Không | — | Điểm thực tế đạt được (số nguyên `0..5`). |
| `target_level_snapshot` | `targetLevelSnapshot` | `INTEGER` | Có | `NULL` | Lưu snapshot `targetLevel` của skill tại thời điểm đánh giá (`0..5` hoặc `NULL`) để bảo toàn lịch sử khi cấu hình target tương lai thay đổi. |
| `note` | `note` | `VARCHAR(2000)` | Có | `NULL` | Ghi chú đánh giá (tối đa 2.000 ký tự). |
| `assessed_by` | `assessedBy` | `VARCHAR(20)` | Không | — | FK tham chiếu `lumina."Employee"(id)` của Admin/PMO thực hiện đánh giá. |
| `assessed_at` | `assessedAt` | `TIMESTAMPTZ` | Không | `now()` | Thời điểm ghi nhận/cập nhật đánh giá. |
| `created_at` | `createdAt` | `TIMESTAMPTZ` | Không | `now()` | Thời điểm tạo bản ghi lần đầu. |
| `updated_at` | `updatedAt` | `TIMESTAMPTZ` | Không | `@updatedAt` | Thời điểm chỉnh sửa gần nhất. |

#### 2.6. Bảng `lumina.skill_period_locks` (`SkillPeriodLock`) — Bổ sung cho Khóa kỳ đánh giá

Lưu trạng thái khóa dữ liệu theo từng cặp `(year, quarter)`. Nếu một kỳ chưa có
dòng nào trong bảng này, trạng thái mặc định của kỳ đó là `isLocked = false`
(`lockedAt = null`, `lockedBy = null`).

| Cột DB (`snake_case`) | Trường Prisma (`camelCase`) | Kiểu dữ liệu | Nullable | Mặc định | Mô tả & Ràng buộc |
|---|---|---|---:|---|---|
| `id` | `id` | `VARCHAR(36)` | Không | `uuid()` | Khóa chính (PK). |
| `year` | `year` | `INTEGER` | Không | — | Năm của kỳ đánh giá (`2000..2100`). |
| `quarter` | `quarter` | `SkillQuarter` | Không | — | Quý của kỳ đánh giá (`Q1`, `Q2`, `Q3`, `Q4`). |
| `is_locked` | `isLocked` | `BOOLEAN` | Không | `false` | `true` khi kỳ bị khóa (chặn tạo/sửa assessment, vẫn cho đọc). |
| `locked_at` | `lockedAt` | `TIMESTAMPTZ` | Có | `NULL` | Thời điểm khóa kỳ (reset về `NULL` khi mở khóa). |
| `locked_by` | `lockedBy` | `VARCHAR(20)` | Có | `NULL` | FK tham chiếu `lumina."Employee"(id)` của người khóa kỳ (`ON DELETE SET NULL`). |
| `created_at` | `createdAt` | `TIMESTAMPTZ` | Không | `now()` | Thời điểm tạo bản ghi. |
| `updated_at` | `updatedAt` | `TIMESTAMPTZ` | Không | `@updatedAt` | Thời điểm cập nhật trạng thái khóa gần nhất. |

#### 2.7. Bảng `lumina.skill_audit_logs` (`SkillAuditLog`) — Bổ sung cho Lịch sử thay đổi (Audit History)

Lưu lịch sử thay đổi cho cả cấu hình (`FRAMEWORK`, `GROUP`, `SKILL`), kết quả
đánh giá (`ASSESSMENT`) và thao tác khóa/mở khóa kỳ (`PERIOD_LOCK`) để phục vụ
truy vết ở SD-12, SD-15 và hiển thị trên UI ở SD-27.

| Cột DB (`snake_case`) | Trường Prisma (`camelCase`) | Kiểu dữ liệu | Nullable | Mặc định | Mô tả & Ràng buộc |
|---|---|---|---:|---|---|
| `id` | `id` | `VARCHAR(36)` | Không | `uuid()` | Khóa chính (PK). |
| `entity_type` | `entityType` | `VARCHAR(40)` | Không | — | Loại bản ghi: `'FRAMEWORK'`, `'GROUP'`, `'SKILL'`, `'ASSESSMENT'`, `'PERIOD_LOCK'`. |
| `entity_id` | `entityId` | `VARCHAR(36)` | Không | — | ID của bản ghi được tác động. |
| `action` | `action` | `VARCHAR(30)` | Không | — | Hành động: `'CREATE'`, `'UPDATE'`, `'DEACTIVATE'`, `'ACTIVATE'`, `'LOCK'`, `'UNLOCK'`. |
| `year` | `year` | `INTEGER` | Có | `NULL` | Năm của kỳ liên quan (dùng khi log thuộc `ASSESSMENT` hoặc `PERIOD_LOCK`). |
| `quarter` | `quarter` | `SkillQuarter` | Có | `NULL` | Quý của kỳ liên quan (`Q1..Q4` hoặc `NULL`). |
| `before_data` | `beforeData` | `JSONB` | Có | `NULL` | Trạng thái JSON của bản ghi trước khi thay đổi (`NULL` khi `CREATE`). |
| `after_data` | `afterData` | `JSONB` | Có | `NULL` | Trạng thái JSON của bản ghi sau khi thay đổi. |
| `changed_by` | `changedBy` | `VARCHAR(20)` | Không | — | FK tham chiếu `lumina."Employee"(id)` của người thực hiện thao tác. |
| `changed_at` | `changedAt` | `TIMESTAMPTZ` | Không | `now()` | Thời điểm thực hiện thay đổi. |

#### 2.8. Bảng `lumina.employee_capability_groups` (`EmployeeCapabilityGroup`) — Bổ sung Tuần 6

Lưu quan hệ nhiều–nhiều giữa nhân sự (`Employee`) và nhóm năng lực
(`CapabilityGroup`) để tách bạch việc phân nhóm nhân sự với việc chấm điểm từng
skill.

| Cột DB (`snake_case`) | Trường Prisma (`camelCase`) | Kiểu dữ liệu | Nullable | Mặc định | Mô tả & Ràng buộc |
|---|---|---|---:|---|---|
| `id` | `id` | `VARCHAR(36)` | Không | `uuid()` | Khóa chính (PK). |
| `employee_id` | `employeeId` | `VARCHAR(20)` | Không | — | FK tham chiếu `lumina."Employee"(id)` (`ON DELETE CASCADE`, `ON UPDATE CASCADE`). |
| `group_id` | `groupId` | `VARCHAR(36)` | Không | — | FK tham chiếu `capability_groups(id)` (`ON DELETE CASCADE`, `ON UPDATE CASCADE`). |
| `assigned_by` | `assignedBy` | `VARCHAR(20)` | Có | `NULL` | FK tham chiếu `lumina."Employee"(id)` của người gán nhóm (`ON DELETE SET NULL`, `ON UPDATE CASCADE`). |
| `assigned_at` | `assignedAt` | `TIMESTAMPTZ` | Không | `now()` | Thời điểm gán nhân sự vào nhóm. |

---

### 3. Danh mục Ràng buộc (Constraints) và Chỉ mục (Indexes)

#### 3.1. Ràng buộc duy nhất (Unique Constraints)

| Bảng | Cột áp dụng | Tên Constraint / Index | Mục đích nghiệp vụ |
|---|---|---|---|
| `capability_frameworks` | `(code)` | `capability_frameworks_code_key` | Không cho phép hai framework trùng mã `code`. |
| `capability_groups` | `(framework_id, code)` | `capability_groups_framework_id_code_key` | Mã capability group là duy nhất trong cùng một framework. |
| `skills` | `(framework_id, code)` | `skills_framework_id_code_key` | Đảm bảo mã skill là duy nhất trong toàn bộ framework (SRS Mục 7.3). |
| `skills` | `(group_id, code)` | `skills_group_id_code_key` | Đảm bảo mã skill không trùng trong cùng một capability group. |
| `skill_assessments` | `(employee_id, skill_id, year, quarter)` | `skill_assessments_employee_id_skill_id_year_quarter_key` | Chặn tạo trùng đánh giá của cùng một nhân sự cho cùng một skill trong cùng năm và quý (SRS Mục 8.4 & 11.6). |
| `skill_period_locks` | `(year, quarter)` | `skill_period_locks_year_quarter_key` | Mỗi kỳ `(year, quarter)` chỉ có tối đa một bản ghi trạng thái khóa. |
| `employee_capability_groups` | `(employee_id, group_id)` | `employee_capability_groups_employee_id_group_id_key` | Mỗi nhân sự chỉ xuất hiện tối đa một lần trong cùng một capability group. |

#### 3.2. Ràng buộc toàn vẹn miền giá trị (PostgreSQL CHECK Constraints)

Do Prisma schema chưa hỗ trợ cú pháp khai báo `CHECK` trực tiếp, file SQL
migration trong SD-05 bắt buộc bổ sung các câu lệnh `ALTER TABLE ... ADD CONSTRAINT`
sau đây:

| Bảng | Tên CHECK Constraint | Biểu thức điều kiện SQL |
|---|---|---|
| `skill_assessments` | `skill_assessments_level_check` | `CHECK ("level" >= 0 AND "level" <= 5)` |
| `skill_assessments` | `skill_assessments_target_snapshot_check` | `CHECK ("target_level_snapshot" IS NULL OR ("target_level_snapshot" >= 0 AND "target_level_snapshot" <= 5))` |
| `skill_assessments` | `skill_assessments_year_check` | `CHECK ("year" >= 2000 AND "year" <= 2100)` |
| `capability_groups` | `capability_groups_target_level_check` | `CHECK ("target_level" IS NULL OR ("target_level" >= 0 AND "target_level" <= 5))` |
| `capability_groups` | `capability_groups_display_order_check` | `CHECK ("display_order" >= 0)` |
| `skills` | `skills_target_level_check` | `CHECK ("target_level" IS NULL OR ("target_level" >= 0 AND "target_level" <= 5))` |
| `skills` | `skills_display_order_check` | `CHECK ("display_order" >= 0)` |
| `skill_period_locks` | `skill_period_locks_year_check` | `CHECK ("year" >= 2000 AND "year" <= 2100)` |

#### 3.3. Danh mục Chỉ mục (Database Indexes theo SRS Mục 11.7)

| Bảng | Tổ hợp cột đánh Index | Mục đích tối ưu truy vấn |
|---|---|---|
| `skill_assessments` | `(year, quarter)` | Lọc nhanh toàn bộ dữ liệu đánh giá của kỳ đang chọn trên Dashboard (`GET /api/skill-dashboard`). |
| `skill_assessments` | `(skill_id, year, quarter)` | Truy vấn nhanh điểm trung bình, phân bố level và danh sách nhân sự của một skill theo kỳ (`GET /api/skill-dashboard/skills/:skillId`). |
| `skill_assessments` | `(employee_id, year, quarter)` | Tổng hợp nhanh hàng dữ liệu của từng nhân sự trên ma trận `Employee × Skill` (`GET /api/skill-dashboard/groups/:groupId`). |
| `skills` | `(group_id, status, display_order)` | Lấy danh sách skill đang `ACTIVE` thuộc một capability group theo đúng thứ tự cột hiển thị. |
| `skills` | `(framework_id, status)` | Kiểm tra và lọc nhanh tất cả skill hoạt động trong framework. |
| `capability_groups` | `(framework_id, status, display_order)` | Lấy danh sách capability group theo đúng thứ tự `displayOrder` trên bảng tổng hợp và biểu đồ Radar. |
| `skill_audit_logs` | `(entity_type, entity_id, changed_at DESC)` | Truy xuất nhanh lịch sử thay đổi của một framework, group, skill hoặc assessment cụ thể. |
| `employee_capability_groups` | `(group_id)` | Lấy danh sách nhân sự thuộc một capability group khi dựng ma trận `Employee × Skill`. |
| `employee_capability_groups` | `(employee_id)` | Lấy danh sách capability group mà một nhân sự thuộc về (phục vụ lọc tự động ở form đánh giá). |

---

### 4. Chốt các quyết định thiết kế nghiệp vụ (Mục 9 Backlog)

1. **Cách bảo toàn `Target` lịch sử giữa các quý**:
   - Cấu hình `targetLevel` hiện hành được lưu trên `CapabilityGroup` và `Skill`.
   - Khi tạo mới hoặc cập nhật một `SkillAssessment`, hệ thống đồng thời ghi
     nhận `target_level_snapshot` bằng `skill.targetLevel` (hoặc
     `group.targetLevel`) tại thời điểm đó. Đồng thời mọi lần thay đổi
     `targetLevel` của Group/Skill đều được lưu vào `skill_audit_logs` với đầy
     đủ `before_data` và `after_data`.
2. **Bảo vệ dữ liệu lịch sử khi ngừng sử dụng Group/Skill (Soft-Deactivate)**:
   - Tất cả khóa ngoại từ `skill_assessments -> skills -> capability_groups -> capability_frameworks`
     đều sử dụng `ON DELETE RESTRICT`.
   - Hệ thống không cung cấp API xóa cứng (`DELETE`) cho Framework, Group, Skill
     hay Assessment; khi một skill hoặc group không còn dùng cho các kỳ tiếp
     theo, Admin/PMO chuyển `status` sang `INACTIVE`. Các bản ghi
     `SkillAssessment` của các quý trước vẫn giữ nguyên liên kết và đọc được bình
     thường. (Endpoint `DELETE /groups/:groupId/members/:employeeId` chỉ gỡ liên
     kết phân nhóm trong `employee_capability_groups`, không ảnh hưởng dữ liệu
     assessment lịch sử.)
3. **Quyền chi tiết của Admin và PMO**:
   - Cả `Admin` và `PMO` được cấp quyền `read` và `write` trên resource
     `skill-dashboard` (SRS Mục 9.3 & 10). Cả hai vai trò có thể khóa kỳ;
     chỉ `Admin` có thể mở khóa. PMO có thể gửi yêu cầu mở khóa qua
     `/unlock-request`, tạo notification cho Admin đang hoạt động. Mỗi thay đổi
     khóa/mở khóa ghi lại người thực hiện vào cả `skill_period_locks` lẫn
     `skill_audit_logs`.
4. **Giới hạn ký tự ghi chú**:
   - Trường `note` trong `skill_assessments` có kiểu `VARCHAR(2000)`, khớp 1:1
     với quy tắc `z.string().max(2000)` trong `api/src/schemas/skillDashboard.ts`.

---

### 5. Kế hoạch Migration và Rollback (Bàn giao cho SD-05)

#### 5.1. Đánh giá tác động (Impact Assessment)

- **Tính chất thay đổi**: **Additive-only** (chỉ bổ sung 2 enum và 6 bảng mới
  vào schema `lumina`, cùng các trường relation ảo ở tầng Prisma trên model
  `Employee`).
- **Tác động tới dữ liệu hiện có**: **Không làm thay đổi hay gián đoạn** bất kỳ
  bảng hay cột hiện có nào của hệ thống Lumina (`Employee`, `Project`,
  `Allocation`, `WebPermission`, ...).

#### 5.2. Các bước thực thi Migration trong SD-05

1. Cập nhật `api/prisma/schema.prisma`:
   - Khai báo `enum SkillDashboardStatus` và `enum SkillQuarter` với
     `@@schema("lumina")`.
   - Khai báo 6 model: `CapabilityFramework`, `CapabilityGroup`, `Skill`,
     `SkillAssessment`, `SkillPeriodLock`, `SkillAuditLog` với `@@map(...)` về
     tên bảng `snake_case` và `@@schema("lumina")`.
   - Thêm các relation tham chiếu ngược trên model `Employee`.
2. Tạo file SQL migration trong `api/prisma/migrations/<timestamp>_add_skill_dashboard_tables/migration.sql`
   và bổ sung đầy đủ 8 câu lệnh `ALTER TABLE ... ADD CONSTRAINT ... CHECK (...)`
   tại Mục 3.2.
3. Chạy lệnh áp dụng migration được bảo vệ của dự án:
   ```bash
   npm run db:migrate
   npx --prefix api prisma generate
   npm --prefix api run build
   ```
4. Kiểm chứng sau migration:
   - Xác nhận 6 bảng mới xuất hiện trong schema `lumina`.
   - Xác nhận các ràng buộc `UNIQUE` và `CHECK (level >= 0 AND level <= 5)` hoạt
     động đúng khi chèn dữ liệu thử nghiệm.

#### 5.3. Kế hoạch Rollback an toàn

Trong trường hợp cần hoàn tác migration trên môi trường phát triển trước khi có
dữ liệu thật, thực hiện xóa theo đúng thứ tự phụ thuộc khóa ngoại từ bảng con
đến bảng cha:

```sql
DROP TABLE IF EXISTS "lumina"."employee_capability_groups";
DROP TABLE IF EXISTS "lumina"."skill_audit_logs";
DROP TABLE IF EXISTS "lumina"."skill_period_locks";
DROP TABLE IF EXISTS "lumina"."skill_assessments";
DROP TABLE IF EXISTS "lumina"."skills";
DROP TABLE IF EXISTS "lumina"."capability_groups";
DROP TABLE IF EXISTS "lumina"."capability_frameworks";
DROP TYPE IF EXISTS "lumina"."SkillQuarter";
DROP TYPE IF EXISTS "lumina"."SkillDashboardStatus";
```

