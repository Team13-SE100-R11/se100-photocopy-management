# Hướng dẫn sử dụng PrintFlow

Hệ thống có ba khu vực. Đăng nhập xong, mỗi người được đưa thẳng vào khu vực của mình.

| Người dùng | Khu vực | Việc chính |
| --- | --- | --- |
| Khách hàng, khách vãng lai | `/order` | Đặt in, chuyển khoản, theo dõi đơn, gửi yêu cầu hỗ trợ |
| Nhân viên | `/staff` | Lập đơn, in, thu tiền, giao hàng, chốt ca |
| Admin | `/admin` | Mọi việc của nhân viên, thêm báo cáo, kho, giá, chính sách, tài khoản |

## 1. Khách hàng

### Đặt in
1. Mở trang chủ. Khách vãng lai nhập họ tên và số điện thoại, khách có tài khoản thì đăng nhập để tích điểm.
2. Tải tệp lên hoặc dán link Google Drive/OneDrive: tối đa 10 tệp, mỗi tệp 50 MB.
3. Chọn từng tệp rồi chỉnh khổ giấy, màu, số mặt, số bản, khoảng trang và gia công. Mỗi tệp có cấu hình riêng; muốn giống nhau thì dùng nút áp dụng cho tất cả.
4. Chọn ngày giờ đến lấy, xem báo giá.
5. Tick cam kết bản quyền rồi bấm **Đặt in**. Giữ lại mã đơn dạng `DH-YYMMDD-NNN`.

Tệp có tên trùng danh mục cấm sao chép sẽ không gửi được. Tệp trùng danh mục hạn chế vẫn gửi được, nhưng phải chờ nhân viên duyệt.

### Đặt cọc
Đơn trên 200.000đ cần đặt cọc 50%. Quét mã QR để chuyển khoản, sau đó bấm báo đã chuyển. Đơn được in khi nhân viên xác nhận đã nhận cọc.

### Theo dõi đơn
Vào **Theo dõi đơn**, nhập mã đơn và số điện thoại đã đặt. Đơn chưa được xác nhận sau 24 giờ sẽ tự hủy.

### Hỗ trợ và khiếu nại
Vào **Hỗ trợ** để gửi yêu cầu. Khiếu nại in sai cần gửi trong 48 giờ sau khi nhận hàng.

## 2. Nhân viên

### Lập đơn tại quầy
**Tiếp nhận & Lập đơn** → chọn khách → tải tệp → chỉnh cấu hình → thu tiền trước nếu có → tạo đơn. Đơn tại quầy vào hàng đợi ngay.

### Xác nhận đơn online
1. Vào **Hàng đợi & Máy in**, xem mục **Đơn chờ xác nhận**.
2. Bấm tên tệp để mở và kiểm tra.
3. Bấm **Xác nhận đơn** để đưa vào hàng đợi.

- Đơn cần cọc không nằm ở đây: xác nhận nhận cọc ở **Thanh toán & Giao nhận**, đơn sẽ tự vào hàng đợi.
- Đơn đang chờ duyệt bản quyền phải xử lý ở **Bản quyền & Khiếu nại** trước.

### Duyệt bản quyền
**Bản quyền & Khiếu nại** → chọn tài liệu → nhập nguồn tài liệu và tổng số trang. Nhân viên duyệt được phần nằm trong tỷ lệ cho phép; vượt tỷ lệ mà không có giấy phép thì chuyển Admin.

### In và xử lý sự cố
1. Đơn gấp và sắp đến hạn nằm trên đầu hàng đợi. Bấm **Đẩy vào máy** rồi chọn máy.
2. Ghi số bản đạt và số bản hỏng trong lúc in. In đủ thì bấm hoàn tất.
3. Máy lỗi: bấm **Báo cáo sự cố máy in**, sau đó chuyển đơn sang máy khác, chờ máy, hoặc in tiếp trên máy cũ. Phần đã in đạt không phải in lại.

### Thu tiền và giao hàng
**Thanh toán & Giao nhận** → tìm đơn → thu tiền mặt hoặc chuyển khoản (chuyển khoản phải nhập mã giao dịch) → xác nhận khách đã nhận đủ. Đơn còn nợ thì chưa giao được.

### Hoàn tiền
**Hoàn tiền & Hóa đơn**: nhân viên duyệt khoản hoàn đến 50.000đ, trên mức này cần Admin.

### Chốt ca
1. Mở **Chốt ca**. Tiền thu và hoàn từ lần chốt trước đã được cộng sẵn.
2. Kiểm tra tiền lẻ đầu ca, nhập số tờ theo từng mệnh giá.
3. Nhập số đếm thực tế của giấy và mực.
4. Có chênh lệch thì ghi lý do rồi bấm **Chốt ca và gửi Admin**. Chốt xong không sửa được.

Nếu có giao dịch mới trong lúc đang đếm, hệ thống yêu cầu tải lại trang để tính lại tiền phải có.

## 3. Admin

| Việc | Vào mục | Lưu ý |
| --- | --- | --- |
| Xem doanh thu, đơn, máy in trong ngày | Tổng quan | "Còn phải thu" chỉ tính đơn đã xác nhận |
| Xem và xuất báo cáo | Báo cáo | Chọn khoảng ngày, xuất Excel hoặc PDF |
| Nhập kho, xem cảnh báo sắp hết | Kho vật tư & Thanh toán | |
| Xử lý ca lệch, chênh lệch kho | Đối chiếu & Chốt kỳ | Mỗi mục cần ghi lý do |
| Chốt kỳ | Đối chiếu & Chốt kỳ | Chỉ chốt khi hết tháng và không còn chênh lệch; không mở lại được |
| Đổi giá, chính sách | Bảng giá, Chính sách kinh doanh | Tạo phiên bản mới, đơn cũ giữ giá đã chốt |
| Thêm tài liệu cấm hoặc hạn chế | Bản quyền & Khiếu nại | Đối chiếu theo từ khóa trong tên tệp |
| Thêm, sửa, đổi trạng thái máy in | Bảo trì & Phân công, thẻ Máy in | Cần ghi lý do khi tạm dừng, bảo trì hoặc ngừng dùng |
| Lịch bảo trì, phân công | Bảo trì & Phân công | Đến giờ máy tự chuyển sang Đang bảo trì; máy đang in thì chờ in xong |
| Tạo, khóa tài khoản | Tài khoản & Phân quyền | |

## 4. Lỗi thường gặp

| Thông báo | Cách xử lý |
| --- | --- |
| Phiên đăng nhập đã hết hạn | Đăng nhập lại |
| Đơn hàng đã được cập nhật bởi người khác | Tải lại trang rồi thao tác lại |
| Tài liệu đang chờ duyệt bản quyền | Duyệt ở mục Bản quyền & Khiếu nại |
| Vừa có giao dịch mới trong ca | Tải lại trang Chốt ca và đếm lại |
| Còn chênh lệch chưa xử lý | Xử lý hết các dòng "Cần xử lý" rồi chốt kỳ |
