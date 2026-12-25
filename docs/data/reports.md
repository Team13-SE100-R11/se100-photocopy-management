# Thiết kế dữ liệu phân hệ Chính sách, Bản quyền, Báo cáo (`reports`)

- **Issue:** #19 — Bảng phân hệ chính sách, bản quyền, báo cáo
- **Thuộc epic:** #11 — `[Phase 1][Data] Thiết kế dữ liệu từng phân hệ`
- **Phân hệ mã nguồn:** `src/modules/reports/` (GUI / BUS / DAO / DTO)
- **Hệ quản trị CSDL:** PostgreSQL trên Supabase (theo [ADR-001](../adr/ADR-001-chot-cong-nghe.md))
- **Liên quan:** #5 (bảng dùng chung), #12 (`accounts`), #13 (`orders`), #14 (`pricing`), #15 (`printers`), #18 (`inventory`), #20 (ghép sơ đồ logic), #73, #77, #117–#122
- **Tài liệu nguồn đối chiếu:** `SER100.R11_BanChinh_v2.docx` — Mục I.2 (`QĐ10`, `QĐ11`, `QĐ12`), Mục II (`4.10`, `4.11`), Mục III.1.1.4 (sơ đồ lớp phân hệ chính sách và báo cáo), Mục III.1.3 (mô tả lớp `BusinessPolicy`, `PolicyRule`, `PolicyApplication`, `CopyrightReview`, `ReportSnapshot`, `ReportItem`).

---

## 1. Phạm vi phân hệ và quyết định thiết kế

Phân hệ `reports` gồm 3 nhóm:

1. **Chính sách kinh doanh:** các con số Admin cấu hình được (ngưỡng cọc, ngưỡng duyệt hoàn tiền, thời hạn báo giá, thời gian giữ thành phẩm…) và nhật ký mỗi lần áp dụng chính sách cho một đơn (tính phí hủy, hoàn tiền, cọc).
2. **Bản quyền:** danh mục tài liệu hạn chế sao chép và kết quả kiểm tra bản quyền của từng tệp in.
3. **Báo cáo thống kê:** số liệu đọc từ các phân hệ khác qua **view** (không lưu trùng), và các kỳ báo cáo đã chốt để số liệu tháng không thay đổi về sau.

### 1.1. Danh sách bảng và view

| STT | Tên bảng / view | Lớp phân tích | Vai trò |
| --- | --- | --- | --- |
| 1 | `business_policies` | `BusinessPolicy` | Phiên bản chính sách, có ngày hiệu lực |
| 2 | `policy_rules` | `PolicyRule` | Từng quy tắc (khóa – giá trị) trong một phiên bản |
| 3 | `policy_applications` | `PolicyApplication` | Một lần áp dụng chính sách cho đơn: cọc, phí hủy, hoàn tiền, ngoại lệ |
| 4 | `restricted_materials` | *(bảng bổ trợ cho #121)* | Danh mục tài liệu hạn chế sao chép |
| 5 | `copyright_reviews` | `CopyrightReview` | Kết quả kiểm tra bản quyền của một tệp in |
| 6 | `report_snapshots` | `ReportSnapshot` | Kỳ báo cáo đã chốt (ngày, tháng) |
| 7 | `report_items` | `ReportItem` | Giá trị từng chỉ tiêu trong kỳ đã chốt |
| 8 | `v_daily_revenue`, `v_daily_orders`, `v_hourly_orders`, `v_printer_utilization`, `v_material_consumption` | *(view)* | Số liệu báo cáo tính trực tiếp từ dữ liệu nghiệp vụ |

### 1.2. Quyết định thiết kế

1. **Chính sách lưu dạng khóa – giá trị, có phiên bản.** Mỗi lần Admin đổi chính sách, hệ thống tạo phiên bản mới từ bản hiện hành (`CreateFromCurrent()`), không sửa bản cũ. Đơn tạo trước đó vẫn tính theo phiên bản đã áp dụng (`policy_applications.policy_id`), đúng nguyên tắc "đóng băng giá và chính sách tại thời điểm xác nhận đơn". Tại một thời điểm chỉ có **một** phiên bản ở trạng thái `active` (ràng buộc unique có điều kiện).
2. **Không tạo cột riêng cho từng con số chính sách.** Thêm chính sách mới chỉ cần thêm dòng `policy_rules`, không đổi schema. `value_type` cho biết cách đọc giá trị; BUS kiểm tra kiểu khi lưu (`Validate()`).
3. **`policy_applications` có `event_key` duy nhất** để chống tính phí hoặc hoàn tiền hai lần khi người dùng bấm lặp hay mạng gửi lại.
4. **Báo cáo đọc qua view, không lưu bảng tổng hợp.** Quy mô tiệm khoảng 650 đơn/tháng nên tính trực tiếp vẫn nhanh. Chỉ khi Admin chốt kỳ, số liệu mới được chép vào `report_snapshots` / `report_items` để không thay đổi dù dữ liệu gốc được sửa sau.
5. **Kiểm tra bản quyền mức đơn giản.** Khách tích cam kết bản quyền khi đặt đơn (cột ở `print_orders`, phân hệ `orders`). Nhân viên chỉ tạo `copyright_reviews` khi tệp trùng danh mục hạn chế hoặc nghi ngờ sao chép sách; tỷ lệ trang chỉ để tham khảo, quyết định cuối do người duyệt.

---

## 2. Mô tả chi tiết các bảng

> Quy ước: khóa chính `uuid DEFAULT gen_random_uuid()`; thời gian `timestamptz`; tiền `numeric(12,0)` (đồng, không lẻ); mọi khóa ngoại `ON DELETE RESTRICT` trừ khi ghi khác.

### 2.1. Bảng `business_policies` *(Lớp `BusinessPolicy`)*

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` | Mã phiên bản chính sách (`PolicyId`) |
| `code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã hiển thị, VD `CS-2026-11-01` |
| `status` | `varchar(20)` | `NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','retired'))` | Nháp, đang hiệu lực, ngừng sử dụng |
| `effective_from` | `timestamptz` | `NULL` | Bắt đầu hiệu lực; bắt buộc khi `active` |
| `effective_to` | `timestamptz` | `NULL CHECK (effective_to IS NULL OR effective_to > effective_from)` | Hết hiệu lực; gán khi có phiên bản mới thay thế |
| `reason` | `text` | `NULL` | Lý do thay đổi chính sách |
| `based_on_id` | `uuid` | `NULL REFERENCES business_policies(id)` | Phiên bản gốc được sao chép (`CreateFromCurrent()`) |
| `issued_by` | `uuid` | `NULL REFERENCES accounts(id)` | Admin ban hành |
| `issued_at` | `timestamptz` | `NULL` | Thời điểm ban hành |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo |

- **Ràng buộc mức bảng:** `CHECK (status = 'draft' OR (effective_from IS NOT NULL AND issued_by IS NOT NULL AND issued_at IS NOT NULL))`; `UNIQUE INDEX ... ON business_policies ((true)) WHERE status = 'active'` — chỉ một phiên bản đang hiệu lực.

### 2.2. Bảng `policy_rules` *(Lớp `PolicyRule`)*

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` | Mã quy tắc (`RuleId`) |
| `policy_id` | `uuid` | `NOT NULL REFERENCES business_policies(id) ON DELETE CASCADE` | Phiên bản chứa quy tắc; xóa được cùng bản nháp |
| `rule_key` | `varchar(60)` | `NOT NULL` | Khóa quy tắc, xem bảng 2.2.1 |
| `value_type` | `varchar(10)` | `NOT NULL CHECK (value_type IN ('money','percent','int','hours','days','minutes','bool'))` | Kiểu giá trị |
| `value` | `numeric(14,2)` | `NOT NULL CHECK (value >= 0)` | Giá trị; `bool` dùng 0/1, `percent` từ 0 đến 100 |
| `unit` | `varchar(20)` | `NULL` | Đơn vị hiển thị: đồng, %, giờ, ngày, ream… |
| `description` | `text` | `NULL` | Mô tả cho Admin |

- **Ràng buộc mức bảng:** `UNIQUE (policy_id, rule_key)`; `CHECK (value_type <> 'percent' OR value <= 100)`; `CHECK (value_type <> 'bool' OR value IN (0,1))`.

#### 2.2.1. Bộ quy tắc mặc định (dữ liệu mẫu trong `seed.sql`)

| `rule_key` | Kiểu | Giá trị | Ý nghĩa |
| --- | --- | --- | --- |
| `deposit_threshold` | money | 200000 | Đơn trên mức này phải đặt cọc |
| `deposit_percent` | percent | 50 | Tỷ lệ đặt cọc |
| `prepay_no_show_count` | int | 2 | Số lần bỏ đơn (theo số điện thoại) để bắt buộc trả trước 100% |
| `refund_staff_limit` | money | 50000 | Nhân viên duyệt hoàn tiền đến mức này; trên mức là Admin |
| `quote_valid_minutes` | minutes | 30 | Hiệu lực báo giá |
| `vietqr_valid_minutes` | minutes | 10 | Hiệu lực mã VietQR |
| `unconfirmed_cancel_hours` | hours | 24 | Tự hủy đơn chưa xác nhận |
| `pickup_hold_days` | days | 7 | Giữ thành phẩm tại quầy |
| `pickup_remind_1_days` | days | 1 | Nhắc nhận lần 1 |
| `pickup_remind_2_days` | days | 3 | Nhắc nhận lần 2 |
| `claim_window_hours` | hours | 48 | Thời hạn tiếp nhận khiếu nại |
| `max_upload_mb` | int | 50 | Dung lượng tối đa mỗi tệp tải trực tiếp |
| `max_files_per_order` | int | 10 | Số tệp tối đa mỗi đơn |
| `late_warning_minutes` | minutes | 15 | Cảnh báo đơn sắp trễ hạn giao |

### 2.3. Bảng `policy_applications` *(Lớp `PolicyApplication`)*

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` | Mã lần áp dụng (`ApplicationId`) |
| `order_id` | `uuid` | `NOT NULL REFERENCES print_orders(id)` | Đơn được áp dụng |
| `policy_id` | `uuid` | `NOT NULL REFERENCES business_policies(id)` | Phiên bản chính sách dùng để tính |
| `case_type` | `varchar(20)` | `NOT NULL CHECK (case_type IN ('deposit','cancel','change','no_show','claim'))` | Tình huống: đặt cọc, hủy, đổi đơn, bỏ đơn, khiếu nại |
| `event_key` | `varchar(100)` | `NOT NULL UNIQUE` | Khóa chống xử lý lặp |
| `printed_qty` | `integer` | `NOT NULL DEFAULT 0 CHECK (printed_qty >= 0)` | Số bản đã in đạt tại thời điểm tính |
| `base_amount` | `numeric(12,0)` | `NOT NULL CHECK (base_amount >= 0)` | Số tiền làm căn cứ (tổng báo giá hoặc số đã trả) |
| `fee_amount` | `numeric(12,0)` | `NOT NULL DEFAULT 0 CHECK (fee_amount >= 0)` | Phí phải trả (phần đã in, gia công đã làm) |
| `refund_amount` | `numeric(12,0)` | `NOT NULL DEFAULT 0 CHECK (refund_amount >= 0)` | Số tiền hoàn cho khách |
| `due_amount` | `numeric(12,0)` | `NOT NULL DEFAULT 0 CHECK (due_amount >= 0)` | Số tiền còn phải thu |
| `is_exception` | `boolean` | `NOT NULL DEFAULT false` | Ngoại lệ so với chính sách |
| `exception_reason` | `text` | `NULL` | Lý do ngoại lệ |
| `status` | `varchar(20)` | `NOT NULL DEFAULT 'calculated' CHECK (status IN ('calculated','pending_approval','confirmed','rejected'))` | Đã tính, chờ duyệt, đã xác nhận, bị từ chối |
| `confirmed_by` | `uuid` | `NULL REFERENCES accounts(id)` | Người xác nhận hoặc duyệt |
| `confirmed_at` | `timestamptz` | `NULL` | Thời điểm xác nhận |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tính |

- **Ràng buộc mức bảng:**
  - `CHECK (NOT is_exception OR length(btrim(exception_reason)) > 0)` — ngoại lệ phải có lý do.
  - `CHECK (refund_amount = 0 OR due_amount = 0)` — một lần áp dụng chỉ hoàn hoặc thu thêm.
  - `CHECK (status NOT IN ('confirmed','rejected') OR (confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL))`.
  - **BUS:** `refund_amount > refund_staff_limit` hoặc `is_exception = true` thì chuyển `pending_approval`, chỉ Admin được xác nhận.

### 2.4. Bảng `restricted_materials` *(bảng bổ trợ cho #121)*

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` | Mã tài liệu hạn chế |
| `title` | `varchar(255)` | `NOT NULL` | Tên sách, giáo trình, đề thi |
| `keywords` | `text[]` | `NOT NULL DEFAULT '{}'` | Từ khóa để so với tên tệp |
| `restriction` | `varchar(20)` | `NOT NULL CHECK (restriction IN ('forbidden','need_license','limited_ratio'))` | Cấm sao chép, cần giấy phép, giới hạn tỷ lệ trang |
| `max_ratio` | `numeric(5,2)` | `NULL CHECK (max_ratio IS NULL OR max_ratio BETWEEN 0 AND 100)` | Tỷ lệ trang tối đa (%) khi `limited_ratio` |
| `note` | `text` | `NULL` | Ghi chú |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | Còn áp dụng |
| `created_by` | `uuid` | `NOT NULL REFERENCES accounts(id)` | Admin thêm vào danh mục |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm thêm |

### 2.5. Bảng `copyright_reviews` *(Lớp `CopyrightReview`)*

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` | Mã lần kiểm tra (`ReviewId`) |
| `order_id` | `uuid` | `NOT NULL REFERENCES print_orders(id)` | Đơn chứa tệp |
| `file_id` | `uuid` | `NOT NULL REFERENCES print_files(id)` | Tệp được kiểm tra |
| `material_id` | `uuid` | `NULL REFERENCES restricted_materials(id)` | Tài liệu hạn chế bị trùng (nếu có) |
| `source_type` | `varchar(20)` | `NOT NULL CHECK (source_type IN ('own','lecture','book','exam','other'))` | Tài liệu của khách, bài giảng, sách, đề thi, khác |
| `requested_pages` | `integer` | `NOT NULL CHECK (requested_pages > 0)` | Số trang yêu cầu in |
| `total_pages` | `integer` | `NULL CHECK (total_pages IS NULL OR total_pages >= requested_pages)` | Tổng số trang của tài liệu gốc (nếu biết) |
| `ratio` | `numeric(5,2)` | `GENERATED ALWAYS AS (CASE WHEN total_pages > 0 THEN round(requested_pages * 100.0 / total_pages, 2) END) STORED` | Tỷ lệ trang sao chép (%) |
| `license_ref` | `varchar(100)` | `NULL` | Số hiệu giấy phép, giấy xác nhận của khách |
| `result` | `varchar(20)` | `NOT NULL DEFAULT 'pending' CHECK (result IN ('pending','allowed','need_approval','rejected'))` | Kết quả |
| `reviewed_by` | `uuid` | `NULL REFERENCES accounts(id)` | Nhân viên kiểm tra; trống khi `pending` vì dòng do hệ thống tự tạo |
| `reviewed_at` | `timestamptz` | `NULL` | Thời điểm kiểm tra |
| `approved_by` | `uuid` | `NULL REFERENCES accounts(id)` | Admin duyệt khi `need_approval` |
| `approved_at` | `timestamptz` | `NULL` | Thời điểm duyệt |
| `note` | `text` | `NULL` | Ghi chú, lý do từ chối |

- **Ràng buộc mức bảng:** `UNIQUE (file_id)` — mỗi tệp một kết quả hiện hành; `CHECK (result <> 'rejected' OR length(btrim(note)) > 0)`.
- **Database:** khi thêm tệp vào `print_files`, trigger so tên tệp với danh mục: trùng tài liệu cấm thì từ chối, trùng mức khác thì tạo dòng `pending`. Đơn còn tệp chưa `allowed` vẫn thanh toán và xếp hàng được nhưng không chuyển sang `printing` hay tạo phiên in được (`can_print(order_id)`).
- **Duyệt:** chỉ qua hàm `decide_copyright_review(...)`. Nhân viên duyệt trong ngưỡng hoặc khi có giấy phép; còn lại phải chuyển Admin.

### 2.6. Bảng `report_snapshots` *(Lớp `ReportSnapshot`)*

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` | Mã kỳ chốt (`SnapshotId`) |
| `report_type` | `varchar(20)` | `NOT NULL CHECK (report_type IN ('revenue','orders','printers','materials'))` | Loại báo cáo |
| `period_from` | `date` | `NOT NULL` | Từ ngày |
| `period_to` | `date` | `NOT NULL CHECK (period_to >= period_from)` | Đến ngày |
| `filters` | `jsonb` | `NOT NULL DEFAULT '{}'` | Bộ lọc đã chọn (máy, loại dịch vụ…) |
| `status` | `varchar(20)` | `NOT NULL DEFAULT 'closed' CHECK (status IN ('closed','adjusted'))` | Đã chốt, đã có bản điều chỉnh |
| `adjusts_snapshot_id` | `uuid` | `NULL REFERENCES report_snapshots(id)` | Kỳ gốc được điều chỉnh |
| `closed_by` | `uuid` | `NOT NULL REFERENCES accounts(id)` | Admin chốt kỳ |
| `closed_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm chốt |

- **Ràng buộc:** `UNIQUE (report_type, period_from, period_to) WHERE adjusts_snapshot_id IS NULL` — mỗi kỳ chỉ chốt một lần; sai thì tạo bản điều chỉnh (`CreateAdjustment()`).

### 2.7. Bảng `report_items` *(Lớp `ReportItem`)*

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` | Mã dòng chỉ tiêu |
| `snapshot_id` | `uuid` | `NOT NULL REFERENCES report_snapshots(id) ON DELETE CASCADE` | Kỳ chốt |
| `metric_code` | `varchar(50)` | `NOT NULL` | Mã chỉ tiêu: `revenue`, `order_count`, `pages_bw`, `pages_color`, `refund_total`… |
| `dimension` | `varchar(100)` | `NOT NULL DEFAULT 'total'` | Chiều phân tách: `total`, `date:2026-11-20`, `printer:MI-02`, `service:photocopy`… |
| `value` | `numeric(14,2)` | `NOT NULL` | Giá trị |
| `unit` | `varchar(20)` | `NOT NULL` | Đồng, đơn, trang, ream, % |
| `note` | `text` | `NULL` | Ghi chú |

- **Ràng buộc:** `UNIQUE (snapshot_id, metric_code, dimension)`.

### 2.8. View báo cáo (chỉ đọc)

| View | Nguồn | Cột chính | Phục vụ |
| --- | --- | --- | --- |
| `v_daily_revenue` | `payments` (#14) | `day`, `cash_amount`, `transfer_amount`, `refund_amount`, `net_revenue` | Doanh thu theo ngày (#118) |
| `v_daily_orders` | `print_orders` (#13) | `day`, `channel` (web/quầy), `status`, `order_count` | Số đơn theo ngày, kênh (#118) |
| `v_hourly_orders` | `print_orders` | `hour` (7–18), `weekday`, `order_count` | Giờ cao điểm (#119) |
| `v_printer_utilization` | `print_progress` (#16), `printers` (#5) | `printer_id`, `day`, `printed_pages`, `busy_minutes`, `incident_count` | Công suất máy (#119) |
| `v_material_consumption` | `stock_movements` (#18) | `material_id`, `day`, `qty_out`, `qty_in`, `qty_damaged` | Vật tư tiêu hao (#119) |

> Doanh thu chỉ tính `payments.status = 'confirmed'` theo ngày `received_at`, trừ `refund_requests.status = 'paid'` theo ngày `paid_at`, giờ Việt Nam (`QĐ12`). Công suất máy lấy từ `print_progresses`, vật tư từ `stock_movements`. Định nghĩa đầy đủ: `supabase/migrations/20261225000000_report_views_copyright.sql`.

---

## 3. Sơ đồ logic phân hệ `reports`

```mermaid
erDiagram
    accounts ||--o{ business_policies : "ban hành"
    business_policies ||--o{ policy_rules : "gồm"
    business_policies ||--o{ policy_applications : "được áp dụng"
    business_policies |o--o{ business_policies : "sao chép từ"
    print_orders ||--o{ policy_applications : "áp dụng cho"
    accounts |o--o{ policy_applications : "xác nhận"
    accounts ||--o{ restricted_materials : "thêm"
    restricted_materials |o--o{ copyright_reviews : "trùng với"
    print_orders ||--o{ copyright_reviews : "có"
    print_files ||--o| copyright_reviews : "được kiểm tra"
    accounts ||--o{ copyright_reviews : "kiểm tra / duyệt"
    accounts ||--o{ report_snapshots : "chốt kỳ"
    report_snapshots |o--o{ report_snapshots : "điều chỉnh"
    report_snapshots ||--o{ report_items : "gồm"
```

---

## 4. Khóa ngoại liên phân hệ (cho #20)

| Bảng (`reports`) | Cột | Trỏ tới | Phân hệ |
| --- | --- | --- | --- |
| `business_policies` | `issued_by` | `accounts(id)` | `accounts` (#5) |
| `policy_applications` | `order_id` | `print_orders(id)` | `orders` (#5) |
| `policy_applications` | `confirmed_by` | `accounts(id)` | `accounts` |
| `restricted_materials` | `created_by` | `accounts(id)` | `accounts` |
| `copyright_reviews` | `order_id`, `file_id` | `print_orders(id)`, `print_files(id)` | `orders` (#13) |
| `copyright_reviews` | `reviewed_by`, `approved_by` | `accounts(id)` | `accounts` |
| `report_snapshots` | `closed_by` | `accounts(id)` | `accounts` |

**Phân hệ khác dùng `reports`:** `pricing` (#14) đọc `policy_rules` để tính cọc, hoàn tiền và ghi `policy_applications`; `orders` (#13) đọc `max_upload_mb`, `max_files_per_order`, `unconfirmed_cancel_hours`; `delivery` (#17) đọc `pickup_*`; `accounts` (#12) đọc `claim_window_hours`, `prepay_no_show_count`; `printers` (#15) gọi `CopyrightService.canPrint()` và đọc `late_warning_minutes`. Tất cả gọi qua `PolicyService.getRule(key)`, không đọc thẳng bảng.

---

## 5. Phân quyền (Row Level Security)

| Bảng | Admin | Nhân viên | Khách |
| --- | --- | --- | --- |
| `business_policies`, `policy_rules` | Đọc, ghi | Đọc bản `active` | Đọc bản `active` (để hiển thị điều khoản cọc, hủy) |
| `policy_applications` | Đọc, duyệt | Đọc, tạo; xác nhận khi không vượt ngưỡng | Đọc dòng của đơn mình |
| `restricted_materials` | Đọc, ghi | Đọc | Không |
| `copyright_reviews` | Đọc, duyệt | Đọc, tạo | Đọc kết quả đơn mình |
| `report_snapshots`, `report_items`, các view | Đọc, chốt kỳ | Không | Không |

---

## 6. Script SQL DDL tham khảo

```sql
create table public.business_policies (
  id uuid primary key default gen_random_uuid(),
  code varchar(30) not null unique,
  status varchar(20) not null default 'draft' check (status in ('draft','active','retired')),
  effective_from timestamptz,
  effective_to timestamptz,
  reason text,
  based_on_id uuid references public.business_policies(id) on delete restrict,
  issued_by uuid references public.accounts(id) on delete restrict,
  issued_at timestamptz,
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to > effective_from),
  check (status = 'draft' or (effective_from is not null and issued_by is not null and issued_at is not null))
);
create unique index business_policies_one_active on public.business_policies ((true)) where status = 'active';

create table public.policy_rules (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references public.business_policies(id) on delete cascade,
  rule_key varchar(60) not null,
  value_type varchar(10) not null check (value_type in ('money','percent','int','hours','days','minutes','bool')),
  value numeric(14,2) not null check (value >= 0),
  unit varchar(20),
  description text,
  unique (policy_id, rule_key),
  check (value_type <> 'percent' or value <= 100),
  check (value_type <> 'bool' or value in (0,1))
);

create table public.policy_applications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.print_orders(id) on delete restrict,
  policy_id uuid not null references public.business_policies(id) on delete restrict,
  case_type varchar(20) not null check (case_type in ('deposit','cancel','change','no_show','claim')),
  event_key varchar(100) not null unique,
  printed_qty integer not null default 0 check (printed_qty >= 0),
  base_amount numeric(12,0) not null check (base_amount >= 0),
  fee_amount numeric(12,0) not null default 0 check (fee_amount >= 0),
  refund_amount numeric(12,0) not null default 0 check (refund_amount >= 0),
  due_amount numeric(12,0) not null default 0 check (due_amount >= 0),
  is_exception boolean not null default false,
  exception_reason text,
  status varchar(20) not null default 'calculated' check (status in ('calculated','pending_approval','confirmed','rejected')),
  confirmed_by uuid references public.accounts(id) on delete restrict,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  check (not is_exception or length(btrim(exception_reason)) > 0),
  check (refund_amount = 0 or due_amount = 0),
  check (status not in ('confirmed','rejected') or (confirmed_by is not null and confirmed_at is not null))
);
create index policy_applications_order_idx on public.policy_applications (order_id);

create table public.restricted_materials (
  id uuid primary key default gen_random_uuid(),
  title varchar(255) not null,
  keywords text[] not null default '{}',
  restriction varchar(20) not null check (restriction in ('forbidden','need_license','limited_ratio')),
  max_ratio numeric(5,2) check (max_ratio is null or max_ratio between 0 and 100),
  note text,
  is_active boolean not null default true,
  created_by uuid not null references public.accounts(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.copyright_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.print_orders(id) on delete restrict,
  file_id uuid not null unique references public.print_files(id) on delete restrict,
  material_id uuid references public.restricted_materials(id) on delete restrict,
  source_type varchar(20) not null check (source_type in ('own','lecture','book','exam','other')),
  requested_pages integer not null check (requested_pages > 0),
  total_pages integer check (total_pages is null or total_pages >= requested_pages),
  ratio numeric(5,2) generated always as (case when total_pages > 0 then round(requested_pages * 100.0 / total_pages, 2) end) stored,
  license_ref varchar(100),
  result varchar(20) not null default 'pending' check (result in ('pending','allowed','need_approval','rejected')),
  reviewed_by uuid not null references public.accounts(id) on delete restrict,
  reviewed_at timestamptz not null default now(),
  approved_by uuid references public.accounts(id) on delete restrict,
  approved_at timestamptz,
  note text,
  check (result <> 'rejected' or length(btrim(note)) > 0)
);

create table public.report_snapshots (
  id uuid primary key default gen_random_uuid(),
  report_type varchar(20) not null check (report_type in ('revenue','orders','printers','materials')),
  period_from date not null,
  period_to date not null check (period_to >= period_from),
  filters jsonb not null default '{}',
  status varchar(20) not null default 'closed' check (status in ('closed','adjusted')),
  adjusts_snapshot_id uuid references public.report_snapshots(id) on delete restrict,
  closed_by uuid not null references public.accounts(id) on delete restrict,
  closed_at timestamptz not null default now()
);
create unique index report_snapshots_period on public.report_snapshots (report_type, period_from, period_to)
  where adjusts_snapshot_id is null;

create table public.report_items (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references public.report_snapshots(id) on delete cascade,
  metric_code varchar(50) not null,
  dimension varchar(100) not null default 'total',
  value numeric(14,2) not null,
  unit varchar(20) not null,
  note text,
  unique (snapshot_id, metric_code, dimension)
);

-- View mẫu: số đơn theo ngày (giờ Việt Nam). Các view còn lại viết khi #14, #16, #18 có migration.
create view public.v_daily_orders as
select (o.created_at at time zone 'Asia/Ho_Chi_Minh')::date as day,
       o.status,
       count(*) as order_count
from public.print_orders o
group by 1, 2;
```

---

## 6b. Chốt ca, tổng quan, chốt kỳ (#201, #202)

Migration `20261226000000_pledge_dashboard_shifts.sql`, sửa số liệu ở `20261228000000_dashboard_shift_figures.sql` (#223). Tiệm dùng một két tiền chung, nên ca mới bắt đầu ngay sau lần chốt trước.

### Bảng `shift_closings`

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` | Khóa chính |
| `closing_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã phiếu dạng `CA-YYMMDD-NN` |
| `opened_at` | `timestamptz` | `NOT NULL` | Lúc bắt đầu ca (lần chốt trước) |
| `closed_at` | `timestamptz` | `NOT NULL`, `> opened_at` | Lúc chốt ca |
| `closed_by` | `uuid` | `NOT NULL REFERENCES accounts(id)` | Người chốt |
| `opening_float` | `numeric(12,0)` | `NOT NULL, >= 0` | Tiền lẻ đầu ca |
| `expected_cash` | `numeric(12,0)` | `NOT NULL` | Tiền mặt phải có, database tính |
| `counted_cash` | `numeric(12,0)` | `NOT NULL, >= 0` | Tiền mặt đếm được |
| `transfer_total` | `numeric(12,0)` | `NOT NULL` | Chuyển khoản trong ca: thu trừ hoàn, có thể âm |
| `denominations` | `jsonb` | `NOT NULL` | Số tờ theo mệnh giá |
| `cash_note` | `text` | Bắt buộc khi lệch tiền | Lý do lệch tiền |
| `stock_counts` | `jsonb` | `NOT NULL` | Tồn theo sổ và số đếm từng vật tư lúc chốt |
| `stock_note` | `text` | Bắt buộc khi lệch kho | Lý do lệch kho |
| `status` | `varchar(20)` | `matched`, `pending`, `resolved` | Khớp, cần xử lý, đã xử lý |
| `resolution` | `text` | Bắt buộc khi `resolved` | Kết luận của Admin |
| `resolved_by` | `uuid` | `REFERENCES accounts(id)` | Admin xử lý |
| `resolved_at` | `timestamptz` | | Lúc xử lý |

Bảng chỉ mở quyền đọc (Admin đọc hết, nhân viên đọc phiếu của mình). Mọi thay đổi đi qua hàm:

| Hàm | Ai gọi | Việc làm |
| --- | --- | --- |
| `current_shift_state()` | Nhân viên, Admin | Giao dịch từ lần chốt trước và vật tư cần đếm |
| `close_shift(...)` | Nhân viên, Admin | Tính lại tiền phải có, từ chối nếu vừa có giao dịch mới hoặc thiếu lý do |
| `resolve_shift(code, reason)` | Admin | Xử lý ca lệch tiền |
| `adjust_counted_stock(ca, vật tư, reason)` | Admin | Ghi `stock_movements` loại `manual_adjust`, mỗi vật tư một lần cho mỗi ca |
| `reconcile_state(month)` | Admin | Doanh thu, sổ chốt ca, đối chiếu kho của tháng |
| `close_report_period(month)` | Admin | Lưu doanh thu vào `report_snapshots`, `report_items`; chỉ khi hết tháng và không còn chênh lệch |
| `dashboard_summary()` | Admin | Số liệu trang Tổng quan |

`print_orders.copyright_pledged_at` lưu lúc khách cam kết bản quyền. Đơn được tạo qua `create_print_order_pledged()`, hàm này từ chối đơn online chưa cam kết (#121).

---

## 7. Ánh xạ phương thức sang tầng nghiệp vụ

| Phương thức phân tích | Service (BUS) | Ghi chú |
| --- | --- | --- |
| `BusinessPolicy.CreateFromCurrent()` | `PolicyService.createDraftFromActive()` | Sao chép toàn bộ `policy_rules` sang bản nháp |
| `BusinessPolicy.Issue()` / `Retire()` | `PolicyService.issue(policyId)` | Trong một giao dịch: bản cũ `retired` + `effective_to`, bản mới `active` |
| `BusinessPolicy.GetRule()` | `PolicyService.getRule(key)` | Các phân hệ khác chỉ gọi hàm này |
| `PolicyRule.Validate()` | `PolicyService.validateRule(dto)` | Kiểm tra kiểu và miền giá trị |
| `PolicyApplication.Calculate()` | `PolicyService.calculate(orderId, caseType)` | Hàm thuần, có unit test với ví dụ hủy đơn trong báo cáo |
| `PolicyApplication.Confirm()` / `ApproveException()` | `PolicyService.confirm(id)` | Kiểm tra quyền theo `refund_staff_limit` |
| `CopyrightReview.Evaluate()` | `CopyrightService.evaluate(fileId)` | So tên tệp với `restricted_materials.keywords` |
| `CopyrightReview.Approve()` / `Reject()` | `CopyrightService.decide(id, result)` | Admin |
| `ReportSnapshot.Close()` | `ReportService.closePeriod(type, from, to)` | Đọc view, ghi `report_items` |
| `ReportSnapshot.CreateAdjustment()` | `ReportService.adjust(snapshotId)` | Tạo kỳ mới trỏ `adjusts_snapshot_id` |
