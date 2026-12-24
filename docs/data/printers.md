# Thiết kế dữ liệu phân hệ Hàng đợi, Máy in, Bảo trì (`printers`)

- **Issue:** #15 — Bảng phân hệ hàng đợi, máy in, bảo trì
- **Thuộc epic:** #11 — `[Phase 1][Data] Thiết kế dữ liệu từng phân hệ`
- **Phân hệ mã nguồn:** `src/modules/printers/` (GUI / BUS / DAO / DTO)
- **Migration:** [`20261222010000_printers_queue.sql`](../../supabase/migrations/20261222010000_printers_queue.sql), `20261227010000_printer_management.sql` (#89), `20261227020000_maintenance_automation.sql` (#90), `20261227030000_print_queue.sql` (#86–#88), `20261227040000_queue_realtime.sql` (#91)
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

   Đổi trạng thái bằng tay chỉ qua `change_printer_status()`: bắt buộc lý do khi tạm dừng, bảo trì hoặc ngừng dùng; máy còn lệnh đang in không được chuyển bảo trì hay ngừng dùng; chỉ Admin ngừng dùng hoặc dùng lại máy; máy sự cố chỉ mở lại khi đóng phiếu sự cố. Máy đang tạm dừng mà gặp sự cố cũng chuyển sang `incident`, đóng phiếu thì về `ready`.
2. **Nhật ký trạng thái tự ghi.** Trigger `trg_printers_log_status` ghi `printer_status_history` mỗi khi `printers.status` đổi, kèm `changed_by` lấy từ phiên đăng nhập và lý do do hàm đổi trạng thái truyền vào. Service không phải nhớ ghi log.
3. **Không lưu vị trí hàng đợi.** Thứ tự (#86): đơn in lại lên đầu, rồi hạn giao sớm trước, rồi thời điểm tạo, rồi mã đơn. `queue_entries` giữ `is_reprint`, `due_at`, `enqueued_at` và chỉ mục `idx_queue_entries_active_sort`; sắp xếp ở tầng service. Không phải đánh số lại khi chèn đơn.
4. **Chờ máy thay thế.** `awaiting_printer = true` giữ hạng mục ở đầu hàng đợi sau sự cố (UC 4.5.2). Ràng buộc: trạng thái `assigned/printing/finishing` phải có máy hoặc đang chờ máy.
5. **`dispatch_logs` bất biến.** Trigger chặn `UPDATE/DELETE`. Điều phối sang máy khác (`reassign`) bắt buộc có `to_printer_id` khác `from_printer_id`.
6. **Lịch bảo trì không chồng nhau.** Ràng buộc loại trừ `excl_maintenance_no_overlap` (cần `btree_gist`) cho các lịch `scheduled/in_progress` của cùng một máy.
7. **Tự chuyển trạng thái khi đến giờ (#90).** Hàm `apply_due_maintenance()` do `pg_cron` trong database gọi mỗi phút (Vercel Hobby chỉ cho chạy cron một lần mỗi ngày): đến giờ bắt đầu → máy `ready/paused` chuyển `maintenance`; hết giờ → chuyển lại `ready`. Máy đang `busy` được bỏ qua đến lần gọi sau, nên không ngắt phiên in; bận suốt khung giờ thì lịch được hủy với ghi chú lỡ lịch. Lịch có `repeat_days` tự lập kỳ kế tiếp theo giờ gốc của lịch (kể cả khi Admin bắt đầu sớm); trùng lịch khác thì lùi sang kỳ sau nữa. Hàm bị thu hồi quyền với `anon` và `authenticated`.
8. **Một hộp mực đang lắp mỗi máy.** Chỉ mục duy nhất một phần `uq_cartridge_installed` với `removed_at is null`.
9. **Mỗi tài liệu của đơn là một lệnh in.** Đơn vào `queued` thì trigger tự tạo `queue_entries` cho từng `print_configs`; đơn hủy hoặc hoàn tất thì đóng các lệnh còn mở và trả máy. Nhân viên thao tác qua `start_queue_entry()` (bắt đầu, chuyển máy, in tiếp), `record_queue_output()` và `advance_queue_entry()`; không ghi thẳng vào bảng. Số bản đạt và hỏng nằm ở `print_progresses`, nên chuyển máy chỉ in phần còn lại. Đơn hoàn tất khi mọi lệnh in đã xong.
10. **Realtime (#91).** `printers`, `queue_entries`, `print_progresses`, `print_incidents`, `print_orders` nằm trong publication `supabase_realtime`. Màn hình nhận tín hiệu rồi tải lại dữ liệu, không dựng trạng thái từ payload.
11. **Khóa ngoại treo.** `cartridge_installs.supply_id` (→ `supplies`, #18) là `uuid` chưa có FK; nối ở migration `*_cross_module_fks.sql` (#20). `maintenance_schedules.assignee_id` và `operator_assignments.employee_id` trỏ `employees(id)` vì là người được giao việc.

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
| `printers` | Đọc, đổi trạng thái qua hàm | Đọc, sửa | Đọc |
| `queue_entries`, `dispatch_logs` | Đọc, ghi qua hàm | Đọc, ghi qua hàm | Không |
| `maintenance_schedules` | Đọc | Toàn quyền | Không |
| `print_queues`, `cartridge_installs` | Toàn quyền | Toàn quyền | Không |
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
- Đổi trạng thái máy, hàng đợi (bắt đầu, ghi sản lượng, gia công, sự cố, chuyển máy, hủy đơn) và lịch bảo trì (đến giờ, máy bận, lỡ lịch, lặp) chạy đúng trên database cục bộ; khách gọi các hàm này bị từ chối.
- Hai tab cùng mở hàng đợi: đổi ở tab này, tab kia cập nhật sau khoảng 1 giây.
- RLS: nhân viên đọc được toàn bộ; khách đọc 0 dòng ở mọi bảng hàng đợi/bảo trì.
