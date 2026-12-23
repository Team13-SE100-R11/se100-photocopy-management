# Thiết kế dữ liệu phân hệ Hàng đợi, Máy in, Bảo trì (`printers`)

- **Issue:** #15 — Bảng phân hệ hàng đợi, máy in, bảo trì
- **Thuộc epic:** #11 — `[Phase 1][Data] Thiết kế dữ liệu từng phân hệ`
- **Phân hệ mã nguồn:** `src/modules/printers/` (GUI / BUS / DAO / DTO)
- **Migration:** [`20261222010000_printers_queue.sql`](../../supabase/migrations/20261222010000_printers_queue.sql)
- **Liên quan:** #5 (`printers` dùng chung), #13 (`print_configs`), #16 (`print_incidents`), #18 (`supplies`), #85–#92 (UC hàng đợi), #147–#148 (RLS, Realtime)

## 1. Danh sách bảng

| STT | Bảng | Lớp phân tích | Vai trò |
| --- | --- | --- | --- |
| 1 | `printers` *(dùng chung #5, mở rộng)* | `Printer` | Máy in và 6 trạng thái máy |
| 2 | `printer_status_history` | `PrinterStatusHistory` | Nhật ký đổi trạng thái, tự ghi bằng trigger |
| 3 | `print_queues` | `PrintQueue` | Hàng đợi (hiện có một hàng đợi mặc định `MAIN`) |
| 4 | `queue_entries` | `QueueEntry` | Một hạng mục trong hàng đợi |
| 5 | `dispatch_logs` | `DispatchLog` | Nhật ký điều phối khi máy lỗi, chỉ thêm |
| 6 | `maintenance_schedules` | `MaintenanceSchedule` | Lịch bảo trì, tự đổi trạng thái máy khi đến giờ |
| 7 | `cartridge_installs` | `CartridgeInstall` | Lịch sử lắp hộp mực |
| 8 | `shifts` | `Shift` | Ca làm việc |
| 9 | `operator_assignments` | `OperatorAssignment` | Phân công nhân viên vận hành máy theo ca |

## 2. Quyết định thiết kế

1. **6 trạng thái máy (QĐ5).** `printers.status` mở rộng thêm `paused`; năm trạng thái cũ giữ nguyên tên để các hàm của #16 (production) không phải sửa. Ánh xạ sang giao diện (`PrinterState` trong `printers/dto`):

   | DB | Giao diện | Ý nghĩa |
   | --- | --- | --- |
   | `ready` | `idle` | Sẵn sàng nhận việc |
   | `busy` | `running` | Đang in |
   | `paused` | `paused` | Tạm dừng |
   | `incident` | `error` | Sự cố |
   | `maintenance` | `maintenance` | Bảo trì |
   | `offline` | `retired` | Ngừng dùng |

   `print_incidents.printer_status_before_incident` của #16 chưa nhận `paused`; nếu máy đang tạm dừng mà gặp sự cố thì #16 cần mở rộng ràng buộc này.
2. **Nhật ký trạng thái tự ghi.** Trigger `trg_printers_log_status` ghi `printer_status_history` mỗi khi `printers.status` đổi, kèm `changed_by` lấy từ phiên đăng nhập. Service không phải nhớ ghi log.
3. **Không lưu vị trí hàng đợi.** Thứ tự (#86): đơn in lại lên đầu, rồi hạn giao sớm trước, rồi thời điểm tạo, rồi mã đơn. `queue_entries` giữ `is_reprint`, `due_at`, `enqueued_at` và chỉ mục `idx_queue_entries_active_sort`; sắp xếp ở tầng service. Không phải đánh số lại khi chèn đơn.
4. **Chờ máy thay thế.** `awaiting_printer = true` giữ hạng mục ở đầu hàng đợi sau sự cố (UC 4.5.2). Ràng buộc: trạng thái `assigned/printing/finishing` phải có máy hoặc đang chờ máy.
5. **`dispatch_logs` bất biến.** Trigger chặn `UPDATE/DELETE`. Điều phối sang máy khác (`reassign`) bắt buộc có `to_printer_id` khác `from_printer_id`.
6. **Lịch bảo trì không chồng nhau.** Ràng buộc loại trừ `excl_maintenance_no_overlap` (cần `btree_gist`) cho các lịch `scheduled/in_progress` của cùng một máy.
7. **Tự chuyển trạng thái khi đến giờ (#90).** Hàm `apply_due_maintenance()` chạy định kỳ mỗi phút (Vercel Cron gọi route server, dùng service role): đến giờ bắt đầu → máy `ready/paused` chuyển `maintenance`; hết giờ → chuyển lại `ready`. Máy đang `busy` được bỏ qua đến lần gọi sau, nên không ngắt phiên in. Hàm bị thu hồi quyền với `anon` và `authenticated`.
8. **Một hộp mực đang lắp mỗi máy.** Chỉ mục duy nhất một phần `uq_cartridge_installed` với `removed_at is null`.
9. **Khóa ngoại treo.** `queue_entries.config_id` (→ `print_configs`, #13) và `cartridge_installs.supply_id` (→ `supplies`, #18) là `uuid` chưa có FK; nối ở migration `*_cross_module_fks.sql` (#20). `maintenance_schedules.assignee_id` và `operator_assignments.employee_id` trỏ `employees(id)` vì là người được giao việc.

## 3. Sơ đồ quan hệ

```mermaid
erDiagram
    printers ||--o{ printer_status_history : "printer_id"
    accounts ||--o{ printer_status_history : "changed_by"
    print_queues ||--o{ queue_entries : "queue_id"
    print_orders ||--o{ queue_entries : "order_id"
    printers ||--o{ queue_entries : "printer_id"
    queue_entries ||--o{ dispatch_logs : "entry_id"
    printers ||--o{ dispatch_logs : "from_printer_id / to_printer_id"
    print_incidents ||--o{ dispatch_logs : "incident_id"
    accounts ||--o{ dispatch_logs : "actor_id"
    printers ||--o{ maintenance_schedules : "printer_id"
    employees ||--o{ maintenance_schedules : "assignee_id"
    printers ||--o{ cartridge_installs : "printer_id"
    accounts ||--o{ cartridge_installs : "installed_by"
    shifts ||--o{ operator_assignments : "shift_id"
    employees ||--o{ operator_assignments : "employee_id"
    printers ||--o{ operator_assignments : "printer_id"
```

## 4. Row Level Security

| Bảng | Nhân viên | Admin | Khách hàng |
| --- | --- | --- | --- |
| `printers` | Đọc, sửa | Đọc, sửa | Đọc |
| `queue_entries`, `print_queues`, `maintenance_schedules`, `cartridge_installs` | Toàn quyền | Toàn quyền | Không |
| `dispatch_logs` | Đọc, thêm | Đọc, thêm | Không |
| `printer_status_history` | Đọc | Đọc | Không |
| `shifts`, `operator_assignments` | Đọc | Toàn quyền | Không |

Khách xem thời gian chờ ước tính qua API server (#88), không đọc trực tiếp hàng đợi.

## 5. Ánh xạ sang tầng nghiệp vụ (#10, #86–#91)

| Service (BUS) | Việc | Bảng chính |
| --- | --- | --- |
| `QueueService` | Sắp thứ tự, gợi ý máy Sẵn sàng (#87), ước tính chờ (#88) | `queue_entries`, `printers` |
| `DispatchService` | Chuyển máy, chờ máy, tiếp tục sau sự cố | `dispatch_logs`, `queue_entries` |
| `PrinterService` | Quản lý máy và đổi trạng thái (#89) | `printers`, `printer_status_history` |
| `MaintenanceService` | Lên lịch, hủy, gọi `apply_due_maintenance()` (#90) | `maintenance_schedules` |

## 6. Kiểm thử đã chạy

- `npm run db:reset` áp migration và seed không lỗi; seed có đủ 6 trạng thái máy.
- `apply_due_maintenance()`: máy `paused` đến giờ chuyển `maintenance`, hết giờ trả về `ready`; `printer_status_history` ghi đủ hai lần đổi.
- Tạo lịch bảo trì chồng thời gian trên cùng máy bị ràng buộc loại trừ từ chối.
- `UPDATE` trên `dispatch_logs` bị trigger từ chối.
- RLS: nhân viên đọc được toàn bộ; khách đọc 0 dòng ở mọi bảng hàng đợi/bảo trì.
