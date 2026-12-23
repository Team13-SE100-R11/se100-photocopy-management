# Sơ đồ thành phần theo phân hệ (#145)

```mermaid
flowchart LR
  accounts["accounts\nTài khoản, khách hàng, khiếu nại"]
  orders["orders\nĐơn in, tệp, cấu hình"]
  pricing["pricing\nBảng giá, báo giá, thanh toán"]
  printers["printers\nHàng đợi, máy in, bảo trì"]
  production["production\nTiến trình in, sự cố"]
  delivery["delivery\nGiao nhận, thông báo"]
  inventory["inventory\nVật tư, nhập kho"]
  reports["reports\nChính sách, bản quyền, báo cáo"]

  orders --> accounts
  pricing --> orders
  pricing --> reports
  printers --> orders
  production --> orders
  production --> printers
  production --> inventory
  delivery --> orders
  delivery --> pricing
  delivery --> accounts
  inventory --> printers
  reports --> orders
  reports --> pricing
```

Mũi tên `A --> B` nghĩa là A đọc hoặc gọi service của B.

## Trách nhiệm từng phân hệ

| Phân hệ | Sở hữu bảng | Việc chính | Tài liệu dữ liệu |
| --- | --- | --- | --- |
| `accounts` | `roles`, `permissions`, `role_permissions`, `accounts`, `employees`, `customers`, `customer_care_*`, `quality_claims`, `phone_otp_verifications` | Đăng nhập, phân quyền, hồ sơ khách, hỗ trợ, khiếu nại | [accounts.md](../data/accounts.md) |
| `orders` | `print_orders`, `print_files`, `print_configs`, `order_status_history` | Tạo, sửa, hủy đơn; tệp và cấu hình in | [orders.md](../data/orders.md) |
| `pricing` | `price_versions`, `price_rules`, `quotes`, `quote_lines`, `payments`, `invoices`, `refund_requests` | Báo giá, thu tiền, hóa đơn, hoàn tiền | [pricing.md](../data/pricing.md) |
| `printers` | `printers`, `print_queues`, `queue_entries`, `dispatch_logs`, `printer_status_history`, `maintenance_schedules`, `cartridge_installs`, `shifts`, `operator_assignments` | Hàng đợi, gợi ý máy, bảo trì, ca | [printers.md](../data/printers.md) |
| `production` | `print_progresses`, `print_incidents`, `incident_impacts` | Tiến độ in, sự cố, chuyển máy, in lại | [production.md](../data/production.md) |
| `delivery` | `deliveries`, `delivery_items`, `notifications`, `delivery_contact_logs`, `notification_outbox` | Giao nhận, nhắc nhận, thông báo | [delivery.md](../data/delivery.md) |
| `inventory` | `suppliers`, `supplies`, `stock_*` | Kho vật tư, cảnh báo tồn | [inventory.md](../data/inventory.md) |
| `reports` | `business_policies`, `policy_*`, `restricted_materials`, `copyright_reviews`, `report_*` | Chính sách, bản quyền, báo cáo | [reports.md](../data/reports.md) |

## Thành phần dùng chung

| Thành phần | Vị trí | Dùng cho |
| --- | --- | --- |
| UI nền | `src/components/ui` | shadcn/ui |
| Bố cục, điều hướng | `src/components/layout` | Khung `/order`, `/staff`, `/admin` |
| Supabase client | `src/lib/supabase` | Chỉ DAO được dùng |
| Auth, phiên | `src/lib/auth*.ts`, `session*.ts`, `proxy.ts` | Xác thực, OTP điện thoại |
| Định dạng | `src/lib/format.ts`, `phone.ts` | Tiền, ngày, số điện thoại |

## Chu trình một đơn đi qua các phân hệ

```mermaid
sequenceDiagram
  participant K as Khách
  participant O as orders
  participant P as pricing
  participant Q as printers
  participant R as production
  participant D as delivery
  K->>O: Tạo đơn, tải tệp, chọn cấu hình
  O->>P: Yêu cầu báo giá
  P-->>K: Báo giá hiệu lực 30 phút, cọc nếu cần
  K->>P: Chấp nhận, đặt cọc
  P->>Q: Đưa đơn vào hàng đợi
  Q->>R: Gán máy, bắt đầu phiên in
  R->>D: In xong
  D-->>K: Thông báo nhận hàng
  K->>D: Nhận hàng, thanh toán phần còn lại
```
