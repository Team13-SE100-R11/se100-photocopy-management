# Sơ đồ logic toàn hệ thống (#20)

Ghép từ tài liệu thiết kế dữ liệu của 8 phân hệ. Mỗi phân hệ có mô tả chi tiết cột, ràng buộc, RLS và DDL trong tệp riêng.

| Phân hệ | Tài liệu | Issue | Số bảng | Trạng thái |
|---|---|---|---|---|
| Tài khoản, khách hàng, khiếu nại (`accounts`) | [accounts.md](accounts.md) | #12 | 10 | Đã thiết kế |
| Đơn in, tệp, cấu hình (`orders`) | [orders.md](orders.md) | #13 | 4 | Đã thiết kế |
| Bảng giá, báo giá, thanh toán (`pricing`) | [pricing.md](pricing.md) | #14 | 7 | Dự kiến theo sơ đồ lớp, chờ tài liệu chính thức |
| Hàng đợi, máy in, bảo trì (`printers`) | [printers.md](printers.md) | #15 | 9 | Dự kiến (trừ `printers` dùng chung), chờ tài liệu chính thức |
| Tiến trình in, sự cố (`production`) | [production.md](production.md) | #16 | 3 | Đã thiết kế |
| Giao nhận, thông báo (`delivery`) | [delivery.md](delivery.md) | #17 | 5 | Đã thiết kế |
| Vật tư, nhập kho (`inventory`) | [inventory.md](inventory.md) | #18 | 6 | Đã thiết kế |
| Chính sách, bản quyền, báo cáo (`reports`) | [reports.md](reports.md) | #19 | 7 | Đã thiết kế |

**Tổng:** 51 bảng, 121 khóa ngoại. Bảng dùng chung (#5): `roles`, `accounts`, `customers`, `printers`, `print_orders`.

## 1. Quy ước chung khi ghép

- Khóa chính `uuid`, mã nghiệp vụ hiển thị (`order_code`, `delivery_code`…) là cột riêng `UNIQUE`.
- Mọi khóa ngoại `ON DELETE RESTRICT`, trừ bảng con thuộc hẳn về bảng cha (`policy_rules`, `report_items`, `delivery_items`… dùng `CASCADE`).
- **Người thao tác luôn trỏ `accounts(id)`**, không trỏ `employees(id)` (chốt vướng mắc nêu ở `accounts.md` mục 4.2). Riêng `maintenance_schedules.assignee_id` và `operator_assignments.employee_id` trỏ `employees(id)` vì là người được giao việc, không phải người đăng nhập thao tác.
- Các khóa ngoại liên phân hệ ghi "nối khi ghép ở #20" trong từng tài liệu được thêm bằng một migration riêng `*_cross_module_fks.sql` sau khi tất cả bảng đã tạo, để các phân hệ tạo migration độc lập, không chờ nhau.
- Phân hệ khác nhau chỉ đọc dữ liệu của nhau qua service (`src/modules/<phân-hệ>/services`), không ghi thẳng vào bảng của phân hệ khác.

## 2. Sơ đồ quan hệ giữa các bảng

Hình tổng quát: [so-do/SoDoLogic_TongQuat.png](so-do/SoDoLogic_TongQuat.png). Hình chi tiết từng phân hệ (có cột): `so-do/SoDoLogic_<phân-hệ>.png`, sinh từ tệp `.puml` cùng tên.

```mermaid
erDiagram
    roles ||--o{ role_permissions : "role_id"
    permissions ||--o{ role_permissions : "permission_id"
    accounts ||--o{ role_permissions : "granted_by"
    roles ||--o{ accounts : "role_id"
    accounts ||--o{ employees : "account_id"
    accounts ||--o{ customers : "account_id"
    customers ||--o{ customer_care_requests : "customer_id"
    accounts ||--o{ customer_care_requests : "assigned_to"
    accounts ||--o{ customer_care_requests : "created_by"
    print_orders ||--o{ customer_care_requests : "order_id"
    customer_care_requests ||--o{ customer_care_interactions : "care_id"
    accounts ||--o{ customer_care_interactions : "actor_id"
    customers ||--o{ quality_claims : "customer_id"
    customer_care_requests ||--o{ quality_claims : "care_id"
    accounts ||--o{ quality_claims : "decided_by"
    print_orders ||--o{ quality_claims : "order_id"
    print_configs ||--o{ quality_claims : "config_id"
    print_orders ||--o{ quality_claims : "reprint_order_id"
    policy_applications ||--o{ quality_claims : "refund_application_id"
    customers ||--o{ print_orders : "customer_id"
    accounts ||--o{ print_orders : "created_by"
    accounts ||--o{ print_orders : "cancelled_by"
    print_orders ||--o{ print_files : "order_id"
    accounts ||--o{ print_files : "uploaded_by"
    print_orders ||--o{ print_configs : "order_id"
    print_files ||--o{ print_configs : "file_id"
    print_orders ||--o{ order_status_history : "order_id"
    accounts ||--o{ order_status_history : "changed_by"
    accounts ||--o{ price_versions : "created_by"
    price_versions ||--o{ price_rules : "price_version_id"
    print_orders ||--o{ quotes : "order_id"
    price_versions ||--o{ quotes : "price_version_id"
    accounts ||--o{ quotes : "created_by"
    quotes ||--o{ quote_lines : "quote_id"
    print_configs ||--o{ quote_lines : "config_id"
    price_rules ||--o{ quote_lines : "rule_id"
    print_orders ||--o{ payments : "order_id"
    quotes ||--o{ payments : "quote_id"
    invoices ||--o{ payments : "invoice_id"
    accounts ||--o{ payments : "received_by"
    print_orders ||--o{ invoices : "order_id"
    accounts ||--o{ invoices : "issued_by"
    print_orders ||--o{ refund_requests : "order_id"
    policy_applications ||--o{ refund_requests : "policy_application_id"
    payments ||--o{ refund_requests : "payment_id"
    accounts ||--o{ refund_requests : "requested_by"
    accounts ||--o{ refund_requests : "approved_by"
    print_queues ||--o{ queue_entries : "queue_id"
    print_orders ||--o{ queue_entries : "order_id"
    print_configs ||--o{ queue_entries : "config_id"
    printers ||--o{ queue_entries : "printer_id"
    queue_entries ||--o{ dispatch_logs : "entry_id"
    printers ||--o{ dispatch_logs : "from_printer_id"
    printers ||--o{ dispatch_logs : "to_printer_id"
    print_incidents ||--o{ dispatch_logs : "incident_id"
    accounts ||--o{ dispatch_logs : "actor_id"
    printers ||--o{ printer_status_history : "printer_id"
    accounts ||--o{ printer_status_history : "changed_by"
    printers ||--o{ maintenance_schedules : "printer_id"
    employees ||--o{ maintenance_schedules : "assignee_id"
    printers ||--o{ cartridge_installs : "printer_id"
    supplies ||--o{ cartridge_installs : "supply_id"
    accounts ||--o{ cartridge_installs : "installed_by"
    shifts ||--o{ operator_assignments : "shift_id"
    employees ||--o{ operator_assignments : "employee_id"
    printers ||--o{ operator_assignments : "printer_id"
    accounts ||--o{ operator_assignments : "assigned_by"
    accounts ||--o{ print_progresses : "operator_id"
    print_orders ||--o{ print_progresses : "order_id"
    print_configs ||--o{ print_progresses : "config_id"
    queue_entries ||--o{ print_progresses : "queue_entry_id"
    printers ||--o{ print_progresses : "printer_id"
    accounts ||--o{ print_incidents : "reported_by"
    accounts ||--o{ print_incidents : "handler_id"
    printers ||--o{ print_incidents : "printer_id"
    print_incidents ||--o{ incident_impacts : "incident_id"
    print_progresses ||--o{ incident_impacts : "progress_id"
    accounts ||--o{ deliveries : "delivered_by"
    print_orders ||--o{ deliveries : "order_id"
    deliveries ||--o{ delivery_items : "delivery_id"
    print_configs ||--o{ delivery_items : "config_id"
    customers ||--o{ notifications : "customer_id"
    print_orders ||--o{ notifications : "order_id"
    customers ||--o{ delivery_contact_logs : "customer_id"
    accounts ||--o{ delivery_contact_logs : "acted_by"
    print_orders ||--o{ delivery_contact_logs : "order_id"
    customers ||--o{ notification_outbox : "customer_id"
    print_orders ||--o{ notification_outbox : "order_id"
    suppliers ||--o{ supplies : "default_supplier_id"
    suppliers ||--o{ stock_receipts : "supplier_id"
    accounts ||--o{ stock_receipts : "received_by"
    accounts ||--o{ stock_receipts : "confirmed_by"
    stock_receipts ||--o{ stock_receipt_items : "receipt_id"
    supplies ||--o{ stock_receipt_items : "supply_id"
    supplies ||--o{ stock_movements : "supply_id"
    stock_receipts ||--o{ stock_movements : "receipt_id"
    print_orders ||--o{ stock_movements : "order_id"
    printers ||--o{ stock_movements : "printer_id"
    accounts ||--o{ stock_movements : "actor_id"
    print_progresses ||--o{ stock_movements : "progress_id"
    print_incidents ||--o{ stock_movements : "incident_id"
    supplies ||--o{ stock_alerts : "supply_id"
    accounts ||--o{ stock_alerts : "acknowledged_by"
    accounts ||--o{ business_policies : "issued_by"
    business_policies ||--o{ policy_rules : "policy_id"
    print_orders ||--o{ policy_applications : "order_id"
    business_policies ||--o{ policy_applications : "policy_id"
    accounts ||--o{ policy_applications : "confirmed_by"
    accounts ||--o{ restricted_materials : "created_by"
    print_orders ||--o{ copyright_reviews : "order_id"
    print_files ||--o{ copyright_reviews : "file_id"
    restricted_materials ||--o{ copyright_reviews : "material_id"
    accounts ||--o{ copyright_reviews : "reviewed_by"
    accounts ||--o{ copyright_reviews : "approved_by"
    accounts ||--o{ report_snapshots : "closed_by"
    report_snapshots ||--o{ report_items : "snapshot_id"
```

## 3. Danh sách khóa ngoại liên phân hệ

| Bảng | Cột | Trỏ tới | Từ phân hệ → đến phân hệ |
|---|---|---|---|
| `customer_care_requests` | `order_id` | `print_orders(id)` | `accounts` → `orders` |
| `quality_claims` | `order_id` | `print_orders(id)` | `accounts` → `orders` |
| `quality_claims` | `config_id` | `print_configs(id)` | `accounts` → `orders` |
| `quality_claims` | `reprint_order_id` | `print_orders(id)` | `accounts` → `orders` |
| `quality_claims` | `refund_application_id` | `policy_applications(id)` | `accounts` → `reports` |
| `print_orders` | `customer_id` | `customers(id)` | `orders` → `accounts` |
| `print_orders` | `created_by` | `accounts(id)` | `orders` → `accounts` |
| `print_orders` | `cancelled_by` | `accounts(id)` | `orders` → `accounts` |
| `print_files` | `uploaded_by` | `accounts(id)` | `orders` → `accounts` |
| `order_status_history` | `changed_by` | `accounts(id)` | `orders` → `accounts` |
| `price_versions` | `created_by` | `accounts(id)` | `pricing` → `accounts` |
| `quotes` | `order_id` | `print_orders(id)` | `pricing` → `orders` |
| `quotes` | `created_by` | `accounts(id)` | `pricing` → `accounts` |
| `quote_lines` | `config_id` | `print_configs(id)` | `pricing` → `orders` |
| `payments` | `order_id` | `print_orders(id)` | `pricing` → `orders` |
| `payments` | `received_by` | `accounts(id)` | `pricing` → `accounts` |
| `invoices` | `order_id` | `print_orders(id)` | `pricing` → `orders` |
| `invoices` | `issued_by` | `accounts(id)` | `pricing` → `accounts` |
| `refund_requests` | `order_id` | `print_orders(id)` | `pricing` → `orders` |
| `refund_requests` | `policy_application_id` | `policy_applications(id)` | `pricing` → `reports` |
| `refund_requests` | `requested_by` | `accounts(id)` | `pricing` → `accounts` |
| `refund_requests` | `approved_by` | `accounts(id)` | `pricing` → `accounts` |
| `queue_entries` | `order_id` | `print_orders(id)` | `printers` → `orders` |
| `queue_entries` | `config_id` | `print_configs(id)` | `printers` → `orders` |
| `dispatch_logs` | `incident_id` | `print_incidents(id)` | `printers` → `production` |
| `dispatch_logs` | `actor_id` | `accounts(id)` | `printers` → `accounts` |
| `printer_status_history` | `changed_by` | `accounts(id)` | `printers` → `accounts` |
| `maintenance_schedules` | `assignee_id` | `employees(id)` | `printers` → `accounts` |
| `cartridge_installs` | `supply_id` | `supplies(id)` | `printers` → `inventory` |
| `cartridge_installs` | `installed_by` | `accounts(id)` | `printers` → `accounts` |
| `operator_assignments` | `employee_id` | `employees(id)` | `printers` → `accounts` |
| `operator_assignments` | `assigned_by` | `accounts(id)` | `printers` → `accounts` |
| `print_progresses` | `operator_id` | `accounts(id)` | `production` → `accounts` |
| `print_progresses` | `order_id` | `print_orders(id)` | `production` → `orders` |
| `print_progresses` | `config_id` | `print_configs(id)` | `production` → `orders` |
| `print_progresses` | `queue_entry_id` | `queue_entries(id)` | `production` → `printers` |
| `print_progresses` | `printer_id` | `printers(id)` | `production` → `printers` |
| `print_incidents` | `reported_by` | `accounts(id)` | `production` → `accounts` |
| `print_incidents` | `handler_id` | `accounts(id)` | `production` → `accounts` |
| `print_incidents` | `printer_id` | `printers(id)` | `production` → `printers` |
| `deliveries` | `delivered_by` | `accounts(id)` | `delivery` → `accounts` |
| `deliveries` | `order_id` | `print_orders(id)` | `delivery` → `orders` |
| `delivery_items` | `config_id` | `print_configs(id)` | `delivery` → `orders` |
| `notifications` | `customer_id` | `customers(id)` | `delivery` → `accounts` |
| `notifications` | `order_id` | `print_orders(id)` | `delivery` → `orders` |
| `delivery_contact_logs` | `customer_id` | `customers(id)` | `delivery` → `accounts` |
| `delivery_contact_logs` | `acted_by` | `accounts(id)` | `delivery` → `accounts` |
| `delivery_contact_logs` | `order_id` | `print_orders(id)` | `delivery` → `orders` |
| `notification_outbox` | `customer_id` | `customers(id)` | `delivery` → `accounts` |
| `notification_outbox` | `order_id` | `print_orders(id)` | `delivery` → `orders` |
| `stock_receipts` | `received_by` | `accounts(id)` | `inventory` → `accounts` |
| `stock_receipts` | `confirmed_by` | `accounts(id)` | `inventory` → `accounts` |
| `stock_movements` | `order_id` | `print_orders(id)` | `inventory` → `orders` |
| `stock_movements` | `printer_id` | `printers(id)` | `inventory` → `printers` |
| `stock_movements` | `actor_id` | `accounts(id)` | `inventory` → `accounts` |
| `stock_movements` | `progress_id` | `print_progresses(id)` | `inventory` → `production` |
| `stock_movements` | `incident_id` | `print_incidents(id)` | `inventory` → `production` |
| `stock_alerts` | `acknowledged_by` | `accounts(id)` | `inventory` → `accounts` |
| `business_policies` | `issued_by` | `accounts(id)` | `reports` → `accounts` |
| `policy_applications` | `order_id` | `print_orders(id)` | `reports` → `orders` |
| `policy_applications` | `confirmed_by` | `accounts(id)` | `reports` → `accounts` |
| `restricted_materials` | `created_by` | `accounts(id)` | `reports` → `accounts` |
| `copyright_reviews` | `order_id` | `print_orders(id)` | `reports` → `orders` |
| `copyright_reviews` | `file_id` | `print_files(id)` | `reports` → `orders` |
| `copyright_reviews` | `reviewed_by` | `accounts(id)` | `reports` → `accounts` |
| `copyright_reviews` | `approved_by` | `accounts(id)` | `reports` → `accounts` |
| `report_snapshots` | `closed_by` | `accounts(id)` | `reports` → `accounts` |

## 4. Việc còn lại

- [ ] #14 (`pricing`): tài liệu chính thức cho 7 bảng; hiện lấy theo lớp `PriceVersion`, `PriceRule`, `Quote`, `QuoteLine`, `Payment`, `Invoice`, `RefundRequest`. `payments.external_txn_id` là mã giao dịch ngân hàng do nhân viên nhập (không có cổng thanh toán).
- [ ] #15 (`printers`): tài liệu chính thức cho hàng đợi, nhật ký điều phối, lịch sử trạng thái máy, bảo trì, hộp mực., ca làm việc và phân công máy theo ca.
- [ ] Migration `*_cross_module_fks.sql` sau khi các phân hệ có migration.
