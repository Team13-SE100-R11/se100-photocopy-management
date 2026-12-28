# Hướng dẫn sử dụng Printora

Bản web: https://se100-photocopy-management.vercel.app. Dùng được trên máy tính và điện thoại, nên dùng Chrome, Edge, Firefox hoặc Safari bản mới. Ảnh trong tài liệu chụp với dữ liệu mẫu.

Hệ thống có ba khu vực. Đăng nhập xong, mỗi người được đưa thẳng vào khu vực của mình.

| Người dùng | Khu vực | Việc chính |
| --- | --- | --- |
| Khách hàng, khách vãng lai | `/order` | Đặt in, kiểm tra định dạng tệp Word, chuyển khoản, theo dõi đơn, gửi yêu cầu hỗ trợ |
| Nhân viên | `/staff` | Lập đơn, in, thu tiền, giao hàng, chốt ca |
| Admin | `/admin` | Mọi việc của nhân viên, thêm báo cáo, kho, giá, chính sách, tài khoản |

### Đăng nhập
Bấm **Đăng nhập** ở trang chủ, nhập số điện thoại, email hoặc tên đăng nhập cùng mật khẩu. Khách quên mật khẩu thì bấm **Quên mật khẩu?** để nhận email đặt lại. Nhân viên quên mật khẩu thì báo Admin cấp lại.

![Màn hình đăng nhập](hinh/huong-dan/dang-nhap.jpg)

Khách hàng không bắt buộc có tài khoản. Tạo tài khoản ở mục **Đăng ký**, chỉ cần điền đủ thông tin. Số điện thoại đã từng đặt in tại tiệm thì liên hệ tiệm để được tạo tài khoản.

Nhân viên xử lý tài khoản ở trang **Khách hàng**, mục "Tài khoản đăng nhập" của hồ sơ:

- Hồ sơ chưa có tài khoản: nhập email, để khách tự nhập mật khẩu rồi bấm **Tạo tài khoản**.
- Khách tự đăng ký (số điện thoại chưa xác minh): đơn tại quầy và đơn vãng lai của số này bị chặn cho đến khi bấm **Đúng chủ số, xác minh**. Nếu người đăng ký không phải chủ số, bấm **Không phải chủ số, gỡ** để khóa tài khoản đó.

## 1. Khách hàng

### Đặt in
1. Ở trang chủ bấm **Đặt in**. Khách vãng lai nhập họ tên và số điện thoại; khách đã đăng nhập thì có sẵn.
2. Tải tệp lên hoặc dán link Google Drive/OneDrive: tối đa 10 tệp, mỗi tệp 50 MB.
3. Chọn từng tệp rồi chỉnh khổ giấy, màu, số mặt, số bản, khoảng trang và gia công. Mỗi tệp có cấu hình riêng và hình xem trước; muốn các tệp giống nhau thì bấm **Dùng cách in này cho … tài liệu còn lại**.
4. Chọn ngày giờ đến lấy, xem báo giá. Báo giá có hiệu lực 30 phút, bấm **Tải báo giá** nếu cần lưu lại.
5. Tick cam kết bản quyền rồi bấm **Đặt in**. Giữ lại mã đơn dạng `DH-YYMMDD-NNN`.

![Màn hình đặt in](hinh/huong-dan/dat-in.jpg)

Khách có tài khoản xem lại đơn cũ ở **Hồ sơ** và bấm **Đặt lại** để dùng lại cấu hình, sau đó tải lại tệp. Giá tính theo bảng giá hiện tại.

Tệp có tên trùng danh mục cấm sao chép sẽ không gửi được. Tệp trùng danh mục hạn chế vẫn gửi được, nhưng phải chờ nhân viên duyệt.

Tệp PDF được đếm số trang tự động. Tệp Word chưa lưu sẵn số trang, hoặc vừa được AI sửa, thì phải mở bằng Word xem rồi bấm **Xác nhận … trang** trước khi đặt.

### Kiểm tra định dạng tệp Word
Dùng để xem lề, phông, cỡ chữ, giãn dòng, tiêu đề và số trang của tệp có đúng quy định không. Nhận tệp `.docx` tối đa 5 MB và 300 đoạn.

1. Ở trang **Đặt in**, bấm **Kiểm tra** cạnh tệp Word, hoặc bấm **Kiểm tra định dạng** rồi chọn tệp.
2. Chọn mẫu Báo cáo môn học, Khóa luận hoặc Văn bản hành chính, rồi sửa tiêu chí theo quy định của trường.
3. Xem báo cáo: **Cần sửa**, **Nên sửa** và **Tự kiểm tra**. Mỗi mục có cách sửa trong Word. Phần này chạy ngay trên máy, không gửi tệp đi và không cần đăng nhập.

![Màn hình kiểm tra định dạng](hinh/huong-dan/kiem-tra-dinh-dang.jpg)

Khách đã đăng nhập có thể nhờ AI:

- **Nhờ AI đọc:** dán quy định của khoa, AI điền tiêu chí và tìm tiêu đề, chú thích. Chỉ gửi tối đa 120 ký tự đầu mỗi đoạn.
- **AI sửa:** bỏ tick những mục không muốn sửa, chọn thêm việc như mục lục, bảng, ngắt chương, chính tả, tick đồng ý gửi cả tệp rồi bấm **AI sửa**. Tệp tối đa 3 MB, có thể chờ gần 3 phút.

AI sửa xong thì bấm **Tải bản đã sửa**, mở bằng Word và xem lại danh sách thay đổi. Muốn in bản này thì bấm **Đưa vào đơn in**: bản mới thay tệp cũ, giữ nguyên cách in, và phải xác nhận lại số trang.

Mỗi tài khoản có 5 lượt AI một giờ và 20 lượt một ngày. Không dùng AI cho tài liệu mật, vì nhà cung cấp có thể giữ dữ liệu xử lý tới 30 ngày.

### Đặt cọc
Đơn trên 200.000đ cần đặt cọc 50%. Khách đã bỏ đơn từ 2 lần phải trả trước 100%. Quét mã QR để chuyển khoản, giữ đúng nội dung chuyển khoản, sau đó bấm **Tôi đã chuyển khoản**. Mã hết hiệu lực thì bấm **Tạo mã QR mới**. Đơn được in khi nhân viên xác nhận đã nhận cọc.

### Theo dõi đơn
Vào **Theo dõi đơn hàng**, nhập mã đơn và số điện thoại đã đặt. Đơn chưa được xác nhận thì khách tự hủy được bằng nút **Hủy đơn hàng**. Đơn chưa được xác nhận sau 24 giờ sẽ tự hủy.

![Màn hình theo dõi đơn](hinh/huong-dan/theo-doi-don.jpg)

### Hỗ trợ và khiếu nại
Vào **Hỗ trợ khách hàng** để gửi yêu cầu. Khiếu nại in sai cần gửi trong 48 giờ sau khi nhận hàng.

## 2. Nhân viên

### Lập đơn tại quầy
**Tiếp nhận & Lập đơn** → chọn khách → tải tệp → chỉnh cấu hình → thu tiền trước nếu có → tạo đơn. Đơn tại quầy vào hàng đợi ngay.

![Màn hình tiếp nhận và lập đơn](hinh/huong-dan/lap-don.jpg)

### Xác nhận đơn online
1. Vào **Hàng đợi & Máy in**, xem mục **Đơn chờ xác nhận**.
2. Bấm tên tệp để mở và kiểm tra.
3. Bấm **Xác nhận đơn** để đưa vào hàng đợi.

- Đơn cần cọc không nằm ở đây: xác nhận nhận cọc ở **Thanh toán & Giao nhận**, đơn sẽ tự vào hàng đợi.
- Đơn đang chờ duyệt bản quyền phải xử lý ở **Bản quyền & Khiếu nại** trước.

### Duyệt bản quyền
1. Vào **Bản quyền & Khiếu nại**, chọn đơn cần kiểm tra và loại tài liệu.
2. Nhập số trang yêu cầu, tổng số trang và số giấy phép nếu có. Hệ thống tính tỷ lệ sao chép và gợi ý kết quả.
3. Bấm **Lưu kết quả**, **Từ chối in** hoặc **Không chắc, chuyển Admin duyệt**.

Vượt tỷ lệ cho phép mà không có giấy phép thì chuyển Admin.

![Màn hình bản quyền và khiếu nại](hinh/huong-dan/ban-quyen.jpg)

### In và xử lý sự cố
1. Đơn gấp và sắp đến hạn nằm trên đầu hàng đợi. Bấm **Đẩy vào máy** rồi chọn máy.
2. Ghi số bản đạt và số bản hỏng trong lúc in. In đủ thì bấm hoàn tất.
3. Máy lỗi: bấm **Báo cáo sự cố máy in**, sau đó chuyển đơn sang máy khác, chờ máy, hoặc in tiếp trên máy cũ. Phần đã in đạt không phải in lại.

![Màn hình hàng đợi và máy in](hinh/huong-dan/hang-doi.jpg)

### Thu tiền và giao hàng
**Thanh toán & Giao nhận** → tìm đơn → thu tiền mặt hoặc chuyển khoản (chuyển khoản phải nhập mã giao dịch) → xác nhận khách đã nhận đủ. Đơn còn nợ thì chưa giao được.

![Màn hình thanh toán và giao nhận](hinh/huong-dan/thanh-toan.jpg)

### Hoàn tiền
**Hoàn tiền & Hóa đơn**: nhân viên duyệt khoản hoàn đến 50.000đ, trên mức này cần Admin.

![Màn hình hoàn tiền và hóa đơn](hinh/huong-dan/hoan-tien.jpg)

### Chốt ca
1. Mở **Chốt ca**. Tiền thu và hoàn từ lần chốt trước đã được cộng sẵn.
2. Kiểm tra tiền lẻ đầu ca, nhập số tờ theo từng mệnh giá.
3. Nhập số đếm thực tế của giấy và mực.
4. Có chênh lệch thì ghi lý do rồi bấm **Chốt ca và gửi Admin**. Chốt xong không sửa được.

Nếu có giao dịch mới trong lúc đang đếm, hệ thống yêu cầu tải lại trang để tính lại tiền phải có.

![Màn hình chốt ca](hinh/huong-dan/chot-ca.jpg)

## 3. Admin

| Việc | Vào mục | Lưu ý |
| --- | --- | --- |
| Xem doanh thu, đơn, máy in trong ngày | Tổng quan | "Còn phải thu" chỉ tính đơn đã xác nhận |
| Xem và xuất báo cáo | Báo cáo | Chọn khoảng ngày, xuất Excel hoặc PDF |
| Nhập kho, xem cảnh báo sắp hết | Kho vật tư & Thanh toán | |
| Xử lý ca lệch, chênh lệch kho | Đối chiếu & Chốt kỳ | Mỗi mục cần ghi lý do |
| Chốt kỳ | Đối chiếu & Chốt kỳ | Chỉ chốt khi hết tháng và không còn chênh lệch; không mở lại được |
| Đổi giá | Bảng giá | Tạo phiên bản mới và chọn ngày áp dụng, đơn cũ giữ giá đã chốt |
| Lưu chính sách | Chính sách kinh doanh | Lưu theo phiên bản. Mức cọc, trả trước khi bỏ đơn, phí hủy và hạn mức hoàn tiền của nhân viên áp dụng ngay cho đơn mới |
| Thêm tài liệu cấm hoặc hạn chế | Bản quyền & Khiếu nại | Đối chiếu theo từ khóa trong tên tệp |
| Thêm, sửa, đổi trạng thái máy in | Bảo trì & Phân công, thẻ Máy in | Cần ghi lý do khi tạm dừng, bảo trì hoặc ngừng dùng |
| Lịch bảo trì | Bảo trì & Phân công | Đến giờ máy tự chuyển sang Đang bảo trì; máy đang in thì chờ in xong |
| Tạo, khóa tài khoản, cấp lại mật khẩu | Tài khoản & Phân quyền | |

**Tổng quan**

![Màn hình tổng quan](hinh/huong-dan/tong-quan.jpg)

**Báo cáo**

![Màn hình báo cáo](hinh/huong-dan/bao-cao.jpg)

**Kho vật tư**

![Màn hình kho vật tư](hinh/huong-dan/kho.jpg)

**Đối chiếu và chốt kỳ**

![Màn hình đối chiếu và chốt kỳ](hinh/huong-dan/doi-chieu.jpg)

**Bảng giá**

![Màn hình bảng giá](hinh/huong-dan/bang-gia.jpg)

**Bảo trì**

![Màn hình bảo trì](hinh/huong-dan/bao-tri.jpg)

**Tài khoản và phân quyền**

![Màn hình tài khoản và phân quyền](hinh/huong-dan/tai-khoan.jpg)

## 4. Lỗi thường gặp

| Thông báo | Cách xử lý |
| --- | --- |
| Phiên đăng nhập đã hết hạn | Đăng nhập lại |
| Đơn hàng đã được cập nhật bởi người khác | Tải lại trang rồi thao tác lại |
| Tài liệu đang chờ duyệt bản quyền | Duyệt ở mục Bản quyền & Khiếu nại |
| Vừa có giao dịch mới trong ca | Tải lại trang Chốt ca và đếm lại |
| Còn chênh lệch chưa xử lý | Xử lý hết các dòng "Cần xử lý" rồi chốt kỳ |
| Số trang có thể đã đổi sau khi định dạng | Mở tệp bằng Word xem số trang rồi bấm Xác nhận |
| Tài liệu dài hơn 300 đoạn | Chia nhỏ tệp để kiểm tra, hoặc đặt in luôn không cần kiểm tra |
| AI chưa sửa được tệp này | Tệp gốc vẫn giữ nguyên. Thử lại với ít mục hơn, hoặc tự sửa theo báo cáo |
| Bạn đã nhờ AI 5 lần trong một giờ | Chờ rồi thử lại; phần báo cáo vẫn dùng được |
