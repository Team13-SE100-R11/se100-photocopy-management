# Báo cáo kiểm thử toàn hệ thống PrintFlow – 28/12/2026

## 0. Kết quả sau khi sửa

Cả 33 lỗi và 3 lỗi tìm thêm đã được sửa ở nhánh `fix/loi-kiem-thu-2026-12-28`. Các mục từ 1 trở đi giữ nguyên hiện trạng **trước khi sửa** để đối chiếu.

> **Cần làm trước khi demo:** áp migration `20261230000000_sua_loi_kiem_thu.sql` lên Supabase Demo **cùng lúc** với bản code mới. Code mới gọi các hàm chỉ có trong migration này.

| Loại kiểm thử | Trước | Sau |
| --- | --- | --- |
| Lint | 0 lỗi, 19 cảnh báo | 0 lỗi, 0 cảnh báo |
| Typecheck | Đạt | Đạt |
| Build `USE_MOCK=true` / `USE_MOCK=false` | Đạt / build được nhưng 5 trang sập khi mở | Đạt / đạt, mở được mọi trang |
| Vitest | 113/113 | 126/126 |
| pgTAP | 40/40 | 73/73 |
| Playwright (dữ liệu mẫu) | 8/8 | 8/8 |
| Kịch bản API, phân quyền, RLS | 45/69 | 70/70 |
| Mở mọi trang, 4 vai trò, 2 cỡ màn hình | 5 trang sập | Không lỗi trên Chromium, Firefox, WebKit |
| `npm audit --omit=dev` | 8 lỗ hổng | 0 |
| Cảnh báo `Date.now()` trong log server | Có | Hết |

Vài mục trong kịch bản API đã đổi kỳ vọng theo quy tắc mới: đơn tại quầy của khách bỏ đơn nhiều lần bị từ chối đến khi thu đủ; `confirm_deposit` và `advance_status` đã bỏ; số lần tra cứu sai bị giới hạn.

### Cách sửa từng lỗi

| Mã | Đã sửa |
| --- | --- |
| BUG-01 | Các repository có nhánh dữ liệu thật; CI build thêm chế độ `USE_MOCK=false` |
| BUG-02 | Nhân viên dùng email nội bộ trong Auth, đăng nhập bằng tên hoặc số điện thoại; tài khoản tạo trước đó tự được bổ sung khi đăng nhập |
| BUG-03 | Database cấp mã `PN-YYMM-NNN` |
| BUG-04, BUG-06 | Bảng tiền, đơn, lịch sử chỉ ghi qua RPC; bỏ `advance_status` |
| BUG-05, BUG-17 | Server Action trả lỗi thay vì ném; giữ câu tiếng Việt của database, giấu lỗi kỹ thuật |
| BUG-07, BUG-08, BUG-09 | Chỉ vào hàng đợi khi thu đủ cọc, không tạm dừng, đã duyệt bản quyền; xác nhận cọc luôn có dòng thu tiền |
| BUG-10, BUG-12 | Hủy đơn đã thu tiền tự lập yêu cầu hoàn; tổng hoàn không vượt số đã thu |
| BUG-11, BUG-24 | Không tự hủy đơn đã báo chuyển khoản hoặc đã trả tiền; không báo cọc cho đơn đã hủy |
| BUG-13 | Quyền được kiểm ở menu, server và database |
| BUG-14, BUG-32 | Server tự đếm trang và dung lượng; từ chối tệp 0 byte; tệp không đếm được thì bắt nhập số trang |
| BUG-15 | Thống nhất 70, 100, 160 gsm; đổi cả dữ liệu cũ |
| BUG-16 | Hiện đúng số đã thu, trừ phần đã hoàn |
| BUG-18, BUG-21 | Quầy và online dùng chung quy tắc trả trước; cọc, phí hủy, hạn mức hoàn đọc từ chính sách đang hiệu lực |
| BUG-19, BUG-20 | Kiểm tra link, tên tệp, giờ hẹn, số bản; sai 10 lần trong 15 phút thì trả 429 |
| BUG-22 | Danh sách điều phối bỏ đơn đã xong, thêm ô tìm và nút "Xem thêm" |
| BUG-23 | Tên người dùng, thời gian, số đỏ ở menu lấy từ dữ liệu thật |
| BUG-25 | Thêm địa chỉ `localhost:3000` vào `config.toml` |
| BUG-26 | Header chống nhúng khung, `nosniff`, `Referrer-Policy`, CSP tối thiểu; bỏ `X-Powered-By`. CSP chưa giới hạn nguồn script |
| BUG-27 | `npm audit fix`, chuyển `shadcn` sang `devDependencies`. Còn 3 cảnh báo ở công cụ test (`vitest`), không vào bản chạy thật |
| BUG-28 đến BUG-31 | Nhãn "Chưa sẵn sàng giao", dòng "Làm tròn", trạng thái đang tải, tìm theo mã đơn hiện đúng khách |
| BUG-33 | **Lỗi tìm thêm sau bản đầu:** trừ kho dùng mã vật tư viết cứng và luôn tính theo ram. Nay chọn giấy theo khổ và định lượng, trừ theo tờ hoặc ram; không chắc loại nào thì báo trừ tay |

Ba lỗi tìm thêm khi sửa: cọc thu tại quầy không có dòng thu tiền; thu đủ cọc tự đẩy đơn đang tạm dừng hoặc chờ duyệt bản quyền vào hàng đợi; lệnh tự hủy có thể hủy đơn đã thu một phần tiền.

"Hai nút thiếu tên" ở trang hàng đợi (cuối mục 4.4) là báo nhầm: đó là link tệp nằm trong khung đang gập.

### Vẫn chưa kiểm thử

- Migration mới trên Supabase Demo; bản triển khai thật.
- Điện thoại thật, SMS và email thật.
- Tải lớn và nhiều người dùng đồng thời.
- Gọi AI thật ở nhánh `feat/254-docx-formatting`.

- **Phiên bản kiểm thử:** `main` tại commit `5ecf853`
- **Tài liệu đối chiếu:** [kich-ban-kiem-thu.md](kich-ban-kiem-thu.md), [huong-dan-su-dung.md](../huong-dan-su-dung.md), `docs/kien-truc/`, `docs/data/`, `docs/ui/`, `README.md`
- **Môi trường:** Supabase cục bộ (28 migration + seed), bản build production của Next.js, Chromium 1366 px và 390 px

## 1. Kết luận

Luồng chính chạy được từ đầu đến cuối trên dữ liệu thật: khách đặt in → đặt cọc → nhân viên xác nhận → in → KCS → thu tiền → bàn giao → khiếu nại. Các test tự động hiện có đều đạt.

Tuy vậy còn **32 lỗi**, trong đó 4 lỗi nghiêm trọng và 11 lỗi cao. Phần lớn nằm ở ba nhóm:

1. **Tiền và trạng thái đơn chưa được khóa ở database.** Giao diện chặn đúng, nhưng gọi API/RPC trực tiếp thì bỏ qua được cọc, công nợ và hạn mức hoàn tiền.
2. **Một số chức năng hỏng khi dùng dữ liệu thật**, vì test tự động trên giao diện chỉ chạy với dữ liệu mẫu.
3. **Thông báo lỗi nghiệp vụ không đến được người dùng** ở bản production.

| Mức | Số lỗi | Ý nghĩa |
| --- | --- | --- |
| Nghiêm trọng | 4 | Chức năng chính không dùng được, hoặc sai lệch tiền |
| Cao | 11 | Sai quy định nghiệp vụ, có thể mất tiền hoặc sai dữ liệu |
| Trung bình | 12 | Sai một phần, có cách tránh |
| Thấp | 5 | Hiển thị, dọn dẹp |

## 2. Kết quả từng loại kiểm thử

| Loại | Kết quả |
| --- | --- |
| Lint | 0 lỗi, 19 cảnh báo (biến không dùng) |
| Typecheck, build production | Đạt |
| Vitest | 113/113 đạt |
| Migration + seed từ đầu | 28/28 áp sạch |
| pgTAP | 40/40 đạt |
| Playwright có sẵn (dữ liệu mẫu) | 8/8 đạt |
| Mở mọi trang theo 4 vai trò, 2 cỡ màn hình | Đạt khi `USE_MOCK=true` + bật đủ `LIVE_MODULES`; 5 trang sập khi `USE_MOCK=false` (BUG-01) |
| Kiểm tra API, phân quyền, RLS (kịch bản viết thêm) | 45/69 đạt; 24 mục không đạt đã gộp vào các lỗi bên dưới |
| Bấm trên trình duyệt với dữ liệu thật | Xem mục 3 |
| `npm audit --omit=dev` | 8 lỗ hổng, 1 nghiêm trọng (BUG-27) |

## 3. Chức năng đã chạy đúng trên trình duyệt (dữ liệu thật)

- **Khách:** đặt in PDF, gộp nhiều ảnh, chọn khoảng trang, chặn quá 10 tệp và tệp trên 50 MB, chặn tài liệu cấm, bấm đúp không tạo hai đơn, báo đã chuyển cọc, tra cứu đơn, trạng thái tự cập nhật, OTP, đăng ký, gắn đơn vãng lai vào tài khoản, đổi mật khẩu bằng link, gửi khiếu nại và yêu cầu hỗ trợ.
- **Nhân viên:** xác nhận cọc, đẩy máy (máy đen trắng bị khóa với đơn màu), nhập sản lượng nhiều lần, KCS, báo sự cố và chuyển phần còn lại sang máy khác (4/10 bản đã in được giữ), thu tiền, chặn mã giao dịch trùng, bàn giao, đóng yêu cầu hỗ trợ, chốt ca có chênh lệch, chuyển khiếu nại cho Admin.
- **Admin:** nhà cung cấp, vật tư, phiếu nhập đầu tiên (2 ram = +1.000 tờ, cảnh báo tự đóng), chặn lịch bảo trì trùng, nhắc nhận hàng, xác nhận bỏ đơn quá 7 ngày, duyệt khiếu nại, xuất báo cáo Excel/PDF, khóa nhân viên (phiên cũ mất quyền ngay), không tự khóa được chính mình.

## 4. Danh sách lỗi

Đường dẫn mã nguồn tính từ `frontend/src/`, migration tính từ `supabase/migrations/`.

### 4.1. Nghiêm trọng

#### BUG-01 – Tắt dữ liệu mẫu thì 5 trang bị sập

- **Tái hiện:** đặt `NEXT_PUBLIC_USE_MOCK=false`, build, mở `/order/tracking`, `/staff/orders`, `/admin/orders`, `/staff/payments`, `/admin/inventory`.
- **Thực tế:** trang lỗi, log báo hàm "chưa nối backend".
- **Nguyên nhân:** `pick()` ([mock-config.ts:30](../../frontend/src/lib/mock-config.ts#L30)) ném lỗi khi không có bản thật, còn component gọi thẳng `orderRepository.getSavedSnapshot`, `orderRepository.listFinishings`, `stockRepository.list`, `settlementRepository.list`.
- **Cách sửa:**
  1. `listFinishings` là danh mục tĩnh: trả dữ liệu ở cả hai chế độ, không qua `pick()`.
  2. Ba hàm còn lại: truyền tham số thứ ba, ví dụ `pick("stockRepository.list", () => initialStock, () => [])`. `getSavedSnapshot` phải trả về **cùng một** tham chiếu rỗng để không lặp render.
  3. Thêm vào CI một job build với `USE_MOCK=false` và mở thử mọi trang.
- **Tránh tạm:** giữ `USE_MOCK=true` và bật đủ `NEXT_PUBLIC_LIVE_MODULES`.

#### BUG-02 – Nhân viên mới tạo không đăng nhập được

- **Tái hiện:** Admin tạo nhân viên ở `/admin/accounts`, rồi đăng nhập bằng tài khoản đó (cả tên đăng nhập lẫn số điện thoại).
- **Thực tế:** "Tài khoản hoặc mật khẩu không đúng". Supabase trả 422 `Phone logins are disabled`.
- **Nguyên nhân:** `createEmployeeAccount` ([actions.ts:152](../../frontend/src/modules/accounts/actions.ts#L152)) tạo người dùng Auth chỉ có số điện thoại, trong khi đăng nhập bằng số điện thoại đang tắt ở `supabase/config.toml`. Tài khoản seed vào được vì có email.
- **Cách sửa:** khi tạo, gán email nội bộ `<username>@staff.printflow.local` với `email_confirm: true`; khi đăng nhập, đổi tên đăng nhập/số điện thoại sang email này ở server. Tạo email cho các nhân viên đã có. Cách khác là bật Phone provider, nhưng phải bật ở mọi môi trường. Cần kiểm tra cấu hình trên Supabase Demo.
- **Kiểm tra lại:** thêm E2E "Admin tạo nhân viên → nhân viên đăng nhập".

#### BUG-03 – Mỗi tháng chỉ lưu được một phiếu nhập kho

- **Tái hiện:** lập một phiếu nhập, tải lại trang, lập phiếu thứ hai.
- **Thực tế:** "Mã vật tư / nhà cung cấp / phiếu nhập đã tồn tại". Cả hai phiếu đều mang mã `PN-2612-007`.
- **Nguyên nhân:** số thứ tự là hằng số ở trình duyệt, `useState(7)` ([inventory-workspace.tsx:123](../../frontend/src/app/_workspaces/inventory-workspace.tsx#L123)), nên về lại 7 sau mỗi lần tải trang.
- **Cách sửa:** sinh mã trong RPC lưu phiếu bằng sequence hoặc bảng đếm theo tháng, bỏ tham số `p_receipt_code`. Màn hình hiện "Cấp mã khi lưu", rồi hiện mã server trả về.

#### BUG-04 – Nhân viên ghi, sửa, xóa trực tiếp được dữ liệu tiền

- **Tái hiện:** dùng phiên nhân viên gọi thẳng Supabase REST.
- **Thực tế:** thêm được thanh toán đã xác nhận, sửa số tiền đã thu, xóa lịch sử đơn, và thêm phiếu hoàn **900.000đ** trạng thái "đã trả" dù hạn mức là 50.000đ (TC-29).
- **Nguyên nhân:** policy `for all` cho nhân viên trên `payments`, `refund_requests`, `invoices` (`20261222000000_pricing.sql:259-273`) và `order_status_history` (`20261223000000_orders.sql:390`).
- **Cách sửa:** chỉ cho đọc, mọi thao tác ghi đi qua RPC `security definer` có sẵn:

  ```sql
  drop policy payments_staff_all on public.payments;
  create policy payments_staff_select on public.payments
    for select to authenticated using (public.is_staff_or_admin());
  revoke insert, update, delete on public.payments from authenticated;
  -- Làm tương tự với refund_requests, invoices, order_status_history
  ```

  Trước khi áp, tìm các chỗ đang `.insert()`/`.update()` thẳng vào bốn bảng này và chuyển sang RPC. Sửa cả ma trận quyền trong `docs/data/`, vì đang ghi nhân viên "Toàn quyền". Thêm pgTAP cho từng bảng.

### 4.2. Cao

#### BUG-05 – Thông báo lỗi nghiệp vụ hiện thành "Minified React error #441"

- **Tái hiện (bản production):** tạo nhân viên trùng số điện thoại; hoặc xác nhận bỏ đơn khi đơn chưa có phiên in hoàn tất.
- **Nguyên nhân:** Server Action dùng `throw new Error(...)`; Next.js che nội dung lỗi ở production. Có 87 chỗ: `accounts/actions.ts` (22), `care-actions.ts` (19), `claim-actions.ts` (26), `delivery/actions.ts` (11), `production/actions.ts` (9).
- **Cách sửa:** trả `{ ok: false, error }` như [orders/actions.ts](../../frontend/src/modules/orders/actions.ts) đang làm. Tách hàm `run()` và lớp `UserError` ra `lib/`, bọc các action trên, nơi gọi kiểm tra `res.ok`. Lỗi không phải `UserError` thì ghi log và trả câu chung.

#### BUG-06 – Đổi trạng thái đơn không theo thứ tự

- **Tái hiện:** nhân viên gọi `PATCH /api/orders/{mã}` với `advance_status`.
- **Thực tế:** đơn `pending` nhảy thẳng sang `delivered` khi còn nợ toàn bộ; đơn đã hủy quay lại `queued`.
- **Nguyên nhân:** nhánh `advance_status` (`20261226010000_orders_pricing_security.sql:301`) chỉ kiểm tra trạng thái đích có hợp lệ.
- **Cách sửa:** giao diện không dùng thao tác này, nên gọn nhất là **bỏ** `advance_status` khỏi RPC và API. Nếu giữ, chỉ cho `queued → printing → completed`; `delivered` chỉ đặt qua `confirm_delivery`.

#### BUG-07 – Xác nhận được đơn chưa cọc, đang tạm dừng, chưa duyệt bản quyền

- **Tái hiện:** gọi `PATCH` với `confirm` cho từng loại đơn.
- **Thực tế:** cả ba đều vào hàng đợi, gồm đơn còn thiếu cọc 190.000đ. Riêng tài liệu chờ duyệt bản quyền vẫn bị chặn ở bước in.
- **Nguyên nhân:** `confirmBlocker` chỉ chạy ở Server Action; nhánh `confirm` của RPC (dòng 246) chỉ kiểm tra trạng thái.
- **Cách sửa:** thêm vào đầu nhánh `confirm`:

  ```sql
  if v_order.is_paused then
    raise exception 'Đơn đang tạm dừng, hãy tiếp tục đơn trước';
  end if;
  if v_order.deposit_required > 0 and v_order.deposit_state <> 'confirmed' then
    raise exception 'Đơn chưa nhận đủ tiền cọc';
  end if;
  -- Chặn thêm khi copyright_reviews của đơn còn bản ghi chờ duyệt
  ```

#### BUG-08 – Trả 1.000đ vẫn được tính là đủ cọc

- **Tái hiện:** gọi `record_order_payment` loại `deposit`, số tiền 1.000đ, cho đơn cần cọc 190.000đ.
- **Thực tế:** `deposit_state = confirmed`, đơn vào hàng đợi.
- **Nguyên nhân:** `if p_kind = 'deposit' or (v_paid + v_amount) >= v_order.deposit_required` (`20261224000000_payments_refunds_rpcs.sql:120`).
- **Cách sửa:** bỏ vế `p_kind = 'deposit' or`. Khi chưa đủ, vẫn ghi khoản thu và báo số còn thiếu.

#### BUG-09 – Xác nhận cọc qua API không ghi khoản thu

- **Tái hiện:** gọi `PATCH` với `confirm_deposit`.
- **Thực tế:** đơn thành "đã cọc" nhưng bảng `payments` không có dòng nào, nên doanh thu, công nợ, chốt ca đều sai. Nút trên giao diện dùng đường khác và ghi đúng.
- **Cách sửa:** bỏ `confirm_deposit` khỏi API và RPC `transition_print_order`, chỉ giữ `record_order_payment`.

#### BUG-10 – Hủy đơn đã cọc thì không có cách hoàn tiền

- **Tái hiện:** ở `/staff/printing`, hủy một đơn đã cọc 190.000đ, rồi mở `/staff/billing`.
- **Thực tế:** không có yêu cầu hoàn nào được tạo, không có nhắc nhở, và đơn đã hủy **không có** trong danh sách chọn đơn để hoàn.
- **Nguyên nhân:** `listBillingOrdersFromDb` lọc `.neq("status", "cancelled")` ([supabase.ts:122](../../frontend/src/modules/pricing/repositories/supabase.ts#L122)); nhánh `cancel` không xét tiền đã thu.
- **Cách sửa:** trong nhánh `cancel`, nếu đơn đã thu tiền thì tạo `refund_requests` trạng thái `pending` theo chính sách hoàn. Danh sách hoàn tiền lấy thêm đơn đã hủy còn tiền chưa hoàn. Hộp thoại hủy ghi rõ số tiền sẽ hoàn.

#### BUG-11 – Tự hủy cả đơn khách đã báo chuyển khoản

- **Tái hiện:** khách bấm "Tôi đã chuyển khoản", để quá 24 giờ, chạy cron.
- **Thực tế:** đơn bị hủy khi `deposit_state = 'reported'`.
- **Nguyên nhân:** `auto_cancel_unconfirmed_orders` (`20261223000000_orders.sql:882`) không xét trạng thái cọc.
- **Cách sửa:** thêm `and o.deposit_state <> 'reported'` và thông báo cho nhân viên đối soát khi đơn quá hạn mà khách đã báo chuyển.

#### BUG-12 – Hoàn tiền nhiều hơn số khách đã trả

- **Tái hiện:** tạo yêu cầu hoàn 120.000đ cho đơn mới trả 95.000đ, Admin duyệt.
- **Thực tế:** tạo và duyệt đều thành công.
- **Cách sửa:** trong RPC tạo và duyệt, khóa dòng đơn (`for update`) rồi kiểm tra: tổng đã hoàn + khoản đang chờ + khoản mới ≤ tổng đã thu. Kiểm tra lại lúc duyệt.

#### BUG-13 – Bảng phân quyền không có tác dụng (UC 4.1.6)

- **Tái hiện:** Admin bỏ quyền "Thu tiền và xuất hóa đơn" của nhân viên, lưu, nhân viên đăng nhập lại.
- **Thực tế:** nút "Thu tiền" vẫn hiện và vẫn thu được.
- **Nguyên nhân:** `role_permissions` chỉ được màn hình phân quyền đọc và ghi; các RPC và trang chỉ kiểm tra vai trò.
- **Cách sửa:** tạo hàm `public.has_permission(p_code text)` đọc `role_permissions` của người đang gọi, dùng nó trong các RPC tương ứng, và ẩn menu/nút theo quyền. Nếu chưa kịp, chuyển màn hình này sang chỉ xem để không gây hiểu nhầm.

#### BUG-14 – Server tin số trang do trình duyệt gửi

- **Tái hiện:** gọi `POST /api/orders` với tệp đã tải lên, khai `pageCount: 1` và dung lượng sai.
- **Thực tế:** đơn được nhận, tính giá theo 1 trang, đánh dấu "tự động đếm".
- **Cách sửa:** server đọc dung lượng thật từ Storage; với PDF thì tải về, đếm bằng `pdf-lib` rồi mới tính giá. Tệp không đếm được thì lưu `customer_declared` và hiện nhãn "Cần kiểm tra số trang" cho nhân viên.

#### BUG-15 – Định lượng giấy trên phiếu in khác loại khách chọn

- **Tái hiện:** khách chọn "Giấy thường 70gsm", xem đơn ở trang theo dõi và thẻ in.
- **Thực tế:** hiện **80gsm**. Theo mã nguồn, giấy dày 100gsm được lưu là 150 và giấy bìa 160gsm là 300, nên nhân viên có thể lấy sai giấy.
- **Nguyên nhân:** [portal-order.tsx:283](../../frontend/src/modules/orders/components/portal/portal-order.tsx#L283), dòng 310 và [order-intake.tsx:476](../../frontend/src/modules/orders/components/order-intake.tsx#L476) gửi số cũ.
- **Cách sửa:** tạo một hằng số chung `{ ford80: 70, couche150: 100, couche300: 160 }` và dùng ở cả ba chỗ. Sửa cùng lúc `resolvePaperKey` ([order-pricing.ts:189](../../frontend/src/modules/pricing/services/order-pricing.ts#L189)) và [reorder.ts:42](../../frontend/src/modules/orders/services/reorder.ts#L42), nếu không giá sẽ sai. Viết migration đổi dữ liệu cũ.

### 4.3. Trung bình

#### BUG-16 – Khách thấy "Đã thu 0đ" dù đã trả đủ

- **Tái hiện:** xem đơn 348.000đ đã trả đủ và đã giao ở hồ sơ và trang theo dõi.
- **Nguyên nhân:** truy vấn đơn không lấy `payments`, nên `amountPaid` luôn trống ([customer-profile.tsx:144](../../frontend/src/modules/accounts/components/customer-profile.tsx#L144), [order-tracking.tsx:330](../../frontend/src/modules/orders/components/portal/order-tracking.tsx#L330)).
- **Cách sửa:** thêm `payments ( amount, status )` vào `ORDER_SELECT`, cộng các khoản `confirmed` (trừ khoản đã hoàn). Với khách vãng lai, tính ở API tra cứu.

#### BUG-17 – API đơn hàng giấu lý do lỗi

- **Tái hiện:** hai người cùng sửa một đơn; hoặc gửi tệp thuộc danh mục cấm qua API.
- **Thực tế:** chỉ nhận "Không cập nhật được đơn hàng." hoặc "Không tạo được đơn hàng.", thay vì "Đơn hàng đã được cập nhật bởi người khác".
- **Nguyên nhân:** lỗi của Supabase không phải `instanceof Error` ([route.ts:390](../../frontend/src/app/api/orders/route.ts#L390), [\[code\]/route.ts:410](../../frontend/src/app/api/orders/[code]/route.ts#L410)).
- **Cách sửa:** viết `dbErrorMessage(e)`: mã `40001` → câu "đã được cập nhật bởi người khác"; `P0001` và `23514` do RPC/trigger tự báo → dùng `e.message`; còn lại → câu chung và ghi log. Lưu ý `23514` cũng là mã của ràng buộc CHECK thường, nên chỉ hiện các câu tiếng Việt do mình đặt.

#### BUG-18 – Đơn tại quầy không yêu cầu trả trước với khách bỏ đơn ≥ 2 lần

- **Tái hiện:** lập đơn tại quầy cho "Hồ Hay Bỏ Đơn".
- **Thực tế:** đơn vào hàng đợi với cọc 0đ, không có cảnh báo.
- **Cách sửa:** áp cùng quy tắc trả trước của đơn online cho kênh `counter`. Nếu nhóm muốn miễn cho đơn tại quầy thì ghi rõ vào tài liệu và hiện cảnh báo cho nhân viên.

#### BUG-19 – API nhận dữ liệu đơn không hợp lệ

- **Thực tế:** nhận link ngoài Google Drive/OneDrive; nhận tệp link tên `virus.exe` (hiện thành link bấm được cho nhân viên); giờ hẹn trong quá khứ bị âm thầm đổi thành 1 giờ sau; số bản `-5` bị đổi thành 1.
- **Cách sửa** ([orders/route.ts](../../frontend/src/app/api/orders/route.ts) dòng 134, 176, 219): chỉ cho `https` và các tên miền `drive.google.com`, `docs.google.com`, `onedrive.live.com`, `1drv.ms`, `*.sharepoint.com`; kiểm tra đuôi tệp với cả link; từ chối giờ hẹn quá khứ và số bản không phải số nguyên dương.

#### BUG-20 – Tra cứu đơn không giới hạn số lần thử

- **Tái hiện:** gửi 60 yêu cầu sai liên tiếp tới `/api/orders/lookup`; không lần nào trả 429.
- **Quy định:** `docs/kien-truc/04-quy-uoc-api.md` yêu cầu 429. Mã đơn lại tăng tuần tự nên dễ dò.
- **Cách sửa:** lưu số lần sai theo IP và mã đơn trong một bảng, quá 10 lần/15 phút thì trả 429, tương tự cách `phone-otp` đang làm.

#### BUG-21 – Chính sách cọc mới không áp dụng cho đơn mới

- **Tái hiện:** Admin ban hành ngưỡng cọc 100.000đ, khách đặt đơn 150.000đ.
- **Thực tế:** màn hình báo "Đã lưu chính sách mới" nhưng đơn không yêu cầu cọc. README có ghi giới hạn này, còn giao diện thì không.
- **Cách sửa:** khi tính giá ở server, đọc chính sách đang hiệu lực (ngưỡng, tỷ lệ cọc, phí hoàn) và lưu mã phiên bản vào đơn. Trước mắt, ghi chú trên màn hình chính sách.

#### BUG-22 – Không hủy hoặc tạm dừng được đơn cũ

- **Tái hiện:** khi có trên 15 đơn, mở mục "Điều phối đơn trực tuyến & tại quầy".
- **Thực tế:** chỉ có 15 đơn mới nhất, không có phân trang hay tìm kiếm.
- **Nguyên nhân:** `SHOWN = 15` ([order-control-list.tsx:9](../../frontend/src/modules/orders/components/order-control-list.tsx#L9)).
- **Cách sửa:** bỏ đơn đã giao/đã hủy khỏi danh sách, thêm ô tìm theo mã hoặc số điện thoại và nút "Xem thêm".

#### BUG-23 – Dữ liệu mẫu lẫn trong màn hình thật

| Chỗ hiển thị | Dữ liệu cứng | Vị trí |
| --- | --- | --- |
| Phiếu nhập kho, người lập | "Lê Văn Hùng", dù Admin đang đăng nhập | `inventory/components/receive-dialog.tsx:191` |
| Báo sự cố, người báo (khi không truyền `reporter`) | "Lê Văn Hùng" | `production/components/incident-dialog.tsx:115` |
| Cảnh báo tồn kho | "Cập nhật lúc 09:42 hôm nay" | `inventory/components/stock-alerts.tsx:31` |
| Tổng quan định mức | "Kỳ kiểm kê: Tháng 05/2025" | `inventory/components/stock-overview.tsx:76` |
| Số đỏ ở menu Hỗ trợ | Luôn là 1, vì đếm `careSeed` | `components/layout/admin-sidebar.tsx:16` |

- **Cách sửa:** lấy tên từ phiên đăng nhập, thời gian từ lần tải gần nhất, kỳ từ ngày hiện tại. Số đỏ lấy số yêu cầu `open` trong database khi `isLive("accounts")`.

#### BUG-24 – Báo đã chuyển cọc cho đơn đã hủy

- **Thực tế:** `report_deposit` thành công với đơn `cancelled`.
- **Cách sửa:** ở nhánh `report_deposit` (dòng 264), chỉ cho phép khi đơn là `pending` hoặc `quoted`.

#### BUG-25 – Link đặt lại mật khẩu trỏ sai địa chỉ

- **Tái hiện (cục bộ):** xin link đặt lại mật khẩu và bấm link trong email.
- **Thực tế:** về `http://127.0.0.1:3000/?code=…` thay vì `/reset-password`. Khi mở đúng `/reset-password?code=…` thì đổi mật khẩu được.
- **Nguyên nhân:** `additional_redirect_urls` chỉ có `https://127.0.0.1:3000`.
- **Cách sửa:** thêm `http://localhost:3000/**` và `http://127.0.0.1:3000/**` vào `supabase/config.toml`. Trên Supabase Demo, kiểm tra Redirect URLs có tên miền đang triển khai.

#### BUG-26 – Thiếu header bảo mật

- **Thực tế:** không có `Content-Security-Policy`, `X-Frame-Options`; lộ `X-Powered-By`.
- **Cách sửa:** trong `next.config.ts`, đặt `poweredByHeader: false` và thêm `headers()` với `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`. Bật CSP ở chế độ `Report-Only` trước.

#### BUG-27 – Thư viện có lỗ hổng

- **Thực tế:** 8 lỗ hổng ở dependency chính; `cross-spawn` mức nghiêm trọng, còn lại là `minimatch` mức trung bình.
- **Cách sửa:** chạy `npm audit fix`, chuyển `shadcn` sang `devDependencies`, chạy lại toàn bộ test.

### 4.4. Thấp

| Mã | Lỗi | Cách sửa |
| --- | --- | --- |
| BUG-28 | Cột bàn giao hiện "Chờ khách nhận" cho đơn chưa in | Trong `settlement-table.tsx`, chỉ hiện nhãn này khi đơn `completed`; trước đó hiện "Chưa in xong" |
| BUG-29 | Tổng tiền làm tròn lên 1.000đ (1.500đ → 2.000đ) mà không giải thích | Thêm dòng "Làm tròn" vào báo giá; thống nhất đơn vị làm tròn với bảng giá và tài liệu |
| BUG-30 | Trang kho báo "Chưa có vật tư nào" và "Chưa có đơn chờ thanh toán" khi dữ liệu còn đang tải | Thêm trạng thái `loading`, khóa nút "Nhập kho" đến khi tải xong |
| BUG-31 | Tìm mã đơn trên thanh đầu trang ra danh sách khách hàng, khung chi tiết hiện một khách khác | Mở thẳng đơn khi từ khóa là mã đơn; chọn dòng đầu của kết quả sau khi lọc |
| BUG-32 | PDF hỏng hoặc 0 byte vẫn được thêm vào giỏ, tính là 1 trang | Từ chối tệp 0 byte; tệp không đọc được thì bắt khách tự nhập số trang trước khi đặt |

Ngoài ra có vài điểm nhỏ nên dọn: hai nút biểu tượng ở trang hàng đợi in thiếu tên cho trình đọc màn hình; bảng khách hàng bị cắt cột ở 1366 px; log có cảnh báo `Date.now()` khi prerender; 19 cảnh báo lint.

## 5. Tài liệu không khớp hệ thống

| Tài liệu | Ghi | Thực tế |
| --- | --- | --- |
| `docs/ui/sitemap.md` | `/` chuyển sang `/order` | `/` là trang giới thiệu |
| `docs/ui/sitemap.md` | Có điểm tích lũy | Với dữ liệu thật luôn là 0 |
| `docs/kien-truc/04-quy-uoc-api.md` | Lỗi dạng `{ error: { code, message } }` | `{ error: "…" }`, đa số mã 400 |
| README và `kich-ban-kiem-thu.md` | Tài khoản thử khác nhau | Cần thống nhất một bộ |
| Quy định mã giao dịch | Giao diện thu tiền: từ 6 ký tự | Database và màn hình hoàn tiền: từ 5 |
| `theo-doi-loi.md` | Vitest 110 test | 113 test |

## 6. Thứ tự sửa đề xuất

1. **Trước buổi demo:** BUG-02, BUG-03, BUG-05, BUG-15, BUG-16, BUG-23. Đây là các lỗi dễ lộ khi trình diễn.
2. **Khóa luồng tiền, gộp một migration:** BUG-04, BUG-06 đến BUG-12, BUG-24. Kèm pgTAP cho từng quy tắc.
3. **Phân quyền và dữ liệu đầu vào:** BUG-13, BUG-14, BUG-18 đến BUG-21.
4. **Phần còn lại**, cùng BUG-01 và E2E chạy với Supabase thật trong CI để tránh tái diễn.

Theo quy ước ở [theo-doi-loi.md](theo-doi-loi.md), mỗi lỗi cần một issue gắn nhãn `bug`.

## 7. Chưa kiểm thử

- Supabase Demo và bản triển khai thật; mọi kết quả ở trên là trên môi trường cục bộ.
- Điện thoại thật (chỉ giả lập 390 px), trình duyệt Safari và Firefox.
- Gửi SMS và email thật: OTP được bắt bằng máy chủ giả, email bằng Mailpit.
- Chốt kỳ báo cáo: nút bị khóa đến hết tháng, nên mới chỉ kiểm tra việc khóa.
- Tệp DOCX và link Drive thật trên giao diện, tự trừ kho sau khi in, và lập phiên bản bảng giá mới.
- Tải lớn và nhiều người dùng đồng thời.
- Nhánh `feat/254-docx-formatting`: mới chạy Vitest (176/176 đạt), chưa build hay thử trên trình duyệt.
