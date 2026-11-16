# Thiết kế dữ liệu phân hệ Tiến trình in, Sự cố (`production`)

- **Issue:** #16 — Bảng phân hệ tiến trình in, sự cố
- **Thuộc epic:** #11 — `[Phase 1][Data] Thiết kế dữ liệu từng phân hệ`
- **Phân hệ mã nguồn:** `src/modules/production/` (GUI / BUS / DAO / DTO)
- **Hệ quản trị CSDL:** PostgreSQL trên Supabase (theo [ADR-001](../adr/ADR-001-chot-cong-nghe.md))
- **Liên quan:** #1, #5 (bảng dùng chung), #12 (`accounts`), #13 (`orders`), #15 (`printers`), #17 (`delivery`), #18 (`inventory`), #20 (ghép sơ đồ logic), #40, #50 (Chương IV), #93–#98, #147, #148
- **Tài liệu nguồn đối chiếu:**
  - `SER100.R11_BaoCao.docx.md`: Mục I.2 (`QĐ1`, `QĐ4`, `QĐ5`, `BM10`), Mục II (`4.5.2`, `4.7.1`, `4.7.2`, `4.7.3`, `4.12.1`), Mục III.1 (`1.1.3`, `1.2`, `1.3`), Mục III.2 (`2.2.6`, `2.3.1`), Mục III.3 (`3.3.1` — Hình 5, `3.3.2` — Hình 6).

---

## 1. Phạm vi phân hệ và ánh xạ từ mô hình lớp phân tích

Phân hệ `production` chịu trách nhiệm theo dõi và cập nhật tiến độ in theo từng phiên trên máy in, ghi nhận sản lượng đạt/hỏng, xử lý hoàn tất gia công, ghi nhận sự cố máy in, liên kết nhiều–nhiều giữa sự cố với các phiên in bị ảnh hưởng và phối hợp chuyển phần việc còn lại sang máy khác.

### 1.1. Danh sách bảng và ánh xạ lớp phân tích (Mục III.1.2 & III.1.3)

| STT | Tên bảng (PostgreSQL) | Lớp phân tích tương ứng | Vai trò / Ghi chú |
| --- | --- | --- | --- |
| 1 | `print_progresses` | `PrintProgress` | Phiên in của một hạng mục (`print_configs`) được gán lên một máy in cụ thể |
| 2 | `print_incidents` | `PrintIncident` | Bản ghi sự cố của máy in (hiện trường, người xử lý, hướng xử lý, kết quả) |
| 3 | `incident_impacts` | `IncidentImpact` | Bảng liên kết nhiều–nhiều giữa `print_incidents` và `print_progresses` |

### 1.2. Quyết định thiết kế trọng tâm (đối chiếu báo cáo & sơ đồ tuần tự)

1. **Thống nhất `ConfigId` thay cho `OrderItemId` trung gian:**
   - Sơ đồ lớp `1.1.3` (Hình `image5`) hiển thị `OrderItem` có `OrderItemId` và `FinishingCompleted`, trong khi **Danh sách lớp chính thức (Mục III.1.2.1)** và **Mô tả lớp (Mục III.1.3)** sử dụng trực tiếp `OrderId` (`PrintOrder`) và `ConfigId` (`PrintConfig`) trên `PrintProgress`, `QueueEntry`, `QuoteLine`, `DeliveryItem` và `QualityClaim`.
   - Để khớp hoàn toàn với **#12**, **#13**, **#14**, **#15**, **#17**, bảng `print_progresses` giữ khóa ngoại `order_id` (`#5`) và `config_id` (`#13`), đồng thời bổ sung cột `finishing_completed` (`boolean`) để thực thi đúng quy tắc ở **Sơ đồ tuần tự Hình 5 (`3.3.1`)**: *"Chỉ chuyển Hoàn thành khi đủ số lượng đạt và đã hoàn tất gia công."*
2. **Chuyển phần còn lại sang máy khác không in trùng trang (#96, UC 4.5.2):**
   - Khi máy đang in gặp sự cố và nhân viên chuyển phần việc còn lại sang máy khác (`#96`), phiên in cũ được giữ nguyên `completed_qty` ở trạng thái `transferred` (hoặc `interrupted`), và hệ thống tạo một phiên `print_progresses` mới cho máy mới với `planned_qty = old.planned_qty - old.completed_qty` và `transferred_from_progress_id = old.id`.
   - Cách tách phiên kết hợp với `DispatchLog` (`#15`) bảo đảm lịch sử sản lượng trên từng máy rõ ràng, không trùng lặp và cộng dồn chính xác tổng số bản đã in đạt của hạng mục.
3. **Khóa lạc quan (`version`) và hỗ trợ ghi nhận hao phí vật tư:**
   - Cả `print_progresses` và `print_incidents` đều có cột `version` (khớp sơ đồ lớp `1.1.3` và sơ đồ tuần tự `3.3.1` bước 2, 5) để phát hiện cập nhật đồng thời từ nhiều nhân viên.
   - Bổ sung `wasted_qty` trên `print_progresses` để đáp ứng **UC 4.7.2 dòng sự kiện khác 2** (*Bản in hỏng: Không tính vào số bản đạt*) và **DFD 2.2.8** (*Ghi nhận tiêu hao vật tư theo số lượng in đạt và số trang hao phí* sang phân hệ `inventory` `#18`).
4. **Đầy đủ thông tin theo BM10, QĐ5 và Sơ đồ tuần tự Hình 6 (`3.3.2`):**
   - Bổ sung cột `handling_plan` (*Hướng xử lý* theo **BM10** và **Hình 6 bước 5**) và `reported_by` trên `print_incidents`.
   - Bổ sung `completed_qty_at_interruption` và `impact_action` trên `incident_impacts` để lưu ảnh chụp số bản đã in đạt ngay thời điểm gián đoạn theo **Hình 6 bước 3** (*giữ nguyên số lượng đã in đạt*).

---

## 2. Mô tả chi tiết các bảng (theo mẫu #11)

---

### 2.1. Bảng `print_progresses` *(Lớp `PrintProgress`)*

Lưu từng phiên in của một hạng mục cấu hình (`print_configs`) được phân công thực hiện trên một máy in cụ thể.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh phiên in (`ProgressId`) |
| `progress_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã phiên in duy nhất theo QĐ1 (VD: `PI-261116-001`) |
| `order_id` | `uuid` | `NOT NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in liên quan (`OrderId`, bảng dùng chung `#5`) |
| `config_id` | `uuid` | `NOT NULL REFERENCES print_configs(id) ON DELETE RESTRICT` | Hạng mục/cấu hình in được thực hiện (`ConfigId`, tham chiếu `#13`) |
| `queue_entry_id` | `uuid` | `NULL REFERENCES queue_entries(id) ON DELETE RESTRICT` | Bản ghi hàng đợi nguồn đã gán máy (`#15`, nối FK ở `#20`; `NULL` nếu chưa gắn hàng đợi khi kiểm thử độc lập) |
| `printer_id` | `uuid` | `NOT NULL REFERENCES printers(id) ON DELETE RESTRICT` | Máy in đang/đã thực hiện phiên (`PrinterId`, bảng dùng chung `#5`) |
| `transferred_from_progress_id` | `uuid` | `NULL REFERENCES print_progresses(id) ON DELETE RESTRICT` | Tham chiếu phiên in trước đó nếu phiên này là phần còn lại được chuyển sang máy khác (UC 4.5.2, `#96`) |
| `operator_id` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản nhân viên trực tiếp vận hành / cập nhật phiên in (`#5` / `#12`) |
| `planned_qty` | `integer` | `NOT NULL CHECK (planned_qty > 0)` | Số lượng bản kế hoạch phải in trong phiên (`PlannedQty`) |
| `completed_qty` | `integer` | `NOT NULL DEFAULT 0 CHECK (completed_qty >= 0 AND completed_qty <= planned_qty)` | Số bản đã in đạt (`CompletedQty`); không vượt kế hoạch (UC 4.7.2) |
| `wasted_qty` | `integer` | `NOT NULL DEFAULT 0 CHECK (wasted_qty >= 0)` | Số bản in hỏng không tính vào số bản đạt (UC 4.7.2 alt 2), phục vụ trừ hao phí kho (`#18`) |
| `finishing_completed` | `boolean` | `NOT NULL DEFAULT false` | Cờ xác nhận đã hoàn tất gia công sau khi in (`image5`, `image34` Hình 5) |
| `status` | `varchar(20)` | `NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'printing', 'interrupted', 'transferred', 'completed', 'cancelled'))` | Trạng thái phiên in (`Status`): `pending` = chờ bắt đầu, `printing` = đang in, `interrupted` = gián đoạn, `transferred` = đã chuyển máy, `completed` = hoàn thành, `cancelled` = đã hủy |
| `note` | `text` | `NULL` | Ghi chú trong quá trình cập nhật tiến độ (DFD 2.3.1) |
| `started_at` | `timestamptz` | `NULL` | Thời điểm bắt đầu in (`StartedAt`) |
| `finished_at` | `timestamptz` | `NULL` | Thời điểm kết thúc/hoàn thành phiên (`FinishedAt`) |
| `version` | `integer` | `NOT NULL DEFAULT 1 CHECK (version >= 1)` | Phiên bản dữ liệu phục vụ khóa lạc quan chống ghi đè đồng thời (`Version`, `image34`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo phiên in |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc mức bảng:**
  - `CHECK (transferred_from_progress_id IS NULL OR transferred_from_progress_id <> id)` — Phiên in không tự tham chiếu chính nó.
  - `CHECK (status <> 'printing' OR started_at IS NOT NULL)` — Đã chuyển sang `printing` phải có thời điểm bắt đầu.
  - `CHECK (finished_at IS NULL OR started_at IS NULL OR finished_at >= started_at)` — Thời điểm kết thúc không được trước thời điểm bắt đầu.
  - `CHECK (status <> 'completed' OR (completed_qty = planned_qty AND finishing_completed = true AND finished_at IS NOT NULL))` — Thực thi quy tắc **Hình 5 (`3.3.1`)**: chỉ được đánh dấu hoàn thành khi đủ sản lượng đạt và đã hoàn tất gia công.

---

### 2.2. Bảng `print_incidents` *(Lớp `PrintIncident`)*

Lưu danh sách sự cố phát sinh trên máy in cùng thông tin xử lý và kết quả khắc phục theo **BM10** và **QĐ5**.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh sự cố (`IncidentId`) |
| `incident_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã sự cố duy nhất theo BM10 và QĐ1 (VD: `SC-261116-001`) |
| `printer_id` | `uuid` | `NOT NULL REFERENCES printers(id) ON DELETE RESTRICT` | Máy in gặp sự cố (`PrinterId`, bảng dùng chung `#5`) |
| `description` | `text` | `NOT NULL CHECK (length(btrim(description)) > 0)` | Mô tả chi tiết hiện tượng/sự cố theo BM10 (`Description`) |
| `occurred_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm phát sinh sự cố theo BM10 & QĐ5 (`OccurredAt`) |
| `status` | `varchar(20)` | `NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'handling', 'resolved'))` | Trạng thái xử lý (`Status`): `open` = mới ghi nhận, `handling` = đang xử lý, `resolved` = đã xử lý |
| `reported_by` | `uuid` | `NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản nhân viên ghi nhận sự cố (`#5` / `#12`) |
| `handler_id` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản nhân viên hoặc Admin phụ trách xử lý (`HandlerId`, BM10) |
| `handling_plan` | `text` | `NULL` | Hướng xử lý đã đề xuất/thực hiện theo BM10 & Hình 6 bước 5 |
| `resolution` | `text` | `NULL` | Kết quả xử lý thực tế trước khi đóng sự cố theo BM10 & QĐ5 (`Resolution`) |
| `resolved_at` | `timestamptz` | `NULL` | Thời điểm hoàn tất xử lý sự cố (`ResolvedAt`) |
| `version` | `integer` | `NOT NULL DEFAULT 1 CHECK (version >= 1)` | Phiên bản dữ liệu dùng cho khóa lạc quan (`Version` trong `image5`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo bản ghi |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc mức bảng:**
  - `CHECK (status <> 'resolved' OR (resolution IS NOT NULL AND length(btrim(resolution)) > 0 AND handler_id IS NOT NULL AND resolved_at IS NOT NULL))` — Thực thi **QĐ5**, **UC 4.7.3 dòng sự kiện khác 1** và **Hình 6 (`3.3.2`)**: *Thiếu kết quả xử lý thì không cho đóng sự cố*.
  - `CHECK (resolved_at IS NULL OR resolved_at >= occurred_at)` — Thời điểm xử lý xong không được trước thời điểm phát sinh.
  - **Quy tắc BUS / giao dịch (UC 4.7.3 alt 2 & Hình 6 bước 6):** Khi đóng một sự cố (`resolved`), hệ thống kiểm tra `printers` có còn sự cố nào khác ở trạng thái `open` hoặc `handling` không; nếu còn thì giữ nguyên máy ở trạng thái `Đang gặp sự cố` (`incident`), không cho chuyển về `Sẵn sàng`.

---

### 2.3. Bảng `incident_impacts` *(Lớp `IncidentImpact`)*

Bảng liên kết nhiều–nhiều giữa sự cố máy in (`print_incidents`) và các phiên in bị ảnh hưởng (`print_progresses`).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `incident_id` | `uuid` | `NOT NULL REFERENCES print_incidents(id) ON DELETE RESTRICT` | Khóa ngoại trỏ tới sự cố máy in (`IncidentId`) |
| `progress_id` | `uuid` | `NOT NULL REFERENCES print_progresses(id) ON DELETE RESTRICT` | Khóa ngoại trỏ tới phiên in bị ảnh hưởng (`ProgressId`) |
| `interrupted_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm phiên in bị gián đoạn do sự cố (`InterruptedAt`) |
| `resumed_at` | `timestamptz` | `NULL` | Thời điểm phiên in được tiếp tục lại sau xử lý (`ResumedAt`) |
| `completed_qty_at_interruption` | `integer` | `NOT NULL DEFAULT 0 CHECK (completed_qty_at_interruption >= 0)` | Ảnh chụp số bản in đạt tại thời điểm xảy ra sự cố (Hình 6 bước 3: *giữ nguyên số lượng đã in đạt*) |
| `impact_action` | `varchar(30)` | `NOT NULL DEFAULT 'interrupted' CHECK (impact_action IN ('interrupted', 'resumed_same_printer', 'transferred_to_other'))` | Trạng thái xử lý đối với phiên bị ảnh hưởng: đang gián đoạn, tiếp tục trên máy cũ hay đã chuyển máy khác |
| `note` | `text` | `NULL` | Ghi chú chi tiết ảnh hưởng hoặc mã phiên thay thế |

- **Khóa chính kết hợp:** `PRIMARY KEY (incident_id, progress_id)`
- **Ràng buộc mức bảng:** `CHECK (resumed_at IS NULL OR resumed_at >= interrupted_at)`

---

## 3. Sơ đồ logic phân hệ `production` (Mermaid ERD)

> Các thực thể có hậu tố `[#5]` / `[#13]` / `[#15]` thuộc bảng dùng chung hoặc phân hệ khác, được thể hiện ở mức khóa chính/liên kết để phục vụ ghép tổng thể ở **#20**.

```mermaid
erDiagram
    print_orders {
        uuid id PK
        varchar order_code UK
    }

    print_configs {
        uuid id PK
    }

    printers {
        uuid id PK
        varchar code UK
        varchar status
    }

    queue_entries {
        uuid id PK
    }

    accounts {
        uuid id PK
        varchar username UK
    }

    print_progresses {
        uuid id PK
        varchar progress_code UK
        uuid order_id FK
        uuid config_id FK
        uuid queue_entry_id FK
        uuid printer_id FK
        uuid transferred_from_progress_id FK
        uuid operator_id FK
        int planned_qty
        int completed_qty
        int wasted_qty
        boolean finishing_completed
        varchar status
        timestamptz started_at
        timestamptz finished_at
        int version
    }

    print_incidents {
        uuid id PK
        varchar incident_code UK
        uuid printer_id FK
        text description
        timestamptz occurred_at
        varchar status
        uuid reported_by FK
        uuid handler_id FK
        text handling_plan
        text resolution
        timestamptz resolved_at
        int version
    }

    incident_impacts {
        uuid incident_id PK,FK
        uuid progress_id PK,FK
        timestamptz interrupted_at
        timestamptz resumed_at
        int completed_qty_at_interruption
        varchar impact_action
    }

    print_orders ||--o{ print_progresses : "có các phiên in"
    print_configs ||--o{ print_progresses : "thực hiện hạng mục"
    queue_entries |o--o{ print_progresses : "tạo từ hàng đợi"
    printers ||--o{ print_progresses : "chạy trên máy"
    accounts |o--o{ print_progresses : "vận hành"
    print_progresses |o--o{ print_progresses : "chuyển phần còn lại"

    printers ||--o{ print_incidents : "gặp sự cố"
    accounts ||--o{ print_incidents : "báo cáo / xử lý"

    print_incidents ||--o{ incident_impacts : "ảnh hưởng"
    print_progresses ||--o{ incident_impacts : "bị gián đoạn"
```

---

## 4. Ma trận khóa ngoại liên phân hệ (cho #20 & #5)

### 4.1. Khóa ngoại từ phân hệ `production` (#16) trỏ ra ngoài

| Bảng nguồn (`production`) | Cột FK | Bảng đích | Phân hệ / Issue | Bắt buộc (`NOT NULL`) | Chính sách xóa | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- |
| `print_progresses` | `order_id` | `print_orders(id)` | #5 (dùng chung) / #13 (`orders`) | `NOT NULL` | `ON DELETE RESTRICT` | Đơn in của phiên |
| `print_progresses` | `config_id` | `print_configs(id)` | #13 (`orders`) | `NOT NULL` | `ON DELETE RESTRICT` | Hạng mục in cần sản xuất; nối FK khi ghép ở #20 |
| `print_progresses` | `queue_entry_id` | `queue_entries(id)` | #15 (`printers`) | `NULL` | `ON DELETE RESTRICT` | Hạng mục hàng đợi sinh ra phiên; nối FK khi ghép ở #20 |
| `print_progresses` | `printer_id` | `printers(id)` | #5 (dùng chung) / #15 (`printers`) | `NOT NULL` | `ON DELETE RESTRICT` | Máy in thực hiện |
| `print_progresses` | `operator_id` | `accounts(id)` | #5 / #12 (`accounts`) | `NULL` | `ON DELETE RESTRICT` | Nhân viên vận hành máy |
| `print_incidents` | `printer_id` | `printers(id)` | #5 (dùng chung) / #15 (`printers`) | `NOT NULL` | `ON DELETE RESTRICT` | Máy in xảy ra sự cố |
| `print_incidents` | `reported_by` | `accounts(id)` | #5 / #12 (`accounts`) | `NOT NULL` | `ON DELETE RESTRICT` | Nhân viên ghi nhận sự cố |
| `print_incidents` | `handler_id` | `accounts(id)` | #5 / #12 (`accounts`) | `NULL` | `ON DELETE RESTRICT` | Nhân viên/Admin xử lý sự cố (khớp #12) |

### 4.2. Các phân hệ khác đọc / tham chiếu dữ liệu từ `production` (#16)

| Phân hệ / Issue | Bảng & Cột / Luồng liên kết | Nguồn tại `production` | Mục đích nghiệp vụ |
| --- | --- | --- | --- |
| #15 (`printers`) | `dispatch_logs.incident_id` | `print_incidents(id)` | Ghi nhận điều phối chuyển máy do sự cố (#96, UC 4.5.2) |
| #18 (`inventory`) | `stock_movements.incident_id` | `print_incidents(id)` | Ghi nhận hao phí/xuất vật tư phát sinh từ sự cố (Mục III.1.3) |
| #17 (`delivery`) | Kiểm tra điều kiện lập phiếu giao & tạo thông báo | `print_progresses.completed_qty` + `finishing_completed` | Chỉ cho lập phiếu giao khi có sản lượng đã hoàn thành (QĐ8, Hình 5 & Hình 7) |
| #19 (`reports`) | Tổng hợp báo cáo công suất máy, tỷ lệ lỗi/sự cố | `print_progresses`, `print_incidents` | Báo cáo QĐ10 & #119 |

---

## 5. Thiết kế bảo mật & Row Level Security (phục vụ #59, #147 và QĐ9)

| Bảng | `admin` | `staff` | `customer` (đã đăng nhập) | Khách vãng lai (`anon`) |
| --- | --- | --- | --- | --- |
| `print_progresses` | Toàn quyền | Đọc, tạo phiên khi bắt đầu in, cập nhật `completed_qty`, `wasted_qty`, `finishing_completed`, hoàn thành/gián đoạn | Chỉ đọc tiến độ các đơn thuộc `customer_id` của chính mình (UC 4.7.1) | Không truy vấn trực tiếp; xem tiến độ qua API tra cứu đơn bằng `order_code + phone` |
| `print_incidents` & `incident_impacts` | Toàn quyền | Đọc, ghi nhận sự cố, cập nhật hướng xử lý & đóng sự cố khi có `resolution` | Không xem chi tiết nội bộ sự cố máy; chỉ biết trạng thái tổng quát của đơn nếu có chậm trễ (hoặc xem tóm tắt khi được phép) | Không truy cập |

---

## 6. Script SQL DDL tham khảo (PostgreSQL / Supabase)

> **Lưu ý khi ghép tại #20:**
> - Các cột `order_id`, `printer_id` tham chiếu các bảng dùng chung `#5` (`print_orders`, `printers`).
> - Các cột `config_id` (`#13` `print_configs`) và `queue_entry_id` (`#15` `queue_entries`) sẽ thêm ràng buộc `FOREIGN KEY` sau khi các bảng của `#13`, `#15` được khởi tạo trong migration tổng.

```sql
-- =============================================================================
-- PHÂN HỆ PRODUCTION (#16): TIẾN TRÌNH IN VÀ SỰ CỐ MÁY IN
-- Hệ quản trị: PostgreSQL 15+ (Supabase)
-- =============================================================================

-- 1. Bảng print_progresses
CREATE TABLE public.print_progresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  progress_code varchar(30) NOT NULL UNIQUE,
  order_id uuid NOT NULL,
  config_id uuid NOT NULL,
  queue_entry_id uuid NULL,
  printer_id uuid NOT NULL,
  transferred_from_progress_id uuid NULL REFERENCES public.print_progresses(id) ON DELETE RESTRICT,
  operator_id uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  planned_qty integer NOT NULL CHECK (planned_qty > 0),
  completed_qty integer NOT NULL DEFAULT 0 CHECK (completed_qty >= 0 AND completed_qty <= planned_qty),
  wasted_qty integer NOT NULL DEFAULT 0 CHECK (wasted_qty >= 0),
  finishing_completed boolean NOT NULL DEFAULT false,
  status varchar(20) NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'printing', 'interrupted', 'transferred', 'completed', 'cancelled')
  ),
  note text NULL,
  started_at timestamptz NULL,
  finished_at timestamptz NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_progress_no_self_transfer CHECK (
    transferred_from_progress_id IS NULL OR transferred_from_progress_id <> id
  ),
  CONSTRAINT chk_progress_printing_started CHECK (status <> 'printing' OR started_at IS NOT NULL),
  CONSTRAINT chk_progress_finish_after_start CHECK (
    finished_at IS NULL OR started_at IS NULL OR finished_at >= started_at
  ),
  CONSTRAINT chk_progress_complete_rule CHECK (
    status <> 'completed'
    OR (completed_qty = planned_qty AND finishing_completed = true AND finished_at IS NOT NULL)
  )
);

CREATE INDEX idx_print_progresses_order_config ON public.print_progresses (order_id, config_id);
CREATE INDEX idx_print_progresses_printer_status ON public.print_progresses (printer_id, status);
CREATE INDEX idx_print_progresses_queue_entry ON public.print_progresses (queue_entry_id);

CREATE TRIGGER trg_print_progresses_updated_at
  BEFORE UPDATE ON public.print_progresses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Bảng print_incidents
CREATE TABLE public.print_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_code varchar(30) NOT NULL UNIQUE,
  printer_id uuid NOT NULL,
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  status varchar(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'handling', 'resolved')),
  reported_by uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  handler_id uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  handling_plan text NULL,
  resolution text NULL,
  resolved_at timestamptz NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_incident_resolve_requires_result CHECK (
    status <> 'resolved'
    OR (
      resolution IS NOT NULL
      AND length(btrim(resolution)) > 0
      AND handler_id IS NOT NULL
      AND resolved_at IS NOT NULL
    )
  ),
  CONSTRAINT chk_incident_resolved_after_occurred CHECK (
    resolved_at IS NULL OR resolved_at >= occurred_at
  )
);

CREATE INDEX idx_print_incidents_printer_status ON public.print_incidents (printer_id, status);
CREATE INDEX idx_print_incidents_occurred_at ON public.print_incidents (occurred_at DESC);

CREATE TRIGGER trg_print_incidents_updated_at
  BEFORE UPDATE ON public.print_incidents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Bảng incident_impacts
CREATE TABLE public.incident_impacts (
  incident_id uuid NOT NULL REFERENCES public.print_incidents(id) ON DELETE RESTRICT,
  progress_id uuid NOT NULL REFERENCES public.print_progresses(id) ON DELETE RESTRICT,
  interrupted_at timestamptz NOT NULL DEFAULT now(),
  resumed_at timestamptz NULL,
  completed_qty_at_interruption integer NOT NULL DEFAULT 0 CHECK (completed_qty_at_interruption >= 0),
  impact_action varchar(30) NOT NULL DEFAULT 'interrupted' CHECK (
    impact_action IN ('interrupted', 'resumed_same_printer', 'transferred_to_other')
  ),
  note text NULL,
  PRIMARY KEY (incident_id, progress_id),
  CONSTRAINT chk_impact_resumed_after_interrupted CHECK (
    resumed_at IS NULL OR resumed_at >= interrupted_at
  )
);

CREATE INDEX idx_incident_impacts_progress ON public.incident_impacts (progress_id);
```

---

## 7. Ánh xạ phương thức phân tích sang tầng nghiệp vụ (tham chiếu cho #10, #93–#97)

| Lớp (Mục III.1.3) | Phương thức trong báo cáo | Tương ứng trong `src/modules/production/` |
| --- | --- | --- |
| `PrintProgress` | `Start()`, `UpdateCompletedQty()`, `Interrupt()`, `Resume()`, `Complete()` | `ProgressService`: kiểm tra điều kiện máy & vật tư trước khi bắt đầu (`#94`), kiểm tra `version` và `completed_qty <= planned_qty`, đồng bộ trừ kho (`#18`), ghi `order_status_history` và `notification_outbox` trong cùng giao dịch (`Hình 5`), hỗ trợ tách phiên chuyển máy (`#96`) |
| `PrintIncident` | `Report()`, `AssignHandler()`, `StartHandling()`, `Resolve()` | `IncidentService`: tạo sự cố (`#95`), chuyển máy sang `Đang gặp sự cố` và phiên đang chạy sang `interrupted` + ghi `incident_impacts`; bắt buộc có `resolution` trước khi đóng; chỉ cho máy về `Sẵn sàng` khi không còn sự cố mở (`Hình 6`) |
| `IncidentImpact` | `Attach()`, `MarkResumed()` | `IncidentService`: gắn danh sách phiên bị ảnh hưởng kèm `completed_qty_at_interruption`, cập nhật `resumed_at` hoặc `transferred_to_other` |
