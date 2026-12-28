# Sơ đồ màn hình (sitemap) và luồng người dùng chính

Áp dụng cho issue #27. Đường dẫn là của `frontend/src/app/`.

## Sơ đồ màn hình

```
/                         Trang giới thiệu
/login                    Đăng nhập
/register                 Đăng ký tài khoản khách hàng
/forgot-password          Quên mật khẩu
/reset-password           Đặt lại mật khẩu

/order                    Khu vực khách hàng (mở cho khách vãng lai)
├─ /order                 Đặt in & báo giá tức thì
├─ /order/format          Kiểm tra định dạng tệp Word, nhờ AI sửa (mở từ trang Đặt in)
├─ /order/tracking        Theo dõi đơn (mã đơn + số điện thoại)
├─ /order/pricing         Bảng giá dịch vụ
├─ /order/account         Hồ sơ khách hàng
└─ /order/support         Hỗ trợ: câu hỏi thường gặp, gửi yêu cầu hỗ trợ

/staff                    Khu vực nhân viên
├─ /staff/orders          Tiếp nhận & lập đơn tại quầy
├─ /staff/printing        Hàng đợi, máy in, điều phối khi máy lỗi, sự cố
├─ /staff/customers       Khách hàng
├─ /staff/care            Hỗ trợ khách hàng (yêu cầu từ quầy, điện thoại, web)
├─ /staff/payments        Thanh toán & giao nhận
├─ /staff/billing         Hoàn tiền & hóa đơn
├─ /staff/shift           Chốt ca
├─ /staff/pricing         Bảng giá (chỉ xem)
└─ /staff/compliance      Kiểm tra bản quyền & khiếu nại

/admin                    Khu vực quản trị (có đủ mục của nhân viên, thêm các mục dưới)
├─ /admin                 Tổng quan
├─ /admin/reports         Báo cáo, xuất Excel và PDF
├─ /admin/inventory       Kho vật tư & thanh toán
├─ /admin/reconcile       Đối chiếu kho & chốt kỳ báo cáo
├─ /admin/pricing         Cấu hình bảng giá theo phiên bản
├─ /admin/policy          Chính sách kinh doanh theo phiên bản
├─ /admin/maintenance     Lịch bảo trì & phân công vận hành
└─ /admin/accounts        Tài khoản & phân quyền
```

## Phân quyền theo vai trò

| Vai trò | Vào được | Ghi chú |
|---|---|---|
| Khách vãng lai | `/order/*` | Đặt in bằng họ tên + số điện thoại, không tích điểm |
| Khách hàng | `/order/*` | Xem lịch sử đơn, có thông báo đơn. Tích điểm chưa làm: dữ liệu thật luôn là 0 điểm |
| Nhân viên | `/staff/*` | Chỉ xem giá; hoàn tiền đến hạn mức của chính sách (mặc định 50.000đ) |
| Admin | `/admin/*` | Thiết lập giá, chính sách, tài khoản; duyệt hoàn tiền trên 50.000đ |

## Luồng chính

### 1. Khách đặt in từ xa

```
Chọn người đặt (tài khoản / khách vãng lai) → Tải tệp hoặc dán link (≤ 50MB, ≤ 10 tệp)
→ Chọn cấu hình in, gia công → Xem báo giá (giữ 30 phút) → Chọn thời gian nhận tại quầy
→ Xác nhận đơn: "Chờ kiểm tra"
→ Đơn trên 200.000đ: đặt cọc 50% (VietQR) → "Chờ thanh toán" → nhân viên xác nhận → "Chờ in"
→ Đơn không quá 200.000đ: không cần cọc
→ Theo dõi tiến độ bằng mã đơn + SĐT
```

### 2. Nhân viên xử lý đơn

```
Lập đơn tại quầy hoặc mở đơn "Chờ kiểm tra" → kiểm tra tệp, bản quyền → xác nhận
→ Thu tiền (tiền mặt / VietQR) → vào hàng đợi (xếp theo hạn giao)
→ Chọn máy, bắt đầu in → nhập số bản đạt → "Hoàn thành"
→ Khách đến nhận, xác nhận nhận đủ → "Đã giao"
Máy lỗi: ghi sự cố → Điều phối (chuyển máy / chờ máy / tiếp tục máy cũ), có nhật ký
```

### 3. Cuối ca và cuối kỳ

```
Nhân viên: Chốt ca (đếm tiền theo mệnh giá, đếm vật tư chính) → gửi Admin
Admin: Đối chiếu doanh thu, sổ chốt ca, kho → xử lý chênh lệch kèm lý do → Chốt kỳ
```

### 4. Hủy đơn, hoàn tiền, khiếu nại

```
Hủy / đổi đơn → tính tiền hoàn (phần đã in tính theo đơn giá đã chốt) → ≤ 50.000đ nhân viên duyệt,
trên mức này Admin duyệt → nhập mã giao dịch hoàn → hóa đơn điều chỉnh
Khiếu nại in sai (trong 48 giờ sau khi nhận): xác định nguyên nhân → in lại miễn phí / hoàn tiền / in lại có phí
```
