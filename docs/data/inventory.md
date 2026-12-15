# Thiết kế dữ liệu phân hệ Vật tư, Nhập kho (`inventory`)

- **Issue:** #18 — Bảng phân hệ vật tư, nhập kho
- **Thuộc epic:** #11 — `[Phase 1][Data] Thiết kế dữ liệu từng phân hệ`
- **Phân hệ mã nguồn:** `src/modules/inventory/` (GUI / BUS / DAO / DTO)
- **Hệ quản trị CSDL:** PostgreSQL trên Supabase (theo [ADR-001](../adr/ADR-001-chot-cong-nghe.md))
- **Liên quan:** #1, #5 (bảng dùng chung `accounts`, `printers`, `print_orders`), #12 (`accounts`), #13 (`orders`), #15 (`printers`), #16 (`production`), #20 (ghép sơ đồ logic), #106–#111, #147

---

## 1. Phạm vi phân hệ và quyết định thiết kế trọng tâm

Phân hệ `inventory` quản lý danh mục vật tư in ấn (giấy A4/A3/bìa, mực/toner, vật tư gia công như gáy lò xo, ghim, màng ép), nhà cung cấp (`#107`), phiếu nhập kho (`#108`), biến động xuất/trừ tồn kho theo số trang đã in và hao phí sự cố (`#109`, `#16`), cũng như cảnh báo tồn kho thấp (`#110`: giấy A4 ≤ 5 ream, giấy A3 ≤ 2 ream, toner sắp hết).

### 1.1. Danh sách bảng trong phân hệ

| STT | Tên bảng (PostgreSQL) | Lớp / Nguồn nghiệp vụ | Vai trò / Ghi chú |
| --- | --- | --- | --- |
| 1 | `suppliers` | `Supplier` (`#107`) | Danh mục nhà cung cấp vật tư, thông tin liên hệ |
| 2 | `supplies` | `Supply` (`#107`, `#110`) | Danh mục vật tư, đơn vị tính, quy đổi trang/đơn vị, tồn hiện tại & ngưỡng cảnh báo |
| 3 | `stock_receipts` | `StockReceipt` (`#108`) | Phiếu nhập kho từ nhà cung cấp (`received_by` khớp `accounts.md`) |
| 4 | `stock_receipt_items` | `StockReceiptItem` (`#108`) | Chi tiết từng dòng vật tư trong phiếu nhập kho |
| 5 | `stock_movements` | `StockMovement` (`#109`, `#16`) | Sổ cái biến động tồn kho (nhập kho, trừ theo phiên in, hao phí sự cố, điều chỉnh kiểm kê) |
| 6 | `stock_alerts` | `StockAlert` (`#110`) | Cảnh báo tồn kho dưới ngưỡng (`A4 <= 5 ream`, `A3 <= 2 ream`, toner sắp hết) |

### 1.2. Quyết định thiết kế trọng tâm

1. **Khớp tên bảng & khóa ngoại đã chốt với `#12` (`accounts`) và `#16` (`production`):**
   - `docs/data/accounts.md` mục 4.2 đã quy ước `stock_receipts.received_by` và `stock_movements.actor_id` tham chiếu `public.accounts(id)`.
   - `docs/data/production.md` mục 4.2 đã quy ước `stock_movements.incident_id` tham chiếu `public.print_incidents(id)` và trừ kho theo số bản đạt (`completed_qty`) + bản hỏng (`wasted_qty`) từ `print_progresses`.
   - Phân hệ `inventory` giữ nguyên các tên bảng và cột tham chiếu này để `#20` ghép sơ đồ logic và migration không phải đổi tên.
2. **Đơn vị lưu kho và quy đổi trang khi trừ tự động (`#109`, `#110`):**
   - Giấy in được quản lý tồn kho theo **ream** (`unit = 'ream'`, `conversion_pages_per_unit = 500` tờ/ream — hoặc `1000` mặt khi in 2 mặt) bằng kiểu `numeric(12,2)` để cộng/trừ chính xác phần lẻ ream khi trừ theo số tờ/trang đã in (VD: in 250 tờ = `-0.50` ream), đồng thời so sánh trực tiếp với ngưỡng cảnh báo **`A4 <= 5` ream**, **`A3 <= 2` ream** (`#110`).
   - Mực/toner quản lý theo **hộp/ống** (`unit = 'cartridge'`) hoặc định mức trang còn lại, với `conversion_pages_per_unit` biểu diễn sản lượng trang ước tính của 1 hộp mực để trừ hao mòn tỷ lệ và bật cảnh báo khi `current_qty <= min_threshold`.
3. **An toàn đồng thời & chống trừ kho lặp (`idempotency_key` + `version`):**
   - Khi nhiều máy in cùng hoàn tất phiên in hoặc cập nhật `completed_qty`, `supplies.version` dùng làm khóa lạc quan kết hợp hàm giao dịch cộng/trừ tồn nguyên tử (`current_qty >= 0`).
   - Cột `stock_movements.idempotency_key` (`UNIQUE`) chống việc trừ kho 2 lần cho cùng một lần chốt tiến độ `print_progresses` hoặc xác nhận `stock_receipts`.
4. **Cảnh báo tồn không phát sinh trùng (`#110`):**
   - Bảng `stock_alerts` dùng partial unique index trên `(supply_id)` với điều kiện `status IN ('open', 'acknowledged')` để mỗi vật tư tại một thời điểm chỉ có tối đa 1 cảnh báo đang mở; khi nhập kho đưa `current_qty > min_threshold` thì tự động chuyển cảnh báo sang `'resolved'`.

---

## 2. Mô tả chi tiết các bảng (theo mẫu #11)

---

### 2.1. Bảng `suppliers` *(Lớp `Supplier` — `#107`)*

Lưu danh sách nhà cung cấp giấy, mực và vật tư gia công cho tiệm photocopy.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh nhà cung cấp (`SupplierId`) |
| `supplier_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã nhà cung cấp duy nhất theo QĐ1 (VD: `NCC-001`) |
| `name` | `varchar(150)` | `NOT NULL CHECK (length(btrim(name)) > 0)` | Tên nhà cung cấp / công ty phân phối |
| `contact_name` | `varchar(120)` | `NULL` | Tên người liên hệ giao dịch |
| `phone` | `varchar(20)` | `NOT NULL CHECK (phone ~ '^(0|\+84)[0-9]{8,10}$')` | Số điện thoại liên hệ đặt hàng |
| `email` | `varchar(255)` | `NULL` | Email nhận đơn đặt hàng / hóa đơn |
| `address` | `text` | `NULL` | Địa chỉ kho hoặc văn phòng nhà cung cấp |
| `tax_code` | `varchar(30)` | `NULL` | Mã số thuế (nếu lấy hóa đơn) |
| `note` | `text` | `NULL` | Ghi chú điều khoản giao hàng / công nợ |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | Trạng thái còn hợp tác hay ngưng (không xóa bản ghi đã có phiếu nhập theo QĐ1) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

---

### 2.2. Bảng `supplies` *(Lớp `Supply` — `#107`, `#109`, `#110`)*

Lưu danh mục vật tư, số lượng tồn hiện tại và ngưỡng cảnh báo tồn kho tối thiểu.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh vật tư (`SupplyId`) |
| `supply_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã vật tư duy nhất theo QĐ1 (VD: `VT-A4-70`, `VT-A3-80`, `VT-TONER-RICOH`) |
| `name` | `varchar(150)` | `NOT NULL CHECK (length(btrim(name)) > 0)` | Tên vật tư (VD: `Giấy Double A A4 70gsm`) |
| `category` | `varchar(30)` | `NOT NULL CHECK (category IN ('paper', 'toner', 'binding', 'cover', 'other'))` | Nhóm vật tư: giấy, mực/toner, gáy/ghim đóng cuốn, bìa, khác |
| `paper_size` | `varchar(20)` | `NULL CHECK (paper_size IS NULL OR paper_size IN ('A5', 'A4', 'A3', 'A2', 'A1', 'A0', 'custom'))` | Khổ giấy áp dụng (bắt buộc khi `category = 'paper'`) |
| `unit` | `varchar(20)` | `NOT NULL CHECK (unit IN ('ream', 'sheet', 'cartridge', 'box', 'roll', 'piece'))` | Đơn vị tính tồn kho (`ream`, `tờ`, `hộp mực`, `hộp`, `cuộn`, `cái`) |
| `conversion_pages_per_unit` | `integer` | `NULL CHECK (conversion_pages_per_unit IS NULL OR conversion_pages_per_unit > 0)` | Số tờ/trang quy đổi trên 1 đơn vị tồn (VD: `500` tờ/ream, `15000` trang/hộp mực) phục vụ trừ kho `#109` |
| `current_qty` | `numeric(12,2)` | `NOT NULL DEFAULT 0 CHECK (current_qty >= 0)` | Số lượng tồn kho hiện tại, không được âm |
| `min_threshold` | `numeric(12,2)` | `NOT NULL DEFAULT 0 CHECK (min_threshold >= 0)` | Ngưỡng cảnh báo tồn thấp (`#110`: A4 = `5.00` ream, A3 = `2.00` ream, toner theo định mức) |
| `default_supplier_id` | `uuid` | `NULL REFERENCES suppliers(id) ON DELETE RESTRICT` | Nhà cung cấp ưu tiên mặc định khi cần nhập thêm |
| `unit_cost` | `numeric(12,0)` | `NOT NULL DEFAULT 0 CHECK (unit_cost >= 0)` | Đơn giá nhập tham khảo gần nhất (VNĐ) |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | Trạng thái còn sử dụng hay ngừng kinh doanh |
| `version` | `integer` | `NOT NULL DEFAULT 1 CHECK (version >= 1)` | Khóa lạc quan chống xung đột khi nhiều phiên in trừ tồn đồng thời |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc mức bảng:**
  - `CHECK (category <> 'paper' OR paper_size IS NOT NULL)` — Vật tư thuộc nhóm giấy bắt buộc khai báo `paper_size` để ánh xạ trừ kho theo `print_configs.paper_size` và kiểm tra ngưỡng `#110`.

---

### 2.3. Bảng `stock_receipts` *(Lớp `StockReceipt` — `#108`)*

Lưu thông tin phiếu nhập kho vật tư từ nhà cung cấp.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh phiếu nhập (`ReceiptId`) |
| `receipt_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã phiếu nhập duy nhất theo QĐ1 (VD: `NK-261118-001`) |
| `supplier_id` | `uuid` | `NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT` | Nhà cung cấp giao hàng (`suppliers`) |
| `received_by` | `uuid` | `NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản nhân viên lập/nhận hàng (`#5` / `#12`, khớp `accounts.md`) |
| `received_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm nhận hàng nhập kho |
| `status` | `varchar(20)` | `NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'cancelled'))` | Trạng thái phiếu: `draft` (nháp), `confirmed` (đã xác nhận & cộng tồn), `cancelled` (hủy) |
| `total_amount` | `numeric(14,0)` | `NOT NULL DEFAULT 0 CHECK (total_amount >= 0)` | Tổng giá trị phiếu nhập (VNĐ), bằng tổng `line_total` của `stock_receipt_items` |
| `invoice_number` | `varchar(60)` | `NULL` | Số hóa đơn / chứng từ giao hàng từ nhà cung cấp |
| `note` | `text` | `NULL` | Ghi chú nhập kho |
| `confirmed_by` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản người duyệt/chốt cộng tồn kho (`#5` / `#12`) |
| `confirmed_at` | `timestamptz` | `NULL` | Thời điểm chốt phiếu nhập |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo phiếu |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc mức bảng:**
  - `CHECK (status <> 'confirmed' OR (confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL))` — Chỉ khi xác nhận phiếu nhập mới phát sinh biến động `receipt_in` cộng tồn kho.
  - `CHECK (confirmed_at IS NULL OR confirmed_at >= received_at)` — Thời điểm chốt không được trước thời điểm nhận.

---

### 2.4. Bảng `stock_receipt_items` *(Lớp `StockReceiptItem` — `#108`)*

Lưu danh sách từng vật tư và đơn giá nhập trong một phiếu nhập kho.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính dòng chi tiết nhập |
| `receipt_id` | `uuid` | `NOT NULL REFERENCES stock_receipts(id) ON DELETE RESTRICT` | Phiếu nhập kho cha (`stock_receipts`) |
| `supply_id` | `uuid` | `NOT NULL REFERENCES supplies(id) ON DELETE RESTRICT` | Vật tư được nhập (`supplies`) |
| `quantity` | `numeric(12,2)` | `NOT NULL CHECK (quantity > 0)` | Số lượng nhập theo đơn vị của `supplies.unit` |
| `unit_cost` | `numeric(12,0)` | `NOT NULL CHECK (unit_cost >= 0)` | Đơn giá nhập tại thời điểm lập phiếu (VNĐ) |
| `line_total` | `numeric(14,0)` | `NOT NULL CHECK (line_total >= 0)` | Thành tiền dòng nhập (`quantity * unit_cost`) |
| `note` | `text` | `NULL` | Ghi chú riêng cho mặt hàng (VD: số lô mực) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm thêm dòng |

- **Ràng buộc mức bảng:**
  - `UNIQUE (receipt_id, supply_id)` — Mỗi vật tư xuất hiện tối đa 1 dòng trong cùng một phiếu nhập.

---

### 2.5. Bảng `stock_movements` *(Lớp `StockMovement` — `#109`, `#16`)*

Lưu sổ cái bất biến mọi lần tăng/giảm tồn kho để truy vết minh bạch: nhập kho, xuất theo số trang đã in (`completed_qty`), hao phí bản hỏng (`wasted_qty`), xuất vật tư do sự cố máy (`#16`) và điều chỉnh kiểm kê.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính bản ghi biến động kho |
| `movement_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã phiếu xuất/nhập/biến động (VD: `XK-261118-001`) |
| `supply_id` | `uuid` | `NOT NULL REFERENCES supplies(id) ON DELETE RESTRICT` | Vật tư biến động tồn (`supplies`) |
| `movement_type` | `varchar(30)` | `NOT NULL CHECK (movement_type IN ('receipt_in', 'print_out', 'waste_out', 'incident_out', 'manual_adjust'))` | Loại biến động: nhập từ phiếu (`receipt_in`), trừ theo trang in đạt (`print_out`), trừ trang hỏng (`waste_out`), hao phí sự cố (`incident_out`), điều chỉnh kiểm kê (`manual_adjust`) |
| `quantity_delta` | `numeric(12,2)` | `NOT NULL CHECK (quantity_delta <> 0)` | Số lượng thay đổi (`> 0` khi nhập/tăng, `< 0` khi xuất/trừ) |
| `qty_before` | `numeric(12,2)` | `NOT NULL CHECK (qty_before >= 0)` | Số lượng tồn ngay trước biến động |
| `qty_after` | `numeric(12,2)` | `NOT NULL CHECK (qty_after >= 0)` | Số lượng tồn ngay sau biến động |
| `receipt_id` | `uuid` | `NULL REFERENCES stock_receipts(id) ON DELETE RESTRICT` | Phiếu nhập nguồn nếu `movement_type = 'receipt_in'` |
| `order_id` | `uuid` | `NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in liên quan khi trừ vật tư theo đơn (`#5` / `#13`) |
| `progress_id` | `uuid` | `NULL REFERENCES print_progresses(id) ON DELETE RESTRICT` | Phiên in nguồn đã tiêu hao vật tư (`#16`, nối FK ở `#20`) |
| `incident_id` | `uuid` | `NULL REFERENCES print_incidents(id) ON DELETE RESTRICT` | Sự cố máy in phát sinh hao phí (`#16`, nối FK ở `#20`, khớp `production.md`) |
| `printer_id` | `uuid` | `NULL REFERENCES printers(id) ON DELETE RESTRICT` | Máy in tiêu thụ vật tư (`#5` / `#15`) |
| `actor_id` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản nhân viên/Admin thực hiện (`#5` / `#12`, khớp `accounts.md`) |
| `idempotency_key` | `varchar(150)` | `NULL UNIQUE` | Khóa chống trừ kho lặp lại cho cùng một sự kiện cập nhật tiến độ hoặc chốt phiếu |
| `note` | `text` | `NULL` | Diễn giải biến động (VD: số trang đã trừ, lý do kiểm kê) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm ghi nhận biến động |

- **Ràng buộc mức bảng:**
  - `CHECK (qty_after = qty_before + quantity_delta)` — Đảm bảo cân bằng số học tồn kho trước và sau giao dịch.
  - `CHECK (movement_type <> 'receipt_in' OR (receipt_id IS NOT NULL AND quantity_delta > 0))` — Biến động nhập kho phải gắn `receipt_id` và tăng tồn.
  - `CHECK (movement_type NOT IN ('print_out', 'waste_out', 'incident_out') OR quantity_delta < 0)` — Biến động xuất/hao phí phải làm giảm tồn.
  - `CHECK (movement_type <> 'incident_out' OR incident_id IS NOT NULL)` — Xuất hao phí do sự cố phải gắn `incident_id` (`#16`).

---

### 2.6. Bảng `stock_alerts` *(Lớp `StockAlert` — `#110`)*

Lưu cảnh báo khi tồn kho chạm hoặc xuống dưới ngưỡng quy định (`A4 <= 5 ream`, `A3 <= 2 ream`, toner sắp hết).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính cảnh báo tồn kho |
| `supply_id` | `uuid` | `NOT NULL REFERENCES supplies(id) ON DELETE RESTRICT` | Vật tư đang ở mức tồn thấp (`supplies`) |
| `alert_level` | `varchar(20)` | `NOT NULL CHECK (alert_level IN ('low', 'critical', 'out_of_stock'))` | Mức cảnh báo: `low` (dưới ngưỡng), `critical` (cận kề hết), `out_of_stock` (bằng 0) |
| `qty_at_alert` | `numeric(12,2)` | `NOT NULL CHECK (qty_at_alert >= 0)` | Số lượng tồn tại thời điểm phát sinh cảnh báo |
| `threshold_at_alert` | `numeric(12,2)` | `NOT NULL CHECK (threshold_at_alert >= 0)` | Ngưỡng `min_threshold` tại thời điểm cảnh báo |
| `status` | `varchar(20)` | `NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved'))` | Trạng thái cảnh báo: `open` (chưa xem), `acknowledged` (đã ghi nhận/đang đặt hàng), `resolved` (đã nhập bổ sung vượt ngưỡng) |
| `acknowledged_by` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Nhân viên/Admin xác nhận đã tiếp nhận cảnh báo (`#5` / `#12`) |
| `acknowledged_at` | `timestamptz` | `NULL` | Thời điểm tiếp nhận cảnh báo |
| `resolved_at` | `timestamptz` | `NULL` | Thời điểm đóng cảnh báo sau khi nhập kho bổ sung |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm phát sinh cảnh báo |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc & Chỉ mục chống trùng:**
  - `CREATE UNIQUE INDEX uq_stock_alerts_active_supply ON public.stock_alerts (supply_id) WHERE status IN ('open', 'acknowledged');` — Mỗi vật tư chỉ có tối đa 1 cảnh báo chưa xử lý xong tại cùng thời điểm.
  - `CHECK (status <> 'acknowledged' OR (acknowledged_by IS NOT NULL AND acknowledged_at IS NOT NULL))`
  - `CHECK (status <> 'resolved' OR resolved_at IS NOT NULL)`

---

## 3. Sơ đồ logic phân hệ `inventory` (Mermaid ERD)

```mermaid
erDiagram
    accounts {
        uuid id PK
        varchar username
    }
    printers {
        uuid id PK
        varchar code
    }
    print_orders {
        uuid id PK
        varchar order_code
    }
    print_progresses {
        uuid id PK
        varchar progress_code
    }
    print_incidents {
        uuid id PK
        varchar incident_code
    }
    suppliers {
        uuid id PK
        varchar supplier_code UK
        varchar name
        varchar phone
        boolean is_active
    }
    supplies {
        uuid id PK
        varchar supply_code UK
        varchar name
        varchar category
        varchar paper_size
        varchar unit
        integer conversion_pages_per_unit
        numeric current_qty
        numeric min_threshold
        uuid default_supplier_id FK
        integer version
    }
    stock_receipts {
        uuid id PK
        varchar receipt_code UK
        uuid supplier_id FK
        uuid received_by FK
        varchar status
        numeric total_amount
        uuid confirmed_by FK
    }
    stock_receipt_items {
        uuid id PK
        uuid receipt_id FK
        uuid supply_id FK
        numeric quantity
        numeric unit_cost
        numeric line_total
    }
    stock_movements {
        uuid id PK
        varchar movement_code UK
        uuid supply_id FK
        varchar movement_type
        numeric quantity_delta
        numeric qty_before
        numeric qty_after
        uuid receipt_id FK
        uuid order_id FK
        uuid progress_id FK
        uuid incident_id FK
        uuid printer_id FK
        uuid actor_id FK
        varchar idempotency_key UK
    }
    stock_alerts {
        uuid id PK
        uuid supply_id FK
        varchar alert_level
        numeric qty_at_alert
        numeric threshold_at_alert
        varchar status
        uuid acknowledged_by FK
    }

    suppliers |o--o{ supplies : "cung cấp mặc định"
    suppliers ||--o{ stock_receipts : "giao hàng"
    accounts ||--o{ stock_receipts : "lập / chốt phiếu"
    stock_receipts ||--o{ stock_receipt_items : "gồm chi tiết"
    supplies ||--o{ stock_receipt_items : "được nhập"
    supplies ||--o{ stock_movements : "ghi nhận biến động"
    stock_receipts |o--o{ stock_movements : "tăng tồn từ phiếu"
    print_orders |o--o{ stock_movements : "tiêu hao theo đơn"
    print_progresses |o--o{ stock_movements : "trừ theo phiên in"
    print_incidents |o--o{ stock_movements : "hao phí sự cố"
    printers |o--o{ stock_movements : "máy tiêu thụ"
    accounts |o--o{ stock_movements : "thực hiện"
    supplies ||--o{ stock_alerts : "cảnh báo dưới ngưỡng"
    accounts |o--o{ stock_alerts : "xác nhận cảnh báo"
```

---

## 4. Ma trận khóa ngoại liên phân hệ (cho #20 & #5)

### 4.1. Khóa ngoại từ phân hệ `inventory` (#18) trỏ ra ngoài

| Bảng nguồn (`inventory`) | Cột FK | Bảng đích | Phân hệ / Issue | Bắt buộc (`NOT NULL`) | Chính sách xóa | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- |
| `stock_receipts` | `supplier_id` | `suppliers(id)` | `#18` (nội bộ) | `NOT NULL` | `ON DELETE RESTRICT` | Nhà cung cấp |
| `stock_receipts` | `received_by` | `accounts(id)` | `#5` / `#12` (`accounts`) | `NOT NULL` | `ON DELETE RESTRICT` | Khớp mục 4.2 của `accounts.md` |
| `stock_receipts` | `confirmed_by` | `accounts(id)` | `#5` / `#12` (`accounts`) | `NULL` | `ON DELETE RESTRICT` | Người duyệt chốt phiếu nhập |
| `stock_movements` | `receipt_id` | `stock_receipts(id)` | `#18` (nội bộ) | `NULL` | `ON DELETE RESTRICT` | Phiếu nhập nguồn |
| `stock_movements` | `order_id` | `print_orders(id)` | `#5` / `#13` (`orders`) | `NULL` | `ON DELETE RESTRICT` | Đơn in tiêu hao vật tư |
| `stock_movements` | `progress_id` | `print_progresses(id)` | `#16` (`production`) | `NULL` | `ON DELETE RESTRICT` | Phiên in nguồn (`#109`), nối FK khi ghép ở `#20` |
| `stock_movements` | `incident_id` | `print_incidents(id)` | `#16` (`production`) | `NULL` | `ON DELETE RESTRICT` | Khớp mục 4.2 của `production.md`, nối FK khi ghép ở `#20` |
| `stock_movements` | `printer_id` | `printers(id)` | `#5` / `#15` (`printers`) | `NULL` | `ON DELETE RESTRICT` | Máy in sử dụng mực/giấy |
| `stock_movements` | `actor_id` | `accounts(id)` | `#5` / `#12` (`accounts`) | `NULL` | `ON DELETE RESTRICT` | Khớp mục 4.2 của `accounts.md` |
| `stock_alerts` | `acknowledged_by` | `accounts(id)` | `#5` / `#12` (`accounts`) | `NULL` | `ON DELETE RESTRICT` | Người tiếp nhận cảnh báo tồn thấp |

### 4.2. Tương tác với các phân hệ khác

- **Với `#16` (`production`):** `ProgressService` khi cập nhật `completed_qty` / `wasted_qty` hoặc đóng `print_incidents` gọi `InventoryService.deductByPrintProgress()` (truyền `idempotency_key`) để trừ giấy/toner tương ứng và tự động tạo `stock_alerts` nếu tồn xuống dưới `min_threshold`.
- **Với `#15` (`printers`):** Khi thay hộp mực/linh kiện máy in (`cartridge_installs`), có thể ghi nhận biến động xuất kho qua `InventoryService` kèm `printer_id`.
- **Với `#19` (`reports`):** Thống kê chi phí nhập kho (`stock_receipts`) và lượng tiêu hao/hao hụt vật tư (`stock_movements`) phục vụ báo cáo tài chính, vận hành.

---

## 5. Thiết kế bảo mật & Row Level Security (phục vụ #59, #147 và QĐ9)

Kho vật tư là dữ liệu vận hành nội bộ của cửa hàng; khách hàng và khách vãng lai không có quyền truy cập bất kỳ bảng nào trong phân hệ `inventory`.

| Bảng | `admin` | `staff` | `customer` | Khách vãng lai (`anon`) |
| --- | --- | --- | --- | --- |
| `suppliers`, `supplies` | Toàn quyền đọc, thêm, sửa, ngừng hoạt động | Đọc danh mục, thêm/sửa vật tư & nhà cung cấp theo phân quyền | Không truy cập | Không truy cập |
| `stock_receipts`, `stock_receipt_items` | Toàn quyền (gồm duyệt/hủy phiếu) | Đọc, tạo phiếu nhập (`draft`), xác nhận nhập kho theo quyền | Không truy cập | Không truy cập |
| `stock_movements` | Toàn quyền đọc; chỉ ghi qua giao dịch BUS / RPC chuẩn (không sửa/xóa lịch sử) | Đọc lịch sử xuất nhập; ghi biến động qua BUS (`print_out`, `waste_out`, `incident_out`) | Không truy cập | Không truy cập |
| `stock_alerts` | Toàn quyền đọc, xác nhận cảnh báo | Đọc và xác nhận đã tiếp nhận cảnh báo (`acknowledged`) | Không truy cập | Không truy cập |

---

## 6. Script SQL DDL tham khảo (PostgreSQL / Supabase)

> **Lưu ý khi ghép tại #20:**
> - Các cột `received_by`, `confirmed_by`, `actor_id`, `acknowledged_by` tham chiếu `public.accounts(id)`; `order_id`, `printer_id` tham chiếu `public.print_orders(id)`, `public.printers(id)` (đều đã có trong migration `#5`).
> - Các cột `progress_id` (`#16` `print_progresses`) và `incident_id` (`#16` `print_incidents`) sẽ thêm ràng buộc `FOREIGN KEY` sau khi migration của `#16` được chạy trong `#20`.

```sql
-- =============================================================================
-- PHÂN HỆ INVENTORY (#18): VẬT TƯ, NHÀ CUNG CẤP, NHẬP KHO & BIẾN ĐỘNG TỒN
-- Hệ quản trị: PostgreSQL 15+ (Supabase)
-- =============================================================================

-- 1. Bảng suppliers
CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_code varchar(30) NOT NULL UNIQUE,
  name varchar(150) NOT NULL CHECK (length(btrim(name)) > 0),
  contact_name varchar(120) NULL,
  phone varchar(20) NOT NULL CHECK (phone ~ '^(0|\+84)[0-9]{8,10}$'),
  email varchar(255) NULL,
  address text NULL,
  tax_code varchar(30) NULL,
  note text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Bảng supplies
CREATE TABLE public.supplies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supply_code varchar(30) NOT NULL UNIQUE,
  name varchar(150) NOT NULL CHECK (length(btrim(name)) > 0),
  category varchar(30) NOT NULL CHECK (category IN ('paper', 'toner', 'binding', 'cover', 'other')),
  paper_size varchar(20) NULL CHECK (
    paper_size IS NULL OR paper_size IN ('A5', 'A4', 'A3', 'A2', 'A1', 'A0', 'custom')
  ),
  unit varchar(20) NOT NULL CHECK (unit IN ('ream', 'sheet', 'cartridge', 'box', 'roll', 'piece')),
  conversion_pages_per_unit integer NULL CHECK (
    conversion_pages_per_unit IS NULL OR conversion_pages_per_unit > 0
  ),
  current_qty numeric(12, 2) NOT NULL DEFAULT 0 CHECK (current_qty >= 0),
  min_threshold numeric(12, 2) NOT NULL DEFAULT 0 CHECK (min_threshold >= 0),
  default_supplier_id uuid NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  unit_cost numeric(12, 0) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  is_active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_supplies_paper_size_required CHECK (
    category <> 'paper' OR paper_size IS NOT NULL
  )
);

CREATE INDEX idx_supplies_category_active ON public.supplies (category, is_active);
CREATE INDEX idx_supplies_low_stock ON public.supplies (is_active, current_qty, min_threshold);

CREATE TRIGGER trg_supplies_updated_at
  BEFORE UPDATE ON public.supplies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Bảng stock_receipts
CREATE TABLE public.stock_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_code varchar(30) NOT NULL UNIQUE,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  received_by uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  received_at timestamptz NOT NULL DEFAULT now(),
  status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'cancelled')),
  total_amount numeric(14, 0) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  invoice_number varchar(60) NULL,
  note text NULL,
  confirmed_by uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  confirmed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_stock_receipts_confirmed_fields CHECK (
    status <> 'confirmed' OR (confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL)
  ),
  CONSTRAINT chk_stock_receipts_confirmed_after_received CHECK (
    confirmed_at IS NULL OR confirmed_at >= received_at
  )
);

CREATE INDEX idx_stock_receipts_supplier_date ON public.stock_receipts (supplier_id, received_at DESC);
CREATE INDEX idx_stock_receipts_status ON public.stock_receipts (status, received_at DESC);

CREATE TRIGGER trg_stock_receipts_updated_at
  BEFORE UPDATE ON public.stock_receipts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Bảng stock_receipt_items
CREATE TABLE public.stock_receipt_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id uuid NOT NULL REFERENCES public.stock_receipts(id) ON DELETE RESTRICT,
  supply_id uuid NOT NULL REFERENCES public.supplies(id) ON DELETE RESTRICT,
  quantity numeric(12, 2) NOT NULL CHECK (quantity > 0),
  unit_cost numeric(12, 0) NOT NULL CHECK (unit_cost >= 0),
  line_total numeric(14, 0) NOT NULL CHECK (line_total >= 0),
  note text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_stock_receipt_items_receipt_supply UNIQUE (receipt_id, supply_id)
);

CREATE INDEX idx_stock_receipt_items_supply_id ON public.stock_receipt_items (supply_id);

-- 5. Bảng stock_movements
-- Ghi chú: progress_id -> public.print_progresses(id) và incident_id -> public.print_incidents(id)
-- sẽ nối FOREIGN KEY sau khi bảng của #16 được khởi tạo trong #20.
CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movement_code varchar(30) NOT NULL UNIQUE,
  supply_id uuid NOT NULL REFERENCES public.supplies(id) ON DELETE RESTRICT,
  movement_type varchar(30) NOT NULL CHECK (
    movement_type IN ('receipt_in', 'print_out', 'waste_out', 'incident_out', 'manual_adjust')
  ),
  quantity_delta numeric(12, 2) NOT NULL CHECK (quantity_delta <> 0),
  qty_before numeric(12, 2) NOT NULL CHECK (qty_before >= 0),
  qty_after numeric(12, 2) NOT NULL CHECK (qty_after >= 0),
  receipt_id uuid NULL REFERENCES public.stock_receipts(id) ON DELETE RESTRICT,
  order_id uuid NULL REFERENCES public.print_orders(id) ON DELETE RESTRICT,
  progress_id uuid NULL,
  incident_id uuid NULL,
  printer_id uuid NULL REFERENCES public.printers(id) ON DELETE RESTRICT,
  actor_id uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  idempotency_key varchar(150) NULL UNIQUE,
  note text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_stock_movements_balance CHECK (qty_after = qty_before + quantity_delta),
  CONSTRAINT chk_stock_movements_receipt_in CHECK (
    movement_type <> 'receipt_in' OR (receipt_id IS NOT NULL AND quantity_delta > 0)
  ),
  CONSTRAINT chk_stock_movements_outbound_negative CHECK (
    movement_type NOT IN ('print_out', 'waste_out', 'incident_out') OR quantity_delta < 0
  ),
  CONSTRAINT chk_stock_movements_incident_required CHECK (
    movement_type <> 'incident_out' OR incident_id IS NOT NULL
  )
);

CREATE INDEX idx_stock_movements_supply_created ON public.stock_movements (supply_id, created_at DESC);
CREATE INDEX idx_stock_movements_progress_id ON public.stock_movements (progress_id) WHERE progress_id IS NOT NULL;
CREATE INDEX idx_stock_movements_incident_id ON public.stock_movements (incident_id) WHERE incident_id IS NOT NULL;

-- 6. Bảng stock_alerts
CREATE TABLE public.stock_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supply_id uuid NOT NULL REFERENCES public.supplies(id) ON DELETE RESTRICT,
  alert_level varchar(20) NOT NULL CHECK (alert_level IN ('low', 'critical', 'out_of_stock')),
  qty_at_alert numeric(12, 2) NOT NULL CHECK (qty_at_alert >= 0),
  threshold_at_alert numeric(12, 2) NOT NULL CHECK (threshold_at_alert >= 0),
  status varchar(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  acknowledged_by uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  acknowledged_at timestamptz NULL,
  resolved_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_stock_alerts_ack_fields CHECK (
    status <> 'acknowledged' OR (acknowledged_by IS NOT NULL AND acknowledged_at IS NOT NULL)
  ),
  CONSTRAINT chk_stock_alerts_resolved_fields CHECK (
    status <> 'resolved' OR resolved_at IS NOT NULL
  )
);

CREATE UNIQUE INDEX uq_stock_alerts_active_supply
  ON public.stock_alerts (supply_id)
  WHERE status IN ('open', 'acknowledged');
CREATE INDEX idx_stock_alerts_status_created ON public.stock_alerts (status, created_at DESC);

CREATE TRIGGER trg_stock_alerts_updated_at
  BEFORE UPDATE ON public.stock_alerts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
```

---

## 7. Ánh xạ phương thức phân tích sang tầng nghiệp vụ (tham chiếu cho #10, #106–#110)

| Lớp nghiệp vụ | Nghiệp vụ chính | Tương ứng trong `src/modules/inventory/` |
| --- | --- | --- |
| `Supplier`, `Supply` | `ListSupplies()`, `UpsertSupply()`, `UpsertSupplier()` | `SupplyService`, `SupplierService`: quản lý danh mục vật tư, ngưỡng tồn mặc định (`A4 <= 5 ream`, `A3 <= 2 ream`) và nhà cung cấp (`#107`) |
| `StockReceipt` | `CreateDraft()`, `ConfirmReceipt()`, `CancelReceipt()` | `StockReceiptService`: lập phiếu nhập, xác nhận cộng tồn nguyên tử vào `supplies.current_qty`, ghi `stock_movements` (`receipt_in`) và tự đóng cảnh báo `stock_alerts` nếu tồn vượt ngưỡng (`#108`) |
| `StockMovement` | `DeductByPrintProgress()`, `DeductByIncident()`, `ManualAdjust()` | `InventoryService`: quy đổi số trang đã in đạt + bản hỏng sang lượng giấy/toner cần trừ (`#109`), chống trừ lặp bằng `idempotency_key` & `version`, ghi nhận hao phí sự cố (`#16`) |
| `StockAlert` | `EvaluateThreshold()`, `AcknowledgeAlert()` | `StockAlertService`: đánh giá tồn kho ngay sau mỗi lần trừ kho; bật cảnh báo A4 ≤ 5 ream, A3 ≤ 2 ream, toner dưới ngưỡng (`#110`) |
