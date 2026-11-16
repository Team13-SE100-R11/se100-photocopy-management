# Thiết kế dữ liệu phân hệ Tài khoản, Khách hàng, Khiếu nại (`accounts`)

- **Issue:** #12 — Bảng phân hệ tài khoản, khách hàng, khiếu nại
- **Thuộc epic:** #11 — `[Phase 1][Data] Thiết kế dữ liệu từng phân hệ`
- **Phân hệ mã nguồn:** `src/modules/accounts/` (GUI / BUS / DAO / DTO)
- **Hệ quản trị CSDL:** PostgreSQL trên Supabase (theo [ADR-001](../adr/ADR-001-chot-cong-nghe.md))
- **Liên quan:** #1, #5 (bảng dùng chung), #13 (`orders`), #19 (`reports`), #20 (ghép sơ đồ logic), #45, #47, #50 (Chương IV), #57–#63, #77, #97, #104, #112–#116, #147
- **Tài liệu nguồn đối chiếu:**
  - `SER100.R11_BaoCao.docx.md`: Mục I.2 (`QĐ1`, `QĐ4`, `QĐ7`, `QĐ9`, `QĐ11`, `BM7`), Mục II (`4.1`, `4.2.1`, `4.2.2`, `4.2.6`, `4.4.4`, `4.4.6`, `4.8.3`, `4.9`, `4.10.2`, `4.10.4`), Mục III.1 (`1.1.1`, `1.1.3`, `1.1.4`, `1.2`, `1.3`).

---

## 1. Phạm vi phân hệ và ánh xạ từ mô hình lớp phân tích

Phân hệ `accounts` quản lý toàn bộ thực thể liên quan đến **tài khoản & phân quyền**, **nhân viên**, **khách hàng** (khách đặt từ xa có tài khoản và khách vãng lai), **yêu cầu hỗ trợ/chăm sóc khách hàng** và **khiếu nại chất lượng in sai**.

> **Lưu ý phân tách ranh giới giữa các phân hệ:**
> - Lớp `Notification` (Mục III.1.3) thuộc phân hệ `delivery` (**#17** — `Bảng phân hệ giao nhận, thông báo`, đồng bộ với `src/modules/README.md` và #99–#105).
> - Lớp `BusinessPolicy`, `PolicyRule`, `PolicyApplication` thuộc phân hệ `reports` (**#19** — `Bảng phân hệ chính sách, bản quyền, báo cáo`). Phân hệ `accounts` chỉ tham chiếu tới `print_orders`, `print_configs` (#13) và `policy_applications` (#19) khi xử lý khiếu nại.

### 1.1. Danh sách bảng và ánh xạ lớp phân tích (Mục III.1.2 & III.1.3)

| STT | Tên bảng (PostgreSQL) | Lớp phân tích tương ứng | Vai trò / Ghi chú |
| --- | --- | --- | --- |
| 1 | `roles` | `Role` | **Bảng dùng chung (#5)** — Danh mục vai trò (`admin`, `staff`, `customer`) |
| 2 | `permissions` | `Permission` | Danh mục quyền thao tác theo từng phân hệ |
| 3 | `role_permissions` | Quan hệ `Role_Permission` (`0..*` — `0..*`) | Bảng trung gian gán quyền cho từng vai trò |
| 4 | `accounts` | `Account` | **Bảng dùng chung (#5)** — Tài khoản đăng nhập, liên kết Supabase Auth |
| 5 | `employees` | `Employee` | Hồ sơ nhân viên / người vận hành tại cửa hàng |
| 6 | `customers` | `Customer` + `RemoteCustomer` + `WalkInCustomer` | **Bảng dùng chung (#5)** — Hồ sơ khách hàng (gộp kế thừa theo Single Table Inheritance) |
| 7 | `customer_care_requests` | `CustomerCareRequest` | Yêu cầu hỗ trợ / phản ánh của khách hàng |
| 8 | `customer_care_interactions` | `CustomerCareInteraction` | Lịch sử các lần trao đổi trong một yêu cầu hỗ trợ |
| 9 | `quality_claims` | `QualityClaim` | Khiếu nại in sai, đánh giá nguyên nhân và hướng xử lý (in lại / hoàn tiền) |
| 10 | `phone_otp_verifications` | *(Bảng bổ trợ kỹ thuật cho UC 4.1.5 / #58)* | Lưu mã OTP xác thực SĐT khi đăng ký tài khoản khách hàng (không cần SMS gateway trả phí) |

### 1.2. Quyết định thiết kế trọng tâm

1. **Gộp cây kế thừa `Customer` – `RemoteCustomer` – `WalkInCustomer` thành một bảng `customers` (Single Table Inheritance):**
   - **Lý do 1 (UC 4.1.5 dòng sự kiện khác 3 & #62):** Khách vãng lai có thể đặt đơn trước bằng họ tên + số điện thoại (`#61`), sau đó mới đăng ký tài khoản với cùng số điện thoại để *gắn các đơn cũ vào tài khoản mới*. Nếu tách bảng `walk_in_customers` và `remote_customers`, việc nâng cấp khách vãng lai thành khách có tài khoản sẽ phải di chuyển bản ghi hoặc đổi khóa ngoại trên `print_orders`, `deliveries`, `customer_care_requests`. Khi gộp về `customers`, mọi đơn cũ và giao dịch đều giữ nguyên `customer_id`, chỉ cần cập nhật `account_id` và `is_guest = false`.
   - **Lý do 2 (UC 4.2.1, UC 4.4.4, #77 & #104):** Chính sách *khách đã bỏ đơn từ 2 lần trở lên phải trả trước 100%* được theo dõi **theo số điện thoại** (`#104: Admin xác nhận bỏ đơn, tăng số lần bỏ đơn theo số điện thoại`), áp dụng cho cả khách vãng lai đặt từ xa lẫn khách đã đăng ký. Do đó `phone` là `UNIQUE` trên `customers` (chuẩn hóa về dạng thống nhất như `0xxxxxxxxx`) và `no_show_count`, `is_prepay_required` đặt ngay tại `customers`.
2. **Tích hợp Supabase Auth cho `accounts` (ADR-001 & #57):**
   - Trong sơ đồ phân tích, `Account` có `PasswordHash`. Khi triển khai trên Supabase, mật khẩu được băm và quản lý an toàn trong `auth.users` của Supabase Auth.
   - Bảng `public.accounts` lưu `auth_user_id` (`UNIQUE`, tham chiếu `auth.users(id)`), `username` (để hỗ trợ đăng nhập bằng tên đăng nhập theo UC 4.1.1 & tạo nhân viên không bắt buộc email thực theo UC 4.1.3), `role_id` và trạng thái khóa `is_active` (UC 4.1.4).
   - Đặt `id` riêng trên `accounts` (thay vì bắt buộc `id = auth.users(id)`) giúp `seed.sql` (#6) và kiểm thử đơn vị hoạt động linh hoạt trước/ngoài phiên Auth, đồng thời vẫn ràng buộc chặt `1–1` qua `auth_user_id`.
3. **Bảo toàn toàn vẹn dữ liệu theo QĐ1:**
   - Mọi khóa ngoại đều dùng `ON DELETE RESTRICT` (trừ trường hợp xóa tường minh mapping gán quyền trong `role_permissions`), không xóa cứng tài khoản, nhân viên, khách hàng đã phát sinh đơn hoặc giao dịch; thay vào đó dùng `is_active = false`.

---

## 2. Mô tả chi tiết các bảng (theo mẫu #11)

> Quy ước chung:
> - Khóa chính kỹ thuật dùng `uuid` (`DEFAULT gen_random_uuid()`).
> - Mã nghiệp vụ hiển thị (`employee_code`, `customer_code`, `care_code`, `claim_code`) tách riêng với `id`, có ràng buộc `UNIQUE` và `NOT NULL` để đáp ứng **QĐ1** mà vẫn ổn định khóa ngoại.
> - Dấu thời gian dùng `timestamptz` (UTC tại PostgreSQL, hiển thị theo múi giờ `Asia/Ho_Chi_Minh` ở giao diện).

---

### 2.1. Bảng `roles` *(Lớp `Role` — Bảng dùng chung #5)*

Lưu danh mục vai trò người dùng trong hệ thống (`Admin`, `Nhân viên`, `Khách hàng`).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh vai trò (`RoleId`) |
| `code` | `varchar(30)` | `NOT NULL UNIQUE CHECK (code IN ('admin', 'staff', 'customer'))` | Mã vai trò chuẩn hóa dùng cho middleware và RLS (#59, #147) |
| `name` | `varchar(100)` | `NOT NULL UNIQUE` | Tên hiển thị vai trò (`RoleName`: `Admin`, `Nhân viên`, `Khách hàng`) |
| `description` | `text` | `NULL` | Mô tả chức năng, trách nhiệm của vai trò |
| `is_system` | `boolean` | `NOT NULL DEFAULT true` | Cờ vai trò hệ thống mặc định, không được xóa |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo bản ghi |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

---

### 2.2. Bảng `permissions` *(Lớp `Permission`)*

Lưu danh mục các quyền thao tác chi tiết trong hệ thống phục vụ phân quyền (UC 4.1.6).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh quyền (`PermissionId`) |
| `code` | `varchar(100)` | `NOT NULL UNIQUE` | Mã quyền chuẩn hóa dạng `<phân_hệ>.<hành_động>` (VD: `roles.assign`, `pricing.configure`) |
| `name` | `varchar(150)` | `NOT NULL` | Tên quyền hiển thị cho Admin chọn khi phân quyền (`PermissionName`) |
| `module` | `varchar(50)` | `NOT NULL CHECK (module IN ('accounts', 'orders', 'pricing', 'printers', 'production', 'delivery', 'inventory', 'reports'))` | Phân hệ sở hữu quyền (khớp 8 phân hệ trong `src/modules/`) |
| `description` | `text` | `NULL` | Diễn giải phạm vi tác động của quyền |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo bản ghi |

---

### 2.3. Bảng `role_permissions` *(Quan hệ `Role_Permission`)*

Bảng liên kết nhiều–nhiều giữa `roles` và `permissions` (`Role 0..* — 0..* Permission`).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `role_id` | `uuid` | `NOT NULL REFERENCES roles(id) ON DELETE RESTRICT` | Khóa ngoại tham chiếu vai trò được cấp quyền |
| `permission_id` | `uuid` | `NOT NULL REFERENCES permissions(id) ON DELETE RESTRICT` | Khóa ngoại tham chiếu quyền được cấp |
| `granted_by` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản Admin thực hiện cấp quyền (`NULL` với dữ liệu khởi tạo ban đầu) |
| `granted_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cấp quyền |

- **Khóa chính kết hợp:** `PRIMARY KEY (role_id, permission_id)`
- **Quy tắc nghiệp vụ (UC 4.1.6):** Không cho phép xóa dòng cấp quyền quản trị phân quyền (`permissions.code = 'roles.assign'`) khỏi vai trò `admin`. Quyền cập nhật có hiệu lực ở lần đăng nhập / làm mới phiên tiếp theo.

---

### 2.4. Bảng `accounts` *(Lớp `Account` — Bảng dùng chung #5)*

Lưu thông tin tài khoản đăng nhập cho `Admin`, `Nhân viên` và `Khách hàng` đã đăng ký.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh tài khoản (`AccountId`) |
| `auth_user_id` | `uuid` | `NULL UNIQUE REFERENCES auth.users(id) ON DELETE RESTRICT` | Khóa liên kết `1–1` tới Supabase Auth (`auth.users.id`), thay thế lưu trữ `PasswordHash` trực tiếp ở schema `public` |
| `username` | `varchar(100)` | `NOT NULL UNIQUE CHECK (length(btrim(username)) >= 3)` | Tên đăng nhập duy nhất (`UserName`, nên chuẩn hóa chữ thường hoặc tạo `UNIQUE INDEX` trên `lower(username)`) |
| `email` | `varchar(255)` | `NULL CHECK (email IS NULL OR length(btrim(email)) > 0)` | Email dùng cho Supabase Auth / khôi phục mật khẩu (bắt buộc khi khách đăng ký theo UC 4.1.5, duy nhất theo `uq_accounts_email_lower`) |
| `role_id` | `uuid` | `NOT NULL REFERENCES roles(id) ON DELETE RESTRICT` | Vai trò hiện tại của tài khoản (`RoleId`) |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | Trạng thái hoạt động (`IsActive`: `true` = hoạt động, `false` = đã khóa theo UC 4.1.4) |
| `locked_at` | `timestamptz` | `NULL` | Thời điểm tài khoản bị khóa |
| `locked_by` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản Admin thực hiện khóa |
| `lock_reason` | `text` | `NULL` | Lý do khóa tài khoản |
| `last_login_at` | `timestamptz` | `NULL` | Thời điểm đăng nhập thành công gần nhất |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo tài khoản |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc mức bảng:**
  - `CHECK (email IS NULL OR length(btrim(email)) > 0)` — Không cho lưu email rỗng thay vì `NULL`.
  - `CHECK (is_active = true OR locked_at IS NOT NULL)` — Khi tài khoản ở trạng thái bị khóa phải có thời điểm khóa.
  - `CHECK (locked_by IS NULL OR locked_by <> id)` — Thực thi UC 4.1.4 dòng sự kiện khác 1: Admin không được tự khóa chính tài khoản đang đăng nhập.
  - `UNIQUE INDEX uq_accounts_username_lower ON accounts (lower(username))` — Chống trùng tên đăng nhập khác hoa/thường.
  - `UNIQUE INDEX uq_accounts_email_lower ON accounts (lower(email)) WHERE email IS NOT NULL` — Chống trùng email khác hoa/thường khi có email.

---

### 2.5. Bảng `employees` *(Lớp `Employee`)*

Lưu hồ sơ nhân viên cửa hàng (và hồ sơ nội bộ của chủ cửa hàng/Admin nếu tham gia thao tác nghiệp vụ), liên kết `1–1` với `accounts`.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh nhân viên (`EmployeeId`) |
| `employee_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã nhân viên duy nhất theo QĐ1 (VD: `NV-001`) |
| `account_id` | `uuid` | `NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản đăng nhập tương ứng (`AccountId`, quan hệ `1 — 0..1` với `Account`) |
| `full_name` | `varchar(150)` | `NOT NULL CHECK (length(btrim(full_name)) > 0)` | Họ và tên nhân viên (`FullName`) |
| `phone` | `varchar(20)` | `NOT NULL UNIQUE CHECK (phone ~ '^(0|\+84)[0-9]{9,10}$')` | Số điện thoại liên hệ của nhân viên (`Phone`) |
| `position` | `varchar(100)` | `NULL` | Chức danh / vị trí công việc (VD: `Chủ cửa hàng`, `Nhân viên quầy`, `Kỹ thuật viên in`) |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | Trạng thái còn làm việc (`true`) hay đã nghỉ (`false`), giữ lịch sử cho đơn in và ca vận hành |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo hồ sơ |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

---

### 2.6. Bảng `customers` *(Gộp `Customer`, `RemoteCustomer`, `WalkInCustomer` — Bảng dùng chung #5)*

Lưu hồ sơ tập trung cho mọi khách hàng (khách đặt từ xa có tài khoản, khách đặt từ xa dạng vãng lai và khách tại quầy), lấy `phone` chuẩn hóa làm khóa nhận diện duy nhất.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh khách hàng (`CustomerId`) |
| `customer_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã khách hàng duy nhất hiển thị theo BM7 và QĐ1 (VD: `KH-000001`) |
| `account_id` | `uuid` | `NULL UNIQUE REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản đăng nhập nếu khách đã đăng ký (`RemoteCustomer.AccountId`; `NULL` với khách vãng lai) |
| `customer_name` | `varchar(150)` | `NOT NULL CHECK (length(btrim(customer_name)) > 0)` | Họ tên cá nhân hoặc tên đơn vị (`CustomerName`, BM7) |
| `phone` | `varchar(20)` | `NOT NULL UNIQUE CHECK (phone ~ '^(0|\+84)[0-9]{9,10}$')` | Số điện thoại chuẩn hóa duy nhất (`Phone`); khóa ghép khách vãng lai (#61), gắn đơn cũ (#62) và tính bỏ đơn (#104) |
| `email` | `varchar(255)` | `NULL` | Địa chỉ email (`Email`; bắt buộc khi đăng ký tài khoản theo UC 4.1.5, tùy chọn với khách vãng lai) |
| `is_guest` | `boolean` | `NOT NULL DEFAULT true` | Cờ phân biệt khách vãng lai (`true`, ánh xạ `WalkInCustomer.IsGuest`) và khách có tài khoản (`false`) |
| `no_show_count` | `integer` | `NOT NULL DEFAULT 0 CHECK (no_show_count >= 0)` | Số lần bỏ nhận đơn đã được Admin xác nhận theo số điện thoại (`RemoteCustomer.NoShowCount`, #104) |
| `is_prepay_required` | `boolean` | `NOT NULL DEFAULT false` | Cờ bắt buộc thanh toán trước 100% (`RemoteCustomer.IsPrepayRequired`; tự động `true` khi `no_show_count >= 2` theo UC 4.4.4 / #77) |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | Trạng thái sử dụng hồ sơ (ngừng sử dụng khi đã có giao dịch, không xóa — UC 4.9.1) |
| `note` | `text` | `NULL` | Ghi chú thêm về khách hàng (VD: thông tin liên hệ phụ, lưu ý xuất hóa đơn) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo hồ sơ khách hàng |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc mức bảng:**
  - `CHECK (is_guest = (account_id IS NULL))` — Đảm bảo tính nhất quán tuyệt đối giữa `account_id` và `is_guest`: khách chưa gắn tài khoản luôn có `is_guest = true`; khi đăng ký và gắn đơn cũ (#62), cập nhật đồng thời `account_id` và `is_guest = false`.
  - `CHECK (no_show_count < 2 OR is_prepay_required = true)` — Đảm bảo bất cứ khách hàng nào có `no_show_count >= 2` đều bị đánh dấu bắt buộc trả trước 100% (kèm trigger tự động bật `is_prepay_required = true` khi `no_show_count` tăng đạt ngưỡng `>= 2`).

---

### 2.7. Bảng `customer_care_requests` *(Lớp `CustomerCareRequest`)*

Lưu các yêu cầu hỗ trợ, thắc mắc hoặc phản ánh của khách hàng qua web hoặc tại quầy (UC 4.9.2, 4.9.3, #114).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh yêu cầu chăm sóc (`CareId`) |
| `care_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã yêu cầu hỗ trợ duy nhất theo QĐ1 (VD: `HT-261116-001`) |
| `customer_id` | `uuid` | `NOT NULL REFERENCES customers(id) ON DELETE RESTRICT` | Khách hàng gửi yêu cầu (`CustomerId`) |
| `order_id` | `uuid` | `NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in liên quan nếu có (`OrderId`, tham chiếu bảng dùng chung #5; `NULL` nếu hỗ trợ chung) |
| `channel` | `varchar(20)` | `NOT NULL CHECK (channel IN ('web', 'counter', 'phone', 'other'))` | Kênh tiếp nhận yêu cầu (`Channel`) |
| `content` | `text` | `NOT NULL CHECK (length(btrim(content)) > 0)` | Nội dung yêu cầu hỗ trợ / phản ánh ban đầu (`Content`) |
| `status` | `varchar(20)` | `NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed'))` | Trạng thái xử lý yêu cầu (`Status`) |
| `assigned_to` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản nhân viên được phân công phụ trách (`AssignedTo`) |
| `created_by` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản người khởi tạo (`NULL` nếu khách vãng lai gửi trực tiếp qua web) |
| `resolution` | `text` | `NULL` | Kết quả xử lý trước khi đóng yêu cầu (`Resolution`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo yêu cầu (`CreatedAt`) |
| `closed_at` | `timestamptz` | `NULL` | Thời điểm đóng yêu cầu (`ClosedAt`) |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc mức bảng:**
  - `CHECK (status <> 'closed' OR (resolution IS NOT NULL AND length(btrim(resolution)) > 0 AND closed_at IS NOT NULL))` — Thực thi UC 4.9.2 dòng sự kiện khác 1: *Chưa có kết quả thì không cho đóng yêu cầu*.
  - `CHECK (closed_at IS NULL OR closed_at >= created_at)` — Thời điểm đóng không được trước thời điểm tạo.

---

### 2.8. Bảng `customer_care_interactions` *(Lớp `CustomerCareInteraction`)*

Lưu chi tiết lịch sử từng lần trao đổi giữa khách hàng và nhân viên trong một yêu cầu hỗ trợ (`CustomerCareRequest 1 — 0..* CustomerCareInteraction`).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh lần trao đổi (`InteractionId`) |
| `care_id` | `uuid` | `NOT NULL REFERENCES customer_care_requests(id) ON DELETE RESTRICT` | Yêu cầu hỗ trợ cha (`CareId`) |
| `actor_id` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản người thực hiện trao đổi (`ActorId`; `NULL` nếu khách vãng lai nhắn qua tra cứu đơn) |
| `direction` | `varchar(20)` | `NOT NULL CHECK (direction IN ('inbound', 'outbound', 'internal_note'))` | Chiều tương tác (`Direction`: `inbound` = khách gửi, `outbound` = nhân viên trả lời khách, `internal_note` = ghi chú nội bộ) |
| `channel` | `varchar(20)` | `NOT NULL CHECK (channel IN ('web', 'counter', 'phone', 'other'))` | Kênh trao đổi (`Channel`) |
| `content` | `text` | `NOT NULL CHECK (length(btrim(content)) > 0)` | Nội dung trao đổi (`Content`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm ghi nhận (`CreatedAt`) |

---

### 2.9. Bảng `quality_claims` *(Lớp `QualityClaim`)*

Lưu khiếu nại lỗi in của khách hàng, quá trình đối chiếu nguyên nhân và quyết định xử lý (in lại miễn phí, in lại có tính phí hoặc hoàn tiền — UC 4.10.4, #47, #97, #115).

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính định danh khiếu nại (`ClaimId`) |
| `claim_code` | `varchar(30)` | `NOT NULL UNIQUE` | Mã khiếu nại duy nhất theo QĐ1 (VD: `KN-261116-001`) |
| `order_id` | `uuid` | `NOT NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in bị khiếu nại (`OrderId`, bảng dùng chung #5) |
| `config_id` | `uuid` | `NULL REFERENCES print_configs(id) ON DELETE RESTRICT` | Hạng mục cấu hình in cụ thể bị lỗi (`ConfigId`, tham chiếu #13; `NULL` nếu khiếu nại tổng thể cả đơn) |
| `customer_id` | `uuid` | `NOT NULL REFERENCES customers(id) ON DELETE RESTRICT` | Khách hàng khiếu nại (hỗ trợ lọc lịch sử #113 và RLS #59) |
| `care_id` | `uuid` | `NULL REFERENCES customer_care_requests(id) ON DELETE RESTRICT` | Yêu cầu hỗ trợ liên quan nếu chuyển từ kênh CSKH (`CareId`) |
| `description` | `text` | `NOT NULL CHECK (length(btrim(description)) > 0)` | Mô tả chi tiết lỗi thành phẩm in (`Description`) |
| `defect_qty` | `integer` | `NOT NULL CHECK (defect_qty > 0)` | Số lượng bản/tài liệu bị lỗi (`DefectQty`) |
| `cause` | `varchar(30)` | `NULL CHECK (cause IN ('shop_error', 'customer_file_error', 'no_error'))` | Nguyên nhân sau đối chiếu (`Cause`: `shop_error` = lỗi cửa hàng, `customer_file_error` = lỗi tệp khách, `no_error` = không lỗi) |
| `resolution_type` | `varchar(30)` | `NULL CHECK (resolution_type IN ('free_reprint', 'refund', 'paid_reprint', 'rejected'))` | Phương án xử lý chốt theo UC 4.10.4 (`free_reprint` = in lại miễn phí, `refund` = hoàn tiền, `paid_reprint` = in lại tính phí, `rejected` = từ chối) |
| `resolution` | `text` | `NULL` | Chi tiết kết luận và hướng dẫn xử lý (`Resolution`) |
| `reprint_order_id` | `uuid` | `NULL REFERENCES print_orders(id) ON DELETE RESTRICT` | Đơn in lại được sinh ra nếu xử lý in lại (`ReprintOrderId`; nếu `cause = 'shop_error'` sẽ xếp đầu hàng đợi theo QĐ4 / #97) |
| `refund_application_id` | `uuid` | `NULL` | Mã lần áp dụng chính sách hoàn tiền nếu xử lý hoàn tiền (`RefundApplicationId`, sẽ nối FK tới `policy_applications(id)` của #19 ở #20) |
| `is_overdue_submission` | `boolean` | `NOT NULL DEFAULT false` | Cờ đánh dấu khiếu nại gửi quá thời hạn 48 giờ kể từ lúc nhận hàng (UC 4.10.4: quá 48h chỉ Admin được nhận xử lý) |
| `status` | `varchar(20)` | `NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'assessing', 'pending_admin', 'decided', 'closed'))` | Trạng thái xử lý (`Status`: mới tiếp nhận, đang đối chiếu, chờ Admin duyệt, đã kết luận, đã đóng) |
| `response_due_at` | `timestamptz` | `NULL` | Hạn phản hồi theo SLA (1 ngày làm việc kể từ lúc tiếp nhận theo UC 4.10.4) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tiếp nhận khiếu nại (`CreatedAt`) |
| `decided_by` | `uuid` | `NULL REFERENCES accounts(id) ON DELETE RESTRICT` | Tài khoản nhân viên hoặc Admin đưa ra kết luận (`DecidedBy`) |
| `decided_at` | `timestamptz` | `NULL` | Thời điểm kết luận khiếu nại |
| `closed_at` | `timestamptz` | `NULL` | Thời điểm đóng khiếu nại (`ClosedAt`) |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm cập nhật gần nhất |

- **Ràng buộc mức bảng:**
  - `CHECK (reprint_order_id IS NULL OR reprint_order_id <> order_id)` — Đơn in lại phải là đơn mới, không trùng đơn gốc.
  - `CHECK (status NOT IN ('decided', 'closed') OR (cause IS NOT NULL AND resolution_type IS NOT NULL AND resolution IS NOT NULL AND length(btrim(resolution)) > 0 AND decided_by IS NOT NULL))` — Chỉ cho phép kết luận hoặc đóng khiếu nại khi đã có nguyên nhân, phương án, nội dung kết luận và người quyết định.
  - `CHECK (status <> 'closed' OR closed_at IS NOT NULL)` — Đóng khiếu nại phải có thời điểm đóng.
  - `CHECK (closed_at IS NULL OR closed_at >= created_at)` — Thời điểm đóng không được trước thời điểm tạo.
  - **Quy tắc BUS (UC 4.10.4 & 4.4.6):**
    - Nếu `is_overdue_submission = true` (quá 48 giờ sau khi khách nhận hàng) hoặc số tiền đề xuất hoàn `> 50.000đ` thì chuyển `status = 'pending_admin'` và chỉ tài khoản có vai trò `admin` mới được duyệt/quyết định (`decided_by`).
    - Không gò cứng `CHECK` ở DB giữa `cause` và `resolution_type` để hỗ trợ trường hợp ngoại lệ có lý do do Admin duyệt theo **QĐ11**.

---

### 2.10. Bảng `phone_otp_verifications` *(Bảng bổ trợ kỹ thuật cho UC 4.1.5 / #58)*

> Bảng kỹ thuật phục vụ xác thực OTP số điện thoại khi khách đăng ký tài khoản (UC 4.1.5 bước 3–4 và dòng sự kiện khác 2: *gửi lại mã khi sai hoặc hết hạn*) trong điều kiện gói miễn phí chưa tích hợp SMS gateway trả phí.

| Cột | Kiểu | Ràng buộc | Diễn giải |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính bản ghi xác thực OTP |
| `phone` | `varchar(20)` | `NOT NULL CHECK (phone ~ '^(0|\+84)[0-9]{9,10}$')` | Số điện thoại cần xác thực |
| `otp_hash` | `varchar(255)` | `NOT NULL` | Mã OTP đã băm (không lưu plaintext) |
| `purpose` | `varchar(30)` | `NOT NULL DEFAULT 'register' CHECK (purpose IN ('register', 'reset_password', 'verify_phone'))` | Mục đích cấp mã OTP |
| `attempt_count` | `smallint` | `NOT NULL DEFAULT 0 CHECK (attempt_count >= 0)` | Số lần nhập sai đã thử |
| `max_attempts` | `smallint` | `NOT NULL DEFAULT 5 CHECK (max_attempts > 0)` | Giới hạn số lần thử tối đa trước khi vô hiệu mã |
| `expires_at` | `timestamptz` | `NOT NULL` | Thời điểm hết hạn mã OTP |
| `verified_at` | `timestamptz` | `NULL` | Thời điểm xác thực thành công (`NULL` nếu chưa xác thực) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Thời điểm tạo/gửi mã OTP |

- **Ràng buộc mức bảng:** `CHECK (expires_at > created_at)` và `CHECK (attempt_count <= max_attempts)`.

---

## 3. Sơ đồ logic phân hệ `accounts` (Mermaid ERD)

> Các thực thể có hậu tố `[#5]` / `[#13]` / `[#19]` là bảng dùng chung hoặc thuộc phân hệ khác, được thể hiện ở mức khóa chính/liên kết để phục vụ ghép sơ đồ toàn hệ thống ở **#20**.

```mermaid
erDiagram
    roles {
        uuid id PK
        varchar code UK
        varchar name UK
        boolean is_system
    }

    permissions {
        uuid id PK
        varchar code UK
        varchar name
        varchar module
    }

    role_permissions {
        uuid role_id PK,FK
        uuid permission_id PK,FK
        uuid granted_by FK
        timestamptz granted_at
    }

    accounts {
        uuid id PK
        uuid auth_user_id UK
        varchar username UK
        varchar email UK
        uuid role_id FK
        boolean is_active
        timestamptz locked_at
        uuid locked_by FK
    }

    employees {
        uuid id PK
        varchar employee_code UK
        uuid account_id UK,FK
        varchar full_name
        varchar phone UK
        varchar position
        boolean is_active
    }

    customers {
        uuid id PK
        varchar customer_code UK
        uuid account_id UK,FK
        varchar customer_name
        varchar phone UK
        varchar email
        boolean is_guest
        int no_show_count
        boolean is_prepay_required
        boolean is_active
    }

    customer_care_requests {
        uuid id PK
        varchar care_code UK
        uuid customer_id FK
        uuid order_id FK
        varchar channel
        text content
        varchar status
        uuid assigned_to FK
        uuid created_by FK
        text resolution
        timestamptz created_at
        timestamptz closed_at
    }

    customer_care_interactions {
        uuid id PK
        uuid care_id FK
        uuid actor_id FK
        varchar direction
        varchar channel
        text content
        timestamptz created_at
    }

    quality_claims {
        uuid id PK
        varchar claim_code UK
        uuid order_id FK
        uuid config_id FK
        uuid customer_id FK
        uuid care_id FK
        text description
        int defect_qty
        varchar cause
        varchar resolution_type
        text resolution
        uuid reprint_order_id FK
        uuid refund_application_id FK
        boolean is_overdue_submission
        varchar status
        uuid decided_by FK
        timestamptz created_at
        timestamptz closed_at
    }

    print_orders {
        uuid id PK
        varchar order_code UK
        uuid customer_id FK
        uuid created_by FK
    }

    print_configs {
        uuid id PK
    }

    policy_applications {
        uuid id PK
    }

    roles ||--o{ accounts : "gán vai trò"
    roles ||--o{ role_permissions : "có"
    permissions ||--o{ role_permissions : "được gán qua"
    accounts ||--o{ role_permissions : "duyệt gán (granted_by)"
    accounts ||--o{ accounts : "khóa (locked_by)"
    accounts ||--o| employees : "1-0..1 hồ sơ NV"
    accounts ||--o| customers : "1-0..1 khách đăng ký"

    customers ||--o{ customer_care_requests : "gửi yêu cầu"
    print_orders |o--o{ customer_care_requests : "liên quan đơn (0..1)"
    accounts |o--o{ customer_care_requests : "phụ trách / tạo"
    customer_care_requests ||--o{ customer_care_interactions : "gồm các trao đổi"
    accounts |o--o{ customer_care_interactions : "người trao đổi"

    customers ||--o{ quality_claims : "khiếu nại"
    print_orders ||--o{ quality_claims : "đơn bị khiếu nại"
    print_configs |o--o{ quality_claims : "hạng mục lỗi"
    customer_care_requests |o--o{ quality_claims : "từ yêu cầu hỗ trợ"
    print_orders |o--o{ quality_claims : "đơn in lại (reprint_order_id)"
    policy_applications |o--o{ quality_claims : "áp dụng hoàn tiền"
    accounts |o--o{ quality_claims : "người kết luận (decided_by)"
```

---

## 4. Ma trận khóa ngoại liên phân hệ (cho #20 & #5)

### 4.1. Khóa ngoại từ phân hệ `accounts` (#12) trỏ ra ngoài

| Bảng nguồn (`accounts`) | Cột FK | Bảng đích | Phân hệ / Issue | Bắt buộc (`NOT NULL`) | Chính sách xóa | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- |
| `accounts` | `auth_user_id` | `auth.users(id)` | Supabase Auth | `NULL` (UNIQUE) | `ON DELETE RESTRICT` | Gắn 1–1 khi tài khoản kích hoạt qua Supabase Auth |
| `customer_care_requests` | `order_id` | `print_orders(id)` | #5 (dùng chung) / #13 (`orders`) | `NULL` | `ON DELETE RESTRICT` | Hỗ trợ có thể gắn đơn hoặc hỏi đáp chung |
| `quality_claims` | `order_id` | `print_orders(id)` | #5 (dùng chung) / #13 (`orders`) | `NOT NULL` | `ON DELETE RESTRICT` | Đơn gốc bị khiếu nại |
| `quality_claims` | `config_id` | `print_configs(id)` | #13 (`orders`) | `NULL` | `ON DELETE RESTRICT` | Hạng mục/cấu hình bị lỗi; nối FK khi ghép ở #20 |
| `quality_claims` | `reprint_order_id` | `print_orders(id)` | #5 (dùng chung) / #13 (`orders`) | `NULL` | `ON DELETE RESTRICT` | Đơn in lại (khác `order_id`) |
| `quality_claims` | `refund_application_id` | `policy_applications(id)` | #19 (`reports`) | `NULL` | `ON DELETE RESTRICT` | Lần áp dụng chính sách hoàn tiền; nối FK khi ghép ở #20 |

### 4.2. Các bảng ở phân hệ khác dự kiến tham chiếu về `accounts` (#12)

Bảng tổng hợp giúp đội **#13–#19** và **#20** đối chiếu tên bảng/cột đích thống nhất:

| Phân hệ / Issue | Bảng & Cột tham chiếu | Bảng đích tại `accounts` | Ghi chú khớp Mục III.1.3 |
| --- | --- | --- | --- |
| #13 (`orders`) | `print_orders.customer_id` | `customers(id)` | Bảng dùng chung (#5) |
| #13 (`orders`) | `print_orders.created_by` | `employees(id)` *(hoặc `accounts(id)`)* | Khớp `Employee_PrintOrder`; cần chốt nhất quán ở #5/#20 |
| #13 (`orders`) | `order_status_history.changed_by` | `accounts(id)` | Người thao tác đổi trạng thái đơn |
| #14 (`pricing`) | `quotes.created_by`, `payments.received_by`, `invoices.issued_by`, `refund_requests.requested_by`, `refund_requests.approved_by` | `accounts(id)` | Nhân viên / Admin thao tác tài chính |
| #15 (`printers`) | `dispatch_logs.actor_id`, `printer_status_history.changed_by`, `cartridge_installs.installed_by`, `operator_assignments.assigned_by` | `accounts(id)` | Người thao tác |
| #15 (`printers`) | `operator_assignments.employee_id`, `maintenance_schedules.assignee_id` | `employees(id)` | Nhân viên vận hành / bảo trì theo ca |
| #16 (`production`) | `print_incidents.handler_id` | `accounts(id)` *(hoặc `employees(id)`)* | Nhân viên / Admin xử lý sự cố |
| #17 (`delivery`) | `deliveries.delivered_by` | `accounts(id)` *(hoặc `employees(id)`)* | Nhân viên giao hàng |
| #17 (`delivery`) | `notifications.customer_id` | `customers(id)` | Khách hàng nhận thông báo |
| #18 (`inventory`) | `stock_movements.actor_id`, `stock_receipts.received_by` | `accounts(id)` | Nhân viên nhập/xuất kho |
| #19 (`reports`) | `business_policies.issued_by`, `policy_applications.confirmed_by`, `copyright_reviews.reviewed_by`, `copyright_reviews.approved_by`, `report_snapshots.closed_by` | `accounts(id)` | Nhân viên / Admin nghiệp vụ chính sách & báo cáo |

---

## 5. Thiết kế bảo mật & Row Level Security (phục vụ #59, #147 và QĐ9)

Theo **QĐ9** (*Thông tin khách hàng và tệp tài liệu phải được bảo vệ, chỉ cho phép người dùng có quyền hạn phù hợp truy cập hoặc chỉnh sửa*), kiến trúc phân quyền dữ liệu đề xuất cho phân hệ `accounts`:

1. **Hàm trợ giúp RLS (`SECURITY DEFINER`):**
   - `public.current_account_id()` → trả về `accounts.id` tương ứng `auth.uid()` (và kiểm tra `is_active = true`).
   - `public.current_role_code()` → trả về `'admin' | 'staff' | 'customer'` của tài khoản đang hoạt động; nếu `is_active = false` coi như không có quyền truy cập.
2. **Ma trận quyền truy cập theo bảng (RLS Policies):**

| Bảng | `admin` | `staff` | `customer` (đã đăng nhập) | Khách vãng lai (`anon`) |
| --- | --- | --- | --- | --- |
| `roles`, `permissions`, `role_permissions` | Đọc & sửa (trừ bỏ quyền `roles.assign` của `admin`) | Chỉ đọc | Chỉ đọc (nếu cần) | Không truy cập |
| `accounts` | Đọc & tạo/cập nhật (khóa nhân viên khác) | Chỉ đọc dòng của chính mình | Chỉ đọc dòng của chính mình | Không truy cập (đăng nhập qua RPC/Route Handler) |
| `employees` | Toàn quyền đọc, thêm, sửa | Đọc danh sách nhân viên phục vụ điều phối/ca; sửa giới hạn | Không truy cập | Không truy cập |
| `customers` | Toàn quyền đọc, thêm, sửa (kể cả cập nhật `no_show_count`) | Đọc, thêm, sửa hồ sơ khách tại quầy | Chỉ đọc & sửa thông tin liên hệ của chính mình (`account_id = current_account_id()`) | Không truy vấn trực tiếp bảng; tạo/tra cứu qua API server xác thực bằng `order_code + phone` |
| `customer_care_requests` & `customer_care_interactions` | Toàn quyền | Đọc, tạo, trao đổi, đóng khi có `resolution` | Chỉ đọc, tạo và thêm trao đổi `inbound` cho yêu cầu của chính mình | Không truy vấn trực tiếp; gửi/tra cứu qua API có kiểm tra `order_code + phone` |
| `quality_claims` | Toàn quyền (gồm duyệt khiếu nại quá 48h & hoàn tiền > 50k) | Đọc, tiếp nhận, đối chiếu & kết luận đơn trong hạn 48h (mức hoàn ≤ 50k) | Chỉ đọc và gửi khiếu nại cho đơn của chính mình | Không truy vấn trực tiếp; thao tác qua API có kiểm tra `order_code + phone` |
| `phone_otp_verifications` | Không lộ cho client (`service_role` / server-side only) | Không lộ cho client | Không lộ cho client | Không truy cập trực tiếp (chỉ thao tác qua Route Handler) |

---

## 6. Script SQL DDL tham khảo (PostgreSQL / Supabase)

> **Lưu ý khi đưa vào `supabase/migrations/` ở #5 và ghép tổng thể ở #20:**
> - Các bảng `roles`, `accounts`, `customers` thuộc phạm vi migration dùng chung **#5**.
> - Các khóa ngoại trỏ sang `print_orders(id)`, `print_configs(id)`, `policy_applications(id)` sẽ được kích hoạt ngay khi các bảng đích (#5, #13, #19) đã được tạo theo thứ tự phụ thuộc ở **#20**.

```sql
-- =============================================================================
-- PHÂN HỆ ACCOUNTS (#12): TÀI KHOẢN, KHÁCH HÀNG, HỖ TRỢ & KHIẾU NẠI
-- Hệ quản trị: PostgreSQL 15+ (Supabase)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Hàm cập nhật tự động cột updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Bảng roles (Bảng dùng chung #5)
CREATE TABLE public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(30) NOT NULL UNIQUE CHECK (code IN ('admin', 'staff', 'customer')),
  name varchar(100) NOT NULL UNIQUE,
  description text NULL,
  is_system boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_roles_updated_at
  BEFORE UPDATE ON public.roles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Bảng permissions
CREATE TABLE public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(100) NOT NULL UNIQUE,
  name varchar(150) NOT NULL,
  module varchar(50) NOT NULL CHECK (
    module IN ('accounts', 'orders', 'pricing', 'printers', 'production', 'delivery', 'inventory', 'reports')
  ),
  description text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Bảng accounts (Bảng dùng chung #5)
CREATE TABLE public.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid NULL UNIQUE REFERENCES auth.users(id) ON DELETE RESTRICT,
  username varchar(100) NOT NULL UNIQUE CHECK (length(btrim(username)) >= 3),
  email varchar(255) NULL CHECK (email IS NULL OR length(btrim(email)) > 0),
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  is_active boolean NOT NULL DEFAULT true,
  locked_at timestamptz NULL,
  locked_by uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  lock_reason text NULL,
  last_login_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_accounts_lock_timestamp CHECK (is_active = true OR locked_at IS NOT NULL),
  CONSTRAINT chk_accounts_no_self_lock CHECK (locked_by IS NULL OR locked_by <> id)
);

CREATE UNIQUE INDEX uq_accounts_username_lower ON public.accounts (lower(username));
CREATE UNIQUE INDEX uq_accounts_email_lower ON public.accounts (lower(email)) WHERE email IS NOT NULL;
CREATE INDEX idx_accounts_role_id ON public.accounts (role_id);

CREATE TRIGGER trg_accounts_updated_at
  BEFORE UPDATE ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Bảng role_permissions
CREATE TABLE public.role_permissions (
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE RESTRICT,
  granted_by uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_id)
);

-- Bảo vệ quyền quản trị phân quyền của vai trò Admin (UC 4.1.6)
CREATE OR REPLACE FUNCTION public.prevent_revoke_admin_rbac()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_role_code varchar(30);
  v_perm_code varchar(100);
BEGIN
  SELECT code INTO v_role_code FROM public.roles WHERE id = OLD.role_id;
  SELECT code INTO v_perm_code FROM public.permissions WHERE id = OLD.permission_id;

  IF v_role_code = 'admin' AND v_perm_code = 'roles.assign' THEN
    RAISE EXCEPTION 'Không thể thu hồi quyền phân quyền (roles.assign) của vai trò Admin';
  END IF;

  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_prevent_revoke_admin_rbac
  BEFORE UPDATE OR DELETE ON public.role_permissions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_revoke_admin_rbac();

-- 5. Bảng employees
CREATE TABLE public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code varchar(30) NOT NULL UNIQUE,
  account_id uuid NOT NULL UNIQUE REFERENCES public.accounts(id) ON DELETE RESTRICT,
  full_name varchar(150) NOT NULL CHECK (length(btrim(full_name)) > 0),
  phone varchar(20) NOT NULL UNIQUE CHECK (phone ~ '^(0|\+84)[0-9]{9,10}$'),
  position varchar(100) NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_employees_updated_at
  BEFORE UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Bảng customers (Bảng dùng chung #5)
CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_code varchar(30) NOT NULL UNIQUE,
  account_id uuid NULL UNIQUE REFERENCES public.accounts(id) ON DELETE RESTRICT,
  customer_name varchar(150) NOT NULL CHECK (length(btrim(customer_name)) > 0),
  phone varchar(20) NOT NULL UNIQUE CHECK (phone ~ '^(0|\+84)[0-9]{9,10}$'),
  email varchar(255) NULL,
  is_guest boolean NOT NULL DEFAULT true,
  no_show_count integer NOT NULL DEFAULT 0 CHECK (no_show_count >= 0),
  is_prepay_required boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  note text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_customers_guest_account_sync CHECK (is_guest = (account_id IS NULL)),
  CONSTRAINT chk_customers_prepay_threshold CHECK (no_show_count < 2 OR is_prepay_required = true)
);

CREATE INDEX idx_customers_name ON public.customers (customer_name);

-- Tự động bật yêu cầu trả trước 100% khi số lần bỏ đơn >= 2 (UC 4.4.4, #77, #104)
CREATE OR REPLACE FUNCTION public.sync_customer_prepay_flag()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.no_show_count >= 2 THEN
    NEW.is_prepay_required := true;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_customers_sync_prepay
  BEFORE INSERT OR UPDATE OF no_show_count ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.sync_customer_prepay_flag();

CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Bảng customer_care_requests
-- Ghi chú: order_id sẽ gắn FK REFERENCES public.print_orders(id) ON DELETE RESTRICT sau khi tạo bảng print_orders (#5/#13)
CREATE TABLE public.customer_care_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  care_code varchar(30) NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  order_id uuid NULL,
  channel varchar(20) NOT NULL CHECK (channel IN ('web', 'counter', 'phone', 'other')),
  content text NOT NULL CHECK (length(btrim(content)) > 0),
  status varchar(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  assigned_to uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  created_by uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  resolution text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_care_close_requires_resolution CHECK (
    status <> 'closed' OR (resolution IS NOT NULL AND length(btrim(resolution)) > 0 AND closed_at IS NOT NULL)
  ),
  CONSTRAINT chk_care_closed_after_created CHECK (closed_at IS NULL OR closed_at >= created_at)
);

CREATE INDEX idx_care_requests_customer_id ON public.customer_care_requests (customer_id);
CREATE INDEX idx_care_requests_order_id ON public.customer_care_requests (order_id);
CREATE INDEX idx_care_requests_status_assigned ON public.customer_care_requests (status, assigned_to);

CREATE TRIGGER trg_care_requests_updated_at
  BEFORE UPDATE ON public.customer_care_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Bảng customer_care_interactions
CREATE TABLE public.customer_care_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  care_id uuid NOT NULL REFERENCES public.customer_care_requests(id) ON DELETE RESTRICT,
  actor_id uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  direction varchar(20) NOT NULL CHECK (direction IN ('inbound', 'outbound', 'internal_note')),
  channel varchar(20) NOT NULL CHECK (channel IN ('web', 'counter', 'phone', 'other')),
  content text NOT NULL CHECK (length(btrim(content)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_care_interactions_care_created ON public.customer_care_interactions (care_id, created_at);

-- 9. Bảng quality_claims
-- Ghi chú: order_id / reprint_order_id -> public.print_orders(id) (#5/#13);
--          config_id -> public.print_configs(id) (#13);
--          refund_application_id -> public.policy_applications(id) (#19) sẽ nối FK khi ghép ở #20.
CREATE TABLE public.quality_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_code varchar(30) NOT NULL UNIQUE,
  order_id uuid NOT NULL,
  config_id uuid NULL,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  care_id uuid NULL REFERENCES public.customer_care_requests(id) ON DELETE RESTRICT,
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  defect_qty integer NOT NULL CHECK (defect_qty > 0),
  cause varchar(30) NULL CHECK (cause IN ('shop_error', 'customer_file_error', 'no_error')),
  resolution_type varchar(30) NULL CHECK (
    resolution_type IN ('free_reprint', 'refund', 'paid_reprint', 'rejected')
  ),
  resolution text NULL,
  reprint_order_id uuid NULL,
  refund_application_id uuid NULL,
  is_overdue_submission boolean NOT NULL DEFAULT false,
  status varchar(20) NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'assessing', 'pending_admin', 'decided', 'closed')
  ),
  response_due_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  decided_at timestamptz NULL,
  closed_at timestamptz NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_claims_reprint_distinct_order CHECK (
    reprint_order_id IS NULL OR reprint_order_id <> order_id
  ),
  CONSTRAINT chk_claims_decision_fields CHECK (
    status NOT IN ('decided', 'closed')
    OR (
      cause IS NOT NULL
      AND resolution_type IS NOT NULL
      AND resolution IS NOT NULL
      AND length(btrim(resolution)) > 0
      AND decided_by IS NOT NULL
    )
  ),
  CONSTRAINT chk_claims_closed_at_required CHECK (status <> 'closed' OR closed_at IS NOT NULL),
  CONSTRAINT chk_claims_closed_after_created CHECK (closed_at IS NULL OR closed_at >= created_at)
);

CREATE INDEX idx_quality_claims_order_id ON public.quality_claims (order_id);
CREATE INDEX idx_quality_claims_customer_id ON public.quality_claims (customer_id);
CREATE INDEX idx_quality_claims_status ON public.quality_claims (status);

CREATE TRIGGER trg_quality_claims_updated_at
  BEFORE UPDATE ON public.quality_claims
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 10. Bảng phone_otp_verifications (bổ trợ kỹ thuật UC 4.1.5 / #58)
CREATE TABLE public.phone_otp_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone varchar(20) NOT NULL CHECK (phone ~ '^(0|\+84)[0-9]{9,10}$'),
  otp_hash varchar(255) NOT NULL,
  purpose varchar(30) NOT NULL DEFAULT 'register' CHECK (
    purpose IN ('register', 'reset_password', 'verify_phone')
  ),
  attempt_count smallint NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts smallint NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  expires_at timestamptz NOT NULL,
  verified_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_otp_expiry CHECK (expires_at > created_at),
  CONSTRAINT chk_otp_attempts CHECK (attempt_count <= max_attempts)
);

CREATE INDEX idx_phone_otp_lookup ON public.phone_otp_verifications (phone, purpose, created_at DESC);
```

---

## 7. Checklist kiểm tra hoàn thành (#12 → #11, #20, #50)

- [x] Đủ mô tả theo mẫu bắt buộc của **#11**: `tên bảng, cột, kiểu, ràng buộc, diễn giải`.
- [x] Bao phủ đầy đủ các lớp thuộc phân hệ `accounts` trong báo cáo: `Role`, `Permission`, `Role_Permission`, `Account`, `Employee`, `Customer`, `RemoteCustomer`, `WalkInCustomer`, `CustomerCareRequest`, `CustomerCareInteraction`, `QualityClaim` (+ bảng bổ trợ `phone_otp_verifications`).
- [x] Đáp ứng đầy đủ các quy định & use-case liên quan: **QĐ1** (mã riêng không trùng, không xóa bản ghi đã tham chiếu), **QĐ4** (in lại xếp đầu hàng đợi), **QĐ7** / **#77** / **#104** (theo dõi bỏ đơn theo SĐT & bắt buộc trả trước 100% khi bỏ `>= 2` lần), **QĐ9** (RLS & bảo vệ thông tin khách), **UC 4.1.x** (đăng nhập, thêm nhân viên, không tự khóa mình, OTP đăng ký, gắn đơn cũ `#62`, không bỏ quyền Admin), **UC 4.9.x** (hồ sơ khách không trùng SĐT, đóng yêu cầu phải có kết quả), **UC 4.10.4** / **#115** (khiếu nại trong 48h, quá hạn chuyển Admin, phản hồi 1 ngày làm việc, hoàn > 50k chuyển Admin).
- [x] Có sơ đồ ERD Mermaid và ma trận khóa ngoại 2 chiều sẵn sàng để ghép ở **#20** và viết Chương IV ở **#50**.

---

## 8. Ánh xạ phương thức phân tích sang tầng nghiệp vụ (tham chiếu cho #10, #57–#62, #112–#115)

| Lớp (Mục III.1.3) | Phương thức trong báo cáo | Tương ứng trong `src/modules/accounts/` |
| --- | --- | --- |
| `Account` | `Login()`, `ChangePassword()`, `HasPermission()` | `AccountService`: xác thực qua Supabase Auth (`auth_user_id`), kiểm tra `is_active`, tra `role_permissions` |
| `Role` | `GetListPermission()` | `RoleService`: lấy danh sách `permissions` theo `role_id`, cập nhật phân quyền (#59) |
| `Customer` | `GetListOrder()` | `CustomerService`: tạo/tìm khách theo `phone` (#61), gắn đơn cũ khi đăng ký (#62), truy vấn lịch sử `print_orders` (#113) |
| `CustomerCareRequest` | `Open()`, `Assign()`, `AddInteraction()`, `Close()` | `CustomerCareService`: mở yêu cầu, phân công `assigned_to`, ghi `customer_care_interactions`, kiểm tra `resolution` trước khi đóng (#114) |
| `CustomerCareInteraction` | `Record()` | `CustomerCareService.addInteraction`: ghi nhận trao đổi `inbound` / `outbound` / `internal_note` |
| `QualityClaim` | `Open()`, `Assess()`, `Decide()`, `Close()` | `QualityClaimService`: kiểm tra hạn 48h, đối chiếu lỗi, kích hoạt tạo đơn in lại (#97/#115) hoặc yêu cầu hoàn tiền (#14/#19), phân cấp duyệt Admin khi quá 48h hoặc hoàn > 50.000đ |
