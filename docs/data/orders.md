# Thiết kế dữ liệu phân hệ Đơn in, Tệp in, Cấu hình in (`orders`)

- **Issue:** #13 — Bảng phân hệ đơn in, tệp in, cấu hình in
- **Thuộc epic:** #11 — `[Phase 1][Data] Thiết kế dữ liệu từng phân hệ`
- **Phân hệ mã nguồn:** `src/modules/orders/` (GUI / BUS / DAO / DTO)
- **Hệ quản trị CSDL:** PostgreSQL trên Supabase (theo [ADR-001](../adr/ADR-001-chot-cong-nghe.md))
- **Liên quan:** #1, #5 (bảng dùng chung `print_orders`, `customers`, `accounts`), #12 (`accounts`), #14 (`pricing`), #15 (`printers`), #16 (`production`), #17 (`delivery`), #19 (`reports`), #20 (ghép sơ đồ logic), #64–#72, #147, #148

---

## 1. Phạm vi phân hệ và quyết định thiết kế trọng tâm

Phân hệ `orders` quản lý toàn bộ vòng đời đơn in (từ web hoặc tại quầy), danh sách tệp in (tải lên Supabase Storage hoặc dẫn link Google Drive / OneDrive), đếm số trang tài liệu (`PDF`, `DOCX`, `PPTX`), cấu hình in & gia công cho từng tệp, tạm dừng / hủy đơn theo quy tắc, tự động hủy đơn quá hạn 24 giờ và lịch sử chuyển trạng thái đơn hàng.

### 1.1. Danh sách bảng trong phân hệ

| STT | Tên bảng (PostgreSQL) | Lớp / Nguồn nghiệp vụ | Vai trò / Ghi chú |
| --- | --- | --- | --- |
| 1 | `print_orders` | `PrintOrder` *(bảng dùng chung `#5` + cột mở rộng `#13`)* | Đơn đặt in (web hoặc tại quầy), gắn mã `DH-YYMMDD-NNN` |
| 2 | `print_files` | `PrintFile` | Tệp in hoặc link ngoài (Drive/OneDrive) thuộc đơn in, lưu metadata Storage & số trang |
| 3 | `print_configs` | `PrintConfig` | Cấu hình in & gia công cho từng tệp (`ConfigId` được `#12`, `#14`, `#15`, `#16`, `#17` tham chiếu) |
| 4 | `order_status_history` | `OrderStatusHistory` | Nhật ký chuyển trạng thái đơn (`changed_by`, `change_source`, lý do; được `#12`, `#16` tham chiếu) |

### 1.2. Quyết định thiết kế trọng tâm

1. **Tương thích 100% với bảng dùng chung `print_orders` ở `#5` (PR `#154`):**
   - Migration nền `#5` (`supabase/migrations/20261117000000_shared_tables.sql`) đã tạo sẵn phần lõi của `public.print_orders` gồm: `id`, `order_code`, `customer_id`, `created_by`, `channel`, `status`, `is_priority`, `total_amount`, `due_at`, `note`, `cancelled_at`, `created_at`, `updated_at`.
   - Phân hệ `orders` **không tạo lại bảng `print_orders`**, mà mở rộng bằng `ALTER TABLE public.print_orders ADD COLUMN ...` cho các thuộc tính nghiệp vụ của `#64`–`#71` (`confirmed_at`, `cancel_reason`, `cancelled_by`, `is_paused`, `paused_at`, `pause_reason`, `auto_cancel_at`, `order_type`, `version`).
   - Giữ nguyên tập `status` ở `#5` (`'pending' | 'quoted' | 'confirmed' | 'queued' | 'printing' | 'completed' | 'delivered' | 'cancelled'`); trạng thái **tạm dừng** (`#69`) được quản lý bằng cờ `is_paused` (`paused_at`, `pause_reason`) để không làm vỡ ràng buộc `CHECK` và RLS `insert` đã khóa ở `#5`, đồng thời vẫn lưu nguyên trạng thái tiến độ trước khi tạm dừng.
2. **Hỗ trợ song song upload Supabase Storage và link Drive/OneDrive (`#66`, `#67`):**
   - Bảng `print_files` phân tách `source_type` (`'storage'` hoặc `'external_link'`):
     - Nếu `source_type = 'storage'`: bắt buộc có `storage_bucket`, `storage_path`, `file_size_bytes` (`<= 52.428.800` bytes, tức **≤ 50 MB**).
     - Nếu `source_type = 'external_link'`: bắt buộc có `external_url` (Google Drive / OneDrive), cho phép `file_size_bytes` để `NULL` nếu chưa xác định kích thước từ link ngoài.
   - Ràng buộc **tối đa 10 tệp / 1 đơn (`#66`)** được kiểm soát bằng trigger mức bảng trên `print_files` kết hợp kiểm tra ở `OrderService` (BUS) và phía client trước khi upload.
   - Cột `file_format`, `page_count`, `page_count_source` (`'auto' | 'manual_staff'`) phục vụ đếm số trang `PDF`, `DOCX`, `PPTX` (`#67`).
3. **Thống nhất `print_configs` làm đơn vị hạng mục chuẩn liên phân hệ (`#68`):**
   - Mỗi dòng `print_configs` gắn với một `order_id` và một `file_id` (một tệp có thể có nhiều cấu hình khác nhau, ví dụ trang 1–5 in màu, trang 6–20 in đen trắng).
   - Các phân hệ khác (`quality_claims.config_id` ở `#12`, `print_progresses.config_id` ở `#16`, `delivery_items.config_id` ở `#17`, báo giá `#14`, hàng đợi `#15`) đều tham chiếu thẳng tới `public.print_configs(id)`.
4. **Hỗ trợ tự hủy đơn chưa xác nhận sau 24 giờ (`#71`) và tra cứu đơn (`#70`):**
   - Khi tạo đơn ở trạng thái `pending` / `quoted`, hệ thống gán `auto_cancel_at = created_at + interval '24 hours'`; khi đơn được xác nhận (`confirmed_at IS NOT NULL`) thì xóa/vô hiệu hóa lịch tự hủy.
   - Khi cron/worker tự hủy đơn quá 24h, ghi `cancelled_by = NULL`, `change_source = 'system'` trong `order_status_history`.
   - Tra cứu đơn khách vãng lai (`#70`) thực hiện qua API server đối chiếu `print_orders.order_code` + `customers.phone` (không mở `SELECT` trực tiếp cho `anon`).

---

## 2. Mô tả chi tiết các bảng (theo mẫu #11)

---

### 2.1. Bảng `print_orders` *(Lớp `PrintOrder` — Bảng dùng chung `#5` + mở rộng `#13`)*

#### Phần A: Các cột lõi đã chốt trong migration dùng chung `#5`

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh đơn in (`OrderId`) |
| `order_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã đơn duy nhất theo định dạng `DH-YYMMDD-NNN` (`#65`, VD: `DH-261118-001`) |
| `customer_id` | `uuid` | `NOT NULL REFERENCES customers(id) ON DELETE RESTRICT` | Khách hàng đặt đơn (`#5` / `#12`) |
| `created_by` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản người tạo đơn (`NULL` nếu khách vãng lai tự đặt qua web; `accounts.id` nếu nhân viên tạo tại quầy hoặc khách đăng nhập) |
| `channel` | `varchar(20)` | `NOT NULL CHECK (channel IN ('online', 'counter'))` | Kênh đặt đơn: `online` (web) hoặc `counter` (tại quầy) |
| `status` | `varchar(20)` | `NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'quoted', 'confirmed', 'queued', 'printing', 'completed', 'delivered', 'cancelled'))` | Trạng thái vòng đời chính của đơn in |
| `is_priority` | `boolean` | `NOT NULL DEFAULT false` | Đánh dấu đơn ưu tiên (VD: đơn in lại do lỗi cửa hàng theo QĐ4 / `#97`) |
| `total_amount` | `numeric(12,0)` | `NOT NULL DEFAULT 0 CHECK (total_amount >= 0)` | Tổng tiền dự kiến/chốt của đơn (VNĐ), đồng bộ từ cấu hình/báo giá |
| `due_at` | `timestamptz` | `NULL` | Thời hạn khách hẹn nhận bài in |
| `note` | `text` | `NULL` | Ghi chú chung của khách hoặc nhân viên về đơn hàng |
| `cancelled_at` | `timestamptz` | `NULL` | Thời điểm hủy đơn (bắt buộc có khi `status = 'cancelled'`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo đơn |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

#### Phần B: Các cột nghiệp vụ phân hệ `orders` (`#13`) đề xuất mở rộng (`ALTER TABLE`)

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `order_type` | `varchar(20)` | `NOT NULL DEFAULT 'normal' CHECK (order_type IN ('normal', 'reprint'))` | Phân loại đơn: `normal` (đơn thường) hoặc `reprint` (đơn in lại từ khiếu nại `#12`) |
| `confirmed_at` | `timestamptz` | `NULL` | Thời điểm khách/nhân viên xác nhận đơn để đưa vào sản xuất |
| `auto_cancel_at` | `timestamptz` | `NULL` | Mốc tự động hủy sau 24h nếu đơn chưa xác nhận (`#71`) |
| `is_paused` | `boolean` | `NOT NULL DEFAULT false` | Cờ tạm dừng đơn theo quy tắc (`#69`) |
| `paused_at` | `timestamptz` | `NULL` | Thời điểm bắt đầu tạm dừng đơn |
| `pause_reason` | `text` | `NULL` | Lý do tạm dừng đơn (bắt buộc khi `is_paused = true`) |
| `cancelled_by` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản thực hiện hủy (`NULL` nếu khách vãng lai hủy có xác thực hoặc hệ thống tự hủy 24h) |
| `cancel_reason` | `text` | `NULL` | Lý do hủy đơn (bắt buộc khi `status = 'cancelled'`) |
| `version` | `integer` | `NOT NULL DEFAULT 1 CHECK (version >= 1)` | Khóa lạc quan chống cập nhật xung đột đồng thời giữa khách và nhân viên |

- **Ràng buộc mức bảng:**
  - `CHECK (order_code ~ '^DH-[0-9]{6}-[0-9]{3,}$')` — Đảm bảo đúng chuẩn sinh mã `DH-YYMMDD-NNN` (`#65`).
  - `CHECK (due_at IS NULL OR due_at >= created_at)` — Đã có ở `#5`.
  - `CHECK (status <> 'cancelled' OR cancelled_at IS NOT NULL)` — Đã có ở `#5`.
  - `CHECK (status <> 'cancelled' OR (cancel_reason IS NOT NULL AND length(btrim(cancel_reason)) > 0))` — Hủy đơn phải có lý do (`#69`, `#71`).
  - `CHECK (is_paused = false OR (paused_at IS NOT NULL AND pause_reason IS NOT NULL AND length(btrim(pause_reason)) > 0))` — Tạm dừng đơn phải ghi nhận thời điểm và lý do (`#69`).
  - `CHECK (confirmed_at IS NULL OR confirmed_at >= created_at)` — Thời điểm xác nhận không được trước thời điểm tạo đơn.

---

### 2.2. Bảng `print_files` *(Lớp `PrintFile`)*

Lưu danh sách tệp tài liệu tải lên Supabase Storage hoặc liên kết Drive/OneDrive thuộc từng đơn in (`#66`, `#67`).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh tệp in (`FileId`) |
| `file_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã tệp duy nhất theo QĐ1 (VD: `TF-261118-001`) |
| `order_id` | `uuid` | `NOT NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in sở hữu tệp (`#5`) |
| `source_type` | `varchar(20)` | `NOT NULL CHECK (source_type IN ('storage', 'external_link'))` | Nguồn tệp: `storage` (upload trực tiếp lên Supabase Storage) hoặc `external_link` (Drive/OneDrive) |
| `original_name` | `varchar(255)` | `NOT NULL CHECK (length(btrim(original_name)) > 0)` | Tên tệp gốc hiển thị cho khách và nhân viên |
| `file_format` | `varchar(20)` | `NOT NULL CHECK (file_format IN ('pdf', 'docx', 'pptx', 'image', 'other'))` | Định dạng tệp phục vụ nhận diện bộ đếm trang (`#67`) |
| `mime_type` | `varchar(150)` | `NULL` | MIME type thực tế của tệp (VD: `application/pdf`) |
| `file_size_bytes` | `bigint` | `NULL CHECK (file_size_bytes IS NULL OR (file_size_bytes > 0 AND file_size_bytes <= 52428800))` | Dung lượng tệp tính theo byte; tối đa **50 MB** (`52.428.800` bytes) theo `#66` |
| `storage_bucket` | `varchar(100)` | `NULL` | Tên bucket trên Supabase Storage (VD: `print-files`) |
| `storage_path` | `text` | `NULL` | Đường dẫn object trong Supabase Storage (unique khi khác `NULL`) |
| `external_url` | `text` | `NULL` | Đường dẫn Google Drive / OneDrive khi chọn nhập link ngoài (`#66`) |
| `page_count` | `integer` | `NULL CHECK (page_count IS NULL OR page_count > 0)` | Số trang tài liệu đếm được (`#67`; `NULL` nếu là link ngoài chưa kiểm tra thủ công) |
| `page_count_source` | `varchar(20)` | `NOT NULL DEFAULT 'auto' CHECK (page_count_source IN ('auto', 'manual_staff', 'customer_declared'))` | Nguồn xác định số trang: tự động từ parser PDF/DOCX/PPTX, nhân viên kiểm lại hoặc khách khai báo |
| `checksum_sha256` | `char(64)` | `NULL` | Mã băm SHA-256 kiểm tra toàn vẹn tệp |
| `uploaded_by` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản người tải tệp (`NULL` nếu khách vãng lai upload qua signed URL từ server) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm thêm tệp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc mức bảng & Trigger:**
  - `CHECK (source_type <> 'storage' OR (storage_bucket IS NOT NULL AND storage_path IS NOT NULL AND file_size_bytes IS NOT NULL))` — Upload lên Storage bắt buộc có bucket, path và dung lượng ≤ 50 MB.
  - `CHECK (source_type <> 'external_link' OR (external_url IS NOT NULL AND external_url ~* '^https?://'))` — Link ngoài bắt buộc là URL HTTP/HTTPS hợp lệ.
  - `CREATE UNIQUE INDEX uq_print_files_storage_path ON public.print_files (storage_bucket, storage_path) WHERE storage_path IS NOT NULL;` — Không ghi đè trùng đường dẫn object.
  - **Trigger `trg_print_files_max_per_order`:** Kiểm tra mỗi `order_id` không vượt quá **10 tệp** theo yêu cầu `#66`.

---

### 2.3. Bảng `print_configs` *(Lớp `PrintConfig`)*

Lưu thông số in và gia công chi tiết cho từng tệp (`#68`). Đây là thực thể hạng mục chuẩn được `accounts` (`#12`), `pricing` (`#14`), `printers` (`#15`), `production` (`#16`) và `delivery` (`#17`) tham chiếu trực tiếp.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh hạng mục cấu hình in (`ConfigId`) |
| `config_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã hạng mục duy nhất theo QĐ1 (VD: `CH-261118-001`) |
| `order_id` | `uuid` | `NOT NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in chứa hạng mục này (`#5`) |
| `file_id` | `uuid` | `NOT NULL REFERENCES print_files(id) ON DELETE RESTRICT` | Tệp tài liệu áp dụng cấu hình (`print_files`) |
| `paper_size` | `varchar(20)` | `NOT NULL DEFAULT 'A4' CHECK (paper_size IN ('A5', 'A4', 'A3', 'A2', 'A1', 'A0', 'custom'))` | Khổ giấy in (`A4`, `A3`, ...) |
| `print_side` | `varchar(20)` | `NOT NULL DEFAULT 'double' CHECK (print_side IN ('single', 'double'))` | Chế độ in: `single` (1 mặt) hoặc `double` (2 mặt) |
| `color_mode` | `varchar(20)` | `NOT NULL DEFAULT 'bw' CHECK (color_mode IN ('bw', 'color'))` | Chế độ màu: `bw` (trắng đen) hoặc `color` (in màu) |
| `paper_type` | `varchar(30)` | `NOT NULL DEFAULT 'normal' CHECK (paper_type IN ('normal', 'thick', 'glossy', 'decal', 'cardstock'))` | Loại giấy (thường, dày, bóng/couche, decal, bìa cứng) |
| `paper_gsm` | `smallint` | `NOT NULL DEFAULT 70 CHECK (paper_gsm > 0)` | Định lượng giấy (VD: `70`, `80`, `100`, `250` gsm) |
| `page_range` | `varchar(100)` | `NOT NULL DEFAULT 'all' CHECK (length(btrim(page_range)) > 0)` | Phạm vi trang cần in (VD: `'all'` hoặc `'1-10,15'`) |
| `pages_per_sheet` | `smallint` | `NOT NULL DEFAULT 1 CHECK (pages_per_sheet IN (1, 2, 4, 6, 8))` | Số trang gộp trên 1 mặt giấy (N-up) |
| `selected_page_count` | `integer` | `NOT NULL CHECK (selected_page_count > 0)` | Số trang thực tế được chọn in theo `page_range` (làm cơ sở tính giá & trừ giấy `#109`) |
| `copies` | `integer` | `NOT NULL DEFAULT 1 CHECK (copies > 0)` | Số bản sao / số cuốn cần in |
| `binding_type` | `varchar(30)` | `NOT NULL DEFAULT 'none' CHECK (binding_type IN ('none', 'staple', 'spiral', 'thermal', 'hardcover', 'booklet'))` | Kiểu đóng cuốn: không đóng, bấm kim, lò xo, keo nhiệt, bìa cứng, đóng tập |
| `cover_type` | `varchar(30)` | `NOT NULL DEFAULT 'none' CHECK (cover_type IN ('none', 'clear_plastic', 'colored_paper', 'laminated'))` | Loại bìa: không bìa, bìa kiếng, bìa màu, bìa cán màng |
| `finishing_options` | `jsonb` | `NOT NULL DEFAULT '{}'::jsonb` | Tùy chọn gia công bổ sung (ép plastic, đục lỗ, cắt xén, gấp...) |
| `unit_price` | `numeric(12,0)` | `NOT NULL DEFAULT 0 CHECK (unit_price >= 0)` | Đơn giá tham chiếu cho 1 bản cấu hình này (VNĐ) |
| `line_total` | `numeric(12,0)` | `NOT NULL DEFAULT 0 CHECK (line_total >= 0)` | Thành tiền của hạng mục (`#14` cập nhật khi tính báo giá) |
| `note` | `text` | `NULL` | Ghi chú riêng cho hạng mục gia công/in |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo cấu hình |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc bảo toàn liên kết tệp–đơn:**
  - `UNIQUE (order_id, id)` để có thể dùng hoặc kiểm tra ở tầng BUS rằng `print_files.order_id = print_configs.order_id` (trigger `trg_print_configs_same_order` đảm bảo `file_id` luôn thuộc cùng `order_id`).

---

### 2.4. Bảng `order_status_history` *(Lớp `OrderStatusHistory`)*

Ghi lại vết mọi lần chuyển trạng thái hoặc tạm dừng/tiếp tục của đơn in (`#69`, `#71`; khớp tham chiếu từ `#12` mục 4.2 và `#16` mục 7).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính bản ghi lịch sử |
| `order_id` | `uuid` | `NOT NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in thay đổi trạng thái (`#5`) |
| `from_status` | `varchar(20)` | `NULL` | Trạng thái trước đó (`NULL` khi vừa khởi tạo đơn) |
| `to_status` | `varchar(20)` | `NOT NULL CHECK (to_status IN ('pending', 'quoted', 'confirmed', 'queued', 'printing', 'completed', 'delivered', 'cancelled', 'paused', 'resumed'))` | Trạng thái mới hoặc sự kiện tạm dừng/tiếp tục |
| `changed_by` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản người thao tác (`#5`/`#12`; `NULL` nếu hệ thống tự hủy 24h hoặc khách vãng lai thao tác qua API) |
| `change_source` | `varchar(20)` | `NOT NULL CHECK (change_source IN ('customer', 'staff', 'admin', 'system'))` | Tác nhân kích hoạt thay đổi trạng thái |
| `reason` | `text` | `NULL` | Lý do/diễn giải kèm theo (bắt buộc khi hủy hoặc tạm dừng) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm chuyển trạng thái |

---

## 3. Sơ đồ logic phân hệ `orders` (Mermaid ERD)

```mermaid
erDiagram
    customers {
        uuid id PK
        varchar phone
    }
    accounts {
        uuid id PK
        varchar username
    }
    print_orders {
        uuid id PK
        varchar order_code UK
        uuid customer_id FK
        uuid created_by FK
        varchar channel
        varchar order_type
        varchar status
        boolean is_paused
        boolean is_priority
        numeric total_amount
        timestamptz auto_cancel_at
        uuid cancelled_by FK
        integer version
    }
    print_files {
        uuid id PK
        varchar file_code UK
        uuid order_id FK
        varchar source_type
        varchar original_name
        varchar file_format
        bigint file_size_bytes
        text storage_path
        text external_url
        integer page_count
        varchar page_count_source
        uuid uploaded_by FK
    }
    print_configs {
        uuid id PK
        varchar config_code UK
        uuid order_id FK
        uuid file_id FK
        varchar paper_size
        varchar print_side
        varchar color_mode
        varchar paper_type
        integer selected_page_count
        integer copies
        varchar binding_type
        varchar cover_type
        numeric line_total
    }
    order_status_history {
        uuid id PK
        uuid order_id FK
        varchar from_status
        varchar to_status
        uuid changed_by FK
        varchar change_source
        text reason
        timestamptz created_at
    }

    customers ||--o{ print_orders : "đặt đơn"
    accounts |o--o{ print_orders : "tạo / hủy"
    print_orders ||--o{ print_files : "gồm tối đa 10 tệp"
    print_orders ||--o{ print_configs : "chứa các hạng mục"
    print_files ||--o{ print_configs : "cấu hình in"
    print_orders ||--o{ order_status_history : "lưu vết trạng thái"
    accounts |o--o{ print_files : "tải lên"
    accounts |o--o{ order_status_history : "thực hiện đổi"
```

---

## 4. Ma trận khóa ngoại liên phân hệ (cho #20 & #5)

### 4.1. Khóa ngoại từ phân hệ `orders` (#13) trỏ ra ngoài

| Bảng nguồn (`orders`) | Cột FK | Bảng đích | Phân hệ / Issue | Bắt buộc (`NOT NULL`) | Chính sách xóa | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- |
| `print_orders` | `customer_id` | `customers(id)` | `#5` / `#12` (`accounts`) | `NOT NULL` | `ON DELETE RESTRICT` | Đã có trong migration `#5` |
| `print_orders` | `created_by` | `accounts(id)` | `#5` / `#12` (`accounts`) | `NULL` | `ON DELETE RESTRICT` | Đã có trong migration `#5` |
| `print_orders` | `cancelled_by` | `accounts(id)` | `#5` / `#12` (`accounts`) | `NULL` | `ON DELETE RESTRICT` | Cột mở rộng `#13` |
| `print_files` | `uploaded_by` | `accounts(id)` | `#5` / `#12` (`accounts`) | `NULL` | `ON DELETE RESTRICT` | Người upload tệp |
| `order_status_history` | `changed_by` | `accounts(id)` | `#5` / `#12` (`accounts`) | `NULL` | `ON DELETE RESTRICT` | Khớp mục 4.2 của `#12` |

### 4.2. Các phân hệ khác tham chiếu về `orders` (#5 & #13)

| Phân hệ / Issue | Bảng & Cột tham chiếu | Bảng đích tại `orders` | Ghi chú đồng bộ |
| --- | --- | --- | --- |
| `#12` (`accounts`) | `customer_care_requests.order_id`, `quality_claims.order_id`, `quality_claims.reprint_order_id` | `print_orders(id)` | Khớp `docs/data/accounts.md` |
| `#12` (`accounts`) | `quality_claims.config_id` | `print_configs(id)` | Khớp `docs/data/accounts.md` |
| `#14` (`pricing`) | `quotes.order_id`, `payments.order_id`, `invoices.order_id`, `refund_requests.order_id` | `print_orders(id)` | Báo giá, thanh toán, hoàn tiền |
| `#14` (`pricing`) | `quote_lines.config_id` | `print_configs(id)` | Chi tiết đơn giá từng cấu hình |
| `#15` (`printers`) | `queue_entries.order_id`, `queue_entries.config_id` | `print_orders(id)`, `print_configs(id)` | Đưa hạng mục vào hàng đợi máy in |
| `#16` (`production`) | `print_progresses.order_id`, `print_progresses.config_id` | `print_orders(id)`, `print_configs(id)` | Khớp `docs/data/production.md` |
| `#17` (`delivery`) | `deliveries.order_id`, `notifications.order_id`, `delivery_contact_logs.order_id`, `notification_outbox.order_id` | `print_orders(id)` | Khớp `docs/data/delivery.md` |
| `#17` (`delivery`) | `delivery_items.config_id` | `print_configs(id)` | Khớp `docs/data/delivery.md` |
| `#18` (`inventory`) | `stock_movements.order_id` *(tùy chọn truy vết)* | `print_orders(id)` | Khớp `docs/data/inventory.md` |
| `#19` (`reports`) | `copyright_reviews.order_id`, `copyright_reviews.file_id` | `print_orders(id)`, `print_files(id)` | Kiểm duyệt bản quyền tài liệu |

---

## 5. Thiết kế bảo mật & Row Level Security (phục vụ #59, #147 và QĐ9)

> Từ migration `20261230000000`, nhân viên và Admin chỉ **đọc** trực tiếp bốn bảng dưới. Mọi thao tác ghi đi qua API và RPC (`transition_print_order`, `record_order_payment`, hàng đợi in).

| Bảng | `admin` | `staff` | `customer` (đã đăng nhập) | Khách vãng lai (`anon`) |
| --- | --- | --- | --- | --- |
| `print_orders` | Toàn quyền | Toàn quyền đọc, tạo đơn tại quầy, cập nhật/tạm dừng/hủy theo quy tắc | Đọc đơn của mình, tạo đơn mới (`channel = 'online'`, `status = 'pending'`), sửa/hủy khi chưa vào in qua API kiểm tra quy tắc | Không truy vấn trực tiếp; tạo đơn & tra cứu qua Route Handler xác thực `order_code + phone` (`#70`) |
| `print_files` | Toàn quyền | Toàn quyền đọc, tải lên, cập nhật số trang | Đọc và thêm/xóa tệp cho đơn của chính mình khi đơn còn ở trạng thái cho phép sửa (`pending`, `quoted`) | Không truy vấn trực tiếp; upload qua signed URL cấp từ API server |
| `print_configs` | Toàn quyền | Toàn quyền đọc, thêm, sửa cấu hình trước khi vào sản xuất | Đọc và thêm/sửa cấu hình cho đơn của chính mình khi đơn chưa khóa sửa | Không truy vấn trực tiếp; thao tác qua API server |
| `order_status_history` | Toàn quyền đọc | Đọc tất cả, ghi log chuyển trạng thái | Chỉ đọc lịch sử của các đơn thuộc chính mình | Không truy vấn trực tiếp; xem mốc tiến trình qua API tra cứu `#70` |

---

## 6. Script SQL DDL tham khảo (PostgreSQL / Supabase)

> **Lưu ý khi tạo migration tiếp theo sau #5 (PR #154):**
> - Các bảng lõi `print_orders`, `customers`, `accounts` và hàm `public.set_updated_at()` đã có trong `supabase/migrations/20261117000000_shared_tables.sql`.
> - Script dưới đây dùng `ALTER TABLE public.print_orders` để bổ sung cột cho `#13` và tạo mới 3 bảng `print_files`, `print_configs`, `order_status_history`.

```sql
-- =============================================================================
-- PHÂN HỆ ORDERS (#13): ĐƠN IN, TỆP IN, CẤU HÌNH IN VÀ LỊCH SỬ TRẠNG THÁI
-- Hệ quản trị: PostgreSQL 15+ (Supabase)
-- Yêu cầu đã có migration #5 (public.print_orders, public.accounts, set_updated_at)
-- =============================================================================

-- 1. Mở rộng bảng dùng chung print_orders (#5 -> #13)
ALTER TABLE public.print_orders
  ADD COLUMN IF NOT EXISTS order_type varchar(20) NOT NULL DEFAULT 'normal'
    CHECK (order_type IN ('normal', 'reprint')),
  ADD COLUMN IF NOT EXISTS confirmed_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS auto_cancel_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS is_paused boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS paused_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS pause_reason text NULL,
  ADD COLUMN IF NOT EXISTS cancelled_by uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS cancel_reason text NULL,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1 CHECK (version >= 1);

ALTER TABLE public.print_orders
  ADD CONSTRAINT chk_print_orders_code_format
    CHECK (order_code ~ '^DH-[0-9]{6}-[0-9]{3,}$'),
  ADD CONSTRAINT chk_print_orders_cancel_reason_required
    CHECK (status <> 'cancelled' OR (cancel_reason IS NOT NULL AND length(btrim(cancel_reason)) > 0)),
  ADD CONSTRAINT chk_print_orders_pause_fields
    CHECK (is_paused = false OR (paused_at IS NOT NULL AND pause_reason IS NOT NULL AND length(btrim(pause_reason)) > 0)),
  ADD CONSTRAINT chk_print_orders_confirmed_after_created
    CHECK (confirmed_at IS NULL OR confirmed_at >= created_at);

CREATE INDEX IF NOT EXISTS idx_print_orders_auto_cancel
  ON public.print_orders (auto_cancel_at)
  WHERE status IN ('pending', 'quoted') AND auto_cancel_at IS NOT NULL;

-- 2. Bảng print_files
CREATE TABLE public.print_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_code varchar(30) NOT NULL UNIQUE,
  order_id uuid NOT NULL REFERENCES public.print_orders(id) ON DELETE RESTRICT,
  source_type varchar(20) NOT NULL CHECK (source_type IN ('storage', 'external_link')),
  original_name varchar(255) NOT NULL CHECK (length(btrim(original_name)) > 0),
  file_format varchar(20) NOT NULL CHECK (file_format IN ('pdf', 'docx', 'pptx', 'image', 'other')),
  mime_type varchar(150) NULL,
  file_size_bytes bigint NULL CHECK (
    file_size_bytes IS NULL OR (file_size_bytes > 0 AND file_size_bytes <= 52428800)
  ),
  storage_bucket varchar(100) NULL,
  storage_path text NULL,
  external_url text NULL,
  page_count integer NULL CHECK (page_count IS NULL OR page_count > 0),
  page_count_source varchar(20) NOT NULL DEFAULT 'auto' CHECK (
    page_count_source IN ('auto', 'manual_staff', 'customer_declared')
  ),
  checksum_sha256 char(64) NULL,
  uploaded_by uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_print_files_storage_required CHECK (
    source_type <> 'storage'
    OR (storage_bucket IS NOT NULL AND storage_path IS NOT NULL AND file_size_bytes IS NOT NULL)
  ),
  CONSTRAINT chk_print_files_external_url_required CHECK (
    source_type <> 'external_link'
    OR (external_url IS NOT NULL AND external_url ~* '^https?://')
  )
);

CREATE UNIQUE INDEX uq_print_files_storage_path
  ON public.print_files (storage_bucket, storage_path)
  WHERE storage_path IS NOT NULL;
CREATE INDEX idx_print_files_order_id ON public.print_files (order_id);

CREATE TRIGGER trg_print_files_updated_at
  BEFORE UPDATE ON public.print_files
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Giới hạn tối đa 10 tệp / 1 đơn (#66)
CREATE OR REPLACE FUNCTION public.enforce_max_files_per_order()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.print_files
  WHERE order_id = NEW.order_id;

  IF v_count >= 10 THEN
    RAISE EXCEPTION 'Mỗi đơn in chỉ được đính kèm tối đa 10 tệp (#66)';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_print_files_max_per_order
  BEFORE INSERT ON public.print_files
  FOR EACH ROW EXECUTE FUNCTION public.enforce_max_files_per_order();

-- 3. Bảng print_configs
CREATE TABLE public.print_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  config_code varchar(30) NOT NULL UNIQUE,
  order_id uuid NOT NULL REFERENCES public.print_orders(id) ON DELETE RESTRICT,
  file_id uuid NOT NULL REFERENCES public.print_files(id) ON DELETE RESTRICT,
  paper_size varchar(20) NOT NULL DEFAULT 'A4' CHECK (
    paper_size IN ('A5', 'A4', 'A3', 'A2', 'A1', 'A0', 'custom')
  ),
  print_side varchar(20) NOT NULL DEFAULT 'double' CHECK (print_side IN ('single', 'double')),
  color_mode varchar(20) NOT NULL DEFAULT 'bw' CHECK (color_mode IN ('bw', 'color')),
  paper_type varchar(30) NOT NULL DEFAULT 'normal' CHECK (
    paper_type IN ('normal', 'thick', 'glossy', 'decal', 'cardstock')
  ),
  paper_gsm smallint NOT NULL DEFAULT 70 CHECK (paper_gsm > 0),
  page_range varchar(100) NOT NULL DEFAULT 'all' CHECK (length(btrim(page_range)) > 0),
  pages_per_sheet smallint NOT NULL DEFAULT 1 CHECK (pages_per_sheet IN (1, 2, 4, 6, 8)),
  selected_page_count integer NOT NULL CHECK (selected_page_count > 0),
  copies integer NOT NULL DEFAULT 1 CHECK (copies > 0),
  binding_type varchar(30) NOT NULL DEFAULT 'none' CHECK (
    binding_type IN ('none', 'staple', 'spiral', 'thermal', 'hardcover', 'booklet')
  ),
  cover_type varchar(30) NOT NULL DEFAULT 'none' CHECK (
    cover_type IN ('none', 'clear_plastic', 'colored_paper', 'laminated')
  ),
  finishing_options jsonb NOT NULL DEFAULT '{}'::jsonb,
  unit_price numeric(12, 0) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  line_total numeric(12, 0) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
  note text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_print_configs_order_id ON public.print_configs (order_id);
CREATE INDEX idx_print_configs_file_id ON public.print_configs (file_id);

CREATE TRIGGER trg_print_configs_updated_at
  BEFORE UPDATE ON public.print_configs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Đảm bảo file_id trong print_configs thuộc đúng order_id
CREATE OR REPLACE FUNCTION public.validate_print_config_same_order()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_file_order_id uuid;
BEGIN
  SELECT order_id INTO v_file_order_id
  FROM public.print_files
  WHERE id = NEW.file_id;

  IF v_file_order_id IS DISTINCT FROM NEW.order_id THEN
    RAISE EXCEPTION 'Tệp in (%) không thuộc đơn in (%)', NEW.file_id, NEW.order_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_print_configs_same_order
  BEFORE INSERT OR UPDATE OF order_id, file_id ON public.print_configs
  FOR EACH ROW EXECUTE FUNCTION public.validate_print_config_same_order();

-- 4. Bảng order_status_history
CREATE TABLE public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.print_orders(id) ON DELETE RESTRICT,
  from_status varchar(20) NULL,
  to_status varchar(20) NOT NULL CHECK (
    to_status IN (
      'pending', 'quoted', 'confirmed', 'queued',
      'printing', 'completed', 'delivered', 'cancelled',
      'paused', 'resumed'
    )
  ),
  changed_by uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  change_source varchar(20) NOT NULL CHECK (change_source IN ('customer', 'staff', 'admin', 'system')),
  reason text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_status_history_order_created
  ON public.order_status_history (order_id, created_at DESC);
```

---

## 7. Ánh xạ phương thức phân tích sang tầng nghiệp vụ (tham chiếu cho #10, #64–#71)

| Lớp nghiệp vụ | Nghiệp vụ chính | Tương ứng trong `src/modules/orders/` |
| --- | --- | --- |
| `PrintOrder` | `Create()`, `Confirm()`, `Pause()`, `Resume()`, `Cancel()`, `LookupByCodeAndPhone()`, `AutoCancelExpired()` | `OrderService`: sinh mã `DH-YYMMDD-NNN` (`#65`), kiểm tra quy tắc cập nhật/tạm dừng/hủy (`#69`), tra cứu theo `order_code + phone` (`#70`), job tự hủy sau 24h (`#71`) và ghi `order_status_history` |
| `PrintFile` | `CreateUploadSignedUrl()`, `AttachFile()`, `AttachExternalLink()`, `CountPages()` | `OrderFileService`: kiểm tra ≤ 50 MB & tối đa 10 tệp (`#66`), đếm số trang `PDF`/`DOCX`/`PPTX` (`#67`) |
| `PrintConfig` | `UpsertConfig()`, `ValidateOptions()` | `PrintConfigService`: kiểm tra phạm vi trang so với `page_count`, lưu cấu hình in & gia công cho từng tệp (`#68`) |
