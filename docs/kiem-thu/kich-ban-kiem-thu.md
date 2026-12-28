# Kịch bản kiểm thử theo use-case (Printora)

- **Issue:** #130 — Viết kịch bản kiểm thử theo use-case
- **Thuộc epic:** #129 — `[Phase 3][Test] Kiểm thử trọn luồng và sửa lỗi`
- **Tài liệu đối chiếu:**
  - [Sơ đồ màn hình & luồng chính](../ui/sitemap.md)
  - [Hướng dẫn sử dụng](../huong-dan-su-dung.md)
  - [Kiến trúc tổng thể](../kien-truc/01-tong-the.md)
  - Thiết kế CSDL: [accounts](../data/accounts.md), [orders](../data/orders.md), [pricing](../data/pricing.md), [printers](../data/printers.md), [production](../data/production.md), [delivery](../data/delivery.md), [inventory](../data/inventory.md), [reports](../data/reports.md)

---

## 1. Mục tiêu, phạm vi và môi trường kiểm thử

### 1.1. Mục tiêu
Xác nhận toàn bộ luồng nghiệp vụ trọng yếu (`UC 4.1`–`UC 4.12`) và các quy định nghiệp vụ (`QĐ1`–`QĐ12`) hoạt động đúng, nhất quán giữa giao diện khách hàng, nhân viên, quản trị viên và cơ sở dữ liệu PostgreSQL/RLS trước khi nộp đồ án và demo.

### 1.2. Môi trường kiểm thử
| Môi trường | Cấu hình | Mục đích |
| --- | --- | --- |
| **Mock local / CI E2E** | `NEXT_PUBLIC_USE_MOCK=true`, `AUTH_ENABLED=false` (`#131`) hoặc `AUTH_ENABLED=true` không cấu hình Supabase (`#132`) | Chạy ổn định bộ Playwright E2E và kiểm tra luồng UI đầu-cuối trong GitHub Actions |
| **Unit test (Vitest)** | `frontend/src/**/*.test.ts` | Kiểm tra hàm thuần: tính giá, cọc, hạn báo giá, hàng đợi, xác nhận đơn, chuẩn hóa dữ liệu |
| **Supabase local / Dev / Demo** | `npm run db:reset` + SQL smoke test + `NEXT_PUBLIC_USE_MOCK=false` | Kiểm chứng migration, seed, RLS, RPC nguyên tử, Storage và tích hợp thật |

### 1.3. Tài khoản kiểm thử
- **Chế độ Mock (`AUTH_ENABLED=true` cục bộ):**
  - Khách hàng: `0912345678` / `Khach@123` (`Trần Thị Mai`, `noShowCount: 0`)
  - Nhân viên: `nhanvien01` / `Nhanvien@123` (`Lê Văn Hùng`)
  - Admin: `chutiem` / `Chutiem@123` (`Phạm Minh Quân`)
  - Khách vãng lai từng bỏ đơn ≥ 2 lần (mock): `0938 445 566` (`Phạm Gia Hân`, `noShowCount: 2`)
  - Đơn mẫu khách vãng lai (mock): `DH-250524-015` / `0977 888 999`
- **Chế độ Supabase thật (`supabase/seed.sql`, mật khẩu chung `Test@12345`):**
  - Admin: `admin@printflow.test`
  - Nhân viên: `staff1@printflow.test`, `staff2@printflow.test`
  - Khách có tài khoản: `khach1@printflow.test` (`0911000001`)

---

## 2. Ma trận phủ kiểm thử theo nhóm Use-Case

| Nhóm UC | Nội dung | Màn hình chính | Bao phủ tự động |
| --- | --- | --- | --- |
| **UC 4.1** | Đăng nhập, phân quyền, khóa tài khoản, đăng ký OTP | `/login`, `/register`, `/admin/accounts` | Playwright (`#132` chặn khu vực nội bộ), Thủ công |
| **UC 4.2** | Đặt in từ xa & tại quầy, tệp/link, khoảng trang, gộp ảnh PDF | `/order`, `/staff/orders` | Playwright (`#131`, `#132`), SQL smoke test |
| **UC 4.3** | Theo dõi đơn (mã + SĐT), tạm dừng, tiếp tục, hủy, tự hủy 24h | `/order/tracking`, `/staff/printing` | Playwright (`#131`, `#132`), Vitest, SQL smoke test |
| **UC 4.4** | Bảng giá, báo giá 30 phút, cọc 50% / trả trước 100%, thanh toán, hoàn tiền, bảo vệ giá `#212`/`#213` | `/order`, `/order/pricing`, `/admin/pricing`, `/staff/payments`, `/staff/billing` | Vitest, Playwright (`#131`, `#132`), SQL smoke test |
| **UC 4.5–4.6** | Hàng đợi theo hạn giao, gợi ý máy, 6 trạng thái máy, lịch bảo trì | `/staff/printing`, `/admin/maintenance` | Vitest (`queue-rules.test.ts`), Playwright (`#131`) |
| **UC 4.7** | Bắt đầu in, ghi sản lượng đạt/hỏng, báo sự cố, chuyển máy, in lại | `/staff/printing` | Playwright (`#131`), Thủ công |
| **UC 4.8** | Giao nhận tại quầy, thu phần còn lại, nhắc nhận 1/3 ngày, bỏ đơn > 7 ngày, thông báo | `/staff/payments`, `/order/tracking` | Playwright (`#131`), Thủ công |
| **UC 4.9** | Hồ sơ khách hàng, yêu cầu hỗ trợ, thông báo | `/order/account`, `/order/support`, `/staff/customers`, `/staff/care` | Thủ công |
| **UC 4.10** | Chính sách kinh doanh, kiểm tra bản quyền, khiếu nại lỗi in 48 giờ | `/admin/policy`, `/staff/compliance`, `/order/support` | Vitest (`order-rules.test.ts`), Thủ công |
| **UC 4.11** | Danh mục vật tư, nhà cung cấp, phiếu nhập kho, trừ kho theo trang in, cảnh báo | `/admin/inventory` | Thủ công, SQL kiểm tra migration |
| **UC 4.12** | Tổng quan Admin, chốt ca theo mệnh giá, đối chiếu kho, chốt kỳ, xuất báo cáo | `/admin`, `/staff/shift`, `/admin/reconcile`, `/admin/reports` | SQL kiểm tra migration, Thủ công |

---

## 3. Danh sách kịch bản kiểm thử chi tiết

### 3.1. Tài khoản và phân quyền (`UC 4.1`)
| Mã TC | UC / Issue | Vai trò | Điều kiện tiên quyết | Các bước thao tác | Kết quả mong đợi | Hình thức |
| --- | --- | --- | --- | --- | --- | --- |
| TC-01 | UC 4.1.1 / #58 | Khách | Có tài khoản hợp lệ | Mở `/login`, nhập đúng email/SĐT và mật khẩu, bấm đăng nhập | Đăng nhập thành công và chuyển thẳng về `/order` | Thủ công (Supabase) |
| TC-02 | UC 4.1.1 / #58 | Nhân viên / Admin | Có tài khoản nội bộ | Đăng nhập bằng tài khoản `staff1` và `admin` | `staff1` vào `/staff`, `admin` vào `/admin` | Thủ công (Supabase) |
| TC-03 | UC 4.1.5 / #58 | Khách mới | Số điện thoại chưa có hồ sơ | Vào `/register`, điền đủ thông tin và bấm Đăng ký; thử lại với số đã có hồ sơ | Tạo tài khoản và đăng nhập luôn, không có bước OTP; số đã có hồ sơ bị từ chối | Thủ công |
| TC-04 | UC 4.1.4 / #12 | Admin | Đang đăng nhập Admin | Vào `/admin/accounts`, thử tự khóa chính mình | Hệ thống chặn thao tác tự khóa (ràng buộc DB & UI) | Thủ công / SQL |
| TC-05 | UC 4.1 / QĐ9 | Khách vãng lai | Chưa đăng nhập (`AUTH_ENABLED=true`) | Truy cập trực tiếp `/staff/printing` và `/admin` | Bị chuyển hướng về `/login` | **Playwright (`#132`)** |
| TC-06 | UC 4.1.5 / #62 | Khách mới | Trước đó đã đặt đơn vãng lai cùng SĐT | Đăng ký tài khoản mới cùng SĐT rồi mở `/order/tracking` | Đơn cũ gắn vào tài khoản mới | Thủ công (Supabase) |

### 3.2. Đặt in từ xa, tệp tin và đặt đơn tại quầy (`UC 4.2`)
| Mã TC | UC / Issue | Vai trò | Điều kiện tiên quyết | Các bước thao tác | Kết quả mong đợi | Hình thức |
| --- | --- | --- | --- | --- | --- | --- |
| TC-07 | UC 4.2.1 / #64, #131 | Khách đăng nhập | Ở `/order` | Tải PDF 10 trang, chọn A4 màu, 12 bản, đóng gáy lò xo, chưa tick cam kết bản quyền | Nút `Đặt in và đặt cọc` bị vô hiệu; báo giá `348.000đ`, cọc 50% `174.000đ` | **Playwright (`#131`)** |
| TC-08 | UC 4.2.1 / #121, #199 | Khách đăng nhập | Đã tải tệp ở TC-07 | Tick cam kết bản quyền rồi bấm `Đặt in và đặt cọc` | Mở hộp thoại VietQR mã `DH-...`, số tiền `174.000đ` | **Playwright (`#131`)** |
| TC-09 | UC 4.2.1 / #131 | Khách đăng nhập | Ở `/order` | Tải PDF 5 trang trắng đen 2 mặt, 4 bản (6.000đ) | Hiển thị `Không cần đặt cọc, trả tiền khi nhận.`, đặt thành công | **Playwright (`#131`)** |
| TC-10 | UC 4.2.2 / #66 | Khách | Ở `/order` | Tải tệp sai định dạng `.exe` | Hiện cảnh báo chỉ nhận PDF, DOCX, PPTX, JPG, PNG; bỏ qua tệp sai | **Playwright (`#131`)** |
| TC-11 | UC 4.2.2 / #66 | Khách | Ở `/order` | Dán link ngoài miền `example.com`, sau đó dán link `drive.google.com` | Từ chối link ngoài; chấp nhận link Drive với nhãn `Chờ duyệt` | **Playwright (`#131`)** |
| TC-12 | UC 4.2.2 / #66 | Khách | Ở `/order` | Tải tệp > 50 MB hoặc chọn 11 tệp cùng lúc | Từ chối tệp vượt giới hạn 50 MB / chặn tệp thứ 11 (UI + trigger DB) | Thủ công / SQL |
| TC-13 | UC 4.2.1 / #67, #174 | Khách | Ở `/order` | Tải DOCX/PPTX/PDF nén và nhiều ảnh JPG/PNG cùng lúc | Đếm đúng số trang; nhiều ảnh tự gộp thành 1 tệp PDF | Thủ công |
| TC-14 | UC 4.2.3 / #68, #173 | Khách | Tệp 10 trang | Nhập khoảng trang `2-5, 8`, chọn giờ hẹn lấy hôm nay/ngày mai | Tính tiền theo 5 trang được chọn; lưu `due_at` đúng múi giờ VN | Thủ công |
| TC-15 | UC 4.2.4 / #64 | Nhân viên | Ở `/staff/orders` | Chọn khách, tải tệp, chỉnh cấu hình, thu trước và tạo đơn | Đơn tạo thành công, mã `DH-YYMMDD-NNN`, vào hàng đợi ngay | Thủ công |
| TC-16 | UC 4.2.1 / #132 | Khách vãng lai | Chưa đăng nhập | Mở `/order`, tải PDF nhưng chưa điền tên/SĐT | Nút `Đặt in` bị vô hiệu, nhắc `Vui lòng nhập họ tên và số điện thoại` | **Playwright (`#132`)** |

### 3.3. Theo dõi đơn, tạm dừng, hủy đơn (`UC 4.3`)
| Mã TC | UC / Issue | Vai trò | Điều kiện tiên quyết | Các bước thao tác | Kết quả mong đợi | Hình thức |
| --- | --- | --- | --- | --- | --- | --- |
| TC-17 | UC 4.3.1 / #70, #132 | Khách vãng lai | Đã tạo đơn ở `/order` | Mở `/order/tracking` | Không lộ mục `Đơn hàng gần đây` | **Playwright (`#132`)** |
| TC-18 | UC 4.3.1 / #70, #132 | Khách vãng lai | Có mã đơn `DH-...` | Nhập đúng mã đơn nhưng sai SĐT, sau đó nhập `#<mã-thường>` + SĐT viết liền | Sai SĐT báo không tìm thấy; đúng mã + SĐT chuẩn hóa hiển thị đúng đơn | **Playwright (`#132`)** |
| TC-19 | UC 4.3.1 / #70, #132 | Khách vãng lai | Đơn mẫu `DH-250524-015` | Tra cứu với `0977 888 999` và với `0912 345 678` | Đúng SĐT hiện `Hồ sơ xin việc (3 bộ)`; sai SĐT bị từ chối | **Playwright (`#132`)** |
| TC-20 | UC 4.3.2 / #69 | Nhân viên | Đơn ở `pending`/`quoted`/`queued` | Vào `/staff/printing`, bấm tạm dừng kèm lý do, sau đó bấm tiếp tục | Ghi `order_status_history`, chặn nếu thiếu lý do (< 3 ký tự) | Thủ công (Supabase) |
| TC-21 | UC 4.3.3 / #69 | Khách | Đơn đang `pending`/`quoted` và đơn đang `printing` | Thử hủy cả 2 đơn qua `/order/tracking` hoặc API | Chỉ cho hủy khi chưa vào in; từ chối khi đang in/hoàn thành | Thủ công (Supabase) |
| TC-22 | UC 4.3.4 / #71 | Hệ thống | Đơn `pending`/`quoted` quá 24h | Gọi `/api/cron/auto-cancel-orders` với `Bearer CRON_SECRET` | Đơn tự chuyển `cancelled`, ghi lịch sử bởi `system` | SQL smoke test / Thủ công |

### 3.4. Bảng giá, báo giá, đặt cọc, thanh toán, hoàn tiền & bảo vệ giá (`UC 4.4`)
| Mã TC | UC / Issue | Vai trò | Điều kiện tiên quyết | Các bước thao tác | Kết quả mong đợi | Hình thức |
| --- | --- | --- | --- | --- | --- | --- |
| TC-23 | UC 4.4.1 / #74, #75 | Admin | Ở `/admin/pricing` | Kiểm tra cấu hình bảng giá và tính thử theo khổ/màu/bậc số lượng | A4 trắng đen 50/100/500 trang khớp `15.000đ / 28.500đ / 135.000đ` | **Vitest** (`price-engine.test.ts`, `price-config.test.ts`, `order-pricing.test.ts`) |
| TC-24 | UC 4.4.2 / #76 | Hệ thống | Có báo giá `createdAt` | Kiểm tra hàm hiệu lực báo giá 30 phút | Đúng 30 phút hết hạn, số phút còn lại không âm | **Vitest** (`quote-rules.test.ts`) |
| TC-25 | UC 4.4.4 / #77, #222 | Hệ thống | Đơn ≤ 200k, > 200k, khách bỏ đơn ≥ 2 lần | Kiểm tra `computeDeposit` và cổng đặt in | ≤ 200k cọc `0`; > 200k cọc 50% tính đến đồng (tiền mặt thu làm tròn lên 1.000đ, QR giữ nguyên); bỏ đơn ≥ 2 lần trả trước 100% cho cả đơn ≤ 200k (`#222`) | **Vitest** (`quote-rules.test.ts`, `price-engine.test.ts`) + **Playwright (`#132`)** |
| TC-26 | UC 4.4.4 / #132, #222 | Khách vãng lai | SĐT `0938 445 566` (`noShowCount: 2`) | Đặt đơn lớn `209.000đ` và đơn nhỏ `20.000đ` (`#222`), bấm `Tôi đã chuyển khoản`, tra cứu lại | Cả hai đơn đều hiện `Cần trả trước toàn bộ`, cọc 100% (`209.000đ` / `20.000đ`), trạng thái `Đã báo chuyển khoản` | **Playwright (`#132`)** |
| TC-27 | UC 4.4.5 / #79, #81 | Nhân viên | Có đơn chờ xác nhận cọc | Ở `/staff/payments`, nhập mã giao dịch ≥ 6 ký tự rồi xác nhận nhận cọc | Trạng thái cọc chuyển `confirmed`, đơn tự sang hàng đợi in | **Playwright (`#131`)** |
| TC-28 | UC 4.4.5 / #80, #131 | Nhân viên | Đơn in xong chưa thu đủ tiền | Mở `PaymentDialog`, thử thu tiền mặt và VietQR | VietQR khóa nút nếu mã giao dịch < 6 ký tự; tiền mặt tính đúng tiền thối | **Playwright (`#131`)** |
| TC-29 | UC 4.4.6 / #82, #83 | Nhân viên / Admin | Đơn cần hoàn tiền 30.000đ và 120.000đ | Nhân viên vào `/staff/billing` duyệt cả 2 khoản | Khoản ≤ 50.000đ nhân viên duyệt được; > 50.000đ phải Admin duyệt | Thủ công (Supabase) |
| TC-30 | UC 4.4 / **#212** | Khách đăng nhập | Có đơn `pending` (`45.000đ`) | Gọi `PATCH /api/orders/[code]` hoặc RPC `transition_print_order` gửi `total_amount: 0`, `line_total: 0`; thử `UPDATE print_configs` | Bỏ qua trường tiền, tổng tiền giữ nguyên `45.000đ`; RLS chặn `UPDATE` (0 dòng); chặn đổi `copies` thẳng qua RPC | **SQL smoke test (PR #221)** |
| TC-31 | UC 4.4 / **#212** | Nhân viên | Có đơn `pending` | Gọi `transition_print_order` sửa `total_amount` lên `52.000đ` và gửi `null` | Đổi thành `52.000đ`; gửi `null` không đưa giá về `0` | **SQL smoke test (PR #221)** |
| TC-32 | UC 4.4 / **#213** | Khách | Gọi `POST /api/orders` | Giả mạo `totalAmount: 0`, `depositAmount: 0`, `unitPrice: 0`, `lineTotal: 0` | Server tự tính lại từ cấu hình in và bảng giá DB, lưu đúng giá và cọc | **Vitest** (`order-pricing.test.ts`, PR #221) + Thủ công API |

### 3.5. Hàng đợi, máy in, bảo trì (`UC 4.5`, `UC 4.6`)
| Mã TC | UC / Issue | Vai trò | Điều kiện tiên quyết | Các bước thao tác | Kết quả mong đợi | Hình thức |
| --- | --- | --- | --- | --- | --- | --- |
| TC-33 | UC 4.5.1 / #86–#88 | Hệ thống | Danh sách lệnh in có đơn in lại, chờ máy, gần hạn | Chạy kiểm tra quy tắc sắp xếp & ước tính chờ | Đơn in lại/chờ máy ưu tiên đầu, gợi ý đúng máy khả dụng | **Vitest** (`queue-rules.test.ts`) |
| TC-34 | UC 4.5.2 / #131 | Nhân viên | Đơn màu trong hàng đợi | Ở `/staff/printing`, bấm `Đẩy vào máy` | Máy đơn sắc (`MI-04`) bị khóa với lý do `Không in màu`; chọn được `MI-03` | **Playwright (`#131`)** |
| TC-35 | UC 4.6 / #89, #90 | Admin | Vào `/admin/maintenance` | Đổi trạng thái máy trong 6 trạng thái, lên lịch bảo trì | Tự ghi nhật ký trạng thái máy và không cho đẩy đơn vào máy bảo trì | Thủ công |

### 3.6. Tiến trình in, sự cố, giao nhận và thông báo (`UC 4.7`, `UC 4.8`)
| Mã TC | UC / Issue | Vai trò | Điều kiện tiên quyết | Các bước thao tác | Kết quả mong đợi | Hình thức |
| --- | --- | --- | --- | --- | --- | --- |
| TC-36 | UC 4.7.1 / #94, #131 | Nhân viên | Đơn đang ở `Đang in tại máy` | Nhập sản lượng đạt `120`, hỏng `0`, bấm `Lưu sản lượng`, `Hoàn tất in →`, `Đạt KCS`, `Chuyển thu ngân / Giao` | Tiến độ đạt `100%`, đơn chuyển đúng qua KCS (khi có gia công) và sang giao nhận | **Playwright (`#131`)** |
| TC-37 | UC 4.7.2 / #95, #96 | Nhân viên | Có máy đang in | Bấm `Báo cáo sự cố máy in` mức nghiêm trọng, sau đó điều phối sang máy khác | Máy chuyển `error`, phần đã in đạt được giữ nguyên không in trùng | Thủ công |
| TC-38 | UC 4.8.1 / #102, #131 | Nhân viên | Đơn đã in xong còn nợ `174.000đ` | Ở `/staff/payments`, kiểm tra nút `Xác nhận đã nhận đủ`, sau đó thu tiền rồi bàn giao | Nút bị khóa khi còn nợ; mở khóa sau khi thu đủ; khách thấy `Đã giao` ở `/order/tracking` | **Playwright (`#131`)** |
| TC-39 | UC 4.8.3 / #103, #104 | Nhân viên / Admin | Đơn chờ nhận > 1 ngày và > 7 ngày | Lưu lịch sử liên hệ; Admin xác nhận bỏ đơn quá 7 ngày | Ghi nhật ký liên hệ; `no_show_count` tăng và tự bật `is_prepay_required` khi ≥ 2 | Thủ công |

### 3.7. Khách hàng, hỗ trợ, bản quyền, kho, chốt ca & báo cáo (`UC 4.9`–`UC 4.12`)
| Mã TC | UC / Issue | Vai trò | Điều kiện tiên quyết | Các bước thao tác | Kết quả mong đợi | Hình thức |
| --- | --- | --- | --- | --- | --- | --- |
| TC-40 | UC 4.9 / #113, #114 | Khách / Nhân viên | Khách gửi yêu cầu ở `/order/support` | Nhân viên xử lý ở `/staff/care`, thử đóng khi chưa có kết quả | Chặn đóng khi thiếu kết quả; đóng thành công khi nhập đủ | Thủ công |
| TC-41 | UC 4.10 / #115, #121, #200 | Nhân viên | Đơn có tệp trùng danh mục cấm/hạn chế | Kiểm tra xác nhận đơn ở `/staff/printing` và duyệt tại `/staff/compliance` | Chặn xác nhận đơn chờ duyệt hoặc bị từ chối bản quyền | **Vitest** (`order-rules.test.ts`) + Thủ công |
| TC-42 | UC 4.11 / #106–#110 | Admin | Ở `/admin/inventory` | Thêm nhà cung cấp/vật tư, lập phiếu nhập kho, tiếp nhận cảnh báo tồn thấp | Tồn kho cộng đúng quy đổi, cảnh báo tự đóng khi vượt ngưỡng | Thủ công (Supabase) |
| TC-43 | UC 4.12 / #201, #202 | Nhân viên / Admin | Có giao dịch trong ca và hết tháng | Nhân viên chốt ca ở `/staff/shift`; Admin xử lý lệch và chốt kỳ ở `/admin/reconcile` | Không chốt trùng ca; chặn chốt kỳ khi chưa hết tháng hoặc còn lệch chưa xử lý | SQL + Thủ công |
| TC-44 | UC 4.12 / #119, #120 | Admin | Ở `/admin/reports` | Chọn khoảng ngày, xuất Excel/PDF | Tải đúng tệp báo cáo khớp số liệu view `v_daily_revenue` / `v_daily_orders` | Thủ công |

---

## 4. Hướng dẫn chạy bộ kiểm thử tự động

Chạy trong thư mục `frontend/`:

```bash
# 1. Unit test (Vitest)
npm test

# 2. Kiểm tra kiểu và lint
npm run lint
npm run typecheck

# 3. E2E Playwright chế độ mock (chạy tuần tự cả #131 và #132)
npm run test:e2e
# hoặc chạy riêng từng bộ:
npm run test:e2e:remote   # #131: luồng đặt đơn từ xa đến giao nhận
npm run test:e2e:guest    # #132: luồng khách vãng lai và tra cứu đơn

# 4. Migration, seed và pgTAP cục bộ (cần Docker)
npm run db:start
npm run db:reset
npm run db:test
```
