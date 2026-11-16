# Thiết kế dữ liệu phân hệ Giao nhận, Thông báo (`delivery`)

- **Issue:** #17 — Bảng phân hệ giao nhận, thông báo
- **Thuộc epic:** #11 — `[Phase 1][Data] Thiết kế dữ liệu từng phân hệ`
- **Phân hệ mã nguồn:** `src/modules/delivery/` (GUI / BUS / DAO / DTO)
- **Hệ quản trị CSDL:** PostgreSQL trên Supabase (theo [ADR-001](../adr/ADR-001-chot-cong-nghe.md))
- **Liên quan:** #1, #5 (bảng dùng chung), #12 (`accounts`), #13 (`orders`), #14 (`pricing`), #16 (`production`), #20 (ghép sơ đồ logic), #41, #50 (Chương IV), #99–#105, #147, #148
- **Tài liệu nguồn đối chiếu:**
  - `SER100.R11_BaoCao.docx.md`: Mục I.2 (`QĐ1`, `QĐ8`, `QĐ9`, `BM9`), Mục II (`4.8.1`, `4.8.2`, `4.8.3`, `4.9.3`, `4.12.1`), Mục III.1 (`1.1.3` — `image6` & `image7`, `1.2`, `1.3`), Mục III.2 (`2.3.2`), Mục III.3 (`3.3.1` — Hình 5, `3.3.3` — Hình 7).

---

## 1. Phạm vi phân hệ và ánh xạ từ mô hình lớp phân tích

Phân hệ `delivery` quản lý toàn bộ nghiệp vụ bàn giao thành phẩm in (cho phép giao một phần hoặc nhiều đợt trên cùng đơn in), xác nhận nhận đủ của khách hàng, theo dõi đơn trễ hạn in / quá hạn nhận (nhắc nhận sau 1 ngày và 3 ngày, danh sách giữ quá 7 ngày, xác nhận bỏ đơn), và quản lý thông báo tiến độ đơn trên web theo thời gian thực.

### 1.1. Danh sách bảng và ánh xạ lớp phân tích (Mục III.1.2 & III.1.3)

| STT | Tên bảng (PostgreSQL) | Lớp phân tích tương ứng | Vai trò / Ghi chú |
| --- | --- | --- | --- |
| 1 | `deliveries` | `Delivery` | Phiếu giao nhận của một đơn (có thể có nhiều phiếu cho các lần giao) |
| 2 | `delivery_items` | `DeliveryItem` | Chi tiết số lượng bàn giao theo từng hạng mục cấu hình in (`print_configs`) |
| 3 | `notifications` | `Notification` | Thông báo hiển thị trên web và chuông thông báo cho khách hàng (kèm khóa chống trùng) |
| 4 | `delivery_contact_logs` | *(Bảng bổ trợ nghiệp vụ UC 4.8.3 / #103, #104)* | Theo dõi đơn trễ hạn in / quá hạn nhận, nhắc nhận ngày 1 & 3, nhật ký liên hệ và xác nhận bỏ đơn (> 7 ngày) |
| 5 | `notification_outbox` | *(Bảng bổ trợ kỹ thuật theo Hình 5 `3.3.1`)* | Hàng đợi outbox ghi cùng giao dịch DB để phát thông báo tin cậy sau commit |

### 1.2. Quyết định thiết kế trọng tâm (đối chiếu báo cáo & sơ đồ tuần tự)

1. **Chống xác nhận giao hàng trùng lặp bằng `confirmation_key` và `version` (Hình `image6` & Hình 7 `3.3.3`):**
   - Trong sơ đồ lớp `image6` và sơ đồ tuần tự `3.3.3` bước 8 (*Xác nhận + mã yêu cầu duy nhất; người nhận, thời gian*), `Delivery` sử dụng `confirmation_key` (`UNIQUE`) làm khóa chống lặp (*idempotency key*): nếu thao tác xác nhận bị gửi lại hai lần, hệ thống trả về kết quả đã lưu mà không cộng trùng tổng lượng đã giao.
   - Bổ sung `receiver_phone` và `note` khớp đầy đủ biểu mẫu **BM9** (*Phiếu giao nhận tài liệu in ấn*), cùng `issue_note` cho tình huống thiếu/hỏng khi kiểm đếm (**UC 4.8.2 dòng sự kiện khác 1**: *Giữ phiếu ở Chờ xác nhận/Chưa hoàn tất và ghi yêu cầu xử lý*).
2. **Bảo toàn ràng buộc số lượng giao và tách biệt giao dịch thanh toán (QĐ8 & Hình 7 `3.3.3`):**
   - Ánh xạ `OrderItemId` (`image6`) về `config_id` (`print_configs` `#13`) đồng bộ với **Mục III.1.3** (`DeliveryItem.ConfigId`) và các phân hệ `#12`, `#14`, `#16`.
   - Tổng số lượng ở các phiếu đã giao + đang giữ chỗ (`status IN ('pending_confirmation', 'issue_reported', 'delivered')`) của từng hạng mục không được vượt quá tổng số bản đã in đạt (`print_progresses.completed_qty` ở `#16`).
   - Theo ghi chú **Hình 7 (`3.3.3`)**: *"Giao nhận không tự thay đổi trạng thái thanh toán"* — khi lập phiếu/thu tiền còn lại tại quầy (`#102`, UC 4.8.1 alt 3), BUS kiểm tra số dư công nợ từ `pricing` (`#14`) và gọi `PaymentService` nếu khách thanh toán thêm, không sửa trực tiếp dữ liệu thanh toán trong bảng `deliveries`.
3. **Nghiệp vụ quá hạn, giữ hàng 7 ngày, nhắc 1 ngày / 3 ngày và xác nhận bỏ đơn (UC 4.8.3, #103, #104):**
   - Bảng `delivery_contact_logs` lưu tách biệt loại quá hạn (`print_overdue` = trễ hạn in, `pickup_overdue` = quá hạn nhận theo UC 4.8.3 bước 2), các mốc nhắc tự động sau 1 ngày và 3 ngày (`#103`), các lần nhân viên gọi khách không nghe máy hoặc dời lịch hẹn (UC 4.8.3 alt 1), và quyết định **Admin xác nhận bỏ đơn** quá 7 ngày (`#104`) để tăng `customers.no_show_count` (`#12`).
4. **Thông báo Realtime chống trùng theo `event_key` & Outbox (UC 4.9.3, #100, #101, #148, Hình 5 `3.3.1`):**
   - `notifications.event_key` có ràng buộc `UNIQUE` để chống tạo trùng thông báo khi sự kiện chuyển trạng thái hoặc nhắc nhận bị kích hoạt lại (`#100`).
   - Lưu kèm `order_id` (tùy chọn) để khách vãng lai chưa có tài khoản vẫn xem được thông báo khi tra cứu đơn bằng `order_code + phone` (**UC 4.9.3 dòng sự kiện khác 1**).
   - Kết hợp `notification_outbox` (được ghi chung transaction ở **Hình 5 bước 5**) để `NotificationWorker` đọc sự kiện `PENDING`, tạo bản ghi `notifications` (Supabase Realtime `#101`, `#148`) và ghi nhận trạng thái `SENT` / `FAILED`.

---

## 2. Mô tả chi tiết các bảng (theo mẫu #11)

---

### 2.1. Bảng `deliveries` *(Lớp `Delivery`)*

Lưu phiếu giao nhận thành phẩm cho một đơn in (một đơn có thể chia giao nhiều đợt qua nhiều phiếu).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh phiếu giao nhận (`DeliveryId`) |
| `delivery_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã phiếu giao nhận duy nhất theo BM9 & QĐ1 (VD: `GN-261116-001`) |
| `order_id` | `uuid` | `NOT NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in được bàn giao (`OrderId`, bảng dùng chung `#5`) |
| `handover_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Ngày giờ giao nhận theo BM9 & QĐ8 (`HandoverAt`); BUS/trigger kiểm tra không trước ngày tiếp nhận đơn |
| `delivered_by` | `uuid` | `NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản nhân viên phụ trách giao hàng (`DeliveredBy`, khớp `#12` & BM9) |
| `receiver_name` | `varchar(150)` | `NOT NULL CHECK (length(btrim(receiver_name)) > 0)` | Họ tên người nhận tài liệu theo QĐ8 (`ReceiverName`) |
| `receiver_phone` | `varchar(20)` | `NULL CHECK (receiver_phone IS NULL OR receiver_phone ~ '^(0|\+84)[0-9]{9,10}$')` | Số điện thoại người nhận theo BM9 |
| `status` | `varchar(30)` | `NOT NULL DEFAULT 'pending_confirmation' CHECK (status IN ('pending_confirmation', 'issue_reported', 'delivered', 'cancelled'))` | Trạng thái giao nhận (`Status`): `pending_confirmation` = chờ xác nhận, `issue_reported` = thiếu/hỏng chờ xử lý, `delivered` = đã giao đủ, `cancelled` = hủy phiếu chờ |
| `confirmation_key` | `varchar(100)` | `NULL UNIQUE` | Mã yêu cầu duy nhất chống xác nhận lặp khi khách/nhân viên bấm xác nhận nhiều lần (`ConfirmationKey`, `image6` & Hình 7) |
| `confirmation_method` | `varchar(30)` | `NULL CHECK (confirmation_method IN ('counter_sign', 'otp', 'qr_scan', 'staff_verified'))` | Hình thức xác nhận nhận đủ (`ConfirmationMethod`) |
| `confirmed_at` | `timestamptz` | `NULL` | Thời điểm khách xác nhận đã nhận đủ (`ConfirmedAt`) |
| `issue_note` | `text` | `NULL` | Yêu cầu xử lý ghi nhận khi kiểm đếm thiếu hoặc hỏng sản phẩm (UC 4.8.2 alt 1 & Hình 7) |
| `note` | `text` | `NULL` | Ghi chú thêm trên phiếu giao nhận theo BM9 |
| `version` | `integer` | `NOT NULL DEFAULT 1 CHECK (version >= 1)` | Phiên bản dữ liệu dùng cho khóa lạc quan chống cập nhật đồng thời (`Version`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm lập phiếu |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc mức bảng:**
  - `CHECK (status <> 'delivered' OR (confirmed_at IS NOT NULL AND confirmation_method IS NOT NULL))` — Thực thi **QĐ8**: *Trạng thái chỉ được cập nhật thành đã giao khi khách hàng xác nhận đã nhận đủ tài liệu*.
  - `CHECK (status <> 'issue_reported' OR (issue_note IS NOT NULL AND length(btrim(issue_note)) > 0))` — Thực thi **UC 4.8.2 dòng sự kiện khác 1**: *Thiếu hoặc hỏng sản phẩm phải giữ phiếu chưa hoàn tất và ghi yêu cầu xử lý*.
  - `CHECK (confirmed_at IS NULL OR confirmed_at >= handover_at)` — Thời điểm xác nhận không được trước thời điểm bàn giao.
  - **Quy tắc QĐ8 đối với `print_orders`:** BUS (hoặc trigger khi ghép `#20`) kiểm tra `handover_at >= print_orders.created_time` (*Ngày giao nhận không được trước ngày tiếp nhận đơn in*) và chỉ đánh dấu `print_orders` đã giao xong khi tổng đã giao đủ cho toàn bộ hạng mục của đơn.

---

### 2.2. Bảng `delivery_items` *(Lớp `DeliveryItem`)*

Lưu số lượng tài liệu bàn giao chi tiết theo từng hạng mục cấu hình in trên một phiếu giao nhận.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính dòng chi tiết giao nhận (`DeliveryItemId`) |
| `delivery_id` | `uuid` | `NOT NULL REFERENCES deliveries(id) ON DELETE RESTRICT` | Phiếu giao nhận cha (`DeliveryId`) |
| `config_id` | `uuid` | `NOT NULL REFERENCES print_configs(id) ON DELETE RESTRICT` | Hạng mục cấu hình in được bàn giao (`ConfigId`, tham chiếu `#13`; nối FK ở `#20`) |
| `quantity` | `integer` | `NOT NULL CHECK (quantity > 0)` | Số lượng bản giao của hạng mục trong đợt giao này (`Quantity`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm ghi dòng giao |

- **Ràng buộc mức bảng:**
  - `UNIQUE (delivery_id, config_id)` — Một hạng mục không lặp nhiều dòng trên cùng một phiếu giao.
  - **Quy tắc BUS / giao dịch (QĐ8 & Hình 7 `3.3.3`):** Khi lập phiếu, khóa bản ghi hạng mục và kiểm tra tổng `quantity` trên các phiếu có `status IN ('pending_confirmation', 'issue_reported', 'delivered')` không vượt quá tổng `completed_qty` của hạng mục đó ở `print_progresses` (`#16`).

---

### 2.3. Bảng `notifications` *(Lớp `Notification`)*

Lưu thông báo hiển thị trên chuông thông báo và trang theo dõi đơn cho khách hàng (hỗ trợ Supabase Realtime `#101`, `#148`).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh thông báo (`NotificationId`) |
| `customer_id` | `uuid` | `NOT NULL REFERENCES customers(id) ON DELETE RESTRICT` | Khách hàng nhận thông báo (`CustomerId`, bảng dùng chung `#5`) |
| `order_id` | `uuid` | `NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in liên quan (`OrderId`, bảng dùng chung `#5`; phục vụ khách vãng lai xem thông báo khi tra cứu đơn) |
| `notification_type` | `varchar(30)` | `NOT NULL DEFAULT 'order_status' CHECK (notification_type IN ('order_status', 'pickup_reminder', 'incident_delay', 'claim_update', 'care_reply', 'system'))` | Nhóm thông báo hiển thị trên UI chuông thông báo (`#101`) và nhắc nhận đơn (`#103`) |
| `title` | `varchar(200)` | `NOT NULL CHECK (length(btrim(title)) > 0)` | Tiêu đề ngắn gọn của thông báo |
| `event_key` | `varchar(150)` | `NOT NULL UNIQUE` | Khóa sự kiện chống tạo trùng thông báo (`EventKey`, `#100`) |
| `content` | `text` | `NOT NULL CHECK (length(btrim(content)) > 0)` | Nội dung chi tiết thông báo (`Content`) |
| `is_read` | `boolean` | `NOT NULL DEFAULT false` | Trạng thái khách đã xem thông báo hay chưa (`IsRead`) |
| `read_at` | `timestamptz` | `NULL` | Thời điểm khách đánh dấu đã xem (`ReadAt`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo thông báo (`CreatedAt`) |

- **Ràng buộc mức bảng:**
  - `CHECK (is_read = false OR read_at IS NOT NULL)` — Đã đánh dấu đọc phải có thời điểm đọc.
  - `CHECK (read_at IS NULL OR read_at >= created_at)` — Thời điểm đọc không được trước thời điểm tạo.

---

### 2.4. Bảng `delivery_contact_logs` *(Bảng bổ trợ nghiệp vụ UC 4.8.3 / #103, #104)*

> Mở rộng phục vụ trực tiếp **UC 4.8.3**, **#103** (*nhắc nhận đơn sau 1 ngày và 3 ngày; danh sách đơn quá 7 ngày*) và **#104** (*Admin xác nhận bỏ đơn, tăng số lần bỏ đơn theo số điện thoại*).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính nhật ký xử lý đơn quá hạn |
| `order_id` | `uuid` | `NOT NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in quá hạn in hoặc quá hạn nhận (`#5`) |
| `customer_id` | `uuid` | `NOT NULL REFERENCES customers(id) ON DELETE RESTRICT` | Khách hàng của đơn (`#5` / `#12`), liên kết tăng `no_show_count` khi bỏ đơn |
| `overdue_kind` | `varchar(30)` | `NOT NULL CHECK (overdue_kind IN ('print_overdue', 'pickup_overdue'))` | Phân nhóm theo UC 4.8.3: `print_overdue` = trễ hạn in, `pickup_overdue` = quá hạn nhận |
| `action_type` | `varchar(30)` | `NOT NULL CHECK (action_type IN ('reminder_day_1', 'reminder_day_3', 'staff_contact', 'mark_overdue_7d', 'confirm_abandoned'))` | Loại thao tác: nhắc mốc 1 ngày, nhắc mốc 3 ngày, nhân viên liên hệ, đánh dấu quá 7 ngày, Admin xác nhận bỏ đơn |
| `attempt_no` | `smallint` | `NOT NULL DEFAULT 1 CHECK (attempt_no >= 1)` | Số thứ tự lần liên hệ đối với đơn (UC 4.8.3 alt 1) |
| `contact_result` | `varchar(30)` | `NULL CHECK (contact_result IN ('reached', 'no_answer', 'rescheduled', 'confirmed_pickup', 'abandoned'))` | Kết quả liên hệ: đã liên lạc được, không nghe máy, hẹn lịch nhận mới, xác nhận đến nhận, bỏ đơn |
| `rescheduled_pickup_at` | `timestamptz` | `NULL` | Thời điểm hẹn nhận mới nếu khách dời lịch (UC 4.8.3 bước 3) |
| `note` | `text` | `NULL` | Ghi chú chi tiết cuộc gọi / lý do xác nhận bỏ đơn |
| `acted_by` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản nhân viên/Admin thực hiện (`NULL` nếu job tự động nhắc ngày 1 / ngày 3) |
| `event_key` | `varchar(150)` | `NULL UNIQUE` | Khóa chống lặp cho các mốc tự động hoặc chốt bỏ đơn (VD: `order:<id>:reminder_day_1`, `order:<id>:confirm_abandoned`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm ghi nhận |

- **Ràng buộc mức bảng:**
  - `CHECK (action_type <> 'confirm_abandoned' OR acted_by IS NOT NULL)` — Xác nhận bỏ đơn bắt buộc ghi nhận tài khoản Admin thực hiện (`#104`).
  - `CHECK (contact_result <> 'rescheduled' OR rescheduled_pickup_at IS NOT NULL)` — Nếu kết quả là dời lịch hẹn thì phải có `rescheduled_pickup_at`.

---

### 2.5. Bảng `notification_outbox` *(Bảng bổ trợ kỹ thuật theo Sơ đồ tuần tự Hình 5 `3.3.1`)*

> Lưu hàng đợi sự kiện cần thông báo trong cùng giao dịch CSDL khi đơn/tiến trình thay đổi trạng thái (*Hình 5 bước 5, 8*) để worker phát thông báo sau commit mà không làm mất sự kiện hay khóa giao dịch chính.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính sự kiện outbox |
| `event_key` | `varchar(150)` | `NOT NULL UNIQUE` | Mã sự kiện duy nhất chống ghi trùng |
| `event_type` | `varchar(60)` | `NOT NULL` | Loại sự kiện nghiệp vụ (VD: `print_progress.completed`, `delivery.confirmed`, `pickup.reminder_1d`) |
| `order_id` | `uuid` | `NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in liên quan (`#5`) |
| `customer_id` | `uuid` | `NOT NULL REFERENCES customers(id) ON DELETE RESTRICT` | Khách hàng đích (`#5` / `#12`) |
| `payload` | `jsonb` | `NOT NULL DEFAULT '{}'::jsonb` | Dữ liệu đính kèm để dựng nội dung thông báo |
| `status` | `varchar(20)` | `NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'FAILED'))` | Trạng thái xử lý của `NotificationWorker` theo Hình 5 (`PENDING`, `SENT`, `FAILED`) |
| `retry_count` | `smallint` | `NOT NULL DEFAULT 0 CHECK (retry_count >= 0)` | Số lần thử gửi lại khi gặp lỗi |
| `last_error` | `text` | `NULL` | Thông báo lỗi gần nhất nếu gửi thất bại (Hình 5 bước 8) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm phát sinh sự kiện |
| `processed_at` | `timestamptz` | `NULL` | Thời điểm xử lý xong sự kiện |

---

## 3. Sơ đồ logic phân hệ `delivery` (Mermaid ERD)

> Các thực thể có hậu tố `[#5]` / `[#12]` / `[#13]` thuộc bảng dùng chung hoặc phân hệ khác, được thể hiện ở mức khóa chính/liên kết để phục vụ ghép tổng thể ở **#20**.

```mermaid
erDiagram
    print_orders {
        uuid id PK
        varchar order_code UK
        uuid customer_id FK
    }

    print_configs {
        uuid id PK
    }

    customers {
        uuid id PK
        varchar customer_code UK
        varchar phone UK
        int no_show_count
        boolean is_prepay_required
    }

    accounts {
        uuid id PK
        varchar username UK
    }

    deliveries {
        uuid id PK
        varchar delivery_code UK
        uuid order_id FK
        timestamptz handover_at
        uuid delivered_by FK
        varchar receiver_name
        varchar receiver_phone
        varchar status
        varchar confirmation_key UK
        varchar confirmation_method
        timestamptz confirmed_at
        text issue_note
        int version
    }

    delivery_items {
        uuid id PK
        uuid delivery_id FK
        uuid config_id FK
        int quantity
    }

    notifications {
        uuid id PK
        uuid customer_id FK
        uuid order_id FK
        varchar notification_type
        varchar title
        varchar event_key UK
        text content
        boolean is_read
        timestamptz read_at
        timestamptz created_at
    }

    delivery_contact_logs {
        uuid id PK
        uuid order_id FK
        uuid customer_id FK
        varchar overdue_kind
        varchar action_type
        smallint attempt_no
        varchar contact_result
        timestamptz rescheduled_pickup_at
        uuid acted_by FK
        varchar event_key UK
    }

    notification_outbox {
        uuid id PK
        varchar event_key UK
        varchar event_type
        uuid order_id FK
        uuid customer_id FK
        jsonb payload
        varchar status
        smallint retry_count
    }

    print_orders ||--o{ deliveries : "có các phiếu giao"
    accounts ||--o{ deliveries : "nhân viên giao"
    deliveries ||--o{ delivery_items : "gồm chi tiết"
    print_configs ||--o{ delivery_items : "bàn giao hạng mục"

    customers ||--o{ notifications : "nhận thông báo"
    print_orders |o--o{ notifications : "thông báo của đơn"

    print_orders ||--o{ delivery_contact_logs : "theo dõi quá hạn"
    customers ||--o{ delivery_contact_logs : "lịch sử liên hệ/bỏ đơn"
    accounts |o--o{ delivery_contact_logs : "nhân viên/Admin xử lý"

    customers ||--o{ notification_outbox : "sự kiện gửi khách"
    print_orders |o--o{ notification_outbox : "sự kiện đơn"
```

---

## 4. Ma trận khóa ngoại liên phân hệ (cho #20 & #5)

### 4.1. Khóa ngoại từ phân hệ `delivery` (#17) trỏ ra ngoài

| Bảng nguồn (`delivery`) | Cột FK | Bảng đích | Phân hệ / Issue | Bắt buộc (`NOT NULL`) | Chính sách xóa | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- |
| `deliveries` | `order_id` | `print_orders(id)` | #5 (dùng chung) / #13 (`orders`) | `NOT NULL` | `ON DELETE RESTRICT` | Đơn in được bàn giao |
| `deliveries` | `delivered_by` | `accounts(id)` | #5 / #12 (`accounts`) | `NOT NULL` | `ON DELETE RESTRICT` | Nhân viên bàn giao (khớp `#12`) |
| `delivery_items` | `config_id` | `print_configs(id)` | #13 (`orders`) | `NOT NULL` | `ON DELETE RESTRICT` | Hạng mục cấu hình in; nối FK khi ghép ở `#20` |
| `notifications` | `customer_id` | `customers(id)` | #5 / #12 (`accounts`) | `NOT NULL` | `ON DELETE RESTRICT` | Khách hàng nhận thông báo (khớp `#12`) |
| `notifications` | `order_id` | `print_orders(id)` | #5 (dùng chung) / #13 (`orders`) | `NULL` | `ON DELETE RESTRICT` | Đơn in gắn thông báo (hỗ trợ tra cứu khách vãng lai) |
| `delivery_contact_logs` | `order_id` | `print_orders(id)` | #5 (dùng chung) / #13 (`orders`) | `NOT NULL` | `ON DELETE RESTRICT` | Đơn quá hạn in / quá hạn nhận |
| `delivery_contact_logs` | `customer_id` | `customers(id)` | #5 / #12 (`accounts`) | `NOT NULL` | `ON DELETE RESTRICT` | Khách hàng cần nhắc hoặc xác nhận bỏ đơn (`#104`) |
| `delivery_contact_logs` | `acted_by` | `accounts(id)` | #5 / #12 (`accounts`) | `NULL` | `ON DELETE RESTRICT` | Nhân viên liên hệ hoặc Admin xác nhận bỏ đơn |
| `notification_outbox` | `order_id` | `print_orders(id)` | #5 (dùng chung) / #13 (`orders`) | `NULL` | `ON DELETE RESTRICT` | Đơn phát sinh sự kiện |
| `notification_outbox` | `customer_id` | `customers(id)` | #5 / #12 (`accounts`) | `NOT NULL` | `ON DELETE RESTRICT` | Khách hàng đích của thông báo |

### 4.2. Tương tác với các phân hệ khác

- **Với `#16` (`production`):** đọc tổng sản lượng hoàn thành từ `print_progresses` trước khi lập `deliveries`; nhận sự kiện từ `ProgressService` qua `notification_outbox`.
- **Với `#14` (`pricing`):** khi lập phiếu giao nhận (`#102`, UC 4.8.1 alt 3), tra cứu số tiền còn thiếu từ `payments` / `quotes` để nhắc nhân viên thu phần còn lại (không sửa trực tiếp trạng thái thanh toán từ `deliveries`).
- **Với `#12` (`accounts`):** khi Admin xác nhận bỏ đơn (`action_type = 'confirm_abandoned'` trong `delivery_contact_logs`, `#104`), BUS cập nhật tăng `customers.no_show_count += 1` (trigger tự bật `customers.is_prepay_required = true` khi `>= 2`).

---

## 5. Thiết kế bảo mật, RLS & Supabase Realtime (phục vụ #59, #101, #147, #148, QĐ9)

1. **Ma trận Row Level Security (RLS):**

| Bảng | `admin` | `staff` | `customer` (đã đăng nhập) | Khách vãng lai (`anon`) |
| --- | --- | --- | --- | --- |
| `deliveries`, `delivery_items` | Toàn quyền | Đọc, lập phiếu chờ, ghi chú thiếu/hỏng, xác nhận đã giao | Chỉ đọc phiếu giao của các đơn thuộc `customer_id` của chính mình | Không truy vấn trực tiếp; xem qua API tra cứu đơn bằng `order_code + phone` |
| `notifications` | Toàn quyền | Đọc/tạo thông báo liên quan đơn xử lý | Chỉ đọc và cập nhật `is_read`, `read_at` cho các dòng có `customer_id` thuộc chính mình | Không truy vấn trực tiếp (đặc biệt qua `anon`); lấy thông báo gắn `order_id` qua Route Handler sau khi khớp `order_code + phone` (UC 4.9.3 alt 1) |
| `delivery_contact_logs` | Toàn quyền (gồm `confirm_abandoned`) | Đọc và thêm nhật ký liên hệ (`staff_contact`), không được tự chốt `confirm_abandoned` | Không truy cập | Không truy cập |
| `notification_outbox` | Chỉ thao tác nội bộ qua server (`service_role`) | Không lộ ra client | Không lộ ra client | Không lộ ra client |

2. **Kênh Supabase Realtime (`#101`, `#148`):**
   - Bật `REPLICA IDENTITY FULL` / publication Realtime cho bảng `notifications` (lọc theo `customer_id` cho khách đã đăng nhập để cập nhật chuông thông báo tức thì) và phát broadcast/cập nhật trạng thái đơn trên trang theo dõi đơn (`#101`).

---

## 6. Script SQL DDL tham khảo (PostgreSQL / Supabase)

> **Lưu ý khi ghép tại #20:**
> - Các cột `order_id`, `customer_id` tham chiếu các bảng dùng chung `#5` (`print_orders`, `customers`).
> - Cột `delivery_items.config_id` sẽ thêm khóa ngoại `REFERENCES public.print_configs(id) ON DELETE RESTRICT` sau khi tạo bảng của `#13`.

```sql
-- =============================================================================
-- PHÂN HỆ DELIVERY (#17): GIAO NHẬN, THEO DÕI QUÁ HẠN VÀ THÔNG BÁO
-- Hệ quản trị: PostgreSQL 15+ (Supabase)
-- =============================================================================

-- 1. Bảng deliveries
CREATE TABLE public.deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_code varchar(30) NOT NULL UNIQUE,
  order_id uuid NOT NULL,
  handover_at timestamptz NOT NULL DEFAULT now(),
  delivered_by uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  receiver_name varchar(150) NOT NULL CHECK (length(btrim(receiver_name)) > 0),
  receiver_phone varchar(20) NULL CHECK (receiver_phone IS NULL OR receiver_phone ~ '^(0|\+84)[0-9]{9,10}$'),
  status varchar(30) NOT NULL DEFAULT 'pending_confirmation' CHECK (
    status IN ('pending_confirmation', 'issue_reported', 'delivered', 'cancelled')
  ),
  confirmation_key varchar(100) NULL UNIQUE,
  confirmation_method varchar(30) NULL CHECK (
    confirmation_method IN ('counter_sign', 'otp', 'qr_scan', 'staff_verified')
  ),
  confirmed_at timestamptz NULL,
  issue_note text NULL,
  note text NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_delivery_confirmed_fields CHECK (
    status <> 'delivered' OR (confirmed_at IS NOT NULL AND confirmation_method IS NOT NULL)
  ),
  CONSTRAINT chk_delivery_issue_note_required CHECK (
    status <> 'issue_reported' OR (issue_note IS NOT NULL AND length(btrim(issue_note)) > 0)
  ),
  CONSTRAINT chk_delivery_confirmed_after_handover CHECK (
    confirmed_at IS NULL OR confirmed_at >= handover_at
  )
);

CREATE INDEX idx_deliveries_order_status ON public.deliveries (order_id, status);
CREATE INDEX idx_deliveries_handover_at ON public.deliveries (handover_at DESC);

CREATE TRIGGER trg_deliveries_updated_at
  BEFORE UPDATE ON public.deliveries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Bảng delivery_items
CREATE TABLE public.delivery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL REFERENCES public.deliveries(id) ON DELETE RESTRICT,
  config_id uuid NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_delivery_items_delivery_config UNIQUE (delivery_id, config_id)
);

CREATE INDEX idx_delivery_items_config_id ON public.delivery_items (config_id);

-- 3. Bảng notifications
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  order_id uuid NULL,
  notification_type varchar(30) NOT NULL DEFAULT 'order_status' CHECK (
    notification_type IN ('order_status', 'pickup_reminder', 'incident_delay', 'claim_update', 'care_reply', 'system')
  ),
  title varchar(200) NOT NULL CHECK (length(btrim(title)) > 0),
  event_key varchar(150) NOT NULL UNIQUE,
  content text NOT NULL CHECK (length(btrim(content)) > 0),
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_notifications_read_at_required CHECK (is_read = false OR read_at IS NOT NULL),
  CONSTRAINT chk_notifications_read_after_created CHECK (read_at IS NULL OR read_at >= created_at)
);

CREATE INDEX idx_notifications_customer_read_created ON public.notifications (customer_id, is_read, created_at DESC);
CREATE INDEX idx_notifications_order_id ON public.notifications (order_id);

-- 4. Bảng delivery_contact_logs (bổ trợ UC 4.8.3 / #103, #104)
CREATE TABLE public.delivery_contact_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  overdue_kind varchar(30) NOT NULL CHECK (overdue_kind IN ('print_overdue', 'pickup_overdue')),
  action_type varchar(30) NOT NULL CHECK (
    action_type IN ('reminder_day_1', 'reminder_day_3', 'staff_contact', 'mark_overdue_7d', 'confirm_abandoned')
  ),
  attempt_no smallint NOT NULL DEFAULT 1 CHECK (attempt_no >= 1),
  contact_result varchar(30) NULL CHECK (
    contact_result IN ('reached', 'no_answer', 'rescheduled', 'confirmed_pickup', 'abandoned')
  ),
  rescheduled_pickup_at timestamptz NULL,
  note text NULL,
  acted_by uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  event_key varchar(150) NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_contact_abandoned_needs_actor CHECK (
    action_type <> 'confirm_abandoned' OR acted_by IS NOT NULL
  ),
  CONSTRAINT chk_contact_reschedule_needs_time CHECK (
    contact_result <> 'rescheduled' OR rescheduled_pickup_at IS NOT NULL
  )
);

CREATE INDEX idx_delivery_contact_logs_order ON public.delivery_contact_logs (order_id, created_at DESC);
CREATE INDEX idx_delivery_contact_logs_customer ON public.delivery_contact_logs (customer_id, action_type);

-- 5. Bảng notification_outbox (bổ trợ kỹ thuật theo Hình 5 / image34)
CREATE TABLE public.notification_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key varchar(150) NOT NULL UNIQUE,
  event_type varchar(60) NOT NULL,
  order_id uuid NULL,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'FAILED')),
  retry_count smallint NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  last_error text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz NULL
);

CREATE INDEX idx_notification_outbox_pending ON public.notification_outbox (status, created_at)
  WHERE status = 'PENDING';
```

---

## 7. Ánh xạ phương thức phân tích sang tầng nghiệp vụ (tham chiếu cho #10, #99–#104)

| Lớp (Mục III.1.3) | Phương thức trong báo cáo | Tương ứng trong `src/modules/delivery/` |
| --- | --- | --- |
| `Delivery` | `Create()`, `Confirm()`, `CancelPending()` | `DeliveryService`: kiểm tra sản lượng đạt từ `production` và công nợ từ `pricing` (`#102`), giữ chỗ khi lập phiếu, xác nhận idempotent bằng `confirmation_key` & `version` (`Hình 7`), hủy phiếu chờ xác nhận |
| `DeliveryItem` | `ValidateQuantity()` | `DeliveryService`: kiểm tra `SUM(đã giao + giữ chỗ) <= sản lượng đạt` theo từng `config_id` |
| `Notification` | `Create()`, `MarkRead()` | `NotificationService`: tạo thông báo chống trùng qua `event_key` (`#100`), xử lý hàng đợi `notification_outbox`, đẩy cập nhật Supabase Realtime cho chuông thông báo (`#101`) và đánh dấu đã đọc |
| *(Bổ trợ UC 4.8.3)* | — | `OverdueDeliveryService`: lọc đơn trễ hạn in / quá hạn nhận, gửi nhắc mốc ngày 1 & ngày 3 (`#103`), ghi nhận liên hệ, hỗ trợ Admin xác nhận bỏ đơn quá 7 ngày và tăng `customers.no_show_count` (`#104`) |
