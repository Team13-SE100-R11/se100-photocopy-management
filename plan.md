# Kế hoạch hoàn thành các issue của Truong102006 · PrintFlow

Ngày đối chiếu 21/12/2026 · [GitHub Project](https://github.com/orgs/Team13-SE100-R11/projects/1) · [Danh sách issue đang mở](https://github.com/Team13-SE100-R11/se100-photocopy-management/issues?q=is%3Aissue%20is%3Aopen%20assignee%3ATruong102006)

**Mục tiêu** là hoàn thành 22 issue con và nghiệm thu 4 issue cha. Trong 22 issue con, 4 issue chỉ yêu cầu giao diện PC/mobile với dữ liệu giả. Có thể nghiệm thu riêng 4 issue này trước khi tích hợp Supabase. Ba issue thiết kế bảng #12, #16, #17 đã đóng và là đầu vào cho triển khai.

| Issue cha | Issue con | Kết quả cần bàn giao |
|---|---|---|
| [#57 Tài khoản](https://github.com/Team13-SE100-R11/se100-photocopy-management/issues/57) | #58–63, #172 | Ba vai trò đăng nhập được, khách vãng lai đặt đơn và nhận lại lịch sử sau xác minh |
| [#93 Tiến trình in](https://github.com/Team13-SE100-R11/se100-photocopy-management/issues/93) | #94–98 | Theo dõi số bản đạt, xử lý sự cố, chuyển máy và in lại đúng số lượng |
| [#99 Giao nhận](https://github.com/Team13-SE100-R11/se100-photocopy-management/issues/99) | #100–105 | Theo dõi đơn trực tiếp, giao hàng, thu đủ tiền, nhắc và xử lý đơn bỏ |
| [#112 Chăm sóc khách hàng](https://github.com/Team13-SE100-R11/se100-photocopy-management/issues/112) | #113–116 | Hồ sơ, lịch sử, hỗ trợ và xử lý khiếu nại trong 48 giờ |

Các ô dưới đây đánh dấu khi đã có bằng chứng nghiệm thu. Kế hoạch dựa trên việc đọc source và nội dung issue, chưa xác nhận ứng dụng chạy thực tế hay migration đã được áp dụng trên Supabase dev.

## 0. Bảo toàn code và đồng bộ nền dự án

Local đang ở `cd2d0dc`, có 21 file sửa và nhiều file mới. [main trên GitHub tại 7e99420](https://github.com/Team13-SE100-R11/se100-photocopy-management/tree/7e99420da8aa22a20ce06556463fbf47d80c2dba) đã có Supabase và thay đổi cả luồng đơn hàng. Đây là việc đầu tiên cần giải quyết trước khi viết thêm code.

1. Chạy `git status --short --untracked-files=all`, kiểm tra diff và tạo nhánh local `wip/truong102006-before-sync`. Lưu một commit tạm gồm source đã rà, package và cấu hình mẫu. Kiểm tra đủ file mới như `claims-store.ts`, `delivery-store.ts`, `customer-profile.tsx` và trang reset. Để riêng `outputs/`, file môi trường thật và khóa bí mật.
2. Chạy `git fetch origin`, tạo nhánh tích hợp từ `origin/main`. Dùng `git diff origin/main...wip/truong102006-before-sync -- frontend` để xem phần tự sửa. Chuyển từng nhóm thay đổi theo các PR bên dưới bằng cách áp dụng diff từ commit gốc đến commit tạm và giải quyết xung đột theo từng hunk. Giữ nhánh tạm đến khi kiểm đủ thay đổi.
3. Ưu tiên đối chiếu `lib/supabase/client.ts`, `inventory-workspace.tsx`, `queue-workspace.tsx`, `tracking-store.ts`, `tracking-mock.ts`, `job-card.tsx`, `compliance-workspace.tsx` và các file export. Giữ kiểu đơn hàng mới trên main, ghép thêm trường và hành vi còn thiếu. Hợp nhất package.json trước khi tạo lại lockfile bằng npm trong frontend.
4. Dùng lại [migration #5](https://github.com/Team13-SE100-R11/se100-photocopy-management/blob/7e99420da8aa22a20ce06556463fbf47d80c2dba/supabase/migrations/20261117000000_shared_tables.sql). So sánh với schema dev và migration reports trước khi thêm migration theo phân hệ. Nền đã có roles, accounts, customers, printers, print_orders, một số policy RLS và trigger trả trước. Ghi các thay đổi bổ sung vào migration mới. Đối chiếu khóa ngoại với bảng thực tế trước khi áp dụng DDL trong docs.
5. Trong frontend, chạy `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build`. Ghi riêng lỗi có sẵn trên main và lỗi sau khi ghép. Kiểm tra trang báo cáo vẫn đọc được dữ liệu theo cấu hình cũ.

**Hoàn tất bước 0** khi mọi thay đổi local đã được phân vào PR hoặc ghi rõ lý do bỏ, client Supabase chỉ có một phiên bản và có thể dựng DB phát triển từ migration.

## 1. Thứ tự triển khai đề xuất

Ước lượng cho một người, theo ngày làm việc thực tế, chưa tính thời gian chờ review hoặc cấp quyền. Tổng khoảng **18–26 ngày**. Điều chỉnh sau bước 0 theo mức độ xung đột và tình trạng DB dev.

| Đợt | Ngày công | Phạm vi PR | Điều kiện bắt đầu |
|---|---:|---|---|
| A | 1–2 | Đồng bộ, đối chiếu UI #63, #98, #105, #116 | Có bản lưu local |
| B | 3–4 | Auth, quyền và nhân viên #58, #59, #60, #172 | Client và schema nền đã ghép |
| C | 2–3 | Khách vãng lai, liên kết và hồ sơ #61, #62, #113 | Có định danh Auth và hợp đồng tạo đơn |
| D | 2–3 | Sự kiện và Realtime #100, #101 | Có quyền đọc đơn và dữ liệu mẫu hai khách |
| E | 3–4 | Phiên in, sự cố và điều phối #94, #95, #96 | Đã thống nhất hạng mục in, máy và hàng đợi |
| F | 3–4 | Giao nhận, nhắc và bỏ đơn #102, #103, #104 | Có mốc hoàn thành, sự kiện và dịch vụ thanh toán |
| G | 3–4 | Hỗ trợ #114, dùng chung luồng in lại #97 với #115 | Có đơn giao thành công và API hàng đợi |
| H | 1–2 | Chạy kịch bản tích hợp, cập nhật tài liệu và đóng 4 issue cha | Các PR con đã tích hợp |

Mỗi đợt có thể tách nhiều PR nhỏ. #114 có thể làm ngay sau C. Nếu hệ thống thanh toán chưa sẵn sàng, triển khai phần nhắc nhận của F và phần hỗ trợ của G trước.

### Quy ước tích hợp

- Đường dẫn source bên dưới tính từ [frontend/src](frontend/src/). Giữ luồng component → Server Action hoặc Route Handler → service → repository. Tách các hàm đang thao tác state trong workspace thành nghiệp vụ có thể gọi từ nhiều màn hình.
- Dùng lại `lib/supabase/{client,server,admin}.ts` trên main. Dùng client theo phiên cho nghiệp vụ thông thường. Chỉ gọi client đặc quyền phía server sau khi kiểm quyền, giới hạn dữ liệu trả về. Đọc vai trò và người thao tác từ phiên đã xác thực.
- Theo [quy ước mock](frontend/src/mocks/README.md), dùng `isLive(module)` và `NEXT_PUBLIC_LIVE_MODULES` để chuyển từng phân hệ. Tách repository mẫu và thật cùng kiểu đầu vào, đầu ra. Khi chạy thật, báo lỗi kết nối rõ ràng, tránh tự chuyển sang localStorage. Bật đồng bộ các phân hệ dùng chung một đơn khi nghiệm thu.
- Phối hợp #6 để có Admin, hai nhân viên, hai khách, một khách vãng lai, hai máy tương thích, đơn đang in, đơn chờ nhận và đơn đã giao. Nếu chưa có seed, dùng fixture cùng định dạng trong môi trường dev. Không dùng tài khoản demo làm tài khoản thật.
- Chốt với nhóm orders (#65, #70) cách tạo đơn, tra cứu khách vãng lai và ID hạng mục. Với printers (#85, #86, #91), chốt trạng thái máy, điều phối và ưu tiên. Với pricing (#77, #81), chốt cách lấy số dư, xác nhận thanh toán và chính sách trả trước. Với #148, chốt bảng được phát Realtime và người nhận. Ghi kiểu dữ liệu, lỗi và ví dụ phản hồi trong từng PR.

## 2. Đợt A · Nghiệm thu giao diện với dữ liệu giả

Đối chiếu mockup #36, #43, quy tắc #21, component #123 và [responsive.md](docs/ui/responsive.md). Bốn issue có hạn gốc 23/11 đã qua. Ưu tiên ghi nhận phần đã có và chỉ bổ sung thiếu sót. Đề xuất kiểm tra ở 390 px và 1366 px, kèm ảnh hai kích thước cho từng PR.

| Hoàn tất | Màn hình và thao tác cần kiểm tra | Bằng chứng đạt |
|---|---|---|
| [ ] #63 | `/login`, `/admin/accounts` với LoginForm, AccountManager và Table | Đăng nhập nhân viên, báo sai mật khẩu, thêm và khóa mẫu, xác nhận, hủy, không tự khóa. Bảng chuyển thành thẻ trên điện thoại |
| [ ] #98 | `/staff/printing`, QueueBoard, JobCard và IncidentDialog | Bắt đầu, nhập số bản đạt, báo lỗi, xem lịch sử, chọn máy khác hoặc chờ. Trên mobile vẫn bấm được nút lưu và đóng |
| [ ] #105 | `/staff/payments` và chuông phía nhân viên | Thấy số dư, đơn chờ nhận, liên hệ và cảnh báo quá hạn. Kiểm tra cả AdminNotifications vì chuông của khách ở PortalNotifications là màn khác |
| [ ] #116 | `/staff/customers`, `/staff/care`, `/staff/compliance` | Tìm theo điện thoại, xem lịch sử, trả lời yêu cầu, tiếp nhận khiếu nại và chuyển Admin. Form hiển thị lỗi và dùng được trên mobile |

Kiểm tra danh sách trống, thao tác đang lưu, lỗi và thử lại. Nếu thiếu dữ liệu mẫu, bổ sung ở repository mock. Đóng từng issue UI sau khi đối chiếu đủ các màn hình theo mockup và có bằng chứng review.

## 3. Đợt B và C · Tài khoản, khách vãng lai và hồ sơ

Tham chiếu [thiết kế accounts](docs/data/accounts.md). Luồng đăng nhập local dùng mảng trong `auth-users.ts`, còn trang reset đang gọi Supabase. Cần thống nhất nguồn xác thực trước khi nghiệm thu.

- [ ] **#58 · Đăng ký, đăng nhập, đăng xuất.** Sửa `app/login/actions.ts`, `lib/auth.ts`, `lib/session.ts`. Đăng ký khách qua Supabase Auth, gắn `accounts.auth_user_id` và vai trò customer phía server. Xử lý trường hợp cần xác nhận email và thử lại khi tạo hồ sơ thất bại. Đăng nhập bằng email hoặc ánh xạ số điện thoại/tên đăng nhập sang định danh Auth phía server. Đăng xuất xóa phiên và làm mới giao diện. **Đạt khi** tài khoản mới vẫn dùng được sau khi khởi động lại, đăng nhập đúng khu vực và đăng xuất xong không vào lại trang riêng.
- [ ] **#59 · Phân quyền.** Cập nhật `proxy.ts` và `requireRole` theo phiên Supabase. Kiểm tra lại quyền trong từng action. Rà policy nền bằng `current_account_id()`, `current_role_code()` và `is_active`. Giới hạn quyền ghi trực tiếp của nhân viên đối với bộ đếm bỏ đơn và các thao tác dành riêng cho Admin. Bổ sung RLS cùng mỗi bảng mới ở các đợt sau. **Đạt khi** khách A không đọc được đơn, thông báo hoặc khiếu nại của B, nhân viên không quản lý tài khoản, khách chưa đăng nhập chỉ dùng luồng công khai. Kiểm tra qua API lẫn UI.
- [ ] **#60 · Tài khoản nhân viên.** Nối `account-manager.tsx` với action thêm, khóa, mở khóa và cấp lại mật khẩu. Gọi Auth Admin phía server, tạo accounts và employees, xử lý bù nếu ghi hồ sơ lỗi. Cập nhật `is_active`, `locked_at` và vô hiệu hóa phiên khi khóa. Lấy ID Admin hiện hành thay hằng CURRENT_USER. **Đạt khi** nhân viên mới đăng nhập được, khóa chặn cả phiên cũ và lần đăng nhập mới, mở khóa khôi phục quyền, tên trùng và tự khóa bị từ chối.
- [ ] **#172 · Quên mật khẩu.** Ghép code local ở `app/forgot-password` và `app/reset-password` với client chung. Cấu hình URL chuyển hướng dev/demo, xử lý callback theo cấu hình Auth, đổi mật khẩu qua `updateUser` rồi kết thúc phiên khôi phục. Khi có phiên thường nhưng link không hợp lệ phải thoát trạng thái đang kiểm tra. Nhân viên dùng luồng cấp lại ở #60. **Đạt khi** khách nhận email thật trên dev, mật khẩu mới đăng nhập được, mật khẩu cũ bị từ chối, link hết hạn hoặc đã dùng có hướng yêu cầu lại.
- [ ] **#61 · Khách vãng lai.** Dùng chung hàm chuẩn hóa số Việt Nam cho `portal-order.tsx` và `customer-section.tsx`. Khi tạo đơn, tìm hoặc tạo customers theo phone duy nhất trong giao dịch, giữ nguyên hồ sơ đã có, lưu `print_orders.customer_id`. Chỉ trả thông tin cần cho đơn vừa tạo. **Đạt khi** hai đơn cùng số dạng 0 và +84 dùng chung một customer kể cả khi gửi đồng thời. Khách vẫn đặt được khi chưa đăng nhập.
- [ ] **#62 · Gắn đơn cũ.** Sau khi xác minh quyền sở hữu điện thoại bằng OTP theo thiết kế, khóa dòng khách, kiểm tra số chưa gắn tài khoản khác rồi cập nhật `account_id` và `is_guest=false`. Giữ nguyên customer_id, đơn cũ và số lần bỏ đơn. Bỏ lọc theo số tự khai trong `order-tracking.tsx` khi chạy thật. **Đạt khi** đăng ký xong thấy đơn cũ trên trình duyệt khác, OTP sai hoặc hết hạn không gắn được, gửi lại không tạo khách trùng. Nếu nhà cung cấp OTP chưa sẵn sàng, chỉ dùng mã giả trong môi trường mock.
- [ ] **#113 · Hồ sơ và lịch sử.** Nối `app/order/account`, CustomerProfile và CustomerDetail với truy vấn phân trang theo customer_id, sắp xếp mới nhất trước. Hiển thị trạng thái, tiền còn lại và liên kết chi tiết. **Đạt khi** đơn tại quầy và online của cùng khách xuất hiện đúng, lịch sử trống có hướng dẫn, nhân viên tìm được hồ sơ theo số.

## 4. Đợt D · Thông báo và theo dõi trực tiếp

Tham chiếu [thiết kế delivery](docs/data/delivery.md). `delivery-store.ts` và `tracking-store.ts` hiện chia sẻ dữ liệu giữa các tab cùng trình duyệt.

- [ ] **#100 · Tạo thông báo một lần.** Khi ghi lịch sử đổi trạng thái, tạo bản ghi `notification_outbox` trong cùng giao dịch. Dùng ID sự kiện ổn định và người nhận để tạo `event_key`. Worker ghi `notifications` với khóa duy nhất, đánh dấu đã xử lý sau khi ghi thành công, lưu lỗi và thử lại có giới hạn. **Đạt khi** phát lại cùng sự kiện ba lần chỉ có một thông báo, hai lần chuyển hợp lệ về cùng trạng thái vẫn phân biệt được. Giao dịch bị hủy không phát thông báo.
- [ ] **#101 · Chuông và theo dõi.** Nối PortalNotifications, AdminNotifications và OrderTracking với dữ liệu ban đầu, đăng ký Supabase Realtime theo quyền, cập nhật số chưa đọc, lưu thời điểm đọc và hủy đăng ký khi đổi tài khoản. Tải bù sau mất mạng. Khách vãng lai tra cứu qua API #70 bằng mã đơn và số điện thoại, không cấp quyền đọc toàn bảng. **Đạt khi** nhân viên đổi trạng thái trên máy A, khách trên máy B thấy thay đổi không cần tải lại, kết nối lại không mất hoặc lặp bản tin.

## 5. Đợt E · Phiên in và sự cố

Tham chiếu [thiết kế production](docs/data/production.md). Tách xử lý trong `app/_workspaces/queue-workspace.tsx` sang service production. Bổ sung migration cho print_progresses, print_incidents và incident_impacts, kèm policy theo vai trò.

- [ ] **#94 · Tiến độ.** Khi nhận lệnh, kiểm tra máy và hạng mục, tạo phiên với planned_qty. Thêm thao tác ghi số bản đạt từng phần trên JobCard, tách wasted_qty, kiểm tra version khi lưu. Chỉ hoàn thành khi đủ bản đạt và gia công bắt buộc đã xong. **Đạt khi** 40 bản đạt và 3 bản hỏng trên 100 vẫn còn 60 bản cần in. Tải lại giữ đúng số. Từ chối số âm, vượt kế hoạch và cập nhật bằng phiên bản cũ.
- [ ] **#95 · Sự cố.** Từ IncidentDialog, lưu máy, người báo, mức độ, mô tả, hướng xử lý và các phiên bị ảnh hưởng. Với lỗi buộc dừng, đặt máy ở `incident`, chụp số bản đạt, ngắt phiên và loại máy khỏi danh sách nhận việc trong cùng giao dịch. Phân biệt lỗi nhẹ theo quy tắc đã chốt với nhóm máy in. **Đạt khi** tải lại còn lịch sử, máy dừng không nhận lệnh, từng phiên giữ được sản lượng trước lỗi.
- [ ] **#96 · Chuyển máy.** Khóa phiên cũ, kiểm tra máy đích còn phù hợp, ghi nhật ký điều phối và tạo phiên mới có `transferred_from_progress_id`. Số lượng mới bằng planned_qty trừ completed_qty. Khi hết máy, giữ trạng thái chờ và cho phân công lại. **Đạt khi** chuyển 60 bản còn lại sang máy B, in thêm 20 rồi chuyển sang C chỉ còn 40. Hai nhân viên xác nhận cùng lúc chỉ tạo một phiên tiếp nối.

## 6. Đợt F · Giao nhận và xử lý quá hạn

Tách phần giao nhận trong `app/_workspaces/inventory-workspace.tsx` sang module delivery. Lưu mốc hoàn thành và mốc giao thực tế riêng. Dùng giờ server, lưu thời gian có múi giờ, hiển thị theo giờ Việt Nam.

- [ ] **#102 · Thu tiền và giao.** Lấy số dư từ PaymentService, trừ tiền đã xác nhận, không trừ cọc chỉ mới báo chuyển. Gọi dịch vụ thanh toán với mã yêu cầu duy nhất. Tạo deliveries và delivery_items cho số lượng giao, chỉ chuyển delivered khi giao đủ và đáp ứng điều kiện thanh toán. **Đạt khi** đơn 150.000đ đã cọc 50.000đ còn thu 100.000đ. Thử lại sau lỗi ghi phiếu không thu hai lần. Giao một phần giữ đúng số còn lại.
- [ ] **#103 · Nhắc nhận.** Chuyển `syncPickupReminders` khỏi vòng đời trang sang tác vụ định kỳ phía server. Quét đơn còn chờ nhận theo mốc hoàn thành, ghi delivery_contact_logs và phát sự kiện #100 ở mốc 24 giờ, 72 giờ. Hiển thị danh sách quá 7 ngày, lịch sử gọi và dời hẹn. **Đạt khi** không mở web vẫn có nhắc, chạy lại không lặp, đúng 168 giờ chưa vào danh sách quá hạn, sau 168 giờ mới vào. Loại đơn đã giao, hủy hoặc bỏ.
- [ ] **#104 · Xác nhận bỏ đơn.** Admin nhập lý do. Trong một giao dịch, kiểm quyền, khóa đơn, kiểm tra còn quá hạn, ghi sự kiện duy nhất theo đơn và tăng `customers.no_show_count`. Dùng trigger có sẵn để bật trả trước 100% từ lần thứ hai. Đưa giá trị thật sang tính giá thay cho initialCustomers. **Đạt khi** nhân viên không thể xác nhận, bấm lặp chỉ tăng một lần và lần đặt tiếp theo cùng số chịu chính sách đúng kể cả sau đăng ký.

## 7. Đợt G · Hỗ trợ, khiếu nại và in lại

- [ ] **#114 · Yêu cầu hỗ trợ.** Thay care-store bằng repository cho customer_care_requests và customer_care_interactions. Nối SupportRequestForm, MyRequests và CareWorkspace. Lưu kênh, khách, mã đơn nếu có, người phụ trách, từng phản hồi và thời điểm đóng. Phát sự kiện khi trả lời. **Đạt khi** khách tạo yêu cầu, nhân viên tiếp nhận và phản hồi, khách thấy lịch sử sau đăng nhập lại. Yêu cầu tại quầy cũng có lịch sử người xử lý.
- [ ] **#97 · In lại do lỗi tiệm.** Tạo service dùng chung từ `createReprintOrder` cho sự cố nội bộ và khiếu nại được duyệt. Lưu liên kết đơn gốc, nguyên nhân, số bản lỗi và ID nguồn duy nhất. Sao chép cấu hình cần in, miễn phí phần lỗi tiệm, đưa vào hàng ưu tiên #86. **Đạt khi** lỗi 3 trong 100 bản chỉ tạo lệnh 3 bản, không tăng khoản phải thu, duyệt lại không sinh đơn thứ hai.
- [ ] **#115 · Khiếu nại 48 giờ.** Nối CustomerProfile và ComplianceWorkspace với quality_claims. Xác minh chủ đơn, thời điểm giao, số lượng lỗi và lý do tại server. Phân loại lỗi, chuyển Admin khi vượt thẩm quyền, gọi #97 nếu duyệt in lại miễn phí, lưu mã đơn mới và thông báo kết quả. **Đạt khi** tại 47 giờ 59 phút và đúng 48 giờ vẫn nhận theo quy tắc hiện tại, sau 48 giờ từ chối luồng thông thường. Kiểm tra cả đơn chưa giao, sai khách và quyết định bị gửi hai lần.

## 8. Đợt H · Nghiệm thu và cập nhật GitHub

| Issue cha | Kịch bản xuyên suốt cần ghi lại |
|---|---|
| [ ] #57 | Khách đặt hai đơn trước đăng ký → xác minh số → thấy cả hai đơn trên thiết bị khác → quên mật khẩu → đăng nhập lại. Admin tạo và khóa nhân viên → phiên cũ bị chặn |
| [ ] #93 | Nhận 100 bản → ghi 40 đạt → báo lỗi máy A → chuyển 60 sang B → hoàn thành gia công → kiểm tổng sản lượng và lịch sử. Thử thêm một lệnh in lại miễn phí |
| [ ] #99 | Theo dõi bằng hai trình duyệt → thu phần còn lại → giao đủ. Dùng đơn khác để chạy mốc 1, 3, hơn 7 ngày → xác nhận bỏ → kiểm chính sách trả trước |
| [ ] #112 | Xem lịch sử → gửi hỗ trợ → nhận trả lời → khiếu nại đúng hạn → duyệt in lại → thấy đơn mới và kết quả. Thử thêm khiếu nại quá hạn |

### Checklist cho từng PR

1. Ghi issue liên quan, phạm vi mock hoặc thật, migration, biến môi trường mẫu, cách tái hiện và dữ liệu cần có. Cập nhật README về AUTH_ENABLED, tài khoản demo và cách bật từng module theo code đã ghép.
2. Chạy typecheck, lint và build trong frontend. Với thay đổi DB, áp dụng migration trên DB phát triển biệt lập, kiểm tra RLS theo vai trò, ghi đồng thời và thử lại sau lỗi. Dùng fixture thời gian để kiểm tra mốc ngày thay vì chờ thực tế.
3. Đính kèm ảnh PC/mobile cho UI, kết quả trước/sau cho dữ liệu và bằng chứng hai phiên độc lập cho Realtime. Ghi rõ phần còn phụ thuộc, cách tắt module hoặc khôi phục phiên bản trước nếu tích hợp gặp lỗi.
4. Chuyển issue sang In Progress khi bắt đầu. Dùng `Refs #...` khi PR mới giải quyết một phần, `Closes #...` khi đã đủ phạm vi và bằng chứng. Sau merge, kiểm tra trạng thái Project, bổ sung trạng thái cho #172 nếu vẫn trống. Chỉ đóng issue cha khi toàn bộ issue con và kịch bản tương ứng đã đạt.

## 9. Tình trạng triển khai trong workspace · 21/12/2026

Đây là trạng thái code sau khi triển khai kế hoạch, không phải xác nhận đóng issue GitHub. Nhánh làm việc là `codex/complete-truong102006-issues`, tạo từ `origin/main`. Chưa commit/push và chưa sửa trạng thái issue/project. `stash@{0}` cùng thư mục `outputs/` được giữ nguyên. Chưa có `.env.local` hoặc thông tin Supabase của nhóm nên chưa thể nghiệm thu trên DB dev của dự án.

### Kết quả kiểm tra source

- `cd frontend && npm run typecheck`: đạt.
- `cd frontend && npm run lint`: đạt, còn 29 cảnh báo lint về import/props chưa dùng ở các màn giá, khách hàng và báo giá; không còn lỗi lint.
- `cd frontend && npm run build`: đạt; các API route mới được build thành route động. Next.js còn cảnh báo repo có lockfile ở cả root và `frontend`; không ảnh hưởng build.
- `git diff --check`: đạt. Chưa chạy kịch bản E2E với Supabase dev vì workspace chưa có `.env.local`/credentials của nhóm.

| Issue | Đã có trong source | Còn cần để nghiệm thu/đóng |
|---|---|---|
| #58, #59, #60, #172 | Supabase Auth, kiểm tra vai trò ở proxy/server, quản lý tài khoản nhân viên, OTP đăng ký, callback/reset password và server actions | Chạy với Supabase Auth thật, kiểm tra email/SMS, khóa phiên và RLS trên DB dev |
| #61, #62 | Chuẩn hóa số Việt Nam; migration upsert/claim khách vãng lai trong transaction; OTP được tiêu thụ khi tạo hồ sơ | Tạo đơn online thật còn phụ thuộc `print_files`/`print_configs` và API orders #13, #65–67 |
| #113 | Hồ sơ khách, lịch sử đơn đã đăng nhập, tra cứu công khai mã đơn + số điện thoại | Áp dụng schema và kiểm tra bằng hai khách/đơn thật trên Supabase dev |
| #100, #101 | Outbox idempotent, trigger trạng thái đơn/hỗ trợ/khiếu nại, RLS người nhận, Realtime thông báo và route xử lý nền | Cấu hình cron `POST /api/cron/delivery`; kiểm tra Realtime hai trình duyệt trên project dev |
| #94–#96 | JobCard ghi bản đạt/bản hỏng cho mock; RPC server cho bắt đầu, lưu theo version, sự cố, giải quyết và chuyển phần còn lại | Workspace hàng đợi chưa đọc/ghi phiên live; cần `print_configs` #13 và `queue_entries` #15 |
| #102 | RPC tạo phiếu/chi tiết giao và xác nhận có idempotency; live UI không ghi nhận giao giả | Tích hợp PaymentService/schema #14 và `print_configs` #13; xác nhận giao đủ một phần/toàn phần trên DB |
| #103, #104 | Cron nhắc mốc 24h/72h/>168h, nhật ký liên hệ idempotent; thao tác xác nhận bỏ chỉ cho Admin và RPC khóa đơn | Cấu hình cron và xác nhận số lần bỏ/tính trả trước trên DB dev |
| #114 | Form khách, danh sách của khách, workspace nhân viên và lịch sử tương tác dùng Server Actions khi bật live | Chạy với tài khoản khách/nhân viên thật; kiểm tra giao diện mobile |
| #97, #115 | Tạo lại đơn mock chống trùng theo mã khiếu nại; hồ sơ khiếu nại thật, kiểm tra chủ đơn/48h, phân loại và thông báo | Reprint thật cần #13/#15; hoàn tiền thật cần PaymentService #14. Các hướng chưa có dependency được giữ mở, không báo thành công giả |
| #63, #98, #105, #116 | Các màn mock hiện có; đã nối một số action/thông báo và hiển thị lỗi live | Chưa có ảnh PC/mobile hoặc lượt review giao diện để đánh dấu nghiệm thu UI |
| #57, #93, #99, #112 | Có kịch bản nghiệm thu xuyên suốt ở trên; migration đã được kiểm tra trong PostgreSQL scratch | Chưa đủ dependency/schema live và bằng chứng end-to-end để đóng issue cha |

Migration `20261221000000_assigned_accounts_delivery_production.sql` đã được áp dụng và kiểm tra các luồng nghiệp vụ/RLS trong PostgreSQL 15 tạm biệt lập. Việc đó không thay thế việc áp migration lên Supabase dev của nhóm. Khi #13–#15 và #14 được tích hợp, bật từng live module theo `.env.example`, nối phần workspace còn thiếu rồi chạy lại kịch bản ở mục 8 trước khi đóng issue.
